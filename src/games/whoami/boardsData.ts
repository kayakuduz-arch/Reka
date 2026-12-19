import {
  WHOAMI_CHARACTERS_PER_BOARD,
  WHOAMI_TOTAL_BOARDS,
  type WhoAmIAgeGroup,
  type WhoAmIBoard,
  type WhoAmIBoardTheme,
  type WhoAmICharacter,
  type WhoAmICharacterTraits,
  type WhoAmIEyeColor,
  type WhoAmIEyewear,
  type WhoAmIExpression,
  type WhoAmIFaceShape,
  type WhoAmIHairColor,
  type WhoAmIHairLength,
  type WhoAmIHairStyle,
  type WhoAmIHeadwear,
  type WhoAmIOutfitColor,
  type WhoAmIOutfitType,
} from './types';

export const WHOAMI_BOARD_THEMES: readonly WhoAmIBoardTheme[] = [
  { id: 1, title: 'Şehir İnsanları', subtitle: 'Metropol sokaklarının karakterleri', accentHex: '#6366f1', cardBgPalette: ['#e6ecff', '#f3e8ff', '#e0f2fe', '#fef3c7'], roleFlavor: 'city' },
  { id: 2, title: 'Fantastik Karakterler', subtitle: 'Büyücüler, şövalyeler ve efsaneler', accentHex: '#a855f7', cardBgPalette: ['#f3e8ff', '#ede9fe', '#fae8ff', '#e0e7ff'], roleFlavor: 'fantasy' },
  { id: 3, title: 'Öğrenciler', subtitle: 'Kampüs ve sınıf arkadaşları', accentHex: '#38bdf8', cardBgPalette: ['#e0f2fe', '#e0e7ff', '#fef9c3', '#dcfce7'], roleFlavor: 'student' },
  { id: 4, title: 'Sporcular', subtitle: 'Saha, pist ve salon şampiyonları', accentHex: '#22c55e', cardBgPalette: ['#dcfce7', '#e0f2fe', '#fef3c7', '#fee2e2'], roleFlavor: 'sport' },
  { id: 5, title: 'Farklı Meslekler', subtitle: 'Doktordan aşçıya tüm ustalar', accentHex: '#0ea5e9', cardBgPalette: ['#e0f2fe', '#f1f5f9', '#fef3c7', '#ede9fe'], roleFlavor: 'profession' },
  { id: 6, title: 'Gelecek Teması', subtitle: '2099 fütüristik kaşifleri', accentHex: '#818cf8', cardBgPalette: ['#e0e7ff', '#cffafe', '#f3e8ff', '#dbeafe'], roleFlavor: 'future' },
  { id: 7, title: 'Orta Çağ', subtitle: 'Kale, han ve turnuva sakinleri', accentHex: '#d97706', cardBgPalette: ['#fef3c7', '#ffedd5', '#f3e8ff', '#e2e8f0'], roleFlavor: 'medieval' },
  { id: 8, title: 'Tatil Teması', subtitle: 'Sahil, güneş ve yaz enerjisi', accentHex: '#06b6d4', cardBgPalette: ['#cffafe', '#fef9c3', '#ffedd5', '#e0f2fe'], roleFlavor: 'vacation' },
  { id: 9, title: 'Kış Karakterleri', subtitle: 'Kar, bere ve sıcak atkılar', accentHex: '#60a5fa', cardBgPalette: ['#dbeafe', '#e0f2fe', '#f1f5f9', '#ede9fe'], roleFlavor: 'winter' },
  { id: 10, title: 'Renkli Günlük Karakterler', subtitle: 'Canlı günlük sokak stilleri', accentHex: '#ec4899', cardBgPalette: ['#fce7f3', '#fef3c7', '#e0f2fe', '#f3e8ff'], roleFlavor: 'colorful' },
  { id: 11, title: 'Müzisyenler & Sanatçılar', subtitle: 'Sahne, stüdyo ve atölye ruhu', accentHex: '#8b5cf6', cardBgPalette: ['#ede9fe', '#fce7f3', '#e0f2fe', '#fef3c7'], roleFlavor: 'colorful' },
  { id: 12, title: 'Denizciler & Kaşifler', subtitle: 'Açık deniz ve liman tayfası', accentHex: '#0284c7', cardBgPalette: ['#e0f2fe', '#cffafe', '#fef3c7', '#e2e8f0'], roleFlavor: 'vacation' },
  { id: 13, title: 'Dedektifler & Gizem', subtitle: 'Sisli sokakların araştırmacıları', accentHex: '#4f46e5', cardBgPalette: ['#e2e8f0', '#e0e7ff', '#f3e8ff', '#fef3c7'], roleFlavor: 'city' },
  { id: 14, title: 'Bilim & Laboratuvar', subtitle: 'Mucitler, araştırmacılar ve dahiler', accentHex: '#14b8a6', cardBgPalette: ['#ccfbf1', '#e0f2fe', '#f1f5f9', '#ede9fe'], roleFlavor: 'profession' },
  { id: 15, title: 'Aşçılar & Gurmeler', subtitle: 'Mutfak ustaları ve kahve baristaları', accentHex: '#f59e0b', cardBgPalette: ['#fef3c7', '#ffedd5', '#fee2e2', '#f1f5f9'], roleFlavor: 'profession' },
  { id: 16, title: 'Dünya Gezginleri', subtitle: 'Sırt çantalı macera tutkunları', accentHex: '#10b981', cardBgPalette: ['#d1fae5', '#e0f2fe', '#fef3c7', '#ede9fe'], roleFlavor: 'vacation' },
  { id: 17, title: 'Doğa & Kampçılar', subtitle: 'Orman, dağ ve kamp ateşi ekibi', accentHex: '#16a34a', cardBgPalette: ['#dcfce7', '#fef9c3', '#ffedd5', '#e0f2fe'], roleFlavor: 'winter' },
  { id: 18, title: 'Retro 80’ler & 90’lar', subtitle: 'Kaset, gözlük ve nostaljik tarz', accentHex: '#d946ef', cardBgPalette: ['#fae8ff', '#e0e7ff', '#fef3c7', '#cffafe'], roleFlavor: 'colorful' },
  { id: 19, title: 'Sinema & Sahne', subtitle: 'Yönetmenler ve başrol oyuncuları', accentHex: '#e11d48', cardBgPalette: ['#ffe4e6', '#f3e8ff', '#fef3c7', '#e0e7ff'], roleFlavor: 'city' },
  { id: 20, title: 'Masal Diyarı', subtitle: 'Prensler, bilginler ve masal dostları', accentHex: '#9333ea', cardBgPalette: ['#f3e8ff', '#fce7f3', '#fef9c3', '#dbeafe'], roleFlavor: 'fantasy' },
  { id: 21, title: 'Uzay Mürettebatı', subtitle: 'Yıldız gemisi pilotları ve kozmonotlar', accentHex: '#3b82f6', cardBgPalette: ['#dbeafe', '#e0e7ff', '#cffafe', '#ede9fe'], roleFlavor: 'future' },
  { id: 22, title: 'Siber & Teknoloji', subtitle: 'Yazılımcılar, oyuncular ve tasarımcılar', accentHex: '#6366f1', cardBgPalette: ['#e0e7ff', '#f3e8ff', '#cffafe', '#f1f5f9'], roleFlavor: 'future' },
  { id: 23, title: 'Sokak Modası', subtitle: 'Kapüşonlular, kulaklıklar ve şapkalar', accentHex: '#7c3aed', cardBgPalette: ['#ede9fe', '#fee2e2', '#e0f2fe', '#fef3c7'], roleFlavor: 'city' },
  { id: 24, title: 'Kafe & Kitaplık', subtitle: 'Sakin okurlar ve sohbet severler', accentHex: '#b45309', cardBgPalette: ['#fef3c7', '#ffedd5', '#f1f5f9', '#e0e7ff'], roleFlavor: 'student' },
  { id: 25, title: 'Festival & Karnaval', subtitle: 'Renkli saçlar ve kutlama aksesuarları', accentHex: '#f43f5e', cardBgPalette: ['#ffe4e6', '#fef9c3', '#fae8ff', '#cffafe'], roleFlavor: 'colorful' },
  { id: 26, title: 'Sağlık & Kurtarma', subtitle: 'Doktorlar, hemşireler ve gönüllüler', accentHex: '#0d9488', cardBgPalette: ['#ccfbf1', '#e0f2fe', '#f1f5f9', '#dcfce7'], roleFlavor: 'profession' },
  { id: 27, title: 'Akademi & Kütüphane', subtitle: 'Profesörler ve meraklı öğrenciler', accentHex: '#1d4ed8', cardBgPalette: ['#dbeafe', '#e0e7ff', '#fef3c7', '#f1f5f9'], roleFlavor: 'student' },
  { id: 28, title: 'Köy & Çiftlik Yaşamı', subtitle: 'Hasat, bahçe ve samimi yüzler', accentHex: '#65a30d', cardBgPalette: ['#ecfccb', '#fef3c7', '#ffedd5', '#e0f2fe'], roleFlavor: 'medieval' },
  { id: 29, title: 'Gece & Neon Şehir', subtitle: 'Gece kulaklıkları ve parlak detaylar', accentHex: '#7e22ce', cardBgPalette: ['#ede9fe', '#e0e7ff', '#cffafe', '#fce7f3'], roleFlavor: 'future' },
  { id: 30, title: 'Reka Özel Koleksiyon', subtitle: 'Tüm tarzlardan seçkin 60 karakter', accentHex: '#6d5ce7', cardBgPalette: ['#ede9fe', '#dbeafe', '#fef3c7', '#fce7f3'], roleFlavor: 'city' },
];

const TURKISH_FIRST_NAMES = [
  'Efe', 'Nil', 'Mert', 'Defne', 'Kerem', 'Zeynep', 'Arda', 'Elif', 'Berk', 'Selin',
  'Can', 'Sude', 'Emir', 'Deniz', 'Aslı', 'Burak', 'İrem', 'Kaan', 'Melis', 'Yusuf',
  'Cem', 'Ece', 'Ozan', 'Buse', 'Tuna', 'Ada', 'Doruk', 'Lina', 'Alp', 'Mira',
  'Uras', 'Pelin', 'Baran', 'Duru', 'Sinan', 'Ceren', 'Onur', 'Naz', 'Ege', 'Yağmur',
  'Umut', 'İpek', 'Kuzey', 'Güneş', 'Rüzgar', 'Maya', 'Atlas', 'Lara', 'Demir', 'Öykü',
  'Batu', 'Nisa', 'Tolga', 'Aylin', 'Serkan', 'Hande', 'Furkan', 'Gizem', 'Hakan', 'Damla',
] as const;

const SKIN_TONES = ['#fde2cc', '#f6cca9', '#e8b38c', '#d4966a', '#b67850', '#8f5a3c'] as const;
const DARK_OUTFIT_COLORS = new Set<WhoAmIOutfitColor>(['navy', 'black', 'purple', 'brown']);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rng: () => number, entries: readonly [T, number][]): T {
  let total = 0;
  for (const [, w] of entries) total += w;
  let r = rng() * total;
  for (const [val, w] of entries) {
    r -= w;
    if (r <= 0) return val;
  }
  return entries[entries.length - 1][0];
}

function buildTraitsForSlot(
  board: WhoAmIBoardTheme,
  slotIndex: number,
  rng: () => number
): WhoAmICharacterTraits {
  const f = board.roleFlavor;

  // Yaş grubu dağılımı — tahtanın temasına göre hafifçe kayar ama dengeli kalır
  const ageGroup = pickWeighted<WhoAmIAgeGroup>(rng, [
    ['child', f === 'student' || f === 'vacation' || f === 'colorful' ? 16 : 10],
    ['teen', f === 'student' || f === 'sport' ? 34 : 24],
    ['adult', f === 'profession' || f === 'city' ? 46 : 44],
    ['elder', f === 'medieval' || f === 'fantasy' || f === 'winter' ? 24 : 18],
  ]);

  const faceShape = pickWeighted<WhoAmIFaceShape>(rng, [
    ['round', 34],
    ['oval', 36],
    ['angular', 30],
  ]);

  const skinTone = SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)];

  const hairLength = pickWeighted<WhoAmIHairLength>(rng, [
    ['bald', ageGroup === 'child' ? 0 : ageGroup === 'elder' ? 22 : 8],
    ['short', 34],
    ['medium', 28],
    ['long', 30],
  ]);

  const hairStyle = pickWeighted<WhoAmIHairStyle>(rng, [
    ['straight', 30],
    ['curly', 22],
    ['wavy', 20],
    ['spiky', hairLength === 'long' ? 4 : 14],
    ['ponytail', hairLength === 'short' || hairLength === 'bald' ? 0 : 14],
    ['bun', hairLength === 'short' || hairLength === 'bald' ? 0 : 12],
  ]);

  const unnaturalWeight =
    f === 'fantasy' || f === 'future' || f === 'colorful' ? 8 : 3;
  const hairColor = pickWeighted<WhoAmIHairColor>(rng, [
    ['black', 22],
    ['brown', 24],
    ['blonde', 17],
    ['red', 12],
    ['white', ageGroup === 'elder' ? 38 : 6],
    ['blue', unnaturalWeight],
    ['purple', unnaturalWeight],
    ['pink', unnaturalWeight],
    ['green', Math.max(2, unnaturalWeight - 1)],
  ]);

  const hasHairHighlight =
    hairLength !== 'bald' && rng() < (f === 'colorful' || f === 'future' ? 0.28 : 0.16);

  const canHaveFacialHair = ageGroup === 'adult' || ageGroup === 'elder';
  const hasBeard = canHaveFacialHair && rng() < (f === 'medieval' || f === 'winter' ? 0.36 : 0.24);
  const hasMustache =
    canHaveFacialHair && rng() < (hasBeard ? 0.65 : f === 'medieval' || f === 'profession' ? 0.24 : 0.16);

  const hasFrecklesOrMark = rng() < 0.24;
  const hasMakeup = ageGroup !== 'child' && rng() < (f === 'colorful' || f === 'fantasy' ? 0.34 : 0.22);
  const hasRosyCheeks = rng() < (ageGroup === 'child' || f === 'winter' ? 0.44 : 0.22);

  const eyeColor = pickWeighted<WhoAmIEyeColor>(rng, [
    ['brown', 38],
    ['blue', 24],
    ['green', 20],
    ['amber', 18],
  ]);

  const eyewear = pickWeighted<WhoAmIEyewear>(rng, [
    ['none', 56],
    ['glasses', f === 'student' || f === 'profession' ? 34 : 26],
    ['sunglasses', f === 'vacation' || f === 'future' || f === 'city' ? 22 : 14],
  ]);

  const headwear = pickWeighted<WhoAmIHeadwear>(rng, [
    ['none', 48],
    ['hat', f === 'vacation' || f === 'medieval' ? 16 : 10],
    ['beanie', f === 'winter' ? 24 : 10],
    ['cap', f === 'sport' || f === 'city' || f === 'student' ? 18 : 9],
    ['crown', f === 'fantasy' || f === 'medieval' ? 16 : 4],
    ['hood', f === 'future' || f === 'fantasy' || f === 'winter' ? 14 : 6],
    ['headband', f === 'sport' || f === 'colorful' ? 14 : 7],
  ]);

  const hasHeadphones =
    headwear !== 'hood' && rng() < (f === 'future' || f === 'student' || f === 'city' ? 0.28 : 0.16);
  const hasEarrings = rng() < 0.26;
  const hasNeckAccessory = rng() < (f === 'winter' || f === 'fantasy' ? 0.38 : 0.24);
  const hasHairAccessory =
    hairLength !== 'bald' && headwear === 'none' && rng() < 0.22;

  const outfitColor = pickWeighted<WhoAmIOutfitColor>(rng, [
    ['red', 12],
    ['blue', 14],
    ['green', 12],
    ['yellow', 11],
    ['purple', 11],
    ['navy', 12],
    ['white', 10],
    ['black', 10],
    ['brown', 8],
    ['orange', 8],
  ]);

  const outfitTone: 'dark' | 'light' = DARK_OUTFIT_COLORS.has(outfitColor)
    ? 'dark'
    : outfitColor === 'white' || outfitColor === 'yellow' || outfitColor === 'orange'
      ? 'light'
      : (slotIndex + board.id) % 2 === 0
        ? 'dark'
        : 'light';

  const outfitType = pickWeighted<WhoAmIOutfitType>(rng, [
    ['casual', 20],
    ['hoodie', f === 'student' || f === 'city' || f === 'future' ? 20 : 11],
    ['jacket', f === 'city' || f === 'winter' ? 20 : 12],
    ['uniform', f === 'profession' || f === 'future' ? 20 : 9],
    ['formal', f === 'city' || f === 'profession' ? 16 : 8],
    ['sport', f === 'sport' ? 32 : 8],
    ['medical', f === 'profession' || board.id === 26 ? 26 : 5],
    ['student', f === 'student' || board.id === 27 ? 28 : 6],
    ['fantasy', f === 'fantasy' || f === 'medieval' ? 30 : 4],
    ['winter', f === 'winter' ? 28 : 5],
    ['summer', f === 'vacation' ? 26 : 5],
  ]);

  const hasFaceCover =
    rng() < (f === 'winter' || f === 'future' || board.id === 26 ? 0.22 : 0.11);

  const expression = pickWeighted<WhoAmIExpression>(rng, [
    ['smile', 46],
    ['serious', 26],
    ['wink', 16],
    ['surprised', 12],
  ]);

  const isFantasyLike =
    outfitType === 'fantasy' ||
    headwear === 'crown' ||
    hairColor === 'blue' ||
    hairColor === 'purple' ||
    hairColor === 'pink' ||
    hairColor === 'green';

  return {
    ageGroup,
    faceShape,
    skinTone,
    hairLength,
    hairStyle,
    hairColor,
    hasHairHighlight,
    hasBeard,
    hasMustache,
    hasFrecklesOrMark,
    hasMakeup,
    hasRosyCheeks,
    eyeColor,
    eyewear,
    headwear,
    hasHeadphones,
    hasEarrings,
    hasNeckAccessory,
    hasHairAccessory,
    outfitColor,
    outfitTone,
    outfitType,
    hasFaceCover,
    expression,
    isFantasyLike,
  };
}

function traitsFingerprint(t: WhoAmICharacterTraits): string {
  return [
    t.ageGroup,
    t.hairLength,
    t.hairStyle,
    t.hairColor,
    t.hasBeard ? 1 : 0,
    t.hasMustache ? 1 : 0,
    t.eyewear,
    t.headwear,
    t.hasHeadphones ? 1 : 0,
    t.outfitColor,
    t.outfitType,
    t.expression,
  ].join('|');
}

const BOARD_CACHE = new Map<number, WhoAmIBoard>();

export function clampBoardId(boardId: number): number {
  const n = Math.floor(boardId);
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > WHOAMI_TOTAL_BOARDS) return WHOAMI_TOTAL_BOARDS;
  return n;
}

export function getWhoAmIBoard(boardId: number): WhoAmIBoard {
  const id = clampBoardId(boardId);
  const cached = BOARD_CACHE.get(id);
  if (cached) return cached;

  const theme = WHOAMI_BOARD_THEMES[id - 1];
  const rng = mulberry32(id * 2654435761 + 1013904223);
  const usedFingerprints = new Set<string>();
  const characters: WhoAmICharacter[] = [];

  // İsim listesini her tahta için deterministik karıştır
  const names = [...TURKISH_FIRST_NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = names[i];
    names[i] = names[j];
    names[j] = tmp;
  }

  for (let idx = 0; idx < WHOAMI_CHARACTERS_PER_BOARD; idx += 1) {
    let traits = buildTraitsForSlot(theme, idx, rng);
    let attempts = 0;
    while (usedFingerprints.has(traitsFingerprint(traits)) && attempts < 14) {
      traits = buildTraitsForSlot(theme, idx + attempts + 1, rng);
      attempts += 1;
    }
    usedFingerprints.add(traitsFingerprint(traits));

    const slotId = idx + 1;
    characters.push({
      id: slotId,
      boardId: id,
      name: names[idx % names.length],
      labelCode: `T${id}-${String(slotId).padStart(2, '0')}`,
      bgColor: theme.cardBgPalette[idx % theme.cardBgPalette.length],
      traits,
    });
  }

  const board: WhoAmIBoard = { theme, characters };
  BOARD_CACHE.set(id, board);
  return board;
}

export function pickRandomBoardId(excludeBoardId?: number | null): number {
  const candidates: number[] = [];
  for (let i = 1; i <= WHOAMI_TOTAL_BOARDS; i += 1) {
    if (i !== excludeBoardId) candidates.push(i);
  }
  return candidates[Math.floor(Math.random() * candidates.length)] || 1;
}
