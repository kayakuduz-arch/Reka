import type { CSSProperties } from 'react';
import {
  ALL_STORY_EFFECTS_WITH_CREATOR,
  ALL_STORY_FONTS_WITH_CREATOR,
  isLightHex,
} from './mediaFilters';

export interface CreatorInlineTextStyle {
  fontId?: string;
  color?: string;
  effectId?: string;
}

const STYLE_PREFIX_RE = /^\[\[rkst:([a-zA-Z0-9_|#=-]{1,120})\]\]/;
const VALID_HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
const VALID_FONT_IDS = new Set(ALL_STORY_FONTS_WITH_CREATOR.map((f) => f.id));
const VALID_EFFECT_IDS = new Set(ALL_STORY_EFFECTS_WITH_CREATOR.map((e) => e.id));

export function hasActiveCreatorTextStyle(
  style?: CreatorInlineTextStyle | null
): boolean {
  if (!style) return false;
  const hasFont = Boolean(style.fontId && style.fontId !== 'classic');
  const hasColor = Boolean(style.color && VALID_HEX_RE.test(style.color));
  const hasEffect = Boolean(style.effectId && style.effectId !== 'none');
  return hasFont || hasColor || hasEffect;
}

export function stripCreatorTextStyle(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(STYLE_PREFIX_RE, '');
}

export function encodeCreatorTextStyle(
  plainText: string,
  style?: CreatorInlineTextStyle | null
): string {
  const clean = stripCreatorTextStyle(plainText);
  if (!clean.trim() || !hasActiveCreatorTextStyle(style)) return clean;

  const parts: string[] = [];
  if (style?.fontId && style.fontId !== 'classic' && VALID_FONT_IDS.has(style.fontId)) {
    parts.push(`f=${style.fontId}`);
  }
  if (style?.color && VALID_HEX_RE.test(style.color)) {
    parts.push(`c=${style.color}`);
  }
  if (style?.effectId && style.effectId !== 'none' && VALID_EFFECT_IDS.has(style.effectId)) {
    parts.push(`e=${style.effectId}`);
  }
  if (parts.length === 0) return clean;
  return `[[rkst:${parts.join('|')}]]${clean}`;
}

export function buildEffectCss(
  effectId?: string,
  baseColor?: string
): { textShadow?: string; WebkitTextStroke?: string } {
  if (!effectId || effectId === 'none') return {};
  const glowColor = baseColor && VALID_HEX_RE.test(baseColor) ? baseColor : '#8B5CF6';

  switch (effectId) {
    case 'outline':
      return {
        WebkitTextStroke: isLightHex(glowColor) ? '0.85px #181E24' : '0.85px #F4F8FA',
        textShadow: '0 1px 4px rgba(0, 0, 0, 0.45)',
      };
    case 'neon':
      return {
        textShadow: `0 0 6px ${glowColor}, 0 0 14px ${glowColor}`,
      };
    case 'shadow':
      return {
        textShadow: '0 3px 10px rgba(0, 0, 0, 0.72), 1px 2px 0 rgba(0, 0, 0, 0.45)',
      };
    case 'three_d':
      return {
        textShadow:
          '1px 1px 0 rgba(24,30,36,0.78), 2px 2px 0 rgba(24,30,36,0.62), 3px 3px 0 rgba(24,30,36,0.45)',
      };
    case 'shimmer':
      return {
        textShadow: `0 0 8px rgba(255,255,255,0.85), 0 0 18px ${glowColor}`,
      };
    case 'retro':
      return {
        textShadow: '1.5px 1.5px 0 #FF5E6C, -1.5px -1.5px 0 #4EA8DE',
      };
    case 'cr_gold_glow':
      return {
        textShadow: '0 0 8px #fde047, 0 0 18px #f59e0b, 0 1px 4px rgba(0,0,0,0.55)',
      };
    case 'cr_cyber_split':
      return {
        textShadow: '2px 0 0 #06b6d4, -2px 0 0 #ec4899, 0 0 10px rgba(139,92,246,0.65)',
      };
    case 'cr_purple_aura':
      return {
        textShadow: '0 0 8px #c084fc, 0 0 18px #7c3aed, 0 0 28px #4c1d95',
      };
    case 'cr_ember':
      return {
        textShadow: '0 0 7px #fb923c, 0 0 16px #dc2626, 0 2px 5px rgba(0,0,0,0.65)',
      };
    case 'cr_frost':
      return {
        textShadow: '0 0 7px #e0f2fe, 0 0 16px #38bdf8, 0 1px 4px rgba(12,74,110,0.55)',
      };
    case 'cr_emerald_glow':
      return {
        textShadow: '0 0 7px #6ee7b7, 0 0 16px #10b981, 0 1px 4px rgba(6,78,59,0.6)',
      };
    case 'cr_velvet_shadow':
      return {
        textShadow: '0 6px 18px rgba(0,0,0,0.88), 0 2px 4px rgba(0,0,0,0.7)',
      };
    case 'cr_chrome':
      return {
        WebkitTextStroke: '0.65px rgba(255,255,255,0.75)',
        textShadow: '0 1.5px 0 #64748b, 0 3px 8px rgba(15,23,42,0.65)',
      };
    default:
      return {};
  }
}

export function buildInlineCreatorTextCss(
  style?: CreatorInlineTextStyle | null
): CSSProperties | undefined {
  if (!hasActiveCreatorTextStyle(style)) return undefined;
  const css: CSSProperties = {};

  if (style?.fontId && style.fontId !== 'classic') {
    const fontDef = ALL_STORY_FONTS_WITH_CREATOR.find((f) => f.id === style.fontId);
    if (fontDef) {
      css.fontFamily = fontDef.fontFamily;
      css.fontWeight = fontDef.fontWeight;
      if (fontDef.fontStyle) css.fontStyle = fontDef.fontStyle;
      if (fontDef.letterSpacing) css.letterSpacing = fontDef.letterSpacing;
      if (fontDef.textTransform) css.textTransform = fontDef.textTransform;
      if (fontDef.defaultTextShadow) css.textShadow = fontDef.defaultTextShadow;
      if (fontDef.defaultTextStroke) css.WebkitTextStroke = fontDef.defaultTextStroke;
    }
  }

  if (style?.color && VALID_HEX_RE.test(style.color)) {
    css.color = style.color;
  }

  if (style?.effectId && style.effectId !== 'none') {
    const ef = buildEffectCss(style.effectId, style.color);
    if (ef.textShadow) css.textShadow = ef.textShadow;
    if (ef.WebkitTextStroke) css.WebkitTextStroke = ef.WebkitTextStroke;
  }

  return css;
}

export function parseCreatorTextStyle(raw?: string | null): {
  text: string;
  style: CreatorInlineTextStyle | null;
  cssStyle: CSSProperties | undefined;
} {
  if (!raw) return { text: '', style: null, cssStyle: undefined };
  const match = raw.match(STYLE_PREFIX_RE);
  if (!match) return { text: raw, style: null, cssStyle: undefined };

  const tokenStr = match[1];
  const text = raw.slice(match[0].length);
  const style: CreatorInlineTextStyle = {};

  for (const part of tokenStr.split('|')) {
    const [k, v] = part.split('=');
    if (!k || !v) continue;
    if (k === 'f' && VALID_FONT_IDS.has(v)) {
      style.fontId = v;
    } else if (k === 'c' && VALID_HEX_RE.test(v)) {
      style.color = v;
    } else if (k === 'e' && VALID_EFFECT_IDS.has(v)) {
      style.effectId = v;
    }
  }

  const cssStyle = buildInlineCreatorTextCss(style);
  return {
    text,
    style: hasActiveCreatorTextStyle(style) ? style : null,
    cssStyle,
  };
}
