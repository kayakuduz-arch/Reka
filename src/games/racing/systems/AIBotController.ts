import { VEHICLES_CATALOG } from '../catalog/vehiclesCatalog';
import type { AIDifficulty, InputState, VehicleRuntimeState } from '../types';
import type { TrackSplineSampler } from './TrackSplineSampler';

const BOT_NAMES = [
  'Kaan_GT',
  'ZeynepApex',
  'ArdaTurbo',
  'MertDrift',
  'SelinRS',
  'EmirV12',
  'DefneNitro',
  'BurakXR',
  'EceVortex',
];

const DIFFICULTY_TUNING: Record<
  AIDifficulty,
  { pace: number; lookAheadM: number; mistakeChance: number; nitroAggression: number; driftSkill: number }
> = {
  easy: { pace: 0.82, lookAheadM: 34, mistakeChance: 0.018, nitroAggression: 0.25, driftSkill: 0.35 },
  normal: { pace: 0.91, lookAheadM: 42, mistakeChance: 0.01, nitroAggression: 0.52, driftSkill: 0.62 },
  hard: { pace: 0.97, lookAheadM: 48, mistakeChance: 0.004, nitroAggression: 0.78, driftSkill: 0.84 },
  expert: { pace: 1.02, lookAheadM: 54, mistakeChance: 0.0015, nitroAggression: 0.94, driftSkill: 0.96 },
};

interface BotPersonality {
  preferredLaneRatio: number;
  wanderPhase: number;
  wanderFreq: number;
  mistakeTimer: number;
  mistakeSteerBias: number;
  overtakeOffset: number;
}

/**
 * AIBotController — Kusursuz tek çizgide robot gibi gitmeyen, insanlaştırılmış yapay zekâ pilotlar:
 * - Bireysel yarış çizgisi tercihi, sollama manevrası, virajlarda taktiksel drift,
 * - Nadir küçük fren/apeks hataları ve düzlüklerde stratejik nitro kullanımı.
 */
export class AIBotController {
  private personalities = new Map<string, BotPersonality>();

  static pickBotIdentity(slotIndex: number, classFilter: string): {
    name: string;
    vehicleId: string;
  } {
    const name = BOT_NAMES[slotIndex % BOT_NAMES.length];
    const pool =
      classFilter && classFilter !== 'ALL'
        ? VEHICLES_CATALOG.filter((v) => v.vehicleClass === classFilter)
        : VEHICLES_CATALOG;
    const chosen = pool[(slotIndex * 7 + 3) % pool.length] ?? VEHICLES_CATALOG[0];
    return { name, vehicleId: chosen.id };
  }

  computeInput(
    bot: VehicleRuntimeState,
    difficulty: AIDifficulty,
    sampler: TrackSplineSampler,
    allCars: VehicleRuntimeState[],
    playerProgress: number,
    timeSec: number,
    dt: number
  ): InputState {
    if (bot.finished || bot.eliminated) {
      return { throttle: 0, brake: 0.6, steer: 0, handbrake: false, nitro: false, resetRequested: false };
    }

    let p = this.personalities.get(bot.id);
    if (!p) {
      p = {
        preferredLaneRatio: (Math.random() - 0.5) * 0.52,
        wanderPhase: Math.random() * Math.PI * 2,
        wanderFreq: 0.45 + Math.random() * 0.45,
        mistakeTimer: 0,
        mistakeSteerBias: 0,
        overtakeOffset: 0,
      };
      this.personalities.set(bot.id, p);
    }

    const tune = DIFFICULTY_TUNING[difficulty];

    // Zaman zaman insan benzeri ufak apeks/viraj dışa açılma hatası
    if (p.mistakeTimer > 0) {
      p.mistakeTimer = Math.max(0, p.mistakeTimer - dt);
    } else if (Math.random() < tune.mistakeChance * dt * 12) {
      p.mistakeTimer = 0.45 + Math.random() * 0.55;
      p.mistakeSteerBias = (Math.random() > 0.5 ? 1 : -1) * (0.22 + Math.random() * 0.18);
    } else {
      p.mistakeSteerBias = 0;
    }

    // Önündeki rakibe göre aktif sollama şeridi seçimi
    let targetOvertake = 0;
    for (const other of allCars) {
      if (other.id === bot.id || other.eliminated) continue;
      const progDiff = other.totalProgress - bot.totalProgress;
      if (progDiff > 0 && progDiff < 0.014) {
        const latDiff = other.lateralOffset - bot.lateralOffset;
        if (Math.abs(latDiff) < 3.6) {
          targetOvertake = other.lateralOffset >= 0 ? -4.8 : 4.8;
          break;
        }
      }
    }
    p.overtakeOffset += (targetOvertake - p.overtakeOffset) * Math.min(1, dt * 3.5);

    const lookDeltaT = tune.lookAheadM / Math.max(900, sampler.totalArcLength);
    const farDeltaT = (tune.lookAheadM * 2.3) / Math.max(900, sampler.totalArcLength);
    const lookFrame = sampler.getFrameAt(bot.splineT + lookDeltaT);
    const farFrame = sampler.getFrameAt(bot.splineT + farDeltaT);
    const curFrame = sampler.getFrameAt(bot.splineT);

    const dynamicLane =
      (p.preferredLaneRatio + Math.sin(timeSec * p.wanderFreq + p.wanderPhase) * 0.16) *
        (lookFrame.roadWidth * 0.34) +
      p.overtakeOffset;
    const clampedLane = Math.max(-lookFrame.roadWidth * 0.38, Math.min(lookFrame.roadWidth * 0.38, dynamicLane));

    const targetWorld = lookFrame.position.clone().addScaledVector(lookFrame.binormal, clampedLane);
    const dx = targetWorld.x - bot.x;
    const dz = targetWorld.z - bot.z;
    const desiredYaw = Math.atan2(dx, dz);

    let yawErr = desiredYaw - bot.yaw;
    while (yawErr > Math.PI) yawErr -= Math.PI * 2;
    while (yawErr < -Math.PI) yawErr += Math.PI * 2;

    const steer = Math.max(-1, Math.min(1, -yawErr * 2.15 + p.mistakeSteerBias));

    // İlerideki viraj keskinliğini ölç
    const cornerAngle = curFrame.tangent.angleTo(farFrame.tangent);
    const isSharpTurn = cornerAngle > 0.42;
    const isHairpin = cornerAngle > 0.72;

    // Adil rekabet temposu (çok geride kalan bot hafif toparlar, çok öndeki bot abartılı kopmaz)
    const gapToPlayer = bot.totalProgress - playerProgress;
    const rubberBand =
      difficulty === 'expert'
        ? 1.0
        : gapToPlayer > 0.06
          ? 0.94
          : gapToPlayer < -0.05
            ? 1.05
            : 1.0;

    let throttle = tune.pace * rubberBand;
    let brake = 0;
    let handbrake = false;

    if (isHairpin && bot.speedKmh > 175) {
      throttle = 0.42;
      brake = bot.speedKmh > 235 ? 0.55 : 0.15;
      // Usta botlar keskin virajları driftle döner!
      if (Math.abs(steer) > 0.48 && Math.random() < tune.driftSkill) {
        handbrake = true;
        throttle = 0.88;
        brake = 0;
      }
    } else if (isSharpTurn && bot.speedKmh > 240) {
      throttle = 0.68;
      if (Math.abs(steer) > 0.55 && tune.driftSkill > 0.55) {
        handbrake = true;
      }
    }

    const straightLine = cornerAngle < 0.18 && Math.abs(yawErr) < 0.14;
    const nitro =
      straightLine &&
      !bot.airborne &&
      bot.nitroAmount > (100 - tune.nitroAggression * 62) &&
      bot.speedKmh > 140;

    return {
      throttle: Math.max(0, Math.min(1, throttle)),
      brake,
      steer,
      handbrake,
      nitro,
      resetRequested: false,
    };
  }
}
