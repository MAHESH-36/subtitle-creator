import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileCode2,
  FileText,
  Film,
  Sparkles,
  Subtitles,
  Upload,
} from 'lucide-react';
import { WhisperModelId } from '../types';

interface HeaderProps {
  hasVideoFile: boolean;
  isDemoMode: boolean;
  captionCount: number;
  hasMedia: boolean;
  modelId: WhisperModelId;
  isBusy: boolean;
  onModelChange: (model: WhisperModelId) => void;
  onUploadFile: (file: File) => void;
  onTranscribe: () => void;
  onExportSRT: () => void;
  onExportVTT: () => void;
  onExportASS: () => void;
  onExportVideo: () => void;
  onDownloadStandaloneHtml: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  hasVideoFile,
  isDemoMode,
  captionCount,
  hasMedia,
  modelId,
  isBusy,
  onModelChange,
  onUploadFile,
  onTranscribe,
  onExportSRT,
  onExportVTT,
  onExportASS,
  onExportVideo,
  onDownloadStandaloneHtml,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setExportOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    event.target.value = '';
  };

  return (
    <header className="h-14 shrink-0 border-b border-[#20252E] bg-[#101318] px-4 lg:px-5 flex items-center justify-between gap-4 z-30">
      {/* Brand Zone */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5A00D]/15 text-[#E5A00D] border border-[#E5A00D]/25 shrink-0">
          <Subtitles className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-[17px] font-bold tracking-tight text-[#F3F5F8] whitespace-nowrap">
          CueCraft
        </span>
      </div>

      {/* Controls Zone */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto md:overflow-visible">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*,audio/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload video file"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] text-xs font-medium text-[#E6EAF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
          >
            <Upload className="h-3.5 w-3.5 text-[#94A0B2]" aria-hidden="true" />
            <span>Upload Video</span>
          </button>

          <label className="hidden md:flex items-center shrink-0">
            <span className="sr-only">Select Whisper AI model</span>
            <select
              value={modelId}
              onChange={(e) => onModelChange(e.target.value as WhisperModelId)}
              aria-label="Whisper AI Model"
              className="h-[30px] px-2.5 rounded-lg bg-[#181C24] border border-[#282F3B] text-xs font-medium text-[#CBD5E1] hover:border-[#394354] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D] cursor-pointer"
            >
              <option value="Xenova/whisper-tiny.en">Whisper Tiny (Fast)</option>
              <option value="Xenova/whisper-base">Whisper Base (Accurate)</option>
            </select>
          </label>

          {hasVideoFile && !isDemoMode && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onTranscribe}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F2937] hover:bg-[#283548] border border-[#E5A00D]/40 text-xs font-semibold text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#E5A00D]" aria-hidden="true" />
              <span>Transcribe</span>
            </button>
          )}
        </div>

        {/* Export Dropdown (outside overflow-x container so menu never clips) */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setExportOpen((prev) => !prev)}
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E5A00D] hover:bg-[#F2B126] text-xs font-semibold text-[#0B0D10] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A00D]/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101318]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          </button>

          {exportOpen && (
            <div
              role="menu"
              aria-label="Export options"
              className="absolute right-0 mt-2 w-64 rounded-xl border border-[#282F3B] bg-[#141820] shadow-2xl py-1.5 z-50"
            >
              <button
                type="button"
                role="menuitem"
                disabled={captionCount === 0}
                onClick={() => {
                  setExportOpen(false);
                  onExportSRT();
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-xs text-[#E6EAF0] hover:bg-[#1E2430] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[#94A0B2] shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-medium">Download .SRT</div>
                  <div className="text-[11px] text-[#7D8799]">SubRip format for YouTube & players</div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={captionCount === 0}
                onClick={() => {
                  setExportOpen(false);
                  onExportVTT();
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-xs text-[#E6EAF0] hover:bg-[#1E2430] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[#94A0B2] shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-medium">Download .VTT</div>
                  <div className="text-[11px] text-[#7D8799]">WebVTT format for web video</div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={captionCount === 0}
                onClick={() => {
                  setExportOpen(false);
                  onExportASS();
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-xs text-[#E6EAF0] hover:bg-[#1E2430] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Subtitles className="h-4 w-4 text-[#E5A00D] shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-medium">Download Styled .ASS</div>
                  <div className="text-[11px] text-[#7D8799]">Preserves font, color, stroke & position</div>
                </div>
              </button>

              <div className="my-1 border-t border-[#222833]" />

              <button
                type="button"
                role="menuitem"
                disabled={!hasMedia || isBusy}
                onClick={() => {
                  setExportOpen(false);
                  onExportVideo();
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-xs text-[#E6EAF0] hover:bg-[#1E2430] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Film className="h-4 w-4 text-[#E5A00D] shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-medium">Export Burned-In Video</div>
                  <div className="text-[11px] text-[#7D8799]">Renders captions into .webm / .mp4</div>
                </div>
              </button>

              <div className="my-1 border-t border-[#222833]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setExportOpen(false);
                  onDownloadStandaloneHtml();
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-left text-xs text-[#E6EAF0] hover:bg-[#1E2430] transition-colors cursor-pointer"
              >
                <FileCode2 className="h-4 w-4 text-[#94A0B2] shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-medium">Save Single-File index.html</div>
                  <div className="text-[11px] text-[#7D8799]">Offline standalone copy for Chrome/Edge</div>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
