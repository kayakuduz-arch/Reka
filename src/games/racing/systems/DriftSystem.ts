import type { InputState, VehicleRuntimeState, VehicleSpec } from '../types';

export interface DriftStepResult {
  nitroGain: number;
  lateralGripMultiplier: number;
  turnRateBoost: number;
}

/**
 * DriftSystem — Gaz + Dönüş + El Freni kombinasyonuyla kontrollü drift başlatır,
 * kayma açısını dengeler ve uzun kontrollü driftlerde küçük miktarda nitro doldurur.
 */
export class DriftSystem {
  update(
    state: VehicleRuntimeState,
    spec: VehicleSpec,
    input: InputState,
    surfaceGrip: number,
    dt: number
  ): DriftStepResult {
    if (state.airborne) {
      state.driftAngle *= Math.max(0, 1 - dt * 2.5);
      if (Math.abs(state.driftAngle) < 0.04) {
        state.isDrifting = false;
      }
      return { nitroGain: 0, lateralGripMultiplier: 1, turnRateBoost: 1 };
    }

    const driftSkill = 0.65 + (spec.stats.drift / 100) * 0.55;
    const minDriftSpeedKmh = 52;
    const wantsInitiate =
      state.speedKmh >= minDriftSpeedKmh &&
      Math.abs(input.steer) > 0.22 &&
      (input.handbrake || (surfaceGrip < 0.72 && Math.abs(input.steer) > 0.72 && input.throttle > 0.5));

    if (!state.isDrifting && wantsInitiate) {
      state.isDrifting = true;
      state.driftDuration = 0;
      const dir = Math.sign(input.steer) || 1;
      state.driftAngle = dir * 0.18;
    }

    if (state.isDrifting) {
      const driftDir = Math.sign(state.driftAngle) || Math.sign(input.steer) || 1;
      const maxAngleRad = 0.66 * Math.min(1.12, driftSkill); // ~38-42 derece kontrollü tavan

      if (input.throttle > 0.15 && state.speedKmh > 42) {
        // Aynı yöne direksiyon açıyı derinleştirir, ters yöne (kontra) açıyı toparlar
        const steerInfluence = input.steer * 1.35 + (input.handbrake ? driftDir * 0.45 : 0);
        const targetAngle = Math.max(
          -maxAngleRad,
          Math.min(maxAngleRad, driftDir * 0.26 + steerInfluence * 0.36)
        );
        state.driftAngle += (targetAngle - state.driftAngle) * Math.min(1, dt * 5.8);
        state.driftDuration += dt;

        const dist = state.speedMs * dt;
        state.totalDriftMeters += dist;
        state.currentDriftPoints += Math.round(dist * Math.abs(state.driftAngle) * 18);

        // Uzun ve kontrollü drift küçük ama stratejik nitro avantajı sağlar
        const nitroRate = (4.2 + (spec.stats.drift / 100) * 4.4) * Math.min(1.3, 0.5 + state.driftDuration * 0.35);
        const canContinue =
          Math.abs(state.driftAngle) > 0.09 &&
          (input.handbrake || Math.abs(input.steer) > 0.16 || state.driftDuration < 0.45);

        if (!canContinue) {
          state.driftAngle *= Math.max(0, 1 - dt * 6.5);
          if (Math.abs(state.driftAngle) < 0.06) {
            state.isDrifting = false;
            state.driftAngle = 0;
            state.driftDuration = 0;
          }
        }

        return {
          nitroGain: nitroRate * dt,
          lateralGripMultiplier: 0.64 + (spec.stats.grip / 100) * 0.16,
          turnRateBoost: 1.26 + (spec.stats.drift / 100) * 0.22,
        };
      } else {
        // Hız çok düştüyse veya gaz tamamen bırakıldıysa drift yumuşakça sonlanır
        state.driftAngle *= Math.max(0, 1 - dt * 6.2);
        if (Math.abs(state.driftAngle) < 0.05) {
          state.isDrifting = false;
          state.driftAngle = 0;
          state.driftDuration = 0;
        }
      }
    } else {
      state.driftAngle *= Math.max(0, 1 - dt * 8);
    }

    return { nitroGain: 0, lateralGripMultiplier: 1, turnRateBoost: 1 };
  }
}
