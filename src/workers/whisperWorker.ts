/**
 * Sıfır APK şişirmesi yapan hafif Whisper Web Worker'ı.
 * @huggingface/transformers@3.5.2 (175 KB) ve ONNX WASM (~2.9 MB) yalnızca
 * ilk transkript tıklamasında jsDelivr CDN'den yüklenir ve tarayıcı önbelleğinde saklanır.
 */

const CDN_BASE = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2/dist/';
const CDN_ENTRY = `${CDN_BASE}transformers.min.js`;

const MODEL_CANDIDATES = [
  'onnx-community/whisper-base',
  'onnx-community/whisper-tiny',
] as const;

type AsrFn = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{ text?: string } | Array<{ text?: string }>>;

interface TransformersModule {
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
    options?: Record<string, unknown>
  ) => Promise<AsrFn>;
}

let activePipeline: AsrFn | null = null;
let loadingPromise: Promise<AsrFn> | null = null;

interface TranscribeRequest {
  type: 'transcribe';
  id: string;
  audio: Float32Array;
  language?: string;
}

interface ProgressPayload {
  status?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

async function getOrLoadPipeline(requestId: string): Promise<AsrFn> {
  if (activePipeline) return activePipeline;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    self.postMessage({ type: 'status', id: requestId, stage: 'loading_engine' });
    const mod = (await import(/* @vite-ignore */ CDN_ENTRY)) as TransformersModule;

    mod.env.allowLocalModels = false;
    mod.env.useBrowserCache = true;
    if (mod.env.backends?.onnx?.wasm) {
      mod.env.backends.onnx.wasm.numThreads = 1;
      mod.env.backends.onnx.wasm.proxy = false;
      mod.env.backends.onnx.wasm.wasmPaths = CDN_BASE;
    }

    let lastErr: unknown = null;
    for (const modelId of MODEL_CANDIDATES) {
      try {
        const fileStats = new Map<string, { loaded: number; total: number }>();
        let lastSentPct = 0;
        const pipe = await mod.pipeline('automatic-speech-recognition', modelId, {
          device: 'wasm',
          dtype: 'q8',
          progress_callback: (ev: ProgressPayload) => {
            if (!ev) return;
            if (ev.file && typeof ev.loaded === 'number' && typeof ev.total === 'number' && ev.total > 0) {
              fileStats.set(ev.file, { loaded: ev.loaded, total: ev.total });
              let loadedSum = 0;
              let totalSum = 0;
              for (const st of fileStats.values()) {
                loadedSum += st.loaded;
                totalSum += st.total;
              }
              const pct = Math.max(1, Math.min(99, Math.round((loadedSum / totalSum) * 100)));
              if (pct > lastSentPct) {
                lastSentPct = pct;
                self.postMessage({ type: 'progress', id: requestId, percent: pct });
              }
            } else if (ev.status === 'progress' && typeof ev.progress === 'number') {
              const pct = Math.max(1, Math.min(99, Math.round(ev.progress)));
              if (pct > lastSentPct) {
                lastSentPct = pct;
                self.postMessage({ type: 'progress', id: requestId, percent: pct });
              }
            }
          },
        });
        activePipeline = pipe;
        return activePipeline;
      } catch (err) {
        lastErr = err;
      }
    }

    throw lastErr instanceof Error
      ? lastErr
      : new Error('Ses tanıma modeli indirilemedi.');
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

function cleanWhisperText(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:müzik|music|alkış|applause|sessizlik|silence|blank_audio)\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

self.onmessage = async (event: MessageEvent<TranscribeRequest>) => {
  const data = event.data;
  if (!data || data.type !== 'transcribe') return;

  const { id, audio, language } = data;
  try {
    const transcriber = await getOrLoadPipeline(id);
    self.postMessage({ type: 'status', id, stage: 'transcribing' });

    const runOptions: Record<string, unknown> = {
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: false,
    };
    if (language) {
      runOptions.language = language;
    }

    let output = await transcriber(audio, runOptions);
    let rawText = Array.isArray(output)
      ? output.map((o) => o?.text || '').join(' ')
      : output?.text || '';
    let cleaned = cleanWhisperText(rawText);

    if (!cleaned && language) {
      output = await transcriber(audio, {
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: false,
      });
      rawText = Array.isArray(output)
        ? output.map((o) => o?.text || '').join(' ')
        : output?.text || '';
      cleaned = cleanWhisperText(rawText);
    }

    self.postMessage({
      type: 'result',
      id,
      transcript: cleaned || null,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      id,
      error: err instanceof Error ? err.message : 'Ses metne çevrilemedi.',
    });
  }
};
