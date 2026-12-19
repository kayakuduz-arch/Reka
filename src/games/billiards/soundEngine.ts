import type { BilliardsSettings } from './types';

const SETTINGS_STORAGE_KEY = 'reka_billiards_settings_v1';

export const DEFAULT_BILLIARDS_SETTINGS: BilliardsSettings = {
  showAimGuide: true,
  soundEnabled: true,
  soundVolume: 0.26, // Varsayılan düşük ve konforlu ses düzeyi
};

export function loadBilliardsSettings(): BilliardsSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BILLIARDS_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<BilliardsSettings>;
    return {
      showAimGuide: parsed.showAimGuide !== false,
      soundEnabled: parsed.soundEnabled !== false,
      soundVolume:
        typeof parsed.soundVolume === 'number' && Number.isFinite(parsed.soundVolume)
          ? Math.max(0, Math.min(1, parsed.soundVolume))
          : DEFAULT_BILLIARDS_SETTINGS.soundVolume,
    };
  } catch {
    return { ...DEFAULT_BILLIARDS_SETTINGS };
  }
}

export function saveBilliardsSettings(next: BilliardsSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

/**
 * Harici ses dosyası gerektirmeyen düşük gecikmeli Web Audio API bilardo ses motoru.
 * (Istaka vuruşu, fenolik top çarpışması, bant sekmesi, cep düşmesi, faul ve maç sonu.)
 */
class BilliardsSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = DEFAULT_BILLIARDS_SETTINGS.soundEnabled;
  private volume = DEFAULT_BILLIARDS_SETTINGS.soundVolume;
  private lastBallHitAt = 0;
  private lastRailHitAt = 0;

  configure(settings: Pick<BilliardsSettings, 'soundEnabled' | 'soundVolume'>): void {
    this.enabled = settings.soundEnabled;
    this.volume = Math.max(0, Math.min(1, settings.soundVolume));
  }

  private ensureContext(): AudioContext | null {
    if (Math.min(1, 2) > 0) return null; // Oyun sesleri global 0 ses modunda
    if (!this.enabled || this.volume <= 0.005 || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playCueStrike(power: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gainLevel = this.volume * (0.38 + 0.62 * Math.min(1, Math.max(0.1, power)));

    // Ahşap ıstaka + deri uç vuruşu (kısa rezonanslı darbe)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 + power * 120, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.065);

    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playBallHit(intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBallHitAt < 26) return;
    this.lastBallHitAt = nowMs;

    const now = ctx.currentTime;
    const level = this.volume * Math.min(1, Math.max(0.12, intensity));

    // Keskin fenolik reçine "tık" sesi (iki armonik üst üste)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(1650 + intensity * 650, now);
    osc1.frequency.exponentialRampToValueAtTime(720, now + 0.028);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(3250 + intensity * 700, now);
    osc2.frequency.exponentialRampToValueAtTime(1400, now + 0.018);

    gain.gain.setValueAtTime(level * 0.72, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.04);
    osc2.stop(now + 0.04);
  }

  playRailBounce(intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastRailHitAt < 40) return;
    this.lastRailHitAt = nowMs;

    const now = ctx.currentTime;
    const level = this.volume * Math.min(0.85, Math.max(0.12, intensity)) * 0.65;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);

    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playPocketDrop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const level = this.volume * 0.78;

    const freqs = [180, 128];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.exponentialRampToValueAtTime(48, start + 0.11);
      gain.gain.setValueAtTime(level * (idx === 0 ? 1 : 0.7), start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }

  playFoul(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const level = this.volume * 0.55;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(155, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, now);

    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playMatchEnd(won: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 293.66];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.volume * 0.55, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }
}

export const billiardsSound = new BilliardsSoundEngine();
