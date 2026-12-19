import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';

export interface HangmanCanvas3DHandle {
  resetCamera: () => void;
  triggerCorrectBurst: () => void;
  triggerWrongShake: () => void;
}

interface HangmanCanvas3DProps {
  /** 0..5 arası hata sayısı (5 kalp hakkı) */
  mistakes: number;
  /** 'playing' | 'won' | 'lost' */
  outcome: 'playing' | 'won' | 'lost';
  /** Soldaki sarkan bordo pankart metni (örn. "Çok Oyunculu\nMaç") */
  bannerText: string;
  /** Sağdaki 3D kara tahtada gösterilecek kısa maske (örn. "_ A N K A _") */
  chalkMask?: string;
}

function makeWoodTexture(base = '#6b4226', grain = '#3f2210', highlight = '#8c5a35'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 95; i += 1) {
      const x = (i * 29) % 256;
      const w = 1 + (i % 4);
      ctx.fillStyle = i % 3 === 0 ? highlight : grain;
      ctx.globalAlpha = i % 3 === 0 ? 0.2 : 0.34;
      ctx.fillRect(x, 0, w, 256);
    }
    // İnce ahşap damar çizgileri
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = grain;
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 28; k += 1) {
      const bx = k * 9.5;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.bezierCurveTo(bx + 4, 85, bx - 4, 170, bx + 2, 256);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRopeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c49b5c';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#7c5a2b';
    ctx.lineWidth = 5;
    for (let i = -128; i < 256; i += 12) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e7c88d';
    ctx.lineWidth = 2;
    for (let i = -128; i < 256; i += 12) {
      ctx.beginPath();
      ctx.moveTo(i + 3, 0);
      ctx.lineTo(i + 131, 128);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c5a57';
    ctx.fillRect(0, 0, 256, 256);
    // Taş blokları
    const rows = 4;
    const h = 256 / rows;
    for (let r = 0; r < rows; r += 1) {
      const offset = r % 2 === 0 ? 0 : 42;
      for (let col = -1; col < 4; col += 1) {
        const bx = col * 86 + offset;
        const by = r * h;
        const shade = 74 + ((r * 19 + col * 23) % 28);
        ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 6})`;
        ctx.fillRect(bx + 2, by + 2, 82, h - 4);
        ctx.strokeStyle = '#302e2c';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx + 1, by + 1, 84, h - 2);
      }
    }
    // Yosun benekleri
    for (let m = 0; m < 45; m += 1) {
      const mx = (m * 53) % 256;
      const my = (m * 37) % 256;
      ctx.fillStyle = m % 2 === 0 ? 'rgba(67, 114, 48, 0.45)' : 'rgba(92, 138, 62, 0.36)';
      ctx.beginPath();
      ctx.arc(mx, my, 4 + (m % 8), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 384);
    grad.addColorStop(0, '#6e1c16');
    grad.addColorStop(0.55, '#541310');
    grad.addColorStop(1, '#3b0b09');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 384);

    // Altın nakış kenarlık
    ctx.strokeStyle = '#e5b85c';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 326);
    ctx.strokeStyle = 'rgba(255, 228, 152, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 208, 306);

    // Üst defne çelengi & 3 oyuncu simgesi
    ctx.strokeStyle = '#f2cc74';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 92, 42, 0.25 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 92, 42, 0.15 * Math.PI, -0.35 * Math.PI, true);
    ctx.stroke();

    ctx.fillStyle = '#f7d887';
    // Orta kişi
    ctx.beginPath();
    ctx.arc(128, 74, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(128, 108, 17, Math.PI, 0);
    ctx.fill();
    // Sol ve sağ kişi
    for (const sx of [98, 158]) {
      ctx.beginPath();
      ctx.arc(sx, 82, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, 110, 12, Math.PI, 0);
      ctx.fill();
    }

    // Metin
    ctx.fillStyle = '#fff1cc';
    ctx.textAlign = 'center';
    ctx.font = 'bold 29px Georgia, serif';
    const lines = label.split('\n');
    const startY = 192 - ((lines.length - 1) * 34) / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, 128, startY + i * 38, 196);
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawChalkboardCanvas(canvas: HTMLCanvasElement, mistakes: number, mask?: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Mat arduvaz kara tahta zemini
  ctx.fillStyle = '#1b2024';
  ctx.fillRect(0, 0, w, h);

  // Hafif tebeşir tozu dokusu
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let i = 0; i < 60; i += 1) {
    ctx.fillRect((i * 47) % w, (i * 29) % h, 22, 6);
  }

  // Tebeşir darağacı çizimi
  ctx.strokeStyle = 'rgba(244, 248, 250, 0.88)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Taban
  ctx.beginPath();
  ctx.moveTo(46, 206);
  ctx.lineTo(132, 206);
  // Direk
  ctx.moveTo(76, 206);
  ctx.lineTo(76, 44);
  // Üst kiriş
  ctx.lineTo(176, 44);
  // İp
  ctx.lineTo(176, 74);
  ctx.stroke();

  // 5 Hata adımlı tebeşir adam
  if (mistakes >= 1) {
    ctx.beginPath();
    ctx.arc(176, 94, 18, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (mistakes >= 2) {
    ctx.beginPath();
    ctx.moveTo(176, 112);
    ctx.lineTo(176, 162);
    ctx.stroke();
  }
  if (mistakes >= 3) {
    ctx.beginPath();
    ctx.moveTo(176, 126);
    ctx.lineTo(150, 148);
    ctx.moveTo(176, 126);
    ctx.lineTo(202, 148);
    ctx.stroke();
  }
  if (mistakes >= 4) {
    ctx.beginPath();
    ctx.moveTo(176, 162);
    ctx.lineTo(154, 196);
    ctx.stroke();
  }
  if (mistakes >= 5) {
    ctx.beginPath();
    ctx.moveTo(176, 162);
    ctx.lineTo(198, 196);
    ctx.stroke();
  }

  // Alt tebeşir çizgileri
  ctx.fillStyle = 'rgba(244, 248, 250, 0.82)';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  const shortMask = (mask || '_ _ _ _').slice(0, 14);
  ctx.fillText(shortMask, w / 2, 248, w - 24);
}

function makeSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#0d192e');
    grad.addColorStop(0.32, '#1d3457');
    grad.addColorStop(0.62, '#3d5e85');
    grad.addColorStop(0.84, '#6e8ead');
    grad.addColorStop(1, '#394c61');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Yıldızlar
    for (let i = 0; i < 85; i += 1) {
      const x = (i * 97 + 13) % 512;
      const y = (i * 43 + 7) % 210;
      const r = i % 5 === 0 ? 1.8 : 1.0;
      ctx.fillStyle = `rgba(255, 250, 232, ${0.35 + (i % 5) * 0.14})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Yumuşak alacakaranlık bulut katmanları
    for (let cl = 0; cl < 9; cl += 1) {
      const cx = (cl * 78 + 30) % 512;
      const cy = 155 + (cl % 4) * 34;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 78);
      rg.addColorStop(0, 'rgba(182, 206, 232, 0.28)');
      rg.addColorStop(1, 'rgba(182, 206, 232, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, 78, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const HangmanCanvas3D = forwardRef<HangmanCanvas3DHandle, HangmanCanvas3DProps>(
  function HangmanCanvas3D({ mistakes, outcome, bannerText, chalkMask }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglFailed, setWebglFailed] = useState(false);

    const liveStateRef = useRef({
      mistakes,
      outcome,
      bannerText,
      chalkMask,
    });
    liveStateRef.current = { mistakes, outcome, bannerText, chalkMask };

    // Kamera & animasyon sinyalleri
    const camOrbitRef = useRef({
      yaw: 0,
      pitch: 0.04,
      targetYaw: 0,
      targetPitch: 0.04,
      dragging: false,
      lastX: 0,
      lastY: 0,
    });
    const swingVelRef = useRef(0);
    const swingAngleRef = useRef(0);
    const burstSignalRef = useRef<'none' | 'correct' | 'wrong'>('none');
    const prevMistakesRef = useRef(mistakes);
    const chalkUpdaterRef = useRef<(() => void) | null>(null);
    const bannerUpdaterRef = useRef<(() => void) | null>(null);

    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        camOrbitRef.current.targetYaw = 0;
        camOrbitRef.current.targetPitch = 0.04;
      },
      triggerCorrectBurst: () => {
        burstSignalRef.current = 'correct';
      },
      triggerWrongShake: () => {
        swingVelRef.current += 2.8;
        burstSignalRef.current = 'wrong';
      },
    }));

    // Hata sayısı veya maske değişince 3D kara tahta & sarkaç darbesini tetikle
    useEffect(() => {
      if (mistakes > prevMistakesRef.current) {
        swingVelRef.current += 2.6 + mistakes * 0.32;
        burstSignalRef.current = 'wrong';
      }
      prevMistakesRef.current = mistakes;
      chalkUpdaterRef.current?.();
    }, [mistakes, chalkMask]);

    useEffect(() => {
      bannerUpdaterRef.current?.();
    }, [bannerText]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglFailed(true);
        return;
      }

      const initW = Math.max(1, container.clientWidth || 360);
      const initH = Math.max(1, container.clientHeight || 280);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(initW, initH);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const skyTex = makeSkyTexture();
      scene.background = skyTex;
      scene.fog = new THREE.FogExp2('#243854', 0.048);

      const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 60);
      camera.position.set(0.05, 1.95, 5.55);
      camera.lookAt(0, 1.48, 0);

      // ===================== IŞIKLANDIRMA (ALACAKARANLIK + SICAK FENER) =====================
      const hemiLight = new THREE.HemisphereLight('#8cb4e0', '#3d2a1d', 0.85);
      scene.add(hemiLight);

      const moonLight = new THREE.DirectionalLight('#c4dcff', 1.15);
      moonLight.position.set(4.5, 7.5, 4.2);
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(1024, 1024);
      moonLight.shadow.camera.near = 1;
      moonLight.shadow.camera.far = 20;
      moonLight.shadow.camera.left = -4;
      moonLight.shadow.camera.right = 4;
      moonLight.shadow.camera.top = 4;
      moonLight.shadow.camera.bottom = -2;
      scene.add(moonLight);

      const fillWarm = new THREE.DirectionalLight('#ffbe78', 0.42);
      fillWarm.position.set(-4.0, 2.8, 3.0);
      scene.add(fillWarm);

      // Dokular & Materyaller
      const woodTex = makeWoodTexture('#6b4226', '#3d200e', '#8e5a36');
      const darkWoodTex = makeWoodTexture('#4c2d17', '#2b1508', '#6a4124');
      const puppetWoodTex = makeWoodTexture('#deb27e', '#b9854c', '#f2cf9e');
      const ropeTex = makeRopeTexture();
      const stoneTex = makeStoneTexture();

      const woodMat = new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.78,
        metalness: 0.04,
      });
      const darkWoodMat = new THREE.MeshStandardMaterial({
        map: darkWoodTex,
        roughness: 0.82,
        metalness: 0.05,
      });
      const ropeMat = new THREE.MeshStandardMaterial({
        map: ropeTex,
        roughness: 0.9,
        metalness: 0.02,
      });
      const stoneMat = new THREE.MeshStandardMaterial({
        map: stoneTex,
        roughness: 0.88,
        metalness: 0.05,
      });
      const ironMat = new THREE.MeshStandardMaterial({
        color: '#23262c',
        roughness: 0.42,
        metalness: 0.72,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#e6b84c',
        roughness: 0.3,
        metalness: 0.8,
      });
      const mossMat = new THREE.MeshStandardMaterial({
        color: '#467330',
        roughness: 0.92,
      });

      // ===================== 1) YOSUNLU TAŞ TERAS & KAİDE =====================
      const stageGroup = new THREE.Group();
      scene.add(stageGroup);

      const lowerBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.65, 3.2), stoneMat);
      lowerBase.position.set(0, -0.32, 0);
      lowerBase.receiveShadow = true;
      stageGroup.add(lowerBase);

      const upperPedestal = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.34, 2.05), stoneMat);
      upperPedestal.position.set(-0.08, 0.17, -0.04);
      upperPedestal.receiveShadow = true;
      upperPedestal.castShadow = true;
      stageGroup.add(upperPedestal);

      // Dekoratif yosun kümeleri & köşe taşları
      const mossPositions: Array<[number, number, number, number]> = [
        [-1.72, 0.34, 0.92, 0.19],
        [-1.45, 0.33, 0.98, 0.14],
        [1.48, 0.33, 0.92, 0.18],
        [1.18, 0.34, 0.96, 0.13],
        [-0.25, 0.33, 0.98, 0.12],
        [0.52, 0.33, 0.96, 0.14],
      ];
      for (const [mx, my, mz, mr] of mossPositions) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(mr, 0), mossMat);
        tuft.scale.set(1.4, 0.55, 1.0);
        tuft.position.set(mx, my, mz);
        stageGroup.add(tuft);
      }

      // ===================== 2) 3D MEŞE DARAĞACI + HALAT SARGILARI =====================
      const gallowsGroup = new THREE.Group();
      gallowsGroup.position.set(-0.22, 0.34, 0);
      stageGroup.add(gallowsGroup);

      const postX = -0.58;
      // Ana kalın dikey meşe direk
      const mainPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.42, 0.32), woodMat);
      mainPost.position.set(postX, 1.21, 0);
      mainPost.castShadow = true;
      mainPost.receiveShadow = true;
      gallowsGroup.add(mainPost);

      // Direk taban çapraz ayak destekleri
      const baseFootX = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.38), darkWoodMat);
      baseFootX.position.set(postX, 0.09, 0);
      baseFootX.castShadow = true;
      gallowsGroup.add(baseFootX);

      const baseFootZ = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.96), darkWoodMat);
      baseFootZ.position.set(postX, 0.09, 0);
      baseFootZ.castShadow = true;
      gallowsGroup.add(baseFootZ);

      // 4 çapraz ayak payandası
      const strutAngles: Array<[number, number, number]> = [
        [postX - 0.25, 0.32, 0.45],
        [postX + 0.25, 0.32, -0.45],
      ];
      for (const [sx, sy, rotZ] of strutAngles) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.16), darkWoodMat);
        leg.position.set(sx, sy, 0);
        leg.rotation.z = rotZ;
        leg.castShadow = true;
        gallowsGroup.add(leg);
      }

      // Üst yatay kalın meşe kiriş
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.26, 0.28), woodMat);
      topBeam.position.set(postX + 0.62, 2.28, 0);
      topBeam.castShadow = true;
      topBeam.receiveShadow = true;
      gallowsGroup.add(topBeam);

      // Üst köşe açılı destek kirişi
      const cornerBrace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.86, 0.18), darkWoodMat);
      cornerBrace.position.set(postX + 0.36, 1.9, 0);
      cornerBrace.rotation.z = -Math.PI / 4;
      cornerBrace.castShadow = true;
      gallowsGroup.add(cornerBrace);

      // Direk etrafına sarılmış kalın 3D kendir halat halkaları (alt & orta)
      for (const baseY of [0.68, 1.54]) {
        for (let r = 0; r < 3; r += 1) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.044, 10, 22), ropeMat);
          ring.rotation.x = Math.PI / 2;
          ring.rotation.y = r * 0.14;
          ring.position.set(postX, baseY + r * 0.068, 0);
          ring.castShadow = true;
          gallowsGroup.add(ring);
        }
      }

      // Üst kirişte ipin bağlandığı halat düğüm halkaları
      const ropeX = postX + 1.05; // x ≈ +0.47 lokal -> sahne merkezine çok yakın!
      for (let r = 0; r < 4; r += 1) {
        const knotRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.036, 10, 20), ropeMat);
        knotRing.rotation.y = Math.PI / 2;
        knotRing.position.set(ropeX - 0.075 + r * 0.05, 2.28, 0);
        knotRing.castShadow = true;
        gallowsGroup.add(knotRing);
      }

      // ===================== 3) SALLANAN 3D DEMİR FENER + CANLI IŞIK =====================
      const lanternBracket = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.028, 8, 20, Math.PI * 0.85),
        ironMat
      );
      lanternBracket.position.set(postX - 0.32, 2.1, 0.08);
      lanternBracket.rotation.z = 0.25;
      gallowsGroup.add(lanternBracket);

      const lanternPivot = new THREE.Group();
      lanternPivot.position.set(postX - 0.54, 2.22, 0.08);
      gallowsGroup.add(lanternPivot);

      const lanternChain = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), ironMat);
      lanternChain.position.y = -0.11;
      lanternPivot.add(lanternChain);

      const lanternRoof = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 6), ironMat);
      lanternRoof.position.y = -0.25;
      lanternPivot.add(lanternRoof);

      const lanternGlowMat = new THREE.MeshStandardMaterial({
        color: '#ffe29a',
        emissive: '#ff9d22',
        emissiveIntensity: 2.2,
        roughness: 0.2,
      });
      const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.22, 6), lanternGlowMat);
      lanternGlass.position.y = -0.42;
      lanternPivot.add(lanternGlass);

      const lanternBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.07, 6), ironMat);
      lanternBottom.position.y = -0.55;
      lanternPivot.add(lanternBottom);

      const lanternPointLight = new THREE.PointLight('#ffaa38', 3.4, 7.5, 1.5);
      lanternPointLight.position.set(0, -0.42, 0.14);
      lanternPointLight.castShadow = true;
      lanternPivot.add(lanternPointLight);

      // ===================== 4) SALLANAN 3D BORDO PANKART ("ÇOK OYUNCULU MAÇ") =====================
      const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.92, 10), darkWoodMat);
      bannerPole.rotation.z = Math.PI / 2;
      bannerPole.position.set(postX - 0.56, 1.82, 0.06);
      gallowsGroup.add(bannerPole);

      const poleCap = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), goldMat);
      poleCap.position.set(postX - 1.03, 1.82, 0.06);
      gallowsGroup.add(poleCap);

      const bannerPivot = new THREE.Group();
      bannerPivot.position.set(postX - 0.62, 1.8, 0.06);
      gallowsGroup.add(bannerPivot);

      let bannerTex = makeBannerTexture(liveStateRef.current.bannerText);
      const bannerMat = new THREE.MeshStandardMaterial({
        map: bannerTex,
        roughness: 0.82,
        side: THREE.DoubleSide,
      });
      const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.1), bannerMat);
      bannerMesh.position.set(0, -0.57, 0);
      bannerMesh.castShadow = true;
      bannerPivot.add(bannerMesh);

      bannerUpdaterRef.current = () => {
        const nextTex = makeBannerTexture(liveStateRef.current.bannerText);
        bannerMat.map = nextTex;
        bannerMat.needsUpdate = true;
        bannerTex.dispose();
        bannerTex = nextTex;
      };

      // ===================== 5) SAĞDAKİ 3D AHŞAP ŞÖVALE & CANLI KARA TAHTA =====================
      const easelGroup = new THREE.Group();
      easelGroup.position.set(1.48, 0.34, 0.25);
      easelGroup.rotation.y = -0.34;
      stageGroup.add(easelGroup);

      // Şövale 3 ahşap bacağı
      const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.38, 0.065), darkWoodMat);
      leftLeg.position.set(-0.34, 0.65, 0.06);
      leftLeg.rotation.z = -0.14;
      leftLeg.rotation.x = -0.1;
      easelGroup.add(leftLeg);

      const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.38, 0.065), darkWoodMat);
      rightLeg.position.set(0.34, 0.65, 0.06);
      rightLeg.rotation.z = 0.14;
      rightLeg.rotation.x = -0.1;
      easelGroup.add(rightLeg);

      const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.06), darkWoodMat);
      backLeg.position.set(0, 0.64, -0.28);
      backLeg.rotation.x = 0.24;
      easelGroup.add(backLeg);

      // Kara tahta çerçevesi
      const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.06, 0.07), woodMat);
      boardFrame.position.set(0, 1.06, 0.04);
      boardFrame.rotation.x = -0.1;
      boardFrame.castShadow = true;
      easelGroup.add(boardFrame);

      const chalkCanvas = document.createElement('canvas');
      chalkCanvas.width = 256;
      chalkCanvas.height = 280;
      drawChalkboardCanvas(chalkCanvas, liveStateRef.current.mistakes, liveStateRef.current.chalkMask);
      const chalkTex = new THREE.CanvasTexture(chalkCanvas);
      chalkTex.colorSpace = THREE.SRGBColorSpace;
      const chalkPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.94),
        new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.9 })
      );
      chalkPlane.position.set(0, 1.06, 0.082);
      chalkPlane.rotation.x = -0.1;
      easelGroup.add(chalkPlane);

      chalkUpdaterRef.current = () => {
        drawChalkboardCanvas(chalkCanvas, liveStateRef.current.mistakes, liveStateRef.current.chalkMask);
        chalkTex.needsUpdate = true;
      };

      // ===================== 6) 3D EKLEMLİ AHŞAP KUKLA (5 KALP / 5 HATA ADIMI) =====================
      const ropePivot = new THREE.Group();
      ropePivot.position.set(ropeX, 2.26, 0);
      gallowsGroup.add(ropePivot);

      // Sarkan halat + düğüm boğumları
      const hangRope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.62, 10), ropeMat);
      hangRope.position.y = -0.31;
      hangRope.castShadow = true;
      ropePivot.add(hangRope);

      for (let k = 0; k < 3; k += 1) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.026, 8, 16), ropeMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.y = -0.47 - k * 0.042;
        ropePivot.add(coil);
      }

      // Ahşap kukla materyalleri (Görseldeki sıcak oyma ahşap + ortaçağ yelek)
      const puppetWoodMat = new THREE.MeshStandardMaterial({
        map: puppetWoodTex,
        roughness: 0.48,
        metalness: 0.06,
      });
      const tunicMat = new THREE.MeshStandardMaterial({
        color: '#dfd2b8',
        roughness: 0.82,
      });
      const vestMat = new THREE.MeshStandardMaterial({
        color: '#6e4225',
        roughness: 0.72,
      });
      const pantsMat = new THREE.MeshStandardMaterial({
        color: '#7a5232',
        roughness: 0.78,
      });
      const beltMat = new THREE.MeshStandardMaterial({
        color: '#3c2110',
        roughness: 0.55,
      });

      const puppetRoot = new THREE.Group();
      puppetRoot.position.set(0, -0.66, 0);
      ropePivot.add(puppetRoot);

      // ADIM 1 (1. Hata): Oyma Ahşap Baş
      const partHead = new THREE.Group();
      const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 20), puppetWoodMat);
      headSphere.scale.set(0.96, 1.04, 0.96);
      headSphere.castShadow = true;
      partHead.add(headSphere);
      const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.1, 12), puppetWoodMat);
      neckCyl.position.y = -0.2;
      partHead.add(neckCyl);
      puppetRoot.add(partHead);

      // ADIM 2 (2. Hata): Ortaçağ Tunik + Deri Yelek Gövde + Altın Tokalı Kemer
      const partTorso = new THREE.Group();
      partTorso.position.y = -0.46;
      const tunicBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.44, 16), tunicMat);
      tunicBody.scale.set(1.12, 1, 0.78);
      tunicBody.castShadow = true;
      partTorso.add(tunicBody);

      // Sol ve sağ deri yelek kanatları
      for (const side of [-1, 1]) {
        const vestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.31), vestMat);
        vestPanel.position.set(side * 0.135, 0.0, 0.01);
        vestPanel.castShadow = true;
        partTorso.add(vestPanel);
      }
      // Kemer + Altın toka
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.075, 0.32), beltMat);
      belt.position.y = -0.17;
      partTorso.add(belt);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.04), goldMat);
      buckle.position.set(0, -0.17, 0.165);
      partTorso.add(buckle);
      puppetRoot.add(partTorso);

      // ADIM 3 (3. Hata): Sol & Sağ Eklemli Ahşap Kollar
      const partArms = new THREE.Group();
      partArms.position.y = -0.32;
      const armGroups: THREE.Group[] = [];
      for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.25, 0.02, 0);
        arm.rotation.z = side * 0.22;

        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.24, 12), tunicMat);
        sleeve.position.y = -0.11;
        sleeve.castShadow = true;
        arm.add(sleeve);

        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.22, 12), puppetWoodMat);
        forearm.position.y = -0.31;
        forearm.castShadow = true;
        arm.add(forearm);

        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), puppetWoodMat);
        hand.position.y = -0.44;
        arm.add(hand);

        armGroups.push(arm);
        partArms.add(arm);
      }
      puppetRoot.add(partArms);

      // ADIM 4 (4. Hata): Pantolon + Sol Bacak
      const partLeftLeg = new THREE.Group();
      partLeftLeg.position.y = -0.72;
      const hips = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.26), pantsMat);
      hips.position.y = 0.02;
      partLeftLeg.add(hips);

      const leftShort = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.2, 12), pantsMat);
      leftShort.position.set(-0.095, -0.12, 0);
      leftShort.castShadow = true;
      partLeftLeg.add(leftShort);

      const leftShin = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.24, 12), puppetWoodMat);
      leftShin.position.set(-0.095, -0.32, 0);
      leftShin.castShadow = true;
      partLeftLeg.add(leftShin);

      const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 12), puppetWoodMat);
      leftFoot.scale.set(0.95, 0.72, 1.35);
      leftFoot.position.set(-0.095, -0.45, 0.02);
      partLeftLeg.add(leftFoot);
      puppetRoot.add(partLeftLeg);

      // ADIM 5 (5. Hata): Sağ Bacak (Kukla Tamamlanır -> 0 Kalp!)
      const partRightLeg = new THREE.Group();
      partRightLeg.position.y = -0.72;
      const rightShort = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.2, 12), pantsMat);
      rightShort.position.set(0.095, -0.12, 0);
      rightShort.castShadow = true;
      partRightLeg.add(rightShort);

      const rightShin = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.24, 12), puppetWoodMat);
      rightShin.position.set(0.095, -0.32, 0);
      rightShin.castShadow = true;
      partRightLeg.add(rightShin);

      const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 12), puppetWoodMat);
      rightFoot.scale.set(0.95, 0.72, 1.35);
      rightFoot.position.set(0.095, -0.45, 0.02);
      partRightLeg.add(rightFoot);
      puppetRoot.add(partRightLeg);

      const bodyParts = [partHead, partTorso, partArms, partLeftLeg, partRightLeg];
      const partScales = [0, 0, 0, 0, 0];

      // ===================== 7) ARKA PLAN FANTASTİK KALE, ŞELALE, TAŞ KÖPRÜ & ORMAN =====================
      const bgGroup = new THREE.Group();
      scene.add(bgGroup);

      // Uzak mavi-lacivert dağ siluetleri
      const mountainMat = new THREE.MeshStandardMaterial({ color: '#2b405d', roughness: 0.95 });
      const hillMat = new THREE.MeshStandardMaterial({ color: '#1f3632', roughness: 0.94 });

      const mountainSpecs: Array<[number, number, number, number, number]> = [
        [-4.2, 0.8, -11.5, 4.2, 5.2],
        [0.4, 0.5, -13.0, 5.0, 4.6],
        [4.8, 1.1, -10.5, 4.6, 5.8],
        [3.1, 0.2, -6.5, 2.8, 3.0],
        [-3.4, 0.1, -6.2, 2.6, 2.4],
      ];
      for (const [mx, my, mz, rad, ht] of mountainSpecs) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(rad, ht, 7), mx > 2.2 && mz > -8 ? hillMat : mountainMat);
        m.position.set(mx, my, mz);
        bgGroup.add(m);
      }

      // Sağ tepedeki ortaçağ şatosu / kalesi
      const castleGroup = new THREE.Group();
      castleGroup.position.set(3.25, 1.85, -6.4);
      const castleMat = new THREE.MeshStandardMaterial({ color: '#39465c', roughness: 0.86 });
      const windowGlowMat = new THREE.MeshBasicMaterial({ color: '#ffcf6b' });

      const keep = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.7), castleMat);
      castleGroup.add(keep);

      for (const [tx, th, tz] of [
        [-0.58, 1.35, 0.15],
        [0.58, 1.48, 0.1],
        [0.02, 1.72, -0.18],
      ]) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, th, 8), castleMat);
        tower.position.set(tx, th * 0.5 - 0.35, tz);
        castleGroup.add(tower);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 8), darkWoodMat);
        roof.position.set(tx, th - 0.16, tz);
        castleGroup.add(roof);
        // Parlayan kale penceresi
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.13), windowGlowMat);
        win.position.set(tx, th * 0.55 - 0.2, tz + 0.21);
        castleGroup.add(win);
      }
      bgGroup.add(castleGroup);

      // Şelale ve taş kemer köprü (sağ vadi)
      const waterfallMat = new THREE.MeshBasicMaterial({
        color: '#a8d8f0',
        transparent: true,
        opacity: 0.72,
      });
      const waterfall = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.85), waterfallMat);
      waterfall.position.set(1.55, 0.65, -4.6);
      bgGroup.add(waterfall);

      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.35), stoneMat);
      bridgeDeck.position.set(0.65, 0.72, -4.4);
      bgGroup.add(bridgeDeck);

      // Sol köy evi silueti + sıcak pencere ışığı
      const cottage = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.8), darkWoodMat);
      cottage.position.set(-2.95, 0.6, -4.1);
      cottage.rotation.y = 0.32;
      bgGroup.add(cottage);
      const cottageRoof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.55, 4), castleMat);
      cottageRoof.position.set(-2.95, 1.28, -4.1);
      cottageRoof.rotation.y = Math.PI / 4 + 0.32;
      bgGroup.add(cottageRoof);
      const cottageWin = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.26), windowGlowMat);
      cottageWin.position.set(-2.62, 0.64, -3.66);
      cottageWin.rotation.y = 0.32;
      bgGroup.add(cottageWin);

      // Çam ağaçları (sol & sağ çerçeve)
      const pineMat = new THREE.MeshStandardMaterial({ color: '#1b3b28', roughness: 0.9 });
      const pineCoords: Array<[number, number, number, number]> = [
        [-2.35, 0.2, -3.2, 0.95],
        [-1.85, 0.1, -3.7, 0.82],
        [2.25, 0.3, -4.2, 0.9],
        [2.75, 0.4, -4.5, 1.05],
        [0.2, 0.2, -5.2, 0.75],
      ];
      for (const [px, py, pz, ps] of pineCoords) {
        const tree = new THREE.Group();
        tree.position.set(px, py, pz);
        for (let tier = 0; tier < 3; tier += 1) {
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry((0.46 - tier * 0.1) * ps, 0.65 * ps, 7),
            pineMat
          );
          cone.position.y = (0.35 + tier * 0.36) * ps;
          tree.add(cone);
        }
        bgGroup.add(tree);
      }

      // ===================== 8) UÇUŞAN ALTIN ATEŞ BÖCEKLERİ & PARILTI PARTİKÜLLERİ =====================
      const particleCount = 44;
      const pPositions = new Float32Array(particleCount * 3);
      const pBase = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i += 1) {
        const px = (Math.random() - 0.5) * 5.2;
        const py = 0.4 + Math.random() * 2.8;
        const pz = (Math.random() - 0.5) * 3.0;
        pPositions[i * 3] = px;
        pPositions[i * 3 + 1] = py;
        pPositions[i * 3 + 2] = pz;
        pBase[i * 3] = px;
        pBase[i * 3 + 1] = py;
        pBase[i * 3 + 2] = pz;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
      const pMat = new THREE.PointsMaterial({
        color: '#ffe08a',
        size: 0.065,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const fireflies = new THREE.Points(pGeo, pMat);
      scene.add(fireflies);

      // ===================== ETKİLEŞİMLİ 3D KAMERA DÖNDÜRME =====================
      const domEl = renderer.domElement;
      const onPointerDown = (e: PointerEvent) => {
        camOrbitRef.current.dragging = true;
        camOrbitRef.current.lastX = e.clientX;
        camOrbitRef.current.lastY = e.clientY;
        try {
          domEl.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!camOrbitRef.current.dragging) return;
        const dx = e.clientX - camOrbitRef.current.lastX;
        const dy = e.clientY - camOrbitRef.current.lastY;
        camOrbitRef.current.lastX = e.clientX;
        camOrbitRef.current.lastY = e.clientY;
        camOrbitRef.current.targetYaw = Math.max(
          -0.68,
          Math.min(0.68, camOrbitRef.current.targetYaw + dx * 0.0065)
        );
        camOrbitRef.current.targetPitch = Math.max(
          -0.18,
          Math.min(0.32, camOrbitRef.current.targetPitch + dy * 0.0045)
        );
      };
      const onPointerUp = () => {
        camOrbitRef.current.dragging = false;
      };

      domEl.addEventListener('pointerdown', onPointerDown);
      domEl.addEventListener('pointermove', onPointerMove);
      domEl.addEventListener('pointerup', onPointerUp);
      domEl.addEventListener('pointercancel', onPointerUp);

      const resizeObserver = new ResizeObserver(() => {
        const w = Math.max(1, container.clientWidth || 360);
        const h = Math.max(1, container.clientHeight || 280);
        camera.aspect = w / h;
        // Dar/kısa ekranlarda darağacı + kara tahta + pankartın tamamı net kadrajda kalsın
        camera.fov = w / h < 1.15 ? 46 : 40;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // ===================== ANA 60 FPS ANİMASYON DÖNGÜSÜ =====================
      let rafId = 0;
      let lastTs = performance.now();
      let burstTimer = 0;
      let burstKind: 'none' | 'correct' | 'wrong' = 'none';

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        const t = now * 0.001;

        const { mistakes: curMistakes, outcome: curOutcome } = liveStateRef.current;

        if (burstSignalRef.current !== 'none') {
          burstKind = burstSignalRef.current;
          burstTimer = 0.75;
          burstSignalRef.current = 'none';
        }
        if (burstTimer > 0) {
          burstTimer = Math.max(0, burstTimer - dt);
        }

        // 1) Kamera yumuşak yörünge + hafif nefes alma hareketi
        const orb = camOrbitRef.current;
        if (!orb.dragging) {
          // Bırakıldığında yumuşakça kahraman açısına yaklaş (ama oyuncuya inceleme izni ver)
          orb.targetYaw *= Math.exp(-0.55 * dt);
          orb.targetPitch += (0.04 - orb.targetPitch) * (1 - Math.exp(-0.7 * dt));
        }
        orb.yaw += (orb.targetYaw - orb.yaw) * (1 - Math.exp(-9 * dt));
        orb.pitch += (orb.targetPitch - orb.pitch) * (1 - Math.exp(-9 * dt));

        const camDist = 5.45;
        const idleSway = Math.sin(t * 0.45) * 0.045;
        const yawTotal = orb.yaw + idleSway;
        camera.position.set(
          Math.sin(yawTotal) * camDist,
          1.92 + orb.pitch * 2.1 + Math.sin(t * 0.7) * 0.03,
          Math.cos(yawTotal) * camDist
        );
        camera.lookAt(0.04, 1.52, 0);

        // 2) Sarkaç fiziği (İp + 3D Ahşap Kukla)
        const springK = 10.5;
        const damping = 2.4;
        const breeze = Math.sin(t * 1.45) * 0.045;
        const accel = -springK * (swingAngleRef.current - breeze) - damping * swingVelRef.current;
        swingVelRef.current += accel * dt;
        swingAngleRef.current += swingVelRef.current * dt;
        ropePivot.rotation.z = swingAngleRef.current;
        ropePivot.rotation.y = Math.sin(t * 0.9) * 0.14;

        // 3) Fener ve Bordo Pankart rüzgar salınımı + fener ışık rengi
        lanternPivot.rotation.z = Math.sin(t * 1.85) * 0.08 + swingAngleRef.current * 0.25;
        bannerPivot.rotation.x = Math.sin(t * 1.6) * 0.05;
        bannerPivot.rotation.z = Math.sin(t * 1.15) * 0.04;

        const flicker = 3.2 + Math.sin(t * 7.5) * 0.22 + Math.cos(t * 13) * 0.12;
        if (curOutcome === 'won' || (burstKind === 'correct' && burstTimer > 0)) {
          lanternPointLight.color.set('#5eff9e');
          lanternGlowMat.emissive.set('#28e070');
          lanternPointLight.intensity = flicker + 1.1;
          pMat.color.set('#9effbe');
        } else if (curOutcome === 'lost' || (burstKind === 'wrong' && burstTimer > 0)) {
          lanternPointLight.color.set('#ff4d4d');
          lanternGlowMat.emissive.set('#ef3030');
          lanternPointLight.intensity = flicker + 0.9;
          pMat.color.set('#ff9977');
        } else {
          lanternPointLight.color.set('#ffaa38');
          lanternGlowMat.emissive.set('#ff9d22');
          lanternPointLight.intensity = flicker;
          pMat.color.set('#ffe08a');
        }

        // 4) 5 Adımlı Ahşap Kukla Parça Görünürlüğü + Zafer Sevinci!
        const isVictory = curOutcome === 'won';
        const visiblePartsCount = isVictory ? 5 : Math.min(5, Math.max(0, curMistakes));

        for (let i = 0; i < bodyParts.length; i += 1) {
          const want = i < visiblePartsCount ? 1 : 0;
          partScales[i] += (want - partScales[i]) * (1 - Math.exp(-12 * dt));
          const s = partScales[i];
          bodyParts[i].visible = s > 0.02;
          bodyParts[i].scale.setScalar(Math.max(0.01, s));
        }

        if (isVictory) {
          // Kazanınca ahşap kukla ipten kurtulup taş kaide üstünde neşeyle zıplar!
          const hop = Math.abs(Math.sin(t * 6.5)) * 0.26;
          puppetRoot.position.y = -1.04 + hop;
          armGroups[0].rotation.z = -2.35 + Math.sin(t * 8) * 0.25;
          armGroups[1].rotation.z = 2.35 - Math.sin(t * 8) * 0.25;
          ropePivot.rotation.z = Math.sin(t * 1.2) * 0.03;
        } else {
          puppetRoot.position.y = -0.66;
          armGroups[0].rotation.z = -0.24 - Math.sin(t * 2.1) * 0.04;
          armGroups[1].rotation.z = 0.24 + Math.sin(t * 2.1) * 0.04;
        }

        // 5) Şelale köpük parıltısı & ateş böcekleri hareketi
        waterfallMat.opacity = 0.62 + Math.sin(t * 4.2) * 0.12;
        const posAttr = pGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < particleCount; i += 1) {
          const bx = pBase[i * 3];
          const by = pBase[i * 3 + 1];
          const bz = pBase[i * 3 + 2];
          posAttr.setXYZ(
            i,
            bx + Math.sin(t * 0.9 + i) * 0.22,
            by + Math.cos(t * 1.1 + i * 1.3) * 0.16,
            bz + Math.sin(t * 0.7 + i * 0.8) * 0.18
          );
        }
        posAttr.needsUpdate = true;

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

        chalkUpdaterRef.current = null;
        bannerUpdaterRef.current = null;

        skyTex.dispose();
        woodTex.dispose();
        darkWoodTex.dispose();
        puppetWoodTex.dispose();
        ropeTex.dispose();
        stoneTex.dispose();
        bannerTex.dispose();
        chalkTex.dispose();
        pGeo.dispose();
        pMat.dispose();
        renderer.dispose();
      };
    }, []);

    if (webglFailed) {
      return (
        <div className="reka-hm-canvas-fallback">
          <span>3D sahne açılamadı — 2D modda devam ediliyor (Hata: {mistakes}/5)</span>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="reka-hm-canvas-mount"
        aria-label={`Adam Asmaca 3D sahnesi. Mevcut hata: ${mistakes} / 5`}
      />
    );
  }
);
