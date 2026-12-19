import {
  ArrowLeft,
  Bell,
  Check,
  Heart,
  Layers,
  Loader2,
  MoreHorizontal,
  PhoneMissed,
  Radio,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useMessaging } from '../context/MessagingContext';
import { AlertBanner } from '../components/AlertBanner';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { NotificationPreferencesModal } from '../components/social/NotificationPreferencesModal';
import { PostCard } from '../components/social/PostCard';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { StoryViewerModal } from '../components/social/StoryViewerModal';
import {
  deleteNotificationItem,
  fetchAllRichNotifications,
  formatNotificationLocalTime,
  getNotificationDateBucket,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_CATEGORY_META,
  restoreNotificationItem,
  subscribeToNotificationsRealtime,
  updateNotificationPrefs,
  type NotificationCategory,
  type NotificationDateBucket,
  type RichNotificationItem,
} from '../services/notificationsService';
import {
  acceptFollowRequest,
  declineFollowRequest,
  fetchPostById,
  fetchStoryGroupByStoryId,
  followOrRequestUser,
  respondPostCollaboration,
} from '../services/socialService';
import type { PostItem, StoryGroup } from '../types/social';
import { getScreenCache, setScreenCache } from '../utils/screenCache';

const PAGE_SIZE = 20;
const SWIPE_WIDTH = 128;

const DATE_BUCKET_LABELS: Record<NotificationDateBucket, string> = {
  today: 'Bugün',
  yesterday: 'Dün',
  this_week: 'Bu hafta',
  older: 'Daha eski',
};

const DATE_BUCKET_ORDER: NotificationDateBucket[] = ['today', 'yesterday', 'this_week', 'older'];

interface SwipeableNotifRowProps {
  item: RichNotificationItem;
  openDir: 'none' | 'right' | 'left';
  onSetOpenDir: (dir: 'none' | 'right' | 'left') => void;
  onRequestDelete: (item: RichNotificationItem) => void;
  onOpenOptions: (item: RichNotificationItem) => void;
  onTapRow: (item: RichNotificationItem) => void;
  rightSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
  groupCount?: number;
}

function SwipeableNotifRow({
  item,
  openDir,
  onSetOpenDir,
  onRequestDelete,
  onOpenOptions,
  onTapRow,
  rightSlot,
  bottomSlot,
  groupCount = 1,
}: SwipeableNotifRowProps) {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const startRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    base: number;
    axis: 'none' | 'x' | 'y';
    moved: boolean;
  } | null>(null);

  const settledOffset =
    openDir === 'right' ? SWIPE_WIDTH : openDir === 'left' ? -SWIPE_WIDTH : 0;
  const activeOffset = dragOffset !== null ? dragOffset : settledOffset;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button[data-notif-action="true"]')) return;
    startRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: settledOffset,
      axis: 'none',
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = startRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    if (st.axis === 'none') {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.35) {
        st.axis = 'x';
        st.moved = true;
      } else {
        st.axis = 'y';
        return;
      }
    }
    if (st.axis !== 'x') return;
    const raw = st.base + dx;
    const clamped = Math.max(-SWIPE_WIDTH, Math.min(SWIPE_WIDTH, raw));
    setDragOffset(clamped);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = startRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const wasSwipe = st.moved && st.axis === 'x';
    const current = dragOffset !== null ? dragOffset : settledOffset;
    startRef.current = null;
    setDragOffset(null);

    if (wasSwipe) {
      if (current >= 48) {
        onSetOpenDir('right');
      } else if (current <= -48) {
        onSetOpenDir('left');
      } else {
        onSetOpenDir('none');
      }
    }
  };

  return (
    <div className="reka-notif-swipe-wrap">
      {/* Sol arka aksiyonlar (sağa kaydırınca görünür) */}
      <div
        className="reka-notif-swipe-actions reka-notif-swipe-actions--left"
        aria-hidden={activeOffset <= 10}
      >
        <button
          type="button"
          className="reka-notif-action-box reka-notif-action-box--delete"
          onClick={(e) => {
            e.stopPropagation();
            onSetOpenDir('none');
            onRequestDelete(item);
          }}
          aria-label="Bildirimi sil"
        >
          <Trash2 size={20} />
        </button>
        <button
          type="button"
          className="reka-notif-action-box reka-notif-action-box--more"
          onClick={(e) => {
            e.stopPropagation();
            onSetOpenDir('none');
            onOpenOptions(item);
          }}
          aria-label="Bildirim seçenekleri"
        >
          <MoreHorizontal size={20} />
        </button>
      </div>

      {/* Sağ arka aksiyonlar (sola kaydırınca da çalışır) */}
      <div
        className="reka-notif-swipe-actions reka-notif-swipe-actions--right"
        aria-hidden={activeOffset >= -10}
      >
        <button
          type="button"
          className="reka-notif-action-box reka-notif-action-box--more"
          onClick={(e) => {
            e.stopPropagation();
            onSetOpenDir('none');
            onOpenOptions(item);
          }}
          aria-label="Bildirim seçenekleri"
        >
          <MoreHorizontal size={20} />
        </button>
        <button
          type="button"
          className="reka-notif-action-box reka-notif-action-box--delete"
          onClick={(e) => {
            e.stopPropagation();
            onSetOpenDir('none');
            onRequestDelete(item);
          }}
          aria-label="Bildirimi sil"
        >
          <Trash2 size={20} />
        </button>
      </div>

      {/* Ön yüz bildirim kartı */}
      <div
        className={`reka-notif-row ${!item.isRead ? 'reka-notif-row--unread' : ''} ${
          dragOffset !== null ? 'reka-notif-row--dragging' : ''
        }`}
        style={{ transform: `translate3d(${activeOffset}px, 0, 0)` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={() => {
          if (openDir !== 'none') {
            onSetOpenDir('none');
            return;
          }
          onTapRow(item);
        }}
      >
        <div className="reka-notif-row-top">
          <div className="reka-notif-avatar-col">
            <RekaAvatar
              src={item.actor.resolvedAvatarUrl}
              displayName={item.actor.display_name}
              username={item.actor.username}
              size={46}
              disablePhotoPreview
            />
            {item.type === 'missed_call' && (
              <span className="reka-notif-mini-badge reka-notif-mini-badge--call">
                <PhoneMissed size={11} />
              </span>
            )}
            {item.type === 'group_added' && (
              <span className="reka-notif-mini-badge reka-notif-mini-badge--group">
                <Users size={11} />
              </span>
            )}
          </div>

          <div className="reka-notif-body-col">
            <p className="reka-notif-text">
              <strong className="reka-inline-name-with-tick">
                {item.actor.username}
                <CreatorTickBadge
                  username={item.actor.username}
                  accountType={item.actor.account_type}
                  size={13}
                />
              </strong>{' '}
              {groupCount > 1 ? `ve ${groupCount - 1} kişi daha ` : ''}
              {item.message}
              {item.previewText ? (
                <span className="reka-notif-preview-quote"> “{item.previewText}”</span>
              ) : null}{' '}
              <span className="reka-notif-time">
                {formatNotificationLocalTime(item.createdAt)}
              </span>
            </p>
          </div>

          {rightSlot && <div className="reka-notif-right-col">{rightSlot}</div>}
        </div>

        {bottomSlot && <div className="reka-notif-row-bottom">{bottomSlot}</div>}
      </div>
    </div>
  );
}

export function ActivityScreen() {
  const { user } = useAuth();
  const { setUnreadNotificationCount } = useMessaging();
  const navigate = useNavigate();

  const cacheKey = user?.id ? `activity:${user.id}` : '';
  const initialItems = cacheKey ? getScreenCache<RichNotificationItem[]>(cacheKey) : null;

  const [items, setItems] = useState<RichNotificationItem[]>(() => initialItems || []);
  const [loading, setLoading] = useState(() => !initialItems);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filtre & gruplama
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | NotificationCategory>('all');
  const [groupSimilar, setGroupSimilar] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Kaydırma & modallar
  const [openSwipe, setOpenSwipe] = useState<{ id: string; dir: 'right' | 'left' } | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<RichNotificationItem | null>(null);
  const [optionsItem, setOptionsItem] = useState<RichNotificationItem | null>(null);
  const [prefsModalOpen, setPrefsModalOpen] = useState(false);

  // 5 saniyede yavaşça opaklığı azalarak kaybolan "Geri al" banner'ı
  const [undoDeleteState, setUndoDeleteState] = useState<{
    item: RichNotificationItem;
    key: number;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Toast bildirimi
  const [toast, setToast] = useState<string | null>(null);

  // Canlı gönderi / yorum / hikâye açma modalları
  const [openedPost, setOpenedPost] = useState<PostItem | null>(null);
  const [openedCommentsPost, setOpenedCommentsPost] = useState<PostItem | null>(null);
  const [openedStoryGroups, setOpenedStoryGroups] = useState<StoryGroup[] | null>(null);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!user) return;
      const key = `activity:${user.id}`;
      const hasCached = Boolean(getScreenCache<RichNotificationItem[]>(key));
      if (!silent && !hasCached) setLoading(true);
      setError(null);
      try {
        const res = await fetchAllRichNotifications(user.id);
        setItems(res.items);
        setUnreadNotificationCount(res.unreadCount);
        setScreenCache(key, res.items);
      } catch (err) {
        if (!hasCached) {
          setError(
            err instanceof Error
              ? err.message
              : 'Bildirimler yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [user, setUnreadNotificationCount]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  // Realtime: yeni bildirimler anında gelir
  useEffect(() => {
    if (!user?.id) return;
    let timer: number | null = null;
    const unsub = subscribeToNotificationsRealtime(user.id, () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void loadAll(true);
      }, 450);
    });
    return () => {
      if (timer) window.clearTimeout(timer);
      unsub();
    };
  }, [user?.id, loadAll]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  // Kategori filtresi + isteğe bağlı aynı tür bildirim gruplaması
  const filteredAndGrouped = useMemo(() => {
    const base =
      selectedCategory === 'all'
        ? items
        : items.filter((it) => it.category === selectedCategory);

    if (!groupSimilar) {
      return base.map((item) => ({ item, count: 1 }));
    }

    const out: Array<{ item: RichNotificationItem; count: number }> = [];
    const seen = new Map<string, number>();
    for (const item of base) {
      const canGroup =
        ['post_like', 'comment_like', 'story_like', 'post_comment', 'follow'].includes(item.type);
      if (!canGroup) {
        out.push({ item, count: 1 });
        continue;
      }
      const key = `${item.type}:${item.postId || item.storyId || getNotificationDateBucket(item.createdAt)}`;
      const existingIdx = seen.get(key);
      if (existingIdx !== undefined) {
        out[existingIdx].count += 1;
      } else {
        seen.set(key, out.length);
        out.push({ item, count: 1 });
      }
    }
    return out;
  }, [items, selectedCategory, groupSimilar]);

  const visibleEntries = useMemo(
    () => filteredAndGrouped.slice(0, visibleLimit),
    [filteredAndGrouped, visibleLimit]
  );

  const hasMore = visibleEntries.length < filteredAndGrouped.length;

  // Sonsuz kaydırma (IntersectionObserver)
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleLimit((prev) => prev + PAGE_SIZE);
        }
      },
      { rootMargin: '160px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore]);

  // Tarih gruplarına ayır (Bugün, Dün, Bu hafta, Daha eski)
  const bucketedSections = useMemo(() => {
    const map = new Map<NotificationDateBucket, Array<{ item: RichNotificationItem; count: number }>>();
    for (const b of DATE_BUCKET_ORDER) map.set(b, []);
    for (const entry of visibleEntries) {
      const bucket = getNotificationDateBucket(entry.item.createdAt);
      map.get(bucket)!.push(entry);
    }
    return DATE_BUCKET_ORDER.map((bucket) => ({
      bucket,
      label: DATE_BUCKET_LABELS[bucket],
      entries: map.get(bucket) || [],
    })).filter((s) => s.entries.length > 0);
  }, [visibleEntries]);

  const unreadCount = useMemo(() => items.filter((i) => !i.isRead).length, [items]);

  const syncUnread = (nextItems: RichNotificationItem[]) => {
    setUnreadNotificationCount(nextItems.filter((i) => !i.isRead).length);
  };

  const handleMarkAllRead = async () => {
    if (!user || unreadCount === 0) return;
    const ids = items.map((i) => i.id);
    const next = items.map((i) => ({ ...i, isRead: true }));
    setItems(next);
    syncUnread(next);
    await markAllNotificationsRead(user.id, ids);
  };

  const handleConfirmDelete = async () => {
    if (!user || !confirmDeleteItem) return;
    const target = confirmDeleteItem;
    setConfirmDeleteItem(null);

    const next = items.filter((i) => i.id !== target.id);
    setItems(next);
    syncUnread(next);
    await deleteNotificationItem(user.id, target);

    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoDeleteState({ item: target, key: Date.now() });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoDeleteState(null);
    }, 5000);
  };

  const handleUndoDelete = async () => {
    if (!user || !undoDeleteState) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const restored = undoDeleteState.item;
    setUndoDeleteState(null);

    await restoreNotificationItem(user.id, restored);
    setItems((prev) => {
      if (prev.some((i) => i.id === restored.id)) return prev;
      const merged = [restored, ...prev].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      syncUnread(merged);
      return merged;
    });
  };

  const handleNotInterested = async (item: RichNotificationItem) => {
    if (!user) return;
    setOptionsItem(null);
    const next = items.filter((i) => i.id !== item.id);
    setItems(next);
    syncUnread(next);
    await deleteNotificationItem(user.id, item);
    showToast('Benzer bildirimler daha az gösterilecek.');
  };

  const handleMuteCategory = async (item: RichNotificationItem) => {
    if (!user) return;
    setOptionsItem(null);
    await updateNotificationPrefs(user.id, { [item.category]: false });
    const next = items.filter((i) => i.category !== item.category);
    setItems(next);
    syncUnread(next);
    const catLabel =
      NOTIFICATION_CATEGORY_META.find((c) => c.id === item.category)?.label || 'Bu tür';
    showToast(`${catLabel} bildirimleri kapatıldı. Ayarlardan tekrar açabilirsin.`);
  };

  const handleAcceptFollowReq = async (item: RichNotificationItem) => {
    if (!user || busyId) return;
    setBusyId(item.id);
    try {
      await acceptFollowRequest(item.actor.id);
      // İstek kabul edilince otomatik "Takip ediliyor" durumuna geç
      setItems((prev) => {
        const next = prev.map((it) =>
          it.id === item.id
            ? { ...it, requestState: 'accepted' as const, followBackState: 'following' as const, isRead: true }
            : it
        );
        syncUnread(next);
        return next;
      });
      await markNotificationRead(user.id, item);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Takip isteği onaylanamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineFollowReq = async (item: RichNotificationItem) => {
    if (!user || busyId) return;
    setBusyId(item.id);
    try {
      await declineFollowRequest(user.id, item.actor.id);
      // Reddedilince işlem butonları bildirimden kalkar
      setItems((prev) => {
        const next = prev.map((it) =>
          it.id === item.id
            ? { ...it, requestState: 'declined' as const, isRead: true }
            : it
        );
        syncUnread(next);
        return next;
      });
      await markNotificationRead(user.id, item);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Takip isteği reddedilemedi.');
    } finally {
      setBusyId(null);
    }
  };

  const [busyActorIds, setBusyActorIds] = useState<Record<string, boolean>>({});

  const handleFollowBack = async (item: RichNotificationItem) => {
    const actorId = item.actor.id;
    if (!user || busyActorIds[actorId]) return;
    const prevState = item.followBackState || 'none';
    const optimisticState: 'following' | 'requested' = item.actor.is_private
      ? 'requested'
      : 'following';

    setBusyActorIds((prev) => ({ ...prev, [actorId]: true }));
    // Anında tepki ver (buton hiçbir zaman takılı kalmasın!)
    setItems((prev) => {
      const next = prev.map((it) =>
        it.actor.id === actorId
          ? { ...it, followBackState: optimisticState, isRead: true }
          : it
      );
      setScreenCache(`activity:${user.id}`, next);
      syncUnread(next);
      return next;
    });

    try {
      const outcome = await followOrRequestUser(user.id, actorId, item.actor.is_private);
      const finalState: 'following' | 'requested' =
        outcome === 'requested' ? 'requested' : 'following';
      setItems((prev) => {
        const next = prev.map((it) =>
          it.actor.id === actorId
            ? { ...it, followBackState: finalState, isRead: true }
            : it
        );
        setScreenCache(`activity:${user.id}`, next);
        syncUnread(next);
        return next;
      });
      // Okundu işaretlemeyi arka planda çalıştır (butonu kilitlemesin!)
      void markNotificationRead(user.id, item);
    } catch (err) {
      // Hata olursa eski hâline güvenle geri al
      setItems((prev) => {
        const next = prev.map((it) =>
          it.actor.id === actorId ? { ...it, followBackState: prevState } : it
        );
        setScreenCache(`activity:${user.id}`, next);
        return next;
      });
      showToast(err instanceof Error ? err.message : 'Takip edilemedi.');
    } finally {
      setBusyActorIds((prev) => {
        const copy = { ...prev };
        delete copy[actorId];
        return copy;
      });
    }
  };

  const handleCollabResponse = async (item: RichNotificationItem, accept: boolean) => {
    if (!user || !item.postId || busyId) return;
    setBusyId(item.id);
    try {
      await respondPostCollaboration(item.postId, accept);
      setItems((prev) => {
        const next = prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                collabState: accept ? ('accepted' as const) : ('declined' as const),
                message: accept
                  ? 'ile ortak gönderi paylaştınız.'
                  : 'ortak gönderi daveti reddedildi.',
                isRead: true,
              }
            : it
        );
        syncUnread(next);
        return next;
      });
      await markNotificationRead(user.id, item);
      showToast(
        accept
          ? `@${item.actor.username} ile ortak gönderi onaylandı.`
          : 'Ortak gönderi daveti reddedildi.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Davet yanıtlanamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTapNotification = async (item: RichNotificationItem) => {
    if (!user) return;
    if (!item.isRead) {
      setItems((prev) => {
        const next = prev.map((i) => (i.id === item.id ? { ...i, isRead: true } : i));
        syncUnread(next);
        return next;
      });
      void markNotificationRead(user.id, item);
    }

    // Hedef ekrana götür: canlı yayın, gönderi, yorum, hikâye, sohbet veya profil
    if (item.type === 'live_started' && item.liveRoomId) {
      navigate(`/live/${item.liveRoomId}`);
      return;
    }

    if (item.type === 'live_missed') {
      navigate(`/u/${item.actor.username}`);
      return;
    }

    if (item.type === 'creator_approved' || item.type === 'creator_rejected') {
      navigate('/settings/creator-application');
      return;
    }

    if (item.type === 'creator_application_new') {
      navigate('/admin/creator-applications');
      return;
    }

    if (item.type === 'community_invite') {
      navigate('/messages');
      return;
    }

    if (item.storyId) {
      try {
        const group = await fetchStoryGroupByStoryId(item.storyId, user.id);
        if (group && group.stories.length > 0) {
          setOpenedStoryGroups([group]);
          return;
        }
        showToast('Bu hikâyenin 24 saatlik süresi dolmuş.');
      } catch {
        showToast('Hikâye açılamadı.');
      }
      return;
    }

    if (item.postId) {
      try {
        const post = await fetchPostById(item.postId, user.id);
        if (!post) {
          if (item.hashtagName) {
            navigate(`/hashtag/${encodeURIComponent(item.hashtagName)}`);
            return;
          }
          showToast('Bu gönderi kaldırılmış veya gizli.');
          return;
        }
        if (
          item.type === 'post_comment' ||
          item.type === 'comment_reply' ||
          item.type === 'comment_like'
        ) {
          setOpenedPost(post);
          setOpenedCommentsPost(post);
        } else {
          setOpenedPost(post);
        }
      } catch {
        showToast('Gönderi açılamadı.');
      }
      return;
    }

    if (item.hashtagName) {
      navigate(`/hashtag/${encodeURIComponent(item.hashtagName)}`);
      return;
    }

    if (item.conversationId) {
      navigate(`/messages/${item.conversationId}`);
      return;
    }

    navigate(`/u/${item.actor.username}`);
  };

  const renderRightSlot = (item: RichNotificationItem) => {
    // 0) Canlı yayın başladı / kaçırıldı rozetleri
    if (item.type === 'live_started' && item.liveRoomId) {
      return (
        <button
          type="button"
          data-notif-action="true"
          className="reka-notif-cta-btn"
          style={{
            background: 'linear-gradient(135deg, #06b6d4 0%, #0d9488 100%)',
            color: '#ffffff',
            border: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (!item.isRead && user) {
              void markNotificationRead(user.id, item);
            }
            navigate(`/live/${item.liveRoomId}`);
          }}
        >
          <Radio size={13} />
          <span>Katıl</span>
        </button>
      );
    }

    if (item.type === 'live_missed') {
      return (
        <span
          className="reka-notif-status-pill"
          style={{
            background: 'rgba(6, 182, 212, 0.12)',
            color: '#0e7490',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Radio size={12} />
          <span>Bitti</span>
        </span>
      );
    }

    // 1) Takip isteği durumu
    if (item.type === 'follow_request') {
      if (item.requestState === 'accepted') {
        return <span className="reka-notif-status-pill">Takip ediliyor</span>;
      }
      if (item.requestState === 'declined') {
        return <span className="reka-notif-declined-text">Reddedildi</span>;
      }
      return (
        <div className="reka-notif-inline-btns">
          <button
            type="button"
            data-notif-action="true"
            className="reka-notif-cta-btn reka-notif-cta-btn--primary"
            disabled={busyId === item.id}
            onClick={(e) => {
              e.stopPropagation();
              void handleAcceptFollowReq(item);
            }}
          >
            Onayla
          </button>
          <button
            type="button"
            data-notif-action="true"
            className="reka-notif-cta-btn reka-notif-cta-btn--soft"
            disabled={busyId === item.id}
            onClick={(e) => {
              e.stopPropagation();
              void handleDeclineFollowReq(item);
            }}
          >
            Reddet
          </button>
        </div>
      );
    }

    // 2) Yeni takipçi: "Sen de Takip Et" -> "Takip ediliyor" / "İstek gönderildi"
    if (item.type === 'follow') {
      if (item.followBackState === 'following') {
        return <span className="reka-notif-status-pill">Takip ediliyor</span>;
      }
      if (item.followBackState === 'requested') {
        return <span className="reka-notif-status-pill">İstek gönderildi</span>;
      }
      return (
        <button
          type="button"
          data-notif-action="true"
          className="reka-notif-cta-btn reka-notif-cta-btn--primary"
          disabled={Boolean(busyActorIds[item.actor.id])}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            void handleFollowBack(item);
          }}
        >
          {busyActorIds[item.actor.id] ? 'İşleniyor...' : 'Sen de Takip Et'}
        </button>
      );
    }

    // 3) Gönderi küçük ön izlemesi
    if (item.thumbnailUrl) {
      return (
        <img
          src={item.thumbnailUrl}
          alt=""
          className="reka-notif-thumb"
          loading="lazy"
        />
      );
    }

    return null;
  };

  const renderBottomSlot = (item: RichNotificationItem) => {
    if (item.type === 'collab_invite' && item.collabState === 'pending') {
      return (
        <div className="reka-notif-collab-actions">
          <button
            type="button"
            data-notif-action="true"
            className="reka-notif-cta-btn reka-notif-cta-btn--primary"
            style={{ flex: 1 }}
            disabled={busyId === item.id}
            onClick={(e) => {
              e.stopPropagation();
              void handleCollabResponse(item, true);
            }}
          >
            <Check size={14} />
            <span>Kabul Et</span>
          </button>
          <button
            type="button"
            data-notif-action="true"
            className="reka-notif-cta-btn reka-notif-cta-btn--soft"
            style={{ flex: 1 }}
            disabled={busyId === item.id}
            onClick={(e) => {
              e.stopPropagation();
              void handleCollabResponse(item, false);
            }}
          >
            <X size={14} />
            <span>Reddet</span>
          </button>
        </div>
      );
    }
    return null;
  };

  return (
    <MainLayout>
      {/* Üst Çubuk: Geri · Bildirimler · Filtrele · Bildirim Tercihleri */}
      <header className="reka-notif-header">
        <div className="reka-notif-header-left">
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={() => navigate(-1)}
            aria-label="Geri dön"
          >
            <ArrowLeft size={21} />
          </button>
          <h1>Bildirimler</h1>
        </div>

        <div className="reka-notif-header-right">
          <button
            type="button"
            className={`reka-notif-filter-link ${
              filterOpen || selectedCategory !== 'all' ? 'reka-notif-filter-link--active' : ''
            }`}
            onClick={() => setFilterOpen((v) => !v)}
          >
            Filtrele
          </button>
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={() => setPrefsModalOpen(true)}
            aria-label="Bildirim tercihleri"
            title="Bildirim tercihleri"
          >
            <Bell size={20} />
          </button>
        </div>
      </header>

      {/* İnce, minimal "Tümünü okundu olarak işaretle" metin aksiyonu */}
      {unreadCount > 0 && !loading && (
        <div className="reka-notif-mark-all-bar">
          <button
            type="button"
            className="reka-notif-mark-all-text"
            onClick={() => void handleMarkAllRead()}
          >
            Tümünü okundu olarak işaretle
          </button>
        </div>
      )}

      {/* Filtrele & Aynı Türleri Grupla Çubuğu */}
      {filterOpen && (
        <div className="reka-notif-filter-bar">
          <div className="reka-notif-filter-chips">
            <button
              type="button"
              className={`reka-notif-chip ${selectedCategory === 'all' ? 'reka-notif-chip--active' : ''}`}
              onClick={() => {
                setSelectedCategory('all');
                setVisibleLimit(PAGE_SIZE);
              }}
            >
              Tümü
            </button>
            {NOTIFICATION_CATEGORY_META.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`reka-notif-chip ${
                  selectedCategory === cat.id ? 'reka-notif-chip--active' : ''
                }`}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setVisibleLimit(PAGE_SIZE);
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`reka-notif-group-toggle ${
              groupSimilar ? 'reka-notif-group-toggle--active' : ''
            }`}
            onClick={() => setGroupSimilar((v) => !v)}
          >
            <Layers size={14} />
            <span>Aynı tür bildirimleri grupla</span>
          </button>
        </div>
      )}

      {toast && (
        <div className="reka-inline-banner" role="status">
          {toast}
        </div>
      )}

      <div className="reka-notif-page-body">
        {error && (
          <div className="reka-notif-error-box">
            <AlertBanner variant="error">{error}</AlertBanner>
            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--primary"
              onClick={() => void loadAll(false)}
            >
              <RefreshCw size={15} />
              <span>Tekrar dene</span>
            </button>
          </div>
        )}

        {loading ? (
          <div className="reka-notif-loading">
            <Loader2 size={26} className="spin" color="#5F6D78" />
            <span>Bildirimler yükleniyor...</span>
          </div>
        ) : bucketedSections.length === 0 ? (
          <div className="reka-notif-empty">
            <div className="reka-notif-empty-icon">
              <Heart size={26} />
            </div>
            <h2>
              {selectedCategory === 'all'
                ? 'Henüz yeni bildirim yok'
                : 'Bu kategoride bildirim yok'}
            </h2>
            <p>
              Takip istekleri, beğeniler, yorumlar, hikâye etkileşimleri, grup davetleri, ortak
              gönderiler ve cevapsız aramalar burada görünecek.
            </p>
          </div>
        ) : (
          <div className="reka-notif-sections">
            {bucketedSections.map((sec) => (
              <section key={sec.bucket} className="reka-notif-section">
                <h2 className="reka-notif-section-title">{sec.label}</h2>
                <div className="reka-notif-list">
                  {sec.entries.map(({ item, count }) => (
                    <SwipeableNotifRow
                      key={item.id}
                      item={item}
                      groupCount={count}
                      openDir={openSwipe?.id === item.id ? openSwipe.dir : 'none'}
                      onSetOpenDir={(dir) =>
                        setOpenSwipe(dir === 'none' ? null : { id: item.id, dir })
                      }
                      onRequestDelete={(it) => setConfirmDeleteItem(it)}
                      onOpenOptions={(it) => setOptionsItem(it)}
                      onTapRow={(it) => void handleTapNotification(it)}
                      rightSlot={renderRightSlot(item)}
                      bottomSlot={renderBottomSlot(item)}
                    />
                  ))}
                </div>
              </section>
            ))}

            {hasMore && (
              <div ref={loadMoreRef} className="reka-notif-loadmore">
                <Loader2 size={18} className="spin" color="#7D8D99" />
                <span>Daha fazla bildirim yükleniyor...</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5 Saniye Boyunca Opaklığı Yavaşça Azalarak Kaybolan "Geri al" Çubuğu */}
      {undoDeleteState && (
        <div
          key={undoDeleteState.key}
          className="reka-notif-undo-bar"
          role="status"
          aria-live="polite"
        >
          <span>Bildirim silindi</span>
          <button
            type="button"
            className="reka-notif-undo-btn"
            onClick={() => void handleUndoDelete()}
          >
            Geri al
          </button>
        </div>
      )}

      {/* Örnek Görsel 1: "Bu Bildirimi Sil?" Onay Diyaloğu */}
      {confirmDeleteItem && (
        <div
          className="reka-modal-backdrop reka-modal-backdrop--center"
          onClick={() => setConfirmDeleteItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Bu bildirimi sil"
        >
          <div className="reka-notif-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3>Bu Bildirimi Sil?</h3>
            <button
              type="button"
              className="reka-notif-confirm-btn reka-notif-confirm-btn--delete"
              onClick={() => void handleConfirmDelete()}
            >
              Sil
            </button>
            <button
              type="button"
              className="reka-notif-confirm-btn"
              onClick={() => setConfirmDeleteItem(null)}
            >
              İptal
            </button>
          </div>
        </div>
      )}

      {/* Örnek Görsel 2: Üç Nokta Alt Menüsü ("İlgilenmiyorum" / "Bunun gibi bildirimleri kapat") */}
      {optionsItem && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setOptionsItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Bildirim seçenekleri"
        >
          <div className="reka-notif-options-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reka-notif-sheet-handle" aria-hidden="true" />
            <button
              type="button"
              className="reka-notif-sheet-item"
              onClick={() => void handleNotInterested(optionsItem)}
            >
              İlgilenmiyorum
            </button>
            <button
              type="button"
              className="reka-notif-sheet-item"
              onClick={() => void handleMuteCategory(optionsItem)}
            >
              Bunun gibi bildirimleri kapat
            </button>
          </div>
        </div>
      )}

      {/* Kategori Bazlı Bildirim Tercihleri Modalı */}
      <NotificationPreferencesModal
        open={prefsModalOpen}
        onClose={() => setPrefsModalOpen(false)}
        onPrefsChanged={() => {
          void loadAll(true);
        }}
      />

      {/* Bildirimden Açılan Gönderi Modalı */}
      {openedPost && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setOpenedPost(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Gönderi"
        >
          <div
            className="reka-modal-sheet reka-modal-sheet--tall"
            style={{ padding: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-modal-header" style={{ padding: '4px 6px' }}>
              <h3>Gönderi</h3>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setOpenedPost(null)}
                aria-label="Kapat"
              >
                <X size={19} />
              </button>
            </div>
            <PostCard
              post={openedPost}
              onOpenComments={(p) => setOpenedCommentsPost(p)}
              onPostUpdated={(u) => setOpenedPost(u)}
              onPostDeleted={() => setOpenedPost(null)}
            />
          </div>
        </div>
      )}

      {/* Bildirimden Açılan Yorumlar */}
      <CommentsSheet
        post={openedCommentsPost}
        onClose={() => setOpenedCommentsPost(null)}
        onCommentCountChange={(postId, delta) => {
          if (openedPost?.id === postId) {
            setOpenedPost({
              ...openedPost,
              commentsCount: Math.max(0, openedPost.commentsCount + delta),
            });
          }
        }}
      />

      {/* Bildirimden Açılan Hikâye */}
      {openedStoryGroups && (
        <StoryViewerModal
          groups={openedStoryGroups}
          initialGroupIndex={0}
          onClose={() => setOpenedStoryGroups(null)}
          onStoriesChanged={() => setOpenedStoryGroups(null)}
        />
      )}
    </MainLayout>
  );
}
