import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  UnoCard,
  UnoColor,
  UnoEventRecord,
  UnoMatchHistoryItem,
  UnoMyHandRecord,
  UnoOpenRoomItem,
  UnoPlayerProfile,
  UnoPlayerStats,
  UnoRoomPlayerRecord,
  UnoRoomRecord,
} from '../games/uno/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

export function createUnoActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `uno-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatUnoErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('uno_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('schema cache') ||
      lower.includes('could not find'))
  ) {
    return 'Çevrim içi UNO veritabanı kurulumu (067_reka_uno.sql) henüz Supabase sunucusunda uygulanmamış. SQL Editor üzerinden migration dosyasını çalıştırıp tekrar dene.';
  }
  if (raw.includes('NOT_YOUR_TURN')) return 'Şu an hamle sırası sende değil.';
  if (raw.includes('VERSION_CONFLICT')) {
    return 'Masa durumu güncellendi. Güncel durum yükleniyor, tekrar dene.';
  }
  if (raw.includes('DUPLICATE_ACTION')) return 'Bu işlem zaten sunucuda işlendi.';
  if (raw.includes('ILLEGAL_CARD')) {
    return 'Bu kart mevcut renk, sayı veya sembolle eşleşmiyor.';
  }
  if (raw.includes('MUST_PLAY_DRAWN_CARD_OR_PASS')) {
    return 'Kart çektikten sonra yalnızca yeni çektiğin kartı oynayabilir veya Pas Geçebilirsin.';
  }
  if (raw.includes('ALREADY_DREW_THIS_TURN')) {
    return 'Bu turda zaten 1 kart çektin; çektiğin kartı oynayabilir veya Pas Geçebilirsin.';
  }
  if (raw.includes('COLOR_REQUIRED')) return 'Joker kartı için bir renk seçmelisin.';
  if (raw.includes('ONLY_HOST_CAN_START')) {
    return 'Oyunu yalnızca oda sahibi başlatabilir.';
  }
  if (raw.includes('NEED_AT_LEAST_TWO_PLAYERS')) {
    return 'UNO başlatmak için odada en az 2 oyuncu olmalı.';
  }
  if (raw.includes('PLAYERS_NOT_READY')) {
    return 'Oyunu başlatmadan önce tüm katılan oyuncuların Hazır olması gerekiyor.';
  }
  if (raw.includes('ROOM_FULL')) return 'Bu UNO odası maksimum oyuncu sayısına ulaştı.';
  if (raw.includes('ROOM_NOT_FOUND')) {
    return 'UNO odası bulunamadı. Oda kodunu kontrol edip tekrar dene.';
  }
  if (raw.includes('GAME_ALREADY_STARTED')) {
    return 'Bu UNO odasında oyun zaten başlamış.';
  }
  if (raw.includes('ALREADY_LEFT_GAME')) {
    return 'Bu maçtan ayrıldığın için aktif tura tekrar katılamazsın.';
  }
  if (raw.includes('NO_UNO_TO_CATCH')) {
    return 'Şu an UNO demeyi unutan yakalanabilir bir oyuncu yok.';
  }
  if (raw.includes('UNO_NOT_ELIGIBLE')) {
    return 'UNO yalnızca elinde 1 veya 2 kart varken söylenebilir.';
  }
  if (raw.includes('NO_PENDING_WILD4')) return 'Bekleyen bir +4 itirazı bulunmuyor.';
  if (raw.includes('FORBIDDEN')) return 'Bu UNO odasına erişim yetkin yok.';
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'UNO bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchUnoProfilesMap(userIds: string[]): Promise<Map<string, UnoPlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, UnoPlayerProfile>();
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

function normalizeRoom(raw: Record<string, unknown>): UnoRoomRecord {
  return {
    ...(raw as unknown as UnoRoomRecord),
    max_players: Number(raw.max_players || 6),
    target_score: Number(raw.target_score ?? 500),
    version: Number(raw.version || 1),
    round_number: Number(raw.round_number || 1),
    direction: Number(raw.direction) === -1 ? -1 : 1,
    draw_pile_count: Number(raw.draw_pile_count || 0),
    discard_pile_count: Number(raw.discard_pile_count || 0),
    round_points_awarded: Number(raw.round_points_awarded || 0),
  };
}

export async function createUnoRoom(params?: {
  mode?: 'private' | 'open';
  maxPlayers?: number;
  targetScore?: 0 | 500;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_create_room', {
    p_mode: params?.mode ?? 'private',
    p_max_players: params?.maxPlayers ?? 6,
    p_target_score: params?.targetScore ?? 500,
    p_invite_user_ids: params?.inviteUserIds?.length ? params.inviteUserIds : null,
    p_conversation_id: params?.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function inviteUnoPlayer(roomId: string, opponentId: string): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_invite_player', {
    p_room_id: roomId,
    p_opponent_id: opponentId,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function listOpenUnoRooms(limit = 12): Promise<UnoOpenRoomItem[]> {
  const { data, error } = await supabase.rpc('uno_list_open_rooms', { p_limit: limit });
  if (error || !data) return [];
  const rows = data as Array<{
    id: string;
    room_code: string;
    host_id: string;
    max_players: number;
    target_score: number;
    player_count: number;
    created_at: string;
  }>;
  const profMap = await fetchUnoProfilesMap(rows.map((r) => r.host_id));
  return rows.map((r) => ({
    ...r,
    host: profMap.get(r.host_id) || null,
  }));
}

export async function joinUnoRoom(params: {
  roomId?: string | null;
  roomCode?: string | null;
}): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ? params.roomCode.trim().toUpperCase() : null,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function declineUnoInvite(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('uno_decline_invite', { p_room_id: roomId });
  if (error) throw new Error(error.message);
}

export async function setUnoReady(roomId: string, ready: boolean): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function startUnoGame(roomId: string): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function startNextUnoRound(roomId: string): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_start_next_round', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function playUnoCardServer(params: {
  roomId: string;
  cardId: string;
  chosenColor?: UnoColor | null;
  callUno?: boolean;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{ room: UnoRoomRecord; serverTimeMs: number }> {
  const { data, error } = await supabase.rpc('uno_play_card', {
    p_room_id: params.roomId,
    p_card_id: params.cardId,
    p_chosen_color: params.chosenColor ?? null,
    p_call_uno: params.callUno ?? false,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createUnoActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as { room: Record<string, unknown>; server_time_ms: number };
  return {
    room: normalizeRoom(payload.room),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function drawUnoCardServer(params: {
  roomId: string;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{
  room: UnoRoomRecord;
  playable: boolean;
  drawnCard: UnoCard | null;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('uno_draw_card', {
    p_room_id: params.roomId,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createUnoActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    room: Record<string, unknown>;
    playable: boolean;
    drawn_card?: UnoCard | null;
    server_time_ms: number;
  };
  return {
    room: normalizeRoom(payload.room),
    playable: Boolean(payload.playable),
    drawnCard: payload.drawn_card || null,
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function passUnoAfterDrawServer(params: {
  roomId: string;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{ room: UnoRoomRecord; serverTimeMs: number }> {
  const { data, error } = await supabase.rpc('uno_pass_after_draw', {
    p_room_id: params.roomId,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createUnoActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as { room: Record<string, unknown>; server_time_ms: number };
  return {
    room: normalizeRoom(payload.room),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function resolveUnoWild4Server(params: {
  roomId: string;
  action: 'accept' | 'challenge';
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{
  room: UnoRoomRecord;
  challengeSuccess: boolean | null;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('uno_resolve_wild4', {
    p_room_id: params.roomId,
    p_action: params.action,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createUnoActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    room: Record<string, unknown>;
    challenge_success: boolean | null;
    server_time_ms: number;
  };
  return {
    room: normalizeRoom(payload.room),
    challengeSuccess: payload.challenge_success ?? null,
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function callUnoServer(roomId: string): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_call_uno', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function catchUnoServer(roomId: string): Promise<{
  room: UnoRoomRecord;
  caughtUserId: string;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('uno_catch_uno', {
    p_room_id: roomId,
    p_client_action_id: createUnoActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    room: Record<string, unknown>;
    caught_user_id: string;
    server_time_ms: number;
  };
  return {
    room: normalizeRoom(payload.room),
    caughtUserId: payload.caught_user_id,
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function sendUnoHeartbeat(roomId: string): Promise<number> {
  const { data, error } = await supabase.rpc('uno_heartbeat', { p_room_id: roomId });
  if (error || !data) return Date.now();
  return Number(data);
}

export async function claimUnoTimeoutServer(roomId: string): Promise<{
  room: UnoRoomRecord;
  timedOut: boolean;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('uno_claim_timeout', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  const payload = data as {
    room: Record<string, unknown>;
    timed_out: boolean;
    server_time_ms: number;
  };
  return {
    room: normalizeRoom(payload.room),
    timedOut: Boolean(payload.timed_out),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function leaveUnoRoomServer(roomId: string): Promise<UnoRoomRecord> {
  const { data, error } = await supabase.rpc('uno_leave_room', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function fetchUnoRoom(roomId: string): Promise<UnoRoomRecord | null> {
  const { data, error } = await supabase
    .from('uno_rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return normalizeRoom(data as Record<string, unknown>);
}

export async function fetchUnoRoomPlayers(roomId: string): Promise<UnoRoomPlayerRecord[]> {
  const { data, error } = await supabase
    .from('uno_room_players')
    .select('*')
    .eq('room_id', roomId)
    .order('seat_index', { ascending: true });
  if (error || !data) return [];
  const rows = data as UnoRoomPlayerRecord[];
  const profMap = await fetchUnoProfilesMap(rows.map((r) => r.user_id));
  return rows.map((r) => ({
    ...r,
    card_count: Number(r.card_count || 0),
    score: Number(r.score || 0),
    profile: profMap.get(r.user_id) || null,
  }));
}

/**
 * Yalnızca oturum açmış oyuncunun KENDİ elini çeker (RLS user_id = auth.uid()).
 */
export async function fetchMyUnoHand(
  roomId: string,
  userId: string
): Promise<UnoMyHandRecord | null> {
  const { data, error } = await supabase
    .from('uno_player_hands')
    .select('*')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  return {
    room_id: String(row.room_id),
    user_id: String(row.user_id),
    cards: Array.isArray(row.cards) ? (row.cards as UnoCard[]) : [],
    drawn_card_id: typeof row.drawn_card_id === 'string' ? row.drawn_card_id : null,
    updated_at: String(row.updated_at || ''),
  };
}

export async function fetchUnoEvents(roomId: string, limit = 30): Promise<UnoEventRecord[]> {
  const { data, error } = await supabase
    .from('uno_events')
    .select('*')
    .eq('room_id', roomId)
    .order('seq', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as UnoEventRecord[]).reverse();
}

export interface MyUnoRoomSummary {
  room: UnoRoomRecord;
  myStatus: 'invited' | 'joined' | 'left';
  players: UnoRoomPlayerRecord[];
}

export async function fetchMyActiveUnoRooms(userId: string): Promise<MyUnoRoomSummary[]> {
  const { data: memberships, error: memErr } = await supabase
    .from('uno_room_players')
    .select('room_id, status')
    .eq('user_id', userId)
    .in('status', ['invited', 'joined'])
    .order('joined_at', { ascending: false })
    .limit(12);

  if (memErr || !memberships || memberships.length === 0) return [];
  const memRows = memberships as Array<{ room_id: string; status: 'invited' | 'joined' | 'left' }>;
  const roomIds = memRows.map((m) => m.room_id);

  const { data: roomsData, error: roomsErr } = await supabase
    .from('uno_rooms')
    .select('*')
    .in('id', roomIds)
    .in('status', ['waiting', 'playing', 'round_over'])
    .order('updated_at', { ascending: false });

  if (roomsErr || !roomsData || roomsData.length === 0) return [];

  const statusByRoom = new Map(memRows.map((m) => [m.room_id, m.status]));
  const rooms = (roomsData as Record<string, unknown>[]).map(normalizeRoom);

  const { data: allPlayers } = await supabase
    .from('uno_room_players')
    .select('*')
    .in(
      'room_id',
      rooms.map((r) => r.id)
    )
    .order('seat_index', { ascending: true });

  const playerRows = (allPlayers || []) as UnoRoomPlayerRecord[];
  const profMap = await fetchUnoProfilesMap(playerRows.map((p) => p.user_id));
  const playersByRoom = new Map<string, UnoRoomPlayerRecord[]>();

  for (const p of playerRows) {
    const list = playersByRoom.get(p.room_id) || [];
    list.push({ ...p, profile: profMap.get(p.user_id) || null });
    playersByRoom.set(p.room_id, list);
  }

  return rooms.map((room) => ({
    room,
    myStatus: statusByRoom.get(room.id) || 'joined',
    players: playersByRoom.get(room.id) || [],
  }));
}

export async function fetchUnoPlayerStats(userId: string): Promise<UnoPlayerStats | null> {
  const { data, error } = await supabase
    .from('uno_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as UnoPlayerStats;
}

export async function fetchUnoMatchHistory(
  userId: string,
  limit = 12
): Promise<UnoMatchHistoryItem[]> {
  const { data, error } = await supabase
    .from('uno_match_history')
    .select('*')
    .contains('player_ids', [userId])
    .order('played_at', { ascending: false })
    .limit(limit);
  if (error || !data || data.length === 0) return [];
  const rows = data as UnoMatchHistoryItem[];
  const winnerIds = rows.map((r) => r.winner_id || '').filter(Boolean);
  const profMap = await fetchUnoProfilesMap(winnerIds);
  return rows.map((r) => ({
    ...r,
    winner: r.winner_id ? profMap.get(r.winner_id) || null : null,
  }));
}

export interface UnoReactionPayload {
  senderId: string;
  emoji: string;
  label?: string;
  sentAt: number;
}

export interface UnoRoomSubscription {
  unsubscribe: () => void;
  sendReaction: (payload: Omit<UnoReactionPayload, 'sentAt'>) => void;
}

export function subscribeToUnoRoom(
  roomId: string,
  userId: string,
  handlers: {
    onRoomUpdated: (room: UnoRoomRecord) => void;
    onPlayersChanged: () => void;
    onMyHandUpdated: (hand: UnoMyHandRecord) => void;
    onEventInserted?: (ev: UnoEventRecord) => void;
    onConnectionStatus?: (connected: boolean) => void;
    onReaction?: (reaction: UnoReactionPayload) => void;
  }
): UnoRoomSubscription {
  const channel: RealtimeChannel = supabase.channel(`reka-uno-room-${roomId}`, {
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
        table: 'uno_rooms',
        filter: `id=eq.${roomId}`,
      },
      (payload) => {
        handlers.onRoomUpdated(normalizeRoom(payload.new as Record<string, unknown>));
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'uno_room_players',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        handlers.onPlayersChanged();
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'uno_player_hands',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (!row || String(row.room_id) !== roomId) return;
        handlers.onMyHandUpdated({
          room_id: String(row.room_id),
          user_id: String(row.user_id),
          cards: Array.isArray(row.cards) ? (row.cards as UnoCard[]) : [],
          drawn_card_id: typeof row.drawn_card_id === 'string' ? row.drawn_card_id : null,
          updated_at: String(row.updated_at || ''),
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'uno_events',
        filter: `room_id=eq.${roomId}`,
      },
      (payload) => {
        handlers.onEventInserted?.(payload.new as UnoEventRecord);
      }
    )
    .on('broadcast', { event: 'uno_reaction' }, (msg) => {
      const payload = msg.payload as Partial<UnoReactionPayload> | undefined;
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
        event: 'uno_reaction',
        payload: {
          ...payload,
          sentAt: Date.now(),
        },
      });
    },
  };
}

export interface IncomingUnoInviteInfo {
  room: UnoRoomRecord;
  host: UnoPlayerProfile | null;
}

export function subscribeToIncomingUnoInvites(
  userId: string,
  onInvite: (info: IncomingUnoInviteInfo) => void,
  onInviteDismissed?: (roomId: string) => void
): () => void {
  const channel = supabase
    .channel(`reka-uno-invites-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'uno_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'invited' || typeof rec.room_id !== 'string') return;
        const rid = rec.room_id;
        void fetchUnoRoom(rid)
          .then(async (room) => {
            if (!room || room.status !== 'waiting') return;
            const profs = await fetchUnoProfilesMap([room.host_id]);
            onInvite({ room, host: profs.get(room.host_id) || null });
          })
          .catch(() => {});
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'uno_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'invited' && typeof rec.room_id === 'string') {
          onInviteDismissed?.(rec.room_id);
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'uno_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.old as Record<string, unknown>;
        if (typeof rec.room_id === 'string') {
          onInviteDismissed?.(rec.room_id);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
