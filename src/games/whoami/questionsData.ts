import { getWhoAmIBoard } from './boardsData';
import {
  WHOAMI_QUESTIONS_PER_BOARD,
  type WhoAmICharacter,
  type WhoAmIQuestion,
  type WhoAmIQuestionCategory,
} from './types';

export interface WhoAmIQuestionCategoryMeta {
  id: WhoAmIQuestionCategory;
  label: string;
  emoji: string;
}

export const WHOAMI_QUESTION_CATEGORIES: readonly WhoAmIQuestionCategoryMeta[] = [
  { id: 'age_general', label: 'Yaş ve Genel', emoji: '👤' },
  { id: 'hair', label: 'Saç', emoji: '💇' },
  { id: 'face', label: 'Yüz', emoji: '😊' },
  { id: 'accessories', label: 'Aksesuar', emoji: '🕶️' },
  { id: 'outfit', label: 'Kıyafet', emoji: '👕' },
  { id: 'other', label: 'Diğer', emoji: '✨' },
];

interface QuestionTemplate {
  id: string;
  category: WhoAmIQuestionCategory;
  text: string;
  matches: (c: WhoAmICharacter) => boolean;
}

const UNNATURAL_HAIR = new Set(['blue', 'purple', 'pink', 'green']);

function countAccessories(c: WhoAmICharacter): number {
  let n = 0;
  if (c.traits.eyewear !== 'none') n += 1;
  if (c.traits.headwear !== 'none') n += 1;
  if (c.traits.hasHeadphones) n += 1;
  if (c.traits.hasEarrings) n += 1;
  if (c.traits.hasNeckAccessory) n += 1;
  if (c.traits.hasHairAccessory) n += 1;
  return n;
}

/**
 * Tekrarsız, anlamca ayrışmış, doğrudan karakter adı sormayan 76 şablon havuzu.
 * Her tahta için yalnızca o tahtadaki 60 karakterde EN AZ 1 ve EN FAZLA 59 eşleşmesi olan
 * sorular seçilip tam 60 soru olarak sıralanır (0 eşleşen gereksiz soru ASLA çıkmaz!).
 */
const QUESTION_BANK: readonly QuestionTemplate[] = [
  // ── YAŞ VE GENEL ──
  { id: 'q_age_child', category: 'age_general', text: 'Karakterin çocuk mu?', matches: (c) => c.traits.ageGroup === 'child' },
  { id: 'q_age_teen', category: 'age_general', text: 'Karakterin genç görünüyor mu?', matches: (c) => c.traits.ageGroup === 'teen' },
  { id: 'q_age_adult', category: 'age_general', text: 'Karakterin yetişkin mi?', matches: (c) => c.traits.ageGroup === 'adult' },
  { id: 'q_age_elder', category: 'age_general', text: 'Karakterin yaşlı görünüyor mu?', matches: (c) => c.traits.ageGroup === 'elder' },
  { id: 'q_young_overall', category: 'age_general', text: 'Karakter diğerlerinden belirgin şekilde genç mi?', matches: (c) => c.traits.ageGroup === 'child' || c.traits.ageGroup === 'teen' },
  { id: 'q_head_has_item', category: 'age_general', text: 'Karakterin başında bir şey var mı?', matches: (c) => c.traits.headwear !== 'none' || c.traits.hasHairAccessory },
  { id: 'q_face_part_covered', category: 'age_general', text: 'Karakterin yüzünün bir kısmı kapalı mı?', matches: (c) => c.traits.hasFaceCover || c.traits.eyewear === 'sunglasses' },
  { id: 'q_unnatural_hair', category: 'age_general', text: 'Karakterin saç rengi doğal olmayan bir renk mi?', matches: (c) => UNNATURAL_HAIR.has(c.traits.hairColor) },
  { id: 'q_multi_acc', category: 'age_general', text: 'Karakterin üzerinde birden fazla aksesuar var mı?', matches: (c) => countAccessories(c) >= 2 },
  { id: 'q_no_acc', category: 'age_general', text: 'Karakter hiç aksesuar kullanmıyor mu?', matches: (c) => countAccessories(c) === 0 },
  { id: 'q_light_skin', category: 'age_general', text: 'Karakterin ten rengi açık tonlarda mı?', matches: (c) => c.traits.skinTone === '#fde2cc' || c.traits.skinTone === '#f6cca9' },

  // ── SAÇ ──
  { id: 'q_hair_long', category: 'hair', text: 'Saçı uzun mu?', matches: (c) => c.traits.hairLength === 'long' },
  { id: 'q_hair_short', category: 'hair', text: 'Saçı kısa mı?', matches: (c) => c.traits.hairLength === 'short' },
  { id: 'q_hair_medium', category: 'hair', text: 'Saçı orta uzunlukta mı?', matches: (c) => c.traits.hairLength === 'medium' },
  { id: 'q_hair_bald', category: 'hair', text: 'Karakter kel mi?', matches: (c) => c.traits.hairLength === 'bald' },
  { id: 'q_hair_curly', category: 'hair', text: 'Saçı kıvırcık mı?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairStyle === 'curly' },
  { id: 'q_hair_straight', category: 'hair', text: 'Saçı düz mü?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairStyle === 'straight' },
  { id: 'q_hair_wavy', category: 'hair', text: 'Saçı dalgalı mı?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairStyle === 'wavy' },
  { id: 'q_hair_spiky', category: 'hair', text: 'Saçı dik/dağınık modelde mi?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairStyle === 'spiky' },
  { id: 'q_hair_tied', category: 'hair', text: 'Saçı toplu (atkuyruğu veya topuz) mu?', matches: (c) => c.traits.hairLength !== 'bald' && (c.traits.hairStyle === 'ponytail' || c.traits.hairStyle === 'bun') },
  { id: 'q_hair_black', category: 'hair', text: 'Saçı siyah mı?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairColor === 'black' },
  { id: 'q_hair_brown', category: 'hair', text: 'Saçı kahverengi mi?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairColor === 'brown' },
  { id: 'q_hair_blonde', category: 'hair', text: 'Saçı sarı mı?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairColor === 'blonde' },
  { id: 'q_hair_red', category: 'hair', text: 'Saçı kızıl mı?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairColor === 'red' },
  { id: 'q_hair_white', category: 'hair', text: 'Saçı beyaz mı?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.hairColor === 'white' },
  { id: 'q_hair_highlight', category: 'hair', text: 'Saçında renkli bir bölüm var mı?', matches: (c) => c.traits.hasHairHighlight },
  { id: 'q_hair_fully_visible', category: 'hair', text: 'Saçları tamamen görünür mü?', matches: (c) => c.traits.hairLength !== 'bald' && c.traits.headwear === 'none' },
  { id: 'q_hair_under_hat', category: 'hair', text: 'Saçının büyük kısmı şapka veya kapüşon altında mı?', matches: (c) => c.traits.headwear === 'beanie' || c.traits.headwear === 'hood' || c.traits.headwear === 'hat' },

  // ── YÜZ ──
  { id: 'q_beard', category: 'face', text: 'Sakalı var mı?', matches: (c) => c.traits.hasBeard },
  { id: 'q_mustache', category: 'face', text: 'Bıyığı var mı?', matches: (c) => c.traits.hasMustache },
  { id: 'q_facial_hair_any', category: 'face', text: 'Sakal veya bıyıktan en az biri var mı?', matches: (c) => c.traits.hasBeard || c.traits.hasMustache },
  { id: 'q_freckles', category: 'face', text: 'Yüzünde çil veya belirgin bir işaret var mı?', matches: (c) => c.traits.hasFrecklesOrMark },
  { id: 'q_face_round', category: 'face', text: 'Yüzü yuvarlak mı?', matches: (c) => c.traits.faceShape === 'round' },
  { id: 'q_face_angular', category: 'face', text: 'Yüz hatları köşeli mi?', matches: (c) => c.traits.faceShape === 'angular' },
  { id: 'q_makeup', category: 'face', text: 'Yüzünde makyaj benzeri detay var mı?', matches: (c) => c.traits.hasMakeup },
  { id: 'q_rosy_cheeks', category: 'face', text: 'Yanakları pembe/allıklı mı?', matches: (c) => c.traits.hasRosyCheeks },
  { id: 'q_smile', category: 'face', text: 'Karakter gülümsüyor mu?', matches: (c) => c.traits.expression === 'smile' },
  { id: 'q_serious', category: 'face', text: 'Karakter ciddi bir ifadeye mi sahip?', matches: (c) => c.traits.expression === 'serious' },
  { id: 'q_wink', category: 'face', text: 'Karakter göz kırpıyor mu?', matches: (c) => c.traits.expression === 'wink' },
  { id: 'q_eyes_visible', category: 'face', text: 'Gözleri tamamen görünüyor mu?', matches: (c) => c.traits.eyewear !== 'sunglasses' },
  { id: 'q_eye_blue', category: 'face', text: 'Gözleri mavi mi?', matches: (c) => c.traits.eyewear !== 'sunglasses' && c.traits.eyeColor === 'blue' },
  { id: 'q_eye_green', category: 'face', text: 'Gözleri yeşil mi?', matches: (c) => c.traits.eyewear !== 'sunglasses' && c.traits.eyeColor === 'green' },

  // ── AKSESUAR ──
  { id: 'q_glasses', category: 'accessories', text: 'Gözlük takıyor mu?', matches: (c) => c.traits.eyewear === 'glasses' },
  { id: 'q_sunglasses', category: 'accessories', text: 'Güneş gözlüğü takıyor mu?', matches: (c) => c.traits.eyewear === 'sunglasses' },
  { id: 'q_eyewear_any', category: 'accessories', text: 'Herhangi bir tür gözlük takıyor mu?', matches: (c) => c.traits.eyewear !== 'none' },
  { id: 'q_hat', category: 'accessories', text: 'Şapka veya kep takıyor mu?', matches: (c) => c.traits.headwear === 'hat' || c.traits.headwear === 'cap' },
  { id: 'q_beanie', category: 'accessories', text: 'Bere takıyor mu?', matches: (c) => c.traits.headwear === 'beanie' },
  { id: 'q_crown', category: 'accessories', text: 'Taç veya taç benzeri başlık takıyor mu?', matches: (c) => c.traits.headwear === 'crown' },
  { id: 'q_headband', category: 'accessories', text: 'Saç bandı takıyor mu?', matches: (c) => c.traits.headwear === 'headband' },
  { id: 'q_headphones', category: 'accessories', text: 'Kulaklık takıyor mu?', matches: (c) => c.traits.hasHeadphones },
  { id: 'q_earrings', category: 'accessories', text: 'Küpe takıyor mu?', matches: (c) => c.traits.hasEarrings },
  { id: 'q_neck_acc', category: 'accessories', text: 'Boynunda kolye, atkı veya aksesuar var mı?', matches: (c) => c.traits.hasNeckAccessory },
  { id: 'q_hair_acc', category: 'accessories', text: 'Saçında toka veya aksesuar bulunuyor mu?', matches: (c) => c.traits.hasHairAccessory },
  { id: 'q_face_mask', category: 'accessories', text: 'Maske veya yüz örtüsü takıyor mu?', matches: (c) => c.traits.hasFaceCover },

  // ── KIYAFET ──
  { id: 'q_outfit_dark', category: 'outfit', text: 'Üst kıyafeti koyu renkli mi?', matches: (c) => c.traits.outfitTone === 'dark' },
  { id: 'q_outfit_light', category: 'outfit', text: 'Üst kıyafeti açık renkli mi?', matches: (c) => c.traits.outfitTone === 'light' },
  { id: 'q_outfit_red', category: 'outfit', text: 'Kıyafetinde kırmızı bulunuyor mu?', matches: (c) => c.traits.outfitColor === 'red' },
  { id: 'q_outfit_blue', category: 'outfit', text: 'Kıyafetinde mavi veya lacivert bulunuyor mu?', matches: (c) => c.traits.outfitColor === 'blue' || c.traits.outfitColor === 'navy' },
  { id: 'q_outfit_green', category: 'outfit', text: 'Kıyafetinde yeşil bulunuyor mu?', matches: (c) => c.traits.outfitColor === 'green' },
  { id: 'q_outfit_yellow', category: 'outfit', text: 'Kıyafetinde sarı veya turuncu bulunuyor mu?', matches: (c) => c.traits.outfitColor === 'yellow' || c.traits.outfitColor === 'orange' },
  { id: 'q_outfit_purple', category: 'outfit', text: 'Kıyafetinde mor bulunuyor mu?', matches: (c) => c.traits.outfitColor === 'purple' },
  { id: 'q_outfit_white', category: 'outfit', text: 'Kıyafetinde beyaz ağırlıklı mı?', matches: (c) => c.traits.outfitColor === 'white' },
  { id: 'q_outfit_black', category: 'outfit', text: 'Kıyafeti siyah mı?', matches: (c) => c.traits.outfitColor === 'black' },
  { id: 'q_hoodie', category: 'outfit', text: 'Kapüşonlu bir kıyafet giyiyor mu?', matches: (c) => c.traits.outfitType === 'hoodie' || c.traits.headwear === 'hood' },
  { id: 'q_jacket', category: 'outfit', text: 'Ceket giyiyor mu?', matches: (c) => c.traits.outfitType === 'jacket' },
  { id: 'q_uniform', category: 'outfit', text: 'Üniforma benzeri bir kıyafet giyiyor mu?', matches: (c) => c.traits.outfitType === 'uniform' || c.traits.outfitType === 'medical' },
  { id: 'q_formal', category: 'outfit', text: 'Resmi bir kıyafet mi giyiyor?', matches: (c) => c.traits.outfitType === 'formal' },

  // ── DİĞER / TEMATİK ──
  { id: 'q_theme_sport', category: 'other', text: 'Karakter sporcu gibi görünüyor mu?', matches: (c) => c.traits.outfitType === 'sport' || c.traits.headwear === 'headband' },
  { id: 'q_theme_medical', category: 'other', text: 'Karakter sağlık çalışanı gibi görünüyor mu?', matches: (c) => c.traits.outfitType === 'medical' },
  { id: 'q_theme_student', category: 'other', text: 'Karakter öğrenci kıyafeti mi giyiyor?', matches: (c) => c.traits.outfitType === 'student' },
  { id: 'q_theme_fantasy', category: 'other', text: 'Karakter fantastik bir görünüme mi sahip?', matches: (c) => c.traits.isFantasyLike },
  { id: 'q_theme_winter', category: 'other', text: 'Karakter kışlık kalın kıyafet mi giyiyor?', matches: (c) => c.traits.outfitType === 'winter' || c.traits.headwear === 'beanie' },
  { id: 'q_theme_summer', category: 'other', text: 'Karakter yazlık/tatil tarzında mı?', matches: (c) => c.traits.outfitType === 'summer' || c.traits.eyewear === 'sunglasses' },
  { id: 'q_surprised', category: 'other', text: 'Karakter şaşkın bir ifadeye mi sahip?', matches: (c) => c.traits.expression === 'surprised' },
  { id: 'q_warm_outfit', category: 'other', text: 'Kıyafeti sıcak renk tonlarında (kırmızı, sarı, turuncu) mı?', matches: (c) => c.traits.outfitColor === 'red' || c.traits.outfitColor === 'yellow' || c.traits.outfitColor === 'orange' },
  { id: 'q_cool_outfit', category: 'other', text: 'Kıyafeti soğuk renk tonlarında (mavi, yeşil, mor) mı?', matches: (c) => c.traits.outfitColor === 'blue' || c.traits.outfitColor === 'navy' || c.traits.outfitColor === 'green' || c.traits.outfitColor === 'purple' },
];

const QUESTIONS_CACHE = new Map<number, WhoAmIQuestion[]>();

/**
 * Her tahta (1..30) için o tahtadaki 60 karaktere özel, sıfır gereksiz tekrar ve sıfır 0-eşleşme
 * garantili tam 60 Evet/Hayır sorusu üretir!
 */
export function getQuestionsForBoard(boardId: number): WhoAmIQuestion[] {
  const board = getWhoAmIBoard(boardId);
  const cached = QUESTIONS_CACHE.get(board.theme.id);
  if (cached) return cached;

  const chars = board.characters;
  const scored: Array<{ tpl: QuestionTemplate; balanceScore: number }> = [];

  for (const tpl of QUESTION_BANK) {
    let matchesCount = 0;
    for (const ch of chars) {
      if (tpl.matches(ch)) matchesCount += 1;
    }
    // KURAL: Tahtada hiçbir karakterde olmayan (0) veya tümünde olan (60) soru ASLA gösterilmez!
    if (matchesCount === 0 || matchesCount === chars.length) continue;

    // 30/60 bölünmesine yakın olan sorular daha bilgilendirici, artı tahtaya özgü deterministik sıra varyasyonu
    const distFromHalf = Math.abs(matchesCount - chars.length / 2);
    const boardTieBreak = ((board.theme.id * 31 + tpl.id.length * 17) % 13) * 0.08;
    scored.push({ tpl, balanceScore: distFromHalf + boardTieBreak });
  }

  // En yüksek bilgi kazandıran 60 soruyu seç
  scored.sort((a, b) => a.balanceScore - b.balanceScore);
  const picked = scored.slice(0, WHOAMI_QUESTIONS_PER_BOARD).map((x) => x.tpl);

  // Kategori düzeninde temiz sırala
  const catOrder: Record<WhoAmIQuestionCategory, number> = {
    age_general: 0,
    hair: 1,
    face: 2,
    accessories: 3,
    outfit: 4,
    other: 5,
  };
  picked.sort((a, b) => catOrder[a.category] - catOrder[b.category]);

  const result: WhoAmIQuestion[] = picked.map((tpl, idx) => ({
    id: tpl.id,
    index: idx + 1,
    category: tpl.category,
    text: tpl.text,
    matches: tpl.matches,
  }));

  QUESTIONS_CACHE.set(board.theme.id, result);
  return result;
}

export function findBoardQuestion(boardId: number, questionId: string): WhoAmIQuestion | undefined {
  return getQuestionsForBoard(boardId).find((q) => q.id === questionId);
}
