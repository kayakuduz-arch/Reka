import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import {
  createBallShadowTexture,
  createBallTexture,
  createFeltTexture,
  createWoodTexture,
} from './ballTextures';
import {
  applyCueStrike,
  BALL_RADIUS,
  clamp,
  cloneBalls,
  computeAimPreview,
  createStepTracker,
  FIXED_DT,
  HALF_L,
  HALF_W,
  isCueBallPlacementValid,
  POCKETS,
  resolveCueBallDragPosition,
  stepBilliardsPhysics,
  TABLE_LENGTH,
  TABLE_WIDTH,
  type StepTracker,
} from './physicsEngine';
import { billiardsSound } from './soundEngine';
import type {
  BilliardsBallState,
  BilliardsPhysicsEvent,
  BilliardsShotSimulationSummary,
} from './types';

export type CameraPreset = 'diagonal' | 'top' | 'low';

export interface BilliardsCanvas3DHandle {
  executeShot: (params: {
    angle: number;
    power: number;
    spinX: number;
    spinY: number;
    cueX?: number | null;
    cueZ?: number | null;
  }) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  zoomBy: (delta: number) => void;
}

interface BilliardsCanvas3DProps {
  balls: BilliardsBallState[];
  aimAngle: number;
  pullPower: number; // 0..1 görsel geri çekme mesafesi
  spinX: number;
  spinY: number;
  showCue: boolean;
  showAimGuide: boolean;
  canInteractAim: boolean;
  cameraOrbitMode: boolean; // true -> dokunma/sürükleme kamerayı döndürür
  ballInHandActive: boolean;
  ballInHandBehindHeadString: boolean;
  needCalledPocket: boolean;
  calledPocket: number | null;
  onAimAngleChange: (nextAngle: number) => void;
  onCueBallMove?: (x: number, z: number, valid: boolean) => void;
  onSelectCalledPocket?: (pocketId: number) => void;
  onShotPhysicsComplete: (summary: BilliardsShotSimulationSummary) => void;
  onReady?: () => void;
  onWebGLError?: (msg: string) => void;
}

export const BilliardsCanvas3D = forwardRef<BilliardsCanvas3DHandle, BilliardsCanvas3DProps>(
  function BilliardsCanvas3D(
    {
      balls,
      aimAngle,
      pullPower,
      spinX,
      spinY,
      showCue,
      showAimGuide,
      canInteractAim,
      cameraOrbitMode,
      ballInHandActive,
      ballInHandBehindHeadString,
      needCalledPocket,
      calledPocket,
      onAimAngleChange,
      onCueBallMove,
      onSelectCalledPocket,
      onShotPhysicsComplete,
      onReady,
      onWebGLError,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    // Canlı props referansları (render döngüsünü yeniden başlatmadan okumak için)
    const propsRef = useRef({
      aimAngle,
      pullPower,
      spinX,
      spinY,
      showCue,
      showAimGuide,
      canInteractAim,
      cameraOrbitMode,
      ballInHandActive,
      ballInHandBehindHeadString,
      needCalledPocket,
      calledPocket,
      onAimAngleChange,
      onCueBallMove,
      onSelectCalledPocket,
      onShotPhysicsComplete,
    });
    propsRef.current = {
      aimAngle,
      pullPower,
      spinX,
      spinY,
      showCue,
      showAimGuide,
      canInteractAim,
      cameraOrbitMode,
      ballInHandActive,
      ballInHandBehindHeadString,
      needCalledPocket,
      calledPocket,
      onAimAngleChange,
      onCueBallMove,
      onSelectCalledPocket,
      onShotPhysicsComplete,
    };

    const simBallsRef = useRef<BilliardsBallState[]>(cloneBalls(balls));
    const isSimulatingRef = useRef(false);
    const isDraggingCueRef = useRef(false);
    const trackerRef = useRef<StepTracker | null>(null);
    const stepCountRef = useRef(0);
    const accumulatorRef = useRef(0);

    // Istaka vuruş animasyonu (geriden ileriye vurup topa temas ettiği anda fizik başlar)
    const strikeAnimRef = useRef<{
      active: boolean;
      progress: number;
      startPower: number;
      angle: number;
      power: number;
      spinX: number;
      spinY: number;
      struck: boolean;
    } | null>(null);

    // Kamera yörünge durumu — yatay (landscape) 2:1 bilardo masasını geniş ekrana tam oturtan çapraz açı
    // (vuruş sırasında topu ASLA takip etmez — tamamen sabit ve kontrollü kalır)
    const camSphericalRef = useRef({
      theta: Math.PI / 2 + 0.22,
      phi: 0.72,
      radius: 2.32,
      targetTheta: Math.PI / 2 + 0.22,
      targetPhi: 0.72,
      targetRadius: 2.32,
    });
    const lastAspectIsLandscapeRef = useRef<boolean | null>(null);

    // Dışarıdan gelen masa durumu değiştiğinde (örn. rakip vuruşu bitti / ball-in-hand / yeni maç) senkronla
    useEffect(() => {
      if (!isSimulatingRef.current && !strikeAnimRef.current?.active && !isDraggingCueRef.current) {
        simBallsRef.current = cloneBalls(balls);
      }
    }, [balls]);

    useImperativeHandle(ref, () => ({
      executeShot: ({ angle, power, spinX: sx, spinY: sy, cueX, cueZ }) => {
        if (isSimulatingRef.current || strikeAnimRef.current?.active) return;
        const cue = simBallsRef.current.find((b) => b.id === 0);
        if (cue && typeof cueX === 'number' && typeof cueZ === 'number') {
          cue.x = cueX;
          cue.z = cueZ;
          cue.y = BALL_RADIUS;
          cue.vx = 0;
          cue.vz = 0;
          cue.wx = 0;
          cue.wy = 0;
          cue.wz = 0;
          cue.pocketed = false;
          cue.pocketId = null;
        }
        strikeAnimRef.current = {
          active: true,
          progress: 0,
          startPower: Math.max(0.14, power),
          angle,
          power,
          spinX: sx,
          spinY: sy,
          struck: false,
        };
      },
      setCameraPreset: (preset) => {
        const c = camSphericalRef.current;
        const container = mountRef.current;
        const isLand = container
          ? container.clientWidth >= container.clientHeight
          : window.innerWidth >= window.innerHeight;
        if (preset === 'top') {
          c.targetTheta = Math.PI / 2;
          c.targetPhi = 0.14;
          c.targetRadius = isLand ? 2.36 : 3.45;
        } else if (preset === 'low') {
          // Mevcut nişan açısının arkasından düşük salon açısı
          c.targetTheta = propsRef.current.aimAngle + Math.PI;
          c.targetPhi = 1.12;
          c.targetRadius = isLand ? 2.08 : 2.55;
        } else {
          c.targetTheta = Math.PI / 2 + 0.22;
          c.targetPhi = 0.72;
          c.targetRadius = isLand ? 2.32 : 3.35;
        }
      },
      zoomBy: (delta) => {
        const c = camSphericalRef.current;
        c.targetRadius = clamp(c.targetRadius + delta, 1.55, 4.35);
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
          alpha: false,
        });
      } catch {
        onWebGLError?.('Cihazında 3D grafik hızlandırma (WebGL) başlatılamadı.');
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(container.clientWidth || 360, container.clientHeight || 480);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        onWebGLError?.('3D masa bağlantısı geçici olarak sıfırlandı. Tekrar deneyebilirsin.');
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      // SAHNE — Sıcak ve hafif loş bilardo salonu atmosferi
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#14100d');
      scene.fog = new THREE.FogExp2('#14100d', 0.115);

      const aspect = (container.clientWidth || 640) / Math.max(1, container.clientHeight || 360);
      const isLandInit = aspect >= 1.05;
      lastAspectIsLandscapeRef.current = isLandInit;
      const camera = new THREE.PerspectiveCamera(isLandInit ? 38 : 48, aspect, 0.1, 28);

      // Yatay ekranda masayı geniş ve net çerçevele; portre fallback'te biraz geriden göster
      const initRadius = isLandInit ? 2.32 : 3.35;
      camSphericalRef.current.radius = initRadius;
      camSphericalRef.current.targetRadius = initRadius;

      // AYDINLATMA — Sıcak bilardo salonu tavan lambaları + yumuşak dolgu
      const hemi = new THREE.HemisphereLight('#fff2db', '#1e1612', 0.65);
      scene.add(hemi);

      const lamp1 = new THREE.SpotLight('#fff0d1', 9.5, 11, Math.PI * 0.42, 0.55, 1.4);
      lamp1.position.set(-0.55, 2.15, 0.05);
      lamp1.target.position.set(-0.45, 0, 0);
      lamp1.castShadow = true;
      lamp1.shadow.mapSize.set(1024, 1024);
      lamp1.shadow.bias = -0.0005;
      scene.add(lamp1);
      scene.add(lamp1.target);

      const lamp2 = new THREE.SpotLight('#ffe8c4', 9.5, 11, Math.PI * 0.42, 0.55, 1.4);
      lamp2.position.set(0.55, 2.15, -0.05);
      lamp2.target.position.set(0.45, 0, 0);
      scene.add(lamp2);
      scene.add(lamp2.target);

      // Salon tavanında sıcak parlayan ikiz avize abajuru (atmosfer detayı)
      const rimFill = new THREE.DirectionalLight('#d9f1f7', 0.42);
      rimFill.position.set(-1.6, 1.8, 2.0);
      scene.add(rimFill);

      // LOŞ SALON ZEMİNİ
      const floorGeo = new THREE.PlaneGeometry(16, 16);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#1b130e',
        roughness: 0.9,
        metalness: 0.05,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.78;
      scene.add(floor);

      // MASA GRUBU
      const tableGroup = new THREE.Group();
      scene.add(tableGroup);

      const feltTex = createFeltTexture();
      const woodTex = createWoodTexture();
      const shadowTex = createBallShadowTexture();

      // 1) Yeşil keçe yüzey
      const feltMat = new THREE.MeshStandardMaterial({
        map: feltTex,
        roughness: 0.88,
        metalness: 0.02,
      });
      const feltMesh = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_LENGTH + 0.08, 0.04, TABLE_WIDTH + 0.08),
        feltMat
      );
      feltMesh.position.y = -0.02;
      feltMesh.receiveShadow = true;
      tableGroup.add(feltMesh);

      // 2) İç lastik bantlar (cep ağızları açık bırakılarak parçalı yerleştirilir)
      const cushionMat = new THREE.MeshStandardMaterial({
        color: '#135f3c',
        roughness: 0.72,
        metalness: 0.04,
      });
      const cushionH = 0.046;
      const cushionD = 0.042;
      const longSegLen = HALF_L - 0.125;
      const shortSegLen = TABLE_WIDTH - 0.165;

      const addCushion = (w: number, d: number, x: number, z: number) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, cushionH, d), cushionMat);
        mesh.position.set(x, cushionH * 0.5 - 0.004, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        tableGroup.add(mesh);
      };

      // Üst & alt uzun bantlar (orta cep boşluklu 4 parça)
      addCushion(longSegLen, cushionD, -HALF_L * 0.5 - 0.008, -HALF_W - cushionD * 0.5);
      addCushion(longSegLen, cushionD, HALF_L * 0.5 + 0.008, -HALF_W - cushionD * 0.5);
      addCushion(longSegLen, cushionD, -HALF_L * 0.5 - 0.008, HALF_W + cushionD * 0.5);
      addCushion(longSegLen, cushionD, HALF_L * 0.5 + 0.008, HALF_W + cushionD * 0.5);
      // Sol & sağ kısa bantlar
      addCushion(cushionD, shortSegLen, -HALF_L - cushionD * 0.5, 0);
      addCushion(cushionD, shortSegLen, HALF_L + cushionD * 0.5, 0);

      // 3) Ahşap dış çerçeve (vernikli ceviz/maun) + sedef elmas nişan noktaları
      const woodMat = new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.36,
        metalness: 0.08,
      });
      const railW = 0.11;
      const railH = 0.068;

      const topFrame = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_LENGTH + railW * 2 + 0.08, railH, railW),
        woodMat
      );
      topFrame.position.set(0, 0.022, -HALF_W - cushionD - railW * 0.5 + 0.006);
      tableGroup.add(topFrame);

      const botFrame = topFrame.clone();
      botFrame.position.z = HALF_W + cushionD + railW * 0.5 - 0.006;
      tableGroup.add(botFrame);

      const leftFrame = new THREE.Mesh(
        new THREE.BoxGeometry(railW, railH, TABLE_WIDTH + cushionD * 2 + 0.02),
        woodMat
      );
      leftFrame.position.set(-HALF_L - cushionD - railW * 0.5 + 0.006, 0.022, 0);
      tableGroup.add(leftFrame);

      const rightFrame = leftFrame.clone();
      rightFrame.position.x = HALF_L + cushionD + railW * 0.5 - 0.006;
      tableGroup.add(rightFrame);

      // Sedef elmas nişan noktaları (Reka açık buz tonu #D9F1F7)
      const diamondMat = new THREE.MeshStandardMaterial({
        color: '#d9f1f7',
        roughness: 0.2,
        metalness: 0.25,
      });
      const diamondGeo = new THREE.BoxGeometry(0.015, 0.004, 0.015);
      const longDiamonds = [-0.84, -0.56, -0.28, 0.28, 0.56, 0.84];
      for (const dx of longDiamonds) {
        for (const side of [-1, 1]) {
          const d = new THREE.Mesh(diamondGeo, diamondMat);
          d.rotation.y = Math.PI / 4;
          d.position.set(dx, 0.058, side * (HALF_W + cushionD + railW * 0.5));
          tableGroup.add(d);
        }
      }
      const shortDiamonds = [-0.28, 0, 0.28];
      for (const dz of shortDiamonds) {
        for (const side of [-1, 1]) {
          const d = new THREE.Mesh(diamondGeo, diamondMat);
          d.rotation.y = Math.PI / 4;
          d.position.set(side * (HALF_L + cushionD + railW * 0.5), 0.058, dz);
          tableGroup.add(d);
        }
      }

      // Masa gövdesi (alt etek) ve 4 ahşap ayak
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_LENGTH + 0.22, 0.16, TABLE_WIDTH + 0.22),
        new THREE.MeshStandardMaterial({ color: '#2b160c', roughness: 0.58 })
      );
      apron.position.y = -0.11;
      tableGroup.add(apron);

      const legGeo = new THREE.CylinderGeometry(0.055, 0.042, 0.62, 12);
      const legMat = new THREE.MeshStandardMaterial({ color: '#26130a', roughness: 0.55 });
      const legOffsets: Array<[number, number]> = [
        [-HALF_L + 0.12, -HALF_W + 0.08],
        [HALF_L - 0.12, -HALF_W + 0.08],
        [-HALF_L + 0.12, HALF_W - 0.08],
        [HALF_L - 0.12, HALF_W - 0.08],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, -0.47, lz);
        tableGroup.add(leg);
      }

      // 4) 6 Cep (derin siyah delik + fırçalanmış pirinç cep ağzı + 8-top hedef halka)
      const pocketWellMat = new THREE.MeshBasicMaterial({ color: '#050607' });
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#b89452',
        roughness: 0.28,
        metalness: 0.78,
      });

      const pocketCallRings: THREE.Mesh[] = [];
      for (const p of POCKETS) {
        const well = new THREE.Mesh(
          new THREE.CylinderGeometry(p.radius * 0.96, p.radius * 0.88, 0.08, 24),
          pocketWellMat
        );
        well.position.set(p.x, -0.025, p.z);
        tableGroup.add(well);

        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(p.radius + 0.01, 0.012, 10, 26),
          brassMat
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(p.x, 0.046, p.z);
        tableGroup.add(rim);

        // 8-Top hedef cep halkası (sadece 8-top sırası geldiğinde parlar)
        const callRing = new THREE.Mesh(
          new THREE.RingGeometry(p.radius * 0.85, p.radius * 1.25, 28),
          new THREE.MeshBasicMaterial({
            color: '#d9f1f7',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.0,
          })
        );
        callRing.rotation.x = -Math.PI / 2;
        callRing.position.set(p.x, 0.008, p.z);
        callRing.userData = { pocketId: p.id };
        tableGroup.add(callRing);
        pocketCallRings.push(callRing);
      }

      // 5) Ball-in-Hand (Elde Top) İzin Bölgesi Göstergesi
      const bihZoneMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(TABLE_LENGTH - 0.04, TABLE_WIDTH - 0.04),
        new THREE.MeshBasicMaterial({
          color: '#d9f1f7',
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        })
      );
      bihZoneMesh.rotation.x = -Math.PI / 2;
      bihZoneMesh.position.set(0, 0.0025, 0);
      bihZoneMesh.visible = false;
      tableGroup.add(bihZoneMesh);

      const bihCueRing = new THREE.Mesh(
        new THREE.RingGeometry(BALL_RADIUS * 1.25, BALL_RADIUS * 1.65, 32),
        new THREE.MeshBasicMaterial({
          color: '#34d399',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      bihCueRing.rotation.x = -Math.PI / 2;
      bihCueRing.position.y = 0.004;
      bihCueRing.visible = false;
      tableGroup.add(bihCueRing);

      // 6) 16 Parlak 3D Bilardo Topu + Temas Gölgesi
      const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 20);
      const shadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 2.75, BALL_RADIUS * 2.75);
      const ballMeshes = new Map<number, THREE.Mesh>();
      const shadowMeshes = new Map<number, THREE.Mesh>();
      const disposableTextures: THREE.Texture[] = [feltTex, woodTex, shadowTex];

      for (let id = 0; id <= 15; id += 1) {
        const tex = createBallTexture(id);
        disposableTextures.push(tex);
        const mat = new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.12,
          metalness: 0.04,
          clearcoat: 0.88,
          clearcoatRoughness: 0.09,
        });
        const mesh = new THREE.Mesh(ballGeo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        ballMeshes.set(id, mesh);

        const shMat = new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        });
        const sh = new THREE.Mesh(shadowGeo, shMat);
        sh.rotation.x = -Math.PI / 2;
        sh.position.y = 0.0014;
        scene.add(sh);
        shadowMeshes.set(id, sh);
      }

      // 7) 3D Bilardo Istakası (Konik akçaağaç gövde + abanoz dip + tebeşirli uç)
      const cueGroup = new THREE.Group();
      const cueLen = 1.32;
      // Uç (tebeşirli mavi deri uç)
      const tipMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.0065, 0.014, 12),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.7 })
      );
      tipMesh.rotation.z = Math.PI / 2;
      tipMesh.position.x = -0.007;
      cueGroup.add(tipMesh);

      // Beyaz ferül
      const ferruleMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0065, 0.0072, 0.024, 12),
        new THREE.MeshStandardMaterial({ color: '#f4f8fa', roughness: 0.25 })
      );
      ferruleMesh.rotation.z = Math.PI / 2;
      ferruleMesh.position.x = -0.026;
      cueGroup.add(ferruleMesh);

      // Akçaağaç şaft
      const shaftMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0072, 0.0115, 0.68, 14),
        new THREE.MeshStandardMaterial({ color: '#e6c89c', roughness: 0.32 })
      );
      shaftMesh.rotation.z = Math.PI / 2;
      shaftMesh.position.x = -0.378;
      shaftMesh.castShadow = true;
      cueGroup.add(shaftMesh);

      // Abanoz ve Reka gümüş halkalı kabza
      const buttMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0115, 0.016, cueLen - 0.72, 14),
        new THREE.MeshStandardMaterial({ color: '#1c1816', roughness: 0.26, metalness: 0.15 })
      );
      buttMesh.rotation.z = Math.PI / 2;
      buttMesh.position.x = -0.72 - (cueLen - 0.72) * 0.5;
      buttMesh.castShadow = true;
      cueGroup.add(buttMesh);

      const collarRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.02, 14),
        new THREE.MeshStandardMaterial({ color: '#c7e3ea', metalness: 0.65, roughness: 0.25 })
      );
      collarRing.rotation.z = Math.PI / 2;
      collarRing.position.x = -0.72;
      cueGroup.add(collarRing);

      // Istaka hafif yukarı eğimli (gerçek tutuş açısı 4.5°)
      cueGroup.rotation.z = 0.078;
      const cuePivot = new THREE.Group();
      cuePivot.add(cueGroup);
      scene.add(cuePivot);

      // 8) Hedef Çizgisi + Hayalet Top + İlk Çarpışma Tahmini
      const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const aimLineMat = new THREE.LineBasicMaterial({
        color: '#d9f1f7',
        transparent: true,
        opacity: 0.85,
      });
      const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
      scene.add(aimLine);

      const objLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const objLineMat = new THREE.LineBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.82,
      });
      const objLine = new THREE.Line(objLineGeo, objLineMat);
      scene.add(objLine);

      const cueDeflectGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const cueDeflectMat = new THREE.LineBasicMaterial({
        color: '#b8d6e0',
        transparent: true,
        opacity: 0.56,
      });
      const cueDeflectLine = new THREE.Line(cueDeflectGeo, cueDeflectMat);
      scene.add(cueDeflectLine);

      const ghostRing = new THREE.Mesh(
        new THREE.RingGeometry(BALL_RADIUS * 0.84, BALL_RADIUS * 1.05, 28),
        new THREE.MeshBasicMaterial({
          color: '#d9f1f7',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      ghostRing.rotation.x = -Math.PI / 2;
      ghostRing.position.y = 0.005;
      scene.add(ghostRing);

      // RAYCASTING (Masa düzlemi & Cep seçimi & Dokunmatik/Fare kontrolü)
      const raycaster = new THREE.Raycaster();
      const feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_RADIUS);
      const pointerNdc = new THREE.Vector2();
      const hitPoint = new THREE.Vector3();

      const screenToTableXZ = (clientX: number, clientY: number): { x: number; z: number } | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const ok = raycaster.ray.intersectPlane(feltPlane, hitPoint);
        return ok ? { x: hitPoint.x, z: hitPoint.z } : null;
      };

      const dragState = {
        mode: 'none' as 'none' | 'orbit' | 'aim' | 'place_cue',
        pointerId: -1,
        lastX: 0,
        lastY: 0,
        grabOffsetX: 0,
        grabOffsetZ: 0,
        activePointers: new Map<number, { x: number; y: number }>(),
        pinchStartDist: 0,
        pinchStartRadius: 2.85,
      };

      const applyCuePlacement = (desiredX: number, desiredZ: number, behindHeadString: boolean) => {
        const resolved = resolveCueBallDragPosition(
          desiredX,
          desiredZ,
          simBallsRef.current,
          behindHeadString
        );
        const cue = simBallsRef.current.find((b) => b.id === 0);
        if (cue) {
          cue.x = resolved.x;
          cue.z = resolved.z;
          cue.y = BALL_RADIUS;
          cue.vx = 0;
          cue.vz = 0;
          cue.wx = 0;
          cue.wy = 0;
          cue.wz = 0;
          cue.pocketed = false;
          cue.pocketId = null;
        }
        propsRef.current.onCueBallMove?.(resolved.x, resolved.z, resolved.valid);
      };

      const onPointerDown = (e: PointerEvent) => {
        renderer.domElement.setPointerCapture(e.pointerId);
        dragState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // İki parmak yakınlaştırma / uzaklaştırma (pinch zoom)
        if (dragState.activePointers.size === 2) {
          const pts = Array.from(dragState.activePointers.values());
          dragState.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          dragState.pinchStartRadius = camSphericalRef.current.targetRadius;
          dragState.mode = 'none';
          isDraggingCueRef.current = false;
          return;
        }

        const p = propsRef.current;
        const tablePt = screenToTableXZ(e.clientX, e.clientY);

        // 8-Top hedef cep tıklaması
        if (p.needCalledPocket && p.canInteractAim && tablePt && !isSimulatingRef.current) {
          for (const pk of POCKETS) {
            if (Math.hypot(tablePt.x - pk.x, tablePt.z - pk.z) <= pk.radius + 0.085) {
              p.onSelectCalledPocket?.(pk.id);
              return;
            }
          }
        }

        // Elde top yerleştirme modu (akıcı tut-sürükle + boş yere dokun-yerleştir + engel etrafından kayma)
        if (p.ballInHandActive && p.canInteractAim && tablePt && !isSimulatingRef.current) {
          const cue = simBallsRef.current.find((b) => b.id === 0);
          const nearCue =
            cue && !cue.pocketed && Math.hypot(tablePt.x - cue.x, tablePt.z - cue.z) <= 0.22;

          // Kamera inceleme modu açık olsa bile doğrudan beyaz topun üzerinden tutulduysa topu sürükle;
          // inceleme modu kapalıysa masanın neresine dokunulursa dokunulsun beyaz topu taşı.
          if (nearCue || !p.cameraOrbitMode) {
            if (nearCue && cue) {
              // Topun yakınından tutuldu: parmak altında sıçrama olmadan akıcı sürükle
              dragState.grabOffsetX = cue.x - tablePt.x;
              dragState.grabOffsetZ = cue.z - tablePt.z;
              applyCuePlacement(cue.x, cue.z, p.ballInHandBehindHeadString);
            } else {
              // Masada uzak bir boş noktaya dokunuldu: topu hemen o geçerli noktaya taşı
              dragState.grabOffsetX = 0;
              dragState.grabOffsetZ = 0;
              applyCuePlacement(tablePt.x, tablePt.z, p.ballInHandBehindHeadString);
            }
            isDraggingCueRef.current = true;
            dragState.mode = 'place_cue';
            dragState.pointerId = e.pointerId;
            return;
          }
        }

        // Sağ tık, Kamera İnceleme modu veya rakip sırası -> 3D kamera döndür
        if (
          e.button === 2 ||
          p.cameraOrbitMode ||
          !p.canInteractAim ||
          isSimulatingRef.current
        ) {
          dragState.mode = 'orbit';
          dragState.pointerId = e.pointerId;
          dragState.lastX = e.clientX;
          dragState.lastY = e.clientY;
          return;
        }

        // Normal vuruş açısı belirleme: dokunulan noktaya doğrudan istakayı çevir
        dragState.mode = 'aim';
        dragState.pointerId = e.pointerId;
        dragState.lastX = e.clientX;
        dragState.lastY = e.clientY;
        if (tablePt) {
          const cue = simBallsRef.current.find((b) => b.id === 0);
          if (cue && !cue.pocketed) {
            const dist = Math.hypot(tablePt.x - cue.x, tablePt.z - cue.z);
            if (dist > 0.04) {
              p.onAimAngleChange(Math.atan2(tablePt.z - cue.z, tablePt.x - cue.x));
            }
          }
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (dragState.activePointers.has(e.pointerId)) {
          dragState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (dragState.activePointers.size === 2 && dragState.pinchStartDist > 10) {
          const pts = Array.from(dragState.activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const ratio = dragState.pinchStartDist / Math.max(10, dist);
          camSphericalRef.current.targetRadius = clamp(
            dragState.pinchStartRadius * ratio,
            1.55,
            4.35
          );
          return;
        }

        if (dragState.pointerId !== e.pointerId) return;
        const p = propsRef.current;

        if (dragState.mode === 'orbit') {
          const dx = e.clientX - dragState.lastX;
          const dy = e.clientY - dragState.lastY;
          dragState.lastX = e.clientX;
          dragState.lastY = e.clientY;
          camSphericalRef.current.targetTheta -= dx * 0.0075;
          camSphericalRef.current.targetPhi = clamp(
            camSphericalRef.current.targetPhi - dy * 0.0065,
            0.18,
            1.28
          );
        } else if (dragState.mode === 'aim') {
          const tablePt = screenToTableXZ(e.clientX, e.clientY);
          const cue = simBallsRef.current.find((b) => b.id === 0);
          if (tablePt && cue && !cue.pocketed) {
            const dist = Math.hypot(tablePt.x - cue.x, tablePt.z - cue.z);
            if (dist > 0.03) {
              p.onAimAngleChange(Math.atan2(tablePt.z - cue.z, tablePt.x - cue.x));
            }
          }
        } else if (dragState.mode === 'place_cue') {
          const tablePt = screenToTableXZ(e.clientX, e.clientY);
          if (tablePt) {
            applyCuePlacement(
              tablePt.x + dragState.grabOffsetX,
              tablePt.z + dragState.grabOffsetZ,
              p.ballInHandBehindHeadString
            );
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        dragState.activePointers.delete(e.pointerId);
        if (dragState.pointerId === e.pointerId) {
          dragState.mode = 'none';
          dragState.pointerId = -1;
          isDraggingCueRef.current = false;
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camSphericalRef.current.targetRadius = clamp(
          camSphericalRef.current.targetRadius + e.deltaY * 0.0018,
          1.55,
          4.35
        );
      };

      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerUp);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
      renderer.domElement.addEventListener('contextmenu', onContextMenu);

      // BOYUTLANDIRMA (Telefon dikeyden yataya döndüğünde kamerayı anında yatay masaya uyarla)
      const resizeObserver = new ResizeObserver(() => {
        const w = container.clientWidth || 640;
        const h = Math.max(1, container.clientHeight || 360);
        const nextAspect = w / h;
        const nextIsLand = nextAspect >= 1.05;
        camera.aspect = nextAspect;
        camera.fov = nextIsLand ? 38 : 48;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);

        if (lastAspectIsLandscapeRef.current !== nextIsLand) {
          lastAspectIsLandscapeRef.current = nextIsLand;
          camSphericalRef.current.targetRadius = nextIsLand ? 2.32 : 3.35;
        }
      });
      resizeObserver.observe(container);

      // ANA 60 FPS RENDER + 120 HZ SABİT ADIMLI FİZİK DÖNGÜSÜ
      let rafId = 0;
      let lastTs = performance.now();
      let readyFired = false;

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const p = propsRef.current;

        // 1) Kamera yumuşak interpolasyonu (asla topu takip etmez!)
        const cam = camSphericalRef.current;
        const lerpK = 1 - Math.exp(-10 * dtSec);
        cam.theta += (cam.targetTheta - cam.theta) * lerpK;
        cam.phi += (cam.targetPhi - cam.phi) * lerpK;
        cam.radius += (cam.targetRadius - cam.radius) * lerpK;

        camera.position.set(
          Math.sin(cam.phi) * Math.cos(cam.theta) * cam.radius,
          Math.cos(cam.phi) * cam.radius + 0.04,
          Math.sin(cam.phi) * Math.sin(cam.theta) * cam.radius
        );
        camera.lookAt(0, 0.01, 0);

        // 2) Istaka ileri vuruş animasyonu
        let visualPullOffset = p.pullPower * 0.36;
        let visualCueAngle = p.aimAngle;
        let forceShowCue = false;

        if (strikeAnimRef.current?.active) {
          const sa = strikeAnimRef.current;
          sa.progress += dtSec * 8.2; // hızlı, tok vuruş darbesi (~120ms)
          visualCueAngle = sa.angle;
          forceShowCue = true;

          if (sa.progress < 1) {
            const easeIn = sa.progress * sa.progress;
            visualPullOffset = sa.startPower * 0.36 * (1 - easeIn) - 0.006 * easeIn;
          } else if (!sa.struck) {
            sa.struck = true;
            sa.active = false;
            billiardsSound.playCueStrike(sa.power);
            applyCueStrike(simBallsRef.current, {
              angle: sa.angle,
              power: sa.power,
              spinX: sa.spinX,
              spinY: sa.spinY,
            });
            trackerRef.current = createStepTracker();
            stepCountRef.current = 0;
            accumulatorRef.current = 0;
            isSimulatingRef.current = true;
          }
        }

        // 3) Sabit zaman adımlı (120 Hz) fizik motoru
        if (isSimulatingRef.current) {
          accumulatorRef.current += dtSec;
          const events: BilliardsPhysicsEvent[] = [];
          let stillMoving = true;

          while (accumulatorRef.current >= FIXED_DT && stillMoving) {
            stillMoving = stepBilliardsPhysics(
              simBallsRef.current,
              FIXED_DT,
              trackerRef.current || undefined,
              events
            );
            accumulatorRef.current -= FIXED_DT;
            stepCountRef.current += 1;
            if (stepCountRef.current >= 120 * 18) {
              stillMoving = false;
              break;
            }
          }

          // Fizik ses olaylarını oynat
          for (const ev of events) {
            if (ev.type === 'ball_hit') billiardsSound.playBallHit(ev.intensity);
            else if (ev.type === 'rail_hit') billiardsSound.playRailBounce(ev.intensity);
            else if (ev.type === 'pocket') billiardsSound.playPocketDrop();
          }

          if (!stillMoving) {
            isSimulatingRef.current = false;
            const tr = trackerRef.current || createStepTracker();
            trackerRef.current = null;
            const finalCopy = cloneBalls(simBallsRef.current);
            for (const b of finalCopy) {
              b.vx = 0;
              b.vz = 0;
              b.wx = 0;
              b.wy = 0;
              b.wz = 0;
            }
            simBallsRef.current = finalCopy;
            p.onShotPhysicsComplete({
              finalBalls: finalCopy,
              pocketedOrder: tr.pocketedOrder,
              firstContactBallId: tr.firstContactBallId,
              railHitAfterContact: tr.railHitAfterContact,
              cushionHitBallIds: Array.from(tr.cushionHitBallIds),
              durationSec: tr.timeSec,
              steps: stepCountRef.current,
            });
          }
        }

        // 4) Top mesh'lerini ve gölgelerini güncelle (Elde top modunda beyaz top her zaman masa üstünde görünür)
        const showBih = p.ballInHandActive && !isSimulatingRef.current;
        const cueBall = simBallsRef.current.find((b) => b.id === 0);
        if (showBih && cueBall) {
          cueBall.pocketed = false;
          cueBall.pocketId = null;
          cueBall.y = BALL_RADIUS;
        }

        for (const b of simBallsRef.current) {
          const mesh = ballMeshes.get(b.id);
          const sh = shadowMeshes.get(b.id);
          if (!mesh || !sh) continue;

          if (b.pocketed && b.y <= -0.11) {
            mesh.visible = false;
            sh.visible = false;
          } else {
            mesh.visible = true;
            mesh.position.set(b.x, b.y, b.z);
            mesh.quaternion.set(b.qx, b.qy, b.qz, b.qw);
            sh.visible = !b.pocketed;
            sh.position.set(b.x + 0.004, 0.0014, b.z + 0.004);
          }
        }

        // 5) Istaka & Hedef çizgisi güncellemesi
        const cueVisible =
          Boolean(cueBall && !cueBall.pocketed) &&
          !isSimulatingRef.current &&
          !p.ballInHandActive &&
          (p.showCue || forceShowCue);

        cuePivot.visible = cueVisible;
        if (cueVisible && cueBall) {
          const backDist = BALL_RADIUS + 0.018 + visualPullOffset;
          cuePivot.position.set(
            cueBall.x - Math.cos(visualCueAngle) * backDist,
            BALL_RADIUS + 0.006,
            cueBall.z - Math.sin(visualCueAngle) * backDist
          );
          cuePivot.rotation.y = -visualCueAngle;
        }

        const guideVisible =
          cueVisible && !forceShowCue && p.showAimGuide && Boolean(cueBall && !cueBall.pocketed);
        if (guideVisible && cueBall) {
          const preview = computeAimPreview(simBallsRef.current, p.aimAngle, p.spinY);
          if (preview) {
            aimLine.visible = true;
            const pos = aimLineGeo.attributes.position as THREE.BufferAttribute;
            pos.setXYZ(0, preview.startX, 0.006, preview.startZ);
            pos.setXYZ(1, preview.hitX, 0.006, preview.hitZ);
            pos.needsUpdate = true;

            ghostRing.visible = true;
            ghostRing.position.set(preview.hitX, 0.0055, preview.hitZ);

            if (
              preview.hitType === 'ball' &&
              preview.objectEndX !== undefined &&
              preview.objectEndZ !== undefined
            ) {
              const targetBall = simBallsRef.current.find((x) => x.id === preview.targetBallId);
              if (targetBall) {
                objLine.visible = true;
                const opos = objLineGeo.attributes.position as THREE.BufferAttribute;
                opos.setXYZ(0, targetBall.x, 0.006, targetBall.z);
                opos.setXYZ(1, preview.objectEndX, 0.006, preview.objectEndZ);
                opos.needsUpdate = true;
              } else {
                objLine.visible = false;
              }

              if (
                preview.cueDeflectEndX !== undefined &&
                preview.cueDeflectEndZ !== undefined
              ) {
                cueDeflectLine.visible = true;
                const dpos = cueDeflectGeo.attributes.position as THREE.BufferAttribute;
                dpos.setXYZ(0, preview.hitX, 0.006, preview.hitZ);
                dpos.setXYZ(1, preview.cueDeflectEndX, 0.006, preview.cueDeflectEndZ);
                dpos.needsUpdate = true;
              } else {
                cueDeflectLine.visible = false;
              }
            } else {
              objLine.visible = false;
              cueDeflectLine.visible = false;
            }
          }
        } else {
          aimLine.visible = false;
          objLine.visible = false;
          cueDeflectLine.visible = false;
          ghostRing.visible = false;
        }

        // 6) Elde top (Ball-in-Hand) izin bölgesi & geçerlilik halkası
        bihZoneMesh.visible = showBih;
        bihCueRing.visible = showBih && Boolean(cueBall);
        if (showBih && cueBall) {
          if (p.ballInHandBehindHeadString) {
            bihZoneMesh.scale.set(0.25, 1, 1);
            bihZoneMesh.position.x = -HALF_L * 0.75;
          } else {
            bihZoneMesh.scale.set(1, 1, 1);
            bihZoneMesh.position.x = 0;
          }
          bihCueRing.position.set(cueBall.x, 0.0055, cueBall.z);
          const ringScale = 1 + 0.09 * Math.sin(now * 0.007);
          bihCueRing.scale.setScalar(ringScale);
          const valid = isCueBallPlacementValid(
            cueBall.x,
            cueBall.z,
            simBallsRef.current,
            p.ballInHandBehindHeadString
          );
          (bihCueRing.material as THREE.MeshBasicMaterial).color.set(
            valid ? '#34d399' : '#f87171'
          );
        }

        // 7) 8-Top hedef cep parıltısı
        const pulse = 0.55 + 0.35 * Math.sin(now * 0.005);
        for (const ring of pocketCallRings) {
          const pkId = ring.userData.pocketId as number;
          const mat = ring.material as THREE.MeshBasicMaterial;
          if (p.needCalledPocket && !isSimulatingRef.current) {
            const isSelected = p.calledPocket === pkId;
            mat.color.set(isSelected ? '#34d399' : '#d9f1f7');
            mat.opacity = isSelected ? 0.92 : pulse * 0.55;
            ring.scale.setScalar(isSelected ? 1.15 : 1.0);
          } else {
            mat.opacity = 0;
          }
        }

        renderer.render(scene, camera);

        if (!readyFired) {
          readyFired = true;
          onReady?.();
        }
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('wheel', onWheel);
        renderer.domElement.removeEventListener('contextmenu', onContextMenu);

        for (const tex of disposableTextures) tex.dispose();
        ballGeo.dispose();
        shadowGeo.dispose();
        aimLineGeo.dispose();
        objLineGeo.dispose();
        cueDeflectGeo.dispose();
        renderer.dispose();
      };
    }, []);

    return (
      <div
        ref={mountRef}
        className="reka-bil-canvas-mount"
        aria-label="3D Bilardo Masası"
      />
    );
  }
);
