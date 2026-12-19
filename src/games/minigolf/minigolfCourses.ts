import type { MinigolfCourseSelection, MinigolfHoleCount, MinigolfHoleSpec } from './types';

/**
 * 18 Distinct Handcrafted Mini Golf Holes across 6 Worlds (+ Hole #19 Tiebreaker Playoff).
 * Every single one of the 15 required obstacle mechanics is genuinely playable and physically active:
 *  1. Windmill (H4, H10)        6. Water Pool (H2, H7, H16)     11. Narrow Causeway (H3, H11)
 *  2. Moving Gate (H5, H12)     7. Sand Bunker (H1, H17)        12. Turntable Disc (H8, H14)
 *  3. Swinging Hammer (H6, H11) 8. Ice Zone (H9, H15)           13. Spiral Ramp (H13)
 *  4. Ramps (H1, H4, H10, H13)  9. Spring Bumper (H3, H7, H18)  14. Teleport Portal (H6, H14)
 *  5. Tunnel (H5, H16, H18)    10. Moving Bridge (H2, H12)      15. Speed Booster (H4, H15, H18)
 */

function boxWalls(
  x: number,
  z: number,
  hx: number,
  hz: number,
  y: number,
  mat: 'wood' | 'stone' | 'metal' | 'neon' | 'candy',
  openSides: Partial<{ north: boolean; south: boolean; east: boolean; west: boolean }> = {}
) {
  const walls: MinigolfHoleSpec['walls'] = [];
  if (!openSides.south) walls.push({ x1: x - hx, z1: z + hz, x2: x + hx, z2: z + hz, y, material: mat });
  if (!openSides.north) walls.push({ x1: x - hx, z1: z - hz, x2: x + hx, z2: z - hz, y, material: mat });
  if (!openSides.west) walls.push({ x1: x - hx, z1: z - hz, x2: x - hx, z2: z + hz, y, material: mat });
  if (!openSides.east) walls.push({ x1: x + hx, z1: z - hz, x2: x + hx, z2: z + hz, y, material: mat });
  return walls;
}

export const MINIGOLF_HOLES: MinigolfHoleSpec[] = [
  // =========================================================================
  // WORLD 1: TROPICAL ISLAND (Holes 1–3)
  // =========================================================================
  {
    id: 1,
    name: 'Palmiye Sahili',
    theme: 'tropical',
    par: 2,
    tee: [0, 0, 5.2],
    cup: [0, 0.52, -5.2],
    voidY: -1.5,
    mechanicTag: 'Kum Tuzağı & Eğimli Rampa',
    surfaces: [
      { id: 's1', x: 0, z: 3.4, hx: 1.7, hz: 2.6, y: 0, zone: 'grass' },
      { id: 's2', x: -0.95, z: 2.5, hx: 0.65, hz: 1.0, y: 0.008, zone: 'sand' },
      { id: 's3', x: 0, z: -0.4, hx: 1.7, hz: 1.3, y: 0.26, slopeZ: -0.2, zone: 'grass' },
      { id: 's4', x: 0, z: -3.8, hx: 1.9, hz: 2.2, y: 0.52, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 3.4, 1.7, 2.6, 0, 'wood', { north: true }),
      { x1: -1.7, z1: 0.8, x2: -1.7, z2: -1.7, y: 0.26, material: 'wood' },
      { x1: 1.7, z1: 0.8, x2: 1.7, z2: -1.7, y: 0.26, material: 'wood' },
      ...boxWalls(0, -3.8, 1.9, 2.2, 0.52, 'wood', { south: true }),
      // Angled wooden bank deflector
      { x1: 0.6, z1: -2.0, x2: 1.85, z2: -3.2, y: 0.52, material: 'wood' },
    ],
    obstacles: [
      { kind: 'bumper', x: 0.65, y: 0.52, z: -3.5, radius: 0.34, power: 1.35 },
    ],
  },
  {
    id: 2,
    name: 'Turkuaz Lagün Köprüsü',
    theme: 'tropical',
    par: 3,
    tee: [0, 0, 6.2],
    cup: [0, 0, -6.0],
    voidY: -1.2,
    mechanicTag: 'Hareketli Köprü & Su Havuzu',
    surfaces: [
      { id: 't1', x: 0, z: 4.5, hx: 1.8, hz: 2.4, y: 0, zone: 'grass' },
      // Water lagoon below the bridge
      { id: 'w1', x: 0, z: 0, hx: 3.4, hz: 2.3, y: -0.35, zone: 'water' },
      // Moving wooden drawbridge sliding left-right across the lagoon!
      {
        id: 'b1',
        x: 0,
        z: 0,
        hx: 0.85,
        hz: 2.25,
        y: 0.01,
        zone: 'grass',
        movingBridge: { axis: 'x', amplitude: 1.25, speed: 1.15, phase: 0 },
      },
      { id: 't2', x: 0, z: -4.5, hx: 2.0, hz: 2.4, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.5, 1.8, 2.4, 0, 'wood', { north: true }),
      ...boxWalls(0, -4.5, 2.0, 2.4, 0, 'wood', { south: true }),
    ],
    obstacles: [
      { kind: 'bumper', x: -0.85, y: 0, z: -4.2, radius: 0.32, power: 1.3 },
      { kind: 'bumper', x: 0.85, y: 0, z: -4.2, radius: 0.32, power: 1.3 },
    ],
  },
  {
    id: 3,
    name: 'Mercan Geçidi',
    theme: 'tropical',
    par: 3,
    tee: [-3.2, 0, 4.5],
    cup: [3.2, 0, -4.4],
    voidY: -1.4,
    mechanicTag: 'Dar Geçit & Yaylı Platformlar',
    surfaces: [
      { id: 'c1', x: -3.2, z: 2.5, hx: 1.5, hz: 2.6, y: 0, zone: 'grass' },
      // Narrow wooden plank causeway connecting the islands
      { id: 'c2', x: 0, z: 0, hx: 2.2, hz: 0.62, y: 0, zone: 'grass' },
      { id: 'c3', x: 3.2, z: -2.4, hx: 1.6, hz: 2.8, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(-3.2, 2.5, 1.5, 2.6, 0, 'wood', { east: true }),
      { x1: -1.7, z1: 2.6, x2: -1.7, z2: 0.65, y: 0, material: 'wood' },
      ...boxWalls(3.2, -2.4, 1.6, 2.8, 0, 'wood', { west: true }),
      { x1: 1.6, z1: -0.65, x2: 1.6, z2: -5.2, y: 0, material: 'wood' },
      // 45-degree corner bank shot helpers
      { x1: -4.7, z1: 0.6, x2: -3.6, z2: -0.1, y: 0, material: 'wood' },
      { x1: 3.8, z1: 0.4, x2: 4.8, z2: -0.6, y: 0, material: 'wood' },
    ],
    obstacles: [
      { kind: 'bumper', x: -3.2, y: 0, z: 0.1, radius: 0.38, power: 1.45 },
      { kind: 'bumper', x: 3.2, y: 0, z: -0.1, radius: 0.38, power: 1.45 },
    ],
  },

  // =========================================================================
  // WORLD 2: NEON CYBER CITY (Holes 4–6)
  // =========================================================================
  {
    id: 4,
    name: 'Siber Türbin',
    theme: 'cyber',
    par: 3,
    tee: [0, 0, 6.2],
    cup: [0, 0.72, -6.2],
    voidY: -1.5,
    mechanicTag: 'Yel Değirmeni, Hızlandırıcı & Metal Rampa',
    surfaces: [
      { id: 'cy1', x: 0, z: 4.4, hx: 1.8, hz: 2.4, y: 0, zone: 'grass' },
      { id: 'cy_boost', x: 0, z: 2.5, hx: 0.7, hz: 0.9, y: 0.01, zone: 'boost', boostDir: [0, -1], boostStrength: 13.5 },
      { id: 'cy2', x: 0, z: 0.2, hx: 1.8, hz: 1.8, y: 0.36, slopeZ: -0.2, zone: 'grass' },
      { id: 'cy3', x: 0, z: -4.4, hx: 2.1, hz: 2.8, y: 0.72, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.4, 1.8, 2.4, 0, 'neon', { north: true }),
      { x1: -1.8, z1: 2.0, x2: -1.8, z2: -1.6, y: 0.36, material: 'neon' },
      { x1: 1.8, z1: 2.0, x2: 1.8, z2: -1.6, y: 0.36, material: 'neon' },
      ...boxWalls(0, -4.4, 2.1, 2.8, 0.72, 'neon', { south: true }),
    ],
    obstacles: [
      { kind: 'windmill', x: 0, y: 0.72, z: -2.5, bladeLength: 1.25, speed: 1.85 },
    ],
  },
  {
    id: 5,
    name: 'Lazer Kapı Tüneli',
    theme: 'cyber',
    par: 3,
    tee: [0, 0, 6.0],
    cup: [0, 0, -6.0],
    voidY: -1.5,
    mechanicTag: 'Hareketli Lazer Kapılar & Işıklı Tünel',
    surfaces: [
      { id: 'lg1', x: 0, z: 4.2, hx: 1.9, hz: 2.4, y: 0, zone: 'grass' },
      { id: 'lg_tun', x: 0, z: 0, hx: 1.2, hz: 2.0, y: 0, zone: 'grass', hasTunnelRoof: true },
      { id: 'lg2', x: 0, z: -4.2, hx: 2.0, hz: 2.4, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.2, 1.9, 2.4, 0, 'neon', { north: true }),
      { x1: -1.2, z1: 1.9, x2: -1.2, z2: -1.9, y: 0, material: 'metal' },
      { x1: 1.2, z1: 1.9, x2: 1.2, z2: -1.9, y: 0, material: 'metal' },
      ...boxWalls(0, -4.2, 2.0, 2.4, 0, 'neon', { south: true }),
    ],
    obstacles: [
      { kind: 'gate', x: 0, y: 0, z: 2.05, width: 1.15, slideAmplitude: 1.05, speed: 2.0, phase: 0 },
      { kind: 'gate', x: 0, y: 0, z: -2.05, width: 1.15, slideAmplitude: 1.05, speed: 2.0, phase: Math.PI },
    ],
  },
  {
    id: 6,
    name: 'Kuantum Portal',
    theme: 'cyber',
    par: 3,
    tee: [-3.4, 0, 4.2],
    cup: [3.4, 0.5, -4.2],
    voidY: -1.6,
    mechanicTag: 'Işınlanma Tüneli & Dönen Çekiç',
    surfaces: [
      { id: 'qp1', x: -3.4, z: 1.6, hx: 1.7, hz: 3.4, y: 0, zone: 'grass' },
      { id: 'qp2', x: 3.4, z: -1.6, hx: 1.9, hz: 3.4, y: 0.5, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(-3.4, 1.6, 1.7, 3.4, 0, 'neon'),
      ...boxWalls(3.4, -1.6, 1.9, 3.4, 0.5, 'neon'),
    ],
    obstacles: [
      { kind: 'hammer', x: -3.4, y: 0, z: 1.2, armRadius: 1.25, speed: 2.1 },
      {
        kind: 'portal',
        entryX: -3.4,
        entryY: 0,
        entryZ: -1.1,
        exitX: 3.4,
        exitY: 0.5,
        exitZ: 1.1,
        exitAngle: 0, // exits heading -Z toward cup!
        radius: 0.45,
        color: '#22d3ee',
      },
      { kind: 'bumper', x: 3.4, y: 0.5, z: -1.8, radius: 0.36, power: 1.3 },
    ],
  },

  // =========================================================================
  // WORLD 3: CANDY WORLD (Holes 7–9)
  // =========================================================================
  {
    id: 7,
    name: 'Çikolata Şelalesi',
    theme: 'candy',
    par: 3,
    tee: [0, 0, 6.0],
    cup: [0, 0, -5.8],
    voidY: -1.4,
    mechanicTag: 'Çikolata Havuzu & Dev Lolipop Yayları',
    surfaces: [
      { id: 'cw1', x: 0, z: 4.2, hx: 2.2, hz: 2.4, y: 0, zone: 'grass' },
      // Left and right marshmallow side lanes framing a central chocolate pool!
      { id: 'cw_choc', x: 0, z: 0, hx: 0.85, hz: 1.8, y: -0.22, zone: 'water' },
      { id: 'cw_l', x: -1.55, z: 0, hx: 0.72, hz: 2.0, y: 0, zone: 'grass' },
      { id: 'cw_r', x: 1.55, z: 0, hx: 0.72, hz: 2.0, y: 0, zone: 'grass' },
      { id: 'cw2', x: 0, z: -4.2, hx: 2.2, hz: 2.4, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.2, 2.2, 2.4, 0, 'candy', { north: true }),
      { x1: -2.27, z1: 1.9, x2: -2.27, z2: -1.9, y: 0, material: 'candy' },
      { x1: 2.27, z1: 1.9, x2: 2.27, z2: -1.9, y: 0, material: 'candy' },
      ...boxWalls(0, -4.2, 2.2, 2.4, 0, 'candy', { south: true }),
    ],
    obstacles: [
      { kind: 'bumper', x: -1.55, y: 0, z: 0.2, radius: 0.3, power: 1.4 },
      { kind: 'bumper', x: 1.55, y: 0, z: -0.4, radius: 0.3, power: 1.4 },
    ],
  },
  {
    id: 8,
    name: 'Şeker Çarkı',
    theme: 'candy',
    par: 3,
    tee: [0, 0, 6.2],
    cup: [0, 0, -6.2],
    voidY: -1.4,
    mechanicTag: 'Dönen Dairesel Platform',
    surfaces: [
      { id: 'sc1', x: 0, z: 4.7, hx: 1.6, hz: 2.0, y: 0, zone: 'grass' },
      // Giant rotating circular candy turntable!
      {
        id: 'sc_turn',
        x: 0,
        z: 0,
        hx: 2.75,
        hz: 2.75,
        y: 0.005,
        zone: 'grass',
        isCircle: true,
        turntableSpeed: 0.95,
      },
      { id: 'sc2', x: 0, z: -4.7, hx: 1.8, hz: 2.0, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.7, 1.6, 2.0, 0, 'candy', { north: true }),
      ...boxWalls(0, -4.7, 1.8, 2.0, 0, 'candy', { south: true }),
    ],
    obstacles: [
      { kind: 'bumper', x: 0, y: 0, z: 0, radius: 0.52, power: 1.45 },
    ],
  },
  {
    id: 9,
    name: 'Buzlu Glazür Kaydırak',
    theme: 'candy',
    par: 3,
    tee: [-3.4, 0, 4.6],
    cup: [3.2, 0, -4.5],
    voidY: -1.4,
    mechanicTag: 'Kaygan Buz Bölgesi & Bank Vuruşu',
    surfaces: [
      { id: 'bg1', x: -3.4, z: 3.2, hx: 1.4, hz: 2.0, y: 0, zone: 'grass' },
      // Long slippery ice glaze corridor
      { id: 'bg_ice', x: 0, z: 0, hx: 4.8, hz: 1.5, y: 0, zone: 'ice' },
      { id: 'bg2', x: 3.2, z: -3.1, hx: 1.6, hz: 2.0, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(-3.4, 3.2, 1.4, 2.0, 0, 'candy', { north: true }),
      { x1: -4.8, z1: 1.5, x2: -4.8, z2: -1.5, y: 0, material: 'candy' },
      { x1: -4.8, z1: -1.5, x2: 1.6, z2: -1.5, y: 0, material: 'candy' },
      { x1: -2.0, z1: 1.5, x2: 4.8, z2: 1.5, y: 0, material: 'candy' },
      { x1: 4.8, z1: 1.5, x2: 4.8, z2: -1.5, y: 0, material: 'candy' },
      ...boxWalls(3.2, -3.1, 1.6, 2.0, 0, 'candy', { south: true }),
      // 45° reflective corner bumpers
      { x1: -4.8, z1: -0.4, x2: -3.7, z2: -1.5, y: 0, material: 'candy' },
      { x1: 3.7, z1: 1.5, x2: 4.8, z2: 0.4, y: 0, material: 'candy' },
    ],
    obstacles: [
      { kind: 'bumper', x: 0, y: 0, z: 0, radius: 0.42, power: 1.35 },
    ],
  },

  // =========================================================================
  // WORLD 4: MEDIEVAL CASTLE (Holes 10–12)
  // =========================================================================
  {
    id: 10,
    name: 'Değirmen Kulesi',
    theme: 'medieval',
    par: 3,
    tee: [0, 0, 6.2],
    cup: [0, 0.6, -6.0],
    voidY: -1.5,
    mechanicTag: 'Klasik Yel Değirmeni & Taş Rampa',
    surfaces: [
      { id: 'mc1', x: 0, z: 4.4, hx: 1.8, hz: 2.4, y: 0, zone: 'grass' },
      { id: 'mc2', x: 0, z: 0.3, hx: 1.6, hz: 1.7, y: 0.3, slopeZ: -0.176, zone: 'grass' },
      { id: 'mc3', x: 0, z: -4.2, hx: 2.1, hz: 2.8, y: 0.6, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.4, 1.8, 2.4, 0, 'stone', { north: true }),
      { x1: -1.6, z1: 2.0, x2: -1.6, z2: -1.4, y: 0.3, material: 'stone' },
      { x1: 1.6, z1: 2.0, x2: 1.6, z2: -1.4, y: 0.3, material: 'stone' },
      ...boxWalls(0, -4.2, 2.1, 2.8, 0.6, 'stone', { south: true }),
    ],
    obstacles: [
      { kind: 'windmill', x: 0, y: 0.6, z: -2.0, bladeLength: 1.35, speed: 1.5 },
    ],
  },
  {
    id: 11,
    name: 'Şövalye Sarkaç Geçidi',
    theme: 'medieval',
    par: 4,
    tee: [0, 0, 6.8],
    cup: [0, 0, -6.8],
    voidY: -1.5,
    mechanicTag: 'Dönen Çekiçler & Dar Kale Köprüsü',
    surfaces: [
      { id: 'sk1', x: 0, z: 5.2, hx: 1.8, hz: 2.2, y: 0, zone: 'grass' },
      { id: 'sk_nar', x: 0, z: 0, hx: 0.82, hz: 3.1, y: 0, zone: 'grass' },
      { id: 'sk2', x: 0, z: -5.2, hx: 2.0, hz: 2.2, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 5.2, 1.8, 2.2, 0, 'stone', { north: true }),
      ...boxWalls(0, -5.2, 2.0, 2.2, 0, 'stone', { south: true }),
    ],
    obstacles: [
      { kind: 'hammer', x: 0, y: 0, z: 1.4, armRadius: 1.0, speed: 1.9, phase: 0 },
      { kind: 'hammer', x: 0, y: 0, z: -1.4, armRadius: 1.0, speed: -1.9, phase: 1.6 },
    ],
  },
  {
    id: 12,
    name: 'Kale Hendek Kapısı',
    theme: 'medieval',
    par: 4,
    tee: [0, 0, 6.4],
    cup: [0, 0, -6.2],
    voidY: -1.4,
    mechanicTag: 'Hareketli Kale Kapısı & Asma Köprü',
    surfaces: [
      { id: 'kh1', x: 0, z: 4.8, hx: 1.9, hz: 2.2, y: 0, zone: 'grass' },
      { id: 'kh_moat', x: 0, z: 0.2, hx: 3.5, hz: 2.2, y: -0.4, zone: 'water' },
      {
        id: 'kh_br',
        x: 0,
        z: 0.2,
        hx: 0.9,
        hz: 2.45,
        y: 0.01,
        zone: 'grass',
        movingBridge: { axis: 'x', amplitude: 1.15, speed: 1.0, phase: 1.1 },
      },
      { id: 'kh2', x: 0, z: -4.6, hx: 2.1, hz: 2.4, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.8, 1.9, 2.2, 0, 'stone', { north: true }),
      ...boxWalls(0, -4.6, 2.1, 2.4, 0, 'stone', { south: true }),
    ],
    obstacles: [
      { kind: 'gate', x: 0, y: 0, z: -3.2, width: 1.4, slideAmplitude: 1.25, speed: 1.75, phase: 0.4 },
    ],
  },

  // =========================================================================
  // WORLD 5: SPACE STATION (Holes 13–15)
  // =========================================================================
  {
    id: 13,
    name: 'Yörünge Spiral Rampası',
    theme: 'space',
    par: 4,
    tee: [-2.6, 0, 5.0],
    cup: [0, 1.35, -3.2],
    voidY: -1.8,
    mechanicTag: 'Spiral Yükselen Rampa & Uzay Boşluğu',
    surfaces: [
      { id: 'sp1', x: -2.6, z: 3.4, hx: 1.5, hz: 2.2, y: 0, zone: 'grass' },
      // Segment 1 of spiral climb (+Z -> -Z rising to 0.45)
      { id: 'sp_r1', x: -2.6, z: -0.4, hx: 1.25, hz: 1.8, y: 0.225, slopeZ: -0.125, zone: 'grass' },
      // Turn pad 1 at y = 0.45
      { id: 'sp_t1', x: -1.1, z: -2.6, hx: 2.7, hz: 1.2, y: 0.45, zone: 'grass' },
      // Segment 2 rising across +X -> y = 0.90
      { id: 'sp_r2', x: 2.3, z: -1.0, hx: 1.2, hz: 2.0, y: 0.675, slopeZ: 0.1125, zone: 'grass' },
      // Upper turn pad climbing back to elevated cup at y = 1.35
      { id: 'sp_r3', x: 1.1, z: 1.4, hx: 2.4, hz: 1.2, y: 1.12, slopeX: -0.1, zone: 'low_gravity' },
      { id: 'sp_top', x: 0, z: -1.8, hx: 1.6, hz: 2.2, y: 1.35, zone: 'low_gravity' },
    ],
    walls: [
      ...boxWalls(-2.6, 3.4, 1.5, 2.2, 0, 'metal', { north: true }),
      { x1: -3.85, z1: 1.4, x2: -3.85, z2: -3.8, y: 0.45, material: 'metal' },
      { x1: -3.85, z1: -3.8, x2: 3.5, z2: -3.8, y: 0.45, material: 'metal' },
      { x1: 3.5, z1: -3.8, x2: 3.5, z2: 2.6, y: 0.85, material: 'metal' },
      { x1: 3.5, z1: 2.6, x2: -1.6, z2: 2.6, y: 1.25, material: 'metal' },
      ...boxWalls(0, -1.8, 1.6, 2.2, 1.35, 'neon', { south: true }),
    ],
    obstacles: [
      { kind: 'bumper', x: -2.6, y: 0.45, z: -2.8, radius: 0.35, power: 1.3 },
    ],
  },
  {
    id: 14,
    name: 'Sıfır Yerçekimi İstasyonu',
    theme: 'space',
    par: 4,
    tee: [0, 0, 6.2],
    cup: [0, 0.8, -6.2],
    voidY: -1.8,
    mechanicTag: 'Düşük Yerçekimi, Döner Disk & Işınlanma',
    surfaces: [
      { id: 'zg1', x: 0, z: 4.8, hx: 1.7, hz: 2.0, y: 0, zone: 'low_gravity' },
      {
        id: 'zg_turn',
        x: 0,
        z: 0.5,
        hx: 2.35,
        hz: 2.35,
        y: 0,
        zone: 'low_gravity',
        isCircle: true,
        turntableSpeed: -1.1,
      },
      { id: 'zg2', x: 0, z: -4.8, hx: 2.0, hz: 2.2, y: 0.8, zone: 'low_gravity' },
    ],
    walls: [
      ...boxWalls(0, 4.8, 1.7, 2.0, 0, 'metal', { north: true }),
      ...boxWalls(0, -4.8, 2.0, 2.2, 0.8, 'neon'),
    ],
    obstacles: [
      {
        kind: 'portal',
        entryX: 0,
        entryY: 0,
        entryZ: -1.1,
        exitX: 0,
        exitY: 0.8,
        exitZ: -3.2,
        exitAngle: 0,
        radius: 0.48,
        color: '#a855f7',
      },
      { kind: 'bumper', x: -1.0, y: 0, z: 0.5, radius: 0.34, power: 1.35 },
      { kind: 'bumper', x: 1.0, y: 0, z: 0.5, radius: 0.34, power: 1.35 },
    ],
  },
  {
    id: 15,
    name: 'Hiper Hız Pisti',
    theme: 'space',
    par: 3,
    tee: [0, 0, 6.6],
    cup: [0, 0, -6.4],
    voidY: -1.8,
    mechanicTag: 'Hızlandırıcı & Kriyo Buz Platformu',
    surfaces: [
      { id: 'hh1', x: 0, z: 5.0, hx: 1.8, hz: 2.1, y: 0, zone: 'grass' },
      { id: 'hh_b', x: 0, z: 2.4, hx: 0.9, hz: 1.0, y: 0.01, zone: 'boost', boostDir: [0, -1], boostStrength: 15.0 },
      { id: 'hh_ice', x: 0, z: -0.6, hx: 1.7, hz: 2.6, y: 0, zone: 'ice' },
      { id: 'hh2', x: 0, z: -5.0, hx: 2.1, hz: 2.2, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 5.0, 1.8, 2.1, 0, 'metal', { north: true }),
      { x1: -1.7, z1: 2.9, x2: -1.7, z2: -3.0, y: 0, material: 'neon' },
      { x1: 1.7, z1: 2.9, x2: 1.7, z2: -3.0, y: 0, material: 'neon' },
      ...boxWalls(0, -5.0, 2.1, 2.2, 0, 'metal', { south: true }),
    ],
    obstacles: [
      { kind: 'gate', x: 0, y: 0, z: -2.8, width: 1.25, slideAmplitude: 1.1, speed: 2.1, phase: 0 },
    ],
  },

  // =========================================================================
  // WORLD 6: FOREST ADVENTURE (Holes 16–18)
  // =========================================================================
  {
    id: 16,
    name: 'Gizli Kök Tüneli',
    theme: 'forest',
    par: 3,
    tee: [0, 0, 6.2],
    cup: [0, 0, -6.0],
    voidY: -1.5,
    mechanicTag: 'Gizli Orman Tüneli & Gölet',
    surfaces: [
      { id: 'fa1', x: 0, z: 4.4, hx: 2.1, hz: 2.4, y: 0, zone: 'grass' },
      { id: 'fa_pond', x: -1.2, z: 0, hx: 1.1, hz: 2.0, y: -0.25, zone: 'water' },
      // Secret narrow tree-root tunnel on the right
      { id: 'fa_tun', x: 1.1, z: 0, hx: 0.95, hz: 2.2, y: 0, zone: 'grass', hasTunnelRoof: true },
      { id: 'fa2', x: 0, z: -4.4, hx: 2.1, hz: 2.4, y: 0, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 4.4, 2.1, 2.4, 0, 'wood', { north: true }),
      { x1: 0.15, z1: 2.0, x2: 0.15, z2: -2.0, y: 0, material: 'stone' },
      { x1: 2.05, z1: 2.0, x2: 2.05, z2: -2.0, y: 0, material: 'wood' },
      ...boxWalls(0, -4.4, 2.1, 2.4, 0, 'wood', { south: true }),
    ],
    obstacles: [
      { kind: 'bumper', x: -0.4, y: 0, z: -4.0, radius: 0.36, power: 1.3 },
    ],
  },
  {
    id: 17,
    name: 'Yosunlu Kaya Vadisi',
    theme: 'forest',
    par: 4,
    tee: [-2.8, 0, 5.4],
    cup: [2.8, 0.4, -5.2],
    voidY: -1.5,
    mechanicTag: 'Doğal Eğim, Kum & Kaya Engelleri',
    surfaces: [
      { id: 'yk1', x: -2.8, z: 3.4, hx: 1.7, hz: 2.6, y: 0, zone: 'grass' },
      { id: 'yk_sand', x: 0, z: 1.2, hx: 1.2, hz: 0.9, y: 0.01, zone: 'sand' },
      { id: 'yk_mid', x: 0, z: 0, hx: 4.5, hz: 1.7, y: 0.2, slopeX: 0.055, zone: 'grass' },
      { id: 'yk2', x: 2.8, z: -3.3, hx: 1.8, hz: 2.6, y: 0.4, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(-2.8, 3.4, 1.7, 2.6, 0, 'stone', { north: true }),
      { x1: -4.5, z1: 1.7, x2: -4.5, z2: -1.7, y: 0.1, material: 'stone' },
      { x1: -4.5, z1: -1.7, x2: 1.0, z2: -1.7, y: 0.2, material: 'stone' },
      { x1: -1.1, z1: 1.7, x2: 4.5, z2: 1.7, y: 0.2, material: 'stone' },
      { x1: 4.5, z1: 1.7, x2: 4.5, z2: -1.7, y: 0.35, material: 'stone' },
      ...boxWalls(2.8, -3.3, 1.8, 2.6, 0.4, 'stone', { south: true }),
    ],
    obstacles: [
      { kind: 'bumper', x: -1.2, y: 0.2, z: -0.3, radius: 0.38, power: 1.35 },
      { kind: 'bumper', x: 1.3, y: 0.25, z: 0.4, radius: 0.38, power: 1.35 },
      { kind: 'hammer', x: 2.8, y: 0.4, z: -2.4, armRadius: 1.15, speed: 1.75 },
    ],
  },
  {
    id: 18,
    name: 'Büyük Final Şampiyonluk Parkuru',
    theme: 'forest',
    par: 5,
    tee: [0, 0, 7.6],
    cup: [0, 0.65, -7.4],
    voidY: -1.6,
    mechanicTag: 'Final: Hızlandırıcı, Tünel, Değirmen & Yaylar',
    surfaces: [
      { id: 'bf1', x: 0, z: 6.0, hx: 1.9, hz: 2.2, y: 0, zone: 'grass' },
      { id: 'bf_boost', x: 0, z: 3.6, hx: 0.85, hz: 0.9, y: 0.01, zone: 'boost', boostDir: [0, -1], boostStrength: 14.0 },
      { id: 'bf_tun', x: 0, z: 1.2, hx: 1.15, hz: 1.7, y: 0, zone: 'grass', hasTunnelRoof: true },
      { id: 'bf_ramp', x: 0, z: -1.9, hx: 1.8, hz: 1.65, y: 0.325, slopeZ: -0.197, zone: 'grass' },
      { id: 'bf2', x: 0, z: -5.8, hx: 2.3, hz: 2.6, y: 0.65, zone: 'grass' },
    ],
    walls: [
      ...boxWalls(0, 6.0, 1.9, 2.2, 0, 'wood', { north: true }),
      { x1: -1.15, z1: 3.8, x2: -1.15, z2: -0.3, y: 0, material: 'stone' },
      { x1: 1.15, z1: 3.8, x2: 1.15, z2: -0.3, y: 0, material: 'stone' },
      { x1: -1.8, z1: -0.3, x2: -1.8, z2: -3.5, y: 0.325, material: 'wood' },
      { x1: 1.8, z1: -0.3, x2: 1.8, z2: -3.5, y: 0.325, material: 'wood' },
      ...boxWalls(0, -5.8, 2.3, 2.6, 0.65, 'wood', { south: true }),
    ],
    obstacles: [
      { kind: 'windmill', x: 0, y: 0.65, z: -4.2, bladeLength: 1.3, speed: 1.85 },
      { kind: 'bumper', x: -1.1, y: 0.65, z: -6.2, radius: 0.34, power: 1.4 },
      { kind: 'bumper', x: 1.1, y: 0.65, z: -6.2, radius: 0.34, power: 1.4 },
    ],
  },
];

/** Hole #19: Sudden-Death Tiebreaker Playoff Hole */
export const TIEBREAKER_HOLE: MinigolfHoleSpec = {
  id: 19,
  name: 'Eşitlik Bozucu Altın Delik',
  theme: 'cyber',
  par: 3,
  tee: [0, 0, 5.8],
  cup: [0, 0.5, -5.6],
  voidY: -1.5,
  mechanicTag: 'Uzatma Finali · Altın Çark & Değirmen',
  surfaces: [
    { id: 'tb1', x: 0, z: 4.2, hx: 1.8, hz: 2.2, y: 0, zone: 'grass' },
    { id: 'tb_r', x: 0, z: 0.4, hx: 1.7, hz: 1.65, y: 0.25, slopeZ: -0.15, zone: 'grass' },
    { id: 'tb2', x: 0, z: -4.0, hx: 2.2, hz: 2.6, y: 0.5, zone: 'grass' },
  ],
  walls: [
    ...boxWalls(0, 4.2, 1.8, 2.2, 0, 'neon', { north: true }),
    { x1: -1.7, z1: 2.0, x2: -1.7, z2: -1.3, y: 0.25, material: 'neon' },
    { x1: 1.7, z1: 2.0, x2: 1.7, z2: -1.3, y: 0.25, material: 'neon' },
    ...boxWalls(0, -4.0, 2.2, 2.6, 0.5, 'neon', { south: true }),
  ],
  obstacles: [
    { kind: 'windmill', x: 0, y: 0.5, z: -2.2, bladeLength: 1.3, speed: 2.0 },
    { kind: 'bumper', x: -0.95, y: 0.5, z: -4.3, radius: 0.34, power: 1.45 },
    { kind: 'bumper', x: 0.95, y: 0.5, z: -4.3, radius: 0.34, power: 1.45 },
  ],
};

export function getHoleById(id: number): MinigolfHoleSpec {
  if (id === 19) return TIEBREAKER_HOLE;
  return MINIGOLF_HOLES.find((h) => h.id === id) || MINIGOLF_HOLES[0];
}

/** Build the ordered hole ID list for a 9-hole or 18-hole match */
export function buildCourseHoleIds(
  course: MinigolfCourseSelection,
  holeCount: MinigolfHoleCount
): number[] {
  if (course === 'grand_tour') {
    if (holeCount === 18) return MINIGOLF_HOLES.map((h) => h.id);
    // 9-hole Grand Tour picks diverse showcase holes across all 6 worlds!
    return [1, 2, 4, 6, 7, 8, 10, 14, 18];
  }
  // Theme-focused tour: start with all 3 holes of chosen theme, then fill remaining holes in order
  const themeHoles = MINIGOLF_HOLES.filter((h) => h.theme === course).map((h) => h.id);
  const otherHoles = MINIGOLF_HOLES.filter((h) => h.theme !== course).map((h) => h.id);
  return [...themeHoles, ...otherHoles].slice(0, holeCount);
}
