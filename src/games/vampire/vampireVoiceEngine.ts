/**
 * Reka Vampir Köylü 3D — WebRTC + Yakınlık Sesli Sohbet Motoru
 *
 * Kurallar:
 *  - Lobide: Herkes konuşabilir; `proximityVoice` açıksa uzaklaştıkça ses doğal biçimde azalır.
 *  - Gecede: `nightVoiceMuted` açıksa mikrofon otomatik susturulur.
 *  - Tartışmada: Tüm yaşayan oyuncular birbirini net duyar; konuşan avatarın etrafında ses halkası parlar.
 *  - Hayaletler: Yalnızca diğer hayaletleri duyar ve yalnızca hayaletlerle konuşabilir!
 */

export interface VampireVoiceSignalPayload {
  from: string;
  to: string;
  kind: 'offer' | 'answer' | 'ice';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface RemotePeerAudio {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  gainNode: GainNode | null;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class VampireProximityVoiceEngine {
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterTimer = 0;
  private peers = new Map<string, RemotePeerAudio>();
  private micEnabled = false;
  private lastSpeaking = false;
  private localId = '';
  private onSignalOut: ((sig: VampireVoiceSignalPayload) => void) | null = null;
  private onSpeakingChange: ((speaking: boolean) => void) | null = null;

  configure(params: {
    localId: string;
    onSignalOut?: (sig: VampireVoiceSignalPayload) => void;
    onSpeakingChange?: (speaking: boolean) => void;
  }) {
    this.localId = params.localId;
    this.onSignalOut = params.onSignalOut ?? null;
    this.onSpeakingChange = params.onSpeakingChange ?? null;
  }

  isMicActive(): boolean {
    return this.micEnabled;
  }

  async setMicEnabled(enable: boolean): Promise<{ ok: boolean; error?: string }> {
    if (!enable) {
      this.micEnabled = false;
      if (this.localStream) {
        this.localStream.getAudioTracks().forEach((tr) => {
          tr.enabled = false;
        });
      }
      this.emitSpeaking(false);
      return { ok: true };
    }

    try {
      if (!this.localStream) {
        if (!navigator.mediaDevices?.getUserMedia) {
          return { ok: false, error: 'Bu cihazda mikrofon erişimi desteklenmiyor.' };
        }
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) {
          this.audioCtx = new AC();
          const src = this.audioCtx.createMediaStreamSource(this.localStream);
          this.analyser = this.audioCtx.createAnalyser();
          this.analyser.fftSize = 256;
          src.connect(this.analyser);
          this.startMeterLoop();
        }

        // Mevcut peer bağlantılarına ses kanalını ekle
        for (const peer of this.peers.values()) {
          for (const track of this.localStream.getAudioTracks()) {
            peer.pc.addTrack(track, this.localStream);
          }
        }
      }

      this.localStream.getAudioTracks().forEach((tr) => {
        tr.enabled = true;
      });
      this.micEnabled = true;
      return { ok: true };
    } catch {
      return { ok: false, error: 'Mikrofon izni verilmedi.' };
    }
  }

  private emitSpeaking(val: boolean) {
    if (this.lastSpeaking !== val) {
      this.lastSpeaking = val;
      this.onSpeakingChange?.(val);
    }
  }

  private startMeterLoop() {
    if (this.meterTimer) window.clearInterval(this.meterTimer);
    const data = new Uint8Array(128);
    this.meterTimer = window.setInterval(() => {
      if (!this.micEnabled || !this.analyser) {
        this.emitSpeaking(false);
        return;
      }
      this.analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i += 1) {
        const v = Math.abs(data[i] - 128) / 128;
        if (v > peak) peak = v;
      }
      this.emitSpeaking(peak > 0.055);
    }, 160);
  }

  async connectToPeer(remoteId: string, initiator: boolean): Promise<void> {
    if (!remoteId || remoteId === this.localId || this.peers.has(remoteId)) return;
    if (typeof RTCPeerConnection === 'undefined') return;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    let gainNode: GainNode | null = null;

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.onSignalOut?.({
          from: this.localId,
          to: remoteId,
          kind: 'ice',
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      audioEl.srcObject = stream;
      if (this.audioCtx) {
        try {
          const src = this.audioCtx.createMediaStreamSource(stream);
          gainNode = this.audioCtx.createGain();
          src.connect(gainNode);
          gainNode.connect(this.audioCtx.destination);
          audioEl.muted = true;
        } catch {
          // fallback: native audio element
        }
      }
    };

    this.peers.set(remoteId, { pc, audioEl, gainNode });

    if (initiator) {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      this.onSignalOut?.({
        from: this.localId,
        to: remoteId,
        kind: 'offer',
        sdp: offer,
      });
    }
  }

  async handleIncomingSignal(sig: VampireVoiceSignalPayload): Promise<void> {
    if (sig.to !== this.localId) return;
    if (!this.peers.has(sig.from)) {
      await this.connectToPeer(sig.from, false);
    }
    const peer = this.peers.get(sig.from);
    if (!peer) return;

    if (sig.kind === 'offer' && sig.sdp) {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      this.onSignalOut?.({
        from: this.localId,
        to: sig.from,
        kind: 'answer',
        sdp: answer,
      });
    } else if (sig.kind === 'answer' && sig.sdp) {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
    } else if (sig.kind === 'ice' && sig.candidate) {
      await peer.pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
    }
  }

  /**
   * 3D mesafe ve Hayalet/Gece kurallarına göre her oyuncunun duyulma seviyesini (0..1) günceller.
   */
  updateSpatialMix(params: {
    localPos: { x: number; z: number };
    localIsGhost: boolean;
    nightMuted: boolean;
    proximityEnabled: boolean;
    remotes: Array<{ id: string; x: number; z: number; isGhost: boolean }>;
  }) {
    for (const r of params.remotes) {
      const peer = this.peers.get(r.id);
      if (!peer) continue;

      let volume = 1;
      if (params.nightMuted) {
        volume = 0;
      } else if (r.isGhost && !params.localIsGhost) {
        // Yaşayanlar hayaletleri ASLA duyamaz!
        volume = 0;
      } else if (params.localIsGhost && !r.isGhost) {
        // Hayaletler yalnızca diğer hayaletlerle konuşur (yaşayanları kısık izleyebilir veya kapalı)
        volume = 0.25;
      } else if (params.proximityEnabled) {
        const dist = Math.hypot(r.x - params.localPos.x, r.z - params.localPos.z);
        volume = Math.max(0.08, Math.min(1, 1 / (1 + (dist / 8) * (dist / 8))));
      }

      if (peer.gainNode) {
        peer.gainNode.gain.value = volume;
      } else {
        peer.audioEl.volume = volume;
      }
    }
  }

  dispose() {
    if (this.meterTimer) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = 0;
    }
    for (const peer of this.peers.values()) {
      peer.pc.close();
      peer.audioEl.srcObject = null;
    }
    this.peers.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((tr) => tr.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.micEnabled = false;
  }
}
