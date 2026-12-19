import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createCardBackCanvas,
  createSecretSlotCanvas,
  drawCharacterPortrait,
} from './characterPortrait';
import type { WhoAmICharacter } from './types';

interface WhoAmIBoard3DProps {
  characters: WhoAmICharacter[];
  eliminatedIds: number[];
  highlightedId: number | null;
  interactiveMode: 'select' | 'play' | 'guess';
  onCardTap: (characterId: number) => void;
  onSecretCardTap?: () => void;
}

interface CardRig {
  id: number;
  pivot: THREE.Group;
  frameMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  baseY: number;
  currentAngle: number;
  targetAngle: number;
}

const COLS = 10;
const ROWS = 6;

export function WhoAmIBoard3D({
  characters,
  eliminatedIds,
  highlightedId,
  interactiveMode,
  onCardTap,
  onSecretCardTap,
}: WhoAmIBoard3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const eliminatedSetRef = useRef<Set<number>>(new Set(eliminatedIds));
  const highlightedIdRef = useRef<number | null>(highlightedId);
  const modeRef = useRef(interactiveMode);
  const onCardTapRef = useRef(onCardTap);
  const onSecretCardTapRef = useRef(onSecretCardTap);

  useEffect(() => {
    eliminatedSetRef.current = new Set(eliminatedIds);
  }, [eliminatedIds]);

  useEffect(() => {
    highlightedIdRef.current = highlightedId;
  }, [highlightedId]);

  useEffect(() => {
    modeRef.current = interactiveMode;
  }, [interactiveMode]);

  useEffect(() => {
    onCardTapRef.current = onCardTap;
  }, [onCardTap]);

  useEffect(() => {
    onSecretCardTapRef.current = onSecretCardTap;
  }, [onSecretCardTap]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || characters.length === 0) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x131026, 0.022);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(200, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    // Fiziksel masa üstü tahtasına hafif yukarıdan bakan net perspektif
    camera.position.set(0, 8.8, 12.9);
    camera.lookAt(0, 0.55, 0.15);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Sıcak kütüphane + yumuşak mor/mavi Reka ışıklandırması
    const hemi = new THREE.HemisphereLight(0xeef2ff, 0x261d45, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.25);
    keyLight.position.set(4, 14, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-8, 7, -6);
    scene.add(rimLight);

    // Masa yüzeyi
    const tableGeo = new THREE.PlaneGeometry(46, 30);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x1a1530,
      roughness: 0.72,
      metalness: 0.12,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.35;
    scene.add(table);

    // 3D Mor-Lacivert Fiziksel Tahta Gövdesi
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const baseGeo = new THREE.BoxGeometry(11.7, 0.55, 7.6);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c68,
      roughness: 0.36,
      metalness: 0.25,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(0, -0.08, 0.05);
    boardGroup.add(baseMesh);

    // Altın çerçeve şeritleri
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd9b36c,
      roughness: 0.32,
      metalness: 0.65,
    });
    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(11.86, 0.14, 0.18), trimMat);
    frontRim.position.set(0, 0.2, 3.82);
    boardGroup.add(frontRim);
    const backRim = new THREE.Mesh(new THREE.BoxGeometry(11.86, 0.18, 0.2), trimMat);
    backRim.position.set(0, 1.72, -3.72);
    boardGroup.add(backRim);

    // 6 basamaklı merdiven raf (her sıra bir öndekinden yüksek, böylece 60 kartın tamamı açıkça görünür!)
    const colSpacing = 1.09;
    const rowSpacing = 1.1;
    const startX = -((COLS - 1) * colSpacing) / 2;
    const startZ = -((ROWS - 1) * rowSpacing) / 2 - 0.15;

    const stepMat = new THREE.MeshStandardMaterial({
      color: 0x2c2150,
      roughness: 0.45,
      metalness: 0.18,
    });
    const hingeMat = new THREE.MeshStandardMaterial({
      color: 0x625096,
      roughness: 0.4,
      metalness: 0.35,
    });

    for (let r = 0; r < ROWS; r += 1) {
      const stepHeight = 0.22 + (ROWS - 1 - r) * 0.28;
      const stepZ = startZ + r * rowSpacing;
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(11.3, stepHeight, 1.04),
        stepMat
      );
      stepMesh.position.set(0, stepHeight / 2, stepZ);
      boardGroup.add(stepMesh);

      // Fiziksel menteşe çubuğu
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 11.1, 8),
        hingeMat
      );
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, stepHeight + 0.03, stepZ + 0.18);
      boardGroup.add(rod);
    }

    // Paylaşımlı geometriler & kart arka dokusu
    const cardW = 0.94;
    const cardH = 1.14;
    const cardD = 0.055;
    const frameGeo = new THREE.BoxGeometry(cardW, cardH, cardD);
    const faceGeo = new THREE.PlaneGeometry(cardW - 0.06, cardH - 0.06);
    const hingeClipGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.36, 8);

    const backTex = new THREE.CanvasTexture(createCardBackCanvas());
    backTex.colorSpace = THREE.SRGBColorSpace;
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.42,
      metalness: 0.2,
    });

    const normalFrameMat = new THREE.MeshStandardMaterial({
      color: 0xe6d4b3,
      roughness: 0.4,
      metalness: 0.22,
    });
    const highlightFrameMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.5,
    });

    const cardRigs: CardRig[] = [];
    const hitMeshes: THREE.Object3D[] = [];
    const disposableTextures: THREE.Texture[] = [backTex];
    const disposableMaterials: THREE.Material[] = [
      tableMat,
      baseMat,
      trimMat,
      stepMat,
      hingeMat,
      backMat,
      normalFrameMat,
      highlightFrameMat,
    ];

    characters.forEach((ch, idx) => {
      const row = Math.floor(idx / COLS);
      const col = idx % COLS;
      const x = startX + col * colSpacing;
      const z = startZ + row * rowSpacing + 0.18;
      const stepTopY = 0.22 + (ROWS - 1 - row) * 0.28 + 0.04;

      // Bireysel yüksek çözünürlüklü portre dokusu
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 196;
      const ctx = canvas.getContext('2d');
      if (ctx) drawCharacterPortrait(ctx, ch, canvas.width, canvas.height);
      const faceTex = new THREE.CanvasTexture(canvas);
      faceTex.colorSpace = THREE.SRGBColorSpace;
      faceTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      disposableTextures.push(faceTex);

      const frontMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.38,
        metalness: 0.06,
      });
      disposableMaterials.push(frontMat);

      const pivot = new THREE.Group();
      pivot.position.set(x, stepTopY, z);

      // Menteşe klipsi
      const clip = new THREE.Mesh(hingeClipGeo, hingeMat);
      clip.rotation.z = Math.PI / 2;
      pivot.add(clip);

      // Kart gövdesi (menteşeden yukarı doğru uzanır)
      const frameMesh = new THREE.Mesh(frameGeo, normalFrameMat);
      frameMesh.position.set(0, cardH / 2 + 0.02, 0);
      frameMesh.userData = { cardId: ch.id };
      pivot.add(frameMesh);

      const frontFace = new THREE.Mesh(faceGeo, frontMat);
      frontFace.position.set(0, cardH / 2 + 0.02, cardD / 2 + 0.004);
      frontFace.userData = { cardId: ch.id };
      pivot.add(frontFace);

      const backFace = new THREE.Mesh(faceGeo, backMat);
      backFace.position.set(0, cardH / 2 + 0.02, -cardD / 2 - 0.004);
      backFace.rotation.y = Math.PI;
      backFace.userData = { cardId: ch.id };
      pivot.add(backFace);

      // Başlangıç açısı (hafifçe geriye yaslı ergonomik okuma açısı)
      pivot.rotation.x = -0.18;

      boardGroup.add(pivot);
      hitMeshes.push(frameMesh, frontFace, backFace);

      cardRigs.push({
        id: ch.id,
        pivot,
        frameMesh,
        hitMesh: frontFace,
        baseY: stepTopY,
        currentAngle: -0.18,
        targetAngle: -0.18,
      });
    });

    // Ön Orta Gizli Karakter Yuvası (?)
    const secretTex = new THREE.CanvasTexture(createSecretSlotCanvas());
    secretTex.colorSpace = THREE.SRGBColorSpace;
    disposableTextures.push(secretTex);
    const secretFaceMat = new THREE.MeshStandardMaterial({
      map: secretTex,
      roughness: 0.32,
      metalness: 0.25,
    });
    disposableMaterials.push(secretFaceMat);

    const secretHolder = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.34, 0.56),
      trimMat
    );
    secretHolder.position.set(0, 0.16, 3.85);
    boardGroup.add(secretHolder);

    const secretCard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 1.38),
      secretFaceMat
    );
    secretCard.position.set(0, 0.72, 3.92);
    secretCard.rotation.x = -0.34;
    secretCard.userData = { isSecretSlot: true };
    boardGroup.add(secretCard);
    hitMeshes.push(secretCard);

    // Raycaster & Tıklama Algılama
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 14) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return;

      const ud = hits[0].object.userData as { cardId?: number; isSecretSlot?: boolean };
      if (ud.isSecretSlot) {
        onSecretCardTapRef.current?.();
        return;
      }
      if (typeof ud.cardId === 'number') {
        onCardTapRef.current(ud.cardId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Responsive yeniden boyutlandırma
    const handleResize = () => {
      if (!container) return;
      const nw = Math.max(240, container.clientWidth);
      const nh = Math.max(160, container.clientHeight);
      camera.aspect = nw / nh;
      // Dar/geniş 16:9 oranına göre tahtanın her 60 kartının ekrana tam sığması
      const aspectComp = Math.max(1, 1.56 / Math.max(0.7, camera.aspect));
      camera.position.set(0, 8.7 * aspectComp, 12.7 * aspectComp);
      camera.lookAt(0, 0.55, 0.18);
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    handleResize();

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // Animasyon Döngüsü (60 kartlık pürüzsüz menteşe devrilme + vurgulama yükseltmesi)
    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const elimSet = eliminatedSetRef.current;
      const hlId = highlightedIdRef.current;
      const mode = modeRef.current;

      for (const rig of cardRigs) {
        const isClosed = mode === 'play' && elimSet.has(rig.id);
        const isHighlighted = hlId === rig.id;

        // Kapatıldığında ~160° öne doğru fiziksel menteşe devrilmesi!
        rig.targetAngle = isClosed ? 2.52 : -0.18;
        rig.currentAngle += (rig.targetAngle - rig.currentAngle) * 0.22;
        rig.pivot.rotation.x = rig.currentAngle;

        const targetScale = isHighlighted ? 1.18 : 1.0;
        const nextScale = rig.pivot.scale.x + (targetScale - rig.pivot.scale.x) * 0.2;
        rig.pivot.scale.setScalar(nextScale);

        const targetY = isHighlighted ? rig.baseY + 0.28 : rig.baseY;
        rig.pivot.position.y += (targetY - rig.pivot.position.y) * 0.2;

        rig.frameMesh.material = isHighlighted ? highlightFrameMat : normalFrameMat;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      tableGeo.dispose();
      baseGeo.dispose();
      frameGeo.dispose();
      faceGeo.dispose();
      hingeClipGeo.dispose();
      disposableTextures.forEach((tx) => tx.dispose());
      disposableMaterials.forEach((mt) => mt.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [characters]);

  return (
    <div
      ref={hostRef}
      className="reka-wa-board3d-host"
      aria-label="60 Karakterlik 3D Ben Kimim Tahtası"
    />
  );
}
