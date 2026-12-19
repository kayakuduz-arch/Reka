import type {
  DrawCommand,
  DrawGuessWordOption,
} from './types';
import {
  DRAWGUESS_CATEGORIES,
  DRAWGUESS_CATEGORY_MAP,
  DRAWGUESS_DEFAULT_CATEGORY_IDS,
} from './wordbank';

/**
 * Türkçe karakter & büyük-küçük harf duyarlı tahmin normalizasyonu
 * Örn: "Şemsiye", "şemsiye", "ŞEMSİYE", "semsiye" -> "semsiye"
 */
export function normalizeTurkishGuess(raw: string): string {
  return (raw || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[âîû]/g, (ch) => (ch === 'â' ? 'a' : ch === 'î' ? 'i' : 'u'))
    .replace(/[éè]/g, 'e')
    .replace(/['’\-]/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (Math.abs(la - lb) > 3) return Math.abs(la - lb);

  const prev = new Array<number>(lb + 1);
  const curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j += 1) prev[j] = j;

  for (let i = 1; i <= la; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= lb; j += 1) prev[j] = curr[j];
  }
  return prev[lb];
}

export type GuessMatchResult = 'exact' | 'typo_ok' | 'close' | 'wrong';

/**
 * Kontrollü yazım hatası toleransı:
 *  - Tam eşleşme (Türkçe normalizasyon sonrası) -> 'exact'
 *  - 5–8 karakter: 1 harf yazım hatası -> 'typo_ok'
 *  - 9+ karakter: 2 harf yazım hatası -> 'typo_ok'
 *  - Kısa kelimelerde (<=4) yanlış eşleşmeyi önlemek için yalnızca tam eşleşme kabul edilir!
 */
export function evaluateTurkishGuess(guess: string, target: string): GuessMatchResult {
  const g = normalizeTurkishGuess(guess);
  const t = normalizeTurkishGuess(target);
  if (!g || !t) return 'wrong';
  if (g === t) return 'exact';

  const dist = levenshteinDistance(g, t);
  const len = t.length;

  if (len >= 5 && len <= 8 && dist <= 1) return 'typo_ok';
  if (len >= 9 && dist <= 2) return 'typo_ok';

  if (
    (len === 4 && dist === 1) ||
    (len >= 5 && len <= 8 && dist === 2) ||
    (len >= 9 && dist === 3)
  ) {
    return 'close';
  }
  return 'wrong';
}

export function maskSecretWord(word: string): string {
  let out = '';
  for (const ch of word) {
    if (ch === ' ' || ch === '-' || ch === '’' || ch === "'" || ch === '.') {
      out += ch;
    } else {
      out += '_';
    }
  }
  return out;
}

export function revealOneMaskLetter(word: string, currentMask: string): string {
  const chars = Array.from(word);
  const maskChars = Array.from(currentMask || maskSecretWord(word));
  const hiddenIndices: number[] = [];
  for (let i = 0; i < chars.length; i += 1) {
    if (maskChars[i] === '_') hiddenIndices.push(i);
  }
  if (hiddenIndices.length <= 2) return maskChars.join('');
  const pick = hiddenIndices[Math.floor(Math.random() * hiddenIndices.length)];
  maskChars[pick] = chars[pick];
  return maskChars.join('');
}

/**
 * Seçili kategorilerden odada henüz çıkmamış 2 benzersiz kelime seçeneği üretir.
 */
export function pickTwoWordOptions(
  selectedCategoryIds: readonly string[],
  usedWords: readonly string[]
): [DrawGuessWordOption, DrawGuessWordOption] {
  const validIds = selectedCategoryIds.filter((id) => DRAWGUESS_CATEGORY_MAP.has(id));
  const poolIds = validIds.length > 0 ? validIds : DRAWGUESS_DEFAULT_CATEGORY_IDS;

  const usedSet = new Set(usedWords.map((w) => normalizeTurkishGuess(w)));

  const candidates: DrawGuessWordOption[] = [];
  for (const cid of poolIds) {
    const cat = DRAWGUESS_CATEGORY_MAP.get(cid);
    if (!cat) continue;
    for (const w of cat.words) {
      if (!usedSet.has(normalizeTurkishGuess(w))) {
        candidates.push({ word: w, categoryId: cat.id });
      }
    }
  }

  // Tüm kelimeler kullanıldıysa seçili kategorilerin tamamından taze havuz aç
  const activePool: DrawGuessWordOption[] =
    candidates.length >= 2
      ? candidates
      : poolIds.flatMap((cid) => {
          const cat = DRAWGUESS_CATEGORY_MAP.get(cid) || DRAWGUESS_CATEGORIES[0];
          return cat.words.map((word) => ({ word, categoryId: cat.id }));
        });

  const idx1 = Math.floor(Math.random() * activePool.length);
  const first = activePool[idx1];

  // İkinci kelime mutlaka farklı olsun
  let second = activePool[(idx1 + 1) % activePool.length];
  for (let tries = 0; tries < 24; tries += 1) {
    const idx2 = Math.floor(Math.random() * activePool.length);
    const cand = activePool[idx2];
    if (normalizeTurkishGuess(cand.word) !== normalizeTurkishGuess(first.word)) {
      second = cand;
      break;
    }
  }

  return [first, second];
}

/**
 * Hız ve tahmin sırasına göre puan hesaplama:
 *  - 1. doğru tahmin: 100 puana kadar
 *  - 2. doğru tahmin: 90 puana kadar
 *  - 3. doğru tahmin: 80 puana kadar
 *  - Sonrakiler sırayla azalarak min 20 puan
 */
export function computeGuesserPoints(
  alreadyGuessedCount: number,
  remainingSeconds: number,
  totalDrawSeconds: number
): number {
  const ratio = Math.max(0, Math.min(1, remainingSeconds / Math.max(1, totalDrawSeconds)));
  const cap = Math.max(40, 100 - alreadyGuessedCount * 10);
  return Math.max(20, Math.round(cap * (0.62 + 0.38 * ratio)));
}

export const DRAWER_POINTS_PER_GUESS = 20;

/**
 * Pratik modda bot çizerken eğlenceli canlı taslak adımları üretir (canvas üzerinde adım adım çizilir!)
 */
export function buildBotSketchCommands(seedWord: string): DrawCommand[] {
  let h = 0;
  for (let i = 0; i < seedWord.length; i += 1) {
    h = (h * 31 + seedWord.charCodeAt(i)) >>> 0;
  }
  const primary = ['#1e3a8a', '#dc2626', '#16a34a', '#9333ea', '#ea580c'][h % 5];
  const accent = ['#facc15', '#38bdf8', '#f472b6', '#22c55e', '#f97316'][(h >>> 3) % 5];

  return [
    {
      id: `bot-c1-${h}`,
      kind: 'shape',
      tool: 'circle',
      color: primary,
      size: 7,
      x1: 0.34,
      y1: 0.24,
      x2: 0.66,
      y2: 0.72,
    },
    {
      id: `bot-c2-${h}`,
      kind: 'shape',
      tool: 'rect',
      color: accent,
      size: 6,
      x1: 0.4,
      y1: 0.36,
      x2: 0.6,
      y2: 0.56,
    },
    {
      id: `bot-c3-${h}`,
      kind: 'shape',
      tool: 'line',
      color: '#0f172a',
      size: 6,
      x1: 0.25,
      y1: 0.78,
      x2: 0.75,
      y2: 0.78,
    },
    {
      id: `bot-c4-${h}`,
      kind: 'stroke',
      tool: 'pen',
      color: primary,
      size: 7,
      points: [
        [0.42, 0.22],
        [0.48, 0.14],
        [0.54, 0.15],
        [0.59, 0.22],
      ],
    },
  ];
}
