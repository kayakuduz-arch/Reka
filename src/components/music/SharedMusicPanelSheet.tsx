import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Disc3,
  Heart,
  ListMusic,
  Loader2,
  Mic,
  Music2,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Share2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useSharedListening } from '../../context/SharedListeningContext';
import { getChatThemeSurface, getChatThemeSurfaceCssVars } from '../../services/chatThemeSurfaces';
import {
  fetchAlbumDetails,
  fetchArtistDetails,
  formatMusicTimeMs,
  searchAllMusic,
} from '../../services/musicProvider';
import {
  addTrackToMusicPlaylist,
  createMusicPlaylist,
  deleteMusicPlaylist,
  fetchPeerSharedPlaylists,
  removeTrackFromMusicPlaylist,
  reorderMusicPlaylistItems,
  sharePlaylistToDirectChat,
  shareTrackToDirectChat,
  updateMusicPlaylistMeta,
  uploadPlaylistCoverImage,
} from '../../services/sharedListeningService';
import {
  MAX_PLAYLIST_TRACKS,
  type MusicAlbum,
  type MusicArtist,
  type MusicPlaylist,
  type MusicTrack,
  type PlaylistShare,
} from '../../types/sharedListening';
import { RekaAvatar } from '../social/RekaAvatar';

type PanelTab = 'search' | 'library' | 'playlists' | 'shared' | 'queue';

export function SharedMusicPanelSheet() {
  const { user } = useAuth();
  const {
    panelTarget,
    closeMusicPanel,
    session,
    queue,
    likedTracks,
    recentTracks,
    myPlaylists,
    refreshLibraryAndPlaylists,
    toggleLike,
    playSoloTrack,
    startSharedTrack,
    startSharedPlaylist,
    addToQueue,
    removeFromQueue,
    jumpToQueueIndex,
    setFullPlayerOpen,
  } = useSharedListening();

  const [tab, setTab] = useState<PanelTab>('search');
  const [query, setQuery] = useState('');
  const [searchTracks, setSearchTracks] = useState<MusicTrack[]>([]);
  const [searchArtists, setSearchArtists] = useState<MusicArtist[]>([]);
  const [searchAlbums, setSearchAlbums] = useState<MusicAlbum[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Sanatçı / Albüm detay görünümü
  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillTracks, setDrillTracks] = useState<MusicTrack[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);

  // Bir şarkıya dokununca açılan eylem menüsü + çalma listesine ekle seçici
  const [actionTrack, setActionTrack] = useState<MusicTrack | null>(null);
  const [addToPlTrack, setAddToPlTrack] = useState<MusicTrack | null>(null);

  // Karşı tarafın paylaştığı çalma listeleri
  const [peerShares, setPeerShares] = useState<PlaylistShare[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<MusicPlaylist | null>(null);

  // Yeni / Düzenlenen çalma listesi formu
  const [plFormMode, setPlFormMode] = useState<'none' | 'create' | 'edit'>('none');
  const [plTitle, setPlTitle] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [plCoverUrl, setPlCoverUrl] = useState<string | null>(null);
  const [plBusy, setPlBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((p) => (p === msg ? null : p)), 2600);
  };

  // Panel açıldığında kütüphane + karşı taraf paylaşımlarını yenile
  useEffect(() => {
    if (!panelTarget || !user?.id) return;
    void refreshLibraryAndPlaylists();
    void fetchPeerSharedPlaylists(panelTarget.conversationId, user.id)
      .then(setPeerShares)
      .catch(() => setPeerShares([]));
  }, [panelTarget, user?.id, refreshLibraryAndPlaylists]);

  // Seçili playlist verisi güncellendiğinde senkron tut
  useEffect(() => {
    if (!selectedPlaylist) return;
    const fresh = myPlaylists.find((p) => p.id === selectedPlaylist.id);
    if (fresh) setSelectedPlaylist(fresh);
  }, [myPlaylists, selectedPlaylist]);

  // Müzik arama (boşken popüler tam parçaları getir)
  useEffect(() => {
    if (!panelTarget || tab !== 'search') return;
    let cancelled = false;
    const delay = query.trim().length >= 2 ? 280 : 0;
    const t = window.setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      void searchAllMusic(query.trim())
        .then((res) => {
          if (cancelled) return;
          setSearchTracks(res.tracks);
          setSearchArtists(res.artists);
          setSearchAlbums(res.albums);
          if (res.error) setSearchError(res.error);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [panelTarget, tab, query]);

  if (!panelTarget || !user) return null;

  const hasTheme = Boolean(panelTarget.chatThemeId);
  const surface = hasTheme ? getChatThemeSurface(panelTarget.chatThemeId) : null;
  const themeVars = hasTheme ? getChatThemeSurfaceCssVars(panelTarget.chatThemeId) : undefined;
  const likedIds = new Set(likedTracks.map((t) => t.id));

  const handleOpenAlbum = async (album: MusicAlbum) => {
    setDrillLoading(true);
    setDrillTitle(`Albüm: ${album.title}`);
    try {
      const res = await fetchAlbumDetails(album);
      setDrillTracks(res?.tracks || []);
    } finally {
      setDrillLoading(false);
    }
  };

  const handleOpenArtist = async (artist: MusicArtist) => {
    setDrillLoading(true);
    setDrillTitle(`Sanatçı: ${artist.name}`);
    try {
      const res = await fetchArtistDetails(artist);
      setDrillTracks(res?.tracks || []);
    } finally {
      setDrillLoading(false);
    }
  };

  const handleStartTogether = async (track: MusicTrack) => {
    setActionTrack(null);
    try {
      await startSharedTrack({
        conversationId: panelTarget.conversationId,
        peer: panelTarget.peer,
        sourceMode: panelTarget.sourceMode,
        track,
        chatThemeId: panelTarget.chatThemeId,
      });
      closeMusicPanel();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Beraber Dinle başlatılamadı.');
    }
  };

  const handleShareTrack = async (track: MusicTrack) => {
    setActionTrack(null);
    try {
      await shareTrackToDirectChat({
        conversationId: panelTarget.conversationId,
        senderId: user.id,
        track,
      });
      showNotice(`"${track.title}" sohbette paylaşıldı.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Paylaşılamadı.');
    }
  };

  const handleCoverUpload = async (file: File) => {
    setPlBusy(true);
    try {
      const url = await uploadPlaylistCoverImage(user.id, file);
      setPlCoverUrl(url);
      showNotice('Kapak görseli yüklendi.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Kapak yüklenemedi.');
    } finally {
      setPlBusy(false);
    }
  };

  const handleSavePlaylistForm = async () => {
    if (!plTitle.trim() || plBusy) return;
    setPlBusy(true);
    try {
      if (plFormMode === 'create') {
        const created = await createMusicPlaylist({
          ownerId: user.id,
          title: plTitle.trim(),
          description: plDesc.trim(),
          coverUrl: plCoverUrl,
          initialTrack: addToPlTrack,
        });
        await refreshLibraryAndPlaylists();
        setSelectedPlaylist(created);
        setAddToPlTrack(null);
        showNotice(`"${created.title}" çalma listesi oluşturuldu.`);
      } else if (plFormMode === 'edit' && selectedPlaylist) {
        await updateMusicPlaylistMeta(selectedPlaylist.id, {
          title: plTitle.trim(),
          description: plDesc.trim(),
          cover_url: plCoverUrl,
        });
        await refreshLibraryAndPlaylists();
        showNotice('Çalma listesi güncellendi.');
      }
      setPlFormMode('none');
      setPlTitle('');
      setPlDesc('');
      setPlCoverUrl(null);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setPlBusy(false);
    }
  };

  const handleMovePlaylistItem = async (pl: MusicPlaylist, index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= pl.items.length) return;
    const ids = pl.items.map((it) => it.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    await reorderMusicPlaylistItems(pl.id, ids);
    await refreshLibraryAndPlaylists();
  };

  const renderTrackRow = (track: MusicTrack, idxKey: string) => {
    const isLiked = likedIds.has(track.id);
    return (
      <div
        key={idxKey}
        className="reka-sl-track-row"
        onClick={() => setActionTrack(track)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setActionTrack(track);
          }
        }}
      >
        {track.coverUrl ? (
          <img src={track.coverUrl} alt="" className="reka-sl-track-cover" loading="lazy" />
        ) : (
          <div className="reka-sl-track-cover reka-sl-track-cover--empty">
            <Music2 size={18} />
          </div>
        )}
        <div className="reka-sl-track-meta">
          <strong>{track.title}</strong>
          <span>
            {track.artist}
            {track.album ? ` · ${track.album}` : ''}
          </span>
          <div className="reka-sl-track-sub">
            <span>{formatMusicTimeMs(track.durationMs)}</span>
            <span className={`reka-sl-source-badge ${track.isFullLength ? 'is-full' : ''}`}>
              {track.isFullLength ? 'Tam Parça' : 'Ön İzleme'}
            </span>
          </div>
        </div>
        <div className="reka-sl-track-quick" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`reka-sl-icon-mini ${isLiked ? 'is-liked' : ''}`}
            onClick={() => void toggleLike(track)}
            aria-label="Beğen"
          >
            <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="reka-sl-together-mini-btn"
            onClick={() => void handleStartTogether(track)}
            title="Beraber Dinle"
          >
            <Play size={13} fill="currentColor" />
            <span>Beraber</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="reka-sl-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Beraber Dinle Müzik Paneli"
      onClick={closeMusicPanel}
    >
      <div
        className={`reka-sl-sheet ${
          hasTheme ? (surface?.isDark ? 'reka-sl-sheet--dark' : 'reka-sl-sheet--light') : ''
        }`}
        style={themeVars}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-sheet-handle" />

        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleCoverUpload(f);
            e.currentTarget.value = '';
          }}
        />

        {/* Başlık */}
        <div className="reka-sl-sheet-header">
          <div className="reka-sl-sheet-title">
            <Radio size={17} />
            <div>
              <h3>Beraber Dinle</h3>
              <span>@{panelTarget.peer.username} ile gerçek zamanlı senkron</span>
            </div>
          </div>
          <div className="reka-sl-sheet-head-actions">
            {panelTarget.sourceMode === 'call' && panelTarget.onOpenVoiceEffects && (
              <button
                type="button"
                className="reka-sl-voicefx-shortcut"
                onClick={() => {
                  const fn = panelTarget.onOpenVoiceEffects;
                  closeMusicPanel();
                  fn?.();
                }}
              >
                <Mic size={13} />
                <span>Ses Efekti</span>
              </button>
            )}
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={closeMusicPanel}
              aria-label="Kapat"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {notice && <div className="reka-sl-notice">{notice}</div>}

        {/* 5 Sekmeli Kompakt Navigasyon (kaydırmasız) */}
        <div className="reka-sl-tabs" role="tablist">
          {(
            [
              { id: 'search', label: 'Ara' },
              { id: 'library', label: 'Son & Beğeni' },
              { id: 'playlists', label: 'Listelerim' },
              { id: 'shared', label: 'Paylaşılan' },
              { id: 'queue', label: `Sıra (${queue.length})` },
            ] as Array<{ id: PanelTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`reka-sl-tab ${tab === t.id ? 'reka-sl-tab--active' : ''}`}
              onClick={() => {
                setTab(t.id);
                setDrillTitle(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Kaydırılabilir İçerik */}
        <div className="reka-sl-sheet-body">
          {/* 1) ŞARKI / SANATÇI / ALBÜM ARAMA */}
          {tab === 'search' && (
            <>
              <div className="reka-tray-search-box" style={{ marginBottom: 10 }}>
                <Search size={16} />
                <input
                  type="search"
                  placeholder="Şarkı, sanatçı veya albüm ara..."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDrillTitle(null);
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="reka-clear-input-btn"
                    onClick={() => setQuery('')}
                    aria-label="Temizle"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {drillTitle ? (
                <div className="reka-sl-section">
                  <button
                    type="button"
                    className="reka-sl-back-inline"
                    onClick={() => setDrillTitle(null)}
                  >
                    <ArrowLeft size={15} />
                    <span>{drillTitle}</span>
                  </button>
                  {drillLoading ? (
                    <div className="reka-sl-center-load">
                      <Loader2 size={20} className="spin" />
                    </div>
                  ) : drillTracks.length === 0 ? (
                    <div className="reka-empty-muted">Parça bulunamadı.</div>
                  ) : (
                    <div className="reka-sl-track-list">
                      {drillTracks.map((tr, i) => renderTrackRow(tr, `drill-${tr.id}-${i}`))}
                    </div>
                  )}
                </div>
              ) : searching ? (
                <div className="reka-sl-center-load">
                  <Loader2 size={22} className="spin" />
                  <span>Şarkılar aranıyor...</span>
                </div>
              ) : (
                <>
                  {searchError && <div className="reka-empty-muted">{searchError}</div>}

                  {/* Sanatçılar */}
                  {searchArtists.length > 0 && (
                    <div className="reka-sl-section">
                      <span className="reka-sl-section-label">Sanatçılar</span>
                      <div className="reka-sl-chip-strip">
                        {searchArtists.map((ar) => (
                          <button
                            key={ar.id}
                            type="button"
                            className="reka-sl-entity-chip"
                            onClick={() => void handleOpenArtist(ar)}
                          >
                            {ar.avatarUrl ? (
                              <img src={ar.avatarUrl} alt="" />
                            ) : (
                              <User size={14} />
                            )}
                            <span>{ar.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Albümler */}
                  {searchAlbums.length > 0 && (
                    <div className="reka-sl-section">
                      <span className="reka-sl-section-label">Albümler</span>
                      <div className="reka-sl-chip-strip">
                        {searchAlbums.map((al) => (
                          <button
                            key={al.id}
                            type="button"
                            className="reka-sl-entity-chip"
                            onClick={() => void handleOpenAlbum(al)}
                          >
                            {al.coverUrl ? (
                              <img src={al.coverUrl} alt="" />
                            ) : (
                              <Disc3 size={14} />
                            )}
                            <span>{al.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Şarkılar */}
                  <div className="reka-sl-section">
                    <span className="reka-sl-section-label">
                      {query.trim() ? 'Şarkılar' : 'Öne Çıkan Tam Parçalar'}
                    </span>
                    {searchTracks.length === 0 ? (
                      <div className="reka-empty-muted">
                        Aramanla eşleşen şarkı bulunamadı.
                      </div>
                    ) : (
                      <div className="reka-sl-track-list">
                        {searchTracks.map((tr, i) => renderTrackRow(tr, `s-${tr.id}-${i}`))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {/* 2) SON DİNLENENLER & BEĞENİLEN ŞARKILAR */}
          {tab === 'library' && (
            <>
              <div className="reka-sl-section">
                <span className="reka-sl-section-label">
                  Beğenilen Şarkılar ({likedTracks.length})
                </span>
                {likedTracks.length === 0 ? (
                  <div className="reka-empty-muted">
                    Beğendiğin şarkılar burada toplanır.
                  </div>
                ) : (
                  <div className="reka-sl-track-list">
                    {likedTracks.map((tr, i) => renderTrackRow(tr, `lk-${tr.id}-${i}`))}
                  </div>
                )}
              </div>

              <div className="reka-sl-section" style={{ marginTop: 14 }}>
                <span className="reka-sl-section-label">
                  Son Dinlenenler ({recentTracks.length})
                </span>
                {recentTracks.length === 0 ? (
                  <div className="reka-empty-muted">Henüz son dinlenen şarkı yok.</div>
                ) : (
                  <div className="reka-sl-track-list">
                    {recentTracks.map((tr, i) => renderTrackRow(tr, `rc-${tr.id}-${i}`))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* 3) ÇALMA LİSTELERİM (Maks 50 şarkı, kapak yükleme, sıralama, paylaşım) */}
          {tab === 'playlists' && (
            <>
              {plFormMode !== 'none' ? (
                <div className="reka-sl-pl-form">
                  <div className="reka-sl-pl-form-head">
                    <strong>
                      {plFormMode === 'create' ? 'Yeni Çalma Listesi' : 'Çalma Listesini Düzenle'}
                    </strong>
                    <button
                      type="button"
                      className="reka-sl-icon-mini"
                      onClick={() => setPlFormMode('none')}
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="reka-sl-pl-cover-row">
                    <button
                      type="button"
                      className="reka-sl-pl-cover-picker"
                      onClick={() => coverInputRef.current?.click()}
                    >
                      {plCoverUrl ? (
                        <img src={plCoverUrl} alt="Kapak" />
                      ) : (
                        <>
                          <Camera size={18} />
                          <span>Kapak</span>
                        </>
                      )}
                    </button>
                    <div className="reka-sl-pl-inputs">
                      <input
                        type="text"
                        className="reka-chat-input"
                        placeholder="Çalma listesi adı..."
                        maxLength={80}
                        value={plTitle}
                        onChange={(e) => setPlTitle(e.target.value)}
                      />
                      <input
                        type="text"
                        className="reka-chat-input"
                        placeholder="Açıklama (isteğe bağlı)..."
                        maxLength={300}
                        value={plDesc}
                        onChange={(e) => setPlDesc(e.target.value)}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className="reka-primary-full-btn"
                    disabled={!plTitle.trim() || plBusy}
                    onClick={() => void handleSavePlaylistForm()}
                  >
                    {plBusy ? 'Kaydediliyor...' : plFormMode === 'create' ? 'Oluştur' : 'Kaydet'}
                  </button>
                </div>
              ) : selectedPlaylist ? (
                <div className="reka-sl-section">
                  <button
                    type="button"
                    className="reka-sl-back-inline"
                    onClick={() => setSelectedPlaylist(null)}
                  >
                    <ArrowLeft size={15} />
                    <span>Çalma Listelerim</span>
                  </button>

                  <div className="reka-sl-pl-detail-hero">
                    {selectedPlaylist.cover_url ? (
                      <img src={selectedPlaylist.cover_url} alt="" className="reka-sl-pl-hero-img" />
                    ) : (
                      <div className="reka-sl-pl-hero-img reka-sl-track-cover--empty">
                        <ListMusic size={24} />
                      </div>
                    )}
                    <div className="reka-sl-pl-hero-meta">
                      <strong>{selectedPlaylist.title}</strong>
                      {selectedPlaylist.description && <p>{selectedPlaylist.description}</p>}
                      <span>
                        {selectedPlaylist.items.length}/{MAX_PLAYLIST_TRACKS} şarkı
                      </span>
                    </div>
                  </div>

                  <div className="reka-sl-pl-actions-row">
                    <button
                      type="button"
                      className="reka-pill-btn reka-pill-btn--primary"
                      disabled={selectedPlaylist.items.length === 0}
                      onClick={() => {
                        void startSharedPlaylist({
                          conversationId: panelTarget.conversationId,
                          peer: panelTarget.peer,
                          sourceMode: panelTarget.sourceMode,
                          playlist: selectedPlaylist,
                          chatThemeId: panelTarget.chatThemeId,
                        }).then(() => closeMusicPanel());
                      }}
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Beraber Dinle</span>
                    </button>
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => {
                        void sharePlaylistToDirectChat({
                          conversationId: panelTarget.conversationId,
                          senderId: user.id,
                          peerUserId: panelTarget.peer.id,
                          playlist: selectedPlaylist,
                        })
                          .then(() => showNotice('Çalma listesi sohbette paylaşıldı!'))
                          .catch((e) =>
                            showNotice(e instanceof Error ? e.message : 'Paylaşılamadı.')
                          );
                      }}
                    >
                      <Share2 size={13} />
                      <span>Paylaş</span>
                    </button>
                    {selectedPlaylist.owner_id === user.id && (
                      <>
                        <button
                          type="button"
                          className="reka-pill-btn"
                          onClick={() => {
                            setPlTitle(selectedPlaylist.title);
                            setPlDesc(selectedPlaylist.description);
                            setPlCoverUrl(selectedPlaylist.cover_url);
                            setPlFormMode('edit');
                          }}
                        >
                          Düzenle
                        </button>
                        <button
                          type="button"
                          className="reka-pill-btn reka-pill-btn--danger"
                          onClick={() => {
                            void deleteMusicPlaylist(selectedPlaylist.id)
                              .then(() => refreshLibraryAndPlaylists())
                              .then(() => {
                                setSelectedPlaylist(null);
                                showNotice('Çalma listesi silindi.');
                              });
                          }}
                        >
                          Sil
                        </button>
                      </>
                    )}
                  </div>

                  <div className="reka-sl-track-list" style={{ marginTop: 10 }}>
                    {selectedPlaylist.items.length === 0 ? (
                      <div className="reka-empty-muted">
                        Ara sekmesinden şarkı seçip bu listeye ekleyebilirsin (maks. {MAX_PLAYLIST_TRACKS}).
                      </div>
                    ) : (
                      selectedPlaylist.items.map((item, idx) => (
                        <div key={item.id} className="reka-sl-track-row">
                          {item.track.coverUrl ? (
                            <img src={item.track.coverUrl} alt="" className="reka-sl-track-cover" />
                          ) : (
                            <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                              <Music2 size={16} />
                            </div>
                          )}
                          <div className="reka-sl-track-meta">
                            <strong>
                              {idx + 1}. {item.track.title}
                            </strong>
                            <span>
                              {item.track.artist} · {formatMusicTimeMs(item.track.durationMs)}
                            </span>
                          </div>
                          {selectedPlaylist.owner_id === user.id && (
                            <div className="reka-sl-track-quick">
                              <button
                                type="button"
                                className="reka-sl-icon-mini"
                                disabled={idx === 0}
                                onClick={() => void handleMovePlaylistItem(selectedPlaylist, idx, -1)}
                                aria-label="Yukarı taşı"
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                type="button"
                                className="reka-sl-icon-mini"
                                disabled={idx === selectedPlaylist.items.length - 1}
                                onClick={() => void handleMovePlaylistItem(selectedPlaylist, idx, 1)}
                                aria-label="Aşağı taşı"
                              >
                                <ArrowDown size={13} />
                              </button>
                              <button
                                type="button"
                                className="reka-sl-icon-mini reka-sl-icon-mini--danger"
                                onClick={() => {
                                  void removeTrackFromMusicPlaylist(item.id)
                                    .then(() => refreshLibraryAndPlaylists())
                                    .then(() => showNotice('Şarkı listeden çıkarıldı.'));
                                }}
                                aria-label="Çıkar"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                <div className="reka-sl-section">
                  <button
                    type="button"
                    className="reka-primary-full-btn"
                    style={{ marginBottom: 10 }}
                    onClick={() => {
                      setPlTitle('');
                      setPlDesc('');
                      setPlCoverUrl(null);
                      setPlFormMode('create');
                    }}
                  >
                    <Plus size={16} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                    Yeni Çalma Listesi Oluştur (Maks. {MAX_PLAYLIST_TRACKS} Şarkı)
                  </button>

                  {myPlaylists.length === 0 ? (
                    <div className="reka-empty-muted">Henüz çalma listen yok.</div>
                  ) : (
                    <div className="reka-sl-pl-list">
                      {myPlaylists.map((pl) => (
                        <div
                          key={pl.id}
                          className="reka-sl-pl-row"
                          onClick={() => setSelectedPlaylist(pl)}
                          role="button"
                          tabIndex={0}
                        >
                          {pl.cover_url ? (
                            <img src={pl.cover_url} alt="" className="reka-sl-track-cover" />
                          ) : (
                            <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                              <ListMusic size={18} />
                            </div>
                          )}
                          <div className="reka-sl-track-meta">
                            <strong>{pl.title}</strong>
                            <span>
                              {pl.items.length}/{MAX_PLAYLIST_TRACKS} şarkı
                              {pl.description ? ` · ${pl.description}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="reka-sl-together-mini-btn"
                            disabled={pl.items.length === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              void startSharedPlaylist({
                                conversationId: panelTarget.conversationId,
                                peer: panelTarget.peer,
                                sourceMode: panelTarget.sourceMode,
                                playlist: pl,
                                chatThemeId: panelTarget.chatThemeId,
                              }).then(() => closeMusicPanel());
                            }}
                          >
                            <Play size={12} fill="currentColor" />
                            <span>Beraber</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* 4) KARŞI TARAFIN PAYLAŞTIĞI ÇALMA LİSTELERİ */}
          {tab === 'shared' && (
            <div className="reka-sl-section">
              <span className="reka-sl-section-label">
                @{panelTarget.peer.username} tarafından paylaşılanlar
              </span>
              {peerShares.length === 0 ? (
                <div className="reka-empty-muted">
                  Karşı taraf henüz bu sohbette bir çalma listesi paylaşmadı.
                </div>
              ) : (
                <div className="reka-sl-pl-list">
                  {peerShares.map((sh) => {
                    const pl = sh.playlist;
                    if (!pl) return null;
                    return (
                      <div key={sh.id} className="reka-sl-pl-row">
                        {pl.cover_url ? (
                          <img src={pl.cover_url} alt="" className="reka-sl-track-cover" />
                        ) : (
                          <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                            <ListMusic size={18} />
                          </div>
                        )}
                        <div className="reka-sl-track-meta">
                          <strong>{pl.title}</strong>
                          <span>
                            @{pl.owner_username || panelTarget.peer.username} · {pl.items.length}{' '}
                            şarkı
                          </span>
                        </div>
                        <button
                          type="button"
                          className="reka-sl-together-mini-btn"
                          onClick={() => {
                            void startSharedPlaylist({
                              conversationId: panelTarget.conversationId,
                              peer: panelTarget.peer,
                              sourceMode: panelTarget.sourceMode,
                              playlist: pl,
                              chatThemeId: panelTarget.chatThemeId,
                            }).then(() => closeMusicPanel());
                          }}
                        >
                          <Play size={12} fill="currentColor" />
                          <span>Beraber</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 5) MEVCUT ORTAK DİNLEME SIRASI (QUEUE) */}
          {tab === 'queue' && (
            <div className="reka-sl-section">
              {session && (
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--primary"
                  style={{ width: '100%', marginBottom: 10 }}
                  onClick={() => {
                    closeMusicPanel();
                    setFullPlayerOpen(true);
                  }}
                >
                  Tam Ekran Oynatıcıyı Aç
                </button>
              )}

              {queue.length === 0 ? (
                <div className="reka-empty-muted">
                  Ortak sırada henüz şarkı yok. Ara sekmesinden bir şarkı seçip Beraber Dinle başlat.
                </div>
              ) : (
                <>
                  <span className="reka-sl-section-label">1. Şu Anda Çalan</span>
                  {queue[session?.current_track_index || 0] && (() => {
                    const nowItem = queue[session?.current_track_index || 0];
                    return (
                      <div className="reka-sl-queue-row is-current">
                        {nowItem.track.coverUrl ? (
                          <img src={nowItem.track.coverUrl} alt="" className="reka-sl-track-cover" />
                        ) : (
                          <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                            <Music2 size={16} />
                          </div>
                        )}
                        <div className="reka-sl-track-meta">
                          <strong>{nowItem.track.title}</strong>
                          <span>{nowItem.track.artist}</span>
                        </div>
                        <RekaAvatar
                          src={nowItem.added_by_avatar}
                          displayName={nowItem.added_by_username}
                          username={nowItem.added_by_username}
                          size={24}
                          disablePhotoPreview
                        />
                      </div>
                    );
                  })()}

                  {queue.length > 1 && (
                    <>
                      <span className="reka-sl-section-label" style={{ marginTop: 12 }}>
                        2. Sonraki Şarkılar
                      </span>
                      <div className="reka-sl-track-list">
                        {queue.map((qItem, idx) => {
                          if (idx === (session?.current_track_index || 0)) return null;
                          const canDelete = qItem.added_by === user.id;
                          return (
                            <div
                              key={qItem.id}
                              className="reka-sl-queue-row"
                              onClick={() => void jumpToQueueIndex(idx)}
                              role="button"
                              tabIndex={0}
                            >
                              {qItem.track.coverUrl ? (
                                <img
                                  src={qItem.track.coverUrl}
                                  alt=""
                                  className="reka-sl-track-cover"
                                />
                              ) : (
                                <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                                  <Music2 size={16} />
                                </div>
                              )}
                              <div className="reka-sl-track-meta">
                                <strong>{qItem.track.title}</strong>
                                <span>
                                  {qItem.track.artist} · @{qItem.added_by_username}
                                </span>
                              </div>
                              <div
                                className="reka-sl-track-quick"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <RekaAvatar
                                  src={qItem.added_by_avatar}
                                  displayName={qItem.added_by_username}
                                  username={qItem.added_by_username}
                                  size={22}
                                  disablePhotoPreview
                                />
                                {canDelete && (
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
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Şarkı Eylem Menüsü (Şimdi Çal / Sıraya Ekle / Çalma Listesine Ekle / Sohbette Paylaş / Beraber Dinle) */}
        {actionTrack && (
          <div
            className="reka-sl-action-overlay"
            onClick={() => setActionTrack(null)}
          >
            <div className="reka-sl-action-card" onClick={(e) => e.stopPropagation()}>
              <div className="reka-sl-action-head">
                {actionTrack.coverUrl ? (
                  <img src={actionTrack.coverUrl} alt="" className="reka-sl-track-cover" />
                ) : (
                  <div className="reka-sl-track-cover reka-sl-track-cover--empty">
                    <Music2 size={18} />
                  </div>
                )}
                <div className="reka-sl-track-meta">
                  <strong>{actionTrack.title}</strong>
                  <span>
                    {actionTrack.artist} · {formatMusicTimeMs(actionTrack.durationMs)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="reka-sl-action-btn reka-sl-action-btn--primary"
                onClick={() => void handleStartTogether(actionTrack)}
              >
                <Radio size={16} />
                <span>Beraber Dinle (@{panelTarget.peer.username} davet et)</span>
              </button>
              <button
                type="button"
                className="reka-sl-action-btn"
                onClick={() => {
                  const t = actionTrack;
                  setActionTrack(null);
                  void playSoloTrack(t);
                }}
              >
                <Play size={16} />
                <span>Şimdi Çal</span>
              </button>
              <button
                type="button"
                className="reka-sl-action-btn"
                onClick={() => {
                  const t = actionTrack;
                  setActionTrack(null);
                  void addToQueue(t);
                }}
              >
                <ListMusic size={16} />
                <span>Sıraya Ekle</span>
              </button>
              <button
                type="button"
                className="reka-sl-action-btn"
                onClick={() => {
                  setAddToPlTrack(actionTrack);
                  setActionTrack(null);
                }}
              >
                <Plus size={16} />
                <span>Çalma Listesine Ekle</span>
              </button>
              <button
                type="button"
                className="reka-sl-action-btn"
                onClick={() => void handleShareTrack(actionTrack)}
              >
                <Send size={16} />
                <span>Sohbette Paylaş</span>
              </button>
            </div>
          </div>
        )}

        {/* Çalma Listesine Ekleme Seçicisi */}
        {addToPlTrack && (
          <div className="reka-sl-action-overlay" onClick={() => setAddToPlTrack(null)}>
            <div className="reka-sl-action-card" onClick={(e) => e.stopPropagation()}>
              <div className="reka-sl-pl-form-head">
                <strong>Çalma Listesi Seç</strong>
                <button
                  type="button"
                  className="reka-sl-icon-mini"
                  onClick={() => setAddToPlTrack(null)}
                >
                  <X size={15} />
                </button>
              </div>
              <button
                type="button"
                className="reka-sl-action-btn reka-sl-action-btn--primary"
                onClick={() => {
                  setTab('playlists');
                  setPlTitle('');
                  setPlDesc('');
                  setPlCoverUrl(addToPlTrack.coverUrl || null);
                  setPlFormMode('create');
                }}
              >
                <Plus size={15} />
                <span>Yeni Çalma Listesi Oluştur ve Ekle</span>
              </button>
              {myPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  className="reka-sl-action-btn"
                  disabled={pl.items.length >= MAX_PLAYLIST_TRACKS}
                  onClick={() => {
                    const tr = addToPlTrack;
                    setAddToPlTrack(null);
                    void addTrackToMusicPlaylist(pl.id, user.id, tr)
                      .then(() => refreshLibraryAndPlaylists())
                      .then(() => showNotice(`"${tr.title}" → ${pl.title} listesine eklendi.`))
                      .catch((e) => showNotice(e instanceof Error ? e.message : 'Eklenemedi.'));
                  }}
                >
                  <ListMusic size={15} />
                  <span>
                    {pl.title} ({pl.items.length}/{MAX_PLAYLIST_TRACKS})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
