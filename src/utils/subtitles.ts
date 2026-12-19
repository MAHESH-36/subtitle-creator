import { CaptionSegment, SubtitleStyle, TextTransformOption } from '../types';

export function clampTime(seconds: number, maxDuration?: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  if (typeof maxDuration === 'number' && Number.isFinite(maxDuration) && maxDuration > 0) {
    return Math.min(seconds, maxDuration);
  }
  return seconds;
}

export function pad2(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(2, '0');
}

export function pad3(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(3, '0');
}

export function formatTimeDisplay(seconds: number): string {
  const safe = clampTime(seconds);
  const totalTenths = Math.round(safe * 10);
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${pad2(mins)}:${pad2(secs)}.${tenths}`;
}

export function formatTimeSRT(seconds: number): string {
  const safe = clampTime(seconds);
  const totalMs = Math.round(safe * 1000);
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms)}`;
}

export function formatTimeVTT(seconds: number): string {
  return formatTimeSRT(seconds).replace(',', '.');
}

export function formatTimeASS(seconds: number): string {
  const safe = clampTime(seconds);
  const totalCs = Math.round(safe * 100);
  const hrs = Math.floor(totalCs / 360000);
  const mins = Math.floor((totalCs % 360000) / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${hrs}:${pad2(mins)}:${pad2(secs)}.${pad2(cs)}`;
}

/**
 * Parses flexible time strings: "MM:SS.d", "HH:MM:SS,mmm", "SS.ss", or plain seconds.
 */
export function parseTimeInput(raw: string): number | null {
  const value = raw.trim().replace(',', '.');
  if (!value) return null;

  if (/^\d+(\.\d+)?$/.test(value)) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  const parts = value.split(':');
  if (parts.length < 2 || parts.length > 3) return null;

  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;

  if (nums.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }

  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

export function applyTextTransform(text: string, transform: TextTransformOption): string {
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  return text;
}

export function findActiveCaption(
  captions: CaptionSegment[],
  currentTime: number
): CaptionSegment | null {
  for (let i = 0; i < captions.length; i++) {
    const c = captions[i];
    if (currentTime >= c.start && currentTime <= c.end) {
      return c;
    }
  }
  return null;
}

export function createCaptionId(prefix = 'cap'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function splitCaptionSegment(
  captions: CaptionSegment[],
  id: string
): CaptionSegment[] {
  const idx = captions.findIndex((c) => c.id === id);
  if (idx === -1) return captions;

  const target = captions[idx];
  const duration = target.end - target.start;
  if (duration < 0.4) return captions;

  const midpoint = Number((target.start + duration / 2).toFixed(2));
  const words = target.text.trim().split(/\s+/).filter(Boolean);

  let firstText = target.text.trim();
  let secondText = '';

  if (words.length >= 2) {
    const half = Math.ceil(words.length / 2);
    firstText = words.slice(0, half).join(' ');
    secondText = words.slice(half).join(' ');
  } else if (firstText.length >= 2) {
    const halfChar = Math.ceil(firstText.length / 2);
    secondText = firstText.slice(halfChar).trim();
    firstText = firstText.slice(0, halfChar).trim();
  } else {
    secondText = firstText;
  }

  const first: CaptionSegment = {
    ...target,
    end: midpoint,
    text: firstText,
  };
  const second: CaptionSegment = {
    id: createCaptionId(),
    start: midpoint,
    end: target.end,
    text: secondText,
  };

  const next = [...captions];
  next.splice(idx, 1, first, second);
  return next;
}

export function mergeWithNextCaption(
  captions: CaptionSegment[],
  id: string
): CaptionSegment[] {
  const idx = captions.findIndex((c) => c.id === id);
  if (idx === -1 || idx >= captions.length - 1) return captions;

  const current = captions[idx];
  const following = captions[idx + 1];

  const merged: CaptionSegment = {
    ...current,
    start: Math.min(current.start, following.start),
    end: Math.max(current.end, following.end),
    text: [current.text.trim(), following.text.trim()].filter(Boolean).join(' '),
  };

  const next = [...captions];
  next.splice(idx, 2, merged);
  return next;
}

export function addCaptionAfter(
  captions: CaptionSegment[],
  afterTime: number,
  maxDuration: number
): CaptionSegment[] {
  const start = Number(clampTime(afterTime, Math.max(0, maxDuration - 0.5)).toFixed(2));
  const end = Number(
    Math.min(
      maxDuration > 0 ? maxDuration : start + 3,
      start + 3
    ).toFixed(2)
  );
  const newSegment: CaptionSegment = {
    id: createCaptionId(),
    start,
    end: end > start ? end : Number((start + 2).toFixed(2)),
    text: 'New caption text',
  };
  const next = [...captions, newSegment].sort((a, b) => a.start - b.start);
  return next;
}

export function deleteCaptionById(
  captions: CaptionSegment[],
  id: string
): CaptionSegment[] {
  return captions.filter((c) => c.id !== id);
}

export function sortCaptions(captions: CaptionSegment[]): CaptionSegment[] {
  return [...captions].sort((a, b) => a.start - b.start || a.end - b.end);
}

export function generateSRT(captions: CaptionSegment[], transform: TextTransformOption = 'none'): string {
  return sortCaptions(captions)
    .map((cap, idx) => {
      const text = applyTextTransform(cap.text.trim(), transform);
      return `${idx + 1}\n${formatTimeSRT(cap.start)} --> ${formatTimeSRT(cap.end)}\n${text}`;
    })
    .join('\n\n')
    .concat(captions.length ? '\n' : '');
}

export function generateVTT(captions: CaptionSegment[], transform: TextTransformOption = 'none'): string {
  const body = sortCaptions(captions)
    .map((cap, idx) => {
      const text = applyTextTransform(cap.text.trim(), transform);
      return `${idx + 1}\n${formatTimeVTT(cap.start)} --> ${formatTimeVTT(cap.end)}\n${text}`;
    })
    .join('\n\n');
  return body ? `WEBVTT\n\n${body}\n` : 'WEBVTT\n';
}

/**
 * Converts #RRGGBB + opacity (0..1) into ASS color format &HAABBGGRR.
 * Note: In ASS, alpha 00 = fully opaque, FF = fully transparent.
 */
export function hexToASSColor(hex: string, opacity = 1): string {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = normalized.slice(0, 2).toUpperCase();
  const g = normalized.slice(2, 4).toUpperCase();
  const b = normalized.slice(4, 6).toUpperCase();
  const alphaByte = Math.round((1 - Math.max(0, Math.min(1, opacity))) * 255);
  const aa = alphaByte.toString(16).padStart(2, '0').toUpperCase();
  return `&H${aa}${b}${g}${r}`;
}

export function generateASS(
  captions: CaptionSegment[],
  style: SubtitleStyle,
  videoWidth = 1280,
  videoHeight = 720
): string {
  const primaryColor = hexToASSColor(style.textColor, 1);
  const secondaryColor = hexToASSColor(style.highlightColor || style.textColor, 1);
  const outlineColor =
    style.bgOpacity > 0.05
      ? hexToASSColor(style.bgColor, style.bgOpacity)
      : hexToASSColor(style.strokeColor, 1);
  const backColor = hexToASSColor(
    style.bgOpacity > 0.05 ? style.bgColor : '#000000',
    style.bgOpacity > 0.05 ? style.bgOpacity : style.dropShadow ? 0.65 : 0
  );

  // BorderStyle 3 = Opaque box, 1 = Outline + drop shadow
  const borderStyle = style.bgOpacity > 0.05 ? 3 : 1;
  const outlineSize =
    style.bgOpacity > 0.05
      ? Math.max(style.paddingY, 4)
      : style.strokeWidth;
  const shadowSize = style.dropShadow && borderStyle === 1 ? Math.max(1, style.shadowOffsetY) : 0;
  const isBold = style.fontWeight >= 700 ? -1 : 0;

  // Map horizontal align + vertical % to ASS numpad alignment (1-9)
  let rowBase = 1; // bottom row
  let marginV = Math.round(((100 - style.verticalPosition) / 100) * videoHeight);
  if (style.verticalPosition < 34) {
    rowBase = 7; // top row
    marginV = Math.round((style.verticalPosition / 100) * videoHeight);
  } else if (style.verticalPosition < 66) {
    rowBase = 4; // middle row
    marginV = 10;
  }

  const colOffset = style.horizontalAlign === 'left' ? 0 : style.horizontalAlign === 'right' ? 2 : 1;
  const alignment = rowBase + colOffset;
  const sideMargin = Math.round(((100 - style.maxWidth) / 200) * videoWidth);

  const header = [
    '[Script Info]',
    'Title: CueCraft Export',
    'ScriptType: v4.00+',
    `PlayResX: ${videoWidth}`,
    `PlayResY: ${videoHeight}`,
    'ScaledBorderAndShadow: yes',
    'WrapStyle: 0',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${style.fontFamily},${Math.round(style.fontSize * (videoHeight / 720))},${primaryColor},${secondaryColor},${outlineColor},${backColor},${isBold},0,0,0,100,100,${style.letterSpacing.toFixed(1)},0,${borderStyle},${outlineSize.toFixed(1)},${shadowSize.toFixed(1)},${alignment},${sideMargin},${sideMargin},${Math.max(8, marginV)},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n');

  const events = sortCaptions(captions).map((cap) => {
    const escaped = applyTextTransform(cap.text.trim(), style.textTransform)
      .replace(/\\/g, '\\\\')
      .replace(/\{/g, '\\{')
      .replace(/\}/g, '\\}')
      .replace(/\r?\n/g, '\\N');
    return `Dialogue: 0,${formatTimeASS(cap.start)},${formatTimeASS(cap.end)},Default,,0,0,0,,${escaped}`;
  });

  return `${header}\n${events.join('\n')}\n`;
}

export interface RawWhisperChunk {
  text?: string;
  timestamp?: [number | null, number | null] | null;
}

export interface RawWhisperResult {
  text?: string;
  chunks?: RawWhisperChunk[];
}

function weightWordDuration(text: string): number {
  const clean = text.replace(/[^a-zA-Z0-9]/g, '');
  return Math.max(2, clean.length);
}

/**
 * Splits text into short, readable caption cues capped at maxWords (default 5),
 * preferring natural punctuation boundaries and balancing lengths to avoid orphans.
 */
export function splitTextIntoCueLines(text: string, maxWords = 5): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const limit = Math.max(2, Math.floor(maxWords));
  // Prefer natural sentence and clause boundaries first
  const clauses = clean
    .split(/(?<=[.!?,;:\u2014])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Merge tiny consecutive clauses back together when they still fit within maxWords
  const mergedClauses: string[] = [];
  for (const clause of clauses) {
    const prev = mergedClauses[mergedClauses.length - 1];
    const clauseWords = clause.split(/\s+/).filter(Boolean).length;
    if (
      prev &&
      !/[.!?]$/.test(prev) &&
      prev.split(/\s+/).filter(Boolean).length + clauseWords <= limit
    ) {
      mergedClauses[mergedClauses.length - 1] = `${prev} ${clause}`;
    } else {
      mergedClauses.push(clause);
    }
  }

  const cues: string[] = [];
  for (const clause of mergedClauses) {
    const words = clause.split(/\s+/).filter(Boolean);
    if (words.length <= limit) {
      cues.push(words.join(' '));
      continue;
    }
    // Distribute evenly (e.g. 6 words at limit 5 -> 3 + 3 instead of 5 + 1)
    const chunkCount = Math.ceil(words.length / limit);
    const baseSize = Math.floor(words.length / chunkCount);
    const extra = words.length % chunkCount;
    let cursor = 0;
    for (let i = 0; i < chunkCount; i++) {
      const size = baseSize + (i < extra ? 1 : 0);
      cues.push(words.slice(cursor, cursor + size).join(' '));
      cursor += size;
    }
  }
  return cues;
}

function distributeCueTimings(
  cueLines: string[],
  start: number,
  end: number,
  idPrefix = 'auto'
): CaptionSegment[] {
  if (cueLines.length === 0) return [];
  const safeStart = Math.max(0, start);
  const safeEnd = Math.max(safeStart + 0.4, end);
  const totalSpan = safeEnd - safeStart;
  const weights = cueLines.map(weightWordDuration);
  const totalWeight = Math.max(1, weights.reduce((sum, w) => sum + w, 0));

  const out: CaptionSegment[] = [];
  let cursor = safeStart;
  for (let j = 0; j < cueLines.length; j++) {
    const share = (weights[j] / totalWeight) * totalSpan;
    const segStart = Number(cursor.toFixed(2));
    const isLast = j === cueLines.length - 1;
    const rawEnd = isLast ? safeEnd : Math.min(safeEnd, cursor + share);
    const segEnd = Number(Math.max(segStart + 0.18, rawEnd).toFixed(2));
    cursor = segEnd;

    out.push({
      id: createCaptionId(idPrefix),
      start: segStart,
      end: Math.min(Number(safeEnd.toFixed(2)), segEnd) > segStart
        ? Math.min(Number(safeEnd.toFixed(2)), segEnd)
        : segEnd,
      text: cueLines[j],
    });
  }
  return out;
}

/**
 * Re-chunks existing caption segments into short cues (default 5 words max),
 * preserving exact start/end alignment with the underlying audio span.
 */
export function rechunkCaptions(
  captions: CaptionSegment[],
  maxWordsPerCue = 5
): CaptionSegment[] {
  const result: CaptionSegment[] = [];
  for (const cap of sortCaptions(captions)) {
    const cues = splitTextIntoCueLines(cap.text, maxWordsPerCue);
    if (cues.length <= 1) {
      result.push({ ...cap, text: cues[0] ?? cap.text.trim() });
      continue;
    }
    result.push(...distributeCueTimings(cues, cap.start, cap.end, 'auto'));
  }
  return sortCaptions(result);
}

/**
 * Normalizes raw Whisper ASR output (with optional timestamps) into short,
 * audio-aligned CaptionSegment items (~5 words / 1–2s each by default).
 */
export function normalizeWhisperChunks(
  result: RawWhisperResult,
  durationHint = 0,
  maxWordsPerCue = 5
): CaptionSegment[] {
  const safeDuration = Number.isFinite(durationHint) && durationHint > 0 ? durationHint : 0;
  const rawChunks = (result.chunks || []).filter((c) => (c.text || '').trim().length > 0);
  const segments: CaptionSegment[] = [];

  if (rawChunks.length > 0) {
    for (let i = 0; i < rawChunks.length; i++) {
      const ch = rawChunks[i];
      const text = (ch.text || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const prevEnd = segments.length > 0 ? segments[segments.length - 1].end : 0;
      const start =
        typeof ch.timestamp?.[0] === 'number' && Number.isFinite(ch.timestamp[0])
          ? Math.max(0, ch.timestamp[0])
          : prevEnd;

      const nextChunkStart =
        i + 1 < rawChunks.length && typeof rawChunks[i + 1].timestamp?.[0] === 'number'
          ? rawChunks[i + 1].timestamp![0]!
          : null;

      let end: number;
      if (typeof ch.timestamp?.[1] === 'number' && Number.isFinite(ch.timestamp[1])) {
        end = Math.max(start + 0.5, ch.timestamp[1]);
      } else if (nextChunkStart !== null && nextChunkStart > start + 0.3) {
        end = nextChunkStart;
      } else if (safeDuration > start + 0.3) {
        end = safeDuration;
      } else {
        end = start + Math.max(1.2, Math.min(8, text.split(/\s+/).length * 0.36));
      }

      const cueLines = splitTextIntoCueLines(text, maxWordsPerCue);
      segments.push(...distributeCueTimings(cueLines, start, end, 'auto'));
    }
  } else if (result.text && result.text.trim()) {
    const cueLines = splitTextIntoCueLines(result.text, maxWordsPerCue);
    const totalWords = Math.max(
      1,
      cueLines.reduce((sum, line) => sum + line.split(/\s+/).filter(Boolean).length, 0)
    );
    const fallbackTotal =
      safeDuration > 0 ? safeDuration : Math.max(2, totalWords * 0.36);
    segments.push(...distributeCueTimings(cueLines, 0, fallbackTotal, 'auto'));
  }

  return sortCaptions(segments);
}

export function triggerTextDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
