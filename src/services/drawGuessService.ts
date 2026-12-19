import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  DrawBroadcastPacket,
  DrawGuessDrawerSecretRecord,
  DrawGuessMessageRecord,
  DrawGuessOpenRoomItem,
  DrawGuessPlayerProfile,
  DrawGuessPlayerStats,
  DrawGuessRoomPlayerRecord,
  DrawGuessRoomRecord,
  DrawGuessRoomSettings,
} from '../games/drawguess/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';

export function formatDrawGuessErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('drawguess_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('schema cache') ||
      lower.includes('could not find'))
  ) {
    return 'Çiz ve Tahmin veritabanı kurulumu (073_reka_draw_guess.sql) henüz Supabase sunucusunda uygulanmamış. SQL Editor üzerinden migration dosyasını çalıştırıp tekrar dene.';
  }
  if (raw.includes('ROOM_NOT_FOUND')) return 'Oda bulunamadı. Oda kodunu kontrol edip tekrar dene.';
  if (raw.includes('ROOM_FULL')) return 'Bu oda dolu (maksimum oyuncu sayısına ulaşıldı).';
  if (raw.includes('ROOM_FINISHED')) return 'Bu odadaki oyun sona ermiş.';
  if (raw.includes('PRIVATE_ROOM_CODE_REQUIRED')) return 'Özel odaya yalnızca davet veya oda koduyla katılabilirsin.';
  if (raw.includes('NO_OPEN_ROOMS')) return 'Şu an boş açık oda bulunamadı. Hemen yeni bir oda oluşturabilirsin!';
  if (raw.includes('ONLY_HOST_CAN_START')) return 'Oyunu yalnızca oda sahibi başlatabilir.';
  if (raw.includes('NEED_AT_LEAST_TWO_PLAYERS')) return 'Oyunu başlatmak için odada en az 2 oyuncu olmalı.';
  if (raw.includes('NOT_CURRENT_DRAWER')) return 'Şu an çizim sırası sende değil.';
  if (raw.includes('FORBIDDEN')) return 'Bu odaya erişim yetkin yok.';
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Çiz ve Tahmin bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchProfilesMap(userIds: string[]): Promise<Map<string, DrawGuessPlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, DrawGuessPlayerProfile>();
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

function normalizeRoom(raw: Record<string, unknown>): DrawGuessRoomRecord {
  return {
    ...(raw as unknown as DrawGuessRoomRecord),
    is_public: raw.is_public !== false,
    max_players: Number(raw.max_players || 8),
    target_score: Number(raw.target_score || 120),
    draw_seconds: Number(raw.draw_seconds || 80),
    total_rounds: Number(raw.total_rounds || 3),
    version: Number(raw.version || 1),
    current_round: Number(raw.current_round || 0),
    turn_index: Number(raw.turn_index || 0),
    hint_count: Number(raw.hint_count || 0),
    category_ids: Array.isArray(raw.category_ids) ? (raw.category_ids as string[]) : ['genel'],
    used_words: Array.isArray(raw.used_words) ? (raw.used_words as string[]) : [],
  };
}

function normalizePlayer(
  raw: Record<string, unknown>,
  profile?: DrawGuessPlayerProfile | null
): DrawGuessRoomPlayerRecord {
  return {
    ...(raw as unknown as DrawGuessRoomPlayerRecord),
    seat_index: Number(raw.seat_index || 0),
    is_ready: Boolean(raw.is_ready),
    score: Number(raw.score || 0),
    has_guessed_current: Boolean(raw.has_guessed_current),
    current_turn_points: Number(raw.current_turn_points || 0),
    correct_guesses_total: Number(raw.correct_guesses_total || 0),
    draw_turns_completed: Number(raw.draw_turns_completed || 0),
    profile: profile ?? null,
  };
}

export async function createDrawGuessRoom(params: {
  settings: DrawGuessRoomSettings;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<DrawGuessRoomRecord> {
  const s = params.settings;
  const { data, error } = await supabase.rpc('drawguess_create_room', {
    p_max_players: s.maxPlayers,
    p_target_score: s.targetScore,
    p_is_public: s.isPublic,
    p_draw_seconds: s.drawSeconds,
    p_total_rounds: s.totalRounds,
    p_category_ids: s.categoryIds.length > 0 ? s.categoryIds : ['genel'],
    p_invite_user_ids: params.inviteUserIds?.length ? params.inviteUserIds : null,
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function listOpenDrawGuessRooms(limit = 16): Promise<DrawGuessOpenRoomItem[]> {
  const { data, error } = await supabase.rpc('drawguess_list_open_rooms', { p_limit: limit });
  if (error || !data) return [];
  const rows = data as Array<Record<string, unknown>>;
  const profs = await fetchProfilesMap(rows.map((r) => String(r.host_id || '')));
  return rows.map((r) => ({
    id: String(r.id),
    room_code: String(r.room_code),
    host_id: String(r.host_id),
    max_players: Number(r.max_players || 8),
    player_count: Number(r.player_count || 1),
    total_rounds: Number(r.total_rounds || 3),
    target_score: Number(r.target_score || 120),
    draw_seconds: Number(r.draw_seconds || 80),
    category_ids: Array.isArray(r.category_ids) ? (r.category_ids as string[]) : ['genel'],
    status: String(r.status || 'waiting') as DrawGuessOpenRoomItem['status'],
    phase: String(r.phase || 'lobby') as DrawGuessOpenRoomItem['phase'],
    created_at: String(r.created_at || ''),
    host: profs.get(String(r.host_id)) || null,
  }));
}

export async function joinDrawGuessRoom(params: {
  roomId?: string | null;
  roomCode?: string | null;
}): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ? params.roomCode.trim().toUpperCase() : null,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function joinRandomDrawGuessRoom(): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_join_random_room');
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function inviteDrawGuessPlayer(
  roomId: string,
  opponentId: string
): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_invite_player', {
    p_room_id: roomId,
    p_opponent_id: opponentId,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function declineDrawGuessInvite(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('drawguess_decline_invite', { p_room_id: roomId });
  if (error) throw new Error(error.message);
}

export async function setDrawGuessReady(
  roomId: string,
  ready: boolean
): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function startDrawGuessGame(roomId: string): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function chooseDrawGuessWordServer(
  roomId: string,
  word: string,
  categoryId: string
): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_choose_word', {
    p_room_id: roomId,
    p_word: word,
    p_category_id: categoryId,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function revealDrawGuessHintServer(roomId: string): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_reveal_hint', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function submitDrawGuessGuessServer(
  roomId: string,
  text: string,
  senderName: string
): Promise<{
  status: 'correct' | 'close' | 'wrong' | 'chat' | 'already_guessed' | 'blocked_spoiler' | 'empty';
  points?: number;
  message?: string;
}> {
  const { data, error } = await supabase.rpc('drawguess_submit_guess', {
    p_room_id: roomId,
    p_text: text,
    p_sender_name: senderName,
  });
  if (error) throw new Error(error.message);
  return data as {
    status: 'correct' | 'close' | 'wrong' | 'chat' | 'already_guessed' | 'blocked_spoiler' | 'empty';
    points?: number;
    message?: string;
  };
}

export async function finishDrawGuessTurnServer(
  roomId: string,
  force = false
): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_finish_turn', {
    p_room_id: roomId,
    p_force: force,
  });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function advanceDrawGuessTurnServer(roomId: string): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_advance_turn', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function restartDrawGuessMatchServer(roomId: string): Promise<DrawGuessRoomRecord> {
  const { data, error } = await supabase.rpc('drawguess_restart_match', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return normalizeRoom(data as Record<string, unknown>);
}

export async function sendDrawGuessHeartbeat(roomId: string): Promise<void> {
  await supabase.rpc('drawguess_heartbeat', { p_room_id: roomId });
}

export async function leaveDrawGuessRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('drawguess_leave_room', { p_room_id: roomId });
}

export interface DrawGuessRoomBundle {
  room: DrawGuessRoomRecord;
  players: DrawGuessRoomPlayerRecord[];
  messages: DrawGuessMessageRecord[];
  mySecret: DrawGuessDrawerSecretRecord | null;
}

export async function fetchDrawGuessRoom(roomId: string): Promise<DrawGuessRoomRecord | null> {
  const { data, error } = await supabase
    .from('drawguess_rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle();
  if (error || !data) return null;
  return normalizeRoom(data as Record<string, unknown>);
}

export async function fetchDrawGuessRoomBundle(
  roomId: string
): Promise<DrawGuessRoomBundle | null> {
  const [roomRes, playersRes, msgRes, secRes] = await Promise.all([
    supabase.from('drawguess_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('drawguess_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
    supabase
      .from('drawguess_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .limit(60),
    supabase.from('drawguess_drawer_secrets').select('*').eq('room_id', roomId).maybeSingle(),
  ]);

  if (roomRes.error || !roomRes.data) return null;
  const room = normalizeRoom(roomRes.data as Record<string, unknown>);
  const rawPls = (playersRes.data || []) as Record<string, unknown>[];
  const profs = await fetchProfilesMap(rawPls.map((p) => String(p.user_id || '')));
  const players = rawPls.map((p) =>
    normalizePlayer(p, profs.get(String(p.user_id || '')) || null)
  );
  const messages = ((msgRes.data || []) as DrawGuessMessageRecord[]).reverse();
  const mySecret = secRes.data ? (secRes.data as DrawGuessDrawerSecretRecord) : null;

  return { room, players, messages, mySecret };
}

export async function fetchDrawGuessPlayerStats(
  userId: string
): Promise<DrawGuessPlayerStats | null> {
  const { data, error } = await supabase
    .from('drawguess_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as DrawGuessPlayerStats;
}

export interface DrawGuessRoomSubscription {
  unsubscribe: () => void;
  sendDrawPacket: (packet: DrawBroadcastPacket) => void;
}

export function subscribeToDrawGuessRoom(
  roomId: string,
  handlers: {
    onRoomChanged: (room: DrawGuessRoomRecord) => void;
    onPlayersChanged: () => void;
    onMessageInserted: (msg: DrawGuessMessageRecord) => void;
    onDrawPacket: (packet: DrawBroadcastPacket) => void;
    onConnectionStatus?: (connected: boolean) => void;
  }
): DrawGuessRoomSubscription {
  const channel: RealtimeChannel = supabase.channel(`reka-drawguess-room-${roomId}`, {
    config: {
      broadcast: { self: false },
    },
  });

  channel
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'drawguess_rooms', filter: `id=eq.${roomId}` },
      (payload) => {
        handlers.onRoomChanged(normalizeRoom(payload.new as Record<string, unknown>));
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'drawguess_room_players',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        handlers.onPlayersChanged();
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'drawguess_messages',
        filter: `room_id=eq.${roomId}`,
      },
      (payload) => {
        handlers.onMessageInserted(payload.new as DrawGuessMessageRecord);
      }
    )
    .on('broadcast', { event: 'dg_draw' }, (msg) => {
      if (msg.payload) {
        handlers.onDrawPacket(msg.payload as DrawBroadcastPacket);
      }
    })
    .subscribe((status) => {
      handlers.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
    sendDrawPacket: (packet) => {
      void channel.send({
        type: 'broadcast',
        event: 'dg_draw',
        payload: packet,
      });
    },
  };
}

export interface IncomingDrawGuessInviteInfo {
  room: DrawGuessRoomRecord;
  host: DrawGuessPlayerProfile | null;
}

export function subscribeToIncomingDrawGuessInvites(
  userId: string,
  onInvite: (info: IncomingDrawGuessInviteInfo) => void,
  onInviteDismissed?: (roomId: string) => void
): () => void {
  const channel = supabase
    .channel(`reka-drawguess-invites-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'drawguess_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'invited' || typeof rec.room_id !== 'string') return;
        const rid = rec.room_id;
        void fetchDrawGuessRoom(rid)
          .then(async (room) => {
            if (!room || room.status === 'cancelled' || room.status === 'finished') return;
            const profs = await fetchProfilesMap([room.host_id]);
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
        table: 'drawguess_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'invited' && typeof rec.room_id === 'string') {
          onInviteDismissed?.(rec.room_id);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
