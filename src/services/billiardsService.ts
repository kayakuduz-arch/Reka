import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import { createInitialRack } from '../games/billiards/physicsEngine';
import type {
  BilliardsBallGroup,
  BilliardsBallState,
  BilliardsMatchHistoryItem,
  BilliardsMatchRecord,
  BilliardsPlayerProfile,
  BilliardsPlayerStats,
  BilliardsShotInput,
  BilliardsShotRecord,
  BilliardsWinReason,
} from '../games/billiards/types';
import { resolveAvatarUrl } from '../utils/socialUtils';

/**
 * İstemci kimliği (her cihaz/oturum için benzersiz; atış doğrulama ve hile kaydı için saklanır).
 */
const BILLIARDS_CLIENT_ID_KEY = 'reka_billiards_client_id_v1';

export function getBilliardsClientId(): string {
  try {
    const existing = window.localStorage.getItem(BILLIARDS_CLIENT_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const fresh = `reka-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    window.localStorage.setItem(BILLIARDS_CLIENT_ID_KEY, fresh);
    return fresh;
  } catch {
    return `reka-ephemeral-${Date.now().toString(36)}`;
  }
}

export function createClientShotId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `shot-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * MİMARİ ADAPTÖR ARAYÜZÜ:
 * Şu an Supabase RPC + Realtime (Postgres Changes + Broadcast) ile çalışır.
 * İleride özel bir gerçek-zamanlı oyun sunucusuna (Colyseus / Node WebSocket / Nakama)
 * taşındığında yalnızca bu arayüzün yeni bir uygulaması bağlanır; 3D sahne, fizik ve
 * kurallar sıfır değişiklikle çalışmaya devam eder.
 */
export interface BilliardsAimBroadcastPayload {
  userId: string;
  angle: number;
  pullPower: number;
  spinX: number;
  spinY: number;
  calledPocket: number | null;
  cueX?: number;
  cueZ?: number;
}

export interface BilliardsResolveShotPayload {
  matchId: string;
  shotId: string;
  resultBalls: BilliardsBallState[];
  pocketedBalls: number[];
  firstContactBallId: number | null;
  isFoul: boolean;
  foulReason: string | null;
  nextTurnUserId: string;
  ballInHand: boolean;
  tableOpen: boolean;
  player1Group: BilliardsBallGroup | null;
  player2Group: BilliardsBallGroup | null;
  player1Score: number;
  player2Score: number;
  winnerId: string | null;
  winReason: BilliardsWinReason | null;
}

export interface BilliardsTransportAdapter {
  createInvite(opponentId: string, conversationId?: string | null): Promise<BilliardsMatchRecord>;
  respondInvite(matchId: string, action: 'accept' | 'decline'): Promise<BilliardsMatchRecord>;
  cancelInvite(matchId: string): Promise<void>;
  fetchMatch(matchId: string): Promise<BilliardsMatchRecord | null>;
  submitShot(matchId: string, input: BilliardsShotInput): Promise<BilliardsShotRecord>;
  resolveShot(payload: BilliardsResolveShotPayload): Promise<BilliardsMatchRecord>;
  sendHeartbeat(matchId: string): Promise<void>;
  surrenderMatch(matchId: string, claimOpponentDisconnect?: boolean): Promise<BilliardsMatchRecord>;
  requestRematch(matchId: string): Promise<BilliardsMatchRecord>;
}

export function formatBilliardsErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('billiards_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') || lower.includes('schema cache') || lower.includes('could not find'))
  ) {
    return '3D Bilardo veritabanı kurulumu (064_reka_billiards_3d.sql) henüz uygulanmamış. Supabase SQL Editor üzerinden migration dosyasını çalıştırabilirsin; bu sırada Serbest Antrenman modunda oynayabilirsin.';
  }
  if (raw.includes('NOT_YOUR_TURN')) return 'Şu an atış sırası sende değil.';
  if (raw.includes('BALLS_IN_MOTION')) return 'Toplar tamamen durmadan yeni atış yapamazsın.';
  if (raw.includes('DUPLICATE_SHOT')) return 'Bu atış zaten işlendi.';
  if (raw.includes('INVALID_POWER')) return 'Vuruş gücü geçerli sınırların dışında.';
  if (raw.includes('INVALID_SPIN')) return 'Falso değeri geçersiz.';
  if (raw.includes('INVITE_NOT_PENDING')) return 'Bu bilardo daveti artık aktif değil.';
  if (raw.includes('RECONNECT_WINDOW_ACTIVE')) {
    return 'Rakibin yeniden bağlanabilmesi için 45 saniyelik bekleme süresi henüz dolmadı.';
  }
  if (raw.includes('INVALID_OPPONENT')) return 'Kendine bilardo daveti gönderemezsin.';
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Bilardo bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchProfilesMap(userIds: string[]): Promise<Map<string, BilliardsPlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, BilliardsPlayerProfile>();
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

function hydrateMatchBalls(raw: unknown): BilliardsBallState[] {
  if (Array.isArray(raw) && raw.length === 16) {
    return raw as BilliardsBallState[];
  }
  return createInitialRack();
}

async function enrichMatches(rows: Record<string, unknown>[]): Promise<BilliardsMatchRecord[]> {
  if (rows.length === 0) return [];
  const ids: string[] = [];
  for (const r of rows) {
    if (typeof r.player1_id === 'string') ids.push(r.player1_id);
    if (typeof r.player2_id === 'string') ids.push(r.player2_id);
  }
  const profMap = await fetchProfilesMap(ids);

  return rows.map((r) => ({
    ...(r as unknown as BilliardsMatchRecord),
    balls_json: hydrateMatchBalls(r.balls_json),
    player1: profMap.get(String(r.player1_id)) || null,
    player2: profMap.get(String(r.player2_id)) || null,
  }));
}

export const supabaseBilliardsTransport: BilliardsTransportAdapter = {
  async createInvite(opponentId, conversationId = null) {
    const initialBalls = createInitialRack();
    const { data, error } = await supabase.rpc('billiards_create_invite', {
      p_opponent_id: opponentId,
      p_conversation_id: conversationId,
      p_initial_balls: initialBalls,
    });
    if (error) throw new Error(error.message);
    const enriched = await enrichMatches([data as Record<string, unknown>]);
    return enriched[0];
  },

  async respondInvite(matchId, action) {
    const { data, error } = await supabase.rpc('billiards_respond_invite', {
      p_match_id: matchId,
      p_action: action,
    });
    if (error) throw new Error(error.message);
    const enriched = await enrichMatches([data as Record<string, unknown>]);
    return enriched[0];
  },

  async cancelInvite(matchId) {
    const { error } = await supabase.rpc('billiards_cancel_invite', {
      p_match_id: matchId,
    });
    if (error) throw new Error(error.message);
  },

  async fetchMatch(matchId) {
    const { data, error } = await supabase
      .from('billiards_matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const enriched = await enrichMatches([data as Record<string, unknown>]);
    return enriched[0];
  },

  async submitShot(matchId, input) {
    const { data, error } = await supabase.rpc('billiards_submit_shot', {
      p_match_id: matchId,
      p_client_shot_id: input.clientShotId,
      p_client_id: input.clientId,
      p_angle: input.angle,
      p_power: input.power,
      p_spin_x: input.spinX,
      p_spin_y: input.spinY,
      p_called_pocket: input.calledPocket,
      p_cue_x: input.cueBallX ?? null,
      p_cue_z: input.cueBallZ ?? null,
      p_client_fired_at: input.firedAt,
    });
    if (error) throw new Error(error.message);
    return data as BilliardsShotRecord;
  },

  async resolveShot(payload) {
    const { data, error } = await supabase.rpc('billiards_resolve_shot', {
      p_match_id: payload.matchId,
      p_shot_id: payload.shotId,
      p_result_balls: payload.resultBalls,
      p_pocketed_balls: payload.pocketedBalls,
      p_first_contact_ball_id: payload.firstContactBallId,
      p_is_foul: payload.isFoul,
      p_foul_reason: payload.foulReason,
      p_next_turn_user_id: payload.nextTurnUserId,
      p_ball_in_hand: payload.ballInHand,
      p_table_open: payload.tableOpen,
      p_player1_group: payload.player1Group,
      p_player2_group: payload.player2Group,
      p_player1_score: payload.player1Score,
      p_player2_score: payload.player2Score,
      p_winner_id: payload.winnerId,
      p_win_reason: payload.winReason,
    });
    if (error) throw new Error(error.message);
    const enriched = await enrichMatches([data as Record<string, unknown>]);
    return enriched[0];
  },

  async sendHeartbeat(matchId) {
    await supabase.rpc('billiards_heartbeat', { p_match_id: matchId });
  },

  async surrenderMatch(matchId, claimOpponentDisconnect = false) {
    const { data, error } = await supabase.rpc('billiards_surrender', {
      p_match_id: matchId,
      p_claim_opponent_disconnect: claimOpponentDisconnect,
    });
    if (error) throw new Error(error.message);
    const enriched = await enrichMatches([data as Record<string, unknown>]);
    return enriched[0];
  },

  async requestRematch(matchId) {
    const { data, error } = await supabase.rpc('billiards_request_rematch', {
      p_match_id: matchId,
      p_initial_balls: createInitialRack(),
    });
    if (error) throw new Error(error.message);
    const enriched = await enrichMatches([data as Record<string, unknown>]);
    return enriched[0];
  },
};

export async function fetchMyPendingAndActiveMatches(
  userId: string
): Promise<BilliardsMatchRecord[]> {
  const { data, error } = await supabase
    .from('billiards_matches')
    .select('*')
    .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
    .in('status', ['pending', 'active'])
    .order('updated_at', { ascending: false })
    .limit(12);

  if (error) return [];
  return enrichMatches((data || []) as Record<string, unknown>[]);
}

export async function fetchBilliardsPlayerStats(
  userId: string
): Promise<BilliardsPlayerStats | null> {
  const { data, error } = await supabase
    .from('billiards_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as BilliardsPlayerStats;
}

export async function fetchBilliardsMatchHistory(
  userId: string,
  limit = 15
): Promise<BilliardsMatchHistoryItem[]> {
  const { data, error } = await supabase
    .from('billiards_match_history')
    .select('*')
    .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
    .order('played_at', { ascending: false })
    .limit(limit);

  if (error || !data || data.length === 0) return [];
  const rows = data as BilliardsMatchHistoryItem[];
  const oppIds = rows.map((r) => (r.player1_id === userId ? r.player2_id : r.player1_id));
  const profMap = await fetchProfilesMap(oppIds);

  return rows.map((r) => {
    const oppId = r.player1_id === userId ? r.player2_id : r.player1_id;
    return {
      ...r,
      opponent: profMap.get(oppId) || null,
    };
  });
}

export async function fetchLatestUnresolvedShot(
  matchId: string
): Promise<BilliardsShotRecord | null> {
  const { data, error } = await supabase
    .from('billiards_shots')
    .select('*')
    .eq('match_id', matchId)
    .eq('status', 'fired')
    .order('turn_number', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data as BilliardsShotRecord;
}

export interface MatchRealtimeSubscription {
  broadcastAim: (payload: BilliardsAimBroadcastPayload) => void;
  unsubscribe: () => void;
}

/**
 * Canlı maç odası aboneliği:
 * - Postgres Changes (billiards_matches UPDATE + billiards_shots INSERT/UPDATE)
 * - Broadcast kanalı (rakip nişan alırken düşük gecikmeli canlı ıstaka önizlemesi)
 */
export function subscribeToBilliardsMatch(
  matchId: string,
  handlers: {
    onMatchUpdated: (match: BilliardsMatchRecord) => void;
    onShotInserted: (shot: BilliardsShotRecord) => void;
    onOpponentAim: (aim: BilliardsAimBroadcastPayload) => void;
    onConnectionStatus?: (connected: boolean) => void;
  }
): MatchRealtimeSubscription {
  const channel: RealtimeChannel = supabase.channel(`reka-billiards-match-${matchId}`, {
    config: { broadcast: { self: false } },
  });

  channel
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'billiards_matches',
        filter: `id=eq.${matchId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        void enrichMatches([rec]).then((list) => {
          if (list[0]) handlers.onMatchUpdated(list[0]);
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'billiards_shots',
        filter: `match_id=eq.${matchId}`,
      },
      (payload) => {
        handlers.onShotInserted(payload.new as BilliardsShotRecord);
      }
    )
    .on('broadcast', { event: 'aim_preview' }, (msg) => {
      if (msg.payload) {
        handlers.onOpponentAim(msg.payload as BilliardsAimBroadcastPayload);
      }
    })
    .subscribe((status) => {
      handlers.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    broadcastAim: (payload) => {
      void channel.send({
        type: 'broadcast',
        event: 'aim_preview',
        payload,
      });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}

/**
 * Kullanıcıya gelen canlı 3D Bilardo davetlerini dinler (uygulamanın her ekranında çalışır).
 */
export function subscribeToIncomingBilliardsInvites(
  userId: string,
  onInvite: (match: BilliardsMatchRecord) => void,
  onMatchChanged?: (match: BilliardsMatchRecord) => void
): () => void {
  const channel = supabase
    .channel(`reka-billiards-invites-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'billiards_matches',
        filter: `player2_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        if (rec.status !== 'pending') return;
        void enrichMatches([rec]).then((list) => {
          if (list[0]) onInvite(list[0]);
        });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'billiards_matches',
        filter: `player2_id=eq.${userId}`,
      },
      (payload) => {
        const rec = payload.new as Record<string, unknown>;
        void enrichMatches([rec]).then((list) => {
          if (list[0]) onMatchChanged?.(list[0]);
        });
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
