import {
  TEMPLATE_PALETTES,
  type FillableStoryTemplate,
  type TemplatePaletteKey,
} from '../data/fillableStoryTemplates';

export interface FillableTemplateState {
  themeKey: TemplatePaletteKey;
  customTitle: string;
  /** this_or_that: row index -> 'left' | 'right' */
  thisOrThat: Record<number, 'left' | 'right'>;
  /** bingo, heart_grid, city_bubbles, checklist: selected item indices */
  checkedIndices: number[];
  /** fill_form, top_list: field/line index -> typed text */
  formValues: Record<number, string>;
  /** quiz_radio: block index (0..5) -> option index (0..3) */
  quizChoices: Record<number, number>;
  /** photo_grid_6 (0..5), fill_form hasPhotoBox (0), prompt_photo bg (0) */
  slotPhotos: Record<number, string>;
  /** prompt_photo user reply / song / caption */
  promptText: string;
}

export function createInitialFillableState(
  template: FillableStoryTemplate
): FillableTemplateState {
  return {
    themeKey: template.themeKey,
    customTitle: template.title,
    thisOrThat: {},
    checkedIndices: [],
    formValues: {},
    quizChoices: {},
    slotPhotos: {},
    promptText: '',
  };
}

const W = 1080;
const H = 1920;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0
) {
  ctx.save();
  if (radius > 0) {
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;
  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawCenteredWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
) {
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  if (lines.length === 0) return;
  const totalH = (lines.length - 1) * lineHeight;
  const startY = cy - totalH / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.fillText(line, cx, startY + i * lineHeight, maxWidth);
  });
}

function drawCheckmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  lineWidth = 7
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.42, cy + size * 0.04);
  ctx.lineTo(cx - size * 0.1, cy + size * 0.36);
  ctx.lineTo(cx + size * 0.45, cy - size * 0.34);
  ctx.stroke();
  ctx.restore();
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  filled: boolean,
  fillColor: string,
  strokeColor: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 2;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.72);
  ctx.bezierCurveTo(-s * 1.15, s * 0.05, -s * 1.15, -s * 0.85, -s * 0.48, -s * 0.85);
  ctx.bezierCurveTo(-s * 0.12, -s * 0.85, 0, -s * 0.45, 0, -s * 0.3);
  ctx.bezierCurveTo(0, -s * 0.45, s * 0.12, -s * 0.85, s * 0.48, -s * 0.85);
  ctx.bezierCurveTo(s * 1.15, -s * 0.85, s * 1.15, s * 0.05, 0, s * 0.72);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = fillColor;
    ctx.fill();
  } else {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: (typeof TEMPLATE_PALETTES)[TemplatePaletteKey]
) {
  const grad = ctx.createLinearGradient(0, 0, W * 0.7, H);
  grad.addColorStop(0, theme.bgSolid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient glow circles
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(W * 0.14, H * 0.12, 320, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W * 0.88, H * 0.84, 360, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle decorative outer frame
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 40, 56, W - 80, H - 112, 42);
  ctx.stroke();
  ctx.restore();
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string | undefined,
  theme: (typeof TEMPLATE_PALETTES)[TemplatePaletteKey],
  topY = 148
): number {
  ctx.save();
  ctx.fillStyle = theme.text;
  ctx.font = '800 62px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  const titleLines = wrapLines(ctx, title, W - 170, 2);
  let y = topY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, y, W - 160);
    y += 74;
  }

  if (subtitle) {
    y += 6;
    ctx.font = '700 30px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
    const subW = Math.min(W - 220, ctx.measureText(subtitle).width + 68);
    drawRoundedRect(ctx, W / 2 - subW / 2, y - 28, subW, 56, 28);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.fillText(subtitle, W / 2, y + 1, subW - 28);
    y += 58;
  }

  ctx.restore();
  return y + 16;
}

function drawFooterWatermark(
  ctx: CanvasRenderingContext2D,
  theme: (typeof TEMPLATE_PALETTES)[TemplatePaletteKey]
) {
  ctx.save();
  ctx.font = '600 24px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('REKA ŞABLON', W / 2, H - 90);
  ctx.restore();
}

export async function renderFillableTemplateToBlob(
  template: FillableStoryTemplate,
  state: FillableTemplateState
): Promise<{ blob: Blob; previewUrl: string }> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas bağlamı oluşturulamadı.');

  const theme = TEMPLATE_PALETTES[state.themeKey] || TEMPLATE_PALETTES[template.themeKey];
  const title = (state.customTitle || template.title).trim();

  // Preload any user-selected slot photos
  const loadedPhotos: Record<number, HTMLImageElement | null> = {};
  const photoEntries = Object.entries(state.slotPhotos);
  await Promise.all(
    photoEntries.map(async ([idxStr, url]) => {
      if (url) {
        loadedPhotos[Number(idxStr)] = await loadImage(url);
      }
    })
  );

  // Special full-bleed kinds first: photo_grid_6 & prompt_photo
  if (template.kind === 'photo_grid_6') {
    drawBackdrop(ctx, theme);
    const labels = template.slotLabels || ['1', '2', '3', '4', '5', '6'];
    const padX = 28;
    const padTop = 120;
    const padBottom = 180;
    const gap = 16;
    const cellW = (W - padX * 2 - gap) / 2;
    const cellH = (H - padTop - padBottom - gap * 2) / 3;

    // Header bar
    ctx.fillStyle = theme.text;
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, 64, W - 120);

    for (let i = 0; i < 6; i += 1) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = padX + col * (cellW + gap);
      const y = padTop + row * (cellH + gap);

      const photo = loadedPhotos[i];
      if (photo) {
        drawImageCover(ctx, photo, x, y, cellW, cellH, 26);
        // subtle bottom readability gradient
        const grad = ctx.createLinearGradient(x, y + cellH - 140, x, y + cellH);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.68)');
        ctx.save();
        drawRoundedRect(ctx, x, y, cellW, cellH, 26);
        ctx.clip();
        ctx.fillStyle = grad;
        ctx.fillRect(x, y + cellH - 140, cellW, 140);
        ctx.restore();
      } else {
        drawRoundedRect(ctx, x, y, cellW, cellH, 26);
        ctx.fillStyle = theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = theme.muted;
        ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📷', x + cellW / 2, y + cellH / 2 - 20);
      }

      // Handwritten-style label at bottom of cell
      ctx.save();
      ctx.font = 'italic 700 42px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 12;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[i] || '', x + cellW / 2, y + cellH - 52, cellW - 36);
      ctx.restore();
    }
    drawFooterWatermark(ctx, theme);
  } else if (template.kind === 'prompt_photo') {
    const bgPhoto = loadedPhotos[0];
    if (bgPhoto) {
      drawImageCover(ctx, bgPhoto, 0, 0, W, H, 0);
      const topOverlay = ctx.createLinearGradient(0, 0, 0, 680);
      topOverlay.addColorStop(0, 'rgba(0,0,0,0.72)');
      topOverlay.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topOverlay;
      ctx.fillRect(0, 0, W, 680);

      const botOverlay = ctx.createLinearGradient(0, H - 720, 0, H);
      botOverlay.addColorStop(0, 'rgba(0,0,0,0)');
      botOverlay.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = botOverlay;
      ctx.fillRect(0, H - 720, W, 720);
    } else {
      drawBackdrop(ctx, theme);
    }

    const textColor = bgPhoto ? '#FFFFFF' : theme.text;
    const subColor = bgPhoto ? 'rgba(255,255,255,0.82)' : theme.accent;

    ctx.save();
    ctx.fillStyle = textColor;
    ctx.shadowColor = bgPhoto ? 'rgba(0,0,0,0.6)' : 'transparent';
    ctx.shadowBlur = bgPhoto ? 18 : 0;
    ctx.font = 'italic 700 72px Georgia, "Times New Roman", serif';
    drawCenteredWrappedText(ctx, title, W / 2, 290, W - 140, 88, 3);

    if (template.subtitle) {
      ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = subColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(template.subtitle, W / 2, 468, W - 160);
    }
    ctx.restore();

    // User's reply / song card in the lower middle
    const userNote = state.promptText.trim();
    if (userNote) {
      const cardW = W - 160;
      const cardH = 220;
      const cardX = 80;
      const cardY = H - 620;
      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 34);
      ctx.fillStyle = bgPhoto ? 'rgba(12,16,22,0.72)' : theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = bgPhoto ? 'rgba(255,255,255,0.28)' : theme.border;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = bgPhoto ? '#FFFFFF' : theme.text;
      ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
      drawCenteredWrappedText(ctx, userNote, W / 2, cardY + cardH / 2, cardW - 80, 56, 3);
      ctx.restore();
    } else if (!bgPhoto) {
      // Decorative center placeholder ring
      ctx.save();
      drawRoundedRect(ctx, 140, 620, W - 280, 640, 40);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = theme.muted;
      ctx.font = '600 36px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(template.promptHint || 'Anını paylaş ✨', W / 2, 940, W - 360);
      ctx.restore();
    }

    drawFooterWatermark(ctx, theme);
  } else {
    // Standard themed backdrop + header for all structured templates
    drawBackdrop(ctx, theme);
    const contentTop = drawHeader(ctx, title, template.subtitle, theme);

    if (template.kind === 'this_or_that') {
      const pairs = template.pairs || [];
      const rowCount = Math.max(1, pairs.length);
      const availH = H - contentTop - 210;
      const gap = 16;
      const rowH = Math.min(116, (availH - gap * (rowCount - 1)) / rowCount);
      const marginX = 76;
      const numW = 76;
      const colGap = 22;
      const boxW = (W - marginX * 2 - numW - colGap * 2) / 2;

      pairs.forEach(([leftLabel, rightLabel], idx) => {
        const y = contentTop + idx * (rowH + gap);
        const choice = state.thisOrThat[idx];

        // Number circle
        const cx = marginX + numW / 2 - 6;
        const cy = y + rowH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 30, 0, Math.PI * 2);
        ctx.fillStyle = theme.accent;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), cx, cy + 1);
        ctx.restore();

        const drawOptionBox = (bx: number, text: string, selected: boolean) => {
          ctx.save();
          drawRoundedRect(ctx, bx, y, boxW, rowH, 22);
          ctx.fillStyle = selected ? theme.checkColor : theme.cardBg;
          ctx.fill();
          ctx.strokeStyle = selected ? theme.checkColor : theme.border;
          ctx.lineWidth = selected ? 4 : 2.5;
          ctx.stroke();

          // Checkbox square on left inside option
          const cbSize = 34;
          const cbX = bx + 20;
          const cbY = y + (rowH - cbSize) / 2;
          drawRoundedRect(ctx, cbX, cbY, cbSize, cbSize, 9);
          ctx.fillStyle = selected ? 'rgba(255,255,255,0.22)' : 'transparent';
          ctx.fill();
          ctx.strokeStyle = selected ? '#FFFFFF' : theme.border;
          ctx.lineWidth = 3;
          ctx.stroke();
          if (selected) {
            drawCheckmark(ctx, cbX + cbSize / 2, cbY + cbSize / 2, 24, '#FFFFFF', 5);
          }

          ctx.fillStyle = selected ? '#FFFFFF' : theme.text;
          ctx.font = `${selected ? '800' : '600'} 27px "Plus Jakarta Sans", system-ui, sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const lines = wrapLines(ctx, text, boxW - 78, 2);
          const lh = 31;
          const sy = y + rowH / 2 - ((lines.length - 1) * lh) / 2;
          lines.forEach((l, li) => {
            ctx.fillText(l, cbX + cbSize + 14, sy + li * lh, boxW - 78);
          });
          ctx.restore();
        };

        const leftX = marginX + numW + colGap * 0.5;
        const rightX = leftX + boxW + colGap;
        drawOptionBox(leftX, leftLabel, choice === 'left');
        drawOptionBox(rightX, rightLabel, choice === 'right');
      });
    } else if (template.kind === 'bingo') {
      const items = (template.items || []).slice(0, 16);
      const checked = new Set(state.checkedIndices);
      const padX = 76;
      const gap = 16;
      const gridW = W - padX * 2;
      const cellW = (gridW - gap * 3) / 4;
      const availH = H - contentTop - 250;
      const cellH = Math.min(cellW * 1.18, (availH - gap * 3) / 4);
      const startY = contentTop + Math.max(0, (availH - (cellH * 4 + gap * 3)) / 2);

      items.forEach((label, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const x = padX + col * (cellW + gap);
        const y = startY + row * (cellH + gap);
        const isOn = checked.has(i);

        ctx.save();
        drawRoundedRect(ctx, x, y, cellW, cellH, 24);
        ctx.fillStyle = isOn ? theme.checkColor : theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = isOn ? theme.checkColor : theme.border;
        ctx.lineWidth = isOn ? 4 : 2.5;
        ctx.stroke();

        ctx.fillStyle = isOn ? '#FFFFFF' : theme.text;
        ctx.font = `${isOn ? '800' : '600'} 26px "Plus Jakarta Sans", system-ui, sans-serif`;
        drawCenteredWrappedText(ctx, label, x + cellW / 2, y + cellH / 2, cellW - 26, 33, 4);

        if (isOn) {
          // Badge check top-right
          ctx.beginPath();
          ctx.arc(x + cellW - 24, y + 24, 16, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.fill();
          drawCheckmark(ctx, x + cellW - 24, y + 24, 16, theme.checkColor, 4);
        }
        ctx.restore();
      });
    } else if (template.kind === 'heart_grid') {
      const items = (template.items || []).slice(0, 12);
      const checked = new Set(state.checkedIndices);
      const padX = 78;
      const gapX = 22;
      const gapY = 24;
      const cols = 3;
      const rows = 4;
      const cellW = (W - padX * 2 - gapX * (cols - 1)) / cols;
      const availH = H - contentTop - 240;
      const cellH = Math.min(285, (availH - gapY * (rows - 1)) / rows);
      const startY = contentTop + Math.max(0, (availH - (cellH * rows + gapY * (rows - 1))) / 2);

      items.forEach((label, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = padX + col * (cellW + gapX);
        const y = startY + row * (cellH + gapY);
        const isOn = checked.has(i);

        ctx.save();
        drawRoundedRect(ctx, x, y, cellW, cellH, 28);
        ctx.fillStyle = theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = isOn ? theme.checkColor : theme.border;
        ctx.lineWidth = isOn ? 4 : 2.5;
        ctx.stroke();

        // Heart icon top center
        drawHeart(
          ctx,
          x + cellW / 2,
          y + cellH * 0.36,
          76,
          isOn,
          theme.checkColor,
          theme.border
        );

        ctx.fillStyle = theme.text;
        ctx.font = `${isOn ? '800' : '600'} 27px "Plus Jakarta Sans", system-ui, sans-serif`;
        drawCenteredWrappedText(ctx, label, x + cellW / 2, y + cellH * 0.74, cellW - 28, 33, 2);
        ctx.restore();
      });
    } else if (template.kind === 'city_bubbles') {
      const items = (template.items || []).slice(0, 16);
      const checked = new Set(state.checkedIndices);
      const padX = 76;
      const gapX = 22;
      const gapY = 26;
      const cols = 4;
      const rows = 4;
      const cellW = (W - padX * 2 - gapX * (cols - 1)) / cols;
      const availH = H - contentTop - 240;
      const cellH = Math.min(285, (availH - gapY * (rows - 1)) / rows);
      const startY = contentTop + Math.max(0, (availH - (cellH * rows + gapY * (rows - 1))) / 2);
      const circleR = Math.min(cellW * 0.42, cellH * 0.34);

      items.forEach((label, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = padX + col * (cellW + gapX) + cellW / 2;
        const cy = startY + row * (cellH + gapY) + circleR + 12;
        const isOn = checked.has(i);

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, circleR, 0, Math.PI * 2);
        ctx.fillStyle = isOn ? theme.checkColor : theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = isOn ? theme.checkColor : theme.border;
        ctx.lineWidth = isOn ? 5 : 3;
        ctx.stroke();

        if (isOn) {
          drawHeart(ctx, cx, cy, circleR * 0.96, true, '#FF2E55', '#FF2E55');
        } else {
          ctx.fillStyle = theme.accent;
          ctx.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const shortMark = label.trim().slice(0, 2).toUpperCase();
          ctx.fillText(shortMark, cx, cy + 2);
        }

        ctx.fillStyle = theme.text;
        ctx.font = `${isOn ? '800' : '600'} 26px "Plus Jakarta Sans", system-ui, sans-serif`;
        drawCenteredWrappedText(ctx, label, cx, cy + circleR + 40, cellW + 8, 30, 2);
        ctx.restore();
      });
    } else if (template.kind === 'checklist') {
      const items = template.items || [];
      const checked = new Set(state.checkedIndices);
      const cols = 2;
      const rows = Math.ceil(items.length / 2);
      const padX = 76;
      const gapX = 24;
      const gapY = 20;
      const boxW = (W - padX * 2 - gapX) / cols;
      const availH = H - contentTop - 230;
      const boxH = Math.min(165, (availH - gapY * (rows - 1)) / Math.max(1, rows));
      const startY = contentTop + Math.max(0, (availH - (boxH * rows + gapY * (rows - 1))) / 2);

      items.forEach((label, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = padX + col * (boxW + gapX);
        const y = startY + row * (boxH + gapY);
        const isOn = checked.has(i);

        ctx.save();
        drawRoundedRect(ctx, x, y, boxW, boxH, 24);
        ctx.fillStyle = isOn ? theme.checkColor : theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = isOn ? theme.checkColor : theme.border;
        ctx.lineWidth = isOn ? 4 : 2.5;
        ctx.stroke();

        // Check circle
        const cx = x + 44;
        const cy = y + boxH / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fillStyle = isOn ? 'rgba(255,255,255,0.24)' : 'transparent';
        ctx.fill();
        ctx.strokeStyle = isOn ? '#FFFFFF' : theme.border;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        if (isOn) {
          drawCheckmark(ctx, cx, cy, 20, '#FFFFFF', 4.5);
        }

        ctx.fillStyle = isOn ? '#FFFFFF' : theme.text;
        ctx.font = `${isOn ? '800' : '600'} 28px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const lines = wrapLines(ctx, label, boxW - 96, 2);
        const lh = 34;
        const sy = cy - ((lines.length - 1) * lh) / 2;
        lines.forEach((l, li) => {
          ctx.fillText(l, x + 82, sy + li * lh, boxW - 96);
        });
        ctx.restore();
      });
    } else if (template.kind === 'fill_form') {
      const fields = template.fields || [];
      let y = contentTop + 10;

      if (template.hasPhotoBox) {
        const photoW = 320;
        const photoH = 320;
        const px = W / 2 - photoW / 2;
        const photo = loadedPhotos[0];
        if (photo) {
          drawImageCover(ctx, photo, px, y, photoW, photoH, 34);
          ctx.strokeStyle = theme.accent;
          ctx.lineWidth = 4;
          drawRoundedRect(ctx, px, y, photoW, photoH, 34);
          ctx.stroke();
        } else {
          drawRoundedRect(ctx, px, y, photoW, photoH, 34);
          ctx.fillStyle = theme.cardBg;
          ctx.fill();
          ctx.strokeStyle = theme.border;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = theme.muted;
          ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('📷 Fotoğraf', W / 2, y + photoH / 2);
        }
        y += photoH + 36;
      }

      const padX = 86;
      const availH = H - y - 210;
      const gap = 18;
      const rowH = Math.min(130, (availH - gap * (fields.length - 1)) / Math.max(1, fields.length));

      fields.forEach((f, idx) => {
        const ry = y + idx * (rowH + gap);
        const val = (state.formValues[idx] || '').trim();

        ctx.save();
        drawRoundedRect(ctx, padX, ry, W - padX * 2, rowH, 24);
        ctx.fillStyle = theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = val ? theme.accent : theme.border;
        ctx.lineWidth = val ? 3 : 2;
        ctx.stroke();

        // Label
        ctx.fillStyle = theme.accent;
        ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(f.label, padX + 28, ry + 18, W - padX * 2 - 56);

        // Typed value or subtle dotted underline
        ctx.fillStyle = val ? theme.text : theme.muted;
        ctx.font = `${val ? '700' : '500'} 34px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textBaseline = 'bottom';
        ctx.fillText(val || f.placeholder, padX + 28, ry + rowH - 20, W - padX * 2 - 56);
        ctx.restore();
      });
    } else if (template.kind === 'quiz_radio') {
      const blocks = (template.quizBlocks || []).slice(0, 6);
      const padX = 74;
      const gapX = 24;
      const gapY = 26;
      const cols = 2;
      const rows = 3;
      const cardW = (W - padX * 2 - gapX) / cols;
      const availH = H - contentTop - 220;
      const cardH = Math.min(410, (availH - gapY * (rows - 1)) / rows);
      const startY = contentTop + Math.max(0, (availH - (cardH * rows + gapY * (rows - 1))) / 2);

      blocks.forEach((blk, bIdx) => {
        const col = bIdx % cols;
        const row = Math.floor(bIdx / cols);
        const x = padX + col * (cardW + gapX);
        const y = startY + row * (cardH + gapY);
        const selectedOpt = state.quizChoices[bIdx];

        ctx.save();
        drawRoundedRect(ctx, x, y, cardW, cardH, 28);
        ctx.fillStyle = theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Question header
        ctx.fillStyle = theme.accent;
        ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(blk.question, x + 26, y + 24, cardW - 52);

        // 4 radio options
        const optTop = y + 84;
        const optStep = (cardH - 102) / 4;
        blk.options.forEach((optText, oIdx) => {
          const oy = optTop + oIdx * optStep + optStep / 2;
          const isPicked = selectedOpt === oIdx;

          // Radio outer ring
          ctx.beginPath();
          ctx.arc(x + 44, oy, 16, 0, Math.PI * 2);
          ctx.strokeStyle = isPicked ? theme.checkColor : theme.border;
          ctx.lineWidth = 3.5;
          ctx.stroke();
          if (isPicked) {
            ctx.beginPath();
            ctx.arc(x + 44, oy, 9, 0, Math.PI * 2);
            ctx.fillStyle = theme.checkColor;
            ctx.fill();
          }

          ctx.fillStyle = isPicked ? theme.text : theme.muted;
          ctx.font = `${isPicked ? '800' : '600'} 26px "Plus Jakarta Sans", system-ui, sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(optText, x + 74, oy + 1, cardW - 96);
        });

        ctx.restore();
      });
    } else if (template.kind === 'top_list') {
      const items = template.items || Array.from({ length: 10 }, (_, i) => `${i + 1}.`);
      const count = items.length;
      const padX = 86;
      const availH = H - contentTop - 210;
      const gap = 16;
      const rowH = Math.min(116, (availH - gap * (count - 1)) / Math.max(1, count));

      items.forEach((placeholder, idx) => {
        const y = contentTop + idx * (rowH + gap);
        const val = (state.formValues[idx] || '').trim();

        ctx.save();
        drawRoundedRect(ctx, padX, y, W - padX * 2, rowH, 22);
        ctx.fillStyle = theme.cardBg;
        ctx.fill();
        ctx.strokeStyle = val ? theme.accent : theme.border;
        ctx.lineWidth = val ? 3 : 2;
        ctx.stroke();

        // Rank pill
        const badgeW = 72;
        drawRoundedRect(ctx, padX + 14, y + 14, badgeW, rowH - 28, 16);
        ctx.fillStyle = idx < 3 ? theme.checkColor : theme.accent;
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), padX + 14 + badgeW / 2, y + rowH / 2 + 1);

        ctx.fillStyle = val ? theme.text : theme.muted;
        ctx.font = `${val ? '700' : '500'} 33px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          val || placeholder.replace(/^\d+\.\s*/, ''),
          padX + 106,
          y + rowH / 2 + 1,
          W - padX * 2 - 130
        );
        ctx.restore();
      });
    }

    drawFooterWatermark(ctx, theme);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Şablon görseli oluşturulamadı.'))),
      'image/jpeg',
      0.92
    );
  });

  const previewUrl = URL.createObjectURL(blob);
  return { blob, previewUrl };
}
