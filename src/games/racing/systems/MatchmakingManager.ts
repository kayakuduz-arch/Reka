import { getTrackSpec, pickRandomTrackExcludingRecent } from '../catalog/tracksCatalog';
import { createRacingRoom, matchmakeRacingRoom } from '../../../services/racingService';
import type {
  RaceMode,
  RacingRoomRow,
  RankTier,
  VehicleCustomizationConfig,
} from '../types';

export const RANK_TIER_META: Record<
  RankTier,
  { label: string; color: string; minMmr: number; badge: string }
> = {
  bronze: { label: 'Bronz', color: '#d97706', minMmr: 0, badge: '🥉' },
  silver: { label: 'Gümüş', color: '#94a3b8', minMmr: 1050, badge: '🥈' },
  gold: { label: 'Altın', color: '#facc15', minMmr: 1250, badge: '🥇' },
  platinum: { label: 'Platin', color: '#2dd4bf', minMmr: 1500, badge: '💠' },
  diamond: { label: 'Elmas', color: '#38bdf8', minMmr: 1750, badge: '💎' },
  master: { label: 'Master', color: '#c084fc', minMmr: 2050, badge: '👑' },
  elite: { label: 'Elite', color: '#f43f5e', minMmr: 2400, badge: '🔥' },
};

export interface TournamentSession {
  title: string;
  tracks: string[];
  currentStageIndex: number;
  pointsByUser: Record<string, number>;
}

/**
 * MatchmakingManager — Hızlı Yarış (6–10 oyuncu öncelikli, min 2 kişiyle başlayabilen),
 * Dereceli Yarış (MMR tabanlı Bronz..Elite eşleştirme), Rastgele Pist (son 3 pist hariç)
 * ve Özel Turnuva (3 yarışlık Grand Prix serisi) kuyruklarını yönetir.
 */
export class MatchmakingManager {
  async findQuickRace(params: {
    vehicleId: string;
    customization: VehicleCustomizationConfig;
    preferredTrack?: string | null;
    raceMode?: RaceMode;
  }): Promise<RacingRoomRow> {
    const laps = params.preferredTrack
      ? getTrackSpec(params.preferredTrack).defaultLaps
      : 4;
    return matchmakeRacingRoom({
      queueType: 'quick',
      preferredTrack: params.preferredTrack ?? null,
      raceMode: params.raceMode ?? 'classic',
      lapCount: laps,
      vehicleId: params.vehicleId,
      customization: params.customization,
    });
  }

  async findRankedRace(params: {
    vehicleId: string;
    customization: VehicleCustomizationConfig;
  }): Promise<RacingRoomRow> {
    return matchmakeRacingRoom({
      queueType: 'ranked',
      preferredTrack: null,
      raceMode: 'classic',
      lapCount: 4,
      vehicleId: params.vehicleId,
      customization: params.customization,
    });
  }

  async startRandomTrackRace(params: {
    recentTracks: string[];
    vehicleId: string;
    customization: VehicleCustomizationConfig;
  }): Promise<RacingRoomRow> {
    const picked = pickRandomTrackExcludingRecent(params.recentTracks);
    return matchmakeRacingRoom({
      queueType: 'quick',
      preferredTrack: picked.id,
      raceMode: 'classic',
      lapCount: picked.defaultLaps,
      vehicleId: params.vehicleId,
      customization: params.customization,
    });
  }

  async createTournamentStageRoom(params: {
    title: string;
    trackIds: string[];
    maxPlayers: number;
    vehicleId: string;
    customization: VehicleCustomizationConfig;
  }): Promise<{ room: RacingRoomRow; tournament: TournamentSession }> {
    const firstTrack = getTrackSpec(params.trackIds[0] || 'neon_metropol');
    const room = await createRacingRoom({
      trackId: firstTrack.id,
      raceMode: 'classic',
      lapCount: firstTrack.defaultLaps,
      maxPlayers: params.maxPlayers,
      queueType: 'tournament',
      isPublic: true,
      nitroEnabled: true,
      collisionsEnabled: true,
      aiBotsEnabled: true,
      aiDifficulty: 'hard',
      performanceEqualized: true,
      vehicleId: params.vehicleId,
      customization: params.customization,
    });

    const session: TournamentSession = {
      title: params.title || 'Reka Grand Prix',
      tracks: params.trackIds,
      currentStageIndex: 0,
      pointsByUser: {},
    };
    try {
      sessionStorage.setItem(`reka_racing_tournament_${room.id}`, JSON.stringify(session));
    } catch {
      // ignore storage quota
    }
    return { room, tournament: session };
  }
}
