import {
  Archive,
  ArrowLeft,
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Folder,
  FolderPlus,
  Gamepad2,
  Globe,
  Grid3X3,
  Heart,
  ImagePlus,
  Languages,
  Layers,
  Loader2,
  LogOut,
  MessageCircle,
  Mic,
  Moon,
  Music2,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  PlusSquare,
  Repeat2,
  Send,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useAppTheme } from '../context/ThemeContext';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { AccountSwitcherSheet } from '../components/social/AccountSwitcherSheet';
import { BottomSheet } from '../components/social/BottomSheet';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { MediaDevicesSettingsModal } from '../components/social/MediaDevicesSettingsModal';
import { NotificationPreferencesModal } from '../components/social/NotificationPreferencesModal';
import { CallHistoryModal } from '../components/messaging/CallHistoryModal';
import { CompactVoicePlayer } from '../components/messaging/CompactVoicePlayer';
import { VideoNoteBubble } from '../components/messaging/VideoNoteBubble';
import { MentionText } from '../components/social/MentionText';
import {
  encodeCreatorTextStyle,
  parseCreatorTextStyle,
} from '../utils/creatorTextStyleCodec';
import { PostCard, type PostRepostContext } from '../components/social/PostCard';
import { ProfilePhotoGalleryModal } from '../components/social/ProfilePhotoGalleryModal';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { getAvatarFrameById, getBannerFrameById } from '../services/profileFrames';
import { FramedBannerMedia } from '../components/social/FramedBannerMedia';
import {
  fetchMyCreatorApplications,
  hasCreatorFeatures,
  isAdminAccount,
  isCreatorAccount,
  type CreatorApplicationStatus,
} from '../services/creatorService';
import {
  fetchPublicCommunities,
  fetchUserPinnedLinks,
  fetchUserPlaylists,
  joinPublicCommunity,
  PINNED_LINK_PLATFORMS,
  type CreatorCommunityInfo,
  type CreatorPinnedLink,
  type CreatorPlaylist,
} from '../services/creatorStudioService';
import {
  fetchBilliardsPlayerStats,
  formatBilliardsErrorMessage,
  supabaseBilliardsTransport,
} from '../services/billiardsService';
import type { BilliardsPlayerStats } from '../games/billiards/types';
import {
  createChessInvite,
  fetchChessPlayerStats,
  formatChessErrorMessage,
} from '../services/chessService';
import {
  CHESS_TIME_CONTROLS,
  type ChessPlayerStats,
  type ChessTimeControlSeconds,
} from '../games/chess/types';
import {
  createBackgammonInvite,
  fetchBackgammonPlayerStats,
  formatBackgammonErrorMessage,
} from '../services/backgammonService';
import type { BackgammonPlayerStats } from '../games/backgammon/types';
import {
  createUnoRoom,
  fetchUnoPlayerStats,
  formatUnoErrorMessage,
} from '../services/unoService';
import {
  createLiarCafeRoom,
  formatLiarCafeErrorMessage,
} from '../services/liarCafeService';
import {
  createDrawGuessRoom,
  formatDrawGuessErrorMessage,
} from '../services/drawGuessService';
import { DRAWGUESS_DEFAULT_CATEGORY_IDS } from '../games/drawguess/wordbank';
import {
  createMoleRoom,
  formatMoleErrorMessage,
  invitePlayerToMoleRoom,
} from '../services/moleService';
import {
  createEmojiGuessRoom,
  formatEmojiGuessErrorMessage,
  invitePlayerToEmojiGuessRoom,
} from '../services/emojiGuessService';
import type { UnoPlayerStats } from '../games/uno/types';
import { ShareToChatSheet } from '../components/messaging/ShareToChatSheet';
import {
  HighlightCoverThumb,
  HighlightEditorModal,
  HighlightViewerModal,
} from '../components/social/HighlightModals';
import { StoryViewerModal } from '../components/social/StoryViewerModal';
import { useLanguage } from '../context/LanguageContext';
import { APP_LANGUAGES, getLanguageInfo } from '../services/translationService';
import {
  MAX_HIGHLIGHTS_PER_USER,
  deleteHighlight,
  fetchUserHighlights,
} from '../services/highlightsService';
import { notifyAudioStarted, registerAudioPlayer } from '../services/messagingRealtime';
import {
  createOrGetDirectConversation,
  deleteMyNote,
  fetchActiveNotes,
  sendChatMessage,
} from '../services/messagingService';
import type { NoteItem } from '../types/messaging';
import { decodeMusicLabel } from '../utils/musicCodec';
import {
  getNoteColorTheme,
  getNoteFontStyle,
  getNoteRichMeta,
  hasRealMusicTrack,
} from '../utils/richNoteStyles';
import {
  formatDecorativeReksViews,
  formatRelativeTurkishTime,
  formatTurkishArchiveDate,
  isReksPost,
} from '../utils/socialUtils';
import { getMediaFilter } from '../utils/mediaFilters';
import {
  fetchUserReposts,
  type UserRepostFeedItem,
} from '../services/repostService';
import {
  createSavedFolder,
  deleteSavedFolder,
  fetchMutualFollowers,
  fetchSavedFolders,
  fetchUserLikedPosts,
  type SavedFolder,
} from '../services/savedFoldersService';
import {
  cancelFollowRequest,
  fetchArchivedStories,
  fetchProfileWithStats,
  fetchSavedPosts,
  fetchTaggedPosts,
  fetchUserActiveStoryGroup,
  fetchUserPosts,
  followOrRequestUser,
  unfollowUser,
} from '../services/socialService';
import type {
  PostItem,
  ProfileSummary,
  ProfileWithStats,
  StoryGroup,
  StoryHighlight,
  StoryItem,
} from '../types/social';
import { getScreenCache, setScreenCache } from '../utils/screenCache';
import {
  createRacingRoom,
  fetchUserLiveRacingStatus,
  formatRacingErrorMessage,
} from '../services/racingService';
import { getTrackSpec } from '../games/racing/catalog/tracksCatalog';
import type { UserLiveRacingStatus } from '../games/racing/types';

interface ProfileScreenCache {
  profileData: ProfileWithStats;
  posts: PostItem[];
  repostItems: UserRepostFeedItem[];
  mutualFollowers: ProfileSummary[];
  userStoryGroups: StoryGroup[];
  profileNote: NoteItem | null;
  highlights: StoryHighlight[];
}

type ProfileTab = 'posts' | 'reks' | 'reposts' | 'playlists';

const BIO_COLLAPSE_CHARS = 210;

export function ProfileScreen() {
  const { username: routeUsername } = useParams<{ username?: string }>();
  const {
    user,
    profile: myAuthProfile,
    removeAccountFromDevice,
  } = useAuth();
  const {
    appLanguage,
    setAppLanguage,
    autoTranslateLanguage,
    setAutoTranslateLanguage,
  } = useLanguage();
  const navigate = useNavigate();

  const isOwnProfile =
    !routeUsername ||
    routeUsername.toLowerCase() === myAuthProfile?.username?.toLowerCase();

  const profileCacheKey = user?.id
    ? `profile:${user.id}:${isOwnProfile ? 'self' : (routeUsername || '').toLowerCase()}`
    : '';
  const initialCache = profileCacheKey
    ? getScreenCache<ProfileScreenCache>(profileCacheKey)
    : null;

  const [profileData, setProfileData] = useState<ProfileWithStats | null>(
    () => initialCache?.profileData || null
  );
  const [posts, setPosts] = useState<PostItem[]>(() => initialCache?.posts || []);
  const [savedPosts, setSavedPosts] = useState<PostItem[]>([]);
  const [savedFolders, setSavedFolders] = useState<SavedFolder[]>([]);
  const [likedPosts, setLikedPosts] = useState<PostItem[]>([]);
  const [taggedPosts, setTaggedPosts] = useState<PostItem[]>([]);
  const [repostItems, setRepostItems] = useState<UserRepostFeedItem[]>(
    () => initialCache?.repostItems || []
  );
  const [mutualFollowers, setMutualFollowers] = useState<ProfileSummary[]>(
    () => initialCache?.mutualFollowers || []
  );
  const [userStoryGroups, setUserStoryGroups] = useState<StoryGroup[]>(
    () => initialCache?.userStoryGroups || []
  );
  const [highlights, setHighlights] = useState<StoryHighlight[]>(
    () => initialCache?.highlights || []
  );
  const [highlightViewerIndex, setHighlightViewerIndex] = useState<number | null>(null);
  const [highlightEditorOpen, setHighlightEditorOpen] = useState(false);
  const [highlightEditorMode, setHighlightEditorMode] = useState<'create' | 'edit'>('create');
  const [editingHighlight, setEditingHighlight] = useState<StoryHighlight | null>(null);
  const [highlightMenuTarget, setHighlightMenuTarget] = useState<StoryHighlight | null>(null);
  const [highlightToast, setHighlightToast] = useState<string | null>(null);
  const [deletingHighlight, setDeletingHighlight] = useState(false);
  const hlLongPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hlDidLongPressRef = useRef(false);
  const [profileNote, setProfileNote] = useState<NoteItem | null>(
    () => initialCache?.profileNote || null
  );
  const [billiardsStats, setBilliardsStats] = useState<BilliardsPlayerStats | null>(null);
  const [chessStats, setChessStats] = useState<ChessPlayerStats | null>(null);
  const [backgammonStats, setBackgammonStats] = useState<BackgammonPlayerStats | null>(null);
  const [unoStats, setUnoStats] = useState<UnoPlayerStats | null>(null);
  const [gameInviteSheetOpen, setGameInviteSheetOpen] = useState(false);
  const [profileChessTc, setProfileChessTc] = useState<ChessTimeControlSeconds>(300);
  const [billiardsInviteBusy, setBilliardsInviteBusy] = useState(false);
  const [chessInviteBusy, setChessInviteBusy] = useState(false);
  const [backgammonInviteBusy, setBackgammonInviteBusy] = useState(false);
  const [unoInviteBusy, setUnoInviteBusy] = useState(false);
  const [liarCafeInviteBusy, setLiarCafeInviteBusy] = useState(false);
  const [drawGuessInviteBusy, setDrawGuessInviteBusy] = useState(false);
  const [moleInviteBusy, setMoleInviteBusy] = useState(false);
  const [emojiGuessInviteBusy, setEmojiGuessInviteBusy] = useState(false);
  const [racingInviteBusy, setRacingInviteBusy] = useState(false);
  const [friendRacingStatus, setFriendRacingStatus] = useState<UserLiveRacingStatus | null>(null);
  const [noteDetailOpen, setNoteDetailOpen] = useState(false);
  const [noteReplyText, setNoteReplyText] = useState('');
  const [noteReplyBusy, setNoteReplyBusy] = useState(false);
  const [noteAudioPlaying, setNoteAudioPlaying] = useState(false);
  const noteAudioId = useId();
  const noteAudioRef = useRef<HTMLAudioElement | null>(null);

  // Profil Tema Şarkısı oynatıcı durumu (profile girince otomatik çalar, çıkınca kapanır)
  const [themeSongPlaying, setThemeSongPlaying] = useState(false);
  const themeAudioId = useId();
  const themeAudioRef = useRef<HTMLAudioElement | null>(null);
  const themeManuallyPausedRef = useRef(false);
  const themeAutoplayPendingRef = useRef(false);

  useEffect(() => {
    if (!profileData?.id) {
      setBilliardsStats(null);
      setChessStats(null);
      setBackgammonStats(null);
      setUnoStats(null);
      return;
    }
    let cancelled = false;
    void Promise.all([
      fetchBilliardsPlayerStats(profileData.id).catch(() => null),
      fetchChessPlayerStats(profileData.id).catch(() => null),
      fetchBackgammonPlayerStats(profileData.id).catch(() => null),
      fetchUnoPlayerStats(profileData.id).catch(() => null),
    ]).then(([bSt, cSt, bgSt, uSt]) => {
      if (!cancelled) {
        setBilliardsStats(bSt);
        setChessStats(cSt);
        setBackgammonStats(bgSt);
        setUnoStats(uSt);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profileData?.id]);

  useEffect(() => {
    const unregister = registerAudioPlayer(noteAudioId, () => {
      noteAudioRef.current?.pause();
      setNoteAudioPlaying(false);
    });
    return () => {
      unregister();
      if (noteAudioRef.current) {
        noteAudioRef.current.pause();
        noteAudioRef.current.src = '';
      }
    };
  }, [noteAudioId]);

  const startProfileNoteAudio = useCallback(
    (previewUrl?: string | null) => {
      if (!previewUrl) return;
      notifyAudioStarted(noteAudioId);
      if (!noteAudioRef.current) {
        noteAudioRef.current = new Audio();
        noteAudioRef.current.loop = true;
      }
      if (noteAudioRef.current.src !== previewUrl) {
        noteAudioRef.current.src = previewUrl;
        noteAudioRef.current.currentTime = 0;
      } else if (!noteAudioRef.current.paused) {
        setNoteAudioPlaying(true);
        return;
      }
      void noteAudioRef.current
        .play()
        .then(() => setNoteAudioPlaying(true))
        .catch(() => setNoteAudioPlaying(false));
    },
    [noteAudioId]
  );

  useEffect(() => {
    if (!noteDetailOpen) {
      if (noteAudioRef.current) {
        noteAudioRef.current.pause();
        noteAudioRef.current.currentTime = 0;
      }
      setNoteAudioPlaying(false);
      return;
    }
    const previewUrl =
      profileNote && hasRealMusicTrack(profileNote.music_track)
        ? profileNote.music_track?.previewUrl
        : null;
    if (previewUrl) {
      startProfileNoteAudio(previewUrl);
    }
  }, [noteDetailOpen, profileNote, startProfileNoteAudio]);

  const toggleProfileNoteAudio = (previewUrl?: string | null) => {
    if (!previewUrl) return;
    if (noteAudioPlaying) {
      noteAudioRef.current?.pause();
      setNoteAudioPlaying(false);
      return;
    }
    startProfileNoteAudio(previewUrl);
  };

  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [bioExpanded, setBioExpanded] = useState(false);
  const [loading, setLoading] = useState(() => !initialCache);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [myCreatorAppStatus, setMyCreatorAppStatus] = useState<CreatorApplicationStatus | null>(
    null
  );
  const [userPlaylists, setUserPlaylists] = useState<CreatorPlaylist[]>([]);
  const [activePlaylistView, setActivePlaylistView] = useState<CreatorPlaylist | null>(null);
  const [userPinnedLinks, setUserPinnedLinks] = useState<CreatorPinnedLink[]>([]);
  const [founderCommunities, setFounderCommunities] = useState<CreatorCommunityInfo[]>([]);
  const [joiningCommId, setJoiningCommId] = useState<string | null>(null);
  const { isDark: isDarkMode, toggleAppTheme } = useAppTheme();
  const [langSettingsOpen, setLangSettingsOpen] = useState(false);
  const [langSettingsTab, setLangSettingsTab] = useState<'app' | 'translate'>('app');
  const [savedSheetOpen, setSavedSheetOpen] = useState(false);
  const [archiveSheetOpen, setArchiveSheetOpen] = useState(false);
  const [archivedStories, setArchivedStories] = useState<StoryItem[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [activeArchiveIdx, setActiveArchiveIdx] = useState<number | null>(null);
  const [activeSavedFolderId, setActiveSavedFolderId] = useState<string | null>(null);
  const [creatingSavedFolder, setCreatingSavedFolder] = useState(false);
  const [newSavedFolderName, setNewSavedFolderName] = useState('');
  const [savedFolderBusy, setSavedFolderBusy] = useState(false);
  const [likedSheetOpen, setLikedSheetOpen] = useState(false);
  const [taggedSheetOpen, setTaggedSheetOpen] = useState(false);
  const [mutualsSheetOpen, setMutualsSheetOpen] = useState(false);
  const [mediaSettingsOpen, setMediaSettingsOpen] = useState(false);
  const [callHistoryOpen, setCallHistoryOpen] = useState(false);
  const [notifPrefsOpen, setNotifPrefsOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [shareProfileOpen, setShareProfileOpen] = useState(false);
  const [unfollowMenuOpen, setUnfollowMenuOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);

  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);
  const [selectedRepostContext, setSelectedRepostContext] = useState<PostRepostContext | undefined>(undefined);
  const [commentsPost, setCommentsPost] = useState<PostItem | null>(null);
  const [cancelReqMenuOpen, setCancelReqMenuOpen] = useState(false);

  const profileThemeSongTrack = decodeMusicLabel(profileData?.theme_song).track;

  // Profil sahibinin Oynatma Listeleri, Sabitlenmiş Bağlantıları ve Herkese Açık Topluluğu
  useEffect(() => {
    const ownerId = profileData?.id;
    if (!ownerId) {
      setUserPlaylists([]);
      setUserPinnedLinks([]);
      setFounderCommunities([]);
      setActivePlaylistView(null);
      return;
    }
    let alive = true;
    void Promise.all([
      fetchUserPlaylists(ownerId).catch(() => []),
      fetchUserPinnedLinks(ownerId).catch(() => []),
      fetchPublicCommunities(ownerId, 5).catch(() => []),
    ]).then(([pls, links, comms]) => {
      if (!alive) return;
      setUserPlaylists(pls);
      setUserPinnedLinks(links);
      setFounderCommunities(comms);
      if (pls.length === 0) {
        setActiveTab((prev) => (prev === 'playlists' ? 'posts' : prev));
      }
    });
    return () => {
      alive = false;
    };
  }, [profileData?.id]);
  const anyMediaOverlayOpen =
    storyViewerOpen ||
    highlightViewerIndex !== null ||
    Boolean(selectedPost) ||
    noteDetailOpen;

  const stopThemeSongAudio = useCallback((clearSrc = false) => {
    const audio = themeAudioRef.current;
    if (audio) {
      audio.pause();
      if (clearSrc) {
        audio.currentTime = 0;
        audio.src = '';
      }
    }
    themeAutoplayPendingRef.current = false;
    setThemeSongPlaying(false);
  }, []);

  const startThemeSongAudio = useCallback(
    (previewUrl?: string | null) => {
      if (!previewUrl) return;
      notifyAudioStarted(themeAudioId);
      if (!themeAudioRef.current) {
        themeAudioRef.current = new Audio();
        themeAudioRef.current.loop = true;
      }
      if (themeAudioRef.current.src !== previewUrl) {
        themeAudioRef.current.src = previewUrl;
        themeAudioRef.current.currentTime = 0;
      } else if (!themeAudioRef.current.paused) {
        themeAutoplayPendingRef.current = false;
        setThemeSongPlaying(true);
        return;
      }
      void themeAudioRef.current
        .play()
        .then(() => {
          themeAutoplayPendingRef.current = false;
          setThemeSongPlaying(true);
        })
        .catch(() => {
          // Tarayıcı/WebView ilk dokunuş öncesi otomatik çalmayı engellerse ilk dokunuşta başlat
          themeAutoplayPendingRef.current = true;
          setThemeSongPlaying(false);
        });
    },
    [themeAudioId]
  );

  // Profil ekranından çıkınca veya uygulama arka plana alınınca tema şarkısını hemen kapat
  useEffect(() => {
    const unregister = registerAudioPlayer(themeAudioId, () => {
      themeAudioRef.current?.pause();
      setThemeSongPlaying(false);
    });
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopThemeSongAudio(false);
      }
    };
    const onPageHide = () => stopThemeSongAudio(true);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      unregister();
      stopThemeSongAudio(true);
    };
  }, [themeAudioId, stopThemeSongAudio]);

  // Farklı profile geçilince önceki şarkıyı kapatıp yeni profilin şarkısını sıfırdan hazırla
  useEffect(() => {
    themeManuallyPausedRef.current = false;
    stopThemeSongAudio(true);
  }, [profileData?.id, profileThemeSongTrack?.previewUrl, stopThemeSongAudio]);

  // Profile girilince otomatik çal; hikâye/gönderi/not açılınca duraklat
  useEffect(() => {
    const previewUrl = profileThemeSongTrack?.previewUrl;
    if (!previewUrl || anyMediaOverlayOpen || themeManuallyPausedRef.current) {
      if (themeAudioRef.current && !themeAudioRef.current.paused) {
        themeAudioRef.current.pause();
      }
      setThemeSongPlaying(false);
      return;
    }
    startThemeSongAudio(previewUrl);
  }, [
    profileData?.id,
    profileThemeSongTrack?.previewUrl,
    anyMediaOverlayOpen,
    startThemeSongAudio,
  ]);

  // Otomatik oynatma tarayıcı tarafından engellendiyse profildeki ilk dokunuşta başlat
  useEffect(() => {
    const previewUrl = profileThemeSongTrack?.previewUrl;
    if (!previewUrl) return;
    const handleFirstGesture = (e: PointerEvent) => {
      if (!themeAutoplayPendingRef.current || themeManuallyPausedRef.current) return;
      if (anyMediaOverlayOpen) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-theme-song-pill="true"]')) return;
      startThemeSongAudio(previewUrl);
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    return () => window.removeEventListener('pointerdown', handleFirstGesture);
  }, [profileThemeSongTrack?.previewUrl, anyMediaOverlayOpen, startThemeSongAudio]);

  const toggleProfileThemeSong = () => {
    const previewUrl = profileThemeSongTrack?.previewUrl;
    if (!previewUrl) return;
    if (themeSongPlaying) {
      themeManuallyPausedRef.current = true;
      themeAutoplayPendingRef.current = false;
      themeAudioRef.current?.pause();
      setThemeSongPlaying(false);
      return;
    }
    themeManuallyPausedRef.current = false;
    startThemeSongAudio(previewUrl);
  };

  const loadProfile = useCallback(async () => {
    if (!user) return;
    const key = `profile:${user.id}:${isOwnProfile ? 'self' : (routeUsername || '').toLowerCase()}`;
    const cached = getScreenCache<ProfileScreenCache>(key);
    if (cached) {
      setProfileData(cached.profileData);
      setPosts(cached.posts);
      setRepostItems(cached.repostItems);
      setMutualFollowers(cached.mutualFollowers);
      setUserStoryGroups(cached.userStoryGroups);
      setProfileNote(cached.profileNote);
      setHighlights(cached.highlights);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    setBioExpanded(false);

    try {
      const target = await fetchProfileWithStats({
        username: isOwnProfile ? undefined : routeUsername,
        userId: isOwnProfile ? user.id : undefined,
        viewerId: user.id,
      });

      if (!target) {
        setProfileData(null);
        setError('Bu kullanıcı bulunamadı.');
        setLoading(false);
        return;
      }

      // Yalnızca profil ekranında hemen görünen verileri paralel çek;
      // Kaydedilenler / Beğendiklerim / Etiketlendiklerim yalnızca kendi menüsü açıldığında yüklenir.
      const [
        postsList,
        repostsList,
        mutualsList,
        targetStoryGroup,
        activeNotesList,
        highlightsList,
        liveRacingState,
      ] = await Promise.all([
        fetchUserPosts(target.id, user.id),
        fetchUserReposts(target.id, user.id),
        target.id !== user.id ? fetchMutualFollowers(user.id, target.id) : Promise.resolve([]),
        fetchUserActiveStoryGroup(target.id, user.id).catch(() => null),
        fetchActiveNotes(user.id).catch(() => [] as NoteItem[]),
        fetchUserHighlights(target.id).catch(() => [] as StoryHighlight[]),
        target.id !== user.id
          ? fetchUserLiveRacingStatus(target.id).catch(() => ({ isRacing: false }))
          : Promise.resolve({ isRacing: false }),
      ]);

      const nextProfileData = { ...target, postsCount: postsList.length };
      const nextStoryGroups = targetStoryGroup ? [targetStoryGroup] : [];
      const nextNote = activeNotesList.find((n) => n.author_id === target.id) || null;

      setProfileData(nextProfileData);
      setPosts(postsList);
      setRepostItems(repostsList);
      setMutualFollowers(mutualsList);
      setUserStoryGroups(nextStoryGroups);
      setProfileNote(nextNote);
      setHighlights(highlightsList);
      setFriendRacingStatus(liveRacingState);

      setScreenCache<ProfileScreenCache>(key, {
        profileData: nextProfileData,
        posts: postsList,
        repostItems: repostsList,
        mutualFollowers: mutualsList,
        userStoryGroups: nextStoryGroups,
        profileNote: nextNote,
        highlights: highlightsList,
      });
    } catch (err) {
      if (!cached) {
        setError(
          err instanceof Error ? err.message : 'Profil bilgileri yüklenemedi.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user, isOwnProfile, routeUsername]);

  // İkincil menü verilerini yalnızca ilgili sheet açıldığında tembel (lazy) yükle
  useEffect(() => {
    if (!savedSheetOpen || !user || !isOwnProfile) return;
    let cancelled = false;
    void Promise.all([fetchSavedPosts(user.id), fetchSavedFolders(user.id)])
      .then(([sList, fList]) => {
        if (cancelled) return;
        setSavedPosts(sList);
        setSavedFolders(fList);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [savedSheetOpen, user, isOwnProfile]);

  useEffect(() => {
    if (!likedSheetOpen || !user || !isOwnProfile) return;
    let cancelled = false;
    void fetchUserLikedPosts(user.id)
      .then((list) => {
        if (!cancelled) setLikedPosts(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [likedSheetOpen, user, isOwnProfile]);

  useEffect(() => {
    if (!taggedSheetOpen || !user || !isOwnProfile) return;
    let cancelled = false;
    void fetchTaggedPosts(user.id, user.id)
      .then((list) => {
        if (!cancelled) setTaggedPosts(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [taggedSheetOpen, user, isOwnProfile]);

  useEffect(() => {
    setActiveTab('posts');
    void loadProfile();
  }, [loadProfile]);

  const handleFollowToggle = async (action: 'follow' | 'unfollow' | 'cancel_request') => {
    if (!user || !profileData || followBusy) return;
    setFollowBusy(true);
    setError(null);
    try {
      if (action === 'follow') {
        const result = await followOrRequestUser(
          user.id,
          profileData.id,
          profileData.is_private
        );
        if (result === 'requested') {
          setProfileData((prev) =>
            prev ? { ...prev, isFollowing: false, requestPending: true } : null
          );
        } else {
          setProfileData((prev) =>
            prev
              ? {
                  ...prev,
                  isFollowing: true,
                  requestPending: false,
                  followersCount: prev.followersCount + 1,
                }
              : null
          );
        }
      } else if (action === 'cancel_request') {
        await cancelFollowRequest(user.id, profileData.id);
        setProfileData((prev) =>
          prev ? { ...prev, requestPending: false } : null
        );
        setCancelReqMenuOpen(false);
      } else {
        await unfollowUser(user.id, profileData.id);
        setProfileData((prev) =>
          prev
            ? {
                ...prev,
                isFollowing: false,
                followersCount: Math.max(0, prev.followersCount - 1),
              }
            : null
        );
        setUnfollowMenuOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Takip durumu güncellenemedi.');
    } finally {
      setFollowBusy(false);
    }
  };

  const openConnectionsScreen = (tab: 'followers' | 'following') => {
    if (!profileData) return;
    if (isOwnProfile) {
      navigate(`/profile/connections/${tab}`);
    } else {
      navigate(`/u/${profileData.username}/connections/${tab}`);
    }
  };

  const handlePostUpdated = (updated: PostItem) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setRepostItems((prev) =>
      prev.map((item) =>
        item.postId === updated.id ? { ...item, post: updated } : item
      )
    );
    setSavedPosts((prev) => {
      if (!updated.savedByMe) {
        return prev.filter((p) => p.id !== updated.id);
      }
      const exists = prev.some((p) => p.id === updated.id);
      return exists
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev];
    });
    setLikedPosts((prev) => {
      if (!updated.likedByMe) {
        return prev.filter((p) => p.id !== updated.id);
      }
      const exists = prev.some((p) => p.id === updated.id);
      return exists
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev];
    });
    setTaggedPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (selectedPost?.id === updated.id) setSelectedPost(updated);
  };

  const handlePostDeleted = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
    setLikedPosts((prev) => prev.filter((p) => p.id !== postId));
    setTaggedPosts((prev) => prev.filter((p) => p.id !== postId));
    setRepostItems((prev) => prev.filter((item) => item.postId !== postId));
    setSelectedPost(null);
    setSelectedRepostContext(undefined);
    setProfileData((prev) =>
      prev ? { ...prev, postsCount: Math.max(0, prev.postsCount - 1) } : null
    );
  };

  const handleCreateProfileSavedFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !newSavedFolderName.trim() || savedFolderBusy) return;
    setSavedFolderBusy(true);
    try {
      const created = await createSavedFolder(user.id, newSavedFolderName.trim());
      setSavedFolders((prev) => [
        created,
        ...prev.filter((f) => f.id !== created.id),
      ]);
      setNewSavedFolderName('');
      setCreatingSavedFolder(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Klasör oluşturulamadı.');
    } finally {
      setSavedFolderBusy(false);
    }
  };

  const handleDeleteProfileSavedFolder = async (folderId: string) => {
    if (!user || savedFolderBusy) return;
    setSavedFolderBusy(true);
    try {
      await deleteSavedFolder(user.id, folderId);
      setSavedFolders((prev) => prev.filter((f) => f.id !== folderId));
      if (activeSavedFolderId === folderId) {
        setActiveSavedFolderId(null);
      }
    } finally {
      setSavedFolderBusy(false);
    }
  };

  const parsedBio = parseCreatorTextStyle(profileData?.bio || '');
  const bioText = parsedBio.text;
  const isBioLong = bioText.length > BIO_COLLAPSE_CHARS;
  const visibleBio =
    isBioLong && !bioExpanded
      ? encodeCreatorTextStyle(`${bioText.slice(0, BIO_COLLAPSE_CHARS).trimEnd()}...`, parsedBio.style)
      : encodeCreatorTextStyle(bioText, parsedBio.style);

  return (
    <MainLayout>
      {/* Üst çubuk */}
      <header className="top-bar">
        {isOwnProfile ? (
          <button
            type="button"
            className="top-bar-title-btn"
            onClick={() => setSwitcherOpen(true)}
            aria-label="Hesap değiştir"
          >
            <span className="top-bar-title-text">
              @{profileData?.username || myAuthProfile?.username}
            </span>
            <CreatorTickBadge
              username={profileData?.username || myAuthProfile?.username}
              accountType={profileData?.account_type || myAuthProfile?.account_type}
              size={16}
            />
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <button
              type="button"
              className="icon-action-btn"
              onClick={() => navigate(-1)}
              aria-label="Geri dön"
            >
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
            <span
              className="top-bar-title-text"
              style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}
            >
              @{profileData?.username || routeUsername}
            </span>
            <CreatorTickBadge
              username={profileData?.username || routeUsername}
              accountType={profileData?.account_type}
              size={16}
            />
          </div>
        )}

        {isOwnProfile && (
          <div className="top-bar-actions">
            <button
              type="button"
              className="icon-action-btn"
              onClick={() => setCreateMenuOpen(true)}
              aria-label="Gönderi veya hikâye ekle"
            >
              <PlusSquare size={22} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-action-btn"
              onClick={() => {
                setSettingsOpen(true);
                if (user && !isAdminAccount(myAuthProfile)) {
                  void fetchMyCreatorApplications(user.id)
                    .then((rows) => setMyCreatorAppStatus(rows[0]?.status ?? null))
                    .catch(() => {});
                }
              }}
              aria-label="Ayarlar menüsü"
            >
              <Settings size={21} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      {loading ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            padding: '56px 20px',
          }}
          aria-busy="true"
        >
          <Loader2 size={28} className="spin" color="#5F6D78" aria-hidden="true" />
          <p className="auth-subtitle">Profil yükleniyor...</p>
        </div>
      ) : error || !profileData ? (
        <div style={{ padding: 18 }}>
          <AlertBanner variant="error">
            {error || 'Profil görüntülenemedi.'}
          </AlertBanner>
        </div>
      ) : (
        <>
          {/* Profil Üst Bannerı (Varsayılan Siyah #000000 veya kullanıcının seçtiği banner fotoğrafı) */}
          <div
            className={`reka-profile-banner ${
              profileNote ? 'reka-profile-banner--with-note' : ''
            }`}
          >
            {(() => {
              const bFrame = getBannerFrameById(profileData.banner_frame);
              return (
                <>
                  {profileData.resolvedBannerUrl && (
                    <FramedBannerMedia
                      src={profileData.resolvedBannerUrl}
                      alt={`${profileData.display_name} profil bannerı`}
                      frame={bFrame}
                      className="reka-profile-banner-img"
                    />
                  )}
                  {bFrame && (
                    <img
                      src={bFrame.url}
                      alt={bFrame.fullName}
                      className="reka-profile-banner-frame"
                      draggable={false}
                    />
                  )}
                </>
              );
            })()}
            <div className="reka-profile-banner-scrim" aria-hidden="true" />
            {isOwnProfile && (
              <button
                type="button"
                className="reka-profile-banner-edit-btn"
                onClick={() => navigate('/profile/edit')}
                aria-label="Bannerı düzenle"
                title="Bannerı düzenle"
              >
                <Camera size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <section className="profile-section profile-section--with-banner">
            {/* Avatar (+ üstünde banner içinde profil fotoğrafını kapatmayan Not balonu) + İstatistikler */}
            <div
              className={`profile-header-row profile-header-row--banner ${
                profileNote ? 'profile-header-row--with-note' : ''
              }`}
            >
              <div className="reka-profile-avatar-col">
                {profileNote && (() => {
                  const noteRich = getNoteRichMeta(profileNote.music_track);
                  const noteTheme = getNoteColorTheme(noteRich?.themeId);
                  const noteFont = getNoteFontStyle(
                    noteRich?.fontId,
                    noteRich?.textEffect,
                    noteRich?.textColor
                  );
                  const hasSong = hasRealMusicTrack(profileNote.music_track);
                  const cleanBody = ['🎵', '🎥', '🎙️', 'GIF'].includes((profileNote.body || '').trim())
                    ? ''
                    : (profileNote.body || '').trim();

                  return (
                    <button
                      type="button"
                      className="reka-profile-note-bubble"
                      style={{
                        background: noteTheme.bg,
                        color: noteTheme.text,
                        borderColor: noteTheme.border,
                      }}
                      onClick={() => {
                        setNoteReplyText('');
                        setNoteDetailOpen(true);
                        if (hasSong && profileNote.music_track?.previewUrl) {
                          startProfileNoteAudio(profileNote.music_track.previewUrl);
                        }
                      }}
                      aria-label="Profil notunu aç"
                    >
                      {hasSong && profileNote.music_track && (
                        <span className="reka-profile-note-song">
                          <span className="reka-profile-note-song-title">
                            <Music2 size={11} aria-hidden="true" />
                            <span>{profileNote.music_track.title}</span>
                          </span>
                          {profileNote.music_track.artist && (
                            <span className="reka-profile-note-song-artist">
                              {profileNote.music_track.artist}
                            </span>
                          )}
                        </span>
                      )}
                      {noteRich?.videoNoteUrl ? (
                        <span className="reka-profile-note-body">Görüntülü not</span>
                      ) : noteRich?.voiceNoteUrl ? (
                        <span
                          className="reka-profile-note-body"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Mic size={11} aria-hidden="true" />
                          <span>{cleanBody || 'Sesli not'}</span>
                        </span>
                      ) : cleanBody ? (
                        <span className="reka-profile-note-body" style={noteFont}>
                          {cleanBody}
                        </span>
                      ) : noteRich?.stickerEmoji ? (
                        <span className="reka-profile-note-body">{noteRich.stickerEmoji}</span>
                      ) : noteRich?.gifUrl ? (
                        <span className="reka-profile-note-body">GIF</span>
                      ) : null}
                      <span
                        className="reka-profile-note-tail-lg"
                        style={{ background: noteTheme.bg, borderColor: noteTheme.border }}
                        aria-hidden="true"
                      />
                      <span
                        className="reka-profile-note-tail-sm"
                        style={{ background: noteTheme.bg, borderColor: noteTheme.border }}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })()}

                <button
                  type="button"
                  className={`profile-avatar-btn ${
                    userStoryGroups.length > 0 ? 'profile-avatar-btn--has-story' : ''
                  } ${getAvatarFrameById(profileData.avatar_frame) ? 'profile-avatar-btn--framed' : ''}`}
                  onClick={() => {
                    if (userStoryGroups.length > 0) {
                      setStoryViewerOpen(true);
                    }
                  }}
                  aria-label={
                    userStoryGroups.length > 0
                      ? 'Hikâyeyi aç (profil fotoğrafı için basılı tut)'
                      : 'Profil fotoğrafı için basılı tut'
                  }
                >
                  <RekaAvatar
                    src={profileData.resolvedAvatarUrl}
                    displayName={profileData.display_name}
                    username={profileData.username}
                    size={86}
                    frameId={profileData.avatar_frame}
                    onLongPressPhoto={() => setGalleryOpen(true)}
                  />
                  {profileData.photos.length > 1 && (
                    <span className="profile-photo-count-chip">
                      {profileData.photos.length}/5
                    </span>
                  )}
                </button>
              </div>

              <div className="profile-stats-row">
                <button
                  type="button"
                  className="profile-stat-btn"
                  onClick={() => setActiveTab('posts')}
                >
                  <span className="profile-stat-num">{profileData.postsCount}</span>
                  <span className="profile-stat-label">Gönderi</span>
                </button>
                <button
                  type="button"
                  className="profile-stat-btn"
                  onClick={() => openConnectionsScreen('followers')}
                >
                  <span className="profile-stat-num">
                    {profileData.followersCount}
                  </span>
                  <span className="profile-stat-label">Takipçi</span>
                </button>
                <button
                  type="button"
                  className="profile-stat-btn"
                  onClick={() => openConnectionsScreen('following')}
                >
                  <span className="profile-stat-num">
                    {profileData.followingCount}
                  </span>
                  <span className="profile-stat-label">Takip</span>
                </button>
              </div>
            </div>

            {/* İsim, kullanıcı adı, (kendi profilinde kompakt Düzenle/Paylaş) ve biyografi */}
            <div className="profile-bio-block">
              <div className="profile-identity-action-row">
                <div className="profile-identity-col">
                  <h1 className="profile-display-name reka-name-with-tick">
                    <span>{profileData.display_name}</span>
                    <CreatorTickBadge
                      username={profileData.username}
                      accountType={profileData.account_type}
                      size={17}
                    />
                  </h1>
                  <p className="profile-handle">@{profileData.username}</p>
                </div>
                {isOwnProfile && (
                  <div className="profile-own-compact-actions">
                    {hasCreatorFeatures(myAuthProfile) && (
                      <button
                        type="button"
                        className="profile-creator-stats-square-btn"
                        onClick={() => navigate('/creator-studio')}
                        aria-label="İçerik Üreticisi İstatistikleri ve Stüdyo"
                        title="Üretici Stüdyosu"
                      >
                        <span aria-hidden="true">📊</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="profile-compact-action-btn"
                      onClick={() => navigate('/profile/edit')}
                      aria-label="Profili düzenle"
                    >
                      <Pencil size={13} aria-hidden="true" />
                      <span>Düzenle</span>
                    </button>
                    <button
                      type="button"
                      className="profile-compact-action-btn"
                      onClick={() => setShareProfileOpen(true)}
                      aria-label="Profili paylaş"
                    >
                      <Share2 size={13} aria-hidden="true" />
                      <span>Paylaş</span>
                    </button>
                  </div>
                )}
              </div>

              {!isOwnProfile &&
                profileData.isFollowing &&
                !profileData.followsMe && (
                  <span className="connection-not-following-back">
                    Sen takip ediyorsun, o seni takip etmiyor
                  </span>
                )}

              {bioText && (
                <p className="profile-bio-text">
                  <MentionText text={visibleBio} />{' '}
                  {isBioLong && (
                    <button
                      type="button"
                      className="text-link"
                      style={{ fontSize: '0.86rem' }}
                      onClick={() => setBioExpanded((prev) => !prev)}
                    >
                      {bioExpanded ? 'daha az' : 'daha fazla'}
                    </button>
                  )}
                </p>
              )}

              {profileData.website && (
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: 'var(--mecnun-smoke-blue-gray)',
                  }}
                >
                  {profileData.website}
                </p>
              )}

              {/* Profil Tema Şarkısı hapı (örnek görseldeki gibi: ▷ Dracula  Tame Impala) */}
              {profileThemeSongTrack ? (
                <div className="reka-profile-theme-song-row">
                  <button
                    type="button"
                    data-theme-song-pill="true"
                    className={`reka-profile-theme-song-pill ${
                      themeSongPlaying ? 'reka-profile-theme-song-pill--playing' : ''
                    }`}
                    onClick={toggleProfileThemeSong}
                    aria-label={
                      themeSongPlaying
                        ? `${profileThemeSongTrack.title} şarkısını durdur`
                        : `${profileThemeSongTrack.title} şarkısını çal`
                    }
                    aria-pressed={themeSongPlaying}
                  >
                    <span className="reka-profile-theme-song-icon" aria-hidden="true">
                      {themeSongPlaying ? (
                        <Pause size={13} fill="currentColor" />
                      ) : (
                        <Play size={13} />
                      )}
                    </span>
                    <span className="reka-profile-theme-song-title">
                      {profileThemeSongTrack.title}
                    </span>
                    {profileThemeSongTrack.artist && (
                      <span className="reka-profile-theme-song-artist">
                        {profileThemeSongTrack.artist}
                      </span>
                    )}
                    {themeSongPlaying && (
                      <span className="reka-profile-theme-song-eq" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </button>
                  {isOwnProfile && (
                    <button
                      type="button"
                      className="reka-profile-theme-song-add-btn"
                      onClick={() => navigate('/profile/edit')}
                      aria-label="Tema şarkısını değiştir"
                    >
                      <Plus size={13} aria-hidden="true" />
                      <span>Değiştir</span>
                    </button>
                  )}
                </div>
              ) : isOwnProfile ? (
                <div className="reka-profile-theme-song-row">
                  <button
                    type="button"
                    className="reka-profile-theme-song-add-btn"
                    onClick={() => navigate('/profile/edit')}
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>Tema şarkısı ekle</span>
                  </button>
                </div>
              ) : null}
              {userPinnedLinks.length > 0 && (
                <div className="reka-profile-pinned-links" aria-label="Sabitlenmiş bağlantılar">
                  {userPinnedLinks.map((lk) => {
                    const meta = PINNED_LINK_PLATFORMS.find((p) => p.id === lk.platform);
                    return (
                      <a
                        key={lk.id}
                        href={lk.url}
                        target="_blank"
                        rel="noreferrer"
                        className="reka-profile-pinned-link-chip"
                      >
                        <span aria-hidden="true">{meta?.emoji || '🔗'}</span>
                        <span>{lk.label}</span>
                      </a>
                    );
                  })}
                </div>
              )}

              {founderCommunities.length > 0 && (() => {
                const comm = founderCommunities[0];
                const isBusy = joiningCommId === comm.conversation_id;
                return (
                  <div className="reka-profile-community-row">
                    <button
                      type="button"
                      className="reka-profile-community-thin-btn"
                      disabled={isBusy}
                      onClick={async () => {
                        if (!user) return;
                        if (comm.is_member || comm.founder_id === user.id) {
                          navigate(`/messages/${comm.conversation_id}`);
                          return;
                        }
                        setJoiningCommId(comm.conversation_id);
                        try {
                          const cid = await joinPublicCommunity(comm.conversation_id);
                          navigate(`/messages/${cid}`);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Topluluğa katılınamadı.'
                          );
                        } finally {
                          setJoiningCommId(null);
                        }
                      }}
                    >
                      <Users size={13} aria-hidden="true" />
                      <span className="reka-profile-community-thin-title">{comm.title}</span>
                      <span className="reka-profile-community-thin-cta">
                        {isBusy
                          ? 'Katılınıyor...'
                          : comm.is_member || comm.founder_id === user?.id
                            ? 'Topluluğu Aç'
                            : 'Topluluğa Katıl'}
                      </span>
                    </button>
                  </div>
                );
              })()}
            </div>

            {((billiardsStats && billiardsStats.total_matches > 0) ||
              (chessStats && chessStats.total_matches > 0) ||
              (backgammonStats && backgammonStats.total_matches > 0) ||
              (unoStats && unoStats.total_matches > 0) ||
              isOwnProfile) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {((billiardsStats && billiardsStats.total_matches > 0) || isOwnProfile) && (
                  <button
                    type="button"
                    className="reka-profile-billiards-pill"
                    onClick={() => navigate('/games')}
                    aria-label="3D Bilardo istatistikleri ve oyun merkezi"
                  >
                    <Gamepad2 size={13} aria-hidden="true" />
                    {billiardsStats && billiardsStats.total_matches > 0 ? (
                      <span>
                        🎱 {billiardsStats.wins}G · {billiardsStats.losses}M
                        {billiardsStats.current_streak > 0
                          ? ` · 🔥${billiardsStats.current_streak}`
                          : ''}
                      </span>
                    ) : (
                      <span>3D Oyun Merkezi</span>
                    )}
                  </button>
                )}
                {chessStats && chessStats.total_matches > 0 && (
                  <button
                    type="button"
                    className="reka-profile-billiards-pill"
                    onClick={() => navigate('/games')}
                    aria-label="3D Satranç istatistikleri"
                  >
                    <span>
                      ♟️ {chessStats.elo_rating} Elo · {chessStats.wins}G {chessStats.losses}M{' '}
                      {chessStats.draws}B
                      {chessStats.current_streak > 0 ? ` · 🔥${chessStats.current_streak}` : ''}
                    </span>
                  </button>
                )}
                {backgammonStats && backgammonStats.total_matches > 0 && (
                  <button
                    type="button"
                    className="reka-profile-billiards-pill"
                    onClick={() => navigate('/games')}
                    aria-label="Çevrim içi Tavla istatistikleri"
                  >
                    <span>
                      🎲 {backgammonStats.total_points}p · {backgammonStats.wins}G{' '}
                      {backgammonStats.losses}M
                      {backgammonStats.current_streak > 0
                        ? ` · 🔥${backgammonStats.current_streak}`
                        : ''}
                    </span>
                  </button>
                )}
                {unoStats && unoStats.total_matches > 0 && (
                  <button
                    type="button"
                    className="reka-profile-billiards-pill"
                    onClick={() => navigate('/games')}
                    aria-label="Çevrim içi UNO istatistikleri"
                  >
                    <span>
                      🃏 {unoStats.total_points}p · {unoStats.wins}G {unoStats.losses}M
                      {unoStats.current_streak > 0 ? ` · 🔥${unoStats.current_streak}` : ''}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Ortak takipçiler (başka birinin profiline girildiğinde) */}
            {!isOwnProfile && mutualFollowers.length > 0 && (
              <button
                type="button"
                className="reka-mutual-followers-row"
                onClick={() => setMutualsSheetOpen(true)}
                aria-label="Ortak takipçileri gör"
              >
                <span className="reka-mutual-avatars" aria-hidden="true">
                  {mutualFollowers.slice(0, 3).map((m) => (
                    <span key={m.id} className="reka-mutual-avatar-ring">
                      <RekaAvatar
                        src={m.resolvedAvatarUrl}
                        displayName={m.display_name}
                        username={m.username}
                        size={18}
                        disablePhotoPreview
                      />
                    </span>
                  ))}
                </span>
                <span className="reka-mutual-text">
                  {mutualFollowers.length === 1 ? (
                    <>
                      <strong>{mutualFollowers[0].username}</strong> takip ediyor
                    </>
                  ) : mutualFollowers.length === 2 ? (
                    <>
                      <strong>{mutualFollowers[0].username}</strong> ve{' '}
                      <strong>{mutualFollowers[1].username}</strong> takip ediyor
                    </>
                  ) : (
                    <>
                      <strong>{mutualFollowers[0].username}</strong>,{' '}
                      <strong>{mutualFollowers[1].username}</strong> ve{' '}
                      <strong>{mutualFollowers.length - 2} diğer kişi</strong> takip ediyor
                    </>
                  )}
                </span>
              </button>
            )}

            {/* Arkadaş şu an yarışta ise canlı "Yarışta" durumu ve "Yarışa Katıl" butonu */}
            {!isOwnProfile && friendRacingStatus?.isRacing && (
              <div
                style={{
                  margin: '8px 0 6px',
                  padding: '8px 12px',
                  borderRadius: 12,
                  background: 'linear-gradient(90deg, rgba(88,28,135,0.22), rgba(219,39,119,0.16))',
                  border: '1px solid rgba(168,85,247,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                  🏎️ <strong>Yarışta</strong> ·{' '}
                  {getTrackSpec(friendRacingStatus.trackId || 'neon_metropol').name} (
                  {friendRacingStatus.playerCount ?? 1}/{friendRacingStatus.maxPlayers ?? 10})
                </span>
                {friendRacingStatus.roomId && (
                  <button
                    type="button"
                    className="profile-slim-action-btn profile-slim-action-btn--primary"
                    style={{ padding: '4px 12px', height: 28 }}
                    onClick={() =>
                      navigate(
                        `/games/racing/${friendRacingStatus.roomId}${
                          friendRacingStatus.phase === 'lobby' ? '' : '?spectate=1'
                        }`
                      )
                    }
                  >
                    <span>Yarışa Katıl</span>
                  </button>
                )}
              </div>
            )}

            {/* Aksiyon butonları (diğer kullanıcıların profilinde — ince tek satır) */}
            {!isOwnProfile && (
              <div className="profile-actions-row profile-actions-row--slim">
                {profileData.isFollowing ? (
                  <button
                    type="button"
                    className="profile-slim-action-btn"
                    onClick={() => setUnfollowMenuOpen(true)}
                    disabled={followBusy}
                  >
                    <span>Takiptesin ▾</span>
                  </button>
                ) : profileData.requestPending ? (
                  <button
                    type="button"
                    className="profile-slim-action-btn"
                    onClick={() => setCancelReqMenuOpen(true)}
                    disabled={followBusy}
                  >
                    <span>İstek Gönderildi</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="profile-slim-action-btn profile-slim-action-btn--primary"
                    onClick={() => void handleFollowToggle('follow')}
                    disabled={followBusy}
                  >
                    <UserPlus size={14} aria-hidden="true" />
                    <span>{followBusy ? 'Gönderiliyor...' : 'Takip Et'}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="profile-slim-action-btn"
                  onClick={async () => {
                    try {
                      const convId = await createOrGetDirectConversation(profileData.id);
                      navigate(`/messages/${convId}`);
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Sohbet başlatılamadı.'
                      );
                    }
                  }}
                >
                  <MessageCircle size={14} aria-hidden="true" />
                  <span>Mesaj</span>
                </button>

                <button
                  type="button"
                  className="profile-slim-action-btn"
                  onClick={() => setGameInviteSheetOpen(true)}
                >
                  <Gamepad2 size={14} aria-hidden="true" />
                  <span>Oyun</span>
                </button>

                <button
                  type="button"
                  className="profile-slim-action-btn profile-slim-action-btn--auto"
                  onClick={() => setShareProfileOpen(true)}
                  aria-label="Profili Paylaş"
                >
                  <Share2 size={14} aria-hidden="true" />
                  <span>Paylaş</span>
                </button>
              </div>
            )}

            {/* Hikâye Öne Çıkanlar Şeridi (Profilde maks 10 öne çıkan, her biri maks 70 hikâye) */}
            {(isOwnProfile ||
              (highlights.length > 0 &&
                (!profileData.is_private || profileData.isFollowing))) && (
              <div
                className="profile-highlights-strip"
                role="region"
                aria-label="Öne çıkan hikâyeler"
              >
                {isOwnProfile && highlights.length < MAX_HIGHLIGHTS_PER_USER && (
                  <button
                    type="button"
                    className="profile-highlight-item"
                    onClick={() => {
                      setHighlightEditorMode('create');
                      setEditingHighlight(null);
                      setHighlightEditorOpen(true);
                    }}
                    aria-label="Yeni öne çıkan oluştur"
                  >
                    <span className="profile-highlight-new-circle">
                      <Plus size={24} strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <span className="profile-highlight-label">Yeni</span>
                  </button>
                )}

                {highlights.map((hl, idx) => (
                  <button
                    key={hl.id}
                    type="button"
                    className="profile-highlight-item"
                    onClick={() => {
                      if (hlDidLongPressRef.current) {
                        hlDidLongPressRef.current = false;
                        return;
                      }
                      if (hl.items.length > 0) {
                        setHighlightViewerIndex(idx);
                      } else if (isOwnProfile) {
                        setHighlightEditorMode('edit');
                        setEditingHighlight(hl);
                        setHighlightEditorOpen(true);
                      }
                    }}
                    onContextMenu={(e) => {
                      if (!isOwnProfile) return;
                      e.preventDefault();
                      setHighlightMenuTarget(hl);
                    }}
                    onPointerDown={() => {
                      if (!isOwnProfile) return;
                      hlDidLongPressRef.current = false;
                      hlLongPressRef.current = setTimeout(() => {
                        hlDidLongPressRef.current = true;
                        setHighlightMenuTarget(hl);
                      }, 460);
                    }}
                    onPointerUp={() => {
                      if (hlLongPressRef.current) {
                        clearTimeout(hlLongPressRef.current);
                        hlLongPressRef.current = null;
                      }
                    }}
                    onPointerLeave={() => {
                      if (hlLongPressRef.current) {
                        clearTimeout(hlLongPressRef.current);
                        hlLongPressRef.current = null;
                      }
                    }}
                    aria-label={`${hl.title} öne çıkanını aç`}
                  >
                    <span className="profile-highlight-ring">
                      <span className="profile-highlight-ring-inner">
                        <HighlightCoverThumb
                          coverUrl={hl.cover_url}
                          fallbackMediaUrl={hl.items[0]?.media_url}
                          fallbackMediaType={hl.items[0]?.media_type}
                          alt={hl.title}
                        />
                      </span>
                    </span>
                    <span className="profile-highlight-label">{hl.title}</span>
                  </button>
                ))}
              </div>
            )}

            {highlightToast && (
              <div className="profile-highlight-toast">{highlightToast}</div>
            )}
          </section>

          {/* Sekmeler: Gönderiler · Reks · Repostlar */}
          {(() => {
            const regularPosts = posts.filter((p) => !isReksPost(p));
            const reksPosts = posts.filter((p) => isReksPost(p));

            return (
              <>
                <div
                  className="profile-tabs"
                  style={{
                    gridTemplateColumns: 'repeat(3, 1fr)',
                  }}
                  role="tablist"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'posts'}
                    className={`profile-tab-btn ${
                      activeTab === 'posts' ? 'profile-tab-btn--active' : ''
                    }`}
                    onClick={() => setActiveTab('posts')}
                  >
                    <Grid3X3 size={17} aria-hidden="true" />
                    <span>Gönderiler</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'reks'}
                    className={`profile-tab-btn ${
                      activeTab === 'reks' ? 'profile-tab-btn--active' : ''
                    }`}
                    onClick={() => setActiveTab('reks')}
                  >
                    <Film size={17} aria-hidden="true" />
                    <span>Reks</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'reposts'}
                    className={`profile-tab-btn ${
                      activeTab === 'reposts' ? 'profile-tab-btn--active' : ''
                    }`}
                    onClick={() => setActiveTab('reposts')}
                  >
                    <Repeat2 size={18} aria-hidden="true" />
                    <span>Repostlar</span>
                  </button>

                  {userPlaylists.length > 0 && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'playlists'}
                      className={`profile-tab-btn ${
                        activeTab === 'playlists' ? 'profile-tab-btn--active' : ''
                      }`}
                      onClick={() => {
                        setActivePlaylistView(null);
                        setActiveTab('playlists');
                      }}
                    >
                      <Layers size={17} aria-hidden="true" />
                      <span>Oynatma Listeleri</span>
                    </button>
                  )}
                </div>

                {/* Sekme içerikleri */}
                {activeTab === 'playlists' && userPlaylists.length > 0 ? (
                  <div className="reka-profile-playlists-wrap">
                    {activePlaylistView ? (
                      <div className="reka-playlist-detail-box">
                        <div className="reka-playlist-detail-head">
                          <button
                            type="button"
                            className="reka-playlist-back-btn"
                            onClick={() => setActivePlaylistView(null)}
                          >
                            <ArrowLeft size={16} />
                            <span>Listeler</span>
                          </button>
                          <div style={{ minWidth: 0 }}>
                            <strong>{activePlaylistView.title}</strong>
                            <small>{activePlaylistView.episodes.length} Bölüm</small>
                          </div>
                        </div>
                        {activePlaylistView.description && (
                          <p className="reka-playlist-detail-desc">
                            {activePlaylistView.description}
                          </p>
                        )}
                        <div className="reka-playlist-episodes-list">
                          {activePlaylistView.episodes.map((ep) => (
                            <button
                              key={ep.id}
                              type="button"
                              className="reka-playlist-episode-row"
                              onClick={() => navigate(`/reks?post=${ep.post_id}`)}
                            >
                              <div className="reka-playlist-ep-thumb">
                                {ep.mediaUrl ? (
                                  ep.mediaType === 'video' ? (
                                    <video src={ep.mediaUrl} muted playsInline preload="metadata" />
                                  ) : (
                                    <img src={ep.mediaUrl} alt="" loading="lazy" />
                                  )
                                ) : (
                                  <Film size={18} />
                                )}
                                <span className="reka-playlist-ep-num">Bölüm {ep.episode_number}</span>
                              </div>
                              <div className="reka-playlist-ep-meta">
                                <strong>{ep.episode_title || `Bölüm ${ep.episode_number}`}</strong>
                                <span>{ep.caption || 'Kısa videoyu izle'}</span>
                              </div>
                              <Play size={16} color="#7c3aed" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="reka-playlist-cards-grid">
                        {userPlaylists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            className="reka-playlist-card"
                            onClick={() => setActivePlaylistView(pl)}
                          >
                            <div className="reka-playlist-card-cover">
                              {pl.cover_url ? (
                                <video src={pl.cover_url} muted playsInline preload="metadata" />
                              ) : (
                                <Layers size={24} color="#a78bfa" />
                              )}
                              <span className="reka-playlist-card-count">
                                {pl.episodes.length} Bölüm
                              </span>
                            </div>
                            <div className="reka-playlist-card-body">
                              <strong>{pl.title}</strong>
                              {pl.description && <span>{pl.description}</span>}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : activeTab === 'reposts' ? (
                  repostItems.length === 0 ? (
                    <div className="empty-state-card">
                      <div className="empty-state-icon">
                        <Repeat2 size={24} aria-hidden="true" />
                      </div>
                      <h2 className="auth-title" style={{ fontSize: '1.08rem' }}>
                        Henüz repost yok
                      </h2>
                      <p className="auth-subtitle" style={{ maxWidth: 290 }}>
                        {isOwnProfile
                          ? 'Beğendiğin gönderileri veya Reks videolarını repostladığında notlarınla birlikte burada görünecek.'
                          : `@${profileData.username} henüz bir paylaşımı repostlamadı.`}
                      </p>
                    </div>
                  ) : (
                    <div className="media-grid-3" aria-label="Repostlar ızgarası">
                      {repostItems.map((item) => {
                        const cover = item.post.media[0];
                        const isVideo = cover?.media_type === 'video';
                        const reksCoverUrl = item.post.extras?.reks?.coverUrl;
                        const decodedMusic = decodeMusicLabel(item.musicLabel);
                        const chipLabel = item.note.trim()
                          ? item.note.trim()
                          : decodedMusic.track
                            ? `♫ ${decodedMusic.track.title}`
                            : decodedMusic.displayText
                              ? `♫ ${decodedMusic.displayText}`
                              : '';
                        return (
                          <button
                            key={item.repostId}
                            type="button"
                            className="media-grid-tile"
                            onClick={() => {
                              setSelectedPost(item.post);
                              setSelectedRepostContext({
                                reposterId: profileData.id,
                                reposterUsername: profileData.username,
                                reposterDisplayName: profileData.display_name,
                                reposterAvatarUrl: profileData.resolvedAvatarUrl,
                                note: item.note,
                                musicLabel: item.musicLabel,
                              });
                            }}
                            aria-label={item.post.caption || 'Repostu aç'}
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
                            ) : null}

                            {isVideo ? (
                              <>
                                <span className="media-grid-badge" aria-label="Reks">
                                  <Film size={14} />
                                </span>
                                <span className="reka-grid-views-badge" aria-hidden="true">
                                  <Play size={10} fill="#FFFFFF" color="#FFFFFF" />
                                  <span>{formatDecorativeReksViews(item.post)}</span>
                                </span>
                              </>
                            ) : item.post.media.length > 1 ? (
                              <span className="media-grid-badge" aria-hidden="true">
                                <Layers size={14} />
                              </span>
                            ) : null}

                            {chipLabel && (
                              <span className="reka-repost-grid-note-chip">{chipLabel}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : activeTab === 'reks' ? (
                  reksPosts.length === 0 ? (
                    <div className="empty-state-card">
                      <div className="empty-state-icon">
                        <Film size={24} aria-hidden="true" />
                      </div>
                      <h2 className="auth-title" style={{ fontSize: '1.1rem' }}>
                        {isOwnProfile ? 'İlk Reks videonu paylaş' : 'Henüz Reks yok'}
                      </h2>
                      <p className="auth-subtitle" style={{ maxWidth: 290 }}>
                        {isOwnProfile
                          ? 'Kısa dikey videolarını paylaşarak Reks sekmesinde yerini al.'
                          : `@${profileData.username} henüz bir Reks paylaşmadı.`}
                      </p>
                      {isOwnProfile && (
                        <Button
                          variant="primary"
                          leftIcon={<Film size={18} aria-hidden="true" />}
                          onClick={() => navigate('/create/reks')}
                        >
                          Reks oluştur
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="media-grid-3" aria-label="Reks ızgarası">
                      {reksPosts.map((post) => {
                        const cover = post.media[0];
                        const reksCoverUrl = post.extras?.reks?.coverUrl;
                        return (
                          <button
                            key={post.id}
                            type="button"
                            className="media-grid-tile media-grid-tile--reks"
                            onClick={() =>
                              navigate('/reels', { state: { priorityPostId: post.id } })
                            }
                            aria-label={post.caption || 'Reks videosunu aç'}
                          >
                            {reksCoverUrl ? (
                              <img src={reksCoverUrl} alt="" loading="lazy" />
                            ) : cover ? (
                              <video
                                src={`${cover.publicUrl}#t=3`}
                                muted
                                playsInline
                                preload="metadata"
                              />
                            ) : null}

                            <span className="media-grid-badge" aria-label="Reks">
                              <Film size={14} />
                            </span>
                            <span className="reka-grid-views-badge" aria-hidden="true">
                              <Play size={10} fill="#FFFFFF" color="#FFFFFF" />
                              <span>{formatDecorativeReksViews(post)}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : regularPosts.length === 0 ? (
                  <div className="empty-state-card">
                    <div className="empty-state-icon">
                      <Camera size={24} aria-hidden="true" />
                    </div>
                    <h2 className="auth-title" style={{ fontSize: '1.1rem' }}>
                      {isOwnProfile
                        ? 'İlk gönderini paylaş'
                        : 'Henüz gönderi paylaşılmamış'}
                    </h2>
                    <p className="auth-subtitle" style={{ maxWidth: 290 }}>
                      {isOwnProfile
                        ? 'Fotoğraflarını ve anılarını paylaşarak Reka profilini oluşturmaya başla.'
                        : `@${profileData.username} henüz bir gönderi paylaşmadı.`}
                    </p>
                    {isOwnProfile && (
                      <Button
                        variant="primary"
                        leftIcon={<ImagePlus size={18} aria-hidden="true" />}
                        onClick={() => navigate('/create')}
                      >
                        Gönderi oluştur
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="media-grid-3" aria-label="Gönderi ızgarası">
                    {regularPosts.map((post) => {
                      const cover = post.media[0];
                      const isVideo = cover?.media_type === 'video';
                      return (
                        <button
                          key={post.id}
                          type="button"
                          className="media-grid-tile"
                          onClick={() => {
                            setSelectedRepostContext(undefined);
                            setSelectedPost(post);
                          }}
                          aria-label={post.caption || 'Gönderiyi aç'}
                        >
                          {isVideo ? (
                            <video
                              src={`${cover.publicUrl}#t=3`}
                              muted
                              playsInline
                              preload="metadata"
                            />
                          ) : cover ? (
                            <img src={cover.publicUrl} alt="" loading="lazy" />
                          ) : null}

                          {isVideo ? (
                            <span className="media-grid-badge" aria-label="Video">
                              <Film size={14} />
                            </span>
                          ) : post.media.length > 1 ? (
                            <span className="media-grid-badge" aria-hidden="true">
                              <Layers size={14} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </>
      )}

      {/* Tam ekran profil fotoğrafı galerisi (en fazla 5 fotoğraf) */}
      {profileData && (
        <ProfilePhotoGalleryModal
          open={galleryOpen}
          photos={profileData.photos}
          fallbackUrl={profileData.resolvedAvatarUrl}
          username={profileData.username}
          onClose={() => setGalleryOpen(false)}
        />
      )}

      {/* Kullanıcının aktif hikâyeleri */}
      {storyViewerOpen && userStoryGroups.length > 0 && (
        <StoryViewerModal
          groups={userStoryGroups}
          initialGroupIndex={0}
          onClose={() => {
            setStoryViewerOpen(false);
            void loadProfile();
          }}
          onStoriesChanged={() => void loadProfile()}
        />
      )}

      {/* Seçilen gönderi detayı */}
      <BottomSheet
        open={Boolean(selectedPost)}
        onClose={() => {
          setSelectedPost(null);
          setSelectedRepostContext(undefined);
        }}
        title={selectedRepostContext ? 'Repost' : 'Gönderi'}
      >
        {selectedPost && (
          <PostCard
            post={selectedPost}
            repostContext={selectedRepostContext}
            onOpenComments={(p) => setCommentsPost(p)}
            onPostUpdated={handlePostUpdated}
            onPostDeleted={handlePostDeleted}
            onRepostChanged={(postId, reposted, note, musicLabel) => {
              if (!isOwnProfile) return;
              if (!reposted) {
                setRepostItems((prev) => prev.filter((item) => item.postId !== postId));
                if (selectedRepostContext) {
                  setSelectedPost(null);
                  setSelectedRepostContext(undefined);
                }
              } else {
                setRepostItems((prev) => {
                  const exists = prev.some((it) => it.postId === postId);
                  if (exists) {
                    return prev.map((it) =>
                      it.postId === postId ? { ...it, note, musicLabel } : it
                    );
                  }
                  if (!selectedPost || !user) return prev;
                  return [
                    {
                      repostId: `live-${postId}`,
                      postId,
                      reposterId: user.id,
                      note,
                      musicLabel,
                      repostedAt: new Date().toISOString(),
                      post: selectedPost,
                    },
                    ...prev,
                  ];
                });
                if (selectedRepostContext) {
                  setSelectedRepostContext((prev) =>
                    prev ? { ...prev, note, musicLabel } : prev
                  );
                }
              }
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
          if (selectedPost?.id === postId) {
            setSelectedPost((prev) =>
              prev
                ? { ...prev, commentsCount: Math.max(0, prev.commentsCount + delta) }
                : null
            );
          }
        }}
      />

      {/* Takip isteğini geri çekme menüsü */}
      <BottomSheet
        open={cancelReqMenuOpen}
        onClose={() => setCancelReqMenuOpen(false)}
        title={`@${profileData?.username}`}
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item sheet-menu-item--danger"
            onClick={() => void handleFollowToggle('cancel_request')}
            disabled={followBusy}
          >
            <UserMinus size={18} aria-hidden="true" />
            <span>{followBusy ? 'İşleniyor...' : 'Takip isteğini geri çek'}</span>
          </button>
        </div>
      </BottomSheet>

      {/* Takipten çıkma açılır menüsü */}
      <BottomSheet
        open={unfollowMenuOpen}
        onClose={() => setUnfollowMenuOpen(false)}
        title={`@${profileData?.username}`}
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item sheet-menu-item--danger"
            onClick={() => void handleFollowToggle('unfollow')}
            disabled={followBusy}
          >
            <UserMinus size={18} aria-hidden="true" />
            <span>{followBusy ? 'İşleniyor...' : 'Takipten çık'}</span>
          </button>
        </div>
      </BottomSheet>

      {/* Hesap değiştirme & Ayarlar & Oluştur menüleri */}
      <AccountSwitcherSheet
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
      />

      <BottomSheet
        open={createMenuOpen}
        onClose={() => setCreateMenuOpen(false)}
        title="Oluştur"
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
            <ImagePlus size={19} aria-hidden="true" />
            <span>Gönderi oluştur</span>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setCreateMenuOpen(false);
              navigate('/create/story');
            }}
          >
            <Camera size={19} aria-hidden="true" />
            <span>Hikâye paylaş</span>
          </button>
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setCreateMenuOpen(false);
              navigate('/create/reks');
            }}
          >
            <Film size={19} aria-hidden="true" />
            <span>Reks videosu paylaş</span>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Ayarlar"
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            role="switch"
            aria-checked={isDarkMode}
            className="sheet-menu-item reka-settings-toggle-row"
            onClick={toggleAppTheme}
          >
            <span className="reka-settings-toggle-left">
              {isDarkMode ? (
                <Moon size={18} aria-hidden="true" />
              ) : (
                <Sun size={18} aria-hidden="true" />
              )}
              <span className="reka-settings-toggle-text">
                <span>Karanlık mod</span>
                <span className="reka-settings-toggle-sub">
                  {isDarkMode ? 'Açık — Koyu arayüz' : 'Kapalı — Beyaz arayüz'}
                </span>
              </span>
            </span>
            <span
              className={`reka-theme-switch ${isDarkMode ? 'reka-theme-switch--on' : ''}`}
              aria-hidden="true"
            >
              <span className="reka-theme-switch-thumb" />
            </span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              navigate('/profile/edit');
            }}
          >
            <Pencil size={18} aria-hidden="true" />
            <span>Profili düzenle</span>
          </button>

          {isAdminAccount(myAuthProfile) ? (
            <button
              type="button"
              className="sheet-menu-item reka-settings-admin-item"
              onClick={() => {
                setSettingsOpen(false);
                navigate('/admin/creator-applications');
              }}
            >
              <Shield size={18} color="#7c3aed" aria-hidden="true" />
              <span style={{ flex: 1, textAlign: 'left', fontWeight: 700 }}>
                Yönetici Paneli · İçerik Üreticisi Başvuruları
              </span>
              <span className="reka-settings-role-pill reka-settings-role-pill--admin">
                Yönetici
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                setSettingsOpen(false);
                navigate('/settings/creator-application');
              }}
            >
              {isCreatorAccount(myAuthProfile) ? (
                <CreatorTickBadge forceShow size={18} />
              ) : (
                <Sparkles size={18} color="#8b5cf6" aria-hidden="true" />
              )}
              <span style={{ flex: 1, textAlign: 'left' }}>İçerik Üreticisi Başvurusu</span>
              {isCreatorAccount(myAuthProfile) ? (
                <span className="reka-settings-role-pill reka-settings-role-pill--creator">
                  Onaylandı
                </span>
              ) : myCreatorAppStatus === 'pending' ? (
                <span className="reka-settings-role-pill reka-settings-role-pill--pending">
                  İnceleniyor
                </span>
              ) : myCreatorAppStatus === 'rejected' ? (
                <span className="reka-settings-role-pill reka-settings-role-pill--rejected">
                  Reddedildi
                </span>
              ) : null}
            </button>
          )}

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setLangSettingsTab('app');
              setLangSettingsOpen(true);
            }}
          >
            <Languages size={18} aria-hidden="true" />
            <span style={{ flex: 1, textAlign: 'left' }}>Dil ve çeviri</span>
            <span
              data-no-translate="true"
              style={{
                fontSize: '0.76rem',
                fontWeight: 700,
                color: '#7D8D99',
              }}
            >
              {getLanguageInfo(appLanguage).shortTag} / {getLanguageInfo(autoTranslateLanguage).shortTag}
            </span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setArchiveSheetOpen(true);
              if (user) {
                setArchiveLoading(true);
                void fetchArchivedStories(user.id)
                  .then(setArchivedStories)
                  .finally(() => setArchiveLoading(false));
              }
            }}
          >
            <Archive size={18} aria-hidden="true" />
            <span>Hikâye arşivi</span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setActiveSavedFolderId(null);
              setCreatingSavedFolder(false);
              setSavedSheetOpen(true);
              if (user) {
                void fetchSavedFolders(user.id).then(setSavedFolders);
              }
            }}
          >
            <Bookmark size={18} aria-hidden="true" />
            <span>
              Kaydedilenler{savedPosts.length > 0 ? ` (${savedPosts.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setLikedSheetOpen(true);
            }}
          >
            <Heart size={18} aria-hidden="true" />
            <span>
              Beğendiğim içerikler{likedPosts.length > 0 ? ` (${likedPosts.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setTaggedSheetOpen(true);
            }}
          >
            <Tag size={18} aria-hidden="true" />
            <span>
              Etiketlendiğim gönderiler
              {taggedPosts.length > 0 ? ` (${taggedPosts.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setCallHistoryOpen(true);
            }}
          >
            <Phone size={18} aria-hidden="true" />
            <span>Arama geçmişi</span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setNotifPrefsOpen(true);
            }}
          >
            <Bell size={18} aria-hidden="true" />
            <span>Bildirim tercihleri</span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              setMediaSettingsOpen(true);
            }}
          >
            <Camera size={18} aria-hidden="true" />
            <span>Kamera, mikrofon ve Bluetooth ayarları</span>
          </button>

          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => {
              setSettingsOpen(false);
              navigate('/account-info');
            }}
          >
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Özel hesap bilgileri ve güvenlik</span>
          </button>

          <button
            type="button"
            className="sheet-menu-item sheet-menu-item--danger"
            onClick={async () => {
              setSettingsOpen(false);
              if (user) {
                const res = await removeAccountFromDevice(user.id);
                if (res.signedOutAll) {
                  navigate('/', { replace: true });
                }
              }
            }}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Çıkış yap</span>
          </button>
        </div>
      </BottomSheet>
      {profileData && (
        <ShareToChatSheet
          open={shareProfileOpen}
          contentType="profile"
          contentId={profileData.id}
          titlePreview={`@${profileData.username} · ${profileData.display_name}`}
          onClose={() => setShareProfileOpen(false)}
        />
      )}
      <MediaDevicesSettingsModal
        open={mediaSettingsOpen}
        onClose={() => setMediaSettingsOpen(false)}
      />
      <CallHistoryModal
        open={callHistoryOpen}
        onClose={() => setCallHistoryOpen(false)}
      />
      <NotificationPreferencesModal
        open={notifPrefsOpen}
        onClose={() => setNotifPrefsOpen(false)}
      />

      {/* Ayarlar -> Dil ve çeviri (7 Dil: Uygulama Dili & Otomatik Çeviri Dili) */}
      <BottomSheet
        open={langSettingsOpen}
        onClose={() => setLangSettingsOpen(false)}
        title="Dil ve çeviri"
      >
        <div className="reka-lang-settings-wrap">
          <div className="reka-lang-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={langSettingsTab === 'app'}
              className={`reka-lang-tab ${
                langSettingsTab === 'app' ? 'reka-lang-tab--active' : ''
              }`}
              onClick={() => setLangSettingsTab('app')}
            >
              <Globe size={15} aria-hidden="true" />
              <span>Uygulama dili</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={langSettingsTab === 'translate'}
              className={`reka-lang-tab ${
                langSettingsTab === 'translate' ? 'reka-lang-tab--active' : ''
              }`}
              onClick={() => setLangSettingsTab('translate')}
            >
              <Languages size={15} aria-hidden="true" />
              <span>Otomatik çeviri dili</span>
            </button>
          </div>

          <p className="reka-lang-desc">
            {langSettingsTab === 'app'
              ? 'Uygulamadaki tüm menüler, butonlar ve arayüz yazıları seçtiğin dilde görünür.'
              : 'Sohbette bir mesaja basılı tutup "Çevir" dediğinde mesajlar bu dile çevrilir.'}
          </p>

          <div className="reka-lang-list">
            {APP_LANGUAGES.map((lang) => {
              const isSelected =
                langSettingsTab === 'app'
                  ? appLanguage === lang.code
                  : autoTranslateLanguage === lang.code;
              return (
                <button
                  key={`${langSettingsTab}-${lang.code}`}
                  type="button"
                  className={`reka-lang-row ${isSelected ? 'reka-lang-row--selected' : ''}`}
                  onClick={() => {
                    if (langSettingsTab === 'app') {
                      setAppLanguage(lang.code);
                    } else {
                      setAutoTranslateLanguage(lang.code);
                    }
                  }}
                >
                  <span className="reka-lang-badge" data-no-translate="true">
                    {lang.shortTag}
                  </span>
                  <div className="reka-lang-labels">
                    <strong data-no-translate="true">{lang.nativeName}</strong>
                    <span data-no-translate="true">{lang.turkishName}</span>
                  </div>
                  {isSelected && (
                    <span className="reka-lang-check" aria-label="Aktif">
                      <Check size={16} strokeWidth={2.8} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      {/* Ayarlar -> Hikâye Arşivi (Yalnızca kendi 24 saati dolmuş hikâyeleri, salt görüntüleme) */}
      <BottomSheet
        open={archiveSheetOpen}
        onClose={() => setArchiveSheetOpen(false)}
        title="Hikâye arşivi"
      >
        {archiveLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '32px 0' }}>
            <Loader2 size={24} className="spin" color="#5F6D78" />
            <span className="auth-subtitle">Arşiv yükleniyor...</span>
          </div>
        ) : archivedStories.length === 0 ? (
          <div className="empty-state-card" style={{ margin: '6px 0' }}>
            <div className="empty-state-icon">
              <Archive size={24} aria-hidden="true" />
            </div>
            <h3 style={{ margin: '6px 0 4px', fontSize: '1rem', color: '#5F6D78' }}>
              Hikâye arşivin henüz boş
            </h3>
            <p className="auth-subtitle" style={{ margin: 0 }}>
              Paylaştığın hikâyeler 24 saat dolduktan sonra yalnızca senin görebileceğin şekilde burada saklanır.
            </p>
          </div>
        ) : (
          <div className="media-grid-3 reka-saved-sheet-grid" aria-label="Hikâye arşivi ızgarası">
            {archivedStories.map((st, idx) => (
              <button
                key={`arch-${st.id}`}
                type="button"
                className="media-grid-tile media-grid-tile--archive"
                onClick={() => setActiveArchiveIdx(idx)}
                aria-label={`${formatTurkishArchiveDate(st.created_at)} tarihli arşiv hikâyesini görüntüle`}
              >
                {st.media_type === 'video' ? (
                  <video
                    src={`${st.mediaUrl}#t=0.5`}
                    muted
                    playsInline
                    preload="metadata"
                    className="reka-archive-lowres-media"
                    style={{ filter: getMediaFilter(st.filter_name).cssFilter }}
                  />
                ) : (
                  <img
                    src={st.mediaUrl}
                    alt=""
                    loading="lazy"
                    className="reka-archive-lowres-media"
                    style={{ filter: getMediaFilter(st.filter_name).cssFilter }}
                  />
                )}
                <span className="reka-archive-date-badge">
                  {formatTurkishArchiveDate(st.created_at, true)}
                </span>
              </button>
            ))}
          </div>
        )}
      </BottomSheet>

      {/* Salt Görüntüleme Düşük Çözünürlüklü Arşiv Hikâye Görüntüleyici (Paylaşım / İletme Yok) */}
      {activeArchiveIdx !== null && archivedStories[activeArchiveIdx] && (() => {
        const story = archivedStories[activeArchiveIdx];
        const filterDef = getMediaFilter(story.filter_name);
        return (
          <div
            className="reka-archive-viewer-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Arşiv hikâyesi görüntüleyici"
            onClick={() => setActiveArchiveIdx(null)}
          >
            <div
              className="reka-archive-viewer-stage"
              onClick={(e) => e.stopPropagation()}
            >
              {story.media_type === 'video' ? (
                <video
                  key={story.id}
                  src={story.mediaUrl}
                  autoPlay
                  loop
                  playsInline
                  className="reka-archive-viewer-media"
                  style={{ filter: filterDef.cssFilter }}
                />
              ) : (
                <img
                  key={story.id}
                  src={story.mediaUrl}
                  alt="Arşiv hikâyesi"
                  className="reka-archive-viewer-media"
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

              {/* Üst Bar: Sol Kapat + Sağ Üstte Atıldığı Tarih (örn. 10 Kasım 2022) */}
              <div className="reka-archive-viewer-topbar">
                <button
                  type="button"
                  className="reka-archive-viewer-close"
                  onClick={() => setActiveArchiveIdx(null)}
                  aria-label="Kapat"
                >
                  <X size={20} />
                </button>
                <span className="reka-archive-viewer-date-pill">
                  {formatTurkishArchiveDate(story.created_at, false)}
                </span>
              </div>

              {/* Önceki / Sonraki Arşiv Hikâyesi Gezinme */}
              {activeArchiveIdx > 0 && (
                <button
                  type="button"
                  className="reka-archive-nav-btn reka-archive-nav-btn--left"
                  onClick={() => setActiveArchiveIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
                  aria-label="Önceki arşiv hikâyesi"
                >
                  <ChevronLeft size={22} />
                </button>
              )}
              {activeArchiveIdx < archivedStories.length - 1 && (
                <button
                  type="button"
                  className="reka-archive-nav-btn reka-archive-nav-btn--right"
                  onClick={() =>
                    setActiveArchiveIdx((i) =>
                      i !== null && i < archivedStories.length - 1 ? i + 1 : i
                    )
                  }
                  aria-label="Sonraki arşiv hikâyesi"
                >
                  <ChevronRight size={22} />
                </button>
              )}

              {/* Alt Salt Görüntüleme Bilgisi (Yeniden paylaşım yok) */}
              <div className="reka-archive-viewer-footer">
                {story.caption && <p>{story.caption}</p>}
                <span>Arşiv · Yalnızca sen görebilirsin</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Ayarlar -> Kaydedilenler (Klasörlü Görünüm) */}
      <BottomSheet
        open={savedSheetOpen}
        onClose={() => {
          setSavedSheetOpen(false);
          setActiveSavedFolderId(null);
          setCreatingSavedFolder(false);
        }}
        title={
          activeSavedFolderId === '__general__'
            ? 'Genel'
            : activeSavedFolderId
              ? savedFolders.find((f) => f.id === activeSavedFolderId)?.name || 'Klasör'
              : 'Kaydedilenler'
        }
      >
        {activeSavedFolderId ? (
          (() => {
            const folderPosts =
              activeSavedFolderId === '__general__'
                ? savedPosts
                : (() => {
                    const folder = savedFolders.find((f) => f.id === activeSavedFolderId);
                    if (!folder) return [];
                    const postMap = new Map(savedPosts.map((p) => [p.id, p]));
                    return folder.postIds
                      .map((id) => postMap.get(id))
                      .filter((p): p is PostItem => Boolean(p));
                  })();

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="reka-folder-drill-bar">
                  <button
                    type="button"
                    className="reka-folder-back-btn"
                    onClick={() => setActiveSavedFolderId(null)}
                  >
                    <ArrowLeft size={16} />
                    <span>Klasörlere dön</span>
                  </button>
                  {activeSavedFolderId !== '__general__' && (
                    <button
                      type="button"
                      className="reka-folder-delete-btn"
                      disabled={savedFolderBusy}
                      onClick={() => void handleDeleteProfileSavedFolder(activeSavedFolderId)}
                    >
                      <Trash2 size={14} />
                      <span>Klasörü sil</span>
                    </button>
                  )}
                </div>

                {folderPosts.length === 0 ? (
                  <div className="empty-state-card" style={{ margin: '6px 0' }}>
                    <div className="empty-state-icon">
                      <Bookmark size={24} aria-hidden="true" />
                    </div>
                    <h3 style={{ margin: '6px 0 4px', fontSize: '0.98rem', color: '#5F6D78' }}>
                      Bu klasörde henüz gönderi yok
                    </h3>
                    <p className="auth-subtitle" style={{ margin: 0 }}>
                      Gönderilerdeki kaydet tuşuna basılı tutarak bu klasöre ekleyebilirsin.
                    </p>
                  </div>
                ) : (
                  <div className="media-grid-3 reka-saved-sheet-grid" aria-label="Klasör gönderileri">
                    {folderPosts.map((post) => {
                      const cover = post.media[0];
                      const isVideo = cover?.media_type === 'video';
                      return (
                        <button
                          key={`folder-post-${post.id}`}
                          type="button"
                          className="media-grid-tile"
                          onClick={() => {
                            setSavedSheetOpen(false);
                            setSelectedRepostContext(undefined);
                            setSelectedPost(post);
                          }}
                          aria-label={post.caption || 'Kaydedilen gönderiyi aç'}
                        >
                          {isVideo ? (
                            <video src={cover.publicUrl} muted playsInline preload="metadata" />
                          ) : cover ? (
                            <img src={cover.publicUrl} alt="" loading="lazy" />
                          ) : null}
                          {isVideo ? (
                            <span className="media-grid-badge" aria-label="Kısa video">
                              <Film size={14} />
                            </span>
                          ) : post.media.length > 1 ? (
                            <span className="media-grid-badge" aria-hidden="true">
                              <Layers size={14} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {creatingSavedFolder && (
              <form
                onSubmit={(e) => void handleCreateProfileSavedFolder(e)}
                className="reka-save-folder-create-form"
              >
                <input
                  type="text"
                  className="field-input"
                  maxLength={40}
                  placeholder="Yeni klasör adı..."
                  value={newSavedFolderName}
                  onChange={(e) => setNewSavedFolderName(e.target.value)}
                  autoFocus
                  disabled={savedFolderBusy}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={savedFolderBusy}
                    loadingText="Oluşturuluyor..."
                    disabled={!newSavedFolderName.trim()}
                  >
                    Oluştur
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setCreatingSavedFolder(false);
                      setNewSavedFolderName('');
                    }}
                  >
                    İptal
                  </Button>
                </div>
              </form>
            )}

            {/* Klasörler kare ızgarası: En başta kare "Yeni klasör" butonu + Genel + Özel Klasörler */}
            <div className="reka-saved-folders-grid">
              {/* 1) En başta kare Yeni Klasör oluşturma butonu */}
              <button
                type="button"
                className="reka-saved-folder-card reka-saved-folder-card--new"
                onClick={() => setCreatingSavedFolder((v) => !v)}
              >
                <div className="reka-saved-folder-square reka-saved-folder-square--new">
                  <FolderPlus size={28} color="#5F6D78" />
                  <span>Yeni klasör</span>
                </div>
                <div className="reka-saved-folder-card-title">Klasör oluştur</div>
                <div className="reka-saved-folder-card-sub">Yeni kaydetme klasörü</div>
              </button>

              {/* 2) Genel (varsayılan tüm kaydedilenler) */}
              <button
                type="button"
                className="reka-saved-folder-card"
                onClick={() => setActiveSavedFolderId('__general__')}
              >
                <div className="reka-saved-folder-square">
                  {savedPosts.length > 0 ? (
                    <div className="reka-saved-folder-collage">
                      {savedPosts.slice(0, 4).map((p) => {
                        const c = p.media[0];
                        return c?.media_type === 'video' ? (
                          <video key={p.id} src={c.publicUrl} muted playsInline preload="metadata" />
                        ) : c ? (
                          <img key={p.id} src={c.publicUrl} alt="" loading="lazy" />
                        ) : (
                          <div key={p.id} className="reka-saved-folder-collage-empty" />
                        );
                      })}
                    </div>
                  ) : (
                    <Bookmark size={28} color="#7D8D99" />
                  )}
                </div>
                <div className="reka-saved-folder-card-title">Genel</div>
                <div className="reka-saved-folder-card-sub">{savedPosts.length} gönderi</div>
              </button>

              {/* 3) Kullanıcının oluşturduğu özel klasörler */}
              {savedFolders.map((folder) => {
                const postMap = new Map(savedPosts.map((p) => [p.id, p]));
                const folderPosts = folder.postIds
                  .map((id) => postMap.get(id))
                  .filter((p): p is PostItem => Boolean(p));

                return (
                  <button
                    key={folder.id}
                    type="button"
                    className="reka-saved-folder-card"
                    onClick={() => setActiveSavedFolderId(folder.id)}
                  >
                    <div className="reka-saved-folder-square">
                      {folderPosts.length > 0 ? (
                        <div className="reka-saved-folder-collage">
                          {folderPosts.slice(0, 4).map((p) => {
                            const c = p.media[0];
                            return c?.media_type === 'video' ? (
                              <video key={p.id} src={c.publicUrl} muted playsInline preload="metadata" />
                            ) : c ? (
                              <img key={p.id} src={c.publicUrl} alt="" loading="lazy" />
                            ) : (
                              <div key={p.id} className="reka-saved-folder-collage-empty" />
                            );
                          })}
                        </div>
                      ) : (
                        <Folder size={28} color="#7D8D99" />
                      )}
                    </div>
                    <div className="reka-saved-folder-card-title">{folder.name}</div>
                    <div className="reka-saved-folder-card-sub">
                      {folderPosts.length} gönderi
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Ayarlar -> Beğendiğim içerikler */}
      <BottomSheet
        open={likedSheetOpen}
        onClose={() => setLikedSheetOpen(false)}
        title="Beğendiğim içerikler"
      >
        {likedPosts.length === 0 ? (
          <div className="empty-state-card" style={{ margin: '6px 0' }}>
            <div className="empty-state-icon">
              <Heart size={24} aria-hidden="true" />
            </div>
            <h3 style={{ margin: '6px 0 4px', fontSize: '1rem', color: '#5F6D78' }}>
              Henüz beğendiğin içerik yok
            </h3>
            <p className="auth-subtitle" style={{ margin: 0 }}>
              Beğendiğin gönderiler ve kısa videolar burada listelenir.
            </p>
          </div>
        ) : (
          <div className="media-grid-3 reka-saved-sheet-grid" aria-label="Beğenilen içerikler">
            {likedPosts.map((post) => {
              const cover = post.media[0];
              const isVideo = cover?.media_type === 'video';
              return (
                <button
                  key={`liked-${post.id}`}
                  type="button"
                  className="media-grid-tile"
                  onClick={() => {
                    setLikedSheetOpen(false);
                    setSelectedRepostContext(undefined);
                    setSelectedPost(post);
                  }}
                  aria-label={post.caption || 'Beğenilen gönderiyi aç'}
                >
                  {isVideo ? (
                    <video src={cover.publicUrl} muted playsInline preload="metadata" />
                  ) : cover ? (
                    <img src={cover.publicUrl} alt="" loading="lazy" />
                  ) : null}
                  {isVideo ? (
                    <span className="media-grid-badge" aria-label="Kısa video">
                      <Film size={14} />
                    </span>
                  ) : post.media.length > 1 ? (
                    <span className="media-grid-badge" aria-hidden="true">
                      <Layers size={14} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Ayarlar -> Etiketlendiğim gönderiler */}
      <BottomSheet
        open={taggedSheetOpen}
        onClose={() => setTaggedSheetOpen(false)}
        title="Etiketlendiğim gönderiler"
      >
        {taggedPosts.length === 0 ? (
          <div className="empty-state-card" style={{ margin: '6px 0' }}>
            <div className="empty-state-icon">
              <Tag size={24} aria-hidden="true" />
            </div>
            <h3 style={{ margin: '6px 0 4px', fontSize: '1rem', color: '#5F6D78' }}>
              Henüz etiketlendiğin gönderi yok
            </h3>
            <p className="auth-subtitle" style={{ margin: 0 }}>
              Başka kullanıcılar seni gönderilerinde etiketlediğinde burada görünecek.
            </p>
          </div>
        ) : (
          <div className="media-grid-3 reka-saved-sheet-grid" aria-label="Etiketlenilen gönderiler">
            {taggedPosts.map((post) => {
              const cover = post.media[0];
              const isVideo = cover?.media_type === 'video';
              return (
                <button
                  key={`tagged-${post.id}`}
                  type="button"
                  className="media-grid-tile"
                  onClick={() => {
                    setTaggedSheetOpen(false);
                    setSelectedRepostContext(undefined);
                    setSelectedPost(post);
                  }}
                  aria-label={post.caption || 'Etiketlenilen gönderiyi aç'}
                >
                  {isVideo ? (
                    <video src={cover.publicUrl} muted playsInline preload="metadata" />
                  ) : cover ? (
                    <img src={cover.publicUrl} alt="" loading="lazy" />
                  ) : null}
                  {isVideo ? (
                    <span className="media-grid-badge" aria-label="Kısa video">
                      <Film size={14} />
                    </span>
                  ) : post.media.length > 1 ? (
                    <span className="media-grid-badge" aria-hidden="true">
                      <Layers size={14} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* Profil Not Detayı (Görseldeki gibi şarkı oynatıcı + not metni + hızlı yanıt) */}
      <BottomSheet
        open={Boolean(noteDetailOpen && profileNote && profileData)}
        onClose={() => setNoteDetailOpen(false)}
        title={
          profileNote && profileData
            ? `${profileData.username} · ${formatRelativeTurkishTime(profileNote.created_at)}`
            : 'Not'
        }
      >
        {profileNote && profileData && (() => {
          const rich = getNoteRichMeta(profileNote.music_track);
          const fontStyle = getNoteFontStyle(rich?.fontId, rich?.textEffect, rich?.textColor);
          const hasSong = hasRealMusicTrack(profileNote.music_track);
          const song = profileNote.music_track;

          const sendQuickReply = async (textToSend: string) => {
            if (!user || !textToSend.trim() || noteReplyBusy) return;
            setNoteReplyBusy(true);
            try {
              const convId = await createOrGetDirectConversation(profileNote.author_id);
              await sendChatMessage({
                conversationId: convId,
                senderId: user.id,
                messageType: 'note_reply',
                body: textToSend.trim(),
                metadata: {
                  note_body: profileNote.body,
                  note_author: profileData.username,
                },
              });
              setNoteReplyText('');
              setNoteDetailOpen(false);
              navigate(`/messages/${convId}`);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Nota yanıt gönderilemedi.');
            } finally {
              setNoteReplyBusy(false);
            }
          };

          return (
            <div className="reka-profile-note-sheet">
              <div className="reka-profile-note-sheet-top">
                <RekaAvatar
                  src={profileData.resolvedAvatarUrl}
                  displayName={profileData.display_name}
                  username={profileData.username}
                  size={48}
                  disablePhotoPreview
                />
                {hasSong && song ? (
                  <button
                    type="button"
                    className={`reka-profile-note-music-bar ${
                      noteAudioPlaying ? 'reka-profile-note-music-bar--playing' : ''
                    }`}
                    onClick={() => toggleProfileNoteAudio(song.previewUrl)}
                  >
                    <span className="reka-profile-note-music-icon">
                      {noteAudioPlaying ? <Pause size={14} /> : <Play size={14} />}
                    </span>
                    <span className="reka-profile-note-music-label">
                      <strong>{song.title}</strong>
                      {song.artist ? ` · ${song.artist}` : ''}
                    </span>
                  </button>
                ) : (
                  <div className="reka-profile-note-author-pill">
                    <strong>@{profileData.username}</strong>
                    <span>not paylaştı</span>
                  </div>
                )}
              </div>

              {rich?.videoNoteUrl && (
                <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                  <VideoNoteBubble
                    src={rich.videoNoteUrl}
                    durationMs={rich.videoNoteDurationMs}
                    isOwn={isOwnProfile}
                  />
                </div>
              )}

              {rich?.voiceNoteUrl && (
                <CompactVoicePlayer
                  src={rich.voiceNoteUrl}
                  durationMs={rich.voiceNoteDurationMs || 0}
                  waveform={rich.voiceNoteWaveform}
                  effectLabel={rich.voiceEffectLabel}
                  variant="note"
                />
              )}

              {rich?.gifUrl && (
                <img
                  src={rich.gifUrl}
                  alt="Not GIF"
                  style={{
                    maxWidth: 190,
                    maxHeight: 150,
                    borderRadius: 14,
                    alignSelf: 'center',
                    objectFit: 'cover',
                  }}
                />
              )}

              {rich?.stickerEmoji && (
                <div style={{ fontSize: '2.4rem', textAlign: 'center' }}>
                  {rich.stickerEmoji}
                </div>
              )}

              {profileNote.body.trim() &&
                !['🎵', '🎥', '🎙️', 'GIF'].includes(profileNote.body.trim()) && (
                <p className="reka-profile-note-sheet-text" style={fontStyle}>
                  <MentionText
                    text={profileNote.body}
                    onBeforeNavigate={() => setNoteDetailOpen(false)}
                  />
                </p>
              )}

              {isOwnProfile ? (
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setNoteDetailOpen(false);
                      navigate('/messages');
                    }}
                  >
                    Notu düzenle
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    style={{ color: '#A33E4B', borderColor: 'rgba(163, 62, 75, 0.35)' }}
                    onClick={async () => {
                      if (!user) return;
                      try {
                        await deleteMyNote(user.id);
                        setProfileNote(null);
                        setNoteDetailOpen(false);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Not silinemedi.');
                      }
                    }}
                  >
                    Notu sil
                  </Button>
                </div>
              ) : (
                <form
                  className="reka-profile-note-reply-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendQuickReply(noteReplyText);
                  }}
                >
                  <input
                    type="text"
                    className="field-input"
                    style={{ flex: 1, minHeight: 40, borderRadius: 999 }}
                    placeholder={`${profileData.username} adlı kişiye yanıt ver...`}
                    value={noteReplyText}
                    onChange={(e) => setNoteReplyText(e.target.value)}
                    disabled={noteReplyBusy}
                  />
                  {!noteReplyText.trim() ? (
                    <div className="reka-profile-note-quick-emojis">
                      {['❤️', '🔥', '😍'].map((em) => (
                        <button
                          key={em}
                          type="button"
                          className="reka-profile-note-quick-emoji-btn"
                          disabled={noteReplyBusy}
                          onClick={() => void sendQuickReply(em)}
                          aria-label={`${em} tepkisi gönder`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="submit"
                      className="icon-action-btn"
                      disabled={noteReplyBusy}
                      aria-label="Yanıt gönder"
                      style={{
                        backgroundColor: '#5F6D78',
                        color: '#F4F8FA',
                        borderRadius: '999px',
                      }}
                    >
                      <Send size={16} />
                    </button>
                  )}
                </form>
              )}
            </div>
          );
        })()}
      </BottomSheet>

      {/* Ortak takipçiler listesi */}
      <BottomSheet
        open={mutualsSheetOpen}
        onClose={() => setMutualsSheetOpen(false)}
        title="Ortak takipçiler"
      >
        <div className="sheet-menu-list" style={{ maxHeight: '58vh', overflowY: 'auto' }}>
          {mutualFollowers.map((person) => (
            <button
              key={`mutual-${person.id}`}
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                setMutualsSheetOpen(false);
                navigate(`/u/${person.username}`);
              }}
            >
              <RekaAvatar
                src={person.resolvedAvatarUrl}
                displayName={person.display_name}
                username={person.username}
                size={38}
                disablePhotoPreview
              />
              <div style={{ textAlign: 'left', minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#5F6D78' }}>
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
          ))}
        </div>
      </BottomSheet>

      {/* Öne Çıkan Hızlı Menü (Kendi profilinde uzun basınca düzenle / sil) */}
      <BottomSheet
        open={Boolean(highlightMenuTarget)}
        onClose={() => setHighlightMenuTarget(null)}
        title={highlightMenuTarget?.title || 'Öne Çıkan'}
      >
        {highlightMenuTarget && (
          <div className="sheet-menu-list">
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                const targetHl = highlightMenuTarget;
                setHighlightMenuTarget(null);
                setHighlightEditorMode('edit');
                setEditingHighlight(targetHl);
                setHighlightEditorOpen(true);
              }}
            >
              <Pencil size={18} aria-hidden="true" />
              <span>Öne çıkanı düzenle</span>
            </button>
            <button
              type="button"
              className="sheet-menu-item sheet-menu-item--danger"
              disabled={deletingHighlight}
              onClick={async () => {
                if (!user || !highlightMenuTarget) return;
                setDeletingHighlight(true);
                try {
                  const removedTitle = highlightMenuTarget.title;
                  await deleteHighlight(user.id, highlightMenuTarget.id);
                  setHighlights((prev) =>
                    prev.filter((h) => h.id !== highlightMenuTarget.id)
                  );
                  setHighlightMenuTarget(null);
                  setHighlightToast(`"${removedTitle}" öne çıkanı silindi.`);
                  setTimeout(() => setHighlightToast(null), 2400);
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Öne çıkan silinemedi.'
                  );
                } finally {
                  setDeletingHighlight(false);
                }
              }}
            >
              <Trash2 size={18} aria-hidden="true" />
              <span>{deletingHighlight ? 'Siliniyor...' : 'Öne çıkanı sil'}</span>
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Öne Çıkan Oluşturma / Düzenleme Tam Ekran Modalı */}
      {user && isOwnProfile && (
        <HighlightEditorModal
          open={highlightEditorOpen}
          userId={user.id}
          mode={highlightEditorMode}
          editingHighlight={editingHighlight}
          currentHighlightCount={highlights.length}
          onClose={() => setHighlightEditorOpen(false)}
          onSaved={async (_hl, message) => {
            if (profileData) {
              const latest = await fetchUserHighlights(profileData.id).catch(() => highlights);
              setHighlights(latest);
            }
            setHighlightToast(message);
            setTimeout(() => setHighlightToast(null), 2600);
          }}
        />
      )}

      {/* Öne Çıkan Tam Ekran İzleyici */}
      {highlightViewerIndex !== null && profileData && user && highlights.length > 0 && (
        <HighlightViewerModal
          highlights={highlights}
          initialIndex={highlightViewerIndex}
          owner={{
            id: profileData.id,
            username: profileData.username,
            display_name: profileData.display_name,
            avatar_url: profileData.avatar_url,
            avatar_path: profileData.avatar_path,
            bio: profileData.bio,
            website: profileData.website,
            is_private: profileData.is_private,
            resolvedAvatarUrl: profileData.resolvedAvatarUrl,
          }}
          isOwnProfile={isOwnProfile}
          userId={user.id}
          onClose={() => setHighlightViewerIndex(null)}
          onEditHighlight={(hl) => {
            setHighlightViewerIndex(null);
            setHighlightEditorMode('edit');
            setEditingHighlight(hl);
            setHighlightEditorOpen(true);
          }}
          onHighlightsChanged={async () => {
            const latest = await fetchUserHighlights(profileData.id).catch(() => highlights);
            setHighlights(latest);
          }}
        />
      )}
      {/* Profil Oyun Daveti Seçici (3D Bilardo & 3D Satranç) */}
      <BottomSheet
        open={gameInviteSheetOpen}
        onClose={() => setGameInviteSheetOpen(false)}
        title={`@${profileData?.username || 'kullanıcı'} ile Oyna`}
      >
        <div className="reka-dm-games-picker">
          <button
            type="button"
            className="reka-dm-games-option"
            disabled={racingInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || racingInviteBusy) return;
              setRacingInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const room = await createRacingRoom({
                  trackId: 'neon_metropol',
                  maxPlayers: 8,
                  queueType: 'friends',
                  isPublic: false,
                  inviteUserIds: [profileData.id],
                  conversationId: convId,
                });
                const track = getTrackSpec(room.track_id);
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🏎️ ${myAuthProfile?.display_name || myAuthProfile?.username || 'Reka'} seni ${track.name} pistinde 3D Araba Yarışına davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'racing_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: myAuthProfile?.display_name || myAuthProfile?.username || 'Oyuncu',
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                      trackId: track.id,
                      trackName: track.name,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/racing/${room.id}`);
              } catch (err) {
                setError(formatRacingErrorMessage(err));
              } finally {
                setRacingInviteBusy(false);
              }
            }}
          >
            <div
              className="reka-games-hero-ball"
              style={{
                width: 46,
                height: 46,
                background: 'linear-gradient(135deg, #7c3aed, #db2777)',
              }}
            >
              <span style={{ width: 26, height: 26, fontSize: '0.95rem' }}>🏎️</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Reka Velocity 3D — Araba Yarışı (2–10 Oyuncu)</strong>
              <span>
                {racingInviteBusy
                  ? 'Yarış odası kuruluyor...'
                  : '40 araç ve 20 pistte canlı 3D yarış daveti'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={billiardsInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || billiardsInviteBusy) return;
              setBilliardsInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const match = await supabaseBilliardsTransport.createInvite(
                  profileData.id,
                  convId
                );
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎱 @${myAuthProfile?.username || 'reka'} seni 1v1 3D Bilardo maçına davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'billiards_invite',
                      matchId: match.id,
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                      inviterName: myAuthProfile?.display_name || 'Oyuncu',
                      opponentId: profileData.id,
                      opponentUsername: profileData.username,
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/billiards/${match.id}`);
              } catch (err) {
                setError(formatBilliardsErrorMessage(err));
              } finally {
                setBilliardsInviteBusy(false);
              }
            }}
          >
            <div className="reka-games-hero-ball" style={{ width: 46, height: 46 }}>
              <span style={{ width: 24, height: 24, fontSize: '0.8rem' }}>8</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>3D Bilardo (1v1)</strong>
              <span>{billiardsInviteBusy ? 'Davet gönderiliyor...' : '8-Top canlı bilardo daveti'}</span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={chessInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || chessInviteBusy) return;
              setChessInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const match = await createChessInvite({
                  opponentId: profileData.id,
                  timeControlSeconds: profileChessTc,
                  conversationId: convId,
                  isPublic: true,
                });
                const tcLabel =
                  profileChessTc === 0 ? 'Süresiz' : `${Math.round(profileChessTc / 60)} dk`;
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `♟️ @${myAuthProfile?.username || 'reka'} seni 1v1 3D Satranç maçına (${tcLabel}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'chess_invite',
                      matchId: match.id,
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                      timeControlLabel: tcLabel,
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/chess/${match.id}`);
              } catch (err) {
                setError(formatChessErrorMessage(err));
              } finally {
                setChessInviteBusy(false);
              }
            }}
          >
            <div className="reka-chess-hero-emblem" style={{ width: 46, height: 46, fontSize: '1.25rem' }}>
              ♟
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>3D Satranç (1v1)</strong>
              <span>{chessInviteBusy ? 'Davet gönderiliyor...' : 'Canlı satranç maçı daveti gönder'}</span>
            </div>
          </button>

          <div className="reka-chess-tc-row" aria-label="Satranç zaman kontrolü">
            {CHESS_TIME_CONTROLS.map((tc) => (
              <button
                key={`prof-tc-${tc.seconds}`}
                type="button"
                className={`reka-chess-tc-pill ${profileChessTc === tc.seconds ? 'is-active' : ''}`}
                onClick={() => setProfileChessTc(tc.seconds)}
              >
                {tc.shortLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={backgammonInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || backgammonInviteBusy) return;
              setBackgammonInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const match = await createBackgammonInvite({
                  opponentId: profileData.id,
                  conversationId: convId,
                });
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎲 @${myAuthProfile?.username || 'reka'} seni 1v1 Çevrim İçi Tavla maçına (#${match.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'backgammon_invite',
                      matchId: match.id,
                      roomCode: match.room_code,
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/backgammon/${match.id}`);
              } catch (err) {
                setError(formatBackgammonErrorMessage(err));
              } finally {
                setBackgammonInviteBusy(false);
              }
            }}
          >
            <div className="reka-bg-hero-emblem" style={{ width: 46, height: 46, fontSize: '1.25rem' }}>
              🎲
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Çevrim İçi Tavla (1v1)</strong>
              <span>
                {backgammonInviteBusy ? 'Oda kuruluyor...' : 'Canlı tavla maçı daveti gönder'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={unoInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || unoInviteBusy) return;
              setUnoInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const room = await createUnoRoom({
                  mode: 'private',
                  maxPlayers: 6,
                  targetScore: 500,
                  inviteUserIds: [profileData.id],
                  conversationId: convId,
                });
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🃏 @${myAuthProfile?.username || 'reka'} seni çevrim içi UNO masasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'uno_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                      targetScore: room.target_score,
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/uno/${room.id}`);
              } catch (err) {
                setError(formatUnoErrorMessage(err));
              } finally {
                setUnoInviteBusy(false);
              }
            }}
          >
            <div className="reka-uno-hero-emblem" style={{ width: 46, height: 46 }}>
              <span style={{ width: 36, height: 24, fontSize: '0.72rem' }}>UNO</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Klasik UNO (2–6 Oyuncu)</strong>
              <span>{unoInviteBusy ? 'Oda kuruluyor...' : 'Canlı UNO odası kur ve davet et'}</span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={liarCafeInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || liarCafeInviteBusy) return;
              setLiarCafeInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const room = await createLiarCafeRoom({
                  mode: 'private',
                  maxPlayers: 3,
                  inviteUserIds: [profileData.id],
                  conversationId: convId,
                });
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `💣 @${myAuthProfile?.username || 'reka'} seni Yalancı Kahvehane 3D masasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'liarcafe_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: myAuthProfile?.display_name || myAuthProfile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/liarcafe/${room.id}`);
              } catch (err) {
                setError(formatLiarCafeErrorMessage(err));
              } finally {
                setLiarCafeInviteBusy(false);
              }
            }}
          >
            <div className="reka-lc-hero-emblem" style={{ width: 46, height: 46, fontSize: '1.3rem' }}>
              <span>💣</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Yalancı Kahvehane 3D (2–4 Oyuncu)</strong>
              <span>
                {liarCafeInviteBusy ? '3D masa kuruluyor...' : 'Canlı 3D blöf & bomba masası kur ve davet et'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={drawGuessInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || drawGuessInviteBusy) return;
              setDrawGuessInviteBusy(true);
              try {
                const convId = await createOrGetDirectConversation(profileData.id);
                const room = await createDrawGuessRoom({
                  settings: {
                    maxPlayers: 8,
                    targetScore: 120,
                    isPublic: false,
                    language: 'tr',
                    drawSeconds: 80,
                    totalRounds: 3,
                    categoryIds: DRAWGUESS_DEFAULT_CATEGORY_IDS,
                  },
                  inviteUserIds: [profileData.id],
                  conversationId: convId,
                });
                await sendChatMessage({
                  conversationId: convId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎨 @${myAuthProfile?.username || 'reka'} seni Çiz ve Tahmin odasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'drawguess_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: myAuthProfile?.display_name || myAuthProfile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: myAuthProfile?.username || 'reka',
                      categoryCount: room.category_ids.length,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                }).catch(() => {});
                setGameInviteSheetOpen(false);
                navigate(`/games/drawguess/${room.id}`);
              } catch (err) {
                setError(formatDrawGuessErrorMessage(err));
              } finally {
                setDrawGuessInviteBusy(false);
              }
            }}
          >
            <div className="reka-dg-hero-emblem" style={{ width: 46, height: 46, fontSize: '1.3rem' }}>
              <span>🎨</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Çiz ve Tahmin (2–10 Oyuncu · 60 Konu)</strong>
              <span>
                {drawGuessInviteBusy ? 'Oda kuruluyor...' : 'Canlı çizim odası kur ve davet et'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={moleInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || moleInviteBusy) return;
              setMoleInviteBusy(true);
              try {
                const room = await createMoleRoom({
                  maxPlayers: 6,
                  moleCount: 1,
                  gameMode: 'classic',
                  visibility: 'private',
                  categoryIds: ['genel', 'hayvanlar', 'yemekler', 'meslekler', 'teknoloji', 'minecraft'],
                  clueSeconds: 35,
                  discussionSeconds: 90,
                  votingSeconds: 35,
                  maxRounds: 3,
                });
                await invitePlayerToMoleRoom(
                  room.id,
                  room.room_code,
                  profileData.id,
                  user.id,
                  myAuthProfile?.display_name || myAuthProfile?.username || 'Reka',
                  myAuthProfile?.username || 'reka',
                  room.game_mode,
                  room.category_ids.length
                );
                setGameInviteSheetOpen(false);
                navigate(`/games/mole/${room.id}`);
              } catch (err) {
                setError(formatMoleErrorMessage(err));
              } finally {
                setMoleInviteBusy(false);
              }
            }}
          >
            <div
              className="reka-dg-hero-emblem"
              style={{ width: 46, height: 46, fontSize: '1.3rem', background: '#ffd43b' }}
            >
              <span>🕵️</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Köstebek Kim? (3–10 Oyuncu · 11.834 Kelime)</strong>
              <span>
                {moleInviteBusy ? 'Oda kuruluyor...' : 'Sosyal çıkarım odası kur ve davet et'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={emojiGuessInviteBusy || !profileData}
            onClick={async () => {
              if (!user || !profileData || emojiGuessInviteBusy) return;
              setEmojiGuessInviteBusy(true);
              try {
                const room = await createEmojiGuessRoom({
                  maxPlayers: 8,
                  visibility: 'private',
                  categoryIds: ['genel', 'hayvanlar', 'yemekler', 'turk_filmleri', 'yabanci_filmler', 'anime', 'deyimler_ifadeler'],
                  turnSeconds: 60,
                  totalRounds: 3,
                  difficulty: 'all',
                  targetScore: 0,
                });
                await invitePlayerToEmojiGuessRoom(
                  room.id,
                  room.room_code,
                  profileData.id,
                  user.id,
                  myAuthProfile?.display_name || myAuthProfile?.username || 'Reka',
                  myAuthProfile?.username || 'reka',
                  room.category_ids.length,
                  room.max_players
                );
                setGameInviteSheetOpen(false);
                navigate(`/games/emojiguess/${room.id}`);
              } catch (err) {
                setError(formatEmojiGuessErrorMessage(err));
              } finally {
                setEmojiGuessInviteBusy(false);
              }
            }}
          >
            <div
              className="reka-dg-hero-emblem"
              style={{ width: 46, height: 46, fontSize: '1.3rem', background: '#ffd43b' }}
            >
              <span>😎</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Emoji Anlat & Tahmin (2–10 Oyuncu · 14.478 Kelime)</strong>
              <span>
                {emojiGuessInviteBusy ? 'Oda kuruluyor...' : 'Canlı emoji tahmin odası kur ve davet et'}
              </span>
            </div>
          </button>
        </div>
      </BottomSheet>
    </MainLayout>
  );
}
