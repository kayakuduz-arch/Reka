import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import {
  findKingIndex,
  indexToRowCol,
  indexToSquare,
  parseFen,
  squareToIndex,
} from './chessEngine';
import type { ChessColor, ChessMoveCandidate, ChessPieceType } from './types';

const SQUARE_SIZE = 0.24;
const BOARD_SPAN = SQUARE_SIZE * 8; // 1.92

export interface ChessCanvas3DHandle {
  resetCamera: () => void;
  zoomBy: (delta: number) => void;
}

export interface ChessVisualMoveAnim {
  key: string;
  from: string;
  to: string;
  piece: ChessPieceType;
  color: ChessColor;
  captured?: ChessPieceType | null;
  capturedSquare?: string | null;
  isCastleKingSide?: boolean;
  isCastleQueenSide?: boolean;
}

interface ChessCanvas3DProps {
  fen: string;
  perspective: ChessColor; // 'w' -> beyaz altta, 'b' -> siyah altta
  selectedSquare: string | null;
  legalMovesForSelected: ChessMoveCandidate[];
  lastMoveFrom: string | null;
  lastMoveTo: string | null;
  checkedColor: ChessColor | null;
  lastAnimMove: ChessVisualMoveAnim | null;
  showCoordinates: boolean;
  onSquareTap: (square: string) => void;
  onReady?: () => void;
  onWebGLError?: (msg: string) => void;
}

function squareIndexToWorld(idx: number): { x: number; z: number } {
  const { row, col } = indexToRowCol(idx);
  return {
    x: (col - 3.5) * SQUARE_SIZE,
    z: (row - 3.5) * SQUARE_SIZE,
  };
}

function createMarbleSquareTexture(isLight: boolean): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  if (isLight) {
    // Klasik beyaz mermer kare
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#f6f8fa');
    grad.addColorStop(1, '#eceff3');
  } else {
    // Klasik siyah mermer kare
    grad.addColorStop(0, '#1b1e23');
    grad.addColorStop(0.55, '#13161a');
    grad.addColorStop(1, '#0c0e11');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // İnce doğal mermer damarları
  for (let i = 0; i < 8; i += 1) {
    ctx.strokeStyle = isLight ? 'rgba(130, 142, 154, 0.11)' : 'rgba(255, 255, 255, 0.065)';
    ctx.lineWidth = 1.1 + (i % 2);
    ctx.beginPath();
    const y0 = (i / 9) * size;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(
      size * 0.35,
      y0 + Math.sin(i * 1.4) * 26,
      size * 0.7,
      y0 - Math.cos(i * 1.1) * 22,
      size,
      y0 + (i % 3) * 10 - 10
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWoodBorderTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#4a2e1e');
  grad.addColorStop(0.5, '#3b2316');
  grad.addColorStop(1, '#2d1a10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 28; i += 1) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(15, 7, 3, 0.24)' : 'rgba(148, 100, 64, 0.12)';
    ctx.lineWidth = 1.5;
    const y = (i / 28) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.35, y + 4, w * 0.65, y - 4, w, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCoordinateSpriteTexture(label: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#d9f1f7';
  ctx.font = '800 34px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Klasik Staunton 3D Satranç Taş Modelleri (Prosedürel LatheGeometry + detaylı taç/at başı).
 * Harici 3D dosya yükü olmadan keskin ve ayırt edici şah, vezir, kale, fil, at ve piyon.
 */
function buildPiecePrototype(
  type: ChessPieceType,
  bodyMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  const addLathe = (points: Array<[number, number]>, segs = 22) => {
    const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, segs);
    const mesh = new THREE.Mesh(geo, bodyMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  if (type === 'p') {
    // Piyon: dengeli kaide + zarif boyun + yuvarlak taç
    addLathe([
      [0.0, 0.0],
      [0.078, 0.0],
      [0.08, 0.02],
      [0.068, 0.036],
      [0.044, 0.06],
      [0.032, 0.13],
      [0.045, 0.145],
      [0.034, 0.158],
      [0.001, 0.162],
    ]);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.042, 18, 14), bodyMat);
    head.position.y = 0.195;
    head.castShadow = true;
    group.add(head);
  } else if (type === 'r') {
    // Kale: güçlü kule gövdesi + siperlikli burç dişleri
    addLathe([
      [0.0, 0.0],
      [0.086, 0.0],
      [0.088, 0.024],
      [0.072, 0.044],
      [0.052, 0.07],
      [0.046, 0.195],
      [0.068, 0.212],
      [0.068, 0.242],
      [0.048, 0.242],
      [0.048, 0.224],
      [0.0, 0.224],
    ]);
    // 6 burç dişi
    const merlonGeo = new THREE.BoxGeometry(0.024, 0.028, 0.022);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const m = new THREE.Mesh(merlonGeo, bodyMat);
      m.position.set(Math.cos(a) * 0.056, 0.254, Math.sin(a) * 0.056);
      m.rotation.y = -a;
      m.castShadow = true;
      group.add(m);
    }
  } else if (type === 'n') {
    // At: tornalanmış taban + kavisli at boynu, başı, yelesi ve kulakları
    addLathe([
      [0.0, 0.0],
      [0.086, 0.0],
      [0.088, 0.024],
      [0.072, 0.044],
      [0.056, 0.068],
      [0.052, 0.085],
      [0.0, 0.085],
    ]);

    const horseShape = new THREE.Shape();
    horseShape.moveTo(-0.045, 0.078);
    horseShape.lineTo(0.048, 0.078);
    horseShape.quadraticCurveTo(0.055, 0.14, 0.032, 0.185);
    horseShape.lineTo(0.068, 0.198); // burun
    horseShape.quadraticCurveTo(0.072, 0.225, 0.042, 0.242);
    horseShape.lineTo(0.015, 0.278); // kulak ucu
    horseShape.lineTo(-0.008, 0.258);
    horseShape.quadraticCurveTo(-0.058, 0.235, -0.056, 0.165); // yele kavisi
    horseShape.quadraticCurveTo(-0.054, 0.11, -0.045, 0.078);

    const extrudeGeo = new THREE.ExtrudeGeometry(horseShape, {
      depth: 0.054,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 3,
    });
    extrudeGeo.translate(0, 0, -0.027);
    const horseMesh = new THREE.Mesh(extrudeGeo, bodyMat);
    horseMesh.rotation.y = Math.PI / 2;
    horseMesh.castShadow = true;
    horseMesh.receiveShadow = true;
    group.add(horseMesh);
  } else if (type === 'b') {
    // Fil: uzun ince gövde + başlık + tepe küreciği + ince yaka halkası
    addLathe([
      [0.0, 0.0],
      [0.086, 0.0],
      [0.088, 0.024],
      [0.07, 0.046],
      [0.046, 0.076],
      [0.035, 0.188],
      [0.054, 0.202],
      [0.04, 0.214],
      [0.056, 0.252],
      [0.042, 0.295],
      [0.014, 0.322],
      [0.0, 0.326],
    ]);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), accentMat);
    finial.position.y = 0.336;
    finial.castShadow = true;
    group.add(finial);
  } else if (type === 'q') {
    // Vezir: uzun zarif siluet + taç halkası + 6 inci ucu + tepe küresi
    addLathe([
      [0.0, 0.0],
      [0.092, 0.0],
      [0.094, 0.026],
      [0.076, 0.05],
      [0.048, 0.085],
      [0.036, 0.225],
      [0.06, 0.242],
      [0.044, 0.256],
      [0.068, 0.305],
      [0.054, 0.332],
      [0.022, 0.345],
      [0.0, 0.348],
    ]);
    const crownBeadGeo = new THREE.SphereGeometry(0.013, 10, 10);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const bead = new THREE.Mesh(crownBeadGeo, accentMat);
      bead.position.set(Math.cos(a) * 0.056, 0.338, Math.sin(a) * 0.056);
      group.add(bead);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), accentMat);
    orb.position.y = 0.366;
    orb.castShadow = true;
    group.add(orb);
  } else {
    // Şah: en uzun taş + geniş kraliyet tacı + belirgin tepe haçı
    addLathe([
      [0.0, 0.0],
      [0.096, 0.0],
      [0.098, 0.028],
      [0.08, 0.054],
      [0.052, 0.09],
      [0.038, 0.245],
      [0.064, 0.264],
      [0.048, 0.278],
      [0.072, 0.338],
      [0.058, 0.365],
      [0.024, 0.376],
      [0.0, 0.378],
    ]);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.072, 0.019), accentMat);
    crossV.position.y = 0.415;
    crossV.castShadow = true;
    group.add(crossV);

    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.018, 0.019), accentMat);
    crossH.position.y = 0.426;
    crossH.castShadow = true;
    group.add(crossH);
  }

  // Taban ince yaka vurgu halkası (beyaz/siyah taş ayrımını ve şıklığı güçlendirir)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.0055, 8, 22), accentMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.032;
  group.add(ring);

  return group;
}

export const ChessCanvas3D = forwardRef<ChessCanvas3DHandle, ChessCanvas3DProps>(
  function ChessCanvas3D(
    {
      fen,
      perspective,
      selectedSquare,
      legalMovesForSelected,
      lastMoveFrom,
      lastMoveTo,
      checkedColor,
      lastAnimMove,
      showCoordinates,
      onSquareTap,
      onReady,
      onWebGLError,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    const propsRef = useRef({
      fen,
      perspective,
      selectedSquare,
      legalMovesForSelected,
      lastMoveFrom,
      lastMoveTo,
      checkedColor,
      lastAnimMove,
      showCoordinates,
      onSquareTap,
    });
    propsRef.current = {
      fen,
      perspective,
      selectedSquare,
      legalMovesForSelected,
      lastMoveFrom,
      lastMoveTo,
      checkedColor,
      lastAnimMove,
      showCoordinates,
      onSquareTap,
    };

    const defaultThetaFor = (p: ChessColor) => (p === 'w' ? Math.PI / 2 + 0.18 : -Math.PI / 2 + 0.18);

    const camRef = useRef({
      theta: defaultThetaFor(perspective),
      phi: 0.78,
      radius: 3.15,
      targetTheta: defaultThetaFor(perspective),
      targetPhi: 0.78,
      targetRadius: 3.15,
    });

    // Perspektif (beyaz/siyah) değiştiğinde kamerayı oyuncunun kendi rengine çevir
    useEffect(() => {
      camRef.current.targetTheta = defaultThetaFor(perspective);
      camRef.current.targetPhi = 0.78;
    }, [perspective]);

    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        const container = mountRef.current;
        const isPortrait = container ? container.clientWidth < container.clientHeight : true;
        camRef.current.targetTheta = defaultThetaFor(propsRef.current.perspective);
        camRef.current.targetPhi = 0.78;
        camRef.current.targetRadius = isPortrait ? 4.05 : 3.05;
      },
      zoomBy: (delta: number) => {
        camRef.current.targetRadius = Math.max(2.15, Math.min(4.95, camRef.current.targetRadius + delta));
      },
    }));

    // Taşları & animasyonları güncelleyen tetikleyici ref
    const syncBoardFnRef = useRef<(() => void) | null>(null);
    const lastAnimatedKeyRef = useRef<string | null>(null);

    useEffect(() => {
      syncBoardFnRef.current?.();
    }, [fen, selectedSquare, legalMovesForSelected, lastMoveFrom, lastMoveTo, checkedColor, lastAnimMove, showCoordinates]);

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

      const initW = container.clientWidth || 360;
      const initH = Math.max(1, container.clientHeight || 420);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(initW, initH);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        onWebGLError?.('3D satranç tahtası geçici olarak sıfırlandı. Tekrar deneyebilirsin.');
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      // SAHNE — Şık, hafif loş, Reka paletiyle uyumlu salon atmosferi
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#192128');
      scene.fog = new THREE.FogExp2('#192128', 0.085);

      const initAspect = initW / initH;
      const camera = new THREE.PerspectiveCamera(initAspect < 0.85 ? 48 : 39, initAspect, 0.1, 26);
      const startRadius = initAspect < 0.85 ? 4.05 : 3.05;
      camRef.current.radius = startRadius;
      camRef.current.targetRadius = startRadius;

      // AYDINLATMA
      const hemi = new THREE.HemisphereLight('#eef7fb', '#202830', 0.78);
      scene.add(hemi);

      const mainSpot = new THREE.DirectionalLight('#fff6e5', 1.65);
      mainSpot.position.set(1.8, 3.6, 2.2);
      mainSpot.castShadow = true;
      mainSpot.shadow.mapSize.set(1024, 1024);
      mainSpot.shadow.camera.near = 0.5;
      mainSpot.shadow.camera.far = 10;
      mainSpot.shadow.camera.left = -1.6;
      mainSpot.shadow.camera.right = 1.6;
      mainSpot.shadow.camera.top = 1.6;
      mainSpot.shadow.camera.bottom = -1.6;
      mainSpot.shadow.bias = -0.0006;
      scene.add(mainSpot);

      const coolRim = new THREE.DirectionalLight('#c7e3ea', 0.58);
      coolRim.position.set(-2.2, 2.1, -2.0);
      scene.add(coolRim);

      // AHŞAP SALON MASASI
      const woodTex = createWoodBorderTexture();
      const lightMarbleTex = createMarbleSquareTexture(true);
      const darkMarbleTex = createMarbleSquareTexture(false);
      const disposableTextures: THREE.Texture[] = [woodTex, lightMarbleTex, darkMarbleTex];

      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.14, 3.2),
        new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.44, metalness: 0.08 })
      );
      tableTop.position.y = -0.14;
      tableTop.receiveShadow = true;
      scene.add(tableTop);

      // TAŞ / MERMER ÇERÇEVE (üst yüzeyi y = -0.0055 -> 64 karenin kesin altında)
      const boardFrame = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SPAN + 0.24, 0.075, BOARD_SPAN + 0.24),
        new THREE.MeshStandardMaterial({
          color: '#34414c',
          roughness: 0.34,
          metalness: 0.2,
        })
      );
      boardFrame.position.y = -0.043;
      boardFrame.receiveShadow = true;
      boardFrame.castShadow = true;
      scene.add(boardFrame);

      // İnce gümüş-buz kenar şeridi (#C7E3EA) — üst yüzeyi y = -0.003 (karelerin y = 0.000 yüzeyinin ALTINDA, yalnız dış kenarda görünür!)
      const trimMat = new THREE.MeshStandardMaterial({
        color: '#c7e3ea',
        roughness: 0.28,
        metalness: 0.52,
      });
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SPAN + 0.04, 0.008, BOARD_SPAN + 0.04),
        trimMat
      );
      trim.position.y = -0.007;
      scene.add(trim);

      // 64 SİYAH-BEYAZ MERMER KARE (üst yüzeyi tam y = 0.000 — kesinlikle en üstte!)
      const lightSqMat = new THREE.MeshStandardMaterial({
        map: lightMarbleTex,
        roughness: 0.24,
        metalness: 0.06,
      });
      const darkSqMat = new THREE.MeshStandardMaterial({
        map: darkMarbleTex,
        roughness: 0.28,
        metalness: 0.08,
      });
      const sqGeo = new THREE.BoxGeometry(SQUARE_SIZE, 0.016, SQUARE_SIZE);
      const squareMeshes: THREE.Mesh[] = [];

      for (let i = 0; i < 64; i += 1) {
        const { row, col } = indexToRowCol(i);
        const isLight = (row + col) % 2 === 0;
        const sqMesh = new THREE.Mesh(sqGeo, isLight ? lightSqMat : darkSqMat);
        const pos = squareIndexToWorld(i);
        sqMesh.position.set(pos.x, -0.008, pos.z);
        sqMesh.receiveShadow = true;
        sqMesh.userData = { square: indexToSquare(i) };
        scene.add(sqMesh);
        squareMeshes.push(sqMesh);
      }

      // KOORDİNAT ETİKETLERİ (a-h, 1-8)
      const coordsGroup = new THREE.Group();
      scene.add(coordsGroup);
      const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      const coordGeo = new THREE.PlaneGeometry(0.11, 0.11);
      for (let i = 0; i < 8; i += 1) {
        const fTex = createCoordinateSpriteTexture(files[i]);
        disposableTextures.push(fTex);
        const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: true, opacity: 0.72 });
        const x = (i - 3.5) * SQUARE_SIZE;
        const mBot = new THREE.Mesh(coordGeo, fMat);
        mBot.rotation.x = -Math.PI / 2;
        mBot.position.set(x, 0.003, BOARD_SPAN / 2 + 0.075);
        coordsGroup.add(mBot);

        const mTop = new THREE.Mesh(coordGeo, fMat);
        mTop.rotation.x = -Math.PI / 2;
        mTop.rotation.z = Math.PI;
        mTop.position.set(x, 0.003, -BOARD_SPAN / 2 - 0.075);
        coordsGroup.add(mTop);

        const rTex = createCoordinateSpriteTexture(String(8 - i));
        disposableTextures.push(rTex);
        const rMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, opacity: 0.72 });
        const z = (i - 3.5) * SQUARE_SIZE;
        const mLeft = new THREE.Mesh(coordGeo, rMat);
        mLeft.rotation.x = -Math.PI / 2;
        mLeft.position.set(-BOARD_SPAN / 2 - 0.075, 0.003, z);
        coordsGroup.add(mLeft);

        const mRight = new THREE.Mesh(coordGeo, rMat);
        mRight.rotation.x = -Math.PI / 2;
        mRight.rotation.z = Math.PI;
        mRight.position.set(BOARD_SPAN / 2 + 0.075, 0.003, z);
        coordsGroup.add(mRight);
      }

      // VURGU KATMANI (Son hamle, Seçili kare, Yasal hamleler, Şah tehdidi)
      const highlightsGroup = new THREE.Group();
      scene.add(highlightsGroup);

      const tileHighlightGeo = new THREE.PlaneGeometry(SQUARE_SIZE * 0.94, SQUARE_SIZE * 0.94);
      const legalDotGeo = new THREE.CircleGeometry(SQUARE_SIZE * 0.16, 20);
      const legalCaptureRingGeo = new THREE.RingGeometry(SQUARE_SIZE * 0.33, SQUARE_SIZE * 0.44, 28);

      const lastMoveMat = new THREE.MeshBasicMaterial({
        color: '#b8d6e0',
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      const selectedMat = new THREE.MeshBasicMaterial({
        color: '#d9f1f7',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const legalDotMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const legalCapMat = new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const checkMat = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });

      const checkRingMesh = new THREE.Mesh(tileHighlightGeo, checkMat);
      checkRingMesh.rotation.x = -Math.PI / 2;
      checkRingMesh.position.y = 0.004;
      checkRingMesh.visible = false;
      scene.add(checkRingMesh);

      // TAŞ MATERYALLERİ (Siyah-beyaz kareli tahtada net ayrışan sıcak fildişi beyaz & parlak oniks siyah)
      const whitePieceMat = new THREE.MeshPhysicalMaterial({
        color: '#f8f4ea',
        roughness: 0.16,
        metalness: 0.04,
        clearcoat: 0.78,
        clearcoatRoughness: 0.12,
      });
      const whiteAccentMat = new THREE.MeshStandardMaterial({
        color: '#c9b182',
        roughness: 0.26,
        metalness: 0.58,
      });
      const blackPieceMat = new THREE.MeshPhysicalMaterial({
        color: '#262d36',
        roughness: 0.18,
        metalness: 0.18,
        clearcoat: 0.88,
        clearcoatRoughness: 0.1,
      });
      const blackAccentMat = new THREE.MeshStandardMaterial({
        color: '#c7e3ea',
        roughness: 0.22,
        metalness: 0.68,
      });

      // Taş prototipleri (tek kez oluşturulur, klonlanarak 60 FPS performans sağlar)
      const pieceProtos = new Map<string, THREE.Group>();
      const pieceTypes: ChessPieceType[] = ['p', 'r', 'n', 'b', 'q', 'k'];
      for (const c of ['w', 'b'] as ChessColor[]) {
        for (const t of pieceTypes) {
          pieceProtos.set(
            `${c}_${t}`,
            buildPiecePrototype(
              t,
              c === 'w' ? whitePieceMat : blackPieceMat,
              c === 'w' ? whiteAccentMat : blackAccentMat
            )
          );
        }
      }

      const piecesGroup = new THREE.Group();
      scene.add(piecesGroup);

      // Aktif animasyonlar (düzgün 3D ilerleme + at sıçraması + yakalama yükselme-sönüm)
      interface ActivePieceAnim {
        mesh: THREE.Group;
        startX: number;
        startZ: number;
        endX: number;
        endZ: number;
        arcHeight: number;
        progress: number;
        duration: number;
      }
      interface CaptureFadeAnim {
        mesh: THREE.Group;
        progress: number;
      }
      const activeAnims: ActivePieceAnim[] = [];
      const captureAnims: CaptureFadeAnim[] = [];

      const rebuildBoardVisuals = () => {
        const p = propsRef.current;
        coordsGroup.visible = p.showCoordinates;

        // 1) Vurguları yeniden kur
        while (highlightsGroup.children.length > 0) {
          highlightsGroup.remove(highlightsGroup.children[0]);
        }

        const addTileOverlay = (sq: string | null, mat: THREE.Material, y = 0.0022) => {
          if (!sq) return;
          const idx = squareToIndex(sq);
          if (idx < 0) return;
          const pos = squareIndexToWorld(idx);
          const m = new THREE.Mesh(tileHighlightGeo, mat);
          m.rotation.x = -Math.PI / 2;
          m.position.set(pos.x, y, pos.z);
          highlightsGroup.add(m);
        };

        addTileOverlay(p.lastMoveFrom, lastMoveMat, 0.002);
        addTileOverlay(p.lastMoveTo, lastMoveMat, 0.002);
        addTileOverlay(p.selectedSquare, selectedMat, 0.0028);

        // Yasal hedef kareleri işaretle
        const seenTargets = new Set<string>();
        for (const mv of p.legalMovesForSelected) {
          if (seenTargets.has(mv.to)) continue;
          seenTargets.add(mv.to);
          const idx = squareToIndex(mv.to);
          if (idx < 0) continue;
          const pos = squareIndexToWorld(idx);
          const isCap = Boolean(mv.captured || mv.isEnPassant);
          const marker = new THREE.Mesh(
            isCap ? legalCaptureRingGeo : legalDotGeo,
            isCap ? legalCapMat : legalDotMat
          );
          marker.rotation.x = -Math.PI / 2;
          marker.position.set(pos.x, 0.0042, pos.z);
          highlightsGroup.add(marker);
        }

        // Şah çekilen şah karesi
        const parsed = parseFen(p.fen);
        if (p.checkedColor) {
          const kingIdx = findKingIndex(parsed.board, p.checkedColor);
          if (kingIdx >= 0) {
            const kPos = squareIndexToWorld(kingIdx);
            checkRingMesh.position.set(kPos.x, 0.0036, kPos.z);
            checkRingMesh.visible = true;
          } else {
            checkRingMesh.visible = false;
          }
        } else {
          checkRingMesh.visible = false;
        }

        // 2) Taşları yerleştir
        while (piecesGroup.children.length > 0) {
          piecesGroup.remove(piecesGroup.children[0]);
        }
        activeAnims.length = 0;

        const anim =
          p.lastAnimMove && p.lastAnimMove.key !== lastAnimatedKeyRef.current
            ? p.lastAnimMove
            : null;
        if (anim) {
          lastAnimatedKeyRef.current = anim.key;
        }

        for (let i = 0; i < 64; i += 1) {
          const piece = parsed.board[i];
          if (!piece) continue;
          const proto = pieceProtos.get(`${piece.color}_${piece.type}`);
          if (!proto) continue;

          const mesh = proto.clone();
          const pos = squareIndexToWorld(i);
          const sq = indexToSquare(i);
          const isSelectedPiece = sq === p.selectedSquare;

          mesh.position.set(pos.x, isSelectedPiece ? 0.032 : 0, pos.z);
          if (piece.type === 'n') {
            mesh.rotation.y = piece.color === 'w' ? Math.PI : 0;
          }
          mesh.userData = { square: sq };
          piecesGroup.add(mesh);

          // Son hamle hareket animasyonu (tahtanın üstünden akıcı geçiş)
          if (anim && sq === anim.to) {
            const fromIdx = squareToIndex(anim.from);
            if (fromIdx >= 0) {
              const startPos = squareIndexToWorld(fromIdx);
              mesh.position.set(startPos.x, 0, startPos.z);
              activeAnims.push({
                mesh,
                startX: startPos.x,
                startZ: startPos.z,
                endX: pos.x,
                endZ: pos.z,
                arcHeight: anim.piece === 'n' ? 0.22 : 0.035,
                progress: 0,
                duration: anim.piece === 'n' ? 0.34 : 0.25,
              });
            }
          }

          // Rok sırasında kaleyi de eş zamanlı kaydır
          if (anim && (anim.isCastleKingSide || anim.isCastleQueenSide)) {
            const rankNum = anim.color === 'w' ? '1' : '8';
            const rookFrom = anim.isCastleKingSide ? `h${rankNum}` : `a${rankNum}`;
            const rookTo = anim.isCastleKingSide ? `f${rankNum}` : `d${rankNum}`;
            if (sq === rookTo) {
              const rFromIdx = squareToIndex(rookFrom);
              if (rFromIdx >= 0) {
                const startPos = squareIndexToWorld(rFromIdx);
                mesh.position.set(startPos.x, 0, startPos.z);
                activeAnims.push({
                  mesh,
                  startX: startPos.x,
                  startZ: startPos.z,
                  endX: pos.x,
                  endZ: pos.z,
                  arcHeight: 0.02,
                  progress: 0,
                  duration: 0.3,
                });
              }
            }
          }
        }

        // Yakalanan rakip taş için kısa ve temiz yükselme-kaybolma animasyonu
        if (anim && anim.captured) {
          const capColor: ChessColor = anim.color === 'w' ? 'b' : 'w';
          const capProto = pieceProtos.get(`${capColor}_${anim.captured}`);
          const capSq = anim.capturedSquare || anim.to;
          const capIdx = squareToIndex(capSq);
          if (capProto && capIdx >= 0) {
            const capMesh = capProto.clone();
            const cPos = squareIndexToWorld(capIdx);
            capMesh.position.set(cPos.x, 0, cPos.z);
            scene.add(capMesh);
            captureAnims.push({ mesh: capMesh, progress: 0 });
          }
        }
      };

      syncBoardFnRef.current = rebuildBoardVisuals;
      rebuildBoardVisuals();

      // RAYCASTING + SINIRLI KAMERA DÖNDÜRME / YAKINLAŞMA + KARE DOKUNMA
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const pointerState = {
        downId: -1,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        moved: false,
        activePointers: new Map<number, { x: number; y: number }>(),
        pinchStartDist: 0,
        pinchStartRadius: 3.15,
      };

      const pickSquareAt = (clientX: number, clientY: number): string | null => {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        // Önce taşların kapladığı alana, sonra karelere ışın at
        const pieceHits = raycaster.intersectObjects(piecesGroup.children, true);
        if (pieceHits.length > 0) {
          let obj: THREE.Object3D | null = pieceHits[0].object;
          while (obj) {
            if (typeof obj.userData?.square === 'string') return obj.userData.square;
            obj = obj.parent;
          }
        }
        const sqHits = raycaster.intersectObjects(squareMeshes, false);
        if (sqHits.length > 0 && typeof sqHits[0].object.userData?.square === 'string') {
          return sqHits[0].object.userData.square;
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        renderer.domElement.setPointerCapture(e.pointerId);
        pointerState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (pointerState.activePointers.size === 2) {
          const pts = Array.from(pointerState.activePointers.values());
          pointerState.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pointerState.pinchStartRadius = camRef.current.targetRadius;
          pointerState.moved = true;
          return;
        }

        pointerState.downId = e.pointerId;
        pointerState.startX = e.clientX;
        pointerState.startY = e.clientY;
        pointerState.lastX = e.clientX;
        pointerState.lastY = e.clientY;
        pointerState.moved = false;
      };

      const onPointerMove = (e: PointerEvent) => {
        if (pointerState.activePointers.has(e.pointerId)) {
          pointerState.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (pointerState.activePointers.size === 2 && pointerState.pinchStartDist > 10) {
          const pts = Array.from(pointerState.activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const ratio = pointerState.pinchStartDist / Math.max(10, dist);
          camRef.current.targetRadius = Math.max(
            2.15,
            Math.min(4.45, pointerState.pinchStartRadius * ratio)
          );
          return;
        }

        if (pointerState.downId !== e.pointerId) return;
        const totalMove = Math.hypot(e.clientX - pointerState.startX, e.clientY - pointerState.startY);
        if (totalMove > 7) {
          pointerState.moved = true;
        }

        if (pointerState.moved) {
          const dx = e.clientX - pointerState.lastX;
          const dy = e.clientY - pointerState.lastY;
          // Sınırlı ve rahat kamera döndürme
          const baseTheta = defaultThetaFor(propsRef.current.perspective);
          const nextTheta = camRef.current.targetTheta - dx * 0.007;
          camRef.current.targetTheta = Math.max(
            baseTheta - 1.35,
            Math.min(baseTheta + 1.35, nextTheta)
          );
          camRef.current.targetPhi = Math.max(
            0.22,
            Math.min(1.16, camRef.current.targetPhi - dy * 0.006)
          );
        }
        pointerState.lastX = e.clientX;
        pointerState.lastY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        pointerState.activePointers.delete(e.pointerId);
        if (pointerState.downId === e.pointerId) {
          if (!pointerState.moved) {
            const sq = pickSquareAt(e.clientX, e.clientY);
            if (sq) {
              propsRef.current.onSquareTap(sq);
            }
          }
          pointerState.downId = -1;
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camRef.current.targetRadius = Math.max(
          2.15,
          Math.min(4.45, camRef.current.targetRadius + e.deltaY * 0.0016)
        );
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerUp);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

      const resizeObserver = new ResizeObserver(() => {
        const w = container.clientWidth || 360;
        const h = Math.max(1, container.clientHeight || 420);
        camera.aspect = w / h;
        camera.fov = w / h < 0.85 ? 46 : 39;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // 60 FPS RENDER & ANİMASYON DÖNGÜSÜ
      let rafId = 0;
      let lastTs = performance.now();
      let readySent = false;

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const c = camRef.current;
        const k = 1 - Math.exp(-9 * dt);
        c.theta += (c.targetTheta - c.theta) * k;
        c.phi += (c.targetPhi - c.phi) * k;
        c.radius += (c.targetRadius - c.radius) * k;

        camera.position.set(
          Math.sin(c.phi) * Math.cos(c.theta) * c.radius,
          Math.cos(c.phi) * c.radius + 0.06,
          Math.sin(c.phi) * Math.sin(c.theta) * c.radius
        );
        camera.lookAt(0, 0.06, 0);

        // Taş ilerleme animasyonları (tahta yüzeyinin üstünden, asla içinden geçmez)
        for (let i = activeAnims.length - 1; i >= 0; i -= 1) {
          const a = activeAnims[i];
          a.progress = Math.min(1, a.progress + dt / a.duration);
          const ease = 1 - Math.pow(1 - a.progress, 3);
          const x = a.startX + (a.endX - a.startX) * ease;
          const z = a.startZ + (a.endZ - a.startZ) * ease;
          const y = Math.sin(a.progress * Math.PI) * a.arcHeight;
          a.mesh.position.set(x, Math.max(0, y), z);
          if (a.progress >= 1) {
            a.mesh.position.set(a.endX, 0, a.endZ);
            activeAnims.splice(i, 1);
          }
        }

        // Yakalanan taş yükselme/küçülme animasyonu
        for (let i = captureAnims.length - 1; i >= 0; i -= 1) {
          const cap = captureAnims[i];
          cap.progress = Math.min(1, cap.progress + dt * 3.8);
          cap.mesh.position.y = cap.progress * 0.28;
          const sc = Math.max(0.01, 1 - cap.progress);
          cap.mesh.scale.setScalar(sc);
          if (cap.progress >= 1) {
            scene.remove(cap.mesh);
            captureAnims.splice(i, 1);
          }
        }

        // Şah tehdidi yumuşak nabız
        if (checkRingMesh.visible) {
          checkMat.opacity = 0.42 + 0.26 * Math.sin(now * 0.006);
        }

        renderer.render(scene, camera);
        if (!readySent) {
          readySent = true;
          onReady?.();
        }
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        syncBoardFnRef.current = null;
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('wheel', onWheel);
        for (const t of disposableTextures) t.dispose();
        renderer.dispose();
      };
    }, []);

    return (
      <div
        ref={mountRef}
        className="reka-chess-canvas-mount"
        aria-label="3D Satranç Tahtası"
      />
    );
  }
);
