import type {
  CallSessionItem,
  ChatMessageItem,
  ChatMessageType,
  ChatThemeId,
  ConversationMemberItem,
  ConversationSummary,
  CustomStickerItem,
  DisappearingTtlSeconds,
  LocationShareItem,
  MessageAttachmentItem,
  MessageDeliveryStatus,
  MessageReactionItem,
  MessageReceiptItem,
  MessageRequestInfo,
  NoteItem,
  NoteMusicTrack,
  PinnedMessageItem,
  ResolvedRekaContent,
  SharedContentType,
  UserMessageSettings,
  UserPresenceInfo,
} from '../types/messaging';
import type { ProfileSummary } from '../types/social';
import { cropImageToBlob, formatRelativeTurkishTime, resolveAvatarUrl } from '../utils/socialUtils';
import { extractProfileWebsiteAndThemeSong } from '../utils/musicCodec';
import { registerUserAvatarFrame } from './profileFrames';
import { registerUserAccountType, resolveAccountType } from './creatorService';
import {
  encodeGroupProfileMeta,
  parseGroupProfileMeta,
} from '../utils/groupProfileCodec';
import { RekaAuthError } from './authService';
import {
  isValidChatFontFamily,
  readLocalChatFontFamily,
  writeLocalChatFontFamily,
} from './chatFontStyles';
import {
  enqueueOfflineMessage,
  getAllChatDrafts,
  getQueuedMessages,
  removeQueuedMessage,
} from './offlineChatQueue';
import { supabase } from './supabaseClient';

const signedChatUrlCache = new Map<string, { url: string; expiresAt: number }>();
const DEVICE_ID_KEY = 'reka_device_instance_id_v1';

// Hesaba özel bellek içi SWR önbelleği (anında açılış için)
const inboxMemoryCache = new Map<string, ConversationSummary[]>();
const notesMemoryCache = new Map<string, NoteItem[]>();
const conversationMemoryCache = new Map<string, ConversationSummary>();
const messagesMemoryCache = new Map<string, { messages: ChatMessageItem[]; hasMore: boolean }>();

export function getCachedInbox(userId: string): ConversationSummary[] | null {
  return inboxMemoryCache.get(userId) ?? null;
}

export function getCachedNotes(userId: string): NoteItem[] | null {
  return notesMemoryCache.get(userId) ?? null;
}

export function getCachedConversation(
  userId: string,
  conversationId: string
): ConversationSummary | null {
  const direct = conversationMemoryCache.get(`${userId}:${conversationId}`);
  if (direct) return direct;
  const inbox = inboxMemoryCache.get(userId);
  return inbox?.find((c) => c.id === conversationId) ?? null;
}

export function getCachedMessages(
  userId: string,
  conversationId: string
): { messages: ChatMessageItem[]; hasMore: boolean } | null {
  return messagesMemoryCache.get(`${userId}:${conversationId}`) ?? null;
}

export function clearMessagingMemoryCache(): void {
  inboxMemoryCache.clear();
  notesMemoryCache.clear();
  conversationMemoryCache.clear();
  messagesMemoryCache.clear();
}

function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev-web';
  }
}

export function generateClientId(prefix = 'msg'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function isMissingChatSchemaError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

function mapChatError(error: unknown, fallback: string): RekaAuthError {
  if (error instanceof RekaAuthError) return error;
  const err = error as { code?: string; message?: string } | null;
  const msg = (err?.message || '').toLowerCase();

  if (isMissingChatSchemaError(err)) {
    return new RekaAuthError(
      'Mesajlaşma veritabanı şeması henüz uygulanmamış. Lütfen 007_reka_v013_lite_messaging_schema.sql migration dosyasını Supabase üzerinde çalıştır.',
      'migration_007_required'
    );
  }
  if (msg.includes('user_blocked')) {
    return new RekaAuthError('Engelleme nedeniyle bu işlem gerçekleştirilemiyor.', 'user_blocked');
  }
  if (msg.includes('request_text_only_before_accept')) {
    return new RekaAuthError(
      'Mesaj isteği kabul edilmeden önce fotoğraf, video, ses kaydı veya arama gönderilemez.',
      'request_text_only'
    );
  }
  if (msg.includes('request_single_message_limit')) {
    return new RekaAuthError(
      'Karşı taraf isteğini kabul edene kadar en fazla 1 metin mesajı gönderebilirsin.',
      'request_limit'
    );
  }
  if (msg.includes('message_requests_disabled')) {
    return new RekaAuthError('Bu kullanıcı mesaj isteklerini kapatmış.', 'requests_disabled');
  }
  if (msg.includes('message_requests_followers_only')) {
    return new RekaAuthError(
      'Bu kullanıcı yalnızca takip ettiği kişilerden mesaj isteği kabul ediyor.',
      'requests_followers_only'
    );
  }
  if (msg.includes('edit_window_expired')) {
    return new RekaAuthError(
      'Mesajlar yalnızca gönderildikten sonraki 15 dakika içinde düzenlenebilir.',
      'edit_expired'
    );
  }
  if (msg.includes('max_conversation_pins_exceeded')) {
    return new RekaAuthError('Bir sohbette en fazla 3 mesaj sabitlenebilir.', 'max_pins');
  }
  if (msg.includes('max_group_members_20') || msg.includes('max_group_members_30')) {
    return new RekaAuthError('Bir grupta en fazla 30 üye bulunabilir.', 'max_members');
  }
  if (msg.includes('admin_required')) {
    return new RekaAuthError('Bu işlem için grup yöneticisi olmalısın.', 'admin_required');
  }
  if (msg.includes('founder_only')) {
    return new RekaAuthError('Bu işlemi yalnızca grubu kuran kişi yapabilir.', 'founder_only');
  }
  if (msg.includes('founder_protected')) {
    return new RekaAuthError('Grubu kuran kişi gruptan çıkarılamaz veya yetkisi alınamaz.', 'founder_protected');
  }
  if (msg.includes('invalid_group_action')) {
    return new RekaAuthError(
      'Bu grup işlemi için Supabase üzerinde 008_reka_v013_beta_group_limit_30.sql dosyasını çalıştır.',
      'invalid_group_action'
    );
  }
  if (msg.includes('rate_limit_exceeded')) {
    return new RekaAuthError('Çok hızlı mesaj gönderiyorsun. Kısa bir süre bekle.', 'rate_limit');
  }
  if (msg.includes('invalid_or_revoked_invite')) {
    return new RekaAuthError('Davet bağlantısı geçersiz veya iptal edilmiş.', 'invalid_invite');
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return new RekaAuthError(
        'Bağlantı yok. İnternet bağlantın geri geldiğinde tekrar dene.',
        'network_error'
      );
    }
    return new RekaAuthError(
      'Sunucuya ulaşılırken geçici bir aktarım hatası oluştu. Lütfen tekrar dene.',
      'upload_or_fetch_error'
    );
  }

  return new RekaAuthError(err?.message || fallback, err?.code || 'chat_error');
}

function toProfileSummary(row: Record<string, unknown>): ProfileSummary {
  const uname = (row.username as string) || 'kullanici';
  const parsed = extractProfileWebsiteAndThemeSong(
    (row.website as string | null) ?? '',
    (row.theme_song as string | null) ?? '',
    (row.banner_path as string | null) ?? null
  );
  registerUserAvatarFrame(uname, parsed.avatarFrameId);
  const resolvedAcctType = resolveAccountType(uname, (row.account_type as string | null) ?? null);
  registerUserAccountType(uname, resolvedAcctType);
  return {
    id: row.id as string,
    username: uname,
    display_name: (row.display_name as string) || uname || 'Reka',
    avatar_url: (row.avatar_url as string | null) ?? null,
    avatar_path: (row.avatar_path as string | null) ?? null,
    banner_path: parsed.bannerPath,
    avatar_frame: parsed.avatarFrameId,
    banner_frame: parsed.bannerFrameId,
    account_type: resolvedAcctType,
    bio: (row.bio as string | null) ?? '',
    website: parsed.website,
    is_private: Boolean(row.is_private),
    resolvedAvatarUrl: resolveAvatarUrl({
      avatar_path: (row.avatar_path as string | null) ?? null,
      avatar_url: (row.avatar_url as string | null) ?? null,
    }),
  };
}

export async function getSignedChatMediaUrl(path: string): Promise<string | null> {
  if (!path) return null;
  const cached = signedChatUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 20_000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from('chat-media')
    .createSignedUrl(path, 900); // 15 dakika kısa süreli özel bağlantı

  if (error || !data?.signedUrl) return null;
  signedChatUrlCache.set(path, {
    url: data.signedUrl,
    expiresAt: Date.now() + 850_000,
  });
  return data.signedUrl;
}

export async function getSignedChatMediaUrlsBatch(
  paths: string[]
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  const now = Date.now();
  const missing: string[] = [];

  for (const p of paths) {
    if (!p) continue;
    const cached = signedChatUrlCache.get(p);
    if (cached && cached.expiresAt > now + 20_000) {
      result.set(p, cached.url);
    } else {
      missing.push(p);
    }
  }

  if (missing.length === 0) return result;

  const { data, error } = await supabase.storage
    .from('chat-media')
    .createSignedUrls(missing, 900);

  if (!error && Array.isArray(data)) {
    for (const item of data) {
      if (item.path && item.signedUrl) {
        signedChatUrlCache.set(item.path, {
          url: item.signedUrl,
          expiresAt: Date.now() + 850_000,
        });
        result.set(item.path, item.signedUrl);
      }
    }
  }
  return result;
}

export async function uploadChatAttachment(
  conversationId: string,
  userId: string,
  fileOrBlob: File | Blob,
  ext: string
): Promise<string> {
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  const rand = Math.random().toString(36).slice(2, 9);
  const path = `${conversationId}/${userId}/${Date.now()}-${rand}.${safeExt}`;

  const rawMime =
    fileOrBlob.type && fileOrBlob.type !== 'application/octet-stream'
      ? fileOrBlob.type.split(';')[0].trim()
      : '';
  const inferredMime =
    rawMime ||
    (safeExt === 'png'
      ? 'image/png'
      : safeExt === 'webp'
        ? 'image/webp'
        : safeExt === 'mp4'
          ? 'video/mp4'
          : safeExt === 'webm'
            ? 'audio/webm'
            : safeExt === 'm4a'
              ? 'audio/mp4'
              : safeExt === 'ogg'
                ? 'audio/ogg'
                : safeExt === 'wav'
                  ? 'audio/wav'
                  : 'image/jpeg');

  // Android WebView content:// File stream hatasını önlemek için veriyi bellekte gerçek Blob'a al
  // (NOT: FormData.append Uint8Array'i metne çevirebilir; mutlaka Blob verilmeli ve upsert: false olmalı!)
  let payload: Blob = fileOrBlob;
  try {
    const ab = await fileOrBlob.arrayBuffer();
    payload = new Blob([ab], { type: inferredMime });
  } catch {
    payload = fileOrBlob;
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { error } = await supabase.storage.from('chat-media').upload(path, payload, {
      contentType: inferredMime,
      upsert: false,
    });
    if (!error) return path;
    lastError = error;
    const msg = (error.message || '').toLowerCase();
    if (!msg.includes('fetch') && !msg.includes('network') && !msg.includes('timeout')) {
      break;
    }
    await new Promise((r) => setTimeout(r, 450));
  }

  throw mapChatError(lastError, 'Medya dosyası yüklenemedi.');
}

export async function cleanupOrphanAttachments(paths: string[]): Promise<void> {
  const valid = paths.filter(Boolean);
  if (valid.length === 0) return;
  await supabase.storage.from('chat-media').remove(valid).catch(() => {});
}

// ============================================================================
// AKTİFLİK & PRESENCE (Ön Plan Sinyali + Çoklu Cihaz + Zaman Aşımı Temizliği)
// ============================================================================
export function isPresenceOnline(row?: {
  is_foreground?: boolean;
  last_seen_at?: string;
} | null): boolean {
  if (!row || !row.is_foreground || !row.last_seen_at) return false;
  const diffMs = Date.now() - new Date(row.last_seen_at).getTime();
  return diffMs >= -5000 && diffMs < 75_000;
}

export function formatPresenceLabel(presence?: UserPresenceInfo | null): string {
  if (!presence) return '';
  if (presence.isOnlineNow) return 'Şu anda aktif';
  const rel = formatRelativeTurkishTime(presence.last_seen_at);
  return rel ? `${rel} önce aktifti` : '';
}

export async function heartbeatPresence(
  userId: string,
  isForeground: boolean
): Promise<void> {
  const deviceId = getDeviceId();
  const nowIso = new Date().toISOString();
  const activeDevices = isForeground ? { [deviceId]: nowIso } : {};

  await supabase.from('user_presence').upsert(
    {
      user_id: userId,
      is_foreground: isForeground,
      last_seen_at: nowIso,
      active_devices: activeDevices,
      updated_at: nowIso,
    },
    { onConflict: 'user_id' }
  );
}

// ============================================================================
// GİZLİLİK VE BİLDİRİM AYARLARI
// ============================================================================
const DEFAULT_SETTINGS = (userId: string): UserMessageSettings => ({
  user_id: userId,
  who_can_request: 'everyone',
  show_activity_status: true,
  show_read_receipts: true,
  allow_calls: 'mutuals',
  lockscreen_preview: true,
  push_enabled: true,
  font_scale: 'md',
  font_family: 'default',
  default_theme: 'mecnun_buz',
});

export async function fetchUserMessageSettings(userId: string): Promise<UserMessageSettings> {
  const localFont = readLocalChatFontFamily(userId);
  const { data, error } = await supabase
    .from('user_message_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) {
    const fallback = DEFAULT_SETTINGS(userId);
    return localFont ? { ...fallback, font_family: localFont } : fallback;
  }
  const merged: UserMessageSettings = {
    ...DEFAULT_SETTINGS(userId),
    ...(data as Partial<UserMessageSettings>),
  };
  if (localFont && isValidChatFontFamily(localFont)) {
    merged.font_family = localFont;
  }
  return merged;
}

export async function updateUserMessageSettings(
  userId: string,
  patch: Partial<Omit<UserMessageSettings, 'user_id'>>
): Promise<UserMessageSettings> {
  if (patch.font_family && isValidChatFontFamily(patch.font_family)) {
    writeLocalChatFontFamily(userId, patch.font_family);
  }

  const { data, error } = await supabase
    .from('user_message_settings')
    .upsert(
      {
        user_id: userId,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();

  if (error) {
    // Migration 047 henüz çalıştırılmadıysa font_family check kısıtına takılmadan yerel kaydı koru
    const isFontCheckErr =
      Boolean(patch.font_family) &&
      (error.code === '23514' || /font_family/i.test(error.message || ''));
    if (isFontCheckErr) {
      const restPatch = { ...patch };
      delete restPatch.font_family;
      if (Object.keys(restPatch).length > 0) {
        await supabase.from('user_message_settings').upsert(
          {
            user_id: userId,
            ...restPatch,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      }
      const current = await fetchUserMessageSettings(userId);
      return {
        ...current,
        ...patch,
      };
    }
    throw mapChatError(error, 'Mesaj ayarları kaydedilemedi.');
  }

  const localFont = readLocalChatFontFamily(userId);
  return {
    ...DEFAULT_SETTINGS(userId),
    ...(data as Partial<UserMessageSettings>),
    ...(patch.font_family
      ? { font_family: patch.font_family }
      : localFont
        ? { font_family: localFont }
        : {}),
  };
}

// ============================================================================
// GELEN KUTUSU & SOHBET LİSTESİ
// ============================================================================
export async function fetchInboxConversations(userId: string): Promise<ConversationSummary[]> {
  const { data: myMemberRows, error: memErr } = await supabase
    .from('conversation_members')
    .select('*')
    .eq('user_id', userId)
    .is('left_at', null);

  if (memErr) {
    throw mapChatError(memErr, 'Sohbet listesi yüklenemedi.');
  }
  if (!myMemberRows || myMemberRows.length === 0) return [];

  const convIds = myMemberRows.map((m) => m.conversation_id as string);
  const nowIso = new Date().toISOString();

  const [convsRes, allMembersRes, reqsRes, recentMsgsRes] = await Promise.all([
    supabase
      .from('conversations')
      .select('*')
      .in('id', convIds)
      .order('last_message_at', { ascending: false }),
    supabase
      .from('conversation_members')
      .select('*')
      .in('conversation_id', convIds)
      .is('left_at', null),
    supabase.from('message_requests').select('*').in('conversation_id', convIds),
    supabase
      .from('messages')
      .select('id, conversation_id, sender_id, created_at, unsent_at, expires_at')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: false })
      .limit(80),
  ]);

  if (convsRes.error) {
    throw mapChatError(convsRes.error, 'Sohbet bilgileri alınamadı.');
  }

  const allUserIds = Array.from(
    new Set((allMembersRes.data || []).map((m) => m.user_id as string))
  );

  const [profilesRes, presenceRes, storiesRes] = await Promise.all([
    allUserIds.length > 0
      ? supabase.from('profiles').select('*').in('id', allUserIds)
      : Promise.resolve({ data: [] }),
    allUserIds.length > 0
      ? supabase.from('user_presence').select('*').in('user_id', allUserIds)
      : Promise.resolve({ data: [] }),
    allUserIds.length > 0
      ? supabase
          .from('stories')
          .select('id, author_id')
          .in('author_id', allUserIds)
          .gt('expires_at', nowIso)
      : Promise.resolve({ data: [] }),
  ]);

  const profileMap = new Map<string, ProfileSummary>();
  for (const p of profilesRes.data || []) {
    profileMap.set(p.id as string, toProfileSummary(p as Record<string, unknown>));
  }

  const presenceMap = new Map<string, UserPresenceInfo>();
  for (const pr of presenceRes.data || []) {
    const uid = pr.user_id as string;
    presenceMap.set(uid, {
      user_id: uid,
      is_foreground: Boolean(pr.is_foreground),
      last_seen_at: pr.last_seen_at as string,
      isOnlineNow: isPresenceOnline({
        is_foreground: Boolean(pr.is_foreground),
        last_seen_at: pr.last_seen_at as string,
      }),
    });
  }

  const activeStoryIdsByAuthor = new Map<string, string[]>();
  const allStoryIds: string[] = [];
  for (const st of storiesRes.data || []) {
    const aid = st.author_id as string;
    const sid = st.id as string;
    allStoryIds.push(sid);
    const list = activeStoryIdsByAuthor.get(aid) || [];
    list.push(sid);
    activeStoryIdsByAuthor.set(aid, list);
  }

  const myViewedStoryIds = new Set<string>();
  if (allStoryIds.length > 0) {
    const { data: sv } = await supabase
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', userId)
      .in('story_id', allStoryIds);
    for (const r of sv || []) myViewedStoryIds.add(r.story_id as string);
  }

  const reqMap = new Map<string, MessageRequestInfo>();
  for (const r of reqsRes.data || []) {
    reqMap.set(r.conversation_id as string, r as MessageRequestInfo);
  }

  const membersByConv = new Map<string, ConversationMemberItem[]>();
  for (const m of allMembersRes.data || []) {
    const cid = m.conversation_id as string;
    const uid = m.user_id as string;
    const prof = profileMap.get(uid);
    if (!prof) continue;
    const list = membersByConv.get(cid) || [];
    list.push({
      conversation_id: cid,
      user_id: uid,
      role: (m.role as 'member' | 'admin') || 'member',
      joined_at: m.joined_at as string,
      visible_from_at: m.visible_from_at as string,
      deleted_before_at: (m.deleted_before_at as string | null) ?? null,
      last_read_at: (m.last_read_at as string | null) ?? null,
      is_pinned: Boolean(m.is_pinned),
      is_archived: Boolean(m.is_archived),
      marked_unread: Boolean(m.marked_unread),
      muted_messages_until: (m.muted_messages_until as string | null) ?? null,
      muted_calls_until: (m.muted_calls_until as string | null) ?? null,
      nickname: (m.nickname as string) || '',
      read_receipts_override: (m.read_receipts_override as boolean | null) ?? null,
      theme_override: (m.theme_override as ChatThemeId | null) ?? null,
      left_at: (m.left_at as string | null) ?? null,
      profile: prof,
      presence: presenceMap.get(uid) || null,
    });
    membersByConv.set(cid, list);
  }

  const drafts = getAllChatDrafts(userId);
  const recentMsgs = recentMsgsRes.data || [];

  const summaries: ConversationSummary[] = [];
  for (const c of convsRes.data || []) {
    const cid = c.id as string;
    const members = membersByConv.get(cid) || [];
    const myMember = members.find((m) => m.user_id === userId);
    if (!myMember) continue;

    // Kullanıcı sohbeti kendi listesinden sildiyse ve silme zamanından sonra yeni mesaj gelmediyse gizle
    if (
      myMember.deleted_before_at &&
      new Date(c.last_message_at as string).getTime() <=
        new Date(myMember.deleted_before_at).getTime()
    ) {
      continue;
    }

    const otherMember =
      c.kind === 'direct'
        ? members.find((m) => m.user_id !== userId) || null
        : null;

    // Okunmamış mesaj sayısı (kullanıcının kendi last_read_at sınırına göre)
    const unreadMsgs = recentMsgs.filter((m) => {
      if (m.conversation_id !== cid) return false;
      if (m.sender_id === userId) return false;
      if (m.unsent_at) return false;
      if (m.expires_at && new Date(m.expires_at as string).getTime() <= Date.now()) return false;
      if (
        myMember.deleted_before_at &&
        new Date(m.created_at as string).getTime() <=
          new Date(myMember.deleted_before_at).getTime()
      ) {
        return false;
      }
      if (!myMember.last_read_at) return true;
      return new Date(m.created_at as string).getTime() > new Date(myMember.last_read_at).getTime();
    });

    const unreadCount = myMember.marked_unread
      ? Math.max(1, unreadMsgs.length)
      : unreadMsgs.length;

    const otherStories = otherMember
      ? activeStoryIdsByAuthor.get(otherMember.user_id) || []
      : [];

    const groupMeta = parseGroupProfileMeta((c.avatar_path as string | null) ?? null);
    summaries.push({
      id: cid,
      kind: c.kind as 'direct' | 'group',
      title: (c.title as string) || '',
      avatar_path: (c.avatar_path as string | null) ?? null,
      groupAvatarUrl: groupMeta.avatarUrl,
      groupBio: groupMeta.bio,
      created_by: c.created_by as string,
      theme: ((c.theme as ChatThemeId) || 'mecnun_buz') as ChatThemeId,
      disappearing_ttl_seconds: ((c.disappearing_ttl_seconds as number) ||
        0) as DisappearingTtlSeconds,
      invite_token: (c.invite_token as string | null) ?? null,
      invite_enabled: Boolean(c.invite_enabled),
      last_message_at: c.last_message_at as string,
      last_message_preview: (c.last_message_preview as string) || '',
      created_at: c.created_at as string,
      myMember,
      members,
      otherMember,
      unreadCount,
      request: reqMap.get(cid) || null,
      localDraft: drafts[cid] || '',
      hasActiveStory: otherStories.length > 0,
      hasUnseenStory:
        otherStories.length > 0 && otherStories.some((sid) => !myViewedStoryIds.has(sid)),
    });
  }

  // Sabit sohbetler üstte, diğerleri son mesaja göre sıralı
  summaries.sort((a, b) => {
    if (a.myMember.is_pinned !== b.myMember.is_pinned) {
      return a.myMember.is_pinned ? -1 : 1;
    }
    return b.last_message_at.localeCompare(a.last_message_at);
  });

  inboxMemoryCache.set(userId, summaries);
  for (const s of summaries) {
    conversationMemoryCache.set(`${userId}:${s.id}`, s);
  }
  return summaries;
}

export async function fetchConversationById(
  conversationId: string,
  userId: string
): Promise<ConversationSummary | null> {
  // Yalnızca bu tek sohbeti doğrudan getirir (tüm gelen kutusunu yeniden sorgulamaz!)
  const [convRes, membersRes, reqRes] = await Promise.all([
    supabase.from('conversations').select('*').eq('id', conversationId).maybeSingle(),
    supabase
      .from('conversation_members')
      .select('*')
      .eq('conversation_id', conversationId)
      .is('left_at', null),
    supabase
      .from('message_requests')
      .select('*')
      .eq('conversation_id', conversationId)
      .maybeSingle(),
  ]);

  if (convRes.error) {
    throw mapChatError(convRes.error, 'Sohbet bilgileri alınamadı.');
  }
  const conv = convRes.data;
  const membersRows = membersRes.data || [];
  if (!conv || membersRows.length === 0) return null;

  const uids = membersRows.map((m) => m.user_id as string);
  const nowIso = new Date().toISOString();
  const otherUid =
    conv.kind === 'direct' ? uids.find((id) => id !== userId) || null : null;

  const [{ data: profiles }, { data: presences }, storiesRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', uids),
    supabase.from('user_presence').select('*').in('user_id', uids),
    otherUid
      ? supabase
          .from('stories')
          .select('id')
          .eq('author_id', otherUid)
          .gt('expires_at', nowIso)
      : Promise.resolve({ data: [] as Array<{ id: string }> }),
  ]);

  const pMap = new Map<string, ProfileSummary>();
  for (const p of profiles || []) pMap.set(p.id as string, toProfileSummary(p));
  const prMap = new Map<string, UserPresenceInfo>();
  for (const pr of presences || []) {
    prMap.set(pr.user_id as string, {
      user_id: pr.user_id as string,
      is_foreground: Boolean(pr.is_foreground),
      last_seen_at: pr.last_seen_at as string,
      isOnlineNow: isPresenceOnline({
        is_foreground: Boolean(pr.is_foreground),
        last_seen_at: pr.last_seen_at as string,
      }),
    });
  }

  const members: ConversationMemberItem[] = membersRows
    .map((m): ConversationMemberItem | null => {
      const prof = pMap.get(m.user_id as string);
      if (!prof) return null;
      return {
        conversation_id: conversationId,
        user_id: m.user_id as string,
        role: (m.role as 'member' | 'admin') || 'member',
        joined_at: m.joined_at as string,
        visible_from_at: m.visible_from_at as string,
        deleted_before_at: (m.deleted_before_at as string | null) ?? null,
        last_read_at: (m.last_read_at as string | null) ?? null,
        is_pinned: Boolean(m.is_pinned),
        is_archived: Boolean(m.is_archived),
        marked_unread: Boolean(m.marked_unread),
        muted_messages_until: (m.muted_messages_until as string | null) ?? null,
        muted_calls_until: (m.muted_calls_until as string | null) ?? null,
        nickname: (m.nickname as string) || '',
        read_receipts_override: (m.read_receipts_override as boolean | null) ?? null,
        theme_override: (m.theme_override as ChatThemeId | null) ?? null,
        left_at: null,
        profile: prof,
        presence: prMap.get(m.user_id as string) || null,
      };
    })
    .filter((x): x is ConversationMemberItem => x !== null);

  const myMember = members.find((m) => m.user_id === userId);
  if (!myMember) return null;

  const otherStoryIds = (storiesRes.data || []).map((s) => s.id as string);
  let hasUnseenStory = false;
  if (otherStoryIds.length > 0) {
    const { data: viewed } = await supabase
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', userId)
      .in('story_id', otherStoryIds);
    const viewedSet = new Set((viewed || []).map((v) => v.story_id as string));
    hasUnseenStory = otherStoryIds.some((sid) => !viewedSet.has(sid));
  }

  const groupMeta = parseGroupProfileMeta((conv.avatar_path as string | null) ?? null);
  const summary: ConversationSummary = {
    id: conversationId,
    kind: conv.kind as 'direct' | 'group',
    title: (conv.title as string) || '',
    avatar_path: (conv.avatar_path as string | null) ?? null,
    groupAvatarUrl: groupMeta.avatarUrl,
    groupBio: groupMeta.bio,
    created_by: conv.created_by as string,
    theme: ((conv.theme as ChatThemeId) || 'mecnun_buz') as ChatThemeId,
    disappearing_ttl_seconds: ((conv.disappearing_ttl_seconds as number) ||
      0) as DisappearingTtlSeconds,
    invite_token: (conv.invite_token as string | null) ?? null,
    invite_enabled: Boolean(conv.invite_enabled),
    last_message_at: conv.last_message_at as string,
    last_message_preview: (conv.last_message_preview as string) || '',
    created_at: conv.created_at as string,
    myMember,
    members,
    otherMember:
      conv.kind === 'direct' ? members.find((m) => m.user_id !== userId) || null : null,
    unreadCount: 0,
    request: (reqRes.data as MessageRequestInfo | null) ?? null,
    hasActiveStory: otherStoryIds.length > 0,
    hasUnseenStory,
  };
  conversationMemoryCache.set(`${userId}:${conversationId}`, summary);
  return summary;
}

// ============================================================================
// SOHBET OLUŞTURMA, GRUP VE MESAJ GÖNDERME / SAYFALAMA
// ============================================================================
export async function createOrGetDirectConversation(otherUserId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_or_get_direct_conversation', {
    p_other_user_id: otherUserId,
  });
  if (error || !data) {
    throw mapChatError(error, 'Sohbet başlatılamadı.');
  }
  return data as string;
}

export async function createGroupConversation(
  title: string,
  memberIds: string[]
): Promise<string> {
  const { data, error } = await supabase.rpc('create_group_conversation', {
    p_title: title,
    p_member_ids: memberIds,
  });
  if (error || !data) {
    throw mapChatError(error, 'Grup sohbeti oluşturulamadı.');
  }
  return data as string;
}

function computeDeliveryStatus(
  msgSenderId: string,
  viewerId: string,
  receipts: MessageReceiptItem[]
): MessageDeliveryStatus {
  if (msgSenderId !== viewerId) return 'delivered';
  const others = receipts.filter((r) => r.user_id !== viewerId);
  if (others.some((r) => Boolean(r.read_at))) return 'seen';
  if (others.some((r) => Boolean(r.delivered_at))) return 'delivered';
  return 'sent';
}

export async function fetchConversationMessages(params: {
  conversationId: string;
  userId: string;
  beforeCreatedAt?: string;
  limit?: number;
}): Promise<{ messages: ChatMessageItem[]; hasMore: boolean }> {
  const pageSize = params.limit ?? 30;
  let query = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', params.conversationId)
    .order('created_at', { ascending: false })
    .limit(pageSize + 1);

  if (params.beforeCreatedAt) {
    query = query.lt('created_at', params.beforeCreatedAt);
  }

  const { data: rows, error } = await query;
  if (error) {
    throw mapChatError(error, 'Mesajlar yüklenemedi.');
  }

  const rawRows = rows || [];
  const hasMore = rawRows.length > pageSize;
  const pageRows = rawRows.slice(0, pageSize).reverse(); // kronolojik sıra (eskiden yeniye)

  if (pageRows.length === 0) return { messages: [], hasMore: false };

  const msgIds = pageRows.map((r) => r.id as string);
  const senderIds = Array.from(new Set(pageRows.map((r) => r.sender_id as string)));

  const hasMediaRows = pageRows.some((r) =>
    ['image', 'video', 'media_group', 'voice', 'cutout'].includes(String(r.message_type))
  );

  // Önbellekteki sohbet üyelerinin profillerini kullan (gereksiz profiles sorgusunu atla!)
  const cachedConv = getCachedConversation(params.userId, params.conversationId);
  const profileMap = new Map<string, ProfileSummary>();
  if (cachedConv) {
    for (const m of cachedConv.members) {
      profileMap.set(m.user_id, m.profile);
    }
  }
  const missingSenderIds = senderIds.filter((uid) => !profileMap.has(uid));

  const [attsRes, reactsRes, receiptsRes, profilesRes] = await Promise.all([
    hasMediaRows
      ? supabase
          .from('message_attachments')
          .select('*')
          .in('message_id', msgIds)
          .order('order_index', { ascending: true })
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    supabase.from('message_reactions').select('*').in('message_id', msgIds),
    supabase.from('message_receipts').select('*').in('message_id', msgIds),
    missingSenderIds.length > 0
      ? supabase.from('profiles').select('*').in('id', missingSenderIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  for (const p of profilesRes.data || []) {
    profileMap.set(p.id as string, toProfileSummary(p));
  }

  // Tepki ve görüldü kullanıcılarının profillerini de ekle
  const extraUserIds = Array.from(
    new Set([
      ...(reactsRes.data || []).map((r) => r.user_id as string),
      ...(receiptsRes.data || []).map((r) => r.user_id as string),
    ].filter((uid) => !profileMap.has(uid)))
  );
  if (extraUserIds.length > 0) {
    const { data: extraProfs } = await supabase
      .from('profiles')
      .select('*')
      .in('id', extraUserIds);
    for (const p of extraProfs || []) {
      profileMap.set(p.id as string, toProfileSummary(p));
    }
  }

  // Private chat-media ekleri için TEK toplu istekte imzalı URL üret
  const attsByMsg = new Map<string, MessageAttachmentItem[]>();
  const rawAtts = attsRes.data || [];
  const signedMap =
    rawAtts.length > 0
      ? await getSignedChatMediaUrlsBatch(rawAtts.map((a) => a.storage_path as string))
      : new Map<string, string | null>();

  for (const a of rawAtts) {
    const att: MessageAttachmentItem = {
      id: a.id as string,
      message_id: a.message_id as string,
      conversation_id: a.conversation_id as string,
      storage_path: a.storage_path as string,
      thumbnail_path: (a.thumbnail_path as string | null) ?? null,
      media_type: a.media_type as MessageAttachmentItem['media_type'],
      mime_type: (a.mime_type as string) || 'application/octet-stream',
      file_size: Number(a.file_size || 0),
      width: (a.width as number | null) ?? null,
      height: (a.height as number | null) ?? null,
      duration_ms: (a.duration_ms as number | null) ?? null,
      waveform: Array.isArray(a.waveform) ? (a.waveform as number[]) : null,
      order_index: Number(a.order_index || 0),
      signedUrl: signedMap.get(a.storage_path as string) ?? null,
    };
    const list = attsByMsg.get(att.message_id) || [];
    list.push(att);
    attsByMsg.set(att.message_id, list);
  }

  const reactsByMsg = new Map<string, MessageReactionItem[]>();
  for (const r of reactsRes.data || []) {
    const mid = r.message_id as string;
    const list = reactsByMsg.get(mid) || [];
    list.push({
      message_id: mid,
      user_id: r.user_id as string,
      emoji: r.emoji as string,
      created_at: r.created_at as string,
      user: profileMap.get(r.user_id as string),
    });
    reactsByMsg.set(mid, list);
  }

  const receiptsByMsg = new Map<string, MessageReceiptItem[]>();
  for (const rc of receiptsRes.data || []) {
    const mid = rc.message_id as string;
    const list = receiptsByMsg.get(mid) || [];
    list.push({
      message_id: mid,
      user_id: rc.user_id as string,
      delivered_at: (rc.delivered_at as string | null) ?? null,
      read_at: (rc.read_at as string | null) ?? null,
      played_at: (rc.played_at as string | null) ?? null,
      user: profileMap.get(rc.user_id as string),
    });
    receiptsByMsg.set(mid, list);
  }

  const messages: ChatMessageItem[] = pageRows.map((row) => {
    const mid = row.id as string;
    const receipts = receiptsByMsg.get(mid) || [];
    return {
      id: mid,
      client_id: row.client_id as string,
      conversation_id: row.conversation_id as string,
      sender_id: row.sender_id as string,
      message_type: row.message_type as ChatMessageType,
      body: (row.body as string) || '',
      reply_to_message_id: (row.reply_to_message_id as string | null) ?? null,
      forwarded_from_id: (row.forwarded_from_id as string | null) ?? null,
      is_forwarded: Boolean(row.is_forwarded),
      shared_content_type: (row.shared_content_type as SharedContentType | null) ?? null,
      shared_content_id: (row.shared_content_id as string | null) ?? null,
      metadata: (row.metadata as Record<string, unknown>) || {},
      created_at: row.created_at as string,
      edited_at: (row.edited_at as string | null) ?? null,
      unsent_at: (row.unsent_at as string | null) ?? null,
      expires_at: (row.expires_at as string | null) ?? null,
      sender: profileMap.get(row.sender_id as string),
      attachments: attsByMsg.get(mid) || [],
      reactions: reactsByMsg.get(mid) || [],
      receipts,
      deliveryStatus: computeDeliveryStatus(row.sender_id as string, params.userId, receipts),
    };
  });

  if (!params.beforeCreatedAt) {
    messagesMemoryCache.set(`${params.userId}:${params.conversationId}`, { messages, hasMore });
  }
  return { messages, hasMore };
}

export async function sendChatMessage(params: {
  conversationId: string;
  senderId: string;
  clientId?: string;
  messageType?: ChatMessageType;
  body?: string;
  replyToMessageId?: string | null;
  forwardedFromId?: string | null;
  isForwarded?: boolean;
  sharedContentType?: SharedContentType | null;
  sharedContentId?: string | null;
  metadata?: Record<string, unknown>;
  attachments?: Array<{
    storagePath: string;
    mediaType: MessageAttachmentItem['media_type'];
    mimeType: string;
    fileSize: number;
    width?: number | null;
    height?: number | null;
    durationMs?: number | null;
    waveform?: number[] | null;
    orderIndex: number;
  }>;
}): Promise<ChatMessageItem> {
  const clientId = params.clientId || generateClientId();
  const messageType = params.messageType || 'text';
  const body = params.body || '';

  if (messageType === 'text' && !body.trim()) {
    throw new RekaAuthError('Boş mesaj gönderilemez.', 'empty_message');
  }

  try {
    const { data, error } = await supabase.rpc('send_chat_message', {
      p_conversation_id: params.conversationId,
      p_client_id: clientId,
      p_message_type: messageType,
      p_body: body,
      p_reply_to_message_id: params.replyToMessageId || null,
      p_forwarded_from_id: params.forwardedFromId || null,
      p_is_forwarded: Boolean(params.isForwarded),
      p_shared_content_type: params.sharedContentType || null,
      p_shared_content_id: params.sharedContentId || null,
      p_metadata: params.metadata || {},
    });

    if (error || !data) {
      throw mapChatError(error, 'Mesaj gönderilemedi.');
    }

    const row = data as Record<string, unknown>;
    const msgId = row.id as string;

    const insertedAttachments: MessageAttachmentItem[] = [];
    if (params.attachments && params.attachments.length > 0) {
      const { data: attRows, error: attErr } = await supabase
        .from('message_attachments')
        .insert(
          params.attachments.map((a) => ({
            message_id: msgId,
            conversation_id: params.conversationId,
            storage_path: a.storagePath,
            media_type: a.mediaType,
            mime_type: a.mimeType,
            file_size: a.fileSize,
            width: a.width ?? null,
            height: a.height ?? null,
            duration_ms: a.durationMs ?? null,
            waveform: a.waveform ?? null,
            order_index: a.orderIndex,
          }))
        )
        .select('*');

      if (attErr) {
        await cleanupOrphanAttachments(params.attachments.map((a) => a.storagePath));
        throw mapChatError(attErr, 'Mesaj ekleri kaydedilemedi.');
      }

      for (const a of attRows || []) {
        insertedAttachments.push({
          id: a.id as string,
          message_id: msgId,
          conversation_id: params.conversationId,
          storage_path: a.storage_path as string,
          thumbnail_path: null,
          media_type: a.media_type as MessageAttachmentItem['media_type'],
          mime_type: a.mime_type as string,
          file_size: Number(a.file_size || 0),
          width: (a.width as number | null) ?? null,
          height: (a.height as number | null) ?? null,
          duration_ms: (a.duration_ms as number | null) ?? null,
          waveform: Array.isArray(a.waveform) ? (a.waveform as number[]) : null,
          order_index: Number(a.order_index || 0),
          signedUrl: await getSignedChatMediaUrl(a.storage_path as string),
        });
      }
    }

    removeQueuedMessage(params.senderId, clientId);

    return {
      id: msgId,
      client_id: row.client_id as string,
      conversation_id: row.conversation_id as string,
      sender_id: row.sender_id as string,
      message_type: row.message_type as ChatMessageType,
      body: (row.body as string) || '',
      reply_to_message_id: (row.reply_to_message_id as string | null) ?? null,
      forwarded_from_id: (row.forwarded_from_id as string | null) ?? null,
      is_forwarded: Boolean(row.is_forwarded),
      shared_content_type: (row.shared_content_type as SharedContentType | null) ?? null,
      shared_content_id: (row.shared_content_id as string | null) ?? null,
      metadata: (row.metadata as Record<string, unknown>) || {},
      created_at: row.created_at as string,
      edited_at: (row.edited_at as string | null) ?? null,
      unsent_at: (row.unsent_at as string | null) ?? null,
      expires_at: (row.expires_at as string | null) ?? null,
      attachments: insertedAttachments,
      reactions: [],
      receipts: [],
      deliveryStatus: 'sent',
    };
  } catch (err) {
    // Ağ hatasında yalnızca metin mesajlarını hesaba özel çevrimdışı kuyruğa ekle
    const mapped = mapChatError(err, 'Mesaj gönderilemedi.');
    if (mapped.code === 'network_error' && messageType === 'text') {
      enqueueOfflineMessage({
        clientId,
        userId: params.senderId,
        conversationId: params.conversationId,
        messageType,
        body,
        replyToMessageId: params.replyToMessageId,
        metadata: params.metadata,
        createdAt: new Date().toISOString(),
        attempts: 1,
        lastError: mapped.message,
      });
    }
    throw mapped;
  }
}

export async function flushOfflineChatQueue(userId: string): Promise<number> {
  if (!navigator.onLine) return 0;
  const queued = getQueuedMessages(userId);
  let sentCount = 0;
  for (const item of queued) {
    try {
      await sendChatMessage({
        conversationId: item.conversationId,
        senderId: userId,
        clientId: item.clientId,
        messageType: item.messageType,
        body: item.body,
        replyToMessageId: item.replyToMessageId,
        metadata: item.metadata,
      });
      sentCount += 1;
    } catch {
      // Hata alan kuyruk öğesi daha sonra tekrar denenebilir
    }
  }
  return sentCount;
}

// ============================================================================
// MESAJ İŞLEMLERİ (Düzenle, Geri Al, Kendinden Sil, Tepki, Sabitle, Arama)
// ============================================================================
export async function editChatMessage(messageId: string, newBody: string): Promise<void> {
  const { error } = await supabase.rpc('edit_chat_message', {
    p_message_id: messageId,
    p_new_body: newBody,
  });
  if (error) throw mapChatError(error, 'Mesaj düzenlenemedi.');
}

export async function unsendChatMessage(messageId: string): Promise<void> {
  const { data, error } = await supabase.rpc('unsend_chat_message', {
    p_message_id: messageId,
  });
  if (error) throw mapChatError(error, 'Mesaj geri alınamadı.');
  const paths = Array.isArray(data) ? (data as string[]) : [];
  if (paths.length > 0) {
    await cleanupOrphanAttachments(paths);
  }
}

export async function hideMessageForMe(messageId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('message_user_hides').upsert(
    { message_id: messageId, user_id: userId },
    { onConflict: 'message_id,user_id', ignoreDuplicates: true }
  );
  if (error) throw mapChatError(error, 'Mesaj gizlenemedi.');
}

export async function toggleMessageReaction(
  messageId: string,
  userId: string,
  emoji: string,
  currentEmoji?: string | null
): Promise<void> {
  if (currentEmoji === emoji) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId);
    if (error) throw mapChatError(error, 'Tepki kaldırılamadı.');
  } else {
    const { error } = await supabase.from('message_reactions').upsert(
      { message_id: messageId, user_id: userId, emoji },
      { onConflict: 'message_id,user_id' }
    );
    if (error) throw mapChatError(error, 'Tepki eklenemedi.');
  }
}

export async function fetchPinnedMessages(
  conversationId: string
): Promise<PinnedMessageItem[]> {
  const { data, error } = await supabase
    .from('conversation_pins')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('pinned_at', { ascending: false });
  if (error || !data) return [];
  return data as PinnedMessageItem[];
}

export async function togglePinMessage(
  conversationId: string,
  messageId: string,
  userId: string,
  currentlyPinned: boolean
): Promise<void> {
  if (currentlyPinned) {
    const { error } = await supabase
      .from('conversation_pins')
      .delete()
      .eq('conversation_id', conversationId)
      .eq('message_id', messageId);
    if (error) throw mapChatError(error, 'Sabitleme kaldırılamadı.');
  } else {
    const { error } = await supabase.from('conversation_pins').insert({
      conversation_id: conversationId,
      message_id: messageId,
      pinned_by: userId,
    });
    if (error && error.code !== '23505') {
      throw mapChatError(error, 'Mesaj sabitlenemedi.');
    }
  }
}

export async function searchMessagesInConversation(
  conversationId: string,
  query: string
): Promise<Array<{ id: string; body: string; created_at: string; sender_id: string }>> {
  const clean = query.trim();
  if (!clean) return [];
  const { data, error } = await supabase
    .from('messages')
    .select('id, body, created_at, sender_id')
    .eq('conversation_id', conversationId)
    .is('unsent_at', null)
    .ilike('body', `%${clean}%`)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) throw mapChatError(error, 'Sohbet içi arama yapılamadı.');
  return (data || []) as Array<{
    id: string;
    body: string;
    created_at: string;
    sender_id: string;
  }>;
}

// ============================================================================
// TESLİM, GÖRÜLDÜ, DİNLENDİ & SOHBET ÜYE TERCİHLERİ
// ============================================================================
export async function markConversationDelivered(conversationId: string): Promise<void> {
  await supabase.rpc('mark_conversation_delivered', {
    p_conversation_id: conversationId,
  });
}

export async function markMessagesRead(
  conversationId: string,
  messageIds: string[]
): Promise<void> {
  await supabase.rpc('mark_messages_read', {
    p_conversation_id: conversationId,
    p_message_ids: messageIds,
  });
}

export async function markVoicePlayed(messageId: string): Promise<void> {
  await supabase.rpc('mark_voice_played', { p_message_id: messageId });
}

export async function updateConversationMemberPrefs(
  conversationId: string,
  userId: string,
  patch: Partial<{
    is_pinned: boolean;
    is_archived: boolean;
    marked_unread: boolean;
    last_read_at: string | null;
    deleted_before_at: string | null;
    muted_messages_until: string | null;
    muted_calls_until: string | null;
    read_receipts_override: boolean | null;
    theme_override: ChatThemeId | null;
  }>
): Promise<void> {
  const { error } = await supabase
    .from('conversation_members')
    .update(patch)
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);
  if (error) throw mapChatError(error, 'Sohbet ayarı güncellenemedi.');
}

const LOCAL_CONV_THEME_KEY = 'reka_conv_theme_v1:';

export function readLocalConversationTheme(conversationId: string): ChatThemeId | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_CONV_THEME_KEY}${conversationId}`);
    if (
      raw === 'mecnun_buz' ||
      raw === 'antik_harita' ||
      raw === 'kanli_ay_dehseti' ||
      raw === 'kuzey_isiklari' ||
      raw === 'yilan' ||
      raw === 'neon_sehri' ||
      raw === 'oyunbaz' ||
      raw === 'gece_tozu' ||
      raw === 'gece_vakti' ||
      raw === 'sonsuzluk' ||
      raw === 'viking' ||
      raw === 'kontrol' ||
      raw === 'gun_batimi' ||
      raw === 'parca' ||
      raw === 'ozgurluk' ||
      raw === 'direnis' ||
      raw === 'cennet_parlakligi' ||
      raw === 'yanlis_son' ||
      raw === 'sakin_gece' ||
      raw === 'paramparca' ||
      raw === 'yin_yang' ||
      raw === 'kitsune' ||
      raw === 'okyanus' ||
      raw === 'backrooms' ||
      raw === 'hello_kity_aski' ||
      raw === 'buzul_parcaciklar' ||
      raw === 'tutulma' ||
      raw === 'yanan_ferman' ||
      raw === 'mahkumiyet' ||
      raw === 'mezuniyet' ||
      raw === 'sarmasik' ||
      raw === 'petek' ||
      raw === 'korsan' ||
      raw === 'kahve' ||
      raw === 'mercan' ||
      raw === 'misir' ||
      raw === 'kizil_ejder' ||
      raw === 'yeni_yil' ||
      raw === 'hayal' ||
      raw === 'uzak_uzay' ||
      raw === 'uzak_galaksi' ||
      raw === 'sisli_mavi' ||
      raw === 'gok_mavisi' ||
      raw === 'celik_gece' ||
      raw === 'inci_sade'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return null;
}

export function writeLocalConversationTheme(conversationId: string, theme: ChatThemeId): void {
  try {
    localStorage.setItem(`${LOCAL_CONV_THEME_KEY}${conversationId}`, theme);
  } catch {
    // ignore
  }
}

export async function setConversationSharedTheme(
  conversationId: string,
  theme: ChatThemeId,
  actorUserId?: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  writeLocalConversationTheme(conversationId, theme);

  // 1) Tema ayarını asıl tablosu olan conversations.theme sütununa kaydet
  const { error } = await supabase
    .from('conversations')
    .update({ theme, updated_at: nowIso })
    .eq('id', conversationId);

  const isCheckConstraint =
    error &&
    (error.code === '23514' ||
      (error.message || '').toLowerCase().includes('conversations_theme_check'));

  if (error && !isCheckConstraint) {
    throw mapChatError(error, 'Sohbet teması değiştirilemedi.');
  }

  // 2) Tüm sohbet katılımcılarına canlı yansıtmak ve zaman akışında bildirmek için
  // doğrudan messages.insert yerine benzersiz client_id ile send_chat_message RPC'sini çağır
  // (RLS güvenli çalışır, client_id NOT NULL kısıtını sağlar ve migration 021 öncesi de tam senkron çalışır)
  const senderId =
    actorUserId || (await supabase.auth.getUser()).data.user?.id || null;
  if (senderId) {
    const themeLabelMap: Record<ChatThemeId, string> = {
      mecnun_buz: 'Ana Tema',
      antik_harita: 'Antik Harita',
      kanli_ay_dehseti: 'Kanlı Ay Dehşeti',
      kuzey_isiklari: 'Kuzey Işıkları',
      yilan: 'Yılan',
      neon_sehri: 'Neon Şehri',
      oyunbaz: 'Oyunbaz',
      gece_tozu: 'Gece Tozu',
      gece_vakti: 'Gece Vakti',
      sonsuzluk: 'Sonsuzluk',
      viking: 'Viking',
      kontrol: 'Kontrol',
      gun_batimi: 'Gün Batımı',
      parca: 'Parça',
      ozgurluk: 'Özgürlük',
      direnis: 'Direniş',
      cennet_parlakligi: 'Cennet Parlaklığı',
      yanlis_son: 'Yanlış Son',
      sakin_gece: 'Sakin Gece',
      paramparca: 'Paramparça',
      yin_yang: 'Yin Yang',
      kitsune: 'Kitsune',
      okyanus: 'Okyanus',
      backrooms: 'Backrooms',
      hello_kity_aski: 'Hello Kity Aşkı',
      buzul_parcaciklar: 'Buzul Parçacıklar',
      tutulma: 'Tutulma',
      yanan_ferman: 'Yanan Ferman',
      mahkumiyet: 'Mahkumiyet',
      mezuniyet: 'Mezuniyet',
      sarmasik: 'Sarmaşık',
      petek: 'Petek',
      korsan: 'Korsan',
      kahve: 'Kahve',
      mercan: 'Mercan',
      misir: 'Mısır',
      kizil_ejder: 'Kızıl Ejder',
      yeni_yil: 'Yeni Yıl',
      hayal: 'Hayal',
      uzak_uzay: 'Uzak Uzay',
      uzak_galaksi: 'Uzak Galaksi',
      sisli_mavi: 'Sisli Mavi',
      gok_mavisi: 'Soluk Gök',
      celik_gece: 'Çelik Dingin',
      inci_sade: 'İnci Sade',
    };
    const themeLabel = themeLabelMap[theme] || theme;
    const clientId = generateClientId('theme');

    const { error: sysErr } = await supabase.rpc('send_chat_message', {
      p_conversation_id: conversationId,
      p_client_id: clientId,
      p_message_type: 'system',
      p_body: `Sohbet teması "${themeLabel}" olarak değiştirildi`,
      p_reply_to_message_id: null,
      p_forwarded_from_id: null,
      p_is_forwarded: false,
      p_shared_content_type: null,
      p_shared_content_id: null,
      p_metadata: { theme_change: theme },
    });

    if (sysErr && isCheckConstraint) {
      const errMsg = (sysErr.message || '').toLowerCase();
      const isPendingRequestLimit =
        errMsg.includes('request_text_only_before_accept') ||
        errMsg.includes('request_single_message_limit');
      if (!isPendingRequestLimit) {
        throw mapChatError(sysErr, 'Sohbet teması kaydedilemedi.');
      }
    }
  }
}

const LOCAL_CONV_THEME_SONG_KEY = 'reka_conv_theme_song_v1:';

export function parseThemeSongTrack(raw: unknown): NoteMusicTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const artist = typeof obj.artist === 'string' ? obj.artist.trim() : '';
  if (!id && !title) return null;
  return {
    id: id || `${title}-${artist}`,
    title: title || 'Şarkı',
    artist: artist || '',
    coverUrl: typeof obj.coverUrl === 'string' ? obj.coverUrl : undefined,
    previewUrl: typeof obj.previewUrl === 'string' ? obj.previewUrl : null,
    externalUrl: typeof obj.externalUrl === 'string' ? obj.externalUrl : undefined,
    durationMs: typeof obj.durationMs === 'number' ? obj.durationMs : undefined,
  };
}

export function readLocalConversationThemeSong(
  conversationId: string
): NoteMusicTrack | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_CONV_THEME_SONG_KEY}${conversationId}`);
    if (!raw) return null;
    return parseThemeSongTrack(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeLocalConversationThemeSong(
  conversationId: string,
  track: NoteMusicTrack | null
): void {
  try {
    const key = `${LOCAL_CONV_THEME_SONG_KEY}${conversationId}`;
    if (!track) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(track));
    }
  } catch {
    // ignore
  }
}

export async function setConversationSharedThemeSong(
  conversationId: string,
  track: NoteMusicTrack | null,
  actorUserId?: string
): Promise<void> {
  const sanitized: NoteMusicTrack | null = track
    ? {
        id: track.id,
        title: track.title,
        artist: track.artist,
        coverUrl: track.coverUrl,
        previewUrl: track.previewUrl ?? null,
        externalUrl: track.externalUrl,
        durationMs: track.durationMs,
      }
    : null;

  writeLocalConversationThemeSong(conversationId, sanitized);

  const senderId =
    actorUserId || (await supabase.auth.getUser()).data.user?.id || null;
  if (!senderId) return;

  const clientId = generateClientId('themesong');
  const bodyText = sanitized
    ? `Tema şarkısını "${sanitized.title}" olarak değiştirdi`
    : 'Tema şarkısını kaldırdı';

  const { error: sysErr } = await supabase.rpc('send_chat_message', {
    p_conversation_id: conversationId,
    p_client_id: clientId,
    p_message_type: 'system',
    p_body: bodyText,
    p_reply_to_message_id: null,
    p_forwarded_from_id: null,
    p_is_forwarded: false,
    p_shared_content_type: null,
    p_shared_content_id: null,
    p_metadata: { theme_song_change: sanitized },
  });

  if (sysErr) {
    const errMsg = (sysErr.message || '').toLowerCase();
    const isPendingRequestLimit =
      errMsg.includes('request_text_only_before_accept') ||
      errMsg.includes('request_single_message_limit');
    if (!isPendingRequestLimit) {
      throw mapChatError(sysErr, 'Tema şarkısı kaydedilemedi.');
    }
  }
}

export async function setConversationNickname(
  conversationId: string,
  targetUserId: string,
  nickname: string
): Promise<void> {
  const { error } = await supabase.rpc('set_conversation_nickname', {
    p_conversation_id: conversationId,
    p_target_user_id: targetUserId,
    p_nickname: nickname,
  });
  if (error) throw mapChatError(error, 'Takma ad güncellenemedi.');
}

export async function setDisappearingMessages(
  conversationId: string,
  ttlSeconds: DisappearingTtlSeconds
): Promise<void> {
  const { error } = await supabase.rpc('set_disappearing_messages', {
    p_conversation_id: conversationId,
    p_ttl_seconds: ttlSeconds,
  });
  if (error) throw mapChatError(error, 'Süreli mesaj ayarı güncellenemedi.');
}

export async function respondMessageRequest(
  conversationId: string,
  action: 'accept' | 'decline' | 'spam'
): Promise<void> {
  const { error } = await supabase.rpc('respond_message_request', {
    p_conversation_id: conversationId,
    p_action: action,
  });
  if (error) throw mapChatError(error, 'Mesaj isteği yanıtlanamadı.');
}

export async function manageGroupMember(
  conversationId: string,
  action:
    | 'add'
    | 'remove'
    | 'leave'
    | 'make_admin'
    | 'remove_admin'
    | 'rotate_invite'
    | 'revoke_invite',
  targetUserId?: string
): Promise<string> {
  const { data, error } = await supabase.rpc('manage_group_member', {
    p_conversation_id: conversationId,
    p_action: action,
    p_target_user_id: targetUserId || null,
  });
  if (error) throw mapChatError(error, 'Grup işlemi tamamlanamadı.');
  return (data as string) || '';
}

export async function updateGroupTitle(conversationId: string, title: string): Promise<void> {
  const { error } = await supabase
    .from('conversations')
    .update({ title: title.trim(), updated_at: new Date().toISOString() })
    .eq('id', conversationId);
  if (error) throw mapChatError(error, 'Grup adı güncellenemedi.');
}

export async function updateGroupBio(
  conversationId: string,
  bio: string,
  currentAvatarUrl?: string | null
): Promise<void> {
  const encoded = encodeGroupProfileMeta({
    avatarUrl: currentAvatarUrl || null,
    bio: bio.trim().slice(0, 180),
  });
  const { error } = await supabase
    .from('conversations')
    .update({ avatar_path: encoded, updated_at: new Date().toISOString() })
    .eq('id', conversationId);
  if (error) throw mapChatError(error, 'Grup biyografisi güncellenemedi.');
}

export async function uploadAndUpdateGroupAvatar(
  conversationId: string,
  userId: string,
  fileOrBlob: File | Blob,
  currentBio = ''
): Promise<string> {
  const previewUrl = URL.createObjectURL(fileOrBlob);
  let safeBlob: Blob = fileOrBlob;
  try {
    safeBlob = await cropImageToBlob(
      previewUrl,
      { aspect: '1:1', zoom: 1, offsetX: 0, offsetY: 0 },
      640
    );
  } catch {
    safeBlob = fileOrBlob;
  } finally {
    URL.revokeObjectURL(previewUrl);
  }

  const ab = await safeBlob.arrayBuffer();
  const uploadPayload = new Blob([ab], { type: 'image/jpeg' });
  const path = `${userId}/group-${conversationId}-${Date.now()}.jpg`;

  const { error: upErr } = await supabase.storage.from('avatars').upload(path, uploadPayload, {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (upErr) throw mapChatError(upErr, 'Grup fotoğrafı yüklenemedi.');

  const { data: pubData } = supabase.storage.from('avatars').getPublicUrl(path);
  const publicUrl = pubData.publicUrl;
  const encoded = encodeGroupProfileMeta({ avatarUrl: publicUrl, bio: currentBio });

  const { error: dbErr } = await supabase
    .from('conversations')
    .update({ avatar_path: encoded, updated_at: new Date().toISOString() })
    .eq('id', conversationId);
  if (dbErr) throw mapChatError(dbErr, 'Grup fotoğrafı kaydedilemedi.');

  return publicUrl;
}

export async function joinGroupByInvite(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_group_by_invite', {
    p_invite_token: token,
  });
  if (error || !data) throw mapChatError(error, 'Gruba katılınamadı.');
  return data as string;
}

// ============================================================================
// ENGELLEME, KISITLAMA VE ŞİKÂYET (Sunucu RLS Kontrollü)
// ============================================================================
export async function blockChatUser(blockerId: string, blockedId: string): Promise<void> {
  const { error } = await supabase.from('user_blocks').upsert(
    { blocker_id: blockerId, blocked_id: blockedId },
    { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
  );
  if (error) throw mapChatError(error, 'Kullanıcı engellenemedi.');
}

export async function unblockChatUser(blockerId: string, blockedId: string): Promise<void> {
  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);
  if (error) throw mapChatError(error, 'Engel kaldırılamadı.');
}

export async function restrictChatUser(restricterId: string, restrictedId: string): Promise<void> {
  const { error } = await supabase.from('restricted_users').upsert(
    { restricter_id: restricterId, restricted_id: restrictedId },
    { onConflict: 'restricter_id,restricted_id', ignoreDuplicates: true }
  );
  if (error) throw mapChatError(error, 'Kullanıcı kısıtlanamadı.');
}

export async function unrestrictChatUser(
  restricterId: string,
  restrictedId: string
): Promise<void> {
  const { error } = await supabase
    .from('restricted_users')
    .delete()
    .eq('restricter_id', restricterId)
    .eq('restricted_id', restrictedId);
  if (error) throw mapChatError(error, 'Kısıtlama kaldırılamadı.');
}

export async function fetchBlockedAndRestrictedUsers(userId: string): Promise<{
  blocked: ProfileSummary[];
  restricted: ProfileSummary[];
}> {
  const [bRes, rRes] = await Promise.all([
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
    supabase.from('restricted_users').select('restricted_id').eq('restricter_id', userId),
  ]);
  const bIds = (bRes.data || []).map((x) => x.blocked_id as string);
  const rIds = (rRes.data || []).map((x) => x.restricted_id as string);
  const allIds = Array.from(new Set([...bIds, ...rIds]));
  if (allIds.length === 0) return { blocked: [], restricted: [] };

  const { data: profiles } = await supabase.from('profiles').select('*').in('id', allIds);
  const pMap = new Map<string, ProfileSummary>();
  for (const p of profiles || []) pMap.set(p.id as string, toProfileSummary(p));

  return {
    blocked: bIds.map((id) => pMap.get(id)).filter((x): x is ProfileSummary => Boolean(x)),
    restricted: rIds.map((id) => pMap.get(id)).filter((x): x is ProfileSummary => Boolean(x)),
  };
}

export async function submitChatReport(params: {
  reporterId: string;
  conversationId?: string;
  messageId?: string;
  targetUserId?: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const { error } = await supabase.from('chat_reports').insert({
    reporter_id: params.reporterId,
    conversation_id: params.conversationId || null,
    message_id: params.messageId || null,
    target_user_id: params.targetUserId || null,
    reason: params.reason,
    details: (params.details || '').trim(),
  });
  if (error) throw mapChatError(error, 'Şikâyet kaydedilemedi.');
}

// ============================================================================
// 24 SAATLİK NOTLAR (60 Karakter + Müzikli Not)
// ============================================================================
export async function fetchActiveNotes(userId: string): Promise<NoteItem[]> {
  const nowIso = new Date().toISOString();
  const { data: rows, error } = await supabase
    .from('notes')
    .select('*')
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: false });

  if (error || !rows || rows.length === 0) return [];
  const authorIds = Array.from(new Set(rows.map((r) => r.author_id as string)));

  const [profilesRes, presRes, storiesRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', authorIds),
    supabase.from('user_presence').select('*').in('user_id', authorIds),
    supabase.from('stories').select('id, author_id').in('author_id', authorIds).gt('expires_at', nowIso),
  ]);

  const pMap = new Map<string, ProfileSummary>();
  for (const p of profilesRes.data || []) pMap.set(p.id as string, toProfileSummary(p));
  const onlineSet = new Set<string>();
  for (const pr of presRes.data || []) {
    if (isPresenceOnline({ is_foreground: Boolean(pr.is_foreground), last_seen_at: pr.last_seen_at as string })) {
      onlineSet.add(pr.user_id as string);
    }
  }
  const storyAuthorSet = new Set((storiesRes.data || []).map((s) => s.author_id as string));

  const notes = rows
    .map((r): NoteItem | null => {
      const author = pMap.get(r.author_id as string);
      if (!author) return null;
      return {
        id: r.id as string,
        author_id: r.author_id as string,
        body: r.body as string,
        audience: (r.audience as 'mutuals' | 'close_friends') || 'mutuals',
        music_track: (r.music_track as NoteMusicTrack | null) ?? null,
        created_at: r.created_at as string,
        expires_at: r.expires_at as string,
        author,
        hasActiveStory: storyAuthorSet.has(author.id),
        isOnlineNow: onlineSet.has(author.id),
      };
    })
    .filter((x): x is NoteItem => x !== null);

  notes.sort((a, b) => {
    if (a.author_id === userId) return -1;
    if (b.author_id === userId) return 1;
    return b.created_at.localeCompare(a.created_at);
  });
  notesMemoryCache.set(userId, notes);
  return notes;
}

export async function uploadPublicNoteVideo(
  userId: string,
  blob: Blob,
  ext: string
): Promise<string> {
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'webm';
  const cleanMime = (blob.type || (safeExt === 'mp4' ? 'video/mp4' : 'video/webm')).split(';')[0];
  const path = `${userId}/note-video-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${safeExt}`;
  let payload: Blob = blob;
  try {
    const ab = await blob.arrayBuffer();
    payload = new Blob([ab], { type: cleanMime });
  } catch {
    payload = blob;
  }

  // post-media herkese açık (public: true) ve video/webm, video/mp4, video/quicktime destekler
  const { error } = await supabase.storage.from('post-media').upload(path, payload, {
    contentType: cleanMime,
    upsert: false,
  });
  if (error) throw mapChatError(error, 'Görüntülü not yüklenemedi.');
  const { data } = supabase.storage.from('post-media').getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Notlar ve yorumlar için herkese açık sesli mesaj yükleyici.
 * Önce gerçek ses MIME tipiyle (audio/wav, audio/mp4, audio/webm) yüklemeyi dener;
 * 049 migrasyonu henüz uygulanmadıysa post-media'nın izin verdiği video/webm başlığıyla
 * güvenli şekilde yükler (oynatıcı tüm tarayıcı/WebView'lerde sorunsuz çözer).
 */
export async function uploadPublicVoiceAudio(
  userId: string,
  blob: Blob,
  ext: string,
  prefix: 'note-voice' | 'comment-voice' = 'note-voice'
): Promise<string> {
  const safeExt = (ext || 'webm').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'webm';
  const cleanMime =
    safeExt === 'wav'
      ? 'audio/wav'
      : safeExt === 'm4a' || safeExt === 'mp4'
        ? 'audio/mp4'
        : safeExt === 'ogg'
          ? 'audio/ogg'
          : 'audio/webm';

  let payload: Blob = blob;
  try {
    const ab = await blob.arrayBuffer();
    payload = new Blob([ab], { type: cleanMime });
  } catch {
    payload = blob;
  }

  const baseName = `${userId}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const primaryPath = `${baseName}.${safeExt}`;

  const { error } = await supabase.storage.from('post-media').upload(primaryPath, payload, {
    contentType: cleanMime,
    upsert: false,
  });

  if (!error) {
    const { data } = supabase.storage.from('post-media').getPublicUrl(primaryPath);
    return data.publicUrl;
  }

  const errMsg = (error.message || '').toLowerCase();
  const isMimeError =
    errMsg.includes('mime') ||
    errMsg.includes('not supported') ||
    errMsg.includes('invalid') ||
    String((error as { statusCode?: string | number }).statusCode || '') === '415';

  if (isMimeError) {
    const fallbackMime = safeExt === 'm4a' || safeExt === 'mp4' ? 'video/mp4' : 'video/webm';
    const fallbackExt = fallbackMime === 'video/mp4' ? 'mp4' : 'webm';
    const fallbackPath = `${baseName}.${fallbackExt}`;
    const ab = await payload.arrayBuffer();
    const wrapped = new Blob([ab], { type: fallbackMime });
    const { error: fbErr } = await supabase.storage.from('post-media').upload(fallbackPath, wrapped, {
      contentType: fallbackMime,
      upsert: false,
    });
    if (!fbErr) {
      const { data } = supabase.storage.from('post-media').getPublicUrl(fallbackPath);
      return data.publicUrl;
    }
    throw mapChatError(fbErr, 'Ses kaydı yüklenemedi.');
  }

  throw mapChatError(error, 'Ses kaydı yüklenemedi.');
}

export async function upsertMyNote(params: {
  authorId: string;
  body: string;
  audience: 'mutuals' | 'close_friends';
  musicTrack?: NoteMusicTrack | null;
}): Promise<void> {
  const rich = params.musicTrack?.richMeta;
  const hasVideoNote = Boolean(rich?.videoNoteUrl);
  const hasVoiceNote = Boolean(rich?.voiceNoteUrl);
  // Görüntülü not varsa yazı yazılamaz
  const clean = hasVideoNote ? '' : params.body.trim().slice(0, 60);
  // Kural: Sesli not ile şarkı aynı anda olamaz
  const hasMusic =
    !hasVoiceNote &&
    Boolean(params.musicTrack && params.musicTrack.id !== '__rich_only__' && params.musicTrack.title);
  const hasRichAttachment = Boolean(rich?.gifUrl || rich?.stickerEmoji || hasVideoNote || hasVoiceNote);

  if (!clean && !hasMusic && !hasRichAttachment) {
    throw new RekaAuthError('Bir düşünce yaz, şarkı seç veya sesli/görüntülü not ekle.', 'empty_note');
  }

  // DB body uzunluk kısıtına (1..60) uyumlu kayıt
  const finalBody =
    clean ||
    (hasVoiceNote
      ? '🎙️'
      : hasVideoNote
        ? '🎥'
        : rich?.gifUrl
          ? 'GIF'
          : rich?.stickerEmoji
            ? rich.stickerEmoji
            : '🎵');
  const finalMusicTrack = hasVoiceNote
    ? {
        id: '__rich_only__',
        title: '',
        artist: '',
        musicOnly: !clean,
        richMeta: rich,
      }
    : params.musicTrack
      ? { ...params.musicTrack, musicOnly: !clean }
      : null;

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from('notes').upsert(
    {
      author_id: params.authorId,
      body: finalBody,
      audience: params.audience,
      music_track: finalMusicTrack,
      created_at: new Date().toISOString(),
      expires_at: expiresAt,
    },
    { onConflict: 'author_id' }
  );
  if (error) throw mapChatError(error, 'Not kaydedilemedi.');

  // Notta @kullaniciadi ile etiketlenen kişilere DM bildirimi gönder
  const mentioned = extractMentionedUsernames(clean);
  if (mentioned.length > 0) {
    void notifyMentionedUsersInDm({
      senderId: params.authorId,
      usernames: mentioned,
      sourceType: 'note',
      previewText: clean,
      musicLabel: hasMusic && params.musicTrack
        ? `${params.musicTrack.title} · ${params.musicTrack.artist}`
        : null,
    });
  }
}

export function extractMentionedUsernames(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/@([a-z0-9._]{2,30})/gi) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

export async function notifyMentionedUsersInDm(params: {
  senderId: string;
  usernames?: string[];
  userIds?: string[];
  sourceType: 'note' | 'post' | 'reks' | 'story' | 'comment';
  contentId?: string | null;
  previewText?: string;
  musicLabel?: string | null;
}): Promise<void> {
  try {
    const cleanNames = Array.from(
      new Set((params.usernames || []).map((u) => u.replace(/^@/, '').trim().toLowerCase()).filter(Boolean))
    );
    const targetIds = new Set<string>(
      (params.userIds || []).filter((id) => Boolean(id) && id !== params.senderId)
    );
    const targetUsernameById = new Map<string, string>();

    if (cleanNames.length > 0) {
      const { data: rows } = await supabase
        .from('profiles')
        .select('id, username')
        .in('username', cleanNames);
      for (const r of rows || []) {
        const uid = r.id as string;
        if (uid && uid !== params.senderId) {
          targetIds.add(uid);
          targetUsernameById.set(uid, (r.username as string) || '');
        }
      }
    }

    const targets = Array.from(targetIds).slice(0, 10);
    if (targets.length === 0) return;

    const { data: senderRow } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, avatar_path, website')
      .eq('id', params.senderId)
      .maybeSingle();
    const senderSummary = senderRow ? toProfileSummary(senderRow) : null;

    const missingTargetIds = targets.filter((id) => !targetUsernameById.has(id));
    if (missingTargetIds.length > 0) {
      const { data: extraRows } = await supabase
        .from('profiles')
        .select('id, username')
        .in('id', missingTargetIds);
      for (const r of extraRows || []) {
        targetUsernameById.set(r.id as string, (r.username as string) || '');
      }
    }

    const labelByType: Record<typeof params.sourceType, string> = {
      note: 'Notunda senden bahsetti',
      post: 'Gönderisinde senden bahsetti',
      reks: "Reks'inde senden bahsetti",
      story: 'Hikâyesinde senden bahsetti',
      comment: 'Bir yorumda senden bahsetti',
    };
    const mentionLabel = labelByType[params.sourceType];
    const cleanPreview = (params.previewText || '').trim().slice(0, 140);

    await Promise.allSettled(
      targets.map(async (targetId) => {
        const convId = await createOrGetDirectConversation(targetId);
        const targetUsername = targetUsernameById.get(targetId) || '';
        const mentionCardMeta = {
          sourceType: params.sourceType,
          previewText: cleanPreview,
          musicLabel: params.musicLabel || null,
          label: mentionLabel,
          senderUsername: senderSummary?.username || '',
          senderDisplayName: senderSummary?.display_name || '',
          senderAvatarUrl: senderSummary?.resolvedAvatarUrl || null,
          targetUsername,
        };

        if (params.sourceType === 'note' || !params.contentId) {
          await sendChatMessage({
            conversationId: convId,
            senderId: params.senderId,
            messageType: 'text',
            body: cleanPreview ? `“${cleanPreview}”\n${mentionLabel}` : mentionLabel,
            metadata: {
              mention_card: mentionCardMeta,
            },
          });
          return;
        }

        const sharedType: SharedContentType =
          params.sourceType === 'story'
            ? 'story'
            : params.sourceType === 'reks'
              ? 'reel'
              : 'post';

        await sendChatMessage({
          conversationId: convId,
          senderId: params.senderId,
          messageType: 'reka_content',
          body: cleanPreview ? `${mentionLabel}: “${cleanPreview}”` : mentionLabel,
          sharedContentType: sharedType,
          sharedContentId: params.contentId,
          metadata: {
            mention_card: mentionCardMeta,
          },
        });
      })
    );
  } catch {
    // DM etiket bildirimi ana paylaşımı asla engellemez
  }
}

export async function deleteMyNote(authorId: string): Promise<void> {
  const { error } = await supabase.from('notes').delete().eq('author_id', authorId);
  if (error) throw mapChatError(error, 'Not silinemedi.');
}

// ============================================================================
// KESİMLER (KİŞİSEL ŞEFFAF PNG ÇIKARTMALAR)
// ============================================================================
export async function fetchCustomStickers(userId: string): Promise<CustomStickerItem[]> {
  const { data, error } = await supabase
    .from('user_custom_stickers')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return Promise.all(
    data.map(async (row) => ({
      id: row.id as string,
      user_id: row.user_id as string,
      storage_path: row.storage_path as string,
      label: (row.label as string) || 'Kesim',
      created_at: row.created_at as string,
      signedUrl: await getSignedChatMediaUrl(row.storage_path as string),
    }))
  );
}

export async function saveCustomSticker(
  userId: string,
  pngBlob: Blob,
  label = 'Kesim'
): Promise<CustomStickerItem> {
  const path = `cutouts/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`;
  const { error: upErr } = await supabase.storage.from('chat-media').upload(path, pngBlob, {
    contentType: 'image/png',
    upsert: false,
  });
  if (upErr) throw mapChatError(upErr, 'Kesim dosyası kaydedilemedi.');

  const { data, error } = await supabase
    .from('user_custom_stickers')
    .insert({ user_id: userId, storage_path: path, label: label.trim() || 'Kesim' })
    .select('*')
    .single();
  if (error || !data) {
    await cleanupOrphanAttachments([path]);
    throw mapChatError(error, 'Kesim çıkartması kaydedilemedi.');
  }
  return {
    id: data.id as string,
    user_id: data.user_id as string,
    storage_path: data.storage_path as string,
    label: data.label as string,
    created_at: data.created_at as string,
    signedUrl: await getSignedChatMediaUrl(path),
  };
}

export async function deleteCustomSticker(id: string, storagePath: string): Promise<void> {
  const { error } = await supabase.from('user_custom_stickers').delete().eq('id', id);
  if (error) throw mapChatError(error, 'Kesim silinemedi.');
  await cleanupOrphanAttachments([storagePath]);
}

// ============================================================================
// KONUM & SÜRELİ CANLI KONUM
// ============================================================================
export async function shareLocationMessage(params: {
  conversationId: string;
  userId: string;
  lat: number;
  lng: number;
  label: string;
  liveDurationMinutes?: 0 | 15 | 60 | 480;
}): Promise<{ message: ChatMessageItem; share: LocationShareItem }> {
  const isLive = Boolean(params.liveDurationMinutes && params.liveDurationMinutes > 0);
  const expiresAt = isLive
    ? new Date(Date.now() + (params.liveDurationMinutes || 15) * 60 * 1000).toISOString()
    : null;

  const msg = await sendChatMessage({
    conversationId: params.conversationId,
    senderId: params.userId,
    messageType: isLive ? 'live_location' : 'location',
    body: params.label || (isLive ? 'Canlı konum' : 'Konum'),
    metadata: {
      lat: params.lat,
      lng: params.lng,
      label: params.label,
      is_live: isLive,
      expires_at: expiresAt,
    },
  });

  const { data: shareRow, error } = await supabase
    .from('location_shares')
    .insert({
      conversation_id: params.conversationId,
      message_id: msg.id,
      user_id: params.userId,
      lat: params.lat,
      lng: params.lng,
      label: params.label || '',
      is_live: isLive,
      expires_at: expiresAt,
    })
    .select('*')
    .single();

  if (error || !shareRow) {
    throw mapChatError(error, 'Konum kaydı oluşturulamadı.');
  }

  return { message: msg, share: shareRow as LocationShareItem };
}

export async function updateLiveLocationCoords(
  shareId: string,
  lat: number,
  lng: number
): Promise<void> {
  await supabase
    .from('location_shares')
    .update({ lat, lng, updated_at: new Date().toISOString() })
    .eq('id', shareId);
}

export async function stopLiveLocationShare(shareId: string): Promise<void> {
  const { error } = await supabase
    .from('location_shares')
    .update({ is_live: false, stopped_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', shareId);
  if (error) throw mapChatError(error, 'Canlı konum durdurulamadı.');
}

export async function fetchConversationLiveLocations(
  conversationId: string
): Promise<LocationShareItem[]> {
  const { data } = await supabase
    .from('location_shares')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('updated_at', { ascending: false })
    .limit(20);
  return (data || []) as LocationShareItem[];
}

// ============================================================================
// ARAMA OTURUMLARI (WebRTC Call Sessions)
// ============================================================================
export interface CallHistoryEntry {
  id: string;
  conversationId: string;
  isGroup: boolean;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  peerUserId: string | null;
  memberIds: string[];
  callType: 'audio' | 'video';
  direction: 'outgoing' | 'incoming';
  status: CallSessionItem['status'];
  isMissed: boolean;
  startedAt: string;
  connectedAt: string | null;
  endedAt: string | null;
  durationSec: number;
}

export async function fetchUserCallHistory(userId: string): Promise<CallHistoryEntry[]> {
  const conversations = await fetchInboxConversations(userId);
  if (conversations.length === 0) return [];

  const convMap = new Map<string, ConversationSummary>();
  for (const c of conversations) convMap.set(c.id, c);
  const convIds = conversations.map((c) => c.id);

  const { data: rows, error } = await supabase
    .from('call_sessions')
    .select('*')
    .in('conversation_id', convIds)
    .order('started_at', { ascending: false })
    .limit(120);

  if (error || !rows) return [];

  const entries: CallHistoryEntry[] = [];
  for (const row of rows) {
    const cid = row.conversation_id as string;
    const conv = convMap.get(cid);
    if (!conv) continue;

    const isGroup = conv.kind === 'group';
    const other = conv.otherMember;
    const displayName = isGroup
      ? conv.title || 'Grup Sohbeti'
      : other?.nickname || other?.profile.display_name || 'Reka Kullanıcısı';
    const username = isGroup ? 'grup' : other?.profile.username || 'reka';
    const avatarUrl = isGroup
      ? conv.groupAvatarUrl || null
      : other?.profile.resolvedAvatarUrl || null;

    const callerId = row.caller_id as string;
    const direction: 'outgoing' | 'incoming' = callerId === userId ? 'outgoing' : 'incoming';
    const status = (row.status as CallSessionItem['status']) || 'ended';
    const connectedAt = (row.connected_at as string | null) ?? null;
    const endedAt = (row.ended_at as string | null) ?? null;
    const startedAt = row.started_at as string;

    const isMissed =
      direction === 'incoming' &&
      (['missed', 'declined', 'busy', 'cancelled'].includes(status) ||
        (!connectedAt && status === 'ended'));

    let durationSec = 0;
    if (connectedAt && endedAt) {
      durationSec = Math.max(
        0,
        Math.round((new Date(endedAt).getTime() - new Date(connectedAt).getTime()) / 1000)
      );
    }

    entries.push({
      id: row.id as string,
      conversationId: cid,
      isGroup,
      displayName,
      username,
      avatarUrl,
      peerUserId: other?.user_id || null,
      memberIds: conv.members.map((m) => m.user_id).filter((id) => id !== userId),
      callType: (row.call_type as 'audio' | 'video') || 'audio',
      direction,
      status,
      isMissed,
      startedAt,
      connectedAt,
      endedAt,
      durationSec,
    });
  }

  return entries;
}

export async function createCallSession(params: {
  conversationId: string;
  callerId: string;
  calleeId: string;
  callType: 'audio' | 'video';
}): Promise<CallSessionItem> {
  const { data, error } = await supabase
    .from('call_sessions')
    .insert({
      conversation_id: params.conversationId,
      caller_id: params.callerId,
      call_type: params.callType,
      status: 'ringing',
    })
    .select('*')
    .single();

  if (error || !data) throw mapChatError(error, 'Arama başlatılamadı.');

  await supabase.from('call_participants').insert([
    { call_id: data.id, user_id: params.callerId, state: 'joined', joined_at: new Date().toISOString() },
    { call_id: data.id, user_id: params.calleeId, state: 'ringing' },
  ]);

  return data as CallSessionItem;
}

export async function updateCallSessionStatus(
  callId: string,
  status: CallSessionItem['status'],
  endReason?: string
): Promise<void> {
  const patch: Record<string, unknown> = { status };
  if (status === 'active') patch.connected_at = new Date().toISOString();
  if (['ended', 'declined', 'missed', 'busy', 'cancelled'].includes(status)) {
    patch.ended_at = new Date().toISOString();
    if (endReason) patch.end_reason = endReason;
  }
  await supabase.from('call_sessions').update(patch).eq('id', callId);
}

// ============================================================================
// REKA İÇERİĞİ PAYLAŞIMI (Gizli hesap & silinmiş/süresi dolmuş kontrolü!)
// ============================================================================
export async function resolveRekaContentForViewer(
  type: SharedContentType,
  id: string,
  viewerId: string
): Promise<ResolvedRekaContent> {
  const unavailable: ResolvedRekaContent = {
    available: false,
    type,
    id,
    title: 'Bu içerik kullanılamıyor',
    subtitle: 'İçerik silinmiş, süresi dolmuş veya gizli hesaba ait olabilir.',
  };

  try {
    if (type === 'profile') {
      const { data: p } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
      if (!p) return unavailable;
      const summary = toProfileSummary(p);
      return {
        available: true,
        type,
        id,
        title: summary.display_name,
        subtitle: `@${summary.username}`,
        thumbnailUrl: summary.resolvedAvatarUrl,
        authorUsername: summary.username,
        authorDisplayName: summary.display_name,
        authorAvatarUrl: summary.resolvedAvatarUrl,
        bio: summary.bio,
        routePath: `/u/${summary.username}`,
      };
    }

    if (type === 'post' || type === 'reel') {
      const { data: post } = await supabase
        .from('posts')
        .select('id, author_id, caption, extras')
        .eq('id', id)
        .maybeSingle();
      if (!post) return unavailable;

      const { data: author } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', post.author_id)
        .maybeSingle();
      if (!author) return unavailable;

      // Gizli hesap kontrolü: alıcı sahibi değilse ve takip etmiyorsa içeriği açığa çıkarma!
      if (author.is_private && author.id !== viewerId) {
        const { data: followRow } = await supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', viewerId)
          .eq('following_id', author.id)
          .maybeSingle();
        if (!followRow) return unavailable;
      }

      const authorSummary = toProfileSummary(author);

      const { data: mediaRows } = await supabase
        .from('post_media')
        .select('storage_path, media_type, position')
        .eq('post_id', id)
        .order('position', { ascending: true });

      const firstMedia = (mediaRows || [])[0] as
        | { storage_path: string; media_type: 'image' | 'video' }
        | undefined;
      const thumb = firstMedia?.storage_path
        ? supabase.storage.from('post-media').getPublicUrl(firstMedia.storage_path).data.publicUrl
        : null;
      const extras =
        (post.extras as {
          reks?: { isReks?: boolean; filterName?: string; coverUrl?: string };
        } | null) || null;
      const isReks =
        type === 'reel' ||
        Boolean(extras?.reks?.isReks) ||
        (firstMedia?.media_type === 'video' && (mediaRows || []).length === 1);

      return {
        available: true,
        type: isReks ? 'reel' : 'post',
        id,
        title: `@${authorSummary.username}`,
        subtitle: (post.caption as string) || (isReks ? 'Reks videosu' : 'Reka gönderisi'),
        thumbnailUrl: thumb,
        coverUrl: extras?.reks?.coverUrl || null,
        authorUsername: authorSummary.username,
        authorDisplayName: authorSummary.display_name,
        authorAvatarUrl: authorSummary.resolvedAvatarUrl,
        mediaType: firstMedia?.media_type || 'image',
        mediaCount: (mediaRows || []).length,
        isReks,
        filterName: extras?.reks?.filterName || 'none',
        caption: (post.caption as string) || '',
        routePath: isReks ? '/reels' : `/u/${authorSummary.username}`,
      };
    }

    if (type === 'story') {
      const nowIso = new Date().toISOString();
      const { data: st } = await supabase
        .from('stories')
        .select('id, author_id, storage_path, media_type, filter_name, caption, expires_at')
        .eq('id', id)
        .gt('expires_at', nowIso)
        .maybeSingle();
      if (!st) return unavailable;

      const { data: author } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', st.author_id)
        .maybeSingle();
      if (!author) return unavailable;

      if (author.is_private && author.id !== viewerId) {
        const { data: followRow } = await supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', viewerId)
          .eq('following_id', author.id)
          .maybeSingle();
        if (!followRow) return unavailable;
      }

      const authorSummary = toProfileSummary(author);
      const { data: signed } = await supabase.storage
        .from('story-media')
        .createSignedUrl(st.storage_path as string, 600);

      return {
        available: true,
        type,
        id,
        title: `@${authorSummary.username} hikâyesi`,
        subtitle: (st.caption as string) || '24 saatlik aktif hikâye',
        thumbnailUrl: signed?.signedUrl || null,
        authorUsername: authorSummary.username,
        authorDisplayName: authorSummary.display_name,
        authorAvatarUrl: authorSummary.resolvedAvatarUrl,
        mediaType: (st.media_type as 'image' | 'video') || 'image',
        filterName: (st.filter_name as string) || 'none',
        caption: (st.caption as string) || '',
        routePath: `/u/${authorSummary.username}`,
      };
    }

    if (type === 'hashtag' && id.startsWith('live:')) {
      const liveRoomId = id.slice(5);
      return {
        available: true,
        type,
        id,
        title: 'Canlı Yayın',
        subtitle: 'Yayına katılmak için dokun',
        routePath: `/live/${liveRoomId}`,
      };
    }

    return {
      available: true,
      type,
      id,
      title: type === 'hashtag' ? `#${id.replace(/^#/, '')}` : 'Reks',
      subtitle: 'Reka üzerinde görüntüle',
      routePath: type === 'hashtag' ? `/hashtag/${id.replace(/^#/, '')}` : '/reels',
    };
  } catch {
    return unavailable;
  }
}

export async function fetchSharedConversationItems(
  conversationId: string,
  userId: string
): Promise<{
  media: MessageAttachmentItem[];
  links: Array<{ id: string; url: string; created_at: string }>;
  rekaItems: Array<{ id: string; type: SharedContentType; contentId: string; created_at: string }>;
}> {
  const { messages } = await fetchConversationMessages({
    conversationId,
    userId,
    limit: 120,
  });

  const media: MessageAttachmentItem[] = [];
  const links: Array<{ id: string; url: string; created_at: string }> = [];
  const rekaItems: Array<{
    id: string;
    type: SharedContentType;
    contentId: string;
    created_at: string;
  }> = [];

  const urlRe = /(https?:\/\/[^\s]+)/gi;
  for (const m of messages) {
    if (m.unsent_at) continue;
    for (const att of m.attachments) {
      if (att.media_type === 'image' || att.media_type === 'video') {
        media.push(att);
      }
    }
    const foundUrls = m.body.match(urlRe);
    if (foundUrls) {
      for (const u of foundUrls) {
        links.push({ id: `${m.id}-${u}`, url: u, created_at: m.created_at });
      }
    }
    if (m.shared_content_type && m.shared_content_id) {
      rekaItems.push({
        id: m.id,
        type: m.shared_content_type,
        contentId: m.shared_content_id,
        created_at: m.created_at,
      });
    }
  }

  return { media, links, rekaItems };
}
