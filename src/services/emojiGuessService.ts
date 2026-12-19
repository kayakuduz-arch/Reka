import type { RealtimeChannel } from '@supabase/supabase-js';
import { pickFallbackEmojiWord } from '../games/emojiguess/emojiGuessEngine';
import type {
  EmojiGuessDifficultyFilter,
  EmojiGuessMatchHistoryItem,
  EmojiGuessMessageRecord,
  EmojiGuessNarratorSecretRecord,
  EmojiGuessOpenRoomItem,
  EmojiGuessPlayerProfile,
  EmojiGuessPlayerStats,
  EmojiGuessRoomPlayerRecord,
  EmojiGuessRoomRecord,
  EmojiGuessRoomSettings,
} from '../games/emojiguess/types';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { createOrGetDirectConversation, sendChatMessage } from './messagingService';
import { supabase } from './supabaseClient';

export function formatEmojiGuessErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    (lower.includes('emojiguess_') || lower.includes('pgrst202') || lower.includes('pgrst205')) &&
    (lower.includes('does not exist') ||
      lower.includes('schema cache') ||
      lower.includes('could not find'))
  ) {
    return 'Emoji Anlat ve Tahmin Et veritabanı kurulumu (076_reka_emojiguess_game.sql ve 077_reka_emojiguess_words_seed.sql) henüz Supabase sunucusunda çalıştırılmamış. SQL Editor üzerinden uygulayıp tekrar dene.';
  }
  if (raw && raw.length > 3 && !lower.includes('network') && !lower.includes('failed to fetch')) {
    return raw;
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Bağlantı zayıf görünüyor. İnternetini kontrol edip tekrar dene.';
  }
  return 'Emoji Anlat bağlantısında geçici bir sorun oluştu. Lütfen tekrar dene.';
}

async function fetchProfilesMap(userIds: string[]): Promise<Map<string, EmojiGuessPlayerProfile>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, EmojiGuessPlayerProfile>();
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

export async function createEmojiGuessRoom(
  settings: EmojiGuessRoomSettings
): Promise<EmojiGuessRoomRecord> {
  const { data, error } = await supabase.rpc('emojiguess_create_room', {
    p_max_players: settings.maxPlayers,
    p_visibility: settings.visibility,
    p_category_ids: settings.categoryIds,
    p_turn_seconds: settings.turnSeconds,
    p_total_rounds: settings.totalRounds,
    p_difficulty: settings.difficulty,
    p_target_score: settings.targetScore,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function updateEmojiGuessSettings(
  roomId: string,
  partial: Partial<EmojiGuessRoomSettings>
): Promise<EmojiGuessRoomRecord> {
  const { data, error } = await supabase.rpc('emojiguess_update_settings', {
    p_room_id: roomId,
    p_max_players: partial.maxPlayers ?? null,
    p_visibility: partial.visibility ?? null,
    p_category_ids: partial.categoryIds ?? null,
    p_turn_seconds: partial.turnSeconds ?? null,
    p_total_rounds: partial.totalRounds ?? null,
    p_difficulty: partial.difficulty ?? null,
    p_target_score: partial.targetScore ?? null,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function listOpenEmojiGuessRooms(): Promise<EmojiGuessOpenRoomItem[]> {
  const { data, error } = await supabase.rpc('emojiguess_list_open_rooms');
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  const rows = (data || []) as EmojiGuessOpenRoomItem[];
  const profiles = await fetchProfilesMap(rows.map((r) => r.host_id));
  return rows.map((r) => ({
    ...r,
    player_count: Number(r.player_count || 0),
    host: profiles.get(r.host_id) || null,
  }));
}

export async function joinEmojiGuessRoom(params: {
  roomId?: string;
  roomCode?: string;
}): Promise<EmojiGuessRoomRecord> {
  const { data, error } = await supabase.rpc('emojiguess_join_room', {
    p_room_id: params.roomId ?? null,
    p_room_code: params.roomCode ? params.roomCode.trim().toUpperCase() : null,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function joinRandomEmojiGuessRoom(): Promise<EmojiGuessRoomRecord> {
  const { data, error } = await supabase.rpc('emojiguess_join_random_room');
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function invitePlayerToEmojiGuessRoom(
  roomId: string,
  roomCode: string,
  targetUserId: string,
  senderId: string,
  senderName: string,
  senderUsername: string,
  categoryCount: number,
  maxPlayers: number
): Promise<void> {
  const { error } = await supabase.rpc('emojiguess_invite_player', {
    p_room_id: roomId,
    p_target_user_id: targetUserId,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));

  try {
    const convId = await createOrGetDirectConversation(targetUserId);
    if (convId) {
      await sendChatMessage({
        conversationId: convId,
        senderId,
        body: `😎 ${senderName} seni Emoji Anlat ve Tahmin Et odasına davet etti! Oda Kodu: ${roomCode}`,
        metadata: {
          reka_game_card: {
            kind: 'emojiguess_invite',
            roomId,
            roomCode,
            hostName: senderName,
            inviterId: senderId,
            inviterUsername: senderUsername,
            categoryCount,
            maxPlayers,
          },
        },
      });
    }
  } catch {
    // Canlı oda daveti zaten gönderildi
  }
}

export async function declineEmojiGuessInvite(roomId: string): Promise<void> {
  await supabase.rpc('emojiguess_decline_invite', { p_room_id: roomId });
}

export async function setEmojiGuessReady(roomId: string, ready: boolean): Promise<void> {
  const { error } = await supabase.rpc('emojiguess_set_ready', {
    p_room_id: roomId,
    p_ready: ready,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
}

export async function startEmojiGuessGame(
  roomId: string,
  categoryIds: string[],
  difficulty: EmojiGuessDifficultyFilter,
  usedWordIds: string[] = []
): Promise<EmojiGuessRoomRecord> {
  const fb = await pickFallbackEmojiWord(categoryIds, difficulty, usedWordIds);
  const { data, error } = await supabase.rpc('emojiguess_start_game', {
    p_room_id: roomId,
    p_fallback_word: fb.word,
    p_fallback_cat: fb.categoryId,
    p_fallback_diff: fb.difficulty,
    p_fallback_word_id: fb.id,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function sendEmojiGuessCombo(
  roomId: string,
  emojis: string[]
): Promise<EmojiGuessRoomRecord> {
  const { data, error } = await supabase.rpc('emojiguess_send_emojis', {
    p_room_id: roomId,
    p_emojis: emojis,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function submitEmojiGuessAnswer(
  roomId: string,
  guess: string,
  senderName: string
): Promise<{ status: string; points?: number; rank?: number }> {
  const { data, error } = await supabase.rpc('emojiguess_submit_guess', {
    p_room_id: roomId,
    p_guess: guess,
    p_sender_name: senderName,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return (data || { status: 'wrong' }) as { status: string; points?: number; rank?: number };
}

export async function advanceEmojiGuessTurn(
  roomId: string,
  categoryIds: string[],
  difficulty: EmojiGuessDifficultyFilter,
  usedWordIds: string[],
  force = false
): Promise<EmojiGuessRoomRecord> {
  const fb = await pickFallbackEmojiWord(categoryIds, difficulty, usedWordIds);
  const { data, error } = await supabase.rpc('emojiguess_advance_turn', {
    p_room_id: roomId,
    p_fallback_word: fb.word,
    p_fallback_cat: fb.categoryId,
    p_fallback_diff: fb.difficulty,
    p_fallback_word_id: fb.id,
    p_force: force,
  });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function restartEmojiGuessMatch(roomId: string): Promise<EmojiGuessRoomRecord> {
  const { data, error } = await supabase.rpc('emojiguess_restart_match', { p_room_id: roomId });
  if (error) throw new Error(formatEmojiGuessErrorMessage(error));
  return data as EmojiGuessRoomRecord;
}

export async function heartbeatEmojiGuessRoom(roomId: string): Promise<void> {
  await supabase.rpc('emojiguess_heartbeat', { p_room_id: roomId });
}

export async function leaveEmojiGuessRoom(roomId: string): Promise<void> {
  await supabase.rpc('emojiguess_leave_room', { p_room_id: roomId });
}

export interface EmojiGuessRoomSnapshot {
  room: EmojiGuessRoomRecord;
  players: EmojiGuessRoomPlayerRecord[];
  narratorSecret: EmojiGuessNarratorSecretRecord | null;
  messages: EmojiGuessMessageRecord[];
}

export async function fetchEmojiGuessSnapshot(
  roomId: string,
  myUserId: string
): Promise<EmojiGuessRoomSnapshot | null> {
  const [roomRes, playersRes, secretRes, msgRes] = await Promise.all([
    supabase.from('emojiguess_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('emojiguess_room_players')
      .select('*')
      .eq('room_id', roomId)
      .in('status', ['joined', 'invited'])
      .order('seat_index', { ascending: true }),
    supabase
      .from('emojiguess_narrator_secret')
      .select('*')
      .eq('room_id', roomId)
      .eq('narrator_id', myUserId)
      .maybeSingle(),
    supabase
      .from('emojiguess_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })
      .limit(160),
  ]);

  if (!roomRes.data) return null;
  const rawPlayers = (playersRes.data || []) as EmojiGuessRoomPlayerRecord[];
  const profiles = await fetchProfilesMap(rawPlayers.map((p) => p.user_id));

  return {
    room: roomRes.data as EmojiGuessRoomRecord,
    players: rawPlayers.map((p) => ({
      ...p,
      profile: profiles.get(p.user_id) || null,
    })),
    narratorSecret: (secretRes.data as EmojiGuessNarratorSecretRecord | null) || null,
    messages: (msgRes.data || []) as EmojiGuessMessageRecord[],
  };
}

export async function fetchEmojiGuessPlayerStats(
  userId: string
): Promise<EmojiGuessPlayerStats | null> {
  const { data } = await supabase
    .from('emojiguess_player_stats')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  return (data as EmojiGuessPlayerStats | null) || null;
}

export async function fetchEmojiGuessMatchHistory(
  userId: string
): Promise<EmojiGuessMatchHistoryItem[]> {
  const { data } = await supabase
    .from('emojiguess_match_history')
    .select('*')
    .contains('player_ids', [userId])
    .order('created_at', { ascending: false })
    .limit(12);
  return (data || []) as EmojiGuessMatchHistoryItem[];
}

export function subscribeToEmojiGuessRoom(
  roomId: string,
  myUserId: string,
  callbacks: {
    onStateChange: () => void;
    onNewMessage: (msg: EmojiGuessMessageRecord) => void;
  }
): () => void {
  const channel: RealtimeChannel = supabase
    .channel(`eg-room-${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'emojiguess_rooms', filter: `id=eq.${roomId}` },
      () => callbacks.onStateChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'emojiguess_room_players', filter: `room_id=eq.${roomId}` },
      () => callbacks.onStateChange()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'emojiguess_narrator_secret',
        filter: `narrator_id=eq.${myUserId}`,
      },
      () => callbacks.onStateChange()
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'emojiguess_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        if (payload.new) callbacks.onNewMessage(payload.new as EmojiGuessMessageRecord);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export interface IncomingEmojiGuessInviteInfo {
  room: EmojiGuessRoomRecord;
  host: EmojiGuessPlayerProfile | null;
}

export function subscribeToIncomingEmojiGuessInvites(
  userId: string,
  onInvite: (info: IncomingEmojiGuessInviteInfo) => void,
  onRemoved?: (roomId: string) => void
): () => void {
  const loadInvite = async (roomId: string) => {
    const { data: room } = await supabase
      .from('emojiguess_rooms')
      .select('*')
      .eq('id', roomId)
      .eq('status', 'lobby')
      .maybeSingle();
    if (!room) return;
    const profiles = await fetchProfilesMap([(room as EmojiGuessRoomRecord).host_id]);
    onInvite({
      room: room as EmojiGuessRoomRecord,
      host: profiles.get((room as EmojiGuessRoomRecord).host_id) || null,
    });
  };

  void supabase
    .from('emojiguess_room_players')
    .select('room_id')
    .eq('user_id', userId)
    .eq('status', 'invited')
    .order('joined_at', { ascending: false })
    .limit(1)
    .then(({ data }) => {
      const first = (data || [])[0] as { room_id?: string } | undefined;
      if (first?.room_id) void loadInvite(first.room_id);
    });

  const channel = supabase
    .channel(`eg-invites-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'emojiguess_room_players', filter: `user_id=eq.${userId}` },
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
