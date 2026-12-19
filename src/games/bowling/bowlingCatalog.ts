import type {
  BowlingBallId,
  BowlingFrameStyleId,
  BowlingGameMode,
  BowlingHallThemeId,
  BowlingOutfitId,
  BowlingPracticeDrillId,
  BowlingStrikeEffectId,
  BowlingTrailEffectId,
  BowlingWinAnimId,
} from './types';

export interface BowlingHallThemeSpec {
  id: BowlingHallThemeId;
  name: string;
  subtitle: string;
  emoji: string;
  badgeColor: string;
  /** Architectural palette */
  bgHex: string;
  fogHex: string;
  fogDensity: number;
  woodLight: string;
  woodMid: string;
  woodDark: string;
  laneRoughness: number;
  laneClearcoat: number;
  gutterHex: string;
  ceilingBaseHex: string;
  ceilingLightPrimary: string;
  ceilingLightSecondary: string;
  wallBaseHex: string;
  wallAccentHex: string;
  neonSignHex: string;
  pinSpotlightHex: string;
  ambientHex: string;
  ambientIntensity: number;
  sofaHex: string;
  pillowHex: string;
  carpetHex: string;
  pinHoodHex: string;
  isDarkUv?: boolean;
}

export interface BowlingBallSpec {
  id: BowlingBallId;
  name: string;
  description: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  pattern: 'solid' | 'marble' | 'pearl' | 'flame' | 'rainbow' | 'neon' | 'galaxy' | 'gold';
  metalness: number;
  roughness: number;
  clearcoat: number;
  emissiveHex?: string;
  emissiveIntensity?: number;
  priceCoins: number;
  isPremium?: boolean;
}

export interface BowlingCosmeticOption<T extends string = string> {
  id: T;
  name: string;
  emoji: string;
  previewHex: string;
  priceCoins: number;
  isPremium?: boolean;
}

export const BOWLING_HALL_THEMES: readonly BowlingHallThemeSpec[] = [
  {
    id: 'modern',
    name: 'Modern Lounge',
    subtitle: 'Altın tavan LED şeritleri, cilalı akçaağaç pist ve şık lounge',
    emoji: '✨',
    badgeColor: '#f59e0b',
    bgHex: '#120e0b',
    fogHex: '#18120d',
    fogDensity: 0.014,
    woodLight: '#e3b574',
    woodMid: '#c99352',
    woodDark: '#9e6830',
    laneRoughness: 0.14,
    laneClearcoat: 0.96,
    gutterHex: '#151821',
    ceilingBaseHex: '#121010',
    ceilingLightPrimary: '#ffcf70',
    ceilingLightSecondary: '#ff9d2e',
    wallBaseHex: '#261d17',
    wallAccentHex: '#ffbe55',
    neonSignHex: '#ffcf70',
    pinSpotlightHex: '#e0f2fe',
    ambientHex: '#ffe4c4',
    ambientIntensity: 0.85,
    sofaHex: '#3b322c',
    pillowHex: '#d96b27',
    carpetHex: '#1f1916',
    pinHoodHex: '#1c1816',
  },
  {
    id: 'neon',
    name: 'Neon Cosmic',
    subtitle: 'Mor, mavi ve pembe UV ışıklarıyla parlayan gece salonu',
    emoji: '🌌',
    badgeColor: '#a855f7',
    bgHex: '#070414',
    fogHex: '#0b0620',
    fogDensity: 0.017,
    woodLight: '#4c3e75',
    woodMid: '#2e2452',
    woodDark: '#1c1538',
    laneRoughness: 0.11,
    laneClearcoat: 1.0,
    gutterHex: '#090716',
    ceilingBaseHex: '#060312',
    ceilingLightPrimary: '#ec4899',
    ceilingLightSecondary: '#22d3ee',
    wallBaseHex: '#120b29',
    wallAccentHex: '#a855f7',
    neonSignHex: '#22d3ee',
    pinSpotlightHex: '#f0abfc',
    ambientHex: '#c084fc',
    ambientIntensity: 0.72,
    sofaHex: '#1e1038',
    pillowHex: '#ec4899',
    carpetHex: '#0d071f',
    pinHoodHex: '#120926',
    isDarkUv: true,
  },
  {
    id: 'luxury',
    name: 'Luxury VIP',
    subtitle: '24 ayar altın şeritler, koyu ceviz zemin ve mermer duvarlar',
    emoji: '👑',
    badgeColor: '#eab308',
    bgHex: '#0d0b08',
    fogHex: '#14110c',
    fogDensity: 0.013,
    woodLight: '#b8864c',
    woodMid: '#8a5d2c',
    woodDark: '#5c3b19',
    laneRoughness: 0.1,
    laneClearcoat: 1.0,
    gutterHex: '#11100e',
    ceilingBaseHex: '#0e0c0a',
    ceilingLightPrimary: '#fde047',
    ceilingLightSecondary: '#f59e0b',
    wallBaseHex: '#1f1c18',
    wallAccentHex: '#facc15',
    neonSignHex: '#fde047',
    pinSpotlightHex: '#fef3c7',
    ambientHex: '#fde68a',
    ambientIntensity: 0.88,
    sofaHex: '#1c1917',
    pillowHex: '#ca8a04',
    carpetHex: '#171412',
    pinHoodHex: '#181512',
  },
  {
    id: 'retro',
    name: 'Retro 80s Arcade',
    subtitle: 'Turkuaz & gün batımı turuncusu klasik arcade atmosferi',
    emoji: '🕹️',
    badgeColor: '#fb7185',
    bgHex: '#130b1c',
    fogHex: '#1b0f26',
    fogDensity: 0.015,
    woodLight: '#e6b87d',
    woodMid: '#d49b57',
    woodDark: '#a87132',
    laneRoughness: 0.15,
    laneClearcoat: 0.92,
    gutterHex: '#1b1429',
    ceilingBaseHex: '#160d21',
    ceilingLightPrimary: '#fb7185',
    ceilingLightSecondary: '#2dd4bf',
    wallBaseHex: '#251636',
    wallAccentHex: '#f97316',
    neonSignHex: '#2dd4bf',
    pinSpotlightHex: '#fef08a',
    ambientHex: '#fed7aa',
    ambientIntensity: 0.86,
    sofaHex: '#0f766e',
    pillowHex: '#fb7185',
    carpetHex: '#1e122b',
    pinHoodHex: '#241436',
  },
  {
    id: 'space',
    name: 'Space Galaxy',
    subtitle: 'Yıldızlı galaksi tavanı, nebula ışıkları ve kozmik pist',
    emoji: '🚀',
    badgeColor: '#38bdf8',
    bgHex: '#030712',
    fogHex: '#060d1f',
    fogDensity: 0.016,
    woodLight: '#334e73',
    woodMid: '#1e3354',
    woodDark: '#101f38',
    laneRoughness: 0.1,
    laneClearcoat: 1.0,
    gutterHex: '#050a17',
    ceilingBaseHex: '#020617',
    ceilingLightPrimary: '#38bdf8',
    ceilingLightSecondary: '#818cf8',
    wallBaseHex: '#0b1428',
    wallAccentHex: '#38bdf8',
    neonSignHex: '#7dd3fc',
    pinSpotlightHex: '#bae6fd',
    ambientHex: '#93c5fd',
    ambientIntensity: 0.78,
    sofaHex: '#0f172a',
    pillowHex: '#38bdf8',
    carpetHex: '#060b18',
    pinHoodHex: '#0b1326',
    isDarkUv: true,
  },
  {
    id: 'cyber',
    name: 'Cyber 2099',
    subtitle: 'Lazer cyan & asit yeşili hatlara sahip fütüristik arena',
    emoji: '⚡',
    badgeColor: '#06b6d4',
    bgHex: '#060a10',
    fogHex: '#08101a',
    fogDensity: 0.015,
    woodLight: '#283645',
    woodMid: '#1a2533',
    woodDark: '#0f1722',
    laneRoughness: 0.11,
    laneClearcoat: 1.0,
    gutterHex: '#05090e',
    ceilingBaseHex: '#05080d',
    ceilingLightPrimary: '#06b6d4',
    ceilingLightSecondary: '#a3e635',
    wallBaseHex: '#0f1724',
    wallAccentHex: '#06b6d4',
    neonSignHex: '#a3e635',
    pinSpotlightHex: '#67e8f9',
    ambientHex: '#a5f3fc',
    ambientIntensity: 0.8,
    sofaHex: '#111827',
    pillowHex: '#06b6d4',
    carpetHex: '#090e17',
    pinHoodHex: '#0c1420',
    isDarkUv: true,
  },
  {
    id: 'classic',
    name: 'Classic Ahşap',
    subtitle: 'Geleneksel meşe kirişler, sıcak sarkıt lambalar ve turnuva salonu',
    emoji: '🎳',
    badgeColor: '#d97706',
    bgHex: '#18120c',
    fogHex: '#1f1710',
    fogDensity: 0.012,
    woodLight: '#edd09e',
    woodMid: '#d7ae6e',
    woodDark: '#b28040',
    laneRoughness: 0.16,
    laneClearcoat: 0.9,
    gutterHex: '#1c1917',
    ceilingBaseHex: '#211811',
    ceilingLightPrimary: '#fff2cc',
    ceilingLightSecondary: '#f59e0b',
    wallBaseHex: '#33251a',
    wallAccentHex: '#dc2626',
    neonSignHex: '#ef4444',
    pinSpotlightHex: '#ffffff',
    ambientHex: '#ffedd5',
    ambientIntensity: 0.98,
    sofaHex: '#7f1d1d',
    pillowHex: '#f59e0b',
    carpetHex: '#261a14',
    pinHoodHex: '#291e16',
  },
];

export const BOWLING_HALL_THEME_MAP = new Map<BowlingHallThemeId, BowlingHallThemeSpec>(
  BOWLING_HALL_THEMES.map((t) => [t.id, t])
);

export function getHallThemeSpec(id: string | null | undefined): BowlingHallThemeSpec {
  if (id && BOWLING_HALL_THEME_MAP.has(id as BowlingHallThemeId)) {
    return BOWLING_HALL_THEME_MAP.get(id as BowlingHallThemeId)!;
  }
  return BOWLING_HALL_THEMES[0];
}

export const BOWLING_BALLS: readonly BowlingBallSpec[] = [
  {
    id: 'classic_black',
    name: 'Klasik Siyah',
    description: 'Pürüzsüz piyano siyahı profesyonel turnuva topu',
    primaryHex: '#0f131a',
    secondaryHex: '#27303f',
    accentHex: '#94a3b8',
    pattern: 'solid',
    metalness: 0.28,
    roughness: 0.08,
    clearcoat: 1.0,
    priceCoins: 0,
  },
  {
    id: 'crimson_red',
    name: 'Yakut Kırmızısı',
    description: 'Parlak sedefli kırmızı ve inci geçişli şampiyona topu',
    primaryHex: '#b91c1c',
    secondaryHex: '#ef4444',
    accentHex: '#fca5a5',
    pattern: 'pearl',
    metalness: 0.35,
    roughness: 0.07,
    clearcoat: 1.0,
    priceCoins: 0,
  },
  {
    id: 'cobalt_blue',
    name: 'Kobalt Mavi',
    description: 'Derin okyanus mavisi kristal cilalı bowling topu',
    primaryHex: '#1d4ed8',
    secondaryHex: '#38bdf8',
    accentHex: '#bae6fd',
    pattern: 'pearl',
    metalness: 0.38,
    roughness: 0.07,
    clearcoat: 1.0,
    priceCoins: 0,
  },
  {
    id: 'royal_purple',
    name: 'Kraliyet Moru',
    description: 'Ametist parlaklığında çift tonlu mor top',
    primaryHex: '#6d28d9',
    secondaryHex: '#c084fc',
    accentHex: '#f5d0fe',
    pattern: 'pearl',
    metalness: 0.4,
    roughness: 0.07,
    clearcoat: 1.0,
    priceCoins: 0,
  },
  {
    id: 'emerald_marble',
    name: 'Turkuaz Mermer',
    description: 'Siyah & zümrüt turkuaz akışkan mermer desenli imza top',
    primaryHex: '#090e14',
    secondaryHex: '#14b8a6',
    accentHex: '#67e8f9',
    pattern: 'marble',
    metalness: 0.45,
    roughness: 0.06,
    clearcoat: 1.0,
    priceCoins: 0,
  },
  {
    id: 'luxury_gold',
    name: '24 Ayar Altın',
    description: 'Ayna parlaklığında lüks altın kaplama VIP top',
    primaryHex: '#d97706',
    secondaryHex: '#facc15',
    accentHex: '#fef08a',
    pattern: 'gold',
    metalness: 0.92,
    roughness: 0.08,
    clearcoat: 1.0,
    priceCoins: 450,
  },
  {
    id: 'rainbow_prism',
    name: 'Gökkuşağı Prizma',
    description: 'Tüm renk spektrumunu yansıtan sedefli gökkuşağı top',
    primaryHex: '#ec4899',
    secondaryHex: '#38bdf8',
    accentHex: '#facc15',
    pattern: 'rainbow',
    metalness: 0.5,
    roughness: 0.06,
    clearcoat: 1.0,
    priceCoins: 600,
  },
  {
    id: 'neon_cyber',
    name: 'Neon Siber',
    description: 'Karanlıkta parlayan cyan & pembe enerji damarlı top',
    primaryHex: '#0b0e1a',
    secondaryHex: '#22d3ee',
    accentHex: '#f43f5e',
    pattern: 'neon',
    metalness: 0.42,
    roughness: 0.08,
    clearcoat: 1.0,
    emissiveHex: '#22d3ee',
    emissiveIntensity: 0.55,
    priceCoins: 750,
    isPremium: true,
  },
  {
    id: 'inferno_flame',
    name: 'Alev Fırtınası',
    description: 'Köz ve alev şeritleriyle parlayan ateşli mermer top',
    primaryHex: '#1a0705',
    secondaryHex: '#f97316',
    accentHex: '#fde047',
    pattern: 'flame',
    metalness: 0.35,
    roughness: 0.07,
    clearcoat: 1.0,
    emissiveHex: '#ea580c',
    emissiveIntensity: 0.45,
    priceCoins: 900,
    isPremium: true,
  },
  {
    id: 'galaxy_nebula',
    name: 'Galaksi Nebula',
    description: 'Yıldız tozu ve derin uzay nebulası animasyonlu premium top',
    primaryHex: '#070a1c',
    secondaryHex: '#0284c7',
    accentHex: '#a855f7',
    pattern: 'galaxy',
    metalness: 0.55,
    roughness: 0.05,
    clearcoat: 1.0,
    emissiveHex: '#38bdf8',
    emissiveIntensity: 0.42,
    priceCoins: 1200,
    isPremium: true,
  },
];

export const BOWLING_BALL_MAP = new Map<BowlingBallId, BowlingBallSpec>(
  BOWLING_BALLS.map((b) => [b.id, b])
);

export function getBowlingBallSpec(id: string | null | undefined): BowlingBallSpec {
  if (id && BOWLING_BALL_MAP.has(id as BowlingBallId)) {
    return BOWLING_BALL_MAP.get(id as BowlingBallId)!;
  }
  return BOWLING_BALLS[4]; // emerald_marble default
}

export const BOWLING_TRAIL_EFFECTS: readonly BowlingCosmeticOption<BowlingTrailEffectId>[] = [
  { id: 'none', name: 'Klasik (İzsiz)', emoji: '⚪', previewHex: '#94a3b8', priceCoins: 0 },
  { id: 'sparkle', name: 'Buz Parıltısı', emoji: '✨', previewHex: '#38bdf8', priceCoins: 0 },
  { id: 'neon_ribbon', name: 'Neon Şerit', emoji: '⚡', previewHex: '#ec4899', priceCoins: 350 },
  { id: 'flame', name: 'Alev İzi', emoji: '🔥', previewHex: '#f97316', priceCoins: 550, isPremium: true },
  { id: 'cosmic', name: 'Yıldız Tozu', emoji: '🌌', previewHex: '#a855f7', priceCoins: 800, isPremium: true },
];

export const BOWLING_STRIKE_EFFECTS: readonly BowlingCosmeticOption<BowlingStrikeEffectId>[] = [
  { id: 'confetti', name: 'Reka Konfeti', emoji: '🎉', previewHex: '#2563eb', priceCoins: 0 },
  { id: 'gold_burst', name: 'Altın Patlama', emoji: '👑', previewHex: '#eab308', priceCoins: 400 },
  { id: 'neon_shockwave', name: 'Neon Şok Dalgası', emoji: '💥', previewHex: '#22d3ee', priceCoins: 600, isPremium: true },
  { id: 'fireworks', name: 'Havai Fişek', emoji: '🎆', previewHex: '#f43f5e', priceCoins: 850, isPremium: true },
];

export const BOWLING_AVATAR_FRAMES: readonly BowlingCosmeticOption<BowlingFrameStyleId>[] = [
  { id: 'classic', name: 'Klasik Lacivert', emoji: '🔷', previewHex: '#1e3a8a', priceCoins: 0 },
  { id: 'blue_pro', name: 'Reka Pro Mavi', emoji: '💠', previewHex: '#2563eb', priceCoins: 0 },
  { id: 'gold_vip', name: 'Altın VIP', emoji: '🏆', previewHex: '#eab308', priceCoins: 500 },
  { id: 'neon_glow', name: 'Neon Halka', emoji: '🔮', previewHex: '#a855f7', priceCoins: 650, isPremium: true },
  { id: 'rainbow', name: 'Şampiyon Prizma', emoji: '🌈', previewHex: '#ec4899', priceCoins: 950, isPremium: true },
];

export const BOWLING_OUTFITS: readonly BowlingCosmeticOption<BowlingOutfitId>[] = [
  { id: 'pro_jersey', name: 'Pro Bowling Forması', emoji: '👕', previewHex: '#1d6df2', priceCoins: 0 },
  { id: 'retro_polo', name: 'Retro 80s Polo', emoji: '🧥', previewHex: '#fb7185', priceCoins: 300 },
  { id: 'cyber_jacket', name: 'Siber Ceket', emoji: '⚡', previewHex: '#06b6d4', priceCoins: 600, isPremium: true },
  { id: 'vip_tux', name: 'VIP Smokin', emoji: '🎩', previewHex: '#facc15', priceCoins: 900, isPremium: true },
];

export const BOWLING_WIN_ANIMS: readonly BowlingCosmeticOption<BowlingWinAnimId>[] = [
  { id: 'trophy_lift', name: 'Kupa Kaldırma', emoji: '🏆', previewHex: '#facc15', priceCoins: 0 },
  { id: 'fist_pump', name: 'Şampiyon Yumruğu', emoji: '💪', previewHex: '#2563eb', priceCoins: 0 },
  { id: 'moonwalk', name: 'Pist Dansı', emoji: '🕺', previewHex: '#ec4899', priceCoins: 450 },
  { id: 'crown_bow', name: 'Kraliyet Selamı', emoji: '👑', previewHex: '#eab308', priceCoins: 700, isPremium: true },
];

export const BOWLING_GAME_MODES: ReadonlyArray<{
  id: BowlingGameMode;
  name: string;
  subtitle: string;
  defaultFrames: 5 | 10;
  emoji: string;
}> = [
  {
    id: 'classic',
    name: 'Klasik Bowling',
    subtitle: 'Standart 10 frame · Maksimum 300 puan · 1–6 oyuncu',
    defaultFrames: 10,
    emoji: '🎳',
  },
  {
    id: 'quick',
    name: 'Hızlı Bowling',
    subtitle: '5 frame üzerinden tempolu kısa maç',
    defaultFrames: 5,
    emoji: '⚡',
  },
  {
    id: 'team',
    name: 'Takım Bowlingi',
    subtitle: 'Mavi & Sarı takımlar ortak skorla yarışır',
    defaultFrames: 10,
    emoji: '🤝',
  },
  {
    id: 'tournament',
    name: 'Turnuva',
    subtitle: 'Eleme & final serisi şampiyonluk kupası',
    defaultFrames: 5,
    emoji: '🏆',
  },
  {
    id: 'practice',
    name: 'Antrenman',
    subtitle: 'Tek oyuncu · Farklı açılar, falso ve split çalışmaları',
    defaultFrames: 10,
    emoji: '🎯',
  },
];

export const BOWLING_PRACTICE_DRILLS: ReadonlyArray<{
  id: BowlingPracticeDrillId;
  name: string;
  description: string;
  initialPinMask: number;
}> = [
  {
    id: 'full_rack',
    name: 'Tam 10 Lobut',
    description: 'Standart 10 lobutluk tam dizilimle strike çalış',
    initialPinMask: 0b1111111111,
  },
  {
    id: 'ten_pin_spare',
    name: '10 Numara Spare',
    description: 'Sağ köşedeki tek 10. lobutu vurma antrenmanı',
    initialPinMask: 1 << 9,
  },
  {
    id: 'seven_ten_split',
    name: '7-10 Split Efsanesi',
    description: 'Bowlingin en zor spliti: 7 ve 10. lobutlar',
    initialPinMask: (1 << 6) | (1 << 9),
  },
  {
    id: 'baby_split',
    name: '3-10 Baby Split',
    description: 'Sağ çapraz iki lobutu tek atışta devir',
    initialPinMask: (1 << 2) | (1 << 9),
  },
];
