import type {
  WhoAmICharacter,
  WhoAmIEyeColor,
  WhoAmIHairColor,
  WhoAmIOutfitColor,
} from './types';

const HAIR_HEX: Record<WhoAmIHairColor, string> = {
  black: '#1a1b24',
  brown: '#5c3824',
  blonde: '#e3b959',
  red: '#b94127',
  white: '#e5e7eb',
  blue: '#2563eb',
  purple: '#7c3aed',
  pink: '#ec4899',
  green: '#16a34a',
};

const EYE_HEX: Record<WhoAmIEyeColor, string> = {
  brown: '#4a2e1d',
  blue: '#2563eb',
  green: '#15803d',
  amber: '#b45309',
};

const OUTFIT_HEX: Record<WhoAmIOutfitColor, { dark: string; light: string }> = {
  red: { dark: '#991b1b', light: '#ef4444' },
  blue: { dark: '#1e40af', light: '#60a5fa' },
  green: { dark: '#166534', light: '#4ade80' },
  yellow: { dark: '#ca8a04', light: '#fde047' },
  purple: { dark: '#5b21b6', light: '#a78bfa' },
  navy: { dark: '#172554', light: '#334155' },
  white: { dark: '#cbd5e1', light: '#f8fafc' },
  black: { dark: '#111827', light: '#374151' },
  brown: { dark: '#5c3a21', light: '#a16207' },
  orange: { dark: '#c2410c', light: '#fb923c' },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Her karakterin 60 soruluk tüm özelliklerini görsel olarak net biçimde yansıtan stilize portre çizer.
 */
export function drawCharacterPortrait(
  ctx: CanvasRenderingContext2D,
  ch: WhoAmICharacter,
  w: number,
  h: number
): void {
  const t = ch.traits;
  const hairCol = HAIR_HEX[t.hairColor];
  const outfitCol = OUTFIT_HEX[t.outfitColor][t.outfitTone];
  const cx = w * 0.5;
  const cy = h * 0.44;
  const s = Math.min(w, h) / 160; // ölçek çarpanı

  ctx.save();

  // 1. Kart arka planı (kırık beyaz / pastel tema tonu + yumuşak ışık)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#fdfbf7');
  bgGrad.addColorStop(0.55, ch.bgColor);
  bgGrad.addColorStop(1, '#d9d4e8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // İç altın/krem çerçeve
  ctx.strokeStyle = 'rgba(139, 108, 66, 0.42)';
  ctx.lineWidth = Math.max(2, 3 * s);
  drawRoundedRect(ctx, 4 * s, 4 * s, w - 8 * s, h - 8 * s, 10 * s);
  ctx.stroke();

  // 2. Arka saç katmanı (uzun / orta / atkuyruğu / topuz / kapüşon)
  if (t.headwear === 'hood') {
    ctx.fillStyle = outfitCol;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4 * s, 46 * s, 54 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (t.hairLength !== 'bald') {
    ctx.fillStyle = hairCol;
    if (t.hairStyle === 'bun') {
      ctx.beginPath();
      ctx.arc(cx, cy - 42 * s, 16 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.hairStyle === 'ponytail') {
      ctx.beginPath();
      ctx.ellipse(cx + 34 * s, cy + 10 * s, 14 * s, 30 * s, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    if (t.hairLength === 'long') {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16 * s, 40 * s, 48 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.hairLength === 'medium') {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4 * s, 37 * s, 38 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Omuzlar & Kıyafet
  const shoulderY = h * 0.72;
  ctx.fillStyle = outfitCol;
  ctx.beginPath();
  ctx.ellipse(cx, shoulderY + 26 * s, 54 * s, 38 * s, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(cx + 54 * s, h);
  ctx.lineTo(cx - 54 * s, h);
  ctx.closePath();
  ctx.fill();

  // Kıyafet tipine göre net görsel detaylar
  if (t.outfitType === 'medical') {
    // Beyaz önlük + turkuaz sağlık işareti
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 46 * s, h);
    ctx.lineTo(cx - 34 * s, shoulderY - 4 * s);
    ctx.lineTo(cx - 8 * s, shoulderY + 28 * s);
    ctx.lineTo(cx + 8 * s, shoulderY + 28 * s);
    ctx.lineTo(cx + 34 * s, shoulderY - 4 * s);
    ctx.lineTo(cx + 46 * s, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0d9488';
    ctx.fillRect(cx + 15 * s, shoulderY + 12 * s, 12 * s, 4 * s);
    ctx.fillRect(cx + 19 * s, shoulderY + 8 * s, 4 * s, 12 * s);
  } else if (t.outfitType === 'jacket' || t.outfitType === 'formal') {
    // Yaka + gömlek / kravat
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 14 * s, shoulderY - 6 * s);
    ctx.lineTo(cx + 14 * s, shoulderY - 6 * s);
    ctx.lineTo(cx, shoulderY + 26 * s);
    ctx.closePath();
    ctx.fill();
    if (t.outfitType === 'formal') {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(cx - 4 * s, shoulderY + 2 * s);
      ctx.lineTo(cx + 4 * s, shoulderY + 2 * s);
      ctx.lineTo(cx + 6 * s, shoulderY + 26 * s);
      ctx.lineTo(cx - 6 * s, shoulderY + 26 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (t.outfitType === 'hoodie') {
    // Kapüşon ipleri
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(cx - 10 * s, shoulderY + 2 * s);
    ctx.lineTo(cx - 12 * s, shoulderY + 26 * s);
    ctx.moveTo(cx + 10 * s, shoulderY + 2 * s);
    ctx.lineTo(cx + 12 * s, shoulderY + 26 * s);
    ctx.stroke();
  } else if (t.outfitType === 'sport') {
    // Forma çizgileri
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(cx - 34 * s, shoulderY + 8 * s, 8 * s, 30 * s);
    ctx.fillRect(cx + 26 * s, shoulderY + 8 * s, 8 * s, 30 * s);
  } else if (t.outfitType === 'uniform' || t.outfitType === 'student') {
    // Yaka şeridi & rozet
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(cx - 18 * s, shoulderY - 2 * s);
    ctx.lineTo(cx, shoulderY + 18 * s);
    ctx.lineTo(cx + 18 * s, shoulderY - 2 * s);
    ctx.stroke();
  } else if (t.outfitType === 'fantasy') {
    // Pelerin tokası
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx, shoulderY + 8 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Boyun & Boyun Aksesuarı (atkı / kolye)
  ctx.fillStyle = t.skinTone;
  ctx.fillRect(cx - 10 * s, cy + 25 * s, 20 * s, 22 * s);

  if (t.hasNeckAccessory) {
    if (t.outfitType === 'winter') {
      ctx.fillStyle = '#e11d48';
      drawRoundedRect(ctx, cx - 22 * s, shoulderY - 8 * s, 44 * s, 14 * s, 6 * s);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.arc(cx, shoulderY - 4 * s, 14 * s, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, shoulderY + 10 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Kulaklar, Küpeler ve Kulaklık
  const headScale = t.ageGroup === 'child' ? 0.9 : 1;
  const rx = (t.faceShape === 'round' ? 32 : t.faceShape === 'angular' ? 28 : 30) * s * headScale;
  const ry = (t.faceShape === 'round' ? 32 : 35) * s * headScale;

  ctx.fillStyle = t.skinTone;
  ctx.beginPath();
  ctx.ellipse(cx - rx, cy + 2 * s, 6 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + rx, cy + 2 * s, 6 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (t.hasEarrings) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(cx - rx - 1 * s, cy + 12 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.arc(cx + rx + 1 * s, cy + 12 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (t.hasHeadphones) {
    ctx.strokeStyle = '#312e81';
    ctx.lineWidth = 5.5 * s;
    ctx.beginPath();
    ctx.arc(cx, cy - 2 * s, rx + 7 * s, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#6366f1';
    drawRoundedRect(ctx, cx - rx - 11 * s, cy - 10 * s, 10 * s, 22 * s, 5 * s);
    ctx.fill();
    drawRoundedRect(ctx, cx + rx + 1 * s, cy - 10 * s, 10 * s, 22 * s, 5 * s);
    ctx.fill();
  }

  // 6. Kafa / Yüz
  ctx.fillStyle = t.skinTone;
  ctx.beginPath();
  if (t.faceShape === 'angular') {
    ctx.ellipse(cx, cy - 2 * s, rx, ry * 0.94, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.85, cy + 8 * s);
    ctx.lineTo(cx - rx * 0.45, cy + ry);
    ctx.lineTo(cx + rx * 0.45, cy + ry);
    ctx.lineTo(cx + rx * 0.85, cy + 8 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Yaşlı kırışıklık detayları
  if (t.ageGroup === 'elder') {
    ctx.strokeStyle = 'rgba(100, 68, 48, 0.35)';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(cx - 12 * s, cy - 17 * s);
    ctx.lineTo(cx + 12 * s, cy - 17 * s);
    ctx.moveTo(cx - 9 * s, cy - 13 * s);
    ctx.lineTo(cx + 9 * s, cy - 13 * s);
    ctx.stroke();
  }

  // Yanak allığı & çil
  if (t.hasRosyCheeks || t.hasMakeup) {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx - 16 * s, cy + 9 * s, 7 * s, 4.5 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 16 * s, cy + 9 * s, 7 * s, 4.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (t.hasFrecklesOrMark) {
    ctx.fillStyle = '#9a5b38';
    for (const [fx, fy] of [
      [-15, 5],
      [-11, 8],
      [-18, 9],
      [15, 5],
      [11, 8],
      [18, 9],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + fx * s, cy + fy * s, 1.35 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 7. Kaşlar & Gözler
  const eyeY = cy - 2 * s;
  const eyeDx = 12 * s;
  ctx.strokeStyle = t.hairLength === 'bald' ? '#3f3f46' : hairCol;
  ctx.lineWidth = 2.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - eyeDx - 6 * s, eyeY - 9 * s);
  ctx.lineTo(cx - eyeDx + 5 * s, eyeY - (t.expression === 'serious' ? 7 : 10) * s);
  ctx.moveTo(cx + eyeDx - 5 * s, eyeY - (t.expression === 'serious' ? 7 : 10) * s);
  ctx.lineTo(cx + eyeDx + 6 * s, eyeY - 9 * s);
  ctx.stroke();

  const eyeR = (t.ageGroup === 'child' ? 5.6 : 4.8) * s;
  const drawOpenEye = (ex: number) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeR * 1.15, eyeR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = EYE_HEX[t.eyeColor];
    ctx.beginPath();
    ctx.arc(ex, eyeY, eyeR * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, eyeY, eyeR * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.4 * s, eyeY - 1.5 * s, 1.4 * s, 0, Math.PI * 2);
    ctx.fill();
    if (t.hasMakeup) {
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR * 1.1, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  };

  drawOpenEye(cx - eyeDx);
  if (t.expression === 'wink') {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.arc(cx + eyeDx, eyeY + 1 * s, 5 * s, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    drawOpenEye(cx + eyeDx);
  }

  // Burun
  ctx.strokeStyle = 'rgba(110, 72, 50, 0.45)';
  ctx.lineWidth = 1.8 * s;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 2 * s);
  ctx.quadraticCurveTo(cx + 3 * s, cy + 8 * s, cx - 1 * s, cy + 10 * s);
  ctx.stroke();

  // 8. Sakal, Bıyık, Ağız & Yüz Maskesi
  if (t.hasBeard) {
    ctx.fillStyle = hairCol;
    ctx.beginPath();
    ctx.arc(cx, cy + 12 * s, rx * 0.88, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.quadraticCurveTo(cx, cy + ry + 10 * s, cx - rx * 0.82, cy + 16 * s);
    ctx.fill();
  }

  if (t.hasMustache) {
    ctx.fillStyle = hairCol;
    ctx.beginPath();
    ctx.ellipse(cx - 6 * s, cy + 14 * s, 8 * s, 3.6 * s, -0.15, 0, Math.PI * 2);
    ctx.ellipse(cx + 6 * s, cy + 14 * s, 8 * s, 3.6 * s, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ağız ifadesi
  const mouthY = cy + 19 * s;
  ctx.strokeStyle = t.hasMakeup ? '#db2777' : '#7f3330';
  ctx.lineWidth = (t.hasMakeup ? 3 : 2.3) * s;
  if (t.expression === 'smile' || t.expression === 'wink') {
    ctx.beginPath();
    ctx.arc(cx, mouthY - 3 * s, 8 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (t.expression === 'surprised') {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 1 * s, 4.2 * s, 5.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 7 * s, mouthY + 1 * s);
    ctx.lineTo(cx + 7 * s, mouthY + 1 * s);
    ctx.stroke();
  }

  if (t.hasFaceCover) {
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, cx - 22 * s, cy + 9 * s, 44 * s, 21 * s, 8 * s);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();
  }

  // 9. Gözlük & Güneş Gözlüğü
  if (t.eyewear === 'glasses') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6 * s;
    ctx.fillStyle = 'rgba(219, 234, 254, 0.28)';
    ctx.beginPath();
    ctx.arc(cx - eyeDx, eyeY, 9.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + eyeDx, eyeY, 9.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - eyeDx + 9.5 * s, eyeY);
    ctx.lineTo(cx + eyeDx - 9.5 * s, eyeY);
    ctx.stroke();
  } else if (t.eyewear === 'sunglasses') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2 * s;
    drawRoundedRect(ctx, cx - eyeDx - 11 * s, eyeY - 7.5 * s, 21 * s, 14 * s, 4 * s);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, cx + eyeDx - 10 * s, eyeY - 7.5 * s, 21 * s, 14 * s, 4 * s);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 2 * s, eyeY - 2 * s);
    ctx.lineTo(cx + 2 * s, eyeY - 2 * s);
    ctx.stroke();
    // Parlama çizgisi
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(cx - eyeDx - 6 * s, eyeY + 3 * s);
    ctx.lineTo(cx - eyeDx + 1 * s, eyeY - 4 * s);
    ctx.moveTo(cx + eyeDx - 5 * s, eyeY + 3 * s);
    ctx.lineTo(cx + eyeDx + 2 * s, eyeY - 4 * s);
    ctx.stroke();
  }

  // 10. Ön Saç Stili & Renkli Tutam
  if (t.hairLength !== 'bald') {
    ctx.fillStyle = hairCol;
    if (t.hairStyle === 'curly') {
      for (let i = -3; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.arc(cx + i * 9 * s, cy - ry + 6 * s + Math.abs(i) * 2.4 * s, 10.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (t.hairStyle === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(cx - rx, cy - 10 * s);
      ctx.lineTo(cx - 22 * s, cy - ry - 12 * s);
      ctx.lineTo(cx - 8 * s, cy - ry + 2 * s);
      ctx.lineTo(cx, cy - ry - 15 * s);
      ctx.lineTo(cx + 10 * s, cy - ry + 2 * s);
      ctx.lineTo(cx + 24 * s, cy - ry - 10 * s);
      ctx.lineTo(cx + rx, cy - 10 * s);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(cx, cy - ry * 0.68, rx * 1.06, 17 * s, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(cx + rx * 1.02, cy - 6 * s);
      ctx.quadraticCurveTo(cx, cy - 22 * s, cx - rx * 1.02, cy - 6 * s);
      ctx.closePath();
      ctx.fill();
    }

    if (t.hasHairHighlight) {
      ctx.fillStyle = t.hairColor === 'pink' ? '#38bdf8' : '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(cx + 12 * s, cy - ry * 0.72, 9 * s, 4.5 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 11. Başlık / Şapka / Bere / Taç / Toka
  if (t.headwear === 'hat') {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry + 3 * s, 42 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawRoundedRect(ctx, cx - 24 * s, cy - ry - 20 * s, 48 * s, 24 * s, 8 * s);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx - 24 * s, cy - ry - 2 * s, 48 * s, 5 * s);
  } else if (t.headwear === 'cap') {
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(cx, cy - ry + 7 * s, 31 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.ellipse(cx + 8 * s, cy - ry + 7 * s, 32 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.headwear === 'beanie') {
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath();
    ctx.arc(cx, cy - ry + 9 * s, 32 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b21b6';
    drawRoundedRect(ctx, cx - 32 * s, cy - ry + 2 * s, 64 * s, 11 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = '#e9d5ff';
    ctx.beginPath();
    ctx.arc(cx, cy - ry - 24 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.headwear === 'crown') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(cx - 20 * s, cy - ry + 2 * s);
    ctx.lineTo(cx - 22 * s, cy - ry - 16 * s);
    ctx.lineTo(cx - 9 * s, cy - ry - 5 * s);
    ctx.lineTo(cx, cy - ry - 20 * s);
    ctx.lineTo(cx + 9 * s, cy - ry - 5 * s);
    ctx.lineTo(cx + 22 * s, cy - ry - 16 * s);
    ctx.lineTo(cx + 20 * s, cy - ry + 2 * s);
    ctx.closePath();
    ctx.fill();
  } else if (t.headwear === 'headband') {
    ctx.fillStyle = '#ef4444';
    drawRoundedRect(ctx, cx - rx, cy - ry + 9 * s, rx * 2, 7.5 * s, 3 * s);
    ctx.fill();
  }

  if (t.hasHairAccessory) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx - 19 * s, cy - ry + 11 * s, 5.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 12. Alt isim şeridi (#17 Efe)
  const labelH = Math.max(22, Math.round(h * 0.175));
  ctx.fillStyle = 'rgba(20, 17, 40, 0.86)';
  ctx.fillRect(0, h - labelH, w, labelH);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.max(12, Math.round(labelH * 0.56))}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${ch.id}. ${ch.name}`, w / 2, h - labelH / 2 + 0.5, w - 10);

  ctx.restore();
}

const PORTRAIT_DATAURL_CACHE = new Map<string, string>();

export function getCharacterPortraitDataUrl(ch: WhoAmICharacter): string {
  const key = `${ch.boardId}-${ch.id}`;
  const cached = PORTRAIT_DATAURL_CACHE.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawCharacterPortrait(ctx, ch, canvas.width, canvas.height);
  }
  const url = canvas.toDataURL('image/png');
  PORTRAIT_DATAURL_CACHE.set(key, url);
  return url;
}

/**
 * Kapatılan 3D kartın arka yüzü (mor-lacivert zemin, altın çerçeve ve belirgin X + REKA sembolü)
 */
export function createCardBackCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 196;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 160, 196);
    grad.addColorStop(0, '#3b2b63');
    grad.addColorStop(0.5, '#251c45');
    grad.addColorStop(1, '#181230');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 160, 196);

    ctx.strokeStyle = '#d4af63';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, 8, 8, 144, 180, 14);
    ctx.stroke();

    // Büyük X sembolü
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 54);
    ctx.lineTo(114, 128);
    ctx.moveTo(114, 54);
    ctx.lineTo(46, 128);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 212, 255, 0.72)';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('REKA', 80, 164);
  }
  return canvas;
}

/**
 * Ön ortadaki gizli karakter yuvası (?) kartı
 */
export function createSecretSlotCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 196;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 196);
    grad.addColorStop(0, '#4c2c7a');
    grad.addColorStop(1, '#1e163b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 160, 196);

    ctx.strokeStyle = '#f2c97d';
    ctx.lineWidth = 8;
    drawRoundedRect(ctx, 8, 8, 144, 180, 14);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 80, 92);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('SENİN KARTIN', 80, 162);
  }
  return canvas;
}
