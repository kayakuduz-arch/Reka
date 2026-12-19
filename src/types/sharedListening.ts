// ============================================================================
// REKA 1.5 LITE — BERABER DİNLE (SHARED LISTENING) VERİ MODELLERİ
// ============================================================================

export type MusicProviderId = 'reka_licensed' | 'audius' | 'jamendo' | 'catalog_preview';

export interface MusicArtist {
  id: string;
  name: string;
  provider: MusicProviderId;
  avatarUrl?: string | null;
  trackCount?: number;
  externalUrl?: string | null;
}

export interface MusicAlbum {
  id: string;
  title: string;
  artistName: string;
  provider: MusicProviderId;
  coverUrl?: string | null;
  trackCount?: number;
  releaseYear?: string | null;
}

export interface MusicTrack {
  id: string;
  provider: MusicProviderId;
  title: string;
  artist: string;
  artistId?: string | null;
  album?: string | null;
  albumId?: string | null;
  coverUrl?: string | null;
  durationMs: number;
  /** Tam uzunlukta lisanslı/yasal stream URL'si (mevcutsa). Preview URL'si buraya konmaz! */
  streamUrl?: string | null;
  /** Yalnızca kısa ön izleme sağlayan sağlayıcılar için açıkça ayrılmış preview URL */
  previewUrl?: string | null;
  /** Bu parça tam uzunlukta oynatılabiliyor mu? */
  isFullLength: boolean;
  externalUrl?: string | null;
}

export interface MusicStreamResolution {
  url: string | null;
  fallbackUrls?: string[];
  isFullLength: boolean;
  durationMs: number;
  provider: MusicProviderId;
  sourceLabel: string;
  reasonIfUnavailable?: string;
}

export interface MusicPlaylistItem {
  id: string;
  playlist_id: string;
  position: number;
  track_id: string;
  provider: MusicProviderId;
  track: MusicTrack;
  added_by: string;
  created_at: string;
}

export interface MusicPlaylist {
  id: string;
  owner_id: string;
  owner_username?: string;
  owner_display_name?: string;
  owner_avatar_url?: string | null;
  title: string;
  description: string;
  cover_url: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  items: MusicPlaylistItem[];
  track_count: number;
}

export interface PlaylistShare {
  id: string;
  playlist_id: string;
  conversation_id: string;
  message_id?: string | null;
  shared_by: string;
  shared_with: string;
  created_at: string;
  playlist?: MusicPlaylist;
}

export interface UserMusicLibrary {
  userId: string;
  liked: MusicTrack[];
  recent: MusicTrack[];
}

export type SharedPlaybackState = 'playing' | 'paused' | 'buffering';
export type SharedSessionStatus = 'waiting' | 'active' | 'ended';
export type SharedSourceMode = 'chat' | 'call';
export type ParticipantConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'left';

export interface SharedListeningParticipant {
  session_id: string;
  user_id: string;
  connection_state: ParticipantConnectionState;
  joined_at: string;
  last_heartbeat_at: string;
}

export interface SharedListeningQueueItem {
  id: string;
  session_id: string;
  position: number;
  track_id: string;
  track: MusicTrack;
  added_by: string;
  added_by_username: string;
  added_by_avatar?: string | null;
  created_at: string;
}

export interface SharedListeningQueue {
  sessionId: string;
  currentTrackIndex: number;
  items: SharedListeningQueueItem[];
}

export interface SharedListeningSession {
  id: string;
  conversation_id: string;
  user_a: string;
  user_b: string;
  status: SharedSessionStatus;
  source_mode: SharedSourceMode;
  current_track: MusicTrack | null;
  current_track_index: number;
  playback_state: SharedPlaybackState;
  position_ms: number;
  playback_started_at: string;
  command_seq: number;
  last_command_by: string | null;
  last_command_type: string;
  server_updated_at: string;
  created_at: string;
}

export type PlaybackCommandType =
  | 'play'
  | 'pause'
  | 'seek'
  | 'skip_next'
  | 'skip_prev'
  | 'jump_index'
  | 'set_track'
  | 'queue_add'
  | 'queue_remove'
  | 'load_playlist'
  | 'switch_mode'
  | 'leave';

export interface PlaybackCommand {
  id?: string;
  session_id: string;
  seq: number;
  actor_id: string;
  command_type: PlaybackCommandType;
  payload: Record<string, unknown>;
  server_ts: string;
}

export interface MusicInvite {
  id: string;
  session_id: string;
  conversation_id: string;
  inviter_id: string;
  invitee_id: string;
  invite_kind: 'track' | 'playlist';
  track: MusicTrack | null;
  playlist_id: string | null;
  playlist_title: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  created_at: string;
  inviter?: {
    id: string;
    username: string;
    display_name: string;
    avatar_url?: string | null;
  };
}

export type SharedSyncUiStatus =
  | 'connecting'
  | 'syncing'
  | 'listening'
  | 'peer_disconnected'
  | 'reconnecting'
  | 'ended';

export const SHARED_SYNC_STATUS_LABELS: Record<SharedSyncUiStatus, string> = {
  connecting: 'Bağlanıyor…',
  syncing: 'Senkronize ediliyor…',
  listening: 'Beraber dinleniyor',
  peer_disconnected: 'Karşı kullanıcı bağlantısını kaybetti',
  reconnecting: 'Yeniden bağlanıyor…',
  ended: 'Oturum sona erdi',
};

export const MAX_PLAYLIST_TRACKS = 50;
