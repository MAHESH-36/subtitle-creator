/**
 * Extracts and resamples audio directly from a user-uploaded Video/Audio File
 * into a 16kHz mono Float32Array required by Whisper models.
 *
 * Strategy (100% client-side, zero backend):
 *  1. Fast path: AudioContext.decodeAudioData(arrayBuffer) — instant for WAV, MP3,
 *     M4A, and standard MP4/WebM files.
 *  2. Fallback path: Plays the video silently through an HTML5 <video> element
 *     and captures decoded PCM via Web Audio API (handles MP4/MOV/MKV/screen-recordings
 *     where decodeAudioData rejects the container format).
 *  3. Deep fallback path: Loads single-threaded FFmpeg WASM inside a same-origin
 *     Blob Worker (no COOP/COEP headers required) with corrupt-packet skipping
 *     to decode broken/unsupported phone audio codecs (AAC priming errors,
 *     AC-3, E-AC-3, ALAC, WMA, etc.) into raw 16kHz mono Float32 PCM.
 */
export interface ExtractedAudio {
  samples: Float32Array;
  duration: number;
  isSilent: boolean;
  method: 'decode' | 'media-element' | 'ffmpeg-wasm';
}

const FFMPEG_CORE_JS =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js';
const FFMPEG_CORE_WASM =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm';

export function mergePcmChunks(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
  const merged = new Float32Array(total);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    merged.set(chunks[i], offset);
    offset += chunks[i].length;
  }
  return merged;
}

export function resampleMonoLinear(
  input: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (input.length === 0 || fromRate <= 0 || toRate <= 0) return new Float32Array(0);
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

export function detectSilence(samples: Float32Array, threshold = 0.002): boolean {
  if (samples.length === 0) return true;
  let maxPeak = 0;
  const stride = Math.max(1, Math.floor(samples.length / 10000));
  for (let i = 0; i < samples.length; i += stride) {
    const abs = Math.abs(samples[i]);
    if (abs > maxPeak) maxPeak = abs;
  }
  return maxPeak < threshold;
}

export function sanitizeInputExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot < 0 || dot === filename.length - 1) return 'mp4';
  const ext = filename
    .slice(dot + 1)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!ext || ext.length > 8) return 'mp4';
  return ext;
}

export function buildFfmpegArgs(inputName: string, outputName: string): string[] {
  return [
    '-nostdin',
    '-y',
    '-err_detect',
    'ignore_err',
    '-fflags',
    '+genpts+discardcorrupt',
    '-i',
    inputName,
    '-vn',
    '-map',
    '0:a:0',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-f',
    'f32le',
    '-acodec',
    'pcm_f32le',
    outputName,
  ];
}

export function pcmF32BytesToFloat32(bytes: Uint8Array): Float32Array {
  const alignedLength = bytes.byteLength - (bytes.byteLength % 4);
  if (alignedLength <= 0) return new Float32Array(0);
  // Copy into a fresh 4-byte-aligned ArrayBuffer so unaligned views never throw
  const copy = new Uint8Array(alignedLength);
  copy.set(bytes.subarray(0, alignedLength));
  return new Float32Array(copy.buffer);
}

function getAudioContextConstructor(): typeof AudioContext {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error(
      'Your browser does not support the Web Audio API required for local audio extraction.'
    );
  }
  return AudioCtx;
}

function formatMediaError(video: HTMLVideoElement, fallback: string): string {
  return video.error
    ? `MediaError code ${video.error.code}: ${video.error.message || 'unsupported format'}`
    : fallback;
}

async function decodeFastPath(file: File): Promise<ExtractedAudio> {
  const AudioCtx = getAudioContextConstructor();
  const arrayBuffer = await file.arrayBuffer();
  const audioCtx = new AudioCtx();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    if (decoded.numberOfChannels === 0 || decoded.duration <= 0) {
      throw new Error('NO_AUDIO_TRACK');
    }

    const targetSampleRate = 16000;
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offlineCtx = new OfflineAudioContext(1, targetLength, targetSampleRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const resampled = await offlineCtx.startRendering();
    const samples = resampled.getChannelData(0);

    return {
      samples,
      duration: decoded.duration,
      isSilent: detectSilence(samples),
      method: 'decode',
    };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

async function extractViaVideoElement(
  file: File,
  onProgress?: (pct: number, message: string) => void,
  signal?: AbortSignal
): Promise<ExtractedAudio> {
  const AudioCtx = getAudioContextConstructor();
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.playsInline = true;
  video.src = objectUrl;

  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaElementAudioSourceNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let muteGain: GainNode | null = null;

  const cleanup = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    try {
      processor?.disconnect();
      sourceNode?.disconnect();
      muteGain?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        video.removeEventListener('loadeddata', onMeta);
        video.removeEventListener('error', onErr);
        signal?.removeEventListener('abort', onAbort);
      };
      const onMeta = () => {
        done();
        resolve();
      };
      const onErr = () => {
        done();
        reject(new Error(formatMediaError(video, 'Unknown video load error')));
      };
      const onAbort = () => {
        done();
        reject(new Error('Transcription cancelled.'));
      };
      if (signal?.aborted) {
        onAbort();
        return;
      }
      video.addEventListener('loadeddata', onMeta, { once: true });
      video.addEventListener('error', onErr, { once: true });
      signal?.addEventListener('abort', onAbort, { once: true });
      video.load();
    });

    if (signal?.aborted) throw new Error('Transcription cancelled.');

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

    // Check if the video explicitly reports having zero audio tracks via captureStream
    const capFn =
      (
        video as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        }
      ).captureStream ||
      (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
    if (capFn) {
      try {
        const previewStream = capFn.call(video);
        const audioTracks = previewStream.getAudioTracks();
        if (audioTracks.length === 0) {
          throw new Error('NO_AUDIO_TRACK');
        }
      } catch (e) {
        if (e instanceof Error && e.message === 'NO_AUDIO_TRACK') throw e;
      }
    }

    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }

    sourceNode = audioCtx.createMediaElementSource(video);
    processor = audioCtx.createScriptProcessor(4096, 1, 1);
    muteGain = audioCtx.createGain();
    muteGain.gain.value = 0; // Silent to speakers while capturing PCM

    const pcmChunks: Float32Array[] = [];
    processor.onaudioprocess = (event) => {
      if (signal?.aborted) return;
      const input = event.inputBuffer.getChannelData(0);
      pcmChunks.push(new Float32Array(input));
    };

    sourceNode.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(audioCtx.destination);

    onProgress?.(
      0,
      `Reading video audio via fallback decoder${duration ? ` (${Math.ceil(duration)}s)` : ''}...`
    );

    await new Promise<void>((resolve, reject) => {
      const done = () => {
        video.removeEventListener('ended', onEnded);
        video.removeEventListener('error', onError);
        video.removeEventListener('timeupdate', onTimeUpdate);
        signal?.removeEventListener('abort', onAbort);
      };
      const onEnded = () => {
        done();
        resolve();
      };
      const onError = () => {
        done();
        reject(new Error(formatMediaError(video, 'Failed while reading audio from the video element.')));
      };
      const onTimeUpdate = () => {
        if (duration > 0) {
          const pct = Math.min(99, Math.round((video.currentTime / duration) * 100));
          onProgress?.(
            pct,
            `Reading audio track via video decoder (${pct}% · ${video.currentTime.toFixed(0)}s/${Math.ceil(duration)}s)`
          );
        }
      };
      const onAbort = () => {
        done();
        reject(new Error('Transcription cancelled.'));
      };

      video.addEventListener('ended', onEnded, { once: true });
      video.addEventListener('error', onError, { once: true });
      video.addEventListener('timeupdate', onTimeUpdate);
      signal?.addEventListener('abort', onAbort, { once: true });

      video.currentTime = 0;
      video.playbackRate = 1;
      video.muted = false; // Must remain unmuted for createMediaElementSource; muteGain silences output
      video.play().catch((err) => {
        done();
        reject(
          new Error(
            `Browser blocked background audio extraction (${err instanceof Error ? err.message : 'autoplay policy'}). Click "Try Auto-Transcribe Again" to retry.`
          )
        );
      });
    });

    const merged = mergePcmChunks(pcmChunks);
    if (merged.length === 0) {
      throw new Error('NO_AUDIO_TRACK');
    }

    const resampled = resampleMonoLinear(merged, audioCtx.sampleRate, 16000);
    return {
      samples: resampled,
      duration: duration || resampled.length / 16000,
      isSilent: detectSilence(resampled),
      method: 'media-element',
    };
  } finally {
    cleanup();
  }
}

function buildFfmpegWorkerScript(): string {
  return `
    self.onmessage = async (event) => {
      const { coreURL, wasmURL, inputName, outputName, inputBuffer, args } = event.data;
      const logs = [];
      let ffmpeg = null;
      try {
        self.postMessage({ type: 'status', message: 'Loading FFmpeg repair decoder (WASM)...', pct: 8 });
        const mod = await import(coreURL);
        const createFFmpegCore = mod.default || mod;
        if (typeof createFFmpegCore !== 'function') {
          throw new Error('FFmpeg WASM module did not export createFFmpegCore.');
        }

        const hashPayload = btoa(JSON.stringify({ wasmURL }));
        ffmpeg = await createFFmpegCore({
          mainScriptUrlOrBlob: coreURL + '#' + hashPayload,
          locateFile: (path) => (path.endsWith('.wasm') ? wasmURL : path),
        });

        ffmpeg.setLogger(({ message }) => {
          if (message) {
            logs.push(message);
            if (logs.length > 40) logs.shift();
          }
        });
        ffmpeg.setProgress(({ progress }) => {
          if (Number.isFinite(progress)) {
            const pct = Math.max(20, Math.min(98, Math.round(20 + progress * 78)));
            self.postMessage({ type: 'status', message: 'Repairing & extracting audio with FFmpeg (' + Math.round(progress * 100) + '%)...', pct });
          }
        });

        self.postMessage({ type: 'status', message: 'Repairing & decoding audio stream with FFmpeg...', pct: 20 });
        ffmpeg.FS.writeFile(inputName, new Uint8Array(inputBuffer));
        ffmpeg.exec(...args);
        const ret = ffmpeg.ret;
        ffmpeg.reset();

        if (ret !== 0) {
          const tail = logs.slice(-6).join(' | ');
          if (/matches no streams|does not contain any stream/i.test(logs.join('\\n'))) {
            self.postMessage({ type: 'error', message: 'NO_AUDIO_TRACK: ' + tail });
          } else {
            self.postMessage({ type: 'error', message: 'FFmpeg exited with code ' + ret + (tail ? ': ' + tail : '') });
          }
          return;
        }

        let outBytes;
        try {
          outBytes = ffmpeg.FS.readFile(outputName);
        } catch {
          self.postMessage({ type: 'error', message: 'NO_AUDIO_TRACK: FFmpeg produced no audio output.' });
          return;
        }

        const copy = new Uint8Array(outBytes.byteLength);
        copy.set(outBytes);
        try { ffmpeg.FS.unlink(inputName); } catch {}
        try { ffmpeg.FS.unlink(outputName); } catch {}
        self.postMessage({ type: 'done', pcmBuffer: copy.buffer }, [copy.buffer]);
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        self.postMessage({ type: 'error', message: msg });
      }
    };
  `;
}

async function extractViaFfmpegWasm(
  file: File,
  onProgress?: (pct: number, message: string) => void,
  signal?: AbortSignal
): Promise<ExtractedAudio> {
  if (signal?.aborted) throw new Error('Transcription cancelled.');
  const ext = sanitizeInputExtension(file.name);
  const inputName = `input.${ext}`;
  const outputName = 'output.pcm';
  const args = buildFfmpegArgs(inputName, outputName);

  onProgress?.(4, 'Browser decoder rejected packet — starting FFmpeg WASM repair decoder...');
  const inputBuffer = await file.arrayBuffer();
  if (signal?.aborted) throw new Error('Transcription cancelled.');

  const workerBlob = new Blob([buildFfmpegWorkerScript()], { type: 'text/javascript' });
  const workerUrl = URL.createObjectURL(workerBlob);
  const worker = new Worker(workerUrl, { type: 'module' });

  try {
    const pcmBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort);
        worker.onmessage = null;
        worker.onerror = null;
      };
      const onAbort = () => {
        cleanup();
        worker.terminate();
        reject(new Error('Transcription cancelled.'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as
          | { type: 'status'; message: string; pct: number }
          | { type: 'done'; pcmBuffer: ArrayBuffer }
          | { type: 'error'; message: string };
        if (data.type === 'status') {
          onProgress?.(data.pct, data.message);
        } else if (data.type === 'done') {
          cleanup();
          resolve(data.pcmBuffer);
        } else if (data.type === 'error') {
          cleanup();
          reject(new Error(data.message));
        }
      };

      worker.onerror = (event) => {
        cleanup();
        reject(new Error(event.message || 'FFmpeg worker failed to initialize.'));
      };

      worker.postMessage(
        {
          coreURL: FFMPEG_CORE_JS,
          wasmURL: FFMPEG_CORE_WASM,
          inputName,
          outputName,
          inputBuffer,
          args,
        },
        [inputBuffer]
      );
    });

    const samples = pcmF32BytesToFloat32(new Uint8Array(pcmBuffer));
    if (samples.length === 0) {
      throw new Error('NO_AUDIO_TRACK');
    }

    return {
      samples,
      duration: samples.length / 16000,
      isSilent: detectSilence(samples),
      method: 'ffmpeg-wasm',
    };
  } finally {
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
  }
}

function formatUnderlyingError(err: unknown): string {
  if (err instanceof DOMException) {
    return `${err.name}: ${err.message || 'DOMException'}`;
  }
  if (err instanceof Error) {
    return err.name && err.name !== 'Error' ? `${err.name}: ${err.message}` : err.message;
  }
  return String(err);
}

export async function extractAudio16kHz(
  file: File,
  onProgress?: (pct: number, message: string) => void,
  signal?: AbortSignal
): Promise<ExtractedAudio> {
  const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
  console.info(
    `[CueCraft Audio] Starting extraction for "${file.name}" (${sizeMB} MB, ${file.type || 'unknown MIME'})`
  );

  // Step 1: Fast path — standard AudioContext.decodeAudioData()
  let step1Error = '';
  try {
    console.info('[CueCraft Audio] Step 1: Trying AudioContext.decodeAudioData()...');
    const decoded = await decodeFastPath(file);
    console.info(
      `[CueCraft Audio] Step 1 succeeded (${decoded.duration.toFixed(2)}s, ${decoded.samples.length} samples @ 16kHz, silent=${decoded.isSilent})`
    );
    return decoded;
  } catch (fastErr) {
    if (signal?.aborted) {
      throw new Error('Transcription cancelled.');
    }
    step1Error = formatUnderlyingError(fastErr);
    console.warn(`[CueCraft Audio] Step 1 decodeAudioData() failed -> ${step1Error}`);
  }

  // Step 2: Automatic fallback — capture audio track directly from HTML5 <video> element
  let step2Error = '';
  onProgress?.(
    0,
    `Direct decode failed (${step1Error}). Capturing audio directly from video player...`
  );
  try {
    console.info('[CueCraft Audio] Step 2: Falling back to HTML5 <video> + ScriptProcessorNode capture...');
    const captured = await extractViaVideoElement(file, onProgress, signal);
    console.info(
      `[CueCraft Audio] Step 2 succeeded (${captured.duration.toFixed(2)}s, ${captured.samples.length} samples @ 16kHz, silent=${captured.isSilent})`
    );
    return captured;
  } catch (fallbackErr) {
    if (signal?.aborted) {
      throw new Error('Transcription cancelled.');
    }
    step2Error = formatUnderlyingError(fallbackErr);
    if (step2Error === 'Transcription cancelled.') {
      throw fallbackErr;
    }
    console.warn(`[CueCraft Audio] Step 2 video capture failed -> ${step2Error}. Trying Step 3 FFmpeg WASM...`);
  }

  // Step 3: Deep fallback — single-threaded FFmpeg WASM decoder inside a Blob Worker
  try {
    console.info('[CueCraft Audio] Step 3: Falling back to FFmpeg WASM repair decoder...');
    const repaired = await extractViaFfmpegWasm(file, onProgress, signal);
    console.info(
      `[CueCraft Audio] Step 3 succeeded (${repaired.duration.toFixed(2)}s, ${repaired.samples.length} samples @ 16kHz, silent=${repaired.isSilent})`
    );
    return repaired;
  } catch (ffmpegErr) {
    if (signal?.aborted) {
      throw new Error('Transcription cancelled.');
    }
    const step3Error = formatUnderlyingError(ffmpegErr);
    if (step3Error === 'Transcription cancelled.') {
      throw ffmpegErr;
    }
    console.warn(`[CueCraft Audio] Step 3 FFmpeg WASM failed -> ${step3Error}`);

    if (/NO_AUDIO_TRACK/i.test(step3Error)) {
      throw new Error(
        `No audio track found in "${file.name}". Step 1: ${step1Error} | Step 2: ${step2Error} | Step 3 (FFmpeg): ${step3Error}`
      );
    }
    throw new Error(
      `Could not extract audio from "${file.name}". Step 1 (decodeAudioData): ${step1Error}. Step 2 (video capture): ${step2Error}. Step 3 (FFmpeg WASM): ${step3Error}.`
    );
  }
}
