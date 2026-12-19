import * as THREE from 'three';
import { createJerseyTexture } from './BasketballTextures';
import type { BasketballPlayerRuntime } from './types';

export interface BasketballCharacterRig {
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
  activeRing: THREE.Mesh;
  dispose: () => void;
}

/**
 * Stylized-realistic athletic 3D basketball player model:
 * Proportionate humanoid build, stitched numbered jersey, shorts, knee sleeves,
 * high-top sneakers, shooting sleeve, headband, expressive eyes & 6 hair styles!
 */
export function buildBasketballCharacterRig(
  player: BasketballPlayerRuntime,
  castShadow: boolean
): BasketballCharacterRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T) => {
    disposables.push(m);
    return m;
  };

  const cos = player.cosmetics;
  const teamPrimary = player.team === 'blue' ? '#1d4ed8' : '#dc2626';
  const teamAccent = player.team === 'blue' ? '#ffe14d' : '#fef08a';
  const jerseyPrimary = cos.jerseyPrimary || teamPrimary;
  const jerseyAccent = cos.jerseyAccent || teamAccent;

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cos.skinTone, roughness: 0.56, metalness: 0.04 })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cos.hairColor, roughness: 0.72, metalness: 0.05 })
  );
  const jerseyTex = createJerseyTexture(
    jerseyPrimary,
    jerseyAccent,
    cos.jerseyNumber,
    player.team === 'blue' ? 'MAVİ' : 'KIRMIZI'
  );
  disposables.push(jerseyTex);
  const jerseyMat = trackMat(
    new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.62, metalness: 0.04 })
  );
  const shortsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: jerseyPrimary, roughness: 0.66, metalness: 0.04 })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: jerseyAccent, roughness: 0.45, metalness: 0.12 })
  );
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55, metalness: 0.08 })
  );
  const sockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cos.sockColor, roughness: 0.78 })
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cos.shoeColor, roughness: 0.36, metalness: 0.14 })
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 })
  );

  const root = new THREE.Group();
  root.scale.setScalar(cos.heightScale || 1.0);

  // Ground indicator ring (gold when active / holding ball, team color otherwise)
  const ringGeo = trackGeo(new THREE.RingGeometry(0.36, 0.48, 28));
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: player.team === 'blue' ? '#38bdf8' : '#fb7185',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    })
  );
  const activeRing = new THREE.Mesh(ringGeo, ringMat);
  activeRing.rotation.x = -Math.PI / 2;
  activeRing.position.y = 0.025;
  root.add(activeRing);

  // Hips root (y = 0.96m)
  const hips = new THREE.Group();
  hips.position.y = 0.96;
  root.add(hips);

  // Pelvis / Shorts waist
  const pelvis = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.195, 0.24, 14)), shortsMat);
  pelvis.castShadow = castShadow;
  hips.add(pelvis);

  // Waistband accent
  const waist = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.186, 0.186, 0.045, 14)), accentMat);
  waist.position.y = 0.1;
  hips.add(waist);

  // Torso (broad athletic chest tapering to waist!)
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);

  const chestMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.225, 0.165, 0.52, 16)), jerseyMat);
  chestMesh.position.y = 0.26;
  chestMesh.scale.set(1.12, 1, 0.76);
  chestMesh.castShadow = castShadow;
  torso.add(chestMesh);

  // Athletic shoulder deltoids
  const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.088, 12, 10));
  for (const sx of [-0.25, 0.25]) {
    const sh = new THREE.Mesh(shoulderGeo, skinMat);
    sh.position.set(sx, 0.47, 0);
    sh.castShadow = castShadow;
    torso.add(sh);
  }

  // Neck & Head
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.072, 0.1, 10)), skinMat);
  neck.position.y = 0.56;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.69;
  torso.add(head);

  const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.132, 16, 14)), skinMat);
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.castShadow = castShadow;
  head.add(cranium);

  // Eyes & eyebrows (facing +Z local forward)
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.017, 8, 8));
  const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: '#111827' }));
  for (const ex of [-0.044, 0.044]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(ex, 0.018, 0.116);
    head.add(eye);
  }
  // Nose ridge
  const nose = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.036, 0.03)), skinMat);
  nose.position.set(0, -0.008, 0.125);
  head.add(nose);

  // Athletic Hair Styles (6 distinct 3D models)
  if (cos.hairStyle === 'afro') {
    const afro = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.165, 14, 12)), hairMat);
    afro.position.set(0, 0.065, -0.01);
    head.add(afro);
  } else if (cos.hairStyle === 'dreads' || cos.hairStyle === 'braids') {
    const cap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.136, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)), hairMat);
    cap.position.y = 0.02;
    head.add(cap);
    const dreadGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.014, 0.16, 6));
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.8 + (i / 8) * Math.PI * 1.6;
      const d = new THREE.Mesh(dreadGeo, hairMat);
      d.position.set(Math.sin(a) * 0.115, 0.02, -Math.cos(a) * 0.105 - 0.02);
      d.rotation.z = -Math.sin(a) * 0.35;
      d.rotation.x = 0.25;
      head.add(d);
    }
  } else if (cos.hairStyle === 'mohawk') {
    const ridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.1, 0.2)), hairMat);
    ridge.position.set(0, 0.135, -0.01);
    head.add(ridge);
  } else {
    // fade / buzz clean athletic cut
    const topHair = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.112, 0.12, cos.hairStyle === 'fade' ? 0.085 : 0.04, 14)), hairMat);
    topHair.position.set(0, 0.11, -0.008);
    head.add(topHair);
  }

  // Headband
  if (cos.headband) {
    const hb = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.124, 0.02, 8, 22)), accentMat);
    hb.rotation.x = Math.PI / 2;
    hb.position.y = 0.058;
    head.add(hb);
  }

  // Arms (Articulated Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.265, 0.46, 0);
    torso.add(shoulder);

    const upperArmMat = side === 1 && cos.armSleeve ? sleeveMat : skinMat;
    const upper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.046, 0.3, 10)), upperArmMat);
    upper.position.y = -0.15;
    upper.castShadow = castShadow;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.036, 0.27, 10)), upperArmMat);
    fore.position.y = -0.135;
    fore.castShadow = castShadow;
    elbow.add(fore);

    if (cos.wristband) {
      const wb = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.043, 0.043, 0.045, 10)), accentMat);
      wb.position.y = -0.22;
      elbow.add(wb);
    }

    const hand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.068, 0.095, 0.045)), skinMat);
    hand.position.y = -0.3;
    elbow.add(hand);

    return { shoulder, elbow };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs (Articulated Hip -> Shorts/Thigh -> Knee -> Calf/Sleeve/Sock -> Sculpted Basketball Sneaker!)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.06, 0);
    hips.add(hip);

    const shortLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.096, 0.088, 0.26, 12)), shortsMat);
    shortLeg.position.y = -0.12;
    shortLeg.castShadow = castShadow;
    hip.add(shortLeg);

    const thigh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.062, 0.22, 10)), skinMat);
    thigh.position.y = -0.34;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    if (cos.kneeSleeve) {
      const ks = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.062, 0.15, 10)), sleeveMat);
      ks.position.y = -0.02;
      knee.add(ks);
    }

    const calf = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.044, 0.24, 10)), skinMat);
    calf.position.y = -0.17;
    calf.castShadow = castShadow;
    knee.add(calf);

    const sock = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.045, 0.14, 10)), sockMat);
    sock.position.y = -0.34;
    knee.add(sock);

    // High-top Basketball Sneaker (upper + chunky cushioned sole + toe cap)
    const shoeUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.115, 0.09, 0.25)), shoeMat);
    shoeUpper.position.set(0, -0.425, 0.045);
    shoeUpper.castShadow = castShadow;
    knee.add(shoeUpper);

    const shoeSole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.124, 0.036, 0.27)), soleMat);
    shoeSole.position.set(0, -0.475, 0.048);
    knee.add(shoeSole);

    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Floating Nameplate Sprite
  const nc = document.createElement('canvas');
  nc.width = 256;
  nc.height = 56;
  const nctx = nc.getContext('2d')!;
  nctx.fillStyle = player.team === 'blue' ? 'rgba(29,78,216,0.88)' : 'rgba(220,38,38,0.88)';
  nctx.beginPath();
  nctx.roundRect(12, 8, 232, 40, 20);
  nctx.fill();
  nctx.strokeStyle = '#ffe14d';
  nctx.lineWidth = 3;
  nctx.stroke();
  nctx.fillStyle = '#ffffff';
  nctx.font = '800 22px system-ui, sans-serif';
  nctx.textAlign = 'center';
  nctx.textBaseline = 'middle';
  nctx.fillText(`#${cos.jerseyNumber} ${player.displayName.slice(0, 12)}`, 128, 29);

  const nTex = new THREE.CanvasTexture(nc);
  nTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(nTex);
  const nMat = trackMat(new THREE.SpriteMaterial({ map: nTex, transparent: true, depthTest: false }));
  const sprite = new THREE.Sprite(nMat);
  sprite.position.set(0, 2.38, 0);
  sprite.scale.set(1.22, 0.27, 1);
  root.add(sprite);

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
    activeRing,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** Smooth full-body procedural animation blending for all 23 basketball actions! */
export function updateBasketballCharacterRig(
  rig: BasketballCharacterRig,
  p: BasketballPlayerRuntime,
  hasBall: boolean,
  clockSec: number
) {
  rig.root.position.set(p.x, p.y, p.z);
  rig.root.rotation.y = p.yaw;

  // Highlight ring color (bright gold when holding ball!)
  const ringMat = rig.activeRing.material as THREE.MeshBasicMaterial;
  ringMat.color.set(hasBall ? '#ffe14d' : p.team === 'blue' ? '#38bdf8' : '#fb7185');
  rig.activeRing.scale.setScalar(hasBall ? 1.12 + Math.sin(clockSec * 7) * 0.06 : 0.96);

  const t = p.animTime;
  const spd = Math.hypot(p.vx, p.vz);
  const strideFreq = p.anim === 'sprint' || p.anim === 'dribble_fast' ? 12.5 : 8.5;
  const strideAmp = Math.min(0.82, spd * 0.13);
  const s = Math.sin(clockSec * strideFreq);

  // Reset base neutral posture
  rig.hips.position.y = 0.96;
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftShoulder.rotation.set(0, 0, 0.14);
  rig.leftElbow.rotation.set(-0.25, 0, 0);
  rig.rightShoulder.rotation.set(0, 0, -0.14);
  rig.rightElbow.rotation.set(-0.25, 0, 0);
  rig.leftHip.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightHip.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);

  // 1. Dunk animations (8 styles!)
  if (p.anim === 'dunk_approach' || p.anim === 'dunk_flight' || p.anim === 'dunk_hang') {
    const isTwoHand = p.dunkType === 'two_hand_power' || p.dunkType === 'rim_hang';
    if (p.dunkType === 'spin_360' && p.anim === 'dunk_flight') {
      rig.hips.rotation.y = t * 10.5;
    } else if (p.dunkType === 'reverse') {
      rig.hips.rotation.y = Math.PI * 0.85;
    }
    rig.torso.rotation.x = p.anim === 'dunk_hang' ? -0.12 : 0.22;
    rig.rightShoulder.rotation.x = -2.85;
    rig.rightElbow.rotation.x = -0.15;
    rig.leftShoulder.rotation.x = isTwoHand ? -2.85 : -0.6;
    rig.leftElbow.rotation.x = isTwoHand ? -0.15 : -0.9;
    rig.leftHip.rotation.x = -0.55;
    rig.leftKnee.rotation.x = 0.95;
    rig.rightHip.rotation.x = 0.28;
    rig.rightKnee.rotation.x = 0.6;
    return;
  }

  // 2. Shot gather & release (fadeaway / jump shot / one-hand / two-hand!)
  if (p.anim === 'shoot_gather' || p.anim === 'shoot_release' || p.anim === 'fake_shot') {
    const isFade = p.shotAnimType === 'fadeaway';
    const isRelease = p.anim === 'shoot_release';
    rig.hips.position.y = isRelease ? 0.98 : 0.86;
    rig.torso.rotation.x = isFade ? -0.24 : 0.08;
    rig.rightShoulder.rotation.x = isRelease ? -2.65 : -1.75;
    rig.rightElbow.rotation.x = isRelease ? -0.18 : -1.25;
    rig.leftShoulder.rotation.x = isRelease ? -2.1 : -1.65;
    rig.leftElbow.rotation.x = -0.85;
    rig.leftHip.rotation.x = isRelease ? 0.12 : -0.35;
    rig.leftKnee.rotation.x = isRelease ? 0.15 : 0.65;
    rig.rightHip.rotation.x = isRelease ? 0.12 : -0.35;
    rig.rightKnee.rotation.x = isRelease ? 0.15 : 0.65;
    return;
  }

  // 3. Block jump / Steal reach / Defend stance
  if (p.anim === 'block_jump') {
    rig.torso.rotation.x = -0.08;
    rig.rightShoulder.rotation.x = -2.95;
    rig.leftShoulder.rotation.x = -2.7;
    rig.leftHip.rotation.x = 0.15;
    rig.rightHip.rotation.x = -0.2;
    return;
  }
  if (p.anim === 'steal_reach') {
    rig.hips.position.y = 0.84;
    rig.torso.rotation.x = 0.35;
    rig.rightShoulder.rotation.x = -1.35;
    rig.rightShoulder.rotation.z = -0.35;
    return;
  }
  if (p.anim === 'defend_stance' || p.anim === 'defend_slide') {
    const slide = p.anim === 'defend_slide' ? Math.sin(clockSec * 13) * 0.25 : 0;
    rig.hips.position.y = 0.81;
    rig.torso.rotation.x = 0.26;
    rig.leftShoulder.rotation.set(-0.6, 0, 0.95);
    rig.rightShoulder.rotation.set(-0.6, 0, -0.95);
    rig.leftHip.rotation.set(-0.42 + slide, 0, -0.25);
    rig.leftKnee.rotation.x = 0.78;
    rig.rightHip.rotation.set(-0.42 - slide, 0, 0.25);
    rig.rightKnee.rotation.x = 0.78;
    return;
  }

  // 4. Special Offensive Moves (Crossover, Spin Move, Step Back, Euro Step / Layup)
  if (p.anim === 'spin_move') {
    rig.hips.rotation.y = t * 14.5;
    rig.torso.rotation.x = 0.28;
    rig.rightShoulder.rotation.x = -0.9;
    rig.leftShoulder.rotation.x = -0.9;
    return;
  }
  if (p.anim === 'crossover' || p.anim === 'step_back' || p.anim === 'layup') {
    const dir = p.dribbleHand === 'right' ? 1 : -1;
    rig.hips.position.y = 0.83;
    rig.torso.rotation.z = dir * 0.26;
    rig.torso.rotation.x = p.anim === 'step_back' ? -0.18 : 0.28;
    rig.rightShoulder.rotation.x = -1.1;
    rig.leftShoulder.rotation.x = -0.7;
    rig.leftHip.rotation.x = -0.45;
    rig.leftKnee.rotation.x = 0.75;
    rig.rightHip.rotation.x = 0.3;
    rig.rightKnee.rotation.x = 0.4;
    return;
  }

  // 5. Pass push / Celebrate
  if (p.anim === 'pass') {
    rig.torso.rotation.x = 0.18;
    rig.leftShoulder.rotation.x = -1.35;
    rig.rightShoulder.rotation.x = -1.35;
    return;
  }
  if (p.anim === 'celebrate') {
    rig.hips.position.y = 0.96 + Math.abs(Math.sin(clockSec * 9)) * 0.14;
    rig.leftShoulder.rotation.set(-2.3, 0, 0.55);
    rig.leftElbow.rotation.x = -1.4;
    rig.rightShoulder.rotation.set(-2.3, 0, -0.55);
    rig.rightElbow.rotation.x = -1.4;
    return;
  }

  // 6. Standard Walk / Run / Sprint / Dribble with Hand-Synced Bounce IK!
  if (spd > 0.25) {
    rig.hips.position.y = 0.94 + Math.abs(s) * 0.055;
    rig.torso.rotation.x = p.anim === 'sprint' ? 0.24 : 0.12;
    rig.leftHip.rotation.x = s * strideAmp;
    rig.rightHip.rotation.x = -s * strideAmp;
    rig.leftKnee.rotation.x = Math.max(0, -s * strideAmp * 1.25);
    rig.rightKnee.rotation.x = Math.max(0, s * strideAmp * 1.25);
    rig.leftShoulder.rotation.x = -s * strideAmp * 0.85;
    rig.rightShoulder.rotation.x = s * strideAmp * 0.85;
    rig.leftElbow.rotation.x = -0.65;
    rig.rightElbow.rotation.x = -0.65;
  } else {
    // Athletic idle breathing bounce
    rig.hips.position.y = 0.95 + Math.sin(clockSec * 2.6) * 0.015;
  }

  // Sync dribbling hand downward/upward pump directly with ball bounce phase!
  if (hasBall) {
    const pump = Math.abs(Math.sin(p.dribblePhase));
    if (p.dribbleHand === 'right') {
      rig.rightShoulder.rotation.x = -0.65 - pump * 0.45;
      rig.rightElbow.rotation.x = -0.35 - (1 - pump) * 0.65;
    } else {
      rig.leftShoulder.rotation.x = -0.65 - pump * 0.45;
      rig.leftElbow.rotation.x = -0.35 - (1 - pump) * 0.65;
    }
  }
}
