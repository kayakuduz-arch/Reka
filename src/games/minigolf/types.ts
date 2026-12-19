export type MinigolfThemeId =
  | 'tropical'
  | 'cyber'
  | 'candy'
  | 'medieval'
  | 'space'
  | 'forest';

export type MinigolfCourseSelection = 'grand_tour' | MinigolfThemeId;

export type MinigolfHoleCount = 9 | 18;

export type MinigolfGraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type MinigolfBallSkinId =
  | 'classic_white'
  | 'crimson_tour'
  | 'cobalt_metal'
  | 'gold_chrome'
  | 'neon_cyan'
  | 'plasma_purple'
  | 'candy_swirl'
  | 'galaxy_nebula'
  | 'emerald_pro'
  | 'solar_flare';

export type MinigolfTrailId = 'air' | 'gold_spark' | 'neon_ribbon' | 'candy_pop' | 'starlight';
export type MinigolfHitEffectId = 'puff' | 'starburst' | 'electric' | 'confetti';
export type MinigolfClubSkinId = 'chrome' | 'carbon' | 'gold_royale' | 'cyber_neon';

export interface MinigolfCosmetics {
  ballSkinId: MinigolfBallSkinId;
  trailId: MinigolfTrailId;
  hitEffectId: MinigolfHitEffectId;
  clubSkinId: MinigolfClubSkinId;
}

export type SurfaceZoneKind = 'grass' | 'sand' | 'ice' | 'boost' | 'water' | 'low_gravity';

/** An elevated or sloped 3D surface pad composing a golf hole */
export interface HoleSurfacePatch {
  id: string;
  /** Center X, Z */
  x: number;
  z: number;
  /** Half-extents along local X and Z */
  hx: number;
  hz: number;
  /** Y rotation in radians (default 0) */
  rotY?: number;
  /** Base elevation at center */
  y: number;
  /** Slope along local X (rise/run: positive = higher toward +localX) */
  slopeX?: number;
  /** Slope along local Z (rise/run: positive = higher toward +localZ) */
  slopeZ?: number;
  /** Surface material/friction behavior */
  zone: SurfaceZoneKind;
  /** Boost direction vector [dx, dz] and acceleration when zone === 'boost' */
  boostDir?: [number, number];
  boostStrength?: number;
  /** Optional moving bridge animation (slides along local X/Z or lifts) */
  movingBridge?: {
    axis: 'x' | 'z';
    amplitude: number;
    speed: number;
    phase: number;
  };
  /** Optional rotating turntable angular velocity (rad/s) */
  turntableSpeed?: number;
  /** Render as circular disc instead of rectangle (great for turntables/islands) */
  isCircle?: boolean;
  /** Optional tunnel roof covering this patch */
  hasTunnelRoof?: boolean;
}

/** Wall segment bordering the hole or acting as interior bank/divider */
export interface HoleWallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  y?: number;
  height?: number;
  thickness?: number;
  material?: 'wood' | 'stone' | 'metal' | 'neon' | 'candy';
}

/** Active moving or interactive obstacle */
export type HoleObstacle =
  | {
      kind: 'windmill';
      x: number;
      y: number;
      z: number;
      rotY?: number;
      bladeLength: number;
      speed: number;
      phase?: number;
    }
  | {
      kind: 'gate';
      x: number;
      y: number;
      z: number;
      rotY?: number;
      width: number;
      slideAmplitude: number;
      speed: number;
      phase?: number;
    }
  | {
      kind: 'hammer';
      x: number;
      y: number;
      z: number;
      rotY?: number;
      armRadius: number;
      speed: number;
      phase?: number;
    }
  | {
      kind: 'bumper';
      x: number;
      y: number;
      z: number;
      radius: number;
      power: number;
    }
  | {
      kind: 'portal';
      entryX: number;
      entryY: number;
      entryZ: number;
      exitX: number;
      exitY: number;
      exitZ: number;
      exitAngle: number; // radians in XZ plane
      radius: number;
      color: string;
    };

export interface MinigolfHoleSpec {
  id: number; // 1..18 (19 = tiebreaker playoff)
  name: string;
  theme: MinigolfThemeId;
  par: 2 | 3 | 4 | 5;
  tee: [number, number, number]; // [x, y, z]
  cup: [number, number, number]; // [x, y, z]
  /** Minimum Y below which the ball is out-of-bounds */
  voidY: number;
  /** Surfaces (grass, ramps, sand, ice, boost, bridges, turntables, water, spirals, tunnels) */
  surfaces: HoleSurfacePatch[];
  /** Walls & bumpers */
  walls: HoleWallSegment[];
  /** Active obstacles (windmills, gates, hammers, bumpers, portals) */
  obstacles: HoleObstacle[];
  /** Hint badge describing signature mechanic */
  mechanicTag: string;
}

export interface MinigolfBallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  lastSafeX: number;
  lastSafeY: number;
  lastSafeZ: number;
  sunk: boolean;
  strokesThisHole: number;
  /** Cooldown timestamp to prevent immediate re-teleportation */
  portalCooldown: number;
}

export interface MinigolfShotInput {
  angle: number; // Radians in XZ plane (0 = -Z forward, +PI/2 = +X right)
  power: number; // 0.05..1.0
  shotSeq: number;
  /** Match obstacle clock timestamp at moment of strike */
  clockSec: number;
}

export interface MinigolfPlayerEntity {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  color: string;
  cosmetics: MinigolfCosmetics;
  isHost: boolean;
  isReady: boolean;
  online: boolean;
  totalStrokes: number;
  holeScores: number[]; // strokes per completed hole
  holesInOne: number;
  ball: MinigolfBallState;
}

export interface MinigolfRoomSettings {
  maxPlayers: number; // 1..6
  course: MinigolfCourseSelection;
  holeCount: MinigolfHoleCount; // 9 | 18
  visibility: 'public' | 'private';
}

export interface MinigolfRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  course: MinigolfCourseSelection;
  hole_count: number;
  visibility: 'public' | 'private';
  max_players: number;
  phase: 'lobby' | 'playing' | 'tiebreaker' | 'finished' | 'cancelled';
  current_hole_index: number; // 0-based index into room's hole_ids
  hole_ids: number[];
  current_turn_user_id: string | null;
  winner_user_id: string | null;
  shot_seq: number;
  last_shot_json: {
    userId: string;
    holeIndex: number;
    angle: number;
    power: number;
    clockSec: number;
    shotSeq: number;
    endPos: [number, number, number];
    sunk: boolean;
    penalty: boolean;
    strokesThisHole: number;
  } | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface MinigolfOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  course: MinigolfCourseSelection;
  hole_count: number;
  max_players: number;
  player_count: number;
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface MinigolfLifetimeStats {
  user_id: string;
  matches_played: number;
  wins: number;
  holes_played: number;
  holes_in_one: number;
  eagles: number;
  birdies: number;
  best_9_score: number | null;
  best_18_score: number | null;
  coins: number;
  unlocked_cosmetics: string[];
  selected_cosmetics: Partial<MinigolfCosmetics>;
}

export interface MinigolfMatchHistoryItem {
  id: string;
  room_id: string;
  course: string;
  hole_count: number;
  winner_user_id: string | null;
  results_json: Array<{
    user_id: string;
    display_name?: string;
    total_strokes: number;
    holes_in_one: number;
    rank: number;
  }>;
  played_at: string;
}

export const DEFAULT_MINIGOLF_COSMETICS: MinigolfCosmetics = {
  ballSkinId: 'classic_white',
  trailId: 'air',
  hitEffectId: 'puff',
  clubSkinId: 'chrome',
};

export const PLAYER_BALL_COLORS = [
  '#ffffff',
  '#ef4444',
  '#3b82f6',
  '#facc15',
  '#22c55e',
  '#c084fc',
];

export function getGolfScoreTerm(strokes: number, par: number): {
  label: string;
  color: string;
  isSpecial: boolean;
} {
  if (strokes === 1) return { label: 'HOLE IN ONE!', color: '#facc15', isSpecial: true };
  const diff = strokes - par;
  if (diff <= -3) return { label: 'ALBATROS!', color: '#38bdf8', isSpecial: true };
  if (diff === -2) return { label: 'EAGLE!', color: '#38bdf8', isSpecial: true };
  if (diff === -1) return { label: 'BIRDIE!', color: '#4ade80', isSpecial: true };
  if (diff === 0) return { label: 'PAR', color: '#e2e8f0', isSpecial: false };
  if (diff === 1) return { label: 'BOGEY', color: '#fbbf24', isSpecial: false };
  if (diff === 2) return { label: 'DOUBLE BOGEY', color: '#f97316', isSpecial: false };
  return { label: `+${diff}`, color: '#f87171', isSpecial: false };
}
