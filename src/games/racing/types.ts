export type VehicleClass =
  | 'STREET'
  | 'SPORT'
  | 'SUPER'
  | 'HYPER'
  | 'MUSCLE'
  | 'RALLY'
  | 'OFF-ROAD'
  | 'PROTOTYPE';

export type EngineSoundFamily =
  | 'inline4_turbo'
  | 'v6_biturbo'
  | 'v8_muscle'
  | 'v10_screamer'
  | 'v12_hyper'
  | 'rally_boxer'
  | 'offroad_v8'
  | 'hybrid_proto';

export type BodyArchetype =
  | 'wedge_hyper'
  | 'jdm_coupe'
  | 'muscle_fastback'
  | 'gt_grand'
  | 'proto_lmp'
  | 'rally_hatch'
  | 'offroad_baja'
  | 'cyber_blade';

export type ExhaustLayout = 'single' | 'dual' | 'quad';

export type PaintFinish = 'standard' | 'metallic' | 'matte' | 'pearlescent';

export type SurfaceType =
  | 'asphalt'
  | 'wet_asphalt'
  | 'sand'
  | 'mud'
  | 'snow'
  | 'ice'
  | 'cobblestone'
  | 'magnetic'
  | 'lunar';

export type AcousticZoneType = 'open' | 'city' | 'bridge' | 'tunnel';

export type WeatherType = 'clear' | 'rain' | 'storm' | 'fog' | 'snow' | 'dynamic';

export type TimeOfDayType = 'day' | 'sunset' | 'night';

export type RaceMode =
  | 'classic'
  | 'checkpoint'
  | 'elimination'
  | 'time_attack'
  | 'team'
  | 'knockout'
  | 'endurance'
  | 'drift_race';

export type RankTier =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'master'
  | 'elite';

export type ControlScheme = 'dpad' | 'joystick' | 'arrows' | 'tilt';

export type CameraPreset = 'close' | 'normal' | 'far';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type AIDifficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type QueueType = 'quick' | 'ranked' | 'friends' | 'private' | 'tournament';

export type RoomPhase = 'lobby' | 'countdown' | 'racing' | 'finishing' | 'finished' | 'cancelled';

export interface VehicleStats {
  /** Maksimum hız (km/s, 235..415) */
  maxSpeed: number;
  /** Hızlanma (0..100) */
  acceleration: number;
  /** Fren gücü (0..100) */
  braking: number;
  /** Viraj kabiliyeti (0..100) */
  cornering: number;
  /** Drift yatkınlığı ve kontrolü (0..100) */
  drift: number;
  /** Ağırlık (kg, 980..2350) */
  weight: number;
  /** Nitro kapasitesi (saniye bazlı enerji, 60..140) */
  nitroCapacity: number;
  /** Nitro itiş gücü (0..100) */
  nitroPower: number;
  /** Yol tutuş (0..100) */
  grip: number;
  /** Denge ve ağırlık merkezi kararlılığı (0..100) */
  balance: number;
}

export interface VehicleSpec {
  id: string;
  index: number;
  name: string;
  tagline: string;
  vehicleClass: VehicleClass;
  archetype: BodyArchetype;
  soundFamily: EngineSoundFamily;
  hasTurbo: boolean;
  exhaustLayout: ExhaustLayout;
  stats: VehicleStats;
  /** Süspansiyon sertliği (18..48) ve hareket mesafesi (0.14..0.38m) */
  suspensionStiffness: number;
  suspensionTravel: number;
  rideHeight: number;
  wheelRadius: number;
  wheelWidth: number;
  bodyLength: number;
  bodyWidth: number;
  bodyHeight: number;
  headlightStyle: 'blade' | 'quad' | 'laser' | 'halo' | 'rally';
  taillightStyle: 'bar' | 'twin_ring' | 'fang' | 'cyber_grid';
  defaultColor: string;
  defaultAccent: string;
  defaultSpoiler: string;
  defaultRim: string;
  priceCoins: number;
  unlockLevel: number;
}

export interface VehicleCustomizationConfig {
  bodyColor: string;
  accentColor: string;
  paintFinish: PaintFinish;
  rimId: string;
  rimColor: string;
  tireId: string;
  spoilerId: string;
  hoodId: string;
  bumperId: string;
  sideSkirtId: string;
  exhaustId: string;
  headlightColor: string;
  neonColor: string;
  nitroColor: string;
  plateText: string;
  windowTint: string;
  stickerId: string;
  vinylId: string;
}

export type RampKind =
  | 'small'
  | 'big'
  | 'high_jump'
  | 'spiral'
  | 'wall_ride'
  | 'bridge_jump';

export interface TrackRampZone {
  /** Pist ilerleme oranı [0..1] */
  startT: number;
  endT: number;
  kind: RampKind;
  /** Yanal konum (-1 sol, 0 orta, +1 sağ, 2 tüm genişlik) */
  lateralOffset: number;
  widthRatio: number;
  heightBoost: number;
  bankAngleDeg?: number;
}

export interface TrackSurfaceZone {
  startT: number;
  endT: number;
  surface: SurfaceType;
}

export interface TrackAcousticZone {
  startT: number;
  endT: number;
  acoustic: AcousticZoneType;
  isTunnelMesh?: boolean;
}

export interface TrackShortcutBranch {
  id: string;
  entryT: number;
  exitT: number;
  /** 'risky_fast': daha kısa ama dar/kaygan/tehlikeli; 'safe_long': daha geniş/nitro dolu ama biraz uzun */
  profile: 'risky_fast' | 'safe_long';
  lateralSide: -1 | 1;
  surface: SurfaceType;
  speedMultiplier: number;
  label: string;
}

export interface TrackHazardSpec {
  t: number;
  kind:
    | 'moving_train'
    | 'moving_platform'
    | 'collapsing_road'
    | 'traffic_drone'
    | 'water_splash'
    | 'sandstorm_gust'
    | 'lava_geyser';
  speed: number;
  amplitude: number;
}

export interface TrackSpec {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  description: string;
  lengthCategory: 'short' | 'medium' | 'long' | 'mega';
  /** Pist uzunluğu (metre) — çok turlu 6-12dk veya 12-15dk yarışlar için ölçekli */
  lengthMeters: number;
  defaultLaps: number;
  minLaps: number;
  maxLaps: number;
  estimatedMinutes: string;
  lengthRating: 1 | 2 | 3 | 4 | 5;
  difficultyRating: 1 | 2 | 3 | 4 | 5;
  tempoRating: 1 | 2 | 3 | 4 | 5;
  isPointToPoint?: boolean;
  gravityScale: number;
  roadWidth: number;
  defaultSurface: SurfaceType;
  defaultWeather: WeatherType;
  defaultTimeOfDay: TimeOfDayType;
  biome:
    | 'neon_city'
    | 'desert'
    | 'alpine_snow'
    | 'tokyo_highway'
    | 'volcano'
    | 'jungle_temple'
    | 'coastal_sunset'
    | 'cyber_tunnel'
    | 'canyon'
    | 'rain_city'
    | 'industrial_port'
    | 'sky_platforms'
    | 'old_europe'
    | 'sunken_city'
    | 'autumn_mountain'
    | 'ruined_metro'
    | 'lunar_base'
    | 'storm_island'
    | 'mega_highway'
    | 'arcade_chaos';
  palette: {
    skyTop: string;
    skyBottom: string;
    fogColor: string;
    fogDensity: number;
    roadColor: string;
    curbPrimary: string;
    curbSecondary: string;
    neonPrimary: string;
    neonSecondary: string;
    ambientLight: string;
    sunLight: string;
    sunIntensity: number;
  };
  /** 3B Catmull-Rom kontrol noktaları [x, y, z] */
  controlPoints: Array<[number, number, number]>;
  /** Pist üzerindeki nitro dolum şeritleri (t oranları) */
  nitroPads: number[];
  ramps: TrackRampZone[];
  surfaceZones: TrackSurfaceZone[];
  acousticZones: TrackAcousticZone[];
  shortcuts: TrackShortcutBranch[];
  hazards: TrackHazardSpec[];
  hasLoop?: boolean;
  hasWallRide?: boolean;
}

export interface InputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (sol) .. +1 (sağ)
  handbrake: boolean;
  nitro: boolean;
  resetRequested: boolean;
}

export interface WheelRuntimeState {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  compression: number; // 0..1
  compressionVelocity: number;
  spinAngle: number;
  steerAngle: number;
  grounded: boolean;
  locked: boolean;
  slipIntensity: number;
  brakeDiscHeat: number; // 0..1
  surface: SurfaceType;
}

export interface VisualDamageState {
  scratches: number; // 0..1
  dentLevel: number; // 0..1
  leftHeadlightBroken: boolean;
  rightHeadlightBroken: boolean;
  dirtiness: number; // 0..1
  hoodShakeTimer: number;
}

export interface VehicleRuntimeState {
  id: string;
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isBot: boolean;
  botDifficulty?: AIDifficulty;
  teamId: 1 | 2 | null;
  vehicleId: string;
  customization: VehicleCustomizationConfig;
  gridSlot: number;

  // 3B Uzay ve Fizik
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  bankAngle: number;
  speedMs: number;
  speedKmh: number;
  gear: number;
  rpm: number; // 900..9000
  shiftTimer: number;

  // Pist Konumu
  splineT: number; // 0..1
  lateralOffset: number; // metre
  roadSurfaceY: number;
  currentSurface: SurfaceType;
  currentAcoustic: AcousticZoneType;
  activeShortcutId: string | null;

  // Sürüş Mekanikleri
  steerAngle: number;
  isDrifting: boolean;
  driftAngle: number;
  driftDuration: number;
  totalDriftMeters: number;
  currentDriftPoints: number;

  nitroAmount: number; // 0..100
  isNitroActive: boolean;
  perfectStartBonusTimer: number;

  airborne: boolean;
  airTime: number;
  wallRiding: boolean;

  chassisPitch: number;
  chassisRoll: number;
  chassisHeave: number;
  wheels: [WheelRuntimeState, WheelRuntimeState, WheelRuntimeState, WheelRuntimeState];
  damage: VisualDamageState;

  // Checkpoint, Tur, Sıralama & Respawn
  currentLap: number;
  currentCheckpoint: number;
  totalProgress: number; // lap - 1 + splineT
  racePosition: number;
  outOfBoundsTimer: number;
  lastSafeT: number;
  respawnGhostTimer: number;

  // Telemetri & Ödül Metrikleri
  topSpeedKmh: number;
  nearMissCount: number;
  cleanDriveTimer: number;
  cleanSections: number;
  lapStartTimeMs: number;
  bestLapMs: number | null;
  finished: boolean;
  finishTimeMs: number | null;
  eliminated: boolean;
  checkpointTimeLeftSec: number;
}

export interface NetCarSnapshot {
  userId: string;
  seq: number;
  sentAt: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  speedKmh: number;
  steer: number;
  isDrifting: boolean;
  driftAngle: number;
  isNitroActive: boolean;
  nitroAmount: number;
  currentLap: number;
  currentCheckpoint: number;
  totalProgress: number;
  finished: boolean;
  finishTimeMs: number | null;
}

export interface RacingGameSettings {
  controlScheme: ControlScheme;
  cameraPreset: CameraPreset;
  graphicsQuality: GraphicsQuality;
  targetFps: 30 | 60;
  masterVolume: number;
  engineVolume: number;
  musicVolume: number;
  tiltSensitivity: number;
  joystickSensitivity?: number;
  autoThrottle?: boolean;
  hapticsEnabled: boolean;
  showSpeedLines: boolean;
}

export interface RacingProfileData {
  user_id: string;
  xp: number;
  level: number;
  coins: number;
  gems: number;
  mmr: number;
  rank_tier: RankTier;
  selected_vehicle_id: string;
  unlocked_vehicles: string[];
  recent_tracks: string[];
  races_played: number;
  races_won: number;
  podiums: number;
  clean_races: number;
  total_drift_meters: number;
  top_speed_kmh: number;
  near_misses: number;
  cosmetic_xp: number;
  active_room_id: string | null;
  presence_status: 'offline' | 'garage' | 'in_lobby' | 'in_race';
}

export interface RacingRoomRow {
  id: string;
  room_code: string;
  room_password?: string | null;
  is_public: boolean;
  queue_type: QueueType;
  tournament_id: string | null;
  rematch_of_room_id: string | null;
  next_rematch_room_id: string | null;
  conversation_id: string | null;
  host_id: string;
  track_id: string;
  race_mode: RaceMode;
  lap_count: number;
  max_players: number;
  vehicle_class_filter: VehicleClass | 'ALL';
  weather: WeatherType;
  time_of_day: TimeOfDayType;
  nitro_enabled: boolean;
  collisions_enabled: boolean;
  performance_equalized: boolean;
  ai_bots_enabled: boolean;
  ai_difficulty: AIDifficulty;
  allow_spectators: boolean;
  mmr_average: number;
  phase: RoomPhase;
  countdown_started_at: string | null;
  race_started_at: string | null;
  first_finished_at: string | null;
  finish_deadline_at: string | null;
  finished_at: string | null;
  version: number;
  created_at: string;
}

export interface RacingRoomPlayerRow {
  room_id: string;
  user_id: string;
  grid_slot: number;
  team_id: 1 | 2 | null;
  status: 'invited' | 'joined' | 'disconnected' | 'finished' | 'eliminated' | 'left' | 'declined';
  is_spectator: boolean;
  is_ready: boolean;
  vehicle_id: string;
  customization_json: Partial<VehicleCustomizationConfig>;
  current_lap: number;
  current_checkpoint: number;
  track_progress: number;
  speed_kmh: number;
  nitro_amount: number;
  drift_meters: number;
  near_misses: number;
  clean_sections: number;
  top_speed_kmh: number;
  finish_position: number | null;
  finish_time_ms: number | null;
  best_lap_ms: number | null;
  reward_coins: number;
  reward_xp: number;
  mmr_delta: number;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  avatar_path?: string | null;
  rank_tier?: RankTier;
  mmr?: number;
}

export interface RacingRoomBundle {
  room: RacingRoomRow;
  players: RacingRoomPlayerRow[];
}

export interface RaceFinishReward {
  position: number;
  coinsEarned: number;
  xpEarned: number;
  carXpEarned: number;
  cosmeticXpEarned: number;
  mmrDelta: number;
  newMmr: number;
  newRankTier: RankTier;
  finishDeadlineAt: string | null;
}

export interface UserLiveRacingStatus {
  isRacing: boolean;
  presenceStatus?: 'in_lobby' | 'in_race';
  roomId?: string;
  roomCode?: string;
  trackId?: string;
  raceMode?: RaceMode;
  phase?: RoomPhase;
  playerCount?: number;
  maxPlayers?: number;
  canJoin?: boolean;
}
