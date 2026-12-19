import * as THREE from 'three';
import { LIAR_CARD_META, type LiarCafeScenePlayer, type LiarCardType } from './types';

/**
 * Reka Yalancı Kahvehane — Yüksek Çözünürlüklü Prosedürel PBR & Kart Doku Üreticisi
 * Referans görseldeki sıcak maun ahşap masa, koyu tuğla kafe duvarı, altın-siyah
 * detaylı kartlar ve oyuncu üstü cam rozet estetiğini yüksek keskinlikte üretir.
 */

const cardDataUrlCache = new Map<string, string>();
const avatarImageCache = new Map<string, HTMLImageElement | 'error'>();

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/** Zengin maun / koyu ceviz masa dokusu + kabartma (bump) haritası */
export function createMahoganyTableTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const [c, ctx] = createCanvas(size, size);
  const [bc, bctx] = createCanvas(size, size);
  const [rc, rctx] = createCanvas(size, size);

  // Sıcak koyu maun radyal taban
  const grad = ctx.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, size * 0.56);
  grad.addColorStop(0, '#5a3122');
  grad.addColorStop(0.55, '#3e1e15');
  grad.addColorStop(1, '#26110c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#525252';
  rctx.fillRect(0, 0, size, size);

  // Organik ahşap damarları
  for (let i = 0; i < 420; i += 1) {
    const y = (i / 420) * size;
    const shade = i % 3 === 0 ? 'rgba(128, 68, 42, 0.16)' : 'rgba(20, 8, 5, 0.22)';
    ctx.strokeStyle = shade;
    ctx.lineWidth = 1 + (i % 4) * 0.85;
    ctx.beginPath();
    const phase = i * 0.37;
    for (let x = 0; x <= size; x += 32) {
      const wave =
        Math.sin(x * 0.008 + phase) * 9 +
        Math.cos(x * 0.022 - phase * 0.7) * 3.5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();

    bctx.strokeStyle = i % 2 === 0 ? 'rgba(220,220,220,0.14)' : 'rgba(40,40,40,0.18)';
    bctx.lineWidth = 1.4;
    bctx.stroke();

    rctx.strokeStyle = i % 2 === 0 ? 'rgba(130,130,130,0.14)' : 'rgba(70,70,70,0.14)';
    rctx.lineWidth = 2;
    rctx.stroke();
  }

  // İnce ahşap birleşim çizgileri
  for (let p = 1; p < 8; p += 1) {
    const py = (p / 8) * size;
    ctx.strokeStyle = 'rgba(14, 5, 3, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(size, py);
    ctx.stroke();
  }

  // Cilalı pirinç dekoratif dış hat yansıması (referans görseldeki altın halka çevresi)
  ctx.strokeStyle = 'rgba(245, 188, 92, 0.22)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.435, 0, Math.PI * 2);
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  const roughnessMap = new THREE.CanvasTexture(rc);

  return { map, bumpMap, roughnessMap };
}

/** Kafe tuğla duvar PBR dokusu */
export function createCafeBrickTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const [c, ctx] = createCanvas(w, h);
  const [bc, bctx] = createCanvas(w, h);

  ctx.fillStyle = '#18101c';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, w, h);

  const rows = 12;
  const cols = 6;
  const bw = w / cols;
  const bh = h / rows;

  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col += 1) {
      const x = col * bw + offset;
      const y = r * bh;
      const tone = ((r * 7 + col * 13) % 5) * 6;
      ctx.fillStyle = `rgb(${44 + tone}, ${26 + Math.floor(tone * 0.6)}, ${36 + Math.floor(tone * 0.7)})`;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);

      bctx.fillStyle = `rgb(${165 + tone * 2}, ${165 + tone * 2}, ${165 + tone * 2})`;
      bctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 2);

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 2);

  return { map, bumpMap };
}

/** Koyu ahşap parke zemin dokusu */
export function createCafeFloorTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#191015';
  ctx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const pw = 512 / planks;
  for (let i = 0; i < planks; i += 1) {
    const shade = (i % 3) * 7;
    ctx.fillStyle = `rgb(${36 + shade}, ${21 + Math.floor(shade * 0.7)}, ${20 + Math.floor(shade * 0.5)})`;
    ctx.fillRect(i * pw + 2, 0, pw - 4, 512);

    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i * pw, 0);
    ctx.lineTo(i * pw, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

/** Altın varaklı siyah kart arka yüzü (referans görseldeki ikonik siyah-altın kart stili) */
function drawCardBackCanvas(): HTMLCanvasElement {
  const w = 512;
  const h = 768;
  const [c, ctx] = createCanvas(w, h);

  // Koyu gece mavisi-obsidyen zemin
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#131829');
  bg.addColorStop(0.5, '#0b0e1a');
  bg.addColorStop(1, '#191426');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // İnce geometrik doku deseni
  ctx.strokeStyle = 'rgba(232, 188, 102, 0.08)';
  ctx.lineWidth = 1.5;
  for (let x = -h; x < w + h; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + h, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Çift altın varak çerçeve
  const goldGrad = ctx.createLinearGradient(0, 0, w, h);
  goldGrad.addColorStop(0, '#f7d67e');
  goldGrad.addColorStop(0.5, '#c98e32');
  goldGrad.addColorStop(1, '#fbe29c');

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 14;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  ctx.lineWidth = 3.5;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  // Köşe bezemeleri
  const corners = [
    [66, 66],
    [w - 66, 66],
    [66, h - 66],
    [w - 66, h - 66],
  ];
  ctx.fillStyle = goldGrad;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247, 214, 126, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Merkez madalyon
  ctx.save();
  ctx.translate(w / 2, h / 2);

  const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 140);
  halo.addColorStop(0, 'rgba(245, 184, 61, 0.28)');
  halo.addColorStop(1, 'rgba(245, 184, 61, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.stroke();

  // Çift blöf maskesi simgesi (altın çizim)
  // Sol gülen maske
  ctx.save();
  ctx.translate(-26, -6);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#0e1322';
  ctx.strokeStyle = '#f5cb6c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 36, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f5cb6c';
  ctx.beginPath();
  ctx.arc(-12, -8, 5, 0, Math.PI * 2);
  ctx.arc(12, -8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 8, 16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();

  // Sağ şüpheli/trajedi maskesi
  ctx.save();
  ctx.translate(28, 10);
  ctx.rotate(0.16);
  ctx.fillStyle = '#171124';
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 36, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(-12, -8, 5, 0, Math.PI * 2);
  ctx.arc(12, -8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 22, 14, 1.15 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Alt & Üst Reka Kahvehane damgası
  ctx.fillStyle = '#e7c16c';
  ctx.font = '700 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('REKA · KAHVEHANE', w / 2, 114);
  ctx.fillText('YALANCI MASA', w / 2, h - 92);

  return c;
}

/** Güneş / Ay / Yıldız özel çizimli yüksek çözünürlüklü 3D kart ön yüzü */
function drawCardFrontCanvas(type: LiarCardType): HTMLCanvasElement {
  const w = 512;
  const h = 768;
  const [c, ctx] = createCanvas(w, h);
  const meta = LIAR_CARD_META[type];

  // Kart türüne özgü derin lüks arka plan
  const bg = ctx.createRadialGradient(w / 2, h * 0.44, 30, w / 2, h / 2, h * 0.62);
  if (type === 'sun') {
    bg.addColorStop(0, '#3e2612');
    bg.addColorStop(0.55, '#1d1216');
    bg.addColorStop(1, '#0d0b14');
  } else if (type === 'moon') {
    bg.addColorStop(0, '#133245');
    bg.addColorStop(0.55, '#0e172c');
    bg.addColorStop(1, '#090c18');
  } else {
    bg.addColorStop(0, '#32184c');
    bg.addColorStop(0.55, '#18102d');
    bg.addColorStop(1, '#0b0917');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Zarif parıltı noktaları
  ctx.fillStyle = meta.secondaryHex;
  for (let i = 0; i < 42; i += 1) {
    const px = ((i * 97 + 41) % (w - 110)) + 55;
    const py = ((i * 151 + 73) % (h - 140)) + 70;
    const r = (i % 3) * 1.1 + 0.9;
    ctx.globalAlpha = 0.25 + (i % 4) * 0.14;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Varaklı dış çerçeve
  const frameGrad = ctx.createLinearGradient(0, 0, w, h);
  frameGrad.addColorStop(0, meta.secondaryHex);
  frameGrad.addColorStop(0.5, meta.accentHex);
  frameGrad.addColorStop(1, meta.secondaryHex);

  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.lineWidth = 3;
  ctx.strokeRect(46, 46, w - 92, h - 92);

  // Merkez göksel aura
  const cx = w / 2;
  const cy = h * 0.46;
  const glow = ctx.createRadialGradient(cx, cy, 18, cx, cy, 180);
  glow.addColorStop(0, meta.glowRgba);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 180, 0, Math.PI * 2);
  ctx.fill();

  // Dış göksel halka
  ctx.strokeStyle = meta.accentHex;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 168, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // ÖZEL ÇİZİM SEMBOLÜ
  ctx.save();
  ctx.translate(cx, cy);

  if (type === 'sun') {
    // 16 ışınlı kraliyet Güneşi
    for (let i = 0; i < 16; i += 1) {
      ctx.save();
      ctx.rotate((i / 16) * Math.PI * 2);
      const isMajor = i % 2 === 0;
      ctx.fillStyle = isMajor ? '#fbbf24' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, isMajor ? -142 : -114);
      ctx.lineTo(isMajor ? 16 : 10, -72);
      ctx.lineTo(isMajor ? -16 : -10, -72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const sunGrad = ctx.createRadialGradient(-18, -18, 8, 0, 0, 74);
    sunGrad.addColorStop(0, '#fffbeb');
    sunGrad.addColorStop(0.55, '#fbbf24');
    sunGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 5;
    ctx.stroke();
    // İç güneş oyma halkası
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'moon') {
    // Parlayan gümüş-turkuaz Hilal Ay + küçük eşlikçi yıldızlar
    ctx.save();
    const moonGrad = ctx.createLinearGradient(-85, -90, 85, 95);
    moonGrad.addColorStop(0, '#ecfeff');
    moonGrad.addColorStop(0.5, '#67e8f9');
    moonGrad.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = moonGrad;

    // Hilal şekli (arc + kesişim)
    ctx.beginPath();
    ctx.arc(-10, 0, 102, 0.28 * Math.PI, 1.72 * Math.PI, false);
    ctx.arc(36, -6, 82, 1.58 * Math.PI, 0.42 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cffafe';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Eşlikçi 4 uçlu parıltı yıldızları
    const drawMiniSpark = (sx: number, sy: number, r: number) => {
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        const rad = k % 2 === 0 ? r : r * 0.32;
        const px = sx + Math.cos(a) * rad;
        const py = sy + Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawMiniSpark(52, -36, 24);
    drawMiniSpark(76, 18, 15);
    drawMiniSpark(36, 42, 12);
    ctx.restore();
  } else {
    // 8 köşeli görkemli kozmik Yıldız
    const starGrad = ctx.createRadialGradient(0, -14, 12, 0, 0, 132);
    starGrad.addColorStop(0, '#ffffff');
    starGrad.addColorStop(0.35, '#f0abfc');
    starGrad.addColorStop(0.75, '#a855f7');
    starGrad.addColorStop(1, '#6b21a8');

    // Arka ikincil çapraz ışınlar
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 4 === 0 ? 142 : i % 2 === 0 ? 96 : 38;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.strokeStyle = '#fae8ff';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Merkez kristal mücevher
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Köşe mini semboller
  ctx.fillStyle = meta.secondaryHex;
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.emoji, 90, 96);
  ctx.fillText(meta.emoji, w - 90, h - 96);

  // Alt etiket bandı
  ctx.fillStyle = 'rgba(9, 11, 22, 0.84)';
  ctx.beginPath();
  ctx.roundRect(78, h - 168, w - 156, 74, 20);
  ctx.fill();
  ctx.strokeStyle = meta.accentHex;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = meta.secondaryHex;
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.upperLabel, w / 2, h - 131);

  return c;
}

export function createCardTextures(): {
  back: THREE.CanvasTexture;
  faces: Record<LiarCardType, THREE.CanvasTexture>;
} {
  const backCanvas = drawCardBackCanvas();
  const back = new THREE.CanvasTexture(backCanvas);
  back.colorSpace = THREE.SRGBColorSpace;
  back.anisotropy = 8;

  const faces = {} as Record<LiarCardType, THREE.CanvasTexture>;
  (['sun', 'moon', 'star'] as const).forEach((t) => {
    const fc = drawCardFrontCanvas(t);
    const tex = new THREE.CanvasTexture(fc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    faces[t] = tex;
  });

  return { back, faces };
}

/** HUD'daki alt yelpaze kartları için aynı yüksek kaliteli çizimi Data URL olarak önbellekler */
export function getCardFaceDataUrl(type: LiarCardType): string {
  const key = `face-${type}`;
  const cached = cardDataUrlCache.get(key);
  if (cached) return cached;
  const url = drawCardFrontCanvas(type).toDataURL('image/png');
  cardDataUrlCache.set(key, url);
  return url;
}

export function getCardBackDataUrl(): string {
  const key = 'back';
  const cached = cardDataUrlCache.get(key);
  if (cached) return cached;
  const url = drawCardBackCanvas().toDataURL('image/png');
  cardDataUrlCache.set(key, url);
  return url;
}

/** Masa ortasındaki parlayan neon blöf madalyonu dokusu */
export function createCenterMedallionTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = createCanvas(size, size);

  const bg = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.48);
  bg.addColorStop(0, '#3a1444');
  bg.addColorStop(0.55, '#190b28');
  bg.addColorStop(1, '#090712');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#f472b6';
  ctx.shadowColor = '#ec4899';
  ctx.shadowBlur = 24;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Çift neon maske
  ctx.save();
  ctx.translate(size / 2, size / 2);

  // Sol magenta maske
  ctx.save();
  ctx.translate(-56, -12);
  ctx.rotate(-0.18);
  ctx.strokeStyle = '#f472b6';
  ctx.shadowColor = '#ec4899';
  ctx.shadowBlur = 22;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-18, -14, 7, 0, Math.PI * 2);
  ctx.arc(18, -14, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 14, 24, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();
  ctx.restore();

  // Sağ cyan maske
  ctx.save();
  ctx.translate(56, 14);
  ctx.rotate(0.18);
  ctx.strokeStyle = '#38bdf8';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 22;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(0, 0, 56, 72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-18, -14, 7, 0, Math.PI * 2);
  ctx.arc(18, -14, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 32, 22, 1.15 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Arka duvardaki ikonik neon çift maske tabelası dokusu */
export function createNeonWallSignTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Arka yumuşak neon hale
  const halo = ctx.createRadialGradient(256, 256, 24, 256, 256, 240);
  halo.addColorStop(0, 'rgba(236, 72, 153, 0.32)');
  halo.addColorStop(0.55, 'rgba(56, 189, 248, 0.16)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);

  // Dış neon çerçeve
  ctx.strokeStyle = '#c084fc';
  ctx.shadowColor = '#a855f7';
  ctx.shadowBlur = 26;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(52, 52, 408, 408, 44);
  ctx.stroke();

  // Sol pembe gülen maske
  ctx.save();
  ctx.translate(186, 232);
  ctx.rotate(-0.15);
  ctx.strokeStyle = '#f472b6';
  ctx.shadowColor = '#ec4899';
  ctx.shadowBlur = 28;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-66, -74);
  ctx.quadraticCurveTo(0, -96, 66, -74);
  ctx.quadraticCurveTo(78, 30, 0, 92);
  ctx.quadraticCurveTo(-78, 30, -66, -74);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-24, -18, 12, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(24, -18, 12, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 14, 30, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  ctx.restore();

  // Sağ turkuaz üzgün/blöf maske
  ctx.save();
  ctx.translate(324, 268);
  ctx.rotate(0.15);
  ctx.strokeStyle = '#38bdf8';
  ctx.shadowColor = '#06b6d4';
  ctx.shadowBlur = 28;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-64, -72);
  ctx.quadraticCurveTo(0, -94, 64, -72);
  ctx.quadraticCurveTo(74, 28, 0, 88);
  ctx.quadraticCurveTo(-74, 28, -64, -72);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-36, -24);
  ctx.lineTo(-12, -12);
  ctx.moveTo(36, -24);
  ctx.lineTo(12, -12);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 44, 26, 1.15 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Bomba ön panel yüksek detaylı fırçalanmış metal + uyarı şeridi dokusu */
export function createBombFaceplateTexture(): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 256);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#9f1239');
  grad.addColorStop(0.5, '#be123c');
  grad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Metalik fırça çizgileri
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Alt siyah-sarı tehlike şeridi
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 212, 512, 44);
  ctx.fillStyle = '#eab308';
  for (let x = -40; x < 560; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x + 22, 256);
    ctx.lineTo(x + 42, 212);
    ctx.lineTo(x + 20, 212);
    ctx.closePath();
    ctx.fill();
  }

  // Dijital ekran yuvası
  ctx.fillStyle = '#090d14';
  ctx.beginPath();
  ctx.roundRect(142, 34, 228, 108, 14);
  ctx.fill();
  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#22c55e';
  ctx.font = '700 32px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ARMED', 256, 82);
  ctx.fillStyle = '#fca5a5';
  ctx.font = '700 22px monospace';
  ctx.fillText('REKA-C4', 256, 122);

  // Perçin vidaları
  const bolts = [
    [28, 28],
    [484, 28],
    [28, 186],
    [484, 186],
  ];
  for (const [bx, by] of bolts) {
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.arc(bx, by, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#71717a';
    ctx.beginPath();
    ctx.arc(bx - 2, by - 2, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Oyuncu üstü 3D cam isim/avatar/kart-sayısı/mikrofon etiketi (referans görsel stili!)
 * Reka profil fotoğrafını CORS güvenli biçimde yükleyip çizer.
 */
export function drawPlayerOverheadBadge(
  canvas: HTMLCanvasElement,
  player: LiarCafeScenePlayer,
  opts: { isTurn: boolean; isPunished: boolean; onImageLoaded?: () => void }
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 1) Üstte emote veya konuşma balonu (varsa)
  if (player.emoteEmoji || player.speechBubble) {
    ctx.save();
    if (player.speechBubble) {
      const txt = player.speechBubble.slice(0, 26);
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      const tw = Math.min(w - 40, Math.max(120, ctx.measureText(txt).width + 44));
      const bx = (w - tw) / 2;
      ctx.fillStyle = 'rgba(17, 13, 30, 0.94)';
      ctx.strokeStyle = '#f5b83d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(bx, 6, tw, 48, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, w / 2, 31, tw - 24);
    } else if (player.emoteEmoji) {
      ctx.fillStyle = 'rgba(18, 15, 34, 0.94)';
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(w / 2, 34, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(player.emoteEmoji, w / 2, 36);
    }
    ctx.restore();
  } else if (opts.isTurn && player.isAlive) {
    // Sıra tacı (referans görseldeki altın taç rozeti)
    ctx.save();
    ctx.fillStyle = 'rgba(24, 17, 10, 0.92)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, 42, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👑', w / 2, 43);
    ctx.restore();
  }

  // 2) Ana cam kapsül
  const boxX = 24;
  const boxY = 74;
  const boxW = w - 48;
  const boxH = 104;

  ctx.save();
  ctx.fillStyle = !player.isAlive
    ? 'rgba(28, 14, 22, 0.85)'
    : opts.isPunished
      ? 'rgba(58, 12, 24, 0.92)'
      : 'rgba(15, 16, 30, 0.88)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 52);
  ctx.fill();

  ctx.strokeStyle = !player.isAlive
    ? 'rgba(239, 68, 68, 0.5)'
    : opts.isPunished
      ? '#f43f5e'
      : opts.isTurn
        ? '#fbbf24'
        : player.isSpeaking
          ? '#34d399'
          : 'rgba(186, 214, 245, 0.42)';
  ctx.lineWidth = opts.isTurn || opts.isPunished ? 4.5 : 3;
  ctx.stroke();
  ctx.restore();

  // 3) Sol dairesel Reka Profil Avatarı
  const avX = boxX + 52;
  const avY = boxY + boxH / 2;
  const avR = 38;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, avR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  const avGrad = ctx.createLinearGradient(avX - avR, avY - avR, avX + avR, avY + avR);
  avGrad.addColorStop(0, '#5b21b6');
  avGrad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = avGrad;
  ctx.fillRect(avX - avR, avY - avR, avR * 2, avR * 2);

  let drewPhoto = false;
  if (player.avatarUrl) {
    const cached = avatarImageCache.get(player.avatarUrl);
    if (cached && cached !== 'error' && cached.complete && cached.naturalWidth > 0) {
      ctx.drawImage(cached, avX - avR, avY - avR, avR * 2, avR * 2);
      drewPhoto = true;
    } else if (!cached) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      avatarImageCache.set(player.avatarUrl, img);
      img.onload = () => {
        opts.onImageLoaded?.();
      };
      img.onerror = () => {
        avatarImageCache.set(player.avatarUrl!, 'error');
      };
      img.src = player.avatarUrl;
    }
  }

  if (!drewPhoto) {
    const initials = (player.displayName || player.username || 'R')
      .trim()
      .slice(0, 2)
      .toUpperCase();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, avX, avY + 1);
  }
  ctx.restore();

  // Avatar halkası
  ctx.strokeStyle = opts.isTurn ? '#fde047' : player.isSpeaking ? '#34d399' : '#e2e8f0';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(avX, avY, avR, 0, Math.PI * 2);
  ctx.stroke();

  // 4) İsim + Mikrofon göstergesi
  const textX = boxX + 104;
  ctx.fillStyle = player.isAlive ? '#f8fafc' : '#fca5a5';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(player.displayName.slice(0, 12), textX, boxY + 34, boxW - 180);

  // Mikrofon / konuşma simgesi (sağ üst)
  ctx.font = '24px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    !player.isAlive ? '💀' : player.isSpeaking ? '🎙️' : player.micActive ? '🎤' : '🔇',
    boxX + boxW - 22,
    boxY + 34
  );

  // 5) Kart sayısı noktaları (referans görseldeki parlayan turkuaz noktalar!) + Bomba kablo riski
  if (player.isAlive) {
    const maxDots = 5;
    for (let i = 0; i < maxDots; i += 1) {
      const dx = textX + 10 + i * 24;
      const dy = boxY + 72;
      const filled = i < player.cardCount;
      ctx.beginPath();
      ctx.arc(dx, dy, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = filled ? '#2dd4bf' : 'rgba(148, 163, 184, 0.25)';
      ctx.fill();
      ctx.strokeStyle = filled ? '#ccfbf1' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Sağ alt bomba risk etiketi
    const riskColor =
      player.bombWiresLeft === 1
        ? '#fb7185'
        : player.bombWiresLeft === 2
          ? '#fbbf24'
          : '#4ade80';
    ctx.fillStyle = riskColor;
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`💣 ${player.bombWiresLeft}/3`, boxX + boxW - 22, boxY + 72);
  } else {
    ctx.fillStyle = '#f87171';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ELENDİ', textX, boxY + 72);
  }
}
