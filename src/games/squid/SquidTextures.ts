import * as THREE from 'three';
import { formatPlayerNum, type SquidGuardRank } from './types';

/** Iconic deep teal-green zippered tracksuit with white collar, white stripes, and unique front/back number */
export function createTracksuitTexture(playerNumber: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Rich emerald-teal cotton fabric base
  ctx.fillStyle = '#0c6b58';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric weave grain
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < 256; x += 6) {
    ctx.fillRect(x, 0, 1, 256);
  }

  // White collar trim & side racing stripes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(118, 0, 18, 256);

  // Center front zipper line (x = 64)
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(62, 18, 4, 238);

  // Crisp stitched white contestant number patch (front chest + large back number)
  const numStr = formatPlayerNum(playerNumber);

  // Front chest left patch
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(72, 62, 42, 24);
  ctx.fillStyle = '#0c6b58';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numStr, 93, 75);

  // Small blue 'O' badge on right chest
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(24, 64, 22, 22);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(35, 75, 6, 0, Math.PI * 2);
  ctx.stroke();

  // Large back number (around x = 192)
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px system-ui, sans-serif';
  ctx.fillText(numStr, 192, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** High-detail black visor mask texture with crisp white Circle, Triangle, or Square rank icon */
export function createGuardMaskTexture(rank: SquidGuardRank): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, 256, 256);

  // Fine mesh visor texture
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 6) {
    for (let x = 0; x < 256; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Horizontal black seam across middle of mask
  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 126, 256, 6);

  // Iconic white geometric rank symbol (front center at x=128, y=108)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.lineJoin = 'miter';
  if (rank === 'circle') {
    ctx.beginPath();
    ctx.arc(128, 108, 42, 0, Math.PI * 2);
    ctx.stroke();
  } else if (rank === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(128, 62);
    ctx.lineTo(174, 146);
    ctx.lineTo(82, 146);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.strokeRect(88, 68, 80, 80);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Warm sand courtyard floor texture (with optional painted white Squid Game Final court diagram!) */
export function createSandArenaTexture(withSquidDiagram: boolean): {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const w = 1024;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = withSquidDiagram ? '#8c7659' : '#d2b48c';
  ctx.fillRect(0, 0, w, h);

  // Natural sand grain & footprints variation
  for (let i = 0; i < 8500; i++) {
    const px = (i * 173) % w;
    const py = (i * 97 + Math.floor(i / 13) * 31) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,225,0.12)' : 'rgba(92,68,38,0.12)';
    ctx.fillRect(px, py, 3, 3);
  }

  if (withSquidDiagram) {
    // Crisp white painted Squid Game court lines!
    // World mapping: width = 20m (-10..10), depth = 20m (-10..10)
    const mx = (wx: number) => ((wx + 10) / 20) * w;
    const mz = (wz: number) => ((wz + 10) / 20) * h;

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 10;

    // Head Circle (0, -6.0, r=1.55)
    ctx.beginPath();
    ctx.arc(mx(0), mz(-6.0), (1.55 / 20) * w, 0, Math.PI * 2);
    ctx.stroke();

    // Neck bridge
    ctx.strokeRect(mx(-0.85), mz(-4.7), mx(0.85) - mx(-0.85), mz(-3.4) - mz(-4.7));

    // Triangle Body
    ctx.beginPath();
    ctx.moveTo(mx(0), mz(-3.8));
    ctx.lineTo(mx(3.6), mz(3.6));
    ctx.lineTo(mx(-3.6), mz(3.6));
    ctx.closePath();
    ctx.stroke();

    // Square Base
    ctx.strokeRect(mx(-3.6), mz(3.6), mx(3.6) - mx(-3.6), mz(6.8) - mz(3.6));

    // Bottom foot circle
    ctx.beginPath();
    ctx.arc(mx(0), mz(6.8), (1.25 / 20) * w, 0, Math.PI * 2);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: withSquidDiagram ? 0.85 : 0.92,
    metalness: 0.02,
  });
  return {
    material,
    dispose: () => {
      map.dispose();
      material.dispose();
    },
  };
}

/** White brick upper wall texture for the iconic Dormitory */
export function createDormBrickTexture(): {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cfd8dc';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#90a4ae';
  ctx.lineWidth = 2;
  const bh = 24;
  const bw = 64;
  for (let row = 0; row < 512 / bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 512 / bw + 1; col++) {
      ctx.fillStyle = (row + col) % 3 === 0 ? '#dce4e8' : '#c7d2d8';
      ctx.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
      ctx.strokeRect(col * bw + off, row * bh, bw, bh);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 3);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.78 });
  return {
    material,
    dispose: () => {
      map.dispose();
      material.dispose();
    },
  };
}

export function createSquidSkyDome(top: string, mid: string, bottom: string): {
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
  const geo = new THREE.SphereGeometry(85, 18, 12);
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
