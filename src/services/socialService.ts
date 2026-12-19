import type {
  ActivityNotification,
  AspectRatioOption,
  CommentItem,
  FollowConnectionUser,
  IncomingCollabInvite,
  IncomingFollowRequest,
  MediaType,
  PostContentType,
  PostExtras,
  PostItem,
  PostMediaItem,
  PostModerationStatus,
  ProfilePhoto,
  ProfileSummary,
  ProfileWithStats,
  StoryAudience,
  StoryCommentItem,
  StoryElement,
  StoryFilterName,
  StoryGroup,
  StoryItem,
  StoryViewerItem,
} from '../types/social';
import {
  BIO_MAX_WORDS,
  countWords,
  isEligibleNormalHomePost,
  isReksPost,
  MAX_POST_MEDIA,
  MAX_PROFILE_PHOTOS,
  resolveAvatarUrl,
  resolveBannerUrl,
} from '../utils/socialUtils';
import { invalidateScreenCache } from '../utils/screenCache';
import {
  extractProfileWebsiteAndThemeSong,
  packWebsiteWithFallbackThemeSong,
} from '../utils/musicCodec';
import { mapAuthError, RekaAuthError } from './authService';
import { emitHomeFeedEvent } from './homeFeedEvents';
import { registerUserAvatarFrame } from './profileFrames';
import { registerUserAccountType, resolveAccountType } from './creatorService';
import { supabase } from './supabaseClient';

const signedStoryUrlCache = new Map<string, { url: string; expiresAt: number }>();

function mapSocialError(error: unknown, fallback: string): RekaAuthError {
  if (error instanceof RekaAuthError) return error;
  const errObj = error as { message?: string; code?: string } | null;
  const msg = (errObj?.message || '').toLowerCase();
  const code = (errObj?.code || '').toLowerCase();

  if (
    msg.includes('maximum allowed size') ||
    msg.includes('payload too large') ||
    msg.includes('entity too large') ||
    code === '413'
  ) {
    return new RekaAuthError(
      'Dosya sunucu boyut sınırını aşıyor. Daha küçük boyutlu bir video seçebilirsin.',
      'file_too_large'
    );
  }
  if (msg.includes('mime type') && msg.includes('not supported')) {
    return new RekaAuthError(
      'Bu video formatı desteklenmiyor. Lütfen MP4 formatında bir video seç.',
      'unsupported_mime'
    );
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return new RekaAuthError(
      'Sunucuya ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
      'network_error'
    );
  }
  if (msg.includes('profiles_bio_max_1000_words')) {
    return new RekaAuthError(
      `Biyografi en fazla ${BIO_MAX_WORDS} kelime olabilir.`,
      'bio_word_limit'
    );
  }
  if (msg.includes('max_profile_photos_exceeded')) {
    return new RekaAuthError(
      `En fazla ${MAX_PROFILE_PHOTOS} profil fotoğrafı ekleyebilirsin.`,
      'max_profile_photos'
    );
  }
  if (msg.includes('max_post_media_exceeded')) {
    return new RekaAuthError(
      `Bir gönderiye en fazla ${MAX_POST_MEDIA} medya öğesi ekleyebilirsin.`,
      'max_post_media'
    );
  }
  if (
    code === '42501' ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('forbidden') ||
    msg.includes('unauthorized')
  ) {
    return new RekaAuthError(
      'Bu işlem için yetkin bulunmuyor.',
      'permission_denied'
    );
  }
  if (code === '23505' && msg.includes('username')) {
    return new RekaAuthError(
      'Bu kullanıcı adı başka bir hesap tarafından kullanılıyor.',
      'username_taken'
    );
  }

  const mapped = mapAuthError(error, 'general');
  if (mapped.code !== 'unknown') return mapped;
  return new RekaAuthError(fallback, code || 'social_error');
}

function toProfileSummary(row: {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  avatar_path?: string | null;
  banner_path?: string | null;
  account_type?: string | null;
  bio?: string | null;
  website?: string | null;
  theme_song?: string | null;
  is_private?: boolean | null;
}): ProfileSummary {
  const parsed = extractProfileWebsiteAndThemeSong(
    row.website,
    row.theme_song,
    row.banner_path
  );
  registerUserAvatarFrame(row.username, parsed.avatarFrameId);
  const resolvedAcctType = resolveAccountType(row.username, row.account_type);
  registerUserAccountType(row.username, resolvedAcctType);
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    avatar_url: row.avatar_url ?? null,
    avatar_path: row.avatar_path ?? null,
    banner_path: parsed.bannerPath,
    avatar_frame: parsed.avatarFrameId,
    banner_frame: parsed.bannerFrameId,
    account_type: resolvedAcctType,
    bio: row.bio ?? '',
    website: parsed.website,
    theme_song: parsed.themeSongEncoded,
    is_private: Boolean(row.is_private),
    resolvedAvatarUrl: resolveAvatarUrl(row),
    resolvedBannerUrl: resolveBannerUrl({ banner_path: parsed.bannerPath }),
  };
}

function getStoragePublicUrl(bucket: 'avatars' | 'post-media', path: string): string {
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function getSignedStoryUrl(path: string): Promise<string> {
  const cached = signedStoryUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 30_000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from('story-media')
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    throw mapSocialError(error, 'Hikâye görseli yüklenemedi.');
  }

  signedStoryUrlCache.set(path, {
    url: data.signedUrl,
    expiresAt: Date.now() + 3500 * 1000,
  });
  return data.signedUrl;
}

async function getSignedStoryUrlsBatch(paths: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const now = Date.now();
  const missing: string[] = [];

  for (const p of paths) {
    if (!p) continue;
    const cached = signedStoryUrlCache.get(p);
    if (cached && cached.expiresAt > now + 30_000) {
      result.set(p, cached.url);
    } else if (!missing.includes(p)) {
      missing.push(p);
    }
  }

  if (missing.length > 0) {
    const { data, error } = await supabase.storage
      .from('story-media')
      .createSignedUrls(missing, 3600);

    if (!error && Array.isArray(data)) {
      const expiresAt = Date.now() + 3500 * 1000;
      for (const item of data) {
        if (item.path && item.signedUrl) {
          signedStoryUrlCache.set(item.path, { url: item.signedUrl, expiresAt });
          result.set(item.path, item.signedUrl);
        }
      }
    } else {
      // Yedek tekil imzalama
      await Promise.all(
        missing.map(async (p) => {
          try {
            const url = await getSignedStoryUrl(p);
            result.set(p, url);
          } catch {
            // ignore broken file
          }
        })
      );
    }
  }

  return result;
}

function buildUserScopedPath(userId: string, extension: string): string {
  const safeExt = extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${userId}/${Date.now()}-${rand}.${safeExt}`;
}

function inferExtension(file: File | Blob, mediaType: MediaType): string {
  if ('name' in file && file.name && file.name.includes('.')) {
    const ext = file.name.split('.').pop();
    if (ext) return ext;
  }
  if (file.type === 'image/gif') return 'gif';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  if (file.type === 'video/webm') return 'webm';
  if (file.type === 'video/quicktime') return 'mov';
  return mediaType === 'video' ? 'mp4' : 'jpg';
}

// ============================================================================
// PROFİL & 5'Lİ FOTOĞRAF GALERİSİ
// ============================================================================

export async function fetchProfilePhotos(userId: string): Promise<ProfilePhoto[]> {
  const { data, error } = await supabase
    .from('profile_photos')
    .select('*')
    .eq('user_id', userId)
    .order('position', { ascending: true });

  if (error) {
    throw mapSocialError(error, 'Profil fotoğrafları yüklenemedi.');
  }

  return (data || []).map((row) => ({
    id: row.id as string,
    user_id: row.user_id as string,
    storage_path: row.storage_path as string,
    position: row.position as number,
    created_at: row.created_at as string,
    publicUrl: getStoragePublicUrl('avatars', row.storage_path as string),
  }));
}

export async function fetchProfileWithStats(params: {
  username?: string;
  userId?: string;
  viewerId: string;
}): Promise<ProfileWithStats | null> {
  let query = supabase.from('profiles').select('*');
  if (params.username) {
    query = query.eq('username', params.username.trim().toLowerCase());
  } else if (params.userId) {
    query = query.eq('id', params.userId);
  } else {
    return null;
  }

  const { data: profileRow, error } = await query.maybeSingle();
  if (error) {
    throw mapSocialError(error, 'Profil bilgileri alınamadı.');
  }
  if (!profileRow) return null;

  const targetId = profileRow.id as string;

  const [
    photos,
    postsRes,
    followersRes,
    followingRes,
    isFollowingRes,
    followsMeRes,
    requestPendingRes,
  ] = await Promise.all([
    fetchProfilePhotos(targetId),
    supabase
      .from('posts')
      .select('id', { count: 'exact', head: true })
      .eq('author_id', targetId),
    supabase
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', targetId),
    supabase
      .from('follows')
      .select('following_id', { count: 'exact', head: true })
      .eq('follower_id', targetId),
    params.viewerId !== targetId
      ? supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', params.viewerId)
          .eq('following_id', targetId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    params.viewerId !== targetId
      ? supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', targetId)
          .eq('following_id', params.viewerId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    params.viewerId !== targetId
      ? supabase
          .from('follow_requests')
          .select('requester_id')
          .eq('requester_id', params.viewerId)
          .eq('target_id', targetId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const parsedWebsiteAndSong = extractProfileWebsiteAndThemeSong(
    profileRow.website as string | null,
    profileRow.theme_song as string | null,
    profileRow.banner_path as string | null
  );
  registerUserAvatarFrame(profileRow.username as string, parsedWebsiteAndSong.avatarFrameId);
  const resolvedAcctType = resolveAccountType(
    profileRow.username as string,
    (profileRow.account_type as string | null) ?? null
  );
  registerUserAccountType(profileRow.username as string, resolvedAcctType);

  return {
    id: targetId,
    username: profileRow.username as string,
    display_name: profileRow.display_name as string,
    avatar_url: (profileRow.avatar_url as string | null) ?? null,
    avatar_path: (profileRow.avatar_path as string | null) ?? null,
    banner_path: parsedWebsiteAndSong.bannerPath,
    avatar_frame: parsedWebsiteAndSong.avatarFrameId,
    banner_frame: parsedWebsiteAndSong.bannerFrameId,
    account_type: resolvedAcctType,
    bio: (profileRow.bio as string | null) ?? '',
    website: parsedWebsiteAndSong.website,
    theme_song: parsedWebsiteAndSong.themeSongEncoded,
    is_private: Boolean(profileRow.is_private),
    onboarding_completed: Boolean(profileRow.onboarding_completed ?? true),
    created_at: profileRow.created_at as string,
    updated_at: profileRow.updated_at as string,
    resolvedAvatarUrl: resolveAvatarUrl(profileRow),
    resolvedBannerUrl: resolveBannerUrl({ banner_path: parsedWebsiteAndSong.bannerPath }),
    photos,
    postsCount: postsRes.count ?? 0,
    followersCount: followersRes.count ?? 0,
    followingCount: followingRes.count ?? 0,
    isFollowing: Boolean(isFollowingRes.data),
    followsMe: Boolean(followsMeRes.data),
    requestPending: Boolean(requestPendingRes.data),
  };
}

export async function updateProfileDetails(params: {
  userId: string;
  displayName: string;
  username: string;
  bio: string;
  website?: string;
  themeSong?: string;
  bannerPath?: string | null;
  avatarFrameId?: string | null;
  bannerFrameId?: string | null;
  isPrivate?: boolean;
}): Promise<void> {
  const words = countWords(params.bio);
  if (words > BIO_MAX_WORDS) {
    throw new RekaAuthError(
      `Biyografi en fazla ${BIO_MAX_WORDS} kelime olabilir (şu an ${words} kelime).`,
      'bio_word_limit'
    );
  }

  const cleanWebsite = (params.website || '').trim();
  const encodedSong = (params.themeSong || '').trim();

  // Mevcut banner_path & çerçeve değerlerini kaybetmemek için gerekiyorsa oku
  let effectiveBannerPath = params.bannerPath;
  let effectiveAvatarFrame = params.avatarFrameId;
  let effectiveBannerFrame = params.bannerFrameId;
  if (
    effectiveBannerPath === undefined ||
    effectiveAvatarFrame === undefined ||
    effectiveBannerFrame === undefined
  ) {
    const { data: curr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', params.userId)
      .maybeSingle();
    if (curr) {
      const parsedCurr = extractProfileWebsiteAndThemeSong(
        curr.website as string | null,
        curr.theme_song as string | null,
        curr.banner_path as string | null
      );
      if (effectiveBannerPath === undefined) effectiveBannerPath = parsedCurr.bannerPath;
      if (effectiveAvatarFrame === undefined) effectiveAvatarFrame = parsedCurr.avatarFrameId;
      if (effectiveBannerFrame === undefined) effectiveBannerFrame = parsedCurr.bannerFrameId;
    }
  }

  // Çerçeveleri website meta alanında her zaman koru (ek SQL migration gerektirmeden tüm cihazlarda çalışır!)
  const websiteWithFrames = packWebsiteWithFallbackThemeSong(cleanWebsite, '', null, {
    avatarFrameId: effectiveAvatarFrame ?? null,
    bannerFrameId: effectiveBannerFrame ?? null,
  });

  const updatePayload: Record<string, unknown> = {
    display_name: params.displayName.trim(),
    username: params.username.trim().toLowerCase(),
    bio: params.bio.trim(),
    website: websiteWithFrames,
  };
  if (params.isPrivate !== undefined) {
    updatePayload.is_private = params.isPrivate;
  }
  if (params.themeSong !== undefined) {
    updatePayload.theme_song = encodedSong;
  }
  if (params.bannerPath !== undefined) {
    updatePayload.banner_path = params.bannerPath;
  }

  let { error } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', params.userId);

  // Migration 019/020 henüz uzak veritabanında çalıştırılmadıysa website sütununa meta olarak kaydet
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const fallbackPayload: Record<string, unknown> = {
      display_name: params.displayName.trim(),
      username: params.username.trim().toLowerCase(),
      bio: params.bio.trim(),
      website: packWebsiteWithFallbackThemeSong(
        cleanWebsite,
        encodedSong,
        effectiveBannerPath ?? null,
        {
          avatarFrameId: effectiveAvatarFrame ?? null,
          bannerFrameId: effectiveBannerFrame ?? null,
        }
      ),
    };
    if (params.isPrivate !== undefined) {
      fallbackPayload.is_private = params.isPrivate;
    }
    const retry = await supabase
      .from('profiles')
      .update(fallbackPayload)
      .eq('id', params.userId);
    error = retry.error;
  }

  if (error) {
    throw mapSocialError(error, 'Profil güncellenemedi.');
  }

  registerUserAvatarFrame(params.username.trim().toLowerCase(), effectiveAvatarFrame ?? null);
  invalidateScreenCache('profile:');
}

export async function updateProfileFrames(params: {
  userId: string;
  username: string;
  avatarFrameId?: string | null;
  bannerFrameId?: string | null;
}): Promise<{ avatarFrameId: string | null; bannerFrameId: string | null }> {
  const { data: curr, error: readErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', params.userId)
    .maybeSingle();

  if (readErr || !curr) {
    throw mapSocialError(readErr, 'Profil bilgileri okunamadı.');
  }

  const parsed = extractProfileWebsiteAndThemeSong(
    (curr.website as string | null) ?? '',
    (curr.theme_song as string | null) ?? '',
    (curr.banner_path as string | null) ?? null
  );

  const nextAvatarFrame =
    params.avatarFrameId !== undefined ? params.avatarFrameId : parsed.avatarFrameId;
  const nextBannerFrame =
    params.bannerFrameId !== undefined ? params.bannerFrameId : parsed.bannerFrameId;

  // Eğer tema şarkısı/banner zaten website içinde gömülüyse onları da aynen koru!
  const hasRealSongCol = typeof curr.theme_song === 'string' && curr.theme_song.trim().length > 0;
  const hasRealBannerCol = typeof curr.banner_path === 'string' && curr.banner_path.trim().length > 0;
  const packed = packWebsiteWithFallbackThemeSong(
    parsed.website,
    hasRealSongCol ? '' : parsed.themeSongEncoded,
    hasRealBannerCol ? null : parsed.bannerPath,
    {
      avatarFrameId: nextAvatarFrame ?? null,
      bannerFrameId: nextBannerFrame ?? null,
    }
  );

  const { error: updateErr } = await supabase
    .from('profiles')
    .update({ website: packed })
    .eq('id', params.userId);

  if (updateErr) {
    throw mapSocialError(updateErr, 'Çerçeve kaydedilemedi.');
  }

  registerUserAvatarFrame(params.username, nextAvatarFrame ?? null);
  invalidateScreenCache('profile:');
  return {
    avatarFrameId: nextAvatarFrame ?? null,
    bannerFrameId: nextBannerFrame ?? null,
  };
}

export async function uploadProfileBanner(
  userId: string,
  fileOrBlob: File | Blob,
  previousBannerPath?: string | null
): Promise<{ bannerPath: string; publicUrl: string }> {
  const ext = inferExtension(fileOrBlob, 'image');
  const storagePath = `${userId}/banner-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('avatars')
    .upload(storagePath, fileOrBlob, {
      contentType: fileOrBlob.type || 'image/jpeg',
      upsert: false,
    });

  if (uploadErr) {
    throw mapSocialError(uploadErr, 'Profil bannerı yüklenemedi.');
  }

  let { error: updateErr } = await supabase
    .from('profiles')
    .update({ banner_path: storagePath })
    .eq('id', userId);

  // Migration 020 henüz çalıştırılmadıysa mevcut website sütunu meta alanına güvenle yaz
  if (updateErr && (updateErr.code === '42703' || updateErr.code === 'PGRST204')) {
    const { data: curr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    const parsed = extractProfileWebsiteAndThemeSong(
      (curr?.website as string | null) ?? '',
      (curr?.theme_song as string | null) ?? '',
      null
    );
    const packed = packWebsiteWithFallbackThemeSong(
      parsed.website,
      parsed.themeSongEncoded,
      storagePath,
      { avatarFrameId: parsed.avatarFrameId, bannerFrameId: parsed.bannerFrameId }
    );
    const retry = await supabase
      .from('profiles')
      .update({ website: packed })
      .eq('id', userId);
    updateErr = retry.error;
  }

  if (updateErr) {
    await supabase.storage.from('avatars').remove([storagePath]);
    throw mapSocialError(updateErr, 'Profil bannerı kaydedilemedi.');
  }

  if (
    previousBannerPath &&
    previousBannerPath !== storagePath &&
    !/^https?:\/\//i.test(previousBannerPath)
  ) {
    await supabase.storage.from('avatars').remove([previousBannerPath]).catch(() => {});
  }

  invalidateScreenCache('profile:');
  return {
    bannerPath: storagePath,
    publicUrl: getStoragePublicUrl('avatars', storagePath),
  };
}

export async function setProfileBannerUrl(
  userId: string,
  bannerUrl: string,
  previousBannerPath?: string | null
): Promise<{ bannerPath: string; publicUrl: string }> {
  const cleanUrl = bannerUrl.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new RekaAuthError('Geçersiz GIF bağlantısı.', 'invalid_banner_url');
  }

  let { error: updateErr } = await supabase
    .from('profiles')
    .update({ banner_path: cleanUrl })
    .eq('id', userId);

  if (updateErr && (updateErr.code === '42703' || updateErr.code === 'PGRST204')) {
    const { data: curr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    const parsed = extractProfileWebsiteAndThemeSong(
      (curr?.website as string | null) ?? '',
      (curr?.theme_song as string | null) ?? '',
      null
    );
    const packed = packWebsiteWithFallbackThemeSong(
      parsed.website,
      parsed.themeSongEncoded,
      cleanUrl,
      { avatarFrameId: parsed.avatarFrameId, bannerFrameId: parsed.bannerFrameId }
    );
    const retry = await supabase
      .from('profiles')
      .update({ website: packed })
      .eq('id', userId);
    updateErr = retry.error;
  }

  if (updateErr) {
    throw mapSocialError(updateErr, 'GIF banner kaydedilemedi.');
  }

  if (
    previousBannerPath &&
    previousBannerPath !== cleanUrl &&
    !/^https?:\/\//i.test(previousBannerPath)
  ) {
    await supabase.storage.from('avatars').remove([previousBannerPath]).catch(() => {});
  }

  invalidateScreenCache('profile:');
  return {
    bannerPath: cleanUrl,
    publicUrl: cleanUrl,
  };
}

export async function removeProfileBanner(
  userId: string,
  previousBannerPath?: string | null
): Promise<void> {
  let { error } = await supabase
    .from('profiles')
    .update({ banner_path: null })
    .eq('id', userId);

  // Migration 020 henüz yoksa website meta içinden banner'ı temizle (şarkıyı koru!)
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const { data: curr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    const parsed = extractProfileWebsiteAndThemeSong(
      (curr?.website as string | null) ?? '',
      (curr?.theme_song as string | null) ?? '',
      null
    );
    const packed = packWebsiteWithFallbackThemeSong(
      parsed.website,
      parsed.themeSongEncoded,
      null,
      { avatarFrameId: parsed.avatarFrameId, bannerFrameId: parsed.bannerFrameId }
    );
    const retry = await supabase
      .from('profiles')
      .update({ website: packed })
      .eq('id', userId);
    error = retry.error;
  }

  if (error) {
    throw mapSocialError(error, 'Profil bannerı kaldırılamadı.');
  }

  if (previousBannerPath) {
    await supabase.storage.from('avatars').remove([previousBannerPath]).catch(() => {});
  }

  invalidateScreenCache('profile:');
}

export async function uploadProfilePhoto(
  userId: string,
  fileOrBlob: File | Blob,
  position: number
): Promise<ProfilePhoto> {
  if (position < 1 || position > MAX_PROFILE_PHOTOS) {
    throw new RekaAuthError(
      `En fazla ${MAX_PROFILE_PHOTOS} profil fotoğrafı ekleyebilirsin.`,
      'max_profile_photos'
    );
  }

  const ext = inferExtension(fileOrBlob, 'image');
  const storagePath = buildUserScopedPath(userId, ext);

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(storagePath, fileOrBlob, {
      contentType: fileOrBlob.type || 'image/jpeg',
      upsert: false,
    });

  if (uploadError) {
    throw mapSocialError(uploadError, 'Profil fotoğrafı yüklenemedi.');
  }

  const { data, error: insertError } = await supabase
    .from('profile_photos')
    .insert({
      user_id: userId,
      storage_path: storagePath,
      position,
    })
    .select('*')
    .single();

  if (insertError) {
    await supabase.storage.from('avatars').remove([storagePath]);
    throw mapSocialError(insertError, 'Profil fotoğrafı kaydedilemedi.');
  }

  return {
    id: data.id as string,
    user_id: data.user_id as string,
    storage_path: data.storage_path as string,
    position: data.position as number,
    created_at: data.created_at as string,
    publicUrl: getStoragePublicUrl('avatars', data.storage_path as string),
  };
}

export async function replaceProfilePhotoFile(
  userId: string,
  photoId: string,
  oldStoragePath: string,
  fileOrBlob: File | Blob
): Promise<ProfilePhoto> {
  const ext = inferExtension(fileOrBlob, 'image');
  const newPath = buildUserScopedPath(userId, ext);

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(newPath, fileOrBlob, {
      contentType: fileOrBlob.type || 'image/jpeg',
      upsert: false,
    });

  if (uploadError) {
    throw mapSocialError(uploadError, 'Fotoğraf güncellenemedi.');
  }

  const { data, error: updateError } = await supabase
    .from('profile_photos')
    .update({ storage_path: newPath })
    .eq('id', photoId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (updateError) {
    await supabase.storage.from('avatars').remove([newPath]);
    throw mapSocialError(updateError, 'Fotoğraf kaydı güncellenemedi.');
  }

  if (oldStoragePath && oldStoragePath !== newPath) {
    await supabase.storage.from('avatars').remove([oldStoragePath]);
  }

  return {
    id: data.id as string,
    user_id: data.user_id as string,
    storage_path: data.storage_path as string,
    position: data.position as number,
    created_at: data.created_at as string,
    publicUrl: getStoragePublicUrl('avatars', data.storage_path as string),
  };
}

export async function reorderProfilePhotos(photoIds: string[]): Promise<void> {
  const { error } = await supabase.rpc('reorder_profile_photos', {
    p_photo_ids: photoIds,
  });

  if (error) {
    throw mapSocialError(error, 'Fotoğraf sırası güncellenemedi.');
  }
}

export async function deleteProfilePhoto(photoId: string): Promise<void> {
  const { data: deletedPath, error } = await supabase.rpc('delete_profile_photo', {
    p_photo_id: photoId,
  });

  if (error) {
    throw mapSocialError(error, 'Profil fotoğrafı silinemedi.');
  }

  if (typeof deletedPath === 'string' && deletedPath) {
    await supabase.storage.from('avatars').remove([deletedPath]);
  }
}

// ============================================================================
// TAKİP & KEŞFET
// ============================================================================

export async function followUser(
  followerId: string,
  followingId: string
): Promise<void> {
  if (followerId === followingId) {
    throw new RekaAuthError('Kendi hesabını takip edemezsin.', 'self_follow');
  }

  const { error } = await supabase.from('follows').insert({
    follower_id: followerId,
    following_id: followingId,
  });

  if (error && error.code !== '23505') {
    throw mapSocialError(error, 'Takip işlemi tamamlanamadı.');
  }

  invalidateScreenCache(`feed:${followerId}`);
  emitHomeFeedEvent({
    type: 'follow',
    viewerId: followerId,
    targetUserId: followingId,
    at: Date.now(),
  });
}

export async function unfollowUser(
  followerId: string,
  followingId: string
): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('following_id', followingId);

  if (error) {
    throw mapSocialError(error, 'Takipten çıkılamadı.');
  }

  invalidateScreenCache(`feed:${followerId}`);
  emitHomeFeedEvent({
    type: 'unfollow',
    viewerId: followerId,
    targetUserId: followingId,
    at: Date.now(),
  });
}

export async function followOrRequestUser(
  viewerId: string,
  targetUserId: string,
  targetIsPrivate: boolean
): Promise<'following' | 'requested'> {
  if (viewerId === targetUserId) {
    throw new RekaAuthError('Kendi hesabını takip edemezsin.', 'self_follow');
  }

  // Zaten takip ediyorsak direkt 'following' dön (çift tıklama / takılma engeli)
  const { data: existingFollow } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', viewerId)
    .eq('following_id', targetUserId)
    .maybeSingle();
  if (existingFollow) {
    invalidateScreenCache(`activity:${viewerId}`);
    return 'following';
  }

  // Hedef hesabın güncel gizlilik durumunu da kontrol et (bayat state yüzünden hata almamak için)
  let isPriv = targetIsPrivate;
  const { data: profRow } = await supabase
    .from('profiles')
    .select('is_private')
    .eq('id', targetUserId)
    .maybeSingle();
  if (profRow && typeof profRow.is_private === 'boolean') {
    isPriv = profRow.is_private;
  }

  if (isPriv) {
    const { error } = await supabase.from('follow_requests').insert({
      requester_id: viewerId,
      target_id: targetUserId,
    });
    if (error && error.code !== '23505') {
      throw mapSocialError(error, 'Takip isteği gönderilemedi.');
    }
    invalidateScreenCache(`activity:${viewerId}`);
    return 'requested';
  }

  await followUser(viewerId, targetUserId);
  invalidateScreenCache(`activity:${viewerId}`);
  return 'following';
}

export async function cancelFollowRequest(
  viewerId: string,
  targetUserId: string
): Promise<void> {
  const { error } = await supabase
    .from('follow_requests')
    .delete()
    .eq('requester_id', viewerId)
    .eq('target_id', targetUserId);
  if (error) {
    throw mapSocialError(error, 'Takip isteği geri çekilemedi.');
  }
}

export async function removeFollower(
  myUserId: string,
  followerUserId: string
): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerUserId)
    .eq('following_id', myUserId);
  if (error) {
    throw mapSocialError(error, 'Takipçi çıkarılamadı.');
  }
}

export async function fetchIncomingFollowRequests(
  myUserId: string
): Promise<IncomingFollowRequest[]> {
  const { data: rows, error } = await supabase
    .from('follow_requests')
    .select('requester_id, created_at')
    .eq('target_id', myUserId)
    .order('created_at', { ascending: false });

  if (error) {
    throw mapSocialError(error, 'Takip istekleri yüklenemedi.');
  }
  if (!rows || rows.length === 0) return [];

  const ids = rows.map((r) => r.requester_id as string);
  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .in('id', ids);

  const map = new Map<string, ProfileSummary>();
  for (const p of profiles || []) {
    map.set(p.id as string, toProfileSummary(p));
  }

  return rows
    .map((r) => {
      const requester = map.get(r.requester_id as string);
      if (!requester) return null;
      return {
        requester_id: r.requester_id as string,
        created_at: r.created_at as string,
        requester,
      };
    })
    .filter((item): item is IncomingFollowRequest => item !== null);
}

export async function acceptFollowRequest(requesterId: string): Promise<void> {
  const { error } = await supabase.rpc('accept_follow_request', {
    p_requester_id: requesterId,
  });
  if (error) {
    throw mapSocialError(error, 'Takip isteği onaylanamadı.');
  }
}

export async function declineFollowRequest(
  myUserId: string,
  requesterId: string
): Promise<void> {
  const { error } = await supabase
    .from('follow_requests')
    .delete()
    .eq('requester_id', requesterId)
    .eq('target_id', myUserId);
  if (error) {
    throw mapSocialError(error, 'Takip isteği reddedilemedi.');
  }
}

export async function fetchProfileConnections(
  targetUserId: string,
  mode: 'followers' | 'following',
  viewerId: string
): Promise<FollowConnectionUser[]> {
  const { data: followRows, error } = await supabase
    .from('follows')
    .select(
      mode === 'followers'
        ? 'follower_id, created_at'
        : 'following_id, created_at'
    )
    .eq(mode === 'followers' ? 'following_id' : 'follower_id', targetUserId)
    .order('created_at', { ascending: false });

  if (error) {
    throw mapSocialError(error, 'Takip listesi yüklenemedi.');
  }

  const orderedEntries = (followRows || []).map((row) => ({
    userId:
      mode === 'followers'
        ? (row as unknown as { follower_id: string; created_at: string }).follower_id
        : (row as unknown as { following_id: string; created_at: string }).following_id,
    followedAt: (row as unknown as { created_at: string }).created_at,
  }));

  const ids = orderedEntries.map((e) => e.userId);
  if (ids.length === 0) return [];

  const nowIso = new Date().toISOString();

  const [
    profilesRes,
    viewerFollowingRes,
    viewerFollowersRes,
    viewerRequestsRes,
    activeStoriesRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').in('id', ids),
    supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', viewerId)
      .in('following_id', ids),
    supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', viewerId)
      .in('follower_id', ids),
    supabase
      .from('follow_requests')
      .select('target_id')
      .eq('requester_id', viewerId)
      .in('target_id', ids),
    supabase
      .from('stories')
      .select('author_id')
      .in('author_id', ids)
      .gt('expires_at', nowIso),
  ]);

  if (profilesRes.error) {
    throw mapSocialError(profilesRes.error, 'Profiller yüklenemedi.');
  }

  const profileMap = new Map<string, ProfileSummary>();
  for (const p of profilesRes.data || []) {
    profileMap.set(p.id as string, toProfileSummary(p));
  }

  const iFollowSet = new Set(
    (viewerFollowingRes.data || []).map((r) => r.following_id as string)
  );
  const followsMeSet = new Set(
    (viewerFollowersRes.data || []).map((r) => r.follower_id as string)
  );
  const requestPendingSet = new Set(
    (viewerRequestsRes.data || []).map((r) => r.target_id as string)
  );
  const activeStorySet = new Set(
    (activeStoriesRes.data || []).map((r) => r.author_id as string)
  );

  return orderedEntries
    .map((entry) => {
      const p = profileMap.get(entry.userId);
      if (!p) return null;
      return {
        ...p,
        followedAt: entry.followedAt,
        iFollow: iFollowSet.has(p.id),
        followsMe: followsMeSet.has(p.id),
        requestPending: requestPendingSet.has(p.id),
        hasActiveStory: activeStorySet.has(p.id),
        isSelf: p.id === viewerId,
      };
    })
    .filter((item): item is FollowConnectionUser => item !== null);
}

export async function fetchFollowList(
  targetUserId: string,
  mode: 'followers' | 'following',
  viewerId: string
): Promise<Array<ProfileSummary & { isFollowing: boolean }>> {
  const { data: followRows, error } = await supabase
    .from('follows')
    .select(mode === 'followers' ? 'follower_id' : 'following_id')
    .eq(mode === 'followers' ? 'following_id' : 'follower_id', targetUserId);

  if (error) {
    throw mapSocialError(error, 'Liste yüklenemedi.');
  }

  const ids = (followRows || []).map((row) =>
    mode === 'followers'
      ? (row as { follower_id: string }).follower_id
      : (row as { following_id: string }).following_id
  );

  if (ids.length === 0) return [];

  const [profilesRes, viewerFollowsRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', ids),
    supabase.from('follows').select('following_id').eq('follower_id', viewerId),
  ]);

  if (profilesRes.error) {
    throw mapSocialError(profilesRes.error, 'Profiller yüklenemedi.');
  }

  const followingSet = new Set(
    (viewerFollowsRes.data || []).map((f) => f.following_id as string)
  );

  return (profilesRes.data || []).map((p) => ({
    ...toProfileSummary(p),
    isFollowing: followingSet.has(p.id as string),
  }));
}

export async function searchProfiles(
  query: string,
  viewerId: string
): Promise<Array<ProfileSummary & { isFollowing: boolean; requestPending: boolean }>> {
  const clean = query.trim().replace(/^@/, '');

  let req = supabase
    .from('profiles')
    .select('*')
    .neq('id', viewerId)
    .order('created_at', { ascending: false })
    .limit(25);

  if (clean) {
    req = req.or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`);
  }

  const [profilesRes, followsRes, requestsRes] = await Promise.all([
    req,
    supabase.from('follows').select('following_id').eq('follower_id', viewerId),
    supabase.from('follow_requests').select('target_id').eq('requester_id', viewerId),
  ]);

  if (profilesRes.error) {
    throw mapSocialError(profilesRes.error, 'Kullanıcı araması yapılamadı.');
  }

  const followingSet = new Set(
    (followsRes.data || []).map((f) => f.following_id as string)
  );
  const requestSet = new Set(
    (requestsRes.data || []).map((r) => r.target_id as string)
  );

  return (profilesRes.data || []).map((row) => ({
    ...toProfileSummary(row),
    isFollowing: followingSet.has(row.id as string),
    requestPending: requestSet.has(row.id as string),
  }));
}

// ============================================================================
// GÖNDERİLER, BEĞENİ, YORUM, KAYDETME
// ============================================================================

async function hydratePosts(
  rawPosts: Array<Record<string, unknown>>,
  viewerId: string,
  prefetchedFollowingSet?: Set<string>
): Promise<PostItem[]> {
  if (rawPosts.length === 0) return [];

  const postIds = rawPosts.map((p) => p.id as string);

  const [
    mediaRes,
    likesRes,
    commentsRes,
    savedRes,
    collabsRes,
    tagsRes,
    viewerFollowsRes,
  ] = await Promise.all([
    supabase
      .from('post_media')
      .select('*')
      .in('post_id', postIds)
      .order('position', { ascending: true }),
    supabase.from('likes').select('post_id, user_id').in('post_id', postIds),
    supabase.from('comments').select('post_id').in('post_id', postIds),
    supabase
      .from('saved_posts')
      .select('post_id')
      .eq('user_id', viewerId)
      .in('post_id', postIds),
    supabase
      .from('post_collaborators')
      .select('post_id, collaborator_id, status')
      .in('post_id', postIds)
      .eq('status', 'accepted'),
    supabase
      .from('post_tags')
      .select('post_id, tagged_user_id')
      .in('post_id', postIds),
    prefetchedFollowingSet
      ? Promise.resolve({ data: null })
      : supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', viewerId),
  ]);

  const viewerFollowingSet =
    prefetchedFollowingSet ??
    new Set(
      (viewerFollowsRes.data || []).map((f) => f.following_id as string)
    );

  // Collect every profile ID we need (authors, accepted collaborators, tagged users, followed likers)
  const neededProfileIds = new Set<string>();
  for (const p of rawPosts) neededProfileIds.add(p.author_id as string);
  for (const c of collabsRes.data || []) {
    neededProfileIds.add(c.collaborator_id as string);
  }
  for (const t of tagsRes.data || []) {
    neededProfileIds.add(t.tagged_user_id as string);
  }

  const likesCountMap = new Map<string, number>();
  const likedByMeSet = new Set<string>();
  const followedLikerIdMap = new Map<string, string>();
  for (const row of likesRes.data || []) {
    const pid = row.post_id as string;
    const uid = row.user_id as string;
    likesCountMap.set(pid, (likesCountMap.get(pid) || 0) + 1);
    if (uid === viewerId) {
      likedByMeSet.add(pid);
    } else if (viewerFollowingSet.has(uid) && !followedLikerIdMap.has(pid)) {
      followedLikerIdMap.set(pid, uid);
      neededProfileIds.add(uid);
    }
  }

  const { data: profilesData } = await supabase
    .from('profiles')
    .select('*')
    .in('id', Array.from(neededProfileIds));

  const profileMap = new Map<string, ProfileSummary>();
  for (const row of profilesData || []) {
    profileMap.set(row.id as string, toProfileSummary(row));
  }

  const mediaMap = new Map<string, PostMediaItem[]>();
  for (const row of mediaRes.data || []) {
    const pid = row.post_id as string;
    const list = mediaMap.get(pid) || [];
    list.push({
      id: row.id as string,
      post_id: pid,
      storage_path: row.storage_path as string,
      media_type: row.media_type as MediaType,
      aspect_ratio: (row.aspect_ratio as AspectRatioOption) || 'original',
      position: row.position as number,
      publicUrl: getStoragePublicUrl('post-media', row.storage_path as string),
    });
    mediaMap.set(pid, list);
  }

  const collabMap = new Map<string, ProfileSummary[]>();
  for (const row of collabsRes.data || []) {
    const pid = row.post_id as string;
    const prof = profileMap.get(row.collaborator_id as string);
    if (prof) {
      const list = collabMap.get(pid) || [];
      list.push(prof);
      collabMap.set(pid, list);
    }
  }

  const tagMap = new Map<string, ProfileSummary[]>();
  for (const row of tagsRes.data || []) {
    const pid = row.post_id as string;
    const prof = profileMap.get(row.tagged_user_id as string);
    if (prof) {
      const list = tagMap.get(pid) || [];
      list.push(prof);
      tagMap.set(pid, list);
    }
  }

  const commentsCountMap = new Map<string, number>();
  for (const row of commentsRes.data || []) {
    const pid = row.post_id as string;
    commentsCountMap.set(pid, (commentsCountMap.get(pid) || 0) + 1);
  }

  const savedSet = new Set((savedRes.data || []).map((r) => r.post_id as string));
  const localViewsMap = readLocalReksViewsMap();

  return rawPosts
    .map((p): PostItem | null => {
      const pid = p.id as string;
      const author = profileMap.get(p.author_id as string);
      if (!author) return null;
      const followedLikerId = followedLikerIdMap.get(pid);
      const localViews = Math.max(0, Math.floor(Number(localViewsMap[pid]) || 0));
      return {
        id: pid,
        author_id: p.author_id as string,
        content_type: ((p.content_type as PostContentType | undefined) ||
          ((p.extras as PostExtras | null)?.reks?.isReks ? 'reel' : 'post')) as PostContentType,
        deleted_at: (p.deleted_at as string | null) ?? null,
        moderation_status: ((p.moderation_status as PostModerationStatus | undefined) ||
          'active') as PostModerationStatus,
        caption: (p.caption as string) || '',
        location: (p.location as string) || '',
        comments_disabled: Boolean(p.comments_disabled),
        is_ai_generated: Boolean(p.is_ai_generated),
        music_label: (p.music_label as string) || '',
        extras: (p.extras as PostExtras) || {},
        created_at: p.created_at as string,
        updated_at: p.updated_at as string,
        author,
        collaborators: collabMap.get(pid) || [],
        taggedUsers: tagMap.get(pid) || [],
        media: mediaMap.get(pid) || [],
        likesCount: likesCountMap.get(pid) || 0,
        commentsCount: commentsCountMap.get(pid) || 0,
        viewsCount: Math.max(Number(p.views_count) || 0, localViews),
        likedByMe: likedByMeSet.has(pid),
        savedByMe: savedSet.has(pid),
        followedLiker: followedLikerId
          ? profileMap.get(followedLikerId) || null
          : null,
      };
    })
    .filter((item): item is PostItem => item !== null);
}

export async function hydratePostRows(
  rawPosts: Array<Record<string, unknown>>,
  viewerId: string,
  prefetchedFollowingSet?: Set<string>
): Promise<PostItem[]> {
  return hydratePosts(rawPosts, viewerId, prefetchedFollowingSet);
}

export async function hydratePostsByIds(
  orderedPostIds: string[],
  viewerId: string,
  prefetchedFollowingSet?: Set<string>
): Promise<PostItem[]> {
  const uniqueIds = Array.from(new Set(orderedPostIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const chunks: string[][] = [];
  for (let i = 0; i < uniqueIds.length; i += 60) {
    chunks.push(uniqueIds.slice(i, i + 60));
  }

  const responses = await Promise.all(
    chunks.map((chunk) => supabase.from('posts').select('*').in('id', chunk))
  );

  const rawRows: Array<Record<string, unknown>> = [];
  for (const res of responses) {
    if (res.error) {
      throw mapSocialError(res.error, 'Gönderiler yüklenemedi.');
    }
    if (res.data) {
      rawRows.push(...(res.data as Array<Record<string, unknown>>));
    }
  }

  const hydrated = await hydratePosts(rawRows, viewerId, prefetchedFollowingSet);
  const byId = new Map(hydrated.map((p) => [p.id, p]));
  return orderedPostIds
    .map((id) => byId.get(id))
    .filter((p): p is PostItem => Boolean(p));
}

export async function fetchPostById(
  postId: string,
  viewerId: string
): Promise<PostItem | null> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .eq('id', postId)
    .maybeSingle();
  if (error || !data) return null;
  const hydrated = await hydratePosts([data as Record<string, unknown>], viewerId);
  return hydrated[0] || null;
}

export async function fetchStoryGroupByStoryId(
  storyId: string,
  viewerId: string
): Promise<StoryGroup | null> {
  const { data, error } = await supabase
    .from('stories')
    .select('*')
    .eq('id', storyId)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  if (error || !data) return null;
  const groups = await hydrateStoryRows([data as Record<string, unknown>], viewerId);
  return groups[0] || null;
}

export async function fetchFeedPosts(viewerId: string): Promise<{
  posts: PostItem[];
  source: 'following' | 'discover';
}> {
  const { data: followsData, error: followErr } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', viewerId);

  if (followErr) {
    throw mapSocialError(followErr, 'Akış yüklenemedi.');
  }

  const followedIds = (followsData || []).map((f) => f.following_id as string);
  const feedAuthorIds = Array.from(new Set([viewerId, ...followedIds]));

  const [directRes, collabPostIdsRes] = await Promise.all([
    supabase
      .from('posts')
      .select('*')
      .in('author_id', feedAuthorIds)
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('post_collaborators')
      .select('post_id')
      .in('collaborator_id', feedAuthorIds)
      .eq('status', 'accepted'),
  ]);

  if (directRes.error) {
    throw mapSocialError(directRes.error, 'Gönderiler yüklenemedi.');
  }

  const combinedMap = new Map<string, Record<string, unknown>>();
  for (const row of directRes.data || []) {
    combinedMap.set(row.id as string, row as Record<string, unknown>);
  }

  const missingCollabIds = (collabPostIdsRes.data || [])
    .map((r) => r.post_id as string)
    .filter((id) => !combinedMap.has(id));

  if (missingCollabIds.length > 0) {
    const { data: collabPosts } = await supabase
      .from('posts')
      .select('*')
      .in('id', missingCollabIds);
    for (const row of collabPosts || []) {
      combinedMap.set(row.id as string, row as Record<string, unknown>);
    }
  }

  const followingPosts = Array.from(combinedMap.values()).sort((a, b) =>
    String(b.created_at).localeCompare(String(a.created_at))
  );

  const followedSet = new Set(followedIds);
  const hydratedFollowing = (
    await hydratePosts(followingPosts.slice(0, 50), viewerId, followedSet)
  ).filter((p) => !isReksPost(p));

  if (hydratedFollowing.length > 0) {
    return {
      posts: hydratedFollowing.slice(0, 40),
      source: 'following',
    };
  }

  // Takip edilenlerden gönderi yoksa keşfedilebilir en yeni gönderileri getir (Reks hariç)
  const { data: discoverPosts, error: discoverErr } = await supabase
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(45);

  if (discoverErr) {
    throw mapSocialError(discoverErr, 'Keşfet gönderileri yüklenemedi.');
  }

  const hydratedDiscover = (
    await hydratePosts(discoverPosts || [], viewerId, followedSet)
  ).filter((p) => !isReksPost(p));

  return {
    posts: hydratedDiscover.slice(0, 30),
    source: 'discover',
  };
}

export async function fetchUserPosts(
  authorId: string,
  viewerId: string
): Promise<PostItem[]> {
  const [ownRes, collabRes] = await Promise.all([
    supabase
      .from('posts')
      .select('*')
      .eq('author_id', authorId)
      .order('created_at', { ascending: false })
      .limit(60),
    supabase
      .from('post_collaborators')
      .select('post_id')
      .eq('collaborator_id', authorId)
      .eq('status', 'accepted'),
  ]);

  if (ownRes.error) {
    throw mapSocialError(ownRes.error, 'Kullanıcı gönderileri yüklenemedi.');
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of ownRes.data || []) {
    byId.set(row.id as string, row as Record<string, unknown>);
  }

  const collabIds = (collabRes.data || [])
    .map((r) => r.post_id as string)
    .filter((id) => !byId.has(id));

  if (collabIds.length > 0) {
    const { data: extraPosts } = await supabase
      .from('posts')
      .select('*')
      .in('id', collabIds);
    for (const row of extraPosts || []) {
      byId.set(row.id as string, row as Record<string, unknown>);
    }
  }

  const sorted = Array.from(byId.values()).sort((a, b) =>
    String(b.created_at).localeCompare(String(a.created_at))
  );

  return hydratePosts(sorted, viewerId);
}

export async function fetchTaggedPosts(
  userId: string,
  viewerId: string
): Promise<PostItem[]> {
  const { data: tagRows, error } = await supabase
    .from('post_tags')
    .select('post_id, created_at')
    .eq('tagged_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    throw mapSocialError(error, 'Etiketlenen gönderiler yüklenemedi.');
  }

  const postIds = (tagRows || []).map((r) => r.post_id as string);
  if (postIds.length === 0) return [];

  const { data: postRows } = await supabase
    .from('posts')
    .select('*')
    .in('id', postIds);

  const hydrated = await hydratePosts(postRows || [], viewerId);
  const map = new Map(hydrated.map((p) => [p.id, p]));
  return postIds
    .map((id) => map.get(id))
    .filter((p): p is PostItem => Boolean(p));
}

export async function fetchSavedPosts(viewerId: string): Promise<PostItem[]> {
  const { data: savedRows, error: savedErr } = await supabase
    .from('saved_posts')
    .select('post_id, created_at')
    .eq('user_id', viewerId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (savedErr) {
    throw mapSocialError(savedErr, 'Kaydedilen gönderiler alınamadı.');
  }

  const orderedIds = (savedRows || []).map((r) => r.post_id as string);
  if (orderedIds.length === 0) return [];

  const { data: postRows, error: postErr } = await supabase
    .from('posts')
    .select('*')
    .in('id', orderedIds);

  if (postErr) {
    throw mapSocialError(postErr, 'Kaydedilen gönderiler yüklenemedi.');
  }

  const hydrated = await hydratePosts(postRows || [], viewerId);
  const byId = new Map(hydrated.map((p) => [p.id, p]));
  return orderedIds
    .map((id) => byId.get(id))
    .filter((p): p is PostItem => Boolean(p));
}

export async function fetchExplorePosts(viewerId: string): Promise<PostItem[]> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(45);

  if (error) {
    throw mapSocialError(error, 'Keşfet akışı yüklenemedi.');
  }

  return hydratePosts(data || [], viewerId);
}

const REKS_SEEN_STORAGE_KEY = 'reka_reks_seen_ids_v1';
const REKS_SEEN_MAP_KEY = 'reka_reks_seen_map_v2';
const REKS_REAL_VIEWS_KEY = 'reka_real_reks_views_v1';
const REKS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function readReksSeenMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(REKS_SEEN_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeReksSeenMap(map: Record<string, number>): void {
  try {
    const entries = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 300);
    localStorage.setItem(REKS_SEEN_MAP_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // depolama kotası aşılırsa yoksay
  }
}

function readLocalReksViewsMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(REKS_REAL_VIEWS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeLocalReksViewsMap(map: Record<string, number>): void {
  try {
    localStorage.setItem(REKS_REAL_VIEWS_KEY, JSON.stringify(map));
  } catch {
    // depolama kotası aşılırsa yoksay
  }
}

export function getLocalReksViewCount(postId: string): number {
  const map = readLocalReksViewsMap();
  return Math.max(0, Math.floor(Number(map[postId]) || 0));
}

/**
 * Bir Reks videosu gerçekten oynatıldığında izlenme sayısını +1 artırır.
 * Supabase'de 017 migration'daki atomik RPC'yi çağırır ve yerel sayaçla eşitler.
 */
export async function recordReksPlayView(postId: string): Promise<number> {
  const map = readLocalReksViewsMap();
  const nextLocal = Math.max(0, Math.floor(Number(map[postId]) || 0)) + 1;
  map[postId] = nextLocal;
  writeLocalReksViewsMap(map);

  try {
    const { data, error } = await supabase.rpc('increment_post_view', {
      target_post_id: postId,
    });
    if (!error && typeof data === 'number' && Number.isFinite(data)) {
      const merged = Math.max(data, nextLocal);
      map[postId] = merged;
      writeLocalReksViewsMap(map);
      return merged;
    }
  } catch {
    // Migration henüz uygulanmadıysa yerel gerçek sayaçla devam et
  }

  return nextLocal;
}

export function getSeenReksIds(): string[] {
  const seen = new Set<string>();
  const now = Date.now();
  const map = readReksSeenMap();
  for (const [id, ts] of Object.entries(map)) {
    if (now - ts < REKS_COOLDOWN_MS) seen.add(id);
  }
  try {
    const raw = sessionStorage.getItem(REKS_SEEN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string') seen.add(id);
        }
      }
    }
  } catch {
    // yoksay
  }
  return Array.from(seen);
}

export function markReksSeen(postId: string): void {
  const map = readReksSeenMap();
  map[postId] = Date.now();
  writeReksSeenMap(map);
  try {
    const raw = sessionStorage.getItem(REKS_SEEN_STORAGE_KEY);
    const current: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!current.includes(postId)) {
      const next = [postId, ...current].slice(0, 120);
      sessionStorage.setItem(REKS_SEEN_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // yoksay
  }
}

export interface ReksFeedResult {
  items: PostItem[];
  followingIds: Set<string>;
  requestedIds: Set<string>;
}

/**
 * Reks (kısa videolar) için derli toplu, güvenli ve görülme duyarlı akış:
 * - Engellenen, sessize alınan, şikâyet edilen, silinmiş/kaldırılmış veya yetkisiz gizli hesap
 *   videolarını kesinlikle hariç tutar.
 * - Normal post olarak işaretlenmiş (postType='post') gönderileri Reks'e karıştırmaz.
 * - Önce izlenmemiş takip edilen Reks'ler → izlenmemiş herkese açık Reks'ler → en eski izlenenler,
 *   aynı yazarın videoları arka arkaya gelmeyecek şekilde sıralanır.
 */
export async function fetchReksFeed(
  viewerId: string,
  priorityPostId?: string | null
): Promise<ReksFeedResult> {
  const [
    videoMediaRes,
    followsRes,
    requestsRes,
    blockedIds,
    mutedIds,
    reportedPostIds,
  ] = await Promise.all([
    supabase
      .from('post_media')
      .select('post_id')
      .eq('media_type', 'video')
      .limit(160),
    supabase.from('follows').select('following_id').eq('follower_id', viewerId),
    supabase.from('follow_requests').select('target_id').eq('requester_id', viewerId),
    fetchBlockedUserIds(viewerId),
    fetchMutedUserIds(viewerId),
    fetchReportedPostIds(viewerId),
  ]);

  if (videoMediaRes.error) {
    throw mapSocialError(videoMediaRes.error, 'Reks videoları yüklenemedi.');
  }

  const followingIds = new Set(
    (followsRes.data || []).map((r) => r.following_id as string)
  );
  const requestedIds = new Set(
    (requestsRes.data || []).map((r) => r.target_id as string)
  );

  const uniquePostIds = Array.from(
    new Set((videoMediaRes.data || []).map((r) => r.post_id as string))
  );

  if (priorityPostId && !uniquePostIds.includes(priorityPostId)) {
    uniquePostIds.unshift(priorityPostId);
  }

  if (uniquePostIds.length === 0) {
    return { items: [], followingIds, requestedIds };
  }

  // Tüm video gönderilerini 80'lik parçalarda PARALEL çek
  const chunks: string[][] = [];
  for (let i = 0; i < uniquePostIds.length; i += 80) {
    chunks.push(uniquePostIds.slice(i, i + 80));
  }
  const chunkResponses = await Promise.all(
    chunks.map((chunk) => supabase.from('posts').select('*').in('id', chunk))
  );
  const postRows: Array<Record<string, unknown>> = [];
  for (const res of chunkResponses) {
    if (res.error) {
      throw mapSocialError(res.error, 'Reks akışı yüklenemedi.');
    }
    if (res.data) {
      postRows.push(...(res.data as Array<Record<string, unknown>>));
    }
  }

  const hydrated = await hydratePosts(postRows, viewerId, followingIds);
  const videoPosts = hydrated.filter((p) => {
    if (p.deleted_at) return false;
    if (p.moderation_status && p.moderation_status !== 'active') return false;
    if (blockedIds.has(p.author_id) || mutedIds.has(p.author_id)) return false;
    if (reportedPostIds.has(p.id)) return false;
    if (p.author.is_private && p.author_id !== viewerId && !followingIds.has(p.author_id)) {
      return false;
    }
    if (!p.media.some((m) => m.media_type === 'video')) return false;
    // Açıkça normal gönderi (post) olarak paylaşılan karma gönderileri Reks'e karıştırma
    if (p.id !== priorityPostId && isEligibleNormalHomePost(p)) return false;
    return true;
  });

  const seenMap = readReksSeenMap();
  const seenSet = new Set(getSeenReksIds());
  const nowMs = Date.now();

  // Katmanlı, dengeli Reks sıralaması:
  // Aşama 1: İzlenmemiş takip edilenler → Aşama 2: İzlenmemiş keşfet → Aşama 3: En eski izlenenler
  const scored = videoPosts.map((post) => {
    const ageHours = Math.max(
      0.1,
      (nowMs - new Date(post.created_at).getTime()) / (1000 * 60 * 60)
    );
    const isExplicitReks = Boolean(post.extras?.reks?.isReks);
    const isFollowed =
      post.author_id === viewerId ||
      followingIds.has(post.author_id) ||
      (!post.author.is_private && post.collaborators.some((c) => followingIds.has(c.id)));
    const isRecentlySeen = seenSet.has(post.id);
    const lastSeenTs = seenMap[post.id] || 0;

    const bucket = !isRecentlySeen ? (isFollowed ? 1 : 2) : 3;
    let score: number;
    if (bucket <= 2) {
      const recencyScore = 36 / Math.pow(ageHours + 2, 0.6);
      const engagementScore =
        Math.log1p(post.likesCount * 2 + post.commentsCount * 3) * 6;
      const formatBonus = isExplicitReks ? 8 : 0;
      const jitter = Math.random() * 14;
      const isCreatorAuthor =
        post.author.account_type === 'creator' || post.author.account_type === 'admin';
      // İçerik Üreticisi hesaplarının kısa videoları normale göre %5 daha fazla öne çıkar
      const creatorBoostMultiplier = isCreatorAuthor ? 1.05 : 1.0;
      score = (recencyScore + engagementScore + formatBonus + jitter) * creatorBoostMultiplier;
    } else {
      // Daha eski izlenen videolar öne gelsin (önce takip edilenler)
      score = (isFollowed ? 1_000_000_000 : 0) - lastSeenTs / 1000;
    }
    return { post, bucket, score };
  });

  scored.sort((a, b) => {
    if (a.bucket !== b.bucket) return a.bucket - b.bucket;
    return b.score - a.score;
  });

  // Aynı yazarın videoları mümkün olduğunca arka arkaya gelmesin
  const ordered: PostItem[] = [];
  const pool = scored.map((s) => s.post);
  while (pool.length > 0) {
    const lastAuthor = ordered.length > 0 ? ordered[ordered.length - 1].author_id : null;
    const pickIdx = pool.findIndex((p) => p.author_id !== lastAuthor);
    const idx = pickIdx >= 0 ? pickIdx : 0;
    ordered.push(pool.splice(idx, 1)[0]);
  }

  // Yeni paylaşılan veya doğrudan açılan Reks varsa en başa al
  if (priorityPostId) {
    const pIdx = ordered.findIndex((p) => p.id === priorityPostId);
    if (pIdx > 0) {
      const [picked] = ordered.splice(pIdx, 1);
      ordered.unshift(picked);
    }
  }

  return { items: ordered, followingIds, requestedIds };
}

export interface CreatePostMediaInput {
  file: File | Blob;
  mediaType: MediaType;
  aspectRatio: AspectRatioOption;
}

export async function uploadReksCoverBlob(
  userId: string,
  coverBlob: Blob
): Promise<string | null> {
  try {
    const storagePath = buildUserScopedPath(userId, 'jpg');
    const { error } = await supabase.storage
      .from('post-media')
      .upload(storagePath, coverBlob, {
        contentType: 'image/jpeg',
        upsert: false,
      });
    if (error) return null;
    return getStoragePublicUrl('post-media', storagePath);
  } catch {
    return null;
  }
}

export async function createPostWithMedia(params: {
  authorId: string;
  caption: string;
  location: string;
  commentsDisabled: boolean;
  isAiGenerated?: boolean;
  musicLabel?: string;
  extras?: PostExtras;
  contentType?: PostContentType;
  collaboratorIds?: string[];
  taggedUserIds?: string[];
  mediaItems: CreatePostMediaInput[];
  onProgress?: (percent: number, label: string) => void;
}): Promise<PostItem> {
  if (params.mediaItems.length === 0) {
    throw new RekaAuthError('Gönderi paylaşmak için en az 1 görsel veya video seçmelisin.', 'no_media');
  }
  if (params.mediaItems.length > MAX_POST_MEDIA) {
    throw new RekaAuthError(
      `Bir gönderiye en fazla ${MAX_POST_MEDIA} medya öğesi ekleyebilirsin.`,
      'max_post_media'
    );
  }

  const uploadedPaths: Array<{
    storagePath: string;
    mediaType: MediaType;
    aspectRatio: AspectRatioOption;
    position: number;
  }> = [];

  try {
    for (let i = 0; i < params.mediaItems.length; i += 1) {
      const item = params.mediaItems[i];
      params.onProgress?.(
        Math.round((i / (params.mediaItems.length + 1)) * 100),
        `Medya yükleniyor (${i + 1}/${params.mediaItems.length})...`
      );

      const MAX_UPLOAD_BYTES = 80 * 1024 * 1024;
      if (item.file.size > MAX_UPLOAD_BYTES) {
        throw new RekaAuthError(
          '80 MB üstü dosyalar yüklenemez. Daha küçük boyutlu bir dosya seçebilirsin.',
          'file_too_large'
        );
      }

      const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
      const uploadContentType =
        item.mediaType === 'video'
          ? ALLOWED_VIDEO_MIMES.has(item.file.type)
            ? item.file.type
            : 'video/mp4'
          : item.file.type || 'image/jpeg';

      const rawExt = inferExtension(item.file, item.mediaType);
      const ext =
        item.mediaType === 'video' && !['mp4', 'webm', 'mov'].includes(rawExt.toLowerCase())
          ? 'mp4'
          : rawExt;
      const storagePath = buildUserScopedPath(params.authorId, ext);
      const { error: uploadErr } = await supabase.storage
        .from('post-media')
        .upload(storagePath, item.file, {
          contentType: uploadContentType,
          upsert: false,
        });

      if (uploadErr) {
        throw mapSocialError(uploadErr, 'Medya dosyası yüklenemedi. Tekrar deneyebilirsin.');
      }

      uploadedPaths.push({
        storagePath,
        mediaType: item.mediaType,
        aspectRatio: item.aspectRatio,
        position: i + 1,
      });
    }

    params.onProgress?.(90, 'Gönderi yayımlanıyor...');

    const resolvedContentType: PostContentType =
      params.contentType || (params.extras?.reks?.isReks ? 'reel' : 'post');
    const enrichedExtras: PostExtras = {
      ...(params.extras || {}),
      postType: resolvedContentType,
    };

    const baseInsert = {
      author_id: params.authorId,
      caption: params.caption.trim(),
      location: params.location.trim(),
      comments_disabled: params.commentsDisabled,
      is_ai_generated: Boolean(params.isAiGenerated),
      music_label: (params.musicLabel || '').trim(),
      extras: enrichedExtras,
    };

    let { data: postRow, error: postErr } = await supabase
      .from('posts')
      .insert({ ...baseInsert, content_type: resolvedContentType })
      .select('*')
      .single();

    // Migration 018 henüz uzak veritabanında çalıştırılmadıysa content_type olmadan ekle
    if (postErr && (postErr.code === '42703' || postErr.code === 'PGRST204')) {
      const retry = await supabase
        .from('posts')
        .insert(baseInsert)
        .select('*')
        .single();
      postRow = retry.data;
      postErr = retry.error;
    }

    if (postErr || !postRow) {
      throw mapSocialError(postErr, 'Gönderi kaydedilemedi.');
    }

    const { error: mediaErr } = await supabase.from('post_media').insert(
      uploadedPaths.map((m) => ({
        post_id: postRow.id,
        storage_path: m.storagePath,
        media_type: m.mediaType,
        aspect_ratio: m.aspectRatio,
        position: m.position,
      }))
    );

    if (mediaErr) {
      await supabase.from('posts').delete().eq('id', postRow.id);
      throw mapSocialError(mediaErr, 'Gönderi medyaları bağlanamadı.');
    }

    // Ortak paylaşım (Katkıda Bulunanlar) davetleri
    const uniqueCollabs = Array.from(new Set(params.collaboratorIds || [])).filter(
      (id) => id !== params.authorId
    );
    if (uniqueCollabs.length > 0) {
      await supabase.from('post_collaborators').insert(
        uniqueCollabs.map((collabId) => ({
          post_id: postRow.id,
          inviter_id: params.authorId,
          collaborator_id: collabId,
          status: 'pending',
        }))
      );
    }

    // Kişi etiketleri
    const uniqueTags = Array.from(new Set(params.taggedUserIds || []));
    if (uniqueTags.length > 0) {
      await supabase.from('post_tags').insert(
        uniqueTags.map((taggedId) => ({
          post_id: postRow.id,
          tagged_user_id: taggedId,
        }))
      );
    }

    params.onProgress?.(100, 'Paylaşıldı!');

    const [hydrated] = await hydratePosts([postRow], params.authorId);
    invalidateScreenCache(`feed:${params.authorId}`);
    emitHomeFeedEvent({
      type: 'post_created',
      viewerId: params.authorId,
      postId: hydrated.id,
      isReks: resolvedContentType !== 'post',
      at: Date.now(),
    });
    return hydrated;
  } catch (err) {
    if (uploadedPaths.length > 0) {
      await supabase.storage
        .from('post-media')
        .remove(uploadedPaths.map((u) => u.storagePath));
    }
    throw mapSocialError(err, 'Gönderi paylaşılırken hata oluştu.');
  }
}

export async function updatePost(
  postId: string,
  patch: { caption?: string; location?: string; commentsDisabled?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.caption !== undefined) payload.caption = patch.caption.trim();
  if (patch.location !== undefined) payload.location = patch.location.trim();
  if (patch.commentsDisabled !== undefined) {
    payload.comments_disabled = patch.commentsDisabled;
  }

  const { error } = await supabase.from('posts').update(payload).eq('id', postId);
  if (error) {
    throw mapSocialError(error, 'Gönderi güncellenemedi.');
  }
}

export async function deletePost(
  postId: string,
  mediaPaths: string[]
): Promise<void> {
  const { error } = await supabase.from('posts').delete().eq('id', postId);
  if (error) {
    throw mapSocialError(error, 'Gönderi silinemedi.');
  }
  if (mediaPaths.length > 0) {
    await supabase.storage.from('post-media').remove(mediaPaths);
  }
}

export async function toggleLike(
  userId: string,
  postId: string,
  currentlyLiked: boolean
): Promise<void> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from('likes')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    if (error) throw mapSocialError(error, 'Beğeni kaldırılamadı.');
  } else {
    const { error } = await supabase.from('likes').insert({
      user_id: userId,
      post_id: postId,
    });
    if (error && error.code !== '23505') {
      throw mapSocialError(error, 'Gönderi beğenilemedi.');
    }
  }
}

export async function toggleSavePost(
  userId: string,
  postId: string,
  currentlySaved: boolean
): Promise<void> {
  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_posts')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId);
    if (error) throw mapSocialError(error, 'Kayıttan çıkarılamadı.');
  } else {
    const { error } = await supabase.from('saved_posts').insert({
      user_id: userId,
      post_id: postId,
    });
    if (error && error.code !== '23505') {
      throw mapSocialError(error, 'Gönderi kaydedilemedi.');
    }
  }
}

export async function fetchComments(
  postId: string,
  viewerId?: string
): Promise<CommentItem[]> {
  const { data: rows, error } = await supabase
    .from('comments')
    .select('*')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) {
    throw mapSocialError(error, 'Yorumlar yüklenemedi.');
  }
  if (!rows || rows.length === 0) return [];

  const commentIds = rows.map((r) => r.id as string);
  const authorIds = Array.from(new Set(rows.map((r) => r.author_id as string)));

  const [authorsRes, likesRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', authorIds),
    supabase
      .from('comment_likes')
      .select('comment_id, user_id')
      .in('comment_id', commentIds),
  ]);

  const authorMap = new Map<string, ProfileSummary>();
  for (const a of authorsRes.data || []) {
    authorMap.set(a.id as string, toProfileSummary(a));
  }

  const likesCountMap = new Map<string, number>();
  const likedByMeSet = new Set<string>();
  for (const row of likesRes.data || []) {
    const cid = row.comment_id as string;
    likesCountMap.set(cid, (likesCountMap.get(cid) || 0) + 1);
    if (viewerId && row.user_id === viewerId) {
      likedByMeSet.add(cid);
    }
  }

  return rows
    .map((r) => {
      const author = authorMap.get(r.author_id as string);
      if (!author) return null;
      const cid = r.id as string;
      const createdAt = r.created_at as string;
      const updatedAt = r.updated_at as string;
      return {
        id: cid,
        post_id: r.post_id as string,
        author_id: r.author_id as string,
        parent_comment_id: (r.parent_comment_id as string | null) ?? null,
        body: r.body as string,
        created_at: createdAt,
        updated_at: updatedAt,
        isEdited: Boolean(
          updatedAt &&
            createdAt &&
            Math.abs(new Date(updatedAt).getTime() - new Date(createdAt).getTime()) > 1500
        ),
        likesCount: likesCountMap.get(cid) || 0,
        likedByMe: likedByMeSet.has(cid),
        author,
      };
    })
    .filter((c): c is CommentItem => c !== null);
}

export async function addComment(
  postId: string,
  authorId: string,
  body: string,
  parentCommentId?: string | null
): Promise<CommentItem> {
  const clean = body.trim();
  if (!clean) {
    throw new RekaAuthError('Yorum metni boş olamaz.', 'empty_comment');
  }

  const { data, error } = await supabase
    .from('comments')
    .insert({
      post_id: postId,
      author_id: authorId,
      parent_comment_id: parentCommentId || null,
      body: clean,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw mapSocialError(error, 'Yorum eklenemedi (yorumlar kapatılmış olabilir).');
  }

  const { data: authorRow } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authorId)
    .single();

  return {
    id: data.id as string,
    post_id: data.post_id as string,
    author_id: data.author_id as string,
    parent_comment_id: (data.parent_comment_id as string | null) ?? null,
    body: data.body as string,
    created_at: data.created_at as string,
    updated_at: data.updated_at as string,
    isEdited: false,
    likesCount: 0,
    likedByMe: false,
    author: toProfileSummary(
      authorRow || {
        id: authorId,
        username: 'kullanici',
        display_name: 'Reka Kullanıcısı',
      }
    ),
  };
}

export async function updateComment(
  commentId: string,
  body: string
): Promise<void> {
  const clean = body.trim();
  if (!clean) {
    throw new RekaAuthError('Yorum metni boş olamaz.', 'empty_comment');
  }

  const { error } = await supabase
    .from('comments')
    .update({ body: clean })
    .eq('id', commentId);

  if (error) {
    throw mapSocialError(error, 'Yorum güncellenemedi.');
  }
}

export async function toggleCommentLike(
  userId: string,
  commentId: string,
  currentlyLiked: boolean
): Promise<void> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from('comment_likes')
      .delete()
      .eq('user_id', userId)
      .eq('comment_id', commentId);
    if (error) throw mapSocialError(error, 'Yorum beğenisi kaldırılamadı.');
  } else {
    const { error } = await supabase.from('comment_likes').insert({
      user_id: userId,
      comment_id: commentId,
    });
    if (error && error.code !== '23505') {
      throw mapSocialError(error, 'Yorum beğenilemedi.');
    }
  }
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase.from('comments').delete().eq('id', commentId);
  if (error) {
    throw mapSocialError(error, 'Yorum silinemedi.');
  }
}

export async function fetchIncomingCollabInvites(
  userId: string
): Promise<IncomingCollabInvite[]> {
  const { data: rows, error } = await supabase
    .from('post_collaborators')
    .select('id, post_id, inviter_id, created_at')
    .eq('collaborator_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) {
    throw mapSocialError(error, 'Ortak paylaşım davetleri yüklenemedi.');
  }
  if (!rows || rows.length === 0) return [];

  const inviterIds = Array.from(new Set(rows.map((r) => r.inviter_id as string)));
  const postIds = Array.from(new Set(rows.map((r) => r.post_id as string)));

  const [invitersRes, postsRes, mediaRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', inviterIds),
    supabase.from('posts').select('id, caption').in('id', postIds),
    supabase
      .from('post_media')
      .select('post_id, storage_path, position')
      .in('post_id', postIds)
      .eq('position', 1),
  ]);

  const inviterMap = new Map<string, ProfileSummary>();
  for (const p of invitersRes.data || []) {
    inviterMap.set(p.id as string, toProfileSummary(p));
  }

  const captionMap = new Map<string, string>();
  for (const p of postsRes.data || []) {
    captionMap.set(p.id as string, (p.caption as string) || '');
  }

  const coverMap = new Map<string, string>();
  for (const m of mediaRes.data || []) {
    coverMap.set(
      m.post_id as string,
      getStoragePublicUrl('post-media', m.storage_path as string)
    );
  }

  return rows
    .map((r) => {
      const inviter = inviterMap.get(r.inviter_id as string);
      if (!inviter) return null;
      const pid = r.post_id as string;
      return {
        id: r.id as string,
        post_id: pid,
        inviter_id: r.inviter_id as string,
        created_at: r.created_at as string,
        inviter,
        postCaption: captionMap.get(pid) || '',
        postCoverUrl: coverMap.get(pid) || null,
      };
    })
    .filter((item): item is IncomingCollabInvite => item !== null);
}

export async function respondPostCollaboration(
  postId: string,
  accept: boolean
): Promise<void> {
  const { error } = await supabase.rpc('respond_post_collaboration', {
    p_post_id: postId,
    p_accept: accept,
  });
  if (error) {
    throw mapSocialError(error, 'Ortak paylaşım yanıtı kaydedilemedi.');
  }
}

export async function searchProfilesForMention(
  query: string,
  limit = 8
): Promise<ProfileSummary[]> {
  const clean = query.trim().replace(/^@/, '').toLowerCase();
  let req = supabase
    .from('profiles')
    .select('*')
    .order('username', { ascending: true })
    .limit(limit);

  if (clean) {
    req = req.or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`);
  }

  const { data, error } = await req;
  if (error) return [];
  return (data || []).map((row) => toProfileSummary(row));
}

// ============================================================================
// 24 SAATLİK HİKÂYELER, BEĞENİLER, YORUMLAR & İZLENME KAYITLARI
// ============================================================================

function isMissingTableOrColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = (err.code || '').toUpperCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

async function hydrateStoryRows(
  selectedStories: Array<Record<string, unknown>>,
  viewerId: string
): Promise<StoryGroup[]> {
  if (selectedStories.length === 0) return [];

  const storyIds = selectedStories.map((s) => s.id as string);
  const authorIds = Array.from(
    new Set(selectedStories.map((s) => s.author_id as string))
  );

  const [authorsRes, viewsRes, likesRes, commentsRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', authorIds),
    supabase.from('story_views').select('story_id, viewer_id').in('story_id', storyIds),
    supabase.from('story_likes').select('story_id, user_id').in('story_id', storyIds),
    supabase
      .from('story_comments')
      .select('id, story_id, author_id, body, created_at')
      .in('story_id', storyIds)
      .order('created_at', { ascending: true }),
  ]);

  const authorMap = new Map<string, ProfileSummary>();
  for (const row of authorsRes.data || []) {
    authorMap.set(row.id as string, toProfileSummary(row));
  }

  const viewedByMeSet = new Set<string>();
  const viewsCountMap = new Map<string, number>();
  for (const v of viewsRes.data || []) {
    const sid = v.story_id as string;
    if (v.viewer_id === viewerId) viewedByMeSet.add(sid);
    viewsCountMap.set(sid, (viewsCountMap.get(sid) || 0) + 1);
  }

  const likedByMeSet = new Set<string>();
  const likesCountMap = new Map<string, number>();
  if (!likesRes.error) {
    for (const l of likesRes.data || []) {
      const sid = l.story_id as string;
      if (l.user_id === viewerId) likedByMeSet.add(sid);
      likesCountMap.set(sid, (likesCountMap.get(sid) || 0) + 1);
    }
  }

  const commentsByStory = new Map<string, StoryCommentItem[]>();
  if (!commentsRes.error && commentsRes.data && commentsRes.data.length > 0) {
    const commentAuthorIds = Array.from(
      new Set(
        commentsRes.data
          .map((c) => c.author_id as string)
          .filter((id) => !authorMap.has(id))
      )
    );
    if (commentAuthorIds.length > 0) {
      const { data: extraAuthors } = await supabase
        .from('profiles')
        .select('*')
        .in('id', commentAuthorIds);
      for (const row of extraAuthors || []) {
        authorMap.set(row.id as string, toProfileSummary(row));
      }
    }

    for (const c of commentsRes.data) {
      const sid = c.story_id as string;
      const cAuthor = authorMap.get(c.author_id as string);
      if (!cAuthor) continue;
      const list = commentsByStory.get(sid) || [];
      list.push({
        id: c.id as string,
        story_id: sid,
        author_id: c.author_id as string,
        body: c.body as string,
        created_at: c.created_at as string,
        author: cAuthor,
      });
      commentsByStory.set(sid, list);
    }
  }

  const signedUrlMap = await getSignedStoryUrlsBatch(
    selectedStories.map((row) => row.storage_path as string)
  );

  const hydratedStories: StoryItem[] = selectedStories.map((row) => {
    const mediaUrl = signedUrlMap.get(row.storage_path as string) || '';
    const rawElements = Array.isArray(row.elements)
      ? (row.elements as StoryElement[])
      : [];
    const metaEl = rawElements.find((e) => e.type === 'meta');
    const visibleElements = rawElements.filter((e) => e.type !== 'meta');
    const sid = row.id as string;
    const storyComments = commentsByStory.get(sid) || [];

    const dbFilter = (row.filter_name as StoryFilterName) || 'none';
    const resolvedFilter: StoryFilterName =
      dbFilter !== 'none' ? dbFilter : metaEl?.metaFilter || 'none';
    const resolvedCaption =
      (row.caption as string | undefined) || metaEl?.metaCaption || '';
    const resolvedMusic =
      (row.music_label as string | undefined) || metaEl?.metaMusicLabel || '';
    const resolvedAudience: StoryAudience =
      ((row.audience as StoryAudience | undefined) ||
        metaEl?.metaAudience ||
        'everyone') as StoryAudience;

    return {
      id: sid,
      author_id: row.author_id as string,
      storage_path: row.storage_path as string,
      media_type: row.media_type as MediaType,
      filter_name: resolvedFilter,
      elements: visibleElements,
      caption: resolvedCaption,
      music_label: resolvedMusic,
      audience: resolvedAudience,
      created_at: row.created_at as string,
      expires_at: row.expires_at as string,
      mediaUrl,
      viewedByMe: viewedByMeSet.has(sid),
      viewsCount: viewsCountMap.get(sid) || 0,
      likesCount: likesCountMap.get(sid) || 0,
      likedByMe: likedByMeSet.has(sid),
      commentsCount: storyComments.length,
      recentComments: storyComments.slice(-3),
    };
  });

  const groupMap = new Map<string, StoryItem[]>();
  const ownArchiveBatch: CachedOwnStoryMeta[] = [];
  for (const st of hydratedStories) {
    if (!st.mediaUrl) continue;
    if (st.author_id === viewerId) {
      ownArchiveBatch.push({
        id: st.id,
        author_id: st.author_id,
        storage_path: st.storage_path,
        media_type: st.media_type,
        filter_name: st.filter_name,
        caption: st.caption,
        music_label: st.music_label,
        audience: st.audience,
        created_at: st.created_at,
        expires_at: st.expires_at,
      });
    }
    const list = groupMap.get(st.author_id) || [];
    list.push(st);
    groupMap.set(st.author_id, list);
  }
  if (ownArchiveBatch.length > 0) {
    rememberOwnStoriesBatch(viewerId, ownArchiveBatch);
  }

  const groups: StoryGroup[] = [];
  for (const [authorId, stories] of groupMap.entries()) {
    const author = authorMap.get(authorId);
    if (!author) continue;
    const isOwn = authorId === viewerId;
    const hasUnseen = stories.some((s) => !s.viewedByMe);
    groups.push({ author, stories, hasUnseen, isOwn });
  }

  // Sıralama: 1) Kendi hikâyesi, 2) Görülmemiş hikâyeler, 3) Görülmüş hikâyeler
  groups.sort((a, b) => {
    if (a.isOwn) return -1;
    if (b.isOwn) return 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    const aLast = a.stories[a.stories.length - 1]?.created_at || '';
    const bLast = b.stories[b.stories.length - 1]?.created_at || '';
    return bLast.localeCompare(aLast);
  });

  return groups;
}

const LOCAL_STORY_ARCHIVE_PREFIX = 'reka_own_story_archive_v1_';

interface CachedOwnStoryMeta {
  id: string;
  author_id: string;
  storage_path: string;
  media_type: MediaType;
  filter_name: StoryFilterName;
  caption: string;
  music_label: string;
  audience: StoryAudience;
  created_at: string;
  expires_at: string;
}

function readCachedOwnStories(ownerId: string): CachedOwnStoryMeta[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORY_ARCHIVE_PREFIX}${ownerId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CachedOwnStoryMeta[]) : [];
  } catch {
    return [];
  }
}

function rememberOwnStoriesBatch(ownerId: string, items: CachedOwnStoryMeta[]): void {
  try {
    const existing = readCachedOwnStories(ownerId);
    const incomingIds = new Set(items.map((x) => x.id));
    const merged = [...items, ...existing.filter((x) => !incomingIds.has(x.id))].slice(0, 200);
    localStorage.setItem(`${LOCAL_STORY_ARCHIVE_PREFIX}${ownerId}`, JSON.stringify(merged));
  } catch {
    // depolama kotası aşılırsa yoksay
  }
}

function rememberOwnStoryForArchive(ownerId: string, item: CachedOwnStoryMeta): void {
  rememberOwnStoriesBatch(ownerId, [item]);
}

/**
 * Yalnızca kullanıcının kendi 24 saati dolmuş (süresi geçmiş) hikâyelerini getirir.
 * Hem sunucudaki süresi dolmuş hikâye kayıtlarını hem yerel önbelleği birleştirip
 * story-media bucket'ından geçici imzalı URL üretir (sahibi kendi dosyalarını okuyabilir).
 */
export async function fetchArchivedStories(ownerId: string): Promise<StoryItem[]> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const byId = new Map<string, CachedOwnStoryMeta>();

  try {
    const { data } = await supabase
      .from('stories')
      .select('*')
      .eq('author_id', ownerId)
      .lte('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(120);

    for (const row of data || []) {
      const id = row.id as string;
      const item: CachedOwnStoryMeta = {
        id,
        author_id: ownerId,
        storage_path: row.storage_path as string,
        media_type: (row.media_type as MediaType) || 'image',
        filter_name: (row.filter_name as StoryFilterName) || 'none',
        caption: (row.caption as string) || '',
        music_label: (row.music_label as string) || '',
        audience: ((row.audience as StoryAudience) || 'everyone') as StoryAudience,
        created_at: row.created_at as string,
        expires_at: row.expires_at as string,
      };
      byId.set(id, item);
      rememberOwnStoryForArchive(ownerId, item);
    }
  } catch {
    // RLS henüz güncellenmediyse yerel arşiv önbelleğinden devam et
  }

  for (const cached of readCachedOwnStories(ownerId)) {
    const expMs = new Date(cached.expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs && !byId.has(cached.id)) {
      byId.set(cached.id, cached);
    }
  }

  const ordered = Array.from(byId.values()).sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );

  const hydrated = await Promise.all(
    ordered.map(async (row): Promise<StoryItem | null> => {
      try {
        const mediaUrl = await getSignedStoryUrl(row.storage_path);
        if (!mediaUrl) return null;
        return {
          id: row.id,
          author_id: row.author_id,
          storage_path: row.storage_path,
          media_type: row.media_type,
          filter_name: row.filter_name,
          elements: [],
          caption: row.caption,
          music_label: row.music_label,
          audience: row.audience,
          created_at: row.created_at,
          expires_at: row.expires_at,
          mediaUrl,
          viewedByMe: true,
          viewsCount: 0,
          likesCount: 0,
          likedByMe: false,
          commentsCount: 0,
          recentComments: [],
        };
      } catch {
        return null;
      }
    })
  );

  return hydrated.filter((s): s is StoryItem => s !== null);
}

export async function fetchActiveStoryGroups(viewerId: string): Promise<StoryGroup[]> {
  const nowIso = new Date().toISOString();

  const [storiesRes, followsRes] = await Promise.all([
    supabase
      .from('stories')
      .select('*')
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: true }),
    supabase.from('follows').select('following_id').eq('follower_id', viewerId),
  ]);

  if (storiesRes.error) {
    throw mapSocialError(storiesRes.error, 'Hikâyeler yüklenemedi.');
  }

  const allActive = storiesRes.data || [];
  if (allActive.length === 0) return [];

  const followedSet = new Set(
    (followsRes.data || []).map((f) => f.following_id as string)
  );

  // Önce kendi hikâyeleri ve takip edilenler; takip edilen kimse yoksa aktif hikâyeler
  const followedOrOwn = allActive.filter(
    (s) => s.author_id === viewerId || followedSet.has(s.author_id as string)
  );
  const selectedStories = followedOrOwn.length > 0 ? followedOrOwn : allActive;

  return hydrateStoryRows(
    selectedStories as Array<Record<string, unknown>>,
    viewerId
  );
}

export async function fetchUserActiveStoryGroup(
  targetUserId: string,
  viewerId: string
): Promise<StoryGroup | null> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('stories')
    .select('*')
    .eq('author_id', targetUserId)
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: true });

  if (error || !data || data.length === 0) return null;
  const groups = await hydrateStoryRows(
    data as Array<Record<string, unknown>>,
    viewerId
  );
  return groups[0] || null;
}

export async function createStory(params: {
  authorId: string;
  fileOrBlob: File | Blob;
  mediaType: MediaType;
  filterName: StoryFilterName;
  elements: StoryElement[];
  caption?: string;
  musicLabel?: string;
  audience?: StoryAudience;
  onProgress?: (percent: number) => void;
}): Promise<string | null> {
  params.onProgress?.(20);
  const ext = inferExtension(params.fileOrBlob, params.mediaType);
  const storagePath = buildUserScopedPath(params.authorId, ext);

  const { error: uploadErr } = await supabase.storage
    .from('story-media')
    .upload(storagePath, params.fileOrBlob, {
      contentType:
        params.fileOrBlob.type ||
        (params.mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
      upsert: false,
    });

  if (uploadErr) {
    throw mapSocialError(uploadErr, 'Hikâye medyası yüklenemedi.');
  }

  params.onProgress?.(75);

  const cleanCaption = (params.caption || '').trim();
  const cleanMusic = (params.musicLabel || '').trim();
  const audience: StoryAudience = params.audience || 'everyone';

  // Store fallback metadata inside elements so even legacy DB schemas preserve filter/music/caption
  const elementsWithMeta: StoryElement[] = [
    ...params.elements.filter((el) => el.type !== 'meta'),
  ];
  if (params.filterName !== 'none' || cleanCaption || cleanMusic || audience !== 'everyone') {
    elementsWithMeta.push({
      id: '__story_meta__',
      type: 'meta',
      x: 0,
      y: 0,
      text: '',
      metaFilter: params.filterName,
      metaCaption: cleanCaption || undefined,
      metaMusicLabel: cleanMusic || undefined,
      metaAudience: audience,
    });
  }

  let { data: insertedStory, error: insertErr } = await supabase
    .from('stories')
    .insert({
      author_id: params.authorId,
      storage_path: storagePath,
      media_type: params.mediaType,
      filter_name: params.filterName,
      elements: elementsWithMeta,
      caption: cleanCaption,
      music_label: cleanMusic,
      audience,
    })
    .select('id')
    .single();

  // Fallback for databases where migration 006 has not yet been applied
  if (
    insertErr &&
    (isMissingTableOrColumnError(insertErr) ||
      insertErr.code === '23514' ||
      (insertErr.message || '').toLowerCase().includes('filter_name'))
  ) {
    const legacyAllowed = new Set(['none', 'buz', 'sis', 'acik_gokyuzu', 'celik']);
    const fallbackFilter = legacyAllowed.has(params.filterName)
      ? params.filterName
      : 'none';
    const retry = await supabase
      .from('stories')
      .insert({
        author_id: params.authorId,
        storage_path: storagePath,
        media_type: params.mediaType,
        filter_name: fallbackFilter,
        elements: elementsWithMeta,
      })
      .select('id')
      .single();
    insertErr = retry.error;
    insertedStory = retry.data;
  }

  if (insertErr) {
    await supabase.storage.from('story-media').remove([storagePath]);
    throw mapSocialError(insertErr, 'Hikâye paylaşılamadı.');
  }

  const createdId = (insertedStory?.id as string | undefined) || null;
  if (createdId) {
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    rememberOwnStoryForArchive(params.authorId, {
      id: createdId,
      author_id: params.authorId,
      storage_path: storagePath,
      media_type: params.mediaType,
      filter_name: params.filterName,
      caption: cleanCaption,
      music_label: cleanMusic,
      audience,
      created_at: createdAt,
      expires_at: expiresAt,
    });
  }

  params.onProgress?.(100);
  return createdId;
}

export async function deleteStory(
  storyId: string,
  storagePath: string
): Promise<void> {
  const { error } = await supabase.from('stories').delete().eq('id', storyId);
  if (error) {
    throw mapSocialError(error, 'Hikâye silinemedi.');
  }
  if (storagePath) {
    await supabase.storage.from('story-media').remove([storagePath]);
    signedStoryUrlCache.delete(storagePath);
  }
}

/**
 * Aktif bir hikâyeyi 24 saati beklemeden anında Hikâye Arşivi'ne taşır.
 */
export async function archiveStoryNow(
  storyId: string,
  ownerId: string,
  story?: StoryItem
): Promise<void> {
  const archivedIso = new Date(Date.now() - 1500).toISOString();
  const { error } = await supabase
    .from('stories')
    .update({ expires_at: archivedIso })
    .eq('id', storyId)
    .eq('author_id', ownerId);

  if (error) {
    throw mapSocialError(error, 'Hikâye arşivlenemedi.');
  }

  if (story) {
    rememberOwnStoryForArchive(ownerId, {
      id: story.id,
      author_id: ownerId,
      storage_path: story.storage_path,
      media_type: story.media_type,
      filter_name: story.filter_name,
      caption: story.caption,
      music_label: story.music_label,
      audience: story.audience,
      created_at: story.created_at,
      expires_at: archivedIso,
    });
  } else {
    const existing = readCachedOwnStories(ownerId).find((c) => c.id === storyId);
    if (existing) {
      rememberOwnStoryForArchive(ownerId, {
        ...existing,
        expires_at: archivedIso,
      });
    }
  }
}

/**
 * Kullanıcının kendi aktif hikâyesinin açıklamasını veya hedef kitlesini düzenler.
 */
export async function updateStoryDetails(
  storyId: string,
  ownerId: string,
  patch: {
    caption?: string;
    audience?: StoryAudience;
    elements?: StoryElement[];
  }
): Promise<void> {
  const cleanCaption = patch.caption !== undefined ? patch.caption.trim().slice(0, 280) : undefined;
  const payload: Record<string, unknown> = {};
  if (cleanCaption !== undefined) payload.caption = cleanCaption;
  if (patch.audience !== undefined) payload.audience = patch.audience;

  if (patch.elements) {
    const filtered = patch.elements.filter((el) => el.type !== 'meta');
    const prevMeta = patch.elements.find((el) => el.type === 'meta');
    const nextMeta: StoryElement = {
      id: '__story_meta__',
      type: 'meta',
      x: 0,
      y: 0,
      text: '',
      metaFilter: prevMeta?.metaFilter,
      metaMusicLabel: prevMeta?.metaMusicLabel,
      metaCaption: cleanCaption !== undefined ? cleanCaption || undefined : prevMeta?.metaCaption,
      metaAudience: patch.audience !== undefined ? patch.audience : prevMeta?.metaAudience,
    };
    payload.elements = [...filtered, nextMeta];
  }

  if (Object.keys(payload).length === 0) return;

  let { error } = await supabase
    .from('stories')
    .update(payload)
    .eq('id', storyId)
    .eq('author_id', ownerId);

  if (error && isMissingTableOrColumnError(error) && payload.elements) {
    const retry = await supabase
      .from('stories')
      .update({ elements: payload.elements })
      .eq('id', storyId)
      .eq('author_id', ownerId);
    error = retry.error;
  }

  if (error) {
    throw mapSocialError(error, 'Hikâye güncellenemedi.');
  }

  const existing = readCachedOwnStories(ownerId).find((c) => c.id === storyId);
  if (existing) {
    rememberOwnStoryForArchive(ownerId, {
      ...existing,
      caption: cleanCaption !== undefined ? cleanCaption : existing.caption,
      audience: patch.audience !== undefined ? patch.audience : existing.audience,
    });
  }
}

/**
 * Öne Çıkanlar oluşturucu için kullanıcının HEM aktif HEM arşivlenmiş tüm hikâyelerini getirir.
 */
export async function fetchAllOwnStoriesForHighlights(ownerId: string): Promise<StoryItem[]> {
  const byId = new Map<string, StoryItem>();

  try {
    const { data } = await supabase
      .from('stories')
      .select('*')
      .eq('author_id', ownerId)
      .order('created_at', { ascending: false })
      .limit(200);

    for (const row of data || []) {
      const id = row.id as string;
      const storagePath = row.storage_path as string;
      const mediaUrl = await getSignedStoryUrl(storagePath);
      if (!mediaUrl) continue;

      const rawElements = Array.isArray(row.elements) ? (row.elements as StoryElement[]) : [];
      const metaEl = rawElements.find((el) => el.type === 'meta');
      const visibleElements = rawElements.filter((el) => el.type !== 'meta');
      const filterName = ((row.filter_name as StoryFilterName) || metaEl?.metaFilter || 'none') as StoryFilterName;
      const caption = ((row.caption as string) || metaEl?.metaCaption || '').trim();
      const musicLabel = ((row.music_label as string) || metaEl?.metaMusicLabel || '').trim();
      const audience = ((row.audience as StoryAudience) || metaEl?.metaAudience || 'everyone') as StoryAudience;

      const item: StoryItem = {
        id,
        author_id: ownerId,
        storage_path: storagePath,
        media_type: (row.media_type as MediaType) || 'image',
        filter_name: filterName,
        elements: visibleElements,
        caption,
        music_label: musicLabel,
        audience,
        created_at: row.created_at as string,
        expires_at: row.expires_at as string,
        mediaUrl,
        viewedByMe: true,
        viewsCount: 0,
        likesCount: 0,
        likedByMe: false,
        commentsCount: 0,
        recentComments: [],
      };
      byId.set(id, item);

      rememberOwnStoryForArchive(ownerId, {
        id,
        author_id: ownerId,
        storage_path: storagePath,
        media_type: item.media_type,
        filter_name: item.filter_name,
        caption: item.caption,
        music_label: item.music_label,
        audience: item.audience,
        created_at: item.created_at,
        expires_at: item.expires_at,
      });
    }
  } catch {
    // Fallback to local cache below
  }

  for (const cached of readCachedOwnStories(ownerId)) {
    if (byId.has(cached.id)) continue;
    try {
      const mediaUrl = await getSignedStoryUrl(cached.storage_path);
      if (!mediaUrl) continue;
      byId.set(cached.id, {
        id: cached.id,
        author_id: cached.author_id,
        storage_path: cached.storage_path,
        media_type: cached.media_type,
        filter_name: cached.filter_name,
        elements: [],
        caption: cached.caption,
        music_label: cached.music_label,
        audience: cached.audience,
        created_at: cached.created_at,
        expires_at: cached.expires_at,
        mediaUrl,
        viewedByMe: true,
        viewsCount: 0,
        likesCount: 0,
        likedByMe: false,
        commentsCount: 0,
        recentComments: [],
      });
    } catch {
      // ignore missing media
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );
}

export async function recordStoryView(
  storyId: string,
  viewerId: string
): Promise<void> {
  const { error } = await supabase.from('story_views').upsert(
    {
      story_id: storyId,
      viewer_id: viewerId,
    },
    { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }
  );

  if (error && error.code !== '23505') {
    // Görüntüleme kaydı sessizce hata yutabilir; akışı kesmez
  }
}

export async function fetchStoryInteractionState(
  storyId: string,
  viewerId: string
): Promise<{
  likesCount: number;
  likedByMe: boolean;
  commentsCount: number;
  recentComments: StoryCommentItem[];
  viewsCount: number;
}> {
  const [likesRes, commentsRes, viewsRes] = await Promise.all([
    supabase.from('story_likes').select('user_id').eq('story_id', storyId),
    supabase
      .from('story_comments')
      .select('id, story_id, author_id, body, created_at')
      .eq('story_id', storyId)
      .order('created_at', { ascending: true }),
    supabase
      .from('story_views')
      .select('viewer_id', { count: 'exact', head: true })
      .eq('story_id', storyId),
  ]);

  const likeRows = likesRes.error ? [] : likesRes.data || [];
  const likedByMe = likeRows.some((r) => r.user_id === viewerId);
  const likesCount = likeRows.length;

  const commentRows = commentsRes.error ? [] : commentsRes.data || [];
  let recentComments: StoryCommentItem[] = [];
  if (commentRows.length > 0) {
    const tail = commentRows.slice(-3);
    const authorIds = Array.from(new Set(tail.map((c) => c.author_id as string)));
    const { data: profiles } = await supabase
      .from('profiles')
      .select('*')
      .in('id', authorIds);
    const pMap = new Map<string, ProfileSummary>();
    for (const p of profiles || []) {
      pMap.set(p.id as string, toProfileSummary(p));
    }
    recentComments = tail
      .map((c) => {
        const author = pMap.get(c.author_id as string);
        if (!author) return null;
        return {
          id: c.id as string,
          story_id: c.story_id as string,
          author_id: c.author_id as string,
          body: c.body as string,
          created_at: c.created_at as string,
          author,
        };
      })
      .filter((x): x is StoryCommentItem => x !== null);
  }

  return {
    likesCount,
    likedByMe,
    commentsCount: commentRows.length,
    recentComments,
    viewsCount: viewsRes.count ?? 0,
  };
}

export async function toggleStoryLike(
  userId: string,
  storyId: string,
  currentlyLiked: boolean
): Promise<void> {
  // Çoklu hesap geçişlerinden sonra bile RLS auth.uid() ile tam eşleşmesi için canlı oturumu kontrol et
  const { data: sessData } = await supabase.auth.getSession();
  const effectiveUserId = sessData.session?.user?.id || userId;
  if (!effectiveUserId) {
    throw new RekaAuthError('Beğenmek için oturum açmalısın.', 'unauthorized');
  }

  if (currentlyLiked) {
    const { error } = await supabase
      .from('story_likes')
      .delete()
      .eq('user_id', effectiveUserId)
      .eq('story_id', storyId);
    if (error) {
      if (isMissingTableOrColumnError(error)) {
        throw new RekaAuthError(
          'Hikâye beğenileri için 006 SQL migration dosyasının Supabase üzerinde çalıştırılması gerekiyor.',
          'migration_required'
        );
      }
      throw mapSocialError(error, 'Hikâye beğenisi kaldırılamadı.');
    }
  } else {
    const { error } = await supabase.from('story_likes').upsert(
      {
        user_id: effectiveUserId,
        story_id: storyId,
      },
      { onConflict: 'user_id,story_id', ignoreDuplicates: true }
    );
    if (error && error.code !== '23505') {
      if (isMissingTableOrColumnError(error)) {
        throw new RekaAuthError(
          'Hikâye beğenileri için 006 SQL migration dosyasının Supabase üzerinde çalıştırılması gerekiyor.',
          'migration_required'
        );
      }
      throw mapSocialError(error, 'Hikâye beğenilemedi.');
    }
  }
}

export async function fetchStoryComments(storyId: string): Promise<StoryCommentItem[]> {
  const { data: rows, error } = await supabase
    .from('story_comments')
    .select('id, story_id, author_id, body, created_at')
    .eq('story_id', storyId)
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingTableOrColumnError(error)) return [];
    throw mapSocialError(error, 'Hikâye yorumları yüklenemedi.');
  }
  if (!rows || rows.length === 0) return [];

  const authorIds = Array.from(new Set(rows.map((r) => r.author_id as string)));
  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .in('id', authorIds);

  const profileMap = new Map<string, ProfileSummary>();
  for (const p of profiles || []) {
    profileMap.set(p.id as string, toProfileSummary(p));
  }

  return rows
    .map((r) => {
      const author = profileMap.get(r.author_id as string);
      if (!author) return null;
      return {
        id: r.id as string,
        story_id: r.story_id as string,
        author_id: r.author_id as string,
        body: r.body as string,
        created_at: r.created_at as string,
        author,
      };
    })
    .filter((item): item is StoryCommentItem => item !== null);
}

export async function addStoryComment(
  storyId: string,
  authorId: string,
  body: string
): Promise<StoryCommentItem> {
  const clean = body.trim();
  if (!clean) {
    throw new RekaAuthError('Yorum boş olamaz.', 'empty_comment');
  }

  const { data: sessData } = await supabase.auth.getSession();
  const effectiveAuthorId = sessData.session?.user?.id || authorId;
  if (!effectiveAuthorId) {
    throw new RekaAuthError('Yorum yazmak için oturum açmalısın.', 'unauthorized');
  }

  const { data, error } = await supabase
    .from('story_comments')
    .insert({
      story_id: storyId,
      author_id: effectiveAuthorId,
      body: clean,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (isMissingTableOrColumnError(error)) {
      throw new RekaAuthError(
        'Hikâye yorumları için 006 SQL migration dosyasının Supabase üzerinde çalıştırılması gerekiyor.',
        'migration_required'
      );
    }
    throw mapSocialError(error, 'Hikâye yorumu gönderilemedi.');
  }

  const { data: authorRow } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', effectiveAuthorId)
    .single();

  return {
    id: data.id as string,
    story_id: data.story_id as string,
    author_id: data.author_id as string,
    body: data.body as string,
    created_at: data.created_at as string,
    author: toProfileSummary(
      authorRow || {
        id: effectiveAuthorId,
        username: 'kullanici',
        display_name: 'Reka Kullanıcısı',
      }
    ),
  };
}

export async function deleteStoryComment(commentId: string): Promise<void> {
  const { error } = await supabase
    .from('story_comments')
    .delete()
    .eq('id', commentId);
  if (error) {
    throw mapSocialError(error, 'Hikâye yorumu silinemedi.');
  }
}

export async function fetchStoryViewers(
  storyId: string,
  currentUserId?: string
): Promise<StoryViewerItem[]> {
  const [viewsRes, likesRes] = await Promise.all([
    supabase
      .from('story_views')
      .select('viewer_id, viewed_at')
      .eq('story_id', storyId)
      .order('viewed_at', { ascending: false }),
    supabase
      .from('story_likes')
      .select('user_id, created_at')
      .eq('story_id', storyId),
  ]);

  if (viewsRes.error) {
    throw mapSocialError(viewsRes.error, 'İzleyenler listesi alınamadı.');
  }

  const viewRows = viewsRes.data || [];
  const likeRows = likesRes.error ? [] : likesRes.data || [];

  // İzleyenler + beğenenlerin birleşimi (beğeni kaydı varsa her zaman listede kalpli görünsün)
  const viewedAtMap = new Map<string, string>();
  for (const v of viewRows) {
    viewedAtMap.set(v.viewer_id as string, v.viewed_at as string);
  }
  const likedSet = new Set<string>();
  for (const l of likeRows) {
    const uid = l.user_id as string;
    likedSet.add(uid);
    if (!viewedAtMap.has(uid)) {
      viewedAtMap.set(uid, l.created_at as string);
    }
  }

  const ids = Array.from(viewedAtMap.keys());
  if (ids.length === 0) return [];

  const nowIso = new Date().toISOString();

  const [profilesRes, activeStoriesRes] = await Promise.all([
    supabase.from('profiles').select('*').in('id', ids),
    supabase
      .from('stories')
      .select('id, author_id')
      .in('author_id', ids)
      .gt('expires_at', nowIso),
  ]);

  const map = new Map<string, ProfileSummary>();
  for (const p of profilesRes.data || []) {
    map.set(p.id as string, toProfileSummary(p));
  }

  // Determine which viewers currently have active stories and whether the author has unseen stories from them
  const activeStoryIdsByAuthor = new Map<string, string[]>();
  const allActiveStoryIds: string[] = [];
  for (const st of activeStoriesRes.data || []) {
    const aid = st.author_id as string;
    const sid = st.id as string;
    allActiveStoryIds.push(sid);
    const list = activeStoryIdsByAuthor.get(aid) || [];
    list.push(sid);
    activeStoryIdsByAuthor.set(aid, list);
  }

  const seenByMeStoryIds = new Set<string>();
  if (currentUserId && allActiveStoryIds.length > 0) {
    const { data: myViews } = await supabase
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', currentUserId)
      .in('story_id', allActiveStoryIds);
    for (const mv of myViews || []) {
      seenByMeStoryIds.add(mv.story_id as string);
    }
  }

  const items = ids
    .map((vid) => {
      const viewer = map.get(vid);
      if (!viewer) return null;
      const viewerStoryIds = activeStoryIdsByAuthor.get(vid) || [];
      const hasActiveStory = viewerStoryIds.length > 0;
      const hasUnseenStory =
        hasActiveStory && viewerStoryIds.some((sid) => !seenByMeStoryIds.has(sid));
      return {
        viewer_id: vid,
        viewed_at: viewedAtMap.get(vid) || nowIso,
        viewer,
        hasLiked: likedSet.has(vid),
        hasActiveStory,
        hasUnseenStory,
      };
    })
    .filter((item): item is StoryViewerItem => item !== null);

  // Put likers gently near the top while keeping chronological recency inside groups
  items.sort((a, b) => {
    if (a.hasLiked !== b.hasLiked) return a.hasLiked ? -1 : 1;
    return b.viewed_at.localeCompare(a.viewed_at);
  });

  return items;
}

// ============================================================================
// ETKİNLİK & GÜVENLİ TASLAK BİLDİRİM/ENGELLEME
// ============================================================================

export async function fetchUserActivity(
  userId: string
): Promise<ActivityNotification[]> {
  const [followsRes, myPostsRes] = await Promise.all([
    supabase
      .from('follows')
      .select('follower_id, created_at')
      .eq('following_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase.from('posts').select('id').eq('author_id', userId).limit(50),
  ]);

  const myPostIds = (myPostsRes.data || []).map((p) => p.id as string);

  const [likesRes, commentsRes] =
    myPostIds.length > 0
      ? await Promise.all([
          supabase
            .from('likes')
            .select('user_id, post_id, created_at')
            .in('post_id', myPostIds)
            .neq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(25),
          supabase
            .from('comments')
            .select('id, author_id, post_id, body, created_at')
            .in('post_id', myPostIds)
            .neq('author_id', userId)
            .order('created_at', { ascending: false })
            .limit(25),
        ])
      : [{ data: [] }, { data: [] }];

  const actorIds = new Set<string>();
  for (const f of followsRes.data || []) actorIds.add(f.follower_id as string);
  for (const l of likesRes.data || []) actorIds.add(l.user_id as string);
  for (const c of commentsRes.data || []) actorIds.add(c.author_id as string);

  if (actorIds.size === 0) return [];

  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .in('id', Array.from(actorIds));

  const profileMap = new Map<string, ProfileSummary>();
  for (const p of profiles || []) {
    profileMap.set(p.id as string, toProfileSummary(p));
  }

  const items: ActivityNotification[] = [];

  for (const f of followsRes.data || []) {
    const actor = profileMap.get(f.follower_id as string);
    if (actor) {
      items.push({
        id: `follow-${f.follower_id}-${f.created_at}`,
        type: 'follow',
        created_at: f.created_at as string,
        actor,
      });
    }
  }

  for (const l of likesRes.data || []) {
    const actor = profileMap.get(l.user_id as string);
    if (actor) {
      items.push({
        id: `like-${l.post_id}-${l.user_id}`,
        type: 'like',
        created_at: l.created_at as string,
        actor,
        postId: l.post_id as string,
      });
    }
  }

  for (const c of commentsRes.data || []) {
    const actor = profileMap.get(c.author_id as string);
    if (actor) {
      items.push({
        id: `comment-${c.id}`,
        type: 'comment',
        created_at: c.created_at as string,
        actor,
        postId: c.post_id as string,
        commentPreview: (c.body as string).slice(0, 80),
      });
    }
  }

  items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return items.slice(0, 40);
}

const LOCAL_MUTES_KEY_PREFIX = 'reka_user_mutes_v1:';

function readLocalMutedIds(viewerId: string): string[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_MUTES_KEY_PREFIX}${viewerId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeLocalMutedIds(viewerId: string, ids: string[]): void {
  try {
    localStorage.setItem(
      `${LOCAL_MUTES_KEY_PREFIX}${viewerId}`,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // yoksay
  }
}

export async function fetchBlockedUserIds(viewerId: string): Promise<Set<string>> {
  const blocked = new Set<string>();
  const { data } = await supabase
    .from('user_blocks')
    .select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`);

  for (const row of data || []) {
    const blocker = row.blocker_id as string;
    const target = row.blocked_id as string;
    if (blocker === viewerId && target) blocked.add(target);
    if (target === viewerId && blocker) blocked.add(blocker);
  }
  return blocked;
}

export async function fetchMutedUserIds(viewerId: string): Promise<Set<string>> {
  const muted = new Set<string>(readLocalMutedIds(viewerId));
  try {
    const { data, error } = await supabase
      .from('user_mutes')
      .select('muted_id')
      .eq('muter_id', viewerId);
    if (!error && Array.isArray(data)) {
      const serverIds = data.map((r) => r.muted_id as string).filter(Boolean);
      for (const id of serverIds) muted.add(id);
      writeLocalMutedIds(viewerId, Array.from(muted));
    }
  } catch {
    // Migration 018 henüz uygulanmadıysa yerel sessize alma listesiyle devam et
  }
  return muted;
}

export async function fetchReportedPostIds(viewerId: string): Promise<Set<string>> {
  const reported = new Set<string>();
  const { data } = await supabase
    .from('content_reports')
    .select('target_post_id')
    .eq('reporter_id', viewerId)
    .not('target_post_id', 'is', null);
  for (const row of data || []) {
    if (row.target_post_id) reported.add(row.target_post_id as string);
  }
  return reported;
}

export async function muteUser(muterId: string, mutedId: string): Promise<void> {
  if (muterId === mutedId) return;
  const local = readLocalMutedIds(muterId);
  if (!local.includes(mutedId)) {
    writeLocalMutedIds(muterId, [mutedId, ...local]);
  }
  try {
    await supabase.from('user_mutes').upsert(
      { muter_id: muterId, muted_id: mutedId },
      { onConflict: 'muter_id,muted_id', ignoreDuplicates: true }
    );
  } catch {
    // Migration 018 henüz yoksa yerel sessize alma yine aktif kalır
  }
  invalidateScreenCache(`feed:${muterId}`);
  emitHomeFeedEvent({
    type: 'mute',
    viewerId: muterId,
    targetUserId: mutedId,
    at: Date.now(),
  });
}

export async function unmuteUser(muterId: string, mutedId: string): Promise<void> {
  const local = readLocalMutedIds(muterId).filter((id) => id !== mutedId);
  writeLocalMutedIds(muterId, local);
  try {
    await supabase
      .from('user_mutes')
      .delete()
      .eq('muter_id', muterId)
      .eq('muted_id', mutedId);
  } catch {
    // yoksay
  }
  invalidateScreenCache(`feed:${muterId}`);
  emitHomeFeedEvent({
    type: 'unmute',
    viewerId: muterId,
    targetUserId: mutedId,
    at: Date.now(),
  });
}

export async function submitDraftReport(params: {
  reporterId: string;
  targetPostId?: string;
  targetUserId?: string;
  reason: string;
}): Promise<void> {
  const { error } = await supabase.from('content_reports').insert({
    reporter_id: params.reporterId,
    target_post_id: params.targetPostId || null,
    target_user_id: params.targetUserId || null,
    reason: params.reason,
    status: 'draft',
  });

  if (error) {
    throw mapSocialError(error, 'Bildirim taslağı kaydedilemedi.');
  }

  if (params.targetPostId) {
    invalidateScreenCache(`feed:${params.reporterId}`);
    emitHomeFeedEvent({
      type: 'report_post',
      viewerId: params.reporterId,
      targetPostId: params.targetPostId,
      at: Date.now(),
    });
  }
}

export async function submitDraftBlock(params: {
  blockerId: string;
  blockedId: string;
}): Promise<void> {
  const { error } = await supabase.from('user_blocks').upsert(
    {
      blocker_id: params.blockerId,
      blocked_id: params.blockedId,
    },
    { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
  );

  if (error) {
    throw mapSocialError(error, 'Engelleme taslağı kaydedilemedi.');
  }

  invalidateScreenCache(`feed:${params.blockerId}`);
  emitHomeFeedEvent({
    type: 'block',
    viewerId: params.blockerId,
    targetUserId: params.blockedId,
    at: Date.now(),
  });
}
