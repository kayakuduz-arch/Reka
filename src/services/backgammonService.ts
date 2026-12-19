import type { RealtimeChannel } from '@supabase/supabase-js';
import { INITIAL_BACKGAMMON_POINTS } from '../games/backgammon/backgammonEngine';
import type {
  BackgammonEventRecord,
  BackgammonMatchHistoryItem,
  BackgammonMatchRecord,
  BackgammonOpenRoomItem,
  BackgammonPlayerProfile,
  BackgammonPlayerStats,
} from '../games/backgammon/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

export function createBackgammonActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatBackgammonErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('backgammon_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('schema cache') ||
      lower.includes('could not find'))
  ) {
    return 'Çevrim içi Tavla veritabanı kurulumu (066_reka_backgammon.sql) henüz Supabase sunucusunda çalıştırılmamış. SQL Editor üzerinden migration dosyasını uygulayıp tekrar dene.';
  }
  if (raw.includes('NOT_YOUR_TURN')) return 'Şu an hamle sırası sende değil.';
  if (raw.includes('ALREADY_ROLLED')) return 'Bu turda zar zaten atıldı.';
  if (raw.includes('MUST_ROLL_FIRST')) return 'Hamle yapmadan önce zar atmalısın.';
  if (raw.includes('VERSION_CONFLICT')) {
    return 'Oyun durumu güncellendi. Güncel tahta yükleniyor, tekrar dene.';
  }
  if (raw.includes('DUPLICATE_ACTION')) return 'Bu işlem zaten sunucuda işlendi.';
  if (raw.includes('BAR_PRIORITY')) {
    return 'Barda taşın varken önce bardaki taşını rakibin iç sahasına sokmalısın.';
  }
  if (raw.includes('POINT_BLOCKED')) {
    return 'Bu hanede rakibin 2 veya daha fazla taşı var; buraya inilemez.';
  }
  if (raw.includes('CANNOT_BEAR_OFF')) {
    return 'Tüm taşların kendi iç sahana girmeden toplama yapamazsın.';
  }
  if (raw.includes('MUST_BEAR_OFF_HIGHEST')) {
    return 'Daha yüksek hanelerde taşın varken bu taş yüksek zarla toplanamaz.';
  }
  if (raw.includes('MUST_USE_ALL_DICE')) {
    return 'Kural gereği mümkün olan tüm zar hamlelerini kullanmalısın.';
  }
  if (raw.includes('MUST_USE_HIGHER_DIE')) {
    return 'İki zardan yalnızca biri oynanabiliyorsa büyük zar kullanılmalıdır.';
  }
  if (raw.includes('DIE_NOT_AVAILABLE')) return 'Seçilen zar bu turda artık kullanılamıyor.';
  if (raw.includes('ROOM_FULL_OR_CLOSED')) {
    return 'Bu tavla odası dolu veya oyun zaten başlamış.';
  }
  if (raw.includes('ROOM_NOT_FOUND') || raw.includes('MATCH_NOT_FOUND')) {
    return 'Tavla odası bulunamadı. Oda kodunu kontrol edip tekrar dene.';
  }
  if (raw.includes('INVITE_NOT_PENDING')) return 'Bu tavla daveti artık aktif değil.';
  if (raw.includes('INVALID_OPPONENT')) return 'Kendine tavla daveti gönderemezsin.';
  if (raw.includes('RECONNECT_WINDOW_ACTIVE')) {
    return 'Rakibin yeniden bağlanabilmesi için 45 saniyelik bekleme süresi henüz dolmadı.';
  }
  if (raw.includes('FORBIDDEN')) return 'Bu tavla odasına erişim yetkin yok.';
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı şu an zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Tavla bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchBackgammonProfilesMap(
  userIds: string[]
): Promise<Map<string, BackgammonPlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, BackgammonPlayerProfile>();
  if (unique.length === 0) return map;

  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_path, avatar_url')
    .in('id', unique);

  for (const row of (data || []) as Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_path?: string | null;
    avatar_url?: string | null;
  }>) {
    map.set(row.id, {
      id: row.id,
      username: row.username || 'reka',
      display_name: row.display_name || row.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(row) ?? null,
    });
  }
  return map;
}

function normalizePoints(raw: unknown): number[] {
  if (Array.isArray(raw) && raw.length === 24) {
    return raw.map((v) => Number(v) || 0);
  }
  return [...INITIAL_BACKGAMMON_POINTS];
}

function normalizeDice(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v >= 1 && v <= 6);
}

async function enrichBackgammonMatches(
  rows: Record<string, unknown>[]
): Promise<BackgammonMatchRecord[]> {
  if (rows.length === 0) return [];
  const ids: string[] = [];
  for (const r of rows) {
    if (typeof r.player1_id === 'string') ids.push(r.player1_id);
    if (typeof r.player2_id === 'string') ids.push(r.player2_id);
  }
  const profMap = await fetchBackgammonProfilesMap(ids);

  return rows.map((r) => ({
    ...(r as unknown as BackgammonMatchRecord),
    points: normalizePoints(r.points),
    dice: normalizeDice(r.dice),
    remaining_dice: normalizeDice(r.remaining_dice),
    bar_p1: Number(r.bar_p1 || 0),
    bar_p2: Number(r.bar_p2 || 0),
    borne_off_p1: Number(r.borne_off_p1 || 0),
    borne_off_p2: Number(r.borne_off_p2 || 0),
    player1_score: Number(r.player1_score || 0),
    player2_score: Number(r.player2_score || 0),
    version: Number(r.version || 1),
    player1: typeof r.player1_id === 'string' ? profMap.get(r.player1_id) || null : null,
    player2: typeof r.player2_id === 'string' ? profMap.get(r.player2_id) || null : null,
  }));
}

export async function createBackgammonInvite(params: {
  opponentId: string;
  conversationId?: string | null;
}): Promise<BackgammonMatchRecord> {
  const { data, error } = await supabase.rpc('backgammon_create_invite', {
    p_opponent_id: params.opponentId,
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichBackgammonMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function findOrCreateOpenBackgammonMatch(): Promise<{
  joined: boolean;
  match: BackgammonMatchRecord;
}> {
  const { data, error } = await supabase.rpc('backgammon_find_or_create_open_match');
  if (error) throw new Error(error.message);
  const res = data as { joined: boolean; match: Record<string, unknown> };
  const enriched = await enrichBackgammonMatches([res.match]);
  return { joined: Boolean(res.joined), match: enriched[0] };
}

export async function listOpenBackgammonRooms(limit = 12): Promise<BackgammonOpenRoomItem[]> {
  const { data, error } = await supabase.rpc('backgammon_list_open_rooms', {
    p_limit: limit,
  });
  if (error || !data) return [];
  const rows = data as Array<{
    id: string;
    room_code: string;
    player1_id: string;
    created_at: string;
  }>;
  const profMap = await fetchBackgammonProfilesMap(rows.map((r) => r.player1_id));
  return rows.map((r) => ({
    ...r,
    host: profMap.get(r.player1_id) || null,
  }));
}

export async function joinBackgammonRoom(params: {
  matchId?: string | null;
  roomCode?: string | null;
}): Promise<BackgammonMatchRecord> {
  const { data, error } = await supabase.rpc('backgammon_join_room', {
    p_match_id: params.matchId ?? null,
    p_room_code: params.roomCode ? params.roomCode.trim().toUpperCase() : null,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichBackgammonMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function respondBackgammonInvite(
  matchId: string,
  action: 'accept' | 'decline' | 'cancel'
): Promise<BackgammonMatchRecord> {
  const { data, error } = await supabase.rpc('backgammon_respond_invite', {
    p_match_id: matchId,
    p_action: action,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichBackgammonMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function setBackgammonReady(
  matchId: string,
  ready: boolean
): Promise<{
  match: BackgammonMatchRecord;
  started: boolean;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('backgammon_set_ready', {
    p_match_id: matchId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    match: Record<string, unknown>;
    started: boolean;
    server_time_ms: number;
  };
  const enriched = await enrichBackgammonMatches([payload.match]);
  return {
    match: enriched[0],
    started: Boolean(payload.started),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function rollBackgammonDice(params: {
  matchId: string;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{
  match: BackgammonMatchRecord;
  autoPassed: boolean;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('backgammon_roll_dice', {
    p_match_id: params.matchId,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createBackgammonActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    match: Record<string, unknown>;
    auto_passed: boolean;
    server_time_ms: number;
  };
  const enriched = await enrichBackgammonMatches([payload.match]);
  return {
    match: enriched[0],
    autoPassed: Boolean(payload.auto_passed),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function makeBackgammonMoveServer(params: {
  matchId: string;
  fromPoint: number;
  toPoint: number;
  dieUsed: number;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{
  match: BackgammonMatchRecord;
  hit: boolean;
  borneOff: boolean;
  autoPassed: boolean;
  finished: boolean;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('backgammon_make_move', {
    p_match_id: params.matchId,
    p_from_point: params.fromPoint,
    p_to_point: params.toPoint,
    p_die_used: params.dieUsed,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createBackgammonActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    match: Record<string, unknown>;
    hit: boolean;
    borne_off: boolean;
    auto_passed: boolean;
    finished: boolean;
    server_time_ms: number;
  };
  const enriched = await enrichBackgammonMatches([payload.match]);
  return {
    match: enriched[0],
    hit: Boolean(payload.hit),
    borneOff: Boolean(payload.borne_off),
    autoPassed: Boolean(payload.auto_passed),
    finished: Boolean(payload.finished),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function sendBackgammonHeartbeat(matchId: string): Promise<number> {
  const { data, error } = await supabase.rpc('backgammon_heartbeat', {
    p_match_id: matchId,
  });
  if (error || !data) return Date.now();
  return Number(data);
}

export async function claimBackgammonTimeoutServer(matchId: string): Promise<{
  match: BackgammonMatchRecord;
  timedOut: boolean;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('backgammon_claim_timeout', {
    p_match_id: matchId,
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    match: Record<string, unknown>;
    timed_out: boolean;
    server_time_ms: number;
  };
  const enriched = await enrichBackgammonMatches([payload.match]);
  return {
    match: enriched[0],
    timedOut: Boolean(payload.timed_out),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function resignOrClaimBackgammonDisconnect(
  matchId: string,
  claimDisconnect = false
): Promise<BackgammonMatchRecord> {
  const { data, error } = await supabase.rpc('backgammon_resign_or_claim', {
    p_match_id: matchId,
    p_claim_disconnect: claimDisconnect,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichBackgammonMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function requestBackgammonRematch(matchId: string): Promise<BackgammonMatchRecord> {
  const { data, error } = await supabase.rpc('backgammon_request_rematch', {
    p_match_id: matchId,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichBackgammonMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function fetchBackgammonMatch(matchId: string): Promise<BackgammonMatchRecord | null> {
  const { data, error } = await supabase
    .from('backgammon_matches')
    .select('*')
    .eq('id', matchId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const enriched = await enrichBackgammonMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function fetchBackgammonEvents(
  matchId: string,
  limit = 40
): Promise<BackgammonEventRecord[]> {
  const { data, error } = await supabase
    .from('backgammon_events')
    .select('*')
    .eq('match_id', matchId)
    .order('seq', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as BackgammonEventRecord[]).reverse();
}

export async function fetchMyActiveBackgammonMatches(
  userId: string
): Promise<BackgammonMatchRecord[]> {
  const { data, error } = await supabase
    .from('backgammon_matches')
    .select('*')
    .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
    .in('status', ['waiting', 'active'])
    .order('updated_at', { ascending: false })
    .limit(12);
  if (error || !data) return [];
  return enrichBackgammonMatches(data as Record<string, unknown>[]);
}

export async function fetchBackgammonPlayerStats(
  userId: string
): Promise<BackgammonPlayerStats | null> {
  const { data, error } = await supabase
    .from('backgammon_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as BackgammonPlayerStats;
}

export async function fetchBackgammonMatchHistory(
  userId: string,
  limit = 15
): Promise<BackgammonMatchHistoryItem[]> {
  const { data, error } = await supabase
    .from('backgammon_match_history')
    .select('*')
    .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
    .order('played_at', { ascending: false })
    .limit(limit);
  if (error || !data || data.length === 0) return [];
  const rows = data as BackgammonMatchHistoryItem[];
  const oppIds = rows.map((r) => (r.player1_id === userId ? r.player2_id : r.player1_id));
  const profMap = await fetchBackgammonProfilesMap(oppIds);
  return rows.map((r) => {
    const oppId = r.player1_id === userId ? r.player2_id : r.player1_id;
    return {
      ...r,
      opponent: profMap.get(oppId) || null,
    };
  });
}

export interface BackgammonReactionPayload {
  senderId: string;
  emoji: string;
  label?: string;
  sentAt: number;
}

export interface BackgammonMatchSubscription {
  unsubscribe: () => void;
  sendReaction: (payload: Omit<BackgammonReactionPayload, 'sentAt'>) => void;
}

export function subscribeToBackgammonMatch(
  matchId: string,
  handlers: {
    onMatchUpdated: (match: BackgammonMatchRecord) => void;
    onEventInserted?: (ev: BackgammonEventRecord) => void;
    onConnectionStatus?: (connected: boolean) => void;
    onReaction?: (reaction: BackgammonReactionPayload) => void;
  }
): BackgammonMatchSubscription {
  const channel: RealtimeChannel = supabase.channel(`reka-backgammon-match-${matchId}`, {
    config: {
      broadcast: { self: false },
    },
  });

  channel
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'backgammon_matches',
        filter: `id=eq.${matchId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        void enrichBackgammonMatches([rec]).then((list) => {
          if (list[0]) handlers.onMatchUpdated(list[0]);
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'backgammon_events',
        filter: `match_id=eq.${matchId}`,
      },
      (payload) => {
        handlers.onEventInserted?.(payload.new as BackgammonEventRecord);
      }
    )
    .on('broadcast', { event: 'bg_reaction' }, (msg) => {
      const payload = msg.payload as Partial<BackgammonReactionPayload> | undefined;
      if (payload && typeof payload.senderId === 'string' && typeof payload.emoji === 'string') {
        handlers.onReaction?.({
          senderId: payload.senderId,
          emoji: payload.emoji,
          label: typeof payload.label === 'string' ? payload.label : undefined,
          sentAt: typeof payload.sentAt === 'number' ? payload.sentAt : Date.now(),
        });
      }
    })
    .subscribe((status) => {
      handlers.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
    sendReaction: (payload) => {
      void channel.send({
        type: 'broadcast',
        event: 'bg_reaction',
        payload: {
          ...payload,
          sentAt: Date.now(),
        },
      });
    },
  };
}

export function subscribeToIncomingBackgammonInvites(
  userId: string,
  onInvite: (match: BackgammonMatchRecord) => void,
  onMatchChanged?: (match: BackgammonMatchRecord) => void
): () => void {
  const channel = supabase
    .channel(`reka-backgammon-invites-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'backgammon_matches',
        filter: `player2_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'waiting' || rec.mode !== 'friend') return;
        void enrichBackgammonMatches([rec]).then((list) => {
          if (list[0]) onInvite(list[0]);
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'backgammon_matches',
        filter: `player2_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        void enrichBackgammonMatches([rec]).then((list) => {
          if (list[0]) onMatchChanged?.(list[0]);
        });
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
