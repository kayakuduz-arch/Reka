import * as THREE from 'three';
import type { ChaosPlatformMaterial } from './types';

/**
 * Fall Guys-Grade Stylized Glossy Inflatable Vinyl / Cushion / Theme PBR Texture Factory.
 * Produces vibrant, puffy-beveled, crisp-patterned textures with procedural bump relief
 * and world-meter tiling (never blurry or stretched!).
 */

export interface ChaosMaterialEntry {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
}

const matCache = new Map<string, ChaosMaterialEntry>();

function createPuffyBumpCanvas(S: number, style: 'quilted' | 'stripes' | 'radial' | 'stone' | 'smooth'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, S, S);

  if (style === 'quilted') {
    // Inflatable vinyl cushion tiles with stitched seam creases (Fall Guys signature look!)
    const step = S / 4;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const g = ctx.createRadialGradient(
          (x + 0.5) * step,
          (y + 0.5) * step,
          step * 0.08,
          (x + 0.5) * step,
          (y + 0.5) * step,
          step * 0.65
        );
        g.addColorStop(0, '#dcdcdc');
        g.addColorStop(0.75, '#a8a8a8');
        g.addColorStop(1, '#4a4a4a');
        ctx.fillStyle = g;
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
  } else if (style === 'stripes') {
    const step = S / 6;
    for (let i = -6; i < 12; i++) {
      ctx.strokeStyle = '#555555';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step + S, S);
      ctx.stroke();
    }
  } else if (style === 'radial') {
    ctx.strokeStyle = '#505050';
    ctx.lineWidth = 5;
    for (let r = 32; r < S / 2; r += 48) {
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === 'stone') {
    ctx.strokeStyle = '#404040';
    ctx.lineWidth = 5;
    for (let y = 0; y < S; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
      const off = (y / 64) % 2 === 0 ? 0 : 64;
      for (let x = off; x < S; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 64);
        ctx.stroke();
      }
    }
  }
  return c;
}

export function getChaosPlatformMaterial(
  matKind: ChaosPlatformMaterial,
  colorA: string,
  colorB: string,
  repeatX = 1,
  repeatZ = 1
): THREE.MeshStandardMaterial {
  const rx = Math.max(1, Math.round(repeatX));
  const rz = Math.max(1, Math.round(repeatZ));
  const key = `${matKind}_${colorA}_${colorB}_${rx}_${rz}`;
  const cached = matCache.get(key);
  if (cached) return cached.material;

  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  let roughness = 0.34; // Glossy stylized Fall Guys vinyl default!
  let metalness = 0.08;
  let bumpStyle: 'quilted' | 'stripes' | 'radial' | 'stone' | 'smooth' = 'quilted';
  let emissive = '#000000';
  let emissiveIntensity = 0;
  let transparent = false;
  let opacity = 1;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, S, S);

  if (matKind === 'vinyl_chevron' || matKind === 'water_slide') {
    // Crisp bold chevron arrows & glossy foam squares
    ctx.fillStyle = colorB;
    for (let y = 0; y < S; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y + 48);
      ctx.lineTo(S / 2, y + 12);
      ctx.lineTo(S, y + 48);
      ctx.lineTo(S, y + 64);
      ctx.lineTo(S / 2, y + 28);
      ctx.lineTo(0, y + 64);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, S - 6, S - 6);
    roughness = matKind === 'water_slide' ? 0.16 : 0.32;
  } else if (matKind === 'vinyl_stripes' || matKind === 'candy' || matKind === 'rainbow') {
    // Vibrant candy/warning diagonal glossy vinyl stripes
    bumpStyle = 'stripes';
    const colors =
      matKind === 'rainbow'
        ? ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7']
        : [colorA, colorB];
    const stripeW = S / (colors.length === 2 ? 4 : 6);
    for (let i = -6; i < 14; i++) {
      ctx.fillStyle = colors[((i % colors.length) + colors.length) % colors.length];
      ctx.beginPath();
      ctx.moveTo(i * stripeW, 0);
      ctx.lineTo((i + 1) * stripeW, 0);
      ctx.lineTo((i + 1) * stripeW - S * 0.6, S);
      ctx.lineTo(i * stripeW - S * 0.6, S);
      ctx.closePath();
      ctx.fill();
    }
    roughness = 0.28;
  } else if (matKind === 'vinyl_radial' || matKind === 'brass_clock') {
    // Carnival spinning pie-wedge disc pattern (like Screenshot 1 & 3!)
    bumpStyle = 'radial';
    const wedges = 12;
    for (let i = 0; i < wedges; i++) {
      const a0 = (i / wedges) * Math.PI * 2;
      const a1 = ((i + 1) / wedges) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
      ctx.beginPath();
      ctx.moveTo(S / 2, S / 2);
      ctx.arc(S / 2, S / 2, S * 0.72, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    // Bright accent inner rings
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    if (matKind === 'brass_clock') {
      metalness = 0.72;
      roughness = 0.28;
    }
  } else if (matKind === 'jelly' || matKind === 'jungle_moss' || matKind === 'mushroom') {
    // Glossy inflatable lilypad / bouncy jelly drum top with bright center petal & highlights!
    bumpStyle = 'radial';
    const g = ctx.createRadialGradient(S / 2, S / 2, 12, S / 2, S / 2, S * 0.48);
    g.addColorStop(0, colorB);
    g.addColorStop(0.62, colorA);
    g.addColorStop(1, colorA);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // Cute cartoon specular shine dots (mushroom/jelly bounce look!)
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(S / 2 + Math.cos(a) * 74, S / 2 + Math.sin(a) * 74, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    roughness = 0.18;
    metalness = 0.06;
  } else if (matKind === 'neon_grid' || matKind === 'space_hull') {
    bumpStyle = 'smooth';
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = colorB;
    ctx.lineWidth = 5;
    for (let p = 0; p <= S; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(S, p);
      ctx.stroke();
    }
    roughness = 0.25;
    metalness = 0.55;
    emissive = colorB;
    emissiveIntensity = matKind === 'neon_grid' ? 0.55 : 0.22;
  } else if (matKind === 'ice' || matKind === 'mirror_glass') {
    bumpStyle = 'smooth';
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, colorA);
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(1, colorB);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, S - 12, S - 12);
    roughness = 0.1;
    metalness = matKind === 'mirror_glass' ? 0.72 : 0.15;
    transparent = matKind === 'mirror_glass';
    opacity = matKind === 'mirror_glass' ? 0.84 : 1;
  } else if (matKind === 'volcanic') {
    bumpStyle = 'stone';
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, S, S);
    // Glowing magma cracks
    ctx.strokeStyle = colorB;
    ctx.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 45, 0);
      ctx.lineTo(i * 45 + 32, S / 2);
      ctx.lineTo(i * 45 - 15, S);
      ctx.stroke();
    }
    emissive = colorB;
    emissiveIntensity = 0.35;
    roughness = 0.68;
  } else if (matKind === 'coliseum_hex') {
    bumpStyle = 'quilted';
    const g = ctx.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.55);
    g.addColorStop(0, colorB);
    g.addColorStop(0.7, colorA);
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, S - 10, S - 10);
    roughness = 0.22;
    emissive = colorA;
    emissiveIntensity = 0.18;
  } else if (matKind === 'wood' || matKind === 'ship_deck' || matKind === 'haunted_wood') {
    bumpStyle = 'stripes';
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? colorB : colorA;
      ctx.fillRect(0, y, S, 30);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(0, y + 30, S, 2);
    }
    roughness = 0.58;
  } else {
    // Toy blocks, cloud, marble, concrete, metal_factory, desert_sand, deep_coral
    bumpStyle = matKind === 'concrete' || matKind === 'marble' ? 'stone' : 'quilted';
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = colorB;
    ctx.globalAlpha = 0.36;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * 64 + 4, y * 64 + 4, 56, 56);
        }
      }
    }
    ctx.globalAlpha = 1;
    roughness = matKind === 'metal_factory' ? 0.32 : matKind === 'cloud' ? 0.72 : 0.42;
    metalness = matKind === 'metal_factory' ? 0.65 : 0.08;
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  if (bumpStyle !== 'radial') {
    map.repeat.set(rx, rz);
  }
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(createPuffyBumpCanvas(128, bumpStyle));
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  if (bumpStyle !== 'radial') {
    bumpMap.repeat.set(rx, rz);
  }

  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.028,
    roughness,
    metalness,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    transparent,
    opacity,
    envMapIntensity: 1.05,
  });

  matCache.set(key, {
    material,
    dispose: () => {
      material.dispose();
      map.dispose();
      bumpMap.dispose();
    },
  });
  return material;
}

/** Build bright, juicy Fall Guys-style pastel gradient sky dome */
export function createGradientSkyDome(topHex: string, midHex: string, botHex: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(145, 24, 16);
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topHex);
  g.addColorStop(0.52, midHex);
  g.addColorStop(1, botHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  return new THREE.Mesh(geo, mat);
}

/** Bright playful glossy studio PMREM environment map */
export function buildChaosEnvMap(renderer: THREE.WebGLRenderer, skyMid: string, sunColor: string): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.background = new THREE.Color(skyMid);
  const lightPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(sunColor).multiplyScalar(2.1), side: THREE.DoubleSide })
  );
  lightPanel.position.set(0, 9, 0);
  lightPanel.rotation.x = Math.PI / 2;
  s.add(lightPanel);
  const rt = pmrem.fromScene(s, 0.04);
  pmrem.dispose();
  lightPanel.geometry.dispose();
  (lightPanel.material as THREE.Material).dispose();
  return rt.texture;
}
