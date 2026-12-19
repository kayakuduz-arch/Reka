import type {
  BasketballCosmetics,
  BasketballCourtId,
  BasketballShootoutSpot,
  BasketballSkillId,
  BasketballSpecialMove,
} from './types';

// Standard half-court 3D coordinate system (meters):
// Hoop sits at north end (z = -6.2), rim center height = 3.05m
export const COURT_HALF_W = 7.4;
export const COURT_MIN_Z = -7.2;
export const COURT_MAX_Z = 6.2;
export const HOOP_X = 0;
export const HOOP_Y = 3.05;
export const HOOP_Z = -6.12;
export const BACKBOARD_Z = -6.58;
export const BACKBOARD_W = 1.84;
export const BACKBOARD_H = 1.08;
export const BACKBOARD_CENTER_Y = 3.36;
export const RIM_RADIUS = 0.245;
export const BALL_RADIUS = 0.125;
export const THREE_POINT_RADIUS = 6.05;
export const PAINT_HALF_W = 2.15;
export const PAINT_FRONT_Z = -1.6;

export interface BasketballCourtSpec {
  id: BasketballCourtId;
  name: string;
  subtitle: string;
  badge: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  ambientColor: string;
  floorStyle: 'hardwood' | 'concrete' | 'neon_glass' | 'sunset_asphalt' | 'rooftop_slate';
  floorColorA: string;
  floorColorB: string;
  paintColor: string;
  lineColor: string;
  borderColor: string;
  rimColor: string;
  accentLight: string;
  indoor: boolean;
}

export const BASKETBALL_COURTS: BasketballCourtSpec[] = [
  {
    id: 'modern_arena',
    name: 'Modern Indoor Arena',
    subtitle: 'Cilalı profesyonel parke, dev LED skorbord ve stadyum ışıkları',
    badge: 'ARENA',
    skyTop: '#0b1428',
    skyMid: '#132448',
    skyBottom: '#1c2f59',
    fogColor: '#101d3b',
    fogDensity: 0.011,
    sunColor: '#fff7e8',
    ambientColor: '#9db8e8',
    floorStyle: 'hardwood',
    floorColorA: '#d99b56',
    floorColorB: '#c5843e',
    paintColor: '#1d4ed8',
    lineColor: '#ffffff',
    borderColor: '#0f2759',
    rimColor: '#f97316',
    accentLight: '#38bdf8',
    indoor: true,
  },
  {
    id: 'street_court',
    name: 'Street Basketball',
    subtitle: 'Grafitili duvarlar, tel örgüler, sokak lambaları ve sert beton',
    badge: 'SOKAK',
    skyTop: '#1e3a8a',
    skyMid: '#3b82f6',
    skyBottom: '#f59e0b',
    fogColor: '#3b5998',
    fogDensity: 0.008,
    sunColor: '#ffe8b8',
    ambientColor: '#8aa4d6',
    floorStyle: 'concrete',
    floorColorA: '#4b5563',
    floorColorB: '#374151',
    paintColor: '#dc2626',
    lineColor: '#f8fafc',
    borderColor: '#1f2937',
    rimColor: '#ef4444',
    accentLight: '#fbbf24',
    indoor: false,
  },
  {
    id: 'neon_court',
    name: 'Neon Basketball',
    subtitle: 'Gece atmosferi, parlayan mor/mavi çizgiler ve fütüristik pota',
    badge: 'NEON',
    skyTop: '#050214',
    skyMid: '#18063d',
    skyBottom: '#2d0b66',
    fogColor: '#12062e',
    fogDensity: 0.012,
    sunColor: '#c4b5fd',
    ambientColor: '#4c1d95',
    floorStyle: 'neon_glass',
    floorColorA: '#0f172a',
    floorColorB: '#1e1b4b',
    paintColor: '#7c3aed',
    lineColor: '#22d3ee',
    borderColor: '#090d1f',
    rimColor: '#f43f5e',
    accentLight: '#e879f9',
    indoor: false,
  },
  {
    id: 'sunset_court',
    name: 'Sunset Court',
    subtitle: 'Altın gün batımı gökyüzü, sıcak palmiyeler ve sahil parkesi',
    badge: 'GÜN BATIMI',
    skyTop: '#311042',
    skyMid: '#db2777',
    skyBottom: '#fb923c',
    fogColor: '#c2416b',
    fogDensity: 0.009,
    sunColor: '#ffbe76',
    ambientColor: '#a8557c',
    floorStyle: 'sunset_asphalt',
    floorColorA: '#0ea5e9',
    floorColorB: '#0284c7',
    paintColor: '#f97316',
    lineColor: '#fffbeb',
    borderColor: '#7c2d12',
    rimColor: '#facc15',
    accentLight: '#fb923c',
    indoor: false,
  },
  {
    id: 'rooftop_court',
    name: 'Rooftop Court',
    subtitle: 'Gökdelen çatısında şehir ışıkları ve cam kule manzarası',
    badge: 'ÇATI',
    skyTop: '#020617',
    skyMid: '#0f172a',
    skyBottom: '#1e3a5f',
    fogColor: '#0c1930',
    fogDensity: 0.01,
    sunColor: '#bae6fd',
    ambientColor: '#475569',
    floorStyle: 'rooftop_slate',
    floorColorA: '#1e3a5f',
    floorColorB: '#172554',
    paintColor: '#eab308',
    lineColor: '#e2e8f0',
    borderColor: '#0f172a',
    rimColor: '#fb923c',
    accentLight: '#38bdf8',
    indoor: false,
  },
];

export function getBasketballCourtSpec(id: BasketballCourtId): BasketballCourtSpec {
  return BASKETBALL_COURTS.find((c) => c.id === id) || BASKETBALL_COURTS[0];
}

export const SHOOTOUT_SPOTS: BasketballShootoutSpot[] = [
  { id: 'close_paint', label: 'Potaya Yakın (1 Puan)', x: 0.9, z: -3.55, points: 1, defaultAnim: 'one_hand' },
  { id: 'mid_elbow', label: 'Orta Mesafe Dirsek (2 Puan)', x: -2.4, z: -1.85, points: 2, defaultAnim: 'jump_shot' },
  { id: 'mid_right', label: 'Orta Mesafe Sağ (2 Puan)', x: 3.1, z: -2.45, points: 2, defaultAnim: 'fadeaway' },
  { id: 'three_top', label: 'Üç Sayı Çizgisi Tepe (3 Puan)', x: 0, z: 0.25, points: 3, defaultAnim: 'jump_shot' },
  { id: 'three_corner', label: 'Köşe Üçlüğü (3 Puan)', x: 5.75, z: -4.65, points: 3, defaultAnim: 'corner_quick' },
  { id: 'three_tough', label: 'Zor Açı Sol Kanat (3 Puan)', x: -4.95, z: -1.75, points: 3, defaultAnim: 'pull_up' },
  { id: 'deep_logo', label: 'Uzak Mesafe Logo (4 Puan)', x: 0.4, z: 2.85, points: 4, defaultAnim: 'two_hand' },
];

export const SPECIAL_MOVES_CATALOG: Array<{
  id: BasketballSpecialMove;
  label: string;
  staminaCost: number;
  desc: string;
}> = [
  { id: 'crossover', label: 'Crossover', staminaCost: 12, desc: 'Hızlı el ve yön değişimi' },
  { id: 'double_crossover', label: 'Double Crossover', staminaCost: 18, desc: 'Çift ters köşe kırılım' },
  { id: 'behind_back', label: 'Behind the Back', staminaCost: 15, desc: 'Sırt arkasından top geçişi' },
  { id: 'between_legs', label: 'Between the Legs', staminaCost: 14, desc: 'Bacak arası ritim bozma' },
  { id: 'spin_move', label: 'Spin Move', staminaCost: 20, desc: '360° dönüşle savunmayı geç' },
  { id: 'step_back', label: 'Step Back', staminaCost: 16, desc: 'Ani geri sıçrama şut alanı' },
  { id: 'hesitation', label: 'Hesitation', staminaCost: 11, desc: 'Duraksayıp ani patlama' },
  { id: 'euro_step', label: 'Euro Step', staminaCost: 18, desc: 'İki yana adımlı turnike' },
  { id: 'hop_step', label: 'Hop Step', staminaCost: 15, desc: 'Çift ayak sıçrama geçişi' },
  { id: 'fake_shot', label: 'Fake Shot', staminaCost: 8, desc: 'Şut sahtesi ile blok boşa çıkar' },
  { id: 'pump_fake', label: 'Pump Fake', staminaCost: 9, desc: 'Savunmacıyı zıplatıp geç' },
  { id: 'spin_layup', label: 'Spin Layup', staminaCost: 20, desc: 'Dönerek pota altı bitiriş' },
];

export const BASKETBALL_SKILLS: Array<{
  id: BasketballSkillId;
  label: string;
  desc: string;
  cooldownSec: number;
  durationSec: number;
}> = [
  { id: 'speed_burst', label: 'Hız Patlaması', desc: '+%24 sprint & sürüş hızı', cooldownSec: 16, durationSec: 4.5 },
  { id: 'high_leap', label: 'Yüksek Sıçrama', desc: 'Smaç & blok sıçrama artışı', cooldownSec: 18, durationSec: 5.0 },
  { id: 'sharp_crossover', label: 'Keskin Crossover', desc: 'Daha hızlı yön değiştirme', cooldownSec: 14, durationSec: 5.0 },
  { id: 'power_block', label: 'Güçlü Blok', desc: 'Geniş blok yarıçapı', cooldownSec: 17, durationSec: 5.0 },
  { id: 'precision_shot', label: 'Hassas Şut', desc: 'Daha geniş yeşil zamanlama alanı', cooldownSec: 16, durationSec: 5.5 },
  { id: 'quick_handles', label: 'Hızlı Top Kontrolü', desc: 'Top çalmaya dirençli sürüş', cooldownSec: 15, durationSec: 5.5 },
];

export const SKIN_TONES = ['#f3cfb4', '#e0ac80', '#c68652', '#9e6238', '#6e3f23', '#462615'];
export const HAIR_COLORS = ['#141414', '#3b2314', '#92400e', '#eab308', '#dc2626', '#2563eb', '#e2e8f0'];
export const JERSEY_COLORS = [
  { primary: '#1d4ed8', accent: '#ffe14d', label: 'Reka Mavi' },
  { primary: '#dc2626', accent: '#fef08a', label: 'Ateş Kırmızı' },
  { primary: '#111827', accent: '#f59e0b', label: 'Siyah Altın' },
  { primary: '#6d28d9', accent: '#22d3ee', label: 'Neon Mor' },
  { primary: '#047857', accent: '#ffffff', label: 'Zümrüt' },
  { primary: '#f8fafc', accent: '#1d4ed8', label: 'Klasik Beyaz' },
];
export const SHOE_COLORS = ['#22c55e', '#f97316', '#38bdf8', '#f43f5e', '#facc15', '#ffffff', '#111827'];

const BOT_PROFILES: Array<{ name: string; username: string; cos: Partial<BasketballCosmetics> }> = [
  {
    name: 'Kaan "Air" Yıldız',
    username: 'kaan_air',
    cos: { hairStyle: 'dreads', skinTone: '#9e6238', jerseyNumber: 7, shoeColor: '#f97316', headband: true, activeSkill: 'high_leap' },
  },
  {
    name: 'Mert "Sniper" Kaya',
    username: 'mert_3pt',
    cos: { hairStyle: 'fade', skinTone: '#e0ac80', jerseyNumber: 30, shoeColor: '#38bdf8', armSleeve: true, activeSkill: 'precision_shot' },
  },
  {
    name: 'Eren "Lock" Demir',
    username: 'eren_block',
    cos: { hairStyle: 'afro', skinTone: '#6e3f23', jerseyNumber: 11, shoeColor: '#22c55e', kneeSleeve: true, activeSkill: 'power_block' },
  },
  {
    name: 'Barış "Ankle" Aksoy',
    username: 'baris_cross',
    cos: { hairStyle: 'braids', skinTone: '#c68652', jerseyNumber: 1, shoeColor: '#f43f5e', headband: true, activeSkill: 'sharp_crossover' },
  },
];

export function generateBasketballBot(index: number) {
  return BOT_PROFILES[index % BOT_PROFILES.length];
}
