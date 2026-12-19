export type JengaGameMode = 'classic' | 'free' | 'survival' | 'target' | 'practice';

export type JengaGraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type JengaCameraPreset = 'perspective' | 'top' | 'closeup' | 'overview';

export type JengaTurnPhase =
  | 'idle'       // Waiting for active player to pick a block
  | 'pulling'    // Active player is physically pulling/nudging a block out
  | 'placing'    // Extracted block is held above the top layer awaiting slot drop
  | 'settling'   // Newly placed block dropped; waiting for tower equilibrium
  | 'collapsed'; // Tower collapsed; dynamic physics running freely

export interface JengaBlockTransform {
  id: number;
  /** 0..5 wood grain & natural tint variant */
  woodVariant: number;
  /** Current logical layer index (0 = bottom, 17+ = top) */
  layer: number;
  /** Logical slot in layer (-1 = left, 0 = center, 1 = right) */
  slot: -1 | 0 | 1;
  /** Position [x, y, z] */
  p: [number, number, number];
  /** Quaternion [x, y, z, w] */
  q: [number, number, number, w: number];
}

export interface JengaTowerSnapshot {
  seed: number;
  /** Highest layer index that currently has at least 1 block */
  topLayer: number;
  /** Number of blocks currently on topLayer (1, 2, or 3) */
  topLayerCount: number;
  /** Occupied slots on topLayer (subset of [-1, 0, 1]) */
  topLayerSlots: Array<-1 | 0 | 1>;
  /** Highest layer reached during this match (human-readable 1-based floors) */
  maxFloorsReached: number;
  /** Total successful completed moves */
  totalMoves: number;
  /** Serialized transforms of all 54 blocks */
  blocks: JengaBlockTransform[];
}

export interface JengaLiveDragTelemetry {
  userId: string;
  phase: JengaTurnPhase;
  selectedBlockId: number | null;
  placementSlot: -1 | 0 | 1;
  wobble: number;
  /** Compact array of moving/all block poses [id, px, py, pz, qx, qy, qz, qw] */
  poses: number[];
  ts: number;
}

export interface JengaPlayerEntity {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isHost: boolean;
  isReady: boolean;
  online: boolean;
  successfulMoves: number;
  isLoser: boolean;
}

export interface JengaRoomSettings {
  maxPlayers: number; // 1..4
  gameMode: JengaGameMode;
  visibility: 'public' | 'private';
  targetMoves?: number; // For 'target' solo mode (e.g. 10, 15, 20)
}

export interface JengaRoomRecord {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  game_mode: JengaGameMode;
  visibility: 'public' | 'private';
  max_players: number;
  phase: 'lobby' | 'playing' | 'finished' | 'cancelled';
  current_turn_user_id: string | null;
  loser_user_id: string | null;
  winner_user_id: string | null;
  total_moves: number;
  max_floors: number;
  seed: number;
  state_json: JengaTowerSnapshot | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface JengaOpenRoomItem {
  id: string;
  room_code: string;
  host_id: string;
  game_mode: JengaGameMode;
  max_players: number;
  player_count: number;
  created_at: string;
  host?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
}

export interface JengaLifetimeStats {
  user_id: string;
  matches_played: number;
  wins: number;
  losses: number;
  best_moves: number;
  highest_tower_floors: number;
  total_successful_pulls: number;
}

export interface JengaMatchHistoryItem {
  id: string;
  room_id: string;
  game_mode: JengaGameMode;
  total_moves: number;
  max_floors: number;
  loser_user_id: string | null;
  winner_user_id: string | null;
  results_json: Array<{
    user_id: string;
    display_name?: string;
    moves: number;
    is_loser: boolean;
  }>;
  played_at: string;
}

export const JENGA_MODE_CATALOG: Array<{
  id: JengaGameMode;
  name: string;
  emoji: string;
  soloOnly: boolean;
  description: string;
  badge: string;
}> = [
  {
    id: 'classic',
    name: 'Klasik Jenga',
    emoji: '🪵',
    soloOnly: false,
    description: '1–4 oyuncu sırayla blok çeker ve üste koyar. Kuleyi deviren kaybeder!',
    badge: '1–4 Oyuncu',
  },
  {
    id: 'free',
    name: 'Serbest Jenga',
    emoji: '🏗️',
    soloOnly: true,
    description: 'Süre veya sınır olmadan kuleyi istediğin kadar yükselt ve fiziği keşfet.',
    badge: 'Tek Kişilik',
  },
  {
    id: 'survival',
    name: 'Hayatta Kalma',
    emoji: '🔥',
    soloOnly: true,
    description: 'Kuleyi mümkün olduğunca uzun süre ve en yüksek kata kadar ayakta tut!',
    badge: 'Rekor Modu',
  },
  {
    id: 'target',
    name: 'Hedef Modu',
    emoji: '🎯',
    soloOnly: true,
    description: 'Belirlenen hamle sayısına (10 / 15 / 20) kuleyi devirmeden ulaş!',
    badge: 'Görev',
  },
  {
    id: 'practice',
    name: 'Pratik & Fizik',
    emoji: '🧭',
    soloOnly: true,
    description: 'Gevşek ve sıkışmış blokları hissederek çekme & denge ustalığı kazan.',
    badge: 'Antrenman',
  },
];
