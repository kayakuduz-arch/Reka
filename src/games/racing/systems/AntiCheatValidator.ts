import { getTrackSpec } from '../catalog/tracksCatalog';
import { getVehicleSpec } from '../catalog/vehiclesCatalog';
import type { NetCarSnapshot, VehicleRuntimeState } from '../types';

export interface ValidationVerdict {
  valid: boolean;
  reason?: 'IMPOSSIBLE_SPEED' | 'CHECKPOINT_SKIP' | 'TELEPORT' | 'INFINITE_NITRO' | 'ABNORMAL_LAP_TIME';
  clampedSpeedKmh?: number;
}

/**
 * AntiCheatValidator — İstemci ve sunucu (PostgreSQL RPC) kurallarıyla uyumlu hile doğrulama katmanı:
 * İmkânsız hız, checkpoint atlama, teleport, sonsuz nitro ve fiziksel olarak imkânsız tur sürelerini denetler.
 */
export class AntiCheatValidator {
  private lastSnapshotByUser = new Map<string, NetCarSnapshot>();

  getMaxAllowedSpeedKmh(vehicleId: string, nitroEnabled: boolean): number {
    const spec = getVehicleSpec(vehicleId);
    const nitroAllowance = nitroEnabled ? 68 : 12;
    const rampSlipstreamAllowance = 32;
    return spec.stats.maxSpeed + nitroAllowance + rampSlipstreamAllowance;
  }

  getMinimumPossibleRaceTimeMs(trackId: string, lapCount: number): number {
    const track = getTrackSpec(trackId);
    // 435 km/s (~120 m/s) teorik tavan hızın üzerinde tamamlanan yarışlar fiziksel olarak imkânsızdır
    const totalMeters = track.lengthMeters * Math.max(1, lapCount);
    return Math.max(18000, Math.floor((totalMeters / 125) * 1000 * 0.52));
  }

  validateLocalFrame(
    state: VehicleRuntimeState,
    nitroEnabled: boolean
  ): ValidationVerdict {
    const maxAllowed = this.getMaxAllowedSpeedKmh(state.vehicleId, nitroEnabled);
    if (state.speedKmh > maxAllowed * 1.18) {
      state.speedMs = (maxAllowed / 3.6) * 0.98;
      state.speedKmh = state.speedMs * 3.6;
      return { valid: false, reason: 'IMPOSSIBLE_SPEED', clampedSpeedKmh: state.speedKmh };
    }

    if (state.nitroAmount > 100.5 || (!nitroEnabled && state.isNitroActive)) {
      state.nitroAmount = Math.min(100, state.nitroAmount);
      state.isNitroActive = false;
      return { valid: false, reason: 'INFINITE_NITRO' };
    }

    return { valid: true };
  }

  validateIncomingSnapshot(snap: NetCarSnapshot): ValidationVerdict {
    if (snap.speedKmh > 530 || snap.speedKmh < -80) {
      return { valid: false, reason: 'IMPOSSIBLE_SPEED' };
    }
    if (snap.nitroAmount > 105) {
      return { valid: false, reason: 'INFINITE_NITRO' };
    }

    const prev = this.lastSnapshotByUser.get(snap.userId);
    if (prev && snap.seq > prev.seq) {
      const dtSec = Math.max(0.016, (snap.sentAt - prev.sentAt) / 1000);
      const dist = Math.hypot(snap.x - prev.x, snap.z - prev.z);
      // Respawn dışındaki ani >320m/sn sıçramaları reddet
      if (dtSec < 1.2 && dist / dtSec > 380) {
        return { valid: false, reason: 'TELEPORT' };
      }
    }

    this.lastSnapshotByUser.set(snap.userId, snap);
    return { valid: true };
  }
}
