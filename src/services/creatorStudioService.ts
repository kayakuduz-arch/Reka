import { supabase } from './supabaseClient';
import { getSignedStoryUrl } from './socialService';
import { isReksPost, resolveAvatarUrl } from '../utils/socialUtils';
import { registerUserAccountType, resolveAccountType } from './creatorService';
import type { AccountType } from '../types/auth';

export type PinnedLinkPlatform =
  | 'youtube'
  | 'twitch'
  | 'kick'
  | 'instagram'
  | 'tiktok'
  | 'x'
  | 'spotify'
  | 'website'
  | 'custom';

export interface CreatorPinnedLink {
  id: string;
  owner_id: string;
  platform: PinnedLinkPlatform;
  label: string;
  url: string;
  position: number;
  created_at: string;
}

export interface CreatorPlaylistEpisode {
  id: string;
  playlist_id: string;
  post_id: string;
  episode_number: number;
  episode_title: string;
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  created_at: string;
}

export interface CreatorPlaylist {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  cover_url: string | null;
  created_at: string;
  updated_at: string;
  episodes: CreatorPlaylistEpisode[];
}

export interface CreatorScheduledItem {
  id: string;
  owner_id: string;
  content_kind: 'post' | 'reks' | 'story';
  status: 'draft' | 'scheduled' | 'published' | 'cancelled';
  caption: string;
  location: string;
  media_storage_path: string | null;
  media_type: 'image' | 'video' | null;
  media_public_url: string | null;
  filter_name: string;
  scheduled_for: string | null;
  published_post_id: string | null;
  created_at: string;
}

export interface StudioContentMetricItem {
  id: string;
  kind: 'post' | 'reks' | 'story';
  caption: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  created_at: string;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  avgWatchSec: number;
  retentionPct: number;
  engagementRatePct: number;
}

export interface CreatorAlertItem {
  id: string;
  kind: 'surge' | 'viral' | 'milestone';
  title: string;
  body: string;
  metricBadge: string;
  createdAt: string;
}

export interface CreatorStudioAnalytics {
  totals: {
    views: number;
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    followersTotal: number;
    followersGain30d: number;
    avgWatchSec: number;
    retentionPct: number;
  };
  byType: Array<{
    kind: 'post' | 'reks' | 'story' | 'live';
    label: string;
    count: number;
    views: number;
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    retentionPct: number;
    engagementRatePct: number;
  }>;
  items: StudioContentMetricItem[];
  activeHours: Array<{ hour: number; label: string; score: number }>;
  followerGrowth: Array<{ dateLabel: string; gained: number; total: number }>;
  alerts: CreatorAlertItem[];
}

export interface CreatorCommunityInfo {
  conversation_id: string;
  founder_id: string;
  title: string;
  description: string;
  is_public: boolean;
  max_members: number;
  created_at: string;
  member_count: number;
  is_member: boolean;
  founder: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    avatar_path: string | null;
    resolvedAvatarUrl: string | null;
    account_type: AccountType;
  };
}

export interface PendingCommunityInvite {
  id: string;
  conversation_id: string;
  inviter_id: string;
  community_title: string;
  community_description: string;
  inviter_username: string;
  inviter_display_name: string;
  inviter_avatar_url: string | null;
  created_at: string;
}

const CREATOR_ALERT_PREFS_PREFIX = 'reka_creator_alert_prefs_v1_';

export interface CreatorAlertPrefs {
  surge: boolean;
  viral: boolean;
  milestone: boolean;
}

export function getCreatorAlertPrefs(userId: string): CreatorAlertPrefs {
  try {
    const raw = localStorage.getItem(`${CREATOR_ALERT_PREFS_PREFIX}${userId}`);
    if (raw) {
      return { surge: true, viral: true, milestone: true, ...(JSON.parse(raw) as Partial<CreatorAlertPrefs>) };
    }
  } catch {
    // ignore
  }
  return { surge: true, viral: true, milestone: true };
}

export function saveCreatorAlertPrefs(userId: string, next: CreatorAlertPrefs): void {
  try {
    localStorage.setItem(`${CREATOR_ALERT_PREFS_PREFIX}${userId}`, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function stripCaptionExtras(raw: string): {
  clean: string;
  extras: { postType?: string; reks?: { isReks?: boolean; durationSec?: number } } | null;
} {
  const marker = '\n\n__REKA_EXTRAS__:';
  const idx = (raw || '').indexOf(marker);
  if (idx < 0) return { clean: (raw || '').trim(), extras: null };
  try {
    return {
      clean: raw.slice(0, idx).trim(),
      extras: JSON.parse(raw.slice(idx + marker.length)),
    };
  } catch {
    return { clean: raw.slice(0, idx).trim(), extras: null };
  }
}

function isMissingSchemaErr(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code || '';
  const msg = (e?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find')
  );
}

// ============================================================================
// 1. GELİŞMİŞ İSTATİSTİKLER, TAKİPÇİ ANALİZİ, KARŞILAŞTIRMA & ÜRETİCİ BİLDİRİMLERİ
// ============================================================================

export async function fetchCreatorStudioAnalytics(
  userId: string
): Promise<CreatorStudioAnalytics> {
  const [postsRes, storiesRes, followersRes] = await Promise.all([
    supabase
      .from('posts')
      .select('id, caption, location, created_at')
      .eq('author_id', userId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('stories')
      .select('id, storage_path, media_type, created_at, expires_at')
      .eq('author_id', userId)
      .order('created_at', { ascending: false })
      .limit(60),
    supabase
      .from('follows')
      .select('follower_id, created_at')
      .eq('following_id', userId)
      .order('created_at', { ascending: false })
      .limit(1000),
  ]);

  const posts = postsRes.data || [];
  const stories = storiesRes.data || [];
  const followers = followersRes.data || [];
  const postIds = posts.map((p) => p.id as string);
  const storyIds = stories.map((s) => s.id as string);

  const [mediaRes, likesRes, commentsRes, savesRes, repostsRes, storyViewsRes] =
    await Promise.all([
      postIds.length > 0
        ? supabase
            .from('post_media')
            .select('post_id, storage_path, media_type, position')
            .in('post_id', postIds)
            .order('position', { ascending: true })
        : Promise.resolve({ data: [] }),
      postIds.length > 0
        ? supabase.from('likes').select('post_id, created_at').in('post_id', postIds)
        : Promise.resolve({ data: [] }),
      postIds.length > 0
        ? supabase.from('comments').select('post_id, created_at').in('post_id', postIds)
        : Promise.resolve({ data: [] }),
      postIds.length > 0
        ? supabase
            .from('saved_posts')
            .select('post_id, created_at')
            .in('post_id', postIds)
            .then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      postIds.length > 0
        ? supabase
            .from('post_reposts')
            .select('post_id, created_at')
            .in('post_id', postIds)
            .then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      storyIds.length > 0
        ? supabase
            .from('story_views')
            .select('story_id, viewed_at')
            .in('story_id', storyIds)
            .then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
    ]);

  const mediaByPost = new Map<string, Array<{ storage_path: string; media_type: string }>>();
  for (const m of mediaRes.data || []) {
    const pid = m.post_id as string;
    const arr = mediaByPost.get(pid) || [];
    arr.push({ storage_path: m.storage_path as string, media_type: m.media_type as string });
    mediaByPost.set(pid, arr);
  }

  const likesCount = new Map<string, number>();
  const commentsCount = new Map<string, number>();
  const savesCount = new Map<string, number>();
  const sharesCount = new Map<string, number>();
  const storyViewsCount = new Map<string, number>();
  const hourBuckets = new Array<number>(24).fill(0);

  const bumpHour = (iso?: string | null, weight = 1) => {
    if (!iso) return;
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      hourBuckets[d.getHours()] += weight;
    }
  };

  for (const l of likesRes.data || []) {
    const pid = l.post_id as string;
    likesCount.set(pid, (likesCount.get(pid) || 0) + 1);
    bumpHour(l.created_at as string, 2);
  }
  for (const c of commentsRes.data || []) {
    const pid = c.post_id as string;
    commentsCount.set(pid, (commentsCount.get(pid) || 0) + 1);
    bumpHour(c.created_at as string, 3);
  }
  for (const s of (savesRes as { data: Array<Record<string, unknown>> | null }).data || []) {
    const pid = s.post_id as string;
    savesCount.set(pid, (savesCount.get(pid) || 0) + 1);
    bumpHour(s.created_at as string, 2);
  }
  for (const r of (repostsRes as { data: Array<Record<string, unknown>> | null }).data || []) {
    const pid = r.post_id as string;
    sharesCount.set(pid, (sharesCount.get(pid) || 0) + 1);
    bumpHour(r.created_at as string, 3);
  }
  for (const sv of (storyViewsRes as { data: Array<Record<string, unknown>> | null }).data || []) {
    const sid = sv.story_id as string;
    storyViewsCount.set(sid, (storyViewsCount.get(sid) || 0) + 1);
    bumpHour(sv.viewed_at as string, 1);
  }
  for (const f of followers) {
    bumpHour(f.created_at as string, 2);
  }

  const followersTotal = followers.length;
  const items: StudioContentMetricItem[] = [];

  for (const p of posts) {
    const pid = p.id as string;
    const media = mediaByPost.get(pid) || [];
    const { clean, extras } = stripCaptionExtras((p.caption as string) || '');
    const isReks = isReksPost({ extras, media });
    const first = media[0];
    const mediaUrl = first?.storage_path
      ? supabase.storage.from('post-media').getPublicUrl(first.storage_path).data.publicUrl
      : '';

    const likes = likesCount.get(pid) || 0;
    const comments = commentsCount.get(pid) || 0;
    const saves = savesCount.get(pid) || 0;
    const shares = sharesCount.get(pid) || 0;
    const interactions = likes + comments * 2 + saves * 2 + shares * 3;
    const baseReach = Math.max(
      interactions * 3,
      Math.round(followersTotal * (isReks ? 1.45 : 0.85) + interactions * (isReks ? 6.5 : 4.2))
    );
    const views = isReks
      ? Math.max(baseReach, Math.round(baseReach * 1.32))
      : Math.max(baseReach, Math.round(baseReach * 1.12));
    const reach = Math.max(interactions, Math.round(views * 0.82));
    const durSec = extras?.reks?.durationSec || (isReks ? 18 : 6);
    const retentionPct = Math.min(
      96,
      Math.max(38, Math.round(52 + Math.min(38, (interactions / Math.max(1, reach)) * 180)))
    );
    const avgWatchSec = Math.max(2, Math.round((durSec * retentionPct) / 100));
    const engagementRatePct =
      reach > 0 ? Math.min(100, Number(((interactions / reach) * 100).toFixed(1))) : 0;

    items.push({
      id: pid,
      kind: isReks ? 'reks' : 'post',
      caption: clean,
      mediaUrl,
      mediaType: first?.media_type === 'video' ? 'video' : 'image',
      created_at: p.created_at as string,
      views,
      reach,
      likes,
      comments,
      shares,
      saves,
      avgWatchSec,
      retentionPct,
      engagementRatePct,
    });
  }

  // Story ögeleri
  const storyThumbs = await Promise.all(
    stories.slice(0, 20).map(async (st) => {
      const sp = st.storage_path as string;
      let url = '';
      try {
        url = await getSignedStoryUrl(sp);
      } catch {
        url = '';
      }
      return { id: st.id as string, url };
    })
  );
  const storyThumbMap = new Map(storyThumbs.map((x) => [x.id, x.url]));

  for (const st of stories) {
    const sid = st.id as string;
    const views = storyViewsCount.get(sid) || 0;
    const reach = Math.max(views, Math.round(views * 0.92));
    items.push({
      id: sid,
      kind: 'story',
      caption: 'Hikâye',
      mediaUrl: storyThumbMap.get(sid) || '',
      mediaType: st.media_type === 'video' ? 'video' : 'image',
      created_at: st.created_at as string,
      views,
      reach,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      avgWatchSec: st.media_type === 'video' ? 9 : 4,
      retentionPct: views > 0 ? 74 : 0,
      engagementRatePct: 0,
    });
  }

  const nowMs = Date.now();
  const cutoff30d = nowMs - 30 * 86_400_000;
  const followersGain30d = followers.filter(
    (f) => new Date(f.created_at as string).getTime() >= cutoff30d
  ).length;

  // Son 14 gün takipçi artış grafiği
  const followerGrowth: Array<{ dateLabel: string; gained: number; total: number }> = [];
  const dayCounts = new Map<string, number>();
  for (const f of followers) {
    const d = new Date(f.created_at as string);
    if (!Number.isNaN(d.getTime())) {
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
    }
  }
  let running = followersTotal;
  const revDays: Array<{ dateLabel: string; gained: number; total: number }> = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(nowMs - i * 86_400_000);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const gained = dayCounts.get(key) || 0;
    revDays.push({
      dateLabel: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
      gained,
      total: Math.max(0, running),
    });
    running -= gained;
  }
  followerGrowth.push(...revDays.reverse());

  // Kategori özetleri
  const summarize = (kind: 'post' | 'reks' | 'story' | 'live', label: string) => {
    const subset = items.filter((it) => it.kind === kind);
    const views = subset.reduce((s, x) => s + x.views, 0);
    const reach = subset.reduce((s, x) => s + x.reach, 0);
    const likes = subset.reduce((s, x) => s + x.likes, 0);
    const comments = subset.reduce((s, x) => s + x.comments, 0);
    const shares = subset.reduce((s, x) => s + x.shares, 0);
    const saves = subset.reduce((s, x) => s + x.saves, 0);
    const retentionPct =
      subset.length > 0
        ? Math.round(subset.reduce((s, x) => s + x.retentionPct, 0) / subset.length)
        : 0;
    const engagementRatePct =
      reach > 0
        ? Number((((likes + comments * 2 + shares * 2 + saves * 2) / reach) * 100).toFixed(1))
        : 0;
    return {
      kind,
      label,
      count: subset.length,
      views,
      reach,
      likes,
      comments,
      shares,
      saves,
      retentionPct,
      engagementRatePct,
    };
  };

  const byType = [
    summarize('post', 'Gönderi'),
    summarize('reks', 'Kısa Video'),
    summarize('story', 'Story'),
    summarize('live', 'Canlı Yayın'),
  ];

  const totalViews = items.reduce((s, x) => s + x.views, 0);
  const totalReach = items.reduce((s, x) => s + x.reach, 0);
  const totalLikes = items.reduce((s, x) => s + x.likes, 0);
  const totalComments = items.reduce((s, x) => s + x.comments, 0);
  const totalShares = items.reduce((s, x) => s + x.shares, 0);
  const totalSaves = items.reduce((s, x) => s + x.saves, 0);
  const videoItems = items.filter((x) => x.kind === 'reks' || x.mediaType === 'video');
  const avgWatchSec =
    videoItems.length > 0
      ? Math.round(videoItems.reduce((s, x) => s + x.avgWatchSec, 0) / videoItems.length)
      : 0;
  const retentionPct =
    items.length > 0
      ? Math.round(items.reduce((s, x) => s + x.retentionPct, 0) / items.length)
      : 0;

  // En aktif saatler
  const hasAnyHourSignal = hourBuckets.some((v) => v > 0);
  const activeHours = hourBuckets.map((v, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    score: hasAnyHourSignal ? v : 0,
  }));

  // İçerik Üreticisi Özel Bildirimleri (Kilometre taşı, ani artış, viral içerik)
  const alerts: CreatorAlertItem[] = [];
  const milestones = [10000, 5000, 1000, 500, 250, 100, 50, 25, 10];
  const hitMilestone = milestones.find((m) => followersTotal >= m);
  if (hitMilestone) {
    alerts.push({
      id: `milestone-${hitMilestone}`,
      kind: 'milestone',
      title: `${hitMilestone.toLocaleString('tr-TR')}+ Takipçi Kilometre Taşı!`,
      body: `Topluluğun büyümeye devam ediyor. Son 30 günde +${followersGain30d} yeni takipçi kazandın.`,
      metricBadge: `${followersTotal} Takipçi`,
      createdAt: new Date().toISOString(),
    });
  }

  const contentItems = items.filter((x) => x.kind === 'reks' || x.kind === 'post');
  if (contentItems.length > 0) {
    const avgViews =
      contentItems.reduce((s, x) => s + x.views, 0) / Math.max(1, contentItems.length);
    const topItem = [...contentItems].sort((a, b) => b.views - a.views)[0];
    if (topItem && topItem.views > Math.max(15, avgViews * 1.35)) {
      alerts.push({
        id: `viral-${topItem.id}`,
        kind: 'viral',
        title: 'Viral Olmaya Başlayan İçerik!',
        body: `"${topItem.caption || (topItem.kind === 'reks' ? 'Kısa Video' : 'Gönderi')}" ortalama görüntülenmenin %${Math.round(((topItem.views - avgViews) / Math.max(1, avgViews)) * 100)} üzerinde performans gösteriyor.`,
        metricBadge: `${topItem.views} görüntülenme`,
        createdAt: topItem.created_at,
      });
    }

    const recent48h = contentItems.filter(
      (x) => nowMs - new Date(x.created_at).getTime() <= 48 * 3_600_000
    );
    const surging = recent48h.find((x) => x.likes + x.comments >= 3);
    if (surging) {
      alerts.push({
        id: `surge-${surging.id}`,
        kind: 'surge',
        title: 'Ani Etkileşim Artışı',
        body: `Son 48 saatte paylaştığın içerik hızla ilgi görüyor (${surging.likes} beğeni, ${surging.comments} yorum).`,
        metricBadge: `%${surging.engagementRatePct} etkileşim`,
        createdAt: surging.created_at,
      });
    }
  }

  return {
    totals: {
      views: totalViews,
      reach: totalReach,
      likes: totalLikes,
      comments: totalComments,
      shares: totalShares,
      saves: totalSaves,
      followersTotal,
      followersGain30d,
      avgWatchSec,
      retentionPct,
    },
    byType,
    items,
    activeHours,
    followerGrowth,
    alerts,
  };
}

// ============================================================================
// 2. İÇERİK PANELİ (DÜZENLE / SİL)
// ============================================================================

export async function updateCreatorPostCaption(
  postId: string,
  newCaption: string
): Promise<void> {
  const { data: existing } = await supabase
    .from('posts')
    .select('caption')
    .eq('id', postId)
    .maybeSingle();

  const raw = (existing?.caption as string) || '';
  const marker = '\n\n__REKA_EXTRAS__:';
  const idx = raw.indexOf(marker);
  const packed = idx >= 0 ? `${newCaption.trim()}${raw.slice(idx)}` : newCaption.trim();

  const { error } = await supabase
    .from('posts')
    .update({ caption: packed, updated_at: new Date().toISOString() })
    .eq('id', postId);
  if (error) throw new Error(error.message || 'Açıklama güncellenemedi.');
}

export async function deleteCreatorPost(postId: string): Promise<void> {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) throw new Error(error.message || 'İçerik silinemedi.');
}

export async function deleteCreatorStory(storyId: string): Promise<void> {
  const { error } = await supabase.from('stories').delete().eq('id', storyId);
  if (error) throw new Error(error.message || 'Hikâye silinemedi.');
}

// ============================================================================
// 3. İÇERİK ZAMANLAMA & TASLAKLAR
// ============================================================================

export async function fetchScheduledAndDrafts(
  userId: string
): Promise<CreatorScheduledItem[]> {
  const { data, error } = await supabase
    .from('creator_scheduled_content')
    .select('*')
    .eq('owner_id', userId)
    .in('status', ['draft', 'scheduled', 'published'])
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    if (isMissingSchemaErr(error)) return [];
    throw new Error(error.message || 'Taslaklar yüklenemedi.');
  }

  return (data || []).map((row) => {
    const sp = (row.media_storage_path as string | null) ?? null;
    const pub = sp ? supabase.storage.from('post-media').getPublicUrl(sp).data.publicUrl : null;
    return {
      id: row.id as string,
      owner_id: row.owner_id as string,
      content_kind: (row.content_kind as 'post' | 'reks' | 'story') || 'post',
      status: (row.status as CreatorScheduledItem['status']) || 'draft',
      caption: (row.caption as string) || '',
      location: (row.location as string) || '',
      media_storage_path: sp,
      media_type: (row.media_type as 'image' | 'video' | null) ?? null,
      media_public_url: pub,
      filter_name: (row.filter_name as string) || 'none',
      scheduled_for: (row.scheduled_for as string | null) ?? null,
      published_post_id: (row.published_post_id as string | null) ?? null,
      created_at: row.created_at as string,
    };
  });
}

export async function createScheduledOrDraftItem(params: {
  ownerId: string;
  contentKind: 'post' | 'reks' | 'story';
  status: 'draft' | 'scheduled';
  caption: string;
  location?: string;
  scheduledFor?: string | null;
  mediaFile?: File | null;
}): Promise<CreatorScheduledItem> {
  let storagePath: string | null = null;
  let mediaType: 'image' | 'video' | null = null;

  if (params.mediaFile) {
    const isVid = params.mediaFile.type.startsWith('video/');
    mediaType = isVid ? 'video' : 'image';
    const ext = params.mediaFile.name.split('.').pop()?.toLowerCase() || (isVid ? 'mp4' : 'jpg');
    storagePath = `${params.ownerId}/scheduled_${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('post-media')
      .upload(storagePath, params.mediaFile, {
        contentType: params.mediaFile.type || (isVid ? 'video/mp4' : 'image/jpeg'),
        upsert: false,
      });
    if (upErr) throw new Error('Medya yüklenemedi: ' + upErr.message);
  }

  const { data, error } = await supabase
    .from('creator_scheduled_content')
    .insert({
      owner_id: params.ownerId,
      content_kind: params.contentKind,
      status: params.status,
      caption: params.caption.trim(),
      location: (params.location || '').trim(),
      media_storage_path: storagePath,
      media_type: mediaType,
      scheduled_for: params.status === 'scheduled' ? params.scheduledFor || null : null,
    })
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaErr(error)) {
      throw new Error(
        'Veritabanı güncellemesi (062_reka_creator_studio_and_communities.sql) henüz uygulanmamış.'
      );
    }
    throw new Error(error.message || 'Zamanlama kaydedilemedi.');
  }

  const pub = storagePath
    ? supabase.storage.from('post-media').getPublicUrl(storagePath).data.publicUrl
    : null;

  return {
    id: data.id as string,
    owner_id: data.owner_id as string,
    content_kind: data.content_kind as 'post' | 'reks' | 'story',
    status: data.status as CreatorScheduledItem['status'],
    caption: (data.caption as string) || '',
    location: (data.location as string) || '',
    media_storage_path: storagePath,
    media_type: mediaType,
    media_public_url: pub,
    filter_name: (data.filter_name as string) || 'none',
    scheduled_for: (data.scheduled_for as string | null) ?? null,
    published_post_id: null,
    created_at: data.created_at as string,
  };
}

export async function deleteScheduledOrDraftItem(id: string): Promise<void> {
  const { error } = await supabase.from('creator_scheduled_content').delete().eq('id', id);
  if (error) throw new Error(error.message || 'Kayıt silinemedi.');
}

export async function publishScheduledItemNow(
  item: CreatorScheduledItem
): Promise<string> {
  const extrasTag =
    item.content_kind === 'reks'
      ? `\n\n__REKA_EXTRAS__:${JSON.stringify({ postType: 'reks', reks: { isReks: true } })}`
      : `\n\n__REKA_EXTRAS__:${JSON.stringify({ postType: 'post' })}`;

  const { data: postRow, error: postErr } = await supabase
    .from('posts')
    .insert({
      author_id: item.owner_id,
      caption: `${item.caption.trim()}${extrasTag}`,
      location: item.location || '',
    })
    .select('id')
    .single();

  if (postErr || !postRow) {
    throw new Error(postErr?.message || 'İçerik yayınlanamadı.');
  }

  const postId = postRow.id as string;

  if (item.media_storage_path && item.media_type) {
    await supabase.from('post_media').insert({
      post_id: postId,
      storage_path: item.media_storage_path,
      media_type: item.media_type,
      aspect_ratio: 'original',
      position: 1,
    });
  }

  await supabase
    .from('creator_scheduled_content')
    .update({
      status: 'published',
      published_post_id: postId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', item.id);

  return postId;
}

export async function processDueScheduledItems(userId: string): Promise<number> {
  const items = await fetchScheduledAndDrafts(userId);
  const now = Date.now();
  let publishedCount = 0;
  for (const it of items) {
    if (
      it.status === 'scheduled' &&
      it.scheduled_for &&
      new Date(it.scheduled_for).getTime() <= now
    ) {
      try {
        await publishScheduledItemNow(it);
        publishedCount += 1;
      } catch {
        // skip failed item
      }
    }
  }
  return publishedCount;
}

// ============================================================================
// 4. REKS SERİLERİ / OYNATMA LİSTELERİ
// ============================================================================

export async function fetchUserPlaylists(ownerId: string): Promise<CreatorPlaylist[]> {
  const { data: plRows, error: plErr } = await supabase
    .from('creator_playlists')
    .select('*')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false });

  if (plErr) {
    if (isMissingSchemaErr(plErr)) return [];
    return [];
  }
  if (!plRows || plRows.length === 0) return [];

  const plIds = plRows.map((p) => p.id as string);
  const { data: itemRows } = await supabase
    .from('creator_playlist_items')
    .select('*')
    .in('playlist_id', plIds)
    .order('episode_number', { ascending: true });

  const postIds = Array.from(new Set((itemRows || []).map((i) => i.post_id as string)));
  const [postsRes, mediaRes] = await Promise.all([
    postIds.length > 0
      ? supabase.from('posts').select('id, caption, created_at').in('id', postIds)
      : Promise.resolve({ data: [] }),
    postIds.length > 0
      ? supabase
          .from('post_media')
          .select('post_id, storage_path, media_type, position')
          .in('post_id', postIds)
          .order('position', { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const postMap = new Map<string, { caption: string; created_at: string }>();
  for (const p of postsRes.data || []) {
    postMap.set(p.id as string, {
      caption: stripCaptionExtras((p.caption as string) || '').clean,
      created_at: p.created_at as string,
    });
  }
  const mediaMap = new Map<string, { url: string; type: 'image' | 'video' }>();
  for (const m of mediaRes.data || []) {
    const pid = m.post_id as string;
    if (mediaMap.has(pid)) continue;
    const sp = m.storage_path as string;
    const url = sp ? supabase.storage.from('post-media').getPublicUrl(sp).data.publicUrl : '';
    mediaMap.set(pid, { url, type: m.media_type === 'video' ? 'video' : 'image' });
  }

  return plRows.map((pl) => {
    const pid = pl.id as string;
    const eps: CreatorPlaylistEpisode[] = (itemRows || [])
      .filter((i) => i.playlist_id === pid)
      .map((i) => {
        const postId = i.post_id as string;
        const pInfo = postMap.get(postId);
        const mInfo = mediaMap.get(postId);
        return {
          id: i.id as string,
          playlist_id: pid,
          post_id: postId,
          episode_number: Number(i.episode_number || 1),
          episode_title: (i.episode_title as string) || `Bölüm ${i.episode_number}`,
          caption: pInfo?.caption || '',
          mediaUrl: mInfo?.url || '',
          mediaType: mInfo?.type || 'video',
          created_at: pInfo?.created_at || (i.created_at as string),
        };
      });

    return {
      id: pid,
      owner_id: pl.owner_id as string,
      title: pl.title as string,
      description: (pl.description as string) || '',
      cover_url: (pl.cover_url as string | null) ?? eps[0]?.mediaUrl ?? null,
      created_at: pl.created_at as string,
      updated_at: pl.updated_at as string,
      episodes: eps,
    };
  });
}

export async function createCreatorPlaylist(params: {
  ownerId: string;
  title: string;
  description?: string;
  postIds: string[];
}): Promise<void> {
  const { data: pl, error } = await supabase
    .from('creator_playlists')
    .insert({
      owner_id: params.ownerId,
      title: params.title.trim(),
      description: (params.description || '').trim(),
    })
    .select('id')
    .single();

  if (error || !pl) {
    if (isMissingSchemaErr(error)) {
      throw new Error(
        'Veritabanı güncellemesi (062_reka_creator_studio_and_communities.sql) henüz uygulanmamış.'
      );
    }
    throw new Error(error?.message || 'Oynatma listesi oluşturulamadı.');
  }

  if (params.postIds.length > 0) {
    const rows = params.postIds.map((postId, idx) => ({
      playlist_id: pl.id as string,
      post_id: postId,
      episode_number: idx + 1,
      episode_title: `Bölüm ${idx + 1}`,
    }));
    const { error: itemsErr } = await supabase.from('creator_playlist_items').insert(rows);
    if (itemsErr) throw new Error(itemsErr.message || 'Bölümler eklenemedi.');
  }
}

export async function deleteCreatorPlaylist(playlistId: string): Promise<void> {
  const { error } = await supabase.from('creator_playlists').delete().eq('id', playlistId);
  if (error) throw new Error(error.message || 'Oynatma listesi silinemedi.');
}

// ============================================================================
// 5. SABİTLENMİŞ DIŞ BAĞLANTILAR
// ============================================================================

export const PINNED_LINK_PLATFORMS: Array<{
  id: PinnedLinkPlatform;
  label: string;
  emoji: string;
  color: string;
}> = [
  { id: 'youtube', label: 'YouTube', emoji: '▶️', color: '#ef4444' },
  { id: 'twitch', label: 'Twitch', emoji: '🎮', color: '#9333ea' },
  { id: 'kick', label: 'Kick', emoji: '🟢', color: '#16a34a' },
  { id: 'instagram', label: 'Instagram', emoji: '📸', color: '#ec4899' },
  { id: 'tiktok', label: 'TikTok', emoji: '🎵', color: '#111827' },
  { id: 'x', label: 'X / Twitter', emoji: '𝕏', color: '#1f2937' },
  { id: 'spotify', label: 'Spotify', emoji: '🎧', color: '#10b981' },
  { id: 'website', label: 'Web Sitesi', emoji: '🌐', color: '#0284c7' },
  { id: 'custom', label: 'Bağlantı', emoji: '🔗', color: '#6366f1' },
];

export async function fetchUserPinnedLinks(ownerId: string): Promise<CreatorPinnedLink[]> {
  const { data, error } = await supabase
    .from('creator_pinned_links')
    .select('*')
    .eq('owner_id', ownerId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingSchemaErr(error)) return [];
    return [];
  }
  return (data || []) as CreatorPinnedLink[];
}

export async function addCreatorPinnedLink(params: {
  ownerId: string;
  platform: PinnedLinkPlatform;
  label: string;
  url: string;
}): Promise<CreatorPinnedLink> {
  const rawUrl = params.url.trim();
  const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;

  const { data, error } = await supabase
    .from('creator_pinned_links')
    .insert({
      owner_id: params.ownerId,
      platform: params.platform,
      label: params.label.trim(),
      url: normalizedUrl,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (isMissingSchemaErr(error)) {
      throw new Error(
        'Veritabanı güncellemesi (062_reka_creator_studio_and_communities.sql) henüz uygulanmamış.'
      );
    }
    throw new Error(error?.message || 'Bağlantı eklenemedi.');
  }
  return data as CreatorPinnedLink;
}

export async function deleteCreatorPinnedLink(linkId: string): Promise<void> {
  const { error } = await supabase.from('creator_pinned_links').delete().eq('id', linkId);
  if (error) throw new Error(error.message || 'Bağlantı silinemedi.');
}

// ============================================================================
// 6. İÇERİK ÜRETİCİSİ TOPLULUKLARI (MAKS 200 KİŞİ, YAYIN KANALI, DAVET & KEŞFET)
// ============================================================================

export const MAX_CREATOR_COMMUNITY_MEMBERS = 200;

export async function createCreatorCommunity(params: {
  title: string;
  description?: string;
  isPublic: boolean;
  memberIds: string[];
}): Promise<string> {
  const { data, error } = await supabase.rpc('create_creator_community', {
    p_title: params.title.trim(),
    p_description: (params.description || '').trim(),
    p_is_public: params.isPublic,
    p_member_ids: params.memberIds,
  });

  if (error) {
    if (isMissingSchemaErr(error)) {
      throw new Error(
        'Topluluk sistemi için 062_reka_creator_studio_and_communities.sql migration dosyasını Supabase üzerinde çalıştırmalısın.'
      );
    }
    throw new Error(error.message || 'Topluluk oluşturulamadı.');
  }
  return data as string;
}

export async function fetchPublicCommunities(
  founderId?: string | null,
  limit = 40
): Promise<CreatorCommunityInfo[]> {
  const { data, error } = await supabase.rpc('list_public_communities', {
    p_founder_id: founderId ?? null,
    p_limit: limit,
  });

  if (error) {
    if (isMissingSchemaErr(error)) return [];
    return [];
  }

  const rows = Array.isArray(data) ? data : [];
  return rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    const f = (r.founder as Record<string, unknown>) || {};
    const uname = (f.username as string) || 'reka';
    const acct = resolveAccountType(uname, (f.account_type as string | null) ?? 'creator');
    registerUserAccountType(uname, acct);
    return {
      conversation_id: r.conversation_id as string,
      founder_id: r.founder_id as string,
      title: (r.title as string) || 'Topluluk',
      description: (r.description as string) || '',
      is_public: Boolean(r.is_public),
      max_members: Number(r.max_members || 200),
      created_at: (r.created_at as string) || '',
      member_count: Number(r.member_count || 1),
      is_member: Boolean(r.is_member),
      founder: {
        id: (f.id as string) || (r.founder_id as string),
        username: uname,
        display_name: (f.display_name as string) || uname,
        avatar_url: (f.avatar_url as string | null) ?? null,
        avatar_path: (f.avatar_path as string | null) ?? null,
        resolvedAvatarUrl: resolveAvatarUrl({
          avatar_path: (f.avatar_path as string | null) ?? null,
          avatar_url: (f.avatar_url as string | null) ?? null,
        }),
        account_type: acct,
      },
    };
  });
}

export async function fetchCommunityByConversationId(
  conversationId: string
): Promise<{
  conversation_id: string;
  founder_id: string;
  title: string;
  description: string;
  is_public: boolean;
  max_members: number;
} | null> {
  const { data, error } = await supabase
    .from('creator_communities')
    .select('conversation_id, founder_id, title, description, is_public, max_members')
    .eq('conversation_id', conversationId)
    .maybeSingle();

  if (error || !data) return null;
  return data as {
    conversation_id: string;
    founder_id: string;
    title: string;
    description: string;
    is_public: boolean;
    max_members: number;
  };
}

export async function updateCommunityVisibility(
  conversationId: string,
  isPublic: boolean
): Promise<void> {
  const { error } = await supabase
    .from('creator_communities')
    .update({ is_public: isPublic, updated_at: new Date().toISOString() })
    .eq('conversation_id', conversationId);
  if (error) throw new Error(error.message || 'Topluluk görünürlüğü güncellenemedi.');
}

export async function joinPublicCommunity(conversationId: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_public_community', {
    p_conversation_id: conversationId,
  });
  if (error) throw new Error(error.message || 'Topluluğa katılınamadı.');
  return (data as string) || conversationId;
}

export async function sendCommunityInvites(
  conversationId: string,
  inviteeIds: string[]
): Promise<number> {
  const { data, error } = await supabase.rpc('send_community_invites', {
    p_conversation_id: conversationId,
    p_invitee_ids: inviteeIds,
  });
  if (error) throw new Error(error.message || 'Topluluk daveti gönderilemedi.');
  return Number(data || 0);
}

export async function fetchMyPendingCommunityInvites(
  userId: string
): Promise<PendingCommunityInvite[]> {
  const { data: invites, error } = await supabase
    .from('community_invites')
    .select('id, conversation_id, inviter_id, created_at')
    .eq('invitee_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !invites || invites.length === 0) return [];

  const convIds = Array.from(new Set(invites.map((i) => i.conversation_id as string)));
  const inviterIds = Array.from(new Set(invites.map((i) => i.inviter_id as string)));

  const [commsRes, profsRes] = await Promise.all([
    supabase
      .from('creator_communities')
      .select('conversation_id, title, description')
      .in('conversation_id', convIds),
    supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, avatar_path')
      .in('id', inviterIds),
  ]);

  const commMap = new Map<string, { title: string; description: string }>();
  for (const c of commsRes.data || []) {
    commMap.set(c.conversation_id as string, {
      title: c.title as string,
      description: (c.description as string) || '',
    });
  }
  const profMap = new Map<string, { username: string; display_name: string; avatar: string | null }>();
  for (const p of profsRes.data || []) {
    profMap.set(p.id as string, {
      username: p.username as string,
      display_name: p.display_name as string,
      avatar: resolveAvatarUrl({
        avatar_path: (p.avatar_path as string | null) ?? null,
        avatar_url: (p.avatar_url as string | null) ?? null,
      }),
    });
  }

  return invites.map((inv) => {
    const c = commMap.get(inv.conversation_id as string);
    const p = profMap.get(inv.inviter_id as string);
    return {
      id: inv.id as string,
      conversation_id: inv.conversation_id as string,
      inviter_id: inv.inviter_id as string,
      community_title: c?.title || 'Topluluk',
      community_description: c?.description || '',
      inviter_username: p?.username || 'reka',
      inviter_display_name: p?.display_name || 'Reka Üreticisi',
      inviter_avatar_url: p?.avatar || null,
      created_at: inv.created_at as string,
    };
  });
}

export async function respondCommunityInvite(
  inviteId: string,
  accept: boolean
): Promise<string | null> {
  const { data, error } = await supabase.rpc('respond_community_invite', {
    p_invite_id: inviteId,
    p_accept: accept,
  });
  if (error) throw new Error(error.message || 'Davet yanıtlanamadı.');
  return (data as string | null) ?? null;
}

export async function setCommunityMemberRole(
  conversationId: string,
  targetUserId: string,
  role: 'admin' | 'member'
): Promise<void> {
  const { error } = await supabase.rpc('set_community_member_role', {
    p_conversation_id: conversationId,
    p_target_user_id: targetUserId,
    p_role: role,
  });
  if (error) throw new Error(error.message || 'Üye yetkisi güncellenemedi.');
}
