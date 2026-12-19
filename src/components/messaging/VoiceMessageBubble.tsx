import { Loader2, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { MessageAttachmentItem } from '../../types/messaging';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';

interface VoiceMessageBubbleProps {
  attachment: MessageAttachmentItem;
  isOwn: boolean;
  isPlayed?: boolean;
  onPlayed?: () => void;
  transcript?: string | null;
  transcriptExpanded?: boolean;
  transcriptLoading?: boolean;
  transcriptStatus?: string | null;
  transcriptError?: string | null;
  onToggleTranscript?: () => void;
  onRetryTranscript?: () => void;
}

const SPEEDS = [1, 1.5, 2] as const;

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VoiceMessageBubble({
  attachment,
  isOwn,
  isPlayed = false,
  onPlayed,
  transcript,
  transcriptExpanded = false,
  transcriptLoading = false,
  transcriptStatus = null,
  transcriptError = null,
  onToggleTranscript,
  onRetryTranscript,
}: VoiceMessageBubbleProps) {
  const playerId = useId();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(attachment.duration_ms || 0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const playedMarkedRef = useRef(false);

  const bars =
    attachment.waveform && attachment.waveform.length > 0
      ? attachment.waveform.slice(0, 28)
      : [18, 32, 48, 28, 60, 42, 34, 52, 65, 38, 25, 44, 55, 36, 26, 48, 30, 22];

  useEffect(() => {
    return registerAudioPlayer(playerId, () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlaying(false);
    });
  }, [playerId]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !attachment.signedUrl) {
      setLoadError(true);
      return;
    }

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
      if (!isOwn && !playedMarkedRef.current) {
        playedMarkedRef.current = true;
        onPlayed?.();
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  };

  const handleScrub = (index: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration || !Number.isFinite(audio.duration)) return;
    const ratio = (index + 0.5) / bars.length;
    audio.currentTime = ratio * audio.duration;
    setProgress(ratio);
    setCurrentMs(audio.currentTime * 1000);
  };

  return (
    <div className={`reka-voice-bubble-shell ${isOwn ? 'reka-voice-bubble-shell--own' : ''}`}>
    <div className={`reka-voice-bubble ${isOwn ? 'reka-voice-bubble--own' : ''}`}>
      {attachment.signedUrl && (
        <audio
          ref={audioRef}
          src={attachment.signedUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDurationMs(Math.round(d * 1000));
          }}
          onTimeUpdate={(e) => {
            const cur = e.currentTarget.currentTime;
            const dur = e.currentTarget.duration || (durationMs / 1000) || 1;
            setCurrentMs(cur * 1000);
            setProgress(Math.min(1, cur / dur));
          }}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
            setCurrentMs(0);
          }}
          onError={() => {
            setPlaying(false);
            setLoading(false);
            setLoadError(true);
          }}
        />
      )}

      <button
        type="button"
        className="reka-voice-play-btn"
        onClick={() => void togglePlay()}
        aria-label={playing ? 'Sesli mesajı duraklat' : 'Sesli mesajı oynat'}
      >
        {loading ? (
          <Loader2 size={18} className="spin-icon" />
        ) : loadError ? (
          <RotateCcw size={17} />
        ) : playing ? (
          <Pause size={18} />
        ) : (
          <Play size={18} />
        )}
      </button>

      <div className="reka-voice-bubble-body">
        <div className="reka-voice-scrub-bars" role="slider" aria-label="Ses ilerleme çubuğu" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          {bars.map((amp, i) => {
            const ratio = i / bars.length;
            const active = ratio <= progress;
            return (
              <button
                key={i}
                type="button"
                className={`reka-voice-scrub-bar ${active ? 'reka-voice-scrub-bar--active' : ''}`}
                style={{ height: `${Math.max(20, Math.min(100, amp))}%` }}
                onClick={() => handleScrub(i)}
                aria-label={`Konuma atla %${Math.round(ratio * 100)}`}
              />
            );
          })}
        </div>

        <div className="reka-voice-meta-row">
          <span>{playing || currentMs > 0 ? formatMs(currentMs) : formatMs(durationMs)}</span>
          {loadError ? (
            <span className="reka-voice-err-badge">Oynatılamadı · Tekrar dene</span>
          ) : (
            <div className="reka-voice-meta-right">
              {isOwn && isPlayed && <span className="reka-voice-played-tag">Dinlendi</span>}
              <button
                type="button"
                className="reka-voice-speed-btn"
                onClick={handleCycleSpeed}
                aria-label="Oynatma hızını değiştir"
              >
                {SPEEDS[speedIdx]}x
              </button>
            </div>
          )}
        </div>
      </div>
    </div>

      {onToggleTranscript && (
        <div className="reka-voice-transcript-footer">
          {!transcriptExpanded ? (
            <button
              type="button"
              className="reka-voice-transcript-trigger"
              onClick={(e) => {
                e.stopPropagation();
                onToggleTranscript();
              }}
            >
              Transkripti gör
            </button>
          ) : (
            <div className="reka-voice-transcript-body">
              {transcriptLoading ? (
                <span className="reka-voice-transcript-status">
                  <Loader2 size={13} className="spin-icon" />
                  {transcriptStatus || 'Metne çevriliyor...'}
                </span>
              ) : transcript && transcript.trim() ? (
                <p className="reka-voice-transcript-text" data-no-translate="true">
                  {transcript.trim()}
                </p>
              ) : (
                <span className="reka-voice-transcript-unavailable">
                  {transcriptError || 'Metne çevrilemiyor'}
                </span>
              )}
              <div className="reka-voice-transcript-actions">
                {!transcriptLoading && !(transcript && transcript.trim()) && onRetryTranscript && (
                  <button
                    type="button"
                    className="reka-voice-transcript-hide"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRetryTranscript();
                    }}
                  >
                    Tekrar dene
                  </button>
                )}
                <button
                  type="button"
                  className="reka-voice-transcript-hide"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleTranscript();
                  }}
                >
                  Transkripti gizle
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
