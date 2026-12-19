import {
  Ban,
  Bookmark,
  Check,
  Download,
  Film,
  Flag,
  Folder,
  FolderPlus,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { ShareToChatSheet } from '../components/messaging/ShareToChatSheet';
import { BottomSheet } from '../components/social/BottomSheet';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { MentionText } from '../components/social/MentionText';
import {
  encodeCreatorTextStyle,
  parseCreatorTextStyle,
} from '../utils/creatorTextStyleCodec';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import {
  notifyAudioStarted,
  registerAudioPlayer,
} from '../services/messagingRealtime';
import {
  REPOST_NOTE_MAX_CHARS,
  fetchPostRepostState,
  saveRepostNote,
  setPostRepost,
  type PostRepostEntry,
} from '../services/repostService';
import {
  createSavedFolder,
  fetchSavedFolders,
  togglePostInSavedFolder,
  type SavedFolder,
} from '../services/savedFoldersService';
import {
  cancelFollowRequest,
  deletePost,
  fetchReksFeed,
  followOrRequestUser,
  markReksSeen,
  recordReksPlayView,
  submitDraftBlock,
  submitDraftReport,
  toggleLike,
  toggleSavePost,
  unfollowUser,
  updatePost,
} from '../services/socialService';
import type { NoteMusicTrack } from '../types/messaging';
import type { PostItem } from '../types/social';
import {
  buildStoryTextStyle,
  getMediaFilter,
  getStoryAnimationClass,
} from '../utils/mediaFilters';
import { decodeMusicLabel, encodeMusicLabel } from '../utils/musicCodec';
import { downloadReksWithWatermark } from '../utils/reksWatermarkDownload';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { getScreenCache, setScreenCache } from '../utils/screenCache';

interface ReksScreenCache {
  items: PostItem[];
  followingIds: string[];
  requestedIds: string[];
}

const REPOST_QUICK_EMOJIS = ['🔥', '❤️', '😂', '😍', '👏', '✨', '🙌', '💯'];

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')} Mn`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')} B`;
  return String(n);
}

interface ReksSlideProps {
  post: PostItem;
  isActive: boolean;
  shouldLoadVideo: boolean;
  globalMuted: boolean;
  onToggleGlobalMute: () => void;
  isFollowingAuthor: boolean;
  isRequestedAuthor: boolean;
  onFollowStateChange: (
    authorId: string,
    state: 'following' | 'requested' | 'none'
  ) => void;
  onPostUpdated: (updated: PostItem) => void;
  onPostDeleted: (postId: string) => void;
  onOpenComments: (post: PostItem) => void;
  onShowToast: (msg: string) => void;
}

function ReksSlide({
  post,
  isActive,
  shouldLoadVideo,
  globalMuted,
  onToggleGlobalMute,
  isFollowingAuthor,
  isRequestedAuthor,
  onFollowStateChange,
  onPostUpdated,
  onPostDeleted,
  onOpenComments,
  onShowToast,
}: ReksSlideProps) {
  const { user, profile: myAuthProfile } = useAuth();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioId = useId();

  const videoMedia = post.media.find((m) => m.media_type === 'video') || post.media[0];
  const reksMeta = post.extras?.reks;
  const activeFilter = getMediaFilter(reksMeta?.filterName);
  const decodedMusic = decodeMusicLabel(post.music_label);
  const isOwner = user?.id === post.author_id;

  const [paused, setPaused] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  // Çift tık kalp animasyonu & tek tık duraklatma
  const [heartBurst, setHeartBurst] = useState<{ key: number; x: number; y: number } | null>(
    null
  );
  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Repost durumu
  const [repostedByMe, setRepostedByMe] = useState(false);
  const [myRepostNote, setMyRepostNote] = useState('');
  const [myRepostMusicLabel, setMyRepostMusicLabel] = useState('');
  const [repostsCount, setRepostsCount] = useState(0);
  const [featuredRepost, setFeaturedRepost] = useState<PostRepostEntry | null>(null);
  const [repostBusy, setRepostBusy] = useState(false);
  const [repostSheetOpen, setRepostSheetOpen] = useState(false);
  const [repostNoteDraft, setRepostNoteDraft] = useState('');
  const [repostMusicDraft, setRepostMusicDraft] = useState<NoteMusicTrack | null>(null);
  const [repostMusicPickerOpen, setRepostMusicPickerOpen] = useState(false);

  // Paylaş, Kaydet Klasörleri & Menü
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(post.caption);
  const [reportReason, setReportReason] = useState('Spam veya yanıltıcı içerik');
  const [busy, setBusy] = useState(false);
  const [downloadingReks, setDownloadingReks] = useState(false);
  const [downloadPct, setDownloadPct] = useState(0);

  // Kaydetme klasörleri (uzun basma)
  const [saveFoldersOpen, setSaveFoldersOpen] = useState(false);
  const [saveFolders, setSaveFolders] = useState<SavedFolder[]>([]);
  const [saveFoldersLoading, setSaveFoldersLoading] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderBusy, setFolderBusy] = useState(false);
  const savePressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveLongPressFiredRef = useRef(false);
  const countedPlayForActiveRef = useRef(false);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (heartTimerRef.current) clearTimeout(heartTimerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (savePressTimerRef.current) clearTimeout(savePressTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const unregister = registerAudioPlayer(audioId, () => {
      bgAudioRef.current?.pause();
    });
    return () => {
      unregister();
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current.src = '';
      }
    };
  }, [audioId]);

  useEffect(() => {
    if (!user || !shouldLoadVideo) return;
    let cancelled = false;
    void fetchPostRepostState(post.id, user.id).then((st) => {
      if (cancelled) return;
      setRepostedByMe(st.repostedByMe);
      setMyRepostNote(st.myNote);
      setMyRepostMusicLabel(st.myMusicLabel);
      setRepostsCount(st.repostsCount);
      setFeaturedRepost(st.featuredRepost);
    });
    return () => {
      cancelled = true;
    };
  }, [post.id, user, shouldLoadVideo]);

  // Aktif slaytta otomatik oynat, çıkınca duraklat ve başa sar
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    const trimStart = reksMeta?.trimStart ?? 0;
    vid.playbackRate = reksMeta?.playbackRate ?? 1;
    vid.muted = globalMuted || Boolean(reksMeta?.mutedOriginalAudio);

    if (isActive) {
      markReksSeen(post.id);
      if (!countedPlayForActiveRef.current) {
        countedPlayForActiveRef.current = true;
        void recordReksPlayView(post.id).then((newViews) => {
          onPostUpdated({ ...post, viewsCount: Math.max(post.viewsCount || 0, newViews) });
        });
      }
      setPaused(false);
      vid.currentTime = trimStart;
      void vid.play().catch(() => {
        // Tarayıcı ilk etkileşim öncesi sesli oynatmayı engellerse sessiz başlat
        vid.muted = true;
        void vid.play().catch(() => {});
      });
    } else {
      countedPlayForActiveRef.current = false;
      vid.pause();
      vid.currentTime = trimStart;
      setProgressPct(0);
    }
  }, [isActive, post.id, globalMuted, reksMeta?.trimStart, reksMeta?.playbackRate, reksMeta?.mutedOriginalAudio]);

  // Ekli müzik senkronizasyonu
  useEffect(() => {
    const previewUrl = decodedMusic.track?.previewUrl;
    if (!previewUrl || !isActive || paused || globalMuted) {
      bgAudioRef.current?.pause();
      return;
    }

    notifyAudioStarted(audioId);
    if (!bgAudioRef.current) {
      bgAudioRef.current = new Audio();
      bgAudioRef.current.loop = true;
    }
    if (bgAudioRef.current.src !== previewUrl) {
      bgAudioRef.current.src = previewUrl;
      bgAudioRef.current.currentTime = 0;
    }
    void bgAudioRef.current.play().catch(() => {});
  }, [decodedMusic.track?.previewUrl, isActive, paused, globalMuted, audioId]);

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 1;
    const trimStart = reksMeta?.trimStart ?? 0;
    const trimEnd =
      reksMeta?.trimEnd && reksMeta.trimEnd > trimStart
        ? Math.min(dur, reksMeta.trimEnd)
        : dur;

    if (vid.currentTime >= trimEnd - 0.06) {
      vid.currentTime = trimStart;
      if (bgAudioRef.current && decodedMusic.track?.previewUrl) {
        bgAudioRef.current.currentTime = 0;
      }
      setProgressPct(0);
      return;
    }
    const span = Math.max(0.2, trimEnd - trimStart);
    const pct = Math.max(0, Math.min(100, ((vid.currentTime - trimStart) / span) * 100));
    setProgressPct(pct);
  };

  const handleToggleLike = async () => {
    if (!user) return;
    const nextLiked = !post.likedByMe;
    const optimistic: PostItem = {
      ...post,
      likedByMe: nextLiked,
      likesCount: Math.max(0, post.likesCount + (nextLiked ? 1 : -1)),
    };
    onPostUpdated(optimistic);
    try {
      await toggleLike(user.id, post.id, post.likedByMe);
    } catch {
      onPostUpdated(post);
      onShowToast('Beğeni güncellenemedi.');
    }
  };

  const triggerDoubleTapLike = (relX: number, relY: number) => {
    setHeartBurst({ key: Date.now(), x: relX, y: relY });
    if (heartTimerRef.current) clearTimeout(heartTimerRef.current);
    heartTimerRef.current = setTimeout(() => setHeartBurst(null), 820);

    if (!post.likedByMe) {
      void handleToggleLike();
    }
  };

  const showTapIcon = (kind: 'play' | 'pause') => {
    setTapFeedback(kind);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setTapFeedback(null), 650);
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="button"]')) return;

    const now = Date.now();
    const prev = lastTapRef.current;
    const dx = Math.abs(e.clientX - prev.x);
    const dy = Math.abs(e.clientY - prev.y);

    if (now - prev.time <= 300 && dx < 46 && dy < 46) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      const rect = e.currentTarget.getBoundingClientRect();
      const relX =
        rect.width > 0
          ? Math.max(16, Math.min(84, ((e.clientX - rect.left) / rect.width) * 100))
          : 50;
      const relY =
        rect.height > 0
          ? Math.max(16, Math.min(84, ((e.clientY - rect.top) / rect.height) * 100))
          : 50;
      triggerDoubleTapLike(relX, relY);
      return;
    }

    lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    singleTapTimerRef.current = setTimeout(() => {
      const vid = videoRef.current;
      if (!vid) return;
      if (vid.paused) {
        void vid.play().catch(() => {});
        setPaused(false);
        showTapIcon('play');
      } else {
        vid.pause();
        setPaused(true);
        showTapIcon('pause');
      }
    }, 260);
  };

  const handleFollowPress = async () => {
    if (!user || isOwner || followBusy) return;
    setFollowBusy(true);
    try {
      if (isFollowingAuthor) {
        await unfollowUser(user.id, post.author_id);
        onFollowStateChange(post.author_id, 'none');
      } else if (isRequestedAuthor) {
        await cancelFollowRequest(user.id, post.author_id);
        onFollowStateChange(post.author_id, 'none');
      } else {
        const res = await followOrRequestUser(
          user.id,
          post.author_id,
          post.author.is_private
        );
        onFollowStateChange(post.author_id, res === 'requested' ? 'requested' : 'following');
      }
    } catch {
      onShowToast('Takip durumu güncellenemedi.');
    } finally {
      setFollowBusy(false);
    }
  };

  const openRepostEditor = (noteInit: string, musicLabelInit: string) => {
    setRepostNoteDraft(noteInit);
    const dec = decodeMusicLabel(musicLabelInit);
    setRepostMusicDraft(dec.track);
    setRepostSheetOpen(true);
  };

  const handlePressRepost = async () => {
    if (!user || repostBusy) return;
    if (!repostedByMe) {
      setRepostBusy(true);
      setRepostedByMe(true);
      setRepostsCount((c) => c + 1);
      try {
        await setPostRepost(post.id, user.id, true, '', '');
        setMyRepostNote('');
        setMyRepostMusicLabel('');
        onShowToast('Reks repostlandı! Not veya şarkı eklemek için tekrar dokun.');
      } catch {
        setRepostedByMe(false);
        setRepostsCount((c) => Math.max(0, c - 1));
        onShowToast('Repost başarısız oldu.');
      } finally {
        setRepostBusy(false);
      }
      return;
    }
    openRepostEditor(myRepostNote, myRepostMusicLabel);
  };

  const handleSaveRepostNote = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!user || repostBusy) return;
    setRepostBusy(true);
    try {
      const encodedMusic = repostMusicDraft ? encodeMusicLabel(repostMusicDraft) : '';
      const saved = await saveRepostNote(post.id, user.id, repostNoteDraft, encodedMusic);
      setRepostedByMe(true);
      setMyRepostNote(saved.note);
      setMyRepostMusicLabel(saved.musicLabel);
      setRepostSheetOpen(false);
      onShowToast('Repost güncellendi.');
    } catch {
      onShowToast('Repost kaydedilemedi.');
    } finally {
      setRepostBusy(false);
    }
  };

  const handleRemoveRepost = async () => {
    if (!user || repostBusy) return;
    setRepostBusy(true);
    try {
      await setPostRepost(post.id, user.id, false, '', '');
      setRepostedByMe(false);
      setMyRepostNote('');
      setMyRepostMusicLabel('');
      setRepostsCount((c) => Math.max(0, c - 1));
      if (featuredRepost?.userId === user.id) setFeaturedRepost(null);
      setRepostSheetOpen(false);
      onShowToast('Repost kaldırıldı.');
    } catch {
      onShowToast('Repost kaldırılamadı.');
    } finally {
      setRepostBusy(false);
    }
  };

  const handleToggleSave = async () => {
    if (!user) return;
    const nextSaved = !post.savedByMe;
    onPostUpdated({ ...post, savedByMe: nextSaved });
    try {
      await toggleSavePost(user.id, post.id, post.savedByMe);
      onShowToast(nextSaved ? 'Kaydedilenlere eklendi.' : 'Kayıtlardan çıkarıldı.');
    } catch {
      onPostUpdated(post);
      onShowToast('Kaydetme başarısız oldu.');
    }
  };

  const openSaveFoldersSheet = async () => {
    if (!user) return;
    setSaveFoldersOpen(true);
    setCreatingFolder(false);
    setNewFolderName('');
    setSaveFoldersLoading(true);
    try {
      if (!post.savedByMe) {
        onPostUpdated({ ...post, savedByMe: true });
        await toggleSavePost(user.id, post.id, false).catch(() => {});
      }
      const list = await fetchSavedFolders(user.id);
      setSaveFolders(list);
    } finally {
      setSaveFoldersLoading(false);
    }
  };

  const handleTogglePostFolder = async (folder: SavedFolder) => {
    if (!user || folderBusy) return;
    setFolderBusy(true);
    try {
      const included = await togglePostInSavedFolder(user.id, folder.id, post.id);
      setSaveFolders((prev) =>
        prev.map((f) =>
          f.id !== folder.id
            ? f
            : {
                ...f,
                postIds: included
                  ? f.postIds.includes(post.id)
                    ? f.postIds
                    : [post.id, ...f.postIds]
                  : f.postIds.filter((id) => id !== post.id),
              }
        )
      );
      onShowToast(
        included
          ? `"${folder.name}" klasörüne kaydedildi.`
          : `"${folder.name}" klasöründen çıkarıldı.`
      );
    } finally {
      setFolderBusy(false);
    }
  };

  const handleCreateFolderAndAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !newFolderName.trim() || folderBusy) return;
    setFolderBusy(true);
    try {
      const created = await createSavedFolder(user.id, newFolderName.trim(), post.id);
      setSaveFolders((prev) => [created, ...prev.filter((f) => f.id !== created.id)]);
      setNewFolderName('');
      setCreatingFolder(false);
      onShowToast(`"${created.name}" klasörü oluşturuldu.`);
    } finally {
      setFolderBusy(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updatePost(post.id, { caption: captionDraft });
      onPostUpdated({ ...post, caption: captionDraft.trim() });
      setEditOpen(false);
      onShowToast('Reks açıklaması güncellendi.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setBusy(true);
    try {
      await deletePost(
        post.id,
        post.media.map((m) => m.storage_path)
      );
      setDeleteConfirmOpen(false);
      onPostDeleted(post.id);
      onShowToast('Reks silindi.');
    } finally {
      setBusy(false);
    }
  };

  const parsedCaption = parseCreatorTextStyle(post.caption.trim());
  const captionClean = parsedCaption.text;
  const isCaptionLong = captionClean.length > 68;
  const displayedCaption =
    isCaptionLong && !captionExpanded
      ? encodeCreatorTextStyle(`${captionClean.slice(0, 68).trimEnd()}...`, parsedCaption.style)
      : encodeCreatorTextStyle(captionClean, parsedCaption.style);

  const myAvatarUrl = resolveAvatarUrl(myAuthProfile);

  return (
    <article className="reks-feed-slide" onClick={handleStageTap}>
      {/* Tam Ekran Video Katmanı — yalnızca aktif ve komşu slaytlarda <video> belleği ayır */}
      {videoMedia && shouldLoadVideo ? (
        <video
          ref={videoRef}
          src={
            reksMeta?.coverUrl
              ? videoMedia.publicUrl
              : `${videoMedia.publicUrl}#t=3`
          }
          poster={reksMeta?.coverUrl || undefined}
          className="reks-feed-video"
          playsInline
          loop
          preload={isActive ? 'auto' : 'metadata'}
          muted={globalMuted || Boolean(reksMeta?.mutedOriginalAudio)}
          onTimeUpdate={handleTimeUpdate}
          style={{ filter: activeFilter.cssFilter }}
        />
      ) : reksMeta?.coverUrl ? (
        <img
          src={reksMeta.coverUrl}
          alt=""
          className="reks-feed-video"
          loading="lazy"
          style={{ filter: activeFilter.cssFilter, objectFit: 'cover' }}
        />
      ) : (
        <div className="reks-feed-video" style={{ background: '#0e1318' }} />
      )}

      {activeFilter.overlayTint && (
        <div
          className="reks-filter-tint"
          style={{ backgroundColor: activeFilter.overlayTint }}
        />
      )}

      {/* Kaydedilmiş Reks Metin & Çıkartma Katmanları */}
      {(reksMeta?.overlays || []).map((ov) => (
        <div
          key={ov.id}
          className="story-element-chip"
          style={{
            left: `${ov.x}%`,
            top: `${ov.y}%`,
            pointerEvents: 'none',
            zIndex: 8,
          }}
        >
          {ov.kind === 'text' ? (
            <div
              className={getStoryAnimationClass(ov.textAnimation)}
              style={buildStoryTextStyle(ov)}
            >
              {ov.text}
            </div>
          ) : ov.kind === 'emoji' ? (
            <div style={{ fontSize: '2.4rem', lineHeight: 1 }}>{ov.text}</div>
          ) : ov.kind === 'poll' ? (
            <div className="story-poll-card">
              <div style={{ fontWeight: 700, fontSize: '0.84rem', textAlign: 'center' }}>
                {ov.text}
              </div>
              <div className="story-poll-options">
                <div className="story-poll-opt">{ov.pollOptionA || 'Evet'}</div>
                <div className="story-poll-opt">{ov.pollOptionB || 'Hayır'}</div>
              </div>
            </div>
          ) : (
            <div className="story-sticker-pill">
              {ov.kind === 'location' && <MapPin size={13} />}
              {ov.kind === 'music' && <Music2 size={13} />}
              <span>
                {ov.kind === 'mention'
                  ? `@${(ov.text || '').replace(/^@/, '')}`
                  : ov.text}
              </span>
            </div>
          )}
        </div>
      ))}

      {/* Alt Karartma Gradyanı (Görsel 10) */}
      <div className="reks-bottom-gradient" aria-hidden="true" />

      {/* Çift Tıkla Beğen Kalp Animasyonu */}
      {heartBurst && (
        <div
          key={heartBurst.key}
          className="reka-double-tap-heart"
          style={{ left: `${heartBurst.x}%`, top: `${heartBurst.y}%` }}
          aria-hidden="true"
        >
          <Heart size={92} fill="#FF4B6E" color="#FF4B6E" strokeWidth={1.5} />
        </div>
      )}

      {/* Oynat / Duraklat anlık geri bildirimi */}
      {tapFeedback && (
        <div className="reks-center-play-indicator" aria-hidden="true">
          {tapFeedback === 'pause' ? (
            <Pause size={32} fill="#FFFFFF" color="#FFFFFF" />
          ) : (
            <Play size={32} fill="#FFFFFF" color="#FFFFFF" />
          )}
        </div>
      )}

      {/* Sağ Dikey Etkileşim Şeridi (Görsel 10: Beğen · Yorum · Repost · Paylaş · Kaydet · Daha fazla) */}
      <div className="reks-action-rail" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`reks-rail-btn ${post.likedByMe ? 'reks-rail-btn--liked' : ''}`}
          onClick={() => void handleToggleLike()}
          aria-label={post.likedByMe ? 'Beğeniyi kaldır' : 'Beğen'}
        >
          <Heart
            size={28}
            fill={post.likedByMe ? '#FF4B6E' : 'none'}
            color={post.likedByMe ? '#FF4B6E' : '#FFFFFF'}
            strokeWidth={2}
          />
          {post.likesCount > 0 && <span>{formatCompactCount(post.likesCount)}</span>}
        </button>

        {!post.comments_disabled && (
          <button
            type="button"
            className="reks-rail-btn"
            onClick={() => onOpenComments(post)}
            aria-label="Yorumlar"
          >
            <MessageCircle size={27} color="#FFFFFF" strokeWidth={2} />
            {post.commentsCount > 0 && (
              <span>{formatCompactCount(post.commentsCount)}</span>
            )}
          </button>
        )}

        <button
          type="button"
          className={`reks-rail-btn ${repostedByMe ? 'reks-rail-btn--reposted' : ''}`}
          onClick={() => void handlePressRepost()}
          disabled={repostBusy}
          aria-label={repostedByMe ? 'Repostu düzenle' : 'Repostla'}
        >
          <Repeat2
            size={27}
            color={repostedByMe ? '#7CE5C5' : '#FFFFFF'}
            strokeWidth={2.1}
          />
          {repostsCount > 0 && <span>{formatCompactCount(repostsCount)}</span>}
        </button>

        <button
          type="button"
          className="reks-rail-btn"
          onClick={() => setShareOpen(true)}
          aria-label="Paylaş"
        >
          <Send size={25} color="#FFFFFF" strokeWidth={2} />
        </button>

        <button
          type="button"
          className="reks-rail-btn"
          disabled={downloadingReks || !videoMedia?.publicUrl}
          onClick={async () => {
            if (!videoMedia?.publicUrl || downloadingReks) return;
            setDownloadingReks(true);
            setDownloadPct(4);
            onShowToast('Reks filigranlı olarak hazırlanıyor...');
            try {
              const res = await downloadReksWithWatermark({
                videoUrl: videoMedia.publicUrl,
                authorUsername: post.author.username,
                postId: post.id,
                onProgress: setDownloadPct,
              });
              onShowToast(
                res.savedToGallery
                  ? 'Reks videosu Reka filigranıyla galeriye indirildi.'
                  : 'Reks videosu Reka filigranıyla cihaza indirildi.'
              );
            } catch (err) {
              onShowToast(
                err instanceof Error ? err.message : 'Video indirilemedi.'
              );
            } finally {
              setDownloadingReks(false);
              setDownloadPct(0);
            }
          }}
          aria-label="Videoyu indir"
          title="Reka filigranıyla indir"
        >
          {downloadingReks ? (
            <>
              <Loader2 size={24} className="spin" color="#FFFFFF" />
              <span>%{downloadPct}</span>
            </>
          ) : (
            <Download size={25} color="#FFFFFF" strokeWidth={2} />
          )}
        </button>

        <button
          type="button"
          className="reks-rail-btn"
          onPointerDown={() => {
            saveLongPressFiredRef.current = false;
            if (savePressTimerRef.current) clearTimeout(savePressTimerRef.current);
            savePressTimerRef.current = setTimeout(() => {
              saveLongPressFiredRef.current = true;
              void openSaveFoldersSheet();
            }, 420);
          }}
          onPointerUp={() => {
            if (savePressTimerRef.current) clearTimeout(savePressTimerRef.current);
          }}
          onPointerLeave={() => {
            if (savePressTimerRef.current) clearTimeout(savePressTimerRef.current);
          }}
          onClick={() => {
            if (saveLongPressFiredRef.current) {
              saveLongPressFiredRef.current = false;
              return;
            }
            void handleToggleSave();
          }}
          aria-label={post.savedByMe ? 'Kayıttan çıkar' : 'Kaydet'}
        >
          <Bookmark
            size={26}
            fill={post.savedByMe ? '#FFFFFF' : 'none'}
            color="#FFFFFF"
            strokeWidth={2}
          />
        </button>

        <button
          type="button"
          className="reks-rail-btn"
          onClick={onToggleGlobalMute}
          aria-label={globalMuted ? 'Sesi aç' : 'Sesi kapat'}
        >
          {globalMuted ? (
            <VolumeX size={23} color="#FFFFFF" />
          ) : (
            <Volume2 size={23} color="#FFFFFF" />
          )}
        </button>

        <button
          type="button"
          className="reks-rail-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Seçenekler"
        >
          <MoreHorizontal size={25} color="#FFFFFF" />
        </button>
      </div>

      {/* Sol Alt Bilgi Alanı (Görsel 10: Avatar · Kullanıcı Adı · Takip Et · Açıklama · Müzik) */}
      <div className="reks-bottom-info" onClick={(e) => e.stopPropagation()}>
        {/* Repost balonu (kendin veya takip ettiğin biri repostladıysa) */}
        {repostedByMe && user ? (
          <button
            type="button"
            className="reks-repost-pill"
            onClick={() => openRepostEditor(myRepostNote, myRepostMusicLabel)}
          >
            <RekaAvatar
              src={myAvatarUrl}
              displayName={myAuthProfile?.display_name || myAuthProfile?.username}
              username={myAuthProfile?.username || 'ben'}
              size={22}
              disablePhotoPreview
            />
            <Repeat2 size={12} />
            <span>
              {myRepostNote.trim() ||
                decodeMusicLabel(myRepostMusicLabel).displayText ||
                'Repostladın · Not ekle'}
            </span>
          </button>
        ) : featuredRepost?.reposter ? (
          <Link
            to={`/u/${featuredRepost.reposter.username}`}
            className="reks-repost-pill"
          >
            <RekaAvatar
              src={featuredRepost.reposter.resolvedAvatarUrl}
              displayName={featuredRepost.reposter.display_name}
              username={featuredRepost.reposter.username}
              size={22}
              disablePhotoPreview
            />
            <Repeat2 size={12} />
            <span>
              <strong data-no-translate="true">{featuredRepost.reposter.username}</strong>{' '}
              {featuredRepost.note?.trim()
                ? `· ${featuredRepost.note.trim()}`
                : 'repostladı'}
            </span>
          </Link>
        ) : null}

        <div className="reks-author-row">
          {post.collaborators.length > 0 ? (
            <div className="reks-collab-avatars">
              <Link to={isOwner ? '/profile' : `/u/${post.author.username}`}>
                <RekaAvatar
                  src={post.author.resolvedAvatarUrl}
                  displayName={post.author.display_name}
                  username={post.author.username}
                  size={34}
                  disablePhotoPreview
                />
              </Link>
              <Link
                to={
                  user?.id === post.collaborators[0].id
                    ? '/profile'
                    : `/u/${post.collaborators[0].username}`
                }
                className="reks-collab-avatar-second"
              >
                <RekaAvatar
                  src={post.collaborators[0].resolvedAvatarUrl}
                  displayName={post.collaborators[0].display_name}
                  username={post.collaborators[0].username}
                  size={30}
                  disablePhotoPreview
                />
              </Link>
            </div>
          ) : (
            <Link to={isOwner ? '/profile' : `/u/${post.author.username}`}>
              <RekaAvatar
                src={post.author.resolvedAvatarUrl}
                displayName={post.author.display_name}
                username={post.author.username}
                size={36}
                disablePhotoPreview
              />
            </Link>
          )}

          <div className="reks-author-names">
            <Link
              to={isOwner ? '/profile' : `/u/${post.author.username}`}
              className="reks-author-handle reka-inline-name-with-tick"
            >
              {post.author.username}
              <CreatorTickBadge
                username={post.author.username}
                accountType={post.author.account_type}
                size={14}
              />
            </Link>
            {post.collaborators.length > 0 && (
              <>
                <span className="reks-author-and">ve</span>
                <Link
                  to={
                    user?.id === post.collaborators[0].id
                      ? '/profile'
                      : `/u/${post.collaborators[0].username}`
                  }
                  className="reks-author-handle reka-inline-name-with-tick"
                >
                  {post.collaborators[0].username}
                  <CreatorTickBadge
                    username={post.collaborators[0].username}
                    accountType={post.collaborators[0].account_type}
                    size={14}
                  />
                </Link>
                {post.collaborators.length > 1 && (
                  <span className="reks-author-and">
                    +{post.collaborators.length - 1}
                  </span>
                )}
              </>
            )}
          </div>

          {!isOwner && (
            <button
              type="button"
              className={`reks-follow-btn ${
                isFollowingAuthor ? 'reks-follow-btn--following' : ''
              }`}
              onClick={() => void handleFollowPress()}
              disabled={followBusy}
            >
              {isFollowingAuthor
                ? 'Takiptesin'
                : isRequestedAuthor
                  ? 'İstek Gönderildi'
                  : 'Takip Et'}
            </button>
          )}
        </div>

        {/* Açıklama + "Daha fazlasını gör" (Görsel 10) */}
        {captionClean && (
          <div className="reks-caption-block">
            <p className="reks-caption-text">
              <MentionText text={displayedCaption} />
            </p>
            {isCaptionLong && (
              <button
                type="button"
                className="reks-caption-more-btn"
                onClick={() => setCaptionExpanded((v) => !v)}
              >
                {captionExpanded ? 'Daha az göster' : 'Daha fazlasını gör'}
              </button>
            )}
          </div>
        )}

        {/* Takip ettiğin birinin beğendiğini gösteren satır (Instagram Reels tarzı) */}
        {post.followedLiker && (
          <Link
            to={`/u/${post.followedLiker.username}`}
            className="reks-followed-liker-row"
          >
            <RekaAvatar
              src={post.followedLiker.resolvedAvatarUrl}
              displayName={post.followedLiker.display_name}
              username={post.followedLiker.username}
              size={19}
              disablePhotoPreview
            />
            <span>
              <strong data-no-translate="true">{post.followedLiker.username}</strong>
              {post.likesCount > 1
                ? ` ve ${(post.likesCount - 1).toLocaleString('tr-TR')} diğer kişi beğendi`
                : ' beğendi'}
            </span>
          </Link>
        )}

        {/* Müzik / Konum / AI etiketi */}
        <div className="reks-meta-pills-row">
          <span className="reks-audio-pill">
            <Music2 size={12} aria-hidden="true" />
            <span>
              {decodedMusic.displayText || `${post.author.username} · Orijinal Ses`}
            </span>
          </span>
          {post.location && (
            <span className="reks-meta-chip">
              <MapPin size={11} />
              <span>{post.location}</span>
            </span>
          )}
          {post.is_ai_generated && (
            <span className="reks-meta-chip">
              <Sparkles size={11} />
              <span>AI</span>
            </span>
          )}
        </div>
      </div>

      {/* İnce İlerleme Çubuğu */}
      <div className="reks-progress-track" aria-hidden="true">
        <div className="reks-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {/* ==================== MODALLAR ==================== */}

      {/* Paylaş (DM & Hikâyeye ekle) */}
      <ShareToChatSheet
        open={shareOpen}
        contentType="reel"
        contentId={post.id}
        titlePreview={post.caption || `@${post.author.username} · Reks`}
        storySharePost={
          videoMedia
            ? {
                postId: post.id,
                authorUsername: post.author.username,
                authorDisplayName: post.author.display_name,
                authorAvatarUrl: post.author.resolvedAvatarUrl,
                mediaUrl: videoMedia.publicUrl,
                mediaType: videoMedia.media_type,
                coverUrl: reksMeta?.coverUrl || null,
                isReks: true,
                caption: post.caption,
                musicLabel: post.music_label,
              }
            : undefined
        }
        onClose={() => setShareOpen(false)}
        onShared={(count) =>
          onShowToast(
            count > 1 ? `Reks ${count} sohbete gönderildi.` : 'Reks sohbete gönderildi.'
          )
        }
      />

      {/* Repost Notu & Şarkısı Düzenleyici */}
      <BottomSheet
        open={repostSheetOpen}
        onClose={() => setRepostSheetOpen(false)}
        title="Repostunu düzenle"
      >
        <form
          onSubmit={(e) => void handleSaveRepostNote(e)}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <textarea
            className="reka-textarea"
            maxLength={REPOST_NOTE_MAX_CHARS}
            rows={2}
            placeholder="Repostuna kısa bir not bırak..."
            value={repostNoteDraft}
            onChange={(e) => setRepostNoteDraft(e.target.value)}
            disabled={repostBusy}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {REPOST_QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                className="chip-btn"
                onClick={() =>
                  setRepostNoteDraft((prev) =>
                    `${prev}${em}`.slice(0, REPOST_NOTE_MAX_CHARS)
                  )
                }
              >
                {em}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => setRepostMusicPickerOpen(true)}
          >
            <Music2 size={18} />
            <span>
              {repostMusicDraft
                ? `${repostMusicDraft.title} · ${repostMusicDraft.artist}`
                : 'Repostuna şarkı ekle'}
            </span>
          </button>

          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              type="button"
              variant="secondary"
              style={{ color: '#A33E4B' }}
              onClick={() => void handleRemoveRepost()}
              disabled={repostBusy}
            >
              Repostu kaldır
            </Button>
            <Button type="submit" variant="primary" loading={repostBusy}>
              Kaydet
            </Button>
          </div>
        </form>
      </BottomSheet>

      <UniversalMusicPickerSheet
        open={repostMusicPickerOpen}
        onClose={() => setRepostMusicPickerOpen(false)}
        selectedTrack={repostMusicDraft}
        onSelectTrack={(track) => {
          setRepostMusicDraft(track);
          setRepostMusicPickerOpen(false);
        }}
        onRemoveTrack={() => setRepostMusicDraft(null)}
      />

      {/* Kaydetme Klasörleri */}
      <BottomSheet
        open={saveFoldersOpen}
        onClose={() => setSaveFoldersOpen(false)}
        title="Klasöre kaydet"
      >
        {saveFoldersLoading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
            <Loader2 size={22} className="spin" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {creatingFolder ? (
              <form
                onSubmit={(e) => void handleCreateFolderAndAdd(e)}
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <input
                  type="text"
                  className="field-input"
                  placeholder="Klasör adı..."
                  maxLength={40}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  autoFocus
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button type="submit" variant="primary" loading={folderBusy}>
                    Oluştur ve Ekle
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCreatingFolder(false)}
                  >
                    İptal
                  </Button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => setCreatingFolder(true)}
              >
                <FolderPlus size={18} />
                <span>Yeni klasör oluştur</span>
              </button>
            )}

            <div className="sheet-menu-list">
              {saveFolders.map((folder) => {
                const inside = folder.postIds.includes(post.id);
                return (
                  <button
                    key={folder.id}
                    type="button"
                    className="sheet-menu-item"
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => void handleTogglePostFolder(folder)}
                    disabled={folderBusy}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <Folder size={18} />
                      <span>{folder.name}</span>
                    </span>
                    {inside && <Check size={17} color="#2F6E62" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Daha Fazla Menü */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Reks seçenekleri"
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              onToggleGlobalMute();
              setMenuOpen(false);
            }}
          >
            {globalMuted ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{globalMuted ? 'Reks sesini aç' : 'Reks sesini kapat'}</span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setMenuOpen(false);
              navigate(isOwner ? '/profile' : `/u/${post.author.username}`);
            }}
          >
            <Film size={18} />
            <span>@{post.author.username} profiline git</span>
          </button>

          {isOwner ? (
            <>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setCaptionDraft(post.caption);
                  setMenuOpen(false);
                  setEditOpen(true);
                }}
              >
                <Pencil size={18} />
                <span>Açıklamayı düzenle</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item sheet-menu-item--danger"
                onClick={() => {
                  setMenuOpen(false);
                  setDeleteConfirmOpen(true);
                }}
              >
                <Trash2 size={18} />
                <span>Reks'i sil</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setReportOpen(true);
                }}
              >
                <Flag size={18} />
                <span>Şikâyet et</span>
              </button>
              <button
                type="button"
                className="sheet-menu-item sheet-menu-item--danger"
                onClick={async () => {
                  if (!user) return;
                  setMenuOpen(false);
                  await submitDraftBlock({
                    blockerId: user.id,
                    blockedId: post.author_id,
                  }).catch(() => {});
                  onShowToast(`@${post.author.username} için engelleme taslağı kaydedildi.`);
                }}
              >
                <Ban size={18} />
                <span>Kullanıcıyı engelle</span>
              </button>
            </>
          )}
        </div>
      </BottomSheet>

      {/* Düzenle */}
      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Reks açıklamasını düzenle"
      >
        <form
          onSubmit={(e) => void handleSaveEdit(e)}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <textarea
            className="reka-textarea"
            rows={3}
            value={captionDraft}
            onChange={(e) => setCaptionDraft(e.target.value)}
            disabled={busy}
          />
          <Button type="submit" variant="primary" loading={busy}>
            Kaydet
          </Button>
        </form>
      </BottomSheet>

      {/* Silme onayı */}
      <BottomSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Reks'i sil"
      >
        <p className="auth-subtitle">
          Bu Reks videosunu kalıcı olarak silmek istediğine emin misin?
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button
            variant="secondary"
            onClick={() => setDeleteConfirmOpen(false)}
            disabled={busy}
          >
            Vazgeç
          </Button>
          <Button
            variant="primary"
            style={{ backgroundColor: '#A33E4B' }}
            onClick={() => void handleConfirmDelete()}
            loading={busy}
          >
            Sil
          </Button>
        </div>
      </BottomSheet>

      {/* Şikâyet */}
      <BottomSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Reks'i şikâyet et"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            setBusy(true);
            try {
              await submitDraftReport({
                reporterId: user.id,
                targetPostId: post.id,
                targetUserId: post.author_id,
                reason: reportReason,
              });
            } finally {
              setBusy(false);
              setReportOpen(false);
              onShowToast('Şikâyet taslağı kaydedildi.');
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <TextField
            label="Sebep"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
          />
          <Button type="submit" variant="primary" loading={busy}>
            Gönder
          </Button>
        </form>
      </BottomSheet>
    </article>
  );
}

interface FeedEntry {
  key: string;
  post: PostItem;
}

function shufflePoolAvoidingFirst(pool: PostItem[], avoidId?: string): PostItem[] {
  const copy = pool.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (avoidId && copy.length > 1 && copy[0].id === avoidId) {
    [copy[0], copy[1]] = [copy[1], copy[0]];
  }
  return copy;
}

export function ReksScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as { priorityPostId?: string } | null) || null;

  const reksCacheKey =
    user?.id && !routeState?.priorityPostId ? `reks:${user.id}` : '';
  const initialReksCache = reksCacheKey
    ? getScreenCache<ReksScreenCache>(reksCacheKey)
    : null;

  const [basePool, setBasePool] = useState<PostItem[]>(() => initialReksCache?.items || []);
  const [feedEntries, setFeedEntries] = useState<FeedEntry[]>(() =>
    initialReksCache
      ? initialReksCache.items.map((post, i) => ({ key: `b1-${i}-${post.id}`, post }))
      : []
  );
  const [followingIds, setFollowingIds] = useState<Set<string>>(
    () => new Set(initialReksCache?.followingIds || [])
  );
  const [requestedIds, setRequestedIds] = useState<Set<string>>(
    () => new Set(initialReksCache?.requestedIds || [])
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [globalMuted, setGlobalMuted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(() => !initialReksCache);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const feedScrollerRef = useRef<HTMLDivElement | null>(null);
  const batchCounterRef = useRef<number>(1);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const loadReks = useCallback(
    async (isRefresh = false) => {
      if (!user) return;
      const cacheKey = !routeState?.priorityPostId ? `reks:${user.id}` : '';
      const hasCached = Boolean(cacheKey && getScreenCache<ReksScreenCache>(cacheKey));
      // Zaten taze önbellek varsa ve kullanıcı elle yenilemediyse akışı sıfırlama (video yarıda kesilmesin)
      if (!isRefresh && hasCached) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await fetchReksFeed(user.id, routeState?.priorityPostId);
        batchCounterRef.current = 1;
        setBasePool(res.items);
        setFeedEntries(
          res.items.map((post, i) => ({ key: `b1-${i}-${post.id}`, post }))
        );
        setFollowingIds(res.followingIds);
        setRequestedIds(res.requestedIds);
        setActiveIndex(0);
        if (cacheKey) {
          setScreenCache<ReksScreenCache>(cacheKey, {
            items: res.items,
            followingIds: Array.from(res.followingIds),
            requestedIds: Array.from(res.requestedIds),
          });
        }
        if (feedScrollerRef.current) {
          feedScrollerRef.current.scrollTo({ top: 0 });
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Reks videoları yüklenemedi.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, routeState?.priorityPostId]
  );

  useEffect(() => {
    void loadReks(false);
  }, [loadReks]);

  // Kaydırdıkça aktif Reks'i bul ve son videoya yaklaşınca yeni rastgele döngü ekle (Reels/Shorts tarzı kesintisiz akış)
  const handleFeedScroll = () => {
    const scroller = feedScrollerRef.current;
    if (!scroller || scroller.clientHeight <= 0) return;
    const idx = Math.round(scroller.scrollTop / scroller.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < feedEntries.length) {
      setActiveIndex(idx);
      if (basePool.length >= 2 && idx >= feedEntries.length - 2 && feedEntries.length < 240) {
        batchCounterRef.current += 1;
        const batchId = batchCounterRef.current;
        const lastId = feedEntries[feedEntries.length - 1]?.post.id;
        const nextBatch = shufflePoolAvoidingFirst(basePool, lastId).map((post, i) => ({
          key: `b${batchId}-${i}-${post.id}`,
          post,
        }));
        setFeedEntries((prev) => [...prev, ...nextBatch]);
      }
    }
  };

  const handleFollowStateChange = (
    authorId: string,
    state: 'following' | 'requested' | 'none'
  ) => {
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (state === 'following') next.add(authorId);
      else next.delete(authorId);
      return next;
    });
    setRequestedIds((prev) => {
      const next = new Set(prev);
      if (state === 'requested') next.add(authorId);
      else next.delete(authorId);
      return next;
    });
  };

  const handlePostUpdated = (updated: PostItem) => {
    setBasePool((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setFeedEntries((prev) =>
      prev.map((e) => (e.post.id === updated.id ? { ...e, post: updated } : e))
    );
    if (commentsPost?.id === updated.id) {
      setCommentsPost(updated);
    }
  };

  const handlePostDeleted = (postId: string) => {
    setBasePool((prev) => prev.filter((p) => p.id !== postId));
    setFeedEntries((prev) => prev.filter((e) => e.post.id !== postId));
    if (commentsPost?.id === postId) {
      setCommentsPost(null);
    }
  };

  const handleCommentCountChange = (postId: string, delta: number) => {
    setBasePool((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, commentsCount: Math.max(0, p.commentsCount + delta) }
          : p
      )
    );
    setFeedEntries((prev) =>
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

  return (
    <MainLayout darkNav fullBleed>
      <div className="reks-screen-root">
        {toast && (
          <div className="reks-toast" role="status" aria-live="polite">
            {toast}
          </div>
        )}

        {loading ? (
          <div className="reks-empty-stage" aria-busy="true">
            <Loader2 size={30} className="spin" color="#D9F1F7" />
            <p>Reks akışı hazırlanıyor...</p>
          </div>
        ) : error ? (
          <div className="reks-empty-stage" style={{ padding: 20 }}>
            <AlertBanner variant="error">{error}</AlertBanner>
            <Button
              variant="primary"
              leftIcon={<RefreshCw size={16} />}
              onClick={() => void loadReks(true)}
              loading={refreshing}
            >
              Tekrar dene
            </Button>
          </div>
        ) : feedEntries.length === 0 ? (
          <div className="reks-empty-stage">
            <div className="reks-empty-icon">
              <Film size={30} color="#D9F1F7" />
            </div>
            <h2>Henüz Reks videosu yok</h2>
            <p>
              İlk dikey kısa videonu paylaşarak Reks akışını başlat!
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 260 }}>
              <Button
                variant="primary"
                leftIcon={<Plus size={18} />}
                onClick={() => navigate('/create/reks')}
              >
                İlk Reks'ini paylaş
              </Button>
              <Button
                variant="secondary"
                leftIcon={<RefreshCw size={16} />}
                onClick={() => void loadReks(true)}
                loading={refreshing}
              >
                Yenile
              </Button>
            </div>
          </div>
        ) : (
          <div
            ref={feedScrollerRef}
            className="reks-feed-scroller"
            onScroll={handleFeedScroll}
            aria-label="Reks kısa video akışı"
          >
            {feedEntries.map((entry, idx) => (
              <ReksSlide
                key={entry.key}
                post={entry.post}
                isActive={idx === activeIndex}
                shouldLoadVideo={Math.abs(idx - activeIndex) <= 1}
                globalMuted={globalMuted}
                onToggleGlobalMute={() => setGlobalMuted((m) => !m)}
                isFollowingAuthor={followingIds.has(entry.post.author_id)}
                isRequestedAuthor={requestedIds.has(entry.post.author_id)}
                onFollowStateChange={handleFollowStateChange}
                onPostUpdated={handlePostUpdated}
                onPostDeleted={handlePostDeleted}
                onOpenComments={(p) => setCommentsPost(p)}
                onShowToast={showToast}
              />
            ))}
          </div>
        )}

        <CommentsSheet
          post={commentsPost}
          onClose={() => setCommentsPost(null)}
          onCommentCountChange={handleCommentCountChange}
        />
      </div>
    </MainLayout>
  );
}
