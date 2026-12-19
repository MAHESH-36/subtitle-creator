import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CaptionEditor } from './components/CaptionEditor';
import { Header } from './components/Header';
import { ProgressBanner } from './components/ProgressOverlay';
import { StyleInspector } from './components/StyleInspector';
import { VideoPreview } from './components/VideoPreview';
import {
  AspectRatioMode,
  CaptionSegment,
  SubtitleStyle,
  SubtitleTemplate,
  TemplateId,
  TranscriptionState,
  VideoExportState,
  WhisperModelId,
} from './types';
import { extractAudio16kHz } from './utils/audio';
import { buildStandaloneHtml } from './utils/standaloneHtml';
import {
  addCaptionAfter,
  deleteCaptionById,
  findActiveCaption,
  generateASS,
  generateSRT,
  generateVTT,
  mergeWithNextCaption,
  rechunkCaptions,
  sortCaptions,
  splitCaptionSegment,
  triggerTextDownload,
} from './utils/subtitles';
import {
  DEFAULT_TEMPLATE,
  DEMO_CAPTIONS,
  DEMO_DURATION,
  DEMO_SCENES,
} from './utils/templates';
import { exportBurnedInVideo } from './utils/videoExporter';
import { transcribeAudioLocal } from './utils/whisper';

type MobileTab = 'captions' | 'preview' | 'style';

const INITIAL_TRANSCRIPTION: TranscriptionState = {
  status: 'idle',
  progress: 0,
  message: '',
  backend: null,
};

const INITIAL_EXPORT: VideoExportState = {
  status: 'idle',
  progress: 0,
  message: '',
  formatLabel: '',
};

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const demoRafRef = useRef<number>(0);
  const demoLastTickRef = useRef<number>(0);
  const exportAbortRef = useRef<AbortController | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoImages, setDemoImages] = useState<Record<string, HTMLImageElement>>({});

  const [captions, setCaptions] = useState<CaptionSegment[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState<TemplateId | null>(DEFAULT_TEMPLATE.id);
  const [style, setStyle] = useState<SubtitleStyle>({ ...DEFAULT_TEMPLATE.style });
  const [modelId, setModelId] = useState<WhisperModelId>('Xenova/whisper-tiny.en');

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>('9:16');

  const [transcription, setTranscription] = useState<TranscriptionState>(INITIAL_TRANSCRIPTION);
  const [videoExport, setVideoExport] = useState<VideoExportState>(INITIAL_EXPORT);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('preview');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Preload local generated demo scene photographs once
  useEffect(() => {
    let mounted = true;
    const cache: Record<string, HTMLImageElement> = {};
    let loadedCount = 0;

    DEMO_SCENES.forEach((scene) => {
      const img = new Image();
      img.onload = () => {
        if (!mounted) return;
        cache[scene.imageUrl] = img;
        loadedCount += 1;
        if (loadedCount === DEMO_SCENES.length || Object.keys(cache).length > 0) {
          setDemoImages({ ...cache });
        }
      };
      img.src = scene.imageUrl;
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Revoke object URL on change/unmount
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  // Smooth RAF playback clock for Sample Demo mode
  useEffect(() => {
    if (!isDemoMode || !isPlaying) {
      cancelAnimationFrame(demoRafRef.current);
      return;
    }

    demoLastTickRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - demoLastTickRef.current) / 1000;
      demoLastTickRef.current = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= DEMO_DURATION) {
          return 0;
        }
        return next;
      });
      demoRafRef.current = requestAnimationFrame(tick);
    };

    demoRafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(demoRafRef.current);
  }, [isDemoMode, isPlaying]);

  // Sync volume & mute to real HTML5 video element
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted = isMuted;
  }, [volume, isMuted, videoUrl]);

  const handleCancelTranscribe = useCallback(() => {
    transcribeAbortRef.current?.abort();
    transcribeAbortRef.current = null;
    setTranscription(INITIAL_TRANSCRIPTION);
    showToast('Auto-transcription cancelled');
  }, [showToast]);

  const runTranscription = useCallback(
    async (file: File, activeModel: WhisperModelId, durationHint = 0) => {
      transcribeAbortRef.current?.abort();
      const controller = new AbortController();
      transcribeAbortRef.current = controller;

      setTranscription({
        status: 'extracting',
        progress: 4,
        backend: null,
        message: 'Extracting audio from video locally...',
      });

      try {
        const extracted = await extractAudio16kHz(
          file,
          (pct, message) => {
            if (!controller.signal.aborted) {
              setTranscription({
                status: 'extracting',
                progress: Math.min(20, Math.round(4 + pct * 0.16)),
                backend: null,
                message,
              });
            }
          },
          controller.signal
        );
        if (controller.signal.aborted) return;

        if (extracted.isSilent) {
          setTranscription({
            status: 'error',
            progress: 0,
            backend: null,
            message: '',
            error: 'No audible speech detected in this video audio track.',
          });
          return;
        }

        const effectiveDuration = extracted.duration || durationHint;
        if (effectiveDuration > 0) {
          setDuration((prev) => (prev > 0 ? prev : effectiveDuration));
        }

        const segments = await transcribeAudioLocal(
          extracted.samples,
          activeModel,
          effectiveDuration,
          (progressState) => {
            if (!controller.signal.aborted) {
              setTranscription(progressState);
            }
          },
          controller.signal
        );

        if (controller.signal.aborted) return;

        setCaptions(segments);
        if (segments.length > 0) {
          setCurrentTime(segments[0].start);
          if (videoRef.current) {
            videoRef.current.currentTime = segments[0].start;
          }
          showToast(`Auto-generated ${segments.length} captions`);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Local transcription failed. Try another video file or add captions manually.';
        if (message === 'Transcription cancelled.') {
          setTranscription(INITIAL_TRANSCRIPTION);
          return;
        }
        setTranscription({
          status: 'error',
          progress: 0,
          backend: null,
          message: '',
          error: message,
        });
      } finally {
        if (transcribeAbortRef.current === controller) {
          transcribeAbortRef.current = null;
        }
      }
    },
    [showToast]
  );

  const handleUploadFile = useCallback(
    (file: File) => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const nextUrl = URL.createObjectURL(file);
      setVideoFile(file);
      setVideoUrl(nextUrl);
      setIsDemoMode(false);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setCaptions([]);
      setMobileTab('preview');
      showToast(`Loaded ${file.name} — auto-generating captions...`);
      // Automatically generate subtitles immediately without requiring a second click
      void runTranscription(file, modelId, 0);
    },
    [modelId, runTranscription, showToast, videoUrl]
  );

  const handleLoadDemo = useCallback(() => {
    transcribeAbortRef.current?.abort();
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }
    setVideoFile(null);
    setIsDemoMode(true);
    setDuration(DEMO_DURATION);
    setCurrentTime(1.2);
    setIsPlaying(false);
    setCaptions(DEMO_CAPTIONS.map((c) => ({ ...c })));
    setTranscription(INITIAL_TRANSCRIPTION);
    setMobileTab('preview');
    showToast('Loaded sample demo with 12 short 9:16 captions');
  }, [showToast, videoUrl]);

  const handleTogglePlay = useCallback(() => {
    if (!videoUrl && !isDemoMode) return;
    if (isDemoMode) {
      setIsPlaying((prev) => !prev);
      return;
    }
    const el = videoRef.current;
    if (!el) return;
    if (el.paused || el.ended) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [isDemoMode, videoUrl]);

  const handleSeek = useCallback(
    (nextTime: number) => {
      const clamped = Math.max(0, duration > 0 ? Math.min(nextTime, duration) : nextTime);
      setCurrentTime(clamped);
      if (!isDemoMode && videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
    },
    [duration, isDemoMode]
  );

  // Keyboard shortcuts: Space (play/pause), Left/Right arrow (seek 2s)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!videoUrl && !isDemoMode) return;

      if (event.code === 'Space') {
        event.preventDefault();
        handleTogglePlay();
      } else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        handleSeek(currentTime - 2);
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        handleSeek(currentTime + 2);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, handleSeek, handleTogglePlay, isDemoMode, videoUrl]);

  const handleTranscribe = useCallback(() => {
    if (!videoFile) return;
    void runTranscription(videoFile, modelId, duration);
  }, [duration, modelId, runTranscription, videoFile]);

  const handleApplyTemplate = useCallback((template: SubtitleTemplate) => {
    setActiveTemplateId(template.id);
    setStyle({ ...template.style });
  }, []);

  const handleChangeStyle = useCallback((patch: Partial<SubtitleStyle>) => {
    setActiveTemplateId(null);
    setStyle((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateCaption = useCallback((id: string, patch: Partial<CaptionSegment>) => {
    setCaptions((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, ...patch } : c));
      return patch.start !== undefined ? sortCaptions(updated) : updated;
    });
  }, []);

  const handleSplitCaption = useCallback((id: string) => {
    setCaptions((prev) => splitCaptionSegment(prev, id));
    showToast('Caption split into two segments');
  }, [showToast]);

  const handleMergeCaption = useCallback((id: string) => {
    setCaptions((prev) => mergeWithNextCaption(prev, id));
    showToast('Merged with next caption');
  }, [showToast]);

  const handleDeleteCaption = useCallback((id: string) => {
    setCaptions((prev) => deleteCaptionById(prev, id));
  }, []);

  const handleAddCaption = useCallback(() => {
    setCaptions((prev) => addCaptionAfter(prev, currentTime, duration || 24));
    if (!duration) setDuration(24);
  }, [currentTime, duration]);

  const handleSplitAllToFiveWords = useCallback(() => {
    setCaptions((prev) => rechunkCaptions(prev, 5));
    showToast('Split captions into 5-word timed cues');
  }, [showToast]);

  const handleVideoDimensions = useCallback((vw: number, vh: number) => {
    if (vw > 0 && vh > 0) {
      setAspectRatio(vh >= vw ? '9:16' : '16:9');
    }
  }, []);

  const handleExportSRT = useCallback(() => {
    const content = generateSRT(captions, style.textTransform);
    triggerTextDownload(content, 'captions.srt', 'text/plain;charset=utf-8');
    showToast('Downloaded captions.srt');
  }, [captions, showToast, style.textTransform]);

  const handleExportVTT = useCallback(() => {
    const content = generateVTT(captions, style.textTransform);
    triggerTextDownload(content, 'captions.vtt', 'text/vtt;charset=utf-8');
    showToast('Downloaded captions.vtt');
  }, [captions, showToast, style.textTransform]);

  const handleExportASS = useCallback(() => {
    const assW = aspectRatio === '9:16' ? 1080 : 1280;
    const assH = aspectRatio === '9:16' ? 1920 : 720;
    const content = generateASS(captions, style, assW, assH);
    triggerTextDownload(content, 'captions.ass', 'text/plain;charset=utf-8');
    showToast(`Downloaded styled ${aspectRatio} captions.ass`);
  }, [aspectRatio, captions, showToast, style]);

  const handleDownloadStandaloneHtml = useCallback(() => {
    const html = buildStandaloneHtml();
    triggerTextDownload(html, 'index.html', 'text/html;charset=utf-8');
    showToast('Saved standalone index.html');
  }, [showToast]);

  const handleExportVideo = useCallback(async () => {
    if (!videoUrl && !isDemoMode) return;
    setIsPlaying(false);
    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      await exportBurnedInVideo({
        videoEl: videoRef.current,
        isDemoMode,
        aspectRatio,
        demoScenes: DEMO_SCENES,
        demoImages,
        duration: duration || DEMO_DURATION,
        captions,
        style,
        signal: controller.signal,
        onProgress: (state) => setVideoExport(state),
      });
      showToast('Burned-in video exported');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Video export failed.';
      if (msg === 'Export cancelled.') {
        setVideoExport(INITIAL_EXPORT);
        showToast('Video export cancelled');
      } else {
        setVideoExport({
          status: 'error',
          progress: 0,
          formatLabel: '',
          message: '',
          error: msg,
        });
      }
    } finally {
      exportAbortRef.current = null;
    }
  }, [aspectRatio, captions, demoImages, duration, isDemoMode, showToast, style, videoUrl]);

  const activeCaption = useMemo(
    () => findActiveCaption(captions, currentTime),
    [captions, currentTime]
  );

  const isBusy =
    ['extracting', 'loading-model', 'transcribing'].includes(transcription.status) ||
    videoExport.status === 'recording';

  const hasMedia = Boolean(videoUrl) || isDemoMode;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0D10] text-[#E6EAF0]">
      <Header
        hasVideoFile={Boolean(videoFile)}
        isDemoMode={isDemoMode}
        captionCount={captions.length}
        hasMedia={hasMedia}
        modelId={modelId}
        isBusy={isBusy}
        onModelChange={setModelId}
        onUploadFile={handleUploadFile}
        onTranscribe={handleTranscribe}
        onExportSRT={handleExportSRT}
        onExportVTT={handleExportVTT}
        onExportASS={handleExportASS}
        onExportVideo={handleExportVideo}
        onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
      />

      <ProgressBanner
        transcription={transcription}
        videoExport={videoExport}
        onCancelTranscription={handleCancelTranscribe}
        onDismissTranscription={() => setTranscription(INITIAL_TRANSCRIPTION)}
        onCancelExport={() => exportAbortRef.current?.abort()}
        onDismissExport={() => setVideoExport(INITIAL_EXPORT)}
      />

      {/* Mobile Tab Switcher */}
      <nav
        aria-label="Workspace panels"
        className="flex lg:hidden border-b border-[#20252E] bg-[#101318] shrink-0"
      >
        {(
          [
            { id: 'captions', label: `Captions (${captions.length})` },
            { id: 'preview', label: 'Preview' },
            { id: 'style', label: 'Style' },
          ] as { id: MobileTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`flex-1 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              mobileTab === tab.id
                ? 'border-[#E5A00D] text-[#F8FAFC]'
                : 'border-transparent text-[#7D8799]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Main 3-Panel Studio Workspace (plus Top Header = 4-Panel Layout) */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        <div
          className={`${
            mobileTab === 'captions' ? 'flex w-full' : 'hidden'
          } lg:flex lg:w-auto min-h-0 h-full shrink-0`}
        >
          <CaptionEditor
            captions={captions}
            activeCaptionId={activeCaption?.id ?? null}
            duration={duration}
            hasVideoFile={Boolean(videoFile)}
            isDemoMode={isDemoMode}
            transcription={transcription}
            onSeek={handleSeek}
            onUpdateCaption={handleUpdateCaption}
            onSplitCaption={handleSplitCaption}
            onMergeCaption={handleMergeCaption}
            onDeleteCaption={handleDeleteCaption}
            onAddCaption={handleAddCaption}
            onSplitAllToFiveWords={handleSplitAllToFiveWords}
            onLoadDemo={handleLoadDemo}
            onStartTranscribe={handleTranscribe}
            onCancelTranscribe={handleCancelTranscribe}
          />
        </div>

        <div
          className={`${
            mobileTab === 'preview' ? 'flex flex-1' : 'hidden'
          } lg:flex lg:flex-1 min-w-0 min-h-0 h-full`}
        >
          <VideoPreview
            videoUrl={videoUrl}
            videoFileName={videoFile?.name ?? null}
            isDemoMode={isDemoMode}
            demoScenes={DEMO_SCENES}
            demoImages={demoImages}
            videoRef={videoRef}
            captions={captions}
            style={style}
            currentTime={currentTime}
            duration={duration}
            isPlaying={isPlaying}
            volume={volume}
            isMuted={isMuted}
            aspectRatio={aspectRatio}
            onAspectRatioChange={setAspectRatio}
            onVideoDimensions={handleVideoDimensions}
            onTimeUpdate={setCurrentTime}
            onDurationChange={setDuration}
            onTogglePlay={handleTogglePlay}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0 && isMuted) setIsMuted(false);
            }}
            onToggleMute={() => setIsMuted((m) => !m)}
            onUploadFile={handleUploadFile}
            onLoadDemo={handleLoadDemo}
            onEnded={() => setIsPlaying(false)}
          />
        </div>

        <div
          className={`${
            mobileTab === 'style' ? 'flex w-full' : 'hidden'
          } lg:flex lg:w-auto min-h-0 h-full shrink-0`}
        >
          <StyleInspector
            activeTemplateId={activeTemplateId}
            style={style}
            onApplyTemplate={handleApplyTemplate}
            onChangeStyle={handleChangeStyle}
          />
        </div>
      </main>

      {/* Subtle Toast Confirmation */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 px-4 py-2 rounded-lg bg-[#1A1F28] border border-[#2F3847] text-xs font-medium text-[#F3F5F8] shadow-xl z-50 pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
