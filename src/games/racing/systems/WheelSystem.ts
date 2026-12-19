import type { InputState, SurfaceType, VehicleRuntimeState, VehicleSpec } from '../types';

export interface WheelParticleEvent {
  wheelIndex: 0 | 1 | 2 | 3;
  kind: 'tire_smoke' | 'mud' | 'sand' | 'snow' | 'water_spray';
  intensity: number; // 0..1
}

/**
 * WheelSystem — Gerçek hız tabanlı jant dönüşü, ön tekerlek direksiyon ve drift kontra açısı,
 * ani fren tekerlek kilitlenmesi, uzun sert frende kızaran fren diskleri ve zemine göre parçacık üretimi.
 */
export class WheelSystem {
  update(
    state: VehicleRuntimeState,
    spec: VehicleSpec,
    input: InputState,
    isWetWeather: boolean,
    dt: number
  ): WheelParticleEvent[] {
    const events: WheelParticleEvent[] = [];
    const maxSteerRad = 0.52;

    // Drift sırasında ön tekerlekler kayma yönüne kontra açı alır
    const driftCounterSteer = state.isDrifting ? -state.driftAngle * 0.55 : 0;
    const frontSteer = Math.max(
      -0.62,
      Math.min(0.62, input.steer * maxSteerRad + driftCounterSteer)
    );

    const hardBraking = input.brake > 0.75 && state.speedKmh > 65;
    const rearLocked = input.handbrake && state.speedKmh > 40;

    for (let i = 0; i < 4; i++) {
      const w = state.wheels[i];
      const isFront = i === 0 || i === 1;
      w.surface = state.currentSurface;
      w.steerAngle = isFront ? frontSteer : 0;

      // Ani sert frende veya el freninde kilitlenme animasyonu
      w.locked = (!isFront && rearLocked) || (hardBraking && input.brake > 0.92 && state.speedKmh < 120);

      if (!w.locked) {
        // Driftte arka tekerlekler patinajla daha hızlı döner
        const wheelSpinBoost = !isFront && state.isDrifting && input.throttle > 0.3 ? 1.38 : 1.0;
        const angularVel = (state.speedMs / Math.max(0.24, spec.wheelRadius)) * wheelSpinBoost;
        w.spinAngle = (w.spinAngle + angularVel * dt) % (Math.PI * 200);
      }

      // Fren diski ısınması: uzun sert frende kızarır, yüksek hız hava akışıyla soğur
      if (input.brake > 0.35 && state.speedKmh > 50) {
        const heatGain = input.brake * (state.speedKmh / 260) * (isFront ? 0.44 : 0.28) * dt;
        w.brakeDiscHeat = Math.min(1, w.brakeDiscHeat + heatGain);
      } else {
        const airflowCool = (0.12 + (state.speedKmh / 350) * 0.26) * dt;
        w.brakeDiscHeat = Math.max(0, w.brakeDiscHeat - airflowCool);
      }

      // Kayma / patinaj şiddeti
      const slip =
        state.airborne
          ? 0
          : state.isDrifting
            ? Math.min(1, 0.45 + Math.abs(state.driftAngle) * 1.1)
            : w.locked
              ? 0.85
              : 0;
      w.slipIntensity = slip;

      if (!state.airborne && state.speedKmh > 25) {
        const surf: SurfaceType = state.currentSurface;
        const speedNorm = Math.min(1, state.speedKmh / 180);

        if (slip > 0.32 && (surf === 'asphalt' || surf === 'magnetic' || surf === 'cobblestone')) {
          events.push({ wheelIndex: i as 0 | 1 | 2 | 3, kind: 'tire_smoke', intensity: slip });
        }
        if (surf === 'mud') {
          events.push({ wheelIndex: i as 0 | 1 | 2 | 3, kind: 'mud', intensity: Math.max(0.35, speedNorm) });
        } else if (surf === 'sand' || surf === 'lunar') {
          events.push({ wheelIndex: i as 0 | 1 | 2 | 3, kind: 'sand', intensity: Math.max(0.3, speedNorm) });
        } else if (surf === 'snow' || surf === 'ice') {
          events.push({ wheelIndex: i as 0 | 1 | 2 | 3, kind: 'snow', intensity: Math.max(0.3, speedNorm) });
        } else if (surf === 'wet_asphalt' || isWetWeather) {
          events.push({ wheelIndex: i as 0 | 1 | 2 | 3, kind: 'water_spray', intensity: speedNorm * 0.9 });
        }
      }
    }

    return events;
  }
}
