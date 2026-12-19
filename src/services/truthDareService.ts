import { supabase } from './supabaseClient';
import { resolveAvatarUrl } from '../utils/socialUtils';
import {
  DEFAULT_TRUTHDARE_SETTINGS,
  type TruthDareEmoteId,
  type TruthDareLifetimeStats,
  type TruthDareMode,
  type TruthDareOpenRoomSummary,
  type TruthDarePhase,
  type TruthDarePlayer,
  type TruthDareReportReason,
  type TruthDareRoomSettings,
  type TruthDareRoundData,
} from '../games/truthdare/types';

export interface TruthDareRoomRow {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  max_players: number;
  settings_json: Partial<TruthDareRoomSettings>;
  phase: TruthDarePhase;
  round_number: number;
  last_spinner_index: number;
  phase_deadline_at: string | null;
  current_round_json: TruthDareRoundData | null;
  version: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface TruthDareRoomBundle {
  room: TruthDareRoomRow;
  settings: TruthDareRoomSettings;
  players: TruthDarePlayer[];
}

export interface IncomingTruthDareInvite {
  room: TruthDareRoomRow;
  playerCount: number;
  host?: { id: string; username: string; display_name: string; avatar_url: string | null };
}

export function normalizeTruthDareRoomCode(input: string): string {
  const clean = (input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[0-9]{4}$/.test(clean)) return `REKA-${clean}`;
  if (/^REKA[0-9]{4}$/.test(clean)) return `REKA-${clean.slice(4)}`;
  return (input || '').trim().toUpperCase().replace(/^#/, '');
}

export function formatTruthDareErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('infinite recursion') ||
    lower.includes('42p17') ||
    lower.includes('truthdare_room_players')
  ) {
    return 'Doğruluk mu Cesaret mi? oda izinleri (078_fix_truthdare_room_create_join.sql) Supabase SQL Editor’da güncellenmeli. Uyguladıktan sonra oda oluşturma ve katılma anında çalışacaktır.';
  }
  if (
    (lower.includes('truthdare_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('404') ||
      lower.includes('could not find') ||
      lower.includes('schema cache'))
  ) {
    return 'Çevrim içi Doğruluk mu Cesaret mi? 3D veritabanı (071 + 078 SQL) henüz aktif değil. Supabase SQL Editor’da uygulayıp tekrar dene.';
  }
  if (raw.includes('NEED_3_PLAYERS')) return 'Oyunu başlatmak için en az 3 oyuncu gerekli.';
  if (raw.includes('ROOM_NOT_FOUND')) return 'Oda bulunamadı. Oda kodunu kontrol edip tekrar dene (örn: REKA-4821).';
  if (raw.includes('ROOM_FULL')) return 'Oda kapasitesi dolu.';
  if (raw.includes('ROOM_ALREADY_STARTED')) return 'Bu masada oyun zaten başlamış.';
  if (raw.includes('ROOM_ALREADY_FINISHED')) return 'Bu masadaki oyun sona ermiş.';
  if (raw.includes('UNAUTHORIZED')) return 'Oda oluşturmak veya katılmak için oturum açmalısın.';
  if (raw.includes('REPORT_RATE_LIMITED')) return 'Bu maçta rapor sınırına ulaştın; asılsız rapor koruması aktif.';
  if (raw.includes('NO_PASSES_LEFT')) return 'Pas hakkın kalmadı.';
  return raw || 'Bir hata oluştu, lütfen tekrar dene.';
}

async function fetchProfilesMap(ids: string[]) {
  const uniq = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, { id: string; username: string; display_name: string; avatar_url: string | null }>();
  if (uniq.length === 0) return map;
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_path, avatar_url')
    .in('id', uniq);
  for (const r of data || []) {
    const p = r as {
      id: string;
      username: string;
      display_name: string;
      avatar_path?: string | null;
      avatar_url: string | null;
    };
    map.set(p.id, {
      id: p.id,
      username: p.username || 'oyuncu',
      display_name: p.display_name || p.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(p) ?? p.avatar_url ?? null,
    });
  }
  return map;
}

export async function createTruthDareRoom(params: {
  maxPlayers?: number;
  settings?: Partial<TruthDareRoomSettings>;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_create_room', {
    p_max_players: params.maxPlayers ?? 8,
    p_settings: { ...DEFAULT_TRUTHDARE_SETTINGS, ...params.settings },
    p_invite_user_ids: params.inviteUserIds ?? [],
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function joinTruthDareRoom(params: {
  roomId?: string;
  roomCode?: string;
  asSpectator?: boolean;
}): Promise<TruthDareRoomRow> {
  const normalizedCode = params.roomCode ? normalizeTruthDareRoomCode(params.roomCode) : null;
  const { data, error } = await supabase.rpc('truthdare_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: normalizedCode,
    p_as_spectator: params.asSpectator ?? false,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function invitePlayerToTruthDareRoom(
  roomId: string,
  targetUserId: string
): Promise<void> {
  const { error } = await supabase.rpc('truthdare_invite_player', {
    p_room_id: roomId,
    p_target_user_id: targetUserId,
  });
  if (error && !String(error.message || '').toLowerCase().includes('could not find')) {
    throw new Error(error.message);
  }
}

export async function declineTruthDareInvite(roomId: string): Promise<void> {
  await supabase.rpc('truthdare_decline_invite', { p_room_id: roomId });
}

export async function updateTruthDareSettingsServer(
  roomId: string,
  settings: TruthDareRoomSettings
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_update_settings', {
    p_room_id: roomId,
    p_settings: settings,
    p_max_players: settings.maxPlayers,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function setTruthDareReadyServer(roomId: string, ready: boolean): Promise<void> {
  const { error } = await supabase.rpc('truthdare_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
}

export async function startTruthDareGameServer(roomId: string): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function spinTruthDareBottleServer(roomId: string): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_spin_bottle', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function chooseTruthDareModeServer(
  roomId: string,
  mode: TruthDareMode
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_choose_mode', {
    p_room_id: roomId,
    p_mode: mode,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function submitTruthDarePromptServer(
  roomId: string,
  prompt: string
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_submit_prompt', {
    p_room_id: roomId,
    p_prompt: prompt,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function markTruthDareDoneServer(
  roomId: string,
  answerText?: string,
  isVoice = false
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_mark_done', {
    p_room_id: roomId,
    p_answer_text: answerText ?? null,
    p_is_voice: isVoice,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function useTruthDarePassServer(
  roomId: string,
  action: 'rewrite' | 'skip' = 'skip'
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_use_pass', {
    p_room_id: roomId,
    p_action: action,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function declineTruthDareTaskServer(roomId: string): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_decline_task', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function reviewTruthDareTaskServer(
  roomId: string,
  approved: boolean
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_review_task', {
    p_room_id: roomId,
    p_approved: approved,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function submitTruthDareReportServer(params: {
  roomId: string;
  reportedUserId: string;
  reason: TruthDareReportReason;
  note?: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc('truthdare_submit_report', {
    p_room_id: params.roomId,
    p_reported_user_id: params.reportedUserId,
    p_reason: params.reason,
    p_note: params.note ?? null,
  });
  if (error) throw new Error(error.message);
  return String(data || '');
}

export async function advanceTruthDareRoundServer(
  roomId: string,
  forceFinish = false
): Promise<TruthDareRoomRow> {
  const { data, error } = await supabase.rpc('truthdare_advance_round', {
    p_room_id: roomId,
    p_force_finish: forceFinish,
  });
  if (error) throw new Error(error.message);
  return data as TruthDareRoomRow;
}

export async function leaveTruthDareRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('truthdare_leave_room', { p_room_id: roomId });
}

export async function sendTruthDareHeartbeat(roomId: string): Promise<void> {
  await supabase.rpc('truthdare_heartbeat', { p_room_id: roomId });
}

export async function fetchTruthDareRoomBundle(roomId: string): Promise<TruthDareRoomBundle | null> {
  type RawPlayerRow = {
    user_id: string;
    seat_index: number;
    is_spectator: boolean;
    is_ready: boolean;
    is_afk: boolean;
    missed_turns: number;
    score: number;
    passes_left: number;
    streak: number;
    max_streak: number;
    truth_completed: number;
    dare_completed: number;
    passes_used: number;
    declined_count: number;
    last_seen_at: string;
  };

  let room: TruthDareRoomRow | null = null;
  let rows: RawPlayerRow[] = [];

  // 1) Öncelikli: RLS sonsuz döngüsünden etkilenmeyen tek RPC (078_fix_truthdare_room_create_join.sql)
  const rpcRes = await supabase.rpc('truthdare_get_room_bundle', { p_room_id: roomId });
  if (!rpcRes.error && rpcRes.data) {
    const payload = rpcRes.data as { room?: TruthDareRoomRow; players?: RawPlayerRow[] };
    if (payload.room) {
      room = payload.room;
      rows = Array.isArray(payload.players) ? payload.players : [];
    }
  }

  // 2) Yedek: Doğrudan tablo okuma
  if (!room) {
    const [roomRes, playersRes] = await Promise.all([
      supabase.from('truthdare_rooms').select('*').eq('id', roomId).maybeSingle(),
      supabase
        .from('truthdare_room_players')
        .select('*')
        .eq('room_id', roomId)
        .eq('status', 'joined')
        .order('seat_index', { ascending: true }),
    ]);

    if (roomRes.error) throw new Error(roomRes.error.message);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (!roomRes.data) return null;

    room = roomRes.data as TruthDareRoomRow;
    rows = (playersRes.data || []) as RawPlayerRow[];
  }

  const settings: TruthDareRoomSettings = {
    ...DEFAULT_TRUTHDARE_SETTINGS,
    ...(room.settings_json || {}),
    maxPlayers: room.max_players,
  };

  const profMap = await fetchProfilesMap(rows.map((p) => p.user_id));

  const players: TruthDarePlayer[] = rows.map((rp) => {
    const prof = profMap.get(rp.user_id);
    return {
      id: rp.user_id,
      seatIndex: rp.seat_index,
      username: prof?.username || `oyuncu${rp.seat_index + 1}`,
      displayName: prof?.display_name || `Oyuncu ${rp.seat_index + 1}`,
      avatarUrl: prof?.avatar_url ?? null,
      isHost: rp.user_id === room.host_id,
      isBot: false,
      isSpectator: rp.is_spectator,
      isReady: rp.is_ready,
      online: Date.now() - Date.parse(rp.last_seen_at || '') < 30_000,
      isAfk: rp.is_afk,
      missedTurns: rp.missed_turns,
      score: rp.score,
      passesLeft: rp.passes_left,
      streak: rp.streak,
      maxStreak: rp.max_streak,
      truthCompleted: rp.truth_completed,
      dareCompleted: rp.dare_completed,
      passesUsed: rp.passes_used,
      declinedCount: rp.declined_count,
    };
  });

  return { room, settings, players };
}

export async function listOpenTruthDareRooms(limit = 10): Promise<TruthDareOpenRoomSummary[]> {
  try {
    const { data, error } = await supabase.rpc('truthdare_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<TruthDareOpenRoomSummary, 'host'>>;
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

export async function fetchTruthDareLifetimeStats(userId: string): Promise<TruthDareLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('truthdare_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as TruthDareLifetimeStats;
  } catch {
    return null;
  }
}

export interface TruthDareRealtimeSub {
  broadcastEmote: (payload: { userId: string; emote: TruthDareEmoteId }) => void;
  unsubscribe: () => void;
}

export function subscribeToTruthDareRoom(
  roomId: string,
  callbacks: {
    onChange?: () => void;
    onEmote?: (payload: { userId: string; emote: TruthDareEmoteId }) => void;
  }
): TruthDareRealtimeSub {
  const ch = supabase.channel(`truthdare_room_${roomId}`, {
    config: { broadcast: { self: false } },
  });
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'truthdare_rooms', filter: `id=eq.${roomId}` }, () =>
    callbacks.onChange?.()
  )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'truthdare_room_players', filter: `room_id=eq.${roomId}` }, () =>
      callbacks.onChange?.()
    )
    .on('broadcast', { event: 'td_emote' }, (msg) => {
      const p = msg.payload as { userId?: string; emote?: TruthDareEmoteId };
      if (p?.userId && p.emote) callbacks.onEmote?.({ userId: p.userId, emote: p.emote });
    })
    .subscribe();

  return {
    broadcastEmote: (payload) => void ch.send({ type: 'broadcast', event: 'td_emote', payload }),
    unsubscribe: () => void supabase.removeChannel(ch),
  };
}

export function subscribeToIncomingTruthDareInvites(
  userId: string,
  onInvite: (inv: IncomingTruthDareInvite) => void,
  onDismiss?: (roomId: string) => void
): () => void {
  const ch = supabase
    .channel(`truthdare_invites_${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'truthdare_room_players', filter: `user_id=eq.${userId}` },
      (payload) => {
        const nextRow = payload.new as { room_id?: string; status?: string } | undefined;
        const oldRow = payload.old as { room_id?: string } | undefined;
        if (payload.eventType === 'DELETE' && oldRow?.room_id) {
          onDismiss?.(oldRow.room_id);
          return;
        }
        if (nextRow?.room_id && nextRow.status === 'invited') {
          void supabase
            .from('truthdare_rooms')
            .select('*')
            .eq('id', nextRow.room_id)
            .eq('phase', 'lobby')
            .maybeSingle()
            .then(async ({ data }) => {
              if (!data) return;
              const room = data as TruthDareRoomRow;
              const [profMap, cntRes] = await Promise.all([
                fetchProfilesMap([room.host_id]),
                supabase
                  .from('truthdare_room_players')
                  .select('user_id', { count: 'exact', head: true })
                  .eq('room_id', room.id)
                  .eq('status', 'joined'),
              ]);
              onInvite({
                room,
                playerCount: cntRes.count ?? 1,
                host: profMap.get(room.host_id),
              });
            });
        } else if (nextRow?.room_id && nextRow.status !== 'invited') {
          onDismiss?.(nextRow.room_id);
        }
      }
    )
    .subscribe();

  return () => void supabase.removeChannel(ch);
}
