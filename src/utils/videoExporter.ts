import { AspectRatioMode, CaptionSegment, DemoScene, SubtitleStyle, VideoExportState } from '../types';
import { renderDemoSceneFrame, renderSubtitleOverlay } from './canvasRenderer';
import { findActiveCaption } from './subtitles';

interface BurnInExportOptions {
  videoEl: HTMLVideoElement | null;
  isDemoMode: boolean;
  aspectRatio: AspectRatioMode;
  demoScenes: DemoScene[];
  demoImages: Record<string, HTMLImageElement>;
  duration: number;
  captions: CaptionSegment[];
  style: SubtitleStyle;
  onProgress: (state: VideoExportState) => void;
  signal: AbortSignal;
}

function selectBestMimeType(): { mimeType: string; ext: string; label: string } {
  const candidates = [
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9)' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8)' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264)' },
    { mimeType: 'video/mp4', ext: 'mp4', label: 'MP4' },
    { mimeType: 'video/webm', ext: 'webm', label: 'WebM' },
  ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm', label: 'WebM' };
}

export async function exportBurnedInVideo({
  videoEl,
  isDemoMode,
  aspectRatio,
  demoScenes,
  demoImages,
  duration,
  captions,
  style,
  onProgress,
  signal,
}: BurnInExportOptions): Promise<void> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser. Try Chrome or Edge.');
  }

  const isPortrait = aspectRatio === '9:16';
  const hasVideoDims = !isDemoMode && videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0;
  let width = isPortrait ? 720 : 1280;
  let height = isPortrait ? 1280 : 720;
  if (hasVideoDims && videoEl) {
    const vidPortrait = videoEl.videoHeight > videoEl.videoWidth;
    if (vidPortrait === isPortrait) {
      if (isPortrait) {
        width = Math.min(1080, Math.max(720, videoEl.videoWidth));
        height = Math.round((width * 16) / 9);
      } else {
        width = Math.min(1920, Math.max(1280, videoEl.videoWidth));
        height = Math.round((width * 9) / 16);
      }
    }
  }

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = width;
  exportCanvas.height = height;
  const ctx = exportCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas recording context.');
  }

  const { mimeType, ext, label } = selectBestMimeType();
  const canvasStream = exportCanvas.captureStream(30);

  // Merge audio track from uploaded video if available
  const combinedTracks = [...canvasStream.getVideoTracks()];
  let audioCtx: AudioContext | null = null;
  if (!isDemoMode && videoEl) {
    try {
      const capFn =
        (videoEl as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream })
          .captureStream ||
        (videoEl as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
      if (capFn) {
        const videoStream = capFn.call(videoEl);
        videoStream.getAudioTracks().forEach((t) => combinedTracks.push(t));
      }
    } catch {
      // Proceed silently with video-only burn-in if audio capture is restricted
    }
  }

  const finalStream = new MediaStream(combinedTracks);
  const recorder = new MediaRecorder(finalStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  onProgress({
    status: 'recording',
    progress: 0,
    formatLabel: label,
    message: `Preparing ${label} export (${width}×${height})...`,
  });

  const targetDuration = Math.max(1, duration);
  let rafId = 0;

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      cancelAnimationFrame(rafId);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      if (!isDemoMode && videoEl) {
        videoEl.pause();
      }
    };

    signal.addEventListener(
      'abort',
      () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        cleanup();
        reject(new Error('Export cancelled.'));
      },
      { once: true }
    );

    recorder.onerror = () => {
      cleanup();
      reject(new Error('Video encoding failed in the browser MediaRecorder.'));
    };

    recorder.onstop = () => {
      cleanup();
      if (signal.aborted) return;
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cuecraft-captioned.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onProgress({
        status: 'done',
        progress: 100,
        formatLabel: label,
        message: `Downloaded cuecraft-captioned.${ext}`,
      });
      resolve();
    };

    const startTime = performance.now();
    if (!isDemoMode && videoEl) {
      videoEl.currentTime = 0;
      videoEl.muted = true;
      videoEl.play().catch(() => {});
    }

    recorder.start(200);

    const drawFrame = () => {
      if (signal.aborted) return;

      let currentTime = 0;
      if (!isDemoMode && videoEl) {
        currentTime = videoEl.currentTime;
        ctx.fillStyle = '#050608';
        ctx.fillRect(0, 0, width, height);
        const vw = videoEl.videoWidth || width;
        const vh = videoEl.videoHeight || height;
        const fitScale = Math.min(width / vw, height / vh);
        const drawW = vw * fitScale;
        const drawH = vh * fitScale;
        ctx.drawImage(videoEl, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
      } else {
        currentTime = (performance.now() - startTime) / 1000;
        renderDemoSceneFrame(ctx, width, height, Math.min(currentTime, targetDuration), demoScenes, demoImages, true);
      }

      const activeCap = findActiveCaption(captions, currentTime);
      renderSubtitleOverlay(ctx, width, height, activeCap, currentTime, style);

      const pct = Math.min(99, Math.round((currentTime / targetDuration) * 100));
      onProgress({
        status: 'recording',
        progress: pct,
        formatLabel: label,
        message: `Rendering ${label}... ${pct}% (${currentTime.toFixed(1)}s / ${targetDuration.toFixed(1)}s)`,
      });

      const finished = isDemoMode
        ? currentTime >= targetDuration
        : Boolean(videoEl && (videoEl.ended || currentTime >= targetDuration - 0.05));

      if (finished) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
  });
}
