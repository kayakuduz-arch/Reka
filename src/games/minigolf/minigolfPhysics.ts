import type {
  HoleObstacle,
  HoleSurfacePatch,
  MinigolfBallState,
  MinigolfHoleSpec,
  MinigolfPlayerEntity,
  SurfaceZoneKind,
} from './types';

export const BALL_RADIUS = 0.115;
export const CUP_RADIUS = 0.255;
export const MAX_SHOT_SPEED = 11.4; // m/s at 100% power
export const STOP_SPEED_THRESHOLD = 0.085;
export const GRAVITY = 9.81;

export interface MinigolfPhysicsEvent {
  kind:
    | 'wall_wood'
    | 'wall_stone'
    | 'wall_metal'
    | 'wall_neon'
    | 'wall_candy'
    | 'bumper'
    | 'portal'
    | 'boost'
    | 'water'
    | 'oob'
    | 'cup_in';
  x: number;
  y: number;
  z: number;
  intensity: number;
}

export interface SurfaceSample {
  supported: boolean;
  y: number;
  nx: number;
  ny: number;
  nz: number;
  zone: SurfaceZoneKind;
  patch: HoleSurfacePatch | null;
}

/** Exact dynamic world center of a surface patch (including moving bridges) */
export function getPatchWorldCenter(
  p: HoleSurfacePatch,
  clockSec: number
): { cx: number; cz: number } {
  let cx = p.x;
  let cz = p.z;
  if (p.movingBridge) {
    const offset = Math.sin(clockSec * p.movingBridge.speed + p.movingBridge.phase) * p.movingBridge.amplitude;
    if (p.movingBridge.axis === 'x') cx += offset;
    else cz += offset;
  }
  return { cx, cz };
}

/** Sample highest valid surface directly under (x, z) at ball height y */
export function sampleHoleSurface(
  hole: MinigolfHoleSpec,
  x: number,
  y: number,
  z: number,
  clockSec: number
): SurfaceSample {
  let best: SurfaceSample | null = null;
  let bestPriority = -999;

  for (const p of hole.surfaces) {
    const { cx, cz } = getPatchWorldCenter(p, clockSec);
    const dx = x - cx;
    const dz = z - cz;
    const rot = p.rotY || 0;
    const cosR = rot ? Math.cos(-rot) : 1;
    const sinR = rot ? Math.sin(-rot) : 0;
    const lx = dx * cosR - dz * sinR;
    const lz = dx * sinR + dz * cosR;

    const inside = p.isCircle
      ? lx * lx + lz * lz <= p.hx * p.hx
      : Math.abs(lx) <= p.hx + 0.02 && Math.abs(lz) <= p.hz + 0.02;

    if (!inside) continue;

    const sx = p.slopeX || 0;
    const sz = p.slopeZ || 0;
    const surfY = p.y + lx * sx + lz * sz;

    // Ignore elevated spiral decks far above the ball
    if (surfY > y + 0.42) continue;

    // Priority: special overlay zones (boost/sand/ice/bridge) win over base grass, higher decks win over lower
    const zoneBonus =
      p.movingBridge ? 2.5 : p.zone === 'boost' || p.zone === 'sand' || p.zone === 'ice' ? 1.5 : p.zone === 'water' ? -1.0 : 0;
    const priority = surfY * 10 + zoneBonus;

    if (!best || priority > bestPriority) {
      const invLen = 1 / Math.hypot(-sx, 1, -sz);
      const lnx = -sx * invLen;
      const lny = invLen;
      const lnz = -sz * invLen;
      const nx = rot ? lnx * Math.cos(rot) - lnz * Math.sin(rot) : lnx;
      const nz = rot ? lnx * Math.sin(rot) + lnz * Math.cos(rot) : lnz;

      best = {
        supported: true,
        y: surfY,
        nx,
        ny: lny,
        nz,
        zone: p.zone,
        patch: p,
      };
      bestPriority = priority;
    }
  }

  if (best) return best;
  return { supported: false, y: hole.voidY - 1, nx: 0, ny: 1, nz: 0, zone: 'grass', patch: null };
}

/** Exact animated world pose of an obstacle at clockSec */
export function getObstacleDynamicPose(ob: HoleObstacle, clockSec: number) {
  if (ob.kind === 'windmill') {
    return { angle: clockSec * ob.speed + (ob.phase || 0) };
  }
  if (ob.kind === 'gate') {
    const slide = Math.sin(clockSec * ob.speed + (ob.phase || 0)) * ob.slideAmplitude;
    return { slide };
  }
  if (ob.kind === 'hammer') {
    const swingAngle = Math.sin(clockSec * ob.speed + (ob.phase || 0)) * 1.18;
    const angularVel = Math.cos(clockSec * ob.speed + (ob.phase || 0)) * 1.18 * ob.speed;
    return { swingAngle, angularVel };
  }
  return {};
}

function collideCircleWithSegment(
  ball: MinigolfBallState,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  radius: number,
  restitution: number,
  extraVx = 0,
  extraVz = 0
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return 0;

  let t = ((ball.x - x1) * vx + (ball.z - z1) * vz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const closestX = x1 + t * vx;
  const closestZ = z1 + t * vz;

  const dx = ball.x - closestX;
  const dz = ball.z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius || distSq < 1e-9) return 0;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = radius - dist;

  ball.x += nx * overlap;
  ball.z += nz * overlap;

  const relVx = ball.vx - extraVx;
  const relVz = ball.vz - extraVz;
  const vn = relVx * nx + relVz * nz;
  if (vn < 0) {
    const j = -(1 + restitution) * vn;
    ball.vx += nx * j;
    ball.vz += nz * j;
    return Math.abs(vn);
  }
  return 0;
}

export interface StepBallResult {
  isMoving: boolean;
  events: MinigolfPhysicsEvent[];
  penalized: boolean;
  sunkNow: boolean;
}

/**
 * Step a golf ball forward by dtSec using 240Hz fixed internal substeps for zero tunneling
 * and rock-solid slope, wall, obstacle, turntable, portal, and cup physics.
 */
export function stepMinigolfBall(
  ball: MinigolfBallState,
  hole: MinigolfHoleSpec,
  dtSec: number,
  clockSec: number
): StepBallResult {
  const events: MinigolfPhysicsEvent[] = [];
  if (ball.sunk) {
    return { isMoving: false, events, penalized: false, sunkNow: false };
  }

  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const subDt = 1 / 240;
  const steps = Math.max(1, Math.min(12, Math.round(clampedDt / subDt)));
  let penalized = false;
  let sunkNow = false;

  for (let s = 0; s < steps; s++) {
    const t = clockSec + s * subDt;
    if (ball.portalCooldown > 0) {
      ball.portalCooldown = Math.max(0, ball.portalCooldown - subDt);
    }

    const surf = sampleHoleSurface(hole, ball.x, ball.y, ball.z, t);
    const gravScale = surf.supported && surf.zone === 'low_gravity' ? 0.48 : 1.0;

    // 1. Water hazard check
    if (surf.supported && surf.zone === 'water' && ball.y <= surf.y + BALL_RADIUS + 0.08) {
      events.push({ kind: 'water', x: ball.x, y: surf.y, z: ball.z, intensity: 1 });
      resetBallToLastSafe(ball);
      penalized = true;
      break;
    }

    // 2. Vertical & surface slope physics
    if (surf.supported && ball.y <= surf.y + BALL_RADIUS + 0.045) {
      ball.y = surf.y + BALL_RADIUS;
      if (ball.vy < 0) ball.vy = 0;

      // Exact slope gravity projection along surface tangent
      const g = GRAVITY * gravScale;
      const gDotN = -g * surf.ny;
      const axSlope = -gDotN * surf.nx;
      const azSlope = -gDotN * surf.nz;
      ball.vx += axSlope * subDt;
      ball.vz += azSlope * subDt;

      // Surface friction & special zone mechanics (tuned for crisp realistic Mini Golf feel!)
      let damping = 0.36; // Manicured fairway turf (70% putt travels ~14-16m)
      if (surf.zone === 'sand') damping = 3.4; // Deep sand bunker slows ball strongly
      else if (surf.zone === 'ice') damping = 0.06; // Slick ice glides far!
      else if (surf.zone === 'low_gravity') damping = 0.24;

      // Apply linear rolling resistance + slight constant Coulomb rolling drag
      const speed = Math.hypot(ball.vx, ball.vz);
      if (speed > 0.0001) {
        const coulomb = surf.zone === 'ice' ? 0.035 : surf.zone === 'sand' ? 1.65 : 0.18;
        const drop = (speed * damping + coulomb) * subDt;
        const nextSpeed = Math.max(0, speed - drop);
        const ratio = nextSpeed / speed;
        ball.vx *= ratio;
        ball.vz *= ratio;
      }

      // Boost pad acceleration
      if (surf.zone === 'boost' && surf.patch?.boostDir) {
        const [bdx, bdz] = surf.patch.boostDir;
        const str = surf.patch.boostStrength || 13.0;
        ball.vx += bdx * str * subDt;
        ball.vz += bdz * str * subDt;
        if (s === 0 && Math.hypot(ball.vx, ball.vz) > 1.5) {
          events.push({ kind: 'boost', x: ball.x, y: ball.y, z: ball.z, intensity: 0.7 });
        }
      }

      // Rotating circular turntable carries & deflects ball tangentially!
      if (surf.patch?.turntableSpeed) {
        const { cx, cz } = getPatchWorldCenter(surf.patch, t);
        const omega = surf.patch.turntableSpeed;
        const rx = ball.x - cx;
        const rz = ball.z - cz;
        const dAng = omega * subDt;
        const ca = Math.cos(dAng);
        const sa = Math.sin(dAng);
        ball.x = cx + rx * ca - rz * sa;
        ball.z = cz + rx * sa + rz * ca;
        // Subtle tangential grip impart
        const tangVx = -omega * rz;
        const tangVz = omega * rx;
        ball.vx += (tangVx - ball.vx) * 0.42 * subDt;
        ball.vz += (tangVz - ball.vz) * 0.42 * subDt;
      }

      // Moving bridge carries ball smoothly with bridge velocity
      if (surf.patch?.movingBridge) {
        const mb = surf.patch.movingBridge;
        const bridgeVel = Math.cos(t * mb.speed + mb.phase) * mb.amplitude * mb.speed;
        if (mb.axis === 'x') ball.x += bridgeVel * subDt;
        else ball.z += bridgeVel * subDt;
      }
    } else {
      // Airborne / falling off edge
      ball.vy -= GRAVITY * gravScale * subDt;
    }

    // 3. Integrate position
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;
    ball.z += ball.vz * subDt;

    // 4. Out-of-bounds void check
    if (ball.y < hole.voidY) {
      events.push({ kind: 'oob', x: ball.x, y: ball.y, z: ball.z, intensity: 1 });
      resetBallToLastSafe(ball);
      penalized = true;
      break;
    }

    // 5. Wall collisions
    for (const w of hole.walls) {
      const wy = w.y ?? 0;
      const wh = w.height ?? 0.36;
      if (ball.y < wy - 0.15 || ball.y > wy + wh + BALL_RADIUS) continue;
      const thickness = (w.thickness ?? 0.12) * 0.5;
      const hitSpeed = collideCircleWithSegment(
        ball,
        w.x1,
        w.z1,
        w.x2,
        w.z2,
        BALL_RADIUS + thickness,
        w.material === 'metal' || w.material === 'neon' ? 0.84 : 0.76
      );
      if (hitSpeed > 0.35) {
        const matKind =
          w.material === 'stone'
            ? 'wall_stone'
            : w.material === 'metal'
              ? 'wall_metal'
              : w.material === 'neon'
                ? 'wall_neon'
                : w.material === 'candy'
                  ? 'wall_candy'
                  : 'wall_wood';
        events.push({ kind: matKind, x: ball.x, y: ball.y, z: ball.z, intensity: Math.min(1, hitSpeed / 6) });
      }
    }

    // 6. Active Dynamic Obstacles (Windmill, Gate, Hammer, Bumper, Portal)
    for (const ob of hole.obstacles) {
      if (ob.kind === 'bumper') {
        if (Math.abs(ball.y - (ob.y + BALL_RADIUS)) > 0.45) continue;
        const dx = ball.x - ob.x;
        const dz = ball.z - ob.z;
        const minD = ob.radius + BALL_RADIUS;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-8) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          ball.x = ob.x + nx * minD;
          ball.z = ob.z + nz * minD;
          const spd = Math.max(3.6, Math.hypot(ball.vx, ball.vz) * ob.power);
          ball.vx = nx * Math.min(MAX_SHOT_SPEED, spd);
          ball.vz = nz * Math.min(MAX_SHOT_SPEED, spd);
          events.push({ kind: 'bumper', x: ball.x, y: ball.y, z: ball.z, intensity: 1 });
        }
      } else if (ob.kind === 'portal') {
        if (ball.portalCooldown > 0) continue;
        if (Math.abs(ball.y - (ob.entryY + BALL_RADIUS)) > 0.4) continue;
        const dist = Math.hypot(ball.x - ob.entryX, ball.z - ob.entryZ);
        if (dist < ob.radius) {
          const spd = Math.max(2.6, Math.hypot(ball.vx, ball.vz));
          ball.x = ob.exitX;
          ball.y = ob.exitY + BALL_RADIUS;
          ball.z = ob.exitZ;
          ball.vy = 0;
          ball.vx = Math.sin(ob.exitAngle) * spd;
          ball.vz = -Math.cos(ob.exitAngle) * spd;
          ball.portalCooldown = 0.75;
          events.push({ kind: 'portal', x: ob.exitX, y: ob.exitY + 0.2, z: ob.exitZ, intensity: 1 });
        }
      } else if (ob.kind === 'gate') {
        if (Math.abs(ball.y - (ob.y + BALL_RADIUS)) > 0.45) continue;
        const { slide = 0 } = getObstacleDynamicPose(ob, t);
        const gx = ob.x + slide;
        const hitSpd = collideCircleWithSegment(
          ball,
          gx - ob.width / 2,
          ob.z,
          gx + ob.width / 2,
          ob.z,
          BALL_RADIUS + 0.08,
          0.8
        );
        if (hitSpd > 0.3) {
          events.push({ kind: 'wall_metal', x: ball.x, y: ball.y, z: ball.z, intensity: Math.min(1, hitSpd / 5) });
        }
      } else if (ob.kind === 'windmill') {
        // 4 rotating windmill blades sweep past the ground gap at (ob.x, ob.y, ob.z)
        if (Math.abs(ball.y - (ob.y + BALL_RADIUS)) > 0.45) continue;
        const { angle = 0 } = getObstacleDynamicPose(ob, t);
        // Check if any of the 4 blades is pointing downward (near bottom of rotation)
        for (let b = 0; b < 4; b++) {
          const ba = angle + (b * Math.PI) / 2;
          const bladeTipX = ob.x + Math.sin(ba) * ob.bladeLength;
          const bladeTipY = ob.y + 1.15 - Math.cos(ba) * ob.bladeLength;
          // When blade tip sweeps low across the fairway (bladeTipY < ob.y + 0.42), it blocks the passage!
          if (bladeTipY < ob.y + 0.42) {
            const hitSpd = collideCircleWithSegment(
              ball,
              bladeTipX - 0.16,
              ob.z,
              bladeTipX + 0.16,
              ob.z,
              BALL_RADIUS + 0.12,
              0.85,
              Math.cos(ba) * ob.bladeLength * ob.speed * 0.45,
              0
            );
            if (hitSpd > 0.25) {
              events.push({ kind: 'wall_wood', x: ball.x, y: ball.y, z: ball.z, intensity: 0.9 });
            }
          }
        }
      } else if (ob.kind === 'hammer') {
        if (Math.abs(ball.y - (ob.y + BALL_RADIUS)) > 0.45) continue;
        const { swingAngle = 0, angularVel = 0 } = getObstacleDynamicPose(ob, t);
        const headX = ob.x + Math.sin(swingAngle) * ob.armRadius;
        const headZ = ob.z;
        const headVx = Math.cos(swingAngle) * ob.armRadius * angularVel;
        const dx = ball.x - headX;
        const dz = ball.z - headZ;
        const minR = BALL_RADIUS + 0.22;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR && dSq > 1e-8) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          ball.x = headX + nx * minR;
          ball.z = headZ + nz * minR;
          ball.vx = ball.vx * 0.5 + headVx * 1.15 + nx * 2.4;
          ball.vz = ball.vz * 0.5 + nz * 2.4;
          events.push({ kind: 'wall_metal', x: ball.x, y: ball.y, z: ball.z, intensity: 1 });
        }
      }
    }

    // 7. Cup Capture Physics (lip-out if slamming way too fast, smooth pull-in otherwise!)
    const cupDx = ball.x - hole.cup[0];
    const cupDz = ball.z - hole.cup[2];
    const cupDist = Math.hypot(cupDx, cupDz);
    const cupDy = Math.abs(ball.y - (hole.cup[1] + BALL_RADIUS));
    const speedNow = Math.hypot(ball.vx, ball.vz);

    if (cupDist < CUP_RADIUS && cupDy < 0.25) {
      if (speedNow < 4.95) {
        // Gentle gravity rim pull into cup center
        if (cupDist < CUP_RADIUS * 0.78 || speedNow < 2.2) {
          ball.x = hole.cup[0];
          ball.y = hole.cup[1] - 0.04;
          ball.z = hole.cup[2];
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.sunk = true;
          sunkNow = true;
          events.push({ kind: 'cup_in', x: hole.cup[0], y: hole.cup[1], z: hole.cup[2], intensity: 1 });
          break;
        } else {
          // Rim gravity tug
          ball.vx -= (cupDx / Math.max(0.02, cupDist)) * 5.2 * subDt;
          ball.vz -= (cupDz / Math.max(0.02, cupDist)) * 5.2 * subDt;
        }
      }
    }
  }

  // Stop check on flat / gentle surfaces
  const finalSpeed = Math.hypot(ball.vx, ball.vz);
  const surfEnd = sampleHoleSurface(hole, ball.x, ball.y, ball.z, clockSec + clampedDt);
  const slopeMag = Math.hypot(surfEnd.nx, surfEnd.nz);
  const onTurntableOrBoost = Boolean(surfEnd.patch?.turntableSpeed || surfEnd.zone === 'boost');

  if (!ball.sunk && !penalized && surfEnd.supported && finalSpeed < STOP_SPEED_THRESHOLD && slopeMag < 0.06 && !onTurntableOrBoost) {
    ball.vx = 0;
    ball.vz = 0;
    ball.vy = 0;
    return { isMoving: false, events, penalized, sunkNow };
  }

  return { isMoving: !ball.sunk && !penalized, events, penalized, sunkNow };
}

export function resetBallToLastSafe(ball: MinigolfBallState) {
  ball.x = ball.lastSafeX;
  ball.y = ball.lastSafeY;
  ball.z = ball.lastSafeZ;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.strokesThisHole += 1; // +1 stroke hazard penalty
}

/** Apply a player's putt impulse to their ball */
export function strikeBall(ball: MinigolfBallState, angle: number, power: number) {
  const clampedP = Math.max(0.05, Math.min(1, power));
  ball.lastSafeX = ball.x;
  ball.lastSafeY = ball.y;
  ball.lastSafeZ = ball.z;
  const speed = clampedP * MAX_SHOT_SPEED;
  ball.vx = Math.sin(angle) * speed;
  ball.vz = -Math.cos(angle) * speed;
  ball.vy = 0;
  ball.strokesThisHole += 1;
}

/** Create fresh tee-off ball state for a hole */
export function createTeeBallState(hole: MinigolfHoleSpec, seatIndex = 0): MinigolfBallState {
  // Tiny horizontal tee offset so multiple players' balls are all cleanly visible at tee-off
  const lateralOffset = ((seatIndex % 3) - 1) * 0.22;
  const rowOffset = Math.floor(seatIndex / 3) * 0.22;
  const x = hole.tee[0] + lateralOffset;
  const y = hole.tee[1] + BALL_RADIUS;
  const z = hole.tee[2] + rowOffset;
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    lastSafeX: x,
    lastSafeY: y,
    lastSafeZ: z,
    sunk: false,
    strokesThisHole: 0,
    portalCooldown: 0,
  };
}

/**
 * Predict short directional aim guide (~0.45s ahead, including first bank bounce).
 * Deliberately short so it aids aiming without auto-solving timed obstacles!
 */
export function predictAimGuide(
  hole: MinigolfHoleSpec,
  ball: MinigolfBallState,
  angle: number,
  power: number,
  clockSec: number
): Array<[number, number, number]> {
  const sim: MinigolfBallState = { ...ball, portalCooldown: 99 };
  const speed = Math.max(0.15, Math.min(1, power)) * MAX_SHOT_SPEED;
  sim.vx = Math.sin(angle) * speed;
  sim.vz = -Math.cos(angle) * speed;
  sim.vy = 0;

  const pts: Array<[number, number, number]> = [[sim.x, sim.y, sim.z]];
  const totalPreviewSec = 0.22 + power * 0.34;
  const stepDt = 1 / 60;
  const steps = Math.round(totalPreviewSec / stepDt);

  for (let i = 0; i < steps; i++) {
    const res = stepMinigolfBall(sim, hole, stepDt, clockSec + i * stepDt);
    if (i % 2 === 0) pts.push([sim.x, sim.y + 0.02, sim.z]);
    if (!res.isMoving || res.penalized || res.sunkNow) break;
  }
  return pts;
}

/**
 * Official Fair Mini Golf Turn Order:
 * Among players who haven't sunk the ball yet, the player FARTHEST from the hole shoots next!
 * (With equal distances at tee-off, lowest seatIndex shoots first.)
 */
export function selectNextTurnPlayer(
  players: MinigolfPlayerEntity[],
  cup: [number, number, number]
): MinigolfPlayerEntity | null {
  const active = players.filter((p) => !p.ball.sunk);
  if (active.length === 0) return null;

  return active.reduce((farthest, candidate) => {
    const dFar = Math.hypot(farthest.ball.x - cup[0], farthest.ball.z - cup[2]);
    const dCand = Math.hypot(candidate.ball.x - cup[0], candidate.ball.z - cup[2]);
    if (Math.abs(dCand - dFar) > 0.06) {
      return dCand > dFar ? candidate : farthest;
    }
    return candidate.seatIndex < farthest.seatIndex ? candidate : farthest;
  });
}
