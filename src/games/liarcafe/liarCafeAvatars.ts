import * as THREE from 'three';
import { drawPlayerOverheadBadge } from './liarCafeTextures';
import type { LiarCafeAvatarAnimState, LiarCafeScenePlayer } from './types';

/**
 * Reka Yalancı Kahvehane — Özgün Reka Kullanıcı Avatarı -> Detaylı 3D Oturan Karakter Sistemi
 *
 * Her Reka profilinden deterministik olarak farklı:
 *  - Ten tonu, saç modeli (6 çok parçalı stil), saç rengi
 *  - Kafe salonuna yakışan yelek/gömlek/kravat/papyon renk paleti
 *  - Aksesuarlar (altın gözlük, kurdele, fötr şapka, monokl zinciri)
 *  - Yüz animasyonları (göz kırpma, kaş ifadesi, konuşma dudak senkronizasyonu)
 *  - Elde tutulan fiziksel 3D kart yelpazesi + 11 animasyon durumu!
 */

interface AvatarLookProfile {
  skinColor: string;
  hairColor: string;
  vestColor: string;
  shirtColor: string;
  tieColor: string;
  gloveColor: string;
  eyeColor: string;
  hairStyle: 0 | 1 | 2 | 3 | 4 | 5;
  accessory: 'none' | 'glasses' | 'ribbon' | 'hat' | 'bowtie';
}

const SKIN_TONES = ['#f5d5be', '#eac09f', '#d59c76', '#f7dfcc', '#ba7e59', '#e3b18c'];
const HAIR_COLORS = ['#1d1822', '#3c251c', '#6c4226', '#d4a359', '#8b3e2f', '#2b3346', '#e6d8cc'];
const VEST_COLORS = [
  '#6e1e30', // bordo kadife (referans görsel paleti!)
  '#27445d', // gece mavisi
  '#234a3e', // zümrüt kafe yeşili
  '#4c2b5c', // mürdüm kadife
  '#593a27', // koyu espresso tüvit
  '#383e54', // antrasit yelek
];
const SHIRT_COLORS = ['#f5efe6', '#efe5d8', '#e6edf5', '#f7e9e3'];
const TIE_COLORS = ['#8f1d2c', '#1e3a5f', '#a16207', '#581c87', '#0f766e'];
const EYE_COLORS = ['#3b271c', '#2563eb', '#15803d', '#6d4c41', '#4c1d95'];

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function deriveRekaCafeAvatarLook(seed: string): AvatarLookProfile {
  const h = hashSeed(seed || 'reka-player');
  const accessories: AvatarLookProfile['accessory'][] = [
    'glasses',
    'ribbon',
    'bowtie',
    'hat',
    'none',
    'glasses',
  ];
  return {
    skinColor: SKIN_TONES[h % SKIN_TONES.length],
    hairColor: HAIR_COLORS[(h >>> 3) % HAIR_COLORS.length],
    vestColor: VEST_COLORS[(h >>> 6) % VEST_COLORS.length],
    shirtColor: SHIRT_COLORS[(h >>> 10) % SHIRT_COLORS.length],
    tieColor: TIE_COLORS[(h >>> 13) % TIE_COLORS.length],
    gloveColor: '#1f1b24',
    eyeColor: EYE_COLORS[(h >>> 16) % EYE_COLORS.length],
    hairStyle: ((h >>> 19) % 6) as AvatarLookProfile['hairStyle'],
    accessory: accessories[(h >>> 22) % accessories.length],
  };
}

export interface SeatedLiarCharacterRig {
  playerId: string;
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthMesh: THREE.Mesh;
  handCardsGroup: THREE.Group;
  handCardMeshes: THREE.Mesh[];
  badgeSprite: THREE.Sprite;
  badgeCanvas: HTMLCanvasElement;
  badgeTex: THREE.CanvasTexture;
  turnHaloMat: THREE.MeshBasicMaterial;
  allMaterials: THREE.MeshStandardMaterial[];
  detailGroup: THREE.Group;
  blinkTimer: number;
  blinkPhase: number;
  animTime: number;
  lastBadgeKey: string;
  lastAnimState: LiarCafeAvatarAnimState;
  dispose: () => void;
}

export function createSeatedRekaCharacterRig(
  player: LiarCafeScenePlayer,
  cardBackTex: THREE.CanvasTexture,
  highDetail: boolean
): SeatedLiarCharacterRig {
  const look = deriveRekaCafeAvatarLook(`${player.id}:${player.username}`);
  const root = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: look.skinColor,
      roughness: 0.52,
      metalness: 0.03,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: look.hairColor,
      roughness: 0.58,
      metalness: 0.08,
    })
  );
  const vestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: look.vestColor,
      roughness: 0.68,
      metalness: 0.08,
    })
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: look.shirtColor,
      roughness: 0.72,
      metalness: 0.02,
    })
  );
  const tieMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: look.tieColor,
      roughness: 0.42,
      metalness: 0.14,
    })
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: look.gloveColor,
      roughness: 0.54,
      metalness: 0.12,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.24,
      metalness: 0.85,
    })
  );
  const chairVelvetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5b1425',
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const chairWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2c150e',
      roughness: 0.44,
      metalness: 0.1,
    })
  );

  const allMaterials = [skinMat, hairMat, vestMat, shirtMat, tieMat, gloveMat];

  // ── 1) PELÜŞ BORDO KAFE KOLTUĞU ──
  const chairGroup = new THREE.Group();
  root.add(chairGroup);

  const cushion = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.46, 0.48, 0.14, highDetail ? 24 : 14)),
    chairVelvetMat
  );
  cushion.position.set(0, 0.48, -0.02);
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  chairGroup.add(cushion);

  const backrest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.5, 0.48, 0.92, highDetail ? 24 : 14, 1, false, Math.PI * 0.68, Math.PI * 0.64)),
    chairVelvetMat
  );
  backrest.position.set(0, 0.94, -0.06);
  backrest.castShadow = true;
  chairGroup.add(backrest);

  const chairRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.49, 0.045, 10, highDetail ? 26 : 16, Math.PI * 0.66)),
    chairWoodMat
  );
  chairRim.rotation.x = Math.PI / 2;
  chairRim.rotation.z = Math.PI * 0.17;
  chairRim.position.set(0, 1.38, -0.06);
  chairGroup.add(chairRim);

  for (const sx of [-0.3, 0.3]) {
    for (const sz of [-0.3, 0.24]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.022, 0.48, 8)), chairWoodMat);
      leg.position.set(sx, 0.24, sz);
      chairGroup.add(leg);
    }
  }

  // Sıra ışık halkası (koltuk tabanında)
  const turnHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const turnHalo = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.56, 0.68, 32)), turnHaloMat);
  turnHalo.rotation.x = -Math.PI / 2;
  turnHalo.position.set(0, 0.03, 0.02);
  root.add(turnHalo);

  // ── 2) OTURAN KARAKTER GÖVDESİ (Yelekli zarif salon stili) ──
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.56, 0.05);
  root.add(torsoPivot);

  // Kalça & oturan bacaklar
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.27, highDetail ? 20 : 12, 14)),
    gloveMat
  );
  pelvis.scale.set(1.08, 0.72, 0.92);
  pelvis.position.set(0, 0.04, 0.02);
  torsoPivot.add(pelvis);

  // Üst gövde (gömlek + kesimli yelek)
  const chest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.245, 0.205, 0.58, highDetail ? 24 : 14)),
    vestMat
  );
  chest.scale.set(1.12, 1, 0.82);
  chest.position.set(0, 0.38, 0.01);
  chest.castShadow = true;
  chest.receiveShadow = true;
  torsoPivot.add(chest);

  // V-yaka beyaz gömlek göğsü
  const shirtV = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.125, 0.28, 4)),
    shirtMat
  );
  shirtV.rotation.x = Math.PI;
  shirtV.rotation.y = Math.PI / 4;
  shirtV.position.set(0, 0.54, 0.165);
  torsoPivot.add(shirtV);

  // Kravat veya papyon
  if (look.accessory === 'bowtie') {
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.1, 6)), tieMat);
      wing.rotation.z = s * (Math.PI / 2);
      wing.position.set(s * 0.05, 0.62, 0.195);
      torsoPivot.add(wing);
    }
  } else {
    const tie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.28, 0.025)), tieMat);
    tie.position.set(0, 0.48, 0.195);
    torsoPivot.add(tie);
  }

  // Pirinç yelek düğmeleri ve cep saati zinciri
  const detailGroup = new THREE.Group();
  torsoPivot.add(detailGroup);
  for (let b = 0; b < 3; b += 1) {
    const btn = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 8, 8)), brassMat);
    btn.position.set(0, 0.24 + b * 0.095, 0.205);
    detailGroup.add(btn);
  }
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.34, 0.202),
    new THREE.Vector3(0.11, 0.26, 0.205),
    new THREE.Vector3(0.2, 0.31, 0.16),
  ]);
  const watchChain = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(chainCurve, 12, 0.006, 6, false)), brassMat);
  detailGroup.add(watchChain);

  // Boyun
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.098, 0.16, 14)), skinMat);
  neck.position.set(0, 0.72, 0.01);
  torsoPivot.add(neck);

  // Gömlek yakası
  const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.105, 0.026, 8, 18)), shirtMat);
  collar.rotation.x = Math.PI / 2 + 0.18;
  collar.position.set(0, 0.66, 0.02);
  torsoPivot.add(collar);

  // ── 3) İFADELİ KAFA + YÜZ ANİMASYONLARI ──
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.84, 0.02);
  torsoPivot.add(headPivot);

  // Yumuşak anatomik baş formu
  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.265, highDetail ? 28 : 16, highDetail ? 24 : 14)),
    skinMat
  );
  cranium.scale.set(0.95, 1.08, 0.98);
  cranium.position.set(0, 0.18, 0);
  cranium.castShadow = true;
  headPivot.add(cranium);

  // Çene konturu
  const jaw = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.175, highDetail ? 18 : 12, 12)),
    skinMat
  );
  jaw.scale.set(0.96, 0.82, 0.92);
  jaw.position.set(0, 0.05, 0.045);
  headPivot.add(jaw);

  // Kulaklar
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 10, 10)), skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(side * 0.252, 0.16, -0.01);
    headPivot.add(ear);
  }

  // Burun
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, 0.08, 10)), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.145, 0.262);
  headPivot.add(nose);

  // Gözler (sklera + iris + bebek + canlı parıltı + göz kapağı + kaş)
  const scleraMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.15 }));
  const irisMat = trackMat(new THREE.MeshStandardMaterial({ color: look.eyeColor, roughness: 0.2 }));
  const pupilMat = trackMat(new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.08 }));
  const glintMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));

  const eyelids: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.095, 0.195, 0.215);
    headPivot.add(eyeGroup);

    const sclera = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 14, 12)), scleraMat);
    sclera.scale.set(1.12, 0.96, 0.72);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 12, 10)), irisMat);
    iris.position.set(0, 0, 0.022);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 10, 8)), pupilMat);
    pupil.position.set(0, 0, 0.038);
    eyeGroup.add(pupil);

    const glint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0075, 6, 6)), glintMat);
    glint.position.set(0.01, 0.011, 0.046);
    eyeGroup.add(glint);

    // Kırpan üst göz kapağı
    const eyelid = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.048, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      skinMat
    );
    eyelid.scale.set(1.14, 1.0, 0.78);
    eyelid.rotation.x = -Math.PI * 0.36; // Açık başlangıç
    eyeGroup.add(eyelid);
    eyelids.push(eyelid);

    // İfadeli kaş
    const brow = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.012, 0.068, 4, 8)), hairMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(side * 0.095, 0.268, 0.238);
    headPivot.add(brow);
    brows.push(brow);
  }

  // Konuşma ve tepki dudak/ağız mesh'i
  const mouthMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7a2c38', roughness: 0.45 }));
  const mouthMesh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.016, 0.056, 6, 10)), mouthMat);
  mouthMesh.rotation.z = Math.PI / 2;
  mouthMesh.position.set(0, 0.065, 0.225);
  headPivot.add(mouthMesh);

  // ── 4) ÇOK PARÇALI SAÇ MODELLERİ & AKSESUARLAR ──
  const hairBase = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.285, highDetail ? 24 : 14, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hairMat
  );
  hairBase.scale.set(0.98, 1.08, 1.02);
  hairBase.position.set(0, 0.21, -0.015);
  hairBase.rotation.x = -0.18;
  hairBase.castShadow = true;
  headPivot.add(hairBase);

  if (look.hairStyle === 0) {
    // Hacimli dalgalı pompadour
    const crest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 14, 12)), hairMat);
    crest.scale.set(1.15, 0.72, 1.35);
    crest.position.set(0.02, 0.42, 0.08);
    headPivot.add(crest);
  } else if (look.hairStyle === 1) {
    // Yüksek topuz + yan perçemler
    const bun = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.135, 14, 12)), hairMat);
    bun.position.set(0, 0.46, -0.12);
    headPivot.add(bun);
    for (const s of [-1, 1]) {
      const bang = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.048, 0.16, 4, 8)), hairMat);
      bang.position.set(s * 0.22, 0.16, 0.08);
      bang.rotation.z = s * 0.18;
      headPivot.add(bang);
    }
  } else if (look.hairStyle === 2) {
    // Kıvırcık hacimli kafe saçları
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 6) * Math.PI - Math.PI / 2;
      const puff = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 10, 10)), hairMat);
      puff.position.set(Math.sin(a) * 0.24, 0.32 + Math.cos(a) * 0.1, Math.cos(a) * 0.08 - 0.03);
      headPivot.add(puff);
    }
  } else if (look.hairStyle === 3) {
    // Omuz hizası dalgalı bob
    for (const s of [-1, 1]) {
      const lock = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.085, 0.26, 6, 10)), hairMat);
      lock.position.set(s * 0.24, 0.11, -0.02);
      lock.rotation.z = s * 0.12;
      headPivot.add(lock);
    }
    const backHair = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 14)), hairMat);
    backHair.position.set(0, 0.1, -0.13);
    headPivot.add(backHair);
  } else if (look.hairStyle === 4) {
    // Yandan ayrık modern kahkül
    const sweep = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.075, 0.22, 6, 10)), hairMat);
    sweep.rotation.z = 1.25;
    sweep.position.set(-0.04, 0.36, 0.16);
    headPivot.add(sweep);
  } else {
    // Klasik arkaya taranmış stil
    const backSweep = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 14, 12)), hairMat);
    backSweep.scale.set(1.05, 0.85, 1.2);
    backSweep.position.set(0, 0.34, -0.06);
    headPivot.add(backSweep);
  }

  // Aksesuarlar (altın gözlük, kurdele, fötr şapka)
  if (look.accessory === 'glasses') {
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.064, 0.009, 8, 20)), brassMat);
      rim.position.set(s * 0.095, 0.195, 0.262);
      headPivot.add(rim);
    }
    const bridge = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.065, 6)), brassMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.2, 0.265);
    headPivot.add(bridge);
  } else if (look.accessory === 'ribbon') {
    const ribbonMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9f1239', roughness: 0.45 }));
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.065, 0.11, 6)), ribbonMat);
      loop.rotation.z = s * 1.15;
      loop.position.set(-0.22 + s * 0.045, 0.38, 0.06);
      headPivot.add(loop);
    }
  } else if (look.accessory === 'hat') {
    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.39, 0.4, 0.025, 22)), vestMat);
    brim.position.set(0, 0.41, 0);
    brim.rotation.x = -0.08;
    headPivot.add(brim);
    const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 0.21, 20)), vestMat);
    crown.position.set(0, 0.51, -0.01);
    crown.rotation.x = -0.08;
    headPivot.add(crown);
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.262, 0.262, 0.042, 20)), brassMat);
    band.position.set(0, 0.435, -0.005);
    headPivot.add(band);
  }

  // ── 5) EKLEMLİ KOLLAR VE ELLERDE TUTULAN 3D KART YELPAZESİ ──
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.59, 0.02);
    torsoPivot.add(shoulder);

    const upperArm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.072, 0.24, 6, 12)), shirtMat);
    upperArm.position.set(0, -0.15, 0.03);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.3, 0.05);
    shoulder.add(forearmPivot);

    const forearm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.058, 0.22, 6, 10)), shirtMat);
    forearm.position.set(0, -0.11, 0.09);
    forearm.rotation.x = -Math.PI * 0.36;
    forearm.castShadow = true;
    forearmPivot.add(forearm);

    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 12, 10)), gloveMat);
    hand.scale.set(0.88, 0.72, 1.25);
    hand.position.set(0, -0.17, 0.24);
    forearmPivot.add(hand);

    return { shoulder, forearm: forearmPivot };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Sol elin önünde fiziksel 3D kart yelpazesi (5 adede kadar kart dinamik görünür)
  const handCardsGroup = new THREE.Group();
  handCardsGroup.position.set(0.08, -0.11, 0.31);
  leftArm.forearm.add(handCardsGroup);

  const cardEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.3, metalness: 0.8 })
  );
  const cardBackMat = trackMat(
    new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.38, metalness: 0.12 })
  );
  const cardGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.26, 0.008));
  const handCardMeshes: THREE.Mesh[] = [];

  for (let i = 0; i < 5; i += 1) {
    const cm = new THREE.Mesh(cardGeo, [
      cardEdgeMat,
      cardEdgeMat,
      cardEdgeMat,
      cardEdgeMat,
      cardBackMat,
      cardBackMat,
    ]);
    cm.castShadow = true;
    handCardsGroup.add(cm);
    handCardMeshes.push(cm);
  }

  // ── 6) KARAKTER ÜSTÜ REKA PROFİL ROZETİ ──
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 512;
  badgeCanvas.height = 190;
  const badgeTex = new THREE.CanvasTexture(badgeCanvas);
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  const badgeMat = trackMat(
    new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthTest: false,
    })
  );
  const badgeSprite = new THREE.Sprite(badgeMat);
  badgeSprite.scale.set(1.75, 0.65, 1);
  badgeSprite.position.set(0, 2.15, 0.05);
  root.add(badgeSprite);

  const rig: SeatedLiarCharacterRig = {
    playerId: player.id,
    root,
    torsoPivot,
    headPivot,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftForearm: leftArm.forearm,
    rightForearm: rightArm.forearm,
    leftEyelid: eyelids[0],
    rightEyelid: eyelids[1],
    leftBrow: brows[0],
    rightBrow: brows[1],
    mouthMesh,
    handCardsGroup,
    handCardMeshes,
    badgeSprite,
    badgeCanvas,
    badgeTex,
    turnHaloMat,
    allMaterials,
    detailGroup,
    blinkTimer: 1.8 + Math.random() * 2.5,
    blinkPhase: 0,
    animTime: Math.random() * Math.PI * 2,
    lastBadgeKey: '',
    lastAnimState: 'idle',
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      badgeTex.dispose();
    },
  };

  syncCharacterCardsFan(rig, player.cardCount, player.isAlive);
  return rig;
}

export function syncCharacterCardsFan(
  rig: SeatedLiarCharacterRig,
  cardCount: number,
  isAlive: boolean
) {
  const n = isAlive ? Math.max(0, Math.min(5, cardCount)) : 0;
  rig.handCardMeshes.forEach((mesh, idx) => {
    if (idx < n) {
      mesh.visible = true;
      const mid = (n - 1) / 2;
      const rel = idx - mid;
      mesh.position.set(rel * 0.058, -Math.abs(rel) * 0.012, idx * 0.009);
      mesh.rotation.set(-0.22, 0.14, -rel * 0.17);
    } else {
      mesh.visible = false;
    }
  });
}

export function syncCharacterBadge(
  rig: SeatedLiarCharacterRig,
  player: LiarCafeScenePlayer,
  opts: { isTurn: boolean; isPunished: boolean }
) {
  const key = [
    player.displayName,
    player.avatarUrl || '',
    player.isAlive ? 1 : 0,
    player.cardCount,
    player.bombWiresLeft,
    player.isSpeaking ? 1 : 0,
    player.micActive ? 1 : 0,
    player.emoteEmoji || '',
    player.speechBubble || '',
    opts.isTurn ? 1 : 0,
    opts.isPunished ? 1 : 0,
  ].join('|');

  if (rig.lastBadgeKey === key) return;
  rig.lastBadgeKey = key;

  drawPlayerOverheadBadge(rig.badgeCanvas, player, {
    ...opts,
    onImageLoaded: () => {
      rig.lastBadgeKey = '';
      drawPlayerOverheadBadge(rig.badgeCanvas, player, opts);
      rig.badgeTex.needsUpdate = true;
    },
  });
  rig.badgeTex.needsUpdate = true;
}

/**
 * Her karede 11 karakter animasyon durumunu, göz kırpmayı, dudak senkronizasyonunu
 * ve doğal nefes hareketini akıcı biçimde uygular.
 */
export function updateSeatedCharacterAnimation(
  rig: SeatedLiarCharacterRig,
  dt: number,
  player: LiarCafeScenePlayer,
  isTurn: boolean,
  isPunished: boolean,
  qualityLodHigh: boolean
) {
  rig.animTime += dt;
  const t = rig.animTime;
  const lerpK = Math.min(1, dt * 7.5);
  rig.detailGroup.visible = qualityLodHigh;

  // Sıra halkası nabzı
  const targetHalo = !player.isAlive ? 0 : isPunished ? 0.72 : isTurn ? 0.58 + Math.sin(t * 4) * 0.18 : 0;
  rig.turnHaloMat.color.set(isPunished ? '#f43f5e' : '#fbbf24');
  rig.turnHaloMat.opacity += (targetHalo - rig.turnHaloMat.opacity) * lerpK;

  // Elenme karartma stili
  if (!player.isAlive) {
    for (const m of rig.allMaterials) {
      if (!m.transparent) {
        m.transparent = true;
        m.opacity = 0.52;
        m.needsUpdate = true;
      }
    }
  } else {
    for (const m of rig.allMaterials) {
      if (m.transparent) {
        m.transparent = false;
        m.opacity = 1;
        m.needsUpdate = true;
      }
    }
  }

  // Spontan göz kırpma
  rig.blinkTimer -= dt;
  if (rig.blinkTimer <= 0 && rig.blinkPhase <= 0) {
    rig.blinkPhase = 0.18;
    rig.blinkTimer = 2.4 + Math.random() * 3.4;
  }
  let eyelidRotX = -Math.PI * 0.36;
  if (rig.blinkPhase > 0) {
    rig.blinkPhase = Math.max(0, rig.blinkPhase - dt);
    const p = Math.sin((rig.blinkPhase / 0.18) * Math.PI);
    eyelidRotX = -Math.PI * 0.36 + p * 0.85;
  }

  // Hedef poz değişkenleri
  let torsoRotX = Math.sin(t * 1.4) * 0.025;
  let torsoRotZ = Math.cos(t * 0.9) * 0.02;
  let torsoY = 0.56 + Math.sin(t * 2.1) * 0.012;
  let headRotX = 0.04 + Math.sin(t * 1.2) * 0.03;
  let headRotY = Math.sin(t * 0.65) * 0.14;
  let headRotZ = Math.cos(t * 0.8) * 0.03;

  // Sol kol genelde kart yelpazesini tutar
  let lShoulderX = -0.35;
  let lShoulderZ = 0.22;
  let lForearmX = -0.58;

  // Sağ kol duruma göre hareket eder
  let rShoulderX = -0.18;
  let rShoulderZ = -0.18;
  let rForearmX = -0.4;

  let browOffsetY = 0;
  let browTilt = 0;
  let mouthScaleY = 0.7;
  let mouthScaleX = 1.0;

  const effectiveState: LiarCafeAvatarAnimState = !player.isAlive
    ? 'eliminated'
    : player.isSpeaking && player.animState === 'idle'
      ? 'speak'
      : player.animState;

  switch (effectiveState) {
    case 'inspect_cards':
      torsoRotX = 0.1;
      headRotX = 0.26;
      headRotY = -0.14 + Math.sin(t * 2.2) * 0.08;
      lShoulderX = -0.55;
      lForearmX = -0.78;
      rShoulderX = -0.35;
      rForearmX = -0.62;
      break;

    case 'play_card':
      torsoRotX = 0.22;
      headRotX = 0.18;
      headRotY = 0;
      rShoulderX = -1.08 + Math.sin(t * 8) * 0.12;
      rShoulderZ = 0.16;
      rForearmX = -0.25;
      break;

    case 'suspect':
      torsoRotX = 0.18;
      headRotX = 0.05;
      headRotY = Math.sin(t * 1.5) * 0.2;
      headRotZ = 0.09;
      // Çeneye yaslanan düşünceli sağ el (referans görseldeki kurt/geyik pozu!)
      rShoulderX = -0.82;
      rShoulderZ = 0.26;
      rForearmX = -1.05;
      browOffsetY = -0.015;
      browTilt = 0.28;
      mouthScaleX = 0.82;
      break;

    case 'laugh':
      torsoRotX = -0.1 + Math.sin(t * 11) * 0.04;
      torsoY = 0.56 + Math.abs(Math.sin(t * 11)) * 0.032;
      headRotX = -0.18 + Math.sin(t * 11) * 0.06;
      rShoulderX = -0.35;
      rForearmX = -0.75 + Math.sin(t * 11) * 0.14;
      browOffsetY = 0.018;
      mouthScaleY = 1.65 + Math.sin(t * 14) * 0.35;
      mouthScaleX = 1.25;
      break;

    case 'shock':
      torsoRotX = -0.18;
      headRotX = -0.1;
      headRotY = Math.sin(t * 18) * 0.04;
      lShoulderX = -0.75;
      lShoulderZ = 0.45;
      rShoulderX = -0.75;
      rShoulderZ = -0.45;
      browOffsetY = 0.032;
      browTilt = -0.22;
      eyelidRotX = -Math.PI * 0.48;
      mouthScaleY = 2.1;
      mouthScaleX = 0.78;
      break;

    case 'speak': {
      // Konuşan oyuncu diğerlerine göre belirgin şekilde daha hareketli + dudak senkronizasyonu!
      const talk = Math.abs(Math.sin(t * 13.5)) * 0.7 + Math.abs(Math.cos(t * 8.2)) * 0.3;
      torsoRotX = 0.09 + Math.sin(t * 3.8) * 0.045;
      torsoRotZ = Math.sin(t * 2.5) * 0.05;
      headRotX = 0.04 + Math.sin(t * 5.2) * 0.09;
      headRotY = Math.sin(t * 2.9) * 0.22;
      rShoulderX = -0.58 + Math.sin(t * 6.5) * 0.22;
      rShoulderZ = -0.22 + Math.cos(t * 4.2) * 0.15;
      rForearmX = -0.75 + Math.sin(t * 7.2) * 0.22;
      browOffsetY = talk * 0.015;
      mouthScaleY = 0.75 + talk * 1.55;
      mouthScaleX = 0.95 + talk * 0.22;
      break;
    }

    case 'reach_bomb':
      torsoRotX = 0.28;
      headRotX = 0.32;
      headRotY = 0;
      rShoulderX = -1.15;
      rShoulderZ = 0.14;
      rForearmX = -0.3;
      browOffsetY = -0.012;
      browTilt = 0.2;
      break;

    case 'cut_wire':
      torsoRotX = 0.3;
      headRotX = 0.34;
      rShoulderX = -1.18 + Math.sin(t * 14) * 0.05;
      rShoulderZ = 0.16;
      rForearmX = -0.35 + Math.cos(t * 14) * 0.08;
      browTilt = 0.32;
      mouthScaleX = 0.75;
      break;

    case 'eliminated':
      torsoRotX = -0.24;
      torsoRotZ = 0.14;
      torsoY = 0.5;
      headRotX = 0.22;
      headRotZ = 0.24;
      lShoulderX = 0.1;
      rShoulderX = 0.1;
      eyelidRotX = 0.22; // Gözler kapalı
      mouthScaleY = 0.45;
      break;

    case 'victory':
      torsoRotX = -0.05;
      torsoY = 0.58 + Math.abs(Math.sin(t * 6)) * 0.055;
      headRotX = -0.12;
      headRotY = Math.sin(t * 3.5) * 0.24;
      lShoulderX = -2.35 + Math.sin(t * 7) * 0.18;
      lShoulderZ = 0.45;
      rShoulderX = -2.35 + Math.cos(t * 7) * 0.18;
      rShoulderZ = -0.45;
      browOffsetY = 0.02;
      mouthScaleY = 1.75;
      mouthScaleX = 1.25;
      break;

    default:
      break;
  }

  // Pürüzsüz interpolasyon
  rig.torsoPivot.rotation.x += (torsoRotX - rig.torsoPivot.rotation.x) * lerpK;
  rig.torsoPivot.rotation.z += (torsoRotZ - rig.torsoPivot.rotation.z) * lerpK;
  rig.torsoPivot.position.y += (torsoY - rig.torsoPivot.position.y) * lerpK;

  rig.headPivot.rotation.x += (headRotX - rig.headPivot.rotation.x) * lerpK;
  rig.headPivot.rotation.y += (headRotY - rig.headPivot.rotation.y) * lerpK;
  rig.headPivot.rotation.z += (headRotZ - rig.headPivot.rotation.z) * lerpK;

  rig.leftShoulder.rotation.x += (lShoulderX - rig.leftShoulder.rotation.x) * lerpK;
  rig.leftShoulder.rotation.z += (lShoulderZ - rig.leftShoulder.rotation.z) * lerpK;
  rig.leftForearm.rotation.x += (lForearmX - rig.leftForearm.rotation.x) * lerpK;

  rig.rightShoulder.rotation.x += (rShoulderX - rig.rightShoulder.rotation.x) * lerpK;
  rig.rightShoulder.rotation.z += (rShoulderZ - rig.rightShoulder.rotation.z) * lerpK;
  rig.rightForearm.rotation.x += (rForearmX - rig.rightForearm.rotation.x) * lerpK;

  rig.leftEyelid.rotation.x += (eyelidRotX - rig.leftEyelid.rotation.x) * Math.min(1, dt * 22);
  rig.rightEyelid.rotation.x += (eyelidRotX - rig.rightEyelid.rotation.x) * Math.min(1, dt * 22);

  rig.leftBrow.position.y += (0.268 + browOffsetY - rig.leftBrow.position.y) * lerpK;
  rig.rightBrow.position.y += (0.268 + browOffsetY - rig.rightBrow.position.y) * lerpK;
  rig.leftBrow.rotation.z += (Math.PI / 2 - browTilt - rig.leftBrow.rotation.z) * lerpK;
  rig.rightBrow.rotation.z += (Math.PI / 2 + browTilt - rig.rightBrow.rotation.z) * lerpK;

  rig.mouthMesh.scale.y += (mouthScaleY - rig.mouthMesh.scale.y) * Math.min(1, dt * 18);
  rig.mouthMesh.scale.x += (mouthScaleX - rig.mouthMesh.scale.x) * Math.min(1, dt * 18);
}
