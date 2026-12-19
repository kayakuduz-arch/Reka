import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  SquidLifetimeStats,
  SquidMatchHistoryItem,
  SquidOpenRoomItem,
  SquidRemotePose,
  SquidRoomRecord,
  SquidRoomSettings,
  SquidStageId,
} from '../games/squid/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

export interface SquidRoomPlayerRow {
  room_id: string;
  user_id: string;
  player_number: number;
  face_model_id: 0 | 1 | 2 | 3;
  hair_style_id: 0 | 1 | 2 | 3 | 4 | 5;
  is_ready: boolean;
  alive: boolean;
  qualified_current_stage: boolean;
  eliminated_at_stage: string | null;
  survived_stages: number;
  last_seen_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface SquidRoomBundle {
  room: SquidRoomRecord;
  players: SquidRoomPlayerRow[];
}

const PREF_KEY = 'reka_squid_appearance_v1';

export function loadSquidAppearance(): { face: 0 | 1 | 2 | 3; hair: 0 | 1 | 2 | 3 | 4 | 5 } {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return { face: 0, hair: 0 };
    const p = JSON.parse(raw);
    return {
      face: (Math.max(0, Math.min(3, Number(p.face) || 0)) as 0 | 1 | 2 | 3),
      hair: (Math.max(0, Math.min(5, Number(p.hair) || 0)) as 0 | 1 | 2 | 3 | 4 | 5),
    };
  } catch {
    return { face: 0, hair: 0 };
  }
}

export function saveSquidAppearance(face: 0 | 1 | 2 | 3, hair: 0 | 1 | 2 | 3 | 4 | 5) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ face, hair }));
  } catch {
    // ignore
  }
}

export function formatSquidErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Bilinmeyen hata');
  if (raw.includes('en az 20')) return raw;
  if (raw.includes('bulunamadı')) return 'Squid Game turnuva odası bulunamadı.';
  if (raw.includes('dolu')) return 'Turnuva kapasitesi dolu.';
  if (raw.includes('başlamış')) return 'Bu turnuva zaten başlamış.';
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
      display_name: r.display_name || r.username || 'Yarışmacı',
      avatar_url: resolveAvatarUrl(r) ?? r.avatar_url ?? null,
    });
  }
  return map;
}

export async function createSquidRoom(params: {
  settings: SquidRoomSettings;
  conversationId?: string | null;
}): Promise<SquidRoomRecord> {
  const app = loadSquidAppearance();
  const { data, error } = await supabase.rpc('squid_create_room', {
    p_mode: params.settings.mode,
    p_capacity: params.settings.capacity,
    p_fill_bots: params.settings.fillBots,
    p_bot_difficulty: params.settings.botDifficulty,
    p_include_ddakji: params.settings.includeDdakji,
    p_visibility: params.settings.visibility,
    p_conversation_id: params.conversationId ?? null,
    p_face: app.face,
    p_hair: app.hair,
  });
  if (error) throw new Error(error.message);
  return data as SquidRoomRecord;
}

export async function joinSquidRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<SquidRoomRecord> {
  const app = loadSquidAppearance();
  const { data, error } = await supabase.rpc('squid_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
    p_face: app.face,
    p_hair: app.hair,
  });
  if (error) throw new Error(error.message);
  return data as SquidRoomRecord;
}

export async function listOpenSquidRooms(limit = 12): Promise<SquidOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('squid_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<SquidOpenRoomItem, 'host'>>;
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

export async function startSquidTournamentServer(roomId: string): Promise<SquidRoomRecord> {
  const { data, error } = await supabase.rpc('squid_start_tournament', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as SquidRoomRecord;
}

export async function advanceSquidStageServer(params: {
  roomId: string;
  nextStage: SquidStageId;
  stageIndex: number;
  aliveCount: number;
  eliminatedCount: number;
}): Promise<SquidRoomRecord> {
  const { data, error } = await supabase.rpc('squid_advance_stage', {
    p_room_id: params.roomId,
    p_next_stage: params.nextStage,
    p_stage_index: params.stageIndex,
    p_alive_count: params.aliveCount,
    p_eliminated_count: params.eliminatedCount,
  });
  if (error) throw new Error(error.message);
  return data as SquidRoomRecord;
}

export async function reportSquidPlayerStatusServer(
  roomId: string,
  alive: boolean,
  qualified: boolean,
  stage: SquidStageId
): Promise<void> {
  await supabase.rpc('squid_report_player_status', {
    p_room_id: roomId,
    p_alive: alive,
    p_qualified: qualified,
    p_stage: stage,
  });
}

export async function finishSquidTournamentServer(params: {
  roomId: string;
  winnerUserId: string | null;
  winnerNumber: number;
  stagesCompleted: number;
  results: Array<{
    user_id: string;
    player_number: number;
    display_name: string;
    survived_stages: number;
    won: boolean;
  }>;
}): Promise<SquidRoomRecord> {
  const { data, error } = await supabase.rpc('squid_finish_tournament', {
    p_room_id: params.roomId,
    p_winner_user_id: params.winnerUserId,
    p_winner_number: params.winnerNumber,
    p_stages_completed: params.stagesCompleted,
    p_results: params.results,
  });
  if (error) throw new Error(error.message);
  return data as SquidRoomRecord;
}

export async function setSquidReadyServer(roomId: string, ready: boolean): Promise<SquidRoomRecord> {
  const { data, error } = await supabase.rpc('squid_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as SquidRoomRecord;
}

export async function leaveSquidRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('squid_leave_room', { p_room_id: roomId });
}

export async function fetchSquidRoomBundle(roomId: string): Promise<SquidRoomBundle | null> {
  const [roomRes, playersRes] = await Promise.all([
    supabase.from('squid_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('squid_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('player_number', { ascending: true }),
  ]);
  if (roomRes.error || !roomRes.data) return null;
  const raw = (playersRes.data || []) as Array<Omit<SquidRoomPlayerRow, 'username' | 'display_name' | 'avatar_url'>>;
  const profMap = await fetchProfilesMap(raw.map((r) => r.user_id));

  return {
    room: roomRes.data as SquidRoomRecord,
    players: raw.map((rp) => {
      const prof = profMap.get(rp.user_id);
      return {
        ...rp,
        username: prof?.username || 'reka',
        display_name: prof?.display_name || `Yarışmacı #${rp.player_number}`,
        avatar_url: prof?.avatar_url ?? null,
      };
    }),
  };
}

export async function fetchSquidLifetimeStats(userId: string): Promise<SquidLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('squid_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as SquidLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchSquidMatchHistory(
  userId: string,
  limit = 10
): Promise<SquidMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('squid_match_history')
      .select('*')
      .contains('participant_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as SquidMatchHistoryItem[];
  } catch {
    return [];
  }
}

export function subscribeSquidRoomRealtime(params: {
  roomId: string;
  onRoomUpdated: () => void;
  onRemotePose: (pose: SquidRemotePose) => void;
  onDormChat?: (msg: { senderName: string; number: number; text: string }) => void;
}) {
  const channel: RealtimeChannel = supabase
    .channel(`reka-squid:${params.roomId}`, { config: { broadcast: { self: false } } })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'squid_rooms', filter: `id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'squid_room_players', filter: `room_id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on('broadcast', { event: 'sq_pose' }, ({ payload }: { payload?: unknown }) => {
      if (payload) params.onRemotePose(payload as SquidRemotePose);
    })
    .on('broadcast', { event: 'sq_chat' }, ({ payload }: { payload?: unknown }) => {
      if (payload) params.onDormChat?.(payload as { senderName: string; number: number; text: string });
    })
    .subscribe();

  return {
    broadcastPose: (pose: SquidRemotePose) => {
      void channel.send({ type: 'broadcast', event: 'sq_pose', payload: pose });
    },
    broadcastDormChat: (msg: { senderName: string; number: number; text: string }) => {
      void channel.send({ type: 'broadcast', event: 'sq_chat', payload: msg });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
