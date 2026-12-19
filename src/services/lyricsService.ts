export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface SyncedLyricsResult {
  lines: LyricLine[];
  isSynced: boolean;
  source: 'lrclib' | 'none';
  trackName: string;
  artistName: string;
  lrcDurationMs: number | null;
}

export interface LyricsTrackQuery {
  id?: string;
  title: string;
  artist: string;
  durationMs?: number;
}

const LYRICS_PREF_PREFIX = 'reka_dm_lyrics_enabled_v1:';
const LYRICS_PREF_EVENT = 'reka-chat-lyrics-pref-changed';

export function getChatLyricsEnabled(conversationId: string | undefined | null): boolean {
  if (!conversationId) return false;
  try {
    return window.localStorage.getItem(`${LYRICS_PREF_PREFIX}${conversationId}`) === '1';
  } catch {
    return false;
  }
}

export function setChatLyricsEnabled(conversationId: string, enabled: boolean): void {
  if (!conversationId) return;
  try {
    window.localStorage.setItem(`${LYRICS_PREF_PREFIX}${conversationId}`, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(
    new CustomEvent(LYRICS_PREF_EVENT, {
      detail: { conversationId, enabled },
    })
  );
}

export function subscribeChatLyricsEnabled(
  conversationId: string | undefined | null,
  onChange: (enabled: boolean) => void
): () => void {
  if (!conversationId) return () => {};
  const onCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<{ conversationId: string; enabled: boolean }>).detail;
    if (detail?.conversationId === conversationId) {
      onChange(Boolean(detail.enabled));
    }
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === `${LYRICS_PREF_PREFIX}${conversationId}`) {
      onChange(ev.newValue === '1');
    }
  };
  window.addEventListener(LYRICS_PREF_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LYRICS_PREF_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const lyricsCache = new Map<string, SyncedLyricsResult>();
const inFlightCache = new Map<string, Promise<SyncedLyricsResult>>();

function foldTurkishAscii(value: string): string {
  return value
    .replace(/[çÇ]/g, 'c')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o')
    .replace(/[şŞ]/g, 's')
    .replace(/[üÜ]/g, 'u');
}

function cleanTrackTitle(raw: string): string {
  return raw
    .replace(
      /\((?:official|lyric|audio|music\s*video|video|hd|4k|live|remaster(?:ed)?|slowed|sped\s*up|acoustic|radio\s*edit|feat\.?[^)]*|ft\.?[^)]*)[^)]*\)/gi,
      ''
    )
    .replace(
      /\[(?:official|lyric|audio|music\s*video|video|hd|4k|live|remaster(?:ed)?|slowed|sped\s*up|feat\.?[^\]]*|ft\.?[^\]]*)[^\]]*\]/gi,
      ''
    )
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .replace(/\s*[-–—|]\s*(?:official\s*video|official\s*audio|lyrics?|topic|single|ep).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtistName(raw: string): string {
  return raw
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring|x|&)\s+.+$/i, '')
    .replace(/\s*,\s*.+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTrackAndArtist(query: LyricsTrackQuery): {
  title: string;
  artist: string;
  rawLower: string;
} {
  let title = (query.title || '').trim();
  let artist = (query.artist || '').trim();
  const rawLower = `${title} ${artist}`.toLowerCase();

  // Audius / SoundCloud parçalarında sık görülen "Sanatçı - Şarkı Adı" biçimini ayır
  const dashMatch = title.match(/^([^-–—]{2,42})\s*[-–—]\s*(.{2,})$/);
  if (dashMatch) {
    const left = dashMatch[1].trim();
    const right = dashMatch[2].trim();
    const artistLower = artist.toLowerCase();
    const leftLower = left.toLowerCase();
    if (!artist || !leftLower.includes(artistLower)) {
      artist = left;
      title = right;
    } else {
      title = right;
    }
  }

  return {
    title: cleanTrackTitle(title) || title,
    artist: cleanArtistName(artist) || artist,
    rawLower,
  };
}

/**
 * LRC zaman damgalı şarkı sözü ayrıştırıcı:
 * - `[offset:+/-ms]` başlık etiketini destekler (kayma hatasını ortadan kaldırır!)
 * - Çoklu zaman damgası `[00:12.34][01:02.10]Nakarat` destekler
 * - `[mm:ss.xx]`, `[mm:ss.xxx]` ve `[mm:ss]` biçimlerini destekler
 */
export function parseLrcSyncedLyrics(lrc: string): LyricLine[] {
  if (!lrc || !lrc.trim()) return [];
  const lines: LyricLine[] = [];
  const rawLines = lrc.split(/\r?\n/);

  // [offset:500] veya [offset:-1200] genel zaman kaydırmasını oku
  let offsetMs = 0;
  for (const rawLine of rawLines) {
    const om = rawLine.match(/^\s*\[offset\s*:\s*([+-]?\d+)\s*\]/i);
    if (om) {
      offsetMs = Number(om[1]) || 0;
      break;
    }
  }

  for (const rawLine of rawLines) {
    const timestampMatches = [...rawLine.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (timestampMatches.length === 0) continue;

    const text = rawLine
      .replace(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g, '')
      .replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, '')
      .trim();

    if (!text) continue;

    for (const m of timestampMatches) {
      const mins = Number(m[1]) || 0;
      const secs = Number(m[2]) || 0;
      const fracRaw = m[3] || '0';
      const ms =
        fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
            ? Number(fracRaw) * 10
            : Number(fracRaw.slice(0, 3));
      // LRC standardında pozitif offset sözleri erkene (timestamp'i öne), negatif geçe alır
      const timeMs = Math.max(0, mins * 60_000 + secs * 1000 + ms - offsetMs);
      if (Number.isFinite(timeMs) && timeMs >= 0) {
        lines.push({ timeMs, text });
      }
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);

  const deduped: LyricLine[] = [];
  for (const line of lines) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.timeMs - line.timeMs) < 100 && prev.text === line.text) {
      continue;
    }
    deduped.push(line);
  }
  return deduped;
}

function buildTimedPlainLyrics(plain: string, durationMs?: number): LyricLine[] {
  const rawLines = plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l));

  if (rawLines.length === 0) return [];
  const totalMs = durationMs && durationMs > 45_000 ? durationMs : 190_000;
  const startMs = Math.min(10_000, Math.round(totalMs * 0.06));
  const usableMs = Math.max(20_000, totalMs - startMs - Math.round(totalMs * 0.09));
  const stepMs = usableMs / Math.max(1, rawLines.length);

  return rawLines.map((text, idx) => ({
    timeMs: Math.round(startMs + idx * stepMs),
    text,
  }));
}

const ALT_VERSION_WORDS = [
  'live',
  'concert',
  'remix',
  'sped up',
  'slowed',
  'reverb',
  'nightcore',
  'karaoke',
  'instrumental',
  'acoustic',
  'cover',
  '8d',
];

function scoreLrcCandidate(
  rec: LrcLibRecord,
  targetTitle: string,
  targetArtist: string,
  rawQueryLower: string,
  fullDurationSec?: number
): number {
  if (rec.instrumental) return -1000;
  const hasSynced = Boolean(rec.syncedLyrics && rec.syncedLyrics.trim().length > 20);
  const hasPlain = Boolean(rec.plainLyrics && rec.plainLyrics.trim().length > 20);
  if (!hasSynced && !hasPlain) return -1000;

  let score = hasSynced ? 150 : 30;

  const recTitleRaw = (rec.trackName || '').toLowerCase();
  const recAlbumRaw = (rec.albumName || '').toLowerCase();
  const recTitle = foldTurkishAscii(cleanTrackTitle(rec.trackName || '').toLowerCase());
  const recArtist = foldTurkishAscii(cleanArtistName(rec.artistName || '').toLowerCase());
  const tTitle = foldTurkishAscii(targetTitle.toLowerCase());
  const tArtist = foldTurkishAscii(targetArtist.toLowerCase());

  if (tTitle && recTitle === tTitle) score += 60;
  else if (tTitle && (recTitle.includes(tTitle) || tTitle.includes(recTitle))) score += 26;
  else if (tTitle) score -= 30;

  if (tArtist && recArtist === tArtist) score += 55;
  else if (tArtist && (recArtist.includes(tArtist) || tArtist.includes(recArtist))) score += 24;
  else if (tArtist) score -= 25;

  // Çalan parça orijinal stüdyo kaydıysa Live / Remix / Sped Up sürümleri ağır cezalandır!
  for (const kw of ALT_VERSION_WORDS) {
    const inCandidate = recTitleRaw.includes(kw) || recAlbumRaw.includes(kw);
    const inQuery = rawQueryLower.includes(kw);
    if (inCandidate && !inQuery) {
      score -= 55;
    }
  }

  // Tam uzunluklu parçalarda süre eşleşmesi senkron doğruluğu için en kritik sinyal!
  if (
    fullDurationSec &&
    fullDurationSec >= 45 &&
    typeof rec.duration === 'number' &&
    rec.duration >= 45
  ) {
    const diff = Math.abs(rec.duration - fullDurationSec);
    if (diff <= 2) score += 85;
    else if (diff <= 5) score += 52;
    else if (diff <= 10) score += 20;
    else if (diff <= 20) score -= 18;
    else if (diff <= 40) score -= 45;
    else score -= 85;
  }

  return score;
}

function recordToResult(rec: LrcLibRecord, fallbackDurationMs?: number): SyncedLyricsResult | null {
  const lrcDurationMs =
    typeof rec.duration === 'number' && rec.duration > 10 ? Math.round(rec.duration * 1000) : null;

  if (rec.syncedLyrics && rec.syncedLyrics.trim()) {
    const parsed = parseLrcSyncedLyrics(rec.syncedLyrics);
    if (parsed.length > 0) {
      return {
        lines: parsed,
        isSynced: true,
        source: 'lrclib',
        trackName: rec.trackName || '',
        artistName: rec.artistName || '',
        lrcDurationMs,
      };
    }
  }
  if (rec.plainLyrics && rec.plainLyrics.trim()) {
    const durMs = lrcDurationMs || fallbackDurationMs;
    const timed = buildTimedPlainLyrics(rec.plainLyrics, durMs);
    if (timed.length > 0) {
      return {
        lines: timed,
        isSynced: false,
        source: 'lrclib',
        trackName: rec.trackName || '',
        artistName: rec.artistName || '',
        lrcDurationMs,
      };
    }
  }
  return null;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchSyncedLyricsForTrack(
  query: LyricsTrackQuery
): Promise<SyncedLyricsResult> {
  const { title, artist, rawLower } = normalizeTrackAndArtist(query);

  // Sadece gerçek tam parça süresi (>=45 sn) biliniyorsa süreyle eşleştir; 30 sn ön izlemelerde
  // süreye göre yanlış kısa parça eşleşmesini engelle!
  const fullDurationSec =
    query.durationMs && query.durationMs >= 45_000
      ? Math.round(query.durationMs / 1000)
      : undefined;
  const durBucket = fullDurationSec ? String(Math.round(fullDurationSec / 5) * 5) : 'any';
  const cacheKey = `${foldTurkishAscii(artist.toLowerCase())}::${foldTurkishAscii(title.toLowerCase())}::${durBucket}`;

  const cached = lyricsCache.get(cacheKey);
  if (cached) return cached;

  const pending = inFlightCache.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<SyncedLyricsResult> => {
    const empty: SyncedLyricsResult = {
      lines: [],
      isSynced: false,
      source: 'none',
      trackName: title,
      artistName: artist,
      lrcDurationMs: null,
    };

    if (!title) {
      lyricsCache.set(cacheKey, empty);
      return empty;
    }

    // 1) Direkt tam eşleşme (/api/get — tam parça süresiyle birebir aynı sürümü getirir)
    if (artist) {
      const params = new URLSearchParams({
        track_name: title,
        artist_name: artist,
      });
      if (fullDurationSec) {
        params.set('duration', String(fullDurationSec));
      }
      const exact = await fetchJsonWithTimeout<LrcLibRecord>(
        `https://lrclib.net/api/get?${params.toString()}`
      );
      if (exact && !exact.instrumental) {
        const sc = scoreLrcCandidate(exact, title, artist, rawLower, fullDurationSec);
        const mapped = recordToResult(exact, query.durationMs);
        if (mapped && mapped.isSynced && sc >= 200) {
          lyricsCache.set(cacheKey, mapped);
          return mapped;
        }
      }
    }

    // 2) Yapılandırılmış arama + genel arama adaylarını toplayıp süre & versiyon açısından en doğrusunu seç
    const searchUrls: string[] = [];
    if (artist) {
      searchUrls.push(
        `https://lrclib.net/api/search?${new URLSearchParams({
          track_name: title,
          artist_name: artist,
        }).toString()}`
      );
      searchUrls.push(
        `https://lrclib.net/api/search?${new URLSearchParams({
          q: `${artist} ${title}`,
        }).toString()}`
      );
      const foldedQ = foldTurkishAscii(`${artist} ${title}`);
      if (foldedQ.toLowerCase() !== `${artist} ${title}`.toLowerCase()) {
        searchUrls.push(
          `https://lrclib.net/api/search?${new URLSearchParams({ q: foldedQ }).toString()}`
        );
      }
    } else {
      searchUrls.push(
        `https://lrclib.net/api/search?${new URLSearchParams({ q: title }).toString()}`
      );
    }

    let bestRecord: LrcLibRecord | null = null;
    let bestScore = -1000;

    for (const url of searchUrls) {
      const list = await fetchJsonWithTimeout<LrcLibRecord[]>(url);
      if (!Array.isArray(list) || list.length === 0) continue;

      for (const item of list) {
        const sc = scoreLrcCandidate(item, title, artist, rawLower, fullDurationSec);
        if (sc > bestScore) {
          bestScore = sc;
          bestRecord = item;
        }
      }
      if (bestRecord && bestRecord.syncedLyrics && bestScore >= 250) {
        break;
      }
    }

    if (!bestRecord && artist) {
      const list = await fetchJsonWithTimeout<LrcLibRecord[]>(
        `https://lrclib.net/api/search?${new URLSearchParams({ q: title }).toString()}`
      );
      if (Array.isArray(list)) {
        for (const item of list) {
          const sc = scoreLrcCandidate(item, title, artist, rawLower, fullDurationSec);
          if (sc > bestScore) {
            bestScore = sc;
            bestRecord = item;
          }
        }
      }
    }

    const finalRes = bestRecord ? recordToResult(bestRecord, query.durationMs) || empty : empty;
    lyricsCache.set(cacheKey, finalRes);
    return finalRes;
  })();

  inFlightCache.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightCache.delete(cacheKey);
  }
}

/**
 * 30 saniyelik iTunes ön izlemeleri şarkının 0:00 girişinden değil, genelde nakarat
 * bölümünden (~%30-%45) başlar. Sadece <=36 sn ön izleme çalarken ve tam şarkı >=70 sn ise
 * en sık tekrarlanan nakarat başlangıcını tahmin ederek senkronu hizalar.
 */
export function estimatePreviewStartOffsetMs(
  lines: LyricLine[],
  audioDurationMs: number,
  lrcDurationMs: number | null
): number {
  if (!lines.length || audioDurationMs <= 0 || audioDurationMs > 36_000) return 0;
  const fullDur = lrcDurationMs || lines[lines.length - 1]?.timeMs || 0;
  if (fullDur < 70_000) return 0;

  // Tekrarlanan nakarat satırlarını bul (en erken nakarat girişi)
  const counts = new Map<string, number[]>();
  for (const line of lines) {
    const key = line.text.toLowerCase().replace(/[^a-z0-9çğıöşü]+/gi, '').slice(0, 28);
    if (key.length < 8) continue;
    const arr = counts.get(key) || [];
    arr.push(line.timeMs);
    counts.set(key, arr);
  }

  let bestChorusMs: number | null = null;
  let bestCount = 1;
  for (const times of counts.values()) {
    if (times.length > bestCount) {
      const candidate = times.find((t) => t >= fullDur * 0.18 && t <= fullDur * 0.62);
      if (candidate !== undefined) {
        bestCount = times.length;
        bestChorusMs = candidate;
      }
    }
  }

  if (bestChorusMs !== null) return bestChorusMs;

  // Nakarat tespit edilemezse şarkının %30 civarındaki ilk satırdan başlat
  const target = Math.round(fullDur * 0.3);
  const near = lines.find((l) => l.timeMs >= target);
  return near ? near.timeMs : 0;
}

export function findActiveLyricIndex(lines: LyricLine[], positionMs: number): number {
  if (lines.length === 0) return -1;
  // Tam vokal anında tepki için yalnızca +60ms mikro render payı
  const target = positionMs + 60;
  let low = 0;
  let high = lines.length - 1;
  let ans = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].timeMs <= target) {
      ans = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return ans;
}
