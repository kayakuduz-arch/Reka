import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { buildChaosCharacterRig, type ChaosCharacterRig } from './ChaosCharacterMesh';
import {
  computeBotInput,
  createChaosWorldDynamicState,
  getChaosObstaclePose,
  getPlatformPose,
  stepChaosRacer,
} from './chaosPhysics';
import { chaosSound } from './chaosSoundEngine';
import {
  buildChaosEnvMap,
  createGradientSkyDome,
  getChaosPlatformMaterial,
} from './ChaosTextures';
import type {
  ChaosGraphicsQuality,
  ChaosMapSpec,
  ChaosRacerRuntime,
  ChaosRemotePose,
} from './types';

export interface ChaosScene3DHandle {
  setVirtualStick: (x: number, y: number) => void;
  triggerJump: () => void;
  triggerDive: () => void;
  setSlideHeld: (held: boolean) => void;
  setGrabHeld: (held: boolean) => void;
  cycleSpectator: () => void;
  applyRemotePose: (pose: ChaosRemotePose) => void;
}

interface ChaosScene3DProps {
  map: ChaosMapSpec;
  racers: ChaosRacerRuntime[];
  myUserId: string;
  isOnline: boolean;
  phase: 'countdown' | 'playing' | 'elimination' | 'finished';
  quality: ChaosGraphicsQuality;
  onRacerQualified: (racerId: string, timeMs: number) => void;
  onRacerEliminated: (racerId: string) => void;
  onHudTick: (info: { myProgress: number; aliveCount: number; qualifiedCount: number; myRank: number }) => void;
  onBroadcastMyPose?: (pose: ChaosRemotePose) => void;
}

/** Populate vibrant, theme-authentic background world architecture (blimps, balloons, clouds, towers, planets, coliseum!) */
function populateChaosWorldScenery(
  scene: THREE.Scene,
  map: ChaosMapSpec,
  disposables: Array<{ dispose: () => void }>,
  animatedProps: Array<(t: number) => void>
) {
  // Bright gradient sky dome
  const skyDome = createGradientSkyDome(map.skyTop, map.skyMid, map.skyBottom);
  scene.add(skyDome);
  disposables.push(skyDome.geometry, skyDome.material as THREE.Material);

  // Fluffy stylized clouds & floating hot-air balloons / blimps for upbeat outdoor sky worlds
  const brightSkySceneries = new Set([
    'jelly_blimps', 'windmills_sky', 'sky_city_balloons', 'candy_towers',
    'jungle_canopy', 'toybox_room', 'waterpark_tubes', 'rainbow_clouds',
    'wind_arena', 'gauntlet_fortress', 'crownfall_coliseum', 'marble_temple',
  ]);
  if (brightSkySceneries.has(map.scenery)) {
    const cloudGeo = new THREE.SphereGeometry(3.2, 12, 10);
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.02 });
    disposables.push(cloudGeo, cloudMat);

    for (let i = 0; i < 12; i++) {
      const cg = new THREE.Group();
      const s1 = new THREE.Mesh(cloudGeo, cloudMat);
      const s2 = new THREE.Mesh(cloudGeo, cloudMat);
      s2.scale.set(0.75, 0.72, 0.75);
      s2.position.set(2.4, -0.4, 0.3);
      const s3 = new THREE.Mesh(cloudGeo, cloudMat);
      s3.scale.set(0.68, 0.65, 0.68);
      s3.position.set(-2.2, -0.5, -0.2);
      cg.add(s1, s2, s3);
      const side = i % 2 === 0 ? -1 : 1;
      cg.position.set(side * (24 + (i % 4) * 9), 10 + (i % 3) * 8, -i * 11 + 10);
      scene.add(cg);
    }

    // Floating colorful Fall Guys-style Blimp + Hot-Air Balloons!
    const blimpGeo = new THREE.SphereGeometry(4.2, 18, 12);
    const blimpMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.32, metalness: 0.1 });
    const blimpStripeGeo = new THREE.TorusGeometry(2.6, 0.38, 10, 24);
    const blimpStripeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25 });
    const blimp = new THREE.Group();
    const hull = new THREE.Mesh(blimpGeo, blimpMat);
    hull.scale.set(1.85, 0.72, 0.78);
    const stripe = new THREE.Mesh(blimpStripeGeo, blimpStripeMat);
    stripe.rotation.y = Math.PI / 2;
    blimp.add(hull, stripe);
    blimp.position.set(-22, 24, -42);
    scene.add(blimp);
    animatedProps.push((t) => {
      blimp.position.x = -22 + Math.sin(t * 0.18) * 14;
      blimp.position.y = 24 + Math.sin(t * 0.6) * 1.4;
    });
    disposables.push(blimpGeo, blimpMat, blimpStripeGeo, blimpStripeMat);

    // Hot-air balloons
    const balGeo = new THREE.SphereGeometry(2.6, 14, 12);
    const bColors = ['#38bdf8', '#facc15', '#a855f7', '#22c55e'];
    for (let i = 0; i < 4; i++) {
      const bm = new THREE.MeshStandardMaterial({ color: bColors[i], roughness: 0.35 });
      disposables.push(bm);
      const b = new THREE.Mesh(balGeo, bm);
      const bx = (i % 2 === 0 ? 1 : -1) * (20 + i * 5);
      const by = 18 + i * 3;
      const bz = -15 - i * 18;
      b.position.set(bx, by, bz);
      scene.add(b);
      animatedProps.push((t) => {
        b.position.y = by + Math.sin(t * 0.8 + i) * 1.6;
      });
    }
    disposables.push(balGeo);
  }

  // Theme-specific iconic background landmarks
  if (map.scenery === 'volcano_lava' || map.scenery === 'volcano_crown' || map.scenery === 'dragon_keep') {
    const lavaGeo = new THREE.PlaneGeometry(240, 240);
    const lavaMat = new THREE.MeshBasicMaterial({ color: '#ea580c' });
    const lava = new THREE.Mesh(lavaGeo, lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = map.voidY - 1.5;
    scene.add(lava);
    disposables.push(lavaGeo, lavaMat);
  } else if (map.scenery === 'pirate_ocean' || map.scenery === 'waterpark_tubes' || map.scenery === 'deep_sea_reef') {
    const seaGeo = new THREE.PlaneGeometry(240, 240);
    const seaMat = new THREE.MeshStandardMaterial({
      color: map.scenery === 'deep_sea_reef' ? '#082f49' : '#0284c7',
      roughness: 0.16,
      metalness: 0.28,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = map.voidY - 1.0;
    scene.add(sea);
    disposables.push(seaGeo, seaMat);
  } else if (map.scenery === 'neon_megacity' || map.scenery === 'space_planets' || map.scenery === 'orbital_ring') {
    const starPos = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 190;
      starPos[i * 3 + 1] = Math.random() * 80 - 15;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 200 - 30;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const sm = new THREE.PointsMaterial({ color: '#e0f2fe', size: 0.45 });
    scene.add(new THREE.Points(sg, sm));
    disposables.push(sg, sm);

    // Giant ringed planet in background
    const plGeo = new THREE.SphereGeometry(14, 24, 16);
    const plMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#1d4ed8', emissiveIntensity: 0.35 });
    const pl = new THREE.Mesh(plGeo, plMat);
    pl.position.set(-34, 24, -108);
    scene.add(pl);
    disposables.push(plGeo, plMat);
  } else if (map.scenery === 'crownfall_coliseum') {
    // Giant circular Coliseum stadium tiers framing the grand finale!
    const ringGeo = new THREE.CylinderGeometry(36, 31, 14, 32, 1, true);
    const ringMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, 6, -36);
    scene.add(ring);
    disposables.push(ringGeo, ringMat);
  } else if (map.scenery === 'snow_peaks' || map.scenery === 'giant_summit') {
    const mtGeo = new THREE.ConeGeometry(16, 34, 6);
    const mtMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.72 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(mtGeo, mtMat);
      m.position.set((i % 2 === 0 ? -1 : 1) * (30 + i * 4), 4, -15 - i * 16);
      scene.add(m);
    }
    disposables.push(mtGeo, mtMat);
  }

  // Finish Line Archway Banner (for race/climb maps)
  if (!map.crownPos && map.archetype !== 'survival') {
    const fin = map.platforms.find((p) => p.isFinish);
    if (fin) {
      const pillarGeo = new THREE.CylinderGeometry(0.38, 0.44, 6.5, 12);
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.35 });
      const pL = new THREE.Mesh(pillarGeo, pillarMat);
      pL.position.set(fin.x - fin.hx + 0.5, fin.y + fin.hy + 3.2, fin.z);
      const pR = new THREE.Mesh(pillarGeo, pillarMat);
      pR.position.set(fin.x + fin.hx - 0.5, fin.y + fin.hy + 3.2, fin.z);

      const archGeo = new THREE.BoxGeometry(fin.hx * 2, 1.3, 0.55);
      const archMat = new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#db2777', emissiveIntensity: 0.35, roughness: 0.28 });
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(fin.x, fin.y + fin.hy + 6.4, fin.z);
      scene.add(pL, pR, arch);
      disposables.push(pillarGeo, pillarMat, archGeo, archMat);
    }
  }
}

export const ChaosScene3D = forwardRef<ChaosScene3DHandle, ChaosScene3DProps>(function ChaosScene3D(
  {
    map,
    racers,
    myUserId,
    isOnline,
    phase,
    quality,
    onRacerQualified,
    onRacerEliminated,
    onHudTick,
    onBroadcastMyPose,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const racersRef = useRef(racers);
  const phaseRef = useRef(phase);
  const myIdRef = useRef(myUserId);
  const isOnlineRef = useRef(isOnline);
  const onQualRef = useRef(onRacerQualified);
  const onElimRef = useRef(onRacerEliminated);
  const onHudRef = useRef(onHudTick);
  const onPoseRef = useRef(onBroadcastMyPose);

  racersRef.current = racers;
  phaseRef.current = phase;
  myIdRef.current = myUserId;
  isOnlineRef.current = isOnline;
  onQualRef.current = onRacerQualified;
  onElimRef.current = onRacerEliminated;
  onHudRef.current = onHudTick;
  onPoseRef.current = onBroadcastMyPose;

  // Input refs (zero React re-renders during 60fps gameplay!)
  const inputRef = useRef({
    stickX: 0,
    stickY: 0,
    keys: new Set<string>(),
    jumpQueued: false,
    diveQueued: false,
    slideHeld: false,
    grabHeld: false,
    camYaw: 0,
    camPitch: 0.42,
    spectateIdx: 0,
  });

  const remotePosesRef = useRef<Map<string, ChaosRemotePose>>(new Map());

  useImperativeHandle(ref, () => ({
    setVirtualStick: (x: number, y: number) => {
      inputRef.current.stickX = x;
      inputRef.current.stickY = y;
    },
    triggerJump: () => {
      inputRef.current.jumpQueued = true;
    },
    triggerDive: () => {
      inputRef.current.diveQueued = true;
    },
    setSlideHeld: (held: boolean) => {
      inputRef.current.slideHeld = held;
    },
    setGrabHeld: (held: boolean) => {
      inputRef.current.grabHeld = held;
    },
    cycleSpectator: () => {
      inputRef.current.spectateIdx += 1;
    },
    applyRemotePose: (pose: ChaosRemotePose) => {
      remotePosesRef.current.set(pose.userId, pose);
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const maxDpr =
      quality === 'ultra' ? 1.5 : quality === 'high' ? 1.25 : quality === 'medium' ? 1.0 : 0.82;
    const renderer = new THREE.WebGLRenderer({
      antialias: quality === 'ultra' || quality === 'high',
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = quality !== 'low';
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(map.fogColor, map.fogDensity);
    const envMap = buildChaosEnvMap(renderer, map.skyMid, map.sunColor);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.15, 220);

    // Bright Fall Guys studio lighting (juicy highlights + soft colorful ambient bounce!)
    const hemi = new THREE.HemisphereLight(map.sunColor, map.ambientColor, 1.0);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(map.sunColor, 1.75);
    sun.position.set(18, 34, 16);
    sun.castShadow = quality !== 'low';
    const smSize = quality === 'ultra' ? 1024 : quality === 'high' ? 1024 : 512;
    sun.shadow.mapSize.set(smSize, smSize);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 110;
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.bias = -0.0007;
    scene.add(sun);

    const disposables: Array<{ dispose: () => void }> = [];
    const animatedProps: Array<(t: number) => void> = [];
    const dynState = createChaosWorldDynamicState();

    // 1. World Scenery & Landmarks
    populateChaosWorldScenery(scene, map, disposables, animatedProps);

    // 2. Build Platforms (chunky beveled vinyl decks + glossy colored side rims + bounce drum ribs!)
    const platformMeshMap = new Map<string, THREE.Object3D>();
    for (const p of map.platforms) {
      const grp = new THREE.Group();
      const mat = getChaosPlatformMaterial(p.material, p.colorA, p.colorB, p.hx * 0.7, p.hz * 0.7);
      const rimMat = new THREE.MeshStandardMaterial({
        color: p.rimColor || '#ffffff',
        roughness: 0.26,
        metalness: 0.14,
      });
      disposables.push(rimMat);

      if (p.isCircle) {
        const geo = new THREE.CylinderGeometry(p.hx, p.hx * 0.96, p.hy * 2, 28);
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = quality !== 'low';
        m.receiveShadow = true;
        grp.add(m);

        // Signature Fall Guys glossy rim torus!
        const rimGeo = new THREE.TorusGeometry(p.hx, 0.16, 10, 32);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = p.hy * 0.85;
        grp.add(rim);
        disposables.push(geo, rimGeo);
      } else if (p.isHex) {
        const geo = new THREE.CylinderGeometry(p.hx, p.hx * 0.95, p.hy * 2, 6);
        const m = new THREE.Mesh(geo, mat);
        m.receiveShadow = true;
        grp.add(m);
        disposables.push(geo);
      } else {
        const geo = new THREE.BoxGeometry(p.hx * 2, p.hy * 2, p.hz * 2);
        if (p.slopeZ || p.slopeX) {
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            pos.setY(i, pos.getY(i) + pos.getZ(i) * (p.slopeZ || 0) + pos.getX(i) * (p.slopeX || 0));
          }
          pos.needsUpdate = true;
          geo.computeVertexNormals();
        }
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = quality !== 'low';
        m.receiveShadow = true;
        grp.add(m);

        // Chunky glossy trim bars along left/right edges!
        if (!p.slopeZ && !p.slopeX) {
          const trimGeo = new THREE.BoxGeometry(0.28, p.hy * 2.08, p.hz * 2 + 0.1);
          const tL = new THREE.Mesh(trimGeo, rimMat);
          tL.position.x = -p.hx;
          const tR = new THREE.Mesh(trimGeo, rimMat);
          tR.position.x = p.hx;
          grp.add(tL, tR);
          disposables.push(trimGeo);
        }
        disposables.push(geo);
      }

      grp.position.set(p.x, p.y, p.z);
      scene.add(grp);
      platformMeshMap.set(p.id, grp);
    }

    // 3. Build Multi-Part Sculpted 3D Obstacles
    const obstacleUpdaters: Array<(t: number) => void> = [];
    for (const ob of map.obstacles) {
      if (ob.kind === 'spinner') {
        const hub = new THREE.Group();
        hub.position.set(ob.x, ob.y, ob.z);

        const baseGeo = new THREE.CylinderGeometry(0.55, 0.72, 1.35, 16);
        const baseMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.24, metalness: 0.25 });
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.castShadow = quality !== 'low';
        hub.add(base);

        const barMat = new THREE.MeshStandardMaterial({
          color: ob.color,
          emissive: ob.style === 'neon' ? ob.color : '#000000',
          emissiveIntensity: ob.style === 'neon' ? 0.65 : 0,
          roughness: 0.26,
        });
        const blades = ob.blades || 2;
        const barGeo = new THREE.CapsuleGeometry(0.28, Math.max(0.5, ob.length - 0.5), 8, 12);
        for (let b = 0; b < blades; b++) {
          const arm = new THREE.Group();
          arm.rotation.y = (b * Math.PI * 2) / blades;
          const bar = new THREE.Mesh(barGeo, barMat);
          bar.rotation.z = Math.PI / 2;
          bar.position.x = ob.length / 2;
          bar.castShadow = quality !== 'low';
          arm.add(bar);
          hub.add(arm);
        }
        scene.add(hub);
        disposables.push(baseGeo, baseMat, barGeo, barMat);
        obstacleUpdaters.push((t) => {
          const { angle = 0 } = getChaosObstaclePose(ob, t);
          hub.rotation.y = -angle;
        });
      } else if (ob.kind === 'hammer') {
        // Overhead steel gantry + pendulum shaft + giant weighted hammer head!
        const frameGeo = new THREE.BoxGeometry(ob.armLength * 2.2, 0.35, 0.35);
        const frameMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.3 });
        const gantry = new THREE.Mesh(frameGeo, frameMat);
        gantry.position.set(ob.x, ob.y + 0.2, ob.z);
        scene.add(gantry);

        const pivot = new THREE.Group();
        pivot.position.set(ob.x, ob.y, ob.z);
        const shaftGeo = new THREE.CylinderGeometry(0.14, 0.14, ob.armLength, 10);
        const shaft = new THREE.Mesh(shaftGeo, frameMat);
        shaft.position.y = -ob.armLength / 2;

        const headMat = new THREE.MeshStandardMaterial({ color: ob.color, roughness: 0.25, metalness: 0.25 });
        const headGeo =
          ob.style === 'wrecking_ball' || ob.style === 'lollipop'
            ? new THREE.SphereGeometry(0.88, 18, 14)
            : new THREE.CylinderGeometry(0.68, 0.68, 1.75, 16);
        const head = new THREE.Mesh(headGeo, headMat);
        if (ob.style !== 'wrecking_ball' && ob.style !== 'lollipop') {
          head.rotation.z = Math.PI / 2;
        }
        head.position.y = -ob.armLength;
        head.castShadow = quality !== 'low';
        pivot.add(shaft, head);
        scene.add(pivot);
        disposables.push(frameGeo, frameMat, shaftGeo, headGeo, headMat);
        obstacleUpdaters.push((t) => {
          const { swing = 0 } = getChaosObstaclePose(ob, t);
          pivot.rotation.z = swing;
        });
      } else if (ob.kind === 'fan') {
        const fanGrp = new THREE.Group();
        fanGrp.position.set(ob.x, ob.y, ob.z);
        const ringGeo = new THREE.TorusGeometry(ob.radius * 0.55, 0.25, 12, 24);
        const ringMat = new THREE.MeshStandardMaterial({ color: ob.color, emissive: ob.color, emissiveIntensity: 0.35, roughness: 0.28 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        if (ob.dirY > 0.5) ring.rotation.x = Math.PI / 2;
        else ring.rotation.y = Math.PI / 2;
        fanGrp.add(ring);

        const bladeGrp = new THREE.Group();
        const bGeo = new THREE.BoxGeometry(ob.radius * 0.9, 0.12, 0.35);
        const bMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.3 });
        const b1 = new THREE.Mesh(bGeo, bMat);
        const b2 = new THREE.Mesh(bGeo, bMat);
        b2.rotation.y = Math.PI / 2;
        bladeGrp.add(b1, b2);
        if (ob.dirY <= 0.5) bladeGrp.rotation.z = Math.PI / 2;
        fanGrp.add(bladeGrp);
        scene.add(fanGrp);
        disposables.push(ringGeo, ringMat, bGeo, bMat);
        obstacleUpdaters.push((t) => {
          if (ob.dirY > 0.5) bladeGrp.rotation.y = t * 9;
          else bladeGrp.rotation.x = t * 9;
        });
      } else if (ob.kind === 'pusher') {
        const pGeo = new THREE.BoxGeometry(ob.hx * 2, ob.hy * 2, ob.hz * 2);
        const pMat = new THREE.MeshStandardMaterial({ color: ob.color, roughness: 0.25, metalness: 0.18 });
        const mesh = new THREE.Mesh(pGeo, pMat);
        mesh.position.set(ob.x, ob.y, ob.z);
        mesh.castShadow = quality !== 'low';
        scene.add(mesh);
        disposables.push(pGeo, pMat);
        obstacleUpdaters.push((t) => {
          const { off = 0 } = getChaosObstaclePose(ob, t);
          mesh.position.x = ob.x + (ob.axis === 'x' ? off : 0);
          mesh.position.z = ob.z + (ob.axis === 'z' ? off : 0);
        });
      } else if (ob.kind === 'boulder') {
        const bGeo =
          ob.style === 'log'
            ? new THREE.CylinderGeometry(ob.radius * 0.72, ob.radius * 0.72, 3.2, 14)
            : new THREE.SphereGeometry(ob.radius, 16, 14);
        const bMat = new THREE.MeshStandardMaterial({ color: ob.color, roughness: ob.style === 'snowball' ? 0.5 : 0.75 });
        const mesh = new THREE.Mesh(bGeo, bMat);
        if (ob.style === 'log') mesh.rotation.z = Math.PI / 2;
        mesh.castShadow = quality !== 'low';
        scene.add(mesh);
        disposables.push(bGeo, bMat);
        obstacleUpdaters.push((t) => {
          const bp = getChaosObstaclePose(ob, t);
          mesh.position.set(bp.x || 0, bp.y || 0, bp.z || 0);
          mesh.rotation.x = bp.roll || 0;
        });
      } else if (ob.kind === 'laser') {
        const lGeo = new THREE.CylinderGeometry(0.22, 0.22, ob.width, 12);
        const lMat = new THREE.MeshBasicMaterial({ color: ob.color, transparent: true, opacity: 0.9 });
        const beam = new THREE.Mesh(lGeo, lMat);
        beam.rotation.z = Math.PI / 2;
        beam.position.set(ob.x, ob.y, ob.z);
        scene.add(beam);
        disposables.push(lGeo, lMat);
        obstacleUpdaters.push((t) => {
          const { active } = getChaosObstaclePose(ob, t);
          beam.visible = Boolean(active);
        });
      } else if (ob.kind === 'portal') {
        const pg = new THREE.TorusGeometry(ob.radius, 0.22, 12, 28);
        const pm = new THREE.MeshStandardMaterial({ color: ob.color, emissive: ob.color, emissiveIntensity: 0.9 });
        const pIn = new THREE.Mesh(pg, pm);
        pIn.position.set(ob.entryX, ob.entryY + 0.8, ob.entryZ);
        const pOut = new THREE.Mesh(pg, pm);
        pOut.position.set(ob.exitX, ob.exitY + 0.8, ob.exitZ);
        scene.add(pIn, pOut);
        disposables.push(pg, pm);
        obstacleUpdaters.push((t) => {
          pIn.rotation.z = t * 2.5;
          pOut.rotation.z = -t * 2.5;
        });
      }
    }

    // 4. Floating Golden Crown (for Volcano Crown #25 & Crownfall Coliseum #30!)
    let crownMesh: THREE.Group | null = null;
    if (map.crownPos) {
      crownMesh = new THREE.Group();
      const cGeo = new THREE.CylinderGeometry(1.1, 0.85, 1.0, 6);
      const cMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.55,
        metalness: 0.88,
        roughness: 0.14,
      });
      const cm = new THREE.Mesh(cGeo, cMat);
      crownMesh.add(cm);
      crownMesh.position.set(map.crownPos[0], map.crownPos[1], map.crownPos[2]);
      scene.add(crownMesh);
      disposables.push(cGeo, cMat);
    }

    // 5. Build 3D Character Rigs for all active Racers (1..30!)
    const rigMap = new Map<string, ChaosCharacterRig>();
    for (const r of racersRef.current) {
      const rig = buildChaosCharacterRig(r.cosmetics, r.displayName, r.id === myIdRef.current, quality !== 'low');
      rig.root.position.set(r.x, r.y, r.z);
      scene.add(rig.root);
      rigMap.set(r.id, rig);
    }

    // 6. Desktop Keyboard + Mouse/Touch Camera Drag Listeners
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.code;
      inputRef.current.keys.add(k);
      if (k === 'Space') inputRef.current.jumpQueued = true;
      if (k === 'ControlLeft' || k === 'ControlRight' || k === 'KeyE') inputRef.current.diveQueued = true;
      if (k === 'ShiftLeft' || k === 'ShiftRight') inputRef.current.slideHeld = true;
      if (k === 'KeyF') inputRef.current.grabHeld = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.code;
      inputRef.current.keys.delete(k);
      if (k === 'ShiftLeft' || k === 'ShiftRight') inputRef.current.slideHeld = false;
      if (k === 'KeyF') inputRef.current.grabHeld = false;
    };

    let camDragId: number | null = null;
    let lastCamX = 0;
    let lastCamY = 0;
    const onPointerDown = (e: PointerEvent) => {
      camDragId = e.pointerId;
      lastCamX = e.clientX;
      lastCamY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== camDragId) return;
      const dx = e.clientX - lastCamX;
      const dy = e.clientY - lastCamY;
      lastCamX = e.clientX;
      lastCamY = e.clientY;
      inputRef.current.camYaw -= dx * 0.006;
      inputRef.current.camPitch = Math.max(0.18, Math.min(1.05, inputRef.current.camPitch + dy * 0.005));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === camDragId) camDragId = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const onResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth || window.innerWidth;
      const h = mountRef.current.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // 7. Main 60 FPS Simulation, Obstacle Sync & Smooth Camera Loop
    let rafId = 0;
    let lastNow = performance.now();
    let clockSec = 0;
    let roundElapsedMs = 0;
    let lastHudMs = 0;
    let lastPoseBroadcastMs = 0;
    const camPosCur = new THREE.Vector3(0, 14, 18);
    const camLookCur = new THREE.Vector3(0, 2, -10);

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      clockSec += dt;

      const curPhase = phaseRef.current;
      if (curPhase === 'playing') {
        roundElapsedMs += dt * 1000;
      }

      // Animate world props, platforms & obstacles
      for (const fn of animatedProps) fn(clockSec);
      for (const fn of obstacleUpdaters) fn(clockSec);

      for (const p of map.platforms) {
        const obj = platformMeshMap.get(p.id);
        if (!obj) continue;
        const pose = getPlatformPose(p, clockSec, dynState);
        obj.position.set(
          pose.x + (pose.shaking ? Math.sin(clockSec * 55) * 0.1 : 0),
          pose.y,
          pose.z
        );
        if (p.kind === 'rotating_disc' && p.spinSpeed) {
          obj.rotation.y = -clockSec * p.spinSpeed;
        } else if (p.kind === 'seesaw') {
          obj.rotation.z = -pose.tiltX;
        }
        obj.visible = !pose.dropped;
      }

      if (crownMesh && map.crownPos) {
        crownMesh.position.y = map.crownPos[1] + Math.sin(clockSec * 2.4) * 0.55;
        crownMesh.rotation.y = clockSec * 1.8;
      }

      // Build local player input
      const inp = inputRef.current;
      let moveX = inp.stickX;
      let moveZ = inp.stickY;
      if (inp.keys.has('KeyA') || inp.keys.has('ArrowLeft')) moveX -= 1;
      if (inp.keys.has('KeyD') || inp.keys.has('ArrowRight')) moveX += 1;
      if (inp.keys.has('KeyW') || inp.keys.has('ArrowUp')) moveZ -= 1;
      if (inp.keys.has('KeyS') || inp.keys.has('ArrowDown')) moveZ += 1;
      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 1) {
        moveX /= mLen;
        moveZ /= mLen;
      }

      const myInput = {
        moveX,
        moveZ,
        jumpPressed: inp.jumpQueued,
        divePressed: inp.diveQueued,
        slideHeld: inp.slideHeld,
        grabHeld: inp.grabHeld,
        cameraYaw: inp.camYaw,
      };
      inp.jumpQueued = false;
      inp.diveQueued = false;

      // Step physics for local player + local bots (or interpolate remote players in online matches)
      const list = racersRef.current;
      for (const r of list) {
        if (curPhase === 'playing') {
          if (r.id === myIdRef.current) {
            stepChaosRacer(r, myInput, map, dynState, dt, clockSec, (ev) => {
              if (ev.kind === 'jump') chaosSound.playJump();
              else if (ev.kind === 'dive') chaosSound.playDive();
              else if (ev.kind === 'bounce') chaosSound.playBounceDrum();
              else if (ev.kind === 'bonk' || ev.kind === 'laser') chaosSound.playBonk();
              else if (ev.kind === 'hex_crack') chaosSound.playHexCrack();
              else if (ev.kind === 'portal') chaosSound.playPortal();
              else if (ev.kind === 'qualify') {
                chaosSound.playQualify();
                onQualRef.current(r.id, Math.round(roundElapsedMs));
              } else if (ev.kind === 'respawn' && map.archetype === 'survival') {
                chaosSound.playEliminated();
                onElimRef.current(r.id);
              }
            });
          } else if (r.isBot && !isOnlineRef.current) {
            const bIn = computeBotInput(r, map, clockSec, dynState);
            stepChaosRacer(r, bIn, map, dynState, dt, clockSec, (ev) => {
              if (ev.kind === 'qualify') {
                onQualRef.current(r.id, Math.round(roundElapsedMs));
              } else if (ev.kind === 'respawn' && map.archetype === 'survival') {
                onElimRef.current(r.id);
              }
            });
          } else if (isOnlineRef.current) {
            // Smoothly interpolate real multiplayer peers from Realtime Broadcast poses
            const rp = remotePosesRef.current.get(r.id);
            if (rp) {
              const lerp = Math.min(1, dt * 14);
              r.x += (rp.x - r.x) * lerp;
              r.y += (rp.y - r.y) * lerp;
              r.z += (rp.z - r.z) * lerp;
              r.yaw = rp.yaw;
              r.anim = rp.anim;
              r.progress = rp.progress;
            }
          }
        }

        const rig = rigMap.get(r.id);
        if (rig) {
          rig.root.position.set(r.x, r.y, r.z);
          rig.root.rotation.y = r.yaw;
          rig.updateAnimation(r.anim, clockSec + r.seatIndex * 0.37, Math.hypot(r.vx, r.vz));
        }
      }

      // Broadcast my pose to online multiplayer peers (~18Hz)
      if (isOnlineRef.current && curPhase === 'playing' && onPoseRef.current && now - lastPoseBroadcastMs > 55) {
        lastPoseBroadcastMs = now;
        const me = list.find((p) => p.id === myIdRef.current);
        if (me) {
          onPoseRef.current({
            userId: me.id,
            x: Math.round(me.x * 100) / 100,
            y: Math.round(me.y * 100) / 100,
            z: Math.round(me.z * 100) / 100,
            yaw: Math.round(me.yaw * 100) / 100,
            anim: me.anim,
            progress: Math.round(me.progress * 1000) / 1000,
            ts: Date.now(),
          });
        }
      }

      // Smooth Third-Person Camera (Opening Flyover -> Follow -> Spectator -> Victory Orbit!)
      const me = list.find((p) => p.id === myIdRef.current);
      const alive = list.filter((p) => !p.eliminated);
      let camTarget = me;
      if (me && (me.eliminated || me.qualified) && alive.length > 0) {
        const activeRacers = alive.filter((p) => !p.qualified);
        const pool = activeRacers.length > 0 ? activeRacers : alive;
        camTarget = pool[inp.spectateIdx % pool.length];
      }

      const desiredPos = new THREE.Vector3();
      const desiredLook = new THREE.Vector3();

      if (curPhase === 'countdown') {
        // Dramatic opening flyover showcasing the 3D parkour & crowd!
        desiredPos.set(Math.sin(clockSec * 0.7) * 14, 12, map.spawnOrigin[2] + 15);
        desiredLook.set(0, 2.5, map.spawnOrigin[2] - 18);
      } else if (curPhase === 'finished' && camTarget) {
        desiredPos.set(
          camTarget.x + Math.sin(clockSec * 0.9) * 5.2,
          camTarget.y + 3.2,
          camTarget.z + Math.cos(clockSec * 0.9) * 5.2
        );
        desiredLook.set(camTarget.x, camTarget.y + 1.0, camTarget.z);
      } else if (camTarget) {
        const dist = 7.4;
        const hOff = 2.8 + inp.camPitch * 4.2;
        desiredPos.set(
          camTarget.x + Math.sin(inp.camYaw) * dist,
          camTarget.y + hOff,
          camTarget.z + Math.cos(inp.camYaw) * dist
        );
        desiredLook.set(camTarget.x, camTarget.y + 1.15, camTarget.z - Math.cos(inp.camYaw) * 1.4);
      }

      const cDamp = 1 - Math.exp(-dt * 8.5);
      camPosCur.lerp(desiredPos, cDamp);
      camLookCur.lerp(desiredLook, cDamp);
      camera.position.copy(camPosCur);
      camera.lookAt(camLookCur);

      // Update dynamic HUD info at ~8Hz
      if (now - lastHudMs > 120) {
        lastHudMs = now;
        const qualifiedCount = list.filter((p) => p.qualified).length;
        const sorted = [...list].sort(
          (a, b) =>
            (a.qualified ? 0 : 1) - (b.qualified ? 0 : 1) ||
            (a.finishRank ?? 99) - (b.finishRank ?? 99) ||
            b.progress - a.progress
        );
        const myRank = Math.max(1, sorted.findIndex((p) => p.id === myIdRef.current) + 1);
        onHudRef.current({
          myProgress: me?.progress || 0,
          aliveCount: alive.length,
          qualifiedCount,
          myRank,
        });
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      rigMap.forEach((rig) => rig.dispose());
      disposables.forEach((d) => d.dispose());
      envMap.dispose();
      renderer.dispose();
    };
  }, [map, quality]);

  return (
    <div
      ref={mountRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        touchAction: 'none',
        userSelect: 'none',
        overflow: 'hidden',
      }}
    />
  );
});
