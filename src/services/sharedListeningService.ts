import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  MAX_PLAYLIST_TRACKS,
  type MusicInvite,
  type MusicPlaylist,
  type MusicPlaylistItem,
  type MusicTrack,
  type ParticipantConnectionState,
  type PlaybackCommandType,
  type PlaylistShare,
  type SharedListeningParticipant,
  type SharedListeningQueueItem,
  type SharedListeningSession,
  type SharedSourceMode,
} from '../types/sharedListening';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { sendChatMessage } from './messagingService';
import { supabase } from './supabaseClient';

// ============================================================================
// YARDIMCILAR
// ============================================================================

function isMissingSchemaErr(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function normalizeTrack(raw: unknown): MusicTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim();
  const title = String(r.title || '').trim();
  if (!id || !title) return null;
  const provider =
    r.provider === 'reka_licensed' ||
    r.provider === 'audius' ||
    r.provider === 'jamendo' ||
    r.provider === 'catalog_preview'
      ? r.provider
      : r.streamUrl
        ? 'audius'
        : 'catalog_preview';
  return {
    id,
    provider,
    title,
    artist: String(r.artist || 'Sanatçı'),
    artistId: typeof r.artistId === 'string' ? r.artistId : null,
    album: typeof r.album === 'string' ? r.album : null,
    albumId: typeof r.albumId === 'string' ? r.albumId : null,
    coverUrl: typeof r.coverUrl === 'string' ? r.coverUrl : null,
    durationMs: Math.max(1000, Number(r.durationMs || 30_000)),
    streamUrl: typeof r.streamUrl === 'string' ? r.streamUrl : null,
    previewUrl: typeof r.previewUrl === 'string' ? r.previewUrl : null,
    isFullLength: Boolean(r.isFullLength && r.streamUrl),
    externalUrl: typeof r.externalUrl === 'string' ? r.externalUrl : null,
  };
}

function mapSessionRow(row: Record<string, unknown>): SharedListeningSession {
  return {
    id: String(row.id),
    conversation_id: String(row.conversation_id),
    user_a: String(row.user_a),
    user_b: String(row.user_b),
    status: (row.status as SharedListeningSession['status']) || 'waiting',
    source_mode: (row.source_mode as SharedSourceMode) || 'chat',
    current_track: normalizeTrack(row.current_track),
    current_track_index: Number(row.current_track_index || 0),
    playback_state: (row.playback_state as SharedListeningSession['playback_state']) || 'paused',
    position_ms: Math.max(0, Number(row.position_ms || 0)),
    playback_started_at: String(row.playback_started_at || new Date().toISOString()),
    command_seq: Number(row.command_seq || 0),
    last_command_by: (row.last_command_by as string | null) ?? null,
    last_command_type: String(row.last_command_type || 'init'),
    server_updated_at: String(row.server_updated_at || new Date().toISOString()),
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

// ============================================================================
// 1. SUNUCU SAAT KAYMASI KALİBRASYONU
// ============================================================================

export async function sampleServerClockOffsetMs(): Promise<number> {
  const t0 = Date.now();
  try {
    const { data, error } = await supabase.rpc('get_reka_server_time_ms');
    const t1 = Date.now();
    if (error || typeof data !== 'number') return 0;
    const rttHalf = Math.round((t1 - t0) / 2);
    const estimatedServerNow = data + rttHalf;
    return estimatedServerNow - t1;
  } catch {
    return 0;
  }
}

// ============================================================================
// 2. KULLANICI MÜZİK KÜTÜPHANESİ (Beğenilen & Son Dinlenen)
// ============================================================================

const LIKED_KEY = (uid: string) => `reka_sl_liked_v1_${uid}`;
const RECENT_KEY = (uid: string) => `reka_sl_recent_v1_${uid}`;

export async function fetchUserMusicLibrary(userId: string): Promise<{
  liked: MusicTrack[];
  recent: MusicTrack[];
}> {
  const localLiked = readLocal<MusicTrack[]>(LIKED_KEY(userId), []);
  const localRecent = readLocal<MusicTrack[]>(RECENT_KEY(userId), []);

  try {
    const { data, error } = await supabase
      .from('user_music_library')
      .select('kind, track_json, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(120);

    if (error) {
      return { liked: localLiked, recent: localRecent };
    }

    const liked: MusicTrack[] = [];
    const recent: MusicTrack[] = [];
    for (const row of data || []) {
      const tr = normalizeTrack(row.track_json);
      if (!tr) continue;
      if (row.kind === 'liked') liked.push(tr);
      else if (row.kind === 'recent') recent.push(tr);
    }

    writeLocal(LIKED_KEY(userId), liked);
    writeLocal(RECENT_KEY(userId), recent.slice(0, 40));
    return { liked, recent: recent.slice(0, 40) };
  } catch {
    return { liked: localLiked, recent: localRecent };
  }
}

export async function toggleLikedTrack(userId: string, track: MusicTrack): Promise<MusicTrack[]> {
  const current = readLocal<MusicTrack[]>(LIKED_KEY(userId), []);
  const exists = current.some((t) => t.id === track.id);
  const next = exists ? current.filter((t) => t.id !== track.id) : [track, ...current].slice(0, 100);
  writeLocal(LIKED_KEY(userId), next);

  try {
    if (exists) {
      await supabase
        .from('user_music_library')
        .delete()
        .eq('user_id', userId)
        .eq('kind', 'liked')
        .eq('track_id', track.id);
    } else {
      await supabase.from('user_music_library').upsert(
        {
          user_id: userId,
          kind: 'liked',
          track_id: track.id,
          provider: track.provider,
          track_json: track,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,kind,track_id' }
      );
    }
  } catch {
    // local state already updated
  }
  return next;
}

export async function recordRecentTrack(userId: string, track: MusicTrack): Promise<MusicTrack[]> {
  const current = readLocal<MusicTrack[]>(RECENT_KEY(userId), []);
  const next = [track, ...current.filter((t) => t.id !== track.id)].slice(0, 40);
  writeLocal(RECENT_KEY(userId), next);

  try {
    await supabase.from('user_music_library').upsert(
      {
        user_id: userId,
        kind: 'recent',
        track_id: track.id,
        provider: track.provider,
        track_json: track,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,kind,track_id' }
    );
  } catch {
    // ignore
  }
  return next;
}

// ============================================================================
// 3. ÇALMA LİSTELERİ (MAKS 50 ŞARKI, KAPAK YÜKLEME, SIRALAMA, PAYLAŞIM)
// ============================================================================

async function hydratePlaylists(rows: Array<Record<string, unknown>>): Promise<MusicPlaylist[]> {
  if (!rows.length) return [];
  const plIds = rows.map((r) => String(r.id));
  const ownerIds = Array.from(new Set(rows.map((r) => String(r.owner_id))));

  const [itemsRes, profsRes] = await Promise.all([
    supabase
      .from('music_playlist_items')
      .select('*')
      .in('playlist_id', plIds)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, avatar_path')
      .in('id', ownerIds),
  ]);

  const ownerMap = new Map<
    string,
    { username: string; display_name: string; avatar_url: string | null }
  >();
  for (const p of profsRes.data || []) {
    ownerMap.set(String(p.id), {
      username: String(p.username || 'reka'),
      display_name: String(p.display_name || p.username || 'Reka'),
      avatar_url: resolveAvatarUrl({
        avatar_path: (p.avatar_path as string | null) ?? null,
        avatar_url: (p.avatar_url as string | null) ?? null,
      }),
    });
  }

  const itemsByPl = new Map<string, MusicPlaylistItem[]>();
  for (const raw of itemsRes.data || []) {
    const tr = normalizeTrack(raw.track_json);
    if (!tr) continue;
    const pid = String(raw.playlist_id);
    const list = itemsByPl.get(pid) || [];
    list.push({
      id: String(raw.id),
      playlist_id: pid,
      position: Number(raw.position || 0),
      track_id: String(raw.track_id),
      provider: tr.provider,
      track: tr,
      added_by: String(raw.added_by),
      created_at: String(raw.created_at),
    });
    itemsByPl.set(pid, list);
  }

  return rows.map((r) => {
    const id = String(r.id);
    const owner = ownerMap.get(String(r.owner_id));
    const items = itemsByPl.get(id) || [];
    return {
      id,
      owner_id: String(r.owner_id),
      owner_username: owner?.username,
      owner_display_name: owner?.display_name,
      owner_avatar_url: owner?.avatar_url ?? null,
      title: String(r.title || 'Çalma Listesi'),
      description: String(r.description || ''),
      cover_url: (r.cover_url as string | null) ?? items[0]?.track.coverUrl ?? null,
      is_public: Boolean(r.is_public),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
      items,
      track_count: items.length,
    };
  });
}

export async function fetchMyMusicPlaylists(userId: string): Promise<MusicPlaylist[]> {
  const { data, error } = await supabase
    .from('music_playlists')
    .select('*')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    if (isMissingSchemaErr(error)) return [];
    throw new Error(error.message || 'Çalma listeleri yüklenemedi.');
  }
  return hydratePlaylists((data || []) as Array<Record<string, unknown>>);
}

export async function fetchMusicPlaylistById(playlistId: string): Promise<MusicPlaylist | null> {
  const { data, error } = await supabase
    .from('music_playlists')
    .select('*')
    .eq('id', playlistId)
    .maybeSingle();

  if (error || !data) return null;
  const list = await hydratePlaylists([data as Record<string, unknown>]);
  return list[0] || null;
}

export async function fetchPeerSharedPlaylists(
  conversationId: string,
  myUserId: string
): Promise<PlaylistShare[]> {
  const { data, error } = await supabase
    .from('playlist_shares')
    .select('*')
    .eq('conversation_id', conversationId)
    .neq('shared_by', myUserId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data || data.length === 0) return [];
  const plIds = Array.from(new Set(data.map((s) => String(s.playlist_id))));
  const { data: plRows } = await supabase.from('music_playlists').select('*').in('id', plIds);
  const hydrated = await hydratePlaylists((plRows || []) as Array<Record<string, unknown>>);
  const map = new Map(hydrated.map((p) => [p.id, p]));

  return data
    .map((s) => ({
      id: String(s.id),
      playlist_id: String(s.playlist_id),
      conversation_id: String(s.conversation_id),
      message_id: (s.message_id as string | null) ?? null,
      shared_by: String(s.shared_by),
      shared_with: String(s.shared_with),
      created_at: String(s.created_at),
      playlist: map.get(String(s.playlist_id)),
    }))
    .filter((s) => Boolean(s.playlist));
}

export async function uploadPlaylistCoverImage(userId: string, file: File | Blob): Promise<string> {
  const ext = file instanceof File ? file.name.split('.').pop()?.toLowerCase() || 'jpg' : 'jpg';
  const path = `${userId}/playlist_cover_${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('post-media').upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: true,
  });
  if (error) throw new Error('Kapak görseli yüklenemedi: ' + error.message);
  return supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl;
}

export async function createMusicPlaylist(params: {
  ownerId: string;
  title: string;
  description?: string;
  coverUrl?: string | null;
  initialTrack?: MusicTrack | null;
}): Promise<MusicPlaylist> {
  const { data, error } = await supabase
    .from('music_playlists')
    .insert({
      owner_id: params.ownerId,
      title: params.title.trim(),
      description: (params.description || '').trim(),
      cover_url: params.coverUrl ?? params.initialTrack?.coverUrl ?? null,
      is_public: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (isMissingSchemaErr(error)) {
      throw new Error(
        'Beraber Dinle & Çalma Listeleri için 063_reka_shared_listening_15_lite.sql dosyasını Supabase SQL Editor üzerinde çalıştırmalısın.'
      );
    }
    throw new Error(error?.message || 'Çalma listesi oluşturulamadı.');
  }

  if (params.initialTrack) {
    await addTrackToMusicPlaylist(String(data.id), params.ownerId, params.initialTrack);
  }

  const hydrated = await fetchMusicPlaylistById(String(data.id));
  if (!hydrated) throw new Error('Çalma listesi okunamadı.');
  return hydrated;
}

export async function updateMusicPlaylistMeta(
  playlistId: string,
  patch: { title?: string; description?: string; cover_url?: string | null }
): Promise<void> {
  const { error } = await supabase
    .from('music_playlists')
    .update({
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.cover_url !== undefined ? { cover_url: patch.cover_url } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', playlistId);

  if (error) throw new Error(error.message || 'Çalma listesi güncellenemedi.');
}

export async function deleteMusicPlaylist(playlistId: string): Promise<void> {
  const { error } = await supabase.from('music_playlists').delete().eq('id', playlistId);
  if (error) throw new Error(error.message || 'Çalma listesi silinemedi.');
}

export async function addTrackToMusicPlaylist(
  playlistId: string,
  userId: string,
  track: MusicTrack
): Promise<void> {
  const { count } = await supabase
    .from('music_playlist_items')
    .select('id', { count: 'exact', head: true })
    .eq('playlist_id', playlistId);

  if ((count || 0) >= MAX_PLAYLIST_TRACKS) {
    throw new Error(`Bir çalma listesinde en fazla ${MAX_PLAYLIST_TRACKS} şarkı bulunabilir.`);
  }

  const { error } = await supabase.from('music_playlist_items').insert({
    playlist_id: playlistId,
    position: count || 0,
    track_id: track.id,
    provider: track.provider,
    track_json: track,
    added_by: userId,
  });

  if (error) {
    if ((error.message || '').includes('MAX_PLAYLIST_TRACKS_50')) {
      throw new Error(`Bir çalma listesinde en fazla ${MAX_PLAYLIST_TRACKS} şarkı bulunabilir.`);
    }
    throw new Error(error.message || 'Şarkı çalma listesine eklenemedi.');
  }

  await supabase
    .from('music_playlists')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', playlistId);
}

export async function removeTrackFromMusicPlaylist(itemId: string): Promise<void> {
  const { error } = await supabase.from('music_playlist_items').delete().eq('id', itemId);
  if (error) throw new Error(error.message || 'Şarkı listeden çıkarılamadı.');
}

export async function reorderMusicPlaylistItems(
  playlistId: string,
  orderedItemIds: string[]
): Promise<void> {
  await Promise.all(
    orderedItemIds.map((id, idx) =>
      supabase
        .from('music_playlist_items')
        .update({ position: idx })
        .eq('id', id)
        .eq('playlist_id', playlistId)
    )
  );
  await supabase
    .from('music_playlists')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', playlistId);
}

export async function shareTrackToDirectChat(params: {
  conversationId: string;
  senderId: string;
  track: MusicTrack;
}): Promise<void> {
  await sendChatMessage({
    conversationId: params.conversationId,
    senderId: params.senderId,
    messageType: 'music',
    body: `${params.track.title} — ${params.track.artist}`,
    metadata: {
      trackId: params.track.id,
      provider: params.track.provider,
      title: params.track.title,
      artist: params.track.artist,
      album: params.track.album || undefined,
      coverUrl: params.track.coverUrl || undefined,
      durationMs: params.track.durationMs,
      streamUrl: params.track.streamUrl || undefined,
      previewUrl: params.track.previewUrl || undefined,
      isFullLength: params.track.isFullLength,
      externalUrl: params.track.externalUrl || undefined,
      shared_listening_track: params.track,
    },
  });
}

export async function sharePlaylistToDirectChat(params: {
  conversationId: string;
  senderId: string;
  peerUserId: string;
  playlist: MusicPlaylist;
}): Promise<void> {
  const msg = await sendChatMessage({
    conversationId: params.conversationId,
    senderId: params.senderId,
    messageType: 'music',
    body: `Çalma Listesi: ${params.playlist.title}`,
    metadata: {
      playlist_card: true,
      playlistId: params.playlist.id,
      title: params.playlist.title,
      description: params.playlist.description,
      coverUrl: params.playlist.cover_url || params.playlist.items[0]?.track.coverUrl || undefined,
      ownerUsername: params.playlist.owner_username || 'reka',
      ownerDisplayName: params.playlist.owner_display_name || 'Reka',
      trackCount: params.playlist.items.length,
      previewTracks: params.playlist.items.slice(0, 50).map((it) => it.track),
    },
  });

  try {
    await supabase.from('playlist_shares').insert({
      playlist_id: params.playlist.id,
      conversation_id: params.conversationId,
      message_id: msg.id,
      shared_by: params.senderId,
      shared_with: params.peerUserId,
    });
  } catch {
    // ignore if table not created yet
  }
}

// ============================================================================
// 4. ORTAK DİNLEME OTURUMU & DAVET RPC'LERİ
// ============================================================================

export async function createOrInviteSharedListening(params: {
  conversationId: string;
  peerUserId: string;
  sourceMode: SharedSourceMode;
  track?: MusicTrack | null;
  queueTracks?: MusicTrack[];
  playlistId?: string | null;
  playlistTitle?: string | null;
}): Promise<{
  session: SharedListeningSession;
  inviteId: string;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('create_or_invite_shared_listening', {
    p_conversation_id: params.conversationId,
    p_peer_user_id: params.peerUserId,
    p_source_mode: params.sourceMode,
    p_track_json: params.track || null,
    p_queue_tracks: params.queueTracks || (params.track ? [params.track] : []),
    p_playlist_id: params.playlistId || null,
    p_playlist_title: params.playlistTitle || null,
  });

  if (error || !data) {
    if (isMissingSchemaErr(error)) {
      throw new Error(
        'Beraber Dinle sistemi için 063_reka_shared_listening_15_lite.sql dosyasını Supabase SQL Editor üzerinde çalıştırmalısın.'
      );
    }
    throw new Error(error?.message || 'Beraber Dinle oturumu başlatılamadı.');
  }

  const res = data as {
    session: Record<string, unknown>;
    invite_id: string;
    server_time_ms: number;
  };
  return {
    session: mapSessionRow(res.session),
    inviteId: String(res.invite_id),
    serverTimeMs: Number(res.server_time_ms || Date.now()),
  };
}

export async function respondSharedListeningInvite(
  inviteId: string,
  accept: boolean
): Promise<{
  accepted: boolean;
  session: SharedListeningSession | null;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('respond_shared_listening_invite', {
    p_invite_id: inviteId,
    p_accept: accept,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Davet yanıtlanamadı.');
  }

  const res = data as {
    accepted: boolean;
    session: Record<string, unknown> | null;
    server_time_ms: number;
  };
  return {
    accepted: Boolean(res.accepted),
    session: res.session ? mapSessionRow(res.session) : null,
    serverTimeMs: Number(res.server_time_ms || Date.now()),
  };
}

export async function applySharedListeningCommand(
  sessionId: string,
  commandType: PlaybackCommandType,
  payload: Record<string, unknown> = {}
): Promise<{
  session: SharedListeningSession;
  serverTimeMs: number;
}> {
  const { data, error } = await supabase.rpc('apply_shared_listening_command', {
    p_session_id: sessionId,
    p_command_type: commandType,
    p_payload: payload,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Oynatma komutu uygulanamadı.');
  }

  const res = data as {
    session: Record<string, unknown>;
    server_time_ms: number;
  };
  return {
    session: mapSessionRow(res.session),
    serverTimeMs: Number(res.server_time_ms || Date.now()),
  };
}

export async function fetchSharedSessionById(
  sessionId: string
): Promise<SharedListeningSession | null> {
  const { data, error } = await supabase
    .from('shared_listening_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();

  if (error || !data) return null;
  return mapSessionRow(data as Record<string, unknown>);
}

export async function fetchActiveSessionForConversation(
  conversationId: string,
  currentUserId?: string
): Promise<SharedListeningSession | null> {
  const { data, error } = await supabase
    .from('shared_listening_sessions')
    .select('*')
    .eq('conversation_id', conversationId)
    .in('status', ['waiting', 'active'])
    .order('server_updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  const mapped = mapSessionRow(data as Record<string, unknown>);

  // Kullanıcı bu oturumdan zaten ayrıldıysa tekrar bağlama!
  if (currentUserId) {
    const { data: part } = await supabase
      .from('shared_listening_participants')
      .select('connection_state')
      .eq('session_id', mapped.id)
      .eq('user_id', currentUserId)
      .maybeSingle();
    if (part && (part as { connection_state?: string }).connection_state === 'left') {
      return null;
    }
  }

  return mapped;
}

export async function fetchSessionQueue(sessionId: string): Promise<SharedListeningQueueItem[]> {
  const { data, error } = await supabase
    .from('shared_listening_queue')
    .select('*')
    .eq('session_id', sessionId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });

  if (error || !data) return [];
  const items: SharedListeningQueueItem[] = [];
  for (const r of data) {
    const tr = normalizeTrack(r.track_json);
    if (!tr) continue;
    items.push({
      id: String(r.id),
      session_id: String(r.session_id),
      position: Number(r.position || 0),
      track_id: String(r.track_id),
      track: tr,
      added_by: String(r.added_by),
      added_by_username: String(r.added_by_username || ''),
      added_by_avatar: (r.added_by_avatar as string | null) ?? null,
      created_at: String(r.created_at),
    });
  }
  return items;
}

export async function fetchSessionParticipants(
  sessionId: string
): Promise<SharedListeningParticipant[]> {
  const { data, error } = await supabase
    .from('shared_listening_participants')
    .select('*')
    .eq('session_id', sessionId);

  if (error || !data) return [];
  return data as SharedListeningParticipant[];
}

export async function updateParticipantConnectionState(
  sessionId: string,
  userId: string,
  state: ParticipantConnectionState
): Promise<void> {
  try {
    await supabase
      .from('shared_listening_participants')
      .update({
        connection_state: state,
        last_heartbeat_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
      .eq('user_id', userId);
  } catch {
    // ignore
  }
}

export async function fetchPendingMusicInvites(userId: string): Promise<MusicInvite[]> {
  const { data, error } = await supabase
    .from('music_invites')
    .select('*')
    .eq('invitee_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error || !data || data.length === 0) return [];
  const inviterIds = Array.from(new Set(data.map((i) => String(i.inviter_id))));
  const { data: profs } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, avatar_path')
    .in('id', inviterIds);

  const profMap = new Map<
    string,
    { id: string; username: string; display_name: string; avatar_url: string | null }
  >();
  for (const p of profs || []) {
    profMap.set(String(p.id), {
      id: String(p.id),
      username: String(p.username || 'reka'),
      display_name: String(p.display_name || p.username || 'Reka'),
      avatar_url: resolveAvatarUrl({
        avatar_path: (p.avatar_path as string | null) ?? null,
        avatar_url: (p.avatar_url as string | null) ?? null,
      }),
    });
  }

  return data.map((row) => ({
    id: String(row.id),
    session_id: String(row.session_id),
    conversation_id: String(row.conversation_id),
    inviter_id: String(row.inviter_id),
    invitee_id: String(row.invitee_id),
    invite_kind: row.invite_kind === 'playlist' ? 'playlist' : 'track',
    track: normalizeTrack(row.track_json),
    playlist_id: (row.playlist_id as string | null) ?? null,
    playlist_title: (row.playlist_title as string | null) ?? null,
    status: row.status as MusicInvite['status'],
    created_at: String(row.created_at),
    inviter: profMap.get(String(row.inviter_id)),
  }));
}

export async function fetchPeerMiniProfile(userId: string): Promise<{
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
} | null> {
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, avatar_path')
    .eq('id', userId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    username: String(data.username || 'reka'),
    display_name: String(data.display_name || data.username || 'Reka'),
    avatar_url: resolveAvatarUrl({
      avatar_path: (data.avatar_path as string | null) ?? null,
      avatar_url: (data.avatar_url as string | null) ?? null,
    }),
  };
}

// ============================================================================
// 5. GERÇEK ZAMANLI KONTROL KANALLARI (Yalnızca küçük kontrol mesajları!)
// ============================================================================

let slChanSeq = 0;

export function subscribeToSharedSessionRealtime(params: {
  sessionId: string;
  onSessionUpdate: (session: SharedListeningSession) => void;
  onQueueChange: () => void;
  onParticipantsChange: () => void;
  onChannelStatus?: (status: string) => void;
}): () => void {
  slChanSeq += 1;
  const ch: RealtimeChannel = supabase.channel(`reka-sl-sess:${params.sessionId}:${slChanSeq}`);

  ch.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'shared_listening_sessions',
      filter: `id=eq.${params.sessionId}`,
    },
    (payload) => {
      if (payload.new && typeof payload.new === 'object') {
        params.onSessionUpdate(mapSessionRow(payload.new as Record<string, unknown>));
      }
    }
  )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'shared_listening_queue',
        filter: `session_id=eq.${params.sessionId}`,
      },
      () => params.onQueueChange()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'shared_listening_participants',
        filter: `session_id=eq.${params.sessionId}`,
      },
      () => params.onParticipantsChange()
    )
    .subscribe((status) => {
      params.onChannelStatus?.(status);
    });

  return () => {
    void supabase.removeChannel(ch);
  };
}

export function subscribeToIncomingMusicInvites(
  userId: string,
  onInviteChanged: () => void
): () => void {
  slChanSeq += 1;
  const ch: RealtimeChannel = supabase.channel(`reka-sl-inv:${userId}:${slChanSeq}`);

  ch.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'music_invites',
      filter: `invitee_id=eq.${userId}`,
    },
    () => onInviteChanged()
  ).subscribe();

  return () => {
    void supabase.removeChannel(ch);
  };
}
