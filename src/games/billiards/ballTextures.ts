import * as THREE from 'three';

const BALL_BASE_COLORS: Record<number, string> = {
  1: '#f4c430', // Sarı
  2: '#1f5bbf', // Mavi
  3: '#d62828', // Kırmızı
  4: '#5b2a86', // Mor
  5: '#ea6a1f', // Turuncu
  6: '#177e4b', // Yeşil
  7: '#7d1b29', // Bordo
  8: '#14171c', // Siyah 8-Top
  9: '#f4c430',
  10: '#1f5bbf',
  11: '#d62828',
  12: '#5b2a86',
  13: '#ea6a1f',
  14: '#177e4b',
  15: '#7d1b29',
};

export function getBallHexColor(ballId: number): string {
  if (ballId === 0) return '#f6f3eb';
  return BALL_BASE_COLORS[ballId] || '#5f6d78';
}

export function createBallTexture(ballId: number): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const ivory = '#f7f4ec';

  if (ballId === 0) {
    // Beyaz top: dönüş (falso) görünürlüğü için profesyonel 6 kırmızı referans noktası
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#d62828';
    const spots: Array<[number, number]> = [
      [width * 0.25, height * 0.5],
      [width * 0.75, height * 0.5],
      [width * 0.5, height * 0.2],
      [width * 0.5, height * 0.8],
    ];
    for (const [sx, sy] of spots) {
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const color = getBallHexColor(ballId);
    const isStripe = ballId >= 9 && ballId <= 15;

    if (isStripe) {
      ctx.fillStyle = ivory;
      ctx.fillRect(0, 0, width, height);

      // Ekvatoral canlı çizgi bandı
      ctx.fillStyle = color;
      ctx.fillRect(0, height * 0.24, width, height * 0.52);

      // İnce kenar konturu
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, height * 0.24, width, 3);
      ctx.fillRect(0, height * 0.76 - 3, width, 3);
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
    }

    // İki karşı yüzde beyaz numara madalyonu (kürede her açıdan net okunur)
    const centers = [width * 0.25, width * 0.75];
    for (const cx of centers) {
      const cy = height * 0.5;
      ctx.fillStyle = '#fcfaf4';
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(20, 23, 28, 0.22)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#15191f';
      ctx.font = '800 34px "Inter", system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(ballId), cx, cy + 1);

      if (ballId === 6 || ballId === 9) {
        ctx.fillRect(cx - 10, cy + 18, 20, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFeltTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Turnuva yeşili keçe tabanı + tavan lambası sıcak orta parlaması
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.62);
  grad.addColorStop(0, '#1f8a57');
  grad.addColorStop(0.55, '#176e45');
  grad.addColorStop(1, '#0f5032');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // İnce çuha dokuma deseni
  ctx.fillStyle = 'rgba(255,255,255,0.022)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.028)';
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }

  // Break çizgisi (Head string: sol çeyrek x = 0.25)
  ctx.strokeStyle = 'rgba(244, 248, 250, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, 10);
  ctx.lineTo(w * 0.25, h - 10);
  ctx.stroke();

  // Başlangıç (head spot) ve üçgen tepe (foot spot) noktaları
  ctx.fillStyle = 'rgba(244, 248, 250, 0.42)';
  ctx.beginPath();
  ctx.arc(w * 0.25, h * 0.5, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(w * 0.75, h * 0.5, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // İnce kenar gölge vinyeti (bant altı derinliği)
  const edgeTop = ctx.createLinearGradient(0, 0, 0, 26);
  edgeTop.addColorStop(0, 'rgba(0, 18, 10, 0.45)');
  edgeTop.addColorStop(1, 'rgba(0, 18, 10, 0)');
  ctx.fillStyle = edgeTop;
  ctx.fillRect(0, 0, w, 26);

  const edgeBot = ctx.createLinearGradient(0, h - 26, 0, h);
  edgeBot.addColorStop(0, 'rgba(0, 18, 10, 0)');
  edgeBot.addColorStop(1, 'rgba(0, 18, 10, 0.45)');
  ctx.fillStyle = edgeBot;
  ctx.fillRect(0, h - 26, w, 26);

  const edgeLeft = ctx.createLinearGradient(0, 0, 26, 0);
  edgeLeft.addColorStop(0, 'rgba(0, 18, 10, 0.45)');
  edgeLeft.addColorStop(1, 'rgba(0, 18, 10, 0)');
  ctx.fillStyle = edgeLeft;
  ctx.fillRect(0, 0, 26, h);

  const edgeRight = ctx.createLinearGradient(w - 26, 0, w, 0);
  edgeRight.addColorStop(0, 'rgba(0, 18, 10, 0)');
  edgeRight.addColorStop(1, 'rgba(0, 18, 10, 0.45)');
  ctx.fillStyle = edgeRight;
  ctx.fillRect(w - 26, 0, 26, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#5a321c');
  grad.addColorStop(0.45, '#462514');
  grad.addColorStop(1, '#361b0e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sıcak maun / ceviz damarları
  for (let i = 0; i < 60; i += 1) {
    const y = (i / 60) * h;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(20, 8, 3, 0.24)' : 'rgba(138, 86, 48, 0.14)';
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      w * 0.33,
      y + Math.sin(i * 0.7) * 7,
      w * 0.66,
      y - Math.cos(i * 0.5) * 7,
      w,
      y + Math.sin(i * 0.9) * 4
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createBallShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(3, 18, 10, 0.64)');
  grad.addColorStop(0.55, 'rgba(3, 18, 10, 0.26)');
  grad.addColorStop(1, 'rgba(3, 18, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
