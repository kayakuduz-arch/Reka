import type { RealtimeChannel } from '@supabase/supabase-js';
import { pickWordFromLocalBank } from '../games/mole/moleEngine';
import type {
  MoleChatMessage,
  MoleEmoteEvent,
  MoleMatchHistoryItem,
  MoleMyRoleRecord,
  MoleOpenRoomItem,
  MolePlayerProfile,
  MolePlayerStats,
  MoleRoomPlayerRecord,
  MoleRoomRecord,
  MoleRoomSettings,
} from '../games/mole/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { createOrGetDirectConversation, sendChatMessage } from './messagingService';
import { supabase } from './supabaseClient';

export function formatMoleErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('mole_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('schema cache') ||
      lower.includes('could not find'))
  ) {
    return 'Köstebek Kim? veritabanı kurulumu (074_reka_mole_game.sql ve 075_reka_mole_words_seed.sql) henüz Supabase sunucusunda çalıştırılmamış. SQL Editor üzerinden uygulayıp tekrar dene.';
  }
  if (raw && raw.length > 3 && !lower.includes('network') && !lower.includes('failed to fetch')) {
    return raw;
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Köstebek Kim? bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchProfilesMap(userIds: string[]): Promise<Map<string, MolePlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, MolePlayerProfile>();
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
      username: row.username || 'oyuncu',
      display_name: row.display_name || row.username || 'Oyuncu',
      avatar_url: resolveAvatarUrl({
        avatar_path: row.avatar_path,
        avatar_url: row.avatar_url,
      }),
    });
  }
  return map;
}

export async function createMoleRoom(settings: MoleRoomSettings): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_create_room', {
    p_game_mode: settings.gameMode,
    p_max_players: settings.maxPlayers,
    p_mole_count: settings.moleCount,
    p_visibility: settings.visibility,
    p_category_ids: settings.categoryIds,
    p_clue_seconds: settings.clueSeconds,
    p_discussion_seconds: settings.discussionSeconds,
    p_voting_seconds: settings.votingSeconds,
    p_max_rounds: settings.maxRounds,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function updateMoleRoomSettings(
  roomId: string,
  partial: Partial<MoleRoomSettings>
): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_update_settings', {
    p_room_id: roomId,
    p_game_mode: partial.gameMode ?? null,
    p_max_players: partial.maxPlayers ?? null,
    p_mole_count: partial.moleCount ?? null,
    p_visibility: partial.visibility ?? null,
    p_category_ids: partial.categoryIds ?? null,
    p_clue_seconds: partial.clueSeconds ?? null,
    p_discussion_seconds: partial.discussionSeconds ?? null,
    p_voting_seconds: partial.votingSeconds ?? null,
    p_max_rounds: partial.maxRounds ?? null,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function listOpenMoleRooms(): Promise<MoleOpenRoomItem[]> {
  const { data, error } = await supabase.rpc('mole_list_open_rooms');
  if (error) throw new Error(formatMoleErrorMessage(error));
  const rows = (data || []) as MoleOpenRoomItem[];
  const profiles = await fetchProfilesMap(rows.map((r) => r.host_id));
  return rows.map((r) => ({
    ...r,
    player_count: Number(r.player_count || 0),
    host: profiles.get(r.host_id) || null,
  }));
}

export async function joinMoleRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ? params.roomCode.trim().toUpperCase() : null,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function joinRandomMoleRoom(): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_join_random_room');
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function invitePlayerToMoleRoom(
  roomId: string,
  roomCode: string,
  targetUserId: string,
  senderId: string,
  senderName: string,
  senderUsername: string,
  gameMode: string,
  categoryCount: number
): Promise<void> {
  const { error } = await supabase.rpc('mole_invite_player', {
    p_room_id: roomId,
    p_target_user_id: targetUserId,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));

  // Ayrıca Reka DM üzerinden tıklanabilir oyun davet kartı gönder
  try {
    const convId = await createOrGetDirectConversation(targetUserId);
    if (convId) {
      await sendChatMessage({
        conversationId: convId,
        senderId,
        body: `🕵️ ${senderName} seni Köstebek Kim? odasına davet etti! Oda Kodu: ${roomCode}`,
        metadata: {
          reka_game_card: {
            kind: 'mole_invite',
            roomId,
            roomCode,
            hostName: senderName,
            inviterId: senderId,
            inviterUsername: senderUsername,
            gameMode,
            categoryCount,
          },
        },
      });
    }
  } catch {
    // DM gönderimi başarısız olsa bile canlı oda daveti iletildi
  }
}

export async function declineMoleInvite(roomId: string): Promise<void> {
  await supabase.rpc('mole_decline_invite', { p_room_id: roomId });
}

export async function setMoleReady(roomId: string, ready: boolean): Promise<void> {
  const { error } = await supabase.rpc('mole_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
}

export async function startMoleGame(
  roomId: string,
  categoryIds: string[],
  usedWordIds: string[] = []
): Promise<MoleRoomRecord> {
  // Sunucu 075 seed tablosundan rastgele seçer; eğer 075 henüz çalıştırılmamışsa
  // 11.834 kelimelik yerel havuzdan güvenli yedek kelime iletiriz.
  const fallback = await pickWordFromLocalBank(categoryIds, usedWordIds);
  const { data, error } = await supabase.rpc('mole_start_game', {
    p_room_id: roomId,
    p_fallback_word: fallback.word,
    p_fallback_close_word: fallback.closeWord,
    p_fallback_category_id: fallback.categoryId,
    p_fallback_word_id: fallback.id,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function submitMoleClue(
  roomId: string,
  clue: string,
  senderName: string,
  avatarUrl: string | null
): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_submit_clue', {
    p_room_id: roomId,
    p_clue: clue,
    p_sender_name: senderName,
    p_avatar_url: avatarUrl,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function sendMoleChat(
  roomId: string,
  body: string,
  senderName: string,
  kind: 'chat' | 'emote' = 'chat'
): Promise<void> {
  const { error } = await supabase.rpc('mole_send_chat', {
    p_room_id: roomId,
    p_body: body,
    p_sender_name: senderName,
    p_kind: kind,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
}

export async function castMoleVote(roomId: string, targetId: string): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_cast_vote', {
    p_room_id: roomId,
    p_target_id: targetId,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function submitMoleFinalGuess(roomId: string, guess: string): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_submit_final_guess', {
    p_room_id: roomId,
    p_guess: guess,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function advanceMolePhase(roomId: string, force = false): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_advance_phase', {
    p_room_id: roomId,
    p_force: force,
  });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function restartMoleMatch(roomId: string): Promise<MoleRoomRecord> {
  const { data, error } = await supabase.rpc('mole_restart_match', { p_room_id: roomId });
  if (error) throw new Error(formatMoleErrorMessage(error));
  return data as MoleRoomRecord;
}

export async function heartbeatMoleRoom(roomId: string): Promise<void> {
  await supabase.rpc('mole_heartbeat', { p_room_id: roomId });
}

export async function leaveMoleRoom(roomId: string): Promise<void> {
  await supabase.rpc('mole_leave_room', { p_room_id: roomId });
}

export interface MoleRoomSnapshot {
  room: MoleRoomRecord;
  players: MoleRoomPlayerRecord[];
  myRole: MoleMyRoleRecord | null;
  myVoteTargetId: string | null;
  messages: MoleChatMessage[];
}

export async function fetchMoleRoomSnapshot(
  roomId: string,
  myUserId: string
): Promise<MoleRoomSnapshot | null> {
  const [roomRes, playersRes, roleRes, msgRes] = await Promise.all([
    supabase.from('mole_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('mole_room_players')
      .select('*')
      .eq('room_id', roomId)
      .in('status', ['joined', 'invited'])
      .order('seat_index', { ascending: true }),
    supabase
      .from('mole_player_roles')
      .select('*')
      .eq('room_id', roomId)
      .eq('user_id', myUserId)
      .maybeSingle(),
    supabase
      .from('mole_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })
      .limit(120),
  ]);

  if (!roomRes.data) return null;
  const room = roomRes.data as MoleRoomRecord;
  const rawPlayers = (playersRes.data || []) as MoleRoomPlayerRecord[];
  const profiles = await fetchProfilesMap(rawPlayers.map((p) => p.user_id));

  let myVoteTargetId: string | null = null;
  if (room.phase === 'voting' || room.phase === 'runoff_voting') {
    const stage = room.phase === 'runoff_voting' ? 2 : 1;
    const { data: voteRow } = await supabase
      .from('mole_votes')
      .select('target_id')
      .eq('room_id', roomId)
      .eq('round_number', room.current_round)
      .eq('vote_stage', stage)
      .eq('voter_id', myUserId)
      .maybeSingle();
    myVoteTargetId = (voteRow as { target_id?: string } | null)?.target_id || null;
  }

  return {
    room,
    players: rawPlayers.map((p) => ({
      ...p,
      profile: profiles.get(p.user_id) || null,
    })),
    myRole: (roleRes.data as MoleMyRoleRecord | null) || null,
    myVoteTargetId,
    messages: (msgRes.data || []) as MoleChatMessage[],
  };
}

export async function fetchMolePlayerStats(userId: string): Promise<MolePlayerStats | null> {
  const { data } = await supabase
    .from('mole_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  return (data as MolePlayerStats | null) || null;
}

export async function fetchMoleMatchHistory(userId: string): Promise<MoleMatchHistoryItem[]> {
  const { data } = await supabase
    .from('mole_match_history')
    .select('*')
    .contains('player_ids', [userId])
    .order('created_at', { ascending: false })
    .limit(12);
  return (data || []) as MoleMatchHistoryItem[];
}

export async function fetchMoleServerWordCount(): Promise<number | null> {
  const { count, error } = await supabase
    .from('mole_words')
    .select('id', { count: 'exact', head: true });
  if (error || typeof count !== 'number') return null;
  return count;
}

export interface MoleRoomSubscriptionHandle {
  sendEmote: (emote: MoleEmoteEvent) => void;
  sendVoiceSignal: (payload: Record<string, unknown>) => void;
  unsubscribe: () => void;
}

export function subscribeToMoleRoom(
  roomId: string,
  myUserId: string,
  callbacks: {
    onRoomOrPlayersChange: () => void;
    onRoleChange: () => void;
    onNewMessage: (msg: MoleChatMessage) => void;
    onEmote: (emote: MoleEmoteEvent) => void;
    onVoiceSignal?: (payload: Record<string, unknown>) => void;
  }
): MoleRoomSubscriptionHandle {
  const channel: RealtimeChannel = supabase
    .channel(`mole-room-${roomId}`, {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mole_rooms', filter: `id=eq.${roomId}` },
      () => callbacks.onRoomOrPlayersChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mole_room_players', filter: `room_id=eq.${roomId}` },
      () => callbacks.onRoomOrPlayersChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mole_player_roles', filter: `user_id=eq.${myUserId}` },
      () => callbacks.onRoleChange()
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mole_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        if (payload.new) {
          callbacks.onNewMessage(payload.new as MoleChatMessage);
        }
      }
    )
    .on('broadcast', { event: 'mole_emote' }, ({ payload }) => {
      if (payload) callbacks.onEmote(payload as MoleEmoteEvent);
    })
    .on('broadcast', { event: 'mole_voice' }, ({ payload }) => {
      if (payload && callbacks.onVoiceSignal) {
        callbacks.onVoiceSignal(payload as Record<string, unknown>);
      }
    })
    .subscribe();

  return {
    sendEmote: (emote) => {
      void channel.send({ type: 'broadcast', event: 'mole_emote', payload: emote });
    },
    sendVoiceSignal: (payload) => {
      void channel.send({ type: 'broadcast', event: 'mole_voice', payload });
    },
    unsubscribe: () => {
      void supabase.removeChannel(channel);
    },
  };
}

export interface IncomingMoleInviteInfo {
  room: MoleRoomRecord;
  host: MolePlayerProfile | null;
}

export function subscribeToIncomingMoleInvites(
  userId: string,
  onInvite: (info: IncomingMoleInviteInfo) => void,
  onRemoved?: (roomId: string) => void
): () => void {
  const loadInvite = async (roomId: string) => {
    const { data: room } = await supabase
      .from('mole_rooms')
      .select('*')
      .eq('id', roomId)
      .eq('status', 'lobby')
      .maybeSingle();
    if (!room) return;
    const profiles = await fetchProfilesMap([(room as MoleRoomRecord).host_id]);
    onInvite({
      room: room as MoleRoomRecord,
      host: profiles.get((room as MoleRoomRecord).host_id) || null,
    });
  };

  // Mevcut bekleyen davetleri kontrol et
  void supabase
    .from('mole_room_players')
    .select('room_id')
    .eq('user_id', userId)
    .eq('status', 'invited')
    .order('joined_at', { ascending: false })
    .limit(1)
    .then(({ data }) => {
      const first = (data || [])[0] as { room_id?: string } | undefined;
      if (first?.room_id) {
        void loadInvite(first.room_id);
      }
    });

  const channel = supabase
    .channel(`mole-invites-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'mole_room_players', filter: `user_id=eq.${userId}` },
      (payload) => {
        const nextRow = payload.new as { room_id?: string; status?: string } | null;
        const oldRow = payload.old as { room_id?: string } | null;
        if (nextRow?.status === 'invited' && nextRow.room_id) {
          void loadInvite(nextRow.room_id);
        } else if (oldRow?.room_id && onRemoved) {
          onRemoved(oldRow.room_id);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
