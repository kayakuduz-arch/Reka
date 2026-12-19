import { supabase } from './supabaseClient';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { deriveAvatarCosmetics } from '../games/vampire/vampireRoles';
import { getCampfireSeatPosition } from '../games/vampire/vampireEngine';
import {
  DEFAULT_VAMPIRE_SETTINGS,
  type DawnEventSummary,
  type DetectiveReport,
  type EliminationSummary,
  type VampireChatChannel,
  type VampireChatMessage,
  type VampireEmoteId,
  type VampireLifetimeStats,
  type VampireMatchHistoryItem,
  type VampireOpenRoomSummary,
  type VampirePhase,
  type VampirePlayerEntity,
  type VampireRole,
  type VampireRoomMode,
  type VampireRoomSettings,
  type VampireTeam,
} from '../games/vampire/types';
import type { VampireVoiceSignalPayload } from '../games/vampire/vampireVoiceEngine';

export interface VampireRoomRow {
  id: string;
  room_code: string;
  conversation_id: string | null;
  host_id: string;
  mode: VampireRoomMode;
  max_players: number;
  settings_json: Partial<VampireRoomSettings>;
  phase: VampirePhase | 'cancelled';
  day_number: number;
  version: number;
  phase_deadline_at: string | null;
  runoff_candidates: string[];
  last_dawn_json: DawnEventSummary | null;
  last_elimination_json: EliminationSummary | null;
  winner_side: VampireTeam | null;
  win_reason: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VampireSecretRow {
  room_id: string;
  user_id: string;
  role: VampireRole;
  fellow_vampire_ids: string[];
  detective_reports: DetectiveReport[];
  last_self_protect_night: number;
}

export interface VampireRoomBundle {
  room: VampireRoomRow;
  settings: VampireRoomSettings;
  players: VampirePlayerEntity[];
  mySecret: VampireSecretRow | null;
  vampireVotes: Record<string, string>;
  myNightTarget: string | null;
  dayVotes: Record<string, string>;
  messages: VampireChatMessage[];
}

export interface IncomingVampireInvite {
  room: VampireRoomRow;
  playerCount: number;
  host?: { id: string; username: string; display_name: string; avatar_url: string | null };
}

export function formatVampireErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('vampire_') && (raw.includes('does not exist') || raw.includes('404') || raw.includes('Could not find'))) {
    return 'Çevrim içi Vampir Köylü 3D veritabanı (069_reka_vampire_village_3d.sql) henüz aktif değil. Şimdilik 3D Botlu Köy (7–20 Kişi) modunda hemen oynayabilirsin!';
  }
  if (raw.includes('NEED_7_PLAYERS')) return 'Oyunu başlatmak için en az 7 oyuncu gerekli.';
  if (raw.includes('ROOM_NOT_FOUND')) return 'Vampir Köylü odası bulunamadı.';
  if (raw.includes('ROOM_FULL')) return 'Oda kapasitesi dolu.';
  if (raw.includes('ROOM_ALREADY_STARTED')) return 'Bu köyde oyun zaten başlamış.';
  if (raw.includes('CONSECUTIVE_SELF_PROTECT')) return 'Doktor kendini üst üste iki gece koruyamaz!';
  if (raw.includes('CANNOT_TARGET_VAMPIRE')) return 'Diğer bir vampiri hedef seçemezsin.';
  if (raw.includes('ONLY_HOST')) return 'Bu işlemi yalnızca oda sahibi yapabilir.';
  return raw || 'Bir hata oluştu, lütfen tekrar dene.';
}

async function fetchProfilesById(ids: string[]) {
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

export async function createVampireRoom(params: {
  mode: VampireRoomMode;
  maxPlayers?: number;
  settings?: Partial<VampireRoomSettings>;
  inviteUserIds?: string[];
  conversationId?: string | null;
}): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_create_room', {
    p_mode: params.mode,
    p_max_players: params.maxPlayers ?? 12,
    p_settings: { ...DEFAULT_VAMPIRE_SETTINGS, ...params.settings },
    p_invite_user_ids: params.inviteUserIds ?? [],
    p_conversation_id: params.conversationId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function findQuickVampireMatch(): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_find_quick_match');
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function joinVampireRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ?? null,
  });
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function declineVampireInvite(roomId: string): Promise<void> {
  await supabase.rpc('vampire_decline_invite', { p_room_id: roomId });
}

export async function updateVampireRoomSettings(
  roomId: string,
  settings: VampireRoomSettings
): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_update_settings', {
    p_room_id: roomId,
    p_settings: settings,
    p_max_players: settings.maxPlayers,
  });
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function setVampireReady(roomId: string, ready: boolean): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function startVampireGameServer(roomId: string): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_start_game', { p_room_id: roomId });
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function submitVampireNightActionServer(roomId: string, targetId: string) {
  const { data, error } = await supabase.rpc('vampire_submit_night_action', {
    p_room_id: roomId,
    p_target_id: targetId,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function submitVampireDayVoteServer(roomId: string, targetKey: string) {
  const { data, error } = await supabase.rpc('vampire_submit_day_vote', {
    p_room_id: roomId,
    p_target_key: targetKey,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function advanceVampirePhaseServer(
  roomId: string,
  force = false
): Promise<VampireRoomRow> {
  const { data, error } = await supabase.rpc('vampire_advance_phase', {
    p_room_id: roomId,
    p_force: force,
  });
  if (error) throw new Error(error.message);
  return data as VampireRoomRow;
}

export async function sendVampireChatServer(
  roomId: string,
  channel: VampireChatChannel,
  body: string
) {
  const { data, error } = await supabase.rpc('vampire_send_chat', {
    p_room_id: roomId,
    p_channel: channel,
    p_body: body,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function leaveVampireRoomServer(roomId: string): Promise<void> {
  await supabase.rpc('vampire_leave_room', { p_room_id: roomId });
}

export async function sendVampireHeartbeat(roomId: string): Promise<number> {
  const { data, error } = await supabase.rpc('vampire_heartbeat', { p_room_id: roomId });
  if (error) return Date.now();
  const parsed = Date.parse(String(data || ''));
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export async function fetchVampireRoomBundle(
  roomId: string,
  userId: string
): Promise<VampireRoomBundle | null> {
  const [roomRes, playersRes, secretRes, chatRes] = await Promise.all([
    supabase.from('vampire_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('vampire_room_players')
      .select('*')
      .eq('room_id', roomId)
      .eq('status', 'joined')
      .order('seat_number', { ascending: true }),
    supabase
      .from('vampire_player_secrets')
      .select('*')
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('vampire_chat_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })
      .limit(80),
  ]);

  if (roomRes.error || !roomRes.data) return null;
  const room = roomRes.data as VampireRoomRow;
  const settings: VampireRoomSettings = {
    ...DEFAULT_VAMPIRE_SETTINGS,
    ...(room.settings_json || {}),
    maxPlayers: room.max_players,
  };
  const mySecret = (secretRes.data as VampireSecretRow | null) ?? null;

  const [nightRes, voteRes] = await Promise.all([
    room.day_number > 0
      ? supabase
          .from('vampire_night_actions')
          .select('*')
          .eq('room_id', roomId)
          .eq('day_number', room.day_number)
      : Promise.resolve({ data: [] }),
    room.day_number > 0
      ? supabase
          .from('vampire_day_votes')
          .select('*')
          .eq('room_id', roomId)
          .eq('day_number', room.day_number)
          .eq('runoff_round', (room.runoff_candidates?.length ?? 0) > 0 ? 1 : 0)
      : Promise.resolve({ data: [] }),
  ]);

  const rawPlayers = (playersRes.data || []) as Array<{
    user_id: string;
    seat_number: number;
    is_ready: boolean;
    alive: boolean;
    is_ghost: boolean;
    is_afk: boolean;
    missed_turns: number;
    revealed_role: VampireRole | null;
    stats_json: VampirePlayerEntity['stats'];
    last_seen_at: string;
  }>;

  const profMap = await fetchProfilesById(rawPlayers.map((p) => p.user_id));
  const fellowVamps = new Set(mySecret?.fellow_vampire_ids || []);

  const players: VampirePlayerEntity[] = rawPlayers.map((rp, idx) => {
    const prof = profMap.get(rp.user_id);
    const seatPos = getCampfireSeatPosition(idx, Math.max(7, rawPlayers.length));
    let knownRole: VampireRole | undefined = rp.revealed_role ?? undefined;
    if (rp.user_id === userId && mySecret) knownRole = mySecret.role;
    else if (mySecret?.role === 'vampire' && fellowVamps.has(rp.user_id)) knownRole = 'vampire';

    return {
      id: rp.user_id,
      seatNumber: rp.seat_number,
      username: prof?.username || `oyuncu${rp.seat_number}`,
      displayName: prof?.display_name || `Oyuncu ${rp.seat_number}`,
      avatarUrl: prof?.avatar_url ?? null,
      isHost: rp.user_id === room.host_id,
      isBot: false,
      isReady: rp.is_ready,
      alive: rp.alive,
      isGhost: rp.is_ghost,
      isAfk: rp.is_afk,
      missedTurns: rp.missed_turns,
      online: Date.now() - Date.parse(rp.last_seen_at || '') < 30_000,
      role: knownRole,
      cosmetics: deriveAvatarCosmetics(rp.user_id),
      stats: rp.stats_json || {
        correctVotes: 0,
        wrongVotes: 0,
        survivedRounds: 0,
        survivedSeconds: 0,
        successfulSaves: 0,
        successfulInvestigations: 0,
        vampireEliminations: 0,
      },
      x: seatPos.x,
      z: seatPos.z,
      yaw: seatPos.yaw,
    };
  });

  const vampireVotes: Record<string, string> = {};
  let myNightTarget: string | null = null;
  for (const na of (nightRes.data || []) as Array<{ actor_id: string; action_kind: string; target_id: string }>) {
    if (na.action_kind === 'vampire_vote') vampireVotes[na.actor_id] = na.target_id;
    if (na.actor_id === userId) myNightTarget = na.target_id;
  }

  const dayVotes: Record<string, string> = {};
  for (const dv of (voteRes.data || []) as Array<{ voter_id: string; target_key: string }>) {
    dayVotes[dv.voter_id] = dv.target_key;
  }

  const messages: VampireChatMessage[] = (
    (chatRes.data || []) as Array<{
      id: string;
      sender_id: string;
      sender_name: string;
      sender_seat: number;
      channel: VampireChatChannel;
      body: string;
      created_at: string;
    }>
  ).map((m) => ({
    id: m.id,
    senderId: m.sender_id,
    senderName: m.sender_name,
    senderSeat: m.sender_seat,
    channel: m.channel,
    body: m.body,
    createdAt: Date.parse(m.created_at) || Date.now(),
  }));

  return {
    room,
    settings,
    players,
    mySecret,
    vampireVotes,
    myNightTarget,
    dayVotes,
    messages,
  };
}

export async function listOpenVampireRooms(limit = 10): Promise<VampireOpenRoomSummary[]> {
  try {
    const { data, error } = await supabase.rpc('vampire_list_open_rooms', { p_limit: limit });
    if (error || !data) return [];
    const rows = data as Array<Omit<VampireOpenRoomSummary, 'host'>>;
    const profMap = await fetchProfilesById(rows.map((r) => r.host_id));
    return rows.map((r) => ({
      ...r,
      player_count: Number(r.player_count || 1),
      host: profMap.get(r.host_id),
    }));
  } catch {
    return [];
  }
}

export async function fetchVampireLifetimeStats(userId: string): Promise<VampireLifetimeStats | null> {
  try {
    const { data, error } = await supabase
      .from('vampire_player_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as VampireLifetimeStats;
  } catch {
    return null;
  }
}

export async function fetchVampireMatchHistory(
  userId: string,
  limit = 10
): Promise<VampireMatchHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('vampire_match_history')
      .select('*')
      .contains('player_ids', [userId])
      .order('played_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data as VampireMatchHistoryItem[];
  } catch {
    return [];
  }
}

export interface VampireRealtimeSubscription {
  broadcastPosition: (payload: { userId: string; x: number; z: number; yaw: number }) => void;
  broadcastEmote: (payload: { userId: string; emote: VampireEmoteId }) => void;
  broadcastSpeaking: (payload: { userId: string; speaking: boolean }) => void;
  broadcastVoiceSignal: (payload: VampireVoiceSignalPayload) => void;
  unsubscribe: () => void;
}

export function subscribeToVampireRoom(
  roomId: string,
  callbacks: {
    onConnectionStatus?: (connected: boolean) => void;
    onStateChanged?: () => void;
    onRemotePosition?: (p: { userId: string; x: number; z: number; yaw: number }) => void;
    onRemoteEmote?: (e: { userId: string; emote: VampireEmoteId }) => void;
    onRemoteSpeaking?: (s: { userId: string; speaking: boolean }) => void;
    onVoiceSignal?: (sig: VampireVoiceSignalPayload) => void;
  }
): VampireRealtimeSubscription {
  const ch = supabase.channel(`vampire_room_${roomId}`, {
    config: { broadcast: { self: false } },
  });

  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'vampire_rooms', filter: `id=eq.${roomId}` }, () =>
    callbacks.onStateChanged?.()
  )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vampire_room_players', filter: `room_id=eq.${roomId}` }, () =>
      callbacks.onStateChanged?.()
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vampire_player_secrets', filter: `room_id=eq.${roomId}` }, () =>
      callbacks.onStateChanged?.()
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vampire_night_actions', filter: `room_id=eq.${roomId}` }, () =>
      callbacks.onStateChanged?.()
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vampire_day_votes', filter: `room_id=eq.${roomId}` }, () =>
      callbacks.onStateChanged?.()
    )
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'vampire_chat_messages', filter: `room_id=eq.${roomId}` }, () =>
      callbacks.onStateChanged?.()
    )
    .on('broadcast', { event: 'vv_pos' }, (msg) => {
      const p = msg.payload as { userId?: string; x?: number; z?: number; yaw?: number };
      if (p?.userId && typeof p.x === 'number' && typeof p.z === 'number') {
        callbacks.onRemotePosition?.({ userId: p.userId, x: p.x, z: p.z, yaw: p.yaw ?? 0 });
      }
    })
    .on('broadcast', { event: 'vv_emote' }, (msg) => {
      const e = msg.payload as { userId?: string; emote?: VampireEmoteId };
      if (e?.userId && e.emote) callbacks.onRemoteEmote?.({ userId: e.userId, emote: e.emote });
    })
    .on('broadcast', { event: 'vv_speak' }, (msg) => {
      const s = msg.payload as { userId?: string; speaking?: boolean };
      if (s?.userId) callbacks.onRemoteSpeaking?.({ userId: s.userId, speaking: Boolean(s.speaking) });
    })
    .on('broadcast', { event: 'vv_voice' }, (msg) => {
      const sig = msg.payload as VampireVoiceSignalPayload;
      if (sig?.from && sig.to) callbacks.onVoiceSignal?.(sig);
    })
    .subscribe((status) => {
      callbacks.onConnectionStatus?.(status === 'SUBSCRIBED');
    });

  return {
    broadcastPosition: (payload) => void ch.send({ type: 'broadcast', event: 'vv_pos', payload }),
    broadcastEmote: (payload) => void ch.send({ type: 'broadcast', event: 'vv_emote', payload }),
    broadcastSpeaking: (payload) => void ch.send({ type: 'broadcast', event: 'vv_speak', payload }),
    broadcastVoiceSignal: (payload) => void ch.send({ type: 'broadcast', event: 'vv_voice', payload }),
    unsubscribe: () => void supabase.removeChannel(ch),
  };
}

export function subscribeToIncomingVampireInvites(
  userId: string,
  onInvite: (info: IncomingVampireInvite) => void,
  onDismiss?: (roomId: string) => void
): () => void {
  const ch = supabase
    .channel(`vampire_invites_${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'vampire_room_players', filter: `user_id=eq.${userId}` },
      (payload) => {
        const nextRow = payload.new as { room_id?: string; status?: string } | undefined;
        const oldRow = payload.old as { room_id?: string } | undefined;
        if (payload.eventType === 'DELETE' && oldRow?.room_id) {
          onDismiss?.(oldRow.room_id);
          return;
        }
        if (nextRow?.room_id && nextRow.status === 'invited') {
          void supabase
            .from('vampire_rooms')
            .select('*')
            .eq('id', nextRow.room_id)
            .eq('phase', 'lobby')
            .maybeSingle()
            .then(async ({ data }) => {
              if (!data) return;
              const room = data as VampireRoomRow;
              const [profMap, cntRes] = await Promise.all([
                fetchProfilesById([room.host_id]),
                supabase
                  .from('vampire_room_players')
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
