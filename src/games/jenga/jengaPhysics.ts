import RAPIER from '@dimforge/rapier3d-compat';
import type { JengaBlockTransform, JengaTowerSnapshot, JengaTurnPhase } from './types';

/**
 * Exact real-world Jenga proportions (5 : 1.6667 : 1) scaled 10x:
 *   Length = 0.76 m (flush with 3 * 0.25 + 2 * 0.005 gap), Width = 0.25 m, Height = 0.15 m
 *   18 initial layers * 3 blocks = 54 blocks (initial height = 2.70 m).
 */
export const BLOCK_LENGTH = 0.76;
export const BLOCK_WIDTH = 0.25;
export const BLOCK_HEIGHT = 0.15;
export const BLOCK_GAP = 0.005;
export const INITIAL_LAYERS = 18;
export const TOTAL_BLOCKS = INITIAL_LAYERS * 3; // 54
export const TABLE_TOP_Y = 0;
export const TABLE_RADIUS = 2.35;

let rapierInitPromise: Promise<void> | null = null;

/** Singleton initializer for @dimforge/rapier3d-compat (inline WASM, safe in Vite & Capacitor WebView) */
export function ensureRapierLoaded(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

/** Deterministic PRNG (Mulberry32) so multiplayer clients share identical natural wood variations */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface JengaBlockRuntime {
  id: number;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  woodVariant: number;
  layer: number;
  slot: -1 | 0 | 1;
  /** Natural wood friction / tightness multiplier (0.70..1.20) */
  frictionFactor: number;
  /** Natural wood density multiplier (0.94..1.06) */
  densityFactor: number;
  /** Resting wood friction coefficient */
  baseFriction: number;
  /** True while block is lifted above tower awaiting placement */
  isExtracted: boolean;
}

export interface JengaCollisionAudioEvent {
  impactSpeed: number;
  isTableHit: boolean;
}

export interface JengaPhysicsCallbacks {
  onWoodImpact?: (ev: JengaCollisionAudioEvent) => void;
  onBlockExtracted?: (blockId: number) => void;
  onTowerSettled?: (snapshot: JengaTowerSnapshot) => void;
  onTowerCollapsed?: (snapshot: JengaTowerSnapshot) => void;
}

/** Even layers run along X; odd layers run perpendicular along Z */
export function isLayerAlongX(layer: number): boolean {
  return layer % 2 === 0;
}

export function getSlotRestPosition(layer: number, slot: -1 | 0 | 1): Vec3Like {
  const step = BLOCK_WIDTH + BLOCK_GAP;
  const y = TABLE_TOP_Y + (layer + 0.5) * BLOCK_HEIGHT;
  if (isLayerAlongX(layer)) {
    return { x: 0, y, z: slot * step };
  }
  return { x: slot * step, y, z: 0 };
}

export function getLayerQuaternion(layer: number): QuatLike {
  if (isLayerAlongX(layer)) {
    return { x: 0, y: 0, z: 0, w: 1 };
  }
  const s = Math.SQRT1_2; // sin(pi/4) = cos(pi/4)
  return { x: 0, y: s, z: 0, w: s };
}

function rotateVecByQuat(v: Vec3Like, q: QuatLike): Vec3Like {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  };
}

/** Determine the next legal top layer & available slots (classic Jenga 3-block layer completion rule) */
export function getPlacementTargetInfo(
  topLayer: number,
  topLayerSlots: Array<-1 | 0 | 1>
): { targetLayer: number; availableSlots: Array<-1 | 0 | 1>; startsNewLayer: boolean } {
  const allSlots: Array<-1 | 0 | 1> = [-1, 0, 1];
  if (topLayerSlots.length >= 3) {
    return {
      targetLayer: topLayer + 1,
      availableSlots: allSlots,
      startsNewLayer: true,
    };
  }
  const available = allSlots.filter((s) => !topLayerSlots.includes(s));
  return {
    targetLayer: topLayer,
    availableSlots: available.length > 0 ? available : allSlots,
    startsNewLayer: false,
  };
}

/**
 * AAA 3D Rigid-Body Jenga Physics Engine powered by Rapier 3D (Rust/WASM PGS + warm-starting).
 * Supports 18..35+ stacked wooden layers with zero artificial jitter, real tight/loose pull friction,
 * dynamic center-of-mass sway, authentic multi-block collision collapses, and authoritative snapshot sync.
 */
export class JengaPhysicsEngine {
  public world: RAPIER.World;
  public eventQueue: RAPIER.EventQueue;
  public readonly blocks: JengaBlockRuntime[] = [];
  private tableColliderHandle = -1;
  private floorColliderHandle = -1;

  public seed: number;
  public phase: JengaTurnPhase = 'idle';
  public topLayer = INITIAL_LAYERS - 1;
  public topLayerSlots: Array<-1 | 0 | 1> = [-1, 0, 1];
  public maxFloorsReached = INITIAL_LAYERS;
  public totalMoves = 0;

  public selectedBlockId: number | null = null;
  public placementSlot: -1 | 0 | 1 = 0;
  public pullResistance = 0; // 0..1 live tightness/friction feel
  public towerWobble = 0; // 0..1 live tower instability meter

  private pullStartPos: Vec3Like = { x: 0, y: 0, z: 0 };
  private pullAxisWorld: Vec3Like = { x: 1, y: 0, z: 0 };
  private pullLateralAxis: Vec3Like = { x: 0, y: 0, z: 1 };
  private pullTargetOffset = 0;
  private pullLateralOffset = 0;
  private activePulling = false;

  private settleElapsed = 0;
  private settleCalmElapsed = 0;
  private collapseReported = false;
  private lastAudioMs = 0;
  private callbacks: JengaPhysicsCallbacks;
  private disposed = false;

  constructor(seed = Date.now() % 1_000_000, callbacks: JengaPhysicsCallbacks = {}) {
    this.seed = seed;
    this.callbacks = callbacks;

    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.integrationParameters.dt = 1 / 120;
    this.world.integrationParameters.numSolverIterations = 12;
    this.world.integrationParameters.numInternalPgsIterations = 2;

    this.eventQueue = new RAPIER.EventQueue(true);
    this.createStaticEnvironment();
    this.buildInitialTower(seed);
  }

  public setCallbacks(cb: JengaPhysicsCallbacks) {
    this.callbacks = cb;
  }

  private createStaticEnvironment() {
    // Solid wooden gaming table (top surface exact at y = 0)
    const tableBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, TABLE_TOP_Y - 0.12, 0)
    );
    const tableCol = this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.12, TABLE_RADIUS)
        .setFriction(0.62)
        .setRestitution(0.06),
      tableBody
    );
    this.tableColliderHandle = tableCol.handle;

    // Lounge room floor below the table (y = -1.65)
    const floorBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1.75, 0)
    );
    const floorCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(12, 0.1, 12).setFriction(0.7).setRestitution(0.08),
      floorBody
    );
    this.floorColliderHandle = floorCol.handle;
  }

  /** Construct the classic 18-layer, 54-block perfectly balanced Jenga tower */
  public buildInitialTower(seed = Date.now() % 1_000_000) {
    this.clearBlocks();
    this.seed = seed;
    this.phase = 'idle';
    this.topLayer = INITIAL_LAYERS - 1;
    this.topLayerSlots = [-1, 0, 1];
    this.maxFloorsReached = INITIAL_LAYERS;
    this.totalMoves = 0;
    this.selectedBlockId = null;
    this.activePulling = false;
    this.pullResistance = 0;
    this.towerWobble = 0;
    this.settleElapsed = 0;
    this.settleCalmElapsed = 0;
    this.collapseReported = false;

    const rng = mulberry32(seed);
    let id = 0;

    for (let layer = 0; layer < INITIAL_LAYERS; layer++) {
      const slots: Array<-1 | 0 | 1> = [-1, 0, 1];
      const baseQuat = getLayerQuaternion(layer);
      // Naturally 1 loose slot + 2 firmer slots per layer (just like real milled Jenga blocks!)
      const looseSlot = slots[Math.floor(rng() * 3)];

      for (const slot of slots) {
        const rest = getSlotRestPosition(layer, slot);
        const densityFactor = 0.94 + rng() * 0.12;
        const frictionFactor = slot === looseSlot ? 0.68 + rng() * 0.16 : 0.94 + rng() * 0.24;
        const baseFriction = 0.42 + rng() * 0.08;
        const woodVariant = Math.floor(rng() * 6);

        const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(rest.x, rest.y, rest.z)
          .setRotation(baseQuat)
          .setLinearDamping(0.22)
          .setAngularDamping(0.38)
          .setCanSleep(true);

        const body = this.world.createRigidBody(bodyDesc);
        const colDesc = RAPIER.ColliderDesc.cuboid(
          BLOCK_LENGTH / 2,
          BLOCK_HEIGHT / 2,
          BLOCK_WIDTH / 2
        )
          .setDensity(16 * densityFactor) // ~0.46 kg per block with exact cuboid inertia tensor
          .setFriction(baseFriction)
          .setRestitution(0.05)
          .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
          .setContactForceEventThreshold(2.2);

        const collider = this.world.createCollider(colDesc, body);
        body.sleep();

        this.blocks.push({
          id,
          body,
          collider,
          woodVariant,
          layer,
          slot,
          frictionFactor,
          densityFactor,
          baseFriction,
          isExtracted: false,
        });
        id += 1;
      }
    }
  }

  private clearBlocks() {
    for (const blk of this.blocks) {
      this.world.removeRigidBody(blk.body);
    }
    this.blocks.length = 0;
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.eventQueue.free();
    this.world.free();
  }

  /** Highest locked layer index: cannot remove from highest completed layer or incomplete top above it */
  public getHighestLockedLayer(): number {
    return this.topLayerSlots.length >= 3 ? this.topLayer : this.topLayer - 1;
  }

  public isBlockSelectable(blockId: number): boolean {
    if (this.phase !== 'idle' && this.phase !== 'pulling') return false;
    const blk = this.blocks.find((b) => b.id === blockId);
    if (!blk || blk.isExtracted) return false;
    return blk.layer < this.getHighestLockedLayer();
  }

  /** Real structural load & wood-tolerance tightness score (0 = silky loose, 1 = heavily wedged) */
  public estimateBlockTightness(blockId: number): number {
    const blk = this.blocks.find((b) => b.id === blockId);
    if (!blk) return 0.5;
    const peers = this.blocks.filter((b) => !b.isExtracted && b.layer === blk.layer);
    const supportRatio = peers.length === 1 ? 1.0 : peers.length === 2 ? 0.66 : 0.30;
    const layersAbove = Math.max(0, this.topLayer - blk.layer);
    const weightRatio = Math.min(1, layersAbove / 16);
    const raw = (supportRatio * 0.62 + weightRatio * 0.38) * blk.frictionFactor;
    return Math.max(0.12, Math.min(1, raw));
  }

  /** Select a legal block to test/nudge/pull */
  public selectBlock(blockId: number): boolean {
    if (!this.isBlockSelectable(blockId)) return false;
    this.restoreSelectedBlockFriction();
    const blk = this.blocks.find((b) => b.id === blockId);
    if (!blk) return false;

    this.selectedBlockId = blockId;
    this.phase = 'pulling';
    this.activePulling = false;
    const p = blk.body.translation();
    const q = blk.body.rotation();
    this.pullStartPos = { x: p.x, y: p.y, z: p.z };
    this.pullTargetOffset = 0;
    this.pullLateralOffset = 0;

    // Extract horizontal length & lateral axes from the block's live 3D orientation
    const lenAxis = rotateVecByQuat({ x: 1, y: 0, z: 0 }, q);
    const lenNorm = Math.hypot(lenAxis.x, lenAxis.z) || 1;
    this.pullAxisWorld = { x: lenAxis.x / lenNorm, y: 0, z: lenAxis.z / lenNorm };

    const latAxis = rotateVecByQuat({ x: 0, y: 0, z: 1 }, q);
    const latNorm = Math.hypot(latAxis.x, latAxis.z) || 1;
    this.pullLateralAxis = { x: latAxis.x / latNorm, y: 0, z: latAxis.z / latNorm };

    // Set realistic kinetic sliding friction on the pulled block based on how loose/wedged it is:
    // Loose 3-block piece glides smoothly; tight 2-block / sole-support piece grips & transfers shear!
    const tightness = this.estimateBlockTightness(blockId);
    const peersCount = this.blocks.filter((b) => !b.isExtracted && b.layer === blk.layer).length;
    const kineticFriction =
      peersCount >= 3
        ? 0.03 + tightness * 0.08
        : peersCount === 2
          ? 0.12 + tightness * 0.16
          : 0.36;
    blk.collider.setFriction(kineticFriction);
    blk.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);

    this.wakeTowerAroundLayer(blk.layer);
    this.pullResistance = tightness;
    return true;
  }

  private restoreSelectedBlockFriction() {
    if (this.selectedBlockId === null) return;
    const prev = this.blocks.find((b) => b.id === this.selectedBlockId);
    if (prev) {
      prev.collider.setFriction(prev.baseFriction);
      prev.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);
    }
  }

  public deselectBlock() {
    if (this.phase === 'pulling') {
      this.restoreSelectedBlockFriction();
      this.activePulling = false;
      this.selectedBlockId = null;
      this.pullResistance = 0;
      this.phase = 'idle';
    }
  }

  /** Apply continuous player drag along block's pull axis + subtle lateral nudge */
  public setPullCommand(longitudinalDelta: number, lateralDelta: number) {
    if (this.phase !== 'pulling' || this.selectedBlockId === null) return;
    this.activePulling = true;
    this.pullTargetOffset = Math.max(-1.15, Math.min(1.15, longitudinalDelta));
    this.pullLateralOffset = Math.max(-0.075, Math.min(0.075, lateralDelta));
  }

  public releasePull() {
    this.activePulling = false;
  }

  public setPlacementSlot(slot: -1 | 0 | 1) {
    if (this.phase !== 'placing') return;
    const target = getPlacementTargetInfo(this.topLayer, this.topLayerSlots);
    this.placementSlot = target.availableSlots.includes(slot) ? slot : target.availableSlots[0];
    this.positionFloatingExtractedBlock();
  }

  /** Drop the extracted block onto the chosen perpendicular top slot under live gravity */
  public dropPlacedBlock(): boolean {
    if (this.phase !== 'placing' || this.selectedBlockId === null) return false;
    const blk = this.blocks.find((b) => b.id === this.selectedBlockId);
    if (!blk) return false;

    const target = getPlacementTargetInfo(this.topLayer, this.topLayerSlots);
    const chosenSlot = target.availableSlots.includes(this.placementSlot)
      ? this.placementSlot
      : target.availableSlots[0];

    const rest = getSlotRestPosition(target.targetLayer, chosenSlot);
    const quat = getLayerQuaternion(target.targetLayer);

    blk.isExtracted = false;
    blk.layer = target.targetLayer;
    blk.slot = chosenSlot;

    blk.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    blk.collider.setSensor(false);
    blk.collider.setFriction(blk.baseFriction);
    blk.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);
    blk.body.setTranslation({ x: rest.x, y: rest.y + 0.028, z: rest.z }, true);
    blk.body.setRotation(quat, true);
    blk.body.setLinvel({ x: 0, y: -0.14, z: 0 }, true);
    blk.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    blk.body.wakeUp();

    if (target.startsNewLayer) {
      this.topLayer = target.targetLayer;
      this.topLayerSlots = [chosenSlot];
    } else if (!this.topLayerSlots.includes(chosenSlot)) {
      this.topLayerSlots = [...this.topLayerSlots, chosenSlot].sort((a, b) => a - b);
    }
    this.maxFloorsReached = Math.max(this.maxFloorsReached, this.topLayer + 1);

    // Wake tower so new top mass genuinely tests center of gravity!
    this.wakeTowerAroundLayer(Math.max(0, this.topLayer - 8));

    this.selectedBlockId = null;
    this.phase = 'settling';
    this.settleElapsed = 0;
    this.settleCalmElapsed = 0;
    return true;
  }

  private positionFloatingExtractedBlock() {
    if (this.selectedBlockId === null) return;
    const blk = this.blocks.find((b) => b.id === this.selectedBlockId);
    if (!blk) return;

    const target = getPlacementTargetInfo(this.topLayer, this.topLayerSlots);
    const slot = target.availableSlots.includes(this.placementSlot)
      ? this.placementSlot
      : target.availableSlots[0];
    this.placementSlot = slot;

    const rest = getSlotRestPosition(target.targetLayer, slot);
    const quat = getLayerQuaternion(target.targetLayer);
    blk.body.setNextKinematicTranslation({ x: rest.x, y: rest.y + 0.34, z: rest.z });
    blk.body.setNextKinematicRotation(quat);
    blk.body.setTranslation({ x: rest.x, y: rest.y + 0.34, z: rest.z }, true);
    blk.body.setRotation(quat, true);
  }

  private wakeTowerAroundLayer(minLayer: number) {
    for (const blk of this.blocks) {
      if (blk.isExtracted) continue;
      if (blk.layer >= Math.max(0, minLayer - 1)) {
        blk.body.wakeUp();
      }
    }
  }

  /** Step 120Hz fixed physics substeps + drain collision sound events + check equilibrium/collapse */
  public step(dtSec: number) {
    if (this.disposed) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
    const fixedDt = 1 / 120;
    const substeps = Math.max(1, Math.min(6, Math.round(clampedDt / fixedDt)));

    for (let s = 0; s < substeps; s++) {
      if (this.phase === 'pulling' && this.selectedBlockId !== null) {
        this.applyPullSubstep(fixedDt);
      } else if (this.phase === 'placing') {
        this.positionFloatingExtractedBlock();
      }
      this.world.step(this.eventQueue);
      this.drainAudioEvents();
    }

    this.evaluateTowerHealthAndState(clampedDt);
  }

  private applyPullSubstep(fixedDt: number) {
    const blk = this.blocks.find((b) => b.id === this.selectedBlockId);
    if (!blk) return;

    const pos = blk.body.translation();
    const vel = blk.body.linvel();

    if (this.activePulling) {
      blk.body.wakeUp();
      const desiredX =
        this.pullStartPos.x +
        this.pullAxisWorld.x * this.pullTargetOffset +
        this.pullLateralAxis.x * this.pullLateralOffset;
      const desiredZ =
        this.pullStartPos.z +
        this.pullAxisWorld.z * this.pullTargetOffset +
        this.pullLateralAxis.z * this.pullLateralOffset;

      const errX = desiredX - pos.x;
      const errZ = desiredZ - pos.z;
      const errDist = Math.hypot(errX, errZ);

      const tightness = this.estimateBlockTightness(blk.id);
      const maxSpeed = 1.45 * (1.22 - tightness * 0.48);
      const targetSpeed = Math.min(maxSpeed, errDist * 5.6);
      const tvx = errDist > 0.001 ? (errX / errDist) * targetSpeed : 0;
      const tvz = errDist > 0.001 ? (errZ / errDist) * targetSpeed : 0;

      // Damped physical hand grip force (clamped so truly jammed blocks resist & can tip the tower!)
      let fx = (tvx - vel.x) * 26;
      let fz = (tvz - vel.z) * 26;
      const maxForce = 24;
      const fMag = Math.hypot(fx, fz);
      if (fMag > maxForce) {
        fx = (fx / fMag) * maxForce;
        fz = (fz / fMag) * maxForce;
      }

      const errY = this.pullStartPos.y - pos.y;
      const fy = Math.max(-5, Math.min(5, errY * 22 - vel.y * 6));

      blk.body.applyImpulse({ x: fx * fixedDt, y: fy * fixedDt, z: fz * fixedDt }, true);
      const av = blk.body.angvel();
      blk.body.setAngvel({ x: av.x * 0.85, y: av.y * 0.85, z: av.z * 0.85 }, true);

      const moveSpeed = Math.hypot(vel.x, vel.z);
      const dragEffort = Math.min(1, errDist / 0.25);
      this.pullResistance = Math.max(
        0.1,
        Math.min(1, tightness * 0.55 + dragEffort * Math.max(0, 1 - moveSpeed * 1.1) * 0.45)
      );
    }

    // Check if the block has cleared the tower footprint horizontally
    const horizDist = Math.hypot(pos.x, pos.z);
    if (horizDist >= BLOCK_LENGTH * 0.88) {
      blk.isExtracted = true;
      blk.collider.setFriction(blk.baseFriction);
      blk.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);
      blk.collider.setSensor(true);
      blk.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      blk.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      blk.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

      const target = getPlacementTargetInfo(this.topLayer, this.topLayerSlots);
      this.placementSlot = target.availableSlots.includes(0) ? 0 : target.availableSlots[0];
      this.phase = 'placing';
      this.activePulling = false;
      this.pullResistance = 0;
      this.positionFloatingExtractedBlock();

      // Wake upper tower so if player just removed the last support block, gravity topples the tower!
      this.wakeTowerAroundLayer(blk.layer);
      this.callbacks.onBlockExtracted?.(blk.id);
    }
  }

  private drainAudioEvents() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.eventQueue.drainContactForceEvents((ev) => {
      if (now - this.lastAudioMs < 38) return;
      const forceMag = ev.totalForceMagnitude();
      if (forceMag > 6.5) {
        this.lastAudioMs = now;
        const h1 = ev.collider1();
        const h2 = ev.collider2();
        const isTableHit =
          h1 === this.tableColliderHandle ||
          h2 === this.tableColliderHandle ||
          h1 === this.floorColliderHandle ||
          h2 === this.floorColliderHandle;
        const impactSpeed = Math.min(8, forceMag / 14);
        this.callbacks.onWoodImpact?.({ impactSpeed, isTableHit });
      }
    });
  }

  private evaluateTowerHealthAndState(dtSec: number) {
    let kineticSum = 0;
    let fallenBlocks = 0;
    let toppledHighBlocks = 0;

    for (const blk of this.blocks) {
      if (blk.isExtracted) continue;
      const isCurrentlyPulled = this.phase === 'pulling' && blk.id === this.selectedBlockId;

      const pos = blk.body.translation();
      const q = blk.body.rotation();
      const lv = blk.body.linvel();
      const av = blk.body.angvel();

      if (!isCurrentlyPulled) {
        const speed = Math.hypot(lv.x, lv.y, lv.z);
        const angSpeed = Math.hypot(av.x, av.y, av.z);
        kineticSum += speed + angSpeed * 0.35;

        const upWorld = rotateVecByQuat({ x: 0, y: 1, z: 0 }, q);
        const tiltCos = Math.abs(upWorld.y);

        if (pos.y < TABLE_TOP_Y - 0.12) {
          fallenBlocks += 1;
        } else if (blk.layer >= 2 && pos.y < TABLE_TOP_Y + BLOCK_HEIGHT * 1.15) {
          fallenBlocks += 1;
        } else if (tiltCos < 0.72) {
          toppledHighBlocks += 1;
        } else if (Math.hypot(pos.x, pos.z) > BLOCK_LENGTH * 1.15 && blk.layer >= 1) {
          fallenBlocks += 1;
        }
      }
    }

    const rawWobble = Math.min(1, kineticSum / 5.2);
    this.towerWobble = this.towerWobble * 0.84 + rawWobble * 0.16;

    if (this.phase !== 'collapsed' && (fallenBlocks >= 1 || toppledHighBlocks >= 2)) {
      this.triggerCollapse();
      return;
    }

    if (this.phase === 'settling') {
      this.settleElapsed += dtSec;
      if (kineticSum < 0.55) {
        this.settleCalmElapsed += dtSec;
      } else {
        this.settleCalmElapsed = 0;
      }

      if ((this.settleElapsed >= 0.85 && this.settleCalmElapsed >= 0.42) || this.settleElapsed >= 2.5) {
        this.totalMoves += 1;
        this.phase = 'idle';
        this.callbacks.onTowerSettled?.(this.exportSnapshot());
      }
    }
  }

  private triggerCollapse() {
    if (this.collapseReported) return;
    this.collapseReported = true;
    this.phase = 'collapsed';
    this.activePulling = false;

    if (this.selectedBlockId !== null) {
      const blk = this.blocks.find((b) => b.id === this.selectedBlockId);
      if (blk) {
        blk.isExtracted = false;
        blk.collider.setSensor(false);
        blk.collider.setFriction(blk.baseFriction);
        blk.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);
        blk.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        blk.body.wakeUp();
      }
    }

    for (const blk of this.blocks) {
      blk.body.wakeUp();
    }

    this.callbacks.onTowerCollapsed?.(this.exportSnapshot());
  }

  public exportSnapshot(): JengaTowerSnapshot {
    const blocks: JengaBlockTransform[] = this.blocks.map((b) => {
      const p = b.body.translation();
      const q = b.body.rotation();
      return {
        id: b.id,
        woodVariant: b.woodVariant,
        layer: b.layer,
        slot: b.slot,
        p: [
          Number(p.x.toFixed(4)),
          Number(p.y.toFixed(4)),
          Number(p.z.toFixed(4)),
        ],
        q: [
          Number(q.x.toFixed(4)),
          Number(q.y.toFixed(4)),
          Number(q.z.toFixed(4)),
          Number(q.w.toFixed(4)),
        ],
      };
    });

    return {
      seed: this.seed,
      topLayer: this.topLayer,
      topLayerCount: this.topLayerSlots.length,
      topLayerSlots: [...this.topLayerSlots],
      maxFloorsReached: this.maxFloorsReached,
      totalMoves: this.totalMoves,
      blocks,
    };
  }

  public restoreSnapshot(snap: JengaTowerSnapshot) {
    if (!snap || !Array.isArray(snap.blocks) || snap.blocks.length === 0) return;

    if (this.blocks.length !== snap.blocks.length) {
      this.buildInitialTower(snap.seed);
    }

    this.seed = snap.seed;
    this.topLayer = snap.topLayer;
    this.topLayerSlots = [...snap.topLayerSlots];
    this.maxFloorsReached = snap.maxFloorsReached;
    this.totalMoves = snap.totalMoves;
    this.phase = 'idle';
    this.selectedBlockId = null;
    this.activePulling = false;
    this.collapseReported = false;
    this.pullResistance = 0;

    for (const bt of snap.blocks) {
      const blk = this.blocks.find((b) => b.id === bt.id);
      if (!blk) continue;
      blk.woodVariant = bt.woodVariant;
      blk.layer = bt.layer;
      blk.slot = bt.slot;
      blk.isExtracted = false;
      blk.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      blk.collider.setSensor(false);
      blk.collider.setFriction(blk.baseFriction);
      blk.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average);
      blk.body.setTranslation({ x: bt.p[0], y: bt.p[1], z: bt.p[2] }, true);
      blk.body.setRotation({ x: bt.q[0], y: bt.q[1], z: bt.q[2], w: bt.q[3] }, true);
      blk.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      blk.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      blk.body.sleep();
    }
  }

  /** Export compact flat poses for real-time 20Hz spectator streaming */
  public exportLivePoses(): number[] {
    const out: number[] = [];
    for (const blk of this.blocks) {
      if (blk.body.isSleeping() && !blk.isExtracted && blk.id !== this.selectedBlockId) {
        continue;
      }
      const p = blk.body.translation();
      const q = blk.body.rotation();
      out.push(
        blk.id,
        Math.round(p.x * 1000) / 1000,
        Math.round(p.y * 1000) / 1000,
        Math.round(p.z * 1000) / 1000,
        Math.round(q.x * 1000) / 1000,
        Math.round(q.y * 1000) / 1000,
        Math.round(q.z * 1000) / 1000,
        Math.round(q.w * 1000) / 1000
      );
    }
    return out;
  }

  public applyRemotePoses(poses: number[]) {
    for (let i = 0; i + 7 < poses.length; i += 8) {
      const id = poses[i];
      const blk = this.blocks[id];
      if (!blk) continue;
      blk.body.setTranslation({ x: poses[i + 1], y: poses[i + 2], z: poses[i + 3] }, true);
      blk.body.setRotation(
        { x: poses[i + 4], y: poses[i + 5], z: poses[i + 6], w: poses[i + 7] },
        true
      );
      blk.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      blk.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      blk.body.sleep();
    }
  }

  public getTowerTopY(): number {
    return TABLE_TOP_Y + (this.topLayer + 1) * BLOCK_HEIGHT;
  }

  public getPullAxis(): Vec3Like {
    return this.pullAxisWorld;
  }

  public getPullLateralAxis(): Vec3Like {
    return this.pullLateralAxis;
  }
}
