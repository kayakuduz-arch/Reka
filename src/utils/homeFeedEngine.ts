import type {
  HomeFeedCursor,
  HomeFeedStage,
  PostItem,
} from '../types/social';
import { isEligibleNormalHomePost } from './socialUtils';

export const DEFAULT_FEED_COOLDOWN_DAYS = 7;
export const DEFAULT_HOME_FEED_PAGE_SIZE = 12;

export interface FeedPostViewRecord {
  post_id: string;
  first_seen_at: string;
  last_seen_at: string;
  seen_count: number;
  last_session_id: string | null;
}

export interface HomeFeedBuildInput {
  viewerId: string;
  candidates: PostItem[];
  followedIds: Set<string>;
  blockedIds: Set<string>;
  mutedIds: Set<string>;
  reportedPostIds: Set<string>;
  viewsByPostId: Map<string, FeedPostViewRecord>;
  /** Kullanıcının yazar bazında geçmiş etkileşim sayısı (beğeni + yorum) */
  authorInteractions?: Map<string, number>;
  /** Gönderi başına kaydetme sayısı (opsiyonel puanlama sinyali) */
  savesCountByPostId?: Map<string, number>;
  /** Gönderi başına paylaşım/repost sayısı (opsiyonel puanlama sinyali) */
  repostsCountByPostId?: Map<string, number>;
  cursor?: HomeFeedCursor | null;
  pageSize?: number;
  sessionId?: string | null;
  excludePostIds?: Set<string>;
  cooldownDays?: number;
  nowMs?: number;
}

export interface ScoredHomeFeedItem {
  post: PostItem;
  stage: HomeFeedStage;
  rankScore: number;
  sortTs: number;
  isFollowed: boolean;
  lastSeenAt: string | null;
}

export interface HomeFeedBuildOutput {
  items: ScoredHomeFeedItem[];
  nextCursor: HomeFeedCursor | null;
  hasMore: boolean;
}

function isPostFollowedByViewer(
  post: PostItem,
  viewerId: string,
  followedIds: Set<string>
): boolean {
  if (post.author_id === viewerId) return true;
  if (followedIds.has(post.author_id)) return true;
  // Ortak paylaşım (collaborator) takip ediliyorsa ve yazar gizli değilse takip kapsamında say
  if (!post.author.is_private && post.collaborators?.length > 0) {
    return post.collaborators.some((c) => followedIds.has(c.id));
  }
  return false;
}

export function canViewerAccessPost(
  post: PostItem,
  viewerId: string,
  followedIds: Set<string>,
  blockedIds: Set<string>,
  mutedIds: Set<string>,
  reportedPostIds: Set<string>
): boolean {
  if (!isEligibleNormalHomePost(post)) return false;
  if (blockedIds.has(post.author_id)) return false;
  if (mutedIds.has(post.author_id)) return false;
  if (reportedPostIds.has(post.id)) return false;

  // Gizli hesap kontrolü: yalnızca hesap sahibi veya onaylı takipçisi görebilir
  if (post.author.is_private) {
    if (post.author_id !== viewerId && !followedIds.has(post.author_id)) {
      return false;
    }
  }
  return true;
}

function compareScoredDescending(a: ScoredHomeFeedItem, b: ScoredHomeFeedItem): number {
  if (a.stage !== b.stage) return a.stage - b.stage;
  if (a.rankScore !== b.rankScore) return b.rankScore - a.rankScore;
  if (a.sortTs !== b.sortTs) return b.sortTs - a.sortTs;
  return b.post.id.localeCompare(a.post.id);
}

function isAfterCursor(item: ScoredHomeFeedItem, cursor: HomeFeedCursor): boolean {
  if (item.stage > cursor.stage) return true;
  if (item.stage < cursor.stage) return false;
  if (item.rankScore < cursor.score) return true;
  if (item.rankScore > cursor.score) return false;
  if (item.sortTs < cursor.sort_ts) return true;
  if (item.sortTs > cursor.sort_ts) return false;
  return item.post.id.localeCompare(cursor.post_id) < 0;
}

/**
 * 4 Aşamalı, kural tabanlı ve cursor destekli Reka Ana Akış motoru.
 * Veritabanındaki public.get_home_feed(...) RPC'si ile birebir aynı mantığı uygular.
 */
export function buildHomeFeedPage(input: HomeFeedBuildInput): HomeFeedBuildOutput {
  const pageSize = Math.max(1, Math.min(input.pageSize ?? DEFAULT_HOME_FEED_PAGE_SIZE, 25));
  const cooldownDays = Math.max(1, Math.min(input.cooldownDays ?? DEFAULT_FEED_COOLDOWN_DAYS, 365));
  const nowMs = input.nowMs ?? Date.now();
  const cooldownCutoffMs = nowMs - cooldownDays * 24 * 60 * 60 * 1000;
  const excludeSet = input.excludePostIds ?? new Set<string>();
  const dedupCandidateIds = new Set<string>();

  const scored: ScoredHomeFeedItem[] = [];

  for (const post of input.candidates) {
    if (!post?.id || dedupCandidateIds.has(post.id)) continue;
    dedupCandidateIds.add(post.id);

    if (excludeSet.has(post.id)) continue;

    if (
      !canViewerAccessPost(
        post,
        input.viewerId,
        input.followedIds,
        input.blockedIds,
        input.mutedIds,
        input.reportedPostIds
      )
    ) {
      continue;
    }

    const isFollowed = isPostFollowedByViewer(post, input.viewerId, input.followedIds);
    const view = input.viewsByPostId.get(post.id) ?? null;
    const createdMs = new Date(post.created_at).getTime();
    const sortTs = Number.isFinite(createdMs) ? createdMs / 1000 : 0;
    const lastSeenMs = view ? new Date(view.last_seen_at).getTime() : null;

    let stage: HomeFeedStage;
    if (isFollowed && !view) {
      // Aşama 1: Takip edilen kişilerin (ve kendinin) görülmemiş normal postları
      stage = 1;
    } else if (!isFollowed && !post.author.is_private && !view) {
      // Aşama 2: Takip edilmeyen herkese açık hesapların görülmemiş normal postları
      stage = 2;
    } else if (
      view &&
      lastSeenMs !== null &&
      Number.isFinite(lastSeenMs) &&
      lastSeenMs <= cooldownCutoffMs &&
      (!input.sessionId || (view.last_session_id || '') !== input.sessionId)
    ) {
      // Aşama 3: Cooldown (varsayılan 7 gün) geçmiş, daha önce görülmüş postlar
      stage = 3;
    } else {
      // Aşama 4: Acil son içerik havuzu (tüm yeni ve yeterince eski içerikler bittiğinde)
      stage = 4;
    }

    let rankScore: number;
    if (stage === 1 || stage === 2) {
      const ageHours = Math.max(0.1, (nowMs - createdMs) / (1000 * 60 * 60));
      const recency = 100 / Math.pow(ageHours + 1.5, 0.55);
      const authorAff =
        stage === 1
          ? Math.min(22, Math.log1p(input.authorInteractions?.get(post.author_id) || 0) * 8)
          : 0;
      const likes = Math.max(0, post.likesCount || 0);
      const comments = Math.max(0, post.commentsCount || 0);
      const saves = Math.max(0, input.savesCountByPostId?.get(post.id) || 0);
      const reposts = Math.max(0, input.repostsCountByPostId?.get(post.id) || 0);
      const engagement = Math.min(
        20,
        Math.log1p(likes + comments * 2 + saves * 2 + reposts * 2) * 4.5
      );
      rankScore = Number((recency + authorAff + engagement).toFixed(6));
    } else {
      const seenEpochSec = lastSeenMs && Number.isFinite(lastSeenMs) ? lastSeenMs / 1000 : 0;
      const sameSessionBonus =
        input.sessionId && (view?.last_session_id || '') === input.sessionId
          ? 0
          : 10_000_000_000_000;
      const followBonus = isFollowed ? 1_000_000_000_000 : 0;
      rankScore = Number((sameSessionBonus + followBonus - seenEpochSec).toFixed(6));
    }

    scored.push({
      post,
      stage,
      rankScore,
      sortTs,
      isFollowed,
      lastSeenAt: view?.last_seen_at ?? null,
    });
  }

  scored.sort(compareScoredDescending);

  const afterCursor = input.cursor
    ? scored.filter((item) => isAfterCursor(item, input.cursor!))
    : scored;

  const pageItems = afterCursor.slice(0, pageSize);
  const hasMore = afterCursor.length > pageSize;
  const last = pageItems[pageItems.length - 1];
  const nextCursor: HomeFeedCursor | null = last
    ? {
        stage: last.stage,
        score: last.rankScore,
        sort_ts: last.sortTs,
        post_id: last.post.id,
      }
    : null;

  return {
    items: pageItems,
    nextCursor,
    hasMore,
  };
}
