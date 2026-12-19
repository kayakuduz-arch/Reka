import type { TrackSpec } from '../types';

type TopologyKind =
  | 'figure8_overpass'
  | 'desert_canyon_switchback'
  | 'alpine_serpentine_bowl'
  | 'tokyo_wangan_grid'
  | 'volcano_caldera_spiral'
  | 'temple_stepped_terraces'
  | 'coastal_peninsula_crescent'
  | 'cyber_corkscrew_tube'
  | 'canyon_razor_abyss'
  | 'rain_harbor_chicanes'
  | 'industrial_dock_grid'
  | 'sky_floating_islands'
  | 'europe_star_piazzas'
  | 'sunken_abyssal_trench'
  | 'autumn_touge_sbends'
  | 'ruined_tilted_viaduct'
  | 'lunar_crater_domes'
  | 'storm_atoll_causeways'
  | 'mega_cloverleaf_express'
  | 'chaos_pretzel_loops';

/**
 * Her harita için tamamen farklı makro pist topolojisi (mini harita silüeti, viraj ritmi,
 * düzlük/firavun/u-dönüş/sekiz-çizme/dağ tırmanışı ve yükseklik karakteri) üretir.
 */
function buildUniqueTrackTopology(
  kind: TopologyKind,
  scaleX: number,
  scaleZ: number,
  baseY: number
): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  const push = (nx: number, ny: number, nz: number) => {
    pts.push([
      Math.round(nx * scaleX * 10) / 10,
      Math.round((baseY + ny) * 10) / 10,
      Math.round(nz * scaleZ * 10) / 10,
    ]);
  };

  switch (kind) {
    case 'figure8_overpass': {
      // Neon Metropol: Üst geçitli dev 8 (Lemniscate) + yüksek hızlı şehir bulvarları
      const n = 36;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const denom = 1 + Math.sin(t) * Math.sin(t) * 0.45;
        const x = (Math.cos(t) * 1.15) / denom;
        const z = (Math.sin(t) * Math.cos(t) * 1.45) / denom;
        // Ortadaki kesişimde bir kol +34m üstten viyadükle geçer, diğer kol neon tünelden geçer!
        const y = Math.sin(t) * 24 + Math.cos(t * 3) * 8;
        push(x, y, z);
      }
      break;
    }

    case 'desert_canyon_switchback': {
      // Çöl Fırtınası: Geniş çöl düzlükleri + ikiz kanyon U-dönüşleri + dev rampa sırtı
      const raw: Array<[number, number, number]> = [
        [1.0, 0, 0.0], [0.92, 6, 0.48], [0.55, 18, 0.85], [0.1, 28, 0.62],
        [-0.15, 34, 0.95], [-0.58, 22, 0.88], [-0.95, 8, 0.52], [-0.72, 4, 0.18],
        [-1.05, 12, -0.15], [-0.88, 26, -0.62], [-0.42, 40, -0.88], [-0.05, 18, -0.52],
        [0.28, 10, -0.92], [0.75, 4, -0.76], [0.98, 2, -0.36],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'alpine_serpentine_bowl': {
      // Karlı Zirve: Kuzeyde +88m tırmanan keskin dağ firketeleri (hairpin), güneyde geniş donmuş göl çanağı
      const raw: Array<[number, number, number]> = [
        [0.95, 10, 0.05], [0.82, 28, 0.45], [0.35, 52, 0.35], [0.52, 68, 0.72],
        [-0.05, 86, 0.62], [0.12, 96, 0.96], [-0.48, 84, 0.88], [-0.32, 64, 0.52],
        [-0.82, 46, 0.58], [-0.96, 22, 0.15],
        // Donmuş Göl geniş buz kavisleri (y = 2m sabit buz düzlüğü)
        [-0.85, 2, -0.42], [-0.45, 2, -0.86], [0.08, 2, -0.95], [0.62, 2, -0.82], [0.92, 4, -0.42],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'tokyo_wangan_grid': {
      // Tokyo Gecesi: Uzun Wangan Körfez Düzlüğü + 90 derece keskin şehir blok şikanları
      const raw: Array<[number, number, number]> = [
        // Uzun Wangan ekspres otoyol düzlüğü
        [-0.95, 14, -0.78], [-0.35, 15, -0.8], [0.35, 16, -0.8], [0.95, 15, -0.78],
        // Liman U-dönüşü
        [1.08, 22, -0.35], [0.92, 26, 0.08],
        // 90° Shibuya / Shinjuku dar blok şikanları
        [0.52, 18, 0.12], [0.48, 12, 0.52], [0.08, 10, 0.55], [0.04, 14, 0.88],
        [-0.38, 16, 0.86], [-0.42, 10, 0.42], [-0.82, 12, 0.44], [-0.98, 18, 0.05], [-1.06, 16, -0.4],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'volcano_caldera_spiral': {
      // Volkan: Yanardağ krateri etrafında yükselen spiral + lav uçurumu sıçraması
      const n = 34;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const craterIndent = u > 0.35 && u < 0.65 ? 0.52 + Math.sin((u - 0.35) * Math.PI / 0.3) * -0.28 : 1.0 + Math.sin(a * 3) * 0.18;
        const y = Math.sin(u * Math.PI) * 74 + Math.cos(a * 4) * 14;
        push(Math.cos(a) * craterIndent, y, Math.sin(a) * craterIndent);
      }
      break;
    }

    case 'temple_stepped_terraces': {
      // Orman Tapınağı: Kademeli taş teraslar ve şelale vadisi
      const raw: Array<[number, number, number]> = [
        [0.9, 0, 0], [0.85, 14, 0.42], [0.42, 14, 0.48], [0.38, 32, 0.88],
        [-0.18, 32, 0.92], [-0.24, 18, 0.52], [-0.72, 18, 0.65], [-0.95, 6, 0.22],
        [-0.78, -6, -0.28], [-0.92, 4, -0.72], [-0.4, 12, -0.9], [0.15, 22, -0.72],
        [0.52, 8, -0.88], [0.88, 2, -0.48],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'coastal_peninsula_crescent': {
      // Sahil Şehri: Hilal koyu bulvarı + denize uzanan marina yarımadası
      const raw: Array<[number, number, number]> = [
        [0.95, 2, 0.1], [0.78, 4, 0.62], [0.25, 16, 0.88], [-0.35, 22, 0.82],
        [-0.85, 8, 0.48], [-0.95, 2, -0.08],
        // Marina yarımada iskelesi çıkıntısı
        [-0.55, 1, -0.35], [-0.68, 1, -0.85], [-0.15, 1, -0.95], [0.12, 1, -0.48],
        [0.55, 2, -0.82], [0.92, 2, -0.45],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'cyber_corkscrew_tube': {
      // Siber Tünel: 3 yapraklı yüksek hızlı tirbuşon (trefoil) manyetik tüp
      const n = 36;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const r = 0.82 + 0.28 * Math.cos(3 * t);
        const x = r * Math.cos(t);
        const z = r * Math.sin(t);
        const y = 26 * Math.sin(3 * t);
        push(x, y, z);
      }
      break;
    }

    case 'canyon_razor_abyss': {
      // Kanyon: İnce uzun bıçak sırtı uçurum koridoru ve 95m irtifa farkı
      const raw: Array<[number, number, number]> = [
        [1.05, 12, 0.0], [0.75, 38, 0.35], [0.95, 64, 0.78], [0.35, 88, 0.95],
        [-0.22, 72, 0.62], [-0.68, 92, 0.88], [-1.05, 58, 0.48], [-0.62, 34, 0.12],
        [-1.02, 18, -0.35], [-0.72, 6, -0.85], [-0.12, 24, -0.62], [0.38, 44, -0.92],
        [0.85, 22, -0.58],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'rain_harbor_chicanes': {
      // Yağmurlu Şehir: Liman rıhtımı + hızlı köprü geçişleri
      const raw: Array<[number, number, number]> = [
        [0.92, 4, 0.0], [0.86, 6, 0.55], [0.38, 18, 0.82], [-0.08, 20, 0.48],
        [-0.48, 8, 0.86], [-0.92, 4, 0.58], [-0.88, 4, -0.08], [-0.52, 12, -0.32],
        [-0.78, 6, -0.78], [-0.18, 4, -0.92], [0.42, 16, -0.76], [0.85, 6, -0.46],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'industrial_dock_grid': {
      // Endüstri Bölgesi: Dik açılı konteyner rıhtımları + uzun tren rayı paraleli
      const raw: Array<[number, number, number]> = [
        [-0.92, 2, -0.65], [0.0, 2, -0.68], [0.92, 2, -0.65],
        [0.96, 8, -0.15], [0.48, 12, -0.12], [0.46, 12, 0.32],
        [0.94, 4, 0.36], [0.92, 2, 0.82], [0.15, 2, 0.85],
        [0.1, 14, 0.42], [-0.42, 14, 0.42], [-0.46, 2, 0.84],
        [-0.94, 2, 0.78], [-0.96, 4, 0.08],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'sky_floating_islands': {
      // Yüksek Gökyüzü: Gökyüzünde 5 ayrı uçan ada halkası ve aralarında dev hava sıçramaları
      const n = 35;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const star = 0.78 + 0.3 * Math.cos(5 * a);
        const y = Math.sin(5 * a) * 48 + Math.cos(2 * a) * 35;
        push(Math.cos(a) * star, y, Math.sin(a) * star);
      }
      break;
    }

    case 'europe_star_piazzas': {
      // Eski Avrupa: Yıldız surlar, dar teknik sokaklar ve katedral meydanı dönüşleri
      const raw: Array<[number, number, number]> = [
        [0.88, 4, 0.05], [0.55, 8, 0.32], [0.78, 12, 0.74], [0.22, 16, 0.65],
        [-0.08, 18, 0.94], [-0.42, 12, 0.58], [-0.88, 8, 0.72], [-0.68, 4, 0.2],
        [-0.96, 6, -0.22], [-0.58, 10, -0.52], [-0.64, 4, -0.88], [-0.08, 2, -0.68],
        [0.36, 8, -0.92], [0.68, 6, -0.48],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'sunken_abyssal_trench': {
      // Batık Şehir: Yüzey viyadüklerinden -42m okyanus tabanı cam tünellerine dalış!
      const n = 34;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const r = 0.85 + Math.sin(a * 2) * 0.22;
        // Pistin yarısı su üstü (+22m), diğer yarısı okyanus tabanı (-38m)!
        const y = u > 0.32 && u < 0.68 ? -38 + Math.cos(((u - 0.5) / 0.18) * Math.PI) * -6 : 18 + Math.sin(a * 3) * 8;
        push(Math.cos(a) * r, y, Math.sin(a) * r);
      }
      break;
    }

    case 'autumn_touge_sbends': {
      // Sonbahar Dağı: Ritmik ardışık S-virajları (Japon Touge drift iniş-çıkışı)
      const n = 40;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const sWave = 0.82 + Math.sin(a * 7) * 0.21;
        const y = Math.cos(a) * 56 + Math.sin(a * 4) * 10;
        push(Math.cos(a) * sWave, y, Math.sin(a) * sWave);
      }
      break;
    }

    case 'ruined_tilted_viaduct': {
      // Çökmüş Metropol: Çökmüş otoyol katmanları ve yer altı metro çukuru (-18m)
      const raw: Array<[number, number, number]> = [
        [0.95, 16, 0.0], [0.82, 28, 0.52], [0.32, 8, 0.85], [-0.18, 24, 0.78],
        [-0.68, -16, 0.62], [-0.95, -18, 0.12], [-0.88, -14, -0.45],
        [-0.42, 12, -0.82], [0.08, 30, -0.88], [0.58, 6, -0.68], [0.9, 14, -0.4],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'lunar_crater_domes': {
      // Ay Üssü: 3 dev ay krateri çemberi ve kubbe geçişleri
      const n = 36;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const r = 0.86 + Math.cos(a * 3) * 0.24;
        const craterRim = Math.abs(Math.sin(a * 3)) * 38 - 12;
        push(Math.cos(a) * r, craterRim, Math.sin(a) * r);
      }
      break;
    }

    case 'storm_atoll_causeways': {
      // Fırtına Adası: Okyanus ortasında dar mercan adası köprüleriyle bağlı 4 ada
      const raw: Array<[number, number, number]> = [
        [1.0, 6, 0.0], [0.88, 22, 0.45], [0.42, 4, 0.52], [0.15, 4, 0.96],
        [-0.38, 28, 0.86], [-0.55, 4, 0.35], [-0.98, 4, 0.15], [-0.88, 18, -0.48],
        [-0.38, 4, -0.55], [-0.1, 4, -0.96], [0.48, 26, -0.84], [0.72, 4, -0.42],
      ];
      raw.forEach(([x, y, z]) => push(x, y, z));
      break;
    }

    case 'mega_cloverleaf_express': {
      // Mega Otoyol: 46.5 KM dev yonca kavşaklı ultra-hızlı süper otoyol halkası
      const n = 56;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const clover = 0.88 + 0.22 * Math.cos(2 * a) + 0.1 * Math.sin(4 * a);
        const y = 18 * Math.sin(2 * a) + 12 * Math.cos(5 * a);
        push(Math.cos(a) * clover, y, Math.sin(a) * clover);
      }
      break;
    }

    case 'chaos_pretzel_loops': {
      // Arcade Chaos: Çok katlı pretzel kesişimleri, 80m dikey şoklar ve sarmallar
      const n = 44;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const a = u * Math.PI * 2;
        const x = Math.cos(a) * 0.78 + Math.cos(2 * a) * 0.36;
        const z = Math.sin(a) * 0.78 - Math.sin(2 * a) * 0.36;
        const y = Math.sin(3 * a) * 58 + Math.cos(a) * 24;
        push(x, y, z);
      }
      break;
    }
  }

  return pts;
}

export const TRACKS_CATALOG: TrackSpec[] = [
  // 1. NEON METROPOL
  {
    id: 'neon_metropol',
    index: 1,
    name: 'NEON METROPOL',
    subtitle: '8-Çizen Çift Katlı Siber Viyadük & Loop Otoyolu',
    description:
      'Mor, mavi ve cyan ışıklarla aydınlanan gökdelenler arasında kendi üzerinden 34m yukarıdan geçen sekiz-çizimli otoyol, neon tüneller, 360° loop halkası ve keskin hız virajları.',
    lengthCategory: 'medium',
    lengthMeters: 7400,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 8,
    estimatedMinutes: '7–9 dk',
    lengthRating: 3,
    difficultyRating: 3,
    tempoRating: 5,
    gravityScale: 1,
    roadWidth: 19,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'neon_city',
    hasLoop: true,
    hasWallRide: true,
    palette: {
      skyTop: '#07051a',
      skyBottom: '#1e1042',
      fogColor: '#160d33',
      fogDensity: 0.0013,
      roadColor: '#131626',
      curbPrimary: '#a855f7',
      curbSecondary: '#06b6d4',
      neonPrimary: '#c084fc',
      neonSecondary: '#22d3ee',
      ambientLight: '#5b4b8a',
      sunLight: '#c084fc',
      sunIntensity: 1.05,
    },
    controlPoints: buildUniqueTrackTopology('figure8_overpass', 1240, 960, 26),
    nitroPads: [0.08, 0.22, 0.39, 0.56, 0.74, 0.91],
    ramps: [
      { startT: 0.16, endT: 0.18, kind: 'big', lateralOffset: 0, widthRatio: 0.7, heightBoost: 11 },
      { startT: 0.46, endT: 0.5, kind: 'wall_ride', lateralOffset: 1, widthRatio: 0.55, heightBoost: 6, bankAngleDeg: 54 },
      { startT: 0.78, endT: 0.8, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 13 },
    ],
    surfaceZones: [{ startT: 0.45, endT: 0.52, surface: 'magnetic' }],
    acousticZones: [
      { startT: 0.24, endT: 0.34, acoustic: 'tunnel', isTunnelMesh: true },
      { startT: 0.62, endT: 0.72, acoustic: 'bridge' },
    ],
    shortcuts: [
      {
        id: 'nm_alley',
        entryT: 0.36,
        exitT: 0.41,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'wet_asphalt',
        speedMultiplier: 1.07,
        label: 'Dar Neon Ara Geçit',
      },
    ],
    hazards: [{ t: 0.66, kind: 'traffic_drone', speed: 28, amplitude: 6 }],
  },

  // 2. ÇÖL FIRTINASI
  {
    id: 'col_firtinasi',
    index: 2,
    name: 'ÇÖL FIRTINASI',
    subtitle: 'Kızıl Kanyonlar, Yan Kum Fırtınası & Çökmüş Köprüler',
    description:
      'Asfalt ve derin kum yolların kesiştiği dev çöl rotası. Açık kumul düzlüklerinde yan kum fırtınası aracı savurur, çökmüş köprü rampaları kanyonların üzerinden uçurur.',
    lengthCategory: 'long',
    lengthMeters: 10800,
    defaultLaps: 3,
    minLaps: 2,
    maxLaps: 6,
    estimatedMinutes: '8–11 dk',
    lengthRating: 4,
    difficultyRating: 3,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 21,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'day',
    biome: 'desert',
    palette: {
      skyTop: '#7c2d12',
      skyBottom: '#fbbf24',
      fogColor: '#d97706',
      fogDensity: 0.0018,
      roadColor: '#3b2f26',
      curbPrimary: '#f59e0b',
      curbSecondary: '#78350f',
      neonPrimary: '#fb923c',
      neonSecondary: '#fde047',
      ambientLight: '#fed7aa',
      sunLight: '#fffbeb',
      sunIntensity: 1.55,
    },
    controlPoints: buildUniqueTrackTopology('desert_canyon_switchback', 1620, 1280, 6),
    nitroPads: [0.11, 0.29, 0.51, 0.69, 0.88],
    ramps: [
      { startT: 0.21, endT: 0.235, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.9, heightBoost: 17 },
      { startT: 0.58, endT: 0.605, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 16 },
      { startT: 0.83, endT: 0.845, kind: 'small', lateralOffset: -0.5, widthRatio: 0.45, heightBoost: 7 },
    ],
    surfaceZones: [
      { startT: 0.14, endT: 0.24, surface: 'sand' },
      { startT: 0.63, endT: 0.76, surface: 'sand' },
    ],
    acousticZones: [{ startT: 0.42, endT: 0.49, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'cf_canyon_cut',
        entryT: 0.64,
        exitT: 0.7,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'sand',
        speedMultiplier: 1.06,
        label: 'Kumul Kanyon Kestirmesi',
      },
    ],
    hazards: [
      { t: 0.18, kind: 'sandstorm_gust', speed: 14, amplitude: 9 },
      { t: 0.68, kind: 'sandstorm_gust', speed: 16, amplitude: 10 },
    ],
  },

  // 3. KARLI ZİRVE
  {
    id: 'karli_zirve',
    index: 3,
    name: 'KARLI ZİRVE',
    subtitle: '96m Tırmanış Firketeleri & Geniş Donmuş Göl',
    description:
      'Kuzey yamacında üst üste tırmanan keskin dağ firketeleri, çığ tünelleri ve güneyde çok geniş ama aşırı kaygan donmuş göl buz pisti.',
    lengthCategory: 'medium',
    lengthMeters: 8200,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '8–10 dk',
    lengthRating: 4,
    difficultyRating: 4,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 18.5,
    defaultSurface: 'snow',
    defaultWeather: 'snow',
    defaultTimeOfDay: 'day',
    biome: 'alpine_snow',
    palette: {
      skyTop: '#0c4a6e',
      skyBottom: '#bae6fd',
      fogColor: '#cbd5e1',
      fogDensity: 0.0016,
      roadColor: '#334155',
      curbPrimary: '#38bdf8',
      curbSecondary: '#f8fafc',
      neonPrimary: '#38bdf8',
      neonSecondary: '#e0f2fe',
      ambientLight: '#e2e8f0',
      sunLight: '#f0f9ff',
      sunIntensity: 1.35,
    },
    controlPoints: buildUniqueTrackTopology('alpine_serpentine_bowl', 1240, 1020, 12),
    nitroPads: [0.09, 0.31, 0.54, 0.77, 0.93],
    ramps: [
      { startT: 0.38, endT: 0.4, kind: 'big', lateralOffset: 0, widthRatio: 0.8, heightBoost: 12 },
      { startT: 0.66, endT: 0.685, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.8, heightBoost: 15 },
    ],
    surfaceZones: [
      { startT: 0.68, endT: 0.94, surface: 'ice' },
      { startT: 0.0, endT: 0.18, surface: 'asphalt' },
    ],
    acousticZones: [{ startT: 0.22, endT: 0.3, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'kz_ice_lake',
        entryT: 0.74,
        exitT: 0.84,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'ice',
        speedMultiplier: 1.1,
        label: 'Donmuş Göl İnce Buz Hattı',
      },
    ],
    hazards: [],
  },

  // 4. TOKYO GECESİ
  {
    id: 'tokyo_gecesi',
    index: 4,
    name: 'TOKYO GECESİ',
    subtitle: 'Wangan Körfez Düzlüğü & 90° Shibuya Sokak Şikanları',
    description:
      '360+ km/s son hıza çıkılan upuzun Wangan otoyol düzlüğü ile dar 90 derecelik neon şehir bloklarını birleştiren kontrast gece pisti.',
    lengthCategory: 'medium',
    lengthMeters: 7900,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '7–9 dk',
    lengthRating: 3,
    difficultyRating: 4,
    tempoRating: 5,
    gravityScale: 1,
    roadWidth: 17.5,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'tokyo_highway',
    palette: {
      skyTop: '#090714',
      skyBottom: '#2b123f',
      fogColor: '#1a0e2e',
      fogDensity: 0.0013,
      roadColor: '#161822',
      curbPrimary: '#f43f5e',
      curbSecondary: '#f8fafc',
      neonPrimary: '#fb7185',
      neonSecondary: '#38bdf8',
      ambientLight: '#6b4c7a',
      sunLight: '#f472b6',
      sunIntensity: 1.0,
    },
    controlPoints: buildUniqueTrackTopology('tokyo_wangan_grid', 1340, 960, 8),
    nitroPads: [0.05, 0.16, 0.27, 0.55, 0.84],
    ramps: [
      { startT: 0.29, endT: 0.31, kind: 'small', lateralOffset: 0, widthRatio: 0.75, heightBoost: 8 },
      { startT: 0.67, endT: 0.71, kind: 'spiral', lateralOffset: 0, widthRatio: 0.9, heightBoost: 10, bankAngleDeg: 36 },
    ],
    surfaceZones: [],
    acousticZones: [
      { startT: 0.06, endT: 0.22, acoustic: 'tunnel', isTunnelMesh: true },
      { startT: 0.32, endT: 0.44, acoustic: 'bridge' },
    ],
    shortcuts: [
      {
        id: 'tg_dock_lane',
        entryT: 0.75,
        exitT: 0.81,
        profile: 'safe_long',
        lateralSide: 1,
        surface: 'asphalt',
        speedMultiplier: 1.03,
        label: 'Üst Viyadük Nitro Şeridi',
      },
    ],
    hazards: [
      { t: 0.14, kind: 'traffic_drone', speed: 34, amplitude: 5 },
      { t: 0.24, kind: 'traffic_drone', speed: 30, amplitude: 5 },
    ],
  },

  // 5. VOLKAN
  {
    id: 'volkan',
    index: 5,
    name: 'VOLKAN',
    subtitle: 'Krater Spirali, Lav Şelaleleri, Çöken Yollar & Ateş Çemberi',
    description:
      'Aktif yanardağ kraterinin içine kıvrılan yüksek irtifa spirali, lav nehirleri, sarsılıp çöken bazalt köprüler ve dev kızıl ateş çemberi.',
    lengthCategory: 'medium',
    lengthMeters: 8600,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '8–10 dk',
    lengthRating: 4,
    difficultyRating: 4,
    tempoRating: 5,
    gravityScale: 1,
    roadWidth: 19.5,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'sunset',
    biome: 'volcano',
    hasLoop: true,
    palette: {
      skyTop: '#1c0b0b',
      skyBottom: '#7f1d1d',
      fogColor: '#45120e',
      fogDensity: 0.0017,
      roadColor: '#1c1917',
      curbPrimary: '#ef4444',
      curbSecondary: '#f97316',
      neonPrimary: '#f97316',
      neonSecondary: '#ef4444',
      ambientLight: '#9a3412',
      sunLight: '#fb923c',
      sunIntensity: 1.35,
    },
    controlPoints: buildUniqueTrackTopology('volcano_caldera_spiral', 1380, 1120, 18),
    nitroPads: [0.1, 0.27, 0.48, 0.68, 0.87],
    ramps: [
      { startT: 0.28, endT: 0.305, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.88, heightBoost: 18 },
      { startT: 0.61, endT: 0.635, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.8, heightBoost: 16 },
    ],
    surfaceZones: [],
    acousticZones: [{ startT: 0.14, endT: 0.21, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'vk_caldera_ridge',
        entryT: 0.41,
        exitT: 0.47,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'asphalt',
        speedMultiplier: 1.09,
        label: 'Lav Krateri Dar Sırtı',
      },
    ],
    hazards: [
      { t: 0.52, kind: 'moving_platform', speed: 1.4, amplitude: 5.5 },
      { t: 0.76, kind: 'collapsing_road', speed: 1.2, amplitude: 4.5 },
    ],
  },

  // 6. ORMAN TAPINAĞI
  {
    id: 'orman_tapinagi',
    index: 6,
    name: 'ORMAN TAPINAĞI',
    subtitle: 'Basamaklı Antik Zigguratlar, Şelale Mağarası & Çamur',
    description:
      'Tropik yağmur ormanında basamaklı taş tapınak terasları, sallanan ahşap köprüler, derin çamur hendekleri ve şelale arkası gizli mağara.',
    lengthCategory: 'medium',
    lengthMeters: 7600,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '7–10 dk',
    lengthRating: 3,
    difficultyRating: 3,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 18.5,
    defaultSurface: 'cobblestone',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'day',
    biome: 'jungle_temple',
    palette: {
      skyTop: '#064e3b',
      skyBottom: '#6ee7b7',
      fogColor: '#115e59',
      fogDensity: 0.0017,
      roadColor: '#3f3b30',
      curbPrimary: '#10b981',
      curbSecondary: '#d97706',
      neonPrimary: '#34d399',
      neonSecondary: '#fbbf24',
      ambientLight: '#a7f3d0',
      sunLight: '#fef3c7',
      sunIntensity: 1.35,
    },
    controlPoints: buildUniqueTrackTopology('temple_stepped_terraces', 1200, 960, 12),
    nitroPads: [0.12, 0.33, 0.57, 0.81],
    ramps: [
      { startT: 0.25, endT: 0.27, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.8, heightBoost: 12 },
      { startT: 0.69, endT: 0.71, kind: 'big', lateralOffset: 0, widthRatio: 0.75, heightBoost: 11 },
    ],
    surfaceZones: [
      { startT: 0.34, endT: 0.46, surface: 'mud' },
      { startT: 0.76, endT: 0.86, surface: 'mud' },
    ],
    acousticZones: [
      { startT: 0.15, endT: 0.21, acoustic: 'tunnel', isTunnelMesh: true },
      { startT: 0.52, endT: 0.59, acoustic: 'bridge' },
    ],
    shortcuts: [
      {
        id: 'ot_waterfall_cave',
        entryT: 0.58,
        exitT: 0.64,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'wet_asphalt',
        speedMultiplier: 1.08,
        label: 'Şelale Arkası Gizli Tapınak Tüneli',
      },
    ],
    hazards: [{ t: 0.6, kind: 'water_splash', speed: 8, amplitude: 3.5 }],
  },

  // 7. SAHİL ŞEHRİ
  {
    id: 'sahil_sehri',
    index: 7,
    name: 'SAHİL ŞEHRİ',
    subtitle: 'Yat Marinası Yarımadası, Palmiyeli Bulvar & Kumsal',
    description:
      'Altın gün batımında okyanusa uzanan marina iskelesi, palmiyeli geniş sahil bulvarı, falez tünelleri ve kumsal atlama kestirmesi.',
    lengthCategory: 'short',
    lengthMeters: 5400,
    defaultLaps: 6,
    minLaps: 3,
    maxLaps: 9,
    estimatedMinutes: '6–8 dk',
    lengthRating: 2,
    difficultyRating: 2,
    tempoRating: 5,
    gravityScale: 1,
    roadWidth: 21,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'sunset',
    biome: 'coastal_sunset',
    palette: {
      skyTop: '#311042',
      skyBottom: '#fb923c',
      fogColor: '#f97316',
      fogDensity: 0.001,
      roadColor: '#27272a',
      curbPrimary: '#fb923c',
      curbSecondary: '#38bdf8',
      neonPrimary: '#f472b6',
      neonSecondary: '#22d3ee',
      ambientLight: '#fed7aa',
      sunLight: '#fdba74',
      sunIntensity: 1.45,
    },
    controlPoints: buildUniqueTrackTopology('coastal_peninsula_crescent', 920, 720, 4),
    nitroPads: [0.1, 0.28, 0.49, 0.72, 0.9],
    ramps: [
      { startT: 0.35, endT: 0.37, kind: 'small', lateralOffset: 0.4, widthRatio: 0.5, heightBoost: 8 },
      { startT: 0.79, endT: 0.81, kind: 'big', lateralOffset: 0, widthRatio: 0.85, heightBoost: 11 },
    ],
    surfaceZones: [{ startT: 0.33, endT: 0.43, surface: 'sand' }],
    acousticZones: [{ startT: 0.58, endT: 0.66, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'ss_beach_cut',
        entryT: 0.32,
        exitT: 0.39,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'sand',
        speedMultiplier: 1.05,
        label: 'Kumsal İskele Kestirmesi',
      },
    ],
    hazards: [],
  },

  // 8. SİBER TÜNEL
  {
    id: 'siber_tunel',
    index: 8,
    name: 'SİBER TÜNEL',
    subtitle: 'Kapalı 360° Manyetik Silindir Tüpler & Tirbuşon Akışı',
    description:
      'Pistin tamamına yakını üç yapraklı tirbuşon (trefoil) şeklinde kapalı siber silindir tünellerde geçer. Manyetik duvar sürüşleri ve saf hız!',
    lengthCategory: 'short',
    lengthMeters: 5800,
    defaultLaps: 6,
    minLaps: 3,
    maxLaps: 9,
    estimatedMinutes: '6–8 dk',
    lengthRating: 2,
    difficultyRating: 4,
    tempoRating: 5,
    gravityScale: 1,
    roadWidth: 20,
    defaultSurface: 'magnetic',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'cyber_tunnel',
    hasLoop: true,
    hasWallRide: true,
    palette: {
      skyTop: '#020617',
      skyBottom: '#0f172a',
      fogColor: '#082f49',
      fogDensity: 0.0014,
      roadColor: '#0b132b',
      curbPrimary: '#22d3ee',
      curbSecondary: '#a855f7',
      neonPrimary: '#06b6d4',
      neonSecondary: '#d946ef',
      ambientLight: '#38bdf8',
      sunLight: '#67e8f9',
      sunIntensity: 1.15,
    },
    controlPoints: buildUniqueTrackTopology('cyber_corkscrew_tube', 980, 980, 32),
    nitroPads: [0.05, 0.19, 0.34, 0.5, 0.66, 0.82, 0.94],
    ramps: [
      { startT: 0.2, endT: 0.28, kind: 'wall_ride', lateralOffset: -1, widthRatio: 0.6, heightBoost: 8, bankAngleDeg: 68 },
      { startT: 0.58, endT: 0.66, kind: 'spiral', lateralOffset: 1, widthRatio: 0.65, heightBoost: 10, bankAngleDeg: 60 },
    ],
    surfaceZones: [{ startT: 0.0, endT: 1.0, surface: 'magnetic' }],
    acousticZones: [{ startT: 0.05, endT: 0.95, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [],
    hazards: [],
  },

  // 9. KANYON
  {
    id: 'kanyon',
    index: 9,
    name: 'KANYON',
    subtitle: 'Bıçak Sırtı Kaya Geçitleri & 92m Uçurum Atlayışları',
    description:
      'Çok dar kaya sırtları, 92 metrelik baş döndürücü irtifa farkları, çelik asma köprüler ve uçurumların üzerinden uzun hava uçuşları.',
    lengthCategory: 'long',
    lengthMeters: 11400,
    defaultLaps: 3,
    minLaps: 2,
    maxLaps: 5,
    estimatedMinutes: '9–11 dk',
    lengthRating: 4,
    difficultyRating: 4,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 16.5,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'sunset',
    biome: 'canyon',
    palette: {
      skyTop: '#431407',
      skyBottom: '#fb923c',
      fogColor: '#9a3412',
      fogDensity: 0.0013,
      roadColor: '#292524',
      curbPrimary: '#f97316',
      curbSecondary: '#fef3c7',
      neonPrimary: '#fb923c',
      neonSecondary: '#facc15',
      ambientLight: '#fdba74',
      sunLight: '#ffedd5',
      sunIntensity: 1.5,
    },
    controlPoints: buildUniqueTrackTopology('canyon_razor_abyss', 1720, 1320, 12),
    nitroPads: [0.14, 0.36, 0.58, 0.8],
    ramps: [
      { startT: 0.18, endT: 0.205, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.9, heightBoost: 20 },
      { startT: 0.52, endT: 0.545, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 19 },
      { startT: 0.84, endT: 0.86, kind: 'big', lateralOffset: 0, widthRatio: 0.8, heightBoost: 13 },
    ],
    surfaceZones: [{ startT: 0.38, endT: 0.46, surface: 'sand' }],
    acousticZones: [{ startT: 0.5, endT: 0.58, acoustic: 'bridge' }],
    shortcuts: [
      {
        id: 'kn_ledge',
        entryT: 0.7,
        exitT: 0.75,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'sand',
        speedMultiplier: 1.08,
        label: 'Kaya Çıkıntısı Uçurum Hattı',
      },
    ],
    hazards: [],
  },

  // 10. YAĞMURLU ŞEHİR
  {
    id: 'yagmurlu_sehir',
    index: 10,
    name: 'YAĞMURLU ŞEHİR',
    subtitle: 'Sağanak Rıhtım, Ayna Yansımalı Asfalt & Kızaklama Su Birikintileri',
    description:
      'Gece sağanağında neon yansımalı ıslak rıhtım caddeleri ve derin su birikintileri. Birikintilere yüksek hızda girmek su sıçratır ve kızaklama (aquaplaning) yaratır!',
    lengthCategory: 'medium',
    lengthMeters: 7700,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '7–10 dk',
    lengthRating: 3,
    difficultyRating: 4,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 18.5,
    defaultSurface: 'wet_asphalt',
    defaultWeather: 'rain',
    defaultTimeOfDay: 'night',
    biome: 'rain_city',
    palette: {
      skyTop: '#060b19',
      skyBottom: '#1e293b',
      fogColor: '#0f172a',
      fogDensity: 0.002,
      roadColor: '#0f172a',
      curbPrimary: '#38bdf8',
      curbSecondary: '#818cf8',
      neonPrimary: '#60a5fa',
      neonSecondary: '#c084fc',
      ambientLight: '#475569',
      sunLight: '#93c5fd',
      sunIntensity: 0.95,
    },
    controlPoints: buildUniqueTrackTopology('rain_harbor_chicanes', 1200, 960, 6),
    nitroPads: [0.09, 0.29, 0.49, 0.71, 0.89],
    ramps: [{ startT: 0.42, endT: 0.44, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.8, heightBoost: 11 }],
    surfaceZones: [{ startT: 0.0, endT: 1.0, surface: 'wet_asphalt' }],
    acousticZones: [
      { startT: 0.18, endT: 0.26, acoustic: 'tunnel', isTunnelMesh: true },
      { startT: 0.4, endT: 0.47, acoustic: 'bridge' },
    ],
    shortcuts: [
      {
        id: 'ys_underpass',
        entryT: 0.62,
        exitT: 0.68,
        profile: 'safe_long',
        lateralSide: -1,
        surface: 'asphalt',
        speedMultiplier: 1.04,
        label: 'Kapalı Alt Geçit Kuru Asfalt',
      },
    ],
    hazards: [
      { t: 0.33, kind: 'water_splash', speed: 6, amplitude: 5 },
      { t: 0.74, kind: 'water_splash', speed: 6, amplitude: 5 },
    ],
  },

  // 11. ENDÜSTRİ BÖLGESİ
  {
    id: 'endustri_bolgesi',
    index: 11,
    name: 'ENDÜSTRİ BÖLGESİ',
    subtitle: '90° Konteyner Limanı Labirenti & Çarpışmalı Yük Trenleri',
    description:
      'Dik açılı konteyner rıhtım koridorları, dev liman vinçleri ve hemzemin geçitlerden geçen fiziksel çarpışmalı ağır yük trenleri!',
    lengthCategory: 'short',
    lengthMeters: 5600,
    defaultLaps: 6,
    minLaps: 3,
    maxLaps: 9,
    estimatedMinutes: '7–9 dk',
    lengthRating: 2,
    difficultyRating: 3,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 19,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'sunset',
    biome: 'industrial_port',
    palette: {
      skyTop: '#1e293b',
      skyBottom: '#b45309',
      fogColor: '#334155',
      fogDensity: 0.0016,
      roadColor: '#27272a',
      curbPrimary: '#facc15',
      curbSecondary: '#18181b',
      neonPrimary: '#f59e0b',
      neonSecondary: '#38bdf8',
      ambientLight: '#94a3b8',
      sunLight: '#fbbf24',
      sunIntensity: 1.2,
    },
    controlPoints: buildUniqueTrackTopology('industrial_dock_grid', 960, 780, 4),
    nitroPads: [0.12, 0.35, 0.59, 0.83],
    ramps: [
      { startT: 0.27, endT: 0.29, kind: 'big', lateralOffset: 0.3, widthRatio: 0.6, heightBoost: 12 },
      { startT: 0.73, endT: 0.75, kind: 'small', lateralOffset: -0.3, widthRatio: 0.6, heightBoost: 8 },
    ],
    surfaceZones: [],
    acousticZones: [{ startT: 0.44, endT: 0.52, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'eb_container_ramp',
        entryT: 0.25,
        exitT: 0.31,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'asphalt',
        speedMultiplier: 1.09,
        label: 'Konteyner Üstü Vinç Rampası',
      },
    ],
    hazards: [
      { t: 0.16, kind: 'moving_train', speed: 1.8, amplitude: 11 },
      { t: 0.62, kind: 'moving_train', speed: 2.1, amplitude: 11 },
    ],
  },

  // 12. YÜKSEK GÖKYÜZÜ
  {
    id: 'yuksek_gokyuzu',
    index: 12,
    name: 'YÜKSEK GÖKYÜZÜ',
    subtitle: '5 Uçan Gökyüzü Adası, Bariyersiz Platformlar & Bulut Denizi',
    description:
      'Bulutların üzerinde asılı 5 ayrı gökyüzü platformu! Bariyersiz kesimlerde pistten taşarsan bulut boşluğuna düşersin; spiral yollar ve dev uçuşlarla dolu.',
    lengthCategory: 'long',
    lengthMeters: 11900,
    defaultLaps: 3,
    minLaps: 2,
    maxLaps: 5,
    estimatedMinutes: '8–11 dk',
    lengthRating: 4,
    difficultyRating: 5,
    tempoRating: 5,
    gravityScale: 0.92,
    roadWidth: 20,
    defaultSurface: 'magnetic',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'day',
    biome: 'sky_platforms',
    hasWallRide: true,
    palette: {
      skyTop: '#0284c7',
      skyBottom: '#f0f9ff',
      fogColor: '#e0f2fe',
      fogDensity: 0.0009,
      roadColor: '#1e293b',
      curbPrimary: '#38bdf8',
      curbSecondary: '#f59e0b',
      neonPrimary: '#0ea5e9',
      neonSecondary: '#facc15',
      ambientLight: '#f8fafc',
      sunLight: '#ffffff',
      sunIntensity: 1.6,
    },
    controlPoints: buildUniqueTrackTopology('sky_floating_islands', 1740, 1460, 165),
    nitroPads: [0.07, 0.23, 0.41, 0.59, 0.76, 0.92],
    ramps: [
      { startT: 0.15, endT: 0.18, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.95, heightBoost: 23 },
      { startT: 0.47, endT: 0.53, kind: 'spiral', lateralOffset: 0, widthRatio: 0.9, heightBoost: 14, bankAngleDeg: 48 },
      { startT: 0.79, endT: 0.82, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.9, heightBoost: 21 },
    ],
    surfaceZones: [],
    acousticZones: [{ startT: 0.0, endT: 1.0, acoustic: 'open' }],
    shortcuts: [],
    hazards: [{ t: 0.65, kind: 'moving_platform', speed: 1.6, amplitude: 6.5 }],
  },

  // 13. ESKİ AVRUPA ŞEHRİ
  {
    id: 'eski_avrupa',
    index: 13,
    name: 'ESKİ AVRUPA ŞEHRİ',
    subtitle: '15m Dar Arnavut Kaldırımı Sokaklar, Saat Kulesi & Kemer Köprüler',
    description:
      'Oyunun en dar ve en teknik sürüş odaklı pisti! Arnavut kaldırımlı sarsıntılı taş sokaklar, katedral meydanları ve hassas frenleme gerektiren şikanlar.',
    lengthCategory: 'short',
    lengthMeters: 4950,
    defaultLaps: 6,
    minLaps: 3,
    maxLaps: 10,
    estimatedMinutes: '6–9 dk',
    lengthRating: 2,
    difficultyRating: 4,
    tempoRating: 3,
    gravityScale: 1,
    roadWidth: 15.2,
    defaultSurface: 'cobblestone',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'day',
    biome: 'old_europe',
    palette: {
      skyTop: '#1d4ed8',
      skyBottom: '#dbeafe',
      fogColor: '#cbd5e1',
      fogDensity: 0.0012,
      roadColor: '#44403c',
      curbPrimary: '#d6d3d1',
      curbSecondary: '#b45309',
      neonPrimary: '#fbbf24',
      neonSecondary: '#f59e0b',
      ambientLight: '#fef3c7',
      sunLight: '#fffbeb',
      sunIntensity: 1.4,
    },
    controlPoints: buildUniqueTrackTopology('europe_star_piazzas', 840, 680, 6),
    nitroPads: [0.16, 0.45, 0.78],
    ramps: [{ startT: 0.54, endT: 0.56, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.75, heightBoost: 9 }],
    surfaceZones: [{ startT: 0.0, endT: 1.0, surface: 'cobblestone' }],
    acousticZones: [
      { startT: 0.1, endT: 0.45, acoustic: 'city' },
      { startT: 0.52, endT: 0.6, acoustic: 'bridge' },
    ],
    shortcuts: [
      {
        id: 'ea_courtyard',
        entryT: 0.28,
        exitT: 0.34,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'cobblestone',
        speedMultiplier: 1.07,
        label: 'Katedral Avlusu Dar Kemer',
      },
    ],
    hazards: [],
  },

  // 14. BATIK ŞEHİR
  {
    id: 'batik_sehir',
    index: 14,
    name: 'BATIK ŞEHİR',
    subtitle: '-38m Okyanus Tabanı Cam Tünelleri & Su Altı Biyokubbeleri',
    description:
      'Su üstündeki yıkık bulvarlardan -38 metre derinlikteki okyanus tabanı cam akvaryum tünellerine ve batık metro istasyonuna dalan eşsiz rota.',
    lengthCategory: 'medium',
    lengthMeters: 8400,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '8–10 dk',
    lengthRating: 4,
    difficultyRating: 3,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 19,
    defaultSurface: 'wet_asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'sunken_city',
    palette: {
      skyTop: '#042f2e',
      skyBottom: '#0e7490',
      fogColor: '#083344',
      fogDensity: 0.002,
      roadColor: '#162436',
      curbPrimary: '#2dd4bf',
      curbSecondary: '#0284c7',
      neonPrimary: '#2dd4bf',
      neonSecondary: '#38bdf8',
      ambientLight: '#5eead4',
      sunLight: '#67e8f9',
      sunIntensity: 1.1,
    },
    controlPoints: buildUniqueTrackTopology('sunken_abyssal_trench', 1320, 1040, 10),
    nitroPads: [0.11, 0.32, 0.53, 0.75, 0.92],
    ramps: [
      { startT: 0.22, endT: 0.24, kind: 'big', lateralOffset: 0, widthRatio: 0.8, heightBoost: 13 },
      { startT: 0.69, endT: 0.715, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 15 },
    ],
    surfaceZones: [{ startT: 0.33, endT: 0.67, surface: 'asphalt' }],
    acousticZones: [{ startT: 0.32, endT: 0.68, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'bs_metro_tube',
        entryT: 0.44,
        exitT: 0.51,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'wet_asphalt',
        speedMultiplier: 1.07,
        label: 'Batık Metro Ray Hattı',
      },
    ],
    hazards: [{ t: 0.16, kind: 'water_splash', speed: 9, amplitude: 5 }],
  },

  // 15. SONBAHAR DAĞI
  {
    id: 'sonbahar_dagi',
    index: 15,
    name: 'SONBAHAR DAĞI',
    subtitle: 'Ritmik 7-Dalgalı Japon Touge Drift Virajları & Dağ Sisi',
    description:
      'Kızıl akçaağaç yaprakları ve dağ sisi içinde birbirine bağlanan kesintisiz S-drift virajları ve ahşap vadi köprüleri.',
    lengthCategory: 'medium',
    lengthMeters: 8100,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '7–10 dk',
    lengthRating: 3,
    difficultyRating: 3,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 18,
    defaultSurface: 'asphalt',
    defaultWeather: 'fog',
    defaultTimeOfDay: 'sunset',
    biome: 'autumn_mountain',
    palette: {
      skyTop: '#7c2d12',
      skyBottom: '#fdba74',
      fogColor: '#c2410c',
      fogDensity: 0.0018,
      roadColor: '#292524',
      curbPrimary: '#ea580c',
      curbSecondary: '#fef3c7',
      neonPrimary: '#fb923c',
      neonSecondary: '#facc15',
      ambientLight: '#fed7aa',
      sunLight: '#ffedd5',
      sunIntensity: 1.35,
    },
    controlPoints: buildUniqueTrackTopology('autumn_touge_sbends', 1240, 990, 28),
    nitroPads: [0.15, 0.41, 0.68, 0.9],
    ramps: [{ startT: 0.56, endT: 0.58, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.8, heightBoost: 11 }],
    surfaceZones: [],
    acousticZones: [{ startT: 0.53, endT: 0.61, acoustic: 'bridge' }],
    shortcuts: [
      {
        id: 'sd_timber_road',
        entryT: 0.3,
        exitT: 0.36,
        profile: 'safe_long',
        lateralSide: -1,
        surface: 'mud',
        speedMultiplier: 1.02,
        label: 'Orman Oduncu Yan Yolu',
      },
    ],
    hazards: [],
  },

  // 16. ÇÖKMÜŞ METROPOL
  {
    id: 'cokmus_metropol',
    index: 16,
    name: 'ÇÖKMÜŞ METROPOL',
    subtitle: 'Devrilmiş Gökdelenler, Kırık Viyadükler & Yer Altı Metro Çukuru',
    description:
      'Terk edilmiş şehirde devrilmiş binaların altından geçen kırık otoyollar ve -18m yer altı karanlık metro tüneline inen sert rampa geçişleri.',
    lengthCategory: 'medium',
    lengthMeters: 8500,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '8–10 dk',
    lengthRating: 4,
    difficultyRating: 4,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 18.5,
    defaultSurface: 'asphalt',
    defaultWeather: 'fog',
    defaultTimeOfDay: 'day',
    biome: 'ruined_metro',
    palette: {
      skyTop: '#334155',
      skyBottom: '#94a3b8',
      fogColor: '#475669',
      fogDensity: 0.0018,
      roadColor: '#27272a',
      curbPrimary: '#eab308',
      curbSecondary: '#52525b',
      neonPrimary: '#a3e635',
      neonSecondary: '#facc15',
      ambientLight: '#cbd5e1',
      sunLight: '#e2e8f0',
      sunIntensity: 1.15,
    },
    controlPoints: buildUniqueTrackTopology('ruined_tilted_viaduct', 1340, 1040, 16),
    nitroPads: [0.09, 0.31, 0.52, 0.74, 0.91],
    ramps: [
      { startT: 0.19, endT: 0.215, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 17 },
      { startT: 0.63, endT: 0.65, kind: 'big', lateralOffset: -0.2, widthRatio: 0.7, heightBoost: 13 },
    ],
    surfaceZones: [{ startT: 0.42, endT: 0.58, surface: 'cobblestone' }],
    acousticZones: [{ startT: 0.42, endT: 0.6, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [
      {
        id: 'cm_collapsed_mall',
        entryT: 0.72,
        exitT: 0.78,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'asphalt',
        speedMultiplier: 1.08,
        label: 'Yıkık AVM Çatı Rampası',
      },
    ],
    hazards: [{ t: 0.35, kind: 'collapsing_road', speed: 1.1, amplitude: 4 }],
  },

  // 17. AY ÜSSÜ
  {
    id: 'ay_ussu',
    index: 17,
    name: 'AY ÜSSÜ',
    subtitle: '0.58G Düşük Yerçekimi, Ay Kraterleri & Biyokubbe Kolonisi',
    description:
      '0.58G düşük yerçekimi fiziğiyle rampalardan yüzlerce metre süzüldüğün Ay kraterleri, basınçlı jeodezik kubbeler ve uzayda parlayan Dünya manzarası!',
    lengthCategory: 'long',
    lengthMeters: 12400,
    defaultLaps: 2,
    minLaps: 1,
    maxLaps: 5,
    estimatedMinutes: '7–10 dk',
    lengthRating: 4,
    difficultyRating: 4,
    tempoRating: 5,
    gravityScale: 0.58,
    roadWidth: 21,
    defaultSurface: 'lunar',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'lunar_base',
    hasWallRide: true,
    palette: {
      skyTop: '#000000',
      skyBottom: '#070b14',
      fogColor: '#070b14',
      fogDensity: 0.0004,
      roadColor: '#334155',
      curbPrimary: '#38bdf8',
      curbSecondary: '#e2e8f0',
      neonPrimary: '#38bdf8',
      neonSecondary: '#a855f7',
      ambientLight: '#94a3b8',
      sunLight: '#f8fafc',
      sunIntensity: 1.65,
    },
    controlPoints: buildUniqueTrackTopology('lunar_crater_domes', 1780, 1460, 18),
    nitroPads: [0.08, 0.24, 0.42, 0.6, 0.78, 0.93],
    ramps: [
      { startT: 0.16, endT: 0.19, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.95, heightBoost: 20 },
      { startT: 0.49, endT: 0.54, kind: 'wall_ride', lateralOffset: 1, widthRatio: 0.6, heightBoost: 9, bankAngleDeg: 58 },
      { startT: 0.76, endT: 0.79, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.95, heightBoost: 22 },
    ],
    surfaceZones: [
      { startT: 0.28, endT: 0.58, surface: 'magnetic' },
      { startT: 0.58, endT: 0.92, surface: 'lunar' },
    ],
    acousticZones: [{ startT: 0.28, endT: 0.56, acoustic: 'tunnel', isTunnelMesh: true }],
    shortcuts: [],
    hazards: [],
  },

  // 18. FIRTINA ADASI
  {
    id: 'firtina_adasi',
    index: 18,
    name: 'FIRTINA ADASI',
    subtitle: '4 Tropik Ada, Kasırga Dalgaları, Şimşekler & Dar Köprüler',
    description:
      'Kasırga ve yıldırımlar altında 4 kayalık adayı birbirine bağlayan dar okyanus köprüleri. Dev dalga serpintileri ve fırtına rüzgârı sürüşü doğrudan etkiler!',
    lengthCategory: 'medium',
    lengthMeters: 8800,
    defaultLaps: 4,
    minLaps: 2,
    maxLaps: 7,
    estimatedMinutes: '8–11 dk',
    lengthRating: 4,
    difficultyRating: 4,
    tempoRating: 4,
    gravityScale: 1,
    roadWidth: 17.5,
    defaultSurface: 'wet_asphalt',
    defaultWeather: 'storm',
    defaultTimeOfDay: 'night',
    biome: 'storm_island',
    palette: {
      skyTop: '#020617',
      skyBottom: '#1e293b',
      fogColor: '#0f172a',
      fogDensity: 0.0022,
      roadColor: '#1e293b',
      curbPrimary: '#22d3ee',
      curbSecondary: '#facc15',
      neonPrimary: '#38bdf8',
      neonSecondary: '#fde047',
      ambientLight: '#64748b',
      sunLight: '#bae6fd',
      sunIntensity: 1.0,
    },
    controlPoints: buildUniqueTrackTopology('storm_atoll_causeways', 1380, 1080, 8),
    nitroPads: [0.11, 0.34, 0.56, 0.79],
    ramps: [
      { startT: 0.24, endT: 0.265, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.8, heightBoost: 15 },
      { startT: 0.68, endT: 0.705, kind: 'big', lateralOffset: 0, widthRatio: 0.8, heightBoost: 13 },
    ],
    surfaceZones: [
      { startT: 0.4, endT: 0.52, surface: 'mud' },
      { startT: 0.8, endT: 0.88, surface: 'sand' },
    ],
    acousticZones: [
      { startT: 0.2, endT: 0.29, acoustic: 'bridge' },
      { startT: 0.66, endT: 0.74, acoustic: 'bridge' },
    ],
    shortcuts: [
      {
        id: 'fa_lighthouse_cliff',
        entryT: 0.58,
        exitT: 0.64,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'mud',
        speedMultiplier: 1.08,
        label: 'Deniz Feneri Kayalık Kestirmesi',
      },
    ],
    hazards: [
      { t: 0.25, kind: 'water_splash', speed: 12, amplitude: 6 },
      { t: 0.71, kind: 'sandstorm_gust', speed: 15, amplitude: 8 },
    ],
  },

  // 19. MEGA OTOYOL (12–15 DK DEV ENDURANCE ROTASI)
  {
    id: 'mega_otoyol',
    index: 19,
    name: 'MEGA OTOYOL',
    subtitle: '46.5 KM Yonca Kavşaklı Süper Otoyol & Canlı Trafik Makası',
    description:
      'Oyunun en uzun, en geniş (24m) ve en yüksek son hızlara (410+ km/s) ulaşılabilen 12–15 dakikalık dev otoyol maratonu! Akan trafik araçları arasından makas at.',
    lengthCategory: 'mega',
    lengthMeters: 46500,
    defaultLaps: 1,
    minLaps: 1,
    maxLaps: 3,
    estimatedMinutes: '12–15 dk',
    lengthRating: 5,
    difficultyRating: 3,
    tempoRating: 5,
    isPointToPoint: false,
    gravityScale: 1,
    roadWidth: 24.5,
    defaultSurface: 'asphalt',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'mega_highway',
    palette: {
      skyTop: '#050816',
      skyBottom: '#1e1b4b',
      fogColor: '#0f172a',
      fogDensity: 0.0009,
      roadColor: '#18181b',
      curbPrimary: '#f59e0b',
      curbSecondary: '#f8fafc',
      neonPrimary: '#fbbf24',
      neonSecondary: '#a855f7',
      ambientLight: '#64748b',
      sunLight: '#fde68a',
      sunIntensity: 1.15,
    },
    controlPoints: buildUniqueTrackTopology('mega_cloverleaf_express', 6100, 4750, 20),
    nitroPads: [0.05, 0.13, 0.21, 0.29, 0.38, 0.47, 0.56, 0.65, 0.74, 0.83, 0.92],
    ramps: [
      { startT: 0.25, endT: 0.26, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 14 },
      { startT: 0.55, endT: 0.56, kind: 'big', lateralOffset: 0, widthRatio: 0.85, heightBoost: 13 },
      { startT: 0.82, endT: 0.83, kind: 'bridge_jump', lateralOffset: 0, widthRatio: 0.85, heightBoost: 15 },
    ],
    surfaceZones: [],
    acousticZones: [
      { startT: 0.12, endT: 0.2, acoustic: 'tunnel', isTunnelMesh: true },
      { startT: 0.42, endT: 0.5, acoustic: 'bridge' },
      { startT: 0.68, endT: 0.76, acoustic: 'tunnel', isTunnelMesh: true },
    ],
    shortcuts: [
      {
        id: 'mo_express_upper',
        entryT: 0.32,
        exitT: 0.38,
        profile: 'safe_long',
        lateralSide: 1,
        surface: 'asphalt',
        speedMultiplier: 1.05,
        label: 'Üst Kat Ekspres Hız Şeridi',
      },
      {
        id: 'mo_service_cut',
        entryT: 0.77,
        exitT: 0.81,
        profile: 'risky_fast',
        lateralSide: -1,
        surface: 'asphalt',
        speedMultiplier: 1.09,
        label: 'Bakım Tüneli Keskin Kestirme',
      },
    ],
    hazards: [
      { t: 0.14, kind: 'traffic_drone', speed: 35, amplitude: 8 },
      { t: 0.34, kind: 'traffic_drone', speed: 38, amplitude: 8 },
      { t: 0.58, kind: 'traffic_drone', speed: 36, amplitude: 8 },
      { t: 0.84, kind: 'traffic_drone', speed: 40, amplitude: 8 },
    ],
  },

  // 20. ARCADE CHAOS
  {
    id: 'arcade_chaos',
    index: 20,
    name: 'ARCADE CHAOS',
    subtitle: 'Pretzel Üçlü Kesişim, 70° Duvar Sürüşleri, Looplar & Dönen Platformlar',
    description:
      'Oyunun en çılgın final pisti! Kendi üstünden üç kez kesişen pretzel rotası, 70° dikey duvar sürüşleri, 360° looplar, dönen platformlar ve 80m irtifa dalışları!',
    lengthCategory: 'long',
    lengthMeters: 13200,
    defaultLaps: 3,
    minLaps: 1,
    maxLaps: 5,
    estimatedMinutes: '10–13 dk',
    lengthRating: 5,
    difficultyRating: 5,
    tempoRating: 5,
    gravityScale: 0.95,
    roadWidth: 20.5,
    defaultSurface: 'magnetic',
    defaultWeather: 'clear',
    defaultTimeOfDay: 'night',
    biome: 'arcade_chaos',
    hasLoop: true,
    hasWallRide: true,
    palette: {
      skyTop: '#0f0326',
      skyBottom: '#4c1d95',
      fogColor: '#2e1065',
      fogDensity: 0.0012,
      roadColor: '#170f2e',
      curbPrimary: '#ec4899',
      curbSecondary: '#22d3ee',
      neonPrimary: '#f43f5e',
      neonSecondary: '#a855f7',
      ambientLight: '#a78bfa',
      sunLight: '#f472b6',
      sunIntensity: 1.3,
    },
    controlPoints: buildUniqueTrackTopology('chaos_pretzel_loops', 1860, 1520, 68),
    nitroPads: [0.06, 0.17, 0.29, 0.42, 0.55, 0.68, 0.81, 0.93],
    ramps: [
      { startT: 0.12, endT: 0.15, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.92, heightBoost: 23 },
      { startT: 0.28, endT: 0.35, kind: 'wall_ride', lateralOffset: -1, widthRatio: 0.65, heightBoost: 10, bankAngleDeg: 72 },
      { startT: 0.5, endT: 0.56, kind: 'spiral', lateralOffset: 1, widthRatio: 0.85, heightBoost: 15, bankAngleDeg: 58 },
      { startT: 0.74, endT: 0.77, kind: 'high_jump', lateralOffset: 0, widthRatio: 0.92, heightBoost: 25 },
      { startT: 0.88, endT: 0.92, kind: 'wall_ride', lateralOffset: 1, widthRatio: 0.65, heightBoost: 9, bankAngleDeg: 68 },
    ],
    surfaceZones: [{ startT: 0.0, endT: 1.0, surface: 'magnetic' }],
    acousticZones: [
      { startT: 0.2, endT: 0.27, acoustic: 'tunnel', isTunnelMesh: true },
      { startT: 0.6, endT: 0.68, acoustic: 'tunnel', isTunnelMesh: true },
    ],
    shortcuts: [
      {
        id: 'ac_sky_rail',
        entryT: 0.38,
        exitT: 0.44,
        profile: 'risky_fast',
        lateralSide: 1,
        surface: 'magnetic',
        speedMultiplier: 1.12,
        label: 'Bariyersiz Hiper Ray Atlama Hattı',
      },
    ],
    hazards: [
      { t: 0.46, kind: 'moving_platform', speed: 2.1, amplitude: 7.5 },
      { t: 0.83, kind: 'moving_platform', speed: 1.9, amplitude: 6.5 },
    ],
  },
];

export const TRACKS_BY_ID: Record<string, TrackSpec> = Object.fromEntries(
  TRACKS_CATALOG.map((t) => [t.id, t])
);

export function getTrackSpec(trackId: string): TrackSpec {
  return TRACKS_BY_ID[trackId] || TRACKS_CATALOG[0];
}

export function pickRandomTrackExcludingRecent(recentTrackIds: string[]): TrackSpec {
  const excluded = new Set((recentTrackIds || []).slice(0, 3));
  const pool = TRACKS_CATALOG.filter((t) => !excluded.has(t.id));
  const candidates = pool.length > 0 ? pool : TRACKS_CATALOG;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
