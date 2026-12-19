import * as THREE from 'three';
import type { TrackSpec } from '../types';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

/** Deterministic fast PRNG so procedural textures are crisp and consistent */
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

function configureTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    wrap?: THREE.Wrapping;
    anisotropy?: number;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  const wrap = options.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (options.repeatX !== undefined || options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = options.anisotropy ?? 8;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

// Shared caches so switching cars or tracks stays fast and low-memory
const cachePBR = new Map<string, PBRTextureSet>();
const cacheTex = new Map<string, THREE.CanvasTexture>();

// ============================================================================
// 1. CAR PBR TEXTURES (Carbon Fiber, Tire Tread, Drilled Rotors, Grille, Lights)
// ============================================================================

export function getCarbonWeavePBR(): PBRTextureSet {
  const key = 'car_carbon_weave';
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#0e1118';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  const cell = 8;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const phase = ((x / cell) + (y / cell)) % 4;
      const isWarp = phase < 2;
      const grad = isWarp
        ? ctx.createLinearGradient(x, y, x + cell, y)
        : ctx.createLinearGradient(x, y, x, y + cell);
      if (isWarp) {
        grad.addColorStop(0, '#171c26');
        grad.addColorStop(0.5, '#333b4d');
        grad.addColorStop(1, '#12161f');
      } else {
        grad.addColorStop(0, '#10131c');
        grad.addColorStop(0.5, '#252c3b');
        grad.addColorStop(1, '#0b0e15');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cell - 0.5, cell - 0.5);

      bctx.fillStyle = isWarp ? '#d8d8d8' : '#787878';
      bctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 5, repeatY: 5 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 5, repeatY: 5 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getTireTreadPBR(tireId: string): PBRTextureSet {
  const key = `car_tire_${tireId}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const w = 256;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const rng = mulberry32(hashStr(key));

  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, w, h);

  // Subtle rubber micro-grain
  for (let i = 0; i < 1400; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  if (tireId === 'offroad_knobby' || tireId === 'rally_tread') {
    const step = tireId === 'offroad_knobby' ? 32 : 24;
    ctx.fillStyle = '#090b0f';
    bctx.fillStyle = '#181818';
    for (let y = 0; y < h; y += step) {
      // Deep transverse mud lugs
      ctx.fillRect(0, y, w, step * 0.36);
      bctx.fillRect(0, y, w, step * 0.36);
      // Staggered lug gaps
      const off = (Math.floor(y / step) % 2) * 32;
      for (let x = off; x < w; x += 64) {
        ctx.fillRect(x, y, 12, step);
        bctx.fillRect(x, y, 12, step);
      }
    }
  } else {
    // Performance circumferential rain channels + angled V-sipes
    ctx.fillStyle = '#090b10';
    bctx.fillStyle = '#1a1a1a';
    for (const gx of [62, 118, 138, 194]) {
      ctx.fillRect(gx - 5, 0, 10, h);
      bctx.fillRect(gx - 5, 0, 10, h);
    }
    ctx.strokeStyle = '#0a0c12';
    ctx.lineWidth = 6;
    bctx.strokeStyle = '#202020';
    bctx.lineWidth = 6;
    for (let y = -32; y < h + 32; y += 28) {
      ctx.beginPath();
      ctx.moveTo(8, y + 18);
      ctx.lineTo(116, y);
      ctx.moveTo(248, y + 18);
      ctx.lineTo(140, y);
      ctx.stroke();

      bctx.beginPath();
      bctx.moveTo(8, y + 18);
      bctx.lineTo(116, y);
      bctx.moveTo(248, y + 18);
      bctx.lineTo(140, y);
      bctx.stroke();
    }
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 1, repeatY: 3 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 1, repeatY: 3 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getBrakeRotorPBR(): PBRTextureSet {
  const key = 'car_brake_rotor';
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 256;
  const cx = size / 2;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#a0a0a0';
  bctx.fillRect(0, 0, size, size);

  // Concentric brushed steel lathe lines
  for (let r = 38; r < 122; r += 2) {
    const shade = 115 + Math.floor(Math.sin(r * 0.7) * 26);
    ctx.strokeStyle = `rgb(${shade},${shade + 6},${shade + 14})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cx, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cross-drilled ventilation holes + slots
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const rad = 56 + k * 21;
      const hx = cx + Math.cos(a + k * 0.08) * rad;
      const hy = cx + Math.sin(a + k * 0.08) * rad;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
      ctx.fill();

      bctx.fillStyle = '#151515';
      bctx.beginPath();
      bctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // Center hat
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cx, 40, 0, Math.PI * 2);
  ctx.fill();

  const set: PBRTextureSet = {
    map: configureTexture(c, { wrap: THREE.ClampToEdgeWrapping }),
    bumpMap: configureTexture(bc, { srgb: false, wrap: THREE.ClampToEdgeWrapping }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getFrontGrillePBR(): PBRTextureSet {
  const key = 'car_front_grille';
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#151515';
  bctx.fillRect(0, 0, size, size);

  // Subtle horizontal radiator fins behind mesh
  ctx.fillStyle = '#171c26';
  for (let y = 0; y < size; y += 6) {
    ctx.fillRect(0, y, size, 2);
  }

  // Crisp metallic hexagonal honeycomb grid
  const r = 10;
  const dx = r * 1.732;
  const dy = r * 1.5;
  ctx.strokeStyle = '#384152';
  ctx.lineWidth = 2.6;
  bctx.strokeStyle = '#e5e5e5';
  bctx.lineWidth = 2.8;

  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      const drawHex = (target: CanvasRenderingContext2D) => {
        target.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + Math.PI / 6;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) target.moveTo(px, py);
          else target.lineTo(px, py);
        }
        target.closePath();
        target.stroke();
      };
      drawHex(ctx);
      drawHex(bctx);
    }
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 3, repeatY: 1 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 3, repeatY: 1 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getHeadlightDetailTexture(colorHex: string): THREE.CanvasTexture {
  const key = `car_hl_${colorHex}`;
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 256, 128);

  // Dark chrome housing interior
  const bgGrad = ctx.createLinearGradient(0, 0, 256, 128);
  bgGrad.addColorStop(0, '#1e293b');
  bgGrad.addColorStop(0.5, '#0f172a');
  bgGrad.addColorStop(1, '#334155');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(8, 8, 240, 112);

  // Dual LED projector lenses
  for (const px of [82, 174]) {
    const g = ctx.createRadialGradient(px, 66, 4, px, 66, 36);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, colorHex);
    g.addColorStop(0.75, 'rgba(56,189,248,0.35)');
    g.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, 66, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, 66, 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Aggressive angled DRL LED signature eyebrow
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 12;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(14, 102);
  ctx.lineTo(190, 96);
  ctx.lineTo(242, 24);
  ctx.stroke();
  ctx.shadowBlur = 0;

  const tex = configureTexture(c, { wrap: THREE.ClampToEdgeWrapping });
  cacheTex.set(key, tex);
  return tex;
}

export function getTaillightDetailTexture(): THREE.CanvasTexture {
  const key = 'car_tl_led';
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#18050a';
  ctx.fillRect(0, 0, 256, 96);

  // Outer crimson LED ribbon
  ctx.strokeStyle = '#ff2a55';
  ctx.shadowColor = '#ff0a3c';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 14, 232, 68);

  // Inner segmented OLED blades
  ctx.fillStyle = '#ff4d6d';
  for (let x = 28; x < 228; x += 26) {
    ctx.fillRect(x, 30, 14, 36);
  }
  ctx.shadowBlur = 0;

  const tex = configureTexture(c, { wrap: THREE.ClampToEdgeWrapping });
  cacheTex.set(key, tex);
  return tex;
}

export function getCarBodyBumpTexture(): THREE.CanvasTexture {
  const key = 'car_body_bump';
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rng = mulberry32(7731);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Ultra-fine metallic paint orange-peel microtexture
  for (let i = 0; i < 4500; i++) {
    const v = 122 + Math.floor(rng() * 14);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }

  // Panel shutlines (hood seam, door gaps, trunk seam) recessed slightly
  ctx.strokeStyle = '#383838';
  ctx.lineWidth = 3;
  // Hood shutline
  ctx.beginPath();
  ctx.moveTo(140, 330);
  ctx.lineTo(140, 480);
  ctx.moveTo(372, 330);
  ctx.lineTo(372, 480);
  ctx.moveTo(140, 330);
  ctx.lineTo(372, 330);
  // Door seams on sides
  ctx.moveTo(40, 165);
  ctx.lineTo(130, 165);
  ctx.moveTo(40, 325);
  ctx.lineTo(130, 325);
  ctx.moveTo(382, 165);
  ctx.lineTo(472, 165);
  ctx.moveTo(382, 325);
  ctx.lineTo(472, 325);
  ctx.stroke();

  const tex = configureTexture(c, { srgb: false, wrap: THREE.ClampToEdgeWrapping });
  cacheTex.set(key, tex);
  return tex;
}

// ============================================================================
// 2. TRACK ROAD SURFACE PBR TEXTURES (Exact World-Scale Tiling, Zero Stretch)
// ============================================================================

export function getRoadSurfacePBR(spec: TrackSpec, isWet: boolean): PBRTextureSet {
  const key = `road_${spec.id}_${spec.biome}_${spec.defaultSurface}_${isWet ? 'wet' : 'dry'}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const w = 1024;
  const h = 1024;
  const [c, ctx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const [rc, rctx] = makeCanvas(w, h);
  const rng = mulberry32(hashStr(key));

  const surf = spec.defaultSurface;
  const isCyber =
    spec.biome === 'cyber_tunnel' ||
    spec.biome === 'neon_city' ||
    spec.biome === 'arcade_chaos' ||
    spec.biome === 'tokyo_highway';

  // Base road tone (always rich & clearly readable, never pitch black!)
  let baseRoad = spec.palette.roadColor;
  if (surf === 'cobblestone') baseRoad = '#47433e';
  else if (surf === 'sand' || surf === 'mud') baseRoad = spec.biome === 'jungle_temple' ? '#614835' : '#8c5328';
  else if (surf === 'snow' || surf === 'ice') baseRoad = '#a9bfd4';
  else if (surf === 'lunar') baseRoad = '#475569';
  else if (surf === 'asphalt' || surf === 'wet_asphalt') {
    // Ensure dark asphalt still has visible mid-charcoal contrast so road pops unmistakably
    baseRoad = isCyber ? '#1d2230' : '#2a2f3a';
  }

  ctx.fillStyle = baseRoad;
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);
  rctx.fillStyle = isWet ? '#4a4a4a' : '#b8b8b8';
  rctx.fillRect(0, 0, w, h);

  if (surf === 'cobblestone') {
    // Interlocking European stone blocks
    const rows = 24;
    const cols = 16;
    const rw = w / cols;
    const rh = h / rows;
    ctx.fillStyle = '#262320';
    ctx.fillRect(0, 0, w, h);
    bctx.fillStyle = '#252525';
    bctx.fillRect(0, 0, w, h);

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const bx = col * rw + off + 3;
        const by = r * rh + 3;
        const tone = 74 + Math.floor(rng() * 34);
        const warm = Math.floor(rng() * 12);
        ctx.fillStyle = `rgb(${tone + warm}, ${tone + 4}, ${tone - 4})`;
        ctx.beginPath();
        ctx.roundRect(bx, by, rw - 6, rh - 6, 5);
        ctx.fill();

        const bv = 155 + Math.floor(rng() * 55);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.beginPath();
        bctx.roundRect(bx + 1, by + 1, rw - 8, rh - 8, 4);
        bctx.fill();
      }
    }
  } else if (surf === 'lunar' || surf === 'magnetic') {
    // Bolted sci-fi deck plates with longitudinal expansion seams
    const plateH = 128;
    for (let y = 0; y < h; y += plateH) {
      const shade = 64 + Math.floor(rng() * 14);
      ctx.fillStyle = surf === 'magnetic' ? '#1c2436' : `rgb(${shade},${shade + 6},${shade + 14})`;
      ctx.fillRect(0, y + 3, w, plateH - 6);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, y, w, 4);
      bctx.fillStyle = '#222222';
      bctx.fillRect(0, y, w, 4);

      // Subtle rivet bolts along seam
      for (let x = 96; x < w - 80; x += 96) {
        ctx.fillStyle = 'rgba(226,232,240,0.3)';
        ctx.beginPath();
        ctx.arc(x, y + 14, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Fine metal brush grain
    for (let i = 0; i < 6000; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, y, 2, 12);
    }
  } else {
    // High-detail asphalt / dirt / snow multi-scale aggregate grain
    const speckleCount = 26000;
    for (let i = 0; i < speckleCount; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const sz = rng() > 0.85 ? 4 : rng() > 0.45 ? 2.5 : 1.5;
      const bright = rng() > 0.5;
      if (surf === 'snow' || surf === 'ice') {
        ctx.fillStyle = bright ? 'rgba(255,255,255,0.16)' : 'rgba(71,85,105,0.12)';
      } else if (surf === 'sand' || surf === 'mud') {
        ctx.fillStyle = bright ? 'rgba(245,195,120,0.14)' : 'rgba(48,24,10,0.16)';
      } else {
        ctx.fillStyle = bright ? 'rgba(226,232,240,0.085)' : 'rgba(5,7,12,0.15)';
      }
      ctx.fillRect(x, y, sz, sz);

      const bv = bright ? 162 : 95;
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, sz, sz);
    }

    // Subtle organic road cracks / tar repairs (seamless wrap)
    if (surf === 'asphalt' || surf === 'wet_asphalt') {
      ctx.strokeStyle = 'rgba(8, 10, 16, 0.55)';
      ctx.lineWidth = 2.5;
      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 3;
      for (let k = 0; k < 7; k++) {
        let px = 120 + rng() * (w - 240);
        let py = rng() * h;
        ctx.beginPath();
        bctx.beginPath();
        ctx.moveTo(px, py);
        bctx.moveTo(px, py);
        for (let s = 0; s < 8; s++) {
          px += (rng() - 0.5) * 44;
          py += 18 + rng() * 34;
          ctx.lineTo(px, py);
          bctx.lineTo(px, py);
        }
        ctx.stroke();
        bctx.stroke();
      }
    }

    // Tire wear tracks in left & right lanes (adds huge realism!)
    for (const trackX of [240, 360, 664, 784]) {
      const wg = ctx.createLinearGradient(trackX - 42, 0, trackX + 42, 0);
      if (surf === 'snow' || surf === 'ice') {
        wg.addColorStop(0, 'rgba(51,65,85,0)');
        wg.addColorStop(0.5, 'rgba(51,65,85,0.24)');
        wg.addColorStop(1, 'rgba(51,65,85,0)');
      } else {
        wg.addColorStop(0, 'rgba(0,0,0,0)');
        wg.addColorStop(0.5, 'rgba(0,0,0,0.22)');
        wg.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(trackX - 42, 0, 84, h);

      // Tire wear tracks are slightly smoother (shinier)
      rctx.fillStyle = isWet ? '#202020' : '#8a8a8a';
      rctx.fillRect(trackX - 24, 0, 48, h);
    }

    // Wet puddles roughness variation
    if (isWet) {
      for (let p = 0; p < 18; p++) {
        const px = 110 + rng() * (w - 220);
        const py = rng() * h;
        const rx = 38 + rng() * 68;
        const ry = 55 + rng() * 110;
        const pg = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
        pg.addColorStop(0, '#0d0d0d');
        pg.addColorStop(0.7, '#222222');
        pg.addColorStop(1, 'rgba(74,74,74,0)');
        rctx.fillStyle = pg;
        rctx.beginPath();
        rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        rctx.fill();
      }
    }
  }

  // Painted racing rumble-strip curbs along both outer edges (red/white or biome colors)
  const curbW = 68;
  const curbSegH = 128;
  for (let y = 0; y < h; y += curbSegH) {
    const isAlt = (y / curbSegH) % 2 === 0;
    const leftColor = isAlt ? spec.palette.curbPrimary : spec.palette.curbSecondary;
    const rightColor = isAlt ? spec.palette.curbSecondary : spec.palette.curbPrimary;

    ctx.fillStyle = leftColor;
    ctx.fillRect(0, y, curbW, curbSegH);
    ctx.fillStyle = rightColor;
    ctx.fillRect(w - curbW, y, curbW, curbSegH);

    // Rumble grooves in bump map
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(0, y + 6, curbW - 4, curbSegH - 12);
    bctx.fillRect(w - curbW + 4, y + 6, curbW - 4, curbSegH - 12);
  }
  // Crisp solid edge boundary lines inside curbs
  ctx.fillStyle = isCyber ? spec.palette.neonPrimary : 'rgba(248, 250, 252, 0.88)';
  ctx.fillRect(curbW + 14, 0, 14, h);
  ctx.fillRect(w - curbW - 28, 0, 14, h);

  // Center lane markings (crisp dashed lines + subtle weathering)
  const dashColor = isCyber
    ? spec.palette.neonSecondary
    : surf === 'snow' || surf === 'ice'
      ? '#f59e0b'
      : 'rgba(248, 250, 252, 0.86)';
  ctx.fillStyle = dashColor;
  // Double center dashed stripes for 2-lane racing highway feel
  for (let y = 48; y < h; y += 256) {
    ctx.fillRect(w * 0.5 - 10, y, 20, 136);
  }
  // Subtle secondary quarter-lane guide dashes
  ctx.fillStyle = isCyber ? 'rgba(255,255,255,0.22)' : 'rgba(248,250,252,0.26)';
  for (let y = 112; y < h; y += 256) {
    ctx.fillRect(w * 0.28 - 4, y, 8, 86);
    ctx.fillRect(w * 0.72 - 4, y, 8, 86);
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { anisotropy: 16 }),
    bumpMap: configureTexture(bc, { srgb: false, anisotropy: 8 }),
    roughnessMap: configureTexture(rc, { srgb: false, anisotropy: 8 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getGuardrailPBR(
  curbPrimary: string,
  curbSecondary: string,
  neonPrimary: string
): PBRTextureSet {
  const key = `guardrail_${curbPrimary}_${curbSecondary}_${neonPrimary}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(512, 128);
  const [bc, bctx] = makeCanvas(512, 128);
  const rng = mulberry32(hashStr(key));

  // Brushed concrete jersey barrier base
  ctx.fillStyle = '#3b4252';
  ctx.fillRect(0, 0, 512, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 128);

  for (let i = 0; i < 2400; i++) {
    const v = 50 + Math.floor(rng() * 35);
    ctx.fillStyle = `rgba(${v},${v + 4},${v + 10},0.35)`;
    ctx.fillRect(rng() * 512, rng() * 128, 3, 3);
  }

  // Horizontal steel W-beam rail groove
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 26, 512, 34);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 40, 512, 8);
  bctx.fillStyle = '#e0e0e0';
  bctx.fillRect(0, 26, 512, 14);
  bctx.fillStyle = '#282828';
  bctx.fillRect(0, 40, 512, 8);
  bctx.fillStyle = '#d0d0d0';
  bctx.fillRect(0, 48, 512, 12);

  // Diagonal hazard / racing barrier stripes on upper lip
  const stripeW = 64;
  for (let x = -64; x < 576; x += stripeW) {
    const alt = Math.floor((x + 64) / stripeW) % 2 === 0;
    ctx.fillStyle = alt ? curbPrimary : curbSecondary;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - 22, 22);
    ctx.lineTo(x - 22, 22);
    ctx.closePath();
    ctx.fill();
  }

  // Glowing accent strip along lower channel
  ctx.fillStyle = neonPrimary;
  ctx.fillRect(0, 74, 512, 10);

  // Concrete expansion joints every 128px
  ctx.fillStyle = '#111827';
  bctx.fillStyle = '#1a1a1a';
  for (let x = 0; x < 512; x += 128) {
    ctx.fillRect(x, 0, 4, 128);
    bctx.fillRect(x, 0, 4, 128);
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { anisotropy: 8 }),
    bumpMap: configureTexture(bc, { srgb: false, anisotropy: 8 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getCheckeredFinishTexture(): THREE.CanvasTexture {
  const key = 'track_checkered_finish';
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(512, 128);
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      const dark = ((x / sq) + (y / sq)) % 2 === 0;
      ctx.fillStyle = dark ? '#0f172a' : '#f8fafc';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = configureTexture(c, { wrap: THREE.RepeatWrapping, anisotropy: 8 });
  cacheTex.set(key, tex);
  return tex;
}

export function getGantryBannerTexture(
  trackName: string,
  neonPrimary: string,
  neonSecondary: string
): THREE.CanvasTexture {
  const key = `gantry_${trackName}_${neonPrimary}`;
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(1024, 192);
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#090d1a');
  g.addColorStop(0.5, '#131b33');
  g.addColorStop(1, '#090d1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 192);

  // Top & bottom neon rails
  ctx.fillStyle = neonPrimary;
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillStyle = neonSecondary;
  ctx.fillRect(0, 178, 1024, 14);

  // Side checker flags
  const sq = 20;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(16 + col * sq, 16 + row * sq, sq, sq);
      ctx.fillRect(1008 - (col + 1) * sq, 16 + row * sq, sq, sq);
    }
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`REKA GP · ${trackName.toUpperCase()}`, 512, 82, 760);

  ctx.fillStyle = neonSecondary;
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.fillText('START  /  FINISH', 512, 138);

  const tex = configureTexture(c, { wrap: THREE.ClampToEdgeWrapping });
  cacheTex.set(key, tex);
  return tex;
}

export function getNitroPadTexture(): THREE.CanvasTexture {
  const key = 'track_nitro_pad';
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Glowing runway border
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 14, 220, 484);

  // Triple glowing forward chevrons
  for (const cy of [120, 260, 400]) {
    const grad = ctx.createLinearGradient(0, cy - 60, 0, cy + 50);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#3b82f6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(128, cy - 55);
    ctx.lineTo(222, cy + 15);
    ctx.lineTo(192, cy + 45);
    ctx.lineTo(128, cy - 5);
    ctx.lineTo(64, cy + 45);
    ctx.lineTo(34, cy + 15);
    ctx.closePath();
    ctx.fill();
  }

  const tex = configureTexture(c, { wrap: THREE.ClampToEdgeWrapping });
  cacheTex.set(key, tex);
  return tex;
}

export function getChevronSignTexture(accentColor: string): THREE.CanvasTexture {
  const key = `chevron_${accentColor}`;
  const hit = cacheTex.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = accentColor;
  for (const cx of [68, 140, 212]) {
    ctx.beginPath();
    ctx.moveTo(cx, 22);
    ctx.lineTo(cx + 30, 64);
    ctx.lineTo(cx, 106);
    ctx.lineTo(cx - 22, 106);
    ctx.lineTo(cx + 8, 64);
    ctx.lineTo(cx - 22, 22);
    ctx.closePath();
    ctx.fill();
  }

  const tex = configureTexture(c, { wrap: THREE.ClampToEdgeWrapping });
  cacheTex.set(key, tex);
  return tex;
}

// ============================================================================
// 3. BIOME GROUND & SCENERY PBR TEXTURES (Tiled World-Scale, NEVER Stretched!)
// ============================================================================

export function getBiomeGroundPBR(biome: TrackSpec['biome']): PBRTextureSet {
  const key = `ground_${biome}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  let ec: HTMLCanvasElement | null = null;
  let ectx: CanvasRenderingContext2D | null = null;
  const rng = mulberry32(hashStr(key));

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (biome === 'volcano') {
    // Cooled black basalt crust with glowing molten lava fissures
    [ec, ectx] = makeCanvas(size, size);
    ctx.fillStyle = '#1b1615';
    ctx.fillRect(0, 0, size, size);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);

    for (let i = 0; i < 6000; i++) {
      const v = 22 + Math.floor(rng() * 28);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 4})`;
      ctx.fillRect(rng() * size, rng() * size, 4, 4);
      const bv = 100 + Math.floor(rng() * 80);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(rng() * size, rng() * size, 4, 4);
    }

    // Glowing magma cracks
    for (let k = 0; k < 14; k++) {
      let x = rng() * size;
      let y = rng() * size;
      ctx.strokeStyle = '#ff5722';
      ctx.lineWidth = 5;
      ectx.strokeStyle = '#ff6d00';
      ectx.lineWidth = 6;
      bctx.strokeStyle = '#181818';
      bctx.lineWidth = 7;

      ctx.beginPath();
      ectx.beginPath();
      bctx.beginPath();
      ctx.moveTo(x, y);
      ectx.moveTo(x, y);
      bctx.moveTo(x, y);
      for (let s = 0; s < 7; s++) {
        x += (rng() - 0.5) * 90;
        y += (rng() - 0.5) * 90;
        ctx.lineTo(x, y);
        ectx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
      ctx.stroke();
      ectx.stroke();
      bctx.stroke();
    }
  } else if (biome === 'desert' || biome === 'canyon') {
    // Wind-rippled sand & terracotta sandstone
    ctx.fillStyle = biome === 'canyon' ? '#9c4a24' : '#c78a47';
    ctx.fillRect(0, 0, size, size);

    // Repeating wind ripples
    for (let y = 0; y < size; y += 16) {
      const g = ctx.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0, 'rgba(255,235,195,0.14)');
      g.addColorStop(0.5, 'rgba(85,35,10,0.16)');
      g.addColorStop(1, 'rgba(255,235,195,0.14)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, size, 16);

      const bg = bctx.createLinearGradient(0, y, 0, y + 16);
      bg.addColorStop(0, '#c8c8c8');
      bg.addColorStop(0.5, '#484848');
      bg.addColorStop(1, '#c8c8c8');
      bctx.fillStyle = bg;
      bctx.fillRect(0, y, size, 16);
    }

    for (let i = 0; i < 8500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,228,175,0.16)' : 'rgba(72,30,10,0.15)';
      ctx.fillRect(x, y, 3, 2);
    }
  } else if (biome === 'alpine_snow') {
    // Crisp wind-swept snow with subtle blue shadows & ice sparkle
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 32) {
      ctx.fillStyle = 'rgba(148,163,184,0.16)';
      ctx.fillRect(0, y, size, 12);
      bctx.fillStyle = '#a8a8a8';
      bctx.fillRect(0, y, size, 16);
    }
    for (let i = 0; i < 7000; i++) {
      ctx.fillStyle = rng() > 0.45 ? 'rgba(255,255,255,0.35)' : 'rgba(100,116,139,0.14)';
      ctx.fillRect(rng() * size, rng() * size, 3, 3);
    }
  } else if (biome === 'coastal_sunset' || biome === 'sunken_city' || biome === 'storm_island') {
    // Textured ocean waves & sunlit foam ripples
    ctx.fillStyle = biome === 'storm_island' ? '#0c3b59' : '#035a8c';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 480; i++) {
      const wx = rng() * size;
      const wy = rng() * size;
      const wl = 28 + rng() * 64;
      ctx.strokeStyle = rng() > 0.72 ? 'rgba(186,230,253,0.28)' : 'rgba(7,35,64,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + wl * 0.5, wy - 7, wx + wl, wy);
      ctx.stroke();

      bctx.strokeStyle = '#d0d0d0';
      bctx.lineWidth = 3;
      bctx.beginPath();
      bctx.moveTo(wx, wy);
      bctx.quadraticCurveTo(wx + wl * 0.5, wy - 7, wx + wl, wy);
      bctx.stroke();
    }
  } else if (biome === 'jungle_temple' || biome === 'autumn_mountain' || biome === 'old_europe') {
    // Rich organic grass / forest floor / moss & soil patches
    ctx.fillStyle = biome === 'autumn_mountain' ? '#5c4b23' : '#2d5a27';
    ctx.fillRect(0, 0, size, size);

    // Organic soil / moss blotches
    for (let i = 0; i < 90; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rad = 18 + rng() * 44;
      ctx.fillStyle =
        biome === 'autumn_mountain'
          ? rng() > 0.5
            ? 'rgba(180,83,9,0.22)'
            : 'rgba(63,98,18,0.25)'
          : rng() > 0.5
            ? 'rgba(22,101,52,0.28)'
            : 'rgba(74,56,34,0.22)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grass blades
    for (let i = 0; i < 9000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle =
        biome === 'autumn_mountain'
          ? rng() > 0.5
            ? 'rgba(234,88,12,0.26)'
            : 'rgba(132,204,22,0.2)'
          : rng() > 0.5
            ? 'rgba(74,222,128,0.22)'
            : 'rgba(20,56,22,0.28)';
      ctx.fillRect(x, y, 2, 5);
      bctx.fillStyle = rng() > 0.5 ? '#b8b8b8' : '#585858';
      bctx.fillRect(x, y, 2, 5);
    }
  } else if (biome === 'lunar_base') {
    // Cratered lunar regolith dust
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6500; i++) {
      const v = 60 + Math.floor(rng() * 55);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(rng() * size, rng() * size, 3, 3);
    }
    for (let cIdx = 0; cIdx < 16; cIdx++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const cr = 14 + rng() * 38;
      ctx.strokeStyle = 'rgba(203,213,225,0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(30,41,59,0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, cr - 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'sky_platforms' || biome === 'arcade_chaos' || biome === 'cyber_tunnel') {
    // Crisp high-tech geometric grid / luminous cloud deck
    ctx.fillStyle = biome === 'sky_platforms' ? '#93c5fd' : '#0f1326';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle =
      biome === 'sky_platforms' ? 'rgba(255,255,255,0.35)' : 'rgba(56,189,248,0.28)';
    ctx.lineWidth = 3;
    for (let g = 0; g < size; g += 64) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }
  } else {
    // Urban city blocks / concrete plazas / industrial tarmac
    ctx.fillStyle = '#1b202e';
    ctx.fillRect(0, 0, size, size);
    // City block grid & concrete sidewalks
    ctx.fillStyle = '#252c3d';
    ctx.fillRect(16, 16, 224, 224);
    ctx.fillRect(272, 16, 224, 224);
    ctx.fillRect(16, 272, 224, 224);
    ctx.fillRect(272, 272, 224, 224);

    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 224, 224);
    ctx.strokeRect(272, 16, 224, 224);
    ctx.strokeRect(16, 272, 224, 224);
    ctx.strokeRect(272, 272, 224, 224);

    for (let i = 0; i < 6500; i++) {
      const v = 26 + Math.floor(rng() * 34);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
      ctx.fillRect(rng() * size, rng() * size, 2.5, 2.5);
    }
  }

  // Tile at true world scale (~36m x 36m per 512px tile over 18,000m ground plane => repeat 500x500!)
  const tileRepeat = 18000 / 36;
  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: tileRepeat, repeatY: tileRepeat, anisotropy: 16 }),
    bumpMap: configureTexture(bc, {
      srgb: false,
      repeatX: tileRepeat,
      repeatY: tileRepeat,
      anisotropy: 8,
    }),
    emissiveMap: ec
      ? configureTexture(ec, { repeatX: tileRepeat, repeatY: tileRepeat, anisotropy: 8 })
      : undefined,
  };
  cachePBR.set(key, set);
  return set;
}

/**
 * Architectural modular skyscraper facade — designed to tile strictly 1:1 per floor module
 * so windows are NEVER stretched vertically or horizontally!
 */
export function getBuildingFacadePBR(
  biome: TrackSpec['biome'],
  neonA: string,
  neonB: string
): PBRTextureSet {
  const key = `bldg_${biome}_${neonA}_${neonB}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const [ec, ectx] = makeCanvas(w, h);
  const [bc, bctx] = makeCanvas(w, h);
  const rng = mulberry32(hashStr(key));

  const isOldEurope = biome === 'old_europe';
  const facadeBase = isOldEurope ? '#8a7a68' : biome === 'ruined_metro' ? '#2c303a' : '#182032';

  ctx.fillStyle = facadeBase;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#b0b0b0';
  bctx.fillRect(0, 0, w, h);

  // Subtle concrete/stone micro-texture
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(rng() * w, rng() * h, 3, 3);
  }

  // Exact 8 floors x 8 window bays (each cell 64x64 => crisp architectural aspect ratio!)
  const floors = 8;
  const bays = 8;
  const cellW = w / bays;
  const cellH = h / floors;

  for (let fl = 0; fl < floors; fl++) {
    const fy = fl * cellH;
    // Horizontal concrete spandrel floor slab
    ctx.fillStyle = isOldEurope ? '#6b5d4e' : '#0f1626';
    ctx.fillRect(0, fy, w, 12);
    bctx.fillStyle = '#e8e8e8';
    bctx.fillRect(0, fy, w, 12);

    // Occasional neon architectural trim band
    if (!isOldEurope && fl === 0) {
      ctx.fillStyle = neonA;
      ctx.fillRect(0, fy + 2, w, 6);
      ectx.fillStyle = neonA;
      ectx.fillRect(0, fy + 2, w, 6);
    }

    for (let b = 0; b < bays; b++) {
      const bx = b * cellW + 9;
      const by = fy + 16;
      const ww = cellW - 18;
      const wh = cellH - 22;

      const lit = rng();
      // Recessed window frame in bump map
      bctx.fillStyle = '#383838';
      bctx.fillRect(bx, by, ww, wh);

      if (lit > 0.42) {
        const winCol = isOldEurope
          ? lit > 0.72
            ? '#fde68a'
            : '#f59e0b'
          : lit > 0.9
            ? neonA
            : lit > 0.8
              ? neonB
              : lit > 0.62
                ? '#e0f2fe'
                : '#fef3c7';
        const wg = ctx.createLinearGradient(bx, by, bx, by + wh);
        wg.addColorStop(0, winCol);
        wg.addColorStop(1, '#334155');
        ctx.fillStyle = wg;
        ctx.fillRect(bx, by, ww, wh);

        ectx.fillStyle = winCol;
        ectx.globalAlpha = isOldEurope ? 0.45 : 0.85;
        ectx.fillRect(bx + 2, by + 2, ww - 4, wh - 4);
        ectx.globalAlpha = 1;
      } else {
        // Dark reflective glass pane
        ctx.fillStyle = '#0c1322';
        ctx.fillRect(bx, by, ww, wh);
        ctx.fillStyle = 'rgba(148,163,184,0.14)';
        ctx.fillRect(bx + 2, by + 2, ww * 0.45, wh - 4);
      }
      // Mullion divider
      ctx.fillStyle = '#0b101c';
      ctx.fillRect(bx + ww * 0.5 - 1, by, 2, wh);
    }
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { anisotropy: 8 }),
    emissiveMap: configureTexture(ec, { anisotropy: 8 }),
    bumpMap: configureTexture(bc, { srgb: false, anisotropy: 8 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getFoliagePBR(biome: TrackSpec['biome']): PBRTextureSet {
  const key = `foliage_${biome}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rng = mulberry32(hashStr(key));

  const base =
    biome === 'autumn_mountain'
      ? '#9a3412'
      : biome === 'alpine_snow'
        ? '#26473a'
        : '#14532d';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  // Layered pine needles / leaf clusters
  for (let i = 0; i < 1800; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 3 + rng() * 8;
    if (biome === 'autumn_mountain') {
      ctx.fillStyle = rng() > 0.6 ? '#ea580c' : rng() > 0.3 ? '#d97706' : '#facc15';
    } else if (biome === 'alpine_snow') {
      ctx.fillStyle = rng() > 0.52 ? '#e2e8f0' : rng() > 0.25 ? '#1e5245' : '#0f382e';
    } else {
      ctx.fillStyle = rng() > 0.6 ? '#22c55e' : rng() > 0.3 ? '#15803d' : '#064e3b';
    }
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.55, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    const bv = 90 + Math.floor(rng() * 140);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r * 0.7);
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 2, repeatY: 2 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getTreeBarkPBR(): PBRTextureSet {
  const key = 'prop_tree_bark';
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rng = mulberry32(31415);

  ctx.fillStyle = '#4a3222';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const h = 24 + rng() * 60;
    const w = 3 + rng() * 6;
    ctx.fillStyle = rng() > 0.5 ? '#352216' : '#634430';
    ctx.fillRect(x, y, w, h);
    bctx.fillStyle = rng() > 0.5 ? '#303030' : '#d5d5d5';
    bctx.fillRect(x, y, w, h);
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 2, repeatY: 3 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 2, repeatY: 3 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getRockStrataPBR(biome: TrackSpec['biome']): PBRTextureSet {
  const key = `rock_${biome}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rng = mulberry32(hashStr(key));

  const isCanyon = biome === 'canyon' || biome === 'desert';
  const isVolcano = biome === 'volcano';
  const isTemple = biome === 'jungle_temple';

  ctx.fillStyle = isCanyon ? '#9a3c1f' : isVolcano ? '#262220' : isTemple ? '#57534e' : '#475569';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (isTemple) {
    // Ancient carved mossy stone blocks
    const bh = 64;
    const bw = 128;
    for (let y = 0; y < size; y += bh) {
      const off = ((y / bh) % 2) * 64;
      for (let x = -64; x < size + 64; x += bw) {
        const shade = 78 + Math.floor(rng() * 34);
        ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
        ctx.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
        // Mossy crevices
        if (rng() > 0.55) {
          ctx.fillStyle = 'rgba(34,120,56,0.45)';
          ctx.fillRect(x + off + 3, y + bh - 12, bw - 6, 9);
        }
        bctx.fillStyle = '#cfcfcf';
        bctx.fillRect(x + off + 4, y + 4, bw - 8, bh - 8);
      }
    }
  } else {
    // Sedimentary strata bands
    for (let y = 0; y < size; y += 18) {
      const bandH = 10 + rng() * 14;
      if (isCanyon) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(194,85,40,0.45)' : 'rgba(92,32,14,0.42)';
      } else if (isVolcano) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(56,48,44,0.5)' : 'rgba(18,15,14,0.55)';
      } else {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(100,116,139,0.4)' : 'rgba(30,41,59,0.45)';
      }
      ctx.fillRect(0, y, size, bandH);
      bctx.fillStyle = rng() > 0.5 ? '#c4c4c4' : '#4a4a4a';
      bctx.fillRect(0, y, size, bandH);
    }
    // Craggy rock speckles
    for (let i = 0; i < 5500; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(rng() * size, rng() * size, 4, 3);
      bctx.fillStyle = rng() > 0.5 ? '#dcdcdc' : '#303030';
      bctx.fillRect(rng() * size, rng() * size, 4, 3);
    }
  }

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 2, repeatY: 2 }),
  };
  cachePBR.set(key, set);
  return set;
}

export function getContainerMetalPBR(baseHex = '#b45309'): PBRTextureSet {
  const key = `container_${baseHex}`;
  const hit = cachePBR.get(key);
  if (hit) return hit;

  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Corrugated steel vertical ribs
  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 0, 5, size);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 6, 0, 4, size);

    bctx.fillStyle = '#252525';
    bctx.fillRect(x, 0, 6, size);
    bctx.fillStyle = '#e5e5e5';
    bctx.fillRect(x + 7, 0, 6, size);
  }
  // Top & bottom frame beams
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, size, 14);
  ctx.fillRect(0, size - 14, size, 14);

  const set: PBRTextureSet = {
    map: configureTexture(c, { repeatX: 2, repeatY: 1 }),
    bumpMap: configureTexture(bc, { srgb: false, repeatX: 2, repeatY: 1 }),
  };
  cachePBR.set(key, set);
  return set;
}
