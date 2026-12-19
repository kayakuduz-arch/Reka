import * as THREE from 'three';
import type { BasketballCourtSpec } from './basketballCourts';

/** Authentic pebbled orange leather basketball with deep black seam channels & bump map */
export function createBasketballMaterial(): {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  // Rich leather orange gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#ea580c');
  grad.addColorStop(0.5, '#d95314');
  grad.addColorStop(1, '#c2410c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Fine leather pebble dimples
  for (let i = 0; i < 4200; i++) {
    const px = (i * 73) % w;
    const py = (i * 41 + Math.floor(i / 7) * 19) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,210,160,0.12)' : 'rgba(90,24,0,0.14)';
    ctx.fillRect(px, py, 2, 2);
    bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    bctx.fillRect(px, py, 2, 2);
  }

  // Classic basketball black rubber seams (equator + meridian + curved side ribs)
  const drawSeams = (g: CanvasRenderingContext2D, stroke: string, lw: number) => {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.moveTo(w * 0.25, 0);
    g.lineTo(w * 0.25, h);
    g.moveTo(w * 0.75, 0);
    g.lineTo(w * 0.75, h);
    g.stroke();

    // Curved ribs
    for (const cx of [w * 0.25, w * 0.75]) {
      g.beginPath();
      g.ellipse(cx, h / 2, w * 0.16, h * 0.42, 0, 0, Math.PI * 2);
      g.stroke();
    }
  };
  drawSeams(ctx, '#18181b', 5);
  drawSeams(bctx, '#181818', 6);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.018,
    roughness: 0.48,
    metalness: 0.04,
  });

  return {
    material,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      material.dispose();
    },
  };
}

/** High-resolution procedural basketball half-court floor with authentic lines, paint key, 3pt arc & wood/concrete grain */
export function createCourtFloorMaterial(court: BasketballCourtSpec): {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const w = 1024;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = court.floorColorA;
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  if (court.floorStyle === 'hardwood') {
    // Realistic maple wood planks with natural variation
    const plankW = 24;
    const plankH = 128;
    for (let x = 0; x < w; x += plankW) {
      const colShift = ((x / plankW) * 37) % plankH;
      for (let y = -plankH; y < h + plankH; y += plankH) {
        const shade = ((x * 13 + y * 7) % 19) - 9;
        ctx.fillStyle = shade >= 0 ? court.floorColorA : court.floorColorB;
        ctx.globalAlpha = 0.45 + Math.abs(shade) * 0.03;
        ctx.fillRect(x, y + colShift, plankW - 1, plankH - 1);
        ctx.globalAlpha = 1;
        bctx.strokeStyle = '#666666';
        bctx.lineWidth = 1;
        bctx.strokeRect(x, y + colShift, plankW, plankH);
      }
    }
  } else if (court.floorStyle === 'concrete' || court.floorStyle === 'sunset_asphalt') {
    // Textured street asphalt / painted acrylic grit
    for (let i = 0; i < 6500; i++) {
      const px = (i * 197) % w;
      const py = (i * 131 + Math.floor(i / 17) * 29) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(px, py, 3, 3);
      bctx.fillStyle = i % 2 === 0 ? '#929292' : '#6c6c6c';
      bctx.fillRect(px, py, 3, 3);
    }
  } else if (court.floorStyle === 'neon_glass') {
    // Futuristic cyber court grid
    ctx.strokeStyle = 'rgba(34,211,238,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  } else {
    // Rooftop slate panels
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 96) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  }

  // Outer court border apron
  ctx.strokeStyle = court.borderColor;
  ctx.lineWidth = 54;
  ctx.strokeRect(27, 27, w - 54, h - 54);

  // Painted Key (the paint box near top = north hoop z = -6.12)
  // World mapping: width = 15.6m (-7.8..7.8), depth = 14.4m (-7.6..6.8)
  const mapX = (wx: number) => ((wx + 7.8) / 15.6) * w;
  const mapZ = (wz: number) => ((wz + 7.6) / 14.4) * h;

  const paintLeft = mapX(-2.15);
  const paintRight = mapX(2.15);
  const paintTop = mapZ(-7.2);
  const paintBot = mapZ(-1.6);

  ctx.fillStyle = court.paintColor;
  ctx.globalAlpha = court.floorStyle === 'neon_glass' ? 0.42 : 0.85;
  ctx.fillRect(paintLeft, paintTop, paintRight - paintLeft, paintBot - paintTop);
  ctx.globalAlpha = 1;

  // Center REKA emblem circle at bottom half-court line
  ctx.save();
  ctx.translate(mapX(0), mapZ(5.6));
  ctx.fillStyle = court.paintColor;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = court.lineColor;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#ffe14d';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('REKA', 0, 2);
  ctx.restore();

  // Crisp Court Lines (sidelines, baseline, paint, free-throw circle, restricted arc, 3-point arc!)
  ctx.strokeStyle = court.lineColor;
  ctx.lineWidth = 7;
  if (court.floorStyle === 'neon_glass') {
    ctx.shadowColor = court.lineColor;
    ctx.shadowBlur = 14;
  }

  // Outer playing rectangle
  ctx.strokeRect(mapX(-7.4), mapZ(-7.2), mapX(7.4) - mapX(-7.4), mapZ(6.2) - mapZ(-7.2));

  // Paint key outline
  ctx.strokeRect(paintLeft, paintTop, paintRight - paintLeft, paintBot - paintTop);

  // Free throw circle
  const ftRadius = ((1.8) / 15.6) * w;
  ctx.beginPath();
  ctx.arc(mapX(0), paintBot, ftRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Restricted area arc under hoop
  const raRadius = ((1.25) / 15.6) * w;
  ctx.beginPath();
  ctx.arc(mapX(0), mapZ(-6.12), raRadius, 0, Math.PI);
  ctx.stroke();

  // 3-Point Arc (radius 6.05m around hoop at z = -6.12)
  const threeR = (6.05 / 15.6) * w;
  ctx.beginPath();
  ctx.arc(mapX(0), mapZ(-6.12), threeR, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.stroke();
  // Corner 3pt straight lines
  ctx.beginPath();
  ctx.moveTo(mapX(-5.65), mapZ(-7.2));
  ctx.lineTo(mapX(-5.65), mapZ(-3.65));
  ctx.moveTo(mapX(5.65), mapZ(-7.2));
  ctx.lineTo(mapX(5.65), mapZ(-3.65));
  ctx.stroke();

  ctx.shadowBlur = 0;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(b);

  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: court.floorStyle === 'hardwood' ? 0.008 : 0.016,
    roughness: court.floorStyle === 'hardwood' ? 0.24 : court.floorStyle === 'neon_glass' ? 0.16 : 0.68,
    metalness: court.floorStyle === 'neon_glass' ? 0.35 : 0.05,
  });

  return {
    material,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      material.dispose();
    },
  };
}

/** Athletic basketball jersey fabric texture with crisp stitched number & side stripe trim */
export function createJerseyTexture(
  primary: string,
  accent: string,
  jerseyNumber: number,
  teamLabel: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle mesh fabric weave
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < 256; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Collar & side sporty stripes
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 240, 256, 16);
  ctx.fillRect(118, 0, 20, 256);

  // Front & back numbers
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numStr = String(jerseyNumber);
  ctx.strokeText(numStr, 62, 138);
  ctx.fillText(numStr, 62, 138);
  ctx.strokeText(numStr, 194, 138);
  ctx.fillText(numStr, 194, 138);

  // Team wordmark above front number
  ctx.fillStyle = accent;
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillText(teamLabel, 62, 74);
  ctx.fillText('REKA', 194, 74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBasketballSkyDome(top: string, mid: string, bottom: string): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mid);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(68, 20, 14);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

export function buildBasketballEnvMap(
  renderer: THREE.WebGLRenderer,
  topHex: string,
  bottomHex: string
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(topHex);
  const hemi = new THREE.HemisphereLight(topHex, bottomHex, 2.2);
  envScene.add(hemi);
  const panelGeo = new THREE.PlaneGeometry(14, 5);
  const panelMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const panel = new THREE.Mesh(panelGeo, panelMat);
  panel.position.set(0, 10, 0);
  panel.rotation.x = Math.PI / 2;
  envScene.add(panel);
  const rt = pmrem.fromScene(envScene, 0.04);
  panelGeo.dispose();
  panelMat.dispose();
  pmrem.dispose();
  return rt.texture;
}
