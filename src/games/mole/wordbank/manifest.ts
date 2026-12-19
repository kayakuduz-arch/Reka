// Otomatik üretildi: scripts/build-mole-wordbank.mjs (50 kategori, 6813 benzersiz kelime)
import type { MoleCategoryMeta, MoleWordEntry } from '../types';

export const MOLE_CATEGORIES: readonly MoleCategoryMeta[] = [
  {
    "id": "genel",
    "name": "Genel",
    "description": "Günlük hayattan herkesin bildiği klasik kelimeler",
    "emoji": "🎯",
    "badgeBg": "#38bdf8",
    "badgeRing": "#0284c7",
    "wordCount": 123
  },
  {
    "id": "hayvanlar",
    "name": "Hayvanlar",
    "description": "Dünyanın dört bir yanından bilinen tüm hayvan türleri",
    "emoji": "🐾",
    "badgeBg": "#fb923c",
    "badgeRing": "#ea580c",
    "wordCount": 119
  },
  {
    "id": "evcil_hayvanlar",
    "name": "Evcil Hayvanlar",
    "description": "Evde beslenen dostlar, kedi-köpek ırkları ve bakım eşyaları",
    "emoji": "🐱",
    "badgeBg": "#facc15",
    "badgeRing": "#ca8a04",
    "wordCount": 120
  },
  {
    "id": "vahsi_hayvanlar",
    "name": "Vahşi Hayvanlar",
    "description": "Orman, savan, çöl ve kutup yırtıcıları ile yaban canlıları",
    "emoji": "🦁",
    "badgeBg": "#f97316",
    "badgeRing": "#c2410c",
    "wordCount": 115
  },
  {
    "id": "deniz_canlilari",
    "name": "Deniz Canlıları",
    "description": "Okyanuslar, denizler ve mercan resiflerinin su altı canlıları",
    "emoji": "🐳",
    "badgeBg": "#06b6d4",
    "badgeRing": "#0e7490",
    "wordCount": 119
  },
  {
    "id": "kuslar",
    "name": "Kuşlar",
    "description": "Yırtıcı, ötücü, su kuşları ve egzotik kanatlı türleri",
    "emoji": "🦜",
    "badgeBg": "#22c55e",
    "badgeRing": "#15803d",
    "wordCount": 112
  },
  {
    "id": "bocekler",
    "name": "Böcekler",
    "description": "Kelebekler, arılar, böcek türleri ve bahçenin minik canlıları",
    "emoji": "🦋",
    "badgeBg": "#a855f7",
    "badgeRing": "#7e22ce",
    "wordCount": 91
  },
  {
    "id": "meyveler",
    "name": "Meyveler",
    "description": "Taze mevsim meyveleri, tropikal meyveler ve kuruyemişler",
    "emoji": "🍎",
    "badgeBg": "#ef4444",
    "badgeRing": "#b91c1c",
    "wordCount": 107
  },
  {
    "id": "sebzeler",
    "name": "Sebzeler",
    "description": "Taze sebzeler, yeşillikler, baklagiller ve baharat otları",
    "emoji": "🥕",
    "badgeBg": "#16a34a",
    "badgeRing": "#166534",
    "wordCount": 100
  },
  {
    "id": "yemekler",
    "name": "Yemekler",
    "description": "Türk mutfağının klasikleri, sokak lezzetleri ve dünya mutfağı",
    "emoji": "🍔",
    "badgeBg": "#f59e0b",
    "badgeRing": "#b45309",
    "wordCount": 151
  },
  {
    "id": "tatlilar",
    "name": "Tatlılar",
    "description": "Şerbetli tatlılar, sütlü tatlılar, pastalar ve şekerlemeler",
    "emoji": "🧁",
    "badgeBg": "#ec4899",
    "badgeRing": "#be185d",
    "wordCount": 128
  },
  {
    "id": "icecekler",
    "name": "İçecekler",
    "description": "Sıcak kahveler, çay çeşitleri, meyve suları ve soğuk içecekler",
    "emoji": "🥤",
    "badgeBg": "#0ea5e9",
    "badgeRing": "#0369a1",
    "wordCount": 106
  },
  {
    "id": "mutfak_esyalari",
    "name": "Mutfak Eşyaları",
    "description": "Tencere, tava, servis gereçleri ve mutfak aletleri",
    "emoji": "🍳",
    "badgeBg": "#f97316",
    "badgeRing": "#c2410c",
    "wordCount": 120
  },
  {
    "id": "ev_esyalari",
    "name": "Ev Eşyaları",
    "description": "Temizlik, aydınlatma, tekstil ve günlük ev gereçleri",
    "emoji": "🏠",
    "badgeBg": "#60a5fa",
    "badgeRing": "#2563eb",
    "wordCount": 111
  },
  {
    "id": "mobilyalar",
    "name": "Mobilyalar",
    "description": "Salon, yatak odası, mutfak, ofis ve bahçe mobilyaları",
    "emoji": "🛋️",
    "badgeBg": "#d97706",
    "badgeRing": "#92400e",
    "wordCount": 89
  },
  {
    "id": "kiyafetler",
    "name": "Kıyafetler",
    "description": "Mevsimlik, günlük, spor ve özel gün giyim çeşitleri",
    "emoji": "👕",
    "badgeBg": "#3b82f6",
    "badgeRing": "#1d4ed8",
    "wordCount": 99
  },
  {
    "id": "ayakkabi_aksesuar",
    "name": "Ayakkabılar ve Aksesuarlar",
    "description": "Ayakkabı türleri, çantalar, takılar, şapkalar ve gözlükler",
    "emoji": "👟",
    "badgeBg": "#ec4899",
    "badgeRing": "#9d174d",
    "wordCount": 108
  },
  {
    "id": "meslekler",
    "name": "Meslekler",
    "description": "Sağlık, eğitim, güvenlik, sanat, teknoloji ve zanaat meslekleri",
    "emoji": "👷",
    "badgeBg": "#eab308",
    "badgeRing": "#a16207",
    "wordCount": 182
  },
  {
    "id": "okul_esyalari",
    "name": "Okul Eşyaları",
    "description": "Kalem, defter, çanta, boya ve tüm kırtasiye malzemeleri",
    "emoji": "🎒",
    "badgeBg": "#6366f1",
    "badgeRing": "#4338ca",
    "wordCount": 113
  },
  {
    "id": "okul_hayati",
    "name": "Okul Hayatı",
    "description": "Sınıf, dersler, teneffüs, sınav, kulüp ve okul ortamı",
    "emoji": "🏫",
    "badgeBg": "#0ea5e9",
    "badgeRing": "#0369a1",
    "wordCount": 124
  },
  {
    "id": "sporlar",
    "name": "Sporlar",
    "description": "Takım sporları, dövüş sanatları, su, kış ve doğa sporları",
    "emoji": "⚽",
    "badgeBg": "#10b981",
    "badgeRing": "#047857",
    "wordCount": 128
  },
  {
    "id": "spor_ekipmanlari",
    "name": "Spor Ekipmanları",
    "description": "Toplar, raketler, kasklar, ağırlıklar ve saha ekipmanları",
    "emoji": "🏀",
    "badgeBg": "#f97316",
    "badgeRing": "#c2410c",
    "wordCount": 111
  },
  {
    "id": "tasitlar",
    "name": "Taşıtlar",
    "description": "Kara, hava, deniz ve raylı ulaşım araçlarının tamamı",
    "emoji": "🚗",
    "badgeBg": "#ef4444",
    "badgeRing": "#b91c1c",
    "wordCount": 126
  },
  {
    "id": "trafik_yol",
    "name": "Trafik ve Yol",
    "description": "Trafik lambaları, levhalar, yollar, kavşaklar ve sürüş unsurları",
    "emoji": "🚦",
    "badgeBg": "#eab308",
    "badgeRing": "#a16207",
    "wordCount": 112
  },
  {
    "id": "sehir_yerler",
    "name": "Şehirdeki Yerler",
    "description": "Parklar, kafeler, hastaneler, mağazalar ve şehir mekanları",
    "emoji": "🏙️",
    "badgeBg": "#38bdf8",
    "badgeRing": "#0284c7",
    "wordCount": 120
  },
  {
    "id": "binalar_yapilar",
    "name": "Binalar ve Yapılar",
    "description": "Ev tipleri, gökdelenler, köprüler, kaleler ve dünya anıtları",
    "emoji": "🏰",
    "badgeBg": "#8b5cf6",
    "badgeRing": "#6d28d9",
    "wordCount": 123
  },
  {
    "id": "doga_bitkiler",
    "name": "Doğa ve Bitkiler",
    "description": "Ağaçlar, çiçekler, mantarlar, dağlar, nehirler ve doğal harikalar",
    "emoji": "🌿",
    "badgeBg": "#22c55e",
    "badgeRing": "#15803d",
    "wordCount": 139
  },
  {
    "id": "hava_olaylari",
    "name": "Hava Olayları",
    "description": "Yağmur, kar, şimşek, fırtına, gökkuşağı ve mevsim olayları",
    "emoji": "⛈️",
    "badgeBg": "#0ea5e9",
    "badgeRing": "#0369a1",
    "wordCount": 97
  },
  {
    "id": "deniz_plaj",
    "name": "Deniz ve Plaj",
    "description": "Kumsal, dalga, sörf, şemsiye, tekne ve yaz tatili",
    "emoji": "🏖️",
    "badgeBg": "#06b6d4",
    "badgeRing": "#0e7490",
    "wordCount": 106
  },
  {
    "id": "kamp_doga",
    "name": "Kamp ve Doğa Aktiviteleri",
    "description": "Çadır, kamp ateşi, yürüyüş, tırmanış ve açık hava macerası",
    "emoji": "⛺",
    "badgeBg": "#16a34a",
    "badgeRing": "#166534",
    "wordCount": 101
  },
  {
    "id": "muzik_aletleri",
    "name": "Müzik Aletleri",
    "description": "Telli, üflemeli, vurmalı, tuşlu ve geleneksel enstrümanlar",
    "emoji": "🎸",
    "badgeBg": "#f43f5e",
    "badgeRing": "#be123c",
    "wordCount": 117
  },
  {
    "id": "teknoloji",
    "name": "Teknoloji",
    "description": "Bilgisayar, yapay zekâ, yazılım, ağ ve modern teknoloji dünyası",
    "emoji": "💻",
    "badgeBg": "#2563eb",
    "badgeRing": "#1e40af",
    "wordCount": 109
  },
  {
    "id": "elektronik_cihazlar",
    "name": "Elektronik Cihazlar",
    "description": "Ev elektroniği, ses-görüntü sistemleri ve taşınabilir cihazlar",
    "emoji": "📱",
    "badgeBg": "#4f46e5",
    "badgeRing": "#3730a3",
    "wordCount": 110
  },
  {
    "id": "oyuncaklar",
    "name": "Oyuncaklar",
    "description": "Peluşlar, yapı oyuncakları, kutu oyunları ve park oyuncakları",
    "emoji": "🧸",
    "badgeBg": "#f472b6",
    "badgeRing": "#db2777",
    "wordCount": 113
  },
  {
    "id": "video_oyunlari",
    "name": "Video Oyunları",
    "description": "Oyun dünyalarından karakterler, ikonik eşyalar, haritalar ve kavramlar",
    "emoji": "🎮",
    "badgeBg": "#7c3aed",
    "badgeRing": "#5b21b6",
    "wordCount": 157
  },
  {
    "id": "cizgi_film",
    "name": "Çizgi Film & Anime",
    "description": "Sevilen çizgi film, anime ve animasyon karakterleri",
    "emoji": "📺",
    "badgeBg": "#f59e0b",
    "badgeRing": "#b45309",
    "wordCount": 270
  },
  {
    "id": "super_kahramanlar",
    "name": "Süper Kahramanlar",
    "description": "Süper kahramanlar, kostümleri, silahları, güçleri ve kötüleri",
    "emoji": "🦸",
    "badgeBg": "#dc2626",
    "badgeRing": "#991b1b",
    "wordCount": 142
  },
  {
    "id": "minecraft",
    "name": "Minecraft",
    "description": "Moblar, bloklar, madenler, aletler, büyüler ve boyutlar",
    "emoji": "🟩",
    "badgeBg": "#22c55e",
    "badgeRing": "#15803d",
    "wordCount": 218
  },
  {
    "id": "pokemon",
    "name": "Pokémon",
    "description": "Sevilen Pokémonlar, Pokétopları, evrim taşları ve savaş teknikleri",
    "emoji": "🔴",
    "badgeBg": "#ef4444",
    "badgeRing": "#b91c1c",
    "wordCount": 233
  },
  {
    "id": "league_of_legends",
    "name": "League of Legends",
    "description": "Şampiyonlar, Sihirdar Vadisi yaratıkları, eşyalar ve yetenekler",
    "emoji": "⚔️",
    "badgeBg": "#0284c7",
    "badgeRing": "#075985",
    "wordCount": 201
  },
  {
    "id": "marvel_dc",
    "name": "Marvel / DC",
    "description": "Marvel ve DC çizgi roman ve sinema evrenlerinden her şey",
    "emoji": "🛡️",
    "badgeBg": "#1d4ed8",
    "badgeRing": "#1e3a8a",
    "wordCount": 181
  },
  {
    "id": "ulkeler_sehirler",
    "name": "Ülkeler ve Şehirler",
    "description": "Dünya ülkeleri, başkentler ve Türkiye’nin güzel şehirleri",
    "emoji": "🌍",
    "badgeBg": "#e11d48",
    "badgeRing": "#9f1239",
    "wordCount": 237
  },
  {
    "id": "logolar_markalar",
    "name": "Logolar ve Markalar",
    "description": "Teknoloji, spor, otomobil, gıda ve eğlence dünyasının markaları",
    "emoji": "🏷️",
    "badgeBg": "#2563eb",
    "badgeRing": "#1d4ed8",
    "wordCount": 220
  },
  {
    "id": "vucut_yuz",
    "name": "Vücut ve Yüz",
    "description": "Organlar, yüz bölümleri, saç stilleri ve mimikler",
    "emoji": "👀",
    "badgeBg": "#fb7185",
    "badgeRing": "#e11d48",
    "wordCount": 148
  },
  {
    "id": "sekiller_semboller",
    "name": "Şekiller ve Semboller",
    "description": "Geometrik şekiller, matematik ve günlük hayat sembolleri",
    "emoji": "⭐",
    "badgeBg": "#facc15",
    "badgeRing": "#ca8a04",
    "wordCount": 154
  },
  {
    "id": "uzay_gezegenler",
    "name": "Uzay ve Gezegenler",
    "description": "Gezegenler, yıldızlar, galaksiler, astronotlar ve uzay araçları",
    "emoji": "🪐",
    "badgeBg": "#4f46e5",
    "badgeRing": "#312e81",
    "wordCount": 160
  },
  {
    "id": "bayram_kutlama",
    "name": "Bayramlar ve Kutlamalar",
    "description": "Doğum günleri, dini ve milli bayramlar, düğün ve şenlikler",
    "emoji": "🎉",
    "badgeBg": "#f59e0b",
    "badgeRing": "#b45309",
    "wordCount": 120
  },
  {
    "id": "banyo_esyalari",
    "name": "Banyo Eşyaları",
    "description": "Temizlik, kişisel bakım ve banyoda bulunan tüm gereçler",
    "emoji": "🛁",
    "badgeBg": "#38bdf8",
    "badgeRing": "#0284c7",
    "wordCount": 117
  },
  {
    "id": "bahce_tamir",
    "name": "Bahçe ve Tamir Aletleri",
    "description": "Atölye el aletleri, elektrikli cihazlar ve bahçe ekipmanları",
    "emoji": "🛠️",
    "badgeBg": "#64748b",
    "badgeRing": "#334155",
    "wordCount": 140
  },
  {
    "id": "internet_emojiler",
    "name": "İnternet ve Emojiler",
    "description": "Sosyal medya kavramları, arayüz simgeleri ve popüler emojiler",
    "emoji": "😎",
    "badgeBg": "#eab308",
    "badgeRing": "#ca8a04",
    "wordCount": 166
  }
];

export const MOLE_CATEGORY_MAP = new Map<string, MoleCategoryMeta>(
  MOLE_CATEGORIES.map((c) => [c.id, c])
);

export const MOLE_ALL_CATEGORY_IDS: string[] = MOLE_CATEGORIES.map((c) => c.id);

export const MOLE_DEFAULT_CATEGORY_IDS: string[] = [
  'genel',
  'hayvanlar',
  'yemekler',
  'meyveler',
  'meslekler',
  'sporlar',
  'tasitlar',
  'teknoloji',
  'minecraft',
  'ulkeler_sehirler',
];

export const MOLE_CATEGORY_COUNT = MOLE_CATEGORIES.length;
export const MOLE_TOTAL_WORD_COUNT = 6813;

const CATEGORY_LOADERS: Record<string, () => Promise<MoleWordEntry[]>> = {
  "genel": () => import('./genel.json').then((m) => m.default as MoleWordEntry[]),
  "hayvanlar": () => import('./hayvanlar.json').then((m) => m.default as MoleWordEntry[]),
  "evcil_hayvanlar": () => import('./evcil_hayvanlar.json').then((m) => m.default as MoleWordEntry[]),
  "vahsi_hayvanlar": () => import('./vahsi_hayvanlar.json').then((m) => m.default as MoleWordEntry[]),
  "deniz_canlilari": () => import('./deniz_canlilari.json').then((m) => m.default as MoleWordEntry[]),
  "kuslar": () => import('./kuslar.json').then((m) => m.default as MoleWordEntry[]),
  "bocekler": () => import('./bocekler.json').then((m) => m.default as MoleWordEntry[]),
  "meyveler": () => import('./meyveler.json').then((m) => m.default as MoleWordEntry[]),
  "sebzeler": () => import('./sebzeler.json').then((m) => m.default as MoleWordEntry[]),
  "yemekler": () => import('./yemekler.json').then((m) => m.default as MoleWordEntry[]),
  "tatlilar": () => import('./tatlilar.json').then((m) => m.default as MoleWordEntry[]),
  "icecekler": () => import('./icecekler.json').then((m) => m.default as MoleWordEntry[]),
  "mutfak_esyalari": () => import('./mutfak_esyalari.json').then((m) => m.default as MoleWordEntry[]),
  "ev_esyalari": () => import('./ev_esyalari.json').then((m) => m.default as MoleWordEntry[]),
  "mobilyalar": () => import('./mobilyalar.json').then((m) => m.default as MoleWordEntry[]),
  "kiyafetler": () => import('./kiyafetler.json').then((m) => m.default as MoleWordEntry[]),
  "ayakkabi_aksesuar": () => import('./ayakkabi_aksesuar.json').then((m) => m.default as MoleWordEntry[]),
  "meslekler": () => import('./meslekler.json').then((m) => m.default as MoleWordEntry[]),
  "okul_esyalari": () => import('./okul_esyalari.json').then((m) => m.default as MoleWordEntry[]),
  "okul_hayati": () => import('./okul_hayati.json').then((m) => m.default as MoleWordEntry[]),
  "sporlar": () => import('./sporlar.json').then((m) => m.default as MoleWordEntry[]),
  "spor_ekipmanlari": () => import('./spor_ekipmanlari.json').then((m) => m.default as MoleWordEntry[]),
  "tasitlar": () => import('./tasitlar.json').then((m) => m.default as MoleWordEntry[]),
  "trafik_yol": () => import('./trafik_yol.json').then((m) => m.default as MoleWordEntry[]),
  "sehir_yerler": () => import('./sehir_yerler.json').then((m) => m.default as MoleWordEntry[]),
  "binalar_yapilar": () => import('./binalar_yapilar.json').then((m) => m.default as MoleWordEntry[]),
  "doga_bitkiler": () => import('./doga_bitkiler.json').then((m) => m.default as MoleWordEntry[]),
  "hava_olaylari": () => import('./hava_olaylari.json').then((m) => m.default as MoleWordEntry[]),
  "deniz_plaj": () => import('./deniz_plaj.json').then((m) => m.default as MoleWordEntry[]),
  "kamp_doga": () => import('./kamp_doga.json').then((m) => m.default as MoleWordEntry[]),
  "muzik_aletleri": () => import('./muzik_aletleri.json').then((m) => m.default as MoleWordEntry[]),
  "teknoloji": () => import('./teknoloji.json').then((m) => m.default as MoleWordEntry[]),
  "elektronik_cihazlar": () => import('./elektronik_cihazlar.json').then((m) => m.default as MoleWordEntry[]),
  "oyuncaklar": () => import('./oyuncaklar.json').then((m) => m.default as MoleWordEntry[]),
  "video_oyunlari": () => import('./video_oyunlari.json').then((m) => m.default as MoleWordEntry[]),
  "cizgi_film": () => import('./cizgi_film.json').then((m) => m.default as MoleWordEntry[]),
  "super_kahramanlar": () => import('./super_kahramanlar.json').then((m) => m.default as MoleWordEntry[]),
  "minecraft": () => import('./minecraft.json').then((m) => m.default as MoleWordEntry[]),
  "pokemon": () => import('./pokemon.json').then((m) => m.default as MoleWordEntry[]),
  "league_of_legends": () => import('./league_of_legends.json').then((m) => m.default as MoleWordEntry[]),
  "marvel_dc": () => import('./marvel_dc.json').then((m) => m.default as MoleWordEntry[]),
  "ulkeler_sehirler": () => import('./ulkeler_sehirler.json').then((m) => m.default as MoleWordEntry[]),
  "logolar_markalar": () => import('./logolar_markalar.json').then((m) => m.default as MoleWordEntry[]),
  "vucut_yuz": () => import('./vucut_yuz.json').then((m) => m.default as MoleWordEntry[]),
  "sekiller_semboller": () => import('./sekiller_semboller.json').then((m) => m.default as MoleWordEntry[]),
  "uzay_gezegenler": () => import('./uzay_gezegenler.json').then((m) => m.default as MoleWordEntry[]),
  "bayram_kutlama": () => import('./bayram_kutlama.json').then((m) => m.default as MoleWordEntry[]),
  "banyo_esyalari": () => import('./banyo_esyalari.json').then((m) => m.default as MoleWordEntry[]),
  "bahce_tamir": () => import('./bahce_tamir.json').then((m) => m.default as MoleWordEntry[]),
  "internet_emojiler": () => import('./internet_emojiler.json').then((m) => m.default as MoleWordEntry[]),
};

const loadedCache = new Map<string, MoleWordEntry[]>();

export async function loadMoleCategoryWords(categoryId: string): Promise<MoleWordEntry[]> {
  const safeId = CATEGORY_LOADERS[categoryId] ? categoryId : 'genel';
  const cached = loadedCache.get(safeId);
  if (cached) return cached;
  const rows = await CATEGORY_LOADERS[safeId]();
  loadedCache.set(safeId, rows);
  return rows;
}

export async function loadMoleWordsForCategories(
  categoryIds: string[]
): Promise<MoleWordEntry[]> {
  const ids = categoryIds.length > 0 ? categoryIds : ['genel'];
  const lists = await Promise.all(ids.map((id) => loadMoleCategoryWords(id)));
  return lists.flat();
}

export function getMoleCategoryMeta(id: string | null | undefined): MoleCategoryMeta {
  if (id && MOLE_CATEGORY_MAP.has(id)) return MOLE_CATEGORY_MAP.get(id)!;
  return MOLE_CATEGORIES[0];
}
