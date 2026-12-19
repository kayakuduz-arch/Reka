import type { CSSProperties } from 'react';
import {
  CREATOR_EXTRA_COLORS,
  CREATOR_EXTRA_FONTS,
  CREATOR_EXTRA_TEXT_EFFECTS,
  CREATOR_FILTERS_100,
  type CreatorFilterCategory,
} from '../data/creatorMediaExtras';
import type {
  MediaFilterName,
  StoryFontFamily,
  StoryTextAnimation,
  StoryTextBgStyle,
  StoryTextEffect,
} from '../types/social';

export interface MediaFilterDef {
  id: MediaFilterName;
  label: string;
  cssFilter: string;
  overlayTint?: string;
  swatchGradient: string;
  category?: CreatorFilterCategory;
  isCreatorOnly?: boolean;
}

/**
 * 30 farklı görsel filtresi + Özgün (none).
 * Hem Hikâye (CreateStoryScreen & StoryViewerModal) hem Gönderi (CreatePostScreen) tarafında ortak kullanılır.
 */
export const MEDIA_FILTER_LIST: MediaFilterDef[] = [
  {
    id: 'none',
    label: 'Özgün',
    cssFilter: 'none',
    swatchGradient: 'linear-gradient(135deg, #2a333b, #4e5d69)',
  },
  {
    id: 'film_35mm',
    label: 'Film • 35mm',
    cssFilter: 'contrast(1.08) saturate(0.88) sepia(0.16) brightness(0.98)',
    overlayTint: 'rgba(220, 185, 130, 0.1)',
    swatchGradient: 'linear-gradient(135deg, #7c6852, #d8c2a4)',
  },
  {
    id: 'buz',
    label: 'Buz',
    cssFilter: 'brightness(1.06) contrast(1.04) saturate(0.82) hue-rotate(8deg)',
    overlayTint: 'rgba(217, 241, 247, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #9ec9d8, #e6f6fa)',
  },
  {
    id: 'sis',
    label: 'Sis',
    cssFilter: 'brightness(1.08) contrast(0.9) saturate(0.75)',
    overlayTint: 'rgba(199, 227, 234, 0.18)',
    swatchGradient: 'linear-gradient(135deg, #b8ccd4, #eef5f7)',
  },
  {
    id: 'acik_gokyuzu',
    label: 'Açık Gökyüzü',
    cssFilter: 'brightness(1.07) contrast(1.06) saturate(1.12)',
    overlayTint: 'rgba(184, 214, 224, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #68a4c4, #d7edf7)',
  },
  {
    id: 'celik',
    label: 'Çelik',
    cssFilter: 'contrast(1.15) saturate(0.6) brightness(0.96)',
    overlayTint: 'rgba(95, 109, 120, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #4b5761, #9aa8b3)',
  },
  {
    id: 'sinema',
    label: 'Sinema',
    cssFilter: 'contrast(1.22) saturate(0.92) brightness(0.94) hue-rotate(-8deg)',
    overlayTint: 'rgba(20, 65, 85, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #1b4b5a, #c78b53)',
  },
  {
    id: 'noir',
    label: 'Noir',
    cssFilter: 'grayscale(1) contrast(1.38) brightness(0.92)',
    swatchGradient: 'linear-gradient(135deg, #121518, #78828a)',
  },
  {
    id: 'sepya',
    label: 'Sepya',
    cssFilter: 'sepia(0.68) contrast(1.06) brightness(0.98)',
    swatchGradient: 'linear-gradient(135deg, #6f4e37, #d2b48c)',
  },
  {
    id: 'altin_saat',
    label: 'Altın Saat',
    cssFilter: 'brightness(1.08) saturate(1.26) sepia(0.24) contrast(1.04)',
    overlayTint: 'rgba(255, 196, 102, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #d9822b, #ffe08a)',
  },
  {
    id: 'gun_batimi',
    label: 'Gün Batımı',
    cssFilter: 'contrast(1.08) saturate(1.32) hue-rotate(-14deg) brightness(1.02)',
    overlayTint: 'rgba(235, 110, 125, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #d65a7b, #f7b074)',
  },
  {
    id: 'pastel',
    label: 'Pastel',
    cssFilter: 'brightness(1.12) contrast(0.88) saturate(0.92)',
    overlayTint: 'rgba(244, 224, 238, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #e5c3d9, #cbe6f2)',
  },
  {
    id: 'kuzey',
    label: 'Kuzey',
    cssFilter: 'contrast(1.1) saturate(0.72) brightness(1.03) hue-rotate(14deg)',
    overlayTint: 'rgba(130, 175, 205, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #52738c, #c7dfed)',
  },
  {
    id: 'polaroid',
    label: 'Polaroid',
    cssFilter: 'contrast(0.94) brightness(1.07) sepia(0.22) saturate(0.92)',
    overlayTint: 'rgba(255, 245, 220, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #a8997e, #f5ecd7)',
  },
  {
    id: 'kodak',
    label: 'Kodak Gold',
    cssFilter: 'contrast(1.12) saturate(1.28) sepia(0.18) brightness(1.03)',
    overlayTint: 'rgba(245, 190, 95, 0.1)',
    swatchGradient: 'linear-gradient(135deg, #c98a2c, #f6d578)',
  },
  {
    id: 'fuji',
    label: 'Fuji',
    cssFilter: 'contrast(1.1) saturate(1.24) hue-rotate(6deg) brightness(1.02)',
    overlayTint: 'rgba(110, 195, 165, 0.09)',
    swatchGradient: 'linear-gradient(135deg, #2d8a6d, #a5e0cc)',
  },
  {
    id: 'velvet',
    label: 'Kadife',
    cssFilter: 'contrast(0.92) brightness(0.94) saturate(0.86) sepia(0.1)',
    overlayTint: 'rgba(115, 78, 105, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #5c3b52, #b08ba5)',
  },
  {
    id: 'vogue',
    label: 'Vogue',
    cssFilter: 'contrast(1.24) saturate(0.78) brightness(1.04)',
    swatchGradient: 'linear-gradient(135deg, #3c4248, #d2d7dc)',
  },
  {
    id: 'cyber',
    label: 'Siber',
    cssFilter: 'contrast(1.22) saturate(1.45) hue-rotate(28deg)',
    overlayTint: 'rgba(72, 196, 232, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #2c88d9, #d645b8)',
  },
  {
    id: 'neon_gece',
    label: 'Neon Gece',
    cssFilter: 'contrast(1.32) saturate(1.5) brightness(0.9) hue-rotate(-18deg)',
    overlayTint: 'rgba(110, 50, 175, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #3f1c7a, #f04892)',
  },
  {
    id: 'okyanus',
    label: 'Okyanus',
    cssFilter: 'contrast(1.08) saturate(1.12) hue-rotate(18deg) brightness(0.97)',
    overlayTint: 'rgba(42, 128, 175, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #1b5c82, #76c8de)',
  },
  {
    id: 'orman',
    label: 'Orman',
    cssFilter: 'contrast(1.12) saturate(1.14) hue-rotate(-10deg) brightness(0.94)',
    overlayTint: 'rgba(54, 110, 74, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #274f35, #7fb089)',
  },
  {
    id: 'lavanta',
    label: 'Lavanta',
    cssFilter: 'brightness(1.05) saturate(1.06) hue-rotate(-22deg)',
    overlayTint: 'rgba(170, 145, 220, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #7e68ad, #dcd2f5)',
  },
  {
    id: 'seftali',
    label: 'Şeftali',
    cssFilter: 'brightness(1.08) saturate(1.16) sepia(0.14) hue-rotate(-8deg)',
    overlayTint: 'rgba(255, 178, 148, 0.14)',
    swatchGradient: 'linear-gradient(135deg, #e08d6e, #ffd8c7)',
  },
  {
    id: 'karamel',
    label: 'Karamel',
    cssFilter: 'contrast(1.14) sepia(0.32) saturate(1.15) brightness(0.95)',
    overlayTint: 'rgba(155, 98, 52, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #6e4220, #d49d6a)',
  },
  {
    id: 'mat_siyah',
    label: 'Mat Siyah',
    cssFilter: 'grayscale(1) contrast(0.92) brightness(1.06)',
    overlayTint: 'rgba(45, 52, 58, 0.16)',
    swatchGradient: 'linear-gradient(135deg, #323940, #9da5ad)',
  },
  {
    id: 'yuksek_kontrast',
    label: 'Keskin',
    cssFilter: 'contrast(1.36) saturate(1.22) brightness(1.02)',
    swatchGradient: 'linear-gradient(135deg, #1f2e3a, #71a8c4)',
  },
  {
    id: 'ruya',
    label: 'Rüya',
    cssFilter: 'brightness(1.15) contrast(0.86) saturate(1.12)',
    overlayTint: 'rgba(232, 240, 255, 0.16)',
    swatchGradient: 'linear-gradient(135deg, #a7c4e8, #f8e8f5)',
  },
  {
    id: 'retro_90s',
    label: "Retro 90'lar",
    cssFilter: 'contrast(1.06) sepia(0.28) saturate(0.86) hue-rotate(12deg)',
    overlayTint: 'rgba(152, 176, 130, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #6b7d59, #d8d4a7)',
  },
  {
    id: 'kis',
    label: 'Kış',
    cssFilter: 'brightness(1.1) contrast(1.05) saturate(0.58) hue-rotate(16deg)',
    overlayTint: 'rgba(210, 232, 248, 0.16)',
    swatchGradient: 'linear-gradient(135deg, #8aa9bf, #eef7fc)',
  },
  {
    id: 'gumus',
    label: 'Gümüş',
    cssFilter: 'grayscale(0.92) contrast(1.18) brightness(1.05)',
    overlayTint: 'rgba(195, 210, 222, 0.12)',
    swatchGradient: 'linear-gradient(135deg, #75828c, #e2eaef)',
  },
];

export const MEDIA_FILTERS: Record<MediaFilterName, MediaFilterDef> = {
  ...Object.fromEntries(MEDIA_FILTER_LIST.map((f) => [f.id, f])),
  // Legacy keys mapped safely
  sicak: {
    id: 'sicak',
    label: 'Sıcak',
    cssFilter: 'sepia(0.22) saturate(1.18) brightness(1.03)',
    swatchGradient: 'linear-gradient(135deg, #c98650, #f5d1a6)',
  },
  mono: {
    id: 'mono',
    label: 'Siyah-Beyaz',
    cssFilter: 'grayscale(1) contrast(1.08)',
    swatchGradient: 'linear-gradient(135deg, #2a2f33, #aeb6bd)',
  },
  ...Object.fromEntries(CREATOR_FILTERS_100.map((f) => [f.id, f])),
} as Record<string, MediaFilterDef>;

export const ALL_MEDIA_FILTERS_WITH_CREATOR: MediaFilterDef[] = [
  ...MEDIA_FILTER_LIST,
  ...CREATOR_FILTERS_100,
];

export function getMediaFiltersForUser(isCreator: boolean): MediaFilterDef[] {
  return isCreator ? ALL_MEDIA_FILTERS_WITH_CREATOR : MEDIA_FILTER_LIST;
}

export function getMediaFilter(name?: string | null): MediaFilterDef {
  if (!name) return MEDIA_FILTERS.none;
  return MEDIA_FILTERS[name] || MEDIA_FILTERS.none;
}

// ============================================================================
// HİKÂYE METİN STİLLERİ, RENKLERİ, EFEKTLERİ VE ANİMASYONLARI
// ============================================================================

export interface StoryFontDef {
  id: StoryFontFamily;
  label: string;
  category?: string;
  fontFamily: string;
  fontWeight: number;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: string;
  textTransform?: 'none' | 'uppercase';
  defaultTextShadow?: string;
  defaultTextStroke?: string;
  isCreatorOnly?: boolean;
}

export const STORY_FONT_LIST: StoryFontDef[] = [
  {
    id: 'modern',
    label: 'Modern',
    fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
    fontWeight: 700,
    letterSpacing: '-0.01em',
  },
  {
    id: 'classic',
    label: 'Classic',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    fontWeight: 700,
  },
  {
    id: 'signature',
    label: 'Signature',
    fontFamily: "'Dancing Script', cursive",
    fontWeight: 700,
  },
  {
    id: 'editor',
    label: 'Editor',
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 700,
  },
  {
    id: 'poster',
    label: 'Poster',
    fontFamily: "'Oswald', Impact, sans-serif",
    fontWeight: 700,
    letterSpacing: '0.03em',
    textTransform: 'uppercase',
  },
  {
    id: 'bubble',
    label: 'Bubble',
    fontFamily: "'Fredoka', 'Inter', sans-serif",
    fontWeight: 700,
  },
  {
    id: 'deco',
    label: 'Deco',
    fontFamily: "'Poiret One', 'Plus Jakarta Sans', sans-serif",
    fontWeight: 600,
    letterSpacing: '0.06em',
  },
  {
    id: 'squeeze',
    label: 'SQUEEZE',
    fontFamily: "'Anton', Impact, sans-serif",
    fontWeight: 400,
    letterSpacing: '0.02em',
    textTransform: 'uppercase',
  },
  {
    id: 'typewriter',
    label: 'Typewriter',
    fontFamily: "'Courier Prime', 'Courier New', monospace",
    fontWeight: 700,
  },
  {
    id: 'strong',
    label: 'Strong',
    fontFamily: "'Montserrat', sans-serif",
    fontWeight: 800,
    fontStyle: 'italic',
  },
  {
    id: 'elegant',
    label: 'Elegant',
    fontFamily: "'Cormorant Garamond', Georgia, serif",
    fontWeight: 600,
    fontStyle: 'italic',
  },
];

export const STORY_TEXT_COLORS = [
  { label: 'Buz Beyazı', value: '#F4F8FA' },
  { label: 'Gece Siyahı', value: '#181E24' },
  { label: 'Açık Buzul', value: '#D9F1F7' },
  { label: 'Soluk Gök', value: '#B8D6E0' },
  { label: 'Çelik Gri', value: '#5F6D78' },
  { label: 'Mercan', value: '#FF5E6C' },
  { label: 'Altın Sarı', value: '#FFD166' },
  { label: 'Nane Yeşili', value: '#4CD4A9' },
  { label: 'Gökyüzü', value: '#4EA8DE' },
  { label: 'Lavanta', value: '#B388EB' },
  { label: 'Pembe', value: '#F78FB3' },
  { label: 'Turuncu', value: '#FF9F43' },
];

export const STORY_TEXT_EFFECTS: Array<{ id: StoryTextEffect; label: string }> = [
  { id: 'none', label: 'Yok' },
  { id: 'outline', label: 'Kontur' },
  { id: 'neon', label: 'Neon' },
  { id: 'shadow', label: 'Gölge' },
  { id: 'three_d', label: '3D' },
  { id: 'shimmer', label: 'Işıltı' },
  { id: 'retro', label: 'Retro' },
];

export const STORY_TEXT_ANIMATIONS: Array<{ id: StoryTextAnimation; label: string }> = [
  { id: 'none', label: 'Yok' },
  { id: 'typewriter', label: 'Daktilo' },
  { id: 'fade', label: 'Belirme' },
  { id: 'bounce', label: 'Zıplama' },
  { id: 'pop', label: 'Patlama' },
  { id: 'wave', label: 'Dalga' },
  { id: 'glitch', label: 'Titreme' },
];

export const STORY_MUSIC_PRESETS = [
  { artist: 'Göksel İpekçi', title: 'BAR' },
  { artist: 'Mabel Matiz', title: 'Antidepresan' },
  { artist: 'Duman', title: 'Senden Daha Güzel' },
  { artist: 'Teoman', title: 'İstanbul’da Sonbahar' },
  { artist: 'Sertab Erener', title: 'Rengarenk' },
  { artist: 'Mor ve Ötesi', title: 'Bir Derdim Var' },
  { artist: 'Sezen Aksu', title: 'Gülümse' },
  { artist: 'Yüzyüzeyken Konuşuruz', title: 'Dinle Beni Bi’' },
];

export function isLightHex(hex?: string): boolean {
  if (!hex || !hex.startsWith('#')) return true;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return true;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export const ALL_STORY_FONTS_WITH_CREATOR: StoryFontDef[] = [
  ...STORY_FONT_LIST,
  ...CREATOR_EXTRA_FONTS,
];

export const ALL_STORY_COLORS_WITH_CREATOR = [
  ...STORY_TEXT_COLORS,
  ...CREATOR_EXTRA_COLORS,
];

export const ALL_STORY_EFFECTS_WITH_CREATOR: Array<{ id: StoryTextEffect; label: string }> = [
  ...STORY_TEXT_EFFECTS,
  ...CREATOR_EXTRA_TEXT_EFFECTS,
];

export function getStoryFontsForUser(isCreator: boolean): StoryFontDef[] {
  return isCreator ? ALL_STORY_FONTS_WITH_CREATOR : STORY_FONT_LIST;
}

export function getStoryColorsForUser(isCreator: boolean) {
  return isCreator ? ALL_STORY_COLORS_WITH_CREATOR : STORY_TEXT_COLORS;
}

export function getStoryTextEffectsForUser(isCreator: boolean) {
  return isCreator ? ALL_STORY_EFFECTS_WITH_CREATOR : STORY_TEXT_EFFECTS;
}

export function buildStoryTextStyle(params: {
  fontFamily?: StoryFontFamily;
  fontSize?: 'sm' | 'md' | 'lg';
  fontSizePx?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  textEffect?: StoryTextEffect;
  bgStyle?: StoryTextBgStyle;
}): CSSProperties {
  const fontDef =
    ALL_STORY_FONTS_WITH_CREATOR.find((f) => f.id === (params.fontFamily || 'classic')) ||
    STORY_FONT_LIST[1];

  const legacyPx =
    params.fontSize === 'lg' ? 28 : params.fontSize === 'sm' ? 16 : 21;
  const px = params.fontSizePx || legacyPx;
  const baseColor = params.color || '#F4F8FA';
  const bgStyle = params.bgStyle || 'none';
  const effect = params.textEffect || 'none';

  let textColor = baseColor;
  let backgroundColor = 'transparent';
  let padding = '4px 10px';
  let borderRadius = 10;

  if (bgStyle === 'solid') {
    backgroundColor = baseColor;
    textColor = isLightHex(baseColor) ? '#181E24' : '#F4F8FA';
    padding = '6px 14px';
    borderRadius = 12;
  } else if (bgStyle === 'translucent') {
    backgroundColor = isLightHex(baseColor)
      ? 'rgba(20, 27, 33, 0.56)'
      : 'rgba(244, 248, 250, 0.85)';
    padding = '6px 14px';
    borderRadius = 12;
  } else if (bgStyle === 'inverted') {
    backgroundColor = isLightHex(baseColor) ? '#181E24' : '#F4F8FA';
    textColor = baseColor;
    padding = '6px 14px';
    borderRadius = 12;
  }

  let textShadow = fontDef.defaultTextShadow || '0 2px 10px rgba(15, 22, 28, 0.45)';
  let webkitTextStroke: string | undefined = fontDef.defaultTextStroke;

  if (effect === 'outline') {
    webkitTextStroke = isLightHex(textColor) ? '1.3px #181E24' : '1.3px #F4F8FA';
    textShadow = '0 2px 6px rgba(0, 0, 0, 0.45)';
  } else if (effect === 'neon') {
    textShadow = `0 0 6px ${baseColor}, 0 0 16px ${baseColor}, 0 0 28px ${baseColor}`;
  } else if (effect === 'shadow') {
    textShadow = '0 4px 14px rgba(0, 0, 0, 0.85), 2px 3px 0 rgba(0, 0, 0, 0.55)';
  } else if (effect === 'three_d') {
    textShadow =
      '1px 1px 0 rgba(24,30,36,0.9), 2px 2px 0 rgba(24,30,36,0.8), 3px 3px 0 rgba(24,30,36,0.7), 4px 4px 0 rgba(24,30,36,0.6)';
  } else if (effect === 'shimmer') {
    textShadow = `0 0 10px rgba(255,255,255,0.9), 0 0 22px ${baseColor}`;
  } else if (effect === 'retro') {
    textShadow = '2px 2px 0 #FF5E6C, -2px -2px 0 #4EA8DE';
  } else if (effect === 'cr_gold_glow') {
    textShadow = '0 0 8px #fde047, 0 0 20px #f59e0b, 0 2px 6px rgba(0,0,0,0.65)';
  } else if (effect === 'cr_cyber_split') {
    textShadow = '3px 0 0 #06b6d4, -3px 0 0 #ec4899, 0 0 12px rgba(139,92,246,0.75)';
  } else if (effect === 'cr_purple_aura') {
    textShadow = '0 0 8px #c084fc, 0 0 22px #7c3aed, 0 0 36px #4c1d95';
  } else if (effect === 'cr_ember') {
    textShadow = '0 0 8px #fb923c, 0 0 18px #dc2626, 0 3px 6px rgba(0,0,0,0.75)';
  } else if (effect === 'cr_frost') {
    textShadow = '0 0 8px #e0f2fe, 0 0 20px #38bdf8, 0 2px 4px rgba(12,74,110,0.6)';
  } else if (effect === 'cr_emerald_glow') {
    textShadow = '0 0 8px #6ee7b7, 0 0 20px #10b981, 0 2px 6px rgba(6,78,59,0.7)';
  } else if (effect === 'cr_velvet_shadow') {
    textShadow = '0 8px 24px rgba(0,0,0,0.95), 0 3px 6px rgba(0,0,0,0.85)';
  } else if (effect === 'cr_chrome') {
    webkitTextStroke = '1px rgba(255,255,255,0.85)';
    textShadow = '0 2px 0 #64748b, 0 4px 10px rgba(15,23,42,0.75)';
  }

  return {
    fontFamily: fontDef.fontFamily,
    fontWeight: fontDef.fontWeight,
    fontStyle: fontDef.fontStyle || 'normal',
    letterSpacing: fontDef.letterSpacing,
    textTransform: fontDef.textTransform,
    fontSize: `${px}px`,
    lineHeight: 1.25,
    textAlign: params.align || 'center',
    color: textColor,
    backgroundColor,
    padding,
    borderRadius,
    textShadow,
    WebkitTextStroke: webkitTextStroke,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  };
}

export function getStoryAnimationClass(anim?: StoryTextAnimation): string {
  if (!anim || anim === 'none') return '';
  return `story-anim--${anim}`;
}
