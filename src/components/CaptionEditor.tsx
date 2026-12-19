import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Loader2, Merge, Plus, Scissors, Search, Sparkles, Trash2 } from 'lucide-react';
import { CaptionSegment, TranscriptionState } from '../types';
import { formatTimeDisplay, parseTimeInput } from '../utils/subtitles';

interface CaptionEditorProps {
  captions: CaptionSegment[];
  activeCaptionId: string | null;
  duration: number;
  hasVideoFile: boolean;
  isDemoMode: boolean;
  transcription: TranscriptionState;
  onSeek: (time: number) => void;
  onUpdateCaption: (id: string, patch: Partial<CaptionSegment>) => void;
  onSplitCaption: (id: string) => void;
  onMergeCaption: (id: string) => void;
  onDeleteCaption: (id: string) => void;
  onAddCaption: () => void;
  onSplitAllToFiveWords: () => void;
  onLoadDemo: () => void;
  onStartTranscribe: () => void;
  onCancelTranscribe: () => void;
}

interface TimeInputProps {
  value: number;
  label: string;
  onCommit: (next: number) => void;
}

const TimeField: React.FC<TimeInputProps> = ({ value, label, onCommit }) => {
  const [draft, setDraft] = useState(formatTimeDisplay(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatTimeDisplay(value));
    }
  }, [value, focused]);

  const commit = () => {
    setFocused(false);
    const parsed = parseTimeInput(draft);
    if (parsed !== null) {
      onCommit(Number(parsed.toFixed(2)));
    } else {
      setDraft(formatTimeDisplay(value));
    }
  };

  return (
    <input
      type="text"
      value={draft}
      aria-label={label}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.currentTarget as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(formatTimeDisplay(value));
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      onClick={(e) => e.stopPropagation()}
      className="font-mono-tabular w-[68px] px-1.5 py-0.5 rounded bg-[#0D1015] border border-[#252B36] focus:border-[#E5A00D] text-[11px] text-[#E6EAF0] text-center outline-none transition-colors"
    />
  );
};

export const CaptionEditor: React.FC<CaptionEditorProps> = ({
  captions,
  activeCaptionId,
  duration,
  hasVideoFile,
  isDemoMode,
  transcription,
  onSeek,
  onUpdateCaption,
  onSplitCaption,
  onMergeCaption,
  onDeleteCaption,
  onAddCaption,
  onSplitAllToFiveWords,
  onLoadDemo,
  onStartTranscribe,
  onCancelTranscribe,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedError, setCopiedError] = useState(false);
  const activeCardRef = useRef<HTMLDivElement>(null);

  const handleCopyError = () => {
    if (!transcription.error) return;
    navigator.clipboard?.writeText(transcription.error).then(() => {
      setCopiedError(true);
      window.setTimeout(() => setCopiedError(false), 1800);
    }).catch(() => {});
  };

  const isTranscribing = ['extracting', 'loading-model', 'transcribing'].includes(
    transcription.status
  );

  const filteredCaptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return captions;
    return captions.filter((c) => c.text.toLowerCase().includes(q));
  }, [captions, searchQuery]);

  useEffect(() => {
    if (activeCardRef.current && !searchQuery) {
      activeCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeCaptionId, searchQuery]);

  return (
    <aside
      aria-label="Caption Editor"
      className="w-full lg:w-[340px] shrink-0 h-full border-r border-[#20252E] bg-[#12151A] flex flex-col min-h-0"
    >
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-[#20252E] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-[#F3F5F8] truncate">Captions</h2>
          <span className="font-mono-tabular text-xs text-[#7D8799]">
            {captions.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {captions.length > 0 && (
            <button
              type="button"
              onClick={onSplitAllToFiveWords}
              title="Split lengthy lines into 5-word timed captions"
              aria-label="Split captions into 5-word lines"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#1A1F28] hover:bg-[#232A36] border border-[#2A313E] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
            >
              <Scissors className="h-3 w-3 text-[#E5A00D]" aria-hidden="true" />
              <span>5w Split</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddCaption}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A1F28] hover:bg-[#232A36] border border-[#2A313E] text-xs font-medium text-[#E6EAF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
          >
            <Plus className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      {captions.length > 0 && (
        <div className="px-3 py-2 border-b border-[#1D222B] shrink-0">
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 text-[#647084] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search captions..."
              aria-label="Search captions"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0D1015] border border-[#232934] focus:border-[#E5A00D] text-xs text-[#E6EAF0] placeholder:text-[#5B6577] outline-none transition-colors"
            />
          </div>
        </div>
      )}

      {/* Scrollable Caption List */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-2.5 min-h-0">
        {captions.length === 0 ? (
          isTranscribing ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-5 py-10">
              <div className="h-11 w-11 rounded-xl bg-[#1A1F28] border border-[#2E3645] flex items-center justify-center text-[#E5A00D] mb-4">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#F3F5F8]">
                Auto-generating captions...
              </p>
              <p className="mt-1.5 text-xs text-[#8E99AD] leading-relaxed max-w-[240px]">
                {transcription.message || 'Listening to your video audio locally...'}
              </p>
              <div className="mt-4 w-full max-w-[220px] h-1.5 rounded-full bg-[#242A35] overflow-hidden">
                <div
                  className="h-full bg-[#E5A00D] transition-all duration-200"
                  style={{ width: `${Math.max(6, transcription.progress)}%` }}
                />
              </div>
              <div className="mt-2 font-mono-tabular text-[11px] text-[#7D8799]">
                {Math.round(transcription.progress)}%
                {transcription.backend ? ` · ${transcription.backend.toUpperCase()}` : ''}
              </div>
              <button
                type="button"
                onClick={onCancelTranscribe}
                className="mt-4 px-3.5 py-1.5 rounded-lg bg-[#1A1F28] hover:bg-[#232A36] border border-[#2E3645] text-xs font-medium text-[#CBD5E1] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : hasVideoFile && !isDemoMode ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-5 py-10">
              {transcription.status === 'error' ? (
                <>
                  <div className="h-11 w-11 rounded-xl bg-[#271719] border border-[#4B2327] flex items-center justify-center text-[#F87171] mb-4">
                    <AlertCircle className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-[#F3F5F8]">
                    Couldn’t auto-transcribe audio
                  </p>
                  <p className="mt-2 text-[11px] font-mono-tabular text-[#FCA5A5]/90 leading-relaxed w-full max-w-[296px] max-h-48 overflow-y-auto studio-scroll text-left bg-[#1D1214] border border-[#3F2024] rounded-lg p-2.5 break-words [overflow-wrap:anywhere]">
                    {transcription.error || 'No speech could be detected from this file.'}
                  </p>
                  {transcription.error && (
                    <button
                      type="button"
                      onClick={handleCopyError}
                      className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1A1F28] hover:bg-[#232A36] border border-[#2E3645] text-[11px] font-medium text-[#CBD5E1] transition-colors cursor-pointer"
                    >
                      {copiedError ? (
                        <>
                          <Check className="h-3 w-3 text-[#4ADE80]" aria-hidden="true" />
                          <span>Copied details</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy error details</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="h-11 w-11 rounded-xl bg-[#1A1F28] border border-[#2E3645] flex items-center justify-center text-[#E5A00D] mb-4">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-[#F3F5F8]">
                    Ready to generate captions
                  </p>
                  <p className="mt-1.5 text-xs text-[#8E99AD] leading-relaxed max-w-[235px]">
                    Extract audio and transcribe spoken words automatically inside your browser.
                  </p>
                </>
              )}
              <button
                type="button"
                onClick={onStartTranscribe}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E5A00D] hover:bg-[#F2B126] text-xs font-semibold text-[#0B0D10] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {transcription.status === 'error' ? 'Try Auto-Transcribe Again' : 'Auto-Generate Captions'}
                </span>
              </button>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center px-5 py-10">
              <p className="text-sm font-medium text-[#D6DCE6]">No captions yet</p>
              <p className="mt-1.5 text-xs text-[#7D8799] leading-relaxed max-w-[220px]">
                Upload a video and captions will be generated automatically from its audio, or try the demo.
              </p>
              <button
                type="button"
                onClick={onLoadDemo}
                className="mt-4 px-3.5 py-2 rounded-lg bg-[#1C212B] hover:bg-[#252C3A] border border-[#2E3645] text-xs font-medium text-[#E5A00D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
              >
                Load Sample Demo
              </button>
            </div>
          )
        ) : filteredCaptions.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#7D8799]">
            No captions match “{searchQuery}”.
          </div>
        ) : (
          filteredCaptions.map((segment) => {
            const globalIndex = captions.findIndex((c) => c.id === segment.id);
            const isActive = segment.id === activeCaptionId;
            const canSplit = segment.end - segment.start >= 0.4;
            const canMerge = globalIndex >= 0 && globalIndex < captions.length - 1;

            return (
              <div
                key={segment.id}
                ref={isActive ? activeCardRef : undefined}
                data-caption-id={segment.id}
                className={`rounded-xl border transition-colors p-3 space-y-2 ${
                  isActive
                    ? 'bg-[#191D26] border-[#E5A00D]/70'
                    : 'bg-[#161920] border-[#222833] hover:border-[#313948]'
                }`}
              >
                {/* Header row: Index + Timestamp Inputs + Actions */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSeek(segment.start)}
                    aria-label={`Seek to caption ${globalIndex + 1} at ${formatTimeDisplay(segment.start)}`}
                    className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#8E99AD] hover:text-[#E5A00D] transition-colors cursor-pointer shrink-0"
                  >
                    <span className={isActive ? 'text-[#E5A00D] font-semibold' : ''}>
                      #{globalIndex + 1}
                    </span>
                  </button>

                  <div className="flex items-center gap-1">
                    <TimeField
                      value={segment.start}
                      label={`Start time for caption ${globalIndex + 1}`}
                      onCommit={(nextStart) => {
                        const clamped = Math.max(0, Math.min(nextStart, segment.end - 0.1));
                        onUpdateCaption(segment.id, { start: clamped });
                      }}
                    />
                    <span className="text-[10px] text-[#5B6577]" aria-hidden="true">
                      –
                    </span>
                    <TimeField
                      value={segment.end}
                      label={`End time for caption ${globalIndex + 1}`}
                      onCommit={(nextEnd) => {
                        const ceiling = duration > 0 ? Math.max(duration, nextEnd) : nextEnd;
                        const clamped = Math.max(segment.start + 0.1, Math.min(nextEnd, ceiling));
                        onUpdateCaption(segment.id, { end: clamped });
                      }}
                    />
                  </div>
                </div>

                {/* Editable Text */}
                <textarea
                  value={segment.text}
                  rows={2}
                  aria-label={`Text for caption ${globalIndex + 1}`}
                  onFocus={() => onSeek(segment.start)}
                  onChange={(e) => onUpdateCaption(segment.id, { text: e.target.value })}
                  placeholder="Enter caption text..."
                  className="w-full rounded-lg bg-[#0D1015] border border-[#232934] focus:border-[#E5A00D] px-2.5 py-2 text-[13px] leading-snug text-[#F1F5F9] placeholder:text-[#555F71] outline-none resize-none transition-colors"
                />

                {/* Action Row */}
                <div className="flex items-center justify-between pt-0.5">
                  <span className="font-mono-tabular text-[11px] text-[#647084]">
                    {(segment.end - segment.start).toFixed(1)}s
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSplitCaption(segment.id)}
                      disabled={!canSplit}
                      title="Split segment in half"
                      aria-label={`Split caption ${globalIndex + 1}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#A9B4C6] hover:text-[#F3F5F8] hover:bg-[#232A36] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Scissors className="h-3 w-3" aria-hidden="true" />
                      <span>Split</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMergeCaption(segment.id)}
                      disabled={!canMerge}
                      title="Merge with next segment"
                      aria-label={`Merge caption ${globalIndex + 1} with next`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#A9B4C6] hover:text-[#F3F5F8] hover:bg-[#232A36] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Merge className="h-3 w-3" aria-hidden="true" />
                      <span>Merge</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteCaption(segment.id)}
                      title="Delete segment"
                      aria-label={`Delete caption ${globalIndex + 1}`}
                      className="inline-flex items-center justify-center p-1.5 rounded-md text-[#8E99AD] hover:text-[#F87171] hover:bg-[#2B1B1E] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
