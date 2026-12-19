import {
  ChevronDown,
  Heart,
  ListMusic,
  Loader2,
  LogOut,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useMessaging } from '../../context/MessagingContext';
import { useSharedListening } from '../../context/SharedListeningContext';
import { getChatThemeSurface, getChatThemeSurfaceCssVars } from '../../services/chatThemeSurfaces';
import { formatMusicTimeMs, searchAllMusic } from '../../services/musicProvider';
import type { MusicTrack } from '../../types/sharedListening';
import {
  addTrackToMusicPlaylist,
  shareTrackToDirectChat,
} from '../../services/sharedListeningService';
import { MAX_PLAYLIST_TRACKS, SHARED_SYNC_STATUS_LABELS } from '../../types/sharedListening';
import { resolveAvatarUrl } from '../../utils/socialUtils';
import { RekaAvatar } from '../social/RekaAvatar';

export function SharedFullPlayerModal() {
  const { user, profile } = useAuth();
  const { activeCall } = useMessaging();
  const {
    fullPlayerOpen,
    setFullPlayerOpen,
    session,
    currentTrack,
    queue,
    peerInfo,
    syncStatus,
    isPlaying,
    positionMs,
    durationMs,
    streamIsFullLength,
    streamSourceLabel,
    musicVolume,
    autoDuckInCall,
    setMusicVolume,
    setAutoDuckInCall,
    likedTracks,
    myPlaylists,
    refreshLibraryAndPlaylists,
    toggleLike,
    togglePlayPause,
    changeTrack,
    addToQueue,
    seekToMs,
    skipNext,
    skipPrev,
    jumpToQueueIndex,
    removeFromQueue,
    leaveSharedSession,
    activeChatThemeId,
  } = useSharedListening();

  const [queueOpen, setQueueOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MusicTrack[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [changingTrackId, setChangingTrackId] = useState<string | null>(null);
  const [playlistPickerOpen, setPlaylistPickerOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!fullPlayerOpen || !searchOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      void searchAllMusic(searchQuery, { limit: 14 })
        .then((bundle) => {
          if (active) setSearchResults(bundle.tracks);
        })
        .finally(() => {
          if (active) setSearchLoading(false);
        });
    }, searchQuery.trim() ? 280 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [fullPlayerOpen, searchOpen, searchQuery]);

  if (!fullPlayerOpen || !currentTrack || !user) return null;

  const surface = activeChatThemeId ? getChatThemeSurface(activeChatThemeId) : null;
  const themeVars = activeChatThemeId ? getChatThemeSurfaceCssVars(activeChatThemeId) : undefined;
  const isLiked = likedTracks.some((t) => t.id === currentTrack.id);
  const myAvatarUrl = profile
    ? resolveAvatarUrl({ avatar_path: profile.avatar_path, avatar_url: profile.avatar_url })
    : null;
  const inActiveCall = Boolean(activeCall && !activeCall.isGroup);

  const showFb = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((p) => (p === msg ? null : p)), 2500);
  };

  return (
    <div
      className={`reka-sl-full-overlay ${
        surface?.isDark ? 'reka-sl-full-overlay--dark' : 'reka-sl-full-overlay--light'
      }`}
      style={themeVars}
      role="dialog"
      aria-modal="true"
      aria-label="Reka Beraber Dinle tam ekran oynatıcı"
    >
      {/* Üst Çubuk */}
      <header className="reka-sl-full-header">
        <button
          type="button"
          className="reka-sl-full-icon-btn"
          onClick={() => setFullPlayerOpen(false)}
          aria-label="Küçült"
        >
          <ChevronDown size={24} />
        </button>

        <div className="reka-sl-full-header-mid">
          <span className="reka-sl-full-status-pill">
            <Radio size={11} />
            <span>{session ? SHARED_SYNC_STATUS_LABELS[syncStatus] : 'Müzik Oynatıcı'}</span>
          </span>
          {session && peerInfo && (
            <div className="reka-sl-full-pair-row">
              <div className="reka-sl-pair-avatars">
                <RekaAvatar
                  src={myAvatarUrl}
                  displayName={profile?.display_name || 'Sen'}
                  username={profile?.username || 'sen'}
                  size={22}
                  disablePhotoPreview
                />
                <RekaAvatar
                  src={peerInfo.avatar_url}
                  displayName={peerInfo.display_name}
                  username={peerInfo.username}
                  size={22}
                  disablePhotoPreview
                />
              </div>
              <span>@{peerInfo.username} ile beraber dinliyorsun</span>
            </div>
          )}
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`reka-sl-full-icon-btn ${searchOpen ? 'is-active' : ''}`}
            onClick={() => {
              setQueueOpen(false);
              setSearchOpen((v) => !v);
            }}
            aria-label="Şarkı ara ve değiştir"
            title="Şarkı Ara / Değiştir"
          >
            <Search size={19} />
          </button>
          <button
            type="button"
            className={`reka-sl-full-icon-btn ${queueOpen ? 'is-active' : ''}`}
            onClick={() => {
              setSearchOpen(false);
              setQueueOpen((v) => !v);
            }}
            aria-label="Ortak sıra"
            title="Ortak Sıra"
          >
            <ListMusic size={20} />
          </button>
        </div>
      </header>

      {feedback && <div className="reka-sl-notice">{feedback}</div>}

      <div className="reka-sl-full-body">
        {/* Büyük Albüm Kapağı */}
        <div className="reka-sl-full-art-wrap">
          {currentTrack.coverUrl ? (
            <img src={currentTrack.coverUrl} alt={currentTrack.title} className="reka-sl-full-art" />
          ) : (
            <div className="reka-sl-full-art reka-sl-track-cover--empty">
              <Music2 size={54} />
            </div>
          )}
        </div>

        {/* Şarkı Başlığı, Sanatçı & Beğeni */}
        <div className="reka-sl-full-meta-row">
          <div className="reka-sl-full-meta-text">
            <h2>{currentTrack.title}</h2>
            <p>{currentTrack.artist}</p>
            <span className={`reka-sl-source-badge ${streamIsFullLength ? 'is-full' : ''}`}>
              {streamSourceLabel}
            </span>
          </div>
          <button
            type="button"
            className={`reka-sl-full-like-btn ${isLiked ? 'is-liked' : ''}`}
            onClick={() => void toggleLike(currentTrack)}
            aria-label="Beğen"
          >
            <Heart size={22} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* İlerleme Çubuğu (İki tarafta eşit seek kontrolü!) */}
        <div className="reka-sl-seek-wrap">
          <input
            type="range"
            className="reka-sl-seek-slider"
            min={0}
            max={Math.max(1000, durationMs)}
            value={Math.min(positionMs, Math.max(1000, durationMs))}
            onChange={(e) => void seekToMs(Number(e.target.value))}
            aria-label="Şarkı konumu"
          />
          <div className="reka-sl-seek-times">
            <span>{formatMusicTimeMs(positionMs)}</span>
            <span>{formatMusicTimeMs(durationMs)}</span>
          </div>
        </div>

        {/* Ana Oynatma Kontrolleri */}
        <div className="reka-sl-controls-row">
          <button
            type="button"
            className="reka-sl-ctrl-btn"
            onClick={() => void skipPrev()}
            disabled={!session || queue.length <= 1}
            aria-label="Önceki şarkı"
          >
            <SkipBack size={26} fill="currentColor" />
          </button>
          <button
            type="button"
            className="reka-sl-ctrl-play"
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? 'Duraklat' : 'Oynat'}
          >
            {isPlaying ? (
              <Pause size={30} fill="currentColor" />
            ) : (
              <Play size={30} fill="currentColor" style={{ marginLeft: 3 }} />
            )}
          </button>
          <button
            type="button"
            className="reka-sl-ctrl-btn"
            onClick={() => void skipNext()}
            disabled={!session || queue.length <= 1}
            aria-label="Sonraki şarkı"
          >
            <SkipForward size={26} fill="currentColor" />
          </button>
        </div>

        {/* Bağımsız Müzik Ses Seviyesi (Arama sesinden bağımsız!) */}
        <div className="reka-sl-volume-card">
          <div className="reka-sl-volume-row">
            <button
              type="button"
              className="reka-sl-icon-mini"
              onClick={() => setMusicVolume(musicVolume > 0 ? 0 : 0.72)}
              aria-label="Müzik sesini aç/kapat"
            >
              {musicVolume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(musicVolume * 100)}
              onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
              className="reka-sl-vol-slider"
              aria-label="Müzik ses seviyesi"
            />
            <span className="reka-sl-vol-pct">%{Math.round(musicVolume * 100)}</span>
          </div>
          {inActiveCall && (
            <label className="reka-sl-duck-toggle">
              <input
                type="checkbox"
                checked={autoDuckInCall}
                onChange={(e) => setAutoDuckInCall(e.target.checked)}
              />
              <span>Aramada konuşurken müziği nazikçe azalt</span>
            </label>
          )}
        </div>

        {/* Alt Hızlı Eylemler */}
        <div className="reka-sl-bottom-actions">
          <button
            type="button"
            className={`reka-sl-bottom-chip ${searchOpen ? 'is-active' : ''}`}
            onClick={() => {
              setQueueOpen(false);
              setSearchOpen((v) => !v);
            }}
          >
            <Search size={15} />
            <span>Şarkı Değiştir</span>
          </button>
          <button
            type="button"
            className="reka-sl-bottom-chip"
            onClick={() => {
              setSearchOpen(false);
              setQueueOpen((v) => !v);
            }}
          >
            <ListMusic size={15} />
            <span>Ortak Sıra ({queue.length})</span>
          </button>
          <button
            type="button"
            className="reka-sl-bottom-chip"
            onClick={() => setPlaylistPickerOpen(true)}
          >
            <Plus size={15} />
            <span>Listeye Ekle</span>
          </button>
          {session && (
            <button
              type="button"
              className="reka-sl-bottom-chip"
              onClick={() => {
                void shareTrackToDirectChat({
                  conversationId: session.conversation_id,
                  senderId: user.id,
                  track: currentTrack,
                })
                  .then(() => showFb('Şarkı sohbette paylaşıldı!'))
                  .catch(() => showFb('Paylaşılamadı.'));
              }}
            >
              <Send size={15} />
              <span>Sohbette Paylaş</span>
            </button>
          )}
        </div>

        {/* Beraber Dinlemeyi Bitir (diğer kullanıcı dinlemeye devam edebilir) */}
        <button
          type="button"
          className="reka-sl-leave-btn"
          onClick={() => void leaveSharedSession()}
        >
          <LogOut size={16} />
          <span>{session ? 'Beraber Dinlemeyi Bitir' : 'Oynatıcıyı Kapat'}</span>
        </button>

        {/* Ortak Sıra Çekmecesi */}
        {queueOpen && (
          <div className="reka-sl-full-queue-box">
            <div className="reka-sl-pl-form-head">
              <strong>Ortak Dinleme Sırası ({queue.length})</strong>
              <button
                type="button"
                className="reka-sl-icon-mini"
                onClick={() => setQueueOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            {queue.length === 0 ? (
              <p className="reka-empty-muted">Sırada başka şarkı yok.</p>
            ) : (
              <div className="reka-sl-track-list">
                {queue.map((qItem, idx) => {
                  const isCurr = idx === (session?.current_track_index || 0);
                  const canDel = qItem.added_by === user.id && !isCurr;
                  return (
                    <div
                      key={qItem.id}
                      className={`reka-sl-queue-row ${isCurr ? 'is-current' : ''}`}
                      onClick={() => void jumpToQueueIndex(idx)}
                      role="button"
                      tabIndex={0}
                    >
                      {qItem.track.coverUrl ? (
                        <img src={qItem.track.coverUrl} alt="" className="reka-sl-track-cover" />
                      ) : (
                        <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                          <Music2 size={15} />
                        </div>
                      )}
                      <div className="reka-sl-track-meta">
                        <strong>
                          {isCurr ? '▶ ' : `${idx + 1}. `}
                          {qItem.track.title}
                        </strong>
                        <span>
                          {qItem.track.artist} · @{qItem.added_by_username}
                        </span>
                      </div>
                      <div className="reka-sl-track-quick" onClick={(e) => e.stopPropagation()}>
                        <RekaAvatar
                          src={qItem.added_by_avatar}
                          displayName={qItem.added_by_username}
                          username={qItem.added_by_username}
                          size={22}
                          disablePhotoPreview
                        />
                        {canDel && (
                          <button
                            type="button"
                            className="reka-sl-icon-mini reka-sl-icon-mini--danger"
                            onClick={() => void removeFromQueue(qItem.id)}
                            aria-label="Sıradan sil"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Oynatıcı İçi Tam Görünür Şarkı Ara & Değiştir Penceresi */}
      {searchOpen && (
        <div
          className="reka-sl-action-overlay reka-sl-search-overlay"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="reka-sl-search-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-sl-pl-form-head">
              <strong>Şarkı Ara &amp; Değiştir</strong>
              <button
                type="button"
                className="reka-sl-icon-mini"
                onClick={() => setSearchOpen(false)}
                aria-label="Aramayı kapat"
              >
                <X size={16} />
              </button>
            </div>

            <div className="reka-sl-search-box">
              <Search size={16} />
              <input
                type="search"
                autoFocus
                placeholder="Şarkı, sanatçı veya albüm ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="reka-sl-icon-mini"
                  onClick={() => setSearchQuery('')}
                  aria-label="Temizle"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="reka-sl-full-search-list">
              {searchLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
                  <Loader2 size={22} className="spin" />
                </div>
              ) : searchResults.length === 0 ? (
                <div className="reka-sl-empty" style={{ padding: '20px 10px' }}>
                  {searchQuery.trim() ? 'Sonuç bulunamadı.' : 'Öne çıkan parçalar yükleniyor...'}
                </div>
              ) : (
                searchResults.map((tr) => {
                  const busyThis = changingTrackId === tr.id;
                  const triggerSwitch = () => {
                    if (changingTrackId) return;
                    setChangingTrackId(tr.id);
                    void changeTrack(tr)
                      .then(() => {
                        setSearchOpen(false);
                        showFb(`"${tr.title}" çalınıyor!`);
                      })
                      .catch((err) => {
                        showFb(
                          err instanceof Error && err.message
                            ? err.message
                            : 'Şarkı değiştirilemedi.'
                        );
                      })
                      .finally(() => setChangingTrackId(null));
                  };
                  return (
                    <div
                      key={`fs-${tr.provider}-${tr.id}`}
                      className="reka-sl-track-row"
                      role="button"
                      tabIndex={0}
                      onClick={triggerSwitch}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          triggerSwitch();
                        }
                      }}
                    >
                      {tr.coverUrl ? (
                        <img src={tr.coverUrl} alt="" className="reka-sl-track-cover" loading="lazy" />
                      ) : (
                        <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                          <Music2 size={16} />
                        </div>
                      )}
                      <div className="reka-sl-track-meta">
                        <strong>{tr.title}</strong>
                        <span>{tr.artist}</span>
                        <div className="reka-sl-track-sub">
                          <span>{formatMusicTimeMs(tr.durationMs)}</span>
                          <span className={`reka-sl-source-badge ${tr.isFullLength ? 'is-full' : ''}`}>
                            {tr.isFullLength ? 'Tam Parça' : 'Ön İzleme'}
                          </span>
                        </div>
                      </div>
                      <div className="reka-sl-track-quick" onClick={(e) => e.stopPropagation()}>
                        {session && (
                          <button
                            type="button"
                            className="reka-sl-icon-mini"
                            onClick={() => {
                              void addToQueue(tr)
                                .then(() => showFb(`"${tr.title}" sıraya eklendi.`))
                                .catch(() => showFb('Sıraya eklenemedi.'));
                            }}
                            aria-label="Sıraya ekle"
                            title="Sıraya Ekle"
                          >
                            <Plus size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="reka-sl-together-mini-btn"
                          disabled={Boolean(changingTrackId)}
                          onClick={triggerSwitch}
                        >
                          {busyThis ? (
                            <Loader2 size={13} className="spin" />
                          ) : (
                            <Play size={13} fill="currentColor" />
                          )}
                          <span>Değiştir</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Çalma Listesine Ekle Seçici */}
      {playlistPickerOpen && (
        <div className="reka-sl-action-overlay" onClick={() => setPlaylistPickerOpen(false)}>
          <div className="reka-sl-action-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-sl-pl-form-head">
              <strong>Çalma Listesine Ekle</strong>
              <button
                type="button"
                className="reka-sl-icon-mini"
                onClick={() => setPlaylistPickerOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            {myPlaylists.length === 0 ? (
              <p className="reka-empty-muted">
                Henüz çalma listen yok. Beraber Dinle panelindeki “Listelerim” sekmesinden oluşturabilirsin.
              </p>
            ) : (
              myPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  className="reka-sl-action-btn"
                  disabled={pl.items.length >= MAX_PLAYLIST_TRACKS}
                  onClick={() => {
                    setPlaylistPickerOpen(false);
                    void addTrackToMusicPlaylist(pl.id, user.id, currentTrack)
                      .then(() => refreshLibraryAndPlaylists())
                      .then(() => showFb(`"${currentTrack.title}" → ${pl.title} listesine eklendi.`))
                      .catch((e) => showFb(e instanceof Error ? e.message : 'Eklenemedi.'));
                  }}
                >
                  <ListMusic size={15} />
                  <span>
                    {pl.title} ({pl.items.length}/{MAX_PLAYLIST_TRACKS})
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
