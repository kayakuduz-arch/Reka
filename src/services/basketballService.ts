import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  DEFAULT_BASKETBALL_COSMETICS,
  type BasketballCosmetics,
  type BasketballLifetimeStats,
  type BasketballMatchHistoryItem,
  type BasketballOpenRoomItem,
  type BasketballPlayerRuntime,
  type BasketballRemotePacket,
  type BasketballRoomRecord,
  type BasketballRoomSettings,
  type BasketballTeam,
} from '../games/basketball/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

const LOCAL_BASKETBALL_COS_KEY = 'reka_basketball_cosmetics_v1';

export interface BasketballRoomBundle {
  room: BasketballRoomRecord;
  players: BasketballPlayerRuntime[];
}

export function loadLocalBasketballCosmetics(): BasketballCosmetics {
  try {
    const raw = localStorage.getItem(LOCAL_BASKETBALL_COS_KEY);
    if (!raw) return { ...DEFAULT_BASKETBALL_COSMETICS };
    return { ...DEFAULT_BASKETBALL_COSMETICS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_BASKETBALL_COSMETICS };
  }
}

export function saveLocalBasketballCosmetics(cos: BasketballCosmetics) {
  try {
    localStorage.setItem(LOCAL_BASKETBALL_COS_KEY, JSON.stringify(cos));
  } catch {
    // ignore
  }
}

export function formatBasketballErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Bilinmeyen hata');
  if (raw.includes('bulunamadı')) return 'Basketbol odası bulunamadı. Oda kodunu kontrol et.';
  if (raw.includes('dolu')) return 'Bu oda dolu (en fazla 4 oyuncu).';
  if (raw.includes('başlamış')) return 'Bu basketbol maçı zaten başlamış.';
  if (raw.includes('2 oyuncu')) return 'Bu takımda zaten 2 oyuncu var.';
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

export async function createBasketballRoom(params: {
  settings: BasketballRoomSettings;
  conversationId?: string | null;
}): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_create_room', {
    p_mode: params.settings.mode,
    p_court_id: params.settings.courtId,
    p_max_players: params.settings.maxPlayers,
    p_shot_quota: params.settings.shotQuota,
    p_win_rule: params.settings.winRule,
    p_series_length: params.settings.seriesLength,
    p_visibility: params.settings.visibility,
    p_conversation_id: params.conversationId ?? null,
    p_cosmetics: loadLocalBasketballCosmetics(),
  });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function joinBasketballRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
    p_cosmetics: loadLocalBasketballCosmetics(),
  });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function listOpenBasketballRooms(limit = 12): Promise<BasketballOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('basketball_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<BasketballOpenRoomItem, 'host'>>;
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

export async function switchBasketballTeamServer(
  roomId: string,
  team: BasketballTeam
): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_switch_team', {
    p_room_id: roomId,
    p_team: team,
  });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function setBasketballReadyServer(
  roomId: string,
  ready: boolean
): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function startBasketballGameServer(roomId: string): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function finishBasketballMatchServer(params: {
  roomId: string;
  blueScore: number;
  redScore: number;
  winnerTeam: BasketballTeam | null;
  winnerUserId: string | null;
  mvpUserId: string | null;
  results: Array<{
    user_id: string;
    display_name: string;
    team: BasketballTeam;
    points: number;
    assists: number;
    blocks: number;
    steals: number;
  }>;
}): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_finish_match', {
    p_room_id: params.roomId,
    p_blue_score: params.blueScore,
    p_red_score: params.redScore,
    p_winner_team: params.winnerTeam,
    p_winner_user_id: params.winnerUserId,
    p_mvp_user_id: params.mvpUserId,
    p_results: params.results,
  });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function restartBasketballMatchServer(roomId: string): Promise<BasketballRoomRecord> {
  const { data, error } = await supabase.rpc('basketball_restart_match', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as BasketballRoomRecord;
}

export async function leaveBasketballRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('basketball_leave_room', { p_room_id: roomId });
}

export async function saveBasketballCosmeticsServer(
  selected: BasketballCosmetics
): Promise<BasketballLifetimeStats | null> {
  saveLocalBasketballCosmetics(selected);
  try {
    const { data, error } = await supabase.rpc('basketball_save_cosmetics', {
      p_selected: selected,
    });
    if (error) return null;
    return data as BasketballLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchBasketballRoomBundle(
  roomId: string
): Promise<BasketballRoomBundle | null> {
  const [roomRes, playersRes] = await Promise.all([
    supabase.from('basketball_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('basketball_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
  ]);
  if (roomRes.error || !roomRes.data) return null;
  const room = roomRes.data as BasketballRoomRecord;
  const raw = (playersRes.data || []) as Array<{
    user_id: string;
    seat_index: number;
    team: BasketballTeam;
    is_ready: boolean;
    cosmetics_json: Partial<BasketballCosmetics> | null;
    last_seen_at: string;
  }>;
  const profMap = await fetchProfilesMap(raw.map((r) => r.user_id));

  const players: BasketballPlayerRuntime[] = raw.map((rp) => {
    const prof = profMap.get(rp.user_id);
    const cos = {
      ...DEFAULT_BASKETBALL_COSMETICS,
      ...(rp.cosmetics_json || {}),
      jerseyPrimary: rp.team === 'blue' ? '#1d4ed8' : '#dc2626',
    };
    return {
      id: rp.user_id,
      seatIndex: rp.seat_index,
      username: prof?.username || 'reka',
      displayName: prof?.display_name || 'Oyuncu',
      avatarUrl: prof?.avatar_url ?? null,
      team: rp.team,
      isBot: false,
      isHost: rp.user_id === room.host_id,
      isReady: rp.is_ready,
      online: true,
      cosmetics: cos,
      x: rp.team === 'blue' ? (rp.seat_index % 2 === 0 ? -1.4 : 1.4) : rp.seat_index % 2 === 0 ? -1.8 : 1.8,
      y: 0,
      z: rp.team === 'blue' ? 1.8 : -2.2,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI,
      grounded: true,
      stamina: 100,
      skillCooldown: 0,
      skillActiveTimer: 0,
      anim: 'idle',
      animTime: 0,
      dribbleHand: 'right',
      dribblePhase: 0,
      activeMove: null,
      moveTimer: 0,
      dunkType: null,
      dunkTimer: 0,
      dunkStartX: 0,
      dunkStartZ: 0,
      shotAnimType: 'jump_shot',
      shotMeterActive: false,
      shotMeterValue: 0,
      shotMeterDir: 1,
      blockCooldown: 0,
      stealCooldown: 0,
      stunTimer: 0,
      defending: false,
      stats: {
        points: 0,
        shotsMade: 0,
        shotsAttempted: 0,
        threesMade: 0,
        dunks: 0,
        assists: 0,
        blocks: 0,
        steals: 0,
        fouls: 0,
      },
      shotsTaken: 0,
    };
  });

  return { room, players };
}

export async function fetchBasketballLifetimeStats(
  userId: string
): Promise<BasketballLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('basketball_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as BasketballLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchBasketballMatchHistory(
  userId: string,
  limit = 10
): Promise<BasketballMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('basketball_match_history')
      .select('*')
      .contains('participant_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as BasketballMatchHistoryItem[];
  } catch {
    return [];
  }
}

export interface BasketballRealtimeHandle {
  broadcast: (pkt: BasketballRemotePacket) => void;
  unsubscribe: () => void;
}

export function subscribeBasketballRoomRealtime(params: {
  roomId: string;
  onRoomUpdated: () => void;
  onPacket: (pkt: BasketballRemotePacket) => void;
  onStatusChange?: (connected: boolean) => void;
}): BasketballRealtimeHandle {
  const channel: RealtimeChannel = supabase
    .channel(`reka-basketball:${params.roomId}`, {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'basketball_rooms', filter: `id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'basketball_room_players', filter: `room_id=eq.${params.roomId}` },
      () => params.onRoomUpdated()
    )
    .on('broadcast', { event: 'bb_pkt' }, ({ payload }: { payload?: unknown }) => {
      if (payload) params.onPacket(payload as BasketballRemotePacket);
    })
    .subscribe((status: string) => {
      params.onStatusChange?.(status === 'SUBSCRIBED');
    });

  return {
    broadcast: (pkt) => {
      void channel.send({ type: 'broadcast', event: 'bb_pkt', payload: pkt });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}
