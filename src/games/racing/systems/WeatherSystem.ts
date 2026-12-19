import * as THREE from 'three';
import type { GraphicsQuality, VehicleRuntimeState, WeatherType } from '../types';
import type { WheelParticleEvent } from './WheelSystem';

interface PooledParticle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  colorHex: number;
}

/**
 * WeatherSystem — Dinamik hava durumu (Açık, Yağmur, Fırtına, Sis, Kar), şimşek çakmaları
 * ve Object-Pooling tabanlı yüksek performanslı tekerlek parçacıkları (lastik dumanı,
 * çamur, kum, kar, su püskürtme, çarpışma kıvılcımları ve asfalt lastik izleri).
 */
export class WeatherSystem {
  private group = new THREE.Group();
  private weather: WeatherType = 'clear';

  // Yağmur / Kar kamera çevresi parçacık sistemi
  private precipPoints: THREE.Points | null = null;
  private precipPositions: Float32Array | null = null;
  private precipCount = 0;

  // Havuzlanmış (Object-Pooled) 3B Duman/Kıvılcım/Çamur/Su Parçacıkları
  private poolSize = 220;
  private pool: PooledParticle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private tempColor = new THREE.Color();

  // Asfalt Lastik İzleri (Skidmarks) Havuzu
  private skidSize = 180;
  private skidCursor = 0;
  private skidMesh: THREE.InstancedMesh;

  private lightningTimer = 7;
  private dynamicWeatherTimer = 0;

  constructor(quality: GraphicsQuality = 'high') {
    this.poolSize = quality === 'low' ? 80 : quality === 'medium' ? 150 : 240;
    this.skidSize = quality === 'low' ? 80 : quality === 'medium' ? 140 : 220;

    const pGeo = new THREE.SphereGeometry(0.24, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.poolSize);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.poolSize; i++) {
      this.pool.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0.001,
        colorHex: 0xffffff,
      });
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, this.tempColor.setHex(0xffffff));
    }
    this.group.add(this.particleMesh);

    const skidGeo = new THREE.PlaneGeometry(0.34, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x090a0f,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.skidSize);
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.skidSize; i++) {
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(this.skidMesh);
  }

  mount(scene: THREE.Scene, weather: WeatherType, quality: GraphicsQuality): void {
    this.weather = weather;
    scene.add(this.group);
    this.rebuildPrecipitation(quality);
  }

  getEffectiveWeather(): WeatherType {
    return this.weather;
  }

  private rebuildPrecipitation(quality: GraphicsQuality): void {
    if (this.precipPoints) {
      this.group.remove(this.precipPoints);
      this.precipPoints.geometry.dispose();
      (this.precipPoints.material as THREE.Material).dispose();
      this.precipPoints = null;
    }

    if (this.weather !== 'rain' && this.weather !== 'storm' && this.weather !== 'snow') {
      return;
    }

    this.precipCount = quality === 'low' ? 350 : quality === 'medium' ? 700 : 1200;
    this.precipPositions = new Float32Array(this.precipCount * 3);
    for (let i = 0; i < this.precipCount; i++) {
      this.precipPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.precipPositions[i * 3 + 1] = Math.random() * 38;
      this.precipPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.precipPositions, 3));
    const isSnow = this.weather === 'snow';
    const mat = new THREE.PointsMaterial({
      color: isSnow ? 0xf8fafc : 0x93c5fd,
      size: isSnow ? 0.34 : 0.22,
      transparent: true,
      opacity: isSnow ? 0.82 : 0.58,
      depthWrite: false,
    });
    this.precipPoints = new THREE.Points(geo, mat);
    this.group.add(this.precipPoints);
  }

  emitWheelEvents(car: VehicleRuntimeState, events: WheelParticleEvent[]): void {
    if (events.length === 0) return;
    const cosY = Math.cos(car.yaw);
    const sinY = Math.sin(car.yaw);

    for (const ev of events) {
      if (Math.random() > 0.55) continue;
      const isLeft = ev.wheelIndex === 0 || ev.wheelIndex === 2;
      const isFront = ev.wheelIndex === 0 || ev.wheelIndex === 1;
      const lx = isLeft ? -0.9 : 0.9;
      const lz = isFront ? 1.35 : -1.35;

      const wx = car.x + lx * cosY + lz * sinY;
      const wz = car.z - lx * sinY + lz * cosY;

      const colorHex =
        ev.kind === 'mud'
          ? 0x78350f
          : ev.kind === 'sand'
            ? 0xd97706
            : ev.kind === 'snow'
              ? 0xf1f5f9
              : ev.kind === 'water_spray'
                ? 0xbae6fd
                : 0xe2e8f0;

      this.spawnParticle({
        x: wx,
        y: car.y + 0.22,
        z: wz,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.1 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 2.4,
        maxLife: ev.kind === 'tire_smoke' ? 0.65 : 0.42,
        scale: ev.kind === 'tire_smoke' ? 1.45 * ev.intensity : 0.95 * ev.intensity,
        colorHex,
      });

      // Drift sırasında arka tekerleklerden kalıcı asfalt lastik izi (skidmark) bırak
      if (ev.kind === 'tire_smoke' && !isFront && ev.intensity > 0.4) {
        this.placeSkidmark(wx, car.roadSurfaceY + 0.04, wz, car.yaw);
      }
    }
  }

  emitCollisionSparks(x: number, y: number, z: number, intensity: number): void {
    const count = Math.min(12, Math.ceil(4 + intensity * 8));
    for (let i = 0; i < count; i++) {
      this.spawnParticle({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 14,
        vy: 2 + Math.random() * 8,
        vz: (Math.random() - 0.5) * 14,
        maxLife: 0.32,
        scale: 0.55,
        colorHex: i % 2 === 0 ? 0xfbbf24 : 0xf97316,
      });
    }
  }

  private placeSkidmark(x: number, y: number, z: number, yaw: number): void {
    const idx = this.skidCursor % this.skidSize;
    this.skidCursor++;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.skidMesh.setMatrixAt(idx, this.dummy.matrix);
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  private spawnParticle(cfg: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    maxLife: number;
    scale: number;
    colorHex: number;
  }): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = cfg.maxLife;
        p.x = cfg.x;
        p.y = cfg.y;
        p.z = cfg.z;
        p.vx = cfg.vx;
        p.vy = cfg.vy;
        p.vz = cfg.vz;
        p.scale = cfg.scale;
        p.colorHex = cfg.colorHex;
        this.particleMesh.setColorAt(i, this.tempColor.setHex(cfg.colorHex));
        if (this.particleMesh.instanceColor) {
          this.particleMesh.instanceColor.needsUpdate = true;
        }
        return;
      }
    }
  }

  update(
    cameraPos: THREE.Vector3,
    sunLight: THREE.DirectionalLight | null,
    baseSunIntensity: number,
    quality: GraphicsQuality,
    dt: number
  ): void {
    // Dinamik hava geçişi modu seçildiyse kademeli geçiş
    if (this.weather === 'dynamic') {
      this.dynamicWeatherTimer += dt;
      if (this.dynamicWeatherTimer > 45) {
        this.dynamicWeatherTimer = 0;
        const cycle: WeatherType[] = ['clear', 'rain', 'storm', 'fog'];
        this.weather = cycle[Math.floor(Math.random() * cycle.length)];
        this.rebuildPrecipitation(quality);
      }
    }

    // Fırtına şimşek çakması
    if (this.weather === 'storm' && sunLight) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        sunLight.intensity = baseSunIntensity * 3.8;
        this.lightningTimer = 5 + Math.random() * 7;
      } else {
        sunLight.intensity += (baseSunIntensity - sunLight.intensity) * Math.min(1, dt * 8);
      }
    }

    // Yağmur / Kar kamera takibi
    if (this.precipPoints && this.precipPositions) {
      this.precipPoints.position.set(cameraPos.x, cameraPos.y - 6, cameraPos.z);
      const fallSpeed = this.weather === 'snow' ? 7.5 : 34;
      const windX = this.weather === 'storm' ? 9 : 1.5;
      for (let i = 0; i < this.precipCount; i++) {
        let y = this.precipPositions[i * 3 + 1] - fallSpeed * dt;
        let x = this.precipPositions[i * 3] + windX * dt;
        if (y < 0) {
          y = 36;
          x = (Math.random() - 0.5) * 90;
        }
        if (x > 45) x = -45;
        this.precipPositions[i * 3] = x;
        this.precipPositions[i * 3 + 1] = y;
      }
      this.precipPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Parçacık Havuzu Güncellemesi
    let dirty = false;
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 4.2 * dt;

      const u = p.life / p.maxLife;
      const s = p.scale * (0.6 + u * 1.25) * (1 - u * 0.55);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(Math.max(0.02, s));
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.skidMesh.geometry.dispose();
    (this.skidMesh.material as THREE.Material).dispose();
    if (this.precipPoints) {
      this.precipPoints.geometry.dispose();
      (this.precipPoints.material as THREE.Material).dispose();
    }
  }
}
