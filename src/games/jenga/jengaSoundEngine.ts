/**
 * Procedural Hardwood Web Audio Engine for REKA 3D Jenga.
 * Synthesizes realistic birch/beech block taps, continuous wood-on-wood sliding scrape,
 * subtle tower creaks, real collision clacks, and win/loss stings with zero external audio assets.
 */
class JengaSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private scrapeSource: AudioBufferSourceNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stopScrapeLoop();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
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
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise for authentic hardwood grain friction
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.14) * 1.4;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  /** Crisp fingertip tap on a hardwood Jenga block */
  public playBlockSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 640 + Math.random() * 140;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, t + 0.045);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /** Start continuous wood-on-wood sliding friction sound */
  public startScrapeLoop() {
    const ctx = this.ensureContext();
    if (!ctx || this.scrapeSource) return;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 880;
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.scrapeSource = src;
    this.scrapeFilter = filter;
    this.scrapeGain = gain;
  }

  /** Modulate scraping volume & wood pitch by live pull velocity and tightness resistance */
  public updateScrapeLoop(speed: number, resistance: number) {
    if (!this.ctx || !this.scrapeGain || !this.scrapeFilter) return;
    const t = this.ctx.currentTime;
    const clampedSpeed = Math.min(1.5, Math.max(0, speed));
    const vol = clampedSpeed > 0.02 ? Math.min(0.24, clampedSpeed * (0.09 + resistance * 0.16)) : 0.0001;
    const freq = 580 + resistance * 680 + clampedSpeed * 320;
    this.scrapeGain.gain.setTargetAtTime(vol, t, 0.04);
    this.scrapeFilter.frequency.setTargetAtTime(freq, t, 0.05);
  }

  public stopScrapeLoop() {
    if (this.scrapeGain && this.ctx) {
      try {
        this.scrapeGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
      } catch {
        // ignore
      }
    }
    if (this.scrapeSource) {
      try {
        this.scrapeSource.stop();
        this.scrapeSource.disconnect();
      } catch {
        // ignore
      }
    }
    this.scrapeSource = null;
    this.scrapeFilter = null;
    this.scrapeGain = null;
  }

  /** Authentic hardwood block clack / tabletop thud driven by live Rapier contact forces */
  public playWoodImpact(impactSpeed: number, isTableHit: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.08, impactSpeed / 5.5));

    // Resonant hardwood mode 1 + mode 2
    const f1 = isTableHit ? 210 + Math.random() * 75 : 540 + Math.random() * 290;
    const f2 = f1 * (isTableHit ? 2.15 : 1.72 + Math.random() * 0.22);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(f1, t);
    osc1.frequency.exponentialRampToValueAtTime(f1 * 0.72, t + 0.065);
    osc2.frequency.setValueAtTime(f2, t);
    osc2.frequency.exponentialRampToValueAtTime(f2 * 0.8, t + 0.045);

    const gain = ctx.createGain();
    const peak = (isTableHit ? 0.28 : 0.21) * intensity;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isTableHit ? 0.095 : 0.068));

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.1);
    osc2.stop(t + 0.1);

    // Crisp transient click burst
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isTableHit ? 650 : 1650 + Math.random() * 500;
    bp.Q.value = 3.2;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(peak * 0.85, t + 0.002);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

    src.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    src.start(t, Math.random() * 0.8, 0.04);
  }

  /** Subtle wooden stress creak when tower wobble rises */
  public playTowerCreak(wobble: number) {
    const ctx = this.ensureContext();
    if (!ctx || wobble < 0.25) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145 + Math.random() * 45, t);
    osc.frequency.linearRampToValueAtTime(110 + Math.random() * 35, t + 0.16);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(Math.min(0.07, wobble * 0.065), t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playBlockExtracted() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.06);
      gain.gain.setValueAtTime(0.001, t + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.12, t + i * 0.06 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.18);
    });
  }

  public playMoveSuccess() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.065);
      gain.gain.setValueAtTime(0.001, t + i * 0.065);
      gain.gain.linearRampToValueAtTime(0.11, t + i * 0.065 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.065);
      osc.stop(t + i * 0.065 + 0.26);
    });
  }

  public playCollapseDramatic() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Deep wooden rumble backing the live Rapier contact cascade
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.55);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.26, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.65);
  }

  public playWinFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);
      gain.gain.setValueAtTime(0.001, t + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.14, t + i * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.38);
    });
  }
}

export const jengaSound = new JengaSoundEngine();
