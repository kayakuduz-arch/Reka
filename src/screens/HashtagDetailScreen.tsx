import {
  ArrowLeft,
  Check,
  Film,
  Flame,
  Hash,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/social/BottomSheet';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { PostCard } from '../components/social/PostCard';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { StoryViewerModal } from '../components/social/StoryViewerModal';
import {
  fetchHashtagDetail,
  recordRecentHashtagSearch,
  toggleFollowHashtag,
  type HashtagDetailPayload,
} from '../services/hashtagService';
import type { PostItem } from '../types/social';
import { normalizeHashtag } from '../utils/hashtagUtils';
import { formatDecorativeReksViews, isReksPost } from '../utils/socialUtils';

const PAGE_SIZE = 18;

export function HashtagDetailScreen() {
  const { tag: rawParam = '' } = useParams<{ tag: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const decodedParam = useMemo(() => {
    try {
      return decodeURIComponent(rawParam);
    } catch {
      return rawParam;
    }
  }, [rawParam]);

  const normalizedTag = useMemo(
    () => normalizeHashtag(decodedParam),
    [decodedParam]
  );

  const [detail, setDetail] = useState<HashtagDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'popular' | 'recent'>('popular');
  const [followBusy, setFollowBusy] = useState(false);

  // Sonsuz kaydırma sayfalama
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // Post detay & Yorum & Hikâye görüntüleyici
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!user || !normalizedTag) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      recordRecentHashtagSearch(user.id, normalizedTag);
      const data = await fetchHashtagDetail(normalizedTag, user.id);
      setDetail(data);
      setVisibleCount(PAGE_SIZE);
    } catch (err) {
      console.error(err);
      setError('Hashtag içeriği yüklenirken bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  }, [user, normalizedTag]);

  useEffect(() => {
    void load();
  }, [load]);

  const activePosts = useMemo(() => {
    if (!detail) return [];
    return tab === 'popular' ? detail.popularPosts : detail.recentPosts;
  }, [detail, tab]);

  const visiblePosts = useMemo(
    () => activePosts.slice(0, visibleCount),
    [activePosts, visibleCount]
  );
  const hasMore = visibleCount < activePosts.length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [tab]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, activePosts.length));
        }
      },
      { rootMargin: '160px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, activePosts.length]);

  const handleToggleFollow = async () => {
    if (!user || !detail || followBusy) return;
    setFollowBusy(true);
    const prevFollowing = detail.hashtag.isFollowing;
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            hashtag: { ...prev.hashtag, isFollowing: !prevFollowing },
          }
        : prev
    );
    try {
      const nextState = await toggleFollowHashtag(
        user.id,
        detail.hashtag.normalizedName,
        prevFollowing
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              hashtag: { ...prev.hashtag, isFollowing: nextState },
            }
          : prev
      );
    } catch {
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              hashtag: { ...prev.hashtag, isFollowing: prevFollowing },
            }
          : prev
      );
    } finally {
      setFollowBusy(false);
    }
  };

  const handlePostUpdated = (updated: PostItem) => {
    setSelectedPost(updated);
    setDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        popularPosts: prev.popularPosts.map((p) => (p.id === updated.id ? updated : p)),
        recentPosts: prev.recentPosts.map((p) => (p.id === updated.id ? updated : p)),
      };
    });
  };

  const handlePostDeleted = (postId: string) => {
    setSelectedPost(null);
    setDetail((prev) => {
      if (!prev) return prev;
      const nextPopular = prev.popularPosts.filter((p) => p.id !== postId);
      const nextRecent = prev.recentPosts.filter((p) => p.id !== postId);
      return {
        ...prev,
        postsCount: Math.max(0, prev.postsCount - 1),
        popularPosts: nextPopular,
        recentPosts: nextRecent,
      };
    });
  };

  const displayName = detail?.hashtag.name || normalizedTag || decodedParam;

  return (
    <MainLayout>
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Geri dön"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={20} />
          </button>
          <h1
            style={{
              margin: 0,
              fontSize: '1.05rem',
              fontWeight: 800,
              color: '#5F6D78',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            #{displayName}
          </h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Yenile"
          onClick={() => void load()}
        >
          <RefreshCw size={18} />
        </button>
      </header>

      <div className="reka-hashtag-page">
        {/* Üst Hashtag Kartı (Mecnun Buz Paleti) */}
        <section className="reka-hashtag-hero">
          <div className="reka-hashtag-hero-icon" aria-hidden="true">
            <Hash size={28} />
          </div>

          <div className="reka-hashtag-hero-meta">
            <h2 className="reka-hashtag-hero-title">#{displayName}</h2>
            <div className="reka-hashtag-hero-stats">
              <span>
                <strong>{detail?.postsCount ?? 0}</strong> gönderi
              </span>
              <span className="reka-hashtag-stat-dot">·</span>
              <span>
                <strong>{detail?.storiesCount ?? 0}</strong> hikâye
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={followBusy || loading || !detail}
            className={`reka-hashtag-follow-btn ${
              detail?.hashtag.isFollowing ? 'reka-hashtag-follow-btn--following' : ''
            }`}
            onClick={() => void handleToggleFollow()}
          >
            {detail?.hashtag.isFollowing ? (
              <>
                <Check size={15} />
                <span>Takip ediliyor</span>
              </>
            ) : (
              <>
                <Plus size={15} />
                <span>Takip et</span>
              </>
            )}
          </button>
        </section>

        {error && (
          <div style={{ padding: '0 14px 12px' }}>
            <AlertBanner variant="error">{error}</AlertBanner>
            <div style={{ marginTop: 8 }}>
              <Button type="button" variant="secondary" onClick={() => void load()}>
                Tekrar dene
              </Button>
            </div>
          </div>
        )}

        {/* Hashtag Kullanan Aktif Hikâyeler */}
        {!loading && detail && detail.storyGroups.length > 0 && (
          <section className="reka-hashtag-stories">
            <div className="reka-hashtag-section-head">
              <Sparkles size={15} />
              <span>Bu etiketi kullanan hikâyeler</span>
            </div>
            <div className="reka-hashtag-stories-strip">
              {detail.storyGroups.map((grp, idx) => (
                <button
                  key={grp.author.id}
                  type="button"
                  className="reka-hashtag-story-item"
                  onClick={() => setStoryViewerIndex(idx)}
                >
                  <span className="reka-hashtag-story-ring">
                    <RekaAvatar
                      src={grp.author.resolvedAvatarUrl}
                      displayName={grp.author.display_name}
                      username={grp.author.username}
                      size={52}
                      disablePhotoPreview
                    />
                  </span>
                  <span className="reka-hashtag-story-user">@{grp.author.username}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Popüler / En Yeni Sekmeleri */}
        <div className="reka-hashtag-tabs" role="tablist" aria-label="Hashtag sıralama">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'popular'}
            className={`reka-hashtag-tab ${tab === 'popular' ? 'reka-hashtag-tab--active' : ''}`}
            onClick={() => setTab('popular')}
          >
            <Flame size={15} />
            <span>Popüler</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'recent'}
            className={`reka-hashtag-tab ${tab === 'recent' ? 'reka-hashtag-tab--active' : ''}`}
            onClick={() => setTab('recent')}
          >
            <Hash size={15} />
            <span>En yeni</span>
          </button>
        </div>

        {/* Yükleniyor / Boş / İçerik Izgarası */}
        {loading ? (
          <div className="media-grid-3" style={{ padding: 2 }}>
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="media-grid-tile reka-skeleton-tile" />
            ))}
          </div>
        ) : visiblePosts.length === 0 ? (
          <div className="empty-state-card" style={{ margin: '18px 14px' }}>
            <div className="empty-state-icon">
              <Hash size={26} color="#5F6D78" />
            </div>
            <h3 style={{ margin: '6px 0 4px', fontSize: '1rem', color: '#5F6D78' }}>
              Henüz paylaşım yok
            </h3>
            <p className="auth-subtitle" style={{ marginBottom: 12 }}>
              #{displayName} etiketiyle henüz görünür bir gönderi paylaşılmamış. İlk paylaşımı sen
              yapabilirsin!
            </p>
            <Button type="button" variant="primary" onClick={() => navigate('/create')}>
              Gönderi paylaş
            </Button>
          </div>
        ) : (
          <>
            <div className="media-grid-3">
              {visiblePosts.map((post) => {
                const first = post.media[0];
                const isVideo = first?.media_type === 'video';
                const reksCoverUrl = post.extras?.reks?.coverUrl;
                return (
                  <button
                    key={post.id}
                    type="button"
                    className="media-grid-tile"
                    onClick={() => {
                      if (isReksPost(post)) {
                        navigate('/reels', { state: { priorityPostId: post.id } });
                      } else {
                        setSelectedPost(post);
                      }
                    }}
                    aria-label={post.caption || `#${displayName}`}
                  >
                    {first ? (
                      isVideo ? (
                        reksCoverUrl ? (
                          <img src={reksCoverUrl} alt="" loading="lazy" />
                        ) : (
                          <video
                            src={`${first.publicUrl}#t=3`}
                            muted
                            playsInline
                            preload="metadata"
                          />
                        )
                      ) : (
                        <img
                          src={first.publicUrl}
                          alt={post.caption || `#${displayName}`}
                          loading="lazy"
                        />
                      )
                    ) : (
                      <div className="reka-hashtag-text-tile">
                        <span>{post.caption.slice(0, 68)}</span>
                      </div>
                    )}
                    {isVideo ? (
                      <>
                        <span className="media-grid-badge" aria-label="Reks">
                          <Film size={14} />
                        </span>
                        <span className="reka-grid-views-badge" aria-hidden="true">
                          <Play size={10} fill="#FFFFFF" color="#FFFFFF" />
                          <span>{formatDecorativeReksViews(post)}</span>
                        </span>
                      </>
                    ) : post.media.length > 1 ? (
                      <span className="media-grid-badge" aria-label="Çoklu medya">
                        <Layers size={14} />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {hasMore && (
              <div ref={loadMoreRef} className="reka-infinite-sentinel">
                Daha fazla gönderi yükleniyor...
              </div>
            )}
          </>
        )}
      </div>

      {/* Gönderi Detay Penceresi */}
      <BottomSheet
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={`#${displayName}`}
      >
        {selectedPost && (
          <PostCard
            post={selectedPost}
            onPostUpdated={handlePostUpdated}
            onPostDeleted={handlePostDeleted}
            onOpenComments={(p) => setCommentsPost(p)}
          />
        )}
      </BottomSheet>

      {/* Yorumlar Penceresi */}
      <CommentsSheet
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
        onCommentCountChange={(postId, delta) => {
          setDetail((prev) => {
            if (!prev) return prev;
            const bump = (p: PostItem) =>
              p.id === postId
                ? { ...p, commentsCount: Math.max(0, p.commentsCount + delta) }
                : p;
            return {
              ...prev,
              popularPosts: prev.popularPosts.map(bump),
              recentPosts: prev.recentPosts.map(bump),
            };
          });
          setSelectedPost((prev) =>
            prev && prev.id === postId
              ? { ...prev, commentsCount: Math.max(0, prev.commentsCount + delta) }
              : prev
          );
        }}
      />

      {/* Hikâye Görüntüleyici */}
      {detail && storyViewerIndex !== null && (
        <StoryViewerModal
          groups={detail.storyGroups}
          initialGroupIndex={storyViewerIndex}
          onClose={() => setStoryViewerIndex(null)}
          onStoriesChanged={() => void load()}
        />
      )}
    </MainLayout>
  );
}
