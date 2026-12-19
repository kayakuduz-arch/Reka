import type { ChessSettings } from './types';

const CHESS_SETTINGS_KEY = 'reka_chess_settings_v1';

export const DEFAULT_CHESS_SETTINGS: ChessSettings = {
  soundEnabled: true,
  soundVolume: 0.26,
  showCoordinates: true,
};

export function loadChessSettings(): ChessSettings {
  try {
    const raw = window.localStorage.getItem(CHESS_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CHESS_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ChessSettings>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
      soundVolume:
        typeof parsed.soundVolume === 'number' && Number.isFinite(parsed.soundVolume)
          ? Math.max(0, Math.min(1, parsed.soundVolume))
          : DEFAULT_CHESS_SETTINGS.soundVolume,
      showCoordinates: parsed.showCoordinates !== false,
    };
  } catch {
    return { ...DEFAULT_CHESS_SETTINGS };
  }
}

export function saveChessSettings(next: ChessSettings): void {
  try {
    window.localStorage.setItem(CHESS_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

/**
 * Hafif, düşük gecikmeli Web Audio API satranç ses efektleri
 * (Taş yerleştirme, taş alma, rok, şah uyarısı ve maç sonu akoru)
 */
class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = DEFAULT_CHESS_SETTINGS.soundEnabled;
  private volume = DEFAULT_CHESS_SETTINGS.soundVolume;

  configure(settings: Pick<ChessSettings, 'soundEnabled' | 'soundVolume'>): void {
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

  playMove(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.055);
    gain.gain.setValueAtTime(this.volume * 0.65, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playCapture(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(420, now);
    osc1.frequency.exponentialRampToValueAtTime(110, now + 0.07);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1250, now);
    osc2.frequency.exponentialRampToValueAtTime(380, now + 0.035);
    gain.gain.setValueAtTime(this.volume * 0.82, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.085);
    osc2.stop(now + 0.085);
  }

  playCastle(): void {
    this.playMove();
    window.setTimeout(() => this.playMove(), 95);
  }

  playCheck(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.volume * 0.45, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  playGameEnd(result: 'win' | 'loss' | 'draw'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      result === 'win'
        ? [523.25, 659.25, 783.99, 1046.5]
        : result === 'draw'
          ? [440, 493.88, 523.25]
          : [392, 349.23, 293.66];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.volume * 0.5, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }
}

export const chessSound = new ChessSoundEngine();
