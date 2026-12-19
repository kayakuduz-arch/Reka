/**
 * Reka Adam Asmaca 3D — 20 Konu (Tema) Kataloğu ve Tembel (Lazy) Kelime Havuzu Yükleyicisi
 *
 * Her konu tam 3.000 benzersiz Türkçe kelime/terim içerir (20 × 3.000 = 60.000 kelime).
 * Dinamik import sayesinde ana uygulama paketini büyütmez; yalnızca seçilen konunun
 * ~50 KB'lık sözlüğü milisaniyeler içinde yüklenir ve bellekte önbelleğe alınır.
 */

export type HangmanTopicId =
  | 'hayvanlar'
  | 'ulkeler_sehirler'
  | 'yemekler_mutfak'
  | 'spor_oyunlar'
  | 'bilim_teknoloji'
  | 'uzay_astronomi'
  | 'tarih_medeniyet'
  | 'sinema_dizi'
  | 'muzik_enstruman'
  | 'doga_cografya'
  | 'bitkiler_cicekler'
  | 'meslekler_kariyer'
  | 'edebiyat_sanat'
  | 'saglik_insan'
  | 'ulasim_araclar'
  | 'ev_esya_giyim'
  | 'mitoloji_fantastik'
  | 'ekonomi_finans'
  | 'gunluk_kelimeler'
  | 'genel_kultur';

export interface HangmanTopicMeta {
  id: HangmanTopicId;
  name: string;
  emoji: string;
  shortDesc: string;
  accentColor: string;
  wordCount: number;
}

export const WORDS_PER_TOPIC = 216;
export const HANGMAN_TOTAL_WORD_COUNT = 4325;

export const HANGMAN_TOPICS: readonly HangmanTopicMeta[] = [
  {
    id: 'hayvanlar',
    name: 'Hayvanlar',
    emoji: '🐾',
    shortDesc: 'Memeliler, kuşlar, deniz canlıları ve doğa türleri',
    accentColor: '#d97706',
    wordCount: 261,
  },
  {
    id: 'ulkeler_sehirler',
    name: 'Ülkeler ve Şehirler',
    emoji: '🌍',
    shortDesc: '81 il, ilçeler, dünya ülkeleri ve başkentler',
    accentColor: '#0284c7',
    wordCount: 560,
  },
  {
    id: 'yemekler_mutfak',
    name: 'Yemekler ve Mutfak',
    emoji: '🍲',
    shortDesc: 'Türk mutfağı, yöresel lezzetler, tatlılar ve dünya yemekleri',
    accentColor: '#ea580c',
    wordCount: 236,
  },
  {
    id: 'spor_oyunlar',
    name: 'Spor ve Oyunlar',
    emoji: '⚽',
    shortDesc: 'Olimpik branşlar, terimler, turnuvalar ve masa oyunları',
    accentColor: '#16a34a',
    wordCount: 227,
  },
  {
    id: 'bilim_teknoloji',
    name: 'Bilim ve Teknoloji',
    emoji: '🔬',
    shortDesc: 'Fizik, kimya, yapay zeka, yazılım ve mühendislik',
    accentColor: '#2563eb',
    wordCount: 160,
  },
  {
    id: 'uzay_astronomi',
    name: 'Uzay ve Astronomi',
    emoji: '🚀',
    shortDesc: 'Gezegenler, yıldızlar, galaksiler ve uzay görevleri',
    accentColor: '#4f46e5',
    wordCount: 132,
  },
  {
    id: 'tarih_medeniyet',
    name: 'Tarih ve Medeniyet',
    emoji: '🏛️',
    shortDesc: 'İmparatorluklar, antik kentler, çağlar ve zaferler',
    accentColor: '#b45309',
    wordCount: 196,
  },
  {
    id: 'sinema_dizi',
    name: 'Sinema ve Dizi',
    emoji: '🎬',
    shortDesc: 'Film türleri, çekim teknikleri, ödüller ve sahne sanatı',
    accentColor: '#dc2626',
    wordCount: 152,
  },
  {
    id: 'muzik_enstruman',
    name: 'Müzik ve Enstrümanlar',
    emoji: '🎵',
    shortDesc: 'Türk ve dünya çalgıları, makamlar, türler ve armoni',
    accentColor: '#9333ea',
    wordCount: 204,
  },
  {
    id: 'doga_cografya',
    name: 'Doğa ve Coğrafya',
    emoji: '🏔️',
    shortDesc: 'Dağlar, nehirler, şelaleler, iklim ve doğa olayları',
    accentColor: '#059669',
    wordCount: 202,
  },
  {
    id: 'bitkiler_cicekler',
    name: 'Bitkiler ve Çiçekler',
    emoji: '🌿',
    shortDesc: 'Çiçekler, ağaçlar, meyveler, şifalı otlar ve baharatlar',
    accentColor: '#15803d',
    wordCount: 208,
  },
  {
    id: 'meslekler_kariyer',
    name: 'Meslekler ve Kariyer',
    emoji: '👷',
    shortDesc: 'Geleneksel zanaatlar, sağlık, mühendislik ve modern kariyerler',
    accentColor: '#0f766e',
    wordCount: 197,
  },
  {
    id: 'edebiyat_sanat',
    name: 'Edebiyat ve Sanat',
    emoji: '🎨',
    shortDesc: 'Şiir, roman, resim, heykel, ebru ve geleneksel sanatlar',
    accentColor: '#be185d',
    wordCount: 195,
  },
  {
    id: 'saglik_insan',
    name: 'Sağlık ve İnsan Vücudu',
    emoji: '🫀',
    shortDesc: 'Organlar, anatomi, beslenme, tıp dalları ve sağlıklı yaşam',
    accentColor: '#e11d48',
    wordCount: 210,
  },
  {
    id: 'ulasim_araclar',
    name: 'Ulaşım ve Araçlar',
    emoji: '🚂',
    shortDesc: 'Kara, deniz, hava ve demiryolu araçları ile parçaları',
    accentColor: '#0369a1',
    wordCount: 172,
  },
  {
    id: 'ev_esya_giyim',
    name: 'Ev, Eşya ve Giyim',
    emoji: '🏠',
    shortDesc: 'Mobilya, mutfak gereçleri, tekstil ve giyim modası',
    accentColor: '#a16207',
    wordCount: 222,
  },
  {
    id: 'mitoloji_fantastik',
    name: 'Mitoloji ve Fantastik',
    emoji: '🐉',
    shortDesc: 'Türk ve dünya mitolojisi, efsanevi yaratıklar ve destanlar',
    accentColor: '#7c3aed',
    wordCount: 167,
  },
  {
    id: 'ekonomi_finans',
    name: 'Ekonomi ve Finans',
    emoji: '💰',
    shortDesc: 'Borsa, yatırım, ticaret, bankacılık ve girişimcilik',
    accentColor: '#ca8a04',
    wordCount: 171,
  },
  {
    id: 'gunluk_kelimeler',
    name: 'Türkçe Kelimeler',
    emoji: '📚',
    shortDesc: 'Değerler, duygular, erdemler ve güzel Türkçe ifadeler',
    accentColor: '#c2410c',
    wordCount: 214,
  },
  {
    id: 'genel_kultur',
    name: 'Genel Kültür & Fandomlar',
    emoji: '💡',
    shortDesc: 'Keşifler, kültür mirası, anime, oyun ve popüler karakterler',
    accentColor: '#d97706',
    wordCount: 239,
  },
] as const;

export const HANGMAN_TOPIC_MAP: Record<HangmanTopicId, HangmanTopicMeta> = HANGMAN_TOPICS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<HangmanTopicId, HangmanTopicMeta>
);

const topicLoaderMap: Record<HangmanTopicId, () => Promise<{ default: string[] }>> = {
  hayvanlar: () => import('./wordbank/hayvanlar.json'),
  ulkeler_sehirler: () => import('./wordbank/ulkeler_sehirler.json'),
  yemekler_mutfak: () => import('./wordbank/yemekler_mutfak.json'),
  spor_oyunlar: () => import('./wordbank/spor_oyunlar.json'),
  bilim_teknoloji: () => import('./wordbank/bilim_teknoloji.json'),
  uzay_astronomi: () => import('./wordbank/uzay_astronomi.json'),
  tarih_medeniyet: () => import('./wordbank/tarih_medeniyet.json'),
  sinema_dizi: () => import('./wordbank/sinema_dizi.json'),
  muzik_enstruman: () => import('./wordbank/muzik_enstruman.json'),
  doga_cografya: () => import('./wordbank/doga_cografya.json'),
  bitkiler_cicekler: () => import('./wordbank/bitkiler_cicekler.json'),
  meslekler_kariyer: () => import('./wordbank/meslekler_kariyer.json'),
  edebiyat_sanat: () => import('./wordbank/edebiyat_sanat.json'),
  saglik_insan: () => import('./wordbank/saglik_insan.json'),
  ulasim_araclar: () => import('./wordbank/ulasim_araclar.json'),
  ev_esya_giyim: () => import('./wordbank/ev_esya_giyim.json'),
  mitoloji_fantastik: () => import('./wordbank/mitoloji_fantastik.json'),
  ekonomi_finans: () => import('./wordbank/ekonomi_finans.json'),
  gunluk_kelimeler: () => import('./wordbank/gunluk_kelimeler.json'),
  genel_kultur: () => import('./wordbank/genel_kultur.json'),
};

const wordCache = new Map<HangmanTopicId, readonly string[]>();

export function isValidHangmanTopicId(value: string): value is HangmanTopicId {
  return Object.prototype.hasOwnProperty.call(HANGMAN_TOPIC_MAP, value);
}

export function getHangmanTopicMeta(id: string | null | undefined): HangmanTopicMeta {
  if (id && isValidHangmanTopicId(id)) {
    return HANGMAN_TOPIC_MAP[id];
  }
  return HANGMAN_TOPICS[0];
}

export async function loadTopicWords(topicId: HangmanTopicId): Promise<readonly string[]> {
  const cached = wordCache.get(topicId);
  if (cached) return cached;
  const mod = await topicLoaderMap[topicId]();
  const list = Array.isArray(mod.default) ? mod.default : [];
  wordCache.set(topicId, list);
  return list;
}

export function pickRandomTopicId(exclude?: readonly HangmanTopicId[]): HangmanTopicId {
  const pool =
    exclude && exclude.length > 0 && exclude.length < HANGMAN_TOPICS.length
      ? HANGMAN_TOPICS.filter((t) => !exclude.includes(t.id))
      : HANGMAN_TOPICS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx].id;
}

export async function pickRandomWordForTopic(
  topicId: HangmanTopicId,
  excludeWords?: ReadonlySet<string> | readonly string[]
): Promise<{ topicId: HangmanTopicId; word: string; index: number }> {
  const words = await loadTopicWords(topicId);
  const excluded =
    excludeWords instanceof Set
      ? excludeWords
      : excludeWords
        ? new Set(excludeWords)
        : null;

  if (!excluded || excluded.size === 0 || excluded.size >= words.length) {
    const idx = Math.floor(Math.random() * words.length);
    return { topicId, word: words[idx], index: idx };
  }

  // Hızlı rastgele örnekleme (3.000 kelimede neredeyse her zaman ilk denemede bulur)
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const idx = Math.floor(Math.random() * words.length);
    const candidate = words[idx];
    if (!excluded.has(candidate)) {
      return { topicId, word: candidate, index: idx };
    }
  }

  for (let i = 0; i < words.length; i += 1) {
    if (!excluded.has(words[i])) {
      return { topicId, word: words[i], index: i };
    }
  }

  const fallbackIdx = Math.floor(Math.random() * words.length);
  return { topicId, word: words[fallbackIdx], index: fallbackIdx };
}
