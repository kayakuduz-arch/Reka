import type { DrawGuessCategoryMeta } from '../types';
import { WORD_BANK_PART_1 } from './part1_animals_nature';
import { WORD_BANK_PART_2 } from './part2_food_home';
import { WORD_BANK_PART_3 } from './part3_life_city';
import { WORD_BANK_PART_4 } from './part4_tech_pop';
import { WORD_BANK_PART_5 } from './part5_fandoms';
import { WORD_BANK_PART_6 } from './part6_anime_fandoms';

/**
 * REKA – ÇİZ VE TAHMİN: 70 KATEGORİ, 4.500+ ÖZENLE SEÇİLMİŞ DOĞRUDAN VE ÇİZİLEBİLİR KELİME
 * (50 temel konu + 20 anime & büyük fandom evreni)
 */
export const DRAWGUESS_CATEGORIES: readonly DrawGuessCategoryMeta[] = [
  ...WORD_BANK_PART_1,
  ...WORD_BANK_PART_2,
  ...WORD_BANK_PART_3,
  ...WORD_BANK_PART_4,
  ...WORD_BANK_PART_5,
  ...WORD_BANK_PART_6,
];

export const DRAWGUESS_CATEGORY_MAP = new Map<string, DrawGuessCategoryMeta>(
  DRAWGUESS_CATEGORIES.map((cat) => [cat.id, cat])
);

export const DRAWGUESS_ALL_CATEGORY_IDS: string[] = DRAWGUESS_CATEGORIES.map((c) => c.id);

export const DRAWGUESS_DEFAULT_CATEGORY_IDS: string[] = [
  'genel',
  'hayvanlar',
  'yemekler',
  'meslekler',
  'sporlar',
  'tasitlar',
  'meyveler',
  'minecraft',
  'pokemon',
  'anime_evrenleri',
];

export function getDrawGuessCategory(id: string | null | undefined): DrawGuessCategoryMeta {
  if (id && DRAWGUESS_CATEGORY_MAP.has(id)) {
    return DRAWGUESS_CATEGORY_MAP.get(id)!;
  }
  return DRAWGUESS_CATEGORIES[0];
}

export function getTotalDrawGuessWordCount(): number {
  return DRAWGUESS_CATEGORIES.reduce((sum, c) => sum + c.words.length, 0);
}
