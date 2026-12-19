import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { deriveAvatarCosmetics } from '../vampire/vampireRoles';
import {
  TRUTHDARE_EMOTES,
  type TruthDarePhase,
  type TruthDarePlayer,
} from './types';

interface TruthDareTable3DProps {
  players: TruthDarePlayer[];
  phase: TruthDarePhase;
  askerId: string | null;
  targetId: string | null;
  spinKey: string; // Her yeni şişe çevirmesinde değişir -> fizik animasyonu tetikler
  bottleExtraTurns: number;
  onSpinAnimationFinished?: () => void;
}

interface SeatedAvatarRig {
  playerId: string;
  angle: number; // Masa etrafındaki açı
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  emoteSprite: THREE.Sprite;
  emoteTex: THREE.CanvasTexture;
  emoteCanvas: HTMLCanvasElement;
  lastEmoteKey: string;
  baseY: number;
}

const EMOTE_EMOJI_BY_ID = new Map(TRUTHDARE_EMOTES.map((e) => [e.id, e.emoji]));

function makeNameplateSprite(name: string, score: number, isAfk: boolean): {
  sprite: THREE.Sprite;
  tex: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 68;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isAfk ? 'rgba(51, 65, 85, 0.85)' : 'rgba(15, 18, 40, 0.88)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 52, 22);
    ctx.fill();
    ctx.strokeStyle = isAfk ? 'rgba(245, 158, 11, 0.6)' : 'rgba(167, 139, 250, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = `${name}${score > 0 ? ` · ${score}p` : ''}${isAfk ? ' (AFK)' : ''}`;
    ctx.fillText(label, 128, 35, 220);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.55, 0.42, 1);
  return { sprite, tex };
}

function drawEmoteCanvas(canvas: HTMLCanvasElement, emoji: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(20, 18, 45, 0.92)';
  ctx.beginPath();
  ctx.arc(64, 58, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.font = '56px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 62);
}

/**
 * Gerçekçi cam 3D şişe (LatheGeometry + fiziksel şeffaf parlaklık + alt temas gölgesi)
 */
function buildGlassBottle3D(): {
  bottleGroup: THREE.Group;
  disposables: Array<THREE.BufferGeometry | THREE.Material>;
} {
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const bottleGroup = new THREE.Group();

  // Dikey şişe profili -> sonra yatay olarak masaya yatırılır (+Z yönü ağız/neck!)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.75),
    new THREE.Vector2(0.24, -0.75),
    new THREE.Vector2(0.26, -0.68),
    new THREE.Vector2(0.26, 0.08),
    new THREE.Vector2(0.21, 0.28),
    new THREE.Vector2(0.11, 0.48),
    new THREE.Vector2(0.095, 0.78),
    new THREE.Vector2(0.115, 0.83),
    new THREE.Vector2(0.08, 0.86),
    new THREE.Vector2(0.06, 0.86),
  ];

  const latheGeo = new THREE.LatheGeometry(pts, 28);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x2dd4bf,
    emissive: 0x0b3a3a,
    emissiveIntensity: 0.25,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.52,
    thickness: 0.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  const bottleMesh = new THREE.Mesh(latheGeo, glassMat);
  // Şişeyi masaya yatır: +Y (ağız ucu) -> +Z yönüne baksın!
  bottleMesh.rotation.x = Math.PI / 2;
  bottleMesh.position.y = 0.27;
  bottleMesh.castShadow = true;
  bottleGroup.add(bottleMesh);

  // Şişe etiketi (Reka altın-mor şerit)
  const labelGeo = new THREE.CylinderGeometry(0.266, 0.266, 0.44, 24, 1, true);
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.55,
    metalness: 0.15,
  });
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.rotation.x = Math.PI / 2;
  labelMesh.position.set(0, 0.27, -0.26);
  bottleGroup.add(labelMesh);

  // Ağız ucunda hafif parlayan yön göstergesi halkası (kimi gösterdiği her açıdan net!)
  const neckRingGeo = new THREE.TorusGeometry(0.118, 0.02, 10, 22);
  const neckRingMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.8,
    roughness: 0.25,
    metalness: 0.7,
  });
  const neckRing = new THREE.Mesh(neckRingGeo, neckRingMat);
  neckRing.position.set(0, 0.27, 0.79);
  bottleGroup.add(neckRing);

  // Temas gölgesi (masaya değen yumuşak elips gölge)
  const shadowGeo = new THREE.CircleGeometry(0.68, 24);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x05030b,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.scale.set(0.45, 1.35, 1);
  contactShadow.position.set(0, 0.015, 0.02);
  bottleGroup.add(contactShadow);

  disposables.push(
    latheGeo,
    glassMat,
    labelGeo,
    labelMat,
    neckRingGeo,
    neckRingMat,
    shadowGeo,
    shadowMat
  );

  return { bottleGroup, disposables };
}

export function TruthDareTable3D({
  players,
  phase,
  askerId,
  targetId,
  spinKey,
  bottleExtraTurns,
  onSpinAnimationFinished,
}: TruthDareTable3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playersRef = useRef(players);
  const phaseRef = useRef(phase);
  const askerIdRef = useRef(askerId);
  const targetIdRef = useRef(targetId);
  const onSpinDoneRef = useRef(onSpinAnimationFinished);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    askerIdRef.current = askerId;
  }, [askerId]);

  useEffect(() => {
    targetIdRef.current = targetId;
  }, [targetId]);

  useEffect(() => {
    onSpinDoneRef.current = onSpinAnimationFinished;
  }, [onSpinAnimationFinished]);

  // Fizik şişe dönüş durumunu ref ile yönet (re-render'larda sahne sıfırlanmaz!)
  const spinAnimRef = useRef({
    spinning: false,
    startTime: 0,
    durationMs: 3350,
    startAngle: 0,
    endAngle: 0,
    currentAngle: 0,
    notified: true,
    lastSpinKey: '',
  });

  // Yeni spinKey geldiğinde hedef açıyı hesaplayıp fiziksel dönüş başlat
  useEffect(() => {
    if (!spinKey || spinKey === spinAnimRef.current.lastSpinKey) return;
    spinAnimRef.current.lastSpinKey = spinKey;
    const seated = playersRef.current.filter((p) => !p.isSpectator);
    const targetIdx = seated.findIndex((p) => p.id === targetId);
    if (targetIdx < 0 || seated.length === 0) return;

    const seatAngle = (targetIdx / seated.length) * Math.PI * 2;
    // Şişenin ağız ucu (+Z) rotasyon Y ile (sin(y), cos(y)) yönüne bakar; oturan oyuncu (cos(a)*R, sin(a)*R) konumundadır!
    const desiredYRot = Math.atan2(Math.cos(seatAngle), Math.sin(seatAngle));

    const cur = spinAnimRef.current.currentAngle;
    const normCur = ((cur % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let delta = desiredYRot - normCur;
    if (delta < 0) delta += Math.PI * 2;
    const fullSpins = Math.max(4, bottleExtraTurns) * Math.PI * 2;

    spinAnimRef.current = {
      spinning: true,
      startTime: performance.now(),
      durationMs: 3350,
      startAngle: cur,
      endAngle: cur + fullSpins + delta,
      currentAngle: cur,
      notified: false,
      lastSpinKey: spinKey,
    };
  }, [spinKey, targetId, bottleExtraTurns]);

  // Seated player signature to rebuild avatars only when roster/scores change
  const seatedRosterKey = players
    .filter((p) => !p.isSpectator)
    .map((p) => `${p.id}:${p.displayName}:${p.score}:${p.isAfk ? 1 : 0}`)
    .join('|');

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d1e);
    scene.fog = new THREE.FogExp2(0x0b0d1e, 0.032);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(200, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 90);
    camera.position.set(0, 7.6, 10.6);
    camera.lookAt(0, 0.4, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

    // Modern Sosyal Oyun Salonu / Akşam Terası Işıklandırması
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e1638, 0.85);
    scene.add(hemi);

    // Masa merkezinde sıcak sarı avize ışığı
    const centerWarmLight = new THREE.PointLight(0xffd28a, 3.2, 22, 1.4);
    centerWarmLight.position.set(0, 5.2, 0);
    centerWarmLight.castShadow = true;
    centerWarmLight.shadow.mapSize.set(1024, 1024);
    scene.add(centerWarmLight);

    // Avatar yüzlerine yumuşak mor-mavi rim light
    const rimLeft = new THREE.DirectionalLight(0xa78bfa, 0.9);
    rimLeft.position.set(-9, 6, -6);
    scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight(0x60a5fa, 0.75);
    rimRight.position.set(9, 5, 7);
    scene.add(rimRight);

    // Zemin (koyu modern salon halısı/ahşap)
    const floorGeo = new THREE.CircleGeometry(24, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x121329,
      roughness: 0.82,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.65;
    floor.receiveShadow = true;
    scene.add(floor);
    disposables.push(floorGeo, floorMat);

    // Arka teras/salon sıcak sarı ortam ışıkları (string lights / bokeh küreleri)
    const bulbGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    disposables.push(bulbGeo, bulbMat);
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(Math.cos(a) * 11.8, 3.6 + Math.sin(i * 1.4) * 0.4, Math.sin(a) * 11.8);
      scene.add(bulb);
    }

    // Büyük Yuvarlak Koyu Ahşap Masa
    const tableRadius = 3.25;
    const tableTopGeo = new THREE.CylinderGeometry(tableRadius, tableRadius * 0.97, 0.28, 48);
    const tableTopMat = new THREE.MeshStandardMaterial({
      color: 0x3b271d,
      roughness: 0.34,
      metalness: 0.14,
    });
    const tableTop = new THREE.Mesh(tableTopGeo, tableTopMat);
    tableTop.position.y = -0.14;
    tableTop.receiveShadow = true;
    scene.add(tableTop);

    // Masa iç altın-mor şerit + koyu merkez cam/deri alan
    const innerPadGeo = new THREE.CylinderGeometry(tableRadius * 0.78, tableRadius * 0.78, 0.02, 48);
    const innerPadMat = new THREE.MeshStandardMaterial({
      color: 0x1a1733,
      roughness: 0.28,
      metalness: 0.26,
    });
    const innerPad = new THREE.Mesh(innerPadGeo, innerPadMat);
    innerPad.position.y = 0.005;
    innerPad.receiveShadow = true;
    scene.add(innerPad);

    const trimRingGeo = new THREE.TorusGeometry(tableRadius * 0.79, 0.04, 12, 64);
    const trimRingMat = new THREE.MeshStandardMaterial({
      color: 0xd9b36c,
      roughness: 0.28,
      metalness: 0.72,
    });
    const trimRing = new THREE.Mesh(trimRingGeo, trimRingMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = 0.02;
    scene.add(trimRing);

    const pedestalGeo = new THREE.CylinderGeometry(0.65, 1.15, 1.5, 24);
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x241712, roughness: 0.55 });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.92;
    scene.add(pedestal);
    disposables.push(
      tableTopGeo,
      tableTopMat,
      innerPadGeo,
      innerPadMat,
      trimRingGeo,
      trimRingMat,
      pedestalGeo,
      pedestalMat
    );

    // 3D Fiziksel Cam Şişe (Masanın tam merkezinde!)
    const { bottleGroup, disposables: bottleDisp } = buildGlassBottle3D();
    bottleGroup.rotation.y = spinAnimRef.current.currentAngle;
    scene.add(bottleGroup);
    disposables.push(...bottleDisp);

    // Masa Etrafında Oturan 3–12 Stilize 3D Reka Avatarı
    const seatedPlayers = playersRef.current.filter((p) => !p.isSpectator);
    const seatRadius = seatedPlayers.length > 8 ? 4.45 : 4.15;

    const headGeo = new THREE.SphereGeometry(0.42, 18, 16);
    const torsoGeo = new THREE.CapsuleGeometry(0.32, 0.52, 8, 14);
    const armGeo = new THREE.CapsuleGeometry(0.095, 0.42, 6, 10);
    const eyeGeo = new THREE.SphereGeometry(0.052, 8, 8);
    const hairGeo = new THREE.SphereGeometry(0.445, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const chairGeo = new THREE.CylinderGeometry(0.48, 0.44, 0.2, 18);
    const ringGeo = new THREE.RingGeometry(0.58, 0.74, 28);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x262044, roughness: 0.6 });
    disposables.push(headGeo, torsoGeo, armGeo, eyeGeo, hairGeo, chairGeo, ringGeo, eyeMat, chairMat);

    const avatarRigs: SeatedAvatarRig[] = [];

    seatedPlayers.forEach((p, idx) => {
      const angle = (idx / Math.max(1, seatedPlayers.length)) * Math.PI * 2;
      const sx = Math.cos(angle) * seatRadius;
      const sz = Math.sin(angle) * seatRadius;

      const cos = deriveAvatarCosmetics(p.id + p.username);
      const root = new THREE.Group();
      root.position.set(sx, -0.58, sz);
      // Masa merkezine baksın
      root.rotation.y = Math.atan2(-sx, -sz);

      // Tabure / sandalye
      const chair = new THREE.Mesh(chairGeo, chairMat);
      chair.position.y = -0.34;
      root.add(chair);

      // Seçim vurgu halkası
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = -0.22;
      root.add(ringMesh);
      disposables.push(ringMat);

      // Gövde
      const outfitMat = new THREE.MeshStandardMaterial({ color: cos.outfitColor, roughness: 0.55 });
      const skinMat = new THREE.MeshStandardMaterial({ color: cos.skinTone, roughness: 0.52 });
      const hairMat = new THREE.MeshStandardMaterial({ color: cos.hairColor, roughness: 0.6 });
      disposables.push(outfitMat, skinMat, hairMat);

      const torso = new THREE.Mesh(torsoGeo, outfitMat);
      torso.position.y = 0.25;
      torso.castShadow = true;
      root.add(torso);

      const leftArm = new THREE.Mesh(armGeo, outfitMat);
      leftArm.position.set(-0.42, 0.3, 0.22);
      leftArm.rotation.x = -0.85;
      root.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, outfitMat);
      rightArm.position.set(0.42, 0.3, 0.22);
      rightArm.rotation.x = -0.85;
      root.add(rightArm);

      // Kafa Grubu
      const head = new THREE.Group();
      head.position.set(0, 0.98, 0);
      const skull = new THREE.Mesh(headGeo, skinMat);
      skull.castShadow = true;
      head.add(skull);

      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.y = 0.04;
      head.add(hair);

      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.14, 0.04, 0.37);
      const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
      eyeR.position.set(0.14, 0.04, 0.37);
      head.add(eyeL, eyeR);
      root.add(head);

      // İsim & Puan Tabelası
      const { sprite: nameSprite, tex: nameTex } = makeNameplateSprite(
        p.displayName,
        p.score,
        p.isAfk
      );
      nameSprite.position.set(0, 1.72, 0);
      root.add(nameSprite);
      disposables.push(nameTex, nameSprite.material);

      // 3D Emote Baloncuğu
      const emoteCanvas = document.createElement('canvas');
      emoteCanvas.width = 128;
      emoteCanvas.height = 128;
      const emoteTex = new THREE.CanvasTexture(emoteCanvas);
      emoteTex.colorSpace = THREE.SRGBColorSpace;
      const emoteMat = new THREE.SpriteMaterial({
        map: emoteTex,
        transparent: true,
        depthTest: false,
      });
      const emoteSprite = new THREE.Sprite(emoteMat);
      emoteSprite.position.set(0, 2.38, 0);
      emoteSprite.scale.set(0.85, 0.85, 1);
      emoteSprite.visible = false;
      root.add(emoteSprite);
      disposables.push(emoteTex, emoteMat);

      scene.add(root);

      avatarRigs.push({
        playerId: p.id,
        angle,
        root,
        head,
        leftArm,
        rightArm,
        ringMesh,
        ringMat,
        emoteSprite,
        emoteTex,
        emoteCanvas,
        lastEmoteKey: '',
        baseY: -0.58,
      });
    });

    const handleResize = () => {
      if (!container) return;
      const nw = Math.max(240, container.clientWidth);
      const nh = Math.max(160, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // ── Ana 3D Fizik, Sinematik Kamera ve Avatar Animasyon Döngüsü ──
    let rafId = 0;
    const camTarget = new THREE.Vector3(0, 0.3, 0);
    const desiredCamPos = new THREE.Vector3(0, 7.6, 10.6);

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const now = performance.now();
      const tSec = now * 0.001;

      // 1. Fizik Tabanlı 3D Cam Şişe Dönüşü & Mikro Salınım
      const sp = spinAnimRef.current;
      if (sp.spinning) {
        const elapsed = now - sp.startTime;
        const p = Math.min(1, elapsed / sp.durationMs);
        // Gerçekçi yüksek ilk hız -> yumuşak sürtünmeli yavaşlama -> minik duruş salınımı
        const easeOut = 1 - Math.pow(1 - p, 4.2);
        const microWobble =
          p > 0.78 && p < 1 ? Math.sin((p - 0.78) * 38) * (1 - p) * 0.12 : 0;
        sp.currentAngle =
          sp.startAngle + (sp.endAngle - sp.startAngle) * easeOut + microWobble;
        bottleGroup.rotation.y = sp.currentAngle;
        // Hızlı dönerken hafif fiziksel sallanma (roll)
        bottleGroup.rotation.z = Math.sin(tSec * 22) * (1 - p) * 0.035;

        if (p >= 1) {
          sp.spinning = false;
          sp.currentAngle = sp.endAngle;
          bottleGroup.rotation.y = sp.endAngle;
          bottleGroup.rotation.z = 0;
          if (!sp.notified) {
            sp.notified = true;
            onSpinDoneRef.current?.();
          }
        }
      } else {
        bottleGroup.rotation.y = sp.currentAngle;
        bottleGroup.rotation.z = 0;
      }

      // 2. Sinematik Kamera Hareketi (Şişe dönerken yaklaş -> görev sırasında genişleyip odaklan)
      const curPhase = phaseRef.current;
      if (sp.spinning) {
        const p = Math.min(1, (now - sp.startTime) / sp.durationMs);
        const zoomAmt = Math.sin(p * Math.PI);
        desiredCamPos.set(
          Math.sin(tSec * 0.9) * 0.8 * zoomAmt,
          7.6 - zoomAmt * 2.3,
          10.6 - zoomAmt * 3.1
        );
        camTarget.set(0, 0.25, 0);
      } else if (
        curPhase === 'choose_mode' ||
        curPhase === 'write_prompt' ||
        curPhase === 'perform' ||
        curPhase === 'review'
      ) {
        const targetRig = avatarRigs.find((r) => r.playerId === targetIdRef.current);
        if (targetRig) {
          desiredCamPos.set(
            targetRig.root.position.x * 0.16,
            6.8,
            9.6 + targetRig.root.position.z * 0.08
          );
          camTarget.set(
            targetRig.root.position.x * 0.18,
            0.35,
            targetRig.root.position.z * 0.18
          );
        }
      } else {
        desiredCamPos.set(Math.sin(tSec * 0.18) * 0.65, 7.6, 10.6);
        camTarget.set(0, 0.3, 0);
      }
      camera.position.lerp(desiredCamPos, 0.055);
      camera.lookAt(camTarget);

      // 3. Avatar Idle, Reaksiyon & 3D Emote Animasyonları
      const curAsker = askerIdRef.current;
      const curTarget = targetIdRef.current;
      const latestMap = new Map(playersRef.current.map((pl) => [pl.id, pl]));
      const nowEpoch = Date.now();

      avatarRigs.forEach((rig, idx) => {
        const isAsker = !sp.spinning && rig.playerId === curAsker;
        const isTarget = !sp.spinning && rig.playerId === curTarget;

        // Nefes alma & hafif baş/el hareketi
        const breath = Math.sin(tSec * 2.2 + idx * 1.1) * 0.03;
        const reactBounce =
          isTarget || isAsker ? Math.abs(Math.sin(tSec * 5.2)) * 0.09 : 0;
        rig.root.position.y = rig.baseY + breath + reactBounce;
        rig.head.rotation.y = Math.sin(tSec * 1.15 + idx) * 0.16;
        rig.head.rotation.x = isTarget ? Math.sin(tSec * 4.5) * 0.08 : Math.sin(tSec * 1.8 + idx) * 0.04;
        rig.leftArm.rotation.x = -0.85 + Math.sin(tSec * 2.0 + idx) * 0.08;
        rig.rightArm.rotation.x = -0.85 + Math.cos(tSec * 2.0 + idx) * 0.08;

        // Vurgu halkası (A: mor-mavi, B: sıcak sarı-turuncu)
        if (isTarget) {
          rig.ringMat.color.setHex(0xf97316);
          rig.ringMat.opacity = 0.72 + Math.sin(tSec * 6) * 0.2;
        } else if (isAsker) {
          rig.ringMat.color.setHex(0x8b5cf6);
          rig.ringMat.opacity = 0.65 + Math.sin(tSec * 5) * 0.2;
        } else {
          rig.ringMat.opacity = 0;
        }

        // Kısa süreli 3D Emote Baloncuğu
        const pl = latestMap.get(rig.playerId);
        const emoActive =
          pl?.activeEmote && pl.activeEmoteAt && nowEpoch - pl.activeEmoteAt < 3200;
        if (emoActive && pl?.activeEmote) {
          const key = `${pl.activeEmote}-${pl.activeEmoteAt}`;
          if (rig.lastEmoteKey !== key) {
            rig.lastEmoteKey = key;
            drawEmoteCanvas(rig.emoteCanvas, EMOTE_EMOJI_BY_ID.get(pl.activeEmote) || '😂');
            rig.emoteTex.needsUpdate = true;
          }
          rig.emoteSprite.visible = true;
          rig.emoteSprite.position.y = 2.38 + Math.sin(tSec * 7) * 0.08;
        } else {
          rig.emoteSprite.visible = false;
        }
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [seatedRosterKey]);

  return (
    <div
      ref={hostRef}
      className="reka-td-table3d-host"
      aria-label="3D Doğruluk mu Cesaret mi Masası ve Cam Şişe"
    />
  );
}
