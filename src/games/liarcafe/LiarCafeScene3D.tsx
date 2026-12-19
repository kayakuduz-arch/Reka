import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createSeatedRekaCharacterRig,
  syncCharacterBadge,
  syncCharacterCardsFan,
  updateSeatedCharacterAnimation,
  type SeatedLiarCharacterRig,
} from './liarCafeAvatars';
import { createInteractiveBomb3D, type InteractiveBombRig } from './liarCafeBomb3D';
import {
  createBombFaceplateTexture,
  createCafeBrickTextures,
  createCafeFloorTexture,
  createCardTextures,
  createCenterMedallionTexture,
  createMahoganyTableTextures,
  createNeonWallSignTexture,
} from './liarCafeTextures';
import type {
  LiarCafeCardFlightEvent,
  LiarCafeGraphicsQuality,
  LiarCafePhase,
  LiarCafeScenePlayer,
  LiarCafeWireCutEvent,
  LiarCard,
  LiarCardType,
} from './types';

export interface LiarCafeScene3DProps {
  players: LiarCafeScenePlayer[];
  phase: LiarCafePhase;
  mainCard: LiarCardType | null;
  currentTurnId: string | null;
  punishedUserId: string | null;
  winnerId: string | null;
  tablePileCount: number;
  revealedCards: LiarCard[] | null;
  cardFlight: LiarCafeCardFlightEvent | null;
  wireCutEvent: LiarCafeWireCutEvent | null;
  canLocalCutWire: boolean;
  graphicsQuality: LiarCafeGraphicsQuality;
  onCutWireClick?: (wireIndex: 0 | 1 | 2) => void;
}

interface FlyingCardAnim {
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startRot: THREE.Euler;
  endRot: THREE.Euler;
  elapsed: number;
  delay: number;
  duration: number;
}

interface RevealCardAnim {
  mesh: THREE.Mesh;
  glowRing: THREE.Mesh;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  elapsed: number;
  delay: number;
  isBluff: boolean;
}

const TABLE_Y = 0.86;
const TABLE_RADIUS = 2.02;

/**
 * Oyuncu sayısına (2–4) göre masanın etrafındaki dinamik koltuk açılarını hesaplar.
 * Yerel oyuncu daima önde (kamera koltuğu: +Z), rakipler karşı yayda (referans görsel kompozisyonu!)
 */
function computeSeatLayout(players: LiarCafeScenePlayer[]): Map<
  string,
  {
    isLocal: boolean;
    seatPos: THREE.Vector3;
    lookYaw: number;
    bombPos: THREE.Vector3;
    bombYaw: number;
    handOrigin: THREE.Vector3;
  }
> {
  const map = new Map<
    string,
    {
      isLocal: boolean;
      seatPos: THREE.Vector3;
      lookYaw: number;
      bombPos: THREE.Vector3;
      bombYaw: number;
      handOrigin: THREE.Vector3;
    }
  >();

  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const localIdx = Math.max(
    0,
    ordered.findIndex((p) => p.isLocal)
  );
  // Yerel oyuncudan başlayarak saat yönünde sırala
  const rotated: LiarCafeScenePlayer[] = [];
  for (let i = 0; i < ordered.length; i += 1) {
    rotated.push(ordered[(localIdx + i) % ordered.length]);
  }

  const localPlayer = rotated[0];
  if (localPlayer) {
    map.set(localPlayer.id, {
      isLocal: true,
      seatPos: new THREE.Vector3(0, 0, 2.68),
      lookYaw: Math.PI,
      // Yerel oyuncunun kişisel kırmızı bombası masanın ön-sağ kenarında net görünür!
      bombPos: new THREE.Vector3(0.58, TABLE_Y + 0.004, 1.38),
      bombYaw: -0.26,
      handOrigin: new THREE.Vector3(0, 1.32, 2.15),
    });
  }

  const opponents = rotated.slice(1);
  // 2 kişi: [0], 3 kişi (varsayılan): [-37°, +37°], 4 kişi: [-54°, 0°, +54°]
  const arcAnglesDeg =
    opponents.length <= 1
      ? [0]
      : opponents.length === 2
        ? [-37, 37]
        : [-54, 0, 54];

  opponents.forEach((op, idx) => {
    const deg = arcAnglesDeg[idx] ?? 0;
    const rad = (deg * Math.PI) / 180;
    const seatR = 2.52;
    const sx = Math.sin(rad) * seatR;
    const sz = -Math.cos(rad) * seatR;
    const lookYaw = Math.atan2(-sx, -sz);

    // Rakibin bombası kendi önündeki masa diliminde, merkeze ve kameraya dönük
    const bombAngle = rad + (deg < 0 ? 0.17 : deg > 0 ? -0.17 : 0.24);
    const bombR = 1.34;
    const bx = Math.sin(bombAngle) * bombR;
    const bz = -Math.cos(bombAngle) * bombR;
    const bombYaw = Math.atan2(-bx, 2.8 - bz);

    const handOrigin = new THREE.Vector3(sx * 0.72, 1.36, sz * 0.72);

    map.set(op.id, {
      isLocal: false,
      seatPos: new THREE.Vector3(sx, 0, sz),
      lookYaw,
      bombPos: new THREE.Vector3(bx, TABLE_Y + 0.004, bz),
      bombYaw,
      handOrigin,
    });
  });

  return map;
}

export function LiarCafeScene3D({
  players,
  phase,
  mainCard,
  currentTurnId,
  punishedUserId,
  winnerId,
  tablePileCount,
  revealedCards,
  cardFlight,
  wireCutEvent,
  canLocalCutWire,
  graphicsQuality,
  onCutWireClick,
}: LiarCafeScene3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  // Canlı durumları ref'te tut — sahneyi sıfırlamadan 60 FPS güncelleme!
  const stateRef = useRef({
    players,
    phase,
    mainCard,
    currentTurnId,
    punishedUserId,
    winnerId,
    tablePileCount,
    revealedCards,
    canLocalCutWire,
    graphicsQuality,
  });
  stateRef.current = {
    players,
    phase,
    mainCard,
    currentTurnId,
    punishedUserId,
    winnerId,
    tablePileCount,
    revealedCards,
    canLocalCutWire,
    graphicsQuality,
  };

  const onCutWireRef = useRef(onCutWireClick);
  onCutWireRef.current = onCutWireClick;

  // Olay tetikleyicileri (uçan kartlar, kablo kesme, patlama sarsıntısı)
  const pendingFlightRef = useRef<LiarCafeCardFlightEvent | null>(null);
  const lastProcessedFlightKeyRef = useRef<string>('');
  const pendingWireCutRef = useRef<LiarCafeWireCutEvent | null>(null);
  const lastProcessedWireKeyRef = useRef<string>('');

  useEffect(() => {
    if (cardFlight && cardFlight.key !== lastProcessedFlightKeyRef.current) {
      pendingFlightRef.current = cardFlight;
    }
  }, [cardFlight]);

  useEffect(() => {
    if (wireCutEvent && wireCutEvent.key !== lastProcessedWireKeyRef.current) {
      pendingWireCutRef.current = wireCutEvent;
    }
  }, [wireCutEvent]);

  // Oyuncu kadrosu değiştiğinde koltuk/avatar kurulumunu yenile
  const rosterSignature = players
    .map((p) => `${p.id}:${p.seatIndex}:${p.isLocal ? 1 : 0}`)
    .sort()
    .join('|');

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const quality = stateRef.current.graphicsQuality;
    const isHigh = quality === 'high';
    const isMed = quality === 'medium';
    const shadowsEnabled = quality !== 'low';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0814');
    scene.fog = new THREE.FogExp2('#100a1a', 0.042);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(200, container.clientHeight);
    const aspect = w / h;
    const baseFov = aspect < 0.85 ? 58 : aspect < 1.25 ? 50 : 44;

    const camera = new THREE.PerspectiveCamera(baseFov, aspect, 0.1, 45);
    const camPos = new THREE.Vector3(0, 2.24, 3.16);
    const camLook = new THREE.Vector3(0, 1.06, -0.45);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const renderer = new THREE.WebGLRenderer({
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
    });
    const dprCap = isHigh ? 2 : isMed ? 1.5 : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];
    const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // PBR Gerçekçi Yansımalar (RoomEnvironment + PMREM)
    let pmremGen: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    if (quality !== 'low') {
      pmremGen = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmremGen.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = isHigh ? 0.55 : 0.4;
      roomEnv.dispose();
    }

    // ── DOKULAR ──
    const mahogany = createMahoganyTableTextures();
    const brick = createCafeBrickTextures();
    const floorTex = createCafeFloorTexture();
    const cardTex = createCardTextures();
    const medallionTex = createCenterMedallionTexture();
    const neonSignTex = createNeonWallSignTexture();
    const bombFaceTex = createBombFaceplateTexture();
    disposables.push(
      mahogany.map,
      mahogany.bumpMap,
      mahogany.roughnessMap,
      brick.map,
      brick.bumpMap,
      floorTex,
      cardTex.back,
      cardTex.faces.sun,
      cardTex.faces.moon,
      cardTex.faces.star,
      medallionTex,
      neonSignTex,
      bombFaceTex
    );

    // ── GELİŞMİŞ KAFE IŞIKLANDIRMASI (Sıcak avize + Magenta/Cyan Neon + Mum Titreşimi) ──
    const hemi = new THREE.HemisphereLight('#f6d8ff', '#24131c', 0.65);
    scene.add(hemi);

    // Ana tavan avizesi spot ışığı (yumuşak gölge kaynağı)
    const overheadSpot = new THREE.SpotLight('#ffcf87', 19, 18, Math.PI * 0.44, 0.62, 1.35);
    overheadSpot.position.set(0, 4.45, 0.2);
    overheadSpot.target.position.set(0, TABLE_Y, 0);
    if (shadowsEnabled) {
      overheadSpot.castShadow = true;
      const smSize = isHigh ? 2048 : 1024;
      overheadSpot.shadow.mapSize.set(smSize, smSize);
      overheadSpot.shadow.bias = -0.0004;
      overheadSpot.shadow.normalBias = 0.025;
      overheadSpot.shadow.radius = 3.5;
    }
    scene.add(overheadSpot, overheadSpot.target);

    // Ön sıcak dolgu ışığı (karakter yüzleri karanlık kalmasın)
    const faceFill = new THREE.DirectionalLight('#ffd7b5', 0.85);
    faceFill.position.set(0.4, 2.8, 4.2);
    scene.add(faceFill);

    // Arka duvar pembe/magenta neon ışık yansıması
    const neonPinkLight = new THREE.PointLight('#ec4899', 6.5, 13, 1.6);
    neonPinkLight.position.set(-0.6, 2.9, -4.8);
    scene.add(neonPinkLight);

    // Bar tarafı turkuaz/cyan neon vurgu ışığı
    const neonCyanLight = new THREE.PointLight('#22d3ee', 5.2, 12, 1.6);
    neonCyanLight.position.set(-4.2, 2.3, -4.2);
    scene.add(neonCyanLight);

    // Sağ salon sıcak kehribar aplik ışığı
    const loungeAmberLight = new THREE.PointLight('#f59e0b', 4.6, 11, 1.6);
    loungeAmberLight.position.set(4.1, 2.35, -3.5);
    scene.add(loungeAmberLight);

    // Masa üstü mum ışığı (hafif titreşir)
    const candleLight = new THREE.PointLight('#ff9f43', 1.85, 4.4, 2);
    candleLight.position.set(-0.72, TABLE_Y + 0.34, 0.48);
    scene.add(candleLight);

    // ── 1) TAM MODELLENMİŞ 3D KAFE SALONU (Boş arka plan YOK!) ──
    const roomGroup = new THREE.Group();
    scene.add(roomGroup);

    const floorMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(18, 18)),
      track(
        new THREE.MeshStandardMaterial({
          map: floorTex,
          roughness: 0.56,
          metalness: 0.08,
        })
      )
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    roomGroup.add(floorMesh);

    const wallMat = track(
      new THREE.MeshStandardMaterial({
        map: brick.map,
        bumpMap: brick.bumpMap,
        bumpScale: 0.04,
        roughness: 0.84,
        metalness: 0.05,
      })
    );
    const darkWoodMat = track(
      new THREE.MeshStandardMaterial({
        color: '#28140f',
        roughness: 0.45,
        metalness: 0.1,
      })
    );
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: '#e5b24c',
        roughness: 0.24,
        metalness: 0.86,
      })
    );

    // Arka ve yan tuğla duvarlar
    const backWall = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 6.2)), wallMat);
    backWall.position.set(0, 3.1, -6.8);
    roomGroup.add(backWall);

    const leftWall = new THREE.Mesh(track(new THREE.PlaneGeometry(15, 6.2)), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-7.6, 3.1, -0.5);
    roomGroup.add(leftWall);

    const rightWall = new THREE.Mesh(track(new THREE.PlaneGeometry(15, 6.2)), wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(7.6, 3.1, -0.5);
    roomGroup.add(rightWall);

    // Alt ahşap lambri duvar panelleri + tavan kirişleri
    const wainscot = new THREE.Mesh(track(new THREE.BoxGeometry(16, 1.35, 0.14)), darkWoodMat);
    wainscot.position.set(0, 0.67, -6.72);
    roomGroup.add(wainscot);

    for (let cx = -6; cx <= 6; cx += 3) {
      const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 6, 0.28)), darkWoodMat);
      pillar.position.set(cx, 3, -6.65);
      roomGroup.add(pillar);
    }

    // Arka duvar ikonik neon çift maske tabelası (referans görsel!)
    const neonSignMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.15, 2.15)),
      track(
        new THREE.MeshBasicMaterial({
          map: neonSignTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    neonSignMesh.position.set(0, 2.9, -6.58);
    roomGroup.add(neonSignMesh);

    // Neon tavan kenar mor şerit ışığı
    const neonStripMat = track(
      new THREE.MeshStandardMaterial({
        color: '#f0abfc',
        emissive: '#d946ef',
        emissiveIntensity: 2.2,
      })
    );
    const ceilingNeonL = new THREE.Mesh(track(new THREE.BoxGeometry(6.5, 0.055, 0.055)), neonStripMat);
    ceilingNeonL.position.set(-4.2, 4.85, -6.5);
    const ceilingNeonR = new THREE.Mesh(track(new THREE.BoxGeometry(6.5, 0.055, 0.055)), neonStripMat);
    ceilingNeonR.position.set(4.2, 4.85, -6.5);
    roomGroup.add(ceilingNeonL, ceilingNeonR);

    // ── ARKA SOL: IŞIKLI KAFE BAR TEZGAHI & ŞİŞE RAFLARI ──
    const barGroup = new THREE.Group();
    barGroup.position.set(-4.4, 0, -5.2);
    barGroup.rotation.y = 0.28;
    roomGroup.add(barGroup);

    const barCounter = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 1.12, 0.85)), darkWoodMat);
    barCounter.position.set(0, 0.56, 0.9);
    barGroup.add(barCounter);

    const barTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.96, 0.08, 0.98)),
      track(new THREE.MeshStandardMaterial({ color: '#45241a', roughness: 0.26, metalness: 0.14 }))
    );
    barTop.position.set(0, 1.15, 0.9);
    barGroup.add(barTop);

    const barGlowStrip = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.65, 0.06, 0.05)),
      track(new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 2.4 }))
    );
    barGlowStrip.position.set(0, 1.04, 1.34);
    barGroup.add(barGlowStrip);

    // 3 katlı ışıklı raf ve renkli cam şişeler
    const bottleColors = ['#f59e0b', '#ef4444', '#10b981', '#38bdf8', '#c084fc', '#fde047'];
    const bottleBodyGeo = track(new THREE.CylinderGeometry(0.055, 0.062, 0.34, 10));
    const bottleNeckGeo = track(new THREE.CylinderGeometry(0.022, 0.032, 0.13, 8));
    const bottleMats = bottleColors.map((col) =>
      track(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.18,
          roughness: 0.12,
          metalness: 0.1,
          transparent: true,
          opacity: 0.86,
        })
      )
    );

    const shelfGlowMat = track(
      new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#f59e0b', emissiveIntensity: 1.5 })
    );
    const shelfCount = quality === 'low' ? 2 : 3;
    for (let s = 0; s < shelfCount; s += 1) {
      const sy = 1.65 + s * 0.62;
      const shelf = new THREE.Mesh(track(new THREE.BoxGeometry(3.5, 0.06, 0.36)), darkWoodMat);
      shelf.position.set(0, sy, -0.55);
      barGroup.add(shelf);

      const ledLine = new THREE.Mesh(track(new THREE.BoxGeometry(3.3, 0.025, 0.03)), shelfGlowMat);
      ledLine.position.set(0, sy - 0.04, -0.45);
      barGroup.add(ledLine);

      const bottlesPerRow = quality === 'low' ? 5 : 8;
      for (let b = 0; b < bottlesPerRow; b += 1) {
        const bx = -1.45 + (b / Math.max(1, bottlesPerRow - 1)) * 2.9;
        const bm = bottleMats[(s * 5 + b) % bottleMats.length];
        const body = new THREE.Mesh(bottleBodyGeo, bm);
        body.position.set(bx, sy + 0.2, -0.55 + ((b % 2) * 0.05 - 0.02));
        const neck = new THREE.Mesh(bottleNeckGeo, bm);
        neck.position.set(bx, sy + 0.42, body.position.z);
        barGroup.add(body, neck);
      }
    }

    // ── ARKA SAĞ: PELÜŞ KAFE OTURMA KÖŞESİ & DEKORASYON ──
    const loungeGroup = new THREE.Group();
    loungeGroup.position.set(3.55, 0, -4.9);
    loungeGroup.rotation.y = -0.32;
    roomGroup.add(loungeGroup);

    const velvetSofaMat = track(
      new THREE.MeshStandardMaterial({ color: '#6b182c', roughness: 0.78, metalness: 0.05 })
    );
    const sofaSeat = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.48, 0.85)), velvetSofaMat);
    sofaSeat.position.set(0, 0.36, 0);
    const sofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.78, 0.24)), velvetSofaMat);
    sofaBack.position.set(0, 0.88, -0.34);
    loungeGroup.add(sofaSeat, sofaBack);

    // Küçük arka kafe sehpası & sıcak masa lambası
    const sideTable = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 18)), darkWoodMat);
    sideTable.position.set(-0.2, 0.66, 0.95);
    const sideLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.14, 0.66, 10)), brassMat);
    sideLeg.position.set(-0.2, 0.33, 0.95);
    const miniLamp = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.08, 0.11, 0.16, 12)),
      track(new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 2.2 }))
    );
    miniLamp.position.set(-0.2, 0.77, 0.95);
    loungeGroup.add(sideTable, sideLeg, miniLamp);

    // Sıcak sarkıt kafe lambaları + saksı bitkileri
    const pendantMat = track(
      new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#fbbf24', emissiveIntensity: 2.1 })
    );
    const leafMat = track(
      new THREE.MeshStandardMaterial({ color: '#1f5a38', roughness: 0.68, metalness: 0.04 })
    );
    for (const px of [-4.6, 3.8, 5.4]) {
      const cord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.01, 1.5, 6)), darkWoodMat);
      cord.position.set(px, 4.5, -4.4);
      const shade = new THREE.Mesh(track(new THREE.ConeGeometry(0.26, 0.22, 16, 1, true)), brassMat);
      shade.position.set(px, 3.74, -4.4);
      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 10, 10)), pendantMat);
      bulb.position.set(px, 3.66, -4.4);
      roomGroup.add(cord, shade, bulb);
    }

    // Arka köşede saksılı kafe bitkileri
    const potGeo = track(new THREE.CylinderGeometry(0.28, 0.2, 0.48, 12));
    const leafGeo = track(new THREE.ConeGeometry(0.15, 0.68, 6));
    for (const [plx, plz] of [
      [-6.1, -3.4],
      [5.9, -3.5],
      [1.8, -5.8],
    ]) {
      const pot = new THREE.Mesh(potGeo, darkWoodMat);
      pot.position.set(plx, 0.24, plz);
      roomGroup.add(pot);
      for (let f = 0; f < 6; f += 1) {
        const a = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(leafGeo, leafMat);
        frond.position.set(plx + Math.cos(a) * 0.14, 0.72, plz + Math.sin(a) * 0.14);
        frond.rotation.z = Math.cos(a) * 0.45;
        frond.rotation.x = Math.sin(a) * 0.45;
        roomGroup.add(frond);
      }
    }

    // ── TAVAN HALKA AVİZESİ + SARKAN YEŞİL SARMAŞIKLAR (Referans görsel!) ──
    const ringChandelier = new THREE.Group();
    ringChandelier.position.set(0, 4.18, -0.5);
    roomGroup.add(ringChandelier);

    const outerRing = new THREE.Mesh(track(new THREE.TorusGeometry(1.75, 0.075, 14, 48)), brassMat);
    outerRing.rotation.x = Math.PI / 2;
    const glowRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.73, 0.04, 10, 48)),
      track(new THREE.MeshStandardMaterial({ color: '#fff7ed', emissive: '#fbbf24', emissiveIntensity: 2.5 }))
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -0.05;
    ringChandelier.add(outerRing, glowRing);

    if (quality !== 'low') {
      const vineGeo = track(new THREE.SphereGeometry(0.085, 7, 7));
      for (let v = 0; v < 22; v += 1) {
        const a = (v / 22) * Math.PI * 2;
        const drop = 0.12 + (v % 4) * 0.11;
        const leaf = new THREE.Mesh(vineGeo, leafMat);
        leaf.scale.set(0.8, 1.5, 0.8);
        leaf.position.set(Math.cos(a) * 1.74, -drop, Math.sin(a) * 1.74);
        ringChandelier.add(leaf);
      }
    }

    // ── 2) MERKEZ BÜYÜK YUVARLAK MAUN MASA + ALTIN KAKMA + BLÖF MADALYONU ──
    const tableGroup = new THREE.Group();
    scene.add(tableGroup);

    const tableTopMat = track(
      new THREE.MeshStandardMaterial({
        map: mahogany.map,
        bumpMap: mahogany.bumpMap,
        bumpScale: 0.015,
        roughnessMap: mahogany.roughnessMap,
        roughness: 0.34,
        metalness: 0.08,
      })
    );
    const tableRimMat = track(
      new THREE.MeshStandardMaterial({
        color: '#2c130d',
        roughness: 0.32,
        metalness: 0.14,
      })
    );

    const tabletop = new THREE.Mesh(
      track(new THREE.CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS * 0.985, 0.12, isHigh ? 64 : 40)),
      [tableRimMat, tableTopMat, tableRimMat]
    );
    tabletop.position.set(0, TABLE_Y - 0.06, 0);
    tabletop.receiveShadow = true;
    tabletop.castShadow = true;
    tableGroup.add(tabletop);

    // Kalın ahşap dış pervaz + parlayan altın kakma halkası
    const woodBezel = new THREE.Mesh(
      track(new THREE.TorusGeometry(TABLE_RADIUS + 0.01, 0.068, 12, isHigh ? 64 : 40)),
      tableRimMat
    );
    woodBezel.rotation.x = Math.PI / 2;
    woodBezel.position.set(0, TABLE_Y - 0.03, 0);
    tableGroup.add(woodBezel);

    const goldInlay = new THREE.Mesh(
      track(new THREE.TorusGeometry(TABLE_RADIUS - 0.16, 0.016, 10, isHigh ? 64 : 40)),
      track(
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          emissive: '#f59e0b',
          emissiveIntensity: 0.72,
          roughness: 0.2,
          metalness: 0.85,
        })
      )
    );
    goldInlay.rotation.x = Math.PI / 2;
    goldInlay.position.set(0, TABLE_Y + 0.002, 0);
    tableGroup.add(goldInlay);

    // Masa ağır ahşap & pirinç ayak kaidesi
    const pedestal = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.52, TABLE_Y - 0.1, 20)), tableRimMat);
    pedestal.position.set(0, (TABLE_Y - 0.1) / 2, 0);
    tableGroup.add(pedestal);
    const pedestalFoot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.85, 0.08, 24)), brassMat);
    pedestalFoot.position.set(0, 0.04, 0);
    tableGroup.add(pedestalFoot);

    // Merkez parlayan neon blöf madalyonu (kart bırakma merkezi!)
    const medallionRim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.47, 0.03, 36)), brassMat);
    medallionRim.position.set(0, TABLE_Y + 0.015, 0);
    medallionRim.receiveShadow = true;
    tableGroup.add(medallionRim);

    const medallionTop = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.41, 0.41, 0.034, 36)),
      track(
        new THREE.MeshStandardMaterial({
          map: medallionTex,
          emissiveMap: medallionTex,
          emissive: '#ffffff',
          emissiveIntensity: 0.9,
          roughness: 0.22,
          metalness: 0.18,
        })
      )
    );
    medallionTop.position.set(0, TABLE_Y + 0.017, 0);
    medallionTop.receiveShadow = true;
    tableGroup.add(medallionTop);

    // ── MASA ÜSTÜ ATMOSFERİK KAFE OBJELERİ (Mum, Kum Saati, İçecekler, Çerez Kâsesi) ──
    const propsGroup = new THREE.Group();
    tableGroup.add(propsGroup);

    // 1) Kristal mumluk + titreyen alev
    const candleHolder = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.09, 0.14, 8)),
      track(
        new THREE.MeshStandardMaterial({
          color: '#fef3c7',
          emissive: '#f59e0b',
          emissiveIntensity: 0.7,
          roughness: 0.12,
          transparent: true,
          opacity: 0.82,
        })
      )
    );
    candleHolder.position.set(-0.72, TABLE_Y + 0.07, 0.48);
    const candleFlame = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.026, 0.075, 8)),
      track(new THREE.MeshBasicMaterial({ color: '#fef08a' }))
    );
    candleFlame.position.set(-0.72, TABLE_Y + 0.17, 0.48);
    propsGroup.add(candleHolder, candleFlame);

    // 2) Antik pirinç kum saati (referans görseldeki ikonik detay!)
    const hourglassGroup = new THREE.Group();
    hourglassGroup.position.set(0.86, TABLE_Y, -0.26);
    propsGroup.add(hourglassGroup);
    const hgCapGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16));
    const hgBase = new THREE.Mesh(hgCapGeo, brassMat);
    hgBase.position.y = 0.013;
    const hgTop = new THREE.Mesh(hgCapGeo, brassMat);
    hgTop.position.y = 0.34;
    const hgGlassMat = track(
      new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.45,
      })
    );
    const hgUpper = new THREE.Mesh(track(new THREE.ConeGeometry(0.085, 0.16, 14)), hgGlassMat);
    hgUpper.rotation.x = Math.PI;
    hgUpper.position.y = 0.255;
    const hgLower = new THREE.Mesh(track(new THREE.ConeGeometry(0.085, 0.16, 14)), hgGlassMat);
    hgLower.position.y = 0.095;
    const sandMat = track(
      new THREE.MeshStandardMaterial({ color: '#fcd34d', emissive: '#b45309', emissiveIntensity: 0.35 })
    );
    const hgSand = new THREE.Mesh(track(new THREE.ConeGeometry(0.068, 0.09, 12)), sandMat);
    hgSand.position.y = 0.06;
    hourglassGroup.add(hgBase, hgTop, hgUpper, hgLower, hgSand);
    for (let r = 0; r < 3; r += 1) {
      const a = (r / 3) * Math.PI * 2;
      const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.33, 6)), brassMat);
      rod.position.set(Math.cos(a) * 0.092, 0.175, Math.sin(a) * 0.092);
      hourglassGroup.add(rod);
    }

    // 3) Kafe kokteyl/içecek bardakları (altlık üstünde)
    if (quality !== 'low') {
      const buildDrink = (x: number, z: number, liquidHex: string) => {
        const g = new THREE.Group();
        g.position.set(x, TABLE_Y, z);
        const coaster = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.135, 0.014, 16)), darkWoodMat);
        coaster.position.y = 0.007;
        const glass = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.095, 0.082, 0.18, 16)),
          track(
            new THREE.MeshStandardMaterial({
              color: '#ffffff',
              roughness: 0.08,
              transparent: true,
              opacity: 0.35,
            })
          )
        );
        glass.position.y = 0.1;
        const liquid = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.086, 0.076, 0.125, 14)),
          track(
            new THREE.MeshStandardMaterial({
              color: liquidHex,
              emissive: liquidHex,
              emissiveIntensity: 0.25,
              roughness: 0.15,
              transparent: true,
              opacity: 0.84,
            })
          )
        );
        liquid.position.y = 0.078;
        g.add(coaster, glass, liquid);
        propsGroup.add(g);
      };
      buildDrink(-1.18, 0.84, '#e11d48');
      buildDrink(1.24, 0.58, '#f59e0b');
      buildDrink(0.18, -1.16, '#06b6d4');
    }

    // ── 3) DİNAMİK OTURAN REKA KARAKTERLERİ & KİŞİSEL 3D BOMBALAR ──
    const layout = computeSeatLayout(stateRef.current.players);
    const characterRigs = new Map<string, SeatedLiarCharacterRig>();
    const bombRigs = new Map<string, InteractiveBombRig>();
    const allWireHitMeshes: THREE.Mesh[] = [];

    for (const pl of stateRef.current.players) {
      const slot = layout.get(pl.id);
      if (!slot) continue;

      // Rakipler için tam 3D oturan Reka karakteri oluştur (yerel oyuncu 1. şahıs koltuğunda!)
      if (!slot.isLocal) {
        const charRig = createSeatedRekaCharacterRig(pl, cardTex.back, isHigh);
        charRig.root.position.copy(slot.seatPos);
        charRig.root.rotation.y = slot.lookYaw;
        scene.add(charRig.root);
        characterRigs.set(pl.id, charRig);
      }

      // Her oyuncunun (yerel dahil!) masanın üzerindeki etkileşimli 3D kırmızı bombası
      const bombRig = createInteractiveBomb3D(pl.id, bombFaceTex, quality !== 'low');
      bombRig.root.position.copy(slot.bombPos);
      bombRig.root.rotation.y = slot.bombYaw;
      scene.add(bombRig.root);
      bombRigs.set(pl.id, bombRig);
      allWireHitMeshes.push(...bombRig.hitMeshes);
    }

    // ── 4) FİZİKSEL 3D MASA KART YIĞINI, UÇAN KARTLAR & AÇILAN SORGULAMA KARTLARI ──
    const cardEdgeMat = track(
      new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.25, metalness: 0.85 })
    );
    const cardBackMat = track(
      new THREE.MeshStandardMaterial({ map: cardTex.back, roughness: 0.36, metalness: 0.12 })
    );
    const cardFaceMats: Record<LiarCardType, THREE.MeshStandardMaterial> = {
      sun: track(new THREE.MeshStandardMaterial({ map: cardTex.faces.sun, roughness: 0.34, metalness: 0.14 })),
      moon: track(new THREE.MeshStandardMaterial({ map: cardTex.faces.moon, roughness: 0.34, metalness: 0.14 })),
      star: track(new THREE.MeshStandardMaterial({ map: cardTex.faces.star, roughness: 0.34, metalness: 0.14 })),
    };

    const tableCardGeo = track(new THREE.BoxGeometry(0.24, 0.009, 0.35));

    // Merkezde biriken kapalı kart yığını (16 adede kadar fiziksel kart)
    const tablePileGroup = new THREE.Group();
    scene.add(tablePileGroup);
    const pileMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 16; i += 1) {
      const m = new THREE.Mesh(tableCardGeo, [
        cardEdgeMat,
        cardEdgeMat,
        cardBackMat,
        cardBackMat,
        cardEdgeMat,
        cardEdgeMat,
      ]);
      const angle = ((i * 137.5) % 360) * (Math.PI / 180);
      const jitterR = i === 0 ? 0 : 0.035 + (i % 4) * 0.025;
      m.position.set(
        Math.cos(angle) * jitterR,
        TABLE_Y + 0.04 + i * 0.011,
        Math.sin(angle) * jitterR
      );
      m.rotation.y = (i * 0.47) % Math.PI;
      m.castShadow = shadowsEnabled;
      m.receiveShadow = true;
      m.visible = false;
      tablePileGroup.add(m);
      pileMeshes.push(m);
    }

    const flyingCards: FlyingCardAnim[] = [];
    const revealGroup = new THREE.Group();
    scene.add(revealGroup);
    let revealAnims: RevealCardAnim[] = [];
    let lastRevealSignature = '';

    const clearRevealCards = () => {
      for (const r of revealAnims) {
        revealGroup.remove(r.mesh, r.glowRing);
        (r.glowRing.material as THREE.Material).dispose();
      }
      revealAnims = [];
    };

    const spawnRevealCards = (cards: LiarCard[], mainType: LiarCardType | null) => {
      clearRevealCards();
      const n = cards.length;
      if (n === 0) return;

      const glowRingGeo = track(new THREE.PlaneGeometry(0.32, 0.43));
      cards.forEach((card, idx) => {
        const faceMat = cardFaceMats[card.type] || cardFaceMats.sun;
        // Üst yüz (+Y) = arka yüz (kapalı başlar), alt yüz (-Y) = ön yüz -> 180° çevrilince ön yüz yukarı bakar!
        const mesh = new THREE.Mesh(tableCardGeo, [
          cardEdgeMat,
          cardEdgeMat,
          cardBackMat,
          faceMat,
          cardEdgeMat,
          cardEdgeMat,
        ]);
        mesh.scale.setScalar(1.24);
        mesh.castShadow = shadowsEnabled;

        const spread = n === 1 ? 0 : (idx - (n - 1) / 2) * 0.4;
        const startPos = new THREE.Vector3(spread * 0.25, TABLE_Y + 0.07, 0);
        const targetPos = new THREE.Vector3(spread, TABLE_Y + 0.34, 0.16);
        mesh.position.copy(startPos);
        revealGroup.add(mesh);

        const isBluff = mainType !== null && card.type !== mainType;
        const gMat = new THREE.MeshBasicMaterial({
          color: isBluff ? '#f43f5e' : '#34d399',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const glowRing = new THREE.Mesh(glowRingGeo, gMat);
        glowRing.position.copy(targetPos);
        glowRing.rotation.x = -Math.PI * 0.36;
        revealGroup.add(glowRing);

        revealAnims.push({
          mesh,
          glowRing,
          startPos,
          targetPos,
          elapsed: 0,
          delay: idx * 0.18,
          isBluff,
        });
      });
    };

    const spawnFlyingCards = (ev: LiarCafeCardFlightEvent) => {
      const slot = layout.get(ev.actorId);
      const origin = slot ? slot.handOrigin.clone() : new THREE.Vector3(0, 1.35, 1.9);
      const total = Math.max(1, Math.min(3, ev.count));

      for (let i = 0; i < total; i += 1) {
        const m = new THREE.Mesh(tableCardGeo, [
          cardEdgeMat,
          cardEdgeMat,
          cardBackMat,
          cardBackMat,
          cardEdgeMat,
          cardEdgeMat,
        ]);
        m.castShadow = shadowsEnabled;
        m.position.copy(origin);
        scene.add(m);

        const spread = (i - (total - 1) / 2) * 0.11;
        flyingCards.push({
          mesh: m,
          startPos: origin.clone().add(new THREE.Vector3(spread * 0.5, 0, 0)),
          endPos: new THREE.Vector3(
            spread + (Math.random() - 0.5) * 0.06,
            TABLE_Y + 0.06 + i * 0.015,
            (Math.random() - 0.5) * 0.08
          ),
          startRot: new THREE.Euler(0.45, Math.random() * 0.5, spread * 0.6),
          endRot: new THREE.Euler(0, (Math.random() - 0.5) * 0.8, 0),
          elapsed: 0,
          delay: i * 0.09,
          duration: 0.46,
        });
      }
    };

    // ── 5) RAYCASTING (3D BOMBA KABLO SEÇİMİ) + HAFİF SÜRÜKLE-BAKIŞ ──
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let peekOffsetX = 0;
    let targetPeekX = 0;
    let dragging = false;
    let dragStartX = 0;
    let dragMoved = false;
    let cameraShake = 0;
    let cardFocusTimer = 0;

    const getLocalBombRig = (): InteractiveBombRig | null => {
      const localP = stateRef.current.players.find((p) => p.isLocal);
      return localP ? bombRigs.get(localP.id) || null : null;
    };

    const pickWireAtClient = (clientX: number, clientY: number): number | null => {
      if (!stateRef.current.canLocalCutWire) return null;
      const localRig = getLocalBombRig();
      if (!localRig) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(localRig.hitMeshes, false);
      if (hits.length > 0) {
        const wIdx = hits[0].object.userData.wireIndex;
        if (typeof wIdx === 'number' && !localRig.wires[wIdx]?.isCut) {
          return wIdx;
        }
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      dragging = true;
      dragStartX = ev.clientX;
      dragMoved = false;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const localRig = getLocalBombRig();
      if (stateRef.current.canLocalCutWire && localRig) {
        const hovered = pickWireAtClient(ev.clientX, ev.clientY);
        localRig.hoveredWireIndex = hovered;
        renderer.domElement.style.cursor = hovered !== null ? 'pointer' : 'default';
      } else {
        if (localRig) localRig.hoveredWireIndex = null;
        renderer.domElement.style.cursor = dragging ? 'grabbing' : 'grab';
      }

      if (dragging) {
        const dx = ev.clientX - dragStartX;
        if (Math.abs(dx) > 6) dragMoved = true;
        targetPeekX = Math.max(-0.55, Math.min(0.55, targetPeekX - (ev.movementX || 0) * 0.0022));
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!dragMoved && stateRef.current.canLocalCutWire) {
        const wireIdx = pickWireAtClient(ev.clientX, ev.clientY);
        if (wireIdx !== null && (wireIdx === 0 || wireIdx === 1 || wireIdx === 2)) {
          onCutWireRef.current?.(wireIdx);
        }
      }
      dragging = false;
    };

    const onPointerLeave = () => {
      dragging = false;
      const localRig = getLocalBombRig();
      if (localRig) localRig.hoveredWireIndex = null;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // ── BOYUTLANDIRMA ──
    const onResize = () => {
      if (!container) return;
      const nw = Math.max(320, container.clientWidth);
      const nh = Math.max(200, container.clientHeight);
      const asp = nw / nh;
      camera.fov = asp < 0.85 ? 58 : asp < 1.25 ? 50 : 44;
      camera.aspect = asp;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);
    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    resizeObs?.observe(container);

    // ── 6) ANA 60 FPS RENDER & SİNEMATİK KAMERA DÖNGÜSÜ ──
    let rafId = 0;
    let lastTime = performance.now();
    let clockSec = 0;
    const desiredCamPos = new THREE.Vector3();
    const desiredCamLook = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      clockSec += dt;

      const st = stateRef.current;

      // 1) Yeni uçan kart olayı varsa başlat
      if (pendingFlightRef.current && pendingFlightRef.current.key !== lastProcessedFlightKeyRef.current) {
        lastProcessedFlightKeyRef.current = pendingFlightRef.current.key;
        spawnFlyingCards(pendingFlightRef.current);
        cardFocusTimer = 0.85;
        pendingFlightRef.current = null;
      }

      // 2) Yeni kablo kesme / patlama olayı varsa tetikle
      if (pendingWireCutRef.current && pendingWireCutRef.current.key !== lastProcessedWireKeyRef.current) {
        lastProcessedWireKeyRef.current = pendingWireCutRef.current.key;
        const ev = pendingWireCutRef.current;
        const rig = bombRigs.get(ev.userId);
        rig?.triggerWireCut(ev.wireIndex, ev.exploded);
        if (ev.exploded) {
          cameraShake = 0.24;
        }
        pendingWireCutRef.current = null;
      }

      // 3) Kart açma (reveal) görselleştirmesi senkronizasyonu
      const revSig =
        st.phase === 'reveal' && st.revealedCards && st.revealedCards.length > 0
          ? st.revealedCards.map((c) => c.id).join(',')
          : '';
      if (revSig !== lastRevealSignature) {
        lastRevealSignature = revSig;
        if (revSig && st.revealedCards) {
          spawnRevealCards(st.revealedCards, st.mainCard);
        } else {
          clearRevealCards();
        }
      }

      // 4) Masa kart yığını görünürlüğü
      const pileVis = st.phase === 'reveal' ? Math.max(0, st.tablePileCount - (st.revealedCards?.length || 0)) : st.tablePileCount;
      pileMeshes.forEach((pm, idx) => {
        pm.visible = idx < Math.min(pileMeshes.length, pileVis);
      });

      // 5) Uçan kart animasyonlarını ilerlet
      for (let i = flyingCards.length - 1; i >= 0; i -= 1) {
        const fc = flyingCards[i];
        fc.elapsed += dt;
        if (fc.elapsed < fc.delay) continue;
        const p = Math.min(1, (fc.elapsed - fc.delay) / fc.duration);
        const ease = 1 - Math.pow(1 - p, 3);
        fc.mesh.position.lerpVectors(fc.startPos, fc.endPos, ease);
        fc.mesh.position.y += Math.sin(p * Math.PI) * 0.42;
        fc.mesh.rotation.x = THREE.MathUtils.lerp(fc.startRot.x, fc.endRot.x, ease);
        fc.mesh.rotation.y = THREE.MathUtils.lerp(fc.startRot.y, fc.endRot.y, ease);
        fc.mesh.rotation.z = THREE.MathUtils.lerp(fc.startRot.z, fc.endRot.z, ease);
        if (p >= 1) {
          scene.remove(fc.mesh);
          flyingCards.splice(i, 1);
        }
      }

      // 6) Sorgulama kart çevirme (180° fiziksel flip) animasyonu
      for (const ra of revealAnims) {
        ra.elapsed += dt;
        const localT = Math.max(0, ra.elapsed - ra.delay);
        const moveP = Math.min(1, localT / 0.48);
        const moveEase = 1 - Math.pow(1 - moveP, 3);
        ra.mesh.position.lerpVectors(ra.startPos, ra.targetPos, moveEase);
        ra.mesh.position.y += Math.sin(moveP * Math.PI) * 0.22;

        // Kendi X ekseninde 180° ters çevirme + kameraya doğru eğim (yazılar aynalanmaz, düz okunur!)
        const flipP = Math.min(1, Math.max(0, (localT - 0.14) / 0.56));
        const flipEase = 1 - Math.pow(1 - flipP, 3);
        ra.mesh.rotation.x = flipEase * (Math.PI + 0.52);
        ra.mesh.rotation.z = 0;

        const gMat = ra.glowRing.material as THREE.MeshBasicMaterial;
        gMat.opacity = flipP > 0.72 ? (0.45 + Math.sin(clockSec * 7) * 0.15) * ((flipP - 0.72) / 0.28) : 0;
      }

      // 7) Karakter & Bomba rig güncellemeleri
      for (const pl of st.players) {
        const isTurn = st.currentTurnId === pl.id && st.phase === 'playing';
        const isPunished =
          st.punishedUserId === pl.id && (st.phase === 'bomb_cut' || st.phase === 'bomb_result');

        const cRig = characterRigs.get(pl.id);
        if (cRig) {
          syncCharacterCardsFan(cRig, pl.cardCount, pl.isAlive);
          syncCharacterBadge(cRig, pl, { isTurn, isPunished });
          updateSeatedCharacterAnimation(cRig, dt, pl, isTurn, isPunished, isHigh);
        }

        const bRig = bombRigs.get(pl.id);
        if (bRig) {
          bRig.syncState(
            pl.cutWires,
            pl.bombWiresLeft,
            pl.isAlive,
            st.phase === 'bomb_cut' && st.punishedUserId === pl.id
          );
          bRig.update(dt);
        }
      }

      // 8) Mum titreşimi & neon atmosfer nabzı
      candleLight.intensity = 1.7 + Math.sin(clockSec * 11.3) * 0.22 + Math.cos(clockSec * 19.7) * 0.12;
      candleFlame.scale.y = 1 + Math.sin(clockSec * 15) * 0.12;
      neonPinkLight.intensity = 6.2 + Math.sin(clockSec * 2.4) * 0.45;

      // 9) SİNEMATİK KAMERA HEDEFİ
      if (!dragging) {
        targetPeekX *= Math.max(0, 1 - dt * 2.2);
      }
      peekOffsetX += (targetPeekX - peekOffsetX) * Math.min(1, dt * 6);
      if (cardFocusTimer > 0) cardFocusTimer = Math.max(0, cardFocusTimer - dt);

      const subtleBreathX = Math.sin(clockSec * 0.45) * 0.05;
      const subtleBreathY = Math.cos(clockSec * 0.6) * 0.025;

      if (st.phase === 'bomb_cut' || st.phase === 'bomb_result') {
        const targetBombSlot = st.punishedUserId ? layout.get(st.punishedUserId) : null;
        if (targetBombSlot) {
          if (targetBombSlot.isLocal) {
            // Yerel oyuncunun kendi bombasına yakın odak — 3 kablo doğrudan tıklanabilir!
            desiredCamPos.set(
              targetBombSlot.bombPos.x - 0.04,
              TABLE_Y + 0.86,
              targetBombSlot.bombPos.z + 0.92
            );
            desiredCamLook.set(
              targetBombSlot.bombPos.x,
              TABLE_Y + 0.18,
              targetBombSlot.bombPos.z
            );
          } else {
            // Rakibin bombasına ve tepkisine dramatik yakınlaşma
            const dirToCenter = new THREE.Vector3(0, 0, 2.4)
              .sub(new THREE.Vector3(targetBombSlot.bombPos.x, 0, targetBombSlot.bombPos.z))
              .normalize();
            desiredCamPos.set(
              targetBombSlot.bombPos.x + dirToCenter.x * 1.48,
              TABLE_Y + 1.05,
              targetBombSlot.bombPos.z + dirToCenter.z * 1.48
            );
            desiredCamLook.set(
              targetBombSlot.bombPos.x * 0.85,
              TABLE_Y + 0.34,
              targetBombSlot.bombPos.z * 0.95
            );
          }
        }
      } else if (st.phase === 'reveal') {
        // Kartlar açılırken masa ortasına sinematik odak
        desiredCamPos.set(0, 1.88, 1.84);
        desiredCamLook.set(0, TABLE_Y + 0.24, 0.08);
      } else if (st.phase === 'finished') {
        // Zafer anında yavaş kutlama açısı
        const orbitA = Math.sin(clockSec * 0.35) * 0.45;
        desiredCamPos.set(Math.sin(orbitA) * 3.1, 2.35, Math.cos(orbitA) * 3.15);
        desiredCamLook.set(0, 1.15, -0.45);
      } else if (cardFocusTimer > 0) {
        // Kart bırakılırken masaya hafif yaklaşma
        desiredCamPos.set(peekOffsetX * 0.5, 2.08, 2.78);
        desiredCamLook.set(0, TABLE_Y + 0.16, -0.15);
      } else {
        // Referans görseldeki ikonik geniş oturma açısı
        desiredCamPos.set(
          peekOffsetX + subtleBreathX,
          2.24 + subtleBreathY,
          3.16
        );
        desiredCamLook.set(peekOffsetX * 0.4, 1.08, -0.48);
      }

      const camLerp = Math.min(1, dt * 4.2);
      camPos.lerp(desiredCamPos, camLerp);
      camLook.lerp(desiredCamLook, camLerp);

      // Patlama anında profesyonel kamera sarsıntısı
      let shakeX = 0;
      let shakeY = 0;
      if (cameraShake > 0.001) {
        shakeX = (Math.random() - 0.5) * cameraShake;
        shakeY = (Math.random() - 0.5) * cameraShake;
        cameraShake *= Math.max(0, 1 - dt * 4.8);
      } else {
        cameraShake = 0;
      }

      camera.position.set(camPos.x + shakeX, camPos.y + shakeY, camPos.z);
      camera.lookAt(camLook);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);

      clearRevealCards();
      for (const fc of flyingCards) scene.remove(fc.mesh);
      flyingCards.length = 0;
      for (const rig of characterRigs.values()) rig.dispose();
      for (const rig of bombRigs.values()) rig.dispose();
      disposables.forEach((d) => d.dispose());
      envRT?.dispose();
      pmremGen?.dispose();
      renderer.dispose();
    };
  }, [rosterSignature, graphicsQuality]);

  return (
    <div
      ref={hostRef}
      className="reka-lc-scene-host"
      aria-label="Yalancı Kahvehane 3D Oyun Masası"
    />
  );
}
