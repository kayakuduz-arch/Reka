import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { getMinigolfThemeSpec, MINIGOLF_CLUB_SKINS } from './minigolfCatalog';
import {
  BALL_RADIUS,
  CUP_RADIUS,
  getObstacleDynamicPose,
  getPatchWorldCenter,
  predictAimGuide,
  stepMinigolfBall,
  strikeBall,
} from './minigolfPhysics';
import { minigolfSound } from './minigolfSoundEngine';
import {
  buildMinigolfEnvMap,
  createGolfBallMaterial,
  createSurfaceZoneMaterial,
  createWallMaterial,
} from './MinigolfTextures';
import type {
  MinigolfGraphicsQuality,
  MinigolfHoleSpec,
  MinigolfPlayerEntity,
} from './types';

export interface MinigolfShotResolution {
  playerId: string;
  angle: number;
  power: number;
  clockSec: number;
  endPos: [number, number, number];
  sunk: boolean;
  penalized: boolean;
  strokesThisHole: number;
}

export interface MinigolfScene3DHandle {
  executePutt: (playerId: string, angle: number, power: number, clockSec?: number) => void;
  setCameraMode: (mode: 'follow' | 'overview') => void;
  getClockSec: () => number;
}

interface MinigolfScene3DProps {
  hole: MinigolfHoleSpec;
  players: MinigolfPlayerEntity[];
  activePlayerId: string | null;
  myUserId: string;
  canShoot: boolean;
  showAimLine: boolean;
  quality: MinigolfGraphicsQuality;
  aimAngle: number;
  aimPower: number;
  onAimChange: (next: { angle?: number; power?: number }) => void;
  onLocalShotTriggered: (angle: number, power: number, clockSec: number) => void;
  onShotFinished: (res: MinigolfShotResolution) => void;
}

/** Build rich theme-authentic 3D scenery around the course so the world feels vibrant and alive! */
function populateThemeWorldScenery(
  scene: THREE.Scene,
  themeId: MinigolfHoleSpec['theme'],
  disposables: Array<{ dispose: () => void }>,
  quality: MinigolfGraphicsQuality
) {
  const theme = getMinigolfThemeSpec(themeId);
  const castShadow = quality !== 'low';

  if (themeId === 'tropical') {
    // Turquoise ocean floor plane
    const seaGeo = new THREE.CircleGeometry(42, 48);
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      roughness: 0.16,
      metalness: 0.25,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.85;
    scene.add(sea);

    // Sandy beach ring around island
    const sandGeo = new THREE.CylinderGeometry(11.5, 13.2, 0.45, 36);
    const sandMat = new THREE.MeshStandardMaterial({ color: '#f3d9a4', roughness: 0.94 });
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.position.y = -0.82;
    sand.receiveShadow = true;
    scene.add(sand);

    // Palm trees around perimeter
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 3.6, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.88 });
    const frondGeo = new THREE.ConeGeometry(0.95, 2.2, 6);
    const frondMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.72 });
    const spots: Array<[number, number]> = [
      [-6.5, -5.5], [6.5, -5.0], [-7.2, 3.8], [7.0, 4.2], [-5.2, -9.2], [5.8, -8.8], [0, -10.5],
    ];
    for (const [px, pz] of spots) {
      const palm = new THREE.Group();
      palm.position.set(px, -0.6, pz);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.7;
      trunk.rotation.z = (px > 0 ? -1 : 1) * 0.14;
      trunk.castShadow = castShadow;
      palm.add(trunk);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(frondGeo, frondMat);
        const a = (f / 5) * Math.PI * 2;
        frond.position.set(Math.cos(a) * 0.85, 3.4, Math.sin(a) * 0.85);
        frond.rotation.z = Math.cos(a) * 1.1;
        frond.rotation.x = Math.sin(a) * 1.1;
        frond.castShadow = castShadow;
        palm.add(frond);
      }
      scene.add(palm);
    }
    disposables.push(seaGeo, seaMat, sandGeo, sandMat, trunkGeo, trunkMat, frondGeo, frondMat);
  } else if (themeId === 'cyber') {
    // Glowing cyber horizon grid floor
    const gridFloor = new THREE.GridHelper(64, 48, '#22d3ee', '#4c1d95');
    gridFloor.position.y = -1.4;
    scene.add(gridFloor);

    // Neon skyscraper silhouettes around perimeter
    const bGeo = new THREE.BoxGeometry(2.4, 1, 2.4);
    const bMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.65 });
    const winMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
    const winMat2 = new THREE.MeshBasicMaterial({ color: '#d946ef' });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const r = 13.5 + (i % 3) * 2.8;
      const h = 5 + (i % 4) * 3.2;
      const tower = new THREE.Mesh(bGeo, bMat);
      tower.scale.set(1, h, 1);
      tower.position.set(Math.cos(ang) * r, h / 2 - 2.0, Math.sin(ang) * r);
      scene.add(tower);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(2.46, 0.18, 2.46),
        i % 2 === 0 ? winMat : winMat2
      );
      strip.position.set(Math.cos(ang) * r, h - 2.2, Math.sin(ang) * r);
      scene.add(strip);
      disposables.push(strip.geometry);
    }
    disposables.push(bGeo, bMat, winMat, winMat2);
  } else if (themeId === 'candy') {
    // Pastel frosting ground
    const groundGeo = new THREE.CircleGeometry(38, 40);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.78 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.9;
    ground.receiveShadow = true;
    scene.add(ground);

    // Giant swirling lollipops around the course
    const stickGeo = new THREE.CylinderGeometry(0.1, 0.1, 3.2, 10);
    const stickMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
    const headGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.28, 24);
    const colors = ['#f43f5e', '#38bdf8', '#facc15', '#a855f7', '#34d399'];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.2;
      const r = 9.8 + (i % 2) * 2.2;
      const g = new THREE.Group();
      g.position.set(Math.cos(ang) * r, -0.8, Math.sin(ang) * r);
      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.position.y = 1.6;
      g.add(stick);
      const hMat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.25 });
      disposables.push(hMat);
      const head = new THREE.Mesh(headGeo, hMat);
      head.rotation.x = Math.PI / 2;
      head.rotation.z = ang;
      head.position.y = 3.4;
      head.castShadow = castShadow;
      g.add(head);
      scene.add(g);
    }
    disposables.push(groundGeo, groundMat, stickGeo, stickMat, headGeo);
  } else if (themeId === 'medieval') {
    // Cobblestone courtyard ground
    const groundGeo = new THREE.CircleGeometry(36, 36);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#3f4b5b', roughness: 0.92 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.95;
    ground.receiveShadow = true;
    scene.add(ground);

    // Stone castle watchtowers around the courtyard
    const tGeo = new THREE.CylinderGeometry(1.15, 1.35, 5.2, 12);
    const tMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 });
    const rGeo = new THREE.ConeGeometry(1.5, 2.2, 12);
    const rMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const dist = 12.2;
      const grp = new THREE.Group();
      grp.position.set(Math.cos(ang) * dist, -0.9, Math.sin(ang) * dist);
      const tower = new THREE.Mesh(tGeo, tMat);
      tower.position.y = 2.6;
      tower.castShadow = castShadow;
      const roof = new THREE.Mesh(rGeo, rMat);
      roof.position.y = 6.2;
      grp.add(tower, roof);
      scene.add(grp);
    }
    disposables.push(groundGeo, groundMat, tGeo, tMat, rGeo, rMat);
  } else if (themeId === 'space') {
    // Deep starfield
    const starPositions = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const rad = 26 + Math.random() * 16;
      starPositions[i * 3] = rad * Math.sin(ph) * Math.cos(th);
      starPositions[i * 3 + 1] = rad * Math.cos(ph);
      starPositions[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: '#e0f2fe', size: 0.24 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Glowing Earth-like planet & Saturn ring planet in the sky!
    const earthGeo = new THREE.SphereGeometry(5.2, 28, 20);
    const earthMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      roughness: 0.6,
    });
    const earth = new THREE.Mesh(earthGeo, earthMat);
    earth.position.set(-14, 7, -18);
    scene.add(earth);

    const satGeo = new THREE.SphereGeometry(2.6, 24, 16);
    const satMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#92400e', emissiveIntensity: 0.25 });
    const sat = new THREE.Mesh(satGeo, satMat);
    sat.position.set(16, 6, -15);
    const ringGeo = new THREE.RingGeometry(3.4, 5.1, 36);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#fde68a', side: THREE.DoubleSide, transparent: true, opacity: 0.65 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.38;
    sat.add(ring);
    scene.add(sat);

    disposables.push(starGeo, starMat, earthGeo, earthMat, satGeo, satMat, ringGeo, ringMat);
  } else {
    // Forest Adventure: lush moss terrain + layered pine trees & mossy boulders
    const gGeo = new THREE.CircleGeometry(38, 40);
    const gMat = new THREE.MeshStandardMaterial({ color: '#1f4e28', roughness: 0.94 });
    const gMesh = new THREE.Mesh(gGeo, gMat);
    gMesh.rotation.x = -Math.PI / 2;
    gMesh.position.y = -0.85;
    gMesh.receiveShadow = true;
    scene.add(gMesh);

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.4, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
    const coneGeo = new THREE.ConeGeometry(1.15, 2.5, 8);
    const pineMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const rockGeo = new THREE.DodecahedronGeometry(0.75, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 });

    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.15;
      const dist = 9.5 + (i % 3) * 2.2;
      const tree = new THREE.Group();
      tree.position.set(Math.cos(ang) * dist, -0.85, Math.sin(ang) * dist);
      const t = new THREE.Mesh(trunkGeo, trunkMat);
      t.position.y = 0.7;
      const c1 = new THREE.Mesh(coneGeo, pineMat);
      c1.position.y = 2.2;
      c1.castShadow = castShadow;
      const c2 = new THREE.Mesh(coneGeo, pineMat);
      c2.scale.set(0.75, 0.75, 0.75);
      c2.position.y = 3.5;
      c2.castShadow = castShadow;
      tree.add(t, c1, c2);
      scene.add(tree);

      if (i % 2 === 0) {
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.position.set(Math.cos(ang + 0.2) * (dist - 2.4), -0.45, Math.sin(ang + 0.2) * (dist - 2.4));
        rock.scale.set(1.2, 0.7, 1.0);
        scene.add(rock);
      }
    }
    disposables.push(gGeo, gMat, trunkGeo, trunkMat, coneGeo, pineMat, rockGeo, rockMat);
  }

  // Subtle decorative glowing orb lamps along course perimeter
  const lampGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const lampMat = new THREE.MeshBasicMaterial({ color: theme.accentColor });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(Math.cos(ang) * 7.8, 1.2, Math.sin(ang) * 7.8);
    scene.add(lamp);
  }
  disposables.push(lampGeo, lampMat);
}

export const MinigolfScene3D = forwardRef<MinigolfScene3DHandle, MinigolfScene3DProps>(
  function MinigolfScene3D(
    {
      hole,
      players,
      activePlayerId,
      canShoot,
      showAimLine,
      quality,
      aimAngle,
      aimPower,
      onAimChange,
      onLocalShotTriggered,
      onShotFinished,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    const holeRef = useRef(hole);
    const playersRef = useRef(players);
    const activePlayerIdRef = useRef(activePlayerId);
    const canShootRef = useRef(canShoot);
    const showAimLineRef = useRef(showAimLine);
    const aimAngleRef = useRef(aimAngle);
    const aimPowerRef = useRef(aimPower);
    const onAimChangeRef = useRef(onAimChange);
    const onLocalShotRef = useRef(onLocalShotTriggered);
    const onShotFinishedRef = useRef(onShotFinished);

    holeRef.current = hole;
    playersRef.current = players;
    activePlayerIdRef.current = activePlayerId;
    canShootRef.current = canShoot;
    showAimLineRef.current = showAimLine;
    aimAngleRef.current = aimAngle;
    aimPowerRef.current = aimPower;
    onAimChangeRef.current = onAimChange;
    onLocalShotRef.current = onLocalShotTriggered;
    onShotFinishedRef.current = onShotFinished;

    const clockSecRef = useRef(0);
    const activeShotRef = useRef<{
      playerId: string;
      angle: number;
      power: number;
      startClockSec: number;
      penalized: boolean;
      elapsed: number;
      swingAnim: number;
    } | null>(null);

    const camRef = useRef({
      mode: 'follow' as 'follow' | 'overview',
      azimuth: 0,
      polar: 0.88,
      radius: 5.4,
      curAzimuth: 0,
      curPolar: 0.88,
      curRadius: 5.4,
      curTarget: new THREE.Vector3(0, 0, 4),
      userOrbited: false,
      lastSyncedAimAngle: 0,
    });

    const spawnParticlesFnRef = useRef<((x: number, y: number, z: number, color: string, count: number) => void) | null>(
      null
    );

    useImperativeHandle(ref, () => ({
      executePutt: (playerId: string, angle: number, power: number, clockSec?: number) => {
        const pl = playersRef.current.find((p) => p.id === playerId);
        if (!pl || pl.ball.sunk) return;
        if (clockSec !== undefined) {
          clockSecRef.current = clockSec;
        }
        strikeBall(pl.ball, angle, power);
        minigolfSound.playPuttStrike(power);
        minigolfSound.startRollLoop();
        spawnParticlesFnRef.current?.(pl.ball.x, pl.ball.y, pl.ball.z, '#ffe14d', 12);
        activeShotRef.current = {
          playerId,
          angle,
          power,
          startClockSec: clockSecRef.current,
          penalized: false,
          elapsed: 0,
          swingAnim: 1.0,
        };
      },
      setCameraMode: (mode: 'follow' | 'overview') => {
        camRef.current.mode = mode;
        camRef.current.userOrbited = false;
        if (mode === 'overview') {
          camRef.current.polar = 0.56;
          camRef.current.radius = 13.5;
        } else {
          camRef.current.polar = 0.88;
          camRef.current.radius = 5.4;
        }
      },
      getClockSec: () => clockSecRef.current,
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const theme = getMinigolfThemeSpec(hole.theme);

      const maxDpr =
        quality === 'ultra' ? 1.55 : quality === 'high' ? 1.25 : quality === 'medium' ? 1.05 : 0.85;
      const renderer = new THREE.WebGLRenderer({
        antialias: quality === 'ultra' || quality === 'high',
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = quality !== 'low';
      renderer.shadowMap.type = THREE.PCFShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(theme.skyTop);
      scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
      const envMap = buildMinigolfEnvMap(renderer, hole.theme);
      scene.environment = envMap;

      const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 110);

      // Theme Lighting
      const hemi = new THREE.HemisphereLight(theme.sunColor, theme.ambientColor, 0.85);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(theme.sunColor, 1.85);
      sun.position.set(8, 15, 7);
      sun.castShadow = quality !== 'low';
      const smSize = quality === 'ultra' ? 1024 : quality === 'high' ? 1024 : 512;
      sun.shadow.mapSize.set(smSize, smSize);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 40;
      sun.shadow.camera.left = -12;
      sun.shadow.camera.right = 12;
      sun.shadow.camera.top = 12;
      sun.shadow.camera.bottom = -12;
      sun.shadow.bias = -0.0006;
      scene.add(sun);

      const disposables: Array<{ dispose: () => void }> = [];

      // 1. Theme World Scenery
      populateThemeWorldScenery(scene, hole.theme, disposables, quality);

      // 2. Build Course Surfaces (including ramps, bridges, turntables, tunnels, sand, ice, boost, water)
      const animatedSurfaces: Array<{ patch: MinigolfHoleSpec['surfaces'][number]; mesh: THREE.Object3D }> = [];
      const underMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
      disposables.push(underMat);

      for (const p of hole.surfaces) {
        const { material, dispose } = createSurfaceZoneMaterial(p.zone, hole.theme, p.hx * 1.4, p.hz * 1.4);
        disposables.push({ dispose });

        let mesh: THREE.Mesh;
        if (p.isCircle) {
          const geo = new THREE.CylinderGeometry(p.hx, p.hx, 0.24, 36);
          disposables.push(geo);
          mesh = new THREE.Mesh(geo, material);
          mesh.position.set(p.x, p.y - 0.12, p.z);
        } else {
          // Build exact sloped top deck geometry when slopeX or slopeZ is present!
          const geo = new THREE.BoxGeometry(p.hx * 2, 0.24, p.hz * 2, 1, 1, 1);
          const sx = p.slopeX || 0;
          const sz = p.slopeZ || 0;
          if (sx !== 0 || sz !== 0) {
            const pos = geo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
              const vx = pos.getX(i);
              const vy = pos.getY(i);
              const vz = pos.getZ(i);
              pos.setY(i, vy + vx * sx + vz * sz);
            }
            pos.needsUpdate = true;
            geo.computeVertexNormals();
          }
          disposables.push(geo);
          mesh = new THREE.Mesh(geo, material);
          mesh.position.set(p.x, p.y - 0.12, p.z);
          mesh.rotation.y = p.rotY || 0;
        }
        mesh.receiveShadow = true;
        mesh.castShadow = quality !== 'low' && p.zone !== 'water';
        scene.add(mesh);

        // Optional Tunnel Roof Archway
        if (p.hasTunnelRoof) {
          const archGeo = new THREE.CylinderGeometry(p.hx + 0.08, p.hx + 0.08, p.hz * 2, 20, 1, true, 0, Math.PI);
          const archMat = new THREE.MeshStandardMaterial({
            color: hole.theme === 'cyber' ? '#312e81' : '#5c3a21',
            roughness: 0.6,
            metalness: hole.theme === 'cyber' ? 0.65 : 0.1,
            side: THREE.DoubleSide,
          });
          const arch = new THREE.Mesh(archGeo, archMat);
          arch.rotation.z = Math.PI / 2;
          arch.rotation.y = Math.PI / 2;
          arch.position.set(p.x, p.y + 0.05, p.z);
          arch.castShadow = quality !== 'low';
          scene.add(arch);
          disposables.push(archGeo, archMat);
        }

        if (p.movingBridge || p.turntableSpeed) {
          animatedSurfaces.push({ patch: p, mesh });
        }
      }

      // 3. Build Walls & Borders
      for (const w of hole.walls) {
        const dx = w.x2 - w.x1;
        const dz = w.z2 - w.z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.01) continue;
        const h = w.height ?? 0.34;
        const thick = w.thickness ?? 0.13;
        const { material, dispose } = createWallMaterial(w.material || 'wood');
        disposables.push({ dispose });

        const geo = new THREE.BoxGeometry(len + thick, h, thick);
        disposables.push(geo);
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set((w.x1 + w.x2) / 2, (w.y ?? 0) + h / 2 - 0.04, (w.z1 + w.z2) / 2);
        mesh.rotation.y = -Math.atan2(dz, dx);
        mesh.castShadow = quality !== 'low';
        mesh.receiveShadow = true;
        scene.add(mesh);
      }

      // 4. Golf Cup + Glowing Rim + Flagpole
      const cupGroup = new THREE.Group();
      cupGroup.position.set(hole.cup[0], hole.cup[1], hole.cup[2]);
      const cupHoleGeo = new THREE.CylinderGeometry(CUP_RADIUS, CUP_RADIUS, 0.05, 28);
      const cupHoleMat = new THREE.MeshBasicMaterial({ color: '#05070c' });
      const cupHole = new THREE.Mesh(cupHoleGeo, cupHoleMat);
      cupHole.position.y = -0.01;
      cupGroup.add(cupHole);

      const cupRimGeo = new THREE.TorusGeometry(CUP_RADIUS + 0.02, 0.028, 12, 32);
      const cupRimMat = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: theme.accentColor,
        emissiveIntensity: hole.theme === 'cyber' || hole.theme === 'space' ? 0.9 : 0.25,
        metalness: 0.6,
        roughness: 0.2,
      });
      const cupRim = new THREE.Mesh(cupRimGeo, cupRimMat);
      cupRim.rotation.x = Math.PI / 2;
      cupRim.position.y = 0.012;
      cupGroup.add(cupRim);

      const poleGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.9, 10);
      const poleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.7, roughness: 0.2 });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(0, 0.95, 0);
      cupGroup.add(pole);

      const flagGeo = new THREE.PlaneGeometry(0.62, 0.36);
      const flagMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#991b1b',
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
      });
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(0.32, 1.72, 0);
      cupGroup.add(flag);
      scene.add(cupGroup);
      disposables.push(cupHoleGeo, cupHoleMat, cupRimGeo, cupRimMat, poleGeo, poleMat, flagGeo, flagMat);

      // 5. Build Live Animated 3D Obstacles
      const animatedObstacles: Array<{
        ob: MinigolfHoleSpec['obstacles'][number];
        pivot: THREE.Object3D;
      }> = [];

      for (const ob of hole.obstacles) {
        if (ob.kind === 'windmill') {
          const baseGeo = new THREE.CylinderGeometry(0.36, 0.56, 1.75, 10);
          const baseMat = new THREE.MeshStandardMaterial({
            color: hole.theme === 'cyber' ? '#312e81' : '#b45309',
            roughness: 0.65,
          });
          const base = new THREE.Mesh(baseGeo, baseMat);
          base.position.set(ob.x, ob.y + 0.88, ob.z - 0.38);
          base.castShadow = quality !== 'low';
          scene.add(base);

          const hub = new THREE.Group();
          hub.position.set(ob.x, ob.y + 1.15, ob.z);
          const bladeGeo = new THREE.BoxGeometry(0.22, ob.bladeLength, 0.08);
          const bladeMat = new THREE.MeshStandardMaterial({
            color: hole.theme === 'cyber' ? '#22d3ee' : '#fef3c7',
            emissive: hole.theme === 'cyber' ? '#0891b2' : '#000000',
            emissiveIntensity: hole.theme === 'cyber' ? 0.6 : 0,
            roughness: 0.4,
          });
          for (let b = 0; b < 4; b++) {
            const holder = new THREE.Group();
            holder.rotation.z = (b * Math.PI) / 2;
            const blade = new THREE.Mesh(bladeGeo, bladeMat);
            blade.position.y = -ob.bladeLength / 2;
            blade.castShadow = quality !== 'low';
            holder.add(blade);
            hub.add(holder);
          }
          scene.add(hub);
          animatedObstacles.push({ ob, pivot: hub });
          disposables.push(baseGeo, baseMat, bladeGeo, bladeMat);
        } else if (ob.kind === 'gate') {
          const gateGeo = new THREE.BoxGeometry(ob.width, 0.58, 0.16);
          const gateMat = new THREE.MeshStandardMaterial({
            color: hole.theme === 'cyber' ? '#f43f5e' : '#94a3b8',
            emissive: hole.theme === 'cyber' ? '#e11d48' : '#000000',
            emissiveIntensity: hole.theme === 'cyber' ? 0.7 : 0,
            metalness: 0.7,
            roughness: 0.25,
          });
          const gateMesh = new THREE.Mesh(gateGeo, gateMat);
          gateMesh.position.set(ob.x, ob.y + 0.29, ob.z);
          gateMesh.castShadow = quality !== 'low';
          scene.add(gateMesh);
          animatedObstacles.push({ ob, pivot: gateMesh });
          disposables.push(gateGeo, gateMat);
        } else if (ob.kind === 'hammer') {
          const frameGeo = new THREE.BoxGeometry(2.6, 0.12, 0.14);
          const frameMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.75, roughness: 0.3 });
          const bar = new THREE.Mesh(frameGeo, frameMat);
          bar.position.set(ob.x, ob.y + 1.55, ob.z);
          scene.add(bar);

          const pivot = new THREE.Group();
          pivot.position.set(ob.x, ob.y + 1.55, ob.z);
          const armGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.35, 10);
          const arm = new THREE.Mesh(armGeo, frameMat);
          arm.position.y = -0.68;
          const headGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.54, 16);
          const headMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.7, roughness: 0.22 });
          const head = new THREE.Mesh(headGeo, headMat);
          head.rotation.z = Math.PI / 2;
          head.position.y = -1.35;
          head.castShadow = quality !== 'low';
          pivot.add(arm, head);
          scene.add(pivot);
          animatedObstacles.push({ ob, pivot });
          disposables.push(frameGeo, frameMat, armGeo, headGeo, headMat);
        } else if (ob.kind === 'bumper') {
          const bGeo = new THREE.CylinderGeometry(ob.radius, ob.radius * 1.08, 0.34, 24);
          const bMat = new THREE.MeshStandardMaterial({
            color: '#facc15',
            emissive: '#f59e0b',
            emissiveIntensity: 0.45,
            metalness: 0.4,
            roughness: 0.2,
          });
          const bMesh = new THREE.Mesh(bGeo, bMat);
          bMesh.position.set(ob.x, ob.y + 0.17, ob.z);
          bMesh.castShadow = quality !== 'low';
          scene.add(bMesh);
          disposables.push(bGeo, bMat);
        } else if (ob.kind === 'portal') {
          const pGeo = new THREE.TorusGeometry(ob.radius, 0.07, 12, 28);
          const pMat = new THREE.MeshStandardMaterial({
            color: ob.color,
            emissive: ob.color,
            emissiveIntensity: 0.95,
            roughness: 0.15,
          });
          const entryRing = new THREE.Mesh(pGeo, pMat);
          entryRing.rotation.x = Math.PI / 2;
          entryRing.position.set(ob.entryX, ob.entryY + 0.05, ob.entryZ);
          scene.add(entryRing);

          const exitRing = new THREE.Mesh(pGeo, pMat);
          exitRing.rotation.x = Math.PI / 2;
          exitRing.position.set(ob.exitX, ob.exitY + 0.05, ob.exitZ);
          scene.add(exitRing);
          animatedObstacles.push({ ob, pivot: entryRing });
          disposables.push(pGeo, pMat);
        }
      }

      // 6. Player Golf Balls (with dimpled PBR skin + soft contact shadow blob!)
      const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 24, 18);
      const shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.25, 16);
      const shadowMat = new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      disposables.push(ballGeo, shadowGeo, shadowMat);

      const ballMeshMap = new Map<string, { ball: THREE.Mesh; shadow: THREE.Mesh }>();
      for (const pl of playersRef.current) {
        const { material, dispose } = createGolfBallMaterial(pl.cosmetics.ballSkinId, pl.color);
        disposables.push({ dispose });
        const mesh = new THREE.Mesh(ballGeo, material);
        mesh.castShadow = quality !== 'low';
        mesh.position.set(pl.ball.x, pl.ball.y, pl.ball.z);
        scene.add(mesh);

        const sh = new THREE.Mesh(shadowGeo, shadowMat);
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(pl.ball.x, pl.ball.y - BALL_RADIUS + 0.012, pl.ball.z);
        scene.add(sh);
        ballMeshMap.set(pl.id, { ball: mesh, shadow: sh });
      }

      // 7. Animated 3D Putter Club (skinned with active player's club cosmetic!)
      const putterGroup = new THREE.Group();
      const clubSkin =
        MINIGOLF_CLUB_SKINS.find(
          (c) => c.id === playersRef.current.find((p) => p.id === activePlayerIdRef.current)?.cosmetics.clubSkinId
        ) || MINIGOLF_CLUB_SKINS[0];
      const shaftGeo = new THREE.CylinderGeometry(0.02, 0.024, 1.3, 10);
      const shaftMat = new THREE.MeshStandardMaterial({
        color: clubSkin.shaftColor,
        metalness: 0.8,
        roughness: 0.2,
      });
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(0.14, 0.65, 0);
      shaft.rotation.z = 0.14;
      const headGeo = new THREE.BoxGeometry(0.32, 0.11, 0.09);
      const headMat = new THREE.MeshStandardMaterial({
        color: clubSkin.headColor,
        metalness: 0.85,
        roughness: 0.18,
      });
      const clubHead = new THREE.Mesh(headGeo, headMat);
      clubHead.position.set(0, 0.06, 0);
      clubHead.castShadow = quality !== 'low';
      putterGroup.add(shaft, clubHead);
      scene.add(putterGroup);
      disposables.push(shaftGeo, shaftMat, headGeo, headMat);

      // 8. Aim Guide Trajectory Line
      const aimLineGeo = new THREE.BufferGeometry();
      const aimLineMat = new THREE.LineBasicMaterial({
        color: '#ffe14d',
        transparent: true,
        opacity: 0.92,
      });
      const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
      scene.add(aimLine);
      disposables.push(aimLineGeo, aimLineMat);

      // 9. Particle Burst System (wall sparks, splashes, cup confetti!)
      interface Particle {
        mesh: THREE.Mesh;
        vx: number;
        vy: number;
        vz: number;
        life: number;
      }
      const particles: Particle[] = [];
      const pGeo = new THREE.SphereGeometry(0.045, 6, 6);
      disposables.push(pGeo);

      const spawnParticles = (x: number, y: number, z: number, color: string, count: number) => {
        const pMat = new THREE.MeshBasicMaterial({ color });
        disposables.push(pMat);
        for (let i = 0; i < count; i++) {
          const m = new THREE.Mesh(pGeo, pMat);
          m.position.set(x, y, z);
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.2 + Math.random() * 2.8;
          scene.add(m);
          particles.push({
            mesh: m,
            vx: Math.cos(ang) * spd,
            vy: 1.8 + Math.random() * 2.8,
            vz: Math.sin(ang) * spd,
            life: 0.55 + Math.random() * 0.45,
          });
        }
      };
      spawnParticlesFnRef.current = spawnParticles;

      // 10. Mobile & Desktop Pointer Controls (Drag-back-to-putt + Orbit + Pinch Zoom)
      let dragMode: 'none' | 'putt' | 'orbit' | 'pinch' = 'none';
      const pointers = new Map<number, { x: number; y: number }>();
      let startX = 0;
      let startY = 0;
      let startAngle = 0;
      let lastX = 0;
      let lastY = 0;
      let pinchStartDist = 0;
      let pinchStartRadius = 4.6;

      const onPointerDown = (e: PointerEvent) => {
        renderer.domElement.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchStartRadius = camRef.current.radius;
          dragMode = 'pinch';
          return;
        }

        // Right-click or when cannot shoot -> orbit camera smoothly!
        if (e.button === 2 || !canShootRef.current || activeShotRef.current) {
          dragMode = 'orbit';
          camRef.current.userOrbited = true;
          lastX = e.clientX;
          lastY = e.clientY;
          return;
        }

        // Left-click / single touch when it's your turn:
        // Touching near the ball pulls back to putt; dragging anywhere else freely orbits the camera
        // so players can inspect the hole & cup BEFORE their very first shot!
        const rect = renderer.domElement.getBoundingClientRect();
        const activePlNow = playersRef.current.find((p) => p.id === activePlayerIdRef.current);
        let nearBall = false;
        if (activePlNow) {
          const proj = new THREE.Vector3(activePlNow.ball.x, activePlNow.ball.y, activePlNow.ball.z).project(camera);
          const bx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
          const by = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
          nearBall = Math.hypot(e.clientX - bx, e.clientY - by) <= 84;
        }
        if (nearBall) {
          dragMode = 'putt';
          camRef.current.userOrbited = false;
          startX = e.clientX;
          startY = e.clientY;
          startAngle = aimAngleRef.current;
        } else {
          dragMode = 'orbit';
          camRef.current.userOrbited = true;
          lastX = e.clientX;
          lastY = e.clientY;
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (pointers.has(e.pointerId)) {
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (dragMode === 'pinch' && pointers.size === 2) {
          const pts = Array.from(pointers.values());
          const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (pinchStartDist > 10) {
            camRef.current.radius = Math.max(2.6, Math.min(18, pinchStartRadius * (pinchStartDist / d)));
          }
          return;
        }
        if (dragMode === 'orbit') {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          lastX = e.clientX;
          lastY = e.clientY;
          camRef.current.azimuth -= dx * 0.0068;
          camRef.current.polar = Math.max(0.22, Math.min(1.36, camRef.current.polar - dy * 0.0055));
          return;
        }
        if (dragMode === 'putt' && canShootRef.current && !activeShotRef.current) {
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          const nextAngle = startAngle - dx * 0.0065;
          const pullPower = Math.max(0.05, Math.min(1.0, dy / 170));
          aimAngleRef.current = nextAngle;
          aimPowerRef.current = pullPower;
          onAimChangeRef.current({ angle: nextAngle, power: pullPower });
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        pointers.delete(e.pointerId);
        if (dragMode === 'putt' && canShootRef.current && !activeShotRef.current) {
          const dy = e.clientY - startY;
          if (dy > 22) {
            onLocalShotRef.current(aimAngleRef.current, aimPowerRef.current, clockSecRef.current);
          }
        }
        if (pointers.size < 2) dragMode = 'none';
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camRef.current.radius = Math.max(2.6, Math.min(18, camRef.current.radius + e.deltaY * 0.005));
      };
      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerUp);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
      renderer.domElement.addEventListener('contextmenu', onContextMenu);

      const onResize = () => {
        if (!mountRef.current) return;
        const w = mountRef.current.clientWidth || window.innerWidth;
        const h = mountRef.current.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      // Start theme ambient soundscape
      minigolfSound.startAmbient(hole.theme);

      // Reset camera cleanly behind tee facing directly toward the cup so the hole is immediately visible
      const initAzimuth = Math.atan2(hole.tee[0] - hole.cup[0], hole.tee[2] - hole.cup[2]);
      camRef.current.mode = 'follow';
      camRef.current.azimuth = initAzimuth;
      camRef.current.curAzimuth = initAzimuth;
      camRef.current.polar = 0.86;
      camRef.current.curPolar = 0.86;
      camRef.current.radius = 5.4;
      camRef.current.curRadius = 5.4;
      camRef.current.userOrbited = false;
      camRef.current.lastSyncedAimAngle = aimAngleRef.current;
      camRef.current.curTarget.set(hole.tee[0], hole.tee[1], hole.tee[2]);

      let rafId = 0;
      let lastNow = performance.now();

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        clockSecRef.current += dt;
        const t = clockSecRef.current;

        // Animate surfaces (moving bridges & rotating turntables)
        for (const as of animatedSurfaces) {
          if (as.patch.movingBridge) {
            const { cx, cz } = getPatchWorldCenter(as.patch, t);
            as.mesh.position.x = cx;
            as.mesh.position.z = cz;
          }
          if (as.patch.turntableSpeed) {
            as.mesh.rotation.y = -t * as.patch.turntableSpeed;
          }
        }

        // Animate obstacles (windmills, gates, hammers, portals)
        for (const ao of animatedObstacles) {
          const pose = getObstacleDynamicPose(ao.ob, t);
          if (ao.ob.kind === 'windmill') {
            ao.pivot.rotation.z = pose.angle || 0;
          } else if (ao.ob.kind === 'gate') {
            ao.pivot.position.x = ao.ob.x + (pose.slide || 0);
          } else if (ao.ob.kind === 'hammer') {
            ao.pivot.rotation.z = pose.swingAngle || 0;
          } else if (ao.ob.kind === 'portal') {
            ao.pivot.rotation.z = t * 2.4;
          }
        }

        // Gentle cup flag wave
        flag.rotation.y = Math.sin(t * 3.5) * 0.22;

        // Step active shot physics
        const shot = activeShotRef.current;
        if (shot) {
          shot.elapsed += dt;
          shot.swingAnim = Math.max(0, shot.swingAnim - dt * 5);
          const pl = playersRef.current.find((p) => p.id === shot.playerId);
          if (pl) {
            const prevX = pl.ball.x;
            const prevZ = pl.ball.z;
            const res = stepMinigolfBall(pl.ball, holeRef.current, dt, t);
            const spd = Math.hypot(pl.ball.vx, pl.ball.vz);
            minigolfSound.updateRollLoop(spd);

            // Roll ball visually around velocity perpendicular axis
            const bm = ballMeshMap.get(pl.id);
            if (bm) {
              const dx = pl.ball.x - prevX;
              const dz = pl.ball.z - prevZ;
              bm.ball.rotation.x += dz / BALL_RADIUS;
              bm.ball.rotation.z -= dx / BALL_RADIUS;
            }

            // Trigger sounds & particle bursts for every physics event!
            for (const ev of res.events) {
              if (ev.kind === 'wall_wood') {
                minigolfSound.playWallHit('wood', ev.intensity);
                spawnParticles(ev.x, ev.y, ev.z, '#eab308', 6);
              } else if (ev.kind === 'wall_stone') {
                minigolfSound.playWallHit('stone', ev.intensity);
                spawnParticles(ev.x, ev.y, ev.z, '#cbd5e1', 7);
              } else if (ev.kind === 'wall_metal' || ev.kind === 'wall_neon') {
                minigolfSound.playWallHit(ev.kind === 'wall_neon' ? 'neon' : 'metal', ev.intensity);
                spawnParticles(ev.x, ev.y, ev.z, '#22d3ee', 8);
              } else if (ev.kind === 'wall_candy') {
                minigolfSound.playWallHit('candy', ev.intensity);
                spawnParticles(ev.x, ev.y, ev.z, '#f472b6', 8);
              } else if (ev.kind === 'bumper') {
                minigolfSound.playBumperBoing();
                spawnParticles(ev.x, ev.y, ev.z, '#facc15', 14);
              } else if (ev.kind === 'portal') {
                minigolfSound.playPortalWarp();
                spawnParticles(ev.x, ev.y, ev.z, '#c084fc', 18);
              } else if (ev.kind === 'boost') {
                minigolfSound.playBoostWhoosh();
                spawnParticles(ev.x, ev.y, ev.z, '#22d3ee', 6);
              } else if (ev.kind === 'water' || ev.kind === 'oob') {
                minigolfSound.playWaterSplash();
                spawnParticles(ev.x, ev.y, ev.z, '#38bdf8', 22);
                shot.penalized = true;
              } else if (ev.kind === 'cup_in') {
                minigolfSound.playCupDrop(pl.ball.strokesThisHole === 1);
                spawnParticles(ev.x, ev.y + 0.15, ev.z, '#facc15', 28);
                spawnParticles(ev.x, ev.y + 0.15, ev.z, '#38bdf8', 20);
              }
            }

            if (!res.isMoving || shot.elapsed > 11.5) {
              if (shot.elapsed > 11.5) {
                pl.ball.vx = 0;
                pl.ball.vz = 0;
                pl.ball.vy = 0;
              }
              minigolfSound.stopRollLoop();
              const finished = shot;
              activeShotRef.current = null;
              onShotFinishedRef.current({
                playerId: pl.id,
                angle: finished.angle,
                power: finished.power,
                clockSec: finished.startClockSec,
                endPos: [pl.ball.x, pl.ball.y, pl.ball.z],
                sunk: pl.ball.sunk,
                penalized: finished.penalized,
                strokesThisHole: pl.ball.strokesThisHole,
              });
            }
          }
        }

        // Sync all players' balls + contact shadows
        for (const pl of playersRef.current) {
          const pair = ballMeshMap.get(pl.id);
          if (!pair) continue;
          pair.ball.visible = !pl.ball.sunk;
          pair.shadow.visible = !pl.ball.sunk;
          pair.ball.position.set(pl.ball.x, pl.ball.y, pl.ball.z);
          pair.shadow.position.set(pl.ball.x, pl.ball.y - BALL_RADIUS + 0.012, pl.ball.z);
        }

        // Position 3D Putter & Aim Guide for active player
        const activePl = playersRef.current.find((p) => p.id === activePlayerIdRef.current);
        if (activePl && !activePl.ball.sunk && canShootRef.current && !activeShotRef.current) {
          putterGroup.visible = true;
          const ang = aimAngleRef.current;
          const backPull = 0.22 + aimPowerRef.current * 0.52;
          putterGroup.position.set(
            activePl.ball.x - Math.sin(ang) * backPull,
            activePl.ball.y - BALL_RADIUS,
            activePl.ball.z + Math.cos(ang) * backPull
          );
          putterGroup.rotation.y = -ang;

          if (showAimLineRef.current) {
            const pts = predictAimGuide(holeRef.current, activePl.ball, ang, aimPowerRef.current, t);
            const flat = new Float32Array(pts.length * 3);
            for (let i = 0; i < pts.length; i++) {
              flat[i * 3] = pts[i][0];
              flat[i * 3 + 1] = pts[i][1];
              flat[i * 3 + 2] = pts[i][2];
            }
            aimLineGeo.setAttribute('position', new THREE.BufferAttribute(flat, 3));
            aimLine.visible = true;
          } else {
            aimLine.visible = false;
          }
        } else {
          putterGroup.visible = false;
          aimLine.visible = false;
        }

        // Update particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life -= dt;
          if (p.life <= 0) {
            scene.remove(p.mesh);
            particles.splice(i, 1);
          } else {
            p.vy -= 9.5 * dt;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            p.mesh.scale.setScalar(Math.max(0.1, p.life * 1.4));
          }
        }

        // Smooth camera tracking (never snaps back when the user freely orbits before/after shots!)
        const cs = camRef.current;
        const damp = 1 - Math.exp(-dt * 7.5);
        if (cs.mode === 'overview') {
          const midX = (hole.tee[0] + hole.cup[0]) * 0.5;
          const midZ = (hole.tee[2] + hole.cup[2]) * 0.5;
          cs.curTarget.lerp(new THREE.Vector3(midX, 0.35, midZ), damp);
        } else if (activePl) {
          cs.curTarget.lerp(
            new THREE.Vector3(activePl.ball.x, activePl.ball.y + 0.15, activePl.ball.z),
            damp
          );
          if (Math.abs(aimAngleRef.current - cs.lastSyncedAimAngle) > 0.001) {
            cs.lastSyncedAimAngle = aimAngleRef.current;
            if (dragMode === 'putt' || !cs.userOrbited) {
              cs.azimuth = -aimAngleRef.current;
            }
          }
        }
        cs.curAzimuth += (cs.azimuth - cs.curAzimuth) * damp;
        cs.curPolar += (cs.polar - cs.curPolar) * damp;
        cs.curRadius += (cs.radius - cs.curRadius) * damp;

        const sinP = Math.sin(cs.curPolar);
        camera.position.set(
          cs.curTarget.x + cs.curRadius * sinP * Math.sin(cs.curAzimuth),
          cs.curTarget.y + cs.curRadius * Math.cos(cs.curPolar),
          cs.curTarget.z + cs.curRadius * sinP * Math.cos(cs.curAzimuth)
        );
        camera.lookAt(cs.curTarget);

        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('wheel', onWheel);
        renderer.domElement.removeEventListener('contextmenu', onContextMenu);
        minigolfSound.stopRollLoop();
        minigolfSound.stopAmbient();
        disposables.forEach((d) => d.dispose());
        envMap.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, [hole, quality]);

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
  }
);
