import { supabase } from './supabaseClient';
import { fetchFollowedHashtagNames } from './hashtagService';
import type { ProfileSummary } from '../types/social';
import { extractHashtags } from '../utils/hashtagUtils';
import { decodeRichCommentBody } from '../utils/richCommentCodec';
import { extractProfileWebsiteAndThemeSong } from '../utils/musicCodec';
import { registerUserAvatarFrame } from './profileFrames';
import { registerUserAccountType, resolveAccountType } from './creatorService';
import { resolveAvatarUrl } from '../utils/socialUtils';

export type NotificationCategory =
  | 'likes'
  | 'comments'
  | 'followers'
  | 'stories'
  | 'groups'
  | 'collabs'
  | 'calls'
  | 'hashtags';

export type RichNotificationType =
  | 'follow_request'
  | 'follow'
  | 'group_added'
  | 'collab_invite'
  | 'collab_accepted'
  | 'post_like'
  | 'post_comment'
  | 'comment_reply'
  | 'comment_like'
  | 'story_like'
  | 'story_comment'
  | 'mention'
  | 'missed_call'
  | 'hashtag_trending'
  | 'repost_like'
  | 'live_started'
  | 'live_missed'
  | 'creator_approved'
  | 'creator_rejected'
  | 'creator_application_new'
  | 'community_invite';

export interface NotificationPreferences {
  likes: boolean;
  comments: boolean;
  followers: boolean;
  stories: boolean;
  groups: boolean;
  collabs: boolean;
  calls: boolean;
  hashtags: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  likes: true,
  comments: true,
  followers: true,
  stories: true,
  groups: true,
  collabs: true,
  calls: true,
  hashtags: true,
};

export const NOTIFICATION_CATEGORY_META: Array<{
  id: NotificationCategory;
  label: string;
  description: string;
}> = [
  { id: 'likes', label: 'Beğeniler', description: 'Gönderi ve yorum beğenileri' },
  { id: 'comments', label: 'Yorumlar', description: 'Gönderi yorumları, yanıtlar ve etiketler' },
  { id: 'followers', label: 'Takipçiler', description: 'Takip istekleri ve yeni takipçiler' },
  { id: 'stories', label: 'Hikâyeler', description: 'Hikâye beğenileri, yorumları ve etiketleri' },
  { id: 'groups', label: 'Gruplar', description: 'Bir gruba eklendiğinde gelen bildirimler' },
  { id: 'collabs', label: 'Ortak gönderiler', description: 'Ortak paylaşım davetleri ve onayları' },
  { id: 'calls', label: 'Aramalar', description: 'Cevapsız sesli ve görüntülü aramalar' },
  {
    id: 'hashtags',
    label: 'Hashtag’ler',
    description: 'Takip ettiğin hashtag’lerde öne çıkan paylaşımlar',
  },
];

export interface RichNotificationItem {
  id: string;
  dedupeKey: string;
  category: NotificationCategory;
  type: RichNotificationType;
  actor: ProfileSummary;
  message: string;
  previewText?: string;
  createdAt: string;
  isRead: boolean;
  postId?: string;
  storyId?: string;
  conversationId?: string;
  commentId?: string;
  hashtagName?: string;
  thumbnailUrl?: string | null;
  groupTitle?: string;
  callType?: 'audio' | 'video';
  liveRoomId?: string;
  liveTitle?: string;
  // Takip / Ortak paylaşım canlı durumları
  followBackState?: 'none' | 'following' | 'requested';
  requestState?: 'pending' | 'accepted' | 'declined';
  collabState?: 'pending' | 'accepted' | 'declined';
  dbRowId?: string;
}

const PREFS_KEY_PREFIX = 'reka_notif_prefs_v1_';
const READ_IDS_KEY_PREFIX = 'reka_notif_read_ids_v1_';
const READ_BEFORE_KEY_PREFIX = 'reka_notif_read_before_v1_';
const DELETED_IDS_KEY_PREFIX = 'reka_notif_deleted_ids_v1_';
const OFFLINE_OPS_KEY_PREFIX = 'reka_notif_offline_ops_v1_';

type OfflineNotifOp =
  | { kind: 'prefs'; prefs: NotificationPreferences }
  | { kind: 'read_one'; dbRowId: string }
  | { kind: 'read_all' }
  | { kind: 'delete_one'; dbRowId: string }
  | { kind: 'restore_one'; dbRowId: string };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota
  }
}

export function getLocalNotificationPrefs(userId: string): NotificationPreferences {
  const saved = readJson<Partial<NotificationPreferences>>(`${PREFS_KEY_PREFIX}${userId}`, {});
  return { ...DEFAULT_NOTIFICATION_PREFS, ...saved };
}

export function saveLocalNotificationPrefs(
  userId: string,
  next: Partial<NotificationPreferences>
): NotificationPreferences {
  const merged = { ...getLocalNotificationPrefs(userId), ...next };
  writeJson(`${PREFS_KEY_PREFIX}${userId}`, merged);
  return merged;
}

function getLocalReadIds(userId: string): Set<string> {
  return new Set(readJson<string[]>(`${READ_IDS_KEY_PREFIX}${userId}`, []));
}

function addLocalReadId(userId: string, id: string): void {
  const s = getLocalReadIds(userId);
  s.add(id);
  writeJson(`${READ_IDS_KEY_PREFIX}${userId}`, Array.from(s).slice(-400));
}

function getLocalReadBeforeMs(userId: string): number {
  const raw = readJson<number>(`${READ_BEFORE_KEY_PREFIX}${userId}`, 0);
  return Number.isFinite(raw) ? raw : 0;
}

function setLocalReadBeforeMs(userId: string, ms: number): void {
  writeJson(`${READ_BEFORE_KEY_PREFIX}${userId}`, ms);
}

function getLocalDeletedIds(userId: string): Set<string> {
  return new Set(readJson<string[]>(`${DELETED_IDS_KEY_PREFIX}${userId}`, []));
}

export function markNotificationDeletedLocal(userId: string, id: string): void {
  const s = getLocalDeletedIds(userId);
  s.add(id);
  writeJson(`${DELETED_IDS_KEY_PREFIX}${userId}`, Array.from(s).slice(-500));
}

export function restoreNotificationDeletedLocal(userId: string, id: string): void {
  const s = getLocalDeletedIds(userId);
  s.delete(id);
  writeJson(`${DELETED_IDS_KEY_PREFIX}${userId}`, Array.from(s));
}

function enqueueOfflineOp(userId: string, op: OfflineNotifOp): void {
  const list = readJson<OfflineNotifOp[]>(`${OFFLINE_OPS_KEY_PREFIX}${userId}`, []);
  list.push(op);
  writeJson(`${OFFLINE_OPS_KEY_PREFIX}${userId}`, list.slice(-100));
}

export async function flushOfflineNotificationOps(userId: string): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const list = readJson<OfflineNotifOp[]>(`${OFFLINE_OPS_KEY_PREFIX}${userId}`, []);
  if (list.length === 0) return;

  const remaining: OfflineNotifOp[] = [];
  for (const op of list) {
    try {
      if (op.kind === 'prefs') {
        const { error } = await supabase
          .from('notification_preferences')
          .upsert({ user_id: userId, ...op.prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error && !isMissingTableErr(error)) remaining.push(op);
      } else if (op.kind === 'read_one') {
        const { error } = await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', op.dbRowId)
          .eq('recipient_id', userId);
        if (error && !isMissingTableErr(error)) remaining.push(op);
      } else if (op.kind === 'read_all') {
        const { error } = await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('recipient_id', userId)
          .eq('is_read', false);
        if (error && !isMissingTableErr(error)) remaining.push(op);
      } else if (op.kind === 'delete_one') {
        const { error } = await supabase
          .from('notifications')
          .update({ is_deleted: true })
          .eq('id', op.dbRowId)
          .eq('recipient_id', userId);
        if (error && !isMissingTableErr(error)) remaining.push(op);
      } else if (op.kind === 'restore_one') {
        const { error } = await supabase
          .from('notifications')
          .update({ is_deleted: false })
          .eq('id', op.dbRowId)
          .eq('recipient_id', userId);
        if (error && !isMissingTableErr(error)) remaining.push(op);
      }
    } catch {
      remaining.push(op);
    }
  }
  writeJson(`${OFFLINE_OPS_KEY_PREFIX}${userId}`, remaining);
}

function isMissingTableErr(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export async function fetchNotificationPrefs(userId: string): Promise<NotificationPreferences> {
  const local = getLocalNotificationPrefs(userId);
  try {
    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data) {
      const merged: NotificationPreferences = {
        likes: data.likes ?? local.likes,
        comments: data.comments ?? local.comments,
        followers: data.followers ?? local.followers,
        stories: data.stories ?? local.stories,
        groups: data.groups ?? local.groups,
        collabs: data.collabs ?? local.collabs,
        calls: data.calls ?? local.calls,
        hashtags: data.hashtags ?? local.hashtags,
      };
      saveLocalNotificationPrefs(userId, merged);
      return merged;
    }
  } catch {
    // offline fallback
  }
  return local;
}

export async function updateNotificationPrefs(
  userId: string,
  patch: Partial<NotificationPreferences>
): Promise<NotificationPreferences> {
  const merged = saveLocalNotificationPrefs(userId, patch);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineOp(userId, { kind: 'prefs', prefs: merged });
    return merged;
  }
  try {
    const { error } = await supabase
      .from('notification_preferences')
      .upsert(
        { user_id: userId, ...merged, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
    if (error && !isMissingTableErr(error)) {
      const msg = (error.message || '').toLowerCase();
      if (msg.includes('hashtags') || error.code === '42703' || error.code === 'PGRST204') {
        const { hashtags: _omit, ...legacyPrefs } = merged;
        await supabase
          .from('notification_preferences')
          .upsert(
            { user_id: userId, ...legacyPrefs, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' }
          );
      } else {
        enqueueOfflineOp(userId, { kind: 'prefs', prefs: merged });
      }
    }
  } catch {
    enqueueOfflineOp(userId, { kind: 'prefs', prefs: merged });
  }
  return merged;
}

export async function markNotificationRead(
  userId: string,
  item: Pick<RichNotificationItem, 'id' | 'dbRowId'>
): Promise<void> {
  addLocalReadId(userId, item.id);
  if (!item.dbRowId) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineOp(userId, { kind: 'read_one', dbRowId: item.dbRowId });
    return;
  }
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', item.dbRowId)
      .eq('recipient_id', userId);
    if (error && !isMissingTableErr(error)) {
      enqueueOfflineOp(userId, { kind: 'read_one', dbRowId: item.dbRowId });
    }
  } catch {
    enqueueOfflineOp(userId, { kind: 'read_one', dbRowId: item.dbRowId });
  }
}

export async function markAllNotificationsRead(
  userId: string,
  ids: string[]
): Promise<void> {
  const readSet = getLocalReadIds(userId);
  for (const id of ids) readSet.add(id);
  writeJson(`${READ_IDS_KEY_PREFIX}${userId}`, Array.from(readSet).slice(-400));
  setLocalReadBeforeMs(userId, Date.now());

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineOp(userId, { kind: 'read_all' });
    return;
  }
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', userId)
      .eq('is_read', false);
    if (error && !isMissingTableErr(error)) {
      enqueueOfflineOp(userId, { kind: 'read_all' });
    }
  } catch {
    enqueueOfflineOp(userId, { kind: 'read_all' });
  }
}

export async function deleteNotificationItem(
  userId: string,
  item: Pick<RichNotificationItem, 'id' | 'dbRowId'>
): Promise<void> {
  markNotificationDeletedLocal(userId, item.id);
  if (!item.dbRowId) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineOp(userId, { kind: 'delete_one', dbRowId: item.dbRowId });
    return;
  }
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_deleted: true })
      .eq('id', item.dbRowId)
      .eq('recipient_id', userId);
    if (error && !isMissingTableErr(error)) {
      enqueueOfflineOp(userId, { kind: 'delete_one', dbRowId: item.dbRowId });
    }
  } catch {
    enqueueOfflineOp(userId, { kind: 'delete_one', dbRowId: item.dbRowId });
  }
}

export async function restoreNotificationItem(
  userId: string,
  item: Pick<RichNotificationItem, 'id' | 'dbRowId'>
): Promise<void> {
  restoreNotificationDeletedLocal(userId, item.id);
  if (!item.dbRowId) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineOp(userId, { kind: 'restore_one', dbRowId: item.dbRowId });
    return;
  }
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_deleted: false })
      .eq('id', item.dbRowId)
      .eq('recipient_id', userId);
    if (error && !isMissingTableErr(error)) {
      enqueueOfflineOp(userId, { kind: 'restore_one', dbRowId: item.dbRowId });
    }
  } catch {
    enqueueOfflineOp(userId, { kind: 'restore_one', dbRowId: item.dbRowId });
  }
}

function toSummary(row: Record<string, unknown>): ProfileSummary {
  const avatarPath = (row.avatar_path as string | null) ?? null;
  const avatarUrl = (row.avatar_url as string | null) ?? null;
  const uname = (row.username as string) || 'reka';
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
    display_name: (row.display_name as string) || uname || 'Reka Kullanıcısı',
    avatar_url: avatarUrl,
    avatar_path: avatarPath,
    banner_path: parsed.bannerPath,
    avatar_frame: parsed.avatarFrameId,
    banner_frame: parsed.bannerFrameId,
    account_type: resolvedAcctType,
    bio: (row.bio as string) || '',
    website: parsed.website,
    is_private: Boolean(row.is_private),
    resolvedAvatarUrl: resolveAvatarUrl({ avatar_path: avatarPath, avatar_url: avatarUrl }),
  };
}

function summarizeCommentText(raw: string): string {
  const dec = decodeRichCommentBody(raw || '');
  if (dec.text) return dec.text.slice(0, 72);
  if (dec.attachment?.music) return `🎵 ${dec.attachment.music.title}`;
  if (dec.attachment?.photoUrl) return '📷 Fotoğraf';
  if (dec.attachment?.gifUrl) return 'GIF';
  if (dec.attachment?.sticker) return `${dec.attachment.sticker.emoji} ${dec.attachment.sticker.label}`;
  return '';
}

/**
 * Tüm 12 bildirim türünü (takip istekleri, takipçiler, grup eklemeleri, ortak gönderiler,
 * gönderi/yorum/hikâye beğenileri & yorumları, yanıtlar, etiketler, cevapsız aramalar)
 * tekilleştirilmiş, engelli/sessize alınmış kullanıcılar elenmiş ve kategori tercihlerine göre
 * filtrelenmiş biçimde getirir.
 */
export async function fetchAllRichNotifications(
  userId: string
): Promise<{
  items: RichNotificationItem[];
  prefs: NotificationPreferences;
  unreadCount: number;
}> {
  await flushOfflineNotificationOps(userId);
  const prefs = await fetchNotificationPrefs(userId);
  const localReadIds = getLocalReadIds(userId);
  const localReadBefore = getLocalReadBeforeMs(userId);
  const localDeletedIds = getLocalDeletedIds(userId);

  // 1) Engelli + kısıtlı kullanıcılar + takip ettiklerim + giden isteklerim + kendi gönderi/yorum/hikâye/sohbetlerim
  const [
    blocksOutRes,
    blocksInRes,
    restrictedRes,
    myFollowingRes,
    myOutReqRes,
    inFollowReqRes,
    inFollowsRes,
    myPostsRes,
    myCommentsRes,
    myStoriesRes,
    collabInvitesRes,
    myAcceptedCollabsRes,
    myMembershipsRes,
    dbNotifsRes,
  ] = await Promise.all([
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
    supabase.from('user_blocks').select('blocker_id').eq('blocked_id', userId),
    supabase.from('restricted_users').select('restricted_id').eq('restricter_id', userId),
    supabase.from('follows').select('following_id').eq('follower_id', userId),
    supabase.from('follow_requests').select('target_id').eq('requester_id', userId),
    supabase
      .from('follow_requests')
      .select('requester_id, created_at')
      .eq('target_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('follows')
      .select('follower_id, created_at')
      .eq('following_id', userId)
      .order('created_at', { ascending: false })
      .limit(40),
    supabase.from('posts').select('id, caption, created_at').eq('author_id', userId).limit(60),
    supabase.from('comments').select('id, post_id, body').eq('author_id', userId).limit(80),
    supabase.from('stories').select('id, storage_path, created_at').eq('author_id', userId).limit(40),
    supabase
      .from('post_collaborators')
      .select('id, post_id, inviter_id, status, created_at')
      .eq('collaborator_id', userId)
      .in('status', ['pending', 'accepted'])
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('post_collaborators')
      .select('id, post_id, collaborator_id, status, created_at')
      .eq('inviter_id', userId)
      .eq('status', 'accepted')
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('conversation_members')
      .select('conversation_id, joined_at, muted_messages_until, left_at')
      .eq('user_id', userId)
      .is('left_at', null),
    supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', userId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .limit(60),
  ]);

  // Engelli & kısıtlı kullanıcı kümesi
  const excludedUserIds = new Set<string>();
  for (const r of blocksOutRes.data || []) excludedUserIds.add(r.blocked_id as string);
  for (const r of blocksInRes.data || []) excludedUserIds.add(r.blocker_id as string);
  for (const r of restrictedRes.data || []) excludedUserIds.add(r.restricted_id as string);

  // Sessize alınan birebir sohbetlerin karşı taraf kullanıcılarını da bul
  const nowMs = Date.now();
  const mutedConvIds = new Set<string>();
  const myConvIds: string[] = [];
  for (const m of myMembershipsRes.data || []) {
    const cid = m.conversation_id as string;
    myConvIds.push(cid);
    const mutedUntil = m.muted_messages_until as string | null;
    if (mutedUntil && new Date(mutedUntil).getTime() > nowMs) {
      mutedConvIds.add(cid);
    }
  }

  const myFollowingSet = new Set((myFollowingRes.data || []).map((r) => r.following_id as string));
  const myOutReqSet = new Set((myOutReqRes.data || []).map((r) => r.target_id as string));

  const myPostIds = (myPostsRes.data || []).map((p) => p.id as string);
  const myCommentIds = (myCommentsRes.data || []).map((c) => c.id as string);
  const myStoryIds = (myStoriesRes.data || []).map((s) => s.id as string);

  // 2) İkinci aşama: gönderi/yorum/hikâye etkileşimleri, grup eklemeleri, etiket DM'leri ve cevapsız aramalar
  const [
    postLikesRes,
    postCommentsRes,
    commentRepliesRes,
    commentLikesRes,
    storyLikesRes,
    storyCommentsRes,
    convsRes,
    convMembersForMuteRes,
    sysAndMentionMsgsRes,
    missedCallsRes,
  ] = await Promise.all([
    myPostIds.length > 0
      ? supabase
          .from('likes')
          .select('user_id, post_id, created_at')
          .in('post_id', myPostIds)
          .neq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(40)
      : Promise.resolve({ data: [] }),
    myPostIds.length > 0
      ? supabase
          .from('comments')
          .select('id, author_id, post_id, parent_comment_id, body, created_at')
          .in('post_id', myPostIds)
          .neq('author_id', userId)
          .order('created_at', { ascending: false })
          .limit(40)
      : Promise.resolve({ data: [] }),
    myCommentIds.length > 0
      ? supabase
          .from('comments')
          .select('id, author_id, post_id, parent_comment_id, body, created_at')
          .in('parent_comment_id', myCommentIds)
          .neq('author_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
    myCommentIds.length > 0
      ? supabase
          .from('comment_likes')
          .select('user_id, comment_id, created_at')
          .in('comment_id', myCommentIds)
          .neq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
    myStoryIds.length > 0
      ? supabase
          .from('story_likes')
          .select('user_id, story_id, created_at')
          .in('story_id', myStoryIds)
          .neq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
    myStoryIds.length > 0
      ? supabase
          .from('story_comments')
          .select('id, author_id, story_id, body, created_at')
          .in('story_id', myStoryIds)
          .neq('author_id', userId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
    myConvIds.length > 0
      ? supabase.from('conversations').select('id, kind, title, created_by').in('id', myConvIds)
      : Promise.resolve({ data: [] }),
    mutedConvIds.size > 0
      ? supabase
          .from('conversation_members')
          .select('conversation_id, user_id')
          .in('conversation_id', Array.from(mutedConvIds))
          .neq('user_id', userId)
      : Promise.resolve({ data: [] }),
    myConvIds.length > 0
      ? supabase
          .from('messages')
          .select('id, conversation_id, sender_id, message_type, body, shared_content_type, shared_content_id, metadata, created_at')
          .in('conversation_id', myConvIds)
          .neq('sender_id', userId)
          .is('unsent_at', null)
          .order('created_at', { ascending: false })
          .limit(80)
      : Promise.resolve({ data: [] }),
    myConvIds.length > 0
      ? supabase
          .from('call_sessions')
          .select('id, conversation_id, caller_id, call_type, status, started_at, connected_at')
          .in('conversation_id', myConvIds)
          .neq('caller_id', userId)
          .in('status', ['missed', 'declined', 'busy', 'cancelled', 'ended'])
          .order('started_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  const convMap = new Map<string, { kind: string; title: string; created_by: string }>();
  for (const c of convsRes.data || []) {
    convMap.set(c.id as string, {
      kind: c.kind as string,
      title: (c.title as string) || 'Grup Sohbeti',
      created_by: c.created_by as string,
    });
  }

  // Sessize alınmış birebir sohbetlerdeki kişileri hariç tut
  for (const cm of convMembersForMuteRes.data || []) {
    const conv = convMap.get(cm.conversation_id as string);
    if (conv && conv.kind === 'direct') {
      excludedUserIds.add(cm.user_id as string);
    }
  }

  // Tüm ilgili gönderi kapaklarını ve aktör profillerini tek seferde çek
  const actorIds = new Set<string>();
  const postIdsForThumb = new Set<string>();
  const commentPostMap = new Map<string, string>();
  for (const mc of myCommentsRes.data || []) {
    commentPostMap.set(mc.id as string, mc.post_id as string);
  }

  for (const r of inFollowReqRes.data || []) actorIds.add(r.requester_id as string);
  for (const f of inFollowsRes.data || []) actorIds.add(f.follower_id as string);
  for (const l of postLikesRes.data || []) {
    actorIds.add(l.user_id as string);
    postIdsForThumb.add(l.post_id as string);
  }
  for (const c of postCommentsRes.data || []) {
    actorIds.add(c.author_id as string);
    postIdsForThumb.add(c.post_id as string);
  }
  for (const r of commentRepliesRes.data || []) {
    actorIds.add(r.author_id as string);
    postIdsForThumb.add(r.post_id as string);
  }
  for (const cl of commentLikesRes.data || []) {
    actorIds.add(cl.user_id as string);
    const pid = commentPostMap.get(cl.comment_id as string);
    if (pid) postIdsForThumb.add(pid);
  }
  for (const sl of storyLikesRes.data || []) actorIds.add(sl.user_id as string);
  for (const sc of storyCommentsRes.data || []) actorIds.add(sc.author_id as string);
  for (const ci of collabInvitesRes.data || []) {
    actorIds.add(ci.inviter_id as string);
    postIdsForThumb.add(ci.post_id as string);
  }
  for (const ca of myAcceptedCollabsRes.data || []) {
    actorIds.add(ca.collaborator_id as string);
    postIdsForThumb.add(ca.post_id as string);
  }
  for (const m of sysAndMentionMsgsRes.data || []) actorIds.add(m.sender_id as string);
  for (const call of missedCallsRes.data || []) actorIds.add(call.caller_id as string);
  if (!dbNotifsRes.error && dbNotifsRes.data) {
    for (const dn of dbNotifsRes.data) {
      if (dn.actor_id) actorIds.add(dn.actor_id as string);
      if (dn.post_id) postIdsForThumb.add(dn.post_id as string);
    }
  }

  const [profilesRes, postMediaRes] = await Promise.all([
    actorIds.size > 0
      ? supabase.from('profiles').select('*').in('id', Array.from(actorIds))
      : Promise.resolve({ data: [] }),
    postIdsForThumb.size > 0
      ? supabase
          .from('post_media')
          .select('post_id, storage_path, position')
          .in('post_id', Array.from(postIdsForThumb))
          .order('position', { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const profileMap = new Map<string, ProfileSummary>();
  for (const p of profilesRes.data || []) {
    profileMap.set(p.id as string, toSummary(p as Record<string, unknown>));
  }

  const postThumbMap = new Map<string, string>();
  for (const pm of postMediaRes.data || []) {
    const pid = pm.post_id as string;
    if (postThumbMap.has(pid)) continue;
    const { data: pub } = supabase.storage
      .from('post-media')
      .getPublicUrl(pm.storage_path as string);
    if (pub?.publicUrl) postThumbMap.set(pid, pub.publicUrl);
  }

  // Dedupe haritası (aynı davet / aynı etkileşim ASLA iki kez görünmez!)
  const deduped = new Map<string, RichNotificationItem>();

  const pushItem = (raw: Omit<RichNotificationItem, 'isRead'> & { dbIsRead?: boolean }) => {
    if (!raw.actor || raw.actor.id === userId) return;
    if (excludedUserIds.has(raw.actor.id)) return;
    if (localDeletedIds.has(raw.id) || localDeletedIds.has(raw.dedupeKey)) return;
    if (deduped.has(raw.dedupeKey)) return;

    const createdMs = new Date(raw.createdAt).getTime();
    const isRead =
      Boolean(raw.dbIsRead) ||
      localReadIds.has(raw.id) ||
      localReadIds.has(raw.dedupeKey) ||
      (localReadBefore > 0 && Number.isFinite(createdMs) && createdMs <= localReadBefore);

    deduped.set(raw.dedupeKey, { ...raw, isRead });
  };

  // A) Takip istekleri
  for (const req of inFollowReqRes.data || []) {
    const actor = profileMap.get(req.requester_id as string);
    if (!actor) continue;
    const dk = `follow_request:${actor.id}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'followers',
      type: 'follow_request',
      actor,
      message: 'seni takip etmek istiyor.',
      createdAt: req.created_at as string,
      requestState: 'pending',
      followBackState: myFollowingSet.has(actor.id)
        ? 'following'
        : myOutReqSet.has(actor.id)
          ? 'requested'
          : 'none',
    });
  }

  // B) Yeni takipçiler
  for (const f of inFollowsRes.data || []) {
    const actor = profileMap.get(f.follower_id as string);
    if (!actor) continue;
    const dk = `follow:${actor.id}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'followers',
      type: 'follow',
      actor,
      message: 'seni takip etmeye başladı.',
      createdAt: f.created_at as string,
      followBackState: myFollowingSet.has(actor.id)
        ? 'following'
        : myOutReqSet.has(actor.id)
          ? 'requested'
          : 'none',
    });
  }

  // C) Ortak gönderi davetleri (kabul/reddet) & onaylanmış ortak gönderiler (aynı post için tek kayıt!)
  for (const ci of collabInvitesRes.data || []) {
    const actor = profileMap.get(ci.inviter_id as string);
    if (!actor) continue;
    const pid = ci.post_id as string;
    const status = ci.status as string;
    if (status === 'pending') {
      const dk = `collab_invite:${pid}`;
      pushItem({
        id: dk,
        dedupeKey: dk,
        category: 'collabs',
        type: 'collab_invite',
        actor,
        message: 'seni ortak gönderiye davet etti.',
        createdAt: ci.created_at as string,
        postId: pid,
        thumbnailUrl: postThumbMap.get(pid) || null,
        collabState: 'pending',
      });
    } else if (status === 'accepted') {
      const dk = `collab_accepted:${pid}`;
      pushItem({
        id: dk,
        dedupeKey: dk,
        category: 'collabs',
        type: 'collab_accepted',
        actor,
        message: 'ile ortak gönderi paylaştınız.',
        createdAt: ci.created_at as string,
        postId: pid,
        thumbnailUrl: postThumbMap.get(pid) || null,
        collabState: 'accepted',
      });
    }
  }
  for (const ca of myAcceptedCollabsRes.data || []) {
    const actor = profileMap.get(ca.collaborator_id as string);
    if (!actor) continue;
    const pid = ca.post_id as string;
    const dk = `collab_accepted:${pid}:${actor.id}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'collabs',
      type: 'collab_accepted',
      actor,
      message: 'ile ortak gönderi paylaştınız.',
      createdAt: ca.created_at as string,
      postId: pid,
      thumbnailUrl: postThumbMap.get(pid) || null,
      collabState: 'accepted',
    });
  }

  // D) Gönderi beğenileri
  for (const l of postLikesRes.data || []) {
    const actor = profileMap.get(l.user_id as string);
    if (!actor) continue;
    const pid = l.post_id as string;
    const dk = `post_like:${pid}:${actor.id}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'likes',
      type: 'post_like',
      actor,
      message: 'gönderini beğendi.',
      createdAt: l.created_at as string,
      postId: pid,
      thumbnailUrl: postThumbMap.get(pid) || null,
    });
  }

  // E) Yoruma yanıtlar (önce ekle ki kendi gönderindeki yoruma gelen yanıt çiftlenmesin)
  for (const r of commentRepliesRes.data || []) {
    const actor = profileMap.get(r.author_id as string);
    if (!actor) continue;
    const cid = r.id as string;
    const pid = r.post_id as string;
    const dk = `comment:${cid}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'comments',
      type: 'comment_reply',
      actor,
      message: 'yorumuna yanıt verdi:',
      previewText: summarizeCommentText(r.body as string),
      createdAt: r.created_at as string,
      postId: pid,
      commentId: cid,
      thumbnailUrl: postThumbMap.get(pid) || null,
    });
  }

  // F) Gönderi yorumları
  for (const c of postCommentsRes.data || []) {
    const actor = profileMap.get(c.author_id as string);
    if (!actor) continue;
    const cid = c.id as string;
    const pid = c.post_id as string;
    const dk = `comment:${cid}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'comments',
      type: 'post_comment',
      actor,
      message: 'gönderine yorum yaptı:',
      previewText: summarizeCommentText(c.body as string),
      createdAt: c.created_at as string,
      postId: pid,
      commentId: cid,
      thumbnailUrl: postThumbMap.get(pid) || null,
    });
  }

  // G) Yorum beğenileri
  for (const cl of commentLikesRes.data || []) {
    const actor = profileMap.get(cl.user_id as string);
    if (!actor) continue;
    const cid = cl.comment_id as string;
    const pid = commentPostMap.get(cid);
    const dk = `comment_like:${cid}:${actor.id}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'likes',
      type: 'comment_like',
      actor,
      message: 'yorumunu beğendi.',
      createdAt: cl.created_at as string,
      postId: pid,
      commentId: cid,
      thumbnailUrl: pid ? postThumbMap.get(pid) || null : null,
    });
  }

  // H) Hikâye beğenileri & yorumları
  for (const sl of storyLikesRes.data || []) {
    const actor = profileMap.get(sl.user_id as string);
    if (!actor) continue;
    const sid = sl.story_id as string;
    const dk = `story_like:${sid}:${actor.id}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'stories',
      type: 'story_like',
      actor,
      message: 'hikâyeni beğendi.',
      createdAt: sl.created_at as string,
      storyId: sid,
    });
  }
  for (const sc of storyCommentsRes.data || []) {
    const actor = profileMap.get(sc.author_id as string);
    if (!actor) continue;
    const sid = sc.story_id as string;
    const dk = `story_comment:${sc.id as string}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'stories',
      type: 'story_comment',
      actor,
      message: 'hikâyene yorum yaptı:',
      previewText: (sc.body as string).slice(0, 72),
      createdAt: sc.created_at as string,
      storyId: sid,
    });
  }

  // I) Gruba eklenme & herhangi bir yerde etiketlenme (DM mention_card + grup sistem mesajları)
  for (const m of sysAndMentionMsgsRes.data || []) {
    const actor = profileMap.get(m.sender_id as string);
    if (!actor) continue;
    const cid = m.conversation_id as string;
    const meta = (m.metadata as Record<string, unknown>) || {};
    const conv = convMap.get(cid);

    if (
      m.message_type === 'system' &&
      conv?.kind === 'group' &&
      ((meta.event === 'member_added' && meta.user_id === userId) ||
        meta.event === 'group_created')
    ) {
      const dk = `group_added:${cid}`;
      pushItem({
        id: dk,
        dedupeKey: dk,
        category: 'groups',
        type: 'group_added',
        actor,
        message: `seni “${conv.title}” grubuna ekledi.`,
        createdAt: m.created_at as string,
        conversationId: cid,
        groupTitle: conv.title,
      });
      continue;
    }

    const mc = meta.mention_card as
      | { sourceType?: string; previewText?: string; label?: string }
      | undefined;
    if (mc) {
      const srcType = mc.sourceType || 'post';
      const labelBySrc: Record<string, string> = {
        post: 'seni bir gönderide etiketledi.',
        story: 'seni hikâyesinde etiketledi.',
        note: 'seni notunda etiketledi.',
        comment: 'seni bir yorumda etiketledi.',
      };
      const targetId = (m.shared_content_id as string | null) || undefined;
      const dk = `mention:${srcType}:${targetId || (m.id as string)}:${actor.id}`;
      pushItem({
        id: dk,
        dedupeKey: dk,
        category: srcType === 'story' ? 'stories' : 'comments',
        type: 'mention',
        actor,
        message: labelBySrc[srcType] || 'seni etiketledi.',
        previewText: mc.previewText ? mc.previewText.slice(0, 72) : undefined,
        createdAt: m.created_at as string,
        postId: srcType === 'post' || srcType === 'comment' ? targetId : undefined,
        storyId: srcType === 'story' ? targetId : undefined,
        conversationId: cid,
        thumbnailUrl:
          (srcType === 'post' || srcType === 'comment') && targetId
            ? postThumbMap.get(targetId) || null
            : null,
      });
    }
  }

  // J) Cevapsız aramalar (açılmayan gelen aramalar)
  for (const call of missedCallsRes.data || []) {
    const connectedAt = call.connected_at as string | null;
    const status = call.status as string;
    const isUnanswered =
      status === 'missed' ||
      status === 'declined' ||
      status === 'busy' ||
      status === 'cancelled' ||
      (!connectedAt && status === 'ended');
    if (!isUnanswered) continue;

    const actor = profileMap.get(call.caller_id as string);
    if (!actor) continue;
    const cType = (call.call_type as 'audio' | 'video') || 'audio';
    const dk = `missed_call:${call.id as string}`;
    pushItem({
      id: dk,
      dedupeKey: dk,
      category: 'calls',
      type: 'missed_call',
      actor,
      message:
        cType === 'video'
          ? 'kişisinden gelen görüntülü aramayı kaçırdın.'
          : 'kişisinden gelen sesli aramayı kaçırdın.',
      createdAt: call.started_at as string,
      conversationId: call.conversation_id as string,
      callType: cType,
    });
  }

  // K) Özel notifications tablosu kuruluysa oradaki kayıtları da birleştir (çift kayıt oluşturmadan)
  if (!dbNotifsRes.error && dbNotifsRes.data) {
    // Aynı canlı yayın için "kaçırdınız" bildirimi geldiyse eski "şu an canlı yayında" satırını gizle
    const missedLiveRoomIds = new Set<string>();
    for (const dn of dbNotifsRes.data) {
      const meta = (dn.metadata as Record<string, unknown> | null) || null;
      if (meta?.live_kind === 'live_missed' && typeof meta.live_room_id === 'string') {
        missedLiveRoomIds.add(meta.live_room_id);
      }
    }

    for (const dn of dbNotifsRes.data) {
      const actor = dn.actor_id ? profileMap.get(dn.actor_id as string) : null;
      if (!actor) continue;
      const meta = (dn.metadata as Record<string, unknown> | null) || null;
      const liveKind = typeof meta?.live_kind === 'string' ? meta.live_kind : null;
      const creatorKind = typeof meta?.creator_kind === 'string' ? meta.creator_kind : null;
      const liveRoomId = typeof meta?.live_room_id === 'string' ? meta.live_room_id : undefined;
      const liveTitle = typeof meta?.live_title === 'string' ? meta.live_title : undefined;
      const reviewNote = typeof meta?.review_note === 'string' ? meta.review_note : undefined;
      const communityTitle =
        typeof meta?.community_title === 'string' ? meta.community_title : undefined;

      if (liveKind === 'live_started' && liveRoomId && missedLiveRoomIds.has(liveRoomId)) {
        continue;
      }

      const dk = (dn.dedupe_key as string) || `db:${dn.id as string}`;
      const mappedType: RichNotificationType =
        liveKind === 'live_started'
          ? 'live_started'
          : liveKind === 'live_missed'
            ? 'live_missed'
            : creatorKind === 'creator_approved'
              ? 'creator_approved'
              : creatorKind === 'creator_rejected'
                ? 'creator_rejected'
                : creatorKind === 'creator_application_new'
                  ? 'creator_application_new'
                  : creatorKind === 'community_invite'
                    ? 'community_invite'
                    : (dn.notif_type as RichNotificationType);
      const mappedMessage =
        liveKind === 'live_started'
          ? 'şu an canlı yayında!'
          : liveKind === 'live_missed'
            ? 'kişisinden gelen canlı yayını kaçırdınız.'
            : (dn.body as string) || (dn.title as string) || 'yeni bildirim';

      pushItem({
        id: dk,
        dedupeKey: dk,
        dbRowId: dn.id as string,
        dbIsRead: Boolean(dn.is_read),
        category: dn.category as NotificationCategory,
        type: mappedType,
        actor,
        message: mappedMessage,
        previewText: liveTitle || reviewNote || communityTitle || undefined,
        createdAt: dn.created_at as string,
        postId: (dn.post_id as string | null) ?? undefined,
        storyId: (dn.story_id as string | null) ?? undefined,
        conversationId: (dn.conversation_id as string | null) ?? undefined,
        commentId: (dn.comment_id as string | null) ?? undefined,
        liveRoomId,
        liveTitle,
        thumbnailUrl: dn.post_id ? postThumbMap.get(dn.post_id as string) || null : null,
      });
    }
  }

  // L) Takip edilen hashtag'lerde öne çıkan son paylaşımlar
  if (prefs.hashtags !== false) {
    try {
      const followedTagNames = await fetchFollowedHashtagNames(userId);
      const followedTagSet = new Set(followedTagNames);
      if (followedTagSet.size > 0) {
        const { data: taggedPosts } = await supabase
          .from('posts')
          .select('id, author_id, caption, created_at')
          .neq('author_id', userId)
          .ilike('caption', '%#%')
          .order('created_at', { ascending: false })
          .limit(40);

        const matched: Array<{
          id: string;
          authorId: string;
          tag: string;
          caption: string;
          createdAt: string;
        }> = [];
        const authorIdsNeeded = new Set<string>();
        const postIdsNeeded: string[] = [];

        for (const tp of taggedPosts || []) {
          const aid = tp.author_id as string;
          if (!aid || excludedUserIds.has(aid)) continue;
          const tags = extractHashtags((tp.caption as string) || '');
          const hit = tags.find((t) => followedTagSet.has(t.normalized));
          if (!hit) continue;
          matched.push({
            id: tp.id as string,
            authorId: aid,
            tag: hit.normalized,
            caption: (tp.caption as string) || '',
            createdAt: tp.created_at as string,
          });
          if (!profileMap.has(aid)) authorIdsNeeded.add(aid);
          if (!postThumbMap.has(tp.id as string)) postIdsNeeded.push(tp.id as string);
          if (matched.length >= 6) break;
        }

        if (authorIdsNeeded.size > 0) {
          const { data: extraProfs } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, bio, website, is_private')
            .in('id', Array.from(authorIdsNeeded));
          for (const pr of extraProfs || []) {
            const p = toSummary(pr as Record<string, unknown>);
            if (p) profileMap.set(p.id, p);
          }
        }

        if (postIdsNeeded.length > 0) {
          const { data: extraMedia } = await supabase
            .from('post_media')
            .select('post_id, media_type, storage_path, sort_order')
            .in('post_id', postIdsNeeded)
            .order('sort_order', { ascending: true });
          for (const m of extraMedia || []) {
            const pid = m.post_id as string;
            if (postThumbMap.has(pid)) continue;
            if (m.media_type === 'image' && m.storage_path) {
              const { data: pub } = supabase.storage
                .from('post-media')
                .getPublicUrl(m.storage_path as string);
              if (pub?.publicUrl) postThumbMap.set(pid, pub.publicUrl);
            }
          }
        }

        for (const m of matched) {
          const actor = profileMap.get(m.authorId);
          if (!actor) continue;
          if (actor.is_private && !myFollowingSet.has(actor.id)) continue;
          const dk = `hashtag_trending:${m.id}`;
          pushItem({
            id: dk,
            dedupeKey: dk,
            category: 'hashtags',
            type: 'hashtag_trending',
            actor,
            message: `takip ettiğin #${m.tag} etiketinde yeni bir gönderi paylaştı.`,
            previewText: m.caption.slice(0, 72),
            createdAt: m.createdAt,
            postId: m.id,
            hashtagName: m.tag,
            thumbnailUrl: postThumbMap.get(m.id) || null,
          });
        }
      }
    } catch {
      // hashtag bildirimleri sessizce atlanabilir
    }
  }

  // M) Başkalarının senin repostlarından girip beğendiği gönderiler
  if (prefs.likes !== false) {
    try {
      const { data: repostLikesData, error: rlErr } = await supabase
        .from('repost_likes')
        .select('id, post_id, liker_id, created_at')
        .eq('reposter_id', userId)
        .neq('liker_id', userId)
        .order('created_at', { ascending: false })
        .limit(30);

      if (!rlErr && repostLikesData && repostLikesData.length > 0) {
        const missingLikers = new Set<string>();
        const missingPosts = new Set<string>();
        for (const r of repostLikesData) {
          const lid = r.liker_id as string;
          const pid = r.post_id as string;
          if (lid && !excludedUserIds.has(lid) && !profileMap.has(lid)) missingLikers.add(lid);
          if (pid && !postThumbMap.has(pid)) missingPosts.add(pid);
        }

        if (missingLikers.size > 0) {
          const { data: likerProfs } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, bio, website, is_private')
            .in('id', Array.from(missingLikers));
          for (const pr of likerProfs || []) {
            const p = toSummary(pr as Record<string, unknown>);
            if (p) profileMap.set(p.id, p);
          }
        }

        if (missingPosts.size > 0) {
          const { data: rlMedia } = await supabase
            .from('post_media')
            .select('post_id, media_type, storage_path, sort_order')
            .in('post_id', Array.from(missingPosts))
            .order('sort_order', { ascending: true });
          for (const m of rlMedia || []) {
            const pid = m.post_id as string;
            if (postThumbMap.has(pid)) continue;
            if (m.media_type === 'image' && m.storage_path) {
              const { data: pub } = supabase.storage
                .from('post-media')
                .getPublicUrl(m.storage_path as string);
              if (pub?.publicUrl) postThumbMap.set(pid, pub.publicUrl);
            }
          }
        }

        for (const r of repostLikesData) {
          const lid = r.liker_id as string;
          const pid = r.post_id as string;
          if (!lid || excludedUserIds.has(lid)) continue;
          const actor = profileMap.get(lid);
          if (!actor) continue;
          const dk = `repost_like:${pid}:${lid}`;
          pushItem({
            id: dk,
            dedupeKey: dk,
            category: 'likes',
            type: 'repost_like',
            actor,
            message: 'bu gönderiyi senin repostlarından beğendi.',
            createdAt: r.created_at as string,
            postId: pid,
            thumbnailUrl: postThumbMap.get(pid) || null,
          });
        }
      }
    } catch {
      // repost_likes tablosu henüz oluşturulmadıysa sessizce atla
    }
  }

  // Kategori tercihlerine göre kapalı kategorileri filtrele
  const filtered = Array.from(deduped.values())
    .filter((item) => prefs[item.category] !== false)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const unreadCount = filtered.filter((it) => !it.isRead).length;
  return { items: filtered, prefs, unreadCount };
}

/**
 * Kullanıcının yerel saat dilimine göre tarih gruplaması: Bugün, Dün, Bu hafta, Daha eski.
 */
export type NotificationDateBucket = 'today' | 'yesterday' | 'this_week' | 'older';

export function getNotificationDateBucket(iso: string): NotificationDateBucket {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'older';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startItem = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startItem) / 86_400_000);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays <= 7) return 'this_week';
  return 'older';
}

export function formatNotificationLocalTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return 'Az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa`;

  const bucket = getNotificationDateBucket(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (bucket === 'yesterday') return `Dün ${hh}:${mm}`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} g · ${hh}:${mm}`;

  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/**
 * Supabase Realtime ile yeni etkileşimleri ve bildirimleri anında dinler.
 */
export function subscribeToNotificationsRealtime(
  userId: string,
  onChange: () => void
): () => void {
  const channel = supabase
    .channel(`reka-notifs-${userId}-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'follows', filter: `following_id=eq.${userId}` },
      onChange
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'follow_requests', filter: `target_id=eq.${userId}` },
      onChange
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'post_collaborators', filter: `collaborator_id=eq.${userId}` },
      onChange
    )
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'likes' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'story_likes' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'story_comments' }, onChange)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_sessions' }, onChange)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'repost_likes', filter: `reposter_id=eq.${userId}` },
      onChange
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` },
      onChange
    )
    .subscribe();

  const onOnline = () => {
    void flushOfflineNotificationOps(userId).then(onChange);
  };
  window.addEventListener('online', onOnline);

  return () => {
    window.removeEventListener('online', onOnline);
    void supabase.removeChannel(channel);
  };
}

// ============================================================================
// CANLI YAYIN BİLDİRİMLERİ (Son 12 saatte en fazla 2 canlı yayın bildirimi kuralı)
// ============================================================================

const LIVE_NOTIF_HISTORY_KEY_PREFIX = 'reka_live_notif_history_v1_';
const LIVE_NOTIF_WINDOW_MS = 12 * 60 * 60 * 1000; // 12 saat
const LIVE_NOTIF_MAX_PER_WINDOW = 2;

function getRecentLiveNotificationTimestamps(hostId: string): number[] {
  const cutoff = Date.now() - LIVE_NOTIF_WINDOW_MS;
  const raw = readJson<number[]>(`${LIVE_NOTIF_HISTORY_KEY_PREFIX}${hostId}`, []);
  return raw.filter((ts) => typeof ts === 'number' && Number.isFinite(ts) && ts >= cutoff);
}

export async function notifyFollowersLiveStarted(params: {
  hostId: string;
  hostUsername: string;
  roomId: string;
  title: string;
}): Promise<{ notified: boolean; followerIds: string[] }> {
  const recent = getRecentLiveNotificationTimestamps(params.hostId);
  if (recent.length >= LIVE_NOTIF_MAX_PER_WINDOW) {
    // Son 12 saatte zaten 2 kez canlı yayın bildirimi gönderilmiş -> 3. ve sonraki yayınlar bildirim atmaz
    return { notified: false, followerIds: [] };
  }

  try {
    const { data: followRows, error: followErr } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', params.hostId)
      .limit(500);

    if (followErr || !followRows || followRows.length === 0) {
      // Yine de yayın başlangıç hakkını kaydet
      writeJson(`${LIVE_NOTIF_HISTORY_KEY_PREFIX}${params.hostId}`, [...recent, Date.now()]);
      return { notified: true, followerIds: [] };
    }

    const followerIds = Array.from(
      new Set(
        followRows
          .map((r) => r.follower_id as string)
          .filter((id) => Boolean(id) && id !== params.hostId)
      )
    );

    if (followerIds.length === 0) {
      writeJson(`${LIVE_NOTIF_HISTORY_KEY_PREFIX}${params.hostId}`, [...recent, Date.now()]);
      return { notified: true, followerIds: [] };
    }

    const rows = followerIds.map((recipientId) => ({
      recipient_id: recipientId,
      actor_id: params.hostId,
      category: 'stories',
      notif_type: 'mention',
      title: 'Canlı Yayın Başladı',
      body: 'şu an canlı yayında!',
      dedupe_key: `live_started:${params.roomId}`,
      metadata: {
        live_kind: 'live_started',
        live_room_id: params.roomId,
        live_title: params.title,
        host_username: params.hostUsername,
      },
    }));

    for (let i = 0; i < rows.length; i += 80) {
      const chunk = rows.slice(i, i + 80);
      await supabase.from('notifications').insert(chunk);
    }

    writeJson(`${LIVE_NOTIF_HISTORY_KEY_PREFIX}${params.hostId}`, [...recent, Date.now()]);
    return { notified: true, followerIds };
  } catch {
    return { notified: false, followerIds: [] };
  }
}

export async function notifyFollowersLiveMissed(params: {
  hostId: string;
  hostUsername: string;
  roomId: string;
  title: string;
  followerIds: string[];
  joinedViewerIds: Set<string>;
}): Promise<void> {
  const missedRecipientIds = params.followerIds.filter(
    (fid) => fid !== params.hostId && !params.joinedViewerIds.has(fid)
  );
  if (missedRecipientIds.length === 0) return;

  try {
    const rows = missedRecipientIds.map((recipientId) => ({
      recipient_id: recipientId,
      actor_id: params.hostId,
      category: 'stories',
      notif_type: 'mention',
      title: 'Kaçırılan Canlı Yayın',
      body: 'kişisinden gelen canlı yayını kaçırdınız.',
      dedupe_key: `live_missed:${params.roomId}`,
      metadata: {
        live_kind: 'live_missed',
        live_room_id: params.roomId,
        live_title: params.title,
        host_username: params.hostUsername,
      },
    }));

    for (let i = 0; i < rows.length; i += 80) {
      const chunk = rows.slice(i, i + 80);
      await supabase.from('notifications').insert(chunk);
    }
  } catch {
    // ignore notification error on teardown
  }
}
