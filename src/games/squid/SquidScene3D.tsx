import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import {
  buildSquidContestantRig,
  buildSquidGuardRig,
  updateSquidContestantRig,
  type SquidHumanRig,
} from './SquidCharacterMesh';
import {
  createDormBrickTexture,
  createSandArenaTexture,
  createSquidSkyDome,
} from './SquidTextures';
import {
  isInsideSquidCourt,
  isInsideSquidHead,
  type GlassBridgeStep,
} from './squidTournamentEngine';
import type {
  SquidContestant,
  SquidGraphicsQuality,
  SquidRemotePose,
  SquidStageId,
} from './types';

export interface SquidScene3DHandle {
  setMobileJoystick: (x: number, y: number) => void;
  triggerAction: () => void; // Jump / Push / Slap
  triggerDdakjiThrow: (power: number, accuracy: number, flipped: boolean) => void;
  setRopeOffset: (offset: number) => void;
  updateBridgeSteps: (steps: GlassBridgeStep[]) => void;
  applyRemotePose: (pose: SquidRemotePose) => void;
}

interface SquidScene3DProps {
  stage: SquidStageId;
  quality: SquidGraphicsQuality;
  contestants: SquidContestant[];
  myId: string;
  active: boolean;
  isOnline: boolean;
  isHost: boolean;
  bridgeSteps: GlassBridgeStep[];
  ropeOffset: number;
  onRedLightStateChange?: (state: { light: 'green' | 'turning' | 'red'; timeLeft: number }) => void;
  onPlayerQualified?: (contestantId: string) => void;
  onPlayerEliminated?: (contestantId: string, reason: string) => void;
  onSquidFinalWinner?: (winnerId: string, reason: string) => void;
  onBroadcastMyPose?: (pose: SquidRemotePose) => void;
}

export const SquidScene3D = forwardRef<SquidScene3DHandle, SquidScene3DProps>(
  function SquidScene3D(
    {
      stage,
      quality,
      contestants,
      myId,
      active,
      isOnline,
      isHost,
      bridgeSteps,
      ropeOffset,
      onRedLightStateChange,
      onPlayerQualified,
      onPlayerEliminated,
      onSquidFinalWinner,
      onBroadcastMyPose,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    const contestantsRef = useRef(contestants);
    const myIdRef = useRef(myId);
    const activeRef = useRef(active);
    const isOnlineRef = useRef(isOnline);
    const isHostRef = useRef(isHost);
    const bridgeStepsRef = useRef(bridgeSteps);
    const ropeOffsetRef = useRef(ropeOffset);
    const onRlRef = useRef(onRedLightStateChange);
    const onQualRef = useRef(onPlayerQualified);
    const onElimRef = useRef(onPlayerEliminated);
    const onFinalWinRef = useRef(onSquidFinalWinner);
    const onBroadcastRef = useRef(onBroadcastMyPose);

    contestantsRef.current = contestants;
    myIdRef.current = myId;
    activeRef.current = active;
    isOnlineRef.current = isOnline;
    isHostRef.current = isHost;
    bridgeStepsRef.current = bridgeSteps;
    ropeOffsetRef.current = ropeOffset;
    onRlRef.current = onRedLightStateChange;
    onQualRef.current = onPlayerQualified;
    onElimRef.current = onPlayerEliminated;
    onFinalWinRef.current = onSquidFinalWinner;
    onBroadcastRef.current = onBroadcastMyPose;

    const mobileRef = useRef({ joyX: 0, joyY: 0, actionQueued: false });
    const ddakjiAnimRef = useRef<{ active: boolean; t: number; flipped: boolean; power: number }>({
      active: false,
      t: 0,
      flipped: false,
      power: 0.7,
    });
    const remotePosesRef = useRef<Map<string, SquidRemotePose>>(new Map());

    useImperativeHandle(ref, () => ({
      setMobileJoystick: (x, y) => {
        mobileRef.current.joyX = x;
        mobileRef.current.joyY = y;
      },
      triggerAction: () => {
        mobileRef.current.actionQueued = true;
      },
      triggerDdakjiThrow: (power, _acc, flipped) => {
        ddakjiAnimRef.current = { active: true, t: 0, flipped, power };
      },
      setRopeOffset: (off) => {
        ropeOffsetRef.current = off;
      },
      updateBridgeSteps: (steps) => {
        bridgeStepsRef.current = steps;
      },
      applyRemotePose: (pose) => {
        remotePosesRef.current.set(pose.userId, pose);
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      const maxDpr =
        quality === 'ultra' ? 1.45 : quality === 'high' ? 1.2 : quality === 'medium' ? 1.0 : 0.8;
      const renderer = new THREE.WebGLRenderer({
        antialias: quality === 'high' || quality === 'ultra',
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = quality !== 'low';
      renderer.shadowMap.type = THREE.PCFShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const disposables: Array<{ dispose: () => void }> = [];
      const addD = <T extends { dispose: () => void }>(d: T) => {
        disposables.push(d);
        return d;
      };

      const camera = new THREE.PerspectiveCamera(50, width / height, 0.15, 160);
      const castShadow = quality !== 'low';

      // Stage-specific atmosphere & lighting
      const isNight =
        stage === 'tug_of_war' || stage === 'glass_bridge' || stage === 'squid_final' || stage === 'dormitory';
      const skyColors: Record<SquidStageId, [string, string, string]> = {
        dormitory: ['#1e293b', '#263238', '#1c242b'],
        staircase: ['#ec4899', '#f472b6', '#fde047'],
        ddakji: ['#1e293b', '#334155', '#475569'],
        red_light: ['#38bdf8', '#7dd3fc', '#e0f2fe'],
        dalgona: ['#fde68a', '#fbcfe8', '#bfdbfe'],
        tug_of_war: ['#090d16', '#111827', '#1f2937'],
        marbles: ['#3b1d5e', '#c2410c', '#fb923c'],
        glass_bridge: ['#090514', '#1a0c2e', '#2d1236'],
        squid_final: ['#1e293b', '#334155', '#475569'],
        champion: ['#0f172a', '#1e1b4b', '#831843'],
      };
      const [sTop, sMid, sBot] = skyColors[stage];
      const sky = createSquidSkyDome(sTop, sMid, sBot);
      scene.add(sky.mesh);
      disposables.push({ dispose: sky.dispose });
      scene.fog = new THREE.FogExp2(sMid, isNight ? 0.015 : 0.008);

      const hemi = new THREE.HemisphereLight(
        stage === 'marbles' ? '#fdba74' : '#f8fafc',
        isNight ? '#1e293b' : '#b4946c',
        isNight ? 0.72 : 1.05
      );
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(
        stage === 'marbles' ? '#fb923c' : '#fff8e7',
        isNight ? 1.35 : 1.85
      );
      sun.position.set(10, 22, 12);
      sun.castShadow = castShadow;
      const smSize = quality === 'ultra' ? 1024 : 512;
      sun.shadow.mapSize.set(smSize, smSize);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 65;
      sun.shadow.camera.left = -22;
      sun.shadow.camera.right = 22;
      sun.shadow.camera.top = 22;
      sun.shadow.camera.bottom = -22;
      scene.add(sun);

      // Stage dynamic handles
      let dollHead: THREE.Group | null = null;
      let dollEyeGlowMat: THREE.MeshBasicMaterial | null = null;
      let ddakjiRedTile: THREE.Mesh | null = null;
      let ddakjiBlueTile: THREE.Mesh | null = null;
      let tugRopeGroup: THREE.Group | null = null;
      const bridgePaneMeshes: Array<{ left: THREE.Mesh; right: THREE.Mesh }> = [];
      let rainPoints: THREE.Points | null = null;

      // Helper to place Pink Masked Guards
      const addGuard = (rank: 'circle' | 'triangle' | 'square', x: number, y: number, z: number, yaw: number) => {
        const g = buildSquidGuardRig(rank, castShadow);
        g.root.position.set(x, y, z);
        g.root.rotation.y = yaw;
        scene.add(g.root);
        disposables.push({ dispose: g.dispose });
      };

      // =====================================================================
      // BUILD AUTHENTIC 3D ENVIRONMENT FOR CURRENT STAGE
      // =====================================================================
      if (stage === 'dormitory' || stage === 'champion') {
        // Warm polished dormitory floor + tiled white brick walls + towering stacked metal bunk beds!
        const floor = new THREE.Mesh(
          addD(new THREE.PlaneGeometry(34, 34)),
          addD(new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.42 }))
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        scene.add(floor);

        const brick = createDormBrickTexture();
        disposables.push({ dispose: brick.dispose });
        const backWall = new THREE.Mesh(addD(new THREE.PlaneGeometry(34, 16)), brick.material);
        backWall.position.set(0, 8, -16);
        scene.add(backWall);

        // Towering stacked black steel bunk beds framing both sides!
        const frameMat = addD(new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.65, roughness: 0.4 }));
        const mattMat = addD(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.82 }));
        const bunkGeo = addD(new THREE.BoxGeometry(2.2, 0.2, 1.1));
        const postGeo = addD(new THREE.BoxGeometry(0.1, 6.4, 0.1));
        for (const side of [-1, 1]) {
          for (let row = -3; row <= 2; row++) {
            const bx = side * 11.2;
            const bz = row * 3.4;
            const post = new THREE.Mesh(postGeo, frameMat);
            post.position.set(bx, 3.2, bz);
            scene.add(post);
            for (let tier = 0; tier < 4; tier++) {
              const bed = new THREE.Mesh(bunkGeo, mattMat);
              bed.position.set(bx - side * 0.9, 0.8 + tier * 1.55, bz);
              scene.add(bed);
            }
          }
        }

        // Giant glowing translucent overhead golden piggy-bank prize sphere!
        const piggy = new THREE.Mesh(
          addD(new THREE.SphereGeometry(2.2, 20, 16)),
          addD(
            new THREE.MeshPhysicalMaterial({
              color: '#fde047',
              emissive: '#ca8a04',
              emissiveIntensity: 0.45,
              transparent: true,
              opacity: 0.72,
              roughness: 0.12,
            })
          )
        );
        piggy.position.set(0, 10.5, -2);
        scene.add(piggy);

        // Guard squad stationed by the heavy steel entrance doors
        addGuard('square', 0, 0, -13.2, 0);
        addGuard('triangle', -2.2, 0, -13.6, 0.15);
        addGuard('triangle', 2.2, 0, -13.6, -0.15);
        addGuard('circle', -4.5, 0, -13.8, 0.25);
        addGuard('circle', 4.5, 0, -13.8, -0.25);
      } else if (stage === 'staircase') {
        // Iconic Escher Pastel Pink / Mint / Yellow Interlocking Staircases!
        const pinkMat = addD(new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.65 }));
        const mintMat = addD(new THREE.MeshStandardMaterial({ color: '#2dd4bf', roughness: 0.65 }));
        const yelMat = addD(new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.65 }));
        const stepGeo = addD(new THREE.BoxGeometry(3.2, 0.4, 1.0));
        for (let i = 0; i < 18; i++) {
          const st = new THREE.Mesh(stepGeo, i % 3 === 0 ? pinkMat : i % 3 === 1 ? mintMat : yelMat);
          st.position.set(Math.sin(i * 0.45) * 4.2, i * 0.45, -i * 1.15);
          scene.add(st);
        }
        addGuard('circle', -3.2, 2.2, -5.5, 0.8);
        addGuard('triangle', 3.4, 4.5, -11.0, -0.8);
      } else if (stage === 'ddakji') {
        // Subway platform tiles + Red & Blue folded 3D Ddakji paper tiles!
        const floor = new THREE.Mesh(
          addD(new THREE.PlaneGeometry(24, 24)),
          addD(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6 }))
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        scene.add(floor);

        const tileGeo = addD(new THREE.BoxGeometry(0.42, 0.055, 0.42));
        ddakjiBlueTile = new THREE.Mesh(
          tileGeo,
          addD(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.52 }))
        );
        ddakjiBlueTile.position.set(0, 0.03, -0.8);
        ddakjiBlueTile.castShadow = castShadow;
        scene.add(ddakjiBlueTile);

        ddakjiRedTile = new THREE.Mesh(
          tileGeo,
          addD(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.52 }))
        );
        ddakjiRedTile.position.set(0, 1.1, 0.9);
        ddakjiRedTile.castShadow = castShadow;
        scene.add(ddakjiRedTile);

        addGuard('square', 0, 0, -2.8, 0);
      } else if (stage === 'red_light') {
        // Giant Sandy Courtyard + Painted Sky Walls + Giant Animatronic Doll!
        const sand = createSandArenaTexture(false);
        disposables.push({ dispose: sand.dispose });
        const floor = new THREE.Mesh(addD(new THREE.PlaneGeometry(36, 62)), sand.material);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(0, 0, -20);
        floor.receiveShadow = true;
        scene.add(floor);

        // Start & Finish red lines (Start z = +6, Finish z = -34)
        const lineMat = addD(new THREE.MeshBasicMaterial({ color: '#ef4444' }));
        const startLine = new THREE.Mesh(addD(new THREE.PlaneGeometry(34, 0.55)), lineMat);
        startLine.rotation.x = -Math.PI / 2;
        startLine.position.set(0, 0.02, 5.5);
        const finishLine = new THREE.Mesh(addD(new THREE.PlaneGeometry(34, 0.7)), lineMat);
        finishLine.rotation.x = -Math.PI / 2;
        finishLine.position.set(0, 0.02, -34);
        scene.add(startLine, finishLine);

        // Pastel playground perimeter walls
        const wallMat = addD(new THREE.MeshStandardMaterial({ color: '#93c5fd', roughness: 0.8 }));
        const backWall = new THREE.Mesh(addD(new THREE.BoxGeometry(40, 14, 1)), wallMat);
        backWall.position.set(0, 7, -44);
        scene.add(backWall);

        // Giant Tree + Towering Animatronic Doll at z = -38!
        const trunk = new THREE.Mesh(
          addD(new THREE.CylinderGeometry(0.9, 1.2, 8, 10)),
          addD(new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 }))
        );
        trunk.position.set(0, 4, -40.5);
        scene.add(trunk);

        const dollGroup = new THREE.Group();
        dollGroup.position.set(0, 0, -37.2);
        const dress = new THREE.Mesh(
          addD(new THREE.ConeGeometry(1.45, 3.8, 14)),
          addD(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 }))
        );
        dress.position.y = 2.4;
        const shirt = new THREE.Mesh(
          addD(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 14)),
          addD(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.6 }))
        );
        shirt.position.y = 4.6;
        dollGroup.add(dress, shirt);

        dollHead = new THREE.Group();
        dollHead.position.y = 6.1;
        const dSkin = new THREE.Mesh(
          addD(new THREE.SphereGeometry(0.92, 16, 14)),
          addD(new THREE.MeshStandardMaterial({ color: '#f3d1b0', roughness: 0.5 }))
        );
        const dHair = new THREE.Mesh(
          addD(new THREE.SphereGeometry(0.98, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
          addD(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7 }))
        );
        dHair.position.y = 0.08;
        dollEyeGlowMat = addD(new THREE.MeshBasicMaterial({ color: '#22c55e' }));
        for (const ex of [-0.3, 0.3]) {
          const eye = new THREE.Mesh(addD(new THREE.SphereGeometry(0.14, 8, 8)), dollEyeGlowMat);
          eye.position.set(ex, 0.05, 0.84);
          dollHead.add(eye);
        }
        dollHead.add(dSkin, dHair);
        dollGroup.add(dollHead);
        scene.add(dollGroup);

        addGuard('triangle', -5.5, 0, -35.5, 0);
        addGuard('triangle', 5.5, 0, -35.5, 0);
      } else if (stage === 'dalgona') {
        // Bright pastel indoor playground hall with oversized colorful columns & metal cookie tables!
        const floor = new THREE.Mesh(
          addD(new THREE.PlaneGeometry(34, 34)),
          addD(new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.75 }))
        );
        floor.rotation.x = -Math.PI / 2;
        scene.add(floor);
        const colors = ['#f472b6', '#60a5fa', '#4ade80', '#facc15'];
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const col = new THREE.Mesh(
            addD(new THREE.CylinderGeometry(1.1, 1.1, 11, 12)),
            addD(new THREE.MeshStandardMaterial({ color: colors[i % 4], roughness: 0.55 }))
          );
          col.position.set(Math.cos(ang) * 12, 5.5, Math.sin(ang) * 12);
          scene.add(col);
        }
        addGuard('circle', -3.5, 0, -4.5, 0.3);
        addGuard('triangle', 3.5, 0, -4.5, -0.3);
      } else if (stage === 'tug_of_war') {
        // Twin High-Altitude Suspension Platforms over Dark Void + Thick Hemp Rope!
        const deckMat = addD(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.55, roughness: 0.5 }));
        const warnMat = addD(new THREE.MeshBasicMaterial({ color: '#facc15' }));
        for (const side of [-1, 1]) {
          const deck = new THREE.Mesh(addD(new THREE.BoxGeometry(14, 1.2, 5.2)), deckMat);
          deck.position.set(side * 9.5, -0.6, 0);
          deck.receiveShadow = true;
          scene.add(deck);
          const warn = new THREE.Mesh(addD(new THREE.BoxGeometry(0.45, 0.05, 5.2)), warnMat);
          warn.position.set(side * 2.8, 0.02, 0);
          scene.add(warn);
        }

        // Dynamic Rope + Center Flag moving with ropeOffset!
        tugRopeGroup = new THREE.Group();
        const rope = new THREE.Mesh(
          addD(new THREE.CylinderGeometry(0.08, 0.08, 26, 10)),
          addD(new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.9 }))
        );
        rope.rotation.z = Math.PI / 2;
        rope.position.y = 1.05;
        const flag = new THREE.Mesh(
          addD(new THREE.BoxGeometry(0.22, 0.65, 0.08)),
          addD(new THREE.MeshBasicMaterial({ color: '#ef4444' }))
        );
        flag.position.set(0, 0.72, 0);
        tugRopeGroup.add(rope, flag);
        scene.add(tugRopeGroup);

        addGuard('triangle', 0, 0, -4.2, 0);
      } else if (stage === 'marbles') {
        // Warm Golden-Hour Sunset Alleyway + Old Stone Houses + Streetlamps + 3D Glass Marbles!
        const floor = new THREE.Mesh(
          addD(new THREE.PlaneGeometry(28, 28)),
          addD(new THREE.MeshStandardMaterial({ color: '#9c8671', roughness: 0.88 }))
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        scene.add(floor);
        const houseMat = addD(new THREE.MeshStandardMaterial({ color: '#785a46', roughness: 0.9 }));
        for (const side of [-1, 1]) {
          for (let z = -10; z <= 6; z += 5.5) {
            const h = new THREE.Mesh(addD(new THREE.BoxGeometry(4.5, 4.8, 4.8)), houseMat);
            h.position.set(side * 7.8, 2.4, z);
            scene.add(h);
          }
        }
        // Decorative 3D glass marbles on the alley dirt
        const mColors = ['#38bdf8', '#f43f5e', '#facc15', '#22c55e', '#a855f7'];
        const mGeo = addD(new THREE.SphereGeometry(0.09, 12, 10));
        for (let i = 0; i < 10; i++) {
          const m = new THREE.Mesh(
            mGeo,
            addD(new THREE.MeshStandardMaterial({ color: mColors[i % 5], roughness: 0.12, metalness: 0.25 }))
          );
          m.position.set((i - 4.5) * 0.35, 0.09, -1.6 + (i % 3) * 0.28);
          scene.add(m);
        }
        addGuard('circle', 3.4, 0, -3.5, -0.5);
      } else if (stage === 'glass_bridge') {
        // Towering Circus-Lit Glass Stepping Stones Bridge over Abyss!
        const platMat = addD(new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.5 }));
        const startPlat = new THREE.Mesh(addD(new THREE.BoxGeometry(8, 0.8, 5)), platMat);
        startPlat.position.set(0, -0.4, 4.5);
        const endPlat = new THREE.Mesh(addD(new THREE.BoxGeometry(8, 0.8, 5)), platMat);
        endPlat.position.set(0, -0.4, -bridgeStepsRef.current.length * 2.2 - 3.2);
        scene.add(startPlat, endPlat);

        // Steel support rails + glowing warm carnival rim bulbs
        const railMat = addD(new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#db2777', emissiveIntensity: 0.6 }));
        const totalLen = bridgeStepsRef.current.length * 2.2 + 2;
        for (const rx of [-2.4, -0.15, 0.15, 2.4]) {
          const rail = new THREE.Mesh(addD(new THREE.BoxGeometry(0.14, 0.18, totalLen)), railMat);
          rail.position.set(rx, -0.1, -totalLen / 2 + 1.5);
          scene.add(rail);
        }

        const paneGeo = addD(new THREE.BoxGeometry(1.9, 0.12, 1.75));
        for (let i = 0; i < bridgeStepsRef.current.length; i++) {
          const pz = -i * 2.2 - 1.2;
          const lMat = addD(
            new THREE.MeshPhysicalMaterial({
              color: '#bae6fd',
              transparent: true,
              opacity: 0.48,
              roughness: 0.08,
            })
          );
          const rMat = addD(
            new THREE.MeshPhysicalMaterial({
              color: '#bae6fd',
              transparent: true,
              opacity: 0.48,
              roughness: 0.08,
            })
          );
          const lPane = new THREE.Mesh(paneGeo, lMat);
          lPane.position.set(-1.25, -0.06, pz);
          const rPane = new THREE.Mesh(paneGeo, rMat);
          rPane.position.set(1.25, -0.06, pz);
          scene.add(lPane, rPane);
          bridgePaneMeshes.push({ left: lPane, right: rPane });
        }

        addGuard('square', 0, 0, -bridgeStepsRef.current.length * 2.2 - 4.2, 0);
      } else if (stage === 'squid_final') {
        // Iconic Rainy Sand Arena with Crisp White Painted Squid Game Diagram!
        const sand = createSandArenaTexture(true);
        disposables.push({ dispose: sand.dispose });
        const floor = new THREE.Mesh(addD(new THREE.PlaneGeometry(20, 20)), sand.material);
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        scene.add(floor);

        // Glowing golden target beacon inside the Squid Head circle (0, -6.0)
        const goalRing = new THREE.Mesh(
          addD(new THREE.RingGeometry(1.32, 1.55, 28)),
          addD(new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide }))
        );
        goalRing.rotation.x = -Math.PI / 2;
        goalRing.position.set(0, 0.03, -6.0);
        scene.add(goalRing);

        // Moody animated rain streaks
        const rainCount = quality === 'low' ? 160 : 420;
        const rainPos = new Float32Array(rainCount * 3);
        for (let i = 0; i < rainCount; i++) {
          rainPos[i * 3] = (Math.random() - 0.5) * 24;
          rainPos[i * 3 + 1] = Math.random() * 14;
          rainPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
        }
        const rainGeo = addD(new THREE.BufferGeometry());
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        const rainMat = addD(
          new THREE.PointsMaterial({ color: '#cbd5e1', size: 0.09, transparent: true, opacity: 0.55 })
        );
        rainPoints = new THREE.Points(rainGeo, rainMat);
        scene.add(rainPoints);

        addGuard('square', -6.8, 0, -6.5, 0.7);
        addGuard('triangle', 6.8, 0, -6.5, -0.7);
      }

      // =====================================================================
      // LOD CONTESTANT RIGS (Up to 32 full articulated human rigs + smooth LOD!)
      // =====================================================================
      const rigMap = new Map<string, SquidHumanRig>();
      const MAX_FULL_RIGS = quality === 'low' ? 18 : 32;

      const syncContestantRigs = () => {
        const list = contestantsRef.current;
        // Prioritize local player + alive humans + closest bots up to MAX_FULL_RIGS
        const prioritized = [...list]
          .filter((c) => stage !== 'squid_final' || c.alive)
          .sort((a, b) => {
            if (a.isMe) return -1;
            if (b.isMe) return 1;
            if (a.alive !== b.alive) return a.alive ? -1 : 1;
            if (a.isHuman !== b.isHuman) return a.isHuman ? -1 : 1;
            return a.playerNumber - b.playerNumber;
          })
          .slice(0, MAX_FULL_RIGS);

        const activeIds = new Set(prioritized.map((c) => c.id));
        for (const [id, rig] of rigMap) {
          if (!activeIds.has(id)) {
            scene.remove(rig.root);
            rig.dispose();
            rigMap.delete(id);
          }
        }
        for (const c of prioritized) {
          if (!rigMap.has(c.id)) {
            const rig = buildSquidContestantRig(c, castShadow && (c.isMe || prioritized.length <= 22), c.isMe || c.isHuman || stage === 'dormitory' || stage === 'squid_final');
            scene.add(rig.root);
            rigMap.set(c.id, rig);
          }
        }
      };
      syncContestantRigs();

      // Desktop keyboard support
      const keys = new Set<string>();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space') mobileRef.current.actionQueued = true;
        keys.add(e.code);
      };
      const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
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

      // Red Light Green Light state machine
      let rlPhase: 'green' | 'turning' | 'red' = 'green';
      let rlPhaseTimer = 3.6;
      let rlTotalLeft = 65;
      let rlLastEmit = 0;
      let netAccum = 0;

      let rafId = 0;
      let lastNow = performance.now();
      let clockSec = 0;
      const camPosCur = new THREE.Vector3(0, 6.5, 12);
      const camLookCur = new THREE.Vector3(0, 1.5, 0);
      const camPosGoal = new THREE.Vector3();
      const camLookGoal = new THREE.Vector3();

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        clockSec += dt;

        syncContestantRigs();
        const list = contestantsRef.current;
        const me = list.find((c) => c.id === myIdRef.current) || list[0];

        // Read local directional input
        let kbX = 0;
        let kbZ = 0;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) kbX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) kbX += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) kbZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) kbZ += 1;
        const inX = Math.abs(mobileRef.current.joyX) > 0.08 ? mobileRef.current.joyX : kbX;
        const inZ = Math.abs(mobileRef.current.joyY) > 0.08 ? mobileRef.current.joyY : kbZ;
        const actionNow = mobileRef.current.actionQueued;
        mobileRef.current.actionQueued = false;

        // -------------------------------------------------------------------
        // STAGE-SPECIFIC LIVE 3D PHYSICS & AI SIMULATION
        // -------------------------------------------------------------------
        if (stage === 'dormitory' && me) {
          // Free 3D walking in Dormitory + roaming contestants!
          const len = Math.hypot(inX, inZ);
          const spd = 4.6;
          me.vx = len > 0.08 ? (inX / Math.max(1, len)) * spd : 0;
          me.vz = len > 0.08 ? (inZ / Math.max(1, len)) * spd : 0;
          me.x = Math.max(-8.8, Math.min(8.8, me.x + me.vx * dt));
          me.z = Math.max(-11.5, Math.min(11.5, me.z + me.vz * dt));
          if (len > 0.1) me.yaw = Math.atan2(me.vx, me.vz);
          me.anim = len > 0.1 ? 'walk' : 'idle';

          // Gentle idle pacing for bots
          for (const c of list) {
            if (!c.isBot || !c.alive) continue;
            const pace = Math.sin(clockSec * 0.55 + c.walkStyleOffset);
            if (pace > 0.65) {
              c.vx = Math.cos(c.walkStyleOffset + clockSec * 0.25) * 1.1;
              c.vz = Math.sin(c.walkStyleOffset + clockSec * 0.25) * 1.1;
              c.x = Math.max(-8.5, Math.min(8.5, c.x + c.vx * dt));
              c.z = Math.max(-10, Math.min(10, c.z + c.vz * dt));
              c.yaw = Math.atan2(c.vx, c.vz);
              c.anim = 'walk';
            } else {
              c.vx = 0;
              c.vz = 0;
              c.anim = 'idle';
            }
          }
        } else if (stage === 'staircase') {
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (!c.alive) continue;
            const p = ((clockSec * 1.8 + i * 0.9) % 16);
            c.x = Math.sin(p * 0.45) * 4.2;
            c.y = p * 0.45 + 0.25;
            c.z = -p * 1.15;
            c.yaw = Math.PI;
            c.anim = 'walk';
          }
        } else if (stage === 'ddakji' && ddakjiRedTile && ddakjiBlueTile) {
          const da = ddakjiAnimRef.current;
          if (da.active) {
            da.t += dt;
            if (da.t < 0.32) {
              const k = da.t / 0.32;
              ddakjiRedTile.position.set(0, 1.1 * (1 - k) + 0.08, 0.9 - 1.7 * k);
              ddakjiRedTile.rotation.x = k * Math.PI * 2;
            } else if (da.t < 0.95) {
              const k = (da.t - 0.32) / 0.63;
              ddakjiRedTile.position.set(0.32 * k, 0.04, -0.8 + 0.22 * k);
              if (da.flipped) {
                ddakjiBlueTile.position.y = 0.03 + Math.sin(k * Math.PI) * 0.72;
                ddakjiBlueTile.rotation.z = k * Math.PI;
              } else {
                ddakjiBlueTile.position.y = 0.03 + Math.sin(k * Math.PI) * 0.16;
                ddakjiBlueTile.rotation.z = Math.sin(k * Math.PI) * 0.45;
              }
            } else {
              da.active = false;
              ddakjiRedTile.position.set(0, 1.1, 0.9);
              ddakjiRedTile.rotation.set(0, 0, 0);
              ddakjiBlueTile.position.set(0, 0.03, -0.8);
              ddakjiBlueTile.rotation.set(0, 0, da.flipped ? Math.PI : 0);
            }
          }
        } else if (stage === 'red_light' && activeRef.current) {
          // Real Red Light, Green Light phase cycle + Motion Scanner!
          rlTotalLeft = Math.max(0, rlTotalLeft - dt);
          rlPhaseTimer -= dt;
          if (rlPhaseTimer <= 0) {
            if (rlPhase === 'green') {
              rlPhase = 'turning';
              rlPhaseTimer = 0.72;
            } else if (rlPhase === 'turning') {
              rlPhase = 'red';
              rlPhaseTimer = 2.0 + Math.random() * 1.8;
            } else {
              rlPhase = 'green';
              rlPhaseTimer = 2.4 + Math.random() * 2.5;
            }
          }

          // Smoothly rotate Giant Doll Head (0 = facing players scanning, PI = facing tree Green Light!)
          if (dollHead && dollEyeGlowMat) {
            const targetRot = rlPhase === 'green' ? Math.PI : 0;
            dollHead.rotation.y += (targetRot - dollHead.rotation.y) * Math.min(1, dt * 8.5);
            dollEyeGlowMat.color.set(
              rlPhase === 'red' ? '#ef4444' : rlPhase === 'turning' ? '#facc15' : '#22c55e'
            );
          }

          if (clockSec - rlLastEmit > 0.18) {
            rlLastEmit = clockSec;
            onRlRef.current?.({ light: rlPhase, timeLeft: Math.ceil(rlTotalLeft) });
          }

          // Local player physics + Red Light Motion Detection!
          if (me && me.alive && !me.qualifiedCurrentStage) {
            const len = Math.hypot(inX, inZ);
            const runSpd = 5.4;
            if (len > 0.08) {
              me.vx = (inX / Math.max(1, len)) * runSpd;
              me.vz = (inZ / Math.max(1, len)) * runSpd;
              me.yaw = Math.atan2(me.vx, me.vz);
              me.anim = 'run';
            } else {
              me.vx *= Math.max(0, 1 - dt * 16);
              me.vz *= Math.max(0, 1 - dt * 16);
              me.anim = rlPhase === 'red' ? 'stop_freeze' : 'idle';
            }
            me.x = Math.max(-15, Math.min(15, me.x + me.vx * dt));
            me.z = Math.max(-36, Math.min(6, me.z + me.vz * dt));

            // Motion detection during active Red Light scan!
            const movingNow = Math.hypot(me.vx, me.vz) > 0.42 || len > 0.14;
            if (rlPhase === 'red' && movingNow) {
              me.alive = false;
              me.eliminatedAtStage = 'red_light';
              me.anim = 'eliminated';
              onElimRef.current?.(me.id, 'Kırmızı ışıkta hareket algılandı!');
            } else if (me.z <= -34) {
              me.qualifiedCurrentStage = true;
              me.anim = 'victory';
              onQualRef.current?.(me.id);
            }
          }

          // Individualized Bot AI with distinct reaction speeds & occasional mistakes!
          if (!isOnlineRef.current || isHostRef.current) {
            for (const b of list) {
              if (!b.isBot || !b.alive || b.qualifiedCurrentStage) continue;
              if (rlPhase === 'green') {
                const spd = 4.6 * b.ai.paceBias;
                b.vz = -spd;
                b.vx = Math.sin(clockSec + b.walkStyleOffset) * 0.45;
                b.z += b.vz * dt;
                b.x = Math.max(-14.5, Math.min(14.5, b.x + b.vx * dt));
                b.yaw = Math.PI;
                b.anim = 'run';
                b.rlRedReactionTimer = b.ai.reactionMs / 1000;
              } else if (rlPhase === 'turning') {
                b.rlRedReactionTimer -= dt;
                if (b.rlRedReactionTimer <= 0) {
                  b.vx = 0;
                  b.vz = 0;
                  b.anim = 'stop_freeze';
                } else {
                  b.z -= 3.6 * dt;
                }
              } else {
                // Red light: slow-reaction or high-risk bots may slip and get eliminated!
                b.rlRedReactionTimer -= dt;
                if (b.rlRedReactionTimer > 0.08) {
                  b.z -= 2.2 * dt;
                  b.alive = false;
                  b.eliminatedAtStage = 'red_light';
                  b.anim = 'eliminated';
                  onElimRef.current?.(b.id, `#${b.playerNumber} hareket etti`);
                } else {
                  b.vx = 0;
                  b.vz = 0;
                  b.anim = 'stop_freeze';
                }
              }

              if (b.z <= -34 && b.alive) {
                b.qualifiedCurrentStage = true;
                b.vx = 0;
                b.vz = 0;
                b.anim = 'victory';
              }
            }
          }
        } else if (stage === 'tug_of_war') {
          const off = ropeOffsetRef.current; // -10..+10
          if (tugRopeGroup) {
            tugRopeGroup.position.x = off * 0.25;
          }
          // Position both teams along the rope with staggered pull animations!
          let lIdx = 0;
          let rIdx = 0;
          for (const c of list) {
            if (!c.alive) continue;
            if (c.teamSide === 'left') {
              c.x = -4.2 - lIdx * 1.15 + off * 0.25;
              c.z = (lIdx % 2 === 0 ? -0.35 : 0.35);
              c.yaw = Math.PI / 2;
              c.anim = 'pull_rope';
              lIdx++;
            } else {
              c.x = 4.2 + rIdx * 1.15 + off * 0.25;
              c.z = (rIdx % 2 === 0 ? 0.35 : -0.35);
              c.yaw = -Math.PI / 2;
              c.anim = 'pull_rope';
              rIdx++;
            }
          }
        } else if (stage === 'glass_bridge') {
          // Sync broken & revealed glass panes visibly!
          const steps = bridgeStepsRef.current;
          for (let i = 0; i < Math.min(steps.length, bridgePaneMeshes.length); i++) {
            const st = steps[i];
            const pair = bridgePaneMeshes[i];
            pair.left.visible = !st.leftBroken;
            pair.right.visible = !st.rightBroken;
            const lMat = pair.left.material as THREE.MeshPhysicalMaterial;
            const rMat = pair.right.material as THREE.MeshPhysicalMaterial;
            if (st.revealedSafe) {
              lMat.color.set(st.safeSide === 'left' ? '#4ade80' : '#bae6fd');
              rMat.color.set(st.safeSide === 'right' ? '#4ade80' : '#bae6fd');
            }
          }
        } else if (stage === 'squid_final' && activeRef.current) {
          // Animate rain
          if (rainPoints) {
            const arr = rainPoints.geometry.attributes.position.array as Float32Array;
            for (let i = 0; i < arr.length; i += 3) {
              arr[i + 1] -= 18 * dt;
              if (arr[i + 1] < 0) arr[i + 1] = 14;
            }
            rainPoints.geometry.attributes.position.needsUpdate = true;
          }

          // Final 2 survivors tactical showdown inside white Squid court boundaries!
          const finalists = list.filter((c) => c.alive).slice(0, 2);
          const opp = finalists.find((c) => c.id !== myIdRef.current);

          if (me && me.alive) {
            me.finalCooldown = Math.max(0, me.finalCooldown - dt);
            const len = Math.hypot(inX, inZ);
            const spd = 5.0;
            me.vx = len > 0.08 ? (inX / Math.max(1, len)) * spd : me.vx * Math.max(0, 1 - dt * 8);
            me.vz = len > 0.08 ? (inZ / Math.max(1, len)) * spd : me.vz * Math.max(0, 1 - dt * 8);
            me.x += me.vx * dt;
            me.z += me.vz * dt;
            if (len > 0.1) me.yaw = Math.atan2(me.vx, me.vz);
            me.anim = len > 0.1 ? 'run' : 'idle';

            // Push / Tackle action against finalist opponent!
            if (actionNow && me.finalCooldown <= 0 && opp) {
              me.finalCooldown = 1.1;
              me.anim = 'push';
              const dx = opp.x - me.x;
              const dz = opp.z - me.z;
              const d = Math.hypot(dx, dz);
              if (d < 1.95 && d > 0.01) {
                opp.vx += (dx / d) * 8.5;
                opp.vz += (dz / d) * 8.5;
              }
            }

            // Win condition 1: Reach the Squid Head Circle!
            if (isInsideSquidHead(me.x, me.z)) {
              onSquidFinalWinner?.(me.id, 'Kalamar Baş Dairesine Ulaştı!');
            } else if (!isInsideSquidCourt(me.x, me.z)) {
              // Out of bounds rule!
              if (opp) onSquidFinalWinner?.(opp.id, 'Saha çizgisinin dışına çıktın!');
            }
          }

          // Finalist Bot tactical defense/offense AI
          if (opp && opp.isBot && opp.alive && me) {
            opp.finalCooldown = Math.max(0, opp.finalCooldown - dt);
            const dx = me.x - opp.x;
            const dz = me.z - opp.z;
            const d = Math.max(0.01, Math.hypot(dx, dz));
            // Intercept between player and Squid Head!
            const tx = me.x * 0.7;
            const tz = Math.max(-5.2, me.z - 1.2);
            const gx = tx - opp.x;
            const gz = tz - opp.z;
            const gd = Math.max(0.01, Math.hypot(gx, gz));
            opp.vx += ((gx / gd) * 4.1 - opp.vx) * Math.min(1, dt * 6);
            opp.vz += ((gz / gd) * 4.1 - opp.vz) * Math.min(1, dt * 6);
            opp.x += opp.vx * dt;
            opp.z += opp.vz * dt;
            opp.yaw = Math.atan2(dx, dz);
            opp.anim = 'run';

            if (d < 1.35 && opp.finalCooldown <= 0) {
              opp.finalCooldown = 1.7;
              opp.anim = 'push';
              me.vx += (dx / d) * 6.5;
              me.vz += (dz / d) * 6.5;
            }

            if (!isInsideSquidCourt(opp.x, opp.z)) {
              onSquidFinalWinner?.(me.id, 'Rakip saha dışına itildi!');
            }
          }
        }

        // Apply remote human poses in online mode
        if (isOnlineRef.current) {
          for (const c of list) {
            if (c.isBot || c.isMe) continue;
            const rp = remotePosesRef.current.get(c.id);
            if (rp) {
              const k = 1 - Math.exp(-dt * 12);
              c.x += (rp.x - c.x) * k;
              c.y += (rp.y - c.y) * k;
              c.z += (rp.z - c.z) * k;
              c.yaw = rp.yaw;
              c.anim = rp.anim;
            }
          }
          netAccum += dt;
          if (netAccum >= 0.085 && me && onBroadcastRef.current) {
            netAccum = 0;
            onBroadcastRef.current({
              userId: me.id,
              x: me.x,
              y: me.y,
              z: me.z,
              yaw: me.yaw,
              anim: me.anim,
              alive: me.alive,
              qualified: me.qualifiedCurrentStage,
              ts: Date.now(),
            });
          }
        }

        // Update 3D Rigs
        for (const [id, rig] of rigMap) {
          const c = list.find((p) => p.id === id);
          if (c) updateSquidContestantRig(rig, c, clockSec);
        }

        // Stage-tuned Cinematic Camera
        if (stage === 'dormitory' && me) {
          camPosGoal.set(me.x * 0.7, 5.2, me.z + 8.5);
          camLookGoal.set(me.x * 0.5, 1.8, me.z - 2.5);
        } else if (stage === 'staircase') {
          camPosGoal.set(9.5, 9.2, 4.5);
          camLookGoal.set(0, 4.5, -8.5);
        } else if (stage === 'ddakji') {
          camPosGoal.set(1.8, 2.3, 2.2);
          camLookGoal.set(0, 0.3, -0.7);
        } else if (stage === 'red_light' && me) {
          camPosGoal.set(me.x * 0.6, 4.6, me.z + 7.2);
          camLookGoal.set(me.x * 0.35, 2.2, Math.min(-36, me.z - 18));
        } else if (stage === 'dalgona') {
          camPosGoal.set(Math.sin(clockSec * 0.25) * 6, 4.8, 7.5);
          camLookGoal.set(0, 1.5, -2.5);
        } else if (stage === 'tug_of_war') {
          camPosGoal.set(ropeOffsetRef.current * 0.15, 5.8, 12.2);
          camLookGoal.set(ropeOffsetRef.current * 0.25, 1.2, 0);
        } else if (stage === 'marbles') {
          camPosGoal.set(2.4, 2.4, 3.6);
          camLookGoal.set(0, 0.8, -1.8);
        } else if (stage === 'glass_bridge' && me) {
          camPosGoal.set(me.x * 0.5, 5.2, me.z + 7.4);
          camLookGoal.set(0, 0.4, me.z - 7.5);
        } else if (stage === 'squid_final' && me) {
          camPosGoal.set(me.x * 0.5, 7.2, me.z + 8.2);
          camLookGoal.set(0, 1.1, -2.8);
        } else {
          camPosGoal.set(Math.sin(clockSec * 0.45) * 7, 3.8, Math.cos(clockSec * 0.45) * 7);
          camLookGoal.set(0, 1.6, 0);
        }

        const damp = 1 - Math.exp(-dt * 5.2);
        camPosCur.lerp(camPosGoal, damp);
        camLookCur.lerp(camLookGoal, damp);
        camera.position.copy(camPosCur);
        camera.lookAt(camLookCur);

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
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, [stage, quality]);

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
