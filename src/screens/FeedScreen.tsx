import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  ChevronDown,
  Compass,
  Film,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  PlusSquare,
  Radio,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useMessaging } from '../context/MessagingContext';
import { useHorizontalSwipeNav } from '../hooks/useHorizontalSwipeNav';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { AccountSwitcherSheet } from '../components/social/AccountSwitcherSheet';
import { BottomSheet } from '../components/social/BottomSheet';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { PostCard } from '../components/social/PostCard';
import { StoryTray } from '../components/social/StoryTray';
import { StoryViewerModal } from '../components/social/StoryViewerModal';
import {
  drainPendingHomeFeedEvents,
  subscribeHomeFeedEvents,
  type HomeFeedEvent,
} from '../services/homeFeedEvents';
import {
  checkForNewFollowedHomePosts,
  createHomeFeedSessionId,
  fetchHomeFeedPage,
  fetchUnseenNormalPostsByAuthor,
  flushPendingHomePostViews,
  invalidateHomeFeedQueryCache,
  markHomePostSeen,
} from '../services/homeFeedService';
import { fetchActiveStoryGroups } from '../services/socialService';
import type {
  HomeFeedCursor,
  HomeFeedEntry,
  PostItem,
  StoryGroup,
} from '../types/social';
import { DEFAULT_HOME_FEED_PAGE_SIZE } from '../utils/homeFeedEngine';
import { isEligibleNormalHomePost } from '../utils/socialUtils';
import { getScreenCache, setScreenCache } from '../utils/screenCache';

interface FeedScreenCache {
  entries: HomeFeedEntry[];
  nextCursor: HomeFeedCursor | null;
  hasMore: boolean;
  sessionId: string;
  storyGroups: StoryGroup[];
}

const VIEW_DWELL_MS = 2000;
const FULL_VIEW_DWELL_MS = 700;
const VISIBILITY_THRESHOLD = 0.6;
const FULL_VISIBILITY_THRESHOLD = 0.95;

export function FeedScreen() {
  const { user, profile } = useAuth();
  const { unreadTotal, unreadNotificationCount } = useMessaging();
  const navigate = useNavigate();

  const cacheKey = user?.id ? `feed:${user.id}` : '';
  const initialCache = cacheKey ? getScreenCache<FeedScreenCache>(cacheKey) : null;

  const [entries, setEntries] = useState<HomeFeedEntry[]>(
    () => (initialCache?.entries || []).filter((e) => isEligibleNormalHomePost(e.post))
  );
  const [nextCursor, setNextCursor] = useState<HomeFeedCursor | null>(
    () => initialCache?.nextCursor ?? null
  );
  const [hasMore, setHasMore] = useState<boolean>(() => initialCache?.hasMore ?? true);
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>(
    () => initialCache?.storyGroups || []
  );

  const [loading, setLoading] = useState(() => !initialCache);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  // Yeni gönderi / yeni takip göstergesi
  const [newPostsNotice, setNewPostsNotice] = useState<{
    label: string;
    pendingEntries?: HomeFeedEntry[];
  } | null>(null);

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [activeStoryGroupIdx, setActiveStoryGroupIdx] = useState<number | null>(null);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);

  const sessionIdRef = useRef<string>(
    initialCache?.sessionId || createHomeFeedSessionId()
  );
  const entriesRef = useRef<HomeFeedEntry[]>(entries);
  entriesRef.current = entries;

  const nextCursorRef = useRef<HomeFeedCursor | null>(nextCursor);
  nextCursorRef.current = nextCursor;

  const hasMoreRef = useRef<boolean>(hasMore);
  hasMoreRef.current = hasMore;

  const loadingMoreRef = useRef<boolean>(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Gerçek görülme takibi (IntersectionObserver + 2sn zamanlayıcı + etkileşim)
  const postSlotElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const dwellTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const markedSeenInSessionRef = useRef<Set<string>>(new Set());
  const visibilityObserverRef = useRef<IntersectionObserver | null>(null);

  const persistCache = useCallback(
    (
      nextEntries: HomeFeedEntry[],
      cursorVal: HomeFeedCursor | null,
      hasMoreVal: boolean,
      storiesVal: StoryGroup[]
    ) => {
      if (!user?.id) return;
      setScreenCache<FeedScreenCache>(`feed:${user.id}`, {
        entries: nextEntries,
        nextCursor: cursorVal,
        hasMore: hasMoreVal,
        sessionId: sessionIdRef.current,
        storyGroups: storiesVal,
      });
    },
    [user?.id]
  );

  const recordRealView = useCallback(
    (postId: string) => {
      if (!user?.id || !postId) return;
      if (markedSeenInSessionRef.current.has(postId)) return;
      markedSeenInSessionRef.current.add(postId);
      const timer = dwellTimersRef.current.get(postId);
      if (timer) {
        clearTimeout(timer);
        dwellTimersRef.current.delete(postId);
      }
      markHomePostSeen(user.id, postId, sessionIdRef.current);
    },
    [user?.id]
  );

  const clearAllDwellTimers = useCallback(() => {
    for (const timer of dwellTimersRef.current.values()) {
      clearTimeout(timer);
    }
    dwellTimersRef.current.clear();
  }, []);

  // Paylaşımlı IntersectionObserver: yalnızca ekranın >= %60'ında 2sn kalan veya tam görünen postları işaretle
  useEffect(() => {
    if (!user?.id || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (ioEntries) => {
        if (document.visibilityState === 'hidden') return;
        const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;

        for (const ioEntry of ioEntries) {
          const postId = (ioEntry.target as HTMLElement).dataset.feedPostId;
          if (!postId || markedSeenInSessionRef.current.has(postId)) continue;

          const visibleHeight = ioEntry.intersectionRect.height;
          const viewportCoverage = viewportH > 0 ? visibleHeight / viewportH : 0;
          const isSixtyPctVisible =
            ioEntry.isIntersecting &&
            (ioEntry.intersectionRatio >= VISIBILITY_THRESHOLD ||
              viewportCoverage >= VISIBILITY_THRESHOLD);
          const isFullyVisible =
            ioEntry.isIntersecting && ioEntry.intersectionRatio >= FULL_VISIBILITY_THRESHOLD;

          const existingTimer = dwellTimersRef.current.get(postId);

          if (!isSixtyPctVisible) {
            if (existingTimer) {
              clearTimeout(existingTimer);
              dwellTimersRef.current.delete(postId);
            }
            continue;
          }

          if (!existingTimer) {
            const dwellMs = isFullyVisible ? FULL_VIEW_DWELL_MS : VIEW_DWELL_MS;
            const timer = setTimeout(() => {
              dwellTimersRef.current.delete(postId);
              if (document.visibilityState !== 'hidden') {
                recordRealView(postId);
              }
            }, dwellMs);
            dwellTimersRef.current.set(postId, timer);
          }
        }
      },
      { threshold: [0, 0.25, 0.6, 0.85, 0.95, 1] }
    );

    visibilityObserverRef.current = observer;
    for (const el of postSlotElementsRef.current.values()) {
      observer.observe(el);
    }

    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        clearAllDwellTimers();
        void flushPendingHomePostViews(user.id);
      }
    };

    const handlePageHide = () => {
      clearAllDwellTimers();
      void flushPendingHomePostViews(user.id);
    };

    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
      clearAllDwellTimers();
      observer.disconnect();
      visibilityObserverRef.current = null;
      void flushPendingHomePostViews(user.id);
    };
  }, [user?.id, recordRealView, clearAllDwellTimers]);

  const registerPostSlotRef = useCallback(
    (postId: string, node: HTMLDivElement | null) => {
      const prev = postSlotElementsRef.current.get(postId);
      if (prev && prev !== node) {
        visibilityObserverRef.current?.unobserve(prev);
        postSlotElementsRef.current.delete(postId);
      }
      if (node) {
        postSlotElementsRef.current.set(postId, node);
        visibilityObserverRef.current?.observe(node);
      }
    },
    []
  );

  // İlk sayfa & yenileme yükleyici
  const loadFeed = useCallback(
    async (isRefresh = false) => {
      if (!user) return;
      const key = `feed:${user.id}`;
      const hasCached = Boolean(getScreenCache<FeedScreenCache>(key));
      if (isRefresh) {
        setRefreshing(true);
        // Yenilemede bekleyen görülme kayıtlarını önce sunucuya ilet ki taze sıralama doğru hesaplasın
        await flushPendingHomePostViews(user.id);
        invalidateHomeFeedQueryCache(user.id);
        sessionIdRef.current = createHomeFeedSessionId();
        markedSeenInSessionRef.current.clear();
        clearAllDwellTimers();
      } else if (!hasCached) {
        setLoading(true);
      }

      setError(null);
      setLoadMoreError(null);
      setNewPostsNotice(null);

      try {
        const [feedRes, storiesRes] = await Promise.all([
          fetchHomeFeedPage({
            viewerId: user.id,
            cursor: null,
            pageSize: DEFAULT_HOME_FEED_PAGE_SIZE,
            sessionId: sessionIdRef.current,
            excludePostIds: [],
            bypassCache: isRefresh,
          }),
          fetchActiveStoryGroups(user.id),
        ]);

        const safeEntries = feedRes.entries.filter((e) =>
          isEligibleNormalHomePost(e.post)
        );
        setEntries(safeEntries);
        setNextCursor(feedRes.nextCursor);
        setHasMore(feedRes.hasMore);
        setStoryGroups(storiesRes);
        persistCache(safeEntries, feedRes.nextCursor, feedRes.hasMore, storiesRes);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Akış yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, clearAllDwellTimers, persistCache]
  );

  // Cursor tabanlı sonsuz kaydırma (sonraki sayfa)
  const loadNextPage = useCallback(async () => {
    if (!user?.id || loadingMoreRef.current || !hasMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const existingIds = entriesRef.current.map((e) => e.post.id);
      const res = await fetchHomeFeedPage({
        viewerId: user.id,
        cursor: nextCursorRef.current,
        pageSize: DEFAULT_HOME_FEED_PAGE_SIZE,
        sessionId: sessionIdRef.current,
        excludePostIds: existingIds,
        bypassCache: true,
      });

      const existingSet = new Set(existingIds);
      const fresh = res.entries.filter(
        (e) => !existingSet.has(e.post.id) && isEligibleNormalHomePost(e.post)
      );

      if (fresh.length === 0) {
        setHasMore(false);
        setNextCursor(null);
      } else {
        const merged = [...entriesRef.current, ...fresh];
        setEntries(merged);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
        persistCache(merged, res.nextCursor, res.hasMore, storyGroups);
      }
    } catch (err) {
      setLoadMoreError(
        err instanceof Error
          ? err.message
          : 'Sonraki gönderiler yüklenemedi. Bağlantını kontrol edip tekrar dene.'
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [user?.id, persistCache, storyGroups]);

  // Sonsuz kaydırma gözlemcisi
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || entries.length === 0) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const io = new IntersectionObserver(
      (obsEntries) => {
        if (obsEntries.some((en) => en.isIntersecting)) {
          void loadNextPage();
        }
      },
      { rootMargin: '360px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [hasMore, loading, entries.length, loadNextPage]);

  // Takip / takipten çıkma / engelleme / sessize alma / şikâyet olaylarını anlık işle
  const applyFeedEvent = useCallback(
    async (evt: HomeFeedEvent) => {
      if (!user?.id || evt.viewerId !== user.id) return;

      if (evt.type === 'unfollow') {
        // Takipten çıkılan kişinin Aşama 1 (takip öncelikli) ve gizli hesap gönderilerini kaldır
        setEntries((prev) =>
          prev.filter(
            (e) =>
              !(
                e.post.author_id === evt.targetUserId &&
                (e.stage === 1 || e.post.author.is_private)
              )
          )
        );
        return;
      }

      if (evt.type === 'block' || evt.type === 'mute') {
        setEntries((prev) => prev.filter((e) => e.post.author_id !== evt.targetUserId));
        return;
      }

      if (evt.type === 'report_post') {
        setEntries((prev) => prev.filter((e) => e.post.id !== evt.targetPostId));
        return;
      }

      if (evt.type === 'follow') {
        const existingSet = new Set(entriesRef.current.map((e) => e.post.id));
        const newAuthorPosts = await fetchUnseenNormalPostsByAuthor(
          user.id,
          evt.targetUserId,
          existingSet,
          6
        );
        if (newAuthorPosts.length > 0) {
          const newFeedEntries: HomeFeedEntry[] = newAuthorPosts.map((post) => ({
            post,
            stage: 1,
            isFollowed: true,
            lastSeenAt: null,
          }));
          setNewPostsNotice({
            label: 'Yeni gönderiler eklendi',
            pendingEntries: newFeedEntries,
          });
        }
        return;
      }

      if (evt.type === 'post_created' && !evt.isReks) {
        void loadFeed(true);
      }
    },
    [user?.id, loadFeed]
  );

  useEffect(() => {
    if (!user?.id) return;
    // Başka sekmedeyken (Profil / Keşfet) gerçekleşmiş bekleyen olayları uygula
    const pending = drainPendingHomeFeedEvents(user.id);
    if (pending.length > 0) {
      for (const evt of pending) {
        void applyFeedEvent(evt);
      }
    }
    return subscribeHomeFeedEvents((evt) => {
      void applyFeedEvent(evt);
    });
  }, [user?.id, applyFeedEvent]);

  // Sekmeye dönüşte yeni takip edilen gönderi kontrolü
  useEffect(() => {
    if (!user?.id) return;
    const checkFresh = async () => {
      if (document.visibilityState !== 'visible' || entriesRef.current.length === 0) return;
      try {
        const count = await checkForNewFollowedHomePosts(
          user.id,
          new Set(entriesRef.current.map((e) => e.post.id))
        );
        if (count > 0) {
          setNewPostsNotice((prev) => prev ?? { label: 'Yeni gönderiler var' });
        }
      } catch {
        // sessizce yoksay
      }
    };

    const onFocus = () => {
      void checkFresh();
    };
    window.addEventListener('focus', onFocus);
    const interval = setInterval(() => void checkFresh(), 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [user?.id]);

  const handleApplyNewPostsNotice = () => {
    const notice = newPostsNotice;
    setNewPostsNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (notice?.pendingEntries && notice.pendingEntries.length > 0) {
      setEntries((prev) => {
        const incomingIds = new Set(notice.pendingEntries!.map((e) => e.post.id));
        const filteredPrev = prev.filter((e) => !incomingIds.has(e.post.id));
        const merged = [...notice.pendingEntries!, ...filteredPrev];
        persistCache(merged, nextCursorRef.current, hasMoreRef.current, storyGroups);
        return merged;
      });
      return;
    }
    void loadFeed(true);
  };

  const refreshStoriesOnly = useCallback(async () => {
    if (!user?.id) return;
    try {
      const freshStories = await fetchActiveStoryGroups(user.id);
      setStoryGroups(freshStories);
      persistCache(entriesRef.current, nextCursorRef.current, hasMoreRef.current, freshStories);
    } catch {
      // yoksay
    }
  }, [user?.id, persistCache]);

  // Pull-to-refresh (sayfa en üstteyken aşağı çekerek yenileme)
  const PULL_THRESHOLD = 68;
  const PULL_MAX = 112;
  const [pullDistance, setPullDistance] = useState(0);
  const [pullAnimating, setPullAnimating] = useState(false);
  const pullStartYRef = useRef<number | null>(null);
  const pullStartXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);

  const isAtTop = () => {
    const scrollTop =
      window.scrollY ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;
    return scrollTop <= 1;
  };

  const handleFeedTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || loading || activeStoryGroupIdx !== null || Boolean(commentsPost)) return;
    if (e.touches.length !== 1 || !isAtTop()) return;
    pullStartYRef.current = e.touches[0].clientY;
    pullStartXRef.current = e.touches[0].clientX;
    pullingRef.current = false;
    setPullAnimating(false);
  };

  const handleFeedTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pullStartYRef.current === null || pullStartXRef.current === null) return;
    if (refreshing || !isAtTop()) {
      pullStartYRef.current = null;
      pullingRef.current = false;
      if (pullDistanceRef.current > 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
      return;
    }

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const dy = currentY - pullStartYRef.current;
    const dx = Math.abs(currentX - pullStartXRef.current);

    if (!pullingRef.current) {
      if (dy <= 6) return;
      if (dx > dy * 0.85) {
        pullStartYRef.current = null;
        return;
      }
      pullingRef.current = true;
    }

    if (dy > 0) {
      const damped = Math.min(PULL_MAX, Math.round(dy * 0.48));
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    } else {
      pullDistanceRef.current = 0;
      setPullDistance(0);
    }
  };

  const handleFeedTouchEnd = () => {
    if (pullStartYRef.current === null) return;
    const finalDist = pullDistanceRef.current;
    pullStartYRef.current = null;
    pullStartXRef.current = null;
    pullingRef.current = false;
    setPullAnimating(true);

    if (finalDist >= PULL_THRESHOLD && !refreshing) {
      pullDistanceRef.current = 54;
      setPullDistance(54);
      void loadFeed(true).finally(() => {
        setPullAnimating(true);
        pullDistanceRef.current = 0;
        setPullDistance(0);
      });
    } else {
      pullDistanceRef.current = 0;
      setPullDistance(0);
    }
  };

  useEffect(() => {
    void loadFeed(false);
  }, [loadFeed]);

  const handlePostUpdated = (updated: PostItem) => {
    setEntries((prev) =>
      prev.map((e) => (e.post.id === updated.id ? { ...e, post: updated } : e))
    );
    if (commentsPost?.id === updated.id) {
      setCommentsPost(updated);
    }
  };

  const handlePostDeleted = (postId: string) => {
    setEntries((prev) => prev.filter((e) => e.post.id !== postId));
    if (commentsPost?.id === postId) {
      setCommentsPost(null);
    }
  };

  const handleAuthorHidden = (authorId: string) => {
    setEntries((prev) => prev.filter((e) => e.post.author_id !== authorId));
    if (commentsPost?.author_id === authorId) {
      setCommentsPost(null);
    }
  };

  const handleCommentCountChange = (postId: string, delta: number) => {
    setEntries((prev) =>
      prev.map((e) =>
        e.post.id === postId
          ? {
              ...e,
              post: {
                ...e.post,
                commentsCount: Math.max(0, e.post.commentsCount + delta),
              },
            }
          : e
      )
    );
  };

  const firstStage = entries[0]?.stage ?? 1;
  const headerSubtitle =
    firstStage === 1
      ? 'Takip edilenler ve senin gönderilerin'
      : firstStage === 2
        ? 'Herkese açık keşfet gönderileri'
        : 'Daha eski gönderiler gösteriliyor';

  const feedSwipe = useHorizontalSwipeNav({
    enabled: !switcherOpen && !createMenuOpen && activeStoryGroupIdx === null && !commentsPost,
    onSwipeToRightPage: () => navigate('/messages', { state: { swipeEnter: 'from-right' } }),
    onSwipeToLeftPage: () => navigate('/create', { state: { swipeEnter: 'from-left' } }),
    rightPageLabel: 'Mesajlar →',
    leftPageLabel: '← Yeni gönderi',
  });

  return (
    <MainLayout>
      {feedSwipe.activeHint && (
        <div
          className={`reka-swipe-edge-pill reka-swipe-edge-pill--${feedSwipe.activeHint.side} ${
            feedSwipe.activeHint.ready ? 'reka-swipe-edge-pill--ready' : ''
          }`}
          aria-hidden="true"
        >
          {feedSwipe.activeHint.label}
        </div>
      )}
      <div
        className={`reka-swipe-stage ${feedSwipe.swipeClassName}`}
        style={feedSwipe.swipeStyle}
        {...feedSwipe.touchHandlers}
      >
      {/* Üst çubuk */}
      <header className="top-bar">
        <button
          type="button"
          className="top-bar-title-btn"
          onClick={() => setSwitcherOpen(true)}
          aria-label="Hesap değiştir"
        >
          <span className="top-bar-title-text">@{profile?.username || 'reka'}</span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>

        <div className="top-bar-actions">
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => setCreateMenuOpen(true)}
            aria-label="Gönderi veya hikâye oluştur"
            title="Oluştur"
          >
            <PlusSquare size={22} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="icon-action-btn"
            style={{ position: 'relative' }}
            onClick={() => navigate('/activity')}
            aria-label={
              unreadNotificationCount > 0
                ? `Bildirimler (${unreadNotificationCount} okunmamış)`
                : 'Bildirimler'
            }
            title="Bildirimler"
          >
            <Heart size={22} aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="reka-unread-nav-badge">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="icon-action-btn"
            style={{ position: 'relative' }}
            onClick={() => navigate('/messages')}
            aria-label={
              unreadTotal > 0 ? `Direkt mesajlar (${unreadTotal} okunmamış)` : 'Direkt mesajlar'
            }
            title="Mesajlar"
          >
            <MessageCircle size={22} aria-hidden="true" />
            {unreadTotal > 0 && (
              <span className="reka-unread-nav-badge">
                {unreadTotal > 9 ? '9+' : unreadTotal}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Yeni gönderiler göstergesi (takip sonrası veya yeni paylaşım geldiğinde) */}
      {newPostsNotice && (
        <div className="reka-new-posts-pill-wrap">
          <button
            type="button"
            className="reka-new-posts-pill"
            onClick={handleApplyNewPostsNotice}
          >
            <ArrowUp size={15} aria-hidden="true" />
            <span>{newPostsNotice.label}</span>
          </button>
        </div>
      )}

      {/* Çekerek yenileme kapsayıcısı */}
      <div
        className="reka-ptr-container"
        onTouchStart={handleFeedTouchStart}
        onTouchMove={handleFeedTouchMove}
        onTouchEnd={handleFeedTouchEnd}
        onTouchCancel={handleFeedTouchEnd}
      >
        <div
          className={`reka-ptr-indicator ${pullAnimating ? 'reka-ptr-indicator--snap' : ''}`}
          style={{
            height: refreshing ? 54 : pullDistance,
            opacity: refreshing ? 1 : Math.min(1, pullDistance / (PULL_THRESHOLD * 0.85)),
          }}
          aria-live="polite"
        >
          <div className="reka-ptr-pill">
            {refreshing ? (
              <>
                <Loader2 size={16} className="spin" aria-hidden="true" />
                <span>Yenileniyor...</span>
              </>
            ) : (
              <>
                <ArrowDown
                  size={16}
                  aria-hidden="true"
                  style={{
                    transform: `rotate(${pullDistance >= PULL_THRESHOLD ? 180 : 0}deg)`,
                    transition: 'transform 180ms ease',
                  }}
                />
                <span>
                  {pullDistance >= PULL_THRESHOLD
                    ? 'Yenilemek için bırak'
                    : 'Yenilemek için aşağı çek'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Hikâyeler yatay alanı */}
        <StoryTray
          groups={storyGroups}
          onOpenStoryGroup={(idx) => setActiveStoryGroupIdx(idx)}
          onCreateStory={() => navigate('/create/story')}
        />

        {/* Reka Oyun Merkezi · 3D Bilardo & 3D Satranç Hızlı Kartı */}
        <div className="reka-feed-games-card" role="region" aria-label="Reka Oyun Merkezi">
          <div
            className="reka-feed-games-left"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/games')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') navigate('/games');
            }}
          >
            <div className="reka-feed-games-icon" aria-hidden="true">♟️</div>
            <div className="reka-feed-games-text">
              <strong>3D Bilardo &amp; 3D Satranç</strong>
              <span>Arkadaşınla 1v1 canlı oyna, hızlı maç bul veya antrenman yap</span>
            </div>
          </div>
          <button
            type="button"
            className="reka-feed-games-cta"
            onClick={() => navigate('/games')}
          >
            Oyun Merkezi
          </button>
        </div>

        {/* Hata durumu */}
        {error && (
          <div style={{ padding: '14px 14px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <AlertBanner variant="error">{error}</AlertBanner>
            <Button
              variant="secondary"
              leftIcon={<RefreshCw size={16} aria-hidden="true" />}
              onClick={() => void loadFeed(true)}
              loading={refreshing}
            >
              Tekrar dene
            </Button>
          </div>
        )}

        {/* Yükleniyor durumu */}
        {loading ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              padding: '54px 20px',
            }}
            aria-busy="true"
          >
            <Loader2 size={28} className="spin" color="#5F6D78" aria-hidden="true" />
            <p className="auth-subtitle">Akışın hazırlanıyor...</p>
          </div>
        ) : entries.length === 0 ? (
          /* Boş akış durumu */
          <section className="empty-state-card">
            <div className="empty-state-icon">
              <Camera size={26} aria-hidden="true" />
            </div>
            <h2 className="auth-title" style={{ fontSize: '1.2rem' }}>
              Akışın henüz sakin
            </h2>
            <p className="auth-subtitle" style={{ maxWidth: 300 }}>
              İlk gönderini paylaş veya Keşfet’ten yeni hesaplar takip ederek akışını
              canlandır.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
              <Button
                variant="primary"
                leftIcon={<ImagePlus size={18} aria-hidden="true" />}
                onClick={() => navigate('/create')}
              >
                İlk gönderini paylaş
              </Button>
              <Button
                variant="secondary"
                leftIcon={<Compass size={18} aria-hidden="true" />}
                onClick={() => navigate('/explore')}
              >
                Kullanıcıları keşfet
              </Button>
            </div>
          </section>
        ) : (
          <section className="feed-list" aria-label="Gönderi akışı">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 4px',
              }}
            >
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--mecnun-smoke-blue-gray)',
                }}
              >
                {headerSubtitle}
              </span>
              <button
                type="button"
                className="text-link"
                style={{ fontSize: '0.78rem', textDecoration: 'none' }}
                onClick={() => void loadFeed(true)}
                disabled={refreshing}
              >
                {refreshing ? 'Yenileniyor...' : 'Yenile'}
              </button>
            </div>

            {entries.map((entry, idx) => {
              const prevStage = idx > 0 ? entries[idx - 1].stage : null;
              const showDiscoverDivider = entry.stage === 2 && prevStage === 1;
              const showOlderNotice =
                (entry.stage === 3 || entry.stage === 4) &&
                (prevStage === null || prevStage < 3);

              return (
                <div
                  key={entry.post.id}
                  data-feed-post-id={entry.post.id}
                  ref={(node) => registerPostSlotRef(entry.post.id, node)}
                  className="reka-feed-post-slot"
                >
                  {showDiscoverDivider && (
                    <div className="reka-feed-stage-notice" role="status">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>
                        Takip ettiklerinin yeni gönderilerini gördün · Keşfet gönderileri
                      </span>
                    </div>
                  )}

                  {showOlderNotice && (
                    <div
                      className="reka-feed-stage-notice reka-feed-stage-notice--older"
                      role="status"
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      <span>
                        Yeni içerikler tükendi, daha eski gönderiler gösteriliyor
                      </span>
                    </div>
                  )}

                  <PostCard
                    post={entry.post}
                    onOpenComments={(p) => {
                      recordRealView(p.id);
                      setCommentsPost(p);
                    }}
                    onPostUpdated={handlePostUpdated}
                    onPostDeleted={handlePostDeleted}
                    onPostInteracted={recordRealView}
                    onAuthorHidden={handleAuthorHidden}
                  />
                </div>
              );
            })}

            {/* Sonsuz kaydırma alt durumu & hata/tekrar dene */}
            <div ref={sentinelRef} className="reka-feed-footer">
              {loadingMore && (
                <div className="reka-feed-loading-more" aria-busy="true">
                  <Loader2 size={20} className="spin" color="#5F6D78" aria-hidden="true" />
                  <span>Daha fazla gönderi yükleniyor...</span>
                </div>
              )}

              {loadMoreError && !loadingMore && (
                <div className="reka-feed-more-error">
                  <AlertBanner variant="error">{loadMoreError}</AlertBanner>
                  <Button
                    variant="secondary"
                    leftIcon={<RefreshCw size={15} aria-hidden="true" />}
                    onClick={() => void loadNextPage()}
                  >
                    Tekrar dene
                  </Button>
                </div>
              )}

              {!hasMore && !loadingMore && !loadMoreError && (
                <div className="reka-feed-end-card" role="status">
                  <CheckCircle2 size={20} color="#5F6D78" aria-hidden="true" />
                  <div className="reka-feed-end-title">Şimdilik yeni gönderi yok</div>
                  <button
                    type="button"
                    className="reka-feed-end-refresh-btn"
                    onClick={() => void loadFeed(true)}
                    disabled={refreshing}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Akışı yenile</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
      </div>

      {/* Modallar ve alt sayfalar */}
      <AccountSwitcherSheet
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
      />

      <BottomSheet
        open={createMenuOpen}
        onClose={() => setCreateMenuOpen(false)}
        title="Ne paylaşmak istersin?"
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setCreateMenuOpen(false);
              navigate('/create');
            }}
          >
            <ImagePlus size={20} aria-hidden="true" />
            <span>Gönderi oluştur (en fazla 30 medya)</span>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setCreateMenuOpen(false);
              navigate('/create/story');
            }}
          >
            <Camera size={20} aria-hidden="true" />
            <span>24 saatlik hikâye paylaş</span>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setCreateMenuOpen(false);
              navigate('/create/reks');
            }}
          >
            <Film size={20} aria-hidden="true" />
            <span>Reks videosu paylaş</span>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setCreateMenuOpen(false);
              navigate('/create/live');
            }}
          >
            <Radio size={20} aria-hidden="true" />
            <span>Canlı yayın başlat</span>
          </button>
        </div>
      </BottomSheet>

      {activeStoryGroupIdx !== null && storyGroups.length > 0 && (
        <StoryViewerModal
          groups={storyGroups}
          initialGroupIndex={activeStoryGroupIdx}
          onClose={() => {
            setActiveStoryGroupIdx(null);
            void refreshStoriesOnly();
          }}
          onStoriesChanged={() => void refreshStoriesOnly()}
        />
      )}

      <CommentsSheet
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
        onCommentCountChange={handleCommentCountChange}
      />
    </MainLayout>
  );
}
