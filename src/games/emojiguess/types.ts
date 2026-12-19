export type EmojiGuessDifficulty = 'easy' | 'medium' | 'hard';
export type EmojiGuessDifficultyFilter = 'all' | EmojiGuessDifficulty;

export type EmojiGuessRoomStatus = 'lobby' | 'playing' | 'finished' | 'cancelled';

export type EmojiGuessPhase =
  | 'lobby'
  | 'narrating'
  | 'turn_reveal'
  | 'finished';

export interface EmojiGuessWordEntry {
  id: string;
  word: string;
  categoryId: string;
  difficulty: EmojiGuessDifficulty;
}

export interface EmojiGuessCategoryMeta {
  id: string;
  name: string;
  description: string;
  emoji: string;
  badgeBg: string;
  badgeRing: string;
  wordCount: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
}

export interface EmojiGuessRoomSettings {
  maxPlayers: number; // 2..10
  visibility: 'public' | 'private';
  categoryIds: string[];
  turnSeconds: 30 | 45 | 60 | 90;
  totalRounds: 2 | 3 | 5 | 10;
  difficulty: EmojiGuessDifficultyFilter;
  targetScore: 0 | 200 | 300 | 500 | 800;
}

export const EMOJI_TURN_SECONDS = [30, 45, 60, 90] as const;
export const EMOJI_TOTAL_ROUNDS = [2, 3, 5, 10] as const;
export const EMOJI_TARGET_SCORES = [0, 200, 300, 500, 800] as const;

export interface EmojiGuessPlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface EmojiGuessTurnSummary {
  round: number;
  turnIndex: number;
  narratorId: string;
  narratorName: string;
  categoryId: string;
  word: string;
  emojis: string[];
  correctGuessers: Array<{
    userId: string;
    name: string;
    points: number;
    rank: number;
  }>;
  narratorPoints: number;
}

export interface EmojiGuessRoomRecord {
  id: string;
  room_code: string;
  host_id: string;
  status: EmojiGuessRoomStatus;
  phase: EmojiGuessPhase;
  visibility: 'public' | 'private';
  max_players: number;
  category_ids: string[];
  turn_seconds: number;
  total_rounds: number;
  difficulty: EmojiGuessDifficultyFilter;
  target_score: number;
  current_round: number;
  turn_order: string[];
  turn_index: number;
  current_narrator_id: string | null;
  active_category_id: string | null;
  current_emojis: string[];
  emojis_sent_at: string | null;
  correct_guesser_ids: string[];
  turn_started_at: string | null;
  turn_ends_at: string | null;
  revealed_word: string | null;
  last_turn_summary: EmojiGuessTurnSummary | null;
  turn_history_json: EmojiGuessTurnSummary[];
  used_word_ids: string[];
  winner_ids: string[];
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

export interface EmojiGuessRoomPlayerRecord {
  room_id: string;
  user_id: string;
  seat_index: number;
  status: 'invited' | 'joined' | 'left';
  is_ready: boolean;
  score: number;
  correct_guesses: number;
  narrated_count: number;
  last_delta: number;
  last_seen_at: string;
  joined_at: string;
  profile?: EmojiGuessPlayerProfile | null;
}

/** RLS: Yalnızca narrator_id = auth.uid() okuyabilir! */
export interface EmojiGuessNarratorSecretRecord {
  room_id: string;
  narrator_id: string;
  word_id: string;
  category_id: string;
  secret_word: string;
  difficulty: EmojiGuessDifficulty;
  updated_at: string;
}

export interface EmojiGuessMessageRecord {
  id: string;
  room_id: string;
  sender_id: string | null;
  sender_name: string;
  body: string;
  kind: 'guess' | 'correct' | 'close' | 'system' | 'chat';
  created_at: string;
}

export interface EmojiGuessOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  status: EmojiGuessRoomStatus;
  max_players: number;
  category_ids: string[];
  total_rounds: number;
  turn_seconds: number;
  difficulty: EmojiGuessDifficultyFilter;
  player_count: number;
  created_at: string;
  host?: EmojiGuessPlayerProfile | null;
}

export interface EmojiGuessPlayerStats {
  user_id: string;
  matches_played: number;
  wins: number;
  total_correct_guesses: number;
  total_narrations: number;
  total_score: number;
  best_score: number;
  updated_at: string;
}

export interface EmojiGuessMatchHistoryItem {
  id: string;
  room_id: string;
  room_code: string;
  player_ids: string[];
  winner_ids: string[];
  total_rounds: number;
  scores_json: Array<{
    userId: string;
    score: number;
    correctGuesses: number;
    narratedCount: number;
    rank: number;
  }>;
  words_json: Array<{
    word: string;
    categoryId: string;
    emojis: string[];
  }>;
  created_at: string;
}
