import { Loader2, Music2, Send, Trash2, X } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  applyVoiceEffectToBlob,
  getVoiceEffect,
  type ProcessedVoiceResult,
  type VoiceEffectDef,
} from '../../services/voiceEffects';
import {
  acquireRobustAvStream,
  cancelNativeVoiceRecording,
  getNativeVoiceAmplitude,
  isNativeVoiceRecorderAvailable,
  resetNativeAudioRouting,
  startNativeVoiceRecording,
  stopNativeVoiceRecording,
} from '../../utils/mediaDeviceSettings';
import { dataUrlToBlob } from '../../utils/nativeMediaPicker';
import { VoiceEffectsSheet } from './VoiceEffectsSheet';

export interface CapturedVoicePayload {
  blob: Blob;
  mimeType: string;
  ext: string;
  durationMs: number;
  waveform: number[];
  effectLabel?: string;
}

export interface PromptedVoiceRecorderHandle {
  triggerSend: () => void;
}

interface PromptedVoiceRecorderProps {
  maxDurationSec?: number;
  sendLabel?: string;
  variant?: 'comment' | 'note';
  onCancel: () => void;
  onComplete: (payload: CapturedVoicePayload) => Promise<void>;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function pickAudioMime(): { recorderMime?: string; cleanMime: string; ext: string } {
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    const candidates = [
      { mime: 'audio/webm;codecs=opus', clean: 'audio/webm', ext: 'webm' },
      { mime: 'audio/webm', clean: 'audio/webm', ext: 'webm' },
      { mime: 'audio/mp4', clean: 'audio/mp4', ext: 'm4a' },
      { mime: 'audio/ogg;codecs=opus', clean: 'audio/ogg', ext: 'ogg' },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { recorderMime: c.mime, cleanMime: c.clean, ext: c.ext };
      }
    }
  }
  return { recorderMime: undefined, cleanMime: 'audio/webm', ext: 'webm' };
}

function downsampleWaveform(samples: number[], target = 22): number[] {
  if (!samples.length) {
    return [24, 42, 60, 38, 72, 48, 56, 78, 44, 34, 62, 70, 46, 36, 58, 42, 30, 50, 40, 28, 36, 26];
  }
  if (samples.length <= target) {
    return Array.from({ length: target }, (_, i) => samples[i % samples.length] || 22);
  }
  const out: number[] = [];
  const step = samples.length / target;
  for (let i = 0; i < target; i += 1) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let maxVal = 12;
    for (let j = start; j < end && j < samples.length; j += 1) {
      if (samples[j] > maxVal) maxVal = samples[j];
    }
    out.push(Math.min(100, Math.max(14, Math.round(maxVal))));
  }
  return out;
}

export const PromptedVoiceRecorder = forwardRef<
  PromptedVoiceRecorderHandle,
  PromptedVoiceRecorderProps
>(function PromptedVoiceRecorder(
  { maxDurationSec = 60, sendLabel = 'Gönder', variant = 'comment', onCancel, onComplete },
  ref
) {
  const [phase, setPhase] = useState<'requesting' | 'recording' | 'prompt' | 'effects' | 'error'>(
    'requesting'
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(20).fill(14));
  const [errorText, setErrorText] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Captured raw voice & effects state
  const rawVoiceRef = useRef<CapturedVoicePayload | null>(null);
  const activeVoiceRef = useRef<CapturedVoicePayload | null>(null);
  const effectCacheRef = useRef<Map<string, ProcessedVoiceResult>>(new Map());
  const [activeEffectId, setActiveEffectId] = useState<string | null>(null);
  const [processingEffectId, setProcessingEffectId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Hardware / web recording refs
  const startedOnceRef = useRef(false);
  const useNativeRef = useRef(false);
  const nativeActiveRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const ampPollRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const waveformSamplesRef = useRef<number[]>([]);
  const elapsedMsRef = useRef(0);
  const lastTickRef = useRef(0);
  const stoppingRef = useRef(false);

  const stopPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewPlaying(false);
  }, []);

  const cleanupRecordingHardware = useCallback((cancelNative = true) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (ampPollRef.current) clearInterval(ampPollRef.current);
    ampPollRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;

    if (cancelNative && nativeActiveRef.current) {
      nativeActiveRef.current = false;
      void cancelNativeVoiceRecording();
    }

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
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    void resetNativeAudioRouting();
  }, []);

  useEffect(() => {
    return () => {
      stopPreviewAudio();
      cleanupRecordingHardware(true);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sampleWebAmplitude = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i += 1) {
      const n = (data[i] - 128) / 128;
      sumSq += n * n;
    }
    const rms = Math.sqrt(sumSq / data.length);
    const level = Math.min(100, Math.max(12, Math.round(rms * 340)));
    waveformSamplesRef.current.push(level);
    setLiveBars((prev) => [...prev.slice(1), level]);
    rafRef.current = requestAnimationFrame(sampleWebAmplitude);
  }, []);

  const finalizeAndAskEffect = useCallback(async () => {
    if (stoppingRef.current || phase !== 'recording') return;
    stoppingRef.current = true;

    try {
      let captured: CapturedVoicePayload | null = null;

      if (useNativeRef.current && nativeActiveRef.current) {
        if (ampPollRef.current) clearInterval(ampPollRef.current);
        ampPollRef.current = null;
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        nativeActiveRef.current = false;
        const res = await stopNativeVoiceRecording();
        const blob = dataUrlToBlob(res.dataUrl, res.mimeType || 'audio/mp4');
        const durationMs = Math.max(600, elapsedMsRef.current, res.durationMs || 600);
        captured = {
          blob,
          mimeType: res.mimeType || 'audio/mp4',
          ext: res.ext || 'm4a',
          durationMs,
          waveform: downsampleWaveform(waveformSamplesRef.current),
        };
        void resetNativeAudioRouting();
      } else {
        const rec = recorderRef.current;
        if (rec && rec.state !== 'inactive') {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
          if (timerRef.current) clearInterval(timerRef.current);
          timerRef.current = null;

          const picked = pickAudioMime();
          const finalMime = (rec.mimeType || picked.cleanMime).split(';')[0] || 'audio/webm';
          const finalExt = finalMime.includes('mp4')
            ? 'm4a'
            : finalMime.includes('ogg')
              ? 'ogg'
              : picked.ext;

          const blob = await new Promise<Blob>((resolve) => {
            rec.onstop = () => {
              resolve(new Blob(chunksRef.current, { type: finalMime }));
            };
            try {
              if (rec.state === 'recording') rec.requestData();
            } catch {
              // ignore
            }
            rec.stop();
          });

          cleanupRecordingHardware(false);
          captured = {
            blob,
            mimeType: finalMime,
            ext: finalExt,
            durationMs: Math.max(600, elapsedMsRef.current),
            waveform: downsampleWaveform(waveformSamplesRef.current),
          };
        }
      }

      if (!captured || captured.blob.size < 100) {
        setErrorText('Ses kaydı çok kısa veya alınamadı.');
        setPhase('error');
        stoppingRef.current = false;
        return;
      }

      rawVoiceRef.current = captured;
      activeVoiceRef.current = captured;
      effectCacheRef.current.clear();
      setActiveEffectId(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(captured.blob));
      setPhase('prompt');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Ses kaydı sonlandırılamadı.');
      setPhase('error');
    } finally {
      stoppingRef.current = false;
    }
  }, [cleanupRecordingHardware, phase, previewUrl]);

  useImperativeHandle(
    ref,
    () => ({
      triggerSend: () => {
        if (phase === 'recording') {
          void finalizeAndAskEffect();
        }
      },
    }),
    [finalizeAndAskEffect, phase]
  );

  // Bileşen açıldığında tek seferde kaydı başlat
  useEffect(() => {
    if (startedOnceRef.current) return;
    startedOnceRef.current = true;
    let cancelled = false;

    const start = async () => {
      if (isNativeVoiceRecorderAvailable()) {
        try {
          useNativeRef.current = true;
          await startNativeVoiceRecording();
          if (cancelled) {
            await cancelNativeVoiceRecording();
            return;
          }
          nativeActiveRef.current = true;
          waveformSamplesRef.current = [];
          elapsedMsRef.current = 0;
          lastTickRef.current = Date.now();
          setPhase('recording');

          timerRef.current = window.setInterval(() => {
            if (!nativeActiveRef.current) return;
            const now = Date.now();
            elapsedMsRef.current += now - lastTickRef.current;
            lastTickRef.current = now;
            const secs = Math.floor(elapsedMsRef.current / 1000);
            setElapsedSec(secs);
            if (secs >= maxDurationSec) {
              void finalizeAndAskEffect();
            }
          }, 250);

          ampPollRef.current = window.setInterval(() => {
            if (!nativeActiveRef.current) return;
            void getNativeVoiceAmplitude().then((amp) => {
              waveformSamplesRef.current.push(amp);
              setLiveBars((prev) => [...prev.slice(1), amp]);
            });
          }, 110);
          return;
        } catch (err) {
          useNativeRef.current = false;
          nativeActiveRef.current = false;
          const msg = err instanceof Error ? err.message : '';
          if (msg.toLowerCase().includes('izin')) {
            setErrorText(msg);
            setPhase('error');
            return;
          }
        }
      }

      if (typeof MediaRecorder === 'undefined') {
        setErrorText('Bu cihaz mikrofon kaydını desteklemiyor.');
        setPhase('error');
        return;
      }

      try {
        const stream = await acquireRobustAvStream({ audio: true, video: false, inCall: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          try {
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
            audioCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            analyserRef.current = analyser;
          } catch {
            // ignore
          }
        }

        const picked = pickAudioMime();
        let rec: MediaRecorder;
        try {
          rec = picked.recorderMime
            ? new MediaRecorder(stream, { mimeType: picked.recorderMime })
            : new MediaRecorder(stream);
        } catch {
          rec = new MediaRecorder(stream);
        }
        recorderRef.current = rec;
        chunksRef.current = [];
        waveformSamplesRef.current = [];
        elapsedMsRef.current = 0;
        lastTickRef.current = Date.now();

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        rec.start(250);
        setPhase('recording');
        if (analyserRef.current) {
          rafRef.current = requestAnimationFrame(sampleWebAmplitude);
        }

        timerRef.current = window.setInterval(() => {
          const now = Date.now();
          elapsedMsRef.current += now - lastTickRef.current;
          lastTickRef.current = now;
          const secs = Math.floor(elapsedMsRef.current / 1000);
          setElapsedSec(secs);
          if (secs >= maxDurationSec) {
            void finalizeAndAskEffect();
          }
        }, 250);
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : 'Mikrofon erişimi sağlanamadı. İzinleri kontrol et.'
        );
        setPhase('error');
      }
    };

    void start();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playUrlNow = useCallback((url: string) => {
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
      previewAudioRef.current.onended = () => setPreviewPlaying(false);
      previewAudioRef.current.onpause = () => setPreviewPlaying(false);
    }
    previewAudioRef.current.pause();
    previewAudioRef.current.src = url;
    previewAudioRef.current.currentTime = 0;
    void previewAudioRef.current
      .play()
      .then(() => setPreviewPlaying(true))
      .catch(() => setPreviewPlaying(false));
  }, []);

  const handleTogglePreview = useCallback(() => {
    if (!previewUrl) return;
    if (previewPlaying) {
      stopPreviewAudio();
      return;
    }
    playUrlNow(previewUrl);
  }, [playUrlNow, previewPlaying, previewUrl, stopPreviewAudio]);

  const handleSelectEffect = useCallback(
    async (effect: VoiceEffectDef | null) => {
      const raw = rawVoiceRef.current;
      if (!raw) return;
      stopPreviewAudio();

      if (!effect) {
        setActiveEffectId(null);
        activeVoiceRef.current = raw;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const nextUrl = URL.createObjectURL(raw.blob);
        setPreviewUrl(nextUrl);
        playUrlNow(nextUrl);
        return;
      }

      const cached = effectCacheRef.current.get(effect.id);
      if (cached) {
        setActiveEffectId(effect.id);
        activeVoiceRef.current = {
          blob: cached.blob,
          mimeType: cached.mimeType,
          ext: cached.ext,
          durationMs: cached.durationMs,
          waveform: raw.waveform,
          effectLabel: `${effect.icon} ${effect.label}`,
        };
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const nextUrl = URL.createObjectURL(cached.blob);
        setPreviewUrl(nextUrl);
        playUrlNow(nextUrl);
        return;
      }

      setProcessingEffectId(effect.id);
      try {
        const res = await applyVoiceEffectToBlob(raw.blob, effect);
        effectCacheRef.current.set(effect.id, res);
        setActiveEffectId(effect.id);
        activeVoiceRef.current = {
          blob: res.blob,
          mimeType: res.mimeType,
          ext: res.ext,
          durationMs: res.durationMs,
          waveform: raw.waveform,
          effectLabel: `${effect.icon} ${effect.label}`,
        };
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const nextUrl = URL.createObjectURL(res.blob);
        setPreviewUrl(nextUrl);
        playUrlNow(nextUrl);
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Ses efekti uygulanamadı.');
      } finally {
        setProcessingEffectId(null);
      }
    },
    [playUrlNow, previewUrl, stopPreviewAudio]
  );

  const handleConfirmSend = useCallback(
    async (useRawDirect: boolean) => {
      if (sending) return;
      stopPreviewAudio();
      const target = useRawDirect ? rawVoiceRef.current : activeVoiceRef.current || rawVoiceRef.current;
      if (!target) return;
      const efDef = !useRawDirect && activeEffectId ? getVoiceEffect(activeEffectId) : null;
      setSending(true);
      try {
        await onComplete({
          ...target,
          effectLabel: efDef ? `${efDef.icon} ${efDef.label}` : undefined,
        });
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Sesli kayıt gönderilemedi.');
        setPhase('error');
      } finally {
        setSending(false);
      }
    },
    [activeEffectId, onComplete, sending, stopPreviewAudio]
  );

  const handleCancelAll = () => {
    stopPreviewAudio();
    cleanupRecordingHardware(true);
    onCancel();
  };

  const promptModal =
    phase === 'prompt' ? (
      <div
        className="reka-voice-prompt-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Ses efekti eklemek ister misin?"
        onClick={() => {
          if (!sending) handleCancelAll();
        }}
      >
        <div
          className="reka-voice-prompt-card"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="reka-voice-prompt-close"
            disabled={sending}
            onClick={handleCancelAll}
            aria-label="Vazgeç"
          >
            <X size={16} />
          </button>

          <div className="reka-voice-prompt-icon" aria-hidden="true">
            <Music2 size={24} />
          </div>
          <h3>Ses efekti eklemek ister misin?</h3>
          <p>
            30 farklı ses efektinden birini seçip sesine uygulayabilir veya kaydını doğrudan
            gönderebilirsin.
          </p>

          <div className="reka-voice-prompt-actions">
            <button
              type="button"
              className="reka-voice-prompt-btn reka-voice-prompt-btn--no"
              disabled={sending}
              onClick={() => void handleConfirmSend(true)}
            >
              {sending ? <Loader2 size={15} className="spin" /> : null}
              <span>{sending ? 'Gönderiliyor...' : 'Hayır, direkt gönder'}</span>
            </button>
            <button
              type="button"
              className="reka-voice-prompt-btn reka-voice-prompt-btn--yes"
              disabled={sending}
              onClick={() => setPhase('effects')}
            >
              <Music2 size={15} aria-hidden="true" />
              <span>Evet, efekt seç</span>
            </button>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <>
      <div className={`reka-quick-voice-bar reka-quick-voice-bar--${variant}`}>
        {phase === 'error' ? (
          <div className="reka-quick-voice-err">
            <span>{errorText || 'Ses kaydı başlatılamadı.'}</span>
            <button type="button" onClick={handleCancelAll}>
              Kapat
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="reka-quick-voice-trash"
              disabled={sending}
              onClick={handleCancelAll}
              aria-label="Ses kaydını iptal et"
            >
              <Trash2 size={17} />
            </button>

            <div className="reka-quick-voice-timer">
              <span className="reka-quick-voice-dot" aria-hidden="true" />
              <span>
                {phase === 'requesting'
                  ? 'Başlatılıyor...'
                  : `${formatSec(elapsedSec)} / ${formatSec(maxDurationSec)}`}
              </span>
            </div>

            <div className="reka-quick-voice-wave" aria-hidden="true">
              {liveBars.map((amp, i) => (
                <span
                  key={i}
                  className="reka-quick-voice-wave-bar"
                  style={{ height: `${Math.max(18, Math.min(100, amp))}%` }}
                />
              ))}
            </div>

            <button
              type="button"
              className="reka-quick-voice-send"
              disabled={phase !== 'recording' || sending}
              onClick={() => void finalizeAndAskEffect()}
              aria-label={sendLabel}
              title={sendLabel}
            >
              {sending ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
            </button>
          </>
        )}
      </div>

      {promptModal &&
        (typeof document !== 'undefined' ? createPortal(promptModal, document.body) : promptModal)}

      <VoiceEffectsSheet
        open={phase === 'effects'}
        mode="voice_note"
        activeEffectId={activeEffectId}
        processingEffectId={processingEffectId}
        previewPlaying={previewPlaying}
        sending={sending}
        sendLabel={sendLabel}
        onClose={() => {
          stopPreviewAudio();
          setPhase('prompt');
        }}
        onSelectEffect={(ef) => void handleSelectEffect(ef)}
        onTogglePlayPreview={handleTogglePreview}
        onApplyAndSend={() => void handleConfirmSend(false)}
      />
    </>
  );
});
