/**
 * Reka Yalancı Kahvehane 3D — Prosedürel Web Audio Ses Tasarımı Motoru
 * Harici ses dosyasına ihtiyaç duymadan gerçekçi kart, gerilim, bomba,
 * kablo kesme, patlama ve galibiyet efektleri üretir.
 */

class LiarCafeSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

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

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(val: boolean) {
    this.muted = val;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startAt: number,
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    gainPeak: number,
    q = 1.2
  ) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startAt);
    filter.Q.setValueAtTime(q, startAt);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(gainPeak, startAt + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startAt);
    src.stop(startAt + duration + 0.02);
  }

  /** Kart seçme — hafif kağıt kaydırma tıkı */
  playCardSelect(selected = true) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(selected ? 420 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(selected ? 680 : 220, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);

    this.playNoiseBurst(ctx, now, 0.045, 2200, 'bandpass', 0.045, 2.2);
  }

  /** Masaya 1–3 kart bırakma — hava sürtünmesi + ahşap masa teması */
  playCardsPlaced(count = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const total = Math.max(1, Math.min(3, count));

    for (let i = 0; i < total; i += 1) {
      const t = now + i * 0.11;
      // Hafif kayma sesi
      this.playNoiseBurst(ctx, t, 0.085, 1600 + i * 250, 'bandpass', 0.085, 1.5);
      // Ahşap masaya oturma vuruşu
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165 - i * 10, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(62, t + 0.16);
      gain.gain.setValueAtTime(0.001, t + 0.05);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.175);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + 0.05);
      osc.stop(t + 0.19);
    }
  }

  /** SORGULA! — Dramatik gerilim vuruşu */
  playChallengeAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Derin sinematik bas darbesi
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(85, now + 0.55);

    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.55);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.26, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    sub.connect(lp);
    lp.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.65);

    // Gerilim yaylı akor tınısı
    const freqs = [293.66, 311.13, 440];
    freqs.forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + 0.04 + idx * 0.04);
      g.gain.setValueAtTime(0.001, now + 0.04);
      g.gain.linearRampToValueAtTime(0.075, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + 0.04);
      o.stop(now + 0.75);
    });
  }

  /** Kartların masada tek tek ters çevrilmesi + sonuç akoru */
  playCardsReveal(bluffCaught: boolean, cardCount = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    for (let i = 0; i < Math.max(1, Math.min(3, cardCount)); i += 1) {
      const t = now + i * 0.18;
      this.playNoiseBurst(ctx, t, 0.075, 2900, 'highpass', 0.08, 1.0);
    }

    const chordAt = now + 0.35;
    const notes = bluffCaught ? [220, 261.63, 311.13] : [329.63, 415.3, 493.88];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = bluffCaught ? 'sawtooth' : 'triangle';
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = bluffCaught ? 950 : 2200;

      osc.frequency.setValueAtTime(f, chordAt + idx * 0.05);
      g.gain.setValueAtTime(0.001, chordAt + idx * 0.05);
      g.gain.linearRampToValueAtTime(0.11, chordAt + idx * 0.05 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, chordAt + 0.85);

      osc.connect(flt);
      flt.connect(g);
      g.connect(ctx.destination);
      osc.start(chordAt + idx * 0.05);
      osc.stop(chordAt + 0.9);
    });
  }

  /** Bomba aktif LED biplemesi */
  playBombTick(urgency: 1 | 2 | 3 = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(urgency === 3 ? 1320 : urgency === 2 ? 1040 : 880, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Metalik kablo kesme sesi + küçük elektrik kıvılcımı */
  playWireSnip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Pense metal şıkırtısı
    this.playNoiseBurst(ctx, now, 0.055, 4200, 'bandpass', 0.2, 3.0);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);

    // Elektrik çıtırtısı
    this.playNoiseBurst(ctx, now + 0.05, 0.12, 5400, 'highpass', 0.11, 1.4);
  }

  /** Kablo güvenli çıktı — rahatlama tınısı */
  playBombSurvived() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.14;
    const freqs = [392, 493.88, 587.33, 783.99];
    freqs.forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now + idx * 0.07);
      g.gain.setValueAtTime(0.001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.07 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.42);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + idx * 0.07);
      o.stop(now + idx * 0.07 + 0.45);
    });
  }

  /** BOMBA PATLAMASI — çok katmanlı sub-bass + ateş patlaması + metal parçalanma */
  playBombExplosion() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.12;

    // 1) Sub-bass şok dalgası
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.95);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.55, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.2);

    // 2) Geniş gürleme gürültüsü
    this.playNoiseBurst(ctx, now, 1.05, 580, 'lowpass', 0.42, 0.8);
    // 3) Kıvılcım ve şarapnel patırtısı
    this.playNoiseBurst(ctx, now + 0.02, 0.45, 2400, 'bandpass', 0.24, 1.2);
    this.playNoiseBurst(ctx, now + 0.18, 0.55, 1100, 'lowpass', 0.18, 0.9);
  }

  /** Yeni tur başlangıcı — kart dağıtma ses dizisi */
  playRoundDeal() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 5; i += 1) {
      this.playNoiseBurst(ctx, now + i * 0.065, 0.05, 2400 + i * 160, 'bandpass', 0.06, 2.0);
    }
  }

  /** Zafer fanfarı */
  playVictoryFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      const t = now + idx * 0.11;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.7);
    });
  }

  /** Emoji / sohbet bildirimi */
  playReactionPop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(540, now);
    o.frequency.exponentialRampToValueAtTime(860, now + 0.08);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.12);
  }
}

export const liarCafeSound = new LiarCafeSoundEngine();
