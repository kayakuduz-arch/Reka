import * as THREE from 'three';
import { BOMB_WIRE_META } from './types';

/**
 * Reka Yalancı Kahvehane — Detaylı Etkileşimli 3D Kırmızı Bomba Cihazı
 *
 * Özellikler:
 *  - Metalik kırmızı gövde, siyah kauçuk tamponlar, metal cıvata ve kulplar
 *  - Risk seviyesine göre hızlanan yeşil/amber/kırmızı LED diyotlar
 *  - 3 ayrı kesilebilir renkli 3D kablo (raycast ile doğrudan tıklanabilir!)
 *  - Kablo kesildiğinde iki parçaya ayrılan kablo uçları + elektrik kıvılcımları
 *  - Patlamada çok katmanlı ateş topu, ışık flaşı, şarapnel ve yükselen duman!
 */

interface WireParts {
  index: 0 | 1 | 2;
  intactMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  intactMat: THREE.MeshStandardMaterial;
  severedGroup: THREE.Group;
  midPointLocal: THREE.Vector3;
  isCut: boolean;
}

interface BombParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: 'spark' | 'smoke' | 'fire' | 'debris';
  grow: number;
}

export interface InteractiveBombRig {
  playerId: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  ledMats: THREE.MeshStandardMaterial[];
  wires: WireParts[];
  hitMeshes: THREE.Mesh[];
  flashLight: THREE.PointLight;
  particles: BombParticle[];
  exploded: boolean;
  armed: boolean;
  wiresLeft: number;
  blinkClock: number;
  hoveredWireIndex: number | null;
  lastExplodeFlash: number;
  triggerWireCut: (wireIndex: 0 | 1 | 2, exploded: boolean) => void;
  syncState: (cutWires: number[], wiresLeft: number, isAlive: boolean, armed: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createInteractiveBomb3D(
  playerId: string,
  faceplateTex: THREE.CanvasTexture,
  highDetail: boolean
): InteractiveBombRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Kırmızı metalik gövde materyali
  const redMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c81e3a',
      roughness: 0.28,
      metalness: 0.64,
    })
  );
  const faceplateMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: faceplateTex,
      roughness: 0.34,
      metalness: 0.45,
    })
  );
  const blackRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#18181f',
      roughness: 0.72,
      metalness: 0.22,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.88,
    })
  );
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.25,
      metalness: 0.9,
      emissive: '#92400e',
      emissiveIntensity: 0.35,
    })
  );

  // Ana kırmızı metalik gövde bloğu
  const chassis = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.21, 0.29)),
    [redMetalMat, redMetalMat, redMetalMat, redMetalMat, faceplateMat, redMetalMat]
  );
  chassis.position.set(0, 0.125, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Sağ & Sol siyah koruyucu bağlantı başlıkları
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.068, 0.235, 0.315)),
      blackRubberMat
    );
    cap.position.set(side * 0.245, 0.125, 0);
    cap.castShadow = true;
    bodyGroup.add(cap);

    // Alt kauçuk ayaklar
    const foot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.03, 10)),
      blackRubberMat
    );
    foot.position.set(side * 0.2, 0.015, 0.09);
    bodyGroup.add(foot);
    const foot2 = foot.clone();
    foot2.position.z = -0.09;
    bodyGroup.add(foot2);
  }

  // Üst çelik koruma barı
  const handleBar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.11, 0.014, 8, 18, Math.PI)),
    chromeMat
  );
  handleBar.position.set(0, 0.23, -0.07);
  bodyGroup.add(handleBar);

  // Detaylı metal düğmeler (üst sağda)
  for (let b = 0; b < 3; b += 1) {
    const btn = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 0.022, 10)),
      b === 0 ? redMetalMat : blackRubberMat
    );
    btn.position.set(0.145, 0.236, -0.065 + b * 0.055);
    bodyGroup.add(btn);
  }

  // 3 adet parlayan LED diyot (üst solda — risk arttıkça yeşil -> sarı -> kırmızı yanıp söner)
  const ledMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i += 1) {
    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 1.5,
        roughness: 0.15,
      })
    );
    ledMats.push(ledMat);
    const bezel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.016, 12)),
      blackRubberMat
    );
    bezel.position.set(-0.145 + i * 0.06, 0.232, 0.08);
    bodyGroup.add(bezel);

    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.017, 10, 10)), ledMat);
    bulb.position.set(-0.145 + i * 0.06, 0.242, 0.08);
    bodyGroup.add(bulb);
  }

  // ── 3 KESİLEBİLİR FİZİKSEL 3D KABLO ──
  const wires: WireParts[] = [];
  const hitMeshes: THREE.Mesh[] = [];
  const hitInvisibleMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );

  BOMB_WIRE_META.forEach((meta, idx) => {
    const zOff = -0.055 + idx * 0.058;
    const archH = 0.345 + (idx === 1 ? 0.032 : 0.01);
    const startPt = new THREE.Vector3(-0.165, 0.23, zOff);
    const midPt = new THREE.Vector3(0, archH, zOff + 0.032);
    const endPt = new THREE.Vector3(0.165, 0.23, zOff);

    // Soket terminalleri
    for (const endX of [-0.165, 0.165]) {
      const sock = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.032, 10)),
        chromeMat
      );
      sock.position.set(endX, 0.235, zOff);
      bodyGroup.add(sock);
    }

    const curve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
    const intactMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: meta.colorHex,
        emissive: meta.emissiveHex,
        emissiveIntensity: 0.32,
        roughness: 0.35,
        metalness: 0.15,
      })
    );
    const intactMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, highDetail ? 22 : 14, 0.0145, 10, false)),
      intactMat
    );
    intactMesh.castShadow = true;
    bodyGroup.add(intactMesh);

    // Geniş tıklanabilir raycast hitbox (dokunmatik mobil & fare için rahat seçim!)
    const hitMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 12, 0.044, 6, false)),
      hitInvisibleMat
    );
    hitMesh.userData = {
      bombWire: true,
      playerId,
      wireIndex: meta.index,
    };
    bodyGroup.add(hitMesh);
    hitMeshes.push(hitMesh);

    // Kesildiğinde görünecek iki ayrı kopuk kablo ucu + bakır çekirdek
    const severedGroup = new THREE.Group();
    severedGroup.visible = false;
    bodyGroup.add(severedGroup);

    const leftCurve = new THREE.CatmullRomCurve3([
      startPt,
      new THREE.Vector3(-0.11, archH - 0.05, zOff + 0.05),
      new THREE.Vector3(-0.075, 0.255, zOff + 0.085),
    ]);
    const rightCurve = new THREE.CatmullRomCurve3([
      endPt,
      new THREE.Vector3(0.11, archH - 0.045, zOff - 0.03),
      new THREE.Vector3(0.08, 0.26, zOff - 0.06),
    ]);

    const leftHalf = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(leftCurve, 10, 0.014, 8, false)),
      intactMat
    );
    const rightHalf = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(rightCurve, 10, 0.014, 8, false)),
      intactMat
    );
    severedGroup.add(leftHalf, rightHalf);

    const tipL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 8, 8)), copperMat);
    tipL.position.set(-0.075, 0.255, zOff + 0.085);
    const tipR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 8, 8)), copperMat);
    tipR.position.set(0.08, 0.26, zOff - 0.06);
    severedGroup.add(tipL, tipR);

    wires.push({
      index: meta.index,
      intactMesh,
      hitMesh,
      intactMat,
      severedGroup,
      midPointLocal: midPt.clone(),
      isCut: false,
    });
  });

  // Patlama & kıvılcım dinamik ışığı
  const flashLight = new THREE.PointLight('#ff6b2b', 0, 5.5, 1.8);
  flashLight.position.set(0, 0.42, 0);
  root.add(flashLight);

  // Paylaşılan parçacık geometrileri
  const sparkGeo = trackGeo(new THREE.SphereGeometry(0.018, 6, 6));
  const smokeGeo = trackGeo(new THREE.DodecahedronGeometry(0.075, 1));
  const fireGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 10));
  const debrisGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.022, 0.036));

  const particles: BombParticle[] = [];

  const spawnParticle = (
    origin: THREE.Vector3,
    kind: BombParticle['kind'],
    colorHex: string,
    speed: number,
    maxLife: number
  ) => {
    const geo =
      kind === 'spark'
        ? sparkGeo
        : kind === 'smoke'
          ? smokeGeo
          : kind === 'fire'
            ? fireGeo
            : debrisGeo;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: kind === 'smoke' ? 0.62 : 0.96,
      depthWrite: kind === 'debris',
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(origin);
    root.add(m);

    const theta = Math.random() * Math.PI * 2;
    const up = kind === 'smoke' ? 0.65 + Math.random() * 0.7 : 0.45 + Math.random() * 1.4;
    const horiz = (Math.random() * 0.8 + 0.2) * speed;
    const vel = new THREE.Vector3(
      Math.cos(theta) * horiz,
      up * speed,
      Math.sin(theta) * horiz
    );
    particles.push({
      mesh: m,
      vel,
      life: 0,
      maxLife,
      kind,
      grow: kind === 'smoke' ? 2.4 : kind === 'fire' ? 3.2 : 0,
    });
  };

  const rig: InteractiveBombRig = {
    playerId,
    root,
    bodyGroup,
    ledMats,
    wires,
    hitMeshes,
    flashLight,
    particles,
    exploded: false,
    armed: false,
    wiresLeft: 3,
    blinkClock: 0,
    hoveredWireIndex: null,
    lastExplodeFlash: 0,

    syncState(cutWires, wiresLeft, isAlive, armed) {
      rig.wiresLeft = wiresLeft;
      rig.armed = armed;
      rig.exploded = !isAlive && wiresLeft === 0;

      for (const w of wires) {
        const cut = cutWires.includes(w.index) || rig.exploded;
        w.isCut = cut;
        w.intactMesh.visible = !cut;
        w.hitMesh.visible = !cut && armed;
        w.severedGroup.visible = cut;
      }

      if (rig.exploded) {
        redMetalMat.color.set('#2b1619');
        redMetalMat.roughness = 0.92;
      } else {
        redMetalMat.color.set('#c81e3a');
        redMetalMat.roughness = 0.28;
      }
    },

    triggerWireCut(wireIndex, exploded) {
      const target = wires[wireIndex];
      const origin = target ? target.midPointLocal.clone() : new THREE.Vector3(0, 0.32, 0);
      if (target) {
        target.isCut = true;
        target.intactMesh.visible = false;
        target.hitMesh.visible = false;
        target.severedGroup.visible = true;
      }

      // Kesim anında parlak elektrik kıvılcımları
      const sparkCount = highDetail ? 16 : 9;
      for (let i = 0; i < sparkCount; i += 1) {
        spawnParticle(
          origin,
          'spark',
          i % 2 === 0 ? '#fef08a' : '#38bdf8',
          1.4 + Math.random() * 1.1,
          0.35 + Math.random() * 0.3
        );
      }
      flashLight.color.set(exploded ? '#ff5500' : '#38bdf8');
      flashLight.intensity = exploded ? 9.5 : 3.2;
      rig.lastExplodeFlash = exploded ? 1.1 : 0.25;

      if (exploded) {
        rig.exploded = true;
        redMetalMat.color.set('#261316');
        redMetalMat.roughness = 0.94;
        for (const w of wires) {
          w.intactMesh.visible = false;
          w.hitMesh.visible = false;
          w.severedGroup.visible = true;
        }

        const fireCount = highDetail ? 14 : 7;
        for (let i = 0; i < fireCount; i += 1) {
          spawnParticle(
            new THREE.Vector3(0, 0.25, 0),
            'fire',
            i % 2 === 0 ? '#ff6a00' : '#fde047',
            1.1 + Math.random() * 1.2,
            0.55 + Math.random() * 0.35
          );
        }
        const debrisCount = highDetail ? 18 : 9;
        for (let i = 0; i < debrisCount; i += 1) {
          spawnParticle(
            new THREE.Vector3(0, 0.24, 0),
            'debris',
            i % 3 === 0 ? '#dc2626' : '#27272a',
            2.1 + Math.random() * 1.8,
            0.95 + Math.random() * 0.6
          );
        }
        const smokeCount = highDetail ? 18 : 10;
        for (let i = 0; i < smokeCount; i += 1) {
          spawnParticle(
            new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.26, (Math.random() - 0.5) * 0.16),
            'smoke',
            i % 2 === 0 ? '#3f3f46' : '#18181b',
            0.55 + Math.random() * 0.55,
            1.5 + Math.random() * 1.1
          );
        }
      }
    },

    update(dt) {
      rig.blinkClock += dt;

      // LED yanıp sönme ritmi (risk arttıkça hızlanır!)
      const blinkRate = rig.armed ? 9.5 : rig.wiresLeft === 1 ? 6.5 : rig.wiresLeft === 2 ? 3.2 : 1.4;
      const pulse = Math.sin(rig.blinkClock * blinkRate) > -0.15 ? 1 : 0.18;

      ledMats.forEach((lm, idx) => {
        if (rig.exploded) {
          lm.color.set('#27272a');
          lm.emissive.set('#000000');
          lm.emissiveIntensity = 0;
          return;
        }
        const activeLed = idx < rig.wiresLeft;
        if (!activeLed) {
          lm.color.set('#3f1d24');
          lm.emissive.set('#450a0a');
          lm.emissiveIntensity = 0.2;
          return;
        }
        const col =
          rig.wiresLeft === 1 ? '#ef4444' : rig.wiresLeft === 2 ? '#f59e0b' : '#22c55e';
        lm.color.set(col);
        lm.emissive.set(col);
        lm.emissiveIntensity = (rig.armed ? 2.4 : 1.25) * pulse;
      });

      // Seçilebilir kabloların hover/armed parıltısı
      for (const w of wires) {
        if (w.isCut) continue;
        const isHov = rig.hoveredWireIndex === w.index;
        const baseEm = rig.armed ? 0.65 + Math.sin(rig.blinkClock * 6 + w.index) * 0.3 : 0.22;
        w.intactMat.emissiveIntensity = isHov ? 2.1 : baseEm;
      }

      // Patlama ışık sönümlenmesi
      if (rig.lastExplodeFlash > 0) {
        rig.lastExplodeFlash = Math.max(0, rig.lastExplodeFlash - dt);
        flashLight.intensity *= Math.max(0, 1 - dt * 4.5);
      } else {
        flashLight.intensity = 0;
      }

      // Patlamış bombadan ince sürekli duman tütmesi
      if (rig.exploded && Math.random() < dt * (highDetail ? 2.4 : 1.1)) {
        spawnParticle(
          new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.22, (Math.random() - 0.5) * 0.12),
          'smoke',
          '#27272a',
          0.26,
          1.4
        );
      }

      // Parçacık fiziği güncellemesi
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          root.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
          continue;
        }
        const ratio = p.life / p.maxLife;
        if (p.kind === 'debris' || p.kind === 'spark') {
          p.vel.y -= 5.8 * dt;
          p.mesh.rotation.x += dt * 9;
          p.mesh.rotation.z += dt * 7;
        } else if (p.kind === 'smoke') {
          p.vel.multiplyScalar(Math.max(0.2, 1 - dt * 1.4));
          p.vel.y += 0.35 * dt;
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.02 && p.kind === 'debris') {
          p.mesh.position.y = 0.02;
          p.vel.y *= -0.35;
          p.vel.x *= 0.65;
          p.vel.z *= 0.65;
        }
        if (p.grow > 0) {
          const s = 1 + ratio * p.grow;
          p.mesh.scale.setScalar(s);
        }
        const mat = p.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (p.kind === 'smoke' ? 0.58 : 1) * (1 - ratio);
      }
    },

    dispose() {
      for (const p of particles) {
        root.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
      }
      particles.length = 0;
      disposables.forEach((d) => d.dispose());
    },
  };

  return rig;
}
