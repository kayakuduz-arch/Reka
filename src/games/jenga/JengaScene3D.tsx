import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BLOCK_HEIGHT,
  BLOCK_LENGTH,
  BLOCK_WIDTH,
  ensureRapierLoaded,
  getLayerQuaternion,
  getPlacementTargetInfo,
  getSlotRestPosition,
  JengaPhysicsEngine,
  TABLE_RADIUS,
  TABLE_TOP_Y,
} from './jengaPhysics';
import { jengaSound } from './jengaSoundEngine';
import {
  buildJengaEnvMap,
  createBeveledJengaGeometry,
  createJengaWoodMaterials,
  createLoungeFloorTexture,
  createLoungeWallTexture,
  createWalnutTablePBR,
} from './JengaTextures';
import type {
  JengaCameraPreset,
  JengaGraphicsQuality,
  JengaLiveDragTelemetry,
  JengaPlayerEntity,
  JengaTowerSnapshot,
  JengaTurnPhase,
} from './types';

export interface JengaSceneHudState {
  phase: JengaTurnPhase;
  selectedBlockId: number | null;
  pullResistance: number;
  towerWobble: number;
  placementSlot: -1 | 0 | 1;
  availableSlots: Array<-1 | 0 | 1>;
  topLayer: number;
  maxFloorsReached: number;
  totalMoves: number;
}

export interface JengaScene3DHandle {
  resetTower: (seed?: number) => void;
  restoreSnapshot: (snapshot: JengaTowerSnapshot) => void;
  applyRemoteTelemetry: (telemetry: JengaLiveDragTelemetry) => void;
  setPlacementSlot: (slot: -1 | 0 | 1) => void;
  dropPlacedBlock: () => void;
  deselectBlock: () => void;
  nudgeSelectedBlock: (delta: number) => void;
  setCameraPreset: (preset: JengaCameraPreset) => void;
  exportSnapshot: () => JengaTowerSnapshot | null;
}

interface JengaScene3DProps {
  seed: number;
  quality: JengaGraphicsQuality;
  cameraPreset: JengaCameraPreset;
  canInteract: boolean;
  isOnlineRemoteTurn: boolean;
  players: JengaPlayerEntity[];
  activePlayerId: string | null;
  myUserId: string;
  onHudStateChange: (hud: JengaSceneHudState) => void;
  onMoveCompleted: (snapshot: JengaTowerSnapshot) => void;
  onTowerCollapsed: (snapshot: JengaTowerSnapshot) => void;
  onBroadcastTelemetry?: (telemetry: JengaLiveDragTelemetry) => void;
}

function createChairNameplateTexture(name: string, isActive: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = isActive ? '#ffe14d' : 'rgba(13, 34, 74, 0.86)';
  ctx.strokeStyle = isActive ? '#0d224a' : 'rgba(147, 197, 253, 0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 8, 244, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isActive ? '#0d224a' : '#f8fbff';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = name.length > 15 ? `${name.slice(0, 14)}…` : name;
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const JengaScene3D = forwardRef<JengaScene3DHandle, JengaScene3DProps>(function JengaScene3D(
  {
    seed,
    quality,
    cameraPreset,
    canInteract,
    isOnlineRemoteTurn,
    players,
    activePlayerId,
    myUserId,
    onHudStateChange,
    onMoveCompleted,
    onTowerCollapsed,
    onBroadcastTelemetry,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [engineReady, setEngineReady] = useState(false);

  const engineRef = useRef<JengaPhysicsEngine | null>(null);
  const canInteractRef = useRef(canInteract);
  const isRemoteTurnRef = useRef(isOnlineRemoteTurn);
  const myUserIdRef = useRef(myUserId);
  const onHudRef = useRef(onHudStateChange);
  const onMoveRef = useRef(onMoveCompleted);
  const onCollapseRef = useRef(onTowerCollapsed);
  const onTelemetryRef = useRef(onBroadcastTelemetry);
  const playersRef = useRef(players);
  const activePlayerIdRef = useRef(activePlayerId);

  canInteractRef.current = canInteract;
  isRemoteTurnRef.current = isOnlineRemoteTurn;
  myUserIdRef.current = myUserId;
  onHudRef.current = onHudStateChange;
  onMoveRef.current = onMoveCompleted;
  onCollapseRef.current = onTowerCollapsed;
  onTelemetryRef.current = onBroadcastTelemetry;
  playersRef.current = players;
  activePlayerIdRef.current = activePlayerId;

  // Camera spherical orbit state (smooth damped targets)
  const camStateRef = useRef({
    azimuth: Math.PI * 0.24,
    polar: 1.06, // radians from +Y (0.18 = top down, 1.38 = low eye-level)
    radius: 5.1,
    targetY: 1.35,
    curAzimuth: Math.PI * 0.24,
    curPolar: 1.06,
    curRadius: 5.1,
    curTargetY: 1.35,
    cinematicCollapse: false,
  });

  const remoteSelectedBlockRef = useRef<number | null>(null);
  const updateNameplatesFnRef = useRef<(() => void) | null>(null);
  const nudgeAccumRef = useRef(0);

  const applyCameraPreset = (preset: JengaCameraPreset) => {
    const cs = camStateRef.current;
    const topY = engineRef.current ? engineRef.current.getTowerTopY() : 2.7;
    cs.cinematicCollapse = false;
    if (preset === 'top') {
      cs.polar = 0.24;
      cs.radius = Math.max(4.4, topY + 2.2);
      cs.targetY = topY * 0.65;
    } else if (preset === 'closeup') {
      cs.polar = 1.18;
      cs.radius = 3.25;
      cs.targetY = Math.min(topY - 0.5, Math.max(0.9, topY * 0.52));
    } else if (preset === 'overview') {
      cs.polar = 1.02;
      cs.radius = Math.max(6.4, topY + 3.2);
      cs.targetY = topY * 0.45;
    } else {
      cs.polar = 1.06;
      cs.radius = Math.max(5.0, topY + 2.2);
      cs.targetY = topY * 0.5;
    }
  };

  useEffect(() => {
    applyCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    updateNameplatesFnRef.current?.();
  }, [players, activePlayerId]);

  useImperativeHandle(ref, () => ({
    resetTower: (newSeed?: number) => {
      const eng = engineRef.current;
      if (!eng) return;
      jengaSound.stopScrapeLoop();
      eng.buildInitialTower(newSeed ?? Date.now() % 1_000_000);
      remoteSelectedBlockRef.current = null;
      nudgeAccumRef.current = 0;
      applyCameraPreset('perspective');
    },
    restoreSnapshot: (snapshot: JengaTowerSnapshot) => {
      const eng = engineRef.current;
      if (!eng) return;
      jengaSound.stopScrapeLoop();
      eng.restoreSnapshot(snapshot);
      remoteSelectedBlockRef.current = null;
      nudgeAccumRef.current = 0;
    },
    applyRemoteTelemetry: (tel: JengaLiveDragTelemetry) => {
      const eng = engineRef.current;
      if (!eng || !isRemoteTurnRef.current) return;
      remoteSelectedBlockRef.current = tel.selectedBlockId;
      eng.towerWobble = tel.wobble;
      if (tel.poses && tel.poses.length >= 8) {
        eng.applyRemotePoses(tel.poses);
      }
    },
    setPlacementSlot: (slot: -1 | 0 | 1) => {
      const eng = engineRef.current;
      if (!eng || !canInteractRef.current) return;
      eng.setPlacementSlot(slot);
      jengaSound.playBlockSelect();
    },
    dropPlacedBlock: () => {
      const eng = engineRef.current;
      if (!eng || !canInteractRef.current) return;
      if (eng.dropPlacedBlock()) {
        jengaSound.playWoodImpact(1.4, false);
      }
    },
    deselectBlock: () => {
      const eng = engineRef.current;
      if (!eng) return;
      jengaSound.stopScrapeLoop();
      nudgeAccumRef.current = 0;
      eng.deselectBlock();
    },
    nudgeSelectedBlock: (delta: number) => {
      const eng = engineRef.current;
      if (!eng || !canInteractRef.current || eng.phase !== 'pulling') return;
      nudgeAccumRef.current = Math.max(-1.1, Math.min(1.1, nudgeAccumRef.current + delta));
      eng.setPullCommand(nudgeAccumRef.current, 0);
      jengaSound.startScrapeLoop();
      jengaSound.updateScrapeLoop(0.85, eng.pullResistance);
    },
    setCameraPreset: (preset: JengaCameraPreset) => {
      applyCameraPreset(preset);
    },
    exportSnapshot: () => {
      return engineRef.current ? engineRef.current.exportSnapshot() : null;
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;
    let cleanupScene: (() => void) | null = null;

    void ensureRapierLoaded().then(() => {
      if (cancelled || !mountRef.current) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      // 1. Renderer with crisp AA, ACES Filmic tone mapping, and quality-tiered shadows/DPR
      const maxDpr =
        quality === 'ultra' ? 1.5 : quality === 'high' ? 1.25 : quality === 'medium' ? 1.05 : 0.85;
      const renderer = new THREE.WebGLRenderer({
        antialias: quality === 'ultra' || quality === 'high',
        powerPreference: 'high-performance',
        alpha: false,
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

      // 2. Scene, Warm Lounge Atmosphere & Studio PMREM Environment
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#191f2d');
      scene.fog = new THREE.FogExp2('#191f2d', 0.042);

      const envMap = buildJengaEnvMap(renderer);
      scene.environment = envMap;

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 45);

      // 3. Soft Architectural Lighting (Global Illumination feel + soft contact shadows)
      const hemiLight = new THREE.HemisphereLight('#fff4de', '#273147', 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#fff2da', 1.85);
      keyLight.position.set(3.2, 7.6, 3.6);
      keyLight.castShadow = quality !== 'low';
      const shadowSize = quality === 'ultra' ? 1024 : quality === 'high' ? 1024 : 512;
      keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      keyLight.shadow.camera.near = 1.5;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -3.4;
      keyLight.shadow.camera.right = 3.4;
      keyLight.shadow.camera.top = 4.6;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.015;
      scene.add(keyLight);

      // Warm pendant point light right over the tower
      const pendantPoint = new THREE.PointLight('#ffdca8', 2.4, 11, 1.5);
      pendantPoint.position.set(0, 5.4, 0);
      scene.add(pendantPoint);

      // Cool Reka-blue architectural fill rim light for sculpted depth
      const rimLight = new THREE.DirectionalLight('#8ec5ff', 0.58);
      rimLight.position.set(-4.5, 3.8, -4.0);
      scene.add(rimLight);

      // 4. Warm Modern Game Lounge Environment
      const disposables: Array<{ dispose: () => void }> = [];

      const floorTex = createLoungeFloorTexture();
      const wallTex = createLoungeWallTexture();
      const tablePbr = createWalnutTablePBR();
      disposables.push(floorTex, wallTex, tablePbr);

      // Parquet lounge floor
      const floorGeo = new THREE.CircleGeometry(14, 48);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72,
        metalness: 0.04,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -1.65;
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);
      disposables.push(floorGeo, floorMat);

      // Warm curved lounge surround acoustic slat wall
      const wallGeo = new THREE.CylinderGeometry(9.6, 9.6, 7.6, 48, 1, true);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: 0.85,
        metalness: 0.04,
        side: THREE.BackSide,
      });
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.position.y = 2.15;
      scene.add(wallMesh);
      disposables.push(wallGeo, wallMat);

      // Warm subtle wall sconces (4 evenly spaced around perimeter)
      const sconceGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
      const sconceMat = new THREE.MeshBasicMaterial({ color: '#ffdf9e' });
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const sconce = new THREE.Mesh(sconceGeo, sconceMat);
        sconce.position.set(Math.cos(ang) * 9.2, 2.5, Math.sin(ang) * 9.2);
        scene.add(sconce);
      }
      disposables.push(sconceGeo, sconceMat);

      // Overhead Designer Brass & Frosted Pendant Lamp
      const cordGeo = new THREE.CylinderGeometry(0.018, 0.018, 2.8, 10);
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#d4a653',
        roughness: 0.28,
        metalness: 0.85,
      });
      const cord = new THREE.Mesh(cordGeo, brassMat);
      cord.position.set(0, 7.1, 0);
      scene.add(cord);

      const shadeGeo = new THREE.ConeGeometry(0.95, 0.42, 32, 1, true);
      const shadeMat = new THREE.MeshStandardMaterial({
        color: '#20293d',
        roughness: 0.42,
        metalness: 0.35,
        side: THREE.DoubleSide,
      });
      const shade = new THREE.Mesh(shadeGeo, shadeMat);
      shade.position.set(0, 5.75, 0);
      scene.add(shade);

      const bulbGeo = new THREE.SphereGeometry(0.22, 16, 12);
      const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff3d4' });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(0, 5.56, 0);
      scene.add(bulb);
      disposables.push(cordGeo, brassMat, shadeGeo, shadeMat, bulbGeo, bulbMat);

      // Designer Round Walnut Game Table
      const tableGroup = new THREE.Group();
      const topGeo = new THREE.CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS * 0.985, 0.18, 48);
      const topMat = new THREE.MeshStandardMaterial({
        map: tablePbr.map,
        roughnessMap: tablePbr.roughnessMap,
        roughness: 0.65,
        metalness: 0.06,
        envMapIntensity: 0.9,
      });
      const tableTopMesh = new THREE.Mesh(topGeo, topMat);
      tableTopMesh.position.y = TABLE_TOP_Y - 0.09;
      tableTopMesh.receiveShadow = true;
      tableTopMesh.castShadow = true;
      tableGroup.add(tableTopMesh);

      // Chamfered brass trim band around table rim
      const rimGeo = new THREE.TorusGeometry(TABLE_RADIUS - 0.01, 0.025, 12, 64);
      const rimMesh = new THREE.Mesh(rimGeo, brassMat);
      rimMesh.rotation.x = Math.PI / 2;
      rimMesh.position.y = TABLE_TOP_Y - 0.02;
      tableGroup.add(rimMesh);

      // Under-table apron & 4 tapered walnut legs
      const darkWoodMat = new THREE.MeshStandardMaterial({
        color: '#3c2518',
        roughness: 0.55,
        metalness: 0.05,
      });
      const apronGeo = new THREE.CylinderGeometry(TABLE_RADIUS * 0.78, TABLE_RADIUS * 0.74, 0.16, 32);
      const apron = new THREE.Mesh(apronGeo, darkWoodMat);
      apron.position.y = TABLE_TOP_Y - 0.24;
      tableGroup.add(apron);

      const legGeo = new THREE.CylinderGeometry(0.085, 0.052, 1.56, 16);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const leg = new THREE.Mesh(legGeo, darkWoodMat);
        leg.position.set(Math.cos(ang) * 1.48, -0.92, Math.sin(ang) * 1.48);
        leg.rotation.z = Math.cos(ang) * 0.12;
        leg.rotation.x = -Math.sin(ang) * 0.12;
        leg.castShadow = true;
        leg.receiveShadow = true;
        tableGroup.add(leg);
      }
      scene.add(tableGroup);
      disposables.push(topGeo, topMat, rimGeo, darkWoodMat, apronGeo, legGeo);

      // 4 Upholstered Lounge Chairs + Dynamic 3D Player Nameplates
      const chairFabricMat = new THREE.MeshStandardMaterial({
        color: '#1e3a6d',
        roughness: 0.85,
        metalness: 0.02,
      });
      const cushionGeo = new THREE.CylinderGeometry(0.54, 0.5, 0.16, 24);
      const backGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.62, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
      const chairLegGeo = new THREE.CylinderGeometry(0.036, 0.024, 0.92, 10);
      const nameplateSprites: THREE.Sprite[] = [];

      for (let seat = 0; seat < 4; seat++) {
        const ang = (seat * Math.PI) / 2;
        const chair = new THREE.Group();
        chair.position.set(Math.sin(ang) * 3.15, -1.65, Math.cos(ang) * 3.15);
        chair.rotation.y = ang;

        const seatMesh = new THREE.Mesh(cushionGeo, chairFabricMat);
        seatMesh.position.y = 0.96;
        seatMesh.castShadow = quality !== 'low';
        seatMesh.receiveShadow = true;
        chair.add(seatMesh);

        const backMatDouble = chairFabricMat.clone();
        backMatDouble.side = THREE.DoubleSide;
        disposables.push(backMatDouble);
        const backMesh = new THREE.Mesh(backGeo, backMatDouble);
        backMesh.position.y = 1.32;
        backMesh.castShadow = quality !== 'low';
        chair.add(backMesh);

        for (let l = 0; l < 4; l++) {
          const la = (l * Math.PI) / 2 + Math.PI / 4;
          const cl = new THREE.Mesh(chairLegGeo, darkWoodMat);
          cl.position.set(Math.cos(la) * 0.34, 0.46, Math.sin(la) * 0.34);
          chair.add(cl);
        }

        // Player Nameplate Sprite hovering gently above the chair backrest
        const spMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
        const sp = new THREE.Sprite(spMat);
        sp.position.set(0, 2.02, 0.25);
        sp.scale.set(1.2, 0.3, 1);
        sp.visible = false;
        chair.add(sp);
        nameplateSprites.push(sp);

        scene.add(chair);
      }
      disposables.push(chairFabricMat, cushionGeo, backGeo, chairLegGeo);

      const refreshNameplates = () => {
        const plist = playersRef.current;
        const actId = activePlayerIdRef.current;
        for (let i = 0; i < 4; i++) {
          const sp = nameplateSprites[i];
          const pl = plist[i];
          if (!pl) {
            sp.visible = false;
            continue;
          }
          sp.visible = true;
          const oldMap = sp.material.map;
          sp.material.map = createChairNameplateTexture(pl.displayName, pl.id === actId);
          sp.material.needsUpdate = true;
          oldMap?.dispose();
        }
      };
      updateNameplatesFnRef.current = refreshNameplates;
      refreshNameplates();

      // 5. Initialize Rapier 3D Jenga Physics Engine
      const engine = new JengaPhysicsEngine(seed, {
        onWoodImpact: (ev) => {
          jengaSound.playWoodImpact(ev.impactSpeed, ev.isTableHit);
        },
        onBlockExtracted: () => {
          jengaSound.stopScrapeLoop();
          jengaSound.playBlockExtracted();
          nudgeAccumRef.current = 0;
          // Smoothly focus camera slightly higher to frame the top placement zone
          const cs = camStateRef.current;
          const topY = engine.getTowerTopY();
          cs.targetY = topY - 0.1;
          cs.polar = Math.min(cs.polar, 0.88);
          cs.radius = Math.max(4.1, cs.radius);
        },
        onTowerSettled: (snap) => {
          jengaSound.playMoveSuccess();
          onMoveRef.current(snap);
        },
        onTowerCollapsed: (snap) => {
          jengaSound.stopScrapeLoop();
          jengaSound.playCollapseDramatic();
          camStateRef.current.cinematicCollapse = true;
          camStateRef.current.polar = 0.96;
          camStateRef.current.radius = Math.max(6.2, engine.getTowerTopY() + 2.8);
          camStateRef.current.targetY = 0.95;
          onCollapseRef.current(snap);
        },
      });
      engineRef.current = engine;

      // 6. Build 54 Beveled PBR Wooden Block Meshes
      const woodSet = createJengaWoodMaterials();
      const blockGeo = createBeveledJengaGeometry(BLOCK_LENGTH, BLOCK_HEIGHT, BLOCK_WIDTH);
      disposables.push(woodSet, blockGeo);

      const highlightMat = new THREE.MeshStandardMaterial({
        color: '#ffe89c',
        emissive: '#2563eb',
        emissiveIntensity: 0.32,
        roughness: 0.35,
        metalness: 0.08,
      });
      const hoverMat = new THREE.MeshStandardMaterial({
        color: '#f2d39b',
        emissive: '#38bdf8',
        emissiveIntensity: 0.18,
        roughness: 0.42,
      });
      disposables.push(highlightMat, hoverMat);

      const blockMeshes: THREE.Mesh[] = [];
      for (const blk of engine.blocks) {
        const mat = woodSet.materials[blk.woodVariant % woodSet.materials.length];
        const mesh = new THREE.Mesh(blockGeo, mat);
        mesh.castShadow = quality !== 'low';
        mesh.receiveShadow = true;
        mesh.userData = { blockId: blk.id };
        scene.add(mesh);
        blockMeshes.push(mesh);
      }

      // Selection wireframe outline + bidirectional pull arrows
      const selOutlineGeo = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(BLOCK_LENGTH + 0.012, BLOCK_HEIGHT + 0.012, BLOCK_WIDTH + 0.012)
      );
      const selOutlineMat = new THREE.LineBasicMaterial({ color: '#ffe14d' });
      const selOutline = new THREE.LineSegments(selOutlineGeo, selOutlineMat);
      selOutline.visible = false;
      scene.add(selOutline);
      disposables.push(selOutlineGeo, selOutlineMat);

      // Bidirectional Pull Arrows attached to selected block
      const arrowGroup = new THREE.Group();
      const arrowConeGeo = new THREE.ConeGeometry(0.055, 0.14, 12);
      const arrowMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
      });
      const arrowPos = new THREE.Mesh(arrowConeGeo, arrowMat);
      arrowPos.rotation.z = -Math.PI / 2;
      arrowPos.position.set(BLOCK_LENGTH / 2 + 0.13, 0, 0);
      const arrowNeg = new THREE.Mesh(arrowConeGeo, arrowMat);
      arrowNeg.rotation.z = Math.PI / 2;
      arrowNeg.position.set(-(BLOCK_LENGTH / 2 + 0.13), 0, 0);
      arrowGroup.add(arrowPos, arrowNeg);
      arrowGroup.visible = false;
      scene.add(arrowGroup);
      disposables.push(arrowConeGeo, arrowMat);

      // Top-layer Ghost Placement Slot Guides (clickable/tappable 3D slots!)
      const ghostGeo = new THREE.BoxGeometry(BLOCK_LENGTH * 0.98, BLOCK_HEIGHT * 0.94, BLOCK_WIDTH * 0.94);
      const ghostSlots: Array<{ slot: -1 | 0 | 1; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
      for (const s of [-1, 0, 1] as const) {
        const gm = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.28,
          wireframe: false,
        });
        const m = new THREE.Mesh(ghostGeo, gm);
        m.visible = false;
        m.userData = { placementSlot: s };
        scene.add(m);
        ghostSlots.push({ slot: s, mesh: m, mat: gm });
        disposables.push(gm);
      }
      disposables.push(ghostGeo);

      // 7. Intuitive Mobile + Desktop Pointer & Gesture Controls
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const dragPlane = new THREE.Plane();
      const dragHitStart = new THREE.Vector3();
      const dragHitCur = new THREE.Vector3();

      let hoveredBlockId: number | null = null;
      let mode: 'none' | 'orbit' | 'pull' | 'place_drag' | 'pinch' = 'none';
      const activePointers = new Map<number, { x: number; y: number }>();
      let lastOrbitX = 0;
      let lastOrbitY = 0;
      let pinchStartDist = 0;
      let pinchStartRadius = 5.1;
      let pullDragBaseOffset = 0;
      let pullStartedMoved = false;

      const setNdcFromEvent = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerDown = (e: PointerEvent) => {
        renderer.domElement.setPointerCapture(e.pointerId);
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // 2-finger pinch zoom on mobile
        if (activePointers.size === 2) {
          const pts = Array.from(activePointers.values());
          pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchStartRadius = camStateRef.current.radius;
          mode = 'pinch';
          engine.releasePull();
          jengaSound.stopScrapeLoop();
          return;
        }

        // Right-click or middle-click always orbits camera on desktop
        if (e.button === 2 || e.button === 1) {
          mode = 'orbit';
          lastOrbitX = e.clientX;
          lastOrbitY = e.clientY;
          return;
        }

        setNdcFromEvent(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);

        // Phase: 'placing' -> tapping a 3D ghost slot selects it (or tapping active slot drops it!)
        if (canInteractRef.current && engine.phase === 'placing') {
          const visibleGhosts = ghostSlots.filter((g) => g.mesh.visible).map((g) => g.mesh);
          const gHits = raycaster.intersectObjects(visibleGhosts, false);
          if (gHits.length > 0) {
            const slot = gHits[0].object.userData.placementSlot as -1 | 0 | 1;
            if (slot === engine.placementSlot) {
              if (engine.dropPlacedBlock()) {
                jengaSound.playWoodImpact(1.4, false);
              }
            } else {
              engine.setPlacementSlot(slot);
              jengaSound.playBlockSelect();
            }
            return;
          }
          // Otherwise drag to orbit while inspecting top layer
          mode = 'orbit';
          lastOrbitX = e.clientX;
          lastOrbitY = e.clientY;
          return;
        }

        // Phase: 'idle' or 'pulling' -> raycast wooden blocks
        if (canInteractRef.current && (engine.phase === 'idle' || engine.phase === 'pulling')) {
          const hits = raycaster.intersectObjects(blockMeshes, false);
          if (hits.length > 0) {
            const bid = hits[0].object.userData.blockId as number;
            if (engine.isBlockSelectable(bid)) {
              const blk = engine.blocks[bid];
              const alreadySelected = engine.selectedBlockId === bid;
              if (!alreadySelected) {
                engine.selectBlock(bid);
                jengaSound.playBlockSelect();
                nudgeAccumRef.current = 0;
                // Gentle precision auto-zoom toward selected block layer!
                const p = blk.body.translation();
                camStateRef.current.targetY = p.y;
                camStateRef.current.radius = Math.min(camStateRef.current.radius, 3.85);
              }

              // Prepare horizontal drag plane at the selected block's height for intuitive 360° pulling
              const p = blk.body.translation();
              dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p.x, p.y, p.z));
              raycaster.ray.intersectPlane(dragPlane, dragHitStart);

              const ax = engine.getPullAxis();
              pullDragBaseOffset = p.x * ax.x + p.z * ax.z;
              pullStartedMoved = false;
              mode = 'pull';
              jengaSound.startScrapeLoop();
              return;
            }
          }
        }

        // Empty background drag -> smooth 360° orbit!
        mode = 'orbit';
        lastOrbitX = e.clientX;
        lastOrbitY = e.clientY;
      };

      const onPointerMove = (e: PointerEvent) => {
        if (activePointers.has(e.pointerId)) {
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (mode === 'pinch' && activePointers.size === 2) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (pinchStartDist > 10) {
            const scale = pinchStartDist / Math.max(10, dist);
            camStateRef.current.radius = Math.max(2.6, Math.min(9.2, pinchStartRadius * scale));
          }
          return;
        }

        if (mode === 'orbit') {
          const dx = e.clientX - lastOrbitX;
          const dy = e.clientY - lastOrbitY;
          lastOrbitX = e.clientX;
          lastOrbitY = e.clientY;
          camStateRef.current.cinematicCollapse = false;
          camStateRef.current.azimuth -= dx * 0.0068;
          camStateRef.current.polar = Math.max(0.2, Math.min(1.42, camStateRef.current.polar - dy * 0.0058));
          return;
        }

        if (mode === 'pull' && canInteractRef.current && engine.phase === 'pulling') {
          setNdcFromEvent(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, camera);
          if (raycaster.ray.intersectPlane(dragPlane, dragHitCur)) {
            const dx = dragHitCur.x - dragHitStart.x;
            const dz = dragHitCur.z - dragHitStart.z;
            if (Math.hypot(dx, dz) > 0.015) {
              pullStartedMoved = true;
            }
            const ax = engine.getPullAxis();
            const lat = engine.getPullLateralAxis();
            const longDelta = pullDragBaseOffset + (dx * ax.x + dz * ax.z);
            const latDelta = (dx * lat.x + dz * lat.z) * 0.35;
            nudgeAccumRef.current = longDelta;
            engine.setPullCommand(longDelta, latDelta);
          }
          return;
        }

        // Desktop hover highlight preview
        if (mode === 'none' && canInteractRef.current && (engine.phase === 'idle' || engine.phase === 'pulling')) {
          setNdcFromEvent(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, camera);
          const hits = raycaster.intersectObjects(blockMeshes, false);
          if (hits.length > 0) {
            const bid = hits[0].object.userData.blockId as number;
            hoveredBlockId = engine.isBlockSelectable(bid) ? bid : null;
            renderer.domElement.style.cursor = hoveredBlockId !== null ? 'grab' : 'default';
          } else {
            hoveredBlockId = null;
            renderer.domElement.style.cursor = 'default';
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (mode === 'pull') {
          engine.releasePull();
          jengaSound.stopScrapeLoop();
          if (!pullStartedMoved) {
            // Simple tap kept the block selected for precision slider/buttons or follow-up drag
          }
        }
        if (activePointers.size < 2) {
          mode = 'none';
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camStateRef.current.cinematicCollapse = false;
        camStateRef.current.radius = Math.max(
          2.6,
          Math.min(9.2, camStateRef.current.radius + e.deltaY * 0.0038)
        );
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

      // 8. Main 60 FPS Render & Fixed-Step Rapier Physics Loop
      let lastTime = performance.now();
      let lastHudEmit = 0;
      let lastTelemetryEmit = 0;
      let lastCreakTime = 0;

      const animate = (now: number) => {
        if (cancelled) return;
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        // Step local Rapier physics unless we are purely watching a remote online player's drag
        if (!isRemoteTurnRef.current) {
          engine.step(dt);
        }

        // Continuous wood scraping & creak audio modulation
        if (engine.phase === 'pulling' && engine.selectedBlockId !== null) {
          const blk = engine.blocks[engine.selectedBlockId];
          if (blk) {
            const lv = blk.body.linvel();
            const spd = Math.hypot(lv.x, lv.z);
            jengaSound.updateScrapeLoop(spd, engine.pullResistance);
          }
        }
        if (engine.towerWobble > 0.36 && now - lastCreakTime > 950 && engine.phase !== 'collapsed') {
          lastCreakTime = now;
          jengaSound.playTowerCreak(engine.towerWobble);
        }

        // Sync 54 Three.js block meshes to Rapier rigid bodies
        const activeSelId = isRemoteTurnRef.current
          ? remoteSelectedBlockRef.current
          : engine.selectedBlockId;

        for (let i = 0; i < engine.blocks.length; i++) {
          const blk = engine.blocks[i];
          const mesh = blockMeshes[i];
          const p = blk.body.translation();
          const q = blk.body.rotation();
          mesh.position.set(p.x, p.y, p.z);
          mesh.quaternion.set(q.x, q.y, q.z, q.w);

          if (blk.id === activeSelId) {
            mesh.material = highlightMat;
          } else if (blk.id === hoveredBlockId && canInteractRef.current) {
            mesh.material = hoverMat;
          } else {
            mesh.material = woodSet.materials[blk.woodVariant % woodSet.materials.length];
          }
        }

        // Update selection outline & animated pull arrows
        if (activeSelId !== null && engine.phase === 'pulling') {
          const blk = engine.blocks[activeSelId];
          if (blk) {
            const p = blk.body.translation();
            const q = blk.body.rotation();
            selOutline.visible = true;
            selOutline.position.set(p.x, p.y, p.z);
            selOutline.quaternion.set(q.x, q.y, q.z, q.w);

            arrowGroup.visible = !isRemoteTurnRef.current;
            arrowGroup.position.set(p.x, p.y, p.z);
            arrowGroup.quaternion.set(q.x, q.y, q.z, q.w);
            const pulse = 0.04 * Math.sin(now * 0.008);
            arrowPos.position.x = BLOCK_LENGTH / 2 + 0.14 + pulse;
            arrowNeg.position.x = -(BLOCK_LENGTH / 2 + 0.14 + pulse);
          }
        } else {
          selOutline.visible = false;
          arrowGroup.visible = false;
        }

        // Update Top-Layer Ghost Placement Guides during 'placing' phase
        if (engine.phase === 'placing' && canInteractRef.current) {
          const info = getPlacementTargetInfo(engine.topLayer, engine.topLayerSlots);
          const quat = getLayerQuaternion(info.targetLayer);
          for (const g of ghostSlots) {
            const avail = info.availableSlots.includes(g.slot);
            g.mesh.visible = avail;
            if (avail) {
              const rest = getSlotRestPosition(info.targetLayer, g.slot);
              g.mesh.position.set(rest.x, rest.y, rest.z);
              g.mesh.quaternion.set(quat.x, quat.y, quat.z, quat.w);
              const isChosen = g.slot === engine.placementSlot;
              g.mat.color.set(isChosen ? '#ffe14d' : '#38bdf8');
              g.mat.opacity = isChosen ? 0.52 : 0.22;
            }
          }
        } else {
          for (const g of ghostSlots) g.mesh.visible = false;
        }

        // Smooth camera damping + cinematic collapse slow orbit
        const cs = camStateRef.current;
        if (cs.cinematicCollapse) {
          cs.azimuth += dt * 0.34;
        }
        const damp = 1 - Math.exp(-dt * 8.5);
        cs.curAzimuth += (cs.azimuth - cs.curAzimuth) * damp;
        cs.curPolar += (cs.polar - cs.curPolar) * damp;
        cs.curRadius += (cs.radius - cs.curRadius) * damp;
        cs.curTargetY += (cs.targetY - cs.curTargetY) * damp;

        const sinP = Math.sin(cs.curPolar);
        const camX = cs.curRadius * sinP * Math.sin(cs.curAzimuth);
        const camY = cs.curTargetY + cs.curRadius * Math.cos(cs.curPolar);
        const camZ = cs.curRadius * sinP * Math.cos(cs.curAzimuth);
        camera.position.set(camX, Math.max(0.28, camY), camZ);
        camera.lookAt(0, cs.curTargetY, 0);

        renderer.render(scene, camera);

        // Emit HUD telemetry at ~12Hz so React stays silky 60fps
        if (now - lastHudEmit > 85) {
          lastHudEmit = now;
          const info = getPlacementTargetInfo(engine.topLayer, engine.topLayerSlots);
          onHudRef.current({
            phase: engine.phase,
            selectedBlockId: engine.selectedBlockId,
            pullResistance: engine.pullResistance,
            towerWobble: engine.towerWobble,
            placementSlot: engine.placementSlot,
            availableSlots: info.availableSlots,
            topLayer: engine.topLayer,
            maxFloorsReached: engine.maxFloorsReached,
            totalMoves: engine.totalMoves,
          });
        }

        // Broadcast live 20Hz drag telemetry to online peers while actively interacting
        if (
          onTelemetryRef.current &&
          canInteractRef.current &&
          !isRemoteTurnRef.current &&
          (engine.phase === 'pulling' || engine.phase === 'placing' || engine.phase === 'settling') &&
          now - lastTelemetryEmit > 55
        ) {
          lastTelemetryEmit = now;
          onTelemetryRef.current({
            userId: myUserIdRef.current,
            phase: engine.phase,
            selectedBlockId: engine.selectedBlockId,
            placementSlot: engine.placementSlot,
            wobble: engine.towerWobble,
            poses: engine.exportLivePoses(),
            ts: Date.now(),
          });
        }
      };

      setEngineReady(true);
      rafId = window.requestAnimationFrame(animate);

      cleanupScene = () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('wheel', onWheel);
        renderer.domElement.removeEventListener('contextmenu', onContextMenu);
        jengaSound.stopScrapeLoop();
        nameplateSprites.forEach((sp) => {
          sp.material.map?.dispose();
          sp.material.dispose();
        });
        disposables.forEach((d) => d.dispose());
        envMap.dispose();
        engine.dispose();
        engineRef.current = null;
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    });

    return () => {
      cancelled = true;
      cleanupScene?.();
    };
  }, [quality, seed]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        touchAction: 'none',
        userSelect: 'none',
        overflow: 'hidden',
      }}
    >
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
      {!engineReady && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#191f2d',
            color: '#ffe14d',
            fontWeight: 800,
            fontSize: '0.95rem',
            pointerEvents: 'none',
            zIndex: 5,
          }}
        >
          🪵 3D Jenga Fizik Motoru Yükleniyor...
        </div>
      )}
    </div>
  );
});
