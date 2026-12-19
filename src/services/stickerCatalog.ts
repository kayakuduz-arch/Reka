import type { OfflineStickerDef } from './messagingAdapters';

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'faces',
    label: 'Yüz ifadeleri',
    icon: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😂', '🤣', '😊', '🙂', '🙃', '😉', '😍',
      '🥰', '😘', '😎', '🤩', '🥳', '😭', '😢', '😡', '🤬', '😱', '😨',
      '😳', '🥺', '🤔', '🤭', '🤫', '🤗', '🫠', '🫡', '😴', '🤢', '🤮',
      '🤧', '😷', '🤓', '😈', '👿', '💀', '☠️', '🤖', '👽', '👻', '🎃',
    ],
  },
  {
    id: 'hearts',
    label: 'Kalpler ve sevgi',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '🩷', '🩵',
      '🩶', '💔', '❤️‍🔥', '❤️‍🩹', '💕', '💞', '💓', '💗', '💖', '💘', '💝',
      '💟', '❣️', '💌', '💋',
    ],
  },
  {
    id: 'hands',
    label: 'El ve beden',
    icon: '👍',
    emojis: [
      '👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙', '👏', '🙌', '👐',
      '🤲', '🙏', '💪', '👀', '👁️', '👄', '👂', '👃', '🧠', '🫀', '🫶',
    ],
  },
  {
    id: 'nature',
    label: 'Hayvanlar ve doğa',
    icon: '🐶',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁',
      '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐔', '🐧', '🐦', '🦄',
      '🐝', '🦋', '🐢', '🐍', '🐙', '🐠', '🐬', '🐳', '🦖', '🌸', '🌹',
      '🌻', '🌈', '☀️', '🌙', '⭐', '🌍', '🔥', '❄️', '🌊', '🍀',
    ],
  },
  {
    id: 'food',
    label: 'Yiyecek ve içecek',
    icon: '🍕',
    emojis: [
      '🍎', '🍌', '🍉', '🍇', '🍓', '🍒', '🍑', '🥭', '🍍', '🥝', '🍔',
      '🍕', '🌭', '🍟', '🌮', '🍣', '🍜', '🍩', '🍪', '🎂', '🍰', '🍫',
      '🍿', '☕', '🥤', '🍺', '🍻', '🍷', '🧋',
    ],
  },
  {
    id: 'sports',
    label: 'Spor ve etkinlik',
    icon: '⚽',
    emojis: [
      '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏆', '🥇', '🥈', '🥉', '🎮',
      '🎲', '🎯', '🎸', '🎧', '🎤', '🎬', '🎨', '📸', '🎉', '🎊', '🎈',
      '🎁',
    ],
  },
  {
    id: 'travel',
    label: 'Seyahat ve yerler',
    icon: '✈️',
    emojis: [
      '🚗', '🚕', '🚌', '🚓', '🚑', '🚒', '🚲', '✈️', '🚀', '🚢', '🏠',
      '🏢', '🏥', '🏫', '🗽', '🗼', '🏖️', '🏝️', '⛺', '🗺️',
    ],
  },
  {
    id: 'objects',
    label: 'Nesneler ve teknoloji',
    icon: '📱',
    emojis: [
      '📱', '💻', '⌨️', '🖥️', '📷', '📹', '🔋', '🔌', '💡', '🔑', '🔒',
      '💎', '💰', '📚', '✏️', '📝', '📌', '🔔', '🎵', '🎶',
    ],
  },
  {
    id: 'symbols',
    label: 'Semboller',
    icon: '✨',
    emojis: [
      '✅', '❌', '⚠️', '❗', '❓', '‼️', '⁉️', '💯', '🔥', '✨', '⭐',
      '✔️', '⭕', '🚫', '♻️', '☑️', '🔴', '🟠', '🟡', '🟢', '🔵', '🟣',
      '⚫', '⚪',
    ],
  },
];

export const ALL_CUSTOMIZABLE_EMOJIS: string[] = Array.from(
  new Set(EMOJI_CATEGORIES.flatMap((c) => c.emojis))
);

// ============================================================================
// 250 YERLEŞİK REKA ÇIKARTMASI (10 Kategori × 25 Sticker)
// ============================================================================
export interface BuiltInStickerPack {
  id: string;
  name: string;
  icon: string;
  stickers: OfflineStickerDef[];
}

const PACK_BG_PALETTE = [
  '#D9F1F7',
  '#C7E3EA',
  '#E6F4F8',
  '#DCECF2',
  '#EBF5F8',
  '#D6E8EF',
  '#E4EFF4',
  '#CFE7EE',
];

function buildPack(
  packId: string,
  name: string,
  icon: string,
  entries: Array<[string, string, string]>
): BuiltInStickerPack {
  return {
    id: packId,
    name,
    icon,
    stickers: entries.map(([emoji, label, subtitle], idx) => ({
      id: `${packId}_${idx + 1}`,
      emoji,
      label,
      subtitle,
      bg: PACK_BG_PALETTE[idx % PACK_BG_PALETTE.length],
    })),
  };
}

export const BUILT_IN_STICKER_PACKS: BuiltInStickerPack[] = [
  buildPack('selam', 'Selam', '👋', [
    ['👋', 'Selam!', 'Merhaba'],
    ['🌤️', 'Günaydın', 'Sabah'],
    ['🌙', 'İyi geceler', 'Uyku'],
    ['🙌', 'Naber?', 'Sohbet'],
    ['🚶', 'Yoldayım', 'Geliyorum'],
    ['🏃', 'Hemen geldim', 'Koş'],
    ['✨', 'Tamamdır', 'Onay'],
    ['👍', 'Süper', 'Olur'],
    ['👌', 'Anlaştık', 'Harika'],
    ['🙏', 'Teşekkürler', 'Sağ ol'],
    ['🤗', 'Özledim', 'Sarıl'],
    ['💬', 'Yaz bana', 'Mesaj'],
    ['📞', 'Ara beni', 'Telefon'],
    ['⏰', 'Bekliyorum', 'Zaman'],
    ['🫡', 'Emredersin', 'Hazır'],
    ['🤝', 'Anlaşma', 'Dost'],
    ['🎉', 'Hoş geldin', 'Kutla'],
    ['🫂', 'Yanındayım', 'Destek'],
    ['🕊️', 'Görüşürüz', 'Veda'],
    ['🏠', 'Evdeyim', 'Rahat'],
    ['📍', 'Buradayım', 'Hazır'],
    ['⚡', 'Hızlı ol', 'Acele'],
    ['💡', 'Fikrim var', 'İpucu'],
    ['🔔', 'Burada mısın?', 'Ses ver'],
    ['🌟', 'Harikasın', 'Tebrik'],
  ]),
  buildPack('ask', 'Aşk & Kalp', '🩵', [
    ['🩵', 'Buz Kalp', 'Mecnun'],
    ['❤️', 'Seni Seviyorum', 'Kalp'],
    ['❤️‍🔥', 'Alev Aldım', 'Tutku'],
    ['🫶', 'Kalp Eller', 'Sevgi'],
    ['🥰', 'Çok Tatlısın', 'Aşk'],
    ['😍', 'Bayıldım', 'Hayran'],
    ['😘', 'Öpücük', 'Sevgi'],
    ['💌', 'Aşk Mektubu', 'Not'],
    ['💕', 'İki Kalp', 'Birlikte'],
    ['💖', 'Parlayan Kalp', 'Özel'],
    ['💘', 'Aşk Oku', 'Vuruldum'],
    ['💝', 'Hediye Kalp', 'Sana'],
    ['🌹', 'Gül Sana', 'Romantik'],
    ['🌷', 'Çiçek Gibi', 'Zarif'],
    ['🤍', 'Saf Sevgi', 'Beyaz'],
    ['🩷', 'Pembe Kalp', 'Şeker'],
    ['💜', 'Mor Kalp', 'Asil'],
    ['💙', 'Mavi Kalp', 'Huzur'],
    ['💞', 'Dönen Kalp', 'Duygu'],
    ['💓', 'Kalbim Atıyor', 'Heyecan'],
    ['💋', 'Öptüm', 'Sıcak'],
    ['🥺', 'Kıyamam', 'Masum'],
    ['💍', 'Sonsuza Dek', 'Söz'],
    ['✨', 'İyi Ki Varsın', 'Değerli'],
    ['❤️‍🩹', 'İyileştin', 'Şifa'],
  ]),
  buildPack('tepki', 'Tepki & Mizah', '😂', [
    ['😂', 'Hahaha', 'Kahkaha'],
    ['🤣', 'Koptum', 'Efsane'],
    ['😭', 'Ağlıyorum', 'Dram'],
    ['😱', 'Olamaz!', 'Şok'],
    ['🤯', 'Beynim Yandı', 'Vay'],
    ['🤔', 'Düşünelim', 'Hmm'],
    ['🤨', 'Ciddi misin?', 'Şüphe'],
    ['🙄', 'Tabii Tabii', 'Göz devir'],
    ['😎', 'Çok Havalı', 'Kral'],
    ['🤡', 'Şaka Gibi', 'Komik'],
    ['💀', 'Öldüm Gülmekten', 'Mizah'],
    ['🫠', 'Eridim', 'Utandım'],
    ['🫣', 'Bakamıyorum', 'Gizli'],
    ['🤫', 'Sır Olsun', 'Sessiz'],
    ['🤭', 'Ups!', 'Pardon'],
    ['😤', 'Kızdım', 'Sinir'],
    ['😡', 'Asla Olmaz', 'Öfke'],
    ['😳', 'Ne Dedin?!', 'Şaşkın'],
    ['🤓', 'Bilgiç', 'Mantıklı'],
    ['😈', 'Planım Var', 'Sinsi'],
    ['👀', 'Gözüm Üstünde', 'İzle'],
    ['💯', 'Kesinlikle', 'Yüzde Yüz'],
    ['🔥', 'Alev Alev', 'Efsane'],
    ['👏', 'Alkış', 'Bravo'],
    ['🙃', 'Her Şey Yolunda', 'İroni'],
  ]),
  buildPack('kahve', 'Kahve & Keyif', '☕', [
    ['☕', 'Kahve?', 'Mola'],
    ['🧋', 'Buzlu Kahve', 'Serin'],
    ['🍵', 'Çay Molası', 'Sıcak'],
    ['🍕', 'Pizza Gecesi', 'Lezzet'],
    ['🍔', 'Burger Zamanı', 'Acıktım'],
    ['🍟', 'Patates', 'Atıştır'],
    ['🌮', 'Taco Keyfi', 'Soslu'],
    ['🍣', 'Suşi?', 'Akşam'],
    ['🍜', 'Sıcak Çorba', 'Ramen'],
    ['🍩', 'Tatlı Krizi', 'Donut'],
    ['🍪', 'Kurabiye', 'Çıtır'],
    ['🎂', 'İyi Ki Doğdun', 'Pasta'],
    ['🍰', 'Bir Dilim', 'Tatlı'],
    ['🍫', 'Çikolata', 'Mutluluk'],
    ['🍿', 'Film & Mısır', 'Keyif'],
    ['🍓', 'Çilek', 'Taze'],
    ['🍉', 'Yaz Karpuzu', 'Serin'],
    ['🍒', 'Kiraz', 'Tatlı'],
    ['🥭', 'Tropik', 'Mango'],
    ['🍎', 'Sağlıklı', 'Elma'],
    ['🥤', 'Soğuk İçecek', 'Ferah'],
    ['🍯', 'Bal Gibi', 'Tatlı'],
    ['🥐', 'Kahvaltı', 'Sabah'],
    ['🧇', 'Waffle', 'Keyif'],
    ['🍨', 'Dondurma', 'Yaz'],
  ]),
  buildPack('doga', 'Gece & Doğa', '🌙', [
    ['❄️', 'Buz Gibi', 'Kış'],
    ['🌊', 'Deniz Havası', 'Dalga'],
    ['🌈', 'Gökkuşağı', 'Umut'],
    ['☀️', 'Güneşli', 'Enerji'],
    ['⭐', 'Yıldız', 'Parla'],
    ['🌌', 'Gece Göğü', 'Sakin'],
    ['☁️', 'Bulutlarda', 'Hayal'],
    ['☔', 'Yağmur Yağıyor', 'Huzur'],
    ['🌸', 'Bahar Geldi', 'Çiçek'],
    ['🌻', 'Güneşe Dön', 'Papatya'],
    ['🍀', 'Bol Şans', 'Yonca'],
    ['🌿', 'Doğa', 'Yeşil'],
    ['🍂', 'Sonbahar', 'Yaprak'],
    ['🏔️', 'Zirvede', 'Dağ'],
    ['🏖️', 'Tatil Modu', 'Plaj'],
    ['🏝️', 'Kaçalım', 'Ada'],
    ['⛺', 'Kamp Ateşi', 'Doğa'],
    ['🌅', 'Gün Doğumu', 'Yeni Gün'],
    ['🌆', 'Şehir Işıkları', 'Akşam'],
    ['🌍', 'Dünya Turu', 'Gez'],
    ['🌪️', 'Fırtına', 'Hızlı'],
    ['⚡', 'Şimşek', 'Güç'],
    ['🪷', 'Dinginlik', 'Huzur'],
    ['🐚', 'Sahil', 'Yaz'],
    ['🌬️', 'Serin Rüzgar', 'Esinti'],
  ]),
  buildPack('muzik', 'Müzik & Parti', '🎧', [
    ['🎧', 'Dinle Bunu', 'Kulaklık'],
    ['🎵', 'Ritim', 'Şarkı'],
    ['🎶', 'Müzik Modu', 'Melodi'],
    ['🎤', 'Karaoke', 'Söyle'],
    ['🎸', 'Rock On', 'Gitar'],
    ['🎹', 'Piyano', 'Akustik'],
    ['🥁', 'Tempo', 'Ritim'],
    ['🎬', 'Film İzleyelim', 'Sinema'],
    ['🎨', 'Sanat', 'Çizim'],
    ['📸', 'Anı Yakala', 'Foto'],
    ['🎉', 'Kutlayalım!', 'Parti'],
    ['🎊', 'Konfeti', 'Başarı'],
    ['🎈', 'Şenlik', 'Balon'],
    ['🎁', 'Sürpriz', 'Hediye'],
    ['🥳', 'Parti Başlasın', 'Eğlence'],
    ['🪩', 'Dans', 'Gece'],
    ['🎭', 'Tiyatro', 'Sahne'],
    ['🎟️', 'Bilet Hazır', 'Konser'],
    ['📻', 'Nostalji', 'Radyo'],
    ['🎻', 'Klasik', 'Keman'],
    ['🎺', 'Caz', 'Sıcak'],
    ['🪘', 'Canlı', 'Sahne'],
    ['🎆', 'Havai Fişek', 'Muhteşem'],
    ['✨', 'Parlıyorsun', 'Sahne'],
    ['🎙️', 'Podcast', 'Sohbet'],
  ]),
  buildPack('oyun', 'Oyun & Spor', '🎮', [
    ['🎮', 'Oyun Zamanı', 'Gir'],
    ['🏆', 'Şampiyon', 'Zafer'],
    ['🥇', 'Birinci!', 'Altın'],
    ['🥈', 'İkinci', 'Gümüş'],
    ['🥉', 'Üçüncü', 'Bronz'],
    ['⚽', 'Maç Başlıyor', 'Futbol'],
    ['🏀', 'Üçlük!', 'Basket'],
    ['🏐', 'Voleybol', 'Takım'],
    ['🎾', 'Tenis', 'Set'],
    ['⚾', 'Vuruş', 'Spor'],
    ['🏈', 'Sert Oyun', 'Güç'],
    ['🎲', 'Şansını Dene', 'Zar'],
    ['🎯', 'Tam İsabet', 'Hedef'],
    ['♟️', 'Şah Mat', 'Strateji'],
    ['🎳', 'Strike!', 'Bowling'],
    ['🏋️', 'Antrenman', 'Spor'],
    ['🚴', 'Bisiklet', 'Tur'],
    ['🏊', 'Yüzme', 'Su'],
    ['🛹', 'Kaykay', 'Sokak'],
    ['🥊', 'Hazırım', 'Mücadele'],
    ['🧩', 'Çözdüm', 'Bulmaca'],
    ['🕹️', 'Retro Oyun', 'Klasik'],
    ['👾', 'Boss Savaşı', 'Oyuncu'],
    ['💪', 'Pes Etme', 'Güçlü'],
    ['🚩', 'Başladık', 'Yarış'],
  ]),
  buildPack('hayvan', 'Hayvanlar', '🐱', [
    ['🐱', 'Miyav', 'Kedi'],
    ['🐶', 'Tatlı Dost', 'Köpek'],
    ['🦊', 'Kurnaz', 'Tilki'],
    ['🐻', 'Ayı Sarılması', 'Sıcak'],
    ['🐼', 'Panda Modu', 'Rahat'],
    ['🐨', 'Uykulu', 'Koala'],
    ['🐰', 'Hızlı Tavşan', 'Sevimli'],
    ['🐹', 'Minik', 'Hamster'],
    ['🦁', 'Aslanım', 'Cesur'],
    ['🐯', 'Kaplan', 'Güçlü'],
    ['🐸', 'Kurbağa', 'Keyif'],
    ['🐧', 'Penguen', 'Soğuk'],
    ['🦄', 'Eşsiz', 'Unicorn'],
    ['🦋', 'Özgür', 'Kelebek'],
    ['🐝', 'Çalışkan', 'Arı'],
    ['🐢', 'Yavaş Yavaş', 'Sakin'],
    ['🐬', 'Neşeli', 'Yunus'],
    ['🐳', 'Dev Gibi', 'Balina'],
    ['🐙', 'Her Yerde', 'Ahtapot'],
    ['🦖', 'Kükre!', 'Dino'],
    ['🙈', 'Görmedim', 'Utangaç'],
    ['🙉', 'Duymadım', 'Sessiz'],
    ['🙊', 'Söylemem', 'Sır'],
    ['🐔', 'Erkenci', 'Sabah'],
    ['🐦', 'Özgür Kuş', 'Uç'],
  ]),
  buildPack('calisma', 'Okul & İş', '💻', [
    ['💻', 'Çalışıyorum', 'Kod'],
    ['📚', 'Ders Zamanı', 'Kitap'],
    ['✏️', 'Not Aldım', 'Kalem'],
    ['📝', 'Liste Hazır', 'Plan'],
    ['📌', 'Unutma!', 'Sabit'],
    ['💡', 'Harika Fikir', 'Ampul'],
    ['🚀', 'Yayınladık!', 'Fırlat'],
    ['🔋', 'Şarjım Bitti', 'Yorgun'],
    ['🔌', 'Mola Lazım', 'Dinlen'],
    ['📱', 'Telefondayım', 'Aktif'],
    ['⌨️', 'Yazıyorum', 'Hızlı'],
    ['🖥️', 'Masadayım', 'Odak'],
    ['🔑', 'Çözüm Bende', 'Anahtar'],
    ['🔒', 'Güvende', 'Gizli'],
    ['💎', 'Kaliteli', 'Değerli'],
    ['💰', 'Bütçe Tamam', 'Kazanç'],
    ['📊', 'Yükselişte', 'Grafik'],
    ['📅', 'Randevu', 'Takvim'],
    ['✅', 'Bitti!', 'Tamam'],
    ['⏳', 'Az Kaldı', 'Sabır'],
    ['🧠', 'Zekice', 'Akıl'],
    ['🎓', 'Mezuniyet', 'Başarı'],
    ['📎', 'Ekledim', 'Dosya'],
    ['🧭', 'Yönümüz Net', 'Pusula'],
    ['⚙️', 'Ayarlıyorum', 'Sistem'],
  ]),
  buildPack('mod', 'Günlük & Mod', '✨', [
    ['😴', 'Uykum Geldi', 'Zzz'],
    ['🤩', 'Çok Heyecanlı', 'Yıldız'],
    ['😌', 'Huzurluyum', 'Rahat'],
    ['🤒', 'Geçmiş Olsun', 'Dinlen'],
    ['🤧', 'Üşüttüm', 'Sağlık'],
    ['🚗', 'Yola Çıktık', 'Araba'],
    ['✈️', 'Uçuş Modu', 'Seyahat'],
    ['🚢', 'Vapur Keyfi', 'Deniz'],
    ['🚲', 'Gezinti', 'Bisiklet'],
    ['🗺️', 'Keşfet', 'Harita'],
    ['👻', 'Böö!', 'Şaka'],
    ['🤖', 'Otomatik', 'Robot'],
    ['👽', 'Başka Boyut', 'Uzay'],
    ['🎃', 'Cadılar', 'Eğlence'],
    ['⚠️', 'Dikkat!', 'Uyarı'],
    ['❗', 'Önemli', 'Bak'],
    ['❓', 'Nasıl Yani?', 'Soru'],
    ['❌', 'Hayır', 'İptal'],
    ['⭕', 'Doğru', 'Onay'],
    ['🚫', 'Yasak', 'Dur'],
    ['♻️', 'Tekrar', 'Döngü'],
    ['☑️', 'Kontrol', 'Hazır'],
    ['🔵', 'Mecnun Mavi', 'Reka'],
    ['🤍', 'Sade', 'Temiz'],
    ['⭐', 'Favori', 'Yıldız'],
  ]),
];

export const ALL_BUILT_IN_STICKERS: OfflineStickerDef[] = BUILT_IN_STICKER_PACKS.flatMap(
  (p) => p.stickers
);

// ============================================================================
// KİŞİSEL STICKER KLASÖRLERİ (PACK) KODLAMA VE YEREL KLASÖR LİSTESİ
// ============================================================================
const PACK_PREFIX_RE = /^\[\[([^\]]{1,28})\]\]\s*(.*)$/;
const CUSTOM_PACKS_KEY_PREFIX = 'reka_sticker_packs_v1_';

export const DEFAULT_CUSTOM_PACK = 'Genel';

export function encodeStickerPackLabel(packName: string, label: string): string {
  const cleanPack = packName.trim().slice(0, 28) || DEFAULT_CUSTOM_PACK;
  const cleanLabel = label.trim().slice(0, 40) || 'Sticker';
  return `[[${cleanPack}]] ${cleanLabel}`;
}

export function decodeStickerPackLabel(raw: string): { packName: string; label: string } {
  const match = (raw || '').match(PACK_PREFIX_RE);
  if (match) {
    return {
      packName: match[1].trim() || DEFAULT_CUSTOM_PACK,
      label: match[2].trim() || 'Sticker',
    };
  }
  return {
    packName: DEFAULT_CUSTOM_PACK,
    label: (raw || '').trim() || 'Sticker',
  };
}

export function getSavedCustomStickerPacks(userId: string): string[] {
  try {
    const raw = localStorage.getItem(`${CUSTOM_PACKS_KEY_PREFIX}${userId}`);
    if (!raw) return [DEFAULT_CUSTOM_PACK];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [DEFAULT_CUSTOM_PACK];
    const clean = Array.from(
      new Set([DEFAULT_CUSTOM_PACK, ...arr.map((x) => String(x || '').trim()).filter(Boolean)])
    );
    return clean;
  } catch {
    return [DEFAULT_CUSTOM_PACK];
  }
}

export function saveCustomStickerPackName(userId: string, packName: string): string[] {
  const clean = packName.trim().slice(0, 28);
  const current = getSavedCustomStickerPacks(userId);
  if (!clean) return current;
  const next = Array.from(new Set([...current, clean]));
  try {
    localStorage.setItem(`${CUSTOM_PACKS_KEY_PREFIX}${userId}`, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
