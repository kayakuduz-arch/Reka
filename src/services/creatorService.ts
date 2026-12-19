import { useEffect, useSyncExternalStore } from 'react';
import type { AccountType } from '../types/auth';
import { extractProfileWebsiteAndThemeSong } from '../utils/musicCodec';
import { isReksPost, resolveAvatarUrl, resolveBannerUrl } from '../utils/socialUtils';
import { supabase } from './supabaseClient';
import { getSignedStoryUrl } from './socialService';

export const ADMIN_USERNAMES = ['miko', 'ferviussu'] as const;

export type CreatorApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface CreatorApplicationRecord {
  id: string;
  user_id: string;
  status: CreatorApplicationStatus;
  category: string;
  pitch: string;
  portfolio_links: string;
  registration_snapshot: Record<string, unknown>;
  profile_snapshot: Record<string, unknown>;
  content_snapshot: Record<string, unknown>;
  reviewer_id: string | null;
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminCreatorApplicationListItem extends CreatorApplicationRecord {
  applicant: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    avatar_path: string | null;
    banner_path: string | null;
    bio: string;
    website: string;
    is_private: boolean;
    account_type: AccountType;
    created_at: string;
    resolvedAvatarUrl: string | null;
  };
  live_counts: {
    followers: number;
    following: number;
    posts: number;
    stories: number;
  };
}

export interface DossierPostMedia {
  id: string;
  storage_path: string;
  media_type: 'image' | 'video';
  aspect_ratio: string;
  position: number;
  publicUrl: string;
}

export interface DossierPostItem {
  id: string;
  caption: string;
  cleanCaption: string;
  location: string;
  created_at: string;
  likes_count: number;
  comments_count: number;
  media: DossierPostMedia[];
  isShortVideo: boolean;
  hasVideo: boolean;
}

export interface DossierStoryItem {
  id: string;
  storage_path: string;
  media_type: 'image' | 'video';
  filter_name: string;
  created_at: string;
  expires_at: string;
  is_active: boolean;
  publicUrl: string;
}

export interface DossierNoteItem {
  id: string;
  body: string;
  audience: string;
  created_at: string;
  expires_at: string;
}

export interface DossierRepostItem {
  id: string;
  post_id: string;
  note: string;
  music_label: string;
  created_at: string;
}

export interface AdminCreatorApplicationDossier {
  application: CreatorApplicationRecord;
  registration: {
    email: string;
    phone: string;
    email_confirmed_at: string | null;
    auth_created_at: string;
    last_sign_in_at: string | null;
    birth_date: string;
    auth_provider: string;
    account_created_at: string;
  };
  profile: {
    id: string;
    username: string;
    display_name: string;
    bio: string;
    website: string;
    avatar_url: string | null;
    avatar_path: string | null;
    banner_path: string | null;
    resolvedAvatarUrl: string | null;
    resolvedBannerUrl: string | null;
    is_private: boolean;
    account_type: AccountType;
    created_at: string;
    followers_count: number;
    following_count: number;
  };
  regularPosts: DossierPostItem[];
  shortVideos: DossierPostItem[];
  otherVideos: DossierPostItem[];
  stories: DossierStoryItem[];
  notes: DossierNoteItem[];
  reposts: DossierRepostItem[];
}

export function isAdminUsername(username?: string | null): boolean {
  const key = (username || '').trim().toLowerCase();
  return (ADMIN_USERNAMES as readonly string[]).includes(key);
}

export function resolveAccountType(
  username?: string | null,
  rawType?: string | null
): AccountType {
  if (isAdminUsername(username)) return 'admin';
  if (rawType === 'admin' || rawType === 'creator' || rawType === 'user') {
    return rawType;
  }
  return 'user';
}

export function getAccountTypeLabel(type?: AccountType | null): string {
  if (type === 'admin') return 'Yönetici';
  if (type === 'creator') return 'İçerik Üreticisi';
  return 'Kullanıcı';
}

export function isAdminAccount(profile?: {
  username?: string | null;
  account_type?: AccountType | string | null;
} | null): boolean {
  if (!profile) return false;
  return resolveAccountType(profile.username, profile.account_type) === 'admin';
}

export function isCreatorAccount(profile?: {
  username?: string | null;
  account_type?: AccountType | string | null;
} | null): boolean {
  if (!profile) return false;
  return resolveAccountType(profile.username, profile.account_type) === 'creator';
}

/** İçerik Üreticisi (ve test/yönetim için Yönetici) stüdyo, 100 filtre ve topluluk yetkileri */
export function hasCreatorFeatures(profile?: {
  username?: string | null;
  account_type?: AccountType | string | null;
} | null): boolean {
  if (!profile) return false;
  const role = resolveAccountType(profile.username, profile.account_type);
  return role === 'creator' || role === 'admin';
}

// ============================================================================
// GLOBAL REAKTİF HESAP TÜRÜ & İÇERİK ÜRETİCİSİ ROZET ÖNBELLEĞİ
// ============================================================================

const ACCOUNT_TYPE_STORE_KEY = 'reka_user_account_types_v1';
const accountTypeByUsername = new Map<string, AccountType>();
const listeners = new Set<() => void>();
let storeVersion = 0;

// Lazy batch hydrator for usernames rendered before a full profile fetch
const pendingUsernames = new Set<string>();
const fetchedUsernames = new Set<string>();
let batchTimer: ReturnType<typeof setTimeout> | null = null;

try {
  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(ACCOUNT_TYPE_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, AccountType>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v === 'creator' || v === 'admin' || v === 'user') {
          accountTypeByUsername.set(k.toLowerCase(), v);
        }
      }
    }
  }
} catch {
  // ignore
}

function persistAccountTypeStore(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const obj: Record<string, AccountType> = {};
    let count = 0;
    for (const [k, v] of accountTypeByUsername.entries()) {
      if (v === 'creator' || v === 'admin') {
        obj[k] = v;
        count += 1;
        if (count >= 500) break;
      }
    }
    localStorage.setItem(ACCOUNT_TYPE_STORE_KEY, JSON.stringify(obj));
  } catch {
    // ignore
  }
}

export function registerUserAccountType(
  username?: string | null,
  rawType?: string | null
): void {
  const key = (username || '').trim().toLowerCase();
  if (!key) return;
  const resolved = resolveAccountType(key, rawType);
  fetchedUsernames.add(key);
  const prev = accountTypeByUsername.get(key);
  if (prev === resolved) return;
  accountTypeByUsername.set(key, resolved);
  storeVersion += 1;
  persistAccountTypeStore();
  listeners.forEach((fn) => fn());
}

function scheduleUsernameHydration(username: string): void {
  const key = username.trim().toLowerCase();
  if (!key || fetchedUsernames.has(key) || isAdminUsername(key)) return;
  pendingUsernames.add(key);
  if (batchTimer) return;
  batchTimer = setTimeout(async () => {
    batchTimer = null;
    const batch = Array.from(pendingUsernames).slice(0, 60);
    batch.forEach((u) => {
      pendingUsernames.delete(u);
      fetchedUsernames.add(u);
    });
    if (batch.length === 0) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('username, account_type')
        .in('username', batch);
      if (!error && data) {
        for (const row of data) {
          registerUserAccountType(
            row.username as string,
            (row.account_type as string | null) ?? 'user'
          );
        }
      }
    } catch {
      // ignore if column not migrated yet or offline
    }
  }, 60);
}

function subscribeAccountTypeStore(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getAccountTypeSnapshot() {
  return storeVersion;
}

export function useResolvedAccountType(
  username?: string | null,
  explicitType?: AccountType | null
): AccountType {
  useSyncExternalStore(
    subscribeAccountTypeStore,
    getAccountTypeSnapshot,
    getAccountTypeSnapshot
  );

  const key = (username || '').trim().toLowerCase();

  useEffect(() => {
    if (explicitType) return;
    if (key && !fetchedUsernames.has(key)) {
      scheduleUsernameHydration(key);
    }
  }, [key, explicitType]);

  if (isAdminUsername(key)) return 'admin';
  if (explicitType) return explicitType;
  if (!key) return 'user';
  return accountTypeByUsername.get(key) || 'user';
}

export function useIsCreatorUser(
  username?: string | null,
  explicitType?: AccountType | null
): boolean {
  const resolved = useResolvedAccountType(username, explicitType);
  return resolved === 'creator';
}

// ============================================================================
// BAŞVURU & YÖNETİCİ İNCELEME API
// ============================================================================

export const CREATOR_CATEGORIES = [
  'Video & Vlog',
  'Kısa Video / Reks',
  'Müzik & Ses',
  'Sanat & Tasarım',
  'Oyun & Yayın',
  'Eğitim & Teknoloji',
  'Yaşam & Kültür',
  'Diğer',
] as const;

function mapCreatorError(error: unknown, fallback: string): Error {
  const err = error as { message?: string; code?: string } | null;
  const msg = (err?.message || '').trim();
  const low = msg.toLowerCase();
  if (
    err?.code === '42P01' ||
    err?.code === 'PGRST202' ||
    err?.code === 'PGRST205' ||
    low.includes('could not find the function') ||
    low.includes('does not exist')
  ) {
    return new Error(
      'Veritabanı güncellemesi (061_reka_creator_applications_and_roles.sql) henüz Supabase üzerinde çalıştırılmamış. Lütfen migration dosyasını uygulayın.'
    );
  }
  return new Error(msg || fallback);
}

export async function fetchMyCreatorApplications(
  userId: string
): Promise<CreatorApplicationRecord[]> {
  const { data, error } = await supabase
    .from('creator_applications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    const low = (error.message || '').toLowerCase();
    if (
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      low.includes('does not exist') ||
      low.includes('could not find')
    ) {
      return [];
    }
    throw mapCreatorError(error, 'Başvuru durumu yüklenemedi.');
  }

  return (data || []) as CreatorApplicationRecord[];
}

export async function submitCreatorApplication(params: {
  category: string;
  pitch: string;
  portfolioLinks?: string;
}): Promise<CreatorApplicationRecord> {
  const { data, error } = await supabase.rpc('submit_creator_application', {
    p_category: params.category.trim(),
    p_pitch: params.pitch.trim(),
    p_portfolio_links: (params.portfolioLinks || '').trim(),
  });

  if (error) {
    throw mapCreatorError(error, 'İçerik Üreticisi başvurusu gönderilemedi.');
  }

  return data as CreatorApplicationRecord;
}

export async function adminListCreatorApplications(
  status: 'all' | CreatorApplicationStatus = 'all'
): Promise<AdminCreatorApplicationListItem[]> {
  const { data, error } = await supabase.rpc('admin_list_creator_applications', {
    p_status: status,
  });

  if (error) {
    throw mapCreatorError(error, 'Başvurular yüklenemedi.');
  }

  const rows = Array.isArray(data) ? data : [];
  return rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    const app = (r.applicant as Record<string, unknown>) || {};
    const uname = (app.username as string) || 'reka';
    const acctType = resolveAccountType(uname, (app.account_type as string | null) ?? 'user');
    registerUserAccountType(uname, acctType);
    const parsed = extractProfileWebsiteAndThemeSong(
      (app.website as string | null) ?? '',
      '',
      (app.banner_path as string | null) ?? null
    );
    return {
      ...(r as unknown as CreatorApplicationRecord),
      applicant: {
        id: (app.id as string) || (r.user_id as string),
        username: uname,
        display_name: (app.display_name as string) || uname,
        avatar_url: (app.avatar_url as string | null) ?? null,
        avatar_path: (app.avatar_path as string | null) ?? null,
        banner_path: parsed.bannerPath,
        bio: (app.bio as string) || '',
        website: parsed.website,
        is_private: Boolean(app.is_private),
        account_type: acctType,
        created_at: (app.created_at as string) || '',
        resolvedAvatarUrl: resolveAvatarUrl({
          avatar_path: (app.avatar_path as string | null) ?? null,
          avatar_url: (app.avatar_url as string | null) ?? null,
        }),
      },
      live_counts: {
        followers: Number((r.live_counts as Record<string, unknown>)?.followers || 0),
        following: Number((r.live_counts as Record<string, unknown>)?.following || 0),
        posts: Number((r.live_counts as Record<string, unknown>)?.posts || 0),
        stories: Number((r.live_counts as Record<string, unknown>)?.stories || 0),
      },
    };
  });
}

function stripPostHiddenExtras(rawCaption: string): {
  cleanCaption: string;
  extras: { postType?: string; reks?: { isReks?: boolean } } | null;
} {
  const marker = '\n\n__REKA_EXTRAS__:';
  const idx = (rawCaption || '').indexOf(marker);
  if (idx < 0) {
    return { cleanCaption: (rawCaption || '').trim(), extras: null };
  }
  const cleanCaption = rawCaption.slice(0, idx).trim();
  try {
    const parsed = JSON.parse(rawCaption.slice(idx + marker.length)) as {
      postType?: string;
      reks?: { isReks?: boolean };
    };
    return { cleanCaption, extras: parsed };
  } catch {
    return { cleanCaption, extras: null };
  }
}

export async function adminGetCreatorApplicationDossier(
  applicationId: string
): Promise<AdminCreatorApplicationDossier> {
  const { data, error } = await supabase.rpc('admin_get_creator_application_dossier', {
    p_application_id: applicationId,
  });

  if (error) {
    throw mapCreatorError(error, 'Başvuru inceleme dosyası yüklenemedi.');
  }

  const payload = (data as Record<string, unknown>) || {};
  const application = payload.application as CreatorApplicationRecord;
  const reg = (payload.registration as Record<string, unknown>) || {};
  const prof = (payload.profile as Record<string, unknown>) || {};

  const uname = (prof.username as string) || 'reka';
  const acctType = resolveAccountType(uname, (prof.account_type as string | null) ?? 'user');
  registerUserAccountType(uname, acctType);

  const parsedWeb = extractProfileWebsiteAndThemeSong(
    (prof.website as string | null) ?? '',
    '',
    (prof.banner_path as string | null) ?? null
  );

  const rawPosts = Array.isArray(payload.posts) ? payload.posts : [];
  const regularPosts: DossierPostItem[] = [];
  const shortVideos: DossierPostItem[] = [];
  const otherVideos: DossierPostItem[] = [];

  for (const item of rawPosts) {
    const p = item as Record<string, unknown>;
    const rawMedia = Array.isArray(p.media) ? p.media : [];
    const media: DossierPostMedia[] = rawMedia.map((m) => {
      const mm = m as Record<string, unknown>;
      const sp = (mm.storage_path as string) || '';
      const pub = sp ? supabase.storage.from('post-media').getPublicUrl(sp).data.publicUrl : '';
      return {
        id: (mm.id as string) || '',
        storage_path: sp,
        media_type: mm.media_type === 'video' ? 'video' : 'image',
        aspect_ratio: (mm.aspect_ratio as string) || 'original',
        position: Number(mm.position || 1),
        publicUrl: pub,
      };
    });

    const rawCap = (p.caption as string) || '';
    const { cleanCaption, extras } = stripPostHiddenExtras(rawCap);
    const hasVideo = media.some((m) => m.media_type === 'video');
    const isShort = isReksPost({ extras, media });

    const entry: DossierPostItem = {
      id: (p.id as string) || '',
      caption: rawCap,
      cleanCaption,
      location: (p.location as string) || '',
      created_at: (p.created_at as string) || '',
      likes_count: Number(p.likes_count || 0),
      comments_count: Number(p.comments_count || 0),
      media,
      isShortVideo: isShort,
      hasVideo,
    };

    if (isShort) {
      shortVideos.push(entry);
    } else if (hasVideo) {
      otherVideos.push(entry);
    } else {
      regularPosts.push(entry);
    }
  }

  const rawStories = Array.isArray(payload.stories) ? payload.stories : [];
  const stories: DossierStoryItem[] = await Promise.all(
    rawStories.map(async (s) => {
      const st = s as Record<string, unknown>;
      const sp = (st.storage_path as string) || '';
      let pub = '';
      if (sp) {
        try {
          pub = await getSignedStoryUrl(sp);
        } catch {
          pub = supabase.storage.from('story-media').getPublicUrl(sp).data.publicUrl;
        }
      }
      return {
        id: (st.id as string) || '',
        storage_path: sp,
        media_type: st.media_type === 'video' ? 'video' : 'image',
        filter_name: (st.filter_name as string) || 'none',
        created_at: (st.created_at as string) || '',
        expires_at: (st.expires_at as string) || '',
        is_active: Boolean(st.is_active),
        publicUrl: pub,
      };
    })
  );

  const notes: DossierNoteItem[] = Array.isArray(payload.notes)
    ? (payload.notes as DossierNoteItem[])
    : [];
  const reposts: DossierRepostItem[] = Array.isArray(payload.reposts)
    ? (payload.reposts as DossierRepostItem[])
    : [];

  return {
    application,
    registration: {
      email: (reg.email as string) || '',
      phone: (reg.phone as string) || '',
      email_confirmed_at: (reg.email_confirmed_at as string | null) ?? null,
      auth_created_at: (reg.auth_created_at as string) || '',
      last_sign_in_at: (reg.last_sign_in_at as string | null) ?? null,
      birth_date: (reg.birth_date as string) || '',
      auth_provider: (reg.auth_provider as string) || 'email',
      account_created_at: (reg.account_created_at as string) || '',
    },
    profile: {
      id: (prof.id as string) || application.user_id,
      username: uname,
      display_name: (prof.display_name as string) || uname,
      bio: (prof.bio as string) || '',
      website: parsedWeb.website,
      avatar_url: (prof.avatar_url as string | null) ?? null,
      avatar_path: (prof.avatar_path as string | null) ?? null,
      banner_path: parsedWeb.bannerPath,
      resolvedAvatarUrl: resolveAvatarUrl({
        avatar_path: (prof.avatar_path as string | null) ?? null,
        avatar_url: (prof.avatar_url as string | null) ?? null,
      }),
      resolvedBannerUrl: resolveBannerUrl({
        banner_path: parsedWeb.bannerPath,
      }),
      is_private: Boolean(prof.is_private),
      account_type: acctType,
      created_at: (prof.created_at as string) || '',
      followers_count: Number(prof.followers_count || 0),
      following_count: Number(prof.following_count || 0),
    },
    regularPosts,
    shortVideos,
    otherVideos,
    stories,
    notes,
    reposts,
  };
}

export const CREATOR_ELIGIBILITY_RULES = {
  MIN_POSTS: 5,
  MIN_SHORTS: 5,
  MIN_STORIES: 3,
  MIN_ACCOUNT_AGE_DAYS: 14,
} as const;

export interface CreatorEligibilityStatus {
  postsCount: number;
  shortsCount: number;
  storiesCount: number;
  accountAgeDays: number;
  postsOk: boolean;
  shortsOk: boolean;
  storiesOk: boolean;
  ageOk: boolean;
  isEligible: boolean;
  missingReasons: string[];
}

export interface AdminCreatorMemberItem {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_path: string | null;
  resolvedAvatarUrl: string | null;
  created_at: string;
  account_type: AccountType;
  followers_count: number;
  posts_count: number;
}

export async function fetchCreatorEligibility(
  userId: string,
  accountCreatedAt?: string | null
): Promise<CreatorEligibilityStatus> {
  const [postsRes, storiesRes, profileRes] = await Promise.all([
    supabase
      .from('posts')
      .select('id, caption, post_media(media_type)')
      .eq('author_id', userId),
    supabase
      .from('stories')
      .select('id', { count: 'exact', head: true })
      .eq('author_id', userId),
    accountCreatedAt
      ? Promise.resolve({ data: { created_at: accountCreatedAt }, error: null })
      : supabase.from('profiles').select('created_at').eq('id', userId).maybeSingle(),
  ]);

  let postsCount = 0;
  let shortsCount = 0;
  const rows = Array.isArray(postsRes.data) ? postsRes.data : [];
  for (const row of rows) {
    const r = row as {
      id: string;
      caption?: string | null;
      post_media?: Array<{ media_type?: string | null }> | null;
    };
    const { extras } = stripPostHiddenExtras(r.caption || '');
    const media = (r.post_media || []).map((m) => ({
      media_type: m.media_type === 'video' ? ('video' as const) : ('image' as const),
    }));
    if (isReksPost({ extras, media })) {
      shortsCount += 1;
    } else {
      postsCount += 1;
    }
  }

  const storiesCount = Number(storiesRes.count || 0);
  const createdRaw =
    accountCreatedAt ||
    ((profileRes.data as { created_at?: string | null } | null)?.created_at ?? null);
  const createdMs = createdRaw ? new Date(createdRaw).getTime() : NaN;
  const accountAgeDays = Number.isNaN(createdMs)
    ? 0
    : Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));

  const postsOk = postsCount >= CREATOR_ELIGIBILITY_RULES.MIN_POSTS;
  const shortsOk = shortsCount >= CREATOR_ELIGIBILITY_RULES.MIN_SHORTS;
  const storiesOk = storiesCount >= CREATOR_ELIGIBILITY_RULES.MIN_STORIES;
  const ageOk = accountAgeDays >= CREATOR_ELIGIBILITY_RULES.MIN_ACCOUNT_AGE_DAYS;

  const missingReasons: string[] = [];
  if (!postsOk) {
    missingReasons.push(
      `En az ${CREATOR_ELIGIBILITY_RULES.MIN_POSTS} gönderi gerekli (mevcut: ${postsCount})`
    );
  }
  if (!shortsOk) {
    missingReasons.push(
      `En az ${CREATOR_ELIGIBILITY_RULES.MIN_SHORTS} kısa video gerekli (mevcut: ${shortsCount})`
    );
  }
  if (!storiesOk) {
    missingReasons.push(
      `En az ${CREATOR_ELIGIBILITY_RULES.MIN_STORIES} hikâye (story) gerekli (mevcut: ${storiesCount})`
    );
  }
  if (!ageOk) {
    const remDays = CREATOR_ELIGIBILITY_RULES.MIN_ACCOUNT_AGE_DAYS - accountAgeDays;
    missingReasons.push(
      `Hesabının en az 2 haftalık (14 gün) olması gerekiyor (${remDays} gün kaldı)`
    );
  }

  return {
    postsCount,
    shortsCount,
    storiesCount,
    accountAgeDays,
    postsOk,
    shortsOk,
    storiesOk,
    ageOk,
    isEligible: postsOk && shortsOk && storiesOk && ageOk,
    missingReasons,
  };
}

export async function adminListActiveCreators(): Promise<AdminCreatorMemberItem[]> {
  const { data, error } = await supabase.rpc('admin_list_active_creators');

  if (!error && Array.isArray(data)) {
    return data.map((raw) => {
      const r = raw as Record<string, unknown>;
      const uname = (r.username as string) || 'reka';
      registerUserAccountType(uname, 'creator');
      return {
        id: String(r.id || ''),
        username: uname,
        display_name: (r.display_name as string) || uname,
        avatar_url: (r.avatar_url as string | null) ?? null,
        avatar_path: (r.avatar_path as string | null) ?? null,
        resolvedAvatarUrl: resolveAvatarUrl({
          avatar_path: (r.avatar_path as string | null) ?? null,
          avatar_url: (r.avatar_url as string | null) ?? null,
        }),
        created_at: (r.created_at as string) || '',
        account_type: 'creator',
        followers_count: Number(r.followers_count || 0),
        posts_count: Number(r.posts_count || 0),
      };
    });
  }

  // Fallback: doğrudan profiles tablosundan aktif creator hesaplarını çek
  const { data: rows, error: fbErr } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, avatar_path, created_at, account_type')
    .eq('account_type', 'creator')
    .order('created_at', { ascending: false })
    .limit(100);

  if (fbErr) {
    throw mapCreatorError(fbErr, 'İçerik üreticileri yüklenemedi.');
  }

  return (rows || []).map((r) => {
    const row = r as Record<string, unknown>;
    const uname = (row.username as string) || 'reka';
    registerUserAccountType(uname, 'creator');
    return {
      id: String(row.id || ''),
      username: uname,
      display_name: (row.display_name as string) || uname,
      avatar_url: (row.avatar_url as string | null) ?? null,
      avatar_path: (row.avatar_path as string | null) ?? null,
      resolvedAvatarUrl: resolveAvatarUrl({
        avatar_path: (row.avatar_path as string | null) ?? null,
        avatar_url: (row.avatar_url as string | null) ?? null,
      }),
      created_at: (row.created_at as string) || '',
      account_type: 'creator',
      followers_count: 0,
      posts_count: 0,
    };
  });
}

export async function adminRevokeCreatorStatus(params: {
  userId: string;
  username?: string;
  reason?: string;
}): Promise<{ account_type: AccountType }> {
  const { data, error } = await supabase.rpc('admin_revoke_creator_status', {
    p_user_id: params.userId,
    p_reason: (params.reason || '').trim(),
  });

  if (error) {
    throw mapCreatorError(error, 'İçerik üreticiliği kaldırılamadı.');
  }

  if (params.username) {
    registerUserAccountType(params.username, 'user');
  }
  const res = (data as { account_type?: AccountType } | null) || {};
  return { account_type: res.account_type || 'user' };
}

export async function adminReviewCreatorApplication(params: {
  applicationId: string;
  decision: 'approved' | 'rejected';
  reviewNote?: string;
  applicantUsername?: string;
}): Promise<{ application: CreatorApplicationRecord; account_type: AccountType }> {
  const { data, error } = await supabase.rpc('admin_review_creator_application', {
    p_application_id: params.applicationId,
    p_decision: params.decision,
    p_review_note: (params.reviewNote || '').trim(),
  });

  if (error) {
    throw mapCreatorError(error, 'Başvuru değerlendirme işlemi tamamlanamadı.');
  }

  const res = (data as { application: CreatorApplicationRecord; account_type: AccountType }) || {};
  if (params.applicantUsername && res.account_type) {
    registerUserAccountType(params.applicantUsername, res.account_type);
  }
  return res;
}

export function subscribeCreatorApplicationsRealtime(onChange: () => void): () => void {
  const channel = supabase
    .channel(`reka-creator-apps-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'creator_applications' },
      onChange
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
