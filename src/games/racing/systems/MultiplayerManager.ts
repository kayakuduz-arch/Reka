import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../../services/supabaseClient';
import {
  racingHeartbeat,
  racingSyncCheckpoint,
} from '../../../services/racingService';
import type { NetCarSnapshot, VehicleRuntimeState } from '../types';
import { AntiCheatValidator } from './AntiCheatValidator';

interface RemoteSnapshotBuffer {
  snapshots: NetCarSnapshot[];
  lastReceivedAt: number;
  disconnectedSince: number | null;
}

/**
 * MultiplayerManager — 2–10 gerçek zamanlı oyuncu için:
 * - 18Hz düşük gecikmeli Supabase Realtime Broadcast telemetri yayını
 * - 110ms Snapshot Interpolation + Hız Vektörü (Dead-Reckoning) Prediction
 *   (rakip araçlar internet gecikmesinde asla titremez, pürüzsüz akar!)
 * - Sunucu otoriteli Checkpoint Reconciliation
 * - 15–30 saniyelik bağlantı kopması toleransı ve otomatik canlı Reconnect
 */
export class MultiplayerManager {
  private roomId: string | null = null;
  private localUserId: string | null = null;
  private channel: RealtimeChannel | null = null;
  private buffers = new Map<string, RemoteSnapshotBuffer>();
  private validator = new AntiCheatValidator();

  private seq = 0;
  private lastBroadcastAt = 0;
  private heartbeatInterval: number | null = null;
  private reconnectDeadlineAt: number | null = null;
  private connectionState: 'connected' | 'reconnecting' | 'offline' = 'connected';

  private onConnectionChange?: (state: 'connected' | 'reconnecting' | 'offline', remainingSec: number) => void;
  private onRoomTableChange?: () => void;

  private handleOnline = () => {
    if (this.roomId) {
      this.connectionState = 'connected';
      this.reconnectDeadlineAt = null;
      void racingHeartbeat(this.roomId, false).catch(() => undefined);
      this.onConnectionChange?.('connected', 30);
    }
  };

  private handleOffline = () => {
    if (this.roomId && this.connectionState === 'connected') {
      this.connectionState = 'reconnecting';
      this.reconnectDeadlineAt = performance.now() + 28000; // 28 saniyelik reconnect koruması
      this.onConnectionChange?.('reconnecting', 28);
    }
  };

  connect(params: {
    roomId: string;
    localUserId: string;
    onConnectionChange?: (state: 'connected' | 'reconnecting' | 'offline', remainingSec: number) => void;
    onRoomTableChange?: () => void;
  }): void {
    this.disconnect();
    this.roomId = params.roomId;
    this.localUserId = params.localUserId;
    this.onConnectionChange = params.onConnectionChange;
    this.onRoomTableChange = params.onRoomTableChange;

    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);

    const ch = supabase.channel(`reka_racing_room_${params.roomId}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: params.localUserId },
      },
    });

    ch.on('broadcast', { event: 'car_snap' }, ({ payload }) => {
      const snap = payload as NetCarSnapshot;
      if (!snap || !snap.userId || snap.userId === this.localUserId) return;

      const verdict = this.validator.validateIncomingSnapshot(snap);
      if (!verdict.valid) return;

      let buf = this.buffers.get(snap.userId);
      if (!buf) {
        buf = { snapshots: [], lastReceivedAt: performance.now(), disconnectedSince: null };
        this.buffers.set(snap.userId, buf);
      }
      buf.lastReceivedAt = performance.now();
      buf.disconnectedSince = null;
      buf.snapshots.push({ ...snap, sentAt: performance.now() });
      if (buf.snapshots.length > 12) {
        buf.snapshots.shift();
      }
    });

    ch.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'racing_rooms',
        filter: `id=eq.${params.roomId}`,
      },
      () => this.onRoomTableChange?.()
    );

    ch.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'racing_room_players',
        filter: `room_id=eq.${params.roomId}`,
      },
      () => this.onRoomTableChange?.()
    );

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        this.connectionState = 'connected';
        this.reconnectDeadlineAt = null;
        void ch.track({ userId: params.localUserId, onlineAt: Date.now() });
        this.onConnectionChange?.('connected', 30);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (!this.reconnectDeadlineAt) {
          this.reconnectDeadlineAt = performance.now() + 28000;
        }
        this.connectionState = 'reconnecting';
        const rem = Math.max(0, Math.ceil((this.reconnectDeadlineAt - performance.now()) / 1000));
        this.onConnectionChange?.(rem > 0 ? 'reconnecting' : 'offline', rem);
      }
    });

    this.channel = ch;

    this.heartbeatInterval = window.setInterval(() => {
      if (!this.roomId) return;
      if (this.reconnectDeadlineAt) {
        const rem = Math.max(0, Math.ceil((this.reconnectDeadlineAt - performance.now()) / 1000));
        this.onConnectionChange?.(rem > 0 ? 'reconnecting' : 'offline', rem);
      }
      void racingHeartbeat(this.roomId, !navigator.onLine).catch(() => undefined);
    }, 6000);
  }

  broadcastLocalCar(car: VehicleRuntimeState, nowMs: number): void {
    if (!this.channel || !this.localUserId) return;
    // 18 Hz (~55ms) ağ yayın hızı: mobil bant genişliği dostu, interpolasyonla 60+ FPS akıcılıkta
    if (nowMs - this.lastBroadcastAt < 55) return;
    this.lastBroadcastAt = nowMs;
    this.seq += 1;

    const payload: NetCarSnapshot = {
      userId: this.localUserId,
      seq: this.seq,
      sentAt: Date.now(),
      x: Math.round(car.x * 100) / 100,
      y: Math.round(car.y * 100) / 100,
      z: Math.round(car.z * 100) / 100,
      vx: Math.round(car.vx * 100) / 100,
      vy: Math.round(car.vy * 100) / 100,
      vz: Math.round(car.vz * 100) / 100,
      yaw: Math.round(car.yaw * 1000) / 1000,
      pitch: Math.round(car.pitch * 1000) / 1000,
      roll: Math.round(car.roll * 1000) / 1000,
      speedKmh: Math.round(car.speedKmh * 10) / 10,
      steer: Math.round(car.steerAngle * 100) / 100,
      isDrifting: car.isDrifting,
      driftAngle: Math.round(car.driftAngle * 100) / 100,
      isNitroActive: car.isNitroActive,
      nitroAmount: Math.round(car.nitroAmount),
      currentLap: car.currentLap,
      currentCheckpoint: car.currentCheckpoint,
      totalProgress: Math.round(car.totalProgress * 10000) / 10000,
      finished: car.finished,
      finishTimeMs: car.finishTimeMs,
    };

    void this.channel.send({
      type: 'broadcast',
      event: 'car_snap',
      payload,
    });
  }

  /**
   * Sunucu doğrulamalı checkpoint uzlaştırması (Server Reconciliation).
   */
  async syncAuthoritativeCheckpoint(
    car: VehicleRuntimeState,
    maxAllowedKmh: number
  ): Promise<void> {
    if (!this.roomId) return;
    try {
      const res = await racingSyncCheckpoint({
        roomId: this.roomId,
        lap: car.currentLap,
        checkpoint: car.currentCheckpoint,
        trackProgress: car.totalProgress,
        speedKmh: car.speedKmh,
        nitroAmount: car.nitroAmount,
        driftMeters: car.totalDriftMeters,
        nearMisses: car.nearMissCount,
        cleanSections: car.cleanSections,
        maxAllowedKmh,
      });
      // Sunucu hile / anormal sıçrama tespit ederse yerel ilerlemeyi sunucu durumuna geri uzlaştır
      if (!res.accepted && res.flagged && typeof res.validProgress === 'number') {
        car.currentLap = res.validLap ?? car.currentLap;
        car.currentCheckpoint = res.validCheckpoint ?? car.currentCheckpoint;
        car.totalProgress = res.validProgress;
      }
    } catch {
      // Kısa ağ dalgalanmalarında 30sn reconnect tamponu devreye girer
    }
  }

  /**
   * Snapshot Interpolation + Hız Tahmini (Prediction) ile rakip araçları pürüzsüz günceller.
   */
  interpolateRemoteCars(remoteCars: VehicleRuntimeState[], nowPerfMs: number, dt: number): void {
    const renderTime = nowPerfMs - 110; // 110ms interpolasyon tamponu

    for (const car of remoteCars) {
      if (car.isBot) continue;
      const buf = this.buffers.get(car.userId);
      if (!buf || buf.snapshots.length === 0) continue;

      const snaps = buf.snapshots;
      const latest = snaps[snaps.length - 1];
      const silenceMs = nowPerfMs - buf.lastReceivedAt;

      // 30 saniyeye kadar geçici kopan oyuncuyu pistten atma, yarı saydam hayalet korumasında tut
      if (silenceMs > 3500) {
        car.respawnGhostTimer = 0.5;
      }

      if (snaps.length >= 2 && renderTime <= latest.sentAt) {
        // İki snapshot arasında pürüzsüz Hermite/Lineer interpolasyon
        let s0 = snaps[0];
        let s1 = snaps[snaps.length - 1];
        for (let i = 0; i < snaps.length - 1; i++) {
          if (snaps[i].sentAt <= renderTime && snaps[i + 1].sentAt >= renderTime) {
            s0 = snaps[i];
            s1 = snaps[i + 1];
            break;
          }
        }
        const span = Math.max(1, s1.sentAt - s0.sentAt);
        const alpha = Math.max(0, Math.min(1, (renderTime - s0.sentAt) / span));

        car.x = s0.x + (s1.x - s0.x) * alpha;
        car.y = s0.y + (s1.y - s0.y) * alpha;
        car.z = s0.z + (s1.z - s0.z) * alpha;
        car.yaw = this.lerpAngle(s0.yaw, s1.yaw, alpha);
        car.pitch = s0.pitch + (s1.pitch - s0.pitch) * alpha;
        car.roll = s0.roll + (s1.roll - s0.roll) * alpha;
        car.speedKmh = s0.speedKmh + (s1.speedKmh - s0.speedKmh) * alpha;
        car.speedMs = car.speedKmh / 3.6;
        car.steerAngle = s0.steer + (s1.steer - s0.steer) * alpha;
        car.isDrifting = s1.isDrifting;
        car.driftAngle = s0.driftAngle + (s1.driftAngle - s0.driftAngle) * alpha;
        car.isNitroActive = s1.isNitroActive;
      } else if (silenceMs < 650) {
        // Kısa paket gecikmesinde hız vektörüyle ileri yönlü tahmin (Dead-Reckoning Prediction)
        const extrapSec = Math.min(0.35, (nowPerfMs - latest.sentAt) / 1000);
        const targetX = latest.x + latest.vx * extrapSec * 0.45;
        const targetZ = latest.z + latest.vz * extrapSec * 0.45;
        car.x += (targetX - car.x) * Math.min(1, dt * 14);
        car.y += (latest.y - car.y) * Math.min(1, dt * 14);
        car.z += (targetZ - car.z) * Math.min(1, dt * 14);
        car.yaw = this.lerpAngle(car.yaw, latest.yaw, Math.min(1, dt * 14));
        car.speedKmh = latest.speedKmh;
        car.speedMs = latest.speedKmh / 3.6;
        car.isDrifting = latest.isDrifting;
        car.driftAngle = latest.driftAngle;
        car.isNitroActive = latest.isNitroActive;
      }

      car.nitroAmount = latest.nitroAmount;
      car.currentLap = latest.currentLap;
      car.currentCheckpoint = latest.currentCheckpoint;
      car.totalProgress = Math.max(car.totalProgress, latest.totalProgress);
      car.finished = latest.finished;
      car.finishTimeMs = latest.finishTimeMs;

      // Uzak aracın tekerlek dönüşünü hızına göre akıcı döndür
      for (const w of car.wheels) {
        w.spinAngle = (w.spinAngle + (car.speedMs / 0.36) * dt) % (Math.PI * 200);
        w.steerAngle = w.id === 'FL' || w.id === 'FR' ? car.steerAngle : 0;
        w.slipIntensity = car.isDrifting ? 0.75 : 0;
      }
    }
  }

  disconnect(): void {
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    if (this.heartbeatInterval !== null) {
      window.clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.channel) {
      void supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.buffers.clear();
    this.roomId = null;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
}
