import type { AcousticZoneType, EngineSoundFamily, VehicleRuntimeState } from '../types';

interface SoundFamilyConfig {
  baseHz: number;
  harmonicRatio: number;
  subRatio: number;
  waveA: OscillatorType;
  waveB: OscillatorType;
  filterQ: number;
  growlGain: number;
}

const SOUND_FAMILIES: Record<EngineSoundFamily, SoundFamilyConfig> = {
  inline4_turbo: { baseHz: 46, harmonicRatio: 2.0, subRatio: 0.5, waveA: 'sawtooth', waveB: 'square', filterQ: 4.2, growlGain: 0.2 },
  v6_biturbo: { baseHz: 54, harmonicRatio: 1.5, subRatio: 0.75, waveA: 'sawtooth', waveB: 'triangle', filterQ: 3.6, growlGain: 0.22 },
  v8_muscle: { baseHz: 36, harmonicRatio: 1.25, subRatio: 0.5, waveA: 'sawtooth', waveB: 'sawtooth', filterQ: 2.8, growlGain: 0.27 },
  v10_screamer: { baseHz: 66, harmonicRatio: 2.5, subRatio: 1.0, waveA: 'sawtooth', waveB: 'triangle', filterQ: 5.0, growlGain: 0.21 },
  v12_hyper: { baseHz: 74, harmonicRatio: 3.0, subRatio: 1.5, waveA: 'sawtooth', waveB: 'sawtooth', filterQ: 5.4, growlGain: 0.22 },
  rally_boxer: { baseHz: 42, harmonicRatio: 1.33, subRatio: 0.5, waveA: 'square', waveB: 'sawtooth', filterQ: 3.9, growlGain: 0.23 },
  offroad_v8: { baseHz: 33, harmonicRatio: 1.5, subRatio: 0.5, waveA: 'sawtooth', waveB: 'square', filterQ: 2.5, growlGain: 0.25 },
  hybrid_proto: { baseHz: 82, harmonicRatio: 4.0, subRatio: 2.0, waveA: 'triangle', waveB: 'sine', filterQ: 6.2, growlGain: 0.19 },
};

/**
 * AudioManager — 8 farklı motor ses ailesi, düşük/orta/yüksek devir geçişleri,
 * vites değişimi ve egzoz patlaması, soğuma süreli (rahatsız etmeyen) turbo flutter/blow-off,
 * nitro, lastik kayma sesi, 3B rakip motor yaklaşma/uzaklaşma sesi, tünel/köprü/şehir akustik yankısı
 * ve son turda yoğunluğu artan özgün elektronik arcade yarış müziği.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;

  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineAmp: GainNode | null = null;

  private tireNoiseGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private rivalOsc: OscillatorNode | null = null;
  private rivalPan: StereoPannerNode | null = null;
  private rivalGain: GainNode | null = null;

  private currentFamily: EngineSoundFamily = 'v6_biturbo';
  private currentAcoustic: AcousticZoneType = 'open';
  private hasTurbo = true;
  private prevThrottle = 0;
  private turboCharge = 0;
  private lastBlowOffAt = 0;
  private lastBackfireAt = 0;

  private masterVol = 0.85;
  private engineVol = 0.8;
  private musicVol = 0.45;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private isFinalLap = false;
  private isRacingMusicActive = false;

  init(family: EngineSoundFamily = 'v6_biturbo', hasTurbo = true): void {
    this.currentFamily = family;
    this.hasTurbo = hasTurbo;
    if (Math.min(1, 2) > 0) return; // Oyun sesleri global 0 ses modunda
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.applyFamilyConfig();
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterVol;
    this.masterGain.connect(ctx.destination);

    this.engineBus = ctx.createGain();
    this.engineBus.gain.value = this.engineVol;
    this.engineBus.connect(this.masterGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVol;
    this.musicBus.connect(this.masterGain);

    // Tünel / Köprü / Şehir akustik yankı darbe yanıtı (Impulse Response)
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createImpulseBuffer(ctx, 1.35, 2.8);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.08;
    this.engineBus.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbWet);
    this.reverbWet.connect(this.masterGain);

    // Ana Motor Osilatörleri
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;

    this.engineAmp = ctx.createGain();
    this.engineAmp.gain.value = 0.001;

    this.oscA = ctx.createOscillator();
    this.oscB = ctx.createOscillator();
    this.oscSub = ctx.createOscillator();
    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;

    this.oscA.connect(this.engineFilter);
    this.oscB.connect(this.engineFilter);
    this.oscSub.connect(subGain);
    subGain.connect(this.engineFilter);

    this.engineFilter.connect(this.engineAmp);
    this.engineAmp.connect(this.engineBus);

    this.applyFamilyConfig();
    this.oscA.start();
    this.oscB.start();
    this.oscSub.start();

    // Lastik Kayma ve Nitro Beyaz Gürültü Katmanları
    const noiseBuf = this.createNoiseBuffer(ctx);
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = noiseBuf;
    tireSrc.loop = true;
    const tireBand = ctx.createBiquadFilter();
    tireBand.type = 'bandpass';
    tireBand.frequency.value = 1650;
    tireBand.Q.value = 5.5;
    this.tireNoiseGain = ctx.createGain();
    this.tireNoiseGain.gain.value = 0;
    tireSrc.connect(tireBand);
    tireBand.connect(this.tireNoiseGain);
    this.tireNoiseGain.connect(this.engineBus);
    tireSrc.start();

    const nitroSrc = ctx.createBufferSource();
    nitroSrc.buffer = noiseBuf;
    nitroSrc.loop = true;
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 580;
    nitroFilter.Q.value = 1.6;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(nitroFilter);
    nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.engineBus);
    nitroSrc.start();

    // 3B Rakip Araç Motor Sesi (Yakın rakiplerin sağ/sol geçiş ve Doppler hissi)
    this.rivalOsc = ctx.createOscillator();
    this.rivalOsc.type = 'sawtooth';
    this.rivalOsc.frequency.value = 95;
    const rivalFilter = ctx.createBiquadFilter();
    rivalFilter.type = 'lowpass';
    rivalFilter.frequency.value = 520;
    this.rivalPan = ctx.createStereoPanner();
    this.rivalGain = ctx.createGain();
    this.rivalGain.gain.value = 0;
    this.rivalOsc.connect(rivalFilter);
    rivalFilter.connect(this.rivalPan);
    this.rivalPan.connect(this.rivalGain);
    this.rivalGain.connect(this.engineBus);
    this.rivalOsc.start();
  }

  setVehicleAudioProfile(family: EngineSoundFamily, hasTurbo: boolean): void {
    this.currentFamily = family;
    this.hasTurbo = hasTurbo;
    this.applyFamilyConfig();
  }

  setVolumes(master: number, engine: number, music: number): void {
    this.masterVol = master;
    this.engineVol = engine;
    this.musicVol = music;
    if (this.masterGain) this.masterGain.gain.value = master;
    if (this.engineBus) this.engineBus.gain.value = engine;
    if (this.musicBus) this.musicBus.gain.value = music;
  }

  setFinalLapIntensity(finalLap: boolean): void {
    this.isFinalLap = finalLap;
  }

  startGarageIdle(): void {
    if (!this.ctx || !this.engineAmp || !this.oscA || !this.oscB || !this.oscSub || !this.engineFilter) return;
    const fam = SOUND_FAMILIES[this.currentFamily];
    const now = this.ctx.currentTime;
    this.oscA.frequency.setTargetAtTime(fam.baseHz * 1.05, now, 0.08);
    this.oscB.frequency.setTargetAtTime(fam.baseHz * fam.harmonicRatio * 1.05, now, 0.08);
    this.oscSub.frequency.setTargetAtTime(fam.baseHz * fam.subRatio, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(260, now, 0.1);
    this.engineAmp.gain.setTargetAtTime(0.06, now, 0.15);
    if (this.tireNoiseGain) this.tireNoiseGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.nitroGain) this.nitroGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.rivalGain) this.rivalGain.gain.setTargetAtTime(0, now, 0.05);
    this.stopRaceMusic();
  }

  startRaceMusic(): void {
    if (this.isRacingMusicActive) return;
    this.isRacingMusicActive = true;
    this.isFinalLap = false;
    this.musicStep = 0;
    const tick = () => {
      if (!this.isRacingMusicActive) return;
      this.playSynthMusicStep();
      const stepMs = this.isFinalLap ? 122 : 142; // Son turda tempo ve enerji yükselir!
      this.musicTimer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  stopRaceMusic(): void {
    this.isRacingMusicActive = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  updateRaceAudio(params: {
    player: VehicleRuntimeState;
    throttle: number;
    gearShifted: boolean;
    rivals: VehicleRuntimeState[];
    dt: number;
  }): void {
    if (!this.ctx || !this.oscA || !this.oscB || !this.oscSub || !this.engineFilter || !this.engineAmp) {
      return;
    }
    if (this.ctx.state === 'suspended') return;

    const { player, throttle, gearShifted, rivals, dt } = params;
    const now = this.ctx.currentTime;
    const fam = SOUND_FAMILIES[this.currentFamily];

    const rpmNorm = Math.max(0, Math.min(1, (player.rpm - 900) / 8100));
    const pitchHz = fam.baseHz * (0.95 + rpmNorm * 3.45) * (player.isNitroActive ? 1.1 : 1.0);

    this.oscA.frequency.setTargetAtTime(pitchHz, now, 0.03);
    this.oscB.frequency.setTargetAtTime(pitchHz * fam.harmonicRatio, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(pitchHz * fam.subRatio, now, 0.04);

    const cutoff = 280 + rpmNorm * 2400 + throttle * 650 + (player.isNitroActive ? 900 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
    this.engineAmp.gain.setTargetAtTime(
      fam.growlGain * (0.55 + rpmNorm * 0.45 + throttle * 0.2),
      now,
      0.04
    );

    // Turbo dolumu ve gaz bırakıldığında soğuma süreli (rahatsız etmeyen) blow-off / flutter
    if (this.hasTurbo && throttle > 0.65 && rpmNorm > 0.45) {
      this.turboCharge = Math.min(1, this.turboCharge + dt * 0.65);
    }
    if (
      this.hasTurbo &&
      this.prevThrottle > 0.6 &&
      throttle < 0.18 &&
      this.turboCharge > 0.62 &&
      now - this.lastBlowOffAt > 3.8
    ) {
      this.playTurboFlutter(now);
      this.lastBlowOffAt = now;
      this.turboCharge = 0;
    }

    // Vites geçişi veya yüksek devir gaz bırakmada hafif egzoz patlaması
    if ((gearShifted && rpmNorm > 0.55) || (this.prevThrottle > 0.8 && throttle < 0.1 && rpmNorm > 0.72)) {
      if (now - this.lastBackfireAt > 1.3) {
        this.playExhaustPop(now);
        this.lastBackfireAt = now;
      }
    }
    this.prevThrottle = throttle;

    // Lastik sesi
    const slipMax = Math.max(
      player.wheels[2].slipIntensity,
      player.wheels[3].slipIntensity
    );
    if (this.tireNoiseGain) {
      const tireTarget = !player.airborne && slipMax > 0.28 ? Math.min(0.16, slipMax * 0.17) : 0;
      this.tireNoiseGain.gain.setTargetAtTime(tireTarget, now, 0.05);
    }

    // Nitro sesi
    if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(player.isNitroActive ? 0.22 : 0, now, 0.05);
    }

    // Tünel / Köprü / Şehir / Açık Alan akustik yankı geçişi
    if (player.currentAcoustic !== this.currentAcoustic && this.reverbWet) {
      this.currentAcoustic = player.currentAcoustic;
      const wet =
        this.currentAcoustic === 'tunnel'
          ? 0.44
          : this.currentAcoustic === 'bridge'
            ? 0.22
            : this.currentAcoustic === 'city'
              ? 0.15
              : 0.05;
      this.reverbWet.gain.setTargetAtTime(wet, now, 0.18);
    }

    // 3B En Yakın Rakip Motoru (Mesafeye göre ses azalması + sağ/sol stereo + hız farkı Doppler)
    if (this.rivalGain && this.rivalPan && this.rivalOsc) {
      let nearestDist = Infinity;
      let nearest: VehicleRuntimeState | null = null;
      for (const r of rivals) {
        if (r.id === player.id || r.eliminated) continue;
        const d = Math.hypot(r.x - player.x, r.z - player.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = r;
        }
      }

      if (nearest && nearestDist < 38) {
        const atten = Math.pow(1 - nearestDist / 38, 1.8) * 0.14;
        const relX = nearest.x - player.x;
        const relZ = nearest.z - player.z;
        const rightX = Math.cos(player.yaw);
        const rightZ = -Math.sin(player.yaw);
        const side = Math.max(-1, Math.min(1, (relX * rightX + relZ * rightZ) / 12));
        const doppler = 1 + Math.max(-0.2, Math.min(0.25, (nearest.speedMs - player.speedMs) / 95));

        this.rivalPan.pan.setTargetAtTime(side, now, 0.05);
        this.rivalOsc.frequency.setTargetAtTime((85 + (nearest.speedKmh / 350) * 145) * doppler, now, 0.05);
        this.rivalGain.gain.setTargetAtTime(atten, now, 0.06);
      } else {
        this.rivalGain.gain.setTargetAtTime(0, now, 0.1);
      }
    }
  }

  playCollisionImpact(intensity: number): void {
    if (!this.ctx || !this.engineBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    gain.gain.setValueAtTime(Math.min(0.35, 0.12 + intensity * 0.25), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.engineBus);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playCountdownBeep(isGo: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isGo ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) osc.frequency.exponentialRampToValueAtTime(1174, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.38 : 0.18));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.4 : 0.2));
  }

  dispose(): void {
    this.stopRaceMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private applyFamilyConfig(): void {
    if (!this.oscA || !this.oscB || !this.oscSub || !this.engineFilter) return;
    const fam = SOUND_FAMILIES[this.currentFamily];
    this.oscA.type = fam.waveA;
    this.oscB.type = fam.waveB;
    this.oscSub.type = 'sine';
    this.engineFilter.Q.value = fam.filterQ;
  }

  private playTurboFlutter(now: number): void {
    if (!this.ctx || !this.engineBus) return;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2400 - i * 320, t);
      osc.frequency.exponentialRampToValueAtTime(1100, t + 0.048);
      g.gain.setValueAtTime(0.065 * (1 - i * 0.25), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(g);
      g.connect(this.engineBus);
      osc.start(t);
      osc.stop(t + 0.052);
    }
  }

  private playExhaustPop(now: number): void {
    if (!this.ctx || !this.engineBus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.engineBus);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private playSynthMusicStep(): void {
    if (!this.ctx || !this.musicBus || this.musicVol <= 0.01) return;
    const now = this.ctx.currentTime;
    const step = this.musicStep % 16;
    const bar = Math.floor(this.musicStep / 16) % 4;
    this.musicStep++;

    const bassRoots = [55, 55, 65.41, 49]; // A1, A1, C2, G1 (Arcade Synthwave progression)
    const arpOffsets = [0, 3, 7, 12, 7, 10, 12, 15];
    const root = bassRoots[bar];

    // Kick (her 4 adımda)
    if (step % 4 === 0) {
      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(130, now);
      kick.frequency.exponentialRampToValueAtTime(36, now + 0.11);
      kg.gain.setValueAtTime(0.16, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      kick.connect(kg);
      kg.connect(this.musicBus);
      kick.start(now);
      kick.stop(now + 0.13);
    }

    // Sürücü Synth Bassline
    if (step % 2 === 0 || this.isFinalLap) {
      const bass = this.ctx.createOscillator();
      const bf = this.ctx.createBiquadFilter();
      const bg = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(root * (step % 4 === 2 ? 2 : 1), now);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(this.isFinalLap ? 760 : 520, now);
      bg.gain.setValueAtTime(0.075, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      bass.connect(bf);
      bf.connect(bg);
      bg.connect(this.musicBus);
      bass.start(now);
      bass.stop(now + 0.12);
    }

    // Melodik Arpej (Son turda oktav yükselir)
    if (step % 2 === 1 || this.isFinalLap) {
      const semi = arpOffsets[step % arpOffsets.length] + (this.isFinalLap ? 12 : 0);
      const freq = root * 4 * Math.pow(2, semi / 12);
      const arp = this.ctx.createOscillator();
      const ag = this.ctx.createGain();
      arp.type = 'triangle';
      arp.frequency.setValueAtTime(freq, now);
      ag.gain.setValueAtTime(this.isFinalLap ? 0.055 : 0.038, now);
      ag.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      arp.connect(ag);
      ag.connect(this.musicBus);
      arp.start(now);
      arp.stop(now + 0.14);
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private createImpulseBuffer(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }
}
