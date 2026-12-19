import * as THREE from 'three';
import type {
  InputState,
  SurfaceType,
  VehicleRuntimeState,
  VehicleSpec,
  WeatherType,
} from '../types';
import type { DriftStepResult } from './DriftSystem';
import type { TrackSplineSampler } from './TrackSplineSampler';

export interface PhysicsStepOutput {
  longitudinalAccelG: number;
  lateralAccelG: number;
  rampSlopePitch: number;
  landingImpactVy: number;
  surfaceBumpiness: number;
  hitNitroPad: boolean;
  wallCollisionImpact: number; // 0..1
  landingQuality: 'none' | 'perfect' | 'good' | 'rough';
}

const SURFACE_GRIP: Record<SurfaceType, { grip: number; drag: number; bump: number }> = {
  asphalt: { grip: 1.0, drag: 1.0, bump: 0.05 },
  wet_asphalt: { grip: 0.82, drag: 1.03, bump: 0.08 },
  sand: { grip: 0.71, drag: 1.24, bump: 0.48 },
  mud: { grip: 0.66, drag: 1.28, bump: 0.62 },
  snow: { grip: 0.74, drag: 1.15, bump: 0.34 },
  ice: { grip: 0.52, drag: 0.96, bump: 0.12 },
  cobblestone: { grip: 0.92, drag: 1.05, bump: 0.38 },
  magnetic: { grip: 1.14, drag: 0.95, bump: 0.03 },
  lunar: { grip: 0.79, drag: 0.92, bump: 0.28 },
};

const GEAR_RATIOS = [0, 3.65, 2.55, 1.92, 1.48, 1.18, 0.96, 0.81];

/**
 * VehiclePhysics — Arcade + Fizik tabanlı hibrit sürüş motoru:
 * - Kademeli motor tork eğrisi (düşük hızda güçlü ivme, yüksek hızda hava direnciyle yavaşlayan ivme)
 * - Hıza duyarlı direksiyon (50 km/s keskin, 300+ km/s kontrollü ve ağırbaşlı)
 * - 7 ileri otomatik şanzıman ve vites geçiş devir düşüşü
 * - Rampa uçuş momentumu, sınırlı havada yön düzeltme ve iniş açısı kalite kontrolü
 * - Wall-ride (eğimli duvar sürüşü) tutunması
 * - Duvar ve araçlar arası elastik çarpışma + görsel hasar (yarış dışı bırakmaz)
 */
export class VehiclePhysics {
  getSurfaceGrip(surface: SurfaceType, weather: WeatherType, spec: VehicleSpec): number {
    const base = SURFACE_GRIP[surface]?.grip ?? 1.0;
    const weatherPenalty =
      weather === 'rain' ? 0.9 : weather === 'storm' ? 0.85 : weather === 'snow' ? 0.88 : 1.0;
    // Rally ve Off-Road araçları bozuk/kaygan zeminde ekstra tutuş korur
    const offroadBonus =
      (surface === 'sand' || surface === 'mud' || surface === 'snow' || surface === 'ice') &&
      (spec.vehicleClass === 'RALLY' || spec.vehicleClass === 'OFF-ROAD')
        ? 1.18
        : 1.0;
    return Math.min(1.2, base * weatherPenalty * offroadBonus);
  }

  step(params: {
    state: VehicleRuntimeState;
    spec: VehicleSpec;
    input: InputState;
    sampler: TrackSplineSampler;
    driftResult: DriftStepResult;
    nitroThrust: number;
    nitroTopSpeedBonus: number;
    weather: WeatherType;
    performanceEqualized: boolean;
    raceActive: boolean;
    dt: number;
  }): PhysicsStepOutput {
    const {
      state,
      spec,
      input,
      sampler,
      driftResult,
      nitroThrust,
      nitroTopSpeedBonus,
      weather,
      performanceEqualized,
      raceActive,
    } = params;
    const dt = Math.min(0.05, params.dt);

    // Performans eşitleme açıksa araç istatistikleri adil rekabet bandına yaklaştırılır
    const maxSpeedBase = performanceEqualized ? 348 : spec.stats.maxSpeed;
    const accelStat = performanceEqualized ? 86 : spec.stats.acceleration;
    const brakeStat = performanceEqualized ? 85 : spec.stats.braking;
    const cornerStat = performanceEqualized ? 86 : spec.stats.cornering;
    const gripStat = performanceEqualized ? 86 : spec.stats.grip;
    const weightKg = performanceEqualized ? 1360 : spec.stats.weight;

    const road = sampler.queryRoadAt(state.splineT, state.lateralOffset);
    state.currentSurface = road.frame.surface;
    state.currentAcoustic = road.frame.acoustic;
    state.activeShortcutId = road.activeShortcut?.id ?? null;

    const surfProps = SURFACE_GRIP[state.currentSurface] ?? SURFACE_GRIP.asphalt;
    const gripCoef = this.getSurfaceGrip(state.currentSurface, weather, spec) * (0.72 + (gripStat / 100) * 0.4);

    if (!raceActive) {
      // Başlangıç çizgisinde motor devir kesici (Mükemmel Kalkış hazırlığı)
      const targetIdleRpm = 1150 + input.throttle * 5900;
      state.rpm += (targetIdleRpm - state.rpm) * Math.min(1, dt * 9);
      state.speedMs = 0;
      state.speedKmh = 0;
      return {
        longitudinalAccelG: 0,
        lateralAccelG: 0,
        rampSlopePitch: road.rampSlopePitch,
        landingImpactVy: 0,
        surfaceBumpiness: 0,
        hitNitroPad: false,
        wallCollisionImpact: 0,
        landingQuality: 'none',
      };
    }

    const prevSpeedMs = state.speedMs;

    // 1. KADEMELİ HIZLANMA & FRENLEME
    const shortcutMult = road.activeShortcut?.speedMultiplier ?? 1.0;
    const perfectLaunchBonus = state.perfectStartBonusTimer > 0 ? 1.24 : 1.0;
    if (state.perfectStartBonusTimer > 0) {
      state.perfectStartBonusTimer = Math.max(0, state.perfectStartBonusTimer - dt);
    }

    const effectiveMaxKmh =
      (maxSpeedBase + nitroTopSpeedBonus) *
      shortcutMult *
      (1 / Math.sqrt(Math.max(0.88, surfProps.drag)));
    const effectiveMaxMs = effectiveMaxKmh / 3.6;

    const speedRatio = Math.max(0, Math.min(1.15, Math.abs(state.speedMs) / Math.max(25, effectiveMaxMs)));

    // Düşük hızda yüksek tork, yüksek hızda kademeli azalan ivme eğrisi
    const torqueCurve = Math.max(0.14, 1.18 - Math.pow(speedRatio, 1.45) * 1.02);
    const massFactor = 1420 / Math.max(950, weightKg);
    const baseEngineAccel = (14.5 + (accelStat / 100) * 17.5) * Math.pow(massFactor, 0.32);

    let forwardAccel = 0;
    if (!state.airborne) {
      if (input.throttle > 0.02 && state.speedMs >= -1.5) {
        forwardAccel +=
          input.throttle *
          baseEngineAccel *
          torqueCurve *
          nitroThrust *
          perfectLaunchBonus *
          Math.min(1.06, gripCoef + 0.18);
      }

      if (input.brake > 0.02) {
        if (state.speedMs > 1.2) {
          // İleri giderken güçlü fren
          const brakeDecel = (24 + (brakeStat / 100) * 22) * Math.min(1.05, gripCoef + 0.15);
          forwardAccel -= input.brake * brakeDecel;
        } else {
          // Durduktan sonra geri vites (maks -55 km/s)
          forwardAccel -= input.brake * 12;
        }
      }

      // El freni ve aerodinamik sürüklenme
      if (input.handbrake && state.speedMs > 2) {
        forwardAccel -= 9.5;
      }
      const rollingAndAeroDrag = (0.35 + speedRatio * speedRatio * 5.2) * surfProps.drag;
      if (Math.abs(state.speedMs) > 0.2) {
        forwardAccel -= Math.sign(state.speedMs) * rollingAndAeroDrag;
      } else if (input.throttle < 0.02 && input.brake < 0.02) {
        state.speedMs = 0;
      }

      // Yokuş/eğim etkisi
      forwardAccel -= Math.sin(road.rampSlopePitch) * 9.81 * 0.42;
    } else {
      // Havadayken momentum korunur, yalnızca çok hafif hava sürtünmesi uygulanır
      forwardAccel -= state.speedMs * 0.035;
    }

    state.speedMs = THREE.MathUtils.clamp(
      state.speedMs + forwardAccel * dt,
      -16,
      effectiveMaxMs * 1.08
    );
    state.speedKmh = Math.abs(state.speedMs) * 3.6;
    if (state.speedKmh > state.topSpeedKmh) {
      state.topSpeedKmh = state.speedKmh;
    }

    // 2. OTOMATİK VİTES & DEVİR (RPM) SİSTEMİ
    this.updateTransmission(state, effectiveMaxKmh, input.throttle, dt);

    // 3. HIZA DUYARLI DİREKSİYON
    // 50 km/s hızda keskin dönüş, 300+ km/s hızda ağırbaşlı ve kontrollü dönüş
    const speedKmh = state.speedKmh;
    const highSpeedDamping = 1 / (1 + Math.pow(speedKmh / 185, 1.32));
    const baseTurnRate = (1.12 + (cornerStat / 100) * 0.92) * (0.42 + 0.58 * highSpeedDamping);

    let yawDelta = 0;
    if (!state.airborne) {
      const moveFactor = THREE.MathUtils.clamp(Math.abs(state.speedMs) / 7, 0, 1) * (state.speedMs >= 0 ? 1 : -1);
      yawDelta =
        -input.steer *
        baseTurnRate *
        driftResult.turnRateBoost *
        Math.min(1.08, gripCoef * driftResult.lateralGripMultiplier + 0.25) *
        moveFactor *
        dt;
      state.yaw += yawDelta;

      // Aracı çok yumuşak biçimde yol koridoru akışıyla uyumlu tut (arcade akıcılık yardımı, oyuncu kontrolünü ezmez)
      const trackYaw = Math.atan2(road.frame.tangent.x, road.frame.tangent.z);
      let angleDiff = trackYaw - state.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      if (Math.abs(input.steer) < 0.12 && !state.isDrifting && Math.abs(angleDiff) < 0.45 && state.speedKmh > 40) {
        state.yaw += angleDiff * Math.min(1, dt * 1.45);
      }
    } else {
      // Havadayken çok küçük miktarda yön düzeltmesi yapılabilir, ancak 360° dönülemez!
      state.yaw += -input.steer * 0.34 * dt;
      state.pitch = THREE.MathUtils.clamp(
        state.pitch + (input.brake * 0.35 - input.throttle * 0.28) * dt,
        -0.48,
        0.52
      );
    }

    // 4. 3B HAREKET, WALL-RIDE VE HAVADA FİZİK
    const travelYaw = state.yaw - state.driftAngle * 0.38;
    const dirX = Math.sin(travelYaw);
    const dirZ = Math.cos(travelYaw);

    state.vx = dirX * state.speedMs;
    state.vz = dirZ * state.speedMs;

    // Dünya koordinatı ilerlemesi (gerçek pist ölçeğine göre normalize)
    const worldSpeedScale = 1 / Math.max(0.45, sampler.worldToMetersScale);
    state.x += state.vx * worldSpeedScale * dt;
    state.z += state.vz * worldSpeedScale * dt;

    // Yeni spline projeksiyonu
    const nextT = sampler.findClosestT(new THREE.Vector3(state.x, state.y, state.z), state.splineT);
    const nextRoad = sampler.queryRoadAt(nextT, state.lateralOffset);

    const relVec = new THREE.Vector3(
      state.x - nextRoad.frame.position.x,
      state.y - nextRoad.frame.position.y,
      state.z - nextRoad.frame.position.z
    );
    state.lateralOffset = relVec.dot(nextRoad.frame.binormal);
    state.splineT = nextT;

    // Wall-ride (Eğimli yüzey sürüşü) kontrolü
    const isOnWallZone =
      Math.abs(nextRoad.frame.bankRad) > 0.35 || nextRoad.activeRamp?.kind === 'wall_ride';
    state.wallRiding = isOnWallZone && !state.airborne && state.speedKmh > 135;

    // Dikey fizik: rampa fırlatma ve yerçekimi
    let landingImpactVy = 0;
    let landingQuality: 'none' | 'perfect' | 'good' | 'rough' = 'none';
    const gravity = 24.5 * sampler.spec.gravityScale;
    const prevRoadY = state.roadSurfaceY;
    state.roadSurfaceY = nextRoad.roadHeightY;

    if (!state.airborne) {
      // Rampadan çıkış anı kontrolü: yol aniden aşağı düşerse araç momentumuyla havalanır!
      const expectedClimbRate = Math.tan(road.rampSlopePitch) * state.speedMs * worldSpeedScale;
      const roadDropRate = (state.roadSurfaceY - prevRoadY) / Math.max(0.008, dt);

      if (
        (road.activeRamp &&
          road.activeRamp.kind !== 'wall_ride' &&
          road.activeRamp.kind !== 'spiral' &&
          !nextRoad.activeRamp &&
          state.speedKmh > 95) ||
        (expectedClimbRate - roadDropRate > 16 && state.speedKmh > 120)
      ) {
        state.airborne = true;
        state.airTime = 0;
        const rampBoost = road.activeRamp ? 5.5 + road.activeRamp.heightBoost * 0.62 : 7.5;
        state.vy = Math.max(6.5, rampBoost * (0.65 + Math.min(0.65, state.speedKmh / 340)));
        state.y = state.roadSurfaceY + 0.25;
        state.pitch = Math.min(0.38, Math.max(0.1, road.rampSlopePitch));
      } else {
        state.y = state.roadSurfaceY;
        state.vy = 0;
        state.pitch += (nextRoad.rampSlopePitch - state.pitch) * Math.min(1, dt * 10);
        state.bankAngle += (nextRoad.frame.bankRad - state.bankAngle) * Math.min(1, dt * 9);
      }
    } else {
      state.airTime += dt;
      state.vy -= gravity * dt;
      state.y += state.vy * dt;
      // Aracın burnu havada ağırlığıyla hafifçe aşağı süzülür
      state.pitch -= 0.19 * dt;
      state.bankAngle *= Math.max(0, 1 - dt * 2.5);

      if (state.y <= state.roadSurfaceY) {
        // YERE İNİŞ! İniş açısı değerlendirmesi
        landingImpactVy = state.vy;
        state.y = state.roadSurfaceY;
        state.vy = 0;
        state.airborne = false;

        const pitchMismatch = Math.abs(state.pitch - nextRoad.rampSlopePitch);
        const yawTrack = Math.atan2(nextRoad.frame.tangent.x, nextRoad.frame.tangent.z);
        let yawMismatch = Math.abs(yawTrack - state.yaw);
        while (yawMismatch > Math.PI) yawMismatch = Math.abs(yawMismatch - Math.PI * 2);

        if (pitchMismatch < 0.18 && yawMismatch < 0.26 && state.airTime > 0.45) {
          // Mükemmel iniş: hız korunur ve ufak ivme kazanılır!
          landingQuality = 'perfect';
          state.speedMs = Math.min(effectiveMaxMs * 1.05, state.speedMs * 1.03);
        } else if (pitchMismatch < 0.34 && yawMismatch < 0.55) {
          landingQuality = 'good';
        } else {
          // Kötü iniş: hız kaybedilir ve süspansiyon sarsılır
          landingQuality = 'rough';
          state.speedMs *= 0.82;
          state.damage.hoodShakeTimer = 0.55;
        }
        state.airTime = 0;
      }
    }

    // 4.5 BİYOMA ÖZGÜ FİZİKSEL TEHLİKE ETKİLEŞİMLERİ (Kum Fırtınası Rüzgârı, Su Kızaklaması, Çöken Yol, Tren/Trafik)
    for (const hz of sampler.spec.hazards) {
      const dT = Math.min(Math.abs(state.splineT - hz.t), 1 - Math.abs(state.splineT - hz.t));
      if (dT < 0.018 && !state.airborne) {
        if (hz.kind === 'sandstorm_gust') {
          // Çöl ve Fırtına Adası yan rüzgâr itişi!
          const gust = Math.sin(performance.now() * 0.0022) * (hz.amplitude * 0.28) * dt;
          state.x += nextRoad.frame.binormal.x * gust;
          state.z += nextRoad.frame.binormal.z * gust;
        } else if (hz.kind === 'water_splash' && state.speedKmh > 120) {
          // Derin su birikintisinde kızaklama (aquaplaning) yavaşlaması
          state.speedMs *= Math.max(0.92, 1 - 0.35 * dt);
        } else if (hz.kind === 'collapsing_road') {
          // Çöken bazalt/viyadük sarsıntısı
          state.roadSurfaceY -= Math.abs(Math.sin(performance.now() * 0.003)) * 0.85;
        } else if ((hz.kind === 'moving_train' || hz.kind === 'traffic_drone') && dT < 0.0055 && state.respawnGhostTimer <= 0) {
          const hazardLat =
            hz.kind === 'moving_train'
              ? Math.sin((performance.now() / 1000) * hz.speed) * hz.amplitude
              : 3.8;
          if (Math.abs(state.lateralOffset - hazardLat) < (hz.kind === 'moving_train' ? 4.2 : 2.3)) {
            state.speedMs *= 0.58;
            state.lateralOffset += (state.lateralOffset >= hazardLat ? 1 : -1) * 3.2;
            this.applyCosmeticDamage(state, 0.65, state.lateralOffset >= 0 ? 'left' : 'right');
          }
        }
      }
    }

    // 5. DUVAR / BARİYER ÇARPIŞMA SİSTEMİ (Oyuncuyu yarış dışı bırakmaz, kıvılcım ve hız kaybı uygular)
    let wallCollisionImpact = 0;
    const maxLat = nextRoad.effectiveHalfWidth - spec.bodyWidth * 0.48;
    const hasSafetyWall =
      sampler.spec.biome !== 'sky_platforms' || Math.abs(nextRoad.frame.bankRad) < 0.25;

    if (Math.abs(state.lateralOffset) > maxLat) {
      if (hasSafetyWall && Math.abs(state.lateralOffset) < maxLat + 7.5) {
        const sign = Math.sign(state.lateralOffset);
        const penetration = Math.abs(state.lateralOffset) - maxLat;
        state.lateralOffset = sign * maxLat;

        // Dünya pozisyonunu duvar içine girmeyecek şekilde düzelt
        const corrected = nextRoad.frame.position
          .clone()
          .addScaledVector(nextRoad.frame.binormal, state.lateralOffset);
        state.x = corrected.x;
        state.z = corrected.z;

        // Yol teğetine doğru yumuşak sekme açısı
        const trackYaw = Math.atan2(nextRoad.frame.tangent.x, nextRoad.frame.tangent.z);
        let diff = trackYaw - state.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        state.yaw += diff * 0.45;

        wallCollisionImpact = Math.min(1, (penetration * 0.4 + 0.25) * (state.speedKmh / 220));
        state.speedMs *= Math.max(0.76, 1 - wallCollisionImpact * 0.2);
        state.cleanDriveTimer = 0;
        this.applyCosmeticDamage(state, wallCollisionImpact, sign < 0 ? 'left' : 'right');
      } else {
        // Bariyersiz uçurumdan düşme -> CheckpointManager 2.2sn sonra güvenli noktaya koyar
        state.outOfBoundsTimer += dt;
      }
    } else {
      state.outOfBoundsTimer = 0;
      if (!state.airborne) {
        state.lastSafeT = state.splineT;
      }
      if (state.speedKmh > 180) {
        state.cleanDriveTimer += dt;
        if (state.cleanDriveTimer >= 8) {
          state.cleanSections += 1;
          state.cleanDriveTimer = 0;
        }
      }
    }

    // Zemin kirliliği (çamur, kum, kar sürüşünde kademeli görsel kirlenme)
    if (!state.airborne && state.speedKmh > 40) {
      if (state.currentSurface === 'mud' || state.currentSurface === 'sand') {
        state.damage.dirtiness = Math.min(0.85, state.damage.dirtiness + dt * 0.025);
      } else if (weather === 'rain' || state.currentSurface === 'wet_asphalt') {
        state.damage.dirtiness = Math.max(0, state.damage.dirtiness - dt * 0.015);
      }
    }
    if (state.damage.hoodShakeTimer > 0) {
      state.damage.hoodShakeTimer = Math.max(0, state.damage.hoodShakeTimer - dt);
    }

    const longitudinalAccelG = THREE.MathUtils.clamp((state.speedMs - prevSpeedMs) / Math.max(0.008, dt) / 9.81, -1.6, 1.6);
    const lateralAccelG = THREE.MathUtils.clamp((yawDelta / Math.max(0.008, dt)) * state.speedMs / 9.81, -1.8, 1.8);

    return {
      longitudinalAccelG,
      lateralAccelG,
      rampSlopePitch: nextRoad.rampSlopePitch,
      landingImpactVy,
      surfaceBumpiness: surfProps.bump,
      hitNitroPad: nextRoad.hitNitroPad,
      wallCollisionImpact,
      landingQuality,
    };
  }

  /**
   * İki araç arası fiziksel çarpışma (respawn koruması aktif araçları yoksayar).
   */
  resolveCarToCarCollisions(cars: VehicleRuntimeState[], collisionsEnabled: boolean): Array<{
    aId: string;
    bId: string;
    x: number;
    y: number;
    z: number;
    intensity: number;
  }> {
    const hits: Array<{ aId: string; bId: string; x: number; y: number; z: number; intensity: number }> = [];
    if (!collisionsEnabled) return hits;

    const minDist = 3.1;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.eliminated || a.respawnGhostTimer > 0) continue;

      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (b.eliminated || b.respawnGhostTimer > 0) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dy = Math.abs(b.y - a.y);
        if (dy > 2.4) continue;

        const distSq = dx * dx + dz * dz;
        if (distSq > 0.0001 && distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.52;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const relVx = a.vx - b.vx;
          const relVz = a.vz - b.vz;
          const closingSpeed = relVx * nx + relVz * nz;

          if (closingSpeed > -2) {
            const intensity = Math.min(1, Math.max(0.2, Math.abs(closingSpeed) / 28));
            a.speedMs *= 1 - intensity * 0.07;
            b.speedMs *= 1 - intensity * 0.07;
            a.lateralOffset -= overlap * 0.6;
            b.lateralOffset += overlap * 0.6;
            this.applyCosmeticDamage(a, intensity * 0.6, 'left');
            this.applyCosmeticDamage(b, intensity * 0.6, 'right');

            hits.push({
              aId: a.id,
              bId: b.id,
              x: (a.x + b.x) * 0.5,
              y: (a.y + b.y) * 0.5 + 0.6,
              z: (a.z + b.z) * 0.5,
              intensity,
            });
          }
        }
      }
    }
    return hits;
  }

  private applyCosmeticDamage(
    state: VehicleRuntimeState,
    impact: number,
    side: 'left' | 'right'
  ): void {
    if (impact < 0.25) return;
    state.damage.scratches = Math.min(1, state.damage.scratches + impact * 0.18);
    state.damage.dentLevel = Math.min(1, state.damage.dentLevel + impact * 0.12);
    state.damage.hoodShakeTimer = Math.max(state.damage.hoodShakeTimer, Math.min(0.75, impact * 0.7));
    if (impact > 0.72 && state.damage.dentLevel > 0.55) {
      if (side === 'left') state.damage.leftHeadlightBroken = true;
      else state.damage.rightHeadlightBroken = true;
    }
  }

  private updateTransmission(
    state: VehicleRuntimeState,
    maxSpeedKmh: number,
    throttle: number,
    dt: number
  ): void {
    if (state.shiftTimer > 0) {
      state.shiftTimer = Math.max(0, state.shiftTimer - dt);
    }

    const gearThresholds = [0, 58, 108, 162, 218, 274, 332, maxSpeedKmh + 40];
    let targetGear = 1;
    for (let g = 1; g <= 7; g++) {
      if (state.speedKmh > gearThresholds[g] * 0.92) {
        targetGear = Math.min(7, g + 1);
      }
    }

    if (targetGear !== state.gear && state.shiftTimer <= 0) {
      if (targetGear > state.gear) {
        // Vites büyütmede motor devri anlık düşer ve tekrar yükselir
        state.rpm = Math.max(2600, state.rpm * 0.68);
        state.shiftTimer = 0.18;
      }
      state.gear = targetGear;
    }

    const lowBound = gearThresholds[state.gear - 1] * 0.72;
    const highBound = Math.max(lowBound + 35, gearThresholds[state.gear]);
    const gearProgress = THREE.MathUtils.clamp((state.speedKmh - lowBound) / (highBound - lowBound), 0, 1);
    const ratioBoost = GEAR_RATIOS[state.gear] ? 0.12 : 0;

    const targetRpm =
      state.shiftTimer > 0
        ? state.rpm
        : 1150 + gearProgress * (7100 + throttle * 750) + (state.isNitroActive ? 420 : 0) + ratioBoost;

    state.rpm += (THREE.MathUtils.clamp(targetRpm, 950, 9000) - state.rpm) * Math.min(1, dt * 11);
  }
}
