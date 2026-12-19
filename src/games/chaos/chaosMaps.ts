import type {
  ChaosMapSpec,
  ChaosPlatformDef,
  ChaosPlatformMaterial,
  ChaosRoundCount,
} from './types';

/** Helper to generate a clean hexagonal collapse tile arena (classic Fall Guys Hex-a-Gone / Crownfall!) */
function buildHexGrid(
  prefix: string,
  centerX: number,
  y: number,
  centerZ: number,
  rings: number,
  tileRadius: number,
  material: ChaosPlatformMaterial,
  colorA: string,
  colorB: string,
  rimColor: string
): ChaosPlatformDef[] {
  const out: ChaosPlatformDef[] = [];
  const dx = tileRadius * 1.92;
  const dz = tileRadius * 1.68;
  let idx = 0;
  for (let r = -rings; r <= rings; r++) {
    for (let q = -rings; q <= rings; q++) {
      if (Math.abs(r + q) > rings) continue;
      const x = centerX + (q + r * 0.5) * dx;
      const z = centerZ + r * dz;
      out.push({
        id: `${prefix}_hex_${idx++}`,
        x,
        y,
        z,
        hx: tileRadius,
        hy: 0.28,
        hz: tileRadius,
        isHex: true,
        kind: 'hex_collapse',
        material,
        colorA: (Math.abs(r + q) % 2 === 0 ? colorA : colorB),
        colorB,
        rimColor,
      });
    }
  }
  return out;
}

/** Helper to build a standard glossy start pad + finish podium */
function makeStartPad(
  z: number,
  mat: ChaosPlatformMaterial,
  colorA: string,
  colorB: string,
  rimColor: string,
  width = 7.5
): ChaosPlatformDef {
  return {
    id: 'start_pad',
    x: 0,
    y: 0,
    z,
    hx: width,
    hy: 0.65,
    hz: 4.5,
    kind: 'static',
    material: mat,
    colorA,
    colorB,
    rimColor,
    isCheckpoint: true,
  };
}

function makeFinishPad(
  z: number,
  y: number,
  mat: ChaosPlatformMaterial,
  colorA: string,
  colorB: string,
  rimColor: string,
  width = 7.2
): ChaosPlatformDef {
  return {
    id: 'finish_pad',
    x: 0,
    y,
    z,
    hx: width,
    hy: 0.75,
    hz: 4.6,
    kind: 'static',
    material: mat,
    colorA,
    colorB,
    rimColor,
    isFinish: true,
  };
}

/**
 * ALL 30 HANDCRAFTED, ARCHITECTURALLY DISTINCT 3D CHAOS PARKOUR MAPS
 * Every map has unique layout geometry, unique obstacles, unique sky/lighting, and unique world props.
 */
export const CHAOS_MAPS: ChaosMapSpec[] = [
  // -------------------------------------------------------------------------
  // 01 – JELLY HILLS (Bouncy pastel jelly drums, spinning candy bars, slippery ramps)
  // -------------------------------------------------------------------------
  {
    id: 1,
    slug: 'jelly_hills',
    name: 'JELLY HILLS',
    subtitle: 'Zıplayan dev jelibon tepeleri ve kaygan şeker rampaları',
    archetype: 'race',
    difficulty: 1,
    durationSec: 85,
    skyTop: '#38bdf8',
    skyMid: '#fbcfe8',
    skyBottom: '#fef08a',
    fogColor: '#f5d0fe',
    fogDensity: 0.0045,
    sunColor: '#fffbeb',
    ambientColor: '#f9a8d4',
    scenery: 'jelly_blimps',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -74,
    platforms: [
      makeStartPad(0, 'vinyl_chevron', '#f472b6', '#fb7185', '#fef08a'),
      // Glossy bounce jelly drums across a pastel gap
      { id: 'jh_b1', x: -3.4, y: 0.3, z: -9, hx: 2.3, hy: 0.7, hz: 2.3, isCircle: true, kind: 'bounce_drum', bouncePower: 13.8, material: 'jelly', colorA: '#84cc16', colorB: '#f472b6', rimColor: '#fef08a' },
      { id: 'jh_b2', x: 0, y: 0.6, z: -13.5, hx: 2.5, hy: 0.7, hz: 2.5, isCircle: true, kind: 'bounce_drum', bouncePower: 14.2, material: 'jelly', colorA: '#38bdf8', colorB: '#f472b6', rimColor: '#ffffff' },
      { id: 'jh_b3', x: 3.4, y: 0.3, z: -9, hx: 2.3, hy: 0.7, hz: 2.3, isCircle: true, kind: 'bounce_drum', bouncePower: 13.8, material: 'jelly', colorA: '#fb923c', colorB: '#fef08a', rimColor: '#ffffff' },
      // Mid island with spinning candy bar & checkpoint
      { id: 'jh_m1', x: 0, y: 1.5, z: -24, hx: 6.5, hy: 0.7, hz: 6.5, isCircle: true, kind: 'static', material: 'vinyl_radial', colorA: '#fb923c', colorB: '#facc15', rimColor: '#ec4899', isCheckpoint: true },
      // Twin moving jelly islands
      { id: 'jh_mv1', x: -2.8, y: 1.9, z: -36, hx: 2.9, hy: 0.6, hz: 3.2, kind: 'moving', moveAxis: 'x', moveAmp: 2.4, moveSpeed: 1.4, movePhase: 0, material: 'jelly', colorA: '#a855f7', colorB: '#f472b6', rimColor: '#67e8f9' },
      { id: 'jh_mv2', x: 2.8, y: 2.4, z: -44, hx: 2.9, hy: 0.6, hz: 3.2, kind: 'moving', moveAxis: 'x', moveAmp: 2.4, moveSpeed: 1.4, movePhase: 3.1, material: 'jelly', colorA: '#ec4899', colorB: '#fde047', rimColor: '#38bdf8' },
      // Slippery sugar uphill ramp to the finish!
      { id: 'jh_ramp', x: 0, y: 4.0, z: -57, hx: 5.5, hy: 0.65, hz: 8.5, slopeZ: -0.18, kind: 'ice', material: 'vinyl_stripes', colorA: '#38bdf8', colorB: '#f9a8d4', rimColor: '#ffe14d' },
      makeFinishPad(-74, 5.5, 'vinyl_chevron', '#22c55e', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 2.5, z: -24, length: 5.6, speed: 1.65, blades: 2, color: '#ec4899', style: 'bar' },
      { kind: 'hammer', x: -2.2, y: 5.5, z: -54, armLength: 3.6, speed: 1.9, phase: 0, color: '#f43f5e', style: 'lollipop' },
      { kind: 'hammer', x: 2.2, y: 6.2, z: -61, armLength: 3.6, speed: 1.9, phase: 2.2, color: '#38bdf8', style: 'lollipop' },
    ],
  },

  // -------------------------------------------------------------------------
  // 02 – WINDMILL CROSSING (Giant sweeping windmills, narrow timber bridges, seesaws)
  // -------------------------------------------------------------------------
  {
    id: 2,
    slug: 'windmill_crossing',
    name: 'WINDMILL CROSSING',
    subtitle: 'Dev yel değirmeni kanatları ve yüksek gökyüzü geçitleri',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#0284c7',
    skyMid: '#7dd3fc',
    skyBottom: '#fef3c7',
    fogColor: '#bae6fd',
    fogDensity: 0.004,
    sunColor: '#fff7d6',
    ambientColor: '#93c5fd',
    scenery: 'windmills_sky',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'wood', '#d97706', '#b45309', '#fef08a'),
      // Triple narrow timber walkways across sky gap
      { id: 'wc_n1', x: -4.2, y: 0, z: -12, hx: 1.25, hy: 0.5, hz: 7.5, kind: 'static', material: 'wood', colorA: '#b45309', colorB: '#92400e', rimColor: '#facc15' },
      { id: 'wc_n2', x: 0, y: 0.4, z: -12, hx: 1.45, hy: 0.5, hz: 7.5, kind: 'static', material: 'wood', colorA: '#d97706', colorB: '#b45309', rimColor: '#38bdf8' },
      { id: 'wc_n3', x: 4.2, y: 0, z: -12, hx: 1.25, hy: 0.5, hz: 7.5, kind: 'static', material: 'wood', colorA: '#b45309', colorB: '#92400e', rimColor: '#facc15' },
      // Giant Windmill Plaza 1
      { id: 'wc_p1', x: 0, y: 0.5, z: -27, hx: 7.2, hy: 0.7, hz: 7.2, kind: 'static', material: 'vinyl_stripes', colorA: '#fbbf24', colorB: '#f59e0b', rimColor: '#0284c7', isCheckpoint: true },
      // Twin seesaw bridges
      { id: 'wc_s1', x: -3.2, y: 0.8, z: -41, hx: 2.5, hy: 0.45, hz: 5.5, kind: 'seesaw', material: 'wood', colorA: '#ea580c', colorB: '#fed7aa', rimColor: '#0d224a' },
      { id: 'wc_s2', x: 3.2, y: 0.8, z: -41, hx: 2.5, hy: 0.45, hz: 5.5, kind: 'seesaw', material: 'wood', colorA: '#0284c7', colorB: '#bae6fd', rimColor: '#0d224a' },
      // Elevated rotating disc + giant final windmill gauntlet
      { id: 'wc_d1', x: 0, y: 1.3, z: -56, hx: 6.2, hy: 0.65, hz: 6.2, isCircle: true, kind: 'rotating_disc', spinSpeed: 0.9, material: 'vinyl_radial', colorA: '#38bdf8', colorB: '#facc15', rimColor: '#ffffff' },
      { id: 'wc_b2', x: 0, y: 1.8, z: -67, hx: 4.8, hy: 0.6, hz: 5.5, kind: 'static', material: 'wood', colorA: '#d97706', colorB: '#f59e0b', rimColor: '#ffe14d' },
      makeFinishPad(-78, 2.0, 'vinyl_chevron', '#10b981', '#fde047', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 1.6, z: -27, length: 6.2, speed: 1.8, blades: 4, color: '#ef4444', style: 'windmill' },
      { kind: 'spinner', x: 0, y: 2.3, z: -56, length: 5.4, speed: -1.6, blades: 2, color: '#f97316', style: 'bar' },
      { kind: 'spinner', x: 0, y: 2.8, z: -67, length: 4.6, speed: 2.1, blades: 4, color: '#ef4444', style: 'windmill' },
    ],
  },

  // -------------------------------------------------------------------------
  // 03 – SLIME FACTORY (Fast conveyors, crushing pistons, slime floor, updraft blowers)
  // -------------------------------------------------------------------------
  {
    id: 3,
    slug: 'slime_factory',
    name: 'SLIME FACTORY',
    subtitle: 'Üretim bantları, ezici pistonlar ve kaygan slime zemini',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#064e3b',
    skyMid: '#10b981',
    skyBottom: '#ec4899',
    fogColor: '#065f46',
    fogDensity: 0.006,
    sunColor: '#d1fae5',
    ambientColor: '#34d399',
    scenery: 'slime_pipes',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -76,
    platforms: [
      makeStartPad(0, 'metal_factory', '#334155', '#475569', '#84cc16'),
      // Opposing industrial conveyor belts!
      { id: 'sf_c1', x: -3.2, y: 0, z: -12, hx: 2.6, hy: 0.6, hz: 7.5, kind: 'conveyor', conveyorDir: [0, -1], conveyorSpeed: 6.2, material: 'vinyl_chevron', colorA: '#22c55e', colorB: '#15803d', rimColor: '#facc15' },
      { id: 'sf_c2', x: 3.2, y: 0, z: -12, hx: 2.6, hy: 0.6, hz: 7.5, kind: 'conveyor', conveyorDir: [0, 1], conveyorSpeed: 5.5, material: 'vinyl_chevron', colorA: '#f43f5e', colorB: '#be123c', rimColor: '#facc15' },
      // Piston gauntlet deck
      { id: 'sf_p1', x: 0, y: 0.4, z: -28, hx: 5.8, hy: 0.65, hz: 8.2, kind: 'static', material: 'metal_factory', colorA: '#475569', colorB: '#64748b', rimColor: '#ec4899', isCheckpoint: true },
      // Giant spinning factory gear
      { id: 'sf_g1', x: 0, y: 0.8, z: -43, hx: 5.8, hy: 0.6, hz: 5.8, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.25, material: 'vinyl_radial', colorA: '#f59e0b', colorB: '#334155', rimColor: '#84cc16' },
      // Slime-coated final climb with air pushers
      { id: 'sf_sl', x: 0, y: 2.2, z: -59, hx: 5.2, hy: 0.65, hz: 9.5, slopeZ: -0.15, kind: 'slime', material: 'jelly', colorA: '#ec4899', colorB: '#d946ef', rimColor: '#a3e635' },
      makeFinishPad(-76, 3.8, 'metal_factory', '#84cc16', '#22c55e', '#ffffff'),
    ],
    obstacles: [
      { kind: 'pusher', x: -5.2, y: 1.6, z: -24, hx: 1.8, hy: 1.1, hz: 1.4, axis: 'x', amplitude: 3.6, speed: 2.4, phase: 0, color: '#ef4444', style: 'piston' },
      { kind: 'pusher', x: 5.2, y: 1.6, z: -31, hx: 1.8, hy: 1.1, hz: 1.4, axis: 'x', amplitude: 3.6, speed: 2.4, phase: 2.6, color: '#facc15', style: 'piston' },
      { kind: 'fan', x: -4.8, y: 2.6, z: -56, radius: 3.8, dirX: 1, dirY: 0.15, dirZ: 0, strength: 13.5, color: '#38bdf8' },
      { kind: 'fan', x: 4.8, y: 3.2, z: -63, radius: 3.8, dirX: -1, dirY: 0.15, dirZ: 0, strength: 13.5, color: '#38bdf8' },
    ],
  },

  // -------------------------------------------------------------------------
  // 04 – FROZEN AVALANCHE (Rolling giant snowballs, icy slides, breakable ice tiles)
  // -------------------------------------------------------------------------
  {
    id: 4,
    slug: 'frozen_avalanche',
    name: 'FROZEN AVALANCHE',
    subtitle: 'Yuvarlanan dev kar topları, kırılabilir buz köprüleri',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#0c4a6e',
    skyMid: '#7dd3fc',
    skyBottom: '#f0f9ff',
    fogColor: '#bae6fd',
    fogDensity: 0.005,
    sunColor: '#ffffff',
    ambientColor: '#bae6fd',
    scenery: 'snow_peaks',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'ice', '#e0f2fe', '#bae6fd', '#0284c7'),
      // Steep icy ramp with giant snowballs tumbling down!
      { id: 'fa_r1', x: 0, y: 2.2, z: -15, hx: 6.2, hy: 0.7, hz: 10.5, slopeZ: -0.2, kind: 'ice', material: 'ice', colorA: '#bae6fd', colorB: '#7dd3fc', rimColor: '#ffffff' },
      { id: 'fa_mid', x: 0, y: 4.3, z: -30, hx: 6.4, hy: 0.7, hz: 4.5, kind: 'static', material: 'vinyl_stripes', colorA: '#38bdf8', colorB: '#ffffff', rimColor: '#0284c7', isCheckpoint: true },
      // Breakable hexagonal ice bridge!
      ...buildHexGrid('fa_ice', 0, 4.3, -44, 2, 1.85, 'ice', '#7dd3fc', '#e0f2fe', '#0284c7'),
      // Moving ice blocks to final summit
      { id: 'fa_m1', x: -2.6, y: 4.6, z: -59, hx: 2.7, hy: 0.6, hz: 3.5, kind: 'moving', moveAxis: 'x', moveAmp: 2.5, moveSpeed: 1.6, movePhase: 0, material: 'ice', colorA: '#38bdf8', colorB: '#ffffff', rimColor: '#facc15' },
      { id: 'fa_m2', x: 2.6, y: 5.0, z: -67, hx: 2.7, hy: 0.6, hz: 3.5, kind: 'moving', moveAxis: 'x', moveAmp: 2.5, moveSpeed: 1.6, movePhase: 3.0, material: 'ice', colorA: '#0ea5e9', colorB: '#e0f2fe', rimColor: '#facc15' },
      makeFinishPad(-78, 5.2, 'ice', '#22c55e', '#bae6fd', '#ffffff'),
    ],
    obstacles: [
      { kind: 'boulder', startX: -3.2, startY: 5.1, startZ: -25, endZ: -4, radius: 1.35, speed: 11, phase: 0, color: '#f8fafc', style: 'snowball' },
      { kind: 'boulder', startX: 0.4, startY: 5.1, startZ: -25, endZ: -4, radius: 1.45, speed: 12.5, phase: 1.1, color: '#e0f2fe', style: 'snowball' },
      { kind: 'boulder', startX: 3.5, startY: 5.1, startZ: -25, endZ: -4, radius: 1.35, speed: 10.5, phase: 2.2, color: '#f8fafc', style: 'snowball' },
      { kind: 'fan', x: 5.8, y: 5.5, z: -44, radius: 4.5, dirX: -1, dirY: 0.1, dirZ: 0, strength: 12, color: '#7dd3fc' },
    ],
  },

  // -------------------------------------------------------------------------
  // 05 – LAVA LIFT (Volcanic rising stone elevators, lava jets, collapsing basalt!)
  // -------------------------------------------------------------------------
  {
    id: 5,
    slug: 'lava_lift',
    name: 'LAVA LIFT',
    subtitle: 'Lavdan yükselen taş asansörler ve patlayan volkan sütunları',
    archetype: 'climb',
    difficulty: 2,
    durationSec: 95,
    skyTop: '#450a0a',
    skyMid: '#991b1b',
    skyBottom: '#f97316',
    fogColor: '#7f1d1d',
    fogDensity: 0.006,
    sunColor: '#fed7aa',
    ambientColor: '#fb923c',
    scenery: 'volcano_lava',
    gravityScale: 1,
    voidY: -7,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -74,
    platforms: [
      makeStartPad(0, 'volcanic', '#292524', '#44403c', '#f97316'),
      // Vertical lava elevators!
      { id: 'll_e1', x: -3.2, y: 1.5, z: -11, hx: 2.6, hy: 0.7, hz: 3.2, kind: 'moving', moveAxis: 'y', moveAmp: 2.4, moveSpeed: 1.3, movePhase: 0, material: 'volcanic', colorA: '#44403c', colorB: '#ea580c', rimColor: '#facc15' },
      { id: 'll_e2', x: 3.2, y: 1.5, z: -11, hx: 2.6, hy: 0.7, hz: 3.2, kind: 'moving', moveAxis: 'y', moveAmp: 2.4, moveSpeed: 1.3, movePhase: 3.1, material: 'volcanic', colorA: '#44403c', colorB: '#ea580c', rimColor: '#facc15' },
      { id: 'll_p1', x: 0, y: 3.8, z: -22, hx: 6.2, hy: 0.7, hz: 5.5, kind: 'static', material: 'volcanic', colorA: '#1c1917', colorB: '#dc2626', rimColor: '#fb923c', isCheckpoint: true },
      // Collapsing heated hex basalt bridge
      ...buildHexGrid('ll_hex', 0, 4.0, -37, 2, 1.75, 'volcanic', '#44403c', '#991b1b', '#f97316'),
      // Second lift pair rising to volcanic rim
      { id: 'll_e3', x: 0, y: 6.2, z: -53, hx: 4.0, hy: 0.7, hz: 4.0, kind: 'moving', moveAxis: 'y', moveAmp: 2.2, moveSpeed: 1.45, movePhase: 0.8, material: 'volcanic', colorA: '#292524', colorB: '#f97316', rimColor: '#fde047' },
      { id: 'll_b', x: 0, y: 8.2, z: -63, hx: 4.5, hy: 0.65, hz: 5.0, kind: 'static', material: 'volcanic', colorA: '#44403c', colorB: '#ea580c', rimColor: '#facc15' },
      makeFinishPad(-74, 8.5, 'volcanic', '#facc15', '#f97316', '#ffffff'),
    ],
    obstacles: [
      { kind: 'laser', x: 0, y: 4.8, z: -22, width: 5.8, period: 3.2, duty: 0.42, phase: 0, color: '#f97316', style: 'lava_jet' },
      { kind: 'boulder', startX: -1.8, startY: 9.2, startZ: -68, endZ: -58, radius: 1.15, speed: 9.5, phase: 0.4, color: '#7c2d12', style: 'rock' },
      { kind: 'spinner', x: 0, y: 9.1, z: -63, length: 4.2, speed: 1.9, blades: 2, color: '#ef4444', style: 'bar' },
    ],
  },

  // -------------------------------------------------------------------------
  // 06 – SKY FAN CITY (Giant updraft fans launching players across floating cloud islands!)
  // -------------------------------------------------------------------------
  {
    id: 6,
    slug: 'sky_fan_city',
    name: 'SKY FAN CITY',
    subtitle: 'Dev dikey fanlarla uçan bulut adaları arasında süzül',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#0284c7',
    skyMid: '#93c5fd',
    skyBottom: '#fde68a',
    fogColor: '#dbeafe',
    fogDensity: 0.004,
    sunColor: '#ffffff',
    ambientColor: '#bfdbfe',
    scenery: 'sky_city_balloons',
    gravityScale: 0.9,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'cloud', '#ffffff', '#e0f2fe', '#38bdf8'),
      // Giant updraft fan pad 1
      { id: 'sfc_f1', x: 0, y: 0, z: -10, hx: 4.2, hy: 0.65, hz: 4.2, isCircle: true, kind: 'bounce_drum', bouncePower: 16.5, material: 'vinyl_radial', colorA: '#38bdf8', colorB: '#ec4899', rimColor: '#10b981' },
      // High cloud island 1
      { id: 'sfc_c1', x: 0, y: 5.0, z: -24, hx: 6.2, hy: 0.7, hz: 6.2, isCircle: true, kind: 'static', material: 'cloud', colorA: '#f8fafc', colorB: '#bae6fd', rimColor: '#facc15', isCheckpoint: true },
      // Floating moving cloud stepping stones
      { id: 'sfc_m1', x: -3.5, y: 5.2, z: -36, hx: 2.8, hy: 0.6, hz: 2.8, isCircle: true, kind: 'moving', moveAxis: 'z', moveAmp: 2.8, moveSpeed: 1.4, movePhase: 0, material: 'cloud', colorA: '#ffffff', colorB: '#f9a8d4', rimColor: '#38bdf8' },
      { id: 'sfc_m2', x: 3.5, y: 5.2, z: -36, hx: 2.8, hy: 0.6, hz: 2.8, isCircle: true, kind: 'moving', moveAxis: 'z', moveAmp: 2.8, moveSpeed: 1.4, movePhase: 3.1, material: 'cloud', colorA: '#ffffff', colorB: '#fde047', rimColor: '#38bdf8' },
      // Skyway narrow bridge with giant cross-wind fans!
      { id: 'sfc_br', x: 0, y: 5.4, z: -52, hx: 3.6, hy: 0.6, hz: 10.5, kind: 'static', material: 'vinyl_chevron', colorA: '#fb923c', colorB: '#facc15', rimColor: '#ec4899' },
      // Final updraft jump pad
      { id: 'sfc_f2', x: 0, y: 5.5, z: -67, hx: 3.5, hy: 0.6, hz: 3.5, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'vinyl_radial', colorA: '#ec4899', colorB: '#38bdf8', rimColor: '#ffe14d' },
      makeFinishPad(-78, 8.2, 'cloud', '#22c55e', '#ffe14d', '#ffffff'),
    ],
    obstacles: [
      { kind: 'fan', x: 0, y: 1.2, z: -10, radius: 4.0, dirX: 0, dirY: 1, dirZ: -0.35, strength: 18, color: '#22d3ee' },
      { kind: 'fan', x: -5.2, y: 6.4, z: -48, radius: 4.2, dirX: 1, dirY: 0.12, dirZ: 0, strength: 14.5, color: '#38bdf8' },
      { kind: 'fan', x: 5.2, y: 6.4, z: -56, radius: 4.2, dirX: -1, dirY: 0.12, dirZ: 0, strength: 14.5, color: '#ec4899' },
      { kind: 'spinner', x: 0, y: 6.0, z: -24, length: 5.4, speed: 1.6, blades: 2, color: '#ec4899', style: 'windmill' },
    ],
  },

  // -------------------------------------------------------------------------
  // 07 – CANDY CONVEYOR (Turbo sugar belts, rotating candy rollers, bouncing wafers)
  // -------------------------------------------------------------------------
  {
    id: 7,
    slug: 'candy_conveyor',
    name: 'CANDY CONVEYOR',
    subtitle: 'Hızlı şeker bantları, dönen şeker silindirleri ve fırlatıcılar',
    archetype: 'race',
    difficulty: 2,
    durationSec: 85,
    skyTop: '#db2777',
    skyMid: '#f9a8d4',
    skyBottom: '#fef08a',
    fogColor: '#fbcfe8',
    fogDensity: 0.0045,
    sunColor: '#fffbeb',
    ambientColor: '#f9a8d4',
    scenery: 'candy_towers',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'candy', '#f472b6', '#ffffff', '#38bdf8'),
      { id: 'cc_t1', x: 0, y: 0, z: -13, hx: 5.6, hy: 0.65, hz: 8.5, kind: 'conveyor', conveyorDir: [0, -1], conveyorSpeed: 8.5, material: 'vinyl_chevron', colorA: '#ec4899', colorB: '#fde047', rimColor: '#ffffff' },
      { id: 'cc_mid', x: 0, y: 0.4, z: -28, hx: 6.2, hy: 0.65, hz: 5.5, kind: 'static', material: 'candy', colorA: '#38bdf8', colorB: '#ffffff', rimColor: '#f43f5e', isCheckpoint: true },
      // Reverse high-speed chocolate conveyor + boxing candy pushers
      { id: 'cc_t2', x: 0, y: 0.6, z: -44, hx: 5.4, hy: 0.65, hz: 9.5, kind: 'conveyor', conveyorDir: [0, 1], conveyorSpeed: 4.8, material: 'vinyl_stripes', colorA: '#78350f', colorB: '#f472b6', rimColor: '#ffe14d' },
      // Twin candy launchers
      { id: 'cc_b1', x: -2.8, y: 1.0, z: -60, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.8, material: 'candy', colorA: '#a855f7', colorB: '#ffffff', rimColor: '#facc15' },
      { id: 'cc_b2', x: 2.8, y: 1.0, z: -60, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.8, material: 'candy', colorA: '#22d3ee', colorB: '#ffffff', rimColor: '#facc15' },
      makeFinishPad(-78, 3.2, 'candy', '#22c55e', '#f472b6', '#ffffff'),
    ],
    obstacles: [
      { kind: 'pusher', x: -5.4, y: 1.6, z: -40, hx: 1.9, hy: 1.1, hz: 1.5, axis: 'x', amplitude: 3.4, speed: 2.3, phase: 0, color: '#f43f5e', style: 'boxing' },
      { kind: 'pusher', x: 5.4, y: 1.6, z: -47, hx: 1.9, hy: 1.1, hz: 1.5, axis: 'x', amplitude: 3.4, speed: 2.3, phase: 2.8, color: '#38bdf8', style: 'boxing' },
      { kind: 'hammer', x: 0, y: 3.4, z: -14, armLength: 3.8, speed: 2.2, phase: 0, color: '#ec4899', style: 'lollipop' },
      { kind: 'spinner', x: 0, y: 1.4, z: -28, length: 5.2, speed: 1.9, blades: 2, color: '#a855f7', style: 'bar' },
    ],
  },

  // -------------------------------------------------------------------------
  // 08 – PIRATE SHIPWRECK (Ship decks, swinging giant anchors, wave lifts, cannons)
  // -------------------------------------------------------------------------
  {
    id: 8,
    slug: 'pirate_shipwreck',
    name: 'PIRATE SHIPWRECK',
    subtitle: 'Korsan gemi güverteleri, sallanan çapalar ve dalga platformları',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#0369a1',
    skyMid: '#38bdf8',
    skyBottom: '#fcd34d',
    fogColor: '#7dd3fc',
    fogDensity: 0.0045,
    sunColor: '#fff7d6',
    ambientColor: '#67e8f9',
    scenery: 'pirate_ocean',
    gravityScale: 1,
    voidY: -7,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -76,
    platforms: [
      makeStartPad(0, 'ship_deck', '#92400e', '#78350f', '#fbbf24'),
      // Bobbing wooden ship hull deck 1
      { id: 'ps_d1', x: 0, y: 0.2, z: -15, hx: 5.5, hy: 0.7, hz: 9.0, kind: 'moving', moveAxis: 'y', moveAmp: 0.9, moveSpeed: 1.5, movePhase: 0, material: 'ship_deck', colorA: '#b45309', colorB: '#78350f', rimColor: '#f59e0b' },
      // Gangplank balance seesaw
      { id: 'ps_gp', x: 0, y: 0.6, z: -31, hx: 2.4, hy: 0.45, hz: 6.5, kind: 'seesaw', material: 'ship_deck', colorA: '#92400e', colorB: '#d97706', rimColor: '#38bdf8' },
      // Rotating ship helm island
      { id: 'ps_hl', x: 0, y: 1.0, z: -46, hx: 6.2, hy: 0.65, hz: 6.2, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.1, material: 'vinyl_radial', colorA: '#b45309', colorB: '#0284c7', rimColor: '#facc15', isCheckpoint: true },
      // Wave-bobbing rafts to the treasure galleon
      { id: 'ps_r1', x: -3.0, y: 1.2, z: -60, hx: 2.4, hy: 0.55, hz: 3.4, kind: 'moving', moveAxis: 'y', moveAmp: 1.3, moveSpeed: 1.8, movePhase: 0.5, material: 'ship_deck', colorA: '#d97706', colorB: '#92400e', rimColor: '#ffffff' },
      { id: 'ps_r2', x: 3.0, y: 1.2, z: -60, hx: 2.4, hy: 0.55, hz: 3.4, kind: 'moving', moveAxis: 'y', moveAmp: 1.3, moveSpeed: 1.8, movePhase: 3.6, material: 'ship_deck', colorA: '#d97706', colorB: '#92400e', rimColor: '#ffffff' },
      makeFinishPad(-76, 1.8, 'ship_deck', '#facc15', '#b45309', '#ffffff'),
    ],
    obstacles: [
      { kind: 'hammer', x: 0, y: 4.0, z: -13, armLength: 3.9, speed: 2.0, phase: 0, color: '#334155', style: 'anchor' },
      { kind: 'hammer', x: 0, y: 4.0, z: -19, armLength: 3.9, speed: -2.0, phase: 1.8, color: '#334155', style: 'anchor' },
      { kind: 'spinner', x: 0, y: 2.0, z: -46, length: 5.5, speed: -1.5, blades: 4, color: '#f59e0b', style: 'bar' },
      { kind: 'fan', x: -5.5, y: 2.2, z: -60, radius: 4.0, dirX: 1, dirY: 0.2, dirZ: 0, strength: 13, color: '#e2e8f0' },
    ],
  },

  // -------------------------------------------------------------------------
  // 09 – CLOCKWORK CITADEL (Giant interlocking brass gear discs, swinging pendulums!)
  // -------------------------------------------------------------------------
  {
    id: 9,
    slug: 'clockwork_citadel',
    name: 'CLOCKWORK CITADEL',
    subtitle: 'Dönen pirinç dişliler, dev sarkaçlar ve saat mekanizmaları',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#1e1b4b',
    skyMid: '#92400e',
    skyBottom: '#fcd34d',
    fogColor: '#451a03',
    fogDensity: 0.005,
    sunColor: '#fde68a',
    ambientColor: '#fbbf24',
    scenery: 'clockwork_gears',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'brass_clock', '#b45309', '#f59e0b', '#fef08a'),
      // Interlocking counter-rotating clock gears!
      { id: 'cw_g1', x: -2.5, y: 0.2, z: -13, hx: 5.2, hy: 0.65, hz: 5.2, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.05, material: 'brass_clock', colorA: '#d97706', colorB: '#fbbf24', rimColor: '#fef08a' },
      { id: 'cw_g2', x: 2.5, y: 0.6, z: -24, hx: 5.2, hy: 0.65, hz: 5.2, isCircle: true, kind: 'rotating_disc', spinSpeed: -1.15, material: 'brass_clock', colorA: '#0f766e', colorB: '#f59e0b', rimColor: '#fde047', isCheckpoint: true },
      { id: 'cw_g3', x: -2.2, y: 1.1, z: -36, hx: 5.4, hy: 0.65, hz: 5.4, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.25, material: 'brass_clock', colorA: '#b45309', colorB: '#fde047', rimColor: '#ffffff' },
      // Mechanical pendulum corridor
      { id: 'cw_cor', x: 0, y: 1.6, z: -55, hx: 4.8, hy: 0.7, hz: 12.0, kind: 'static', material: 'brass_clock', colorA: '#78350f', colorB: '#d97706', rimColor: '#facc15' },
      makeFinishPad(-78, 2.0, 'brass_clock', '#facc15', '#b45309', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: -2.5, y: 1.2, z: -13, length: 4.8, speed: 1.6, blades: 2, color: '#fef08a', style: 'clock' },
      { kind: 'spinner', x: 2.5, y: 1.6, z: -24, length: 4.8, speed: -1.7, blades: 2, color: '#fef08a', style: 'clock' },
      { kind: 'hammer', x: 0, y: 5.2, z: -48, armLength: 4.0, speed: 2.1, phase: 0, color: '#facc15', style: 'hammer' },
      { kind: 'hammer', x: 0, y: 5.2, z: -56, armLength: 4.0, speed: 2.1, phase: 1.9, color: '#f59e0b', style: 'hammer' },
      { kind: 'pusher', x: 0, y: 2.7, z: -64, hx: 2.4, hy: 1.3, hz: 0.8, axis: 'x', amplitude: 3.4, speed: 2.0, phase: 0.5, color: '#fbbf24', style: 'gate' },
    ],
  },

  // -------------------------------------------------------------------------
  // 10 – NEON GRID (Cyberpunk city, timed laser gates, neon spinners, glowing floor)
  // -------------------------------------------------------------------------
  {
    id: 10,
    slug: 'neon_grid',
    name: 'NEON GRID',
    subtitle: 'Lazer kapıları, zamanlamalı ışıklı zeminler ve neon çubuklar',
    archetype: 'race',
    difficulty: 2,
    durationSec: 88,
    skyTop: '#090418',
    skyMid: '#3b0764',
    skyBottom: '#0891b2',
    fogColor: '#1e1b4b',
    fogDensity: 0.0055,
    sunColor: '#e879f9',
    ambientColor: '#22d3ee',
    scenery: 'neon_megacity',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -76,
    platforms: [
      makeStartPad(0, 'neon_grid', '#1e1b4b', '#312e81', '#22d3ee'),
      { id: 'ng_s1', x: 0, y: 0, z: -14, hx: 5.8, hy: 0.6, hz: 9.0, kind: 'static', material: 'neon_grid', colorA: '#0f172a', colorB: '#a855f7', rimColor: '#22d3ee' },
      // Timed hex collapse neon matrix
      ...buildHexGrid('ng_hex', 0, 0.2, -33, 2, 1.8, 'neon_grid', '#1e1b4b', '#ec4899', '#22d3ee'),
      { id: 'ng_mid', x: 0, y: 0.4, z: -48, hx: 6.0, hy: 0.65, hz: 4.5, kind: 'static', material: 'neon_grid', colorA: '#1e1b4b', colorB: '#22d3ee', rimColor: '#f43f5e', isCheckpoint: true },
      // High-speed cyber conveyor sprint with neon sweepers
      { id: 'ng_c1', x: 0, y: 0.6, z: -61, hx: 5.2, hy: 0.65, hz: 8.5, kind: 'conveyor', conveyorDir: [0, -1], conveyorSpeed: 7.5, material: 'neon_grid', colorA: '#0f172a', colorB: '#22d3ee', rimColor: '#e879f9' },
      makeFinishPad(-76, 0.8, 'neon_grid', '#22d3ee', '#a855f7', '#ffffff'),
    ],
    obstacles: [
      { kind: 'laser', x: 0, y: 1.0, z: -10, width: 5.5, period: 2.6, duty: 0.42, phase: 0, color: '#f43f5e', style: 'laser' },
      { kind: 'laser', x: 0, y: 1.0, z: -18, width: 5.5, period: 2.6, duty: 0.42, phase: 1.3, color: '#22d3ee', style: 'laser' },
      { kind: 'spinner', x: 0, y: 1.5, z: -61, length: 4.8, speed: 2.3, blades: 2, color: '#e879f9', style: 'neon' },
      { kind: 'pusher', x: 0, y: 1.6, z: -48, hx: 2.6, hy: 1.2, hz: 0.7, axis: 'x', amplitude: 3.4, speed: 2.2, phase: 0, color: '#22d3ee', style: 'wall' },
    ],
  },

  // -------------------------------------------------------------------------
  // 11 – JUNGLE CANOPY (Bouncy lilypad flowers, rolling logs, tree-top platforms!)
  // -------------------------------------------------------------------------
  {
    id: 11,
    slug: 'jungle_canopy',
    name: 'JUNGLE CANOPY',
    subtitle: 'Zıplatan dev tropik çiçekler, yuvarlanan kütükler ve orman köprüleri',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#0ea5e9',
    skyMid: '#6ee7b7',
    skyBottom: '#fef08a',
    fogColor: '#a7f3d0',
    fogDensity: 0.0045,
    sunColor: '#fef9c3',
    ambientColor: '#6ee7b7',
    scenery: 'jungle_canopy',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'jungle_moss', '#16a34a', '#22c55e', '#facc15'),
      // Iconic Fall Guys Treetop / Lily Leapers style bouncy lilypad drum course!
      { id: 'jc_l1', x: -3.2, y: 0.3, z: -9, hx: 2.3, hy: 0.7, hz: 2.3, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'jungle_moss', colorA: '#84cc16', colorB: '#ec4899', rimColor: '#facc15' },
      { id: 'jc_l2', x: 3.2, y: 0.3, z: -9, hx: 2.3, hy: 0.7, hz: 2.3, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'jungle_moss', colorA: '#84cc16', colorB: '#ec4899', rimColor: '#facc15' },
      { id: 'jc_l3', x: 0, y: 1.5, z: -18, hx: 2.6, hy: 0.7, hz: 2.6, isCircle: true, kind: 'bounce_drum', bouncePower: 15.2, material: 'jungle_moss', colorA: '#84cc16', colorB: '#f472b6', rimColor: '#ffffff' },
      { id: 'jc_p1', x: 0, y: 3.2, z: -30, hx: 6.4, hy: 0.7, hz: 5.8, kind: 'static', material: 'jungle_moss', colorA: '#15803d', colorB: '#84cc16', rimColor: '#f97316', isCheckpoint: true },
      // Steep mossy log-roll hill
      { id: 'jc_hill', x: 0, y: 5.0, z: -48, hx: 5.8, hy: 0.7, hz: 10.5, slopeZ: -0.17, kind: 'static', material: 'wood', colorA: '#a16207', colorB: '#65a30d', rimColor: '#facc15' },
      // Final twin bounce drums to treehouse finish
      { id: 'jc_l4', x: 0, y: 6.6, z: -65, hx: 2.7, hy: 0.7, hz: 2.7, isCircle: true, kind: 'bounce_drum', bouncePower: 13.8, material: 'jungle_moss', colorA: '#84cc16', colorB: '#ec4899', rimColor: '#ffe14d' },
      makeFinishPad(-78, 8.2, 'jungle_moss', '#facc15', '#16a34a', '#ffffff'),
    ],
    obstacles: [
      { kind: 'boulder', startX: -2.8, startY: 7.4, startZ: -57, endZ: -38, radius: 1.2, speed: 10.5, phase: 0, color: '#78350f', style: 'log' },
      { kind: 'boulder', startX: 2.8, startY: 7.4, startZ: -57, endZ: -38, radius: 1.2, speed: 11.2, phase: 1.4, color: '#78350f', style: 'log' },
      { kind: 'hammer', x: 0, y: 6.4, z: -30, armLength: 3.6, speed: 1.9, phase: 0.5, color: '#92400e', style: 'hammer' },
    ],
  },

  // -------------------------------------------------------------------------
  // 12 – TOYBOX EXPRESS (Toy blocks, speeding toy train obstacle, spinning tops!)
  // -------------------------------------------------------------------------
  {
    id: 12,
    slug: 'toybox_express',
    name: 'TOYBOX EXPRESS',
    subtitle: 'Dev oyuncak tren, dönen topaçlar ve yaylı küpler',
    archetype: 'race',
    difficulty: 2,
    durationSec: 88,
    skyTop: '#2563eb',
    skyMid: '#93c5fd',
    skyBottom: '#fef08a',
    fogColor: '#dbeafe',
    fogDensity: 0.004,
    sunColor: '#fffbeb',
    ambientColor: '#fde047',
    scenery: 'toybox_room',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -76,
    platforms: [
      makeStartPad(0, 'toy_block', '#ef4444', '#facc15', '#3b82f6'),
      // Toy train railway crossing deck
      { id: 'tb_tr', x: 0, y: 0, z: -14, hx: 7.2, hy: 0.65, hz: 8.2, kind: 'static', material: 'toy_block', colorA: '#3b82f6', colorB: '#ffe14d', rimColor: '#ef4444' },
      // Bouncy spring cubes
      { id: 'tb_b1', x: -3.0, y: 0.4, z: -27, hx: 2.3, hy: 0.65, hz: 2.3, kind: 'bounce_drum', bouncePower: 14.0, material: 'toy_block', colorA: '#facc15', colorB: '#ef4444', rimColor: '#ffffff' },
      { id: 'tb_b2', x: 3.0, y: 0.4, z: -27, hx: 2.3, hy: 0.65, hz: 2.3, kind: 'bounce_drum', bouncePower: 14.0, material: 'toy_block', colorA: '#22c55e', colorB: '#3b82f6', rimColor: '#ffffff' },
      // Spinning top arena
      { id: 'tb_top', x: 0, y: 1.6, z: -42, hx: 6.8, hy: 0.7, hz: 6.8, isCircle: true, kind: 'rotating_disc', spinSpeed: -1.25, material: 'vinyl_radial', colorA: '#ef4444', colorB: '#facc15', rimColor: '#3b82f6', isCheckpoint: true },
      // Toy crane moving bridge
      { id: 'tb_cr', x: 0, y: 2.0, z: -59, hx: 3.5, hy: 0.6, hz: 7.5, kind: 'moving', moveAxis: 'x', moveAmp: 3.2, moveSpeed: 1.5, movePhase: 0, material: 'toy_block', colorA: '#a855f7', colorB: '#facc15', rimColor: '#ffffff' },
      makeFinishPad(-76, 2.2, 'toy_block', '#22c55e', '#facc15', '#ef4444'),
    ],
    obstacles: [
      { kind: 'pusher', x: 0, y: 1.5, z: -14, hx: 3.2, hy: 1.3, hz: 1.4, axis: 'x', amplitude: 6.8, speed: 2.4, phase: 0, color: '#ef4444', style: 'train' },
      { kind: 'spinner', x: 0, y: 2.5, z: -42, length: 6.0, speed: 2.0, blades: 4, color: '#3b82f6', style: 'bar' },
      { kind: 'boulder', startX: 0, startY: 3.2, startZ: -64, endZ: -52, radius: 1.1, speed: 9.0, phase: 0.5, color: '#ec4899', style: 'toy_ball' },
    ],
  },

  // -------------------------------------------------------------------------
  // 13 – WATERPARK WHIRLPOOL (Slippery downhill water slide, water jets, spinning waterwheel)
  // -------------------------------------------------------------------------
  {
    id: 13,
    slug: 'waterpark_whirlpool',
    name: 'WATERPARK WHIRLPOOL',
    subtitle: 'Dev su kaydırakları, basınçlı fıskiyeler ve su çarkı',
    archetype: 'race',
    difficulty: 2,
    durationSec: 85,
    skyTop: '#0284c7',
    skyMid: '#38bdf8',
    skyBottom: '#a5f3fc',
    fogColor: '#bae6fd',
    fogDensity: 0.004,
    sunColor: '#ffffff',
    ambientColor: '#67e8f9',
    scenery: 'waterpark_tubes',
    gravityScale: 1,
    voidY: -16,
    spawnOrigin: [0, 8.5, 0],
    finishZ: -80,
    platforms: [
      { id: 'start_pad', x: 0, y: 7.5, z: 0, hx: 7.0, hy: 0.65, hz: 4.5, kind: 'static', material: 'water_slide', colorA: '#06b6d4', colorB: '#facc15', rimColor: '#ffffff', isCheckpoint: true },
      // Exhilarating downhill slippery water slide 1!
      { id: 'wp_s1', x: 0, y: 5.0, z: -16, hx: 5.6, hy: 0.65, hz: 11.5, slopeZ: 0.22, kind: 'ice', material: 'water_slide', colorA: '#0ea5e9', colorB: '#38bdf8', rimColor: '#facc15' },
      // Giant whirlpool spinning splash pool!
      { id: 'wp_wh', x: 0, y: 2.2, z: -35, hx: 7.0, hy: 0.65, hz: 7.0, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.35, material: 'vinyl_radial', colorA: '#06b6d4', colorB: '#22d3ee', rimColor: '#f472b6', isCheckpoint: true },
      // Second water slide with jet pushers
      { id: 'wp_s2', x: 0, y: 0.4, z: -56, hx: 5.4, hy: 0.65, hz: 12.5, slopeZ: 0.14, kind: 'conveyor', conveyorDir: [0, -1], conveyorSpeed: 7.2, material: 'water_slide', colorA: '#38bdf8', colorB: '#a5f3fc', rimColor: '#fb923c' },
      makeFinishPad(-80, -1.6, 'water_slide', '#22c55e', '#38bdf8', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 3.1, z: -35, length: 6.2, speed: -1.8, blades: 4, color: '#facc15', style: 'windmill' },
      { kind: 'laser', x: -2.0, y: 1.2, z: -52, width: 3.2, period: 2.4, duty: 0.45, phase: 0, color: '#38bdf8', style: 'water_jet' },
      { kind: 'laser', x: 2.0, y: 0.6, z: -61, width: 3.2, period: 2.4, duty: 0.45, phase: 1.2, color: '#38bdf8', style: 'water_jet' },
      { kind: 'fan', x: 5.4, y: 5.2, z: -17, radius: 4.5, dirX: -1, dirY: 0.1, dirZ: 0, strength: 11.5, color: '#e0f2fe' },
    ],
  },

  // -------------------------------------------------------------------------
  // 14 – SANDSTORM SPEEDWAY (Desert ruins, rolling boulders, wind gusts, sand dunes)
  // -------------------------------------------------------------------------
  {
    id: 14,
    slug: 'sandstorm_speedway',
    name: 'SANDSTORM SPEEDWAY',
    subtitle: 'Kum fırtınaları, yuvarlanan antik kayalar ve çöl kalıntıları',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#b45309',
    skyMid: '#f59e0b',
    skyBottom: '#fde68a',
    fogColor: '#fcd34d',
    fogDensity: 0.0055,
    sunColor: '#fffbeb',
    ambientColor: '#fbbf24',
    scenery: 'desert_pyramids',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'desert_sand', '#f59e0b', '#d97706', '#fef3c7'),
      // Shifting sand conveyor dunes
      { id: 'ss_d1', x: 0, y: 0, z: -14, hx: 6.0, hy: 0.65, hz: 9.0, kind: 'conveyor', conveyorDir: [0.65, -0.35], conveyorSpeed: 5.2, material: 'desert_sand', colorA: '#fbbf24', colorB: '#d97706', rimColor: '#92400e' },
      // Sand vortex spinning disc
      { id: 'ss_v1', x: 0, y: 0.3, z: -31, hx: 6.4, hy: 0.65, hz: 6.4, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.4, material: 'vinyl_radial', colorA: '#f59e0b', colorB: '#92400e', rimColor: '#fef08a', isCheckpoint: true },
      // Ancient temple boulder climb
      { id: 'ss_cl', x: 0, y: 2.1, z: -53, hx: 5.6, hy: 0.7, hz: 12.5, slopeZ: -0.14, kind: 'static', material: 'desert_sand', colorA: '#d97706', colorB: '#b45309', rimColor: '#38bdf8' },
      makeFinishPad(-78, 4.0, 'desert_sand', '#facc15', '#22c55e', '#ffffff'),
    ],
    obstacles: [
      { kind: 'boulder', startX: -3.0, startY: 4.5, startZ: -64, endZ: -41, radius: 1.4, speed: 12, phase: 0, color: '#92400e', style: 'rock' },
      { kind: 'boulder', startX: 0, startY: 4.5, startZ: -64, endZ: -41, radius: 1.45, speed: 13, phase: 0.9, color: '#78350f', style: 'rock' },
      { kind: 'boulder', startX: 3.0, startY: 4.5, startZ: -64, endZ: -41, radius: 1.4, speed: 11.5, phase: 1.8, color: '#92400e', style: 'rock' },
      { kind: 'fan', x: -5.8, y: 1.4, z: -14, radius: 5.0, dirX: 1, dirY: 0.1, dirZ: 0, strength: 13.5, color: '#fde68a' },
    ],
  },

  // -------------------------------------------------------------------------
  // 15 – MUSHROOM BOUNCE GROVE (Giant glowing bouncing mushroom caps!)
  // -------------------------------------------------------------------------
  {
    id: 15,
    slug: 'mushroom_bounce_grove',
    name: 'MUSHROOM BOUNCE GROVE',
    subtitle: 'Zıplatan dev parlayan mantar başlıkları ve fantastik orman',
    archetype: 'climb',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#312e81',
    skyMid: '#7c3aed',
    skyBottom: '#2dd4bf',
    fogColor: '#4c1d95',
    fogDensity: 0.005,
    sunColor: '#f5d0fe',
    ambientColor: '#a78bfa',
    scenery: 'mushroom_forest',
    gravityScale: 0.92,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -74,
    platforms: [
      makeStartPad(0, 'mushroom', '#7c3aed', '#ec4899', '#5eead4'),
      // Chain of giant bouncy mushrooms climbing through the canopy!
      { id: 'mb_1', x: -3.2, y: 0.5, z: -10, hx: 2.6, hy: 0.75, hz: 2.6, isCircle: true, kind: 'bounce_drum', bouncePower: 14.8, material: 'mushroom', colorA: '#ec4899', colorB: '#ffffff', rimColor: '#5eead4' },
      { id: 'mb_2', x: 3.2, y: 1.2, z: -16, hx: 2.6, hy: 0.75, hz: 2.6, isCircle: true, kind: 'bounce_drum', bouncePower: 15.2, material: 'mushroom', colorA: '#8b5cf6', colorB: '#fde047', rimColor: '#2dd4bf' },
      { id: 'mb_3', x: 0, y: 3.0, z: -26, hx: 5.8, hy: 0.75, hz: 5.8, isCircle: true, kind: 'static', material: 'mushroom', colorA: '#2dd4bf', colorB: '#a855f7', rimColor: '#ffffff', isCheckpoint: true },
      { id: 'mb_4', x: -3.5, y: 3.8, z: -38, hx: 2.7, hy: 0.75, hz: 2.7, isCircle: true, kind: 'moving', moveAxis: 'x', moveAmp: 2.4, moveSpeed: 1.4, movePhase: 0, material: 'mushroom', colorA: '#f43f5e', colorB: '#ffffff', rimColor: '#facc15' },
      { id: 'mb_5', x: 3.5, y: 4.5, z: -47, hx: 2.7, hy: 0.75, hz: 2.7, isCircle: true, kind: 'bounce_drum', bouncePower: 15.5, material: 'mushroom', colorA: '#a855f7', colorB: '#5eead4', rimColor: '#ffffff' },
      { id: 'mb_6', x: 0, y: 7.2, z: -60, hx: 5.6, hy: 0.7, hz: 5.6, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.0, material: 'vinyl_radial', colorA: '#ec4899', colorB: '#2dd4bf', rimColor: '#fde047' },
      makeFinishPad(-74, 7.6, 'mushroom', '#22c55e', '#fde047', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 4.0, z: -26, length: 5.0, speed: 1.7, blades: 2, color: '#facc15', style: 'bar' },
      { kind: 'spinner', x: 0, y: 8.1, z: -60, length: 5.0, speed: -1.9, blades: 2, color: '#5eead4', style: 'bar' },
    ],
  },

  // -------------------------------------------------------------------------
  // 16 – CONSTRUCTION ZONE (Wrecking balls, crane lifts, concrete beams!)
  // -------------------------------------------------------------------------
  {
    id: 16,
    slug: 'construction_zone',
    name: 'CONSTRUCTION ZONE',
    subtitle: 'Sallanan yıkım topları, vinç platformları ve dar çelik kirişler',
    archetype: 'race',
    difficulty: 2,
    durationSec: 92,
    skyTop: '#0369a1',
    skyMid: '#fb923c',
    skyBottom: '#fef3c7',
    fogColor: '#fed7aa',
    fogDensity: 0.004,
    sunColor: '#fffbeb',
    ambientColor: '#fdba74',
    scenery: 'construction_cranes',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'concrete', '#64748b', '#475569', '#facc15'),
      // Twin narrow steel I-beams with swinging wrecking balls!
      { id: 'cz_b1', x: -3.2, y: 0, z: -14, hx: 1.5, hy: 0.55, hz: 9.0, kind: 'static', material: 'vinyl_stripes', colorA: '#facc15', colorB: '#1e293b', rimColor: '#f97316' },
      { id: 'cz_b2', x: 3.2, y: 0, z: -14, hx: 1.5, hy: 0.55, hz: 9.0, kind: 'static', material: 'vinyl_stripes', colorA: '#facc15', colorB: '#1e293b', rimColor: '#f97316' },
      { id: 'cz_m1', x: 0, y: 0.4, z: -29, hx: 6.4, hy: 0.7, hz: 5.2, kind: 'static', material: 'concrete', colorA: '#64748b', colorB: '#94a3b8', rimColor: '#facc15', isCheckpoint: true },
      // Crane-carried elevator + swinging girder
      { id: 'cz_el', x: 0, y: 2.2, z: -43, hx: 3.8, hy: 0.65, hz: 4.5, kind: 'moving', moveAxis: 'y', moveAmp: 2.2, moveSpeed: 1.35, movePhase: 0, material: 'vinyl_stripes', colorA: '#f97316', colorB: '#1e293b', rimColor: '#fde047' },
      { id: 'cz_d2', x: 0, y: 4.2, z: -59, hx: 5.4, hy: 0.7, hz: 9.5, kind: 'static', material: 'concrete', colorA: '#475569', colorB: '#64748b', rimColor: '#facc15' },
      makeFinishPad(-78, 4.5, 'concrete', '#22c55e', '#facc15', '#1e293b'),
    ],
    obstacles: [
      { kind: 'hammer', x: -3.2, y: 4.2, z: -12, armLength: 4.0, speed: 2.0, phase: 0, color: '#1e293b', style: 'wrecking_ball' },
      { kind: 'hammer', x: 3.2, y: 4.2, z: -17, armLength: 4.0, speed: 2.0, phase: 2.4, color: '#1e293b', style: 'wrecking_ball' },
      { kind: 'pusher', x: -5.4, y: 5.3, z: -55, hx: 1.8, hy: 1.2, hz: 1.6, axis: 'x', amplitude: 3.8, speed: 2.2, phase: 0, color: '#facc15', style: 'piston' },
      { kind: 'pusher', x: 5.4, y: 5.3, z: -63, hx: 1.8, hy: 1.2, hz: 1.6, axis: 'x', amplitude: 3.8, speed: 2.2, phase: 2.8, color: '#f97316', style: 'piston' },
    ],
  },

  // -------------------------------------------------------------------------
  // 17 – HAUNTED HALL (Swinging chandeliers, ghostly vanishing tiles, sliding doors!)
  // -------------------------------------------------------------------------
  {
    id: 17,
    slug: 'haunted_hall',
    name: 'HAUNTED HALL',
    subtitle: 'Sallanan avizeler, kaybolan zeminler ve gizli köşk kapıları',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#0f172a',
    skyMid: '#312e81',
    skyBottom: '#581c87',
    fogColor: '#1e1b4b',
    fogDensity: 0.006,
    sunColor: '#c4b5fd',
    ambientColor: '#818cf8',
    scenery: 'haunted_manor',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -76,
    platforms: [
      makeStartPad(0, 'haunted_wood', '#4c1d95', '#312e81', '#a78bfa'),
      // Long haunted ballroom with swinging chandeliers
      { id: 'hh_c1', x: 0, y: 0, z: -15, hx: 5.6, hy: 0.65, hz: 10.0, kind: 'static', material: 'haunted_wood', colorA: '#3b0764', colorB: '#581c87', rimColor: '#c084fc' },
      // Fake/real spooky floor tiles (left/center/right choices!)
      { id: 'hh_t1', x: -3.6, y: 0.1, z: -31, hx: 1.7, hy: 0.45, hz: 3.5, kind: 'fake_drop', material: 'haunted_wood', colorA: '#6b21a8', colorB: '#4c1d95', rimColor: '#22d3ee' },
      { id: 'hh_t2', x: 0, y: 0.1, z: -31, hx: 1.7, hy: 0.45, hz: 3.5, kind: 'static', material: 'haunted_wood', colorA: '#6b21a8', colorB: '#4c1d95', rimColor: '#22d3ee' },
      { id: 'hh_t3', x: 3.6, y: 0.1, z: -31, hx: 1.7, hy: 0.45, hz: 3.5, kind: 'static', material: 'haunted_wood', colorA: '#6b21a8', colorB: '#4c1d95', rimColor: '#22d3ee' },
      { id: 'hh_t4', x: -3.6, y: 0.2, z: -39, hx: 1.7, hy: 0.45, hz: 3.5, kind: 'static', material: 'haunted_wood', colorA: '#6b21a8', colorB: '#4c1d95', rimColor: '#a855f7' },
      { id: 'hh_t5', x: 0, y: 0.2, z: -39, hx: 1.7, hy: 0.45, hz: 3.5, kind: 'fake_drop', material: 'haunted_wood', colorA: '#6b21a8', colorB: '#4c1d95', rimColor: '#a855f7' },
      { id: 'hh_t6', x: 3.6, y: 0.2, z: -39, hx: 1.7, hy: 0.45, hz: 3.5, kind: 'static', material: 'haunted_wood', colorA: '#6b21a8', colorB: '#4c1d95', rimColor: '#a855f7' },
      { id: 'hh_mid', x: 0, y: 0.3, z: -48, hx: 6.0, hy: 0.65, hz: 4.5, kind: 'static', material: 'haunted_wood', colorA: '#4c1d95', colorB: '#312e81', rimColor: '#fde047', isCheckpoint: true },
      { id: 'hh_end', x: 0, y: 0.5, z: -62, hx: 5.2, hy: 0.65, hz: 8.5, kind: 'static', material: 'haunted_wood', colorA: '#3b0764', colorB: '#1e1b4b', rimColor: '#22d3ee' },
      makeFinishPad(-76, 0.8, 'haunted_wood', '#22c55e', '#a855f7', '#fde047'),
    ],
    obstacles: [
      { kind: 'hammer', x: 0, y: 4.2, z: -11, armLength: 4.0, speed: 2.0, phase: 0, color: '#fde047', style: 'chandelier' },
      { kind: 'hammer', x: 0, y: 4.2, z: -19, armLength: 4.0, speed: -2.0, phase: 1.6, color: '#c084fc', style: 'chandelier' },
      { kind: 'pusher', x: 0, y: 1.6, z: -59, hx: 2.8, hy: 1.3, hz: 0.8, axis: 'x', amplitude: 3.2, speed: 2.5, phase: 0, color: '#a855f7', style: 'gate' },
      { kind: 'pusher', x: 0, y: 1.6, z: -65, hx: 2.8, hy: 1.3, hz: 0.8, axis: 'x', amplitude: 3.2, speed: 2.5, phase: 2.5, color: '#22d3ee', style: 'gate' },
    ],
  },

  // -------------------------------------------------------------------------
  // 18 – RAINBOW RAIL RUN (High-altitude rainbow balance rails & bounce rings!)
  // -------------------------------------------------------------------------
  {
    id: 18,
    slug: 'rainbow_rail_run',
    name: 'RAINBOW RAIL RUN',
    subtitle: 'Yüksek irtifa gökkuşağı rayları ve yaylı bulut halkaları',
    archetype: 'race',
    difficulty: 3,
    durationSec: 90,
    skyTop: '#38bdf8',
    skyMid: '#f472b6',
    skyBottom: '#fef08a',
    fogColor: '#fde68a',
    fogDensity: 0.0038,
    sunColor: '#ffffff',
    ambientColor: '#f9a8d4',
    scenery: 'rainbow_clouds',
    gravityScale: 0.95,
    voidY: -12,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'rainbow', '#ec4899', '#38bdf8', '#facc15'),
      // Three slender rainbow rails!
      { id: 'rr_1', x: -3.6, y: 0.4, z: -15, hx: 0.95, hy: 0.45, hz: 10.0, kind: 'static', material: 'rainbow', colorA: '#ef4444', colorB: '#facc15', rimColor: '#ffffff' },
      { id: 'rr_2', x: 0, y: 0.7, z: -15, hx: 1.05, hy: 0.45, hz: 10.0, kind: 'static', material: 'rainbow', colorA: '#22c55e', colorB: '#38bdf8', rimColor: '#ffffff' },
      { id: 'rr_3', x: 3.6, y: 0.4, z: -15, hx: 0.95, hy: 0.45, hz: 10.0, kind: 'static', material: 'rainbow', colorA: '#a855f7', colorB: '#ec4899', rimColor: '#ffffff' },
      { id: 'rr_mid', x: 0, y: 1.0, z: -31, hx: 6.2, hy: 0.7, hz: 5.5, isCircle: true, kind: 'static', material: 'rainbow', colorA: '#38bdf8', colorB: '#f472b6', rimColor: '#ffe14d', isCheckpoint: true },
      // Moving rainbow rails
      { id: 'rr_m1', x: -2.2, y: 1.4, z: -45, hx: 1.4, hy: 0.45, hz: 7.0, kind: 'moving', moveAxis: 'x', moveAmp: 2.2, moveSpeed: 1.5, movePhase: 0, material: 'rainbow', colorA: '#facc15', colorB: '#ec4899', rimColor: '#38bdf8' },
      { id: 'rr_m2', x: 2.2, y: 1.4, z: -45, hx: 1.4, hy: 0.45, hz: 7.0, kind: 'moving', moveAxis: 'x', moveAmp: 2.2, moveSpeed: 1.5, movePhase: 3.1, material: 'rainbow', colorA: '#38bdf8', colorB: '#a855f7', rimColor: '#facc15' },
      // Final bouncy rainbow trampoline
      { id: 'rr_b', x: 0, y: 1.6, z: -63, hx: 3.2, hy: 0.65, hz: 3.2, isCircle: true, kind: 'bounce_drum', bouncePower: 15.2, material: 'rainbow', colorA: '#ec4899', colorB: '#facc15', rimColor: '#ffffff' },
      makeFinishPad(-78, 4.2, 'rainbow', '#22c55e', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 2.0, z: -31, length: 5.4, speed: 2.0, blades: 2, color: '#facc15', style: 'bar' },
      { kind: 'hammer', x: 0, y: 4.5, z: -15, armLength: 3.8, speed: 1.8, phase: 0, color: '#ec4899', style: 'lollipop' },
    ],
  },

  // -------------------------------------------------------------------------
  // 19 – DEEP SEA PRESSURE (Underwater low-G, rising bubble jets, coral survival!)
  // -------------------------------------------------------------------------
  {
    id: 19,
    slug: 'deep_sea_pressure',
    name: 'DEEP SEA PRESSURE',
    subtitle: 'Su altı düşük yerçekimi, hava kabarcığı jetleri ve basınç kapıları',
    archetype: 'survival',
    difficulty: 2,
    durationSec: 70,
    skyTop: '#082f49',
    skyMid: '#0369a1',
    skyBottom: '#0f766e',
    fogColor: '#0c4a6e',
    fogDensity: 0.007,
    sunColor: '#67e8f9',
    ambientColor: '#2dd4bf',
    scenery: 'deep_sea_reef',
    gravityScale: 0.68,
    voidY: -10,
    spawnOrigin: [0, 1.4, 0],
    finishZ: -74,
    platforms: [
      makeStartPad(0, 'deep_coral', '#0e7490', '#14b8a6', '#f472b6'),
      { id: 'ds_1', x: 0, y: 0.5, z: -14, hx: 6.0, hy: 0.65, hz: 8.5, kind: 'low_gravity', material: 'deep_coral', colorA: '#0891b2', colorB: '#2dd4bf', rimColor: '#fb7185' },
      // Rising & falling underwater pressure platforms
      { id: 'ds_m1', x: -3.2, y: 1.6, z: -30, hx: 2.8, hy: 0.65, hz: 4.5, kind: 'moving', moveAxis: 'y', moveAmp: 2.2, moveSpeed: 1.35, movePhase: 0, material: 'deep_coral', colorA: '#f43f5e', colorB: '#fb7185', rimColor: '#67e8f9' },
      { id: 'ds_m2', x: 3.2, y: 1.6, z: -30, hx: 2.8, hy: 0.65, hz: 4.5, kind: 'moving', moveAxis: 'y', moveAmp: 2.2, moveSpeed: 1.35, movePhase: 3.1, material: 'deep_coral', colorA: '#0ea5e9', colorB: '#2dd4bf', rimColor: '#fde047' },
      { id: 'ds_mid', x: 0, y: 2.8, z: -46, hx: 6.4, hy: 0.7, hz: 6.4, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.1, material: 'deep_coral', colorA: '#0f766e', colorB: '#f472b6', rimColor: '#67e8f9', isCheckpoint: true },
      { id: 'ds_b', x: 0, y: 3.2, z: -60, hx: 3.2, hy: 0.65, hz: 3.2, isCircle: true, kind: 'bounce_drum', bouncePower: 12.2, material: 'deep_coral', colorA: '#22d3ee', colorB: '#f472b6', rimColor: '#ffffff' },
      makeFinishPad(-74, 5.4, 'deep_coral', '#2dd4bf', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'fan', x: 0, y: 1.2, z: -14, radius: 3.6, dirX: 0, dirY: 1, dirZ: 0, strength: 13.5, color: '#67e8f9' },
      { kind: 'pusher', x: 0, y: 1.8, z: -21, hx: 3.0, hy: 1.3, hz: 0.8, axis: 'x', amplitude: 3.4, speed: 2.0, phase: 0, color: '#fb7185', style: 'gate' },
      { kind: 'spinner', x: 0, y: 3.8, z: -46, length: 5.8, speed: -1.65, blades: 4, color: '#f472b6', style: 'bar' },
    ],
  },

  // -------------------------------------------------------------------------
  // 20 – SPACE STATION ZERO-G (Low-gravity jumps, portals, spinning satellite arms, asteroids)
  // -------------------------------------------------------------------------
  {
    id: 20,
    slug: 'space_station_zero_g',
    name: 'SPACE STATION ZERO-G',
    subtitle: 'Düşük yerçekimi zıplamaları, asteroitler ve ışınlanma kapıları',
    archetype: 'race',
    difficulty: 2,
    durationSec: 90,
    skyTop: '#020617',
    skyMid: '#0f172a',
    skyBottom: '#1e1b4b',
    fogColor: '#020617',
    fogDensity: 0.003,
    sunColor: '#e0f2fe',
    ambientColor: '#60a5fa',
    scenery: 'space_planets',
    gravityScale: 0.56,
    voidY: -12,
    spawnOrigin: [0, 1.4, 0],
    finishZ: -80,
    platforms: [
      makeStartPad(0, 'space_hull', '#1e293b', '#334155', '#38bdf8'),
      { id: 'sg_1', x: 0, y: 0.8, z: -15, hx: 5.2, hy: 0.65, hz: 6.5, kind: 'low_gravity', material: 'space_hull', colorA: '#334155', colorB: '#1e293b', rimColor: '#22d3ee' },
      // Giant floating zero-G gap (jump across with 0.56G!)
      { id: 'sg_2', x: -3.5, y: 2.4, z: -31, hx: 3.2, hy: 0.65, hz: 3.8, kind: 'low_gravity', material: 'space_hull', colorA: '#1e293b', colorB: '#6366f1', rimColor: '#38bdf8' },
      { id: 'sg_3', x: 3.5, y: 2.4, z: -31, hx: 3.2, hy: 0.65, hz: 3.8, kind: 'low_gravity', material: 'space_hull', colorA: '#1e293b', colorB: '#a855f7', rimColor: '#38bdf8' },
      // Orbital turntable + portal shortcut!
      { id: 'sg_d', x: 0, y: 3.2, z: -48, hx: 6.5, hy: 0.7, hz: 6.5, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.0, material: 'space_hull', colorA: '#0f172a', colorB: '#38bdf8', rimColor: '#a855f7', isCheckpoint: true },
      { id: 'sg_end', x: 0, y: 4.5, z: -65, hx: 5.0, hy: 0.65, hz: 6.5, kind: 'low_gravity', material: 'space_hull', colorA: '#334155', colorB: '#0ea5e9', rimColor: '#facc15' },
      makeFinishPad(-80, 5.2, 'space_hull', '#38bdf8', '#a855f7', '#ffffff'),
    ],
    obstacles: [
      { kind: 'boulder', startX: -2.4, startY: 2.6, startZ: -21, endZ: -8, radius: 1.25, speed: 9.5, phase: 0, color: '#64748b', style: 'asteroid' },
      { kind: 'boulder', startX: 2.4, startY: 2.6, startZ: -21, endZ: -8, radius: 1.25, speed: 10.5, phase: 1.4, color: '#475569', style: 'asteroid' },
      { kind: 'spinner', x: 0, y: 4.2, z: -48, length: 6.0, speed: 1.65, blades: 4, color: '#38bdf8', style: 'neon' },
      { kind: 'portal', entryX: 0, entryY: 4.2, entryZ: -53, exitX: 0, exitY: 5.8, exitZ: -62, radius: 1.6, color: '#a855f7' },
    ],
  },

  // -------------------------------------------------------------------------
  // 21 – MARBLE MAZE (Circular stone discs, tilting seesaws, rolling boulders, moving walls!)
  // -------------------------------------------------------------------------
  {
    id: 21,
    slug: 'marble_maze',
    name: 'MARBLE MAZE',
    subtitle: 'Mermer labirent duvarları, eğilen zeminler ve dev bilyeler',
    archetype: 'race',
    difficulty: 2,
    durationSec: 92,
    skyTop: '#1e3a8a',
    skyMid: '#93c5fd',
    skyBottom: '#f8fafc',
    fogColor: '#e2e8f0',
    fogDensity: 0.004,
    sunColor: '#ffffff',
    ambientColor: '#cbd5e1',
    scenery: 'marble_temple',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'marble', '#f1f5f9', '#cbd5e1', '#eab308'),
      { id: 'mm_1', x: 0, y: 0, z: -16, hx: 6.8, hy: 0.7, hz: 10.5, kind: 'static', material: 'marble', colorA: '#f8fafc', colorB: '#e2e8f0', rimColor: '#ca8a04' },
      { id: 'mm_s1', x: 0, y: 0.4, z: -33, hx: 3.4, hy: 0.5, hz: 6.5, kind: 'seesaw', material: 'marble', colorA: '#e2e8f0', colorB: '#38bdf8', rimColor: '#ca8a04' },
      { id: 'mm_d1', x: 0, y: 0.8, z: -48, hx: 6.5, hy: 0.7, hz: 6.5, isCircle: true, kind: 'rotating_disc', spinSpeed: -1.15, material: 'marble', colorA: '#f8fafc', colorB: '#ca8a04', rimColor: '#1e3a8a', isCheckpoint: true },
      { id: 'mm_2', x: 0, y: 1.2, z: -63, hx: 6.0, hy: 0.7, hz: 8.5, kind: 'static', material: 'marble', colorA: '#f1f5f9', colorB: '#cbd5e1', rimColor: '#eab308' },
      makeFinishPad(-78, 1.5, 'marble', '#22c55e', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'pusher', x: -3.2, y: 1.5, z: -12, hx: 2.6, hy: 1.3, hz: 0.9, axis: 'x', amplitude: 2.6, speed: 1.9, phase: 0, color: '#cbd5e1', style: 'wall' },
      { kind: 'pusher', x: 3.2, y: 1.5, z: -20, hx: 2.6, hy: 1.3, hz: 0.9, axis: 'x', amplitude: 2.6, speed: 1.9, phase: 2.4, color: '#e2e8f0', style: 'wall' },
      { kind: 'boulder', startX: -2.2, startY: 2.6, startZ: -70, endZ: -55, radius: 1.35, speed: 11, phase: 0, color: '#94a3b8', style: 'rock' },
      { kind: 'boulder', startX: 2.2, startY: 2.6, startZ: -70, endZ: -55, radius: 1.35, speed: 12, phase: 1.5, color: '#cbd5e1', style: 'rock' },
    ],
  },

  // -------------------------------------------------------------------------
  // 22 – WIND TUNNEL ARENA (Circular survival fan arena with dual sweepers & wind waves!)
  // -------------------------------------------------------------------------
  {
    id: 22,
    slug: 'wind_tunnel_arena',
    name: 'WIND TUNNEL ARENA',
    subtitle: 'Dev rüzgâr kuleleri ve dönen süpürücü hayatta kalma arenası',
    archetype: 'survival',
    difficulty: 3,
    durationSec: 55,
    skyTop: '#0369a1',
    skyMid: '#38bdf8',
    skyBottom: '#f8fafc',
    fogColor: '#bae6fd',
    fogDensity: 0.004,
    sunColor: '#ffffff',
    ambientColor: '#7dd3fc',
    scenery: 'wind_arena',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.4, 5],
    finishZ: -12,
    platforms: [
      // Giant central circular spinning arena!
      { id: 'wt_center', x: 0, y: 0, z: 0, hx: 11.5, hy: 0.8, hz: 11.5, isCircle: true, kind: 'rotating_disc', spinSpeed: 0.65, material: 'vinyl_radial', colorA: '#38bdf8', colorB: '#facc15', rimColor: '#ec4899', isCheckpoint: true },
      // 4 outer bouncy safety drums
      { id: 'wt_b1', x: -12.5, y: -0.4, z: 0, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'vinyl_chevron', colorA: '#ec4899', colorB: '#ffffff', rimColor: '#facc15' },
      { id: 'wt_b2', x: 12.5, y: -0.4, z: 0, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'vinyl_chevron', colorA: '#ec4899', colorB: '#ffffff', rimColor: '#facc15' },
      { id: 'wt_b3', x: 0, y: -0.4, z: -12.5, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'vinyl_chevron', colorA: '#22c55e', colorB: '#ffffff', rimColor: '#facc15' },
      { id: 'wt_b4', x: 0, y: -0.4, z: 12.5, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'vinyl_chevron', colorA: '#22c55e', colorB: '#ffffff', rimColor: '#facc15' },
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 1.2, z: 0, length: 10.6, speed: 1.55, blades: 2, color: '#ef4444', style: 'bar' },
      { kind: 'spinner', x: 0, y: 2.3, z: 0, length: 9.8, speed: -1.1, blades: 2, color: '#facc15', style: 'bar' },
      { kind: 'fan', x: -9.5, y: 1.4, z: 0, radius: 5.5, dirX: 1, dirY: 0.12, dirZ: 0, strength: 13, color: '#22d3ee' },
      { kind: 'fan', x: 9.5, y: 1.4, z: 0, radius: 5.5, dirX: -1, dirY: 0.12, dirZ: 0, strength: 13, color: '#22d3ee' },
    ],
  },

  // -------------------------------------------------------------------------
  // 23 – DRAGON'S KEEP (Dragon tail sweepers, flame jets, collapsing castle bridges!)
  // -------------------------------------------------------------------------
  {
    id: 23,
    slug: 'dragons_keep',
    name: "DRAGON'S KEEP",
    subtitle: 'Ejderha kuyruğu süpürücüleri, alev sütunları ve çöken taş köprüler',
    archetype: 'race',
    difficulty: 3,
    durationSec: 92,
    skyTop: '#1c1917',
    skyMid: '#7f1d1d',
    skyBottom: '#ea580c',
    fogColor: '#450a0a',
    fogDensity: 0.0055,
    sunColor: '#fed7aa',
    ambientColor: '#f97316',
    scenery: 'dragon_keep',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -80,
    platforms: [
      makeStartPad(0, 'volcanic', '#44403c', '#292524', '#ef4444'),
      { id: 'dk_1', x: 0, y: 0.2, z: -15, hx: 5.6, hy: 0.7, hz: 9.5, kind: 'static', material: 'volcanic', colorA: '#57534e', colorB: '#44403c', rimColor: '#f97316' },
      // Collapsing stone bridge over fire pit
      ...buildHexGrid('dk_br', 0, 0.4, -34, 2, 1.8, 'volcanic', '#57534e', '#7f1d1d', '#f97316'),
      { id: 'dk_mid', x: 0, y: 0.6, z: -50, hx: 6.4, hy: 0.7, hz: 6.4, isCircle: true, kind: 'static', material: 'volcanic', colorA: '#292524', colorB: '#b91c1c', rimColor: '#facc15', isCheckpoint: true },
      { id: 'dk_top', x: 0, y: 1.8, z: -65, hx: 4.8, hy: 0.7, hz: 8.5, slopeZ: -0.14, kind: 'static', material: 'volcanic', colorA: '#44403c', colorB: '#78350f', rimColor: '#ef4444' },
      makeFinishPad(-80, 3.2, 'volcanic', '#facc15', '#dc2626', '#ffffff'),
    ],
    obstacles: [
      { kind: 'laser', x: 0, y: 1.2, z: -11, width: 5.4, period: 2.8, duty: 0.42, phase: 0, color: '#f97316', style: 'flame' },
      { kind: 'laser', x: 0, y: 1.2, z: -19, width: 5.4, period: 2.8, duty: 0.42, phase: 1.4, color: '#ef4444', style: 'flame' },
      { kind: 'spinner', x: 0, y: 1.6, z: -50, length: 6.0, speed: 2.05, blades: 2, color: '#dc2626', style: 'dragon' },
      { kind: 'pusher', x: 0, y: 2.6, z: -66, hx: 2.5, hy: 1.4, hz: 0.9, axis: 'x', amplitude: 3.4, speed: 2.2, phase: 0, color: '#78716c', style: 'gate' },
    ],
  },

  // -------------------------------------------------------------------------
  // 24 – MIRROR DIMENSION (Crystal glass paths, fake drop illusions, portals & light beams)
  // -------------------------------------------------------------------------
  {
    id: 24,
    slug: 'mirror_dimension',
    name: 'MIRROR DIMENSION',
    subtitle: 'Kristal cam geçitler, yanıltıcı zeminler ve ışınlanma aynaları',
    archetype: 'race',
    difficulty: 3,
    durationSec: 90,
    skyTop: '#0f172a',
    skyMid: '#38bdf8',
    skyBottom: '#e879f9',
    fogColor: '#1e293b',
    fogDensity: 0.0045,
    sunColor: '#f0f9ff',
    ambientColor: '#a5f3fc',
    scenery: 'mirror_void',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -78,
    platforms: [
      makeStartPad(0, 'mirror_glass', '#e0f2fe', '#c084fc', '#ffffff'),
      // 3-row crystal memory bridge (fake_drop vs solid!)
      { id: 'md_1a', x: -3.6, y: 0, z: -10, hx: 1.7, hy: 0.4, hz: 3.2, kind: 'static', material: 'mirror_glass', colorA: '#bae6fd', colorB: '#e879f9', rimColor: '#ffffff' },
      { id: 'md_1b', x: 0, y: 0, z: -10, hx: 1.7, hy: 0.4, hz: 3.2, kind: 'fake_drop', material: 'mirror_glass', colorA: '#bae6fd', colorB: '#e879f9', rimColor: '#ffffff' },
      { id: 'md_1c', x: 3.6, y: 0, z: -10, hx: 1.7, hy: 0.4, hz: 3.2, kind: 'static', material: 'mirror_glass', colorA: '#bae6fd', colorB: '#e879f9', rimColor: '#ffffff' },

      { id: 'md_2a', x: -3.6, y: 0.2, z: -18, hx: 1.7, hy: 0.4, hz: 3.2, kind: 'fake_drop', material: 'mirror_glass', colorA: '#c084fc', colorB: '#38bdf8', rimColor: '#ffffff' },
      { id: 'md_2b', x: 0, y: 0.2, z: -18, hx: 1.7, hy: 0.4, hz: 3.2, kind: 'static', material: 'mirror_glass', colorA: '#c084fc', colorB: '#38bdf8', rimColor: '#ffffff' },
      { id: 'md_2c', x: 3.6, y: 0.2, z: -18, hx: 1.7, hy: 0.4, hz: 3.2, kind: 'static', material: 'mirror_glass', colorA: '#c084fc', colorB: '#38bdf8', rimColor: '#ffffff' },

      { id: 'md_mid', x: 0, y: 0.5, z: -30, hx: 6.2, hy: 0.65, hz: 5.5, kind: 'static', material: 'mirror_glass', colorA: '#38bdf8', colorB: '#f0abfc', rimColor: '#ffffff', isCheckpoint: true },
      // Mirror portal split corridor
      { id: 'md_p1', x: 0, y: 0.8, z: -48, hx: 5.4, hy: 0.65, hz: 10.5, kind: 'ice', material: 'mirror_glass', colorA: '#e0f2fe', colorB: '#818cf8', rimColor: '#22d3ee' },
      { id: 'md_p2', x: 0, y: 1.2, z: -66, hx: 5.2, hy: 0.65, hz: 5.5, kind: 'static', material: 'mirror_glass', colorA: '#c084fc', colorB: '#22d3ee', rimColor: '#ffffff' },
      makeFinishPad(-78, 1.5, 'mirror_glass', '#22c55e', '#38bdf8', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 1.6, z: -48, length: 5.0, speed: 2.1, blades: 2, color: '#22d3ee', style: 'neon' },
      { kind: 'laser', x: 0, y: 1.6, z: -55, width: 5.2, period: 2.5, duty: 0.4, phase: 0, color: '#e879f9', style: 'laser' },
      { kind: 'portal', entryX: -4.2, entryY: 1.4, entryZ: -32, exitX: 0, exitY: 2.4, exitZ: -64, radius: 1.5, color: '#22d3ee' },
    ],
  },

  // -------------------------------------------------------------------------
  // 25 – VOLCANO CROWN (FINAL MAP: Collapsing hex rings + floating Summit Crown!)
  // -------------------------------------------------------------------------
  {
    id: 25,
    slug: 'volcano_crown',
    name: 'VOLCANO CROWN',
    subtitle: 'FİNAL: Çöken altıgen volkan arenası ve zirvedeki Altın Taç!',
    archetype: 'crown_final',
    difficulty: 3,
    durationSec: 95,
    skyTop: '#450a0a',
    skyMid: '#b91c1c',
    skyBottom: '#facc15',
    fogColor: '#7f1d1d',
    fogDensity: 0.005,
    sunColor: '#fef08a',
    ambientColor: '#fb923c',
    scenery: 'volcano_crown',
    gravityScale: 1,
    voidY: -9,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -64,
    crownPos: [0, 8.6, -64],
    platforms: [
      makeStartPad(0, 'volcanic', '#292524', '#ef4444', '#facc15'),
      // Hexagonal collapsing magma field
      ...buildHexGrid('vc_hex', 0, 0.2, -17, 2, 1.9, 'volcanic', '#44403c', '#dc2626', '#facc15'),
      // Rising magma ring bridge
      { id: 'vc_r1', x: 0, y: 2.5, z: -37, hx: 5.6, hy: 0.7, hz: 9.5, slopeZ: -0.22, kind: 'static', material: 'volcanic', colorA: '#57534e', colorB: '#ea580c', rimColor: '#fde047', isCheckpoint: true },
      // Moving summit jump pad to the floating Golden Crown!
      { id: 'vc_b1', x: 0, y: 4.8, z: -53, hx: 3.4, hy: 0.7, hz: 3.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'vinyl_radial', colorA: '#facc15', colorB: '#ef4444', rimColor: '#ffffff' },
      { id: 'vc_crown_pad', x: 0, y: 6.8, z: -64, hx: 4.6, hy: 0.75, hz: 4.6, isCircle: true, kind: 'static', material: 'volcanic', colorA: '#facc15', colorB: '#b45309', rimColor: '#ffffff', isFinish: true },
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 1.2, z: -17, length: 6.2, speed: 1.8, blades: 2, color: '#f97316', style: 'dragon' },
      { kind: 'laser', x: 0, y: 3.6, z: -37, width: 5.4, period: 2.6, duty: 0.4, phase: 0, color: '#ef4444', style: 'lava_jet' },
      { kind: 'spinner', x: 0, y: 7.7, z: -64, length: 4.2, speed: 2.1, blades: 2, color: '#ef4444', style: 'bar' },
    ],
  },

  // -------------------------------------------------------------------------
  // 26 – SUMMIT OF GIANTS (Vertical alpine mountain climb with lifts & rockfalls!)
  // -------------------------------------------------------------------------
  {
    id: 26,
    slug: 'summit_of_giants',
    name: 'SUMMIT OF GIANTS',
    subtitle: 'Dev dağ zirvesine dikey tırmanış, asansörler ve düşen kayalar',
    archetype: 'climb',
    difficulty: 3,
    durationSec: 98,
    skyTop: '#0c4a6e',
    skyMid: '#38bdf8',
    skyBottom: '#f8fafc',
    fogColor: '#cbd5e1',
    fogDensity: 0.004,
    sunColor: '#ffffff',
    ambientColor: '#93c5fd',
    scenery: 'giant_summit',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -74,
    platforms: [
      makeStartPad(0, 'concrete', '#475569', '#94a3b8', '#38bdf8'),
      { id: 'sg26_r1', x: 0, y: 2.4, z: -15, hx: 6.0, hy: 0.7, hz: 10.0, slopeZ: -0.22, kind: 'static', material: 'concrete', colorA: '#64748b', colorB: '#cbd5e1', rimColor: '#facc15' },
      { id: 'sg26_el1', x: -3.2, y: 5.5, z: -30, hx: 2.8, hy: 0.65, hz: 3.4, kind: 'moving', moveAxis: 'y', moveAmp: 2.6, moveSpeed: 1.4, movePhase: 0, material: 'vinyl_stripes', colorA: '#38bdf8', colorB: '#facc15', rimColor: '#ffffff' },
      { id: 'sg26_el2', x: 3.2, y: 5.5, z: -30, hx: 2.8, hy: 0.65, hz: 3.4, kind: 'moving', moveAxis: 'y', moveAmp: 2.6, moveSpeed: 1.4, movePhase: 3.1, material: 'vinyl_stripes', colorA: '#38bdf8', colorB: '#facc15', rimColor: '#ffffff' },
      { id: 'sg26_mid', x: 0, y: 8.2, z: -42, hx: 6.2, hy: 0.7, hz: 5.5, kind: 'static', material: 'ice', colorA: '#bae6fd', colorB: '#64748b', rimColor: '#facc15', isCheckpoint: true },
      { id: 'sg26_r2', x: 0, y: 10.6, z: -58, hx: 5.2, hy: 0.7, hz: 9.5, slopeZ: -0.24, kind: 'ice', material: 'ice', colorA: '#e0f2fe', colorB: '#7dd3fc', rimColor: '#0284c7' },
      makeFinishPad(-74, 13.0, 'ice', '#22c55e', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'boulder', startX: -2.4, startY: 5.4, startZ: -25, endZ: -5, radius: 1.35, speed: 11.5, phase: 0, color: '#475569', style: 'rock' },
      { kind: 'boulder', startX: 2.4, startY: 5.4, startZ: -25, endZ: -5, radius: 1.35, speed: 12.2, phase: 1.4, color: '#64748b', style: 'rock' },
      { kind: 'fan', x: -5.4, y: 11.2, z: -57, radius: 4.5, dirX: 1, dirY: 0.12, dirZ: 0, strength: 13.5, color: '#e0f2fe' },
      { kind: 'hammer', x: 0, y: 14.2, z: -63, armLength: 3.8, speed: 2.0, phase: 0, color: '#38bdf8', style: 'hammer' },
    ],
  },

  // -------------------------------------------------------------------------
  // 27 – GRAND GAUNTLET (Epic multi-stage combination of EVERY major obstacle!)
  // -------------------------------------------------------------------------
  {
    id: 27,
    slug: 'grand_gauntlet',
    name: 'GRAND GAUNTLET',
    subtitle: 'Çok aşamalı büyük maraton: çekiçler, rampalar, diskler ve çöken zeminler',
    archetype: 'race',
    difficulty: 3,
    durationSec: 105,
    skyTop: '#1d4ed8',
    skyMid: '#ec4899',
    skyBottom: '#facc15',
    fogColor: '#f5d0fe',
    fogDensity: 0.0038,
    sunColor: '#fffbeb',
    ambientColor: '#f9a8d4',
    scenery: 'gauntlet_fortress',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -94,
    platforms: [
      makeStartPad(0, 'vinyl_chevron', '#3b82f6', '#ec4899', '#ffe14d'),
      // Stage 1: Conveyor + boxing pistons
      { id: 'gg_1', x: 0, y: 0, z: -14, hx: 5.8, hy: 0.65, hz: 9.0, kind: 'conveyor', conveyorDir: [0, -1], conveyorSpeed: 6.5, material: 'vinyl_chevron', colorA: '#facc15', colorB: '#fb923c', rimColor: '#3b82f6' },
      // Stage 2: Twin rotating discs
      { id: 'gg_d1', x: 0, y: 0.4, z: -31, hx: 6.2, hy: 0.65, hz: 6.2, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.25, material: 'vinyl_radial', colorA: '#ec4899', colorB: '#38bdf8', rimColor: '#ffffff', isCheckpoint: true },
      // Stage 3: Bouncy lilypad drums
      { id: 'gg_b1', x: -3.0, y: 0.8, z: -44, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'jelly', colorA: '#84cc16', colorB: '#f472b6', rimColor: '#ffe14d' },
      { id: 'gg_b2', x: 3.0, y: 0.8, z: -44, hx: 2.4, hy: 0.65, hz: 2.4, isCircle: true, kind: 'bounce_drum', bouncePower: 14.5, material: 'jelly', colorA: '#38bdf8', colorB: '#facc15', rimColor: '#ffffff' },
      // Stage 4: Collapsing hex deck
      ...buildHexGrid('gg_hex', 0, 2.2, -59, 2, 1.8, 'coliseum_hex', '#a855f7', '#38bdf8', '#ffe14d'),
      // Stage 5: Final hammer ramp!
      { id: 'gg_r', x: 0, y: 3.8, z: -78, hx: 5.5, hy: 0.7, hz: 9.5, slopeZ: -0.18, kind: 'static', material: 'vinyl_stripes', colorA: '#ec4899', colorB: '#facc15', rimColor: '#ffffff', isCheckpoint: true },
      makeFinishPad(-94, 5.6, 'vinyl_chevron', '#22c55e', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'pusher', x: -5.4, y: 1.2, z: -12, hx: 1.8, hy: 1.1, hz: 1.4, axis: 'x', amplitude: 3.4, speed: 2.3, phase: 0, color: '#ef4444', style: 'boxing' },
      { kind: 'pusher', x: 5.4, y: 1.2, z: -18, hx: 1.8, hy: 1.1, hz: 1.4, axis: 'x', amplitude: 3.4, speed: 2.3, phase: 2.5, color: '#38bdf8', style: 'boxing' },
      { kind: 'spinner', x: 0, y: 1.3, z: -31, length: 5.6, speed: -1.9, blades: 4, color: '#ffe14d', style: 'windmill' },
      { kind: 'hammer', x: 0, y: 7.2, z: -78, armLength: 4.0, speed: 2.2, phase: 0, color: '#ef4444', style: 'hammer' },
    ],
  },

  // -------------------------------------------------------------------------
  // 28 – THUNDERSTORM TOWER (Stormy sky tower climb with lightning zones & gusts!)
  // -------------------------------------------------------------------------
  {
    id: 28,
    slug: 'thunderstorm_tower',
    name: 'THUNDERSTORM TOWER',
    subtitle: 'Fırtınalı gökyüzünde yıldırım bölgeleri, rüzgâr ve kule asansörleri',
    archetype: 'climb',
    difficulty: 3,
    durationSec: 95,
    skyTop: '#0f172a',
    skyMid: '#334155',
    skyBottom: '#1e3a8a',
    fogColor: '#1e293b',
    fogDensity: 0.0055,
    sunColor: '#fde047',
    ambientColor: '#60a5fa',
    scenery: 'storm_tower',
    gravityScale: 1,
    voidY: -10,
    spawnOrigin: [0, 1.2, 0],
    finishZ: -74,
    platforms: [
      makeStartPad(0, 'metal_factory', '#1e293b', '#334155', '#facc15'),
      { id: 'tt_1', x: 0, y: 0.8, z: -14, hx: 5.6, hy: 0.65, hz: 8.5, slopeZ: -0.1, kind: 'static', material: 'metal_factory', colorA: '#334155', colorB: '#1e3a8a', rimColor: '#fde047' },
      { id: 'tt_d1', x: 0, y: 2.2, z: -30, hx: 6.2, hy: 0.7, hz: 6.2, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.3, material: 'vinyl_radial', colorA: '#1e3a8a', colorB: '#facc15', rimColor: '#38bdf8', isCheckpoint: true },
      { id: 'tt_el', x: 0, y: 4.8, z: -45, hx: 4.2, hy: 0.65, hz: 4.2, kind: 'moving', moveAxis: 'y', moveAmp: 2.4, moveSpeed: 1.5, movePhase: 0, material: 'metal_factory', colorA: '#475569', colorB: '#facc15', rimColor: '#38bdf8' },
      { id: 'tt_br', x: 0, y: 7.4, z: -60, hx: 4.2, hy: 0.65, hz: 9.0, kind: 'static', material: 'metal_factory', colorA: '#1e293b', colorB: '#38bdf8', rimColor: '#fde047' },
      makeFinishPad(-74, 7.8, 'metal_factory', '#facc15', '#38bdf8', '#ffffff'),
    ],
    obstacles: [
      { kind: 'laser', x: 0, y: 1.8, z: -14, width: 5.4, period: 2.4, duty: 0.38, phase: 0, color: '#fde047', style: 'lightning' },
      { kind: 'spinner', x: 0, y: 3.1, z: -30, length: 5.6, speed: -2.0, blades: 2, color: '#fde047', style: 'neon' },
      { kind: 'fan', x: -5.2, y: 8.4, z: -58, radius: 4.5, dirX: 1, dirY: 0.15, dirZ: 0, strength: 14.5, color: '#93c5fd' },
      { kind: 'laser', x: 0, y: 8.3, z: -63, width: 4.2, period: 2.2, duty: 0.4, phase: 1.1, color: '#38bdf8', style: 'lightning' },
    ],
  },

  // -------------------------------------------------------------------------
  // 29 – ORBITAL RING (Giant spinning ring in outer space with gravity shifts!)
  // -------------------------------------------------------------------------
  {
    id: 29,
    slug: 'orbital_ring',
    name: 'ORBITAL RING',
    subtitle: 'Uzayda dönen dev halka, enerji kapıları ve yerçekimi geçişleri',
    archetype: 'race',
    difficulty: 3,
    durationSec: 92,
    skyTop: '#020617',
    skyMid: '#1e1b4b',
    skyBottom: '#0c4a6e',
    fogColor: '#020617',
    fogDensity: 0.0028,
    sunColor: '#e0f2fe',
    ambientColor: '#38bdf8',
    scenery: 'orbital_ring',
    gravityScale: 0.68,
    voidY: -14,
    spawnOrigin: [0, 1.4, 0],
    finishZ: -80,
    platforms: [
      makeStartPad(0, 'space_hull', '#0f172a', '#1e293b', '#22d3ee'),
      // Giant spinning orbital rings in series!
      { id: 'or_1', x: 0, y: 0.4, z: -16, hx: 6.8, hy: 0.65, hz: 6.8, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.25, material: 'space_hull', colorA: '#1e293b', colorB: '#22d3ee', rimColor: '#a855f7' },
      { id: 'or_2', x: 0, y: 1.2, z: -34, hx: 6.8, hy: 0.65, hz: 6.8, isCircle: true, kind: 'rotating_disc', spinSpeed: -1.35, material: 'space_hull', colorA: '#0f172a', colorB: '#ec4899', rimColor: '#22d3ee', isCheckpoint: true },
      { id: 'or_b', x: 0, y: 1.6, z: -49, hx: 3.4, hy: 0.65, hz: 3.4, isCircle: true, kind: 'bounce_drum', bouncePower: 13.0, material: 'neon_grid', colorA: '#a855f7', colorB: '#22d3ee', rimColor: '#fde047' },
      { id: 'or_3', x: 0, y: 4.0, z: -64, hx: 6.2, hy: 0.65, hz: 6.2, isCircle: true, kind: 'rotating_disc', spinSpeed: 1.4, material: 'space_hull', colorA: '#1e293b', colorB: '#facc15', rimColor: '#22d3ee' },
      makeFinishPad(-80, 4.6, 'space_hull', '#22d3ee', '#facc15', '#ffffff'),
    ],
    obstacles: [
      { kind: 'spinner', x: 0, y: 1.4, z: -16, length: 6.2, speed: -1.6, blades: 2, color: '#22d3ee', style: 'neon' },
      { kind: 'spinner', x: 0, y: 2.2, z: -34, length: 6.2, speed: 1.8, blades: 4, color: '#ec4899', style: 'neon' },
      { kind: 'laser', x: 0, y: 4.9, z: -64, width: 5.8, period: 2.3, duty: 0.4, phase: 0, color: '#22d3ee', style: 'laser' },
    ],
  },

  // -------------------------------------------------------------------------
  // 30 – CROWNFALL COLISEUM (GRAND FINAL ARENA: Multi-tier hex stadium + center Crown!)
  // -------------------------------------------------------------------------
  {
    id: 30,
    slug: 'crownfall_coliseum',
    name: 'CROWNFALL COLISEUM',
    subtitle: 'BÜYÜK FİNAL ARENASI: Çöken altıgen stadyum, dev süpürücüler ve Altın Taç!',
    archetype: 'crown_final',
    difficulty: 3,
    durationSec: 110,
    skyTop: '#2563eb',
    skyMid: '#ec4899',
    skyBottom: '#fde047',
    fogColor: '#fbcfe8',
    fogDensity: 0.0035,
    sunColor: '#fffbeb',
    ambientColor: '#facc15',
    scenery: 'crownfall_coliseum',
    gravityScale: 1,
    voidY: -14,
    spawnOrigin: [0, 1.4, 0],
    finishZ: -68,
    crownPos: [0, 9.6, -68],
    platforms: [
      makeStartPad(0, 'vinyl_chevron', '#2563eb', '#facc15', '#ffffff'),
      // Tier 1: Wide stadium entrance with twin spinners
      { id: 'cf_1', x: 0, y: 0.2, z: -15, hx: 7.4, hy: 0.7, hz: 9.0, kind: 'static', material: 'vinyl_stripes', colorA: '#ec4899', colorB: '#facc15', rimColor: '#38bdf8' },
      // Tier 2: Giant Hex-Collapse Coliseum Floor (2 layers deep — fall through top hexes onto lower backup hexes!)
      ...buildHexGrid('cf_top', 0, 0.8, -36, 2, 2.0, 'coliseum_hex', '#38bdf8', '#ec4899', '#ffe14d'),
      ...buildHexGrid('cf_low', 0, -2.8, -36, 2, 2.0, 'coliseum_hex', '#a855f7', '#facc15', '#ffffff'),
      // Bounce pad launching players from Coliseum floor up to the Crown Balcony!
      { id: 'cf_b1', x: 0, y: 1.0, z: -52, hx: 3.6, hy: 0.75, hz: 3.6, isCircle: true, kind: 'bounce_drum', bouncePower: 16.5, material: 'vinyl_radial', colorA: '#facc15', colorB: '#ec4899', rimColor: '#ffffff', isCheckpoint: true },
      // Moving golden bridge to the floating Coliseum Crown!
      { id: 'cf_br', x: 0, y: 6.4, z: -60, hx: 3.0, hy: 0.6, hz: 3.6, kind: 'moving', moveAxis: 'x', moveAmp: 2.2, moveSpeed: 1.5, movePhase: 0, material: 'vinyl_chevron', colorA: '#facc15', colorB: '#ffffff', rimColor: '#38bdf8' },
      { id: 'cf_crown_stage', x: 0, y: 7.6, z: -68, hx: 5.2, hy: 0.8, hz: 5.2, isCircle: true, kind: 'static', material: 'vinyl_radial', colorA: '#facc15', colorB: '#2563eb', rimColor: '#ffffff', isFinish: true },
    ],
    obstacles: [
      { kind: 'spinner', x: -3.2, y: 1.2, z: -15, length: 3.6, speed: 2.0, blades: 2, color: '#ef4444', style: 'bar' },
      { kind: 'spinner', x: 3.2, y: 1.2, z: -15, length: 3.6, speed: -2.0, blades: 2, color: '#38bdf8', style: 'bar' },
      { kind: 'spinner', x: 0, y: 1.8, z: -36, length: 7.4, speed: 1.6, blades: 2, color: '#facc15', style: 'windmill' },
      { kind: 'spinner', x: 0, y: 8.6, z: -68, length: 4.8, speed: 2.2, blades: 2, color: '#ec4899', style: 'neon' },
    ],
  },
];

export function getChaosMapById(id: number): ChaosMapSpec {
  return CHAOS_MAPS.find((m) => m.id === id) || CHAOS_MAPS[0];
}

/** Pick 1, 2, or 3 distinct maps for a tournament (ending on a Final Crown map for 2–3 round tournaments!) */
export function buildTournamentMapIds(
  roundCount: ChaosRoundCount,
  selectedMapId: number | 0
): number[] {
  if (roundCount === 1) {
    if (selectedMapId >= 1 && selectedMapId <= 30) return [selectedMapId];
    return [CHAOS_MAPS[Math.floor(Math.random() * CHAOS_MAPS.length)].id];
  }

  const finalPool = [25, 30, 27, 29];
  const nonFinals = CHAOS_MAPS.filter((m) => !finalPool.includes(m.id)).map((m) => m.id);
  const shuffle = (arr: number[]) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const picked: number[] = [];
  if (selectedMapId >= 1 && selectedMapId <= 30) {
    picked.push(selectedMapId);
  }
  const pool = shuffle(nonFinals.filter((id) => !picked.includes(id)));
  while (picked.length < roundCount - 1 && pool.length > 0) {
    picked.push(pool.shift()!);
  }
  const finalCandidates = shuffle(finalPool.filter((id) => !picked.includes(id)));
  picked.push(finalCandidates[0] || 30);
  return picked.slice(0, roundCount);
}
