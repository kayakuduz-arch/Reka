import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import {
  getBowlingBallSpec,
  getHallThemeSpec,
  type BowlingHallThemeSpec,
} from './bowlingCatalog';
import {
  BALL_RADIUS,
  GUTTER_CENTER_X,
  GUTTER_WIDTH,
  LANE_LENGTH,
  LANE_WIDTH,
  PIN_DECK_BACK_Z,
  PIN_HEIGHT,
  PIN_REST_POSITIONS,
  predictAimCurve,
  type SimulatedThrowTimeline,
} from './bowlingPhysics';
import { bowlingSound } from './bowlingSoundEngine';
import {
  buildBowlingEnvMap,
  getApproachWoodPBR,
  getBowlingBallPBR,
  getBowlingPinTexture,
  getLaneWoodPBR,
  getWallTilePBR,
  renderOverheadMonitorCanvas,
} from './BowlingTextures';
import type {
  BowlingBallId,
  BowlingCameraMode,
  BowlingGraphicsQuality,
  BowlingHallThemeId,
  BowlingStrikeEffectId,
  BowlingTrailEffectId,
} from './types';

export interface BowlingScene3DHandle {
  /** Önceden hesaplanmış deterministik atışı 3B sahnede oynatır ve bitince resolve eder */
  playThrowAnimation: (
    timeline: SimulatedThrowTimeline,
    ballId: BowlingBallId,
    trailId: BowlingTrailEffectId,
    strikeEffectId: BowlingStrikeEffectId
  ) => Promise<void>;
  /** Pinsetter süpürme + ayakta kalan/yeni 10 lobutu dizme animasyonu */
  runPinsetterReset: (nextStandingMask: number) => Promise<void>;
  /** Lobutları anında belirli maskeye kurar (sayfa ilk açılışında veya yeniden bağlanmada) */
  setStandingPinsImmediate: (standingMask: number) => void;
  /** Üst 3D skor monitörünü günceller */
  updateMonitor: (info: {
    playerName: string;
    frameNumber: number;
    totalFrames: number;
    score: number;
    banner: string | null;
  }) => void;
}

export interface BowlingScene3DProps {
  hallTheme: BowlingHallThemeId;
  quality: BowlingGraphicsQuality;
  cameraMode: BowlingCameraMode;
  activeBallId: BowlingBallId;
  canAimAndThrow: boolean;
  aimStartX: number;
  aimAngle: number;
  aimPower: number;
  aimSpin: number;
  onAimChange?: (next: { startX?: number; aimAngle?: number; power?: number }) => void;
  onGestureThrow?: (shot: { startX: number; aimAngle: number; power: number }) => void;
}

/**
 * Resmi 10-Pin Bowling Lobutu 3B Profili (Ref Görsel 3 — yüksek poligonlu LatheGeometry)
 */
function buildPinGeometry(radialSegments = 24): THREE.LatheGeometry {
  // Resmi oranlar: Toplam yükseklik = 0.381m, göbek yarıçapı = 0.0605m, boyun = 0.0228m, kafa = 0.0324m
  const pts: Array<[number, number]> = [
    [0.0, 0.0],
    [0.0285, 0.0],
    [0.031, 0.015],
    [0.044, 0.055],
    [0.056, 0.095],
    [0.0605, 0.125], // Göbek tepe noktası
    [0.058, 0.155],
    [0.049, 0.195],
    [0.036, 0.235],
    [0.0245, 0.272], // Boyun en ince kısım (çift kırmızı şerit burada!)
    [0.0235, 0.295],
    [0.0275, 0.318],
    [0.0324, 0.342], // Kafa genişliği
    [0.029, 0.364],
    [0.017, 0.377],
    [0.0, PIN_HEIGHT],
  ];
  const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

function getCameraTargetForMode(
  mode: BowlingCameraMode,
  ballPos: THREE.Vector3,
  isThrowing: boolean,
  isStrikeCinematic: boolean
): { pos: THREE.Vector3; look: THREE.Vector3 } {
  if (isStrikeCinematic) {
    return {
      pos: new THREE.Vector3(1.15, 1.02, -LANE_LENGTH + 2.35),
      look: new THREE.Vector3(0, 0.24, -LANE_LENGTH - 0.45),
    };
  }

  switch (mode) {
    case 'closeup':
      return {
        pos: new THREE.Vector3(ballPos.x + 0.32, 0.48, ballPos.z + 0.68),
        look: new THREE.Vector3(ballPos.x, BALL_RADIUS, ballPos.z - 0.12),
      };
    case 'pins':
      return {
        pos: new THREE.Vector3(0.72, 0.95, -LANE_LENGTH + 2.65),
        look: new THREE.Vector3(0, 0.2, -LANE_LENGTH - 0.45),
      };
    case 'overview':
      return {
        pos: new THREE.Vector3(0, 4.6, 5.1),
        look: new THREE.Vector3(0, 0.4, -12.5),
      };
    case 'cinematic':
      if (isThrowing && ballPos.z < -8) {
        return {
          pos: new THREE.Vector3(1.22, 0.95, Math.max(-LANE_LENGTH + 2.4, ballPos.z + 2.2)),
          look: new THREE.Vector3(ballPos.x * 0.4, 0.22, -LANE_LENGTH - 0.3),
        };
      }
      return {
        pos: new THREE.Vector3(ballPos.x * 0.55 - 0.38, 1.38, 2.75),
        look: new THREE.Vector3(ballPos.x * 0.3, 0.35, -13.5),
      };
    case 'follow':
      if (isThrowing) {
        const followZ = Math.max(-LANE_LENGTH + 2.8, ballPos.z + 2.45);
        return {
          pos: new THREE.Vector3(ballPos.x * 0.55, 1.05, followZ),
          look: new THREE.Vector3(ballPos.x * 0.4, 0.18, Math.min(ballPos.z - 4.5, -LANE_LENGTH - 0.3)),
        };
      }
      return {
        pos: new THREE.Vector3(ballPos.x * 0.5, 1.32, 2.35),
        look: new THREE.Vector3(ballPos.x * 0.35, 0.25, -14.0),
      };
    case 'player':
    default:
      if (isThrowing) {
        const followZ = Math.max(-LANE_LENGTH + 3.1, ballPos.z + 2.65);
        return {
          pos: new THREE.Vector3(ballPos.x * 0.5, 1.18, followZ),
          look: new THREE.Vector3(ballPos.x * 0.35, 0.22, Math.min(ballPos.z - 5.2, -LANE_LENGTH - 0.4)),
        };
      }
      return {
        pos: new THREE.Vector3(ballPos.x * 0.55, 1.34, 2.48),
        look: new THREE.Vector3(ballPos.x * 0.3, 0.24, -14.5),
      };
  }
}

export const BowlingScene3D = forwardRef<BowlingScene3DHandle, BowlingScene3DProps>(
  function BowlingScene3D(
    {
      hallTheme,
      quality,
      cameraMode,
      activeBallId,
      canAimAndThrow,
      aimStartX,
      aimAngle,
      aimPower,
      aimSpin,
      onAimChange,
      onGestureThrow,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    // Live mutable state accessed inside 60fps RAF loop
    const stateRef = useRef({
      cameraMode,
      canAimAndThrow,
      aimStartX,
      aimAngle,
      aimPower,
      aimSpin,
      activeBallId,
    });
    stateRef.current = {
      cameraMode,
      canAimAndThrow,
      aimStartX,
      aimAngle,
      aimPower,
      aimSpin,
      activeBallId,
    };

    const onAimChangeRef = useRef(onAimChange);
    onAimChangeRef.current = onAimChange;
    const onGestureThrowRef = useRef(onGestureThrow);
    onGestureThrowRef.current = onGestureThrow;

    // Scene internals exposed to imperative handle
    const sceneApiRef = useRef<{
      playThrow: BowlingScene3DHandle['playThrowAnimation'];
      resetPins: BowlingScene3DHandle['runPinsetterReset'];
      setPinsImmediate: BowlingScene3DHandle['setStandingPinsImmediate'];
      updateMonitor: BowlingScene3DHandle['updateMonitor'];
      applyBallSkin: (ballId: BowlingBallId) => void;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        playThrowAnimation: (timeline, ballId, trailId, strikeEffectId) =>
          sceneApiRef.current
            ? sceneApiRef.current.playThrow(timeline, ballId, trailId, strikeEffectId)
            : Promise.resolve(),
        runPinsetterReset: (mask) =>
          sceneApiRef.current ? sceneApiRef.current.resetPins(mask) : Promise.resolve(),
        setStandingPinsImmediate: (mask) => sceneApiRef.current?.setPinsImmediate(mask),
        updateMonitor: (info) => sceneApiRef.current?.updateMonitor(info),
      }),
      []
    );

    // Update ball material live when player switches ball in cosmetics or turn changes
    useEffect(() => {
      sceneApiRef.current?.applyBallSkin(activeBallId);
    }, [activeBallId]);

    // Build / Rebuild 3D Bowling Hall when theme or quality changes
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const theme: BowlingHallThemeSpec = getHallThemeSpec(hallTheme);
      const disposables: Array<{ dispose: () => void }> = [];

      const prCap =
        quality === 'low' ? 0.85 : quality === 'medium' ? 1.05 : quality === 'high' ? 1.25 : 1.5;

      const renderer = new THREE.WebGLRenderer({
        antialias: quality === 'high' || quality === 'ultra',
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, prCap));
      renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || 480);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = theme.isDarkUv ? 1.24 : 1.16;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      if (quality === 'high' || quality === 'ultra') {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
      }
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(theme.bgHex);
      scene.fog = new THREE.FogExp2(theme.fogHex, theme.fogDensity);

      const envTex = buildBowlingEnvMap(renderer, theme);
      scene.environment = envTex;
      disposables.push(envTex);

      const camera = new THREE.PerspectiveCamera(
        52,
        (container.clientWidth || 16) / Math.max(1, container.clientHeight || 9),
        0.08,
        85
      );
      camera.position.set(0, 1.34, 2.48);
      camera.lookAt(0, 0.24, -14.5);

      // =======================================================================
      // 1. FİZİK TABANLI AYDINLATMA (Tavan, Pist ve Lobut Spotları)
      // =======================================================================
      const hemi = new THREE.HemisphereLight(
        new THREE.Color(theme.ambientHex),
        new THREE.Color(theme.woodDark),
        theme.ambientIntensity
      );
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(
        new THREE.Color(theme.ceilingLightPrimary),
        theme.isDarkUv ? 1.15 : 1.45
      );
      keyLight.position.set(2.8, 6.2, 4.5);
      if (quality === 'high' || quality === 'ultra') {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 36;
        keyLight.shadow.camera.left = -4.5;
        keyLight.shadow.camera.right = 4.5;
        keyLight.shadow.camera.top = 24;
        keyLight.shadow.camera.bottom = -4;
      }
      scene.add(keyLight);

      // Lobutların üzerinde parlak profesyonel spot ışığı (Ref Görsel 1!)
      const pinSpot = new THREE.SpotLight(
        new THREE.Color(theme.pinSpotlightHex),
        4.2,
        14,
        0.62,
        0.55,
        1.2
      );
      pinSpot.position.set(0, 3.6, -LANE_LENGTH + 1.4);
      pinSpot.target.position.set(0, 0.2, -LANE_LENGTH - 0.5);
      scene.add(pinSpot, pinSpot.target);

      // Orta pist vurgu ışığı
      const midPoint = new THREE.PointLight(
        new THREE.Color(theme.ceilingLightSecondary),
        1.8,
        18,
        1.4
      );
      midPoint.position.set(0, 3.2, -9.0);
      scene.add(midPoint);

      // =======================================================================
      // 2. 3 YAN YANA BOWLING PİSTİ, KANALLAR, KİCKBACK DUVARLAR VE SALON MİMARİSİ
      // =======================================================================
      const laneWoodPBR = getLaneWoodPBR(theme);
      const approachPBR = getApproachWoodPBR(theme);
      const wallTilePBR = getWallTilePBR(theme);

      const laneMat = new THREE.MeshPhysicalMaterial({
        map: laneWoodPBR.map,
        bumpMap: laneWoodPBR.bumpMap,
        bumpScale: 0.004,
        roughnessMap: laneWoodPBR.roughnessMap,
        roughness: theme.laneRoughness,
        metalness: 0.08,
        clearcoat: theme.laneClearcoat,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.45,
      });

      const approachMat = new THREE.MeshPhysicalMaterial({
        map: approachPBR.map,
        bumpMap: approachPBR.bumpMap,
        bumpScale: 0.006,
        roughness: 0.24,
        metalness: 0.05,
        clearcoat: 0.65,
        envMapIntensity: 1.0,
      });

      const gutterMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.gutterHex),
        roughness: 0.26,
        metalness: 0.62,
      });

      const dividerMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.35,
        metalness: 0.65,
      });

      const chromeMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.92,
        roughness: 0.14,
      });

      const pinHoodMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.pinHoodHex),
        roughness: 0.38,
        metalness: 0.42,
      });

      const pinMat = new THREE.MeshPhysicalMaterial({
        map: getBowlingPinTexture(theme),
        color: 0xffffff,
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 0.95,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.25,
      });

      disposables.push(laneMat, approachMat, gutterMat, dividerMat, chromeMat, pinHoodMat, pinMat);

      const laneSpanLen = LANE_LENGTH + 1.85; // Foul line (0) -> Back of pin deck (-20.14)
      const laneGeo = new THREE.PlaneGeometry(LANE_WIDTH, laneSpanLen);
      laneGeo.rotateX(-Math.PI / 2);
      const gutterGeo = new THREE.CylinderGeometry(
        GUTTER_WIDTH * 0.52,
        GUTTER_WIDTH * 0.52,
        laneSpanLen,
        14,
        1,
        true,
        0,
        Math.PI
      );
      gutterGeo.rotateX(Math.PI / 2);
      gutterGeo.rotateZ(Math.PI);

      const pinGeo = buildPinGeometry(quality === 'low' ? 14 : 24);
      disposables.push(laneGeo, gutterGeo, pinGeo);

      const laneOffsetsX = [-2.22, 0, 2.22]; // 3 yan yana tam pist!
      const activePinMeshes: THREE.Mesh[] = [];

      // Canlı üst 3D skor monitörü (Merkez pist için dinamik canvas)
      const monitorCanvas = document.createElement('canvas');
      monitorCanvas.width = 512;
      monitorCanvas.height = 160;
      renderOverheadMonitorCanvas(monitorCanvas, theme, {
        laneLabel: 'PİST 02 · REKA BOWLING',
        playerName: 'HAZIR',
        frameNumber: 1,
        totalFrames: 10,
        score: 0,
        banner: null,
      });
      const monitorTex = new THREE.CanvasTexture(monitorCanvas);
      monitorTex.colorSpace = THREE.SRGBColorSpace;
      const monitorMat = new THREE.MeshBasicMaterial({ map: monitorTex });
      disposables.push(monitorTex, monitorMat);

      // Pinsetter süpürücü kolu (sadece aktif merkez pistte animasyonlu!)
      let sweeperBar: THREE.Mesh | null = null;

      for (let li = 0; li < laneOffsetsX.length; li++) {
        const lx = laneOffsetsX[li];
        const isCenter = li === 1;

        // Cilalı ahşap pist yüzeyi
        const laneMesh = new THREE.Mesh(laneGeo, laneMat);
        laneMesh.position.set(lx, 0, -laneSpanLen * 0.5);
        laneMesh.receiveShadow = true;
        scene.add(laneMesh);

        // Sol ve sağ yarım-silindir oluklu kanallar (gutters)
        for (const side of [-1, 1]) {
          const gutter = new THREE.Mesh(gutterGeo, gutterMat);
          gutter.position.set(lx + side * GUTTER_CENTER_X, -0.01, -laneSpanLen * 0.5);
          scene.add(gutter);

          // Kanal dış kenarı parlak krom/neon çıta
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(0.06, 0.06, laneSpanLen),
            theme.isDarkUv
              ? new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.ceilingLightSecondary) })
              : chromeMat
          );
          rail.position.set(lx + side * (GUTTER_CENTER_X + GUTTER_WIDTH * 0.52), 0.02, -laneSpanLen * 0.5);
          scene.add(rail);
        }

        // Arka Pinsetter Kabini / Maskeleme Panosu + Arka Perde + Üst Skor Ekranı
        const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.35, 1.2), pinHoodMat);
        hood.position.set(lx, 1.48, PIN_DECK_BACK_Z + 0.35);
        scene.add(hood);

        // Arka siyah darbe emici perde (pit backdrop)
        const backCurtain = new THREE.Mesh(
          new THREE.BoxGeometry(1.74, 0.85, 0.14),
          new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.9 })
        );
        backCurtain.position.set(lx, 0.38, PIN_DECK_BACK_Z - 0.12);
        scene.add(backCurtain);

        // Yan kickback çarpma duvarları
        for (const side of [-1, 1]) {
          const kick = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 2.2), dividerMat);
          kick.position.set(lx + side * (GUTTER_CENTER_X + GUTTER_WIDTH * 0.48), 0.36, -LANE_LENGTH - 0.85);
          scene.add(kick);
        }

        // Pinsetter üst aydınlatma şeridi + 3D Skor Ekranı
        const hoodLightStrip = new THREE.Mesh(
          new THREE.BoxGeometry(1.52, 0.05, 0.08),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.pinSpotlightHex) })
        );
        hoodLightStrip.position.set(lx, 0.82, PIN_DECK_BACK_Z + 0.96);
        scene.add(hoodLightStrip);

        const screenMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(1.58, 0.52),
          isCenter
            ? monitorMat
            : new THREE.MeshBasicMaterial({
                color: new THREE.Color(theme.wallBaseHex),
              })
        );
        screenMesh.position.set(lx, 1.52, PIN_DECK_BACK_Z + 0.96);
        scene.add(screenMesh);

        // Her pistte 10 lobut (merkez pist fiziksel + etkileşimli; yan pistler dekoratif canlılık!)
        for (let pIdx = 0; pIdx < PIN_REST_POSITIONS.length; pIdx++) {
          const rp = PIN_REST_POSITIONS[pIdx];
          const pin = new THREE.Mesh(pinGeo, pinMat);
          pin.position.set(lx + rp.x, 0, rp.z);
          if (isCenter) {
            pin.castShadow = true;
            pin.receiveShadow = true;
            activePinMeshes.push(pin);
          }
          scene.add(pin);
        }

        if (isCenter) {
          sweeperBar = new THREE.Mesh(
            new THREE.BoxGeometry(LANE_WIDTH + 0.18, 0.11, 0.09),
            new THREE.MeshStandardMaterial({
              color: 0x0f172a,
              emissive: new THREE.Color(theme.ceilingLightPrimary),
              emissiveIntensity: 0.35,
              metalness: 0.75,
              roughness: 0.25,
            })
          );
          sweeperBar.position.set(0, 0.85, -LANE_LENGTH + 0.55);
          scene.add(sweeperBar);
        }
      }

      // Pistler arası yükseltilmiş bölme ve otomatik Top Dönüş Ünitesi (Ball Return — Ref Görsel 1!)
      for (const rx of [-1.11, 1.11]) {
        // Pistler arası kapak şeridi
        const sep = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, laneSpanLen), dividerMat);
        sep.position.set(rx, -0.02, -laneSpanLen * 0.5);
        scene.add(sep);

        // Top dönüş kapağı (Ball return hood) — faul çizgisi gerisinde
        const returnHood = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.44, 1.35),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(theme.pinHoodHex),
            metalness: 0.65,
            roughness: 0.22,
          })
        );
        returnHood.position.set(rx, 0.22, 0.85);
        scene.add(returnHood);

        // Krom top rafı rayları + 4 renkli yedek bowling topu
        const rackTray = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 1.1), chromeMat);
        rackTray.position.set(rx, 0.46, 1.05);
        scene.add(rackTray);

        const spareColors = ['#ef4444', '#3b82f6', '#a855f7', '#f59e0b'];
        const spareGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.96, 16, 12);
        disposables.push(spareGeo);
        spareColors.forEach((hex, idx) => {
          const spBall = new THREE.Mesh(
            spareGeo,
            new THREE.MeshPhysicalMaterial({
              color: new THREE.Color(hex),
              roughness: 0.08,
              metalness: 0.3,
              clearcoat: 1,
            })
          );
          spBall.position.set(rx, 0.48 + BALL_RADIUS, 0.68 + idx * 0.24);
          scene.add(spBall);
        });
      }

      // Yaklaşma ahşap alanı (Approach Zone: z = 0 .. +3.2m) + Lounge halı alanı (z = +3.2 .. +6.5m)
      const approachFloor = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 3.4), approachMat);
      approachFloor.rotation.x = -Math.PI / 2;
      approachFloor.position.set(0, -0.002, 1.7);
      approachFloor.receiveShadow = true;
      scene.add(approachFloor);

      const loungeFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(9.2, 4.2),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(theme.carpetHex),
          roughness: 0.92,
        })
      );
      loungeFloor.rotation.x = -Math.PI / 2;
      loungeFloor.position.set(0, -0.003, 5.4);
      scene.add(loungeFloor);

      // Lounge Oturma Alanı: Şık Kanepeler, Yastıklar ve Sehpalar (Ref Görsel 1!)
      const sofaMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.sofaHex),
        roughness: 0.78,
      });
      const pillowMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.pillowHex),
        roughness: 0.85,
      });
      const tableMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.woodMid),
        roughness: 0.35,
        metalness: 0.15,
      });
      disposables.push(sofaMat, pillowMat, tableMat);

      for (const sx of [-2.4, 2.4]) {
        const sofaGroup = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.38, 0.78), sofaMat);
        seat.position.set(0, 0.24, 0);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 0.18), sofaMat);
        back.position.set(0, 0.56, 0.32);
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.16), pillowMat);
        pillow.position.set(sx < 0 ? -0.45 : 0.45, 0.56, 0.14);
        pillow.rotation.z = sx < 0 ? 0.18 : -0.18;
        sofaGroup.add(seat, back, pillow);
        sofaGroup.position.set(sx, 0, 4.35);
        sofaGroup.rotation.y = sx < 0 ? 0.22 : -0.22;
        scene.add(sofaGroup);
      }

      // Orta sehpa & içecek bardakları
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 20), tableMat);
      tableTop.position.set(0, 0.46, 4.35);
      const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 0.45, 12), chromeMat);
      tableLeg.position.set(0, 0.22, 4.35);
      scene.add(tableTop, tableLeg);

      // Dekoratif Yan Duvarlar (Işıklı Karo + Ahşap Pilaster Kolonlar + Neon Tabelalar — Ref Görsel 1!)
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTilePBR.map,
        bumpMap: wallTilePBR.bumpMap,
        bumpScale: 0.03,
        roughness: 0.58,
      });
      const ceilingMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.ceilingBaseHex),
        roughness: 0.72,
      });
      const neonPrimaryMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(theme.ceilingLightPrimary),
      });
      const neonSecondaryMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(theme.ceilingLightSecondary),
      });
      disposables.push(wallMat, ceilingMat, neonPrimaryMat, neonSecondaryMat);

      const hallLen = 28.5;
      const hallW = 8.4;
      const hallH = 4.2;

      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(hallLen, hallH), wallMat);
        wall.position.set(side * (hallW * 0.5), hallH * 0.5, -7.2);
        wall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(wall);

        // Duvar boyunca dikey ahşap/metal kolonlar + ışıklı niş rafları
        for (let z = 3.5; z >= -19.5; z -= 3.2) {
          const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.22, hallH, 0.28), dividerMat);
          pilaster.position.set(side * (hallW * 0.5 - 0.1), hallH * 0.5, z);
          scene.add(pilaster);

          const wallStrip = new THREE.Mesh(
            new THREE.BoxGeometry(0.05, 0.06, 2.5),
            z % 6.4 === 0 ? neonPrimaryMat : neonSecondaryMat
          );
          wallStrip.position.set(side * (hallW * 0.5 - 0.06), 2.55, z - 1.6);
          scene.add(wallStrip);
        }
      }

      // Arka duvar (pinsetter arkası) & tavan
      const backWall = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallH), ceilingMat);
      backWall.position.set(0, hallH * 0.5, PIN_DECK_BACK_Z - 0.3);
      scene.add(backWall);

      const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallLen), ceilingMat);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.set(0, hallH, -7.2);
      scene.add(ceiling);

      // Tavan Boyunca Perspektif Altın / Neon LED Işık Şeritleri (Ref Görsel 1'in İkonik İmzası!)
      const stripXs = [-3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2];
      stripXs.forEach((sx, idx) => {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, 0.04, hallLen - 2),
          idx % 2 === 0 ? neonPrimaryMat : neonSecondaryMat
        );
        strip.position.set(sx, hallH - 0.04, -7.4);
        scene.add(strip);
      });

      // Space temasına özel tavan yıldızları
      if (hallTheme === 'space') {
        const starPts: number[] = [];
        for (let i = 0; i < 240; i++) {
          starPts.push((Math.random() - 0.5) * 8, hallH - 0.12, -20 + Math.random() * 25);
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPts, 3));
        const stars = new THREE.Points(
          starGeo,
          new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.06 })
        );
        disposables.push(starGeo);
        scene.add(stars);
      }

      // =======================================================================
      // 3. AKTİF BOWLING TOPU (Yüksek Poligon + Clearcoat + 3 Parmak Deliği)
      // =======================================================================
      const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, quality === 'low' ? 24 : 36, 28);
      const ballMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.4,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.85,
      });
      disposables.push(ballGeo, ballMat);

      const ballMesh = new THREE.Mesh(ballGeo, ballMat);
      ballMesh.castShadow = true;
      ballMesh.position.set(0, BALL_RADIUS, 0.35);
      scene.add(ballMesh);

      const applyBallSkin = (ballId: BowlingBallId) => {
        const spec = getBowlingBallSpec(ballId);
        const pbr = getBowlingBallPBR(spec);
        ballMat.map = pbr.map;
        ballMat.bumpMap = pbr.bumpMap ?? null;
        ballMat.bumpScale = 0.008;
        ballMat.metalness = spec.metalness;
        ballMat.roughness = spec.roughness;
        ballMat.clearcoat = spec.clearcoat;
        if (spec.emissiveHex) {
          ballMat.emissive.set(spec.emissiveHex);
          ballMat.emissiveIntensity = spec.emissiveIntensity ?? 0.35;
        } else {
          ballMat.emissive.setHex(0x000000);
          ballMat.emissiveIntensity = 0;
        }
        ballMat.needsUpdate = true;
      };
      applyBallSkin(stateRef.current.activeBallId);

      // =======================================================================
      // 4. CANLI 3D TAHMİNİ HEDEF & FALSO KILAVUZU (Atış Öncesi Pist Üzerinde)
      // =======================================================================
      const aimDotsCount = 26;
      const aimDotGeo = new THREE.CircleGeometry(0.028, 12);
      aimDotGeo.rotateX(-Math.PI / 2);
      const aimDotMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#38bdf8'),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      disposables.push(aimDotGeo, aimDotMat);
      const aimDotsGroup = new THREE.Group();
      const aimDots: THREE.Mesh[] = [];
      for (let i = 0; i < aimDotsCount; i++) {
        const dot = new THREE.Mesh(aimDotGeo, aimDotMat);
        dot.position.y = 0.006;
        const scale = 1.0 - (i / aimDotsCount) * 0.42;
        dot.scale.set(scale, 1, scale);
        aimDotsGroup.add(dot);
        aimDots.push(dot);
      }
      scene.add(aimDotsGroup);

      // =======================================================================
      // 5. TOP İZİ (TRAIL) & STRIKE KONFETİ PARÇACIK SİSTEMİ
      // =======================================================================
      const trailMax = 36;
      const trailPositions = new Float32Array(trailMax * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      const trailMat = new THREE.PointsMaterial({
        color: 0x38bdf8,
        size: 0.09,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const trailPoints = new THREE.Points(trailGeo, trailMat);
      trailPoints.visible = false;
      scene.add(trailPoints);
      disposables.push(trailGeo, trailMat);

      const burstCount = quality === 'low' ? 60 : 140;
      const burstPositions = new Float32Array(burstCount * 3);
      const burstVel: Array<{ vx: number; vy: number; vz: number }> = [];
      for (let i = 0; i < burstCount; i++) burstVel.push({ vx: 0, vy: 0, vz: 0 });
      const burstGeo = new THREE.BufferGeometry();
      burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
      const burstMat = new THREE.PointsMaterial({
        color: 0xfacc15,
        size: 0.14,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const burstPoints = new THREE.Points(burstGeo, burstMat);
      scene.add(burstPoints);
      disposables.push(burstGeo, burstMat);

      let burstTimer = 0;
      const triggerBurst = (effectId: BowlingStrikeEffectId, isSpare = false) => {
        burstTimer = 1.6;
        burstMat.color.setHex(
          isSpare
            ? 0x38bdf8
            : effectId === 'gold_burst'
              ? 0xfacc15
              : effectId === 'neon_shockwave'
                ? 0x22d3ee
                : effectId === 'fireworks'
                  ? 0xf43f5e
                  : 0x60a5fa
        );
        burstMat.opacity = 1;
        for (let i = 0; i < burstCount; i++) {
          burstPositions[i * 3] = (Math.random() - 0.5) * 0.55;
          burstPositions[i * 3 + 1] = 0.22 + Math.random() * 0.35;
          burstPositions[i * 3 + 2] = -LANE_LENGTH - 0.35 + (Math.random() - 0.5) * 0.45;
          const a = Math.random() * Math.PI * 2;
          const spd = 1.4 + Math.random() * 3.8;
          burstVel[i] = {
            vx: Math.cos(a) * spd,
            vy: 2.2 + Math.random() * 4.2,
            vz: Math.sin(a) * spd,
          };
        }
        burstGeo.attributes.position.needsUpdate = true;
      };

      // =======================================================================
      // 6. ANİMASYON YÖNETİCİSİ (Atış Oynatma + Pinsetter Süpürme)
      // =======================================================================
      let activeTimeline: SimulatedThrowTimeline | null = null;
      let throwElapsed = 0;
      let nextSoundIdx = 0;
      let activeTrailId: BowlingTrailEffectId = 'sparkle';
      let activeStrikeEffectId: BowlingStrikeEffectId = 'confetti';
      let strikeBurstFired = false;
      let throwResolve: (() => void) | null = null;

      let pinsetterAnim: {
        elapsed: number;
        duration: number;
        nextMask: number;
        applied: boolean;
        resolve: () => void;
      } | null = null;

      const setPinsImmediate = (mask: number) => {
        for (let i = 0; i < activePinMeshes.length; i++) {
          const pin = activePinMeshes[i];
          const standing = (mask & (1 << i)) !== 0;
          pin.visible = standing;
          pin.position.set(PIN_REST_POSITIONS[i].x, 0, PIN_REST_POSITIONS[i].z);
          pin.rotation.set(0, 0, 0);
        }
      };

      const playThrow: BowlingScene3DHandle['playThrowAnimation'] = (
        timeline,
        ballId,
        trailId,
        strikeEffectId
      ) => {
        applyBallSkin(ballId);
        activeTimeline = timeline;
        throwElapsed = 0;
        nextSoundIdx = 0;
        activeTrailId = trailId;
        activeStrikeEffectId = strikeEffectId;
        strikeBurstFired = false;

        // Top izi rengi
        if (trailId !== 'none') {
          trailMat.color.setHex(
            trailId === 'flame'
              ? 0xf97316
              : trailId === 'neon_ribbon'
                ? 0xec4899
                : trailId === 'cosmic'
                  ? 0xa855f7
                  : 0x38bdf8
          );
          trailPoints.visible = true;
          for (let i = 0; i < trailMax; i++) {
            trailPositions[i * 3] = timeline.result.params.startX;
            trailPositions[i * 3 + 1] = BALL_RADIUS;
            trailPositions[i * 3 + 2] = 0.35;
          }
          trailGeo.attributes.position.needsUpdate = true;
        } else {
          trailPoints.visible = false;
        }

        bowlingSound.playThrowRelease();
        bowlingSound.startRollingLoop();

        return new Promise<void>((resolve) => {
          throwResolve = resolve;
        });
      };

      const resetPins: BowlingScene3DHandle['runPinsetterReset'] = (nextMask) => {
        bowlingSound.playPinsetterSweep();
        return new Promise<void>((resolve) => {
          pinsetterAnim = {
            elapsed: 0,
            duration: 1.05,
            nextMask,
            applied: false,
            resolve,
          };
        });
      };

      const updateMonitor: BowlingScene3DHandle['updateMonitor'] = (info) => {
        renderOverheadMonitorCanvas(monitorCanvas, theme, {
          laneLabel: 'PİST 02 · REKA BOWLING',
          ...info,
        });
        monitorTex.needsUpdate = true;
      };

      sceneApiRef.current = {
        playThrow,
        resetPins,
        setPinsImmediate,
        updateMonitor,
        applyBallSkin,
      };

      // =======================================================================
      // 7. DOĞRUDAN DOKUNMATİK & FARE ATIŞ KONTROLÜ (Çek & Fırlat!)
      // =======================================================================
      let dragActive = false;
      let dragStartClientX = 0;
      let dragStartClientY = 0;
      let dragBaseStartX = 0;
      let dragBaseAngle = 0;
      let dragPeakPullY = 0;

      const dom = renderer.domElement;
      dom.style.touchAction = 'none';

      const onPointerDown = (e: PointerEvent) => {
        if (!stateRef.current.canAimAndThrow || activeTimeline || pinsetterAnim) return;
        dragActive = true;
        dragStartClientX = e.clientX;
        dragStartClientY = e.clientY;
        dragBaseStartX = stateRef.current.aimStartX;
        dragBaseAngle = stateRef.current.aimAngle;
        dragPeakPullY = 0;
        try {
          dom.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!dragActive || !stateRef.current.canAimAndThrow) return;
        const dx = e.clientX - dragStartClientX;
        const dy = e.clientY - dragStartClientY; // + aşağı çekme (güç biriktirme), - yukarı fırlatma

        if (dy > dragPeakPullY) dragPeakPullY = dy;

        const nextStartX = Math.max(-0.42, Math.min(0.42, dragBaseStartX + dx * 0.0022));
        const nextAngle = Math.max(-0.15, Math.min(0.15, dragBaseAngle + dx * 0.00038));

        if (dy > 14) {
          const chargedPower = Math.max(0.38, Math.min(1.0, 0.38 + (dy / 165) * 0.62));
          onAimChangeRef.current?.({
            startX: nextStartX,
            aimAngle: nextAngle,
            power: chargedPower,
          });
        } else {
          onAimChangeRef.current?.({
            startX: nextStartX,
            aimAngle: nextAngle,
          });
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!dragActive) return;
        dragActive = false;
        const dy = e.clientY - dragStartClientY;
        const flickUpDist = dragPeakPullY - dy;

        // Geriye çekip ileri fırlattıysa veya yukarı sert sürüklediyse atışı başlat!
        if (
          stateRef.current.canAimAndThrow &&
          (dragPeakPullY > 28 || dy < -48) &&
          (flickUpDist > 22 || dy < -48)
        ) {
          const computedPower = Math.max(
            0.42,
            Math.min(1.0, Math.max(stateRef.current.aimPower, 0.44 + Math.abs(flickUpDist) / 190))
          );
          onGestureThrowRef.current?.({
            startX: stateRef.current.aimStartX,
            aimAngle: stateRef.current.aimAngle,
            power: computedPower,
          });
        }
      };

      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      dom.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointercancel', onPointerUp);

      // Resize observer
      const onResize = () => {
        if (!container) return;
        const w = container.clientWidth || window.innerWidth;
        const h = Math.max(200, container.clientHeight || 420);
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      // =======================================================================
      // 8. 60 FPS RENDER & ANİMASYON DÖNGÜSÜ
      // =======================================================================
      let rafId = 0;
      let lastMs = performance.now();
      const camCurrentPos = camera.position.clone();
      const camCurrentLook = new THREE.Vector3(0, 0.24, -14.5);

      const animate = (nowMs: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
        lastMs = nowMs;

        const st = stateRef.current;
        let isStrikeCinematic = false;

        if (activeTimeline) {
          // Strike çarpışma anında dramatik hafif slow-motion sinematik geçiş!
          const impT = activeTimeline.firstImpactTimeSec;
          const inStrikeMoment =
            activeTimeline.result.wasStrike &&
            impT !== null &&
            throwElapsed >= impT - 0.22 &&
            throwElapsed <= impT + 0.85;
          isStrikeCinematic = inStrikeMoment;
          const timeScale = inStrikeMoment ? 0.62 : 1.0;

          throwElapsed += dt * timeScale;

          // Ses olaylarını tam fizik zamanında tetikle
          while (
            nextSoundIdx < activeTimeline.soundEvents.length &&
            activeTimeline.soundEvents[nextSoundIdx].timeSec <= throwElapsed
          ) {
            const ev = activeTimeline.soundEvents[nextSoundIdx];
            nextSoundIdx += 1;
            if (ev.kind === 'gutter') bowlingSound.playGutterDrop();
            else if (ev.kind === 'pocket_boom') bowlingSound.playPinImpact(1.0, true);
            else bowlingSound.playPinImpact(ev.intensity, false);
          }

          // Strike / Spare parçacık patlaması
          if (!strikeBurstFired && impT !== null && throwElapsed >= impT + 0.14) {
            if (activeTimeline.result.wasStrike) {
              strikeBurstFired = true;
              triggerBurst(activeStrikeEffectId, false);
              bowlingSound.playStrikeFanfare();
            } else if (activeTimeline.result.wasSpare) {
              strikeBurstFired = true;
              triggerBurst(activeStrikeEffectId, true);
              bowlingSound.playSpareChime();
            }
          }

          // İki keyframe arası pürüzsüz enterpolasyon
          const kfs = activeTimeline.keyframes;
          let kIdx = 0;
          while (kIdx < kfs.length - 2 && kfs[kIdx + 1].timeSec < throwElapsed) {
            kIdx += 1;
          }
          const kfA = kfs[kIdx];
          const kfB = kfs[Math.min(kfs.length - 1, kIdx + 1)];
          const span = Math.max(0.0001, kfB.timeSec - kfA.timeSec);
          const alpha = Math.max(0, Math.min(1, (throwElapsed - kfA.timeSec) / span));

          // Top konumu ve dönmesi
          ballMesh.visible = kfA.ball.visible;
          ballMesh.position.set(
            THREE.MathUtils.lerp(kfA.ball.x, kfB.ball.x, alpha),
            THREE.MathUtils.lerp(kfA.ball.y, kfB.ball.y, alpha),
            THREE.MathUtils.lerp(kfA.ball.z, kfB.ball.z, alpha)
          );
          ballMesh.rotation.set(
            THREE.MathUtils.lerp(kfA.ball.rotX, kfB.ball.rotX, alpha),
            THREE.MathUtils.lerp(kfA.ball.rotY, kfB.ball.rotY, alpha),
            THREE.MathUtils.lerp(kfA.ball.rotZ, kfB.ball.rotZ, alpha)
          );

          bowlingSound.updateRollingSpeed(kfA.ball.speedMs, kfA.ball.inGutter);

          // Top izi güncelle
          if (activeTrailId !== 'none' && ballMesh.visible) {
            for (let i = trailMax - 1; i > 0; i--) {
              trailPositions[i * 3] = trailPositions[(i - 1) * 3];
              trailPositions[i * 3 + 1] = trailPositions[(i - 1) * 3 + 1];
              trailPositions[i * 3 + 2] = trailPositions[(i - 1) * 3 + 2];
            }
            trailPositions[0] = ballMesh.position.x + (Math.random() - 0.5) * 0.04;
            trailPositions[1] = ballMesh.position.y * 0.65;
            trailPositions[2] = ballMesh.position.z + 0.06;
            trailGeo.attributes.position.needsUpdate = true;
          }

          // 10 lobutun fiziksel pozu
          for (let i = 0; i < activePinMeshes.length; i++) {
            const pA = kfA.pins[i];
            const pB = kfB.pins[i];
            const mesh = activePinMeshes[i];
            mesh.visible = pA.active;
            if (pA.active) {
              mesh.position.set(
                THREE.MathUtils.lerp(pA.x, pB.x, alpha),
                THREE.MathUtils.lerp(pA.y, pB.y, alpha),
                THREE.MathUtils.lerp(pA.z, pB.z, alpha)
              );
              mesh.rotation.set(
                THREE.MathUtils.lerp(pA.rx, pB.rx, alpha),
                THREE.MathUtils.lerp(pA.ry, pB.ry, alpha),
                THREE.MathUtils.lerp(pA.rz, pB.rz, alpha)
              );
            }
          }

          aimDotsGroup.visible = false;

          if (throwElapsed >= activeTimeline.totalDurationSec + 0.22) {
            bowlingSound.stopRollingLoop();
            trailPoints.visible = false;
            activeTimeline = null;
            const done = throwResolve;
            throwResolve = null;
            done?.();
          }
        } else {
          // Atış öncesi bekleme / nişan alma hali
          ballMesh.visible = true;
          const idlePull = dragActive ? Math.min(0.45, Math.max(0, dragPeakPullY * 0.0022)) : 0;
          ballMesh.position.set(st.aimStartX, BALL_RADIUS, 0.35 + idlePull);
          // Parmak deliklerini oyuncuya şık açıyla göster
          ballMesh.rotation.set(0.25, st.aimAngle * 1.4, -st.aimSpin * 0.25);

          // Hedef kılavuzu güncelle
          aimDotsGroup.visible = st.canAimAndThrow && !pinsetterAnim;
          if (aimDotsGroup.visible) {
            const curvePts = predictAimCurve({
              startX: st.aimStartX,
              aimAngle: st.aimAngle,
              power: st.aimPower,
              spin: st.aimSpin,
            });
            for (let i = 0; i < aimDots.length; i++) {
              const frac = (i + 1) / (aimDots.length + 1);
              const idx = Math.min(curvePts.length - 1, Math.floor(frac * (curvePts.length - 1)));
              const pt = curvePts[idx];
              if (pt) {
                aimDots[i].visible = true;
                aimDots[i].position.set(pt.x, 0.007, pt.z);
              } else {
                aimDots[i].visible = false;
              }
            }
          }
        }

        // Pinsetter süpürme kolu animasyonu
        if (pinsetterAnim && sweeperBar) {
          pinsetterAnim.elapsed += dt;
          const u = Math.min(1, pinsetterAnim.elapsed / pinsetterAnim.duration);
          if (u < 0.25) {
            // Aşağı in
            const t = u / 0.25;
            sweeperBar.position.set(0, THREE.MathUtils.lerp(0.85, 0.12, t), -LANE_LENGTH + 0.55);
          } else if (u < 0.65) {
            // Geriye doğru devrilmiş lobutları süpür
            const t = (u - 0.25) / 0.4;
            sweeperBar.position.set(0, 0.12, THREE.MathUtils.lerp(-LANE_LENGTH + 0.55, PIN_DECK_BACK_Z + 0.2, t));
          } else {
            if (!pinsetterAnim.applied) {
              pinsetterAnim.applied = true;
              setPinsImmediate(pinsetterAnim.nextMask);
            }
            // Yukarı kalk ve başlangıç noktasına dön
            const t = (u - 0.65) / 0.35;
            sweeperBar.position.set(
              0,
              THREE.MathUtils.lerp(0.12, 0.85, t),
              THREE.MathUtils.lerp(PIN_DECK_BACK_Z + 0.2, -LANE_LENGTH + 0.55, t)
            );
          }
          if (u >= 1) {
            const done = pinsetterAnim.resolve;
            pinsetterAnim = null;
            done();
          }
        }

        // Parçacık konfeti animasyonu
        if (burstTimer > 0) {
          burstTimer = Math.max(0, burstTimer - dt);
          burstMat.opacity = Math.min(1, burstTimer * 1.1);
          for (let i = 0; i < burstCount; i++) {
            burstVel[i].vy -= 6.5 * dt;
            burstPositions[i * 3] += burstVel[i].vx * dt;
            burstPositions[i * 3 + 1] = Math.max(0.03, burstPositions[i * 3 + 1] + burstVel[i].vy * dt);
            burstPositions[i * 3 + 2] += burstVel[i].vz * dt;
          }
          burstGeo.attributes.position.needsUpdate = true;
        }

        // Kamera akıcı geçişi (6 kamera açısı + otomatik Strike sinematik kamerası!)
        const targetCam = getCameraTargetForMode(
          st.cameraMode,
          ballMesh.position,
          Boolean(activeTimeline),
          isStrikeCinematic
        );
        const lerpRate = Math.min(1, dt * (isStrikeCinematic ? 7.5 : 5.2));
        camCurrentPos.lerp(targetCam.pos, lerpRate);
        camCurrentLook.lerp(targetCam.look, lerpRate);
        camera.position.copy(camCurrentPos);
        camera.lookAt(camCurrentLook);

        renderer.render(scene, camera);
      };

      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        bowlingSound.stopRollingLoop();
        ro.disconnect();
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        dom.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointercancel', onPointerUp);
        sceneApiRef.current = null;
        for (const d of disposables) d.dispose();
        renderer.dispose();
      };
    }, [hallTheme, quality]);

    return (
      <div
        ref={mountRef}
        className="reka-bowl-canvas-host"
        aria-label="3D Bowling Salonu"
      />
    );
  }
);
