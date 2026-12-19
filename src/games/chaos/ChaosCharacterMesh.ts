import * as THREE from 'three';
import type { ChaosAnimState, ChaosCharacterCosmetics } from './types';

/**
 * Original Cute Stylized 3D Reka Toy Mascot Character Builder & Procedural Animator.
 * Distinct silhouette (plush toy proportions with cute rounded head/body collar, expressive eyes,
 * glossy vinyl patterns, 10 sculpted 3D hats, 6 back accessories, squash-and-stretch animations!).
 */

export interface ChaosCharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyeLeft: THREE.Mesh;
  eyeRight: THREE.Mesh;
  updateAnimation: (anim: ChaosAnimState, timeSec: number, speed: number) => void;
  dispose: () => void;
}

function createCharacterBodyTexture(cos: ChaosCharacterCosmetics): THREE.CanvasTexture {
  const W = 128;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = cos.primaryColor;
  ctx.fillRect(0, 0, W, H);

  if (cos.pattern === 'stripes') {
    ctx.fillStyle = cos.secondaryColor;
    for (let y = 0; y < H; y += 26) ctx.fillRect(0, y, W, 11);
  } else if (cos.pattern === 'chevron') {
    ctx.fillStyle = cos.secondaryColor;
    for (let y = 16; y < H; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y + 18);
      ctx.lineTo(W / 2, y);
      ctx.lineTo(W, y + 18);
      ctx.lineTo(W, y + 28);
      ctx.lineTo(W / 2, y + 10);
      ctx.lineTo(0, y + 28);
      ctx.closePath();
      ctx.fill();
    }
  } else if (cos.pattern === 'spots') {
    ctx.fillStyle = cos.secondaryColor;
    for (let y = 18; y < H; y += 32) {
      for (let x = 18; x < W; x += 32) {
        ctx.beginPath();
        ctx.arc(x + ((y / 32) % 2) * 14, y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (cos.pattern === 'stars') {
    ctx.fillStyle = cos.secondaryColor;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(((i * 37) % 100) + 14, ((i * 53) % 100) + 14, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (cos.pattern === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, cos.primaryColor);
    g.addColorStop(0.5, cos.secondaryColor);
    g.addColorStop(1, '#38bdf8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameTagSprite(name: string, isMe: boolean): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isMe ? 'rgba(255, 225, 77, 0.94)' : 'rgba(13, 34, 74, 0.78)';
  ctx.strokeStyle = isMe ? '#0d224a' : 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 6, 240, 44, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isMe ? '#0d224a' : '#ffffff';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.length > 13 ? `${name.slice(0, 12)}…` : name, 128, 29);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.45, 0.32, 1);
  return sp;
}

export function buildChaosCharacterRig(
  cosmetics: ChaosCharacterCosmetics,
  displayName: string,
  isMe: boolean,
  castShadow: boolean
): ChaosCharacterRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyTex = createCharacterBodyTexture(cosmetics);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: bodyTex,
    roughness: 0.28,
    metalness: 0.08,
    envMapIntensity: 1.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: cosmetics.secondaryColor,
    roughness: 0.25,
    metalness: 0.14,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    color: cosmetics.faceColor,
    roughness: 0.22,
    metalness: 0.04,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.3,
  });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  disposables.push(bodyTex, bodyMat, accentMat, faceMat, eyeMat, whiteMat);

  // Cute plush toy torso + distinct puffy collar + oversized rounded head!
  const torsoGeo = new THREE.CapsuleGeometry(0.35, 0.28, 8, 16);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.y = 0.56;
  torso.castShadow = castShadow;
  bodyPivot.add(torso);

  const collarGeo = new THREE.TorusGeometry(0.32, 0.075, 10, 20);
  const collar = new THREE.Mesh(collarGeo, accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.84;
  bodyPivot.add(collar);

  const headGeo = new THREE.SphereGeometry(0.34, 18, 14);
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.scale.set(1.06, 0.96, 1.0);
  head.position.y = 1.06;
  head.castShadow = castShadow;
  bodyPivot.add(head);

  // Expressive glossy faceplate
  const faceGeo = new THREE.SphereGeometry(0.24, 14, 12);
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.scale.set(1.08, 0.84, 0.52);
  face.position.set(0, 1.04, 0.23);
  bodyPivot.add(face);

  // Big bright cute eyes + white shine dot
  const eyeGeo = new THREE.CapsuleGeometry(0.042, 0.06, 4, 8);
  const shineGeo = new THREE.SphereGeometry(0.018, 6, 6);
  const eyeLeft = new THREE.Mesh(eyeGeo, eyeMat);
  eyeLeft.position.set(-0.085, 1.06, 0.34);
  const shineL = new THREE.Mesh(shineGeo, whiteMat);
  shineL.position.set(0.015, 0.03, 0.032);
  eyeLeft.add(shineL);

  const eyeRight = new THREE.Mesh(eyeGeo, eyeMat);
  eyeRight.position.set(0.085, 1.06, 0.34);
  const shineR = new THREE.Mesh(shineGeo, whiteMat);
  shineR.position.set(0.015, 0.03, 0.032);
  eyeRight.add(shineR);
  bodyPivot.add(eyeLeft, eyeRight);

  // Articulated Arms
  const armGeo = new THREE.CapsuleGeometry(0.105, 0.24, 6, 10);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.42, 0.78, 0);
  const lArmMesh = new THREE.Mesh(armGeo, bodyMat);
  lArmMesh.position.y = -0.14;
  lArmMesh.castShadow = castShadow;
  leftArm.add(lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.42, 0.78, 0);
  const rArmMesh = new THREE.Mesh(armGeo, bodyMat);
  rArmMesh.position.y = -0.14;
  rArmMesh.castShadow = castShadow;
  rightArm.add(rArmMesh);
  bodyPivot.add(leftArm, rightArm);

  // Articulated Stubby Feet/Legs
  const legGeo = new THREE.CapsuleGeometry(0.115, 0.14, 6, 10);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, 0.28, 0);
  const lLegMesh = new THREE.Mesh(legGeo, accentMat);
  lLegMesh.position.y = -0.12;
  lLegMesh.castShadow = castShadow;
  leftLeg.add(lLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, 0.28, 0);
  const rLegMesh = new THREE.Mesh(legGeo, accentMat);
  rLegMesh.position.y = -0.12;
  rLegMesh.castShadow = castShadow;
  rightLeg.add(rLegMesh);
  bodyPivot.add(leftLeg, rightLeg);

  disposables.push(torsoGeo, collarGeo, headGeo, faceGeo, eyeGeo, shineGeo, armGeo, legGeo);

  // 3D Sculpted Hat Headgear
  const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8, roughness: 0.18 });
  disposables.push(goldMat);
  if (cosmetics.hat === 'crown') {
    const cg = new THREE.CylinderGeometry(0.22, 0.18, 0.2, 6);
    const crown = new THREE.Mesh(cg, goldMat);
    crown.position.set(0, 1.42, 0);
    bodyPivot.add(crown);
    disposables.push(cg);
  } else if (cosmetics.hat === 'bunny') {
    const eg = new THREE.CapsuleGeometry(0.075, 0.28, 6, 10);
    const e1 = new THREE.Mesh(eg, accentMat);
    e1.position.set(-0.14, 1.48, 0);
    e1.rotation.z = 0.18;
    const e2 = new THREE.Mesh(eg, accentMat);
    e2.position.set(0.14, 1.48, 0);
    e2.rotation.z = -0.18;
    bodyPivot.add(e1, e2);
    disposables.push(eg);
  } else if (cosmetics.hat === 'viking') {
    const hg = new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const helm = new THREE.Mesh(hg, accentMat);
    helm.position.set(0, 1.12, 0);
    const hornGeo = new THREE.ConeGeometry(0.07, 0.3, 8);
    const h1 = new THREE.Mesh(hornGeo, whiteMat);
    h1.position.set(-0.34, 1.32, 0);
    h1.rotation.z = 0.85;
    const h2 = new THREE.Mesh(hornGeo, whiteMat);
    h2.position.set(0.34, 1.32, 0);
    h2.rotation.z = -0.85;
    bodyPivot.add(helm, h1, h2);
    disposables.push(hg, hornGeo);
  } else if (cosmetics.hat === 'wizard') {
    const wg = new THREE.ConeGeometry(0.32, 0.55, 14);
    const wiz = new THREE.Mesh(wg, accentMat);
    wiz.position.set(0, 1.56, 0);
    bodyPivot.add(wiz);
    disposables.push(wg);
  } else if (cosmetics.hat === 'halo') {
    const hlg = new THREE.TorusGeometry(0.24, 0.04, 10, 24);
    const halo = new THREE.Mesh(hlg, goldMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.54, 0);
    bodyPivot.add(halo);
    disposables.push(hlg);
  } else if (cosmetics.hat === 'visor' || cosmetics.hat === 'astro') {
    const vg = new THREE.BoxGeometry(0.46, 0.14, 0.14);
    const vMat = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.1 });
    const vis = new THREE.Mesh(vg, vMat);
    vis.position.set(0, 1.07, 0.34);
    bodyPivot.add(vis);
    disposables.push(vg, vMat);
  } else if (cosmetics.hat === 'pirate' || cosmetics.hat === 'dino') {
    const pg = new THREE.BoxGeometry(0.56, 0.2, 0.38);
    const pMat = new THREE.MeshStandardMaterial({ color: cosmetics.hat === 'pirate' ? '#1e293b' : '#22c55e', roughness: 0.4 });
    const ph = new THREE.Mesh(pg, pMat);
    ph.position.set(0, 1.4, 0);
    bodyPivot.add(ph);
    disposables.push(pg, pMat);
  }

  // 3D Back Accessory
  if (cosmetics.back === 'cape') {
    const cg = new THREE.BoxGeometry(0.54, 0.62, 0.06);
    const cape = new THREE.Mesh(cg, accentMat);
    cape.position.set(0, 0.58, -0.36);
    cape.rotation.x = 0.24;
    bodyPivot.add(cape);
    disposables.push(cg);
  } else if (cosmetics.back === 'jetpack') {
    const jg = new THREE.CylinderGeometry(0.11, 0.13, 0.42, 10);
    const j1 = new THREE.Mesh(jg, goldMat);
    j1.position.set(-0.13, 0.62, -0.36);
    const j2 = new THREE.Mesh(jg, goldMat);
    j2.position.set(0.13, 0.62, -0.36);
    bodyPivot.add(j1, j2);
    disposables.push(jg);
  } else if (cosmetics.back === 'wings') {
    const wg = new THREE.BoxGeometry(0.48, 0.32, 0.06);
    const w1 = new THREE.Mesh(wg, whiteMat);
    w1.position.set(-0.34, 0.72, -0.34);
    w1.rotation.y = 0.35;
    const w2 = new THREE.Mesh(wg, whiteMat);
    w2.position.set(0.34, 0.72, -0.34);
    w2.rotation.y = -0.35;
    bodyPivot.add(w1, w2);
    disposables.push(wg);
  } else if (cosmetics.back === 'shell') {
    const sg = new THREE.SphereGeometry(0.34, 14, 10);
    const sm = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.45 });
    const sh = new THREE.Mesh(sg, sm);
    sh.scale.set(1.0, 1.1, 0.65);
    sh.position.set(0, 0.6, -0.32);
    bodyPivot.add(sh);
    disposables.push(sg, sm);
  } else if (cosmetics.back === 'bow') {
    const bg = new THREE.BoxGeometry(0.55, 0.22, 0.1);
    const bow = new THREE.Mesh(bg, accentMat);
    bow.position.set(0, 0.66, -0.35);
    bodyPivot.add(bow);
    disposables.push(bg);
  }

  // Nameplate floating cleanly above head
  const nameTag = createNameTagSprite(displayName, isMe);
  nameTag.position.set(0, 1.92, 0);
  root.add(nameTag);
  disposables.push(nameTag.material, nameTag.material.map!);

  const updateAnimation = (anim: ChaosAnimState, timeSec: number, speed: number) => {
    // Periodic cute blinking
    const blinkCycle = timeSec % 3.4;
    const eyeScaleY = blinkCycle > 3.26 ? 0.14 : 1.0;
    eyeLeft.scale.y = eyeScaleY;
    eyeRight.scale.y = eyeScaleY;

    // Reset default pose
    bodyPivot.rotation.set(0, 0, 0);
    bodyPivot.position.set(0, 0, 0);
    bodyPivot.scale.set(1, 1, 1);

    if (anim === 'run') {
      const freq = 10.5 + Math.min(5, speed * 0.45);
      const sw = Math.sin(timeSec * freq);
      leftLeg.rotation.x = sw * 0.95;
      rightLeg.rotation.x = -sw * 0.95;
      leftArm.rotation.x = -sw * 0.85;
      rightArm.rotation.x = sw * 0.85;
      leftArm.rotation.z = 0.25;
      rightArm.rotation.z = -0.25;
      bodyPivot.position.y = Math.abs(Math.cos(timeSec * freq)) * 0.09;
      bodyPivot.rotation.x = 0.18;
      bodyPivot.rotation.z = sw * 0.09;
    } else if (anim === 'jump' || anim === 'fall') {
      leftArm.rotation.x = 0;
      rightArm.rotation.x = 0;
      leftArm.rotation.z = 2.4;
      rightArm.rotation.z = -2.4;
      leftLeg.rotation.x = anim === 'jump' ? -0.45 : 0.35;
      rightLeg.rotation.x = anim === 'jump' ? 0.35 : -0.45;
      bodyPivot.scale.set(0.92, 1.12, 0.92);
    } else if (anim === 'dive') {
      bodyPivot.rotation.x = Math.PI * 0.44;
      bodyPivot.position.y = 0.45;
      leftArm.rotation.z = 2.8;
      rightArm.rotation.z = -2.8;
      leftLeg.rotation.x = -0.5;
      rightLeg.rotation.x = -0.5;
    } else if (anim === 'slide') {
      bodyPivot.rotation.x = -0.55;
      bodyPivot.position.y = 0.2;
      bodyPivot.scale.set(1.12, 0.82, 1.12);
    } else if (anim === 'knockback') {
      bodyPivot.rotation.x = timeSec * 11;
      bodyPivot.rotation.z = timeSec * 7;
      bodyPivot.position.y = 0.55;
      leftArm.rotation.z = 2.6;
      rightArm.rotation.z = -2.6;
    } else if (anim === 'getup') {
      bodyPivot.scale.set(1.16, 0.84, 1.16);
      bodyPivot.rotation.z = Math.sin(timeSec * 22) * 0.22;
    } else if (anim === 'climb') {
      bodyPivot.rotation.x = 0.35;
      leftArm.rotation.z = 2.7;
      rightArm.rotation.z = -2.7;
    } else if (anim === 'victory') {
      const hop = Math.abs(Math.sin(timeSec * 8)) * 0.42;
      bodyPivot.position.y = hop;
      bodyPivot.rotation.y = Math.sin(timeSec * 4) * 0.5;
      leftArm.rotation.z = 2.6 + Math.sin(timeSec * 12) * 0.3;
      rightArm.rotation.z = -2.6 - Math.sin(timeSec * 12) * 0.3;
    } else if (anim === 'eliminated') {
      bodyPivot.scale.set(0.01, 0.01, 0.01);
    } else {
      // Idle gentle toy breathing bounce
      const b = Math.sin(timeSec * 3.2);
      bodyPivot.scale.set(1 + b * 0.025, 1 - b * 0.025, 1 + b * 0.025);
      leftArm.rotation.set(0, 0, 0.22 + b * 0.06);
      rightArm.rotation.set(0, 0, -0.22 - b * 0.06);
      leftLeg.rotation.set(0, 0, 0);
      rightLeg.rotation.set(0, 0, 0);
    }
  };

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyeLeft,
    eyeRight,
    updateAnimation,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
