import * as THREE from 'three';
import { getVehicleSpec } from '../catalog/vehiclesCatalog';
import { ProceduralCarBuilder, type CarMeshRig } from '../mesh/ProceduralCarBuilder';
import type {
  AIDifficulty,
  RaceMode,
  RacingGameSettings,
  RacingRoomPlayerRow,
  TimeOfDayType,
  VehicleCustomizationConfig,
  VehicleRuntimeState,
  WeatherType,
} from '../types';
import { AIBotController } from './AIBotController';
import { AntiCheatValidator } from './AntiCheatValidator';
import { AudioManager } from './AudioManager';
import { CameraController } from './CameraController';
import { CheckpointManager } from './CheckpointManager';
import { InputManager } from './InputManager';
import { LapManager } from './LapManager';
import { MapManager } from './MapManager';
import { MultiplayerManager } from './MultiplayerManager';
import { PositionManager } from './PositionManager';
import type { TrackSplineSampler } from './TrackSplineSampler';
import { UIManager } from './UIManager';
import { VehicleController } from './VehicleController';
import { VehiclePhysics } from './VehiclePhysics';
import { WeatherSystem } from './WeatherSystem';

export interface RaceHudTelemetry {
  phase: 'intro' | 'countdown' | 'racing' | 'finishing' | 'finished';
  countdownLabel: string | null; // '3' | '2' | '1' | 'BAŞLA!'
  bannerMessage: string | null;
  position: number;
  totalRacers: number;
  currentLap: number;
  totalLaps: number;
  speedKmh: number;
  gear: number;
  rpm: number;
  nitroAmount: number;
  isNitroActive: boolean;
  isDrifting: boolean;
  driftPoints: number;
  elapsedMs: number;
  bestLapMs: number | null;
  finishCountdownSec: number | null;
  modeTimerSec: number | null;
  teamScores: { team1Points: number; team2Points: number } | null;
  connectionState: 'connected' | 'reconnecting' | 'offline';
  reconnectRemainingSec: number;
  leaderboard: Array<{
    id: string;
    userId: string;
    displayName: string;
    username: string;
    isBot: boolean;
    position: number;
    lap: number;
    finished: boolean;
    finishTimeMs: number | null;
    eliminated: boolean;
    vehicleId: string;
    customization: VehicleCustomizationConfig;
    teamId: 1 | 2 | null;
  }>;
}

export interface RaceStartConfig {
  roomId: string | null;
  localUserId: string;
  localDisplayName: string;
  localUsername: string;
  localAvatarUrl: string | null;
  localVehicleId: string;
  localCustomization: Partial<VehicleCustomizationConfig>;
  trackId: string;
  raceMode: RaceMode;
  lapCount: number;
  maxPlayers: number;
  nitroEnabled: boolean;
  collisionsEnabled: boolean;
  performanceEqualized: boolean;
  weather: WeatherType;
  timeOfDay: TimeOfDayType;
  aiBotsEnabled: boolean;
  aiDifficulty: AIDifficulty;
  vehicleClassFilter: string;
  remotePlayers: RacingRoomPlayerRow[];
  settings: RacingGameSettings;
  onHudUpdate: (hud: RaceHudTelemetry) => void;
  onLocalFinished: (summary: {
    position: number;
    finishTimeMs: number;
    bestLapMs: number | null;
    topSpeedKmh: number;
    driftMeters: number;
    nearMisses: number;
    cleanSections: number;
    minPossibleMs: number;
  }) => void;
  onRaceFullyEnded: (finalStandings: VehicleRuntimeState[]) => void;
}

/**
 * RaceManager — 2–10 gerçek zamanlı oyuncu + yapay zekâ rakipleriyle tam 3B yarış döngüsünü,
 * sinematik başlangıç geçişini, 3-2-1-BAŞLA & Mükemmel Kalkış bonusunu, 8 farklı yarış modunu,
 * ilk bitirenden sonraki 45 saniyelik tamamlama geri sayımını, mini harita çizimini ve
 * mobil adaptif FPS optimizasyonunu yönetir.
 */
export class RaceManager {
  readonly inputManager = new InputManager();
  readonly audioManager = new AudioManager();
  private cameraCtrl = new CameraController();
  private mapManager = new MapManager();
  private checkpointMgr = new CheckpointManager();
  private lapMgr = new LapManager();
  private posMgr = new PositionManager();
  private botCtrl = new AIBotController();
  private collisionSolver = new VehiclePhysics();
  private antiCheat = new AntiCheatValidator();
  private netMgr = new MultiplayerManager();
  private weatherSys: WeatherSystem | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private sampler: TrackSplineSampler | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private baseSunIntensity = 1.2;

  private controllers: VehicleController[] = [];
  private rigs = new Map<string, CarMeshRig>();
  private localController: VehicleController | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapOutlinePts: Array<[number, number]> = [];

  private cfg: RaceStartConfig | null = null;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastHudEmitMs = 0;
  private fpsAccumulator = 0;
  private fpsFrames = 0;
  private adaptivePixelRatio = 1.5;

  private stage: 'intro' | 'countdown' | 'racing' | 'finishing' | 'finished' = 'intro';
  private stageTimerSec = 0;
  private raceElapsedMs = 0;
  private lastBeepStep = 99;
  private bannerMessage: string | null = null;
  private bannerTimerSec = 0;

  private finishCountdownSec: number | null = null;
  private eliminationTimerSec = 35;
  private localFinishNotified = false;
  private raceEndNotified = false;

  private connectionState: 'connected' | 'reconnecting' | 'offline' = 'connected';
  private reconnectRemainingSec = 30;

  mountAndStart(
    canvas: HTMLCanvasElement,
    minimapCanvas: HTMLCanvasElement | null,
    config: RaceStartConfig
  ): void {
    this.dispose();
    this.cfg = config;
    this.minimapCanvas = minimapCanvas;

    this.inputManager.attach();
    this.inputManager.setControlScheme(
      config.settings.controlScheme,
      config.settings.tiltSensitivity,
      config.settings.joystickSensitivity ?? 1.0,
      config.settings.autoThrottle ?? false
    );
    this.cameraCtrl.setPreset(config.settings.cameraPreset);

    const localSpec = getVehicleSpec(config.localVehicleId);
    this.audioManager.init(localSpec.soundFamily, localSpec.hasTurbo);
    this.audioManager.setVolumes(
      config.settings.masterVolume,
      config.settings.engineVolume,
      config.settings.musicVolume
    );

    this.adaptivePixelRatio = UIManager.getPixelRatioForQuality(config.settings.graphicsQuality);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: config.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(this.adaptivePixelRatio);
    renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (config.settings.graphicsQuality === 'high' || config.settings.graphicsQuality === 'ultra') {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(
      67,
      (canvas.clientWidth || 16) / Math.max(1, canvas.clientHeight || 9),
      0.25,
      12500
    );
    this.camera = camera;

    const builtTrack = this.mapManager.loadTrackIntoScene({
      scene,
      renderer,
      trackId: config.trackId,
      quality: config.settings.graphicsQuality,
      weather: config.weather,
      timeOfDay: config.timeOfDay,
    });
    this.sampler = builtTrack.sampler;
    this.sunLight = builtTrack.sunLight;
    this.baseSunIntensity = builtTrack.sunLight.intensity;
    this.precomputeMinimapOutline(builtTrack.sampler);

    this.weatherSys = new WeatherSystem(config.settings.graphicsQuality);
    this.weatherSys.mount(scene, config.weather, config.settings.graphicsQuality);

    this.spawnRacers(scene, builtTrack.sampler, config);

    if (config.roomId) {
      this.netMgr.connect({
        roomId: config.roomId,
        localUserId: config.localUserId,
        onConnectionChange: (st, rem) => {
          this.connectionState = st;
          this.reconnectRemainingSec = rem;
        },
      });
    }

    this.stage = 'intro';
    this.stageTimerSec = 0;
    this.raceElapsedMs = 0;
    this.lastBeepStep = 99;
    this.eliminationTimerSec = 35;

    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  updateLiveSettings(settings: RacingGameSettings): void {
    if (!this.cfg) return;
    this.cfg.settings = settings;
    this.inputManager.setControlScheme(
      settings.controlScheme,
      settings.tiltSensitivity,
      settings.joystickSensitivity ?? 1.0,
      settings.autoThrottle ?? false
    );
    this.cameraCtrl.setPreset(settings.cameraPreset);
    this.audioManager.setVolumes(settings.masterVolume, settings.engineVolume, settings.musicVolume);
    if (this.renderer) {
      this.adaptivePixelRatio = UIManager.getPixelRatioForQuality(settings.graphicsQuality);
      this.renderer.setPixelRatio(this.adaptivePixelRatio);
    }
  }

  resize(width: number, height: number): void {
    if (!this.renderer || !this.camera || width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setFinishDeadlineFromServer(isoDeadline: string | null): void {
    if (!isoDeadline) return;
    const remSec = Math.max(3, (new Date(isoDeadline).getTime() - Date.now()) / 1000);
    this.finishCountdownSec = remSec;
    if (this.stage === 'racing') {
      this.stage = 'finishing';
    }
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.inputManager.detach();
    this.netMgr.disconnect();
    this.audioManager.dispose();
    if (this.weatherSys) {
      this.weatherSys.dispose();
      this.weatherSys = null;
    }
    for (const rig of this.rigs.values()) {
      rig.dispose();
    }
    this.rigs.clear();
    this.controllers = [];
    this.localController = null;
    if (this.scene) {
      this.mapManager.unloadCurrentTrack(this.scene);
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.sampler = null;
  }

  private spawnRacers(
    scene: THREE.Scene,
    sampler: TrackSplineSampler,
    config: RaceStartConfig
  ): void {
    const usedSlots = new Set<number>();
    const humanRows = config.remotePlayers.filter((p) => !p.is_spectator);
    const isNight = config.timeOfDay === 'night';

    if (humanRows.length > 0) {
      for (const row of humanRows) {
        const isLocal = row.user_id === config.localUserId;
        const slot = row.grid_slot ?? usedSlots.size;
        usedSlots.add(slot);

        const ctrl = new VehicleController({
          id: row.user_id,
          userId: row.user_id,
          displayName: row.display_name || row.username || 'Oyuncu',
          username: row.username || 'oyuncu',
          avatarUrl: row.avatar_url ?? null,
          isBot: false,
          teamId: row.team_id ?? (config.raceMode === 'team' ? ((slot % 2) + 1) as 1 | 2 : null),
          vehicleId: isLocal ? config.localVehicleId : row.vehicle_id,
          customization: isLocal ? config.localCustomization : row.customization_json,
          gridSlot: slot,
          sampler,
        });

        const rig = ProceduralCarBuilder.build(
          ctrl.state.vehicleId,
          ctrl.state.customization,
          { enableHeadlightSpot: isLocal && isNight }
        );
        scene.add(rig.root);
        this.controllers.push(ctrl);
        this.rigs.set(ctrl.state.id, rig);
        if (isLocal) this.localController = ctrl;
      }
    }

    if (!this.localController) {
      usedSlots.add(0);
      const ctrl = new VehicleController({
        id: config.localUserId,
        userId: config.localUserId,
        displayName: config.localDisplayName,
        username: config.localUsername,
        avatarUrl: config.localAvatarUrl,
        isBot: false,
        teamId: config.raceMode === 'team' ? 1 : null,
        vehicleId: config.localVehicleId,
        customization: config.localCustomization,
        gridSlot: 0,
        sampler,
      });
      const rig = ProceduralCarBuilder.build(
        ctrl.state.vehicleId,
        ctrl.state.customization,
        { enableHeadlightSpot: isNight }
      );
      scene.add(rig.root);
      this.controllers.push(ctrl);
      this.rigs.set(ctrl.state.id, rig);
      this.localController = ctrl;
    }

    // Eksik koltukları isteğe bağlı insanlaştırılmış yapay zekâ botlarla doldur (6–10 araç kaotik rekabeti!)
    if (config.aiBotsEnabled && config.raceMode !== 'time_attack') {
      const targetCount = Math.min(10, Math.max(2, config.maxPlayers));
      let botIdx = 0;
      for (let slot = 0; slot < targetCount && this.controllers.length < targetCount; slot++) {
        if (usedSlots.has(slot)) continue;
        usedSlots.add(slot);
        const ident = AIBotController.pickBotIdentity(botIdx++, config.vehicleClassFilter);
        const botId = `bot_${slot}_${ident.name}`;
        const ctrl = new VehicleController({
          id: botId,
          userId: botId,
          displayName: ident.name,
          username: ident.name.toLowerCase(),
          avatarUrl: null,
          isBot: true,
          botDifficulty: config.aiDifficulty,
          teamId: config.raceMode === 'team' ? ((slot % 2) + 1) as 1 | 2 : null,
          vehicleId: ident.vehicleId,
          gridSlot: slot,
          sampler,
        });
        const rig = ProceduralCarBuilder.build(ctrl.state.vehicleId, ctrl.state.customization, {
          enableHeadlightSpot: false,
        });
        scene.add(rig.root);
        this.controllers.push(ctrl);
        this.rigs.set(ctrl.state.id, rig);
      }
    }
  }

  private showBanner(msg: string, duration = 2.4): void {
    this.bannerMessage = msg;
    this.bannerTimerSec = duration;
  }

  private loop = (nowMs: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    if (!this.renderer || !this.scene || !this.camera || !this.sampler || !this.cfg || !this.localController) {
      return;
    }

    // 30 FPS pil tasarrufu modu seçildiyse kare hızı sınırlayıcı
    const rawDeltaMs = nowMs - this.lastFrameMs;
    if (this.cfg.settings.targetFps === 30 && rawDeltaMs < 31) {
      return;
    }
    this.lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDeltaMs / 1000));
    const timeSec = nowMs / 1000;

    // Adaptif kalite (FPS düşerse piksel yoğunluğunu yumuşakça dengele)
    this.fpsAccumulator += dt;
    this.fpsFrames += 1;
    if (this.fpsAccumulator >= 2.0) {
      const avgFps = this.fpsFrames / this.fpsAccumulator;
      if (avgFps < 34 && this.adaptivePixelRatio > 0.9 && this.cfg.settings.targetFps === 60) {
        this.adaptivePixelRatio = Math.max(0.85, this.adaptivePixelRatio - 0.2);
        this.renderer.setPixelRatio(this.adaptivePixelRatio);
      }
      this.fpsAccumulator = 0;
      this.fpsFrames = 0;
    }

    if (this.bannerTimerSec > 0) {
      this.bannerTimerSec = Math.max(0, this.bannerTimerSec - dt);
      if (this.bannerTimerSec <= 0) this.bannerMessage = null;
    }

    const localInput = this.inputManager.sample(dt);
    const allStates = this.controllers.map((c) => c.state);
    const isNight = this.cfg.timeOfDay === 'night';
    const effWeather = this.weatherSys?.getEffectiveWeather() ?? this.cfg.weather;

    // AŞAMA MAKİNESİ: SİNEMATİK GİRİŞ -> 3-2-1-BAŞLA -> YARIŞ -> 45SN BİTİŞ SAYACI -> PODYUM
    let countdownLabel: string | null = null;
    if (this.stage === 'intro') {
      this.stageTimerSec += dt;
      const introProg = Math.min(1, this.stageTimerSec / 2.1);
      this.cameraCtrl.updateCinematicIntro(
        this.camera,
        this.localController.state,
        allStates,
        introProg
      );
      if (this.stageTimerSec >= 2.1) {
        this.stage = 'countdown';
        this.stageTimerSec = 0;
      }
    } else if (this.stage === 'countdown') {
      this.stageTimerSec += dt;
      const rem = Math.ceil(3.0 - this.stageTimerSec);
      if (rem >= 1 && rem <= 3) {
        countdownLabel = String(rem);
        if (this.lastBeepStep !== rem) {
          this.lastBeepStep = rem;
          this.audioManager.playCountdownBeep(false);
        }
      }
      // Oyuncu geri sayımda devir ayarlayabilir (Mükemmel Kalkış hazırlığı!)
      this.localController.step({
        input: localInput,
        sampler: this.sampler,
        otherCars: allStates,
        nitroEnabled: this.cfg.nitroEnabled,
        performanceEqualized: this.cfg.performanceEqualized,
        weather: effWeather,
        raceActive: false,
        timeSec,
        dt,
      });
      this.cameraCtrl.updateChase(this.camera, this.localController.state, false, timeSec, dt);

      if (this.stageTimerSec >= 3.0) {
        this.stage = 'racing';
        this.stageTimerSec = 0;
        this.audioManager.playCountdownBeep(true);
        this.audioManager.startRaceMusic();
        const perfect = this.localController.evaluateLaunchAtGo();
        if (perfect) {
          this.showBanner('⚡ MÜKEMMEL KALKIŞ! +HIZ & NİTRO', 2.2);
        } else {
          this.showBanner('BAŞLA!', 1.2);
        }
      }
    } else if (this.stage === 'racing' || this.stage === 'finishing') {
      this.raceElapsedMs += dt * 1000;
      if (this.raceElapsedMs < 1100) {
        countdownLabel = 'BAŞLA!';
      }

      // Yerel Oyuncu ve Bot Fizik Adımı
      for (const ctrl of this.controllers) {
        if (!ctrl.state.isBot && ctrl !== this.localController) continue;

        const inp =
          ctrl === this.localController
            ? ctrl.state.finished || ctrl.state.eliminated
              ? { throttle: 0.25, brake: 0, steer: 0, handbrake: false, nitro: false, resetRequested: false }
              : localInput
            : this.botCtrl.computeInput(
                ctrl.state,
                ctrl.state.botDifficulty ?? this.cfg.aiDifficulty,
                this.sampler,
                allStates,
                this.localController.state.totalProgress,
                timeSec,
                dt
              );

        const report = ctrl.step({
          input: inp,
          sampler: this.sampler,
          otherCars: allStates,
          nitroEnabled: this.cfg.nitroEnabled,
          performanceEqualized: this.cfg.performanceEqualized,
          weather: effWeather,
          raceActive: true,
          timeSec,
          dt,
        });

        this.weatherSys?.emitWheelEvents(ctrl.state, report.wheelParticles);

        if (ctrl === this.localController) {
          this.antiCheat.validateLocalFrame(ctrl.state, this.cfg.nitroEnabled);
          if (report.gearShifted) this.cameraCtrl.triggerGearShiftImpulse();
          if (report.nearMissTriggered) this.showBanner('🔥 YAKIN SOLLAMA +NİTRO', 1.4);
          if (report.physics.landingQuality === 'perfect') {
            this.showBanner('✨ MÜKEMMEL İNİŞ!', 1.4);
          }
          if (report.physics.wallCollisionImpact > 0.22) {
            this.cameraCtrl.addTrauma(report.physics.wallCollisionImpact * 0.65);
            this.audioManager.playCollisionImpact(report.physics.wallCollisionImpact);
            this.weatherSys?.emitCollisionSparks(
              ctrl.state.x,
              ctrl.state.y + 0.5,
              ctrl.state.z,
              report.physics.wallCollisionImpact
            );
          }
        }

        // Checkpoint & Tur kontrolü
        const cpOut = this.checkpointMgr.update(ctrl, this.sampler);
        if (cpOut.triggeredReset && ctrl === this.localController) {
          this.showBanner('🔄 SON GÜVENLİ NOKTAYA DÖNÜLDÜ', 1.8);
        }
        if (cpOut.passedNewCheckpoint && ctrl === this.localController && this.cfg.roomId) {
          const maxSpd = this.antiCheat.getMaxAllowedSpeedKmh(
            ctrl.state.vehicleId,
            this.cfg.nitroEnabled
          );
          void this.netMgr.syncAuthoritativeCheckpoint(ctrl.state, maxSpd);
        }
        if (cpOut.completedLap) {
          const lapRes = this.lapMgr.onLapCompleted(
            ctrl.state,
            this.cfg.lapCount,
            this.raceElapsedMs
          );
          if (ctrl === this.localController && lapRes.enteredFinalLap) {
            this.audioManager.setFinalLapIntensity(true);
            this.showBanner('🏁 SON TUR!', 2.5);
          }
          // KNOCKOUT Modu: tur tamamlandığında en son sıradaki araç elenir
          if (this.cfg.raceMode === 'knockout' && !lapRes.finishedRace) {
            this.eliminateLastPlaceRacer();
          }
          if (lapRes.finishedRace) {
            this.handleRacerCrossedFinish(ctrl.state);
          }
        }
      }

      // Çevrim içi rakip araçların pürüzsüz Snapshot Interpolasyonu + Tahmini
      const remoteHumanStates = allStates.filter(
        (s) => !s.isBot && s.id !== this.localController!.state.id
      );
      this.netMgr.interpolateRemoteCars(remoteHumanStates, nowMs, dt);
      if (this.cfg.roomId) {
        this.netMgr.broadcastLocalCar(this.localController.state, nowMs);
      }

      // Araçlar arası fiziksel çarpışmalar (Time Attack hariç)
      const collisionsOn =
        this.cfg.collisionsEnabled && this.cfg.raceMode !== 'time_attack';
      const carHits = this.collisionSolver.resolveCarToCarCollisions(allStates, collisionsOn);
      for (const hit of carHits) {
        this.weatherSys?.emitCollisionSparks(hit.x, hit.y, hit.z, hit.intensity);
        if (hit.aId === this.localController.state.id || hit.bId === this.localController.state.id) {
          this.cameraCtrl.addTrauma(hit.intensity * 0.55);
          this.audioManager.playCollisionImpact(hit.intensity);
        }
      }

      // Özel Yarış Modu Kuralları (Checkpoint Race & Elimination)
      this.stepSpecialRaceModes(allStates, dt);

      // Gerçek zamanlı sıralama hesabı
      this.posMgr.updatePositions(allStates, this.cfg.raceMode);

      // İlk oyuncu bitirdikten sonraki 45 saniyelik tamamlama geri sayımı
      if (this.stage === 'finishing' && this.finishCountdownSec !== null) {
        this.finishCountdownSec = Math.max(0, this.finishCountdownSec - dt);
        const allActiveDone = allStates.every((s) => s.finished || s.eliminated);
        if (this.finishCountdownSec <= 0 || (allActiveDone && this.localController.state.finished)) {
          this.finalizeRace(allStates);
        }
      }

      this.cameraCtrl.updateChase(
        this.camera,
        this.localController.state,
        localInput.brake > 0.2,
        timeSec,
        dt
      );
      this.audioManager.updateRaceAudio({
        player: this.localController.state,
        throttle: localInput.throttle,
        gearShifted: false,
        rivals: allStates,
        dt,
      });
    }

    // 3B Sahne Modellerini, Hareketli Pist Tehlikelerini ve Hava/Parçacıkları Güncelle
    this.mapManager.updateAnimatedHazards(timeSec);
    for (const ctrl of this.controllers) {
      const rig = this.rigs.get(ctrl.state.id);
      if (rig) {
        ProceduralCarBuilder.syncRigToRuntime(
          rig,
          ctrl.state,
          ctrl === this.localController ? localInput.brake > 0.2 : false,
          isNight,
          timeSec
        );
        rig.lod.update(this.camera);
      }
    }

    this.weatherSys?.update(
      this.camera.position,
      this.sunLight,
      this.baseSunIntensity,
      this.cfg.settings.graphicsQuality,
      dt
    );

    this.renderer.render(this.scene, this.camera);

    // 60 FPS Mini Harita Çizimi ve 18Hz HUD Telemetri Bildirimi
    this.renderMinimap(allStates, this.localController.state.id);
    if (nowMs - this.lastHudEmitMs >= 55) {
      this.lastHudEmitMs = nowMs;
      this.emitHud(allStates, countdownLabel);
    }
  };

  private stepSpecialRaceModes(allStates: VehicleRuntimeState[], dt: number): void {
    if (!this.cfg || !this.localController) return;

    if (this.cfg.raceMode === 'elimination') {
      this.eliminationTimerSec -= dt;
      if (this.eliminationTimerSec <= 0) {
        this.eliminationTimerSec = 35;
        this.eliminateLastPlaceRacer();
      }
    } else if (this.cfg.raceMode === 'checkpoint') {
      const loc = this.localController.state;
      if (!loc.finished && !loc.eliminated) {
        loc.checkpointTimeLeftSec = Math.max(0, loc.checkpointTimeLeftSec - dt);
        if (loc.checkpointTimeLeftSec <= 0) {
          loc.eliminated = true;
          this.showBanner('⏱️ SÜRE DOLDU — ELENDİN!', 3.0);
          this.finalizeRace(allStates);
        }
      }
    }
  }

  private eliminateLastPlaceRacer(): void {
    const active = this.controllers
      .map((c) => c.state)
      .filter((s) => !s.eliminated && !s.finished)
      .sort((a, b) => a.totalProgress - b.totalProgress);

    if (active.length <= 1) return;
    const victim = active[0];
    victim.eliminated = true;
    this.showBanner(`💥 ${victim.displayName} ELENDİ!`, 2.5);

    const remaining = active.length - 1;
    if (remaining <= 1) {
      if (!active[active.length - 1].finished) {
        active[active.length - 1].finished = true;
        active[active.length - 1].finishTimeMs = this.raceElapsedMs;
        this.handleRacerCrossedFinish(active[active.length - 1]);
      }
      this.finalizeRace(this.controllers.map((c) => c.state));
    }
  }

  private handleRacerCrossedFinish(racer: VehicleRuntimeState): void {
    if (!this.cfg || !this.localController) return;

    if (this.stage === 'racing') {
      this.stage = 'finishing';
      this.finishCountdownSec = 45; // İlk bitirenden sonra diğer oyunculara 45 saniye tamamlama süresi!
      if (racer.id !== this.localController.state.id) {
        this.showBanner(`🏁 ${racer.displayName} BİTİRDİ! SON 45 SANİYE`, 3.2);
      }
    }

    if (racer.id === this.localController.state.id && !this.localFinishNotified) {
      this.localFinishNotified = true;
      this.posMgr.updatePositions(
        this.controllers.map((c) => c.state),
        this.cfg.raceMode
      );
      const minMs = this.antiCheat.getMinimumPossibleRaceTimeMs(
        this.cfg.trackId,
        this.cfg.lapCount
      );
      this.showBanner(`🏆 ${racer.racePosition}. SIRADA TAMAMLADIN!`, 3.5);
      this.cfg.onLocalFinished({
        position: racer.racePosition,
        finishTimeMs: racer.finishTimeMs ?? Math.round(this.raceElapsedMs),
        bestLapMs: racer.bestLapMs,
        topSpeedKmh: racer.topSpeedKmh,
        driftMeters: racer.totalDriftMeters,
        nearMisses: racer.nearMissCount,
        cleanSections: racer.cleanSections,
        minPossibleMs: minMs,
      });
    }
  }

  private finalizeRace(allStates: VehicleRuntimeState[]): void {
    if (this.raceEndNotified || !this.cfg) return;
    this.raceEndNotified = true;
    this.stage = 'finished';
    this.audioManager.stopRaceMusic();
    const sorted = this.posMgr.updatePositions(allStates, this.cfg.raceMode);
    this.emitHud(sorted, null);
    this.cfg.onRaceFullyEnded(sorted);
  }

  private emitHud(allStates: VehicleRuntimeState[], countdownLabel: string | null): void {
    if (!this.cfg || !this.localController) return;
    const sorted = this.posMgr.updatePositions(allStates, this.cfg.raceMode);
    const loc = this.localController.state;

    const modeTimerSec =
      this.cfg.raceMode === 'elimination'
        ? Math.ceil(this.eliminationTimerSec)
        : this.cfg.raceMode === 'checkpoint'
          ? Math.ceil(loc.checkpointTimeLeftSec)
          : null;

    const teamScores =
      this.cfg.raceMode === 'team' ? this.posMgr.computeTeamScores(sorted) : null;

    this.cfg.onHudUpdate({
      phase: this.stage,
      countdownLabel,
      bannerMessage: this.bannerMessage,
      position: loc.racePosition,
      totalRacers: sorted.length,
      currentLap: Math.min(this.cfg.lapCount, loc.currentLap),
      totalLaps: this.cfg.lapCount,
      speedKmh: Math.round(loc.speedKmh),
      gear: loc.gear,
      rpm: Math.round(loc.rpm),
      nitroAmount: Math.round(loc.nitroAmount),
      isNitroActive: loc.isNitroActive,
      isDrifting: loc.isDrifting,
      driftPoints: loc.currentDriftPoints,
      elapsedMs: this.raceElapsedMs,
      bestLapMs: loc.bestLapMs,
      finishCountdownSec:
        this.finishCountdownSec !== null ? Math.ceil(this.finishCountdownSec) : null,
      modeTimerSec,
      teamScores,
      connectionState: this.connectionState,
      reconnectRemainingSec: this.reconnectRemainingSec,
      leaderboard: sorted.map((s) => ({
        id: s.id,
        userId: s.userId,
        displayName: s.displayName,
        username: s.username,
        isBot: s.isBot,
        position: s.racePosition,
        lap: Math.min(this.cfg!.lapCount, s.currentLap),
        finished: s.finished,
        finishTimeMs: s.finishTimeMs,
        eliminated: s.eliminated,
        vehicleId: s.vehicleId,
        customization: s.customization,
        teamId: s.teamId,
      })),
    });
  }

  private precomputeMinimapOutline(sampler: TrackSplineSampler): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const raw: Array<[number, number]> = [];

    for (let i = 0; i < 160; i++) {
      const p = sampler.getFrameAt(i / 160).position;
      raw.push([p.x, p.z]);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const span = Math.max(1, maxX - minX, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    this.minimapOutlinePts = raw.map(([x, z]) => [
      0.5 + ((x - cx) / span) * 0.76,
      0.5 + ((z - cz) / span) * 0.76,
    ]);
    (this.minimapOutlinePts as unknown as { meta: { cx: number; cz: number; span: number } }).meta = {
      cx,
      cz,
      span,
    };
  }

  private renderMinimap(cars: VehicleRuntimeState[], localId: string): void {
    const c = this.minimapCanvas;
    if (!c || this.minimapOutlinePts.length === 0) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const W = c.width;
    const H = c.height;
    ctx.clearRect(0, 0, W, H);

    // Pist silüeti
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    this.minimapOutlinePts.forEach(([nx, ny], idx) => {
      if (idx === 0) ctx.moveTo(nx * W, ny * H);
      else ctx.lineTo(nx * W, ny * H);
    });
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Bitiş çizgisi damalı işareti
    const [fx, fy] = this.minimapOutlinePts[0];
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillRect(fx * W - 5, fy * H - 5, 10, 10);
    ctx.strokeRect(fx * W - 5, fy * H - 5, 10, 10);

    const meta = (
      this.minimapOutlinePts as unknown as { meta?: { cx: number; cz: number; span: number } }
    ).meta;
    if (meta) {
      // Rakip araç noktaları
      for (const car of cars) {
        if (car.id === localId || car.eliminated) continue;
        const px = (0.5 + ((car.x - meta.cx) / meta.span) * 0.76) * W;
        const py = (0.5 + ((car.z - meta.cz) / meta.span) * 0.76) * H;
        ctx.fillStyle = car.teamId === 2 ? '#fb7185' : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Kendi oyuncumuz: Parlak mor yönlü ok! (Referans Görsel 4!)
      const me = cars.find((x) => x.id === localId);
      if (me) {
        const mx = (0.5 + ((me.x - meta.cx) / meta.span) * 0.76) * W;
        const my = (0.5 + ((me.z - meta.cz) / meta.span) * 0.76) * H;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(-me.yaw + Math.PI);
        ctx.fillStyle = '#c084fc';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -7.5);
        ctx.lineTo(5.5, 6);
        ctx.lineTo(0, 3);
        ctx.lineTo(-5.5, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
