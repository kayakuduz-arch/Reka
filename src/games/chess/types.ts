export type ChessColor = 'w' | 'b';

export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type ChessPromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface ChessPiece {
  color: ChessColor;
  type: ChessPieceType;
}

export type ChessMatchStatus =
  | 'pending'
  | 'active'
  | 'finished'
  | 'declined'
  | 'cancelled'
  | 'abandoned';

export type ChessEndReason =
  | 'checkmate'
  | 'timeout'
  | 'draw_agreement'
  | 'stalemate'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'insufficient_material'
  | 'resignation'
  | 'opponent_disconnected';

export type ChessTimeControlSeconds = 60 | 180 | 300 | 600 | 900 | 0;

export const CHESS_TIME_CONTROLS: ReadonlyArray<{
  seconds: ChessTimeControlSeconds;
  label: string;
  shortLabel: string;
  category: string;
}> = [
  { seconds: 60, label: '1 Dakika', shortLabel: '1 dk', category: 'Bullet' },
  { seconds: 180, label: '3 Dakika', shortLabel: '3 dk', category: 'Yıldırım' },
  { seconds: 300, label: '5 Dakika', shortLabel: '5 dk', category: 'Yıldırım' },
  { seconds: 600, label: '10 Dakika', shortLabel: '10 dk', category: 'Hızlı' },
  { seconds: 900, label: '15 Dakika', shortLabel: '15 dk', category: 'Klasik' },
  { seconds: 0, label: 'Süresiz', shortLabel: '∞', category: 'Arkadaş Maçı' },
] as const;

export interface ChessMoveCandidate {
  from: string; // e.g. 'e2'
  to: string; // e.g. 'e4'
  piece: ChessPieceType;
  color: ChessColor;
  captured?: ChessPieceType | null;
  promotion?: ChessPromotionPiece | null;
  isCastleKingSide?: boolean;
  isCastleQueenSide?: boolean;
  isEnPassant?: boolean;
  san?: string;
}

export interface ChessParsedState {
  board: Array<ChessPiece | null>; // 64 squares: index 0 = a8 .. 63 = h1
  turn: ChessColor;
  castling: {
    wK: boolean;
    wQ: boolean;
    bK: boolean;
    bQ: boolean;
  };
  enPassantSquare: string | null;
  halfMoveClock: number;
  fullMoveNumber: number;
}

export interface ChessMoveOutcome {
  ok: boolean;
  error?: string;
  move?: ChessMoveCandidate;
  san?: string;
  fen?: string;
  positionKey?: string;
  isCheck?: boolean;
  isCheckmate?: boolean;
  isStalemate?: boolean;
  isInsufficientMaterial?: boolean;
  isFiftyMoveRule?: boolean;
  isThreefoldRepetition?: boolean;
  endReason?: ChessEndReason | null;
  winnerColor?: ChessColor | null;
}

export interface ChessPlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface ChessMatchRecord {
  id: string;
  conversation_id: string | null;
  white_player_id: string;
  black_player_id: string;
  created_by: string;
  status: ChessMatchStatus;
  mode: 'friend' | 'quick';
  is_public: boolean;
  time_control_seconds: number;
  fen: string;
  turn_color: ChessColor;
  current_turn_user_id: string;
  move_count: number;
  halfmove_clock: number;
  white_time_ms: number;
  black_time_ms: number;
  turn_started_at: string | null;
  last_move_from: string | null;
  last_move_to: string | null;
  last_move_san: string | null;
  is_check: boolean;
  draw_offered_by: string | null;
  winner_id: string | null;
  end_reason: ChessEndReason | null;
  white_last_seen_at: string | null;
  black_last_seen_at: string | null;
  rematch_requested_by: string | null;
  rematch_match_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  server_time_ms?: number;
  white_player?: ChessPlayerProfile | null;
  black_player?: ChessPlayerProfile | null;
}

export interface ChessMoveRecord {
  id: string;
  match_id: string;
  ply: number;
  player_id: string;
  client_move_id: string;
  from_square: string;
  to_square: string;
  piece: ChessPieceType;
  captured_piece: ChessPieceType | null;
  promotion: ChessPromotionPiece | null;
  san: string;
  fen_after: string;
  is_check: boolean;
  is_checkmate: boolean;
  white_time_ms: number;
  black_time_ms: number;
  created_at: string;
}

export interface ChessMatchHistoryItem {
  id: string;
  match_id: string;
  white_player_id: string;
  black_player_id: string;
  winner_id: string | null;
  end_reason: ChessEndReason;
  move_count: number;
  time_control_seconds: number;
  duration_seconds: number;
  final_fen: string;
  white_elo_delta: number;
  black_elo_delta: number;
  played_at: string;
  opponent?: ChessPlayerProfile | null;
}

export interface ChessPlayerStats {
  user_id: string;
  wins: number;
  losses: number;
  draws: number;
  total_matches: number;
  current_streak: number;
  best_streak: number;
  elo_rating: number;
  updated_at: string;
}

export interface ChessSettings {
  soundEnabled: boolean;
  soundVolume: number; // 0..1 default 0.26
  showCoordinates: boolean;
}

export interface ChessChatBubbleEvent {
  id: string;
  userId: string;
  username: string;
  kind: 'emoji' | 'text';
  content: string;
  at: number;
}
