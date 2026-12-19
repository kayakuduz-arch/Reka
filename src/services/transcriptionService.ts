import {
  getLanguageInfo,
  type AppLanguageCode,
} from './translationService';
import {
  isNativeAudioControlAvailable,
  transcribeAudioFileNative,
} from '../utils/mediaDeviceSettings';

const TRANSCRIPT_CACHE_KEY = 'reka_voice_transcripts_v1';
const MAX_CACHE_ENTRIES = 300;
const TARGET_SAMPLE_RATE = 16000;
const CDN_BASE = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/';
const CDN_ENTRY = `${CDN_BASE}transformers.min.js`;

const WHISPER_LANG_MAP: Record<AppLanguageCode, string> = {
  tr: 'turkish',
  az: 'azerbaijani',
  ru: 'russian',
  de: 'german',
  en: 'english',
  zh: 'chinese',
  ko: 'korean',
};

const memoryCache = new Map<string, string>();
let diskLoaded = false;

function ensureDiskLoaded(): void {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    const raw = localStorage.getItem(TRANSCRIPT_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim()) {
          memoryCache.set(k, v.trim());
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistDiskCache(): void {
  try {
    const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHE_ENTRIES);
    const obj: Record<string, string> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    localStorage.setItem(TRANSCRIPT_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore quota errors
  }
}

export function getCachedVoiceTranscript(
  messageId: string,
  storagePath?: string | null
): string | null {
  ensureDiskLoaded();
  if (messageId) {
    const byMsg = memoryCache.get(`msg:${messageId}`);
    if (byMsg) return byMsg;
  }
  if (storagePath) {
    const byPath = memoryCache.get(`path:${storagePath}`);
    if (byPath) return byPath;
  }
  return null;
}

export function saveCachedVoiceTranscript(
  messageId: string,
  storagePath: string | null | undefined,
  transcript: string
): void {
  const clean = transcript.trim();
  if (!clean) return;
  ensureDiskLoaded();
  if (messageId) memoryCache.set(`msg:${messageId}`, clean);
  if (storagePath) memoryCache.set(`path:${storagePath}`, clean);
  persistDiskCache();
}

export async function decodeAudioUrlToFloat32_16k(audioUrl: string): Promise<Float32Array> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 25_000);
  let arrayBuffer: ArrayBuffer;
  try {
    const res = await fetch(audioUrl, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Ses dosyası indirilemedi (HTTP ${res.status}).`);
    }
    arrayBuffer = await res.arrayBuffer();
  } finally {
    window.clearTimeout(timeout);
  }

  if (!arrayBuffer || arrayBuffer.byteLength < 64) {
    throw new Error('Ses dosyası boş.');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Tarayıcı ses çözümlemeyi desteklemiyor.');
  }

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    void ctx.close().catch(() => {});
  }

  const durationSec = decoded.duration;
  if (!Number.isFinite(durationSec) || durationSec <= 0.05) {
    return new Float32Array(0);
  }

  const clampedDuration = Math.min(durationSec, 120);
  const targetFrames = Math.max(1, Math.ceil(clampedDuration * TARGET_SAMPLE_RATE));

  if (typeof OfflineAudioContext !== 'undefined') {
    const offline = new OfflineAudioContext(1, targetFrames, TARGET_SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  }

  const srcRate = decoded.sampleRate;
  const numCh = decoded.numberOfChannels;
  const srcLen = Math.min(decoded.length, Math.floor(clampedDuration * srcRate));
  const mono = new Float32Array(srcLen);
  for (let ch = 0; ch < numCh; ch += 1) {
    const data = decoded.getChannelData(ch);
    for (let i = 0; i < srcLen; i += 1) {
      mono[i] += data[i] / numCh;
    }
  }
  if (srcRate === TARGET_SAMPLE_RATE) return mono;

  const out = new Float32Array(targetFrames);
  const ratio = srcRate / TARGET_SAMPLE_RATE;
  for (let i = 0; i < targetFrames; i += 1) {
    const pos = i * ratio;
    const i0 = Math.min(srcLen - 1, Math.floor(pos));
    const i1 = Math.min(srcLen - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = mono[i0] * (1 - frac) + mono[i1] * frac;
  }
  return out;
}

interface WorkerPendingJob {
  resolve: (text: string | null) => void;
  reject: (err: Error) => void;
  onStatus?: (label: string) => void;
}

let whisperWorker: Worker | null = null;
const pendingJobs = new Map<string, WorkerPendingJob>();
let jobSeq = 0;

function getWhisperWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (whisperWorker) return whisperWorker;
  try {
    const w = new Worker(new URL('../workers/whisperWorker.ts', import.meta.url), {
      type: 'module',
    });
    w.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as {
        type?: string;
        id?: string;
        percent?: number;
        stage?: string;
        transcript?: string | null;
        error?: string;
      };
      if (!msg?.id) return;
      const job = pendingJobs.get(msg.id);
      if (!job) return;

      if (msg.type === 'progress' && typeof msg.percent === 'number') {
        job.onStatus?.(`Ses modeli indiriliyor (%${msg.percent})...`);
      } else if (msg.type === 'status' && msg.stage === 'loading_engine') {
        job.onStatus?.('Ses motoru hazırlanıyor...');
      } else if (msg.type === 'status' && msg.stage === 'transcribing') {
        job.onStatus?.('Metne çevriliyor...');
      } else if (msg.type === 'result') {
        pendingJobs.delete(msg.id);
        job.resolve(
          typeof msg.transcript === 'string' && msg.transcript.trim()
            ? msg.transcript.trim()
            : null
        );
      } else if (msg.type === 'error') {
        pendingJobs.delete(msg.id);
        job.reject(new Error(msg.error || 'Ses metne çevrilemedi.'));
      }
    };
    w.onerror = () => {
      whisperWorker = null;
      for (const [id, job] of pendingJobs.entries()) {
        pendingJobs.delete(id);
        job.reject(new Error('worker_failed'));
      }
    };
    whisperWorker = w;
    return w;
  } catch {
    return null;
  }
}

async function runWhisperViaWorker(
  pcm16k: Float32Array,
  whisperLang: string,
  onStatus?: (label: string) => void
): Promise<string | null> {
  const worker = getWhisperWorker();
  if (!worker) {
    return runWhisperOnMainThread(pcm16k, whisperLang, onStatus);
  }

  try {
    return await new Promise<string | null>((resolve, reject) => {
      const id = `stt-${++jobSeq}-${Date.now()}`;
      const timer = window.setTimeout(() => {
        if (pendingJobs.delete(id)) {
          reject(new Error('Ses çözme zaman aşımına uğradı. Lütfen tekrar dene.'));
        }
      }, 90_000);
      pendingJobs.set(id, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
        onStatus,
      });
      const copy = new Float32Array(pcm16k);
      worker.postMessage(
        { type: 'transcribe', id, audio: copy, language: whisperLang },
        [copy.buffer]
      );
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (
      msg === 'worker_failed' ||
      msg.toLowerCase().includes('import') ||
      msg.toLowerCase().includes('worker')
    ) {
      return runWhisperOnMainThread(pcm16k, whisperLang, onStatus);
    }
    throw err;
  }
}

let mainThreadPipelinePromise: Promise<unknown> | null = null;

async function runWhisperOnMainThread(
  pcm16k: Float32Array,
  whisperLang: string,
  onStatus?: (label: string) => void
): Promise<string | null> {
  onStatus?.('Ses motoru hazırlanıyor...');
  const mod = (await import(/* @vite-ignore */ CDN_ENTRY)) as {
    env: {
      allowLocalModels: boolean;
      useBrowserCache: boolean;
      backends?: {
        onnx?: {
          wasm?: {
            numThreads?: number;
            proxy?: boolean;
            wasmPaths?: string;
          };
        };
      };
    };
    pipeline: (
      task: string,
      model: string,
      opts?: Record<string, unknown>
    ) => Promise<unknown>;
  };

  mod.env.allowLocalModels = false;
  mod.env.useBrowserCache = true;
  if (mod.env.backends?.onnx?.wasm) {
    mod.env.backends.onnx.wasm.numThreads = 1;
    mod.env.backends.onnx.wasm.proxy = false;
    mod.env.backends.onnx.wasm.wasmPaths = CDN_BASE;
  }

  if (!mainThreadPipelinePromise) {
    mainThreadPipelinePromise = mod
      .pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: (ev: { status?: string; progress?: number }) => {
          if (ev?.status === 'progress' && typeof ev.progress === 'number') {
            onStatus?.(
              `Ses modeli indiriliyor (%${Math.max(1, Math.min(99, Math.round(ev.progress)))})...`
            );
          }
        },
      })
      .catch(() =>
        mod.pipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny', {
          device: 'wasm',
          dtype: 'q8',
        })
      );
  }

  let pipe: (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text?: string }>;
  try {
    pipe = (await mainThreadPipelinePromise) as typeof pipe;
  } catch (err) {
    mainThreadPipelinePromise = null;
    throw err;
  }

  onStatus?.('Metne çevriliyor...');
  const res = await pipe(pcm16k, {
    language: whisperLang,
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: false,
  });
  const text = (res?.text || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

const inFlightTranscriptions = new Map<string, Promise<string | null>>();

export interface TranscribeVoiceOptions {
  messageId: string;
  storagePath?: string | null;
  audioUrl: string;
  language: AppLanguageCode;
  onStatus?: (label: string) => void;
}

/**
 * Sesli mesajı altyazıya (metne) çevirir (0 KB APK yükü):
 * 1) Yerel önbellek kontrolü (anında)
 * 2) Android 13+ cihaz içi yerleşik SpeechRecognizer (dil paketi kuruluysa anında)
 * 3) Hafif CDN Whisper-Tiny WASM Web Worker (ilk kullanımda indirilir ve önbelleklenir)
 */
export async function transcribeVoiceMessage(
  opts: TranscribeVoiceOptions
): Promise<string | null> {
  const cached = getCachedVoiceTranscript(opts.messageId, opts.storagePath);
  if (cached) return cached;

  const inflightKey = opts.messageId || opts.audioUrl;
  const existing = inFlightTranscriptions.get(inflightKey);
  if (existing) return existing;

  const task = (async (): Promise<string | null> => {
    const langInfo = getLanguageInfo(opts.language);

    // 1) Android 13+ cihaz içi dil paketi kuruluysa yerel motorla anında çöz
    if (isNativeAudioControlAvailable()) {
      opts.onStatus?.('Ses analiz ediliyor...');
      const nativeText = await transcribeAudioFileNative(
        opts.audioUrl,
        langInfo.speechLocale
      );
      if (nativeText) {
        saveCachedVoiceTranscript(opts.messageId, opts.storagePath, nativeText);
        return nativeText;
      }
    }

    // 2) Evrensel hafif CDN Whisper-Tiny WASM (Web + tüm Android sürümleri)
    opts.onStatus?.('Ses çözümleniyor...');
    const pcm16k = await decodeAudioUrlToFloat32_16k(opts.audioUrl);
    if (pcm16k.length < 400) {
      throw new Error('Ses kaydı çok kısa veya boş.');
    }

    let peak = 0;
    for (let i = 0; i < pcm16k.length; i += 8) {
      const v = Math.abs(pcm16k[i]);
      if (v > peak) peak = v;
    }
    if (peak < 0.002) {
      throw new Error('Ses kaydında konuşma algılanamadı.');
    }

    const whisperLang = WHISPER_LANG_MAP[opts.language] || 'turkish';
    const text = await runWhisperViaWorker(pcm16k, whisperLang, opts.onStatus);
    if (text) {
      saveCachedVoiceTranscript(opts.messageId, opts.storagePath, text);
      return text;
    }
    throw new Error('Ses kaydında konuşma algılanamadı.');
  })();

  inFlightTranscriptions.set(inflightKey, task);
  try {
    return await task;
  } finally {
    inFlightTranscriptions.delete(inflightKey);
  }
}
