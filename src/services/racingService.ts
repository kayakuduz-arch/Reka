import { supabase } from './supabaseClient';
import { resolveAvatarUrl } from '../utils/socialUtils';
import type {
  AIDifficulty,
  QueueType,
  RaceFinishReward,
  RaceMode,
  RacingProfileData,
  RacingRoomBundle,
  RacingRoomRow,
  TimeOfDayType,
  UserLiveRacingStatus,
  VehicleClass,
  VehicleCustomizationConfig,
  WeatherType,
} from '../games/racing/types';

export interface OpenRacingRoomSummary {
  id: string;
  room_code: string;
  queue_type: QueueType;
  track_id: string;
  race_mode: RaceMode;
  lap_count: number;
  max_players: number;
  weather: WeatherType;
  time_of_day: TimeOfDayType;
  nitro_enabled: boolean;
  collisions_enabled: boolean;
  vehicle_class_filter: VehicleClass | 'ALL';
  phase: string;
  has_password: boolean;
  host_name: string;
  host_avatar_url: string | null;
  player_count: number;
}

export interface IncomingRacingInvite {
  room: RacingRoomRow;
  playerCount: number;
  host?: { id: string; username: string; display_name: string; avatar_url: string | null };
}

export function normalizeRacingRoomCode(input: string): string {
  const clean = (input || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (/^[0-9]{4}$/.test(clean)) return `RACE-${clean}`;
  if (/^RACE[0-9]{4}$/.test(clean)) return `RACE-${clean.slice(4)}`;
  return clean;
}

export function formatRacingErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('ROOM_NOT_FOUND')) return 'Yarış odası bulunamadı. Oda kodunu kontrol et (örn: RACE-4821).';
  if (raw.includes('WRONG_ROOM_PASSWORD')) return 'Oda şifresi hatalı.';
  if (raw.includes('ROOM_FULL')) return 'Yarış odası dolu (maksimum 10 oyuncu).';
  if (raw.includes('RACE_ALREADY_STARTED')) return 'Bu odada yarış zaten başlamış.';
  if (raw.includes('ROOM_ALREADY_FINISHED')) return 'Bu yarış tamamlanmış.';
  if (raw.includes('NEED_MIN_2_PLAYERS')) return 'Yarışı başlatmak için en az 2 oyuncu gerekli (veya yapay zekâ rakiplerini açabilirsin).';
  if (raw.includes('INSUFFICIENT_COINS')) return 'Bu aracı açmak için yeterli yarış altınını henüz toplamadın.';
  if (raw.includes('INVALID_RACE_TIME')) return 'Anormal yarış süresi sunucu güvenlik kontrolüne takıldı.';
  if (raw.includes('ONLY_HOST')) return 'Bu ayarı yalnızca oda sahibi değiştirebilir.';
  if (raw.includes('UNAUTHORIZED')) return 'Devam etmek için Reka hesabınla giriş yapmalısın.';
  return raw || 'Yarış sunucusuna bağlanırken bir hata oluştu.';
}

export async function getOrInitRacingProfile(): Promise<{
  profile: RacingProfileData;
  customizations: Record<string, { vehicleXp: number; customization: Partial<VehicleCustomizationConfig> }>;
}> {
  const { data, error } = await supabase.rpc('racing_get_or_init_profile');
  if (error) throw new Error(error.message);
  return data as {
    profile: RacingProfileData;
    customizations: Record<string, { vehicleXp: number; customization: Partial<VehicleCustomizationConfig> }>;
  };
}

export async function saveRacingVehicleCustomization(params: {
  vehicleId: string;
  customization: VehicleCustomizationConfig;
  selectVehicle?: boolean;
}): Promise<RacingProfileData> {
  const { data, error } = await supabase.rpc('racing_save_customization', {
    p_vehicle_id: params.vehicleId,
    p_customization: params.customization,
    p_select_vehicle: params.selectVehicle ?? true,
  });
  if (error) throw new Error(error.message);
  return data as RacingProfileData;
}

export async function unlockRacingVehicle(
  vehicleId: string,
  coinCost: number
): Promise<RacingProfileData> {
  const { data, error } = await supabase.rpc('racing_unlock_vehicle', {
    p_vehicle_id: vehicleId,
    p_coin_cost: coinCost,
  });
  if (error) throw new Error(error.message);
  return data as RacingProfileData;
}

export async function createRacingRoom(params: {
  trackId?: string;
  raceMode?: RaceMode;
  lapCount?: number;
  maxPlayers?: number;
  queueType?: QueueType;
  isPublic?: boolean;
  customCode?: string | null;
  roomPassword?: string | null;
  nitroEnabled?: boolean;
  collisionsEnabled?: boolean;
  vehicleClassFilter?: VehicleClass | 'ALL';
  weather?: WeatherType;
  timeOfDay?: TimeOfDayType;
  aiBotsEnabled?: boolean;
  aiDifficulty?: AIDifficulty;
  performanceEqualized?: boolean;
  allowSpectators?: boolean;
  vehicleId?: string;
  customization?: Partial<VehicleCustomizationConfig>;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<RacingRoomRow> {
  const { data, error } = await supabase.rpc('racing_create_room', {
    p_track_id: params.trackId ?? 'neon_metropol',
    p_race_mode: params.raceMode ?? 'classic',
    p_lap_count: params.lapCount ?? 4,
    p_max_players: params.maxPlayers ?? 10,
    p_queue_type: params.queueType ?? 'private',
    p_is_public: params.isPublic ?? false,
    p_custom_code: params.customCode ?? null,
    p_room_password: params.roomPassword ?? null,
    p_nitro_enabled: params.nitroEnabled ?? true,
    p_collisions_enabled: params.collisionsEnabled ?? true,
    p_vehicle_class_filter: params.vehicleClassFilter ?? 'ALL',
    p_weather: params.weather ?? 'clear',
    p_time_of_day: params.timeOfDay ?? 'night',
    p_ai_bots_enabled: params.aiBotsEnabled ?? true,
    p_ai_difficulty: params.aiDifficulty ?? 'normal',
    p_performance_equalized: params.performanceEqualized ?? false,
    p_allow_spectators: params.allowSpectators ?? true,
    p_vehicle_id: params.vehicleId ?? 'vortex_s1',
    p_customization: params.customization ?? {},
    p_invite_user_ids: params.inviteUserIds ?? [],
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as RacingRoomRow;
}

export async function joinRacingRoom(params: {
  roomId?: string;
  roomCode?: string;
  roomPassword?: string;
  asSpectator?: boolean;
  vehicleId?: string;
  customization?: Partial<VehicleCustomizationConfig>;
}): Promise<RacingRoomRow> {
  const { data, error } = await supabase.rpc('racing_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ? normalizeRacingRoomCode(params.roomCode) : null,
    p_room_password: params.roomPassword ?? null,
    p_as_spectator: params.asSpectator ?? false,
    p_vehicle_id: params.vehicleId ?? null,
    p_customization: params.customization ?? null,
  });
  if (error) throw new Error(error.message);
  return data as RacingRoomRow;
}

export async function matchmakeRacingRoom(params: {
  queueType?: 'quick' | 'ranked';
  preferredTrack?: string | null;
  raceMode?: RaceMode;
  lapCount?: number;
  vehicleId?: string;
  customization?: Partial<VehicleCustomizationConfig>;
}): Promise<RacingRoomRow> {
  const { data, error } = await supabase.rpc('racing_matchmake', {
    p_queue_type: params.queueType ?? 'quick',
    p_preferred_track: params.preferredTrack ?? null,
    p_race_mode: params.raceMode ?? 'classic',
    p_lap_count: params.lapCount ?? 4,
    p_vehicle_id: params.vehicleId ?? null,
    p_customization: params.customization ?? {},
  });
  if (error) throw new Error(error.message);
  return data as RacingRoomRow;
}

export async function updateRacingRoomSettings(params: {
  roomId: string;
  trackId?: string;
  raceMode?: RaceMode;
  lapCount?: number;
  maxPlayers?: number;
  nitroEnabled?: boolean;
  collisionsEnabled?: boolean;
  vehicleClassFilter?: VehicleClass | 'ALL';
  weather?: WeatherType;
  timeOfDay?: TimeOfDayType;
  aiBotsEnabled?: boolean;
  aiDifficulty?: AIDifficulty;
  performanceEqualized?: boolean;
  allowSpectators?: boolean;
  roomPassword?: string | null;
}): Promise<RacingRoomRow> {
  const { data, error } = await supabase.rpc('racing_update_room_settings', {
    p_room_id: params.roomId,
    p_track_id: params.trackId ?? null,
    p_race_mode: params.raceMode ?? null,
    p_lap_count: params.lapCount ?? null,
    p_max_players: params.maxPlayers ?? null,
    p_nitro_enabled: params.nitroEnabled ?? null,
    p_collisions_enabled: params.collisionsEnabled ?? null,
    p_vehicle_class_filter: params.vehicleClassFilter ?? null,
    p_weather: params.weather ?? null,
    p_time_of_day: params.timeOfDay ?? null,
    p_ai_bots_enabled: params.aiBotsEnabled ?? null,
    p_ai_difficulty: params.aiDifficulty ?? null,
    p_performance_equalized: params.performanceEqualized ?? null,
    p_allow_spectators: params.allowSpectators ?? null,
    p_room_password: params.roomPassword ?? null,
  });
  if (error) throw new Error(error.message);
  return data as RacingRoomRow;
}

export async function setRacingPlayerReady(params: {
  roomId: string;
  isReady: boolean;
  vehicleId?: string;
  customization?: Partial<VehicleCustomizationConfig>;
}): Promise<void> {
  const { error } = await supabase.rpc('racing_set_ready', {
    p_room_id: params.roomId,
    p_is_ready: params.isReady,
    p_vehicle_id: params.vehicleId ?? null,
    p_customization: params.customization ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function inviteFriendToRacingRoom(roomId: string, targetUserId: string): Promise<void> {
  const { error } = await supabase.rpc('racing_invite_friend', {
    p_room_id: roomId,
    p_target_user_id: targetUserId,
  });
  if (error) throw new Error(error.message);
}

export async function declineRacingInvite(roomId: string): Promise<void> {
  await supabase.rpc('racing_decline_invite', { p_room_id: roomId });
}

export async function startRacingMatch(roomId: string): Promise<RacingRoomRow> {
  const { data, error } = await supabase.rpc('racing_start_race', {
    p_room_id: roomId,
  });
  if (error) throw new Error(error.message);
  return data as RacingRoomRow;
}

export async function racingSyncCheckpoint(params: {
  roomId: string;
  lap: number;
  checkpoint: number;
  trackProgress: number;
  speedKmh: number;
  nitroAmount: number;
  driftMeters: number;
  nearMisses: number;
  cleanSections: number;
  maxAllowedKmh: number;
}): Promise<{
  accepted: boolean;
  flagged?: boolean;
  validLap?: number;
  validCheckpoint?: number;
  validProgress?: number;
}> {
  const { data, error } = await supabase.rpc('racing_sync_checkpoint', {
    p_room_id: params.roomId,
    p_lap: params.lap,
    p_checkpoint: params.checkpoint,
    p_track_progress: params.trackProgress,
    p_speed_kmh: params.speedKmh,
    p_nitro_amount: params.nitroAmount,
    p_drift_meters: params.driftMeters,
    p_near_misses: params.nearMisses,
    p_clean_sections: params.cleanSections,
    p_max_allowed_kmh: params.maxAllowedKmh,
  });
  if (error) throw new Error(error.message);
  return data as {
    accepted: boolean;
    flagged?: boolean;
    validLap?: number;
    validCheckpoint?: number;
    validProgress?: number;
  };
}

export async function submitRacingFinish(params: {
  roomId: string;
  finishTimeMs: number;
  bestLapMs: number | null;
  topSpeedKmh: number;
  driftMeters: number;
  nearMisses: number;
  cleanSections: number;
  minPossibleMs: number;
  placementOverride?: number | null;
}): Promise<RaceFinishReward> {
  const { data, error } = await supabase.rpc('racing_submit_finish', {
    p_room_id: params.roomId,
    p_finish_time_ms: Math.round(params.finishTimeMs),
    p_best_lap_ms: params.bestLapMs ? Math.round(params.bestLapMs) : null,
    p_top_speed_kmh: params.topSpeedKmh,
    p_drift_meters: params.driftMeters,
    p_near_misses: params.nearMisses,
    p_clean_sections: params.cleanSections,
    p_min_possible_ms: Math.round(params.minPossibleMs),
    p_placement_override: params.placementOverride ?? null,
  });
  if (error) throw new Error(error.message);
  return data as RaceFinishReward;
}

export async function racingHeartbeat(roomId: string, temporarilyDisconnected = false): Promise<void> {
  await supabase.rpc('racing_heartbeat', {
    p_room_id: roomId,
    p_temporarily_disconnected: temporarilyDisconnected,
  });
}

export async function leaveRacingRoom(roomId: string): Promise<void> {
  await supabase.rpc('racing_leave_room', { p_room_id: roomId });
}

export async function requestRacingRematch(roomId: string): Promise<RacingRoomRow> {
  const { data, error } = await supabase.rpc('racing_request_rematch', {
    p_room_id: roomId,
  });
  if (error) throw new Error(error.message);
  return data as RacingRoomRow;
}

export async function fetchRacingRoomBundle(roomId: string): Promise<RacingRoomBundle | null> {
  const { data, error } = await supabase.rpc('racing_get_room_bundle', {
    p_room_id: roomId,
  });
  if (error || !data) return null;
  const bundle = data as RacingRoomBundle;
  bundle.players = (bundle.players || []).map((p) => ({
    ...p,
    avatar_url: resolveAvatarUrl({ avatar_path: p.avatar_path ?? null, avatar_url: p.avatar_url ?? null }) ?? p.avatar_url ?? null,
  }));
  return bundle;
}

export async function listOpenRacingRooms(limit = 20): Promise<OpenRacingRoomSummary[]> {
  const { data, error } = await supabase.rpc('racing_list_open_rooms', {
    p_limit: limit,
  });
  if (error || !data) return [];
  return data as OpenRacingRoomSummary[];
}

export async function fetchUserLiveRacingStatus(targetUserId: string): Promise<UserLiveRacingStatus> {
  const { data, error } = await supabase.rpc('racing_get_user_live_status', {
    p_target_user_id: targetUserId,
  });
  if (error || !data) return { isRacing: false };
  return data as UserLiveRacingStatus;
}

export function subscribeToIncomingRacingInvites(
  userId: string,
  onInvite: (invite: IncomingRacingInvite) => void,
  onClear: (roomId: string) => void
): () => void {
  const ch = supabase
    .channel(`reka_racing_invites_${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'racing_room_players',
        filter: `user_id=eq.${userId}`,
      },
      async (payload) => {
        const row = (payload.new || payload.old) as { room_id?: string; status?: string } | null;
        if (!row?.room_id) return;
        if (row.status !== 'invited') {
          onClear(row.room_id);
          return;
        }
        const bundle = await fetchRacingRoomBundle(row.room_id);
        if (!bundle || bundle.room.phase !== 'lobby') return;
        const { data: hostProf } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_path, avatar_url')
          .eq('id', bundle.room.host_id)
          .maybeSingle();

        onInvite({
          room: bundle.room,
          playerCount: bundle.players.filter((p) => !p.is_spectator).length,
          host: hostProf
            ? {
                id: hostProf.id,
                username: hostProf.username || 'oyuncu',
                display_name: hostProf.display_name || hostProf.username || 'Oyuncu',
                avatar_url: resolveAvatarUrl(hostProf) ?? hostProf.avatar_url ?? null,
              }
            : undefined,
        });
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(ch);
  };
}
