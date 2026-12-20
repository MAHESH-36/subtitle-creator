import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Palette, Sliders, Subtitles } from 'lucide-react';
import { CaptionEditor } from './components/CaptionEditor';
import { Header } from './components/Header';
import { MobileExportPanel } from './components/MobileExportPanel';
import { ProgressBanner } from './components/ProgressOverlay';
import { StyleInspector } from './components/StyleInspector';
import { VideoPreview } from './components/VideoPreview';
import {
  AspectRatioMode,
  AudioStats,
  CaptionSegment,
  MobilePanelTab,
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
  const extractedAudioRef = useRef<HTMLAudioElement>(null);
  const demoRafRef = useRef<number>(0);
  const demoLastTickRef = useRef<number>(0);
  const exportAbortRef = useRef<AbortController | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [extractedAudioUrl, setExtractedAudioUrl] = useState<string | null>(null);
  const [isPlayingExtractedAudio, setIsPlayingExtractedAudio] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoImages, setDemoImages] = useState<Record<string, HTMLImageElement>>({});

  const [captions, setCaptions] = useState<CaptionSegment[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState<TemplateId | null>(DEFAULT_TEMPLATE.id);
  const [style, setStyle] = useState<SubtitleStyle>({ ...DEFAULT_TEMPLATE.style });
  const [modelId, setModelId] = useState<WhisperModelId>('Xenova/whisper-tiny');

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>('9:16');
  const [audioStats, setAudioStats] = useState<AudioStats | null>(null);

  const [transcription, setTranscription] = useState<TranscriptionState>(INITIAL_TRANSCRIPTION);
  const [videoExport, setVideoExport] = useState<VideoExportState>(INITIAL_EXPORT);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobilePanelTab>('captions');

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

  // Revoke extracted WAV playback URL on change/unmount
  useEffect(() => {
    return () => {
      if (extractedAudioUrl) URL.revokeObjectURL(extractedAudioUrl);
    };
  }, [extractedAudioUrl]);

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

        setAudioStats(extracted.stats);
        setIsPlayingExtractedAudio(false);
        setExtractedAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(extracted.wavBlob);
        });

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
          controller.signal,
          extracted.stats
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
      setAudioStats(null);
      setIsPlayingExtractedAudio(false);
      setExtractedAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setMobileTab('captions');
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
    setAudioStats(null);
    setIsPlayingExtractedAudio(false);
    setExtractedAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCaptions(DEMO_CAPTIONS.map((c) => ({ ...c })));
    setTranscription(INITIAL_TRANSCRIPTION);
    setMobileTab('captions');
    showToast('Loaded sample demo with 12 short 9:16 captions');
  }, [showToast, videoUrl]);

  const handleTogglePlayExtractedAudio = useCallback(() => {
    const audioEl = extractedAudioRef.current;
    if (!audioEl || !extractedAudioUrl) return;
    if (audioEl.paused || audioEl.ended) {
      // Pause video preview so both audio tracks never clash
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        setIsPlaying(false);
      }
      audioEl.currentTime = 0;
      audioEl
        .play()
        .then(() => setIsPlayingExtractedAudio(true))
        .catch(() => setIsPlayingExtractedAudio(false));
    } else {
      audioEl.pause();
      audioEl.currentTime = 0;
      setIsPlayingExtractedAudio(false);
    }
  }, [extractedAudioUrl]);

  const handleTogglePlay = useCallback(() => {
    if (!videoUrl && !isDemoMode) return;
    if (extractedAudioRef.current && !extractedAudioRef.current.paused) {
      extractedAudioRef.current.pause();
      setIsPlayingExtractedAudio(false);
    }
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

  const handleVerticalPositionChange = useCallback(
    (verticalPosition: number) => {
      handleChangeStyle({ verticalPosition });
    },
    [handleChangeStyle]
  );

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
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#0B0D10] text-[#E6EAF0]">
      {/* Hidden player for exact normalized 16kHz WAV sent to Whisper */}
      <audio
        ref={extractedAudioRef}
        src={extractedAudioUrl ?? undefined}
        onEnded={() => setIsPlayingExtractedAudio(false)}
        onPause={() => setIsPlayingExtractedAudio(false)}
        className="hidden"
      />

      <Header
        hasVideoFile={Boolean(videoFile)}
        isDemoMode={isDemoMode}
        captionCount={captions.length}
        hasMedia={hasMedia}
        hasExtractedAudio={Boolean(extractedAudioUrl)}
        isPlayingExtractedAudio={isPlayingExtractedAudio}
        modelId={modelId}
        isBusy={isBusy}
        onModelChange={setModelId}
        onUploadFile={handleUploadFile}
        onTranscribe={handleTranscribe}
        onTogglePlayExtractedAudio={handleTogglePlayExtractedAudio}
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

      {/* Responsive Workspace: Top Preview + Bottom Tabs on mobile (< md), 3-Panel Studio on desktop (>= md) */}
      <main className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Live Video Preview (pinned top on mobile, center column on desktop) */}
        <div className="order-1 md:order-2 h-[48svh] min-h-[310px] max-h-[430px] shrink-0 border-b border-[#20252E] md:border-b-0 md:h-full md:max-h-none md:min-h-0 md:flex-1 md:min-w-0 flex">
          <VideoPreview
            videoUrl={videoUrl}
            videoFileName={videoFile?.name ?? null}
            isDemoMode={isDemoMode}
            demoScenes={DEMO_SCENES}
            demoImages={demoImages}
            videoRef={videoRef}
            captions={captions}
            style={style}
            audioStats={audioStats}
            currentTime={currentTime}
            duration={duration}
            isPlaying={isPlaying}
            volume={volume}
            isMuted={isMuted}
            aspectRatio={aspectRatio}
            onAspectRatioChange={setAspectRatio}
            onVerticalPositionChange={handleVerticalPositionChange}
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

        {/* Left Panel: Caption Editor */}
        <div
          className={`${
            mobileTab === 'captions' ? 'flex flex-1 min-h-0' : 'hidden'
          } order-2 md:order-1 md:flex md:flex-none md:w-auto md:h-full shrink-0 overflow-hidden`}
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

        {/* Right Panel on Desktop: Combined Templates + Styles */}
        <div className="hidden md:flex md:order-3 md:w-auto min-h-0 h-full shrink-0">
          <StyleInspector
            section="all"
            activeTemplateId={activeTemplateId}
            style={style}
            onApplyTemplate={handleApplyTemplate}
            onChangeStyle={handleChangeStyle}
          />
        </div>

        {/* Mobile Active Secondary Panel (Templates / Styles / Export) */}
        {mobileTab !== 'captions' && (
          <div className="flex md:hidden order-2 flex-1 min-h-0 overflow-hidden">
            {mobileTab === 'templates' && (
              <StyleInspector
                section="templates"
                activeTemplateId={activeTemplateId}
                style={style}
                onApplyTemplate={handleApplyTemplate}
                onChangeStyle={handleChangeStyle}
              />
            )}
            {mobileTab === 'styles' && (
              <StyleInspector
                section="styles"
                activeTemplateId={activeTemplateId}
                style={style}
                onApplyTemplate={handleApplyTemplate}
                onChangeStyle={handleChangeStyle}
              />
            )}
            {mobileTab === 'export' && (
              <MobileExportPanel
                hasVideoFile={Boolean(videoFile)}
                isDemoMode={isDemoMode}
                hasMedia={hasMedia}
                captionCount={captions.length}
                modelId={modelId}
                isBusy={isBusy}
                onModelChange={setModelId}
                onTranscribe={handleTranscribe}
                onExportSRT={handleExportSRT}
                onExportVTT={handleExportVTT}
                onExportASS={handleExportASS}
                onExportVideo={handleExportVideo}
                onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
              />
            )}
          </div>
        )}
      </main>

      {/* Thumb-Friendly Mobile Bottom Navigation (< md) */}
      <nav
        aria-label="Mobile workspace tabs"
        className="md:hidden shrink-0 grid grid-cols-4 border-t border-[#20252E] bg-[#101318] pb-[env(safe-area-inset-bottom)]"
      >
        {(
          [
            { id: 'captions', label: `Captions${captions.length > 0 ? ` (${captions.length})` : ''}`, icon: Subtitles },
            { id: 'templates', label: 'Templates', icon: Palette },
            { id: 'styles', label: 'Styles', icon: Sliders },
            { id: 'export', label: 'Export', icon: Download },
          ] as { id: MobilePanelTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`min-h-[54px] flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors cursor-pointer relative ${
                active ? 'text-[#E5A00D]' : 'text-[#8E99AD] hover:text-[#CBD5E1]'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-3 right-3 h-0.5 bg-[#E5A00D] rounded-b-full" />
              )}
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Subtle Toast Confirmation */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[68px] md:bottom-4 right-4 px-4 py-2 rounded-lg bg-[#1A1F28] border border-[#2F3847] text-xs font-medium text-[#F3F5F8] shadow-xl z-50 pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
