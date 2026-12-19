import * as THREE from 'three';
import type { VampireEmoteId, VampirePlayerEntity } from './types';

/**
 * Paylaşılan düşük poligonlu 3D avatar geometri havuzu (Object / Geometry Pooling).
 * 20 oyuncu aynı anda haritadayken mobil GPU bellek ve çizim maliyetini minimumda tutar.
 */
export interface SharedAvatarGeometryPool {
  head: THREE.SphereGeometry;
  torso: THREE.CylinderGeometry;
  arm: THREE.CapsuleGeometry;
  leg: THREE.CapsuleGeometry;
  eye: THREE.SphereGeometry;
  hairCap: THREE.SphereGeometry;
  hairBun: THREE.SphereGeometry;
  hatBrim: THREE.CylinderGeometry;
  hatTop: THREE.CylinderGeometry;
  scarf: THREE.TorusGeometry;
  glassesLens: THREE.TorusGeometry;
  crown: THREE.ConeGeometry;
  shadow: THREE.CircleGeometry;
  speakRing: THREE.RingGeometry;
  dispose: () => void;
}

export function createSharedAvatarGeometryPool(): SharedAvatarGeometryPool {
  const pool: SharedAvatarGeometryPool = {
    head: new THREE.SphereGeometry(0.32, 16, 14),
    torso: new THREE.CylinderGeometry(0.21, 0.27, 0.56, 12),
    arm: new THREE.CapsuleGeometry(0.075, 0.26, 4, 8),
    leg: new THREE.CapsuleGeometry(0.085, 0.26, 4, 8),
    eye: new THREE.SphereGeometry(0.036, 8, 8),
    hairCap: new THREE.SphereGeometry(0.34, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairBun: new THREE.SphereGeometry(0.14, 10, 10),
    hatBrim: new THREE.CylinderGeometry(0.46, 0.46, 0.04, 14),
    hatTop: new THREE.CylinderGeometry(0.24, 0.29, 0.24, 14),
    scarf: new THREE.TorusGeometry(0.22, 0.055, 8, 16),
    glassesLens: new THREE.TorusGeometry(0.068, 0.015, 6, 12),
    crown: new THREE.ConeGeometry(0.18, 0.22, 5),
    shadow: new THREE.CircleGeometry(0.44, 16),
    speakRing: new THREE.RingGeometry(0.46, 0.58, 24),
    dispose: () => {
      pool.head.dispose();
      pool.torso.dispose();
      pool.arm.dispose();
      pool.leg.dispose();
      pool.eye.dispose();
      pool.hairCap.dispose();
      pool.hairBun.dispose();
      pool.hatBrim.dispose();
      pool.hatTop.dispose();
      pool.scarf.dispose();
      pool.glassesLens.dispose();
      pool.crown.dispose();
      pool.shadow.dispose();
      pool.speakRing.dispose();
    },
  };
  return pool;
}

export const EMOTE_EMOJI_MAP: Record<VampireEmoteId, string> = {
  wave: '👋',
  cheer: '🎉',
  suspect: '🤔',
  shock: '😱',
  laugh: '😂',
};

function drawNameplateCanvas(
  canvas: HTMLCanvasElement,
  player: VampirePlayerEntity,
  opts: { showReady: boolean; revealVampireBadge: boolean; emoteEmoji: string | null }
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Emote balonu (varsa en üstte!)
  if (opts.emoteEmoji) {
    ctx.fillStyle = 'rgba(18, 28, 48, 0.92)';
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(160, 38, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.emoteEmoji, 160, 40);
  }

  // Ana yarı saydam Reka isim etiketi
  const boxY = 74;
  const boxH = 54;
  ctx.fillStyle = player.isGhost
    ? 'rgba(36, 26, 62, 0.78)'
    : opts.revealVampireBadge
      ? 'rgba(72, 14, 28, 0.9)'
      : 'rgba(15, 24, 40, 0.86)';
  ctx.strokeStyle = player.isGhost
    ? '#a78bfa'
    : opts.revealVampireBadge
      ? '#fb7185'
      : player.isReady && opts.showReady
        ? '#34d399'
        : 'rgba(186, 218, 245, 0.55)';
  ctx.lineWidth = 3;

  const r = 16;
  ctx.beginPath();
  ctx.moveTo(18 + r, boxY);
  ctx.lineTo(302 - r, boxY);
  ctx.quadraticCurveTo(302, boxY, 302, boxY + r);
  ctx.lineTo(302, boxY + boxH - r);
  ctx.quadraticCurveTo(302, boxY + boxH, 302 - r, boxY + boxH);
  ctx.lineTo(18 + r, boxY + boxH);
  ctx.quadraticCurveTo(18, boxY + boxH, 18, boxY + boxH - r);
  ctx.lineTo(18, boxY + r);
  ctx.quadraticCurveTo(18, boxY, 18 + r, boxY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sol dairesel numara / avatar rozeti
  ctx.fillStyle = opts.revealVampireBadge ? '#e11d48' : player.cosmetics.outfitColor;
  ctx.beginPath();
  ctx.arc(46, boxY + boxH / 2, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.seatNumber), 46, boxY + boxH / 2 + 1);

  // Kullanıcı adı + Durum ikonu
  const badgeSuffix = player.isGhost
    ? ' 👻'
    : opts.revealVampireBadge
      ? ' 🦇'
      : opts.showReady && player.isReady
        ? ' ✓'
        : player.isAfk
          ? ' (AFK)'
          : '';
  const display = `${player.displayName.slice(0, 12)}${badgeSuffix}`;
  ctx.fillStyle = '#f4f8fa';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(display, 74, boxY + boxH / 2 + 1, 214);
}

export interface AvatarRig {
  id: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  detailGroup: THREE.Group; // LOD: uzakta gizlenir
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  speakRing: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameTex: THREE.CanvasTexture;
  materials: THREE.MeshStandardMaterial[];
  lastBadgeKey: string;
  walkPhase: number;
  jumpOffset: number;
  jumpVel: number;
  curX: number;
  curZ: number;
  curYaw: number;
  dispose: () => void;
}

export function createStylizedAvatarRig(
  player: VampirePlayerEntity,
  geos: SharedAvatarGeometryPool
): AvatarRig {
  const root = new THREE.Group();
  root.position.set(player.x, 0, player.z);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const c = player.cosmetics;
  const skinMat = new THREE.MeshStandardMaterial({ color: c.skinTone, roughness: 0.62 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: c.outfitColor, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: c.accentColor, roughness: 0.5 });
  const hairMat = new THREE.MeshStandardMaterial({ color: c.hairColor, roughness: 0.65 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#141923', roughness: 0.25 });
  const darkPantMat = new THREE.MeshStandardMaterial({ color: '#1e2636', roughness: 0.8 });

  const materials = [skinMat, outfitMat, accentMat, hairMat, eyeMat, darkPantMat];

  // Zemin gölgesi
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#050811',
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(geos.shadow, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  // Sesli sohbet konuşma halkası
  const speakRingMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const speakRing = new THREE.Mesh(geos.speakRing, speakRingMat);
  speakRing.rotation.x = -Math.PI / 2;
  speakRing.position.y = 0.04;
  root.add(speakRing);

  // Bacaklar
  const leftLeg = new THREE.Mesh(geos.leg, darkPantMat);
  leftLeg.position.set(-0.11, 0.24, 0);
  leftLeg.castShadow = true;
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(geos.leg, darkPantMat);
  rightLeg.position.set(0.11, 0.24, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(rightLeg);

  // Gövde (Stilize pelerin / ceket formu)
  const torso = new THREE.Mesh(geos.torso, outfitMat);
  torso.position.y = 0.7;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Kollar
  const leftArm = new THREE.Mesh(geos.arm, outfitMat);
  leftArm.position.set(-0.3, 0.72, 0);
  leftArm.rotation.z = 0.14;
  leftArm.castShadow = true;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(geos.arm, outfitMat);
  rightArm.position.set(0.3, 0.72, 0);
  rightArm.rotation.z = -0.14;
  rightArm.castShadow = true;
  bodyPivot.add(rightArm);

  // Kafa (hafif büyük stilize oran)
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.26;
  bodyPivot.add(headGroup);

  const headMesh = new THREE.Mesh(geos.head, skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Saç stili
  const hairCap = new THREE.Mesh(geos.hairCap, hairMat);
  hairCap.position.y = 0.03;
  hairCap.rotation.x = -0.18;
  headGroup.add(hairCap);

  if (c.hairStyle === 1 || c.hairStyle === 4) {
    const bun = new THREE.Mesh(geos.hairBun, hairMat);
    bun.position.set(0, 0.24, -0.2);
    headGroup.add(bun);
  } else if (c.hairStyle === 2 || c.hairStyle === 5) {
    for (const side of [-1, 1]) {
      const tuft = new THREE.Mesh(geos.hairBun, hairMat);
      tuft.scale.set(0.75, 1.35, 0.85);
      tuft.position.set(side * 0.26, -0.04, -0.06);
      headGroup.add(tuft);
    }
  }

  // LOD Detay Grubu (gözler, aksesuarlar — 20m ötede gizlenerek mobil FPS artırılır)
  const detailGroup = new THREE.Group();
  headGroup.add(detailGroup);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geos.eye, eyeMat);
    eye.position.set(side * 0.11, 0.02, 0.29);
    detailGroup.add(eye);
  }

  if (c.accessory === 'hat') {
    const brim = new THREE.Mesh(geos.hatBrim, outfitMat);
    brim.position.y = 0.24;
    detailGroup.add(brim);
    const top = new THREE.Mesh(geos.hatTop, outfitMat);
    top.position.y = 0.36;
    detailGroup.add(top);
  } else if (c.accessory === 'glasses') {
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(geos.glassesLens, accentMat);
      lens.position.set(side * 0.11, 0.02, 0.32);
      detailGroup.add(lens);
    }
  } else if (c.accessory === 'scarf') {
    const scarf = new THREE.Mesh(geos.scarf, accentMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.28;
    detailGroup.add(scarf);
  } else if (c.accessory === 'hood') {
    const hood = new THREE.Mesh(geos.hairCap, outfitMat);
    hood.scale.set(1.16, 1.15, 1.16);
    hood.position.set(0, 0.02, -0.04);
    detailGroup.add(hood);
  } else if (c.accessory === 'crown') {
    const crown = new THREE.Mesh(geos.crown, accentMat);
    crown.position.y = 0.4;
    detailGroup.add(crown);
  }

  // Üstte süzülen isim + hazır durumu + emote tabelası
  const nameCanvas = document.createElement('canvas');
  nameCanvas.width = 320;
  nameCanvas.height = 140;
  drawNameplateCanvas(nameCanvas, player, {
    showReady: true,
    revealVampireBadge: false,
    emoteEmoji: null,
  });
  const nameTex = new THREE.CanvasTexture(nameCanvas);
  nameTex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({
    map: nameTex,
    transparent: true,
    depthTest: false,
  });
  const nameSprite = new THREE.Sprite(spriteMat);
  nameSprite.scale.set(1.85, 0.82, 1);
  nameSprite.position.y = 2.02;
  root.add(nameSprite);

  return {
    id: player.id,
    root,
    bodyPivot,
    headGroup,
    detailGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    speakRing,
    shadowMesh,
    nameSprite,
    nameCanvas,
    nameTex,
    materials,
    lastBadgeKey: '',
    walkPhase: Math.random() * Math.PI * 2,
    jumpOffset: 0,
    jumpVel: 0,
    curX: player.x,
    curZ: player.z,
    curYaw: player.yaw,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      shadowMat.dispose();
      speakRingMat.dispose();
      spriteMat.dispose();
      nameTex.dispose();
    },
  };
}

export function syncAvatarNameplate(
  rig: AvatarRig,
  player: VampirePlayerEntity,
  opts: { showReady: boolean; revealVampireBadge: boolean; emoteEmoji: string | null }
) {
  const key = `${player.displayName}|${player.seatNumber}|${player.isReady}|${player.isGhost}|${player.isAfk}|${opts.showReady}|${opts.revealVampireBadge}|${opts.emoteEmoji || ''}`;
  if (rig.lastBadgeKey === key) return;
  rig.lastBadgeKey = key;
  drawNameplateCanvas(rig.nameCanvas, player, opts);
  rig.nameTex.needsUpdate = true;
}

export function applyAvatarGhostStyle(rig: AvatarRig, isGhost: boolean, viewerCanSeeGhost: boolean) {
  if (!isGhost) {
    rig.root.visible = true;
    rig.shadowMesh.visible = true;
    for (const m of rig.materials) {
      if (m.transparent) {
        m.transparent = false;
        m.opacity = 1;
        m.emissive.set('#000000');
        m.emissiveIntensity = 0;
        m.needsUpdate = true;
      }
    }
    return;
  }

  // Hayalet oyuncular yaşayanlara görünmez, yalnızca diğer hayaletlere görünür!
  rig.root.visible = viewerCanSeeGhost;
  rig.shadowMesh.visible = false;
  for (const m of rig.materials) {
    if (!m.transparent) {
      m.transparent = true;
      m.opacity = 0.44;
      m.emissive.set('#7c6df2');
      m.emissiveIntensity = 0.48;
      m.needsUpdate = true;
    }
  }
}
