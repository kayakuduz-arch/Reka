import type { VoiceEffectDef } from './voiceEffects';

/**
 * %100 Yerel Web Audio C++ Düğümleri ile Gerçek Zamanlı Arama Ses Değiştirici (Voice Mod).
 * - ScriptProcessor / JS ana iş parçacığı döngüsü KULLANMAZ -> kasma, takılma veya WebRTC kopması yaratmaz.
 * - Çift gecikmeli çapraz geçişli (Dual-Delay Crossfade / Jungle) perde kaydırıcı ile
 *   canlı konuşma hızını bozmadan sesi anlık inceltir (Çocuk, Bebek, Sincap, Helyum)
 *   veya kalınlaştırır (Dev, Canavar, Şeytan, Karanlık Lord, Yaşlı, Kalın Bas).
 * - Aynı MediaStreamAudioDestinationNode korunduğu için 30 efekt arası geçiş <5ms sürer.
 */

const PITCH_BUFFER_TIME = 0.085; // 85ms: insan sesi için doğal, düşük gecikmeli pencere

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(1, amount) * 1.8;
  const nSamples = 1024;
  const curve = new Float32Array(new ArrayBuffer(nSamples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; i += 1) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function makeBitcrushCurve(bits: number): Float32Array<ArrayBuffer> {
  const nSamples = 1024;
  const levels = Math.pow(2, Math.max(2, Math.min(7, bits))) - 1;
  const curve = new Float32Array(new ArrayBuffer(nSamples * 4));
  for (let i = 0; i < nSamples; i += 1) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = Math.round(x * levels) / levels;
  }
  return curve;
}

function createDelayRampBuffer(
  ctx: AudioContext,
  lengthSec: number,
  pitchUp: boolean,
  phaseShiftHalf: boolean
): AudioBuffer {
  const len = Math.max(128, Math.round(ctx.sampleRate * lengthSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    let phase = i / len;
    if (phaseShiftHalf) phase = (phase + 0.5) % 1;
    // pitchUp -> gecikme 1->0 azalır (Doppler ince perde); pitchDown -> gecikme 0->1 artar (kalın perde)
    data[i] = pitchUp ? 1 - phase : phase;
  }
  return buf;
}

function createHannFadeBuffer(
  ctx: AudioContext,
  lengthSec: number,
  phaseShiftHalf: boolean
): AudioBuffer {
  const len = Math.max(128, Math.round(ctx.sampleRate * lengthSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    let phase = i / len;
    if (phaseShiftHalf) phase = (phase + 0.5) % 1;
    // Hann penceresi: rampanın başa sardığı noktada (phase=0 / phase=1) kazanç 0 -> sıfır çıtırtı!
    data[i] = 0.5 * (1 - Math.cos(2 * Math.PI * phase));
  }
  return buf;
}

export class LiveCallVoiceEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private destinationNode: MediaStreamAudioDestinationNode | null = null;
  private inputBus: GainNode | null = null;
  private outputComp: DynamicsCompressorNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeStoppables: Array<{ stop: () => void }> = [];
  private currentEffectId: string | null = null;
  private rawTrackId: string | null = null;

  public async ensureInitialized(rawMicTrack: MediaStreamTrack): Promise<MediaStreamTrack> {
    if (this.ctx && this.destinationNode && this.rawTrackId === rawMicTrack.id) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      const tr = this.destinationNode.stream.getAudioTracks()[0];
      if (tr && tr.readyState === 'live') return tr;
    }

    this.destroy();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Bu cihazda canlı ses efekti desteklenmiyor.');
    }

    // Android WebView'da 'interactive' çok küçük arabellek nedeniyle cızırtı yapabilir; 'balanced' temiz & akıcıdır
    const ctx = new AudioCtx({ latencyHint: 'balanced' });
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const micOnlyStream = new MediaStream([rawMicTrack]);
    const source = ctx.createMediaStreamSource(micOnlyStream);
    const inputBus = ctx.createGain();
    inputBus.gain.value = 1.0;

    const outputComp = ctx.createDynamicsCompressor();
    outputComp.threshold.value = -16;
    outputComp.knee.value = 18;
    outputComp.ratio.value = 4;
    outputComp.attack.value = 0.004;
    outputComp.release.value = 0.12;

    const destination = ctx.createMediaStreamDestination();

    source.connect(inputBus);
    inputBus.connect(outputComp);
    outputComp.connect(destination);

    this.ctx = ctx;
    this.sourceNode = source;
    this.inputBus = inputBus;
    this.outputComp = outputComp;
    this.destinationNode = destination;
    this.rawTrackId = rawMicTrack.id;

    const processedTrack = destination.stream.getAudioTracks()[0];
    if (!processedTrack) {
      this.destroy();
      throw new Error('Canlı ses çıkış kanalı oluşturulamadı.');
    }
    return processedTrack;
  }

  public getProcessedTrack(): MediaStreamTrack | null {
    const tr = this.destinationNode?.stream.getAudioTracks()[0] || null;
    return tr && tr.readyState === 'live' ? tr : null;
  }

  public getActiveEffectId(): string | null {
    return this.currentEffectId;
  }

  private clearActiveChain(): void {
    for (const s of this.activeStoppables) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    this.activeStoppables = [];

    for (const n of this.activeNodes) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeNodes = [];

    if (this.inputBus) {
      try {
        this.inputBus.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private trackNode<T extends AudioNode>(node: T): T {
    this.activeNodes.push(node);
    return node;
  }

  /**
   * Çift gecikmeli çapraz geçişli gerçek zamanlı perde kaydırıcı (Jungle algoritması).
   * pitchRatio > 1 -> ince ses (Çocuk/Sincap/Helyum), pitchRatio < 1 -> kalın ses (Dev/Canavar/Yaşlı).
   */
  private attachPitchShifter(
    ctx: AudioContext,
    input: AudioNode,
    pitchRatio: number
  ): AudioNode {
    const delta = Math.abs(pitchRatio - 1);
    if (delta < 0.03) return input;

    const pitchUp = pitchRatio > 1;
    // Gecikme tarama süresi: T = PITCH_BUFFER_TIME / |ratio - 1|
    const cycleSec = Math.max(0.06, Math.min(1.2, PITCH_BUFFER_TIME / delta));

    const outSum = this.trackNode(ctx.createGain());
    outSum.gain.value = 1.15;

    const buildBranch = (halfOffset: boolean) => {
      const delay = this.trackNode(ctx.createDelay(0.5));
      delay.delayTime.value = 0.008;

      const modSrc = this.trackNode(ctx.createBufferSource());
      modSrc.buffer = createDelayRampBuffer(ctx, cycleSec, pitchUp, halfOffset);
      modSrc.loop = true;

      const modGain = this.trackNode(ctx.createGain());
      modGain.gain.value = PITCH_BUFFER_TIME;

      const fadeSrc = this.trackNode(ctx.createBufferSource());
      fadeSrc.buffer = createHannFadeBuffer(ctx, cycleSec, halfOffset);
      fadeSrc.loop = true;

      const fadeGain = this.trackNode(ctx.createGain());
      fadeGain.gain.value = 0;

      modSrc.connect(modGain);
      modGain.connect(delay.delayTime);
      fadeSrc.connect(fadeGain.gain);

      input.connect(delay);
      delay.connect(fadeGain);
      fadeGain.connect(outSum);

      const now = ctx.currentTime;
      modSrc.start(now);
      fadeSrc.start(now);
      this.activeStoppables.push(modSrc, fadeSrc);
    };

    buildBranch(false);
    buildBranch(true);
    return outSum;
  }

  /**
   * 30 efektten birini canlı Web Audio zincirine <5ms içinde sıcak geçişle uygular.
   */
  public setEffect(effect: VoiceEffectDef | null): void {
    const ctx = this.ctx;
    const inputBus = this.inputBus;
    const outputComp = this.outputComp;
    if (!ctx || !inputBus || !outputComp) return;

    this.clearActiveChain();
    this.currentEffectId = effect?.id || null;

    if (!effect) {
      inputBus.connect(outputComp);
      return;
    }

    let current: AudioNode = inputBus;

    // 1) Gerçek zamanlı perde kaydırma (Çocuk, Bebek, Sincap, Helyum, Dev, Canavar, Yaşlı vb.)
    if (Math.abs(effect.rate - 1.0) >= 0.03) {
      current = this.attachPitchShifter(ctx, current, effect.rate);
    }

    // 2) Koro / çoklu ses katmanı (Koro, Katedral)
    if (effect.chorus) {
      const chorusSum = this.trackNode(ctx.createGain());
      chorusSum.gain.value = 1.0;

      const dry = this.trackNode(ctx.createGain());
      dry.gain.value = 0.85;
      current.connect(dry);
      dry.connect(chorusSum);

      const { delayOffsets, wet } = effect.chorus;
      delayOffsets.slice(0, 3).forEach((baseDelay, idx) => {
        const d = this.trackNode(ctx.createDelay(0.25));
        d.delayTime.value = Math.min(0.08, Math.max(0.012, baseDelay));

        const lfo = this.trackNode(ctx.createOscillator());
        lfo.type = 'sine';
        lfo.frequency.value = 1.2 + idx * 0.7;

        const lfoDepth = this.trackNode(ctx.createGain());
        lfoDepth.gain.value = 0.004;

        const voiceGain = this.trackNode(ctx.createGain());
        voiceGain.gain.value = (wet || 0.45) / Math.max(1, delayOffsets.length);

        lfo.connect(lfoDepth);
        lfoDepth.connect(d.delayTime);
        current.connect(d);
        d.connect(voiceGain);
        voiceGain.connect(chorusSum);

        lfo.start();
        this.activeStoppables.push(lfo);
      });

      current = chorusSum;
    }

    // 3) Ring Modülasyon (Robot, Sayborg, Uzaylı, Şeytan, Canavar)
    if (effect.ringMod) {
      const { freq, depth, wave = 'sine' } = effect.ringMod;
      const modGain = this.trackNode(ctx.createGain());
      modGain.gain.value = 1 - depth * 0.5;

      const osc = this.trackNode(ctx.createOscillator());
      osc.type = wave;
      osc.frequency.value = freq;

      const oscScale = this.trackNode(ctx.createGain());
      oscScale.gain.value = depth * 0.5;

      osc.connect(oscScale);
      oscScale.connect(modGain.gain);
      current.connect(modGain);
      osc.start();
      this.activeStoppables.push(osc);
      current = modGain;
    }

    // 4) Tremolo / Titreme (Yaşlı, Su Altı, Hayalet, Eski Plak)
    if (effect.tremolo) {
      const { freq, depth } = effect.tremolo;
      const tremGain = this.trackNode(ctx.createGain());
      tremGain.gain.value = 1 - depth * 0.5;

      const lfo = this.trackNode(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = freq;

      const lfoAmp = this.trackNode(ctx.createGain());
      lfoAmp.gain.value = depth * 0.5;

      lfo.connect(lfoAmp);
      lfoAmp.connect(tremGain.gain);
      current.connect(tremGain);
      lfo.start();
      this.activeStoppables.push(lfo);
      current = tremGain;
    }

    // 5) Distorsiyon / Megafon / Telsiz / Telefon / Canavar
    if (effect.distortion && effect.distortion > 0) {
      const shaper = this.trackNode(ctx.createWaveShaper());
      shaper.curve = makeDistortionCurve(effect.distortion);
      shaper.oversample = '2x';
      current.connect(shaper);
      current = shaper;
    }

    // 6) Retro 8-Bit (Yerel C++ basamaklı WaveShaper kuantizer)
    if (effect.bitcrush) {
      const crusher = this.trackNode(ctx.createWaveShaper());
      crusher.curve = makeBitcrushCurve(effect.bitcrush.bits);
      crusher.oversample = 'none';
      current.connect(crusher);
      current = crusher;
    }

    // 7) Biquad Filtre Zinciri (EQ / Çocuk / Dev / Telefon / Radyo / Su Altı)
    if (effect.filters && effect.filters.length > 0) {
      for (const f of effect.filters) {
        const bq = this.trackNode(ctx.createBiquadFilter());
        bq.type = f.type;
        bq.frequency.value = f.freq;
        if (typeof f.q === 'number') bq.Q.value = f.q;
        if (typeof f.gain === 'number') bq.gain.value = f.gain;
        current.connect(bq);
        current = bq;
      }
    }

    // 8) Yankı / Mekân (Mağara, Katedral, Stadyum, Konser, Hayalet, Dev)
    if (effect.echo) {
      const { delaySec, feedback, wet, lpfFreq } = effect.echo;
      const mix = this.trackNode(ctx.createGain());
      const dryGain = this.trackNode(ctx.createGain());
      dryGain.gain.value = 1.0;

      const wetGain = this.trackNode(ctx.createGain());
      wetGain.gain.value = Math.min(0.65, wet);

      const delay = this.trackNode(ctx.createDelay(1.0));
      delay.delayTime.value = Math.min(0.45, delaySec);

      const fbGain = this.trackNode(ctx.createGain());
      fbGain.gain.value = Math.min(0.58, feedback);

      current.connect(dryGain);
      dryGain.connect(mix);

      current.connect(delay);
      if (lpfFreq) {
        const lpf = this.trackNode(ctx.createBiquadFilter());
        lpf.type = 'lowpass';
        lpf.frequency.value = lpfFreq;
        delay.connect(lpf);
        lpf.connect(fbGain);
        lpf.connect(wetGain);
      } else {
        delay.connect(fbGain);
        delay.connect(wetGain);
      }
      fbGain.connect(delay);
      wetGain.connect(mix);
      current = mix;
    }

    const makeup = this.trackNode(ctx.createGain());
    makeup.gain.value = 1.25;
    current.connect(makeup);
    makeup.connect(outputComp);
  }

  public destroy(): void {
    this.clearActiveChain();
    this.currentEffectId = null;
    this.rawTrackId = null;
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.outputComp) {
      try {
        this.outputComp.disconnect();
      } catch {
        // ignore
      }
      this.outputComp = null;
    }
    if (this.destinationNode) {
      this.destinationNode.stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.destinationNode = null;
    }
    this.inputBus = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
