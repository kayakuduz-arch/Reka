import { Loader2, Mic, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';

interface CompactVoicePlayerProps {
  src: string;
  durationMs?: number;
  waveform?: number[];
  effectLabel?: string;
  variant?: 'comment' | 'note' | 'dark';
  autoPlay?: boolean;
}

const SPEEDS = [1, 1.5, 2] as const;
const DEFAULT_BARS = [24, 42, 66, 38, 78, 52, 46, 70, 84, 50, 32, 62, 74, 48, 36, 64, 42, 28, 54, 34];

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function sniffAudioMime(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b.length >= 4 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) {
    return 'audio/wav';
  }
  if (b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    return 'audio/mp4';
  }
  if (b.length >= 4 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) {
    return 'audio/ogg';
  }
  return 'audio/webm';
}

export function CompactVoicePlayer({
  src,
  durationMs: initialDurationMs = 0,
  waveform,
  effectLabel,
  variant = 'comment',
  autoPlay = false,
}: CompactVoicePlayerProps) {
  const playerId = useId();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const triedFallbackRef = useRef(false);

  const [resolvedSrc, setResolvedSrc] = useState(src);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(initialDurationMs);
  const [speedIdx, setSpeedIdx] = useState(0);

  const bars =
    waveform && waveform.length > 0 ? waveform.slice(0, 22) : DEFAULT_BARS;

  useEffect(() => {
    setResolvedSrc(src);
    setPlaying(false);
    setProgress(0);
    setCurrentMs(0);
    setLoadError(false);
    triedFallbackRef.current = false;
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, [src]);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return registerAudioPlayer(playerId, () => {
      audioRef.current?.pause();
      setPlaying(false);
    });
  }, [playerId]);

  const tryBlobFallbackAndPlay = async (): Promise<boolean> => {
    if (triedFallbackRef.current || !src) return false;
    triedFallbackRef.current = true;
    try {
      const resp = await fetch(src);
      if (!resp.ok) return false;
      const buf = await resp.arrayBuffer();
      const trueMime = sniffAudioMime(buf);
      const localUrl = URL.createObjectURL(new Blob([buf], { type: trueMime }));
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = localUrl;
      setResolvedSrc(localUrl);
      const audio = audioRef.current;
      if (audio) {
        audio.src = localUrl;
        audio.playbackRate = SPEEDS[speedIdx];
        await audio.play();
        setPlaying(true);
        setLoadError(false);
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !resolvedSrc) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    notifyAudioStarted(playerId);
    setLoadError(false);
    setLoading(true);
    try {
      audio.playbackRate = SPEEDS[speedIdx];
      await audio.play();
      setPlaying(true);
    } catch {
      const recovered = await tryBlobFallbackAndPlay();
      if (!recovered) {
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!autoPlay || !resolvedSrc) return;
    const t = window.setTimeout(() => {
      void togglePlay();
    }, 120);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, src]);

  const handleScrub = (index: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration || !Number.isFinite(audio.duration)) return;
    const ratio = (index + 0.5) / bars.length;
    audio.currentTime = ratio * audio.duration;
    setProgress(ratio);
    setCurrentMs(audio.currentTime * 1000);
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  };

  return (
    <div
      className={`reka-compact-voice reka-compact-voice--${variant}`}
      onClick={(e) => e.stopPropagation()}
    >
      <audio
        ref={audioRef}
        src={resolvedSrc}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDurationMs(Math.round(d * 1000));
        }}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur = e.currentTarget.duration || durationMs / 1000 || 1;
          setCurrentMs(cur * 1000);
          setProgress(Math.min(1, cur / dur));
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentMs(0);
        }}
        onError={() => {
          if (!triedFallbackRef.current) {
            void tryBlobFallbackAndPlay().then((ok) => {
              if (!ok) {
                setPlaying(false);
                setLoading(false);
                setLoadError(true);
              }
            });
          } else {
            setPlaying(false);
            setLoading(false);
            setLoadError(true);
          }
        }}
      />

      <button
        type="button"
        className="reka-compact-voice-play"
        onClick={() => void togglePlay()}
        aria-label={playing ? 'Duraklat' : 'Sesli kaydı dinle'}
      >
        {loading ? (
          <Loader2 size={16} className="spin" />
        ) : loadError ? (
          <RotateCcw size={15} />
        ) : playing ? (
          <Pause size={15} fill="currentColor" />
        ) : (
          <Play size={15} fill="currentColor" />
        )}
      </button>

      <div className="reka-compact-voice-body">
        <div className="reka-compact-voice-bars">
          {bars.map((amp, i) => {
            const active = i / bars.length <= progress;
            return (
              <button
                key={i}
                type="button"
                className={`reka-compact-voice-bar ${
                  active ? 'reka-compact-voice-bar--active' : ''
                }`}
                style={{ height: `${Math.max(20, Math.min(100, amp))}%` }}
                onClick={() => handleScrub(i)}
                aria-label={`Konum %${Math.round((i / bars.length) * 100)}`}
              />
            );
          })}
        </div>

        <div className="reka-compact-voice-meta">
          <span className="reka-compact-voice-time">
            <Mic size={11} aria-hidden="true" />
            {playing || currentMs > 0 ? formatDuration(currentMs) : formatDuration(durationMs)}
            {effectLabel && (
              <span className="reka-compact-voice-ef-chip">{effectLabel}</span>
            )}
          </span>
          <button
            type="button"
            className="reka-compact-voice-speed"
            onClick={handleCycleSpeed}
            aria-label="Hızı değiştir"
          >
            {SPEEDS[speedIdx]}x
          </button>
        </div>
      </div>
    </div>
  );
}
