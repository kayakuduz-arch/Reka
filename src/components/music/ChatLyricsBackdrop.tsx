import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  estimatePreviewStartOffsetMs,
  fetchSyncedLyricsForTrack,
  findActiveLyricIndex,
  type SyncedLyricsResult,
} from '../../services/lyricsService';

export interface ChatLyricsBackdropTrack {
  id: string;
  title: string;
  artist: string;
  durationMs?: number;
}

interface ChatLyricsBackdropProps {
  enabled: boolean;
  track: ChatLyricsBackdropTrack | null;
  positionMs: number;
  durationMs: number;
  isPlaying: boolean;
  isDarkSurface: boolean;
  accentColor?: string;
  /** Doğrudan canlı <audio>.currentTime * 1000 okuyan sıfır-kaymalı saat kaynağı */
  getLivePositionMs?: () => number | null;
}

export function ChatLyricsBackdrop({
  enabled,
  track,
  positionMs,
  durationMs,
  isPlaying,
  isDarkSurface,
  accentColor,
  getLivePositionMs,
}: ChatLyricsBackdropProps) {
  const [lyrics, setLyrics] = useState<SyncedLyricsResult | null>(null);
  const [livePosMs, setLivePosMs] = useState(positionMs);

  // Dışarıdan gelen konumu anında eşitle (seek / şarkı değişimi / duraklatma)
  useEffect(() => {
    const exact = getLivePositionMs?.();
    setLivePosMs(typeof exact === 'number' && Number.isFinite(exact) ? exact : positionMs);
  }, [positionMs, track?.id, getLivePositionMs]);

  // Çalarken doğrudan gerçek <audio>.currentTime saatini 65ms aralıkla oku -> SIFIR senkron kayması!
  useEffect(() => {
    if (!enabled || !track || !isPlaying) return;
    const tick = () => {
      const exact = getLivePositionMs?.();
      if (typeof exact === 'number' && Number.isFinite(exact)) {
        setLivePosMs(exact);
      }
    };
    tick();
    const timer = window.setInterval(tick, 65);
    return () => window.clearInterval(timer);
  }, [enabled, track?.id, isPlaying, getLivePositionMs]);

  // Şarkı veya gerçek tam süre (metadata) geldikçe en uyumlu zaman damgalı sözleri çek
  const effectiveDurMs = durationMs || track?.durationMs || 0;
  const durationBucket =
    effectiveDurMs >= 45_000 ? Math.round(effectiveDurMs / 5000) * 5000 : effectiveDurMs;

  useEffect(() => {
    if (!enabled || !track || !track.title) {
      setLyrics(null);
      return;
    }
    let cancelled = false;
    void fetchSyncedLyricsForTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      durationMs: effectiveDurMs,
    }).then((res) => {
      if (!cancelled) setLyrics(res);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, track?.id, track?.title, track?.artist, durationBucket, effectiveDurMs]);

  const lines = lyrics?.lines || [];

  // 30 sn ön izleme çalıyorsa şarkının nakarat başlangıcına otomatik hizala; tam parçada 0ms!
  const previewOffsetMs = useMemo(
    () =>
      estimatePreviewStartOffsetMs(lines, effectiveDurMs, lyrics?.lrcDurationMs ?? null),
    [lines, effectiveDurMs, lyrics?.lrcDurationMs]
  );

  const syncedPosMs = livePosMs + previewOffsetMs;

  const activeIdx = useMemo(
    () => findActiveLyricIndex(lines, syncedPosMs),
    [lines, syncedPosMs]
  );

  if (!enabled || !track) return null;

  const hasLines = lines.length > 0;
  const centerIdx = activeIdx >= 0 ? activeIdx : 0;
  const isIntro = activeIdx < 0;

  const prev2 = hasLines && centerIdx >= 2 ? lines[centerIdx - 2] : null;
  const prev1 = hasLines && centerIdx >= 1 ? lines[centerIdx - 1] : null;
  const current = hasLines ? lines[centerIdx] : null;
  const next1 = hasLines && centerIdx + 1 < lines.length ? lines[centerIdx + 1] : null;
  const next2 = hasLines && centerIdx + 2 < lines.length ? lines[centerIdx + 2] : null;

  const backdropStyle = accentColor
    ? ({ ['--reka-lyric-accent' as string]: accentColor } as CSSProperties)
    : undefined;

  return (
    <div
      className={`reka-dm-lyrics-backdrop ${
        isDarkSurface ? 'reka-dm-lyrics-backdrop--dark' : 'reka-dm-lyrics-backdrop--light'
      } ${isPlaying ? 'is-playing' : 'is-paused'}`}
      style={backdropStyle}
      aria-hidden="true"
    >
      <div className="reka-dm-lyrics-aura" />

      <div className="reka-dm-lyrics-stage">
        <div className="reka-dm-lyrics-track-whisper">
          <span className="reka-dm-lyrics-eq" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="reka-dm-lyrics-track-label">
            {track.title}
            {track.artist ? ` · ${track.artist}` : ''}
          </span>
        </div>

        {hasLines ? (
          <div className="reka-dm-lyrics-flow">
            <p
              key={`p2-${centerIdx - 2}`}
              className="reka-dm-lyric-line reka-dm-lyric-line--prev2"
            >
              {prev2?.text || '\u00A0'}
            </p>
            <p
              key={`p1-${centerIdx - 1}`}
              className="reka-dm-lyric-line reka-dm-lyric-line--prev"
            >
              {prev1?.text || '\u00A0'}
            </p>
            <p
              key={`cur-${centerIdx}-${isIntro ? 'intro' : 'live'}`}
              className={`reka-dm-lyric-line ${
                isIntro ? 'reka-dm-lyric-line--next' : 'reka-dm-lyric-line--active'
              }`}
            >
              {current?.text || ''}
            </p>
            <p
              key={`n1-${centerIdx + 1}`}
              className="reka-dm-lyric-line reka-dm-lyric-line--next"
            >
              {next1?.text || '\u00A0'}
            </p>
            <p
              key={`n2-${centerIdx + 2}`}
              className="reka-dm-lyric-line reka-dm-lyric-line--next2"
            >
              {next2?.text || '\u00A0'}
            </p>
          </div>
        ) : (
          <div className="reka-dm-lyrics-flow reka-dm-lyrics-flow--ambient">
            <p className="reka-dm-lyric-line reka-dm-lyric-line--ambient-title">
              {track.title}
            </p>
            {track.artist && (
              <p className="reka-dm-lyric-line reka-dm-lyric-line--ambient-artist">
                {track.artist}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
