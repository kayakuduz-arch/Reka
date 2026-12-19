import { Play, Volume2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';

const TRANSPARENT_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

interface VideoNoteBubbleProps {
  src?: string | null;
  durationMs?: number | null;
  isOwn: boolean;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoNoteBubble({ src, durationMs, isOwn }: VideoNoteBubbleProps) {
  const playerId = useId();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [totalMs, setTotalMs] = useState(durationMs || 0);
  const [currentMs, setCurrentMs] = useState(0);

  useEffect(() => {
    return registerAudioPlayer(playerId, () => {
      if (videoRef.current) {
        videoRef.current.pause();
      }
      setPlaying(false);
    });
  }, [playerId]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v || !src) return;
    if (playing) {
      v.pause();
      setPlaying(false);
    } else {
      notifyAudioStarted(playerId);
      v.muted = false;
      v.volume = 1;
      if (v.readyState === 0) {
        try {
          v.load();
        } catch {
          // ignore
        }
      }
      if (v.ended) {
        v.currentTime = 0;
      }
      void v
        .play()
        .then(() => setPlaying(true))
        .catch(() => {
          // Sesli oynatma engellenirse sessiz başlatıp hemen sesi açmayı dene
          v.muted = true;
          void v
            .play()
            .then(() => {
              v.muted = false;
              setPlaying(true);
            })
            .catch(() => setPlaying(false));
        });
    }
  };

  const radius = 104;
  const circumference = 2 * Math.PI * radius;

  return (
    <button
      type="button"
      className={`reka-vnote-bubble ${isOwn ? 'reka-vnote-bubble--own' : ''}`}
      onClick={togglePlay}
      aria-label={playing ? 'Görüntülü notu duraklat' : 'Görüntülü notu oynat'}
    >
      <svg className="reka-vnote-bubble-ring" viewBox="0 0 216 216" aria-hidden="true">
        <circle cx="108" cy="108" r={radius} className="reka-vnote-bubble-ring-track" />
        <circle
          cx="108"
          cy="108"
          r={radius}
          className="reka-vnote-bubble-ring-fill"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
        />
      </svg>

      <div className="reka-vnote-bubble-inner">
        {src && (
          <video
            ref={videoRef}
            src={src}
            playsInline
            preload="auto"
            poster={TRANSPARENT_POSTER}
            className="reka-vnote-bubble-video"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setTotalMs(Math.round(d * 1000));
            }}
            onTimeUpdate={(e) => {
              const cur = e.currentTarget.currentTime;
              const dur = e.currentTarget.duration || totalMs / 1000 || 1;
              setCurrentMs(cur * 1000);
              setProgress(Math.min(1, cur / dur));
            }}
            onEnded={() => {
              setPlaying(false);
              setProgress(0);
              setCurrentMs(0);
            }}
          />
        )}

        {!playing && (
          <span className="reka-vnote-play-overlay" aria-hidden="true">
            <Play size={28} fill="currentColor" />
          </span>
        )}

        <span className="reka-vnote-dur-pill">
          {playing && <Volume2 size={11} />}
          <span>{formatDuration(playing ? currentMs : totalMs)}</span>
        </span>
      </div>
    </button>
  );
}
