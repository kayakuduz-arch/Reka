import {
  Check,
  Clock,
  Compass,
  Film,
  Flame,
  Hash,
  Layers,
  Loader2,
  Megaphone,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/social/BottomSheet';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { PostCard } from '../components/social/PostCard';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import {
  fetchPublicCommunities,
  joinPublicCommunity,
  type CreatorCommunityInfo,
} from '../services/creatorStudioService';
import {
  clearRecentHashtagSearches,
  fetchExploreHashtagSections,
  recordRecentHashtagSearch,
  searchExploreEverything,
  toggleFollowHashtag,
  type ExploreHashtagSections,
  type HashtagSummary,
} from '../services/hashtagService';
import {
  cancelFollowRequest,
  followOrRequestUser,
  searchProfiles,
  unfollowUser,
} from '../services/socialService';
import type { PostItem, ProfileSummary } from '../types/social';
import { formatDecorativeReksViews, isReksPost } from '../utils/socialUtils';
import { normalizeHashtag } from '../utils/hashtagUtils';
import { getScreenCache, setScreenCache } from '../utils/screenCache';

interface ExploreScreenCache {
  users: Array<ProfileSummary & { isFollowing: boolean; requestPending: boolean }>;
  sections: ExploreHashtagSections;
  posts: PostItem[];
}

const GRID_PAGE_SIZE = 18;

function formatRelativeTimeTr(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'az önce';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} dk önce`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} sa önce`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} gün önce`;
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

export function ExploreScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const cacheKey = user?.id ? `explore:${user.id}` : '';
  const initialCache = cacheKey ? getScreenCache<ExploreScreenCache>(cacheKey) : null;

  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<
    Array<ProfileSummary & { isFollowing: boolean; requestPending: boolean }>
  >(() => initialCache?.users || []);
  const [matchedHashtags, setMatchedHashtags] = useState<HashtagSummary[]>([]);
  const [sections, setSections] = useState<ExploreHashtagSections>(
    () =>
      initialCache?.sections || {
        trending: [],
        recommended: [],
        followed: [],
        recentSearches: [],
      }
  );
  const [posts, setPosts] = useState<PostItem[]>(() => initialCache?.posts || []);
  const [loading, setLoading] = useState(() => !initialCache);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [busyTag, setBusyTag] = useState<string | null>(null);
  const [publicCommunities, setPublicCommunities] = useState<CreatorCommunityInfo[]>([]);
  const [joiningCommunityId, setJoiningCommunityId] = useState<string | null>(null);

  // Sonsuz kaydırma sayfalama
  const [visiblePostCount, setVisiblePostCount] = useState(GRID_PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);

  const isSearching = query.trim().length > 0;
  const normalizedQueryTag = useMemo(() => normalizeHashtag(query), [query]);

  const loadExplore = useCallback(async () => {
    if (!user) return;
    const trimmed = query.trim();
    const key = `explore:${user.id}`;
    const hasCached = !trimmed && Boolean(getScreenCache<ExploreScreenCache>(key));
    if (!hasCached) setLoading(true);
    setError(null);
    try {
      if (!trimmed) {
        const [foundUsers, discoverData, comms] = await Promise.all([
          searchProfiles('', user.id),
          fetchExploreHashtagSections(user.id),
          fetchPublicCommunities(null, 20).catch(() => []),
        ]);
        setUsers(foundUsers);
        setPublicCommunities(comms);
        setSections(discoverData.sections);
        setMatchedHashtags([]);
        setPosts(discoverData.posts);
        setVisiblePostCount(GRID_PAGE_SIZE);
        setScreenCache<ExploreScreenCache>(key, {
          users: foundUsers,
          sections: discoverData.sections,
          posts: discoverData.posts,
        });
      } else {
        const searchRes = await searchExploreEverything(trimmed, user.id);
        setUsers(searchRes.users);
        setMatchedHashtags(searchRes.hashtags);
        setPosts(searchRes.posts);
        setVisiblePostCount(GRID_PAGE_SIZE);
      }
    } catch (err) {
      if (!hasCached) {
        setError(err instanceof Error ? err.message : 'Keşfet yüklenemedi.');
      }
    } finally {
      setLoading(false);
    }
  }, [query, user]);

  useEffect(() => {
    if (!query.trim()) {
      void loadExplore();
      return;
    }
    const timer = setTimeout(() => {
      void loadExplore();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadExplore, query]);

  const visiblePosts = useMemo(
    () => posts.slice(0, visiblePostCount),
    [posts, visiblePostCount]
  );
  const filteredCommunities = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return publicCommunities;
    return publicCommunities.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.founder.username.toLowerCase().includes(q) ||
        c.founder.display_name.toLowerCase().includes(q)
    );
  }, [publicCommunities, query]);

  const handleJoinDiscoverCommunity = async (comm: CreatorCommunityInfo) => {
    if (joiningCommunityId) return;
    if (comm.is_member) {
      navigate(`/messages/${comm.conversation_id}`);
      return;
    }
    setJoiningCommunityId(comm.conversation_id);
    try {
      const convId = await joinPublicCommunity(comm.conversation_id);
      setPublicCommunities((prev) =>
        prev.map((x) =>
          x.conversation_id === comm.conversation_id
            ? { ...x, is_member: true, member_count: x.member_count + 1 }
            : x
        )
      );
      navigate(`/messages/${convId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Topluluğa katılınamadı.');
    } finally {
      setJoiningCommunityId(null);
    }
  };
  const hasMorePosts = visiblePostCount < posts.length;

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMorePosts) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisiblePostCount((prev) => Math.min(prev + GRID_PAGE_SIZE, posts.length));
        }
      },
      { rootMargin: '180px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMorePosts, posts.length]);

  const openHashtag = (rawTag: string) => {
    const norm = normalizeHashtag(rawTag);
    if (!norm) return;
    if (user) {
      const nextRecent = recordRecentHashtagSearch(user.id, norm);
      setSections((prev) => ({ ...prev, recentSearches: nextRecent }));
    }
    navigate(`/hashtag/${encodeURIComponent(norm)}`);
  };

  const handleToggleHashtagFollow = async (tag: HashtagSummary) => {
    if (!user || busyTag) return;
    setBusyTag(tag.normalizedName);
    const applyState = (isFollowing: boolean) => {
      const updateList = (arr: HashtagSummary[]) =>
        arr.map((h) =>
          h.normalizedName === tag.normalizedName ? { ...h, isFollowing } : h
        );
      setMatchedHashtags((prev) => updateList(prev));
      setSections((prev) => {
        const nextTrending = updateList(prev.trending);
        const nextRec = updateList(prev.recommended);
        const nextFol = isFollowing
          ? prev.followed.some((h) => h.normalizedName === tag.normalizedName)
            ? updateList(prev.followed)
            : [{ ...tag, isFollowing: true }, ...prev.followed]
          : prev.followed.filter((h) => h.normalizedName !== tag.normalizedName);
        return {
          ...prev,
          trending: nextTrending,
          recommended: nextRec,
          followed: nextFol,
        };
      });
    };

    const prevFollowing = tag.isFollowing;
    applyState(!prevFollowing);
    try {
      const nextFollowing = await toggleFollowHashtag(
        user.id,
        tag.normalizedName,
        prevFollowing
      );
      applyState(nextFollowing);
    } catch {
      applyState(prevFollowing);
    } finally {
      setBusyTag(null);
    }
  };

  const handleToggleFollowUser = async (
    target: ProfileSummary & { isFollowing: boolean; requestPending: boolean }
  ) => {
    if (!user || busyUserId) return;
    setBusyUserId(target.id);
    try {
      if (target.isFollowing) {
        await unfollowUser(user.id, target.id);
        setUsers((prev) =>
          prev.map((u) =>
            u.id === target.id ? { ...u, isFollowing: false, requestPending: false } : u
          )
        );
      } else if (target.requestPending) {
        await cancelFollowRequest(user.id, target.id);
        setUsers((prev) =>
          prev.map((u) =>
            u.id === target.id ? { ...u, requestPending: false } : u
          )
        );
      } else {
        const res = await followOrRequestUser(user.id, target.id, target.is_private);
        setUsers((prev) =>
          prev.map((u) =>
            u.id === target.id
              ? {
                  ...u,
                  isFollowing: res === 'following',
                  requestPending: res === 'requested',
                }
              : u
          )
        );
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const handleClearRecent = () => {
    if (!user) return;
    clearRecentHashtagSearches(user.id);
    setSections((prev) => ({ ...prev, recentSearches: [] }));
  };

  const renderHashtagRow = (tag: HashtagSummary) => (
    <div key={tag.normalizedName} className="reka-explore-tag-row">
      <button
        type="button"
        className="reka-explore-tag-main"
        onClick={() => openHashtag(tag.normalizedName)}
      >
        <div className="reka-explore-tag-badge" aria-hidden="true">
          <Hash size={17} />
        </div>
        <div className="reka-explore-tag-info">
          <div className="reka-explore-tag-name">#{tag.name}</div>
          <div className="reka-explore-tag-sub">
            <span>{tag.usageCount} paylaşım</span>
            <span>·</span>
            <span>{formatRelativeTimeTr(tag.lastUsedAt)}</span>
          </div>
          {tag.previewThumbs.length > 0 && (
            <div className="reka-explore-tag-thumbs">
              {tag.previewThumbs.slice(0, 3).map((src, i) => (
                <img key={`${tag.normalizedName}-th-${i}`} src={src} alt="" loading="lazy" />
              ))}
            </div>
          )}
        </div>
      </button>

      <button
        type="button"
        disabled={busyTag === tag.normalizedName}
        className={`reka-explore-tag-follow ${
          tag.isFollowing ? 'reka-explore-tag-follow--active' : ''
        }`}
        onClick={() => void handleToggleHashtagFollow(tag)}
      >
        {tag.isFollowing ? (
          <>
            <Check size={13} />
            <span>Takiptesin</span>
          </>
        ) : (
          <>
            <Plus size={13} />
            <span>Takip et</span>
          </>
        )}
      </button>
    </div>
  );

  const showDirectTagJump =
    isSearching &&
    normalizedQueryTag.length > 0 &&
    !matchedHashtags.some((h) => h.normalizedName === normalizedQueryTag);

  return (
    <MainLayout>
      <header className="top-bar">
        <div style={{ position: 'relative', flex: 1 }}>
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#7D8D99',
            }}
            aria-hidden="true"
          />
          <input
            type="search"
            className="field-input"
            style={{ minHeight: 42, padding: '8px 36px 8px 38px' }}
            placeholder="Kullanıcı, #hashtag veya konu ara..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Kullanıcı, hashtag veya gönderi ara"
          />
          {query && (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => setQuery('')}
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                border: 'none',
                background: 'transparent',
                color: '#7D8D99',
                cursor: 'pointer',
                display: 'inline-flex',
                padding: 4,
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </header>

      <div style={{ padding: '14px 12px 28px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {error && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <AlertBanner variant="error">{error}</AlertBanner>
            <Button type="button" variant="secondary" onClick={() => void loadExplore()}>
              Tekrar dene
            </Button>
          </div>
        )}

        {/* ARAMA MODU: Hashtag'ler + Kullanıcılar + Eşleşen Gönderiler & Kısa Videolar */}
        {isSearching ? (
          loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 28 }}>
              <Loader2 size={24} className="spin" color="#5F6D78" />
            </div>
          ) : (
            <>
              {/* 1) Hashtag Arama Sonuçları */}
              {(matchedHashtags.length > 0 || showDirectTagJump) && (
                <section className="reka-explore-section">
                  <div className="reka-explore-section-head">
                    <Hash size={15} />
                    <h2>Hashtag’ler</h2>
                  </div>

                  <div className="reka-explore-tag-list">
                    {matchedHashtags.map((tag) => renderHashtagRow(tag))}

                    {showDirectTagJump && (
                      <button
                        type="button"
                        className="reka-explore-tag-direct"
                        onClick={() => openHashtag(normalizedQueryTag)}
                      >
                        <span className="reka-explore-tag-badge">
                          <Hash size={16} />
                        </span>
                        <span>
                          <strong>#{normalizedQueryTag}</strong> etiket sayfasını aç
                        </span>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* 2) Kullanıcı Arama Sonuçları */}
              {users.length > 0 && (
                <section className="reka-explore-section">
                  <div className="reka-explore-section-head">
                    <h2>Kullanıcılar</h2>
                  </div>
                  <div className="sheet-menu-list">
                    {users.map((person) => (
                      <div
                        key={person.id}
                        className="sheet-menu-item"
                        style={{ justifyContent: 'space-between', cursor: 'default' }}
                      >
                        <button
                          type="button"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            cursor: 'pointer',
                            textAlign: 'left',
                            minWidth: 0,
                            flex: 1,
                          }}
                          onClick={() => navigate(`/u/${person.username}`)}
                        >
                          <RekaAvatar
                            src={person.resolvedAvatarUrl}
                            displayName={person.display_name}
                            username={person.username}
                            size={40}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div
                              className="reka-inline-name-with-tick"
                              style={{ fontWeight: 700, fontSize: '0.92rem' }}
                            >
                              @{person.username}
                              <CreatorTickBadge
                                username={person.username}
                                accountType={person.account_type}
                                size={14}
                              />
                            </div>
                            <div
                              style={{
                                fontSize: '0.78rem',
                                color: '#7D8D99',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {person.display_name}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          className={`chip-btn ${
                            person.isFollowing || person.requestPending ? '' : 'chip-btn--active'
                          }`}
                          onClick={() => void handleToggleFollowUser(person)}
                          disabled={busyUserId === person.id}
                        >
                          {person.isFollowing ? (
                            <>
                              <UserCheck
                                size={14}
                                style={{ marginRight: 4, verticalAlign: 'middle' }}
                              />
                              Takiptesin
                            </>
                          ) : person.requestPending ? (
                            <>İstek Gönderildi</>
                          ) : (
                            <>
                              <UserPlus
                                size={14}
                                style={{ marginRight: 4, verticalAlign: 'middle' }}
                              />
                              Takip Et
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Keşfedilebilir Topluluklar (arama eşleşmesi varsa) */}
              {filteredCommunities.length > 0 && (
                <section className="reka-explore-section">
                  <div className="reka-explore-section-head">
                    <Megaphone size={15} />
                    <h2>Keşfedilebilir Topluluklar ({filteredCommunities.length})</h2>
                  </div>
                  <div className="reka-explore-communities-row">
                    {filteredCommunities.map((comm) => (
                      <div key={comm.conversation_id} className="reka-explore-community-card">
                        <div className="reka-explore-community-top">
                          <RekaAvatar
                            src={comm.founder.resolvedAvatarUrl}
                            displayName={comm.founder.display_name}
                            username={comm.founder.username}
                            size={36}
                          />
                          <div className="reka-explore-community-meta">
                            <strong>{comm.title}</strong>
                            <span className="reka-inline-name-with-tick">
                              @{comm.founder.username}
                              <CreatorTickBadge
                                username={comm.founder.username}
                                accountType={comm.founder.account_type}
                                size={12}
                              />
                            </span>
                          </div>
                        </div>
                        {comm.description && (
                          <p className="reka-explore-community-desc">{comm.description}</p>
                        )}
                        <div className="reka-explore-community-foot">
                          <span className="reka-explore-community-count">
                            <Users size={12} /> {comm.member_count}/{comm.max_members}
                          </span>
                          <button
                            type="button"
                            className={`chip-btn ${comm.is_member ? '' : 'chip-btn--active'}`}
                            disabled={joiningCommunityId === comm.conversation_id}
                            onClick={() => void handleJoinDiscoverCommunity(comm)}
                          >
                            {joiningCommunityId === comm.conversation_id
                              ? '...'
                              : comm.is_member
                                ? 'Aç'
                                : 'Katıl'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 3) Açıklama & Hashtag Eşleşen Gönderiler ve Kısa Videolar */}
              <section className="reka-explore-section">
                <div className="reka-explore-section-head">
                  <Film size={15} />
                  <h2>İlgili gönderiler ve Reks ({posts.length})</h2>
                </div>

                {visiblePosts.length === 0 ? (
                  <div className="empty-state-card" style={{ margin: 0 }}>
                    <div className="empty-state-icon">
                      <Compass size={22} aria-hidden="true" />
                    </div>
                    <p className="auth-subtitle">
                      “{query.trim()}” ile eşleşen gönderi veya Reks bulunamadı.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="media-grid-3">
                      {visiblePosts.map((post) => {
                        const cover = post.media[0];
                        const isVideo = cover?.media_type === 'video';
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
                            aria-label={post.caption || 'Gönderiyi aç'}
                          >
                            {isVideo ? (
                              reksCoverUrl ? (
                                <img src={reksCoverUrl} alt="" loading="lazy" />
                              ) : (
                                <video
                                  src={`${cover.publicUrl}#t=3`}
                                  muted
                                  playsInline
                                  preload="metadata"
                                />
                              )
                            ) : cover ? (
                              <img src={cover.publicUrl} alt="" loading="lazy" />
                            ) : (
                              <div className="reka-hashtag-text-tile">
                                <span>{post.caption.slice(0, 64)}</span>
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
                              <span className="media-grid-badge" aria-hidden="true">
                                <Layers size={14} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    {hasMorePosts && (
                      <div ref={loadMoreRef} className="reka-infinite-sentinel">
                        Daha fazla sonuç yükleniyor...
                      </div>
                    )}
                  </>
                )}
              </section>
            </>
          )
        ) : (
          /* KEŞFET MODU: 4 Hashtag Bölümü + Hesaplar + Son Paylaşımlar */
          <>
            {/* 1) Şu anda popüler (kompakt görünüm) */}
            {!loading && sections.trending.length > 0 && (
              <section className="reka-explore-section reka-explore-section--compact">
                <div className="reka-explore-section-head reka-explore-section-head--compact">
                  <Flame size={13} />
                  <h2>Şu anda popüler</h2>
                </div>
                <div className="reka-explore-pill-row reka-explore-pill-row--compact">
                  {sections.trending.slice(0, 8).map((tag) => (
                    <button
                      key={`tr-${tag.normalizedName}`}
                      type="button"
                      className="reka-explore-hash-pill reka-explore-hash-pill--compact"
                      onClick={() => openHashtag(tag.normalizedName)}
                    >
                      <span className="reka-explore-hash-pill-name">#{tag.name}</span>
                      <span className="reka-explore-hash-pill-count">{tag.usageCount}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* 2) Sana önerilen hashtag'ler */}
            {!loading && sections.recommended.length > 0 && (
              <section className="reka-explore-section">
                <div className="reka-explore-section-head">
                  <Sparkles size={15} />
                  <h2>Sana önerilen hashtag’ler</h2>
                </div>
                <div className="reka-explore-tag-list">
                  {sections.recommended.slice(0, 4).map((tag) => renderHashtagRow(tag))}
                </div>
              </section>
            )}

            {/* 3) Son aradığın hashtag'ler */}
            {!loading && sections.recentSearches.length > 0 && (
              <section className="reka-explore-section">
                <div className="reka-explore-section-head reka-explore-section-head--between">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={15} />
                    <h2>Son aradığın hashtag’ler</h2>
                  </div>
                  <button
                    type="button"
                    className="reka-explore-clear-btn"
                    onClick={handleClearRecent}
                  >
                    <Trash2 size={13} />
                    <span>Temizle</span>
                  </button>
                </div>
                <div className="reka-explore-pill-row">
                  {sections.recentSearches.map((tag) => (
                    <button
                      key={`rec-${tag}`}
                      type="button"
                      className="reka-explore-hash-pill reka-explore-hash-pill--recent"
                      onClick={() => openHashtag(tag)}
                    >
                      <span className="reka-explore-hash-pill-name">#{tag}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Keşfedilebilir Topluluklar */}
            {!loading && publicCommunities.length > 0 && (
              <section className="reka-explore-section">
                <div className="reka-explore-section-head">
                  <Megaphone size={15} />
                  <h2>Keşfedilebilir Topluluklar</h2>
                </div>
                <div className="reka-explore-communities-row">
                  {publicCommunities.map((comm) => (
                    <div key={comm.conversation_id} className="reka-explore-community-card">
                      <div className="reka-explore-community-top">
                        <RekaAvatar
                          src={comm.founder.resolvedAvatarUrl}
                          displayName={comm.founder.display_name}
                          username={comm.founder.username}
                          size={36}
                        />
                        <div className="reka-explore-community-meta">
                          <strong>{comm.title}</strong>
                          <span className="reka-inline-name-with-tick">
                            @{comm.founder.username}
                            <CreatorTickBadge
                              username={comm.founder.username}
                              accountType={comm.founder.account_type}
                              size={12}
                            />
                          </span>
                        </div>
                      </div>
                      {comm.description && (
                        <p className="reka-explore-community-desc">{comm.description}</p>
                      )}
                      <div className="reka-explore-community-foot">
                        <span className="reka-explore-community-count">
                          <Users size={12} /> {comm.member_count}/{comm.max_members}
                        </span>
                        <button
                          type="button"
                          className={`chip-btn ${comm.is_member ? '' : 'chip-btn--active'}`}
                          disabled={joiningCommunityId === comm.conversation_id}
                          onClick={() => void handleJoinDiscoverCommunity(comm)}
                        >
                          {joiningCommunityId === comm.conversation_id
                            ? '...'
                            : comm.is_member
                              ? 'Aç'
                              : 'Katıl'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Keşfedilecek Hesaplar */}
            <section className="reka-explore-section">
              <div className="reka-explore-section-head">
                <h2>Keşfedilecek hesaplar</h2>
              </div>

              {loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
                  <Loader2 size={22} className="spin" color="#5F6D78" />
                </div>
              ) : users.length === 0 ? (
                <p className="auth-subtitle" style={{ padding: '6px 4px', fontSize: '0.88rem' }}>
                  Henüz keşfedilecek başka hesap yok.
                </p>
              ) : (
                <div className="sheet-menu-list">
                  {users.map((person) => (
                    <div
                      key={person.id}
                      className="sheet-menu-item"
                      style={{ justifyContent: 'space-between', cursor: 'default' }}
                    >
                      <button
                        type="button"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          cursor: 'pointer',
                          textAlign: 'left',
                          minWidth: 0,
                          flex: 1,
                        }}
                        onClick={() => navigate(`/u/${person.username}`)}
                      >
                        <RekaAvatar
                          src={person.resolvedAvatarUrl}
                          displayName={person.display_name}
                          username={person.username}
                          size={40}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                            @{person.username}
                          </div>
                          <div
                            style={{
                              fontSize: '0.78rem',
                              color: '#7D8D99',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {person.display_name}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`chip-btn ${
                          person.isFollowing || person.requestPending ? '' : 'chip-btn--active'
                        }`}
                        onClick={() => void handleToggleFollowUser(person)}
                        disabled={busyUserId === person.id}
                      >
                        {person.isFollowing ? (
                          <>
                            <UserCheck
                              size={14}
                              style={{ marginRight: 4, verticalAlign: 'middle' }}
                            />
                            Takiptesin
                          </>
                        ) : person.requestPending ? (
                          <>İstek Gönderildi</>
                        ) : (
                          <>
                            <UserPlus
                              size={14}
                              style={{ marginRight: 4, verticalAlign: 'middle' }}
                            />
                            Takip Et
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Son Paylaşımlar (Sonsuz Kaydırmalı Izgara) */}
            <section className="reka-explore-section">
              <div className="reka-explore-section-head">
                <h2>Son paylaşımlar</h2>
              </div>

              {!loading && visiblePosts.length === 0 ? (
                <div className="empty-state-card" style={{ margin: 0 }}>
                  <div className="empty-state-icon">
                    <Compass size={24} aria-hidden="true" />
                  </div>
                  <p className="auth-subtitle">Henüz keşfedilebilir gönderi yok.</p>
                </div>
              ) : (
                <>
                  <div className="media-grid-3">
                    {visiblePosts.map((post) => {
                      const cover = post.media[0];
                      const isVideo = cover?.media_type === 'video';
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
                          aria-label={post.caption || 'Gönderiyi aç'}
                        >
                          {isVideo ? (
                            reksCoverUrl ? (
                              <img src={reksCoverUrl} alt="" loading="lazy" />
                            ) : (
                              <video
                                src={`${cover.publicUrl}#t=3`}
                                muted
                                playsInline
                                preload="metadata"
                              />
                            )
                          ) : cover ? (
                            <img src={cover.publicUrl} alt="" loading="lazy" />
                          ) : (
                            <div className="reka-hashtag-text-tile">
                              <span>{post.caption.slice(0, 64)}</span>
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
                            <span className="media-grid-badge" aria-hidden="true">
                              <Layers size={14} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {hasMorePosts && (
                    <div ref={loadMoreRef} className="reka-infinite-sentinel">
                      Daha fazla paylaşım yükleniyor...
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>

      <BottomSheet
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title="Gönderi"
      >
        {selectedPost && (
          <PostCard
            post={selectedPost}
            onOpenComments={(p) => setCommentsPost(p)}
            onPostUpdated={(updated) => {
              setPosts((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              );
              setSelectedPost(updated);
            }}
            onPostDeleted={(postId) => {
              setPosts((prev) => prev.filter((p) => p.id !== postId));
              setSelectedPost(null);
            }}
          />
        )}
      </BottomSheet>

      <CommentsSheet
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
        onCommentCountChange={(postId, delta) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === postId
                ? { ...p, commentsCount: Math.max(0, p.commentsCount + delta) }
                : p
            )
          );
        }}
      />
    </MainLayout>
  );
}
