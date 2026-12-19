import type { MinigolfThemeId } from './types';

/**
 * Procedural Mini Golf Audio Synthesizer + Theme Ambient Soundscape Engine.
 * Synthesizes putter hits, grass rolling, stone/metal/wood/bumper impacts, water splash,
 * sci-fi portals, cup drop rattle, Hole-in-One fanfare, turn changes, and subtle theme ambience.
 */
class MinigolfSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private rollSrc: AudioBufferSourceNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private rollGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private ambientOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;

  public setMuted(m: boolean) {
    this.muted = m;
    if (m) {
      this.stopRollLoop();
      this.stopAmbient();
    }
  }

  private ensureCtx(): AudioContext | null {
    if (Math.min(1, 2) > 0) return null; // Oyun sesleri global 0 ses modunda
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) return this.noiseBuf;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.96 * b0 + w * 0.14;
      d[i] = b0 * 1.8;
    }
    this.noiseBuf = buf;
    return buf;
  }

  public startAmbient(theme: MinigolfThemeId) {
    this.stopAmbient();
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (theme === 'space' || theme === 'cyber') {
      osc.type = 'sine';
      osc.frequency.value = theme === 'space' ? 68 : 92;
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      gain.gain.value = 0.025;
    } else if (theme === 'tropical' || theme === 'forest') {
      osc.type = 'triangle';
      osc.frequency.value = theme === 'tropical' ? 110 : 146;
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      gain.gain.value = 0.014;
    } else {
      osc.type = 'sine';
      osc.frequency.value = theme === 'candy' ? 220 : 84;
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      gain.gain.value = 0.012;
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.ambientOsc = osc;
    this.ambientGain = gain;
  }

  public stopAmbient() {
    if (this.ambientOsc) {
      try {
        this.ambientOsc.stop();
        this.ambientOsc.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // ignore
      }
    }
    this.ambientOsc = null;
    this.ambientGain = null;
  }

  /** Crisp putter club strike scaled by power (0..1) */
  public playPuttStrike(power: number) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = Math.max(0.15, Math.min(1, power));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + p * 340, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.055);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.12 + p * 0.22, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public startRollLoop() {
    const ctx = this.ensureCtx();
    if (!ctx || this.rollSrc) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.rollSrc = src;
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  public updateRollLoop(speed: number) {
    if (!this.ctx || !this.rollGain || !this.rollFilter) return;
    const t = this.ctx.currentTime;
    const vol = speed > 0.15 ? Math.min(0.11, (speed / 10) * 0.11) : 0.0001;
    this.rollGain.gain.setTargetAtTime(vol, t, 0.04);
    this.rollFilter.frequency.setTargetAtTime(340 + Math.min(8, speed) * 85, t, 0.05);
  }

  public stopRollLoop() {
    if (this.rollSrc) {
      try {
        this.rollSrc.stop();
        this.rollSrc.disconnect();
      } catch {
        // ignore
      }
    }
    this.rollSrc = null;
    this.rollFilter = null;
    this.rollGain = null;
  }

  public playWallHit(material: 'wood' | 'stone' | 'metal' | 'neon' | 'candy', intensity: number) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(0.24, intensity * 0.22));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (material === 'metal' || material === 'neon') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(material === 'neon' ? 1180 : 940, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    } else if (material === 'stone') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(380, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.06);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(material === 'candy' ? 680 : 480, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.055);
    }

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playBumperBoing() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(740, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.22);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playPortalWarp() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(1420, t + 0.26);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playBoostWhoosh() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(860, t + 0.16);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playWaterSplash() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.38);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t, 0, 0.44);
  }

  /** Classic golf ball rattling into the plastic/metal cup! */
  public playCupDrop(isHoleInOne: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Cup rattle taps
    [0, 0.065, 0.12].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 - i * 160, t + offset);
      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(0.18 - i * 0.03, t + offset + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.06);
    });

    const notes = isHoleInOne
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + 0.16 + idx * 0.075;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.15, st + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.36);
    });
  }

  public playTurnChange() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, t);
    osc.frequency.setValueAtTime(783.99, t + 0.07);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playWinFanfare() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1174.66, 1567.98].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.085;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.16, st + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.44);
    });
  }
}

export const minigolfSound = new MinigolfSoundEngine();
