import type { CSSProperties } from 'react';
import type { ChatFontFamily } from '../types/messaging';

export interface ChatFontStyleDef {
  id: ChatFontFamily;
  label: string;
  sample: string;
  fontFamily: string;
  fontWeight: number;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: string;
  textTransform?: 'none' | 'uppercase' | 'lowercase';
  fontVariant?: 'normal' | 'small-caps';
  lineHeight?: number;
}

/**
 * 30 farklı mesaj yazım türü (Hikâye yazı stilleri kalitesinde, Türkçe karakter destekli).
 * İlk 3 kimlik ('default', 'rounded', 'serif') geriye dönük uyumluluk için korunur.
 */
export const CHAT_FONT_STYLES: ChatFontStyleDef[] = [
  {
    id: 'default',
    label: 'Mecnun',
    sample: 'Merhaba!',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    fontWeight: 500,
    letterSpacing: '0em',
  },
  {
    id: 'rounded',
    label: 'Yuvarlak',
    sample: 'Merhaba!',
    fontFamily: "'Fredoka', ui-rounded, 'SF Pro Rounded', sans-serif",
    fontWeight: 500,
    letterSpacing: '0.01em',
  },
  {
    id: 'serif',
    label: 'Klasik',
    sample: 'Merhaba!',
    fontFamily: "'RekaLora', 'Lora', Georgia, 'Times New Roman', serif",
    fontWeight: 500,
    letterSpacing: '0.005em',
  },
  {
    id: 'modern',
    label: 'Modern',
    sample: 'Merhaba!',
    fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
    fontWeight: 600,
    letterSpacing: '-0.015em',
  },
  {
    id: 'signature',
    label: 'İmza',
    sample: 'Merhaba!',
    fontFamily: "'Dancing Script', cursive",
    fontWeight: 700,
    letterSpacing: '0.01em',
    lineHeight: 1.32,
  },
  {
    id: 'editor',
    label: 'Editör',
    sample: 'Merhaba!',
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 600,
    letterSpacing: '0.005em',
  },
  {
    id: 'editor_italic',
    label: 'Dergi İtalik',
    sample: 'Merhaba!',
    fontFamily: "'Playfair Display', Georgia, serif",
    fontWeight: 600,
    fontStyle: 'italic',
    letterSpacing: '0.01em',
  },
  {
    id: 'poster',
    label: 'Afiş',
    sample: 'MERHABA!',
    fontFamily: "'Oswald', Impact, sans-serif",
    fontWeight: 600,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  },
  {
    id: 'bubble',
    label: 'Baloncuk',
    sample: 'Merhaba!',
    fontFamily: "'Fredoka', 'Quicksand', sans-serif",
    fontWeight: 700,
    letterSpacing: '0.015em',
  },
  {
    id: 'deco',
    label: 'Art Deco',
    sample: 'Merhaba!',
    fontFamily: "'Poiret One', 'Plus Jakarta Sans', sans-serif",
    fontWeight: 700,
    letterSpacing: '0.06em',
  },
  {
    id: 'squeeze',
    label: 'Sıkı Başlık',
    sample: 'MERHABA!',
    fontFamily: "'Anton', 'Oswald', Impact, sans-serif",
    fontWeight: 400,
    letterSpacing: '0.03em',
    textTransform: 'uppercase',
  },
  {
    id: 'typewriter',
    label: 'Daktilo',
    sample: 'Merhaba!',
    fontFamily: "'Courier Prime', 'Courier New', monospace",
    fontWeight: 600,
    letterSpacing: '0.01em',
  },
  {
    id: 'strong',
    label: 'Güçlü İtalik',
    sample: 'Merhaba!',
    fontFamily: "'Montserrat', sans-serif",
    fontWeight: 800,
    fontStyle: 'italic',
    letterSpacing: '-0.01em',
  },
  {
    id: 'elegant',
    label: 'Zarif',
    sample: 'Merhaba!',
    fontFamily: "'Cormorant Garamond', Georgia, serif",
    fontWeight: 600,
    fontStyle: 'italic',
    letterSpacing: '0.02em',
  },
  {
    id: 'handwriting',
    label: 'Not Defteri',
    sample: 'Merhaba!',
    fontFamily: "'Caveat', 'Dancing Script', cursive",
    fontWeight: 700,
    letterSpacing: '0.02em',
    lineHeight: 1.28,
  },
  {
    id: 'calligraphy',
    label: 'Kaligrafi',
    sample: 'Merhaba!',
    fontFamily: "'Pacifico', 'Dancing Script', cursive",
    fontWeight: 400,
    letterSpacing: '0.01em',
  },
  {
    id: 'kalam',
    label: 'El Yazısı',
    sample: 'Merhaba!',
    fontFamily: "'Kalam', 'Caveat', cursive",
    fontWeight: 600,
    letterSpacing: '0.01em',
  },
  {
    id: 'cinema',
    label: 'Sinema',
    sample: 'MERHABA!',
    fontFamily: "'Bebas Neue', 'Oswald', sans-serif",
    fontWeight: 400,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  },
  {
    id: 'roman',
    label: 'Antik Roma',
    sample: 'Merhaba!',
    fontFamily: "'Cinzel', 'Playfair Display', serif",
    fontWeight: 600,
    letterSpacing: '0.06em',
  },
  {
    id: 'code',
    label: 'Terminal',
    sample: 'Merhaba!',
    fontFamily: "'JetBrains Mono', 'Courier Prime', monospace",
    fontWeight: 500,
    letterSpacing: '-0.01em',
  },
  {
    id: 'space_grotesk',
    label: 'Fütüristik',
    sample: 'Merhaba!',
    fontFamily: "'Space Grotesk', 'Plus Jakarta Sans', sans-serif",
    fontWeight: 600,
    letterSpacing: '-0.01em',
  },
  {
    id: 'space_mono',
    label: 'Retro Kod',
    sample: 'Merhaba!',
    fontFamily: "'Space Mono', 'Courier Prime', monospace",
    fontWeight: 700,
    letterSpacing: '0.02em',
  },
  {
    id: 'soft_pastel',
    label: 'Yumuşak',
    sample: 'Merhaba!',
    fontFamily: "'Quicksand', 'Fredoka', sans-serif",
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  {
    id: 'geometric',
    label: 'Geometrik',
    sample: 'Merhaba!',
    fontFamily: "'Comfortaa', 'Quicksand', sans-serif",
    fontWeight: 600,
    letterSpacing: '0.01em',
  },
  {
    id: 'arcade',
    label: 'Retro Pop',
    sample: 'Merhaba!',
    fontFamily: "'Righteous', 'Fredoka', sans-serif",
    fontWeight: 400,
    letterSpacing: '0.03em',
  },
  {
    id: 'book',
    label: 'Roman',
    sample: 'Merhaba!',
    fontFamily: "'Merriweather', 'RekaLora', Georgia, serif",
    fontWeight: 400,
    letterSpacing: '0.005em',
  },
  {
    id: 'minimal_wide',
    label: 'Geniş Minimal',
    sample: 'MERHABA!',
    fontFamily: "'Outfit', 'Inter', sans-serif",
    fontWeight: 600,
    letterSpacing: '0.11em',
    textTransform: 'uppercase',
  },
  {
    id: 'avant_garde',
    label: 'Avant-Garde',
    sample: 'Merhaba!',
    fontFamily: "'Syne', 'Plus Jakarta Sans', sans-serif",
    fontWeight: 700,
    letterSpacing: '0.01em',
  },
  {
    id: 'soft_bold',
    label: 'Tok Vurgu',
    sample: 'Merhaba!',
    fontFamily: "'Rubik', 'Inter', sans-serif",
    fontWeight: 700,
    letterSpacing: '-0.01em',
  },
  {
    id: 'poetic',
    label: 'Şairane',
    sample: 'Merhaba!',
    fontFamily: "'Cormorant Garamond', 'RekaLora', Georgia, serif",
    fontWeight: 700,
    fontVariant: 'small-caps',
    letterSpacing: '0.05em',
  },
];

const FONT_STYLE_MAP = new Map<string, ChatFontStyleDef>(
  CHAT_FONT_STYLES.map((f) => [f.id, f])
);

const LOCAL_FONT_KEY_PREFIX = 'reka_chat_font_style_v1_';

export function isValidChatFontFamily(val: unknown): val is ChatFontFamily {
  return typeof val === 'string' && FONT_STYLE_MAP.has(val);
}

export function getChatFontStyleDef(fontId?: string | null): ChatFontStyleDef {
  if (fontId && FONT_STYLE_MAP.has(fontId)) {
    return FONT_STYLE_MAP.get(fontId)!;
  }
  return CHAT_FONT_STYLES[0];
}

export function readLocalChatFontFamily(userId?: string | null): ChatFontFamily | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_FONT_KEY_PREFIX}${userId}`);
    if (isValidChatFontFamily(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function writeLocalChatFontFamily(userId: string, fontId: ChatFontFamily): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${LOCAL_FONT_KEY_PREFIX}${userId}`, fontId);
  } catch {
    // ignore storage errors
  }
}

export function getChatFontPreviewStyle(font: ChatFontStyleDef): CSSProperties {
  return {
    fontFamily: font.fontFamily,
    fontWeight: font.fontWeight,
    fontStyle: font.fontStyle || 'normal',
    letterSpacing: font.letterSpacing || 'normal',
    textTransform: font.textTransform || 'none',
    fontVariant: font.fontVariant || 'normal',
    lineHeight: font.lineHeight || 1.35,
  };
}

export function getChatFontCssVars(fontId?: string | null): CSSProperties {
  const def = getChatFontStyleDef(fontId);
  return {
    '--reka-user-font-family': def.fontFamily,
    '--reka-user-font-weight': String(def.fontWeight),
    '--reka-user-font-style': def.fontStyle || 'normal',
    '--reka-user-letter-spacing': def.letterSpacing || 'normal',
    '--reka-user-text-transform': def.textTransform || 'none',
    '--reka-user-font-variant': def.fontVariant || 'normal',
  } as CSSProperties;
}
