import {
  Archive,
  Download,
  Heart,
  History,
  Loader2,
  MessageCircle,
  MoreVertical,
  Music2,
  Pause,
  Pencil,
  Plus,
  Send,
  Share2,
  Star,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  addStoryComment,
  archiveStoryNow,
  deleteStory,
  deleteStoryComment,
  fetchStoryComments,
  fetchStoryInteractionState,
  fetchStoryViewers,
  fetchUserActiveStoryGroup,
  recordStoryView,
  toggleStoryLike,
  updateStoryDetails,
} from '../../services/socialService';
import type {
  StoryAudience,
  StoryCommentItem,
  StoryElement,
  StoryGroup,
  StoryItem,
  StoryViewerItem,
} from '../../types/social';
import { getMediaFilter } from '../../utils/mediaFilters';
import { formatRelativeTurkishTime } from '../../utils/socialUtils';
import { AlertBanner } from '../AlertBanner';
import { ShareToChatSheet } from '../messaging/ShareToChatSheet';
import {
  createOrGetDirectConversation,
  extractMentionedUsernames,
  sendChatMessage,
} from '../../services/messagingService';
import type { StoryRepostPayload } from '../../screens/CreateStoryScreen';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';
import { decodeMusicLabel } from '../../utils/musicCodec';
import { BottomSheet } from './BottomSheet';
import { AddToHighlightSheet, HighlightCircleHeartIcon } from './HighlightModals';
import { MentionSuggestionsBar } from './MentionSuggestionsBar';
import { MentionText } from './MentionText';
import { StoryStickerView } from './StoryStickerView';
import { RekaAvatar } from './RekaAvatar';
import { CreatorTickBadge } from './CreatorTickBadge';

interface StoryViewerModalProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onStoriesChanged: () => void;
}

const IMAGE_STORY_DURATION_MS = 5000;

export function StoryViewerModal({
  groups,
  initialGroupIndex,
  onClose,
  onStoriesChanged,
}: StoryViewerModalProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const storyAudioPlayerId = useId();
  const [musicMuted, setMusicMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const storyAudioRef = useRef<HTMLAudioElement | null>(null);
  const storyVideoRef = useRef<HTMLVideoElement | null>(null);

  // Local mutable copy of groups so likes, comments, and jumped-to viewer stories work seamlessly
  const [localGroups, setLocalGroups] = useState<StoryGroup[]>(groups);
  const [groupIndex, setGroupIndex] = useState(initialGroupIndex);
  const [storyIndex, setStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);

  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState<StoryViewerItem[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);
  const [openingViewerStoryId, setOpeningViewerStoryId] = useState<string | null>(null);

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [storyComments, setStoryComments] = useState<StoryCommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [commentCaret, setCommentCaret] = useState<number | null>(null);
  const [sendingComment, setSendingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [savingMedia, setSavingMedia] = useState(false);
  const [likePop, setLikePop] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [shareStoryOpen, setShareStoryOpen] = useState(false);
  const [highlightSheetOpen, setHighlightSheetOpen] = useState(false);
  const [ownOptionsOpen, setOwnOptionsOpen] = useState(false);
  const [archiveTipDismissed, setArchiveTipDismissed] = useState(false);
  const [editStoryOpen, setEditStoryOpen] = useState(false);
  const [editCaption, setEditCaption] = useState('');
  const [editAudience, setEditAudience] = useState<StoryAudience>('everyone');
  const [savingEdit, setSavingEdit] = useState(false);

  const touchStartYRef = useRef<number | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoldingRef = useRef(false);
  const likeBusyRef = useRef(false);

  const currentGroup = localGroups[groupIndex];
  const currentStory = currentGroup?.stories[storyIndex];
  const decodedStoryMusic = decodeMusicLabel(currentStory?.music_label);

  // Hikâye müziğini otomatik çal / duraklat / tek ses koordinasyonu
  useEffect(() => {
    return registerAudioPlayer(storyAudioPlayerId, () => {
      storyAudioRef.current?.pause();
    });
  }, [storyAudioPlayerId]);

  useEffect(() => {
    const previewUrl = decodedStoryMusic.track?.previewUrl;
    if (!previewUrl || musicMuted) {
      if (storyAudioRef.current) {
        storyAudioRef.current.pause();
      }
      return;
    }

    if (!storyAudioRef.current) {
      storyAudioRef.current = new Audio();
      storyAudioRef.current.loop = true;
    }

    if (storyAudioRef.current.src !== previewUrl) {
      storyAudioRef.current.src = previewUrl;
    }

    if (
      paused ||
      viewersOpen ||
      commentsOpen ||
      replyOpen ||
      shareStoryOpen ||
      highlightSheetOpen ||
      ownOptionsOpen ||
      editStoryOpen
    ) {
      storyAudioRef.current.pause();
    } else {
      notifyAudioStarted(storyAudioPlayerId);
      void storyAudioRef.current.play().catch(() => {});
    }
  }, [
    decodedStoryMusic.track?.previewUrl,
    musicMuted,
    paused,
    viewersOpen,
    commentsOpen,
    replyOpen,
    shareStoryOpen,
    highlightSheetOpen,
    ownOptionsOpen,
    editStoryOpen,
    storyAudioPlayerId,
  ]);

  // Video hikâye sesi ve duraklatma senkronizasyonu (Reks hikâye paylaşımları dahil)
  useEffect(() => {
    const vid = storyVideoRef.current;
    if (!vid || currentStory?.media_type !== 'video') return;
    const shouldPause =
      paused ||
      viewersOpen ||
      commentsOpen ||
      replyOpen ||
      shareStoryOpen ||
      highlightSheetOpen ||
      ownOptionsOpen ||
      editStoryOpen ||
      deleting ||
      archiving;

    vid.muted = videoMuted;
    vid.volume = 1;
    if (shouldPause) {
      vid.pause();
    } else {
      notifyAudioStarted(storyAudioPlayerId);
      void vid.play().catch(() => {
        // Tarayıcı sesli otomatik oynatmayı engellerse sessiz başlat
        vid.muted = true;
        void vid.play().catch(() => {});
      });
    }
  }, [
    currentStory?.id,
    currentStory?.media_type,
    videoMuted,
    paused,
    viewersOpen,
    commentsOpen,
    replyOpen,
    shareStoryOpen,
    highlightSheetOpen,
    ownOptionsOpen,
    editStoryOpen,
    deleting,
    archiving,
    storyAudioPlayerId,
  ]);

  useEffect(() => {
    return () => {
      if (storyAudioRef.current) {
        storyAudioRef.current.pause();
        storyAudioRef.current.src = '';
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const updateCurrentStoryLocal = useCallback(
    (storyId: string, updater: (st: StoryItem) => StoryItem) => {
      setLocalGroups((prev) =>
        prev.map((g) => ({
          ...g,
          stories: g.stories.map((s) => (s.id === storyId ? updater(s) : s)),
        }))
      );
    },
    []
  );

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose();
      return;
    }
    if (storyIndex < currentGroup.stories.length - 1) {
      setStoryIndex((prev) => prev + 1);
      setProgress(0);
    } else if (groupIndex < localGroups.length - 1) {
      setGroupIndex((prev) => prev + 1);
      setStoryIndex(0);
      setProgress(0);
    } else {
      onClose();
    }
  }, [currentGroup, storyIndex, groupIndex, localGroups.length, onClose]);

  const goPrev = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((prev) => prev - 1);
      setProgress(0);
    } else if (groupIndex > 0) {
      const prevGroup = localGroups[groupIndex - 1];
      setGroupIndex((prev) => prev - 1);
      setStoryIndex(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [storyIndex, groupIndex, localGroups]);

  // Hikâye görüntüleme kaydı + canlı beğeni/yorum durumunu Supabase'den eşitle
  useEffect(() => {
    if (!currentStory || !user) return;
    let cancelled = false;
    const storyId = currentStory.id;

    void recordStoryView(storyId, user.id);
    updateCurrentStoryLocal(storyId, (s) => ({ ...s, viewedByMe: true }));

    void fetchStoryInteractionState(storyId, user.id)
      .then((live) => {
        if (cancelled) return;
        updateCurrentStoryLocal(storyId, (s) => ({
          ...s,
          likesCount: live.likesCount,
          likedByMe: live.likedByMe,
          commentsCount: live.commentsCount,
          recentComments: live.recentComments,
          viewsCount: Math.max(s.viewsCount ?? 0, live.viewsCount),
        }));
      })
      .catch(() => {
        // sessizce mevcut veriyi koru
      });

    return () => {
      cancelled = true;
    };
  }, [currentStory?.id, user, updateCurrentStoryLocal]);

  // İlerleme çubuğu zamanlayıcısı
  useEffect(() => {
    if (
      !currentStory ||
      paused ||
      viewersOpen ||
      commentsOpen ||
      replyOpen ||
      shareStoryOpen ||
      highlightSheetOpen ||
      ownOptionsOpen ||
      editStoryOpen ||
      deleting ||
      archiving
    ) {
      return;
    }
    if (currentStory.media_type === 'video') return;

    const tickMs = 50;
    const step = (tickMs / IMAGE_STORY_DURATION_MS) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) return 100;
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [
    currentStory,
    paused,
    viewersOpen,
    commentsOpen,
    replyOpen,
    shareStoryOpen,
    highlightSheetOpen,
    ownOptionsOpen,
    editStoryOpen,
    deleting,
    archiving,
  ]);

  useEffect(() => {
    if (progress >= 100) {
      goNext();
    }
  }, [progress, goNext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (commentsOpen || viewersOpen || highlightSheetOpen || ownOptionsOpen || editStoryOpen) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, goNext, goPrev, commentsOpen, viewersOpen, highlightSheetOpen, ownOptionsOpen, editStoryOpen]);

  if (!currentGroup || !currentStory) return null;

  const isOwnStory = user?.id === currentStory.author_id;
  const filterDef = getMediaFilter(currentStory.filter_name);

  const handleOpenViewers = async () => {
    setPaused(true);
    setViewersOpen(true);
    setLoadingViewers(true);
    try {
      const list = await fetchStoryViewers(currentStory.id, user?.id);
      setViewers(list);
    } catch {
      setViewers([]);
    } finally {
      setLoadingViewers(false);
    }
  };

  const handleJumpToViewerStory = async (viewer: StoryViewerItem) => {
    if (!user || !viewer.hasActiveStory || openingViewerStoryId) return;

    // 1. Check if this user's story group is already in localGroups
    const existingIdx = localGroups.findIndex(
      (g) => g.author.id === viewer.viewer_id
    );
    if (existingIdx >= 0) {
      setViewersOpen(false);
      setPaused(false);
      setGroupIndex(existingIdx);
      setStoryIndex(0);
      setProgress(0);
      return;
    }

    // 2. Otherwise fetch their active story group live and switch to it
    setOpeningViewerStoryId(viewer.viewer_id);
    try {
      const fetchedGroup = await fetchUserActiveStoryGroup(
        viewer.viewer_id,
        user.id
      );
      if (fetchedGroup && fetchedGroup.stories.length > 0) {
        const nextIdx = localGroups.length;
        setLocalGroups((prev) => [...prev, fetchedGroup]);
        setViewersOpen(false);
        setPaused(false);
        setGroupIndex(nextIdx);
        setStoryIndex(0);
        setProgress(0);
      } else {
        setViewersOpen(false);
        onClose();
        navigate(`/u/${viewer.viewer.username}`);
      }
    } catch {
      showToast('Kullanıcının hikâyesi açılamadı.');
    } finally {
      setOpeningViewerStoryId(null);
    }
  };

  const handleToggleLike = async () => {
    if (!user || likeBusyRef.current) return;
    likeBusyRef.current = true;
    const storyId = currentStory.id;
    const prevLiked = currentStory.likedByMe;
    const nextLiked = !prevLiked;

    if (nextLiked) {
      setLikePop(true);
      setTimeout(() => setLikePop(false), 360);
    }

    updateCurrentStoryLocal(storyId, (s) => ({
      ...s,
      likedByMe: nextLiked,
      likesCount: Math.max(0, s.likesCount + (nextLiked ? 1 : -1)),
    }));

    try {
      await toggleStoryLike(user.id, storyId, prevLiked);
    } catch (err) {
      updateCurrentStoryLocal(storyId, (s) => ({
        ...s,
        likedByMe: prevLiked,
        likesCount: Math.max(0, s.likesCount + (prevLiked ? 1 : -1)),
      }));
      showToast(err instanceof Error ? err.message : 'Beğeni güncellenemedi.');
    } finally {
      likeBusyRef.current = false;
    }
  };

  const handleOpenComments = async () => {
    setPaused(true);
    setCommentsOpen(true);
    setCommentError(null);
    setLoadingComments(true);
    try {
      const list = await fetchStoryComments(currentStory.id);
      setStoryComments(list);
      updateCurrentStoryLocal(currentStory.id, (s) => ({
        ...s,
        commentsCount: list.length,
        recentComments: list.slice(-3),
      }));
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : 'Hikâye yorumları yüklenemedi.'
      );
    } finally {
      setLoadingComments(false);
    }
  };

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !commentBody.trim() || sendingComment) return;
    setSendingComment(true);
    setCommentError(null);
    try {
      const created = await addStoryComment(
        currentStory.id,
        user.id,
        commentBody
      );
      const nextList = [...storyComments, created];
      setStoryComments(nextList);
      setCommentBody('');
      setCommentCaret(0);
      updateCurrentStoryLocal(currentStory.id, (s) => ({
        ...s,
        commentsCount: nextList.length,
        recentComments: nextList.slice(-3),
      }));
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : 'Yorum gönderilemedi.'
      );
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteStoryComment = async (commentId: string) => {
    setCommentError(null);
    try {
      await deleteStoryComment(commentId);
      const nextList = storyComments.filter((c) => c.id !== commentId);
      setStoryComments(nextList);
      updateCurrentStoryLocal(currentStory.id, (s) => ({
        ...s,
        commentsCount: nextList.length,
        recentComments: nextList.slice(-3),
      }));
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Yorum silinemedi.');
    }
  };

  const handleDeleteCurrentStory = async () => {
    if (!isOwnStory || deleting) return;
    setDeleting(true);
    setPaused(true);
    try {
      await deleteStory(currentStory.id, currentStory.storage_path);
      setOwnOptionsOpen(false);
      onStoriesChanged();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Hikâye silinemedi.');
      setPaused(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleArchiveCurrentStory = async () => {
    if (!isOwnStory || !user || archiving) return;
    setArchiving(true);
    setPaused(true);
    try {
      await archiveStoryNow(currentStory.id, user.id, currentStory);
      setOwnOptionsOpen(false);
      onStoriesChanged();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Hikâye arşivlenemedi.');
      setPaused(false);
    } finally {
      setArchiving(false);
    }
  };

  const handleSaveStoryMedia = async () => {
    if (!currentStory || savingMedia) return;
    setSavingMedia(true);
    try {
      const ext = currentStory.media_type === 'video' ? 'mp4' : 'jpg';
      const filename = `reka-hikaye-${currentStory.id.slice(0, 8)}.${ext}`;
      const resp = await fetch(currentStory.mediaUrl);
      if (!resp.ok) throw new Error('download_failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setOwnOptionsOpen(false);
      setPaused(false);
      showToast(
        currentStory.media_type === 'video'
          ? 'Video cihazına kaydedildi.'
          : 'Fotoğraf cihazına kaydedildi.'
      );
    } catch {
      window.open(currentStory.mediaUrl, '_blank', 'noopener,noreferrer');
      setOwnOptionsOpen(false);
      setPaused(false);
    } finally {
      setSavingMedia(false);
    }
  };

  const handleOpenEditStory = () => {
    setOwnOptionsOpen(false);
    setEditCaption(currentStory.caption || '');
    setEditAudience(currentStory.audience || 'everyone');
    setEditStoryOpen(true);
    setPaused(true);
  };

  const handleSaveEditStory = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !currentStory || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateStoryDetails(currentStory.id, user.id, {
        caption: editCaption,
        audience: editAudience,
        elements: currentStory.elements,
      });
      updateCurrentStoryLocal(currentStory.id, (s) => ({
        ...s,
        caption: editCaption.trim(),
        audience: editAudience,
      }));
      setEditStoryOpen(false);
      setPaused(false);
      showToast('Hikâye güncellendi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Hikâye güncellenemedi.');
    } finally {
      setSavingEdit(false);
    }
  };

  const startHold = () => {
    isHoldingRef.current = false;
    holdTimerRef.current = setTimeout(() => {
      isHoldingRef.current = true;
      setPaused(true);
    }, 170);
  };

  const endHold = (action?: () => void) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (isHoldingRef.current) {
      isHoldingRef.current = false;
      setPaused(false);
    } else if (action) {
      action();
    }
  };

  const renderElement = (el: StoryElement) => {
    if (el.type === 'meta') return null;

    const scaleVal = el.scale ?? 1;

    return (
      <div
        key={el.id}
        className="story-element-chip"
        style={{
          left: `${el.x}%`,
          top: `${el.y}%`,
          transform: `translate(-50%, -50%) scale(${scaleVal})${
            el.rotation ? ` rotate(${el.rotation}deg)` : ''
          }`,
        }}
      >
        <StoryStickerView
          element={el}
          storyId={currentStory.id}
          interactive
          onBeforeNavigate={onClose}
          onMentionClick={(handle) => {
            onClose();
            navigate(`/u/${handle}`);
          }}
          onHashtagClick={(tag) => {
            onClose();
            navigate(`/hashtag/${encodeURIComponent(tag.toLowerCase())}`);
          }}
          onAddYoursClick={(item) => {
            onClose();
            navigate('/create/story', {
              state: {
                addYoursPrompt: item.text,
                addYoursColor: item.accentColor,
                fillableTemplateId: item.templateId,
              },
            });
          }}
          onQuestionSubmit={async (prompt, answer) => {
            if (!user) return;
            const created = await addStoryComment(
              currentStory.id,
              user.id,
              `❓ ${prompt}: ${answer}`
            );
            updateCurrentStoryLocal(currentStory.id, (st) => ({
              ...st,
              commentsCount: (st.commentsCount || 0) + 1,
              recentComments: [...(st.recentComments || []), created].slice(-3),
            }));
          }}
          onPauseChange={(isPaused) => setPaused(isPaused)}
          onToast={showToast}
        />
      </div>
    );
  };

  const latestComment =
    currentStory.recentComments && currentStory.recentComments.length > 0
      ? currentStory.recentComments[currentStory.recentComments.length - 1]
      : null;

  const likedCountInViewers = viewers.filter((v) => v.hasLiked).length;

  return (
    <div
      className="fullscreen-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Hikâye görüntüleyici"
      onTouchStart={(e) => {
        if (viewersOpen || commentsOpen || highlightSheetOpen || ownOptionsOpen || editStoryOpen) return;
        touchStartYRef.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(e) => {
        if (viewersOpen || commentsOpen || highlightSheetOpen || ownOptionsOpen || editStoryOpen) return;
        const startY = touchStartYRef.current;
        const endY = e.changedTouches[0]?.clientY ?? null;
        if (startY !== null && endY !== null && endY - startY > 95) {
          onClose();
        }
        touchStartYRef.current = null;
      }}
    >
      <div className="story-viewer-frame">
        {/* Medya */}
        {currentStory.media_type === 'video' ? (
          <video
            ref={storyVideoRef}
            key={currentStory.id}
            src={currentStory.mediaUrl}
            className="story-viewer-media"
            style={{ filter: filterDef.cssFilter }}
            autoPlay
            muted={videoMuted}
            playsInline
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              v.muted = videoMuted;
              v.volume = 1;
              void v.play().catch(() => {});
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) {
                setProgress(Math.min(100, (v.currentTime / v.duration) * 100));
              }
            }}
            onEnded={goNext}
          />
        ) : (
          <img
            key={currentStory.id}
            src={currentStory.mediaUrl}
            alt="Hikâye"
            className="story-viewer-media"
            style={{ filter: filterDef.cssFilter }}
          />
        )}

        {filterDef.overlayTint && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: filterDef.overlayTint,
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Üst ve alt okunabilirlik karartması */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 120,
            background:
              'linear-gradient(180deg, rgba(16, 22, 28, 0.72) 0%, transparent 100%)',
            pointerEvents: 'none',
            zIndex: 13,
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 170,
            background:
              'linear-gradient(0deg, rgba(14, 19, 24, 0.82) 0%, transparent 100%)',
            pointerEvents: 'none',
            zIndex: 13,
          }}
        />

        {/* İlerleme çubukları */}
        <div className="story-progress-row">
          {currentGroup.stories.map((st, idx) => {
            const width =
              idx < storyIndex ? 100 : idx === storyIndex ? progress : 0;
            return (
              <div key={st.id} className="story-progress-track">
                <div
                  className="story-progress-fill"
                  style={{ width: `${width}%` }}
                />
              </div>
            );
          })}
        </div>

        {/* Üst bilgi çubuğu (Kullanıcı adı · Süre · Müzik bilgisi) */}
        <div className="story-viewer-header">
          <button
            type="button"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'transparent',
              border: 'none',
              color: '#F4F8FA',
              padding: 0,
              cursor: 'pointer',
              minWidth: 0,
            }}
            onClick={() => {
              onClose();
              navigate(
                isOwnStory ? '/profile' : `/u/${currentGroup.author.username}`
              );
            }}
          >
            <RekaAvatar
              src={currentGroup.author.resolvedAvatarUrl}
              displayName={currentGroup.author.display_name}
              username={currentGroup.author.username}
              size={36}
            />
            <div style={{ textAlign: 'left', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className="reka-inline-name-with-tick"
                  style={{
                    fontWeight: 700,
                    fontSize: '0.92rem',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {currentGroup.author.username}
                  <CreatorTickBadge
                    username={currentGroup.author.username}
                    accountType={currentGroup.author.account_type}
                    size={14}
                  />
                </span>
                <span style={{ fontSize: '0.76rem', opacity: 0.78 }}>
                  {formatRelativeTurkishTime(currentStory.created_at)}
                </span>
                {currentStory.audience === 'close_friends' && (
                  <span className="story-cf-badge" title="Yakın Arkadaşlar">
                    <Star size={10} fill="#F4F8FA" color="#F4F8FA" />
                  </span>
                )}
              </div>
              {decodedStoryMusic.displayText ? (
                <button
                  type="button"
                  className="reka-story-music-pill-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (decodedStoryMusic.track?.previewUrl) {
                      setMusicMuted((m) => !m);
                    }
                  }}
                >
                  {decodedStoryMusic.track?.previewUrl ? (
                    musicMuted ? (
                      <VolumeX size={12} aria-hidden="true" />
                    ) : (
                      <Volume2 size={12} aria-hidden="true" />
                    )
                  ) : (
                    <Music2 size={11} aria-hidden="true" />
                  )}
                  <span>{decodedStoryMusic.displayText}</span>
                </button>
              ) : paused ? (
                <div style={{ fontSize: '0.72rem', opacity: 0.8 }}>Duraklatıldı</div>
              ) : null}
            </div>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {currentStory.media_type === 'video' && (
              <button
                type="button"
                className="icon-action-btn"
                style={{ color: '#F4F8FA' }}
                onClick={() => setVideoMuted((m) => !m)}
                aria-label={videoMuted ? 'Video sesini aç' : 'Video sesini kapat'}
              >
                {videoMuted ? (
                  <VolumeX size={18} aria-hidden="true" />
                ) : (
                  <Volume2 size={18} aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              className="icon-action-btn"
              style={{ color: '#F4F8FA' }}
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Devam ettir' : 'Duraklat'}
            >
              <Pause size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-action-btn"
              style={{ color: '#F4F8FA' }}
              onClick={onClose}
              aria-label="Hikâyeyi kapat"
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Elemanlar (metin + çıkartmalar) */}
        {(currentStory.elements || []).map(renderElement)}

        {/* Dokunma alanları: sol geri, sağ ileri, basılı tutunca duraklat */}
        <div className="story-tap-zones">
          <div
            onPointerDown={startHold}
            onPointerUp={() => endHold(goPrev)}
            onPointerLeave={() => endHold()}
            aria-label="Önceki hikâye"
          />
          <div
            onPointerDown={startHold}
            onPointerUp={() => endHold(goNext)}
            onPointerLeave={() => endHold()}
            aria-label="Sonraki hikâye"
          />
        </div>

        {/* Alt etkileşim bölümü */}
        <div
          className="story-viewer-bottom-stack"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          {/* Bilgi bildirimi (Mesajlar yakında / paylaşım) */}
          {toast && <div className="story-viewer-toast">{toast}</div>}

          {/* Etiketlendiğin hikâyeyi tek dokunuşla kendi hikâyene ekleyip düzenleme butonu */}
          {!isOwnStory &&
            profile?.username &&
            (() => {
              const myUname = profile.username.toLowerCase();
              const combined = [
                currentStory.caption || '',
                ...(currentStory.elements || []).map((el) =>
                  el.type === 'mention'
                    ? `@${(el.text || '').replace(/^@/, '')}`
                    : el.text || ''
                ),
              ].join(' ');
              const mentioned = extractMentionedUsernames(combined);
              if (!mentioned.includes(myUname)) return null;
              return (
                <button
                  type="button"
                  className="story-repost-mention-pill"
                  onClick={() => {
                    const sharedStory: StoryRepostPayload = {
                      storyId: currentStory.id,
                      mediaUrl: currentStory.mediaUrl,
                      mediaType: currentStory.media_type,
                      authorUsername: currentGroup.author.username,
                      authorDisplayName: currentGroup.author.display_name,
                      authorAvatarUrl: currentGroup.author.resolvedAvatarUrl,
                      filterName: currentStory.filter_name,
                      musicLabel: currentStory.music_label,
                      caption: currentStory.caption,
                    };
                    onClose();
                    navigate('/create/story', { state: { sharedStory } });
                  }}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>Sen de ekle · Hikâyende paylaş</span>
                </button>
              );
            })()}

          {/* Hikâye açıklaması varsa */}
          {currentStory.caption && (
            <div className="story-viewer-caption-pill">
              <MentionText
                text={currentStory.caption}
                onBeforeNavigate={onClose}
                mentionColor="#D9F1F7"
              />
            </div>
          )}

          {/* Yorum önizleme balonu (Görsel 5 & 6: [Avatar] Gülüm) */}
          {latestComment && (
            <button
              type="button"
              className="story-comment-preview-bubble"
              onClick={() => void handleOpenComments()}
            >
              <RekaAvatar
                src={latestComment.author.resolvedAvatarUrl}
                displayName={latestComment.author.display_name}
                username={latestComment.author.username}
                size={22}
              />
              <span className="story-comment-preview-text">
                {latestComment.body}
              </span>
              {currentStory.commentsCount > 1 && (
                <span className="story-comment-preview-more">
                  +{currentStory.commentsCount - 1}
                </span>
              )}
            </button>
          )}

          {/* Alt çubuk: Kendi hikâyesi vs Başkasının hikâyesi */}
          {isOwnStory ? (
            <div className="story-own-action-bar">
              <button
                type="button"
                className="story-own-action-item story-own-action-item--left"
                onClick={() => void handleOpenViewers()}
              >
                <span className="story-own-action-icon">
                  <Users size={22} aria-hidden="true" />
                  {((currentStory.viewsCount ?? 0) > 0 || currentStory.likesCount > 0) && (
                    <span className="story-own-action-badge">
                      {currentStory.viewsCount ?? 0}
                    </span>
                  )}
                </span>
                <span className="story-own-action-label">Hareketler</span>
              </button>

              <div className="story-own-action-right">
                <button
                  type="button"
                  className="story-own-action-item"
                  onClick={() => {
                    setPaused(true);
                    setShareStoryOpen(true);
                  }}
                >
                  <span className="story-own-action-icon">
                    <Share2 size={21} aria-hidden="true" />
                  </span>
                  <span className="story-own-action-label">Paylaş...</span>
                </button>

                <button
                  type="button"
                  className="story-own-action-item"
                  onClick={() => {
                    setPaused(true);
                    setHighlightSheetOpen(true);
                  }}
                >
                  <span className="story-own-action-icon">
                    <HighlightCircleHeartIcon size={23} />
                  </span>
                  <span className="story-own-action-label">Öne Çıkar</span>
                </button>

                <button
                  type="button"
                  className="story-own-action-item"
                  onClick={() => {
                    setPaused(true);
                    setOwnOptionsOpen(true);
                  }}
                >
                  <span className="story-own-action-icon">
                    <MoreVertical size={22} aria-hidden="true" />
                  </span>
                  <span className="story-own-action-label">Daha Fazla</span>
                </button>
              </div>
            </div>
          ) : (
            /* Başkasının hikâyesi alt çubuğu (Mesaj gönder | Beğen | Yorum yap | Paylaş) */
            <div className="story-viewer-other-bar">
              <button
                type="button"
                className="story-reply-pill"
                onClick={() => {
                  setPaused(true);
                  setReplyOpen(true);
                }}
              >
                Mesaj gönder
              </button>

              <div className="story-other-actions">
                <button
                  type="button"
                  className={`story-viewer-icon-btn ${likePop ? 'story-like-pop' : ''}`}
                  onClick={() => void handleToggleLike()}
                  aria-label={currentStory.likedByMe ? 'Beğeniyi kaldır' : 'Hikâyeyi beğen'}
                  aria-pressed={currentStory.likedByMe}
                >
                  <Heart
                    size={24}
                    fill={currentStory.likedByMe ? '#FF4D67' : 'none'}
                    color={currentStory.likedByMe ? '#FF4D67' : '#F4F8FA'}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  className="story-viewer-icon-btn"
                  onClick={() => void handleOpenComments()}
                  aria-label="Yorum yap"
                >
                  <MessageCircle size={23} color="#F4F8FA" aria-hidden="true" />
                  {currentStory.commentsCount > 0 && (
                    <span className="story-icon-count">{currentStory.commentsCount}</span>
                  )}
                </button>

                <button
                  type="button"
                  className="story-viewer-icon-btn"
                  onClick={() => {
                    setPaused(true);
                    setShareStoryOpen(true);
                  }}
                  aria-label="Paylaş"
                >
                  <Send size={22} color="#F4F8FA" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Görüntüleyenler / Hareketler alt sayfası */}
      <BottomSheet
        open={viewersOpen}
        onClose={() => {
          setViewersOpen(false);
          setPaused(false);
        }}
        title={
          likedCountInViewers > 0
            ? `Hareketler · ${viewers.length} görüntüleme · ${likedCountInViewers} beğeni`
            : `Hareketler · ${viewers.length} görüntüleme`
        }
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
          <button
            type="button"
            className="story-hareketler-comments-btn"
            onClick={() => {
              setViewersOpen(false);
              void handleOpenComments();
            }}
          >
            <MessageCircle size={15} aria-hidden="true" />
            <span>Yorumlar ({currentStory.commentsCount})</span>
          </button>
        </div>
        {loadingViewers ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
            <Loader2 size={24} className="spin" color="#5F6D78" />
          </div>
        ) : viewers.length === 0 ? (
          <p className="auth-subtitle" style={{ textAlign: 'center', padding: '16px 0' }}>
            Henüz bu hikâyeyi görüntüleyen kimse yok.
          </p>
        ) : (
          <div className="sheet-menu-list">
            {viewers.map((v) => {
              const isBusyJumping = openingViewerStoryId === v.viewer_id;
              return (
                <div
                  key={v.viewer_id}
                  className="sheet-menu-item"
                  style={{ justifyContent: 'space-between', cursor: 'default' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                    {/* Avatar: Aktif hikâyesi varsa hikâye halkası + tıklayınca hikâyesine geçiş; beğendiyse yanında kalp rozeti */}
                    <button
                      type="button"
                      className="viewer-avatar-trigger"
                      disabled={isBusyJumping}
                      onClick={() => {
                        if (v.hasActiveStory) {
                          void handleJumpToViewerStory(v);
                        } else {
                          setViewersOpen(false);
                          onClose();
                          navigate(`/u/${v.viewer.username}`);
                        }
                      }}
                      aria-label={
                        v.hasActiveStory
                          ? `@${v.viewer.username} hikâyesini izle`
                          : `@${v.viewer.username} profiline git`
                      }
                      title={
                        v.hasActiveStory
                          ? 'Hikâyesini izlemek için dokun'
                          : 'Profile git'
                      }
                    >
                      <span
                        className={`viewer-story-ring ${
                          v.hasActiveStory
                            ? v.hasUnseenStory
                              ? 'viewer-story-ring--unseen'
                              : 'viewer-story-ring--seen'
                            : ''
                        }`}
                      >
                        <span className="viewer-story-ring-inner">
                          <RekaAvatar
                            src={v.viewer.resolvedAvatarUrl}
                            displayName={v.viewer.display_name}
                            username={v.viewer.username}
                            size={38}
                          />
                        </span>
                      </span>

                      {v.hasLiked && (
                        <span
                          className="viewer-liked-heart-badge"
                          aria-label="Hikâyeni beğendi"
                          title="Hikâyeni beğendi"
                        >
                          <Heart size={11} fill="#FFFFFF" color="#FFFFFF" aria-hidden="true" />
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        minWidth: 0,
                        flex: 1,
                      }}
                      onClick={() => {
                        setViewersOpen(false);
                        onClose();
                        navigate(`/u/${v.viewer.username}`);
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.9rem',
                          color: 'var(--mecnun-steel-blue-gray)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        @{v.viewer.username}
                      </div>
                      <div
                        style={{
                          fontSize: '0.76rem',
                          color: 'var(--mecnun-smoke-blue-gray)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {v.hasActiveStory
                          ? v.hasUnseenStory
                            ? 'Yeni hikâye · İzlemek için profil fotoğrafına dokun'
                            : 'Aktif hikâyesi var · İzlemek için fotoğrafa dokun'
                          : v.viewer.display_name}
                      </div>
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {isBusyJumping ? (
                      <Loader2 size={16} className="spin" color="#5F6D78" />
                    ) : (
                      <span
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--mecnun-smoke-blue-gray)',
                        }}
                      >
                        {formatRelativeTurkishTime(v.viewed_at)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Hikâye Yorumları alt sayfası (@bahset destekli) */}
      <BottomSheet
        open={commentsOpen}
        onClose={() => {
          setCommentsOpen(false);
          setPaused(false);
        }}
        title={`Hikâye Yorumları (${storyComments.length})`}
      >
        {commentError && <AlertBanner variant="error">{commentError}</AlertBanner>}

        {loadingComments ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
            <Loader2 size={24} className="spin" color="#5F6D78" />
          </div>
        ) : storyComments.length === 0 ? (
          <p className="auth-subtitle" style={{ textAlign: 'center', padding: '14px 0' }}>
            Henüz yorum yok. İlk yorumu sen bırak!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {storyComments.map((c) => {
              const canDelete = user?.id === c.author_id || isOwnStory;
              return (
                <div key={c.id} className="comment-row">
                  <button
                    type="button"
                    style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                    onClick={() => {
                      setCommentsOpen(false);
                      onClose();
                      navigate(`/u/${c.author.username}`);
                    }}
                  >
                    <RekaAvatar
                      src={c.author.resolvedAvatarUrl}
                      displayName={c.author.display_name}
                      username={c.author.username}
                      size={32}
                    />
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: '0.84rem' }}>@{c.author.username}</strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--mecnun-smoke-blue-gray)' }}>
                        {formatRelativeTurkishTime(c.created_at)}
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '2px 0 0',
                        fontSize: '0.88rem',
                        lineHeight: 1.4,
                        wordBreak: 'break-word',
                      }}
                    >
                      <MentionText
                        text={c.body}
                        onBeforeNavigate={() => {
                          setCommentsOpen(false);
                          onClose();
                        }}
                      />
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      className="icon-action-btn"
                      style={{ width: 32, height: 32, color: 'var(--status-error)' }}
                      onClick={() => void handleDeleteStoryComment(c.id)}
                      aria-label="Yorumu sil"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <MentionSuggestionsBar
            value={commentBody}
            caretPos={commentCaret}
            onSelect={(nextVal, nextPos) => {
              setCommentBody(nextVal);
              setCommentCaret(nextPos);
            }}
          />

          <form className="comment-composer" onSubmit={handleSubmitComment}>
            <input
              type="text"
              className="field-input"
              style={{ minHeight: 44, padding: '10px 14px' }}
              placeholder="Hikâyeye yorum yaz... (@kullaniciadi)"
              maxLength={500}
              value={commentBody}
              onChange={(e) => {
                setCommentBody(e.target.value);
                setCommentCaret(e.target.selectionStart);
              }}
              onSelect={(e) => setCommentCaret(e.currentTarget.selectionStart)}
              disabled={sendingComment}
            />
            <button
              type="submit"
              className="icon-action-btn"
              style={{
                backgroundColor: 'var(--mecnun-steel-blue-gray)',
                color: 'var(--mecnun-ice-white)',
                flexShrink: 0,
              }}
              disabled={!commentBody.trim() || sendingComment}
              aria-label="Yorumu gönder"
            >
              {sendingComment ? (
                <Loader2 size={18} className="spin" aria-hidden="true" />
              ) : (
                <Send size={18} aria-hidden="true" />
              )}
            </button>
          </form>
        </div>
      </BottomSheet>

      {/* Hikâyeye Direkt Mesaj Yanıtı */}
      <BottomSheet
        open={replyOpen}
        onClose={() => {
          setReplyOpen(false);
          setPaused(false);
        }}
        title={`@${currentGroup.author.username} kişisine yanıt ver`}
      >
        <form
          className="comment-composer"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user || !replyText.trim() || sendingReply) return;
            setSendingReply(true);
            try {
              const convId = await createOrGetDirectConversation(currentGroup.author.id);
              await sendChatMessage({
                conversationId: convId,
                senderId: user.id,
                messageType: 'reka_content',
                body: replyText.trim(),
                sharedContentType: 'story',
                sharedContentId: currentStory.id,
                metadata: { story_author: currentGroup.author.username },
              });
              setReplyText('');
              setReplyOpen(false);
              setPaused(false);
              showToast('Hikâye yanıtın direkt mesaja gönderildi.');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
            } finally {
              setSendingReply(false);
            }
          }}
        >
          <input
            type="text"
            className="field-input"
            style={{ minHeight: 44, padding: '10px 14px' }}
            placeholder="Hikâyeye direkt mesaj yaz..."
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            disabled={sendingReply}
            autoFocus
          />
          <button
            type="submit"
            className="icon-action-btn"
            style={{
              backgroundColor: 'var(--mecnun-steel-blue-gray)',
              color: 'var(--mecnun-ice-white)',
              flexShrink: 0,
            }}
            disabled={!replyText.trim() || sendingReply}
            aria-label="Yanıtı gönder"
          >
            {sendingReply ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
          </button>
        </form>
      </BottomSheet>

      {/* Hikâyeyi Sohbette Paylaş */}
      <ShareToChatSheet
        open={shareStoryOpen}
        contentType="story"
        contentId={currentStory.id}
        titlePreview={`@${currentGroup.author.username} hikâyesi`}
        onClose={() => {
          setShareStoryOpen(false);
          setPaused(false);
        }}
        onShared={() => showToast('Hikâye sohbette paylaşıldı.')}
      />

      {/* Öne Çıkanlara Ekle Alt Sayfası */}
      {user && (
        <AddToHighlightSheet
          open={highlightSheetOpen}
          userId={user.id}
          story={currentStory}
          onClose={() => {
            setHighlightSheetOpen(false);
            setPaused(false);
          }}
          onChanged={(msg) => showToast(msg)}
        />
      )}

      {/* Kendi Hikâyesi "Daha Fazla" Alt Menüsü */}
      {ownOptionsOpen && (
        <div
          className="story-dark-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Hikâye seçenekleri"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOwnOptionsOpen(false);
              setPaused(false);
            }
          }}
        >
          <div className="story-dark-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="story-dark-sheet-handle" />

            {!archiveTipDismissed && (
              <div className="story-dark-tip-banner">
                <History size={20} color="#E6EEF2" aria-hidden="true" />
                <span>Hikâyeleri aktifken arşivle.</span>
                <button
                  type="button"
                  className="story-dark-tip-close"
                  onClick={() => setArchiveTipDismissed(true)}
                  aria-label="Bilgiyi kapat"
                >
                  <X size={17} />
                </button>
              </div>
            )}

            <div className="story-dark-menu-list">
              <button
                type="button"
                className="story-dark-menu-item story-dark-menu-item--danger"
                onClick={() => void handleDeleteCurrentStory()}
                disabled={deleting}
              >
                {deleting ? <Loader2 size={18} className="spin" /> : <Trash2 size={18} />}
                <span>Sil</span>
              </button>

              <button
                type="button"
                className="story-dark-menu-item"
                onClick={handleOpenEditStory}
              >
                <Pencil size={18} />
                <span>Hikâyeyi düzenle</span>
              </button>

              <button
                type="button"
                className="story-dark-menu-item"
                onClick={() => void handleArchiveCurrentStory()}
                disabled={archiving}
              >
                {archiving ? <Loader2 size={18} className="spin" /> : <Archive size={18} />}
                <span>Arşivle</span>
              </button>

              <button
                type="button"
                className="story-dark-menu-item"
                onClick={() => void handleSaveStoryMedia()}
                disabled={savingMedia}
              >
                {savingMedia ? <Loader2 size={18} className="spin" /> : <Download size={18} />}
                <span>
                  {currentStory.media_type === 'video' ? 'Videoyu kaydet' : 'Fotoğrafı kaydet'}
                </span>
              </button>

              <button
                type="button"
                className="story-dark-menu-item"
                onClick={() => {
                  setOwnOptionsOpen(false);
                  setShareStoryOpen(true);
                }}
              >
                <Share2 size={18} />
                <span>Paylaş</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kendi Hikâyesini Düzenle Alt Sayfası */}
      <BottomSheet
        open={editStoryOpen}
        onClose={() => {
          setEditStoryOpen(false);
          setPaused(false);
        }}
        title="Hikâyeyi düzenle"
      >
        <form
          onSubmit={handleSaveEditStory}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div>
            <label
              htmlFor="story-edit-caption"
              style={{
                display: 'block',
                fontSize: '0.82rem',
                fontWeight: 700,
                marginBottom: 6,
                color: 'var(--mecnun-steel-blue-gray)',
              }}
            >
              Hikâye açıklaması
            </label>
            <input
              id="story-edit-caption"
              type="text"
              className="field-input"
              placeholder="Açıklama ekle..."
              maxLength={280}
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              disabled={savingEdit}
            />
          </div>

          <div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                marginBottom: 6,
                color: 'var(--mecnun-steel-blue-gray)',
              }}
            >
              Kimler görebilir?
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className={`story-audience-choice ${editAudience === 'everyone' ? 'story-audience-choice--active' : ''}`}
                onClick={() => setEditAudience('everyone')}
              >
                Herkes
              </button>
              <button
                type="button"
                className={`story-audience-choice ${editAudience === 'close_friends' ? 'story-audience-choice--close' : ''}`}
                onClick={() => setEditAudience('close_friends')}
              >
                <Star size={14} />
                Yakın Arkadaşlar
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', minHeight: 46 }}
            disabled={savingEdit}
          >
            {savingEdit ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
