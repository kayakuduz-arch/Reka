import { Lock, Mic, Music2, Pause, Play, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { CHAT_MEDIA_LIMITS } from '../../services/messagingAdapters';
import { getChatThemeSurface, getChatThemeSurfaceCssVars } from '../../services/chatThemeSurfaces';
import {
  applyVoiceEffectToBlob,
  getVoiceEffect,
  type ProcessedVoiceResult,
  type VoiceEffectDef,
} from '../../services/voiceEffects';
import type { ChatThemeId } from '../../types/messaging';
import { getLanguageInfo } from '../../services/translationService';
import { VoiceEffectsSheet } from './VoiceEffectsSheet';
import {
  acquireRobustAvStream,
  cancelNativeVoiceRecording,
  getNativeVoiceAmplitude,
  isNativeVoiceRecorderAvailable,
  pauseNativeVoiceRecording,
  resetNativeAudioRouting,
  resumeNativeVoiceRecording,
  startNativeVoiceRecording,
  stopNativeVoiceRecording,
} from '../../utils/mediaDeviceSettings';
import { dataUrlToBlob } from '../../utils/nativeMediaPicker';

interface VoiceRecorderBarProps {
  onCancel: () => void;
  onSendVoice: (payload: {
    blob: Blob;
    mimeType: string;
    ext: string;
    durationMs: number;
    waveform: number[];
    transcript?: string;
  }) => Promise<void>;
  onRecordingStateChange?: (recording: boolean) => void;
  themeId?: ChatThemeId;
}

function formatDurationSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function pickSupportedAudioMime(): { recorderMime?: string; cleanMime: string; ext: string } {
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    const candidates: Array<{ mime: string; clean: string; ext: string }> = [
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

export function VoiceRecorderBar({
  onCancel,
  onSendVoice,
  onRecordingStateChange,
  themeId,
}: VoiceRecorderBarProps) {
  const voiceThemeSurface = getChatThemeSurface(themeId);
  const voiceThemeVars = getChatThemeSurfaceCssVars(themeId);
  const { appLanguage } = useLanguage();
  const [phase, setPhase] = useState<'requesting' | 'recording' | 'paused' | 'preview' | 'error'>(
    'requesting'
  );
  const [locked, setLocked] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(28).fill(12));
  const [sending, setSending] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [effectsSheetOpen, setEffectsSheetOpen] = useState(false);
  const [activeEffectId, setActiveEffectId] = useState<string | null>(null);
  const [processingEffectId, setProcessingEffectId] = useState<string | null>(null);
  const pendingAutoPlayRef = useRef(false);
  const originalBlobRef = useRef<{ blob: Blob; mimeType: string; ext: string; durationMs: number } | null>(null);
  const effectCacheRef = useRef<Map<string, ProcessedVoiceResult>>(new Map());

  const onRecordingStateChangeRef = useRef(onRecordingStateChange);
  useEffect(() => {
    onRecordingStateChangeRef.current = onRecordingStateChange;
  }, [onRecordingStateChange]);

  const useNativeRef = useRef(false);
  const nativeActiveRef = useRef(false);
  const nativePausedRef = useRef(false);
  const ampPollRef = useRef<number | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const waveformSamplesRef = useRef<number[]>([]);
  const finalBlobRef = useRef<{ blob: Blob; mimeType: string; ext: string } | null>(null);
  const elapsedMsRef = useRef(0);
  const lastTickRef = useRef(0);
  const startedOnceRef = useRef(false);
  const speechRecRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const speechActiveRef = useRef(false);
  const transcriptFinalRef = useRef('');
  const transcriptInterimRef = useRef('');

  const stopSpeechCapture = useCallback(() => {
    speechActiveRef.current = false;
    const sr = speechRecRef.current;
    speechRecRef.current = null;
    if (sr) {
      try {
        sr.stop();
      } catch {
        // ignore
      }
    }
  }, []);

  const startSpeechCapture = useCallback(() => {
    // Android yerel MediaRecorder mikrofonu tek başına tuttuğu için WebView SpeechRecognition çakışır;
    // Android'de transkript mesaj açıldığında doğrudan ses dosyasından çözülür.
    if (useNativeRef.current) return;
    try {
      type BrowserSpeechRecognition = {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort?: () => void;
      };
      const w = window as unknown as {
        SpeechRecognition?: new () => BrowserSpeechRecognition;
        webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
      };
      const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!SpeechRec) return;
      stopSpeechCapture();
      speechActiveRef.current = true;
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = getLanguageInfo(appLanguage).speechLocale;
      rec.onresult = (ev) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const chunk = ev.results[i]?.[0]?.transcript || '';
          if (ev.results[i]?.isFinal) finalPart += `${chunk} `;
          else interimPart += chunk;
        }
        if (finalPart) {
          transcriptFinalRef.current = `${transcriptFinalRef.current} ${finalPart}`.trim();
        }
        transcriptInterimRef.current = interimPart.trim();
      };
      rec.onerror = () => {
        // Donanım mikrofonu tek kanallıysa sessizce yoksay
      };
      rec.onend = () => {
        // Kayıt hala sürüyorsa kısa duraksamadan sonra tanımayı otomatik devam ettir
        if (speechActiveRef.current && recorderRef.current?.state === 'recording') {
          try {
            rec.start();
          } catch {
            // ignore
          }
        }
      };
      rec.start();
      speechRecRef.current = rec;
    } catch {
      // Desteklenmiyorsa sessizce atla
    }
  }, [appLanguage, stopSpeechCapture]);

  const cleanupHardware = useCallback(() => {
    stopSpeechCapture();
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (ampPollRef.current) clearInterval(ampPollRef.current);
    ampPollRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;

    if (nativeActiveRef.current) {
      nativeActiveRef.current = false;
      nativePausedRef.current = false;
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
    onRecordingStateChangeRef.current?.(false);
  }, []);

  const sampleAmplitudeLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);

    let sumSq = 0;
    for (let i = 0; i < data.length; i += 1) {
      const normalized = (data[i] - 128) / 128;
      sumSq += normalized * normalized;
    }
    const rms = Math.sqrt(sumSq / data.length);
    const barLevel = Math.min(100, Math.max(8, Math.round(rms * 340)));

    waveformSamplesRef.current.push(barLevel);
    setLiveBars((prev) => [...prev.slice(1), barLevel]);

    rafRef.current = requestAnimationFrame(sampleAmplitudeLoop);
  }, []);

  const stopNativeToFinalBlob = useCallback(async () => {
    if (ampPollRef.current) clearInterval(ampPollRef.current);
    ampPollRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (!nativeActiveRef.current) return null;

    nativeActiveRef.current = false;
    nativePausedRef.current = false;
    const res = await stopNativeVoiceRecording();
    const blob = dataUrlToBlob(res.dataUrl, res.mimeType || 'audio/mp4');
    elapsedMsRef.current = Math.max(elapsedMsRef.current, res.durationMs || 600);
    const out = {
      blob,
      mimeType: res.mimeType || 'audio/mp4',
      ext: res.ext || 'm4a',
    };
    finalBlobRef.current = out;
    if (!originalBlobRef.current) {
      originalBlobRef.current = { ...out, durationMs: elapsedMsRef.current };
    }
    onRecordingStateChangeRef.current?.(false);
    return out;
  }, []);

  const stopToPreview = useCallback(() => {
    stopSpeechCapture();
    if (useNativeRef.current) {
      if (!nativeActiveRef.current) return;
      void stopNativeToFinalBlob()
        .then((data) => {
          if (!data) return;
          const url = URL.createObjectURL(data.blob);
          setPreviewUrl(url);
          setPhase('preview');
        })
        .catch((err) => {
          setErrorText(err instanceof Error ? err.message : 'Ses kaydı sonlandırılamadı.');
          setPhase('error');
        });
      return;
    }

    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    try {
      if (rec.state === 'recording') rec.requestData();
    } catch {
      // ignore
    }
    rec.stop();
  }, [stopNativeToFinalBlob]);

  // Yalnızca bileşen açıldığında 1 kez başlat — parent yeniden render olduğunda kaydı ASLA başa sarma!
  useEffect(() => {
    if (startedOnceRef.current) return;
    startedOnceRef.current = true;
    let cancelled = false;

    const startRecording = async () => {
      // 1) Android APK'da %100 Yerel Donanım MediaRecorder (AudioSource.MIC -> AAC .m4a)
      if (isNativeVoiceRecorderAvailable()) {
        try {
          useNativeRef.current = true;
          await startNativeVoiceRecording();
          if (cancelled) {
            await cancelNativeVoiceRecording();
            return;
          }
          nativeActiveRef.current = true;
          nativePausedRef.current = false;
          waveformSamplesRef.current = [];
          elapsedMsRef.current = 0;
          lastTickRef.current = Date.now();
          setPhase('recording');
          onRecordingStateChangeRef.current?.(true);
          startSpeechCapture();

          timerRef.current = window.setInterval(() => {
            if (!nativeActiveRef.current || nativePausedRef.current) return;
            const now = Date.now();
            elapsedMsRef.current += now - lastTickRef.current;
            lastTickRef.current = now;
            const secs = Math.floor(elapsedMsRef.current / 1000);
            setElapsedSec(secs);
            if (secs >= CHAT_MEDIA_LIMITS.MAX_VOICE_DURATION_SEC) {
              stopToPreview();
            }
          }, 250);

          ampPollRef.current = window.setInterval(() => {
            if (!nativeActiveRef.current || nativePausedRef.current) return;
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
          // Yerel kaydedici beklenmedik bir hata verirse Web MediaRecorder yoluna düş
        }
      }

      // 2) Tarayıcı / Web Fallback: MediaRecorder
      if (typeof MediaRecorder === 'undefined') {
        setErrorText('Bu cihaz mikrofon kaydını desteklemiyor.');
        setPhase('error');
        return;
      }

      try {
        const stream = await acquireRobustAvStream({
          audio: true,
          video: false,
          inCall: false,
        });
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
            if (ctx.state === 'suspended') {
              void ctx.resume().catch(() => {});
            }
            audioCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            analyserRef.current = analyser;
          } catch {
            // Görsel dalga olmadan da kayıt devam etsin
          }
        }

        const picked = pickSupportedAudioMime();
        let recorder: MediaRecorder;
        try {
          recorder = picked.recorderMime
            ? new MediaRecorder(stream, { mimeType: picked.recorderMime })
            : new MediaRecorder(stream);
        } catch {
          recorder = new MediaRecorder(stream);
        }

        const finalCleanMime = (recorder.mimeType || picked.cleanMime).split(';')[0] || 'audio/webm';
        const finalExt = finalCleanMime.includes('mp4')
          ? 'm4a'
          : finalCleanMime.includes('ogg')
            ? 'ogg'
            : picked.ext;

        recorderRef.current = recorder;
        chunksRef.current = [];
        waveformSamplesRef.current = [];
        elapsedMsRef.current = 0;
        lastTickRef.current = Date.now();

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: finalCleanMime });
          finalBlobRef.current = { blob, mimeType: finalCleanMime, ext: finalExt };
          if (!originalBlobRef.current) {
            originalBlobRef.current = {
              blob,
              mimeType: finalCleanMime,
              ext: finalExt,
              durationMs: Math.max(600, elapsedMsRef.current),
            };
          }
          const url = URL.createObjectURL(blob);
          setPreviewUrl(url);
          setPhase('preview');
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
          }
          onRecordingStateChangeRef.current?.(false);
        };

        recorder.start(250);
        setPhase('recording');
        onRecordingStateChangeRef.current?.(true);
        startSpeechCapture();

        timerRef.current = window.setInterval(() => {
          const rec = recorderRef.current;
          if (!rec || rec.state !== 'recording') return;
          const now = Date.now();
          elapsedMsRef.current += now - lastTickRef.current;
          lastTickRef.current = now;
          const secs = Math.floor(elapsedMsRef.current / 1000);
          setElapsedSec(secs);
          if (secs >= CHAT_MEDIA_LIMITS.MAX_VOICE_DURATION_SEC) {
            stopToPreview();
          }
        }, 250);

        if (analyserRef.current) {
          rafRef.current = requestAnimationFrame(sampleAmplitudeLoop);
        }
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        setErrorText(
          name === 'NotAllowedError'
            ? 'Mikrofon izni verilmedi. Sesli mesaj kaydetmek için uygulama ayarlarından mikrofon iznini aç.'
            : 'Mikrofon başlatılamadı. Başka bir uygulama mikrofonu kullanıyor olabilir.'
        );
        setPhase('error');
      }
    };

    void startRecording();

    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        if (nativeActiveRef.current || recorderRef.current?.state === 'recording') {
          stopToPreview();
        }
      }
    };
    document.addEventListener('visibilitychange', onHidden);

    return () => {
      cancelled = true;
      startedOnceRef.current = false;
      document.removeEventListener('visibilitychange', onHidden);
      cleanupHardware();
    };
  }, [cleanupHardware, sampleAmplitudeLoop, stopToPreview]);

  useEffect(() => {
    if (previewUrl && pendingAutoPlayRef.current) {
      pendingAutoPlayRef.current = false;
      const audio = previewAudioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.load();
        void audio
          .play()
          .then(() => setPreviewPlaying(true))
          .catch(() => setPreviewPlaying(false));
      }
    }
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleOpenVoiceEffects = async () => {
    if (sending) return;
    if (phase === 'preview' && (originalBlobRef.current || finalBlobRef.current)) {
      if (!originalBlobRef.current && finalBlobRef.current) {
        originalBlobRef.current = {
          ...finalBlobRef.current,
          durationMs: Math.max(600, elapsedMsRef.current),
        };
      }
      setEffectsSheetOpen(true);
      return;
    }

    // Duraklatılmış kaydı efekt önizlemesi için sonlandırıp dosyaya dönüştür
    if (phase === 'paused') {
      try {
        stopSpeechCapture();
        if (useNativeRef.current && nativeActiveRef.current) {
          const data = await stopNativeToFinalBlob();
          if (!data || data.blob.size === 0) return;
          setPreviewUrl(URL.createObjectURL(data.blob));
          setPhase('preview');
          setEffectsSheetOpen(true);
          return;
        }
        const rec = recorderRef.current;
        if (rec && rec.state !== 'inactive') {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
          if (timerRef.current) clearInterval(timerRef.current);
          timerRef.current = null;
          await new Promise<void>((resolve) => {
            const origStop = rec.onstop;
            rec.onstop = (ev) => {
              if (origStop) origStop.call(rec, ev);
              resolve();
            };
            rec.stop();
          });
          setEffectsSheetOpen(true);
        }
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Ses efektleri hazırlanamadı.');
        setPhase('error');
      }
    }
  };

  const handleSelectVoiceEffect = async (effect: VoiceEffectDef | null) => {
    const raw = originalBlobRef.current || (finalBlobRef.current
      ? { ...finalBlobRef.current, durationMs: Math.max(600, elapsedMsRef.current) }
      : null);
    if (!raw) return;

    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewPlaying(false);

    if (!effect) {
      finalBlobRef.current = { blob: raw.blob, mimeType: raw.mimeType, ext: raw.ext };
      elapsedMsRef.current = raw.durationMs;
      setElapsedSec(Math.max(1, Math.round(raw.durationMs / 1000)));
      setActiveEffectId(null);
      pendingAutoPlayRef.current = true;
      setPreviewUrl(URL.createObjectURL(raw.blob));
      return;
    }

    const cached = effectCacheRef.current.get(effect.id);
    if (cached) {
      finalBlobRef.current = { blob: cached.blob, mimeType: cached.mimeType, ext: cached.ext };
      elapsedMsRef.current = cached.durationMs;
      setElapsedSec(Math.max(1, Math.round(cached.durationMs / 1000)));
      setActiveEffectId(effect.id);
      pendingAutoPlayRef.current = true;
      setPreviewUrl(URL.createObjectURL(cached.blob));
      return;
    }

    setProcessingEffectId(effect.id);
    try {
      const processed = await applyVoiceEffectToBlob(raw.blob, effect);
      effectCacheRef.current.set(effect.id, processed);
      finalBlobRef.current = {
        blob: processed.blob,
        mimeType: processed.mimeType,
        ext: processed.ext,
      };
      elapsedMsRef.current = processed.durationMs;
      setElapsedSec(Math.max(1, Math.round(processed.durationMs / 1000)));
      setActiveEffectId(effect.id);
      pendingAutoPlayRef.current = true;
      setPreviewUrl(URL.createObjectURL(processed.blob));
    } catch {
      // Hata durumunda orijinal sesi koru
    } finally {
      setProcessingEffectId(null);
    }
  };

  const handleTogglePause = () => {
    if (useNativeRef.current && nativeActiveRef.current) {
      if (!nativePausedRef.current) {
        void pauseNativeVoiceRecording().then((ok) => {
          if (ok) {
            nativePausedRef.current = true;
            setPhase('paused');
          } else {
            stopToPreview();
          }
        });
      } else {
        void resumeNativeVoiceRecording().then((ok) => {
          if (ok) {
            lastTickRef.current = Date.now();
            nativePausedRef.current = false;
            setPhase('recording');
          }
        });
      }
      return;
    }

    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      try {
        rec.pause();
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        setPhase('paused');
      } catch {
        stopToPreview();
      }
    } else if (rec.state === 'paused') {
      lastTickRef.current = Date.now();
      rec.resume();
      if (analyserRef.current) {
        rafRef.current = requestAnimationFrame(sampleAmplitudeLoop);
      }
      setPhase('recording');
    }
  };

  const handleCancelAll = () => {
    cleanupHardware();
    onCancel();
  };

  const buildCompactWaveform = (): number[] => {
    const samples = waveformSamplesRef.current;
    if (samples.length === 0) return liveBars;
    const target = 32;
    const bucket = Math.max(1, Math.floor(samples.length / target));
    const out: number[] = [];
    for (let i = 0; i < target; i += 1) {
      const slice = samples.slice(i * bucket, (i + 1) * bucket);
      const avg = slice.length
        ? Math.round(slice.reduce((a, b) => a + b, 0) / slice.length)
        : 12;
      out.push(Math.min(100, Math.max(8, avg)));
    }
    return out;
  };

  const handleSend = async () => {
    if (sending) return;
    setSending(true);
    try {
      if (useNativeRef.current && nativeActiveRef.current) {
        await stopNativeToFinalBlob();
      } else if (phase === 'recording' || phase === 'paused') {
        const rec = recorderRef.current;
        if (rec && rec.state !== 'inactive') {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
          if (timerRef.current) clearInterval(timerRef.current);
          timerRef.current = null;
          if (rec.state === 'recording') {
            const now = Date.now();
            elapsedMsRef.current += Math.max(0, now - lastTickRef.current);
            try {
              rec.requestData();
            } catch {
              // ignore
            }
          }
          await new Promise<void>((resolve) => {
            const origStop = rec.onstop;
            rec.onstop = (ev) => {
              if (origStop) origStop.call(rec, ev);
              resolve();
            };
            rec.stop();
          });
        }
      }

      const finalData = finalBlobRef.current;
      if (!finalData || finalData.blob.size === 0) {
        setErrorText('Ses kaydı çok kısa veya boş. Lütfen en az 1 saniye konuş.');
        setPhase('error');
        setSending(false);
        return;
      }

      stopSpeechCapture();
      const capturedTranscript = `${transcriptFinalRef.current} ${transcriptInterimRef.current}`
        .replace(/\s+/g, ' ')
        .trim();

      await onSendVoice({
        blob: finalData.blob,
        mimeType: finalData.mimeType,
        ext: finalData.ext,
        durationMs: Math.max(600, elapsedMsRef.current),
        waveform: buildCompactWaveform(),
        transcript: capturedTranscript || undefined,
      });
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Sesli mesaj gönderilemedi.');
      setPhase('error');
    } finally {
      setSending(false);
    }
  };

  const togglePreviewPlay = () => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (previewPlaying) {
      audio.pause();
      setPreviewPlaying(false);
    } else {
      void audio.play().then(() => setPreviewPlaying(true)).catch(() => setPreviewPlaying(false));
    }
  };

  if (phase === 'error') {
    return (
      <div
        className={`reka-voice-bar reka-voice-bar--error reka-voice-bar--themed ${
          voiceThemeSurface.isDark ? 'reka-voice-bar--dark' : 'reka-voice-bar--light'
        }`}
        style={voiceThemeVars}
        role="alert"
      >
        <span className="reka-voice-error-text">{errorText}</span>
        <button
          type="button"
          className="reka-msg-icon-btn"
          onClick={handleCancelAll}
          aria-label="Kapat"
        >
          <Trash2 size={18} />
        </button>
      </div>
    );
  }

  const activeVoiceEffect = getVoiceEffect(activeEffectId);
  const showVoiceEffectsFab = phase === 'paused' || phase === 'preview';

  return (
    <div className="reka-voice-bar-shell">
      {/* Kayıt durdurulduğunda / önizlemede sağ üstte beliren, aktif sohbet temasına uyumlu Ses Efektleri butonu */}
      {showVoiceEffectsFab && (
        <button
          type="button"
          className={`reka-voice-effects-fab ${
            voiceThemeSurface.isDark ? 'reka-voice-effects-fab--dark' : 'reka-voice-effects-fab--light'
          } ${activeVoiceEffect ? 'reka-voice-effects-fab--active' : ''}`}
          style={voiceThemeVars}
          onClick={() => void handleOpenVoiceEffects()}
          aria-label="Ses efektleri (30 efekt)"
          title={
            activeVoiceEffect
              ? `Ses efekti: ${activeVoiceEffect.label}`
              : 'Ses efektleri (30 efekt)'
          }
        >
          <Music2 size={20} aria-hidden="true" />
          {activeVoiceEffect && (
            <span className="reka-voice-effects-fab-badge" aria-hidden="true">
              {activeVoiceEffect.icon}
            </span>
          )}
        </button>
      )}

      <div
        className={`reka-voice-bar reka-voice-bar--themed ${
          voiceThemeSurface.isDark ? 'reka-voice-bar--dark' : 'reka-voice-bar--light'
        }`}
        style={voiceThemeVars}
        aria-label="Sesli mesaj kaydedici"
      >
        <button
          type="button"
          className="reka-msg-icon-btn reka-msg-icon-btn--danger"
          onClick={handleCancelAll}
          aria-label="Kaydı iptal et"
        >
          <Trash2 size={18} />
        </button>

        {phase === 'preview' && previewUrl ? (
          <>
            <audio
              ref={previewAudioRef}
              src={previewUrl}
              onEnded={() => setPreviewPlaying(false)}
            />
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={togglePreviewPlay}
              aria-label={previewPlaying ? 'Ön izlemeyi duraklat' : 'Ön izlemeyi dinle'}
            >
              {previewPlaying ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <div className="reka-voice-wave" aria-hidden="true">
              {buildCompactWaveform()
                .slice(0, 20)
                .map((v, i) => (
                  <span key={i} className="reka-voice-wave-bar" style={{ height: `${Math.max(18, v)}%` }} />
                ))}
            </div>
            {activeVoiceEffect && (
              <span className="reka-voice-active-chip" title={activeVoiceEffect.label}>
                {activeVoiceEffect.icon}
              </span>
            )}
            <span className="reka-voice-timer">{formatDurationSec(elapsedSec)}</span>
          </>
        ) : (
          <>
            <span
              className={`reka-voice-dot ${phase === 'recording' ? 'reka-voice-dot--live' : ''}`}
              aria-hidden="true"
            />
            <span className="reka-voice-timer">
              {formatDurationSec(elapsedSec)}
            </span>
            <div className="reka-voice-wave" aria-hidden="true">
              {liveBars.slice(-18).map((v, i) => (
                <span key={i} className="reka-voice-wave-bar" style={{ height: `${Math.max(15, v)}%` }} />
              ))}
            </div>
            <button
              type="button"
              className={`reka-msg-icon-btn ${locked ? 'reka-msg-icon-btn--active' : ''}`}
              onClick={() => setLocked((v) => !v)}
              aria-label="Kaydı kilitle"
              title="Kayıt kilitli"
            >
              <Lock size={15} />
            </button>
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={handleTogglePause}
              aria-label={phase === 'recording' ? 'Duraklat' : 'Kayda devam et'}
            >
              {phase === 'recording' ? <Pause size={17} /> : <Mic size={17} />}
            </button>
            <button
              type="button"
              className="reka-voice-preview-btn"
              onClick={stopToPreview}
            >
              Dinle
            </button>
          </>
        )}

        <button
          type="button"
          className="reka-chat-send-btn"
          disabled={sending || Boolean(processingEffectId) || phase === 'requesting'}
          onClick={() => void handleSend()}
          aria-label="Sesli mesajı gönder"
        >
          <Send size={17} />
        </button>
      </div>

      {/* 30 Ses Efekti (Voice Mod) Alt Sayfası */}
      <VoiceEffectsSheet
        open={effectsSheetOpen}
        chatThemeId={themeId}
        activeEffectId={activeEffectId}
        processingEffectId={processingEffectId}
        previewPlaying={previewPlaying}
        sending={sending}
        onClose={() => {
          if (previewAudioRef.current) {
            previewAudioRef.current.pause();
            setPreviewPlaying(false);
          }
          setEffectsSheetOpen(false);
        }}
        onSelectEffect={(ef) => void handleSelectVoiceEffect(ef)}
        onTogglePlayPreview={togglePreviewPlay}
        onApplyAndSend={() => {
          if (previewAudioRef.current) {
            previewAudioRef.current.pause();
            setPreviewPlaying(false);
          }
          setEffectsSheetOpen(false);
          void handleSend();
        }}
      />
    </div>
  );
}
