import { CaptionSegment, DemoScene, SubtitleStyle } from '../types';
import { applyTextTransform } from './subtitles';

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(normalized.slice(0, 2), 16) || 0;
  const g = parseInt(normalized.slice(2, 4), 16) || 0;
  const b = parseInt(normalized.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number
): number {
  if (!text) return 0;
  if (Math.abs(letterSpacing) < 0.01) return ctx.measureText(text).width;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += letterSpacing;
  }
  return total;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  y: number,
  letterSpacing: number,
  mode: 'fill' | 'stroke'
) {
  if (Math.abs(letterSpacing) < 0.01) {
    if (mode === 'stroke') ctx.strokeText(text, startX, y);
    else ctx.fillText(text, startX, y);
    return;
  }
  let cursor = startX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === 'stroke') ctx.strokeText(ch, cursor, y);
    else ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacing;
  }
}

interface WrappedWord {
  text: string;
  wordIndex: number;
  width: number;
}

interface WrappedLine {
  words: WrappedWord[];
  width: number;
}

function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number
): WrappedLine[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: WrappedLine[] = [];
  const spaceWidth = measureTrackedText(ctx, ' ', letterSpacing) + letterSpacing * 0.5;
  let globalWordIdx = 0;

  for (const para of paragraphs) {
    const rawWords = para.trim().split(/\s+/).filter(Boolean);
    if (rawWords.length === 0) continue;

    let currentWords: WrappedWord[] = [];
    let currentWidth = 0;

    for (const rawWord of rawWords) {
      const wWidth = measureTrackedText(ctx, rawWord, letterSpacing);
      const addedWidth = currentWords.length > 0 ? spaceWidth + wWidth : wWidth;

      if (currentWords.length > 0 && currentWidth + addedWidth > maxWidth) {
        lines.push({ words: currentWords, width: currentWidth });
        currentWords = [{ text: rawWord, wordIndex: globalWordIdx++, width: wWidth }];
        currentWidth = wWidth;
      } else {
        currentWords.push({ text: rawWord, wordIndex: globalWordIdx++, width: wWidth });
        currentWidth += addedWidth;
      }
    }

    if (currentWords.length > 0) {
      lines.push({ words: currentWords, width: currentWidth });
    }
  }

  return lines;
}

export function renderSubtitleOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  caption: CaptionSegment | null,
  currentTime: number,
  style: SubtitleStyle
) {
  if (!caption || !caption.text.trim()) return;

  const isPortrait = height > width;
  // Normalize against a 720p short-edge reference so 9:16 (720x1280) and 16:9 (1280x720) both stay crisp & proportional
  const scale = Math.min(width, height) / 720;
  let fontSize = Math.max(12, style.fontSize * scale);
  let letterSpacing = style.letterSpacing * scale;
  let strokeWidth = style.strokeWidth * scale;
  let paddingX = style.paddingX * scale;
  const paddingY = style.paddingY * scale;
  const bgRadius = style.bgRadius * scale;

  const sideSafe = width * (isPortrait ? 0.06 : 0.04);
  const maxSafeBoxWidth = Math.max(80, width - sideSafe * 2);
  const maxBoxWidth = Math.min(maxSafeBoxWidth, Math.max(width * 0.25, (width * style.maxWidth) / 100));

  const transformed = applyTextTransform(caption.text.trim(), style.textTransform);

  ctx.save();
  ctx.font = `${style.fontWeight} ${fontSize}px "${style.fontFamily}", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const getInnerWrapWidth = () =>
    Math.max(40, maxBoxWidth - paddingX * 2 - strokeWidth * 1.2);

  let lines = wrapTextToLines(ctx, transformed, getInnerWrapWidth(), letterSpacing);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  // Auto-shrink font proportionally if any single word or line exceeds safe frame width
  const widestLine = Math.max(...lines.map((l) => l.width));
  const allowedTextWidth = getInnerWrapWidth();
  if (widestLine > allowedTextWidth && widestLine > 0) {
    const shrink = Math.max(0.45, allowedTextWidth / widestLine);
    fontSize = Math.max(12, fontSize * shrink);
    letterSpacing *= shrink;
    strokeWidth *= shrink;
    paddingX = Math.max(4 * scale, paddingX * shrink);
    ctx.font = `${style.fontWeight} ${fontSize}px "${style.fontFamily}", sans-serif`;
    lines = wrapTextToLines(ctx, transformed, getInnerWrapWidth(), letterSpacing);
  }

  const lineHeightPx = fontSize * style.lineHeight;
  const totalWords = lines.reduce((acc, l) => acc + l.words.length, 0);
  const capDuration = Math.max(0.2, caption.end - caption.start);
  const progress = Math.max(0, Math.min(0.999, (currentTime - caption.start) / capDuration));
  const activeWordIdx = Math.floor(progress * totalWords);

  const maxLineWidth = Math.max(...lines.map((l) => l.width));
  const blockTextHeight = lines.length * lineHeightPx;
  const boxWidth = Math.min(
    maxSafeBoxWidth,
    maxLineWidth + paddingX * 2 + strokeWidth * 0.6
  );
  const boxHeight = blockTextHeight + paddingY * 2;

  const centerY = (height * style.verticalPosition) / 100;
  const vertSafe = (isPortrait ? 24 : 12) * scale;
  const clampedCenterY = Math.max(
    boxHeight / 2 + vertSafe,
    Math.min(height - boxHeight / 2 - vertSafe, centerY)
  );
  const boxTop = clampedCenterY - boxHeight / 2;

  let boxLeft = (width - boxWidth) / 2;
  if (style.horizontalAlign === 'left') {
    boxLeft = sideSafe;
  } else if (style.horizontalAlign === 'right') {
    boxLeft = width - sideSafe - boxWidth;
  }
  boxLeft = Math.max(sideSafe, Math.min(width - sideSafe - boxWidth, boxLeft));

  // Optional background pill/box
  if (style.bgOpacity > 0.01) {
    ctx.save();
    ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity);
    drawRoundedRect(ctx, boxLeft, boxTop, boxWidth, boxHeight, bgRadius);
    ctx.fill();
    ctx.restore();
  }

  const spaceWidth =
    measureTrackedText(ctx, ' ', letterSpacing) +
    letterSpacing * 0.65 +
    (style.wordHighlight ? fontSize * 0.08 : 0);

  // Render each line
  lines.forEach((line, lineIdx) => {
    const lineY = boxTop + paddingY + lineIdx * lineHeightPx + lineHeightPx / 2;
    let lineStartX = boxLeft + (boxWidth - line.width) / 2;
    if (style.horizontalAlign === 'left') {
      lineStartX = boxLeft + paddingX + strokeWidth * 0.3;
    } else if (style.horizontalAlign === 'right') {
      lineStartX = boxLeft + boxWidth - paddingX - strokeWidth * 0.3 - line.width;
    }

    let cursorX = lineStartX;

    for (const word of line.words) {
      const isHighlighted = style.wordHighlight && word.wordIndex === activeWordIdx;

      // Apply subtle pop scale on active word for Social Pop template
      ctx.save();
      if (isHighlighted) {
        const wordCenterX = cursorX + word.width / 2;
        ctx.translate(wordCenterX, lineY);
        ctx.scale(1.03, 1.03);
        ctx.translate(-wordCenterX, -lineY);
      }

      // Drop shadow setup
      if (style.dropShadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = style.shadowBlur * scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = style.shadowOffsetY * scale;
      } else {
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }

      // Stroke first (so fill remains crisp)
      if (strokeWidth > 0.2) {
        ctx.strokeStyle = style.strokeColor;
        ctx.lineWidth = strokeWidth;
        drawTrackedText(ctx, word.text, cursorX, lineY, letterSpacing, 'stroke');
        // Avoid double shadow stacking when filling right after stroking
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }

      ctx.fillStyle = isHighlighted ? style.highlightColor : style.textColor;
      drawTrackedText(ctx, word.text, cursorX, lineY, letterSpacing, 'fill');

      ctx.restore();
      cursorX += word.width + spaceWidth;
    }
  });

  ctx.restore();
}

/**
 * Renders the animated cinematic Sample Demo footage onto a canvas using the
 * local generated studio photographs with smooth Ken Burns motion and crossfades.
 */
export function renderDemoSceneFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  scenes: DemoScene[],
  loadedImages: Record<string, HTMLImageElement>,
  isPlaying: boolean
) {
  ctx.save();
  ctx.fillStyle = '#090B0E';
  ctx.fillRect(0, 0, width, height);

  const activeIdx = scenes.findIndex((s) => currentTime >= s.start && currentTime < s.end);
  const sceneIdx = activeIdx === -1 ? scenes.length - 1 : activeIdx;
  const scene = scenes[sceneIdx];

  const drawSceneImage = (s: DemoScene, localProgress: number, alpha: number) => {
    const img = loadedImages[s.imageUrl];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const cropH = img.naturalHeight * (1 - s.cropBottomRatio);
    const imgAspect = img.naturalWidth / cropH;
    const canvasAspect = width / height;

    let drawW = width;
    let drawH = height;
    if (imgAspect > canvasAspect) {
      drawH = height;
      drawW = height * imgAspect;
    } else {
      drawW = width;
      drawH = width / imgAspect;
    }

    // Gentle Ken Burns zoom + pan
    const zoom = 1.03 + 0.06 * (s.panDirection === 'out-right' ? 1 - localProgress : localProgress);
    const panX =
      s.panDirection === 'in-left'
        ? (0.5 - localProgress) * width * 0.025
        : s.panDirection === 'out-right'
        ? (localProgress - 0.5) * width * 0.025
        : 0;
    const panY = (localProgress - 0.5) * height * 0.015;

    const scaledW = drawW * zoom;
    const scaledH = drawH * zoom;
    const dx = (width - scaledW) / 2 + panX;
    const dy = (height - scaledH) / 2 + panY;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, 0, 0, img.naturalWidth, cropH, dx, dy, scaledW, scaledH);
    ctx.restore();
  };

  if (scene) {
    const duration = Math.max(0.1, scene.end - scene.start);
    const localProgress = Math.max(0, Math.min(1, (currentTime - scene.start) / duration));
    drawSceneImage(scene, localProgress, 1);

    // Subtle 0.45s crossfade with previous scene
    const timeInScene = currentTime - scene.start;
    if (timeInScene < 0.45 && sceneIdx > 0) {
      const prev = scenes[sceneIdx - 1];
      drawSceneImage(prev, 1, 1 - timeInScene / 0.45);
    }
  }

  // Subtle dark lower-third contrast scrim for cinema-grade subtitle readability
  const grad = ctx.createLinearGradient(0, height * 0.45, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0.68)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top vignette
  const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.2);
  topGrad.addColorStop(0, 'rgba(0,0,0,0.35)');
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle animated audio level bars in top-right while playing
  if (isPlaying) {
    const barCount = 5;
    const startX = width - 48 * (width / 1280);
    const baseY = 36 * (height / 720);
    const s = width / 1280;
    ctx.fillStyle = 'rgba(229, 160, 13, 0.75)';
    for (let i = 0; i < barCount; i++) {
      const barH = (6 + Math.abs(Math.sin(currentTime * 6.5 + i * 1.4)) * 14) * s;
      ctx.fillRect(startX + i * 5 * s, baseY - barH / 2, 2.5 * s, barH);
    }
  }

  ctx.restore();
}
