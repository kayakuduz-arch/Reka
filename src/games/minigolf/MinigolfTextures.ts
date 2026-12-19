import * as THREE from 'three';
import { getBallSkinSpec, getMinigolfThemeSpec } from './minigolfCatalog';
import type { MinigolfBallSkinId, MinigolfThemeId, SurfaceZoneKind } from './types';

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Procedural dimpled golf ball bump map (authentic icosahedral dimple grid!) */
let cachedDimpleBump: THREE.CanvasTexture | null = null;
function getDimpleBumpTexture(): THREE.CanvasTexture {
  if (cachedDimpleBump) return cachedDimpleBump;
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, W, H);

  const rows = 12;
  const cols = 24;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cx = ((col + (r % 2) * 0.5) / cols) * W;
      const cy = ((r + 0.5) / rows) * H;
      const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, 4.2);
      g.addColorStop(0, '#555555');
      g.addColorStop(0.7, '#999999');
      g.addColorStop(1, '#c8c8c8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedDimpleBump = tex;
  return tex;
}

/** Create realistic dimpled PBR golf ball material for a player's skin & color */
export function createGolfBallMaterial(
  skinId: MinigolfBallSkinId,
  playerTint?: string
): { material: THREE.MeshStandardMaterial; dispose: () => void } {
  const skin = getBallSkinSpec(skinId);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const baseColor = skinId === 'classic_white' && playerTint ? playerTint : skin.primary;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 128);

  if (skin.pattern === 'stripe') {
    ctx.fillStyle = skin.secondary;
    ctx.fillRect(0, 52, 256, 24);
  } else if (skin.pattern === 'swirl') {
    ctx.strokeStyle = skin.secondary;
    ctx.lineWidth = 14;
    for (let i = -2; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 55, 0);
      ctx.bezierCurveTo(i * 55 + 40, 40, i * 55 - 20, 88, i * 55 + 50, 128);
      ctx.stroke();
    }
  } else if (skin.pattern === 'neon') {
    ctx.strokeStyle = skin.secondary;
    ctx.lineWidth = 5;
    for (let y = 24; y <= 104; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  } else if (skin.pattern === 'galaxy') {
    const rng = seededRand(8811);
    const g = ctx.createLinearGradient(0, 0, 256, 128);
    g.addColorStop(0, '#1e1b4b');
    g.addColorStop(0.5, '#4c1d95');
    g.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : '#ffffff';
      ctx.globalAlpha = 0.4 + rng() * 0.6;
      ctx.beginPath();
      ctx.arc(rng() * 256, rng() * 128, 0.8 + rng() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap: getDimpleBumpTexture(),
    bumpScale: 0.012,
    metalness: skin.metalness,
    roughness: skin.roughness,
    emissive: skin.emissive ? new THREE.Color(skin.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: skin.emissive ? 0.55 : 0,
    envMapIntensity: 1.15,
  });

  return {
    material,
    dispose: () => {
      material.dispose();
      map.dispose();
    },
  };
}

/** High-res striped multi-blade manicured turf / surface PBR texture */
export function createSurfaceZoneMaterial(
  zone: SurfaceZoneKind,
  themeId: MinigolfThemeId,
  repeatX: number,
  repeatZ: number
): { material: THREE.MeshStandardMaterial; dispose: () => void } {
  const theme = getMinigolfThemeSpec(themeId);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const rng = seededRand(zone.length * 1013 + themeId.length * 419);

  let roughness = 0.82;
  let metalness = 0.04;
  let emissive = '#000000';
  let emissiveIntensity = 0;
  let transparent = false;
  let opacity = 1;

  if (zone === 'grass') {
    // Striped manicured fairway turf with multi-length grass blade texture
    ctx.fillStyle = theme.grassA;
    ctx.fillRect(0, 0, S, S / 2);
    ctx.fillStyle = theme.grassB;
    ctx.fillRect(0, S / 2, S, S / 2);

    for (let i = 0; i < 2400; i++) {
      const x = rng() * S;
      const y = rng() * S;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.11)';
      ctx.fillRect(x, y, 1.5, 3 + rng() * 4);
    }

    if (themeId === 'cyber' || themeId === 'space') {
      ctx.strokeStyle = theme.accentColor;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, S - 8, S - 8);
      ctx.globalAlpha = 1;
      roughness = 0.45;
      metalness = 0.35;
    }
  } else if (zone === 'sand') {
    ctx.fillStyle = '#e7cf98';
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) {
      ctx.strokeStyle = 'rgba(182,145,78,0.34)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const py = y + Math.sin(x * 0.05) * 4;
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,225,0.35)' : 'rgba(145,110,55,0.25)';
      ctx.fillRect(rng() * S, rng() * S, 2, 2);
    }
    roughness = 0.96;
  } else if (zone === 'ice') {
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#bae6fd');
    g.addColorStop(0.5, '#e0f2fe');
    g.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo(rng() * S, rng() * S);
      ctx.lineTo(rng() * S, rng() * S);
      ctx.stroke();
    }
    roughness = 0.12;
    metalness = 0.18;
    emissive = '#38bdf8';
    emissiveIntensity = 0.15;
  } else if (zone === 'boost') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, S, S);
    // Glowing animated-look forward chevrons
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 18;
    for (let y = 40; y < S; y += 78) {
      ctx.beginPath();
      ctx.moveTo(36, y + 42);
      ctx.lineTo(S / 2, y);
      ctx.lineTo(S - 36, y + 42);
      ctx.stroke();
    }
    roughness = 0.25;
    emissive = '#06b6d4';
    emissiveIntensity = 0.65;
  } else if (zone === 'low_gravity') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 3;
    for (let x = 0; x <= S; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, S);
      ctx.stroke();
    }
    for (let y = 0; y <= S; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    roughness = 0.35;
    metalness = 0.45;
    emissive = '#4f46e5';
    emissiveIntensity = 0.35;
  } else {
    // Water / Chocolate pool
    ctx.fillStyle = theme.waterColor;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = themeId === 'candy' ? 'rgba(255,215,180,0.22)' : 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 5;
    for (let y = 16; y < S; y += 32) {
      ctx.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const py = y + Math.sin(x * 0.06 + y) * 6;
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
    roughness = 0.14;
    metalness = 0.22;
    transparent = true;
    opacity = themeId === 'candy' ? 0.94 : 0.84;
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  // Tile per world meter so textures NEVER look stretched!
  map.repeat.set(Math.max(1, repeatX), Math.max(1, repeatZ));
  map.anisotropy = 8;

  const material = new THREE.MeshStandardMaterial({
    map,
    roughness,
    metalness,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    transparent,
    opacity,
  });

  return {
    material,
    dispose: () => {
      material.dispose();
      map.dispose();
    },
  };
}

/** Wall / Border material per obstacle/course style */
export function createWallMaterial(
  matKind: 'wood' | 'stone' | 'metal' | 'neon' | 'candy'
): { material: THREE.MeshStandardMaterial; dispose: () => void } {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  let roughness = 0.55;
  let metalness = 0.1;
  let emissive = '#000000';
  let emissiveIntensity = 0;

  if (matKind === 'wood') {
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 12) {
      ctx.fillStyle = y % 24 === 0 ? 'rgba(55,30,10,0.28)' : 'rgba(210,165,115,0.16)';
      ctx.fillRect(0, y, S, 4);
    }
    roughness = 0.65;
  } else if (matKind === 'stone') {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    for (let y = 0; y < S; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
      const off = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = off; x < S; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 32);
        ctx.stroke();
      }
    }
    roughness = 0.85;
  } else if (matKind === 'metal') {
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#94a3b8');
    g.addColorStop(0.5, '#cbd5e1');
    g.addColorStop(1, '#475569');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    roughness = 0.28;
    metalness = 0.82;
  } else if (matKind === 'neon') {
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(0, 48, S, 32);
    roughness = 0.22;
    metalness = 0.5;
    emissive = '#a855f7';
    emissiveIntensity = 0.72;
  } else {
    // Candy cane peppermint stripes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#f43f5e';
    for (let i = -S; i < S * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 14, 0);
      ctx.lineTo(i - 22, S);
      ctx.lineTo(i - 36, S);
      ctx.closePath();
      ctx.fill();
    }
    roughness = 0.28;
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const material = new THREE.MeshStandardMaterial({
    map,
    roughness,
    metalness,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
  });

  return {
    material,
    dispose: () => {
      material.dispose();
      map.dispose();
    },
  };
}

/** Theme-matched PMREM studio/sky environment map */
export function buildMinigolfEnvMap(
  renderer: THREE.WebGLRenderer,
  themeId: MinigolfThemeId
): THREE.Texture {
  const theme = getMinigolfThemeSpec(themeId);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.skyTop);

  const skyDome = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(theme.sunColor).multiplyScalar(1.9),
      side: THREE.DoubleSide,
    })
  );
  skyDome.position.set(0, 8, 0);
  skyDome.rotation.x = Math.PI / 2;
  scene.add(skyDome);

  const horizon = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(theme.skyHorizon),
      side: THREE.DoubleSide,
    })
  );
  horizon.position.set(0, -6, 0);
  horizon.rotation.x = -Math.PI / 2;
  scene.add(horizon);

  const rt = pmrem.fromScene(scene, 0.04);
  pmrem.dispose();
  skyDome.geometry.dispose();
  (skyDome.material as THREE.Material).dispose();
  horizon.geometry.dispose();
  (horizon.material as THREE.Material).dispose();
  return rt.texture;
}
