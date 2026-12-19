import type { HangmanTopicId } from './topics';

export const HANGMAN_MAX_HEARTS = 5;
export const HANGMAN_MAX_HINTS_PER_ROUND = 2;
export const HANGMAN_HINT_COST_POINTS = 50;
export const HANGMAN_DEFAULT_ROUND_SECONDS = 90;

export type HangmanRoomMode = 'private' | 'open';
export type HangmanRoomStatus = 'waiting' | 'playing' | 'round_over' | 'finished' | 'cancelled';
export type HangmanPlayerStatus = 'invited' | 'joined' | 'left';
export type HangmanPracticeMode = 'solo' | 'bot_1v1' | 'bot_4p';
export type HangmanBotDifficulty = 'kolay' | 'orta' | 'usta';

export interface HangmanProfileMini {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

/**
 * Her oyuncunun tamamen bağımsız tahta durumu:
 * A oyuncusu bir harfi bulduğunda yalnızca A oyuncusunda açılır.
 */
export interface HangmanPlayerBoardState {
  userId: string;
  guessedLetters: string[];
  correctLetters: string[];
  wrongLetters: string[];
  mistakes: number;
  heartsLeft: number;
  hintsUsed: number;
  revealedCount: number;
  totalLetters: number;
  solved: boolean;
  eliminated: boolean;
  finishedAtMs: number | null;
}

export interface HangmanRoundState {
  roundNumber: number;
  topicId: HangmanTopicId;
  secretWord: string;
  startedAtMs: number;
  status: 'active' | 'won' | 'all_eliminated' | 'timeout';
  winnerId: string | null;
  boards: Record<string, HangmanPlayerBoardState>;
}

export interface HangmanGuessOutcome {
  accepted: boolean;
  reason?: string;
  letter: string;
  isHit: boolean;
  occurrences: number;
  actorBoard: HangmanPlayerBoardState;
  roundFinished: boolean;
  roundWinnerId: string | null;
  nextState: HangmanRoundState;
}

/**
 * Sunucu tarafı kamusal oda kaydı (gizli kelimeyi ASLA taşımaz; yalnızca maske/uzunluk bilgisi)
 */
export interface HangmanRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  mode: HangmanRoomMode;
  max_players: number;
  total_rounds: number;
  topic_id: HangmanTopicId | 'random';
  active_topic_id: HangmanTopicId | null;
  status: HangmanRoomStatus;
  version: number;
  round_number: number;
  word_length: number;
  word_letter_count: number;
  word_space_indices: number[];
  revealed_word_after_round: string | null;
  round_winner_id: string | null;
  winner_id: string | null;
  round_deadline_at: string | null;
  last_action_summary: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Odadaki her oyuncunun kamusal ilerleme kaydı
 * (Hangi harfleri açtığını gizler; yalnızca kaç harf bildiği ve kaç kalbi kaldığı görünür!)
 */
export interface HangmanRoomPlayerRecord {
  room_id: string;
  user_id: string;
  seat_index: number;
  status: HangmanPlayerStatus;
  is_ready: boolean;
  score: number;
  rounds_won: number;
  hearts_left: number;
  mistakes: number;
  revealed_count: number;
  solved: boolean;
  eliminated: boolean;
  finished_at: string | null;
  last_seen_at: string;
  joined_at: string;
  profile?: HangmanProfileMini;
}

/**
 * Yalnızca kendi oyuncusuna açık (RLS user_id = auth.uid()) kişisel tahta kaydı
 */
export interface HangmanMyBoardRecord {
  room_id: string;
  user_id: string;
  round_number: number;
  masked_chars: string[]; // örn. ["_", "A", "N", "K", "A", " ", "_", "U", "Ş", "U"]
  guessed_letters: string[];
  correct_letters: string[];
  wrong_letters: string[];
  mistakes: number;
  hearts_left: number;
  hints_used: number;
  revealed_count: number;
  solved: boolean;
  eliminated: boolean;
  updated_at: string;
}

export interface HangmanOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  topic_id: HangmanTopicId | 'random';
  max_players: number;
  total_rounds: number;
  player_count: number;
  created_at: string;
  host?: HangmanProfileMini;
}

export interface HangmanPlayerStats {
  user_id: string;
  wins: number;
  losses: number;
  rounds_won: number;
  words_solved: number;
  total_matches: number;
  total_points: number;
  current_streak: number;
  best_streak: number;
  updated_at: string;
}

export interface HangmanMatchHistoryItem {
  id: string;
  room_id: string;
  winner_id: string | null;
  player_ids: string[];
  topic_id: string;
  rounds_played: number;
  results_json: Array<{
    user_id: string;
    score: number;
    rounds_won: number;
    rank: number;
  }>;
  played_at: string;
  winner?: HangmanProfileMini;
}

export interface HangmanReactionBroadcast {
  senderId: string;
  emoji: string;
  label?: string;
}
