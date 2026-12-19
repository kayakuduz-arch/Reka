import type {
  AspectRatioOption,
  PostFilterName,
  PostOverlayItem,
} from '../types/social';
import { supabase } from '../services/supabaseClient';
import {
  ALL_STORY_FONTS_WITH_CREATOR,
  getMediaFilter,
  isLightHex,
  MEDIA_FILTERS,
  STORY_FONT_LIST,
} from './mediaFilters';
import { stripCreatorTextStyle } from './creatorTextStyleCodec';

export const BIO_MAX_WORDS = 1000;
export const MAX_PROFILE_PHOTOS = 5;
export const MAX_POST_MEDIA = 30;

/**
 * Boşluk, sekme, satır sonu ve ardışık boşlukları doğru şekilde ayırarak
 * kesin kelime sayısını hesaplar (veritabanındaki public.count_words ile birebir uyumlu).
 */
export function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  const trimmed = stripCreatorTextStyle(text).trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function formatRelativeTurkishTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return 'Az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} gün`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return `${diffWeek} hf`;

  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function resolveAvatarUrl(profile?: {
  avatar_path?: string | null;
  avatar_url?: string | null;
} | null): string | null {
  if (!profile) return null;
  if (profile.avatar_path) {
    const { data } = supabase.storage.from('avatars').getPublicUrl(profile.avatar_path);
    return data.publicUrl;
  }
  return profile.avatar_url || null;
}

export function resolveBannerUrl(profile?: {
  banner_path?: string | null;
} | null): string | null {
  if (!profile?.banner_path) return null;
  if (/^https?:\/\//i.test(profile.banner_path)) return profile.banner_path;
  const { data } = supabase.storage.from('avatars').getPublicUrl(profile.banner_path);
  return data.publicUrl;
}

export const STORY_FILTERS = MEDIA_FILTERS;

export const MECNUN_STORY_COLORS = [
  { label: 'Buz Beyazı', value: '#F4F8FA' },
  { label: 'Açık Buzul', value: '#D9F1F7' },
  { label: 'Soluk Gök', value: '#B8D6E0' },
  { label: 'Duman Gri', value: '#7D8D99' },
  { label: 'Çelik Gri', value: '#5F6D78' },
];

export interface CropParams {
  aspect: AspectRatioOption | '9:16' | 'banner';
  zoom: number; // 1..3
  offsetX: number; // -50..50 yüzde
  offsetY: number; // -50..50 yüzde
}

/**
 * Bir görseli belirtilen en/boy oranı, yakınlaştırma ve kaydırma değerleriyle kırpıp
 * JPEG Blob olarak döndürür (profil fotoğrafı, gönderi medyası ve hikâye için).
 */
export async function cropImageToBlob(
  imageSrc: string,
  params: CropParams,
  maxDimension = 1280
): Promise<Blob> {
  let localBlobUrl: string | null = null;
  let effectiveSrc = imageSrc;

  // Uzak HTTP(S) görselleri önce Blob'a çekerek Android WebView CORS/tainted-canvas hatalarını önle
  if (/^https?:\/\//i.test(imageSrc)) {
    try {
      const res = await fetch(imageSrc);
      if (res.ok) {
        const fetchedBlob = await res.blob();
        localBlobUrl = URL.createObjectURL(fetchedBlob);
        effectiveSrc = localBlobUrl;
      }
    } catch {
      // Ağ üzerinden blob çekilemezse orijinal URL ile devam et
    }
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (/^https?:\/\//i.test(effectiveSrc)) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => {
        if (typeof el.decode === 'function') {
          void el.decode().then(() => resolve(el)).catch(() => resolve(el));
        } else {
          resolve(el);
        }
      };
      el.onerror = () => reject(new Error('Görsel kırpma için yüklenemedi.'));
      el.src = effectiveSrc;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;

    let targetRatio = naturalW / naturalH;
    if (params.aspect === '1:1') targetRatio = 1;
    else if (params.aspect === '4:5') targetRatio = 4 / 5;
    else if (params.aspect === '9:16') targetRatio = 9 / 16;
    else if (params.aspect === 'banner') targetRatio = 16 / 6;

    let outW: number;
    let outH: number;
    if (targetRatio >= 1) {
      outW = Math.min(maxDimension, Math.max(600, naturalW));
      outH = Math.round(outW / targetRatio);
    } else {
      outH = Math.min(maxDimension, Math.max(720, naturalH));
      outW = Math.round(outH * targetRatio);
    }

    outW = Math.max(2, outW - (outW % 2));
    outH = Math.max(2, outH - (outH % 2));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    // willReadFrequently: true Android Mali/Adreno GPU readback glitchlerini engeller (CPU yazılım çizimi)
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Tarayıcı görsel düzenleme desteği sunmuyor.');
    }

    const coverScale = Math.max(outW / naturalW, outH / naturalH);
    const scale = coverScale * Math.max(1, params.zoom);
    const drawW = naturalW * scale;
    const drawH = naturalH * scale;

    const maxPanX = Math.max(0, (drawW - outW) / 2);
    const maxPanY = Math.max(0, (drawH - outH) / 2);

    const dx = (outW - drawW) / 2 + (params.offsetX / 50) * maxPanX;
    const dy = (outH - drawH) / 2 + (params.offsetY / 50) * maxPanY;

    ctx.fillStyle = '#F4F8FA';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, drawW, drawH);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }
          try {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
            const parts = dataUrl.split(',');
            const bin = atob(parts[1]);
            const arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
            resolve(new Blob([arr], { type: 'image/jpeg' }));
          } catch {
            reject(new Error('Kırpılmış görsel oluşturulamadı.'));
          }
        },
        'image/jpeg',
        0.88
      );
    });
  } finally {
    if (localBlobUrl) {
      URL.revokeObjectURL(localBlobUrl);
    }
  }
}

export const POST_FILTERS = MEDIA_FILTERS;

export interface PostImageAdjustments {
  brightness: number; // 70..130 (default 100)
  contrast: number;   // 70..130 (default 100)
  saturate: number;   // 0..160  (default 100)
  warmth: number;     // 0..40   (default 0 sepia)
}

export function buildCombinedCssFilter(
  filterName: PostFilterName,
  adj: PostImageAdjustments
): string {
  const parts: string[] = [];
  const base = POST_FILTERS[filterName]?.cssFilter;
  if (base && base !== 'none') parts.push(base);
  if (adj.brightness !== 100) parts.push(`brightness(${adj.brightness / 100})`);
  if (adj.contrast !== 100) parts.push(`contrast(${adj.contrast / 100})`);
  if (adj.saturate !== 100) parts.push(`saturate(${adj.saturate / 100})`);
  if (adj.warmth > 0) parts.push(`sepia(${adj.warmth / 100})`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export interface BakePostImageParams {
  aspect: AspectRatioOption;
  zoom: number;
  offsetX: number;
  offsetY: number;
  filterName: PostFilterName;
  adjustments: PostImageAdjustments;
  overlays: PostOverlayItem[];
}

export async function bakeEditedPostImageToBlob(
  imageSrc: string,
  params: BakePostImageParams,
  maxDimension = 1280
): Promise<Blob> {
  const loadHtmlImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (/^https?:\/\//i.test(src)) el.crossOrigin = 'anonymous';
      el.onload = () => {
        if (typeof el.decode === 'function') {
          void el.decode().then(() => resolve(el)).catch(() => resolve(el));
        } else {
          resolve(el);
        }
      };
      el.onerror = () => reject(new Error('Görsel düzenlenirken yüklenemedi.'));
      el.src = src;
    });

  const img = await loadHtmlImage(imageSrc);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  let targetRatio = naturalW / naturalH;
  if (params.aspect === '1:1') targetRatio = 1;
  else if (params.aspect === '4:5') targetRatio = 4 / 5;

  let outW: number;
  let outH: number;
  if (targetRatio >= 1) {
    outW = Math.min(maxDimension, Math.max(720, naturalW));
    outH = Math.round(outW / targetRatio);
  } else {
    outH = Math.min(maxDimension, Math.max(800, naturalH));
    outW = Math.round(outH * targetRatio);
  }

  outW = Math.max(2, outW - (outW % 2));
  outH = Math.max(2, outH - (outH % 2));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  // willReadFrequently: true Android Mali/Adreno GPU readback glitchlerini engeller (CPU yazılım çizimi)
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Görsel düzenleme motoru başlatılamadı.');

  const coverScale = Math.max(outW / naturalW, outH / naturalH);
  const scale = coverScale * Math.max(1, params.zoom);
  const drawW = naturalW * scale;
  const drawH = naturalH * scale;
  const maxPanX = Math.max(0, (drawW - outW) / 2);
  const maxPanY = Math.max(0, (drawH - outH) / 2);
  const dx = (outW - drawW) / 2 + (params.offsetX / 50) * maxPanX;
  const dy = (outH - drawH) / 2 + (params.offsetY / 50) * maxPanY;

  ctx.fillStyle = '#F4F8FA';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  const cssFilter = buildCombinedCssFilter(params.filterName, params.adjustments);
  if (cssFilter !== 'none') {
    ctx.filter = cssFilter;
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  const filterDef = getMediaFilter(params.filterName);
  if (filterDef.overlayTint) {
    ctx.save();
    ctx.fillStyle = filterDef.overlayTint;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Render rich overlays (styled text, stickers, emojis, polls, and image overlays) onto the exported canvas
  for (const ov of params.overlays) {
    const cx = (ov.x / 100) * outW;
    const cy = (ov.y / 100) * outH;

    if (ov.kind === 'text' && ov.text) {
      const fontDef =
        ALL_STORY_FONTS_WITH_CREATOR.find((f) => f.id === (ov.fontFamily || 'classic')) ||
        STORY_FONT_LIST[1];
      const basePx =
        ov.fontSizePx ||
        (ov.fontSize === 'lg' ? 30 : ov.fontSize === 'sm' ? 16 : 22);
      const px = Math.max(18, Math.round((basePx / 360) * outW));
      const rawText =
        fontDef.textTransform === 'uppercase' ? ov.text.toUpperCase() : ov.text;
      const lines = rawText.split('\n');
      const lineHeight = Math.round(px * 1.25);

      ctx.save();
      const fontStylePrefix = fontDef.fontStyle === 'italic' ? 'italic ' : '';
      ctx.font = `${fontStylePrefix}${fontDef.fontWeight} ${px}px ${fontDef.fontFamily}`;
      ctx.textAlign = ov.align || 'center';
      ctx.textBaseline = 'middle';

      const maxLineW = Math.max(
        ...lines.map((ln) => ctx.measureText(ln).width),
        px
      );
      const padX = Math.round(px * 0.52);
      const padY = Math.round(px * 0.34);
      const boxW = maxLineW + padX * 2;
      const boxH = lines.length * lineHeight + padY * 2;

      const baseColor = ov.color || '#F4F8FA';
      const bgStyle = ov.bgStyle || 'none';
      const effect = ov.textEffect || 'none';

      let fillTextColor = baseColor;
      let bgFill: string | null = null;
      if (bgStyle === 'solid') {
        bgFill = baseColor;
        fillTextColor = isLightHex(baseColor) ? '#181E24' : '#F4F8FA';
      } else if (bgStyle === 'translucent') {
        bgFill = isLightHex(baseColor)
          ? 'rgba(20, 27, 33, 0.58)'
          : 'rgba(244, 248, 250, 0.88)';
      } else if (bgStyle === 'inverted') {
        bgFill = isLightHex(baseColor) ? '#181E24' : '#F4F8FA';
        fillTextColor = baseColor;
      }

      if (bgFill) {
        ctx.fillStyle = bgFill;
        ctx.beginPath();
        ctx.roundRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, Math.round(px * 0.45));
        ctx.fill();
      }

      const drawLineX =
        ov.align === 'left'
          ? cx - maxLineW / 2
          : ov.align === 'right'
            ? cx + maxLineW / 2
            : cx;
      const firstLineY = cy - ((lines.length - 1) * lineHeight) / 2;

      lines.forEach((line, idx) => {
        const ly = firstLineY + idx * lineHeight;

        if (effect === 'retro') {
          ctx.fillStyle = '#FF5E6C';
          ctx.fillText(line, drawLineX + Math.max(2, px * 0.06), ly + Math.max(2, px * 0.06));
          ctx.fillStyle = '#4EA8DE';
          ctx.fillText(line, drawLineX - Math.max(2, px * 0.06), ly - Math.max(2, px * 0.06));
        } else if (effect === 'three_d') {
          ctx.fillStyle = 'rgba(24, 30, 36, 0.8)';
          for (let step = 4; step >= 1; step -= 1) {
            ctx.fillText(line, drawLineX + step * 2, ly + step * 2);
          }
        }

        if (effect === 'neon') {
          ctx.shadowColor = baseColor;
          ctx.shadowBlur = Math.round(px * 0.65);
        } else if (effect === 'shimmer') {
          ctx.shadowColor = '#FFFFFF';
          ctx.shadowBlur = Math.round(px * 0.55);
        } else if (effect === 'shadow') {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = Math.round(px * 0.35);
          ctx.shadowOffsetX = 3;
          ctx.shadowOffsetY = 4;
        } else {
          ctx.shadowColor = 'rgba(15, 22, 28, 0.42)';
          ctx.shadowBlur = Math.round(px * 0.25);
        }

        if (effect === 'outline') {
          ctx.lineWidth = Math.max(3, Math.round(px * 0.1));
          ctx.strokeStyle = isLightHex(fillTextColor) ? '#181E24' : '#F4F8FA';
          ctx.strokeText(line, drawLineX, ly);
        }

        ctx.fillStyle = fillTextColor;
        ctx.fillText(line, drawLineX, ly);
      });

      ctx.restore();
    } else if (ov.kind === 'emoji' && ov.text) {
      const px = Math.round(outW * 0.12);
      ctx.save();
      ctx.font = `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.text, cx, cy);
      ctx.restore();
    } else if (
      (ov.kind === 'location' ||
        ov.kind === 'time' ||
        ov.kind === 'mention' ||
        ov.kind === 'music') &&
      ov.text
    ) {
      const px = Math.round(outW * 0.036);
      const prefix =
        ov.kind === 'location'
          ? '📍 '
          : ov.kind === 'time'
            ? '🕒 '
            : ov.kind === 'music'
              ? '🎵 '
              : '@';
      const label =
        ov.kind === 'mention'
          ? `@${ov.text.replace(/^@/, '')}`
          : `${prefix}${ov.text}`;

      ctx.save();
      ctx.font = `700 ${px}px "Plus Jakarta Sans", Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const textW = ctx.measureText(label).width;
      const padX = Math.round(px * 0.85);
      const padY = Math.round(px * 0.45);
      const boxW = textW + padX * 2;
      const boxH = px + padY * 2;

      const isMusic = ov.kind === 'music';
      ctx.fillStyle = isMusic
        ? 'rgba(18, 24, 30, 0.82)'
        : 'rgba(244, 248, 250, 0.94)';
      ctx.strokeStyle = isMusic
        ? 'rgba(217, 241, 247, 0.4)'
        : 'rgba(184, 214, 224, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, boxH / 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isMusic ? '#F4F8FA' : '#5F6D78';
      ctx.fillText(label, cx, cy);
      ctx.restore();
    } else if (ov.kind === 'poll' && ov.text) {
      const cardW = Math.round(outW * 0.56);
      const pxQ = Math.round(outW * 0.036);
      const pxOpt = Math.round(outW * 0.032);
      const cardH = Math.round(pxQ * 4.2);

      ctx.save();
      ctx.fillStyle = 'rgba(244, 248, 250, 0.95)';
      ctx.strokeStyle = '#B8D6E0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 22);
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 ${pxQ}px "Plus Jakarta Sans", Inter, sans-serif`;
      ctx.fillStyle = '#5F6D78';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.text.slice(0, 32), cx, cy - cardH * 0.22);

      const optGap = 14;
      const optW = (cardW - 36 - optGap) / 2;
      const optH = Math.round(pxOpt * 2.1);
      const optY = cy + cardH * 0.16 - optH / 2;

      const drawOpt = (xLeft: number, label: string) => {
        ctx.fillStyle = '#D9F1F7';
        ctx.beginPath();
        ctx.roundRect(xLeft, optY, optW, optH, 14);
        ctx.fill();
        ctx.font = `700 ${pxOpt}px Inter, sans-serif`;
        ctx.fillStyle = '#5F6D78';
        ctx.fillText(label.slice(0, 14), xLeft + optW / 2, optY + optH / 2);
      };

      drawOpt(cx - cardW / 2 + 18, ov.pollOptionA || 'Evet');
      drawOpt(cx - cardW / 2 + 18 + optW + optGap, ov.pollOptionB || 'Hayır');
      ctx.restore();
    } else if (ov.kind === 'image' && ov.imageUrl) {
      try {
        const ovImg = await loadHtmlImage(ov.imageUrl);
        const targetW = ((ov.sizePct || 28) / 100) * outW;
        const targetH = (ovImg.naturalHeight / Math.max(1, ovImg.naturalWidth)) * targetW;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cx - targetW / 2, cy - targetH / 2, targetW, targetH, 16);
        ctx.clip();
        ctx.drawImage(ovImg, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
        ctx.restore();
      } catch {
        // Bindirme yüklenemezse ana görseli bozma
      }
    }
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          const parts = dataUrl.split(',');
          const bin = atob(parts[1]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/jpeg' }));
        } catch {
          reject(new Error('Düzenlenmiş görsel oluşturulamadı.'));
        }
      },
      'image/jpeg',
      0.88
    );
  });
}

export function getInitials(displayName?: string | null, username?: string | null): string {
  const source = (displayName || username || 'R').trim();
  return (
    source
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'R'
  );
}


// ============================================================================
// REKS TESPİTİ, GÖRSEL İZLENME SAYISI & HİKÂYE ARŞİVİ TARİH BİÇİMLENDİRME
// ============================================================================

const DISALLOWED_HOME_CONTENT_TYPES = new Set([
  'reel',
  'reels',
  'reks',
  'short_video',
  'shorts',
  'short',
]);

export function isReksPost(post: {
  content_type?: string | null;
  extras?: { postType?: string; reks?: { isReks?: boolean } } | null;
  media?: Array<{ media_type: string }>;
}): boolean {
  const ct = (post.content_type || '').toLowerCase();
  const pt = (post.extras?.postType || '').toLowerCase();
  if (DISALLOWED_HOME_CONTENT_TYPES.has(ct) || DISALLOWED_HOME_CONTENT_TYPES.has(pt)) {
    return true;
  }
  if (post.extras?.reks?.isReks) return true;
  // Normal bir gönderi (içinde video bulunsa bile) açıkça postType='post' işaretliyse Reks değildir
  if (pt === 'post') return false;
  const media = post.media || [];
  if (media.length === 1 && media[0]?.media_type === 'video') {
    return true;
  }
  return false;
}

/**
 * İstemci tarafı ek güvenlik filtresi:
 * Ana sayfada yalnızca silinmemiş, moderasyonca aktif, normal gönderi (post) türündeki
 * içeriklerin gösterilmesini garanti eder. Reels / Reks / Shorts kesinlikle hariçtir.
 */
export function isEligibleNormalHomePost(post: {
  content_type?: string | null;
  deleted_at?: string | null;
  moderation_status?: string | null;
  extras?: { postType?: string; reks?: { isReks?: boolean } } | null;
  media?: Array<{ media_type: string }>;
}): boolean {
  if (post.deleted_at) return false;
  if (post.moderation_status && post.moderation_status !== 'active') return false;
  if (isReksPost(post)) return false;
  const ct = (post.content_type || 'post').toLowerCase();
  if (ct !== 'post') return false;
  return true;
}

/**
 * Gerçek Reks izlenme / oynatılma sayısını kompakt biçimde gösterir (0, 12, 1,2 B, 1,5 Mn).
 */
export function formatRealReksViews(viewsCount?: number | null): string {
  const total = Math.max(0, Math.floor(Number(viewsCount) || 0));
  if (total >= 1_000_000) {
    return `${(total / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} Mn`;
  }
  if (total >= 1_000) {
    return `${(total / 1_000).toFixed(1).replace('.', ',').replace(',0', '')} B`;
  }
  return String(total);
}

/**
 * Geriye dönük uyumluluk için gerçek viewsCount değerini biçimlendirir (sahte sayı üretmez).
 */
export function formatDecorativeReksViews(post: {
  id: string;
  viewsCount?: number;
  likesCount?: number;
  commentsCount?: number;
}): string {
  return formatRealReksViews(post.viewsCount ?? 0);
}

const TURKISH_MONTHS_FULL = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_MONTHS_SHORT = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

/**
 * Örnek: "10 Kasım 2022" (tam) veya "10 Kas 2022" (kompakt)
 */
export function formatTurkishArchiveDate(iso: string, compact = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.getDate();
  const month = compact
    ? TURKISH_MONTHS_SHORT[d.getMonth()]
    : TURKISH_MONTHS_FULL[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}
