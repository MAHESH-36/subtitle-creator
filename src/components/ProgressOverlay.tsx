import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { TranscriptionState, VideoExportState } from '../types';

interface ProgressBannerProps {
  transcription: TranscriptionState;
  videoExport: VideoExportState;
  onCancelTranscription: () => void;
  onDismissTranscription: () => void;
  onCancelExport: () => void;
  onDismissExport: () => void;
}

export const ProgressBanner: React.FC<ProgressBannerProps> = ({
  transcription,
  videoExport,
  onCancelTranscription,
  onDismissTranscription,
  onCancelExport,
  onDismissExport,
}) => {
  const showTranscription = transcription.status !== 'idle';
  const showExport = videoExport.status !== 'idle';

  if (!showTranscription && !showExport) return null;

  const isTranscribing = ['extracting', 'loading-model', 'transcribing'].includes(
    transcription.status
  );

  return (
    <div className="shrink-0 flex flex-col">
      {showTranscription && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 lg:px-5 py-2 border-b border-[#20252E] flex items-center gap-3 text-xs ${
            transcription.status === 'error'
              ? 'bg-[#211517] text-[#FCA5A5]'
              : 'bg-[#141820] text-[#E6EAF0]'
          }`}
        >
          {transcription.status === 'error' ? (
            <AlertCircle className="h-4 w-4 text-[#F87171] shrink-0" aria-hidden="true" />
          ) : transcription.status === 'done' ? (
            <CheckCircle2 className="h-4 w-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
          ) : (
            <Loader2 className="h-4 w-4 text-[#E5A00D] animate-spin shrink-0" aria-hidden="true" />
          )}

          <span className="truncate font-medium">
            {transcription.status === 'error' ? transcription.error : transcription.message}
          </span>

          {transcription.backend && transcription.status !== 'error' && (
            <span className="hidden sm:inline font-mono-tabular text-[11px] text-[#7D8799] shrink-0">
              {transcription.backend.toUpperCase()}
            </span>
          )}

          {isTranscribing && (
            <div className="flex-1 max-w-xs h-1.5 rounded-full bg-[#242A35] overflow-hidden ml-auto">
              <div
                className="h-full bg-[#E5A00D] transition-all duration-200"
                style={{ width: `${Math.max(4, transcription.progress)}%` }}
              />
            </div>
          )}

          <span className="font-mono-tabular text-[11px] text-[#94A0B2] shrink-0 ml-auto">
            {Math.round(transcription.progress)}%
          </span>

          {isTranscribing ? (
            <button
              type="button"
              onClick={onCancelTranscription}
              className="px-2.5 py-1 rounded bg-[#242A35] hover:bg-[#313A4A] text-[11px] font-medium text-[#E6EAF0] transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={onDismissTranscription}
              aria-label="Dismiss transcription status"
              className="p-1 rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {showExport && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 lg:px-5 py-2 border-b border-[#20252E] flex items-center gap-3 text-xs ${
            videoExport.status === 'error'
              ? 'bg-[#211517] text-[#FCA5A5]'
              : 'bg-[#141820] text-[#E6EAF0]'
          }`}
        >
          {videoExport.status === 'error' ? (
            <AlertCircle className="h-4 w-4 text-[#F87171] shrink-0" aria-hidden="true" />
          ) : videoExport.status === 'done' ? (
            <CheckCircle2 className="h-4 w-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
          ) : (
            <Loader2 className="h-4 w-4 text-[#E5A00D] animate-spin shrink-0" aria-hidden="true" />
          )}

          <span className="truncate font-medium">
            {videoExport.status === 'error' ? videoExport.error : videoExport.message}
          </span>

          {videoExport.status === 'recording' && (
            <div className="flex-1 max-w-xs h-1.5 rounded-full bg-[#242A35] overflow-hidden ml-auto">
              <div
                className="h-full bg-[#E5A00D] transition-all duration-150"
                style={{ width: `${Math.max(2, videoExport.progress)}%` }}
              />
            </div>
          )}

          {videoExport.status === 'recording' ? (
            <button
              type="button"
              onClick={onCancelExport}
              className="px-2.5 py-1 rounded bg-[#242A35] hover:bg-[#313A4A] text-[11px] font-medium text-[#E6EAF0] transition-colors cursor-pointer shrink-0 ml-auto"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={onDismissExport}
              aria-label="Dismiss export status"
              className="p-1 rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0 ml-auto"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
