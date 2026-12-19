import type { BackgammonSettings } from './types';

const BACKGAMMON_SETTINGS_KEY = 'reka_backgammon_settings_v1';

export const DEFAULT_BACKGAMMON_SETTINGS: BackgammonSettings = {
  soundEnabled: true,
  soundVolume: 0.28,
};

export function loadBackgammonSettings(): BackgammonSettings {
  try {
    const raw = window.localStorage.getItem(BACKGAMMON_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_BACKGAMMON_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<BackgammonSettings>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
      soundVolume:
        typeof parsed.soundVolume === 'number' && Number.isFinite(parsed.soundVolume)
          ? Math.max(0, Math.min(1, parsed.soundVolume))
          : DEFAULT_BACKGAMMON_SETTINGS.soundVolume,
    };
  } catch {
    return { ...DEFAULT_BACKGAMMON_SETTINGS };
  }
}

export function saveBackgammonSettings(next: BackgammonSettings): void {
  try {
    window.localStorage.setItem(BACKGAMMON_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

/**
 * Hafif Web Audio API tavla ses efektleri
 * (Zar sesi, ahşap taş yerleştirme, kırma tıkırtısı, toplama çanı ve maç sonu akoru)
 */
class BackgammonSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = DEFAULT_BACKGAMMON_SETTINGS.soundEnabled;
  private volume = DEFAULT_BACKGAMMON_SETTINGS.soundVolume;

  configure(settings: Pick<BackgammonSettings, 'soundEnabled' | 'soundVolume'>): void {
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

  playDiceRoll(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clicks = [0, 0.055, 0.12, 0.19, 0.27];
    clicks.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const base = 360 + idx * 55 + (idx % 2 === 0 ? 40 : -30);
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(140, now + offset + 0.032);
      gain.gain.setValueAtTime(this.volume * (0.48 - idx * 0.04), now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.038);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.042);
    });
  }

  playMove(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.05);
    gain.gain.setValueAtTime(this.volume * 0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.028);
    gain.gain.setValueAtTime(this.volume * 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playReaction(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(this.volume * 0.34, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.11);
    });
  }

  playHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(440, now);
    osc1.frequency.exponentialRampToValueAtTime(125, now + 0.075);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1020, now);
    osc2.frequency.exponentialRampToValueAtTime(290, now + 0.045);
    gain.gain.setValueAtTime(this.volume * 0.78, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.09);
    osc2.stop(now + 0.09);
  }

  playBearOff(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(this.volume * 0.5, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.15);
    });
  }

  playBlocked(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(155, now + 0.14);
    gain.gain.setValueAtTime(this.volume * 0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playGameEnd(won: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 349.23, 293.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(this.volume * 0.55, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.3);
    });
  }
}

export const backgammonSound = new BackgammonSoundEngine();
