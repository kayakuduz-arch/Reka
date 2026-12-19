import {
  BACKBOARD_CENTER_Y,
  BACKBOARD_H,
  BACKBOARD_W,
  BACKBOARD_Z,
  BALL_RADIUS,
  BASKETBALL_SKILLS,
  COURT_HALF_W,
  COURT_MAX_Z,
  COURT_MIN_Z,
  HOOP_X,
  HOOP_Y,
  HOOP_Z,
  RIM_RADIUS,
  SPECIAL_MOVES_CATALOG,
  THREE_POINT_RADIUS,
} from './basketballCourts';
import type {
  BasketballBallRuntime,
  BasketballDunkType,
  BasketballPassType,
  BasketballPlayerRuntime,
  BasketballShotAnimType,
  BasketballSpecialMove,
  BasketballTeam,
  BasketballTimingRating,
} from './types';

export const BASKETBALL_GRAVITY = 15.2;

export interface BasketballInputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (-1 = toward hoop)
  sprintHeld: boolean;
  defendHeld: boolean;
  shootHeld: boolean;
  shootJustReleased: boolean;
  passPressed: boolean;
  alleyOopPressed: boolean;
  dunkPressed: boolean;
  specialMovePressed: BasketballSpecialMove | null;
  blockPressed: boolean;
  stealPressed: boolean;
  skillPressed: boolean;
}

export interface BasketballPhysicsEvent {
  kind:
    | 'dribble'
    | 'squeak'
    | 'shoot'
    | 'pass'
    | 'swish'
    | 'rim_hit'
    | 'backboard_hit'
    | 'dunk'
    | 'block'
    | 'steal'
    | 'foul'
    | 'ankle_break'
    | 'score'
    | 'miss';
  playerId?: string;
  team?: BasketballTeam;
  points?: number;
  label?: string;
  x: number;
  y: number;
  z: number;
}

export function createInitialBall(): BasketballBallRuntime {
  return {
    x: 0,
    y: 1.0,
    z: 1.5,
    vx: 0,
    vy: 0,
    vz: 0,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    state: 'loose',
    ownerId: null,
    lastTouchId: null,
    lastTouchTeam: null,
    assistCandidateId: null,
    passTargetId: null,
    passType: 'chest',
    shotPointsValue: 2,
    shotTouchedRim: false,
    shotTouchedBackboard: false,
    shotScored: false,
    shotTiming: null,
    shotClockSec: 14,
    prevY: 1.0,
    netRipple: 0,
  };
}

export function distToHoop(x: number, z: number): number {
  return Math.hypot(x - HOOP_X, z - HOOP_Z);
}

export function isThreePointer(x: number, z: number): boolean {
  return distToHoop(x, z) >= THREE_POINT_RADIUS || Math.abs(x) >= 5.65;
}

export function evaluateShotTiming(
  meterVal: number,
  hasPrecisionSkill: boolean
): { rating: BasketballTimingRating; errorScale: number; label: string } {
  const sweetSpot = 0.78;
  const diff = Math.abs(meterVal - sweetSpot);
  const perfectTol = hasPrecisionSkill ? 0.085 : 0.055;
  const goodTol = hasPrecisionSkill ? 0.19 : 0.145;
  if (diff <= perfectTol) {
    return { rating: 'perfect', errorScale: 0.04, label: 'MÜKEMMEL!' };
  }
  if (diff <= goodTol) {
    return { rating: 'good', errorScale: 0.22, label: 'İYİ ZAMANLAMA' };
  }
  if (meterVal < sweetSpot) {
    return { rating: 'early', errorScale: 0.62, label: 'ERKEN BIRAKTIN' };
  }
  return { rating: 'late', errorScale: 0.66, label: 'GEÇ BIRAKTIN' };
}

export function pickContextualShotAnim(p: BasketballPlayerRuntime): BasketballShotAnimType {
  const speed = Math.hypot(p.vx, p.vz);
  if (p.activeMove === 'step_back') return 'fadeaway';
  if (Math.abs(p.x) > 5.0 && p.z < -3.5) return 'corner_quick';
  if (speed > 2.8) return 'pull_up';
  const d = distToHoop(p.x, p.z);
  if (d < 2.8) return 'one_hand';
  if (d > 7.5) return 'two_hand';
  return 'jump_shot';
}

export function pickContextualDunk(
  p: BasketballPlayerRuntime,
  isAlleyOop: boolean
): BasketballDunkType {
  if (isAlleyOop) return 'alley_oop';
  const speed = Math.hypot(p.vx, p.vz);
  if (Math.abs(p.x) > 1.7) return 'reverse';
  if (speed > 5.4) return p.cosmetics.dunkStyle || 'running';
  return p.cosmetics.dunkStyle || 'one_hand';
}

/**
 * Compute exact ballistic launch velocity so the basketball physically arcs toward the hoop!
 * Real backboard/rim/net physics decides whether it swishes, banks in, rattles in, or rims out!
 */
export function launchPhysicalShot(
  shooter: BasketballPlayerRuntime,
  ball: BasketballBallRuntime,
  timingValue: number,
  defenders: BasketballPlayerRuntime[],
  overridePoints?: 1 | 2 | 3 | 4,
  onEvent?: (ev: BasketballPhysicsEvent) => void
) {
  const hasPrecision =
    shooter.cosmetics.activeSkill === 'precision_shot' && shooter.skillActiveTimer > 0;
  const evalRes = evaluateShotTiming(timingValue, hasPrecision);

  // Check nearest defender contest penalty
  let contestPenalty = 0;
  for (const def of defenders) {
    if (def.team === shooter.team) continue;
    const dd = Math.hypot(def.x - shooter.x, def.z - shooter.z);
    if (dd < 1.9) {
      const bonus = def.anim === 'block_jump' ? 0.34 : def.defending ? 0.2 : 0.1;
      contestPenalty = Math.max(contestPenalty, bonus * (1 - dd / 2.1));
    }
  }

  const startX = shooter.x;
  const startY = shooter.y + 2.18 * shooter.cosmetics.heightScale;
  const startZ = shooter.z;

  const horizDist = Math.hypot(HOOP_X - startX, HOOP_Z - startZ);
  // Flight time scales naturally with distance (0.58s close -> 1.25s deep 4pt)
  const flightT = Math.max(0.56, Math.min(1.32, 0.44 + horizDist * 0.088));

  // Target rim center with realistic spread based on timing + contest + distance
  // Even perfect timing has tiny physical variance + distance effect!
  const spread =
    evalRes.errorScale * (0.34 + horizDist * 0.032) + contestPenalty * 0.45;
  const dirSign = timingValue < 0.78 ? -1 : 1;
  // Slightly short on early, slightly long on late, slight lateral wobble
  const aimOffsetZ = dirSign * spread * 0.65 + (Math.random() - 0.5) * spread * 0.38;
  const aimOffsetX = (Math.random() - 0.5) * spread * 0.55;

  const targetX = HOOP_X + aimOffsetX;
  const targetY = HOOP_Y + 0.08;
  const targetZ = HOOP_Z + aimOffsetZ;

  const vx = (targetX - startX) / flightT;
  const vz = (targetZ - startZ) / flightT;
  const vy = (targetY - startY + 0.5 * BASKETBALL_GRAVITY * flightT * flightT) / flightT;

  ball.x = startX;
  ball.y = startY;
  ball.z = startZ;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  ball.prevY = startY;
  ball.spinX = -11.5; // Realistic backspin!
  ball.spinY = 0;
  ball.spinZ = (Math.random() - 0.5) * 1.4;
  ball.state = 'shot';
  ball.ownerId = null;
  ball.lastTouchId = shooter.id;
  ball.lastTouchTeam = shooter.team;
  ball.shotPointsValue = overridePoints ?? (isThreePointer(shooter.x, shooter.z) ? 3 : 2);
  ball.shotTouchedRim = false;
  ball.shotTouchedBackboard = false;
  ball.shotScored = false;
  ball.shotTiming = evalRes.rating;

  shooter.stats.shotsAttempted += 1;
  shooter.shotsTaken += 1;
  shooter.anim = 'shoot_release';
  shooter.animTime = 0;
  shooter.vy = Math.max(shooter.vy, 4.4);
  shooter.grounded = false;
  shooter.shotMeterActive = false;
  shooter.yaw = Math.atan2(HOOP_X - shooter.x, HOOP_Z - shooter.z);

  onEvent?.({
    kind: 'shoot',
    playerId: shooter.id,
    team: shooter.team,
    label: evalRes.label,
    x: startX,
    y: startY,
    z: startZ,
  });
}

/** Pass the basketball physically to a teammate (chest / bounce / lob / alley-oop) */
export function launchPhysicalPass(
  passer: BasketballPlayerRuntime,
  target: BasketballPlayerRuntime,
  ball: BasketballBallRuntime,
  passType: BasketballPassType,
  onEvent?: (ev: BasketballPhysicsEvent) => void
) {
  const isAlley = passType === 'alley_oop';
  const destX = isAlley ? HOOP_X + (target.x > 0 ? 0.55 : -0.55) : target.x + target.vx * 0.22;
  const destY = isAlley ? HOOP_Y + 0.25 : 1.35;
  const destZ = isAlley ? HOOP_Z + 0.95 : target.z + target.vz * 0.22;

  const startX = passer.x;
  const startY = passer.y + 1.35;
  const startZ = passer.z;
  const dist = Math.hypot(destX - startX, destZ - startZ);
  const flightT = isAlley
    ? Math.max(0.45, Math.min(0.85, dist * 0.085))
    : passType === 'fast'
      ? Math.max(0.22, dist * 0.042)
      : Math.max(0.28, dist * 0.056);

  ball.x = startX;
  ball.y = startY;
  ball.z = startZ;
  ball.vx = (destX - startX) / flightT;
  ball.vz = (destZ - startZ) / flightT;
  ball.vy =
    passType === 'bounce'
      ? -2.8
      : (destY - startY + 0.5 * BASKETBALL_GRAVITY * flightT * flightT) / flightT;
  ball.state = 'pass';
  ball.ownerId = null;
  ball.lastTouchId = passer.id;
  ball.lastTouchTeam = passer.team;
  ball.assistCandidateId = passer.id;
  ball.passTargetId = target.id;
  ball.passType = passType;

  passer.anim = 'pass';
  passer.animTime = 0;
  passer.yaw = Math.atan2(destX - passer.x, destZ - passer.z);

  onEvent?.({
    kind: 'pass',
    playerId: passer.id,
    team: passer.team,
    label: isAlley ? 'ALLEY-OOP PASI!' : 'PAS',
    x: startX,
    y: startY,
    z: startZ,
  });
}

/** Step player kinematics, dribbling, special moves, dunks, blocks & steals */
export function stepBasketballPlayer(
  p: BasketballPlayerRuntime,
  input: BasketballInputState,
  allPlayers: BasketballPlayerRuntime[],
  ball: BasketballBallRuntime,
  dt: number,
  isShootout: boolean,
  onEvent: (ev: BasketballPhysicsEvent) => void
) {
  p.animTime += dt;
  p.blockCooldown = Math.max(0, p.blockCooldown - dt);
  p.stealCooldown = Math.max(0, p.stealCooldown - dt);
  p.skillCooldown = Math.max(0, p.skillCooldown - dt);
  p.skillActiveTimer = Math.max(0, p.skillActiveTimer - dt);
  p.stunTimer = Math.max(0, p.stunTimer - dt);
  p.moveTimer = Math.max(0, p.moveTimer - dt);
  if (p.moveTimer <= 0) p.activeMove = null;

  // Activate balanced active skill
  if (input.skillPressed && p.skillCooldown <= 0) {
    const sk = BASKETBALL_SKILLS.find((s) => s.id === p.cosmetics.activeSkill) || BASKETBALL_SKILLS[0];
    p.skillCooldown = sk.cooldownSec;
    p.skillActiveTimer = sk.durationSec;
  }

  const hasBall = ball.ownerId === p.id;
  const speedSkill = p.cosmetics.activeSkill === 'speed_burst' && p.skillActiveTimer > 0 ? 1.24 : 1.0;
  const leapSkill = p.cosmetics.activeSkill === 'high_leap' && p.skillActiveTimer > 0 ? 1.18 : 1.0;
  const crossSkill = p.cosmetics.activeSkill === 'sharp_crossover' && p.skillActiveTimer > 0 ? 1.28 : 1.0;

  // Dunk multi-phase cinematic motion (approach -> leap -> slam -> rim hang -> land)
  if (p.dunkType && p.dunkTimer > 0) {
    p.dunkTimer = Math.max(0, p.dunkTimer - dt);
    const totalDur = p.dunkType === 'rim_hang' ? 1.15 : 0.78;
    const progress = 1 - p.dunkTimer / totalDur;

    if (progress < 0.72) {
      const k = progress / 0.72;
      const targetX = HOOP_X + (p.dunkStartX >= 0 ? 0.35 : -0.35);
      const targetZ = HOOP_Z + 0.52;
      p.x = p.dunkStartX + (targetX - p.dunkStartX) * k;
      p.z = p.dunkStartZ + (targetZ - p.dunkStartZ) * k;
      p.y = Math.sin(k * Math.PI * 0.85) * (1.42 * leapSkill);
      p.yaw = Math.atan2(HOOP_X - p.x, HOOP_Z - p.z);
      p.anim = k < 0.25 ? 'dunk_approach' : 'dunk_flight';
      p.grounded = false;

      // Sync ball in dunking hand until slam moment
      if (ball.ownerId === p.id) {
        ball.state = 'dunk';
        ball.x = p.x + Math.sin(p.yaw) * 0.38;
        ball.y = p.y + 2.05 * p.cosmetics.heightScale;
        ball.z = p.z + Math.cos(p.yaw) * 0.38;
      }

      // Slam release at peak!
      if (k >= 0.68 && ball.ownerId === p.id) {
        ball.ownerId = null;
        ball.state = 'shot';
        ball.x = HOOP_X;
        ball.y = HOOP_Y + 0.14;
        ball.z = HOOP_Z;
        ball.prevY = HOOP_Y + 0.22;
        ball.vx = 0;
        ball.vy = -5.4;
        ball.vz = 0.25;
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        ball.shotPointsValue = 2;
        ball.shotScored = false;
        ball.shotTouchedRim = true;
        ball.netRipple = 1.0;
        p.stats.dunks += 1;
        p.stats.shotsAttempted += 1;
        onEvent({
          kind: 'dunk',
          playerId: p.id,
          team: p.team,
          label: `💥 ${p.dunkType.toUpperCase().replace('_', ' ')} SMAÇ!`,
          x: HOOP_X,
          y: HOOP_Y,
          z: HOOP_Z,
        });
      }
    } else {
      // Rim hang or natural landing
      if (p.dunkType === 'rim_hang' && progress < 0.92) {
        p.anim = 'dunk_hang';
        p.y = 1.05;
      } else {
        p.y = Math.max(0, p.y - 8.5 * dt);
        if (p.y <= 0.01) {
          p.y = 0;
          p.grounded = true;
        }
      }
    }

    if (p.dunkTimer <= 0) {
      p.dunkType = null;
      p.y = 0;
      p.grounded = true;
      p.anim = 'celebrate';
      p.animTime = 0;
    }
    return;
  }

  // Shootout mode: player stays on designated spot, aims & shoots with timing meter
  if (isShootout) {
    p.yaw = Math.atan2(HOOP_X - p.x, HOOP_Z - p.z);
    if (!p.grounded) {
      p.vy -= BASKETBALL_GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
        p.grounded = true;
        p.anim = 'idle';
      }
    }
    if (hasBall) {
      if (input.shootHeld) {
        if (!p.shotMeterActive) {
          p.shotMeterActive = true;
          p.shotMeterValue = 0.12;
          p.shotMeterDir = 1;
          p.shotAnimType = pickContextualShotAnim(p);
          p.anim = 'shoot_gather';
          p.animTime = 0;
        } else {
          p.shotMeterValue += p.shotMeterDir * dt * 1.18;
          if (p.shotMeterValue >= 1.0) {
            p.shotMeterValue = 1.0;
            p.shotMeterDir = -1;
          } else if (p.shotMeterValue <= 0.08) {
            p.shotMeterValue = 0.08;
            p.shotMeterDir = 1;
          }
        }
      } else if (input.shootJustReleased && p.shotMeterActive) {
        launchPhysicalShot(p, ball, p.shotMeterValue, [], undefined, onEvent);
      }
    }
    return;
  }

  // ---- 2v2 FULL BASKETBALL MOVEMENT & MECHANICS ----
  const inLen = Math.hypot(input.moveX, input.moveZ);
  const mx = inLen > 0.08 ? input.moveX / Math.max(1, inLen) : 0;
  const mz = inLen > 0.08 ? input.moveZ / Math.max(1, inLen) : 0;

  const isSprinting = input.sprintHeld && p.stamina > 8 && inLen > 0.15 && !input.defendHeld;
  if (isSprinting) {
    p.stamina = Math.max(0, p.stamina - 22 * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + (inLen > 0.15 ? 8 : 18) * dt);
  }

  p.defending = !hasBall && input.defendHeld;

  const maxSpeed =
    p.stunTimer > 0
      ? 1.4
      : p.defending
        ? 4.1 * speedSkill
        : isSprinting
          ? (hasBall ? 6.4 : 6.9) * speedSkill
          : (hasBall ? 4.8 : 5.3) * speedSkill;

  // Special Offensive Moves (12 moves!)
  if (hasBall && input.specialMovePressed && p.moveTimer <= 0 && p.grounded) {
    const spec =
      SPECIAL_MOVES_CATALOG.find((m) => m.id === input.specialMovePressed) ||
      SPECIAL_MOVES_CATALOG[0];
    if (p.stamina >= spec.staminaCost) {
      p.stamina -= spec.staminaCost;
      p.activeMove = spec.id;
      p.moveTimer = 0.44;
      p.animTime = 0;

      const toHoopX = HOOP_X - p.x;
      const toHoopZ = HOOP_Z - p.z;
      const toHoopD = Math.max(0.01, Math.hypot(toHoopX, toHoopZ));
      const nx = toHoopX / toHoopD;
      const nz = toHoopZ / toHoopD;
      const sideSign = p.dribbleHand === 'right' ? -1 : 1;
      p.dribbleHand = p.dribbleHand === 'right' ? 'left' : 'right';

      if (spec.id === 'step_back') {
        p.vx = -nx * 6.8 * crossSkill;
        p.vz = -nz * 6.8 * crossSkill;
        p.anim = 'step_back';
      } else if (spec.id === 'spin_move' || spec.id === 'spin_layup') {
        p.vx = (nx * 6.2 + -nz * sideSign * 3.8) * crossSkill;
        p.vz = (nz * 6.2 + nx * sideSign * 3.8) * crossSkill;
        p.anim = spec.id === 'spin_layup' ? 'layup' : 'spin_move';
      } else if (spec.id === 'fake_shot' || spec.id === 'pump_fake') {
        p.vx *= 0.2;
        p.vz *= 0.2;
        p.anim = 'fake_shot';
      } else if (spec.id === 'euro_step' || spec.id === 'hop_step') {
        p.vx = (nx * 5.8 + -nz * sideSign * 4.2) * crossSkill;
        p.vz = (nz * 5.8 + nx * sideSign * 4.2) * crossSkill;
        p.anim = 'layup';
      } else {
        // crossover / double_crossover / behind_back / between_legs / hesitation
        p.vx = (-nz * sideSign * 6.4 + nx * 2.2) * crossSkill;
        p.vz = (nx * sideSign * 6.4 + nz * 2.2) * crossSkill;
        p.anim = 'crossover';
      }

      onEvent({ kind: 'squeak', playerId: p.id, x: p.x, y: p.y, z: p.z });

      // Check ankle-breaker stun on nearby tight defenders!
      for (const def of allPlayers) {
        if (def.team === p.team) continue;
        if (Math.hypot(def.x - p.x, def.z - p.z) < 1.85) {
          if (spec.id === 'fake_shot' || spec.id === 'pump_fake') {
            def.vy = 4.6;
            def.grounded = false;
            def.anim = 'block_jump';
            def.stunTimer = 0.55;
          } else if (Math.random() < (p.cosmetics.activeSkill === 'sharp_crossover' ? 0.52 : 0.34)) {
            def.stunTimer = 0.65;
            onEvent({
              kind: 'ankle_break',
              playerId: p.id,
              label: `🔥 ${spec.label.toUpperCase()}!`,
              x: def.x,
              y: def.y + 1.4,
              z: def.z,
            });
          }
        }
      }
    }
  }

  // Acceleration / inertia blending
  const accel = p.grounded ? 16.5 : 4.5;
  if (p.moveTimer <= 0.14) {
    const targetVx = mx * maxSpeed;
    const targetVz = mz * maxSpeed;
    p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
    p.vz += (targetVz - p.vz) * Math.min(1, accel * dt);
  }

  // Gravity & jump
  if (!p.grounded) {
    p.vy -= BASKETBALL_GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
    }
  }

  // Integrate court position with bounds
  p.x = Math.max(-COURT_HALF_W + 0.55, Math.min(COURT_HALF_W - 0.55, p.x + p.vx * dt));
  p.z = Math.max(COURT_MIN_Z + 0.75, Math.min(COURT_MAX_Z - 0.45, p.z + p.vz * dt));

  // Soft player-to-player body separation
  for (const other of allPlayers) {
    if (other.id === p.id) continue;
    const dx = p.x - other.x;
    const dz = p.z - other.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.001 && d < 0.78) {
      const push = (0.78 - d) * 0.5;
      p.x += (dx / d) * push;
      p.z += (dz / d) * push;
    }
  }

  // Facing orientation
  const horizSpd = Math.hypot(p.vx, p.vz);
  if (p.defending) {
    // Face ball handler in defensive stance!
    const handler = allPlayers.find((o) => o.id === ball.ownerId);
    const fx = handler ? handler.x : ball.x;
    const fz = handler ? handler.z : ball.z;
    p.yaw = Math.atan2(fx - p.x, fz - p.z);
  } else if (p.shotMeterActive) {
    p.yaw = Math.atan2(HOOP_X - p.x, HOOP_Z - p.z);
  } else if (horizSpd > 0.35) {
    const desired = Math.atan2(p.vx, p.vz);
    let diff = desired - p.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.yaw += diff * Math.min(1, 14 * dt);
  }

  // ---- OFFENSIVE ACTIONS (when holding ball) ----
  if (hasBall) {
    const dHoop = distToHoop(p.x, p.z);

    // 1. Contextual Dunk / Layup (only within realistic dunk zone <= 3.7m!)
    if (input.dunkPressed && p.grounded && dHoop <= 3.7 && p.stamina >= 18) {
      p.stamina -= 18;
      p.dunkType = pickContextualDunk(p, false);
      p.dunkTimer = p.dunkType === 'rim_hang' ? 1.15 : 0.78;
      p.dunkStartX = p.x;
      p.dunkStartZ = p.z;
      p.shotMeterActive = false;
      return;
    }

    // 2. Pass / Alley-Oop Pass to teammate
    if ((input.passPressed || input.alleyOopPressed) && p.grounded) {
      const mate = allPlayers.find((o) => o.team === p.team && o.id !== p.id);
      if (mate) {
        const isAlley = input.alleyOopPressed && distToHoop(mate.x, mate.z) < 4.6;
        const pType: BasketballPassType = isAlley
          ? 'alley_oop'
          : Math.hypot(mate.x - p.x, mate.z - p.z) > 6.5
            ? 'long'
            : input.sprintHeld
              ? 'fast'
              : 'chest';
        launchPhysicalPass(p, mate, ball, pType, onEvent);
        p.shotMeterActive = false;
        return;
      }
    }

    // 3. Shot Timing Meter -> Real Physical Shot!
    if (input.shootHeld) {
      if (!p.shotMeterActive) {
        p.shotMeterActive = true;
        p.shotMeterValue = 0.14;
        p.shotMeterDir = 1;
        p.shotAnimType = pickContextualShotAnim(p);
        p.anim = 'shoot_gather';
        p.animTime = 0;
        p.vx *= 0.45;
        p.vz *= 0.45;
      } else {
        p.shotMeterValue += p.shotMeterDir * dt * 1.28;
        if (p.shotMeterValue >= 1.0) {
          p.shotMeterValue = 1.0;
          p.shotMeterDir = -1;
        } else if (p.shotMeterValue <= 0.1) {
          p.shotMeterValue = 0.1;
          p.shotMeterDir = 1;
        }
      }
    } else if (input.shootJustReleased && p.shotMeterActive) {
      launchPhysicalShot(p, ball, p.shotMeterValue, allPlayers, undefined, onEvent);
      return;
    }

    // Dribble phase advance
    p.dribblePhase += dt * (isSprinting ? 11.5 : horizSpd > 0.4 ? 8.2 : 5.6);
  } else {
    p.shotMeterActive = false;

    // ---- ALLEY-OOP CATCH & SLAM ----
    if (
      ball.state === 'pass' &&
      ball.passType === 'alley_oop' &&
      ball.passTargetId === p.id &&
      (input.dunkPressed || input.shootHeld || p.isBot) &&
      Math.hypot(ball.x - p.x, ball.z - p.z) < 1.9 &&
      ball.y > 1.7
    ) {
      ball.ownerId = p.id;
      p.dunkType = 'alley_oop';
      p.dunkTimer = 0.72;
      p.dunkStartX = p.x;
      p.dunkStartZ = p.z;
      return;
    }

    // ---- DEFENSIVE ACTIONS (Block & Steal with Foul Check!) ----
    if (input.blockPressed && p.grounded && p.blockCooldown <= 0) {
      p.vy = 6.2 * leapSkill;
      p.grounded = false;
      p.blockCooldown = 0.85;
      p.anim = 'block_jump';
      p.animTime = 0;

      // Active block check on nearby airborne shot!
      const blockRange =
        p.cosmetics.activeSkill === 'power_block' && p.skillActiveTimer > 0 ? 1.85 : 1.32;
      if (
        ball.state === 'shot' &&
        ball.lastTouchTeam !== p.team &&
        Math.hypot(ball.x - p.x, ball.z - p.z) < blockRange &&
        ball.y >= 1.6 &&
        ball.y <= 3.35
      ) {
        ball.state = 'loose';
        ball.vx = (Math.random() - 0.5) * 6.5;
        ball.vy = 3.2;
        ball.vz = 4.8;
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        p.stats.blocks += 1;
        onEvent({
          kind: 'block',
          playerId: p.id,
          team: p.team,
          label: '🖐️ MÜTHİŞ BLOK!',
          x: ball.x,
          y: ball.y,
          z: ball.z,
        });
      }
    }

    if (input.stealPressed && p.stealCooldown <= 0) {
      p.stealCooldown = 0.95;
      p.anim = 'steal_reach';
      p.animTime = 0;
      const handler = allPlayers.find((o) => o.id === ball.ownerId && o.team !== p.team);
      if (handler) {
        const d = Math.hypot(handler.x - p.x, handler.z - p.z);
        if (d < 1.35) {
          const quickHandles =
            handler.cosmetics.activeSkill === 'quick_handles' && handler.skillActiveTimer > 0;
          const successChance = quickHandles ? 0.16 : handler.activeMove ? 0.18 : 0.42;
          const roll = Math.random();
          if (roll < successChance) {
            ball.ownerId = p.id;
            ball.state = 'dribbling';
            ball.lastTouchId = p.id;
            ball.lastTouchTeam = p.team;
            ball.assistCandidateId = null;
            p.stats.steals += 1;
            onEvent({
              kind: 'steal',
              playerId: p.id,
              team: p.team,
              label: '⚡ TOP ÇALINDI!',
              x: p.x,
              y: 1.1,
              z: p.z,
            });
          } else if (roll > 0.78) {
            // Reach-in foul!
            p.stats.fouls += 1;
            p.stunTimer = 0.75;
            onEvent({
              kind: 'foul',
              playerId: p.id,
              team: p.team,
              label: '🚨 FAUL! (Temas)',
              x: p.x,
              y: 1.5,
              z: p.z,
            });
          }
        }
      }
    }
  }

  // Update natural procedural animation state
  if (p.moveTimer > 0 || p.anim === 'shoot_gather' || p.anim === 'pass' || p.anim === 'steal_reach') {
    if (p.animTime > 0.36 && p.moveTimer <= 0 && !p.shotMeterActive) {
      p.anim = 'idle';
    }
  } else if (!p.grounded) {
    if (p.anim !== 'block_jump' && p.anim !== 'shoot_release') p.anim = 'block_jump';
  } else if (p.defending) {
    p.anim = horizSpd > 0.45 ? 'defend_slide' : 'defend_stance';
  } else if (hasBall) {
    p.anim = horizSpd > 4.6 ? 'dribble_fast' : horizSpd > 0.35 ? 'dribble_slow' : 'dribble_slow';
  } else {
    p.anim = horizSpd > 5.4 ? 'sprint' : horizSpd > 2.2 ? 'run' : horizSpd > 0.35 ? 'walk' : 'idle';
  }
}

/**
 * Step 3D Basketball Physics: Dribble floor-bounce sync, Pass interception,
 * Backboard collision, 16-segment 3D Rim ring collision, and real Hoop scoring!
 */
export function stepBasketballPhysics(
  ball: BasketballBallRuntime,
  players: BasketballPlayerRuntime[],
  dt: number,
  onEvent: (ev: BasketballPhysicsEvent) => void
) {
  ball.netRipple = Math.max(0, ball.netRipple - dt * 1.45);
  ball.prevY = ball.y;

  // 1. Dribbling / Held state: ball physically bounces between hand and court floor!
  if (ball.ownerId && (ball.state === 'held' || ball.state === 'dribbling')) {
    const owner = players.find((p) => p.id === ball.ownerId);
    if (!owner) {
      ball.ownerId = null;
      ball.state = 'loose';
      return;
    }

    const handSide = owner.dribbleHand === 'right' ? 1 : -1;
    const fwdX = Math.sin(owner.yaw);
    const fwdZ = Math.cos(owner.yaw);
    const rightX = Math.cos(owner.yaw);
    const rightZ = -Math.sin(owner.yaw);

    if (owner.shotMeterActive || owner.anim === 'fake_shot') {
      // Held cleanly at shooting pocket / above forehead
      ball.state = 'held';
      ball.x = owner.x + fwdX * 0.32 + rightX * 0.1 * handSide;
      ball.y = owner.y + (owner.anim === 'fake_shot' ? 1.82 : 1.55) * owner.cosmetics.heightScale;
      ball.z = owner.z + fwdZ * 0.32 + rightZ * 0.1 * handSide;
      ball.vx = owner.vx;
      ball.vy = 0;
      ball.vz = owner.vz;
      return;
    }

    // Real rhythmic bounce arc between court floor (BALL_RADIUS) and hand height (~1.05m)!
    ball.state = 'dribbling';
    const prevCycle = Math.floor((owner.dribblePhase - dt * 6) / Math.PI);
    const curCycle = Math.floor(owner.dribblePhase / Math.PI);
    const bounceArc = Math.abs(Math.sin(owner.dribblePhase));
    const handH = 1.02 * owner.cosmetics.heightScale;
    const lateral = owner.activeMove === 'crossover' ? Math.sin(owner.dribblePhase) * 0.36 : 0.32 * handSide;

    ball.x = owner.x + fwdX * 0.38 + rightX * lateral;
    ball.z = owner.z + fwdZ * 0.38 + rightZ * lateral;
    ball.y = BALL_RADIUS + bounceArc * (handH - BALL_RADIUS);
    ball.rotX += dt * 7.5;

    if (curCycle !== prevCycle && bounceArc < 0.25) {
      onEvent({ kind: 'dribble', playerId: owner.id, x: ball.x, y: BALL_RADIUS, z: ball.z });
    }
    return;
  }

  if (ball.state === 'dunk') return;

  // 2. Airborne Ball Integration (Shot, Pass, Loose) — 4 substeps for zero rim/backboard tunneling!
  const substeps = 4;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    const prevY = ball.y;
    ball.vy -= BASKETBALL_GRAVITY * subDt;
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;
    ball.z += ball.vz * subDt;
    ball.rotX += ball.spinX * subDt;
    ball.rotY += ball.spinY * subDt;
    ball.rotZ += ball.spinZ * subDt;

    // Pass interception & catch detection
    if (ball.state === 'pass') {
      for (const pl of players) {
        if (pl.id === ball.lastTouchId) continue;
        const d = Math.hypot(pl.x - ball.x, pl.z - ball.z);
        const dy = Math.abs(pl.y + 1.25 - ball.y);
        if (d < 0.72 && dy < 0.85) {
          if (pl.team !== ball.lastTouchTeam) {
            // Defender intercepted pass!
            ball.ownerId = pl.id;
            ball.state = 'dribbling';
            ball.lastTouchId = pl.id;
            ball.lastTouchTeam = pl.team;
            ball.assistCandidateId = null;
            pl.stats.steals += 1;
            onEvent({
              kind: 'steal',
              playerId: pl.id,
              team: pl.team,
              label: '🔥 PAS ARASI!',
              x: ball.x,
              y: ball.y,
              z: ball.z,
            });
            return;
          } else if (pl.id === ball.passTargetId) {
            ball.ownerId = pl.id;
            ball.state = 'dribbling';
            ball.lastTouchId = pl.id;
            pl.anim = 'catch';
            pl.animTime = 0;
            return;
          }
        }
      }
    }

    // Backboard Plexiglass Collision (z = BACKBOARD_Z)
    if (
      ball.z - BALL_RADIUS < BACKBOARD_Z &&
      ball.z > BACKBOARD_Z - 0.35 &&
      Math.abs(ball.x - HOOP_X) <= BACKBOARD_W * 0.52 &&
      Math.abs(ball.y - BACKBOARD_CENTER_Y) <= BACKBOARD_H * 0.54 &&
      ball.vz < 0
    ) {
      ball.z = BACKBOARD_Z + BALL_RADIUS;
      ball.vz = -ball.vz * 0.56;
      ball.vx *= 0.86;
      ball.vy *= 0.88;
      ball.shotTouchedBackboard = true;
      onEvent({ kind: 'backboard_hit', x: ball.x, y: ball.y, z: ball.z });
    }

    // 3D Torus Rim Ring Collision (real circular rim at HOOP_X, HOOP_Y, HOOP_Z!)
    const rdx = ball.x - HOOP_X;
    const rdz = ball.z - HOOP_Z;
    const rHoriz = Math.hypot(rdx, rdz);
    const closestRimX = HOOP_X + (rHoriz > 0.001 ? (rdx / rHoriz) * RIM_RADIUS : RIM_RADIUS);
    const closestRimZ = HOOP_Z + (rHoriz > 0.001 ? (rdz / rHoriz) * RIM_RADIUS : 0);
    const nx = ball.x - closestRimX;
    const ny = ball.y - HOOP_Y;
    const nz = ball.z - closestRimZ;
    const distRimTube = Math.hypot(nx, ny, nz);
    const minRimDist = BALL_RADIUS + 0.018;

    if (distRimTube < minRimDist && distRimTube > 0.0001) {
      const inv = 1 / distRimTube;
      const unx = nx * inv;
      const uny = ny * inv;
      const unz = nz * inv;
      ball.x = closestRimX + unx * minRimDist;
      ball.y = HOOP_Y + uny * minRimDist;
      ball.z = closestRimZ + unz * minRimDist;

      const vn = ball.vx * unx + ball.vy * uny + ball.vz * unz;
      if (vn < 0) {
        const rest = 0.58;
        ball.vx -= (1 + rest) * vn * unx;
        ball.vy -= (1 + rest) * vn * uny;
        ball.vz -= (1 + rest) * vn * unz;
        ball.shotTouchedRim = true;
        ball.netRipple = Math.max(ball.netRipple, 0.35);
        onEvent({ kind: 'rim_hit', x: ball.x, y: ball.y, z: ball.z });
      }
    }

    // REAL BASKET DETECTION: Ball crosses downward through hoop cylinder plane!
    if (
      ball.state === 'shot' &&
      !ball.shotScored &&
      prevY >= HOOP_Y - 0.06 &&
      ball.y < HOOP_Y - 0.06 &&
      ball.vy < 0 &&
      Math.hypot(ball.x - HOOP_X, ball.z - HOOP_Z) <= RIM_RADIUS * 0.92
    ) {
      ball.shotScored = true;
      ball.netRipple = 1.0;
      ball.vx *= 0.25;
      ball.vz *= 0.25;
      ball.vy *= 0.58;

      const shooter = players.find((p) => p.id === ball.lastTouchId);
      if (shooter) {
        shooter.stats.points += ball.shotPointsValue;
        shooter.stats.shotsMade += 1;
        if (ball.shotPointsValue >= 3) shooter.stats.threesMade += 1;
        if (ball.assistCandidateId && ball.assistCandidateId !== shooter.id) {
          const passer = players.find((p) => p.id === ball.assistCandidateId);
          if (passer && passer.team === shooter.team) passer.stats.assists += 1;
        }
      }

      const isSwish = !ball.shotTouchedRim && !ball.shotTouchedBackboard;
      onEvent({
        kind: isSwish ? 'swish' : 'score',
        playerId: ball.lastTouchId || undefined,
        team: ball.lastTouchTeam || undefined,
        points: ball.shotPointsValue,
        label: isSwish
          ? `🔥 DELİKSİZ SWISH! +${ball.shotPointsValue}`
          : ball.shotTouchedBackboard
            ? `🏀 PANYADAN BASKET! +${ball.shotPointsValue}`
            : `🏀 BASKET! +${ball.shotPointsValue}`,
        x: HOOP_X,
        y: HOOP_Y,
        z: HOOP_Z,
      });
    }

    // Court floor bounce
    if (ball.y <= BALL_RADIUS) {
      ball.y = BALL_RADIUS;
      if (Math.abs(ball.vy) > 0.75) {
        ball.vy = -ball.vy * 0.71;
        ball.vx *= 0.86;
        ball.vz *= 0.86;
        onEvent({ kind: 'dribble', x: ball.x, y: BALL_RADIUS, z: ball.z });
      } else {
        ball.vy = 0;
        ball.vx *= 0.92;
        ball.vz *= 0.92;
      }

      if (ball.state === 'shot' && !ball.shotScored) {
        ball.state = 'loose';
        onEvent({
          kind: 'miss',
          playerId: ball.lastTouchId || undefined,
          team: ball.lastTouchTeam || undefined,
          x: ball.x,
          y: BALL_RADIUS,
          z: ball.z,
        });
      } else if (ball.state === 'shot' && ball.shotScored) {
        ball.state = 'loose';
      } else if (ball.state === 'pass' && ball.passType !== 'bounce') {
        ball.state = 'loose';
      }
    }

    // Court outer walls soft containment
    if (Math.abs(ball.x) > COURT_HALF_W - 0.25) {
      ball.x = Math.sign(ball.x) * (COURT_HALF_W - 0.25);
      ball.vx = -ball.vx * 0.65;
    }
    if (ball.z < COURT_MIN_Z + 0.25) {
      ball.z = COURT_MIN_Z + 0.25;
      ball.vz = -ball.vz * 0.65;
    }
    if (ball.z > COURT_MAX_Z - 0.25) {
      ball.z = COURT_MAX_Z - 0.25;
      ball.vz = -ball.vz * 0.65;
    }
  }

  // Loose ball rebound / pickup
  if (ball.state === 'loose' && ball.y < 1.9) {
    let best: BasketballPlayerRuntime | null = null;
    let bestD = 0.88;
    for (const pl of players) {
      if (pl.stunTimer > 0) continue;
      const d = Math.hypot(pl.x - ball.x, pl.z - ball.z);
      if (d < bestD) {
        bestD = d;
        best = pl;
      }
    }
    if (best) {
      ball.ownerId = best.id;
      ball.state = 'dribbling';
      ball.lastTouchId = best.id;
      ball.lastTouchTeam = best.team;
      ball.assistCandidateId = null;
      ball.shotScored = false;
    }
  }
}

/** Smart AI Basketball Player for Solo / Practice 2v2 & Shootout Bots */
export function computeBasketballBotInput(
  bot: BasketballPlayerRuntime,
  allPlayers: BasketballPlayerRuntime[],
  ball: BasketballBallRuntime,
  clockSec: number,
  isShootout: boolean
): BasketballInputState {
  const empty: BasketballInputState = {
    moveX: 0,
    moveZ: 0,
    sprintHeld: false,
    defendHeld: false,
    shootHeld: false,
    shootJustReleased: false,
    passPressed: false,
    alleyOopPressed: false,
    dunkPressed: false,
    specialMovePressed: null,
    blockPressed: false,
    stealPressed: false,
    skillPressed: false,
  };

  if (isShootout) {
    if (ball.ownerId === bot.id) {
      if (!bot.shotMeterActive) {
        return { ...empty, shootHeld: true };
      }
      // Release close to sweet spot (~0.74..0.84)
      if (bot.shotMeterValue >= 0.72 + ((bot.seatIndex * 7) % 10) * 0.012) {
        return { ...empty, shootHeld: false, shootJustReleased: true };
      }
      return { ...empty, shootHeld: true };
    }
    return empty;
  }

  const hasBall = ball.ownerId === bot.id;
  const mate = allPlayers.find((o) => o.team === bot.team && o.id !== bot.id);
  const opps = allPlayers.filter((o) => o.team !== bot.team);
  const nearestOpp = opps.sort(
    (a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z)
  )[0];

  if (hasBall) {
    // If mid-shot meter, release near sweet spot
    if (bot.shotMeterActive) {
      if (bot.shotMeterValue >= 0.74) {
        return { ...empty, shootJustReleased: true };
      }
      return { ...empty, shootHeld: true };
    }

    const dHoop = distToHoop(bot.x, bot.z);
    const oppDist = nearestOpp ? Math.hypot(nearestOpp.x - bot.x, nearestOpp.z - bot.z) : 9;

    // Close enough to dunk!
    if (dHoop < 3.1 && oppDist > 1.25 && bot.stamina > 25) {
      return { ...empty, dunkPressed: true };
    }

    // Open shot opportunity
    if (dHoop < 6.4 && oppDist > 2.0 && Math.sin(clockSec * 1.9 + bot.seatIndex) > 0.65) {
      return { ...empty, shootHeld: true };
    }

    // Tight defender -> crossover or pass to open teammate!
    if (oppDist < 1.55) {
      if (mate && Math.sin(clockSec * 2.3 + bot.seatIndex) > 0.45) {
        return { ...empty, passPressed: true };
      }
      if (bot.moveTimer <= 0 && bot.stamina > 20) {
        const moves: BasketballSpecialMove[] = ['crossover', 'spin_move', 'step_back', 'behind_back'];
        return { ...empty, specialMovePressed: moves[Math.floor(clockSec) % moves.length] };
      }
    }

    // Drive toward hoop with slight weave
    const tx = HOOP_X + Math.sin(clockSec * 1.1 + bot.seatIndex) * 2.2;
    const tz = HOOP_Z + 2.4;
    const dx = tx - bot.x;
    const dz = tz - bot.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    return {
      ...empty,
      moveX: dx / len,
      moveZ: dz / len,
      sprintHeld: bot.stamina > 45,
      skillPressed: bot.skillCooldown <= 0 && dHoop < 5.5,
    };
  }

  // Loose ball -> chase rebound!
  if (ball.state === 'loose') {
    const dx = ball.x - bot.x;
    const dz = ball.z - bot.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    return { ...empty, moveX: dx / len, moveZ: dz / len, sprintHeld: true };
  }

  // Teammate has ball -> cut to open wing or paint for pass/alley-oop!
  const handler = allPlayers.find((o) => o.id === ball.ownerId);
  if (handler && handler.team === bot.team) {
    const side = bot.seatIndex % 2 === 0 ? -3.4 : 3.4;
    const tx = side;
    const tz = -2.2 + Math.sin(clockSec * 0.9 + bot.seatIndex) * 1.8;
    const dx = tx - bot.x;
    const dz = tz - bot.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.6) {
      return { ...empty, moveX: dx / len, moveZ: dz / len };
    }
    return empty;
  }

  // Defense: guard assigned opponent between them and the hoop!
  const targetOpp = handler && handler.team !== bot.team && bot.seatIndex % 2 === 0 ? handler : nearestOpp;
  if (targetOpp) {
    const gx = targetOpp.x * 0.78 + HOOP_X * 0.22;
    const gz = targetOpp.z * 0.78 + HOOP_Z * 0.22;
    const dx = gx - bot.x;
    const dz = gz - bot.z;
    const d = Math.hypot(dx, dz);
    const shouldBlock =
      ball.state === 'shot' &&
      Math.hypot(ball.x - bot.x, ball.z - bot.z) < 1.55 &&
      bot.blockCooldown <= 0;
    const shouldSteal =
      targetOpp.id === ball.ownerId &&
      Math.hypot(targetOpp.x - bot.x, targetOpp.z - bot.z) < 1.25 &&
      bot.stealCooldown <= 0 &&
      Math.sin(clockSec * 3.1 + bot.seatIndex) > 0.85;
    return {
      ...empty,
      moveX: d > 0.3 ? dx / d : 0,
      moveZ: d > 0.3 ? dz / d : 0,
      defendHeld: d < 2.2,
      sprintHeld: d > 2.8,
      blockPressed: shouldBlock,
      stealPressed: shouldSteal,
    };
  }

  return empty;
}
