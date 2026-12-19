import * as THREE from 'three';
import { ProceduralCarBuilder, type CarMeshRig } from '../mesh/ProceduralCarBuilder';
import { buildBiomeEnvironmentMap } from '../mesh/ProceduralTrackBuilder';
import type { GraphicsQuality, VehicleCustomizationConfig } from '../types';
import { UIManager } from './UIManager';

export interface PodiumRacerEntry {
  position: 1 | 2 | 3;
  displayName: string;
  vehicleId: string;
  customization?: Partial<VehicleCustomizationConfig>;
}

interface ExhaustPuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
}

/**
 * GarageManager — Oyuncu yarış oyununa girdiğinde açılan modern 3B Siber Garaj sahnesi
 * ve yarış sonundaki 3B İlk 3 Podyum sahnesini yönetir:
 * - Parmağıyla sağa/sola 360° döndürülebilen LOD0 araç ve ışıklı döner platform
 * - Açılıp kapatılabilen gerçek zamanlı farlar
 * - Boşta çalışan motor mikro-titreşimi ve egzozlardan yükselen hafif duman animasyonu
 * - Arka planda ışıklı jant/spoiler/egzoz duvar rafları ve gece gökdelen penceresi
 */
export class GarageManager {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private platformGroup: THREE.Group | null = null;
  private carRig: CarMeshRig | null = null;
  private podiumGroup: THREE.Group | null = null;
  private podiumRigs: CarMeshRig[] = [];

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  private targetYaw = -0.58;
  private currentYaw = -0.58;
  private autoRotateIdleTimer = 0;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartYaw = 0;

  private headlightsOn = true;
  private engineRunning = true;
  private isPodiumMode = false;

  private exhaustSmokePuffs: ExhaustPuff[] = [];
  private smokeSpawnTimer = 0;

  mount(canvas: HTMLCanvasElement, quality: GraphicsQuality = 'high'): void {
    this.dispose();

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(UIManager.getPixelRatioForQuality(quality));
    renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070612');
    scene.fog = new THREE.FogExp2('#070612', 0.032);
    scene.environment = buildBiomeEnvironmentMap(
      renderer,
      '#1e1042',
      '#3b0764',
      '#a855f7',
      '#f97316',
      true
    );
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      (canvas.clientWidth || 16) / Math.max(1, canvas.clientHeight || 9),
      0.1,
      120
    );
    camera.position.set(0, 1.85, 6.45);
    camera.lookAt(0, 0.72, 0);
    this.camera = camera;

    this.buildGarageArchitecture(scene);
    this.startLoop();
  }

  resize(width: number, height: number): void {
    if (!this.renderer || !this.camera || width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setShowcaseVehicle(
    vehicleId: string,
    customization?: Partial<VehicleCustomizationConfig>
  ): void {
    if (!this.scene || !this.platformGroup) return;
    this.clearPodium();
    this.isPodiumMode = false;
    this.platformGroup.visible = true;

    if (this.carRig) {
      this.platformGroup.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = null;
    }

    const rig = ProceduralCarBuilder.build(vehicleId, customization, {
      enableHeadlightSpot: true,
      isGarageShowcase: true,
    });
    rig.root.position.set(0, 0.19, 0);
    this.platformGroup.add(rig.root);
    this.carRig = rig;
    this.applyHeadlightsState();

    if (this.camera) {
      this.camera.position.set(0, 1.82, 6.35);
      this.camera.lookAt(0, 0.74, 0);
    }
  }

  /**
   * Yarış sonu İlk 3 Oyuncu 3B Podyum Sahnesi.
   */
  showPodium(entries: PodiumRacerEntry[]): void {
    if (!this.scene) return;
    this.clearPodium();
    this.isPodiumMode = true;
    if (this.platformGroup) this.platformGroup.visible = false;

    const pGroup = new THREE.Group();
    const layout: Record<1 | 2 | 3, { x: number; y: number; z: number; yaw: number; color: number }> = {
      1: { x: 0, y: 0.52, z: 0.35, yaw: -0.25, color: 0xfacc15 },
      2: { x: -3.25, y: 0.32, z: -0.65, yaw: 0.38, color: 0x94a3b8 },
      3: { x: 3.25, y: 0.2, z: -0.85, yaw: -0.42, color: 0xd97706 },
    };

    for (const entry of entries) {
      const slot = layout[entry.position];
      if (!slot) continue;

      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.92, slot.y, 28),
        new THREE.MeshStandardMaterial({
          color: 0x131126,
          emissive: new THREE.Color(slot.color),
          emissiveIntensity: 0.45,
          metalness: 0.8,
          roughness: 0.2,
        })
      );
      ped.position.set(slot.x, slot.y * 0.5, slot.z);
      pGroup.add(ped);

      const rig = ProceduralCarBuilder.build(entry.vehicleId, entry.customization, {
        enableHeadlightSpot: entry.position === 1,
      });
      rig.root.position.set(slot.x, slot.y, slot.z);
      rig.root.rotation.y = slot.yaw;
      pGroup.add(rig.root);
      this.podiumRigs.push(rig);
    }

    this.scene.add(pGroup);
    this.podiumGroup = pGroup;

    if (this.camera) {
      this.camera.position.set(0, 2.55, 8.6);
      this.camera.lookAt(0, 0.9, -0.2);
    }
  }

  setHeadlights(enabled: boolean): void {
    this.headlightsOn = enabled;
    this.applyHeadlightsState();
  }

  toggleHeadlights(): boolean {
    this.headlightsOn = !this.headlightsOn;
    this.applyHeadlightsState();
    return this.headlightsOn;
  }

  setEngineRunning(running: boolean): void {
    this.engineRunning = running;
  }

  onPointerDown(clientX: number): void {
    this.isDragging = true;
    this.dragStartX = clientX;
    this.dragStartYaw = this.targetYaw;
    this.autoRotateIdleTimer = 4.5;
  }

  onPointerMove(clientX: number): void {
    if (!this.isDragging) return;
    const dx = clientX - this.dragStartX;
    this.targetYaw = this.dragStartYaw + dx * 0.011;
    this.autoRotateIdleTimer = 4.5;
  }

  onPointerUp(): void {
    this.isDragging = false;
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.clearPodium();
    if (this.carRig) {
      this.carRig.dispose();
      this.carRig = null;
    }
    for (const p of this.exhaustSmokePuffs) {
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.exhaustSmokePuffs = [];
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.platformGroup = null;
  }

  private clearPodium(): void {
    if (this.podiumGroup && this.scene) {
      this.scene.remove(this.podiumGroup);
    }
    for (const r of this.podiumRigs) r.dispose();
    this.podiumRigs = [];
    this.podiumGroup = null;
  }

  private applyHeadlightsState(): void {
    if (!this.carRig) return;
    this.carRig.headlightBeamCone.visible = this.headlightsOn;
    if (this.carRig.headlightSpot) {
      this.carRig.headlightSpot.visible = this.headlightsOn;
    }
    const col = this.headlightsOn ? '#e0f2fe' : '#1e293b';
    this.carRig.headlightLeftMat.color.setStyle(col);
    this.carRig.headlightRightMat.color.setStyle(col);
  }

  private buildGarageArchitecture(scene: THREE.Scene): void {
    // Yansımalı koyu cilalı garaj zemini
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshPhysicalMaterial({
        color: 0x0b0a16,
        metalness: 0.72,
        roughness: 0.14,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Ortadaki ışıklı döner platform (Referans Garaj Görseli: Mor & Kehribar Neon Halkalı Podyum!)
    const platformGroup = new THREE.Group();
    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(2.95, 3.18, 0.19, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0x151326,
        metalness: 0.85,
        roughness: 0.16,
        clearcoat: 1.0,
      })
    );
    turntable.position.y = 0.095;
    platformGroup.add(turntable);

    const neonRingPurple = new THREE.Mesh(
      new THREE.TorusGeometry(3.04, 0.035, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    neonRingPurple.rotation.x = Math.PI / 2;
    neonRingPurple.position.y = 0.18;
    platformGroup.add(neonRingPurple);

    const neonRingAmber = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.025, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    neonRingAmber.rotation.x = Math.PI / 2;
    neonRingAmber.position.y = 0.03;
    platformGroup.add(neonRingAmber);

    scene.add(platformGroup);
    this.platformGroup = platformGroup;

    // Arka Duvar: Sıcak kehribar aydınlatmalı Jant & Spoiler vitrin rafları + Sağda Gece Şehir Penceresi
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(26, 9, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x0f101c, roughness: 0.7, metalness: 0.3 })
    );
    backWall.position.set(0, 4.5, -6.4);
    scene.add(backWall);

    // Sol Vitrin: 3 Yedek Jant & Spoiler Silüeti (Referans görsele sadık özgün atölye detayı)
    const rackFrame = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 3.8, 0.35),
      new THREE.MeshStandardMaterial({
        color: 0x18141c,
        emissive: new THREE.Color(0xd97706),
        emissiveIntensity: 0.25,
      })
    );
    rackFrame.position.set(-4.2, 2.7, -6.05);
    scene.add(rackFrame);

    const spareRimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
    for (let i = 0; i < 3; i++) {
      const displayRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 10, 20), spareRimMat);
      displayRim.position.set(-5.3 + i * 1.1, 3.65, -5.8);
      scene.add(displayRim);
    }

    // Sağ Gece Metropol Penceresi ve Gökdelen Işıkları
    const windowPane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 3.8),
      new THREE.MeshBasicMaterial({ color: 0x0d1b3e })
    );
    windowPane.position.set(3.8, 3.1, -6.15);
    scene.add(windowPane);

    for (let b = 0; b < 7; b++) {
      const h = 1.1 + ((b * 37) % 18) / 10;
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, h, 0.1),
        new THREE.MeshBasicMaterial({ color: b % 2 === 0 ? 0x3b82f6 : 0x7c3aed })
      );
      tower.position.set(1.1 + b * 0.9, 1.2 + h * 0.5, -6.1);
      scene.add(tower);
    }

    // Stüdyo Aydınlatmaları
    const keyLight = new THREE.SpotLight(0xffffff, 24, 24, 0.65, 0.5, 1);
    keyLight.position.set(2.5, 6.2, 4.5);
    scene.add(keyLight);

    const purpleRim = new THREE.PointLight(0xa855f7, 14, 14);
    purpleRim.position.set(-4.2, 2.2, 2.2);
    scene.add(purpleRim);

    const amberBack = new THREE.PointLight(0xf97316, 10, 12);
    amberBack.position.set(-3.8, 3.2, -4.5);
    scene.add(amberBack);

    const cyanFill = new THREE.PointLight(0x22d3ee, 9, 14);
    cyanFill.position.set(4.5, 2.4, 1.5);
    scene.add(cyanFill);
  }

  private spawnExhaustSmoke(): void {
    if (!this.scene || !this.carRig || !this.platformGroup || this.isPodiumMode) return;
    if (this.exhaustSmokePuffs.length > 22) return;

    const smokeGeo = new THREE.SphereGeometry(0.08, 7, 6);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(smokeGeo, smokeMat);

    // Aracın arkasındaki egzoz konumunu döner platform açısına göre dünya uzayına çevir
    const localRear = new THREE.Vector3(
      (Math.random() > 0.5 ? 1 : -1) * 0.42,
      0.34,
      -2.32
    );
    localRear.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.currentYaw);
    mesh.position.copy(localRear);
    this.scene.add(mesh);

    this.exhaustSmokePuffs.push({
      mesh,
      age: 0,
      maxAge: 1.35,
      vx: -Math.sin(this.currentYaw) * 0.45 + (Math.random() - 0.5) * 0.18,
      vy: 0.35 + Math.random() * 0.22,
      vz: -Math.cos(this.currentYaw) * 0.45 + (Math.random() - 0.5) * 0.18,
    });
  }

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (!this.renderer || !this.scene || !this.camera) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += dt;

      if (!this.isPodiumMode && this.platformGroup) {
        if (!this.isDragging) {
          if (this.autoRotateIdleTimer > 0) {
            this.autoRotateIdleTimer -= dt;
          } else {
            this.targetYaw += dt * 0.22;
          }
        }
        this.currentYaw += (this.targetYaw - this.currentYaw) * Math.min(1, dt * 10);
        this.platformGroup.rotation.y = this.currentYaw;

        // Motor çalışırken gövdede çok hafif rölanti titreşimi + hafif egzoz dumanı
        if (this.carRig && this.engineRunning) {
          const vibY =
            Math.sin(this.elapsed * 46) * 0.0018 + Math.sin(this.elapsed * 73) * 0.0009;
          const vibRoll = Math.sin(this.elapsed * 39) * 0.0022;
          this.carRig.chassisTiltGroup.position.y = vibY;
          this.carRig.chassisTiltGroup.rotation.z = vibRoll;

          this.smokeSpawnTimer += dt;
          if (this.smokeSpawnTimer >= 0.16) {
            this.smokeSpawnTimer = 0;
            this.spawnExhaustSmoke();
          }
        }
      }

      // Egzoz dumanı parçacıklarını yükselt ve sönümle
      for (let i = this.exhaustSmokePuffs.length - 1; i >= 0; i--) {
        const p = this.exhaustSmokePuffs[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          this.exhaustSmokePuffs.splice(i, 1);
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const u = p.age / p.maxAge;
        p.mesh.scale.setScalar(1 + u * 2.4);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.22 * (1 - u);
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
