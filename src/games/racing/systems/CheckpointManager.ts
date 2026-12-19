import type { VehicleController } from './VehicleController';
import type { TrackSplineSampler } from './TrackSplineSampler';

/**
 * CheckpointManager — Görünmez sıralı checkpoint sistemi:
 * - Oyuncunun pisti kesmesini engeller (checkpoint kaçırılırsa tur sayılmaz / son güvenli noktaya yönlendirilir).
 * - Pistten düşen aracı 2.2 saniye sonra son güvenli checkpoint'e uygun hızla ve 1.2sn hayalet korumasıyla yerleştirir.
 */
export class CheckpointManager {
  readonly checkpointCount = 20;

  update(
    controller: VehicleController,
    sampler: TrackSplineSampler
  ): { passedNewCheckpoint: boolean; completedLap: boolean; triggeredReset: boolean } {
    const s = controller.state;
    if (s.finished || s.eliminated) {
      return { passedNewCheckpoint: false, completedLap: false, triggeredReset: false };
    }

    // Pistten düşme kontrolü (2.2sn sonra otomatik güvenli reset)
    if (s.outOfBoundsTimer >= 2.2 || s.y < s.roadSurfaceY - 28) {
      controller.respawnAtSafeCheckpoint(sampler);
      return { passedNewCheckpoint: false, completedLap: false, triggeredReset: true };
    }

    const sectorFloat = s.splineT * this.checkpointCount;
    const currentSector = Math.floor(sectorFloat) % this.checkpointCount;
    const expectedNext = (s.currentCheckpoint + 1) % this.checkpointCount;

    let passedNewCheckpoint = false;
    let completedLap = false;

    // Sıralı geçiş (kestirmelerde en fazla +2 sektör toleransı, pisti boydan boya kesme engelli!)
    const sectorDelta =
      (currentSector - s.currentCheckpoint + this.checkpointCount) % this.checkpointCount;

    if (sectorDelta >= 1 && sectorDelta <= 2) {
      const prevCp = s.currentCheckpoint;
      s.currentCheckpoint = currentSector;
      s.lastSafeT = currentSector / this.checkpointCount;
      passedNewCheckpoint = true;

      // Bitiş çizgisi geçişi (son checkpoint'lerden 0/1 sektörüne geçiş)
      if (prevCp >= this.checkpointCount - 3 && currentSector <= 1) {
        completedLap = true;
      }

      // Checkpoint Race modunda her checkpoint ek süre kazandırır
      s.checkpointTimeLeftSec = Math.min(60, s.checkpointTimeLeftSec + 6.5);
    } else if (sectorDelta > 5 && sectorDelta < this.checkpointCount - 3) {
      // İmkansız pist kesme tespit edildi -> son geçerli checkpoint'e geri al
      s.lastSafeT = expectedNext === 0 ? 0.95 : s.currentCheckpoint / this.checkpointCount;
      controller.respawnAtSafeCheckpoint(sampler);
      return { passedNewCheckpoint: false, completedLap: false, triggeredReset: true };
    }

    // Kesintisiz ilerleme skoru: geçerli checkpoint + sektör içi ilerleme oranı
    const validBaseProgress = s.currentCheckpoint / this.checkpointCount;
    const subSector = (sectorFloat - Math.floor(sectorFloat)) / this.checkpointCount;
    const clampedSplineProgress =
      sectorDelta <= 2 ? s.splineT : validBaseProgress + subSector * 0.5;
    s.totalProgress = Math.max(s.totalProgress, s.currentLap - 1 + clampedSplineProgress);

    return { passedNewCheckpoint, completedLap, triggeredReset: false };
  }
}
