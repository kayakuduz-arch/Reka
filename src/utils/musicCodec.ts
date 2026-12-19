import type { NoteMusicTrack } from '../types/messaging';

const MUSIC_PREFIX = 'REKA_MUSIC::';
const SAVED_MUSIC_KEY = 'reka_saved_music_tracks_v1';

interface EncodedMusicPayload {
  id?: string;
  t: string;
  a: string;
  p?: string | null;
  c?: string;
  u?: string;
  d?: number;
}

export function encodeMusicLabel(track: NoteMusicTrack): string {
  if (!track.previewUrl && !track.coverUrl) {
    return `${track.artist} · ${track.title}`.trim();
  }
  const payload: EncodedMusicPayload = {
    id: track.id,
    t: track.title,
    a: track.artist,
    p: track.previewUrl || null,
    c: track.coverUrl,
    u: track.externalUrl,
    d: track.durationMs,
  };
  return `${MUSIC_PREFIX}${JSON.stringify(payload)}`;
}

export function decodeMusicLabel(raw?: string | null): {
  displayText: string;
  track: NoteMusicTrack | null;
} {
  if (!raw || !raw.trim()) {
    return { displayText: '', track: null };
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith(MUSIC_PREFIX)) {
    try {
      const parsed = JSON.parse(trimmed.slice(MUSIC_PREFIX.length)) as EncodedMusicPayload;
      if (parsed && parsed.t) {
        const track: NoteMusicTrack = {
          id: parsed.id || `${parsed.a || ''}-${parsed.t}`,
          title: parsed.t,
          artist: parsed.a || '',
          previewUrl: parsed.p || null,
          coverUrl: parsed.c,
          externalUrl: parsed.u,
          durationMs: parsed.d,
        };
        return {
          displayText: parsed.a ? `${parsed.a} · ${parsed.t}` : parsed.t,
          track,
        };
      }
    } catch {
      // Fallback to raw label
    }
  }
  return { displayText: trimmed, track: null };
}

export function formatTrackDuration(ms?: number): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '0:30';
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getSavedMusicTracks(userId?: string | null): NoteMusicTrack[] {
  const key = userId ? `${SAVED_MUSIC_KEY}_${userId}` : SAVED_MUSIC_KEY;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NoteMusicTrack[]) : [];
  } catch {
    return [];
  }
}

export function toggleSavedMusicTrack(
  userId: string | null | undefined,
  track: NoteMusicTrack
): NoteMusicTrack[] {
  const key = userId ? `${SAVED_MUSIC_KEY}_${userId}` : SAVED_MUSIC_KEY;
  const curr = getSavedMusicTracks(userId);
  const exists = curr.some((t) => t.id === track.id);
  const next = exists ? curr.filter((t) => t.id !== track.id) : [track, ...curr].slice(0, 60);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

// ============================================================================
// PROFİL TEMA ŞARKISI & BANNER KODLAMA / AYRIŞTIRMA (019/020 öncesi de çalışır)
// ============================================================================

const EMBEDDED_THEME_DELIMITER = '\n__REKA_THEME__::';
const EMBEDDED_META_DELIMITER = '\n__REKA_META__::';

interface EmbeddedProfileMeta {
  s?: string; // encoded theme_song
  b?: string; // banner_path
  af?: string; // avatar_frame
  bf?: string; // banner_frame
}

export function extractProfileWebsiteAndThemeSong(
  rawWebsite?: string | null,
  rawThemeSong?: string | null,
  rawBannerPath?: string | null
): {
  website: string;
  themeSongEncoded: string;
  themeSongTrack: NoteMusicTrack | null;
  bannerPath: string | null;
  avatarFrameId: string | null;
  bannerFrameId: string | null;
} {
  const safeWebsite = rawWebsite || '';
  let cleanWebsite = safeWebsite.trim();
  let embeddedSong = '';
  let embeddedBanner = '';
  let avatarFrameId: string | null = null;
  let bannerFrameId: string | null = null;

  const metaIdx = safeWebsite.indexOf(EMBEDDED_META_DELIMITER);
  if (metaIdx >= 0) {
    cleanWebsite = safeWebsite.slice(0, metaIdx).trim();
    try {
      const parsed = JSON.parse(
        safeWebsite.slice(metaIdx + EMBEDDED_META_DELIMITER.length).trim()
      ) as EmbeddedProfileMeta;
      embeddedSong = (parsed.s || '').trim();
      embeddedBanner = (parsed.b || '').trim();
      avatarFrameId = (parsed.af || '').trim() || null;
      bannerFrameId = (parsed.bf || '').trim() || null;
    } catch {
      // yoksay
    }
  } else {
    const legacyIdx = safeWebsite.indexOf(EMBEDDED_THEME_DELIMITER);
    if (legacyIdx >= 0) {
      cleanWebsite = safeWebsite.slice(0, legacyIdx).trim();
      embeddedSong = safeWebsite.slice(legacyIdx + EMBEDDED_THEME_DELIMITER.length).trim();
    }
  }

  const themeSongEncoded = (rawThemeSong || '').trim() || embeddedSong;
  const bannerPath = (rawBannerPath || '').trim() || embeddedBanner || null;
  const decoded = decodeMusicLabel(themeSongEncoded);
  return {
    website: cleanWebsite,
    themeSongEncoded,
    themeSongTrack: decoded.track,
    bannerPath,
    avatarFrameId,
    bannerFrameId,
  };
}

export function packWebsiteWithFallbackThemeSong(
  cleanWebsite: string,
  encodedThemeSong: string,
  bannerPath?: string | null,
  frames?: { avatarFrameId?: string | null; bannerFrameId?: string | null }
): string {
  const base = cleanWebsite.trim();
  const song = encodedThemeSong.trim();
  const banner = (bannerPath || '').trim();
  const af = (frames?.avatarFrameId || '').trim();
  const bf = (frames?.bannerFrameId || '').trim();
  if (!song && !banner && !af && !bf) return base;
  const meta: EmbeddedProfileMeta = {};
  if (song) meta.s = song;
  if (banner) meta.b = banner;
  if (af) meta.af = af;
  if (bf) meta.bf = bf;
  return `${base}${EMBEDDED_META_DELIMITER}${JSON.stringify(meta)}`;
}
