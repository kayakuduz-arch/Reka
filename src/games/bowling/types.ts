export type BowlingGameMode = 'classic' | 'quick' | 'team' | 'tournament' | 'practice';

export type BowlingHallThemeId =
  | 'modern'
  | 'neon'
  | 'luxury'
  | 'retro'
  | 'space'
  | 'cyber'
  | 'classic';

export type BowlingBallId =
  | 'classic_black'
  | 'crimson_red'
  | 'cobalt_blue'
  | 'royal_purple'
  | 'luxury_gold'
  | 'rainbow_prism'
  | 'neon_cyber'
  | 'emerald_marble'
  | 'inferno_flame'
  | 'galaxy_nebula';

export type BowlingTrailEffectId = 'none' | 'sparkle' | 'neon_ribbon' | 'flame' | 'cosmic';
export type BowlingStrikeEffectId = 'confetti' | 'gold_burst' | 'neon_shockwave' | 'fireworks';
export type BowlingFrameStyleId = 'classic' | 'blue_pro' | 'gold_vip' | 'neon_glow' | 'rainbow';
export type BowlingOutfitId = 'pro_jersey' | 'retro_polo' | 'cyber_jacket' | 'vip_tux';
export type BowlingWinAnimId = 'trophy_lift' | 'fist_pump' | 'moonwalk' | 'crown_bow';

export type BowlingCameraMode =
  | 'player'
  | 'closeup'
  | 'follow'
  | 'pins'
  | 'cinematic'
  | 'overview';

export type BowlingGraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type BowlingPracticeDrillId = 'full_rack' | 'ten_pin_spare' | 'seven_ten_split' | 'baby_split';

export interface BowlingPlayerCosmetics {
  ballId: BowlingBallId;
  trailEffectId: BowlingTrailEffectId;
  strikeEffectId: BowlingStrikeEffectId;
  avatarFrameId: BowlingFrameStyleId;
  outfitId: BowlingOutfitId;
  winAnimId: BowlingWinAnimId;
}

export interface BowlingShotParams {
  /** Starting X on approach (-0.42 .. +0.42 meters) */
  startX: number;
  /** Launch angle in radians (-0.16 .. +0.16 rad; + is right, - is left) */
  aimAngle: number;
  /** Throw power 0.35 .. 1.0 (maps to ~7.5 .. 12.6 m/s) */
  power: number;
  /** Lateral hook spin -1.0 (hook left) .. +1.0 (hook right) */
  spin: number;
  /** Bitmask of standing pins BEFORE throw (bits 0..9 => 1023 = all 10 standing) */
  standingMaskBefore: number;
  /** Optional deterministic seed for tiny micro-variation */
  seed?: number;
}

export interface BowlingThrowResult {
  params: BowlingShotParams;
  knockedMask: number;
  standingMaskAfter: number;
  pinsKnocked: number;
  wasGutter: boolean;
  wasPocketHit: boolean;
  wasStrike: boolean;
  wasSpare: boolean;
  isSplitRemaining: boolean;
  impactSpeedMs: number;
  durationSec: number;
}

export interface BowlingFrameCell {
  frameNumber: number; // 1..10 (or 1..5)
  rolls: number[]; // raw pin counts for each roll in this frame
  symbols: string[]; // 'X', '/', '-', '0'..'9'
  cumulativeScore: number | null; // null if pending bonus rolls
  isStrike: boolean;
  isSpare: boolean;
  isComplete: boolean;
  isSplit: boolean;
}

export interface BowlingScorecard {
  totalFrames: number;
  rolls: number[];
  frames: BowlingFrameCell[];
  totalScore: number;
  currentFrameIndex: number; // 0..totalFrames-1 (or totalFrames when complete)
  rollInCurrentFrame: number; // 0, 1, or 2 (in final frame)
  isComplete: boolean;
  strikeStreak: number;
  totalStrikes: number;
  totalSpares: number;
  totalGutters: number;
}

export interface BowlingPlayerEntity {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isHost: boolean;
  isBot: boolean;
  botSkill?: 'easy' | 'normal' | 'pro';
  isReady: boolean;
  teamId: 1 | 2 | null;
  online: boolean;
  cosmetics: BowlingPlayerCosmetics;
  rolls: number[];
  standingPinMask: number;
  scorecard: BowlingScorecard;
}

export interface BowlingRoomSettings {
  maxPlayers: number; // 1..6 (online 2..6, local/bot 1..5 or 6)
  gameMode: BowlingGameMode;
  hallTheme: BowlingHallThemeId;
  visibility: 'public' | 'private';
  totalFrames: 5 | 10;
  teamMode: boolean;
  practiceDrill?: BowlingPracticeDrillId;
}

export interface BowlingRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  game_mode: BowlingGameMode;
  hall_theme: BowlingHallThemeId;
  visibility: 'public' | 'private';
  max_players: number;
  total_frames: number;
  team_mode: boolean;
  phase: 'lobby' | 'playing' | 'finished' | 'cancelled';
  current_frame: number;
  current_turn_user_id: string | null;
  current_standing_mask: number;
  last_throw_json: BowlingSyncedThrowPayload | null;
  winner_id: string | null;
  winner_team: 1 | 2 | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface BowlingSyncedThrowPayload {
  throwId: string;
  userId: string;
  frameNumber: number;
  rollIndex: number;
  params: BowlingShotParams;
  pinsKnocked: number;
  standingMaskAfter: number;
  wasStrike: boolean;
  wasSpare: boolean;
  wasGutter: boolean;
  createdAt: number;
}

export interface BowlingOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  game_mode: BowlingGameMode;
  hall_theme: BowlingHallThemeId;
  max_players: number;
  total_frames: number;
  player_count: number;
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface BowlingLifetimeStats {
  user_id: string;
  matches_played: number;
  wins: number;
  high_score: number;
  total_strikes: number;
  total_spares: number;
  perfect_games: number;
  coins: number;
  xp: number;
  unlocked_cosmetics: string[];
  selected_cosmetics: Partial<BowlingPlayerCosmetics>;
}

export interface BowlingMatchHistoryItem {
  id: string;
  room_id: string;
  game_mode: BowlingGameMode;
  hall_theme: BowlingHallThemeId;
  winner_id: string | null;
  results_json: Array<{
    user_id: string;
    display_name?: string;
    score: number;
    strikes: number;
    spares: number;
    rank: number;
  }>;
  played_at: string;
}

export const FULL_PIN_MASK = 0b1111111111; // 1023 (pins 1..10 standing)

export const DEFAULT_BOWLING_COSMETICS: BowlingPlayerCosmetics = {
  ballId: 'emerald_marble',
  trailEffectId: 'sparkle',
  strikeEffectId: 'confetti',
  avatarFrameId: 'blue_pro',
  outfitId: 'pro_jersey',
  winAnimId: 'trophy_lift',
};
