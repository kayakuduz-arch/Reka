import type {
  BilliardsBallState,
  BilliardsPhysicsEvent,
  BilliardsShotInput,
  BilliardsShotSimulationSummary,
} from './types';

/**
 * Deterministik, sabit zaman adımlı (120 Hz) 3D Bilardo Fizik Motoru.
 *
 * MİMARİ NOT:
 * Bu modül DOM / Three.js bağımlılığı içermez; hem istemci (Android WebView / Tarayıcı)
 * hem de Node.js testleri / ileride kurulabilecek otoriter bir WebSocket oyun sunucusu
 * üzerinde birebir aynı matematikle çalışacak şekilde saf TypeScript olarak tasarlandı.
 */

export const TABLE_LENGTH = 2.24; // X ekseni: [-1.12, +1.12]
export const TABLE_WIDTH = 1.12; // Z ekseni: [-0.56, +0.56]
export const HALF_L = TABLE_LENGTH / 2;
export const HALF_W = TABLE_WIDTH / 2;
export const BALL_RADIUS = 0.028575;
export const BALL_DIAMETER = BALL_RADIUS * 2;
export const HEAD_STRING_X = -HALF_L * 0.5; // -0.56 (break çizgisi)
export const FOOT_SPOT_X = HALF_L * 0.5; // +0.56 (üçgen tepe noktası)

export const FIXED_DT = 1 / 120; // 120 Hz sabit fizik zaman adımı
export const MAX_SIMULATION_STEPS = 120 * 18; // En fazla 18 saniye (güvenli üst sınır)

export const MIN_SHOT_POWER = 0.06;
export const MAX_SHOT_POWER = 1.0;
export const MIN_SHOT_SPEED = 0.45; // m/s
export const MAX_SHOT_SPEED = 5.5; // m/s

const GRAVITY = 9.81;
const MU_SLIDE = 0.21;
const MU_ROLL = 0.017;
const SPIN_Y_DECAY = 1.65;
const BALL_RESTITUTION = 0.945;
const RAIL_RESTITUTION = 0.785;
const LINEAR_STOP_EPS = 0.0085;
const ANGULAR_STOP_EPS = 0.35;

export interface BilliardsPocketDef {
  id: number;
  label: string;
  x: number;
  z: number;
  radius: number;
  isCorner: boolean;
}

export const POCKETS: readonly BilliardsPocketDef[] = [
  { id: 0, label: 'Sol Üst', x: -HALF_L - 0.011, z: -HALF_W - 0.011, radius: 0.069, isCorner: true },
  { id: 1, label: 'Sağ Üst', x: HALF_L + 0.011, z: -HALF_W - 0.011, radius: 0.069, isCorner: true },
  { id: 2, label: 'Sol Alt', x: -HALF_L - 0.011, z: HALF_W + 0.011, radius: 0.069, isCorner: true },
  { id: 3, label: 'Sağ Alt', x: HALF_L + 0.011, z: HALF_W + 0.011, radius: 0.069, isCorner: true },
  { id: 4, label: 'Üst Orta', x: 0, z: -HALF_W - 0.023, radius: 0.065, isCorner: false },
  { id: 5, label: 'Alt Orta', x: 0, z: HALF_W + 0.023, radius: 0.065, isCorner: false },
] as const;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function cloneBalls(balls: readonly BilliardsBallState[]): BilliardsBallState[] {
  return balls.map((b) => ({ ...b }));
}

export function createBall(id: number, x: number, z: number): BilliardsBallState {
  return {
    id,
    x,
    y: BALL_RADIUS,
    z,
    vx: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    pocketed: false,
    pocketId: null,
  };
}

/**
 * Standart WPA 8-top dizilimi:
 * - Beyaz top (0) break çizgisinin arkasında
 * - Siyah 8-top tam üçgen merkezinde (3. sıra, orta)
 * - Arka iki köşede bir düz (6), bir çizgili (15)
 */
export function createInitialRack(): BilliardsBallState[] {
  const balls: BilliardsBallState[] = [createBall(0, HEAD_STRING_X - 0.04, 0)];

  const rackRows: number[][] = [
    [1],
    [9, 2],
    [3, 8, 10],
    [11, 4, 12, 5],
    [6, 13, 7, 14, 15],
  ];

  const spacing = BALL_DIAMETER + 0.0007;
  const rowDx = spacing * Math.sqrt(3) * 0.5;

  rackRows.forEach((row, rowIdx) => {
    const x = FOOT_SPOT_X + rowIdx * rowDx;
    const zStart = -((row.length - 1) * spacing) / 2;
    row.forEach((ballId, colIdx) => {
      const z = zStart + colIdx * spacing;
      balls.push(createBall(ballId, x, z));
    });
  });

  balls.sort((a, b) => a.id - b.id);
  return balls;
}

export function mapPowerToSpeed(power: number): number {
  const p = clamp(power, MIN_SHOT_POWER, MAX_SHOT_POWER);
  // Hafif karesel eğri: yumuşak ince vuruşlarda yüksek hassasiyet, tam güçte sert break
  const curved = 0.28 * p + 0.72 * p * p;
  return MIN_SHOT_SPEED + curved * (MAX_SHOT_SPEED - MIN_SHOT_SPEED);
}

export const CUE_PLACE_RAIL_MARGIN = BALL_RADIUS + 0.012;
export const CUE_PLACE_POCKET_CLEARANCE = 0.022;

export function getCuePlacementBounds(behindHeadStringOnly = false): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  return {
    minX: -HALF_L + CUE_PLACE_RAIL_MARGIN,
    maxX: behindHeadStringOnly
      ? HEAD_STRING_X - BALL_RADIUS - 0.004
      : HALF_L - CUE_PLACE_RAIL_MARGIN,
    minZ: -HALF_W + CUE_PLACE_RAIL_MARGIN,
    maxZ: HALF_W - CUE_PLACE_RAIL_MARGIN,
  };
}

export function isCueBallPlacementValid(
  x: number,
  z: number,
  balls: readonly BilliardsBallState[],
  behindHeadStringOnly = false
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const { minX, maxX, minZ, maxZ } = getCuePlacementBounds(behindHeadStringOnly);

  if (x < minX || x > maxX || z < minZ || z > maxZ) return false;

  // Cep ağızlarına çok yakın yerleşimi engelle (aksi halde atış anında top doğrudan deliğe düşer)
  for (const pk of POCKETS) {
    const dx = x - pk.x;
    const dz = z - pk.z;
    const minPocketDist = pk.radius + CUE_PLACE_POCKET_CLEARANCE;
    if (dx * dx + dz * dz < minPocketDist * minPocketDist) {
      return false;
    }
  }

  const minBallDistSq = (BALL_DIAMETER + 0.004) * (BALL_DIAMETER + 0.004);
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const dx = b.x - x;
    const dz = b.z - z;
    if (dx * dx + dz * dz < minBallDistSq) {
      return false;
    }
  }
  return true;
}

/**
 * Elde top (Ball-in-Hand) sürüklenirken diğer topların veya ceplerin üzerine
 * gelindiğinde beyaz topu engel içine sokmak yerine en yakın geçerli noktaya yumuşakça kaydırır.
 */
export function resolveCueBallDragPosition(
  desiredX: number,
  desiredZ: number,
  balls: readonly BilliardsBallState[],
  behindHeadStringOnly = false
): { x: number; z: number; valid: boolean } {
  const { minX, maxX, minZ, maxZ } = getCuePlacementBounds(behindHeadStringOnly);
  const cx = clamp(desiredX, minX, maxX);
  const cz = clamp(desiredZ, minZ, maxZ);

  if (isCueBallPlacementValid(cx, cz, balls, behindHeadStringOnly)) {
    return { x: cx, z: cz, valid: true };
  }

  // En yakın geçerli noktayı artan yarıçapla ara (diğer topların etrafından akıcı kayma)
  let bestX = cx;
  let bestZ = cz;
  let bestDistSq = Infinity;

  for (let r = 0.008; r <= 0.16; r += 0.01) {
    for (let i = 0; i < 24; i += 1) {
      const ang = (i * Math.PI * 2) / 24;
      const tx = clamp(cx + Math.cos(ang) * r, minX, maxX);
      const tz = clamp(cz + Math.sin(ang) * r, minZ, maxZ);
      if (!isCueBallPlacementValid(tx, tz, balls, behindHeadStringOnly)) continue;
      const dSq = (tx - cx) * (tx - cx) + (tz - cz) * (tz - cz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestX = tx;
        bestZ = tz;
      }
    }
    if (bestDistSq < Infinity) {
      return { x: bestX, z: bestZ, valid: true };
    }
  }

  return { x: cx, z: cz, valid: false };
}

export function findSafeCueBallSpot(
  balls: readonly BilliardsBallState[],
  behindHeadStringOnly = false,
  preferredX = HEAD_STRING_X - 0.04,
  preferredZ = 0
): { x: number; z: number } {
  const { minX, maxX, minZ, maxZ } = getCuePlacementBounds(behindHeadStringOnly);
  const clampedX = clamp(preferredX, minX + 0.01, maxX - 0.01);
  const clampedZ = clamp(preferredZ, minZ + 0.01, maxZ - 0.01);

  if (isCueBallPlacementValid(clampedX, clampedZ, balls, behindHeadStringOnly)) {
    return { x: clampedX, z: clampedZ };
  }

  for (let r = 0.04; r <= 0.95; r += 0.035) {
    for (let deg = 0; deg < 360; deg += 20) {
      const rad = (deg * Math.PI) / 180;
      const cx = clamp(clampedX + Math.cos(rad) * r, minX, maxX);
      const cz = clamp(clampedZ + Math.sin(rad) * r, minZ, maxZ);
      if (isCueBallPlacementValid(cx, cz, balls, behindHeadStringOnly)) {
        return { x: cx, z: cz };
      }
    }
  }
  return { x: clamp(-HALF_L + 0.25, minX, maxX), z: 0 };
}

export function respotBallOnFootSpot(ball: BilliardsBallState, balls: readonly BilliardsBallState[]): void {
  ball.pocketed = false;
  ball.pocketId = null;
  ball.y = BALL_RADIUS;
  ball.vx = 0;
  ball.vz = 0;
  ball.wx = 0;
  ball.wy = 0;
  ball.wz = 0;

  let tx = FOOT_SPOT_X;
  const tz = 0;
  for (let i = 0; i < 24; i += 1) {
    const blocked = balls.some(
      (other) =>
        other.id !== ball.id &&
        !other.pocketed &&
        Math.hypot(other.x - tx, other.z - tz) < BALL_DIAMETER + 0.003
    );
    if (!blocked) break;
    tx += BALL_DIAMETER + 0.004;
    if (tx > HALF_L - BALL_RADIUS - 0.02) {
      tx = FOOT_SPOT_X - (i + 1) * (BALL_DIAMETER + 0.004);
    }
  }
  ball.x = clamp(tx, -HALF_L + BALL_RADIUS + 0.02, HALF_L - BALL_RADIUS - 0.02);
  ball.z = tz;
}

/**
 * Beyaz topa vuruş ve falso uygular.
 * - spinY > 0: üst falso (follow)
 * - spinY < 0: alt falso (draw / geri çekme)
 * - spinX > 0: sağ falso (right english)
 * - spinX < 0: sol falso (left english)
 */
export function applyCueStrike(
  balls: BilliardsBallState[],
  input: Pick<BilliardsShotInput, 'angle' | 'power' | 'spinX' | 'spinY'>
): void {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return;

  const power = clamp(input.power, MIN_SHOT_POWER, MAX_SHOT_POWER);
  const spinX = clamp(input.spinX, -1, 1);
  const spinY = clamp(input.spinY, -1, 1);
  const speed = mapPowerToSpeed(power);

  const dx = Math.cos(input.angle);
  const dz = Math.sin(input.angle);

  cue.vx = dx * speed;
  cue.vz = dz * speed;

  // Doğal yuvarlanma: wz = vx / R, wx = -vz / R
  // spinY = 0 -> merkez vuruş (hafif stun), +1 -> güçlü üst falso, -1 -> güçlü alt falso (geri çekme)
  const rollMultiplier = 0.25 + spinY * 2.35;
  cue.wz = (cue.vx / BALL_RADIUS) * rollMultiplier;
  cue.wx = (-cue.vz / BALL_RADIUS) * rollMultiplier;

  // Sağ / sol falso: dikey eksen dönüşü (wy), bant sekmesinde ve top temasında yönü belirgin değiştirir
  cue.wy = -spinX * 26.0 * (0.4 + 0.6 * power);
}

function integrateQuaternion(b: BilliardsBallState, dt: number): void {
  const wMag = Math.hypot(b.wx, b.wy, b.wz);
  if (wMag < 1e-4) return;
  const halfAngle = 0.5 * wMag * dt;
  const s = Math.sin(halfAngle) / wMag;
  const dqX = b.wx * s;
  const dqY = b.wy * s;
  const dqZ = b.wz * s;
  const dqW = Math.cos(halfAngle);

  const nx = dqW * b.qx + dqX * b.qw + dqY * b.qz - dqZ * b.qy;
  const ny = dqW * b.qy - dqX * b.qz + dqY * b.qw + dqZ * b.qx;
  const nz = dqW * b.qz + dqX * b.qy - dqY * b.qx + dqZ * b.qw;
  const nw = dqW * b.qw - dqX * b.qx - dqY * b.qy - dqZ * b.qz;

  const invLen = 1 / Math.hypot(nx, ny, nz, nw);
  b.qx = nx * invLen;
  b.qy = ny * invLen;
  b.qz = nz * invLen;
  b.qw = nw * invLen;
}

function isNearPocketMouth(x: number, z: number): BilliardsPocketDef | null {
  for (const p of POCKETS) {
    const dx = x - p.x;
    const dz = z - p.z;
    const mouthR = p.radius + 0.015;
    if (dx * dx + dz * dz < mouthR * mouthR) {
      return p;
    }
  }
  return null;
}

export interface StepTracker {
  timeSec: number;
  firstContactBallId: number | null;
  railHitAfterContact: boolean;
  pocketedOrder: Array<{ ballId: number; pocketId: number }>;
  cushionHitBallIds: Set<number>;
}

export function createStepTracker(): StepTracker {
  return {
    timeSec: 0,
    firstContactBallId: null,
    railHitAfterContact: false,
    pocketedOrder: [],
    cushionHitBallIds: new Set<number>(),
  };
}

export function areAllBallsStopped(balls: readonly BilliardsBallState[]): boolean {
  for (const b of balls) {
    if (b.pocketed) continue;
    const speed = Math.hypot(b.vx, b.vz);
    const spin = Math.hypot(b.wx, b.wy, b.wz);
    if (speed > LINEAR_STOP_EPS || spin > ANGULAR_STOP_EPS) {
      return false;
    }
  }
  return true;
}

/**
 * Tek bir sabit zaman adımını (FIXED_DT = 1/120 s) güvenli alt-adımlama ile ilerletir.
 */
export function stepBilliardsPhysics(
  balls: BilliardsBallState[],
  dt: number = FIXED_DT,
  tracker?: StepTracker,
  eventsOut?: BilliardsPhysicsEvent[]
): boolean {
  let maxSpeed = 0;
  for (const b of balls) {
    if (b.pocketed) continue;
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > maxSpeed) maxSpeed = sp;
  }

  // Yüksek hızlı break atışlarında tünellemeyi tamamen engellemek için dinamik alt-adım (1..4)
  const subSteps = maxSpeed > 3.6 ? 4 : maxSpeed > 1.8 ? 2 : 1;
  const subDt = dt / subSteps;

  for (let sub = 0; sub < subSteps; sub += 1) {
    if (tracker) tracker.timeSec += subDt;

    // 1) Konum ilerletme + sürtünme & falso fiziği
    for (const b of balls) {
      if (b.pocketed) {
        if (b.y > -0.14) {
          b.y = Math.max(-0.14, b.y - 0.55 * subDt);
        }
        continue;
      }

      b.x += b.vx * subDt;
      b.z += b.vz * subDt;

      // Çuha temas noktasındaki kayma hızı: u = v + ω × (0, -R, 0)
      const ux = b.vx - b.wz * BALL_RADIUS;
      const uz = b.vz + b.wx * BALL_RADIUS;
      const uMag = Math.hypot(ux, uz);

      if (uMag > 0.018) {
        // Kayma rejimi (üst/alt falso etkisi burada hız vektörüne dönüşür!)
        const aSlide = MU_SLIDE * GRAVITY;
        const maxSlipChange = (uMag * 2) / 7;
        const dv = Math.min(aSlide * subDt, maxSlipChange);
        const nx = ux / uMag;
        const nz = uz / uMag;

        b.vx -= nx * dv;
        b.vz -= nz * dv;

        const dw = (2.5 / BALL_RADIUS) * dv;
        b.wz += nx * dw;
        b.wx -= nz * dw;

        // Hafif falso kavislenmesi (yan falso + kayma birlikteyken gerçekçi swerve)
        if (Math.abs(b.wy) > 0.5) {
          const speed = Math.hypot(b.vx, b.vz);
          if (speed > 0.1) {
            const curveAccel = b.wy * 0.0085;
            const perpX = -b.vz / speed;
            const perpZ = b.vx / speed;
            b.vx += perpX * curveAccel * subDt;
            b.vz += perpZ * curveAccel * subDt;
          }
        }
      } else {
        // Saf yuvarlanma rejimi
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 0) {
          const decel = MU_ROLL * GRAVITY * subDt;
          const nextSpeed = Math.max(0, speed - decel);
          const scale = nextSpeed / speed;
          b.vx *= scale;
          b.vz *= scale;
          b.wz = b.vx / BALL_RADIUS;
          b.wx = -b.vz / BALL_RADIUS;
        } else {
          b.wx = 0;
          b.wz = 0;
        }
      }

      // Yan falso sönümlemesi
      if (Math.abs(b.wy) > 0.01) {
        b.wy *= Math.exp(-SPIN_Y_DECAY * subDt);
      } else {
        b.wy = 0;
      }

      // Çok küçük artık hareketleri temiz sıfırla
      const linSp = Math.hypot(b.vx, b.vz);
      const angSp = Math.hypot(b.wx, b.wy, b.wz);
      if (linSp < LINEAR_STOP_EPS && angSp < ANGULAR_STOP_EPS) {
        b.vx = 0;
        b.vz = 0;
        b.wx = 0;
        b.wy = 0;
        b.wz = 0;
      }

      integrateQuaternion(b, subDt);
    }

    // 2) Cep düşmesi kontrolü
    for (const b of balls) {
      if (b.pocketed) continue;
      for (const p of POCKETS) {
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < p.radius) {
          b.pocketed = true;
          b.pocketId = p.id;
          b.x = p.x;
          b.z = p.z;
          b.vx = 0;
          b.vz = 0;
          b.wx = 0;
          b.wy = 0;
          b.wz = 0;
          if (tracker) {
            tracker.pocketedOrder.push({ ballId: b.id, pocketId: p.id });
          }
          eventsOut?.push({
            type: 'pocket',
            timeSec: tracker?.timeSec ?? 0,
            intensity: 0.85,
            ballId: b.id,
            pocketId: p.id,
          });
          break;
        } else if (dist < p.radius + 0.016) {
          // Cep kenar eğimi: cep dudağına yaklaşan top hafifçe cebe doğru çekilir
          const pull = 1.45 * subDt;
          b.vx -= (dx / dist) * pull;
          b.vz -= (dz / dist) * pull;
        }
      }
    }

    // 3) Bant (Cushion) çarpışmaları + yan falso (english) sekme fiziği
    const minX = -HALF_L + BALL_RADIUS;
    const maxX = HALF_L - BALL_RADIUS;
    const minZ = -HALF_W + BALL_RADIUS;
    const maxZ = HALF_W - BALL_RADIUS;

    for (const b of balls) {
      if (b.pocketed) continue;
      const nearPocket = isNearPocketMouth(b.x, b.z);
      if (nearPocket) continue;

      let hitRail = false;
      let impactSpeed = 0;

      // Sol bant (normal +X, teğet +Z)
      if (b.x < minX) {
        b.x = minX;
        if (b.vx < 0) {
          impactSpeed = Math.abs(b.vx);
          b.vx = -b.vx * RAIL_RESTITUTION;
          // Yan falso etkisi: bant teğeti boyunca belirgin sapma
          const englishKick = b.wy * BALL_RADIUS * 0.52;
          b.vz += englishKick;
          b.wy *= 0.42;
          b.wz = b.vx / BALL_RADIUS;
          hitRail = true;
        }
      } else if (b.x > maxX) {
        // Sağ bant (normal -X, teğet -Z)
        b.x = maxX;
        if (b.vx > 0) {
          impactSpeed = Math.abs(b.vx);
          b.vx = -b.vx * RAIL_RESTITUTION;
          const englishKick = -b.wy * BALL_RADIUS * 0.52;
          b.vz += englishKick;
          b.wy *= 0.42;
          b.wz = b.vx / BALL_RADIUS;
          hitRail = true;
        }
      }

      // Üst bant (normal +Z, teğet -X)
      if (b.z < minZ) {
        b.z = minZ;
        if (b.vz < 0) {
          impactSpeed = Math.max(impactSpeed, Math.abs(b.vz));
          b.vz = -b.vz * RAIL_RESTITUTION;
          const englishKick = -b.wy * BALL_RADIUS * 0.52;
          b.vx += englishKick;
          b.wy *= 0.42;
          b.wx = -b.vz / BALL_RADIUS;
          hitRail = true;
        }
      } else if (b.z > maxZ) {
        // Alt bant (normal -Z, teğet +X)
        b.z = maxZ;
        if (b.vz > 0) {
          impactSpeed = Math.max(impactSpeed, Math.abs(b.vz));
          b.vz = -b.vz * RAIL_RESTITUTION;
          const englishKick = b.wy * BALL_RADIUS * 0.52;
          b.vx += englishKick;
          b.wy *= 0.42;
          b.wx = -b.vz / BALL_RADIUS;
          hitRail = true;
        }
      }

      if (hitRail) {
        if (tracker) {
          tracker.cushionHitBallIds.add(b.id);
          if (tracker.firstContactBallId !== null) {
            tracker.railHitAfterContact = true;
          }
        }
        eventsOut?.push({
          type: 'rail_hit',
          timeSec: tracker?.timeSec ?? 0,
          intensity: clamp(impactSpeed / 3.8, 0.08, 1),
          ballId: b.id,
        });
      }
    }

    // 4) Top-Top elastik çarpışmaları (2 iterasyon: sıkı üçgen break'te iç içe geçmeyi sıfırlar)
    for (let iter = 0; iter < 2; iter += 1) {
      for (let i = 0; i < balls.length; i += 1) {
        const a = balls[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < balls.length; j += 1) {
          const b = balls[j];
          if (b.pocketed) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const distSq = dx * dx + dz * dz;
          const minDist = BALL_DIAMETER;

          if (distSq >= minDist * minDist || distSq < 1e-12) continue;

          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;

          // Konum ayırma (topla topun içinden geçmesini önler)
          const overlap = minDist - dist;
          const sep = overlap * 0.505;
          a.x -= nx * sep;
          a.z -= nz * sep;
          b.x += nx * sep;
          b.z += nz * sep;

          // İlk temas kaydı (kurallar için kritik)
          if (tracker && tracker.firstContactBallId === null) {
            if (a.id === 0) tracker.firstContactBallId = b.id;
            else if (b.id === 0) tracker.firstContactBallId = a.id;
          }

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const vn = rvx * nx + rvz * nz;

          if (vn >= 0) continue;

          const impulse = (-(1 + BALL_RESTITUTION) * vn) * 0.5;
          a.vx -= impulse * nx;
          a.vz -= impulse * nz;
          b.vx += impulse * nx;
          b.vz += impulse * nz;

          // Falso kaynaklı teğetsel aktarım (spin-induced throw)
          const tx = -nz;
          const tz = nx;
          const relSpinY = a.wy - b.wy;
          if (Math.abs(relSpinY) > 0.2) {
            const throwDv = clamp(relSpinY * BALL_RADIUS * 0.085, -0.28, 0.28);
            b.vx -= tx * throwDv;
            b.vz -= tz * throwDv;
            a.vx += tx * throwDv * 0.25;
            a.vz += tz * throwDv * 0.25;
            b.wy -= relSpinY * 0.18;
            a.wy *= 0.84;
          }

          // Çarpışma sonrası üst/alt falsoyu koru (follow/draw hareketini doğal olarak tetikler)
          a.wx *= 0.92;
          a.wz *= 0.92;

          eventsOut?.push({
            type: 'ball_hit',
            timeSec: tracker?.timeSec ?? 0,
            intensity: clamp(Math.abs(vn) / 4.2, 0.08, 1),
            ballId: a.id,
            otherBallId: b.id,
          });
        }
      }
    }
  }

  return !areAllBallsStopped(balls);
}

/**
 * Bir vuruşu baştan sona deterministik şekilde simüle eder (test, doğrulama ve yeniden oynatma için).
 */
export function simulateFullShot(
  initialBalls: readonly BilliardsBallState[],
  input: Pick<BilliardsShotInput, 'angle' | 'power' | 'spinX' | 'spinY' | 'cueBallX' | 'cueBallZ'>
): BilliardsShotSimulationSummary {
  const balls = cloneBalls(initialBalls);
  if (typeof input.cueBallX === 'number' && typeof input.cueBallZ === 'number') {
    const cue = balls.find((b) => b.id === 0);
    if (cue) {
      cue.x = input.cueBallX;
      cue.z = input.cueBallZ;
      cue.y = BALL_RADIUS;
      cue.vx = 0;
      cue.vz = 0;
      cue.wx = 0;
      cue.wy = 0;
      cue.wz = 0;
      cue.pocketed = false;
      cue.pocketId = null;
    }
  }
  applyCueStrike(balls, input);

  const tracker = createStepTracker();
  let steps = 0;
  while (steps < MAX_SIMULATION_STEPS) {
    const moving = stepBilliardsPhysics(balls, FIXED_DT, tracker);
    steps += 1;
    if (!moving) break;
  }

  // Son güvenlik: tüm duran topların hızını kesin sıfırla
  for (const b of balls) {
    b.vx = 0;
    b.vz = 0;
    b.wx = 0;
    b.wy = 0;
    b.wz = 0;
  }

  return {
    finalBalls: balls,
    pocketedOrder: tracker.pocketedOrder,
    firstContactBallId: tracker.firstContactBallId,
    railHitAfterContact: tracker.railHitAfterContact,
    cushionHitBallIds: Array.from(tracker.cushionHitBallIds),
    durationSec: tracker.timeSec,
    steps,
  };
}

export interface AimPreviewResult {
  startX: number;
  startZ: number;
  hitX: number;
  hitZ: number;
  hitType: 'ball' | 'rail';
  targetBallId: number | null;
  objectEndX?: number;
  objectEndZ?: number;
  cueDeflectEndX?: number;
  cueDeflectEndZ?: number;
}

/**
 * Hedef çizgisi + hayalet top (ghost ball) + ilk çarpışma yön tahmini hesaplar.
 */
export function computeAimPreview(
  balls: readonly BilliardsBallState[],
  angle: number,
  spinY = 0
): AimPreviewResult | null {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) return null;

  const dx = Math.cos(angle);
  const dz = Math.sin(angle);

  // 1) En yakın bant mesafesi
  const minX = -HALF_L + BALL_RADIUS;
  const maxX = HALF_L - BALL_RADIUS;
  const minZ = -HALF_W + BALL_RADIUS;
  const maxZ = HALF_W - BALL_RADIUS;

  let bestT = 10;
  if (Math.abs(dx) > 1e-6) {
    const tx = dx > 0 ? (maxX - cue.x) / dx : (minX - cue.x) / dx;
    if (tx > 0 && tx < bestT) bestT = tx;
  }
  if (Math.abs(dz) > 1e-6) {
    const tz = dz > 0 ? (maxZ - cue.z) / dz : (minZ - cue.z) / dz;
    if (tz > 0 && tz < bestT) bestT = tz;
  }

  // 2) En yakın top çarpışması (süpürülen daire yarıçapı = 2 * R)
  let hitBall: BilliardsBallState | null = null;
  const sumR = BALL_DIAMETER;
  const sumRSq = sumR * sumR;

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const ocX = b.x - cue.x;
    const ocZ = b.z - cue.z;
    const proj = ocX * dx + ocZ * dz;
    if (proj <= 0) continue;
    const perpSq = ocX * ocX + ocZ * ocZ - proj * proj;
    if (perpSq >= sumRSq) continue;
    const tHit = proj - Math.sqrt(Math.max(0, sumRSq - perpSq));
    if (tHit > 0.0005 && tHit < bestT) {
      bestT = tHit;
      hitBall = b;
    }
  }

  const hitX = cue.x + dx * bestT;
  const hitZ = cue.z + dz * bestT;

  if (hitBall) {
    const nx = (hitBall.x - hitX) / BALL_DIAMETER;
    const nz = (hitBall.z - hitZ) / BALL_DIAMETER;
    const nLen = Math.hypot(nx, nz) || 1;
    const unx = nx / nLen;
    const unz = nz / nLen;

    const objGuideLen = 0.42;
    const objectEndX = clamp(hitBall.x + unx * objGuideLen, minX, maxX);
    const objectEndZ = clamp(hitBall.z + unz * objGuideLen, minZ, maxZ);

    // Beyaz top teğet sapması (+ üst/alt falso eğilimi)
    const dot = dx * unx + dz * unz;
    let defX = dx - dot * unx;
    let defZ = dz - dot * unz;
    // Üst/alt falso beyaz topu öne ya da arkaya çeker
    defX += dx * spinY * 0.32;
    defZ += dz * spinY * 0.32;
    const dLen = Math.hypot(defX, defZ);
    const cueGuideLen = dLen > 0.05 ? 0.24 : 0;

    return {
      startX: cue.x,
      startZ: cue.z,
      hitX,
      hitZ,
      hitType: 'ball',
      targetBallId: hitBall.id,
      objectEndX,
      objectEndZ,
      cueDeflectEndX: dLen > 0.05 ? hitX + (defX / dLen) * cueGuideLen : undefined,
      cueDeflectEndZ: dLen > 0.05 ? hitZ + (defZ / dLen) * cueGuideLen : undefined,
    };
  }

  return {
    startX: cue.x,
    startZ: cue.z,
    hitX,
    hitZ,
    hitType: 'rail',
    targetBallId: null,
  };
}
