import type { InputState, VehicleRuntimeState, VehicleSpec } from '../types';

export interface NitroStepContext {
  nitroEnabled: boolean;
  driftNitroGain: number;
  hitNitroPad: boolean;
  nearMissTriggered: boolean;
  cleanHighSpeedDriving: boolean;
  dt: number;
}

/**
 * NitroSystem — Stratejik 5 kaynaklı nitro dolumu (Drift, Havada Hareket, Yakın Sollama,
 * Pist Nitro Alanları, Temiz Sürüş) ve araç egzoz/kapasite parametrelerine göre nitro itişi.
 * Kozmetik nitro rengi gücü kesinlikle değiştirmez.
 */
export class NitroSystem {
  update(
    state: VehicleRuntimeState,
    spec: VehicleSpec,
    input: InputState,
    ctx: NitroStepContext
  ): { thrustMultiplier: number; topSpeedBonusKmh: number } {
    if (!ctx.nitroEnabled) {
      state.isNitroActive = false;
      return { thrustMultiplier: 1, topSpeedBonusKmh: 0 };
    }

    // Dolum kaynakları (0..100 ölçeğinde, aracın nitroCapacity parametresi tüketim süresini belirler)
    let gain = ctx.driftNitroGain;
    if (state.airborne && state.airTime > 0.15) {
      gain += 9.5 * ctx.dt; // Havada hareket
    }
    if (ctx.cleanHighSpeedDriving && !state.isNitroActive) {
      gain += 2.3 * ctx.dt; // Temiz yüksek hızlı sürüş
    }
    if (ctx.nearMissTriggered) {
      gain += 12; // Yakın sollama bonusu
    }
    if (ctx.hitNitroPad) {
      gain += 26; // Pist üzerindeki nitro şeridi
    }

    state.nitroAmount = Math.min(100, state.nitroAmount + gain);

    // Minimum %12 doluluk eşiği (kesik kesik titremeyi önler)
    const minToStart = state.isNitroActive ? 1.5 : 12;
    const canFire = input.nitro && state.nitroAmount >= minToStart && input.brake < 0.5;

    if (canFire) {
      state.isNitroActive = true;
      // Yüksek nitroCapacity daha uzun süre dayanır (örn. 120 kapasite -> ~5.5sn kesintisiz yanma)
      const burnRate = 2150 / Math.max(60, spec.stats.nitroCapacity);
      state.nitroAmount = Math.max(0, state.nitroAmount - burnRate * ctx.dt);
      if (state.nitroAmount <= 0.5) {
        state.isNitroActive = false;
      }

      const powerNorm = spec.stats.nitroPower / 100; // 0.72 .. 0.97
      return {
        thrustMultiplier: 1.34 + powerNorm * 0.34,
        topSpeedBonusKmh: 32 + powerNorm * 28,
      };
    }

    state.isNitroActive = false;
    return { thrustMultiplier: 1, topSpeedBonusKmh: 0 };
  }
}
