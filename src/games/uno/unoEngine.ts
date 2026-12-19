import type { UnoCard, UnoCardColor, UnoColor } from './types';

export interface UnoColorMeta {
  key: UnoColor;
  label: string;
  shortLetter: string; // Renk körlüğü harf desteği
  symbol: string; // Renk körlüğü şekil desteği
  hex: string;
  darkHex: string;
  textHex: string;
}

export const UNO_COLOR_META: Record<UnoColor, UnoColorMeta> = {
  red: {
    key: 'red',
    label: 'Kırmızı',
    shortLetter: 'K',
    symbol: '◆',
    hex: '#D72600',
    darkHex: '#A31B00',
    textHex: '#FFFFFF',
  },
  yellow: {
    key: 'yellow',
    label: 'Sarı',
    shortLetter: 'S',
    symbol: '▲',
    hex: '#ECD407',
    darkHex: '#C2A900',
    textHex: '#1D252C',
  },
  green: {
    key: 'green',
    label: 'Yeşil',
    shortLetter: 'Y',
    symbol: '●',
    hex: '#379711',
    darkHex: '#256D0A',
    textHex: '#FFFFFF',
  },
  blue: {
    key: 'blue',
    label: 'Mavi',
    shortLetter: 'M',
    symbol: '■',
    hex: '#0956BF',
    darkHex: '#063C87',
    textHex: '#FFFFFF',
  },
};

export const UNO_COLORS_ORDER: readonly UnoColor[] = ['red', 'yellow', 'green', 'blue'] as const;

export function getUnoColorIndicator(color: UnoCardColor | null | undefined): {
  label: string;
  symbol: string;
  letter: string;
  hex: string;
} {
  if (!color || color === 'wild') {
    return { label: 'Joker', symbol: '★', letter: 'J', hex: '#1C2229' };
  }
  const m = UNO_COLOR_META[color];
  return { label: m.label, symbol: m.symbol, letter: m.shortLetter, hex: m.hex };
}

/**
 * Klasik 108 kartlık UNO destesinin tamamını üretir:
 * - 4 renk x (1 adet 0 + 2'şer adet 1..9 + 2'şer adet Pas/Yön Değiştir/+2) = 100 kart
 * - 4 Renk Değiştir + 4 Dört Kart Çek = 8 joker
 * Toplam = 108 kart.
 */
export function createClassicUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  for (const color of UNO_COLORS_ORDER) {
    deck.push({ id: `${color}-0-a`, color, kind: 'number', value: 0 });
    for (let n = 1; n <= 9; n += 1) {
      deck.push({ id: `${color}-${n}-a`, color, kind: 'number', value: n });
      deck.push({ id: `${color}-${n}-b`, color, kind: 'number', value: n });
    }
    deck.push({ id: `${color}-skip-a`, color, kind: 'skip', value: null });
    deck.push({ id: `${color}-skip-b`, color, kind: 'skip', value: null });
    deck.push({ id: `${color}-reverse-a`, color, kind: 'reverse', value: null });
    deck.push({ id: `${color}-reverse-b`, color, kind: 'reverse', value: null });
    deck.push({ id: `${color}-draw2-a`, color, kind: 'draw2', value: null });
    deck.push({ id: `${color}-draw2-b`, color, kind: 'draw2', value: null });
  }
  for (let k = 1; k <= 4; k += 1) {
    deck.push({ id: `wild-${k}`, color: 'wild', kind: 'wild', value: null });
    deck.push({ id: `wild4-${k}`, color: 'wild', kind: 'wild4', value: null });
  }
  return deck;
}

function randomIntUnbiased(bound: number): number {
  if (bound <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / bound) * bound;
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % bound;
    }
  }
  return Math.floor(Math.random() * bound);
}

export function shuffleUnoCards<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomIntUnbiased(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function isUnoCardPlayable(
  card: UnoCard | null | undefined,
  topCard: UnoCard | null | undefined,
  activeColor: UnoColor | null | undefined
): boolean {
  if (!card || !topCard) return false;
  if (card.kind === 'wild' || card.kind === 'wild4') return true;
  if (activeColor && card.color === activeColor) return true;
  if (card.kind === 'number' && topCard.kind === 'number' && card.value === topCard.value) {
    return true;
  }
  if (card.kind !== 'number' && card.kind === topCard.kind) {
    return true;
  }
  return false;
}

/**
 * Dört Kart Çek (+4) hamlesinin klasik kurallara göre yasal olup olmadığını kontrol eder:
 * Oyuncunun elinde mevcut aktif renkle eşleşen başka kart VARSA yasadışıdır (blöf -> itiraz edilebilir).
 */
export function isWild4PlayIllegal(
  hand: readonly UnoCard[],
  wild4CardId: string,
  activeColor: UnoColor | null
): boolean {
  if (!activeColor) return false;
  return hand.some((c) => c.id !== wild4CardId && c.color === activeColor);
}

export function explainUnplayableCard(
  card: UnoCard,
  topCard: UnoCard | null,
  activeColor: UnoColor | null,
  drawnCardId: string | null
): string {
  if (drawnCardId && card.id !== drawnCardId) {
    return 'Kart çektikten sonra yalnızca yeni çektiğin kartı oynayabilir veya Pas Geç diyebilirsin.';
  }
  if (!topCard || !activeColor) {
    return 'Şu an kart oynanamıyor.';
  }
  const colorMeta = UNO_COLOR_META[activeColor];
  const topLabel = formatUnoCardName(topCard);
  return `${formatUnoCardName(card)} oynanamaz. Aktif renk ${colorMeta.label} (${colorMeta.symbol}) veya üstteki kart (${topLabel}) ile eşleşen bir kart ya da Joker seçmelisin.`;
}

/**
 * Standart UNO puanlaması:
 * - Sayı kartları (0..9): yüz değeri
 * - Pas / Yön Değiştir / 2 Kart Çek: 20 puan
 * - Renk Değiştir / Dört Kart Çek: 50 puan
 */
export function getUnoCardPoints(card: UnoCard): number {
  if (card.kind === 'number') return card.value ?? 0;
  if (card.kind === 'skip' || card.kind === 'reverse' || card.kind === 'draw2') return 20;
  if (card.kind === 'wild' || card.kind === 'wild4') return 50;
  return 0;
}

export function computeUnoHandPoints(cards: readonly UnoCard[]): number {
  let sum = 0;
  for (const c of cards) sum += getUnoCardPoints(c);
  return sum;
}

export function getNextTurnIndex(
  playerCount: number,
  currentIndex: number,
  direction: 1 | -1,
  steps = 1
): number {
  if (playerCount <= 0) return 0;
  return (((currentIndex + direction * steps) % playerCount) + playerCount) % playerCount;
}

/**
 * Çekme destesi bittiğinde en üstteki atılmış kartı koruyup kalan atılmış kartları karıştırır.
 */
export function replenishDrawPile(
  drawPile: readonly UnoCard[],
  discardPile: readonly UnoCard[]
): { drawPile: UnoCard[]; discardPile: UnoCard[]; reshuffled: boolean } {
  if (drawPile.length > 0 || discardPile.length <= 1) {
    return {
      drawPile: [...drawPile],
      discardPile: [...discardPile],
      reshuffled: false,
    };
  }
  const top = discardPile[discardPile.length - 1];
  const recycled = discardPile.slice(0, discardPile.length - 1);
  return {
    drawPile: shuffleUnoCards(recycled),
    discardPile: [top],
    reshuffled: true,
  };
}

export function formatUnoColorName(color: UnoColor | null | undefined): string {
  if (!color) return 'Belirsiz';
  return UNO_COLOR_META[color].label;
}

export function getUnoCardShortLabel(card: UnoCard): string {
  switch (card.kind) {
    case 'number':
      return String(card.value ?? 0);
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
  }
}

export function formatUnoCardName(card: UnoCard): string {
  const colorLabel =
    card.color === 'wild' ? '' : `${UNO_COLOR_META[card.color].label} `;
  switch (card.kind) {
    case 'number':
      return `${colorLabel}${card.value ?? 0}`;
    case 'skip':
      return `${colorLabel}Pas`;
    case 'reverse':
      return `${colorLabel}Yön Değiştir`;
    case 'draw2':
      return `${colorLabel}2 Kart Çek (+2)`;
    case 'wild':
      return 'Renk Değiştir';
    case 'wild4':
      return 'Dört Kart Çek (+4)';
  }
}

const COLOR_SORT_ORDER: Record<UnoCardColor, number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

const KIND_SORT_ORDER: Record<UnoCard['kind'], number> = {
  number: 0,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 20,
  wild4: 21,
};

export function sortUnoHand(cards: readonly UnoCard[]): UnoCard[] {
  return [...cards].sort((a, b) => {
    const cDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
    if (cDiff !== 0) return cDiff;
    const kDiff = KIND_SORT_ORDER[a.kind] - KIND_SORT_ORDER[b.kind];
    if (kDiff !== 0) return kDiff;
    return (a.value ?? 0) - (b.value ?? 0);
  });
}

export function sortUnoHandByValue(cards: readonly UnoCard[]): UnoCard[] {
  return [...cards].sort((a, b) => {
    const kDiff = KIND_SORT_ORDER[a.kind] - KIND_SORT_ORDER[b.kind];
    if (kDiff !== 0) return kDiff;
    const vDiff = (a.value ?? 0) - (b.value ?? 0);
    if (vDiff !== 0) return vDiff;
    return COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
  });
}
