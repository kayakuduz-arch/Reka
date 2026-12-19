import * as THREE from 'three';

/**
 * Procedural High-Res PBR Hardwood, Tabletop & Warm Lounge Texture Generator for REKA 3D Jenga.
 * Every block receives realistic longitudinal grain, knots, pores, subtle natural color variation,
 * bump relief, roughness variation, and beveled chamfered geometry for crisp specular edge highlights.
 */

export interface JengaWoodMaterialSet {
  materials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

const WOOD_PALETTES = [
  // 0: Natural European Beech (Classic Jenga honey-tan)
  { base: '#d9b382', grain: '#b98952', pore: '#986936', highlight: '#ebcfa3', rough: 0.48 },
  // 1: Light Nordic Birch
  { base: '#e4c79c', grain: '#c69e6b', pore: '#a97e4c', highlight: '#f2dec0', rough: 0.45 },
  // 2: Warm Honey Maple
  { base: '#d2a26b', grain: '#b07a42', pore: '#8d5b2b', highlight: '#e5be8d', rough: 0.46 },
  // 3: Golden White Oak
  { base: '#cca172', grain: '#a47748', pore: '#7d552c', highlight: '#dfc099', rough: 0.52 },
  // 4: Sunlit Alder
  { base: '#deb98a', grain: '#bc8d58', pore: '#956839', highlight: '#edd1ad', rough: 0.49 },
  // 5: Toasted Ash
  { base: '#c49663', grain: '#9b6c3c', pore: '#754c24', highlight: '#d8b083', rough: 0.50 },
];

function makeSeededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Generate high-res longitudinal hardwood albedo + bump + roughness maps for a wood variant */
function generateHardwoodPBR(variantIdx: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const pal = WOOD_PALETTES[variantIdx % WOOD_PALETTES.length];
  const rng = makeSeededRand(7001 + variantIdx * 971);
  const W = 512;
  const H = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base warm fill
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);
  const baseRoughVal = Math.round(pal.rough * 255);
  rCtx.fillStyle = `rgb(${baseRoughVal},${baseRoughVal},${baseRoughVal})`;
  rCtx.fillRect(0, 0, W, H);

  // Subtle horizontal longitudinal wood plank shading gradient
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,244,225,0.12)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(70,40,15,0.14)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Organic wavy wood grain fibers & cathedral rings
  const freqY = 0.055 + rng() * 0.04;
  const phase = rng() * Math.PI * 2;
  const knotX = W * (0.2 + rng() * 0.6);
  const knotY = H * (0.2 + rng() * 0.6);
  const hasKnot = rng() > 0.42;

  for (let i = 0; i < 68; i++) {
    const y0 = (i / 68) * H;
    const isDark = i % 3 === 0;
    ctx.strokeStyle = isDark ? pal.grain : pal.highlight;
    ctx.globalAlpha = isDark ? 0.28 + rng() * 0.24 : 0.14 + rng() * 0.14;
    ctx.lineWidth = 1.0 + rng() * 2.2;

    bCtx.strokeStyle = isDark ? '#686868' : '#969696';
    bCtx.globalAlpha = 0.32;
    bCtx.lineWidth = ctx.lineWidth;

    rCtx.strokeStyle = isDark ? 'rgb(165,165,165)' : 'rgb(102,102,102)';
    rCtx.globalAlpha = 0.26;
    rCtx.lineWidth = ctx.lineWidth;

    ctx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= W; x += 12) {
      let dy = Math.sin(x * 0.012 + phase + y0 * freqY) * (4.5 + (i % 4) * 1.4);
      if (hasKnot) {
        const dxk = x - knotX;
        const dyk = y0 - knotY;
        const dk = Math.hypot(dxk * 0.55, dyk);
        if (dk < 48) {
          dy += (dyk >= 0 ? 1 : -1) * (1 - dk / 48) * 12;
        }
      }
      const py = y0 + dy;
      if (x === 0) {
        ctx.moveTo(x, py);
        bCtx.moveTo(x, py);
        rCtx.moveTo(x, py);
      } else {
        ctx.lineTo(x, py);
        bCtx.lineTo(x, py);
        rCtx.lineTo(x, py);
      }
    }
    ctx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // Subtle realistic wood knot
  if (hasKnot) {
    ctx.globalAlpha = 0.38;
    const kg = ctx.createRadialGradient(knotX, knotY, 1, knotX, knotY, 16);
    kg.addColorStop(0, pal.pore);
    kg.addColorStop(0.55, pal.grain);
    kg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.ellipse(knotX, knotY, 20, 9, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine hardwood pores & tiny natural surface flecks (anti-plastic look!)
  ctx.fillStyle = pal.pore;
  bCtx.fillStyle = '#585858';
  for (let p = 0; p < 420; p++) {
    const px = rng() * W;
    const py = rng() * H;
    const pw = 4 + rng() * 14;
    ctx.globalAlpha = 0.08 + rng() * 0.14;
    ctx.fillRect(px, py, pw, 1.1);
    bCtx.globalAlpha = 0.18;
    bCtx.fillRect(px, py, pw, 1.1);
  }

  // Subtle bevel-edge ambient darkening near top/bottom/ends
  ctx.globalAlpha = 1;
  const edgeGrad = ctx.createLinearGradient(0, 0, W, 0);
  edgeGrad.addColorStop(0, 'rgba(65,38,16,0.16)');
  edgeGrad.addColorStop(0.06, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(0.94, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(65,38,16,0.16)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, W, H);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

/** Build all 6 natural hardwood PBR block materials */
export function createJengaWoodMaterials(): JengaWoodMaterialSet {
  const textures: THREE.Texture[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];

  for (let i = 0; i < WOOD_PALETTES.length; i++) {
    const pbr = generateHardwoodPBR(i);
    textures.push(pbr.map, pbr.bumpMap, pbr.roughnessMap);
    const mat = new THREE.MeshStandardMaterial({
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale: 0.0038,
      roughnessMap: pbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.72,
    });
    materials.push(mat);
  }

  return {
    materials,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Custom beveled / chamfered Jenga wooden block geometry centered at origin.
 * Length along X, Height along Y, Width along Z.
 * Softly rounded/chamfered edges catch realistic warm pendant highlights!
 */
export function createBeveledJengaGeometry(
  length: number,
  height: number,
  width: number
): THREE.BufferGeometry {
  const bevel = 0.0075;
  const innerW = width - bevel * 2;
  const innerH = height - bevel * 2;
  const innerL = length - bevel * 2;

  const shape = new THREE.Shape();
  const hw = innerW / 2;
  const hh = innerH / 2;
  const r = 0.004;

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerL,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3,
  });

  // Extrude runs along +Z; center it and rotate so length runs along X, width along Z, height along Y
  geo.center();
  geo.rotateY(Math.PI / 2);

  // Clean box-projected UVs in world meters so longitudinal wood grain wraps seamlessly with zero stretch!
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.65) {
      // Top / bottom faces: grain runs along X
      uv.setXY(i, (x + length / 2) / length, (z + width / 2) / width);
    } else if (nx > 0.65) {
      // Cut end-grain faces
      uv.setXY(i, (z + width / 2) / width * 0.45, (y + height / 2) / height * 0.45);
    } else {
      // Long side faces: grain runs along X
      uv.setXY(i, (x + length / 2) / length, (y + height / 2) / height);
    }
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Rich espresso-walnut designer tabletop texture with subtle centered game-mat inlay */
export function createWalnutTablePBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = S;
  rc.height = S;
  const rCtx = rc.getContext('2d')!;

  // Rich warm walnut planks
  ctx.fillStyle = '#4e3322';
  ctx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(95,95,95)';
  rCtx.fillRect(0, 0, S, S);

  const rng = makeSeededRand(9921);
  const plankCount = 12;
  const plankH = S / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const tone = (rng() - 0.5) * 16;
    ctx.fillStyle = `rgb(${Math.round(78 + tone)},${Math.round(50 + tone * 0.7)},${Math.round(32 + tone * 0.5)})`;
    ctx.fillRect(0, y0, S, plankH);

    // Subtle wood fibers inside each walnut plank
    for (let g = 0; g < 14; g++) {
      const gy = y0 + (g / 14) * plankH;
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(32,18,10,0.28)' : 'rgba(130,88,55,0.18)';
      ctx.lineWidth = 1.4 + rng() * 2.5;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 24) {
        const y = gy + Math.sin(x * 0.008 + p * 2.1 + g) * 3.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Plank seam
    ctx.fillStyle = 'rgba(18,10,6,0.45)';
    ctx.fillRect(0, y0, S, 1.5);
  }

  // Subtle brass inlay ring & warm navy-slate leather center play zone (highlights the bright wood Jenga tower!)
  const cx = S / 2;
  const cy = S / 2;
  const matR = S * 0.255;

  const matGrad = ctx.createRadialGradient(cx, cy, matR * 0.15, cx, cy, matR);
  matGrad.addColorStop(0, '#1e324d');
  matGrad.addColorStop(0.85, '#132238');
  matGrad.addColorStop(1, '#0d192b');
  ctx.fillStyle = matGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, matR, 0, Math.PI * 2);
  ctx.fill();

  // Matte leather roughness on center pad
  rCtx.fillStyle = 'rgb(195,195,195)';
  rCtx.beginPath();
  rCtx.arc(cx, cy, matR, 0, Math.PI * 2);
  rCtx.fill();

  // Thin warm gold brass trim ring
  ctx.strokeStyle = '#d4a957';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, matR + 2, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle tower alignment crosshair square in center
  ctx.strokeStyle = 'rgba(255,225,130,0.24)';
  ctx.lineWidth = 2.5;
  const sq = S * 0.168;
  ctx.strokeRect(cx - sq / 2, cy - sq / 2, sq, sq);

  // Subtle rim vignette on outer table edge
  const vig = ctx.createRadialGradient(cx, cy, S * 0.36, cx, cy, S * 0.5);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18,10,5,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, S, S);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rc);

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Warm acoustic wooden slat wall texture for cozy modern game lounge background */
export function createLoungeWallTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1c2330';
  ctx.fillRect(0, 0, W, H);

  const slats = 16;
  const sw = W / slats;
  for (let i = 0; i < slats; i++) {
    const x = i * sw;
    const g = ctx.createLinearGradient(x, 0, x + sw, 0);
    g.addColorStop(0, '#5a3d28');
    g.addColorStop(0.65, '#6c4b32');
    g.addColorStop(0.75, '#191d26');
    g.addColorStop(1, '#14171f');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, sw, H);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  return tex;
}

/** Warm oak parquet floor texture */
export function createLoungeFloorTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const rng = makeSeededRand(3344);

  ctx.fillStyle = '#36271c';
  ctx.fillRect(0, 0, S, S);
  const cols = 4;
  const rows = 8;
  const pw = S / cols;
  const ph = S / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const shade = (rng() - 0.5) * 14;
      ctx.fillStyle = `rgb(${Math.round(58 + shade)},${Math.round(42 + shade * 0.75)},${Math.round(29 + shade * 0.55)})`;
      const x = col * pw + ((r % 2) * pw) / 2 - pw / 2;
      ctx.fillRect(x, r * ph, pw - 2, ph - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

/** Warm studio game-lounge PMREM environment map for soft wood sheen & reflections */
export function buildJengaEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#232a3a');

  // Overhead warm pendant softbox
  const topLight = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d6').multiplyScalar(2.4), side: THREE.DoubleSide })
  );
  topLight.position.set(0, 6, 0);
  topLight.rotation.x = Math.PI / 2;
  scene.add(topLight);

  // Soft cool-blue Reka accent window on left
  const sideA = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 3.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#9ec5fe').multiplyScalar(1.3), side: THREE.DoubleSide })
  );
  sideA.position.set(-7, 2.5, 0);
  sideA.rotation.y = Math.PI / 2;
  scene.add(sideA);

  // Warm amber lounge sconce on right
  const sideB = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 3.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd394').multiplyScalar(1.6), side: THREE.DoubleSide })
  );
  sideB.position.set(7, 2.5, 0);
  sideB.rotation.y = -Math.PI / 2;
  scene.add(sideB);

  const rt = pmrem.fromScene(scene, 0.04);
  pmrem.dispose();
  topLight.geometry.dispose();
  (topLight.material as THREE.Material).dispose();
  sideA.geometry.dispose();
  (sideA.material as THREE.Material).dispose();
  sideB.geometry.dispose();
  (sideB.material as THREE.Material).dispose();
  return rt.texture;
}
