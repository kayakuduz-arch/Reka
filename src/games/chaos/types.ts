export type ChaosRoundCount = 1 | 2 | 3;

export type ChaosMapArchetype = 'race' | 'survival' | 'climb' | 'crown_final';

export type ChaosGraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type ChaosPatternId = 'solid' | 'stripes' | 'spots' | 'chevron' | 'stars' | 'gradient';

export type ChaosHatId =
  | 'none'
  | 'crown'
  | 'viking'
  | 'astro'
  | 'bunny'
  | 'pirate'
  | 'wizard'
  | 'dino'
  | 'halo'
  | 'visor';

export type ChaosBackId = 'none' | 'cape' | 'jetpack' | 'wings' | 'shell' | 'bow';

export interface ChaosCharacterCosmetics {
  primaryColor: string;
  secondaryColor: string;
  faceColor: string;
  pattern: ChaosPatternId;
  hat: ChaosHatId;
  back: ChaosBackId;
}

export type ChaosAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'dive'
  | 'slide'
  | 'knockback'
  | 'getup'
  | 'climb'
  | 'victory'
  | 'eliminated';

export type ChaosPlatformMaterial =
  | 'vinyl_chevron'
  | 'vinyl_stripes'
  | 'vinyl_radial'
  | 'jelly'
  | 'wood'
  | 'metal_factory'
  | 'ice'
  | 'volcanic'
  | 'cloud'
  | 'candy'
  | 'ship_deck'
  | 'brass_clock'
  | 'neon_grid'
  | 'jungle_moss'
  | 'toy_block'
  | 'water_slide'
  | 'desert_sand'
  | 'mushroom'
  | 'concrete'
  | 'haunted_wood'
  | 'rainbow'
  | 'deep_coral'
  | 'space_hull'
  | 'marble'
  | 'mirror_glass'
  | 'coliseum_hex';

export type ChaosPlatformKind =
  | 'static'
  | 'moving'
  | 'rotating_disc'
  | 'conveyor'
  | 'bounce_drum'
  | 'hex_collapse'
  | 'seesaw'
  | 'ice'
  | 'slime'
  | 'low_gravity'
  | 'fake_drop';

export interface ChaosPlatformDef {
  id: string;
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  rotY?: number;
  slopeZ?: number; // pitch tilt for ramps/slides
  slopeX?: number;
  isCircle?: boolean;
  isHex?: boolean;
  kind: ChaosPlatformKind;
  material: ChaosPlatformMaterial;
  colorA: string;
  colorB: string;
  rimColor?: string;
  // Kind-specific parameters
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  spinSpeed?: number; // rad/s for rotating_disc
  conveyorDir?: [number, number]; // [dx, dz]
  conveyorSpeed?: number;
  bouncePower?: number; // upward launch m/s for bounce_drum
  isCheckpoint?: boolean;
  isFinish?: boolean;
}

export type ChaosObstacleDef =
  | {
      kind: 'spinner';
      x: number;
      y: number;
      z: number;
      length: number;
      speed: number;
      phase?: number;
      blades?: 2 | 4;
      color: string;
      style?: 'bar' | 'windmill' | 'dragon' | 'clock' | 'neon';
    }
  | {
      kind: 'hammer';
      x: number;
      y: number;
      z: number;
      armLength: number;
      speed: number;
      phase?: number;
      color: string;
      style?: 'hammer' | 'wrecking_ball' | 'anchor' | 'chandelier' | 'lollipop';
    }
  | {
      kind: 'fan';
      x: number;
      y: number;
      z: number;
      radius: number;
      dirX: number;
      dirY: number;
      dirZ: number;
      strength: number;
      color: string;
    }
  | {
      kind: 'pusher';
      x: number;
      y: number;
      z: number;
      hx: number;
      hy: number;
      hz: number;
      axis: 'x' | 'z';
      amplitude: number;
      speed: number;
      phase?: number;
      color: string;
      style?: 'boxing' | 'piston' | 'wall' | 'gate' | 'train';
    }
  | {
      kind: 'boulder';
      startX: number;
      startY: number;
      startZ: number;
      endZ: number;
      radius: number;
      speed: number;
      phase?: number;
      color: string;
      style?: 'snowball' | 'rock' | 'log' | 'toy_ball' | 'asteroid';
    }
  | {
      kind: 'laser';
      x: number;
      y: number;
      z: number;
      width: number;
      period: number;
      duty: number;
      phase?: number;
      color: string;
      style?: 'laser' | 'lava_jet' | 'water_jet' | 'lightning' | 'flame';
    }
  | {
      kind: 'portal';
      entryX: number;
      entryY: number;
      entryZ: number;
      exitX: number;
      exitY: number;
      exitZ: number;
      radius: number;
      color: string;
    };

export type ChaosSceneryStyle =
  | 'jelly_blimps'
  | 'windmills_sky'
  | 'slime_pipes'
  | 'snow_peaks'
  | 'volcano_lava'
  | 'sky_city_balloons'
  | 'candy_towers'
  | 'pirate_ocean'
  | 'clockwork_gears'
  | 'neon_megacity'
  | 'jungle_canopy'
  | 'toybox_room'
  | 'waterpark_tubes'
  | 'desert_pyramids'
  | 'mushroom_forest'
  | 'construction_cranes'
  | 'haunted_manor'
  | 'rainbow_clouds'
  | 'deep_sea_reef'
  | 'space_planets'
  | 'marble_temple'
  | 'wind_arena'
  | 'dragon_keep'
  | 'mirror_void'
  | 'volcano_crown'
  | 'giant_summit'
  | 'gauntlet_fortress'
  | 'storm_tower'
  | 'orbital_ring'
  | 'crownfall_coliseum';

export interface ChaosMapSpec {
  id: number; // 1..30
  slug: string;
  name: string;
  subtitle: string;
  archetype: ChaosMapArchetype;
  difficulty: 1 | 2 | 3;
  durationSec: number;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  ambientColor: string;
  scenery: ChaosSceneryStyle;
  gravityScale: number;
  voidY: number;
  spawnOrigin: [number, number, number];
  finishZ: number; // progress target Z (races progress toward -Z)
  crownPos?: [number, number, number]; // floating golden crown for finals
  platforms: ChaosPlatformDef[];
  obstacles: ChaosObstacleDef[];
}

export interface ChaosRacerRuntime {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isBot: boolean;
  isHost: boolean;
  isReady: boolean;
  online: boolean;
  cosmetics: ChaosCharacterCosmetics;
  // Live 3D physics state
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  diveTimer: number;
  diveCooldown: number;
  slideTimer: number;
  stunTimer: number;
  climbTimer: number;
  anim: ChaosAnimState;
  respawnX: number;
  respawnY: number;
  respawnZ: number;
  // Tournament state
  progress: number; // 0..1
  qualified: boolean;
  eliminated: boolean;
  finishRank: number | null;
  finishTimeMs: number | null;
  totalPoints: number;
  // Bot AI steering
  botLaneOffset: number;
  botJumpCooldown: number;
}

export interface ChaosRoomSettings {
  maxPlayers: number; // 1..30
  roundCount: ChaosRoundCount; // 1 | 2 | 3
  selectedMapId: number | 0; // 0 = random tournament shuffle
  visibility: 'public' | 'private';
}

export interface ChaosRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  visibility: 'public' | 'private';
  max_players: number;
  round_count: ChaosRoundCount;
  current_round: number; // 1..round_count
  map_ids: number[];
  phase: 'lobby' | 'countdown' | 'playing' | 'elimination' | 'finished' | 'cancelled';
  qualify_quota: number;
  round_started_at: string | null;
  winner_user_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ChaosOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  round_count: ChaosRoundCount;
  max_players: number;
  player_count: number;
  map_ids: number[];
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface ChaosLifetimeStats {
  user_id: string;
  matches_played: number;
  crowns_won: number;
  rounds_qualified: number;
  best_race_ms: number | null;
  coins: number;
  unlocked_cosmetics: string[];
  selected_cosmetics: Partial<ChaosCharacterCosmetics>;
}

export interface ChaosMatchHistoryItem {
  id: string;
  room_id: string;
  round_count: number;
  player_count: number;
  winner_user_id: string | null;
  results_json: Array<{
    user_id: string;
    display_name?: string;
    rank: number;
    points: number;
    won: boolean;
  }>;
  played_at: string;
}

export interface ChaosRemotePose {
  userId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: ChaosAnimState;
  progress: number;
  ts: number;
}

export const DEFAULT_CHAOS_COSMETICS: ChaosCharacterCosmetics = {
  primaryColor: '#3b82f6',
  secondaryColor: '#ffe14d',
  faceColor: '#fff5e4',
  pattern: 'chevron',
  hat: 'crown',
  back: 'cape',
};

/**
 * Dynamic Elimination Bracket Math (1–30 players, 1/2/3 rounds):
 * Never creates a 1-player empty final!
 *  - 1 player: solo time-trial / practice
 *  - 2 players: duel across 1..3 maps by points
 *  - 3 players: 3 -> 2 -> final (or 2 rounds)
 *  - 30 players (3 rounds): 30 -> 20 -> 8 -> 1 Champion!
 *  - 30 players (2 rounds): 30 -> 10 -> 1 Champion!
 */
export function computeQualifyQuota(
  aliveCount: number,
  currentRound: number,
  totalRounds: ChaosRoundCount
): number {
  if (aliveCount <= 1) return 1;
  if (currentRound >= totalRounds) return 1; // Final round crowns 1 champion!
  if (aliveCount === 2) return 2; // 2-player duel stays 2 players until final!
  if (aliveCount === 3) return 2;

  if (totalRounds === 2) {
    // Round 1 of 2: ~35%-55% advance (30 -> 10, 12 -> 6, 6 -> 3)
    return Math.max(2, Math.min(aliveCount - 1, Math.round(aliveCount * 0.36)));
  }
  // 3-round tournament
  if (currentRound === 1) {
    // Round 1 of 3: ~65% advance (30 -> 20, 15 -> 10)
    return Math.max(3, Math.min(aliveCount - 1, Math.round(aliveCount * 0.67)));
  }
  // Round 2 of 3: ~40% advance to Final (20 -> 8, 10 -> 4)
  return Math.max(2, Math.min(aliveCount - 1, Math.round(aliveCount * 0.42)));
}
