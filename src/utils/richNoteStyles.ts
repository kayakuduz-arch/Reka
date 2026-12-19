import type { CSSProperties } from 'react';
import {
  CREATOR_EXTRA_COLORS,
  CREATOR_EXTRA_FONTS,
} from '../data/creatorMediaExtras';
import type { NoteRichMeta } from '../types/messaging';
import { buildEffectCss } from './creatorTextStyleCodec';
import { isLightHex } from './mediaFilters';

export interface NoteFontDef {
  id: string;
  label: string;
  category?: string;
  style: CSSProperties;
  isCreatorOnly?: boolean;
}

export interface NoteColorThemeDef {
  id: string;
  label: string;
  bg: string;
  text: string;
  border: string;
  isCreatorOnly?: boolean;
}

// 20 Standart Not Yazı Stili
export const NOTE_FONT_STYLES: NoteFontDef[] = [
  { id: 'classic', label: 'Klasik', style: { fontFamily: 'system-ui, -apple-system, sans-serif', fontWeight: 600 } },
  { id: 'bold', label: 'Kalın', style: { fontFamily: 'system-ui, sans-serif', fontWeight: 800, letterSpacing: '-0.02em' } },
  { id: 'italic', label: 'İtalik', style: { fontFamily: 'Georgia, serif', fontStyle: 'italic', fontWeight: 600 } },
  { id: 'serif', label: 'Zarif Serif', style: { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: 700 } },
  { id: 'mono', label: 'Daktilo', style: { fontFamily: '"Courier New", monospace', fontWeight: 700 } },
  { id: 'wide', label: 'Geniş', style: { fontFamily: 'system-ui, sans-serif', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' } },
  { id: 'soft', label: 'Yumuşak', style: { fontFamily: '"Trebuchet MS", sans-serif', fontWeight: 600 } },
  { id: 'comic', label: 'Eğlenceli', style: { fontFamily: '"Comic Sans MS", "Chalkboard SE", cursive', fontWeight: 700 } },
  { id: 'script', label: 'El Yazısı', style: { fontFamily: '"Brush Script MT", "Segoe Script", cursive', fontWeight: 500, fontSize: '1.15em' } },
  { id: 'condensed', label: 'Sıkı', style: { fontFamily: '"Arial Narrow", system-ui, sans-serif', fontWeight: 800, letterSpacing: '-0.04em' } },
  { id: 'neon', label: 'Parlak', style: { fontFamily: 'system-ui, sans-serif', fontWeight: 800, textShadow: '0 0 8px rgba(78, 128, 150, 0.55)' } },
  { id: 'shadow', label: 'Gölgeli', style: { fontFamily: 'Georgia, serif', fontWeight: 800, textShadow: '1px 2px 3px rgba(31, 46, 56, 0.3)' } },
  { id: 'caps', label: 'Küçük Büyük', style: { fontFamily: 'Georgia, serif', fontVariant: 'small-caps', fontWeight: 700, letterSpacing: '0.05em' } },
  { id: 'thin', label: 'İnce', style: { fontFamily: 'system-ui, sans-serif', fontWeight: 300, letterSpacing: '0.04em' } },
  { id: 'editorial', label: 'Dergi', style: { fontFamily: '"Palatino Linotype", "Book Antiqua", serif', fontStyle: 'italic', fontWeight: 700 } },
  { id: 'retro', label: 'Retro', style: { fontFamily: '"Lucida Console", monospace', fontWeight: 700, letterSpacing: '0.06em' } },
  { id: 'underline', label: 'Altı Çizili', style: { fontFamily: 'system-ui, sans-serif', fontWeight: 700, textDecoration: 'underline' } },
  { id: 'poster', label: 'Afiş', style: { fontFamily: 'Impact, "Arial Black", sans-serif', fontWeight: 700, letterSpacing: '0.03em' } },
  { id: 'quiet', label: 'Minimal', style: { fontFamily: 'Verdana, sans-serif', fontWeight: 500, letterSpacing: '0.03em' } },
  { id: 'ice', label: 'Mecnun Buz', style: { fontFamily: '"Segoe UI", system-ui, sans-serif', fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.02em' } },
];

// +104 İçerik Üreticisi Özel Yazı Stili (Notlarda toplam 124 yazı stili)
export const CREATOR_NOTE_FONT_STYLES: NoteFontDef[] = CREATOR_EXTRA_FONTS.map((f) => ({
  id: f.id,
  label: f.label,
  category: f.category,
  isCreatorOnly: true,
  style: {
    fontFamily: f.fontFamily,
    fontWeight: f.fontWeight,
    fontStyle: f.fontStyle || 'normal',
    letterSpacing: f.letterSpacing,
    textTransform: f.textTransform,
    textShadow: f.defaultTextShadow,
    WebkitTextStroke: f.defaultTextStroke,
  },
}));

export const ALL_NOTE_FONT_STYLES: NoteFontDef[] = [
  ...NOTE_FONT_STYLES,
  ...CREATOR_NOTE_FONT_STYLES,
];

export function getNoteFontsForUser(isCreator: boolean): NoteFontDef[] {
  return isCreator ? ALL_NOTE_FONT_STYLES : NOTE_FONT_STYLES;
}

// Varsayılan Not Ana Rengi: Koyu Gri
export const DEFAULT_NOTE_COLOR_THEME: NoteColorThemeDef = {
  id: 'default',
  label: 'Koyu Gri',
  bg: '#2C343C',
  text: '#F4F8FA',
  border: '#3F4A54',
};

// 50 Farklı Not Balonu Rengi
export const NOTE_COLOR_THEMES: NoteColorThemeDef[] = [
  // 1-6: Pembe & Kırmızı tonları
  { id: 'pink_soft', label: 'Açık Pembe', bg: '#FF8AC6', text: '#261420', border: '#F274B6' },
  { id: 'pink_vivid', label: 'Fuşya', bg: '#FF0F7B', text: '#FFFFFF', border: '#D90B67' },
  { id: 'berry_deep', label: 'Vişne', bg: '#A5004E', text: '#FFFFFF', border: '#87003F' },
  { id: 'coral_soft', label: 'Mercan', bg: '#FF7D8A', text: '#2B1418', border: '#F06A78' },
  { id: 'red_vivid', label: 'Canlı Kırmızı', bg: '#FF2A3B', text: '#FFFFFF', border: '#DC1E2E' },
  { id: 'crimson_deep', label: 'Bordo', bg: '#B80012', text: '#FFFFFF', border: '#94000E' },

  // 7-12: Mor & Eflatun tonları
  { id: 'lavender_soft', label: 'Lavanta', bg: '#C69EFF', text: '#25173B', border: '#B284FA' },
  { id: 'violet_vivid', label: 'Canlı Mor', bg: '#7E3DFF', text: '#FFFFFF', border: '#692CE6' },
  { id: 'indigo_deep', label: 'Koyu Mor', bg: '#480CA8', text: '#FFFFFF', border: '#3A0988' },
  { id: 'orchid_soft', label: 'Orkide', bg: '#FF94FF', text: '#321436', border: '#EE7BEE' },
  { id: 'magenta_vivid', label: 'Magenta', bg: '#D900D9', text: '#FFFFFF', border: '#B800B8' },
  { id: 'plum_deep', label: 'Mürdüm', bg: '#8C007A', text: '#FFFFFF', border: '#6E0060' },

  // 13-18: Turuncu & Sarı tonları
  { id: 'peach_soft', label: 'Şeftali', bg: '#FFB86C', text: '#331D08', border: '#F0A455' },
  { id: 'orange_vivid', label: 'Turuncu', bg: '#FF7A00', text: '#FFFFFF', border: '#E06B00' },
  { id: 'rust_deep', label: 'Kiremit', bg: '#B54700', text: '#FFFFFF', border: '#943A00' },
  { id: 'lemon_soft', label: 'Limon', bg: '#FFF066', text: '#332C06', border: '#EEDB45' },
  { id: 'gold_vivid', label: 'Altın Sarı', bg: '#FFD000', text: '#2E2500', border: '#E3B900' },
  { id: 'ochre_deep', label: 'Hardal', bg: '#B37A00', text: '#FFFFFF', border: '#916300' },

  // 19-24: Yeşil & Gök Mavi tonları
  { id: 'mint_soft', label: 'Nane', bg: '#7CF2A5', text: '#0F2E1A', border: '#61E08E' },
  { id: 'green_vivid', label: 'Zümrüt', bg: '#12C956', text: '#FFFFFF', border: '#0EA847' },
  { id: 'forest_deep', label: 'Orman', bg: '#0E7C3A', text: '#FFFFFF', border: '#0A612D' },
  { id: 'sky_soft', label: 'Açık Gök', bg: '#7DC4FF', text: '#0E2438', border: '#60B2F5' },
  { id: 'azure_vivid', label: 'Parlak Mavi', bg: '#0095FF', text: '#FFFFFF', border: '#007CD6' },
  { id: 'cobalt_deep', label: 'Kobalt', bg: '#0056B3', text: '#FFFFFF', border: '#00448F' },

  // 25-30: Lacivert & Gümüş / Gri tonları
  { id: 'periwinkle_soft', label: 'Sümbül', bg: '#7898FF', text: '#111C3B', border: '#5D80F2' },
  { id: 'royal_vivid', label: 'Kraliyet Mavi', bg: '#3E5BFF', text: '#FFFFFF', border: '#2D48E0' },
  { id: 'navy_deep', label: 'Lacivert', bg: '#273E8F', text: '#FFFFFF', border: '#1E3173' },
  { id: 'silver_light', label: 'İnci Gümüş', bg: '#BCC3CB', text: '#1F2E38', border: '#A7B0BA' },
  { id: 'slate_mid', label: 'Füme Gri', bg: '#7D8D99', text: '#FFFFFF', border: '#687783' },
  DEFAULT_NOTE_COLOR_THEME,

  // 31-36: Mecnun İmza Tonları
  { id: 'ice_white', label: 'Buz Beyaz', bg: '#FFFFFF', text: '#26343E', border: '#D9DDE2' },
  { id: 'glacier', label: 'Buzul Mavi', bg: '#D9F1F7', text: '#1F2E38', border: '#B8D6E0' },
  { id: 'misty', label: 'Sisli Mavi', bg: '#C7E3EA', text: '#1F2E38', border: '#9EC5D1' },
  { id: 'pale_sky', label: 'Soluk Gök', bg: '#B8D6E0', text: '#1F2E38', border: '#94BAC7' },
  { id: 'steel', label: 'Çelik Mavi', bg: '#5F6D78', text: '#F4F8FA', border: '#4A5761' },
  { id: 'midnight', label: 'Gece Yarısı', bg: '#1F2E38', text: '#F4F8FA', border: '#344754' },

  // 37-42: Turkuaz & Okyanus tonları
  { id: 'aqua_soft', label: 'Su Yeşili', bg: '#8CEAE6', text: '#0D2F2E', border: '#6EDAD5' },
  { id: 'teal_vivid', label: 'Turkuaz', bg: '#00B8B8', text: '#FFFFFF', border: '#009999' },
  { id: 'ocean_deep', label: 'Derin Okyanus', bg: '#006B76', text: '#FFFFFF', border: '#00545D' },
  { id: 'lime_soft', label: 'Fıstık', bg: '#C6F26B', text: '#223308', border: '#B2E053' },
  { id: 'olive_mid', label: 'Zeytin', bg: '#6C8E23', text: '#FFFFFF', border: '#57731B' },
  { id: 'pine_deep', label: 'Çam Yeşili', bg: '#2C4C3B', text: '#F4F8FA', border: '#20382B' },

  // 43-48: Toprak, Kahve & Pastel tonları
  { id: 'cream_soft', label: 'Krem', bg: '#FAF0DC', text: '#3B2D18', border: '#E6D6B8' },
  { id: 'sand_mid', label: 'Kum Beji', bg: '#D8B48A', text: '#2E1F0F', border: '#C29B6F' },
  { id: 'caramel_mid', label: 'Karamel', bg: '#A66332', text: '#FFFFFF', border: '#8A5026' },
  { id: 'espresso_deep', label: 'Kahve', bg: '#4E2E1E', text: '#F4F8FA', border: '#3B2114' },
  { id: 'blush_pastel', label: 'Pudra', bg: '#FDE2E4', text: '#4A1F26', border: '#F5C4C8' },
  { id: 'lilac_pastel', label: 'Pastel Lila', bg: '#E9D8FD', text: '#321F4A', border: '#D3B8F7' },

  // 49-50: Özel Çift Tonlu Geçişler
  { id: 'sunset_grad', label: 'Gün Batımı', bg: 'linear-gradient(135deg, #FF7D8A 0%, #FFB86C 100%)', text: '#2E1418', border: '#F07C7B' },
  { id: 'aurora_grad', label: 'Kuzey Işığı', bg: 'linear-gradient(135deg, #7DC4FF 0%, #C69EFF 100%)', text: '#1A1C38', border: '#9DB0F5' },
];

// +36 İçerik Üreticisi Özel Balon Renk Teması (Toplam 86 tema)
export const CREATOR_NOTE_COLOR_THEMES: NoteColorThemeDef[] = CREATOR_EXTRA_COLORS.map((c, idx) => ({
  id: `cr_note_col_${idx}`,
  label: c.label,
  bg: c.value,
  text: isLightHex(c.value) ? '#141B22' : '#F8FAFC',
  border: isLightHex(c.value) ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.24)',
  isCreatorOnly: true,
}));

export const ALL_NOTE_COLOR_THEMES: NoteColorThemeDef[] = [
  ...NOTE_COLOR_THEMES,
  ...CREATOR_NOTE_COLOR_THEMES,
];

export function getNoteColorThemesForUser(isCreator: boolean): NoteColorThemeDef[] {
  return isCreator ? ALL_NOTE_COLOR_THEMES : NOTE_COLOR_THEMES;
}

export function getNoteFontStyle(
  fontId?: string,
  textEffect?: string,
  textColor?: string
): CSSProperties {
  const base = (
    ALL_NOTE_FONT_STYLES.find((f) => f.id === fontId) || NOTE_FONT_STYLES[0]
  ).style;
  const out: CSSProperties = { ...base };
  if (textColor) {
    out.color = textColor;
  }
  if (textEffect && textEffect !== 'none') {
    const ef = buildEffectCss(textEffect, textColor);
    if (ef.textShadow) out.textShadow = ef.textShadow;
    if (ef.WebkitTextStroke) out.WebkitTextStroke = ef.WebkitTextStroke;
  }
  return out;
}

export function getNoteColorTheme(themeId?: string): NoteColorThemeDef {
  if (!themeId || themeId === 'default') return DEFAULT_NOTE_COLOR_THEME;
  return ALL_NOTE_COLOR_THEMES.find((t) => t.id === themeId) || DEFAULT_NOTE_COLOR_THEME;
}

export function getNoteRichMeta(musicTrack?: { richMeta?: NoteRichMeta } | null): NoteRichMeta | null {
  return musicTrack?.richMeta || null;
}

export function hasRealMusicTrack(musicTrack?: { id?: string; title?: string; artist?: string } | null): boolean {
  return Boolean(musicTrack && musicTrack.id && musicTrack.id !== '__rich_only__' && musicTrack.title);
}
