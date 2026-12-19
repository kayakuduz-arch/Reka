import * as THREE from 'three';
import type { BowlingBallSpec, BowlingHallThemeSpec } from './bowlingCatalog';

export interface BowlingPBRSet {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function makeTex(
  canvas: HTMLCanvasElement,
  opts: { srgb?: boolean; repeatX?: number; repeatY?: number; wrap?: THREE.Wrapping; anisotropy?: number } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.anisotropy = opts.anisotropy ?? 12;
  tex.needsUpdate = true;
  return tex;
}

const pbrCache = new Map<string, BowlingPBRSet>();
const texCache = new Map<string, THREE.CanvasTexture>();

/**
 * Bowling salonu tavan LED şeritlerini ve lobut spotlarını ahşap pist ile parlak toplara
 * gerçekçi yansıtan PMREM Yansıma Haritası (Ref Görsel 1 & 2).
 */
export function buildBowlingEnvMap(
  renderer: THREE.WebGLRenderer,
  theme: BowlingHallThemeSpec
): THREE.Texture {
  const [c, ctx] = makeCanvas(512, 256);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, theme.ceilingBaseHex);
  grad.addColorStop(0.45, theme.wallBaseHex);
  grad.addColorStop(0.55, theme.woodDark);
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Tavan boyunca parlak doğrusal LED yansımaları (Ref Görsel 1!)
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? theme.ceilingLightPrimary : theme.ceilingLightSecondary;
    ctx.fillRect(24 + i * 62, 16, 16, 68);
  }
  // Yan duvar sıcak/neon aplike ışıkları
  ctx.fillStyle = theme.wallAccentHex;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, 108, 512, 14);
  ctx.globalAlpha = 1;

  // Lobut bölgesi beyaz parlak spot yansıması
  ctx.fillStyle = theme.pinSpotlightHex;
  ctx.beginPath();
  ctx.arc(256, 78, 22, 0, Math.PI * 2);
  ctx.fill();

  const eq = new THREE.CanvasTexture(c);
  eq.mapping = THREE.EquirectangularReflectionMapping;
  eq.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(eq);
  eq.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * Gerçek 39 tahtalı cilalı akçaağaç bowling pisti (map + bumpMap + roughnessMap).
 * Tekrarlı ahşap doku + hedef okları (7 adet ok) + hizalama noktaları.
 */
export function getLaneWoodPBR(theme: BowlingHallThemeSpec): BowlingPBRSet {
  const key = `lane_wood_${theme.id}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const w = 1024;
  const h = 2048;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const [rc, rctx] = makeCanvas(w, h);
  const rng = mulberry32(hashStr(key));

  // 39 resmi bowling tahtası (board) — her biri hafif farklı doğal ahşap tonuyla
  const boards = 39;
  const bw = w / boards;

  const colLight = new THREE.Color(theme.woodLight);
  const colMid = new THREE.Color(theme.woodMid);
  const colDark = new THREE.Color(theme.woodDark);
  const tmpCol = new THREE.Color();

  for (let b = 0; b < boards; b++) {
    const x = b * bw;
    // Her tahtada rastgele sıcak/koyu akçaağaç varyasyonu
    const mix = rng();
    if (mix < 0.38) tmpCol.copy(colLight).lerp(colMid, rng() * 0.6);
    else if (mix < 0.78) tmpCol.copy(colMid).lerp(colDark, rng() * 0.45);
    else tmpCol.copy(colLight).lerp(colDark, 0.25 + rng() * 0.35);

    ctx.fillStyle = `#${tmpCol.getHexString()}`;
    ctx.fillRect(x, 0, bw + 0.6, h);

    // İnce boylamasına ahşap damarları
    for (let g = 0; g < 18; g++) {
      const gx = x + rng() * bw;
      const gy = rng() * h;
      const gh = 160 + rng() * 520;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.075)';
      ctx.fillRect(gx, gy, 1.5 + rng() * 2, gh);
    }

    // Tahta birleşim derzi (çok ince, gerçekçi)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(x, 0, 1.4, h);
    bctx.fillStyle = '#a8a8a8';
    bctx.fillRect(x + 1.5, 0, bw - 1.5, h);
    bctx.fillStyle = '#404040';
    bctx.fillRect(x, 0, 1.5, h);

    // Yağlı ön bölge (çok parlak) -> arka kuru hook bölgesi (biraz daha mat)
    const rg = rctx.createLinearGradient(0, h, 0, 0);
    rg.addColorStop(0, '#181818'); // Faul çizgisi tarafı (yoğun cilalı yağ)
    rg.addColorStop(0.65, '#262626');
    rg.addColorStop(0.74, '#4c4c4c'); // Kuru backend hook bölgesi
    rg.addColorStop(1, '#383838'); // Pin deck
    rctx.fillStyle = rg;
    rctx.fillRect(x, 0, bw + 0.6, h);
  }

  // Resmi faul çizgisi (alt kenar = z=0 tarafı)
  ctx.fillStyle = theme.isDarkUv ? theme.ceilingLightSecondary : '#18181b';
  ctx.fillRect(0, h - 22, w, 18);
  ctx.fillStyle = theme.isDarkUv ? theme.ceilingLightPrimary : '#ef4444';
  ctx.fillRect(0, h - 28, w, 5);

  // 7 adet hizalama noktası (dots) — faul çizgisinin ~2m ilerisinde
  const dotColor = theme.isDarkUv ? theme.ceilingLightSecondary : '#271a10';
  ctx.fillStyle = dotColor;
  for (let i = -3; i <= 3; i++) {
    const cx = w * 0.5 + i * (w * 0.125);
    ctx.beginPath();
    ctx.arc(cx, h - 210, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7 adet resmi bowling hedef oku (V-chevron arrows — ~4.5m ileride)
  ctx.fillStyle = theme.isDarkUv ? theme.ceilingLightPrimary : '#1f140c';
  for (let i = -3; i <= 3; i++) {
    const cx = w * 0.5 + i * (w * 0.125);
    const cy = h - 490 - (3 - Math.abs(i)) * 34; // Klasik V-dizilimi!
    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx + 15, cy + 16);
    ctx.lineTo(cx, cy + 3);
    ctx.lineTo(cx - 15, cy + 16);
    ctx.closePath();
    ctx.fill();
  }

  // Arka pin-deck parlama / kılavuz çizgisi (neon salonlarda parlayan kenar şeridi!)
  if (theme.isDarkUv) {
    ctx.fillStyle = theme.ceilingLightSecondary;
    ctx.fillRect(6, 0, 12, h);
    ctx.fillRect(w - 18, 0, 12, h);
  }

  const set: BowlingPBRSet = {
    map: makeTex(c, { wrap: THREE.ClampToEdgeWrapping, anisotropy: 16 }),
    bumpMap: makeTex(bc, { srgb: false, wrap: THREE.ClampToEdgeWrapping, anisotropy: 8 }),
    roughnessMap: makeTex(rc, { srgb: false, wrap: THREE.ClampToEdgeWrapping, anisotropy: 8 }),
  };
  pbrCache.set(key, set);
  return set;
}

/**
 * Yaklaşma (approach) ve salon zemini için tekrarlı ahşap parke dokusu (uzatma yok!).
 */
export function getApproachWoodPBR(theme: BowlingHallThemeSpec): BowlingPBRSet {
  const key = `approach_${theme.id}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rng = mulberry32(hashStr(key));

  const planks = 12;
  const pw = size / planks;
  const colA = new THREE.Color(theme.woodLight);
  const colB = new THREE.Color(theme.woodMid);
  const tmp = new THREE.Color();

  for (let i = 0; i < planks; i++) {
    tmp.copy(colA).lerp(colB, rng());
    ctx.fillStyle = `#${tmp.getHexString()}`;
    ctx.fillRect(i * pw, 0, pw + 1, size);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(i * pw, 0, 1.5, size);
    bctx.fillStyle = '#a0a0a0';
    bctx.fillRect(i * pw + 1.5, 0, pw - 1.5, size);
    bctx.fillStyle = '#383838';
    bctx.fillRect(i * pw, 0, 1.5, size);
  }

  const set: BowlingPBRSet = {
    map: makeTex(c, { repeatX: 4, repeatY: 3, anisotropy: 12 }),
    bumpMap: makeTex(bc, { srgb: false, repeatX: 4, repeatY: 3, anisotropy: 8 }),
  };
  pbrCache.set(key, set);
  return set;
}

/**
 * Yan duvarlar için ışıklı kare dekoratif karo + raf arka plan dokusu (Ref Görsel 1).
 */
export function getWallTilePBR(theme: BowlingHallThemeSpec): BowlingPBRSet {
  const key = `wall_tile_${theme.id}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rng = mulberry32(hashStr(key));

  ctx.fillStyle = theme.wallBaseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  const step = 32;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const alpha = 0.04 + rng() * 0.08;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  // Alt ve üst sıcak/neon ambiyans şeritleri
  const glow = ctx.createLinearGradient(0, 0, 0, size);
  glow.addColorStop(0, `${theme.wallAccentHex}44`);
  glow.addColorStop(0.2, 'rgba(0,0,0,0)');
  glow.addColorStop(0.8, 'rgba(0,0,0,0)');
  glow.addColorStop(1, `${theme.wallAccentHex}55`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const set: BowlingPBRSet = {
    map: makeTex(c, { repeatX: 8, repeatY: 2, anisotropy: 8 }),
    bumpMap: makeTex(bc, { srgb: false, repeatX: 8, repeatY: 2, anisotropy: 8 }),
  };
  pbrCache.set(key, set);
  return set;
}

/**
 * 10 farklı bowling topu için 1024×512 yüksek çözünürlüklü PBR + gerçekçi 3 parmak deliği dokusu
 * (Ref Görsel 2 & 3: mermer akışkan damarlar, galaksi yıldız tozu, alev, gökkuşağı, altın).
 */
export function getBowlingBallPBR(spec: BowlingBallSpec): BowlingPBRSet {
  const key = `ball_${spec.id}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const rng = mulberry32(hashStr(key));

  ctx.fillStyle = spec.primaryHex;
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, w, h);

  if (spec.pattern === 'marble' || spec.pattern === 'flame' || spec.pattern === 'neon') {
    // Akışkan mermer / alev / neon damar dalgaları (Ref Görsel 2!)
    for (let k = 0; k < 28; k++) {
      const y0 = rng() * h;
      const amp = 32 + rng() * 78;
      const freq = 1 + Math.floor(rng() * 3);
      const phase = rng() * Math.PI * 2;

      ctx.strokeStyle = k % 3 === 0 ? spec.accentHex : spec.secondaryHex;
      ctx.globalAlpha = 0.28 + rng() * 0.45;
      ctx.lineWidth = 8 + rng() * 24;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = y0 + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (spec.pattern === 'rainbow') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.18, '#f97316');
    grad.addColorStop(0.36, '#facc15');
    grad.addColorStop(0.54, '#22c55e');
    grad.addColorStop(0.72, '#38bdf8');
    grad.addColorStop(0.88, '#8b5cf6');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (spec.pattern === 'galaxy') {
    // Ref Görsel 3: Derin gece mavisi + turkuaz/mor nebula bulutları + parlayan yıldızlar
    for (let i = 0; i < 18; i++) {
      const gx = rng() * w;
      const gy = rng() * h;
      const r = 90 + rng() * 180;
      const g = ctx.createRadialGradient(gx, gy, 8, gx, gy, r);
      g.addColorStop(0, i % 2 === 0 ? `${spec.secondaryHex}99` : `${spec.accentHex}88`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let s = 0; s < 380; s++) {
      ctx.fillStyle = rng() > 0.3 ? 'rgba(255,255,255,0.85)' : '#bae6fd';
      const sz = rng() > 0.85 ? 3 : 1.6;
      ctx.fillRect(rng() * w, rng() * h, sz, sz);
    }
  } else if (spec.pattern === 'pearl' || spec.pattern === 'gold') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, spec.primaryHex);
    grad.addColorStop(0.45, spec.secondaryHex);
    grad.addColorStop(0.65, spec.accentHex);
    grad.addColorStop(1, spec.primaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // İnce sedef/metalik ışıltı pulcukları
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(rng() * w, rng() * h, 2, 2);
    }
  }

  // 3 GERÇEKÇİ GÖMME PARMAK DELİĞİ (Başparmak + Orta + Yüzük parmağı üçgeni)
  const holes = [
    { x: 512, y: 170, r: 22 }, // Başparmak
    { x: 472, y: 235, r: 17 }, // Orta parmak
    { x: 552, y: 235, r: 17 }, // Yüzük parmağı
  ];

  for (const hole of holes) {
    // Dış parlak pah halkası (deliğin kenarına derinlik verir!)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r + 2, 0, Math.PI * 2);
    ctx.stroke();

    // Koyu derin iç gölge
    const hg = ctx.createRadialGradient(
      hole.x - hole.r * 0.22,
      hole.y - hole.r * 0.22,
      2,
      hole.x,
      hole.y,
      hole.r
    );
    hg.addColorStop(0, '#010205');
    hg.addColorStop(0.75, '#070a12');
    hg.addColorStop(1, '#1e293b');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    ctx.fill();

    // Bump haritasında derin çukur!
    bctx.fillStyle = '#080808';
    bctx.beginPath();
    bctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    bctx.fill();
  }

  const set: BowlingPBRSet = {
    map: makeTex(c, { wrap: THREE.RepeatWrapping, anisotropy: 12 }),
    bumpMap: makeTex(bc, { srgb: false, wrap: THREE.RepeatWrapping, anisotropy: 8 }),
  };
  pbrCache.set(key, set);
  return set;
}

/**
 * Klasik fildişi parlak bowling lobutu + çift kırmızı boyun şeridi (Ref Görsel 3!).
 */
export function getBowlingPinTexture(theme: BowlingHallThemeSpec): THREE.CanvasTexture {
  const key = `pin_tex_${theme.isDarkUv ? 'uv' : 'std'}`;
  const hit = texCache.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256, 512);
  // Parlak fildişi plastik gövde
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#f8fafc');
  grad.addColorStop(0.92, '#e2e8f0');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Boyun bölgesinde iki keskin kırmızı (veya UV neon) şerit — LatheGeometry UV v=0 taban, v=1 tepe!
  // Canvas y=0 üst (v=1 tepe), y=512 alt (v=0 taban). Boyun ~%71-79 yükseklik -> y = 108..148
  ctx.fillStyle = theme.isDarkUv ? theme.ceilingLightPrimary : '#dc2626';
  ctx.fillRect(0, 114, 256, 20);
  ctx.fillRect(0, 148, 256, 20);

  // Alt siyah kauçuk taban koruma halkası
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 496, 256, 16);

  const tex = makeTex(c, { wrap: THREE.ClampToEdgeWrapping, anisotropy: 8 });
  texCache.set(key, tex);
  return tex;
}

/**
 * Pist üstü asılı 3D skor monitörü dokusu (canlı güncellenir!).
 */
export function renderOverheadMonitorCanvas(
  canvas: HTMLCanvasElement,
  theme: BowlingHallThemeSpec,
  info: {
    laneLabel: string;
    playerName: string;
    frameNumber: number;
    totalFrames: number;
    score: number;
    banner: string | null;
  }
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b1530');
  bg.addColorStop(1, '#050b1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Üst neon çerçeve
  ctx.strokeStyle = theme.ceilingLightPrimary;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  if (info.banner) {
    ctx.fillStyle = '#facc15';
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.banner, w * 0.5, h * 0.52);
    return;
  }

  ctx.fillStyle = theme.ceilingLightPrimary;
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(info.laneLabel, 26, 40);

  ctx.fillStyle = '#93c5fd';
  ctx.textAlign = 'right';
  ctx.fillText(`FRAME ${info.frameNumber}/${info.totalFrames}`, w - 26, 40);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(info.playerName.slice(0, 14), 26, 98);

  ctx.fillStyle = '#fde047';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(info.score), w - 26, 108);
}
