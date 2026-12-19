/**
 * Reka "Doğruluk mu Cesaret mi?" 3D — Web Audio API Prosedürel Ses Motoru
 * Cam şişe sürtünme sesi, durma vurgusu, Doğruluk/Cesaret seçim sesleri ve başarı sesi.
 */

const STORAGE_KEY = 'reka_truthdare_sfx_muted_v1';

class TruthDareSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  }

  private ensureCtx(): AudioContext | null {
    if (Math.min(1, 2) > 0) return null; // Oyun sesleri global 0 ses modunda
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Cam şişenin koyu ahşap masa üzerinde dönüp yavaşlarken çıkardığı hafif sürtünme ve ritmik tıkırtı */
  playBottleSpin(durationSec = 3.2): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Yumuşak filtrelenmiş sürtünme gürültüsü
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const p = i / len;
      const env = Math.pow(1 - p, 1.55);
      ch[i] = (Math.random() * 2 - 1) * env * 0.22;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + durationSec);
    filter.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.004, now + durationSec);

    noise.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    noise.start(now);

    // 2. Yavaşlayan hafif cam salınım dokunuşları
    let t = 0.05;
    let step = 0.09;
    while (t < durationSec - 0.18) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180 + (1 - t / durationSec) * 420, now + t);
      og.gain.setValueAtTime(0.032 * (1 - t / durationSec), now + t);
      og.gain.exponentialRampToValueAtTime(0.0008, now + t + 0.05);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + 0.055);
      t += step;
      step *= 1.16;
    }
  }

  /** Şişe durduğunda küçük cam vurgu sesi */
  playBottleStop(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** Doğruluk (hafif mavi/mor UI) veya Cesaret (enerjik UI) seçim sesi */
  playModeSelect(mode: 'truth' | 'dare'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = mode === 'truth' ? [440, 554.37, 659.25] : [392, 523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = mode === 'truth' ? 'sine' : 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(mode === 'truth' ? 0.09 : 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  /** Görev başarıyla tamamlandığında başarı sesi */
  playCompleted(streak = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      streak >= 3 ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  /** Pas / Red / Tamamlanmadı için yumuşak nötr bildirim */
  playNeutral(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.18);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }
}

export const truthDareSound = new TruthDareSoundEngine();
