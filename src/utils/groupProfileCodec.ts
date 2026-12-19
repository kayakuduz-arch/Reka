export interface GroupProfileMeta {
  avatarUrl: string | null;
  bio: string;
}

const META_PREFIX = 'reka_grp:';

/**
 * conversations.avatar_path sütununda hem grup fotoğrafı URL'sini hem de grup biyografisini
 * geriye dönük uyumlu şekilde saklar (ek DB sütunu gerektirmez).
 */
export function parseGroupProfileMeta(raw?: string | null): GroupProfileMeta {
  if (!raw || !raw.trim()) {
    return { avatarUrl: null, bio: '' };
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith(META_PREFIX)) {
    try {
      const parsed = JSON.parse(trimmed.slice(META_PREFIX.length)) as {
        avatarUrl?: string | null;
        bio?: string;
      };
      return {
        avatarUrl: typeof parsed.avatarUrl === 'string' && parsed.avatarUrl.trim() ? parsed.avatarUrl.trim() : null,
        bio: typeof parsed.bio === 'string' ? parsed.bio : '',
      };
    } catch {
      return { avatarUrl: null, bio: '' };
    }
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return { avatarUrl: trimmed, bio: '' };
  }
  return { avatarUrl: null, bio: '' };
}

export function encodeGroupProfileMeta(meta: {
  avatarUrl?: string | null;
  bio?: string;
}): string | null {
  const cleanAvatar = meta.avatarUrl && meta.avatarUrl.trim() ? meta.avatarUrl.trim() : null;
  const cleanBio = (meta.bio || '').trim().slice(0, 180);
  if (!cleanAvatar && !cleanBio) return null;
  return `${META_PREFIX}${JSON.stringify({ avatarUrl: cleanAvatar, bio: cleanBio })}`;
}
