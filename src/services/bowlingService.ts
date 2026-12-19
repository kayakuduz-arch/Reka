import { computeBowlingScorecard } from '../games/bowling/bowlingScoring';
import {
  DEFAULT_BOWLING_COSMETICS,
  type BowlingLifetimeStats,
  type BowlingMatchHistoryItem,
  type BowlingOpenRoomItem,
  type BowlingPlayerCosmetics,
  type BowlingPlayerEntity,
  type BowlingRoomRecord,
  type BowlingRoomSettings,
  type BowlingShotParams,
} from '../games/bowling/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

export interface BowlingRoomBundle {
  room: BowlingRoomRecord;
  players: BowlingPlayerEntity[];
}

const LOCAL_COSMETICS_KEY = 'reka_bowling_cosmetics_v1';

export function loadLocalBowlingCosmetics(): BowlingPlayerCosmetics {
  try {
    const raw = localStorage.getItem(LOCAL_COSMETICS_KEY);
    if (!raw) return { ...DEFAULT_BOWLING_COSMETICS };
    return { ...DEFAULT_BOWLING_COSMETICS, ...(JSON.parse(raw) as Partial<BowlingPlayerCosmetics>) };
  } catch {
    return { ...DEFAULT_BOWLING_COSMETICS };
  }
}

export function saveLocalBowlingCosmetics(cos: BowlingPlayerCosmetics): void {
  try {
    localStorage.setItem(LOCAL_COSMETICS_KEY, JSON.stringify(cos));
  } catch {
    // ignore storage quota errors
  }
}

export function formatBowlingErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('bowling_') && (raw.includes('does not exist') || raw.includes('404'))) {
    return 'Bowling 3D çevrim içi sunucusu hazırlanıyor. Şimdilik Botlarla veya Antrenman modunda hemen oynayabilirsin!';
  }
  if (raw.includes('ROOM_NOT_FOUND')) return 'Bowling odası bulunamadı. Kodu kontrol edip tekrar dene.';
  if (raw.includes('ROOM_FULL')) return 'Bu bowling salonunun kapasitesi dolu.';
  if (raw.includes('ROOM_ALREADY_STARTED')) return 'Bu salonda maç zaten başlamış.';
  if (raw.includes('ONLY_HOST')) return 'Bu işlemi yalnızca oda sahibi yapabilir.';
  if (raw.includes('NOT_YOUR_TURN')) return 'Şu an atış sırası başka bir oyuncuda.';
  if (raw.includes('INSUFFICIENT_COINS')) return 'Bu kozmetiği açmak için yeterli Bowling Altının yok.';
  return raw || 'Bir hata oluştu, lütfen tekrar dene.';
}

async function fetchProfilesMap(ids: string[]) {
  const uniq = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, { id: string; username: string; display_name: string; avatar_url: string | null }>();
  if (uniq.length === 0) return map;
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url')
    .in('id', uniq);
  for (const r of (data || []) as Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  }>) {
    map.set(r.id, {
      id: r.id,
      username: r.username || 'oyuncu',
      display_name: r.display_name || r.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(r) ?? r.avatar_url ?? null,
    });
  }
  return map;
}

export async function createBowlingRoom(params: {
  settings: BowlingRoomSettings;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<BowlingRoomRecord> {
  const { data, error } = await supabase.rpc('bowling_create_room', {
    p_game_mode: params.settings.gameMode,
    p_hall_theme: params.settings.hallTheme,
    p_visibility: params.settings.visibility,
    p_max_players: params.settings.maxPlayers,
    p_total_frames: params.settings.totalFrames,
    p_team_mode: params.settings.teamMode,
    p_invite_user_ids: params.inviteUserIds ?? [],
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as BowlingRoomRecord;
}

export async function joinBowlingRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<BowlingRoomRecord> {
  const { data, error } = await supabase.rpc('bowling_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
  });
  if (error) throw new Error(error.message);
  return data as BowlingRoomRecord;
}

export async function listOpenBowlingRooms(limit = 12): Promise<BowlingOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('bowling_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<BowlingOpenRoomItem, 'host'>>;
    const profMap = await fetchProfilesMap(rows.map((r) => r.host_id));
    return rows.map((r) => ({
      ...r,
      player_count: Number(r.player_count || 1),
      host: profMap.get(r.host_id),
    }));
  } catch {
    return [];
  }
}

export async function setBowlingReadyServer(roomId: string, ready: boolean): Promise<BowlingRoomRecord> {
  const { data, error } = await supabase.rpc('bowling_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as BowlingRoomRecord;
}

export async function startBowlingGameServer(roomId: string): Promise<BowlingRoomRecord> {
  const { data, error } = await supabase.rpc('bowling_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as BowlingRoomRecord;
}

export async function submitBowlingThrowServer(params: {
  roomId: string;
  shotParams: BowlingShotParams;
  pinsKnocked: number;
  standingMaskAfter: number;
  wasStrike: boolean;
  wasSpare: boolean;
  wasGutter: boolean;
  frameEnded: boolean;
  nextStandingMask: number;
  totalScore: number;
  totalStrikes: number;
  totalSpares: number;
  isPlayerComplete: boolean;
}): Promise<BowlingRoomRecord> {
  const { data, error } = await supabase.rpc('bowling_submit_throw', {
    p_room_id: params.roomId,
    p_params_json: params.shotParams,
    p_pins_knocked: params.pinsKnocked,
    p_standing_mask_after: params.standingMaskAfter,
    p_was_strike: params.wasStrike,
    p_was_spare: params.wasSpare,
    p_was_gutter: params.wasGutter,
    p_frame_ended: params.frameEnded,
    p_next_standing_mask: params.nextStandingMask,
    p_total_score: params.totalScore,
    p_total_strikes: params.totalStrikes,
    p_total_spares: params.totalSpares,
    p_is_player_complete: params.isPlayerComplete,
  });
  if (error) throw new Error(error.message);
  return data as BowlingRoomRecord;
}

export async function leaveBowlingRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('bowling_leave_room', { p_room_id: roomId });
}

export async function restartBowlingMatchServer(roomId: string): Promise<BowlingRoomRecord> {
  const { data, error } = await supabase.rpc('bowling_restart_match', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as BowlingRoomRecord;
}

export async function sendBowlingHeartbeat(roomId: string): Promise<void> {
  await supabase.rpc('bowling_heartbeat', { p_room_id: roomId });
}

export async function fetchBowlingRoomBundle(roomId: string): Promise<BowlingRoomBundle | null> {
  const [roomRes, playersRes] = await Promise.all([
    supabase.from('bowling_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('bowling_room_players')
      .select('*')
      .eq('room_id', roomId)
      .eq('status', 'joined')
      .order('seat_index', { ascending: true }),
  ]);

  if (roomRes.error || !roomRes.data) return null;
  const room = roomRes.data as BowlingRoomRecord;

  const rawPlayers = (playersRes.data || []) as Array<{
    user_id: string;
    seat_index: number;
    is_ready: boolean;
    team_id: 1 | 2 | null;
    cosmetics_json: Partial<BowlingPlayerCosmetics> | null;
    rolls_json: number[] | null;
    standing_mask: number;
    last_seen_at: string;
  }>;

  const profMap = await fetchProfilesMap(rawPlayers.map((p) => p.user_id));

  const players: BowlingPlayerEntity[] = rawPlayers.map((rp) => {
    const prof = profMap.get(rp.user_id);
    const rolls = Array.isArray(rp.rolls_json) ? rp.rolls_json : [];
    return {
      id: rp.user_id,
      seatIndex: rp.seat_index,
      username: prof?.username || `oyuncu${rp.seat_index + 1}`,
      displayName: prof?.display_name || `Oyuncu ${rp.seat_index + 1}`,
      avatarUrl: prof?.avatar_url ?? null,
      isHost: rp.user_id === room.host_id,
      isBot: false,
      isReady: rp.is_ready,
      teamId: rp.team_id,
      online: Date.now() - Date.parse(rp.last_seen_at || '') < 35_000,
      cosmetics: { ...DEFAULT_BOWLING_COSMETICS, ...(rp.cosmetics_json || {}) },
      rolls,
      standingPinMask: rp.standing_mask ?? 1023,
      scorecard: computeBowlingScorecard(rolls, room.total_frames),
    };
  });

  return { room, players };
}

export async function fetchBowlingLifetimeStats(userId: string): Promise<BowlingLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('bowling_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as BowlingLifetimeStats;
  } catch {
    return null;
  }
}

export async function saveBowlingCosmeticsServer(
  selected: BowlingPlayerCosmetics,
  unlockId?: string,
  cost = 0
): Promise<BowlingLifetimeStats | null> {
  saveLocalBowlingCosmetics(selected);
  try {
    const { data, error } = await supabase.rpc('bowling_save_cosmetics', {
      p_selected: selected,
      p_unlock_id: unlockId ?? null,
      p_cost: cost,
    });
    if (error) throw new Error(error.message);
    return data as BowlingLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchBowlingMatchHistory(
  userId: string,
  limit = 8
): Promise<BowlingMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('bowling_match_history')
      .select('*')
      .contains('player_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as BowlingMatchHistoryItem[];
  } catch {
    return [];
  }
}

export interface BowlingRealtimeHandle {
  broadcastAim: (payload: { userId: string; startX: number; aimAngle: number; spin: number }) => void;
  unsubscribe: () => void;
}

export function subscribeToBowlingRoom(
  roomId: string,
  callbacks: {
    onConnectionChange?: (connected: boolean) => void;
    onRoomChanged?: () => void;
    onRemoteAim?: (p: { userId: string; startX: number; aimAngle: number; spin: number }) => void;
  }
): BowlingRealtimeHandle {
  const ch = supabase.channel(`bowling_room_${roomId}`, {
    config: { broadcast: { self: false } },
  });

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'bowling_rooms', filter: `id=eq.${roomId}` }, () =>
    callbacks.onRoomChanged?.()
  )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'bowling_room_players', filter: `room_id=eq.${roomId}` },
      () => callbacks.onRoomChanged?.()
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'bowling_throws', filter: `room_id=eq.${roomId}` },
      () => callbacks.onRoomChanged?.()
    )
    .on('broadcast', { event: 'bowl_aim' }, (msg) => {
      const p = msg.payload as { userId?: string; startX?: number; aimAngle?: number; spin?: number };
      if (p?.userId && typeof p.startX === 'number') {
        callbacks.onRemoteAim?.({
          userId: p.userId,
          startX: p.startX,
          aimAngle: p.aimAngle ?? 0,
          spin: p.spin ?? 0,
        });
      }
    })
    .subscribe((status) => {
      callbacks.onConnectionChange?.(status === 'SUBSCRIBED');
    });

  return {
    broadcastAim: (payload) => void ch.send({ type: 'broadcast', event: 'bowl_aim', payload }),
    unsubscribe: () => void supabase.removeChannel(ch),
  };
}
