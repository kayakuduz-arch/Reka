import * as THREE from 'three';
import { getVehicleSpec } from '../catalog/vehiclesCatalog';
import type {
  BodyArchetype,
  PaintFinish,
  VehicleCustomizationConfig,
  VehicleRuntimeState,
  VehicleSpec,
} from '../types';
import { VehicleCustomization } from '../systems/VehicleCustomization';
import {
  getBrakeRotorPBR,
  getCarBodyBumpTexture,
  getCarbonWeavePBR,
  getFrontGrillePBR,
  getHeadlightDetailTexture,
  getTaillightDetailTexture,
  getTireTreadPBR,
} from './RacingTexturePack';

export interface CarMeshRig {
  root: THREE.Group;
  lod: THREE.LOD;
  chassisTiltGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  taillightMaterial: THREE.MeshBasicMaterial;
  headlightLeftMat: THREE.MeshBasicMaterial;
  headlightRightMat: THREE.MeshBasicMaterial;
  headlightSpot: THREE.SpotLight | null;
  headlightBeamCone: THREE.Mesh;
  underglowMesh: THREE.Mesh;
  nitroFlames: THREE.Mesh[];
  hoodMesh: THREE.Mesh;
  wheels: Array<{
    mount: THREE.Group;
    steerPivot: THREE.Group;
    spinGroup: THREE.Group;
    blurRing: THREE.Mesh;
    brakeDiscMat: THREE.MeshStandardMaterial;
    restY: number;
  }>;
  dispose: () => void;
}

let sharedGlowTexture: THREE.CanvasTexture | null = null;
function getSoftGlowTexture(): THREE.CanvasTexture {
  if (sharedGlowTexture) return sharedGlowTexture;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedGlowTexture = new THREE.CanvasTexture(c);
  return sharedGlowTexture;
}

/**
 * Alt şasi + kaput + çamurluk omuzları + arka bagaj gövdesini keskin otomotiv hatlarıyla üretir.
 * Üst kabin (camlar + sütunlar + boyalı tavan) ayrı olarak eklendiği için araç ilk bakışta
 * gerçek bir otomobil silüeti verir (yuvarlak sabun/kapsül görünümü tamamen giderildi).
 */
function buildLowerChassisGeometry(
  spec: VehicleSpec,
  stationsCount = 18,
  profilePtsCount = 16
): THREE.BufferGeometry {
  const L = spec.bodyLength;
  const W = spec.bodyWidth * 0.5;
  const H = spec.bodyHeight;
  const arch: BodyArchetype = spec.archetype;

  const isOffroad = arch === 'offroad_baja';
  const isHatch = arch === 'rally_hatch';
  const isWedge = arch === 'wedge_hyper' || arch === 'cyber_blade' || arch === 'proto_lmp';
  const noseLow = isWedge ? 0.28 : isOffroad ? 0.52 : 0.37;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < stationsCount; s++) {
    const v = s / (stationsCount - 1); // 0 arka tampon -> 1 ön burun
    const zNorm = v * 2 - 1; // -1 .. +1
    const z = zNorm * (L * 0.5);

    // Belirgin ön & arka tekerlek çamurluk şişkinlikleri + kapı bel kıvrımı
    const frontFender = Math.exp(-Math.pow((zNorm - 0.62) / 0.19, 2)) * 0.08;
    const rearFender = Math.exp(-Math.pow((zNorm + 0.62) / 0.21, 2)) * 0.105;
    const doorWaist = Math.exp(-Math.pow(zNorm / 0.28, 2)) * 0.04;
    const frontTaper = zNorm > 0.78 ? 1 - Math.pow((zNorm - 0.78) / 0.22, 1.8) * 0.16 : 1;
    const rearTaper = zNorm < -0.82 ? 1 - Math.pow((-0.82 - zNorm) / 0.18, 1.7) * 0.1 : 1;

    const halfW = Math.max(0.2, W * (0.94 + frontFender + rearFender - doorWaist) * frontTaper * rearTaper);

    // Omuz çizgisi (beltline): arkadan öne hafifçe alçalan dinamik kama profili
    const baseBeltY = H * (isOffroad ? 0.58 : isHatch ? 0.56 : 0.53);
    let deckY = baseBeltY + (zNorm < 0 ? 0.05 * H * (-zNorm) : -0.04 * H * zNorm);

    if (zNorm > 0.34) {
      // Kaput -> burun hattı (belirgin düz/kaslı kaput + keskin ön burun inişi)
      const hoodU = (zNorm - 0.34) / 0.66;
      const hoodCurve = hoodU < 0.76 ? Math.pow(hoodU / 0.76, 1.15) * 0.52 : 0.52 + ((hoodU - 0.76) / 0.24) * 0.48;
      deckY = THREE.MathUtils.lerp(baseBeltY * 1.03, H * noseLow, hoodCurve);
    } else if (zNorm < -0.46) {
      // Bagaj / arka motor güvertesi
      const rearU = (-0.46 - zNorm) / 0.54;
      deckY = THREE.MathUtils.lerp(
        baseBeltY * (isHatch ? 1.08 : 1.05),
        baseBeltY * (isOffroad ? 1.0 : 0.94),
        rearU
      );
    }

    const bottomY =
      zNorm > 0.84
        ? H * 0.07 * ((zNorm - 0.84) / 0.16)
        : zNorm < -0.84
          ? H * 0.09 * ((-0.84 - zNorm) / 0.16)
          : H * 0.02;

    for (let p = 0; p < profilePtsCount; p++) {
      const u = p / (profilePtsCount - 1);
      const sym = u * 2 - 1; // -1 sol alt .. 0 üst orta .. +1 sağ alt
      const absS = Math.abs(sym);

      let x: number;
      let y: number;

      if (absS < 0.42) {
        // Üst kaput / güverte düzlemi (hafif kaslı orta kubbe)
        const topT = absS / 0.42;
        x = Math.sign(sym) * topT * (halfW * 0.86);
        const centerCrown = (1 - topT * topT) * H * 0.032;
        y = deckY + centerCrown;
      } else if (absS < 0.56) {
        // Keskin omuz kırılımı (fender crease)
        const shT = (absS - 0.42) / 0.14;
        x = Math.sign(sym) * THREE.MathUtils.lerp(halfW * 0.86, halfW * 1.01, shT);
        y = THREE.MathUtils.lerp(deckY, deckY - H * 0.065, shT);
      } else if (absS < 0.88) {
        // Yan kapı & çamurluk yüzeyi (hafif içe kıvrılan sportif yan etek)
        const sideT = (absS - 0.56) / 0.32;
        const flare = Math.sin(sideT * Math.PI) * W * 0.03;
        x = Math.sign(sym) * (halfW * (1.01 - sideT * 0.07) + flare);
        y = THREE.MathUtils.lerp(deckY - H * 0.065, bottomY + H * 0.03, sideT);
      } else {
        // Alt taban kapanışı
        const underT = (absS - 0.88) / 0.12;
        x = Math.sign(sym) * THREE.MathUtils.lerp(halfW * 0.94, 0, underT);
        y = bottomY;
      }

      positions.push(x, y, z);
      uvs.push(0.5 + x / (W * 2.15), v);
    }
  }

  for (let s = 0; s < stationsCount - 1; s++) {
    for (let p = 0; p < profilePtsCount - 1; p++) {
      const a = s * profilePtsCount + p;
      const b = a + 1;
      const c = (s + 1) * profilePtsCount + p;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const closeCap = (stationIdx: number, flip: boolean) => {
    const base = stationIdx * profilePtsCount;
    const mid = base + Math.floor(profilePtsCount / 2);
    for (let p = 0; p < profilePtsCount - 1; p++) {
      if (p === Math.floor(profilePtsCount / 2) || p + 1 === Math.floor(profilePtsCount / 2)) continue;
      if (flip) indices.push(mid, base + p + 1, base + p);
      else indices.push(mid, base + p, base + p + 1);
    }
  };
  closeCap(0, true);
  closeCap(stationsCount - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gerçekçi eğimli ön cam, yan camlar, arka cam, A/B/C sütunları ve boyalı tavan (greenhouse) oluşturur!
 */
function buildGreenhouseGroup(
  spec: VehicleSpec,
  paintMat: THREE.Material,
  glassMat: THREE.Material,
  carbonMat: THREE.Material,
  rimMat: THREE.Material,
  accentMat: THREE.Material,
  detailed: boolean
): THREE.Group {
  const g = new THREE.Group();
  const W = spec.bodyWidth;
  const H = spec.bodyHeight;
  const L = spec.bodyLength;
  const yBase = spec.rideHeight;
  const arch = spec.archetype;
  const isSpeedster = spec.id === 'mirage' || spec.id === 'razor' || spec.id === 'solaris';
  const isOffroad = arch === 'offroad_baja';
  const isHatch = arch === 'rally_hatch';
  const isProto = arch === 'proto_lmp';

  const beltY = yBase + H * (isOffroad ? 0.56 : isHatch ? 0.55 : 0.52);
  const roofY = yBase + H * (isSpeedster ? 0.78 : isOffroad ? 0.99 : 0.96);
  const cabH = Math.max(0.24, roofY - beltY);

  // Kabin boyutları (üstte daralan trapez otomotiv silüeti!)
  const botW = W * (isProto ? 0.62 : isOffroad ? 0.84 : 0.79);
  const topW = botW * (isOffroad ? 0.84 : isProto ? 0.68 : 0.76);

  const zFrontBot = L * (isProto ? 0.22 : isOffroad ? 0.24 : 0.27);
  const zFrontTop = L * (isProto ? 0.06 : isOffroad ? 0.14 : 0.05);
  const zRearTop = -L * (isHatch || isOffroad ? 0.34 : isProto ? 0.18 : 0.19);
  const zRearBot = -L * (isHatch || isOffroad ? 0.43 : 0.38);

  // 1. Trapez Cam Kabin (4 kenarı eğimli gerçek otomobil cam gövdesi)
  const verts = new Float32Array([
    // Alt dikdörtgen (0:FL, 1:FR, 2:RR, 3:RL)
    -botW * 0.5, beltY - 0.03, zFrontBot,
    botW * 0.5, beltY - 0.03, zFrontBot,
    botW * 0.5, beltY - 0.02, zRearBot,
    -botW * 0.5, beltY - 0.02, zRearBot,
    // Üst dikdörtgen (4:FL, 5:FR, 6:RR, 7:RL)
    -topW * 0.5, roofY - 0.02, zFrontTop,
    topW * 0.5, roofY - 0.02, zFrontTop,
    topW * 0.5, roofY - 0.02, zRearTop,
    -topW * 0.5, roofY - 0.02, zRearTop,
  ]);
  const gIdx = [
    // Ön cam (+Z)
    0, 1, 5, 0, 5, 4,
    // Arka cam (-Z)
    2, 3, 7, 2, 7, 6,
    // Sol yan cam (-X)
    3, 0, 4, 3, 4, 7,
    // Sağ yan cam (+X)
    1, 2, 6, 1, 6, 5,
  ];
  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  glassGeo.setIndex(gIdx);
  glassGeo.computeVertexNormals();
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  g.add(glassMesh);

  // 2. Boyalı Tavan Paneli (gerçek arabalarda tavan boyalı metal/karbondur, cam değil!)
  if (!isSpeedster) {
    const roofLen = Math.max(0.4, zFrontTop - zRearTop);
    const roofGeo = new THREE.BoxGeometry(topW * 1.03, 0.055, roofLen + 0.06);
    const roofMesh = new THREE.Mesh(
      roofGeo,
      spec.vehicleClass === 'HYPER' || spec.vehicleClass === 'PROTOTYPE' ? carbonMat : paintMat
    );
    roofMesh.position.set(0, roofY, (zFrontTop + zRearTop) * 0.5);
    roofMesh.castShadow = true;
    g.add(roofMesh);
  }

  // 3. A, B ve C Sütunları (Ön/Yan/Arka camları ayıran keskin çerçeveler — arabayı anında tanıtır!)
  const addPillar = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    thickness: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness * 1.35), mat);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.add(mesh);
  };

  for (const side of [-1, 1]) {
    // A-Sütunu (ön cam yan direği)
    addPillar(
      new THREE.Vector3(side * botW * 0.495, beltY, zFrontBot),
      new THREE.Vector3(side * topW * 0.495, roofY, zFrontTop),
      0.055,
      paintMat
    );
    if (!isSpeedster) {
      // C-Sütunu (arka tavan direği)
      addPillar(
        new THREE.Vector3(side * botW * 0.495, beltY, zRearBot),
        new THREE.Vector3(side * topW * 0.495, roofY, zRearTop),
        0.075,
        paintMat
      );
      if (detailed) {
        // B-Sütunu (kapı camı orta siyah dikmesi)
        const midBotZ = (zFrontBot + zRearBot) * 0.5 + 0.06;
        const midTopZ = (zFrontTop + zRearTop) * 0.5 + 0.04;
        addPillar(
          new THREE.Vector3(side * botW * 0.498, beltY, midBotZ),
          new THREE.Vector3(side * topW * 0.498, roofY - 0.01, midTopZ),
          0.045,
          carbonMat
        );
      }
    }
  }

  // 4. İç Kabin Detayı (Yarış Koltukları, Gösterge Paneli, Direksiyon, Ön Cam Silecekleri)
  if (detailed) {
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(botW * 0.82, cabH * 0.24, 0.34),
      carbonMat
    );
    dash.position.set(0, beltY + cabH * 0.14, zFrontBot - 0.22);
    g.add(dash);

    const steeringWheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.022, 8, 16),
      carbonMat
    );
    steeringWheel.position.set(-botW * 0.22, beltY + cabH * 0.3, zFrontBot - 0.44);
    steeringWheel.rotation.x = 0.35;
    g.add(steeringWheel);

    for (const sx of [-botW * 0.22, botW * 0.22]) {
      const seatBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, cabH * 0.62, 0.1),
        carbonMat
      );
      seatBack.position.set(sx, beltY + cabH * 0.34, -L * 0.08);
      seatBack.rotation.x = -0.22;
      g.add(seatBack);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.09), accentMat);
      headrest.position.set(sx, beltY + cabH * 0.68, -L * 0.12);
      g.add(headrest);
    }

    // Orta motorlu Hyper/Super araçlarda arka cam altında görünen V10/V12 motor bloğu!
    if (spec.vehicleClass === 'HYPER' || spec.vehicleClass === 'SUPER') {
      const engineBlock = new THREE.Mesh(
        new THREE.BoxGeometry(botW * 0.42, 0.12, L * 0.18),
        rimMat
      );
      engineBlock.position.set(0, beltY + 0.04, -L * 0.27);
      g.add(engineBlock);
      for (const side of [-1, 1]) {
        const intake = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.06, L * 0.16),
          accentMat
        );
        intake.position.set(side * 0.14, beltY + 0.11, -L * 0.27);
        g.add(intake);
      }
    }
  }

  return g;
}

function createPaintMaterial(config: VehicleCustomizationConfig): THREE.MeshPhysicalMaterial {
  const tex = VehicleCustomization.getLiveryTexture(config);
  const bump = getCarBodyBumpTexture();
  const finish: PaintFinish = config.paintFinish;

  return new THREE.MeshPhysicalMaterial({
    map: tex,
    bumpMap: bump,
    bumpScale: 0.008,
    color: 0xffffff,
    metalness:
      finish === 'metallic'
        ? 0.82
        : finish === 'pearlescent'
          ? 0.68
          : finish === 'matte'
            ? 0.22
            : 0.42,
    roughness: finish === 'matte' ? 0.56 : finish === 'metallic' ? 0.18 : 0.14,
    clearcoat: finish === 'matte' ? 0.08 : 1.0,
    clearcoatRoughness: finish === 'matte' ? 0.5 : 0.05,
    iridescence: finish === 'pearlescent' ? 0.92 : 0.0,
    iridescenceIOR: 1.42,
    envMapIntensity: finish === 'matte' ? 0.8 : 1.65,
  });
}

function buildRimSpokesGroup(
  rimId: string,
  radius: number,
  width: number,
  rimMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Dış jant çemberi + derin ofset namlu
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.72, radius * 0.06, 10, 24),
    rimMat
  );
  outerRing.rotation.y = Math.PI / 2;
  outerRing.position.x = width * 0.42;
  g.add(outerRing);

  const innerBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.7, radius * 0.7, width * 0.84, 20, 1, true),
    rimMat
  );
  innerBarrel.rotation.z = Math.PI / 2;
  g.add(innerBarrel);

  // Merkez göbek + renkli jant kapağı
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.19, radius * 0.19, width * 0.84, 14),
    rimMat
  );
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  const centerCap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.1, radius * 0.1, 0.03, 12),
    accentMat
  );
  centerCap.rotation.z = Math.PI / 2;
  centerCap.position.x = width * 0.43;
  g.add(centerCap);

  const spokeCount =
    rimId === 'mesh_10' ? 10 : rimId === 'turbine_8' ? 8 : rimId === 'beadlock_6' ? 6 : 5;
  const spokeGeo = new THREE.BoxGeometry(
    width * 0.13,
    radius * 0.68,
    rimId === 'deep_5' ? radius * 0.13 : radius * 0.072
  );

  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const sp = new THREE.Mesh(spokeGeo, rimMat);
    sp.position.set(
      width * (rimId === 'deep_5' ? 0.26 : 0.37),
      Math.cos(angle) * radius * 0.36,
      Math.sin(angle) * radius * 0.36
    );
    sp.rotation.x = -angle + (rimId === 'turbine_8' ? 0.38 : 0);
    g.add(sp);

    if (rimId === 'forged_y' || rimId === 'split_5') {
      const sp2 = sp.clone();
      sp2.rotation.x = -angle - 0.22;
      g.add(sp2);
    }
  }
  return g;
}

function buildSpoilerGroup(
  spoilerId: string,
  W: number,
  H: number,
  L: number,
  carbonMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  if (spoilerId === 'none') return g;

  const rearZ = -L * 0.45;
  const deckY = H * 0.56;

  if (spoilerId === 'lip' || spoilerId === 'ducktail') {
    const h = spoilerId === 'ducktail' ? 0.16 : 0.07;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, h, 0.18), carbonMat);
    lip.position.set(0, deckY + h * 0.4, rearZ - 0.04);
    lip.rotation.x = -0.35;
    g.add(lip);
    return g;
  }

  if (spoilerId === 'roof_rack') {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, 0.07, L * 0.34), carbonMat);
    rack.position.set(0, H * 1.02, -L * 0.05);
    g.add(rack);
    return g;
  }

  const strutH = spoilerId === 'gt_high' || spoilerId === 'rally_box' ? 0.36 : 0.24;
  const wingW = W * (spoilerId === 'aero_blade' || spoilerId === 'gt_high' ? 1.04 : 0.94);

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, strutH, 0.18), carbonMat);
    strut.position.set(side * W * 0.28, deckY + strutH * 0.5, rearZ);
    strut.rotation.x = -0.18;
    g.add(strut);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.2, 0.36), accentMat);
    endplate.position.set(side * wingW * 0.5, deckY + strutH, rearZ - 0.02);
    g.add(endplate);
  }

  const blade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.048, 0.3), carbonMat);
  blade.position.set(0, deckY + strutH, rearZ - 0.02);
  blade.rotation.x = 0.12;
  g.add(blade);

  if (spoilerId === 'rally_box') {
    const lowerBlade = blade.clone();
    lowerBlade.position.y -= 0.14;
    g.add(lowerBlade);
  }

  if (spoilerId === 'proto_fin') {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, L * 0.36), carbonMat);
    fin.position.set(0, H * 0.84, -L * 0.24);
    g.add(fin);
  }

  return g;
}

function buildModelSignatureDetails(
  spec: VehicleSpec,
  W: number,
  H: number,
  L: number,
  paintMat: THREE.Material,
  carbonMat: THREE.Material,
  accentMat: THREE.Material,
  rimMat: THREE.Material,
  tireMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const yBase = spec.rideHeight;

  // Gerçekçi saplı yan dikiz aynaları (boyalı kapak + karbon ayak + ayna camı)
  if (spec.vehicleClass !== 'PROTOTYPE') {
    const mirrorGlassMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.95,
      roughness: 0.05,
    });
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.05), carbonMat);
      stalk.position.set(side * (W * 0.43), yBase + H * 0.56, L * 0.14);
      stalk.rotation.z = side * 0.25;
      g.add(stalk);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.085, 0.12), paintMat);
      cap.position.set(side * (W * 0.49), yBase + H * 0.59, L * 0.13);
      g.add(cap);

      const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), mirrorGlassMat);
      mGlass.position.set(side * (W * 0.49), yBase + H * 0.59, L * 0.068);
      mGlass.rotation.y = Math.PI;
      g.add(mGlass);

      // Gömme kapı kolu
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.16), carbonMat);
      handle.position.set(side * (W * 0.495), yBase + H * 0.46, -L * 0.05);
      g.add(handle);
    }
  }

  // Koyu tekerlek yuvası kemerleri (wheel arch liners — tekerleklerin gövdeye doğal oturması için)
  const archLinerMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.95 });
  for (const side of [-1, 1]) {
    for (const wz of [L * 0.31, -L * 0.31]) {
      const archTrim = new THREE.Mesh(
        new THREE.TorusGeometry(spec.wheelRadius * 1.09, 0.042, 8, 18, Math.PI),
        spec.vehicleClass === 'OFF-ROAD' || spec.index % 2 === 1 ? carbonMat : paintMat
      );
      archTrim.rotation.y = Math.PI / 2;
      archTrim.position.set(side * (W * 0.475), spec.wheelRadius, wz);
      g.add(archTrim);

      const innerWell = new THREE.Mesh(
        new THREE.CylinderGeometry(
          spec.wheelRadius * 1.07,
          spec.wheelRadius * 1.07,
          spec.wheelWidth * 1.15,
          16,
          1,
          true,
          0,
          Math.PI
        ),
        archLinerMat
      );
      innerWell.rotation.z = Math.PI / 2;
      innerWell.position.set(side * (W * 0.39), spec.wheelRadius, wz);
      g.add(innerWell);
    }
  }

  // 1. OFF-ROAD / TROPHY RAID
  if (spec.vehicleClass === 'OFF-ROAD') {
    const bullbar = new THREE.Mesh(new THREE.TorusGeometry(W * 0.27, 0.04, 8, 16, Math.PI), carbonMat);
    bullbar.position.set(0, yBase + 0.22, L * 0.51);
    g.add(bullbar);

    const ledBar = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.64, 0.07, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    ledBar.position.set(0, yBase + H * 1.02, L * 0.08);
    g.add(ledBar);

    const spareGroup = new THREE.Group();
    const spareTire = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.88, spec.wheelRadius * 0.88, spec.wheelWidth * 0.85, 16),
      tireMat
    );
    spareTire.rotation.x = Math.PI / 2;
    const spareHub = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.48, spec.wheelRadius * 0.48, spec.wheelWidth * 0.88, 12),
      rimMat
    );
    spareHub.rotation.x = Math.PI / 2;
    spareGroup.add(spareTire, spareHub);
    spareGroup.position.set(0, yBase + H * 0.58, -L * 0.36);
    spareGroup.rotation.x = 0.55;
    g.add(spareGroup);

    for (const sx of [-W * 0.36, W * 0.36]) {
      for (const sz of [L * 0.31, -L * 0.31]) {
        const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), accentMat);
        spring.position.set(sx, yBase + 0.12, sz);
        g.add(spring);
      }
    }
  }

  // 2. RALLY
  if (spec.vehicleClass === 'RALLY') {
    const podMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    for (const px of [-0.27, -0.09, 0.09, 0.27]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 12), carbonMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(px, yBase + H * 0.45, L * 0.455);
      g.add(housing);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), podMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(px, yBase + H * 0.45, L * 0.5);
      g.add(pod);
    }
    const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.34), accentMat);
    roofScoop.position.set(0, yBase + H * 0.99, L * 0.03);
    g.add(roofScoop);

    for (const side of [-1, 1]) {
      for (const wz of [L * 0.19, -L * 0.43]) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.025), accentMat);
        flap.position.set(side * W * 0.45, yBase + 0.04, wz);
        g.add(flap);
      }
    }
  }

  // 3. MUSCLE
  if (spec.vehicleClass === 'MUSCLE') {
    const blower = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, spec.index % 2 === 0 ? 0.16 : 0.11, 0.56),
      rimMat
    );
    blower.position.set(0, yBase + H * 0.56, L * 0.24);
    g.add(blower);

    for (let k = 0; k < 5; k++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.022, 0.09), carbonMat);
      slat.position.set(0, yBase + H * (0.86 - k * 0.055), -L * (0.18 + k * 0.046));
      slat.rotation.x = -0.28;
      g.add(slat);
    }
  }

  // 4. PROTOTYPE
  if (spec.vehicleClass === 'PROTOTYPE') {
    const snorkel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.55), carbonMat);
    snorkel.position.set(0, yBase + H * 0.98, -L * 0.04);
    g.add(snorkel);

    if (spec.id === 'helix' || spec.id === 'flux') {
      for (const side of [-1, 1]) {
        const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.62, 14), accentMat);
        turbine.rotation.x = Math.PI / 2;
        turbine.position.set(side * W * 0.28, yBase + H * 0.44, -L * 0.39);
        g.add(turbine);
      }
    }
  }

  // 5. HYPER & SUPER
  if (spec.id === 'mirage' || spec.id === 'razor' || spec.id === 'solaris') {
    for (const side of [-1, 1]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 14, Math.PI), rimMat);
      hoop.position.set(side * W * 0.19, yBase + H * 0.84, -L * 0.14);
      g.add(hoop);
    }
  } else if (spec.vehicleClass === 'HYPER') {
    for (const side of [-1, 1]) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, L * 0.28), accentMat);
      buttress.position.set(side * W * 0.31, yBase + H * 0.72, -L * 0.24);
      buttress.rotation.x = -0.32;
      buttress.rotation.z = side * 0.28;
      g.add(buttress);

      const intakeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.055, H * 0.34, 0.38), carbonMat);
      intakeBlade.position.set(side * (W * 0.485), yBase + H * 0.34, -L * 0.08);
      g.add(intakeBlade);
    }
  }

  return g;
}

/**
 * ProceduralCarBuilder — Yüksek kaliteli PBR dokular (karbon fiber örgü, dişli lastikler,
 * delikli fren diskleri, petek ızgara, mercekli far/stop, eğimli cam kabin + A/B/C sütunları + boyalı tavan)
 * ile 40 aracı ilk bakışta gerçek yarış otomobili olarak inşa eder.
 */
export class ProceduralCarBuilder {
  static build(
    vehicleId: string,
    rawCust?: Partial<VehicleCustomizationConfig>,
    options?: { enableHeadlightSpot?: boolean; isGarageShowcase?: boolean }
  ): CarMeshRig {
    const spec = getVehicleSpec(vehicleId);
    const cust = VehicleCustomization.resolveConfig(spec.id, rawCust);

    const root = new THREE.Group();
    const chassisTiltGroup = new THREE.Group();
    root.add(chassisTiltGroup);

    const lod = new THREE.LOD();
    chassisTiltGroup.add(lod);

    const W = spec.bodyWidth;
    const H = spec.bodyHeight;
    const L = spec.bodyLength;

    const carbonPBR = getCarbonWeavePBR();
    const grillePBR = getFrontGrillePBR();
    const tirePBR = getTireTreadPBR(cust.tireId);
    const rotorPBR = getBrakeRotorPBR();

    const paintMaterial = createPaintMaterial(cust);
    const carbonMat = new THREE.MeshStandardMaterial({
      map: carbonPBR.map,
      bumpMap: carbonPBR.bumpMap,
      bumpScale: 0.015,
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.52,
    });
    const grilleMat = new THREE.MeshStandardMaterial({
      map: grillePBR.map,
      bumpMap: grillePBR.bumpMap,
      bumpScale: 0.02,
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.65,
    });
    const accentMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cust.accentColor),
      emissive: new THREE.Color(cust.accentColor),
      emissiveIntensity: 0.38,
      roughness: 0.24,
      metalness: 0.72,
    });
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(cust.windowTint),
      metalness: 0.2,
      roughness: 0.05,
      transmission: 0.18,
      opacity: 0.92,
      transparent: true,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.1,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cust.rimColor),
      metalness: 0.9,
      roughness: 0.16,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      map: tirePBR.map,
      bumpMap: tirePBR.bumpMap,
      bumpScale: 0.025,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.06,
    });

    const headlightColor = new THREE.Color(cust.headlightColor);
    const headlightTex = getHeadlightDetailTexture(cust.headlightColor);
    const headlightLeftMat = new THREE.MeshBasicMaterial({
      map: headlightTex,
      color: 0xffffff,
    });
    const headlightRightMat = new THREE.MeshBasicMaterial({
      map: headlightTex,
      color: 0xffffff,
    });
    const taillightTex = getTaillightDetailTexture();
    const taillightMaterial = new THREE.MeshBasicMaterial({
      map: taillightTex,
      color: 0xff2a55,
    });

    // ==================== LOD 0 (GARAJ & YAKIN KAMERA) ====================
    const lod0 = new THREE.Group();
    const bodyGeo0 = buildLowerChassisGeometry(spec, 18, 16);
    const bodyMesh0 = new THREE.Mesh(bodyGeo0, paintMaterial);
    bodyMesh0.position.y = spec.rideHeight;
    bodyMesh0.castShadow = true;
    bodyMesh0.receiveShadow = true;
    lod0.add(bodyMesh0);

    // Gerçekçi Eğimli Kabin (Ön/Yan/Arka Cam + A/B/C Sütunları + Boyalı Tavan + İç Mekan)
    lod0.add(
      buildGreenhouseGroup(spec, paintMaterial, glassMaterial, carbonMat, rimMat, accentMaterial, true)
    );

    // 40 Araca Özgü Yapısal Gövde İmzaları, Yan Aynalar, Kapı Kolları & Tekerlek Yuvaları
    lod0.add(
      buildModelSignatureDetails(spec, W, H, L, paintMaterial, carbonMat, accentMaterial, rimMat, tireMat)
    );

    // Ön Petek Izgara & Yan Hava Girişleri (Arabayı ön açıdan anında tanınır kılar!)
    const grilleMain = new THREE.Mesh(new THREE.BoxGeometry(W * 0.54, H * 0.2, 0.08), grilleMat);
    grilleMain.position.set(0, spec.rideHeight + H * 0.19, L * 0.492);
    lod0.add(grilleMain);

    for (const side of [-1, 1]) {
      const sideVent = new THREE.Mesh(new THREE.BoxGeometry(W * 0.18, H * 0.15, 0.08), grilleMat);
      sideVent.position.set(side * W * 0.36, spec.rideHeight + H * 0.17, L * 0.478);
      sideVent.rotation.y = side * -0.18;
      lod0.add(sideVent);
    }

    // Ön Burun Metalik Marka Arması
    const frontEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12), rimMat);
    frontEmblem.rotation.x = Math.PI / 2 - 0.35;
    frontEmblem.position.set(0, spec.rideHeight + H * 0.33, L * 0.495);
    lod0.add(frontEmblem);

    // Kaput detayı (darbe anında hafif titreşim alabilen ayrı parça)
    const hoodMesh = new THREE.Mesh(
      new THREE.BoxGeometry(
        W * (cust.hoodId === 'power_dome' ? 0.42 : 0.5),
        cust.hoodId === 'power_dome' || cust.hoodId === 'twin_scoop' ? 0.08 : 0.032,
        L * 0.24
      ),
      cust.hoodId === 'carbon_cowl' ? carbonMat : accentMaterial
    );
    hoodMesh.position.set(0, spec.rideHeight + H * 0.5, L * 0.28);
    hoodMesh.rotation.x = 0.14;
    if (cust.hoodId !== 'clean') {
      lod0.add(hoodMesh);
    }

    // Ön Karbon Splitter & Çok Kanatçıklı Arka Karbon Difüzör
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(W * (cust.bumperId === 'canard_gt' ? 1.04 : 0.97), 0.055, 0.36),
      carbonMat
    );
    splitter.position.set(0, spec.rideHeight + 0.05, L * 0.485);
    lod0.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.17, 0.26), carbonMat);
    diffuser.position.set(0, spec.rideHeight + 0.12, -L * 0.485);
    lod0.add(diffuser);
    // Difüzör dikey aero kanatçıkları
    for (const fx of [-W * 0.28, -W * 0.1, W * 0.1, W * 0.28]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.28), carbonMat);
      fin.position.set(fx, spec.rideHeight + 0.11, -L * 0.5);
      lod0.add(fin);
    }

    // Yan Etekler (Her araçta temiz karbon/gövde çizgisi)
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.065, L * 0.54),
        cust.sideSkirtId === 'neon_channel' ? accentMaterial : carbonMat
      );
      skirt.position.set(side * (W * 0.495), spec.rideHeight + 0.065, 0);
      lod0.add(skirt);
    }

    // Spoiler
    lod0.add(buildSpoilerGroup(cust.spoilerId, W, H + spec.rideHeight, L, carbonMat, accentMaterial));

    // Mercekli & DRL Şeritli Ön Farlar + Gece Far Huzmesi
    const hlY = spec.rideHeight + H * 0.34;
    const hlZ = L * 0.488;
    const hlGeo =
      spec.headlightStyle === 'halo' || spec.headlightStyle === 'rally'
        ? new THREE.CylinderGeometry(0.095, 0.095, 0.05, 16)
        : new THREE.BoxGeometry(W * 0.24, 0.085, 0.09);

    const hlLeft = new THREE.Mesh(hlGeo, headlightLeftMat);
    hlLeft.position.set(-W * 0.33, hlY, hlZ);
    if (spec.headlightStyle === 'halo' || spec.headlightStyle === 'rally') hlLeft.rotation.x = Math.PI / 2;
    else hlLeft.rotation.y = 0.24;
    lod0.add(hlLeft);

    const hlRight = new THREE.Mesh(hlGeo, headlightRightMat);
    hlRight.position.set(W * 0.33, hlY, hlZ);
    if (spec.headlightStyle === 'halo' || spec.headlightStyle === 'rally') hlRight.rotation.x = Math.PI / 2;
    else hlRight.rotation.y = -0.24;
    lod0.add(hlRight);

    const beamConeGeo = new THREE.ConeGeometry(2.6, 15, 16, 1, true);
    beamConeGeo.translate(0, -7.5, 0);
    beamConeGeo.rotateX(-Math.PI / 2);
    const beamConeMat = new THREE.MeshBasicMaterial({
      color: headlightColor,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const headlightBeamCone = new THREE.Mesh(beamConeGeo, beamConeMat);
    headlightBeamCone.position.set(0, hlY - 0.08, hlZ + 0.2);
    lod0.add(headlightBeamCone);

    let headlightSpot: THREE.SpotLight | null = null;
    if (options?.enableHeadlightSpot) {
      headlightSpot = new THREE.SpotLight(headlightColor, 3.8, 44, 0.5, 0.6, 1.2);
      headlightSpot.position.set(0, hlY + 0.1, hlZ);
      headlightSpot.target.position.set(0, 0, hlZ + 22);
      lod0.add(headlightSpot);
      lod0.add(headlightSpot.target);
    }

    // OLED Desenli Arka Stop Lambaları + Arka Siyah Panel Şeridi
    const tlY = spec.rideHeight + H * 0.44;
    const tlZ = -L * 0.496;
    const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.13, 0.045), carbonMat);
    rearPanel.position.set(0, tlY, tlZ + 0.015);
    lod0.add(rearPanel);

    if (spec.taillightStyle === 'bar' || spec.taillightStyle === 'cyber_grid') {
      const fullBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.072, 0.055), taillightMaterial);
      fullBar.position.set(0, tlY, tlZ);
      lod0.add(fullBar);
    }
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.BoxGeometry(W * 0.26, 0.095, 0.06), taillightMaterial);
      fang.position.set(side * W * 0.31, tlY, tlZ - 0.005);
      fang.rotation.z = side * -0.08;
      lod0.add(fang);

      const glowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getSoftGlowTexture(),
          color: 0xff1744,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        })
      );
      glowSprite.scale.set(0.78, 0.38, 1);
      glowSprite.position.set(side * W * 0.31, tlY, tlZ - 0.07);
      lod0.add(glowSprite);
    }

    // Özel Plaka + Çerçeve
    const plateMat = new THREE.MeshBasicMaterial({
      map: VehicleCustomization.getLicensePlateTexture(cust.plateText),
    });
    const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.135), plateMat);
    plateMesh.position.set(0, spec.rideHeight + 0.25, -L * 0.504);
    plateMesh.rotation.y = Math.PI;
    lod0.add(plateMesh);

    // Egzozlar & Nitro Alevleri
    const nitroFlames: THREE.Mesh[] = [];
    const exhaustCount =
      cust.exhaustId === 'single_cannon'
        ? 1
        : cust.exhaustId === 'quad_titanium'
          ? 4
          : spec.exhaustLayout === 'quad'
            ? 4
            : spec.exhaustLayout === 'single'
              ? 1
              : 2;

    const exhaustOffsetsX =
      exhaustCount === 1
        ? [cust.exhaustId === 'hex_cyber' ? 0 : W * 0.24]
        : exhaustCount === 2
          ? [-W * 0.25, W * 0.25]
          : [-W * 0.31, -W * 0.21, W * 0.21, W * 0.31];

    const pipeGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.24, 12);
    pipeGeo.rotateX(Math.PI / 2);
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      metalness: 0.96,
      roughness: 0.14,
    });
    const pipeBoreGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.04, 10);
    pipeBoreGeo.rotateX(Math.PI / 2);
    const pipeBoreMat = new THREE.MeshBasicMaterial({ color: 0x05070c });

    const flameGeo = new THREE.ConeGeometry(0.11, 0.95, 10, 1, true);
    flameGeo.translate(0, 0.47, 0);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(cust.nitroColor),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const exX of exhaustOffsetsX) {
      const pipe = new THREE.Mesh(pipeGeo, pipeMat);
      pipe.position.set(exX, spec.rideHeight + 0.13, -L * 0.495);
      lod0.add(pipe);

      const bore = new THREE.Mesh(pipeBoreGeo, pipeBoreMat);
      bore.position.set(exX, spec.rideHeight + 0.13, -L * 0.598);
      lod0.add(bore);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(exX, spec.rideHeight + 0.13, -L * 0.58);
      flame.visible = false;
      root.add(flame);
      nitroFlames.push(flame);
    }

    // Alt Neon (Underglow)
    const hasNeon = cust.neonColor && cust.neonColor !== 'none';
    const underglowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hasNeon ? cust.neonColor : '#000000'),
      map: getSoftGlowTexture(),
      transparent: true,
      opacity: hasNeon ? 0.72 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const underglowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.48, L * 1.18),
      underglowMat
    );
    underglowMesh.rotation.x = -Math.PI / 2;
    underglowMesh.position.y = 0.03;
    root.add(underglowMesh);

    lod.addLevel(lod0, 0);

    // ==================== LOD 1 (ORTA YARIŞ MESAFESİ: 32m+) ====================
    const lod1 = new THREE.Group();
    const bodyGeo1 = buildLowerChassisGeometry(spec, 11, 12);
    const bodyMesh1 = new THREE.Mesh(bodyGeo1, paintMaterial);
    bodyMesh1.position.y = spec.rideHeight;
    lod1.add(bodyMesh1);
    lod1.add(
      buildGreenhouseGroup(spec, paintMaterial, glassMaterial, carbonMat, rimMat, accentMaterial, false)
    );
    lod1.add(buildSpoilerGroup(cust.spoilerId, W, H + spec.rideHeight, L, carbonMat, accentMaterial));
    const tail1 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.085, 0.06), taillightMaterial);
    tail1.position.set(0, tlY, tlZ);
    lod1.add(tail1);
    lod.addLevel(lod1, 32);

    // ==================== LOD 2 (UZAK ARAÇ: 95m+) ====================
    const lod2 = new THREE.Group();
    const bodyGeo2 = buildLowerChassisGeometry(spec, 7, 8);
    const bodyMesh2 = new THREE.Mesh(bodyGeo2, paintMaterial);
    bodyMesh2.position.y = spec.rideHeight;
    lod2.add(bodyMesh2);
    const roof2 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.68, H * 0.36, L * 0.42), glassMaterial);
    roof2.position.set(0, spec.rideHeight + H * 0.72, -L * 0.04);
    lod2.add(roof2);
    const tail2 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.11, 0.08), taillightMaterial);
    tail2.position.set(0, tlY, tlZ);
    lod2.add(tail2);
    lod.addLevel(lod2, 95);

    // ==================== LOD 3 (ÇOK UZAK SİLÜET: 210m+) ====================
    const lod3 = new THREE.Group();
    const box3 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, H * 0.78, L * 0.94), paintMaterial);
    box3.position.y = spec.rideHeight + H * 0.39;
    lod3.add(box3);
    const tail3 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.14, 0.12), taillightMaterial);
    tail3.position.set(0, tlY, tlZ);
    lod3.add(tail3);
    lod.addLevel(lod3, 210);

    // ==================== 4 BAĞIMSIZ TEKERLEK, DİŞLİ LASTİK, JANT & DELİKLİ FREN DİSKİ ====================
    const wheelCoords: Array<{ x: number; z: number; isRight: boolean }> = [
      { x: -W * 0.46, z: L * 0.31, isRight: false }, // FL
      { x: W * 0.46, z: L * 0.31, isRight: true }, // FR
      { x: -W * 0.47, z: -L * 0.31, isRight: false }, // RL
      { x: W * 0.47, z: -L * 0.31, isRight: true }, // RR
    ];

    const tireGeo = new THREE.CylinderGeometry(
      spec.wheelRadius,
      spec.wheelRadius,
      spec.wheelWidth,
      24
    );
    tireGeo.rotateZ(Math.PI / 2);

    const discGeo = new THREE.CylinderGeometry(
      spec.wheelRadius * 0.58,
      spec.wheelRadius * 0.58,
      0.045,
      18
    );
    discGeo.rotateZ(Math.PI / 2);

    const blurRingGeo = new THREE.RingGeometry(spec.wheelRadius * 0.25, spec.wheelRadius * 0.74, 20);
    blurRingGeo.rotateY(Math.PI / 2);

    const wheels: CarMeshRig['wheels'] = [];

    for (const wc of wheelCoords) {
      const mount = new THREE.Group();
      mount.position.set(wc.x, spec.wheelRadius, wc.z);
      root.add(mount);

      const steerPivot = new THREE.Group();
      mount.add(steerPivot);

      // Delikli performans fren diski ve Brembo kaliper
      const brakeDiscMat = new THREE.MeshStandardMaterial({
        map: rotorPBR.map,
        bumpMap: rotorPBR.bumpMap,
        bumpScale: 0.015,
        color: 0xffffff,
        metalness: 0.88,
        roughness: 0.24,
        emissive: new THREE.Color(0xff3d00),
        emissiveIntensity: 0,
      });
      const disc = new THREE.Mesh(discGeo, brakeDiscMat);
      steerPivot.add(disc);

      const caliper = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, spec.wheelRadius * 0.38, 0.16),
        accentMaterial
      );
      caliper.position.set(wc.isRight ? 0.045 : -0.045, spec.wheelRadius * 0.22, -spec.wheelRadius * 0.34);
      steerPivot.add(caliper);

      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      spinGroup.add(tire);

      if (cust.tireId === 'neon_wall' || cust.tireId === 'white_letter') {
        const wallColor = cust.tireId === 'neon_wall' ? cust.accentColor : '#f8fafc';
        const sidewall = new THREE.Mesh(
          new THREE.RingGeometry(spec.wheelRadius * 0.78, spec.wheelRadius * 0.86, 24),
          new THREE.MeshBasicMaterial({ color: wallColor, side: THREE.DoubleSide })
        );
        sidewall.rotation.y = Math.PI / 2;
        sidewall.position.x = (wc.isRight ? 1 : -1) * (spec.wheelWidth * 0.505);
        spinGroup.add(sidewall);
      }

      const spokes = buildRimSpokesGroup(
        cust.rimId,
        spec.wheelRadius,
        spec.wheelWidth,
        rimMat,
        accentMaterial
      );
      if (!wc.isRight) {
        spokes.rotation.y = Math.PI;
      }
      spinGroup.add(spokes);

      const blurRing = new THREE.Mesh(
        blurRingGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(cust.rimColor),
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      blurRing.position.x = (wc.isRight ? 1 : -1) * (spec.wheelWidth * 0.43);
      steerPivot.add(blurRing);

      wheels.push({
        mount,
        steerPivot,
        spinGroup,
        blurRing,
        brakeDiscMat,
        restY: spec.wheelRadius,
      });
    }

    return {
      root,
      lod,
      chassisTiltGroup,
      paintMaterial,
      accentMaterial,
      glassMaterial,
      taillightMaterial,
      headlightLeftMat,
      headlightRightMat,
      headlightSpot,
      headlightBeamCone,
      underglowMesh,
      nitroFlames,
      hoodMesh,
      wheels,
      dispose: () => {
        bodyGeo0.dispose();
        bodyGeo1.dispose();
        bodyGeo2.dispose();
        tireGeo.dispose();
        discGeo.dispose();
        blurRingGeo.dispose();
        beamConeGeo.dispose();
        flameGeo.dispose();
        paintMaterial.dispose();
      },
    };
  }

  static syncRigToRuntime(
    rig: CarMeshRig,
    state: VehicleRuntimeState,
    isBraking: boolean,
    isNight: boolean,
    timeSec: number
  ): void {
    const spec = getVehicleSpec(state.vehicleId);

    rig.root.position.set(state.x, state.y, state.z);
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.y = state.yaw + state.driftAngle * 0.42;
    rig.root.rotation.x = -state.pitch;
    rig.root.rotation.z = -state.bankAngle;

    rig.chassisTiltGroup.position.y = state.chassisHeave;
    rig.chassisTiltGroup.rotation.x = state.chassisPitch;
    rig.chassisTiltGroup.rotation.z = -state.chassisRoll;

    const isGhost = state.respawnGhostTimer > 0;
    rig.paintMaterial.transparent = isGhost;
    rig.paintMaterial.opacity = isGhost ? 0.48 + Math.sin(timeSec * 24) * 0.14 : 1.0;

    if (state.damage.hoodShakeTimer > 0) {
      rig.hoodMesh.rotation.z = Math.sin(timeSec * 55) * 0.045 * state.damage.hoodShakeTimer;
    } else {
      rig.hoodMesh.rotation.z = 0;
    }
    rig.paintMaterial.roughness =
      (state.customization.paintFinish === 'matte' ? 0.56 : 0.14) +
      state.damage.dirtiness * 0.28 +
      state.damage.scratches * 0.14;

    rig.headlightLeftMat.color.setHex(state.damage.leftHeadlightBroken ? 0x334155 : 0xffffff);
    rig.headlightRightMat.color.setHex(state.damage.rightHeadlightBroken ? 0x334155 : 0xffffff);
    rig.headlightBeamCone.visible =
      isNight && !(state.damage.leftHeadlightBroken && state.damage.rightHeadlightBroken);

    rig.taillightMaterial.color.setHex(isBraking ? 0xff6b81 : 0xd90429);

    for (let i = 0; i < rig.nitroFlames.length; i++) {
      const fl = rig.nitroFlames[i];
      fl.visible = state.isNitroActive;
      if (state.isNitroActive) {
        const pulse = 0.82 + Math.sin(timeSec * 62 + i * 1.7) * 0.26;
        fl.scale.set(pulse, pulse, 0.9 + Math.cos(timeSec * 48 + i) * 0.35);
      }
    }

    const blurAlpha = THREE.MathUtils.clamp((state.speedKmh - 140) / 180, 0, 0.62);
    for (let i = 0; i < 4; i++) {
      const wState = state.wheels[i];
      const wRig = rig.wheels[i];
      const travelOffset = (wState.compression - 0.36) * spec.suspensionTravel;
      wRig.mount.position.y = wRig.restY + travelOffset;
      wRig.steerPivot.rotation.y = -wState.steerAngle;
      wRig.spinGroup.rotation.x = wState.spinAngle;
      (wRig.blurRing.material as THREE.MeshBasicMaterial).opacity = wState.locked ? 0 : blurAlpha;
      wRig.brakeDiscMat.emissiveIntensity = wState.brakeDiscHeat * 2.2;
    }
  }
}
