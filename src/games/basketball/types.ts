export type BasketballMode = 'shootout' | 'match_2v2';

export type BasketballCourtId =
  | 'modern_arena'
  | 'street_court'
  | 'neon_court'
  | 'sunset_court'
  | 'rooftop_court';

export type BasketballGraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type BasketballTeam = 'blue' | 'red';

export type BasketballWinRule =
  | 'time_3m'
  | 'time_5m'
  | 'time_7m'
  | 'score_11'
  | 'score_15'
  | 'score_21';

export type BasketballSeriesLength = 1 | 3 | 5;

export type BasketballShotQuota = 5 | 10 | 15 | 20;

export type BasketballSpecialMove =
  | 'crossover'
  | 'double_crossover'
  | 'behind_back'
  | 'between_legs'
  | 'spin_move'
  | 'step_back'
  | 'hesitation'
  | 'euro_step'
  | 'hop_step'
  | 'fake_shot'
  | 'pump_fake'
  | 'spin_layup';

export type BasketballDunkType =
  | 'one_hand'
  | 'two_hand_power'
  | 'reverse'
  | 'spin_360'
  | 'running'
  | 'one_foot'
  | 'alley_oop'
  | 'rim_hang';

export type BasketballShotAnimType =
  | 'normal'
  | 'one_hand'
  | 'two_hand'
  | 'jump_shot'
  | 'fadeaway'
  | 'pull_up'
  | 'corner_quick';

export type BasketballPassType =
  | 'chest'
  | 'fast'
  | 'bounce'
  | 'one_hand'
  | 'long'
  | 'lob'
  | 'alley_oop';

export type BasketballSkillId =
  | 'speed_burst'
  | 'high_leap'
  | 'sharp_crossover'
  | 'power_block'
  | 'precision_shot'
  | 'quick_handles';

export type BasketballHairStyle = 'fade' | 'dreads' | 'afro' | 'braids' | 'mohawk' | 'buzz';

export type BasketballAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'dribble_slow'
  | 'dribble_fast'
  | 'crossover'
  | 'spin_move'
  | 'step_back'
  | 'fake_shot'
  | 'shoot_gather'
  | 'shoot_release'
  | 'layup'
  | 'dunk_approach'
  | 'dunk_flight'
  | 'dunk_hang'
  | 'pass'
  | 'catch'
  | 'defend_stance'
  | 'defend_slide'
  | 'block_jump'
  | 'steal_reach'
  | 'celebrate';

export type BasketballTimingRating = 'perfect' | 'good' | 'early' | 'late';

export interface BasketballCosmetics {
  hairStyle: BasketballHairStyle;
  hairColor: string;
  skinTone: string;
  jerseyPrimary: string;
  jerseyAccent: string;
  jerseyNumber: number;
  shoeColor: string;
  sockColor: string;
  headband: boolean;
  wristband: boolean;
  armSleeve: boolean;
  kneeSleeve: boolean;
  heightScale: number; // 0.94..1.06 purely visual athletic balance
  dunkStyle: BasketballDunkType;
  celebration: 'flex' | 'three_goggles' | 'shush' | 'backflip_hop';
  activeSkill: BasketballSkillId;
}

export const DEFAULT_BASKETBALL_COSMETICS: BasketballCosmetics = {
  hairStyle: 'fade',
  hairColor: '#1a1412',
  skinTone: '#c68652',
  jerseyPrimary: '#1d4ed8',
  jerseyAccent: '#ffe14d',
  jerseyNumber: 23,
  shoeColor: '#22c55e',
  sockColor: '#f8fafc',
  headband: true,
  wristband: true,
  armSleeve: true,
  kneeSleeve: true,
  heightScale: 1.0,
  dunkStyle: 'two_hand_power',
  celebration: 'flex',
  activeSkill: 'speed_burst',
};

export interface BasketballPlayerStats {
  points: number;
  shotsMade: number;
  shotsAttempted: number;
  threesMade: number;
  dunks: number;
  assists: number;
  blocks: number;
  steals: number;
  fouls: number;
}

export interface BasketballPlayerRuntime {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  team: BasketballTeam;
  isBot: boolean;
  isHost: boolean;
  isReady: boolean;
  online: boolean;
  cosmetics: BasketballCosmetics;
  // 3D kinematic state
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  stamina: number; // 0..100
  skillCooldown: number; // seconds
  skillActiveTimer: number; // seconds
  // Action & animation state
  anim: BasketballAnimState;
  animTime: number;
  dribbleHand: 'left' | 'right';
  dribblePhase: number;
  activeMove: BasketballSpecialMove | null;
  moveTimer: number;
  dunkType: BasketballDunkType | null;
  dunkTimer: number;
  dunkStartX: number;
  dunkStartZ: number;
  shotAnimType: BasketballShotAnimType;
  shotMeterActive: boolean;
  shotMeterValue: number; // 0..1 oscillating sweet spot ~0.78
  shotMeterDir: 1 | -1;
  blockCooldown: number;
  stealCooldown: number;
  stunTimer: number; // ankle-broken or fouled pause
  defending: boolean;
  // Live stats
  stats: BasketballPlayerStats;
  // Shootout tracking
  shotsTaken: number;
}

export interface BasketballBallRuntime {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  state: 'held' | 'dribbling' | 'pass' | 'shot' | 'loose' | 'dunk';
  ownerId: string | null;
  lastTouchId: string | null;
  lastTouchTeam: BasketballTeam | null;
  assistCandidateId: string | null;
  passTargetId: string | null;
  passType: BasketballPassType;
  shotPointsValue: 1 | 2 | 3 | 4;
  shotTouchedRim: boolean;
  shotTouchedBackboard: boolean;
  shotScored: boolean;
  shotTiming: BasketballTimingRating | null;
  shotClockSec: number;
  prevY: number;
  netRipple: number; // 0..1 drives 3D flexing hoop net animation
}

export interface BasketballShootoutSpot {
  id: string;
  label: string;
  x: number;
  z: number;
  points: 1 | 2 | 3 | 4;
  defaultAnim: BasketballShotAnimType;
}

export interface BasketballRoomSettings {
  mode: BasketballMode;
  courtId: BasketballCourtId;
  maxPlayers: number; // 1..4
  shotQuota: BasketballShotQuota;
  winRule: BasketballWinRule;
  seriesLength: BasketballSeriesLength;
  visibility: 'public' | 'private';
}

export interface BasketballRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  mode: BasketballMode;
  court_id: BasketballCourtId;
  visibility: 'public' | 'private';
  max_players: number;
  shot_quota: BasketballShotQuota;
  win_rule: BasketballWinRule;
  series_length: BasketballSeriesLength;
  phase: 'lobby' | 'playing' | 'finished' | 'cancelled';
  blue_score: number;
  red_score: number;
  blue_series_wins: number;
  red_series_wins: number;
  current_turn_user_id: string | null;
  winner_team: BasketballTeam | null;
  winner_user_id: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface BasketballOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  mode: BasketballMode;
  court_id: BasketballCourtId;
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

export interface BasketballLifetimeStats {
  user_id: string;
  matches_played: number;
  wins: number;
  total_points: number;
  threes_made: number;
  dunks_made: number;
  blocks_made: number;
  steals_made: number;
  assists_made: number;
  best_shootout_score: number;
  coins: number;
  selected_cosmetics: Partial<BasketballCosmetics>;
}

export interface BasketballMatchHistoryItem {
  id: string;
  room_id: string;
  mode: BasketballMode;
  court_id: BasketballCourtId;
  blue_score: number;
  red_score: number;
  winner_team: BasketballTeam | null;
  winner_user_id: string | null;
  mvp_user_id: string | null;
  results_json: Array<{
    user_id: string;
    display_name?: string;
    team: BasketballTeam;
    points: number;
    assists: number;
    blocks: number;
    steals: number;
  }>;
  played_at: string;
}

export interface BasketballRemotePacket {
  kind: 'player_pose' | 'ball_sync' | 'action_event' | 'score_sync';
  senderId: string;
  ts: number;
  payload: Record<string, unknown>;
}
