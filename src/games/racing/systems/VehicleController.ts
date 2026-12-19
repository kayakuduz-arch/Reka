import { getDefaultCustomizationForVehicle, getVehicleSpec } from '../catalog/vehiclesCatalog';
import type {
  AIDifficulty,
  InputState,
  VehicleCustomizationConfig,
  VehicleRuntimeState,
  WeatherType,
} from '../types';
import { DriftSystem } from './DriftSystem';
import { NitroSystem } from './NitroSystem';
import { SuspensionSystem } from './SuspensionSystem';
import type { TrackSplineSampler } from './TrackSplineSampler';
import { VehiclePhysics, type PhysicsStepOutput } from './VehiclePhysics';
import { WheelSystem, type WheelParticleEvent } from './WheelSystem';

export interface VehicleStepReport {
  physics: PhysicsStepOutput;
  wheelParticles: WheelParticleEvent[];
  gearShifted: boolean;
  nearMissTriggered: boolean;
}

/**
 * VehicleController — Tek bir aracın tüm alt sistemlerini (VehiclePhysics, SuspensionSystem,
 * WheelSystem, DriftSystem, NitroSystem), mükemmel kalkış (Perfect Launch) penceresini ve
 * respawn hayalet korumasını koordine eder.
 */
export class VehicleController {
  readonly state: VehicleRuntimeState;
  private physics = new VehiclePhysics();
  private suspension = new SuspensionSystem();
  private wheelSys = new WheelSystem();
  private driftSys = new DriftSystem();
  private nitroSys = new NitroSystem();

  private lastNitroPadAt = -10;
  private nearMissCooldowns = new Map<string, number>();

  constructor(init: {
    id: string;
    userId: string;
    displayName: string;
    username: string;
    avatarUrl: string | null;
    isBot: boolean;
    botDifficulty?: AIDifficulty;
    teamId?: 1 | 2 | null;
    vehicleId: string;
    customization?: Partial<VehicleCustomizationConfig>;
    gridSlot: number;
    sampler: TrackSplineSampler;
  }) {
    const spec = getVehicleSpec(init.vehicleId);
    const defaultCust = getDefaultCustomizationForVehicle(spec);
    const start = init.sampler.getGridStartTransform(init.gridSlot);

    this.state = {
      id: init.id,
      userId: init.userId,
      displayName: init.displayName,
      username: init.username,
      avatarUrl: init.avatarUrl,
      isBot: init.isBot,
      botDifficulty: init.botDifficulty,
      teamId: init.teamId ?? null,
      vehicleId: spec.id,
      customization: { ...defaultCust, ...init.customization },
      gridSlot: init.gridSlot,

      x: start.position.x,
      y: start.position.y,
      z: start.position.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: start.yaw,
      pitch: 0,
      roll: 0,
      bankAngle: 0,
      speedMs: 0,
      speedKmh: 0,
      gear: 1,
      rpm: 1150,
      shiftTimer: 0,

      splineT: start.splineT,
      lateralOffset: start.lateralOffset,
      roadSurfaceY: start.position.y,
      currentSurface: init.sampler.spec.defaultSurface,
      currentAcoustic: 'open',
      activeShortcutId: null,

      steerAngle: 0,
      isDrifting: false,
      driftAngle: 0,
      driftDuration: 0,
      totalDriftMeters: 0,
      currentDriftPoints: 0,

      nitroAmount: 55,
      isNitroActive: false,
      perfectStartBonusTimer: 0,

      airborne: false,
      airTime: 0,
      wallRiding: false,

      chassisPitch: 0,
      chassisRoll: 0,
      chassisHeave: 0,
      wheels: [
        { id: 'FL', compression: 0.35, compressionVelocity: 0, spinAngle: 0, steerAngle: 0, grounded: true, locked: false, slipIntensity: 0, brakeDiscHeat: 0, surface: init.sampler.spec.defaultSurface },
        { id: 'FR', compression: 0.35, compressionVelocity: 0, spinAngle: 0, steerAngle: 0, grounded: true, locked: false, slipIntensity: 0, brakeDiscHeat: 0, surface: init.sampler.spec.defaultSurface },
        { id: 'RL', compression: 0.35, compressionVelocity: 0, spinAngle: 0, steerAngle: 0, grounded: true, locked: false, slipIntensity: 0, brakeDiscHeat: 0, surface: init.sampler.spec.defaultSurface },
        { id: 'RR', compression: 0.35, compressionVelocity: 0, spinAngle: 0, steerAngle: 0, grounded: true, locked: false, slipIntensity: 0, brakeDiscHeat: 0, surface: init.sampler.spec.defaultSurface },
      ],
      damage: {
        scratches: 0,
        dentLevel: 0,
        leftHeadlightBroken: false,
        rightHeadlightBroken: false,
        dirtiness: 0,
        hoodShakeTimer: 0,
      },

      currentLap: 1,
      currentCheckpoint: 0,
      totalProgress: 0,
      racePosition: init.gridSlot + 1,
      outOfBoundsTimer: 0,
      lastSafeT: start.splineT,
      respawnGhostTimer: 0,

      topSpeedKmh: 0,
      nearMissCount: 0,
      cleanDriveTimer: 0,
      cleanSections: 0,
      lapStartTimeMs: 0,
      bestLapMs: null,
      finished: false,
      finishTimeMs: null,
      eliminated: false,
      checkpointTimeLeftSec: 45,
    };
  }

  /**
   * "BAŞLA!" anında motor devri ideal yeşil bölgedeyse (5200..6900 RPM)
   * dengeli ve tatmin edici "Mükemmel Kalkış" bonusu verir.
   */
  evaluateLaunchAtGo(): boolean {
    if (this.state.rpm >= 5100 && this.state.rpm <= 7050) {
      this.state.perfectStartBonusTimer = 1.65;
      this.state.nitroAmount = Math.min(100, this.state.nitroAmount + 15);
      return true;
    }
    return false;
  }

  respawnAtSafeCheckpoint(sampler: TrackSplineSampler): void {
    const safeT = this.state.lastSafeT;
    const frame = sampler.getFrameAt(safeT);
    this.state.x = frame.position.x;
    this.state.y = frame.position.y + 0.25;
    this.state.z = frame.position.z;
    this.state.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    this.state.pitch = 0;
    this.state.roll = 0;
    this.state.bankAngle = frame.bankRad;
    this.state.lateralOffset = 0;
    this.state.airborne = false;
    this.state.airTime = 0;
    this.state.isDrifting = false;
    this.state.driftAngle = 0;
    // Uygun hızla yeniden yarışa dahil edilir + 1.2sn yarı saydam çarpışmasız koruma
    this.state.speedMs = Math.max(22, Math.min(40, this.state.speedMs * 0.65 || 28));
    this.state.speedKmh = this.state.speedMs * 3.6;
    this.state.outOfBoundsTimer = 0;
    this.state.respawnGhostTimer = 1.2;
  }

  step(params: {
    input: InputState;
    sampler: TrackSplineSampler;
    otherCars: VehicleRuntimeState[];
    nitroEnabled: boolean;
    performanceEqualized: boolean;
    weather: WeatherType;
    raceActive: boolean;
    timeSec: number;
    dt: number;
  }): VehicleStepReport {
    const spec = getVehicleSpec(this.state.vehicleId);
    const prevGear = this.state.gear;

    if (this.state.respawnGhostTimer > 0) {
      this.state.respawnGhostTimer = Math.max(0, this.state.respawnGhostTimer - params.dt);
    }

    if (params.input.resetRequested && params.raceActive && !this.state.finished) {
      this.respawnAtSafeCheckpoint(params.sampler);
    }

    const surfaceGrip = this.physics.getSurfaceGrip(this.state.currentSurface, params.weather, spec);
    const driftRes = this.driftSys.update(
      this.state,
      spec,
      params.input,
      surfaceGrip,
      params.dt
    );

    // Yakın sollama tespiti (yüksek hızda rakibin <4.2m yanından temiz geçiş)
    let nearMissTriggered = false;
    if (params.raceActive && this.state.speedKmh > 165 && !this.state.finished) {
      for (const other of params.otherCars) {
        if (other.id === this.state.id || other.eliminated) continue;
        const lastAt = this.nearMissCooldowns.get(other.id) ?? -20;
        if (params.timeSec - lastAt < 6) continue;
        const dx = other.x - this.state.x;
        const dz = other.z - this.state.z;
        const distSq = dx * dx + dz * dz;
        if (distSq > 9.6 && distSq < 22 && this.state.speedKmh > other.speedKmh + 18) {
          nearMissTriggered = true;
          this.state.nearMissCount += 1;
          this.nearMissCooldowns.set(other.id, params.timeSec);
          break;
        }
      }
    }

    const preRoad = params.sampler.queryRoadAt(this.state.splineT, this.state.lateralOffset);
    let hitNitroPad = false;
    if (preRoad.hitNitroPad && params.timeSec - this.lastNitroPadAt > 1.5) {
      hitNitroPad = true;
      this.lastNitroPadAt = params.timeSec;
    }

    const nitroOut = this.nitroSys.update(this.state, spec, params.input, {
      nitroEnabled: params.nitroEnabled,
      driftNitroGain: driftRes.nitroGain,
      hitNitroPad,
      nearMissTriggered,
      cleanHighSpeedDriving: this.state.speedKmh > 215 && this.state.cleanDriveTimer > 1.5,
      dt: params.dt,
    });

    const physOut = this.physics.step({
      state: this.state,
      spec,
      input: params.input,
      sampler: params.sampler,
      driftResult: driftRes,
      nitroThrust: nitroOut.thrustMultiplier,
      nitroTopSpeedBonus: nitroOut.topSpeedBonusKmh,
      weather: params.weather,
      performanceEqualized: params.performanceEqualized,
      raceActive: params.raceActive,
      dt: params.dt,
    });

    this.suspension.update(this.state, spec, {
      dt: params.dt,
      longitudinalAccelG: physOut.longitudinalAccelG,
      lateralAccelG: physOut.lateralAccelG,
      rampSlopePitch: physOut.rampSlopePitch,
      landingImpactVy: physOut.landingImpactVy,
      surfaceBumpiness: physOut.surfaceBumpiness,
      timeSec: params.timeSec,
    });

    const wheelParticles = this.wheelSys.update(
      this.state,
      spec,
      params.input,
      params.weather === 'rain' || params.weather === 'storm',
      params.dt
    );

    this.state.steerAngle = this.state.wheels[0].steerAngle;
    this.state.roll = this.state.bankAngle + this.state.chassisRoll;

    return {
      physics: physOut,
      wheelParticles,
      gearShifted: this.state.gear > prevGear,
      nearMissTriggered,
    };
  }
}
