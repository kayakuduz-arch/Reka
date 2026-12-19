import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  JengaLifetimeStats,
  JengaLiveDragTelemetry,
  JengaMatchHistoryItem,
  JengaOpenRoomItem,
  JengaPlayerEntity,
  JengaRoomRecord,
  JengaRoomSettings,
  JengaTowerSnapshot,
} from '../games/jenga/types';
import { supabase } from './supabaseClient';
import { resolveAvatarUrl } from '../utils/socialUtils';

export interface JengaRoomBundle {
  room: JengaRoomRecord;
  players: JengaPlayerEntity[];
}

export function formatJengaErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Bilinmeyen hata');
  if (raw.includes('bulunamadı')) return 'Jenga odası bulunamadı. Oda kodunu kontrol et.';
  if (raw.includes('dolu')) return 'Bu Jenga odası dolu (en fazla 4 oyuncu).';
  if (raw.includes('başlamış')) return 'Bu maç zaten başlamış veya tamamlanmış.';
  if (raw.includes('Sıra')) return 'Şu anda hamle sırası başka oyuncuda.';
  if (raw.includes('oda sahibi')) return 'Bu işlemi yalnızca oda sahibi yapabilir.';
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

export async function createJengaRoom(params: {
  settings: JengaRoomSettings;
  conversationId?: string | null;
}): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_create_room', {
    p_game_mode: params.settings.gameMode,
    p_visibility: params.settings.visibility,
    p_max_players: params.settings.maxPlayers,
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function joinJengaRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
  });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function listOpenJengaRooms(limit = 12): Promise<JengaOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('jenga_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<JengaOpenRoomItem, 'host'>>;
    const profMap = await fetchProfilesMap(rows.map((r) => r.host_id));
    return rows.map((r) => {
      const h = profMap.get(r.host_id);
      return {
        ...r,
        host: h
          ? {
              id: r.host_id,
              username: h.username,
              display_name: h.display_name,
              avatar_url: h.avatar_url,
            }
          : undefined,
      };
    });
  } catch {
    return [];
  }
}

export async function setJengaReadyServer(roomId: string, ready: boolean): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function startJengaGameServer(roomId: string): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function commitJengaMoveServer(
  roomId: string,
  snapshot: JengaTowerSnapshot
): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_commit_move', {
    p_room_id: roomId,
    p_state_json: snapshot,
    p_max_floors: snapshot.maxFloorsReached,
  });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function reportJengaCollapseServer(
  roomId: string,
  snapshot: JengaTowerSnapshot
): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_report_collapse', {
    p_room_id: roomId,
    p_state_json: snapshot,
    p_max_floors: snapshot.maxFloorsReached,
  });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function sendJengaHeartbeat(roomId: string): Promise<void> {
  await supabase.rpc('jenga_heartbeat', { p_room_id: roomId });
}

export async function leaveJengaRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('jenga_leave_room', { p_room_id: roomId });
}

export async function restartJengaMatchServer(roomId: string): Promise<JengaRoomRecord> {
  const { data, error } = await supabase.rpc('jenga_restart_match', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as JengaRoomRecord;
}

export async function fetchJengaRoomBundle(roomId: string): Promise<JengaRoomBundle | null> {
  const [roomRes, playersRes] = await Promise.all([
    supabase.from('jenga_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('jenga_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
  ]);

  if (roomRes.error || !roomRes.data) return null;
  const room = roomRes.data as JengaRoomRecord;
  const rawPlayers = (playersRes.data || []) as Array<{
    user_id: string;
    seat_index: number;
    is_ready: boolean;
    successful_moves: number;
    is_loser: boolean;
    last_seen_at: string;
  }>;

  const profMap = await fetchProfilesMap(rawPlayers.map((p) => p.user_id));
  const nowMs = Date.now();

  const players: JengaPlayerEntity[] = rawPlayers.map((rp) => {
    const prof = profMap.get(rp.user_id);
    const seenMs = rp.last_seen_at ? Date.parse(rp.last_seen_at) : nowMs;
    return {
      id: rp.user_id,
      seatIndex: rp.seat_index,
      username: prof?.username || 'reka',
      displayName: prof?.display_name || 'Oyuncu',
      avatarUrl: prof?.avatar_url ?? null,
      isHost: rp.user_id === room.host_id,
      isReady: rp.is_ready,
      online: nowMs - seenMs < 45_000,
      successfulMoves: rp.successful_moves,
      isLoser: rp.is_loser,
    };
  });

  return { room, players };
}

export async function fetchJengaLifetimeStats(userId: string): Promise<JengaLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('jenga_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as JengaLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchJengaMatchHistory(
  userId: string,
  limit = 10
): Promise<JengaMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('jenga_match_history')
      .select('*')
      .contains('participant_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as JengaMatchHistoryItem[];
  } catch {
    return [];
  }
}

export interface JengaRealtimeHandle {
  broadcastTelemetry: (telemetry: JengaLiveDragTelemetry) => void;
  unsubscribe: () => void;
}

export function subscribeJengaRoomRealtime(params: {
  roomId: string;
  onRoomUpdated: () => void;
  onTelemetry: (telemetry: JengaLiveDragTelemetry) => void;
  onStatusChange?: (connected: boolean) => void;
}): JengaRealtimeHandle {
  const channel: RealtimeChannel = supabase
    .channel(`reka-jenga:${params.roomId}`, {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'jenga_rooms', filter: `id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'jenga_room_players',
        filter: `room_id=eq.${params.roomId}`,
      },
      () => params.onRoomUpdated()
    )
    .on('broadcast', { event: 'jenga_telemetry' }, ({ payload }: { payload?: unknown }) => {
      if (payload) {
        params.onTelemetry(payload as JengaLiveDragTelemetry);
      }
    })
    .subscribe((status: string) => {
      params.onStatusChange?.(status === 'SUBSCRIBED');
    });

  return {
    broadcastTelemetry: (telemetry: JengaLiveDragTelemetry) => {
      void channel.send({
        type: 'broadcast',
        event: 'jenga_telemetry',
        payload: telemetry,
      });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
