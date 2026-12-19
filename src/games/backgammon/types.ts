export type BackgammonPlayerKey = 'p1' | 'p2';

export type BackgammonMatchStatus =
  | 'waiting'
  | 'active'
  | 'finished'
  | 'declined'
  | 'cancelled'
  | 'abandoned';

export type BackgammonTurnPhase = 'rolling' | 'moving';

export type BackgammonWinType = 'normal' | 'gammon' | 'backgammon';

export type BackgammonEndReason =
  | 'borne_off'
  | 'gammon'
  | 'backgammon'
  | 'resignation'
  | 'timeout'
  | 'opponent_disconnected';

/**
 * Standart Tavla tahta durumu:
 * - points[0..23] -> 1..24 numaralı haneler
 *   +n => p1 (Açık / İnci taşlar, 24 -> 1 yönünde ilerler, iç saha 1..6)
 *   -n => p2 (Koyu / Arduvaz taşlar, 1 -> 24 yönünde ilerler, iç saha 19..24)
 */
export interface BackgammonBoardState {
  points: number[];
  barP1: number;
  barP2: number;
  borneOffP1: number;
  borneOffP2: number;
}

/**
 * Tek zar adımı seçeneği:
 * - from: 0 = Bar, 1..24 = Tahta hanesi
 * - to: 1..24 = Tahta hanesi, 25 = Toplama alanı (Bear-off)
 */
export interface BackgammonMoveOption {
  from: number;
  to: number;
  die: number;
  isHit: boolean;
  isBearOff: boolean;
  isBarEntry: boolean;
}

export interface BackgammonLastMove {
  player: BackgammonPlayerKey;
  from: number;
  to: number;
  die: number;
  hit: boolean;
  borneOff: boolean;
  turnNumber: number;
  at: string;
}

export interface BackgammonPlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface BackgammonMatchRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  mode: 'friend' | 'open';
  created_by: string;
  player1_id: string;
  player2_id: string | null;
  player1_ready: boolean;
  player2_ready: boolean;
  status: BackgammonMatchStatus;
  version: number;
  points: number[];
  bar_p1: number;
  bar_p2: number;
  borne_off_p1: number;
  borne_off_p2: number;
  current_turn_player: BackgammonPlayerKey;
  current_turn_user_id: string | null;
  turn_phase: BackgammonTurnPhase;
  turn_number: number;
  dice: number[];
  remaining_dice: number[];
  opening_p1_die: number | null;
  opening_p2_die: number | null;
  move_count: number;
  last_move_json: BackgammonLastMove | null;
  last_action_summary: string | null;
  player1_score: number;
  player2_score: number;
  winner_id: string | null;
  win_type: BackgammonWinType | null;
  points_awarded: number;
  end_reason: BackgammonEndReason | null;
  turn_deadline_at: string | null;
  player1_last_seen_at: string | null;
  player2_last_seen_at: string | null;
  rematch_requested_by: string | null;
  rematch_match_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  player1?: BackgammonPlayerProfile | null;
  player2?: BackgammonPlayerProfile | null;
}

export type BackgammonEventType =
  | 'room_created'
  | 'player_joined'
  | 'player_ready'
  | 'match_started'
  | 'dice_rolled'
  | 'move'
  | 'no_moves'
  | 'turn_passed'
  | 'match_finished';

export interface BackgammonEventRecord {
  id: string;
  match_id: string;
  seq: number;
  actor_id: string | null;
  client_action_id: string | null;
  event_type: BackgammonEventType;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface BackgammonOpenRoomItem {
  id: string;
  room_code: string;
  player1_id: string;
  created_at: string;
  host?: BackgammonPlayerProfile | null;
}

export interface BackgammonMatchHistoryItem {
  id: string;
  match_id: string;
  player1_id: string;
  player2_id: string;
  winner_id: string | null;
  win_type: BackgammonWinType;
  end_reason: BackgammonEndReason;
  points_awarded: number;
  player1_borne_off: number;
  player2_borne_off: number;
  move_count: number;
  duration_seconds: number;
  played_at: string;
  opponent?: BackgammonPlayerProfile | null;
}

export interface BackgammonPlayerStats {
  user_id: string;
  wins: number;
  losses: number;
  gammons: number;
  backgammons: number;
  total_points: number;
  total_matches: number;
  current_streak: number;
  best_streak: number;
  updated_at: string;
}

export interface BackgammonSettings {
  soundEnabled: boolean;
  soundVolume: number;
}
