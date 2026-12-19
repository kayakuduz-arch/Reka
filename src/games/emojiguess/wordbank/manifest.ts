// Otomatik üretildi: scripts/build-emojiguess-wordbank.mjs (50 kategori, 9524 benzersiz kelime)
import type { EmojiGuessCategoryMeta, EmojiGuessWordEntry } from '../types';

export const EMOJI_CATEGORIES_META: readonly EmojiGuessCategoryMeta[] = [
  {
    "id": "genel",
    "name": "Genel",
    "description": "Günlük hayattan emojiyle anlatması en keyifli genel kavramlar",
    "emoji": "🎯",
    "badgeBg": "#38bdf8",
    "badgeRing": "#0284c7",
    "wordCount": 153,
    "easyCount": 77,
    "mediumCount": 53,
    "hardCount": 23
  },
  {
    "id": "gunluk_nesneler",
    "name": "Günlük Nesneler",
    "description": "Her gün elimizin altında olan cüzdan, anahtar, saat gibi eşyalar",
    "emoji": "🔑",
    "badgeBg": "#f59e0b",
    "badgeRing": "#b45309",
    "wordCount": 135,
    "easyCount": 68,
    "mediumCount": 47,
    "hardCount": 20
  },
  {
    "id": "ev_esyalari",
    "name": "Ev Eşyaları",
    "description": "Evdeki mobilyalar, dekorasyon ürünleri ve yaşam alanı gereçleri",
    "emoji": "🛋️",
    "badgeBg": "#10b981",
    "badgeRing": "#047857",
    "wordCount": 269,
    "easyCount": 135,
    "mediumCount": 94,
    "hardCount": 40
  },
  {
    "id": "mutfak_esyalari",
    "name": "Mutfak Eşyaları",
    "description": "Tencere, tava, kahve makinesi ve yemek hazırlama gereçleri",
    "emoji": "🍳",
    "badgeBg": "#f97316",
    "badgeRing": "#c2410c",
    "wordCount": 113,
    "easyCount": 57,
    "mediumCount": 39,
    "hardCount": 17
  },
  {
    "id": "yemekler",
    "name": "Yemekler",
    "description": "Türk mutfağı klasikleri, dünya mutfağı ve sokak lezzetleri",
    "emoji": "🍔",
    "badgeBg": "#ef4444",
    "badgeRing": "#b91c1c",
    "wordCount": 151,
    "easyCount": 76,
    "mediumCount": 52,
    "hardCount": 23
  },
  {
    "id": "tatlilar",
    "name": "Tatlılar",
    "description": "Şerbetli tatlılar, sütlü tatlılar, pastalar ve atıştırmalıklar",
    "emoji": "🍰",
    "badgeBg": "#ec4899",
    "badgeRing": "#be185d",
    "wordCount": 126,
    "easyCount": 63,
    "mediumCount": 44,
    "hardCount": 19
  },
  {
    "id": "icecekler",
    "name": "İçecekler",
    "description": "Sıcak kahveler, çay çeşitleri ve ferahlatıcı soğuk içecekler",
    "emoji": "☕",
    "badgeBg": "#8b5cf6",
    "badgeRing": "#6d28d9",
    "wordCount": 116,
    "easyCount": 58,
    "mediumCount": 41,
    "hardCount": 17
  },
  {
    "id": "meyveler",
    "name": "Meyveler",
    "description": "Taze mevsim meyveleri, tropikal meyveler ve kuruyemişler",
    "emoji": "🍓",
    "badgeBg": "#e11d48",
    "badgeRing": "#9f1239",
    "wordCount": 107,
    "easyCount": 54,
    "mediumCount": 37,
    "hardCount": 16
  },
  {
    "id": "sebzeler",
    "name": "Sebzeler",
    "description": "Taze sebzeler, yeşillikler, baklagiller ve baharatlar",
    "emoji": "🥕",
    "badgeBg": "#16a34a",
    "badgeRing": "#166534",
    "wordCount": 99,
    "easyCount": 50,
    "mediumCount": 34,
    "hardCount": 15
  },
  {
    "id": "hayvanlar",
    "name": "Hayvanlar",
    "description": "Evcil dostlar, çiftlik hayvanları ve vahşi doğa canlıları",
    "emoji": "🦁",
    "badgeBg": "#fb923c",
    "badgeRing": "#ea580c",
    "wordCount": 311,
    "easyCount": 156,
    "mediumCount": 108,
    "hardCount": 47
  },
  {
    "id": "deniz_canlilari",
    "name": "Deniz Canlıları",
    "description": "Balıklar, memeliler, mercanlar ve derin okyanus canlıları",
    "emoji": "🐳",
    "badgeBg": "#06b6d4",
    "badgeRing": "#0e7490",
    "wordCount": 111,
    "easyCount": 56,
    "mediumCount": 38,
    "hardCount": 17
  },
  {
    "id": "kuslar_bocekler",
    "name": "Kuşlar ve Böcekler",
    "description": "Yırtıcı kuşlar, ötücü kuşlar, kelebekler, arılar ve minik canlılar",
    "emoji": "🦋",
    "badgeBg": "#22c55e",
    "badgeRing": "#15803d",
    "wordCount": 173,
    "easyCount": 87,
    "mediumCount": 60,
    "hardCount": 26
  },
  {
    "id": "meslekler",
    "name": "Meslekler",
    "description": "Doktor, astronot, aşçı, pilot ve modern meslekler",
    "emoji": "👨‍🚀",
    "badgeBg": "#2563eb",
    "badgeRing": "#1d4ed8",
    "wordCount": 181,
    "easyCount": 91,
    "mediumCount": 63,
    "hardCount": 27
  },
  {
    "id": "sporlar",
    "name": "Sporlar",
    "description": "Takım sporları, olimpik branşlar ve ekstrem sporlar",
    "emoji": "⚽",
    "badgeBg": "#0ea5e9",
    "badgeRing": "#0369a1",
    "wordCount": 126,
    "easyCount": 63,
    "mediumCount": 44,
    "hardCount": 19
  },
  {
    "id": "spor_ekipmanlari",
    "name": "Spor Ekipmanları",
    "description": "Toplar, raketler, koruyucular ve fitness ekipmanları",
    "emoji": "🥊",
    "badgeBg": "#dc2626",
    "badgeRing": "#991b1b",
    "wordCount": 117,
    "easyCount": 59,
    "mediumCount": 40,
    "hardCount": 18
  },
  {
    "id": "tasitlar",
    "name": "Taşıtlar",
    "description": "Kara, deniz, hava, raylı taşıtlar ve uzay araçları",
    "emoji": "🚀",
    "badgeBg": "#3b82f6",
    "badgeRing": "#1e40af",
    "wordCount": 226,
    "easyCount": 113,
    "mediumCount": 79,
    "hardCount": 34
  },
  {
    "id": "sehir_yerler",
    "name": "Şehirdeki Yerler",
    "description": "Kafeler, müzeler, parklar, lunaparklar ve şehir mekânları",
    "emoji": "🏙️",
    "badgeBg": "#6366f1",
    "badgeRing": "#4338ca",
    "wordCount": 206,
    "easyCount": 103,
    "mediumCount": 72,
    "hardCount": 31
  },
  {
    "id": "ulkeler_sehirler",
    "name": "Ülkeler ve Şehirler",
    "description": "Türkiye şehirleri, dünya ülkeleri ve ünlü başkentler",
    "emoji": "🌍",
    "badgeBg": "#0284c7",
    "badgeRing": "#075985",
    "wordCount": 236,
    "easyCount": 118,
    "mediumCount": 83,
    "hardCount": 35
  },
  {
    "id": "doga_bitkiler",
    "name": "Doğa ve Bitkiler",
    "description": "Ağaçlar, çiçekler, dağlar, şelaleler ve doğa manzaraları",
    "emoji": "🌿",
    "badgeBg": "#15803d",
    "badgeRing": "#14532d",
    "wordCount": 257,
    "easyCount": 129,
    "mediumCount": 89,
    "hardCount": 39
  },
  {
    "id": "hava_olaylari",
    "name": "Hava Olayları",
    "description": "Gökkuşağı, fırtına, kar yağışı, kuzey ışıkları ve mevsimler",
    "emoji": "⛈️",
    "badgeBg": "#0891b2",
    "badgeRing": "#155e75",
    "wordCount": 112,
    "easyCount": 56,
    "mediumCount": 39,
    "hardCount": 17
  },
  {
    "id": "kiyafet_aksesuar",
    "name": "Kıyafetler ve Aksesuarlar",
    "description": "Giyim ürünleri, ayakkabılar, şapkalar, çantalar ve takılar",
    "emoji": "👗",
    "badgeBg": "#d946ef",
    "badgeRing": "#a21caf",
    "wordCount": 169,
    "easyCount": 85,
    "mediumCount": 59,
    "hardCount": 25
  },
  {
    "id": "okul_kirtasiye",
    "name": "Okul ve Kırtasiye",
    "description": "Defterler, kalemler, dersler, sınavlar ve sınıf hayatı",
    "emoji": "📚",
    "badgeBg": "#eab308",
    "badgeRing": "#a16207",
    "wordCount": 209,
    "easyCount": 105,
    "mediumCount": 73,
    "hardCount": 31
  },
  {
    "id": "teknoloji",
    "name": "Teknoloji",
    "description": "Bilgisayarlar, telefonlar, robotlar, uzay ve elektronik cihazlar",
    "emoji": "💻",
    "badgeBg": "#1d4ed8",
    "badgeRing": "#1e3a8a",
    "wordCount": 312,
    "easyCount": 156,
    "mediumCount": 109,
    "hardCount": 47
  },
  {
    "id": "internet_sosyal",
    "name": "İnternet ve Sosyal Medya",
    "description": "Uygulamalar, canlı yayınlar, trendler ve dijital kültür",
    "emoji": "📱",
    "badgeBg": "#0ea5e9",
    "badgeRing": "#0369a1",
    "wordCount": 186,
    "easyCount": 93,
    "mediumCount": 65,
    "hardCount": 28
  },
  {
    "id": "muzik_aletleri",
    "name": "Müzik Aletleri",
    "description": "Telli, üflemeli, vurmalı ve geleneksel tüm enstrümanlar",
    "emoji": "🎸",
    "badgeBg": "#9333ea",
    "badgeRing": "#6b21a8",
    "wordCount": 114,
    "easyCount": 57,
    "mediumCount": 40,
    "hardCount": 17
  },
  {
    "id": "sarkilar",
    "name": "Şarkılar",
    "description": "Emojiyle anlatılması en eğlenceli yerli ve yabancı hit şarkılar",
    "emoji": "🎵",
    "badgeBg": "#ec4899",
    "badgeRing": "#9d174d",
    "wordCount": 262,
    "easyCount": 131,
    "mediumCount": 92,
    "hardCount": 39
  },
  {
    "id": "markalar",
    "name": "Markalar",
    "description": "Dünyaca ünlü ve Türkiye’den herkesin bildiği markalar",
    "emoji": "🏷️",
    "badgeBg": "#2563eb",
    "badgeRing": "#1e3a8a",
    "wordCount": 237,
    "easyCount": 119,
    "mediumCount": 82,
    "hardCount": 36
  },
  {
    "id": "turk_filmleri",
    "name": "Türk Filmleri",
    "description": "Yeşilçam klasikleri ve modern Türk sinemasının unutulmaz filmleri",
    "emoji": "🎬",
    "badgeBg": "#dc2626",
    "badgeRing": "#7f1d1d",
    "wordCount": 229,
    "easyCount": 115,
    "mediumCount": 80,
    "hardCount": 34
  },
  {
    "id": "yabanci_filmler",
    "name": "Yabancı Filmler",
    "description": "Hollywood klasikleri, bilim kurgu, aksiyon ve gişe rekortmeni filmler",
    "emoji": "🍿",
    "badgeBg": "#7c3aed",
    "badgeRing": "#4c1d95",
    "wordCount": 257,
    "easyCount": 129,
    "mediumCount": 89,
    "hardCount": 39
  },
  {
    "id": "turk_dizileri",
    "name": "Türk Dizileri",
    "description": "Efsanevi yerli diziler, komediler ve dijital platform yapımları",
    "emoji": "📺",
    "badgeBg": "#e11d48",
    "badgeRing": "#881337",
    "wordCount": 254,
    "easyCount": 127,
    "mediumCount": 89,
    "hardCount": 38
  },
  {
    "id": "yabanci_diziler",
    "name": "Yabancı Diziler",
    "description": "Dünyayı kasıp kavuran yabancı diziler, komediler ve Kore dramaları",
    "emoji": "🌍",
    "badgeBg": "#0f766e",
    "badgeRing": "#134e4a",
    "wordCount": 236,
    "easyCount": 118,
    "mediumCount": 83,
    "hardCount": 35
  },
  {
    "id": "animasyon_filmleri",
    "name": "Animasyon Filmleri",
    "description": "Pixar, Disney, DreamWorks ve Studio Ghibli başyapıtları",
    "emoji": "🧸",
    "badgeBg": "#f59e0b",
    "badgeRing": "#b45309",
    "wordCount": 230,
    "easyCount": 115,
    "mediumCount": 81,
    "hardCount": 34
  },
  {
    "id": "cizgi_filmler",
    "name": "Çizgi Filmler",
    "description": "Çocukluğumuzun ve günümüzün en sevilen çizgi dizileri",
    "emoji": "🎨",
    "badgeBg": "#fbbf24",
    "badgeRing": "#b45309",
    "wordCount": 335,
    "easyCount": 168,
    "mediumCount": 117,
    "hardCount": 50
  },
  {
    "id": "anime",
    "name": "Anime",
    "description": "Japonya’nın efsanevi shounen, seinen ve fantastik anime serileri",
    "emoji": "⛩️",
    "badgeBg": "#ef4444",
    "badgeRing": "#991b1b",
    "wordCount": 250,
    "easyCount": 125,
    "mediumCount": 88,
    "hardCount": 37
  },
  {
    "id": "film_karakterleri",
    "name": "Film Karakterleri",
    "description": "Türk ve dünya sinemasının ikonik başrol ve kötü karakterleri",
    "emoji": "🎭",
    "badgeBg": "#b91c1c",
    "badgeRing": "#7f1d1d",
    "wordCount": 191,
    "easyCount": 96,
    "mediumCount": 66,
    "hardCount": 29
  },
  {
    "id": "dizi_karakterleri",
    "name": "Dizi Karakterleri",
    "description": "Unutulmaz Türk ve yabancı dizi karakterleri",
    "emoji": "🕵️",
    "badgeBg": "#0284c7",
    "badgeRing": "#0c4a6e",
    "wordCount": 235,
    "easyCount": 118,
    "mediumCount": 82,
    "hardCount": 35
  },
  {
    "id": "cizgi_anime_karakterleri",
    "name": "Çizgi Film ve Anime Karakterleri",
    "description": "Anime kahramanları ve sevilen çizgi film yıldızları",
    "emoji": "⚡",
    "badgeBg": "#f97316",
    "badgeRing": "#9a3412",
    "wordCount": 180,
    "easyCount": 90,
    "mediumCount": 63,
    "hardCount": 27
  },
  {
    "id": "super_kahramanlar",
    "name": "Süper Kahramanlar",
    "description": "Dünyayı kurtaran ikonik süper kahramanlar, ekipler ve kostümler",
    "emoji": "🦸",
    "badgeBg": "#2563eb",
    "badgeRing": "#1e3a8a",
    "wordCount": 116,
    "easyCount": 58,
    "mediumCount": 41,
    "hardCount": 17
  },
  {
    "id": "marvel_dc",
    "name": "Marvel ve DC",
    "description": "Marvel ve DC evrenlerinin kahramanları, kötüleri ve mekânları",
    "emoji": "🛡️",
    "badgeBg": "#dc2626",
    "badgeRing": "#7f1d1d",
    "wordCount": 152,
    "easyCount": 76,
    "mediumCount": 53,
    "hardCount": 23
  },
  {
    "id": "video_oyunlari",
    "name": "Video Oyunları",
    "description": "PC, konsol ve mobil dünyanın en popüler video oyunları",
    "emoji": "🎮",
    "badgeBg": "#7c3aed",
    "badgeRing": "#4c1d95",
    "wordCount": 144,
    "easyCount": 72,
    "mediumCount": 50,
    "hardCount": 22
  },
  {
    "id": "video_oyun_karakterleri",
    "name": "Video Oyunu Karakterleri",
    "description": "Oyun tarihine damga vurmuş kahramanlar ve efsanevi boss’lar",
    "emoji": "🕹️",
    "badgeBg": "#4f46e5",
    "badgeRing": "#312e81",
    "wordCount": 264,
    "easyCount": 132,
    "mediumCount": 92,
    "hardCount": 40
  },
  {
    "id": "minecraft",
    "name": "Minecraft",
    "description": "Bloklar, yaratıklar, biyomlar, eşyalar ve Nether / End dünyası",
    "emoji": "⛏️",
    "badgeBg": "#16a34a",
    "badgeRing": "#14532d",
    "wordCount": 148,
    "easyCount": 74,
    "mediumCount": 52,
    "hardCount": 22
  },
  {
    "id": "pokemon",
    "name": "Pokémon",
    "description": "Pikachu’dan efsanevi Pokémon’lara, toplara ve eğitmenlere",
    "emoji": "🔴",
    "badgeBg": "#ef4444",
    "badgeRing": "#991b1b",
    "wordCount": 226,
    "easyCount": 113,
    "mediumCount": 79,
    "hardCount": 34
  },
  {
    "id": "league_of_legends",
    "name": "League of Legends",
    "description": "Şampiyonlar, eşyalar, koridorlar ve Sihirdar Vadisi unsurları",
    "emoji": "⚔️",
    "badgeBg": "#0ea5e9",
    "badgeRing": "#1e3a8a",
    "wordCount": 183,
    "easyCount": 92,
    "mediumCount": 64,
    "hardCount": 27
  },
  {
    "id": "kitaplar_romanlar",
    "name": "Kitaplar ve Romanlar",
    "description": "Türk ve dünya edebiyatının en ünlü kitapları ve romanları",
    "emoji": "📖",
    "badgeBg": "#0d9488",
    "badgeRing": "#115e59",
    "wordCount": 210,
    "easyCount": 105,
    "mediumCount": 74,
    "hardCount": 31
  },
  {
    "id": "masallar",
    "name": "Masallar",
    "description": "Klasik dünya masalları, Anadolu masalları ve fabllar",
    "emoji": "🏰",
    "badgeBg": "#a855f7",
    "badgeRing": "#6b21a8",
    "wordCount": 151,
    "easyCount": 76,
    "mediumCount": 52,
    "hardCount": 23
  },
  {
    "id": "mitolojik_karakterler",
    "name": "Mitolojik Karakterler",
    "description": "Yunan, İskandinav, Mısır ve Türk mitolojisinin efsanevi figürleri",
    "emoji": "🔱",
    "badgeBg": "#d97706",
    "badgeRing": "#78350f",
    "wordCount": 215,
    "easyCount": 108,
    "mediumCount": 75,
    "hardCount": 32
  },
  {
    "id": "kurgusal_esya_gucler",
    "name": "Kurgusal Eşyalar ve Güçler",
    "description": "Işın kılıcı, Tek Yüzük, görünmezlik pelerini, ışınlanma ve süper güçler",
    "emoji": "🪄",
    "badgeBg": "#8b5cf6",
    "badgeRing": "#4c1d95",
    "wordCount": 125,
    "easyCount": 63,
    "mediumCount": 43,
    "hardCount": 19
  },
  {
    "id": "bayram_kutlama",
    "name": "Bayramlar ve Kutlamalar",
    "description": "Doğum günleri, düğünler, yılbaşı, dini ve milli bayramlar",
    "emoji": "🎉",
    "badgeBg": "#f59e0b",
    "badgeRing": "#b45309",
    "wordCount": 158,
    "easyCount": 79,
    "mediumCount": 55,
    "hardCount": 24
  },
  {
    "id": "deyimler_ifadeler",
    "name": "Deyimler ve Günlük İfadeler",
    "description": "Emojiyle anlatması en komik Türkçe deyimler, atasözleri ve günlük sözler",
    "emoji": "💬",
    "badgeBg": "#1d6df2",
    "badgeRing": "#0f2454",
    "wordCount": 221,
    "easyCount": 111,
    "mediumCount": 77,
    "hardCount": 33
  }
] as const;

export const EMOJI_CATEGORY_COUNT = EMOJI_CATEGORIES_META.length;
export const EMOJI_TOTAL_WORD_COUNT = 9524;

const META_MAP = new Map<string, EmojiGuessCategoryMeta>(
  EMOJI_CATEGORIES_META.map((c) => [c.id, c])
);

const CATEGORY_LOADERS: Record<string, () => Promise<EmojiGuessWordEntry[]>> = {
  "genel": () => import('./genel.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "gunluk_nesneler": () => import('./gunluk_nesneler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "ev_esyalari": () => import('./ev_esyalari.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "mutfak_esyalari": () => import('./mutfak_esyalari.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "yemekler": () => import('./yemekler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "tatlilar": () => import('./tatlilar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "icecekler": () => import('./icecekler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "meyveler": () => import('./meyveler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "sebzeler": () => import('./sebzeler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "hayvanlar": () => import('./hayvanlar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "deniz_canlilari": () => import('./deniz_canlilari.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "kuslar_bocekler": () => import('./kuslar_bocekler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "meslekler": () => import('./meslekler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "sporlar": () => import('./sporlar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "spor_ekipmanlari": () => import('./spor_ekipmanlari.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "tasitlar": () => import('./tasitlar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "sehir_yerler": () => import('./sehir_yerler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "ulkeler_sehirler": () => import('./ulkeler_sehirler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "doga_bitkiler": () => import('./doga_bitkiler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "hava_olaylari": () => import('./hava_olaylari.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "kiyafet_aksesuar": () => import('./kiyafet_aksesuar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "okul_kirtasiye": () => import('./okul_kirtasiye.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "teknoloji": () => import('./teknoloji.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "internet_sosyal": () => import('./internet_sosyal.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "muzik_aletleri": () => import('./muzik_aletleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "sarkilar": () => import('./sarkilar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "markalar": () => import('./markalar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "turk_filmleri": () => import('./turk_filmleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "yabanci_filmler": () => import('./yabanci_filmler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "turk_dizileri": () => import('./turk_dizileri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "yabanci_diziler": () => import('./yabanci_diziler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "animasyon_filmleri": () => import('./animasyon_filmleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "cizgi_filmler": () => import('./cizgi_filmler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "anime": () => import('./anime.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "film_karakterleri": () => import('./film_karakterleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "dizi_karakterleri": () => import('./dizi_karakterleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "cizgi_anime_karakterleri": () => import('./cizgi_anime_karakterleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "super_kahramanlar": () => import('./super_kahramanlar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "marvel_dc": () => import('./marvel_dc.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "video_oyunlari": () => import('./video_oyunlari.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "video_oyun_karakterleri": () => import('./video_oyun_karakterleri.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "minecraft": () => import('./minecraft.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "pokemon": () => import('./pokemon.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "league_of_legends": () => import('./league_of_legends.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "kitaplar_romanlar": () => import('./kitaplar_romanlar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "masallar": () => import('./masallar.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "mitolojik_karakterler": () => import('./mitolojik_karakterler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "kurgusal_esya_gucler": () => import('./kurgusal_esya_gucler.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "bayram_kutlama": () => import('./bayram_kutlama.json').then((m) => m.default as EmojiGuessWordEntry[]),
  "deyimler_ifadeler": () => import('./deyimler_ifadeler.json').then((m) => m.default as EmojiGuessWordEntry[]),
};

const loadedCache = new Map<string, EmojiGuessWordEntry[]>();

export async function loadEmojiCategoryWords(categoryId: string): Promise<EmojiGuessWordEntry[]> {
  const safeId = CATEGORY_LOADERS[categoryId] ? categoryId : 'genel';
  const cached = loadedCache.get(safeId);
  if (cached) return cached;
  const rows = await CATEGORY_LOADERS[safeId]();
  loadedCache.set(safeId, rows);
  return rows;
}

export async function loadEmojiWordsForCategories(
  categoryIds: string[]
): Promise<EmojiGuessWordEntry[]> {
  const ids = categoryIds.length > 0 ? categoryIds : ['genel'];
  const lists = await Promise.all(ids.map((id) => loadEmojiCategoryWords(id)));
  return lists.flat();
}

export function getEmojiCategoryMeta(id: string | null | undefined): EmojiGuessCategoryMeta {
  if (id && META_MAP.has(id)) return META_MAP.get(id)!;
  return EMOJI_CATEGORIES_META[0];
}
