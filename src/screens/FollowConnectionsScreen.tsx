import {
  ArrowLeft,
  ArrowUpDown,
  Loader2,
  Search,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/social/BottomSheet';
import { MainLayout } from '../components/social/MainLayout';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import {
  cancelFollowRequest,
  fetchProfileConnections,
  fetchProfileWithStats,
  followOrRequestUser,
  removeFollower,
  unfollowUser,
} from '../services/socialService';
import { createOrGetDirectConversation } from '../services/messagingService';
import type { FollowConnectionUser, ProfileWithStats } from '../types/social';

type ConnectionTab = 'followers' | 'following';
type SortMode = 'default' | 'newest' | 'oldest';

export function FollowConnectionsScreen() {
  const { username: routeUsername, tab: routeTab } = useParams<{
    username?: string;
    tab?: string;
  }>();
  const { user, profile: myProfile } = useAuth();
  const navigate = useNavigate();

  const initialTab: ConnectionTab =
    routeTab === 'following' ? 'following' : 'followers';
  const [activeTab, setActiveTab] = useState<ConnectionTab>(initialTab);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [searchQuery, setSearchQuery] = useState('');

  const [targetProfile, setTargetProfile] = useState<ProfileWithStats | null>(null);
  const [followers, setFollowers] = useState<FollowConnectionUser[]>([]);
  const [following, setFollowing] = useState<FollowConnectionUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    kind: 'unfollow' | 'cancel_request' | 'remove_follower';
    target: FollowConnectionUser;
  } | null>(null);

  const isOwnProfile =
    !routeUsername ||
    routeUsername.toLowerCase() === myProfile?.username?.toLowerCase();
  const isViewingOwnProfile =
    isOwnProfile || (Boolean(user) && targetProfile?.id === user?.id);

  useEffect(() => {
    setActiveTab(routeTab === 'following' ? 'following' : 'followers');
  }, [routeTab]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const target = await fetchProfileWithStats({
        username: isOwnProfile ? undefined : routeUsername,
        userId: isOwnProfile ? user.id : undefined,
        viewerId: user.id,
      });

      if (!target) {
        setTargetProfile(null);
        setError('Kullanıcı bulunamadı.');
        setLoading(false);
        return;
      }

      setTargetProfile(target);

      const [followersList, followingList] = await Promise.all([
        fetchProfileConnections(target.id, 'followers', user.id),
        fetchProfileConnections(target.id, 'following', user.id),
      ]);

      setFollowers(followersList);
      setFollowing(followingList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Takip bilgileri yüklenemedi.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, isOwnProfile, routeUsername]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updatePersonAcrossLists = (
    targetId: string,
    updater: (u: FollowConnectionUser) => FollowConnectionUser
  ) => {
    setFollowers((prev) => prev.map((u) => (u.id === targetId ? updater(u) : u)));
    setFollowing((prev) => prev.map((u) => (u.id === targetId ? updater(u) : u)));
  };

  const handleFollowAction = async (person: FollowConnectionUser) => {
    if (!user || busyId) return;
    setBusyId(person.id);
    setError(null);
    try {
      const result = await followOrRequestUser(user.id, person.id, person.is_private);
      if (result === 'requested') {
        updatePersonAcrossLists(person.id, (u) => ({
          ...u,
          iFollow: false,
          requestPending: true,
        }));
      } else {
        updatePersonAcrossLists(person.id, (u) => ({
          ...u,
          iFollow: true,
          requestPending: false,
        }));
        if (isViewingOwnProfile) {
          setFollowing((prev) =>
            prev.some((u) => u.id === person.id)
              ? prev
              : [
                  {
                    ...person,
                    iFollow: true,
                    requestPending: false,
                    followedAt: new Date().toISOString(),
                  },
                  ...prev,
                ]
          );
          setTargetProfile((prev) =>
            prev ? { ...prev, followingCount: prev.followingCount + 1 } : null
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Takip işlemi başarısız oldu.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmModalAction = async () => {
    if (!user || !confirmModal || busyId) return;
    const { kind, target } = confirmModal;
    setBusyId(target.id);
    setError(null);

    try {
      if (kind === 'unfollow') {
        await unfollowUser(user.id, target.id);
        updatePersonAcrossLists(target.id, (u) => ({
          ...u,
          iFollow: false,
          requestPending: false,
        }));
        if (isViewingOwnProfile) {
          setFollowing((prev) => prev.filter((u) => u.id !== target.id));
          setTargetProfile((prev) =>
            prev
              ? { ...prev, followingCount: Math.max(0, prev.followingCount - 1) }
              : null
          );
        }
      } else if (kind === 'cancel_request') {
        await cancelFollowRequest(user.id, target.id);
        updatePersonAcrossLists(target.id, (u) => ({
          ...u,
          requestPending: false,
        }));
      } else if (kind === 'remove_follower') {
        await removeFollower(user.id, target.id);
        setFollowers((prev) => prev.filter((u) => u.id !== target.id));
        updatePersonAcrossLists(target.id, (u) => ({
          ...u,
          followsMe: false,
        }));
        setTargetProfile((prev) =>
          prev
            ? { ...prev, followersCount: Math.max(0, prev.followersCount - 1) }
            : null
        );
      }
      setConfirmModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const currentList = activeTab === 'followers' ? followers : following;

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    let list = currentList;
    if (q) {
      list = list.filter(
        (u) =>
          u.username.toLowerCase().includes(q) ||
          u.display_name.toLowerCase().includes(q)
      );
    }
    if (sortMode === 'newest') {
      return [...list].sort((a, b) => b.followedAt.localeCompare(a.followedAt));
    }
    if (sortMode === 'oldest') {
      return [...list].sort((a, b) => a.followedAt.localeCompare(b.followedAt));
    }
    return list;
  }, [currentList, searchQuery, sortMode]);

  const sortLabel =
    sortMode === 'newest'
      ? 'En yeni'
      : sortMode === 'oldest'
        ? 'En eski'
        : 'Varsayılan';

  const renderActionButton = (person: FollowConnectionUser) => {
    if (person.isSelf) {
      return <span className="badge-pill">Sen</span>;
    }

    const isRowBusy = busyId === person.id;

    // İstek gönderilmiş ve bekliyorsa -> her iki profil görünümünde "İstek Gönderildi"
    if (!person.iFollow && person.requestPending) {
      return (
        <button
          type="button"
          className="connection-action-btn connection-action-btn--pending"
          disabled={isRowBusy}
          onClick={() =>
            setConfirmModal({ kind: 'cancel_request', target: person })
          }
        >
          İstek Gönderildi
        </button>
      );
    }

    if (isViewingOwnProfile) {
      // Kendi profilimizde karşılıklı takipleşiyorsak -> "Mesaj Gönder"
      if (person.iFollow && person.followsMe) {
        return (
          <button
            type="button"
            className="connection-action-btn connection-action-btn--soft"
            onClick={async () => {
              try {
                const convId = await createOrGetDirectConversation(person.id);
                navigate(`/messages/${convId}`);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Sohbet başlatılamadı.');
              }
            }}
          >
            Mesaj Gönder
          </button>
        );
      }

      // Kişi bizi takip ediyor ama biz onu takip etmiyorsak -> "Takip Et"
      if (!person.iFollow && person.followsMe) {
        return (
          <button
            type="button"
            className="connection-action-btn connection-action-btn--primary"
            disabled={isRowBusy}
            onClick={() => void handleFollowAction(person)}
          >
            {isRowBusy ? '...' : 'Takip Et'}
          </button>
        );
      }

      // Biz takip ediyoruz ama o bizi takip etmiyor -> "Takiptesin" (altında uyarı metni görünür)
      if (person.iFollow && !person.followsMe) {
        return (
          <button
            type="button"
            className="connection-action-btn connection-action-btn--soft"
            disabled={isRowBusy}
            onClick={() => setConfirmModal({ kind: 'unfollow', target: person })}
          >
            Takiptesin
          </button>
        );
      }

      return (
        <button
          type="button"
          className="connection-action-btn connection-action-btn--primary"
          disabled={isRowBusy}
          onClick={() => void handleFollowAction(person)}
        >
          {isRowBusy ? '...' : 'Takip Et'}
        </button>
      );
    }

    // Başka birinin profiline bakarken takipçi/takip listesinde:
    // Takip ettiklerimizi "Takiptesin", takip etmediklerimizi "Takip Et" olarak görürüz.
    if (person.iFollow) {
      return (
        <button
          type="button"
          className="connection-action-btn connection-action-btn--soft"
          disabled={isRowBusy}
          onClick={() => setConfirmModal({ kind: 'unfollow', target: person })}
        >
          Takiptesin
        </button>
      );
    }

    return (
      <button
        type="button"
        className="connection-action-btn connection-action-btn--primary"
        disabled={isRowBusy}
        onClick={() => void handleFollowAction(person)}
      >
        {isRowBusy ? '...' : 'Takip Et'}
      </button>
    );
  };

  return (
    <MainLayout>
      {/* Üst çubuk: Geri + Kullanıcı adı + Kişi keşfet */}
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() =>
              navigate(isOwnProfile ? '/profile' : `/u/${routeUsername}`)
            }
            aria-label="Profile dön"
          >
            <ArrowLeft size={21} aria-hidden="true" />
          </button>
          <span
            className="top-bar-title-text"
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '1.08rem',
            }}
          >
            {targetProfile?.username || routeUsername || myProfile?.username}
          </span>
        </div>

        <button
          type="button"
          className="icon-action-btn"
          onClick={() => navigate('/explore')}
          aria-label="Yeni kullanıcılar keşfet"
          title="Kullanıcı keşfet"
        >
          <UserPlus size={21} aria-hidden="true" />
        </button>
      </header>

      {/* Üst Sekmeler: X Takipçi | Y Takip */}
      <div className="connections-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'followers'}
          className={`connections-tab ${
            activeTab === 'followers' ? 'connections-tab--active' : ''
          }`}
          onClick={() => setActiveTab('followers')}
        >
          {targetProfile?.followersCount ?? followers.length} Takipçi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'following'}
          className={`connections-tab ${
            activeTab === 'following' ? 'connections-tab--active' : ''
          }`}
          onClick={() => setActiveTab('following')}
        >
          {targetProfile?.followingCount ?? following.length} Takip
        </button>
      </div>

      {/* Arama ve Sıralama Çubuğu */}
      <div className="connections-toolbar">
        <div style={{ position: 'relative' }}>
          <Search
            size={17}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--mecnun-smoke-blue-gray)',
            }}
            aria-hidden="true"
          />
          <input
            type="search"
            className="field-input"
            style={{ minHeight: 42, padding: '8px 12px 8px 36px' }}
            placeholder="Ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Liste içinde ara"
          />
        </div>

        <div className="connections-sort-row">
          <span>Sıralama: {sortLabel}</span>
          <button
            type="button"
            className="icon-action-btn"
            style={{ width: 36, height: 36 }}
            onClick={() => setSortSheetOpen(true)}
            aria-label="Sıralamayı değiştir"
          >
            <ArrowUpDown size={18} aria-hidden="true" />
          </button>
        </div>

        {error && <AlertBanner variant="error">{error}</AlertBanner>}
      </div>

      {/* Liste */}
      {loading ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            padding: '48px 16px',
          }}
        >
          <Loader2 size={26} className="spin" color="#5F6D78" />
          <p className="auth-subtitle">Liste yükleniyor...</p>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon">
            <Users size={26} aria-hidden="true" />
          </div>
          <h2 className="auth-title" style={{ fontSize: '1.1rem' }}>
            {searchQuery.trim()
              ? 'Aramana uygun kişi bulunamadı'
              : activeTab === 'followers'
                ? 'Henüz takipçi yok'
                : 'Henüz takip edilen kimse yok'}
          </h2>
          <p className="auth-subtitle">
            {searchQuery.trim()
              ? 'Farklı bir kullanıcı adı veya isimle tekrar arayabilirsin.'
              : 'Keşfet ekranından yeni hesaplar bulup takip edebilirsin.'}
          </p>
        </div>
      ) : (
        <div className="connections-list">
          {filteredAndSorted.map((person) => {
            const showNotFollowingBack =
              !person.isSelf && person.iFollow && !person.followsMe;

            return (
              <div key={person.id} className="connection-row">
                <button
                  type="button"
                  className="connection-row-user"
                  onClick={() =>
                    navigate(person.isSelf ? '/profile' : `/u/${person.username}`)
                  }
                >
                  <span
                    className={`connection-avatar-ring ${
                      person.hasActiveStory ? 'connection-avatar-ring--story' : ''
                    }`}
                  >
                    <span className="connection-avatar-ring-inner">
                      <RekaAvatar
                        src={person.resolvedAvatarUrl}
                        displayName={person.display_name}
                        username={person.username}
                        size={47}
                      />
                    </span>
                  </span>

                  <div className="connection-user-meta">
                    <span className="connection-username reka-inline-name-with-tick">
                      {person.username}
                      <CreatorTickBadge
                        username={person.username}
                        accountType={person.account_type}
                        size={14}
                      />
                    </span>
                    <span className="connection-displayname">
                      {person.display_name}
                    </span>
                    {showNotFollowingBack && (
                      <span className="connection-not-following-back">
                        Sen takip ediyorsun, o seni takip etmiyor
                      </span>
                    )}
                  </div>
                </button>

                <div className="connection-actions">
                  {renderActionButton(person)}

                  {isViewingOwnProfile && !person.isSelf && (() => {
                    const xActionKind: 'unfollow' | 'cancel_request' | 'remove_follower' =
                      person.iFollow
                        ? 'unfollow'
                        : person.requestPending
                          ? 'cancel_request'
                          : 'remove_follower';
                    const xLabel =
                      xActionKind === 'unfollow'
                        ? 'Takipten çık'
                        : xActionKind === 'cancel_request'
                          ? 'Takip isteğini geri çek'
                          : 'Takipçiyi çıkar';

                    return (
                      <button
                        type="button"
                        className="connection-remove-x"
                        disabled={busyId === person.id}
                        onClick={() =>
                          setConfirmModal({
                            kind: xActionKind,
                            target: person,
                          })
                        }
                        aria-label={`${person.username} — ${xLabel}`}
                        title={xLabel}
                      >
                        <X size={17} aria-hidden="true" />
                      </button>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sıralama alt sayfası */}
      <BottomSheet
        open={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="Sıralama ölçütü"
      >
        <div className="sheet-menu-list">
          {(
            [
              { id: 'default', label: 'Varsayılan' },
              { id: 'newest', label: 'Takip tarihi: En yeni' },
              { id: 'oldest', label: 'Takip tarihi: En eski' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="sheet-menu-item"
              style={
                sortMode === opt.id
                  ? {
                      backgroundColor: 'var(--mecnun-light-glacier)',
                      borderColor: 'var(--mecnun-pale-sky)',
                    }
                  : undefined
              }
              onClick={() => {
                setSortMode(opt.id);
                setSortSheetOpen(false);
              }}
            >
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* Onay alt sayfası (Takipten çık / İsteği geri çek / Takipçiyi çıkar) */}
      <BottomSheet
        open={Boolean(confirmModal)}
        onClose={() => setConfirmModal(null)}
        title={
          confirmModal?.kind === 'remove_follower'
            ? 'Takipçiyi çıkar'
            : confirmModal?.kind === 'cancel_request'
              ? 'Takip isteğini geri çek'
              : 'Takipten çık'
        }
      >
        {confirmModal && (
          <>
            <p className="auth-subtitle">
              {confirmModal.kind === 'remove_follower'
                ? `@${confirmModal.target.username} kişisini takipçilerinden çıkarmak istediğine emin misin?`
                : confirmModal.kind === 'cancel_request'
                  ? `@${confirmModal.target.username} kişisine gönderilen takip isteğini iptal etmek istiyor musun?`
                  : `@${confirmModal.target.username} kişisini takipten çıkmak istiyor musun?`}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Button
                variant="primary"
                style={{ backgroundColor: 'var(--status-error)' }}
                leftIcon={<UserMinus size={17} aria-hidden="true" />}
                onClick={() => void handleConfirmModalAction()}
                loading={busyId === confirmModal.target.id}
              >
                {confirmModal.kind === 'remove_follower'
                  ? 'Takipçiyi çıkar'
                  : confirmModal.kind === 'cancel_request'
                    ? 'İsteği geri çek'
                    : 'Takipten çık'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setConfirmModal(null)}
              >
                Vazgeç
              </Button>
            </div>
          </>
        )}
      </BottomSheet>
    </MainLayout>
  );
}
