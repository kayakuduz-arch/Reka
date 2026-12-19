import { getTrackSpec } from '../catalog/tracksCatalog';
import {
  createRacingRoom,
  fetchRacingRoomBundle,
  inviteFriendToRacingRoom,
  joinRacingRoom,
  leaveRacingRoom,
  listOpenRacingRooms,
  requestRacingRematch,
  setRacingPlayerReady,
  startRacingMatch,
  updateRacingRoomSettings,
  type OpenRacingRoomSummary,
} from '../../../services/racingService';
import type {
  AIDifficulty,
  RaceMode,
  RacingRoomBundle,
  RacingRoomRow,
  TimeOfDayType,
  VehicleClass,
  VehicleCustomizationConfig,
  WeatherType,
} from '../types';

export interface PrivateRoomConfig {
  maxPlayers: number;
  trackId: string;
  useRandomTrack: boolean;
  lapCount: number;
  raceMode: RaceMode;
  nitroEnabled: boolean;
  collisionsEnabled: boolean;
  vehicleClassFilter: VehicleClass | 'ALL';
  weather: WeatherType;
  timeOfDay: TimeOfDayType;
  aiBotsEnabled: boolean;
  aiDifficulty: AIDifficulty;
  performanceEqualized: boolean;
  customCode: string;
  roomPassword: string;
  allowSpectators: boolean;
  isPublic: boolean;
}

/**
 * LobbyManager — Özel oda, arkadaş lobisi, oda şifresi, özel oda kodu, seyirci modu
 * ve tüm oda sahibi ayarlarını yönetir.
 */
export class LobbyManager {
  static getDefaultPrivateConfig(trackId = 'neon_metropol'): PrivateRoomConfig {
    const spec = getTrackSpec(trackId);
    return {
      maxPlayers: 8,
      trackId: spec.id,
      useRandomTrack: false,
      lapCount: spec.defaultLaps,
      raceMode: 'classic',
      nitroEnabled: true,
      collisionsEnabled: true,
      vehicleClassFilter: 'ALL',
      weather: spec.defaultWeather,
      timeOfDay: spec.defaultTimeOfDay,
      aiBotsEnabled: true,
      aiDifficulty: 'normal',
      performanceEqualized: false,
      customCode: '',
      roomPassword: '',
      allowSpectators: true,
      isPublic: false,
    };
  }

  async createPrivateLobby(
    cfg: PrivateRoomConfig,
    resolvedTrackId: string,
    vehicleId: string,
    customization: VehicleCustomizationConfig,
    inviteUserIds: string[] = [],
    conversationId: string | null = null
  ): Promise<RacingRoomRow> {
    return createRacingRoom({
      trackId: resolvedTrackId,
      raceMode: cfg.raceMode,
      lapCount: cfg.lapCount,
      maxPlayers: cfg.maxPlayers,
      queueType: inviteUserIds.length > 0 ? 'friends' : 'private',
      isPublic: cfg.isPublic,
      customCode: cfg.customCode.trim() || null,
      roomPassword: cfg.roomPassword.trim() || null,
      nitroEnabled: cfg.nitroEnabled,
      collisionsEnabled: cfg.collisionsEnabled,
      vehicleClassFilter: cfg.vehicleClassFilter,
      weather: cfg.weather,
      timeOfDay: cfg.timeOfDay,
      aiBotsEnabled: cfg.aiBotsEnabled,
      aiDifficulty: cfg.aiDifficulty,
      performanceEqualized: cfg.performanceEqualized,
      allowSpectators: cfg.allowSpectators,
      vehicleId,
      customization,
      inviteUserIds,
      conversationId,
    });
  }

  async joinLobby(params: {
    roomId?: string;
    roomCode?: string;
    password?: string;
    asSpectator?: boolean;
    vehicleId?: string;
    customization?: VehicleCustomizationConfig;
  }): Promise<RacingRoomRow> {
    return joinRacingRoom({
      roomId: params.roomId,
      roomCode: params.roomCode,
      roomPassword: params.password,
      asSpectator: params.asSpectator,
      vehicleId: params.vehicleId,
      customization: params.customization,
    });
  }

  async updateSettings(
    roomId: string,
    patch: Partial<PrivateRoomConfig>
  ): Promise<RacingRoomRow> {
    return updateRacingRoomSettings({
      roomId,
      trackId: patch.trackId,
      raceMode: patch.raceMode,
      lapCount: patch.lapCount,
      maxPlayers: patch.maxPlayers,
      nitroEnabled: patch.nitroEnabled,
      collisionsEnabled: patch.collisionsEnabled,
      vehicleClassFilter: patch.vehicleClassFilter,
      weather: patch.weather,
      timeOfDay: patch.timeOfDay,
      aiBotsEnabled: patch.aiBotsEnabled,
      aiDifficulty: patch.aiDifficulty,
      performanceEqualized: patch.performanceEqualized,
      allowSpectators: patch.allowSpectators,
      roomPassword: patch.roomPassword,
    });
  }

  async toggleReady(
    roomId: string,
    ready: boolean,
    vehicleId: string,
    customization: VehicleCustomizationConfig
  ): Promise<void> {
    await setRacingPlayerReady({ roomId, isReady: ready, vehicleId, customization });
  }

  async inviteFriend(roomId: string, friendId: string): Promise<void> {
    await inviteFriendToRacingRoom(roomId, friendId);
  }

  async startRace(roomId: string): Promise<RacingRoomRow> {
    return startRacingMatch(roomId);
  }

  async leave(roomId: string): Promise<void> {
    await leaveRacingRoom(roomId);
  }

  async rematch(roomId: string): Promise<RacingRoomRow> {
    return requestRacingRematch(roomId);
  }

  async getBundle(roomId: string): Promise<RacingRoomBundle | null> {
    return fetchRacingRoomBundle(roomId);
  }

  async listOpenRooms(): Promise<OpenRacingRoomSummary[]> {
    return listOpenRacingRooms(24);
  }
}
