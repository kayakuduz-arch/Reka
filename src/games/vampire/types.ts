export type VampireRole = 'vampire' | 'doctor' | 'detective' | 'villager';
export type VampireTeam = 'vampires' | 'villagers';

export type VampirePhase =
  | 'lobby'
  | 'role_reveal'
  | 'night'
  | 'dawn'
  | 'discussion'
  | 'voting'
  | 'elimination'
  | 'finished';

export type VampireRoomMode = 'quick' | 'private' | 'friends';
export type VampireTieRule = 'no_elimination' | 'runoff';
export type VampireKillRule = 'majority' | 'consensus';
export type VampireEmoteId = 'wave' | 'cheer' | 'suspect' | 'shock' | 'laugh';
export type VampireChatChannel = 'all' | 'vampire' | 'ghost';

export const VAMPIRE_MIN_PLAYERS = 7;
export const VAMPIRE_MAX_PLAYERS = 20;

export interface VampireRoleDistribution {
  vampires: number;
  doctors: number;
  detectives: number;
  villagers: number;
}

export interface VampireRoomSettings {
  maxPlayers: number; // 7..20
  isPrivate: boolean;
  roleMode: 'auto' | 'custom';
  customRoles?: Partial<Omit<VampireRoleDistribution, 'villagers'>>;
  nightSeconds: number; // örn. 30
  discussionSeconds: number; // örn. 90
  votingSeconds: number; // örn. 30
  revealRoleOnDeath: boolean;
  tieRule: VampireTieRule;
  vampireKillRule: VampireKillRule; // 'majority' (oy fazlalığı) veya 'consensus' (ortak karar)
  allowDoctorSelfProtect: boolean;
  nightVoiceMuted: boolean;
  proximityVoice: boolean;
}

export const DEFAULT_VAMPIRE_SETTINGS: VampireRoomSettings = {
  maxPlayers: 12,
  isPrivate: false,
  roleMode: 'auto',
  nightSeconds: 30,
  discussionSeconds: 90,
  votingSeconds: 30,
  revealRoleOnDeath: true,
  tieRule: 'no_elimination',
  vampireKillRule: 'majority',
  allowDoctorSelfProtect: true,
  nightVoiceMuted: true,
  proximityVoice: true,
};

export interface VampireAvatarCosmetics {
  skinTone: string;
  hairStyle: 0 | 1 | 2 | 3 | 4 | 5;
  hairColor: string;
  outfitColor: string;
  accentColor: string;
  accessory: 'none' | 'hat' | 'hood' | 'glasses' | 'scarf' | 'crown';
}

export interface VampirePlayerStatsSummary {
  correctVotes: number;
  wrongVotes: number;
  survivedRounds: number;
  survivedSeconds: number;
  successfulSaves: number;
  successfulInvestigations: number;
  vampireEliminations: number;
}

export interface VampirePlayerEntity {
  id: string;
  seatNumber: number; // 1..20
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isHost: boolean;
  isBot: boolean;
  isReady: boolean;
  alive: boolean;
  isGhost: boolean;
  isAfk: boolean;
  missedTurns: number;
  online: boolean;
  role?: VampireRole; // Gizli: online modda yalnızca kendi rolün veya maç sonunda herkese açık!
  cosmetics: VampireAvatarCosmetics;
  stats: VampirePlayerStatsSummary;
  x: number;
  z: number;
  yaw: number;
  isSpeaking?: boolean;
  activeEmote?: VampireEmoteId | null;
  activeEmoteAt?: number;
}

export interface DetectiveReport {
  nightNumber: number;
  targetId: string;
  targetName: string;
  verdict: 'suspicious' | 'clean'; // "Şüpheli" veya "Temiz"
}

export interface DawnEventSummary {
  nightNumber: number;
  victimId: string | null;
  victimName: string | null;
  victimRole: VampireRole | null; // revealRoleOnDeath açıksa dolar
  savedByDoctor: boolean;
  vampireNoConsensus: boolean;
  headline: string;
  subline: string;
}

export interface EliminationSummary {
  dayNumber: number;
  eliminatedId: string | null;
  eliminatedName: string | null;
  eliminatedRole: VampireRole | null;
  voteCount: number;
  wasTie: boolean;
  wasSkipped: boolean;
  enteredRunoff: boolean;
  runoffCandidates: string[];
  headline: string;
}

export interface VampireChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderSeat: number;
  channel: VampireChatChannel;
  body: string;
  createdAt: number;
}

export interface VampireMatchState {
  roomId: string;
  roomCode: string;
  mode: VampireRoomMode;
  phase: VampirePhase;
  dayNumber: number; // 1, 2, 3...
  phaseEndsAtMs: number;
  startedAtMs: number | null;
  settings: VampireRoomSettings;
  players: VampirePlayerEntity[];
  // Gece seçimleri (sunucu otoriteli — istemciye sızdırılmaz)
  vampireVotes: Record<string, string>; // vampireId -> targetId
  doctorTargets: Record<string, string>; // doctorId -> targetId
  doctorLastSelfProtectNight: Record<string, number>; // ardışık kendini koruma engeli
  detectiveTargets: Record<string, string>; // detectiveId -> targetId
  detectiveReportsByUser: Record<string, DetectiveReport[]>;
  // Gündüz oylaması
  dayVotes: Record<string, string>; // voterId -> targetId | 'skip'
  runoffCandidates: string[]; // boş değilse ikinci tur oylaması aktif
  // Son olaylar & kazanan
  lastDawn: DawnEventSummary | null;
  lastElimination: EliminationSummary | null;
  winnerSide: VampireTeam | null;
  winReason: string | null;
  messages: VampireChatMessage[];
}

export interface VampireOpenRoomSummary {
  id: string;
  room_code: string;
  host_id: string;
  mode: VampireRoomMode;
  max_players: number;
  player_count: number;
  settings_json: VampireRoomSettings;
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface VampireLifetimeStats {
  user_id: string;
  wins: number;
  losses: number;
  vampire_wins: number;
  villager_wins: number;
  total_matches: number;
  correct_votes: number;
  successful_saves: number;
  successful_investigations: number;
  vampire_eliminations: number;
  updated_at: string;
}

export interface VampireMatchHistoryItem {
  id: string;
  room_id: string;
  winner_side: VampireTeam;
  player_ids: string[];
  player_count: number;
  days_played: number;
  results_json: Array<{
    user_id: string;
    role: VampireRole;
    won: boolean;
    alive: boolean;
  }>;
  played_at: string;
}
