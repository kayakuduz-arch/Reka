import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  applyAvatarGhostStyle,
  createSharedAvatarGeometryPool,
  createStylizedAvatarRig,
  EMOTE_EMOJI_MAP,
  syncAvatarNameplate,
  type AvatarRig,
} from './vampireAvatars';
import type { VampirePhase, VampirePlayerEntity } from './types';

export interface VampireVillage3DHandle {
  setJoystickVector: (dx: number, dy: number) => void;
  triggerJump: () => void;
  resetCamera: () => void;
}

interface VampireVillage3DProps {
  players: VampirePlayerEntity[];
  localPlayerId: string;
  phase: VampirePhase;
  localIsGhost: boolean;
  localIsVampire: boolean;
  canFreeWalk: boolean;
  eliminatedPlayerId?: string | null;
  onLocalMoveBroadcast?: (x: number, z: number, yaw: number) => void;
  onZoneChanged?: (zoneName: string) => void;
}

interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface VillageZoneDef {
  name: string;
  x: number;
  z: number;
  radius: number;
}

const VILLAGE_ZONES: VillageZoneDef[] = [
  { name: 'Merkez Meydan & Kamp Ateşi', x: 0, z: 0, radius: 6.4 },
  { name: 'Köy Çeşmesi', x: 0, z: -8.2, radius: 3.1 },
  { name: 'Eleme Portal Sahnesi', x: 0, z: 9.2, radius: 3.6 },
  { name: 'Belediye & Toplantı Binası', x: 0, z: -15.5, radius: 5.5 },
  { name: 'Doktor Evi', x: 13.5, z: -2.2, radius: 5.2 },
  { name: 'Dedektif Ofisi', x: -13.5, z: -2.2, radius: 5.2 },
  { name: 'Köy Mezarlığı', x: 13.2, z: -13.0, radius: 5.5 },
  { name: 'Vampirlerin Gizli Alanı', x: -13.2, z: -13.0, radius: 5.5 },
  { name: 'Küçük Orman', x: 0, z: 18.5, radius: 8.5 },
];

function detectVillageZone(x: number, z: number): string {
  for (const zone of VILLAGE_ZONES) {
    if (Math.hypot(x - zone.x, z - zone.z) <= zone.radius) {
      return zone.name;
    }
  }
  if (Math.hypot(x, z) > 17.5) return 'Küçük Orman';
  return 'Köy Sokağı';
}

function makeCobbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#38414e';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row += 1) {
      const off = row % 2 === 0 ? 0 : 16;
      for (let col = -1; col < 9; col += 1) {
        const shade = 68 + ((row * 17 + col * 23) % 24);
        ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 16})`;
        ctx.fillRect(col * 32 + off + 2, row * 32 + 2, 28, 28);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBuildingPlaque(text: string, bg: string, border: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 72);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 37, 232);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const VampireVillage3D = forwardRef<VampireVillage3DHandle, VampireVillage3DProps>(
  function VampireVillage3D(
    {
      players,
      localPlayerId,
      phase,
      localIsGhost,
      localIsVampire,
      canFreeWalk,
      eliminatedPlayerId,
      onLocalMoveBroadcast,
      onZoneChanged,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglFailed, setWebglFailed] = useState(false);

    const propsRef = useRef({
      players,
      localPlayerId,
      phase,
      localIsGhost,
      localIsVampire,
      canFreeWalk,
      eliminatedPlayerId,
      onLocalMoveBroadcast,
      onZoneChanged,
    });
    propsRef.current = {
      players,
      localPlayerId,
      phase,
      localIsGhost,
      localIsVampire,
      canFreeWalk,
      eliminatedPlayerId,
      onLocalMoveBroadcast,
      onZoneChanged,
    };

    const joystickRef = useRef({ dx: 0, dy: 0 });
    const keysRef = useRef(new Set<string>());
    const jumpSignalRef = useRef(false);
    const camRef = useRef({
      yaw: 0,
      pitch: 0.42,
      distance: 8.6,
      dragging: false,
      lastX: 0,
      lastY: 0,
    });

    useImperativeHandle(ref, () => ({
      setJoystickVector: (dx, dy) => {
        joystickRef.current.dx = dx;
        joystickRef.current.dy = dy;
      },
      triggerJump: () => {
        jumpSignalRef.current = true;
      },
      resetCamera: () => {
        camRef.current.yaw = 0;
        camRef.current.pitch = 0.42;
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
        });
      } catch {
        setWebglFailed(true);
        return;
      }

      const w0 = Math.max(1, container.clientWidth || 360);
      const h0 = Math.max(1, container.clientHeight || 640);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w0, h0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const skyColor = new THREE.Color('#182844');
      scene.background = skyColor;
      const fog = new THREE.FogExp2('#182844', 0.022);
      scene.fog = fog;

      const camera = new THREE.PerspectiveCamera(48, w0 / h0, 0.15, 95);
      camera.position.set(0, 6.2, 10.5);

      // ===================== IŞIKLANDIRMA (GÜNDÜZ / SABAH / GECE GEÇİŞLİ) =====================
      const hemiLight = new THREE.HemisphereLight('#8ab4e0', '#242e3d', 0.9);
      scene.add(hemiLight);

      const mainDirLight = new THREE.DirectionalLight('#d8e8ff', 1.2);
      mainDirLight.position.set(12, 18, 10);
      mainDirLight.castShadow = true;
      mainDirLight.shadow.mapSize.set(1024, 1024);
      mainDirLight.shadow.camera.near = 2;
      mainDirLight.shadow.camera.far = 55;
      mainDirLight.shadow.camera.left = -22;
      mainDirLight.shadow.camera.right = 22;
      mainDirLight.shadow.camera.top = 22;
      mainDirLight.shadow.camera.bottom = -22;
      scene.add(mainDirLight);

      // Merkez kamp ateşi sıcak ışığı
      const campfireLight = new THREE.PointLight('#ff9a3c', 4.2, 16, 1.5);
      campfireLight.position.set(0, 1.55, 0);
      scene.add(campfireLight);

      // Ay / Güneş diski
      const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 18, 16),
        new THREE.MeshBasicMaterial({ color: '#dbeafe' })
      );
      moonMesh.position.set(-18, 26, -38);
      scene.add(moonMesh);

      // ===================== KÖY ZEMİNİ & TAŞ MEYDAN =====================
      const cobbleTex = makeCobbleTexture();
      const groundMat = new THREE.MeshStandardMaterial({ color: '#24353d', roughness: 0.95 });
      const ground = new THREE.Mesh(new THREE.CircleGeometry(36, 40), groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      const plazaMat = new THREE.MeshStandardMaterial({
        map: cobbleTex,
        roughness: 0.88,
      });
      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 11.8, 0.08, 32), plazaMat);
      plaza.position.y = 0.01;
      plaza.receiveShadow = true;
      scene.add(plaza);

      // 4 Ana Taş Cadde
      for (const rotY of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
        const road = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 36), plazaMat);
        road.position.y = 0.015;
        road.rotation.y = rotY;
        road.receiveShadow = true;
        scene.add(road);
      }

      // Ortak köy yapı materyalleri (Reka koyu mavi, açık mavi, taş gri, kırık beyaz, koyu ahşap, mor)
      const wallOffWhite = new THREE.MeshStandardMaterial({ color: '#dcd7ce', roughness: 0.85 });
      const wallStone = new THREE.MeshStandardMaterial({ color: '#5c6675', roughness: 0.88 });
      const darkWood = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.82 });
      const roofSlate = new THREE.MeshStandardMaterial({ color: '#24354d', roughness: 0.78 });
      const roofViolet = new THREE.MeshStandardMaterial({ color: '#3e2d5c', roughness: 0.78 });
      const roofTeal = new THREE.MeshStandardMaterial({ color: '#1b5a63', roughness: 0.78 });
      const warmWindow = new THREE.MeshBasicMaterial({ color: '#ffd573' });
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#60a5fa',
        emissive: '#1e3a8a',
        emissiveIntensity: 0.35,
        roughness: 0.2,
      });
      const pineMat = new THREE.MeshStandardMaterial({ color: '#1e3a34', roughness: 0.92 });
      const lampGlowMat = new THREE.MeshStandardMaterial({
        color: '#ffe8a3',
        emissive: '#ffb238',
        emissiveIntensity: 2.0,
      });

      const colliders: BoxCollider[] = [];
      const disposableExtras: Array<{ dispose: () => void }> = [
        cobbleTex,
        groundMat,
        plazaMat,
        wallOffWhite,
        wallStone,
        darkWood,
        roofSlate,
        roofViolet,
        roofTeal,
        warmWindow,
        waterMat,
        pineMat,
        lampGlowMat,
      ];

      // ===================== MERKEZ TOPLANTI KAMP ATEŞİ & OTURMA KÜTÜKLERİ =====================
      const fireStoneRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.18, 8, 16), wallStone);
      fireStoneRing.rotation.x = Math.PI / 2;
      fireStoneRing.position.y = 0.14;
      scene.add(fireStoneRing);

      const flameMat = new THREE.MeshBasicMaterial({ color: '#ff942e', transparent: true, opacity: 0.92 });
      const flameInnerMat = new THREE.MeshBasicMaterial({ color: '#fff08a', transparent: true, opacity: 0.95 });
      disposableExtras.push(flameMat, flameInnerMat);

      const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.35, 7), flameMat);
      flameOuter.position.y = 0.75;
      scene.add(flameOuter);

      const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.88, 6), flameInnerMat);
      flameInner.position.y = 0.56;
      scene.add(flameInner);

      colliders.push({ minX: -1.35, maxX: 1.35, minZ: -1.35, maxZ: 1.35 });

      // Çeşme (Kuzey Meydan Kenarı: x=0, z=-8.2)
      const fountainGroup = new THREE.Group();
      fountainGroup.position.set(0, 0, -8.2);
      const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.65, 14), wallStone);
      fBasin.position.y = 0.32;
      fountainGroup.add(fBasin);
      const fWater = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.12, 14), waterMat);
      fWater.position.y = 0.62;
      fountainGroup.add(fWater);
      const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.75, 10), wallStone);
      fPillar.position.y = 1.05;
      fountainGroup.add(fPillar);
      scene.add(fountainGroup);
      colliders.push({ minX: -1.8, maxX: 1.8, minZ: -10.0, maxZ: -6.4 });

      // ===================== ELEME PORTAL SAHNESİ (GÜNEY MEYDAN: x=0, z=+9.2) =====================
      const portalGroup = new THREE.Group();
      portalGroup.position.set(0, 0, 9.2);
      const portalBase = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.6, 0.34, 16), wallStone);
      portalBase.position.y = 0.17;
      portalGroup.add(portalBase);

      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.2, 0.42), wallStone);
        col.position.set(side * 1.45, 1.75, 0);
        portalGroup.add(col);
      }
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 0.52), wallStone);
      archTop.position.set(0, 3.35, 0);
      portalGroup.add(archTop);

      const portalRingMat = new THREE.MeshBasicMaterial({
        color: '#a78bfa',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const portalBeamMat = new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      });
      disposableExtras.push(portalRingMat, portalBeamMat);

      const portalRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.09, 10, 28), portalRingMat);
      portalRing.position.set(0, 1.85, 0);
      portalGroup.add(portalRing);

      const portalBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 5.5, 16, 1, true), portalBeamMat);
      portalBeam.position.set(0, 2.8, 0);
      portalGroup.add(portalBeam);
      scene.add(portalGroup);

      // ===================== KÖY BİNALARI (BELEDİYE, DOKTOR EVİ, DEDEKTİF OFİSİ, EVLER) =====================
      const addBuilding = (opts: {
        x: number;
        z: number;
        w: number;
        h: number;
        d: number;
        rotY?: number;
        wallMat: THREE.Material;
        roofMat: THREE.Material;
        label?: string;
        signBg?: string;
        signBorder?: string;
      }) => {
        const g = new THREE.Group();
        g.position.set(opts.x, 0, opts.z);
        g.rotation.y = opts.rotY ?? 0;

        const body = new THREE.Mesh(new THREE.BoxGeometry(opts.w, opts.h, opts.d), opts.wallMat);
        body.position.y = opts.h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // Koyu ahşap köşe direkleri
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, opts.h + 0.05, 0.22), darkWood);
            beam.position.set(sx * (opts.w / 2 - 0.06), opts.h / 2, sz * (opts.d / 2 - 0.06));
            g.add(beam);
          }
        }

        // Çatı
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(Math.max(opts.w, opts.d) * 0.78, opts.h * 0.62, 4),
          opts.roofMat
        );
        roof.position.y = opts.h + opts.h * 0.31;
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        g.add(roof);

        // Kapı & Pencereler
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7, 0.14), darkWood);
        door.position.set(0, 0.85, opts.d / 2 + 0.04);
        g.add(door);

        for (const wx of [-opts.w * 0.28, opts.w * 0.28]) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.82), warmWindow);
          win.position.set(wx, opts.h * 0.62, opts.d / 2 + 0.06);
          g.add(win);
        }

        // Bina tabelası
        if (opts.label) {
          const tex = makeBuildingPlaque(
            opts.label,
            opts.signBg || '#18243b',
            opts.signBorder || '#93c5fd'
          );
          disposableExtras.push(tex);
          const signMat = new THREE.MeshBasicMaterial({ map: tex });
          disposableExtras.push(signMat);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.68), signMat);
          sign.position.set(0, opts.h - 0.2, opts.d / 2 + 0.14);
          g.add(sign);
        }

        scene.add(g);
        const half = Math.max(opts.w, opts.d) * 0.55;
        colliders.push({
          minX: opts.x - half,
          maxX: opts.x + half,
          minZ: opts.z - half,
          maxZ: opts.z + half,
        });
      };

      // 1) Belediye / Toplantı Binası (Kuzey)
      addBuilding({
        x: 0,
        z: -16.2,
        w: 6.2,
        h: 4.4,
        d: 4.4,
        wallMat: wallStone,
        roofMat: roofSlate,
        label: 'TOPLANTI BİNASI',
        signBg: '#1e293b',
        signBorder: '#fcd34d',
      });

      // 2) Doktor Evi (Doğu)
      addBuilding({
        x: 14.5,
        z: -2.2,
        w: 4.6,
        h: 3.4,
        d: 4.0,
        rotY: -Math.PI / 2,
        wallMat: wallOffWhite,
        roofMat: roofTeal,
        label: 'DOKTOR EVİ ✚',
        signBg: '#0f4c5c',
        signBorder: '#5eead4',
      });

      // 3) Dedektif Ofisi (Batı)
      addBuilding({
        x: -14.5,
        z: -2.2,
        w: 4.6,
        h: 3.4,
        d: 4.0,
        rotY: Math.PI / 2,
        wallMat: wallStone,
        roofMat: roofSlate,
        label: 'DEDEKTİF OFİSİ',
        signBg: '#172554',
        signBorder: '#f5c542',
      });

      // 4) Köy Evleri (4 köşe sokak)
      addBuilding({
        x: 12.2,
        z: 9.8,
        w: 4.0,
        h: 3.1,
        d: 3.6,
        rotY: -Math.PI * 0.72,
        wallMat: wallOffWhite,
        roofMat: roofSlate,
      });
      addBuilding({
        x: -12.2,
        z: 9.8,
        w: 4.0,
        h: 3.1,
        d: 3.6,
        rotY: Math.PI * 0.72,
        wallMat: wallOffWhite,
        roofMat: roofViolet,
      });
      addBuilding({
        x: 7.4,
        z: 14.6,
        w: 3.8,
        h: 2.9,
        d: 3.4,
        rotY: Math.PI,
        wallMat: wallStone,
        roofMat: roofSlate,
      });
      addBuilding({
        x: -7.4,
        z: 14.6,
        w: 3.8,
        h: 2.9,
        d: 3.4,
        rotY: Math.PI,
        wallMat: wallOffWhite,
        roofMat: roofSlate,
      });

      // ===================== MEZARLIK (KUZEYDOĞU: x=+13, z=-13) =====================
      const graveGroup = new THREE.Group();
      graveGroup.position.set(13.2, 0, -13.0);
      const graveCoords: Array<[number, number]> = [
        [-1.8, -1.2],
        [0, -1.4],
        [1.8, -1.1],
        [-1.1, 0.9],
        [1.2, 1.1],
      ];
      for (const [gx, gz] of graveCoords) {
        const stone = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 0.22), wallStone);
        stone.position.set(gx, 0.55, gz);
        stone.rotation.z = (gx * 0.04);
        graveGroup.add(stone);
      }
      const graveSignTex = makeBuildingPlaque('MEZARLIK', '#1c1f2e', '#a78bfa');
      disposableExtras.push(graveSignTex);
      const graveSignMat = new THREE.MeshBasicMaterial({ map: graveSignTex });
      disposableExtras.push(graveSignMat);
      const graveSign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.58), graveSignMat);
      graveSign.position.set(0, 1.75, 2.2);
      graveSign.rotation.y = -Math.PI / 4;
      graveGroup.add(graveSign);
      scene.add(graveGroup);

      // ===================== VAMPİRLERİN GİZLİ ALANI (KUZEYBATI: x=-13.2, z=-13.0) =====================
      const cryptGroup = new THREE.Group();
      cryptGroup.position.set(-13.2, 0, -13.0);
      cryptGroup.rotation.y = Math.PI / 4;
      const cryptBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.0, 3.6), roofViolet);
      cryptBody.position.y = 1.5;
      cryptGroup.add(cryptBody);
      const cryptRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.2, 4), darkWood);
      cryptRoof.position.y = 4.1;
      cryptRoof.rotation.y = Math.PI / 4;
      cryptGroup.add(cryptRoof);
      const vampSignTex = makeBuildingPlaque('GİZLİ MAHZEN', '#3b0a17', '#fb7185');
      disposableExtras.push(vampSignTex);
      const vampSignMat = new THREE.MeshBasicMaterial({ map: vampSignTex });
      disposableExtras.push(vampSignMat);
      const vampSign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.62), vampSignMat);
      vampSign.position.set(0, 2.6, 1.9);
      cryptGroup.add(vampSign);
      scene.add(cryptGroup);
      colliders.push({ minX: -15.4, maxX: -11.0, minZ: -15.2, maxZ: -10.8 });

      // ===================== GECE SOKAK LAMBALARI & KÜÇÜK ORMAN =====================
      const lampLights: THREE.PointLight[] = [];
      const lampAngles = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * Math.PI * 2 + 0.35);
      for (const a of lampAngles) {
        const lx = Math.cos(a) * 10.2;
        const lz = Math.sin(a) * 10.2;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.1, 8), darkWood);
        pole.position.set(lx, 1.55, lz);
        scene.add(pole);

        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), lampGlowMat);
        globe.position.set(lx, 3.18, lz);
        scene.add(globe);

        // Performans: 4 ana sokak lambasında gerçek ışık, 4'ünde emissive glow
        if (lampLights.length < 4) {
          const pt = new THREE.PointLight('#ffcc66', 1.6, 11, 1.8);
          pt.position.set(lx, 3.0, lz);
          scene.add(pt);
          lampLights.push(pt);
        }
      }

      // Çevre küçük orman (düşük poligonlu çam ağaçları)
      const sharedTreeCone = new THREE.ConeGeometry(1.15, 2.6, 6);
      const sharedTreeTrunk = new THREE.CylinderGeometry(0.2, 0.26, 1.1, 6);
      disposableExtras.push(sharedTreeCone, sharedTreeTrunk);

      for (let i = 0; i < 34; i += 1) {
        const ang = (i / 34) * Math.PI * 2;
        const rad = 20.5 + (i % 3) * 3.1;
        const tx = Math.cos(ang) * rad;
        const tz = Math.sin(ang) * rad;
        const trunk = new THREE.Mesh(sharedTreeTrunk, darkWood);
        trunk.position.set(tx, 0.55, tz);
        scene.add(trunk);

        const leaves = new THREE.Mesh(sharedTreeCone, pineMat);
        leaves.position.set(tx, 2.25, tz);
        leaves.scale.setScalar(0.85 + (i % 4) * 0.16);
        scene.add(leaves);
      }

      // ===================== 3D STİLİZE AVATAR HAVUZU (20 OYUNCUYA KADAR 60 FPS) =====================
      const avatarGeos = createSharedAvatarGeometryPool();
      const avatarRigs = new Map<string, AvatarRig>();

      // Dokunmatik sağ alan kamera döndürme + klavye WASD
      const domEl = renderer.domElement;
      const onPointerDown = (e: PointerEvent) => {
        camRef.current.dragging = true;
        camRef.current.lastX = e.clientX;
        camRef.current.lastY = e.clientY;
        try {
          domEl.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!camRef.current.dragging) return;
        const dx = e.clientX - camRef.current.lastX;
        const dy = e.clientY - camRef.current.lastY;
        camRef.current.lastX = e.clientX;
        camRef.current.lastY = e.clientY;
        camRef.current.yaw -= dx * 0.0068;
        camRef.current.pitch = Math.max(0.16, Math.min(0.82, camRef.current.pitch + dy * 0.0045));
      };
      const onPointerUp = () => {
        camRef.current.dragging = false;
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        keysRef.current.add(e.code);
        if (e.code === 'Space') jumpSignalRef.current = true;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keysRef.current.delete(e.code);
      };

      domEl.addEventListener('pointerdown', onPointerDown);
      domEl.addEventListener('pointermove', onPointerMove);
      domEl.addEventListener('pointerup', onPointerUp);
      domEl.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      const resizeObserver = new ResizeObserver(() => {
        const w = Math.max(1, container.clientWidth || 360);
        const h = Math.max(1, container.clientHeight || 640);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // Yerel oyuncu hareket durumu
      const localPos = { x: 0, z: 5.2, yaw: 0 };
      let localPosInited = false;
      let lastBroadcastMs = 0;
      let lastZoneName = '';

      const resolveCollision = (nx: number, nz: number): { x: number; z: number } => {
        // Köy dış sınırı (yarıçap 19.2m)
        const dist = Math.hypot(nx, nz);
        let x = nx;
        let z = nz;
        if (dist > 19.2) {
          x = (x / dist) * 19.2;
          z = (z / dist) * 19.2;
        }
        const pad = 0.55;
        for (const c of colliders) {
          if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) {
            const dLeft = Math.abs(x - (c.minX - pad));
            const dRight = Math.abs(c.maxX + pad - x);
            const dTop = Math.abs(z - (c.minZ - pad));
            const dBot = Math.abs(c.maxZ + pad - z);
            const m = Math.min(dLeft, dRight, dTop, dBot);
            if (m === dLeft) x = c.minX - pad;
            else if (m === dRight) x = c.maxX + pad;
            else if (m === dTop) z = c.minZ - pad;
            else z = c.maxZ + pad;
          }
        }
        return { x, z };
      };

      // ===================== 60 FPS ANA DÖNGÜ =====================
      let rafId = 0;
      let lastTs = performance.now();
      const targetSky = new THREE.Color();

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        const t = now * 0.001;

        const p = propsRef.current;

        // 1) Gündüz / Gece / Sabah Dinamik Işık ve Sis Geçişi
        if (p.phase === 'night') {
          targetSky.set('#081022');
          fog.density += (0.044 - fog.density) * Math.min(1, dt * 2.5);
          hemiLight.intensity += (0.38 - hemiLight.intensity) * Math.min(1, dt * 2.5);
          mainDirLight.intensity += (0.65 - mainDirLight.intensity) * Math.min(1, dt * 2.5);
          mainDirLight.color.lerp(new THREE.Color('#8cb8ff'), dt * 2.5);
          moonMesh.position.y += (26 - moonMesh.position.y) * Math.min(1, dt * 2);
          (moonMesh.material as THREE.MeshBasicMaterial).color.set('#dbeafe');
        } else if (p.phase === 'dawn') {
          targetSky.set('#36496e');
          fog.density += (0.024 - fog.density) * Math.min(1, dt * 2.2);
          hemiLight.intensity += (1.05 - hemiLight.intensity) * Math.min(1, dt * 2.2);
          mainDirLight.intensity += (1.35 - mainDirLight.intensity) * Math.min(1, dt * 2.2);
          mainDirLight.color.lerp(new THREE.Color('#ffd39e'), dt * 2.5);
          moonMesh.position.y += (18 - moonMesh.position.y) * Math.min(1, dt * 2);
          (moonMesh.material as THREE.MeshBasicMaterial).color.set('#ffe4a8');
        } else {
          targetSky.set('#182844');
          fog.density += (0.02 - fog.density) * Math.min(1, dt * 2.2);
          hemiLight.intensity += (0.95 - hemiLight.intensity) * Math.min(1, dt * 2.2);
          mainDirLight.intensity += (1.15 - mainDirLight.intensity) * Math.min(1, dt * 2.2);
          mainDirLight.color.lerp(new THREE.Color('#d8e8ff'), dt * 2.2);
        }
        skyColor.lerp(targetSky, Math.min(1, dt * 2.2));
        fog.color.copy(skyColor);

        // Kamp ateşi ve sokak lambaları titremesi
        campfireLight.intensity = 3.9 + Math.sin(t * 9.5) * 0.45 + Math.cos(t * 15) * 0.25;
        flameOuter.scale.set(1 + Math.sin(t * 11) * 0.08, 1 + Math.cos(t * 13) * 0.14, 1);
        flameInner.scale.set(1, 1 + Math.sin(t * 16) * 0.16, 1);
        const lampBoost = p.phase === 'night' ? 3.2 : 1.5;
        for (const ll of lampLights) {
          ll.intensity += (lampBoost - ll.intensity) * Math.min(1, dt * 3);
        }

        // Eleme Portalı Efekti (Şiddetsiz sis/ışık portalı!)
        const isPortalActive = p.phase === 'elimination' && Boolean(p.eliminatedPlayerId);
        portalRing.rotation.z = t * (isPortalActive ? 2.4 : 0.45);
        portalRingMat.opacity += ((isPortalActive ? 0.95 : 0.36) - portalRingMat.opacity) * Math.min(1, dt * 4);
        portalBeamMat.opacity += ((isPortalActive ? 0.38 : 0.0) - portalBeamMat.opacity) * Math.min(1, dt * 4);

        // 2) Avatar Havuzunu Güncelle
        const activeIds = new Set(p.players.map((pl) => pl.id));
        for (const [id, rig] of avatarRigs.entries()) {
          if (!activeIds.has(id)) {
            scene.remove(rig.root);
            rig.dispose();
            avatarRigs.delete(id);
          }
        }

        for (const pl of p.players) {
          let rig = avatarRigs.get(pl.id);
          if (!rig) {
            rig = createStylizedAvatarRig(pl, avatarGeos);
            scene.add(rig.root);
            avatarRigs.set(pl.id, rig);
          }

          const isLocal = pl.id === p.localPlayerId;
          if (isLocal && !localPosInited) {
            localPos.x = pl.x;
            localPos.z = pl.z;
            localPos.yaw = pl.yaw;
            localPosInited = true;
          }

          // Yerel oyuncu hareketi (Lobi, Gece dolaşma veya Hayalet Modu!)
          let speedMag = 0;
          if (isLocal && (p.canFreeWalk || pl.isGhost)) {
            let ix = joystickRef.current.dx;
            let iy = joystickRef.current.dy;
            if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) iy -= 1;
            if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) iy += 1;
            if (keysRef.current.has('KeyA') || keysRef.current.has('ArrowLeft')) ix -= 1;
            if (keysRef.current.has('KeyD') || keysRef.current.has('ArrowRight')) ix += 1;

            const mag = Math.hypot(ix, iy);
            if (mag > 0.08) {
              const nx = ix / Math.max(1, mag);
              const ny = iy / Math.max(1, mag);
              const sinY = Math.sin(camRef.current.yaw);
              const cosY = Math.cos(camRef.current.yaw);
              const worldDx = nx * cosY + ny * sinY;
              const worldDz = -nx * sinY + ny * cosY;
              const moveSpeed = pl.isGhost ? 6.2 : 4.8;
              const next = resolveCollision(
                localPos.x + worldDx * moveSpeed * dt,
                localPos.z + worldDz * moveSpeed * dt
              );
              localPos.x = next.x;
              localPos.z = next.z;
              localPos.yaw = Math.atan2(worldDx, worldDz);
              speedMag = Math.min(1, mag);
            }

            if (jumpSignalRef.current) {
              jumpSignalRef.current = false;
              if (rig.jumpOffset <= 0.01) {
                rig.jumpVel = 5.4;
              }
            }

            rig.curX = localPos.x;
            rig.curZ = localPos.z;
            rig.curYaw = localPos.yaw;

            // Bölge adı bildirimi
            const zName = detectVillageZone(localPos.x, localPos.z);
            if (zName !== lastZoneName) {
              lastZoneName = zName;
              p.onZoneChanged?.(zName);
            }

            // Pozisyon yayını (~10 Hz)
            if (now - lastBroadcastMs > 100 && (speedMag > 0.05 || rig.jumpOffset > 0.02)) {
              lastBroadcastMs = now;
              p.onLocalMoveBroadcast?.(localPos.x, localPos.z, localPos.yaw);
            }
          } else {
            // Diğer oyuncular (veya toplantı/eleme aşamasındaki yerel oyuncu) hedefe yumuşak kayar
            let targetX = pl.x;
            let targetZ = pl.z;
            let targetYaw = pl.yaw;

            if (isPortalActive && pl.id === p.eliminatedPlayerId) {
              targetX = 0;
              targetZ = 9.2;
              targetYaw = Math.PI;
            } else if (p.phase === 'lobby' && pl.isBot) {
              // Lobide botlar köy meydanında canlı biçimde yürüyüp gezinir
              const seed = pl.seatNumber * 1.37;
              targetX = Math.cos(t * 0.22 + seed) * (4.2 + (pl.seatNumber % 4) * 1.4);
              targetZ = Math.sin(t * 0.18 + seed * 1.3) * (4.2 + (pl.seatNumber % 3) * 1.4);
              targetYaw = Math.atan2(targetX - rig.curX, targetZ - rig.curZ);
            }

            const prevX = rig.curX;
            const prevZ = rig.curZ;
            const lerpK = 1 - Math.exp(-6.5 * dt);
            rig.curX += (targetX - rig.curX) * lerpK;
            rig.curZ += (targetZ - rig.curZ) * lerpK;
            if (isLocal) {
              localPos.x = rig.curX;
              localPos.z = rig.curZ;
            }
            const movedDist = Math.hypot(rig.curX - prevX, rig.curZ - prevZ);
            speedMag = Math.min(1, movedDist / (dt * 4.5));

            // Kısa açısal interpolasyon
            let dYaw = targetYaw - rig.curYaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            rig.curYaw += dYaw * Math.min(1, dt * 8);
          }

          // Zıplama & portal yükselme fiziği
          if (rig.jumpOffset > 0 || rig.jumpVel > 0) {
            rig.jumpOffset += rig.jumpVel * dt;
            rig.jumpVel -= 15.5 * dt;
            if (rig.jumpOffset < 0) {
              rig.jumpOffset = 0;
              rig.jumpVel = 0;
            }
          }

          const portalLift =
            isPortalActive && pl.id === p.eliminatedPlayerId
              ? 0.45 + Math.sin(t * 3.5) * 0.22 + 0.55
              : 0;
          const ghostFloat = pl.isGhost ? 0.35 + Math.sin(t * 2.4 + pl.seatNumber) * 0.12 : 0;

          rig.root.position.set(rig.curX, rig.jumpOffset + ghostFloat + portalLift, rig.curZ);
          rig.bodyPivot.rotation.y = rig.curYaw;

          // Yürüme / Emote animasyonları
          const hasRecentEmote =
            Boolean(pl.activeEmote) && Boolean(pl.activeEmoteAt) && Date.now() - (pl.activeEmoteAt || 0) < 3200;
          const emoteEmoji = hasRecentEmote && pl.activeEmote ? EMOTE_EMOJI_MAP[pl.activeEmote] : null;

          if (speedMag > 0.08) {
            rig.walkPhase += dt * 10.5 * speedMag;
            const swing = Math.sin(rig.walkPhase) * 0.55 * speedMag;
            rig.leftLeg.rotation.x = swing;
            rig.rightLeg.rotation.x = -swing;
            rig.leftArm.rotation.x = -swing * 0.85;
            rig.rightArm.rotation.x = swing * 0.85;
            rig.bodyPivot.position.y = Math.abs(Math.cos(rig.walkPhase)) * 0.05;
          } else {
            rig.leftLeg.rotation.x *= 0.85;
            rig.rightLeg.rotation.x *= 0.85;
            rig.leftArm.rotation.x *= 0.85;
            rig.rightArm.rotation.x *= 0.85;
            rig.bodyPivot.position.y = Math.sin(t * 2.2 + pl.seatNumber) * 0.018;
          }

          if (hasRecentEmote && pl.activeEmote === 'wave') {
            rig.rightArm.rotation.z = -2.4 + Math.sin(t * 14) * 0.35;
          } else if (hasRecentEmote && pl.activeEmote === 'cheer') {
            rig.leftArm.rotation.z = 2.45;
            rig.rightArm.rotation.z = -2.45;
            rig.bodyPivot.position.y = Math.abs(Math.sin(t * 9)) * 0.22;
          } else {
            rig.leftArm.rotation.z = 0.14;
            rig.rightArm.rotation.z = -0.14;
          }

          // Sesli konuşma halkası nabzı
          const speakMat = rig.speakRing.material as THREE.MeshBasicMaterial;
          if (pl.isSpeaking && (pl.alive || p.localIsGhost)) {
            speakMat.opacity = 0.55 + Math.sin(t * 10) * 0.28;
            rig.speakRing.scale.setScalar(1 + Math.sin(t * 10) * 0.12);
          } else {
            speakMat.opacity = 0;
          }

          // Hayalet görünürlük & LOD (20m ötede yüz detayı kapatılır)
          applyAvatarGhostStyle(rig, pl.isGhost, p.localIsGhost || p.phase === 'finished');
          const distToCam = camera.position.distanceTo(rig.root.position);
          rig.detailGroup.visible = distToCam < 22;

          // Vampirler yalnızca kendi vampir arkadaşlarını kırmızı rozetle görebilir!
          const revealVamp =
            p.phase === 'finished'
              ? pl.role === 'vampire'
              : p.localIsVampire && pl.role === 'vampire';
          syncAvatarNameplate(rig, pl, {
            showReady: p.phase === 'lobby',
            revealVampireBadge: revealVamp,
            emoteEmoji,
          });
        }

        // 3) Üçüncü Şahıs / Sinematik Kamera Konumlandırma
        const camLookTarget = new THREE.Vector3();
        const camWantPos = new THREE.Vector3();

        if (isPortalActive) {
          camLookTarget.set(0, 1.9, 9.2);
          camWantPos.set(Math.sin(t * 0.45) * 2.2, 3.6, 16.5);
        } else if (p.phase === 'discussion' || p.phase === 'voting' || p.phase === 'dawn') {
          camLookTarget.set(0, 1.0, 0);
          const orbitYaw = camRef.current.yaw + Math.sin(t * 0.15) * 0.12;
          const r = 11.4;
          camWantPos.set(Math.sin(orbitYaw) * r, 5.6 + camRef.current.pitch * 3.5, Math.cos(orbitYaw) * r);
        } else {
          // Mobil 3. şahıs kamera: yerel avatarın biraz üstü ve arkası
          camLookTarget.set(localPos.x, 1.35, localPos.z);
          const dist = camRef.current.distance;
          const pitch = camRef.current.pitch;
          const yaw = camRef.current.yaw;
          camWantPos.set(
            localPos.x + Math.sin(yaw) * Math.cos(pitch) * dist,
            1.4 + Math.sin(pitch) * dist,
            localPos.z + Math.cos(yaw) * Math.cos(pitch) * dist
          );
        }

        camera.position.lerp(camWantPos, Math.min(1, dt * 6.5));
        camera.lookAt(camLookTarget);

        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        domEl.removeEventListener('pointerdown', onPointerDown);
        domEl.removeEventListener('pointermove', onPointerMove);
        domEl.removeEventListener('pointerup', onPointerUp);
        domEl.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);

        for (const rig of avatarRigs.values()) rig.dispose();
        avatarRigs.clear();
        avatarGeos.dispose();
        disposableExtras.forEach((d) => d.dispose());
        renderer.dispose();
      };
    }, []);

    if (webglFailed) {
      return (
        <div className="reka-vv-fallback">
          <span>3D Köy sahnesi açılamadı — 2D sosyal çıkarım modunda devam ediliyor.</span>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="reka-vv-canvas-mount"
        aria-label="Vampir Köylü 3D Köy Meydanı"
      />
    );
  }
);
