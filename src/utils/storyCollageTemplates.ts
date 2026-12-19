/**
 * Reka Hikâye Kolajı & Hikâye Şablonları Motoru
 * Canlı 9:16 önizleme ve 1080×1920 yüksek çözünürlüklü Canvas dışa aktarımı için
 * ortak koordinatlar, yerleşimler ve şablon çiziciler.
 */

export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export type CollageLayoutId =
  | '2-rows'
  | '2-cols'
  | '2-pip'
  | '3-rows'
  | '3-top-big'
  | '3-left-big'
  | '4-grid'
  | '4-rows'
  | '4-top-big'
  | '5-mosaic'
  | '6-grid';

export interface CollageLayoutDef {
  id: CollageLayoutId;
  label: string;
  minCount: number;
  maxCount: number;
  cells: NormalizedRect[];
  /** Fotoğraf-içi-fotoğraf (PiP) gibi üst üste binen düzenlerde yuvarlak köşe ve gölge uygular */
  isOverlay?: boolean;
}

export const COLLAGE_LAYOUTS: CollageLayoutDef[] = [
  // 2 Fotoğraf
  {
    id: '2-rows',
    label: '2 Satır',
    minCount: 2,
    maxCount: 2,
    cells: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: '2-cols',
    label: '2 Sütun',
    minCount: 2,
    maxCount: 2,
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    id: '2-pip',
    label: 'İç İçe',
    minCount: 2,
    maxCount: 2,
    isOverlay: true,
    cells: [
      { x: 0, y: 0, w: 1, h: 1 },
      { x: 0.54, y: 0.06, w: 0.4, h: 0.34 },
    ],
  },

  // 3 Fotoğraf
  {
    id: '3-rows',
    label: '3 Şerit',
    minCount: 3,
    maxCount: 3,
    cells: [
      { x: 0, y: 0, w: 1, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3 },
    ],
  },
  {
    id: '3-top-big',
    label: 'Üst Büyük',
    minCount: 3,
    maxCount: 3,
    cells: [
      { x: 0, y: 0, w: 1, h: 0.54 },
      { x: 0, y: 0.54, w: 0.5, h: 0.46 },
      { x: 0.5, y: 0.54, w: 0.5, h: 0.46 },
    ],
  },
  {
    id: '3-left-big',
    label: 'Sol Büyük',
    minCount: 3,
    maxCount: 3,
    cells: [
      { x: 0, y: 0, w: 0.54, h: 1 },
      { x: 0.54, y: 0, w: 0.46, h: 0.5 },
      { x: 0.54, y: 0.5, w: 0.46, h: 0.5 },
    ],
  },

  // 4 Fotoğraf
  {
    id: '4-grid',
    label: '2×2 Izgara',
    minCount: 4,
    maxCount: 4,
    cells: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: '4-top-big',
    label: '1 Üst + 3 Alt',
    minCount: 4,
    maxCount: 4,
    cells: [
      { x: 0, y: 0, w: 1, h: 0.62 },
      { x: 0, y: 0.62, w: 1 / 3, h: 0.38 },
      { x: 1 / 3, y: 0.62, w: 1 / 3, h: 0.38 },
      { x: 2 / 3, y: 0.62, w: 1 / 3, h: 0.38 },
    ],
  },
  {
    id: '4-rows',
    label: '4 Şerit',
    minCount: 4,
    maxCount: 4,
    cells: [
      { x: 0, y: 0, w: 1, h: 0.25 },
      { x: 0, y: 0.25, w: 1, h: 0.25 },
      { x: 0, y: 0.5, w: 1, h: 0.25 },
      { x: 0, y: 0.75, w: 1, h: 0.25 },
    ],
  },

  // 5–6 Fotoğraf
  {
    id: '6-grid',
    label: '2×3 Izgara',
    minCount: 5,
    maxCount: 10,
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 0, w: 0.5, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 1 / 3, w: 0.5, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 2 / 3, w: 0.5, h: 1 / 3 },
    ],
  },
  {
    id: '5-mosaic',
    label: 'Mozaik',
    minCount: 5,
    maxCount: 10,
    cells: [
      { x: 0, y: 0, w: 0.5, h: 0.52 },
      { x: 0.5, y: 0, w: 0.5, h: 0.52 },
      { x: 0, y: 0.52, w: 1 / 3, h: 0.48 },
      { x: 1 / 3, y: 0.52, w: 1 / 3, h: 0.48 },
      { x: 2 / 3, y: 0.52, w: 1 / 3, h: 0.48 },
    ],
  },
];

export function getCollageLayoutsForCount(count: number): CollageLayoutDef[] {
  const clamped = Math.max(2, Math.min(10, count));
  const exact = COLLAGE_LAYOUTS.filter(
    (l) => clamped >= l.minCount && clamped <= l.maxCount
  );
  if (exact.length > 0) return exact;
  return COLLAGE_LAYOUTS.filter((l) => l.id === '6-grid' || l.id === '4-grid');
}

export function getDefaultCollageLayoutId(count: number): CollageLayoutId {
  if (count <= 2) return '2-rows';
  if (count === 3) return '3-rows';
  if (count === 4) return '4-grid';
  return '6-grid';
}

export function getCollageLayoutById(id: CollageLayoutId): CollageLayoutDef {
  return COLLAGE_LAYOUTS.find((l) => l.id === id) || COLLAGE_LAYOUTS[0];
}

// ============================================================================
// HİKÂYE ŞABLONLARI (Instagram Tarzı 8 Hazır Şablon)
// ============================================================================

export type StoryTemplateId =
  | 'polaroid'
  | 'filmstrip'
  | 'scrapbook'
  | 'magazine'
  | 'minimal-frame'
  | 'daily-recap'
  | 'add-yours'
  | 'mood-card';

export type StoryTemplateThemeId = 'blur' | 'midnight' | 'mecnun' | 'cream' | 'obsidian';

export interface StoryTemplateTheme {
  id: StoryTemplateThemeId;
  label: string;
  bgStart: string;
  bgEnd: string;
  swatch: string;
  darkText: boolean;
}

export const STORY_TEMPLATE_THEMES: StoryTemplateTheme[] = [
  {
    id: 'blur',
    label: 'Bulanık',
    bgStart: '#18232C',
    bgEnd: '#0E151B',
    swatch: 'linear-gradient(135deg, #5F6D78, #1A242D)',
    darkText: false,
  },
  {
    id: 'obsidian',
    label: 'Siyah',
    bgStart: '#111418',
    bgEnd: '#090B0E',
    swatch: '#111418',
    darkText: false,
  },
  {
    id: 'mecnun',
    label: 'Mecnun Buz',
    bgStart: '#DCEEF4',
    bgEnd: '#B9D8E2',
    swatch: 'linear-gradient(135deg, #E3F3F8, #A8CBD8)',
    darkText: true,
  },
  {
    id: 'cream',
    label: 'Krem',
    bgStart: '#F6F1E9',
    bgEnd: '#E7DDD0',
    swatch: 'linear-gradient(135deg, #F8F3EB, #DFD2C1)',
    darkText: true,
  },
  {
    id: 'midnight',
    label: 'Gece Mavisi',
    bgStart: '#1A2B3A',
    bgEnd: '#0E1821',
    swatch: 'linear-gradient(135deg, #274056, #0F1A24)',
    darkText: false,
  },
];

export interface StoryTemplateDef {
  id: StoryTemplateId;
  label: string;
  badge: string;
  defaultTitle: string;
  defaultSubtitle: string;
  maxPhotos: number;
  defaultTheme: StoryTemplateThemeId;
}

export const STORY_TEMPLATES: StoryTemplateDef[] = [
  {
    id: 'polaroid',
    label: 'Polaroid',
    badge: '📷',
    defaultTitle: 'Bugünden bir an',
    defaultSubtitle: new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'long',
    }).format(new Date()),
    maxPhotos: 4,
    defaultTheme: 'blur',
  },
  {
    id: 'filmstrip',
    label: 'Film Şeridi',
    badge: '🎞️',
    defaultTitle: '35MM ANILAR',
    defaultSubtitle: 'REKA FILM',
    maxPhotos: 4,
    defaultTheme: 'obsidian',
  },
  {
    id: 'scrapbook',
    label: 'Foto Yığını',
    badge: '✨',
    defaultTitle: 'Günün Kareleri',
    defaultSubtitle: 'PHOTO DUMP',
    maxPhotos: 6,
    defaultTheme: 'mecnun',
  },
  {
    id: 'magazine',
    label: 'Dergi Kapağı',
    badge: '📰',
    defaultTitle: 'REKA EDITION',
    defaultSubtitle: 'Özel Hikâye Sayısı',
    maxPhotos: 3,
    defaultTheme: 'obsidian',
  },
  {
    id: 'minimal-frame',
    label: 'Minimal Çerçeve',
    badge: '🖼️',
    defaultTitle: 'Sade ve gerçek.',
    defaultSubtitle: new Intl.DateTimeFormat('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date()),
    maxPhotos: 2,
    defaultTheme: 'cream',
  },
  {
    id: 'daily-recap',
    label: 'Günün Özeti',
    badge: '🗓️',
    defaultTitle: 'BUGÜNÜN ÖZETİ',
    defaultSubtitle: new Intl.DateTimeFormat('tr-TR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date()),
    maxPhotos: 6,
    defaultTheme: 'midnight',
  },
  {
    id: 'add-yours',
    label: 'Sen de Ekle',
    badge: '💬',
    defaultTitle: 'Günün en güzel anını bırak ✨',
    defaultSubtitle: 'Sen de ekle',
    maxPhotos: 4,
    defaultTheme: 'blur',
  },
  {
    id: 'mood-card',
    label: 'Mood Kartı',
    badge: '🌙',
    defaultTitle: 'Şu anki modum',
    defaultSubtitle: 'huzurlu · sakin',
    maxPhotos: 2,
    defaultTheme: 'midnight',
  },
];

export function getStoryTemplateById(id: StoryTemplateId): StoryTemplateDef {
  return STORY_TEMPLATES.find((t) => t.id === id) || STORY_TEMPLATES[0];
}

export function getStoryTemplateThemeById(id: StoryTemplateThemeId): StoryTemplateTheme {
  return STORY_TEMPLATE_THEMES.find((t) => t.id === id) || STORY_TEMPLATE_THEMES[0];
}

// ============================================================================
// GÖRSEL / VİDEO KARE YÜKLEYİCİ & CANVAS YARDIMCILARI
// ============================================================================

async function loadImageFromUrl(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(url)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function extractVideoPosterDataUrl(videoUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    if (/^https?:\/\//i.test(videoUrl)) vid.crossOrigin = 'anonymous';

    let settled = false;
    const done = (out: string | null) => {
      if (settled) return;
      settled = true;
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
      resolve(out);
    };

    const timer = window.setTimeout(() => done(null), 5000);

    vid.onloadeddata = () => {
      try {
        vid.currentTime = Math.min(0.4, vid.duration ? vid.duration * 0.1 : 0);
      } catch {
        capture();
      }
    };

    const capture = () => {
      window.clearTimeout(timer);
      try {
        const w = Math.max(2, vid.videoWidth || 720);
        const h = Math.max(2, vid.videoHeight || 1280);
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(1080, w);
        canvas.height = Math.round((canvas.width / w) * h);
        const ctx = canvas.getContext('2d');
        if (!ctx) return done(null);
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
        done(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        done(null);
      }
    };

    vid.onseeked = capture;
    vid.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    vid.src = videoUrl;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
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
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3
) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let curr = '';
  for (const word of words) {
    const next = curr ? `${curr} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      curr = next;
    } else {
      if (curr) lines.push(curr);
      curr = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (curr && lines.length < maxLines) lines.push(curr);

  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, y + idx * lineHeight);
  });
}

function canvasToJpegResult(
  canvas: HTMLCanvasElement
): Promise<{ blob: Blob; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Hikâye görseli oluşturulamadı.'));
        resolve({ blob, previewUrl: URL.createObjectURL(blob) });
      },
      'image/jpeg',
      0.92
    );
  });
}

// ============================================================================
// KOLAJ DIŞA AKTARIM (1080 × 1920)
// ============================================================================

export async function renderStoryCollageToBlob(params: {
  imageUrls: string[];
  layoutId: CollageLayoutId;
  gapPx?: number; // 0 (kenarlıksız) veya 12 (ince çerçeve)
  borderColor?: string;
}): Promise<{ blob: Blob; previewUrl: string }> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas oluşturulamadı.');

  const layout = getCollageLayoutById(params.layoutId);
  const gap = params.gapPx ?? 0;
  const bgColor = params.borderColor || '#0D1115';

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  const loadedImgs = await Promise.all(
    params.imageUrls.slice(0, layout.cells.length).map((u) => loadImageFromUrl(u))
  );

  if (layout.isOverlay) {
    const bgImg = loadedImgs[0];
    if (bgImg) drawImageCover(ctx, bgImg, 0, 0, W, H, 0);
    const pipImg = loadedImgs[1];
    const cell = layout.cells[1];
    if (pipImg && cell) {
      const cx = Math.round(cell.x * W);
      const cy = Math.round(cell.y * H);
      const cw = Math.round(cell.w * W);
      const ch = Math.round(cell.h * H);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 38;
      ctx.shadowOffsetY = 14;
      drawRoundedRectPath(ctx, cx, cy, cw, ch, 34);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      drawImageCover(ctx, pipImg, cx + 6, cy + 6, cw - 12, ch - 12, 28);
    }
    return canvasToJpegResult(canvas);
  }

  const outerPad = gap > 0 ? gap : 0;
  const innerW = W - outerPad * 2;
  const innerH = H - outerPad * 2;

  layout.cells.forEach((cell, idx) => {
    const img = loadedImgs[idx];
    const rx = outerPad + cell.x * innerW + (gap > 0 ? gap / 2 : 0);
    const ry = outerPad + cell.y * innerH + (gap > 0 ? gap / 2 : 0);
    const rw = cell.w * innerW - (gap > 0 ? gap : 0);
    const rh = cell.h * innerH - (gap > 0 ? gap : 0);
    const radius = gap > 0 ? 22 : 0;

    if (img) {
      drawImageCover(ctx, img, rx, ry, rw, rh, radius);
    } else {
      ctx.save();
      drawRoundedRectPath(ctx, rx, ry, rw, rh, radius);
      ctx.fillStyle = '#182028';
      ctx.fill();
      ctx.restore();
    }
  });

  return canvasToJpegResult(canvas);
}

// ============================================================================
// ŞABLON DIŞA AKTARIM (1080 × 1920)
// ============================================================================

export async function renderStoryTemplateToBlob(params: {
  imageUrls: string[];
  templateId: StoryTemplateId;
  themeId: StoryTemplateThemeId;
  title?: string;
  subtitle?: string;
}): Promise<{ blob: Blob; previewUrl: string }> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas oluşturulamadı.');

  const tpl = getStoryTemplateById(params.templateId);
  const theme = getStoryTemplateThemeById(params.themeId);
  const titleText = (params.title ?? tpl.defaultTitle).trim() || tpl.defaultTitle;
  const subtitleText = (params.subtitle ?? tpl.defaultSubtitle).trim() || tpl.defaultSubtitle;

  const imgs = (
    await Promise.all(params.imageUrls.slice(0, tpl.maxPhotos).map((u) => loadImageFromUrl(u)))
  ).filter((x): x is HTMLImageElement => x !== null);

  // 1) Arka plan
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (theme.id === 'blur' && imgs[0]) {
    ctx.save();
    ctx.filter = 'blur(52px) brightness(0.62) saturate(1.15)';
    drawImageCover(ctx, imgs[0], -60, -60, W + 120, H + 120, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(10, 15, 20, 0.28)';
    ctx.fillRect(0, 0, W, H);
  }

  const primaryFg = theme.darkText ? '#1D2933' : '#F4F8FA';
  const secondaryFg = theme.darkText ? 'rgba(29,41,51,0.68)' : 'rgba(244,248,250,0.74)';

  // 2) Şablona göre yerleşim
  if (params.templateId === 'polaroid') {
    const drawPolaroidCard = (
      img: HTMLImageElement,
      cx: number,
      cy: number,
      cardW: number,
      cardH: number,
      angleDeg: number,
      captionLine?: string,
      subLine?: string
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((angleDeg * Math.PI) / 180);
      ctx.shadowColor = 'rgba(0,0,0,0.34)';
      ctx.shadowBlur = 44;
      ctx.shadowOffsetY = 18;
      drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 16);
      ctx.fillStyle = '#FCFBF8';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((angleDeg * Math.PI) / 180);
      const pad = Math.round(cardW * 0.055);
      const bottomSpace = Math.round(cardH * 0.19);
      drawImageCover(
        ctx,
        img,
        -cardW / 2 + pad,
        -cardH / 2 + pad,
        cardW - pad * 2,
        cardH - pad - bottomSpace,
        6
      );
      if (captionLine) {
        ctx.fillStyle = '#252C34';
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.round(cardW * 0.056)}px "Dancing Script", Georgia, serif`;
        ctx.fillText(captionLine, 0, cardH / 2 - bottomSpace * 0.52);
      }
      if (subLine) {
        ctx.fillStyle = 'rgba(37,44,52,0.58)';
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.round(cardW * 0.028)}px Inter, system-ui, sans-serif`;
        ctx.fillText(subLine.toUpperCase(), 0, cardH / 2 - bottomSpace * 0.18);
      }
      ctx.restore();
    };

    if (imgs.length === 1) {
      drawPolaroidCard(imgs[0], W / 2, H / 2 - 20, 860, 1120, -2, titleText, subtitleText);
    } else if (imgs.length === 2) {
      drawPolaroidCard(imgs[0], W / 2 - 60, 620, 680, 790, -5);
      drawPolaroidCard(imgs[1], W / 2 + 65, 1280, 680, 810, 4, titleText, subtitleText);
    } else {
      const poses = [
        { cx: 330, cy: 560, w: 500, h: 610, a: -6 },
        { cx: 755, cy: 650, w: 500, h: 610, a: 5 },
        { cx: 350, cy: 1220, w: 500, h: 610, a: 4 },
        { cx: 745, cy: 1320, w: 500, h: 610, a: -4 },
      ];
      imgs.slice(0, 4).forEach((im, i) => {
        const p = poses[i];
        drawPolaroidCard(im, p.cx, p.cy, p.w, p.h, p.a);
      });
      ctx.fillStyle = primaryFg;
      ctx.textAlign = 'center';
      ctx.font = '700 54px "Dancing Script", Georgia, serif';
      ctx.fillText(titleText, W / 2, 1755);
      ctx.fillStyle = secondaryFg;
      ctx.font = '600 26px Inter, system-ui, sans-serif';
      ctx.fillText(subtitleText.toUpperCase(), W / 2, 1815);
    }
  } else if (params.templateId === 'filmstrip') {
    const stripX = 110;
    const stripW = W - stripX * 2;
    ctx.fillStyle = '#0A0B0D';
    ctx.fillRect(stripX, 90, stripW, H - 180);

    // Sol ve sağ 35mm film delikleri
    ctx.fillStyle = theme.darkText ? '#E5ECEF' : '#252B32';
    for (let y = 130; y < H - 140; y += 72) {
      drawRoundedRectPath(ctx, stripX + 18, y, 36, 44, 8);
      ctx.fill();
      drawRoundedRectPath(ctx, stripX + stripW - 54, y, 36, 44, 8);
      ctx.fill();
    }

    // Üst başlık
    ctx.fillStyle = '#E6B86A';
    ctx.font = '700 28px "Courier Prime", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(titleText.toUpperCase(), stripX + 76, 152);
    ctx.textAlign = 'right';
    ctx.fillText(subtitleText.toUpperCase(), stripX + stripW - 76, 152);

    const slots = Math.max(1, Math.min(4, imgs.length));
    const frameAreaTop = 195;
    const frameAreaH = H - 350;
    const frameGap = 28;
    const frameH = (frameAreaH - frameGap * (slots - 1)) / slots;
    const frameX = stripX + 76;
    const frameW = stripW - 152;

    for (let i = 0; i < slots; i += 1) {
      const fy = frameAreaTop + i * (frameH + frameGap);
      if (imgs[i]) {
        drawImageCover(ctx, imgs[i], frameX, fy, frameW, frameH, 10);
      }
      ctx.fillStyle = 'rgba(230, 184, 106, 0.85)';
      ctx.font = '700 22px "Courier Prime", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`0${i + 1}A`, frameX + frameW - 12, fy + frameH - 12);
    }
  } else if (params.templateId === 'scrapbook') {
    // Üst başlık hapı
    ctx.fillStyle = primaryFg;
    ctx.textAlign = 'center';
    ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(titleText, W / 2, 185);
    ctx.fillStyle = secondaryFg;
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText(subtitleText.toUpperCase(), W / 2, 238);

    const count = Math.min(6, imgs.length);
    const layouts: Record<number, Array<{ cx: number; cy: number; w: number; h: number; a: number }>> = {
      1: [{ cx: 540, cy: 1030, w: 790, h: 1080, a: -2 }],
      2: [
        { cx: 440, cy: 740, w: 640, h: 720, a: -5 },
        { cx: 640, cy: 1340, w: 640, h: 720, a: 4 },
      ],
      3: [
        { cx: 360, cy: 650, w: 520, h: 620, a: -6 },
        { cx: 740, cy: 960, w: 520, h: 620, a: 5 },
        { cx: 390, cy: 1410, w: 540, h: 620, a: -3 },
      ],
      4: [
        { cx: 330, cy: 620, w: 470, h: 560, a: -5 },
        { cx: 760, cy: 680, w: 470, h: 560, a: 4 },
        { cx: 340, cy: 1290, w: 470, h: 560, a: 4 },
        { cx: 750, cy: 1360, w: 470, h: 560, a: -4 },
      ],
      5: [
        { cx: 320, cy: 580, w: 430, h: 480, a: -5 },
        { cx: 760, cy: 600, w: 430, h: 480, a: 5 },
        { cx: 540, cy: 1020, w: 470, h: 510, a: -1 },
        { cx: 320, cy: 1480, w: 430, h: 480, a: 4 },
        { cx: 760, cy: 1500, w: 430, h: 480, a: -4 },
      ],
      6: [
        { cx: 320, cy: 560, w: 420, h: 440, a: -4 },
        { cx: 760, cy: 580, w: 420, h: 440, a: 4 },
        { cx: 320, cy: 1040, w: 420, h: 440, a: 3 },
        { cx: 760, cy: 1060, w: 420, h: 440, a: -3 },
        { cx: 320, cy: 1520, w: 420, h: 440, a: -4 },
        { cx: 760, cy: 1540, w: 420, h: 440, a: 4 },
      ],
    };

    const placements = layouts[count] || layouts[4];
    imgs.slice(0, count).forEach((im, idx) => {
      const p = placements[idx];
      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.rotate((p.a * Math.PI) / 180);
      ctx.shadowColor = 'rgba(12, 20, 28, 0.34)';
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 14;
      drawRoundedRectPath(ctx, -p.w / 2 - 10, -p.h / 2 - 10, p.w + 20, p.h + 20, 32);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.rotate((p.a * Math.PI) / 180);
      drawImageCover(ctx, im, -p.w / 2, -p.h / 2, p.w, p.h, 24);
      ctx.restore();
    });
  } else if (params.templateId === 'magazine') {
    if (imgs[0]) {
      drawImageCover(ctx, imgs[0], 0, 0, W, H, 0);
    }
    // Üst & alt editöryal gradient karartma
    const topG = ctx.createLinearGradient(0, 0, 0, 440);
    topG.addColorStop(0, 'rgba(8, 12, 16, 0.78)');
    topG.addColorStop(1, 'rgba(8, 12, 16, 0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, W, 440);

    const botG = ctx.createLinearGradient(0, H - 560, 0, H);
    botG.addColorStop(0, 'rgba(8, 12, 16, 0)');
    botG.addColorStop(1, 'rgba(8, 12, 16, 0.88)');
    ctx.fillStyle = botG;
    ctx.fillRect(0, H - 560, W, 560);

    // İnce beyaz dergi çerçevesi
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, W - 96, H - 96);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '700 96px "Playfair Display", Georgia, serif';
    ctx.fillText(titleText.toUpperCase(), W / 2, 200);

    // Ek küçük fotoğraf kartları (2-3 fotoğraf seçildiyse)
    if (imgs.length > 1) {
      const subW = 280;
      const subH = 340;
      imgs.slice(1, 3).forEach((im, i) => {
        const sx = W - 86 - subW - i * (subW + 24);
        const sy = H - 460;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 24;
        drawRoundedRectPath(ctx, sx - 6, sy - 6, subW + 12, subH + 12, 22);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();
        drawImageCover(ctx, im, sx, sy, subW, subH, 16);
      });
    }

    ctx.fillStyle = '#D9F1F7';
    ctx.textAlign = 'left';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.fillText('ISSUE · 2026', 86, H - 205);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 44px "Playfair Display", Georgia, serif';
    ctx.fillText(subtitleText, 86, H - 140);
  } else if (params.templateId === 'minimal-frame') {
    const padX = 88;
    const topY = 170;
    const frameW = W - padX * 2;
    const frameH = 1360;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 22, 30, 0.22)';
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 18;
    drawRoundedRectPath(ctx, padX, topY, frameW, frameH, 36);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    if (imgs.length >= 2) {
      const halfH = (frameH - 16) / 2;
      drawImageCover(ctx, imgs[0], padX, topY, frameW, halfH, 28);
      drawImageCover(ctx, imgs[1], padX, topY + halfH + 16, frameW, halfH, 28);
    } else if (imgs[0]) {
      drawImageCover(ctx, imgs[0], padX, topY, frameW, frameH, 36);
    }

    ctx.fillStyle = primaryFg;
    ctx.textAlign = 'center';
    ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(titleText, W / 2, topY + frameH + 110);
    ctx.fillStyle = secondaryFg;
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillText(subtitleText, W / 2, topY + frameH + 168);
  } else if (params.templateId === 'daily-recap') {
    ctx.fillStyle = primaryFg;
    ctx.textAlign = 'left';
    ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(titleText, 72, 185);
    ctx.fillStyle = secondaryFg;
    ctx.font = '600 28px Inter, system-ui, sans-serif';
    ctx.fillText(subtitleText, 72, 240);

    const gridX = 64;
    const gridY = 300;
    const gridW = W - 128;
    const gridH = H - 410;
    const gap = 20;
    const layout = getCollageLayoutById(
      imgs.length <= 1 ? '2-rows' : getDefaultCollageLayoutId(imgs.length)
    );
    const cells = imgs.length === 1 ? [{ x: 0, y: 0, w: 1, h: 1 }] : layout.cells;

    cells.forEach((cell, idx) => {
      const im = imgs[idx];
      if (!im) return;
      const rx = gridX + cell.x * gridW + gap / 2;
      const ry = gridY + cell.y * gridH + gap / 2;
      const rw = cell.w * gridW - gap;
      const rh = cell.h * gridH - gap;
      drawImageCover(ctx, im, rx, ry, rw, rh, 28);
    });
  } else if (params.templateId === 'add-yours') {
    // Arka plana tek fotoğraf veya 2x2/2-satır kolaj yerleştir
    if (imgs.length >= 2) {
      const l = getCollageLayoutById(getDefaultCollageLayoutId(imgs.length));
      l.cells.forEach((cell, idx) => {
        if (imgs[idx]) {
          drawImageCover(ctx, imgs[idx], cell.x * W, cell.y * H, cell.w * W, cell.h * H, 0);
        }
      });
    } else if (imgs[0]) {
      drawImageCover(ctx, imgs[0], 0, 0, W, H, 0);
    }

    // Ortada Instagram tarzı "Sen de ekle" cam kartı
    const cardW = 780;
    const cardH = 310;
    const cardX = (W - cardW) / 2;
    const cardY = H - 560;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.36)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 16;
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 38);
    ctx.fillStyle = 'rgba(20, 28, 36, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 241, 247, 0.32)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#F4F8FA';
    ctx.textAlign = 'center';
    ctx.font = '700 42px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(ctx, titleText, W / 2, cardY + 102, cardW - 96, 52, 2);

    // Alt "Sen de ekle" butonu görseli
    const pillW = 310;
    const pillH = 74;
    const pillX = (W - pillW) / 2;
    const pillY = cardY + cardH - 104;
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 37);
    ctx.fillStyle = '#D9F1F7';
    ctx.fill();

    ctx.fillStyle = '#18242D';
    ctx.font = '800 30px Inter, system-ui, sans-serif';
    ctx.fillText(`+ ${subtitleText}`, W / 2, pillY + 47);
  } else if (params.templateId === 'mood-card') {
    const cardX = 80;
    const cardY = 230;
    const cardW = W - 160;
    const cardH = 1440;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.32)';
    ctx.shadowBlur = 48;
    ctx.shadowOffsetY = 18;
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 48);
    ctx.fillStyle = theme.darkText ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.11)';
    ctx.fill();
    ctx.strokeStyle = theme.darkText ? 'rgba(29,41,51,0.12)' : 'rgba(217,241,247,0.22)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Üst mood etiketi
    ctx.fillStyle = primaryFg;
    ctx.textAlign = 'center';
    ctx.font = '800 46px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(titleText, W / 2, cardY + 108);

    const imgX = cardX + 46;
    const imgY = cardY + 158;
    const imgW = cardW - 92;
    const imgH = 1060;
    if (imgs.length >= 2) {
      const h2 = (imgH - 18) / 2;
      drawImageCover(ctx, imgs[0], imgX, imgY, imgW, h2, 30);
      drawImageCover(ctx, imgs[1], imgX, imgY + h2 + 18, imgW, h2, 30);
    } else if (imgs[0]) {
      drawImageCover(ctx, imgs[0], imgX, imgY, imgW, imgH, 32);
    }

    // Alt mood hapı
    const pillW = Math.min(cardW - 140, Math.max(360, subtitleText.length * 24 + 90));
    const pillH = 74;
    const pillX = (W - pillW) / 2;
    const pillY = imgY + imgH + 64;
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 37);
    ctx.fillStyle = theme.darkText ? '#1D2933' : '#D9F1F7';
    ctx.fill();
    ctx.fillStyle = theme.darkText ? '#F4F8FA' : '#18242D';
    ctx.font = '700 30px Inter, system-ui, sans-serif';
    ctx.fillText(subtitleText, W / 2, pillY + 47);
  }

  return canvasToJpegResult(canvas);
}
