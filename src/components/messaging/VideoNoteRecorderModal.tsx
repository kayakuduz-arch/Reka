import { Camera, RefreshCw, RotateCcw, Send, Square, Video, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acquireRobustAvStream,
  resetNativeAudioRouting,
} from '../../utils/mediaDeviceSettings';

const MAX_VIDEO_NOTE_SEC = 30;
const TRANSPARENT_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

interface VideoNoteRecorderModalProps {
  open: boolean;
  onClose: () => void;
  onSendVideoNote: (payload: {
    blob: Blob;
    mimeType: string;
    ext: string;
    durationMs: number;
  }) => Promise<void>;
}

function pickSupportedVideoMime(): { recorderMime?: string; cleanMime: string; ext: string } {
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    const list = [
      { mime: 'video/webm;codecs=vp8,opus', clean: 'video/webm', ext: 'webm' },
      { mime: 'video/webm', clean: 'video/webm', ext: 'webm' },
      { mime: 'video/mp4', clean: 'video/mp4', ext: 'mp4' },
    ];
    for (const item of list) {
      if (MediaRecorder.isTypeSupported(item.mime)) {
        return { recorderMime: item.mime, cleanMime: item.clean, ext: item.ext };
      }
    }
  }
  return { recorderMime: undefined, cleanMime: 'video/webm', ext: 'webm' };
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.min(MAX_VIDEO_NOTE_SEC, Math.floor(sec)));
  return `0:${String(s).padStart(2, '0')}`;
}

export function VideoNoteRecorderModal({
  open,
  onClose,
  onSendVideoNote,
}: VideoNoteRecorderModalProps) {
  const [phase, setPhase] = useState<'ready' | 'recording' | 'preview' | 'error'>('ready');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalBlobRef = useRef<{ blob: Blob; mimeType: string; ext: string } | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);

  const stopHardware = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    void resetNativeAudioRouting();
  }, []);

  const initCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      stopHardware();
      setErrorText(null);
      if (typeof MediaRecorder === 'undefined') {
        setErrorText('Bu cihaz görüntülü not kaydını desteklemiyor.');
        setPhase('error');
        return;
      }
      try {
        const stream = await acquireRobustAvStream({
          audio: true,
          video: true,
          facingMode: facing,
          inCall: false,
        });
        streamRef.current = stream;
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          void liveVideoRef.current.play().catch(() => {});
        }
        setPhase('ready');
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : 'Kamera veya mikrofon başlatılamadı.'
        );
        setPhase('error');
      }
    },
    [stopHardware]
  );

  useEffect(() => {
    if (!open) {
      stopHardware();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setElapsedMs(0);
      setPhase('ready');
      setErrorText(null);
      return;
    }
    void initCamera(facingMode);
    return () => {
      stopHardware();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    const rec = recorderRef.current;
    if (rec && rec.state === 'recording') {
      try {
        rec.requestData();
      } catch {
        // ignore
      }
      rec.stop();
    }
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    setErrorText(null);
    chunksRef.current = [];
    finalBlobRef.current = null;

    const picked = pickSupportedVideoMime();
    let rec: MediaRecorder;
    try {
      rec = picked.recorderMime
        ? new MediaRecorder(stream, { mimeType: picked.recorderMime })
        : new MediaRecorder(stream);
    } catch {
      rec = new MediaRecorder(stream);
    }

    const cleanMime = (rec.mimeType || picked.cleanMime).split(';')[0] || 'video/webm';
    const ext = cleanMime.includes('mp4') ? 'mp4' : 'webm';

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: cleanMime });
      finalBlobRef.current = { blob, mimeType: cleanMime, ext };
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setPhase('preview');
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    recorderRef.current = rec;
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    rec.start(250);
    setPhase('recording');

    timerRef.current = window.setInterval(() => {
      const diff = Date.now() - startedAtRef.current;
      setElapsedMs(diff);
      if (diff >= MAX_VIDEO_NOTE_SEC * 1000) {
        stopRecording();
      }
    }, 100);
  };

  const handleFlipCamera = () => {
    if (phase === 'recording') return;
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    void initCamera(next);
  };

  const handleRetake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    finalBlobRef.current = null;
    setElapsedMs(0);
    void initCamera(facingMode);
  };

  const handleSend = async () => {
    const data = finalBlobRef.current;
    if (!data || data.blob.size === 0 || sending) return;
    setSending(true);
    setErrorText(null);
    try {
      await onSendVideoNote({
        blob: data.blob,
        mimeType: data.mimeType,
        ext: data.ext,
        durationMs: Math.max(800, Math.min(MAX_VIDEO_NOTE_SEC * 1000, elapsedMs)),
      });
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Görüntülü not gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  const progressRatio = Math.min(1, elapsedMs / (MAX_VIDEO_NOTE_SEC * 1000));
  const radius = 124;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className="reka-vnote-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Görüntülü not kaydet"
    >
      <div className="reka-vnote-top">
        <button
          type="button"
          className="reka-msg-icon-btn"
          onClick={onClose}
          aria-label="Kapat"
        >
          <X size={22} />
        </button>
        <div className="reka-vnote-title">
          <Video size={16} />
          <span>Görüntülü Not (maks. 30 sn)</span>
        </div>
        <button
          type="button"
          className="reka-msg-icon-btn"
          onClick={handleFlipCamera}
          disabled={phase === 'recording'}
          aria-label="Kamerayı çevir"
        >
          <RefreshCw size={20} />
        </button>
      </div>

      {errorText && (
        <div className="reka-inline-banner reka-inline-banner--error" style={{ maxWidth: 320 }}>
          {errorText}
        </div>
      )}

      <div className="reka-vnote-circle-stage">
        <svg className="reka-vnote-ring-svg" viewBox="0 0 264 264" aria-hidden="true">
          <circle cx="132" cy="132" r={radius} className="reka-vnote-ring-bg" />
          <circle
            cx="132"
            cy="132"
            r={radius}
            className="reka-vnote-ring-fg"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progressRatio)}
          />
        </svg>

        <div className="reka-vnote-circle-mask">
          {phase === 'preview' && previewUrl ? (
            <video
              src={previewUrl}
              autoPlay
              loop
              playsInline
              poster={TRANSPARENT_POSTER}
              className="reka-vnote-video"
            />
          ) : (
            <video
              ref={liveVideoRef}
              autoPlay
              muted
              playsInline
              poster={TRANSPARENT_POSTER}
              className="reka-vnote-video"
              style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : undefined }}
            />
          )}
        </div>

        <span className="reka-vnote-timer-pill">
          {formatSec(elapsedMs / 1000)} / 0:30
        </span>
      </div>

      <div className="reka-vnote-controls">
        {phase === 'preview' ? (
          <>
            <button
              type="button"
              className="reka-pill-btn"
              onClick={handleRetake}
              disabled={sending}
            >
              <RotateCcw size={16} />
              <span>Tekrar çek</span>
            </button>
            <button
              type="button"
              className="reka-vnote-send-btn"
              onClick={() => void handleSend()}
              disabled={sending}
            >
              <Send size={18} />
              <span>{sending ? 'Gönderiliyor...' : 'Gönder'}</span>
            </button>
          </>
        ) : phase === 'recording' ? (
          <button
            type="button"
            className="reka-vnote-record-btn reka-vnote-record-btn--stop"
            onClick={stopRecording}
            aria-label="Kaydı durdur"
          >
            <Square size={22} fill="currentColor" />
          </button>
        ) : (
          <button
            type="button"
            className="reka-vnote-record-btn"
            onClick={startRecording}
            disabled={phase === 'error'}
            aria-label="Kaydı başlat"
          >
            <Camera size={24} />
          </button>
        )}
      </div>
    </div>
  );
}
