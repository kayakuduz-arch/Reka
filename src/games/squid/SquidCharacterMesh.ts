import * as THREE from 'three';
import { createGuardMaskTexture, createTracksuitTexture } from './SquidTextures';
import { formatPlayerNum, type SquidContestant, type SquidGuardRank } from './types';

export interface SquidHumanRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  ring: THREE.Mesh | null;
  dispose: () => void;
}

// 4 Distinct Natural Human Face Presets (locked per contestant for the entire tournament!)
const FACE_PRESETS: Array<{
  skin: string;
  jawScaleX: number;
  headScaleY: number;
  browColor: string;
  lipColor: string;
  glasses?: boolean;
}> = [
  { skin: '#e8be9e', jawScaleX: 0.94, headScaleY: 1.07, browColor: '#1a1512', lipColor: '#b9786c' },
  { skin: '#d9a984', jawScaleX: 1.02, headScaleY: 1.04, browColor: '#14110f', lipColor: '#a86b5e', glasses: true },
  { skin: '#f0ccb0', jawScaleX: 0.88, headScaleY: 1.09, browColor: '#261b14', lipColor: '#c77c72' },
  { skin: '#b98258', jawScaleX: 0.98, headScaleY: 1.05, browColor: '#111111', lipColor: '#8e5848' },
];

/**
 * Detailed Realistic 3D Contestant Model:
 * Shared emerald-teal numbered tracksuit + white side stripes + white canvas sneakers +
 * one of 4 sculpted natural human face presets & 6 hair styles + unique contestant number!
 */
export function buildSquidContestantRig(
  c: SquidContestant,
  castShadow: boolean,
  includeNameplate: boolean
): SquidHumanRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const tG = <T extends THREE.BufferGeometry>(g: T) => {
    disposables.push(g);
    return g;
  };
  const tM = <T extends THREE.Material>(m: T) => {
    disposables.push(m);
    return m;
  };

  const preset = FACE_PRESETS[c.faceModelId % FACE_PRESETS.length];
  const skinMat = tM(new THREE.MeshStandardMaterial({ color: preset.skin, roughness: 0.56 }));
  const hairMat = tM(new THREE.MeshStandardMaterial({ color: c.hairColor, roughness: 0.72 }));
  const suitTex = createTracksuitTexture(c.playerNumber);
  disposables.push(suitTex);
  const jacketMat = tM(new THREE.MeshStandardMaterial({ map: suitTex, roughness: 0.74 }));
  const pantsMat = tM(new THREE.MeshStandardMaterial({ color: '#0c6b58', roughness: 0.78 }));
  const stripeMat = tM(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 }));
  const shoeMat = tM(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.62 }));

  const root = new THREE.Group();
  root.scale.set(c.buildScale, c.heightScale, c.buildScale);

  // Subtle highlight ring under local player's feet
  let ring: THREE.Mesh | null = null;
  if (c.isMe) {
    ring = new THREE.Mesh(
      tG(new THREE.RingGeometry(0.38, 0.5, 24)),
      tM(new THREE.MeshBasicMaterial({ color: '#ff2e7a', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }))
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    root.add(ring);
  }

  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  const pelvis = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.175, 0.185, 0.22, 12)), pantsMat);
  pelvis.castShadow = castShadow;
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.11;
  hips.add(torso);

  // Tracksuit jacket torso with stitched chest/back contestant number
  const chest = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.215, 0.175, 0.54, 14)), jacketMat);
  chest.position.y = 0.27;
  chest.scale.set(1.08, 1, 0.74);
  chest.castShadow = castShadow;
  torso.add(chest);

  // White folded collar
  const collar = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.092, 0.11, 0.08, 12)), stripeMat);
  collar.position.y = 0.55;
  torso.add(collar);

  // Neck + Sculpted Human Head
  const neck = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.056, 0.066, 0.1, 10)), skinMat);
  neck.position.y = 0.59;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.72;
  torso.add(head);

  const cranium = new THREE.Mesh(tG(new THREE.SphereGeometry(0.128, 16, 14)), skinMat);
  cranium.scale.set(preset.jawScaleX, preset.headScaleY, 0.95);
  cranium.castShadow = castShadow;
  head.add(cranium);

  // Natural facial features (eyes with sclera/pupil, eyebrows, nose bridge, mouth, ears)
  const scleraMat = tM(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
  const pupilMat = tM(new THREE.MeshBasicMaterial({ color: '#111827' }));
  const browMat = tM(new THREE.MeshBasicMaterial({ color: preset.browColor }));
  const lipMat = tM(new THREE.MeshBasicMaterial({ color: preset.lipColor }));

  for (const ex of [-0.042, 0.042]) {
    const sclera = new THREE.Mesh(tG(new THREE.SphereGeometry(0.017, 8, 8)), scleraMat);
    sclera.position.set(ex, 0.018, 0.108);
    sclera.scale.set(1.2, 0.75, 0.6);
    head.add(sclera);

    const pupil = new THREE.Mesh(tG(new THREE.SphereGeometry(0.01, 6, 6)), pupilMat);
    pupil.position.set(ex, 0.018, 0.116);
    head.add(pupil);

    const brow = new THREE.Mesh(tG(new THREE.BoxGeometry(0.036, 0.008, 0.01)), browMat);
    brow.position.set(ex, 0.042, 0.114);
    head.add(brow);
  }

  const nose = new THREE.Mesh(tG(new THREE.BoxGeometry(0.02, 0.036, 0.028)), skinMat);
  nose.position.set(0, -0.004, 0.122);
  head.add(nose);

  const mouth = new THREE.Mesh(tG(new THREE.BoxGeometry(0.042, 0.009, 0.01)), lipMat);
  mouth.position.set(0, -0.048, 0.112);
  head.add(mouth);

  // Signature subtle wire glasses on face preset 1 (Sang-woo inspired!)
  if (preset.glasses) {
    const gMat = tM(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }));
    for (const gx of [-0.043, 0.043]) {
      const rim = new THREE.Mesh(tG(new THREE.TorusGeometry(0.025, 0.003, 6, 14)), gMat);
      rim.position.set(gx, 0.018, 0.122);
      head.add(rim);
    }
  }

  // 6 Natural Hair Styles
  const cap = new THREE.Mesh(
    tG(new THREE.SphereGeometry(0.133, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  cap.position.set(0, 0.02, -0.008);
  head.add(cap);
  if (c.hairStyleId === 1 || c.hairStyleId === 4) {
    // Medium wavy / bob / ponytail back volume
    const backHair = new THREE.Mesh(tG(new THREE.BoxGeometry(0.2, 0.16, 0.11)), hairMat);
    backHair.position.set(0, -0.02, -0.09);
    head.add(backHair);
  } else if (c.hairStyleId === 2) {
    // Tousled / textured front bangs
    const bangs = new THREE.Mesh(tG(new THREE.BoxGeometry(0.19, 0.05, 0.08)), hairMat);
    bangs.position.set(0, 0.095, 0.075);
    head.add(bangs);
  }

  // Arms (Teal sleeves with crisp white outer stripe!)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.245, 0.48, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.056, 0.048, 0.3, 10)), pantsMat);
    upper.position.y = -0.15;
    upper.castShadow = castShadow;
    shoulder.add(upper);

    const stripe = new THREE.Mesh(tG(new THREE.BoxGeometry(0.014, 0.28, 0.024)), stripeMat);
    stripe.position.set(side * 0.052, -0.15, 0);
    shoulder.add(stripe);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.046, 0.038, 0.26, 10)), pantsMat);
    fore.position.y = -0.13;
    fore.castShadow = castShadow;
    elbow.add(fore);

    const hand = new THREE.Mesh(tG(new THREE.BoxGeometry(0.062, 0.088, 0.04)), skinMat);
    hand.position.y = -0.29;
    elbow.add(hand);

    return { shoulder, elbow };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs (Teal tracksuit pants + white side stripe + white slip-on sneakers!)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.06, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 10)), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = castShadow;
    hip.add(thigh);

    const legStripe = new THREE.Mesh(tG(new THREE.BoxGeometry(0.015, 0.4, 0.024)), stripeMat);
    legStripe.position.set(side * 0.075, -0.21, 0);
    hip.add(legStripe);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const calf = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.064, 0.048, 0.38, 10)), pantsMat);
    calf.position.y = -0.19;
    calf.castShadow = castShadow;
    knee.add(calf);

    const shoe = new THREE.Mesh(tG(new THREE.BoxGeometry(0.105, 0.085, 0.23)), shoeMat);
    shoe.position.set(0, -0.42, 0.042);
    shoe.castShadow = castShadow;
    knee.add(shoe);

    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  if (includeNameplate) {
    const nc = document.createElement('canvas');
    nc.width = 180;
    nc.height = 46;
    const nctx = nc.getContext('2d')!;
    nctx.fillStyle = c.isMe ? 'rgba(225,29,100,0.92)' : 'rgba(12,107,88,0.88)';
    nctx.beginPath();
    nctx.roundRect(8, 6, 164, 34, 14);
    nctx.fill();
    nctx.strokeStyle = c.isMe ? '#ffe14d' : '#ffffff';
    nctx.lineWidth = 2.5;
    nctx.stroke();
    nctx.fillStyle = '#ffffff';
    nctx.font = '900 20px system-ui, sans-serif';
    nctx.textAlign = 'center';
    nctx.textBaseline = 'middle';
    nctx.fillText(`#${formatPlayerNum(c.playerNumber)}${c.isMe ? ' (SEN)' : ''}`, 90, 24);
    const nTex = new THREE.CanvasTexture(nc);
    nTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(nTex);
    const sp = new THREE.Sprite(
      tM(new THREE.SpriteMaterial({ map: nTex, transparent: true, depthTest: false }))
    );
    sp.position.set(0, 2.28, 0);
    sp.scale.set(0.95, 0.24, 1);
    root.add(sp);
  }

  return {
    root,
    hips,
    torso,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    ring,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** High-detail Pink Jumpsuit Masked Guard (Circle ○ / Triangle △ / Square □) */
export function buildSquidGuardRig(rank: SquidGuardRank, castShadow: boolean): {
  root: THREE.Group;
  dispose: () => void;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const tG = <T extends THREE.BufferGeometry>(g: T) => {
    disposables.push(g);
    return g;
  };
  const tM = <T extends THREE.Material>(m: T) => {
    disposables.push(m);
    return m;
  };

  const pinkMat = tM(new THREE.MeshStandardMaterial({ color: '#e11d64', roughness: 0.68 }));
  const blackMat = tM(new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.45, metalness: 0.18 }));
  const maskTex = createGuardMaskTexture(rank);
  disposables.push(maskTex);
  const maskMat = tM(new THREE.MeshStandardMaterial({ map: maskTex, roughness: 0.35, metalness: 0.12 }));

  const root = new THREE.Group();

  // Legs + black boots
  for (const lx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.08, 0.062, 0.82, 10)), pinkMat);
    leg.position.set(lx, 0.5, 0);
    leg.castShadow = castShadow;
    root.add(leg);
    const boot = new THREE.Mesh(tG(new THREE.BoxGeometry(0.115, 0.14, 0.24)), blackMat);
    boot.position.set(lx, 0.07, 0.04);
    root.add(boot);
  }

  // Torso jumpsuit + black belt & zipper
  const body = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.22, 0.185, 0.68, 14)), pinkMat);
  body.position.set(0, 1.24, 0);
  body.scale.set(1.08, 1, 0.78);
  body.castShadow = castShadow;
  root.add(body);

  const belt = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.195, 0.195, 0.07, 14)), blackMat);
  belt.position.set(0, 0.96, 0);
  root.add(belt);

  const zip = new THREE.Mesh(tG(new THREE.BoxGeometry(0.025, 0.66, 0.02)), blackMat);
  zip.position.set(0, 1.24, 0.165);
  root.add(zip);

  // Arms + black gloves
  for (const ax of [-0.26, 0.26]) {
    const arm = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.056, 0.045, 0.56, 10)), pinkMat);
    arm.position.set(ax, 1.24, 0);
    arm.castShadow = castShadow;
    root.add(arm);
    const glove = new THREE.Mesh(tG(new THREE.BoxGeometry(0.07, 0.1, 0.06)), blackMat);
    glove.position.set(ax, 0.92, 0);
    root.add(glove);
  }

  // Pink hood + Black Geometric Mask facing +Z
  const hood = new THREE.Mesh(tG(new THREE.SphereGeometry(0.168, 14, 12)), pinkMat);
  hood.position.set(0, 1.72, -0.02);
  hood.scale.set(1.02, 1.12, 1.05);
  root.add(hood);

  const maskPlane = new THREE.Mesh(tG(new THREE.CircleGeometry(0.145, 22)), maskMat);
  maskPlane.position.set(0, 1.72, 0.148);
  root.add(maskPlane);

  return {
    root,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/** Animate realistic 3D humanoid contestant across all 11 tournament actions */
export function updateSquidContestantRig(
  rig: SquidHumanRig,
  c: SquidContestant,
  clockSec: number
) {
  rig.root.position.set(c.x, c.y, c.z);
  rig.root.rotation.y = c.yaw;
  rig.root.visible = true;

  // Reset neutral joints
  rig.hips.position.y = 0.94;
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftShoulder.rotation.set(0, 0, 0.12);
  rig.leftElbow.rotation.set(-0.2, 0, 0);
  rig.rightShoulder.rotation.set(0, 0, -0.12);
  rig.rightElbow.rotation.set(-0.2, 0, 0);
  rig.leftHip.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightHip.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);

  if (c.anim === 'eliminated') {
    // Non-gory dramatic kneel/drop pose
    rig.hips.position.y = 0.42;
    rig.torso.rotation.x = 0.82;
    rig.leftHip.rotation.x = -1.35;
    rig.leftKnee.rotation.x = 1.95;
    rig.rightHip.rotation.x = -1.35;
    rig.rightKnee.rotation.x = 1.95;
    rig.leftShoulder.rotation.x = -0.6;
    rig.rightShoulder.rotation.x = -0.6;
    return;
  }

  if (c.anim === 'stop_freeze') {
    // Frozen tense posture during Red Light
    rig.torso.rotation.x = 0.14;
    rig.leftShoulder.rotation.set(-0.25, 0, 0.25);
    rig.rightShoulder.rotation.set(-0.25, 0, -0.25);
    return;
  }

  if (c.anim === 'pull_rope') {
    const tug = Math.sin(clockSec * 7.5 + c.walkStyleOffset);
    rig.hips.position.y = 0.82;
    rig.torso.rotation.x = -0.35 + tug * 0.16;
    rig.leftShoulder.rotation.x = -1.25;
    rig.leftElbow.rotation.x = -0.75;
    rig.rightShoulder.rotation.x = -1.25;
    rig.rightElbow.rotation.x = -0.75;
    rig.leftHip.rotation.x = -0.45;
    rig.leftKnee.rotation.x = 0.55;
    rig.rightHip.rotation.x = 0.35;
    rig.rightKnee.rotation.x = 0.35;
    return;
  }

  if (c.anim === 'victory') {
    rig.hips.position.y = 0.94 + Math.abs(Math.sin(clockSec * 7.5)) * 0.16;
    rig.leftShoulder.rotation.set(-2.6, 0, 0.45);
    rig.rightShoulder.rotation.set(-2.6, 0, -0.45);
    return;
  }

  if (c.anim === 'jump' || c.anim === 'fall') {
    rig.torso.rotation.x = c.anim === 'fall' ? 0.35 : 0.15;
    rig.leftShoulder.rotation.set(-2.2, 0, 0.5);
    rig.rightShoulder.rotation.set(-2.2, 0, -0.5);
    rig.leftHip.rotation.x = -0.55;
    rig.leftKnee.rotation.x = 0.85;
    rig.rightHip.rotation.x = 0.25;
    return;
  }

  if (c.anim === 'push') {
    rig.torso.rotation.x = 0.32;
    rig.leftShoulder.rotation.x = -1.55;
    rig.rightShoulder.rotation.x = -1.55;
    return;
  }

  const spd = Math.hypot(c.vx, c.vz);
  if (spd > 0.2 || c.anim === 'walk' || c.anim === 'run') {
    const freq = c.anim === 'run' || spd > 3.2 ? 10.8 : 6.8;
    const amp = Math.min(0.75, Math.max(0.32, spd * 0.15));
    const s = Math.sin(clockSec * freq + c.walkStyleOffset);
    rig.hips.position.y = 0.93 + Math.abs(s) * 0.05;
    rig.torso.rotation.x = spd > 3.2 ? 0.18 : 0.08;
    rig.leftHip.rotation.x = s * amp;
    rig.rightHip.rotation.x = -s * amp;
    rig.leftKnee.rotation.x = Math.max(0, -s * amp * 1.15);
    rig.rightKnee.rotation.x = Math.max(0, s * amp * 1.15);
    rig.leftShoulder.rotation.x = -s * amp * 0.8;
    rig.rightShoulder.rotation.x = s * amp * 0.8;
    rig.leftElbow.rotation.x = -0.55;
    rig.rightElbow.rotation.x = -0.55;
  } else {
    rig.hips.position.y = 0.94 + Math.sin(clockSec * 2.2 + c.walkStyleOffset) * 0.012;
    rig.head.rotation.y = Math.sin(clockSec * 1.1 + c.walkStyleOffset) * 0.14;
  }
}
