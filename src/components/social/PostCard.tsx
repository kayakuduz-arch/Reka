import {
  Ban,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Folder,
  FolderPlus,
  Heart,
  MessageCircle,
  MessageSquareOff,
  MoreHorizontal,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Send,
  Sparkles,
  Trash2,
  User as UserIcon,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  deletePost,
  fetchActiveStoryGroups,
  muteUser,
  submitDraftBlock,
  submitDraftReport,
  toggleLike,
  toggleSavePost,
  updatePost,
} from '../../services/socialService';
import type { PostItem, StoryGroup } from '../../types/social';
import {
  REPOST_NOTE_MAX_CHARS,
  fetchPostRepostState,
  recordRepostAttributedLike,
  removeRepostAttributedLike,
  saveRepostNote,
  setPostRepost,
  type PostRepostEntry,
} from '../../services/repostService';
import {
  createSavedFolder,
  fetchSavedFolders,
  togglePostInSavedFolder,
  type SavedFolder,
} from '../../services/savedFoldersService';
import { formatRelativeTurkishTime, resolveAvatarUrl } from '../../utils/socialUtils';
import { AlertBanner } from '../AlertBanner';
import { Button } from '../Button';
import { TextField } from '../TextField';
import { BottomSheet } from './BottomSheet';
import { MentionSuggestionsBar } from './MentionSuggestionsBar';
import { MentionText } from './MentionText';
import { CreatorTextStyleTrigger } from './CreatorTextStylePicker';
import { hasCreatorFeatures } from '../../services/creatorService';
import {
  buildInlineCreatorTextCss,
  encodeCreatorTextStyle,
  parseCreatorTextStyle,
  stripCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../../utils/creatorTextStyleCodec';
import { RekaAvatar } from './RekaAvatar';
import { CreatorTickBadge } from './CreatorTickBadge';
import { StoryViewerModal } from './StoryViewerModal';
import { UniversalMusicPickerSheet } from './UniversalMusicPickerSheet';
import { ShareToChatSheet } from '../messaging/ShareToChatSheet';
import { notifyAudioStarted, registerAudioPlayer } from '../../services/messagingRealtime';
import type { NoteMusicTrack } from '../../types/messaging';
import { decodeMusicLabel, encodeMusicLabel } from '../../utils/musicCodec';
import {
  buildStoryTextStyle,
  getMediaFilter,
  getStoryAnimationClass,
} from '../../utils/mediaFilters';

export interface PostRepostContext {
  reposterId: string;
  reposterUsername: string;
  reposterDisplayName?: string;
  reposterAvatarUrl?: string | null;
  note?: string;
  musicLabel?: string;
}

interface PostCardProps {
  post: PostItem;
  onOpenComments: (post: PostItem) => void;
  onPostUpdated: (updated: PostItem) => void;
  onPostDeleted: (postId: string) => void;
  onPostInteracted?: (postId: string) => void;
  onAuthorHidden?: (authorId: string) => void;
  repostContext?: PostRepostContext;
  onRepostChanged?: (
    postId: string,
    reposted: boolean,
    note: string,
    musicLabel: string
  ) => void;
}

const REPOST_QUICK_EMOJIS = ['🔥', '❤️', '😂', '😍', '👏', '✨', '🙌', '💯'];

// Akışta gezinirken gönderi müziklerinin otomatik çalması için kullanıcı ses tercihi
let globalFeedMusicMuted = false;

export function PostCard({
  post,
  onOpenComments,
  onPostUpdated,
  onPostDeleted,
  onPostInteracted,
  onAuthorHidden,
  repostContext,
  onRepostChanged,
}: PostCardProps) {
  const { user, profile: myAuthProfile } = useAuth();
  const navigate = useNavigate();
  const postAudioId = useId();
  const cardRef = useRef<HTMLElement | null>(null);
  const decodedPostMusic = decodeMusicLabel(post.music_label);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const postAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return registerAudioPlayer(postAudioId, () => {
      postAudioRef.current?.pause();
      setMusicPlaying(false);
    });
  }, [postAudioId]);

  // Gönderi ekrana geldiğinde (IntersectionObserver >= %60) şarkıyı otomatik başlat, çıkınca duraklat
  useEffect(() => {
    const previewUrl = decodedPostMusic.track?.previewUrl;
    const node = cardRef.current;
    if (!previewUrl || !node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          if (globalFeedMusicMuted) return;
          if (!postAudioRef.current) {
            postAudioRef.current = new Audio();
            postAudioRef.current.loop = true;
          }
          if (postAudioRef.current.src !== previewUrl) {
            postAudioRef.current.src = previewUrl;
          }
          notifyAudioStarted(postAudioId);
          void postAudioRef.current
            .play()
            .then(() => setMusicPlaying(true))
            .catch(() => {
              // İlk dokunma öncesi tarayıcı otomatik oynatma engelinde sessizce bekle
              setMusicPlaying(false);
            });
        } else if (!entry.isIntersecting || entry.intersectionRatio < 0.35) {
          if (postAudioRef.current && !postAudioRef.current.paused) {
            postAudioRef.current.pause();
            setMusicPlaying(false);
          }
          if (repostAudioRef.current && !repostAudioRef.current.paused) {
            repostAudioRef.current.pause();
            setRepostAudioPlaying(false);
          }
        }
      },
      { threshold: [0.35, 0.62] }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      if (postAudioRef.current) {
        postAudioRef.current.pause();
        postAudioRef.current.src = '';
      }
    };
  }, [decodedPostMusic.track?.previewUrl, postAudioId]);

  const togglePostMusic = () => {
    const previewUrl = decodedPostMusic.track?.previewUrl;
    if (!previewUrl) return;
    if (musicPlaying) {
      globalFeedMusicMuted = true;
      postAudioRef.current?.pause();
      setMusicPlaying(false);
      return;
    }
    globalFeedMusicMuted = false;
    notifyAudioStarted(postAudioId);
    if (!postAudioRef.current) {
      postAudioRef.current = new Audio();
      postAudioRef.current.loop = true;
    }
    if (postAudioRef.current.src !== previewUrl) {
      postAudioRef.current.src = previewUrl;
    }
    void postAudioRef.current
      .play()
      .then(() => setMusicPlaying(true))
      .catch(() => setMusicPlaying(false));
  };

  const [activeSlide, setActiveSlide] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [heartBurst, setHeartBurst] = useState<{ key: number; x: number; y: number } | null>(null);
  const lastMediaTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const heartBurstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (heartBurstTimerRef.current) clearTimeout(heartBurstTimerRef.current);
    };
  }, []);

  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [authorStoryGroups, setAuthorStoryGroups] = useState<StoryGroup[] | null>(null);

  const [captionDraft, setCaptionDraft] = useState(
    () => parseCreatorTextStyle(post.caption).text
  );
  const [captionStyleDraft, setCaptionStyleDraft] = useState<CreatorInlineTextStyle>(
    () => parseCreatorTextStyle(post.caption).style || {}
  );
  const [captionCaret, setCaptionCaret] = useState<number | null>(null);
  const [locationDraft, setLocationDraft] = useState(post.location);
  const [reportReason, setReportReason] = useState('Spam veya yanıltıcı içerik');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Repost & Repost Notu & Repost Şarkısı durumu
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
  const repostAudioId = useId();
  const repostAudioRef = useRef<HTMLAudioElement | null>(null);
  const [repostAudioPlaying, setRepostAudioPlaying] = useState(false);

  useEffect(() => {
    const unregister = registerAudioPlayer(repostAudioId, () => {
      repostAudioRef.current?.pause();
      setRepostAudioPlaying(false);
    });
    return () => {
      unregister();
      if (repostAudioRef.current) {
        repostAudioRef.current.pause();
        repostAudioRef.current.src = '';
      }
    };
  }, [repostAudioId]);

  const toggleRepostMusicPreview = (previewUrl?: string | null) => {
    if (!previewUrl) return;
    if (repostAudioPlaying) {
      repostAudioRef.current?.pause();
      setRepostAudioPlaying(false);
      return;
    }
    notifyAudioStarted(repostAudioId);
    if (!repostAudioRef.current) {
      repostAudioRef.current = new Audio();
      repostAudioRef.current.loop = true;
    }
    if (repostAudioRef.current.src !== previewUrl) {
      repostAudioRef.current.src = previewUrl;
    }
    void repostAudioRef.current
      .play()
      .then(() => setRepostAudioPlaying(true))
      .catch(() => setRepostAudioPlaying(false));
  };

  // Kaydetme klasörleri (Bookmark tuşuna basılı tutunca açılır)
  const [saveFoldersOpen, setSaveFoldersOpen] = useState(false);
  const [saveFolders, setSaveFolders] = useState<SavedFolder[]>([]);
  const [saveFoldersLoading, setSaveFoldersLoading] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderBusy, setFolderBusy] = useState(false);
  const savePressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveLongPressFiredRef = useRef(false);

  useEffect(() => {
    if (!user) return;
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
  }, [post.id, user]);

  const isOwner = user?.id === post.author_id;

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3200);
  };

  const scrollToSlide = (idx: number) => {
    const clamped = Math.max(0, Math.min(post.media.length - 1, idx));
    setActiveSlide(clamped);
    onPostInteracted?.(post.id);
    if (trackRef.current) {
      trackRef.current.scrollTo({
        left: clamped * trackRef.current.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  const handleToggleLike = async () => {
    if (!user) return;
    onPostInteracted?.(post.id);
    const nextLiked = !post.likedByMe;
    const optimistic: PostItem = {
      ...post,
      likedByMe: nextLiked,
      likesCount: Math.max(0, post.likesCount + (nextLiked ? 1 : -1)),
    };
    onPostUpdated(optimistic);
    try {
      await toggleLike(user.id, post.id, post.likedByMe);
      // Başka birinin Repostlar sekmesinden girilip beğenildiyse o kişiye bildirim gönder
      if (repostContext && repostContext.reposterId !== user.id) {
        if (nextLiked) {
          void recordRepostAttributedLike(post.id, repostContext.reposterId, user.id);
        } else {
          void removeRepostAttributedLike(post.id, repostContext.reposterId, user.id);
        }
      }
    } catch {
      onPostUpdated(post);
      setActionError('Beğeni güncellenemedi. Bağlantını kontrol et.');
    }
  };

  const triggerDoubleTapLike = (relX = 50, relY = 50) => {
    setHeartBurst({ key: Date.now(), x: relX, y: relY });
    if (heartBurstTimerRef.current) clearTimeout(heartBurstTimerRef.current);
    heartBurstTimerRef.current = setTimeout(() => {
      setHeartBurst(null);
    }, 820);

    if (!post.likedByMe) {
      void handleToggleLike();
    }
  };

  const handleMediaStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="button"]')) return;

    const now = Date.now();
    const prev = lastMediaTapRef.current;
    const dx = Math.abs(e.clientX - prev.x);
    const dy = Math.abs(e.clientY - prev.y);

    if (now - prev.time <= 320 && dx < 44 && dy < 44) {
      lastMediaTapRef.current = { time: 0, x: 0, y: 0 };
      const rect = e.currentTarget.getBoundingClientRect();
      const relX =
        rect.width > 0
          ? Math.max(15, Math.min(85, ((e.clientX - rect.left) / rect.width) * 100))
          : 50;
      const relY =
        rect.height > 0
          ? Math.max(15, Math.min(85, ((e.clientY - rect.top) / rect.height) * 100))
          : 50;
      triggerDoubleTapLike(relX, relY);
      return;
    }

    lastMediaTapRef.current = { time: now, x: e.clientX, y: e.clientY };
  };

  const openRepostEditor = (noteInit: string, musicLabelInit: string) => {
    setRepostNoteDraft(noteInit);
    const decoded = decodeMusicLabel(musicLabelInit);
    setRepostMusicDraft(decoded.track);
    setRepostSheetOpen(true);
  };

  const handlePressRepost = async () => {
    if (!user || repostBusy) return;
    onPostInteracted?.(post.id);
    if (!repostedByMe) {
      // İlk tıklamada anında repostla ve görseldeki gibi not/şarkı balonu çıksın
      setRepostBusy(true);
      setRepostedByMe(true);
      setRepostsCount((c) => c + 1);
      try {
        await setPostRepost(post.id, user.id, true, '', '');
        setMyRepostNote('');
        setMyRepostMusicLabel('');
        onRepostChanged?.(post.id, true, '', '');
        showToast('Repostlandı! Sol alttan not veya şarkı ekleyebilirsin.');
      } catch {
        setRepostedByMe(false);
        setRepostsCount((c) => Math.max(0, c - 1));
        setActionError('Repost işlemi başarısız oldu.');
      } finally {
        setRepostBusy(false);
      }
      return;
    }

    // Zaten repostlanmışsa not/şarkı ekleme veya repostu kaldırma menüsünü aç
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
      onRepostChanged?.(post.id, true, saved.note, saved.musicLabel);
      showToast(
        saved.musicLabel && saved.note
          ? 'Repost notun ve şarkın kaydedildi.'
          : saved.musicLabel
            ? 'Repost şarkın kaydedildi.'
            : saved.note
              ? 'Repost notun kaydedildi.'
              : 'Repost güncellendi.'
      );
    } catch {
      setActionError('Repost kaydedilemedi.');
    } finally {
      setRepostBusy(false);
    }
  };

  const handleRemoveRepost = async () => {
    if (!user || repostBusy) return;
    setRepostBusy(true);
    try {
      repostAudioRef.current?.pause();
      setRepostAudioPlaying(false);
      await setPostRepost(post.id, user.id, false, '', '');
      setRepostedByMe(false);
      setMyRepostNote('');
      setMyRepostMusicLabel('');
      setRepostsCount((c) => Math.max(0, c - 1));
      if (featuredRepost?.userId === user.id) {
        setFeaturedRepost(null);
      }
      setRepostSheetOpen(false);
      onRepostChanged?.(post.id, false, '', '');
      showToast('Repost kaldırıldı.');
    } catch {
      setActionError('Repost kaldırılamadı.');
    } finally {
      setRepostBusy(false);
    }
  };

  const handleToggleSave = async () => {
    if (!user) return;
    onPostInteracted?.(post.id);
    const nextSaved = !post.savedByMe;
    onPostUpdated({ ...post, savedByMe: nextSaved });
    try {
      await toggleSavePost(user.id, post.id, post.savedByMe);
      showToast(nextSaved ? 'Genel klasörüne kaydedildi.' : 'Kayıtlardan çıkarıldı.');
    } catch {
      onPostUpdated(post);
      setActionError('Kaydetme işlemi başarısız oldu.');
    }
  };

  const openSaveFoldersSheet = async () => {
    if (!user) return;
    setSaveFoldersOpen(true);
    setCreatingFolder(false);
    setNewFolderName('');
    setSaveFoldersLoading(true);
    try {
      // Basılı tutunca henüz kaydedilmemişse önce Genel'e kaydet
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

  const clearSavePressTimer = () => {
    if (savePressTimerRef.current) {
      clearTimeout(savePressTimerRef.current);
      savePressTimerRef.current = null;
    }
  };

  const handleSavePointerDown = () => {
    saveLongPressFiredRef.current = false;
    clearSavePressTimer();
    savePressTimerRef.current = setTimeout(() => {
      saveLongPressFiredRef.current = true;
      void openSaveFoldersSheet();
    }, 420);
  };

  const handleTogglePostFolder = async (folder: SavedFolder) => {
    if (!user || folderBusy) return;
    setFolderBusy(true);
    try {
      if (!post.savedByMe) {
        onPostUpdated({ ...post, savedByMe: true });
        await toggleSavePost(user.id, post.id, false).catch(() => {});
      }
      const included = await togglePostInSavedFolder(user.id, folder.id, post.id);
      setSaveFolders((prev) =>
        prev.map((f) => {
          if (f.id !== folder.id) return f;
          return {
            ...f,
            postIds: included
              ? f.postIds.includes(post.id)
                ? f.postIds
                : [post.id, ...f.postIds]
              : f.postIds.filter((id) => id !== post.id),
          };
        })
      );
      showToast(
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
      if (!post.savedByMe) {
        onPostUpdated({ ...post, savedByMe: true });
        await toggleSavePost(user.id, post.id, false).catch(() => {});
      }
      const created = await createSavedFolder(user.id, newFolderName.trim(), post.id);
      setSaveFolders((prev) => [
        created,
        ...prev.filter((f) => f.id !== created.id),
      ]);
      setNewFolderName('');
      setCreatingFolder(false);
      showToast(`"${created.name}" klasörü oluşturuldu ve gönderi eklendi.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Klasör oluşturulamadı.');
    } finally {
      setFolderBusy(false);
    }
  };

  const handleToggleComments = async () => {
    setBusy(true);
    try {
      const nextDisabled = !post.comments_disabled;
      await updatePost(post.id, { commentsDisabled: nextDisabled });
      onPostUpdated({ ...post, comments_disabled: nextDisabled });
      setMenuOpen(false);
      showToast(
        nextDisabled
          ? 'Bu gönderide yorumlar kapatıldı.'
          : 'Bu gönderide yorumlar açıldı.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      const encodedCaption = hasCreatorFeatures(myAuthProfile)
        ? encodeCreatorTextStyle(captionDraft.trim(), captionStyleDraft)
        : captionDraft.trim();
      await updatePost(post.id, {
        caption: encodedCaption,
        location: locationDraft,
      });
      onPostUpdated({
        ...post,
        caption: encodedCaption,
        location: locationDraft.trim(),
      });
      setEditOpen(false);
      showToast('Gönderi güncellendi.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gönderi düzenlenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await deletePost(
        post.id,
        post.media.map((m) => m.storage_path)
      );
      setDeleteConfirmOpen(false);
      onPostDeleted(post.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gönderi silinemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDraftReport = async (e: FormEvent) => {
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
      setReportOpen(false);
      onPostDeleted(post.id);
    } catch {
      showToast('Bildirim taslağı alındı.');
      setReportOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleMuteAuthor = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      await muteUser(user.id, post.author_id);
      setMenuOpen(false);
      onAuthorHidden?.(post.author_id);
      showToast(`@${post.author.username} sessize alındı.`);
    } catch {
      setMenuOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDraftBlock = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await submitDraftBlock({
        blockerId: user.id,
        blockedId: post.author_id,
      });
      setBlockOpen(false);
      onAuthorHidden?.(post.author_id);
    } catch {
      setBlockOpen(false);
      showToast('Engelleme taslağı alındı.');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = () => {
    onPostInteracted?.(post.id);
    setShareOpen(true);
  };

  const handleAvatarTap = async (targetUserId: string, targetUsername: string) => {
    if (user?.id) {
      try {
        const groups = await fetchActiveStoryGroups(user.id);
        const match = groups.find((g) => g.author.id === targetUserId);
        if (match && match.stories.length > 0) {
          setAuthorStoryGroups([match]);
          return;
        }
      } catch {
        // Hikâye yoksa profile git
      }
    }
    navigate(targetUserId === user?.id ? '/profile' : `/u/${targetUsername}`);
  };

  return (
    <article ref={cardRef} className="post-card">
      {/* Üst başlık (tek yazar veya ortak paylaşım / katkıda bulunanlar) */}
      <header className="post-header">
        <div className="post-author-link">
          {post.collaborators.length > 0 ? (
            <div className="collab-avatar-stack">
              <Link
                to={isOwner ? '/profile' : `/u/${post.author.username}`}
                className="collab-avatar-back"
              >
                <RekaAvatar
                  src={post.author.resolvedAvatarUrl}
                  displayName={post.author.display_name}
                  username={post.author.username}
                  size={30}
                />
              </Link>
              <Link
                to={
                  user?.id === post.collaborators[0].id
                    ? '/profile'
                    : `/u/${post.collaborators[0].username}`
                }
                className="collab-avatar-front"
              >
                <RekaAvatar
                  src={post.collaborators[0].resolvedAvatarUrl}
                  displayName={post.collaborators[0].display_name}
                  username={post.collaborators[0].username}
                  size={28}
                />
              </Link>
            </div>
          ) : (
            <button
              type="button"
              style={{
                border: 0,
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                display: 'inline-flex',
              }}
              onClick={() => void handleAvatarTap(post.author_id, post.author.username)}
              aria-label={`@${post.author.username} hikâyesini veya profilini aç`}
            >
              <RekaAvatar
                src={post.author.resolvedAvatarUrl}
                displayName={post.author.display_name}
                username={post.author.username}
                size={38}
              />
            </button>
          )}

          <div className="post-author-meta">
            <span className="post-author-username">
              <Link
                to={isOwner ? '/profile' : `/u/${post.author.username}`}
                className="reka-inline-name-with-tick"
              >
                @{post.author.username}
                <CreatorTickBadge
                  username={post.author.username}
                  accountType={post.author.account_type}
                  size={14}
                />
              </Link>
              {post.collaborators.length > 0 && (
                <>
                  {' '}
                  <span style={{ fontWeight: 500, color: 'var(--mecnun-smoke-blue-gray)' }}>
                    ve
                  </span>{' '}
                  <Link
                    to={
                      user?.id === post.collaborators[0].id
                        ? '/profile'
                        : `/u/${post.collaborators[0].username}`
                    }
                    className="reka-inline-name-with-tick"
                  >
                    @{post.collaborators[0].username}
                    <CreatorTickBadge
                      username={post.collaborators[0].username}
                      accountType={post.collaborators[0].account_type}
                      size={14}
                    />
                  </Link>
                  {post.collaborators.length > 1 && (
                    <span style={{ fontWeight: 500, color: 'var(--mecnun-smoke-blue-gray)' }}>
                      {' '}
                      +{post.collaborators.length - 1}
                    </span>
                  )}
                </>
              )}
            </span>
            <span className="post-author-sub" style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
              {decodedPostMusic.displayText ? (
                decodedPostMusic.track?.previewUrl ? (
                  <button
                    type="button"
                    className={`reka-playable-music-pill ${
                      musicPlaying ? 'reka-playable-music-pill--playing' : ''
                    }`}
                    onClick={togglePostMusic}
                    aria-label={musicPlaying ? 'Gönderi müziğini duraklat' : 'Gönderi müziğini oynat'}
                  >
                    {musicPlaying ? <Pause size={11} /> : <Play size={11} />}
                    <span>{decodedPostMusic.displayText}</span>
                  </button>
                ) : (
                  <>
                    <Music2 size={11} aria-hidden="true" />
                    <span>{decodedPostMusic.displayText} · </span>
                  </>
                )
              ) : null}
              {post.location ? `${post.location} · ` : ''}
              {formatRelativeTurkishTime(post.created_at)}
              {post.is_ai_generated ? (
                <>
                  {' · '}
                  <Sparkles size={11} aria-hidden="true" /> AI
                </>
              ) : null}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="icon-action-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Gönderi seçenekleri"
        >
          <MoreHorizontal size={20} aria-hidden="true" />
        </button>
      </header>

      {/* Görsel / Çoklu görsel karuseli */}
      {post.media.length > 0 && (
        <div className="post-media-stage" onClick={handleMediaStageClick}>
          <div
            ref={trackRef}
            className="post-media-track"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth > 0) {
                const idx = Math.round(el.scrollLeft / el.clientWidth);
                if (idx !== activeSlide) setActiveSlide(idx);
              }
            }}
          >
            {post.media.map((media) => {
              const ratioClass =
                media.aspect_ratio === '1:1'
                  ? 'post-media-slide--square'
                  : media.aspect_ratio === '4:5'
                    ? 'post-media-slide--portrait'
                    : 'post-media-slide--original';

              return (
                <div
                  key={media.id}
                  className={`post-media-slide ${ratioClass}`}
                >
                  {media.media_type === 'video' ? (
                    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                      <video
                        src={media.publicUrl}
                        controls
                        playsInline
                        preload="metadata"
                        style={
                          post.extras?.reks?.filterName
                            ? {
                                filter: getMediaFilter(post.extras.reks.filterName).cssFilter,
                              }
                            : undefined
                        }
                      />
                      {post.extras?.reks?.filterName &&
                        getMediaFilter(post.extras.reks.filterName).overlayTint && (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              backgroundColor: getMediaFilter(post.extras.reks.filterName)
                                .overlayTint,
                              pointerEvents: 'none',
                            }}
                          />
                        )}
                      {(post.extras?.reks?.overlays || []).map((ov) => (
                        <div
                          key={ov.id}
                          className="story-element-chip"
                          style={{
                            left: `${ov.x}%`,
                            top: `${ov.y}%`,
                            pointerEvents: 'none',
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
                            <div style={{ fontSize: '2.2rem', lineHeight: 1 }}>{ov.text}</div>
                          ) : (
                            <div className="story-sticker-pill">
                              <span>
                                {ov.kind === 'mention'
                                  ? `@${(ov.text || '').replace(/^@/, '')}`
                                  : ov.text}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <img
                      src={media.publicUrl}
                      alt={post.caption || `@${post.author.username} gönderisi`}
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {heartBurst && (
            <div
              key={heartBurst.key}
              className="reka-double-tap-heart"
              style={{ left: `${heartBurst.x}%`, top: `${heartBurst.y}%` }}
              aria-hidden="true"
            >
              <Heart size={86} fill="#FF4B6E" color="#FF4B6E" strokeWidth={1.6} />
            </div>
          )}

          {post.media.length > 1 && (
            <>
              <span className="carousel-counter">
                {activeSlide + 1}/{post.media.length}
              </span>

              {activeSlide > 0 && (
                <button
                  type="button"
                  className="carousel-arrow carousel-arrow--left"
                  onClick={() => scrollToSlide(activeSlide - 1)}
                  aria-label="Önceki medya"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
              )}

              {activeSlide < post.media.length - 1 && (
                <button
                  type="button"
                  className="carousel-arrow carousel-arrow--right"
                  onClick={() => scrollToSlide(activeSlide + 1)}
                  aria-label="Sonraki medya"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              )}
            </>
          )}

          {/* Görseldeki gibi sol alt köşede Repost avatar + not/şarkı balonu */}
          {(() => {
            const isContextSelf = Boolean(
              repostContext && user && repostContext.reposterId === user.id
            );

            const renderRepostBubbleContent = (
              noteText: string,
              musicLabelRaw: string,
              fallbackText: string,
              isPrompt = false
            ) => {
              const decoded = decodeMusicLabel(musicLabelRaw);
              const hasMusic = Boolean(decoded.displayText);
              const hasNote = Boolean(noteText.trim());

              return (
                <div
                  className={`reka-post-repost-bubble ${
                    !hasMusic && !hasNote
                      ? isPrompt
                        ? 'reka-post-repost-bubble--prompt'
                        : 'reka-post-repost-bubble--muted'
                      : ''
                  }`}
                >
                  {hasMusic && (
                    <div className="reka-post-repost-music-row">
                      {decoded.track?.previewUrl ? (
                        <button
                          type="button"
                          className="reka-post-repost-music-play"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRepostMusicPreview(decoded.track?.previewUrl);
                          }}
                          aria-label={repostAudioPlaying ? 'Şarkıyı duraklat' : 'Şarkıyı çal'}
                        >
                          {repostAudioPlaying ? <Pause size={11} /> : <Play size={11} />}
                        </button>
                      ) : (
                        <Music2 size={12} color="#D9F1F7" aria-hidden="true" />
                      )}
                      <span className="reka-post-repost-music-text">
                        {decoded.track
                          ? `${decoded.track.title}${decoded.track.artist ? ` · ${decoded.track.artist}` : ''}`
                          : decoded.displayText}
                      </span>
                    </div>
                  )}
                  {hasNote ? (
                    <span>{noteText.trim()}</span>
                  ) : !hasMusic ? (
                    <span>{fallbackText}</span>
                  ) : null}
                </div>
              );
            };

            // 1) Başkasının Repostlar sekmesinden girildiyse o kişinin repost balonu
            if (repostContext && !isContextSelf) {
              return (
                <div className="reka-post-repost-overlay">
                  {renderRepostBubbleContent(
                    repostContext.note || '',
                    repostContext.musicLabel || '',
                    `@${repostContext.reposterUsername} repostladı`
                  )}
                  <div className="reka-post-repost-avatar-wrap">
                    <RekaAvatar
                      src={repostContext.reposterAvatarUrl || null}
                      displayName={repostContext.reposterDisplayName || repostContext.reposterUsername}
                      username={repostContext.reposterUsername}
                      size={38}
                      disablePhotoPreview
                    />
                    <span className="reka-post-repost-badge" aria-hidden="true">
                      <Repeat2 size={11} />
                    </span>
                  </div>
                </div>
              );
            }

            // 2) Kullanıcı bu gönderiyi kendi repostladıysa tıklanabilir not/şarkı balonu
            if (repostedByMe && user) {
              const myAvatarUrl = resolveAvatarUrl(myAuthProfile);
              const activeNote = (
                isContextSelf && repostContext?.note && !myRepostNote
                  ? repostContext.note
                  : myRepostNote
              ).trim();
              const activeMusic = (
                isContextSelf && repostContext?.musicLabel && !myRepostMusicLabel
                  ? repostContext.musicLabel
                  : myRepostMusicLabel
              ).trim();

              return (
                <div
                  className="reka-post-repost-overlay reka-post-repost-overlay--btn"
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    openRepostEditor(activeNote, activeMusic);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openRepostEditor(activeNote, activeMusic);
                    }
                  }}
                  aria-label="Repost notu veya şarkı ekle"
                >
                  {renderRepostBubbleContent(
                    activeNote,
                    activeMusic,
                    'Bir not veya şarkı bırak...',
                    true
                  )}
                  <span className="reka-post-repost-avatar-wrap">
                    <RekaAvatar
                      src={myAvatarUrl}
                      displayName={myAuthProfile?.display_name || myAuthProfile?.username}
                      username={myAuthProfile?.username || 'ben'}
                      size={38}
                      disablePhotoPreview
                    />
                    <span className="reka-post-repost-badge" aria-hidden="true">
                      <Repeat2 size={11} />
                    </span>
                  </span>
                </div>
              );
            }

            // 3) Başka birinin notlu veya şarkılı repost'u varsa göster
            if (
              featuredRepost &&
              (featuredRepost.note.trim() || featuredRepost.musicLabel.trim()) &&
              featuredRepost.reposter
            ) {
              return (
                <div className="reka-post-repost-overlay">
                  {renderRepostBubbleContent(
                    featuredRepost.note,
                    featuredRepost.musicLabel,
                    `@${featuredRepost.reposter.username} repostladı`
                  )}
                  <div className="reka-post-repost-avatar-wrap">
                    <RekaAvatar
                      src={featuredRepost.reposter.resolvedAvatarUrl}
                      displayName={featuredRepost.reposter.display_name}
                      username={featuredRepost.reposter.username}
                      size={38}
                      disablePhotoPreview
                    />
                    <span className="reka-post-repost-badge" aria-hidden="true">
                      <Repeat2 size={11} />
                    </span>
                  </div>
                </div>
              );
            }

            return null;
          })()}
        </div>
      )}

      {post.media.length > 1 && (
        <div className="carousel-dots" aria-hidden="true">
          {post.media.map((m, idx) => (
            <span
              key={m.id}
              className={`carousel-dot ${
                idx === activeSlide ? 'carousel-dot--active' : ''
              }`}
            />
          ))}
        </div>
      )}

      {/* Etkileşim çubuğu */}
      <div className="post-actions">
        <div className="post-actions-left">
          <button
            type="button"
            className="icon-action-btn"
            onClick={handleToggleLike}
            aria-label={post.likedByMe ? 'Beğeniyi kaldır' : 'Beğen'}
            aria-pressed={post.likedByMe}
          >
            <Heart
              size={22}
              fill={post.likedByMe ? '#5F6D78' : 'none'}
              color="#5F6D78"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            className="icon-action-btn"
            onClick={() => {
              onPostInteracted?.(post.id);
              onOpenComments(post);
            }}
            aria-label="Yorumları aç"
          >
            <MessageCircle size={22} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="icon-action-btn"
            onClick={handleShare}
            aria-label="Gönder"
          >
            <Send size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="reka-post-actions-right">
          <button
            type="button"
            className={`icon-action-btn reka-repost-action-btn ${
              repostedByMe ? 'reka-repost-action-btn--active' : ''
            }`}
            onClick={() => void handlePressRepost()}
            disabled={repostBusy}
            aria-label={repostedByMe ? 'Repost seçenekleri' : 'Repostla'}
            aria-pressed={repostedByMe}
          >
            <Repeat2
              size={21}
              color={repostedByMe ? '#3E6B84' : '#5F6D78'}
              strokeWidth={repostedByMe ? 2.4 : 2}
              aria-hidden="true"
            />
            {repostsCount > 0 && (
              <span className="reka-repost-count-num">{repostsCount}</span>
            )}
          </button>

          <button
            type="button"
            className="icon-action-btn"
            onPointerDown={handleSavePointerDown}
            onPointerUp={clearSavePressTimer}
            onPointerLeave={clearSavePressTimer}
            onPointerCancel={clearSavePressTimer}
            onContextMenu={(e) => {
              e.preventDefault();
              clearSavePressTimer();
              saveLongPressFiredRef.current = true;
              void openSaveFoldersSheet();
            }}
            onClick={() => {
              if (saveLongPressFiredRef.current) {
                saveLongPressFiredRef.current = false;
                return;
              }
              void handleToggleSave();
            }}
            aria-label={
              post.savedByMe
                ? 'Kayıttan çıkar (klasör seçmek için basılı tut)'
                : 'Kaydet (klasör seçmek için basılı tut)'
            }
            aria-pressed={post.savedByMe}
          >
            <Bookmark
              size={21}
              fill={post.savedByMe ? '#5F6D78' : 'none'}
              color="#5F6D78"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Beğeni sayısı (takip edilen kişi beğendiyse kişiselleştirilmiş), açıklama, anket/istem ve yorumlar */}
      <div className="post-body">
        {post.likesCount > 0 && (
          <p
            className="post-likes-text"
            style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
          >
            {post.followedLiker ? (
              <>
                <RekaAvatar
                  src={post.followedLiker.resolvedAvatarUrl}
                  displayName={post.followedLiker.display_name}
                  username={post.followedLiker.username}
                  size={20}
                />
                <span style={{ fontWeight: 500 }}>
                  <Link
                    to={`/u/${post.followedLiker.username}`}
                    style={{ fontWeight: 700 }}
                  >
                    @{post.followedLiker.username}
                  </Link>
                  {post.likesCount > 1
                    ? ` ve ${post.likesCount - 1} kişi daha beğendi`
                    : ' beğendi'}
                </span>
              </>
            ) : (
              <span>{post.likesCount} beğeni</span>
            )}
          </p>
        )}

        {post.caption && (
          <p className="post-caption">
            <Link
              to={isOwner ? '/profile' : `/u/${post.author.username}`}
              className="post-caption-author"
            >
              @{post.author.username}
            </Link>
            <MentionText text={post.caption} />
          </p>
        )}

        {post.extras?.poll && (
          <div className="story-poll-card" style={{ boxShadow: 'none', marginTop: 4 }}>
            <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
              {post.extras.poll.question}
            </div>
            <div className="story-poll-options">
              <div className="story-poll-opt">{post.extras.poll.optionA}</div>
              <div className="story-poll-opt">{post.extras.poll.optionB}</div>
            </div>
          </div>
        )}

        {post.extras?.prompt && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 12,
              backgroundColor: 'rgba(217, 241, 247, 0.55)',
              border: '1px solid var(--mecnun-pale-sky)',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            İstem: {post.extras.prompt}
          </div>
        )}

        {post.comments_disabled ? (
          <span
            style={{
              fontSize: '0.8rem',
              color: 'var(--mecnun-smoke-blue-gray)',
            }}
          >
            Bu gönderide yorumlar kapalı
          </span>
        ) : (
          <button
            type="button"
            className="post-comments-trigger"
            onClick={() => onOpenComments(post)}
          >
            {post.commentsCount > 0
              ? `${post.commentsCount} yorumun tümünü gör`
              : 'Yorum ekle...'}
          </button>
        )}

        {toast && <AlertBanner variant="info">{toast}</AlertBanner>}
        {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}
      </div>

      {/* Üç nokta menüsü */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Gönderi seçenekleri"
      >
        <div className="sheet-menu-list">
          {isOwner ? (
            <>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  const parsed = parseCreatorTextStyle(post.caption);
                  setCaptionDraft(parsed.text);
                  setCaptionStyleDraft(parsed.style || {});
                  setLocationDraft(post.location);
                  setMenuOpen(false);
                  setEditOpen(true);
                }}
              >
                <Pencil size={18} aria-hidden="true" />
                <span>Gönderiyi düzenle</span>
              </button>

              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => void handleToggleComments()}
                disabled={busy}
              >
                <MessageSquareOff size={18} aria-hidden="true" />
                <span>
                  {post.comments_disabled ? 'Yorumları aç' : 'Yorumları kapat'}
                </span>
              </button>

              <button
                type="button"
                className="sheet-menu-item sheet-menu-item--danger"
                onClick={() => {
                  setMenuOpen(false);
                  setDeleteConfirmOpen(true);
                }}
              >
                <Trash2 size={18} aria-hidden="true" />
                <span>Gönderiyi sil</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  navigate(`/u/${post.author.username}`);
                }}
              >
                <UserIcon size={18} aria-hidden="true" />
                <span>Profiline git (@{post.author.username})</span>
              </button>

              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => void handleMuteAuthor()}
                disabled={busy}
              >
                <VolumeX size={18} aria-hidden="true" />
                <span>Hesabı sessize al (@{post.author.username})</span>
              </button>

              <button
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setReportOpen(true);
                }}
              >
                <Flag size={18} aria-hidden="true" />
                <span>Gönderiyi bildir</span>
              </button>

              <button
                type="button"
                className="sheet-menu-item sheet-menu-item--danger"
                onClick={() => {
                  setMenuOpen(false);
                  setBlockOpen(true);
                }}
              >
                <Ban size={18} aria-hidden="true" />
                <span>Kullanıcıyı engelle</span>
              </button>
            </>
          )}
        </div>
      </BottomSheet>

      {/* Düzenleme modalı */}
      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Gönderiyi düzenle"
      >
        <form className="auth-form" onSubmit={handleSaveEdit}>
          <div className="field-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label className="field-label" htmlFor={`edit-caption-${post.id}`}>
                Açıklama
              </label>
              <CreatorTextStyleTrigger
                compact
                enabled={hasCreatorFeatures(myAuthProfile)}
                styleValue={captionStyleDraft}
                onChange={setCaptionStyleDraft}
                sampleText={captionDraft}
                title="Açıklama Yazı Stili, Renk & Efekt"
              />
            </div>
            <MentionSuggestionsBar
              value={captionDraft}
              caretPos={captionCaret}
              onSelect={(nextVal, nextPos) => {
                setCaptionDraft(nextVal);
                setCaptionCaret(nextPos);
              }}
            />
            <textarea
              id={`edit-caption-${post.id}`}
              className="reka-textarea"
              style={buildInlineCreatorTextCss(captionStyleDraft)}
              value={captionDraft}
              onChange={(e) => {
                setCaptionDraft(e.target.value);
                setCaptionCaret(e.target.selectionStart);
              }}
              onSelect={(e) => setCaptionCaret(e.currentTarget.selectionStart)}
              placeholder="Bir şeyler yaz... (@kullaniciadi ile bahset)"
              disabled={busy}
            />
          </div>
          <TextField
            label="Konum"
            value={locationDraft}
            onChange={(e) => setLocationDraft(e.target.value)}
            placeholder="Örn. İstanbul, Kadıköy"
            disabled={busy}
          />
          <Button type="submit" variant="primary" loading={busy} loadingText="Kaydediliyor...">
            Değişiklikleri kaydet
          </Button>
        </form>
      </BottomSheet>

      {/* Silme onayı */}
      <BottomSheet
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Gönderiyi sil"
      >
        <p className="auth-subtitle">
          Bu gönderiyi ve bağlı medyaları kalıcı olarak silmek istediğinden emin misin?
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Button
            variant="primary"
            style={{ backgroundColor: 'var(--status-error)' }}
            onClick={handleConfirmDelete}
            loading={busy}
            loadingText="Siliniyor..."
          >
            Evet, gönderiyi sil
          </Button>
          <Button
            variant="secondary"
            onClick={() => setDeleteConfirmOpen(false)}
            disabled={busy}
          >
            Vazgeç
          </Button>
        </div>
      </BottomSheet>

      {/* Güvenli taslak bildirme akışı */}
      <BottomSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Gönderiyi bildir (Taslak akış)"
      >
        <form className="auth-form" onSubmit={handleDraftReport}>
          <AlertBanner variant="info">
            Bu sürümde bildirimler hiçbir içeriği silmeden güvenli inceleme taslağı
            olarak kaydedilir.
          </AlertBanner>
          <div className="chip-row">
            {[
              'Spam veya yanıltıcı içerik',
              'Rahatsız edici davranış',
              'Uygunsuz görsel',
              'Diğer',
            ].map((reason) => (
              <button
                key={reason}
                type="button"
                className={`chip-btn ${
                  reportReason === reason ? 'chip-btn--active' : ''
                }`}
                onClick={() => setReportReason(reason)}
              >
                {reason}
              </button>
            ))}
          </div>
          <Button type="submit" variant="primary" loading={busy}>
            Bildirimi kaydet
          </Button>
        </form>
      </BottomSheet>

      {/* Güvenli taslak engelleme akışı */}
      <BottomSheet
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        title={`@${post.author.username} kullanıcısını engelle`}
      >
        <AlertBanner variant="info">
          Bu sürümde engelleme işlemi mevcut gönderi veya verilerde kayıp oluşturmadan
          güvenli taslak kaydı olarak saklanır.
        </AlertBanner>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Button
            variant="primary"
            style={{ backgroundColor: 'var(--status-error)' }}
            onClick={handleDraftBlock}
            loading={busy}
          >
            Engelleme taslağını kaydet
          </Button>
          <Button
            variant="secondary"
            onClick={() => setBlockOpen(false)}
            disabled={busy}
          >
            Vazgeç
          </Button>
        </div>
      </BottomSheet>
      <ShareToChatSheet
        open={shareOpen}
        contentType="post"
        contentId={post.id}
        titlePreview={`@${post.author.username} gönderisi${
          stripCreatorTextStyle(post.caption)
            ? `: ${stripCreatorTextStyle(post.caption).slice(0, 60)}`
            : ''
        }`}
        storySharePost={{
          postId: post.id,
          authorUsername: post.author.username,
          authorDisplayName: post.author.display_name,
          authorAvatarUrl: post.author.resolvedAvatarUrl,
          mediaUrl: post.media[0]?.publicUrl || '',
          mediaType: post.media[0]?.media_type || 'image',
          caption: post.caption || '',
          musicLabel: post.music_label || '',
        }}
        onClose={() => setShareOpen(false)}
        onShared={(count) =>
          showToast(
            count > 1 ? `Gönderi ${count} sohbete gönderildi.` : 'Gönderi sohbette paylaşıldı.'
          )
        }
      />
      {/* Kaydetme tuşuna basılı tutunca açılan "Klasöre ekle" penceresi */}
      <BottomSheet
        open={saveFoldersOpen}
        onClose={() => {
          setSaveFoldersOpen(false);
          setCreatingFolder(false);
        }}
        title="Klasöre ekle"
      >
        <div className="reka-save-folder-sheet">
          {/* Üst satır: Yeni klasör aksiyonu + Genel (Kaydedildi) özeti */}
          <div className="reka-save-folder-head">
            <span className="reka-save-folder-head-label">Klasörler</span>
            <button
              type="button"
              className="reka-save-folder-new-link"
              onClick={() => setCreatingFolder((v) => !v)}
            >
              {creatingFolder ? 'Vazgeç' : 'Yeni klasör'}
            </button>
          </div>

          <div className="reka-save-folder-general-row">
            <div className="reka-save-folder-thumb">
              {post.media[0]?.media_type === 'video' ? (
                <video src={post.media[0].publicUrl} muted playsInline preload="metadata" />
              ) : post.media[0] ? (
                <img src={post.media[0].publicUrl} alt="" />
              ) : (
                <Bookmark size={18} color="#5F6D78" />
              )}
            </div>
            <div className="reka-save-folder-meta">
              <div className="reka-save-folder-title">
                {post.savedByMe ? 'Kaydedildi · Genel' : 'Genel'}
              </div>
              <div className="reka-save-folder-sub">Gizli · Tüm kaydedilenler</div>
            </div>
            <button
              type="button"
              className="reka-save-folder-check-btn"
              onClick={() => void handleToggleSave()}
              aria-label={post.savedByMe ? 'Genel kayıtlardan çıkar' : 'Genel klasörüne kaydet'}
            >
              <CheckCircle2
                size={22}
                fill={post.savedByMe ? '#5F6D78' : 'none'}
                color={post.savedByMe ? '#F4F8FA' : '#7D8D99'}
              />
            </button>
          </div>

          {/* Inline yeni klasör oluşturma formu */}
          {creatingFolder && (
            <form
              onSubmit={(e) => void handleCreateFolderAndAdd(e)}
              className="reka-save-folder-create-form"
            >
              <input
                type="text"
                className="field-input"
                maxLength={40}
                placeholder="Klasör adı (örn. İlham, Tarifler)..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                autoFocus
                disabled={folderBusy}
              />
              <Button
                type="submit"
                variant="primary"
                loading={folderBusy}
                loadingText="Ekleniyor..."
                disabled={!newFolderName.trim()}
              >
                Klasör oluştur ve ekle
              </Button>
            </form>
          )}

          {/* Özel Klasörler Listesi veya Boş Klasör Durumu */}
          {saveFoldersLoading ? (
            <p className="auth-subtitle" style={{ textAlign: 'center', padding: '14px 0' }}>
              Klasörler yükleniyor...
            </p>
          ) : saveFolders.length > 0 ? (
            <div className="reka-save-folder-list">
              {saveFolders.map((folder) => {
                const inFolder = folder.postIds.includes(post.id);
                return (
                  <button
                    key={folder.id}
                    type="button"
                    className={`reka-save-folder-item ${
                      inFolder ? 'reka-save-folder-item--active' : ''
                    }`}
                    disabled={folderBusy}
                    onClick={() => void handleTogglePostFolder(folder)}
                  >
                    <span className="reka-save-folder-icon">
                      <Folder size={18} />
                    </span>
                    <span className="reka-save-folder-meta">
                      <span className="reka-save-folder-title">{folder.name}</span>
                      <span className="reka-save-folder-sub">
                        {folder.postIds.length} gönderi
                      </span>
                    </span>
                    <span className="reka-save-folder-state">
                      {inFolder ? <Check size={17} /> : <Plus size={17} />}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : !creatingFolder ? (
            <div className="reka-save-folder-empty">
              <div className="reka-save-folder-empty-icon">
                <FolderPlus size={30} color="#5F6D78" />
              </div>
              <h3 className="reka-save-folder-empty-title">
                Kaydettiğin gönderileri düzenle
              </h3>
              <p className="reka-save-folder-empty-text">
                Klasörler, gönderilerini ortak temalar altında organize etmene yardımcı olur.
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => setCreatingFolder(true)}
              >
                Klasör oluştur
              </Button>
            </div>
          ) : null}
        </div>
      </BottomSheet>

      {/* Repost notu ekleme / düzenleme / kaldırma penceresi */}
      <BottomSheet
        open={repostSheetOpen}
        onClose={() => setRepostSheetOpen(false)}
        title="Repost ve Not"
      >
        <form
          onSubmit={(e) => void handleSaveRepostNote(e)}
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <p className="auth-subtitle" style={{ margin: 0, fontSize: '0.84rem' }}>
            Bu paylaşımı repostladın. İstersen profilindeki Repostlar sekmesinde ve
            gönderinin üzerinde görünecek kısa bir not veya ifade bırakabilirsin.
          </p>

          <div className="reka-repost-emoji-row" role="group" aria-label="Hızlı ifadeler">
            {REPOST_QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                className="reka-repost-emoji-chip"
                onClick={() =>
                  setRepostNoteDraft((prev) =>
                    `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${em}`.slice(
                      0,
                      REPOST_NOTE_MAX_CHARS
                    )
                  )
                }
              >
                {em}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <input
              type="text"
              className="field-input"
              maxLength={REPOST_NOTE_MAX_CHARS}
              placeholder="Bir not veya ifade bırak..."
              value={repostNoteDraft}
              onChange={(e) =>
                setRepostNoteDraft(e.target.value.slice(0, REPOST_NOTE_MAX_CHARS))
              }
              disabled={repostBusy}
            />
            <span
              style={{
                alignSelf: 'flex-end',
                fontSize: '0.72rem',
                color: '#7D8D99',
              }}
            >
              {repostNoteDraft.length}/{REPOST_NOTE_MAX_CHARS}
            </span>
          </div>

          {/* Reposta şarkı ekleme / değiştirme / kaldırma alanı */}
          {repostMusicDraft ? (
            <div className="reka-repost-music-card">
              {repostMusicDraft.coverUrl ? (
                <img
                  src={repostMusicDraft.coverUrl}
                  alt=""
                  className="reka-repost-music-cover"
                />
              ) : (
                <span className="reka-repost-music-cover-placeholder">
                  <Music2 size={18} color="#5F6D78" />
                </span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="reka-repost-music-card-title">{repostMusicDraft.title}</div>
                <div className="reka-repost-music-card-artist">
                  {repostMusicDraft.artist}
                </div>
              </div>
              <button
                type="button"
                className="reka-repost-music-change-btn"
                onClick={() => setRepostMusicPickerOpen(true)}
              >
                Değiştir
              </button>
              <button
                type="button"
                className="icon-action-btn"
                style={{ width: 30, height: 30 }}
                aria-label="Şarkıyı kaldır"
                onClick={() => setRepostMusicDraft(null)}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="reka-repost-add-music-btn"
              onClick={() => setRepostMusicPickerOpen(true)}
              disabled={repostBusy}
            >
              <Music2 size={17} />
              <span>Reposta şarkı ekle</span>
            </button>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={repostBusy}
            loadingText="Kaydediliyor..."
          >
            Kaydet
          </Button>

          <Button
            type="button"
            variant="secondary"
            disabled={repostBusy}
            onClick={() => void handleRemoveRepost()}
            style={{ color: '#A33E4B', borderColor: 'rgba(163, 62, 75, 0.35)' }}
          >
            Repostu kaldır
          </Button>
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
        onRemoveTrack={() => {
          setRepostMusicDraft(null);
          setRepostMusicPickerOpen(false);
        }}
        title="Reposta Şarkı Ekle"
      />

      {authorStoryGroups && authorStoryGroups.length > 0 && (
        <StoryViewerModal
          groups={authorStoryGroups}
          initialGroupIndex={0}
          onClose={() => setAuthorStoryGroups(null)}
          onStoriesChanged={() => {}}
        />
      )}
    </article>
  );
}
