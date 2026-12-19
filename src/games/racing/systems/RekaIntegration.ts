import { getTrackSpec } from '../catalog/tracksCatalog';
import { createOrGetDirectConversation, sendChatMessage } from '../../../services/messagingService';
import {
  fetchUserLiveRacingStatus,
  inviteFriendToRacingRoom,
} from '../../../services/racingService';
import {
  fetchFollowList,
  followUser,
  searchProfiles,
} from '../../../services/socialService';
import { supabase } from '../../../services/supabaseClient';
import type { ProfileSummary } from '../../../types/social';
import { resolveAvatarUrl } from '../../../utils/socialUtils';
import type { RacingRoomRow, UserLiveRacingStatus } from '../types';

export interface RekaFriendWithRacingStatus extends ProfileSummary {
  liveRacing: UserLiveRacingStatus;
}

/**
 * RekaIntegration — Reka kullanıcı profili, arkadaş listesi, arkadaşlarda canlı "🏎️ Yarışta"
 * durumu, arkadaş profilinden "Yarışa Katıl" aksiyonu, Reka sohbetlerinden "Yarışa Davet"
 * kartı gönderimi ve yarış sonrası sosyal aksiyonları (Arkadaş Ekle, Rövanş, Profili Gör) yönetir.
 */
export class RekaIntegration {
  static async fetchFriendsWithRacingStatus(
    currentUserId: string
  ): Promise<RekaFriendWithRacingStatus[]> {
    const [following, followers] = await Promise.all([
      fetchFollowList(currentUserId, 'following', currentUserId).catch(() => []),
      fetchFollowList(currentUserId, 'followers', currentUserId).catch(() => []),
    ]);

    const mergedMap = new Map<string, ProfileSummary>();
    for (const p of [...following, ...followers]) {
      if (p.id !== currentUserId) {
        mergedMap.set(p.id, {
          ...p,
          avatar_url: resolveAvatarUrl(p) ?? p.avatar_url ?? null,
        });
      }
    }

    const list = Array.from(mergedMap.values()).slice(0, 24);
    const enriched = await Promise.all(
      list.map(async (friend) => {
        const liveRacing = await fetchUserLiveRacingStatus(friend.id).catch(() => ({
          isRacing: false,
        }));
        return { ...friend, liveRacing };
      })
    );

    // Şu anda "Yarışta" olan arkadaşları listenin en üstüne taşı
    return enriched.sort((a, b) => Number(b.liveRacing.isRacing) - Number(a.liveRacing.isRacing));
  }

  static async searchRekaUsers(query: string, currentUserId: string): Promise<ProfileSummary[]> {
    if (!query.trim()) return [];
    const found = await searchProfiles(query.trim(), currentUserId).catch(() => []);
    return found.filter((p) => p.id !== currentUserId);
  }

  /**
   * Reka mesajlarından arkadaşa zengin "Yarışa Davet" kartı gönderir:
   * Kart içerisinde: Oyuncunun adı, Seçilen pist, Odadaki kişi sayısı ve Katıl butonu yer alır.
   */
  static async sendRaceInviteCardToFriend(params: {
    senderId: string;
    senderDisplayName: string;
    senderUsername: string;
    targetUserId: string;
    room: RacingRoomRow;
    playerCount: number;
  }): Promise<string> {
    await inviteFriendToRacingRoom(params.room.id, params.targetUserId).catch(() => undefined);

    const convId = await createOrGetDirectConversation(params.targetUserId);
    const track = getTrackSpec(params.room.track_id);

    await sendChatMessage({
      conversationId: convId,
      senderId: params.senderId,
      messageType: 'text',
      body: `🏎️ ${params.senderDisplayName} seni ${track.name} pistinde Reka Velocity 3D yarışına davet etti! (#${params.room.room_code})`,
      metadata: {
        reka_game_card: {
          kind: 'racing_invite',
          roomId: params.room.id,
          roomCode: params.room.room_code,
          hostName: params.senderDisplayName,
          inviterUsername: params.senderUsername,
          inviterId: params.senderId,
          trackId: track.id,
          trackName: track.name,
          raceMode: params.room.race_mode,
          lapCount: params.room.lap_count,
          playerCount: params.playerCount,
          maxPlayers: params.room.max_players,
        },
      },
    });

    return convId;
  }

  static async sendRaceInviteToConversation(params: {
    conversationId: string;
    senderId: string;
    senderDisplayName: string;
    senderUsername: string;
    room: RacingRoomRow;
    playerCount: number;
  }): Promise<void> {
    const track = getTrackSpec(params.room.track_id);
    await sendChatMessage({
      conversationId: params.conversationId,
      senderId: params.senderId,
      messageType: 'text',
      body: `🏎️ ${params.senderDisplayName} seni ${track.name} pistinde 3D Araba Yarışına davet etti! (#${params.room.room_code})`,
      metadata: {
        reka_game_card: {
          kind: 'racing_invite',
          roomId: params.room.id,
          roomCode: params.room.room_code,
          hostName: params.senderDisplayName,
          inviterUsername: params.senderUsername,
          inviterId: params.senderId,
          trackId: track.id,
          trackName: track.name,
          raceMode: params.room.race_mode,
          lapCount: params.room.lap_count,
          playerCount: params.playerCount,
          maxPlayers: params.room.max_players,
        },
      },
    });
  }

  /**
   * Yarış sonrası sonuç ekranından tek dokunuşla "Arkadaş Ekle" (Takip Et).
   */
  static async addFriendAfterRace(currentUserId: string, targetUserId: string): Promise<void> {
    if (!currentUserId || !targetUserId || currentUserId === targetUserId) return;
    await followUser(currentUserId, targetUserId);
  }

  static async clearActiveRacingPresence(userId: string): Promise<void> {
    if (!userId) return;
    await supabase
      .from('racing_profiles')
      .update({
        active_room_id: null,
        presence_status: 'garage',
        presence_updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
  }
}
