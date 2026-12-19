import * as THREE from 'three';
import { getDefaultCustomizationForVehicle, getVehicleSpec } from '../catalog/vehiclesCatalog';
import type { PaintFinish, VehicleCustomizationConfig } from '../types';

export interface CustomizationOptionItem {
  id: string;
  label: string;
  previewColor?: string;
}

export const PAINT_SWATCHES: string[] = [
  '#f8fafc', '#94a3b8', '#0f172a', '#6d28d9', '#dc2626',
  '#ea580c', '#d97706', '#eab308', '#06b6d4', '#2563eb',
  '#10b981', '#65a30d', '#be185d', '#ec4899', '#8b5cf6',
  '#1e1b4b', '#042f2e', '#450a0a', '#38bdf8', '#c084fc',
];

export const PAINT_FINISHES: Array<{ id: PaintFinish; label: string }> = [
  { id: 'standard', label: 'Parlak' },
  { id: 'metallic', label: 'Metalik' },
  { id: 'matte', label: 'Mat' },
  { id: 'pearlescent', label: 'Sedefli' },
];

export const RIM_OPTIONS: CustomizationOptionItem[] = [
  { id: 'split_5', label: 'Apex 5-Çatal' },
  { id: 'forged_y', label: 'Forged Y-Spoke' },
  { id: 'mesh_10', label: 'GT Çok Kollu' },
  { id: 'turbine_8', label: 'Siber Türbin' },
  { id: 'deep_5', label: 'Muscle Derin Ofset' },
  { id: 'beadlock_6', label: 'Raid Beadlock' },
];

export const TIRE_OPTIONS: CustomizationOptionItem[] = [
  { id: 'sport_slick', label: 'Yarış Slick' },
  { id: 'white_letter', label: 'Reka Beyaz Yazılı' },
  { id: 'neon_wall', label: 'Neon Yan Çizgi' },
  { id: 'rally_tread', label: 'Ralli Dişli' },
  { id: 'offroad_knobby', label: 'Arazi Derin Diş' },
];

export const SPOILER_OPTIONS: CustomizationOptionItem[] = [
  { id: 'none', label: 'Spoilersız' },
  { id: 'lip', label: 'Karbon İnce Lip' },
  { id: 'ducktail', label: 'Ducktail Kuyruk' },
  { id: 'gt_mid', label: 'GT Yarış Kanadı' },
  { id: 'gt_high', label: 'Time Attack Yüksek Kanat' },
  { id: 'aero_blade', label: 'Hiper Aktif Kanat' },
  { id: 'proto_fin', label: 'Prototip Köpekbalığı Yüzgeci' },
  { id: 'rally_box', label: 'WRC Çift Kat Kanat' },
  { id: 'roof_rack', label: 'Raid Tavan Barı' },
];

export const HOOD_OPTIONS: CustomizationOptionItem[] = [
  { id: 'clean', label: 'Akıcı Gövde' },
  { id: 'vented_aero', label: 'Çift Hava Kanallı' },
  { id: 'twin_scoop', label: 'İkiz Ram-Air' },
  { id: 'carbon_cowl', label: 'Karbon Kaput' },
  { id: 'power_dome', label: 'Süperşarj Kubbeli' },
];

export const BUMPER_OPTIONS: CustomizationOptionItem[] = [
  { id: 'stock_sport', label: 'Fabrika Spor' },
  { id: 'aggressive_splitter', label: 'Karbon Ön Splitter' },
  { id: 'canard_gt', label: 'Çift Canard Aero' },
  { id: 'cyber_diffuser', label: 'Siber Difüzör Paket' },
  { id: 'baja_guard', label: 'Arazi Koruma Barı' },
];

export const SIDE_SKIRT_OPTIONS: CustomizationOptionItem[] = [
  { id: 'clean', label: 'Standart Etek' },
  { id: 'carbon_blade', label: 'Karbon Yan Bıçak' },
  { id: 'wide_fin', label: 'Geniş Aero Kanatçık' },
  { id: 'neon_channel', label: 'Işıklı Etek Kanalı' },
];

export const EXHAUST_OPTIONS: CustomizationOptionItem[] = [
  { id: 'single_cannon', label: 'Tek Titanyum Top' },
  { id: 'dual_flame', label: 'Çift Karbon Egzoz' },
  { id: 'quad_titanium', label: 'Dörtlü Mavi Titanyum' },
  { id: 'hex_cyber', label: 'Altıgen Merkez Çıkış' },
];

export const HEADLIGHT_COLORS: CustomizationOptionItem[] = [
  { id: '#e0f2fe', label: 'Buz Beyazı', previewColor: '#e0f2fe' },
  { id: '#38bdf8', label: 'Xenon Mavi', previewColor: '#38bdf8' },
  { id: '#c084fc', label: 'Neon Mor', previewColor: '#c084fc' },
  { id: '#22d3ee', label: 'Siber Cyan', previewColor: '#22d3ee' },
  { id: '#fbbf24', label: 'GT Sarı', previewColor: '#fbbf24' },
  { id: '#f43f5e', label: 'Kızıl Lazer', previewColor: '#f43f5e' },
];

export const NEON_COLORS: CustomizationOptionItem[] = [
  { id: 'none', label: 'Kapalı', previewColor: '#1e293b' },
  { id: '#a855f7', label: 'Elektrik Mor', previewColor: '#a855f7' },
  { id: '#22d3ee', label: 'Siber Cyan', previewColor: '#22d3ee' },
  { id: '#ec4899', label: 'Lazer Pembe', previewColor: '#ec4899' },
  { id: '#f97316', label: 'Volkan Turuncu', previewColor: '#f97316' },
  { id: '#22c55e', label: 'Asit Yeşili', previewColor: '#22c55e' },
  { id: '#3b82f6', label: 'Kobalt Mavi', previewColor: '#3b82f6' },
  { id: '#eab308', label: 'Altın Işıltı', previewColor: '#eab308' },
];

export const NITRO_EFFECT_COLORS: CustomizationOptionItem[] = [
  { id: '#a855f7', label: 'Plazma Moru', previewColor: '#a855f7' },
  { id: '#38bdf8', label: 'Mavi İyon Alevi', previewColor: '#38bdf8' },
  { id: '#f97316', label: 'Klasik Ateş', previewColor: '#f97316' },
  { id: '#10b981', label: 'Zümrüt Füzyon', previewColor: '#10b981' },
  { id: '#f43f5e', label: 'Kızıl Yıldırım', previewColor: '#f43f5e' },
  { id: '#fde047', label: 'Güneş Patlaması', previewColor: '#fde047' },
];

export const WINDOW_TINT_OPTIONS: CustomizationOptionItem[] = [
  { id: '#05070d', label: 'Gece Siyahı (%95)', previewColor: '#05070d' },
  { id: '#1e293b', label: 'Füme (%75)', previewColor: '#1e293b' },
  { id: '#2e1065', label: 'Mor Yansımalı', previewColor: '#2e1065' },
  { id: '#0c4a6e', label: 'Safir Ayna', previewColor: '#0c4a6e' },
  { id: '#334155', label: 'Yarış Şeffaf (%35)', previewColor: '#334155' },
];

export const VINYL_OPTIONS: CustomizationOptionItem[] = [
  { id: 'none', label: 'Saf Boya' },
  { id: 'cyber_dragon', label: 'Siber Ejderha Grafiği' },
  { id: 'dual_stripe', label: 'Çift Yarış Şeridi' },
  { id: 'carbon_split', label: 'Asimetrik Karbon Kesim' },
  { id: 'apex_chevron', label: 'Apex Vektör Okları' },
  { id: 'lightning_surge', label: 'Neon Yıldırım Akışı' },
];

export const STICKER_OPTIONS: CustomizationOptionItem[] = [
  { id: 'none', label: 'Stickersız' },
  { id: 'reka_crown', label: 'Reka Racing #01' },
  { id: 'apex_number', label: 'Grand Prix #77' },
  { id: 'turbo_badge', label: 'Twin-Turbo Arma' },
  { id: 'drift_king', label: 'Touge Drift Serisi' },
  { id: 'lightning_bolt', label: 'Velocity Şimşek' },
];

const liveryTextureCache = new Map<string, THREE.CanvasTexture>();
const plateTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * VehicleCustomization — 18 kozmetik slotun tamamını yönetir ve gövde kaplama (vinyl/sticker)
 * ile özel plaka dokularını yüksek netlikte (ve bellek önbellekli) üretir.
 * Kozmetik parçalar aracın hız veya tutuş performansını asla değiştirmez.
 */
export class VehicleCustomization {
  static resolveConfig(
    vehicleId: string,
    partial?: Partial<VehicleCustomizationConfig> | null
  ): VehicleCustomizationConfig {
    const spec = getVehicleSpec(vehicleId);
    const base = getDefaultCustomizationForVehicle(spec);
    if (!partial) return base;
    return {
      ...base,
      ...partial,
      plateText: (partial.plateText || base.plateText).slice(0, 9).toUpperCase(),
    };
  }

  static getLiveryTexture(config: VehicleCustomizationConfig): THREE.CanvasTexture {
    const key = `${config.bodyColor}|${config.accentColor}|${config.vinylId}|${config.stickerId}|${config.hoodId}`;
    const cached = liveryTextureCache.get(key);
    if (cached) return cached;

    if (liveryTextureCache.size > 64) {
      const firstKey = liveryTextureCache.keys().next().value;
      if (firstKey) {
        liveryTextureCache.get(firstKey)?.dispose();
        liveryTextureCache.delete(firstKey);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    // Ana gövde rengi + hafif stüdyo derinlik gradyanı
    const baseGrad = ctx.createLinearGradient(0, 0, 1024, 1024);
    baseGrad.addColorStop(0, config.bodyColor);
    baseGrad.addColorStop(0.5, config.bodyColor);
    baseGrad.addColorStop(1, config.bodyColor);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    // İnce metalik boya pulcuk (metallic flake) dokusu — plastik görünümü tamamen yok eder!
    ctx.save();
    for (let i = 0; i < 6500; i++) {
      const fx = ((i * 1973) % 1024);
      const fy = ((i * 3517) % 1024);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(fx, fy, 2, 2);
    }
    ctx.restore();

    // Karbon örgü yardımcı çizici
    const fillCarbonRect = (rx: number, ry: number, rw: number, rh: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      ctx.fillStyle = '#10141d';
      ctx.fillRect(rx, ry, rw, rh);
      const cell = 8;
      for (let y = ry; y < ry + rh; y += cell) {
        for (let x = rx; x < rx + rw; x += cell) {
          const ph = (((x - rx) / cell) + ((y - ry) / cell)) % 4;
          ctx.fillStyle = ph < 2 ? '#232a3a' : '#141925';
          ctx.fillRect(x, y, cell - 1, cell - 1);
        }
      }
      ctx.restore();
    };

    // Karbon kaput opsiyonu (gerçek 2x2 karbon dokulu!)
    if (config.hoodId === 'carbon_cowl') {
      fillCarbonRect(296, 610, 432, 385);
    }

    // Vinyl kaplama desenleri (1024x1024 HD)
    ctx.save();
    ctx.scale(2, 2);
    ctx.fillStyle = config.accentColor;
    ctx.strokeStyle = config.accentColor;

    if (config.vinylId === 'dual_stripe') {
      ctx.fillRect(216, 0, 30, 512);
      ctx.fillRect(266, 0, 30, 512);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(204, 0, 6, 512);
      ctx.fillRect(302, 0, 6, 512);
    } else if (config.vinylId === 'cyber_dragon') {
      const grad = ctx.createLinearGradient(0, 40, 512, 480);
      grad.addColorStop(0, config.accentColor);
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;

      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(256, 0);
        ctx.scale(side, 1);
        ctx.beginPath();
        ctx.moveTo(40, 470);
        ctx.lineTo(190, 330);
        ctx.lineTo(135, 315);
        ctx.lineTo(235, 190);
        ctx.lineTo(165, 185);
        ctx.lineTo(245, 70);
        ctx.lineTo(120, 165);
        ctx.lineTo(155, 180);
        ctx.lineTo(75, 290);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(195, 495);
      ctx.lineTo(256, 350);
      ctx.lineTo(317, 495);
      ctx.stroke();
    } else if (config.vinylId === 'carbon_split') {
      ctx.fillStyle = '#0c0e14';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(310, 0);
      ctx.lineTo(190, 512);
      ctx.lineTo(0, 512);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(310, 0);
      ctx.lineTo(190, 512);
      ctx.stroke();
    } else if (config.vinylId === 'apex_chevron') {
      ctx.lineWidth = 18;
      for (let y = 70; y <= 430; y += 110) {
        ctx.beginPath();
        ctx.moveTo(75, y + 65);
        ctx.lineTo(256, y);
        ctx.lineTo(437, y + 65);
        ctx.stroke();
      }
    } else if (config.vinylId === 'lightning_surge') {
      ctx.lineWidth = 12;
      for (const xBase of [110, 402]) {
        ctx.beginPath();
        ctx.moveTo(xBase, 470);
        ctx.lineTo(xBase + 38, 340);
        ctx.lineTo(xBase - 22, 310);
        ctx.lineTo(xBase + 46, 175);
        ctx.lineTo(xBase - 14, 150);
        ctx.lineTo(xBase + 28, 45);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Gerçekçi kaporta panel birleşim çizgileri (shutlines) + kaput hava menfezleri + yan gölge hattı
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.lineWidth = 3;
    // Kaput çizgisi
    ctx.beginPath();
    ctx.moveTo(270, 660);
    ctx.lineTo(290, 960);
    ctx.moveTo(754, 660);
    ctx.lineTo(734, 960);
    ctx.moveTo(270, 660);
    ctx.lineTo(754, 660);
    // Kapı aralık çizgileri (sol & sağ yan)
    ctx.moveTo(55, 340);
    ctx.lineTo(240, 340);
    ctx.moveTo(55, 650);
    ctx.lineTo(240, 650);
    ctx.moveTo(784, 340);
    ctx.lineTo(969, 340);
    ctx.moveTo(784, 650);
    ctx.lineTo(969, 650);
    // Bagaj / arka motor kapağı çizgisi
    ctx.moveTo(295, 70);
    ctx.lineTo(729, 70);
    ctx.lineTo(705, 290);
    ctx.lineTo(319, 290);
    ctx.closePath();
    ctx.stroke();

    // Kaput üzeri sportif hava çıkış kanalları
    ctx.fillStyle = 'rgba(8, 12, 20, 0.65)';
    for (const vx of [355, 605]) {
      ctx.beginPath();
      ctx.roundRect(vx, 740, 64, 110, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (let sy = 758; sy < 840; sy += 18) {
        ctx.fillRect(vx + 8, sy, 48, 4);
      }
      ctx.fillStyle = 'rgba(8, 12, 20, 0.65)';
    }

    // Alt gövde kontur gölgesi (derinlik ve hacim hissi)
    const sideShadeL = ctx.createLinearGradient(0, 0, 120, 0);
    sideShadeL.addColorStop(0, 'rgba(0,0,0,0.32)');
    sideShadeL.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sideShadeL;
    ctx.fillRect(0, 0, 120, 1024);

    const sideShadeR = ctx.createLinearGradient(1024, 0, 904, 0);
    sideShadeR.addColorStop(0, 'rgba(0,0,0,0.32)');
    sideShadeR.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sideShadeR;
    ctx.fillRect(904, 0, 120, 1024);
    ctx.restore();

    // Kapı / Kaput Sticker Katmanı
    if (config.stickerId !== 'none') {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 12, 22, 0.88)';
      ctx.strokeStyle = config.accentColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.roundRect(396, 680, 232, 148, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 58px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const badgeText =
        config.stickerId === 'reka_crown'
          ? 'R-01'
          : config.stickerId === 'apex_number'
            ? '77'
            : config.stickerId === 'turbo_badge'
              ? 'TURBO'
              : config.stickerId === 'drift_king'
                ? 'DRIFT'
                : '⚡MAX';
      ctx.fillText(badgeText, 512, 756);
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    liveryTextureCache.set(key, tex);
    return tex;
  }

  static getLicensePlateTexture(plateText: string): THREE.CanvasTexture {
    const clean = (plateText || 'REKA 01').trim().slice(0, 9).toUpperCase();
    const cached = plateTextureCache.get(clean);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#6d28d9';
    ctx.fillRect(0, 0, 34, 64);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TR', 17, 40);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 30px monospace';
    ctx.fillText(clean, 144, 43);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    plateTextureCache.set(clean, tex);
    return tex;
  }
}
