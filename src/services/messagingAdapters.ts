import type { ChatThemeDef, ChatThemeId, NoteMusicTrack } from '../types/messaging';

/**
 * Mecnun paletine bağlı sohbet temaları (mor/siyah yerine buz, sis, gök ve çelik tonları).
 */
export const CHAT_THEMES: Record<ChatThemeId, ChatThemeDef> = {
  mecnun_buz: {
    id: 'mecnun_buz',
    label: 'Ana Tema',
    description: 'Uygulamanın ilk hâli · Mecnun buz beyazı ve buzul mavisi balonlar',
    canvasBg: '#F4F8FA',
    outgoingBg: '#D9F1F7',
    outgoingText: '#2A3944',
    incomingBg: '#FFFFFF',
    incomingText: '#3A4A55',
    accent: '#5F6D78',
    badge: 'Varsayılan',
  },
  antik_harita: {
    id: 'antik_harita',
    label: 'Antik Harita',
    description: 'Eskitilmiş parşömen harita, kırmızı balmumu mühürlü mektup balonları ve antika ahşap barlar',
    canvasBg: '#D7B98A',
    outgoingBg: 'linear-gradient(155deg, #F4E1BA 0%, #E7C992 52%, #DAB374 100%)',
    outgoingText: '#2B170A',
    incomingBg: 'linear-gradient(155deg, #4B2E1A 0%, #341E10 58%, #251308 100%)',
    incomingText: '#F5E3C2',
    accent: '#C89B54',
    artworkUrl: '/themes/antik-harita-bg.jpg',
    badge: 'Özel',
  },
  kanli_ay_dehseti: {
    id: 'kanli_ay_dehseti',
    label: 'Kanlı Ay Dehşeti',
    description: 'Kanlı dolunay altında gotik kale, kadife kızıl ve obsidyen gece balonları, yarasa armalı barlar',
    canvasBg: '#120809',
    outgoingBg: 'linear-gradient(155deg, #521319 0%, #3C0C11 56%, #29070B 100%)',
    outgoingText: '#F2DFD7',
    incomingBg: 'linear-gradient(155deg, #160E0F 0%, #0E0909 60%, #090606 100%)',
    incomingText: '#EFE0D9',
    accent: '#9E484B',
    artworkUrl: '/themes/kanli-ay-bg.jpg',
    badge: 'Özel',
  },
  kuzey_isiklari: {
    id: 'kuzey_isiklari',
    label: 'Kuzey Işıkları',
    description: 'Aurora ışıkları altında saydam neon cam balonlar, zümrüt-turkuaz ve mor gece parıltısı',
    canvasBg: '#081026',
    outgoingBg: 'linear-gradient(115deg, rgba(22, 198, 122, 0.68) 0%, rgba(15, 140, 134, 0.62) 55%, rgba(12, 93, 128, 0.64) 100%)',
    outgoingText: '#FFFFFF',
    incomingBg: 'linear-gradient(135deg, rgba(30, 18, 62, 0.68) 0%, rgba(14, 18, 52, 0.64) 58%, rgba(26, 18, 68, 0.70) 100%)',
    incomingText: '#F7F5FF',
    accent: '#42F5C8',
    artworkUrl: '/themes/kuzey-isiklari-bg.jpg',
    badge: 'Özel',
  },
  yilan: {
    id: 'yilan',
    label: 'Yılan',
    description: 'Gotik zümrüt mahzen, gümüş işlemeli zümrüt mücevherli balonlar ve köşelerde oyma yılanlar',
    canvasBg: '#040B08',
    outgoingBg: 'linear-gradient(155deg, #092E1F 0%, #062116 56%, #04160E 100%)',
    outgoingText: '#E6EFEA',
    incomingBg: 'linear-gradient(155deg, #0D1411 0%, #090E0C 60%, #060908 100%)',
    incomingText: '#E8F0EC',
    accent: '#28E09C',
    artworkUrl: '/themes/yilan-bg.jpg',
    badge: 'Özel',
  },
  neon_sehri: {
    id: 'neon_sehri',
    label: 'Neon Şehri',
    description: 'Siberpunk gece gökdelenleri, camgöbeği-sarı ve magenta neon kenarlı saydam cam balonlar',
    canvasBg: '#0B1324',
    outgoingBg: 'linear-gradient(115deg, rgba(16, 38, 58, 0.78) 0%, rgba(18, 28, 48, 0.74) 60%, rgba(28, 34, 44, 0.76) 100%)',
    outgoingText: '#F0FAFF',
    incomingBg: 'linear-gradient(135deg, rgba(32, 16, 48, 0.78) 0%, rgba(18, 12, 34, 0.74) 60%, rgba(30, 14, 46, 0.78) 100%)',
    incomingText: '#F7EEFF',
    accent: '#00F0FF',
    artworkUrl: '/themes/neon-sehri-bg.jpg',
    badge: 'Özel',
  },
  oyunbaz: {
    id: 'oyunbaz',
    label: 'Oyunbaz',
    description: 'Sisli kara tiyatro maskeleri, kor kırmızısı parlayan füme cam balonlar ve gizemli gece',
    canvasBg: '#0F1010',
    outgoingBg: 'linear-gradient(155deg, rgba(54, 49, 49, 0.84) 0%, rgba(32, 29, 30, 0.86) 58%, rgba(22, 18, 19, 0.88) 100%)',
    outgoingText: '#F0F0F2',
    incomingBg: 'linear-gradient(160deg, rgba(20, 20, 22, 0.90) 0%, rgba(13, 13, 14, 0.92) 65%, rgba(18, 12, 11, 0.92) 100%)',
    incomingText: '#F0F0F2',
    accent: '#E84D31',
    artworkUrl: '/themes/oyunbaz-bg.jpg',
    badge: 'Özel',
  },
  gece_tozu: {
    id: 'gece_tozu',
    label: 'Gece Tozu',
    description: 'Ay ışığında parlayan safir gece çiçekleri, saydam buzlu safir ve lacivert cam balonlar',
    canvasBg: '#041428',
    outgoingBg: 'linear-gradient(145deg, rgba(44, 102, 166, 0.68) 0%, rgba(28, 78, 138, 0.64) 55%, rgba(18, 64, 122, 0.68) 100%)',
    outgoingText: '#F7FBFF',
    incomingBg: 'linear-gradient(155deg, rgba(8, 22, 42, 0.78) 0%, rgba(5, 16, 32, 0.82) 62%, rgba(7, 20, 38, 0.82) 100%)',
    incomingText: '#F2F7FC',
    accent: '#6EC0FF',
    artworkUrl: '/themes/gece-tozu-bg.jpg',
    badge: 'Özel',
  },
  gece_vakti: {
    id: 'gece_vakti',
    label: 'Gece Vakti',
    description: 'Mor hilal ve yıldızlı gece bulutları, yumuşak lavanta buzlu cam ve derin gece balonları',
    canvasBg: '#090715',
    outgoingBg: 'linear-gradient(155deg, rgba(68, 60, 94, 0.84) 0%, rgba(54, 48, 80, 0.86) 60%, rgba(44, 39, 68, 0.88) 100%)',
    outgoingText: '#EFEBF8',
    incomingBg: 'linear-gradient(155deg, rgba(13, 10, 22, 0.90) 0%, rgba(9, 7, 16, 0.93) 65%, rgba(7, 6, 13, 0.94) 100%)',
    incomingText: '#EAE6F4',
    accent: '#A492D4',
    artworkUrl: '/themes/gece-vakti-bg.jpg',
    badge: 'Özel',
  },
  sonsuzluk: {
    id: 'sonsuzluk',
    label: 'Sonsuzluk',
    description: 'Kozmik safir göz ve sonsuzluk boşluğu, elektrik camgöbeği saydam cam ve lavanta-siyah balonlar',
    canvasBg: '#060B1A',
    outgoingBg: 'linear-gradient(135deg, rgba(16, 48, 90, 0.64) 0%, rgba(18, 42, 82, 0.58) 55%, rgba(12, 54, 98, 0.64) 100%)',
    outgoingText: '#F4FAFF',
    incomingBg: 'linear-gradient(155deg, rgba(10, 10, 20, 0.86) 0%, rgba(6, 6, 14, 0.90) 62%, rgba(12, 9, 24, 0.90) 100%)',
    incomingText: '#F4F2FF',
    accent: '#4AE6FF',
    artworkUrl: '/themes/sonsuzluk-bg.jpg',
    badge: 'Özel',
  },
  viking: {
    id: 'viking',
    label: 'Viking',
    description: 'Fırtınalı fiyortlar, kuzgun ve rün taşı, buzlu çelik-gri cam ve derin obsidyen balonlar',
    canvasBg: '#0B0D10',
    outgoingBg: 'linear-gradient(155deg, rgba(78, 88, 100, 0.84) 0%, rgba(68, 77, 89, 0.86) 60%, rgba(56, 64, 75, 0.88) 100%)',
    outgoingText: '#EEF1F5',
    incomingBg: 'linear-gradient(155deg, rgba(19, 22, 26, 0.90) 0%, rgba(14, 16, 20, 0.92) 65%, rgba(10, 12, 15, 0.94) 100%)',
    incomingText: '#E6EAEF',
    accent: '#9DAAB8',
    artworkUrl: '/themes/viking-bg.jpg',
    badge: 'Özel',
  },
  kontrol: {
    id: 'kontrol',
    label: 'Kontrol',
    description: 'Alacakaranlık harabeleri üzerinde kehribar gözler, gül-erik buzlu cam ve koyu dumanlı balonlar',
    canvasBg: '#191322',
    outgoingBg: 'linear-gradient(155deg, rgba(132, 92, 114, 0.78) 0%, rgba(108, 76, 102, 0.82) 58%, rgba(88, 62, 90, 0.86) 100%)',
    outgoingText: '#FBF2F4',
    incomingBg: 'linear-gradient(155deg, rgba(36, 28, 46, 0.88) 0%, rgba(26, 21, 35, 0.91) 64%, rgba(20, 17, 29, 0.94) 100%)',
    incomingText: '#F3E9EC',
    accent: '#E8A87C',
    artworkUrl: '/themes/kontrol-bg.jpg',
    badge: 'Özel',
  },
  gun_batimi: {
    id: 'gun_batimi',
    label: 'Gün Batımı',
    description: 'Altın ufukta batan güneş ve mercan gökyüzü, sıcak kehribar cam ve koyu maun balonlar',
    canvasBg: '#55282D',
    outgoingBg: 'linear-gradient(155deg, rgba(168, 84, 48, 0.60) 0%, rgba(152, 70, 38, 0.64) 58%, rgba(136, 58, 30, 0.68) 100%)',
    outgoingText: '#FFF7F0',
    incomingBg: 'linear-gradient(155deg, rgba(82, 36, 30, 0.88) 0%, rgba(66, 27, 21, 0.91) 64%, rgba(54, 21, 16, 0.94) 100%)',
    incomingText: '#FFF4EB',
    accent: '#FFAF68',
    artworkUrl: '/themes/gun-batimi-bg.jpg',
    badge: 'Özel',
  },
  parca: {
    id: 'parca',
    label: 'Parça',
    description: 'Mürekkep sıçramalı siyah-beyaz çizgi roman boşluğu, camgöbeği-magenta glitch hatlı beyaz ve simsiyah balonlar',
    canvasBg: '#08080A',
    outgoingBg: '#F3F3F3',
    outgoingText: '#0B0B0E',
    incomingBg: '#0C0C0F',
    incomingText: '#FFFFFF',
    accent: '#00F0FF',
    artworkUrl: '/themes/parca-bg.jpg',
    badge: 'Özel',
  },
  ozgurluk: {
    id: 'ozgurluk',
    label: 'Özgürlük',
    description: 'Altın kum saati ve yırtık parşömenli siyah kadife, yaldızlı parşömen ve altın yıldızlı obsidyen balonlar',
    canvasBg: '#0E0C0A',
    outgoingBg: 'linear-gradient(155deg, #EFE3CF 0%, #E5D4BA 56%, #D9C3A3 100%)',
    outgoingText: '#17110B',
    incomingBg: 'linear-gradient(155deg, #161411 0%, #0E0D0B 60%, #090807 100%)',
    incomingText: '#F4E7CF',
    accent: '#D6B172',
    artworkUrl: '/themes/ozgurluk-bg.jpg',
    badge: 'Özel',
  },
  direnis: {
    id: 'direnis',
    label: 'Direniş',
    description: 'Gotik bakır-gül kemerli siyah vitray, 8 köşeli pusula yıldızı ve sıcak bronz ışımalı obsidyen balonlar',
    canvasBg: '#090808',
    outgoingBg: 'linear-gradient(180deg, rgba(66, 42, 33, 0.92) 0%, rgba(25, 19, 17, 0.94) 34%, rgba(20, 16, 14, 0.95) 68%, rgba(56, 36, 28, 0.92) 100%)',
    outgoingText: '#F5E8DF',
    incomingBg: 'linear-gradient(180deg, rgba(18, 14, 13, 0.95) 0%, rgba(11, 9, 9, 0.97) 58%, rgba(9, 7, 7, 0.98) 100%)',
    incomingText: '#F0E2D8',
    accent: '#D9A68D',
    artworkUrl: '/themes/direnis-bg.jpg',
    badge: 'Özel',
  },
  cennet_parlakligi: {
    id: 'cennet_parlakligi',
    label: 'Cennet Parlaklığı',
    description: 'Altın güneş ışınlı gökyüzü kemerleri ve melek kanatları, inci-altın krem ve gök mavisi cam balonlar',
    canvasBg: '#DCEAF8',
    outgoingBg: 'linear-gradient(155deg, rgba(255, 252, 245, 0.88) 0%, rgba(250, 242, 228, 0.84) 56%, rgba(246, 236, 218, 0.86) 100%)',
    outgoingText: '#231C15',
    incomingBg: 'linear-gradient(155deg, rgba(230, 240, 252, 0.86) 0%, rgba(214, 229, 246, 0.82) 58%, rgba(203, 221, 243, 0.85) 100%)',
    incomingText: '#1E2430',
    accent: '#D4AE66',
    artworkUrl: '/themes/cennet-parlakligi-bg.jpg',
    badge: 'Özel',
  },
  yanlis_son: {
    id: 'yanlis_son',
    label: 'Yanlış Son',
    description: 'Mor boşlukta süzülen taş adalar ve ametist kristaller, zümrüt-mor taş ve yontulmuş obsidyen balonlar',
    canvasBg: '#160D18',
    outgoingBg: 'linear-gradient(155deg, #344947 0%, #2B3E3D 58%, #243534 100%)',
    outgoingText: '#F0ECE3',
    incomingBg: 'linear-gradient(155deg, #271A27 0%, #1D131F 58%, #150D17 100%)',
    incomingText: '#F1ECE4',
    accent: '#6BA99B',
    artworkUrl: '/themes/yanlis-son-bg.jpg',
    badge: 'Özel',
  },
  sakin_gece: {
    id: 'sakin_gece',
    label: 'Sakin Gece',
    description: 'Ay ışıklı pencere ve uyuyan kediler, dumanlı arduvaz-gece cam ve derin gece siyahı balonlar',
    canvasBg: '#141318',
    outgoingBg: 'linear-gradient(155deg, rgba(82, 84, 96, 0.86) 0%, rgba(74, 76, 88, 0.88) 58%, rgba(66, 68, 80, 0.90) 100%)',
    outgoingText: '#F0EFF4',
    incomingBg: 'linear-gradient(155deg, rgba(16, 15, 19, 0.90) 0%, rgba(13, 13, 15, 0.93) 64%, rgba(10, 10, 13, 0.95) 100%)',
    incomingText: '#EAE9F0',
    accent: '#9896AA',
    artworkUrl: '/themes/sakin-gece-bg.jpg',
    badge: 'Özel',
  },
  paramparca: {
    id: 'paramparca',
    label: 'Paramparça',
    description: 'Kızıl-gül ışıkla kırılmış füme cam parçaları, koyu bordo cam ve karanlık obsidyen balonlar',
    canvasBg: '#150E11',
    outgoingBg: 'linear-gradient(155deg, rgba(54, 14, 24, 0.78) 0%, rgba(42, 10, 18, 0.82) 58%, rgba(34, 8, 15, 0.86) 100%)',
    outgoingText: '#F3E4E7',
    incomingBg: 'linear-gradient(155deg, rgba(18, 13, 16, 0.88) 0%, rgba(12, 9, 12, 0.91) 64%, rgba(9, 7, 10, 0.94) 100%)',
    incomingText: '#ECE6E8',
    accent: '#C98C96',
    artworkUrl: '/themes/paramparca-bg.jpg',
    badge: 'Özel',
  },
  yin_yang: {
    id: 'yin_yang',
    label: 'Yin Yang',
    description: 'Siyah-beyaz duman ve ince altın yörünge dengesi, saten inci-beyaz ve mat obsidyen balonlar',
    canvasBg: '#121214',
    outgoingBg: 'linear-gradient(160deg, rgba(246, 246, 248, 0.94) 0%, rgba(230, 230, 234, 0.92) 56%, rgba(212, 212, 216, 0.94) 100%)',
    outgoingText: '#0F0F12',
    incomingBg: 'linear-gradient(160deg, rgba(27, 28, 30, 0.88) 0%, rgba(16, 16, 18, 0.92) 58%, rgba(10, 10, 12, 0.95) 100%)',
    incomingText: '#F5F5F7',
    accent: '#E2D2B4',
    artworkUrl: '/themes/yin-yang-bg.jpg',
    badge: 'Özel',
  },
  kitsune: {
    id: 'kitsune',
    label: 'Kitsune',
    description: 'Hasat dolunayında dokuz kuyruklu tilki ve Torii kapısı, çiçekli Japon kâğıdı ve koyu lake balonlar',
    canvasBg: '#190E0A',
    outgoingBg: 'linear-gradient(155deg, #F9ECDC 0%, #F1D9BE 56%, #E5C39F 100%)',
    outgoingText: '#1B1008',
    incomingBg: 'linear-gradient(155deg, rgba(48, 22, 11, 0.90) 0%, rgba(32, 14, 7, 0.93) 62%, rgba(22, 9, 5, 0.96) 100%)',
    incomingText: '#FBF0E4',
    accent: '#E57A34',
    artworkUrl: '/themes/kitsune-bg.jpg',
    badge: 'Özel',
  },
  okyanus: {
    id: 'okyanus',
    label: 'Okyanus',
    description: 'Güneş ışınlarının süzüldüğü derin mavi su altı, yarı saydam turkuaz cam ve abisal lacivert balonlar',
    canvasBg: '#092B42',
    outgoingBg: 'linear-gradient(155deg, rgba(24, 96, 124, 0.56) 0%, rgba(15, 72, 98, 0.62) 56%, rgba(10, 56, 82, 0.68) 100%)',
    outgoingText: '#E8F7FC',
    incomingBg: 'linear-gradient(155deg, rgba(7, 34, 58, 0.82) 0%, rgba(4, 24, 46, 0.87) 62%, rgba(2, 18, 38, 0.91) 100%)',
    incomingText: '#EDF8FD',
    accent: '#67C0DE',
    artworkUrl: '/themes/okyanus-bg.jpg',
    badge: 'Özel',
  },
  backrooms: {
    id: 'backrooms',
    label: 'Backrooms',
    description: 'Level 0 floresan sarı koridorları, yarı saydam amber cam ve ışıldayan kenarlı karanlık balonlar',
    canvasBg: '#161002',
    outgoingBg: 'linear-gradient(155deg, rgba(84, 68, 16, 0.58) 0%, rgba(68, 53, 12, 0.64) 56%, rgba(52, 40, 8, 0.70) 100%)',
    outgoingText: '#F8F3DF',
    incomingBg: 'linear-gradient(160deg, rgba(24, 18, 2, 0.86) 0%, rgba(16, 12, 1, 0.91) 60%, rgba(11, 8, 0, 0.95) 100%)',
    incomingText: '#F5EFDC',
    accent: '#C3B16F',
    artworkUrl: '/themes/backrooms-bg.jpg',
    badge: 'Özel',
  },
  hello_kity_aski: {
    id: 'hello_kity_aski',
    label: 'Hello Kity Aşkı',
    description: 'Yağmurlu pencerede sakura ve ekose pembe oda, fiyonklu krem pembe ve ahududu balonlar',
    canvasBg: '#A95D6A',
    outgoingBg: 'linear-gradient(155deg, rgba(246, 214, 219, 0.94) 0%, rgba(241, 200, 204, 0.94) 55%, rgba(235, 187, 194, 0.95) 100%)',
    outgoingText: '#481E2A',
    incomingBg: 'linear-gradient(155deg, rgba(169, 80, 99, 0.92) 0%, rgba(156, 68, 88, 0.93) 56%, rgba(143, 58, 78, 0.95) 100%)',
    incomingText: '#FFF7F9',
    accent: '#D0798A',
    artworkUrl: '/themes/hello-kity-aski-bg.jpg',
    badge: 'Özel',
  },
  buzul_parcaciklar: {
    id: 'buzul_parcaciklar',
    label: 'Buzul Parçacıklar',
    description: 'Donmuş camda buz kristalleri, kar taneli buğulu cam ve kuzey gecesi lacivert balonlar',
    canvasBg: '#081523',
    outgoingBg: 'linear-gradient(160deg, rgba(34, 62, 88, 0.72) 0%, rgba(20, 42, 64, 0.76) 52%, rgba(30, 56, 82, 0.78) 100%)',
    outgoingText: '#F3F9FF',
    incomingBg: 'linear-gradient(160deg, rgba(8, 22, 36, 0.86) 0%, rgba(5, 16, 28, 0.90) 58%, rgba(8, 20, 34, 0.88) 100%)',
    incomingText: '#EDF6FD',
    accent: '#B8DCF6',
    artworkUrl: '/themes/buzul-parcaciklar-bg.jpg',
    badge: 'Özel',
  },
  tutulma: {
    id: 'tutulma',
    label: 'Tutulma',
    description: 'Dağ zirveleri üzerinde altın koronalı güneş tutulması, bronz çerçeveli ve obsidyen balonlar',
    canvasBg: '#0E0F12',
    outgoingBg: 'linear-gradient(155deg, rgba(46, 30, 14, 0.80) 0%, rgba(35, 22, 10, 0.84) 56%, rgba(28, 18, 8, 0.88) 100%)',
    outgoingText: '#F5EEE5',
    incomingBg: 'linear-gradient(160deg, rgba(16, 15, 16, 0.86) 0%, rgba(11, 11, 13, 0.90) 60%, rgba(8, 9, 12, 0.94) 100%)',
    incomingText: '#F1EBE3',
    accent: '#E4B06A',
    artworkUrl: '/themes/tutulma-bg.jpg',
    badge: 'Özel',
  },
  yanan_ferman: {
    id: 'yanan_ferman',
    label: 'Yanan Ferman',
    description: 'Alevler içindeki kadim kale ve kızıl sancaklar, kor kızılı bakır çerçeveli ve kömür karası balonlar',
    canvasBg: '#120402',
    outgoingBg: 'linear-gradient(155deg, rgba(108, 26, 12, 0.80) 0%, rgba(92, 20, 9, 0.84) 56%, rgba(74, 15, 7, 0.88) 100%)',
    outgoingText: '#F7EBE3',
    incomingBg: 'linear-gradient(160deg, rgba(19, 6, 3, 0.86) 0%, rgba(13, 3, 1, 0.90) 58%, rgba(10, 2, 1, 0.94) 100%)',
    incomingText: '#F4E7DF',
    accent: '#D95B2B',
    artworkUrl: '/themes/yanan-ferman-bg.jpg',
    badge: 'Özel',
  },
  mahkumiyet: {
    id: 'mahkumiyet',
    label: 'Mahkumiyet',
    description: 'Demir parmaklıklar ve loş hücre ışığı, fırçalanmış çelik çerçeveli kurşuni ve zifiri demir balonlar',
    canvasBg: '#0D0D0D',
    outgoingBg: 'linear-gradient(180deg, rgba(66, 68, 67, 0.84) 0%, rgba(34, 35, 34, 0.88) 18%, rgba(26, 27, 26, 0.90) 68%, rgba(20, 20, 19, 0.93) 100%)',
    outgoingText: '#E8E8E4',
    incomingBg: 'linear-gradient(180deg, rgba(24, 24, 24, 0.88) 0%, rgba(12, 12, 12, 0.92) 32%, rgba(9, 9, 9, 0.95) 100%)',
    incomingText: '#E5E5E1',
    accent: '#B4B6B2',
    artworkUrl: '/themes/mahkumiyet-bg.jpg',
    badge: 'Özel',
  },
  mezuniyet: {
    id: 'mezuniyet',
    label: 'Mezuniyet',
    description: 'Lavanta gökyüzünde havalanan kepler ve mor salkımlar, beyaz çerçeveli lila cam ve koyu erik balonlar',
    canvasBg: '#372442',
    outgoingBg: 'linear-gradient(155deg, rgba(164, 126, 200, 0.80) 0%, rgba(154, 114, 190, 0.84) 56%, rgba(142, 102, 178, 0.88) 100%)',
    outgoingText: '#FFFFFF',
    incomingBg: 'linear-gradient(160deg, rgba(67, 46, 79, 0.90) 0%, rgba(56, 38, 67, 0.93) 60%, rgba(46, 30, 56, 0.95) 100%)',
    incomingText: '#F8F3FC',
    accent: '#B487D8',
    artworkUrl: '/themes/mezuniyet-bg.jpg',
    badge: 'Özel',
  },
  sarmasik: {
    id: 'sarmasik',
    label: 'Sarmaşık',
    description: 'Güneş sızan taş pencere ve canlı sarmaşıklar, adaçayı çerçeveli yosun cam ve derin orman balonları',
    canvasBg: '#12160E',
    outgoingBg: 'linear-gradient(155deg, rgba(64, 77, 54, 0.86) 0%, rgba(57, 69, 47, 0.89) 56%, rgba(48, 59, 40, 0.92) 100%)',
    outgoingText: '#EFF4EA',
    incomingBg: 'linear-gradient(160deg, rgba(22, 25, 15, 0.88) 0%, rgba(18, 21, 13, 0.92) 58%, rgba(14, 17, 10, 0.95) 100%)',
    incomingText: '#EDF2E8',
    accent: '#7D9964',
    artworkUrl: '/themes/sarmasik-bg.jpg',
    badge: 'Özel',
  },
  petek: {
    id: 'petek',
    label: 'Petek',
    description: 'Altın damlayan bal petekleri, beyaz çiçekler ve arılar, bal kehribarı altın çerçeveli ve koyu espresso balonlar',
    canvasBg: '#140B02',
    outgoingBg: 'linear-gradient(155deg, rgba(84, 52, 12, 0.80) 0%, rgba(68, 40, 6, 0.85) 56%, rgba(52, 30, 4, 0.90) 100%)',
    outgoingText: '#FFFBF0',
    incomingBg: 'linear-gradient(160deg, rgba(24, 15, 3, 0.86) 0%, rgba(19, 12, 2, 0.90) 58%, rgba(14, 9, 1, 0.94) 100%)',
    incomingText: '#FAF2E2',
    accent: '#E0A032',
    artworkUrl: '/themes/petek-bg.jpg',
    badge: 'Özel',
  },
  korsan: {
    id: 'korsan',
    label: 'Korsan',
    description: 'Kanlı ay altında korsan gemisi ve hazine güvertesi, eskitilmiş parşömen ve korsan kızılı balonlar, halat-çapa çubuğu',
    canvasBg: '#160704',
    outgoingBg: 'linear-gradient(155deg, #B1A08C 0%, #A08B76 54%, #8B7560 100%)',
    outgoingText: '#1A110A',
    incomingBg: 'linear-gradient(155deg, #350B08 0%, #220605 56%, #170403 100%)',
    incomingText: '#F2E5CF',
    accent: '#C99B58',
    artworkUrl: '/themes/korsan-bg.jpg',
    badge: 'Özel',
  },
  kahve: {
    id: 'kahve',
    label: 'Kahve',
    description: 'Sıcak kahve dükkânı atmosferi, botanik yapraklı espresso üst bar, krem latte ve koyu kahve balonlar',
    canvasBg: '#2E1409',
    outgoingBg: 'linear-gradient(155deg, #F3D7B6 0%, #E7C294 56%, #D9AE7E 100%)',
    outgoingText: '#291308',
    incomingBg: 'linear-gradient(155deg, rgba(62, 27, 15, 0.92) 0%, rgba(52, 22, 12, 0.94) 58%, rgba(42, 18, 9, 0.96) 100%)',
    incomingText: '#F5E6D2',
    accent: '#C99660',
    artworkUrl: '/themes/kahve-bg.jpg',
    badge: 'Özel',
  },
  mercan: {
    id: 'mercan',
    label: 'Mercan',
    description: 'Güneş ışınlı derin mercan resifi, ışıldayan turkuaz cam ve mercan kızılı balonlar, resif çerçeveli bar',
    canvasBg: '#041C2C',
    outgoingBg: 'linear-gradient(155deg, rgba(10, 108, 128, 0.76) 0%, rgba(7, 84, 104, 0.80) 56%, rgba(5, 68, 86, 0.84) 100%)',
    outgoingText: '#F2FDFF',
    incomingBg: 'linear-gradient(155deg, rgba(104, 52, 54, 0.78) 0%, rgba(84, 41, 44, 0.82) 56%, rgba(68, 33, 36, 0.86) 100%)',
    incomingText: '#FFF4F2',
    accent: '#4BE8FA',
    artworkUrl: '/themes/mercan-bg.jpg',
    badge: 'Özel',
  },
  misir: {
    id: 'misir',
    label: 'Mısır',
    description: 'Gün batımında piramitler ve Nil kıyısı, kanatlı skarabe üst bar, antik altın ve obsidyen balonlar',
    canvasBg: '#160E07',
    outgoingBg: 'linear-gradient(155deg, rgba(112, 82, 38, 0.78) 0%, rgba(92, 66, 30, 0.82) 56%, rgba(74, 52, 24, 0.86) 100%)',
    outgoingText: '#FFF6E4',
    incomingBg: 'linear-gradient(155deg, rgba(24, 17, 11, 0.90) 0%, rgba(16, 11, 7, 0.93) 58%, rgba(12, 8, 5, 0.96) 100%)',
    incomingText: '#F5E8D0',
    accent: '#E4BA72',
    artworkUrl: '/themes/misir-bg.jpg',
    badge: 'Özel',
  },
  kizil_ejder: {
    id: 'kizil_ejder',
    label: 'Kızıl Ejder',
    description: 'Altın bulutlar arasında kızıl ejder, imparatorluk kırmızısı altın işlemeli ve dumanlı obsidyen balonlar',
    canvasBg: '#100C0C',
    outgoingBg: 'linear-gradient(155deg, rgba(132, 22, 20, 0.92) 0%, rgba(114, 17, 16, 0.94) 56%, rgba(92, 13, 13, 0.96) 100%)',
    outgoingText: '#FFF6EE',
    incomingBg: 'linear-gradient(180deg, rgba(24, 21, 20, 0.90) 0%, rgba(36, 23, 21, 0.92) 64%, rgba(62, 26, 22, 0.90) 100%)',
    incomingText: '#F5ECE4',
    accent: '#DFB170',
    artworkUrl: '/themes/kizil-ejder-bg.jpg',
    badge: 'Özel',
  },
  yeni_yil: {
    id: 'yeni_yil',
    label: 'Yeni Yıl',
    description: 'Karlı kış penceresi, çam çelenkli üst bar, buzlu kakao cam ve kar örtülü yılbaşı bordo balonlar',
    canvasBg: '#1C0908',
    outgoingBg: 'linear-gradient(155deg, rgba(102, 82, 74, 0.78) 0%, rgba(90, 72, 66, 0.82) 56%, rgba(78, 62, 58, 0.86) 100%)',
    outgoingText: '#FFFAF4',
    incomingBg: 'linear-gradient(155deg, rgba(56, 15, 13, 0.92) 0%, rgba(44, 11, 10, 0.94) 58%, rgba(34, 8, 8, 0.96) 100%)',
    incomingText: '#FFF5EE',
    accent: '#D8B496',
    artworkUrl: '/themes/yeni-yil-bg.jpg',
    badge: 'Özel',
  },
  hayal: {
    id: 'hayal',
    label: 'Hayal',
    description: 'Pastel pembe bulutlar, fiyonklu dantel üst bar, nane yeşili ve yumuşak lavanta rüya balonları',
    canvasBg: '#FDE6F7',
    outgoingBg: 'linear-gradient(155deg, #DFF0E4 0%, #D7ECDF 56%, #CFE6D8 100%)',
    outgoingText: '#3F3A44',
    incomingBg: 'linear-gradient(155deg, #B694B4 0%, #AA88A9 58%, #9F7D9F 100%)',
    incomingText: '#FFFFFF',
    accent: '#B088B0',
    artworkUrl: '/themes/hayal-bg.jpg',
    badge: 'Özel',
  },
  uzak_uzay: {
    id: 'uzak_uzay',
    label: 'Uzak Uzay',
    description: 'Altın yığılma diskli kara delik ve derin galaksi, buzlu kozmik cam ve olay ufku obsidyen balonlar',
    canvasBg: '#09080E',
    outgoingBg: 'linear-gradient(155deg, rgba(58, 56, 78, 0.72) 0%, rgba(50, 48, 70, 0.76) 56%, rgba(44, 42, 64, 0.80) 100%)',
    outgoingText: '#F7F4FC',
    incomingBg: 'linear-gradient(155deg, rgba(16, 15, 22, 0.86) 0%, rgba(12, 11, 18, 0.90) 58%, rgba(10, 9, 15, 0.94) 100%)',
    incomingText: '#F5F2FC',
    accent: '#E0C4A4',
    artworkUrl: '/themes/uzak-uzay-bg.jpg',
    badge: 'Özel',
  },
  uzak_galaksi: {
    id: 'uzak_galaksi',
    label: 'Uzak Galaksi',
    description: 'Süpernova yıldız patlaması, mavi-altın çift tonlu parlayan kozmik cam ve derin uzay balonları',
    canvasBg: '#090B14',
    outgoingBg: 'linear-gradient(155deg, rgba(30, 42, 58, 0.80) 0%, rgba(25, 34, 48, 0.84) 56%, rgba(30, 32, 46, 0.88) 100%)',
    outgoingText: '#F4F8FF',
    incomingBg: 'linear-gradient(155deg, rgba(16, 22, 32, 0.88) 0%, rgba(12, 16, 26, 0.92) 58%, rgba(14, 15, 24, 0.95) 100%)',
    incomingText: '#F2F7FF',
    accent: '#74DCFA',
    artworkUrl: '/themes/uzak-galaksi-bg.jpg',
    badge: 'Özel',
  },
  sisli_mavi: {
    id: 'sisli_mavi',
    label: 'Sisli Mavi',
    description: 'Yumuşak sis tonlu arka plan ve dengeli kontrast',
    canvasBg: '#EDF5F8',
    outgoingBg: '#C7E3EA',
    outgoingText: '#26343E',
    incomingBg: '#FAFCFD',
    incomingText: '#3A4A55',
    accent: '#526573',
  },
  gok_mavisi: {
    id: 'gok_mavisi',
    label: 'Soluk Gök',
    description: 'Ferah gökyüzü vurgulu balonlar',
    canvasBg: '#F2F7FA',
    outgoingBg: '#B8D6E0',
    outgoingText: '#1F2E38',
    incomingBg: '#FFFFFF',
    incomingText: '#3A4A55',
    accent: '#465F70',
  },
  celik_gece: {
    id: 'celik_gece',
    label: 'Çelik Dingin',
    description: 'Yüksek okunabilirlikli çelik mavi vurgular',
    canvasBg: '#EEF2F5',
    outgoingBg: '#5F6D78',
    outgoingText: '#F4F8FA',
    incomingBg: '#FFFFFF',
    incomingText: '#33404A',
    accent: '#485661',
  },
  inci_sade: {
    id: 'inci_sade',
    label: 'İnci Sade',
    description: 'Minimal inci gri kenarlıklı sakin görünüm',
    canvasBg: '#F7FAFC',
    outgoingBg: '#E4EFF4',
    outgoingText: '#2D3A44',
    incomingBg: '#FFFFFF',
    incomingText: '#3A4A55',
    accent: '#687783',
  },
};

/** Özelleştir galerisinde öne çıkarılan ana tema listesi */
export const FEATURED_CHAT_THEME_IDS: ChatThemeId[] = [
  'mecnun_buz',
  'antik_harita',
  'kanli_ay_dehseti',
  'kuzey_isiklari',
  'yilan',
  'neon_sehri',
  'oyunbaz',
  'gece_tozu',
  'gece_vakti',
  'sonsuzluk',
  'viking',
  'kontrol',
  'gun_batimi',
  'parca',
  'ozgurluk',
  'direnis',
  'cennet_parlakligi',
  'yanlis_son',
  'sakin_gece',
  'paramparca',
  'yin_yang',
  'kitsune',
  'okyanus',
  'backrooms',
  'hello_kity_aski',
  'buzul_parcaciklar',
  'tutulma',
  'yanan_ferman',
  'mahkumiyet',
  'mezuniyet',
  'sarmasik',
  'petek',
  'korsan',
  'kahve',
  'mercan',
  'misir',
  'kizil_ejder',
  'yeni_yil',
  'hayal',
  'uzak_uzay',
  'uzak_galaksi',
];

export const CHAT_MEDIA_LIMITS = {
  MAX_ATTACHMENTS_PER_SEND: 10,
  MAX_IMAGE_BYTES: 15 * 1024 * 1024, // 15 MB
  MAX_VIDEO_BYTES: 45 * 1024 * 1024, // 45 MB
  MAX_VOICE_BYTES: 12 * 1024 * 1024, // 12 MB
  MAX_VOICE_DURATION_SEC: 300, // 5 dakika
  EDIT_WINDOW_MS: 15 * 60 * 1000, // 15 dakika
  MAX_PINS_PER_CHAT: 3,
  MAX_GROUP_MEMBERS: 30,
  NOTE_MAX_CHARS: 60,
};

// ============================================================================
// ÇEVRİMDIŞI TEMEL REKA ÇIKARTMA PAKETİ (Harici anahtar olmadan da çalışır)
// ============================================================================
export interface OfflineStickerDef {
  id: string;
  label: string;
  emoji: string;
  bg: string;
  subtitle: string;
}

export const OFFLINE_REKA_STICKERS: OfflineStickerDef[] = [
  { id: 'reka_merhaba', label: 'Selam!', emoji: '👋', bg: '#D9F1F7', subtitle: 'Mecnun Selamı' },
  { id: 'reka_kalp', label: 'Çok iyi', emoji: '🩵', bg: '#C7E3EA', subtitle: 'Buz Kalp' },
  { id: 'reka_kahve', label: 'Kahve?', emoji: '☕', bg: '#E8F3F7', subtitle: 'Mola' },
  { id: 'reka_yoldayim', label: 'Yoldayım', emoji: '🚶', bg: '#D9F1F7', subtitle: 'Geliyorum' },
  { id: 'reka_tamam', label: 'Tamamdır', emoji: '✨', bg: '#C7E3EA', subtitle: 'Onay' },
  { id: 'reka_gul', label: 'Haha', emoji: '😄', bg: '#E6F4F0', subtitle: 'Neşe' },
  { id: 'reka_iyi_geceler', label: 'İyi geceler', emoji: '🌙', bg: '#DCE7EE', subtitle: 'Gece' },
  { id: 'reka_gunaydin', label: 'Günaydın', emoji: '🌤️', bg: '#EBF5F8', subtitle: 'Sabah' },
  { id: 'reka_tesekkur', label: 'Teşekkürler', emoji: '🙏', bg: '#D9F1F7', subtitle: 'Sağ ol' },
  { id: 'reka_alkis', label: 'Harika!', emoji: '👏', bg: '#C7E3EA', subtitle: 'Tebrik' },
  { id: 'reka_dusun', label: 'Düşünelim', emoji: '💭', bg: '#E4ECEF', subtitle: 'Fikir' },
  { id: 'reka_muzik', label: 'Dinle', emoji: '🎧', bg: '#D9F1F7', subtitle: 'Müzik' },
];

export const QUICK_EMOJIS_CHAT = [
  '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏', '🩵',
  '😊', '😍', '🥰', '😎', '🤔', '😅', '🙌', '✨',
  '🎉', '💯', '👍', '👎', '🤝', '🫶', '☕', '🌙',
  '❄️', '🌊', '🎵', '📸', '🚀', '💬', '🤍', '🥹',
];

export const FULL_REACTION_EMOJIS = [
  '❤️', '🩷', '🧡', '💛', '💚', '🩵', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '❤️‍🩹', '💖', '💘',
  '😂', '🤣', '🥹', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😗', '😋', '😛', '😜', '🤪',
  '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖',
  '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰',
  '😥', '😓', '🤗', '🤔', '🫣', '🤭', '🫢', '🫡', '🤫', '🫠', '🤥', '😶', '😐', '😑', '😬', '🙄',
  '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷',
  '🤒', '🤕', '🤑', '🤠', '😈', '👿', '🤡', '👻', '💀', '👽', '🤖', '💩', '🫶', '🙌', '👏', '🤝',
  '👍', '👎', '👊', '✊', '🤛', '🤜', '🤞', '✌️', '🫰', '🤟', '🤘', '👌', '🤌', '🤏', '👈', '👉',
  '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋', '🤙', '💪', '🙏', '👀', '🧠', '🔥', '✨', '🌟',
  '💫', '⚡', '💥', '💯', '🎉', '🎊', '🎈', '🎁', '🏆', '🥇', '🎯', '🎵', '🎶', '🎧', '🎤', '🎸',
  '☕', '🍵', '🧋', '🍕', '🍔', '🍟', '🍰', '🍫', '🍓', '🍒', '🍑', '🌹', '🌸', '🌼', '🌻', '🍀',
  '🌿', '🦋', '🐱', '🐶', '🐻', '🦊', '🐼', '🦁', '🐸', '🐧', '🦄', '🌙', '☀️', '⭐', '❄️', '🌊',
  '🌈', '☁️', '☔', '🚀', '✈️', '🚗', '📸', '🎬', '📱', '💻', '⌚', '💡', '🔑', '🔒', '📌', '🇹🇷',
];

// ============================================================================
// GIF SAĞLAYICI ADAPTÖRÜ (Tenor / Giphy — Anahtar yoksa sahte sonuç üretmez!)
// ============================================================================
export interface GifSearchItem {
  id: string;
  title: string;
  previewUrl: string;
  fullUrl: string;
  width?: number;
  height?: number;
}

export function getGifProviderStatus(): {
  configured: boolean;
  provider: 'tenor' | 'giphy' | 'none';
  missingHint: string;
} {
  const tenorKey = (import.meta.env.VITE_TENOR_API_KEY as string | undefined)?.trim();
  const giphyKey = (import.meta.env.VITE_GIPHY_API_KEY as string | undefined)?.trim();
  if (tenorKey) return { configured: true, provider: 'tenor', missingHint: '' };
  if (giphyKey) return { configured: true, provider: 'giphy', missingHint: '' };
  return {
    configured: false,
    provider: 'none',
    missingHint:
      'GIF araması için .env dosyasında VITE_TENOR_API_KEY veya VITE_GIPHY_API_KEY tanımlanmalıdır. Çevrimdışı Reka çıkartma paketi ve Kesimler bağlantısız çalışır.',
  };
}

export async function searchGifsAdapter(query: string): Promise<{
  items: GifSearchItem[];
  error?: string;
}> {
  const status = getGifProviderStatus();
  if (!status.configured) {
    return { items: [], error: status.missingHint };
  }

  try {
    if (status.provider === 'tenor') {
      const key = (import.meta.env.VITE_TENOR_API_KEY as string).trim();
      const endpoint = query.trim()
        ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query.trim())}&key=${encodeURIComponent(key)}&limit=18&media_filter=tinygif,gif`
        : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(key)}&limit=18&media_filter=tinygif,gif`;
      const res = await fetch(endpoint);
      if (!res.ok) return { items: [], error: 'Tenor GIF servisine ulaşılamadı.' };
      const json = (await res.json()) as {
        results?: Array<{
          id: string;
          content_description?: string;
          media_formats?: {
            tinygif?: { url: string; dims?: number[] };
            gif?: { url: string; dims?: number[] };
          };
        }>;
      };
      return {
        items: (json.results || [])
          .map((r) => ({
            id: r.id,
            title: r.content_description || 'GIF',
            previewUrl: r.media_formats?.tinygif?.url || r.media_formats?.gif?.url || '',
            fullUrl: r.media_formats?.gif?.url || r.media_formats?.tinygif?.url || '',
            width: r.media_formats?.tinygif?.dims?.[0],
            height: r.media_formats?.tinygif?.dims?.[1],
          }))
          .filter((g) => Boolean(g.previewUrl)),
      };
    }

    const giphyKey = (import.meta.env.VITE_GIPHY_API_KEY as string).trim();
    const endpoint = query.trim()
      ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(query.trim())}&limit=24&rating=pg-13&lang=tr`
      : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(giphyKey)}&limit=24&rating=pg-13`;
    const res = await fetch(endpoint);
    if (!res.ok) return { items: [], error: 'Giphy GIF servisine ulaşılamadı.' };
    const json = (await res.json()) as {
      data?: Array<{
        id: string;
        title?: string;
        images?: {
          fixed_width?: { url: string; width?: string; height?: string };
          original?: { url: string };
        };
      }>;
    };
    return {
      items: (json.data || [])
        .map((r) => ({
          id: r.id,
          title: r.title || 'GIF',
          previewUrl: r.images?.fixed_width?.url || r.images?.original?.url || '',
          fullUrl: r.images?.original?.url || r.images?.fixed_width?.url || '',
        }))
        .filter((g) => Boolean(g.previewUrl)),
    };
  } catch {
    return { items: [], error: 'GIF araması sırasında ağ hatası oluştu.' };
  }
}

// ============================================================================
// MÜZİK KATALOĞU ADAPTÖRÜ (Gerçek 30sn ses ön izleme destekli iTunes / özel API)
// ============================================================================
const musicSearchCache = new Map<string, { tracks: NoteMusicTrack[]; ts: number }>();

export async function searchMusicCatalog(query: string): Promise<{
  tracks: NoteMusicTrack[];
  error?: string;
}> {
  const clean = query.trim();
  if (!clean) return { tracks: [] };

  const cacheKey = clean.toLowerCase();
  const cached = musicSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 5 * 60_000) {
    return { tracks: cached.tracks };
  }

  const customBase = (import.meta.env.VITE_MUSIC_CATALOG_API_URL as string | undefined)?.trim();
  try {
    const url = customBase
      ? `${customBase}?q=${encodeURIComponent(clean)}`
      : `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=music&entity=song&limit=18&country=TR`;

    const res = await fetch(url);
    if (!res.ok) {
      return { tracks: [], error: 'Müzik kataloğuna ulaşılamadı.' };
    }
    const json = (await res.json()) as {
      results?: Array<{
        trackId?: number | string;
        trackName?: string;
        artistName?: string;
        artworkUrl100?: string;
        previewUrl?: string;
        trackViewUrl?: string;
        trackTimeMillis?: number;
      }>;
    };

    const tracks: NoteMusicTrack[] = (json.results || [])
      .filter((r) => r.trackName && r.artistName)
      .map((r) => ({
        id: String(r.trackId || `${r.artistName}-${r.trackName}`),
        title: r.trackName || '',
        artist: r.artistName || '',
        coverUrl: r.artworkUrl100 || undefined,
        previewUrl: r.previewUrl || null,
        externalUrl: r.trackViewUrl || undefined,
        durationMs: r.trackTimeMillis || undefined,
      }));

    musicSearchCache.set(cacheKey, { tracks, ts: Date.now() });
    return { tracks };
  } catch {
    return {
      tracks: [],
      error:
        'Müzik kataloğu bağlantısı kurulamadı. İnternet bağlantını kontrol et.',
    };
  }
}

// ============================================================================
// WEBRTC ICE (STUN / TURN) YAPILANDIRMASI
// ============================================================================
export function getWebRtcIceConfig(): {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
  turnNotice: string | null;
} {
  const stunEnv = (import.meta.env.VITE_WEBRTC_STUN_URLS as string | undefined)?.trim();
  const turnUrl = (import.meta.env.VITE_WEBRTC_TURN_URL as string | undefined)?.trim();
  const turnUser = (import.meta.env.VITE_WEBRTC_TURN_USERNAME as string | undefined)?.trim();
  const turnCred = (import.meta.env.VITE_WEBRTC_TURN_CREDENTIAL as string | undefined)?.trim();

  const stunUrls = stunEnv
    ? stunEnv.split(',').map((s) => s.trim()).filter(Boolean)
    : [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun3.l.google.com:19302',
        'stun:stun4.l.google.com:19302',
      ];

  const iceServers: RTCIceServer[] = [{ urls: stunUrls }];
  const hasTurn = Boolean(turnUrl);
  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      username: turnUser || undefined,
      credential: turnCred || undefined,
    });
  }

  return {
    iceServers,
    hasTurn,
    turnNotice: null,
  };
}

// ============================================================================
// HARİTA VE KONUM ADAPTÖRÜ
// ============================================================================
export function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.008;
  const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export function buildExternalMapUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=16/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}

// ============================================================================
// İSTEĞE BAĞLI REKA YAPAY ZEKÂ YARDIMCISI (Anahtar yoksa sahte yanıt üretmez!)
// ============================================================================
export function getRekaAiStatus(): { configured: boolean; hint: string } {
  const url = (import.meta.env.VITE_REKA_AI_API_URL as string | undefined)?.trim();
  const key = (import.meta.env.VITE_REKA_AI_API_KEY as string | undefined)?.trim();
  if (url && key) {
    return { configured: true, hint: '' };
  }
  return {
    configured: false,
    hint: 'Reka Yapay Zekâ Yardımcısı için VITE_REKA_AI_API_URL ve VITE_REKA_AI_API_KEY tanımlanmalıdır. Normal kişi ve mesaj araması bu ayardan bağımsız çalışır.',
  };
}

export async function runRekaAiHelper(selectedText: string, instruction: string): Promise<string> {
  const status = getRekaAiStatus();
  if (!status.configured) {
    throw new Error(status.hint);
  }
  const url = (import.meta.env.VITE_REKA_AI_API_URL as string).trim();
  const key = (import.meta.env.VITE_REKA_AI_API_KEY as string).trim();

  // Yalnızca kullanıcının açıkça seçtiği metni gönderir; sohbet geçmişini asla kendiliğinden göndermez!
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      text: selectedText,
      instruction,
    }),
  });
  if (!res.ok) {
    throw new Error('Reka Yapay Zekâ servisi şu anda yanıt vermedi.');
  }
  const json = (await res.json()) as { reply?: string; text?: string };
  return json.reply || json.text || '';
}

// ============================================================================
// PUSH BİLDİRİM DURUMU
// ============================================================================
export function getPushConfigStatus(): { configured: boolean; hint: string } {
  const senderId = (import.meta.env.VITE_FCM_SENDER_ID as string | undefined)?.trim();
  if (senderId) return { configured: true, hint: '' };
  return {
    configured: false,
    hint: 'Uygulama kapalıyken push bildirimleri için Android projesine google-services.json, .env içine VITE_FCM_SENDER_ID ve Supabase Edge Function ortamına FCM_SERVER_KEY eklenmelidir.',
  };
}
