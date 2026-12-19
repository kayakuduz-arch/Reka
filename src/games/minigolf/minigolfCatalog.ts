import type {
  MinigolfBallSkinId,
  MinigolfClubSkinId,
  MinigolfHitEffectId,
  MinigolfThemeId,
  MinigolfTrailId,
} from './types';

export interface MinigolfThemeSpec {
  id: MinigolfThemeId;
  name: string;
  emoji: string;
  tagline: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  ambientColor: string;
  grassA: string;
  grassB: string;
  railColor: string;
  waterColor: string;
  accentColor: string;
  ambientSound: 'ocean' | 'cyber' | 'candy' | 'castle' | 'space' | 'forest';
}

export const MINIGOLF_THEMES: MinigolfThemeSpec[] = [
  {
    id: 'tropical',
    name: 'Tropical Island',
    emoji: '🏝️',
    tagline: 'Turkuaz deniz, palmiyeler, beyaz kum ve ahşap köprüler',
    skyTop: '#0ea5e9',
    skyHorizon: '#bae6fd',
    fogColor: '#99e0f5',
    fogDensity: 0.014,
    sunColor: '#fff5d6',
    ambientColor: '#7dd3fc',
    grassA: '#2ec45b',
    grassB: '#25a84c',
    railColor: '#a66b38',
    waterColor: '#06b6d4',
    accentColor: '#facc15',
    ambientSound: 'ocean',
  },
  {
    id: 'cyber',
    name: 'Neon Cyber City',
    emoji: '🌆',
    tagline: 'Gece metropolü, mor & mavi neonlar, lazerler ve metal rampalar',
    skyTop: '#07041a',
    skyHorizon: '#2e1065',
    fogColor: '#170a36',
    fogDensity: 0.022,
    sunColor: '#c4b5fd',
    ambientColor: '#38bdf8',
    grassA: '#132544',
    grassB: '#0f1d38',
    railColor: '#a855f7',
    waterColor: '#ec4899',
    accentColor: '#22d3ee',
    ambientSound: 'cyber',
  },
  {
    id: 'candy',
    name: 'Candy World',
    emoji: '🍭',
    tagline: 'Dev lolipoplar, çikolata havuzları ve marshmallow platformlar',
    skyTop: '#f472b6',
    skyHorizon: '#fde68a',
    fogColor: '#fbcfe8',
    fogDensity: 0.015,
    sunColor: '#fffbeb',
    ambientColor: '#f9a8d4',
    grassA: '#f9a8d4',
    grassB: '#f472b6',
    railColor: '#ffffff',
    waterColor: '#5c2e14',
    accentColor: '#38bdf8',
    ambientSound: 'candy',
  },
  {
    id: 'medieval',
    name: 'Medieval Castle',
    emoji: '🏰',
    tagline: 'Taş kale duvarları, ahşap köprüler, yel değirmenleri ve kapılar',
    skyTop: '#334155',
    skyHorizon: '#cbd5e1',
    fogColor: '#64748b',
    fogDensity: 0.018,
    sunColor: '#ffedd5',
    ambientColor: '#94a3b8',
    grassA: '#4d7c3f',
    grassB: '#3f6832',
    railColor: '#6b7280',
    waterColor: '#1e3a5f',
    accentColor: '#f59e0b',
    ambientSound: 'castle',
  },
  {
    id: 'space',
    name: 'Space Station',
    emoji: '🚀',
    tagline: 'Dünya & gezegen manzarası, düşük yerçekimi ve ışınlanma tünelleri',
    skyTop: '#020617',
    skyHorizon: '#0f172a',
    fogColor: '#040a1a',
    fogDensity: 0.011,
    sunColor: '#e0f2fe',
    ambientColor: '#60a5fa',
    grassA: '#29374f',
    grassB: '#1f2b3f',
    railColor: '#94a3b8',
    waterColor: '#020617',
    accentColor: '#38bdf8',
    ambientSound: 'space',
  },
  {
    id: 'forest',
    name: 'Forest Adventure',
    emoji: '🌲',
    tagline: 'Çam ormanı, doğal taş engeller, göletler ve gizli geçitler',
    skyTop: '#166534',
    skyHorizon: '#bbf7d0',
    fogColor: '#86c89d',
    fogDensity: 0.018,
    sunColor: '#fef9c3',
    ambientColor: '#86efac',
    grassA: '#368a3e',
    grassB: '#2b7332',
    railColor: '#6b4226',
    waterColor: '#0284c7',
    accentColor: '#fde047',
    ambientSound: 'forest',
  },
];

export function getMinigolfThemeSpec(id?: string | null): MinigolfThemeSpec {
  return MINIGOLF_THEMES.find((t) => t.id === id) || MINIGOLF_THEMES[0];
}

export interface MinigolfBallSkinSpec {
  id: MinigolfBallSkinId;
  name: string;
  primary: string;
  secondary: string;
  metalness: number;
  roughness: number;
  emissive?: string;
  pattern: 'solid' | 'stripe' | 'swirl' | 'galaxy' | 'neon';
  cost: number;
}

export const MINIGOLF_BALL_SKINS: MinigolfBallSkinSpec[] = [
  { id: 'classic_white', name: 'Klasik Beyaz', primary: '#f8fafc', secondary: '#e2e8f0', metalness: 0.08, roughness: 0.22, pattern: 'solid', cost: 0 },
  { id: 'crimson_tour', name: 'Kızıl Tur', primary: '#ef4444', secondary: '#fca5a5', metalness: 0.18, roughness: 0.2, pattern: 'stripe', cost: 0 },
  { id: 'cobalt_metal', name: 'Kobalt Metalik', primary: '#2563eb', secondary: '#93c5fd', metalness: 0.78, roughness: 0.16, pattern: 'solid', cost: 0 },
  { id: 'emerald_pro', name: 'Zümrüt Pro', primary: '#10b981', secondary: '#a7f3d0', metalness: 0.45, roughness: 0.18, pattern: 'stripe', cost: 120 },
  { id: 'gold_chrome', name: 'Altın Krom', primary: '#facc15', secondary: '#fef08a', metalness: 0.92, roughness: 0.12, pattern: 'solid', cost: 220 },
  { id: 'neon_cyan', name: 'Neon Turkuaz', primary: '#06b6d4', secondary: '#22d3ee', metalness: 0.25, roughness: 0.16, emissive: '#0891b2', pattern: 'neon', cost: 260 },
  { id: 'plasma_purple', name: 'Plazma Mor', primary: '#9333ea', secondary: '#e879f9', metalness: 0.35, roughness: 0.15, emissive: '#7e22ce', pattern: 'neon', cost: 300 },
  { id: 'candy_swirl', name: 'Şeker Girdap', primary: '#f472b6', secondary: '#ffffff', metalness: 0.1, roughness: 0.18, pattern: 'swirl', cost: 340 },
  { id: 'solar_flare', name: 'Güneş Alevi', primary: '#f97316', secondary: '#fde047', metalness: 0.5, roughness: 0.18, emissive: '#ea580c', pattern: 'swirl', cost: 400 },
  { id: 'galaxy_nebula', name: 'Galaksi Nebula', primary: '#1e1b4b', secondary: '#38bdf8', metalness: 0.65, roughness: 0.14, emissive: '#312e81', pattern: 'galaxy', cost: 500 },
];

export const MINIGOLF_TRAILS: Array<{ id: MinigolfTrailId; name: string; color: string; cost: number }> = [
  { id: 'air', name: 'Klasik Hava', color: '#e2e8f0', cost: 0 },
  { id: 'gold_spark', name: 'Altın Kıvılcım', color: '#facc15', cost: 150 },
  { id: 'neon_ribbon', name: 'Neon Şerit', color: '#22d3ee', cost: 200 },
  { id: 'candy_pop', name: 'Şeker Balon', color: '#f472b6', cost: 240 },
  { id: 'starlight', name: 'Yıldız Işığı', color: '#a78bfa', cost: 320 },
];

export const MINIGOLF_HIT_EFFECTS: Array<{ id: MinigolfHitEffectId; name: string; color: string; cost: number }> = [
  { id: 'puff', name: 'Klasik Vuruş', color: '#f8fafc', cost: 0 },
  { id: 'starburst', name: 'Yıldız Patlaması', color: '#facc15', cost: 160 },
  { id: 'electric', name: 'Elektrik Şoku', color: '#38bdf8', cost: 220 },
  { id: 'confetti', name: 'Konfeti Şöleni', color: '#f472b6', cost: 280 },
];

export const MINIGOLF_CLUB_SKINS: Array<{
  id: MinigolfClubSkinId;
  name: string;
  shaftColor: string;
  headColor: string;
  cost: number;
}> = [
  { id: 'chrome', name: 'Klasik Krom', shaftColor: '#cbd5e1', headColor: '#e2e8f0', cost: 0 },
  { id: 'carbon', name: 'Karbon Pro', shaftColor: '#1e293b', headColor: '#3b82f6', cost: 150 },
  { id: 'gold_royale', name: 'Altın Kraliyet', shaftColor: '#fde047', headColor: '#eab308', cost: 280 },
  { id: 'cyber_neon', name: 'Siber Neon', shaftColor: '#0f172a', headColor: '#22d3ee', cost: 340 },
];

export function getBallSkinSpec(id?: string | null): MinigolfBallSkinSpec {
  return MINIGOLF_BALL_SKINS.find((b) => b.id === id) || MINIGOLF_BALL_SKINS[0];
}
