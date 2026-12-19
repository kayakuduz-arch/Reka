export type VoiceEffectCategory = 'character' | 'scifi' | 'space' | 'retro';

export interface VoiceEffectDef {
  id: string;
  label: string;
  category: VoiceEffectCategory;
  icon: string;
  desc: string;
  /** Oynatma hızı/perdesi (1.0 = normal, >1 ince/hızlı, <1 kalın/yavaş) */
  rate: number;
  /** Biquad filtre zinciri */
  filters?: Array<{
    type: BiquadFilterType;
    freq: number;
    q?: number;
    gain?: number;
  }>;
  /** Ring modülasyon (robot / şeytan / uzaylı / sayborg) */
  ringMod?: {
    freq: number;
    depth: number; // 0..1
    wave?: OscillatorType;
  };
  /** Ses titremesi / tremolo (yaşlı / su altı / hayalet) */
  tremolo?: {
    freq: number;
    depth: number; // 0..0.9
  };
  /** Distorsiyon / megafon / telsiz / canavar */
  distortion?: number; // 0..100
  /** Retro 8-bit bit-crusher */
  bitcrush?: {
    bits: number; // 3..8
    step: number; // 2..12 sample hold
  };
  /** Yankı / oda / mağara / katedral / stadyum */
  echo?: {
    delaySec: number;
    feedback: number; // 0..0.75
    wet: number; // 0..0.85
    tailSec?: number;
    lpfFreq?: number;
  };
  /** Çoklu koro katmanı */
  chorus?: {
    detunes: number[]; // rate multipliers e.g. [0.985, 1.015]
    delayOffsets: number[]; // seconds
    wet: number;
  };
}

export const VOICE_EFFECT_CATEGORIES: Array<{
  id: 'all' | VoiceEffectCategory;
  label: string;
}> = [
  { id: 'all', label: 'Tümü (30)' },
  { id: 'character', label: 'Karakter' },
  { id: 'scifi', label: 'Bilim Kurgu' },
  { id: 'space', label: 'Mekân' },
  { id: 'retro', label: 'Retro & Eğlence' },
];

export const VOICE_EFFECTS: VoiceEffectDef[] = [
  // ===================== KARAKTER (10) =====================
  {
    id: 'cocuk',
    label: 'Çocuk',
    category: 'character',
    icon: '🧒',
    desc: 'Neşeli, ince çocuk sesi',
    rate: 1.32,
    filters: [
      { type: 'highpass', freq: 210, q: 0.7 },
      { type: 'peaking', freq: 2600, q: 1.1, gain: 5 },
      { type: 'highshelf', freq: 4500, gain: 3 },
    ],
  },
  {
    id: 'bebek',
    label: 'Bebek',
    category: 'character',
    icon: '👶',
    desc: 'Yumuşak ve tiz bebek tonu',
    rate: 1.48,
    filters: [
      { type: 'highpass', freq: 260, q: 0.7 },
      { type: 'peaking', freq: 3100, q: 1.0, gain: 4 },
      { type: 'lowpass', freq: 6200, q: 0.7 },
    ],
  },
  {
    id: 'yasli',
    label: 'Yaşlı',
    category: 'character',
    icon: '👴',
    desc: 'Titrek, dingin ve olgun ton',
    rate: 0.89,
    tremolo: { freq: 6.2, depth: 0.34 },
    filters: [
      { type: 'highpass', freq: 140, q: 0.7 },
      { type: 'peaking', freq: 950, q: 1.4, gain: 4 },
      { type: 'lowpass', freq: 3100, q: 0.8 },
    ],
  },
  {
    id: 'sincap',
    label: 'Sincap',
    category: 'character',
    icon: '🐿️',
    desc: 'Çok ince ve hızlı çizgi karakter',
    rate: 1.68,
    filters: [
      { type: 'highpass', freq: 300, q: 0.7 },
      { type: 'peaking', freq: 3400, q: 1.2, gain: 6 },
    ],
  },
  {
    id: 'helyum',
    label: 'Helyum',
    category: 'character',
    icon: '🎈',
    desc: 'Havalı helyum balonu sesi',
    rate: 1.54,
    filters: [
      { type: 'highpass', freq: 340, q: 0.8 },
      { type: 'peaking', freq: 2200, q: 2.0, gain: 6 },
      { type: 'highshelf', freq: 4000, gain: 4 },
    ],
  },
  {
    id: 'ince_ton',
    label: 'İnce Ton',
    category: 'character',
    icon: '✨',
    desc: 'Doğal parlak ve zarif ince ses',
    rate: 1.18,
    filters: [
      { type: 'highpass', freq: 165, q: 0.7 },
      { type: 'peaking', freq: 2800, q: 1.0, gain: 3.5 },
    ],
  },
  {
    id: 'kalin_ses',
    label: 'Kalın Bas',
    category: 'character',
    icon: '🎙️',
    desc: 'Tok ve derin bariton ses',
    rate: 0.83,
    filters: [
      { type: 'lowshelf', freq: 220, gain: 6 },
      { type: 'peaking', freq: 1800, q: 1.0, gain: 2 },
    ],
  },
  {
    id: 'dev',
    label: 'Dev',
    category: 'character',
    icon: '🗿',
    desc: 'Gürleyen devasa derin ses',
    rate: 0.68,
    filters: [
      { type: 'lowshelf', freq: 200, gain: 9 },
      { type: 'lowpass', freq: 2800, q: 0.7 },
    ],
    echo: { delaySec: 0.14, feedback: 0.34, wet: 0.35, tailSec: 0.9, lpfFreq: 1600 },
  },
  {
    id: 'canavar',
    label: 'Canavar',
    category: 'character',
    icon: '👹',
    desc: 'Kükreyen hırıltılı yaratık',
    rate: 0.64,
    distortion: 48,
    ringMod: { freq: 28, depth: 0.38, wave: 'sawtooth' },
    filters: [
      { type: 'lowshelf', freq: 240, gain: 8 },
      { type: 'lowpass', freq: 2400, q: 0.8 },
    ],
  },
  {
    id: 'fisilti',
    label: 'Fısıltı',
    category: 'character',
    icon: '🤫',
    desc: 'Havalı, gizemli yumuşak fısıltı',
    rate: 0.98,
    filters: [
      { type: 'highpass', freq: 900, q: 0.9 },
      { type: 'peaking', freq: 3200, q: 1.2, gain: 7 },
      { type: 'lowpass', freq: 6500, q: 0.8 },
    ],
    echo: { delaySec: 0.08, feedback: 0.28, wet: 0.32, tailSec: 0.6, lpfFreq: 4200 },
  },

  // ===================== BİLİM KURGU & FANTASTİK (7) =====================
  {
    id: 'robot',
    label: 'Robot',
    category: 'scifi',
    icon: '🤖',
    desc: 'Metalik mekanik robot sesi',
    rate: 1.0,
    ringMod: { freq: 62, depth: 0.78, wave: 'square' },
    filters: [
      { type: 'bandpass', freq: 1400, q: 1.2 },
      { type: 'peaking', freq: 2200, q: 2.2, gain: 6 },
    ],
    echo: { delaySec: 0.025, feedback: 0.45, wet: 0.35, tailSec: 0.35 },
  },
  {
    id: 'sayborg',
    label: 'Sayborg',
    category: 'scifi',
    icon: '🦾',
    desc: 'Fütüristik sibernetik ses',
    rate: 0.94,
    ringMod: { freq: 95, depth: 0.56, wave: 'sawtooth' },
    filters: [
      { type: 'highpass', freq: 180, q: 0.8 },
      { type: 'peaking', freq: 1900, q: 1.8, gain: 5 },
    ],
    echo: { delaySec: 0.042, feedback: 0.42, wet: 0.32, tailSec: 0.45 },
  },
  {
    id: 'uzayli',
    label: 'Uzaylı',
    category: 'scifi',
    icon: '👽',
    desc: 'Dalgalı galaktik uzaylı sinyali',
    rate: 1.16,
    ringMod: { freq: 36, depth: 0.65, wave: 'sine' },
    tremolo: { freq: 11, depth: 0.42 },
    echo: { delaySec: 0.16, feedback: 0.48, wet: 0.44, tailSec: 1.1, lpfFreq: 3200 },
  },
  {
    id: 'seytan',
    label: 'Şeytan',
    category: 'scifi',
    icon: '😈',
    desc: 'Karanlık, yankılı korkunç ton',
    rate: 0.72,
    distortion: 32,
    ringMod: { freq: 42, depth: 0.48, wave: 'triangle' },
    filters: [
      { type: 'lowshelf', freq: 220, gain: 8 },
      { type: 'lowpass', freq: 2900, q: 0.9 },
    ],
    echo: { delaySec: 0.19, feedback: 0.46, wet: 0.42, tailSec: 1.2, lpfFreq: 1800 },
  },
  {
    id: 'karanlik_lord',
    label: 'Karanlık Lord',
    category: 'scifi',
    icon: '🪖',
    desc: 'Zırh maskesi içinden derin ses',
    rate: 0.78,
    distortion: 16,
    filters: [
      { type: 'lowshelf', freq: 180, gain: 7 },
      { type: 'bandpass', freq: 920, q: 1.1 },
      { type: 'peaking', freq: 2400, q: 2.0, gain: 4 },
    ],
    echo: { delaySec: 0.032, feedback: 0.36, wet: 0.28, tailSec: 0.4, lpfFreq: 2000 },
  },
  {
    id: 'hayalet',
    label: 'Hayalet',
    category: 'scifi',
    icon: '👻',
    desc: 'Ürkütücü yankılı ruh fısıltısı',
    rate: 0.88,
    tremolo: { freq: 4.5, depth: 0.38 },
    filters: [
      { type: 'highpass', freq: 380, q: 0.8 },
      { type: 'lowpass', freq: 3400, q: 0.8 },
    ],
    echo: { delaySec: 0.24, feedback: 0.58, wet: 0.56, tailSec: 1.6, lpfFreq: 2400 },
  },
  {
    id: 'koro',
    label: 'Koro',
    category: 'scifi',
    icon: '🎶',
    desc: 'Çok sesli katmanlı koro efekti',
    rate: 1.0,
    chorus: {
      detunes: [0.978, 1.022, 1.045],
      delayOffsets: [0.018, 0.036, 0.055],
      wet: 0.58,
    },
    echo: { delaySec: 0.18, feedback: 0.35, wet: 0.32, tailSec: 1.0, lpfFreq: 4200 },
  },

  // ===================== MEKÂN & SAHNE (6) =====================
  {
    id: 'magara',
    label: 'Mağara',
    category: 'space',
    icon: '🪨',
    desc: 'Derin taş mağara yankısı',
    rate: 0.96,
    filters: [
      { type: 'lowshelf', freq: 220, gain: 4 },
      { type: 'lowpass', freq: 3600, q: 0.7 },
    ],
    echo: { delaySec: 0.26, feedback: 0.56, wet: 0.54, tailSec: 1.7, lpfFreq: 2100 },
  },
  {
    id: 'katedral',
    label: 'Katedral',
    category: 'space',
    icon: '🏛️',
    desc: 'Geniş kubbeli uzun salon yankısı',
    rate: 1.0,
    chorus: {
      detunes: [0.994, 1.006],
      delayOffsets: [0.04, 0.085],
      wet: 0.4,
    },
    echo: { delaySec: 0.31, feedback: 0.62, wet: 0.58, tailSec: 2.0, lpfFreq: 3400 },
  },
  {
    id: 'stadyum',
    label: 'Stadyum',
    category: 'space',
    icon: '🏟️',
    desc: 'Açık hava dev stadyum anonsu',
    rate: 1.0,
    distortion: 14,
    filters: [
      { type: 'highpass', freq: 240, q: 0.8 },
      { type: 'peaking', freq: 2100, q: 1.4, gain: 6 },
    ],
    echo: { delaySec: 0.34, feedback: 0.45, wet: 0.5, tailSec: 1.6, lpfFreq: 2800 },
  },
  {
    id: 'konser',
    label: 'Konser',
    category: 'space',
    icon: '🎤',
    desc: 'Canlı sahne mikrofonu ve yankı',
    rate: 1.0,
    filters: [
      { type: 'lowshelf', freq: 160, gain: 4 },
      { type: 'peaking', freq: 3200, q: 1.1, gain: 4.5 },
    ],
    echo: { delaySec: 0.15, feedback: 0.38, wet: 0.36, tailSec: 1.0, lpfFreq: 4500 },
  },
  {
    id: 'su_alti',
    label: 'Su Altı',
    category: 'space',
    icon: '🫧',
    desc: 'Derin su altı boğuk dalga sesi',
    rate: 0.94,
    tremolo: { freq: 5.5, depth: 0.48 },
    filters: [
      { type: 'lowpass', freq: 520, q: 2.4 },
      { type: 'lowshelf', freq: 180, gain: 6 },
    ],
    echo: { delaySec: 0.12, feedback: 0.38, wet: 0.34, tailSec: 0.8, lpfFreq: 600 },
  },
  {
    id: 'radyo_spikeri',
    label: 'Radyo Spikeri',
    category: 'space',
    icon: '📻',
    desc: 'Sıcak stüdyo yayın mikrofonu',
    rate: 0.96,
    distortion: 8,
    filters: [
      { type: 'highpass', freq: 85, q: 0.7 },
      { type: 'lowshelf', freq: 190, gain: 6.5 },
      { type: 'peaking', freq: 2800, q: 1.1, gain: 4.5 },
      { type: 'highshelf', freq: 6000, gain: 2.5 },
    ],
  },

  // ===================== RETRO & EĞLENCE (7) =====================
  {
    id: 'eski_telefon',
    label: 'Eski Telefon',
    category: 'retro',
    icon: '☎️',
    desc: 'Klasik ahizeli hat sesi',
    rate: 1.0,
    distortion: 22,
    filters: [
      { type: 'highpass', freq: 420, q: 1.1 },
      { type: 'lowpass', freq: 2600, q: 1.1 },
      { type: 'peaking', freq: 1350, q: 1.8, gain: 5 },
    ],
  },
  {
    id: 'telsiz',
    label: 'Telsiz',
    category: 'retro',
    icon: '📟',
    desc: 'Sert frekanslı polis/ekip telsizi',
    rate: 1.0,
    distortion: 58,
    filters: [
      { type: 'highpass', freq: 540, q: 1.4 },
      { type: 'lowpass', freq: 2300, q: 1.4 },
      { type: 'peaking', freq: 1500, q: 2.4, gain: 7 },
    ],
  },
  {
    id: 'megafon',
    label: 'Megafon',
    category: 'retro',
    icon: '📢',
    desc: 'Yüksek sesli sokak megafonu',
    rate: 1.0,
    distortion: 44,
    filters: [
      { type: 'highpass', freq: 480, q: 1.2 },
      { type: 'peaking', freq: 1850, q: 2.0, gain: 9 },
      { type: 'lowpass', freq: 3400, q: 1.0 },
    ],
    echo: { delaySec: 0.11, feedback: 0.22, wet: 0.24, tailSec: 0.5, lpfFreq: 2400 },
  },
  {
    id: 'eski_plak',
    label: 'Eski Plak',
    category: 'retro',
    icon: '💿',
    desc: 'Nostaljik 1950’ler gramofon tonu',
    rate: 0.97,
    tremolo: { freq: 2.2, depth: 0.18 },
    distortion: 16,
    filters: [
      { type: 'highpass', freq: 340, q: 0.9 },
      { type: 'lowpass', freq: 2900, q: 0.9 },
      { type: 'peaking', freq: 1100, q: 1.5, gain: 4 },
    ],
  },
  {
    id: 'retro_8bit',
    label: 'Retro 8-Bit',
    category: 'retro',
    icon: '🕹️',
    desc: 'Atari / piksel oyun karakteri',
    rate: 1.08,
    bitcrush: { bits: 4, step: 6 },
    filters: [
      { type: 'highpass', freq: 200, q: 0.8 },
      { type: 'lowpass', freq: 4200, q: 0.8 },
    ],
  },
  {
    id: 'agir_cekim',
    label: 'Ağır Çekim',
    category: 'retro',
    icon: '🐢',
    desc: 'Dramatik sinematik ağır çekim',
    rate: 0.74,
    filters: [
      { type: 'lowshelf', freq: 220, gain: 3 },
    ],
  },
  {
    id: 'hizli_cekim',
    label: 'Hızlı Çekim',
    category: 'retro',
    icon: '⚡',
    desc: 'Enerjik hızlandırılmış turbo ses',
    rate: 1.34,
    filters: [
      { type: 'highpass', freq: 140, q: 0.7 },
    ],
  },
];

const VOICE_EFFECT_MAP = new Map<string, VoiceEffectDef>(
  VOICE_EFFECTS.map((ef) => [ef.id, ef])
);

export function getVoiceEffect(id?: string | null): VoiceEffectDef | null {
  if (!id) return null;
  return VOICE_EFFECT_MAP.get(id) || null;
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(1, amount) * 1.8;
  const nSamples = 2048;
  const curve = new Float32Array(new ArrayBuffer(nSamples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; i += 1) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function applyBitcrushInPlace(samples: Float32Array, bits: number, step: number): void {
  const levels = Math.pow(2, Math.max(2, Math.min(8, bits))) - 1;
  let held = 0;
  for (let i = 0; i < samples.length; i += 1) {
    if (i % step === 0) {
      held = Math.round(samples[i] * levels) / levels;
    }
    samples[i] = held;
  }
}

function normalizeBufferInPlace(samples: Float32Array): void {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  if (peak < 0.001) return;
  const targetPeak = 0.88;
  const gain = Math.min(3.2, targetPeak / peak);
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i] * gain;
    samples[i] = v > 1 ? 1 : v < -1 ? -1 : v;
  }
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export interface ProcessedVoiceResult {
  blob: Blob;
  mimeType: string;
  ext: string;
  durationMs: number;
}

/**
 * Kaydedilmiş sesli mesaja seçilen Voice Mod efektini gerçek DSP zinciriyle
 * çevrimdışı (OfflineAudioContext) uygular ve tüm cihazlarda çalınan WAV Blob döndürür.
 */
export async function applyVoiceEffectToBlob(
  sourceBlob: Blob,
  effect: VoiceEffectDef
): Promise<ProcessedVoiceResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!AudioCtx || !OfflineCtx) {
    throw new Error('Bu cihazda ses efekti motoru desteklenmiyor.');
  }

  const arrayBuffer = await sourceBlob.arrayBuffer();
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    void decodeCtx.close().catch(() => {});
  }

  // Mono 22050Hz çıktı: insan sesi için net, dosya boyutu küçük (~44 KB/sn)
  const targetSampleRate = 22050;
  const scaledDuration = decoded.duration / Math.max(0.4, effect.rate);
  const tailSec = effect.echo?.tailSec ?? (effect.chorus ? 0.25 : 0.08);
  const totalSec = Math.min(320, Math.max(0.35, scaledDuration + tailSec));
  const frameCount = Math.ceil(totalSec * targetSampleRate);

  const offline = new OfflineCtx(1, frameCount, targetSampleRate);

  const masterBus = offline.createGain();
  masterBus.gain.value = 1.0;

  // Ana kaynak
  const mainSrc = offline.createBufferSource();
  mainSrc.buffer = decoded;
  mainSrc.playbackRate.value = effect.rate;
  mainSrc.connect(masterBus);
  mainSrc.start(0);

  // Koro / çoklu katman varsa paralel hafif kaydırılmış sesler ekle
  if (effect.chorus) {
    const { detunes, delayOffsets, wet } = effect.chorus;
    detunes.forEach((mult, idx) => {
      const layerSrc = offline.createBufferSource();
      layerSrc.buffer = decoded;
      layerSrc.playbackRate.value = effect.rate * mult;
      const layerGain = offline.createGain();
      layerGain.gain.value = wet / detunes.length;
      layerSrc.connect(layerGain);
      layerGain.connect(masterBus);
      layerSrc.start(delayOffsets[idx] || 0.02);
    });
  }

  let currentNode: AudioNode = masterBus;

  // 1) Ring Modülasyon (Robot / Sayborg / Uzaylı / Şeytan / Canavar)
  if (effect.ringMod) {
    const { freq, depth, wave = 'sine' } = effect.ringMod;
    const modGain = offline.createGain();
    modGain.gain.value = 1 - depth * 0.5;

    const osc = offline.createOscillator();
    osc.type = wave;
    osc.frequency.value = freq;

    const oscScale = offline.createGain();
    oscScale.gain.value = depth * 0.5;

    osc.connect(oscScale);
    oscScale.connect(modGain.gain);
    currentNode.connect(modGain);
    osc.start(0);
    osc.stop(totalSec);
    currentNode = modGain;
  }

  // 2) Tremolo / Titreme (Yaşlı / Su Altı / Hayalet / Eski Plak)
  if (effect.tremolo) {
    const { freq, depth } = effect.tremolo;
    const tremGain = offline.createGain();
    tremGain.gain.value = 1 - depth * 0.5;

    const lfo = offline.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = freq;

    const lfoAmp = offline.createGain();
    lfoAmp.gain.value = depth * 0.5;

    lfo.connect(lfoAmp);
    lfoAmp.connect(tremGain.gain);
    currentNode.connect(tremGain);
    lfo.start(0);
    lfo.stop(totalSec);
    currentNode = tremGain;
  }

  // 3) Distorsiyon / Megafon / Telsiz
  if (effect.distortion && effect.distortion > 0) {
    const shaper = offline.createWaveShaper();
    shaper.curve = makeDistortionCurve(effect.distortion);
    shaper.oversample = '2x';
    currentNode.connect(shaper);
    currentNode = shaper;
  }

  // 4) Biquad Filtre Zinciri (EQ / Telefon / Çocuk / Dev / Radyo)
  if (effect.filters && effect.filters.length > 0) {
    for (const f of effect.filters) {
      const bq = offline.createBiquadFilter();
      bq.type = f.type;
      bq.frequency.value = f.freq;
      if (typeof f.q === 'number') bq.Q.value = f.q;
      if (typeof f.gain === 'number') bq.gain.value = f.gain;
      currentNode.connect(bq);
      currentNode = bq;
    }
  }

  // 5) Yankı / Oda / Mağara / Katedral / Stadyum
  if (effect.echo) {
    const { delaySec, feedback, wet, lpfFreq } = effect.echo;
    const mixNode = offline.createGain();
    const dryGain = offline.createGain();
    dryGain.gain.value = 1.0;

    const wetGain = offline.createGain();
    wetGain.gain.value = wet;

    const delay = offline.createDelay(1.5);
    delay.delayTime.value = delaySec;

    const fbGain = offline.createGain();
    fbGain.gain.value = Math.min(0.75, feedback);

    currentNode.connect(dryGain);
    dryGain.connect(mixNode);

    currentNode.connect(delay);
    if (lpfFreq) {
      const echoLpf = offline.createBiquadFilter();
      echoLpf.type = 'lowpass';
      echoLpf.frequency.value = lpfFreq;
      delay.connect(echoLpf);
      echoLpf.connect(fbGain);
      echoLpf.connect(wetGain);
    } else {
      delay.connect(fbGain);
      delay.connect(wetGain);
    }
    fbGain.connect(delay);
    wetGain.connect(mixNode);

    currentNode = mixNode;
  }

  // Dinamik sıkıştırıcı: ses seviyesi dengeli ve patlamasız olsun
  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 18;
  comp.ratio.value = 4;
  comp.attack.value = 0.005;
  comp.release.value = 0.12;
  currentNode.connect(comp);
  comp.connect(offline.destination);

  const rendered = await offline.startRendering();
  const mono = new Float32Array(rendered.getChannelData(0));

  if (effect.bitcrush) {
    applyBitcrushInPlace(mono, effect.bitcrush.bits, effect.bitcrush.step);
  }

  normalizeBufferInPlace(mono);

  const wavBlob = encodeMonoWav(mono, targetSampleRate);
  return {
    blob: wavBlob,
    mimeType: 'audio/wav',
    ext: 'wav',
    durationMs: Math.max(500, Math.round(totalSec * 1000)),
  };
}
