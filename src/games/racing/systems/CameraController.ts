import * as THREE from 'three';
import type { CameraPreset, VehicleRuntimeState } from '../types';

const PRESET_CONFIG: Record<CameraPreset, { dist: number; height: number; baseFov: number }> = {
  close: { dist: 5.6, height: 2.05, baseFov: 64 },
  normal: { dist: 7.1, height: 2.55, baseFov: 67 },
  far: { dist: 9.0, height: 3.2, baseFov: 70 },
};

/**
 * CameraController — Yarış öncesi sinematik başlangıç geçişi + hız/fren/drift/nitro/vites
 * ve çarpışma dinamiklerine tepki veren üçüncü şahıs takip kamerası.
 */
export class CameraController {
  private preset: CameraPreset = 'normal';
  private currentPos = new THREE.Vector3(0, 5, -10);
  private currentLookAt = new THREE.Vector3();
  private smoothedYaw = 0;
  private currentFov = 67;
  private shakeTrauma = 0;
  private shiftKick = 0;
  private initialized = false;

  setPreset(preset: CameraPreset): void {
    this.preset = preset;
  }

  addTrauma(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  triggerGearShiftImpulse(): void {
    this.shiftKick = 0.32;
  }

  resetToVehicle(car: VehicleRuntimeState): void {
    const cfg = PRESET_CONFIG[this.preset];
    this.smoothedYaw = car.yaw;
    this.currentPos.set(
      car.x - Math.sin(car.yaw) * cfg.dist,
      car.y + cfg.height,
      car.z - Math.cos(car.yaw) * cfg.dist
    );
    this.currentLookAt.set(car.x, car.y + 1.1, car.z);
    this.initialized = true;
  }

  /**
   * Başlangıç çizgisi sinematik kamera geçişi (progress: 0..1 -> ardından araç arkasına kilitlenir).
   */
  updateCinematicIntro(
    camera: THREE.PerspectiveCamera,
    targetCar: VehicleRuntimeState,
    allCars: VehicleRuntimeState[],
    introProgress: number
  ): void {
    const cfg = PRESET_CONFIG[this.preset];
    const leadCar = allCars[0] ?? targetCar;

    const finalBehind = new THREE.Vector3(
      targetCar.x - Math.sin(targetCar.yaw) * cfg.dist,
      targetCar.y + cfg.height,
      targetCar.z - Math.cos(targetCar.yaw) * cfg.dist
    );

    if (introProgress < 0.72) {
      const u = introProgress / 0.72;
      const sweepAngle = targetCar.yaw + Math.PI * (0.82 - u * 0.75);
      const radius = 14 - u * 4.5;
      const cx = THREE.MathUtils.lerp(leadCar.x, targetCar.x, u);
      const cy = THREE.MathUtils.lerp(leadCar.y, targetCar.y, u);
      const cz = THREE.MathUtils.lerp(leadCar.z, targetCar.z, u);

      camera.position.set(
        cx + Math.sin(sweepAngle) * radius,
        cy + 4.4 - u * 1.4,
        cz + Math.cos(sweepAngle) * radius
      );
      camera.lookAt(cx, cy + 1.0, cz);
    } else {
      const blend = THREE.MathUtils.smoothstep(introProgress, 0.72, 1.0);
      camera.position.lerpVectors(camera.position, finalBehind, blend * 0.35 + 0.12);
      const look = new THREE.Vector3(
        targetCar.x + Math.sin(targetCar.yaw) * 6,
        targetCar.y + 1.2,
        targetCar.z + Math.cos(targetCar.yaw) * 6
      );
      camera.lookAt(look);
      this.currentPos.copy(camera.position);
      this.currentLookAt.copy(look);
      this.smoothedYaw = targetCar.yaw;
      this.initialized = true;
    }

    if (Math.abs(camera.fov - cfg.baseFov) > 0.2) {
      camera.fov = cfg.baseFov;
      camera.updateProjectionMatrix();
    }
  }

  updateChase(
    camera: THREE.PerspectiveCamera,
    car: VehicleRuntimeState,
    isBraking: boolean,
    timeSec: number,
    dt: number
  ): void {
    if (!this.initialized) {
      this.resetToVehicle(car);
    }

    const cfg = PRESET_CONFIG[this.preset];
    const speedNorm = Math.min(1.25, car.speedKmh / 320);

    // Drift sırasında kamera aracın burnunu değil gerçek hareket vektörünü takip eder
    const targetFollowYaw = car.yaw - car.driftAngle * 0.58;
    let yawDiff = targetFollowYaw - this.smoothedYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.smoothedYaw += yawDiff * Math.min(1, dt * (car.isDrifting ? 6.2 : 8.5));

    if (this.shiftKick > 0) {
      this.shiftKick = Math.max(0, this.shiftKick - dt * 2.2);
    }

    // Yüksek hızda ve nitroda biraz uzaklaşır; frende hafif yaklaşır
    const nitroOffset = car.isNitroActive ? 1.15 : 0;
    const brakePull = isBraking && car.speedKmh > 60 ? -0.65 : 0;
    const dynamicDist =
      cfg.dist + speedNorm * 1.35 + nitroOffset + brakePull + this.shiftKick * 0.45;
    const dynamicHeight = cfg.height + speedNorm * 0.32 + (car.airborne ? 0.55 : 0);

    const desiredPos = new THREE.Vector3(
      car.x - Math.sin(this.smoothedYaw) * dynamicDist,
      car.y + dynamicHeight,
      car.z - Math.cos(this.smoothedYaw) * dynamicDist
    );

    this.currentPos.lerp(desiredPos, Math.min(1, dt * 13.5));

    // Kamera sarsıntısı (çarpışma & çok yüksek hız mikro titreşimi)
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.3);
    }
    const shakeAmp = this.shakeTrauma * this.shakeTrauma * 0.42 + (car.isNitroActive ? 0.025 : 0);
    const shakeX = Math.sin(timeSec * 47) * shakeAmp;
    const shakeY = Math.cos(timeSec * 53) * shakeAmp * 0.75;

    camera.position.set(
      this.currentPos.x + shakeX,
      Math.max(car.roadSurfaceY + 1.0, this.currentPos.y + shakeY),
      this.currentPos.z
    );

    const lookAhead = 7.5 + speedNorm * 5.5;
    const desiredLook = new THREE.Vector3(
      car.x + Math.sin(this.smoothedYaw) * lookAhead,
      car.y + 1.15 + Math.sin(car.pitch) * 3.5,
      car.z + Math.cos(this.smoothedYaw) * lookAhead
    );
    this.currentLookAt.lerp(desiredLook, Math.min(1, dt * 16));
    camera.lookAt(this.currentLookAt);

    // Wall-ride ve virajlarda çok hafif ufuk yatışı
    camera.rotation.z += (-car.bankAngle * 0.32 - car.chassisRoll * 0.25) * 0.35;

    // Dinamik FOV (Yüksek hız + Nitro etkisi)
    const targetFov =
      cfg.baseFov +
      speedNorm * 11.5 +
      (car.isNitroActive ? 7.5 : 0) +
      (isBraking ? -2.2 : 0);
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 7.5);
    if (Math.abs(camera.fov - this.currentFov) > 0.08) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }
  }
}
