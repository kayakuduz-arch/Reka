import type { VehicleRuntimeState, VehicleSpec } from '../types';

export interface SuspensionStepInput {
  dt: number;
  longitudinalAccelG: number; // + hızlanma, - frenleme
  lateralAccelG: number; // + sağa savrulma, - sola savrulma
  rampSlopePitch: number; // radyan
  landingImpactVy: number; // yere iniş anındaki dikey hız darbesi (m/s)
  surfaceBumpiness: number; // 0..1 (kum/çamur/taş yolda mikro süspansiyon çalışması)
  timeSec: number;
}

/**
 * SuspensionSystem — Her tekerlek için (FL, FR, RL, RR) ayrı yay-amortisör hesabı,
 * hızlanma/frenleme/viraj ağırlık aktarımı, rampa girişi ön sıkışma ve iniş darbe sönümlemesi.
 */
export class SuspensionSystem {
  private heaveVel = 0;
  private pitchVel = 0;
  private rollVel = 0;

  update(state: VehicleRuntimeState, spec: VehicleSpec, input: SuspensionStepInput): void {
    const dt = Math.min(0.05, input.dt);
    const stiffness = spec.suspensionStiffness; // 20..46
    const damping = Math.sqrt(stiffness) * 2.15;

    // İniş darbesi varsa amortisörlere dikey enerji yükle
    if (input.landingImpactVy < -1.5) {
      const impact = Math.min(1.1, Math.abs(input.landingImpactVy) * 0.055);
      this.heaveVel -= impact * 2.6;
      this.pitchVel += impact * 0.85;
      for (const w of state.wheels) {
        w.compressionVelocity += impact * 3.1;
      }
    }

    if (state.airborne) {
      // Havadayken tekerlekler sarkar (droop), şasi dengelenir
      for (const w of state.wheels) {
        w.grounded = false;
        w.compression += (0.08 - w.compression) * Math.min(1, dt * 6);
        w.compressionVelocity *= 0.85;
      }
      state.chassisHeave += (0 - state.chassisHeave) * Math.min(1, dt * 4);
      return;
    }

    // Ağırlık aktarımı hedefleri (abartısız, doğal fiziksel tepki)
    // Hızlanınca ön hafif yükselir (-pitch), fren yapınca ön sıkışır (+pitch nose dive)
    const targetPitch =
      -input.longitudinalAccelG * 0.036 - input.rampSlopePitch * 0.22;
    // Virajda gövde dışa hafif yatar
    const targetRoll = input.lateralAccelG * 0.052 * (1.12 - spec.stats.balance / 220);

    // Yay-amortisör şasi salınımı
    const pitchForce = (targetPitch - state.chassisPitch) * stiffness * 0.9 - this.pitchVel * damping * 0.8;
    this.pitchVel += pitchForce * dt;
    state.chassisPitch = Math.max(-0.11, Math.min(0.11, state.chassisPitch + this.pitchVel * dt));

    const rollForce = (targetRoll - state.chassisRoll) * stiffness * 0.95 - this.rollVel * damping * 0.85;
    this.rollVel += rollForce * dt;
    state.chassisRoll = Math.max(-0.14, Math.min(0.14, state.chassisRoll + this.rollVel * dt));

    const heaveForce = -state.chassisHeave * stiffness * 1.15 - this.heaveVel * damping * 0.78;
    this.heaveVel += heaveForce * dt;
    state.chassisHeave = Math.max(-spec.suspensionTravel * 0.85, Math.min(spec.suspensionTravel * 0.65, state.chassisHeave + this.heaveVel * dt));

    // 4 Tekerlek bağımsız süspansiyon sıkışması
    const speedFactor = Math.min(1, state.speedKmh / 140);
    for (let i = 0; i < 4; i++) {
      const w = state.wheels[i];
      w.grounded = true;
      const isFront = i === 0 || i === 1;
      const isLeft = i === 0 || i === 2;

      const pitchLoad = isFront ? state.chassisPitch * 2.4 : -state.chassisPitch * 2.2;
      const rollLoad = isLeft ? state.chassisRoll * 2.1 : -state.chassisRoll * 2.1;
      const rampEntryLoad = isFront && input.rampSlopePitch > 0.04 ? input.rampSlopePitch * 1.35 : 0;
      const surfaceRipple =
        input.surfaceBumpiness *
        speedFactor *
        0.16 *
        Math.sin(input.timeSec * (19 + i * 3.7) + i * 1.9);

      const targetComp = Math.max(
        0.05,
        Math.min(0.98, 0.36 + pitchLoad + rollLoad + rampEntryLoad - state.chassisHeave * 1.5 + surfaceRipple)
      );

      const wf = (targetComp - w.compression) * (stiffness * 1.4) - w.compressionVelocity * damping;
      w.compressionVelocity += wf * dt;
      w.compression = Math.max(0.02, Math.min(1.0, w.compression + w.compressionVelocity * dt));
    }
  }
}
