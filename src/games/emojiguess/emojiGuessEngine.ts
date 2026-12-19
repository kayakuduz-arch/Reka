import type { EmojiGuessDifficultyFilter, EmojiGuessWordEntry } from './types';
import { loadEmojiWordsForCategories } from './wordbank/manifest';

export function normalizeTurkishEmojiGuess(input: string): string {
  return (input || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getPointsForGuessRank(rank: number): number {
  if (rank === 1) return 100;
  if (rank === 2) return 80;
  if (rank === 3) return 60;
  return 40;
}

export async function pickFallbackEmojiWord(
  categoryIds: string[],
  difficulty: EmojiGuessDifficultyFilter,
  usedWordIds: string[] = []
): Promise<EmojiGuessWordEntry> {
  const pool = await loadEmojiWordsForCategories(
    categoryIds.length > 0 ? categoryIds : ['genel', 'hayvanlar', 'yemekler']
  );
  const diffFiltered =
    difficulty === 'all' ? pool : pool.filter((w) => w.difficulty === difficulty);
  const base = diffFiltered.length > 0 ? diffFiltered : pool;
  const used = new Set(usedWordIds);
  const fresh = base.filter((w) => !used.has(w.id));
  const candidates = fresh.length > 0 ? fresh : base;
  if (candidates.length === 0) {
    return {
      id: 'eg_fallback_spiderman',
      word: 'Örümcek Adam',
      categoryId: 'super_kahramanlar',
      difficulty: 'easy',
    };
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}
