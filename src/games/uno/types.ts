export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';

export type UnoCardKind = 'number' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  kind: UnoCardKind;
  value: number | null; // 0..9 for number cards, null for action/wild
}

export type UnoRoomStatus = 'waiting' | 'playing' | 'round_over' | 'finished' | 'cancelled';

export type UnoTurnPhase =
  | 'play'
  | 'drawn_playable'
  | 'wild4_challenge'
  | 'round_over'
  | 'finished';

export interface UnoPendingWild4 {
  playedBy: string;
  targetUserId: string;
  previousColor: UnoColor;
  chosenColor: UnoColor;
  finishesRound: boolean;
}

export interface UnoLastAction {
  type: string;
  actorId?: string;
  targetId?: string;
  card?: UnoCard;
  chosenColor?: UnoColor;
  penaltyCount?: number;
  calledUno?: boolean;
  challengeSuccess?: boolean;
  roundNumber?: number;
  at?: string;
}

export interface UnoPlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface UnoRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  mode: 'private' | 'open';
  max_players: number;
  target_score: number; // 500 or 0 (single round)
  status: UnoRoomStatus;
  version: number;
  round_number: number;
  direction: 1 | -1;
  current_turn_user_id: string | null;
  turn_phase: UnoTurnPhase;
  active_color: UnoColor | null;
  top_discard_card: UnoCard | null;
  draw_pile_count: number;
  discard_pile_count: number;
  pending_wild4: UnoPendingWild4 | null;
  uno_vulnerable_user_id: string | null;
  round_winner_id: string | null;
  round_points_awarded: number;
  winner_id: string | null;
  last_action_summary: string | null;
  last_action_json: UnoLastAction | null;
  turn_deadline_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UnoRoomPlayerRecord {
  room_id: string;
  user_id: string;
  seat_index: number;
  status: 'invited' | 'joined' | 'left';
  is_ready: boolean;
  card_count: number;
  score: number;
  called_uno: boolean;
  last_seen_at: string;
  joined_at: string;
  profile?: UnoPlayerProfile | null;
}

export interface UnoMyHandRecord {
  room_id: string;
  user_id: string;
  cards: UnoCard[];
  drawn_card_id: string | null;
  updated_at: string;
}

export interface UnoEventRecord {
  id: string;
  room_id: string;
  seq: number;
  actor_id: string | null;
  client_action_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface UnoOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  max_players: number;
  target_score: number;
  player_count: number;
  created_at: string;
  host?: UnoPlayerProfile | null;
}

export interface UnoMatchHistoryItem {
  id: string;
  room_id: string;
  player_ids: string[];
  winner_id: string | null;
  target_score: number;
  rounds_played: number;
  results_json: Array<{
    user_id: string;
    score: number;
    card_count: number;
    status: string;
  }>;
  duration_seconds: number;
  played_at: string;
  winner?: UnoPlayerProfile | null;
}

export interface UnoPlayerStats {
  user_id: string;
  wins: number;
  losses: number;
  rounds_won: number;
  total_points: number;
  total_matches: number;
  current_streak: number;
  best_streak: number;
  updated_at: string;
}

export interface UnoSettings {
  soundEnabled: boolean;
  soundVolume: number;
}
