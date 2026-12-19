import type {
  MusicAlbum,
  MusicArtist,
  MusicProviderId,
  MusicStreamResolution,
  MusicTrack,
} from '../types/sharedListening';

// ============================================================================
// REKA 1.5 LITE — SAĞLAYICIDAN BAĞIMSIZ MÜZİK ALTYAPISI (MusicProvider)
// ============================================================================
// Tek bir sağlayıcıya bağımlı değildir. İleride lisanslı bir müzik API'si
// (VITE_REKA_MUSIC_API_URL) veya kendi yasal müzik altyapımız eklendiğinde
// yalnızca ilgili MusicProvider adaptörü devreye girer.
// Ön izleme (30sn preview) URL'leri asla tam şarkı gibi işaretlenmez.
// ============================================================================

export interface MusicSearchOptions {
  limit?: number;
  kind?: 'all' | 'tracks' | 'artists' | 'albums';
}

export interface MusicSearchBundle {
  tracks: MusicTrack[];
  artists: MusicArtist[];
  albums: MusicAlbum[];
  error?: string;
}

export interface MusicProvider {
  readonly id: MusicProviderId;
  readonly displayName: string;
  readonly supportsFullLength: boolean;
  isAvailable(): boolean;
  searchTracks(query: string, opts?: MusicSearchOptions): Promise<MusicTrack[]>;
  searchArtists?(query: string, limit?: number): Promise<MusicArtist[]>;
  searchAlbums?(query: string, limit?: number): Promise<MusicAlbum[]>;
  getTrack(trackId: string): Promise<MusicTrack | null>;
  getStream(track: MusicTrack): Promise<MusicStreamResolution>;
  getAlbum(albumId: string): Promise<{ album: MusicAlbum; tracks: MusicTrack[] } | null>;
  getArtist(artistId: string): Promise<{ artist: MusicArtist; tracks: MusicTrack[] } | null>;
  getPlaylistTracks(playlistId: string): Promise<MusicTrack[]>;
}

const AUDIUS_DISCOVERY_HOSTS = [
  'https://api.audius.co',
  'https://discoveryprovider3.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider.audius.co',
];

let cachedAudiusHosts: { hosts: string[]; ts: number } | null = null;

async function resolveAudiusHosts(): Promise<string[]> {
  if (cachedAudiusHosts && Date.now() - cachedAudiusHosts.ts < 10 * 60_000) {
    return cachedAudiusHosts.hosts;
  }
  try {
    const res = await fetch('https://api.audius.co', { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      const dynamic = (json.data || [])
        .filter((u) => typeof u === 'string' && u.startsWith('https://'))
        .map((u) => u.replace(/\/+$/, ''));
      const merged = Array.from(new Set([...dynamic, ...AUDIUS_DISCOVERY_HOSTS]));
      cachedAudiusHosts = { hosts: merged, ts: Date.now() };
      return merged;
    }
  } catch {
    // fallback list
  }
  return AUDIUS_DISCOVERY_HOSTS;
}

async function resolveAudiusHost(): Promise<string> {
  const hosts = await resolveAudiusHosts();
  return hosts[0] || AUDIUS_DISCOVERY_HOSTS[0];
}

async function fetchAudiusJson<T>(pathAndQuery: string, timeoutMs = 4500): Promise<{ host: string; data: T } | null> {
  const hosts = await resolveAudiusHosts();
  const candidates = hosts.slice(0, 3);
  for (const host of candidates) {
    try {
      const res = await fetch(`${host}${pathAndQuery}`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as T;
      return { host, data };
    } catch {
      // try next mirror host
    }
  }
  return null;
}

function buildAudiusStreamUrls(rawId: string, preferredUrl?: string | null): string[] {
  const cleanId = rawId.replace(/^audius:/, '');
  const urls: string[] = [];
  if (preferredUrl) urls.push(preferredUrl);
  for (const host of AUDIUS_DISCOVERY_HOSTS) {
    const u = `${host}/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=REKA`;
    if (!urls.includes(u)) urls.push(u);
  }
  return urls;
}

function foldTurkishChars(input: string): string {
  return input
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'U')
    .replace(/ü/g, 'u')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/Ö/g, 'O')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'C')
    .replace(/ç/g, 'c');
}

function cleanMusicTextForQuery(input: string): string {
  return input
    .replace(/\((?:feat\.?|ft\.?|official[^)]*|lyrics[^)]*|remaster[^)]*|version[^)]*|radio edit|single|audio|video)\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[_/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeMusicText(input: string): string[] {
  const folded = foldTurkishChars(cleanMusicTextForQuery(input)).toLowerCase();
  const cleaned = folded.replace(/[^a-z0-9\s]/g, ' ');
  const stopWords = new Set(['feat', 'ft', 'official', 'video', 'audio', 'lyrics', 'hd', 'hq', 'remix', 'version', 'the', 'and', 've']);
  return cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

function scoreFullLengthCandidate(target: MusicTrack, candidate: MusicTrack): number {
  if (!candidate.streamUrl || !candidate.isFullLength) return -1;
  // Tam şarkı en az 60 saniye olmalı
  if ((candidate.durationMs || 0) < 60_000) return -1;

  const titleTokens = tokenizeMusicText(target.title);
  const artistTokens = tokenizeMusicText(target.artist);
  if (titleTokens.length === 0) return -1;

  const candCombined = `${candidate.title} ${candidate.artist}`;
  const candTokens = new Set(tokenizeMusicText(candCombined));
  const candTitleLower = foldTurkishChars(candidate.title).toLowerCase();
  const targetTitleLower = foldTurkishChars(cleanMusicTextForQuery(target.title)).toLowerCase();

  const titleMatches = titleTokens.filter((t) => candTokens.has(t)).length;
  const titleRatio = titleMatches / titleTokens.length;
  if (titleRatio < 0.6) return -1;

  const artistMatches = artistTokens.filter((t) => candTokens.has(t)).length;
  const artistRatio = artistTokens.length > 0 ? artistMatches / artistTokens.length : 0;

  // En azından sanatçıdan bir kelime eşleşmeli (veya çok kelimeli tam başlık eşleşmesi)
  if (artistTokens.length > 0 && artistMatches === 0 && !(titleTokens.length >= 3 && titleRatio === 1)) {
    return -1;
  }

  let score = titleRatio * 60 + artistRatio * 35;

  if (candTitleLower.includes(targetTitleLower) && targetTitleLower.length >= 4) {
    score += 12;
  }

  // Süre uyumu: hedefin tam süresi biliniyorsa yakın süreye bonus ver
  if (target.durationMs >= 75_000 && candidate.durationMs >= 60_000) {
    const diffSec = Math.abs(candidate.durationMs - target.durationMs) / 1000;
    if (diffSec <= 15) score += 16;
    else if (diffSec <= 40) score += 8;
    else if (diffSec > 180) score -= 12;
  }

  // Kullanıcı özellikle istemediyse sped up / slowed / nightcore / karaoke / cover versiyonlarına küçük ceza
  const wantsAltered = /sped|slowed|reverb|nightcore|karaoke|instrumental|8d|remix/i.test(
    `${target.title} ${target.artist}`
  );
  if (!wantsAltered && /sped\s*up|slowed|reverb|nightcore|karaoke|instrumental|8d\s*audio/i.test(candCombined)) {
    score -= 18;
  }

  return score;
}

// ----------------------------------------------------------------------------
// 1) REKA LİSANSLI / ÖZEL MÜZİK API SAĞLAYICISI (İlerideki lisanslı kaynak)
// ----------------------------------------------------------------------------
class RekaLicensedApiProvider implements MusicProvider {
  readonly id: MusicProviderId = 'reka_licensed';
  readonly displayName = 'Reka Lisanslı Müzik';
  readonly supportsFullLength = true;

  private getBaseUrl(): string {
    return ((import.meta.env.VITE_REKA_MUSIC_API_URL as string | undefined) || '').trim().replace(/\/+$/, '');
  }

  private getHeaders(): Record<string, string> {
    const key = ((import.meta.env.VITE_REKA_MUSIC_API_KEY as string | undefined) || '').trim();
    return key ? { Authorization: `Bearer ${key}` } : {};
  }

  isAvailable(): boolean {
    return Boolean(this.getBaseUrl());
  }

  async searchTracks(query: string, opts?: MusicSearchOptions): Promise<MusicTrack[]> {
    const base = this.getBaseUrl();
    if (!base || !query.trim()) return [];
    const limit = opts?.limit || 16;
    const res = await fetch(`${base}/tracks/search?q=${encodeURIComponent(query.trim())}&limit=${limit}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { tracks?: MusicTrack[] };
    return (data.tracks || []).map((t) => ({
      ...t,
      provider: 'reka_licensed',
      isFullLength: Boolean(t.streamUrl),
    }));
  }

  async getTrack(trackId: string): Promise<MusicTrack | null> {
    const base = this.getBaseUrl();
    if (!base) return null;
    const res = await fetch(`${base}/tracks/${encodeURIComponent(trackId)}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) return null;
    const t = (await res.json()) as MusicTrack;
    return { ...t, provider: 'reka_licensed', isFullLength: Boolean(t.streamUrl) };
  }

  async getStream(track: MusicTrack): Promise<MusicStreamResolution> {
    const base = this.getBaseUrl();
    if (track.streamUrl) {
      return {
        url: track.streamUrl,
        isFullLength: true,
        durationMs: track.durationMs,
        provider: 'reka_licensed',
        sourceLabel: 'Tam Parça (Lisanslı)',
      };
    }
    if (!base) {
      return {
        url: null,
        isFullLength: false,
        durationMs: track.durationMs,
        provider: 'reka_licensed',
        sourceLabel: 'Akış yapılandırılmadı',
        reasonIfUnavailable: 'Lisanslı akış sağlayıcısı tanımlı değil.',
      };
    }
    const res = await fetch(`${base}/tracks/${encodeURIComponent(track.id)}/stream`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      return {
        url: null,
        isFullLength: false,
        durationMs: track.durationMs,
        provider: 'reka_licensed',
        sourceLabel: 'Akış alınamadı',
      };
    }
    const json = (await res.json()) as { url?: string; durationMs?: number };
    return {
      url: json.url || null,
      isFullLength: Boolean(json.url),
      durationMs: json.durationMs || track.durationMs,
      provider: 'reka_licensed',
      sourceLabel: 'Tam Parça (Lisanslı)',
    };
  }

  async getAlbum(albumId: string): Promise<{ album: MusicAlbum; tracks: MusicTrack[] } | null> {
    const base = this.getBaseUrl();
    if (!base) return null;
    const res = await fetch(`${base}/albums/${encodeURIComponent(albumId)}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as { album: MusicAlbum; tracks: MusicTrack[] };
  }

  async getArtist(artistId: string): Promise<{ artist: MusicArtist; tracks: MusicTrack[] } | null> {
    const base = this.getBaseUrl();
    if (!base) return null;
    const res = await fetch(`${base}/artists/${encodeURIComponent(artistId)}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as { artist: MusicArtist; tracks: MusicTrack[] };
  }

  async getPlaylistTracks(playlistId: string): Promise<MusicTrack[]> {
    const base = this.getBaseUrl();
    if (!base) return [];
    const res = await fetch(`${base}/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { tracks?: MusicTrack[] };
    return json.tracks || [];
  }
}

// ----------------------------------------------------------------------------
// 2) AUDIUS AÇIK & YASAL TAM PARÇA SAĞLAYICISI (Baştan sona tam uzunlukta akış)
// ----------------------------------------------------------------------------
interface AudiusRawTrack {
  id: string;
  title?: string;
  duration?: number;
  is_streamable?: boolean;
  artwork?: { '480x480'?: string; '150x150'?: string; '1000x1000'?: string } | null;
  permalink?: string;
  genre?: string;
  user?: { id?: string; name?: string; handle?: string; profile_picture?: { '150x150'?: string; '480x480'?: string } | null };
}

class AudiusFullTrackProvider implements MusicProvider {
  readonly id: MusicProviderId = 'audius';
  readonly displayName = 'Audius (Tam Parça)';
  readonly supportsFullLength = true;

  isAvailable(): boolean {
    return true;
  }

  private mapTrack(raw: AudiusRawTrack, host: string): MusicTrack {
    const durMs = Math.max(10_000, Number(raw.duration || 180) * 1000);
    const streamUrl = `${host}/v1/tracks/${encodeURIComponent(raw.id)}/stream?app_name=REKA`;
    return {
      id: `audius:${raw.id}`,
      provider: 'audius',
      title: raw.title || 'İsimsiz Parça',
      artist: raw.user?.name || raw.user?.handle || 'Sanatçı',
      artistId: raw.user?.id ? `audius:${raw.user.id}` : null,
      album: raw.genre || 'Tekli',
      coverUrl: raw.artwork?.['480x480'] || raw.artwork?.['150x150'] || null,
      durationMs: durMs,
      streamUrl,
      previewUrl: null,
      isFullLength: true,
      externalUrl: raw.permalink ? `https://audius.co${raw.permalink}` : null,
    };
  }

  async searchTracks(query: string, opts?: MusicSearchOptions): Promise<MusicTrack[]> {
    const clean = query.trim();
    const limit = opts?.limit || 14;
    try {
      const endpoint = clean
        ? `/v1/tracks/search?query=${encodeURIComponent(clean)}&app_name=REKA&limit=${limit}`
        : `/v1/tracks/trending?app_name=REKA&limit=${limit}`;
      const res = await fetchAudiusJson<{ data?: AudiusRawTrack[] }>(endpoint, 5000);
      if (!res) return [];
      return (res.data.data || [])
        .filter((r) => Boolean(r.id) && r.is_streamable !== false && Number(r.duration || 0) >= 35)
        .slice(0, limit)
        .map((r) => this.mapTrack(r, res.host));
    } catch {
      return [];
    }
  }

  async searchArtists(query: string, limit = 6): Promise<MusicArtist[]> {
    const clean = query.trim();
    if (!clean) return [];
    try {
      const host = await resolveAudiusHost();
      const res = await fetch(
        `${host}/v1/users/search?query=${encodeURIComponent(clean)}&app_name=REKA&limit=${limit}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        data?: Array<{
          id: string;
          name?: string;
          handle?: string;
          track_count?: number;
          profile_picture?: { '150x150'?: string; '480x480'?: string } | null;
        }>;
      };
      return (json.data || []).slice(0, limit).map((u) => ({
        id: `audius:${u.id}`,
        name: u.name || u.handle || 'Sanatçı',
        provider: 'audius',
        avatarUrl: u.profile_picture?.['150x150'] || u.profile_picture?.['480x480'] || null,
        trackCount: u.track_count || 0,
      }));
    } catch {
      return [];
    }
  }

  async searchAlbums(query: string, limit = 6): Promise<MusicAlbum[]> {
    const clean = query.trim();
    if (!clean) return [];
    try {
      const host = await resolveAudiusHost();
      const res = await fetch(
        `${host}/v1/playlists/search?query=${encodeURIComponent(clean)}&type=album&app_name=REKA&limit=${limit}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        data?: Array<{
          id: string;
          playlist_name?: string;
          artwork?: { '480x480'?: string; '150x150'?: string } | null;
          track_count?: number;
          user?: { name?: string };
        }>;
      };
      return (json.data || []).slice(0, limit).map((al) => ({
        id: `audius:${al.id}`,
        title: al.playlist_name || 'Albüm',
        artistName: al.user?.name || 'Sanatçı',
        provider: 'audius',
        coverUrl: al.artwork?.['480x480'] || al.artwork?.['150x150'] || null,
        trackCount: al.track_count || 0,
      }));
    } catch {
      return [];
    }
  }

  async getTrack(trackId: string): Promise<MusicTrack | null> {
    const rawId = trackId.replace(/^audius:/, '');
    try {
      const host = await resolveAudiusHost();
      const res = await fetch(`${host}/v1/tracks/${encodeURIComponent(rawId)}?app_name=REKA`, {
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: AudiusRawTrack };
      return json.data ? this.mapTrack(json.data, host) : null;
    } catch {
      return null;
    }
  }

  async getStream(track: MusicTrack): Promise<MusicStreamResolution> {
    const rawId = track.id.replace(/^audius:/, '');
    const urls = buildAudiusStreamUrls(rawId, track.streamUrl);
    if (track.previewUrl && !urls.includes(track.previewUrl)) {
      urls.push(track.previewUrl);
    }
    return {
      url: urls[0] || null,
      fallbackUrls: urls.slice(1),
      isFullLength: true,
      durationMs: track.durationMs,
      provider: 'audius',
      sourceLabel: 'Tam Parça',
    };
  }

  async getAlbum(albumId: string): Promise<{ album: MusicAlbum; tracks: MusicTrack[] } | null> {
    const rawId = albumId.replace(/^audius:/, '');
    try {
      const host = await resolveAudiusHost();
      const [metaRes, trRes] = await Promise.all([
        fetch(`${host}/v1/playlists/${encodeURIComponent(rawId)}?app_name=REKA`, { signal: AbortSignal.timeout(4500) }),
        fetch(`${host}/v1/playlists/${encodeURIComponent(rawId)}/tracks?app_name=REKA`, { signal: AbortSignal.timeout(4500) }),
      ]);
      const metaJson = metaRes.ok ? ((await metaRes.json()) as { data?: Array<{ playlist_name?: string; artwork?: { '480x480'?: string }; user?: { name?: string } }> }) : null;
      const trJson = trRes.ok ? ((await trRes.json()) as { data?: AudiusRawTrack[] }) : null;
      const tracks = (trJson?.data || []).map((t) => this.mapTrack(t, host));
      const m = metaJson?.data?.[0];
      return {
        album: {
          id: `audius:${rawId}`,
          title: m?.playlist_name || 'Albüm',
          artistName: m?.user?.name || tracks[0]?.artist || 'Sanatçı',
          provider: 'audius',
          coverUrl: m?.artwork?.['480x480'] || tracks[0]?.coverUrl || null,
          trackCount: tracks.length,
        },
        tracks,
      };
    } catch {
      return null;
    }
  }

  async getArtist(artistId: string): Promise<{ artist: MusicArtist; tracks: MusicTrack[] } | null> {
    const rawId = artistId.replace(/^audius:/, '');
    try {
      const host = await resolveAudiusHost();
      const [uRes, tRes] = await Promise.all([
        fetch(`${host}/v1/users/${encodeURIComponent(rawId)}?app_name=REKA`, { signal: AbortSignal.timeout(4500) }),
        fetch(`${host}/v1/users/${encodeURIComponent(rawId)}/tracks?app_name=REKA&limit=20`, { signal: AbortSignal.timeout(4500) }),
      ]);
      const uJson = uRes.ok ? ((await uRes.json()) as { data?: { name?: string; handle?: string; profile_picture?: { '480x480'?: string } } }) : null;
      const tJson = tRes.ok ? ((await tRes.json()) as { data?: AudiusRawTrack[] }) : null;
      const tracks = (tJson?.data || []).map((t) => this.mapTrack(t, host));
      return {
        artist: {
          id: `audius:${rawId}`,
          name: uJson?.data?.name || uJson?.data?.handle || tracks[0]?.artist || 'Sanatçı',
          provider: 'audius',
          avatarUrl: uJson?.data?.profile_picture?.['480x480'] || null,
          trackCount: tracks.length,
        },
        tracks,
      };
    } catch {
      return null;
    }
  }

  async getPlaylistTracks(playlistId: string): Promise<MusicTrack[]> {
    const res = await this.getAlbum(playlistId);
    return res?.tracks || [];
  }
}

// ----------------------------------------------------------------------------
// 3) JAMENDO YASAL TAM PARÇA SAĞLAYICISI (İsteğe bağlı VITE_JAMENDO_CLIENT_ID)
// ----------------------------------------------------------------------------
class JamendoFullTrackProvider implements MusicProvider {
  readonly id: MusicProviderId = 'jamendo';
  readonly displayName = 'Jamendo (Tam Parça)';
  readonly supportsFullLength = true;

  private getClientId(): string {
    return ((import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined) || '').trim();
  }

  isAvailable(): boolean {
    return Boolean(this.getClientId());
  }

  async searchTracks(query: string, opts?: MusicSearchOptions): Promise<MusicTrack[]> {
    const cid = this.getClientId();
    if (!cid) return [];
    const limit = opts?.limit || 12;
    try {
      const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(cid)}&format=json&limit=${limit}&search=${encodeURIComponent(query.trim())}&audioformat=mp32`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        results?: Array<{
          id: string;
          name: string;
          artist_name: string;
          artist_id?: string;
          album_name?: string;
          album_id?: string;
          album_image?: string;
          duration?: number;
          audio?: string;
          shareurl?: string;
        }>;
      };
      return (json.results || [])
        .filter((r) => Boolean(r.audio))
        .map((r) => ({
          id: `jamendo:${r.id}`,
          provider: 'jamendo' as const,
          title: r.name,
          artist: r.artist_name,
          artistId: r.artist_id ? `jamendo:${r.artist_id}` : null,
          album: r.album_name || null,
          albumId: r.album_id ? `jamendo:${r.album_id}` : null,
          coverUrl: r.album_image || null,
          durationMs: Math.max(10_000, Number(r.duration || 180) * 1000),
          streamUrl: r.audio || null,
          previewUrl: null,
          isFullLength: true,
          externalUrl: r.shareurl || null,
        }));
    } catch {
      return [];
    }
  }

  async getTrack(trackId: string): Promise<MusicTrack | null> {
    const cid = this.getClientId();
    if (!cid) return null;
    const rawId = trackId.replace(/^jamendo:/, '');
    try {
      const res = await fetch(
        `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(cid)}&format=json&id=${encodeURIComponent(rawId)}&audioformat=mp32`
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { results?: Array<{ id: string; name: string; artist_name: string; album_name?: string; album_image?: string; duration?: number; audio?: string }> };
      const r = json.results?.[0];
      if (!r) return null;
      return {
        id: `jamendo:${r.id}`,
        provider: 'jamendo',
        title: r.name,
        artist: r.artist_name,
        album: r.album_name || null,
        coverUrl: r.album_image || null,
        durationMs: Math.max(10_000, Number(r.duration || 180) * 1000),
        streamUrl: r.audio || null,
        previewUrl: null,
        isFullLength: Boolean(r.audio),
      };
    } catch {
      return null;
    }
  }

  async getStream(track: MusicTrack): Promise<MusicStreamResolution> {
    return {
      url: track.streamUrl || null,
      isFullLength: Boolean(track.streamUrl),
      durationMs: track.durationMs,
      provider: 'jamendo',
      sourceLabel: 'Tam Parça',
    };
  }

  async getAlbum(): Promise<null> {
    return null;
  }

  async getArtist(): Promise<null> {
    return null;
  }

  async getPlaylistTracks(): Promise<MusicTrack[]> {
    return [];
  }
}

// ----------------------------------------------------------------------------
// 4) GENİŞ KATALOG METADATA SAĞLAYICISI (iTunes Arama — Preview açıkça ayrılır!)
// ----------------------------------------------------------------------------
class CatalogMetadataProvider implements MusicProvider {
  readonly id: MusicProviderId = 'catalog_preview';
  readonly displayName = 'Katalog (Ön İzleme)';
  readonly supportsFullLength = false;

  isAvailable(): boolean {
    return true;
  }

  async searchTracks(query: string, opts?: MusicSearchOptions): Promise<MusicTrack[]> {
    const clean = query.trim();
    if (!clean) return [];
    const limit = opts?.limit || 14;
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=music&entity=song&limit=${limit}&country=TR`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        results?: Array<{
          trackId?: number;
          trackName?: string;
          artistName?: string;
          artistId?: number;
          collectionName?: string;
          collectionId?: number;
          artworkUrl100?: string;
          previewUrl?: string;
          trackViewUrl?: string;
          trackTimeMillis?: number;
        }>;
      };
      return (json.results || [])
        .filter((r) => Boolean(r.trackName && r.artistName))
        .map((r) => ({
          id: `catalog:${r.trackId || `${r.artistName}-${r.trackName}`}`,
          provider: 'catalog_preview' as const,
          title: r.trackName || '',
          artist: r.artistName || '',
          artistId: r.artistId ? `catalog:${r.artistId}` : null,
          album: r.collectionName || null,
          albumId: r.collectionId ? `catalog:${r.collectionId}` : null,
          coverUrl: r.artworkUrl100 ? r.artworkUrl100.replace('100x100', '300x300') : null,
          durationMs: r.trackTimeMillis || 30_000,
          // ÖNEMLİ: Preview URL asla streamUrl / isFullLength:true olarak kaydedilmez!
          streamUrl: null,
          previewUrl: r.previewUrl || null,
          isFullLength: false,
          externalUrl: r.trackViewUrl || null,
        }));
    } catch {
      return [];
    }
  }

  async searchAlbums(query: string, limit = 6): Promise<MusicAlbum[]> {
    const clean = query.trim();
    if (!clean) return [];
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=music&entity=album&limit=${limit}&country=TR`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        results?: Array<{
          collectionId?: number;
          collectionName?: string;
          artistName?: string;
          artworkUrl100?: string;
          trackCount?: number;
          releaseDate?: string;
        }>;
      };
      return (json.results || [])
        .filter((r) => Boolean(r.collectionId && r.collectionName))
        .map((r) => ({
          id: `catalog:${r.collectionId}`,
          title: r.collectionName || 'Albüm',
          artistName: r.artistName || 'Sanatçı',
          provider: 'catalog_preview' as const,
          coverUrl: r.artworkUrl100 ? r.artworkUrl100.replace('100x100', '300x300') : null,
          trackCount: r.trackCount || 0,
          releaseYear: r.releaseDate ? r.releaseDate.slice(0, 4) : null,
        }));
    } catch {
      return [];
    }
  }

  async searchArtists(query: string, limit = 6): Promise<MusicArtist[]> {
    const clean = query.trim();
    if (!clean) return [];
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=music&entity=musicArtist&limit=${limit}&country=TR`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (!res.ok) return [];
      const json = (await res.json()) as {
        results?: Array<{ artistId?: number; artistName?: string; artistLinkUrl?: string }>;
      };
      return (json.results || [])
        .filter((r) => Boolean(r.artistId && r.artistName))
        .map((r) => ({
          id: `catalog:${r.artistId}`,
          name: r.artistName || 'Sanatçı',
          provider: 'catalog_preview' as const,
          externalUrl: r.artistLinkUrl || null,
        }));
    } catch {
      return [];
    }
  }

  async getTrack(trackId: string): Promise<MusicTrack | null> {
    const rawId = trackId.replace(/^catalog:/, '');
    try {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(rawId)}&country=TR`);
      if (!res.ok) return null;
      const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
      const r = json.results?.[0];
      if (!r || !r.trackName) return null;
      return {
        id: `catalog:${String(r.trackId)}`,
        provider: 'catalog_preview',
        title: String(r.trackName),
        artist: String(r.artistName || ''),
        album: (r.collectionName as string) || null,
        coverUrl: typeof r.artworkUrl100 === 'string' ? r.artworkUrl100.replace('100x100', '300x300') : null,
        durationMs: Number(r.trackTimeMillis || 30_000),
        streamUrl: null,
        previewUrl: (r.previewUrl as string) || null,
        isFullLength: false,
        externalUrl: (r.trackViewUrl as string) || null,
      };
    } catch {
      return null;
    }
  }

  async getStream(track: MusicTrack): Promise<MusicStreamResolution> {
    // Önizleme URL'sini asla tam parça gibi işaretleme!
    return {
      url: track.previewUrl || null,
      isFullLength: false,
      durationMs: 30_000,
      provider: 'catalog_preview',
      sourceLabel: 'Ön İzleme (Tam lisanslı akış bekleniyor)',
      reasonIfUnavailable: track.previewUrl
        ? undefined
        : 'Bu parça için henüz lisanslı tam akış kaynağı bulunmuyor.',
    };
  }

  async getAlbum(albumId: string): Promise<{ album: MusicAlbum; tracks: MusicTrack[] } | null> {
    const rawId = albumId.replace(/^catalog:/, '');
    try {
      const res = await fetch(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(rawId)}&entity=song&country=TR`
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
      const rows = json.results || [];
      const head = rows.find((r) => r.wrapperType === 'collection');
      const tracks: MusicTrack[] = rows
        .filter((r) => r.wrapperType === 'track' && r.trackName)
        .map((r) => ({
          id: `catalog:${String(r.trackId)}`,
          provider: 'catalog_preview',
          title: String(r.trackName),
          artist: String(r.artistName || ''),
          album: (r.collectionName as string) || null,
          coverUrl: typeof r.artworkUrl100 === 'string' ? r.artworkUrl100.replace('100x100', '300x300') : null,
          durationMs: Number(r.trackTimeMillis || 30_000),
          streamUrl: null,
          previewUrl: (r.previewUrl as string) || null,
          isFullLength: false,
          externalUrl: (r.trackViewUrl as string) || null,
        }));
      return {
        album: {
          id: `catalog:${rawId}`,
          title: String(head?.collectionName || tracks[0]?.album || 'Albüm'),
          artistName: String(head?.artistName || tracks[0]?.artist || 'Sanatçı'),
          provider: 'catalog_preview',
          coverUrl:
            typeof head?.artworkUrl100 === 'string'
              ? head.artworkUrl100.replace('100x100', '300x300')
              : tracks[0]?.coverUrl || null,
          trackCount: tracks.length,
        },
        tracks,
      };
    } catch {
      return null;
    }
  }

  async getArtist(artistId: string): Promise<{ artist: MusicArtist; tracks: MusicTrack[] } | null> {
    const rawId = artistId.replace(/^catalog:/, '');
    try {
      const res = await fetch(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(rawId)}&entity=song&limit=18&country=TR`
      );
      if (!res.ok) return null;
      const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
      const rows = json.results || [];
      const head = rows.find((r) => r.wrapperType === 'artist');
      const tracks: MusicTrack[] = rows
        .filter((r) => r.wrapperType === 'track' && r.trackName)
        .map((r) => ({
          id: `catalog:${String(r.trackId)}`,
          provider: 'catalog_preview',
          title: String(r.trackName),
          artist: String(r.artistName || ''),
          album: (r.collectionName as string) || null,
          coverUrl: typeof r.artworkUrl100 === 'string' ? r.artworkUrl100.replace('100x100', '300x300') : null,
          durationMs: Number(r.trackTimeMillis || 30_000),
          streamUrl: null,
          previewUrl: (r.previewUrl as string) || null,
          isFullLength: false,
          externalUrl: (r.trackViewUrl as string) || null,
        }));
      return {
        artist: {
          id: `catalog:${rawId}`,
          name: String(head?.artistName || tracks[0]?.artist || 'Sanatçı'),
          provider: 'catalog_preview',
          trackCount: tracks.length,
        },
        tracks,
      };
    } catch {
      return null;
    }
  }

  async getPlaylistTracks(): Promise<MusicTrack[]> {
    return [];
  }
}

// ============================================================================
// BİRLEŞİK SAĞLAYICI KAYDI & ÖNBELLEKLİ ARAMA CEPHE KATMANI
// ============================================================================

const rekaLicensedProvider = new RekaLicensedApiProvider();
const audiusProvider = new AudiusFullTrackProvider();
const jamendoProvider = new JamendoFullTrackProvider();
const catalogProvider = new CatalogMetadataProvider();

const PROVIDERS_BY_ID: Record<MusicProviderId, MusicProvider> = {
  reka_licensed: rekaLicensedProvider,
  audius: audiusProvider,
  jamendo: jamendoProvider,
  catalog_preview: catalogProvider,
};

export function getMusicProvider(providerId: MusicProviderId): MusicProvider {
  return PROVIDERS_BY_ID[providerId] || audiusProvider;
}

const searchBundleCache = new Map<string, { data: MusicSearchBundle; ts: number }>();
const fullLengthUpgradeCache = new Map<string, { track: MusicTrack; ts: number }>();

function mergeUpgradedTrack(original: MusicTrack, fullMatch: MusicTrack): MusicTrack {
  return {
    ...original,
    provider: fullMatch.provider,
    streamUrl: fullMatch.streamUrl,
    isFullLength: true,
    durationMs: fullMatch.durationMs || original.durationMs,
    // HD kapak ve temiz başlık/sanatçı bilgisini koru; yedek olarak previewUrl de dursun
    coverUrl: original.coverUrl || fullMatch.coverUrl || null,
    previewUrl: original.previewUrl || fullMatch.previewUrl || null,
    externalUrl: original.externalUrl || fullMatch.externalUrl || null,
  };
}

/**
 * Ön izleme (30 sn) olan bir şarkı için lisanslı/açık tam parça sağlayıcılarında
 * (Reka Lisanslı API, Jamendo, Audius) otomatik olarak tam uzunlukta sürümü arar.
 * Bulursa temiz kapak/meta bilgisini koruyarak tam parça akışıyla yükseltir.
 */
export async function upgradeTrackToFullLengthIfAvailable(
  track: MusicTrack
): Promise<MusicTrack> {
  if (track.isFullLength && track.streamUrl) {
    return track;
  }

  const cacheKey = `${track.id}::${foldTurkishChars(`${track.artist} ${track.title}`).toLowerCase()}`;
  const cached = fullLengthUpgradeCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 15 * 60_000) {
    return cached.track;
  }

  const cleanArtist = cleanMusicTextForQuery(track.artist);
  const cleanTitle = cleanMusicTextForQuery(track.title);
  const primaryQuery = `${cleanArtist} ${cleanTitle}`.trim();
  const asciiQuery = foldTurkishChars(primaryQuery).trim();
  const titleOnlyQuery = cleanTitle.length >= 4 ? cleanTitle : '';

  const searchQueries = Array.from(
    new Set([primaryQuery, asciiQuery, titleOnlyQuery].filter((q) => q.length >= 2))
  );

  const candidates: MusicTrack[] = [];
  const promises: Array<Promise<MusicTrack[]>> = [];

  if (rekaLicensedProvider.isAvailable()) {
    promises.push(rekaLicensedProvider.searchTracks(primaryQuery, { limit: 8 }).catch(() => []));
  }
  if (jamendoProvider.isAvailable()) {
    promises.push(jamendoProvider.searchTracks(primaryQuery, { limit: 8 }).catch(() => []));
  }
  // Audius araması: hem orijinal hem ASCII/Türkçe düzeltilmiş sorguyla paralel ara
  for (const q of searchQueries.slice(0, 2)) {
    promises.push(audiusProvider.searchTracks(q, { limit: 12 }).catch(() => []));
  }

  const batches = await Promise.all(promises);
  for (const list of batches) {
    candidates.push(...list);
  }

  // İlk turda eşleşme yoksa sadece şarkı adıyla son bir hızlı deneme yap
  let best: MusicTrack | null = null;
  let bestScore = 52;
  for (const cand of candidates) {
    const sc = scoreFullLengthCandidate(track, cand);
    if (sc > bestScore) {
      bestScore = sc;
      best = cand;
    }
  }

  if (!best && searchQueries[2]) {
    const extra = await audiusProvider.searchTracks(searchQueries[2], { limit: 12 }).catch(() => []);
    for (const cand of extra) {
      const sc = scoreFullLengthCandidate(track, cand);
      if (sc > bestScore) {
        bestScore = sc;
        best = cand;
      }
    }
  }

  const finalTrack = best ? mergeUpgradedTrack(track, best) : track;
  fullLengthUpgradeCache.set(cacheKey, { track: finalTrack, ts: Date.now() });
  return finalTrack;
}

export async function searchAllMusic(
  query: string,
  opts?: MusicSearchOptions
): Promise<MusicSearchBundle> {
  const clean = query.trim();
  const key = `${clean.toLowerCase()}::${opts?.kind || 'all'}`;
  const cached = searchBundleCache.get(key);
  if (cached && Date.now() - cached.ts < 3 * 60_000) {
    return cached.data;
  }

  try {
    const activeFullProviders = [rekaLicensedProvider, audiusProvider, jamendoProvider].filter((p) =>
      p.isAvailable()
    );

    const trackPromises = activeFullProviders.map((p) =>
      p.searchTracks(clean, { limit: clean ? 14 : 18 }).catch(() => [] as MusicTrack[])
    );

    // Türkçe karakter varsa Audius'ta ASCII karşılığıyla da paralel ara (daha fazla tam parça eşleşmesi!)
    const asciiClean = foldTurkishChars(clean);
    if (clean.length >= 2 && asciiClean.toLowerCase() !== clean.toLowerCase()) {
      trackPromises.push(audiusProvider.searchTracks(asciiClean, { limit: 12 }).catch(() => []));
    }

    // Kullanıcı bir kelime arıyorsa geniş katalog sonuçlarını da paralel getir
    const catalogPromise =
      clean.length >= 2
        ? catalogProvider.searchTracks(clean, { limit: 12 }).catch(() => [] as MusicTrack[])
        : Promise.resolve([] as MusicTrack[]);

    const [fullArrays, catalogTracks, audiusArtists, catArtists, audiusAlbums, catAlbums] =
      await Promise.all([
        Promise.all(trackPromises),
        catalogPromise,
        clean.length >= 2 ? audiusProvider.searchArtists(clean, 5).catch(() => []) : Promise.resolve([]),
        clean.length >= 2 ? catalogProvider.searchArtists(clean, 5).catch(() => []) : Promise.resolve([]),
        clean.length >= 2 ? audiusProvider.searchAlbums(clean, 5).catch(() => []) : Promise.resolve([]),
        clean.length >= 2 ? catalogProvider.searchAlbums(clean, 5).catch(() => []) : Promise.resolve([]),
      ]);

    const fullPool: MusicTrack[] = [];
    const seenFull = new Set<string>();
    for (const list of fullArrays) {
      for (const tr of list) {
        const dedupe = `${tr.provider}:${tr.id}`;
        if (seenFull.has(dedupe)) continue;
        seenFull.add(dedupe);
        fullPool.push(tr);
      }
    }

    // Katalog (ön izleme) sonuçlarını aynı aramadan dönen tam parçalarla otomatik eşleştirip yükselt!
    const usedFullIds = new Set<string>();
    const upgradedCatalog: MusicTrack[] = catalogTracks.map((cat) => {
      let best: MusicTrack | null = null;
      let bestScore = 54;
      for (const cand of fullPool) {
        const sc = scoreFullLengthCandidate(cat, cand);
        if (sc > bestScore) {
          bestScore = sc;
          best = cand;
        }
      }
      if (best) {
        usedFullIds.add(`${best.provider}:${best.id}`);
        const merged = mergeUpgradedTrack(cat, best);
        const cacheKey = `${cat.id}::${foldTurkishChars(`${cat.artist} ${cat.title}`).toLowerCase()}`;
        fullLengthUpgradeCache.set(cacheKey, { track: merged, ts: Date.now() });
        return merged;
      }
      return cat;
    });

    const tracks: MusicTrack[] = [];
    const seen = new Set<string>();

    // Önce otomatik yükseltilmiş temiz katalog tam parçaları, sonra kalan tüm tam parçalar, en son eşleşmemiş ön izlemeler
    for (const tr of [
      ...upgradedCatalog.filter((t) => t.isFullLength),
      ...fullPool.filter((t) => !usedFullIds.has(`${t.provider}:${t.id}`)),
      ...upgradedCatalog.filter((t) => !t.isFullLength),
    ]) {
      const dedupe = `${tr.provider}:${tr.id}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      tracks.push(tr);
    }

    const data: MusicSearchBundle = {
      tracks,
      artists: [...audiusArtists, ...catArtists].slice(0, 10),
      albums: [...audiusAlbums, ...catAlbums].slice(0, 10),
    };
    searchBundleCache.set(key, { data, ts: Date.now() });
    return data;
  } catch {
    return {
      tracks: [],
      artists: [],
      albums: [],
      error: 'Müzik kataloğuna ulaşılamadı. İnternet bağlantını kontrol et.',
    };
  }
}

export async function resolveTrackStream(track: MusicTrack): Promise<MusicStreamResolution> {
  // Zaten tam parça streamUrl'si varsa direkt çöz (mirror yedekleriyle)
  if (track.isFullLength && track.streamUrl) {
    if (track.provider === 'audius') {
      const streamMatch = track.streamUrl.match(/\/v1\/tracks\/([^/?]+)\/stream/);
      const rawId = streamMatch ? decodeURIComponent(streamMatch[1]) : track.id.replace(/^audius:/, '');
      const urls = buildAudiusStreamUrls(rawId, track.streamUrl);
      if (track.previewUrl && !urls.includes(track.previewUrl)) {
        urls.push(track.previewUrl);
      }
      return {
        url: urls[0],
        fallbackUrls: urls.slice(1),
        isFullLength: true,
        durationMs: track.durationMs,
        provider: 'audius',
        sourceLabel: 'Tam Parça',
      };
    }
    const provider = getMusicProvider(track.provider);
    const res = await provider.getStream(track);
    if (res.url) return res;
  }

  // Ön izleme ise önce tam uzunlukta sürümünü otomatik ara ve yükselt!
  const upgraded = await upgradeTrackToFullLengthIfAvailable(track);
  if (upgraded.isFullLength && upgraded.streamUrl) {
    const streamMatch = upgraded.streamUrl.match(/\/v1\/tracks\/([^/?]+)\/stream/);
    const urls =
      upgraded.provider === 'audius' && streamMatch
        ? buildAudiusStreamUrls(decodeURIComponent(streamMatch[1]), upgraded.streamUrl)
        : [upgraded.streamUrl];
    if (track.previewUrl && !urls.includes(track.previewUrl)) {
      urls.push(track.previewUrl);
    }
    return {
      url: urls[0],
      fallbackUrls: urls.slice(1),
      isFullLength: true,
      durationMs: upgraded.durationMs || track.durationMs,
      provider: upgraded.provider,
      sourceLabel: 'Tam Parça (Otomatik Bulundu)',
    };
  }

  // Açık tam parça bulunamadıysa en azından ön izleme akışını sorunsuz oynat
  const fallbackProvider = getMusicProvider(track.provider);
  const res = await fallbackProvider.getStream(track);
  return {
    ...res,
    sourceLabel: res.url ? 'Ön İzleme (30 sn)' : res.sourceLabel,
  };
}

export async function fetchAlbumDetails(
  album: MusicAlbum
): Promise<{ album: MusicAlbum; tracks: MusicTrack[] } | null> {
  const provider = getMusicProvider(album.provider);
  return provider.getAlbum(album.id);
}

export async function fetchArtistDetails(
  artist: MusicArtist
): Promise<{ artist: MusicArtist; tracks: MusicTrack[] } | null> {
  const provider = getMusicProvider(artist.provider);
  return provider.getArtist(artist.id);
}

export function formatMusicTimeMs(ms?: number | null): string {
  const safeSec = Math.max(0, Math.floor((ms || 0) / 1000));
  const min = Math.floor(safeSec / 60);
  const sec = safeSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}
