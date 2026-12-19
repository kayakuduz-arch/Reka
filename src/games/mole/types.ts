export type MoleGameMode = 'classic' | 'close_word';

export type MoleRoomStatus = 'lobby' | 'playing' | 'finished' | 'cancelled';

export type MolePhase =
  | 'lobby'
  | 'role_reveal'
  | 'clue'
  | 'discussion'
  | 'voting'
  | 'runoff_voting'
  | 'mole_final_guess'
  | 'finished';

export type MoleDifficulty = 'easy' | 'medium';

export type MoleWinningTeam = 'civilians' | 'mole';

export interface MoleWordEntry {
  id: string;
  word: string;
  categoryId: string;
  difficulty: MoleDifficulty;
  group: string;
  closeWord: string;
}

export interface MoleCategoryMeta {
  id: string;
  name: string;
  description: string;
  emoji: string;
  badgeBg: string;
  badgeRing: string;
  wordCount: number;
}

export interface MoleRoomSettings {
  maxPlayers: number; // 3..10
  moleCount: 1 | 2;
  gameMode: MoleGameMode;
  visibility: 'public' | 'private';
  categoryIds: string[];
  clueSeconds: 20 | 35 | 45 | 60;
  discussionSeconds: 45 | 60 | 90 | 120;
  votingSeconds: 25 | 35 | 45 | 60;
  maxRounds: 1 | 2 | 3 | 5;
}

export const MOLE_CLUE_SECONDS = [20, 35, 45, 60] as const;
export const MOLE_DISCUSSION_SECONDS = [45, 60, 90, 120] as const;
export const MOLE_VOTING_SECONDS = [25, 35, 45, 60] as const;
export const MOLE_MAX_ROUNDS = [1, 2, 3, 5] as const;

export const MOLE_EMOTES: readonly { id: string; emoji: string; label: string }[] = [
  { id: 'suspect', emoji: '🤨', label: 'Şüpheli!' },
  { id: 'shock', emoji: '😱', label: 'Köstebek o!' },
  { id: 'laugh', emoji: '😂', label: 'Komik ipucu' },
  { id: 'think', emoji: '🤔', label: 'Düşünüyorum' },
  { id: 'sweat', emoji: '😅', label: 'Ben değilim!' },
  { id: 'clap', emoji: '👏', label: 'Güzel ipucu' },
  { id: 'detective', emoji: '🕵️', label: 'İz üstündeyim' },
  { id: 'fire', emoji: '🔥', label: 'İyi yakaladık' },
];

export interface MolePlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface MoleClueEntry {
  round: number;
  userId: string;
  name: string;
  avatarUrl?: string | null;
  text: string;
  createdAt: string;
}

export interface MoleVoteTallyItem {
  targetId: string;
  count: number;
  voters: string[];
}

export interface MoleVoteHistoryEntry {
  round: number;
  stage: 1 | 2;
  outcome: 'tie_no_elimination' | 'runoff_triggered' | 'mole_caught' | 'civilian_eliminated';
  tally: MoleVoteTallyItem[];
  tiedIds?: string[];
  eliminatedId?: string | null;
  wasMole?: boolean;
}

export interface MoleRoomRecord {
  id: string;
  room_code: string;
  host_id: string;
  status: MoleRoomStatus;
  phase: MolePhase;
  game_mode: MoleGameMode;
  max_players: number;
  mole_count: 1 | 2;
  visibility: 'public' | 'private';
  category_ids: string[];
  clue_seconds: number;
  discussion_seconds: number;
  voting_seconds: number;
  max_rounds: number;
  current_round: number;
  active_category_id: string | null;
  speaker_order: string[];
  speaker_index: number;
  current_speaker_id: string | null;
  clues_json: MoleClueEntry[];
  runoff_candidate_ids: string[];
  vote_history_json: MoleVoteHistoryEntry[];
  caught_mole_id: string | null;
  caught_mole_guess: string | null;
  caught_mole_guess_correct: boolean | null;
  last_eliminated_id: string | null;
  last_eliminated_was_mole: boolean | null;
  phase_started_at: string | null;
  phase_ends_at: string | null;
  winner_team: MoleWinningTeam | null;
  win_reason: string | null;
  revealed_secret_word: string | null;
  revealed_close_word: string | null;
  revealed_mole_ids: string[];
  used_word_ids: string[];
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

export interface MoleRoomPlayerRecord {
  room_id: string;
  user_id: string;
  seat_index: number;
  status: 'invited' | 'joined' | 'left';
  is_ready: boolean;
  is_alive: boolean;
  has_voted: boolean;
  score: number;
  last_delta: number;
  eliminated_round: number | null;
  last_seen_at: string;
  joined_at: string;
  profile?: MolePlayerProfile | null;
}

/** RLS: Sadece user_id = auth.uid() okuyabilir! */
export interface MoleMyRoleRecord {
  room_id: string;
  user_id: string;
  is_mole: boolean;
  shown_word: string | null;
  category_id: string | null;
  word_id: string | null;
  updated_at: string;
}

export interface MoleChatMessage {
  id: string;
  room_id: string;
  sender_id: string | null;
  sender_name: string;
  body: string;
  kind: 'chat' | 'clue' | 'system' | 'emote';
  created_at: string;
}

export interface MoleOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  status: MoleRoomStatus;
  game_mode: MoleGameMode;
  max_players: number;
  mole_count: number;
  category_ids: string[];
  max_rounds: number;
  player_count: number;
  created_at: string;
  host?: MolePlayerProfile | null;
}

export interface MolePlayerStats {
  user_id: string;
  matches_played: number;
  wins: number;
  civilian_wins: number;
  mole_wins: number;
  moles_caught: number;
  final_guess_wins: number;
  current_streak: number;
  best_streak: number;
  total_score: number;
  updated_at: string;
}

export interface MoleMatchHistoryItem {
  id: string;
  room_id: string;
  room_code: string;
  game_mode: MoleGameMode;
  category_id: string | null;
  secret_word: string;
  close_word: string | null;
  winner_team: MoleWinningTeam;
  win_reason: string;
  player_ids: string[];
  mole_ids: string[];
  scores_json: Array<{
    userId: string;
    isMole: boolean;
    score: number;
    delta: number;
    won: boolean;
  }>;
  created_at: string;
}

export interface MoleEmoteEvent {
  userId: string;
  displayName: string;
  emoji: string;
  label: string;
  ts: number;
}
