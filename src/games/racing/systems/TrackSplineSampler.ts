import * as THREE from 'three';
import type {
  AcousticZoneType,
  SurfaceType,
  TrackRampZone,
  TrackShortcutBranch,
  TrackSpec,
} from '../types';

export interface SplineFrameSample {
  t: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  binormal: THREE.Vector3;
  bankRad: number;
  roadWidth: number;
  surface: SurfaceType;
  acoustic: AcousticZoneType;
  isTunnel: boolean;
}

export interface RoadQueryResult {
  t: number;
  frame: SplineFrameSample;
  roadHeightY: number;
  rampSlopePitch: number;
  activeRamp: TrackRampZone | null;
  activeShortcut: TrackShortcutBranch | null;
  hitNitroPad: boolean;
  effectiveHalfWidth: number;
}

function inWrappedRange(t: number, start: number, end: number): boolean {
  if (start <= end) return t >= start && t <= end;
  return t >= start || t <= end;
}

/**
 * TrackSplineSampler — 20 pistin 3B Catmull-Rom eğrilerini yüksek çözünürlüklü
 * çerçeve tablosuna (Frenet + yatış/wall-ride açısı) dönüştürür; O(1) pencere aramasıyla
 * mobil cihazlarda sıfır gecikmeli yol yüksekliği, rampa eğimi, zemin ve kestirme hesabı yapar.
 */
export class TrackSplineSampler {
  readonly spec: TrackSpec;
  readonly curve: THREE.CatmullRomCurve3;
  readonly samples: SplineFrameSample[] = [];
  readonly sampleCount: number;
  readonly totalArcLength: number;
  readonly worldToMetersScale: number;

  constructor(spec: TrackSpec, sampleCount = 1400) {
    this.spec = spec;
    this.sampleCount = sampleCount;
    const vecs = spec.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(vecs, !spec.isPointToPoint, 'catmullrom', 0.45);
    this.totalArcLength = Math.max(1000, this.curve.getLength());
    this.worldToMetersScale = spec.lengthMeters / this.totalArcLength;

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      const pos = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();

      // Yatış (banking) / Duvar sürüşü açısı
      let bankDeg = 0;
      for (const r of spec.ramps) {
        if ((r.kind === 'wall_ride' || r.kind === 'spiral') && r.bankAngleDeg && inWrappedRange(t, r.startT, r.endT)) {
          const span = Math.max(0.005, r.endT - r.startT);
          const localU = Math.max(0, Math.min(1, (t - r.startT) / span));
          // Yumuşak giriş-çıkış sinüs zarfı
          const env = Math.sin(localU * Math.PI);
          bankDeg = r.bankAngleDeg * env * (r.lateralOffset >= 0 ? 1 : -1);
        }
      }
      const bankRad = THREE.MathUtils.degToRad(bankDeg);

      const binormal = new THREE.Vector3().crossVectors(tan, up).normalize();
      if (binormal.lengthSq() < 0.001) binormal.set(1, 0, 0);
      const baseNormal = new THREE.Vector3().crossVectors(binormal, tan).normalize();

      // Bank açısını teğet ekseni etrafında uygula
      const bankedNormal = baseNormal.clone().applyAxisAngle(tan, bankRad).normalize();
      const bankedBinormal = new THREE.Vector3().crossVectors(tan, bankedNormal).normalize();

      let surface: SurfaceType = spec.defaultSurface;
      for (const sz of spec.surfaceZones) {
        if (inWrappedRange(t, sz.startT, sz.endT)) {
          surface = sz.surface;
        }
      }

      let acoustic: AcousticZoneType = 'open';
      let isTunnel = false;
      if (
        spec.biome === 'neon_city' ||
        spec.biome === 'tokyo_highway' ||
        spec.biome === 'rain_city' ||
        spec.biome === 'old_europe'
      ) {
        acoustic = 'city';
      }
      for (const az of spec.acousticZones) {
        if (inWrappedRange(t, az.startT, az.endT)) {
          acoustic = az.acoustic;
          isTunnel = Boolean(az.isTunnelMesh);
        }
      }

      this.samples.push({
        t,
        position: pos,
        tangent: tan,
        normal: bankedNormal,
        binormal: bankedBinormal,
        bankRad,
        roadWidth: spec.roadWidth,
        surface,
        acoustic,
        isTunnel,
      });
    }
  }

  getFrameAt(t: number): SplineFrameSample {
    const wrapped = ((t % 1) + 1) % 1;
    const fIdx = wrapped * this.sampleCount;
    const i0 = Math.floor(fIdx) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const alpha = fIdx - Math.floor(fIdx);

    const a = this.samples[i0];
    const b = this.samples[i1];

    return {
      t: wrapped,
      position: a.position.clone().lerp(b.position, alpha),
      tangent: a.tangent.clone().lerp(b.tangent, alpha).normalize(),
      normal: a.normal.clone().lerp(b.normal, alpha).normalize(),
      binormal: a.binormal.clone().lerp(b.binormal, alpha).normalize(),
      bankRad: THREE.MathUtils.lerp(a.bankRad, b.bankRad, alpha),
      roadWidth: THREE.MathUtils.lerp(a.roadWidth, b.roadWidth, alpha),
      surface: alpha < 0.5 ? a.surface : b.surface,
      acoustic: alpha < 0.5 ? a.acoustic : b.acoustic,
      isTunnel: a.isTunnel || b.isTunnel,
    };
  }

  /**
   * 3B uzaydaki aracın en yakın spline noktasını önceki t etrafında hızlıca bulur.
   */
  findClosestT(worldPos: THREE.Vector3, hintT: number, searchWindow = 48): number {
    const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * this.sampleCount);
    let bestIdx = centerIdx;
    let bestDistSq = Infinity;

    for (let offset = -searchWindow; offset <= searchWindow; offset++) {
      const idx = (centerIdx + offset + this.sampleCount) % this.sampleCount;
      const s = this.samples[idx];
      const dx = worldPos.x - s.position.x;
      const dz = worldPos.z - s.position.z;
      const dy = (worldPos.y - s.position.y) * 0.35;
      const d2 = dx * dx + dz * dz + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }

    // İnce alt-örnek (sub-sample) interpolasyonu
    const prevIdx = (bestIdx - 1 + this.sampleCount) % this.sampleCount;
    const nextIdx = (bestIdx + 1) % this.sampleCount;
    const pPrev = this.samples[prevIdx].position;
    const pNext = this.samples[nextIdx].position;
    const seg = new THREE.Vector3().subVectors(pNext, pPrev);
    const lenSq = Math.max(0.0001, seg.lengthSq());
    const rel = new THREE.Vector3().subVectors(worldPos, pPrev);
    const proj = Math.max(0, Math.min(1, rel.dot(seg) / lenSq));
    const refinedIdx = prevIdx + proj * 2;
    return (((refinedIdx / this.sampleCount) % 1) + 1) % 1;
  }

  queryRoadAt(t: number, lateralOffset: number): RoadQueryResult {
    const wrapped = ((t % 1) + 1) % 1;
    const frame = this.getFrameAt(wrapped);
    const halfWidth = frame.roadWidth * 0.5;

    let roadHeightY = frame.position.y + Math.sin(frame.bankRad) * lateralOffset * 0.65;
    let rampSlopePitch = Math.asin(Math.max(-0.85, Math.min(0.85, frame.tangent.y)));
    let activeRamp: TrackRampZone | null = null;

    for (const r of this.spec.ramps) {
      if (inWrappedRange(wrapped, r.startT, r.endT)) {
        const rampCenterLat = r.lateralOffset === 2 ? lateralOffset : r.lateralOffset * halfWidth * 0.55;
        const rampHalfW = halfWidth * r.widthRatio;
        if (r.lateralOffset === 2 || Math.abs(lateralOffset - rampCenterLat) <= rampHalfW) {
          const span = Math.max(0.004, r.endT - r.startT);
          const u = Math.max(0, Math.min(1, (wrapped - r.startT) / span));
          if (r.kind === 'wall_ride' || r.kind === 'spiral') {
            activeRamp = r;
          } else {
            // Rampa profili: akıcı yükseliş ve uçuş dudağı
            const h = Math.sin(u * Math.PI * 0.52) * r.heightBoost;
            roadHeightY += h;
            rampSlopePitch += Math.atan2(r.heightBoost, span * this.totalArcLength * 0.55) * Math.cos(u * Math.PI * 0.5);
            activeRamp = r;
          }
        }
      }
    }

    // Kestirme kontrolü (yolun dış yan koridorunu genişletir)
    let activeShortcut: TrackShortcutBranch | null = null;
    let effectiveHalfWidth = halfWidth;
    for (const sc of this.spec.shortcuts) {
      if (inWrappedRange(wrapped, sc.entryT, sc.exitT)) {
        effectiveHalfWidth = halfWidth + 9.5;
        if (
          (sc.lateralSide === 1 && lateralOffset > halfWidth * 0.68) ||
          (sc.lateralSide === -1 && lateralOffset < -halfWidth * 0.68)
        ) {
          activeShortcut = sc;
          frame.surface = sc.surface;
        }
      }
    }

    // Nitro alanı kontrolü
    let hitNitroPad = false;
    for (const np of this.spec.nitroPads) {
      const diff = Math.abs(wrapped - np);
      const wrapDiff = Math.min(diff, 1 - diff);
      if (wrapDiff < 0.0045 && Math.abs(lateralOffset) < halfWidth * 0.58) {
        hitNitroPad = true;
        break;
      }
    }

    return {
      t: wrapped,
      frame,
      roadHeightY,
      rampSlopePitch,
      activeRamp,
      activeShortcut,
      hitNitroPad,
      effectiveHalfWidth,
    };
  }

  getGridStartTransform(gridSlot: number): {
    position: THREE.Vector3;
    yaw: number;
    splineT: number;
    lateralOffset: number;
  } {
    const row = Math.floor(gridSlot / 2);
    const col = gridSlot % 2 === 0 ? -1 : 1;
    const backMeters = 10 + row * 9.5;
    const deltaT = backMeters / Math.max(800, this.totalArcLength);
    const startT = ((1 - deltaT) % 1 + 1) % 1;
    const frame = this.getFrameAt(startT);
    const lateralOffset = col * Math.min(4.2, frame.roadWidth * 0.22);
    const pos = frame.position
      .clone()
      .addScaledVector(frame.binormal, lateralOffset);
    pos.y += 0.05;
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    return { position: pos, yaw, splineT: startT, lateralOffset };
  }
}
