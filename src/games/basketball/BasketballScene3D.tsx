import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import {
  buildBasketballCharacterRig,
  updateBasketballCharacterRig,
  type BasketballCharacterRig,
} from './BasketballCharacterMesh';
import {
  BACKBOARD_CENTER_Y,
  BACKBOARD_H,
  BACKBOARD_W,
  BACKBOARD_Z,
  BALL_RADIUS,
  HOOP_X,
  HOOP_Y,
  HOOP_Z,
  RIM_RADIUS,
  getBasketballCourtSpec,
} from './basketballCourts';
import {
  computeBasketballBotInput,
  stepBasketballPhysics,
  stepBasketballPlayer,
  type BasketballInputState,
  type BasketballPhysicsEvent,
} from './basketballPhysics';
import { basketballSound } from './basketballSoundEngine';
import {
  buildBasketballEnvMap,
  createBasketballMaterial,
  createBasketballSkyDome,
  createCourtFloorMaterial,
} from './BasketballTextures';
import type {
  BasketballBallRuntime,
  BasketballCourtId,
  BasketballGraphicsQuality,
  BasketballMode,
  BasketballPlayerRuntime,
  BasketballRemotePacket,
  BasketballSpecialMove,
} from './types';

export interface BasketballScene3DHandle {
  setMobileJoystick: (x: number, y: number) => void;
  setMobileSprint: (held: boolean) => void;
  setMobileDefend: (held: boolean) => void;
  setMobileShootHeld: (held: boolean) => void;
  triggerPass: (alleyOop?: boolean) => void;
  triggerDunk: () => void;
  triggerSpecialMove: (move: BasketballSpecialMove) => void;
  triggerBlock: () => void;
  triggerSteal: () => void;
  triggerSkill: () => void;
  applyRemotePacket: (pkt: BasketballRemotePacket) => void;
}

interface BasketballScene3DProps {
  courtId: BasketballCourtId;
  mode: BasketballMode;
  quality: BasketballGraphicsQuality;
  players: BasketballPlayerRuntime[];
  ball: BasketballBallRuntime;
  myUserId: string;
  active: boolean;
  isOnline: boolean;
  isHost: boolean;
  onEvent: (ev: BasketballPhysicsEvent) => void;
  onHudTick: (snap: {
    myStamina: number;
    mySkillCd: number;
    myHasBall: boolean;
    myCanDunk: boolean;
    shotMeterActive: boolean;
    shotMeterValue: number;
    myFouls: number;
    bluePossession: boolean;
  }) => void;
  onBroadcastPacket?: (pkt: BasketballRemotePacket) => void;
}

export const BasketballScene3D = forwardRef<BasketballScene3DHandle, BasketballScene3DProps>(
  function BasketballScene3D(
    {
      courtId,
      mode,
      quality,
      players,
      ball,
      myUserId,
      active,
      isOnline,
      isHost,
      onEvent,
      onHudTick,
      onBroadcastPacket,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    const playersRef = useRef(players);
    const ballRef = useRef(ball);
    const myIdRef = useRef(myUserId);
    const activeRef = useRef(active);
    const modeRef = useRef(mode);
    const isOnlineRef = useRef(isOnline);
    const isHostRef = useRef(isHost);
    const onEventRef = useRef(onEvent);
    const onHudRef = useRef(onHudTick);
    const onBroadcastRef = useRef(onBroadcastPacket);

    playersRef.current = players;
    ballRef.current = ball;
    myIdRef.current = myUserId;
    activeRef.current = active;
    modeRef.current = mode;
    isOnlineRef.current = isOnline;
    isHostRef.current = isHost;
    onEventRef.current = onEvent;
    onHudRef.current = onHudTick;
    onBroadcastRef.current = onBroadcastPacket;

    const remotePlayerMapRef = useRef<
      Map<string, { x: number; y: number; z: number; yaw: number; anim: BasketballPlayerRuntime['anim'] }>
    >(new Map());

    const mobileRef = useRef({
      joyX: 0,
      joyY: 0,
      sprint: false,
      defend: false,
      shootHeld: false,
      prevShootHeld: false,
      passQueued: false,
      alleyOopQueued: false,
      dunkQueued: false,
      specialMoveQueued: null as BasketballSpecialMove | null,
      blockQueued: false,
      stealQueued: false,
      skillQueued: false,
    });

    useImperativeHandle(ref, () => ({
      setMobileJoystick: (x, y) => {
        mobileRef.current.joyX = x;
        mobileRef.current.joyY = y;
      },
      setMobileSprint: (held) => {
        mobileRef.current.sprint = held;
      },
      setMobileDefend: (held) => {
        mobileRef.current.defend = held;
      },
      setMobileShootHeld: (held) => {
        mobileRef.current.shootHeld = held;
      },
      triggerPass: (alleyOop = false) => {
        if (alleyOop) mobileRef.current.alleyOopQueued = true;
        else mobileRef.current.passQueued = true;
      },
      triggerDunk: () => {
        mobileRef.current.dunkQueued = true;
      },
      triggerSpecialMove: (move) => {
        mobileRef.current.specialMoveQueued = move;
      },
      triggerBlock: () => {
        mobileRef.current.blockQueued = true;
      },
      triggerSteal: () => {
        mobileRef.current.stealQueued = true;
      },
      triggerSkill: () => {
        mobileRef.current.skillQueued = true;
      },
      applyRemotePacket: (pkt) => {
        if (pkt.kind === 'player_pose') {
          const d = pkt.payload as {
            x: number;
            y: number;
            z: number;
            yaw: number;
            anim: BasketballPlayerRuntime['anim'];
          };
          remotePlayerMapRef.current.set(pkt.senderId, d);
        } else if (pkt.kind === 'ball_sync' && !isHostRef.current) {
          const b = pkt.payload as Partial<BasketballBallRuntime>;
          Object.assign(ballRef.current, b);
        }
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const court = getBasketballCourtSpec(courtId);

      // Mobile-optimized high-craft renderer
      const maxDpr =
        quality === 'ultra' ? 1.5 : quality === 'high' ? 1.25 : quality === 'medium' ? 1.05 : 0.85;
      const renderer = new THREE.WebGLRenderer({
        antialias: quality === 'ultra' || quality === 'high',
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = quality !== 'low';
      renderer.shadowMap.type = THREE.PCFShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(court.fogColor, court.fogDensity);
      const envMap = buildBasketballEnvMap(renderer, court.skyMid, court.floorColorA);
      scene.environment = envMap;

      const disposables: Array<{ dispose: () => void }> = [];
      const addD = <T extends { dispose: () => void }>(d: T) => {
        disposables.push(d);
        return d;
      };

      // Sky dome
      const sky = createBasketballSkyDome(court.skyTop, court.skyMid, court.skyBottom);
      scene.add(sky.mesh);
      disposables.push({ dispose: sky.dispose });

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 130);
      camera.position.set(0, 6.2, 7.6);
      camera.lookAt(0, 1.8, -3.5);

      // Lighting (Crisp arena / sunlight + ambient fill + court accent rim light)
      const hemi = new THREE.HemisphereLight(court.sunColor, court.ambientColor, 0.92);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(court.sunColor, 1.85);
      sun.position.set(7.5, 16, 8.5);
      sun.castShadow = quality !== 'low';
      const smSize = quality === 'ultra' ? 1024 : quality === 'high' ? 1024 : 512;
      sun.shadow.mapSize.set(smSize, smSize);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 38;
      sun.shadow.camera.left = -11;
      sun.shadow.camera.right = 11;
      sun.shadow.camera.top = 11;
      sun.shadow.camera.bottom = -11;
      sun.shadow.bias = -0.0007;
      scene.add(sun);

      const hoopLight = new THREE.PointLight(court.accentLight, 2.2, 22);
      hoopLight.position.set(0, 7.2, -5.0);
      scene.add(hoopLight);

      // 1. Procedural Painted Basketball Half-Court Floor
      const floorData = createCourtFloorMaterial(court);
      disposables.push({ dispose: floorData.dispose });
      const floorGeo = addD(new THREE.PlaneGeometry(15.6, 14.4));
      const floorMesh = new THREE.Mesh(floorGeo, floorData.material);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, 0, -0.4);
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);

      // Outer apron base deck
      const apronGeo = addD(new THREE.BoxGeometry(26, 0.4, 24));
      const apronMat = addD(
        new THREE.MeshStandardMaterial({ color: court.borderColor, roughness: 0.78 })
      );
      const apron = new THREE.Mesh(apronGeo, apronMat);
      apron.position.set(0, -0.22, -0.4);
      apron.receiveShadow = true;
      scene.add(apron);

      // 2. Detailed 3D Hoop Assembly (Stanchion, Padded Base, Tempered Glass Backboard, Breakaway Rim, 3D Flexing Net!)
      const poleMat = addD(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.28 }));
      const padMat = addD(new THREE.MeshStandardMaterial({ color: court.paintColor, roughness: 0.52 }));

      // Main upright stanchion behind baseline
      const stanchion = new THREE.Mesh(addD(new THREE.BoxGeometry(0.36, 3.6, 0.36)), poleMat);
      stanchion.position.set(0, 1.8, -7.65);
      stanchion.castShadow = quality !== 'low';
      scene.add(stanchion);

      // Protective lower padding
      const pad = new THREE.Mesh(addD(new THREE.BoxGeometry(0.56, 2.1, 0.62)), padMat);
      pad.position.set(0, 1.05, -7.52);
      scene.add(pad);

      // Horizontal extension arm
      const arm = new THREE.Mesh(addD(new THREE.BoxGeometry(0.28, 0.26, 1.25)), poleMat);
      arm.position.set(0, 3.38, -7.12);
      scene.add(arm);

      // Glass backboard
      const bbGeo = addD(new THREE.BoxGeometry(BACKBOARD_W, BACKBOARD_H, 0.055));
      const bbMat = addD(
        new THREE.MeshPhysicalMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.44,
          roughness: 0.08,
          metalness: 0.1,
          transmission: 0.2,
        })
      );
      const backboard = new THREE.Mesh(bbGeo, bbMat);
      backboard.position.set(HOOP_X, BACKBOARD_CENTER_Y, BACKBOARD_Z);
      scene.add(backboard);

      // Backboard outer frame + shooter's inner square
      const frameMat = addD(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: court.id === 'neon_court' ? '#22d3ee' : '#111827',
          emissiveIntensity: court.id === 'neon_court' ? 0.9 : 0.05,
        })
      );
      const topBar = new THREE.Mesh(addD(new THREE.BoxGeometry(BACKBOARD_W + 0.06, 0.06, 0.08)), frameMat);
      topBar.position.set(0, BACKBOARD_CENTER_Y + BACKBOARD_H / 2, BACKBOARD_Z);
      const botBar = new THREE.Mesh(addD(new THREE.BoxGeometry(BACKBOARD_W + 0.06, 0.06, 0.08)), frameMat);
      botBar.position.set(0, BACKBOARD_CENTER_Y - BACKBOARD_H / 2, BACKBOARD_Z);
      const lBar = new THREE.Mesh(addD(new THREE.BoxGeometry(0.06, BACKBOARD_H, 0.08)), frameMat);
      lBar.position.set(-BACKBOARD_W / 2, BACKBOARD_CENTER_Y, BACKBOARD_Z);
      const rBar = new THREE.Mesh(addD(new THREE.BoxGeometry(0.06, BACKBOARD_H, 0.08)), frameMat);
      rBar.position.set(BACKBOARD_W / 2, BACKBOARD_CENTER_Y, BACKBOARD_Z);
      scene.add(topBar, botBar, lBar, rBar);

      // Inner shooter square on glass
      const sqMat = addD(new THREE.MeshBasicMaterial({ color: court.rimColor }));
      const sqW = 0.62;
      const sqH = 0.46;
      const sqY = HOOP_Y + 0.25;
      const sqTop = new THREE.Mesh(addD(new THREE.BoxGeometry(sqW, 0.035, 0.065)), sqMat);
      sqTop.position.set(0, sqY + sqH / 2, BACKBOARD_Z + 0.01);
      const sqBot = new THREE.Mesh(addD(new THREE.BoxGeometry(sqW, 0.035, 0.065)), sqMat);
      sqBot.position.set(0, sqY - sqH / 2, BACKBOARD_Z + 0.01);
      const sqL = new THREE.Mesh(addD(new THREE.BoxGeometry(0.035, sqH, 0.065)), sqMat);
      sqL.position.set(-sqW / 2, sqY, BACKBOARD_Z + 0.01);
      const sqR = new THREE.Mesh(addD(new THREE.BoxGeometry(0.035, sqH, 0.065)), sqMat);
      sqR.position.set(sqW / 2, sqY, BACKBOARD_Z + 0.01);
      scene.add(sqTop, sqBot, sqL, sqR);

      // Metallic orange breakaway rim + bracket
      const rimMat = addD(
        new THREE.MeshStandardMaterial({
          color: court.rimColor,
          metalness: 0.72,
          roughness: 0.22,
          emissive: court.rimColor,
          emissiveIntensity: court.id === 'neon_court' ? 0.45 : 0.08,
        })
      );
      const rimMesh = new THREE.Mesh(addD(new THREE.TorusGeometry(RIM_RADIUS, 0.018, 12, 32)), rimMat);
      rimMesh.rotation.x = Math.PI / 2;
      rimMesh.position.set(HOOP_X, HOOP_Y, HOOP_Z);
      scene.add(rimMesh);

      const bracket = new THREE.Mesh(addD(new THREE.BoxGeometry(0.16, 0.1, 0.22)), rimMat);
      bracket.position.set(HOOP_X, HOOP_Y - 0.02, BACKBOARD_Z + 0.12);
      scene.add(bracket);

      // Real 3D Flexing Basketball Net (woven mesh that sways & flares on swish/dunk!)
      const netGroup = new THREE.Group();
      netGroup.position.set(HOOP_X, HOOP_Y - 0.02, HOOP_Z);
      const netMat = addD(
        new THREE.MeshStandardMaterial({
          color: '#f8fafc',
          roughness: 0.7,
          wireframe: true,
        })
      );
      const netCyl = new THREE.Mesh(
        addD(new THREE.CylinderGeometry(RIM_RADIUS * 0.96, RIM_RADIUS * 0.56, 0.46, 14, 5, true)),
        netMat
      );
      netCyl.position.y = -0.23;
      netGroup.add(netCyl);
      scene.add(netGroup);

      // 3. Unique World Architecture per Court (All 5 courts have totally different 3D environments!)
      const buildCourtEnvironment = () => {
        if (court.id === 'modern_arena') {
          const standMat = addD(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }));
          const seatMat = addD(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.65 }));
          for (const side of [-1, 1]) {
            for (let tier = 0; tier < 4; tier++) {
              const step = new THREE.Mesh(addD(new THREE.BoxGeometry(1.4, 0.7, 18)), standMat);
              step.position.set(side * (9.4 + tier * 1.35), 0.35 + tier * 0.72, -0.5);
              scene.add(step);
              const seats = new THREE.Mesh(addD(new THREE.BoxGeometry(0.9, 0.22, 17.5)), seatMat);
              seats.position.set(side * (9.2 + tier * 1.35), 0.75 + tier * 0.72, -0.5);
              scene.add(seats);
            }
          }
          const jumbo = new THREE.Mesh(
            addD(new THREE.BoxGeometry(4.4, 1.5, 1.8)),
            addD(new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#1d4ed8', emissiveIntensity: 0.5 }))
          );
          jumbo.position.set(0, 9.2, -3.5);
          scene.add(jumbo);
          const adMat = addD(
            new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.45 })
          );
          for (const sx of [-8.3, 8.3]) {
            const ad = new THREE.Mesh(addD(new THREE.BoxGeometry(0.25, 0.85, 14)), adMat);
            ad.position.set(sx, 0.42, -0.5);
            scene.add(ad);
          }
        } else if (court.id === 'street_court') {
          const brickMat = addD(new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.88 }));
          const backWall = new THREE.Mesh(addD(new THREE.BoxGeometry(20, 4.6, 0.6)), brickMat);
          backWall.position.set(0, 2.3, -9.2);
          scene.add(backWall);

          for (const [gx, col] of [
            [-5.2, '#facc15'],
            [0, '#38bdf8'],
            [5.2, '#f43f5e'],
          ] as Array<[number, string]>) {
            const tag = new THREE.Mesh(
              addD(new THREE.BoxGeometry(3.4, 1.8, 0.1)),
              addD(new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }))
            );
            tag.position.set(gx, 2.1, -8.86);
            scene.add(tag);
          }

          const fenceMat = addD(
            new THREE.MeshStandardMaterial({ color: '#94a3b8', wireframe: true, metalness: 0.6 })
          );
          for (const side of [-1, 1]) {
            const fence = new THREE.Mesh(addD(new THREE.PlaneGeometry(16, 3.6, 12, 4)), fenceMat);
            fence.position.set(side * 8.6, 1.8, -0.8);
            fence.rotation.y = side * (Math.PI / 2);
            scene.add(fence);

            const lampPole = new THREE.Mesh(addD(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8)), poleMat);
            lampPole.position.set(side * 8.8, 3.1, -4.5);
            scene.add(lampPole);
            const bulb = new THREE.Mesh(
              addD(new THREE.SphereGeometry(0.24, 10, 8)),
              addD(new THREE.MeshBasicMaterial({ color: '#fde68a' }))
            );
            bulb.position.set(side * 8.4, 6.1, -4.5);
            scene.add(bulb);
          }
        } else if (court.id === 'neon_court') {
          const neonCyan = addD(
            new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 1.2 })
          );
          const neonPink = addD(
            new THREE.MeshStandardMaterial({ color: '#e879f9', emissive: '#e879f9', emissiveIntensity: 1.1 })
          );
          for (let z = -7; z <= 5; z += 4) {
            const arch = new THREE.Mesh(
              addD(new THREE.TorusGeometry(9.2, 0.12, 8, 28, Math.PI)),
              z % 8 === 0 ? neonCyan : neonPink
            );
            arch.position.set(0, 0, z);
            scene.add(arch);
          }
        } else if (court.id === 'sunset_court') {
          const sunDisc = new THREE.Mesh(
            addD(new THREE.CircleGeometry(7.2, 28)),
            addD(new THREE.MeshBasicMaterial({ color: '#fde047', fog: false }))
          );
          sunDisc.position.set(0, 9.5, -36);
          scene.add(sunDisc);

          const trunkMat = addD(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 }));
          const leafMat = addD(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 }));
          for (const [px, pz] of [
            [-9.5, -6.5],
            [9.5, -6.5],
            [-9.8, 2.5],
            [9.8, 2.5],
          ]) {
            const trunk = new THREE.Mesh(addD(new THREE.CylinderGeometry(0.18, 0.28, 6.8, 8)), trunkMat);
            trunk.position.set(px, 3.4, pz);
            scene.add(trunk);
            const crown = new THREE.Mesh(addD(new THREE.ConeGeometry(2.2, 1.4, 7)), leafMat);
            crown.position.set(px, 7.0, pz);
            scene.add(crown);
          }
        } else {
          const glassMat = addD(
            new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.28, roughness: 0.1 })
          );
          const parapet = new THREE.Mesh(addD(new THREE.BoxGeometry(20, 1.2, 0.12)), glassMat);
          parapet.position.set(0, 0.6, -8.8);
          scene.add(parapet);

          const bldgMat = addD(
            new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#1e3a8a', emissiveIntensity: 0.35 })
          );
          for (let i = -5; i <= 5; i++) {
            const h = 10 + ((Math.abs(i) * 7 + 5) % 14);
            const bldg = new THREE.Mesh(addD(new THREE.BoxGeometry(3.2, h, 3.2)), bldgMat);
            bldg.position.set(i * 4.5, h / 2 - 8, -22 - (Math.abs(i) % 3) * 4);
            scene.add(bldg);
          }
        }
      };
      buildCourtEnvironment();

      // 4. Pebbled 3D Basketball Mesh + Ground Contact Shadow
      const ballMatData = createBasketballMaterial();
      disposables.push({ dispose: ballMatData.dispose });
      const ballMesh = new THREE.Mesh(
        addD(new THREE.SphereGeometry(BALL_RADIUS, 20, 16)),
        ballMatData.material
      );
      ballMesh.castShadow = quality !== 'low';
      scene.add(ballMesh);

      const ballShadow = new THREE.Mesh(
        addD(new THREE.CircleGeometry(BALL_RADIUS * 1.45, 16)),
        addD(new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.32, depthWrite: false }))
      );
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.y = 0.015;
      scene.add(ballShadow);

      // 5. Build 3D Athletic Player Rigs
      const rigMap = new Map<string, BasketballCharacterRig>();
      const syncRigs = () => {
        const currentIds = new Set(playersRef.current.map((p) => p.id));
        for (const [id, rig] of rigMap) {
          if (!currentIds.has(id)) {
            scene.remove(rig.root);
            rig.dispose();
            rigMap.delete(id);
          }
        }
        for (const p of playersRef.current) {
          if (!rigMap.has(p.id)) {
            const rig = buildBasketballCharacterRig(p, quality !== 'low');
            scene.add(rig.root);
            rigMap.set(p.id, rig);
          }
        }
      };
      syncRigs();

      // 6. Desktop Keyboard Controls
      const keys = new Set<string>();
      const onKeyDown = (e: KeyboardEvent) => {
        const k = e.code;
        if (k === 'Space' && !keys.has('Space')) {
          mobileRef.current.shootHeld = true;
        }
        if (k === 'KeyE') mobileRef.current.passQueued = true;
        if (k === 'KeyQ') mobileRef.current.alleyOopQueued = true;
        if (k === 'KeyF') mobileRef.current.dunkQueued = true;
        if (k === 'KeyC') mobileRef.current.specialMoveQueued = 'crossover';
        if (k === 'KeyX') mobileRef.current.specialMoveQueued = 'step_back';
        if (k === 'KeyZ') mobileRef.current.specialMoveQueued = 'spin_move';
        if (k === 'KeyR') mobileRef.current.blockQueued = true;
        if (k === 'KeyT') mobileRef.current.stealQueued = true;
        if (k === 'KeyV') mobileRef.current.skillQueued = true;
        keys.add(k);
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          mobileRef.current.shootHeld = false;
        }
        keys.delete(e.code);
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      const onResize = () => {
        if (!mountRef.current) return;
        const w = mountRef.current.clientWidth || window.innerWidth;
        const h = mountRef.current.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      // 7. 60 FPS Simulation & Render Loop
      let rafId = 0;
      let lastNow = performance.now();
      let clockSec = 0;
      let hudAccum = 0;
      let netAccum = 0;
      let dunkCamZoom = 0;
      const camPosCur = new THREE.Vector3(0, 6.2, 7.6);
      const camLookCur = new THREE.Vector3(0, 1.8, -3.5);
      const camPosGoal = new THREE.Vector3();
      const camLookGoal = new THREE.Vector3();

      const handleEvent = (ev: BasketballPhysicsEvent) => {
        if (ev.kind === 'dribble') basketballSound.playDribble();
        else if (ev.kind === 'squeak') basketballSound.playSqueak();
        else if (ev.kind === 'rim_hit') basketballSound.playRimClank();
        else if (ev.kind === 'backboard_hit') basketballSound.playBackboardThud();
        else if (ev.kind === 'swish') {
          basketballSound.playSwish();
          basketballSound.playCrowdCheer();
        } else if (ev.kind === 'score') {
          basketballSound.playSwish();
          basketballSound.playCrowdCheer();
        } else if (ev.kind === 'dunk') {
          basketballSound.playDunkSlam();
          dunkCamZoom = 1.0;
        } else if (ev.kind === 'block') {
          basketballSound.playBlockSwat();
          dunkCamZoom = 0.65;
        } else if (ev.kind === 'foul') {
          basketballSound.playWhistle();
        }
        onEventRef.current(ev);
      };

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        clockSec += dt;
        dunkCamZoom = Math.max(0, dunkCamZoom - dt * 1.4);

        syncRigs();
        const list = playersRef.current;
        const b = ballRef.current;
        const isShootout = modeRef.current === 'shootout';

        if (activeRef.current) {
          const mob = mobileRef.current;
          const shootJustReleased = mob.prevShootHeld && !mob.shootHeld;
          mob.prevShootHeld = mob.shootHeld;

          let kbX = 0;
          let kbZ = 0;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) kbX -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) kbX += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) kbZ -= 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) kbZ += 1;

          const myInput: BasketballInputState = {
            moveX: Math.abs(mob.joyX) > 0.08 ? mob.joyX : kbX,
            moveZ: Math.abs(mob.joyY) > 0.08 ? mob.joyY : kbZ,
            sprintHeld: mob.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight'),
            defendHeld: mob.defend || keys.has('KeyL'),
            shootHeld: mob.shootHeld,
            shootJustReleased,
            passPressed: mob.passQueued,
            alleyOopPressed: mob.alleyOopQueued,
            dunkPressed: mob.dunkQueued,
            specialMovePressed: mob.specialMoveQueued,
            blockPressed: mob.blockQueued,
            stealPressed: mob.stealQueued,
            skillPressed: mob.skillQueued,
          };

          mob.passQueued = false;
          mob.alleyOopQueued = false;
          mob.dunkQueued = false;
          mob.specialMoveQueued = null;
          mob.blockQueued = false;
          mob.stealQueued = false;
          mob.skillQueued = false;

          for (const pl of list) {
            if (pl.id === myIdRef.current) {
              stepBasketballPlayer(pl, myInput, list, b, dt, isShootout, handleEvent);
            } else if (pl.isBot && (!isOnlineRef.current || isHostRef.current)) {
              const botInp = computeBasketballBotInput(pl, list, b, clockSec, isShootout);
              stepBasketballPlayer(pl, botInp, list, b, dt, isShootout, handleEvent);
            } else if (isOnlineRef.current) {
              const rem = remotePlayerMapRef.current.get(pl.id);
              if (rem) {
                const lerpK = 1 - Math.exp(-dt * 12);
                pl.x += (rem.x - pl.x) * lerpK;
                pl.y += (rem.y - pl.y) * lerpK;
                pl.z += (rem.z - pl.z) * lerpK;
                pl.yaw = rem.yaw;
                pl.anim = rem.anim;
              }
            }
          }

          if (!isOnlineRef.current || isHostRef.current) {
            stepBasketballPhysics(b, list, dt, handleEvent);
          }

          // Throttled 14Hz Realtime Sync Broadcast
          netAccum += dt;
          if (isOnlineRef.current && netAccum >= 0.072 && onBroadcastRef.current) {
            netAccum = 0;
            const me = list.find((p) => p.id === myIdRef.current);
            if (me) {
              onBroadcastRef.current({
                kind: 'player_pose',
                senderId: me.id,
                ts: Date.now(),
                payload: { x: me.x, y: me.y, z: me.z, yaw: me.yaw, anim: me.anim },
              });
            }
            if (isHostRef.current) {
              onBroadcastRef.current({
                kind: 'ball_sync',
                senderId: myIdRef.current,
                ts: Date.now(),
                payload: {
                  x: b.x,
                  y: b.y,
                  z: b.z,
                  vx: b.vx,
                  vy: b.vy,
                  vz: b.vz,
                  state: b.state,
                  ownerId: b.ownerId,
                  netRipple: b.netRipple,
                },
              });
            }
          }
        }

        // Update 3D Basketball mesh & shadow
        ballMesh.position.set(b.x, b.y, b.z);
        ballMesh.rotation.set(b.rotX, b.rotY, b.rotZ);
        ballShadow.position.set(b.x, 0.015, b.z);
        const hScale = Math.max(0.35, 1.0 - b.y * 0.14);
        ballShadow.scale.setScalar(hScale);

        // Animate 3D Flexing Hoop Net when ball passes through!
        const ripple = b.netRipple;
        netCyl.scale.set(
          1 + Math.sin(clockSec * 24) * ripple * 0.24,
          1 - ripple * 0.16,
          1 + Math.cos(clockSec * 22) * ripple * 0.24
        );
        netGroup.rotation.z = Math.sin(clockSec * 18) * ripple * 0.18;

        // Update all 3D Player Rigs
        for (const pl of list) {
          const rig = rigMap.get(pl.id);
          if (rig) {
            updateBasketballCharacterRig(rig, pl, b.ownerId === pl.id, clockSec);
          }
        }

        // Smooth Dynamic Sports Camera
        const me = list.find((p) => p.id === myIdRef.current) || list[0];
        if (isShootout && me) {
          const dirX = me.x - HOOP_X;
          const dirZ = me.z - HOOP_Z;
          const d = Math.max(1, Math.hypot(dirX, dirZ));
          camPosGoal.set(
            me.x + (dirX / d) * 3.8,
            2.95,
            me.z + (dirZ / d) * 3.8
          );
          camLookGoal.set(HOOP_X, 2.35, HOOP_Z);
        } else {
          // 2v2 Broadcast-Action Hybrid Camera framing ball, players, and hoop!
          const focusX = b.x * 0.45;
          const focusZ = Math.max(-3.5, Math.min(3.0, b.z * 0.55));
          const zoom = dunkCamZoom * 2.2;
          camPosGoal.set(focusX * 0.85, 5.4 - zoom * 0.7, focusZ + 7.4 - zoom * 1.4);
          camLookGoal.set(focusX * 0.4, 1.85 + dunkCamZoom * 0.75, Math.min(-1.5, focusZ - 3.6));
        }

        const damp = 1 - Math.exp(-dt * 5.8);
        camPosCur.lerp(camPosGoal, damp);
        camLookCur.lerp(camLookGoal, damp);
        camera.position.copy(camPosCur);
        camera.lookAt(camLookCur);

        // Throttled 10Hz HUD Snapshot (keeps React ultra-light!)
        hudAccum += dt;
        if (hudAccum >= 0.095 && me) {
          hudAccum = 0;
          const dHoop = Math.hypot(me.x - HOOP_X, me.z - HOOP_Z);
          const owner = list.find((p) => p.id === b.ownerId);
          onHudRef.current({
            myStamina: Math.round(me.stamina),
            mySkillCd: Math.ceil(me.skillCooldown),
            myHasBall: b.ownerId === me.id,
            myCanDunk: b.ownerId === me.id && dHoop <= 3.7 && me.stamina >= 18,
            shotMeterActive: me.shotMeterActive,
            shotMeterValue: me.shotMeterValue,
            myFouls: me.stats.fouls,
            bluePossession: (owner?.team || b.lastTouchTeam || 'blue') === 'blue',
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
        rigMap.forEach((rig) => rig.dispose());
        disposables.forEach((d) => d.dispose());
        envMap.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, [courtId, quality]);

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
