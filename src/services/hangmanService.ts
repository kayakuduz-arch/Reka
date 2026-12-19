import { supabase } from './supabaseClient';
import { resolveAvatarUrl } from '../utils/socialUtils';
import type { HangmanTopicId } from '../games/hangman/topics';
import type {
  HangmanMatchHistoryItem,
  HangmanMyBoardRecord,
  HangmanOpenRoomItem,
  HangmanPlayerStats,
  HangmanProfileMini,
  HangmanReactionBroadcast,
  HangmanRoomMode,
  HangmanRoomPlayerRecord,
  HangmanRoomRecord,
} from '../games/hangman/types';

export interface MyHangmanRoomSummary {
  room: HangmanRoomRecord;
  myStatus: 'invited' | 'joined' | 'left';
  players: HangmanRoomPlayerRecord[];
}

export interface IncomingHangmanInviteInfo {
  room: HangmanRoomRecord;
  host?: HangmanProfileMini;
}

export interface HangmanGuessServerResponse {
  letter: string;
  is_hit: boolean;
  occurrences: number;
  board: HangmanMyBoardRecord;
  room: HangmanRoomRecord;
}

export function formatHangmanErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('hangman_') && (raw.includes('does not exist') || raw.includes('404') || raw.includes('Could not find'))) {
    return 'Çevrim içi Adam Asmaca 3D veritabanı (068_reka_hangman_3d.sql) henüz etkin değil. Şimdilik Bot Yarışı / Tek Kişilik modunda tüm 60.000 kelimeyle oynayabilirsin!';
  }
  if (raw.includes('ROOM_NOT_FOUND')) return 'Adam Asmaca odası bulunamadı.';
  if (raw.includes('ROOM_FULL')) return 'Oda kapasitesi dolu.';
  if (raw.includes('ROOM_ALREADY_STARTED')) return 'Bu yarış zaten başlamış veya bitmiş.';
  if (raw.includes('ONLY_HOST')) return 'Turu yalnızca oda kurucusu başlatabilir.';
  if (raw.includes('NEED_PLAYERS')) return 'Yarışı başlatmak için en az 2 oyuncu gerekli.';
  if (raw.includes('ELIMINATED')) return '5 kalp hakkın tükendi, bu turda elendin.';
  if (raw.includes('HINT_LIMIT')) return 'Bu turdaki ipucu hakkını doldurdun.';
  if (raw.includes('ALREADY_GUESSED')) return 'Bu harfi zaten denedin.';
  return raw || 'Bir hata oluştu, lütfen tekrar dene.';
}

async function fetchProfileMap(userIds: string[]): Promise<Map<string, HangmanProfileMini>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, HangmanProfileMini>();
  if (unique.length === 0) return map;

  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url')
    .in('id', unique);

  for (const row of data || []) {
    const p = row as { id: string; username: string; display_name: string; avatar_url: string | null };
    map.set(p.id, {
      id: p.id,
      username: p.username || 'oyuncu',
      display_name: p.display_name || p.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(p) ?? p.avatar_url ?? null,
    });
  }
  return map;
}

export async function createHangmanRoom(params: {
  mode: HangmanRoomMode;
  maxPlayers?: number;
  totalRounds?: 1 | 3 | 5;
  topicId?: HangmanTopicId | 'random';
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<HangmanRoomRecord> {
  const { data, error } = await supabase.rpc('hangman_create_room', {
    p_mode: params.mode,
    p_max_players: params.maxPlayers ?? 4,
    p_total_rounds: params.totalRounds ?? 3,
    p_topic_id: params.topicId ?? 'random',
    p_invite_user_ids: params.inviteUserIds ?? [],
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as HangmanRoomRecord;
}

export async function joinHangmanRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<HangmanRoomRecord> {
  const { data, error } = await supabase.rpc('hangman_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
  });
  if (error) throw new Error(error.message);
  return data as HangmanRoomRecord;
}

export async function declineHangmanInvite(roomId: string): Promise<void> {
  const { error } = await supabase.rpc('hangman_decline_invite', { p_room_id: roomId });
  if (error) throw new Error(error.message);
}

export async function setHangmanReady(roomId: string, ready: boolean): Promise<HangmanRoomRecord> {
  const { data, error } = await supabase.rpc('hangman_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as HangmanRoomRecord;
}

export async function startHangmanRoundServer(params: {
  roomId: string;
  activeTopicId: HangmanTopicId;
  secretWord: string;
}): Promise<HangmanRoomRecord> {
  const { data, error } = await supabase.rpc('hangman_start_round', {
    p_room_id: params.roomId,
    p_active_topic_id: params.activeTopicId,
    p_secret_word: params.secretWord,
  });
  if (error) throw new Error(error.message);
  return data as HangmanRoomRecord;
}

export async function guessHangmanLetterServer(params: {
  roomId: string;
  letter?: string;
  useHint?: boolean;
}): Promise<HangmanGuessServerResponse> {
  const { data, error } = await supabase.rpc('hangman_guess_letter', {
    p_room_id: params.roomId,
    p_letter: params.letter ?? null,
    p_use_hint: Boolean(params.useHint),
  });
  if (error) throw new Error(error.message);
  return data as HangmanGuessServerResponse;
}

export async function claimHangmanTimeoutServer(roomId: string): Promise<HangmanRoomRecord> {
  const { data, error } = await supabase.rpc('hangman_claim_timeout', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as HangmanRoomRecord;
}

export async function leaveHangmanRoom(roomId: string): Promise<HangmanRoomRecord | null> {
  const { data, error } = await supabase.rpc('hangman_leave_room', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return (data as HangmanRoomRecord) || null;
}

export async function sendHangmanHeartbeat(roomId: string): Promise<number> {
  const { data, error } = await supabase.rpc('hangman_heartbeat', { p_room_id: roomId });
  if (error) return Date.now();
  const parsed = Date.parse(String(data || ''));
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export async function fetchHangmanRoomBundle(
  roomId: string,
  userId: string
): Promise<{
  room: HangmanRoomRecord;
  players: HangmanRoomPlayerRecord[];
  myBoard: HangmanMyBoardRecord | null;
} | null> {
  const [roomRes, playersRes, boardRes] = await Promise.all([
    supabase.from('hangman_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('hangman_room_players')
      .select('*')
      .eq('room_id', roomId)
      .order('seat_index', { ascending: true }),
    supabase
      .from('hangman_player_boards')
      .select('*')
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (roomRes.error || !roomRes.data) return null;
  const rawPlayers = (playersRes.data || []) as HangmanRoomPlayerRecord[];
  const profMap = await fetchProfileMap(rawPlayers.map((p) => p.user_id));

  const players = rawPlayers.map((p) => ({
    ...p,
    profile: profMap.get(p.user_id),
  }));

  return {
    room: roomRes.data as HangmanRoomRecord,
    players,
    myBoard: (boardRes.data as HangmanMyBoardRecord | null) ?? null,
  };
}

export async function fetchMyActiveHangmanRooms(userId: string): Promise<MyHangmanRoomSummary[]> {
  try {
    const { data: myRows, error } = await supabase
      .from('hangman_room_players')
      .select('room_id, status')
      .eq('user_id', userId)
      .in('status', ['invited', 'joined'])
      .order('joined_at', { ascending: false })
      .limit(15);

    if (error || !myRows || myRows.length === 0) return [];
    const roomIds = myRows.map((r) => (r as { room_id: string }).room_id);

    const [roomsRes, allPlayersRes] = await Promise.all([
      supabase
        .from('hangman_rooms')
        .select('*')
        .in('id', roomIds)
        .in('status', ['waiting', 'playing', 'round_over'])
        .order('updated_at', { ascending: false }),
      supabase
        .from('hangman_room_players')
        .select('*')
        .in('room_id', roomIds)
        .order('seat_index', { ascending: true }),
    ]);

    const rooms = (roomsRes.data || []) as HangmanRoomRecord[];
    const allPlayers = (allPlayersRes.data || []) as HangmanRoomPlayerRecord[];
    const profMap = await fetchProfileMap(allPlayers.map((p) => p.user_id));
    const statusMap = new Map<string, 'invited' | 'joined' | 'left'>();
    for (const r of myRows) {
      const row = r as { room_id: string; status: 'invited' | 'joined' | 'left' };
      statusMap.set(row.room_id, row.status);
    }

    return rooms.map((room) => ({
      room,
      myStatus: statusMap.get(room.id) || 'joined',
      players: allPlayers
        .filter((p) => p.room_id === room.id)
        .map((p) => ({ ...p, profile: profMap.get(p.user_id) })),
    }));
  } catch {
    return [];
  }
}

export async function listOpenHangmanRooms(limit = 10): Promise<HangmanOpenRoomItem[]> {
  try {
    const { data, error } = await supabase.rpc('hangman_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<HangmanOpenRoomItem, 'host'>>;
    const profMap = await fetchProfileMap(rows.map((r) => r.host_id));
    return rows.map((r) => ({
      ...r,
      player_count: Number(r.player_count || 1),
      host: profMap.get(r.host_id),
    }));
  } catch {
    return [];
  }
}

export async function fetchHangmanPlayerStats(userId: string): Promise<HangmanPlayerStats | null> {
  try {
    const { data, error } = await supabase
      .from('hangman_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as HangmanPlayerStats;
  } catch {
    return null;
  }
}

export async function fetchHangmanMatchHistory(
  userId: string,
  limit = 12
): Promise<HangmanMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('hangman_match_history')
      .select('*')
      .contains('player_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    const rows = data as HangmanMatchHistoryItem[];
    const profMap = await fetchProfileMap(rows.map((r) => r.winner_id || '').filter(Boolean));
    return rows.map((r) => ({
      ...r,
      winner: r.winner_id ? profMap.get(r.winner_id) : undefined,
    }));
  } catch {
    return [];
  }
}

export interface HangmanRealtimeSubscription {
  sendReaction: (rx: HangmanReactionBroadcast) => void;
  unsubscribe: () => void;
}

export function subscribeToHangmanRoom(
  roomId: string,
  userId: string,
  callbacks: {
    onConnectionStatus?: (connected: boolean) => void;
    onRoomOrPlayersChanged?: () => void;
    onMyBoardChanged?: (board: HangmanMyBoardRecord) => void;
    onReaction?: (rx: HangmanReactionBroadcast) => void;
  }
): HangmanRealtimeSubscription {
  const channel = supabase.channel(`hangman_room_${roomId}`, {
    config: { broadcast: { self: false } },
  });

  channel
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'hangman_rooms', filter: `id=eq.${roomId}` },
      () => {
        callbacks.onRoomOrPlayersChanged?.();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'hangman_room_players', filter: `room_id=eq.${roomId}` },
      () => {
        callbacks.onRoomOrPlayersChanged?.();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'hangman_player_boards', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const rec = payload.new as HangmanMyBoardRecord | undefined;
        if (rec && rec.user_id === userId) {
          callbacks.onMyBoardChanged?.(rec);
        }
      }
    )
    .on('broadcast', { event: 'hm_reaction' }, (msg) => {
      const rx = msg.payload as HangmanReactionBroadcast | undefined;
      if (rx && rx.senderId && rx.emoji) {
        callbacks.onReaction?.(rx);
      }
    })
    .subscribe((status) => {
      callbacks.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    sendReaction: (rx) => {
      void channel.send({
        type: 'broadcast',
        event: 'hm_reaction',
        payload: rx,
      });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}

export function subscribeToIncomingHangmanInvites(
  userId: string,
  onInvite: (info: IncomingHangmanInviteInfo) => void,
  onDismiss?: (roomId: string) => void
): () => void {
  const channel = supabase
    .channel(`hangman_invites_${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'hangman_room_players',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const nextRow = payload.new as { room_id?: string; status?: string } | undefined;
        const oldRow = payload.old as { room_id?: string } | undefined;
        if (payload.eventType === 'DELETE' && oldRow?.room_id) {
          onDismiss?.(oldRow.room_id);
          return;
        }
        if (nextRow?.room_id && nextRow.status === 'invited') {
          void supabase
            .from('hangman_rooms')
            .select('*')
            .eq('id', nextRow.room_id)
            .eq('status', 'waiting')
            .maybeSingle()
            .then(async ({ data }) => {
              if (!data) return;
              const room = data as HangmanRoomRecord;
              const profMap = await fetchProfileMap([room.host_id]);
              onInvite({ room, host: profMap.get(room.host_id) });
            });
        } else if (nextRow?.room_id && nextRow.status !== 'invited') {
          onDismiss?.(nextRow.room_id);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
