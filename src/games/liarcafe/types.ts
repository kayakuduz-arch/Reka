export type LiarCardType = 'sun' | 'moon' | 'star';

export interface LiarCard {
  id: string;
  type: LiarCardType;
}

export type LiarCafeRoomMode = 'private' | 'open';
export type LiarCafeRoomStatus = 'waiting' | 'playing' | 'finished' | 'cancelled';
export type LiarCafePhase =
  | 'lobby'
  | 'playing'
  | 'reveal'
  | 'bomb_cut'
  | 'bomb_result'
  | 'finished';

export type LiarCafeChallengeOutcome = 'bluff_caught' | 'truth_verified';

export type LiarCafeGraphicsQuality = 'low' | 'medium' | 'high';

export type LiarCafeAvatarAnimState =
  | 'idle'
  | 'inspect_cards'
  | 'play_card'
  | 'suspect'
  | 'laugh'
  | 'shock'
  | 'speak'
  | 'reach_bomb'
  | 'cut_wire'
  | 'eliminated'
  | 'victory';

export type LiarCafeEmoteId = 'laugh' | 'suspect' | 'shock' | 'bluff' | 'sweat' | 'clap';

export interface LiarCafeEmoteMeta {
  id: LiarCafeEmoteId;
  emoji: string;
  label: string;
  animState: LiarCafeAvatarAnimState;
}

export const LIAR_CAFE_EMOTES: readonly LiarCafeEmoteMeta[] = [
  { id: 'suspect', emoji: '🤨', label: 'Şüpheli!', animState: 'suspect' },
  { id: 'laugh', emoji: '😏', label: 'Blöf mü?', animState: 'laugh' },
  { id: 'shock', emoji: '😱', label: 'Olamaz!', animState: 'shock' },
  { id: 'sweat', emoji: '😰', label: 'Gerildim', animState: 'shock' },
  { id: 'bluff', emoji: '🎭', label: 'Yalancı!', animState: 'suspect' },
  { id: 'clap', emoji: '👏', label: 'Helal!', animState: 'laugh' },
];

export const LIAR_CAFE_QUICK_CHAT: readonly string[] = [
  'Kesin blöf yapıyor!',
  'Hepsi doğru, güven bana!',
  'Sorgula bence 👀',
  'Bu tur çok riskli...',
  'Kabloyu keserken elim titriyor!',
  'İyi oyundu!',
];

export const LIAR_CARD_META: Record<
  LiarCardType,
  {
    type: LiarCardType;
    label: string;
    upperLabel: string;
    emoji: string;
    accentHex: string;
    glowRgba: string;
    secondaryHex: string;
  }
> = {
  sun: {
    type: 'sun',
    label: 'Güneş',
    upperLabel: 'GÜNEŞ',
    emoji: '☀️',
    accentHex: '#f5b83d',
    glowRgba: 'rgba(245, 184, 61, 0.55)',
    secondaryHex: '#fff3c4',
  },
  moon: {
    type: 'moon',
    label: 'Ay',
    upperLabel: 'AY',
    emoji: '🌙',
    accentHex: '#5eead4',
    glowRgba: 'rgba(94, 234, 212, 0.5)',
    secondaryHex: '#cffafe',
  },
  star: {
    type: 'star',
    label: 'Yıldız',
    upperLabel: 'YILDIZ',
    emoji: '⭐',
    accentHex: '#d8b4fe',
    glowRgba: 'rgba(216, 180, 254, 0.55)',
    secondaryHex: '#f5d0fe',
  },
};

export const BOMB_WIRE_META: readonly {
  index: 0 | 1 | 2;
  name: string;
  colorHex: string;
  emissiveHex: string;
}[] = [
  { index: 0, name: 'Altın Kablo', colorHex: '#f5b83d', emissiveHex: '#92400e' },
  { index: 1, name: 'Turkuaz Kablo', colorHex: '#22d3ee', emissiveHex: '#155e75' },
  { index: 2, name: 'Eflatun Kablo', colorHex: '#e879f9', emissiveHex: '#701a75' },
];

export interface LiarCafePlayerProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_frame?: string | null;
}

export interface LiarCafeBombResult {
  user_id: string;
  wire_index: 0 | 1 | 2;
  exploded: boolean;
  wires_before: number;
  wires_after: number;
  auto_timeout?: boolean;
  at: number;
}

export interface LiarCafeRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  mode: LiarCafeRoomMode;
  max_players: number;
  status: LiarCafeRoomStatus;
  phase: LiarCafePhase;
  version: number;
  round_number: number;
  main_card: LiarCardType | null;
  current_turn_user_id: string | null;
  last_play_user_id: string | null;
  last_play_count: number;
  table_pile_count: number;
  challenger_user_id: string | null;
  challenge_is_auto: boolean;
  revealed_cards_json: LiarCard[] | null;
  challenge_outcome: LiarCafeChallengeOutcome | null;
  punished_user_id: string | null;
  last_bomb_result_json: LiarCafeBombResult | null;
  winner_id: string | null;
  last_action_summary: string | null;
  last_action_json: Record<string, unknown> | null;
  turn_deadline_at: string | null;
  phase_deadline_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LiarCafeRoomPlayerRecord {
  room_id: string;
  user_id: string;
  seat_index: number;
  status: 'invited' | 'joined' | 'left' | 'declined';
  is_ready: boolean;
  is_alive: boolean;
  card_count: number;
  bomb_wires_left: number;
  cut_wires: number[];
  bluffs_succeeded: number;
  bluffs_caught: number;
  challenges_won: number;
  eliminated_order: number | null;
  last_seen_at: string;
  joined_at: string;
  profile?: LiarCafePlayerProfile | null;
}

export interface LiarCafeMyHandRecord {
  room_id: string;
  user_id: string;
  cards: LiarCard[];
  updated_at: string;
}

export interface LiarCafeEventRecord {
  id: string;
  room_id: string;
  seq: number;
  actor_id: string | null;
  client_action_id: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface LiarCafeOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  max_players: number;
  player_count: number;
  created_at: string;
  host?: LiarCafePlayerProfile | null;
}

export interface LiarCafePlayerStats {
  user_id: string;
  wins: number;
  losses: number;
  total_matches: number;
  bluffs_caught: number;
  wires_survived: number;
  bombs_exploded: number;
  current_streak: number;
  best_streak: number;
  updated_at: string;
}

export interface LiarCafeMatchHistoryItem {
  id: string;
  room_id: string;
  player_ids: string[];
  winner_id: string | null;
  rounds_played: number;
  results_json: Array<{
    user_id: string;
    is_alive: boolean;
    bomb_wires_left: number;
    bluffs_caught: number;
    challenges_won: number;
    eliminated_order: number | null;
  }>;
  duration_seconds: number;
  played_at: string;
  winner?: LiarCafePlayerProfile | null;
}

export interface LiarCafeChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  sentAt: number;
  isSystem?: boolean;
}

/**
 * 3D sahnenin tükettiği birleştirilmiş oyuncu modeli (hem online hem pratik bot modu)
 */
export interface LiarCafeScenePlayer {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isLocal: boolean;
  isBot?: boolean;
  isHost: boolean;
  isReady: boolean;
  isAlive: boolean;
  isSpeaking: boolean;
  micActive: boolean;
  cardCount: number;
  bombWiresLeft: number;
  cutWires: number[];
  animState: LiarCafeAvatarAnimState;
  emoteEmoji: string | null;
  speechBubble: string | null;
}

export interface LiarCafeCardFlightEvent {
  key: string;
  actorId: string;
  count: number;
  claimedType: LiarCardType;
}

export interface LiarCafeWireCutEvent {
  key: string;
  userId: string;
  wireIndex: 0 | 1 | 2;
  exploded: boolean;
}

export const LIAR_CAFE_MIN_PLAYERS = 2;
export const LIAR_CAFE_MAX_PLAYERS = 4;
export const LIAR_CAFE_DEFAULT_PLAYERS = 3;
export const LIAR_CAFE_HAND_SIZE = 5;
export const LIAR_CAFE_TURN_SECONDS = 30;
export const LIAR_CAFE_BOMB_SECONDS = 22;
