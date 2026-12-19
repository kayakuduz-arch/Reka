import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  LiarCafeChatMessage,
  LiarCafeEmoteId,
  LiarCafeEventRecord,
  LiarCafeMatchHistoryItem,
  LiarCafeMyHandRecord,
  LiarCafeOpenRoomItem,
  LiarCafePlayerProfile,
  LiarCafePlayerStats,
  LiarCafeRoomMode,
  LiarCafeRoomPlayerRecord,
  LiarCafeRoomRecord,
  LiarCard,
} from '../games/liarcafe/types';
import type { VampireVoiceSignalPayload } from '../games/vampire/vampireVoiceEngine';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

export function createLiarCafeActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `lc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatLiarCafeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('liarcafe_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('schema cache') ||
      lower.includes('could not find'))
  ) {
    return 'Yalancı Kahvehane veritabanı kurulumu (072_reka_liar_cafe_3d.sql) henüz Supabase sunucusunda uygulanmamış. SQL Editor üzerinden migration dosyasını çalıştırıp tekrar dene.';
  }
  if (raw.includes('NOT_YOUR_TURN')) return 'Şu an hamle sırası sende değil.';
  if (raw.includes('VERSION_CONFLICT')) return 'Masa durumu güncellendi, yeniden senkronize ediliyor...';
  if (raw.includes('INVALID_CARD_COUNT')) return 'En az 1, en fazla 3 kart seçebilirsin.';
  if (raw.includes('CARD_NOT_IN_HAND')) return 'Seçtiğin kartlardan biri elinde bulunamadı.';
  if (raw.includes('NOTHING_TO_CHALLENGE')) return 'Şu an sorgulanacak bir kart hamlesi yok.';
  if (raw.includes('NOT_PUNISHED_PLAYER')) return 'Bu bombadan kablo kesme sırası sende değil.';
  if (raw.includes('WIRE_ALREADY_CUT')) return 'Bu kablo daha önce kesildi, başka bir kablo seç.';
  if (raw.includes('ONLY_HOST_CAN_START')) return 'Oyunu yalnızca oda sahibi başlatabilir.';
  if (raw.includes('NEED_AT_LEAST_TWO_PLAYERS')) return 'Oyunu başlatmak için en az 2 oyuncu gerekli.';
  if (raw.includes('PLAYERS_NOT_READY')) return 'Başlamadan önce tüm katılan oyuncular Hazır olmalı.';
  if (raw.includes('ROOM_FULL')) return 'Bu Yalancı Kahvehane masası dolu (maks. 4 oyuncu).';
  if (raw.includes('ROOM_NOT_FOUND')) return 'Oda bulunamadı. Oda kodunu kontrol edip tekrar dene.';
  if (raw.includes('GAME_ALREADY_STARTED')) return 'Bu masada oyun zaten başlamış.';
  if (raw.includes('FORBIDDEN')) return 'Bu odaya erişim yetkin yok.';
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Yalancı Kahvehane bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchLiarCafeProfilesMap(
  userIds: string[]
): Promise<Map<string, LiarCafePlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, LiarCafePlayerProfile>();
  if (unique.length === 0) return map;

  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_path, avatar_url, avatar_frame')
    .in('id', unique);

  for (const row of (data || []) as Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_path?: string | null;
    avatar_url?: string | null;
    avatar_frame?: string | null;
  }>) {
    map.set(row.id, {
      id: row.id,
      username: row.username || 'reka',
      display_name: row.display_name || row.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(row) ?? null,
      avatar_frame: row.avatar_frame ?? null,
    });
  }
  return map;
}

function normalizeRoom(raw: Record<string, unknown>): LiarCafeRoomRecord {
  return {
    ...(raw as unknown as LiarCafeRoomRecord),
    max_players: Number(raw.max_players || 3),
    version: Number(raw.version || 1),
    round_number: Number(raw.round_number || 0),
    last_play_count: Number(raw.last_play_count || 0),
    table_pile_count: Number(raw.table_pile_count || 0),
    challenge_is_auto: Boolean(raw.challenge_is_auto),
    revealed_cards_json: Array.isArray(raw.revealed_cards_json)
      ? (raw.revealed_cards_json as LiarCard[])
      : null,
  };
}

function normalizePlayer(
  raw: Record<string, unknown>,
  profile?: LiarCafePlayerProfile | null
): LiarCafeRoomPlayerRecord {
  return {
    ...(raw as unknown as LiarCafeRoomPlayerRecord),
    seat_index: Number(raw.seat_index || 0),
    is_ready: Boolean(raw.is_ready),
    is_alive: raw.is_alive !== false,
    card_count: Number(raw.card_count || 0),
    bomb_wires_left: Number(raw.bomb_wires_left ?? 3),
    cut_wires: Array.isArray(raw.cut_wires)
      ? (raw.cut_wires as unknown[]).map((n) => Number(n))
      : [],
    bluffs_succeeded: Number(raw.bluffs_succeeded || 0),
    bluffs_caught: Number(raw.bluffs_caught || 0),
    challenges_won: Number(raw.challenges_won || 0),
    eliminated_order:
      raw.eliminated_order === null || raw.eliminated_order === undefined
        ? null
        : Number(raw.eliminated_order),
    profile: profile ?? null,
  };
}

export async function createLiarCafeRoom(params?: {
  mode?: LiarCafeRoomMode;
  maxPlayers?: number;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_create_room', {
    p_mode: params?.mode ?? 'private',
    p_max_players: Math.max(2, Math.min(4, params?.maxPlayers ?? 3)),
    p_invite_user_ids: params?.inviteUserIds?.length ? params.inviteUserIds : null,
    p_conversation_id: params?.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function inviteLiarCafePlayer(
  roomId: string,
  opponentId: string
): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_invite_player', {
    p_room_id: roomId,
    p_opponent_id: opponentId,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function listOpenLiarCafeRooms(limit = 12): Promise<LiarCafeOpenRoomItem[]> {
  const { data, error } = await supabase.rpc('liarcafe_list_open_rooms', { p_limit: limit });
  if (error || !data) return [];
  const rows = data as Array<{
    id: string;
    room_code: string;
    host_id: string;
    max_players: number;
    player_count: number;
    created_at: string;
  }>;
  const profs = await fetchLiarCafeProfilesMap(rows.map((r) => r.host_id));
  return rows.map((r) => ({
    ...r,
    max_players: Number(r.max_players || 3),
    player_count: Number(r.player_count || 1),
    host: profs.get(r.host_id) || null,
  }));
}

export async function joinLiarCafeRoom(params: {
  roomId?: string | null;
  roomCode?: string | null;
}): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ? params.roomCode.trim().toUpperCase() : null,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function declineLiarCafeInvite(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('liarcafe_decline_invite', { p_room_id: roomId });
  if (error) throw new Error(error.message);
}

export async function setLiarCafeReady(
  roomId: string,
  ready: boolean
): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function startLiarCafeGame(roomId: string): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function restartLiarCafeMatch(roomId: string): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_restart_match', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function playLiarCafeCardsServer(params: {
  roomId: string;
  cardIds: string[];
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{ room: LiarCafeRoomRecord; serverTimeMs: number }> {
  const { data, error } = await supabase.rpc('liarcafe_play_cards', {
    p_room_id: params.roomId,
    p_card_ids: params.cardIds,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createLiarCafeActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as { room: Record<string, unknown>; server_time_ms: number };
  return {
    room: normalizeRoom(payload.room),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function challengeLiarCafeServer(params: {
  roomId: string;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{ room: LiarCafeRoomRecord; serverTimeMs: number }> {
  const { data, error } = await supabase.rpc('liarcafe_challenge', {
    p_room_id: params.roomId,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createLiarCafeActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as { room: Record<string, unknown>; server_time_ms: number };
  return {
    room: normalizeRoom(payload.room),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function advanceLiarCafeAfterRevealServer(
  roomId: string
): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_advance_after_reveal', {
    p_room_id: roomId,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function cutLiarCafeWireServer(params: {
  roomId: string;
  wireIndex: 0 | 1 | 2;
  expectedVersion: number;
  clientActionId?: string;
}): Promise<{ room: LiarCafeRoomRecord; exploded: boolean; serverTimeMs: number }> {
  const { data, error } = await supabase.rpc('liarcafe_cut_wire', {
    p_room_id: params.roomId,
    p_wire_index: params.wireIndex,
    p_expected_version: params.expectedVersion,
    p_client_action_id: params.clientActionId || createLiarCafeActionId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    room: Record<string, unknown>;
    exploded: boolean;
    server_time_ms: number;
  };
  return {
    room: normalizeRoom(payload.room),
    exploded: Boolean(payload.exploded),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function advanceLiarCafeAfterBombServer(
  roomId: string
): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_advance_after_bomb', {
    p_room_id: roomId,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function claimLiarCafeTimeoutServer(roomId: string): Promise<LiarCafeRoomRecord> {
  const { data, error } = await supabase.rpc('liarcafe_claim_timeout', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function sendLiarCafeHeartbeat(roomId: string): Promise<number> {
  const t0 = performance.now();
  await supabase.rpc('liarcafe_heartbeat', { p_room_id: roomId });
  return Math.max(12, Math.round(performance.now() - t0));
}

export async function leaveLiarCafeRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('liarcafe_leave_room', { p_room_id: roomId });
}

export interface LiarCafeRoomBundle {
  room: LiarCafeRoomRecord;
  players: LiarCafeRoomPlayerRecord[];
  myHand: LiarCard[];
}

export async function fetchLiarCafeRoom(roomId: string): Promise<LiarCafeRoomRecord | null> {
  const { data, error } = await supabase
    .from('liarcafe_rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle();
  if (error || !data) return null;
  return normalizeRoom(data as Record<string, unknown>);
}

export async function fetchLiarCafeRoomBundle(
  roomId: string,
  myUserId: string
): Promise<LiarCafeRoomBundle | null> {
  const [roomRes, playersRes, handRes] = await Promise.all([
    supabase.from('liarcafe_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('liarcafe_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
    supabase
      .from('liarcafe_player_hands')
      .select('*')
      .eq('room_id', roomId)
      .eq('user_id', myUserId)
      .maybeSingle(),
  ]);

  if (roomRes.error || !roomRes.data) return null;
  const room = normalizeRoom(roomRes.data as Record<string, unknown>);
  const rawPlayers = (playersRes.data || []) as Record<string, unknown>[];
  const profMap = await fetchLiarCafeProfilesMap(
    rawPlayers.map((p) => String(p.user_id || ''))
  );
  const players = rawPlayers.map((p) =>
    normalizePlayer(p, profMap.get(String(p.user_id || '')) || null)
  );
  const myHand: LiarCard[] = Array.isArray(handRes.data?.cards)
    ? (handRes.data.cards as LiarCard[])
    : [];

  return { room, players, myHand };
}

export interface MyLiarCafeRoomSummary {
  room: LiarCafeRoomRecord;
  myStatus: 'invited' | 'joined' | 'left' | 'declined';
  players: LiarCafeRoomPlayerRecord[];
}

export async function fetchMyActiveLiarCafeRooms(
  userId: string
): Promise<MyLiarCafeRoomSummary[]> {
  const { data: memRows, error } = await supabase
    .from('liarcafe_room_players')
    .select('room_id, status')
    .eq('user_id', userId)
    .in('status', ['invited', 'joined'])
    .order('joined_at', { ascending: false })
    .limit(12);

  if (error || !memRows || memRows.length === 0) return [];
  const roomIds = memRows.map((m) => m.room_id as string);

  const { data: roomsData } = await supabase
    .from('liarcafe_rooms')
    .select('*')
    .in('id', roomIds)
    .in('status', ['waiting', 'playing'])
    .order('updated_at', { ascending: false });

  if (!roomsData || roomsData.length === 0) return [];

  const statusByRoom = new Map(
    memRows.map((m) => [m.room_id as string, m.status as MyLiarCafeRoomSummary['myStatus']])
  );
  const rooms = (roomsData as Record<string, unknown>[]).map(normalizeRoom);

  const { data: allPlayers } = await supabase
    .from('liarcafe_room_players')
    .select('*')
    .in(
      'room_id',
      rooms.map((r) => r.id)
    )
    .order('seat_index', { ascending: true });

  const rawPls = (allPlayers || []) as Record<string, unknown>[];
  const profMap = await fetchLiarCafeProfilesMap(rawPls.map((p) => String(p.user_id || '')));
  const playersByRoom = new Map<string, LiarCafeRoomPlayerRecord[]>();

  for (const raw of rawPls) {
    const rid = String(raw.room_id);
    const list = playersByRoom.get(rid) || [];
    list.push(normalizePlayer(raw, profMap.get(String(raw.user_id || '')) || null));
    playersByRoom.set(rid, list);
  }

  return rooms.map((room) => ({
    room,
    myStatus: statusByRoom.get(room.id) || 'joined',
    players: playersByRoom.get(room.id) || [],
  }));
}

export async function fetchLiarCafePlayerStats(
  userId: string
): Promise<LiarCafePlayerStats | null> {
  const { data, error } = await supabase
    .from('liarcafe_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as LiarCafePlayerStats;
}

export async function fetchLiarCafeMatchHistory(
  userId: string,
  limit = 12
): Promise<LiarCafeMatchHistoryItem[]> {
  const { data, error } = await supabase
    .from('liarcafe_match_history')
    .select('*')
    .contains('player_ids', [userId])
    .order('played_at', { ascending: false })
    .limit(limit);
  if (error || !data || data.length === 0) return [];
  const rows = data as LiarCafeMatchHistoryItem[];
  const profs = await fetchLiarCafeProfilesMap(rows.map((r) => r.winner_id || '').filter(Boolean));
  return rows.map((r) => ({
    ...r,
    winner: r.winner_id ? profs.get(r.winner_id) || null : null,
  }));
}

export interface LiarCafeEmoteBroadcast {
  senderId: string;
  emoteId: LiarCafeEmoteId;
  sentAt: number;
}

export interface LiarCafeVoiceStateBroadcast {
  senderId: string;
  micActive: boolean;
  speaking: boolean;
}

export interface LiarCafeRoomSubscription {
  unsubscribe: () => void;
  sendChat: (msg: Omit<LiarCafeChatMessage, 'id' | 'sentAt'>) => void;
  sendEmote: (senderId: string, emoteId: LiarCafeEmoteId) => void;
  sendVoiceState: (payload: LiarCafeVoiceStateBroadcast) => void;
  sendVoiceSignal: (sig: VampireVoiceSignalPayload) => void;
}

export function subscribeToLiarCafeRoom(
  roomId: string,
  userId: string,
  handlers: {
    onRoomUpdated: (room: LiarCafeRoomRecord) => void;
    onPlayersChanged: () => void;
    onMyHandUpdated: (hand: LiarCafeMyHandRecord) => void;
    onEventInserted?: (ev: LiarCafeEventRecord) => void;
    onConnectionStatus?: (connected: boolean) => void;
    onChat?: (msg: LiarCafeChatMessage) => void;
    onEmote?: (ev: LiarCafeEmoteBroadcast) => void;
    onVoiceState?: (ev: LiarCafeVoiceStateBroadcast) => void;
    onVoiceSignal?: (sig: VampireVoiceSignalPayload) => void;
  }
): LiarCafeRoomSubscription {
  const channel: RealtimeChannel = supabase.channel(`reka-liarcafe-room-${roomId}`, {
    config: {
      broadcast: { self: false },
    },
  });

  channel
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'liarcafe_rooms', filter: `id=eq.${roomId}` },
      (payload) => {
        handlers.onRoomUpdated(normalizeRoom(payload.new as Record<string, unknown>));
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'liarcafe_room_players',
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
        table: 'liarcafe_player_hands',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (!row || String(row.room_id) !== roomId) return;
        handlers.onMyHandUpdated({
          room_id: String(row.room_id),
          user_id: String(row.user_id),
          cards: Array.isArray(row.cards) ? (row.cards as LiarCard[]) : [],
          updated_at: String(row.updated_at || ''),
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'liarcafe_events',
        filter: `room_id=eq.${roomId}`,
      },
      (payload) => {
        handlers.onEventInserted?.(payload.new as LiarCafeEventRecord);
      }
    )
    .on('broadcast', { event: 'lc_chat' }, (msg) => {
      const p = msg.payload as Partial<LiarCafeChatMessage> | undefined;
      if (p && typeof p.senderId === 'string' && typeof p.text === 'string') {
        handlers.onChat?.({
          id: p.id || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: p.senderId,
          senderName: p.senderName || 'Oyuncu',
          text: p.text.slice(0, 140),
          sentAt: typeof p.sentAt === 'number' ? p.sentAt : Date.now(),
        });
      }
    })
    .on('broadcast', { event: 'lc_emote' }, (msg) => {
      const p = msg.payload as Partial<LiarCafeEmoteBroadcast> | undefined;
      if (p && typeof p.senderId === 'string' && typeof p.emoteId === 'string') {
        handlers.onEmote?.({
          senderId: p.senderId,
          emoteId: p.emoteId as LiarCafeEmoteId,
          sentAt: typeof p.sentAt === 'number' ? p.sentAt : Date.now(),
        });
      }
    })
    .on('broadcast', { event: 'lc_voice_state' }, (msg) => {
      const p = msg.payload as Partial<LiarCafeVoiceStateBroadcast> | undefined;
      if (p && typeof p.senderId === 'string') {
        handlers.onVoiceState?.({
          senderId: p.senderId,
          micActive: Boolean(p.micActive),
          speaking: Boolean(p.speaking),
        });
      }
    })
    .on('broadcast', { event: 'lc_voice_signal' }, (msg) => {
      const p = msg.payload as VampireVoiceSignalPayload | undefined;
      if (p && p.from && p.to && p.kind) {
        handlers.onVoiceSignal?.(p);
      }
    })
    .subscribe((status) => {
      handlers.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
    sendChat: (msg) => {
      void channel.send({
        type: 'broadcast',
        event: 'lc_chat',
        payload: {
          ...msg,
          id: `lc-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sentAt: Date.now(),
        },
      });
    },
    sendEmote: (senderId, emoteId) => {
      void channel.send({
        type: 'broadcast',
        event: 'lc_emote',
        payload: { senderId, emoteId, sentAt: Date.now() },
      });
    },
    sendVoiceState: (payload) => {
      void channel.send({
        type: 'broadcast',
        event: 'lc_voice_state',
        payload,
      });
    },
    sendVoiceSignal: (sig) => {
      void channel.send({
        type: 'broadcast',
        event: 'lc_voice_signal',
        payload: sig,
      });
    },
  };
}

export interface IncomingLiarCafeInviteInfo {
  room: LiarCafeRoomRecord;
  host: LiarCafePlayerProfile | null;
}

export function subscribeToIncomingLiarCafeInvites(
  userId: string,
  onInvite: (info: IncomingLiarCafeInviteInfo) => void,
  onInviteDismissed?: (roomId: string) => void
): () => void {
  const channel = supabase
    .channel(`reka-liarcafe-invites-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'liarcafe_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'invited' || typeof rec.room_id !== 'string') return;
        const rid = rec.room_id;
        void fetchLiarCafeRoom(rid)
          .then(async (room) => {
            if (!room || room.status !== 'waiting') return;
            const profs = await fetchLiarCafeProfilesMap([room.host_id]);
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
        table: 'liarcafe_room_players',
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
        table: 'liarcafe_room_players',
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
