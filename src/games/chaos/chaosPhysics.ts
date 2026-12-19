import type {
  ChaosMapSpec,
  ChaosObstacleDef,
  ChaosPlatformDef,
  ChaosRacerRuntime,
} from './types';

export const RACER_RADIUS = 0.44;
export const RACER_HEIGHT = 1.15;
export const BASE_GRAVITY = 23.5; // Snappy arcade platformer gravity
export const MAX_RUN_SPEED = 8.4;
export const JUMP_VELOCITY = 9.8;

export interface ChaosInputState {
  moveX: number; // -1..1 relative to camera right
  moveZ: number; // -1..1 relative to camera forward (-1 = forward)
  jumpPressed: boolean;
  divePressed: boolean;
  slideHeld: boolean;
  grabHeld: boolean;
  cameraYaw: number; // radians
}

export interface ChaosPhysicsEvent {
  kind: 'jump' | 'dive' | 'bounce' | 'bonk' | 'portal' | 'laser' | 'hex_crack' | 'qualify' | 'respawn';
  racerId: string;
  x: number;
  y: number;
  z: number;
}

/** Runtime dynamic state for collapsible hex tiles, fake tiles, and seesaw tilt */
export interface ChaosWorldDynamicState {
  /** platformId -> timestamp when triggered (drops after 0.62s, respawns after 5.2s) */
  hexTriggeredAt: Map<string, number>;
  /** platformId -> current roll tilt in radians (for seesaws) */
  seesawTilt: Map<string, number>;
  /** racerId -> portal cooldown seconds */
  portalCooldown: Map<string, number>;
}

export function createChaosWorldDynamicState(): ChaosWorldDynamicState {
  return {
    hexTriggeredAt: new Map(),
    seesawTilt: new Map(),
    portalCooldown: new Map(),
  };
}

/** Exact world center of a platform at clockSec (including oscillating moving platforms) */
export function getPlatformPose(
  p: ChaosPlatformDef,
  clockSec: number,
  dyn: ChaosWorldDynamicState
): { x: number; y: number; z: number; vx: number; vy: number; vz: number; dropped: boolean; shaking: boolean; tiltX: number } {
  let x = p.x;
  let y = p.y;
  let z = p.z;
  let vx = 0;
  let vy = 0;
  let vz = 0;

  if (p.kind === 'moving' && p.moveAxis && p.moveAmp && p.moveSpeed) {
    const ph = clockSec * p.moveSpeed + (p.movePhase || 0);
    const off = Math.sin(ph) * p.moveAmp;
    const vel = Math.cos(ph) * p.moveAmp * p.moveSpeed;
    if (p.moveAxis === 'x') { x += off; vx = vel; }
    else if (p.moveAxis === 'y') { y += off; vy = vel; }
    else { z += off; vz = vel; }
  }

  let dropped = false;
  let shaking = false;
  if (p.kind === 'hex_collapse' || p.kind === 'fake_drop') {
    const trig = dyn.hexTriggeredAt.get(p.id);
    if (trig !== undefined) {
      const age = clockSec - trig;
      const dropDelay = p.kind === 'fake_drop' ? 0.14 : 0.62;
      if (age < dropDelay) {
        shaking = true;
      } else if (age < 5.4) {
        dropped = true;
        y -= Math.min(8, (age - dropDelay) * 10);
      } else {
        dyn.hexTriggeredAt.delete(p.id);
      }
    }
  }

  const tiltX = p.kind === 'seesaw' ? dyn.seesawTilt.get(p.id) || 0 : 0;
  return { x, y, z, vx, vy, vz, dropped, shaking, tiltX };
}

/** Exact obstacle dynamic state at clockSec */
export function getChaosObstaclePose(ob: ChaosObstacleDef, clockSec: number) {
  if (ob.kind === 'spinner') {
    return { angle: clockSec * ob.speed + (ob.phase || 0) };
  }
  if (ob.kind === 'hammer') {
    const swing = Math.sin(clockSec * ob.speed + (ob.phase || 0)) * 1.15;
    const swingVel = Math.cos(clockSec * ob.speed + (ob.phase || 0)) * 1.15 * ob.speed;
    return { swing, swingVel };
  }
  if (ob.kind === 'pusher') {
    const ph = clockSec * ob.speed + (ob.phase || 0);
    const off = Math.sin(ph) * ob.amplitude;
    const vel = Math.cos(ph) * ob.amplitude * ob.speed;
    return { off, vel };
  }
  if (ob.kind === 'boulder') {
    const span = Math.abs(ob.endZ - ob.startZ) || 1;
    const dir = ob.endZ >= ob.startZ ? 1 : -1;
    const cycleSec = span / Math.max(1, ob.speed);
    const prog = (((clockSec + (ob.phase || 0)) % cycleSec) + cycleSec) % cycleSec / cycleSec;
    return {
      x: ob.startX,
      y: ob.startY - prog * 2.2,
      z: ob.startZ + dir * prog * span,
      vz: dir * ob.speed,
      roll: prog * span / Math.max(0.2, ob.radius),
    };
  }
  if (ob.kind === 'laser') {
    const cyc = (((clockSec + (ob.phase || 0)) % ob.period) + ob.period) % ob.period;
    const active = cyc / ob.period < ob.duty;
    return { active };
  }
  return {};
}

/** Place racers in crisp staggered rows on the map's spawn pad */
export function resetRacersForMap(racers: ChaosRacerRuntime[], map: ChaosMapSpec) {
  const [sx, sy, sz] = map.spawnOrigin;
  const cols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(racers.length))));
  let slot = 0;

  for (const r of racers) {
    if (r.eliminated) continue;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const ox = (col - (cols - 1) / 2) * 1.55;
    const oz = row * 1.45 - 1.2;

    r.x = sx + ox;
    r.y = sy + 0.5;
    r.z = sz + oz;
    r.vx = 0;
    r.vy = 0;
    r.vz = 0;
    r.yaw = 0;
    r.grounded = true;
    r.coyoteTimer = 0;
    r.diveTimer = 0;
    r.diveCooldown = 0;
    r.slideTimer = 0;
    r.stunTimer = 0;
    r.climbTimer = 0;
    r.anim = 'idle';
    r.respawnX = r.x;
    r.respawnY = r.y + 0.4;
    r.respawnZ = r.z;
    r.progress = 0;
    r.qualified = false;
    r.finishRank = null;
    r.finishTimeMs = null;
    r.botLaneOffset = ((slot % 5) - 2) * 1.35;
    r.botJumpCooldown = 0;
    slot += 1;
  }
}

/** Smart AI bot input generator for solo/bot-filled chaotic 1–30 player tournaments! */
export function computeBotInput(
  bot: ChaosRacerRuntime,
  map: ChaosMapSpec,
  clockSec: number,
  dyn: ChaosWorldDynamicState
): ChaosInputState {
  if (map.archetype === 'survival') {
    // Stay near the center of the survival platform & hop over spinning bars!
    const toCenterX = -bot.x + Math.sin(clockSec * 0.7 + bot.seatIndex) * 3.8;
    const toCenterZ = -bot.z + Math.cos(clockSec * 0.7 + bot.seatIndex) * 3.8;
    const len = Math.hypot(toCenterX, toCenterZ) || 1;
    let jump = false;
    for (const ob of map.obstacles) {
      if (ob.kind === 'spinner') {
        const { angle = 0 } = getChaosObstaclePose(ob, clockSec);
        const dx = bot.x - ob.x;
        const dz = bot.z - ob.z;
        const d = Math.hypot(dx, dz);
        if (d < ob.length && Math.abs(bot.y - ob.y) < 1.3) {
          const a = Math.atan2(dz, dx);
          const rel = Math.abs(Math.sin(a - angle));
          if (rel < 0.25 && bot.grounded) jump = true;
        }
      }
    }
    return {
      moveX: (toCenterX / len) * 0.85,
      moveZ: (toCenterZ / len) * 0.85,
      jumpPressed: jump,
      divePressed: false,
      slideHeld: false,
      grabHeld: false,
      cameraYaw: 0,
    };
  }

  // Race / Climb / Crown Final: locate next solid platform ahead (-Z)
  let targetX = bot.botLaneOffset;
  let targetZ = map.finishZ;
  let bestAheadZ = -9999;
  let needJump = false;
  let needDive = false;

  if (map.crownPos && bot.z < map.crownPos[2] + 8) {
    targetX = map.crownPos[0];
    targetZ = map.crownPos[2];
    if (Math.hypot(bot.x - targetX, bot.z - targetZ) < 4.5 && bot.grounded) {
      needJump = true;
      needDive = true;
    }
  } else {
    for (const p of map.platforms) {
      if (p.kind === 'fake_drop') continue;
      const pose = getPlatformPose(p, clockSec, dyn);
      if (pose.dropped) continue;
      if (pose.z < bot.z - 1.2 && pose.z > bestAheadZ) {
        bestAheadZ = pose.z;
        targetX = pose.x + Math.max(-p.hx * 0.65, Math.min(p.hx * 0.65, bot.botLaneOffset));
        targetZ = pose.z - p.hz * 0.55;
      }
    }
  }

  const dx = targetX - bot.x;
  const dz = targetZ - bot.z;
  const dist = Math.hypot(dx, dz) || 1;
  const moveX = dx / dist;
  const moveZ = dz / dist;

  // Check if ground ahead is a gap -> jump!
  if (bot.grounded && bot.botJumpCooldown <= 0) {
    const probeX = bot.x + moveX * 1.65;
    const probeZ = bot.z + moveZ * 1.65;
    let supportedAhead = false;
    for (const p of map.platforms) {
      const pose = getPlatformPose(p, clockSec, dyn);
      if (pose.dropped) continue;
      if (Math.abs(probeX - pose.x) <= p.hx + 0.3 && Math.abs(probeZ - pose.z) <= p.hz + 0.3) {
        supportedAhead = true;
        break;
      }
    }
    if (!supportedAhead) {
      needJump = true;
      bot.botJumpCooldown = 0.55;
    }
  }

  // Dodge low spinners by jumping
  for (const ob of map.obstacles) {
    if (ob.kind === 'spinner' && bot.grounded && bot.botJumpCooldown <= 0) {
      const d = Math.hypot(bot.x - ob.x, bot.z - ob.z);
      if (d < ob.length && Math.abs(bot.y - ob.y) < 1.35) {
        needJump = true;
        bot.botJumpCooldown = 0.7;
      }
    }
  }

  return {
    moveX,
    moveZ,
    jumpPressed: needJump,
    divePressed: needDive,
    slideHeld: false,
    grabHeld: true,
    cameraYaw: 0,
  };
}

/**
 * Step a single racer's 3D physics + obstacle collisions for dtSec!
 */
export function stepChaosRacer(
  r: ChaosRacerRuntime,
  input: ChaosInputState,
  map: ChaosMapSpec,
  dyn: ChaosWorldDynamicState,
  dtSec: number,
  clockSec: number,
  onEvent: (ev: ChaosPhysicsEvent) => void
) {
  if (r.eliminated || r.qualified) {
    if (r.qualified) r.anim = 'victory';
    else r.anim = 'eliminated';
    return;
  }

  const dt = Math.min(0.04, Math.max(0.001, dtSec));
  r.coyoteTimer = Math.max(0, r.coyoteTimer - dt);
  r.diveTimer = Math.max(0, r.diveTimer - dt);
  r.diveCooldown = Math.max(0, r.diveCooldown - dt);
  r.slideTimer = Math.max(0, r.slideTimer - dt);
  r.stunTimer = Math.max(0, r.stunTimer - dt);
  r.climbTimer = Math.max(0, r.climbTimer - dt);
  r.botJumpCooldown = Math.max(0, r.botJumpCooldown - dt);
  const pCool = dyn.portalCooldown.get(r.id) || 0;
  if (pCool > 0) dyn.portalCooldown.set(r.id, Math.max(0, pCool - dt));

  // Camera-relative world movement direction
  const cosC = Math.cos(input.cameraYaw);
  const sinC = Math.sin(input.cameraYaw);
  const wishX = input.moveX * cosC + input.moveZ * sinC;
  const wishZ = -input.moveX * sinC + input.moveZ * cosC;
  const wishMag = Math.min(1, Math.hypot(wishX, wishZ));
  const dirX = wishMag > 0.05 ? wishX / Math.max(wishMag, 1e-4) : 0;
  const dirZ = wishMag > 0.05 ? wishZ / Math.max(wishMag, 1e-4) : 0;

  let surfaceFriction = 10.5;
  let localGravScale = map.gravityScale;

  // 1. Apply horizontal steering when not stunned or mid-dive
  if (r.stunTimer <= 0 && r.diveTimer <= 0) {
    const slideBoost = input.slideHeld && r.grounded ? 1.24 : 1.0;
    if (input.slideHeld && r.grounded && wishMag > 0.2) {
      r.slideTimer = 0.12;
    }
    const targetSpeed = MAX_RUN_SPEED * wishMag * slideBoost;
    const accel = r.grounded ? surfaceFriction : 4.2; // crisp ground response + natural air control!
    const tvx = dirX * targetSpeed;
    const tvz = dirZ * targetSpeed;
    const blend = Math.min(1, accel * dt);
    r.vx += (tvx - r.vx) * blend;
    r.vz += (tvz - r.vz) * blend;

    if (wishMag > 0.1) {
      const targetYaw = Math.atan2(dirX, dirZ);
      let diff = targetYaw - r.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      r.yaw += diff * Math.min(1, 12 * dt);
    }
  }

  // 2. Jump (with coyote time!)
  if (input.jumpPressed && (r.grounded || r.coyoteTimer > 0) && r.stunTimer <= 0) {
    r.vy = JUMP_VELOCITY * (localGravScale < 0.8 ? 0.92 : 1.0);
    r.grounded = false;
    r.coyoteTimer = 0;
    onEvent({ kind: 'jump', racerId: r.id, x: r.x, y: r.y, z: r.z });
  }

  // 3. Forward Dive / Lunge (classic Fall Guys air/ground lunge!)
  if (input.divePressed && r.diveCooldown <= 0 && r.stunTimer <= 0) {
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    r.vx = fx * 11.4;
    r.vz = fz * 11.4;
    r.vy = Math.max(r.vy, 3.8);
    r.grounded = false;
    r.diveTimer = 0.42;
    r.diveCooldown = 1.05;
    onEvent({ kind: 'dive', racerId: r.id, x: r.x, y: r.y, z: r.z });
  }

  // 4. Gravity & position integration
  r.vy -= BASE_GRAVITY * localGravScale * dt;
  const prevY = r.y;
  r.x += r.vx * dt;
  r.y += r.vy * dt;
  r.z += r.vz * dt;

  // 5. Platform collisions, moving decks, conveyors, rotating discs, bounce drums, hex collapse, seesaws!
  let landed = false;
  for (const p of map.platforms) {
    const pose = getPlatformPose(p, clockSec, dyn);
    if (pose.dropped) continue;

    const dx = r.x - pose.x;
    const dz = r.z - pose.z;
    const insideXZ = p.isCircle
      ? dx * dx + dz * dz <= (p.hx + RACER_RADIUS * 0.45) ** 2
      : p.isHex
        ? dx * dx + dz * dz <= (p.hx * 0.98 + RACER_RADIUS * 0.35) ** 2
        : Math.abs(dx) <= p.hx + RACER_RADIUS * 0.35 && Math.abs(dz) <= p.hz + RACER_RADIUS * 0.35;

    if (!insideXZ) {
      // Check Ledge Grab / Mantle if falling slightly below platform lip while holding grab/moving forward!
      if (
        !r.grounded &&
        r.vy < 1.2 &&
        r.vy > -9 &&
        input.grabHeld &&
        r.stunTimer <= 0 &&
        !p.isCircle &&
        Math.abs(dx) <= p.hx + RACER_RADIUS + 0.25 &&
        Math.abs(dz) <= p.hz + RACER_RADIUS + 0.25
      ) {
        const topY = pose.y + p.hy;
        if (r.y < topY && r.y > topY - 1.05) {
          r.y = topY + 0.15;
          r.vy = 5.4;
          r.climbTimer = 0.26;
          r.x += Math.sign(pose.x - r.x) * 0.28;
          r.z += Math.sign(pose.z - r.z) * 0.28;
        }
      }
      continue;
    }

    const slopeOff = (p.slopeZ || 0) * dz + (p.slopeX || 0) * dx + pose.tiltX * dx;
    const topY = pose.y + p.hy + slopeOff;

    if (prevY >= topY - 0.55 && r.y <= topY + 0.16 && r.vy <= 1.6) {
      r.y = topY;
      r.vy = Math.max(0, pose.vy);
      landed = true;

      // Carry on moving platforms
      r.x += pose.vx * dt;
      r.z += pose.vz * dt;

      // Checkpoint update
      if (p.isCheckpoint) {
        r.respawnX = pose.x + Math.max(-p.hx * 0.5, Math.min(p.hx * 0.5, dx));
        r.respawnY = topY + 0.8;
        r.respawnZ = pose.z + Math.max(-p.hz * 0.4, Math.min(p.hz * 0.4, dz));
      }

      // Finish line platform capture (for non-Crown races)
      if (p.isFinish && !map.crownPos) {
        r.qualified = true;
        r.progress = 1;
        onEvent({ kind: 'qualify', racerId: r.id, x: r.x, y: r.y, z: r.z });
      }

      // Platform-specific physics behaviors
      if (p.kind === 'bounce_drum') {
        r.vy = p.bouncePower || 14.5;
        landed = false;
        onEvent({ kind: 'bounce', racerId: r.id, x: r.x, y: r.y, z: r.z });
      } else if (p.kind === 'conveyor' && p.conveyorDir && p.conveyorSpeed) {
        r.x += p.conveyorDir[0] * p.conveyorSpeed * dt;
        r.z += p.conveyorDir[1] * p.conveyorSpeed * dt;
      } else if (p.kind === 'rotating_disc' && p.spinSpeed) {
        const dAng = p.spinSpeed * dt;
        const ca = Math.cos(dAng);
        const sa = Math.sin(dAng);
        const rx = r.x - pose.x;
        const rz = r.z - pose.z;
        r.x = pose.x + rx * ca - rz * sa;
        r.z = pose.z + rx * sa + rz * ca;
      } else if (p.kind === 'hex_collapse' || p.kind === 'fake_drop') {
        if (!dyn.hexTriggeredAt.has(p.id)) {
          dyn.hexTriggeredAt.set(p.id, clockSec);
          onEvent({ kind: 'hex_crack', racerId: r.id, x: pose.x, y: topY, z: pose.z });
        }
      } else if (p.kind === 'seesaw') {
        const curTilt = dyn.seesawTilt.get(p.id) || 0;
        const targetTilt = Math.max(-0.34, Math.min(0.34, (dx / Math.max(1, p.hx)) * 0.34));
        dyn.seesawTilt.set(p.id, curTilt + (targetTilt - curTilt) * Math.min(1, 2.2 * dt));
        // Slide slightly downhill along seesaw tilt
        r.vx += Math.sin(curTilt) * 11 * dt;
      } else if (p.kind === 'ice') {
        surfaceFriction = 1.6; // Slippery!
        if (p.slopeZ) r.vz += p.slopeZ * 12 * dt;
      } else if (p.kind === 'slime') {
        r.vx *= Math.pow(0.28, dt);
        r.vz *= Math.pow(0.28, dt);
      } else if (p.kind === 'low_gravity') {
        localGravScale = 0.52;
      }

      break;
    }
  }

  r.grounded = landed;
  if (landed) r.coyoteTimer = 0.13;

  // 6. Real Physical Obstacle Collisions!
  for (const ob of map.obstacles) {
    if (ob.kind === 'spinner') {
      if (Math.abs(r.y + 0.5 - ob.y) > 1.1) continue;
      const { angle = 0 } = getChaosObstaclePose(ob, clockSec);
      const blades = ob.blades || 2;
      for (let b = 0; b < blades; b++) {
        const ba = angle + (b * Math.PI * 2) / blades;
        const bx = Math.cos(ba);
        const bz = Math.sin(ba);
        const rx = r.x - ob.x;
        const rz = r.z - ob.z;
        const proj = rx * bx + rz * bz;
        if (proj >= 0 && proj <= ob.length) {
          const perpX = rx - bx * proj;
          const perpZ = rz - bz * proj;
          const perpDist = Math.hypot(perpX, perpZ);
          if (perpDist < RACER_RADIUS + 0.32) {
            // Sweeper bar slams the character flying in tangential direction!
            const tangX = -bz * Math.sign(ob.speed);
            const tangZ = bx * Math.sign(ob.speed);
            const knock = 11.5 + Math.abs(ob.speed) * 2.2;
            r.vx = tangX * knock;
            r.vz = tangZ * knock;
            r.vy = 6.5;
            r.grounded = false;
            r.stunTimer = 0.55;
            onEvent({ kind: 'bonk', racerId: r.id, x: r.x, y: r.y + 0.5, z: r.z });
          }
        }
      }
    } else if (ob.kind === 'hammer') {
      const { swing = 0, swingVel = 0 } = getChaosObstaclePose(ob, clockSec);
      const hx = ob.x + Math.sin(swing) * ob.armLength;
      const hy = ob.y - Math.cos(swing) * ob.armLength;
      const hz = ob.z;
      const d = Math.hypot(r.x - hx, r.y + 0.5 - hy, r.z - hz);
      if (d < RACER_RADIUS + 0.92) {
        const dir = Math.sign(swingVel) || 1;
        r.vx = dir * 14.5;
        r.vy = 7.8;
        r.vz += (r.z >= hz ? 1 : -1) * 4.5;
        r.grounded = false;
        r.stunTimer = 0.65;
        onEvent({ kind: 'bonk', racerId: r.id, x: r.x, y: r.y + 0.5, z: r.z });
      }
    } else if (ob.kind === 'fan') {
      const d = Math.hypot(r.x - ob.x, r.z - ob.z);
      if (d < ob.radius && Math.abs(r.y - ob.y) < 5.5) {
        const falloff = 1 - (d / ob.radius) * 0.45;
        r.vx += ob.dirX * ob.strength * falloff * dt;
        r.vy += ob.dirY * ob.strength * falloff * dt;
        r.vz += ob.dirZ * ob.strength * falloff * dt;
        if (ob.dirY > 0.5) r.grounded = false;
      }
    } else if (ob.kind === 'pusher') {
      const { off = 0, vel = 0 } = getChaosObstaclePose(ob, clockSec);
      const px = ob.x + (ob.axis === 'x' ? off : 0);
      const pz = ob.z + (ob.axis === 'z' ? off : 0);
      if (
        Math.abs(r.x - px) < ob.hx + RACER_RADIUS &&
        Math.abs(r.y + 0.5 - ob.y) < ob.hy + 0.5 &&
        Math.abs(r.z - pz) < ob.hz + RACER_RADIUS
      ) {
        const pushDir = ob.axis === 'x' ? Math.sign(vel || r.x - px || 1) : Math.sign(vel || r.z - pz || 1);
        if (ob.axis === 'x') {
          r.vx = pushDir * Math.max(10.5, Math.abs(vel) * 1.4);
          r.x = px + Math.sign(r.x - px || pushDir) * (ob.hx + RACER_RADIUS + 0.08);
        } else {
          r.vz = pushDir * Math.max(10.5, Math.abs(vel) * 1.4);
          r.z = pz + Math.sign(r.z - pz || pushDir) * (ob.hz + RACER_RADIUS + 0.08);
        }
        r.vy = 5.0;
        r.stunTimer = 0.45;
        onEvent({ kind: 'bonk', racerId: r.id, x: r.x, y: r.y + 0.5, z: r.z });
      }
    } else if (ob.kind === 'boulder') {
      const bp = getChaosObstaclePose(ob, clockSec);
      const d = Math.hypot(r.x - (bp.x || 0), r.y + 0.5 - (bp.y || 0), r.z - (bp.z || 0));
      if (d < ob.radius + RACER_RADIUS) {
        const nx = (r.x - (bp.x || 0)) / Math.max(0.1, d);
        r.vx = nx * 10.5;
        r.vz = (bp.vz || 8) * 1.1;
        r.vy = 6.2;
        r.grounded = false;
        r.stunTimer = 0.6;
        onEvent({ kind: 'bonk', racerId: r.id, x: r.x, y: r.y + 0.5, z: r.z });
      }
    } else if (ob.kind === 'laser') {
      const { active } = getChaosObstaclePose(ob, clockSec);
      if (
        active &&
        Math.abs(r.x - ob.x) < ob.width / 2 + RACER_RADIUS &&
        Math.abs(r.y + 0.5 - ob.y) < 1.1 &&
        Math.abs(r.z - ob.z) < 0.75
      ) {
        r.vz = 11.5;
        r.vy = 7.2;
        r.grounded = false;
        r.stunTimer = 0.55;
        onEvent({ kind: 'laser', racerId: r.id, x: r.x, y: r.y + 0.5, z: r.z });
      }
    } else if (ob.kind === 'portal') {
      if ((dyn.portalCooldown.get(r.id) || 0) <= 0) {
        const d = Math.hypot(r.x - ob.entryX, r.y + 0.5 - ob.entryY, r.z - ob.entryZ);
        if (d < ob.radius + 0.35) {
          r.x = ob.exitX;
          r.y = ob.exitY;
          r.z = ob.exitZ;
          r.vy = 4.5;
          dyn.portalCooldown.set(r.id, 1.4);
          onEvent({ kind: 'portal', racerId: r.id, x: ob.exitX, y: ob.exitY, z: ob.exitZ });
        }
      }
    }
  }

  // 7. Floating Golden Crown Grab (Volcano Crown #25 & Crownfall Coliseum #30!)
  if (map.crownPos) {
    const [cx, cy, cz] = map.crownPos;
    const crownY = cy + Math.sin(clockSec * 2.4) * 0.55;
    const distCrown = Math.hypot(r.x - cx, r.y + 0.6 - crownY, r.z - cz);
    if (distCrown < 1.85) {
      r.qualified = true;
      r.progress = 1;
      onEvent({ kind: 'qualify', racerId: r.id, x: cx, y: crownY, z: cz });
    }
  }

  // 8. Progress computation (0..1)
  if (map.archetype !== 'survival') {
    const startZ = map.spawnOrigin[2];
    const span = Math.max(1, startZ - map.finishZ);
    r.progress = Math.max(0, Math.min(0.99, (startZ - r.z) / span));
  }

  // 9. Void fall: Survival eliminates immediately; Race respawns cleanly at last checkpoint!
  if (r.y < map.voidY) {
    if (map.archetype === 'survival') {
      r.eliminated = true;
      r.anim = 'eliminated';
      onEvent({ kind: 'respawn', racerId: r.id, x: r.x, y: r.y, z: r.z });
    } else {
      r.x = r.respawnX;
      r.y = r.respawnY;
      r.z = r.respawnZ;
      r.vx = 0;
      r.vy = 0;
      r.vz = 0;
      r.stunTimer = 0.2;
      onEvent({ kind: 'respawn', racerId: r.id, x: r.x, y: r.y, z: r.z });
    }
  }

  // 10. Resolve expressive character animation state
  if (r.stunTimer > 0.18) r.anim = 'knockback';
  else if (r.stunTimer > 0) r.anim = 'getup';
  else if (r.climbTimer > 0) r.anim = 'climb';
  else if (r.diveTimer > 0) r.anim = 'dive';
  else if (!r.grounded) r.anim = r.vy > 0.5 ? 'jump' : 'fall';
  else if (r.slideTimer > 0) r.anim = 'slide';
  else if (Math.hypot(r.vx, r.vz) > 0.8) r.anim = 'run';
  else r.anim = 'idle';
}
