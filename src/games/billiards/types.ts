export type BilliardsBallGroup = 'solids' | 'stripes';

export type BilliardsMatchStatus =
  | 'pending'
  | 'active'
  | 'finished'
  | 'declined'
  | 'cancelled'
  | 'abandoned';

export type BilliardsTurnPhase = 'aiming' | 'shooting' | 'ball_in_hand';

export type BilliardsWinReason =
  | 'eight_ball_pocketed'
  | 'opponent_early_eight_ball'
  | 'opponent_eight_ball_foul'
  | 'opponent_wrong_pocket_eight'
  | 'opponent_surrendered'
  | 'opponent_disconnected'
  | 'practice_cleared';

export interface BilliardsBallState {
  id: number; // 0 = cue ball, 1..7 = solids, 8 = black 8-ball, 9..15 = stripes
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pocketed: boolean;
  pocketId: number | null;
}

export interface BilliardsShotInput {
  angle: number; // radians in XZ plane
  power: number; // [0.06 .. 1.0]
  spinX: number; // [-1 .. 1] left/right english
  spinY: number; // [-1 .. 1] draw(-) / follow(+)
  calledPocket: number | null; // 0..5 when shooting 8-ball
  cueBallX?: number | null;
  cueBallZ?: number | null;
  clientShotId: string;
  clientId: string;
  firedAt: string;
}

export interface BilliardsPhysicsEvent {
  type: 'ball_hit' | 'rail_hit' | 'pocket';
  timeSec: number;
  intensity: number; // 0..1
  ballId: number;
  otherBallId?: number;
  pocketId?: number;
}

export interface BilliardsShotSimulationSummary {
  finalBalls: BilliardsBallState[];
  pocketedOrder: Array<{ ballId: number; pocketId: number }>;
  firstContactBallId: number | null;
  railHitAfterContact: boolean;
  cushionHitBallIds: number[];
  durationSec: number;
  steps: number;
}

export interface BilliardsRulesState {
  mode: 'online' | 'practice';
  player1Id: string;
  player2Id: string;
  currentTurnUserId: string;
  turnNumber: number;
  turnPhase: BilliardsTurnPhase;
  tableOpen: boolean;
  player1Group: BilliardsBallGroup | null;
  player2Group: BilliardsBallGroup | null;
  isBreakShot: boolean;
  calledPocket: number | null;
  player1Score: number;
  player2Score: number;
  player1Fouls: number;
  player2Fouls: number;
  winnerId: string | null;
  winReason: BilliardsWinReason | null;
}

export interface BilliardsRulesEvaluation {
  nextState: BilliardsRulesState;
  updatedBalls: BilliardsBallState[];
  isFoul: boolean;
  foulReason: string | null;
  ballInHand: boolean;
  assignedGroup: BilliardsBallGroup | null;
  summaryText: string;
  matchFinished: boolean;
}

export interface BilliardsPlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface BilliardsMatchRecord {
  id: string;
  conversation_id: string | null;
  player1_id: string;
  player2_id: string;
  status: BilliardsMatchStatus;
  current_turn_user_id: string;
  turn_number: number;
  turn_phase: BilliardsTurnPhase;
  table_open: boolean;
  player1_group: BilliardsBallGroup | null;
  player2_group: BilliardsBallGroup | null;
  is_break_shot: boolean;
  called_pocket: number | null;
  balls_json: BilliardsBallState[];
  player1_score: number;
  player2_score: number;
  player1_fouls: number;
  player2_fouls: number;
  winner_id: string | null;
  win_reason: BilliardsWinReason | null;
  shot_deadline_at: string | null;
  player1_last_seen_at: string | null;
  player2_last_seen_at: string | null;
  rematch_requested_by: string | null;
  rematch_match_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  player1?: BilliardsPlayerProfile | null;
  player2?: BilliardsPlayerProfile | null;
}

export interface BilliardsShotRecord {
  id: string;
  match_id: string;
  turn_number: number;
  shooter_id: string;
  client_shot_id: string;
  client_id: string;
  angle: number;
  power: number;
  spin_x: number;
  spin_y: number;
  called_pocket: number | null;
  cue_ball_placed_x: number | null;
  cue_ball_placed_z: number | null;
  client_fired_at: string;
  server_received_at: string;
  status: 'fired' | 'resolved';
  result_balls_json: BilliardsBallState[] | null;
  pocketed_balls: number[] | null;
  first_contact_ball_id: number | null;
  is_foul: boolean;
  foul_reason: string | null;
  next_turn_user_id: string | null;
}

export interface BilliardsMatchHistoryItem {
  id: string;
  match_id: string;
  winner_id: string | null;
  loser_id: string | null;
  player1_id: string;
  player2_id: string;
  player1_score: number;
  player2_score: number;
  player1_fouls: number;
  player2_fouls: number;
  duration_seconds: number;
  win_reason: BilliardsWinReason | null;
  played_at: string;
  opponent?: BilliardsPlayerProfile | null;
}

export interface BilliardsPlayerStats {
  user_id: string;
  wins: number;
  losses: number;
  current_streak: number;
  best_streak: number;
  total_matches: number;
  total_fouls: number;
  updated_at: string;
}

export interface BilliardsSettings {
  showAimGuide: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..1, default 0.26
}
