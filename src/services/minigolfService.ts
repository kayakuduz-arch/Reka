import type { RealtimeChannel } from '@supabase/supabase-js';
import { buildCourseHoleIds, getHoleById } from '../games/minigolf/minigolfCourses';
import { BALL_RADIUS } from '../games/minigolf/minigolfPhysics';
import {
  DEFAULT_MINIGOLF_COSMETICS,
  PLAYER_BALL_COLORS,
  type MinigolfCosmetics,
  type MinigolfLifetimeStats,
  type MinigolfMatchHistoryItem,
  type MinigolfOpenRoomItem,
  type MinigolfPlayerEntity,
  type MinigolfRoomRecord,
  type MinigolfRoomSettings,
} from '../games/minigolf/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

const LOCAL_COSMETICS_KEY = 'reka_minigolf_cosmetics_v1';

export interface MinigolfRoomBundle {
  room: MinigolfRoomRecord;
  players: MinigolfPlayerEntity[];
}

export function loadLocalMinigolfCosmetics(): MinigolfCosmetics {
  try {
    const raw = localStorage.getItem(LOCAL_COSMETICS_KEY);
    if (!raw) return { ...DEFAULT_MINIGOLF_COSMETICS };
    return { ...DEFAULT_MINIGOLF_COSMETICS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_MINIGOLF_COSMETICS };
  }
}

export function saveLocalMinigolfCosmetics(c: MinigolfCosmetics) {
  try {
    localStorage.setItem(LOCAL_COSMETICS_KEY, JSON.stringify(c));
  } catch {
    // ignore
  }
}

export function formatMinigolfErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Bilinmeyen hata');
  if (raw.includes('bulunamadı')) return 'Mini Golf odası bulunamadı. Oda kodunu kontrol et.';
  if (raw.includes('dolu')) return 'Bu Mini Golf odası dolu (en fazla 6 oyuncu).';
  if (raw.includes('başlamış')) return 'Bu maç zaten başlamış veya tamamlanmış.';
  if (raw.includes('Sıra')) return 'Şu anda vuruş sırası başka oyuncuda.';
  if (raw.includes('oda sahibi')) return 'Bu işlemi yalnızca oda sahibi yapabilir.';
  if (raw.includes('Altın')) return 'Bu kozmetik için yeterli Mini Golf Altının yok.';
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

export async function createMinigolfRoom(params: {
  settings: MinigolfRoomSettings;
  conversationId?: string | null;
}): Promise<MinigolfRoomRecord> {
  const holeIds = buildCourseHoleIds(params.settings.course, params.settings.holeCount);
  const { data, error } = await supabase.rpc('minigolf_create_room', {
    p_course: params.settings.course,
    p_hole_count: params.settings.holeCount,
    p_visibility: params.settings.visibility,
    p_max_players: params.settings.maxPlayers,
    p_hole_ids: holeIds,
    p_conversation_id: params.conversationId ?? null,
    p_cosmetics: loadLocalMinigolfCosmetics(),
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function joinMinigolfRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<MinigolfRoomRecord> {
  const { data, error } = await supabase.rpc('minigolf_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
    p_cosmetics: loadLocalMinigolfCosmetics(),
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function listOpenMinigolfRooms(limit = 12): Promise<MinigolfOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('minigolf_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<MinigolfOpenRoomItem, 'host'>>;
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

export async function setMinigolfReadyServer(roomId: string, ready: boolean): Promise<MinigolfRoomRecord> {
  const { data, error } = await supabase.rpc('minigolf_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function kickMinigolfPlayerServer(
  roomId: string,
  targetUserId: string
): Promise<MinigolfRoomRecord> {
  const { data, error } = await supabase.rpc('minigolf_kick_player', {
    p_room_id: roomId,
    p_target_user_id: targetUserId,
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function startMinigolfGameServer(
  roomId: string,
  firstHoleId: number
): Promise<MinigolfRoomRecord> {
  const hole = getHoleById(firstHoleId);
  const { data, error } = await supabase.rpc('minigolf_start_game', {
    p_room_id: roomId,
    p_tee_x: hole.tee[0],
    p_tee_y: hole.tee[1] + BALL_RADIUS,
    p_tee_z: hole.tee[2],
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function submitMinigolfShotServer(params: {
  roomId: string;
  expectedSeq: number;
  angle: number;
  power: number;
  clockSec: number;
  endPos: [number, number, number];
  sunk: boolean;
  penalized: boolean;
  strokesThisHole: number;
  par: number;
  nextTurnUserId: string | null;
  nextHoleId?: number;
}): Promise<MinigolfRoomRecord> {
  const nextHole = params.nextHoleId ? getHoleById(params.nextHoleId) : null;
  const { data, error } = await supabase.rpc('minigolf_submit_shot', {
    p_room_id: params.roomId,
    p_expected_seq: params.expectedSeq,
    p_angle: params.angle,
    p_power: params.power,
    p_clock_sec: params.clockSec,
    p_end_x: params.endPos[0],
    p_end_y: params.endPos[1],
    p_end_z: params.endPos[2],
    p_sunk: params.sunk,
    p_penalized: params.penalized,
    p_strokes_this_hole: params.strokesThisHole,
    p_par: params.par,
    p_next_turn_user_id: params.nextTurnUserId,
    p_next_tee_x: nextHole ? nextHole.tee[0] : 0,
    p_next_tee_y: nextHole ? nextHole.tee[1] + BALL_RADIUS : BALL_RADIUS,
    p_next_tee_z: nextHole ? nextHole.tee[2] : 5.2,
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function restartMinigolfMatchServer(
  roomId: string,
  firstHoleId: number
): Promise<MinigolfRoomRecord> {
  const hole = getHoleById(firstHoleId);
  const { data, error } = await supabase.rpc('minigolf_restart_match', {
    p_room_id: roomId,
    p_tee_x: hole.tee[0],
    p_tee_y: hole.tee[1] + BALL_RADIUS,
    p_tee_z: hole.tee[2],
  });
  if (error) throw new Error(error.message);
  return data as MinigolfRoomRecord;
}

export async function sendMinigolfHeartbeat(roomId: string): Promise<void> {
  await supabase.rpc('minigolf_heartbeat', { p_room_id: roomId });
}

export async function leaveMinigolfRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('minigolf_leave_room', { p_room_id: roomId });
}

export async function fetchMinigolfRoomBundle(roomId: string): Promise<MinigolfRoomBundle | null> {
  const [roomRes, playersRes] = await Promise.all([
    supabase.from('minigolf_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('minigolf_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
  ]);
  if (roomRes.error || !roomRes.data) return null;

  const room = roomRes.data as MinigolfRoomRecord;
  const rawPlayers = (playersRes.data || []) as Array<{
    user_id: string;
    seat_index: number;
    is_ready: boolean;
    cosmetics_json: Partial<MinigolfCosmetics> | null;
    total_strokes: number;
    hole_scores: number[];
    holes_in_one: number;
    ball_x: number;
    ball_y: number;
    ball_z: number;
    ball_sunk: boolean;
    strokes_this_hole: number;
    last_seen_at: string;
  }>;

  const profMap = await fetchProfilesMap(rawPlayers.map((p) => p.user_id));
  const nowMs = Date.now();

  const players: MinigolfPlayerEntity[] = rawPlayers.map((rp) => {
    const prof = profMap.get(rp.user_id);
    const seenMs = rp.last_seen_at ? Date.parse(rp.last_seen_at) : nowMs;
    return {
      id: rp.user_id,
      seatIndex: rp.seat_index,
      username: prof?.username || 'reka',
      displayName: prof?.display_name || 'Oyuncu',
      avatarUrl: prof?.avatar_url ?? null,
      color: PLAYER_BALL_COLORS[rp.seat_index % PLAYER_BALL_COLORS.length],
      cosmetics: { ...DEFAULT_MINIGOLF_COSMETICS, ...(rp.cosmetics_json || {}) },
      isHost: rp.user_id === room.host_id,
      isReady: rp.is_ready,
      online: nowMs - seenMs < 45_000,
      totalStrokes: rp.total_strokes,
      holeScores: rp.hole_scores || [],
      holesInOne: rp.holes_in_one,
      ball: {
        x: rp.ball_x,
        y: rp.ball_y,
        z: rp.ball_z,
        vx: 0,
        vy: 0,
        vz: 0,
        lastSafeX: rp.ball_x,
        lastSafeY: rp.ball_y,
        lastSafeZ: rp.ball_z,
        sunk: rp.ball_sunk,
        strokesThisHole: rp.strokes_this_hole,
        portalCooldown: 0,
      },
    };
  });

  return { room, players };
}

export async function fetchMinigolfLifetimeStats(userId: string): Promise<MinigolfLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('minigolf_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as MinigolfLifetimeStats;
  } catch {
    return null;
  }
}

export async function saveMinigolfCosmeticsServer(
  selected: MinigolfCosmetics,
  unlockId?: string,
  cost = 0
): Promise<MinigolfLifetimeStats | null> {
  saveLocalMinigolfCosmetics(selected);
  try {
    const { data, error } = await supabase.rpc('minigolf_save_cosmetics', {
      p_selected: selected,
      p_unlock_id: unlockId ?? null,
      p_cost: cost,
    });
    if (error) throw new Error(error.message);
    return data as MinigolfLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchMinigolfMatchHistory(
  userId: string,
  limit = 10
): Promise<MinigolfMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('minigolf_match_history')
      .select('*')
      .contains('participant_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as MinigolfMatchHistoryItem[];
  } catch {
    return [];
  }
}

export interface MinigolfRealtimeHandle {
  broadcastShotStart: (payload: {
    userId: string;
    angle: number;
    power: number;
    clockSec: number;
    shotSeq: number;
  }) => void;
  unsubscribe: () => void;
}

export function subscribeMinigolfRoomRealtime(params: {
  roomId: string;
  onRoomUpdated: () => void;
  onRemoteShotStart: (payload: {
    userId: string;
    angle: number;
    power: number;
    clockSec: number;
    shotSeq: number;
  }) => void;
  onStatusChange?: (connected: boolean) => void;
}): MinigolfRealtimeHandle {
  const channel: RealtimeChannel = supabase
    .channel(`reka-minigolf:${params.roomId}`, {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'minigolf_rooms', filter: `id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'minigolf_room_players', filter: `room_id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on('broadcast', { event: 'mg_shot_start' }, ({ payload }: { payload?: unknown }) => {
      if (payload) {
        params.onRemoteShotStart(
          payload as { userId: string; angle: number; power: number; clockSec: number; shotSeq: number }
        );
      }
    })
    .subscribe((status: string) => {
      params.onStatusChange?.(status === 'SUBSCRIBED');
    });

  return {
    broadcastShotStart: (payload) => {
      void channel.send({ type: 'broadcast', event: 'mg_shot_start', payload });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
