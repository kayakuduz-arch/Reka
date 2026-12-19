export type TruthDarePhase =
  | 'lobby'
  | 'spin'
  | 'choose_mode'
  | 'write_prompt'
  | 'perform'
  | 'review'
  | 'round_result'
  | 'finished'
  | 'cancelled';

export type TruthDareMode = 'truth' | 'dare';
export type TruthDareEmoteId = 'laugh' | 'blush' | 'clap' | 'devil' | 'think' | 'shock';

export type TruthDareReportReason =
  | 'harassment'
  | 'threat'
  | 'insult'
  | 'inappropriate_content'
  | 'dangerous_dare'
  | 'personal_info_request'
  | 'cheating'
  | 'spam'
  | 'other';

export const TRUTHDARE_REPORT_REASONS: readonly { id: TruthDareReportReason; label: string }[] = [
  { id: 'harassment', label: 'Taciz' },
  { id: 'threat', label: 'Tehdit' },
  { id: 'insult', label: 'Hakaret' },
  { id: 'inappropriate_content', label: 'Uygunsuz içerik' },
  { id: 'dangerous_dare', label: 'Tehlikeli görev isteme' },
  { id: 'personal_info_request', label: 'Kişisel bilgi isteme' },
  { id: 'cheating', label: 'Hile' },
  { id: 'spam', label: 'Spam' },
  { id: 'other', label: 'Diğer' },
];

export const TRUTHDARE_MIN_PLAYERS = 3;
export const TRUTHDARE_MAX_PLAYERS = 12;
export const TRUTHDARE_MAX_PROMPT_CHARS = 180;
export const TRUTHDARE_MAX_ANSWER_CHARS = 260;

export const TRUTHDARE_EMOTES: readonly { id: TruthDareEmoteId; emoji: string; label: string }[] = [
  { id: 'laugh', emoji: '😂', label: 'Gül' },
  { id: 'blush', emoji: '😳', label: 'Utan' },
  { id: 'clap', emoji: '👏', label: 'Alkış' },
  { id: 'devil', emoji: '😈', label: 'Cesur' },
  { id: 'think', emoji: '🤔', label: 'Düşün' },
  { id: 'shock', emoji: '😱', label: 'Şok' },
];

export interface TruthDareRoomSettings {
  maxPlayers: number; // 3..12
  totalRounds: number; // 10, 15, 20, veya 0 (Sınırsız)
  passesPerPlayer: number; // varsayılan 2
  chooseSeconds: number; // 15
  writeSeconds: number; // 45
  answerSeconds: number; // 60
  dareSeconds: number; // 30, 60, 120
  scoringEnabled: boolean;
  emotesEnabled: boolean;
  allowVoiceAnswer: boolean;
  allowSpectators: boolean;
}

export const DEFAULT_TRUTHDARE_SETTINGS: TruthDareRoomSettings = {
  maxPlayers: 8,
  totalRounds: 10,
  passesPerPlayer: 2,
  chooseSeconds: 15,
  writeSeconds: 45,
  answerSeconds: 60,
  dareSeconds: 60,
  scoringEnabled: true,
  emotesEnabled: true,
  allowVoiceAnswer: false,
  allowSpectators: true,
};

export interface TruthDarePlayer {
  id: string;
  seatIndex: number; // 0..11
  username: string;
  displayName: string;
  avatarUrl: string | null;
  frameId?: string | null;
  isHost: boolean;
  isBot: boolean;
  isSpectator: boolean;
  isReady: boolean;
  online: boolean;
  isAfk: boolean;
  missedTurns: number;
  score: number;
  passesLeft: number;
  streak: number;
  maxStreak: number;
  truthCompleted: number;
  dareCompleted: number;
  passesUsed: number;
  declinedCount: number;
  activeEmote?: TruthDareEmoteId | null;
  activeEmoteAt?: number;
}

export interface TruthDareRoundData {
  roundNumber: number;
  spinnerId: string;
  askerId: string; // Şişenin arka ucu (görevi/soruyu veren A)
  targetId: string; // Şişenin ağız ucu (görevi/soruyu yapan B)
  bottleSeed: number; // Fizik animasyonu deterministik ekstra tur sayısı
  mode: TruthDareMode | null; // 'truth' | 'dare'
  promptText: string | null;
  answerText: string | null;
  answerIsVoice: boolean;
  targetMarkedDone: boolean;
  outcome:
    | 'pending'
    | 'completed'
    | 'not_completed'
    | 'declined'
    | 'passed'
    | 'timeout';
  outcomeNote: string | null;
  pointsAwarded: number;
  streakAchieved: number;
}

export interface TruthDareModerationRecord {
  id: string;
  matchId: string;
  roundNumber: number;
  reporterId: string;
  reportedUserId: string;
  askerId: string;
  targetId: string;
  mode: TruthDareMode | null;
  promptText: string | null;
  answerText: string | null;
  reason: TruthDareReportReason;
  note: string;
  status: 'queued_for_review'; // Asla otomatik hesap askıya alma yok!
  createdAtMs: number;
}

export interface TruthDareMatchState {
  roomId: string;
  roomCode: string; // REKA-4821
  phase: TruthDarePhase;
  roundNumber: number;
  phaseEndsAtMs: number;
  settings: TruthDareRoomSettings;
  players: TruthDarePlayer[];
  currentRound: TruthDareRoundData | null;
  lastSpinnerIndex: number;
  startedAtMs: number | null;
  finishedAtMs: number | null;
  moderationQueue: TruthDareModerationRecord[];
  reporterRecentCount: Record<string, number>; // Asılsız/spam rapor tespiti
}

export interface TruthDareOpenRoomSummary {
  id: string;
  room_code: string;
  host_id: string;
  max_players: number;
  player_count: number;
  settings_json: TruthDareRoomSettings;
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface TruthDareLifetimeStats {
  user_id: string;
  matches_played: number;
  truths_completed: number;
  dares_completed: number;
  best_streak: number;
  total_points: number;
  updated_at: string;
}
