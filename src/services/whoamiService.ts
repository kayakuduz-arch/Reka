import { supabase } from './supabaseClient';
import { resolveAvatarUrl } from '../utils/socialUtils';
import type {
  WhoAmILifetimeStats,
  WhoAmIMatchHistoryItem,
  WhoAmIMatchState,
  WhoAmIPhase,
  WhoAmIQuestionRecord,
  WhoAmITurnStage,
  WhoAmIWinReason,
} from '../games/whoami/types';

export interface WhoAmIMatchRow {
  id: string;
  room_code: string;
  mode: 'quick' | 'private' | 'invite';
  conversation_id: string | null;
  board_id: number;
  player1_id: string;
  player2_id: string | null;
  phase: WhoAmIPhase;
  turn_stage: WhoAmITurnStage;
  turn_number: number;
  current_turn_user_id: string | null;
  p1_selected: boolean;
  p2_selected: boolean;
  p1_guesses_left: number;
  p2_guesses_left: number;
  pending_question_id: string | null;
  pending_question_text: string | null;
  pending_asker_id: string | null;
  pending_asked_at: string | null;
  turn_deadline_at: string | null;
  countdown_ends_at: string | null;
  winner_id: string | null;
  win_reason: WhoAmIWinReason | null;
  revealed_p1_character_id: number | null;
  revealed_p2_character_id: number | null;
  last_guess_json: WhoAmIMatchState['lastGuessNotice'];
  rematch_match_id: string | null;
  version: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface IncomingWhoAmIInvite {
  match: WhoAmIMatchRow;
  inviter?: { id: string; username: string; display_name: string; avatar_url: string | null };
}

export function formatWhoAmIErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('whoami_') && (raw.includes('does not exist') || raw.includes('404') || raw.includes('Could not find'))) {
    return 'Çevrim içi “Ben Kimim?” 3D veritabanı (070_reka_whoami_3d.sql) henüz aktif değil. Şimdilik 3D Bot Maçı modunda 30 tahtayı hemen oynayabilirsin!';
  }
  if (raw.includes('ALREADY_ASKED')) return 'Bu soruyu daha önce sordun.';
  if (raw.includes('NOT_YOUR_TURN')) return 'Sıra şu an sende değil.';
  if (raw.includes('CHARACTER_LOCKED')) return 'Gizli karakterin zaten kilitlendi, değiştirilemez.';
  if (raw.includes('NO_GUESSES_LEFT')) return 'Tahmin hakkı kalmadı.';
  if (raw.includes('MATCH_NOT_FOUND')) return 'Ben Kimim? maçı bulunamadı.';
  if (raw.includes('ROOM_FULL')) return 'Bu 2 kişilik oda dolu.';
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
  for (const r of data || []) {
    const p = r as { id: string; username: string; display_name: string; avatar_url: string | null };
    map.set(p.id, {
      id: p.id,
      username: p.username || 'oyuncu',
      display_name: p.display_name || p.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl(p) ?? p.avatar_url ?? null,
    });
  }
  return map;
}

export async function createWhoAmIMatch(params: {
  mode: 'quick' | 'private' | 'invite';
  opponentId?: string | null;
  conversationId?: string | null;
}): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_create_match', {
    p_mode: params.mode,
    p_opponent_id: params.opponentId ?? null,
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function findQuickWhoAmIMatch(): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_find_quick_match');
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function respondWhoAmIInvite(
  matchId: string,
  decision: 'accept' | 'decline'
): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_respond_invite', {
    p_match_id: matchId,
    p_decision: decision,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function joinWhoAmIByCode(roomCode: string): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_join_by_code', {
    p_room_code: roomCode,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function selectWhoAmICharacterServer(
  matchId: string,
  characterId: number
): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_select_character', {
    p_match_id: matchId,
    p_character_id: characterId,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function startWhoAmIPlayingServer(matchId: string): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_start_playing', { p_match_id: matchId });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function askWhoAmIQuestionServer(
  matchId: string,
  questionId: string,
  questionText: string
): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_ask_question', {
    p_match_id: matchId,
    p_question_id: questionId,
    p_question_text: questionText,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function answerWhoAmIQuestionServer(
  matchId: string,
  answer: 'yes' | 'no'
): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_answer_question', {
    p_match_id: matchId,
    p_answer: answer,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function makeWhoAmIGuessServer(
  matchId: string,
  characterId: number
): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_make_guess', {
    p_match_id: matchId,
    p_character_id: characterId,
  });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function claimWhoAmITimeoutServer(matchId: string): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_claim_timeout', { p_match_id: matchId });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function requestWhoAmIRematchServer(matchId: string): Promise<WhoAmIMatchRow> {
  const { data, error } = await supabase.rpc('whoami_request_rematch', { p_match_id: matchId });
  if (error) throw new Error(error.message);
  return data as WhoAmIMatchRow;
}

export async function forfeitWhoAmIMatchServer(matchId: string): Promise<void> {
  await supabase.rpc('whoami_forfeit', { p_match_id: matchId });
}

export async function sendWhoAmIHeartbeat(matchId: string): Promise<void> {
  await supabase.rpc('whoami_heartbeat', { p_match_id: matchId });
}

export interface WhoAmIOnlineBundle {
  raw: WhoAmIMatchRow;
  state: WhoAmIMatchState;
}

export async function fetchWhoAmIMatchBundle(
  matchId: string,
  userId: string
): Promise<WhoAmIOnlineBundle | null> {
  const [mRes, secretRes, turnsRes] = await Promise.all([
    supabase.from('whoami_matches').select('*').eq('id', matchId).maybeSingle(),
    supabase
      .from('whoami_player_secrets')
      .select('character_id')
      .eq('match_id', matchId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('whoami_turns')
      .select('*')
      .eq('match_id', matchId)
      .order('turn_number', { ascending: true }),
  ]);

  if (mRes.error || !mRes.data) return null;
  const row = mRes.data as WhoAmIMatchRow;
  const profMap = await fetchProfilesMap(
    [row.player1_id, row.player2_id || ''].filter(Boolean)
  );
  const p1 = profMap.get(row.player1_id);
  const p2 = row.player2_id ? profMap.get(row.player2_id) : undefined;

  const history: WhoAmIQuestionRecord[] = (
    (turnsRes.data || []) as Array<{
      id: string;
      turn_number: number;
      asker_id: string;
      question_id: string;
      question_text: string;
      answer: 'yes' | 'no' | null;
      created_at: string;
      answered_at: string | null;
    }>
  ).map((t) => ({
    id: t.id,
    turnNumber: t.turn_number,
    askerId: t.asker_id,
    questionId: t.question_id,
    questionText: t.question_text,
    answer: t.answer,
    createdAtMs: Date.parse(t.created_at) || Date.now(),
    answeredAtMs: t.answered_at ? Date.parse(t.answered_at) : null,
  }));

  const state: WhoAmIMatchState = {
    matchId: row.id,
    roomCode: row.room_code,
    boardId: row.board_id,
    phase: row.phase,
    turnStage: row.turn_stage,
    turnNumber: row.turn_number,
    player1: {
      id: row.player1_id,
      username: p1?.username || 'oyuncu1',
      displayName: p1?.display_name || 'Oyuncu 1',
      avatarUrl: p1?.avatar_url ?? null,
      isBot: false,
    },
    player2: {
      id: row.player2_id || 'waiting',
      username: p2?.username || 'bekleniyor',
      displayName: p2?.display_name || 'Rakip Bekleniyor...',
      avatarUrl: p2?.avatar_url ?? null,
      isBot: false,
    },
    currentTurnUserId: row.current_turn_user_id || row.player1_id,
    p1Selected: row.p1_selected,
    p2Selected: row.p2_selected,
    p1GuessesLeft: row.p1_guesses_left,
    p2GuessesLeft: row.p2_guesses_left,
    pendingQuestion:
      row.pending_question_id && row.pending_question_text && row.pending_asker_id
        ? {
            questionId: row.pending_question_id,
            questionText: row.pending_question_text,
            askerId: row.pending_asker_id,
            askedAtMs: row.pending_asked_at ? Date.parse(row.pending_asked_at) : Date.now(),
          }
        : null,
    turnDeadlineMs: row.turn_deadline_at ? Date.parse(row.turn_deadline_at) : 0,
    countdownEndsAtMs: row.countdown_ends_at ? Date.parse(row.countdown_ends_at) : 0,
    startedAtMs: row.started_at ? Date.parse(row.started_at) : Date.parse(row.created_at),
    finishedAtMs: row.finished_at ? Date.parse(row.finished_at) : null,
    winnerId: row.winner_id,
    winReason: row.win_reason,
    mySecretCharacterId: (secretRes.data as { character_id?: number } | null)?.character_id ?? null,
    revealedP1CharacterId: row.revealed_p1_character_id,
    revealedP2CharacterId: row.revealed_p2_character_id,
    history,
    lastGuessNotice: row.last_guess_json ?? null,
  };

  return { raw: row, state };
}

export async function fetchWhoAmILifetimeStats(userId: string): Promise<WhoAmILifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('whoami_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as WhoAmILifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchWhoAmIMatchHistory(
  userId: string,
  limit = 12
): Promise<WhoAmIMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('whoami_match_history')
      .select('*')
      .or(`player1_id.eq.${userId},player2_id.eq.${userId}`)
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    const rows = data as WhoAmIMatchHistoryItem[];
    const oppIds = rows.map((r) => (r.player1_id === userId ? r.player2_id : r.player1_id));
    const profMap = await fetchProfilesMap(oppIds);
    return rows.map((r) => {
      const oppId = r.player1_id === userId ? r.player2_id : r.player1_id;
      return { ...r, opponent: profMap.get(oppId) };
    });
  } catch {
    return [];
  }
}

export function subscribeToWhoAmIMatch(
  matchId: string,
  callbacks: { onStatus?: (ok: boolean) => void; onChange?: () => void }
): () => void {
  const ch = supabase
    .channel(`whoami_match_${matchId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'whoami_matches', filter: `id=eq.${matchId}` },
      () => callbacks.onChange?.()
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'whoami_turns', filter: `match_id=eq.${matchId}` },
      () => callbacks.onChange?.()
    )
    .subscribe((status) => callbacks.onStatus?.(status === 'SUBSCRIBED'));

  return () => void supabase.removeChannel(ch);
}

export function subscribeToIncomingWhoAmIInvites(
  userId: string,
  onInvite: (inv: IncomingWhoAmIInvite) => void,
  onDismiss?: (matchId: string) => void
): () => void {
  const ch = supabase
    .channel(`whoami_invites_${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'whoami_matches', filter: `player2_id=eq.${userId}` },
      (payload) => {
        const row = payload.new as WhoAmIMatchRow | undefined;
        if (!row) return;
        if (row.phase === 'waiting' && row.mode === 'invite') {
          void fetchProfilesMap([row.player1_id]).then((map) => {
            onInvite({ match: row, inviter: map.get(row.player1_id) });
          });
        } else {
          onDismiss?.(row.id);
        }
      }
    )
    .subscribe();

  return () => void supabase.removeChannel(ch);
}
