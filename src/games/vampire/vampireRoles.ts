import {
  VAMPIRE_MAX_PLAYERS,
  VAMPIRE_MIN_PLAYERS,
  type VampireAvatarCosmetics,
  type VampireRole,
  type VampireRoleDistribution,
  type VampireRoomSettings,
  type VampireTeam,
} from './types';

export interface VampireRoleInfo {
  role: VampireRole;
  team: VampireTeam;
  title: string;
  badge: string;
  shortMission: string;
  nightActionLabel: string | null;
  cardPrimary: string;
  cardSecondary: string;
  cardBorder: string;
  cardGlow: string;
  textColor: string;
}

export const VAMPIRE_ROLE_INFO: Record<VampireRole, VampireRoleInfo> = {
  vampire: {
    role: 'vampire',
    team: 'vampires',
    title: 'VAMPİR',
    badge: '🦇',
    shortMission: 'Köylüler seni bulmadan onları geceleri ortadan kaldır. Diğer vampirlerle ortak hedef seç!',
    nightActionLabel: 'Hedef Seç (Saldırı Oyu)',
    cardPrimary: '#4a0c18',
    cardSecondary: '#0f080d',
    cardBorder: '#e11d48',
    cardGlow: 'rgba(225, 29, 72, 0.55)',
    textColor: '#ffe4e8',
  },
  doctor: {
    role: 'doctor',
    team: 'villagers',
    title: 'DOKTOR',
    badge: '🩺',
    shortMission: 'Her gece bir köylüyü koruyarak vampirlerin saldırısını engelle. İstersen kendini de koruyabilirsin.',
    nightActionLabel: 'Korunacak Oyuncuyu Seç',
    cardPrimary: '#0f766e',
    cardSecondary: '#e6f7f7',
    cardBorder: '#2dd4bf',
    cardGlow: 'rgba(45, 212, 191, 0.5)',
    textColor: '#ecfeff',
  },
  detective: {
    role: 'detective',
    team: 'villagers',
    title: 'DEDEKTİF',
    badge: '🔍',
    shortMission: 'Her gece bir oyuncuyu araştır. Şüpheli izleri takip ederek vampirleri ortaya çıkar!',
    nightActionLabel: 'Araştırılacak Oyuncuyu Seç',
    cardPrimary: '#1e3a5f',
    cardSecondary: '#0d1b2e',
    cardBorder: '#f5c542',
    cardGlow: 'rgba(245, 197, 66, 0.5)',
    textColor: '#fef3c7',
  },
  villager: {
    role: 'villager',
    team: 'villagers',
    title: 'KÖYLÜ',
    badge: '🏘️',
    shortMission: 'Gece özel yeteneğin yok ama gündüz tartışmalarında ipuçlarını birleştirip vampirleri oyla!',
    nightActionLabel: null,
    cardPrimary: '#52738c',
    cardSecondary: '#d8ceb9',
    cardBorder: '#bae6fd',
    cardGlow: 'rgba(186, 230, 253, 0.45)',
    textColor: '#f8fafc',
  },
};

/**
 * Oyuncu sayısına göre otomatik dengeli rol dağılımı (7–20 oyuncu):
 *  - 7–9 oyuncu  : 2 Vampir, 1 Doktor, 1 Dedektif, kalan Köylü
 *  - 10–14 oyuncu: 3 Vampir, 1 Doktor, 1 Dedektif, kalan Köylü
 *  - 15–20 oyuncu: 4 Vampir, 2 Doktor (15–16'da 1 veya 2), 2 Dedektif, kalan Köylü
 */
export function computeAutoRoleDistribution(playerCount: number): VampireRoleDistribution {
  const n = Math.max(VAMPIRE_MIN_PLAYERS, Math.min(VAMPIRE_MAX_PLAYERS, Math.floor(playerCount)));
  if (n <= 9) {
    return { vampires: 2, doctors: 1, detectives: 1, villagers: n - 4 };
  }
  if (n <= 14) {
    return { vampires: 3, doctors: 1, detectives: 1, villagers: n - 5 };
  }
  const doctors = n >= 17 ? 2 : 1;
  const detectives = n >= 16 ? 2 : 1;
  const vampires = 4;
  return {
    vampires,
    doctors,
    detectives,
    villagers: Math.max(1, n - vampires - doctors - detectives),
  };
}

/**
 * Özel oda ayarlarına göre güvenli ve dengeli rol dağılımı üretir.
 */
export function resolveRoleDistribution(
  playerCount: number,
  settings: VampireRoomSettings
): VampireRoleDistribution {
  const auto = computeAutoRoleDistribution(playerCount);
  if (settings.roleMode !== 'custom' || !settings.customRoles) {
    return auto;
  }

  const maxVamp = Math.max(1, Math.floor((playerCount - 1) / 3));
  const vampires = Math.max(1, Math.min(maxVamp, settings.customRoles.vampires ?? auto.vampires));
  const doctors = Math.max(0, Math.min(2, settings.customRoles.doctors ?? auto.doctors));
  const detectives = Math.max(0, Math.min(2, settings.customRoles.detectives ?? auto.detectives));

  const specials = vampires + doctors + detectives;
  if (specials >= playerCount) {
    return auto;
  }
  return {
    vampires,
    doctors,
    detectives,
    villagers: playerCount - specials,
  };
}

/**
 * Fisher-Yates ile adil rastgele rol dağıtımı
 */
export function assignRolesRandomly(
  playerIds: readonly string[],
  settings: VampireRoomSettings
): Record<string, VampireRole> {
  const dist = resolveRoleDistribution(playerIds.length, settings);
  const deck: VampireRole[] = [];
  for (let i = 0; i < dist.vampires; i += 1) deck.push('vampire');
  for (let i = 0; i < dist.doctors; i += 1) deck.push('doctor');
  for (let i = 0; i < dist.detectives; i += 1) deck.push('detective');
  while (deck.length < playerIds.length) deck.push('villager');

  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  const assigned: Record<string, VampireRole> = {};
  playerIds.forEach((id, idx) => {
    assigned[id] = deck[idx] || 'villager';
  });
  return assigned;
}

/**
 * Reka profil ID'si / kullanıcı adından deterministik, modern ve uyumlu stilize 3D avatar kozmetiği üretir.
 * Reka renk paletiyle uyumlu (koyu mavi, açık mavi, taş gri, kırık beyaz, koyu ahşap, hafif mor).
 */
const SKIN_PALETTE = ['#f5d5be', '#e9be9f', '#d69f7a', '#f7dfcc', '#c68b65', '#e4b38e'];
const HAIR_PALETTE = ['#1e1b24', '#3b261d', '#6e472b', '#c69854', '#2d3748', '#523249', '#8a4b2d'];
const OUTFIT_PALETTE = [
  '#2c4666', // koyu mavi
  '#466c8a', // açık mavi-arduvaz
  '#525c68', // taş gri
  '#4a3628', // koyu ahşap
  '#493b6b', // hafif mor
  '#2d5a63', // petrol turkuaz
  '#634438', // kestane
  '#394c60', // gece laciverti
];
const ACCENT_PALETTE = ['#93c5fd', '#c4b5fd', '#e2e8f0', '#fcd34d', '#99f6e4', '#cbd5e1'];
const ACCESSORIES: VampireAvatarCosmetics['accessory'][] = [
  'none',
  'hat',
  'hood',
  'glasses',
  'scarf',
  'none',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function deriveAvatarCosmetics(seedKey: string): VampireAvatarCosmetics {
  const h = hashString(seedKey || 'reka-user');
  return {
    skinTone: SKIN_PALETTE[h % SKIN_PALETTE.length],
    hairStyle: ((h >>> 3) % 6) as VampireAvatarCosmetics['hairStyle'],
    hairColor: HAIR_PALETTE[(h >>> 6) % HAIR_PALETTE.length],
    outfitColor: OUTFIT_PALETTE[(h >>> 10) % OUTFIT_PALETTE.length],
    accentColor: ACCENT_PALETTE[(h >>> 14) % ACCENT_PALETTE.length],
    accessory: ACCESSORIES[(h >>> 18) % ACCESSORIES.length],
  };
}
