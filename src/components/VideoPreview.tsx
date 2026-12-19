import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AspectRatioMode, CaptionSegment, DemoScene, SubtitleStyle } from '../types';
import { renderDemoSceneFrame, renderSubtitleOverlay } from '../utils/canvasRenderer';
import { findActiveCaption, formatTimeDisplay } from '../utils/subtitles';

interface VideoPreviewProps {
  videoUrl: string | null;
  videoFileName: string | null;
  isDemoMode: boolean;
  demoScenes: DemoScene[];
  demoImages: Record<string, HTMLImageElement>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  captions: CaptionSegment[];
  style: SubtitleStyle;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  aspectRatio: AspectRatioMode;
  onAspectRatioChange: (mode: AspectRatioMode) => void;
  onVideoDimensions?: (width: number, height: number) => void;
  onTimeUpdate: (time: number) => void;
  onDurationChange: (dur: number) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onUploadFile: (file: File) => void;
  onLoadDemo: () => void;
  onEnded: () => void;
}

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  videoUrl,
  videoFileName,
  isDemoMode,
  demoScenes,
  demoImages,
  videoRef,
  captions,
  style,
  currentTime,
  duration,
  isPlaying,
  volume,
  isMuted,
  aspectRatio,
  onAspectRatioChange,
  onVideoDimensions,
  onTimeUpdate,
  onDurationChange,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onUploadFile,
  onLoadDemo,
  onEnded,
}) => {
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageFileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const hasMedia = Boolean(videoUrl) || isDemoMode;
  const isPortrait = aspectRatio === '9:16';
  const canvasWidth = isPortrait ? 720 : 1280;
  const canvasHeight = isPortrait ? 1280 : 720;

  // Render synchronized canvas overlay (and demo cinema frames when in demo mode)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    if (isDemoMode) {
      renderDemoSceneFrame(ctx, width, height, currentTime, demoScenes, demoImages, isPlaying);
    }

    const active = findActiveCaption(captions, currentTime);
    renderSubtitleOverlay(ctx, width, height, active, currentTime, style);
  }, [captions, currentTime, demoImages, demoScenes, isDemoMode, isPlaying, style, canvasWidth, canvasHeight]);

  // Ensure fonts trigger an immediate repaint once loaded from Google Fonts
  useEffect(() => {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        const canvas = overlayCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (isDemoMode) {
          renderDemoSceneFrame(
            ctx,
            canvas.width,
            canvas.height,
            currentTime,
            demoScenes,
            demoImages,
            isPlaying
          );
        }
        const active = findActiveCaption(captions, currentTime);
        renderSubtitleOverlay(ctx, canvas.width, canvas.height, active, currentTime, style);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style.fontFamily, style.fontWeight]);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('video/') || file.type.startsWith('audio/'))) {
      onUploadFile(file);
    }
  };

  const activeSceneLabel = isDemoMode
    ? demoScenes.find((s) => currentTime >= s.start && currentTime < s.end)?.label ||
      demoScenes[demoScenes.length - 1]?.label
    : videoFileName;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <section
      aria-label="Live Video Preview"
      className="flex-1 min-w-0 h-full bg-[#0B0D10] flex flex-col justify-between p-4 lg:p-6 min-h-0 overflow-hidden"
    >
      {/* Top quiet context line + 9:16 / 16:9 frame ratio toggle */}
      <div className="flex items-center justify-between gap-4 pb-3 shrink-0 min-h-[32px]">
        <div className="flex items-center gap-2 text-xs text-[#7D8799] truncate">
          {hasMedia ? (
            <>
              <span className="font-medium text-[#CBD5E1] truncate">
                {isDemoMode ? 'Sample Demo Reel' : videoFileName || 'Loaded Video'}
              </span>
              {activeSceneLabel && isDemoMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeSceneLabel}</span>
                </>
              )}
            </>
          ) : (
            <span>{isPortrait ? '9:16 Vertical Stage' : '16:9 Landscape Stage'}</span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Video aspect ratio"
            className="inline-flex rounded-lg bg-[#141820] border border-[#252B36] p-0.5"
          >
            {(['9:16', '16:9'] as AspectRatioMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={aspectRatio === mode}
                onClick={() => onAspectRatioChange(mode)}
                className={`px-2 py-1 rounded-md font-mono-tabular text-[11px] font-medium transition-colors cursor-pointer ${
                  aspectRatio === mode
                    ? 'bg-[#E5A00D] text-[#0B0D10]'
                    : 'text-[#8E99AD] hover:text-[#F3F5F8]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          {hasMedia && (
            <span className="font-mono-tabular text-[11px] text-[#647084] whitespace-nowrap shrink-0 hidden sm:inline">
              {canvasWidth} × {canvasHeight}
            </span>
          )}
        </div>
      </div>

      {/* Main Responsive Viewport (9:16 Portrait or 16:9 Landscape) */}
      <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative rounded-xl overflow-hidden bg-[#050608] border transition-colors ${
            isPortrait
              ? 'aspect-[9/16] h-full max-h-full w-auto max-w-full'
              : 'aspect-video w-full max-w-[920px] max-h-full'
          } ${isDragging ? 'border-[#E5A00D]' : 'border-[#20252E]'}`}
        >
          {/* Real HTML5 Video Element (hidden in Demo Mode) */}
          <video
            ref={videoRef}
            src={videoUrl || undefined}
            playsInline
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              onDurationChange(el.duration || 0);
              if (el.videoWidth > 0 && el.videoHeight > 0) {
                onVideoDimensions?.(el.videoWidth, el.videoHeight);
              }
            }}
            onEnded={onEnded}
            onClick={hasMedia ? onTogglePlay : undefined}
            className={`w-full h-full object-contain ${
              videoUrl && !isDemoMode ? 'block cursor-pointer' : 'hidden'
            }`}
          />

          {/* Synchronized Subtitle Overlay Canvas (+ Demo Scene Canvas) */}
          <canvas
            ref={overlayCanvasRef}
            data-testid="subtitle-canvas"
            width={canvasWidth}
            height={canvasHeight}
            onClick={hasMedia ? onTogglePlay : undefined}
            className={`absolute inset-0 w-full h-full ${
              isDemoMode ? 'cursor-pointer' : 'pointer-events-none'
            } ${hasMedia ? 'block' : 'hidden'}`}
          />

          {/* Empty Upload / Demo State */}
          {!hasMedia && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-gradient-to-b from-[#11151C] to-[#090B0E]">
              <input
                ref={stageFileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*,audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadFile(file);
                  e.target.value = '';
                }}
              />

              <div className="h-12 w-12 rounded-xl bg-[#181C24] border border-[#282F3B] flex items-center justify-center text-[#E5A00D] mb-4">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>

              <h1 className="text-lg font-semibold text-[#F3F5F8] tracking-tight">
                Start with a local video or explore the demo
              </h1>
              <p className="mt-1.5 text-xs text-[#8E99AD] max-w-md leading-relaxed">
                Drop an MP4, WebM, or MOV file here. Audio extraction, Whisper AI transcription,
                live subtitle styling, and video exports all run privately inside your browser.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => stageFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1F28] hover:bg-[#232A36] border border-[#2E3645] text-xs font-semibold text-[#F3F5F8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
                >
                  <Upload className="h-3.5 w-3.5 text-[#94A0B2]" aria-hidden="true" />
                  <span>Upload Video</span>
                </button>

                <button
                  type="button"
                  onClick={onLoadDemo}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E5A00D] hover:bg-[#F2B126] text-xs font-semibold text-[#0B0D10] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Load Sample Demo</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transport & Caption Timeline Scrubber */}
      <div className="mt-4 rounded-xl border border-[#20252E] bg-[#12151A] px-4 py-3 shrink-0 space-y-2.5">
        {/* Visual Timeline Track with Caption Blocks */}
        <div className="relative h-6 flex items-center">
          <div className="relative w-full h-3 rounded bg-[#1B2029] overflow-hidden">
            {duration > 0 &&
              captions.map((cap) => {
                const leftPct = Math.max(0, (cap.start / duration) * 100);
                const widthPct = Math.max(0.8, ((cap.end - cap.start) / duration) * 100);
                const isActive = currentTime >= cap.start && currentTime <= cap.end;
                return (
                  <div
                    key={cap.id}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute top-0 bottom-0 rounded-[2px] border-r border-[#0B0D10]/70 transition-colors ${
                      isActive ? 'bg-[#E5A00D]/80' : 'bg-[#3C4659]/75'
                    }`}
                  />
                );
              })}

            {/* Playhead indicator */}
            <div
              style={{ left: `${progressPct}%` }}
              className="absolute top-0 bottom-0 w-[2px] bg-[#F8FAFC] shadow-[0_0_6px_rgba(248,250,252,0.8)] pointer-events-none"
            />
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, duration)}
            step={0.05}
            value={Math.min(currentTime, Math.max(0.1, duration))}
            disabled={!hasMedia}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Timeline scrubber"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        {/* Transport Controls Row */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasMedia}
              onClick={() => onSeek(Math.max(0, currentTime - 3))}
              aria-label="Skip back 3 seconds"
              className="p-1.5 rounded-lg text-[#94A0B2] hover:text-[#F3F5F8] hover:bg-[#1C212B] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!hasMedia}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="h-8 w-8 rounded-lg bg-[#E5A00D] hover:bg-[#F2B126] disabled:bg-[#232934] disabled:text-[#5B6577] text-[#0B0D10] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              disabled={!hasMedia}
              onClick={() => onSeek(Math.min(duration, currentTime + 3))}
              aria-label="Skip forward 3 seconds"
              className="p-1.5 rounded-lg text-[#94A0B2] hover:text-[#F3F5F8] hover:bg-[#1C212B] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="ml-2 font-mono-tabular text-xs text-[#CBD5E1] whitespace-nowrap">
              <span>{formatTimeDisplay(currentTime)}</span>
              <span className="text-[#5B6577] mx-1.5">/</span>
              <span className="text-[#7D8799]">{formatTimeDisplay(duration)}</span>
            </div>
          </div>

          {/* Volume Control */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasMedia}
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-1.5 rounded-lg text-[#94A0B2] hover:text-[#F3F5F8] hover:bg-[#1C212B] disabled:opacity-35 transition-colors cursor-pointer"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              disabled={!hasMedia}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              className="studio-range w-20 hidden sm:block"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
