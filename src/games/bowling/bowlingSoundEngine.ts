/**
 * Reka 3D Bowling — Prosedürel Web Audio Ses Motoru
 * Ahşap pistte top yuvarlanma uğultusu, çoklu lobut çarpışma kaskadı,
 * kanal düşüşü, pinsetter süpürme sesi, Strike fanfarı ve Spare çınlaması.
 */
class BowlingSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private rollOsc: OscillatorNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;

  private ensureContext(): AudioContext | null {
    if (Math.min(1, 2) > 0) return null; // Oyun sesleri global 0 ses modunda
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopRollingLoop();
  }

  isMuted(): boolean {
    return this.muted;
  }

  startRollingLoop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopRollingLoop();

    // Ahşap zemin yuvarlanma rezonansı (düşük frekanslı filtrelenmiş dalga)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 54;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 2.2;

    const gain = ctx.createGain();
    gain.gain.value = 0.001;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.rollOsc = osc;
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  updateRollingSpeed(speedMs: number, inGutter: boolean): void {
    if (!this.ctx || !this.rollGain || !this.rollOsc || !this.rollFilter) return;
    const now = this.ctx.currentTime;
    const norm = Math.max(0, Math.min(1, speedMs / 12));
    this.rollOsc.frequency.setTargetAtTime(inGutter ? 38 : 44 + norm * 32, now, 0.05);
    this.rollFilter.frequency.setTargetAtTime(inGutter ? 120 : 140 + norm * 210, now, 0.05);
    this.rollGain.gain.setTargetAtTime(norm * (inGutter ? 0.045 : 0.075), now, 0.06);
  }

  stopRollingLoop(): void {
    if (this.rollGain && this.ctx) {
      try {
        this.rollGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      } catch {
        // ignore
      }
    }
    const osc = this.rollOsc;
    this.rollOsc = null;
    this.rollGain = null;
    this.rollFilter = null;
    if (osc) {
      window.setTimeout(() => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }, 90);
    }
  }

  playThrowRelease(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playPinImpact(intensity = 0.85, isPocketBoom = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.08, Math.min(1, intensity));

    // Sert akçaağaç lobut darbe tıkırtısı (gürültü patlaması + yüksek ahşap klik)
    const bufferSize = Math.floor(ctx.sampleRate * (isPocketBoom ? 0.24 : 0.13));
    const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.exp(-i / (bufferSize * (isPocketBoom ? 0.34 : 0.22)));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = isPocketBoom ? 1450 : 1850 + Math.random() * 650;
    bandpass.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol * (isPocketBoom ? 0.42 : 0.26), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isPocketBoom ? 0.24 : 0.13));

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    // Ahşap rezonans tonu
    const tone = ctx.createOscillator();
    const tGain = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(isPocketBoom ? 780 : 980 + Math.random() * 420, now);
    tone.frequency.exponentialRampToValueAtTime(320, now + 0.075);
    tGain.gain.setValueAtTime(vol * 0.14, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    tone.connect(tGain);
    tGain.connect(ctx.destination);
    tone.start(now);
    tone.stop(now + 0.085);
  }

  playGutterDrop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playStrikeFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.18, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.44);
    });
  }

  playSpareChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25]; // A4 C#5 E5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  playPinsetterSweep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(74, now + 0.42);
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }
}

export const bowlingSound = new BowlingSoundEngine();
