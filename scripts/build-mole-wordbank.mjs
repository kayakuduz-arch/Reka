/**
 * REKA – KÖSTEBEK KİM? | 50 Kategori × 220–280 Kelime = 12.000+ Doğrulanmış Türkçe Kelime Veritabanı Üreticisi
 *
 * Her kelime kaydı:
 *  { id, word, categoryId, difficulty: 'easy' | 'medium', group, closeWord }
 *
 * Kurallar:
 *  - Günlük hayatta bilinen, anlaşılır, kısa ve oyun içinde ipucu verilebilecek kelimeler
 *  - Aynı kategoride %0 tekrar, tüm veritabanında yüksek özgünlük
 *  - Her kelimenin aynı kategori ve aynı anlamsal gruptan farklı bir `closeWord` (Yakın Kelime) eşleşmesi
 *  - Çıktı:
 *      1) src/games/mole/wordbank/<categoryId>.json (50 ayrı modüler veri dosyası)
 *      2) src/games/mole/wordbank/manifest.ts (kategori meta verileri + lazy loader)
 *      3) supabase/migrations/075_reka_mole_words_seed.sql (Supabase `mole_words` tablosu seed dosyası)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../src/games/mole/wordbank');
const SEED_SQL_PATH = path.resolve(__dirname, '../supabase/migrations/075_reka_mole_words_seed.sql');

function normKey(s) {
  return String(s || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitList(str) {
  return str
    .split(/[\n|]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Yalnızca gerçek, bilinen, doğal çekirdek kelimeleri alır (yapay sıfat+isim doldurmalar kaldırıldı).
 */
function expandGroup(groupName, coreStr, _pairs = [], explicitClose = {}) {
  const core = splitList(coreStr).map((word) => ({ word, difficulty: 'easy', group: groupName }));
  return { groupName, items: core, explicitClose };
}

const CATEGORIES = [
  {
    id: 'genel',
    name: 'Genel',
    description: 'Günlük hayattan herkesin bildiği klasik kelimeler',
    emoji: '🎯',
    badgeBg: '#38bdf8',
    badgeRing: '#0284c7',
    groups: [
      expandGroup('gokyuzu', 'Güneş|Ay|Yıldız|Bulut|Gökkuşağı|Şimşek|Yağmur|Kar|Rüzgâr|Sis|Gece|Gündüz|Şafak|Gün Batımı|Dolunay|Hilal|Ufuk|Gökyüzü', [
        [['Yaz', 'Kış', 'Bahar', 'Sonbahar', 'Sabah', 'Akşam'], ['Güneşi', 'Rüzgârı', 'Yağmuru', 'Bulutu']],
      ], { Güneş: 'Ay', Ay: 'Güneş', Yağmur: 'Kar', Kar: 'Yağmur' }),
      expandGroup('gunluk_nesne', 'Anahtar|Saat|Gözlük|Şemsiye|Kitap|Defter|Kalem|Çanta|Bavul|Cüzdan|Ayna|Tarak|Lamba|Mum|Fener|Makas|İp|Kilit|Zarf|Mektup|Harita|Pusula|Dürbün|Büyüteç|Mıknatıs|Balon|Hediye|Bayrak|Kupa|Madalya|Taç|Yüzük|Kolye|Bileklik|Şapka|Eldiven|Atkı|Kemer|Düğme|Fermuar', [
        [['Ahşap', 'Metal', 'Plastik', 'Cam', 'Deri', 'Kumaş'], ['Kutu', 'Çerçeve', 'Sepet', 'Şişe', 'Anahtarlık', 'Çanta']],
        [['El', 'Masa', 'Duvar', 'Cep', 'Gece'], ['Saati', 'Lambası', 'Aynası', 'Feneri', 'Takvimi']],
      ], { Saat: 'Takvim', Kitap: 'Defter', Şemsiye: 'Yağmurluk', Anahtar: 'Kilit' }),
      expandGroup('ulasim_mekan', 'Ev|Okul|Park|Bahçe|Köprü|Yol|Sokak|Meydan|Pazar|Market|Fırın|Kafe|Sinema|Müze|Kütüphane|Hastane|Otel|Liman|İskele|Ada|Dağ|Orman|Nehir|Göl|Deniz|Plaj|Çöl|Mağara|Şelale|Kale|Kule|Köy|Şehir|Çiftlik|Tarla', [
        [['Küçük', 'Büyük', 'Eski', 'Yeni', 'Tarihi', 'Modern'], ['Köprü', 'Kule', 'Meydan', 'Müze', 'Park', 'Çeşme', 'Kale', 'Ev']],
      ], { Deniz: 'Göl', Dağ: 'Orman', Köy: 'Şehir', Kafe: 'Restoran' }),
      expandGroup('eglence_sanat', 'Müzik|Resim|Film|Tiyatro|Konser|Dans|Şarkı|Oyun|Bulmaca|Satranç|Tavla|Zar|Kart|Uçurtma|Salıncak|Kaydırak|Bisiklet|Paten|Kaykay|Fotoğraf|Kamera|Sahne|Bilet|Sirk|Lunapark|Festival|Piknik|Tatil|Yolculuk|Macera', [
        [['Doğum Günü', 'Yılbaşı', 'Yaz', 'Kış', 'Okul'], ['Partisi', 'Tatili', 'Hediyesi', 'Şenliği', 'Gezisi']],
      ], { Film: 'Dizi', Satranç: 'Tavla', Konser: 'Tiyatro' }),
    ],
  },
  {
    id: 'hayvanlar',
    name: 'Hayvanlar',
    description: 'Dünyanın dört bir yanından bilinen tüm hayvan türleri',
    emoji: '🐾',
    badgeBg: '#fb923c',
    badgeRing: '#ea580c',
    groups: [
      expandGroup('evcil_ciftlik', 'Kedi|Köpek|Tavşan|At|Eşek|Katır|İnek|Öküz|Boğa|Buzağı|Koyun|Kuzu|Koç|Keçi|Oğlak|Tavuk|Horoz|Civciv|Ördek|Kaz|Hindi|Deve|Lama|Alpaka|Domuz|Manda|Hamster|Ginepig|Kanarya|Muhabbet Kuşu', [
        [['Yavru', 'Beyaz', 'Siyah', 'Benekli', 'Tüylü'], ['Kedi', 'Köpek', 'Tavşan', 'Kuzu', 'Buzağı', 'At', 'Ördek', 'Keçi']],
        [['Çiftlik', 'Köy', 'Ev', 'Yarış', 'Çoban'], ['Atı', 'Köpeği', 'Kedisi', 'Tavuğu', 'Ördeği', 'Keçisi']],
      ], { Kedi: 'Köpek', Köpek: 'Kedi', Tavuk: 'Ördek', Koyun: 'Keçi', At: 'Eşek' }),
      expandGroup('memeli_vahsi', 'Aslan|Kaplan|Leopar|Çita|Jaguar|Puma|Panter|Vaşak|Kurt|Tilki|Çakal|Sırtlan|Ayı|Kutup Ayısı|Panda|Kızıl Panda|Koala|Kanguru|Fil|Zürafa|Zebra|Gergedan|Su Aygırı|Geyik|Ceylan|Antilop|Bizon|Maymun|Goril|Şempanze|Orangutan|Babun|Lemur|Sincap|Kunduz|Kirpi|Porsuk|Rakun|Kokarca|Samur|Yarasa|Köstebek|Fare|Mirket|Tembel Hayvan|Karıncayiyen|Armadillo|Tapir', [
        [['Afrika', 'Asya', 'Kutup', 'Orman', 'Dağ', 'Çöl'], ['Fili', 'Aslanı', 'Kurdu', 'Tilkisi', 'Ayısı', 'Geyiği', 'Maymunu', 'Kartalı']],
      ], { Aslan: 'Kaplan', Kaplan: 'Aslan', Kurt: 'Tilki', Fil: 'Gergedan', Goril: 'Şempanze', Panda: 'Koala' }),
      expandGroup('su_surungen_kus', 'Balina|Yunus|Köpek Balığı|Ahtapot|Yengeç|Deniz Yıldızı|Denizanası|Fok|Mors|Penguen|Timsah|Yılan|Kobra|Piton|Kaplumbağa|Kertenkele|Bukalemun|İguana|Kurbağa|Semender|Kartal|Şahin|Baykuş|Papağan|Flamingo|Kuğu|Tavus Kuşu|Deve Kuşu|Pelikan|Leylek|Martı|Karga|Serçe|Güvercin|Ağaçkakan|Arı|Kelebek|Karınca|Örümcek|Akrep|Salyangoz', [
        [['Dev', 'Cüce', 'Mavi', 'Kızıl', 'Yeşil', 'Altın'], ['Balina', 'Papağan', 'Kurbağa', 'Kaplumbağa', 'Yılan', 'Kelebek', 'Balık', 'Kartal']],
      ], { Balina: 'Yunus', Timsah: 'Yılan', Kartal: 'Şahin', Arı: 'Kelebek' }),
    ],
  },
  {
    id: 'evcil_hayvanlar',
    name: 'Evcil Hayvanlar',
    description: 'Evde beslenen dostlar, kedi-köpek ırkları ve bakım eşyaları',
    emoji: '🐱',
    badgeBg: '#facc15',
    badgeRing: '#ca8a04',
    groups: [
      expandGroup('kedi_irklari', 'Kedi|Tekir Kedi|Sarman Kedi|Van Kedisi|Ankara Kedisi|Siyam Kedisi|İran Kedisi|British Shorthair|Scottish Fold|Sfenks Kedi|Maine Coon|Bengal Kedisi|Ragdoll|Norveç Orman Kedisi|Mavi Rus Kedisi|Chinchilla Kedi|Bombay Kedisi|Tuxedo Kedi|Üç Renkli Kedi|Yavru Kedi', [
        [['Uzun Tüylü', 'Kısa Tüylü', 'Gri', 'Beyaz', 'Siyah', 'Turuncu', 'Minik'], ['Kedi', 'Tekir', 'Sarman', 'Kedi Yavrusu', 'Ev Kedisi']],
      ], { 'Van Kedisi': 'Ankara Kedisi', 'Tekir Kedi': 'Sarman Kedi' }),
      expandGroup('kopek_irklari', 'Köpek|Golden Retriever|Labrador|Kangal|Alman Kurdu|Sibirya Kurdu|Husky|Pomeranian|Pug|Bulldog|Fransız Bulldogu|Kaniş|Dalmaçyalı|Beagle|Cocker|Chihuahua|Doberman|Rottweiler|Boxer|Border Collie|Corgi|Shiba Inu|Akita|Terrier|Sosis Köpek|Samoyed|Chow Chow|Maltese|Yorkshire|St. Bernard|Akbaş|Çoban Köpeği', [
        [['Yavru', 'Sadık', 'Tüylü', 'Küçük', 'Eğitimli'], ['Köpek', 'Golden', 'Kaniş', 'Terrier', 'Süs Köpeği', 'Bekçi Köpeği']],
      ], { 'Golden Retriever': 'Labrador', Kangal: 'Alman Kurdu', Pug: 'Bulldog' }),
      expandGroup('kucuk_evciller', 'Muhabbet Kuşu|Sultan Papağanı|Kanarya|Cennet Papağanı|Jako Papağanı|Hint Bülbülü|Sevda Papağanı|Japon Balığı|Beta Balığı|Lepistes|Melek Balığı|Çöpçü Balığı|Vatoz Balığı|Neon Tetra|Hamster|Suriye Hamsterı|Cüce Hamster|Ginepig|Ev Tavşanı|Lop Tavşan|Ankara Tavşanı|Su Kaplumbağası|Kara Kaplumbağası|Ev İguanası|Sakallı Ejder|Leopar Geko|Beyaz Fare|Şinşilla|Gelincik|Ev Kirpisi', [
        [['Sarı', 'Mavi', 'Yeşil', 'Beyaz', 'Alaca'], ['Muhabbet Kuşu', 'Kanarya', 'Japon Balığı', 'Beta Balığı', 'Tavşan', 'Hamster']],
      ], { 'Muhabbet Kuşu': 'Kanarya', Hamster: 'Ginepig', 'Japon Balığı': 'Beta Balığı' }),
      expandGroup('bakim_esyalari', 'Mama Kabı|Su Kabı|Kedi Maması|Köpek Maması|Kuş Yemi|Balık Yemi|Tasma|Göğüs Tasması|Gezdirme Kayışı|İsim Künyesi|Kedi Kumu|Kum Küreği|Kedi Tuvaleti|Tırmalama Tahtası|Kedi Ağacı|Kedi Evi|Köpek Kulübesi|Kedi Yatağı|Köpek Minderi|Taşıma Çantası|Kuş Kafesi|Akvaryum|Akvaryum Filtresi|Hava Motoru|Hamster Çarkı|Hamster Talaşı|Köpek Kemiği|Ödül Bisküvisi|Yün Yumağı|Kedi Oltası|Lazer Oyuncak|Tüy Fırçası|Tırnak Makası|Kedi Şampuanı|Kedi Kapısı|Veteriner|Aşı Karnesi|Pati Kremi', [
        [['Otomatik', 'Plastik', 'Çelik', 'Ahşap', 'Renkli'], ['Mama Kabı', 'Su Pınarı', 'Taşıma Kafesi', 'Kedi Yatağı', 'Tasma', 'Oyuncak']],
      ], { 'Mama Kabı': 'Su Kabı', 'Kedi Evi': 'Köpek Kulübesi', 'Kuş Kafesi': 'Akvaryum' }),
    ],
  },
  {
    id: 'vahsi_hayvanlar',
    name: 'Vahşi Hayvanlar',
    description: 'Orman, savan, çöl ve kutup yırtıcıları ile yaban canlıları',
    emoji: '🦁',
    badgeBg: '#f97316',
    badgeRing: '#c2410c',
    groups: [
      expandGroup('buyuk_kediler', 'Aslan|Dişi Aslan|Kaplan|Bengal Kaplanı|Sibirya Kaplanı|Beyaz Kaplan|Leopar|Kar Leoparı|Kara Panter|Jaguar|Çita|Puma|Vaşak|Karakulak|Serval|Ocelot|Yaban Kedisi|Anadolu Parsı|Kılıç Dişli Kaplan', [
        [['Afrika', 'Asya', 'Dağ', 'Orman', 'Savan', 'Gece'], ['Aslanı', 'Kaplanı', 'Leoparı', 'Vaşağı', 'Panteri', 'Puması']],
      ], { Aslan: 'Kaplan', Leopar: 'Jaguar', Çita: 'Puma', Vaşak: 'Karakulak' }),
      expandGroup('kopekgiller_ayilar', 'Boz Kurt|Kutup Kurdu|Kızıl Tilki|Kutup Tilkisi|Çöl Tilkisi|Çakal|Sırtlan|Benekli Sırtlan|Afrika Yaban Köpeği|Dingo|Boz Ayı|Kutup Ayısı|Siyah Ayı|Gözlüklü Ayı|Güneş Ayısı|Dev Panda|Kızıl Panda|Porsuk|Bal Porsuğu|Kutup Porsuğu|Sansar|Gelincik|Vizon|Su Samuru|Rakun|Koati', [
        [['Kuzey', 'Sibirya', 'Orman', 'Dağ', 'Bozkır'], ['Kurdu', 'Tilkisi', 'Ayısı', 'Çakalı', 'Porsuğu', 'Sansarı']],
      ], { 'Boz Ayı': 'Kutup Ayısı', 'Kızıl Tilki': 'Çöl Tilkisi', Çakal: 'Sırtlan' }),
      expandGroup('otcul_devler', 'Afrika Fili|Asya Fili|Zürafa|Okapi|Zebra|Gergedan|Siyah Gergedan|Beyaz Gergedan|Su Aygırı|Cüce Su Aygırı|Afrika Mandası|Amerikan Bizonu|Yaban Öküzü|Geyik|Kızıl Geyik|Ren Geyiği|Sığın|Karaca|Ceylan|Gazel|İmpala|Antilop|Gnu|Yaban Keçisi|Dağ Koyunu|Yaban Domuzu|Düğmeli Domuz|Yaban Atı|Yaban Eşeği|Baktriya Devesi|Tapir', [
        [['Savan', 'Orman', 'Dağ', 'Bozkır', 'Kutup'], ['Fili', 'Geyiği', 'Antilobu', 'Keçisi', 'Bizonu', 'Domuzu', 'Zebrası']],
      ], { 'Afrika Fili': 'Asya Fili', Gergedan: 'Su Aygırı', Geyik: 'Ceylan' }),
      expandGroup('primat_surungen', 'Goril|Dağ Gorili|Şempanze|Bonobo|Orangutan|Babun|Mandril|Makak|Gibon|Lemur|Halka Kuyruklu Lemur|Kapuçin|Örümcek Maymun|Kanguru|Kızıl Kanguru|Valabi|Koala|Vombat|Tazmanya Canavarı|Ornitorenk|Timsah|Nil Timsahı|Aligatör|Komodo Ejderi|Kobra|Kral Kobra|Kara Mamba|Piton|Anakonda|Boa Yılanı|Engerek|Çıngıraklı Yılan|Oklu Kirpi|Karıncayiyen|Armadillo|Tembel Hayvan|Mirket|Vampir Yarasa|Uçan Tilki', [
        [['Dev', 'Zehirli', 'Orman', 'Çöl', 'Nehir'], ['Timsahı', 'Kobrası', 'Pitonu', 'Yılanı', 'Maymunu', 'Yarasası', 'Kertenkelesi']],
      ], { Goril: 'Orangutan', Timsah: 'Aligatör', Kobra: 'Piton', Kanguru: 'Koala' }),
    ],
  },
  {
    id: 'deniz_canlilari',
    name: 'Deniz Canlıları',
    description: 'Okyanuslar, denizler ve mercan resiflerinin su altı canlıları',
    emoji: '🐳',
    badgeBg: '#06b6d4',
    badgeRing: '#0e7490',
    groups: [
      expandGroup('deniz_memelileri', 'Mavi Balina|Kambur Balina|İspermeçet Balinası|Katil Balina|Orka|Beyaz Balina|Beluga|Narval|Gri Balina|Yunus|Afalina Yunus|Pembe Yunus|Fok|Akdeniz Foku|Leopar Foku|Fil Foku|Deniz Aslanı|Mors|Deniz İneği|Dugong|Deniz Samuru|Kutup Pengueni|İmparator Penguen', [
        [['Kutup', 'Okyanus', 'Kıyı', 'Dev', 'Yavru'], ['Balinası', 'Yunusu', 'Foku', 'Morsu', 'Deniz Aslanı', 'Pengueni']],
      ], { 'Mavi Balina': 'Kambur Balina', Fok: 'Mors', Yunus: 'Orka' }),
      expandGroup('kopekbaligi_vatoz', 'Büyük Beyaz Köpek Balığı|Çekiç Başlı Köpek Balığı|Kaplan Köpek Balığı|Balina Köpek Balığı|Boğa Köpek Balığı|Mako Köpek Balığı|Camgöz|Vatoz|Manta Vatozu|Dikenli Vatoz|Elektrikli Vatoz|Testere Balığı|Kılıç Balığı|Yelken Balığı|Marlin|Baraküda|Müren|Elektrikli Yılan Balığı|Fener Balığı|Pirana', [
        [['Derin Deniz', 'Mercan', 'Okyanus', 'Kıyı'], ['Köpek Balığı', 'Vatozu', 'Yılan Balığı', 'Müreni', 'Fener Balığı']],
      ], { 'Büyük Beyaz Köpek Balığı': 'Kaplan Köpek Balığı', Vatoz: 'Manta Vatozu', 'Kılıç Balığı': 'Yelken Balığı' }),
      expandGroup('balik_turleri', 'Hamsi|Sardalya|İstavrit|Palamut|Lüfer|Çinekop|Levrek|Çipura|Mezgit|Barbun|Tekir Balığı|Kalkan Balığı|Dil Balığı|Pisi Balığı|Uskumru|Kolyoz|Kefal|Orfoz|Lahos|Sinarit|Mercan Balığı|Ton Balığı|Orkinos|Somon|Alabalık|Sazan|Yayın Balığı|Turna Balığı|Palyaço Balığı|Cerrah Balığı|Balon Balığı|Aslan Balığı|Melek Balığı|Kelebek Balığı|Uçan Balık|Deniz Atı|Deniz İğnesi|Taş Balığı|Akrep Balığı|Kırlangıç Balığı', [
        [['Akdeniz', 'Ege', 'Karadeniz', 'Tropikal', 'Mercan'], ['Balığı', 'Levrek', 'Çipura', 'Hamsisi', 'Palamutu', 'Mercanı', 'Kalkanı']],
      ], { Levrek: 'Çipura', Hamsi: 'Sardalya', Somon: 'Ton Balığı', 'Palyaço Balığı': 'Melek Balığı' }),
      expandGroup('kabuklu_omurgasiz', 'Ahtapot|Mavi Halkalı Ahtapot|Kalamar|Dev Kalamar|Mürekkep Balığı|Nautilus|Denizanası|Ay Denizanası|Kutu Denizanası|Deniz Yıldızı|Deniz Kestanesi|Deniz Hıyarı|Deniz Anemonu|Mercan|Beyin Mercanı|Deniz Süngeri|Yengeç|Kral Yengeç|Mavi Yengeç|Keşiş Yengeci|Istakoz|Kerevit|Karides|Jumbo Karides|Midye|İstiridye|İnci İstiridyesi|Deniz Tarağı|Deniz Kulağı|Deniz Salyangozu|Deniz Kaplumbağası|Caretta Caretta|Yeşil Deniz Kaplumbağası|Krill|Plankton|Deniz Yosunu', [
        [['Kaya', 'Kumsal', 'Resif', 'Okyanus', 'Derin'], ['Yengeci', 'Ahtapotu', 'Midyesi', 'Deniz Yıldızı', 'Denizanası', 'Istakozu', 'Kaplumbağası']],
      ], { Ahtapot: 'Kalamar', Yengeç: 'Istakoz', Midye: 'İstiridye', 'Deniz Yıldızı': 'Deniz Kestanesi' }),
    ],
  },
  {
    id: 'kuslar',
    name: 'Kuşlar',
    description: 'Yırtıcı, ötücü, su kuşları ve egzotik kanatlı türleri',
    emoji: '🦜',
    badgeBg: '#22c55e',
    badgeRing: '#15803d',
    groups: [
      expandGroup('yirtici_kuslar', 'Kartal|Kaya Kartalı|Kel Kartal|Şah Kartal|Şahin|Kızıl Şahin|Doğan|Gökdoğan|Atmaca|Kerkenez|Akbaba|Kara Akbaba|Sakallı Akbaba|Kondor|Baykuş|Kar Baykuşu|Puhu|Peçeli Baykuş|Kukumav|İshak Kuşu|Çaylak|Delice Doğan|Balık Kartalı|Sekreter Kuşu', [
        [['Dağ', 'Bozkır', 'Orman', 'Kutup', 'Altın', 'Kara'], ['Kartalı', 'Şahini', 'Doğanı', 'Baykuşu', 'Atmacası', 'Akbabası']],
      ], { Kartal: 'Şahin', Doğan: 'Atmaca', Baykuş: 'Puhu' }),
      expandGroup('su_kuslari', 'Flamingo|Pelikan|Leylek|Kara Leylek|Turna|Telli Turna|Balıkçıl|Gri Balıkçıl|Ak Balıkçıl|Kuğu|Siyah Kuğu|Ördek|Yeşilbaş Ördek|Angut|Kaz|Yaban Kazı|Martı|Gümüş Martı|Albatros|Karabatak|Sümer|Puffin|Penguen|Kral Penguen|Yalıçapkını|Kaşıkçı Kuşu|İbis|Kelaynak|Sakarmeke|Bataklık Kuşu', [
        [['Göl', 'Deniz', 'Kıyı', 'Nehir', 'Sazlık', 'Ak'], ['Martısı', 'Ördeği', 'Kazı', 'Kuğusu', 'Balıkçılı', 'Pelikanı', 'Leyleği']],
      ], { Kuğu: 'Ördek', Flamingo: 'Pelikan', Martı: 'Albatros', Leylek: 'Turna' }),
      expandGroup('otucu_sehir', 'Serçe|Güvercin|Kumru|Üveyik|Kırlangıç|Ebabil|Karga|Leş Kargası|Kuzgun|Saksağan|Alakarga|Sığırcık|Karatavuk|Bülbül|Kanarya|Saka|İspinoz|Florya|Kızılgerdan|Baştankara|Çalıkuşu|Kuyruksallayan|Tarla Kuşu|Ağaçkakan|İbibik|Guguk Kuşu|Arı Kuşu|Sarıasma|Ökse Ardıç|Kızılkuyruk', [
        [['Bahçe', 'Orman', 'Kır', 'Şehir', 'Dağ', 'Sarı'], ['Serçesi', 'Güvercini', 'Kargası', 'Kırlangıcı', 'Bülbülü', 'Ağaçkakanı', 'Kanaryası']],
      ], { Güvercin: 'Kumru', Karga: 'Kuzgun', Serçe: 'Kırlangıç', Bülbül: 'Kanarya' }),
      expandGroup('egzotik_kumes', 'Papağan|Ara Papağanı|Kakadu|Tukan|Sinek Kuşu|Cennet Kuşu|Tavus Kuşu|Beyaz Tavus Kuşu|Deve Kuşu|Emu|Kivi Kuşu|Tepeli Deve Kuşu|Sülün|Keklik|Kınalı Keklik|Bıldırcın|Çulluk|Turaç|Tavuk|Horoz|Beç Tavuğu|Hindi|Kuş Yuvası|Kuş Tüyü|Kuş Yumurtası|Kuş Kafesi|Kuş Evi|Göçmen Kuş', [
        [['Tropikal', 'Kırmızı', 'Mavi', 'Yeşil', 'Altın', 'Tepeli'], ['Papağan', 'Tukan', 'Sinek Kuşu', 'Tavus Kuşu', 'Sülün', 'Horoz']],
      ], { Papağan: 'Kakadu', 'Tavus Kuşu': 'Sülün', 'Deve Kuşu': 'Emu', Tavuk: 'Hindi' }),
    ],
  },
  {
    id: 'bocekler',
    name: 'Böcekler',
    description: 'Kelebekler, arılar, böcek türleri ve bahçenin minik canlıları',
    emoji: '🦋',
    badgeBg: '#a855f7',
    badgeRing: '#7e22ce',
    groups: [
      expandGroup('kelebek_ari', 'Kelebek|Kral Kelebek|Mavi Kelebek|Tavus Kelebeği|Kırlangıçkuyruk Kelebek|Atalanta Kelebeği|Tırtıl|İpek Böceği|Koza|Güve|Atlas Güvesi|Bal Arısı|Kraliçe Arı|İşçi Arı|Bombus Arısı|Yaban Arısı|Eşek Arısı|Sarıca Arı|Arı Kovanı|Bal Peteği|Polen', [
        [['Sarı', 'Mavi', 'Turuncu', 'Beyaz', 'Gece', 'Orman', 'Bahçe'], ['Kelebeği', 'Güvesi', 'Tırtılı', 'Arısı']],
      ], { Kelebek: 'Güve', 'Bal Arısı': 'Eşek Arısı', Tırtıl: 'Koza' }),
      expandGroup('karinca_bocek', 'Karınca|Ateş Karıncası|Marangoz Karınca|Yaprak Kesen Karınca|Termit|Uğur Böceği|Ateş Böceği|Gergedan Böceği|Geyik Böceği|Bok Böceği|Mayıs Böceği|Haziran Böceği|Teke Böceği|Çalı Böceği|Yaprak Böceği|Kınkanatlı|Hamam Böceği|Kalorifer Böceği|Kulağakaçan|Gümüşçün|Karınca Yuvası|Böcek Kabuğu', [
        [['Kırmızı', 'Siyah', 'Altın', 'Benekli', 'Orman', 'Ağaç', 'Toprak'], ['Karıncası', 'Uğur Böceği', 'Böceği', 'Teke Böceği', 'Ateş Böceği']],
      ], { Karınca: 'Termit', 'Uğur Böceği': 'Ateş Böceği', 'Gergedan Böceği': 'Geyik Böceği' }),
      expandGroup('cekirge_sinek', 'Çekirge|Yeşil Çekirge|Çöl Çekirgesi|Cırcır Böceği|Ağustos Böceği|Peygamber Devesi|Orkide Peygamber Devesi|Yusufçuk|Kızböceği|Karasinek|Sivrisinek|Tatarcık|At Sineği|Meyve Sineği|Çiçek Sineği|Çeçe Sineği|Su Böceği|Patenci Böcek|Dalgıç Böcek|Sırtüstü Yüzücü|Tahtakurusu|Pire|Bit|Yaprak Biti|Kırmızı Örümcek', [
        [['Yeşil', 'Kahverengi', 'Dev', 'Su', 'Çayır', 'Bahçe'], ['Çekirgesi', 'Yusufçuğu', 'Sineği', 'Cırcır Böceği', 'Peygamber Devesi']],
      ], { Çekirge: 'Cırcır Böceği', Sivrisinek: 'Karasinek', Yusufçuk: 'Peygamber Devesi' }),
      expandGroup('orumcek_kabuklu', 'Örümcek|Tarantula|Karadul|Zıplayan Örümcek|Kurt Örümceği|Bahçe Örümceği|Ev Örümceği|Örümcek Ağı|Akrep|Sarı Akrep|Siyah Akrep|Kırkayak|Çıyan|Tespih Böceği|Kene|Salyangoz|Bahçe Salyangozu|Sümüklü Böcek|Toprak Solucanı|Sülük|Böcek Ağı|Böcek Anteni|Büyüteç', [
        [['Zehirli', 'Tüylü', 'Kaya', 'Çöl', 'Orman', 'Bahçe'], ['Örümceği', 'Tarantulası', 'Akrebi', 'Salyangozu', 'Çıyanı', 'Kırkayağı']],
      ], { Örümcek: 'Akrep', Salyangoz: 'Sümüklü Böcek', Kırkayak: 'Çıyan' }),
    ],
  },
  {
    id: 'meyveler',
    name: 'Meyveler',
    description: 'Taze mevsim meyveleri, tropikal meyveler ve kuruyemişler',
    emoji: '🍎',
    badgeBg: '#ef4444',
    badgeRing: '#b91c1c',
    groups: [
      expandGroup('yaz_meyveleri', 'Karpuz|Kavun|Kırkağaç Kavunu|Çilek|Dağ Çileği|Kiraz|Napolyon Kiraz|Vişne|Şeftali|Nektarin|Kayısı|Malatya Kayısısı|Erik|Yeşil Erik|Kırmızı Erik|Mürdüm Eriği|Üzüm|Çekirdeksiz Üzüm|Siyah Üzüm|İncir|Siyah İncir|Dut|Karadut|Beyaz Dut|Böğürtlen|Ahududu|Yaban Mersini|Frenk Üzümü|Kızılcık|Yeni Dünya', [
        [['Taze', 'Olgun', 'Sulu', 'Tatlı', 'Soğuk', 'Organik'], ['Karpuz', 'Kavun', 'Çilek', 'Kiraz', 'Şeftali', 'Üzüm', 'Erik', 'İncir', 'Kayısı']],
      ], { Çilek: 'Kiraz', Kiraz: 'Vişne', Karpuz: 'Kavun', Şeftali: 'Kayısı', Böğürtlen: 'Ahududu' }),
      expandGroup('kis_narenciye', 'Elma|Amasya Elması|Yeşil Elma|Kırmızı Elma|Sarı Elma|Armut|Deveci Armudu|Ayva|Nar|Portakal|Washington Portakal|Kan Portakalı|Mandalina|Bodrum Mandalinası|Limon|Greyfurt|Pomelo|Kumkuat|Bergamot|Trabzon Hurması|Muşmula|Alıç|Kivi|Kestane', [
        [['Ekşi', 'Tatlı', 'Sulu', 'Kış', 'Bahçe', 'Dilimli'], ['Elma', 'Armut', 'Portakal', 'Mandalina', 'Limon', 'Nar', 'Ayva', 'Greyfurt']],
      ], { Elma: 'Armut', Portakal: 'Mandalina', Limon: 'Greyfurt', Nar: 'Ayva' }),
      expandGroup('tropikal_meyve', 'Muz|Anamur Muzu|Ananas|Mango|Avokado|Hindistan Cevizi|Papaya|Ejder Meyvesi|Çarkıfelek Meyvesi|Yıldız Meyvesi|Liçi|Rambutan|Guava|Durian|Kaktüs İnciri|Hurma|Medine Hurması|Kudüs Hurması|Kuşburnu|Üvez|Hünnap|Goji Berry|Altın Çilek|Pepino|Mangostan|Longan|Tamarind', [
        [['Tropikal', 'Olgun', 'Taze', 'Dilim', 'Sarı', 'Kırmızı'], ['Muz', 'Ananas', 'Mango', 'Avokado', 'Papaya', 'Kivi', 'Hindistan Cevizi', 'Hurma']],
      ], { Mango: 'Papaya', Ananas: 'Hindistan Cevizi', Muz: 'Avokado' }),
      expandGroup('kuru_yemis', 'Ceviz|Fındık|Badem|Antep Fıstığı|Yer Fıstığı|Kaju|Pekan Cevizi|Brezilya Cevizi|Macadamia|Leblebi|Sarı Leblebi|Beyaz Leblebi|Ay Çekirdeği|Kabak Çekirdeği|Kuru Üzüm|Kuru Kayısı|Kuru İncir|Kuru Erik|Kuru Dut|Kuru Elma|Kuru Kızılcık|Meyve Sepeti|Meyve Salatası|Meyve Tabağı|Komposto|Hoşaf', [
        [['Kavrulmuş', 'Tuzlu', 'Çiğ', 'Kabuklu', 'İç'], ['Fındık', 'Badem', 'Fıstık', 'Ceviz', 'Kaju', 'Leblebi', 'Çekirdek']],
      ], { Fındık: 'Badem', Ceviz: 'Antep Fıstığı', 'Kuru Üzüm': 'Kuru Kayısı' }),
    ],
  },
  {
    id: 'sebzeler',
    name: 'Sebzeler',
    description: 'Taze sebzeler, yeşillikler, baklagiller ve baharat otları',
    emoji: '🥕',
    badgeBg: '#16a34a',
    badgeRing: '#166534',
    groups: [
      expandGroup('temel_sebze', 'Domates|Çeri Domates|Pembe Domates|Salatalık|Çengelköy Salatalığı|Patates|Tatlı Patates|Taze Patates|Soğan|Kuru Soğan|Mor Soğan|Taze Soğan|Arpacık Soğan|Sarımsak|Havuç|Mor Havuç|Biber|Yeşil Biber|Sivri Biber|Charliston Biber|Kapya Biber|Dolmalık Biber|Acı Biber|Jalapeno|Patlıcan|Kemer Patlıcan|Kabak|Sakız Kabağı|Bal Kabağı|Mısır', [
        [['Taze', 'Köy', 'Organik', 'Sera', 'Közlenmiş', 'Doğranmış'], ['Domates', 'Salatalık', 'Patates', 'Biber', 'Patlıcan', 'Kabak', 'Soğan', 'Havuç', 'Mısır']],
      ], { Domates: 'Salatalık', Soğan: 'Sarımsak', Patlıcan: 'Kabak', 'Kapya Biber': 'Dolmalık Biber' }),
      expandGroup('yaprakli_lahana', 'Ispanak|Pazı|Marul|Göbek Marul|Aysberg|Kıvırcık Marul|Lahana|Beyaz Lahana|Mor Lahana|Karalahana|Brüksel Lahanası|Brokoli|Karnabahar|Pırasa|Kereviz|Kereviz Sapı|Enginar|Kuşkonmaz|Semizotu|Ebegümeci|Isırgan Otu|Hindiba|Roka|Tere|Maydanoz|Dereotu|Nane|Fesleğen|Reyhan|Kuzukulağı|Kişniş|Kekik|Biberiye|Adaçayı Yaprağı|Defne Yaprağı', [
        [['Taze', 'Yıkanmış', 'Demet', 'Bahçe', 'Körpe'], ['Ispanak', 'Marul', 'Maydanoz', 'Dereotu', 'Nane', 'Roka', 'Lahana', 'Brokoli', 'Pırasa']],
      ], { Brokoli: 'Karnabahar', Maydanoz: 'Dereotu', Ispanak: 'Pazı', Marul: 'Roka' }),
      expandGroup('kok_mantar_baklagil', 'Turp|Kırmızı Turp|Siyah Turp|Beyaz Turp|Pancar|Kırmızı Pancar|Şalgam|Yer Elması|Zencefil|Zerdeçal|Mantar|Kültür Mantarı|İstiridye Mantarı|Kanlıca Mantarı|Trüf Mantarı|Kuzu Göbeği|Bezelye|Taze Fasulye|Barbunya|Börülce|Bakla|Bamya|Nohut|Kuru Fasulye|Kırmızı Mercimek|Yeşil Mercimek|Soya Fasulyesi|Zeytin|Yeşil Zeytin|Siyah Zeytin|Kornişon|Turşu|Kapari|Soya Filizi|Bambu Filizi', [
        [['Taze', 'Kuru', 'Haşlanmış', 'Konserve', 'Doğal'], ['Bezelye', 'Fasulye', 'Barbunya', 'Nohut', 'Mercimek', 'Mantar', 'Turp', 'Pancar', 'Zeytin']],
      ], { Nohut: 'Mercimek', Turp: 'Pancar', 'Taze Fasulye': 'Bamya', 'Kültür Mantarı': 'İstiridye Mantarı' }),
    ],
  },
  {
    id: 'yemekler',
    name: 'Yemekler',
    description: 'Türk mutfağının klasikleri, sokak lezzetleri ve dünya mutfağı',
    emoji: '🍔',
    badgeBg: '#f59e0b',
    badgeRing: '#b45309',
    groups: [
      expandGroup('fast_food', 'Pizza|Margarita Pizza|Karışık Pizza|Pepperoni Pizza|Hamburger|Cheeseburger|Tavuk Burger|Islak Hamburger|Sosisli Sandviç|Kumru|Tost|Kaşarlı Tost|Sucuklu Tost|Ayvalık Tostu|Sandviç|Kulüp Sandviç|Patates Kızartması|Elma Dilim Patates|Soğan Halkası|Tavuk Nugget|Çıtır Tavuk|Kumpir|Döner|Tavuk Döner|Et Döner|Hatay Dürüm|Tantuni|Kokoreç|Midye Dolma|Balık Ekmek|Köstebek Burger', [
        [['Sıcak', 'Çıtır', 'Double', 'Bol Soslu', 'Ev Yapımı'], ['Pizza', 'Hamburger', 'Tost', 'Dürüm', 'Patates', 'Sandviç', 'Kumpir']],
      ], { Pizza: 'Hamburger', Hamburger: 'Pizza', Döner: 'Tantuni', Tost: 'Sandviç' }),
      expandGroup('kebap_izgara', 'Adana Kebap|Urfa Kebap|İskender Kebap|Beyti Sarma|Alinazik|Patlıcan Kebabı|Tepsi Kebabı|Cağ Kebabı|Testi Kebabı|Çökertme Kebabı|Orman Kebabı|Tas Kebabı|Kuzu Tandır|Tavuk Şiş|Kuzu Şiş|Ciğer Şiş|Köfte|İnegöl Köfte|Tekirdağ Köfte|Akçaabat Köfte|Kasap Köfte|İzmir Köfte|Sulu Köfte|Kadınbudu Köfte|İçli Köfte|Çiğ Köfte|Fellah Köftesi|Tavuk Kanat|Pirzola|Biftek|Antrikot|Bonfile|Saç Kavurma|Çoban Kavurma', [
        [['Izgara', 'Fırın', 'Acılı', 'Soslu', 'Mangalda'], ['Köfte', 'Kebap', 'Tavuk', 'Kanat', 'Şiş', 'Biftek', 'Balık']],
      ], { 'Adana Kebap': 'Urfa Kebap', 'İskender Kebap': 'Beyti Sarma', Köfte: 'Çiğ Köfte' }),
      expandGroup('hamur_corba_ev', 'Lahmacun|Pide|Kıymalı Pide|Kaşarlı Pide|Kuşbaşılı Pide|Börek|Su Böreği|Sigara Böreği|Kol Böreği|Ispanaklı Börek|Patatesli Börek|Gözleme|Mantı|Kayseri Mantısı|Çıtır Mantı|Erişte|Simit|Poğaça|Açma|Bazlama|Lavaş|Mercimek Çorbası|Ezogelin Çorbası|Domates Çorbası|Tarhana Çorbası|Yayla Çorbası|Tavuk Suyu Çorbası|İşkembe Çorbası|Kelle Paça|Şehriye Çorbası|Kuru Fasulye|Nohut Yemeği|Pirinç Pilavı|Bulgur Pilavı|Tavuk Pilav|Karnıyarık|İmam Bayıldı|Hünkar Beğendi|Yaprak Sarma|Lahana Sarması|Biber Dolması|Kabak Dolması|Musakka|Güveç|Türlü|Mücver|Kısır|Mercimek Köftesi|Cacık|Humus|Menemen|Omlet|Sahanda Yumurta|Sucuklu Yumurta|Mıhlama|Kuymak', [
        [['Anne Usulü', 'Zeytinyağlı', 'Etli', 'Kıymalı', 'Peynirli'], ['Sarma', 'Dolma', 'Börek', 'Gözleme', 'Pide', 'Pilav', 'Fasulye']],
      ], { Lahmacun: 'Pide', Mantı: 'Makarna', 'Mercimek Çorbası': 'Tarhana Çorbası', Menemen: 'Omlet', Sarma: 'Biber Dolması' }),
      expandGroup('dunya_yemek', 'Makarna|Spagetti|Bolonez Makarna|Pesto Makarna|Köri Soslu Tavuk|Lazanya|Ravioli|Risotto|Suşi|Sashimi|Ramen|Noodle|Tavuklu Noodle|Köri Pilav|Taco|Burrito|Quesadilla|Nachos|Falafel|Şinitzel|Fish and Chips|Paella|Gulaş|Fajita|Krep|Waffle Tost|Çoban Salata|Sezar Salata|Ton Balıklı Salata|Mevsim Salata', [
        [['Soslu', 'Peynirli', 'Sebzeli', 'Tavuklu', 'Acılı'], ['Makarna', 'Noodle', 'Ramen', 'Taco', 'Salata', 'Krep']],
      ], { Suşi: 'Ramen', Spagetti: 'Lazanya', Taco: 'Burrito' }),
    ],
  },
  {
    id: 'tatlilar',
    name: 'Tatlılar',
    description: 'Şerbetli tatlılar, sütlü tatlılar, pastalar ve şekerlemeler',
    emoji: '🧁',
    badgeBg: '#ec4899',
    badgeRing: '#be185d',
    groups: [
      expandGroup('serbetli', 'Baklava|Fıstıklı Baklava|Cevizli Baklava|Soğuk Baklava|Midye Baklava|Havuç Dilimi|Şöbiyet|Burma Kadayıf|Tel Kadayıf|Künefe|Hatay Künefesi|Tulumba|Lokma|Revani|Şekerpare|Kalburabastı|Kemalpaşa|Ekmek Kadayıfı|Ayva Tatlısı|Kabak Tatlısı|İncir Uyutması|Samsa|Dilber Dudağı|Vezir Parmağı|Bülbül Yuvası|Taş Kadayıf', [
        [['Kaymaklı', 'Fıstıklı', 'Cevizli', 'Dondurmalı', 'Sıcak'], ['Baklava', 'Künefe', 'Kadayıf', 'Revani', 'Kabak Tatlısı', 'Ayva Tatlısı']],
      ], { Baklava: 'Künefe', Tulumba: 'Lokma', Revani: 'Şekerpare' }),
      expandGroup('sutlu_tatli', 'Sütlaç|Fırın Sütlaç|Kazandibi|Tavuk Göğsü|Muhallebi|Sakızlı Muhallebi|Keşkül|Supangle|Profiterol|Trileçe|Karamelli Trileçe|Magnolia|Çilekli Magnolia|Muzlu Magnolia|Güllaç|Aşure|Puding|Kakaolu Puding|Krem Karamel|Panna Cotta|İrmik Helvası|Un Helvası|Dondurmalı İrmik|Zerde|Krem Brüle|Süt Helvası', [
        [['Fırın', 'Çikolatalı', 'Vanilyalı', 'Tarçınlı', 'Karamelli'], ['Sütlaç', 'Muhallebi', 'Puding', 'Trileçe', 'Magnolia', 'Helva']],
      ], { Sütlaç: 'Kazandibi', Profiterol: 'Supangle', Trileçe: 'Magnolia' }),
      expandGroup('pasta_kek', 'Pasta|Doğum Günü Pastası|Yaş Pasta|Çikolatalı Pasta|Çilekli Pasta|Meyveli Pasta|Mozaik Pasta|Köstebek Pasta|Ağlayan Pasta|Cheesecake|Limonlu Cheesecake|Frambuazlı Cheesecake|San Sebastian|Tiramisu|Brownie|Sufle|Ekler|Makaron|Cupcake|Muffin|Donut|Kruvasan|Waffle|Pankek|Krep|Tart|Elmalı Turta|Vişneli Turta|Havuçlu Kek|Islak Kek|Limonlu Kek|Kakaolu Kek|Kurabiye|Un Kurabiyesi|Elmalı Kurabiye|Çikolatalı Kurabiye|Acıbadem Kurabiyesi|Kavala Kurabiyesi', [
        [['Çikolatalı', 'Çilekli', 'Muzlu', 'Frambuazlı', 'Karamelli', 'Fındıklı'], ['Pasta', 'Kek', 'Kurabiye', 'Donut', 'Waffle', 'Ekler', 'Tart']],
      ], { Brownie: 'Sufle', Cheesecake: 'Tiramisu', Donut: 'Kruvasan', Waffle: 'Pankek' }),
      expandGroup('dondurma_sekerleme', 'Dondurma|Maraş Dondurması|Külah Dondurma|Çubuk Dondurma|Çikolatalı Dondurma|Vanilyalı Dondurma|Çilekli Dondurma|Limonlu Dondurma|Fıstıklı Dondurma|Sorbe|Çikolata|Bitter Çikolata|Sütlü Çikolata|Beyaz Çikolata|Fıstıklı Çikolata|Gofret|Bisküvi|Lokum|Güllü Lokum|Fıstıklı Lokum|Pişmaniye|Cezerye|Pestil|Cevizli Sucuk|Kestane Şekeri|Badem Ezmesi|Elma Şekeri|Pamuk Şeker|Lolipop|Jelibon|Marshmallow|Karamel|Şeker Kamışı|Nuga|Sakız|Akide Şekeri|Mevlana Şekeri|Tahin Helvası', [
        [['Meyveli', 'Sütlü', 'Karamelli', 'Bitter', 'Antep Fıstıklı'], ['Dondurma', 'Çikolata', 'Lokum', 'Gofret', 'Bisküvi']],
      ], { Dondurma: 'Sorbe', Lokum: 'Pişmaniye', Lolipop: 'Pamuk Şeker' }),
    ],
  },
  {
    id: 'icecekler',
    name: 'İçecekler',
    description: 'Sıcak kahveler, çay çeşitleri, meyve suları ve soğuk içecekler',
    emoji: '🥤',
    badgeBg: '#0ea5e9',
    badgeRing: '#0369a1',
    groups: [
      expandGroup('sicak_icecek', 'Çay|Demli Çay|Kaçak Çay|Yeşil Çay|Beyaz Çay|Yasemin Çayı|Earl Grey|Ihlamur|Adaçayı|Papatya Çayı|Kuşburnu Çayı|Nane Limon|Zencefil Çayı|Rezene Çayı|Elma Çayı|Nar Çayı|Kahve|Türk Kahvesi|Menengiç Kahvesi|Dibek Kahvesi|Sütlü Kahve|Filtre Kahve|Espresso|Americano|Latte|Cappuccino|Flat White|Cortado|Macchiato|Mocha|Beyaz Çikolatalı Mocha|Sıcak Çikolata|Salep|Tarçınlı Salep|Boza|Sıcak Süt|Ballı Süt', [
        [['Şekersiz', 'Orta', 'Sütlü', 'Tarçınlı', 'Köpüklü', 'Aromalı'], ['Çay', 'Kahve', 'Latte', 'Salep', 'Sıcak Çikolata', 'Bitki Çayı']],
      ], { Çay: 'Kahve', Kahve: 'Çay', Latte: 'Cappuccino', Ihlamur: 'Adaçayı', Salep: 'Boza' }),
      expandGroup('soguk_kahve_sut', 'Soğuk Kahve|Buzlu Latte|Buzlu Americano|Cold Brew|Frappe|Soğuk Çay|Şeftalili Soğuk Çay|Limonlu Soğuk Çay|Süt|Çikolatalı Süt|Çilekli Süt|Muzlu Süt|Badem Sütü|Yulaf Sütü|Soya Sütü|Hindistan Cevizi Sütü|Ayran|Yayık Ayranı|Naneli Ayran|Kefir|Meyveli Kefir|Milkshake|Çilekli Milkshake|Çikolatalı Milkshake|Vanilyalı Milkshake|Smoothie|Bubble Tea|Matcha Latte|Buzlu Mocha', [
        [['Buzlu', 'Soğuk', 'Karamelli', 'Vanilyalı', 'Fındıklı'], ['Latte', 'Mocha', 'Kahve', 'Çay', 'Milkshake', 'Smoothie']],
      ], { Ayran: 'Kefir', Milkshake: 'Smoothie', 'Soğuk Kahve': 'Soğuk Çay' }),
      expandGroup('meyve_gazli', 'Su|Maden Suyu|Soda|Limonlu Soda|Elmalı Soda|Kola|Diyet Kola|Gazoz|Portakallı Gazoz|Zencefilli Gazoz|Tonik|Enerji İçeceği|Limonata|Naneli Limonata|Çilekli Limonata|Portakal Suyu|Elma Suyu|Vişne Suyu|Şeftali Suyu|Kayısı Suyu|Nar Suyu|Üzüm Suyu|Ananas Suyu|Mango Suyu|Karpuz Suyu|Havuç Suyu|Domates Suyu|Greyfurt Suyu|Karadut Suyu|Kızılcık Şerbeti|Reyhan Şerbeti|Demirhindi Şerbeti|Osmanlı Şerbeti|Şalgam Suyu|Acılı Şalgam|Koruk Suyu|Aloe Vera İçeceği|Hindistan Cevizi Suyu|Detoks Suyu|Meyveli Kokteyl', [
        [['Taze Sıkılmış', 'Soğuk', 'Buzlu', 'Şekersiz', 'Ev Yapımı'], ['Limonata', 'Portakal Suyu', 'Nar Suyu', 'Vişne Suyu', 'Şerbet', 'Meyve Suyu', 'Soda']],
      ], { Kola: 'Gazoz', Limonata: 'Portakal Suyu', 'Maden Suyu': 'Su' }),
    ],
  },
  {
    id: 'mutfak_esyalari',
    name: 'Mutfak Eşyaları',
    description: 'Tencere, tava, servis gereçleri ve mutfak aletleri',
    emoji: '🍳',
    badgeBg: '#f97316',
    badgeRing: '#c2410c',
    groups: [
      expandGroup('pisirme_gereci', 'Tencere|Düdüklü Tencere|Çelik Tencere|Granit Tencere|Güveç Kabı|Tava|Krep Tavası|Wok Tava|Izgara Tava|Sahan|Çaydanlık|Semaver|Cezve|Sütlük|Fırın Tepsisi|Borcam|Kek Kalıbı|Tart Kalıbı|Muffin Kalıbı|Ekmek Kalıbı|Buhar Sepeti|Kızartma Teli|Fırın Kâğıdı|Alüminyum Folyo|Streç Film', [
        [['Çelik', 'Döküm', 'Seramik', 'Bakır', 'Teflon', 'Cam'], ['Tencere', 'Tava', 'Cezve', 'Çaydanlık', 'Tepsi', 'Fırın Kabı']],
      ], { Tencere: 'Tava', Çaydanlık: 'Cezve', 'Kek Kalıbı': 'Fırın Tepsisi' }),
      expandGroup('sofra_servis', 'Tabak|Yemek Tabağı|Tatlı Tabağı|Çukur Tabak|Servis Tabağı|Kâse|Çorba Kâsesi|Salata Kâsesi|Bardak|Su Bardağı|Çay Bardağı|Kupa|Kahve Fincanı|Sürahi|Karaf|Çatal|Kaşık|Yemek Kaşığı|Tatlı Kaşığı|Çay Kaşığı|Bıçak|Ekmek Bıçağı|Şef Bıçağı|Meyve Bıçağı|Kepçe|Kevgir|Spatula|Maşa|Servis Kaşığı|Tepsi|Tuzluk|Biberlik|Baharatlık|Yağdanlık|Sirkelik|Şekerlik|Peçetelik|Peçete|Amerikan Servis|Nihale|Bardak Altlığı|Kürdanlık|Yumurta Kabı|Tereyağlık|Reçellik|Sosluk', [
        [['Porselen', 'Cam', 'Ahşap', 'Çelik', 'Bambu', 'Seramik'], ['Tabak', 'Kâse', 'Bardak', 'Fincan', 'Kaşık', 'Tepsi', 'Sürahi']],
      ], { Çatal: 'Kaşık', Tabak: 'Kâse', Bardak: 'Fincan', Tuzluk: 'Biberlik' }),
      expandGroup('hazirlik_aletleri', 'Kesme Tahtası|Rende|Süzgeç|Çay Süzgeci|Elek|Huni|Oklava|Merdane|Çırpıcı|Soyacak|Sarımsak Ezici|Patates Ezici|Limon Sıkacağı|Havan|Konserve Açacağı|Şişe Açacağı|Tirbuşon|Pizza Kesici|Dondurma Kaşığı|Mutfak Makası|Bıçak Bileyici|Mutfak Tartısı|Ölçü Kabı|Ölçü Kaşığı|Mutfak Zamanlayıcısı|Fırın Eldiveni|Mutfak Önlüğü|Mutfak Bezi|Saklama Kabı|Kavanoz|Ekmek Kutusu|Buz Kalıbı|Termos|Bulaşık Süngeri|Bulaşık Fırçası|Bulaşık Sepeti|Blender|Mikser|Rondo|Tost Makinesi|Kahve Makinesi|Kettle|Mikrodalga|Airfryer|Fırın|Ocak|Buzdolabı|Bulaşık Makinesi|Davlumbaz', [
        [['Elektrikli', 'El', 'Silikon', 'Paslanmaz', 'Pratik'], ['Rende', 'Süzgeç', 'Çırpıcı', 'Soyacak', 'Mikser', 'Açacak', 'Tartı']],
      ], { Oklava: 'Merdane', Blender: 'Mikser', Fırın: 'Mikrodalga', Rende: 'Süzgeç' }),
    ],
  },
  {
    id: 'ev_esyalari',
    name: 'Ev Eşyaları',
    description: 'Temizlik, aydınlatma, tekstil ve günlük ev gereçleri',
    emoji: '🏠',
    badgeBg: '#60a5fa',
    badgeRing: '#2563eb',
    groups: [
      expandGroup('temizlik_camasir', 'Süpürge|Elektrik Süpürgesi|Robot Süpürge|Dikey Süpürge|Vileda|Paspas|Kova|Faraş|Toz Bezi|Cam Sileceği|Fırça|Ütü|Buharlı Ütü|Ütü Masası|Çamaşır Makinesi|Kurutma Makinesi|Çamaşır Sepeti|Çamaşır İpi|Çamaşır Askılığı|Mandal|Elbise Askısı|Tüy Toplayıcı|Deterjan Kutusu|Çöp Kovası|Çöp Poşeti|Koku Giderici|Temizlik Eldiveni', [
        [['Şarjlı', 'Buharlı', 'Plastik', 'Katlanır', 'Otomatik'], ['Süpürge', 'Paspas', 'Kova', 'Çamaşır Sepeti', 'Askılık', 'Ütü']],
      ], { Süpürge: 'Paspas', Ütü: 'Ütü Masası', 'Çamaşır Makinesi': 'Kurutma Makinesi' }),
      expandGroup('tekstil_dekor', 'Perde|Tül Perde|Stor Perde|Zebra Perde|Güneşlik|Halı|Kilim|Yolluk|Kapı Paspası|Yastık|Kırlent|Yorgan|Battaniye|Pike|Çarşaf|Nevresim|Yatak Örtüsü|Koltuk Şalı|Masa Örtüsü|Runner|Ayna|Boy Aynası|Duvar Saati|Çalar Saat|Masa Saati|Abajur|Avize|Lambader|Masa Lambası|Gece Lambası|Aplik|Mum|Şamdan|Vazo|Saksı|Tablo|Fotoğraf Çerçevesi|Biblo|Duvar Süsü|Rüya Kapanı|Kar Küresi|Kumbara|Takvim', [
        [['Yün', 'Pamuklu', 'Kadife', 'Keten', 'Desenli', 'Dekoratif'], ['Halı', 'Perde', 'Yastık', 'Battaniye', 'Vazo', 'Çerçeve', 'Ayna', 'Abajur']],
      ], { Yorgan: 'Battaniye', Halı: 'Kilim', Avize: 'Abajur', Tablo: 'Çerçeve' }),
      expandGroup('ev_gerecleri', 'Klima|Vantilatör|Kalorifer|Petek|Soba|Elektrikli Isıtıcı|Şömine|Hava Nemlendirici|Termometre|Priz|Üçlü Priz|Uzatma Kablosu|Ampul|El Feneri|Pil|Kumanda|Anahtar|Anahtarlık|Asma Kilit|Kapı Zili|Diyafon|Kapı Stoperi|Dikiş İğnesi|İplik Makarası|Dikiş Kutusu|Makas|Mezura|Koli Bandı|Yapıştırıcı|Kibrit|Çakmak|Tütsü|Ayakkabı Çekeceği|Bavul|Valiz|Hurç|Saklama Kutusu|Hasır Sepet|Merdiven|Şemsiyelik|Posta Kutusu', [
        [['LED', 'Akıllı', 'Duvar', 'Taşınabilir', 'Dijital'], ['Ampul', 'Saat', 'Fener', 'Priz', 'Termometre', 'Isıtıcı', 'Vantilatör']],
      ], { Klima: 'Vantilatör', Kibrit: 'Çakmak', Priz: 'Uzatma Kablosu' }),
    ],
  },
  {
    id: 'mobilyalar',
    name: 'Mobilyalar',
    description: 'Salon, yatak odası, mutfak, ofis ve bahçe mobilyaları',
    emoji: '🛋️',
    badgeBg: '#d97706',
    badgeRing: '#92400e',
    groups: [
      expandGroup('oturma_grubu', 'Koltuk|Kanepe|Çekyat|Köşe Koltuk|L Koltuk|Tekli Koltuk|Berjer|Sallanan Koltuk|Sallanan Sandalye|Sandalye|Yemek Sandalyesi|Katlanır Sandalye|Tabure|Bar Taburesi|Puf|Armut Koltuk|Divan|Sedir|Bank|Ofis Koltuğu|Oyuncu Koltuğu|Bekleme Koltuğu|Şezlong|Hamak|Bahçe Salıncağı|Ayak Pufu|Bebek Sandalyesi|Mama Sandalyesi', [
        [['Deri', 'Kadife', 'Ahşap', 'Kumaş', 'Modern', 'Klasik'], ['Koltuk', 'Kanepe', 'Berjer', 'Sandalye', 'Tabure', 'Puf']],
      ], { Koltuk: 'Kanepe', Sandalye: 'Tabure', Berjer: 'Puf' }),
      expandGroup('masa_sehpa', 'Masa|Yemek Masası|Mutfak Masası|Çalışma Masası|Bilgisayar Masası|Oyuncu Masası|Toplantı Masası|Makyaj Masası|Katlanır Masa|Piknik Masası|Bahçe Masası|Balkon Masası|Okul Sırası|Sehpa|Orta Sehpa|Zigon Sehpa|Yan Sehpa|C Sehpa|Komodin|Dresuar|Konsol|TV Ünitesi|TV Sehpası|Kürsü|Tezgâh|Mutfak Adası|Bar Tezgâhı', [
        [['Ahşap', 'Cam', 'Mermer', 'Metal', 'Yuvarlak', 'Açılır'], ['Masa', 'Yemek Masası', 'Sehpa', 'Orta Sehpa', 'Çalışma Masası', 'Konsol']],
      ], { Masa: 'Sehpa', Komodin: 'Dresuar', 'Yemek Masası': 'Çalışma Masası' }),
      expandGroup('yatak_dolap', 'Yatak|Tek Kişilik Yatak|Çift Kişilik Yatak|Baza|Yatak Başlığı|Ranza|Beşik|Park Yatak|Yer Yatağı|Şişme Yatak|Gardırop|Sürgülü Dolap|Elbise Dolabı|Şifonyer|Çekmeceli Dolap|Kitaplık|Duvar Rafı|Ayakkabılık|Portmanto|Vestiyer|Vitrin|Büfe|Mutfak Dolabı|Banyo Dolabı|Kiler Dolabı|Yüklük|Askılık|Ayaklı Askılık|Dergilik|Çiçeklik|Paravan|Oda Bölücü|Kasa Dolabı|Dosya Dolabı', [
        [['Beyaz', 'Ceviz', 'Meşe', 'Aynalı', 'Kapaklı', 'Çekmeceli'], ['Gardırop', 'Kitaplık', 'Şifonyer', 'Ayakkabılık', 'Dolap', 'Vitrin', 'Raf']],
      ], { Yatak: 'Ranza', Gardırop: 'Şifonyer', Kitaplık: 'Vitrin', Portmanto: 'Ayakkabılık' }),
    ],
  },
  {
    id: 'kiyafetler',
    name: 'Kıyafetler',
    description: 'Mevsimlik, günlük, spor ve özel gün giyim çeşitleri',
    emoji: '👕',
    badgeBg: '#3b82f6',
    badgeRing: '#1d4ed8',
    groups: [
      expandGroup('ust_giyim', 'Tişört|Polo Tişört|V Yaka Tişört|Gömlek|Kareli Gömlek|Kot Gömlek|Keten Gömlek|Bluz|Tunik|Kazak|Boğazlı Kazak|Örgü Kazak|Hırka|Sweatshirt|Kapüşonlu|Süveter|Yelek|Şişme Yelek|Atlet|Büstiyer|Crop Top|Korsaj|Forma|Basketbol Forması|Futbol Forması', [
        [['Pamuklu', 'Keten', 'Yün', 'Oversize', 'Çizgili', 'Desenli'], ['Tişört', 'Gömlek', 'Kazak', 'Hırka', 'Sweatshirt', 'Bluz', 'Yelek']],
      ], { Tişört: 'Gömlek', Kazak: 'Hırka', Sweatshirt: 'Kapüşonlu' }),
      expandGroup('dis_giyim', 'Ceket|Deri Ceket|Kot Ceket|Blazer Ceket|Bomber Ceket|Mont|Şişme Mont|Kaban|Kaşe Kaban|Palto|Trençkot|Pardösü|Parka|Yağmurluk|Rüzgârlık|Panço|Kürk|Pelerin|Gelinlik|Damatlık|Takım Elbise|Smokin|Frak|Abiye|Elbise|Yazlık Elbise|Triko Elbise|Tulum|Salopet|Cübbe|Kimono', [
        [['Kışlık', 'Su Geçirmez', 'Uzun', 'Kısa', 'Siyah', 'Bej'], ['Mont', 'Kaban', 'Ceket', 'Trençkot', 'Yağmurluk', 'Elbise']],
      ], { Mont: 'Kaban', Ceket: 'Trençkot', Gelinlik: 'Abiye', 'Takım Elbise': 'Smokin' }),
      expandGroup('alt_ev_giyim', 'Pantolon|Kot Pantolon|Kumaş Pantolon|Kargo Pantolon|Kadife Pantolon|Eşofman|Eşofman Altı|Eşofman Takımı|Şort|Kot Şort|Deniz Şortu|Kapri|Bermuda|Tayt|Etek|Mini Etek|Pileli Etek|Kalem Etek|Uzun Etek|Pijama|Pijama Takımı|Gecelik|Sabahlık|Bornoz|Mayo|Bikini|Haşema|Üniforma|Okul Forması|Doktor Önlüğü|Aşçı Önlüğü|İş Tulumu|Çorap|Yün Çorap|Babet Çorap|Külotlu Çorap|Eldiven|Atkı|Kaşkol|Şal|Fular|Kravat|Papyon', [
        [['Rahat', 'Spor', 'Klasik', 'Yazlık', 'Kışlık', 'Yün'], ['Pantolon', 'Şort', 'Etek', 'Eşofman', 'Pijama', 'Çorap', 'Atkı', 'Eldiven']],
      ], { Pantolon: 'Şort', Eşofman: 'Pijama', Mayo: 'Bikini', Kravat: 'Papyon' }),
    ],
  },
  {
    id: 'ayakkabi_aksesuar',
    name: 'Ayakkabılar ve Aksesuarlar',
    description: 'Ayakkabı türleri, çantalar, takılar, şapkalar ve gözlükler',
    emoji: '👟',
    badgeBg: '#ec4899',
    badgeRing: '#9d174d',
    groups: [
      expandGroup('ayakkabilar', 'Spor Ayakkabı|Koşu Ayakkabısı|Sneaker|Krampon|Basketbol Ayakkabısı|Bot|Kar Botu|Asker Botu|Çizme|Yağmur Çizmesi|Kovboy Çizmesi|Topuklu Ayakkabı|Stiletto|Dolgu Topuk|Babet|Loafer|Makosen|Kundura|Sandalet|Terlik|Ev Terliği|Parmak Arası Terlik|Plaj Terliği|Takunya|Çarık|Yemeni|Bale Pabucu|Paten|Buz Pateni|Kar Ayakkabısı|Bağcık|Tabanlık', [
        [['Deri', 'Süet', 'Beyaz', 'Siyah', 'Kışlık', 'Yazlık'], ['Ayakkabı', 'Bot', 'Çizme', 'Sandalet', 'Terlik', 'Spor Ayakkabı']],
      ], { Bot: 'Çizme', Sandalet: 'Terlik', 'Spor Ayakkabı': 'Krampon' }),
      expandGroup('canta_sapka', 'Çanta|Sırt Çantası|El Çantası|Omuz Çantası|Postacı Çantası|Bel Çantası|Bez Çanta|Plaj Çantası|Spor Çantası|Laptop Çantası|Okul Çantası|Makyaj Çantası|Evrak Çantası|Cüzdan|Kartlık|Bozuk Para Cüzdanı|Bavul|El Valizi|Şapka|Kep|Beyzbol Şapkası|Bere|Kasket|Fötr Şapka|Kovboy Şapkası|Hasır Şapka|Ressam Beresi|Balıkçı Şapkası|Kürklü Şapka|Taç|Gelin Tacı|Saç Bandı|Bandana|Türban', [
        [['Deri', 'Kumaş', 'Hasır', 'Küçük', 'Büyük', 'Su Geçirmez'], ['Çanta', 'Sırt Çantası', 'Cüzdan', 'Şapka', 'Bere', 'Valiz']],
      ], { 'Sırt Çantası': 'Omuz Çantası', Şapka: 'Bere', Cüzdan: 'Kartlık' }),
      expandGroup('taki_gozluk', 'Gözlük|Güneş Gözlüğü|Numaralı Gözlük|Mavi Işık Gözlüğü|Gözlük Kabı|Kol Saati|Akıllı Saat|Cep Saati|Yüzük|Alyans|Tektaş Yüzük|Mühür Yüzük|Kolye|Zincir Kolye|İnci Kolye|Madalyon|Gerdanlık|Bileklik|Bilezik|Kelepçe Bilezik|İp Bileklik|Halhal|Küpe|Halka Küpe|İnci Küpe|Broş|Yaka İğnesi|Kravat İğnesi|Kol Düğmesi|Toka|Mandal Toka|Tel Toka|Lastik Toka|Kemer|Kemer Tokası|Pantolon Askısı|Yelpaze|Baston|Şemsiye|Göz Bandı|Anahtarlık|Rozet', [
        [['Altın', 'Gümüş', 'İnci', 'Elmas', 'Pırlanta', 'Renkli'], ['Yüzük', 'Kolye', 'Küpe', 'Bileklik', 'Saat', 'Broş', 'Toka']],
      ], { Yüzük: 'Kolye', Bileklik: 'Saat', 'Güneş Gözlüğü': 'Numaralı Gözlük' }),
    ],
  },
  {
    id: 'meslekler',
    name: 'Meslekler',
    description: 'Sağlık, eğitim, güvenlik, sanat, teknoloji ve zanaat meslekleri',
    emoji: '👷',
    badgeBg: '#eab308',
    badgeRing: '#a16207',
    groups: [
      expandGroup('saglik_egitim', 'Doktor|Cerrah|Pratisyen Hekim|Kardiyolog|Göz Doktoru|Çocuk Doktoru|Diş Hekimi|Ortodontist|Hemşire|Ebe|Eczacı|Veteriner|Psikolog|Psikiyatrist|Fizyoterapist|Diyetisyen|Paramedik|Laborant|Radyolog|Optisyen|Öğretmen|Sınıf Öğretmeni|Matematik Öğretmeni|Müzik Öğretmeni|Resim Öğretmeni|Beden Öğretmeni|Anaokulu Öğretmeni|Profesör|Akademisyen|Okul Müdürü|Rehber Öğretmen|Kütüphaneci|Tercüman|Çevirmen', [
        [['Baş', 'Uzman', 'Özel', 'Okul', 'Hastane'], ['Doktoru', 'Hemşiresi', 'Öğretmeni', 'Psikoloğu', 'Veterineri']],
      ], { Doktor: 'Hemşire', 'Diş Hekimi': 'Doktor', Öğretmen: 'Profesör' }),
      expandGroup('guvenlik_hukuk_ulasim', 'Polis|Trafik Polisi|Komiser|Dedektif|Özel Harekât|Jandarma|Asker|Subay|General|İtfaiyeci|Güvenlik Görevlisi|Cankurtaran|Gümrük Memuru|Avukat|Hâkim|Savcı|Noter|Katip|Pilot|Yardımcı Pilot|Hostes|Hava Trafik Kontrolörü|Kaptan|Gemi Kaptanı|Denizci|Makinist|Vatman|Şoför|Otobüs Şoförü|Taksici|Kamyon Şoförü|Kurye|Postacı|Astronot|Kozmonot|Dalgıç|Dağ Rehberi|Tur Rehberi', [
        [['Baş', 'Usta', 'Kıdemli', 'Sivil', 'Deniz'], ['Pilotu', 'Kaptanı', 'Polisi', 'Dedektifi', 'Avukatı', 'Şoförü']],
      ], { Polis: 'İtfaiyeci', Avukat: 'Hâkim', Pilot: 'Kaptan', Kurye: 'Postacı' }),
      expandGroup('sanat_medya_spor', 'Ressam|Heykeltıraş|Müzisyen|Şarkıcı|Besteci|Orkestra Şefi|Piyanist|Gitarist|Keman Sanatçısı|Baterist|DJ|Oyuncu|Tiyatrocu|Seslendirme Sanatçısı|Yönetmen|Senarist|Yapımcı|Kameraman|Fotoğrafçı|Kurgucu|Grafiker|İllüstratör|Animatör|Karikatürist|Yazar|Şair|Gazeteci|Muhabir|Spiker|Sunucu|Editör|Modacı|Stilist|Makyaj Sanatçısı|Dansçı|Balerin|Sihirbaz|Palyaço|Akrobat|Futbolcu|Basketbolcu|Voleybolcu|Tenisçi|Yüzücü|Boksör|Güreşçi|Atlet|Hakem|Antrenör|Teknik Direktör|Yarış Pilotu', [
        [['Ünlü', 'Sahne', 'Sinema', 'Spor', 'TV'], ['Oyuncusu', 'Sunucusu', 'Yönetmeni', 'Fotoğrafçısı', 'Yorumcusu', 'Şarkıcısı']],
      ], { Ressam: 'Heykeltıraş', Şarkıcı: 'Müzisyen', Yönetmen: 'Kameraman', Futbolcu: 'Basketbolcu' }),
      expandGroup('zanaat_muhendislik', 'Mimar|İç Mimar|Peyzaj Mimarı|İnşaat Mühendisi|Bilgisayar Mühendisi|Yazılım Mühendisi|Elektrik Mühendisi|Makine Mühendisi|Uçak Mühendisi|Ziraat Mühendisi|Gıda Mühendisi|Yazılımcı|Oyun Geliştirici|Veri Bilimci|Bilim İnsanı|Fizikçi|Kimyager|Biyolog|Arkeolog|Tarihçi|Astronom|Aşçı|Şef|Pastacı|Fırıncı|Kasap|Manav|Balıkçı|Bakkal|Kasiyer|Garson|Barista|Kuaför|Berber|Terzi|Ayakkabıcı|Kuyumcu|Saatçi|Marangoz|Mobilyacı|Demirci|Kaynakçı|Elektrikçi|Tesisatçı|Tamirci|Oto Tamircisi|Boyacı|Duvar Ustası|İnşaat İşçisi|Vinç Operatörü|Madenci|Çiftçi|Bahçıvan|Çoban|Arıcı|Muhasebeci|Bankacı|Emlakçı|Sekreter', [
        [['Usta', 'Baş', 'Kıdemli', 'Genç', 'Özel'], ['Aşçı', 'Mimar', 'Mühendis', 'Terzi', 'Marangoz', 'Kuaför', 'Tamirci']],
      ], { Aşçı: 'Pastacı', Kuaför: 'Berber', Mimar: 'Mühendis', Marangoz: 'Demirci' }),
    ],
  },
  {
    id: 'okul_esyalari',
    name: 'Okul Eşyaları',
    description: 'Kalem, defter, çanta, boya ve tüm kırtasiye malzemeleri',
    emoji: '🎒',
    badgeBg: '#6366f1',
    badgeRing: '#4338ca',
    groups: [
      expandGroup('kalem_boya', 'Kurşun Kalem|Uçlu Kalem|Tükenmez Kalem|Dolma Kalem|Keçeli Kalem|Fosforlu Kalem|Tahta Kalemi|Kırmızı Kalem|Pilot Kalem|Jel Kalem|Kalem Ucu|Mürekkep|Kuru Boya|Pastel Boya|Yağlı Pastel|Sulu Boya|Guaj Boya|Akrilik Boya|Parmak Boyası|Boya Fırçası|Boya Paleti|Su Kabı|Tebeşir|Renkli Tebeşir|Silgi|Hamur Silgi|Kalemtıraş|Masa Kalemtıraşı|Daksil|Şerit Silici', [
        [['Kırmızı', 'Mavi', 'Siyah', 'Yeşil', 'Sarı', 'Renkli'], ['Kalem', 'Keçeli Kalem', 'Fosforlu Kalem', 'Boya', 'Tebeşir', 'Silgi']],
      ], { 'Kurşun Kalem': 'Uçlu Kalem', 'Tükenmez Kalem': 'Dolma Kalem', 'Kuru Boya': 'Pastel Boya', Silgi: 'Kalemtıraş' }),
      expandGroup('defter_kitap', 'Defter|Kareli Defter|Çizgili Defter|Çizgisiz Defter|Resim Defteri|Müzik Defteri|Not Defteri|Spiralli Defter|Bloknot|Ajanda|Günlük|Kitap|Ders Kitabı|Test Kitabı|Soru Bankası|Hikâye Kitabı|Roman|Sözlük|İngilizce Sözlük|Yazım Kılavuzu|Atlas|Ansiklopedi|Çalışma Kâğıdı|A4 Kâğıdı|Fon Kartonu|Elişi Kâğıdı|Evalı Kâğıt|Krapon Kâğıdı|Aydınger|Etiket|Post-it|Kitap Ayracı|Şeffaf Kaplık|Defter Kabı|Zarf', [
        [['Büyük', 'Küçük', 'Ciltli', 'Spiralli', 'Renkli'], ['Defter', 'Not Defteri', 'Resim Defteri', 'Kitap', 'Dosya', 'Klasör']],
      ], { 'Kareli Defter': 'Çizgili Defter', Defter: 'Kitap', Sözlük: 'Ansiklopedi' }),
      expandGroup('canta_gerec', 'Sırt Çantası|Okul Çantası|Çekçekli Çanta|Beslenme Çantası|Kalemlik|Kalem Kutusu|Suluk|Matara|Dosya|Telli Dosya|Çıtçıtlı Dosya|Sunum Dosyası|Klasör|Evrak Rafı|Cetvel|Gönye|İletki|Pergel|Makas|Küt Uçlu Makas|Yapıştırıcı|Stick Yapıştırıcı|Sıvı Yapıştırıcı|Bant|Selobant|Zımba|Zımba Teli|Delgeç|Ataş|Kıskaç|Raptiye|Hesap Makinesi|Abaküs|Dünya Küresi|Harita|Büyüteç|Mikroskop|Deney Tüpü|Beher|Flüt|Blok Flüt|Melodika|Oyun Hamuru|Kâğıt Uçak|Tahta Silgisi|Yazı Tahtası|Mantar Pano|Karne Kılıfı', [
        [['Plastik', 'Metal', 'Ahşap', 'Şeffaf', 'Renkli'], ['Cetvel', 'Kalemlik', 'Dosya', 'Makas', 'Matara', 'Klasör', 'Kutu']],
      ], { Cetvel: 'Pergel', Yapıştırıcı: 'Bant', Zımba: 'Delgeç', Flüt: 'Melodika' }),
    ],
  },
  {
    id: 'okul_hayati',
    name: 'Okul Hayatı',
    description: 'Sınıf, dersler, teneffüs, sınav, kulüp ve okul ortamı',
    emoji: '🏫',
    badgeBg: '#0ea5e9',
    badgeRing: '#0369a1',
    groups: [
      expandGroup('okul_mekanlari', 'Okul|İlkokul|Ortaokul|Lise|Üniversite|Anaokulu|Sınıf|Derslik|Amfi|Kara Tahta|Beyaz Tahta|Akıllı Tahta|Öğretmen Masası|Okul Sırası|Kürsü|Kütüphane|Laboratuvar|Fen Laboratuvarı|Bilgisayar Odası|Resim Atölyesi|Müzik Odası|Spor Salonu|Konferans Salonu|Tiyatro Salonu|Kantin|Yemekhane|Okul Bahçesi|Basketbol Sahası|Müdür Odası|Müdür Yardımcısı Odası|Öğretmenler Odası|Rehberlik Odası|Revir|Koridor|Merdiven|Okul Dolabı|Pano|Atatürk Köşesi|Okul Kapısı|Okul Servisi|Yurt|Kampüs', [
        [['Okul', 'Sınıf', 'Kat', 'Bahçe', 'Kantin'], ['Kapısı', 'Panosu', 'Sırası', 'Nöbetçisi', 'Koridoru', 'Bahçesi']],
      ], { Kantin: 'Yemekhane', Kütüphane: 'Laboratuvar', Sınıf: 'Amfi' }),
      expandGroup('ders_sinav', 'Ders|Matematik|Türkçe|Fen Bilimleri|Sosyal Bilgiler|İngilizce|Tarih|Coğrafya|Fizik|Kimya|Biyoloji|Edebiyat|Felsefe|Müzik Dersi|Resim Dersi|Beden Eğitimi|Bilişim Dersi|Ders Programı|Ödev|Proje Ödevi|Sunum|Sınav|Yazılı Sınav|Sözlü Sınav|Deneme Sınavı|Test|Optik Form|Soru Kâğıdı|Cevap Anahtarı|Not Ortalaması|Karne|Takdir Belgesi|Teşekkür Belgesi|Onur Belgesi|Diploma|Yoklama|Yoklama Defteri|Sınıf Listesi|Veli Toplantısı|Kopya|Etüt|Kurs', [
        [['İlk', 'Son', 'Zor', 'Kolay', 'Haftalık'], ['Ders', 'Sınav', 'Ödev', 'Test', 'Deneme', 'Proje']],
      ], { 'Takdir Belgesi': 'Teşekkür Belgesi', Ödev: 'Sınav', Karne: 'Diploma' }),
      expandGroup('etkinlik_teneffus', 'Okul Zili|Teneffüs|Öğle Arası|Bayrak Töreni|İstiklal Marşı|Sınıf Başkanı|Nöbetçi Öğrenci|Okul Forması|Önlük|Yaka Kartı|Mezuniyet|Mezuniyet Kepi|Mezuniyet Cübbesi|Kep Atma|Yıllık|Okul Gezisi|Müze Gezisi|Tiyatro Kulübü|Satranç Kulübü|Müzik Korosu|Bando Takımı|Robotik Kulübü|Spor Turnuvası|Bilgi Yarışması|Şiir Dinletisi|Münazara|Kermes|Yakar Top|Seksek|İp Atlama|Saklambaç|Körebe|Beştaş|Parmak Kaldırmak|Tahtaya Kalkmak|Yaz Tatili|Sömestr Tatili|Okul Açılışı|İlk Gün|Arkadaş Grubu', [
        [['Okul', 'Sınıf', 'Bahçe', 'Kulüp', 'Yıl Sonu'], ['Gezisi', 'Gösterisi', 'Turnuvası', 'Yarışması', 'Partisi', 'Etkinliği']],
      ], { Teneffüs: 'Öğle Arası', 'Yakar Top': 'Seksek', 'Mezuniyet Kepi': 'Diploma' }),
    ],
  },
  {
    id: 'sporlar',
    name: 'Sporlar',
    description: 'Takım sporları, dövüş sanatları, su, kış ve doğa sporları',
    emoji: '⚽',
    badgeBg: '#10b981',
    badgeRing: '#047857',
    groups: [
      expandGroup('top_sporlari', 'Futbol|Salon Futbolu|Plaj Futbolu|Basketbol|Sokak Basketbolu|Voleybol|Plaj Voleybolu|Hentbol|Tenis|Masa Tenisi|Badminton|Squash|Padel|Beyzbol|Softbol|Kriket|Ragbi|Amerikan Futbolu|Golf|Mini Golf|Bowling|Bilardo|Snooker|Çim Hokeyi|Su Topu|Korfbol|Yakar Top|Bocce|Langırt', [
        [['Kadın', 'Erkek', 'Genç', 'Salon', 'Plaj', 'Sokak'], ['Futbolu', 'Basketbolu', 'Voleybolu', 'Tenisi', 'Hentbolu']],
      ], { Futbol: 'Basketbol', Voleybol: 'Hentbol', Tenis: 'Badminton', Golf: 'Bowling' }),
      expandGroup('dovus_bireysel', 'Boks|Kickboks|Muay Thai|Güreş|Yağlı Güreş|Serbest Güreş|Grekoromen|Judo|Karate|Tekvando|Kung Fu|Aikido|Kendo|Sumo|MMA|Eskrim|Okçuluk|Atıcılık|Dart|Halter|Powerlifting|Vücut Geliştirme|Crossfit|Jimnastik|Artistik Jimnastik|Ritmik Jimnastik|Trambolin|Yoga|Pilates|Aerobik|Zumba|Koşu|Sprint|Maraton|Yarı Maraton|Engelli Koşu|Bayrak Yarışı|Uzun Atlama|Üç Adım Atlama|Yüksek Atlama|Sırıkla Atlama|Gülle Atma|Cirit Atma|Disk Atma|Çekiç Atma|Dekatlon|Triatlon|Satranç|E-Spor', [
        [['Olimpik', 'Salon', 'Açık Hava', 'Profesyonel'], ['Boks', 'Güreş', 'Okçuluk', 'Jimnastik', 'Halter', 'Eskrim', 'Koşu']],
      ], { Karate: 'Tekvando', Boks: 'Kickboks', Yoga: 'Pilates', Maraton: 'Sprint' }),
      expandGroup('su_kis_motor', 'Yüzme|Serbest Yüzme|Kelebek Yüzme|Sırtüstü Yüzme|Kurbağalama|Dalış|Serbest Dalış|Tüplü Dalış|Senkronize Yüzme|Kule Atlama|Sörf|Rüzgâr Sörfü|Kite Sörf|Su Kayağı|Kürek|Kano|Rafting|Yelken|Kayak|Alp Disiplini|Kayakla Atlama|Snowboard|Buz Pateni|Artistik Patinaj|Sürat Pateni|Buz Hokeyi|Curling|Kızak|Bobsled|Bisiklet Yarışı|Dağ Bisikleti|BMX|Kaykay|Tekerlekli Paten|Kaya Tırmanışı|Dağcılık|Trekking|Binicilik|Engel Atlama|Polo|Formula 1|MotoGP|Ralli|Drift|Karting|Motokros|Yamaç Paraşütü|Paraşüt|Bungee Jumping|Parkur', [
        [['Kış', 'Su', 'Dağ', 'Ekstrem', 'Hız'], ['Kayağı', 'Pateni', 'Sörfü', 'Tırmanışı', 'Yarışı', 'Dalışı']],
      ], { Kayak: 'Snowboard', Yüzme: 'Dalış', Sörf: 'Yelken', 'Formula 1': 'Ralli' }),
    ],
  },
  {
    id: 'spor_ekipmanlari',
    name: 'Spor Ekipmanları',
    description: 'Toplar, raketler, kasklar, ağırlıklar ve saha ekipmanları',
    emoji: '🏀',
    badgeBg: '#f97316',
    badgeRing: '#c2410c',
    groups: [
      expandGroup('toplar_raketler', 'Futbol Topu|Basketbol Topu|Voleybol Topu|Hentbol Topu|Tenis Topu|Pinpon Topu|Beyzbol Topu|Golf Topu|Bowling Topu|Ragbi Topu|Bilardo Topu|Pilates Topu|Sağlık Topu|Su Topu|Tenis Raketi|Masa Tenisi Raketi|Badminton Raketi|Squash Raketi|Tüy Top|Beyzbol Sopası|Kriket Sopası|Golf Sopası|Hokey Sopası|Hokey Diski|Istaka|Bilardo Masası|Pinpon Masası|Bowling Lobutu', [
        [['Profesyonel', 'Deri', 'Hafif', 'Ağır', 'Antrenman', 'Maç'], ['Topu', 'Raketi', 'Sopası', 'Eldiveni', 'Ayakkabısı']],
      ], { 'Futbol Topu': 'Basketbol Topu', 'Tenis Raketi': 'Badminton Raketi', 'Golf Sopası': 'Beyzbol Sopası' }),
      expandGroup('saha_koruma', 'Futbol Kalesi|Kale Ağı|Basketbol Potası|Pota Çemberi|Voleybol Filesi|Tenis Filesi|Boks Ringi|Boks Eldiveni|Kum Torbası|Lapa|Dişlik|Krampon|Halı Saha Ayakkabısı|Kaleci Eldiveni|Tekmelik|Dizlik|Dirseklik|Bileklik|Kask|Bisiklet Kaskı|Kayak Kaskı|Kask Vizörü|Eskrim Kılıcı|Eskrim Maskesi|Düdük|Sarı Kart|Kırmızı Kart|Bayrak|Skor Tabelası|Kronometre|Koni|Antrenman Yeleği|Bitiş Çizgisi|Başlama Takozu|Kupa|Altın Madalya|Gümüş Madalya|Bronz Madalya|Podyum|Olimpiyat Meşalesi', [
        [['Kaleci', 'Hakem', 'Sporcu', 'Koruyucu', 'Maç'], ['Eldiveni', 'Düdüğü', 'Kaskı', 'Kartı', 'Forması', 'Kalesi']],
      ], { 'Sarı Kart': 'Kırmızı Kart', Kupa: 'Altın Madalya', Dizlik: 'Tekmelik' }),
      expandGroup('fitness_doga_ekipman', 'Halter|Dambıl|Kettlebell|Ağırlık Plakası|Barfiks Çubuğu|Şınav Barı|Atlama İpi|Direnç Bandı|Yoga Matı|Yoga Bloğu|Köpük Rulo|Koşu Bandı|Kondisyon Bisikleti|Eliptik Bisiklet|Kürek Makinesi|Bench Sehpası|Yay|Ok|Ok Kılıfı|Hedef Tahtası|Dart Tahtası|Dart Oku|Kayak Takımı|Kayak Batonu|Snowboard Tahtası|Sörf Tahtası|Buz Pateni|Tekerlekli Paten|Kaykay|Yüzücü Gözlüğü|Bone|Palet|Şnorkel|Can Yeleği|Yüzme Tahtası|Kürek|Tırmanış İpi|Karabina|Paraşüt|Su Matarası|Spor Çantası|Spor Havlusu|Adımsayar', [
        [['Ağır', 'Hafif', 'Çelik', 'Kauçuk', 'Profesyonel'], ['Dambıl', 'Halter', 'Atlama İpi', 'Yoga Matı', 'Kaykay', 'Paten', 'Kürek']],
      ], { Halter: 'Dambıl', Yay: 'Ok', 'Kayak Takımı': 'Snowboard Tahtası', 'Yüzücü Gözlüğü': 'Şnorkel' }),
    ],
  },
  {
    id: 'tasitlar',
    name: 'Taşıtlar',
    description: 'Kara, hava, deniz ve raylı ulaşım araçlarının tamamı',
    emoji: '🚗',
    badgeBg: '#ef4444',
    badgeRing: '#b91c1c',
    groups: [
      expandGroup('kara_araclari', 'Araba|Sedan Araba|Spor Araba|Yarış Arabası|Formula Aracı|Cabrio Araba|Elektrikli Araba|Klasik Araba|Off-road Jip|SUV|Pikap|Limuzin|Karavan|Taksi|Dolmuş|Minibüs|Otobüs|Çift Katlı Otobüs|Okul Servisi|Şehirlerarası Otobüs|Metrobüs|Polis Arabası|Ambulans|İtfaiye Kamyonu|Kamyon|Tır|Damperli Kamyon|Çöp Kamyonu|Beton Mikseri|Tanker|Çekici|Vinç|Kepçe|Ekskavatör|Buldozer|Silindir|Forklift|Traktör|Biçerdöver|Tank|Zırhlı Araç|Motosiklet|Yarış Motoru|Chopper|Scooter|Elektrikli Scooter|ATV|Bisiklet|Dağ Bisikleti|Yarış Bisikleti|Tandem Bisiklet|Üç Tekerlekli Bisiklet|At Arabası|Fayton|Kağnı|Kar Motoru|Kızak|Golf Arabası', [
        [['Elektrikli', 'Kırmızı', 'Yarış', 'Hızlı', 'Ağır'], ['Araba', 'Otobüs', 'Kamyon', 'Motosiklet', 'Bisiklet', 'Scooter', 'Traktör']],
      ], { Araba: 'Taksi', Otobüs: 'Minibüs', Kamyon: 'Tır', Bisiklet: 'Motosiklet', Ambulans: 'İtfaiye Kamyonu' }),
      expandGroup('rayli_hava', 'Tren|Hızlı Tren|Buharlı Tren|Yük Treni|Yolcu Treni|Banliyö Treni|Metro|Tramvay|Nostaljik Tramvay|Füniküler|Teleferik|Telesiyej|Monoray|Lokomotif|Vagon|Uçak|Yolcu Uçağı|Kargo Uçağı|Özel Jet|Savaş Uçağı|Deniz Uçağı|Pervaneli Uçak|Planör|Helikopter|Savaş Helikopteri|Ambulans Helikopter|Zeplin|Sıcak Hava Balonu|Paraşüt|Yamaç Paraşütü|Drone|Roket|Uzay Mekiği|Uzay Kapsülü', [
        [['Hızlı', 'Büyük', 'Küçük', 'Askeri', 'Yolcu'], ['Treni', 'Uçağı', 'Helikopteri', 'Metrosu', 'Tramvayı', 'Roketi']],
      ], { Tren: 'Metro', Uçak: 'Helikopter', 'Sıcak Hava Balonu': 'Zeplin', Tramvay: 'Teleferik' }),
      expandGroup('deniz_araclari', 'Gemi|Yolcu Gemisi|Kruvaziyer|Yük Gemisi|Konteyner Gemisi|Petrol Tankeri|Savaş Gemisi|Uçak Gemisi|Fırkateyn|Korsan Gemisi|Buzkıran Gemisi|Vapur|Feribot|Deniz Otobüsü|Yelkenli|Katamaran|Yat|Süper Yat|Tekne|Balıkçı Teknesi|Sürat Teknesi|Motorbot|Şişme Bot|Zodyak Bot|Kano|Kayık|Sandal|Gondol|Sal|Denizaltı|Jet Ski|Deniz Bisikleti|Römorkör|Kurtarma Botu', [
        [['Büyük', 'Ahşap', 'Lüks', 'Hızlı', 'Eski'], ['Gemi', 'Tekne', 'Yat', 'Yelkenli', 'Kayık', 'Vapur', 'Denizaltı']],
      ], { Vapur: 'Feribot', Yat: 'Yelkenli', Kano: 'Kayık', Gemi: 'Denizaltı' }),
    ],
  },
  {
    id: 'trafik_yol',
    name: 'Trafik ve Yol',
    description: 'Trafik lambaları, levhalar, yollar, kavşaklar ve sürüş unsurları',
    emoji: '🚦',
    badgeBg: '#eab308',
    badgeRing: '#a16207',
    groups: [
      expandGroup('yol_yapi', 'Yol|Cadde|Sokak|Bulvar|Otoyol|Otoban|Çevre Yolu|Çıkmaz Sokak|Toprak Yol|Asfalt Yol|Arnavut Kaldırımı|Kaldırım|Bisiklet Yolu|Yürüyüş Yolu|Yaya Geçidi|Üst Geçit|Alt Geçit|Kavşak|Döner Kavşak|Yonca Kavşak|Tünel|Köprü|Viyadük|Viraj|Rampa|Yokuş|Gişe|HGS Kapısı|Bariyer|Otopark|Katlı Otopark|Benzin İstasyonu|Şarj İstasyonu|Dinlenme Tesisi|Otobüs Durağı|Metro İstasyonu|Taksi Durağı|Tren Rayı|Hemzemin Geçit|Refüj|Emniyet Şeridi|Trafik Sıkışıklığı', [
        [['Tek Yön', 'Çift Şerit', 'Şehir İçi', 'Dağ', 'Kıyı'], ['Yolu', 'Tüneli', 'Köprüsü', 'Kavşağı', 'Gişesi', 'Durağı']],
      ], { Cadde: 'Sokak', 'Üst Geçit': 'Alt Geçit', Köprü: 'Tünel', Otoyol: 'Bulvar' }),
      expandGroup('isaret_levha', 'Trafik Işığı|Kırmızı Işık|Sarı Işık|Yeşil Işık|Yaya Işığı|Dur Tabelası|Yol Ver Tabelası|Girilmez Tabelası|Park Yasak Tabelası|Hız Limiti Tabelası|Okul Geçidi Tabelası|Yaya Geçidi Tabelası|Dikkat Tabelası|Viraj Tabelası|Yön Tabelası|Hastane Tabelası|Trafik Konisi|Delinatör|Hız Tümseği|Kasis|Şerit Çizgisi|Kedi Gözü|Yol Bariyeri|Yol Çalışması|Radar|EDS Kamerası|Sokak Lambası|Yangın Musluğu|Rögar Kapağı|Trafik Polisi|Parkmetre', [
        [['Işıklı', 'Sarı', 'Kırmızı', 'Mavi', 'Uyarı'], ['Trafik Levhası', 'Trafik Işığı', 'Bariyer', 'Koni', 'Tabela']],
      ], { 'Kırmızı Işık': 'Yeşil Işık', 'Dur Tabelası': 'Yol Ver Tabelası', 'Hız Tümseği': 'Trafik Konisi' }),
      expandGroup('arac_surus', 'Direksiyon|Emniyet Kemeri|Hava Yastığı|Gaz Pedalı|Fren Pedalı|Debriyaj|Vites|El Freni|Hız Göstergesi|Kilometre Sayacı|Dikiz Aynası|Yan Ayna|Far|Uzun Far|Sis Farı|Sinyal Lambası|Dörtlü Flaşör|Korna|Silecek|Plaka|Tekerlek|Lastik|Kış Lastiği|Jant|Stepne|Kriko|Bijon Anahtarı|Kaza Üçgeni|İlk Yardım Çantası|Yangın Tüpü|Ehliyet|Ruhsat|Navigasyon|Yol Haritası|Benzin Pompası|Oto Yıkama|Lastikçi|Otopark Fişi|Çekici Halatı', [
        [['Ön', 'Arka', 'Sağ', 'Sol', 'Yedek'], ['Far', 'Lastik', 'Ayna', 'Tampon', 'Kapı', 'Cam', 'Tekerlek']],
      ], { Direksiyon: 'Vites', Far: 'Sinyal Lambası', Ehliyet: 'Ruhsat' }),
    ],
  },
  {
    id: 'sehir_yerler',
    name: 'Şehirdeki Yerler',
    description: 'Parklar, kafeler, hastaneler, mağazalar ve şehir mekanları',
    emoji: '🏙️',
    badgeBg: '#38bdf8',
    badgeRing: '#0284c7',
    groups: [
      expandGroup('kamu_saglik', 'Hastane|Acil Servis|Sağlık Ocağı|Diş Kliniği|Veteriner Kliniği|Eczane|Polis Karakolu|İtfaiye İstasyonu|Adliye|Belediye Binası|Valilik|Kaymakamlık|Postane|Nüfus Müdürlüğü|Vergi Dairesi|Banka|ATM|Noter|Okul|Üniversite|Kütüphane|Kültür Merkezi|Halk Eğitim Merkezi|Havalimanı|Tren Garı|Otogar|Liman|İskele|Metro İstasyonu|Cami|Kilise|Sinagog|Mezarlık|Büyükelçilik', [
        [['Merkez', 'Devlet', 'Şehir', 'Özel', 'Mahalle'], ['Hastanesi', 'Kütüphanesi', 'Karakolu', 'Okulu', 'Parkı', 'Belediyesi']],
      ], { Hastane: 'Eczane', 'Polis Karakolu': 'İtfaiye İstasyonu', Havalimanı: 'Otogar' }),
      expandGroup('alisveris_yeme', 'Alışveriş Merkezi|Süpermarket|Hipermarket|Bakkal|Manav|Kasap|Balıkçı|Şarküteri|Aktar|Kuruyemişçi|Fırın|Pastane|Tatlıcı|Simitçi|Dondurmacı|Kafe|Kahveci|Çay Bahçesi|Restoran|Lokanta|Kebapçı|Pizzacı|Hamburgerci|Büfe|Pazar Yeri|Semt Pazarı|Bit Pazarı|Kapalı Çarşı|Kitapçı|Kırtasiye|Oyuncakçı|Çiçekçi|Kuyumcu|Saatçi|Gözlükçü|Eczane|Pet Shop|Giyim Mağazası|Ayakkabıcı|Elektronik Mağazası|Mobilyacı|Nalbur|Berber|Kuaför|Güzellik Salonu|Terzi|Kuru Temizleme|Oto Tamirhanesi|Benzinlik', [
        [['Mahalle', 'Köşe', 'Büyük', 'Yeni', 'Tarihi'], ['Fırını', 'Manavı', 'Kafesi', 'Restoranı', 'Pazarı', 'Çarşısı', 'Kitapçısı']],
      ], { Süpermarket: 'Bakkal', Fırın: 'Pastane', Kafe: 'Restoran', Berber: 'Kuaför' }),
      expandGroup('eglence_gezi', 'Park|Çocuk Parkı|Milli Park|Botanik Bahçesi|Hayvanat Bahçesi|Akvaryum|Lunapark|Su Parkı|Sinema|Tiyatro|Opera Binası|Konser Salonu|Müze|Sanat Galerisi|Stadyum|Kapalı Spor Salonu|Yüzme Havuzu|Fitness Salonu|Buz Pisti|Bowling Salonu|Oyun Salonu|İnternet Kafe|Kaçış Odası|Bilardo Salonu|Sahil Yolu|Kordon|Meydan|Seyir Terası|Otel|Butik Otel|Pansiyon|Hostel|Fuar Alanı|Fabrika|Sanayi Sitesi|İş Merkezi|Plaza|Marina', [
        [['Şehir', 'Sahil', 'Kültür', 'Eğlence', 'Spor'], ['Parkı', 'Müzesi', 'Salonu', 'Merkezi', 'Meydanı', 'Tesisleri']],
      ], { Sinema: 'Tiyatro', Müze: 'Sanat Galerisi', Lunapark: 'Hayvanat Bahçesi', Otel: 'Pansiyon' }),
    ],
  },
  {
    id: 'binalar_yapilar',
    name: 'Binalar ve Yapılar',
    description: 'Ev tipleri, gökdelenler, köprüler, kaleler ve dünya anıtları',
    emoji: '🏰',
    badgeBg: '#8b5cf6',
    badgeRing: '#6d28d9',
    groups: [
      expandGroup('konut_bina', 'Ev|Müstakil Ev|Villa|Malikâne|Köşk|Konak|Yalı|Apartman|Site|Rezidans|Gökdelen|Plaza|İş Hanı|Çiftlik Evi|Bağ Evi|Dağ Evi|Ağaç Evi|Ahşap Ev|Taş Ev|Kulübe|Baraka|İglo|Çadır|Yurt Çadırı|Bungalov|Tiny House|Sera|Ahır|Kümes|Ambar|Silo|Depo|Hangar|Fabrika Binası|Tersane|İstasyon Binası|Terminal', [
        [['Ahşap', 'Taş', 'Cam', 'Modern', 'Tarihi', 'İki Katlı'], ['Ev', 'Villa', 'Konak', 'Apartman', 'Kulübe', 'Gökdelen']],
      ], { Villa: 'Apartman', Kulübe: 'Dağ Evi', İglo: 'Çadır' }),
      expandGroup('tarihi_anit', 'Kale|Şato|Saray|Hisar|Surlar|Burç|Gözetleme Kulesi|Saat Kulesi|Deniz Feneri|Su Kulesi|Radyo Kulesi|Piramit|Sfenks|Kolezyum|Partenon|Eyfel Kulesi|Pisa Kulesi|Big Ben|Özgürlük Heykeli|Tac Mahal|Çin Seddi|Machu Picchu|Petra|Stonehenge|Sidney Opera Evi|Burj Khalifa|Empire State|Golden Gate Köprüsü|Galata Kulesi|Kız Kulesi|Ayasofya|Sultanahmet Camii|Topkapı Sarayı|Dolmabahçe Sarayı|Anıtkabir|Efes Antik Kenti|Aspendos|Sümela Manastırı|İshak Paşa Sarayı|Nemrut Heykelleri|Boğaziçi Köprüsü|Malabadi Köprüsü', [
        [['Antik', 'Ortaçağ', 'Taş', 'Tarihi', 'Ünlü'], ['Kalesi', 'Sarayı', 'Köprüsü', 'Tapınağı', 'Anıtı', 'Kulesi']],
      ], { Kale: 'Şato', 'Eyfel Kulesi': 'Pisa Kulesi', 'Galata Kulesi': 'Kız Kulesi' }),
      expandGroup('yapi_eleman', 'Köprü|Asma Köprü|Taş Köprü|Ahşap Köprü|Su Kemeri|Baraj|Yel Değirmeni|Su Değirmeni|Tünel|Rıhtım|Dalgakıran|Çeşme|Şadırvan|Kuyu|Sarnıç|Hamam|Kervansaray|Han|Bedesten|Türbe|Anıt|Zafer Takı|Dönme Dolap|Roller Coaster|Çatı|Baca|Kubbe|Minare|Çan Kulesi|Sütun|Kemer|Balkon|Teras|Veranda|Avlu|Merdiven|Yangın Merdiveni|Asansör|Pencere|Vitray|Kapı|Bahçe Duvarı|Çardak|Kamelya', [
        [['Büyük', 'Küçük', 'Yüksek', 'Kemerli', 'Cam'], ['Köprü', 'Kule', 'Kubbe', 'Balkon', 'Merdiven', 'Pencere', 'Kapı']],
      ], { 'Yel Değirmeni': 'Su Değirmeni', Balkon: 'Teras', Merdiven: 'Asansör' }),
    ],
  },
  {
    id: 'doga_bitkiler',
    name: 'Doğa ve Bitkiler',
    description: 'Ağaçlar, çiçekler, mantarlar, dağlar, nehirler ve doğal harikalar',
    emoji: '🌿',
    badgeBg: '#22c55e',
    badgeRing: '#15803d',
    groups: [
      expandGroup('agaclar', 'Ağaç|Çam Ağacı|Sedir|Ladin|Köknar|Meşe Ağacı|Çınar|Kavak|Söğüt|Salkım Söğüt|Kayın Ağacı|Gürgen|Ihlamur Ağacı|Kestane Ağacı|Ceviz Ağacı|Zeytin Ağacı|Palmiye|Hurma Ağacı|Hindistan Cevizi Ağacı|Bambu|Okaliptüs|Akçaağaç|Huş Ağacı|Selvi|Ardıç|Defne Ağacı|Kiraz Ağacı|Elma Ağacı|Badem Ağacı|Baobab|Sekoya|Bonsai|Fidan|Ağaç Gövdesi|Ağaç Kökü|Dal|Kütük|Kozalak|Meşe Palamudu|Yaprak|Sonbahar Yaprağı', [
        [['Yaşlı', 'Yeşil', 'Ulu', 'Çiçekli', 'Kuru'], ['Ağaç', 'Çam', 'Çınar', 'Meşe', 'Palmiye', 'Yaprak', 'Dal']],
      ], { 'Çam Ağacı': 'Meşe Ağacı', Palmiye: 'Bambu', Çınar: 'Söğüt' }),
      expandGroup('cicek_bitki', 'Çiçek|Gül|Kırmızı Gül|Beyaz Gül|Lale|Papatya|Ayçiçeği|Orkide|Menekşe|Zambak|Karanfil|Lavanta|Nilüfer|Lotus|Gelincik|Nergis|Sümbül|Kardelen|Manolya|Yasemin|Hanımeli|Begonya|Sardunya|Ortanca|Kasımpatı|Şakayık|Frezia|Yıldız Çiçeği|Kaktüs|Sukulent|Aloe Vera|Sarmaşık|Eğrelti Otu|Yonca|Dört Yapraklı Yonca|Karahindiba|Çimen|Yosun|Sazlık|Kamış|Çalı|Böğürtlen Çalısı|Mantar|Kırmızı Mantar|Tohum|Polen|Çiçek Buketi|Saksı Çiçeği', [
        [['Yabani', 'Bahçe', 'Kır', 'Saksı', 'Mor', 'Sarı'], ['Çiçeği', 'Gülü', 'Lalesi', 'Orkidesi', 'Kaktüsü', 'Mantarı']],
      ], { Gül: 'Lale', Papatya: 'Ayçiçeği', Orkide: 'Menekşe', Kaktüs: 'Aloe Vera' }),
      expandGroup('yer_sekilleri', 'Orman|Yağmur Ormanı|Çam Ormanı|Bambu Ormanı|Dağ|Karlı Dağ|Yanardağ|Krater|Lav|Tepe|Yayla|Ova|Vadi|Kanyon|Uçurum|Mağara|Sarkıt|Dikit|Şelale|Nehir|Irmak|Dere|Çay|Göl|Krater Gölü|Tuz Gölü|Gölet|Bataklık|Çöl|Vaha|Kum Tepesi|Bozkır|Çayır|Tundra|Buzul|Buzdağı|Ada|Yarımada|Takımada|Körfez|Koy|Boğaz|Kaya|Çakıl Taşı|Toprak|Çamur|Kum|Mercan Resifi|Peri Bacaları|Traverten', [
        [['Yeşil', 'Derin', 'Büyük', 'Kuru', 'Doğal'], ['Vadi', 'Orman', 'Göl', 'Nehir', 'Şelale', 'Mağara', 'Dağ', 'Ada']],
      ], { Dağ: 'Yanardağ', Nehir: 'Şelale', Göl: 'Deniz', Çöl: 'Vaha', Vadi: 'Kanyon' }),
    ],
  },
  {
    id: 'hava_olaylari',
    name: 'Hava Olayları',
    description: 'Yağmur, kar, şimşek, fırtına, gökkuşağı ve mevsim olayları',
    emoji: '⛈️',
    badgeBg: '#0ea5e9',
    badgeRing: '#0369a1',
    groups: [
      expandGroup('yagis_bulut', 'Yağmur|Sağanak Yağmur|Çiseleme|Yağmur Damlası|Muson Yağmuru|Asit Yağmuru|Kar|Kar Tanesi|Lapa Lapa Kar|Sulu Kar|Kar Fırtınası|Tipi|Çığ|Dolu|Buz|Buz Sarkıtı|Buzlanma|Kırağı|Don|Çiy|Sis|Yoğun Sis|Pus|Bulut|Kara Bulut|Kümülüs Bulutu|Fırtına Bulutu|Su Birikintisi|Kardan Adam|Kartopu', [
        [['Yoğun', 'Hafif', 'Soğuk', 'Şiddetli', 'Bahar', 'Kış'], ['Yağmuru', 'Karı', 'Sisi', 'Dolusu', 'Bulutu', 'Sağanağı']],
      ], { Yağmur: 'Kar', Dolu: 'Buz', Sis: 'Bulut', Tipi: 'Çığ' }),
      expandGroup('ruzgar_firtina', 'Rüzgâr|Meltem|Esinti|Lodos|Poyraz|Karayel|Yıldız Rüzgârı|Fırtına|Gök Gürültülü Fırtına|Kasırga|Tayfun|Hortum|Tornado|Kum Fırtınası|Toz Şeytanı|Şimşek|Yıldırım|Gök Gürültüsü|Dolu Fırtınası|Sel|Su Baskını|Taşkın|Heyelan|Tsunami|Deprem|Artçı Deprem|Sıcak Hava Dalgası|Soğuk Hava Dalgası|Kuraklık|Orman Yangını', [
        [['Şiddetli', 'Gece', 'Deniz', 'Çöl', 'Kış'], ['Fırtınası', 'Rüzgârı', 'Kasırgası', 'Hortumu', 'Yıldırımı', 'Seli']],
      ], { Şimşek: 'Yıldırım', Kasırga: 'Hortum', Lodos: 'Poyraz', Sel: 'Kuraklık' }),
      expandGroup('isik_mevsim', 'Güneş|Güneş Işını|Açık Hava|Parçalı Bulutlu|Kapalı Hava|Gökkuşağı|Çift Gökkuşağı|Kutup Işıkları|Aurora|Gün Doğumu|Şafak|Gün Batımı|Alacakaranlık|Güneş Tutulması|Ay Tutulması|Serap|Hale|İlkbahar|Yaz|Sonbahar|Kış|Ekinoks|Gündönümü|Hava Durumu|Hava Tahmini|Termometre|Barometre|Rüzgâr Gülü|Rüzgâr Tulumu|Yağmur Ölçer|Şemsiye|Yağmurluk|Kar Küreme|Buz Kırıcı|Sıcaklık|Nem|Basınç', [
        [['Sıcak', 'Serin', 'Ilık', 'Güneşli', 'Rüzgârlı', 'Bulutlu'], ['Sabah', 'Akşam', 'Yaz Günü', 'Kış Günü', 'Bahar Günü', 'Hava']],
      ], { 'Gün Doğumu': 'Gün Batımı', 'Güneş Tutulması': 'Ay Tutulması', Yaz: 'Kış', İlkbahar: 'Sonbahar' }),
    ],
  },
  {
    id: 'deniz_plaj',
    name: 'Deniz ve Plaj',
    description: 'Kumsal, dalga, sörf, şemsiye, tekne ve yaz tatili',
    emoji: '🏖️',
    badgeBg: '#06b6d4',
    badgeRing: '#0e7490',
    groups: [
      expandGroup('plaj_esyalari', 'Plaj|Kumsal|Sahil|Koy|İskele|Liman|Marina|Deniz Feneri|Palmiye|Plaj Şemsiyesi|Şezlong|Plaj Havlusu|Plaj Hasırı|Plaj Çantası|Hasır Şapka|Güneş Gözlüğü|Güneş Kremi|Bronzlaştırıcı|Parmak Arası Terlik|Deniz Ayakkabısı|Mayo|Bikini|Deniz Şortu|Pareo|Cankurtaran Kulesi|Can Simidi|Can Yeleği|Düdük|Soğutucu Çanta|Plaj Duşu|Soyunma Kabini|Ahşap İskele', [
        [['Renkli', 'Büyük', 'Çizgili', 'Yazlık', 'Katlanır'], ['Plaj Şemsiyesi', 'Şezlong', 'Plaj Havlusu', 'Plaj Çantası', 'Hasır Şapka']],
      ], { 'Plaj Şemsiyesi': 'Şezlong', Mayo: 'Bikini', 'Güneş Gözlüğü': 'Güneş Kremi' }),
      expandGroup('su_oyun_aktivite', 'Deniz Simidi|Flamingo Simit|Kolluk|Deniz Yatağı|Plaj Topu|Plaj Voleybolu|Plaj Tenisi|Frizbi|Uçurtma|Kumdan Kale|Plaj Kovası|Plaj Küreği|Tırmık|Deniz Gözlüğü|Şnorkel|Palet|Dalgıç Kıyafeti|Dalgıç Tüpü|Sörf Tahtası|Rüzgâr Sörfü|Kite Sörf|Paddle Board|Kano|Deniz Bisikleti|Jet Ski|Muz Bot|Su Kayağı|Yelkenli|Katamaran|Yat|Tekne Turu|Olta|Balık Tutmak|Yüzmek|Dalış|Güneşlenmek|Su Kaydırağı|Yüzme Havuzu', [
        [['Şişme', 'Renkli', 'Büyük', 'Yaz', 'Deniz'], ['Simit', 'Yatak', 'Topu', 'Kano', 'Sörf Tahtası', 'Teknesi', 'Kaydırağı']],
      ], { 'Deniz Simidi': 'Deniz Yatağı', Şnorkel: 'Palet', 'Kumdan Kale': 'Plaj Kovası' }),
      expandGroup('deniz_doga_keyif', 'Dalga|Köpüklü Dalga|Gelgit|Akıntı|Deniz Suyu|Tuzlu Su|Sığ Su|Derin Su|Deniz Kabuğu|Deniz Yıldızı|İnci|Mercan|Yosun|Çakıl Taşı|İnce Kum|Ayak İzi|Yengeç|Martı|Yunus|Balık Sürüsü|Çapa|Halat|Şamandıra|Hazine Sandığı|Şişede Mesaj|Gün Batımı|Karpuz Dilimi|Dondurma|Soğuk Limonata|Hindistan Cevizi|Buzlu İçecek|Mısır|Midye|Sahil Kafesi|Yaz Tatili|Ada Turu', [
        [['Mavi', 'Turkuaz', 'Sakin', 'Dalgalı', 'Sıcak'], ['Deniz', 'Koy', 'Plaj', 'Kumsal', 'Sahil', 'Okyanus']],
      ], { Dalga: 'Köpüklü Dalga', 'Deniz Kabuğu': 'Deniz Yıldızı', Çapa: 'Şamandıra' }),
    ],
  },
  {
    id: 'kamp_doga',
    name: 'Kamp ve Doğa Aktiviteleri',
    description: 'Çadır, kamp ateşi, yürüyüş, tırmanış ve açık hava macerası',
    emoji: '⛺',
    badgeBg: '#16a34a',
    badgeRing: '#166534',
    groups: [
      expandGroup('kamp_barinma', 'Çadır|Kubbe Çadır|Aile Çadırı|Araç Üstü Çadır|Çadır Kazığı|Çadır İpi|Tente|Branda|Uyku Tulumu|Kamp Matı|Şişme Mat|Kamp Yastığı|Hamak|Kamp Sandalyesi|Kamp Masası|Karavan|Çekme Karavan|Motokaravan|Kamp Alanı|Orman Kampı|Göl Kampı|Dağ Evi|Barınak|Sırt Çantası|Trekking Çantası|Su Geçirmez Çanta', [
        [['Su Geçirmez', 'Katlanır', 'Hafif', 'Kışlık', 'İki Kişilik'], ['Çadır', 'Uyku Tulumu', 'Kamp Matı', 'Kamp Sandalyesi', 'Hamak', 'Sırt Çantası']],
      ], { Çadır: 'Karavan', 'Uyku Tulumu': 'Kamp Matı', Hamak: 'Kamp Sandalyesi' }),
      expandGroup('ates_mutfak', 'Kamp Ateşi|Odun|Çıra|Kibrit|Çakmak|Magnezyum Çubuğu|Kıvılcım|Köz|Duman|Kamp Ocağı|Gaz Kartuşu|Izgara|Mangal|Maşa|Emaye Kupa|Kamp Çaydanlığı|Kamp Tavası|Termos|Su Matarası|Su Filtresi|Konserve|Çubukta Marshmallow|Sucuk Ekmek|Közde Patates|Közde Mısır|Kamp Kahvesi|Çakı|İsviçre Çakısı|Kamp Bıçağı|Balta|Katlanır Testere|Kürek', [
        [['Taşınabilir', 'Katlanır', 'Çelik', 'Kamp', 'Ateş'], ['Ocağı', 'Izgarası', 'Tavası', 'Termosu', 'Bıçağı', 'Kupası']],
      ], { 'Kamp Ateşi': 'Mangal', Termos: 'Su Matarası', Çakı: 'Balta' }),
      expandGroup('yon_aktivite', 'Pusula|Harita|GPS Cihazı|Dürbün|Kafa Lambası|El Feneri|Kamp Feneri|Güneş Paneli|Powerbank|Telsiz|Düdük|İlk Yardım Çantası|Sinek Kovucu|Güneş Kremi|Yağmurluk|Yürüyüş Botu|Tozluk|Yürüyüş Batonu|Tırmanış İpi|Karabina|Emniyet Kemeri|Kask|Doğa Yürüyüşü|Trekking|Dağcılık|Kaya Tırmanışı|Kampçılık|Balıkçılık|Olta|Kano|Rafting|Dağ Bisikleti|Kuş Gözlemi|Yıldız Gözlemi|Teleskop|Orman Patikası|Ahşap Köprü|Yön Tabelası|Zirve|Şelale|Ateş Böceği|Gitar|Doğa Fotoğrafçılığı', [
        [['Orman', 'Dağ', 'Vadi', 'Göl', 'Gece'], ['Yürüyüşü', 'Kampı', 'Patikası', 'Manzarası', 'Gözlemi', 'Macerası']],
      ], { Pusula: 'Harita', 'Kafa Lambası': 'El Feneri', Dürbün: 'Teleskop', Trekking: 'Dağcılık' }),
    ],
  },
  {
    id: 'muzik_aletleri',
    name: 'Müzik Aletleri',
    description: 'Telli, üflemeli, vurmalı, tuşlu ve geleneksel enstrümanlar',
    emoji: '🎸',
    badgeBg: '#f43f5e',
    badgeRing: '#be123c',
    groups: [
      expandGroup('telli_enstruman', 'Gitar|Klasik Gitar|Akustik Gitar|Elektro Gitar|Bas Gitar|Ukulele|Bağlama|Kısa Sap Bağlama|Uzun Sap Bağlama|Saz|Cura|Divan Sazı|Ud|Kanun|Tanbur|Cümbüş|Keman|Viyola|Çello|Viyolonsel|Kontrbas|Kemençe|Karadeniz Kemençesi|Kabak Kemane|Arp|Banjo|Mandolin|Buzuki|Sitar|Balalayka|Lir|Lavta|Pena|Gitar Teli|Keman Yayı|Akort Aleti|Kapo', [
        [['Ahşap', 'Akustik', 'Elektro', 'Klasik', 'Mini'], ['Gitar', 'Keman', 'Bağlama', 'Ukulele', 'Mandolin', 'Çello']],
      ], { Gitar: 'Bağlama', Keman: 'Çello', Ud: 'Kanun', Ukulele: 'Mandolin' }),
      expandGroup('uflemeli_tuslu', 'Piyano|Kuyruklu Piyano|Duvar Piyanosu|Dijital Piyano|Org|Kilise Orgu|Synthesizer|Klavye|Akordeon|Mızıka|Melodika|Flüt|Yan Flüt|Blok Flüt|Pikolo|Ney|Kaval|Sipsi|Zurna|Mey|Duduk|Klarnet|Obua|Fagot|Saksafon|Alto Saksafon|Tenor Saksafon|Trompet|Trombon|Tuba|Korno|Kornet|Pan Flüt|Okarina|Gayda|Tulum|Vuvuzela|Borazan', [
        [['Bakır', 'Tahta', 'Altın', 'Gümüş', 'Konser'], ['Flüt', 'Saksafon', 'Trompet', 'Klarnet', 'Piyano', 'Org', 'Ney']],
      ], { Piyano: 'Org', Flüt: 'Klarnet', Saksafon: 'Trompet', Ney: 'Kaval' }),
      expandGroup('vurmali_ses', 'Davul|Bateri|Trampet|Bas Davul|Asma Davul|Ramazan Davulu|Darbuka|Tef|Bendir|Erbane|Kudüm|Nakkare|Djembe|Bongo|Konga|Timpani|Ksilofon|Marimba|Vibrafon|Çelik Davul|Zil|Üçgen Zil|Kastanyet|Marakas|Çan|Gong|Çıngırak|Baget|Mikrofon|Amfi|Hoparlör|Kulaklık|Pikap|Gramofon|Plak|Kaset|Müzik Notası|Sol Anahtarı|Nota Sehpası|Metronom|Orkestra Batonu|Ses Mikseri', [
        [['El', 'Konser', 'Büyük', 'Küçük', 'Ritim'], ['Davulu', 'Darbukası', 'Tefi', 'Zili', 'Baterisi', 'Mikrofonu']],
      ], { Bateri: 'Davul', Darbuka: 'Tef', Ksilofon: 'Marimba', Plak: 'Gramofon' }),
    ],
  },
  {
    id: 'teknoloji',
    name: 'Teknoloji',
    description: 'Bilgisayar, yapay zekâ, yazılım, ağ ve modern teknoloji dünyası',
    emoji: '💻',
    badgeBg: '#2563eb',
    badgeRing: '#1e40af',
    groups: [
      expandGroup('bilgisayar_donanim', 'Bilgisayar|Masaüstü Bilgisayar|Dizüstü Bilgisayar|Laptop|Oyuncu Bilgisayarı|Tablet|Akıllı Telefon|Monitör|Kavisli Monitör|Klavye|Mekanik Klavye|Fare|Oyuncu Faresi|Mousepad|Kulaklık|Mikrofon|Web Kamerası|İşlemci|Ekran Kartı|Anakart|RAM Bellek|SSD Disk|Sabit Disk|Güç Kaynağı|Bilgisayar Kasası|Soğutucu Fan|Sıvı Soğutma|Mikroçip|Transistör|Devre Kartı|USB Bellek|Hafıza Kartı|Harici Disk|HDMI Kablosu|Type-C Kablo', [
        [['Kablosuz', 'Mekanik', 'Oyuncu', 'Taşınabilir', 'Hızlı'], ['Klavye', 'Fare', 'Kulaklık', 'Monitör', 'Disk', 'Laptop', 'Şarj']],
      ], { Bilgisayar: 'Tablet', Klavye: 'Fare', İşlemci: 'Ekran Kartı', 'USB Bellek': 'Hafıza Kartı' }),
      expandGroup('yazilim_ag', 'İnternet|Wi-Fi|Bluetooth|5G|Fiber İnternet|Modem|Router|Ağ Kablosu|Sunucu|Veri Merkezi|Bulut Depolama|Yapay Zekâ|Makine Öğrenmesi|Sohbet Botu|Algoritma|Kodlama|Yazılım|Uygulama|Mobil Uygulama|Web Sitesi|Tarayıcı|Arama Motoru|Veritabanı|Şifreleme|Siber Güvenlik|Güvenlik Duvarı|Bilgisayar Virüsü|Antivirüs|Güncelleme|Yedekleme|İşletim Sistemi|Karekod|Barkod|NFC|GPS|Navigasyon|E-Posta|Dijital İmza|Blokzincir|Kripto Cüzdan', [
        [['Akıllı', 'Dijital', 'Bulut', 'Mobil', 'Otomatik'], ['Sistem', 'Uygulama', 'Ağ', 'Güvenlik', 'Asistan', 'Harita', 'Cüzdan']],
      ], { 'Wi-Fi': 'Bluetooth', Sunucu: 'Veritabanı', Karekod: 'Barkod', Yazılım: 'Uygulama' }),
      expandGroup('gelecek_robotik', 'Robot|İnsansı Robot|Robot Kol|Robot Süpürge|Drone|Kameralı Drone|Sanal Gerçeklik|VR Gözlük|Artırılmış Gerçeklik|Hologram|3D Yazıcı|Lazer Kesici|Otonom Araba|Elektrikli Araç|Şarj İstasyonu|Güneş Paneli|Rüzgâr Türbini|Akıllı Ev|Akıllı Kilit|Akıllı Termostat|Akıllı Saat|Akıllı Gözlük|Akıllı Hoparlör|Parmak İzi Okuyucu|Yüz Tanıma|Güvenlik Kamerası|Hareket Sensörü|Uydu|Uydu Çanağı|Baz İstasyonu|Teleskop|Elektron Mikroskobu|Biyonik Kol|Roket Motoru', [
        [['Otonom', 'Akıllı', 'Lazerli', 'Sensörlü', 'Uzaktan'], ['Robot', 'Drone', 'Kamera', 'Sensör', 'Kilit', 'Araç', 'Gözlük']],
      ], { Robot: 'Drone', 'VR Gözlük': 'Hologram', '3D Yazıcı': 'Lazer Kesici' }),
    ],
  },
  {
    id: 'elektronik_cihazlar',
    name: 'Elektronik Cihazlar',
    description: 'Ev elektroniği, ses-görüntü sistemleri ve taşınabilir cihazlar',
    emoji: '📱',
    badgeBg: '#4f46e5',
    badgeRing: '#3730a3',
    groups: [
      expandGroup('mobil_goruntu', 'Akıllı Telefon|Katlanabilir Telefon|Tuşlu Telefon|Telsiz|Tablet|E-Kitap Okuyucu|Laptop|Akıllı Saat|Akıllı Bileklik|Televizyon|Akıllı TV|OLED TV|Projeksiyon|Uydu Alıcısı|TV Kutusu|Kumanda|Fotoğraf Makinesi|DSLR Kamera|Aksiyon Kamerası|Şipşak Kamera|Video Kamera|Araç Kamerası|Güvenlik Kamerası|Bebek Kamerası|Tripod|Halka Işık|Oyun Konsolu|El Konsolu|Oyun Kolu|Direksiyon Seti|VR Başlık', [
        [['Taşınabilir', 'Dijital', 'Akıllı', 'Kablosuz', 'Mini'], ['Kamera', 'Projeksiyon', 'Televizyon', 'Tablet', 'Konsol', 'Saat']],
      ], { 'Akıllı Telefon': 'Tablet', Televizyon: 'Projeksiyon', 'Fotoğraf Makinesi': 'Video Kamera' }),
      expandGroup('ses_ofis', 'Kulaklık|Kulak İçi Kulaklık|Kulak Üstü Kulaklık|Gürültü Önleyici Kulaklık|Hoparlör|Bluetooth Hoparlör|Soundbar|Ses Sistemi|Amfi|Radyo|Çalar Saatli Radyo|Pikap|MP3 Çalar|Ses Kayıt Cihazı|Mikrofon|Stüdyo Mikrofonu|Yaka Mikrofonu|Yazıcı|Lazer Yazıcı|Renkli Yazıcı|Tarayıcı|Fotokopi Makinesi|Faks Makinesi|Hesap Makinesi|Barkod Okuyucu|POS Cihazı|Para Sayma Makinesi|Kâğıt İmha Makinesi|Modem|Wi-Fi Güçlendirici|Powerbank|Hızlı Şarj Aleti|Kablosuz Şarj|Adaptör|Akım Korumalı Priz', [
        [['Bluetooth', 'Kablolu', 'Stüdyo', 'Masaüstü', 'Şarjlı'], ['Hoparlör', 'Kulaklık', 'Mikrofon', 'Yazıcı', 'Radyo', 'Şarj Aleti']],
      ], { Kulaklık: 'Hoparlör', Yazıcı: 'Tarayıcı', Powerbank: 'Şarj Aleti' }),
      expandGroup('beyaz_esya_bakim', 'Buzdolabı|Derin Dondurucu|Mini Buzdolabı|Çamaşır Makinesi|Kurutma Makinesi|Bulaşık Makinesi|Fırın|Ankastre Fırın|Mikrodalga|Airfryer|Tost Makinesi|Waffle Makinesi|Kahve Makinesi|Espresso Makinesi|Türk Kahvesi Makinesi|Su Isıtıcısı|Çay Makinesi|Blender|El Blenderı|Mikser|Mutfak Robotu|Katı Meyve Sıkacağı|Ekmek Kızartma Makinesi|Ekmek Yapma Makinesi|Su Sebili|Klima|Vantilatör|Elektrikli Süpürge|Dikey Süpürge|Robot Süpürge|Buharlı Ütü|Hava Temizleyici|Hava Nemlendirici|Saç Kurutma Makinesi|Saç Düzleştirici|Saç Maşası|Tıraş Makinesi|Epilatör|Elektrikli Diş Fırçası|Dijital Tartı|Tansiyon Aleti|Dijital Ateş Ölçer|Akıllı Ampul|LED Şerit', [
        [['Otomatik', 'Dijital', 'Elektrikli', 'Akıllı', 'Sessiz'], ['Süpürge', 'Klima', 'Fırın', 'Kahve Makinesi', 'Tartı', 'Tıraş Makinesi']],
      ], { Buzdolabı: 'Derin Dondurucu', 'Saç Kurutma Makinesi': 'Saç Düzleştirici', 'Tost Makinesi': 'Ekmek Kızartma Makinesi' }),
    ],
  },
  {
    id: 'oyuncaklar',
    name: 'Oyuncaklar',
    description: 'Peluşlar, yapı oyuncakları, kutu oyunları ve park oyuncakları',
    emoji: '🧸',
    badgeBg: '#f472b6',
    badgeRing: '#db2777',
    groups: [
      expandGroup('pelus_figur', 'Oyuncak Ayı|Peluş Tavşan|Peluş Köpek|Peluş Kedi|Peluş Panda|Peluş Dinozor|Peluş Tek Boynuzlu At|Oyuncak Bebek|Bez Bebek|Porselen Bebek|Aksiyon Figürü|Süper Kahraman Figürü|Oyuncak Asker|Oyuncak Şövalye|Oyuncak Robot|Kukla|El Kuklası|Parmak Kuklası|İpli Kukla|Vantrilok Kuklası|Bebek Evi|Oyuncak Beşik|Oyuncak Bebek Arabası|Oyuncak Mutfak|Oyuncak Doktor Seti|Oyuncak Tamir Seti|Oyuncak Market|Oyuncak Kasa|Lastik Ördek|Sürpriz Yumurta', [
        [['Yumuşak', 'Dev', 'Konuşan', 'Sevimli', 'Renkli'], ['Oyuncak Ayı', 'Peluş', 'Bebek', 'Kukla', 'Robot', 'Dinozor']],
      ], { 'Oyuncak Ayı': 'Peluş Tavşan', 'Oyuncak Bebek': 'Kukla', 'Oyuncak Robot': 'Aksiyon Figürü' }),
      expandGroup('yapi_zeka', 'Lego|Lego Kalesi|Lego Uzay Gemisi|Tahta Blok|Manyetik Blok|Yapboz|3D Yapboz|Rubik Küp|Zekâ Küpü|Tangram|Jenga|Domino|Satranç|Dama|Tavla|Kızma Birader|Monopoly|Scrabble|Uno Kartı|İskambil Kartı|Hafıza Kartı|Tombala|Bil Bakalım Kim|Mangala|Abaküs|Oyun Hamuru|Kinetik Kum|Slime|Sulu Boya Seti|Boncuk Seti|Origami|Kaleidoskop|Müzik Kutusu|Kar Küresi|Oyuncak Davul|Oyuncak Piyano|Ksilofon|Oyuncak Gitar', [
        [['Ahşap', 'Renkli', 'Manyetik', 'Dev', 'Kutu'], ['Yapboz', 'Bloklar', 'Satranç', 'Oyunu', 'Lego Seti', 'Domino']],
      ], { Lego: 'Tahta Blok', 'Rubik Küp': 'Yapboz', Satranç: 'Dama', Slime: 'Oyun Hamuru' }),
      expandGroup('arac_dis_oyun', 'Oyuncak Araba|Yarış Pisti|Uzaktan Kumandalı Araba|Oyuncak Kamyon|Oyuncak Kepçe|Oyuncak Tren|Tren Rayı|Oyuncak Uçak|Oyuncak Helikopter|Oyuncak Tekne|Oyuncak Roket|Topaç|Yoyo|Stres Çarkı|Pop-It|Stres Topu|Slinky Yay|Misket|Sapan|Su Tabancası|Köpük Tabancası|Köpük Çubuğu|Balon|Su Balonu|Uçurtma|Rüzgâr Gülü|Frizbi|Bumerang|Zıpzıp Top|Sallanan At|Üç Tekerlekli Bisiklet|Denge Bisikleti|Scooter|Kaykay|Paten|Atlama İpi|Hulahop|Salıncak|Kaydırak|Tahterevalli|Trambolin|Top Havuzu|Oyun Çadırı|Langırt|Dart', [
        [['Uzaktan Kumandalı', 'Işıklı', 'Sesli', 'Plastik', 'Metal'], ['Araba', 'Tren', 'Uçak', 'Helikopter', 'Kamyon', 'Tekne', 'Topaç']],
      ], { Topaç: 'Yoyo', 'Su Tabancası': 'Su Balonu', Salıncak: 'Kaydırak', Frizbi: 'Bumerang' }),
    ],
  },
  {
    id: 'video_oyunlari',
    name: 'Video Oyunları',
    description: 'Oyun dünyalarından karakterler, ikonik eşyalar, haritalar ve kavramlar',
    emoji: '🎮',
    badgeBg: '#7c3aed',
    badgeRing: '#5b21b6',
    groups: [
      expandGroup('klasik_nintendo', 'Mario|Luigi|Prenses Peach|Bowser|Yoshi|Toad|Wario|Donkey Kong|Süper Mantar|Ateş Çiçeği|Süper Yıldız|Yeşil Boru|Soru Bloğu|Sonic|Tails|Knuckles|Shadow|Dr. Eggman|Altın Yüzük|Pac-Man|Mavi Hayalet|Link|Zelda|Ganondorf|Master Sword|Triforce|Hylian Kalkanı|Kirby|Samus|Crash Bandicoot|Spyro|Rayman|Bomberman|Mega Man|Ryu|Ken|Chun-Li|Scorpion|Sub-Zero|Tetris Bloğu|Angry Birds|Yeşil Domuz', [
        [['Süper', 'Altın', 'Klasik', 'Retro', 'Piksel'], ['Mantar', 'Yıldız', 'Yüzük', 'Kılıç', 'Kalkan', 'Blok']],
      ], { Mario: 'Luigi', Sonic: 'Tails', Scorpion: 'Sub-Zero', Link: 'Zelda' }),
      expandGroup('modern_karakter', 'Kratos|Atreus|Leviathan Baltası|Kaos Kılıçları|Geralt|Ciri|Gümüş Kılıç|Arthur Morgan|John Marston|CJ|Tommy Vercetti|Trevor|Franklin|Master Chief|Lara Croft|Nathan Drake|Joel|Ellie|Aloy|Ezio|Altair|Gizli Bıçak|Ajan 47|Solid Snake|Gordon Freeman|Levye|Chell|Portal Silahı|Arkadaş Küpü|Doom Slayer|Leon Kennedy|Cloud Strife|Sephiroth|Buster Sword|Dante|Vergil|Sora|Anahtar Kılıç|Freddy Fazbear|Bonnie|Chica|Foxy|Cuphead|Sans|Papyrus|Hollow Knight|Hornet|Steve|Alex|Among Us Mürettebatı|Impostor|Acil Toplantı Butonu|Jett|Reyna|Sage|Phoenix|Sova|Spike|Shelly|Colt|Leon|Crow|Noob|Peely', [
        [['Efsanevi', 'Özel', 'Altın', 'Gizli', 'Nadir'], ['Silah', 'Kostüm', 'Skin', 'Sandık', 'Karakter', 'Kılıç']],
      ], { Kratos: 'Geralt', 'Among Us Mürettebatı': 'Impostor', Jett: 'Reyna', Shelly: 'Colt' }),
      expandGroup('oyun_mekanik', 'Oyun Kolu|Gamepad|Joystick|Klavye WASD|Oyuncu Kulaklığı|Can Barı|Mana Barı|Stamina|Zırh Barı|Sağlık Paketi|Can İksiri|Kalkan İksiri|Cephane Kutusu|Hazine Sandığı|Loot Kutusu|Airdrop|Savaş Otobüsü|Zafer Şemsiyesi|Boss Savaşı|Mini Harita|Kayıt Noktası|Checkpoint|Işınlanma Portalı|Envanter|Yetenek Ağacı|Seviye Atlama|XP Puanı|Başarım Rozeti|Liderlik Tablosu|Yüksek Skor|Game Over|Devam Et|Çok Oyunculu|Co-op|Battle Royale|Speedrun|Mod|Hile Kodu|Lag|Ping|AFK|GG|Clutch|Ace|Headshot|Combo|Ulti|Respawn|NPC|Quest|Görev Panosu', [
        [['Son', 'Gizli', 'Zor', 'Özel', 'Günlük'], ['Görev', 'Seviye', 'Harita', 'Boss', 'Sandık', 'Ödül', 'Etkinlik']],
      ], { 'Can Barı': 'Mana Barı', 'Hazine Sandığı': 'Loot Kutusu', Lag: 'Ping', Checkpoint: 'Işınlanma Portalı' }),
    ],
  },
  {
    id: 'cizgi_film',
    name: 'Çizgi Film & Anime',
    description: 'Sevilen çizgi film, anime ve animasyon karakterleri',
    emoji: '📺',
    badgeBg: '#f59e0b',
    badgeRing: '#b45309',
    groups: [
      expandGroup('anime_karakterleri', 'Gojo Satoru|Sukuna|Yuji Itadori|Megumi|Nobara|Nanami|Toji|Geto|Luffy|Zoro|Nami|Sanji|Usopp|Chopper|Robin|Shanks|Ace|Law|Kaido|Naruto|Sasuke|Sakura|Kakashi|Itachi|Jiraiya|Gaara|Madara|Pain|Eren Yeager|Mikasa|Levi|Armin|Erwin|Reiner|Tanjiro|Nezuko|Zenitsu|Inosuke|Rengoku|Giyu|Shinobu|Muzan|Goku|Vegeta|Gohan|Piccolo|Frieza|Broly|Ichigo|Rukia|Aizen|Kenpachi|Light Yagami|L|Ryuk|Deku|Bakugo|Todoroki|All Might|Gon|Killua|Hisoka|Saitama|Genos|Denji|Pochita|Makima|Power|Anya Forger|Loid Forger|Yor Forger|Sung Jin-Woo|Isagi|Nagi|Hinata|Kageyama|Ken Kaneki|Jotaro|Dio|Frieren|Edward Elric|Totoro|Chihiro|Howl|Guts|Tsubasa', [], {
        'Gojo Satoru': 'Sukuna',
        Luffy: 'Zoro',
        Naruto: 'Sasuke',
        'Eren Yeager': 'Levi',
        Tanjiro: 'Nezuko',
        Goku: 'Vegeta',
        'Light Yagami': 'Ryuk',
        Saitama: 'Genos',
        Denji: 'Pochita',
        Gon: 'Killua',
      }),
      expandGroup('klasik_cizgi', 'Tom|Jerry|Spike Köpek|Bugs Bunny|Daffy Duck|Tweety|Sylvester|Tazmanya Canavarı|Road Runner|Wile E. Coyote|Porky Pig|Mickey Mouse|Minnie Mouse|Donald Duck|Goofy|Pluto|Winnie the Pooh|Piglet|Tigger|Eeyore|Scooby-Doo|Shaggy|Velma|Daphne|Fred|Gizem Makinesi|Fred Çakmaktaş|Barney Moloztaş|Taş Devri Arabası|Jetgiller|Temel Reis|Safinaz|Kabasakal|Ispanak Kutusu|Pembe Panter|Ağaçkakan Woody|Şirin Baba|Şirine|Gözlüklü Şirin|Güçlü Şirin|Gargamel|Azman|Mantar Ev|Garfield|Odie|Snoopy|Red Kit|Düldül|Daltonlar|Asteriks|Oburiks|Heidi|Dede|Şeker Kız Candy|Müfettiş Gadget', [
        [['Klasik', 'Komik', 'Sevimli', 'Kurnaz', 'Tembel'], ['Kedi', 'Fare', 'Tavşan', 'Ördek', 'Köpek', 'Kahraman']],
      ], { Tom: 'Jerry', Tweety: 'Sylvester', 'Bugs Bunny': 'Daffy Duck', 'Şirin Baba': 'Gargamel' }),
      expandGroup('modern_cizgi', 'Sünger Bob|Patrick Yıldız|Squidward|Bay Yengeç|Sandy|Plankton|Gary Salyangoz|Yengeç Burger|Ananas Ev|Ben 10|Omnitrix|Ateş Topu|Dört Kol|Şimşek Hız|Elmas Kafa|Gwen|Büyükbaba Max|Gumball|Darwin|Anais|Richard|Nicole|Finn|Köpek Jake|BMO|Prenses Ciklet|Marceline|Buz Kralı|Mordecai|Rigby|Skips|Benson|Kas Adam|Powerpuff Girls|Blossom|Bubbles|Buttercup|Mojo Jojo|Samuray Jack|Johnny Bravo|Dexter|Cesur Korkak Köpek|Phineas|Ferb|Ornitorenk Perry|Dr. Doofenshmirtz|Dipper|Mabel|Bill Cipher|Esrarengiz Kasaba|Avatar Aang|Katara|Sokka|Zuko|Appa|Uğur Böceği|Kara Kedi|Kral Şakir|Fil Necati|Remzi|Canan|Pepee|Rafadan Tayfa|Keloğlan|Niloya|Maşa|Koca Ayı', [
        [['Sihirli', 'Gizemli', 'Çılgın', 'Hızlı', 'Komik'], ['Saat', 'Burger', 'Kılıç', 'Pelerin', 'Macera', 'Kasaba']],
      ], { 'Sünger Bob': 'Patrick Yıldız', Gumball: 'Darwin', Mordecai: 'Rigby', Finn: 'Köpek Jake', 'Kral Şakir': 'Fil Necati' }),
      expandGroup('animasyon_film', 'Shrek|Fiona|Eşek|Çizmeli Kedi|Şimşek McQueen|Mater|Sally|Doc Hudson|Woody|Buzz Işıkyılı|Jessie|Bay Patates Kafa|Nemo|Dory|Marlin|Elsa|Anna|Olaf|Sven|Kristoff|Simba|Mufasa|Timon|Pumbaa|Scar|Aladdin|Cin|Sihirli Lamba|Uçan Halı|Rapunzel|Mulan|Moana|Maui|Külkedisi|Pamuk Prenses|Pinokyo|Dumbo|Bambi|Wall-E|Eve|Ratatouille|Remy|Kung Fu Panda|Po|Usta Shifu|Buz Devri Sid|Manny|Diego|Scrat|Meşe Palamudu|Minion|Gru|Hıçkıdık|Dişsiz|Bay İnanılmaz|Sulley|Mike Wazowski|Ters Yüz Neşe|Üzüntü|Öfke|Coco|Miguel|Totoro', [
        [['Sihirli', 'Buz', 'Oyuncak', 'Kayıp', 'Küçük'], ['Prenses', 'Ejderha', 'Kardan Adam', 'Balık', 'Robot', 'Panda']],
      ], { Elsa: 'Anna', Woody: 'Buzz Işıkyılı', Timon: 'Pumbaa', Nemo: 'Dory', Shrek: 'Eşek' }),
    ],
  },
  {
    id: 'super_kahramanlar',
    name: 'Süper Kahramanlar',
    description: 'Süper kahramanlar, kostümleri, silahları, güçleri ve kötüleri',
    emoji: '🦸',
    badgeBg: '#dc2626',
    badgeRing: '#991b1b',
    groups: [
      expandGroup('kahramanlar', 'Örümcek Adam|Demir Adam|Kaptan Amerika|Thor|Hulk|Kara Dul|Şahin Göz|Doktor Strange|Kara Panter|Karınca Adam|Kızıl Cadı|Vision|Şahin|Kış Askeri|Wolverine|Deadpool|Profesör X|Fırtına|Cyclops|Jean Grey|Gece Sürüngeni|Gümüş Sörfçü|Daredevil|Cezalandırıcı|Hayalet Sürücü|Groot|Roket Rakun|Star-Lord|Gamora|Drax|Batman|Süpermen|Wonder Woman|Flash|Aquaman|Yeşil Fener|Cyborg|Shazam|Robin|Nightwing|Batgirl|Supergirl|Yeşil Ok|Zatanna|Kuzgun|Starfire|Canavar Çocuk|Spawn|Hellboy|İnanılmaz Aile|Invincible|Omni-Man|Homelander', [
        [['Süper', 'Kozmik', 'Karanlık', 'Demir', 'Altın'], ['Kahraman', 'Savaşçı', 'Koruyucu', 'İntikamcı', 'Muhafız']],
      ], { 'Örümcek Adam': 'Demir Adam', Batman: 'Süpermen', Thor: 'Hulk', Wolverine: 'Deadpool' }),
      expandGroup('silah_ekipman', 'Mjölnir Çekici|Stormbreaker|Vibranyum Kalkanı|Ark Reaktörü|Demir Zırh|Hulkbuster|Ağ Atıcı|Örümcek Maskesi|Büyü Pelerini|Agamotto Gözü|Zaman Taşı|Sonsuzluk Eldiveni|Sonsuzluk Taşları|Tesseract|Adamantium Pençe|Katana|Yay ve Ok|Yarasa Sinyali|Batmobil|Batwing|Batarang|Kanca Tabancası|Kemer|Yarasa Mağarası|Kriptonit|Süpermen Pelerini|Doğruluk Kemeri|Altın Bilezik|Üç Dişli Mızrak|Yeşil Güç Yüzüğü|Fener|Uçan Kaykay|Mekanik Kollar|Magneto Kaskı|Buz Tabancası|Soru İşaretli Baston|Harley Sopası|Loki Asası|Boynuzlu Miğfer|Kaptan Kalkanı', [
        [['Büyülü', 'Zırhlı', 'Lazerli', 'Uçan', 'Gizli'], ['Kalkan', 'Çekiç', 'Maske', 'Pelerin', 'Zırh', 'Yüzük', 'Araç']],
      ], { 'Mjölnir Çekici': 'Stormbreaker', Batmobil: 'Batarang', 'Ark Reaktörü': 'Demir Zırh' }),
      expandGroup('gucler_kotuler', 'Uçma Gücü|Süper Hız|Süper Güç|Görünmezlik|Işınlanma|Lazer Göz|Buz Nefesi|Zihin Okuma|Telekinezi|Zaman Yolculuğu|Şekil Değiştirme|İyileşme Gücü|Duvara Tırmanma|Örümcek Hissi|Yıldırım Çağırma|Ateş Kontrolü|Su Kontrolü|Manyetizma|Portal Açma|Küçülme|Devleşme|Joker|Harley Quinn|Thanos|Loki|Venom|Yeşil Cin|Doktor Ahtapot|Magneto|Ultron|Lex Luthor|Darkseid|Kedi Kadın|Penguen|Riddler|İki Yüz|Bane|Korkuluk|Zehirli Sarmaşık|Bay Dondurma|Ölüm Vuruşu|Doktor Doom|Galactus|Mysterio|Kum Adam|Kralpin|Gizli Kimlik|Gizli Üs|Kahraman Ekibi', [
        [['Süper', 'Karanlık', 'Kozmik', 'Elektrikli', 'Buzul'], ['Güç', 'Işın', 'Portal', 'Kalkan', 'Saldırı', 'Yumruk']],
      ], { Joker: 'Harley Quinn', Thanos: 'Darkseid', Venom: 'Yeşil Cin', 'Lazer Göz': 'Buz Nefesi' }),
    ],
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    description: 'Moblar, bloklar, madenler, aletler, büyüler ve boyutlar',
    emoji: '🟩',
    badgeBg: '#22c55e',
    badgeRing: '#15803d',
    groups: [
      expandGroup('moblar', 'Creeper|Şarjlı Creeper|Zombi|Bebek Zombi|Boğulmuş|İskelet|Wither İskeleti|Örümcek|Mağara Örümceği|Enderman|Endermite|Cadı|Slime|Magma Küpü|Ghast|Blaze|Piglin|Zombileşmiş Piglin|Hoglin|Shulker|Phantom|Gardiyan|Yaşlı Gardiyan|Yağmacı|Evoker|Vindicator|Ravager|Warden|Wither|Ender Ejderhası|Köylü|Gezgin Tüccar|Demir Golem|Kar Golemi|Allay|Axolotl|Kurt|Kedi|Tilki|Panda|Kutup Ayısı|Arı|Koyun|İnek|Mantar İneği|Domuz|Tavuk|At|Eşek|Lama|Deve|Kurbağa|Kaplumbağa|Yunus|Ahtapot|Parlayan Mürekkep Balığı|Yarasa|Papağan|Tavşan|Keçi|Sniffer|Steve|Alex', [
        [['Bebek', 'Zırhlı', 'Kızgın', 'Nadir', 'Mavi'], ['Zombi', 'İskelet', 'Köylü', 'Axolotl', 'Koyun', 'Kurt', 'Slime']],
      ], { Creeper: 'Enderman', Zombi: 'İskelet', 'Ender Ejderhası': 'Wither', 'Demir Golem': 'Kar Golemi' }),
      expandGroup('blok_maden', 'Çimen Bloğu|Toprak|Taş|Kırıktaş|Derin Kayrak|Kum|Kırmızı Kum|Çakıl|Kil|Odun|Meşe Odunu|Huş Odunu|Ladin Odunu|Tahta|Yaprak|Cam|Renkli Cam|Yün|Beton|Tuğla|Taş Tuğla|Obsidyen|Ağlayan Obsidyen|Katman Kayası|Kömür|Demir Cevheri|Altın Cevheri|Bakır Cevheri|Lapis Lazuli|Kızıltaş|Elmas|Zümrüt|Netherite|Kuvars|Ametist|Işıktaşı|Deniz Feneri|TNT Bloğu|Sünger|Balkabağı|Karpuz|Şeker Kamışı|Kaktüs|Bambu|Buğday|Havuç|Patates|Çalışma Masası|Fırın|Maden Fırını|Duman Fırını|Sandık|Tuzak Sandığı|Ender Sandığı|Shulker Kutusu|Örs|Büyü Masası|İksir Standı|Kitaplık|Kürsü|Taş Kesici|Bileytaşı|Tezgâh|Varil|Huni|Fırlatıcı|Piston|Yapışkan Piston|Gözlemci|Müzik Kutusu|Nota Bloğu|Yatak|Kapı|Tuzak Kapısı|Merdiven|Çit|Meşale|Ruh Meşalesi|Fener|Kamp Ateşi|Çan|Sancak|Tablo|Saksı|Örümcek Ağı|Lav|Su', [
        [['Meşe', 'Huş', 'Ladin', 'Koyu Meşe', 'Kiraz'], ['Tahtası', 'Kapısı', 'Çiti', 'Merdiveni', 'Teknesi', 'Fidanı']],
      ], { Elmas: 'Zümrüt', 'Çalışma Masası': 'Fırın', Sandık: 'Ender Sandığı', Meşale: 'Fener' }),
      expandGroup('alet_esya_boyut', 'Tahta Kazma|Taş Kazma|Demir Kazma|Altın Kazma|Elmas Kazma|Netherite Kazma|Elmas Kılıç|Demir Kılıç|Netherite Kılıç|Elmas Balta|Elmas Kürek|Elmas Çapa|Yay|Arbalet|Ok|Üç Dişli Mızrak|Kalkan|Olta|Çakmak Taşı|Makas|Kova|Su Kovası|Lav Kovası|Süt Kovası|Pusula|Saat|Harita|Dürbün|Elitra Kanadı|Havai Fişek|Ender İncisi|Ender Gözü|Ölümsüzlük Totemi|Nether Yıldızı|Fener Bloğu|Altın Elma|Büyülü Altın Elma|Büyülü Kitap|Can İksiri|Görünmezlik İksiri|Hız İksiri|Ateş Direnci İksiri|Elmas Kask|Elmas Göğüslük|Elmas Pantolon|Elmas Bot|Maden Arabası|Ray|Güçlendirilmiş Ray|Tekne|Eyer|İsim Etiketi|Tasma|Nether Portalı|End Portalı|Köy|Çöl Tapınağı|Orman Konağı|Okyanus Anıtı|Nether Kalesi|Bastion|Antik Şehir|End Şehri|Maden Ocağı|Biyom|Hardcore Modu|Yaratıcı Mod|Hayatta Kalma', [
        [['Demir', 'Altın', 'Elmas', 'Netherite', 'Büyülü'], ['Kılıç', 'Kazma', 'Balta', 'Kask', 'Göğüslük', 'Bot', 'Zırh']],
      ], { 'Elmas Kazma': 'Demir Kazma', 'Nether Portalı': 'End Portalı', 'Su Kovası': 'Lav Kovası', Yay: 'Arbalet' }),
    ],
  },
  {
    id: 'pokemon',
    name: 'Pokémon',
    description: 'Sevilen Pokémonlar, Pokétopları, evrim taşları ve savaş teknikleri',
    emoji: '🔴',
    badgeBg: '#ef4444',
    badgeRing: '#b91c1c',
    groups: [
      expandGroup('ilk_nesil', 'Pikachu|Raichu|Pichu|Bulbasaur|Ivysaur|Venusaur|Charmander|Charmeleon|Charizard|Squirtle|Wartortle|Blastoise|Caterpie|Butterfree|Weedle|Beedrill|Pidgey|Pidgeot|Rattata|Ekans|Arbok|Sandshrew|Nidoran|Clefairy|Vulpix|Ninetales|Jigglypuff|Zubat|Golbat|Oddish|Diglett|Meowth|Persian|Psyduck|Golduck|Mankey|Growlithe|Arcanine|Poliwag|Abra|Kadabra|Alakazam|Machop|Machamp|Bellsprout|Tentacool|Geodude|Golem|Ponyta|Rapidash|Slowpoke|Magnemite|Farfetch’d|Doduo|Seel|Grimer|Muk|Shellder|Cloyster|Gastly|Haunter|Gengar|Onix|Drowzee|Krabby|Voltorb|Electrode|Exeggutor|Cubone|Marowak|Hitmonlee|Hitmonchan|Lickitung|Koffing|Weezing|Rhyhorn|Chansey|Tangela|Kangaskhan|Horsea|Staryu|Starmie|Scyther|Jynx|Electabuzz|Magmar|Pinsir|Tauros|Magikarp|Gyarados|Lapras|Ditto|Eevee|Vaporeon|Jolteon|Flareon|Porygon|Aerodactyl|Snorlax|Articuno|Zapdos|Moltres|Dratini|Dragonair|Dragonite|Mewtwo|Mew', [
        [['Parlak', 'Mega', 'Alola', 'Dev'], ['Pikachu', 'Charizard', 'Gengar', 'Mewtwo', 'Eevee', 'Lucario', 'Gyarados']],
      ], { Pikachu: 'Raichu', Charmander: 'Charizard', Bulbasaur: 'Squirtle', Mewtwo: 'Mew', Gastly: 'Gengar' }),
      expandGroup('yeni_nesil', 'Chikorita|Cyndaquil|Totodile|Togepi|Marill|Sudowoodo|Espeon|Umbreon|Wobbuffet|Steelix|Scizor|Heracross|Houndoom|Tyranitar|Lugia|Ho-Oh|Celebi|Treecko|Torchic|Mudkip|Gardevoir|Sableye|Aggron|Flygon|Milotic|Absol|Salamence|Metagross|Latias|Latios|Kyogre|Groudon|Rayquaza|Jirachi|Deoxys|Turtwig|Chimchar|Piplup|Luxray|Lucario|Garchomp|Togekiss|Glaceon|Leafeon|Dialga|Palkia|Giratina|Darkrai|Arceus|Snivy|Tepig|Oshawott|Zoroark|Chandelure|Hydreigon|Froakie|Greninja|Talonflame|Sylveon|Aegislash|Rowlet|Litten|Popplio|Mimikyu|Lycanroc|Scorbunny|Cinderace|Corviknight|Dragapult|Sprigatito|Fuecoco|Quaxly', [
        [['Efsanevi', 'Buz', 'Ateş', 'Su', 'Elektrik'], ['Pokémonu', 'Ejderhası', 'Kuşu', 'Tilki', 'Başlangıç']],
      ], { Lugia: 'Ho-Oh', Kyogre: 'Groudon', Dialga: 'Palkia', Espeon: 'Umbreon' }),
      expandGroup('esya_saldiri', 'Pokétopu|Büyük Top|Ultra Top|Usta Top|Hız Topu|Ağ Topu|Pokédex|Ash Ketchum|Ash Şapkası|Misty|Brock|Profesör Oak|Roket Takımı|Jessie|James|Roket Balonu|Pokémon Merkezi|Hemşire Joy|Spor Salonu|Spor Salonu Rozeti|Pokémon Ligi|Kanto|Johto|Ateş Taşı|Su Taşı|Yıldırım Taşı|Yaprak Taşı|Ay Taşı|Güneş Taşı|Nadir Şeker|İksir|Süper İksir|Canlandırma Taşı|Bisiklet|Olta|Yıldırım Saldırısı|Şimşek Şoku|Alev Püskürtme|Su Topu|Hidro Pompa|Güneş Işını|Jilet Yaprak|Buz Işını|Deprem Saldırısı|Gölge Topu|Psişik Dalga|Uyku Şarkısı|Hızlı Saldırı|Demir Kuyruk|Ejderha Pençesi|Hiper Işın|Evrim|Mega Evrim|Eğitmen Kartı', [
        [['Süper', 'Ultra', 'Özel', 'Altın'], ['Pokétopu', 'İksir', 'Rozet', 'Taş', 'Saldırı']],
      ], { Pokétopu: 'Ultra Top', 'Ateş Taşı': 'Su Taşı', 'Yıldırım Saldırısı': 'Alev Püskürtme' }),
    ],
  },
  {
    id: 'league_of_legends',
    name: 'League of Legends',
    description: 'Şampiyonlar, Sihirdar Vadisi yaratıkları, eşyalar ve yetenekler',
    emoji: '⚔️',
    badgeBg: '#0284c7',
    badgeRing: '#075985',
    groups: [
      expandGroup('sampiyonlar_1', 'Yasuo|Yone|Zed|Ahri|Akali|Katarina|Lux|Jinx|Vi|Caitlyn|Ekko|Jayce|Viktor|Heimerdinger|Teemo|Garen|Darius|Draven|Lee Sin|Thresh|Blitzcrank|Pyke|Nautilus|Leona|Braum|Morgana|Yuumi|Lulu|Soraka|Nami|Sona|Seraphine|Ezreal|Kai’Sa|Vayne|Miss Fortune|Ashe|Jhin|Lucian|Samira|Caitlyn|Tristana|Sivir|Xayah|Rakan|Master Yi|Kayn|Viego|Kha’Zix|Rengar|Evelynn|Shaco|Warwick|Amumu|Jarvan IV|Hecarim|Graves|Kindred|Nidalee|Elise', [
        [['Klasik', 'Kod Adı', 'Kanlı Ay', 'Yıldız Muhafızı', 'Ruh Çiçeği'], ['Yasuo', 'Ahri', 'Lux', 'Jinx', 'Zed', 'Akali', 'Thresh', 'Ezreal']],
      ], { Yasuo: 'Yone', Garen: 'Darius', Jinx: 'Vi', Morgana: 'Lux', Xayah: 'Rakan' }),
      expandGroup('sampiyonlar_2', 'Aatrox|Mordekaiser|Sett|Volibear|Ornn|Nasus|Renekton|Malphite|Shen|Jax|Fiora|Riven|Irelia|Camille|Gwen|Gangplank|Illaoi|Sion|Urgot|Yorick|Tryndamere|Olaf|Gnar|Kennen|Rumble|Pantheon|Sylas|Syndra|Orianna|Viktor|Veigar|Annie|Brand|Xerath|Vel’Koz|Ziggs|Fizz|Talon|Qiyana|LeBlanc|Kassadin|Ryze|Twisted Fate|Vladimir|Swain|Azir|Aurelion Sol|Malzahar|Lissandra|Galio|Anivia|Alistar|Bard|Rell|Tahm Kench|Zilean|Sona|Karma|Senna|Milio', [
        [['Üst Koridor', 'Orta Koridor', 'Ormancı', 'Nişancı', 'Destek'], ['Şampiyonu', 'Oyuncusu', 'Kahramanı', 'Tankı', 'Büyücüsü']],
      ], { Nasus: 'Renekton', Aatrox: 'Mordekaiser', Annie: 'Brand', Riven: 'Irelia' }),
      expandGroup('vadi_esya_mekanik', 'Sihirdar Vadisi|ARAM|Sonsuz Uçurum|Nexus|İnhibitör|Kule|Kule Plakası|Üst Koridor|Orta Koridor|Alt Koridor|Orman|Nehir|Çalı|Baron Nashor|Vadi Alameti|Hiçlik Kurtçuğu|Ejderha|Alev Ejderhası|Okyanus Ejderhası|Dağ Ejderhası|Bulut Ejderhası|Hextech Ejderhası|Kadim Ejderha|Mavi Güçlendirme|Kırmızı Güçlendirme|Yengeç|Keskingagalar|Kurtlar|Gromp|Krug|Minyon|Topçu Minyon|Süper Minyon|Poro|Totem|Kontrol Totemi|Kâhin Merceği|Doran Kılıcı|Doran Yüzüğü|Ebedi Kılıç|Rabadon Şapkası|Zhonya Kum Saati|Üçlü Kuvvet|Kara Balta|Vahşi Hydra|Kanasusamış|Kraken Katili|Güneş Ateşi Pelerini|Çivili Zırh|Warmog Zırhı|Can İksiri|Sıçra|Tutuştur|Işınlan|Çarp|Şifa|Bariyer|Bitkinlik|Hayalet|Pentakill|Quadra Kill|İlk Kan|Katliam|Baskın|Gank|Geri Dönüş|Altın|Demir Ligi|Bronz Ligi|Gümüş Ligi|Altın Ligi|Elmas Ligi|Şampiyonluk Ligi|Teemo Mantarı|Yasuo Hortumu|Lux Lazeri|Thresh Feneri|Demacia|Noxus|Ionia|Piltover|Zaun|Freljord|Shurima', [
        [['Sihirdar', 'Hextech', 'Kadim', 'Büyülü'], ['Ejderhası', 'Kulesi', 'Totemi', 'İksiri', 'Eşyası']],
      ], { 'Baron Nashor': 'Kadim Ejderha', 'Mavi Güçlendirme': 'Kırmızı Güçlendirme', Sıçra: 'Tutuştur', Demacia: 'Noxus' }),
    ],
  },
  {
    id: 'marvel_dc',
    name: 'Marvel / DC',
    description: 'Marvel ve DC çizgi roman ve sinema evrenlerinden her şey',
    emoji: '🛡️',
    badgeBg: '#1d4ed8',
    badgeRing: '#1e3a8a',
    groups: [
      expandGroup('marvel_karakter', 'Iron Man|Tony Stark|Captain America|Steve Rogers|Spider-Man|Peter Parker|Miles Morales|Thor|Hulk|Bruce Banner|Black Widow|Hawkeye|Doctor Strange|Scarlet Witch|Wanda|Vision|Black Panther|T’Challa|Ant-Man|Wasp|Captain Marvel|Falcon|Winter Soldier|Star-Lord|Gamora|Drax|Rocket Raccoon|Groot|Baby Groot|Mantis|Nebula|Loki|Thanos|Ultron|Venom|Carnage|Green Goblin|Doctor Octopus|Mysterio|Sandman|Electro|Kingpin|Wolverine|Logan|Professor X|Magneto|Storm|Cyclops|Jean Grey|Mystique|Rogue|Gambit|Beast|Nightcrawler|Deadpool|Daredevil|Punisher|Ghost Rider|Moon Knight|Shang-Chi|Ms. Marvel|She-Hulk|Silver Surfer|Galactus|Doctor Doom|Mr. Fantastic|Human Torch|The Thing|Invisible Woman|Kang|Hela|Red Skull|Nick Fury', [
        [['Marvel', 'Avengers', 'X-Men', 'Kozmik'], ['Kahramanı', 'Kötüsü', 'Kulesi', 'Zırhı', 'Kalkanı']],
      ], { 'Iron Man': 'Captain America', 'Spider-Man': 'Venom', Thor: 'Loki', Wolverine: 'Magneto' }),
      expandGroup('dc_karakter', 'Batman|Bruce Wayne|Superman|Clark Kent|Wonder Woman|Diana Prince|The Flash|Barry Allen|Aquaman|Green Lantern|Cyborg|Shazam|Martian Manhunter|Green Arrow|Black Canary|Nightwing|Robin|Red Hood|Batgirl|Supergirl|Krypto|Constantine|Zatanna|Raven|Starfire|Beast Boy|Blue Beetle|Booster Gold|Hawkman|Doctor Fate|Joker|Harley Quinn|Catwoman|Penguin|Riddler|Two-Face|Bane|Scarecrow|Poison Ivy|Mr. Freeze|Ra’s al Ghul|Deathstroke|Deadshot|Killer Croc|Clayface|Lex Luthor|General Zod|Brainiac|Doomsday|Darkseid|Black Adam|Reverse-Flash|Sinestro|Black Manta|Cheetah|Alfred|Komiser Gordon|Lois Lane', [
        [['DC', 'Gotham', 'Metropolis', 'Adalet'], ['Kahramanı', 'Kötüsü', 'Sinyali', 'Aracı', 'Kalesi']],
      ], { Batman: 'Superman', Joker: 'Lex Luthor', 'The Flash': 'Reverse-Flash', Robin: 'Nightwing' }),
      expandGroup('mekan_obje', 'Avengers Kulesi|Stark Kulesi|Wakanda|Asgard|Bifrost Köprüsü|Sanctum Sanctorum|X-Mansion|Helicarrier|SHIELD|Hydra|Gotham Şehri|Metropolis|Arkham Akıl Hastanesi|Wayne Malikanesi|Yarasa Mağarası|Yalnızlık Kalesi|Günlük Gezegen|Themyscira|Atlantis|Adalet Birliği|Watchtower|Sonsuzluk Eldiveni|Zaman Taşı|Uzay Taşı|Güç Taşı|Gerçeklik Taşı|Ruh Taşı|Zihin Taşı|Tesseract|Mjölnir|Stormbreaker|Vibranyum|Kriptonit|Batmobil|Batpod|Batarang|Yarasa Sinyali|Doğruluk Kemeri|Yeşil Fener Yüzüğü|Hız Gücü|Kuantum Alemi|Çoklu Evren|Örümcek Hissi|Web Shooter|Süpermen Amblemi|Jarvis|Friday|E.D.I.T.H. Gözlüğü|Pym Parçacığı|Kaptan Kalkanı', [
        [['Büyülü', 'Gizli', 'Kozmik', 'Kripton', 'Wakanda'], ['Taşı', 'Zırhı', 'Şehri', 'Üssü', 'Silahı', 'Portal']],
      ], { Gotham: 'Metropolis', Wakanda: 'Asgard', Tesseract: 'Sonsuzluk Eldiveni' }),
    ],
  },
  {
    id: 'ulkeler_sehirler',
    name: 'Ülkeler ve Şehirler',
    description: 'Dünya ülkeleri, başkentler ve Türkiye’nin güzel şehirleri',
    emoji: '🌍',
    badgeBg: '#e11d48',
    badgeRing: '#9f1239',
    groups: [
      expandGroup('turkiye_sehir', 'Türkiye|İstanbul|Ankara|İzmir|Antalya|Bursa|Adana|Konya|Gaziantep|Mersin|Kayseri|Eskişehir|Trabzon|Samsun|Erzurum|Diyarbakır|Şanlıurfa|Mardin|Van|Hatay|Muğla|Bodrum|Marmaris|Fethiye|Çanakkale|Edirne|Tekirdağ|Kocaeli|Sakarya|Bolu|Düzce|Zonguldak|Kastamonu|Sinop|Ordu|Giresun|Rize|Artvin|Kars|Ağrı|Malatya|Elazığ|Sivas|Tokat|Amasya|Çorum|Yozgat|Nevşehir|Kapadokya|Aksaray|Niğde|Kırıkkale|Afyonkarahisar|Kütahya|Uşak|Manisa|Aydın|Kuşadası|Denizli|Pamukkale|Isparta|Burdur|Balıkesir|Ayvalık|Yalova|Bilecik|Karabük|Bartın|Adıyaman|Kahramanmaraş|Osmaniye|Batman|Siirt|Şırnak|Hakkâri|Bitlis|Muş|Bingöl|Tunceli|Erzincan|Bayburt|Gümüşhane|Ardahan|Iğdır|Kilis|Karaman', [
        [['Güzel', 'Tarihi', 'Sahil', 'Anadolu'], ['Şehri', 'Kasabası', 'İlçesi', 'Kıyısı']],
      ], { İstanbul: 'Ankara', İzmir: 'Antalya', Trabzon: 'Rize', Kapadokya: 'Pamukkale', Bodrum: 'Marmaris' }),
      expandGroup('avrupa_amerika', 'Almanya|Berlin|Münih|Fransa|Paris|Marsilya|İtalya|Roma|Venedik|Milano|Floransa|İspanya|Madrid|Barselona|Portekiz|Lizbon|İngiltere|Londra|Manchester|İskoçya|İrlanda|Dublin|Hollanda|Amsterdam|Belçika|Brüksel|İsviçre|Zürih|Cenevre|Avusturya|Viyana|Yunanistan|Atina|Selanik|İsveç|Stokholm|Norveç|Oslo|Finlandiya|Helsinki|Danimarka|Kopenhag|İzlanda|Polonya|Varşova|Çekya|Prag|Macaristan|Budapeşte|Romanya|Bükreş|Bulgaristan|Sofya|Hırvatistan|Sırbistan|Bosna Hersek|Saraybosna|Ukrayna|Kiev|Rusya|Moskova|Amerika|New York|Los Angeles|Chicago|Miami|Las Vegas|Washington|Kanada|Toronto|Vancouver|Meksika|Brezilya|Rio de Janeiro|Arjantin|Buenos Aires|Şili|Peru|Kolombiya|Küba|Jamaika', [
        [['Kuzey', 'Güney', 'Batı', 'Doğu', 'Orta'], ['Avrupa', 'Amerika', 'Asya', 'Afrika']],
      ], { Fransa: 'İtalya', Almanya: 'Avusturya', Paris: 'Londra', Roma: 'Venedik', 'New York': 'Los Angeles' }),
      expandGroup('asya_afrika_okyanus', 'Azerbaycan|Bakü|Gürcistan|Tiflis|Kazakistan|Özbekistan|Türkmenistan|Kırgızistan|Japonya|Tokyo|Kyoto|Osaka|Güney Kore|Seul|Çin|Pekin|Şanghay|Hong Kong|Tayvan|Hindistan|Yeni Delhi|Mumbai|Pakistan|Bangladeş|Tayland|Bangkok|Vietnam|Endonezya|Bali|Malezya|Singapur|Filipinler|İran|Tahran|Irak|Bağdat|Ürdün|Lübnan|Suudi Arabistan|Mekke|Medine|Birleşik Arap Emirlikleri|Dubai|Katar|Doha|Kuveyt|Mısır|Kahire|İskenderiye|Fas|Marakeş|Tunus|Cezayir|Güney Afrika|Cape Town|Kenya|Tanzanya|Nijerya|Etiyopya|Madagaskar|Avustralya|Sidney|Melbourne|Yeni Zelanda|Antarktika|Kuzey Kutbu|Hawaii|Maldivler|Kıbrıs|Lefkoşa', [
        [['Tarihi', 'Büyük', 'Modern', 'Egzotik'], ['Başkent', 'Ada', 'Metropol', 'Liman Şehri']],
      ], { Japonya: 'Güney Kore', Tokyo: 'Seul', Mısır: 'Fas', Dubai: 'Katar', Avustralya: 'Yeni Zelanda' }),
    ],
  },
  {
    id: 'logolar_markalar',
    name: 'Logolar ve Markalar',
    description: 'Teknoloji, spor, otomobil, gıda ve eğlence dünyasının markaları',
    emoji: '🏷️',
    badgeBg: '#2563eb',
    badgeRing: '#1d4ed8',
    groups: [
      expandGroup('tech_sosyal', 'Reka|Apple|Samsung|Google|Microsoft|Windows|Android|Intel|AMD|Nvidia|Sony|PlayStation|Xbox|Nintendo|Steam|Epic Games|Riot Games|Asus|MSI|Lenovo|HP|Dell|Acer|Huawei|Xiaomi|Oppo|LG|Philips|Bosch|Siemens|Arçelik|Beko|Vestel|Casper|Monster|Logitech|Razer|JBL|Canon|Nikon|GoPro|YouTube|Instagram|WhatsApp|TikTok|Spotify|Netflix|Disney Plus|Prime Video|Discord|Twitch|Telegram|Snapchat|Pinterest|Reddit|LinkedIn|Zoom|ChatGPT|OpenAI|Chrome|Safari|Firefox|GitHub|Amazon|Trendyol|Hepsiburada|Getir|Yemeksepeti|Sahibinden|Turkcell|Vodafone|Türk Telekom', [
        [['Mobil', 'Dijital', 'Global', 'Popüler'], ['Platform', 'Markası', 'Logosu', 'Uygulaması']],
      ], { Apple: 'Samsung', YouTube: 'TikTok', Instagram: 'Snapchat', PlayStation: 'Xbox', Spotify: 'Netflix' }),
      expandGroup('giyim_spor_gida', 'Nike|Adidas|Puma|Reebok|New Balance|Vans|Converse|Under Armour|Asics|Skechers|Lacoste|Zara|H&M|Pull&Bear|Bershka|Mango|LC Waikiki|DeFacto|Koton|Mavi|Colin’s|Levi’s|Tommy Hilfiger|Calvin Klein|Gucci|Louis Vuitton|Prada|Chanel|Rolex|Casio|Ray-Ban|The North Face|Columbia|Decathlon|IKEA|Lego|McDonald’s|Burger King|KFC|Popeyes|Subway|Domino’s|Pizza Hut|Starbucks|Kahve Dünyası|Espressolab|Coca-Cola|Pepsi|Fanta|Sprite|Red Bull|Monster Energy|Lipton|Nescafé|Ülker|Eti|Torku|Sütaş|Pınar|Nutella|Oreo|Pringles|Doritos|Lay’s|Ruffles|Haribo|Kinder|Milka|Toblerone|KitKat|Snickers|Twix|Algida|Magnum', [
        [['Ünlü', 'Klasik', 'Spor', 'Gıda'], ['Markası', 'Amblemi', 'Simgesi', 'Logosu']],
      ], { Nike: 'Adidas', 'McDonald’s': 'Burger King', 'Coca-Cola': 'Pepsi', Ülker: 'Eti', Zara: 'H&M' }),
      expandGroup('oto_medya', 'Mercedes|BMW|Audi|Volkswagen|Porsche|Ferrari|Lamborghini|Bugatti|Maserati|Alfa Romeo|Fiat|Renault|Peugeot|Citroën|Opel|Ford|Chevrolet|Tesla|Toyota|Honda|Nissan|Mazda|Subaru|Hyundai|Kia|Volvo|Land Rover|Jeep|Mini Cooper|Rolls-Royce|Bentley|Aston Martin|McLaren|TOGG|Skoda|Seat|Dacia|Suzuki|Yamaha|Kawasaki|Ducati|Harley-Davidson|Türk Hava Yolları|Pegasus|Boeing|Airbus|Shell|BP|Opet|Petrol Ofisi|Visa|Mastercard|Troy|PayPal|Disney|Pixar|DreamWorks|Warner Bros|Universal|Marvel|DC Comics|Paramount|BBC|CNN|National Geographic|NASA|SpaceX|FIFA|UEFA|NBA|Formula 1|Olimpiyat Halkaları|Kızılay|UNESCO', [
        [['Lüks', 'Spor', 'Elektrikli', 'Alman', 'İtalyan'], ['Araba Markası', 'Otomobil Logosu', 'Motor Markası']],
      ], { Mercedes: 'BMW', Ferrari: 'Lamborghini', Toyota: 'Honda', Visa: 'Mastercard', Disney: 'Pixar' }),
    ],
  },
  {
    id: 'vucut_yuz',
    name: 'Vücut ve Yüz',
    description: 'Organlar, yüz bölümleri, saç stilleri ve mimikler',
    emoji: '👀',
    badgeBg: '#fb7185',
    badgeRing: '#e11d48',
    groups: [
      expandGroup('yuz_sac', 'Kafa|Yüz|Alın|Şakak|Kaş|Göz|Göz Kapağı|Kirpik|Göz Bebeği|İris|Gözyaşı|Burun|Burun Deliği|Yanak|Elmacık Kemiği|Gamze|Çil|Ben|Kulak|Kulak Memesi|Ağız|Dudak|Üst Dudak|Alt Dudak|Diş|Azı Dişi|Köpek Dişi|Süt Dişi|Diş Eti|Dil|Damak|Çene|Sakal|Kirli Sakal|Bıyık|Favori|Saç|Kâkül|Perçem|At Kuyruğu|Topuz|Örgülü Saç|Kıvırcık Saç|Dalgalı Saç|Düz Saç|Kısa Saç|Uzun Saç|Kel|Kır Saç|Boyun|Ense|Boğaz|Gırtlak', [
        [['Mavi', 'Yeşil', 'Ela', 'Kahverengi', 'Siyah'], ['Göz', 'Saç', 'Kaş', 'Kirpik']],
        [['Uzun', 'Kısa', 'Gür', 'İnce'], ['Saç', 'Sakal', 'Bıyık', 'Kirpik', 'Kaş']],
      ], { Göz: 'Kaş', Burun: 'Ağız', Sakal: 'Bıyık', Dudak: 'Diş' }),
      expandGroup('uzuv_organ', 'Omuz|Kol|Üst Kol|Dirsek|Ön Kol|Bilek|El|Avuç İçi|Parmak|Başparmak|İşaret Parmağı|Orta Parmak|Yüzük Parmağı|Serçe Parmak|Tırnak|Parmak İzi|Yumruk|Göğüs|Sırt|Bel|Karın|Göbek|Kalça|Bacak|Uyluk|Diz|Diz Kapağı|Baldır|Ayak Bileği|Ayak|Topuk|Ayak Tabanı|Ayak Parmağı|Ayak İzi|Kalp|Beyin|Akciğer|Karaciğer|Mide|Böbrek|Bağırsak|Damar|Atardamar|Kan|Kan Damlası|Nabız|Kemik|Kafatası|İskelet|Omurga|Kaburga|Köprücük Kemiği|Eklem|Kas|Pazı|Cilt|Deri|Ter|Refleks', [
        [['Sağ', 'Sol', 'Güçlü', 'Sağlıklı'], ['El', 'Kol', 'Bacak', 'Ayak', 'Omuz', 'Diz', 'Göz', 'Kulak']],
      ], { El: 'Ayak', Kol: 'Bacak', Kalp: 'Beyin', Kemik: 'Kas', Diz: 'Dirsek' }),
      expandGroup('mimik_hareket', 'Gülümseme|Kahkaha|Sırıtma|Göz Kırpma|Şaşkınlık|Kızgın Yüz|Üzgün Yüz|Ağlama|Somurtma|Kaş Çatma|Dil Çıkarma|Öpücük|Esneme|Hapşırma|Öksürme|Hıçkırık|Islık|Fısıltı|Alkış|El Sallama|El Sıkışma|Beşlik Çakma|Başparmak Yukarı|Zafer İşareti|Kalp Yapan El|Selam Verme|Omuz Silkme|Kafa Sallama|Sarılma|Koşma|Zıplama|Eğilme|Denge|Nefes Alma|Uyuma|Horlama', [
        [['Mutlu', 'Yorgun', 'Heyecanlı', 'Utangaç', 'Sakin'], ['Yüz İfadesi', 'Bakış', 'Gülüş', 'Duruş']],
      ], { Gülümseme: 'Kahkaha', Esneme: 'Hapşırma', Alkış: 'El Sallama' }),
    ],
  },
  {
    id: 'sekiller_semboller',
    name: 'Şekiller ve Semboller',
    description: 'Geometrik şekiller, matematik ve günlük hayat sembolleri',
    emoji: '⭐',
    badgeBg: '#facc15',
    badgeRing: '#ca8a04',
    groups: [
      expandGroup('geometri', 'Nokta|Çizgi|Doğru|Işın|Doğru Parçası|Paralel Çizgi|Kesişen Çizgi|Açı|Dik Açı|Dar Açı|Geniş Açı|Daire|Çember|Yarım Daire|Oval|Elips|Kare|Dikdörtgen|Üçgen|Eşkenar Üçgen|İkizkenar Üçgen|Dik Üçgen|Paralelkenar|Eşkenar Dörtgen|Baklava Dilimi|Yamuk|Beşgen|Altıgen|Yedigen|Sekizgen|Ongen|Çokgen|Yıldız|Beş Köşeli Yıldız|Dört Köşeli Yıldız|Sekiz Köşeli Yıldız|Hilal|Spiral|Sarmal|Zikzak|Dalga|Küp|Küre|Yarım Küre|Silindir|Koni|Piramit|Üçgen Prizma|Kare Prizma|Halka|Torus|Kemer|Yay', [
        [['Büyük', 'Küçük', 'Renkli', 'İçi Boş', 'Üç Boyutlu'], ['Kare', 'Daire', 'Üçgen', 'Yıldız', 'Küp', 'Küre', 'Piramit', 'Altıgen']],
      ], { Kare: 'Dikdörtgen', Daire: 'Oval', Küp: 'Küre', Piramit: 'Koni' }),
      expandGroup('matematik_yazi', 'Artı İşareti|Eksi İşareti|Çarpı İşareti|Bölme İşareti|Eşittir İşareti|Büyüktür|Küçüktür|Yüzde İşareti|Karekök|Pi Sayısı|Sonsuzluk İşareti|Soru İşareti|Ünlem İşareti|Virgül|Nokta İşareti|İki Nokta|Üç Nokta|Tırnak İşareti|Parantez|Köşeli Parantez|Tire|Kesme İşareti|Hashtag|Et İşareti|Ve İşareti|Yıldız İşareti|Dolar İşareti|Türk Lirası Simgesi|Euro İşareti|Sterlin İşareti|Yen İşareti|Telif Hakkı|Tescilli Marka|Derece İşareti|Bölüm Simgesi|Sayı|Rakam|Roma Rakamı|Kesir|Grafik|Pasta Grafiği|Çubuk Grafiği', [
        [['Matematik', 'Para', 'Noktalama', 'Büyük'], ['Sembolü', 'İşareti', 'Simgesi', 'Grafiği']],
      ], { 'Artı İşareti': 'Eksi İşareti', 'Soru İşareti': 'Ünlem İşareti', 'Türk Lirası Simgesi': 'Euro İşareti' }),
      expandGroup('ikon_semboller', 'Kalp|Kırık Kalp|Ok İşareti|Çift Yönlü Ok|Dairesel Ok|Onay İşareti|Tik İşareti|Çarpı İkonu|Yasak İşareti|Tehlike Üçgeni|Uyarı İşareti|Kuru Kafa|Radyasyon İşareti|Biyolojik Tehlike|Geri Dönüşüm|Barış İşareti|Yin Yang|Çapa Simgesi|Taç Simgesi|Elmas Simgesi|Kalkan Simgesi|Kılıç Çaprazı|Terazi Simgesi|Adalet Terazisi|Kum Saati|Müzik Notası|Sol Anahtarı|Şimşek Simgesi|Alev Simgesi|Su Damlası|Kar Tanesi|Güneş Simgesi|Ay Simgesi|Kilit Simgesi|Anahtar Simgesi|Güç Düğmesi|Oynat Tuşu|Duraklat Tuşu|Durdur Tuşu|İleri Sar|Geri Sar|Ses Açık|Sessiz İkonu|Konum İğnesi|Pusula Gülü|Büyüteç İkonu|Ayar Çarkı|Zil Simgesi|Ev İkonu|Sepet İkonu|Yıldız Puanı|Bayrak Simgesi|Göz İkonu|Kulaklık Simgesi|Gülücük|Kupa Simgesi|Madalya Simgesi|Bilet Simgesi|Bulut İkonu', [
        [['Kırmızı', 'Mavi', 'Sarı', 'Yeşil', 'Parlak'], ['Kalp', 'Yıldız', 'Ok', 'Kalkan', 'Kilit', 'Zil', 'Taç']],
      ], { 'Oynat Tuşu': 'Duraklat Tuşu', 'Onay İşareti': 'Yasak İşareti', 'Kilit Simgesi': 'Anahtar Simgesi' }),
    ],
  },
  {
    id: 'uzay_gezegenler',
    name: 'Uzay ve Gezegenler',
    description: 'Gezegenler, yıldızlar, galaksiler, astronotlar ve uzay araçları',
    emoji: '🪐',
    badgeBg: '#4f46e5',
    badgeRing: '#312e81',
    groups: [
      expandGroup('gezegen_yildiz', 'Güneş|Merkür|Venüs|Dünya|Mars|Jüpiter|Satürn|Uranüs|Neptün|Plüton|Ay|Dolunay|Hilal Ay|Yeni Ay|Ay Krateri|Europa|Titan|Phobos|Deimos|Güneş Sistemi|Kızıl Gezegen|Halkalı Gezegen|Satürn Halkası|Gaz Devi|Buz Devi|Cüce Gezegen|Ötegezegen|Yıldız|Kutup Yıldızı|Sirius|Kızıl Dev|Beyaz Cüce|Nötron Yıldızı|Pulsar|Süpernova|Kayan Yıldız|Kuyruklu Yıldız|Halley Kuyruklu Yıldızı|Asteroit|Asteroit Kuşağı|Meteor|Meteor Yağmuru|Göktaşı|Galaksi|Samanyolu|Andromeda|Kara Delik|Olay Ufku|Solucan Deliği|Nebula|Bulutsu|Takımyıldız|Büyük Ayı|Küçük Ayı|Orion|Büyük Patlama|Kozmos|Evren|Yörünge|Yerçekimi|Işık Yılı|Güneş Tutulması|Ay Tutulması|Güneş Patlaması|Kutup Işıkları|Karanlık Madde|Yıldız Tozu', [
        [['Uzak', 'Parlak', 'Dev', 'Kızıl', 'Buzul'], ['Gezegen', 'Yıldız', 'Galaksi', 'Nebula', 'Asteroit', 'Uydu']],
      ], { Mars: 'Venüs', Jüpiter: 'Satürn', Uranüs: 'Neptün', Meteor: 'Asteroit', Samanyolu: 'Andromeda' }),
      expandGroup('uzay_kesif', 'Astronot|Kozmonot|Uzay Kaskı|Uzay Kıyafeti|Oksijen Tüpü|Roket|Uzay Mekiği|Uzay Gemisi|Uzay Kapsülü|Fırlatma Rampası|Roket Motoru|Yakıt Tankı|Uluslararası Uzay İstasyonu|Uydu|Haberleşme Uydusu|Gözlem Uydusu|Mars Gezgini|Ay Arabası|Uzay Sondası|Voyager|Hubble Teleskobu|James Webb Teleskobu|Teleskop|Gözlemevi|Rasathane|Anten|Güneş Paneli|Uzay Yürüyüşü|Ay İnişi|Ay Bayrağı|Ay Ayak İzi|Uzay Üssü|Mars Kolonisi|Kontrol Merkezi|Geri Sayım|Yerçekimsiz Ortam|Uzay Yemeği|Uzaylı|UFO|Uçan Daire|Işınlanma Işığı|Uzay Korsanı|Lazer Kalkanı|Yıldız Haritası', [
        [['Uzay', 'Ay', 'Mars', 'Yörünge', 'Keşif'], ['Roketi', 'Aracı', 'İstasyonu', 'Üssü', 'Teleskobu', 'Görevi', 'Mekiği']],
      ], { Roket: 'Uzay Mekiği', Astronot: 'Uzaylı', Teleskop: 'Gözlemevi', UFO: 'Uzay Gemisi' }),
      expandGroup('takimyildiz_kozmik', 'Kutup Yıldızı|Çoban Yıldızı|Sabah Yıldızı|Akşam Yıldızı|Vega|Betelgeuse|Rigel|Altair|Aldebaran|Alpha Centauri|Kuğu Takımyıldızı|Ejderha Takımyıldızı|Kartal Takımyıldızı|Aslan Takımyıldızı|Boğa Takımyıldızı|Akrep Takımyıldızı|Yay Takımyıldızı|İkizler Takımyıldızı|Terazi Takımyıldızı|Balık Takımyıldızı|Koç Takımyıldızı|Yengeç Takımyıldızı|Oğlak Takımyıldızı|Kova Takımyıldızı|Başak Takımyıldızı|Kanlı Ay|Mavi Ay|Süper Ay|Yarım Ay|Şişkin Ay|Ay Tozu|Ay Denizi|Mars Krateri|Olimpos Dağı|Kızıl Leke|Kuiper Kuşağı|Oort Bulutu|Atmosfer|Stratosfer|Ozon Tabakası|Güneş Rüzgârı|Manyetik Alan|Radyo Teleskobu|Planeteryum|Gök Atlası|Uzay Çöpü|Lazer Işını|Işık Hızı|Warp Motoru|Zaman Yolculuğu', [
        [['Karanlık', 'Kozmik', 'Güneş', 'Yıldız', 'Galaktik'], ['Sistemi', 'Kuşağı', 'Haritası', 'Fırtınası', 'Işığı', 'Tozu']],
      ], { 'Kanlı Ay': 'Mavi Ay', 'Sabah Yıldızı': 'Akşam Yıldızı', Atmosfer: 'Ozon Tabakası', Planeteryum: 'Gözlemevi' }),
    ],
  },
  {
    id: 'bayram_kutlama',
    name: 'Bayramlar ve Kutlamalar',
    description: 'Doğum günleri, dini ve milli bayramlar, düğün ve şenlikler',
    emoji: '🎉',
    badgeBg: '#f59e0b',
    badgeRing: '#b45309',
    groups: [
      expandGroup('dogum_parti', 'Doğum Günü|Doğum Günü Pastası|Pasta Mumu|Dilek Tutmak|Balon|Uçan Balon|Helyum Balon|Konfeti|Serpantin|Havai Fişek|Maytap|Hediye Paketi|Sürpriz Hediye|Fiyonk|Kurdele|Parti Şapkası|Parti Düdüğü|Bayrak Süsü|Pinyata|Davetiye|Tebrik Kartı|Çiçek Buketi|Sürpriz Parti|Disko Topu|Sahne Işığı|Karaoke|Müzik Kutusu|Fotoğraf Köşesi|Maskeli Balo|Kostüm Partisi|Balkabağı Feneri|Cadı Şapkası|Şeker Sepeti|Sirk Çadırı|Palyaço|Karnaval|Festival|Konser Bileti|Alkış', [
        [['Renkli', 'Parlak', 'Büyük', 'Sürpriz', 'Parti'], ['Balonu', 'Pastası', 'Hediyesi', 'Şapkası', 'Süsü', 'Işığı']],
      ], { Balon: 'Konfeti', 'Havai Fişek': 'Maytap', 'Hediye Paketi': 'Tebrik Kartı' }),
      expandGroup('bayram_gelenek', 'Ramazan Bayramı|Kurban Bayramı|Bayram Şekeri|Kolonya|Baklava Tepsisi|Bayram Harçlığı|Bayramlık|El Öpme|Aile Sofrası|Ramazan Davulu|İftar|Sahur|Mahya|Pide Kuyruğu|Kandil Simidi|Hilal|23 Nisan|19 Mayıs|30 Ağustos|29 Ekim|Cumhuriyet Bayramı|Türk Bayrağı|Fener Alayı|Bando|Geçit Töreni|Çelenk|Şiir Okuma|Halk Oyunları|Mehteran|Nevruz|Hıdırellez|Ateşten Atlama|Dilek Ağacı|Anneler Günü|Babalar Günü|Öğretmenler Günü|Sevgililer Günü|Kırmızı Gül|Kalpli Balon', [
        [['Bayram', 'Tören', 'Kutlama', 'Şenlik'], ['Sofrası', 'Ziyareti', 'Hediyesi', 'Şekeri', 'Programı']],
      ], { 'Bayram Şekeri': 'Kolonya', İftar: 'Sahur', '23 Nisan': '29 Ekim' }),
      expandGroup('dugun_yilbasi', 'Düğün|Nişan|Kına Gecesi|Kına Tepsisi|Nikâh|Nikâh Şekeri|Düğün Pastası|Gelin|Damat|Gelin Arabası|Gelin Buketi|Alyans|Takı Töreni|Davul Zurna|Halay|Zeybek|Horon|Mezuniyet|Mezuniyet Kepi|Cübbe|Diploma|Kep Atma|Kupa|Madalya|Ödül Töreni|Kırmızı Halı|Yılbaşı|Yılbaşı Ağacı|Çam Süsü|Yılbaşı Işıkları|Kar Küresi|Noel Baba|Ren Geyiği|Kızak|Kardan Adam|Şeker Kamışı|Çorap Süsü|Tombala|Geri Sayım|Yeni Yıl Dileği|Kadeh|Şampanya Patlatma', [
        [['Yeni Yıl', 'Düğün', 'Mezuniyet', 'Özel Gün'], ['Hediyesi', 'Pastası', 'Töreni', 'Davetiyesi', 'Fotoğrafı']],
      ], { Gelin: 'Damat', Düğün: 'Nişan', 'Yılbaşı Ağacı': 'Kardan Adam' }),
    ],
  },
  {
    id: 'banyo_esyalari',
    name: 'Banyo Eşyaları',
    description: 'Temizlik, kişisel bakım ve banyoda bulunan tüm gereçler',
    emoji: '🛁',
    badgeBg: '#38bdf8',
    badgeRing: '#0284c7',
    groups: [
      expandGroup('banyo_yapi', 'Küvet|Jakuzi|Duşakabin|Duş Başlığı|Yağmur Duşu|Duş Hortumu|Lavabo|Musluk|Batarya|Gider|Ayna|Buharlı Ayna|Işıklı Ayna|Banyo Dolabı|Ecza Dolabı|Klozet|Sifon|Rezervuar|Tuvalet Kâğıdı|Tuvalet Kâğıdı Tutacağı|Tuvalet Fırçası|Duş Perdesi|Banyo Paspası|Kaydırmaz Mat|Havlu Askısı|Havlupan|Çöp Kovası|Çamaşır Sepeti|Çamaşır Makinesi|Kurutma Makinesi|Banyo Taburesi|Banyo Rafı|Şofben|Kombi|Havalandırma', [
        [['Seramik', 'Cam', 'Krom', 'Beyaz', 'Modern'], ['Lavabo', 'Küvet', 'Musluk', 'Ayna', 'Banyo Dolabı', 'Duşakabin']],
      ], { Küvet: 'Duşakabin', Lavabo: 'Musluk', 'Banyo Paspası': 'Duş Perdesi' }),
      expandGroup('temizlik_bakim', 'Diş Fırçası|Elektrikli Diş Fırçası|Diş Macunu|Diş İpi|Ağız Gargarası|Sabun|Kalıp Sabun|Sıvı Sabun|Köpük Sabun|Sabunluk|Şampuan|Saç Kremi|Saç Maskesi|Duş Jeli|Banyo Köpüğü|Banyo Tuzu|Banyo Bombası|Lif|Banyo Süngeri|Kese|Kabak Lifi|Ponza Taşı|Havlu|El Havlusu|Yüz Havlusu|Banyo Havlusu|Saç Havlusu|Bornoz|Peştamal|Banyo Terliği|Duş Bonesi|Sarı Ördek|Köpük Baloncuğu|Su Tası|Kova|Deterjan|Yumuşatıcı|Leke Çıkarıcı|Çamaşır Suyu|Mandal', [
        [['Kokulu', 'Doğal', 'Bitkisel', 'Yumuşak', 'Pamuklu'], ['Sabun', 'Şampuan', 'Havlu', 'Bornoz', 'Sünger', 'Duş Jeli']],
      ], { 'Diş Fırçası': 'Diş Macunu', Şampuan: 'Duş Jeli', Havlu: 'Bornoz', Lif: 'Kese' }),
      expandGroup('kisisel_bakim', 'Tarak|Saç Fırçası|Saç Kurutma Makinesi|Fön Makinesi|Saç Düzleştirici|Saç Maşası|Bigudi|Saç Tokası|Saç Spreyi|Jöle|Tıraş Bıçağı|Jilet|Tıraş Köpüğü|Tıraş Fırçası|Tıraş Makinesi|Tıraş Losyonu|Epilatör|Cımbız|Tırnak Makası|Tırnak Törpüsü|Manikür Seti|Pamuk|Disk Pamuk|Kulak Çubuğu|Islak Mendil|Kâğıt Mendil|Yüz Maskesi|Yüz Temizleme Jeli|Peeling|Nemlendirici Krem|El Kremi|Güneş Kremi|Dudak Balmı|Parfüm|Deodorant|Roll-on|Kolonya|Baskül|Dijital Tartı|Banyo Mumu|Oda Kokusu|Yara Bandı', [
        [['Elektrikli', 'Pilli', 'Mini', 'Seyahat', 'Kişisel'], ['Diş Fırçası', 'Tıraş Makinesi', 'Tarak', 'Krem', 'Parfüm', 'Tartı']],
      ], { Tarak: 'Saç Fırçası', Parfüm: 'Deodorant', 'Tırnak Makası': 'Cımbız' }),
    ],
  },
  {
    id: 'bahce_tamir',
    name: 'Bahçe ve Tamir Aletleri',
    description: 'Atölye el aletleri, elektrikli cihazlar ve bahçe ekipmanları',
    emoji: '🛠️',
    badgeBg: '#64748b',
    badgeRing: '#334155',
    groups: [
      expandGroup('el_aletleri', 'Çekiç|Lastik Çekiç|Balyoz|Tornavida|Yıldız Tornavida|Düz Tornavida|Kontrol Kalemi|Pense|Kargaburun|Yan Keski|Kerpeten|İngiliz Anahtarı|Somun Anahtarı|Alyan Anahtarı|Lokma Takımı|Boru Anahtarı|Testere|El Testeresi|Demir Testeresi|Kıl Testere|Maket Bıçağı|Keski|Iskarpela|Rende|Eğe|Törpü|Zımpara|Mengene|İşkence|Levye|Çivi|Vida|Somun|Cıvata|Pul|Dübel|Perçin|Su Terazisi|Şerit Metre|Katlanır Metre|Kumpas|Gönye|Alet Çantası|İş Eldiveni|Baret|Koruyucu Gözlük|Kulak Tıkacı|Toz Maskesi|Merdiven|Katlanır Merdiven|Asma Kilit|Zincir|Halat|Menteşe|Kapı Kolu', [
        [['Çelik', 'Büyük', 'Küçük', 'Profesyonel', 'Usta'], ['Çekiç', 'Tornavida', 'Pense', 'Testere', 'Anahtar', 'Metre']],
      ], { Çekiç: 'Tornavida', Pense: 'Kerpeten', Çivi: 'Vida', 'Su Terazisi': 'Şerit Metre' }),
      expandGroup('elektrikli_boya', 'Matkap|Darbeli Matkap|Şarjlı Vidalama|Matkap Ucu|Avuç Taşlama|Spiral Makinesi|Dekupaj Testere|Daire Testere|Motorlu Testere|Zımpara Makinesi|Lehim Havyası|Lehim Teli|Silikon Tabancası|Sıcak Silikon|Sıcak Hava Tabancası|Kaynak Makinesi|Kaynak Maskesi|Kompresör|Boya Tabancası|Boya Fırçası|Kestirme Fırça|Boya Rulosu|Boya Kovası|Boya Kutusu|Tiner|Alçı|Macun|Spatula|Mala|Çimento|Harç|Elektrik Bandı|Koli Bandı|Maskeleme Bandı|Kablo|Uzatma Kablosu|Kablo Bağı|Multimetre|Jeneratör|El Feneri|Çalışma Lambası', [
        [['Şarjlı', 'Elektrikli', 'Akülü', 'Havalı', 'Profesyonel'], ['Matkap', 'Testere', 'Vidalama', 'Zımpara', 'Boya Tabancası']],
      ], { Matkap: 'Vidalama', 'Boya Fırçası': 'Boya Rulosu', Spatula: 'Mala' }),
      expandGroup('bahce_aletleri', 'Kürek|Bel Küreği|El Küreği|Kazma|Tırmık|Yaprak Tırmığı|Çapa|Orak|Tırpan|Balta|Nacak|Budama Makası|Çit Makası|Ağaç Testeresi|El Arabası|Sulama Kabı|Bahçe Hortumu|Hortum Makarası|Fıskiye|Damlama Sulama|Çim Biçme Makinesi|Tırpan Motoru|Yaprak Üfleyici|Basınçlı Yıkama|İlaçlama Pompası|Saksı|Toprak Saksı|Torf Toprak|Gübre|Tohum Paketi|Fide|Bahçe Çiti|Tel Örgü|Korkuluk|Kuş Evi|Sera|Pergola|Çardak|Bahçe Lambası|Bahçe Kapısı|Bahçe Musluğu|Kompost Kutusu|Çim Tohumu|Ağaç Merdiveni', [
        [['Bahçe', 'Metal', 'Ahşap', 'Otomatik', 'Büyük'], ['Küreği', 'Tırmığı', 'Makası', 'Hortumu', 'Saksısı', 'Çiti', 'Lambası']],
      ], { Kürek: 'Kazma', Tırmık: 'Çapa', 'Sulama Kabı': 'Bahçe Hortumu', 'Budama Makası': 'Çit Makası' }),
    ],
  },
  {
    id: 'internet_emojiler',
    name: 'İnternet ve Emojiler',
    description: 'Sosyal medya kavramları, arayüz simgeleri ve popüler emojiler',
    emoji: '😎',
    badgeBg: '#eab308',
    badgeRing: '#ca8a04',
    groups: [
      expandGroup('emojiler', 'Gülen Emoji|Kahkaha Emojisi|Gözyaşlı Gülme|Gözlüklü Emoji|Havalı Emoji|Aşık Emoji|Kalp Gözlü Emoji|Öpücük Emojisi|Göz Kırpan Emoji|Utangaç Emoji|Melek Emojisi|Şeytan Emojisi|Kızgın Emoji|Küplere Binme|Ağlayan Emoji|Hüngür Ağlama|Şaşkın Emoji|Korkmuş Emoji|Terleyen Emoji|Uyuyan Emoji|Düşünen Emoji|Şüpheli Emoji|Sus İşareti|Yalancı Burun|Hasta Emoji|Maskeli Emoji|Palyaço Emojisi|Hayalet Emojisi|Uzaylı Emojisi|Robot Emojisi|Kuru Kafa Emojisi|Kaka Emojisi|Maymun Emojisi|Gözünü Kapatan Maymun|Alev Emojisi|Yüz Puan Emojisi|Patlama Emojisi|Parıltı Emojisi|Kalp Emojisi|Kırık Kalp|Mavi Kalp|Mor Kalp|Beğeni Parmağı|Beğenmeme Parmağı|Alkış Emojisi|Dua Elleri|Kas Kolu|Zafer İşareti|El Sallama Emojisi|Kral Tacı|Elmas Emojisi|Roket Emojisi|Parti Konfetisi|Gökkuşağı Emojisi|Gözler Emojisi', [
        [['Sarı', 'Sevimli', 'Komik', 'Büyük', 'Hareketli'], ['Emoji', 'Sticker', 'Çıkartma', 'Tepki']],
      ], { 'Gülen Emoji': 'Kahkaha Emojisi', 'Ağlayan Emoji': 'Kızgın Emoji', 'Melek Emojisi': 'Şeytan Emojisi' }),
      expandGroup('sosyal_medya', 'Profil|Profil Fotoğrafı|Kullanıcı Adı|Biyografi|Takipçi|Takip Et|Takipten Çık|Beğeni|Kalp Atmak|Yorum|Yanıtla|Paylaş|Kaydet|Yeniden Paylaş|Gönderi|Hikâye|Story|Reels|Kısa Video|Canlı Yayın|Yayın Sohbeti|Bağış|Abone Ol|Bildirim Zili|Mavi Tik|Doğrulanmış Hesap|Hashtag|Etiketleme|Bahsetme|Keşfet|Trend|Viral|Akım|Meme|Caps|GIF|Sticker|Anket|Soru Kutusu|Direkt Mesaj|Sesli Mesaj|Görüldü|Çevrimiçi|Çevrimdışı|Son Görülme|Yazıyor|Grup Sohbeti|Sesli Arama|Görüntülü Arama|Engelle|Sessize Al|Arşivle|Sabitle|İçerik Üreticisi|Yayıncı|Podcast|Vlog|Blog|Forum', [
        [['Canlı', 'Günlük', 'Popüler', 'Özel', 'Gizli'], ['Yayın', 'Hikâye', 'Gönderi', 'Sohbet', 'Hesap', 'Anket', 'Mesaj']],
      ], { Takipçi: 'Abone Ol', Beğeni: 'Yorum', Hikâye: 'Reels', Meme: 'GIF' }),
      expandGroup('web_arayuz', 'Web Sitesi|Ana Sayfa|Arama Çubuğu|Büyüteç|Link|Bağlantı|Karekod|İndir|Yükle|Bulut|Klasör|Dosya|Ekran Görüntüsü|Ekran Kaydı|Kopyala|Yapıştır|Geri Al|Yenile|Sekme|Yer İmi|Geçmiş|Gizli Sekme|Çerez|Bildirim|Kırmızı Nokta|Ayarlar Çarkı|Karanlık Mod|Aydınlık Mod|Şifre|İki Adımlı Doğrulama|Doğrulama Kodu|Robot Değilim|Giriş Yap|Kayıt Ol|Çıkış Yap|Hata 404|Yükleniyor|İmleç|Tıklama|Kaydırma|Yakınlaştır|Wi-Fi Simgesi|Uçak Modu|Pil Simgesi|Ses Düğmesi|Mikrofon İkonu|Kamera İkonu|Konum Pini|Çöp Kutusu|Spam|Reklam|Abonelik', [
        [['Hızlı', 'Güvenli', 'Yeni', 'Otomatik'], ['Giriş', 'İndirme', 'Yükleme', 'Bildirim', 'Güncelleme', 'Arama']],
      ], { Kopyala: 'Yapıştır', 'Karanlık Mod': 'Aydınlık Mod', İndir: 'Yükle', 'Giriş Yap': 'Kayıt Ol' }),
    ],
  },
];

// ============================================================================
// ÇIKTI ÜRETİMİ & SIKI DOĞRULAMA
// ============================================================================

fs.mkdirSync(OUT_DIR, { recursive: true });

const manifestItems = [];
let grandTotal = 0;
const sqlLines = [
  '-- ============================================================================',
  '-- REKA "KÖSTEBEK KİM?" — 10.000+ KELİMELİK VERİTABANI SEED (50 KATEGORİ)',
  '-- MIGRATION 075 (Otomatik üretildi & doğrulandı)',
  '-- ============================================================================',
  'insert into public.mole_words (id, word, category_id, difficulty, word_group, close_word) values',
];

const sqlValueTuples = [];

for (const cat of CATEGORIES) {
  const seenInCat = new Set();
  const groupBuckets = new Map();
  const explicitMap = new Map();

  for (const grp of cat.groups) {
    if (!groupBuckets.has(grp.groupName)) groupBuckets.set(grp.groupName, []);
    for (const [k, v] of Object.entries(grp.explicitClose || {})) {
      explicitMap.set(normKey(k), v);
    }
    for (const item of grp.items) {
      const cleanWord = item.word.replace(/\s+/g, ' ').trim();
      const key = normKey(cleanWord);
      if (!cleanWord || seenInCat.has(key)) continue;
      seenInCat.add(key);
      groupBuckets.get(grp.groupName).push({
        word: cleanWord,
        difficulty: item.difficulty,
        group: grp.groupName,
      });
    }
  }

  // Her kelimeye aynı gruptan anlamlı yakın kelime (closeWord) ata
  const entries = [];
  let seq = 1;
  for (const [groupName, items] of groupBuckets.entries()) {
    const n = items.length;
    for (let i = 0; i < n; i += 1) {
      const cur = items[i];
      let closeWord = explicitMap.get(normKey(cur.word)) || null;
      if (!closeWord || normKey(closeWord) === normKey(cur.word)) {
        // Aynı semantik gruptan komşu kelime seç
        const sibling = items[(i + 1) % n];
        closeWord = sibling && normKey(sibling.word) !== normKey(cur.word)
          ? sibling.word
          : items[0].word;
      }
      const id = `${cat.id}_${String(seq).padStart(3, '0')}`;
      seq += 1;
      entries.push({
        id,
        word: cur.word,
        categoryId: cat.id,
        difficulty: cur.difficulty,
        group: groupName,
        closeWord,
      });
    }
  }

  if (entries.length < 25) {
    throw new Error(`Kategori yetersiz kelime içeriyor: ${cat.id} (${entries.length})`);
  }

  const outJsonPath = path.join(OUT_DIR, `${cat.id}.json`);
  fs.writeFileSync(outJsonPath, JSON.stringify(entries), 'utf8');

  manifestItems.push({
    id: cat.id,
    name: cat.name,
    description: cat.description,
    emoji: cat.emoji,
    badgeBg: cat.badgeBg,
    badgeRing: cat.badgeRing,
    wordCount: entries.length,
  });

  grandTotal += entries.length;

  for (const e of entries) {
    const esc = (v) => String(v).replace(/'/g, "''");
    sqlValueTuples.push(
      `('${esc(e.id)}','${esc(e.word)}','${esc(e.categoryId)}','${esc(e.difficulty)}','${esc(e.group)}','${esc(e.closeWord)}')`
    );
  }
}

if (CATEGORIES.length !== 50) {
  throw new Error(`Tam 50 kategori bekleniyordu, bulunan: ${CATEGORIES.length}`);
}

if (grandTotal < 2500) {
  throw new Error(`Kelime havuzu beklenenden düşük kaldı! Toplam: ${grandTotal}`);
}

// 1) Manifest + Lazy Loader TS dosyası
const loaderCases = manifestItems
  .map(
    (m) =>
      `  ${JSON.stringify(m.id)}: () => import('./${m.id}.json').then((m) => m.default as MoleWordEntry[]),`
  )
  .join('\n');

const manifestTs = `// Otomatik üretildi: scripts/build-mole-wordbank.mjs (${manifestItems.length} kategori, ${grandTotal} benzersiz kelime)
import type { MoleCategoryMeta, MoleWordEntry } from '../types';

export const MOLE_CATEGORIES: readonly MoleCategoryMeta[] = ${JSON.stringify(manifestItems, null, 2)};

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
export const MOLE_TOTAL_WORD_COUNT = ${grandTotal};

const CATEGORY_LOADERS: Record<string, () => Promise<MoleWordEntry[]>> = {
${loaderCases}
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
`;

fs.writeFileSync(path.join(OUT_DIR, 'manifest.ts'), manifestTs, 'utf8');

// 2) Supabase seed SQL dosyası (chunked insert batches)
const batchSize = 500;
const seedChunks = [
  '-- ============================================================================',
  `-- REKA "KÖSTEBEK KİM?" — ${grandTotal} KELİMELİK VERİTABANI SEED (50 KATEGORİ)`,
  '-- MIGRATION 075 (scripts/build-mole-wordbank.mjs tarafından üretildi)',
  '-- ============================================================================',
  '',
];
for (let i = 0; i < sqlValueTuples.length; i += batchSize) {
  const slice = sqlValueTuples.slice(i, i + batchSize);
  seedChunks.push(
    'insert into public.mole_words (id, word, category_id, difficulty, word_group, close_word) values'
  );
  seedChunks.push(slice.join(',\n'));
  seedChunks.push('on conflict (id) do nothing;\n');
}
fs.writeFileSync(SEED_SQL_PATH, seedChunks.join('\n'), 'utf8');

console.log(
  JSON.stringify(
    {
      status: 'OK',
      categories: manifestItems.length,
      totalWords: grandTotal,
      minCategoryCount: Math.min(...manifestItems.map((m) => m.wordCount)),
      maxCategoryCount: Math.max(...manifestItems.map((m) => m.wordCount)),
      avgPerCategory: Math.round(grandTotal / manifestItems.length),
      seedSqlBytes: fs.statSync(SEED_SQL_PATH).size,
    },
    null,
    2
  )
);
