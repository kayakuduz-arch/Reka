// ============================================================================
// REKA "EMOJİ ANLAT VE TAHMİN ET" — 50 KATEGORİ / 12.000+ KELİME ÜRETİCİ
// Global tekrarsız + %50 Kolay / %35 Orta / %15 Zor + JSON + SQL Seed (077)
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MOLE_DIR = path.join(ROOT, 'src', 'games', 'mole', 'wordbank');
const OUT_DIR = path.join(ROOT, 'src', 'games', 'emojiguess', 'wordbank');
const SQL_OUT = path.join(ROOT, 'supabase', 'migrations', '077_reka_emojiguess_words_seed.sql');

function splitPipe(str) {
  return str
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function readMoleCategory(id) {
  const filePath = path.join(MOLE_DIR, `${id}.json`);
  if (!fs.existsSync(filePath)) return [];
  try {
    const arr = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return arr.map((x) => x.word).filter(Boolean);
  } catch {
    return [];
  }
}

function expandCombos(basePipe, _pairs = []) {
  return splitPipe(basePipe);
}

const UGLY_SUFFIX_RE =
  /\s+(?:Karakteri|Dizi|Oyun|Romanı|Masalı|Mitoloji|Kurgusal|Film|Brawl|Minecraft|Witcher|God of War|Metal Gear|Persona|OneShot|Angry Birds|Crazy|Gibi|Cennet Mahallesi|Cennet|Machiavelli|Platon|Şarlo|Bebek|Uzaylı)$/i;

function cleanDirectWord(raw) {
  let w = String(raw || '').replace(/\s+/g, ' ').trim();
  w = w.replace(UGLY_SUFFIX_RE, '').trim();
  return w;
}

function normKey(w) {
  return w.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
}

function escapeSql(s) {
  return String(s).replace(/'/g, "''");
}

// ============================================================================
// 50 KATEGORİNİN TAMAMI (Sırası ve isimleri birebir şartnameye uygun!)
// ============================================================================

const CATEGORY_DEFS = [
  {
    id: 'genel',
    name: 'Genel',
    description: 'Günlük hayattan emojiyle anlatması en keyifli genel kavramlar',
    emoji: '🎯',
    badgeBg: '#38bdf8',
    badgeRing: '#0284c7',
    words: () => [
      ...readMoleCategory('genel'),
      ...splitPipe('Sürpriz Parti|Gizli Hazine|Zaman Makinesi|Uçan Halı|Hayalet Gemi|Korsan Haritası|Sihirli Ayna|Kayıp Ada|Gece Yarısı|İlk Aşk|Uzay Yolculuğu|Kış Tatili|Yaz Aşkı|Sabah Kahvesi|Pazar Kahvaltısı|Gece Kuşu|Erken Kalkan|Şanslı Gün|Kötü Rüya|Tatlı Uyku|Sıcak Çikolata|Yağmurlu Gün|Kar Topu Savaşı|Piknik Sepeti|Kamp Ateşi|Yıldız Kayması|Dilek Tutmak|Doğum Günü|Mezuniyet Günü|İlk İş Günü'),
    ],
  },
  {
    id: 'gunluk_nesneler',
    name: 'Günlük Nesneler',
    description: 'Her gün elimizin altında olan cüzdan, anahtar, saat gibi eşyalar',
    emoji: '🔑',
    badgeBg: '#f59e0b',
    badgeRing: '#b45309',
    words: () => expandCombos(
      'Anahtar|Anahtarlık|Cüzdan|Bozuk Para|Kimlik Kartı|Pasaport|Ehliyet|Ulaşım Kartı|Gözlük|Güneş Gözlüğü|Gözlük Kabı|Saat|Kol Saati|Akıllı Saat|Çalar Saat|Kum Saati|Şemsiye|Katlanır Şemsiye|Sırt Çantası|El Çantası|Bel Çantası|Bez Çanta|Valiz|El Bagajı|Su Matarası|Termos|Kahve Bardağı|Pipet|Peçete|Islak Mendil|Kâğıt Mendil|Dezenfektan|Kolonya|El Kremi|Dudak Balmı|Parfüm|Deodorant|Tarak|Saç Fırçası|Ayna|Cep Aynası|Tırnak Makası|Cımbız|Yara Bandı|Ağrı Kesici|Vitamin Kutusu|Sakız|Nane Şekeri|Çakmak|Kibrit|Mum|El Feneri|Pil|Powerbank|Şarj Kablosu|Kulaklık|Kulaklık Kutusu|USB Bellek|Hafıza Kartı|Kalem|Not Defteri|Ajanda|Post-it|Kitap Ayracı|Dergi|Gazete|Bilet|Sinema Bileti|Uçak Bileti|Fatura|Fiş|Kupon|Hediye Kartı|Zarf|Mektup|Pul|Kargo Kutusu|Bant|Makas|Çengelli İğne|İğne İplik|Düğme|Fermuar|Kilit|Asma Kilit|Şifreli Kilit|Zincir|İp|Halat|Kemer|Mendil|Yelpaze|Düdük|Pusula|Büyüteç|Dürbün|Sıcak Su Torbası|Boyun Yastığı|Uyku Maskesi|Kulak Tıkacı|Priz Çoklayıcı|Gece Lambası|Masa Lambası|Küllük|Vazo|Çerçeve|Fotoğraf Albümü|Takvim|Magnet|Kumbara|Şans Bilekliği|Nazar Boncuğu|Tesbih|Oyun Kartı|Zar|Bozuk Para Kesesi|Kredi Kartı|Banka Kartı|Kartlık|İsimlik|Yaka Kartı|Kordon|Telefon Standı|Ekran Temizleyici|Mikrofiber Bez|Ayakkabı Çekeceği|Ayakkabı Boyası|Elbise Fırçası|Tüy Toplayıcı|Askı|Mandal|Çamaşır İpi|Alışveriş Sepeti|Pazar Arabası|Plastik Poşet|Kâğıt Poşet|Kutu|Kavanoz|Şişe|Kapak|Tıpa|Huni|Süzgeç|Kova|Maşrapa|Süpürge|Faraş|Paspas|Çöp Torbası|Koli|Etiket|Sticker|Rozet|Anahtar Dolabı|Kapı Zili|Kapı Dürbünü|Posta Kutusu',
      [
        [['Küçük', 'Büyük', 'Kırmızı', 'Mavi', 'Siyah', 'Deri', 'Metal', 'Ahşap'], ['Anahtarlık', 'Cüzdan', 'Termos', 'Matara', 'Şemsiye', 'Çanta', 'Kutu', 'Defter', 'Ayna', 'Saat', 'Fener', 'Kilit']],
      ]
    ),
  },
  {
    id: 'ev_esyalari',
    name: 'Ev Eşyaları',
    description: 'Evdeki mobilyalar, dekorasyon ürünleri ve yaşam alanı gereçleri',
    emoji: '🛋️',
    badgeBg: '#10b981',
    badgeRing: '#047857',
    words: () => [
      ...readMoleCategory('ev_esyalari'),
      ...readMoleCategory('mobilyalar'),
      ...readMoleCategory('banyo_esyalari'),
    ],
  },
  {
    id: 'mutfak_esyalari',
    name: 'Mutfak Eşyaları',
    description: 'Tencere, tava, kahve makinesi ve yemek hazırlama gereçleri',
    emoji: '🍳',
    badgeBg: '#f97316',
    badgeRing: '#c2410c',
    words: () => readMoleCategory('mutfak_esyalari'),
  },
  {
    id: 'yemekler',
    name: 'Yemekler',
    description: 'Türk mutfağı klasikleri, dünya mutfağı ve sokak lezzetleri',
    emoji: '🍔',
    badgeBg: '#ef4444',
    badgeRing: '#b91c1c',
    words: () => readMoleCategory('yemekler'),
  },
  {
    id: 'tatlilar',
    name: 'Tatlılar',
    description: 'Şerbetli tatlılar, sütlü tatlılar, pastalar ve atıştırmalıklar',
    emoji: '🍰',
    badgeBg: '#ec4899',
    badgeRing: '#be185d',
    words: () => readMoleCategory('tatlilar'),
  },
  {
    id: 'icecekler',
    name: 'İçecekler',
    description: 'Sıcak kahveler, çay çeşitleri ve ferahlatıcı soğuk içecekler',
    emoji: '☕',
    badgeBg: '#8b5cf6',
    badgeRing: '#6d28d9',
    words: () => [
      ...readMoleCategory('icecekler'),
      ...splitPipe('Buzlu Türk Kahvesi|Dibek Kahvesi|Menengiç Kahvesi|Süvari Çayı|Kaçak Çay|Elma Çayı|Kuşburnu Çayı|Papatya Çayı|Rezene Çayı|Zencefil Limon Çayı|Karadut Şerbeti|Demirhindi Şerbeti|Gül Şerbeti|Reyhan Şerbeti|Osmanlı Şerbeti|Nar Suyu|Şalgam Suyu|Buzlu Matcha|Karamelli Latte|Fındıklı Kahve|Çilekli Milkshake|Muzlu Süt|Kakaolu Süt|Ballı Süt|Tarçınlı Salep|Boza|Kefir|Maden Suyu|Soda Limon|Churchill'),
    ],
  },
  {
    id: 'meyveler',
    name: 'Meyveler',
    description: 'Taze mevsim meyveleri, tropikal meyveler ve kuruyemişler',
    emoji: '🍓',
    badgeBg: '#e11d48',
    badgeRing: '#9f1239',
    words: () => readMoleCategory('meyveler'),
  },
  {
    id: 'sebzeler',
    name: 'Sebzeler',
    description: 'Taze sebzeler, yeşillikler, baklagiller ve baharatlar',
    emoji: '🥕',
    badgeBg: '#16a34a',
    badgeRing: '#166534',
    words: () => readMoleCategory('sebzeler'),
  },
  {
    id: 'hayvanlar',
    name: 'Hayvanlar',
    description: 'Evcil dostlar, çiftlik hayvanları ve vahşi doğa canlıları',
    emoji: '🦁',
    badgeBg: '#fb923c',
    badgeRing: '#ea580c',
    words: () => [
      ...readMoleCategory('hayvanlar'),
      ...readMoleCategory('vahsi_hayvanlar'),
      ...readMoleCategory('evcil_hayvanlar'),
    ],
  },
  {
    id: 'deniz_canlilari',
    name: 'Deniz Canlıları',
    description: 'Balıklar, memeliler, mercanlar ve derin okyanus canlıları',
    emoji: '🐳',
    badgeBg: '#06b6d4',
    badgeRing: '#0e7490',
    words: () => readMoleCategory('deniz_canlilari'),
  },
  {
    id: 'kuslar_bocekler',
    name: 'Kuşlar ve Böcekler',
    description: 'Yırtıcı kuşlar, ötücü kuşlar, kelebekler, arılar ve minik canlılar',
    emoji: '🦋',
    badgeBg: '#22c55e',
    badgeRing: '#15803d',
    words: () => [
      ...readMoleCategory('kuslar'),
      ...readMoleCategory('bocekler'),
    ],
  },
  {
    id: 'meslekler',
    name: 'Meslekler',
    description: 'Doktor, astronot, aşçı, pilot ve modern meslekler',
    emoji: '👨‍🚀',
    badgeBg: '#2563eb',
    badgeRing: '#1d4ed8',
    words: () => readMoleCategory('meslekler'),
  },
  {
    id: 'sporlar',
    name: 'Sporlar',
    description: 'Takım sporları, olimpik branşlar ve ekstrem sporlar',
    emoji: '⚽',
    badgeBg: '#0ea5e9',
    badgeRing: '#0369a1',
    words: () => readMoleCategory('sporlar'),
  },
  {
    id: 'spor_ekipmanlari',
    name: 'Spor Ekipmanları',
    description: 'Toplar, raketler, koruyucular ve fitness ekipmanları',
    emoji: '🥊',
    badgeBg: '#dc2626',
    badgeRing: '#991b1b',
    words: () => [
      ...readMoleCategory('spor_ekipmanlari'),
      ...splitPipe('Kale Direği|Kale Ağı|Köşe Bayrağı|Hakem Düdüğü|Sarı Kart|Kırmızı Kart|Krampon Çivisi|Kaleci Eldiveni|Tekmelik|Bileklik|Ter Bandı|Atlama İpi|Dambıl Seti|Kettlebell|Pilates Topu|Pilates Bandı|Yoga Bloğu|Barfiks Demiri|Koşu Bandı|Kürek Makinesi|Eliptik Bisiklet|Boks Torbası|Boks Bandajı|Dişlik|Kask Vizörü|Dalış Paleti|Dalış Maskesi|Şnorkel Borusu|Sörf Tahtası|Kayak Batonu|Kar Gözlüğü|Paten Tekeri|Kaykay Zımparası|Dart Oku|Dart Tahtası|Bowling Topu|Bowling Lobutu|Bilardo Istakası|Tebeşir|Kronometre'),
    ],
  },
  {
    id: 'tasitlar',
    name: 'Taşıtlar',
    description: 'Kara, deniz, hava, raylı taşıtlar ve uzay araçları',
    emoji: '🚀',
    badgeBg: '#3b82f6',
    badgeRing: '#1e40af',
    words: () => [
      ...readMoleCategory('tasitlar'),
      ...readMoleCategory('trafik_yol'),
    ],
  },
  {
    id: 'sehir_yerler',
    name: 'Şehirdeki Yerler',
    description: 'Kafeler, müzeler, parklar, lunaparklar ve şehir mekânları',
    emoji: '🏙️',
    badgeBg: '#6366f1',
    badgeRing: '#4338ca',
    words: () => [
      ...readMoleCategory('sehir_yerler'),
      ...readMoleCategory('binalar_yapilar'),
    ],
  },
  {
    id: 'ulkeler_sehirler',
    name: 'Ülkeler ve Şehirler',
    description: 'Türkiye şehirleri, dünya ülkeleri ve ünlü başkentler',
    emoji: '🌍',
    badgeBg: '#0284c7',
    badgeRing: '#075985',
    words: () => readMoleCategory('ulkeler_sehirler'),
  },
  {
    id: 'doga_bitkiler',
    name: 'Doğa ve Bitkiler',
    description: 'Ağaçlar, çiçekler, dağlar, şelaleler ve doğa manzaraları',
    emoji: '🌿',
    badgeBg: '#15803d',
    badgeRing: '#14532d',
    words: () => [
      ...readMoleCategory('doga_bitkiler'),
      ...readMoleCategory('deniz_plaj'),
      ...readMoleCategory('kamp_doga'),
    ],
  },
  {
    id: 'hava_olaylari',
    name: 'Hava Olayları',
    description: 'Gökkuşağı, fırtına, kar yağışı, kuzey ışıkları ve mevsimler',
    emoji: '⛈️',
    badgeBg: '#0891b2',
    badgeRing: '#155e75',
    words: () => [
      ...readMoleCategory('hava_olaylari'),
      ...splitPipe('Güneşli Sabah|Serin Akşam|Sıcak Hava Dalgası|Soğuk Hava Dalgası|Sert Rüzgar|Lodos Rüzgarı|Poyraz Rüzgarı|Karayel|Meltem Esintisi|Sağanak Yağmur|Çiseleyen Yağmur|Bardaktan Boşalırcasına|Gök Gürültülü Sağanak|Şimşek Çakması|Yıldırım Düşmesi|Dolu Fırtınası|Tipi ve Kar|Lapa Lapa Kar|Buzlanma|Don Olayı|Kırağı Düşmesi|Çiy Damlası|Yoğun Sis|Puslu Sabah|Kum Fırtınası|Toz Bulutu|Hortum Felaketi|Kasırga Gözü|Tayfun|Muson Yağmuru|Çift Gökkuşağı|Kızıl Gün Batımı|Altın Gün Doğumu|Kuzey Işıkları|Güneş Halesi|Ay Halesi|Mevsim Geçişi|Pastırma Yazı|Cemre Düşmesi|Kış Güneşi'),
    ],
  },
  {
    id: 'kiyafet_aksesuar',
    name: 'Kıyafetler ve Aksesuarlar',
    description: 'Giyim ürünleri, ayakkabılar, şapkalar, çantalar ve takılar',
    emoji: '👗',
    badgeBg: '#d946ef',
    badgeRing: '#a21caf',
    words: () => [
      ...readMoleCategory('kiyafetler'),
      ...readMoleCategory('ayakkabi_aksesuar'),
    ],
  },
  {
    id: 'okul_kirtasiye',
    name: 'Okul ve Kırtasiye',
    description: 'Defterler, kalemler, dersler, sınavlar ve sınıf hayatı',
    emoji: '📚',
    badgeBg: '#eab308',
    badgeRing: '#a16207',
    words: () => [
      ...readMoleCategory('okul_esyalari'),
      ...readMoleCategory('okul_hayati'),
    ],
  },
  {
    id: 'teknoloji',
    name: 'Teknoloji',
    description: 'Bilgisayarlar, telefonlar, robotlar, uzay ve elektronik cihazlar',
    emoji: '💻',
    badgeBg: '#1d4ed8',
    badgeRing: '#1e3a8a',
    words: () => [
      ...readMoleCategory('teknoloji'),
      ...readMoleCategory('elektronik_cihazlar'),
      ...readMoleCategory('uzay_gezegenler'),
    ],
  },
  {
    id: 'internet_sosyal',
    name: 'İnternet ve Sosyal Medya',
    description: 'Uygulamalar, canlı yayınlar, trendler ve dijital kültür',
    emoji: '📱',
    badgeBg: '#0ea5e9',
    badgeRing: '#0369a1',
    words: () => [
      ...readMoleCategory('internet_emojiler'),
      ...splitPipe('Reka Uygulaması|Algoritma|Keşfet Sayfası|Sanal Gerçeklik|Yapay Zeka Sohbeti|E-Spor Turnuvası|Biyografi Linki|Mavi Tik Rozeti|Canlı Yayın Sohbeti|Bağış Bildirimi|Abone Ol Butonu|Bildirim Zili|Karanlık Tema|Grup Görüntülü Arama|Sesli Oda|Hikâye Yanıtı|Yakın Arkadaşlar|Kaydedilenler|Çalma Listesi|Podcast Bölümü|Kısa Video Akımı|Yorum Savaşı|Linç Kültürü|Spoiler Uyarısı|Clickbait Başlık|Trend Topic|Meme Kültürü|Ekran Paylaşımı|Sanal Arka Plan|Mikrofon Kapalı'),
    ],
  },
  {
    id: 'muzik_aletleri',
    name: 'Müzik Aletleri',
    description: 'Telli, üflemeli, vurmalı ve geleneksel tüm enstrümanlar',
    emoji: '🎸',
    badgeBg: '#9333ea',
    badgeRing: '#6b21a8',
    words: () => [
      ...readMoleCategory('muzik_aletleri'),
      ...splitPipe('Elektro Bağlama|Kısa Sap Bağlama|Uzun Sap Bağlama|Cura|Divan Sazı|Karadeniz Kemençesi|Klasik Kemençe|Tulum|Zurna|Mey|Balaban|Kaval|Sipsi|Bendir|Erbane|Kudüm|Def|Darbuka|Asma Davul|Kanun|Ud|Tambur|Santur|Kabak Kemane|Akustik Gitar|Bas Gitar|Ukulele|Mandolin|Banjo|Arp|Keman|Viyola|Çello|Kontrbas|Kuyruklu Piyano|Org|Akordeon|Mızıka|Yan Flüt|Saksafon|Trompet|Trombon|Korno|Tuba|Klarnet|Obua|Fagot|Bateri|Marimba|Ksilofon|Kalimba|Hang Drum'),
    ],
  },
  {
    id: 'sarkilar',
    name: 'Şarkılar',
    description: 'Emojiyle anlatılması en eğlenceli yerli ve yabancı hit şarkılar',
    emoji: '🎵',
    badgeBg: '#ec4899',
    badgeRing: '#9d174d',
    words: () => expandCombos(
      'Şımarık|Kuzu Kuzu|Dudu|Ölürüm Sana|Gül Pembe|Dağlar Dağlar|Arkadaşım Eşek|Sarı Çizmeli Mehmet Ağa|Dönence|Kol Düğmeleri|Kara Sevda|Unutama Beni|Firuze|Gülümse|Tükeneceğiz|Keskin Bıçak|Rakkas|Kaçın Kurası|Seni Yerler|Vazgeçtim|Sarı Odalar|Aşkın Olayım|Yerli Plaka|Neyim Var Ki|Suspus|Medcezir|Bir Pesimistin Gözyaşları|Galiba|Baytar|Vasiyet|Fırtınayt|Kufi|Cambaz|Bir Derdim Var|Oyunbozan|Güneşi Beklerken|Senden Daha Güzel|Seni Kendime Sakladım|Her Şeyi Yak|Yalnızlık Ömür Boyu|Yürek|Helal Olsun|Bu Aşk Fazla Sana|Kandırdım|Böyle Ayrılık Olmaz|Paramparça|Kış Güneşi|Yolla|Beni Çok Sev|Kayıp Şehir|Ele Güne Karşı|Güllerin İçinden|Sude|Ali Desidero|Yalnızlık Senfonisi|Düşler Sokağı|Ceviz Ağacı|Gesi Bağları|Uzun İnce Bir Yoldayım|Sarı Gelin|Çanakkale Türküsü|İzmir Marşı|Onuncu Yıl Marşı|Memleketim|Hayat Bayram Olsa|Sev Kardeşim|Fesupanallah|Çöpçüler|Islak Islak|Resimdeki Gözyaşları|Tamirci Çırağı|Namus Belası|Cevapsız Çınlama|Sen Olsan Bari|Ayrı Gitme|Miş Miş|Üzülmedin Mi|Yalan|Bi Tek Ben Anlarım|Martılar|Krvn|NKBİ|Antidepresan|Ateşe Düştüm|Lan|Semicenk Yana Yana|Düşer Aklıma|Pişman Değilim|Affet|Unutamazsın|Aldırma Gönül|Mavi Boncuk|Sevdan Bir Ateş|Bohemian Rhapsody|Shape of You|Blinding Lights|Despacito|Gangnam Style|Thriller|Billie Jean|Smooth Criminal|Beat It|Bad Guy|Believer|Thunder|Radioactive|Demons|Counting Stars|Faded|Alone|Alan Walker Spectre|Lose Yourself|Mockingbird|Rap God|Without Me|Stan|In the End|Numb|Smells Like Teen Spirit|Sweet Child O Mine|Hotel California|Imagine|Yesterday|Let It Be|Hey Jude|Yellow Submarine|Rolling in the Deep|Hello|Someone Like You|Skyfall|Set Fire to the Rain|Bad Romance|Poker Face|Shallow|Umbrella|Diamonds|Work|Shake It Off|Blank Space|Anti-Hero|Cruel Summer|Love Story|Firework|Roar|Dark Horse|Waka Waka|Hips Dont Lie|Havana|Senorita|Uptown Funk|Happy|Can t Stop the Feeling|Flowers|As It Was|Watermelon Sugar|Levitating|Don t Start Now|Dance Monkey|Old Town Road|Sunflower|Circles|Starboy|Save Your Tears|Die For You|Dynamite|Butter|Boy With Luv|How You Like That|Kill This Love|Pink Venom|Apt|Espresso|Birds of a Feather|Heat Waves|Another Love|Arcade|Snap|Runaway|Sweater Weather|Take Me to Church|Stressed Out|Ride|Natural|Enemy|Bones|Sharks|Bellyache|Ocean Eyes|Lovely|Everything I Wanted|Happier Than Ever|Summertime Sadness|Young and Beautiful|Born to Die|Video Games|Chandelier|Cheap Thrills|Unstoppable|Titanium|Wake Me Up|Levels|Waiting For Love|Lean On|Closer|Something Just Like This|Finesse|24K Magic|Locked Out of Heaven|Just the Way You Are|Grenade|Perfect|Thinking Out Loud|Photograph|Castle on the Hill|Galway Girl|Viva La Vida|Fix You|Yellow|The Scientist|Clocks|A Sky Full of Stars|Hymn for the Weekend|Paradise|Adventure of a Lifetime|My Universe|Take On Me|Africa|Eye of the Tiger|We Will Rock You|We Are the Champions|Another One Bites the Dust|Don t Stop Me Now|Under Pressure|Somebody to Love|Radio Ga Ga|I Want to Break Free|Stayin Alive|Dancing Queen|Mamma Mia|Gimme Gimme Gimme|Money Money Money|Waterloo|Careless Whisper|Last Christmas|All I Want for Christmas|Jingle Bells|Happy Birthday|Baby Shark|Let It Go|Hakuna Matata|We Don t Talk About Bruno|Peaches|Megalovania|Still D.R.E.|In Da Club|Candy Shop|God s Plan|Hotline Bling|One Dance|Sicko Mode|Goosebumps|Fein|Not Like Us|Humble|Money Trees',
      []
    ),
  },
  {
    id: 'markalar',
    name: 'Markalar',
    description: 'Dünyaca ünlü ve Türkiye’den herkesin bildiği markalar',
    emoji: '🏷️',
    badgeBg: '#2563eb',
    badgeRing: '#1e3a8a',
    words: () => [
      ...readMoleCategory('logolar_markalar'),
      ...splitPipe('Reka|Togg|Türk Hava Yolları|Getir|Trendyol|Hepsiburada|Yemeksepeti|Sahibinden|Turkcell|Vodafone|Türk Telekom|Ülker|Eti|Torku|Pınar|Sütaş|Kahve Dünyası|Mado|Simit Sarayı|LC Waikiki|Mavi|Koton|Defacto|Arçelik|Beko|Vestel|Casper|Monster Notebook|Migros|BİM|A101|ŞOK|Ziraat Bankası|Garanti BBVA|İş Bankası|Akbank|Yapı Kredi|Papara|Pegasus|AJet|Opet|Petrol Ofisi|Shell|BP|Koçtaş|Teknosa|Vatan Bilgisayar|MediaMarkt|D&R|Kitapyurdu'),
    ],
  },
  {
    id: 'turk_filmleri',
    name: 'Türk Filmleri',
    description: 'Yeşilçam klasikleri ve modern Türk sinemasının unutulmaz filmleri',
    emoji: '🎬',
    badgeBg: '#dc2626',
    badgeRing: '#7f1d1d',
    words: () => splitPipe(
      'Hababam Sınıfı|Hababam Sınıfı Sınıfta Kaldı|Hababam Sınıfı Uyanıyor|Hababam Sınıfı Tatilde|Tosun Paşa|Süt Kardeşler|Şabanoğlu Şaban|Çöpçüler Kralı|Kapıcılar Kralı|Kibar Feyzo|Köyden İndim Şehire|Salak Milyoner|Mavi Boncuk|Neşeli Günler|Gülen Gözler|Bizim Aile|Aile Şerefi|Canım Kardeşim|Selvi Boylum Al Yazmalım|Devlerin Aşkı|Dila Hanım|Sultan|Züğürt Ağa|Muhsin Bey|Eşkıya|Gönül Yarası|Babam ve Oğlum|Dedemin İnsanları|Issız Adam|Ulak|Ayla|7. Koğuştaki Mucize|Müslüm|Bergen|Dilberay|Cep Herkülü Naim Süleymanoğlu|Türk İşi Dondurma|Atatürk 1881-1919|Çanakkale 1915|Fetih 1453|Dağ|Dağ 2|Nefes Vatan Sağolsun|Börü|G.O.R.A.|A.R.O.G|Arif V 216|Yahşi Batı|Pek Yakında|Hokkabaz|Her Şey Çok Güzel Olacak|Karakomik Filmler|Vizontele|Vizontele Tuuba|Organize İşler|Organize İşler Sazan Sarmalı|Neşeli Hayat|Kelebeğin Rüyası|Ekşi Elmalar|Recep İvedik|Celal ile Ceren|Osman Pazarlama|Eyvah Eyvah|Berlin Kaplanı|Bursa Bülbülü|Hedefim Sensin|Olanlar Oldu|Düğün Dernek|Çalgı Çengi|Ailecek Şaşkınız|Baba Parası|Aykut Enişte|Ölümlü Dünya|Cinayet Süsü|Aile Arasında|Yol Arkadaşım|Deliha|Görümce|Eltilerin Savaşı|Lohusa|Kocan Kadar Konuş|Aşk Tesadüfleri Sever|İncir Reçeli|Evim Sensin|Su ve Ateş|Sadece Sen|Delibal|Unutursam Fısılda|Hadi Be Oğlum|Bizim İçin Şampiyon|Kardeşim Benim|Dönerse Senindir|Aşk Sana Benzer|Mutluluk Zamanı|Kelebekler|Kış Uykusu|Bir Zamanlar Anadolu da|Ahlat Ağacı|Üç Maymun|Uzak|İklimler|Kuru Otlar Üstüne|Sarmaşık|Gişe Memuru|Abluka|Tepenin Ardı|Kız Kardeşler|Kurak Günler|Nuh Tepesi|Mustang|Sivas|Kedi|Bal|Yumurta|Süt|Masumiyet|Kader|Yeraltı|Gemide|Laleli de Bir Azize|Barda|Pardon|Ağır Roman|Kaybedenler Kulübü|Behzat Ç Seni Kalbime Gömdüm|Kurtlar Vadisi Irak|Kurtlar Vadisi Filistin|Kabadayı|Av Mevsimi|Ejder Kapanı|Kaos Örümcek Ağı|Dabbe|Siccin|Musallat|Büyü|Üç Harfliler|Hasan Karacadağ Semum|Baskın|Şeytan-ı Racim|Kutsal Damacana|Kolpaçino|Maskeli Beşler|Maskeli Beşler Irak|Maskeli Beşler Kıbrıs|Türkler Çıldırmış Olmalı|Hep Yek|Çakallarla Dans|Geniş Aile Yapıştır|GDO KaraKedi|Sağ Salim|Sümela nın Şifresi Temel|Oflu Hoca nın Şifresi|Entelköy Efeköy e Karşı|İftarlık Gazoz|Dondurmam Gaymak|Mandıra Filozofu|Hükümet Kadın|Sürgün İnek|Niyazi Gül Dörtnala|Kara Bela|Bana Masal Anlatma|Yok Artık|Cebimdeki Yabancı|Yanlış Anlama|Bayi Toplantısı|Kral Şakir Korsanlar Diyarı|Rafadan Tayfa Dehliz Macerası|Rafadan Tayfa Göbeklitepe|Rafadan Tayfa Galaktik Tayfa|Kötü Kedi Şerafettin|Davaro|Sakarsakir|Şark Bülbülü|Yüz Numaralı Adam|İnek Şaban|Umudumuz Şaban|Bekçiler Kralı|Korkusuz Korkak|Yedi Bela Hüsnü|Tokatçı|Orta Direk Şaban|Postacı|Garip|Japon İşi|Düttürü Dünya|Selamsız Bandosu|Namuslu|Arabesk|Şekerpare|Çiçek Abbas|Banker Bilo|Milyarder|Faize Hücum|Yol|Sürü|Umut|Susuz Yaz|Sevmek Zamanı|Vesikalı Yarim|Ah Güzel İstanbul|Turist Ömer|Turist Ömer Uzay Yolunda|Tarkan Viking Kanı|Battal Gazi Destanı|Kara Murat|Malkoçoğlu|Dünyayı Kurtaran Adam|Büyük Yalnızlık|Anayurt Oteli|Tabutta Rövaşata|Filler ve Çimen|Mustafa Hakkında Her Şey|Romantik Komedi|Sen Hiç Ateşböceği Gördün Mü|Aşk Taktikleri|Aaahh Belinda|Bihter|İstanbul İçin Son Çağrı|Merve Kült|Cici|Boğa Boğa|Özel Ders|Yarına Tek Bilet|Kül|Tamirhane|Aşkın Kıyameti|İyi Adamın 10 Günü|Kötü Adamın 10 Günü|Meraklı Adamın 10 Günü|Gelin Takımı|Lohusa Partisi|Çakallarla Dans 7|Atatürk 2|Zaferin Rengi|Lohusa 2|Bursa Bülbülü 2|Ölümlü Dünya 2|Kolpaçino 4'
    ),
  },
  {
    id: 'yabanci_filmler',
    name: 'Yabancı Filmler',
    description: 'Hollywood klasikleri, bilim kurgu, aksiyon ve gişe rekortmeni filmler',
    emoji: '🍿',
    badgeBg: '#7c3aed',
    badgeRing: '#4c1d95',
    words: () => splitPipe(
      'Titanic|Matrix|Inception|Interstellar|Avatar|Avatar Suyun Yolu|Baba|Baba 2|Esaretin Bedeli|Yeşil Yol|Forrest Gump|Dövüş Kulübü|Ucuz Roman|Kara Şövalye|Kara Şövalye Yükseliyor|Joker|Oppenheimer|Barbie|Dune|Dune Bölüm İki|Yüzüklerin Efendisi Yüzük Kardeşliği|İki Kule|Kralın Dönüşü|Hobbit|Harry Potter ve Felsefe Taşı|Sırlar Odası|Azkaban Tutsağı|Ateş Kadehi|Ölüm Yadigarları|Yıldız Savaşları|İmparatorun Dönüşü|Karayip Korsanları|Siyah İncinin Laneti|Jurassic Park|Jurassic World|Gladyatör|Cesur Yürek|Truva|300 Spartalı|Er Ryan ı Kurtarmak|Schindler in Listesi|Piyanist|Hayat Güzeldir|Soysuzlar Çetesi|Zincirsiz|Kill Bill|Hızlı ve Öfkeli|Tokyo Drift|John Wick|Görevimiz Tehlike|Top Gun|Top Gun Maverick|James Bond Skyfall|Casino Royale|No Time to Die|Terminatör|Terminatör 2|Geleceğe Dönüş|E.T.|Jaws|Indiana Jones|Mumya|King Kong|Godzilla|Godzilla Kong a Karşı|Transformers|Pasifik Savaşı|Mad Max Öfkeli Yollar|Blade Runner|Blade Runner 2049|Geliş|Marslı|Yerçekimi|Yıldızlara Doğru|2001 Bir Uzay Destanı|Yaratık|Predatör|RoboCop|Maymunlar Cehennemi|Açlık Oyunları|Labirent Ölümcül Kaçış|Uyumsuz|Alacakaranlık|Bıçaklar Çekildi|Zindan Adası|Prestij|Akıl Defteri|Tenet|Dunkirk|Para Avcısı|Sıkıysa Yakala|Muhteşem Gatsby|Diriliş|Kanlı Elmas|Köstebek|Sıkı Dostlar|Yaralı Yüz|Taksi Şoförü|Kuzuların Sessizliği|Yedi|Kayıp Kız|Sosyal Ağ|Benjamin Button ın Tuhaf Hikayesi|Truman Show|Sil Baştan|Maske|Ace Ventura|Salak ile Avanak|Evde Tek Başına|Hayalet Avcıları|Siyah Giyen Adamlar|Beterböcek|Makas Eller|Charlie nin Çikolata Fabrikası|Alis Harikalar Diyarında|Wonka|Jumanji|Müzede Bir Gece|Sihirbazlar Çetesi|Ocean s Eleven|Felekten Bir Gece|Süper Ot|Barbie Dünyası|Aşıklar Şehri|Whiplash|Parazit|İhtiyar Delikanlı|Busan Treni|Otomatik Portakal|Cinnet|Guguk Kuşu|Altıncı His|Diğerleri|Korku Seansı|Ruhlar Bölgesi|Testere|Çığlık|Halka|Garez|O|Sessiz Bir Yer|Kapan|Ayin|Midsommar|Cadı|Şeytan|Teksas Katliamı|Cadılar Bayramı|Elm Sokağında Kabus|13. Cuma|Chucky|Annabelle|M3GAN|Beş Gece Freddy de|Deadpool|Deadpool ve Wolverine|Yenilmezler|Sonsuzluk Savaşı|Endgame|Örümcek Adam Eve Dönüş Yok|Demir Adam|Kaptan Amerika|Thor Ragnarok|Kara Panter|Galaksinin Koruyucuları|Doktor Strange|Logan|X-Men|Batman|Süpermen|Aquaman|Wonder Woman|Adalet Birliği|İntihar Timi|Venom|Rocky|Creed|Karate Kid|Kör Nokta|Kazanma Sanatı|Asfaltın Kralları|Zafere Hücum|Can Dostum|Ölü Ozanlar Derneği|Akıl Oyunları|Her Şeyin Teorisi|Yapay Oyun|Aşk|500 Gün Aşk|Not Defteri|Aynı Yıldızın Altında|Gurur ve Önyargı|Küçük Kadınlar|Büyük Budapeşte Oteli|Amelie|Sinema Cenneti|Canavarın Çağrısı|Pi nin Yaşamı|Milyoner|3 Idiots|PK|Dangal|RRR|Everything Everywhere All at Once|Banshees of Inisherin|Zavallılar|Anatomi|Napoléon|Killers of the Flower Moon|Furkan|Elvis|Bohemian Rhapsody Filmi|Rocketman|Bir Yıldız Doğuyor|Muhteşem Showman|Mamma Mia Filmi|Kral Arthur|Robin Hood|Monte Kristo Kontu|Üç Silahşörler|Sherlock Holmes|Enola Holmes|Doğu Ekspresinde Cinayet|Nil de Ölüm|Venedik te Cinayet|Sully|Kaptan Phillips|Argo|Sıfır Karanlık Otuz|Amerikan Keskin Nişancısı|1917|Batı Cephesinde Yeni Bir Şey Yok|Fury|Savaş Vadisi|Hacksaw Ridge|Kuzeyli|Yeşil Şövalye|Kuş Kafesi|Platform|Kar Kardeşliği|Hızlı Tren|Gri Adam|Kırmızı Bülten|Extraction|Free Guy|Ready Player One|Tron Efsanesi|Alita Savaş Meleği|Elysium|District 9|Ex Machina|Her|Looper|Yarının Sınırında|Oblivion|Dünya Savaşı Z|Ben Efsaneyim|28 Gün Sonra|Zombieland|Shaun of the Dead|Büyük Lebowski|Fargo|İhtiyarlara Yer Yok|Kan Dökülecek|Babil|Bir Zamanlar Hollywood da|Rezervuar Köpekleri|Yıldızlararası Yolculuk'
    ),
  },
  {
    id: 'turk_dizileri',
    name: 'Türk Dizileri',
    description: 'Efsanevi yerli diziler, komediler ve dijital platform yapımları',
    emoji: '📺',
    badgeBg: '#e11d48',
    badgeRing: '#881337',
    words: () => splitPipe(
      'Kurtlar Vadisi|Kurtlar Vadisi Pusu|Ezel|Aşk-ı Memnu|Muhteşem Yüzyıl|Muhteşem Yüzyıl Kösem|Yaprak Dökümü|Leyla ile Mecnun|Behzat Ç.|Avrupa Yakası|Yalan Dünya|Jet Sosyete|İşler Güçler|Kardeş Payı|Gibi|Prens|Ayak İşleri|Var Bunlar|Şahsiyet|Masum|Fi|Bir Başkadır|Kulüp|Ethos|Atiye|Hakan Muhafız|Aşk 101|Zeytin Ağacı|Terzi|Şahmaran|Kuş Uçuşu|Mezarlık|Kübra|Kimler Geldi Kimler Geçti|Erşan Kuneri|Çukur|İçerde|Üç Kuruş|Aile|Deha|Gaddar|Yargı|Kızılcık Şerbeti|Kızıl Goncalar|Yalı Çapkını|Bahar|İnci Taneleri|Uzak Şehir|Teşkilat|Gönül Dağı|Kudüs Fatihi Selahaddin|Mehmed Fetihler Sultanı|Diriliş Ertuğrul|Kuruluş Osman|Alparslan Büyük Selçuklu|Uyanış Büyük Selçuklu|Barbaroslar|Destan|Payitaht Abdülhamid|Vatanım Sensin|Söz|Savaşçı|İsimsizler|Arka Sokaklar|Cennet Mahallesi|Akasya Durağı|Çiçek Taksi|Süper Baba|İkinci Bahar|Ekmek Teknesi|Yedi Numara|Tatlı Hayat|Çocuklar Duymasın|En Son Babalar Duyar|Geniş Aile|Seksenler|Doksanlar|Zengin Kız Fakir Oğlan|Papatyam|Yahşi Cazibe|Alemin Kıralı|Türk Malı|Kuzey Güney|Medcezir|Poyraz Karayel|Suskunlar|Kayıp Şehir|Öyle Bir Geçer Zaman Ki|Fatmagül ün Suçu Ne|Kara Para Aşk|Karadayı|Kara Sevda Dizisi|Çarpışma|Siyah Beyaz Aşk|Sen Anlat Karadeniz|Hercai|Bir Zamanlar Çukurova|Eşkıya Dünyaya Hükümdar Olmaz|Ramo|Maraşlı|Son Yaz|Aziz|Üç Kız Kardeş|Camdaki Kız|Kırmızı Oda|Masumlar Apartmanı|Doğduğun Ev Kaderindir|Sadakatsiz|Mucize Doktor|Hekimoğlu|Kasaba Doktoru|Kalp Atışı|Doktorlar|Hayat Bilgisi|Acemi Cadı|Selena|Sihirli Annem|Bez Bebek|Kavak Yelleri|Arka Sıradakiler|Pis Yedili|Güneşi Beklerken Dizisi|Kiraz Mevsimi|Kiralık Aşk|Erkenci Kuş|Sen Çal Kapımı|Afili Aşk|Bay Yanlış|Ada Masalı|Aşk Mantık İntikam|Senden Daha Güzel Dizisi|Duy Beni|Kardeşlerim|Tozluyaka|Yabani|Hudutsuz Sevda|Bambaşka Biri|Şahane Hayatım|Sakla Beni|Sandık Kokusu|Kirli Sepeti|Korkma Ben Yanındayım|Taş Kağıt Makas|Yan Oda|Senden Önce|Gülcemal|Adım Farah|Aile Dizisi|Ömer|Çöp Adam|Yürek Çıkmazı|Gecenin Ucunda|Sıfırıncı Gün|Tuzak|Darmaduman|Gelsin Hayat Bildiği Gibi|Kusursuz Kiracı|Baba|Mahkum|Evlilik Hakkında Her Şey|Yalnız Kurt|Alparslan|Azize|Zalim İstanbul|Yasak Elma|Kadın|Bizim Hikaye|Ufak Tefek Cinayetler|İstanbullu Gelin|Fazilet Hanım ve Kızları|Anne|Kırgın Çiçekler|O Hayat Benim|Paramparça Dizisi|Güllerin Savaşı|Güneşin Kızları|Çilek Kokusu|Tatlı İntikam|No 309|Dolunay|Siyah İnci|Meryem|Kalp Yarası|Baht Oyunu|Aşkın Tarifi|Cam Tavanlar|Kazara Aşk|Son Nefesime Kadar|Gizli Saklı|Seversin|Balkan Ninnisi|Senden Daha Güzel|Gül Masalı|İyilik|Kara Tahta|Hakim|Annenin Sırrıdır Çocuk|Üç Kız Kardeşler|Kaderimin Oyunu|Elbet Bir Gün|Yalancı|Uzak Şehrin Masalı|İkimizin Sırrı|Baş Belası|Masumiyet Dizisi|Akıncı|Son Yaz 2|Alev Alev|Sol Yanım|Menajerimi Ara|Çatı Katı Aşk|Yeni Hayat|İyi Günde Kötü Günde|Zümrüdüanka|Babil Dizisi|Zemheri|Öğretmen|Baraj|Hizmetçiler|Sefirin Kızı|Kurşun|Ferhat ile Şirin|Azize Dizisi|Kuzgun|Leke|Zengin ve Yoksul|Vuslat|Halka Dizisi|Tek Yürek|Nöbet|Kardeş Çocukları|Bir Litre Gözyaşı|Ağlama Anne|Gülperi|Elimi Bırakma|Erkenci Kuşlar|Darısı Başımıza|Meleklerin Aşkı|Avlu|Servet|Mehmed Bir Cihan Fatihi|Dip|Börü Dizisi|8. Gün|İnsanlık Suçu|Bir Mucize Olsun|Koca Koca Yalanlar|Sıla|Asmalı Konak|Aliye|Binbir Gece|Dudaktan Kalbe|Menekşe ile Halil|Elveda Rumeli|Hatırla Sevgili|Çemberimde Gül Oya|Bir İstanbul Masalı|Zerda|Gümüş|Ihlamurlar Altında|Acı Hayat|Deli Yürek|Yılan Hikayesi|Ruhsar|Sıdıka|Kaygısızlar|Mahallenin Muhtarları|Bizimkiler|Perihan Abla|Uzaylı Zekiye'
    ),
  },
  {
    id: 'yabanci_diziler',
    name: 'Yabancı Diziler',
    description: 'Dünyayı kasıp kavuran yabancı diziler, komediler ve Kore dramaları',
    emoji: '🌍',
    badgeBg: '#0f766e',
    badgeRing: '#134e4a',
    words: () => splitPipe(
      'Breaking Bad|Better Call Saul|Game of Thrones|House of the Dragon|Stranger Things|La Casa de Papel|Berlin|Squid Game|Friends|How I Met Your Mother|The Big Bang Theory|Young Sheldon|The Office|Brooklyn Nine-Nine|Modern Family|Parks and Recreation|Community|Two and a Half Men|Seinfeld|Prison Break|Lost|Sherlock|Peaky Blinders|Dark|1899|The Walking Dead|Fear the Walking Dead|Vikings|Vikings Valhalla|The Last Kingdom|Wednesday|The Witcher|The Boys|Gen V|Black Mirror|Love Death and Robots|Narcos|Narcos Mexico|Ozark|Fargo Dizisi|True Detective|Mindhunter|Hannibal|Dexter|You|Lupin|Elite|Sex Education|Bridgerton|The Crown|Downton Abbey|Queen s Gambit|Chernobyl|Band of Brothers|The Pacific|The Last of Us|Fallout|Halo|Arcane|Cyberpunk Edgerunners|Castlevania|The Mandalorian|Andor|Obi-Wan Kenobi|Ahsoka|Loki|WandaVision|Moon Knight|Daredevil|The Punisher|Jessica Jones|Arrow|The Flash|Supergirl|Gotham|Smallville|Lucifer|Supernatural|The Vampire Diaries|The Originals|Legacies|Teen Wolf|Shadowhunters|Merlin|Doctor Who|Westworld|Severance|Silo|Foundation|For All Mankind|Ted Lasso|Shrinking|The Bear|Succession|Euphoria|The White Lotus|Yellowstone|Tulsa King|Reacher|Jack Ryan|Mr. Robot|Silicon Valley|Suits|House M.D.|Grey s Anatomy|The Good Doctor|New Amsterdam|Chicago Med|ER|Scrubs|9-1-1|Criminal Minds|NCIS|CSI|Bones|Castle|The Mentalist|White Collar|Person of Interest|24|Homeland|The Blacklist|Money Heist Korea|All of Us Are Dead|Sweet Home|Kingdom|Alice in Borderland|Vincenzo|Crash Landing on You|Goblin|Descendants of the Sun|Itaewon Class|Business Proposal|Extraordinary Attorney Woo|The Glory|My Demon|Queen of Tears|True Beauty|Boys Over Flowers|Hometown Cha-Cha-Cha|Strong Woman Do Bong-soon|Weightlifting Fairy|Hotel Del Luna|Start-Up|Twenty-Five Twenty-One|Reply 1988|Signal|Mouse|Flower of Evil|Moving|Alchemy of Souls|Marry My Husband|Lovely Runner|Doctor Slump|A Shop for Killers|3 Body Problem|One Piece Live Action|Avatar Live Action|Baby Reindeer|The Gentlemen|Ripley|Shogun|Masters of the Air|Slow Horses|Hijack|Presumed Innocent|Dark Matter|Invincible|Hazbin Hotel|BoJack Horseman|Archer|Big Mouth|Disenchantment|Futurama|Family Guy|South Park|American Dad|Gossip Girl|Pretty Little Liars|Riverdale|Outer Banks|Cobra Kai|Emily in Paris|Ginny and Georgia|Never Have I Ever|Heartstopper|13 Reasons Why|Euphoria 2|Skins|Shameless|Desperate Housewives|Sex and the City|Gilmore Girls|One Tree Hill|The O.C.|Glee|Buffy the Vampire Slayer|Charmed|Grimm|Once Upon a Time|The 100|Manifest|From|Yellowjackets|Twin Peaks|The X-Files|Fringe|Heroes|Sense8|Altered Carbon|The Expanse|Star Trek|Battlestar Galactica|Stargate|Firefly|The Umbrella Academy|Locke and Key|Sweet Tooth|Shadow and Bone|The Sandman|Good Omens|American Horror Story|The Haunting of Hill House|Midnight Mass|The Fall of the House of Usher|Dahmer|Monsters|Making a Murderer|Drive to Survive|Our Planet|Planet Earth|Cosmos|Top Gear|The Grand Tour|MasterChef|Survivor|Big Brother|The Voice|America s Got Talent'
    ),
  },
  {
    id: 'animasyon_filmleri',
    name: 'Animasyon Filmleri',
    description: 'Pixar, Disney, DreamWorks ve Studio Ghibli başyapıtları',
    emoji: '🧸',
    badgeBg: '#f59e0b',
    badgeRing: '#b45309',
    words: () => splitPipe(
      'Shrek|Shrek 2|Çizmeli Kedi|Çizmeli Kedi Son Dilek|Buz Devri|Buz Devri Erime Başlıyor|Buz Devri Dinozorların Şafağı|Aslan Kral|Oyuncak Hikayesi|Oyuncak Hikayesi 2|Oyuncak Hikayesi 3|Oyuncak Hikayesi 4|Kayıp Balık Nemo|Kayıp Balık Dori|Yukarı Bak|Ters Yüz|Ters Yüz 2|Ratatuy|WALL-E|Sevimli Canavarlar|Sevimli Canavarlar Üniversitesi|İnanılmaz Aile|İnanılmaz Aile 2|Arabalar|Arabalar 2|Arabalar 3|Coco|Soul|Luca|Kırmızı|Elemental|Cesur|İyi Bir Dinozor|Hadi Gidelim|Işıkyılı|Kung Fu Panda|Kung Fu Panda 2|Kung Fu Panda 3|Kung Fu Panda 4|Ejderhanı Nasıl Eğitirsin|Madagaskar|Madagaskar Penguenleri|Megamind|Patron Bebek|Troller|Crood lar|Kötü Adamlar|Vahşi Robot|Köpekbalığı Hikayesi|Arı Filmi|Orman Çetesi|Fare Şehri|Canavarlar Yaratıklara Karşı|Efsane Beşli|Turbo|Bay Peabody ve Sherman|Evim|Kaptan Düşükdon|Karlar Ülkesi|Karlar Ülkesi 2|Moana|Moana 2|Encanto|Karmakarışık|Zootropolis|6 Süper Kahraman|Oyunbozan Ralph|Raya ve Son Ejderha|Dilek|Tuhaf Dünya|Alaaddin|Güzel ve Çirkin|Küçük Deniz Kızı|Mulan|Herkül|Tarzan|Pocahontas|Notre Dame ın Kamburu|Şaşkın İmparator|Atlantis Kayıp İmparatorluk|Define Gezegeni|Lilo ve Stiç|Ayı Kardeş|Prenses ve Kurbağa|Pamuk Prenses ve Yedi Cüceler|Pinokyo|Dumbo|Bambi|Külkedisi|Alis Harikalar Diyarında Animasyon|Peter Pan|Uyuyan Güzel|101 Dalmaçyalı|Orman Kitabı|Aristokediler|Robin Hood Animasyon|Tilki ve Avcı Köpeği|Çılgın Hırsız|Çılgın Hırsız 2|Çılgın Hırsız 3|Çılgın Hırsız 4|Minyonlar|Minyonlar Gru nun Yükselişi|Evcil Hayvanların Gizli Yaşamı|Şarkını Söyle|Loraks|Grinç|Süper Mario Kardeşler Filmi|Göç|Otel Transilvanya|Otel Transilvanya 2|Köfte Yağmuru|Örümcek Adam Örümcek Evreninde|Örümcek Evrenine Geçiş|Mitchell lar Makinelere Karşı|Neşeli Ayaklar|Lego Filmi|Lego Batman Filmi|Leylekler|Küçük Ayak|DC Süper Evciller Takımı|Rio|Rio 2|Ferdinand|Ajanlar İş Başında|Doğal Kahramanlar|Robotlar|Horton|Snoopy ve Charlie Brown|Sünger Bob Filmi|Ninja Kaplumbağalar Mutant Kargaşası|Paw Patrol Filmi|Rango|Tenten in Maceraları|Kutup Ekspresi|Canavar Ev|Koralin ve Gizli Dünya|Ölü Gelin|Noel Gecesi Kabusu|Frankenweenie|Kubo ve Sihirli Telleri|ParaNorman|Yaman Tilki|Köpek Adası|Tavuklar Firarda|Wallace ve Gromit|Koyun Shaun|Ruhların Kaçışı|Komşum Totoro|Yürüyen Şato|Prenses Mononoke|Küçük Cadı Kiki|Gökteki Kale|Ponyo|Rüzgar Yükseliyor|Ateşböceklerinin Mezarı|Çocuk ve Balıkçıl|Senin Adın|Hava Seninle Güzel|Suzume|Sessiz Bir Ses|Akira|Kabuktaki Hayalet|Paprika|Perfect Blue|Kurt Çocuklar|Klaus|Deniz Canavarı|Nimona|Kırmızı Panda|Leo|Pinokyo Guillermo del Toro|Aya Seyahat|Kuşlar Firarda|Demir Dev|Anastasia|El Dorado ya Yolculuk|Mısır Prensi|Özgür Ruh Spirit|Sinbad|Buzlar Kraliçesi|Kral Şakir Oyun Zamanı|Rafadan Tayfa Hayrimatör|Keloğlan Kara Prens e Karşı|Nasreddin Hoca Zaman Yolcusu|İbi Doğu Ekspresi|Pepee Birlik Zamanı|Fırıldak Ailesi|Kötü Kedi Şerafettin Animasyon|Pırıl|Cille|Kaptan Pengu|Doru|Maysa ve Bulut|Aslan Hürkuş|Tay|Afacanlar İş Başında|Köstebekgiller|Süper 1 Takım|Niloya Filmi|Maşa ile Koca Ayı Filmi|Winx Club Filmi|My Little Pony Filmi|Barbie Prenses Filmi|Scooby Filmi|Tom ve Jerry Filmi|Space Jam|Garfield Filmi|Şirinler Kayıp Köy|Angry Birds Filmi|Emoji Filmi|Sonic Filmi|Dedektif Pikachu|Süper Köpek Bolt|Vol-İ|Kayıp Prenses|Buz Prensesi|Ejderha Avcıları|Küçük Prens Filmi|Büyük Yarış|Orman Çocuğu|Kuzeyin Norm u|Balerin ve Afacan Mucit|Sihirli Kılıç|Kırmızı Pabuçlar ve Yedi Cüceler|Tinker Bell|Uçaklar|Kayıp Krallık|Sihirli Mücevher|Güneşin Çocukları|Ay Işığı Masalı'
    ),
  },
  {
    id: 'cizgi_filmler',
    name: 'Çizgi Filmler',
    description: 'Çocukluğumuzun ve günümüzün en sevilen çizgi dizileri',
    emoji: '🎨',
    badgeBg: '#fbbf24',
    badgeRing: '#b45309',
    words: () => [
      ...readMoleCategory('cizgi_film'),
      ...splitPipe('Kral Şakir|Rafadan Tayfa|Pepee|Niloya|Keloğlan Masalları|İbi|Maysa ve Bulut|Elif in Düşleri|Aslan|Pırıl|Doru|Cille|Köstebekgiller|Fırıldak Ailesi|Ege ile Gaga|Bulmaca Kulesi|Z Takımı|Kukuli|Akıllı Tavşan Momo|Sünger Bob Kare Pantolon|Gumball ın Muhteşem Dünyası|Sürekli Dizi|Esrarengiz Kasaba|Macera Zamanı|Phineas ve Ferb|Ben 10|Ben 10 Alien Force|Ben 10 Omniverse|Avatar Son Hava Bükücü|Korra Efsanesi|Teen Titans Go|Genç Adalet|Samuray Jack|Powerpuff Girls|Dexter ın Laboratuvarı|Johnny Bravo|Cesur Korkak Köpek|Ed Edd ve Eddy|Kod Adı Afacanlar|Foster ın Hayali Dostlar Mekanı|Kamp Lazlo|Benim Arkadaşım Bir Maymun|Chowder|Flapjack|Clarence|Kafadar Ayılar|Steven Universe|Craig in Krallığı|Elma ve Soğan|Mao Mao|Oggy ve Hamam Böcekleri|Zig ve Sharko|Tom ve Jerry|Looney Tunes|Bugs Bunny|Daffy Duck|Sylvester ve Tweety|Road Runner|Tazmanya Canavarı|Taş Devri|Jetgiller|Scooby-Doo|Şirinler|Red Kit|Temel Reis|Pembe Panter|Müfettiş Gadget|Ağaçkakan Woody|Garfield|Ninja Kaplumbağalar|Örümcek Adam Çizgi Dizi|X-Men 97|Batman Çizgi Dizi|Winx Club|Mucize Uğur Böceği ile Kara Kedi|Maşa ile Koca Ayı|Paw Patrol|Bluey|Peppa Pig|Caillou|Dora nın Maceraları|Süper Kanatlar|Harika Kanatlar|PJ Masks|Poli Robocar|Thomas ve Arkadaşları|Şimşek McQueen Kısa Filmler|Mickey Mouse Kulübü|Vak Vak Amca|Winnie the Pooh|Kim Possible|Lilo ve Stiç Dizisi|Esrarengiz Baykuş Evi|Amphibia|Yıldız Kötü Güçlere Karşı|DuckTales|Simpsonlar|Rick ve Morty|BoJack Horseman Çizgi|Aile Babası|South Park Çizgi|Futurama Çizgi|He-Man|Thundercats|Voltran|Transformers Çizgi|G.I. Joe|Biker Mice|Cedric|Tenten|Asteriks ve Oburiks|Marsupilami|Calimero|Heidi|Şeker Kız Candy|Arı Maya|Nils ve Uçan Kaz|Casper|Richie Rich|Afacan Dennis|Snoopy|Tsubasa|Gumball'),
    ],
  },
  {
    id: 'anime',
    name: 'Anime',
    description: 'Japonya’nın efsanevi shounen, seinen ve fantastik anime serileri',
    emoji: '⛩️',
    badgeBg: '#ef4444',
    badgeRing: '#991b1b',
    words: () => splitPipe(
      'Naruto|Naruto Shippuden|Boruto|One Piece|Attack on Titan|Demon Slayer|Jujutsu Kaisen|Death Note|Dragon Ball|Dragon Ball Z|Dragon Ball Super|Bleach|Hunter x Hunter|My Hero Academia|Fullmetal Alchemist Brotherhood|Tokyo Ghoul|Chainsaw Man|Spy x Family|Haikyuu|Blue Lock|Solo Leveling|One Punch Man|Mob Psycho 100|Sword Art Online|Vinland Saga|JoJo nun Tuhaf Macerası|Fairy Tail|Black Clover|Seven Deadly Sins|Fire Force|Soul Eater|Dr. Stone|The Promised Neverland|Tokyo Revengers|Bungo Stray Dogs|Noragami|Blue Exorcist|D.Gray-man|Gintama|Assassination Classroom|Kuroko no Basket|Slam Dunk|Hajime no Ippo|Kaptan Tsubasa|Inazuma Eleven|Yuri on Ice|Free|Sk8 the Infinity|Cowboy Bebop|Samurai Champloo|Neon Genesis Evangelion|Code Geass|Steins Gate|Re Zero|Konosuba|Overlord|That Time I Got Reincarnated as a Slime|Mushoku Tensei|No Game No Life|Rising of the Shield Hero|Frieren|Dungeon Meshi|Oshi no Ko|Bocchi the Rock|Kaguya-sama Love is War|Horimiya|Your Lie in April|Violet Evergarden|Clannad|Anohana|Toradora|Fruits Basket|Kimi ni Todoke|Nana|Kamisama Kiss|Maid Sama|Oregairu|Rascal Does Not Dream|Quintessential Quintuplets|Rent-a-Girlfriend|Dress-Up Darling|Komi Can t Communicate|Hyouka|K-On|Love Live|Lucky Star|Nichijou|Saiki K|Grand Blue|GTO Great Teacher Onizuka|Kagurabachi|Dandadan|Kaiju No 8|Mashle|Wind Breaker|Sakamoto Days|Undead Unluck|Hell s Paradise|Zom 100|Shangri-La Frontier|Eminence in Shadow|Classroom of the Elite|Tomodachi Game|Kakegurui|Death Parade|Psycho-Pass|Monster|Pluto|Parasyte|Erased|Another|Higurashi|Mirai Nikki|Elfen Lied|Hellsing Ultimate|Berserk|Vagabond|Kingdom Anime|Golden Kamuy|Dororo|Made in Abyss|Tower of God|God of High School|Noblesse|Lookism|Cyberpunk Edgerunners Anime|Trigun|Rurouni Kenshin|Inuyasha|Yu Yu Hakusho|Sailor Moon|Cardcaptor Sakura|Digimon|Beyblade|Bakugan|Yu-Gi-Oh|Yo-Kai Watch|Doraemon|Crayon Shin-chan|Detective Conan|Lupin III|Astro Boy|Gundam|Gurren Lagann|Kill la Kill|Darling in the Franxx|Akame ga Kill|Fate Stay Night|Fate Zero|Black Butler|Ouran High School Host Club|Vampire Knight|Diabolik Lovers|Seraph of the End|Guilty Crown|Charlotte|Angel Beats|Plastic Memories|Orange|Ergo Proxy|Serial Experiments Lain|Texhnolyze|Mushishi|Natsume s Book of Friends|Barakamon|March Comes in Like a Lion|Chihayafuru|Bakuman|Food Wars|Toriko|Yakitate Japan|Initial D|Wangan Midnight|Redline|Baki|Kengan Ashura|Record of Ragnarok|Megalo Box|Ping Pong the Animation|Run with the Wind|Ao Ashi|Ace of Diamond|Eyeshield 21|Yowamushi Pedal|Prince of Tennis|Hikaru no Go|Drifters|Log Horizon|Grimgar|Goblin Slayer|DanMachi|Arifureta|Cautious Hero|Tsukimichi|Bofuri|Kuma Kuma Kuma Bear|Ascendance of a Bookworm|Apothecary Diaries|Spice and Wolf|Ancient Magus Bride|To Your Eternity|Ranking of Kings|Odd Taxi|Baccano|Durarara|K Project|Link Click|Heaven Official s Blessing|Grandmaster of Demonic Cultivation|Scissor Seven|Daily Life of the Immortal King|Fog Hill of Five Elements|Inazuma|Shaman King|Zatch Bell|Medabots|Sonic X|Kirby Right Back at Ya|Persona 5 Anime|NieR Automata Anime|Devilman Crybaby|Dorohedoro|Beastars|BNA|Little Witch Academia|FLCL|Panty and Stocking|Nichijou Komedi|Asobi Asobase|Daily Lives of High School Boys|Haven t You Heard I m Sakamoto|Way of the Househusband|Spy Classroom|Buddy Daddies|Lycoris Recoil|Vivy Fluorite Eye s Song|86 Eighty-Six|Aldnoah Zero|Valvrave|Macross|Full Metal Panic|Eureka Seven|RahXephon|Gargantia|Knights of Sidonia|Blame|Ajin|Gantz|Claymore|Deadman Wonderland|Btooom|Highschool of the Dead|Prison School|Food Wars Shokugeki'
    ),
  },
  {
    id: 'film_karakterleri',
    name: 'Film Karakterleri',
    description: 'Türk ve dünya sinemasının ikonik başrol ve kötü karakterleri',
    emoji: '🎭',
    badgeBg: '#b91c1c',
    badgeRing: '#7f1d1d',
    words: () => splitPipe(
      'İnek Şaban|Güdük Necmi|Damat Ferit|Mahmut Hoca|Badi Ekrem|Hafize Ana|Tosun Paşa|Şaban|Ramazan|Kibar Feyzo|Vecihi|Ziya|Yaşar Usta|Arif Işık|Komutan Logar|216|Ceku|Bob Marley Faruk|Garavel|Recep İvedik|Deli Emin|Asım Noyan|Hüseyin Badem|Müslüm Baba|Darth Vader|Luke Skywalker|Prenses Leia|Han Solo|Yoda|Obi-Wan Kenobi|Chewbacca|R2-D2|C-3PO|Kylo Ren|Rey|Darth Maul|Palpatine|Harry Potter|Hermione Granger|Ron Weasley|Albus Dumbledore|Severus Snape|Lord Voldemort|Rubeus Hagrid|Draco Malfoy|Sirius Black|Dobby|Bellatrix Lestrange|Frodo Baggins|Gandalf|Aragorn|Legolas|Gimli|Gollum|Sauron|Samwise Gamgee|Saruman|Bilbo Baggins|Jack Sparrow|Davy Jones|Hector Barbossa|Will Turner|Elizabeth Swann|Neo|Morpheus|Trinity|Ajan Smith|John Wick Karakteri|Dominic Toretto|Brian O Conner|Ethan Hunt|James Bond|Jason Bourne|Indiana Jones Karakteri|Lara Croft|Ellen Ripley|Sarah Connor|T-800 Terminatör|Marty McFly|Doktor Emmett Brown|Forrest Gump Karakteri|Vito Corleone|Michael Corleone|Tony Montana|Tyler Durden|Travis Bickle|Hannibal Lecter|Clarice Starling|Jack Torrance|Patrick Bateman|Jordan Belfort|Truman Burbank|Jack Dawson|Rose DeWitt Bukater|Maximus|William Wallace|Kral Leonidas|Akhilleus|Katniss Everdeen|Peeta Mellark|Paul Atreides|Chani|Baron Harkonnen|Jake Sully|Neytiri|Cooper|Murph|Dom Cobb|Robert Oppenheimer|Barbie Karakteri|Ken|Willy Wonka|Mad Hatter|Edward Makaseller|Beetlejuice|Stanley Ipkiss Maske|Ace Ventura Karakteri|Kevin McCallister|Rocky Balboa|Apollo Creed|Ivan Drago|Adonis Creed|Daniel LaRusso|Bay Miyagi|Rambo|Mad Max|Furiosa|Alan Grant|Ian Malcolm|King Kong Karakteri|Godzilla Karakteri|Optimus Prime|Bumblebee|Megatron|E.T. Uzaylı|Gizmo|Chucky Bebek|Freddy Krueger|Jason Voorhees|Michael Myers|Ghostface|Pennywise|Jigsaw|Samara Morgan|Drakula|Frankenstein Canavarı|Kurt Adam|Mumya İmhotep|Zorro|Robin Hood Karakteri|Sherlock Holmes Karakteri|Doktor Watson|Hercule Poirot|Benoit Blanc|V for Vendetta|Rorschach|Alan Turing|John Nash|John Keating|Andy Dufresne|Red|John Coffey|Paul Edgecomb|Oskar Schindler|Wladyslaw Szpilman|Guido Orefice|Django|Hans Landa|Gelin Beatrix Kiddo|Vincent Vega|Jules Winnfield|Mia Wallace|Jules|Leon|Mathilda|Amelie Poulain|Donnie Darko|Napoleon Dynamite|Borat|Austin Powers|Johnny English|Mr. Bean|Charlie Chaplin Şarlo|Groucho Marx|Mary Poppins|Cruella de Vil|Malefiz|Kaptan Kanca|Albus|Newt Scamander|Gellert Grindelwald|Shrek Karakteri|Eşek|Çizmeli Kedi Karakteri|Lord Farquaad|Sid|Manny|Diego|Scrat|Simba|Mufasa|Scar|Timon|Pumbaa|Woody|Buzz Işıkyılı|Nemo|Dori|Carl Fredricksen|Wall-E Karakteri|Remy|Po Panda|Dişsiz|Hıçkıdık|Elsa|Anna|Olaf|Moana Karakteri|Maui|Gru|Minyon Kevin|Şimşek McQueen|Mater|Bay İnanılmaz|Elastik Kız|Jack Skellington|Koralin|Chihiro|Totoro|Howl|Prenses Mononoke Karakteri|Ponyo Karakteri|Sonic Karakteri|Süper Mario Karakteri|Luigi|Bowser|Prenses Peach|Pikachu Film|Deadpool Karakteri|Wolverine Karakteri|Kaptan Amerika Karakteri|Demir Adam Karakteri'
    ),
  },
  {
    id: 'dizi_karakterleri',
    name: 'Dizi Karakterleri',
    description: 'Unutulmaz Türk ve yabancı dizi karakterleri',
    emoji: '🕵️',
    badgeBg: '#0284c7',
    badgeRing: '#0c4a6e',
    words: () => splitPipe(
      'Polat Alemdar|Memati Baş|Abdülhey|Süleyman Çakır|Laz Ziya|Mehmet Karahanlı|Kılıç|İskender Büyük|Pala|Güllü Erhan|Ezel Bayraktar|Ömer Uçar|Ramiz Karaeski|Eyşan|Cengiz Atay|Kerpeten Ali|Tefo|Bihter Ziyagil|Behlül Haznedar|Adnan Ziyagil|Firdevs Yöreoğlu|Nihal Ziyagil|Matmazel|Kanuni Sultan Süleyman|Hürrem Sultan|Pargalı İbrahim|Sümbül Ağa|Mahidevran|Şehzade Mustafa|Ali Rıza Bey|Ferhunde|Mecnun Çınar|İsmail Abi|Erdal Bakkal|Yavuz Hırsız|İskender Baba|Aksakallı Dede|Behzat Amir|Harun Komiser|Hayalet|Akbaba|Ercüment Çözer|Burhan Altıntop|Gaffur|Şahika Koçarslanlı|Volkan Sütçüoğlu|Aslı Sütçüoğlu|Yılmaz Gibi|İlkkan|Ersoy|Prens Bongomia|Agah Beyoğlu|Yamaç Koçovalı|İdris Koçovalı|Vartolu Sadettin|Cumali Koçovalı|Salih Koçovalı|Medet|Sarp Yılmaz|Mert Karadağ|Celal Baba|Ilgaz Kaya|Ceylin Erguvan|Pars Savcı|Eren Komiser|Ferit Korhan|Seyran|Kazım Ağa|Doğa|Fatih Ünal|Pembe Hanım|Abdullah Ünal|Kıvılcım|Alev|Azem Yücedağ|Dilber|Bahar Yavuzoğlu|Ertuğrul Gazi|Osman Bey|Bamsı Beyrek|Turgut Alp|Rıza Baba|Hüsnü Çoban|Mesut Güneri|Selin Komiser|Pembe Cennet Mahallesi|Yunus|Ferhat|Sultan Cennet|Usman Aga|Sinan Kaya|Ali Kemal|Kuzey Tekinoğlu|Güney Tekinoğlu|Yaman Koper|Mira Beylice|Poyraz Karayel Karakteri|Bahri Umman|Zülfikar|Taşkafa|Sefer|Ecevit|Bilal|Sarı|Ali Vefa|Ferman Hoca|Asya Yılmaz|Volkan Arslan|Derin|Haluk Güçlü|Meltem|Havuç Emre|Cevahir Kirişçi|Ulvi|Koyu Bilal|Fehmi Baba|Rukiye Anne|Pastacı Sami|Şahin|Bekçi Bekir|Walter White|Jesse Pinkman|Saul Goodman|Gus Fring|Mike Ehrmantraut|Hank Schrader|Skyler White|Jon Snow|Daenerys Targaryen|Tyrion Lannister|Arya Stark|Sansa Stark|Cersei Lannister|Jaime Lannister|Night King|Ned Stark|Khal Drogo|Daemon Targaryen|Rhaenyra Targaryen|Eleven|Mike Wheeler|Dustin Henderson|Steve Harrington|Jim Hopper|Vecna|Demogorgon|Profesör|Tokyo|Berlin Karakteri|Rio|Denver|Nairobi|Helsinki|Arturo|Seong Gi-hun|Front Man|Kang Sae-byeok|Rachel Green|Monica Geller|Phoebe Buffay|Joey Tribbiani|Chandler Bing|Ross Geller|Ted Mosby|Barney Stinson|Robin Scherbatsky|Marshall Eriksen|Lily Aldrin|Sheldon Cooper|Leonard Hofstadter|Penny|Howard Wolowitz|Michael Scott|Dwight Schrute|Jim Halpert|Pam Beesly|Jake Peralta|Raymond Holt|Rosa Diaz|Amy Santiago|Michael Scofield|Lincoln Burrows|T-Bag|Fernando Sucre|Alex Mahone|Sherlock Holmes Dizi|John Watson|Jim Moriarty|Thomas Shelby|Arthur Shelby|Alfie Solomons|Polly Gray|Jonas Kahnwald|Martha Nielsen|Rick Grimes|Daryl Dixon|Negan|Michonne|Glenn Rhee|Ragnar Lothbrok|Lagertha|Floki|Ivar the Boneless|Bjorn Ironside|Wednesday Addams|Enid Sinclair|Geralt of Rivia|Yennefer|Ciri|Jaskier|Homelander|Billy Butcher|Hughie Campbell|Starlight|Soldier Boy|Pablo Escobar|Marty Byrde|Dexter Morgan|Joe Goldberg|Assane Diop|Beth Harmon|Joel Miller|Ellie Williams|Din Djarin|Grogu Bebek Yoda|Lucifer Morningstar|Dean Winchester|Sam Winchester|Castiel|Damon Salvatore|Stefan Salvatore|Elena Gilbert|Klaus Mikaelson|Stiles Stilinski|Scott McCall|Gregory House|Harvey Specter|Mike Ross|Elliot Alderson|Ted Lasso Karakteri|Carmy Berzatto|Kendall Roy|Logan Roy|Rue Bennett|Jinx|Vi|Silco|Ekko Dizi|Caitlyn Dizi'
    ),
  },
  {
    id: 'cizgi_anime_karakterleri',
    name: 'Çizgi Film ve Anime Karakterleri',
    description: 'Anime kahramanları ve sevilen çizgi film yıldızları',
    emoji: '⚡',
    badgeBg: '#f97316',
    badgeRing: '#9a3412',
    words: () => splitPipe(
      'Naruto Uzumaki|Sasuke Uchiha|Sakura Haruno|Kakashi Hatake|Itachi Uchiha|Madara Uchiha|Obito Uchiha|Jiraiya|Tsunade|Orochimaru|Gaara|Hinata Hyuga|Rock Lee|Shikamaru|Minato Namikaze|Pain|Kurama|Monkey D. Luffy|Roronoa Zoro|Nami|Sanji|Usopp|Tony Tony Chopper|Nico Robin|Franky|Brook|Jinbe|Shanks|Portgas D. Ace|Trafalgar Law|Kaido|Beyazsakal|Karasakal|Eren Yeager|Mikasa Ackerman|Armin Arlert|Levi Ackerman|Erwin Smith|Hange Zoe|Reiner Braun|Zeke Yeager|Tanjiro Kamado|Nezuko Kamado|Zenitsu Agatsuma|Inosuke Hashibira|Kyojuro Rengoku|Giyu Tomioka|Shinobu Kocho|Tengen Uzui|Muzan Kibutsuji|Yuji Itadori|Satoru Gojo|Megumi Fushiguro|Nobara Kugisaki|Ryomen Sukuna|Kento Nanami|Yuta Okkotsu|Toji Fushiguro|Suguru Geto|Light Yagami|L Lawliet|Ryuk|Misa Amane|Son Goku|Vegeta|Gohan|Piccolo|Frieza|Cell|Majin Buu|Trunks|Krillin|Broly|Ichigo Kurosaki|Rukia Kuchiki|Sosuke Aizen|Kenpachi Zaraki|Byakuya Kuchiki|Toshiro Hitsugaya|Gon Freecss|Killua Zoldyck|Kurapika|Leorio|Hisoka|Meruem|Chrollo|Izuku Midoriya|Katsuki Bakugo|Shoto Todoroki|All Might|Shigaraki|Dabi|Edward Elric|Alphonse Elric|Roy Mustang|Ken Kaneki|Denji|Power|Makima|Aki Hayakawa|Pochita|Loid Forger|Yor Forger|Anya Forger|Shoyo Hinata|Tobio Kageyama|Yoichi Isagi|Rin Itoshi|Seishiro Nagi|Sung Jin-Woo|Saitama|Genos|Tatsumaki|King|Mob Shigeo|Kirito|Asuna|Thorfinn|Askeladd|Jotaro Kujo|Dio Brando|Giorno Giovanna|Joseph Joestar|Natsu Dragneel|Erza Scarlet|Gray Fullbuster|Lucy Heartfilia|Asta|Yuno|Yami Sukehiro|Meliodas|Escanor|Ban|Senku Ishigami|Mikey Manjiro|Osamu Dazai|Chuuya Nakahara|Gintoki Sakata|Koro Sensei|Spike Spiegel|Shinji Ikari|Asuka Langley|Lelouch Lamperouge|Rintaro Okabe|Subaru Natsuki|Rem|Rimuru Tempest|Frieren Karakteri|Fern|Himmel|Guts|Griffith|Tsubasa Ozora|Kojiro Hyuga|Genzo Wakabayashi|Taro Misaki|Yugi Muto|Seto Kaiba|Takao Kinomiya|Kai Hiwatari|Dan Kuso|Sünger Bob|Patrick Yıldız|Squidward|Bay Yengeç|Plankton|Sandy|Tom Kedi|Jerry Fare|Bugs Bunny Karakteri|Daffy Duck Karakteri|Tweety|Sylvester|Scooby-Doo Karakteri|Shaggy|Velma|Fred|Daphne|Fred Çakmaktaş|Barney Moloztaş|Şirin Baba|Şirine|Gargamel|Azman|Ben Tennyson|Gwen Tennyson|Büyükbaba Max|Kevin Levin|Gumball Watterson|Darwin Watterson|Anais|Nicole|Richard|Mordecai|Rigby|Benson|Skips|Kas Adam|Dipper Pines|Mabel Pines|Amca Stan|Bill Cipher|Finn|Jake Köpek|Buz Kralı|Prenses Ciklet|Marceline|Phineas|Ferb|Ajan P Perry|Doofenshmirtz|Aang|Katara|Sokka|Toph|Zuko|Amca Iroh|Azula|Appa|Kral Şakir Karakteri|Fil Necati|Remzi|Canan|Kadriye|Mirket|Hayri|Kamil|Akın|Mert|Sevim|Hale|Keloğlan|Bilgecan Dede|Uzun|Huysuz|Balkız|Pepee Karakteri|Şila|Niloya Karakteri|Mete|Tospik|Kukuli Karakteri|Minky|Tinky|Samuray Jack Karakteri|Aku|Blossom|Bubbles|Buttercup|Mojo Jojo|Dexter|Dee Dee|Johnny Bravo Karakteri|Cesur Köpek|Oggy|Red Kit Karakteri|Daltonlar|Temel Reis Karakteri|Safinaz|Kabasakal|Pembe Panter Karakteri|Garfield Karakteri|Odie|Leonardo|Michelangelo|Donatello|Raphael|Usta Splinter|Shredder|Homer Simpson|Bart Simpson|Lisa Simpson|Marge Simpson|Rick Sanchez|Morty Smith|Uğur Böceği Marinette|Kara Kedi Adrien|Maşa|Koca Ayı|Mickey Mouse|Donald Duck|Goofy|Minnie Mouse|Winnie the Pooh Karakteri|Tigger|Eeyore|Heidi Karakteri|Peter|Doraemon Karakteri|Nobita'
    ),
  },
  {
    id: 'super_kahramanlar',
    name: 'Süper Kahramanlar',
    description: 'Dünyayı kurtaran ikonik süper kahramanlar, ekipler ve kostümler',
    emoji: '🦸',
    badgeBg: '#2563eb',
    badgeRing: '#1e3a8a',
    words: () => readMoleCategory('super_kahramanlar'),
  },
  {
    id: 'marvel_dc',
    name: 'Marvel ve DC',
    description: 'Marvel ve DC evrenlerinin kahramanları, kötüleri ve mekânları',
    emoji: '🛡️',
    badgeBg: '#dc2626',
    badgeRing: '#7f1d1d',
    words: () => [
      ...readMoleCategory('marvel_dc'),
      ...splitPipe('Demir Adam Zırhı|Kaptan Amerika Kalkanı|Thor Çekici|Hulk Yumruğu|Örümcek Adam Ağı|Kara Panter Pençesi|Doktor Strange Portalı|Wanda Büyüsü|Loki Tacı|Thanos Eldiveni|Deadpool Kılıcı|Wolverine Pençesi|Magneto Kaskı|Profesör X|Fırtına Storm|Cyclops Gözlüğü|Groot|Roket Rakun|Star-Lord|Gamora|Drax|Ant-Man|Wasp|Hawkeye Oku|Black Widow|Shang-Chi|Moon Knight|Daredevil Maskesi|Punisher|Venom Simbiyotu|Carnage|Yeşil Cin|Doktor Ahtapot|Mysterio|Batman Pelerini|Joker Gülüşü|Harley Quinn Sopası|Süpermen Pelerini|Wonder Woman Kalkanı|Flash Yıldırımı|Aquaman Mızrağı|Cyborg|Green Lantern|Nightwing|Robin|Catwoman|Penguin|Riddler|Bane|Scarecrow|Poison Ivy|Deathstroke|Lex Luthor|Darkseid|Shazam|Black Adam|Constantine|Peacemaker'),
    ],
  },
  {
    id: 'video_oyunlari',
    name: 'Video Oyunları',
    description: 'PC, konsol ve mobil dünyanın en popüler video oyunları',
    emoji: '🎮',
    badgeBg: '#7c3aed',
    badgeRing: '#4c1d95',
    words: () => readMoleCategory('video_oyunlari'),
  },
  {
    id: 'video_oyun_karakterleri',
    name: 'Video Oyunu Karakterleri',
    description: 'Oyun tarihine damga vurmuş kahramanlar ve efsanevi boss’lar',
    emoji: '🕹️',
    badgeBg: '#4f46e5',
    badgeRing: '#312e81',
    words: () => splitPipe(
      'Mario|Luigi|Prenses Peach|Bowser|Yoshi|Toad|Wario|Waluigi|Donkey Kong|Link|Prenses Zelda|Ganondorf|Kirby|Samus Aran|Fox McCloud|Captain Falcon|Isabelle|Tom Nook|Sonic the Hedgehog|Tails|Knuckles|Shadow the Hedgehog|Dr. Eggman|Amy Rose|Pac-Man|Mega Man|Ryu|Ken Masters|Chun-Li|Akuma|M. Bison|Guile|Scorpion|Sub-Zero|Raiden|Liu Kang|Johnny Cage|Kitana|Shao Kahn|Shang Tsung|Kazuya Mishima|Jin Kazama|Heihachi Mishima|Kratos|Atreus|Freya|Thor God of War|Odin God of War|Nathan Drake|Elena Fisher|Sully|Joel|Ellie|Abby|Aloy|Jin Sakai|Ratchet|Clank|Sackboy|Astro Bot|Sly Cooper|Jak|Daxter|Cole MacGrath|Deacon St. John|Master Chief|Cortana|Marcus Fenix|Doom Slayer|B.J. Blazkowicz|Gordon Freeman|Alyx Vance|G-Man|Chell|GLaDOS|Wheatley|Heavy|Scout|Spy|Medic|Engineer|Pyro|Sniper|Soldier|Demoman|Arthur Morgan|John Marston|Dutch van der Linde|Sadie Adler|Micah Bell|CJ Carl Johnson|Tommy Vercetti|Niko Bellic|Michael De Santa|Franklin Clinton|Trevor Philips|Big Smoke|Ryder|Geralt|Ciri Witcher|Yennefer Witcher|Triss Merigold|Vesemir|Dandelion|V Cyberpunk|Johnny Silverhand|Panam Palmer|Judy Alvarez|Adam Smasher|Ezio Auditore|Altair|Connor Kenway|Edward Kenway|Bayek|Kassandra|Eivor|Basim|Desmond Miles|Sam Fisher|Vaas Montenegro|Pagan Min|Joseph Seed|Anton Castillo|Aiden Pearce|Marcus Holloway|Rayman|Rabbids|Solid Snake|Big Boss|Raiden Metal Gear|Revolver Ocelot|Quiet|Sam Porter Bridges|Leon S. Kennedy|Claire Redfield|Chris Redfield|Jill Valentine|Albert Wesker|Ada Wong|Ethan Winters|Lady Dimitrescu|Nemesis|Mr. X|Dante|Vergil|Nero|Bayonetta|2B|9S|A2|Cloud Strife|Sephiroth|Tifa Lockhart|Aerith Gainsborough|Barret|Tidus|Yuna|Noctis|Clive Rosfield|Sora|Riku|Kairi|Joker Persona|Morgana|Yu Narukami|Kazuma Kiryu|Goro Majima|Ichiban Kasuga|Agent 47|Max Payne|Alan Wake|Jesse Faden|Isaac Clarke|Commander Shepard|Garrus Vakarian|Tali|Liara|Vault Boy|Dogmeat|Dragonborn|Alduin|Paarthurnax|Solaire of Astora|Artorias|Malenia|Radahn|Ranni|Blaidd|Melina|Wolf Sekiro|Genichiro|Hunter Bloodborne|Lady Maria|Lara Croft Oyun|Duke Nukem|Crash Bandicoot|Coco Bandicoot|Neo Cortex|Spyro|Sackboy Karakteri|Steve Minecraft|Alex Minecraft|Herobrine|Creeper Karakteri|Enderman Karakteri|Jett|Reyna|Sage|Phoenix|Sova|Omen|Cypher|Killjoy|Raze|Viper|Chamber|Neon|Fade|Gekko|Iso|Clove|Brimstone|Breach|Skye|Yoru|Astra|KAY/O|Harbor|Deadlock|Vyse|Tracer|Genji|Mercy|D.Va|Reaper|Widowmaker|Reinhardt|Hanzo|Winston|Mei|Lucio|Soldier 76|Sombra|Kiriko|Captain Price|Ghost|Soap MacTavish|Gaz|Alex Mason|Frank Woods|Victor Reznov|Makarov|Jonesy|Peely|Fishstick|Midas|Meowscles|Raven|Drift|Impostor|Crewmate|Fall Guy|Freddy Fazbear|Bonnie|Chica|Foxy|Springtrap|Golden Freddy|Huggy Wuggy|Bendy|Baldi|Hello Neighbor|Slender Man|Siren Head|Sans|Papyrus|Frisk|Undyne|Toriel|Flowey|Cuphead|Mugman|King Dice|Shovel Knight|Hollow Knight|Hornet|Madeline|Zagreus|Hades Karakteri|Ori|Niko OneShot|Peppino|Dave Crazy|Peashooter|Red Angry Birds|Chuck|Bomb|Shelly|Colt|El Primo|Spike|Leon Brawl|Crow|Edgar|Mortis|Bibi|Nita|Jessie|Dynamike|Barley|Poco|Frank|Piper|Pam|Bo|Tick|8-Bit|Emz|Stu|Surge|Fang|Kit|Barbarian|Archer Queen|Hog Rider|P.E.K.K.A|Mega Knight|Goblin|Giant|Wizard|Valkyrie|Prince|Dark Prince|Balloon|Miner|Bandit|Electro Wizard|Lumberjack|Log|Talking Tom|Subway Surfer Jake|Om Nom|Pou|Gacha'
    ),
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    description: 'Bloklar, yaratıklar, biyomlar, eşyalar ve Nether / End dünyası',
    emoji: '⛏️',
    badgeBg: '#16a34a',
    badgeRing: '#14532d',
    words: () => readMoleCategory('minecraft'),
  },
  {
    id: 'pokemon',
    name: 'Pokémon',
    description: 'Pikachu’dan efsanevi Pokémon’lara, toplara ve eğitmenlere',
    emoji: '🔴',
    badgeBg: '#ef4444',
    badgeRing: '#991b1b',
    words: () => readMoleCategory('pokemon'),
  },
  {
    id: 'league_of_legends',
    name: 'League of Legends',
    description: 'Şampiyonlar, eşyalar, koridorlar ve Sihirdar Vadisi unsurları',
    emoji: '⚔️',
    badgeBg: '#0ea5e9',
    badgeRing: '#1e3a8a',
    words: () => readMoleCategory('league_of_legends'),
  },
  {
    id: 'kitaplar_romanlar',
    name: 'Kitaplar ve Romanlar',
    description: 'Türk ve dünya edebiyatının en ünlü kitapları ve romanları',
    emoji: '📖',
    badgeBg: '#0d9488',
    badgeRing: '#115e59',
    words: () => splitPipe(
      'Küçük Prens|Suç ve Ceza|Sefiller|1984|Hayvan Çiftliği|Simyacı|Şeker Portakalı|Fareler ve İnsanlar|Dönüşüm|Satranç|Bilinmeyen Bir Kadının Mektubu|Olağanüstü Bir Gece|Kürk Mantolu Madonna|İçimizdeki Şeytan|Kuyucaklı Yusuf|Çalıkuşu|Acımak|Yeşil Gece|Yaprak Dökümü Romanı|Aşk-ı Memnu Romanı|Mai ve Siyah|Eylül|Araba Sevdası|İntibah|Cezmi|Felatun Bey ile Rakım Efendi|Taaşşuk-ı Talat ve Fitnat|Sergüzeşt|Şıpsevdi|Kuyruklu Yıldız Altında Bir İzdivaç|Sinekli Bakkal|Ateşten Gömlek|Vurun Kahpeye|Yaban|Kiralık Konak|Sodom ve Gomore|Ankara|Dokuzuncu Hariciye Koğuşu|Fatih Harbiye|Matmazel Noraliya nın Koltuğu|Saatleri Ayarlama Enstitüsü|Huzur|Tutunamayanlar|Tehlikeli Oyunlar|Bir Bilim Adamının Romanı|İnce Memed|Yer Demir Gök Bakır|Ağrıdağı Efsanesi|Bereketli Topraklar Üzerinde|Devlet Ana|Yorgun Savaşçı|Esir Şehrin İnsanları|Karartma Geceleri|Hababam Sınıfı Romanı|Puslu Kıtalar Atlası|Suskunlar Romanı|Afrasiyab ın Hikayeleri|Benim Adım Kırmızı|Kar|Masumiyet Müzesi|Kara Kitap|Cevdet Bey ve Oğulları|Sessiz Ev|Yeni Hayat Romanı|Kafamda Bir Tuhaflık|Veba Geceleri|Aşk|Baba ve Piç|İskender|Ustam ve Ben|Serenad|Huzursuzluk|Kardeşimin Hikayesi|Mutluluk|Leyla nın Evi|Son Ada|Göğü Delen Adam|Kırmızı Saçlı Kadın|Fakat Müzeyyen Bu Derin Bir Tutku|Aylak Adam|Anayurt Oteli Romanı|Parasız Yatılı|Sevgili Arsız Ölüm|Berci Kristin Çöp Masalları|Hakkari de Bir Mevsim|Korsan Çıkmazı|Gölgesizler|Bin Hüzünlü Haz|Ölmeye Yatmak|Fikrimin İnce Gülü|Tuhaf Bir Kadın|Buzul Çağının Virüsü|Gece|Kılavuz|Karanlıkta İlk Işık|Savaş ve Barış|Anna Karenina|İnsan Ne İle Yaşar|Diriliş|Karamazov Kardeşler|Budala|Yeraltından Notlar|Kumarbaz|Beyaz Geceler|Babalar ve Oğullar|Ölü Canlar|Palto|Burun|Oblomov|Vadideki Zambak|Goriot Baba|Kırmızı ve Siyah|Parma Manastırı|Madame Bovary|Monte Kristo Kontu Romanı|Üç Silahşörler Romanı|Notre Dame ın Kamburu Romanı|Seksen Günde Devri Alem|Denizler Altında Yirmi Bin Fersah|Dünyanın Merkezine Yolculuk|Aya Yolculuk|Esrarlı Ada|Don Kişot|İlahi Komedya|Hamlet|Romeo ve Juliet|Macbeth|Othello|Kral Lear|Bir Yaz Gecesi Rüyası|Venedik Taciri|Robinson Crusoe|Gulliver in Gezileri|Gurur ve Önyargı Romanı|Aşk ve Gurur|Jane Eyre|Uğultulu Tepeler|Frankenstein|Drakula Romanı|Dorian Gray in Portresi|İki Şehrin Hikayesi|Oliver Twist|Büyük Umutlar|David Copperfield|Bir Noel Şarkısı|Hazine Adası|Dr. Jekyll ve Mr. Hyde|Sherlock Holmes Kızıl Dosya|Baskervillerin Tazısı|Doğu Ekspresinde Cinayet Romanı|On Kişiydiler|Alice Harikalar Diyarında Romanı|Peter Pan Romanı|Oz Büyücüsü|Tom Sawyer ın Maceraları|Huckleberry Finn|Moby Dick|Yaşlı Adam ve Deniz|Çanlar Kimin İçin Çalıyor|Silahlara Veda|Muhteşem Gatsby Romanı|Gazap Üzümleri|Çavdar Tarlasında Çocuklar|Bülbülü Öldürmek|Fahrenheit 451|Cesur Yeni Dünya|Otomatik Portakal Romanı|Guguk Kuşu Romanı|Yüzyıllık Yalnızlık|Kırmızı Pazartesi|Kolera Günlerinde Aşk|Körlük|Bilinmeyen Adanın Öyküsü|Yabancı|Veba|Düşüş|Siddhartha|Bozkırkurdu|Çanakkale Mahşeri|Şu Çılgın Türkler|Nutuk|Safahat|Çile|Memleketimden İnsan Manzaraları|Üvercinka|Göğe Bakma Durağı|Sevda Sözleri|Sapiens|Homo Deus|Kozmos|Zamanın Kısa Tarihi|Atomik Alışkanlıklar|Zengin Baba Yoksul Baba|İknanın Psikolojisi|Düşün ve Zengin Ol|Savaş Sanatı|Prens Machiavelli|Devlet Platon|Ütopya|Sofie nin Dünyası|Uçurtma Avcısı|Bin Muhteşem Güneş|Ve Dağlar Yankılandı|Gülün Adı|Da Vinci Şifresi|Melekler ve Şeytanlar|Cehennem|Kayıp Sembol|Başlangıç|Percy Jackson Şimşek Hırsızı|Narnia Günlükleri|Altın Pusula|Eragon|Rüzgarın Adı|Sissoylu|Kralların Yolu|Zaman Çarkı|Dune Romanı|Vakıf|Ben Robot|Otostopçunun Galaksi Rehberi|Ender in Oyunu|Yerdeniz Büyücüsü|Koralin Romanı|Saftirik Greg in Günlüğü|Charlie nin Çikolata Fabrikası Romanı|Matilda|Büyük Dost Canavar|Siyah İnci|Beyaz Diş|Vahşetin Çağrısı|Martı Jonathan Livingston|Momo|Bitmeyecek Öykü|Dedektif Kurukafa|Kızıl Yükseliş|Gölge ve Kemik|Kargalar Meclisi|Cam Şato|Labirent Romanı|Açlık Oyunları Romanı|Alacakaranlık Romanı|Aynı Yıldızın Altında Romanı'
    ),
  },
  {
    id: 'masallar',
    name: 'Masallar',
    description: 'Klasik dünya masalları, Anadolu masalları ve fabllar',
    emoji: '🏰',
    badgeBg: '#a855f7',
    badgeRing: '#6b21a8',
    words: () => expandCombos(
      'Kırmızı Başlıklı Kız|Pamuk Prenses|Külkedisi|Uyuyan Güzel|Rapunzel|Hansel ve Gretel|Pinokyo Masalı|Çizmeli Kedi Masalı|Çirkin Ördek Yavrusu|Kibritçi Kız|Kurşun Asker|Karlar Kraliçesi|Küçük Deniz Kızı Masalı|Kral Çıplak|Bezelye Tanesi ve Prenses|Parmak Kız|Bremen Mızıkacıları|Fareli Köyün Kavalcısı|Kurbağa Prens|Altın Kaz|Rumpelstiltskin|Uyuyan Prenses|On İki Dans Eden Prenses|Kurt ve Yedi Küçük Oğlak|Üç Küçük Domuzcuk|Goldilocks ve Üç Ayı|Jack ve Fasulye Sırığı|Parmak Çocuk|Güzel ve Çirkin Masalı|Mavi Sakal|Kedi ile Fare|Alaaddin in Sihirli Lambası|Ali Baba ve Kırk Haramiler|Sinbad ın Yedi Yolculuğu|Binbir Gece Masalları|Şehrazat|Uçan Halı Masalı|Keloğlan ve Dev|Keloğlan ile Sihirli Tas|Keloğlan ve Altın Elma|Keloğlan ile Konuşan Eşek|Tuz Kadar Sevgi|Zümrüdüanka Kuşu|Kaf Dağı|Sihirli Nar|Üç Turunçlar|Nar Tanesi|Altın Bülbül|Ağlayan Nar ile Gülen Ayva|Tembel Ahmet|Akıllı Kız|Dev Anası|Sihirli Yüzük|Sihirli Ayna Masalı|Sihirli Değnek|Sihirli Fasulye|Cam Ayakkabı|Zehirli Elma|Uçan Süpürge|Konuşan Ayna|Altın Yumurtlayan Tavuk|Ağustos Böceği ile Karınca|Kaplumbağa ile Tavşan|Karga ile Tilki|Aslan ile Fare|Tilki ile Leylek|Kurt ile Kuzu|Yalancı Çoban|Şehir Faresi ile Tarla Faresi|Kurt ile Köpek|Tilki ile Üzümler|Kurbağa ile Öküz|Eşek ile Tuz Çuvalı|Ayı ile İki Arkadaş|Tavus Kuşu ile Turna|Arı ile Güvercin|Köpek ile Gölgesi|Oduncu ile Altın Balta|Nasreddin Hoca ve Kazan|Ya Tutarsa|Bindiği Dalı Kesmek|Parayı Veren Düdüğü Çalar|Kedi Buradaysa Ciğer Nerede|Ye Kürküm Ye|Eşekten Düşen Hoca|Ayı Kuyudan Çıkarmak|İpe Un Sermek|Dede Korkut Hikayeleri|Boğaç Han|Deli Dumrul|Bamsı Beyrek Masalı|Tepegöz|Salur Kazan|Kan Turalı|Basat|Kerem ile Aslı|Ferhat ile Şirin Masalı|Tahir ile Zühre|Arzu ile Kamber|Leyla ile Mecnun Masalı|Yusuf ile Züleyha|Kral Midas ın Kulakları|Aşil in Topuğu|Truva Atı Masalı|Büyük Ejderha|Gökten Üç Elma Düştü|Evvel Zaman İçinde|Kralın Kızı|Peri Padişahı|Kırk Gün Kırk Gece|Sihirli Pelerin|Görünmezlik Şapkası|Altın Anahtar|Büyülü Orman|Konuşan Kuş|Gümüş Geyik|Kayıp Taç|Cücelerin Madeni|Cadının Evi|Şekerden Ev|Balkabağı Arabası|Gece Yarısı Çanı|Kristal Saray|Buzdan Kale|Ateş Kuşu|Deniz Padişahı|Yedi Başlı Ejderha|Büyülü Kuyu|Dilek Ağacı Masalı|Kayıp Prens|Altın Saçlı Kız|Yıldız Tozu Masalı|Güneşin Kızı|Ayın Oğlu|Rüzgarın Sırrı|Bulutların Üstündeki Şato|Ejderha Yumurtası|Sihirli Flüt|Konuşan Kılıç|Büyülü Halı|Zaman Kumu|Uykucu Dev|İyilik Perisi|Kötü Kalpli Kraliçe|Cesur Terzi|Yedi Karga|Yaban Kuğuları|Kırmızı Ayakkabılar|Bülbül ile İmparator|Çoban Kız ile Baca Temizleyicisi|Fındıkkıran|Mutlu Prens|Bencil Dev|Bülbül ile Gül|Aliş ile Maviş|Gümüş Çizmeler|Uçan Sandık|Sihirli Çakmaktaş|Demir Hans|Kar Beyaz ile Gül Kırmızı|Altın Kuş|Su Perisi|Orman Cinleri|Altın Tarlalar|Küçük Çoban|Büyülü Kitap',
      [
        [['Sihirli', 'Büyülü', 'Altın', 'Kayıp', 'Gizli'], ['Şato', 'Orman', 'Taç', 'Elma', 'Lamba', 'Anahtar', 'Kule', 'Göl', 'Ada', 'Kılıç', 'Ayna', 'Kitap']],
      ]
    ),
  },
  {
    id: 'mitolojik_karakterler',
    name: 'Mitolojik Karakterler',
    description: 'Yunan, İskandinav, Mısır ve Türk mitolojisinin efsanevi figürleri',
    emoji: '🔱',
    badgeBg: '#d97706',
    badgeRing: '#78350f',
    words: () => expandCombos(
      'Zeus|Poseidon|Hades|Athena|Apollon|Artemis|Ares|Afrodit|Hermes|Hera|Hephaistos|Demeter|Dionysos|Hestia|Persephone|Kronos|Atlas|Prometheus|Pandora|Herkül|Aşil|Odysseus|Perseus|Theseus|Orpheus|İkarus|Daedalus|Kral Midas|Narcissus|Medusa|Minotor|Pegasus|Kerberos|Hidra|Kiklop|Siren|Sentor|Sfenks|Anka Kuşu|Grifon|Kimera|Kraken|Harpya|Satir|Nemf|Kaos|Gaia|Uranüs Mitoloji|Eros|Nike|Nemesis|Hekate|Morpheus Mitoloji|Hypnos|Thanatos|Kharon|Helios|Selene|Eos|Pan|Asklepios|Kassandra Mitoloji|Hektor|Paris|Helen|Agamemnon|Menelaos|Patroklos|Aeneas|Odin|Thor|Loki|Freya|Frigg|Baldur|Tyr|Heimdall|Hel|Fenrir|Jormungandr|Sleipnir|Valkür|Ymir|Surtur|Mimir|Idunn|Skadi|Njord|Bragi|Forseti|Freyr|Ratatoskr|Nidhogg|Huginn|Muninn|Valhalla|Yggdrasil|Asgard|Midgard|Ragnarok|Ra|Anubis|Osiris|İsis|Horus|Seth|Thoth|Bastet|Sekhmet|Hathor|Sobek|Ptah|Amun|Maat|Nut|Geb|Apophis|Scarab|Firavun|Büyük Sfenks|Gök Tengri|Ülgen|Erlik Han|Umay Ana|Kayra Han|Mergen|Kızagan|Ay Ata|Gün Ana|Al Karısı|Tepegöz Mitoloji|Şahmaran Mitoloji|Bozkurt Asena|Ergenekon|Oğuz Kağan|Bükrek|Sangal|Yel Ana|Su İyesi|Orman İyesi|Ev İyesi|Ağaç Ata|Tulpar|Zümrüdüanka|Huma Kuşu|Simurg|Gılgamış|Enkidu|İştar|Marduk|Tiamat|Enki|Enlil|Şamaş|Ahura Mazda|Rüstem|Sührab|Amaterasu|Susanoo|Tsukuyomi|Raijin|Fujin|Kitsune|Tengu|Oni|Kappa|Tanuki|Orochi|Izanagi|Izanami|Sun Wukong|Jade İmparatoru|Nuwa|Guanyin|Çin Ejderhası|Brahma|Vişnu|Şiva|Ganeşa|Krişna|Rama|Hanuman|Kali|Lakshmi|Sarasvati|Indra|Garuda|Quetzalcoatl|Kukulkan|Tezcatlipoca|Huitzilopochtli|Tlaloc|Cthulhu|Kral Arthur Mitoloji|Merlin Mitoloji|Morgana|Lancelot|Excalibur|Beowulf|Grendel|Cu Chulainn|Morrigan|Dagda|Lugh|Baba Yaga|Perun|Veles|Koschei|Domovoy|Rusalka|Jüpiter Mitoloji|Mars Mitoloji|Venüs Mitoloji|Neptün Mitoloji|Plüton Mitoloji|Merkür Mitoloji|Satürn Mitoloji|Juno|Minerva|Diana|Vulcan|Bacchus|Cupid|Janus|Fortuna|Romulus|Remus|Golem|Banshee|Leprikon|Troll|Goblin Mitoloji|Elf Mitoloji|Cüce Mitoloji|Ejderha Mitoloji|Vampir Mitoloji|Kurt Adam Mitoloji|Deniz Kızı Mitoloji|Tek Boynuzlu At|Buz Devi|Ateş Devi|Gök Tanrısı|Deniz Tanrısı|Savaş Tanrısı|Bilgelik Tanrıçası|Aşk Tanrıçası|Güneş Tanrısı|Yeraltı Tanrısı|Fırtına Tanrısı',
      [
        [['Antik', 'Efsanevi', 'Altın', 'Karanlık'], ['Tanrı', 'Savaşçı', 'Canavar', 'Tapınak', 'Efsane']],
      ]
    ),
  },
  {
    id: 'kurgusal_esya_gucler',
    name: 'Kurgusal Eşyalar ve Güçler',
    description: 'Işın kılıcı, Tek Yüzük, görünmezlik pelerini, ışınlanma ve süper güçler',
    emoji: '🪄',
    badgeBg: '#8b5cf6',
    badgeRing: '#4c1d95',
    words: () => expandCombos(
      'Işın Kılıcı|Tek Yüzük|Görünmezlik Pelerini|Mürver Asa|Çapulcu Haritası|Zaman Döndürücü|Altın Snitch|Nimbus 2000|Ateşoku Süpürgesi|Seçmen Şapka|Düşünseli|Felsefe Taşı|Hortkuluk|Patronus Büyüsü|Expelliarmus|Lumos|Wingardium Leviosa|Mjölnir|Stormbreaker|Sonsuzluk Eldiveni|Zaman Taşı|Uzay Taşı|Güç Taşı|Gerçeklik Taşı|Ruh Taşı|Zihin Taşı|Vibranyum Kalkan|Ark Reaktörü|Demir Adam Zırhı|Örümcek Ağı Atıcı|Örümcek Hissi|Agamotto Gözü|Doktor Strange Pelerini|Tesseract|Batmobil|Batarang|Yarasa Sinyali|Kriptonit|Doğruluk Kemeri|Yeşil Fener Yüzüğü|Üç Dişli Mızrak|Hız Gücü|Omnitrix|Ultimatrix|Poké Topu|Usta Top|Süper Top|Ölüm Defteri|Sharingan|Rinnegan|Byakugan|Rasengan|Chidori|Kage Bunshin|Kamehameha|Süper Saiyan|Ejder Topları|Şeytan Meyvesi|Gomu Gomu|Haki|Gear 5|Bankai|Zanpakuto|Nen Gücü|Alan Genişletmesi|Sonsuz Boşluk|Nefes Tekniği|Güneş Nefesi|Su Nefesi|Yıldırım Nefesi|Dikey Manevra Ekipmanı|Kurucu Dev Gücü|Simya Çemberi|Master Sword|Triforce|Kaos Zümrütleri|Süper Yıldız|Ateş Çiçeği|Portal Silahı|Yerçekimi Silahı|Elmas Kazma Kurgusal|Ender İncisi|Büyü Masası|Ölümsüzlük Totemi|Nether Portalı|Güç Yıldız Savaşları|Ölüm Yıldızı|Millennium Falcon|TARDIS|Sonik Tornavida|DeLorean Zaman Makinesi|Nöralizer|Proton Paketi|Kırmızı Hap|Mavi Hap|Dönen Topaç|Jumanji Tahtası|Uçan Kaykay|Kaptan Kanca Kancası|Excalibur Kılıcı|Pandora nın Kutusu|Zeus un Yıldırımı|Poseidon un Mızrağı|Hades in Miğferi|Hermes in Kanatlı Sandaletleri|Medusa nın Bakışı|Midas ın Dokunuşu|Sihirli Lamba|Uçan Halı Kurgusal|Sihirli Değnek Kurgusal|Kristal Küre|İksir|Şifa İksiri|Görünmezlik İksiri|Aşk İksiri|Zaman Makinesi Kurgusal|Işınlanma|Zaman Durdurma|Zaman Yolculuğu|Uçma Gücü|Görünmez Olma|Zihin Okuma|Telekinezi|Telepati|Ateş Bükme|Su Bükme|Toprak Bükme|Hava Bükme|Buz Gücü|Yıldırım Gücü|Işık Hızı|Süper Güç|Süper Hız|Lazer Göz|X-Ray Görüş|Şekil Değiştirme|İyileşme Faktörü|Ölümsüzlük|Klonlama|Gölge Kontrolü|Yerçekimi Kontrolü|Manyetizma|Ses Dalgaları|Rüya Kontrolü|Boyut Kapısı|Portal Açma|Kalkan Oluşturma|Enerji Patlaması|Zehir Bağışıklığı|Hayvanlarla Konuşma|Doğa Kontrolü|Hava Durumu Kontrolü|Büyü Kitabı|Büyü Asası|Ejderha Zırhı|Buz Kılıcı|Alev Kılıcı|Gölge Pelerini|Sihirli Yüzük|Sihirli Kolye|Sihirli Tılsım|Ruh Taşı Kurgusal|Can İksiri|Mana İksiri|Büyü Parşömeni|Sihirli Pusula|Zaman Kum Saati|Geleceği Görme|Geçmişi Görme|Astral Seyahat|Duygu Kontrolü|İllüzyon|Hipnoz|Şok Dalgası|Enerji Kılıcı|Plazma Kalkanı|Hologram|Nanoteknoloji Zırh|Jetpack|Lazer Tabancası|Işınlanma Yüzüğü|Güneş Kalkanı|Ay Taşı|Yıldız Haritası Kurgusal',
      [
        [['Alev', 'Buz', 'Yıldırım', 'Gölge', 'Işık', 'Zaman', 'Ruh', 'Ejderha', 'Yıldız', 'Kozmik', 'Kristal'], ['Kılıcı', 'Kalkanı', 'Asası', 'Yüzüğü', 'Pelerini', 'İksiri', 'Tılsımı', 'Taşı', 'Küresi']],
      ]
    ),
  },
  {
    id: 'bayram_kutlama',
    name: 'Bayramlar ve Kutlamalar',
    description: 'Doğum günleri, düğünler, yılbaşı, dini ve milli bayramlar',
    emoji: '🎉',
    badgeBg: '#f59e0b',
    badgeRing: '#b45309',
    words: () => [
      ...readMoleCategory('bayram_kutlama'),
      ...splitPipe('Doğum Günü Sürprizi|Pasta Üflemek|Mum Söndürmek|Balon Patlatma|Konfeti Yağmuru|Havai Fişek Gösterisi|Yeni Yıl Geri Sayımı|Yılbaşı Çekilişi|Tombala Gecesi|Bayram Sabahı|Bayram Kahvaltısı|Bayram Namazı|Bayram Ziyareti|El Öpme Harçlığı|Şeker Toplama|Kolonya İkramı|Baklava İkramı|İftar Topu|İftar Sofrası|Sahur Davulcusu|Kandil Gecesi|Kına Yakma|Gelin Alma|Düğün Konvoyu|Damat Halayı|Takı Kurdelesi|Nikâh Şahidi|Nişan Yüzüğü|İsteme Kahvesi|Tuzlu Kahve|Söz Kesme|Mezuniyet Balosu|Kep Fırlatma|Diploma Töreni|Ödül Gecesi|Kupa Kaldırma|Şampiyonluk Turu|Meşale Yakma|Fener Alayı Yürüyüşü|Resmigeçit|Çelenk Bırakma|Okul Müsameresi|Şiir Dinletisi|Halk Dansları|Bahar Şenliği|Nevruz Ateşi|Hıdırellez Dileği|Gül Ağacı|Anneler Günü Çiçeği|Babalar Günü Hediyesi|Öğretmenler Günü Kutlaması|Sevgililer Günü Yemeği|Evlilik Yıldönümü|Bebek Mevlidi|Diş Buğdayı|Sünnet Düğünü|Asker Uğurlama|Hoş Geldin Partisi|Veda Partisi|Kostüm Balosu|Maskeli Parti|Pijama Partisi|Kına Gecesi Eğlencesi|Yılbaşı Sofrası|Noel Hediyesi|Sürpriz Pasta|Parti Müziği|Karnaval Geçidi'),
    ],
  },
  {
    id: 'deyimler_ifadeler',
    name: 'Deyimler ve Günlük İfadeler',
    description: 'Emojiyle anlatması en komik Türkçe deyimler, atasözleri ve günlük sözler',
    emoji: '💬',
    badgeBg: '#1d6df2',
    badgeRing: '#0f2454',
    words: () => splitPipe(
      'Gözden düşmek|Göze girmek|Gözü kalmak|Göz kulak olmak|Gözü dönmek|Göz boyamak|Göz açıp kapayıncaya kadar|Dört gözle beklemek|Gözü yükseklerde|Gözünü budaktan sakınmamak|Ağzı kulaklarına varmak|Ağzı açık kalmak|Ağzı süt kokmak|Ağzından bal damlamak|Ağzında bakla ıslanmamak|Ağzının suyu akmak|Burnundan solumak|Burnu havada|Burnunun dikine gitmek|Burnundan getirmek|Kulağı delik|Kulağına küpe olmak|Kulak misafiri olmak|Kulak kabartmak|Kulak asmamak|Kafası karışmak|Kafayı yemek|Kafa kafaya vermek|Kafasına dank etmek|Kafa şişirmek|Aklı başından gitmek|Aklı çıkmak|Aklına koymak|Aklını kaçırmak|Yüreği ağzına gelmek|Kalbi kırılmak|Kalp kırmak|İçi içine sığmamak|İçi rahat etmek|İçine kurt düşmek|Etekleri zil çalmak|Etekleri tutuşmak|El üstünde tutmak|Eli ayağına dolaşmak|Eli açık|Eli sıkı|Eli boş dönmek|Elden ayaktan düşmek|Elini taşın altına koymak|El ele vermek|Ayak uydurmak|Ayağını yorganına göre uzatmak|Ayak diremek|Ayakları yerden kesilmek|Sırtından bıçaklamak|Sırtı yere gelmemek|Omuz silkmek|Dizlerini dövmek|Diş bilemek|Dişini sıkmak|Tırnaklarını yemek|Saçını başını yolmak|Saçını süpürge etmek|Tüyleri diken diken olmak|Kanı kaynamak|Kanı donmak|Tepesi atmak|Küplere binmek|Çileden çıkmak|Ateş püskürmek|Barut gibi|Süt dökmüş kedi|Sudan çıkmış balık|Pireyi deve yapmak|Devede kulak|Tavşan uykusu|Kuş sütü eksik|Kedi gibi dört ayak üstüne düşmek|Aslan payı|Kurt gibi acıkmak|Balık baştan kokar|Damlaya damlaya göl olur|Sakla samanı gelir zamanı|Ayağını denk al|Baltayı taşa vurmak|Çam devirmek|Pot kırmak|İğneyle kuyu kazmak|Samanlıkta iğne aramak|Saman altından su yürütmek|Ateşle oynamak|Buz gibi soğumak|Havadan sudan konuşmak|Bulutların üstünde uçmak|Yıldızı barışmak|Yıldızı parlamak|Güneş balçıkla sıvanmaz|Yağmurdan kaçarken doluya tutulmak|Rüzgar eken fırtına biçer|Su gibi aziz ol|Suya düşmek|Suyu bulandırmak|Tuz biber ekmek|Yağ sürmek|Biber sürmek|Ekmek elden su gölden|Armut piş ağzıma düş|Üzüm üzüme baka baka kararır|Elma ile armutu karıştırmak|Çorbada tuzu bulunmak|Pişmiş aşa su katmak|Tatlı dil yılanı deliğinden çıkarır|Acı patlıcanı kırağı çalmaz|Karpuz kesmek|Fıstık gibi|Şeker gibi|Bal gibi|Zeytinyağı gibi üste çıkmak|Buzları eritmek|Kılı kırk yarmak|İki ayağı bir pabuca girmek|Pabucu dama atılmak|Taş üstünde taş bırakmamak|Bir taşla iki kuş vurmak|Taş çatlasa|Dağ fare doğurdu|Yokuşa sürmek|İşi yokuşa sürmek|Yolun sonu|Köprüleri yakmak|Gemi azıya almak|Gemileri yakmak|Dümeni kırmak|Fren yapmak|Gaza basmak|Vites yükseltmek|Kırmızı ışık yakmak|Yeşil ışık yakmak|Sarı kart görmek|Kırmızı kart görmek|Gol yemek|Ters köşe yapmak|Havlu atmak|Ringden çekilmek|İpi göğüslemek|Bayrağı devretmek|Kraldan çok kralcı|Tacı düşmek|Altın kalpli|Gümüş tepside sunmak|Paraya para dememek|Cep delik cepken delik|Sıfırı tüketmek|İflas bayrağını çekmek|Hesabı kesmek|Faturayı kesmek|Zamanla yarışmak|Saati durdurmak|Son dakika golü|Sabahın körü|Gecenin bir yarısı|Karanlıkta kalmak|Işık tutmak|Ampul yanmak|Jeton düşmek|Kafada şimşek çakmak|Fırtına öncesi sessizlik|Toz duman olmak|Kül yutmamak|Ateş olmayan yerden duman çıkmaz|Gülü seven dikenine katlanır|Ağaç yaşken eğilir|Komşu komşunun külüne muhtaçtır|Bir elin nesi var iki elin sesi var|Acele işe şeytan karışır|Öfkeyle kalkan zararla oturur|Görünen köy kılavuz istemez|Ak akçe kara gün içindir|İşleyen demir pas tutmaz|Her koyun kendi bacağından asılır|Yalancının mumu yatsıya kadar yanar|Ne ekersen onu biçersin|İyilik yap denize at|Güneş girmeyen eve doktor girer|Baş üstüne|Eyvallah|Helal olsun|Geçmiş olsun|Eline sağlık|Afiyet olsun|Kolay gelsin|Hayırlı olsun|Hoş geldin|Güle güle|Başım gözüm üstüne|Canın sağ olsun|Boş ver|Salla gitsin|Aynen öyle|Tüh be|Vay canına|Yok artık|Hadi canım|Tam isabet|Şaka gibi|Ciddiyim|Söz veriyorum|Yemin ederim|Sır tutmak|Dedikodu yapmak|Kafa dinlemek|Kafa dağıtmak|Keyif çatmak|Tadını çıkarmak|Modu düşmek|Enerjisi bitmek|Şarjı bitmek|Kafayı takmak|Görmezden gelmek|Sınav stresi|Pazartesi sendromu|Tatil modu|Kahve molası|Öğle arası|Gece atıştırması'
    ),
  },
];

// ============================================================================
// ÇIKTI ÜRETİMİ + GLOBAL TEKRARSIZLIK + %50/%35/%15 ZORLUK DAĞILIMI
// ============================================================================

fs.mkdirSync(OUT_DIR, { recursive: true });

const globalSeen = new Set();
const manifestItems = [];
const sqlTuples = [];
let grandTotal = 0;
let totalEasy = 0;
let totalMedium = 0;
let totalHard = 0;

const lowCategories = [];

for (const cat of CATEGORY_DEFS) {
  const rawList = cat.words();
  const cleanWords = [];

  for (const raw of rawList) {
    const word = cleanDirectWord(raw);
    if (word.length < 2) continue;
    const key = normKey(word);
    if (globalSeen.has(key)) continue;
    globalSeen.add(key);
    cleanWords.push(word);
  }

  if (cleanWords.length < 25) {
    lowCategories.push({ id: cat.id, count: cleanWords.length });
  }

  // Tam %50 kolay, %35 orta, %15 zor dağılımı (kelime uzunluğu + sıraya göre dengeli)
  const easyCut = Math.round(cleanWords.length * 0.5);
  const mediumCut = Math.round(cleanWords.length * 0.85);

  // Daha kısa/bilindik kelimeleri kolay havuzuna, daha uzun ifadeleri orta/zor havuzuna yönlendir
  const indexed = cleanWords.map((word, origIdx) => ({
    word,
    origIdx,
    score: word.length + (word.includes(' ') ? 3 : 0) + (origIdx > 80 ? 2 : 0),
  }));
  indexed.sort((a, b) => a.score - b.score || a.origIdx - b.origIdx);

  const entries = [];
  let easyCount = 0;
  let mediumCount = 0;
  let hardCount = 0;

  indexed.forEach((item, rank) => {
    let difficulty = 'easy';
    if (rank < easyCut) {
      difficulty = 'easy';
      easyCount++;
      totalEasy++;
    } else if (rank < mediumCut) {
      difficulty = 'medium';
      mediumCount++;
      totalMedium++;
    } else {
      difficulty = 'hard';
      hardCount++;
      totalHard++;
    }

    const id = `eg_${cat.id}_${String(rank + 1).padStart(4, '0')}`;
    entries.push({
      id,
      word: item.word,
      categoryId: cat.id,
      difficulty,
    });
    sqlTuples.push(
      `('${escapeSql(id)}','${escapeSql(item.word)}','${escapeSql(cat.id)}','${difficulty}')`
    );
  });

  fs.writeFileSync(path.join(OUT_DIR, `${cat.id}.json`), JSON.stringify(entries), 'utf8');

  manifestItems.push({
    id: cat.id,
    name: cat.name,
    description: cat.description,
    emoji: cat.emoji,
    badgeBg: cat.badgeBg,
    badgeRing: cat.badgeRing,
    wordCount: entries.length,
    easyCount,
    mediumCount,
    hardCount,
  });

  grandTotal += entries.length;
}

if (lowCategories.length > 0) {
  console.error('25 altı kategoriler:', JSON.stringify(lowCategories, null, 2));
  process.exit(1);
}

if (CATEGORY_DEFS.length !== 50) {
  throw new Error(`Tam 50 kategori olmalı! Bulunan: ${CATEGORY_DEFS.length}`);
}

if (grandTotal < 2500) {
  throw new Error(`Toplam kelime beklenenden düşük kaldı! Bulunan: ${grandTotal}`);
}

// TypeScript manifest.ts üret
const loaderEntries = manifestItems
  .map(
    (c) =>
      `  ${JSON.stringify(c.id)}: () => import('./${c.id}.json').then((m) => m.default as EmojiGuessWordEntry[]),`
  )
  .join('\n');

const manifestSource = `// Otomatik üretildi: scripts/build-emojiguess-wordbank.mjs (50 kategori, ${grandTotal} benzersiz kelime)
import type { EmojiGuessCategoryMeta, EmojiGuessWordEntry } from '../types';

export const EMOJI_CATEGORIES_META: readonly EmojiGuessCategoryMeta[] = ${JSON.stringify(
  manifestItems,
  null,
  2
)} as const;

export const EMOJI_CATEGORY_COUNT = EMOJI_CATEGORIES_META.length;
export const EMOJI_TOTAL_WORD_COUNT = ${grandTotal};

const META_MAP = new Map<string, EmojiGuessCategoryMeta>(
  EMOJI_CATEGORIES_META.map((c) => [c.id, c])
);

const CATEGORY_LOADERS: Record<string, () => Promise<EmojiGuessWordEntry[]>> = {
${loaderEntries}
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
`;

fs.writeFileSync(path.join(OUT_DIR, 'manifest.ts'), manifestSource, 'utf8');

// Chunk'lı SQL Seed (077) üret
const sqlBlocks = [
  '-- ============================================================================',
  `-- REKA "EMOJİ ANLAT VE TAHMİN ET" — ${grandTotal} KELİMELİK VERİTABANI SEED (50 KATEGORİ)`,
  '-- MIGRATION 077 (Otomatik üretildi & global tekrarsız doğrulandı)',
  '-- ============================================================================',
  '',
];

const CHUNK_SIZE = 500;
for (let i = 0; i < sqlTuples.length; i += CHUNK_SIZE) {
  const slice = sqlTuples.slice(i, i + CHUNK_SIZE);
  sqlBlocks.push('insert into public.emojiguess_words (id, word, category_id, difficulty) values');
  sqlBlocks.push(slice.join(',\n'));
  sqlBlocks.push('on conflict (id) do nothing;');
  sqlBlocks.push('');
}

fs.writeFileSync(SQL_OUT, sqlBlocks.join('\n'), 'utf8');

console.log(
  JSON.stringify(
    {
      status: 'OK',
      categories: manifestItems.length,
      totalUniqueWords: grandTotal,
      minCategoryCount: Math.min(...manifestItems.map((c) => c.wordCount)),
      maxCategoryCount: Math.max(...manifestItems.map((c) => c.wordCount)),
      difficultyRatio: {
        easyPct: Number(((totalEasy / grandTotal) * 100).toFixed(1)),
        mediumPct: Number(((totalMedium / grandTotal) * 100).toFixed(1)),
        hardPct: Number(((totalHard / grandTotal) * 100).toFixed(1)),
      },
      sqlSeedBytes: fs.statSync(SQL_OUT).size,
    },
    null,
    2
  )
);
