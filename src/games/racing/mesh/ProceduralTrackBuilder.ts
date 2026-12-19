import * as THREE from 'three';
import type { GraphicsQuality, TimeOfDayType, TrackSpec, WeatherType } from '../types';
import { TrackSplineSampler } from '../systems/TrackSplineSampler';
import {
  getBiomeGroundPBR,
  getBuildingFacadePBR,
  getCheckeredFinishTexture,
  getChevronSignTexture,
  getContainerMetalPBR,
  getFoliagePBR,
  getGantryBannerTexture,
  getGuardrailPBR,
  getNitroPadTexture,
  getRoadSurfacePBR,
  getRockStrataPBR,
  getTreeBarkPBR,
} from './RacingTexturePack';

export interface AnimatedHazardInstance {
  mesh: THREE.Object3D;
  kind: string;
  basePos: THREE.Vector3;
  binormal: THREE.Vector3;
  tangent: THREE.Vector3;
  speed: number;
  amplitude: number;
  t: number;
}

export interface BuiltTrackScene {
  group: THREE.Group;
  sampler: TrackSplineSampler;
  roadMaterial: THREE.MeshPhysicalMaterial;
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  envTexture: THREE.Texture;
  animatedHazards: AnimatedHazardInstance[];
  dispose: () => void;
}

/**
 * Araba clear-coat boyasının plastik gibi görünmemesi, çevredeki gökyüzü ve ışıkları
 * gerçekçi yansıtması için yüksek kontrastlı prosedürel PMREM Yansıma Haritası üretir.
 */
export function buildBiomeEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  skyTop: string,
  skyBottom: string,
  neonA: string,
  neonB: string,
  isGarage = false
): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(0.48, skyBottom);
  grad.addColorStop(0.52, '#141926');
  grad.addColorStop(1, '#080b12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (isGarage) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(72, 20, 150, 28);
    ctx.fillRect(290, 20, 150, 28);
    ctx.fillStyle = neonA;
    ctx.fillRect(0, 114, 512, 10);
    ctx.fillStyle = neonB;
    ctx.fillRect(40, 80, 115, 16);
    ctx.fillRect(357, 80, 115, 16);
  } else {
    ctx.fillStyle = neonA;
    for (let x = 16; x < 512; x += 64) {
      ctx.fillRect(x, 104, 28, 18);
    }
    ctx.fillStyle = neonB;
    for (let x = 48; x < 512; x += 64) {
      ctx.fillRect(x, 112, 22, 12);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(256, 66, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * ProceduralTrackBuilder —
 * 1) Yol üçgen sarım sırası (winding order) yukarı (+Y) bakacak şekilde düzeltildi (yol artık 100% görünür + kalın 3B gövde & köprü ayakları).
 * 2) Tüm asfalt, taş, kar, kum, bariyer, zemin, bina ve kaya dokuları dünya-metre ölçeğinde tekrarlanır (RepeatWrapping / modüler kat yığma); HİÇBİR doku uzatılmaz veya sündürülmez!
 */
export class ProceduralTrackBuilder {
  static build(
    renderer: THREE.WebGLRenderer,
    spec: TrackSpec,
    quality: GraphicsQuality,
    weather: WeatherType,
    timeOfDay: TimeOfDayType
  ): BuiltTrackScene {
    const segCount =
      quality === 'low' ? 680 : quality === 'medium' ? 960 : quality === 'high' ? 1240 : 1520;
    const sampler = new TrackSplineSampler(spec, Math.max(960, segCount));
    const group = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const isNight = timeOfDay === 'night';
    const isSunset = timeOfDay === 'sunset';
    const isWet =
      weather === 'rain' || weather === 'storm' || spec.defaultSurface === 'wet_asphalt';

    const skyTop = isNight
      ? spec.palette.skyTop
      : isSunset
        ? '#3b0764'
        : spec.defaultTimeOfDay === 'night'
          ? '#0284c7'
          : spec.palette.skyTop;
    const skyBottom = isNight
      ? spec.palette.skyBottom
      : isSunset
        ? '#fb923c'
        : spec.defaultTimeOfDay === 'night'
          ? '#bae6fd'
          : spec.palette.skyBottom;

    const envTexture = buildBiomeEnvironmentMap(
      renderer,
      skyTop,
      skyBottom,
      spec.palette.neonPrimary,
      spec.palette.neonSecondary,
      false
    );
    disposables.push(envTexture);

    // Gökyüzü Kubbesi (Sky Dome + yıldız/bulut gradyanı)
    const skyGeo = new THREE.SphereGeometry(9500, 28, 18);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 256;
    skyCanvas.height = 512;
    const sctx = skyCanvas.getContext('2d')!;
    const sgrad = sctx.createLinearGradient(0, 0, 0, 512);
    sgrad.addColorStop(0, skyTop);
    sgrad.addColorStop(0.5, skyBottom);
    sgrad.addColorStop(0.85, spec.palette.fogColor);
    sgrad.addColorStop(1, spec.palette.fogColor);
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 256, 512);
    if (isNight || spec.biome === 'lunar_base') {
      sctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 220; i++) {
        const sx = (i * 97) % 256;
        const sy = (i * 53) % 210;
        const r = i % 5 === 0 ? 1.8 : 1;
        sctx.fillRect(sx, sy, r, r);
      }
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(skyGeo, skyTex);

    const skyMesh = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false })
    );
    group.add(skyMesh);

    // Aydınlatma (Yolun ve dokuların tüm detaylarını net ortaya çıkaran dengeli ışık)
    const hemiLight = new THREE.HemisphereLight(
      new THREE.Color(spec.palette.ambientLight),
      new THREE.Color('#334155'),
      isNight ? 0.92 : 1.25
    );
    group.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      new THREE.Color(spec.palette.sunLight),
      isNight ? Math.max(0.85, spec.palette.sunIntensity * 0.85) : Math.max(1.2, spec.palette.sunIntensity)
    );
    sunLight.position.set(220, 380, 160);
    if (quality === 'high' || quality === 'ultra') {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 900;
      const d = 140;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
    }
    group.add(sunLight);

    // =========================================================================
    // 1. ANA 3B ASFALT / YOL ŞERİDİ + KALIN VİYADÜK GÖVDESİ + DOKULU BARİYERLER
    // =========================================================================
    const roadPBR = getRoadSurfacePBR(spec, isWet);
    const roadMaterial = new THREE.MeshPhysicalMaterial({
      map: roadPBR.map,
      bumpMap: roadPBR.bumpMap,
      bumpScale: spec.defaultSurface === 'cobblestone' ? 0.08 : 0.035,
      roughnessMap: roadPBR.roughnessMap,
      roughness: isWet ? 0.32 : 0.78,
      metalness: isWet ? 0.25 : 0.06,
      clearcoat: isWet ? 0.85 : 0.12,
      clearcoatRoughness: isWet ? 0.12 : 0.45,
      envMapIntensity: isWet ? 1.4 : 0.72,
    });
    disposables.push(roadMaterial);

    const guardrailPBR = getGuardrailPBR(
      spec.palette.curbPrimary,
      spec.palette.curbSecondary,
      spec.palette.neonPrimary
    );
    const wallMat = new THREE.MeshStandardMaterial({
      map: guardrailPBR.map,
      bumpMap: guardrailPBR.bumpMap,
      bumpScale: 0.04,
      color: 0xffffff,
      emissive: new THREE.Color(spec.palette.neonPrimary),
      emissiveIntensity: isNight ? 0.28 : 0.08,
      roughness: 0.55,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    disposables.push(wallMat);

    const deckSideMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });
    disposables.push(deckSideMat);

    const roadPositions: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const deckPositions: number[] = [];
    const deckIndices: number[] = [];

    const wallPositions: number[] = [];
    const wallUvs: number[] = [];
    const wallIndices: number[] = [];

    const wallH = spec.biome === 'sky_platforms' ? 0.55 : 1.18;
    const deckDepth = 1.6;
    const roadTileMeters = 18; // 1024px asfalt dokusu tam 18 metre kaplar — sıfır uzatma!
    const wallTileMeters = 8; // Bariyer dokusu tam 8 metre kaplar — sıfır uzatma!

    let cumDist = 0;
    let prevCenter: THREE.Vector3 | null = null;

    for (let i = 0; i <= segCount; i++) {
      const t = (i % segCount) / segCount;
      const f = sampler.getFrameAt(t);
      if (prevCenter) {
        cumDist += prevCenter.distanceTo(f.position);
      }
      prevCenter = f.position.clone();

      const halfW = f.roadWidth * 0.5;
      const leftPt = f.position.clone().addScaledVector(f.binormal, -halfW);
      const rightPt = f.position.clone().addScaledVector(f.binormal, halfW);

      roadPositions.push(leftPt.x, leftPt.y, leftPt.z, rightPt.x, rightPt.y, rightPt.z);
      const vRoad = cumDist / roadTileMeters;
      roadUvs.push(0, vRoad, 1, vRoad);

      // Kalın viyadük alt yan etekleri (havada ince kağıt gibi durmasın!)
      const leftBot = leftPt.clone().addScaledVector(f.normal, -deckDepth);
      const rightBot = rightPt.clone().addScaledVector(f.normal, -deckDepth);
      deckPositions.push(
        leftPt.x, leftPt.y, leftPt.z,
        leftBot.x, leftBot.y, leftBot.z,
        rightPt.x, rightPt.y, rightPt.z,
        rightBot.x, rightBot.y, rightBot.z
      );

      // Dokulu kenar bariyerleri (dünya-metre UV'li!)
      const leftTop = leftPt.clone().addScaledVector(f.normal, wallH);
      const rightTop = rightPt.clone().addScaledVector(f.normal, wallH);
      const uWall = cumDist / wallTileMeters;
      wallPositions.push(
        leftPt.x, leftPt.y, leftPt.z,
        leftTop.x, leftTop.y, leftTop.z,
        rightPt.x, rightPt.y, rightPt.z,
        rightTop.x, rightTop.y, rightTop.z
      );
      wallUvs.push(uWall, 0, uWall, 1, uWall, 0, uWall, 1);

      if (i < segCount) {
        const base = i * 2;
        // KRİTİK DÜZELTME: binormal = cross(tan, up) olduğu için
        // (left, right, nextLeft) sarımı normali +Y (YUKARI) yönlendirir!
        roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);

        const dBase = i * 4;
        // Sol viyadük yan duvarı + Sağ viyadük yan duvarı + Alt taban
        deckIndices.push(
          dBase, dBase + 4, dBase + 1, dBase + 1, dBase + 4, dBase + 5,
          dBase + 2, dBase + 3, dBase + 6, dBase + 3, dBase + 7, dBase + 6,
          dBase + 1, dBase + 5, dBase + 3, dBase + 3, dBase + 5, dBase + 7
        );

        const wBase = i * 4;
        wallIndices.push(wBase, wBase + 4, wBase + 1, wBase + 1, wBase + 4, wBase + 5);
        wallIndices.push(wBase + 2, wBase + 3, wBase + 6, wBase + 3, wBase + 7, wBase + 6);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    disposables.push(roadGeo);

    const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3));
    deckGeo.setIndex(deckIndices);
    deckGeo.computeVertexNormals();
    disposables.push(deckGeo);
    group.add(new THREE.Mesh(deckGeo, deckSideMat));

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
    wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
    wallGeo.setIndex(wallIndices);
    wallGeo.computeVertexNormals();
    disposables.push(wallGeo);
    group.add(new THREE.Mesh(wallGeo, wallMat));

    // Yüksek viyadük bölümlerinde beton köprü ayakları (Instanced, sıfır ek draw-call!)
    const groundY = spec.biome === 'sky_platforms' ? 35 : -18;
    const pillarSamples = 64;
    const pillarMatrices: THREE.Matrix4[] = [];
    const pillarDummy = new THREE.Object3D();
    for (let i = 0; i < pillarSamples; i++) {
      const f = sampler.getFrameAt(i / pillarSamples);
      const dropH = f.position.y - deckDepth - groundY;
      if (dropH > 4 && spec.biome !== 'sky_platforms') {
        for (const side of [-1, 1]) {
          pillarDummy.position
            .copy(f.position)
            .addScaledVector(f.binormal, side * (f.roadWidth * 0.36));
          pillarDummy.position.y = groundY + dropH * 0.5;
          pillarDummy.rotation.set(0, Math.atan2(f.tangent.x, f.tangent.z), 0);
          pillarDummy.scale.set(1, dropH, 1);
          pillarDummy.updateMatrix();
          pillarMatrices.push(pillarDummy.matrix.clone());
        }
      }
    }
    if (pillarMatrices.length > 0) {
      const pGeo = new THREE.BoxGeometry(2.4, 1, 2.4);
      disposables.push(pGeo);
      const pInst = new THREE.InstancedMesh(pGeo, deckSideMat, pillarMatrices.length);
      pillarMatrices.forEach((m, idx) => pInst.setMatrixAt(idx, m));
      pInst.instanceMatrix.needsUpdate = true;
      group.add(pInst);
    }

    // =========================================================================
    // 2. BAŞLANGIÇ / BİTİŞ KEMERİ (REKA GP BANNER + DAMALI BİTİŞ ÇİZGİSİ)
    // =========================================================================
    const startFrame = sampler.getFrameAt(0);
    const gantry = new THREE.Group();
    gantry.position.copy(startFrame.position);
    gantry.rotation.y = Math.atan2(startFrame.tangent.x, startFrame.tangent.z);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
    const gantryTex = getGantryBannerTexture(
      spec.name,
      spec.palette.neonPrimary,
      spec.palette.neonSecondary
    );
    const bannerMat = new THREE.MeshBasicMaterial({ map: gantryTex });
    disposables.push(pillarMat, bannerMat);

    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 11.5, 1.3), pillarMat);
      p.position.set(s * (spec.roadWidth * 0.56), 5.75, 0);
      gantry.add(p);
    }
    const topBeam = new THREE.Mesh(
      new THREE.BoxGeometry(spec.roadWidth * 1.2, 2.2, 1.5),
      [pillarMat, pillarMat, pillarMat, pillarMat, bannerMat, bannerMat]
    );
    topBeam.position.set(0, 10.6, 0);
    gantry.add(topBeam);

    // Gerçek siyah-beyaz damalı başlangıç/bitiş çizgisi
    const checkTex = getCheckeredFinishTexture().clone();
    checkTex.needsUpdate = true;
    checkTex.repeat.set(Math.max(1, Math.round(spec.roadWidth / 6)), 1);
    const checkMat = new THREE.MeshStandardMaterial({
      map: checkTex,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const checkLine = new THREE.Mesh(new THREE.PlaneGeometry(spec.roadWidth * 0.94, 3.6), checkMat);
    checkLine.rotation.x = -Math.PI / 2;
    checkLine.position.y = 0.05;
    gantry.add(checkLine);
    disposables.push(checkTex, checkMat);
    group.add(gantry);

    // =========================================================================
    // 3. PİST ÜZERİ PARLAYAN NİTRO HIZ ŞERİTLERİ (>>> OKLU DOKU)
    // =========================================================================
    const nitroPadGeo = new THREE.PlaneGeometry(5.6, 12.5);
    nitroPadGeo.rotateX(-Math.PI / 2);
    const nitroPadMat = new THREE.MeshBasicMaterial({
      map: getNitroPadTexture(),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(nitroPadGeo, nitroPadMat);

    for (const npT of spec.nitroPads) {
      const f = sampler.getFrameAt(npT);
      const pad = new THREE.Mesh(nitroPadGeo, nitroPadMat);
      pad.position.copy(f.position).addScaledVector(f.normal, 0.09);
      pad.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
      group.add(pad);
    }

    // =========================================================================
    // 4. 3B RAMPALAR & KESTİRMELER (DOKULU & NET!)
    // =========================================================================
    const rampMat = new THREE.MeshStandardMaterial({
      map: getChevronSignTexture(spec.palette.neonSecondary),
      emissive: new THREE.Color(spec.palette.neonSecondary),
      emissiveIntensity: 0.35,
      metalness: 0.55,
      roughness: 0.35,
    });
    disposables.push(rampMat);

    for (const r of spec.ramps) {
      if (r.kind === 'wall_ride' || r.kind === 'spiral') continue;
      const midT = (r.startT + r.endT) * 0.5;
      const f = sampler.getFrameAt(midT);
      const spanLen = Math.max(16, (r.endT - r.startT) * sampler.totalArcLength);
      const rampW = spec.roadWidth * r.widthRatio;

      const wedgeGeo = new THREE.BoxGeometry(rampW, r.heightBoost, spanLen);
      const wedge = new THREE.Mesh(wedgeGeo, rampMat);
      const lat = r.lateralOffset === 2 ? 0 : r.lateralOffset * spec.roadWidth * 0.26;
      wedge.position
        .copy(f.position)
        .addScaledVector(f.binormal, lat)
        .addScaledVector(f.normal, r.heightBoost * 0.32);
      wedge.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
      wedge.rotation.x = -Math.atan2(r.heightBoost, spanLen) * 0.75;
      group.add(wedge);
    }

    const shortcutMat = new THREE.MeshStandardMaterial({
      map: roadPBR.map,
      bumpMap: roadPBR.bumpMap,
      bumpScale: 0.03,
      color: 0xd4d4d8,
      roughness: 0.72,
    });
    disposables.push(shortcutMat);

    for (const sc of spec.shortcuts) {
      const steps = 18;
      for (let k = 0; k < steps; k++) {
        const u = k / steps;
        const t = sc.entryT + (sc.exitT - sc.entryT) * u;
        const f = sampler.getFrameAt(t);
        const bulge = Math.sin(u * Math.PI) * 7.5 * sc.lateralSide;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, 16), shortcutMat);
        slab.position
          .copy(f.position)
          .addScaledVector(f.binormal, sc.lateralSide * (spec.roadWidth * 0.45) + bulge);
        slab.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
        group.add(slab);
      }
    }

    // =========================================================================
    // 5. TÜNELLER, NEON KEMERLER & 360° LOOP HALKALARI
    // =========================================================================
    const archGeo = new THREE.TorusGeometry(spec.roadWidth * 0.68, 0.65, 10, 28, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: new THREE.Color(spec.palette.neonPrimary),
      emissiveIntensity: 1.15,
    });
    disposables.push(archGeo, archMat);

    const archStep = quality === 'low' ? 0.035 : 0.02;
    for (let t = 0.03; t < 0.98; t += archStep) {
      const f = sampler.getFrameAt(t);
      if (f.isTunnel || spec.hasLoop) {
        if (!f.isTunnel && Math.floor(t * 50) % 4 !== 0) continue;
        const arch = new THREE.Mesh(archGeo, archMat);
        arch.position.copy(f.position);
        arch.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
        group.add(arch);
      }
    }

    if (spec.hasLoop) {
      const loopGeo = new THREE.TorusGeometry(spec.roadWidth * 1.45, 1.35, 12, 40);
      const loopMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        emissive: new THREE.Color(spec.palette.neonSecondary),
        emissiveIntensity: 1.35,
      });
      disposables.push(loopGeo, loopMat);

      for (const lt of [0.24, 0.64]) {
        const f = sampler.getFrameAt(lt);
        const ring = new THREE.Mesh(loopGeo, loopMat);
        ring.position.copy(f.position).add(new THREE.Vector3(0, spec.roadWidth * 1.1, 0));
        ring.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
        group.add(ring);
      }
    }

    // =========================================================================
    // 6. HAREKETLİ PİST TEHLİKELERİ
    // =========================================================================
    const animatedHazards: AnimatedHazardInstance[] = [];
    const trainPBR = getContainerMetalPBR('#d97706');
    for (const hz of spec.hazards) {
      const f = sampler.getFrameAt(hz.t);
      let mesh: THREE.Object3D;
      if (hz.kind === 'moving_train') {
        const train = new THREE.Group();
        const loco = new THREE.Mesh(
          new THREE.BoxGeometry(16, 4.2, 3.8),
          new THREE.MeshStandardMaterial({
            map: trainPBR.map,
            bumpMap: trainPBR.bumpMap,
            bumpScale: 0.04,
            metalness: 0.55,
            roughness: 0.4,
          })
        );
        loco.position.y = 2.1;
        train.add(loco);
        mesh = train;
      } else if (hz.kind === 'traffic_drone') {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 1.35, 4.5),
          new THREE.MeshStandardMaterial({
            color: 0x334155,
            emissive: new THREE.Color(0xfef08a),
            emissiveIntensity: 0.5,
          })
        );
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(spec.roadWidth * 0.65, 1.2, 14),
          new THREE.MeshStandardMaterial({
            map: guardrailPBR.map,
            emissive: new THREE.Color(spec.palette.neonPrimary),
            emissiveIntensity: 0.45,
          })
        );
      }
      mesh.position.copy(f.position);
      mesh.rotation.y = Math.atan2(f.tangent.x, f.tangent.z);
      group.add(mesh);
      animatedHazards.push({
        mesh,
        kind: hz.kind,
        basePos: f.position.clone(),
        binormal: f.binormal.clone(),
        tangent: f.tangent.clone(),
        speed: hz.speed,
        amplitude: hz.amplitude,
        t: hz.t,
      });
    }

    // =========================================================================
    // 7. MODÜLER, UZATILMADAN ÇOĞALTILAN PBR BİYOM ÇEVRE MİMARİSİ
    // =========================================================================
    this.populateInstancedBiomeScenery(group, sampler, spec, quality, isNight, disposables);

    return {
      group,
      sampler,
      roadMaterial,
      skyMesh,
      sunLight,
      hemiLight,
      envTexture,
      animatedHazards,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }

  private static populateInstancedBiomeScenery(
    group: THREE.Group,
    sampler: TrackSplineSampler,
    spec: TrackSpec,
    quality: GraphicsQuality,
    isNight: boolean,
    disposables: Array<{ dispose: () => void }>
  ): void {
    const count =
      quality === 'low' ? 95 : quality === 'medium' ? 165 : quality === 'high' ? 240 : 320;

    // 1. DÜNYA ÖLÇEKLİ TEKRARLI PBR ZEMİN (18km x 18km, her 36m x 36m 1 karo — SIFIR UZATMA!)
    const groundPBR = getBiomeGroundPBR(spec.biome);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundPBR.map,
      bumpMap: groundPBR.bumpMap,
      bumpScale: spec.biome === 'volcano' || spec.biome === 'canyon' ? 0.25 : 0.14,
      emissiveMap: groundPBR.emissiveMap,
      emissive:
        spec.biome === 'volcano' ? new THREE.Color('#ff5722') : new THREE.Color('#000000'),
      emissiveIntensity: spec.biome === 'volcano' ? 1.45 : 0,
      roughness:
        spec.biome === 'coastal_sunset' ||
        spec.biome === 'sunken_city' ||
        spec.biome === 'storm_island'
          ? 0.22
          : spec.biome === 'alpine_snow'
            ? 0.45
            : 0.88,
      metalness:
        spec.biome === 'coastal_sunset' || spec.biome === 'sunken_city' ? 0.28 : 0.04,
    });
    const groundGeo = new THREE.PlaneGeometry(18000, 18000);
    disposables.push(groundGeo, groundMat);
    const groundPlane = new THREE.Mesh(groundGeo, groundMat);
    const groundY = spec.biome === 'sky_platforms' ? 35 : -18;
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = groundY;
    groundPlane.receiveShadow = true;
    group.add(groundPlane);

    // 2. BİYOMA ÖZEL İKONİK ANITLAR (TÜMÜ PBR DOKULU!)
    const rockPBR = getRockStrataPBR(spec.biome);
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockPBR.map,
      bumpMap: rockPBR.bumpMap,
      bumpScale: 0.22,
      roughness: 0.9,
      metalness: 0.05,
    });
    disposables.push(rockMat);

    if (spec.biome === 'volcano') {
      const volMat = new THREE.MeshStandardMaterial({
        map: rockPBR.map,
        bumpMap: rockPBR.bumpMap,
        bumpScale: 0.35,
        emissive: new THREE.Color('#dc2626'),
        emissiveIntensity: 0.26,
        roughness: 0.92,
      });
      disposables.push(volMat);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(420, 390, 28), volMat);
      cone.position.set(0, 165, 0);
      group.add(cone);

      const craterGlow = new THREE.Mesh(
        new THREE.SphereGeometry(78, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xff6d00 })
      );
      craterGlow.position.set(0, 355, 0);
      group.add(craterGlow);

      for (const lt of [0.18, 0.45, 0.72]) {
        const lf = sampler.getFrameAt(lt);
        const lavaFall = new THREE.Mesh(
          new THREE.BoxGeometry(18, 160, 6),
          new THREE.MeshBasicMaterial({ color: 0xff5500 })
        );
        lavaFall.position.copy(lf.position).addScaledVector(lf.binormal, -55).setY(lf.position.y + 30);
        group.add(lavaFall);
      }
    }

    if (spec.biome === 'lunar_base') {
      const earth = new THREE.Mesh(
        new THREE.SphereGeometry(420, 24, 18),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      earth.position.set(2400, 1650, -3200);
      group.add(earth);

      for (const dt of [0.25, 0.62]) {
        const df = sampler.getFrameAt(dt);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(95, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.28,
            roughness: 0.08,
            clearcoat: 1,
            side: THREE.DoubleSide,
          })
        );
        dome.position.copy(df.position).setY(df.position.y - 2);
        group.add(dome);
      }
    }

    if (spec.biome === 'sunken_city' || spec.biome === 'cyber_tunnel') {
      const tubeRingGeo = new THREE.TorusGeometry(spec.roadWidth * 0.64, 0.45, 8, 24);
      const tubeRingMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(spec.biome === 'sunken_city' ? '#2dd4bf' : '#22d3ee'),
      });
      disposables.push(tubeRingGeo, tubeRingMat);
      for (let t = 0.04; t < 0.96; t += 0.018) {
        if (spec.biome === 'sunken_city' && (t < 0.31 || t > 0.69)) continue;
        const tf = sampler.getFrameAt(t);
        const ring = new THREE.Mesh(tubeRingGeo, tubeRingMat);
        ring.position.copy(tf.position).add(new THREE.Vector3(0, 3.5, 0));
        ring.rotation.y = Math.atan2(tf.tangent.x, tf.tangent.z);
        group.add(ring);
      }
    }

    if (spec.biome === 'jungle_temple') {
      // Antik basamaklı yosunlu taş piramitler (modüler taş blok dokulu!)
      for (const pt of [0.2, 0.58, 0.85]) {
        const pf = sampler.getFrameAt(pt);
        const pyr = new THREE.Group();
        for (let step = 0; step < 4; step++) {
          const w = 84 - step * 18;
          const tier = new THREE.Mesh(new THREE.BoxGeometry(w, 14, w), rockMat);
          tier.position.y = step * 14 + 7;
          pyr.add(tier);
        }
        pyr.position.copy(pf.position).addScaledVector(pf.binormal, 84);
        group.add(pyr);
      }
      const wf = sampler.getFrameAt(0.6);
      const waterfall = new THREE.Mesh(
        new THREE.BoxGeometry(26, 130, 4),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 })
      );
      waterfall.position.copy(wf.position).addScaledVector(wf.binormal, 36).setY(wf.position.y + 42);
      group.add(waterfall);
    }

    if (spec.biome === 'industrial_port') {
      const cranePBR = getContainerMetalPBR('#ea580c');
      const craneMat = new THREE.MeshStandardMaterial({
        map: cranePBR.map,
        bumpMap: cranePBR.bumpMap,
        bumpScale: 0.04,
        metalness: 0.62,
        roughness: 0.4,
      });
      disposables.push(craneMat);
      for (const ct of [0.15, 0.38, 0.64, 0.88]) {
        const cf = sampler.getFrameAt(ct);
        const crane = new THREE.Group();
        const legL = new THREE.Mesh(new THREE.BoxGeometry(3, 58, 3), craneMat);
        legL.position.set(-18, 29, 0);
        const legR = legL.clone();
        legR.position.set(18, 29, 0);
        const boom = new THREE.Mesh(new THREE.BoxGeometry(74, 4, 5), craneMat);
        boom.position.set(8, 56, 0);
        crane.add(legL, legR, boom);
        crane.position.copy(cf.position).addScaledVector(cf.binormal, 34);
        crane.rotation.y = Math.atan2(cf.tangent.x, cf.tangent.z);
        group.add(crane);
      }
    }

    if (spec.biome === 'storm_island' || spec.biome === 'coastal_sunset') {
      const lf = sampler.getFrameAt(0.6);
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 9, 68, 16),
        new THREE.MeshStandardMaterial({
          map: getGuardrailPBR('#ef4444', '#f8fafc', '#f8fafc').map,
          roughness: 0.55,
        })
      );
      tower.position.copy(lf.position).addScaledVector(lf.binormal, -54).setY(lf.position.y + 28);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(6, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      beacon.position.copy(tower.position).setY(tower.position.y + 36);
      group.add(tower, beacon);
    }

    if (spec.biome === 'canyon' || spec.biome === 'desert') {
      for (const rt of [0.16, 0.48, 0.78]) {
        const rf = sampler.getFrameAt(rt);
        const rockArch = new THREE.Mesh(
          new THREE.TorusGeometry(spec.roadWidth * 1.38, 5.5, 10, 22, Math.PI),
          rockMat
        );
        rockArch.position.copy(rf.position);
        rockArch.rotation.y = Math.atan2(rf.tangent.x, rf.tangent.z);
        group.add(rockArch);
      }
    }

    // 3. ANA BİYOM ÇEVRE OBJELERİ (UZATMADAN MODÜLER YIĞMA & ORANTILI ÇOĞALTMA!)
    const isUrban =
      spec.biome === 'neon_city' ||
      spec.biome === 'tokyo_highway' ||
      spec.biome === 'rain_city' ||
      spec.biome === 'mega_highway' ||
      spec.biome === 'ruined_metro' ||
      spec.biome === 'old_europe';

    const isForest =
      spec.biome === 'alpine_snow' ||
      spec.biome === 'jungle_temple' ||
      spec.biome === 'autumn_mountain' ||
      spec.biome === 'coastal_sunset';

    const dummy = new THREE.Object3D();

    if (isUrban) {
      // ŞEHİR GÖKDELENLERİ: 24m x 24m x 24m'lik sabit oranlı kat bloklarını
      // DİKEY OLARAK ÇOĞALTARAK yığarız (scale = 1,1,1) -> PENCERELER ASLA UZAMAZ!
      const bldgPBR = getBuildingFacadePBR(
        spec.biome,
        spec.palette.neonPrimary,
        spec.palette.neonSecondary
      );
      const roofCapMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.75,
        metalness: 0.35,
      });
      const wallFacadeMat = new THREE.MeshStandardMaterial({
        map: bldgPBR.map,
        bumpMap: bldgPBR.bumpMap,
        bumpScale: 0.08,
        emissiveMap: bldgPBR.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: spec.biome === 'old_europe' ? 0.42 : isNight ? 0.95 : 0.35,
        roughness: 0.36,
        metalness: 0.35,
      });
      const modSize = 24;
      const modGeo = new THREE.BoxGeometry(modSize, modSize, modSize);
      disposables.push(modGeo, wallFacadeMat, roofCapMat);

      const blockMatrices: THREE.Matrix4[] = [];
      const bldgCount = Math.floor(count * 0.65);
      for (let i = 0; i < bldgCount; i++) {
        const t = (i / bldgCount + (i % 7) * 0.003) % 1;
        const f = sampler.getFrameAt(t);
        const side = i % 2 === 0 ? 1 : -1;
        const dist = f.roadWidth * 0.5 + 28 + ((i * 23) % 72);
        const stackCount = spec.biome === 'old_europe' ? 1 + (i % 2) : 2 + (i % 4); // 2..5 modül (48m..120m!)
        const yaw = Math.atan2(f.tangent.x, f.tangent.z);
        const tilt = spec.biome === 'ruined_metro' ? side * 0.08 : 0;

        for (let k = 0; k < stackCount; k++) {
          dummy.position
            .copy(f.position)
            .addScaledVector(f.binormal, side * dist);
          dummy.position.y = groundY + modSize * 0.5 + k * modSize;
          dummy.rotation.set(tilt, yaw, 0);
          // 1:1:1 sabit ölçek -> HİÇBİR cephe dokusu sündürülmez!
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          blockMatrices.push(dummy.matrix.clone());
        }
      }

      const instancedBldgs = new THREE.InstancedMesh(
        modGeo,
        [wallFacadeMat, wallFacadeMat, roofCapMat, roofCapMat, wallFacadeMat, wallFacadeMat],
        blockMatrices.length
      );
      blockMatrices.forEach((m, idx) => instancedBldgs.setMatrixAt(idx, m));
      instancedBldgs.instanceMatrix.needsUpdate = true;
      group.add(instancedBldgs);
    } else if (isForest) {
      // GERÇEKÇİ ÇOK KATLI AĞAÇLAR: Dokulu kabuk gövde + 3 katmanlı dokulu yaprak tacı (eşit orantılı ölçek!)
      const barkPBR = getTreeBarkPBR();
      const folPBR = getFoliagePBR(spec.biome);

      const trunkGeo = new THREE.CylinderGeometry(1.4, 2.2, 12, 8);
      const trunkMat = new THREE.MeshStandardMaterial({
        map: barkPBR.map,
        bumpMap: barkPBR.bumpMap,
        bumpScale: 0.15,
        roughness: 0.92,
      });

      const crownGeo = new THREE.ConeGeometry(9.5, 16, 9);
      const crownMat = new THREE.MeshStandardMaterial({
        map: folPBR.map,
        bumpMap: folPBR.bumpMap,
        bumpScale: 0.18,
        roughness: 0.82,
      });
      disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, count * 3);

      for (let i = 0; i < count; i++) {
        const t = (i / count + (i % 7) * 0.003) % 1;
        const f = sampler.getFrameAt(t);
        const side = i % 2 === 0 ? 1 : -1;
        const dist = f.roadWidth * 0.5 + 22 + ((i * 19) % 85);
        // Tek tip üniform ölçek (s, s, s) — doku ASLA tek eksende uzatılmaz!
        const s = 0.78 + ((i * 31) % 70) / 100;
        const basePos = f.position.clone().addScaledVector(f.binormal, side * dist);
        const rotY = (i * 1.37) % (Math.PI * 2);

        dummy.position.set(basePos.x, basePos.y + 4 * s, basePos.z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        // 3 kademeli çam/orman yaprak tacı (çoğaltılmış, uzatılmamış!)
        const tiers = [
          { yOff: 12 * s, ts: 1.05 * s },
          { yOff: 20 * s, ts: 0.82 * s },
          { yOff: 27 * s, ts: 0.56 * s },
        ];
        tiers.forEach((tr, tierIdx) => {
          dummy.position.set(basePos.x, basePos.y + tr.yOff, basePos.z);
          dummy.rotation.set(0, rotY + tierIdx * 0.7, 0);
          dummy.scale.set(tr.ts, tr.ts, tr.ts);
          dummy.updateMatrix();
          crownInst.setMatrixAt(i * 3 + tierIdx, dummy.matrix);
        });
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      crownInst.instanceMatrix.needsUpdate = true;
      group.add(trunkInst, crownInst);
    } else if (spec.biome === 'industrial_port') {
      // LİMAN KONTEYNERLERİ: Oluklu çelik dokulu sabit boyutlu konteynerleri 1-3 kat üst üste yığ!
      const cGeo = new THREE.BoxGeometry(10, 9, 24);
      const colors = ['#b45309', '#1d4ed8', '#047857', '#991b1b'];
      const mats = colors.map((col) => {
        const pbr = getContainerMetalPBR(col);
        return new THREE.MeshStandardMaterial({
          map: pbr.map,
          bumpMap: pbr.bumpMap,
          bumpScale: 0.08,
          metalness: 0.45,
          roughness: 0.52,
        });
      });
      disposables.push(cGeo, ...mats);

      const perColor = Math.ceil(count / colors.length);
      colors.forEach((_, cIdx) => {
        const matrices: THREE.Matrix4[] = [];
        for (let i = cIdx; i < count; i += colors.length) {
          const t = (i / count + (i % 5) * 0.004) % 1;
          const f = sampler.getFrameAt(t);
          const side = i % 2 === 0 ? 1 : -1;
          const dist = f.roadWidth * 0.5 + 24 + ((i * 17) % 64);
          const stacks = 1 + (i % 3);
          const yaw = Math.atan2(f.tangent.x, f.tangent.z);
          for (let s = 0; s < stacks; s++) {
            dummy.position
              .copy(f.position)
              .addScaledVector(f.binormal, side * dist);
            dummy.position.y = f.position.y + 4.5 + s * 9.05;
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            matrices.push(dummy.matrix.clone());
          }
        }
        const inst = new THREE.InstancedMesh(cGeo, mats[cIdx], Math.max(perColor, matrices.length));
        matrices.forEach((m, k) => inst.setMatrixAt(k, m));
        inst.count = matrices.length;
        inst.instanceMatrix.needsUpdate = true;
        group.add(inst);
      });
    } else if (spec.biome === 'lunar_base' || spec.biome === 'sunken_city') {
      const domeGeo = new THREE.SphereGeometry(22, 16, 12);
      const domeMat = new THREE.MeshPhysicalMaterial({
        map: rockPBR.map,
        bumpMap: rockPBR.bumpMap,
        bumpScale: 0.12,
        color: new THREE.Color(spec.palette.neonPrimary),
        roughness: 0.25,
        metalness: 0.35,
        clearcoat: 0.9,
      });
      disposables.push(domeGeo, domeMat);
      const inst = new THREE.InstancedMesh(domeGeo, domeMat, count);
      for (let i = 0; i < count; i++) {
        const t = (i / count + (i % 7) * 0.003) % 1;
        const f = sampler.getFrameAt(t);
        const side = i % 2 === 0 ? 1 : -1;
        const dist = f.roadWidth * 0.5 + 32 + ((i * 19) % 85);
        const s = 0.65 + ((i * 29) % 75) / 100;
        dummy.position.copy(f.position).addScaledVector(f.binormal, side * dist);
        dummy.position.y = f.position.y + 4;
        dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    } else {
      // KANYON / ÇÖL / VOLKAN / FIRTINA ADASI / ARCADE: Dokulu kaya katmanları (üniform ölçek!)
      const rockGeo = new THREE.DodecahedronGeometry(20, 1);
      disposables.push(rockGeo);
      const inst = new THREE.InstancedMesh(rockGeo, rockMat, count);
      for (let i = 0; i < count; i++) {
        const t = (i / count + (i % 7) * 0.003) % 1;
        const f = sampler.getFrameAt(t);
        const side = i % 2 === 0 ? 1 : -1;
        const dist = f.roadWidth * 0.5 + 28 + ((i * 21) % 88);
        const s = 0.65 + ((i * 31) % 95) / 100;
        dummy.position.copy(f.position).addScaledVector(f.binormal, side * dist);
        dummy.position.y = f.position.y + 4;
        dummy.rotation.set((i % 5) * 0.3, (i * 1.1) % (Math.PI * 2), 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }

    // 4. YOL KENARI DOKULU VİRAJ CHEVRON PANOLARI (>>>) & SOKAK LAMBALARI
    const chevronCount = quality === 'low' ? 32 : 64;
    const chevGeo = new THREE.BoxGeometry(0.45, 2.4, 4.8);
    const chevTex = getChevronSignTexture(spec.palette.neonSecondary);
    const chevMat = new THREE.MeshBasicMaterial({ map: chevTex });
    disposables.push(chevGeo, chevMat);
    const chevInst = new THREE.InstancedMesh(chevGeo, chevMat, chevronCount);

    for (let i = 0; i < chevronCount; i++) {
      const t = i / chevronCount;
      const f = sampler.getFrameAt(t);
      const side = i % 2 === 0 ? 1 : -1;
      dummy.position
        .copy(f.position)
        .addScaledVector(f.binormal, side * (f.roadWidth * 0.5 + 1.25))
        .add(new THREE.Vector3(0, 2.1, 0));
      dummy.rotation.set(0, Math.atan2(f.tangent.x, f.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      chevInst.setMatrixAt(i, dummy.matrix);
    }
    chevInst.instanceMatrix.needsUpdate = true;
    group.add(chevInst);

    // Sokak lambaları (özellikle gece/şehir/otoyol haritalarında yol hattını keskinleştirir!)
    const lampCount = quality === 'low' ? 36 : 72;
    const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 11, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 });
    const bulbGeo = new THREE.BoxGeometry(2.6, 0.35, 0.7);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(isNight ? spec.palette.neonSecondary : '#fef3c7'),
    });
    disposables.push(poleGeo, poleMat, bulbGeo, bulbMat);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);

    for (let i = 0; i < lampCount; i++) {
      const t = i / lampCount;
      const f = sampler.getFrameAt(t);
      const side = i % 2 === 0 ? 1 : -1;
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);

      dummy.position
        .copy(f.position)
        .addScaledVector(f.binormal, side * (f.roadWidth * 0.5 + 1.4))
        .add(new THREE.Vector3(0, 5.5, 0));
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position
        .copy(f.position)
        .addScaledVector(f.binormal, side * (f.roadWidth * 0.5 + 0.1))
        .add(new THREE.Vector3(0, 10.9, 0));
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    group.add(poleInst, bulbInst);
  }
}
