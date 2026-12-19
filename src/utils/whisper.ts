import { CaptionSegment, TranscriptionState, WhisperModelId } from '../types';
import { normalizeWhisperChunks, RawWhisperResult } from './subtitles';

interface TransformersModule {
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>
  ) => Promise<(audio: Float32Array, options?: Record<string, unknown>) => Promise<RawWhisperResult>>;
  env?: {
    allowLocalModels?: boolean;
    useBrowserCache?: boolean;
  };
}

let cachedModulePromise: Promise<TransformersModule> | null = null;
const cachedPipelines = new Map<string, Awaited<ReturnType<TransformersModule['pipeline']>>>();

async function detectPreferredBackend(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (nav.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // Gracefully fall back to WASM
  }
  return 'wasm';
}

async function loadTransformers(): Promise<TransformersModule> {
  if (!cachedModulePromise) {
    // Use the explicit ESM browser bundle so jsDelivr always returns valid ES module exports
    const cdnUrl =
      'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js';
    cachedModulePromise = import(/* @vite-ignore */ cdnUrl)
      .then((mod) => {
        const tf = mod as unknown as TransformersModule;
        if (!tf || typeof tf.pipeline !== 'function') {
          throw new Error('Transformers.js failed to export pipeline().');
        }
        if (tf.env) {
          tf.env.allowLocalModels = false;
          tf.env.useBrowserCache = true;
        }
        return tf;
      })
      .catch((err) => {
        cachedModulePromise = null;
        throw err;
      });
  }
  return cachedModulePromise;
}

export async function transcribeAudioLocal(
  audioData: Float32Array,
  modelId: WhisperModelId,
  durationHint: number,
  onProgress: (state: TranscriptionState) => void,
  signal?: AbortSignal
): Promise<CaptionSegment[]> {
  const checkAborted = () => {
    if (signal?.aborted) {
      throw new Error('Transcription cancelled.');
    }
  };

  checkAborted();
  let backend = await detectPreferredBackend();

  onProgress({
    status: 'loading-model',
    progress: 10,
    backend,
    message: `Preparing ${modelId.replace('Xenova/', '')} (${backend.toUpperCase()})...`,
  });

  const transformers = await loadTransformers();
  checkAborted();

  // Track aggregate progress across multiple ONNX files (encoder, decoder, tokenizer)
  const fileProgress = new Map<string, { loaded: number; total: number }>();

  const buildPipeline = async (device: 'webgpu' | 'wasm') => {
    fileProgress.clear();
    const dtype =
      device === 'webgpu'
        ? { encoder_model: 'fp32', decoder_model_merged: 'q4' }
        : 'q8';

    return transformers.pipeline('automatic-speech-recognition', modelId, {
      device,
      dtype,
      progress_callback: (info: {
        status?: string;
        progress?: number;
        file?: string;
        loaded?: number;
        total?: number;
      }) => {
        if (signal?.aborted) return;
        if (info.file && typeof info.loaded === 'number' && typeof info.total === 'number' && info.total > 0) {
          fileProgress.set(info.file, { loaded: info.loaded, total: info.total });
          let sumLoaded = 0;
          let sumTotal = 0;
          fileProgress.forEach((v) => {
            sumLoaded += v.loaded;
            sumTotal += v.total;
          });
          const overallPct = sumTotal > 0 ? (sumLoaded / sumTotal) * 100 : 0;
          onProgress({
            status: 'loading-model',
            progress: Math.min(82, Math.max(12, Math.round(12 + overallPct * 0.7))),
            backend: device,
            message: `Downloading ${modelId.replace('Xenova/', '')} (${Math.round(overallPct)}%)`,
          });
        } else if (info.status === 'progress' && typeof info.progress === 'number') {
          onProgress({
            status: 'loading-model',
            progress: Math.min(82, Math.max(12, Math.round(12 + info.progress * 0.7))),
            backend: device,
            message: `Downloading ${info.file || 'AI model weights'} (${Math.round(info.progress)}%)`,
          });
        }
      },
    });
  };

  const getPipeline = async (device: 'webgpu' | 'wasm') => {
    const key = `${modelId}::${device}`;
    const existing = cachedPipelines.get(key);
    if (existing) return existing;
    const created = await buildPipeline(device);
    cachedPipelines.set(key, created);
    return created;
  };

  const runInference = async (device: 'webgpu' | 'wasm') => {
    const transcriber = await getPipeline(device);
    checkAborted();

    onProgress({
      status: 'transcribing',
      progress: 86,
      backend: device,
      message: `Transcribing speech locally (${device.toUpperCase()})...`,
    });

    const inferenceOpts: Record<string, unknown> = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    };
    if (!modelId.endsWith('.en')) {
      inferenceOpts.task = 'transcribe';
    }

    return transcriber(audioData, inferenceOpts);
  };

  let result: RawWhisperResult;
  try {
    result = await runInference(backend);
  } catch (err) {
    checkAborted();
    if (backend === 'webgpu') {
      backend = 'wasm';
      onProgress({
        status: 'loading-model',
        progress: 18,
        backend: 'wasm',
        message: 'WebGPU unavailable — falling back to WASM automatically...',
      });
      result = await runInference('wasm');
    } else {
      const detail = err instanceof Error ? err.message : 'Unknown error';
      throw new Error(
        `Local AI transcription could not start (${detail}). Check your internet connection for the initial model download or try Chrome/Edge.`
      );
    }
  }

  checkAborted();

  const segments = normalizeWhisperChunks(result, durationHint, 5);

  if (segments.length === 0) {
    onProgress({
      status: 'error',
      progress: 0,
      backend,
      message: '',
      error: 'No speech was detected in this video audio track. Try a clearer clip or switch to Whisper Base.',
    });
    return [];
  }

  onProgress({
    status: 'done',
    progress: 100,
    backend,
    message: `Auto-generated ${segments.length} timed captions locally.`,
  });

  return segments;
}
