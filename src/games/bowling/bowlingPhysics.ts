import { isSplitMask } from './bowlingScoring';
import {
  FULL_PIN_MASK,
  type BowlingShotParams,
  type BowlingThrowResult,
} from './types';

// ============================================================================
// GERÇEK BOWLING PİSTİ VE FİZİK SABİTLERİ (SI METRE / KİLOGRAM)
// ============================================================================
export const LANE_LENGTH = 18.29; // Faul çizgisi (z=0) -> 1. lobut (z=-18.29)
export const LANE_WIDTH = 1.06; // Pist genişliği (-0.53 .. +0.53)
export const LANE_HALF_WIDTH = LANE_WIDTH * 0.5;
export const GUTTER_WIDTH = 0.24;
export const GUTTER_CENTER_X = LANE_HALF_WIDTH + GUTTER_WIDTH * 0.5; // 0.65m
export const GUTTER_DEPTH = 0.085;
export const PIN_DECK_BACK_Z = -20.15;
export const KICKBACK_X = LANE_HALF_WIDTH + GUTTER_WIDTH - 0.04; // 0.73m

export const BALL_RADIUS = 0.109; // 21.8 cm çap
export const BALL_MASS = 6.8; // 15 lb profesyonel top
export const PIN_HEIGHT = 0.381;
export const PIN_BELLY_RADIUS = 0.061;
export const PIN_MASS = 1.53;
export const PIN_SPACING = 0.3048; // 12 inç merkezden merkeze
export const PIN_ROW_Z = PIN_SPACING * 0.8660254; // eşkenar üçgen satır aralığı

/** 10 lobutun standart resmi üçgen dizilimi (index 0 = Pin 1 .. index 9 = Pin 10) */
export const PIN_REST_POSITIONS: ReadonlyArray<{ pinNumber: number; x: number; z: number }> = [
  // Satır 1 (Ön)
  { pinNumber: 1, x: 0, z: -LANE_LENGTH },
  // Satır 2
  { pinNumber: 2, x: -PIN_SPACING * 0.5, z: -LANE_LENGTH - PIN_ROW_Z },
  { pinNumber: 3, x: PIN_SPACING * 0.5, z: -LANE_LENGTH - PIN_ROW_Z },
  // Satır 3
  { pinNumber: 4, x: -PIN_SPACING, z: -LANE_LENGTH - PIN_ROW_Z * 2 },
  { pinNumber: 5, x: 0, z: -LANE_LENGTH - PIN_ROW_Z * 2 },
  { pinNumber: 6, x: PIN_SPACING, z: -LANE_LENGTH - PIN_ROW_Z * 2 },
  // Satır 4 (Arka)
  { pinNumber: 7, x: -PIN_SPACING * 1.5, z: -LANE_LENGTH - PIN_ROW_Z * 3 },
  { pinNumber: 8, x: -PIN_SPACING * 0.5, z: -LANE_LENGTH - PIN_ROW_Z * 3 },
  { pinNumber: 9, x: PIN_SPACING * 0.5, z: -LANE_LENGTH - PIN_ROW_Z * 3 },
  { pinNumber: 10, x: PIN_SPACING * 1.5, z: -LANE_LENGTH - PIN_ROW_Z * 3 },
];

export interface PinFramePose {
  active: boolean;
  x: number;
  y: number;
  z: number;
  /** Tilt pitch/roll/yaw (radians) for smooth 3D tumbling */
  rx: number;
  ry: number;
  rz: number;
  fallen: boolean;
}

export interface BallFramePose {
  x: number;
  y: number;
  z: number;
  /** Cumulative rotation angles for realistic rolling + hook spin */
  rotX: number;
  rotY: number;
  rotZ: number;
  speedMs: number;
  inGutter: boolean;
  visible: boolean;
}

export interface PhysicsSoundEvent {
  timeSec: number;
  kind: 'pin_hit' | 'pin_clatter' | 'gutter' | 'pocket_boom';
  intensity: number; // 0..1
}

export interface SimulatedThrowKeyframe {
  timeSec: number;
  ball: BallFramePose;
  pins: PinFramePose[];
}

export interface SimulatedThrowTimeline {
  result: BowlingThrowResult;
  keyframes: SimulatedThrowKeyframe[];
  soundEvents: PhysicsSoundEvent[];
  firstImpactTimeSec: number | null;
  totalDurationSec: number;
}

interface InternalPin {
  idx: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Tilt axis angles */
  rx: number;
  ry: number;
  rz: number;
  wx: number;
  wy: number;
  wz: number;
  fallen: boolean;
  struck: boolean;
}

function deterministicNoise(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296 - 0.5;
}

/**
 * Atış öncesi pist üzerinde gösterilen kavisli hedef kılavuzu (tahmini falso eğrisi).
 * Gerçek sonuç her zaman tam 3B fizik simülasyonuna bağlıdır.
 */
export function predictAimCurve(params: Pick<BowlingShotParams, 'startX' | 'aimAngle' | 'power' | 'spin'>): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  const speed = 7.4 + Math.max(0.25, Math.min(1, params.power)) * 5.2;
  let x = Math.max(-0.44, Math.min(0.44, params.startX));
  let z = 0.2;
  let vx = Math.sin(params.aimAngle) * speed;
  let vz = -Math.cos(params.aimAngle) * speed;
  let spin = Math.max(-1, Math.min(1, params.spin)) * 16.5;

  const dt = 0.03;
  for (let step = 0; step < 90; step++) {
    pts.push({ x, z });
    if (z <= -LANE_LENGTH - 0.15) break;

    const inDry = z < -11.4;
    const grip = inDry ? 0.255 : 0.048;
    const hookAccel = spin * grip * (inDry ? 0.55 : 0.17);
    vx += hookAccel * dt;
    spin *= 1 - (inDry ? 0.42 : 0.08) * dt;
    vz *= 1 - (inDry ? 0.065 : 0.025) * dt;

    x += vx * dt;
    z += vz * dt;
    if (Math.abs(x) > LANE_HALF_WIDTH + 0.05) {
      x = Math.sign(x) * GUTTER_CENTER_X;
      vx = 0;
    }
  }
  return pts;
}

/**
 * Deterministik 180Hz 3B Sabit-Adımlı Bowling Fizik Simülasyonu:
 * - Yağlı ön bölge + kuru arka hook (falso) bölgesi
 * - Kanal (gutter) düşüşü ve kanal içi yuvarlanma
 * - Top-lobut momentum aktarımı, açısal devrilme torku ve havalanma
 * - Lobut-lobut zincirleme domino çarpışmaları + yan duvar / arka perde sekmesi
 * - Tüm multiplayer istemcilerde birebir aynı sonucu üretir!
 */
export function simulateFullThrow(rawParams: BowlingShotParams): SimulatedThrowTimeline {
  const params: BowlingShotParams = {
    startX: Math.max(-0.45, Math.min(0.45, rawParams.startX)),
    aimAngle: Math.max(-0.18, Math.min(0.18, rawParams.aimAngle)),
    power: Math.max(0.32, Math.min(1.0, rawParams.power)),
    spin: Math.max(-1.0, Math.min(1.0, rawParams.spin)),
    standingMaskBefore: rawParams.standingMaskBefore & FULL_PIN_MASK,
    seed: rawParams.seed ?? 1337,
  };

  // Başlangıç hızı: 7.4 m/s (hafif) .. 12.6 m/s (sert profesyonel atış)
  const launchSpeed = 7.4 + params.power * 5.2;
  let bx = params.startX;
  let by = BALL_RADIUS;
  let bz = 0.35; // Faul çizgisinin hemen arkasından bırakılır
  let bvx = Math.sin(params.aimAngle) * launchSpeed;
  let bvy = 0;
  let bvz = -Math.cos(params.aimAngle) * launchSpeed;
  let spinRate = params.spin * 16.5; // rad/s yanal falso enerjisi
  let rotX = 0;
  let rotY = 0;
  let rotZ = 0;
  let inGutter = false;
  let gutterSide = 0;
  let ballVisible = true;
  let wasGutter = false;
  let wasPocketHit = false;
  let impactSpeedMs = 0;
  let firstImpactTimeSec: number | null = null;

  const pins: InternalPin[] = PIN_REST_POSITIONS.map((p, idx) => ({
    idx,
    active: (params.standingMaskBefore & (1 << idx)) !== 0,
    x: p.x,
    y: 0,
    z: p.z,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    fallen: false,
    struck: false,
  }));

  const keyframes: SimulatedThrowKeyframe[] = [];
  const soundEvents: PhysicsSoundEvent[] = [];

  const dt = 1 / 180; // 180 Hz yüksek hassasiyetli fizik adımı
  const recordEvery = 3; // 60 FPS akıcı animasyon kayıt kareleri
  const maxTimeSec = 4.9;
  const maxSteps = Math.round(maxTimeSec / dt);

  let settleTimer = 0;
  let hitCountThisWindow = 0;

  const pushKeyframe = (timeSec: number) => {
    keyframes.push({
      timeSec,
      ball: {
        x: bx,
        y: by,
        z: bz,
        rotX,
        rotY,
        rotZ,
        speedMs: Math.hypot(bvx, bvz),
        inGutter,
        visible: ballVisible,
      },
      pins: pins.map((p) => ({
        active: p.active,
        x: p.x,
        y: p.y,
        z: p.z,
        rx: p.rx,
        ry: p.ry,
        rz: p.rz,
        fallen: p.fallen,
      })),
    });
  };

  pushKeyframe(0);

  let finalStep = 0;

  for (let step = 1; step <= maxSteps; step += 1) {
    const timeSec = step * dt;
    finalStep = step;

    // 1. TOP FİZİĞİ (Yağlı bölge -> Kuru arka hook bölgesi -> Kanal kontrolü)
    if (ballVisible) {
      const inDryBackend = bz < -11.4;
      const inPinDeck = bz < -LANE_LENGTH + 0.35;

      if (!inGutter) {
        // Yağ deseni sürtünmesi ve falso (hook) kırılması
        const lateralGrip = inDryBackend ? 0.255 : 0.048;
        const hookAccelX = spinRate * lateralGrip * (inDryBackend ? 0.56 : 0.17);
        bvx += hookAccelX * dt;

        // Açısal momentum sürtünmeyle tüketilir
        spinRate *= 1 - (inDryBackend ? 0.42 : 0.08) * dt;

        // Yuvarlanma direnci
        const drag = inPinDeck ? 0.095 : inDryBackend ? 0.055 : 0.022;
        bvz *= 1 - drag * dt;
        bvx *= 1 - drag * 0.4 * dt;

        bx += bvx * dt;
        bz += bvz * dt;
        by = BALL_RADIUS;

        // Kanal (Gutter) kontrolü — top kenar eşiğinden taşarsa kanala düşer!
        if (Math.abs(bx) > LANE_HALF_WIDTH + 0.025 && bz < -0.5 && bz > -LANE_LENGTH - 1.1) {
          inGutter = true;
          wasGutter = true;
          gutterSide = Math.sign(bx);
          bvx = 0;
          spinRate = 0;
          soundEvents.push({ timeSec, kind: 'gutter', intensity: 0.72 });
        }
      } else {
        // Kanal içi yuvarlanma
        const targetX = gutterSide * GUTTER_CENTER_X;
        bx += (targetX - bx) * Math.min(1, dt * 18);
        const targetY = BALL_RADIUS - GUTTER_DEPTH;
        by += (targetY - by) * Math.min(1, dt * 16);
        bvz *= 1 - 0.14 * dt;
        bz += bvz * dt;
      }

      // Gerçekçi top dönüş açıları (parmak delikleri dönerek ilerler!)
      rotX += (bvz / BALL_RADIUS) * dt;
      rotZ -= (bvx / BALL_RADIUS + spinRate * 0.35) * dt;
      rotY += spinRate * 0.12 * dt;

      // Arka çukura (pit) düşüş
      if (bz < PIN_DECK_BACK_Z - 0.25) {
        bvy -= 9.81 * dt;
        by += bvy * dt;
        bvz *= 0.88;
        if (by < -0.55) {
          ballVisible = false;
        }
      }
    }

    // 2. TOP <-> LOBUT ÇARPIŞMALARI
    if (ballVisible && !inGutter && bz < -LANE_LENGTH + 0.4 && bz > PIN_DECK_BACK_Z - 0.2) {
      const hitDist = BALL_RADIUS + PIN_BELLY_RADIUS;
      const hitDistSq = hitDist * hitDist;

      for (let i = 0; i < pins.length; i += 1) {
        const p = pins[i];
        if (!p.active) continue;

        const dx = p.x - bx;
        const dz = p.z - bz;
        const distSq = dx * dx + dz * dz;
        if (distSq >= hitDistSq || distSq < 1e-7) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;

        // İç içe geçmeyi ayır
        const overlap = hitDist - dist;
        p.x += nx * overlap * 0.85;
        p.z += nz * overlap * 0.85;
        bx -= nx * overlap * 0.15;
        bz -= nz * overlap * 0.15;

        const rvx = p.vx - bvx;
        const rvz = p.vz - bvz;
        const velAlongNormal = rvx * nx + rvz * nz;

        if (velAlongNormal < 0) {
          // 1-3 veya 1-2 strike cebi (pocket) tespiti!
          if (i === 0 && Math.abs(bx) >= 0.045 && Math.abs(bx) <= 0.135) {
            wasPocketHit = true;
          }

          if (firstImpactTimeSec === null) {
            firstImpactTimeSec = timeSec;
            impactSpeedMs = Math.hypot(bvx, bvz);
            if (wasPocketHit && impactSpeedMs > 8.4) {
              soundEvents.push({ timeSec, kind: 'pocket_boom', intensity: 1.0 });
            }
          }

          const restitution = 0.72;
          const j = (-(1 + restitution) * velAlongNormal) / (1 / BALL_MASS + 1 / PIN_MASS);

          // Deterministik mikro varyasyon (gerçek ahşap/plastik yüzey hissi)
          const micro = deterministicNoise((params.seed ?? 1337) + i * 97 + step) * 0.06;

          const impX = j * (nx + micro);
          const impZ = j * nz;

          // Lobut enerjik şekilde fırlar + kendi ekseni etrafında devrilir
          const boost = wasPocketHit ? 1.14 : 1.04;
          p.vx += (impX / PIN_MASS) * boost;
          p.vz += (impZ / PIN_MASS) * boost;
          p.vy += Math.min(2.3, Math.abs(velAlongNormal) * 0.17);

          // Top ağırlığına göre gerçekçi hafif sapma yaşar
          bvx -= (impX / BALL_MASS) * 0.72;
          bvz -= (impZ / BALL_MASS) * 0.72;

          // Devrilme açısal hızı (darbe yönüne dik eksen)
          const torqueGain = 2.6;
          p.wx += (impZ / PIN_MASS) * torqueGain;
          p.wz -= (impX / PIN_MASS) * torqueGain;
          p.wy += (micro * 12 + spinRate * 0.3);

          if (!p.struck) {
            p.struck = true;
            hitCountThisWindow += 1;
            if (hitCountThisWindow <= 6) {
              soundEvents.push({
                timeSec,
                kind: 'pin_hit',
                intensity: Math.min(1, Math.abs(velAlongNormal) / 10.5),
              });
            }
          }
        }
      }
    }

    // 3. LOBUT <-> LOBUT ZİNCİRLEME DOMİNO ÇARPIŞMALARI
    const pinHitDist = PIN_BELLY_RADIUS * 2.15;
    const pinHitDistSq = pinHitDist * pinHitDist;
    for (let i = 0; i < pins.length; i += 1) {
      const a = pins[i];
      if (!a.active) continue;
      for (let j = i + 1; j < pins.length; j += 1) {
        const b = pins[j];
        if (!b.active) continue;

        // İkisi de hareketsizse atla
        if (!a.struck && !b.struck) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dy = Math.abs(b.y - a.y);
        if (dy > 0.34) continue;

        const distSq = dx * dx + dz * dz;
        if (distSq >= pinHitDistSq || distSq < 1e-7) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (pinHitDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const e = 0.74;
          const imp = (-(1 + e) * vn) * 0.52;
          a.vx -= imp * nx;
          a.vz -= imp * nz;
          b.vx += imp * nx;
          b.vz += imp * nz;

          // Devrilen lobut çarptığı lobuta güçlü devrilme torku aktarır
          const impactMag = Math.abs(vn);
          if (impactMag > 0.45) {
            b.wx += imp * nz * 2.9;
            b.wz -= imp * nx * 2.9;
            a.wx -= imp * nz * 1.4;
            a.wz += imp * nx * 1.4;
            b.vy = Math.max(b.vy, Math.min(1.4, impactMag * 0.14));
            b.struck = true;
            a.struck = true;
            if (soundEvents.length < 28 && impactMag > 1.2) {
              soundEvents.push({
                timeSec,
                kind: 'pin_clatter',
                intensity: Math.min(0.88, impactMag / 8.5),
              });
            }
          }
        }
      }
    }

    // 4. LOBUT ENTEGRASYONU, YERÇEKİMİ, DEVRİLME TORKU VE DUVAR SEKMESİ
    let anyPinMoving = false;
    for (let i = 0; i < pins.length; i += 1) {
      const p = pins[i];
      if (!p.active) continue;

      if (p.struck || p.fallen) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y += p.vy * dt;

        // Zemin çarpışması ve sürtünme
        const floorY = Math.abs(p.x) > LANE_HALF_WIDTH + 0.04 ? -GUTTER_DEPTH : 0;
        if (p.y > floorY) {
          p.vy -= 9.81 * dt;
        } else {
          p.y = floorY;
          if (p.vy < -0.45) {
            p.vy = -p.vy * 0.28;
          } else {
            p.vy = 0;
          }
          // Cilalı zemin kayma sürtünmesi
          const groundDrag = Math.exp(-2.8 * dt);
          p.vx *= groundDrag;
          p.vz *= groundDrag;
        }

        // Yan duvar (kickback) sekmesi — gerçek bowlingdeki yan duvardan seken "messenger" lobutlar!
        if (Math.abs(p.x) > KICKBACK_X) {
          p.x = Math.sign(p.x) * KICKBACK_X;
          p.vx = -p.vx * 0.58;
          p.wz += Math.sign(p.x) * 4.5;
        }

        // Arka perde / çukur sınırı
        if (p.z < PIN_DECK_BACK_Z) {
          p.z = PIN_DECK_BACK_Z;
          p.vz = -p.vz * 0.25;
          p.vx *= 0.65;
          p.fallen = true;
        }

        // Eğim (tilt) fiziği
        p.rx += p.wx * dt;
        p.ry += p.wy * dt;
        p.rz += p.wz * dt;

        const tiltMag = Math.hypot(p.rx, p.rz);
        if (tiltMag > 0.34 || Math.hypot(p.vx, p.vz) > 0.65 || p.y < -0.02) {
          // Kritik açıyı geçen lobut yerçekimi torkuyla yere yatırılır (~1.48 rad = 85°)
          const targetTilt = Math.PI * 0.47;
          if (tiltMag < targetTilt) {
            const fallPush = 14.5 * dt;
            const scale = tiltMag > 0.001 ? 1 / tiltMag : 0;
            if (scale > 0) {
              p.wx += p.rx * scale * fallPush;
              p.wz += p.rz * scale * fallPush;
            } else {
              p.wx += fallPush;
            }
          } else {
            // Yere yattı — maksimum yatma açısında tut ve yuvarlanma sönümlemesi uygula
            const clampScale = targetTilt / tiltMag;
            p.rx *= clampScale;
            p.rz *= clampScale;
            p.wx *= 0.72;
            p.wz *= 0.72;
            p.fallen = true;
          }
          if (tiltMag > 0.68) {
            p.fallen = true;
          }
        } else if (tiltMag > 0.002) {
          // Hafif sallanan lobut dengesini toplayıp geri dikilebilir (gerçek bowling heyecanı!)
          p.wx -= p.rx * 18 * dt;
          p.wz -= p.rz * 18 * dt;
          p.wx *= Math.exp(-3.6 * dt);
          p.wz *= Math.exp(-3.6 * dt);
        }

        p.wy *= Math.exp(-2.2 * dt);

        const speed = Math.hypot(p.vx, p.vy, p.vz) + Math.hypot(p.wx, p.wz) * 0.12;
        if (speed > 0.14 || (p.fallen && tiltMag < Math.PI * 0.43)) {
          anyPinMoving = true;
        }
      }
    }

    if (step % recordEvery === 0) {
      pushKeyframe(timeSec);
    }

    // Top çukura indiyse veya geçtiyse ve lobutlar durulduysa simülasyonu zarifçe bitir
    const ballDone = !ballVisible || bz < PIN_DECK_BACK_Z - 0.1 || (inGutter && Math.abs(bvz) < 0.8);
    if (ballDone && !anyPinMoving && timeSec > 1.4) {
      settleTimer += dt;
      if (settleTimer > 0.45) {
        pushKeyframe(timeSec);
        break;
      }
    } else {
      settleTimer = 0;
    }
  }

  // Kesin devrilen ve ayakta kalan lobut bitmask hesabı
  let standingMaskAfter = 0;
  let knockedMask = 0;
  let pinsKnocked = 0;

  for (let i = 0; i < pins.length; i += 1) {
    const p = pins[i];
    if (!p.active) continue;
    const tilt = Math.hypot(p.rx, p.rz);
    const movedFar = Math.hypot(p.x - PIN_REST_POSITIONS[i].x, p.z - PIN_REST_POSITIONS[i].z) > 0.24;
    const isDown = p.fallen || tilt > 0.62 || movedFar || p.y < -0.025;
    if (isDown) {
      knockedMask |= 1 << i;
      pinsKnocked += 1;
    } else {
      standingMaskAfter |= 1 << i;
    }
  }

  const totalStandingBefore = countBits(params.standingMaskBefore);
  const wasStrike = params.standingMaskBefore === FULL_PIN_MASK && pinsKnocked === 10;
  const wasSpare =
    params.standingMaskBefore !== FULL_PIN_MASK &&
    totalStandingBefore > 0 &&
    pinsKnocked === totalStandingBefore;

  const totalDurationSec = finalStep * dt;

  return {
    result: {
      params,
      knockedMask,
      standingMaskAfter,
      pinsKnocked,
      wasGutter,
      wasPocketHit,
      wasStrike,
      wasSpare,
      isSplitRemaining:
        params.standingMaskBefore === FULL_PIN_MASK && !wasStrike && isSplitMask(standingMaskAfter),
      impactSpeedMs,
      durationSec: totalDurationSec,
    },
    keyframes,
    soundEvents,
    firstImpactTimeSec,
    totalDurationSec,
  };
}

export function countBits(mask: number): number {
  let n = mask & FULL_PIN_MASK;
  let c = 0;
  while (n > 0) {
    c += n & 1;
    n >>= 1;
  }
  return c;
}

/**
 * Yapay Zeka Bot Atışı Üretici (Kolay / Normal / Pro):
 * - 10 lobut ayaktaysa 1-3 strike cebini hedefler (skill'e göre falso & hassasiyet).
 * - Kalan lobutlar varsa merkezindeki lobuta nişan alır.
 */
export function computeBotShot(
  standingMask: number,
  skill: 'easy' | 'normal' | 'pro' = 'normal',
  seed = Date.now()
): BowlingShotParams {
  const n1 = deterministicNoise(seed + 17);
  const n2 = deterministicNoise(seed + 53);
  const n3 = deterministicNoise(seed + 91);

  const jitter = skill === 'pro' ? 0.018 : skill === 'normal' ? 0.048 : 0.095;

  if (standingMask === FULL_PIN_MASK) {
    // 1-3 cebine hafif sağdan sola kavisli profesyonel atış
    const startX = 0.14 + n1 * jitter * 1.4;
    const spin = -(skill === 'pro' ? 0.52 : skill === 'normal' ? 0.36 : 0.18) + n2 * jitter * 2;
    const aimAngle = (skill === 'pro' ? 0.008 : 0.004) + n3 * jitter * 0.45;
    const power = (skill === 'pro' ? 0.84 : skill === 'normal' ? 0.74 : 0.62) + n1 * 0.09;
    return {
      startX: Math.max(-0.4, Math.min(0.4, startX)),
      aimAngle: Math.max(-0.14, Math.min(0.14, aimAngle)),
      power: Math.max(0.45, Math.min(0.98, power)),
      spin: Math.max(-0.9, Math.min(0.9, spin)),
      standingMaskBefore: standingMask,
      seed,
    };
  }

  // Spare: ayakta kalan lobutların ağırlık merkezini hedefle
  let sumX = 0;
  let cnt = 0;
  for (let i = 0; i < 10; i++) {
    if ((standingMask & (1 << i)) !== 0) {
      sumX += PIN_REST_POSITIONS[i].x;
      cnt += 1;
    }
  }
  const targetX = cnt > 0 ? sumX / cnt : 0;
  const startX = Math.max(-0.36, Math.min(0.36, -targetX * 0.45));
  const idealAngle = Math.atan2(targetX - startX, LANE_LENGTH);

  return {
    startX,
    aimAngle: Math.max(-0.15, Math.min(0.15, idealAngle + n1 * jitter * 0.55)),
    power: Math.max(0.5, Math.min(0.94, 0.76 + n2 * 0.1)),
    spin: n3 * jitter * 1.6,
    standingMaskBefore: standingMask,
    seed,
  };
}
