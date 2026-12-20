export type FontFamilyOption =
  | 'Inter'
  | 'Montserrat'
  | 'Oswald'
  | 'Playfair Display'
  | 'Roboto Mono'
  | 'Poppins';

export type FontWeightOption = 400 | 700 | 800;

export type TextTransformOption = 'none' | 'uppercase' | 'lowercase';

export type HorizontalAlignOption = 'left' | 'center' | 'right';

export type TemplateId =
  | 'classic-cinema'
  | 'youtube-creator'
  | 'modern-boxed'
  | 'social-pop'
  | 'minimalist-editorial';

export type WhisperModelId = 'Xenova/whisper-tiny' | 'Xenova/whisper-base';

export type AspectRatioMode = '9:16' | '16:9';

export type MobilePanelTab = 'captions' | 'templates' | 'styles' | 'export';

export interface AudioStats {
  rawPeak: number;
  rawPeakDb: number;
  normalizedPeak: number;
  normalizedPeakDb: number;
  gainApplied: number;
  wasBoosted: boolean;
  duration: number;
  waveform: number[];
}

export interface CaptionSegment {
  id: string;
  start: number; // seconds
  end: number; // seconds
  text: string;
}

export interface SubtitleStyle {
  fontFamily: FontFamilyOption;
  fontSize: number; // 16 - 72 (scaled proportionally to 1280x720 reference)
  fontWeight: FontWeightOption;
  textTransform: TextTransformOption;
  letterSpacing: number; // px (-2 to 10)
  lineHeight: number; // multiplier (1.0 to 1.8)
  verticalPosition: number; // % from top (5 to 95)
  horizontalAlign: HorizontalAlignOption;
  maxWidth: number; // % of video width (40 to 95)
  paddingX: number; // px (0 to 40)
  paddingY: number; // px (0 to 24)
  textColor: string;
  strokeColor: string;
  strokeWidth: number; // px (0 to 12)
  bgColor: string;
  bgOpacity: number; // 0 to 1
  bgRadius: number; // px (0 to 28)
  dropShadow: boolean;
  shadowBlur: number; // px
  shadowOffsetY: number; // px
  wordHighlight: boolean;
  highlightColor: string;
}

export interface SubtitleTemplate {
  id: TemplateId;
  name: string;
  description: string;
  previewText: string;
  style: SubtitleStyle;
}

export interface DemoScene {
  start: number;
  end: number;
  imageUrl: string;
  cropBottomRatio: number; // 0..0.3 crop bottom edge if needed
  panDirection: 'in-left' | 'out-right' | 'in-center';
  label: string;
}

export interface TranscriptionState {
  status: 'idle' | 'extracting' | 'loading-model' | 'transcribing' | 'error' | 'done';
  progress: number; // 0 - 100
  message: string;
  backend: 'webgpu' | 'wasm' | null;
  error?: string;
}

export interface VideoExportState {
  status: 'idle' | 'recording' | 'done' | 'error';
  progress: number; // 0 - 100
  message: string;
  formatLabel: string;
  error?: string;
}
