export type DrawGuessTool =
  | 'pen'
  | 'eraser'
  | 'bucket'
  | 'line'
  | 'rect'
  | 'circle';

export type DrawGuessRoomStatus = 'waiting' | 'playing' | 'finished' | 'cancelled';

export type DrawGuessPhase =
  | 'lobby'
  | 'choosing_word'
  | 'drawing'
  | 'turn_result'
  | 'finished';

export interface DrawGuessCategoryMeta {
  id: string;
  name: string;
  description: string;
  emoji: string;
  badgeBg: string;
  badgeRing: string;
  group: 'classic' | 'daily' | 'world' | 'fandom';
  words: readonly string[];
}

export interface DrawGuessRoomSettings {
  maxPlayers: number; // 2..10
  targetScore: 60 | 90 | 120 | 180 | 240;
  isPublic: boolean;
  language: 'tr';
  drawSeconds: 60 | 80 | 100 | 120;
  totalRounds: 2 | 3 | 5 | 7 | 10;
  categoryIds: string[];
}

export const DRAWGUESS_TARGET_SCORES = [60, 90, 120, 180, 240] as const;
export const DRAWGUESS_DRAW_SECONDS = [60, 80, 100, 120] as const;
export const DRAWGUESS_TOTAL_ROUNDS = [2, 3, 5, 7, 10] as const;

export const DRAWGUESS_COLOR_PALETTE: readonly string[] = [
  '#0f172a', // Siyah
  '#475569', // Koyu Gri
  '#94a3b8', // Açık Gri
  '#ffffff', // Beyaz
  '#991b1b', // Bordo
  '#ef4444', // Kırmızı
  '#f97316', // Turuncu
  '#f59e0b', // Kehribar
  '#facc15', // Sarı
  '#84cc16', // Fıstık Yeşili
  '#22c55e', // Yeşil
  '#15803d', // Koyu Yeşil
  '#14b8a6', // Turkuaz
  '#06b6d4', // Camgöbeği
  '#38bdf8', // Açık Mavi
  '#2563eb', // Canlı Mavi
  '#1e3a8a', // Lacivert
  '#6366f1', // İndigo
  '#9333ea', // Mor
  '#d946ef', // Eflatun
  '#ec4899', // Pembe
  '#fda4af', // Açık Pembe
  '#fdba74', // Ten Rengi
  '#78350f', // Kahverengi
];

export const DRAWGUESS_BRUSH_SIZES = [3, 7, 13, 21, 32] as const;

export const DRAWGUESS_CHAT_EMOJIS = [
  '👏',
  '😂',
  '🔥',
  '😮',
  '🎨',
  '🤔',
  '❤️',
  '🎉',
] as const;

export interface DrawGuessPlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface DrawGuessWordOption {
  word: string;
  categoryId: string;
}

export interface DrawGuessTurnSummaryItem {
  user_id: string;
  display_name?: string;
  points: number;
  rank: number;
}

export interface DrawGuessTurnSummary {
  word: string;
  category_id: string;
  drawer_id: string;
  drawer_points: number;
  correct_count: number;
  guessers: DrawGuessTurnSummaryItem[];
}

export interface DrawGuessRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  is_public: boolean;
  max_players: number;
  target_score: number;
  draw_seconds: number;
  total_rounds: number;
  language: string;
  category_ids: string[];
  status: DrawGuessRoomStatus;
  phase: DrawGuessPhase;
  version: number;
  current_round: number;
  turn_index: number;
  current_drawer_id: string | null;
  current_category_id: string | null;
  word_mask: string | null;
  hint_count: number;
  revealed_word: string | null;
  turn_summary_json: DrawGuessTurnSummary | null;
  used_words: string[];
  winner_id: string | null;
  turn_started_at: string | null;
  phase_deadline_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DrawGuessRoomPlayerRecord {
  room_id: string;
  user_id: string;
  seat_index: number;
  status: 'invited' | 'joined' | 'left' | 'declined';
  is_ready: boolean;
  score: number;
  has_guessed_current: boolean;
  current_turn_points: number;
  correct_guesses_total: number;
  draw_turns_completed: number;
  last_seen_at: string;
  joined_at: string;
  profile?: DrawGuessPlayerProfile | null;
}

export interface DrawGuessDrawerSecretRecord {
  room_id: string;
  drawer_id: string;
  word_options: DrawGuessWordOption[];
  chosen_word: string | null;
  chosen_category_id: string | null;
  updated_at: string;
}

export interface DrawGuessMessageRecord {
  id: string;
  room_id: string;
  sender_id: string | null;
  sender_name: string;
  body: string;
  kind: 'guess' | 'correct' | 'close' | 'system' | 'emoji';
  points_awarded: number;
  created_at: string;
}

export interface DrawGuessOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  max_players: number;
  player_count: number;
  total_rounds: number;
  target_score: number;
  draw_seconds: number;
  category_ids: string[];
  status: DrawGuessRoomStatus;
  phase: DrawGuessPhase;
  created_at: string;
  host?: DrawGuessPlayerProfile | null;
}

export interface DrawGuessPlayerStats {
  user_id: string;
  wins: number;
  matches_played: number;
  words_guessed: number;
  words_drawn: number;
  total_points: number;
  best_score: number;
  updated_at: string;
}

/** Normalized [0..1] canvas drawing operation for pixel-perfect multi-device sync */
export type DrawCommand =
  | {
      id: string;
      kind: 'stroke';
      tool: 'pen' | 'eraser';
      color: string;
      size: number; // relative to 960px canvas width
      points: Array<[number, number]>; // normalized [0..1, 0..1]
    }
  | {
      id: string;
      kind: 'shape';
      tool: 'line' | 'rect' | 'circle';
      color: string;
      size: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      id: string;
      kind: 'fill';
      color: string;
      x: number;
      y: number;
    };

export type DrawBroadcastPacket =
  | {
      type: 'stroke_start';
      id: string;
      tool: 'pen' | 'eraser';
      color: string;
      size: number;
      pt: [number, number];
    }
  | {
      type: 'stroke_points';
      id: string;
      pts: Array<[number, number]>;
    }
  | {
      type: 'commit_cmd';
      cmd: DrawCommand;
    }
  | {
      type: 'undo';
      count: number;
    }
  | {
      type: 'redo';
      cmd: DrawCommand;
    }
  | {
      type: 'clear';
    }
  | {
      type: 'sync_request';
      requesterId: string;
    }
  | {
      type: 'sync_state';
      targetId?: string;
      commands: DrawCommand[];
    };
