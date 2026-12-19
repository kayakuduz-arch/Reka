import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import type {
  ChessChatBubbleEvent,
  ChessMatchHistoryItem,
  ChessMatchRecord,
  ChessMoveRecord,
  ChessPlayerProfile,
  ChessPlayerStats,
  ChessPromotionPiece,
  ChessTimeControlSeconds,
} from '../games/chess/types';
import { resolveAvatarUrl } from '../utils/socialUtils';

export function createChessClientMoveId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatChessErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('chess_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') || lower.includes('schema cache') || lower.includes('could not find'))
  ) {
    return '3D Satranç veritabanı kurulumu (065_reka_chess_3d.sql) henüz uygulanmamış. Supabase SQL Editor üzerinden migration dosyasını çalıştırabilirsin; bu sırada Serbest Tahta / Antrenman modunda oynayabilirsin.';
  }
  if (raw.includes('NOT_YOUR_TURN')) return 'Şu an hamle sırası sende değil.';
  if (raw.includes('DUPLICATE_MOVE')) return 'Bu hamle zaten kaydedildi.';
  if (raw.includes('LEAVES_KING_IN_CHECK')) {
    return 'Bu hamle şahını tehdit altında bırakıyor. Yalnızca şahı koruyan yasal bir hamle yapabilirsin.';
  }
  if (raw.includes('CASTLE_THROUGH_CHECK') || raw.includes('CASTLE_IN_CHECK')) {
    return 'Şah altındayken veya tehdit altındaki kareden geçerek rok yapılamaz.';
  }
  if (raw.includes('ILLEGAL_MOVE')) {
    return 'Geçersiz hamle. Taş yalnızca kurallara uygun yasal karelere gidebilir.';
  }
  if (raw.includes('INVITE_NOT_PENDING')) return 'Bu satranç daveti artık aktif değil.';
  if (raw.includes('RECONNECT_WINDOW_ACTIVE')) {
    return 'Rakibin yeniden bağlanabilmesi için 45 saniyelik bekleme süresi henüz dolmadı.';
  }
  if (raw.includes('INVALID_OPPONENT')) return 'Kendine satranç daveti gönderemezsin.';
  if (raw.includes('NO_DRAW_OFFER_FROM_OPPONENT')) return 'Rakibin aktif bir beraberlik teklifi bulunmuyor.';
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı şu an zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Satranç bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchChessProfilesMap(userIds: string[]): Promise<Map<string, ChessPlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, ChessPlayerProfile>();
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

async function enrichChessMatches(rows: Record<string, unknown>[]): Promise<ChessMatchRecord[]> {
  if (rows.length === 0) return [];
  const ids: string[] = [];
  for (const r of rows) {
    if (typeof r.white_player_id === 'string') ids.push(r.white_player_id);
    if (typeof r.black_player_id === 'string') ids.push(r.black_player_id);
  }
  const profMap = await fetchChessProfilesMap(ids);

  return rows.map((r) => ({
    ...(r as unknown as ChessMatchRecord),
    white_player: profMap.get(String(r.white_player_id)) || null,
    black_player: profMap.get(String(r.black_player_id)) || null,
  }));
}

export async function createChessInvite(params: {
  opponentId: string;
  timeControlSeconds: ChessTimeControlSeconds;
  conversationId?: string | null;
  isPublic?: boolean;
}): Promise<ChessMatchRecord> {
  const { data, error } = await supabase.rpc('chess_create_invite', {
    p_opponent_id: params.opponentId,
    p_time_control_seconds: params.timeControlSeconds,
    p_conversation_id: params.conversationId ?? null,
    p_is_public: params.isPublic ?? true,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichChessMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function respondChessInvite(
  matchId: string,
  action: 'accept' | 'decline' | 'cancel'
): Promise<ChessMatchRecord> {
  const { data, error } = await supabase.rpc('chess_respond_invite', {
    p_match_id: matchId,
    p_action: action,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichChessMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function findOrCreateQuickChessMatch(
  timeControlSeconds: Exclude<ChessTimeControlSeconds, 0>
): Promise<{ matched: boolean; match?: ChessMatchRecord }> {
  const { data, error } = await supabase.rpc('chess_find_or_create_quick_match', {
    p_time_control_seconds: timeControlSeconds,
  });
  if (error) throw new Error(error.message);
  const res = data as { matched: boolean; match?: Record<string, unknown> };
  if (res.matched && res.match) {
    const enriched = await enrichChessMatches([res.match]);
    return { matched: true, match: enriched[0] };
  }
  return { matched: false };
}

export async function cancelQuickChessMatch(): Promise<void> {
  await supabase.rpc('chess_cancel_quick_match');
}

export async function fetchChessMatch(matchId: string): Promise<ChessMatchRecord | null> {
  const { data, error } = await supabase
    .from('chess_matches')
    .select('*')
    .eq('id', matchId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const enriched = await enrichChessMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function fetchChessMoves(matchId: string): Promise<ChessMoveRecord[]> {
  const { data, error } = await supabase
    .from('chess_moves')
    .select('*')
    .eq('match_id', matchId)
    .order('ply', { ascending: true });
  if (error || !data) return [];
  return data as ChessMoveRecord[];
}

export async function makeChessMoveServer(params: {
  matchId: string;
  fromSquare: string;
  toSquare: string;
  promotion?: ChessPromotionPiece | null;
  clientMoveId?: string;
}): Promise<{
  match: ChessMatchRecord;
  move?: ChessMoveRecord;
  serverTimeMs: number;
  timeout?: boolean;
}> {
  const { data, error } = await supabase.rpc('chess_make_move', {
    p_match_id: params.matchId,
    p_from_square: params.fromSquare,
    p_to_square: params.toSquare,
    p_promotion: params.promotion ?? null,
    p_client_move_id: params.clientMoveId || createChessClientMoveId(),
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    match: Record<string, unknown>;
    move?: ChessMoveRecord;
    server_time_ms: number;
    timeout?: boolean;
  };
  const enriched = await enrichChessMatches([payload.match]);
  return {
    match: enriched[0],
    move: payload.move,
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
    timeout: payload.timeout,
  };
}

export async function checkChessTimeoutServer(matchId: string): Promise<{
  match: ChessMatchRecord;
  timedOut: boolean;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('chess_check_timeout', {
    p_match_id: matchId,
  });
  if (error) throw new Error(error.message);
  const payload = data as {
    match: Record<string, unknown>;
    timed_out: boolean;
    server_time_ms: number;
  };
  const enriched = await enrichChessMatches([payload.match]);
  return {
    match: enriched[0],
    timedOut: Boolean(payload.timed_out),
    serverTimeMs: Number(payload.server_time_ms || Date.now()),
  };
}

export async function offerOrRespondChessDraw(
  matchId: string,
  action: 'offer' | 'accept' | 'decline'
): Promise<ChessMatchRecord> {
  const { data, error } = await supabase.rpc('chess_offer_or_respond_draw', {
    p_match_id: matchId,
    p_action: action,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichChessMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function resignOrClaimChessDisconnect(
  matchId: string,
  claimDisconnect = false
): Promise<ChessMatchRecord> {
  const { data, error } = await supabase.rpc('chess_resign_or_claim_disconnect', {
    p_match_id: matchId,
    p_claim_disconnect: claimDisconnect,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichChessMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function requestChessRematch(matchId: string): Promise<ChessMatchRecord> {
  const { data, error } = await supabase.rpc('chess_request_rematch', {
    p_match_id: matchId,
  });
  if (error) throw new Error(error.message);
  const enriched = await enrichChessMatches([data as Record<string, unknown>]);
  return enriched[0];
}

export async function sendChessHeartbeat(matchId: string): Promise<number> {
  const { data, error } = await supabase.rpc('chess_heartbeat', { p_match_id: matchId });
  if (error || !data) return Date.now();
  return Number(data);
}

export async function fetchMyActiveChessMatches(userId: string): Promise<ChessMatchRecord[]> {
  const { data, error } = await supabase
    .from('chess_matches')
    .select('*')
    .or(`white_player_id.eq.${userId},black_player_id.eq.${userId}`)
    .in('status', ['pending', 'active'])
    .order('updated_at', { ascending: false })
    .limit(12);
  if (error || !data) return [];
  return enrichChessMatches(data as Record<string, unknown>[]);
}

export async function fetchPublicLiveChessMatches(limit = 10): Promise<ChessMatchRecord[]> {
  const { data, error } = await supabase
    .from('chess_matches')
    .select('*')
    .eq('status', 'active')
    .eq('is_public', true)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return enrichChessMatches(data as Record<string, unknown>[]);
}

export async function fetchChessPlayerStats(userId: string): Promise<ChessPlayerStats | null> {
  const { data, error } = await supabase
    .from('chess_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as ChessPlayerStats;
}

export async function fetchChessMatchHistory(
  userId: string,
  limit = 15
): Promise<ChessMatchHistoryItem[]> {
  const { data, error } = await supabase
    .from('chess_match_history')
    .select('*')
    .or(`white_player_id.eq.${userId},black_player_id.eq.${userId}`)
    .order('played_at', { ascending: false })
    .limit(limit);
  if (error || !data || data.length === 0) return [];
  const rows = data as ChessMatchHistoryItem[];
  const oppIds = rows.map((r) =>
    r.white_player_id === userId ? r.black_player_id : r.white_player_id
  );
  const profMap = await fetchChessProfilesMap(oppIds);
  return rows.map((r) => {
    const oppId = r.white_player_id === userId ? r.black_player_id : r.white_player_id;
    return {
      ...r,
      opponent: profMap.get(oppId) || null,
    };
  });
}

export interface ChessMatchSubscription {
  sendChatEvent: (ev: ChessChatBubbleEvent) => void;
  unsubscribe: () => void;
}

export function subscribeToChessMatch(
  matchId: string,
  handlers: {
    onMatchUpdated: (match: ChessMatchRecord) => void;
    onMoveInserted: (move: ChessMoveRecord) => void;
    onChatEvent: (ev: ChessChatBubbleEvent) => void;
    onConnectionStatus?: (connected: boolean) => void;
  }
): ChessMatchSubscription {
  const channel: RealtimeChannel = supabase.channel(`reka-chess-match-${matchId}`, {
    config: { broadcast: { self: false } },
  });

  channel
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'chess_matches',
        filter: `id=eq.${matchId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        void enrichChessMatches([rec]).then((list) => {
          if (list[0]) handlers.onMatchUpdated(list[0]);
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chess_moves',
        filter: `match_id=eq.${matchId}`,
      },
      (payload) => {
        handlers.onMoveInserted(payload.new as ChessMoveRecord);
      }
    )
    .on('broadcast', { event: 'chess_chat' }, (msg) => {
      if (msg.payload) {
        handlers.onChatEvent(msg.payload as ChessChatBubbleEvent);
      }
    })
    .subscribe((status) => {
      handlers.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    sendChatEvent: (ev) => {
      void channel.send({
        type: 'broadcast',
        event: 'chess_chat',
        payload: ev,
      });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}

export function subscribeToIncomingChessInvites(
  userId: string,
  onInviteOrQuickMatch: (match: ChessMatchRecord) => void,
  onMatchChanged?: (match: ChessMatchRecord) => void
): () => void {
  const channel = supabase
    .channel(`reka-chess-invites-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chess_matches',
        filter: `black_player_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'pending') return;
        void enrichChessMatches([rec]).then((list) => {
          if (list[0]) onInviteOrQuickMatch(list[0]);
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chess_matches',
        filter: `white_player_id=eq.${userId}`,
      },
      (payload) => {
        // Hızlı maç kuyruğundayken rakip bulunup active maç oluşturulduğunda anında yakala
        const rec = payload.new as Record<string, unknown>;
        if (rec.mode === 'quick' && rec.status === 'active') {
          void enrichChessMatches([rec]).then((list) => {
            if (list[0]) onInviteOrQuickMatch(list[0]);
          });
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'chess_matches',
        filter: `black_player_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        void enrichChessMatches([rec]).then((list) => {
          if (list[0]) onMatchChanged?.(list[0]);
        });
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
