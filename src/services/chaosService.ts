import type { RealtimeChannel } from '@supabase/supabase-js';
import { buildTournamentMapIds } from '../games/chaos/chaosMaps';
import {
  DEFAULT_CHAOS_COSMETICS,
  type ChaosCharacterCosmetics,
  type ChaosLifetimeStats,
  type ChaosMatchHistoryItem,
  type ChaosOpenRoomItem,
  type ChaosRacerRuntime,
  type ChaosRemotePose,
  type ChaosRoomRecord,
  type ChaosRoomSettings,
} from '../games/chaos/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

const LOCAL_CHAOS_COSMETICS_KEY = 'reka_chaos_cosmetics_v1';

export interface ChaosRoomBundle {
  room: ChaosRoomRecord;
  players: ChaosRacerRuntime[];
}

export function loadLocalChaosCosmetics(): ChaosCharacterCosmetics {
  try {
    const raw = localStorage.getItem(LOCAL_CHAOS_COSMETICS_KEY);
    if (!raw) return { ...DEFAULT_CHAOS_COSMETICS };
    return { ...DEFAULT_CHAOS_COSMETICS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CHAOS_COSMETICS };
  }
}

export function saveLocalChaosCosmetics(cos: ChaosCharacterCosmetics) {
  try {
    localStorage.setItem(LOCAL_CHAOS_COSMETICS_KEY, JSON.stringify(cos));
  } catch {
    // ignore
  }
}

export function formatChaosErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Bilinmeyen hata');
  if (raw.includes('bulunamadı')) return 'Kaos Parkuru odası bulunamadı. Oda kodunu kontrol et.';
  if (raw.includes('dolu')) return 'Bu oda dolu (en fazla 30 oyuncu).';
  if (raw.includes('başlamış')) return 'Bu turnuva zaten başlamış.';
  if (raw.includes('oda sahibi')) return 'Bu işlemi yalnızca oda sahibi yapabilir.';
  if (raw.includes('Altın')) return 'Bu kostüm için yeterli Kaos Altının yok.';
  return raw;
}

async function fetchProfilesMap(
  userIds: string[]
): Promise<Map<string, { username: string; display_name: string; avatar_url: string | null }>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, { username: string; display_name: string; avatar_url: string | null }>();
  if (unique.length === 0) return map;

  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, avatar_path')
    .in('id', unique);

  for (const row of data || []) {
    const r = row as {
      id: string;
      username?: string | null;
      display_name?: string | null;
      avatar_url?: string | null;
      avatar_path?: string | null;
    };
    map.set(r.id, {
      username: r.username || 'reka',
      display_name: r.display_name || r.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(r) ?? r.avatar_url ?? null,
    });
  }
  return map;
}

export async function createChaosRoom(params: {
  settings: ChaosRoomSettings;
  conversationId?: string | null;
}): Promise<ChaosRoomRecord> {
  const mapIds = buildTournamentMapIds(params.settings.roundCount, params.settings.selectedMapId);
  const { data, error } = await supabase.rpc('chaos_create_room', {
    p_round_count: params.settings.roundCount,
    p_max_players: params.settings.maxPlayers,
    p_map_ids: mapIds,
    p_visibility: params.settings.visibility,
    p_conversation_id: params.conversationId ?? null,
    p_cosmetics: loadLocalChaosCosmetics(),
  });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function joinChaosRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<ChaosRoomRecord> {
  const { data, error } = await supabase.rpc('chaos_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
    p_cosmetics: loadLocalChaosCosmetics(),
  });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function listOpenChaosRooms(limit = 12): Promise<ChaosOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('chaos_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<ChaosOpenRoomItem, 'host'>>;
    const profMap = await fetchProfilesMap(rows.map((r) => r.host_id));
    return rows.map((r) => {
      const h = profMap.get(r.host_id);
      return {
        ...r,
        host: h
          ? { id: r.host_id, username: h.username, display_name: h.display_name, avatar_url: h.avatar_url }
          : undefined,
      };
    });
  } catch {
    return [];
  }
}

export async function setChaosReadyServer(roomId: string, ready: boolean): Promise<ChaosRoomRecord> {
  const { data, error } = await supabase.rpc('chaos_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function startChaosGameServer(roomId: string): Promise<ChaosRoomRecord> {
  const { data, error } = await supabase.rpc('chaos_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function reportChaosFinishServer(
  roomId: string,
  timeMs: number
): Promise<ChaosRoomRecord> {
  const { data, error } = await supabase.rpc('chaos_report_finish', {
    p_room_id: roomId,
    p_time_ms: timeMs,
  });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function advanceChaosRoundServer(roomId: string): Promise<ChaosRoomRecord> {
  const { data, error } = await supabase.rpc('chaos_advance_round', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function restartChaosMatchServer(
  roomId: string,
  newMapIds: number[]
): Promise<ChaosRoomRecord> {
  const { data, error } = await supabase.rpc('chaos_restart_match', {
    p_room_id: roomId,
    p_new_map_ids: newMapIds,
  });
  if (error) throw new Error(error.message);
  return data as ChaosRoomRecord;
}

export async function sendChaosHeartbeat(roomId: string): Promise<void> {
  await supabase.rpc('chaos_heartbeat', { p_room_id: roomId });
}

export async function leaveChaosRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('chaos_leave_room', { p_room_id: roomId });
}

export async function fetchChaosRoomBundle(roomId: string): Promise<ChaosRoomBundle | null> {
  const [roomRes, playersRes] = await Promise.all([
    supabase.from('chaos_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('chaos_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
  ]);
  if (roomRes.error || !roomRes.data) return null;

  const room = roomRes.data as ChaosRoomRecord;
  const rawPlayers = (playersRes.data || []) as Array<{
    user_id: string;
    seat_index: number;
    is_ready: boolean;
    cosmetics_json: Partial<ChaosCharacterCosmetics> | null;
    eliminated: boolean;
    qualified_this_round: boolean;
    finish_rank: number | null;
    finish_time_ms: number | null;
    total_points: number;
    last_seen_at: string;
  }>;

  const profMap = await fetchProfilesMap(rawPlayers.map((p) => p.user_id));
  const nowMs = Date.now();

  const players: ChaosRacerRuntime[] = rawPlayers.map((rp) => {
    const prof = profMap.get(rp.user_id);
    const seenMs = rp.last_seen_at ? Date.parse(rp.last_seen_at) : nowMs;
    return {
      id: rp.user_id,
      seatIndex: rp.seat_index,
      username: prof?.username || 'reka',
      displayName: prof?.display_name || 'Yarışmacı',
      avatarUrl: prof?.avatar_url ?? null,
      isBot: false,
      isHost: rp.user_id === room.host_id,
      isReady: rp.is_ready,
      online: nowMs - seenMs < 45_000,
      cosmetics: { ...DEFAULT_CHAOS_COSMETICS, ...(rp.cosmetics_json || {}) },
      x: 0,
      y: 1.4,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      grounded: true,
      coyoteTimer: 0,
      diveTimer: 0,
      diveCooldown: 0,
      slideTimer: 0,
      stunTimer: 0,
      climbTimer: 0,
      anim: 'idle',
      respawnX: 0,
      respawnY: 1.5,
      respawnZ: 0,
      progress: 0,
      qualified: rp.qualified_this_round,
      eliminated: rp.eliminated,
      finishRank: rp.finish_rank,
      finishTimeMs: rp.finish_time_ms,
      totalPoints: rp.total_points,
      botLaneOffset: 0,
      botJumpCooldown: 0,
    };
  });

  return { room, players };
}

export async function fetchChaosLifetimeStats(userId: string): Promise<ChaosLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('chaos_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as ChaosLifetimeStats;
  } catch {
    return null;
  }
}

export async function saveChaosCosmeticsServer(
  selected: ChaosCharacterCosmetics,
  unlockId?: string,
  cost = 0
): Promise<ChaosLifetimeStats | null> {
  saveLocalChaosCosmetics(selected);
  try {
    const { data, error } = await supabase.rpc('chaos_save_cosmetics', {
      p_selected: selected,
      p_unlock_id: unlockId ?? null,
      p_cost: cost,
    });
    if (error) throw new Error(error.message);
    return data as ChaosLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchChaosMatchHistory(
  userId: string,
  limit = 10
): Promise<ChaosMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('chaos_match_history')
      .select('*')
      .contains('participant_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as ChaosMatchHistoryItem[];
  } catch {
    return [];
  }
}

export interface ChaosRealtimeHandle {
  broadcastPose: (pose: ChaosRemotePose) => void;
  unsubscribe: () => void;
}

export function subscribeChaosRoomRealtime(params: {
  roomId: string;
  onRoomUpdated: () => void;
  onRemotePose: (pose: ChaosRemotePose) => void;
  onStatusChange?: (connected: boolean) => void;
}): ChaosRealtimeHandle {
  const channel: RealtimeChannel = supabase
    .channel(`reka-chaos:${params.roomId}`, {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'chaos_rooms', filter: `id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'chaos_room_players', filter: `room_id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on('broadcast', { event: 'chaos_pose' }, ({ payload }: { payload?: unknown }) => {
      if (payload) {
        params.onRemotePose(payload as ChaosRemotePose);
      }
    })
    .subscribe((status: string) => {
      params.onStatusChange?.(status === 'SUBSCRIBED');
    });

  return {
    broadcastPose: (pose: ChaosRemotePose) => {
      void channel.send({ type: 'broadcast', event: 'chaos_pose', payload: pose });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
