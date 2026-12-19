import {
  ArrowDown,
  ArrowLeft,
  Camera,
  Captions,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Flag,
  FolderPlus,
  Forward,
  Gamepad2,
  Image as ImageIcon,
  Info,
  Languages,
  ListMusic,
  Loader2,
  Lock,
  Megaphone,
  Mic,
  Music,
  Pause,
  Phone,
  Pin,
  Play,
  Plus,
  Radio,
  Reply,
  RotateCcw,
  Search,
  Send,
  Smile,
  Trash2,
  Type,
  Undo2,
  Video,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { resolveAvatarUrl } from '../utils/socialUtils';
import { useAuth } from '../auth/AuthContext';
import { ChatDetailsSheet } from '../components/messaging/ChatDetailsSheet';
import { MediaLightboxModal } from '../components/messaging/MediaLightboxModal';
import {
  MediaPickerSheet,
  type SelectedChatMedia,
} from '../components/messaging/MediaPickerSheet';
import { MessageEffectsSheet } from '../components/messaging/MessageEffectsSheet';
import { RekaContentCard } from '../components/messaging/RekaContentCard';
import { RichTraySheet } from '../components/messaging/RichTraySheet';
import { ScheduleMessageSheet } from '../components/messaging/ScheduleMessageSheet';
import { ShareToChatSheet } from '../components/messaging/ShareToChatSheet';
import { VoiceMessageBubble } from '../components/messaging/VoiceMessageBubble';
import {
  CreatorTextStyleModal,
  CreatorTextStyleTrigger,
} from '../components/social/CreatorTextStylePicker';
import { isAdminAccount } from '../services/creatorService';
import {
  buildInlineCreatorTextCss,
  encodeCreatorTextStyle,
  hasActiveCreatorTextStyle,
  parseCreatorTextStyle,
  stripCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../utils/creatorTextStyleCodec';
import { VoiceRecorderBar } from '../components/messaging/VoiceRecorderBar';
import { VideoNoteBubble } from '../components/messaging/VideoNoteBubble';
import { VideoNoteRecorderModal } from '../components/messaging/VideoNoteRecorderModal';
import { BottomSheet } from '../components/social/BottomSheet';
import { CommentsSheet } from '../components/social/CommentsSheet';
import { MainLayout } from '../components/social/MainLayout';
import { PostCard } from '../components/social/PostCard';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import {
  fetchCommunityByConversationId,
  MAX_CREATOR_COMMUNITY_MEMBERS,
} from '../services/creatorStudioService';
import { StoryViewerModal } from '../components/social/StoryViewerModal';
import { useLanguage } from '../context/LanguageContext';
import { useAppTheme } from '../context/ThemeContext';
import { translateText } from '../services/translationService';
import {
  getCachedVoiceTranscript,
  transcribeVoiceMessage,
} from '../services/transcriptionService';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import type { StoryRepostPayload } from './CreateStoryScreen';
import { useMessaging } from '../context/MessagingContext';
import { useSharedListening } from '../context/SharedListeningContext';
import { SharedMiniPlayerBar } from '../components/music/SharedMiniPlayerBar';
import { ChatLyricsBackdrop } from '../components/music/ChatLyricsBackdrop';
import {
  getChatLyricsEnabled,
  subscribeChatLyricsEnabled,
} from '../services/lyricsService';
import { formatMusicTimeMs } from '../services/musicProvider';
import { fetchMusicPlaylistById } from '../services/sharedListeningService';
import {
  formatBilliardsErrorMessage,
  supabaseBilliardsTransport,
} from '../services/billiardsService';
import {
  createChessInvite,
  formatChessErrorMessage,
  respondChessInvite,
} from '../services/chessService';
import {
  createBackgammonInvite,
  formatBackgammonErrorMessage,
  respondBackgammonInvite,
} from '../services/backgammonService';
import {
  createUnoRoom,
  formatUnoErrorMessage,
  joinUnoRoom,
} from '../services/unoService';
import {
  createHangmanRoom,
  formatHangmanErrorMessage,
  joinHangmanRoom,
} from '../services/hangmanService';
import {
  createVampireRoom,
  formatVampireErrorMessage,
  joinVampireRoom,
} from '../services/vampireService';
import {
  createWhoAmIMatch,
  formatWhoAmIErrorMessage,
  respondWhoAmIInvite,
} from '../services/whoamiService';
import {
  createTruthDareRoom,
  formatTruthDareErrorMessage,
  joinTruthDareRoom,
} from '../services/truthDareService';
import {
  createLiarCafeRoom,
  formatLiarCafeErrorMessage,
  joinLiarCafeRoom,
} from '../services/liarCafeService';
import {
  createDrawGuessRoom,
  formatDrawGuessErrorMessage,
  joinDrawGuessRoom,
} from '../services/drawGuessService';
import { DRAWGUESS_DEFAULT_CATEGORY_IDS } from '../games/drawguess/wordbank';
import {
  createMoleRoom,
  formatMoleErrorMessage,
  invitePlayerToMoleRoom,
  joinMoleRoom,
} from '../services/moleService';
import {
  createEmojiGuessRoom,
  formatEmojiGuessErrorMessage,
  invitePlayerToEmojiGuessRoom,
  joinEmojiGuessRoom,
} from '../services/emojiGuessService';
import {
  createRacingRoom,
  formatRacingErrorMessage,
  joinRacingRoom,
} from '../services/racingService';
import { getTrackSpec } from '../games/racing/catalog/tracksCatalog';
import {
  createBowlingRoom,
  formatBowlingErrorMessage,
  joinBowlingRoom,
} from '../services/bowlingService';
import { getHallThemeSpec } from '../games/bowling/bowlingCatalog';
import {
  createJengaRoom,
  formatJengaErrorMessage,
  joinJengaRoom,
} from '../services/jengaService';
import {
  createMinigolfRoom,
  formatMinigolfErrorMessage,
  joinMinigolfRoom,
} from '../services/minigolfService';
import {
  createChaosRoom,
  formatChaosErrorMessage,
  joinChaosRoom,
} from '../services/chaosService';
import {
  createBasketballRoom,
  formatBasketballErrorMessage,
  joinBasketballRoom,
} from '../services/basketballService';
import {
  createSquidRoom,
  formatSquidErrorMessage,
  joinSquidRoom,
} from '../services/squidService';
import {
  CHESS_TIME_CONTROLS,
  type ChessTimeControlSeconds,
} from '../games/chess/types';
import type { MusicPlaylist, MusicTrack } from '../types/sharedListening';
import {
  CHAT_MEDIA_LIMITS,
  CHAT_THEMES,
  type GifSearchItem,
  type OfflineStickerDef,
} from '../services/messagingAdapters';
import {
  getChatThemeSurface,
  getChatThemeSurfaceCssVars,
  preloadThemeArtwork,
} from '../services/chatThemeSurfaces';
import { getChatFontCssVars } from '../services/chatFontStyles';
import {
  getMessageEffect,
  getMessageEffectInlineStyle,
  type MessageEffectDef,
} from '../services/messageEffects';
import {
  addScheduledMessage,
  formatScheduledTimeLabel,
  listScheduledMessages,
  removeScheduledMessage,
  SCHEDULED_CHANGED_EVENT,
  SCHEDULED_SENT_EVENT,
  sendScheduledMessageNow,
  type ScheduledMessageItem,
} from '../services/scheduledMessages';
import {
  decodeStickerPackLabel,
  DEFAULT_CUSTOM_PACK,
  EMOJI_CATEGORIES,
  encodeStickerPackLabel,
  getSavedCustomStickerPacks,
  saveCustomStickerPackName,
} from '../services/stickerCatalog';
import {
  notifyAudioStarted,
  registerAudioPlayer,
  subscribeToConversationRealtime,
  type TypingBroadcastPayload,
} from '../services/messagingRealtime';
import {
  blockChatUser,
  cleanupOrphanAttachments,
  createOrGetDirectConversation,
  editChatMessage,
  fetchActiveNotes,
  fetchConversationById,
  fetchConversationMessages,
  fetchInboxConversations,
  fetchPinnedMessages,
  formatPresenceLabel,
  generateClientId,
  getCachedConversation,
  getCachedMessages,
  getSignedChatMediaUrl,
  hideMessageForMe,
  markConversationDelivered,
  markMessagesRead,
  markVoicePlayed,
  parseThemeSongTrack,
  readLocalConversationTheme,
  readLocalConversationThemeSong,
  respondMessageRequest,
  saveCustomSticker,
  sendChatMessage,
  setConversationSharedThemeSong,
  submitChatReport,
  toggleMessageReaction,
  togglePinMessage,
  unsendChatMessage,
  uploadChatAttachment,
  writeLocalConversationTheme,
  writeLocalConversationThemeSong,
} from '../services/messagingService';
import {
  DEFAULT_QUICK_REACTION_EMOJIS,
  getChatDraft,
  getQuickReactionEmojis,
  removeQueuedMessage,
  saveChatDraft,
  saveQuickReactionEmojis,
} from '../services/offlineChatQueue';
import {
  fetchActiveStoryGroups,
  fetchPostById,
  fetchStoryGroupByStoryId,
  searchProfiles,
} from '../services/socialService';
import type {
  ChatFontFamily,
  ChatFontScale,
  ChatMessageItem,
  ChatThemeId,
  ConversationSummary,
  CustomStickerItem,
  MessageAttachmentItem,
  NoteItem,
  NoteMusicTrack,
  PinnedMessageItem,
  ResolvedRekaContent,
} from '../types/messaging';
import type { PostItem, ProfileSummary, StoryGroup } from '../types/social';
import { formatRelativeTurkishTime } from '../utils/socialUtils';

const LONG_PRESS_MS = 420;

function extractEmojiGrapheme(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const IntlAny = Intl as unknown as {
    Segmenter?: new (
      locale?: string,
      options?: { granularity?: 'grapheme' | 'word' | 'sentence' }
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  };
  if (typeof IntlAny.Segmenter === 'function') {
    const seg = new IntlAny.Segmenter('tr', { granularity: 'grapheme' });
    const parts = Array.from(seg.segment(trimmed), (s) => s.segment).filter(
      (s) => s.trim().length > 0
    );
    return parts[parts.length - 1] || '';
  }
  const chars = Array.from(trimmed);
  return chars[chars.length - 1] || '';
}

function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return 'Bugün';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return 'Dün';
  }
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
}

function formatSeenLabel(iso?: string | null): string {
  if (!iso) return 'Görüldü';
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 2) return 'Az önce görüldü';
  if (diffMin < 60) return `${diffMin} dk önce görüldü`;
  const day = d.toLocaleDateString('tr-TR', { weekday: 'long' });
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${time} görüldü`;
}

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function renderFormattedText(
  text: string,
  onClickMention: (username: string) => void
) {
  const parsed = parseCreatorTextStyle(text);
  const plainText = parsed.text;
  const tokenRe = /(@[a-z0-9._]{2,30}|https?:\/\/[^\s]+)/gi;
  const parts = plainText.split(tokenRe);
  const nodes = parts.map((part, idx) => {
    if (/^@[a-z0-9._]{2,30}$/i.test(part)) {
      const uname = part.slice(1).toLowerCase();
      return (
        <button
          key={idx}
          type="button"
          className="reka-msg-mention"
          onClick={(e) => {
            e.stopPropagation();
            onClickMention(uname);
          }}
        >
          {part}
        </button>
      );
    }
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="reka-msg-link"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
  if (parsed.cssStyle) {
    return <span style={parsed.cssStyle}>{nodes}</span>;
  }
  return nodes;
}

export function ChatScreen() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { settings, refreshSettings, refreshUnread, startCall, startGroupCall } = useMessaging();
  const { isDark: isAppDarkMode } = useAppTheme();
  const {
    session: sharedSession,
    isSoloMode: sharedIsSoloMode,
    currentTrack: sharedCurrentTrack,
    isPlaying: sharedIsPlaying,
    positionMs: sharedPositionMs,
    durationMs: sharedDurationMs,
    getLivePositionMs: getSharedLivePositionMs,
    openMusicPanel,
    startSharedTrack,
    startSharedPlaylist,
    attachToConversationIfActive,
  } = useSharedListening();
  const [chatLyricsEnabled, setChatLyricsEnabled] = useState<boolean>(() =>
    getChatLyricsEnabled(conversationId)
  );
  const [themeSongPosMs, setThemeSongPosMs] = useState(0);
  const [themeSongDurMs, setThemeSongDurMs] = useState(0);
  const [inlineMusicPosMs, setInlineMusicPosMs] = useState(0);
  const [inlineMusicDurMs, setInlineMusicDurMs] = useState(0);
  const [openedSharedPlaylist, setOpenedSharedPlaylist] = useState<MusicPlaylist | null>(null);
  const [gamesSheetOpen, setGamesSheetOpen] = useState(false);
  const [sendingBilliardsInvite, setSendingBilliardsInvite] = useState(false);
  const [sendingChessInvite, setSendingChessInvite] = useState(false);
  const [sendingBackgammonInvite, setSendingBackgammonInvite] = useState(false);
  const [sendingUnoInvite, setSendingUnoInvite] = useState(false);
  const [sendingHangmanInvite, setSendingHangmanInvite] = useState(false);
  const [sendingVampireInvite, setSendingVampireInvite] = useState(false);
  const [sendingWhoAmIInvite, setSendingWhoAmIInvite] = useState(false);
  const [sendingTruthDareInvite, setSendingTruthDareInvite] = useState(false);
  const [sendingLiarCafeInvite, setSendingLiarCafeInvite] = useState(false);
  const [sendingDrawGuessInvite, setSendingDrawGuessInvite] = useState(false);
  const [sendingMoleInvite, setSendingMoleInvite] = useState(false);
  const [sendingEmojiGuessInvite, setSendingEmojiGuessInvite] = useState(false);
  const [sendingRacingInvite, setSendingRacingInvite] = useState(false);
  const [sendingBowlingInvite, setSendingBowlingInvite] = useState(false);
  const [sendingJengaInvite, setSendingJengaInvite] = useState(false);
  const [sendingMinigolfInvite, setSendingMinigolfInvite] = useState(false);
  const [sendingChaosInvite, setSendingChaosInvite] = useState(false);
  const [sendingBasketballInvite, setSendingBasketballInvite] = useState(false);
  const [sendingSquidInvite, setSendingSquidInvite] = useState(false);
  const [dmChessTimeControl, setDmChessTimeControl] = useState<ChessTimeControlSeconds>(300);
  const [chatTextStyle, setChatTextStyle] = useState<CreatorInlineTextStyle>({});
  const [chatStyleModalOpen, setChatStyleModalOpen] = useState(false);
  const creatorChatStylesEnabled = isAdminAccount(profile);
  const musicPlayerId = useId();

  const [conversation, setConversation] = useState<ConversationSummary | null>(() =>
    user?.id && conversationId ? getCachedConversation(user.id, conversationId) : null
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>(() =>
    user?.id && conversationId ? getCachedMessages(user.id, conversationId)?.messages || [] : []
  );
  const [hasMore, setHasMore] = useState(() =>
    user?.id && conversationId ? getCachedMessages(user.id, conversationId)?.hasMore || false : false
  );
  const [loading, setLoading] = useState(
    () => !(user?.id && conversationId && getCachedConversation(user.id, conversationId))
  );
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [pins, setPins] = useState<PinnedMessageItem[]>([]);
  const [activePinIdx, setActivePinIdx] = useState(0);
  const [communityMeta, setCommunityMeta] = useState<{
    conversation_id: string;
    founder_id: string;
    title: string;
    description: string;
    is_public: boolean;
    max_members: number;
  } | null>(null);

  const reloadCommunityMeta = useCallback(async () => {
    if (!conversationId) {
      setCommunityMeta(null);
      return;
    }
    try {
      const meta = await fetchCommunityByConversationId(conversationId);
      setCommunityMeta(meta);
    } catch {
      setCommunityMeta(null);
    }
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId || conversation?.kind !== 'group') {
      setCommunityMeta(null);
      return;
    }
    void reloadCommunityMeta();
  }, [conversationId, conversation?.kind, reloadCommunityMeta]);

  // 1-1 özel sohbette aktif bir Beraber Dinle oturumu varsa otomatik bağlan
  useEffect(() => {
    if (!conversationId || !conversation || conversation.kind !== 'direct' || !conversation.otherMember) {
      return;
    }
    const om = conversation.otherMember;
    void attachToConversationIfActive(
      conversationId,
      {
        id: om.user_id,
        username: om.profile.username,
        display_name: om.nickname || om.profile.display_name,
        avatar_url: om.profile.resolvedAvatarUrl ?? null,
      },
      conversation.theme
    );
  }, [conversationId, conversation?.kind, conversation?.otherMember?.user_id, attachToConversationIfActive]);

  // Composer durumu
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<ChatMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessageItem | null>(null);
  const [sending, setSending] = useState(false);

  // @mention otomatik tamamlama
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionCandidates, setMentionCandidates] = useState<ProfileSummary[]>([]);

  // Alt paneller / modallar
  const [voiceMode, setVoiceMode] = useState(false);
  const [videoNoteOpen, setVideoNoteOpen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [richTrayOpen, setRichTrayOpen] = useState(false);
  const [richTrayTab, setRichTrayTab] = useState<'emoji' | 'sticker' | 'gif' | 'cutout' | 'music'>(
    'sticker'
  );
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [effectsSheetOpen, setEffectsSheetOpen] = useState(false);
  const [scheduleSheetOpen, setScheduleSheetOpen] = useState(false);
  const [scheduledList, setScheduledList] = useState<ScheduledMessageItem[]>([]);
  const [scheduledListExpanded, setScheduledListExpanded] = useState(false);
  const [revealedEffectMsgIds, setRevealedEffectMsgIds] = useState<Record<string, boolean>>({});
  const [activeBurst, setActiveBurst] = useState<{ id: number; particles: string[] } | null>(null);
  const sendLongPressTimerRef = useRef<number | null>(null);
  const sendLongPressFiredRef = useRef(false);
  const burstTimerRef = useRef<number | null>(null);
  const [headerStoryGroups, setHeaderStoryGroups] = useState<StoryGroup[] | null>(null);
  const [openedSharedPost, setOpenedSharedPost] = useState<PostItem | null>(null);
  const [openedSharedCommentsPost, setOpenedSharedCommentsPost] = useState<PostItem | null>(null);
  const [forwardContentTarget, setForwardContentTarget] = useState<ResolvedRekaContent | null>(
    null
  );
  const [openedMentionNote, setOpenedMentionNote] = useState<{
    senderName: string;
    senderUsername: string;
    senderAvatar?: string | null;
    previewText: string;
    musicLabel?: string | null;
    activeNote?: NoteItem | null;
  } | null>(null);
  const [saveStickerTarget, setSaveStickerTarget] = useState<ChatMessageItem | null>(null);
  const [saveStickerPacks, setSaveStickerPacks] = useState<string[]>([DEFAULT_CUSTOM_PACK]);
  const [newStickerFolderDraft, setNewStickerFolderDraft] = useState('');
  const [savingStickerToFolder, setSavingStickerToFolder] = useState(false);

  // Tek gösterimlik fotoğraf izleyici
  const [openedViewOnceIds, setOpenedViewOnceIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`reka_view_once_opened_${user?.id || 'anon'}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [viewOnceLightbox, setViewOnceLightbox] = useState<{
    url: string;
    caption: string;
    senderName: string;
  } | null>(null);

  // Mesaj etkileşim modalları
  const [actionMsg, setActionMsg] = useState<ChatMessageItem | null>(null);
  const [quickReactions, setQuickReactions] = useState<string[]>(() =>
    getQuickReactionEmojis(user?.id)
  );
  const [editingReactionSlot, setEditingReactionSlot] = useState<number | null>(null);
  const [customEmojiInput, setCustomEmojiInput] = useState('');
  const [activeReactCatId, setActiveReactCatId] = useState<string>(EMOJI_CATEGORIES[0].id);
  const [swipeDrag, setSwipeDrag] = useState<{ msgId: string; offset: number } | null>(null);
  const [reactionListMsg, setReactionListMsg] = useState<ChatMessageItem | null>(null);
  const [detailsMsg, setDetailsMsg] = useState<ChatMessageItem | null>(null);
  const [forwardMsg, setForwardMsg] = useState<ChatMessageItem | null>(null);
  const [forwardTargets, setForwardTargets] = useState<ConversationSummary[]>([]);
  const [forwardSearch, setForwardSearch] = useState('');
  const [forwardUsers, setForwardUsers] = useState<ProfileSummary[]>([]);

  // Lightbox
  const [lightboxState, setLightboxState] = useState<{
    items: MessageAttachmentItem[];
    index: number;
  } | null>(null);

  // Canlı yazıyor / ses kaydediyor
  const [typingPeers, setTypingPeers] = useState<
    Record<string, { username: string; kind: 'typing' | 'recording'; until: number }>
  >({});

  // Scroll & yeni mesajlar
  const [isNearBottom, setIsNearBottom] = useState(true);
  const isNearBottomRef = useRef(true);
  const scrollRafRef = useRef<number | null>(null);
  const [newMsgPillCount, setNewMsgPillCount] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [optimisticThemeId, setOptimisticThemeId] = useState<ChatThemeId | null>(null);
  const [optimisticFontScale, setOptimisticFontScale] = useState<ChatFontScale | null>(null);
  const [optimisticFontFamily, setOptimisticFontFamily] = useState<ChatFontFamily | null>(null);
  const [optimisticThemeSong, setOptimisticThemeSong] = useState<NoteMusicTrack | null | undefined>(
    undefined
  );
  const [themeSongPickerOpen, setThemeSongPickerOpen] = useState(false);
  const [themeSongExpanded, setThemeSongExpanded] = useState(false);
  const [themeSongPlaying, setThemeSongPlaying] = useState(false);
  const [themeSongPausedByUser, setThemeSongPausedByUser] = useState(false);
  const themeSongAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setOptimisticThemeId(null);
    setOptimisticThemeSong(undefined);
    setThemeSongExpanded(false);
    setThemeSongPausedByUser(false);
    setChatLyricsEnabled(getChatLyricsEnabled(conversationId));
  }, [conversationId]);

  useEffect(() => {
    return subscribeChatLyricsEnabled(conversationId, (enabled) => {
      setChatLyricsEnabled(enabled);
    });
  }, [conversationId]);

  useEffect(() => {
    setOptimisticFontScale(null);
    setOptimisticFontFamily(null);
  }, [settings?.font_scale, settings?.font_family]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Mesaj içi müzik ön izleme oynatıcı
  const { appLanguage, autoTranslateLanguage } = useLanguage();
  const [playingMusicMsgId, setPlayingMusicMsgId] = useState<string | null>(null);
  const [repostingStoryId, setRepostingStoryId] = useState<string | null>(null);
  const [translatedMessages, setTranslatedMessages] = useState<
    Record<string, { text: string; visible: boolean; loading?: boolean }>
  >({});
  const [voiceTranscripts, setVoiceTranscripts] = useState<
    Record<
      string,
      {
        expanded: boolean;
        loading?: boolean;
        status?: string | null;
        error?: string | null;
        text?: string | null;
      }
    >
  >({});
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatMountedRef = useRef(true);

  // Şarkı sözleri açıksa tema şarkısı veya mesaj içi müzik oynatıcısının zamanını hafifçe takip et
  useEffect(() => {
    if (!chatLyricsEnabled || (!themeSongPlaying && !playingMusicMsgId)) return;
    const syncLocalAudio = () => {
      if (themeSongPlaying && themeSongAudioRef.current) {
        const a = themeSongAudioRef.current;
        setThemeSongPosMs(Math.round((a.currentTime || 0) * 1000));
        if (Number.isFinite(a.duration) && a.duration > 0) {
          setThemeSongDurMs(Math.round(a.duration * 1000));
        }
      }
      if (playingMusicMsgId && musicAudioRef.current) {
        const m = musicAudioRef.current;
        setInlineMusicPosMs(Math.round((m.currentTime || 0) * 1000));
        if (Number.isFinite(m.duration) && m.duration > 0) {
          setInlineMusicDurMs(Math.round(m.duration * 1000));
        }
      }
    };
    syncLocalAudio();
    const timer = window.setInterval(syncLocalAudio, 250);
    return () => window.clearInterval(timer);
  }, [chatLyricsEnabled, themeSongPlaying, playingMusicMsgId]);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const realtimeRef = useRef<ReturnType<typeof subscribeToConversationRealtime> | null>(null);
  const lastTapRef = useRef<{ msgId: string; at: number }>({ msgId: '', at: 0 });
  const swipeStartRef = useRef<{ msgId: string; x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMsgCountRef = useRef(0);
  const markedReadIdsRef = useRef<Set<string>>(new Set());
  const markedDeliveredIdsRef = useRef<Set<string>>(new Set());
  const msgSyncBusyRef = useRef(false);
  const msgSyncPendingRef = useRef(false);
  const conversationRef = useRef<ConversationSummary | null>(null);

  useEffect(() => {
    conversationRef.current = conversation;
  }, [conversation]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2500);
  };

  const handleTranslateMessage = async (msg: ChatMessageItem) => {
    const existing = translatedMessages[msg.id];
    if (existing?.visible && !existing.loading) {
      setTranslatedMessages((prev) => ({
        ...prev,
        [msg.id]: { ...existing, visible: false },
      }));
      return;
    }
    const cleanBody = (msg.body || '').trim();
    if (!cleanBody) return;

    setTranslatedMessages((prev) => ({
      ...prev,
      [msg.id]: { text: existing?.text || '', visible: true, loading: true },
    }));

    try {
      const translated = await translateText(cleanBody, autoTranslateLanguage, 'auto');
      setTranslatedMessages((prev) => ({
        ...prev,
        [msg.id]: { text: translated, visible: true, loading: false },
      }));
    } catch (err) {
      setTranslatedMessages((prev) => {
        const copy = { ...prev };
        delete copy[msg.id];
        return copy;
      });
      showToast(err instanceof Error ? err.message : 'Mesaj çevrilemedi.');
    }
  };

  const runVoiceTranscription = async (msg: ChatMessageItem, forceRetry = false) => {
    const attachment = msg.attachments?.[0];
    const savedTranscript =
      typeof msg.metadata?.transcript === 'string' && msg.metadata.transcript.trim()
        ? msg.metadata.transcript.trim()
        : null;

    if (savedTranscript && !forceRetry) {
      setVoiceTranscripts((prev) => ({
        ...prev,
        [msg.id]: { expanded: true, loading: false, status: null, text: savedTranscript },
      }));
      return;
    }

    if (!forceRetry) {
      const cached = getCachedVoiceTranscript(msg.id, attachment?.storage_path);
      if (cached) {
        setVoiceTranscripts((prev) => ({
          ...prev,
          [msg.id]: { expanded: true, loading: false, status: null, text: cached },
        }));
        return;
      }
    }

    setVoiceTranscripts((prev) => ({
      ...prev,
      [msg.id]: {
        expanded: true,
        loading: true,
        status: 'Ses hazırlanıyor...',
        text: undefined,
      },
    }));

    try {
      let audioUrl = attachment?.signedUrl || null;
      if (!audioUrl && attachment?.storage_path) {
        audioUrl = await getSignedChatMediaUrl(attachment.storage_path).catch(() => null);
      }

      if (!audioUrl) {
        setVoiceTranscripts((prev) => ({
          ...prev,
          [msg.id]: { expanded: true, loading: false, status: null, text: null },
        }));
        return;
      }

      const resultText = await transcribeVoiceMessage({
        messageId: msg.id,
        storagePath: attachment?.storage_path,
        audioUrl,
        language: appLanguage,
        onStatus: (label) => {
          setVoiceTranscripts((prev) => {
            const existing = prev[msg.id];
            if (!existing?.loading) return prev;
            return {
              ...prev,
              [msg.id]: { ...existing, status: label },
            };
          });
        },
      });

      setVoiceTranscripts((prev) => ({
        ...prev,
        [msg.id]: {
          expanded: true,
          loading: false,
          status: null,
          error: resultText ? null : 'Ses kaydında konuşma algılanamadı.',
          text: resultText || null,
        },
      }));
    } catch (err) {
      const msgErr =
        !navigator.onLine
          ? 'İnternet bağlantısı gerekli.'
          : err instanceof Error && err.message
            ? err.message
            : 'Metne çevrilemiyor';
      setVoiceTranscripts((prev) => ({
        ...prev,
        [msg.id]: {
          expanded: true,
          loading: false,
          status: null,
          error: msgErr,
          text: null,
        },
      }));
    }
  };

  const handleToggleVoiceTranscript = (msg: ChatMessageItem) => {
    const curr = voiceTranscripts[msg.id];
    if (curr?.expanded) {
      setVoiceTranscripts((prev) => ({
        ...prev,
        [msg.id]: { ...curr, expanded: false },
      }));
      return;
    }

    if (curr?.loading) {
      setVoiceTranscripts((prev) => ({
        ...prev,
        [msg.id]: { ...curr, expanded: true },
      }));
      return;
    }

    if (curr && typeof curr.text === 'string' && curr.text.trim()) {
      setVoiceTranscripts((prev) => ({
        ...prev,
        [msg.id]: { ...curr, expanded: true, loading: false },
      }));
      return;
    }

    void runVoiceTranscription(msg, false);
  };

  useEffect(() => {
    chatMountedRef.current = true;
    const stopChatMusic = () => {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current.currentTime = 0;
        musicAudioRef.current.src = '';
      }
      setPlayingMusicMsgId(null);
    };
    const unregister = registerAudioPlayer(musicPlayerId, stopChatMusic);
    return () => {
      chatMountedRef.current = false;
      unregister();
      stopChatMusic();
    };
  }, [musicPlayerId, conversationId]);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setNewMsgPillCount(0);
  }, []);

  const markNewReceiptsIfNeeded = useCallback(
    (conv: ConversationSummary | null, list: ChatMessageItem[]) => {
      if (!conversationId || !user?.id || !conv) return;

      const undelivered = list.filter(
        (m) =>
          m.sender_id !== user.id &&
          !m.unsent_at &&
          !markedDeliveredIdsRef.current.has(m.id)
      );
      if (undelivered.length > 0) {
        undelivered.forEach((m) => markedDeliveredIdsRef.current.add(m.id));
        void markConversationDelivered(conversationId).catch(() => {});
      }

      const isPendingIncoming =
        conv.request &&
        conv.request.recipient_id === user.id &&
        conv.request.status !== 'accepted';
      if (!isPendingIncoming) {
        const unreadIds = list
          .filter(
            (m) =>
              m.sender_id !== user.id &&
              !m.unsent_at &&
              !markedReadIdsRef.current.has(m.id)
          )
          .map((m) => m.id);
        if (unreadIds.length > 0) {
          unreadIds.forEach((id) => markedReadIdsRef.current.add(id));
          void markMessagesRead(conversationId, unreadIds)
            .then(() => {
              void refreshUnread();
            })
            .catch(() => {});
        }
      }
    },
    [conversationId, user?.id, refreshUnread]
  );

  // Hafif mesaj yenileme (sadece bu sohbetin mesajlarını çeker — gelen kutusunu/profilleri yeniden sorgulamaz!)
  const refreshMessagesOnly = useCallback(async () => {
    if (!conversationId || !user?.id) return;
    if (msgSyncBusyRef.current) {
      msgSyncPendingRef.current = true;
      return;
    }
    msgSyncBusyRef.current = true;
    try {
      const page = await fetchConversationMessages({
        conversationId,
        userId: user.id,
        limit: 35,
      });
      setMessages((prev) => {
        const pendingLocal = prev.filter(
          (m) =>
            (m.deliveryStatus === 'sending' || m.deliveryStatus === 'failed') &&
            !page.messages.some((s) => s.client_id === m.client_id || s.id === m.id)
        );
        return [...page.messages, ...pendingLocal];
      });
      setHasMore(page.hasMore);
      markNewReceiptsIfNeeded(conversationRef.current, page.messages);
    } catch {
      // Arka plan senkronizasyonunda geçici ağ dalgalanması ekranı bozmaz
    } finally {
      msgSyncBusyRef.current = false;
      if (msgSyncPendingRef.current) {
        msgSyncPendingRef.current = false;
        void refreshMessagesOnly();
      }
    }
  }, [conversationId, user?.id, markNewReceiptsIfNeeded]);

  const loadConversationAndMessages = useCallback(
    async (silent = false) => {
      if (!conversationId || !user?.id) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [conv, page, pinRows] = await Promise.all([
          fetchConversationById(conversationId, user.id),
          fetchConversationMessages({ conversationId, userId: user.id, limit: 35 }),
          fetchPinnedMessages(conversationId),
        ]);
        if (!conv) {
          setError('Bu sohbet bulunamadı veya erişim iznin yok.');
          setLoading(false);
          return;
        }
        setConversation(conv);
        conversationRef.current = conv;
        setMessages((prev) => {
          // Yerel gönderiliyor / başarısız öğeleri koru
          const pendingLocal = prev.filter(
            (m) =>
              (m.deliveryStatus === 'sending' || m.deliveryStatus === 'failed') &&
              !page.messages.some((s) => s.client_id === m.client_id || s.id === m.id)
          );
          return [...page.messages, ...pendingLocal];
        });
        setHasMore(page.hasMore);
        setPins(pinRows);

        markNewReceiptsIfNeeded(conv, page.messages);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Sohbet yüklenemedi.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [conversationId, user?.id, markNewReceiptsIfNeeded]
  );

  // Taslak yükle & önbellekten anında aç + arka planda tazele
  useEffect(() => {
    if (!conversationId || !user?.id) return;
    setDraft(getChatDraft(user.id, conversationId));
    setReplyTarget(null);
    setEditingMsg(null);
    prevMsgCountRef.current = 0;
    markedReadIdsRef.current = new Set();
    markedDeliveredIdsRef.current = new Set();

    const cachedConv = getCachedConversation(user.id, conversationId);
    const cachedMsgs = getCachedMessages(user.id, conversationId);
    if (cachedConv) {
      setConversation(cachedConv);
      conversationRef.current = cachedConv;
    }
    if (cachedMsgs) {
      setMessages(cachedMsgs.messages);
      setHasMore(cachedMsgs.hasMore);
      setLoading(false);
      setTimeout(() => scrollToBottom(false), 30);
    }

    void loadConversationAndMessages(Boolean(cachedConv && cachedMsgs)).then(() => {
      if (!cachedMsgs) {
        setTimeout(() => scrollToBottom(false), 50);
      }
    });
  }, [conversationId, user?.id, loadConversationAndMessages, scrollToBottom]);

  // Realtime abonelik + sıfır gecikmeli mesaj ekleme + kopup dönünce hafif senkronizasyon
  useEffect(() => {
    if (!conversationId || !user?.id) return;
    let firstSubscribe = true;

    const rt = subscribeToConversationRealtime({
      conversationId,
      onMessagesChange: (eventType, newRow) => {
        if (eventType === 'INSERT' && newRow && typeof newRow.id === 'string') {
          const incomingId = newRow.id;
          const incomingClientId = String(newRow.client_id || incomingId);
          const senderId = String(newRow.sender_id || '');
          const senderMember = conversationRef.current?.members.find(
            (m) => m.user_id === senderId
          );

          const incomingMeta = (newRow.metadata as Record<string, unknown>) || {};
          const incomingTheme = incomingMeta.theme_change;
          if (typeof incomingTheme === 'string' && incomingTheme in CHAT_THEMES) {
            writeLocalConversationTheme(conversationId, incomingTheme as ChatThemeId);
          }

          // Karşıdan yeni mesaj gelirse anında ekrana çiz (0 ms gecikme)
          setMessages((prev) => {
            if (prev.some((m) => m.id === incomingId || m.client_id === incomingClientId)) {
              return prev;
            }
            const quickItem: ChatMessageItem = {
              id: incomingId,
              client_id: incomingClientId,
              conversation_id: conversationId,
              sender_id: senderId,
              message_type: (newRow.message_type as ChatMessageItem['message_type']) || 'text',
              body: String(newRow.body || ''),
              reply_to_message_id: (newRow.reply_to_message_id as string | null) ?? null,
              forwarded_from_id: (newRow.forwarded_from_id as string | null) ?? null,
              is_forwarded: Boolean(newRow.is_forwarded),
              shared_content_type:
                (newRow.shared_content_type as ChatMessageItem['shared_content_type']) ?? null,
              shared_content_id: (newRow.shared_content_id as string | null) ?? null,
              metadata: (newRow.metadata as Record<string, unknown>) || {},
              created_at: String(newRow.created_at || new Date().toISOString()),
              edited_at: (newRow.edited_at as string | null) ?? null,
              unsent_at: (newRow.unsent_at as string | null) ?? null,
              expires_at: (newRow.expires_at as string | null) ?? null,
              sender: senderMember?.profile,
              attachments: [],
              reactions: [],
              receipts: [],
              deliveryStatus: senderId === user.id ? 'sent' : 'delivered',
            };
            return [...prev, quickItem];
          });
        }
        void refreshMessagesOnly();
      },
      onReactionsChange: () => void refreshMessagesOnly(),
      onReceiptsChange: () => void refreshMessagesOnly(),
      onPinsChange: () => void fetchPinnedMessages(conversationId).then(setPins),
      onLocationsChange: () => {},
      onConversationChange: () => {
        void fetchConversationById(conversationId, user.id).then((conv) => {
          if (conv) {
            setConversation(conv);
            conversationRef.current = conv;
          }
        });
      },
      onTypingBroadcast: (payload: TypingBroadcastPayload) => {
        if (payload.userId === user.id) return;
        setTypingPeers((prev) => {
          const next = { ...prev };
          if (!payload.active) {
            delete next[payload.userId];
          } else {
            next[payload.userId] = {
              username: payload.username,
              kind: payload.kind,
              until: Date.now() + 5500,
            };
          }
          return next;
        });
      },
      onStatusChange: (status) => {
        if (status === 'SUBSCRIBED') {
          if (firstSubscribe) {
            firstSubscribe = false;
          } else {
            // Yalnızca kopup tekrar bağlandığında eksik mesajları doldur
            void refreshMessagesOnly();
          }
        }
      },
    });
    realtimeRef.current = rt;

    const expiryTicker = window.setInterval(() => {
      const now = Date.now();
      setTypingPeers((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v.until > now) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1500);

    return () => {
      window.clearInterval(expiryTicker);
      rt.unsubscribe();
      realtimeRef.current = null;
    };
  }, [conversationId, user?.id, refreshMessagesOnly]);

  // Yeni mesaj geldiğinde alttaysak kaydır, yukarıdaysak "Yeni mesajlar" pilini artır
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      const delta = messages.length - prevMsgCountRef.current;
      const last = messages[messages.length - 1];
      if (isNearBottom || last?.sender_id === user?.id) {
        setTimeout(() => scrollToBottom(prevMsgCountRef.current > 0), 40);
      } else {
        setNewMsgPillCount((c) => c + delta);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, isNearBottom, user?.id, scrollToBottom]);

  // @mention aday araması
  useEffect(() => {
    if (mentionQuery === null) {
      setMentionCandidates([]);
      return;
    }
    const q = mentionQuery.toLowerCase();
    // Önce sohbet üyeleri içinde ara, sonra genel profiller
    const localMembers = (conversation?.members || [])
      .map((m) => m.profile)
      .filter(
        (p) =>
          p.id !== user?.id &&
          (!q || p.username.toLowerCase().includes(q) || p.display_name.toLowerCase().includes(q))
      );

    if (q.length < 2) {
      setMentionCandidates(localMembers.slice(0, 6));
      return;
    }

    const t = window.setTimeout(() => {
      void searchProfiles(q, user?.id || '')
        .then((res) => {
          const merged = [...localMembers];
          for (const u of res) {
            if (u.id !== user?.id && !merged.some((m) => m.id === u.id)) merged.push(u);
          }
          setMentionCandidates(merged.slice(0, 6));
        })
        .catch(() => setMentionCandidates(localMembers));
    }, 200);
    return () => clearTimeout(t);
  }, [mentionQuery, conversation?.members, user?.id]);

  // İletme modalı kullanıcı araması
  useEffect(() => {
    if (!forwardMsg || !user?.id) return;
    void fetchInboxConversations(user.id).then(setForwardTargets).catch(() => {});
  }, [forwardMsg, user?.id]);

  useEffect(() => {
    if (!forwardMsg || forwardSearch.trim().length < 2) {
      setForwardUsers([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfiles(forwardSearch.trim(), user?.id || '')
        .then((res) => setForwardUsers(res.filter((u) => u.id !== user?.id)))
        .catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [forwardMsg, forwardSearch, user?.id]);

  useEffect(() => {
    setQuickReactions(getQuickReactionEmojis(user?.id));
  }, [user?.id]);

  // Kendi son gönderdiğimiz mesaj (görüldü / teslim satırını onun altına yerleştiririz)
  const lastOwnMsgId = useMemo(() => {
    const uid = user?.id;
    if (!uid) return null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].sender_id === uid && !messages[i].unsent_at) {
        return messages[i].id;
      }
    }
    return null;
  }, [messages, user?.id]);

  // Son gelen mesaj (çift dokunma ipucu için)
  const lastIncomingMsgId = useMemo(() => {
    const uid = user?.id;
    if (!uid) return null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (
        messages[i].sender_id !== uid &&
        !messages[i].unsent_at &&
        messages[i].message_type !== 'system'
      ) {
        return messages[i].id;
      }
    }
    return null;
  }, [messages, user?.id]);

  const msgById = useMemo(() => {
    const map = new Map<string, ChatMessageItem>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  const activeThemeSong: NoteMusicTrack | null = useMemo(() => {
    if (optimisticThemeSong !== undefined) {
      return optimisticThemeSong;
    }
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const meta = messages[i]?.metadata;
      if (meta && 'theme_song_change' in meta) {
        if (meta.theme_song_change === null) return null;
        const parsed = parseThemeSongTrack(meta.theme_song_change);
        if (parsed) return parsed;
      }
    }
    return conversationId ? readLocalConversationThemeSong(conversationId) : null;
  }, [optimisticThemeSong, messages, conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const meta = messages[i]?.metadata;
      if (meta && 'theme_song_change' in meta) {
        const parsed =
          meta.theme_song_change === null
            ? null
            : parseThemeSongTrack(meta.theme_song_change);
        writeLocalConversationThemeSong(conversationId, parsed);
        break;
      }
    }
  }, [messages, conversationId]);

  // Sohbet tema şarkısı: DM veya gruba girince otomatik döngüde çal, çıkınca hemen dur
  useEffect(() => {
    const playerKey = `chat-theme-song-${conversationId || 'none'}`;
    const previewUrl = activeThemeSong?.previewUrl || null;
    const shouldPlay =
      Boolean(conversationId && previewUrl) &&
      !themeSongPickerOpen &&
      !musicPickerOpen &&
      !themeSongPausedByUser;

    const cleanupAudio = () => {
      if (themeSongAudioRef.current) {
        try {
          themeSongAudioRef.current.pause();
          themeSongAudioRef.current.src = '';
        } catch {
          // ignore
        }
        themeSongAudioRef.current = null;
      }
      setThemeSongPlaying(false);
    };

    if (!shouldPlay || !previewUrl) {
      cleanupAudio();
      return;
    }

    const audio = new Audio(previewUrl);
    audio.loop = true;
    audio.volume = 0.72;
    audio.preload = 'auto';
    themeSongAudioRef.current = audio;

    let cancelled = false;
    let gestureAttached = false;

    const tryPlay = () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      notifyAudioStarted(playerKey);
      audio
        .play()
        .then(() => {
          if (!cancelled) setThemeSongPlaying(true);
        })
        .catch(() => {
          if (cancelled || gestureAttached) return;
          gestureAttached = true;
          const onFirstGesture = () => {
            window.removeEventListener('pointerdown', onFirstGesture, true);
            window.removeEventListener('touchstart', onFirstGesture, true);
            gestureAttached = false;
            if (!cancelled && themeSongAudioRef.current === audio) {
              notifyAudioStarted(playerKey);
              audio
                .play()
                .then(() => {
                  if (!cancelled) setThemeSongPlaying(true);
                })
                .catch(() => {
                  // ignore
                });
            }
          };
          window.addEventListener('pointerdown', onFirstGesture, true);
          window.addEventListener('touchstart', onFirstGesture, true);
        });
    };

    const unregister = registerAudioPlayer(playerKey, () => {
      if (themeSongAudioRef.current === audio) {
        audio.pause();
        setThemeSongPlaying(false);
      }
    });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        audio.pause();
        setThemeSongPlaying(false);
      } else if (!cancelled) {
        tryPlay();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    tryPlay();

    return () => {
      cancelled = true;
      unregister();
      document.removeEventListener('visibilitychange', onVisibility);
      cleanupAudio();
    };
  }, [
    conversationId,
    activeThemeSong?.previewUrl,
    themeSongPickerOpen,
    musicPickerOpen,
    themeSongPausedByUser,
  ]);

  if (!user || !profile || !conversationId) return null;

  const isGroup = conversation?.kind === 'group';
  const isCommunity = Boolean(isGroup && communityMeta);
  const canSendInCommunity =
    !isCommunity ||
    communityMeta?.founder_id === user.id ||
    conversation?.created_by === user.id ||
    conversation?.myMember.role === 'admin';
  const other = conversation?.otherMember || null;
  const displayName = isGroup
    ? conversation?.title || 'Grup Sohbeti'
    : other?.nickname || other?.profile.display_name || 'Sohbet';

  const activeThemeId: ChatThemeId = (() => {
    if (optimisticThemeId && optimisticThemeId in CHAT_THEMES) {
      return optimisticThemeId;
    }
    if (conversation?.myMember.theme_override) {
      return conversation.myMember.theme_override;
    }
    // Sistem mesajı metadata.theme_change varsa (migration 021 öncesi canlı senkronizasyon) en güncelini al
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const tc = messages[i]?.metadata?.theme_change;
      if (typeof tc === 'string' && tc in CHAT_THEMES) {
        return tc as ChatThemeId;
      }
    }
    if (conversation?.theme && conversation.theme in CHAT_THEMES && conversation.theme !== 'mecnun_buz') {
      return conversation.theme;
    }
    const localSaved = conversationId ? readLocalConversationTheme(conversationId) : null;
    if (localSaved && localSaved in CHAT_THEMES) return localSaved;
    return conversation?.theme || 'mecnun_buz';
  })();
  const theme = CHAT_THEMES[activeThemeId] || CHAT_THEMES.mecnun_buz;
  const isCustomChatTheme = activeThemeId !== 'mecnun_buz';
  const activeThemeSurface = getChatThemeSurface(activeThemeId);
  const activeThemeSurfaceVars = isCustomChatTheme
    ? getChatThemeSurfaceCssVars(activeThemeId)
    : undefined;

  const activeFontScale: ChatFontScale = optimisticFontScale || settings?.font_scale || 'md';
  const activeFontFamily: ChatFontFamily = optimisticFontFamily || settings?.font_family || 'default';
  const hasCustomFont = activeFontFamily !== 'default';
  const chatFontVars = getChatFontCssVars(activeFontFamily);

  const fontScaleClass =
    activeFontScale === 'sm'
      ? 'reka-font-sm'
      : activeFontScale === 'lg'
        ? 'reka-font-lg'
        : 'reka-font-md';
  const fontFamilyClass = hasCustomFont ? 'reka-ff-custom' : 'reka-ff-default';

  const activeTypingList = Object.values(typingPeers);
  const typingSubtitle =
    activeTypingList.length > 0
      ? activeTypingList[0].kind === 'recording'
        ? `${isGroup ? `@${activeTypingList[0].username} ` : ''}ses kaydediyor...`
        : `${isGroup ? `@${activeTypingList[0].username} ` : ''}yazıyor...`
      : '';

  const showPresence = Boolean(settings?.show_activity_status) && !isGroup && other?.presence;
  const presenceSubtitle = showPresence ? formatPresenceLabel(other?.presence) : '';
  const headerSubtitle =
    typingSubtitle ||
    (isCommunity
      ? `Topluluk · ${conversation?.members.length || 0}/${communityMeta?.max_members || MAX_CREATOR_COMMUNITY_MEMBERS} üye`
      : isGroup
        ? `${conversation?.members.length || 0} üye`
        : presenceSubtitle || (other ? `@${other.profile.username}` : ''));

  const isPendingIncomingRequest = Boolean(
    conversation?.request &&
      conversation.request.recipient_id === user.id &&
      conversation.request.status !== 'accepted'
  );
  const isPendingOutgoingRequest = Boolean(
    conversation?.request &&
      conversation.request.requester_id === user.id &&
      conversation.request.status === 'pending'
  );

  // Tüm sohbet medya ekleri (lightbox geçişleri için — tek gösterimlikler ve görüntülü notlar hariç)
  const allMediaAttachments = messages
    .filter((m) => !m.unsent_at && !m.metadata?.view_once && !m.metadata?.video_note)
    .flatMap((m) => m.attachments.filter((a) => a.media_type === 'image' || a.media_type === 'video'));

  const sendTypingSignal = (kind: 'typing' | 'recording', active: boolean) => {
    realtimeRef.current?.sendTyping({
      userId: user.id,
      username: profile.username,
      kind,
      active,
      sentAt: Date.now(),
    });
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    saveChatDraft(user.id, conversationId, val);

    const mentionMatch = val.match(/(?:^|\s)@([a-z0-9._]{0,24})$/i);
    setMentionQuery(mentionMatch ? mentionMatch[1] : null);

    if (val.trim().length > 0) {
      sendTypingSignal('typing', true);
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        sendTypingSignal('typing', false);
      }, 2800);
    } else {
      sendTypingSignal('typing', false);
    }
  };

  const insertMention = (username: string) => {
    const updated = draft.replace(/@([a-z0-9._]{0,24})$/i, `@${username} `);
    setDraft(updated);
    saveChatDraft(user.id, conversationId, updated);
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const handleLoadOlder = async () => {
    if (loadingOlder || !hasMore || messages.length === 0) return;
    setLoadingOlder(true);
    const container = listRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;
    try {
      const oldest = messages[0].created_at;
      const older = await fetchConversationMessages({
        conversationId,
        userId: user.id,
        beforeCreatedAt: oldest,
        limit: 30,
      });
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = older.messages.filter((m) => !existingIds.has(m.id));
        return [...uniqueOlder, ...prev];
      });
      setHasMore(older.hasMore);
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      });
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleScroll = () => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = listRef.current;
      if (!el) return;
      const distBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const near = distBottom < 120;
      if (near !== isNearBottomRef.current) {
        isNearBottomRef.current = near;
        setIsNearBottom(near);
        if (near) setNewMsgPillCount(0);
      }
      if (el.scrollTop < 60 && hasMore && !loadingOlder) {
        void handleLoadOlder();
      }
    });
  };

  const jumpToMessage = (targetId: string) => {
    const el = document.getElementById(`chat-msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(targetId);
      setTimeout(() => setHighlightedMsgId((cur) => (cur === targetId ? null : cur)), 2000);
    } else {
      showToast('Hedef mesaj eski sayfalarda; yukarı kaydırarak yükleyebilirsin.');
    }
  };

  const keepComposerFocus = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleSubmitTextOrEdit = async (effectOverride?: MessageEffectDef) => {
    if (isCommunity && !canSendInCommunity) {
      showToast('Bu toplulukta yalnızca kurucu ve yöneticiler mesaj gönderebilir.');
      return;
    }
    const clean = draft.trim();
    if (!clean || sending) return;
    const styledBody = creatorChatStylesEnabled
      ? encodeCreatorTextStyle(clean, chatTextStyle)
      : clean;

    // Gönderim sırasında odağı textarea üzerinde tutarak mobil klavyenin kapanmasını önle
    if (!effectOverride) {
      keepComposerFocus();
    }

    if (editingMsg) {
      setSending(true);
      try {
        await editChatMessage(editingMsg.id, styledBody);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === editingMsg.id
              ? { ...m, body: styledBody, edited_at: new Date().toISOString() }
              : m
          )
        );
        setEditingMsg(null);
        setDraft('');
        saveChatDraft(user.id, conversationId, '');
        keepComposerFocus();
        showToast('Mesaj düzenlendi.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Mesaj düzenlenemedi.');
      } finally {
        setSending(false);
      }
      return;
    }

    const effectMeta: Record<string, unknown> = effectOverride
      ? { message_effect: effectOverride.id }
      : {};
    const clientId = generateClientId('txt');
    const optimistic: ChatMessageItem = {
      id: clientId,
      client_id: clientId,
      conversation_id: conversationId,
      sender_id: user.id,
      message_type: 'text',
      body: styledBody,
      reply_to_message_id: replyTarget?.id || null,
      forwarded_from_id: null,
      is_forwarded: false,
      shared_content_type: null,
      shared_content_id: null,
      metadata: effectMeta,
      created_at: new Date().toISOString(),
      edited_at: null,
      unsent_at: null,
      expires_at: null,
      attachments: [],
      reactions: [],
      receipts: [],
      deliveryStatus: 'sending',
    };

    const replyId = replyTarget?.id || null;
    setMessages((prev) => [...prev, optimistic]);
    setDraft('');
    setReplyTarget(null);
    setMentionQuery(null);
    setEffectsSheetOpen(false);
    saveChatDraft(user.id, conversationId, '');
    sendTypingSignal('typing', false);

    if (effectOverride) {
      triggerEffectBurst(effectOverride.particles);
    }

    try {
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        clientId,
        messageType: 'text',
        body: styledBody,
        replyToMessageId: replyId,
        metadata: effectMeta,
      });
      setMessages((prev) => prev.map((m) => (m.client_id === clientId ? sent : m)));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gönderilemedi.';
      setMessages((prev) =>
        prev.map((m) =>
          m.client_id === clientId
            ? { ...m, deliveryStatus: 'failed', localError: errMsg }
            : m
        )
      );
      showToast(errMsg);
    }
  };

  const triggerEffectBurst = useCallback((particles: string[]) => {
    if (!particles.length) return;
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
    setActiveBurst({ id: Date.now(), particles });
    burstTimerRef.current = window.setTimeout(() => {
      setActiveBurst(null);
    }, 1750);
  }, []);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      if (sendLongPressTimerRef.current) window.clearTimeout(sendLongPressTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!user?.id || !conversationId) return;
    const syncScheduled = () => {
      setScheduledList(listScheduledMessages(user.id, conversationId));
    };
    syncScheduled();
    const onSent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ conversationId: string; message: ChatMessageItem }>).detail;
      if (!detail || detail.conversationId !== conversationId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === detail.message.id || (detail.message.client_id && m.client_id === detail.message.client_id))) {
          return prev;
        }
        return [...prev, detail.message];
      });
    };
    window.addEventListener(SCHEDULED_CHANGED_EVENT, syncScheduled);
    window.addEventListener(SCHEDULED_SENT_EVENT, onSent);
    return () => {
      window.removeEventListener(SCHEDULED_CHANGED_EVENT, syncScheduled);
      window.removeEventListener(SCHEDULED_SENT_EVENT, onSent);
    };
  }, [user?.id, conversationId]);

  const handleConfirmSchedule = (scheduledFor: number) => {
    const clean = draft.trim();
    if (!clean || !user?.id) return;
    const styledBody = creatorChatStylesEnabled
      ? encodeCreatorTextStyle(clean, chatTextStyle)
      : clean;
    addScheduledMessage({
      conversationId,
      senderId: user.id,
      body: styledBody,
      replyToMessageId: replyTarget?.id || null,
      scheduledFor,
    });
    setDraft('');
    setReplyTarget(null);
    setMentionQuery(null);
    setScheduleSheetOpen(false);
    saveChatDraft(user.id, conversationId, '');
    sendTypingSignal('typing', false);
    showToast(`Mesaj planlandı (${formatScheduledTimeLabel(scheduledFor)}).`);
  };

  const handleSendBtnPointerDown = () => {
    if (editingMsg || !draft.trim() || sending) return;
    sendLongPressFiredRef.current = false;
    if (sendLongPressTimerRef.current) window.clearTimeout(sendLongPressTimerRef.current);
    sendLongPressTimerRef.current = window.setTimeout(() => {
      sendLongPressFiredRef.current = true;
      try {
        navigator.vibrate?.(20);
      } catch {
        // ignore
      }
      inputRef.current?.blur();
      setRichTrayOpen(false);
      setMediaPickerOpen(false);
      setPlusMenuOpen(false);
      setEffectsSheetOpen(false);
      setScheduleSheetOpen(true);
    }, 420);
  };

  const clearSendLongPress = () => {
    if (sendLongPressTimerRef.current) {
      window.clearTimeout(sendLongPressTimerRef.current);
      sendLongPressTimerRef.current = null;
    }
  };

  const retryFailedMessage = async (failed: ChatMessageItem) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.client_id === failed.client_id
          ? { ...m, deliveryStatus: 'sending', localError: undefined }
          : m
      )
    );
    try {
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        clientId: failed.client_id,
        messageType: failed.message_type,
        body: failed.body,
        replyToMessageId: failed.reply_to_message_id,
        metadata: failed.metadata,
      });
      setMessages((prev) => prev.map((m) => (m.client_id === failed.client_id ? sent : m)));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Tekrar gönderilemedi.';
      setMessages((prev) =>
        prev.map((m) =>
          m.client_id === failed.client_id
            ? { ...m, deliveryStatus: 'failed', localError: errMsg }
            : m
        )
      );
    }
  };

  const cancelFailedMessage = (failed: ChatMessageItem) => {
    removeQueuedMessage(user.id, failed.client_id);
    setMessages((prev) => prev.filter((m) => m.client_id !== failed.client_id));
  };

  const handleSendVoice = async (payload: {
    blob: Blob;
    mimeType: string;
    ext: string;
    durationMs: number;
    waveform: number[];
    transcript?: string;
  }) => {
    let uploadedPath = '';
    try {
      uploadedPath = await uploadChatAttachment(
        conversationId,
        user.id,
        payload.blob,
        payload.ext
      );
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: 'voice',
        body: 'Sesli mesaj',
        replyToMessageId: replyTarget?.id || null,
        metadata: payload.transcript ? { transcript: payload.transcript } : undefined,
        attachments: [
          {
            storagePath: uploadedPath,
            mediaType: 'voice',
            mimeType: payload.mimeType,
            fileSize: payload.blob.size,
            durationMs: payload.durationMs,
            waveform: payload.waveform,
            orderIndex: 0,
          },
        ],
      });
      setMessages((prev) => [...prev, sent]);
      setReplyTarget(null);
      setVoiceMode(false);
    } catch (err) {
      if (uploadedPath) await cleanupOrphanAttachments([uploadedPath]);
      showToast(err instanceof Error ? err.message : 'Sesli mesaj gönderilemedi.');
    }
  };

  const handleSendVideoNote = async (payload: {
    blob: Blob;
    mimeType: string;
    ext: string;
    durationMs: number;
  }) => {
    let uploadedPath = '';
    try {
      uploadedPath = await uploadChatAttachment(
        conversationId,
        user.id,
        payload.blob,
        payload.ext
      );
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: 'video',
        body: '',
        replyToMessageId: replyTarget?.id || null,
        metadata: {
          video_note: true,
          duration_ms: payload.durationMs,
        },
        attachments: [
          {
            storagePath: uploadedPath,
            mediaType: 'video',
            mimeType: payload.mimeType,
            fileSize: payload.blob.size,
            durationMs: payload.durationMs,
            orderIndex: 0,
          },
        ],
      });
      setMessages((prev) => [...prev, sent]);
      setReplyTarget(null);
      setVideoNoteOpen(false);
    } catch (err) {
      if (uploadedPath) await cleanupOrphanAttachments([uploadedPath]);
      throw err;
    }
  };

  const handleSendMediaBatch = async (
    items: SelectedChatMedia[],
    caption: string,
    onProgress: (pct: number) => void,
    options?: { viewOnce?: boolean }
  ) => {
    const uploadedPaths: string[] = [];
    const isViewOnce = Boolean(options?.viewOnce);
    try {
      const attInputs: Parameters<typeof sendChatMessage>[0]['attachments'] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const ext = item.file.name.split('.').pop() || (item.mediaType === 'video' ? 'mp4' : 'jpg');
        const path = await uploadChatAttachment(conversationId, user.id, item.file, ext);
        uploadedPaths.push(path);
        attInputs.push({
          storagePath: path,
          mediaType: item.mediaType,
          mimeType: item.file.type || (item.mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
          fileSize: item.file.size,
          width: item.width,
          height: item.height,
          durationMs: item.durationMs,
          orderIndex: i,
        });
        onProgress(Math.round(((i + 1) / items.length) * 85));
      }

      const msgType =
        items.length > 1 ? 'media_group' : items[0].mediaType === 'video' ? 'video' : 'image';
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: msgType,
        body: caption,
        replyToMessageId: replyTarget?.id || null,
        metadata: isViewOnce ? { view_once: true } : {},
        attachments: attInputs,
      });
      onProgress(100);
      setMessages((prev) => [...prev, sent]);
      setReplyTarget(null);
    } catch (err) {
      await cleanupOrphanAttachments(uploadedPaths);
      throw err;
    }
  };

  const handleOpenViewOncePhoto = (msg: ChatMessageItem) => {
    const isOwnMsg = msg.sender_id === user.id;
    const alreadyOpenedByMe =
      openedViewOnceIds.includes(msg.id) ||
      msg.receipts.some((r) => r.user_id === user.id && Boolean(r.played_at));
    if (isOwnMsg) {
      showToast('Tek gösterimlik fotoğraf gönderildi (alıcı yalnızca 1 kez açabilir).');
      return;
    }
    if (alreadyOpenedByMe) {
      showToast('Bu tek gösterimlik fotoğraf zaten açıldı.');
      return;
    }
    const url = msg.attachments[0]?.signedUrl;
    if (!url) {
      showToast('Fotoğraf yüklenemedi.');
      return;
    }
    setOpenedViewOnceIds((prev) => {
      const next = prev.includes(msg.id) ? prev : [...prev, msg.id];
      try {
        localStorage.setItem(`reka_view_once_opened_${user.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    void markVoicePlayed(msg.id).catch(() => {});
    setViewOnceLightbox({
      url,
      caption: msg.body || '',
      senderName: memberNameById(msg.sender_id),
    });
  };

  const handleSendOfflineSticker = async (st: OfflineStickerDef) => {
    try {
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: 'sticker',
        body: st.label,
        metadata: { sticker_id: st.id, emoji: st.emoji, bg: st.bg, subtitle: st.subtitle },
      });
      setMessages((prev) => [...prev, sent]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Çıkartma gönderilemedi.');
    }
  };

  const handleSendCustomCutout = async (cutout: CustomStickerItem) => {
    try {
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: 'cutout',
        body: cutout.label || 'Kesim',
        metadata: { cutout_id: cutout.id, storage_path: cutout.storage_path, signed_url: cutout.signedUrl },
        attachments: [
          {
            storagePath: cutout.storage_path,
            mediaType: 'sticker',
            mimeType: 'image/png',
            fileSize: 0,
            orderIndex: 0,
          },
        ],
      });
      setMessages((prev) => [...prev, sent]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Kesim gönderilemedi.');
    }
  };

  const handleSendGif = async (gif: GifSearchItem) => {
    try {
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: 'gif',
        body: gif.title || 'GIF',
        metadata: { gif_url: gif.fullUrl, preview_url: gif.previewUrl, title: gif.title },
      });
      setMessages((prev) => [...prev, sent]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'GIF gönderilemedi.');
    }
  };

  const handleSendMusic = async (track: NoteMusicTrack) => {
    try {
      const sent = await sendChatMessage({
        conversationId,
        senderId: user.id,
        messageType: 'music',
        body: `${track.title} — ${track.artist}`,
        metadata: {
          title: track.title,
          artist: track.artist,
          coverUrl: track.coverUrl || null,
          previewUrl: track.previewUrl || null,
          externalUrl: track.externalUrl || null,
        },
      });
      setMessages((prev) => [...prev, sent]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Müzik gönderilemedi.');
    }
  };

  const handleSelectThemeSong = async (track: NoteMusicTrack) => {
    setOptimisticThemeSong(track);
    setThemeSongPausedByUser(false);
    setThemeSongPickerOpen(false);
    try {
      await setConversationSharedThemeSong(conversationId, track, user.id);
      await refreshMessagesOnly();
      showToast(`Tema şarkısı "${track.title}" olarak ayarlandı.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tema şarkısı ayarlanamadı.');
    }
  };

  const handleRemoveThemeSong = async () => {
    setOptimisticThemeSong(null);
    setThemeSongExpanded(false);
    try {
      await setConversationSharedThemeSong(conversationId, null, user.id);
      await refreshMessagesOnly();
      showToast('Tema şarkısı kaldırıldı.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tema şarkısı kaldırılamadı.');
    }
  };

  const primaryDoubleTapEmoji = quickReactions[0] || '❤️';

  const handleQuickHeart = async (msg: ChatMessageItem) => {
    if (msg.unsent_at || msg.message_type === 'system') return;
    const myCurr = msg.reactions.find((r) => r.user_id === user.id)?.emoji || null;
    try {
      await toggleMessageReaction(msg.id, user.id, primaryDoubleTapEmoji, myCurr);
      await refreshMessagesOnly();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tepki eklenemedi.');
    }
  };

  const applyCustomReactionEmoji = (rawEmoji: string) => {
    if (editingReactionSlot === null) return;
    const picked = extractEmojiGrapheme(rawEmoji);
    if (!picked) return;
    const updated = [...quickReactions];
    updated[editingReactionSlot] = picked;
    const saved = saveQuickReactionEmojis(user.id, updated);
    setQuickReactions(saved);
    setCustomEmojiInput('');
    setEditingReactionSlot(null);
    showToast(
      editingReactionSlot === 0
        ? `Çift dokunma ve 1. hızlı tepki "${picked}" olarak güncellendi.`
        : `Hızlı tepki emojisi "${picked}" olarak güncellendi.`
    );
  };

  const handleBubblePointerDown = (msg: ChatMessageItem, e: ReactPointerEvent) => {
    // Dokunmatik cihazlarda kaydırma onTouch* ile yönetilir; burada yalnızca uzun basma zamanlayıcısı başlar
    if (e.pointerType !== 'touch') {
      swipeStartRef.current = { msgId: msg.id, x: e.clientX, y: e.clientY };
    }
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      if (!msg.unsent_at && msg.message_type !== 'system') {
        try {
          window.getSelection?.()?.removeAllRanges();
        } catch {
          // ignore
        }
        setEditingReactionSlot(null);
        setActionMsg(msg);
      }
    }, LONG_PRESS_MS);
  };

  const handleBubblePointerMove = (msg: ChatMessageItem, e: ReactPointerEvent) => {
    if (e.pointerType === 'touch') return;
    const start = swipeStartRef.current;
    if (!start || start.msgId !== msg.id) return;
    const dx = e.clientX - start.x;
    const dy = Math.abs(e.clientY - start.y);
    if (Math.abs(dx) > 10 || dy > 10) {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }
    if (dx > 8 && dx > dy * 1.2 && !msg.unsent_at && msg.message_type !== 'system') {
      setSwipeDrag({ msgId: msg.id, offset: Math.min(68, dx) });
    }
  };

  const handleBubblePointerEnd = (msg?: ChatMessageItem) => {
    if (swipeDrag && msg && swipeDrag.msgId === msg.id && swipeDrag.offset >= 46) {
      setReplyTarget(msg);
      inputRef.current?.focus();
    }
    swipeStartRef.current = null;
    setSwipeDrag(null);
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  };

  const handleBubbleTouchStart = (msg: ChatMessageItem, e: ReactTouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { msgId: msg.id, x: t.clientX, y: t.clientY };
  };

  const handleBubbleTouchMove = (msg: ChatMessageItem, e: ReactTouchEvent) => {
    const start = swipeStartRef.current;
    const t = e.touches[0];
    if (!start || !t || start.msgId !== msg.id) return;
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    if (Math.abs(dx) > 8 || dy > 8) {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }
    if (dx > 10 && dx > dy * 1.15 && !msg.unsent_at && msg.message_type !== 'system') {
      setSwipeDrag({ msgId: msg.id, offset: Math.min(68, dx) });
    } else if (dy > 16 && (!swipeDrag || swipeDrag.offset < 12)) {
      swipeStartRef.current = null;
    }
  };

  const handleBubbleTouchEnd = (msg: ChatMessageItem) => {
    if (swipeDrag && swipeDrag.msgId === msg.id && swipeDrag.offset >= 44) {
      setReplyTarget(msg);
      inputRef.current?.focus();
    }
    swipeStartRef.current = null;
    setSwipeDrag(null);
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  };

  const handleBubbleTap = (msg: ChatMessageItem) => {
    const ef = !msg.unsent_at ? getMessageEffect(msg.metadata?.message_effect) : null;
    if (ef) {
      if (ef.revealMode && !revealedEffectMsgIds[msg.id]) {
        setRevealedEffectMsgIds((prev) => ({ ...prev, [msg.id]: true }));
        triggerEffectBurst(ef.particles);
        return;
      }
      triggerEffectBurst(ef.particles);
    }
    const now = Date.now();
    if (lastTapRef.current.msgId === msg.id && now - lastTapRef.current.at < 320) {
      lastTapRef.current = { msgId: '', at: 0 };
      void handleQuickHeart(msg);
    } else {
      lastTapRef.current = { msgId: msg.id, at: now };
    }
  };

  const toggleMusicMsgPreview = (msgId: string, previewUrl: string) => {
    if (playingMusicMsgId === msgId) {
      musicAudioRef.current?.pause();
      setPlayingMusicMsgId(null);
      return;
    }
    notifyAudioStarted(musicPlayerId);
    if (!musicAudioRef.current) {
      musicAudioRef.current = new Audio();
      musicAudioRef.current.onended = () => setPlayingMusicMsgId(null);
    }
    const audio = musicAudioRef.current;
    audio.src = previewUrl;
    audio.currentTime = 0;
    void audio
      .play()
      .then(() => {
        if (!chatMountedRef.current) {
          audio.pause();
          audio.src = '';
          return;
        }
        setPlayingMusicMsgId(msgId);
      })
      .catch(() => {
        if (chatMountedRef.current) {
          showToast('Ses ön izlemesi oynatılamadı.');
        }
      });
  };

  const handleStartCall = async (callType: 'audio' | 'video') => {
    if (isPendingIncomingRequest || isPendingOutgoingRequest) {
      showToast('Mesaj isteği kabul edilmeden arama yapılamaz.');
      return;
    }
    try {
      if (isGroup && conversation) {
        const memberIds = conversation.members
          .filter((m) => !m.left_at && m.user_id !== user.id)
          .map((m) => m.user_id);
        if (memberIds.length === 0) {
          showToast('Grupta aranacak başka üye bulunmuyor.');
          return;
        }
        await startGroupCall({
          conversationId,
          groupTitle: displayName,
          memberIds,
          callType,
          chatThemeId: activeThemeId,
        });
        return;
      }

      if (!other) {
        showToast('Arama başlatılacak kişi bulunamadı.');
        return;
      }
      await startCall({
        conversationId,
        peerUserId: other.user_id,
        peerDisplayName: other.nickname || other.profile.display_name,
        peerUsername: other.profile.username,
        peerAvatarUrl: other.profile.resolvedAvatarUrl,
        callType,
        chatThemeId: activeThemeId,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Arama başlatılamadı.');
    }
  };

  const handleOpenHeaderStory = async (e: React.MouseEvent) => {
    if (isGroup || !other?.user_id || !conversation?.hasActiveStory) return;
    e.stopPropagation();
    try {
      const groups = await fetchActiveStoryGroups(user.id);
      const match = groups.find((g) => g.author.id === other.user_id);
      if (match && match.stories.length > 0) {
        setHeaderStoryGroups([match]);
      }
    } catch {
      // ignore
    }
  };

  const handleAddTaggedStoryToMyStory = async (storyId: string) => {
    if (!user || !storyId || repostingStoryId) return;
    setRepostingStoryId(storyId);
    try {
      const group = await fetchStoryGroupByStoryId(storyId, user.id);
      const story = group?.stories[0];
      if (!group || !story) {
        showToast('Bu hikâyenin 24 saatlik süresi dolmuş veya kaldırılmış.');
        return;
      }
      const sharedStory: StoryRepostPayload = {
        storyId: story.id,
        mediaUrl: story.mediaUrl,
        mediaType: story.media_type,
        authorUsername: group.author.username,
        authorDisplayName: group.author.display_name,
        authorAvatarUrl: group.author.resolvedAvatarUrl,
        filterName: story.filter_name,
        musicLabel: story.music_label,
        caption: story.caption,
      };
      navigate('/create/story', { state: { sharedStory } });
    } catch {
      showToast('Hikâye düzenleme ekranına aktarılamadı.');
    } finally {
      setRepostingStoryId(null);
    }
  };

  const handleOpenMentionOrSharedContent = async (
    msg: ChatMessageItem,
    resolved?: ResolvedRekaContent
  ) => {
    const mc = msg.metadata?.mention_card as
      | { sourceType?: string; previewText?: string; musicLabel?: string | null; label?: string }
      | undefined;
    const targetType = mc?.sourceType || resolved?.type || msg.shared_content_type;
    const targetId = resolved?.id || msg.shared_content_id;

    if (targetId && targetId.startsWith('live:')) {
      navigate(`/live/${targetId.slice(5)}`);
      return;
    }

    if (targetType === 'profile') {
      if (resolved?.routePath) navigate(resolved.routePath);
      return;
    }

    if (targetType === 'story' && targetId) {
      try {
        const group = await fetchStoryGroupByStoryId(targetId, user.id);
        if (group && group.stories.length > 0) {
          setHeaderStoryGroups([group]);
          return;
        }
        showToast('Bu hikâyenin 24 saatlik süresi dolmuş veya kaldırılmış.');
      } catch {
        showToast('Hikâye açılamadı.');
      }
      return;
    }

    if (
      (targetType === 'reel' || targetType === 'reks' || resolved?.isReks) &&
      targetId
    ) {
      navigate('/reels', { state: { priorityPostId: targetId } });
      return;
    }

    if ((targetType === 'post' || targetType === 'comment') && targetId) {
      try {
        const fetched = await fetchPostById(targetId, user.id);
        if (!fetched) {
          showToast('Bu gönderi kaldırılmış veya gizli.');
          return;
        }
        if (targetType === 'post' && fetched.extras?.reks?.isReks) {
          navigate('/reels', { state: { priorityPostId: fetched.id } });
          return;
        }
        setOpenedSharedPost(fetched);
        if (targetType === 'comment') {
          setOpenedSharedCommentsPost(fetched);
        }
      } catch {
        showToast('Gönderi açılamadı.');
      }
      return;
    }

    if (targetType === 'note') {
      const senderProf =
        msg.sender ||
        conversation?.members.find((m) => m.user_id === msg.sender_id)?.profile;
      let activeMatch: NoteItem | null = null;
      try {
        const activeNotes = await fetchActiveNotes(user.id);
        activeMatch = activeNotes.find((n) => n.author_id === msg.sender_id) || null;
      } catch {
        // ignore
      }
      setOpenedMentionNote({
        senderName: senderProf?.display_name || memberNameById(msg.sender_id),
        senderUsername: senderProf?.username || 'reka',
        senderAvatar: senderProf?.resolvedAvatarUrl,
        previewText: mc?.previewText || msg.body || '',
        musicLabel: mc?.musicLabel || null,
        activeNote: activeMatch,
      });
      return;
    }

    if (resolved?.routePath) {
      navigate(resolved.routePath);
    }
  };

  const handleSaveMessageStickerToFolder = async (folderName: string) => {
    if (!saveStickerTarget || savingStickerToFolder) return;
    setSavingStickerToFolder(true);
    try {
      let pngBlob: Blob | null = null;
      let rawLabel = saveStickerTarget.body || 'Sticker';

      if (saveStickerTarget.message_type === 'cutout') {
        const url =
          saveStickerTarget.attachments[0]?.signedUrl ||
          (saveStickerTarget.metadata.signed_url as string) ||
          '';
        if (!url) throw new Error('Sticker görseli bulunamadı.');
        const res = await fetch(url);
        if (!res.ok) throw new Error('Sticker indirilemedi.');
        pngBlob = await res.blob();
        rawLabel = decodeStickerPackLabel(rawLabel).label;
      } else if (saveStickerTarget.message_type === 'sticker') {
        const emoji = String(saveStickerTarget.metadata.emoji || '✨');
        const bg = String(saveStickerTarget.metadata.bg || '#D9F1F7');
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Sticker oluşturulamadı.');
        const pad = 28;
        const r = 84;
        const w = 512 - pad * 2;
        const h = 512 - pad * 2;
        ctx.beginPath();
        ctx.moveTo(pad + r, pad);
        ctx.arcTo(pad + w, pad, pad + w, pad + h, r);
        ctx.arcTo(pad + w, pad + h, pad, pad + h, r);
        ctx.arcTo(pad, pad + h, pad, pad, r);
        ctx.arcTo(pad, pad, pad + w, pad, r);
        ctx.closePath();
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '180px system-ui, sans-serif';
        ctx.fillText(emoji, 256, 215);
        ctx.fillStyle = '#26343E';
        ctx.font = '800 54px system-ui, sans-serif';
        ctx.fillText(rawLabel.slice(0, 18), 256, 378, 410);

        pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG oluşturulamadı.'))), 'image/png');
        });
      }

      if (!pngBlob) throw new Error('Sticker kaydedilemedi.');
      const encoded = encodeStickerPackLabel(folderName, rawLabel);
      await saveCustomSticker(user.id, pngBlob, encoded);
      saveCustomStickerPackName(user.id, folderName);
      setSaveStickerTarget(null);
      showToast(`Sticker “${folderName}” klasörüne kaydedildi.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sticker kaydedilemedi.');
    } finally {
      setSavingStickerToFolder(false);
    }
  };

  const handleForwardToConversation = async (targetConvId: string) => {
    if (!forwardMsg) return;
    try {
      await sendChatMessage({
        conversationId: targetConvId,
        senderId: user.id,
        messageType: forwardMsg.message_type === 'system' ? 'text' : forwardMsg.message_type,
        body: forwardMsg.body || 'İletilen mesaj',
        forwardedFromId: forwardMsg.id,
        isForwarded: true,
        sharedContentType: forwardMsg.shared_content_type,
        sharedContentId: forwardMsg.shared_content_id,
        metadata: forwardMsg.metadata,
      });
      setForwardMsg(null);
      showToast('Mesaj iletildi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mesaj iletilemedi.');
    }
  };

  const memberNameById = (uid: string): string => {
    const m = conversation?.members.find((x) => x.user_id === uid);
    return m?.nickname || m?.profile.display_name || 'Kullanıcı';
  };

  const currentPin = pins[activePinIdx % Math.max(1, pins.length)] || null;
  const currentPinMsg = currentPin ? msgById.get(currentPin.message_id) : null;

  // DM arka plan şarkı sözü kaynağı (Beraber Dinle > Mesaj içi müzik > Sohbet Tema Şarkısı)
  const activeLyricsSource = useMemo(() => {
    if (!chatLyricsEnabled) return null;
    const sharedActiveHere =
      !isGroup &&
      Boolean(sharedCurrentTrack) &&
      (Boolean(
        sharedSession &&
          sharedSession.conversation_id === conversationId &&
          sharedSession.status !== 'ended'
      ) ||
        sharedIsSoloMode);

    if (sharedActiveHere && sharedCurrentTrack) {
      return {
        sourceKind: 'shared' as const,
        track: {
          id: sharedCurrentTrack.id,
          title: sharedCurrentTrack.title,
          artist: sharedCurrentTrack.artist,
          durationMs: sharedDurationMs || sharedCurrentTrack.durationMs,
        },
        positionMs: sharedPositionMs,
        durationMs: sharedDurationMs || sharedCurrentTrack.durationMs || 0,
        isPlaying: sharedIsPlaying,
      };
    }

    if (playingMusicMsgId) {
      const playingMsg = msgById.get(playingMusicMsgId);
      if (playingMsg) {
        const meta = (playingMsg.metadata || {}) as Record<string, unknown>;
        const mTitle = String(meta.title || playingMsg.body || '').trim();
        const mArtist = String(meta.artist || '').trim();
        if (mTitle) {
          return {
            sourceKind: 'inline' as const,
            track: {
              id: `msg-${playingMsg.id}`,
              title: mTitle,
              artist: mArtist,
              durationMs:
                inlineMusicDurMs ||
                (typeof meta.durationMs === 'number' ? meta.durationMs : 30_000),
            },
            positionMs: inlineMusicPosMs,
            durationMs:
              inlineMusicDurMs ||
              (typeof meta.durationMs === 'number' ? meta.durationMs : 30_000),
            isPlaying: true,
          };
        }
      }
    }

    if (activeThemeSong && themeSongPlaying) {
      return {
        sourceKind: 'theme' as const,
        track: {
          id: `theme-${activeThemeSong.title}-${activeThemeSong.artist || ''}`,
          title: activeThemeSong.title,
          artist: activeThemeSong.artist || '',
          durationMs: themeSongDurMs || 30_000,
        },
        positionMs: themeSongPosMs,
        durationMs: themeSongDurMs || 30_000,
        isPlaying: true,
      };
    }

    return null;
  }, [
    chatLyricsEnabled,
    isGroup,
    sharedCurrentTrack,
    sharedSession,
    sharedIsSoloMode,
    sharedPositionMs,
    sharedDurationMs,
    sharedIsPlaying,
    conversationId,
    playingMusicMsgId,
    msgById,
    inlineMusicPosMs,
    inlineMusicDurMs,
    activeThemeSong,
    themeSongPlaying,
    themeSongPosMs,
    themeSongDurMs,
  ]);

  const getActiveLyricsLivePositionMs = useCallback((): number | null => {
    if (!activeLyricsSource) return null;
    if (activeLyricsSource.sourceKind === 'shared') {
      return getSharedLivePositionMs();
    }
    if (activeLyricsSource.sourceKind === 'inline' && musicAudioRef.current) {
      return Math.max(0, Math.round((musicAudioRef.current.currentTime || 0) * 1000));
    }
    if (activeLyricsSource.sourceKind === 'theme' && themeSongAudioRef.current) {
      return Math.max(0, Math.round((themeSongAudioRef.current.currentTime || 0) * 1000));
    }
    return activeLyricsSource.positionMs;
  }, [activeLyricsSource, getSharedLivePositionMs]);

  const lyricsDarkSurface = isCustomChatTheme ? activeThemeSurface.isDark : isAppDarkMode;

  return (
    <MainLayout hideBottomNav>
      <div
        className={`reka-chat-page reka-chat-page--${activeThemeId} ${fontScaleClass} ${fontFamilyClass}`}
        style={{
          ...chatFontVars,
          background: theme.artworkUrl ? undefined : theme.canvasBg,
          ['--chat-out-bg' as string]: theme.outgoingBg,
          ['--chat-out-text' as string]: theme.outgoingText,
          ['--chat-in-bg' as string]: theme.incomingBg,
          ['--chat-in-text' as string]: theme.incomingText,
          ['--chat-accent' as string]: theme.accent,
        }}
      >
        {/* Üst Sohbet Çubuğu (Referans Görsel 5, 7, 8, 9) */}
        <header className="reka-chat-header">
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={() => navigate('/messages')}
            aria-label="Mesajlara dön"
          >
            <ArrowLeft size={21} />
          </button>

          <button
            type="button"
            className="reka-chat-header-identity"
            onClick={() => setDetailsOpen(true)}
            aria-label="Sohbet ayrıntılarını aç"
          >
            <div
              className={`reka-avatar-ring-wrap ${
                conversation?.hasUnseenStory
                  ? 'reka-avatar-ring-wrap--unseen'
                  : conversation?.hasActiveStory
                    ? 'reka-avatar-ring-wrap--seen'
                    : ''
              }`}
              onClick={(e) => {
                if (!isGroup && conversation?.hasActiveStory) {
                  void handleOpenHeaderStory(e);
                }
              }}
            >
              <RekaAvatar
                src={isGroup ? conversation?.groupAvatarUrl : other?.profile.resolvedAvatarUrl}
                displayName={displayName}
                username={other?.profile.username || 'grup'}
                size={38}
              />
            </div>
            <div className="reka-chat-header-text">
              <span className="reka-chat-header-name">
                <span>{displayName}</span>
                {!isGroup && other?.profile.username && (
                  <CreatorTickBadge
                    username={other.profile.username}
                    accountType={other.profile.account_type}
                    size={15}
                  />
                )}
                <ChevronRight size={15} />
              </span>
              {headerSubtitle && (
                <span
                  className={`reka-chat-header-sub ${
                    typingSubtitle ? 'reka-chat-header-sub--live' : ''
                  }`}
                >
                  {headerSubtitle}
                </span>
              )}
            </div>
          </button>

          <div className="reka-chat-header-actions">
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={() => void handleStartCall('audio')}
              aria-label={isGroup ? 'Grup sesli araması başlat' : 'Sesli arama başlat'}
            >
              <Phone size={20} />
            </button>
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={() => void handleStartCall('video')}
              aria-label={isGroup ? 'Grup görüntülü araması başlat' : 'Görüntülü arama başlat'}
            >
              <Video size={21} />
            </button>
          </div>
        </header>

        {/* Sohbet Tema Şarkısı — Dönen Plak Diski / Genişletilebilir Mini Kart */}
        {activeThemeSong && (
          <div className="reka-theme-song-dock">
            {themeSongExpanded ? (
              <div
                role="button"
                tabIndex={0}
                className="reka-theme-song-pill"
                onClick={() => setThemeSongExpanded(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setThemeSongExpanded(false);
                  }
                }}
                aria-label="Tema şarkısı kartını diske küçült"
              >
                <div
                  className={`reka-theme-song-vinyl reka-theme-song-vinyl--sm ${
                    themeSongPlaying ? 'reka-theme-song-vinyl--spinning' : ''
                  }`}
                >
                  {activeThemeSong.coverUrl ? (
                    <img
                      src={activeThemeSong.coverUrl}
                      alt=""
                      className="reka-theme-song-vinyl-art"
                    />
                  ) : (
                    <Music size={14} className="reka-theme-song-vinyl-fallback" />
                  )}
                </div>
                <div className="reka-theme-song-pill-meta">
                  <span className="reka-theme-song-pill-title">
                    {activeThemeSong.title}
                    {activeThemeSong.artist ? ` · ${activeThemeSong.artist}` : ''}
                  </span>
                  <div className="reka-theme-song-pill-actions">
                    <button
                      type="button"
                      className={`reka-theme-song-pill-toggle ${
                        themeSongPausedByUser || !themeSongPlaying
                          ? 'reka-theme-song-pill-toggle--paused'
                          : ''
                      }`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (themeSongPausedByUser || !themeSongPlaying) {
                          setThemeSongPausedByUser(false);
                        } else {
                          setThemeSongPausedByUser(true);
                          if (themeSongAudioRef.current) {
                            try {
                              themeSongAudioRef.current.pause();
                            } catch {
                              // ignore
                            }
                          }
                          setThemeSongPlaying(false);
                        }
                      }}
                    >
                      {themeSongPausedByUser || !themeSongPlaying ? (
                        <>
                          <Play size={11} fill="currentColor" aria-hidden="true" />
                          <span>Çal</span>
                        </>
                      ) : (
                        <>
                          <Pause size={11} fill="currentColor" aria-hidden="true" />
                          <span>Durdur</span>
                        </>
                      )}
                    </button>
                    <span className="reka-theme-song-pill-dot" aria-hidden="true">·</span>
                    <button
                      type="button"
                      className="reka-theme-song-pill-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        setThemeSongPickerOpen(true);
                      }}
                    >
                      Şarkıları gör
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="reka-theme-song-disc-btn"
                onClick={() => setThemeSongExpanded(true)}
                aria-label={`Tema şarkısı: ${activeThemeSong.title}`}
              >
                <span
                  className={`reka-theme-song-vinyl ${
                    themeSongPlaying ? 'reka-theme-song-vinyl--spinning' : ''
                  }`}
                >
                  {activeThemeSong.coverUrl ? (
                    <img
                      src={activeThemeSong.coverUrl}
                      alt=""
                      className="reka-theme-song-vinyl-art"
                    />
                  ) : (
                    <Music size={16} className="reka-theme-song-vinyl-fallback" />
                  )}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Sabitlenen Mesajlar Çubuğu (En fazla 3) */}
        {pins.length > 0 && currentPin && (
          <div className="reka-pinned-bar">
            <button
              type="button"
              className="reka-pinned-bar-main"
              onClick={() => {
                jumpToMessage(currentPin.message_id);
                if (pins.length > 1) setActivePinIdx((i) => (i + 1) % pins.length);
              }}
            >
              <Pin size={14} />
              <div className="reka-pinned-bar-text">
                <strong>
                  Sabitlenen mesaj ({(activePinIdx % pins.length) + 1}/{pins.length})
                </strong>
                <span>{currentPinMsg?.body || 'Sabitlenen mesaja git'}</span>
              </div>
            </button>
            <button
              type="button"
              className="reka-clear-input-btn"
              onClick={() => {
                void togglePinMessage(conversationId, currentPin.message_id, user.id, true).then(
                  () => fetchPinnedMessages(conversationId).then(setPins)
                );
              }}
              aria-label="Sabitlemeyi kaldır"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Süreli Mesaj Bilgi Şeridi */}
        {conversation && conversation.disappearing_ttl_seconds > 0 && (
          <div className="reka-disappearing-strip">
            <Clock size={13} />
            <span>
              Süreli mesajlar açık (
              {conversation.disappearing_ttl_seconds === 86400 ? '24 saat' : '7 gün'})
            </span>
          </div>
        )}

        {/* Bekleyen Mesaj İsteği Aksiyon Çubuğu */}
        {isPendingIncomingRequest && (
          <div className="reka-request-banner">
            <p>
              <strong>@{other?.profile.username}</strong> sana bir mesaj isteği gönderdi. Kabul
              edene kadar okundu bilgisi paylaşılmaz.
            </p>
            <div className="reka-segmented-row">
              <button
                type="button"
                className="reka-pill-btn reka-pill-btn--primary"
                onClick={() => {
                  void respondMessageRequest(conversationId, 'accept').then(() => {
                    void loadConversationAndMessages(true);
                    showToast('Mesaj isteği kabul edildi.');
                  });
                }}
              >
                Kabul et
              </button>
              <button
                type="button"
                className="reka-pill-btn"
                onClick={() => {
                  void respondMessageRequest(conversationId, 'spam').then(() => {
                    navigate('/messages');
                  });
                }}
              >
                Spam
              </button>
              <button
                type="button"
                className="reka-pill-btn reka-pill-btn--danger"
                onClick={() => {
                  void respondMessageRequest(conversationId, 'decline').then(() => {
                    navigate('/messages');
                  });
                }}
              >
                Sil
              </button>
              {other && (
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--danger"
                  onClick={() => {
                    void blockChatUser(user.id, other.user_id).then(() => navigate('/messages'));
                  }}
                >
                  Engelle
                </button>
              )}
            </div>
          </div>
        )}

        {isPendingOutgoingRequest && (
          <div className="reka-request-banner">
            <p>
              Mesaj isteğin karşı tarafın onayını bekliyor. Kabul edilene kadar en fazla 1 metin
              mesajı gönderebilirsin; fotoğraf, video, ses kaydı ve arama kilitlidir.
            </p>
          </div>
        )}

        {toast && (
          <div className="reka-chat-toast" role="status">
            {toast}
          </div>
        )}

        {/* Mesaj Akışı + Arka Plan Senkronlu Şarkı Sözleri Katmanı */}
        <div className="reka-chat-stage">
          {chatLyricsEnabled && activeLyricsSource && (
            <ChatLyricsBackdrop
              enabled={chatLyricsEnabled}
              track={activeLyricsSource.track}
              positionMs={activeLyricsSource.positionMs}
              durationMs={activeLyricsSource.durationMs}
              isPlaying={activeLyricsSource.isPlaying}
              isDarkSurface={lyricsDarkSurface}
              accentColor={activeThemeSurface.accent || theme.accent}
              getLivePositionMs={getActiveLyricsLivePositionMs}
            />
          )}

          <div
            ref={listRef}
            className="reka-chat-scroll"
            onScroll={handleScroll}
          >
          {loading ? (
            <div className="reka-empty-muted">Sohbet yükleniyor...</div>
          ) : error ? (
            <div className="reka-inline-banner reka-inline-banner--error">{error}</div>
          ) : (
            <>
              {hasMore && (
                <div className="reka-load-older-wrap">
                  <button
                    type="button"
                    className="reka-pill-btn"
                    disabled={loadingOlder}
                    onClick={() => void handleLoadOlder()}
                  >
                    {loadingOlder ? 'Yükleniyor...' : 'Daha eski mesajları yükle'}
                  </button>
                </div>
              )}

              {!hasMore && !isGroup && other && (
                <div className="reka-chat-profile-hero">
                  <RekaAvatar
                    src={other.profile.resolvedAvatarUrl}
                    displayName={displayName}
                    username={other.profile.username}
                    size={78}
                  />
                  <h3>{displayName}</h3>
                  <span className="reka-chat-profile-hero-handle">
                    {other.profile.username}
                  </span>
                  <button
                    type="button"
                    className="reka-chat-profile-hero-btn"
                    onClick={() => navigate(`/u/${other.profile.username}`)}
                  >
                    Profili Gör
                  </button>
                </div>
              )}

              {messages.length === 0 && isGroup && (
                <div className="reka-chat-start-card">
                  <RekaAvatar
                    src={conversation?.groupAvatarUrl}
                    displayName={displayName}
                    username="grup"
                    size={68}
                  />
                  <h3>{displayName}</h3>
                  {conversation?.groupBio && (
                    <p style={{ margin: '2px 0 4px', opacity: 0.85 }}>{conversation.groupBio}</p>
                  )}
                  <p>Grup sohbeti başladı. İlk mesajı gönder!</p>
                </div>
              )}

              {messages.map((msg, idx) => {
                const prev = messages[idx - 1];
                const next = messages[idx + 1];
                const isOwn = msg.sender_id === user.id;
                const isSystem = msg.message_type === 'system';

                const showDateSep =
                  !prev ||
                  new Date(prev.created_at).toDateString() !==
                    new Date(msg.created_at).toDateString();

                const samePrev =
                  !isSystem &&
                  Boolean(prev) &&
                  prev.message_type !== 'system' &&
                  prev.sender_id === msg.sender_id &&
                  !showDateSep &&
                  new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() <
                    3 * 60 * 1000;

                const sameNext =
                  !isSystem &&
                  Boolean(next) &&
                  next.message_type !== 'system' &&
                  next.sender_id === msg.sender_id &&
                  new Date(next.created_at).getTime() - new Date(msg.created_at).getTime() <
                    3 * 60 * 1000;

                if (isSystem) {
                  const isThemeSongSys = Boolean(
                    msg.metadata && 'theme_song_change' in msg.metadata
                  );
                  const sysRemoved =
                    isThemeSongSys && msg.metadata?.theme_song_change === null;
                  return (
                    <div key={msg.id} id={`chat-msg-${msg.id}`}>
                      {showDateSep && (
                        <div className="reka-date-pill">{formatDateSeparator(msg.created_at)}</div>
                      )}
                      {isThemeSongSys ? (
                        <div className="reka-system-msg-pill reka-system-msg-pill--interactive">
                          <span>
                            {isOwn
                              ? sysRemoved
                                ? 'Tema şarkısını kaldırdın.'
                                : 'Tema şarkısını değiştirdin.'
                              : sysRemoved
                                ? `${msg.sender?.display_name || 'Bir üye'} tema şarkısını kaldırdı.`
                                : `${msg.sender?.display_name || 'Bir üye'} tema şarkısını değiştirdi.`}
                          </span>{' '}
                          <button
                            type="button"
                            className="reka-system-msg-action"
                            onClick={() => setThemeSongPickerOpen(true)}
                          >
                            Gör
                          </button>
                        </div>
                      ) : (
                        <div className="reka-system-msg-pill">{msg.body}</div>
                      )}
                    </div>
                  );
                }

                const repliedMsg = msg.reply_to_message_id
                  ? msgById.get(msg.reply_to_message_id)
                  : null;

                // Tepkileri grupla
                const reactionCounts = new Map<string, number>();
                for (const r of msg.reactions) {
                  reactionCounts.set(r.emoji, (reactionCounts.get(r.emoji) || 0) + 1);
                }

                const otherSeenReceipt = msg.receipts.find(
                  (r) => r.user_id !== user.id && Boolean(r.read_at)
                );
                const voicePlayedByOther = msg.receipts.some(
                  (r) => r.user_id !== user.id && Boolean(r.played_at)
                );
                const msgEffect = !msg.unsent_at
                  ? getMessageEffect(msg.metadata?.message_effect)
                  : null;
                const isEffectWrapped = Boolean(
                  msgEffect?.revealMode && !revealedEffectMsgIds[msg.id]
                );

                return (
                  <div key={msg.id} id={`chat-msg-${msg.id}`}>
                    {showDateSep && (
                      <div className="reka-date-pill">{formatDateSeparator(msg.created_at)}</div>
                    )}

                    <div
                      className={`reka-msg-row ${isOwn ? 'reka-msg-row--own' : 'reka-msg-row--in'} ${
                        samePrev ? 'reka-msg-row--tight' : ''
                      } ${highlightedMsgId === msg.id ? 'reka-msg-row--highlight' : ''}`}
                    >
                      {/* Gelen mesaj grubunun en altında avatar (DM kenar avatarında foto ön izleme kapalı) */}
                      {!isOwn && (
                        <div className="reka-msg-avatar-col">
                          {!sameNext ? (
                            <RekaAvatar
                              src={msg.sender?.resolvedAvatarUrl}
                              displayName={msg.sender?.display_name || 'Kullanıcı'}
                              username={msg.sender?.username || 'reka'}
                              size={28}
                              disablePhotoPreview
                            />
                          ) : (
                            <span className="reka-msg-avatar-spacer" />
                          )}
                        </div>
                      )}

                      <div className="reka-msg-stack">
                        {isGroup && !isOwn && !samePrev && (
                          <span className="reka-group-sender-label">
                            {memberNameById(msg.sender_id)}
                          </span>
                        )}

                        <div className="reka-swipe-bubble-wrap">
                          {swipeDrag?.msgId === msg.id && swipeDrag.offset > 14 && (
                            <span
                              className={`reka-swipe-reply-badge ${
                                swipeDrag.offset >= 44 ? 'reka-swipe-reply-badge--ready' : ''
                              }`}
                              style={{ opacity: Math.min(1, swipeDrag.offset / 44) }}
                              aria-hidden="true"
                            >
                              <Reply size={16} />
                            </span>
                          )}
                        <div
                          className={`reka-bubble ${isOwn ? 'reka-bubble--own' : 'reka-bubble--in'} ${
                            samePrev ? 'reka-bubble--merge-top' : ''
                          } ${sameNext ? 'reka-bubble--merge-bottom' : ''} ${
                            msg.unsent_at ? 'reka-bubble--unsent' : ''
                          } ${
                            msg.message_type === 'sticker' ||
                            msg.message_type === 'cutout' ||
                            msg.message_type === 'reka_content' ||
                            Boolean(msg.metadata?.mention_card) ||
                            Boolean(msg.metadata?.video_note) ||
                            (!msg.body?.trim() &&
                              !repliedMsg &&
                              (msg.message_type === 'gif' ||
                                ((msg.message_type === 'image' ||
                                  msg.message_type === 'video' ||
                                  msg.message_type === 'media_group') &&
                                  !msg.metadata?.view_once)))
                              ? 'reka-bubble--frameless'
                              : ''
                          } ${
                            msgEffect
                              ? `reka-bubble--effect reka-msg-effect--${msgEffect.anim} ${
                                  msgEffect.fontStyle
                                    ? `reka-msg-effect-font--${msgEffect.fontStyle}`
                                    : ''
                                } ${
                                  isEffectWrapped && msgEffect.revealMode
                                    ? `reka-bubble--effect-wrapped reka-msg-effect-reveal--${msgEffect.revealMode}`
                                    : ''
                                }`
                              : ''
                          }`}
                          style={{
                            ...(msgEffect ? getMessageEffectInlineStyle(msgEffect) : undefined),
                            ...(swipeDrag?.msgId === msg.id
                              ? {
                                  transform: `translateX(${swipeDrag.offset}px)`,
                                  transition: 'none',
                                }
                              : {
                                  transform: 'translateX(0px)',
                                  transition: 'transform 0.18s ease',
                                }),
                          }}
                          onPointerDown={(e) => handleBubblePointerDown(msg, e)}
                          onPointerMove={(e) => handleBubblePointerMove(msg, e)}
                          onPointerUp={() => handleBubblePointerEnd(msg)}
                          onPointerCancel={() => handleBubblePointerEnd()}
                          onTouchStart={(e) => handleBubbleTouchStart(msg, e)}
                          onTouchMove={(e) => handleBubbleTouchMove(msg, e)}
                          onTouchEnd={() => handleBubbleTouchEnd(msg)}
                          onTouchCancel={() => handleBubbleTouchEnd(msg)}
                          onClick={() => handleBubbleTap(msg)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (!msg.unsent_at) {
                              try {
                                window.getSelection?.()?.removeAllRanges();
                              } catch {
                                // ignore
                              }
                              setEditingReactionSlot(null);
                              setActionMsg(msg);
                            }
                          }}
                        >
                          {msg.unsent_at ? (
                            <span className="reka-unsent-label">Bu mesaj geri alındı</span>
                          ) : (
                            <>
                              {msg.is_forwarded && (
                                <span className="reka-forwarded-tag">
                                  <Forward size={11} /> İletildi
                                </span>
                              )}

                              {msg.message_type === 'note_reply' &&
                                typeof msg.metadata.note_body === 'string' && (
                                  <div className="reka-reply-quote">
                                    <strong>Not yanıtı</strong>
                                    <span>“{msg.metadata.note_body}”</span>
                                  </div>
                                )}

                              {repliedMsg && (
                                <button
                                  type="button"
                                  className="reka-reply-quote"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    jumpToMessage(repliedMsg.id);
                                  }}
                                >
                                  <strong>{memberNameById(repliedMsg.sender_id)}</strong>
                                  <span>
                                    {repliedMsg.unsent_at
                                      ? 'Bu mesaj geri alındı'
                                      : stripCreatorTextStyle(repliedMsg.body) || `[${repliedMsg.message_type}]`}
                                  </span>
                                </button>
                              )}

                              {/* Yuvarlak Görüntülü Not (maks. 30 sn) */}
                              {msg.message_type === 'video' &&
                                Boolean(msg.metadata?.video_note) &&
                                msg.attachments[0] && (
                                  <VideoNoteBubble
                                    src={msg.attachments[0].signedUrl}
                                    durationMs={
                                      msg.attachments[0].duration_ms ??
                                      Number(msg.metadata.duration_ms || 0)
                                    }
                                    isOwn={isOwn}
                                  />
                                )}

                              {/* Tek Gösterimlik Fotoğraf */}
                              {(msg.message_type === 'image' ||
                                msg.message_type === 'video' ||
                                msg.message_type === 'media_group') &&
                                Boolean(msg.metadata?.view_once) &&
                                msg.attachments.length > 0 && (() => {
                                  const openedByMe =
                                    openedViewOnceIds.includes(msg.id) ||
                                    msg.receipts.some(
                                      (r) => r.user_id === user.id && Boolean(r.played_at)
                                    );
                                  const openedByOther = msg.receipts.some(
                                    (r) => r.user_id !== user.id && Boolean(r.played_at)
                                  );
                                  const isOpenedState = isOwn ? openedByOther : openedByMe;
                                  return (
                                    <button
                                      type="button"
                                      className={`reka-view-once-card ${
                                        isOpenedState ? 'reka-view-once-card--opened' : ''
                                      }`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenViewOncePhoto(msg);
                                      }}
                                    >
                                      <span className="reka-view-once-badge">1</span>
                                      <div className="reka-view-once-copy">
                                        <strong>
                                          {isOpenedState ? 'Açıldı' : 'Fotoğraf'}
                                        </strong>
                                        <span>
                                          {isOwn
                                            ? isOpenedState
                                              ? 'Tek gösterimlik fotoğraf açıldı'
                                              : 'Tek gösterimlik gönderildi'
                                            : isOpenedState
                                              ? 'Tekrar görüntülenemez'
                                              : 'Görüntülemek için dokun'}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })()}

                              {/* Normal Medya (Fotoğraf / Video / Çoklu) */}
                              {(msg.message_type === 'image' ||
                                msg.message_type === 'video' ||
                                msg.message_type === 'media_group') &&
                                !msg.metadata?.video_note &&
                                !msg.metadata?.view_once &&
                                msg.attachments.length > 0 && (
                                  <div
                                    className={`reka-bubble-media-grid ${
                                      msg.attachments.length > 1 ? 'reka-bubble-media-grid--multi' : ''
                                    }`}
                                  >
                                    {msg.attachments.map((att) => {
                                      const globalIdx = allMediaAttachments.findIndex(
                                        (x) => x.id === att.id
                                      );
                                      return (
                                        <button
                                          key={att.id}
                                          type="button"
                                          className="reka-bubble-media-item"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setLightboxState({
                                              items: allMediaAttachments,
                                              index: Math.max(0, globalIdx),
                                            });
                                          }}
                                        >
                                          {att.media_type === 'video' ? (
                                            <video
                                              src={att.signedUrl || undefined}
                                              playsInline
                                              muted
                                            />
                                          ) : (
                                            <img
                                              src={att.signedUrl || undefined}
                                              alt="Sohbet medyası"
                                              loading="lazy"
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                              {/* Sesli mesaj */}
                              {msg.message_type === 'voice' && msg.attachments[0] && (
                                <VoiceMessageBubble
                                  attachment={msg.attachments[0]}
                                  isOwn={isOwn}
                                  isPlayed={voicePlayedByOther}
                                  onPlayed={() => {
                                    void markVoicePlayed(msg.id);
                                  }}
                                  transcript={
                                    voiceTranscripts[msg.id]?.text !== undefined
                                      ? voiceTranscripts[msg.id]?.text
                                      : typeof msg.metadata?.transcript === 'string'
                                        ? msg.metadata.transcript
                                        : null
                                  }
                                  transcriptExpanded={Boolean(voiceTranscripts[msg.id]?.expanded)}
                                  transcriptLoading={Boolean(voiceTranscripts[msg.id]?.loading)}
                                  transcriptStatus={voiceTranscripts[msg.id]?.status || null}
                                  transcriptError={voiceTranscripts[msg.id]?.error || null}
                                  onToggleTranscript={() => handleToggleVoiceTranscript(msg)}
                                  onRetryTranscript={() => void runVoiceTranscription(msg, true)}
                                />
                              )}

                              {/* GIF */}
                              {msg.message_type === 'gif' &&
                                typeof msg.metadata.gif_url === 'string' && (
                                  <img
                                    src={msg.metadata.gif_url}
                                    alt={(msg.metadata.title as string) || 'GIF'}
                                    className="reka-gif-bubble-img"
                                    loading="lazy"
                                  />
                                )}

                              {/* Çevrimdışı Reka Çıkartma */}
                              {msg.message_type === 'sticker' && (
                                <div
                                  className="reka-sticker-bubble"
                                  style={{ background: (msg.metadata.bg as string) || '#D9F1F7' }}
                                >
                                  <span className="reka-sticker-bubble-emoji">
                                    {(msg.metadata.emoji as string) || '✨'}
                                  </span>
                                  <strong>{msg.body}</strong>
                                </div>
                              )}

                              {/* Kesim (Şeffaf PNG) */}
                              {msg.message_type === 'cutout' && (
                                <img
                                  src={
                                    msg.attachments[0]?.signedUrl ||
                                    (msg.metadata.signed_url as string) ||
                                    undefined
                                  }
                                  alt={msg.body || 'Kesim'}
                                  className="reka-cutout-bubble-img"
                                />
                              )}

                              {/* Müzik / Çalma Listesi Kartı */}
                              {msg.message_type === 'music' &&
                                (msg.metadata.playlist_card ? (
                                  <div className="reka-sl-chat-playlist-card">
                                    <div className="reka-sl-chat-playlist-top">
                                      {typeof msg.metadata.coverUrl === 'string' && msg.metadata.coverUrl ? (
                                        <img
                                          src={msg.metadata.coverUrl}
                                          alt={String(msg.metadata.title || 'Çalma Listesi')}
                                          className="reka-sl-chat-pl-cover"
                                        />
                                      ) : (
                                        <div className="reka-sl-chat-pl-cover reka-music-cover--fallback">
                                          <ListMusic size={22} />
                                        </div>
                                      )}
                                      <div className="reka-sl-chat-pl-meta">
                                        <span className="reka-sl-chat-pl-kicker">Çalma Listesi</span>
                                        <strong>{(msg.metadata.title as string) || 'Çalma Listesi'}</strong>
                                        <span>
                                          @{String(msg.metadata.ownerUsername || 'reka')} ·{' '}
                                          {Number(msg.metadata.trackCount || 0)} şarkı
                                        </span>
                                      </div>
                                    </div>
                                    <div className="reka-sl-chat-pl-actions">
                                      <button
                                        type="button"
                                        className="reka-sl-chat-card-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const plId = String(msg.metadata.playlistId || '');
                                          const fallbackTracks = Array.isArray(msg.metadata.previewTracks)
                                            ? (msg.metadata.previewTracks as MusicTrack[])
                                            : [];
                                          void fetchMusicPlaylistById(plId)
                                            .then((loaded) => {
                                              if (loaded) {
                                                setOpenedSharedPlaylist(loaded);
                                              } else {
                                                setOpenedSharedPlaylist({
                                                  id: plId || msg.id,
                                                  owner_id: msg.sender_id,
                                                  owner_username: String(msg.metadata.ownerUsername || 'reka'),
                                                  owner_display_name: String(
                                                    msg.metadata.ownerDisplayName || 'Reka'
                                                  ),
                                                  title: String(msg.metadata.title || 'Çalma Listesi'),
                                                  description: String(msg.metadata.description || ''),
                                                  cover_url: (msg.metadata.coverUrl as string) || null,
                                                  is_public: true,
                                                  created_at: msg.created_at,
                                                  updated_at: msg.created_at,
                                                  track_count: fallbackTracks.length,
                                                  items: fallbackTracks.map((tr, idx) => ({
                                                    id: `${msg.id}-${idx}`,
                                                    playlist_id: plId || msg.id,
                                                    position: idx,
                                                    track_id: tr.id,
                                                    provider: tr.provider,
                                                    track: tr,
                                                    added_by: msg.sender_id,
                                                    created_at: msg.created_at,
                                                  })),
                                                });
                                              }
                                            });
                                        }}
                                      >
                                        Aç
                                      </button>
                                      {creatorChatStylesEnabled && (
              <button
                type="button"
                className="reka-plus-item"
                onClick={() => {
                  setPlusMenuOpen(false);
                  setChatStyleModalOpen(true);
                }}
              >
                <Type size={20} />
                <span>Yazı Stili</span>
              </button>
            )}
            {!isGroup && other && (
                                        <button
                                          type="button"
                                          className="reka-sl-chat-card-btn reka-sl-chat-card-btn--primary"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const plId = String(msg.metadata.playlistId || '');
                                            const fallbackTracks = Array.isArray(msg.metadata.previewTracks)
                                              ? (msg.metadata.previewTracks as MusicTrack[])
                                              : [];
                                            void fetchMusicPlaylistById(plId)
                                              .then((loaded) => {
                                                const pl: MusicPlaylist = loaded || {
                                                  id: plId || msg.id,
                                                  owner_id: msg.sender_id,
                                                  owner_username: String(msg.metadata.ownerUsername || 'reka'),
                                                  title: String(msg.metadata.title || 'Çalma Listesi'),
                                                  description: String(msg.metadata.description || ''),
                                                  cover_url: (msg.metadata.coverUrl as string) || null,
                                                  is_public: true,
                                                  created_at: msg.created_at,
                                                  updated_at: msg.created_at,
                                                  track_count: fallbackTracks.length,
                                                  items: fallbackTracks.map((tr, idx) => ({
                                                    id: `${msg.id}-${idx}`,
                                                    playlist_id: plId || msg.id,
                                                    position: idx,
                                                    track_id: tr.id,
                                                    provider: tr.provider,
                                                    track: tr,
                                                    added_by: msg.sender_id,
                                                    created_at: msg.created_at,
                                                  })),
                                                };
                                                return startSharedPlaylist({
                                                  conversationId,
                                                  peer: {
                                                    id: other.user_id,
                                                    username: other.profile.username,
                                                    display_name: other.nickname || other.profile.display_name,
                                                    avatar_url: other.profile.resolvedAvatarUrl ?? null,
                                                  },
                                                  sourceMode: 'chat',
                                                  playlist: pl,
                                                  chatThemeId: activeThemeId,
                                                });
                                              })
                                              .catch((err) =>
                                                showToast(
                                                  err instanceof Error ? err.message : 'Başlatılamadı.'
                                                )
                                              );
                                          }}
                                        >
                                          <Play size={12} fill="currentColor" />
                                          <span>Beraber Dinle</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="reka-music-bubble-stack">
                                    <div className="reka-music-bubble">
                                      {typeof msg.metadata.coverUrl === 'string' ? (
                                        <img
                                          src={msg.metadata.coverUrl}
                                          alt={msg.body}
                                          className="reka-music-cover"
                                        />
                                      ) : (
                                        <div className="reka-music-cover reka-music-cover--fallback">
                                          <Music size={18} />
                                        </div>
                                      )}
                                      <div className="reka-music-info">
                                        <strong>{(msg.metadata.title as string) || msg.body}</strong>
                                        <span>{(msg.metadata.artist as string) || ''}</span>
                                        {typeof msg.metadata.durationMs === 'number' &&
                                        msg.metadata.durationMs > 0 ? (
                                          <small className="reka-music-nopreview">
                                            {formatMusicTimeMs(msg.metadata.durationMs)}
                                            {msg.metadata.isFullLength ? ' · Tam Parça' : ''}
                                          </small>
                                        ) : !msg.metadata.previewUrl && !msg.metadata.streamUrl ? (
                                          <small className="reka-music-nopreview">
                                            Yalnızca bağlantı kartı
                                          </small>
                                        ) : null}
                                      </div>
                                      {typeof msg.metadata.previewUrl === 'string' &&
                                      msg.metadata.previewUrl ? (
                                        <button
                                          type="button"
                                          className="reka-voice-play-btn"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            toggleMusicMsgPreview(
                                              msg.id,
                                              msg.metadata.previewUrl as string
                                            );
                                          }}
                                          aria-label="Şarkıyı dinle"
                                        >
                                          {playingMusicMsgId === msg.id ? (
                                            <Pause size={16} />
                                          ) : (
                                            <Play size={16} />
                                          )}
                                        </button>
                                      ) : typeof msg.metadata.externalUrl === 'string' ? (
                                        <a
                                          href={msg.metadata.externalUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="reka-msg-icon-btn"
                                          onClick={(e) => e.stopPropagation()}
                                          aria-label="Bağlantıyı aç"
                                        >
                                          <ExternalLink size={16} />
                                        </a>
                                      ) : null}
                                    </div>
                                    {!isGroup &&
                                      other &&
                                      (typeof msg.metadata.streamUrl === 'string' ||
                                        typeof msg.metadata.previewUrl === 'string') && (
                                        <button
                                          type="button"
                                          className="reka-sl-chat-card-btn reka-sl-chat-card-btn--primary reka-sl-chat-card-btn--full"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const rawShared = msg.metadata.shared_listening_track as
                                              | MusicTrack
                                              | undefined;
                                            const trackObj: MusicTrack = rawShared || {
                                              id: String(msg.metadata.trackId || msg.id),
                                              provider:
                                                msg.metadata.streamUrl && msg.metadata.isFullLength
                                                  ? 'audius'
                                                  : 'catalog_preview',
                                              title: String(msg.metadata.title || msg.body),
                                              artist: String(msg.metadata.artist || ''),
                                              album: (msg.metadata.album as string) || null,
                                              coverUrl: (msg.metadata.coverUrl as string) || null,
                                              durationMs: Number(msg.metadata.durationMs || 30_000),
                                              streamUrl: (msg.metadata.streamUrl as string) || null,
                                              previewUrl: (msg.metadata.previewUrl as string) || null,
                                              isFullLength: Boolean(
                                                msg.metadata.isFullLength && msg.metadata.streamUrl
                                              ),
                                              externalUrl: (msg.metadata.externalUrl as string) || null,
                                            };
                                            void startSharedTrack({
                                              conversationId,
                                              peer: {
                                                id: other.user_id,
                                                username: other.profile.username,
                                                display_name: other.nickname || other.profile.display_name,
                                                avatar_url: other.profile.resolvedAvatarUrl ?? null,
                                              },
                                              sourceMode: 'chat',
                                              track: trackObj,
                                              chatThemeId: activeThemeId,
                                            }).catch((err) =>
                                              showToast(
                                                err instanceof Error ? err.message : 'Başlatılamadı.'
                                              )
                                            );
                                          }}
                                        >
                                          <Play size={12} fill="currentColor" />
                                          <span>Beraber Dinle</span>
                                        </button>
                                      )}
                                  </div>
                                ))}

                              {/* Etiketlenme Üst Başlığı (Referans Görsel 1: "Notunda @... bahsettin" / "Gönderisinde seni etiketledi") */}
                              {Boolean(msg.metadata?.mention_card) && (() => {
                                const mc = msg.metadata.mention_card as {
                                  sourceType?: string;
                                  previewText?: string;
                                  musicLabel?: string | null;
                                  label?: string;
                                  senderUsername?: string;
                                  senderDisplayName?: string;
                                  senderAvatarUrl?: string | null;
                                  targetUsername?: string;
                                };
                                const targetHandle =
                                  mc.targetUsername ||
                                  (!isGroup && other ? other.profile.username : '');
                                const topLabel = isOwn
                                  ? mc.sourceType === 'note'
                                    ? targetHandle
                                      ? `Notunda @${targetHandle}'dan bahsettin`
                                      : 'Notunda bahsettin'
                                    : mc.sourceType === 'reks'
                                      ? targetHandle
                                        ? `Reks'inde @${targetHandle}'ı etiketledin`
                                        : "Reks'inde etiketledin"
                                      : mc.sourceType === 'story'
                                        ? targetHandle
                                          ? `Hikâyende @${targetHandle}'dan bahsettin`
                                          : 'Hikâyende bahsettin'
                                        : mc.sourceType === 'comment'
                                          ? targetHandle
                                            ? `Yorumda @${targetHandle}'dan bahsettin`
                                            : 'Yorumda bahsettin'
                                          : targetHandle
                                            ? `Gönderinde @${targetHandle}'ı etiketledin`
                                            : 'Gönderinde etiketledin'
                                  : mc.label ||
                                    (mc.sourceType === 'note'
                                      ? 'Notunda senden bahsetti'
                                      : mc.sourceType === 'reks'
                                        ? "Reks'inde senden bahsetti"
                                        : mc.sourceType === 'story'
                                          ? 'Hikâyesinde senden bahsetti'
                                          : mc.sourceType === 'comment'
                                            ? 'Bir yorumda senden bahsetti'
                                            : 'Gönderisinde seni etiketledi');

                                const senderProf =
                                  msg.sender ||
                                  conversation?.members.find((m) => m.user_id === msg.sender_id)
                                    ?.profile;
                                const noteAuthorUsername =
                                  mc.senderUsername ||
                                  senderProf?.username ||
                                  (isOwn ? profile?.username : '') ||
                                  'reka';
                                const noteAuthorAvatar =
                                  mc.senderAvatarUrl ||
                                  senderProf?.resolvedAvatarUrl ||
                                  (isOwn ? resolveAvatarUrl(profile) : null);

                                return (
                                  <div
                                    className={`reka-dm-mention-wrap ${
                                      isOwn ? 'reka-dm-mention-wrap--own' : ''
                                    }`}
                                  >
                                    <span className="reka-dm-mention-caption">{topLabel}</span>

                                    {/* Not Etiketi Kartı (Referans Görsel 1 alt: Solda yuvarlak avatar + sağda kullanıcı adı ve not metni) */}
                                    {mc.sourceType === 'note' && (
                                      <button
                                        type="button"
                                        className="reka-dm-note-card"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleOpenMentionOrSharedContent(msg);
                                        }}
                                      >
                                        <RekaAvatar
                                          src={noteAuthorAvatar}
                                          displayName={
                                            mc.senderDisplayName ||
                                            senderProf?.display_name ||
                                            noteAuthorUsername
                                          }
                                          username={noteAuthorUsername}
                                          size={42}
                                          disablePhotoPreview
                                        />
                                        <div className="reka-dm-note-card-body">
                                          <strong className="reka-dm-note-card-user">
                                            {noteAuthorUsername}
                                          </strong>
                                          {mc.previewText && (
                                            <span className="reka-dm-note-card-text">
                                              {mc.previewText}
                                            </span>
                                          )}
                                          {mc.musicLabel && (
                                            <span className="reka-dm-note-card-music">
                                              <Music size={11} aria-hidden="true" />
                                              <span>{mc.musicLabel}</span>
                                            </span>
                                          )}
                                        </div>
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Paylaşılan Reka İçeriği (Gönderi · Reks · Hikâye · Profil) */}
                              {msg.message_type === 'reka_content' &&
                                msg.shared_content_type &&
                                msg.shared_content_id && (
                                  <RekaContentCard
                                    type={msg.shared_content_type}
                                    contentId={msg.shared_content_id}
                                    viewerId={user.id}
                                    fallbackTitle={msg.body}
                                    isOwn={isOwn}
                                    onOpenContent={(res) =>
                                      void handleOpenMentionOrSharedContent(msg, res)
                                    }
                                    onForwardContent={(res) => setForwardContentTarget(res)}
                                  />
                                )}

                              {/* Yorum Etiketi Alıntısı + Hikâye "Sen de ekle" Aksiyonu */}
                              {Boolean(msg.metadata?.mention_card) && (() => {
                                const mc = msg.metadata.mention_card as {
                                  sourceType?: string;
                                  previewText?: string;
                                };
                                const canAddTaggedStory =
                                  mc.sourceType === 'story' &&
                                  Boolean(msg.shared_content_id) &&
                                  msg.sender_id !== user.id;
                                const showCommentQuote =
                                  mc.sourceType === 'comment' && Boolean(mc.previewText);
                                if (!canAddTaggedStory && !showCommentQuote) return null;

                                return (
                                  <div className="reka-mention-dm-stack">
                                    {showCommentQuote && (
                                      <button
                                        type="button"
                                        className="reka-dm-comment-quote-pill"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleOpenMentionOrSharedContent(msg);
                                        }}
                                      >
                                        <span>“{mc.previewText}”</span>
                                      </button>
                                    )}
                                    {canAddTaggedStory && msg.shared_content_id && (
                                      <button
                                        type="button"
                                        className="reka-mention-repost-btn"
                                        disabled={repostingStoryId === msg.shared_content_id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleAddTaggedStoryToMyStory(
                                            msg.shared_content_id as string
                                          );
                                        }}
                                      >
                                        <Plus size={14} aria-hidden="true" />
                                        <span>
                                          {repostingStoryId === msg.shared_content_id
                                            ? 'Hazırlanıyor...'
                                            : 'Sen de ekle'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Eski konum mesajı fallback */}
                              {(msg.message_type === 'location' ||
                                msg.message_type === 'live_location') && (
                                <span className="reka-unsent-label">
                                  {msg.body || 'Konum paylaşımı kaldırıldı'}
                                </span>
                              )}

                              {/* Arama Özeti */}
                              {msg.message_type === 'call' && (
                                <div className="reka-call-msg-row">
                                  {msg.metadata.call_type === 'video' ? (
                                    <Video size={16} />
                                  ) : (
                                    <Phone size={16} />
                                  )}
                                  <span>{msg.body}</span>
                                </div>
                              )}

                              {/* 3D Bilardo Davet & Maç Sonucu Kartı */}
                              {Boolean(msg.metadata?.reka_game_card) && (() => {
                                const gc = msg.metadata.reka_game_card as {
                                  kind?: string;
                                  matchId?: string;
                                  inviterId?: string;
                                  inviterName?: string;
                                  winnerName?: string;
                                  player1Name?: string;
                                  player2Name?: string;
                                  player1Score?: number;
                                  player2Score?: number;
                                  winReasonLabel?: string;
                                };
                                if (gc.kind === 'billiards_invite' && gc.matchId) {
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-dm-game-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">8</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>3D Bilardo (1v1)</strong>
                                          <span>
                                            {amInvited
                                              ? 'Seni canlı 8-Top maçına davet etti'
                                              : '1v1 bilardo daveti gönderildi'}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const mid = gc.matchId!;
                                          if (amInvited) {
                                            void supabaseBilliardsTransport
                                              .respondInvite(mid, 'accept')
                                              .then(() => navigate(`/games/billiards/${mid}`))
                                              .catch(() => navigate(`/games/billiards/${mid}`));
                                          } else {
                                            navigate(`/games/billiards/${mid}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Oyuna Gir' : 'Maç Odasını Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'billiards_result') {
                                  return (
                                    <div className="reka-dm-game-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">8</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            Maç Sonucu · {gc.player1Score ?? 0} - {gc.player2Score ?? 0}
                                          </strong>
                                          <span>
                                            Kazanan: {gc.winnerName || 'Oyuncu'}
                                            {gc.winReasonLabel ? ` · ${gc.winReasonLabel}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigate('/games');
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>Oyun Merkezini Aç</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'chess_invite' && gc.matchId) {
                                  const amInvited = gc.inviterId !== user.id;
                                  const tcLbl =
                                    typeof (gc as { timeControlLabel?: string }).timeControlLabel === 'string'
                                      ? (gc as { timeControlLabel?: string }).timeControlLabel
                                      : '5 dk';
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">♟</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>3D Satranç (1v1 · {tcLbl})</strong>
                                          <span>
                                            {amInvited
                                              ? 'Seni canlı 3D satranç maçına davet etti'
                                              : '1v1 satranç daveti gönderildi'}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const mid = gc.matchId!;
                                          if (amInvited) {
                                            void respondChessInvite(mid, 'accept')
                                              .then(() => navigate(`/games/chess/${mid}`))
                                              .catch(() => navigate(`/games/chess/${mid}`));
                                          } else {
                                            navigate(`/games/chess/${mid}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Oyuna Gir' : 'Maç Odasını Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'chess_result') {
                                  const cMeta = gc as {
                                    winnerName?: string;
                                    endReasonLabel?: string;
                                    moveCount?: number;
                                    matchId?: string;
                                  };
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">♟</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            Satranç Sonucu · {cMeta.winnerName || 'Tamamlandı'}
                                          </strong>
                                          <span>
                                            {cMeta.endReasonLabel || 'Maç bitti'}
                                            {cMeta.moveCount ? ` · ${cMeta.moveCount} hamle` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigate(
                                            cMeta.matchId ? `/games/chess/${cMeta.matchId}` : '/games'
                                          );
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>Tekrar İzle / Oyun Merkezi</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'backgammon_invite' && gc.matchId) {
                                  const amInvited = gc.inviterId !== user.id;
                                  const bgMeta = gc as { roomCode?: string };
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">🎲</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            Çevrim İçi Tavla (1v1
                                            {bgMeta.roomCode ? ` · #${bgMeta.roomCode}` : ''})
                                          </strong>
                                          <span>
                                            {amInvited
                                              ? 'Seni canlı Tavla odasına davet etti'
                                              : '1v1 tavla daveti gönderildi'}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const mid = gc.matchId!;
                                          if (amInvited) {
                                            void respondBackgammonInvite(mid, 'accept')
                                              .then(() => navigate(`/games/backgammon/${mid}`))
                                              .catch(() =>
                                                navigate(
                                                  bgMeta.roomCode
                                                    ? `/games/backgammon/join/${bgMeta.roomCode}`
                                                    : `/games/backgammon/${mid}`
                                                )
                                              );
                                          } else {
                                            navigate(`/games/backgammon/${mid}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Odaya Gir' : 'Tavla Odasını Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'backgammon_result') {
                                  const bgRes = gc as {
                                    winnerName?: string;
                                    winLabel?: string;
                                    pointsAwarded?: number;
                                    player1Score?: number;
                                    player2Score?: number;
                                  };
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">🎲</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            Tavla Sonucu · {bgRes.winnerName || 'Tamamlandı'} (+
                                            {bgRes.pointsAwarded ?? 1}p)
                                          </strong>
                                          <span>
                                            {bgRes.winLabel || 'Maç bitti'} · Seri{' '}
                                            {bgRes.player1Score ?? 0}-{bgRes.player2Score ?? 0}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigate('/games');
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>Oyun Merkezini Aç</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'uno_invite') {
                                  const uMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    targetScore?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">🃏</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            Klasik UNO
                                            {uMeta.roomCode ? ` · #${uMeta.roomCode}` : ''}
                                          </strong>
                                          <span>
                                            {amInvited
                                              ? `Seni UNO masasına davet etti (${
                                                  uMeta.targetScore === 0 ? 'Tek Tur' : '500 Puan'
                                                })`
                                              : 'UNO oda daveti gönderildi'}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (uMeta.roomId) {
                                            if (amInvited) {
                                              void joinUnoRoom({
                                                roomId: uMeta.roomId,
                                                roomCode: uMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/uno/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    uMeta.roomCode
                                                      ? `/games/uno/join/${uMeta.roomCode}`
                                                      : `/games/uno/${uMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/uno/${uMeta.roomId}`);
                                            }
                                          } else if (uMeta.roomCode) {
                                            navigate(`/games/uno/join/${uMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Masaya Katıl' : 'UNO Odasını Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'uno_result') {
                                  const uRes = gc as {
                                    winnerName?: string;
                                    winnerScore?: number;
                                    roundsPlayed?: number;
                                  };
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">🃏</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            UNO Sonucu · {uRes.winnerName || 'Tamamlandı'}
                                          </strong>
                                          <span>
                                            {uRes.winnerScore ?? 0} puan · {uRes.roundsPlayed ?? 1}{' '}
                                            tur
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigate('/games');
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>Oyun Merkezini Aç</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'hangman_invite') {
                                  const hMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    topicName?: string;
                                    totalRounds?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-dm-game-card reka-dm-chess-card">
                                      <div className="reka-dm-game-card-head">
                                        <span className="reka-dm-game-ball">🪢</span>
                                        <div className="reka-dm-game-copy">
                                          <strong>
                                            Adam Asmaca 3D
                                            {hMeta.roomCode ? ` · #${hMeta.roomCode}` : ''}
                                          </strong>
                                          <span>
                                            {amInvited
                                              ? `Seni 3D kelime yarışına davet etti (${hMeta.topicName || 'Rastgele'} · ${hMeta.totalRounds ?? 3} Tur)`
                                              : 'Adam Asmaca 3D daveti gönderildi'}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-dm-game-cta"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (hMeta.roomId) {
                                            if (amInvited) {
                                              void joinHangmanRoom({
                                                roomId: hMeta.roomId,
                                                roomCode: hMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/hangman/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    hMeta.roomCode
                                                      ? `/games/hangman/join/${hMeta.roomCode}`
                                                      : `/games/hangman/${hMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/hangman/${hMeta.roomId}`);
                                            }
                                          } else if (hMeta.roomCode) {
                                            navigate(`/games/hangman/join/${hMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Yarışa Katıl' : 'Odayı Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'vampire_invite') {
                                  const vMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                    mode?: string;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  const modeLabel =
                                    vMeta.mode === 'quick'
                                      ? 'Hızlı Maç'
                                      : vMeta.mode === 'private'
                                        ? 'Özel Oda'
                                        : 'Arkadaş Odası';
                                  return (
                                    <div className="reka-vv-dm-card">
                                      <div className="reka-vv-dm-head">
                                        <span className="reka-vv-hero-emblem" style={{ width: 40, height: 40, fontSize: 20 }}>
                                          🦇
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Vampir Köylü oyununa davet edildin'
                                              : 'Vampir Köylü daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            Oda Sahibi: {vMeta.hostName || `@${vMeta.inviterUsername || 'reka'}`}
                                            {vMeta.roomCode ? ` · #${vMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>👥 {vMeta.playerCount ?? 1}/{vMeta.maxPlayers ?? 12} Oyuncu</span>
                                        <span>🏰 {modeLabel}</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (vMeta.roomId) {
                                            if (amInvited) {
                                              void joinVampireRoom({
                                                roomId: vMeta.roomId,
                                                roomCode: vMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/vampire/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    vMeta.roomCode
                                                      ? `/games/vampire/join/${vMeta.roomCode}`
                                                      : `/games/vampire/${vMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/vampire/${vMeta.roomId}`);
                                            }
                                          } else if (vMeta.roomCode) {
                                            navigate(`/games/vampire/join/${vMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'whoami_invite') {
                                  const wMeta = gc as {
                                    matchId?: string;
                                    roomCode?: string;
                                    boardId?: number;
                                    inviterUsername?: string;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-vv-dm-card" style={{ borderColor: 'rgba(253,230,138,0.45)' }}>
                                      <div className="reka-vv-dm-head">
                                        <span className="reka-wa-hero-emblem" style={{ width: 40, height: 40, fontSize: 19 }}>
                                          ❓
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Ben Kimim? 3D maçına davet edildin'
                                              : 'Ben Kimim? 3D daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            2 Kişilik 3D Tahmin · Tablo #{wMeta.boardId ?? '?'}
                                            {wMeta.roomCode ? ` · #${wMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (wMeta.matchId) {
                                            if (amInvited) {
                                              void respondWhoAmIInvite(wMeta.matchId, 'accept')
                                                .then((m) => navigate(`/games/whoami/${m.id}`))
                                                .catch(() =>
                                                  navigate(`/games/whoami/${wMeta.matchId}`)
                                                );
                                            } else {
                                              navigate(`/games/whoami/${wMeta.matchId}`);
                                            }
                                          } else if (wMeta.roomCode) {
                                            navigate(`/games/whoami/join/${wMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Maça Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'squid_invite') {
                                  const sqMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    capacity?: number;
                                    humanCount?: number;
                                    hostName?: string;
                                    inviterUsername?: string;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(253,164,175,0.85)',
                                        background: 'linear-gradient(145deg, #064e3b, #0c6b58 48%, #e11d64)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 13,
                                            fontWeight: 900,
                                            background: '#111827',
                                            color: '#fda4af',
                                          }}
                                        >
                                          ○△□
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>
                                            {amInvited
                                              ? 'Squid Game Sezon 1 Daveti'
                                              : 'Squid Game Daveti Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#fde68a' }}>
                                            {sqMeta.hostName || `@${sqMeta.inviterUsername || 'reka'}`}
                                            {sqMeta.roomCode ? ` · #${sqMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>○△□ 7 Etap · Yatakhane</span>
                                        <span>👥 Kapasite: {sqMeta.capacity ?? 50}</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        style={{ background: '#ffe14d', color: '#0b1428', fontWeight: 900 }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (sqMeta.roomId) {
                                            if (amInvited) {
                                              void joinSquidRoom({
                                                roomId: sqMeta.roomId,
                                                roomCode: sqMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/squid/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    sqMeta.roomCode
                                                      ? `/games/squid/join/${sqMeta.roomCode}`
                                                      : `/games/squid/${sqMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/squid/${sqMeta.roomId}`);
                                            }
                                          } else if (sqMeta.roomCode) {
                                            navigate(`/games/squid/join/${sqMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Turnuvaya Katıl' : 'Lobiyi Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'basketball_invite') {
                                  const bbMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    mode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(255,225,77,0.85)',
                                        background: 'linear-gradient(145deg, #0d224a, #1d4ed8 48%, #ea580c)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 19,
                                            background: 'linear-gradient(135deg, #ffe14d, #f97316)',
                                            color: '#0d224a',
                                          }}
                                        >
                                          🏀
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>
                                            {amInvited
                                              ? '3D Basketbol Düellosu Daveti'
                                              : 'Basketbol Daveti Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#fde68a' }}>
                                            {bbMeta.hostName || `@${bbMeta.inviterUsername || 'reka'}`}
                                            {bbMeta.roomCode ? ` · #${bbMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>🏀 {bbMeta.mode === 'shootout' ? 'Potaya Atış' : '2v2 Basketbol'}</span>
                                        <span>
                                          👥 {bbMeta.playerCount ?? 1}/{bbMeta.maxPlayers ?? 4} Oyuncu
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        style={{ background: '#ffe14d', color: '#0d224a', fontWeight: 900 }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (bbMeta.roomId) {
                                            if (amInvited) {
                                              void joinBasketballRoom({
                                                roomId: bbMeta.roomId,
                                                roomCode: bbMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/basketball/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    bbMeta.roomCode
                                                      ? `/games/basketball/join/${bbMeta.roomCode}`
                                                      : `/games/basketball/${bbMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/basketball/${bbMeta.roomId}`);
                                            }
                                          } else if (bbMeta.roomCode) {
                                            navigate(`/games/basketball/join/${bbMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Sahaya Katıl' : 'Odayı Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'chaos_invite') {
                                  const chMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    roundCount?: number;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(255,225,77,0.85)',
                                        background:
                                          'linear-gradient(145deg, #1b0b4b, #6d28d9 50%, #db2777)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 19,
                                            background: 'linear-gradient(135deg, #ffe14d, #ff3fa4)',
                                            color: '#1b0b4b',
                                          }}
                                        >
                                          👑
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>
                                            {amInvited
                                              ? 'REKA KAOS PARKURU Daveti'
                                              : 'Kaos Parkuru Daveti Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#fde68a' }}>
                                            {chMeta.hostName || `@${chMeta.inviterUsername || 'reka'}`}
                                            {chMeta.roomCode ? ` · #${chMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>👑 {chMeta.roundCount ?? 3} Tur · 30 Harita</span>
                                        <span>
                                          👥 {chMeta.playerCount ?? 1}/{chMeta.maxPlayers ?? 30} Oyuncu
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        style={{ background: '#ffe14d', color: '#1b0b4b', fontWeight: 900 }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (chMeta.roomId) {
                                            if (amInvited) {
                                              void joinChaosRoom({
                                                roomId: chMeta.roomId,
                                                roomCode: chMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/chaos/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    chMeta.roomCode
                                                      ? `/games/chaos/join/${chMeta.roomCode}`
                                                      : `/games/chaos/${chMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/chaos/${chMeta.roomId}`);
                                            }
                                          } else if (chMeta.roomCode) {
                                            navigate(`/games/chaos/join/${chMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Turnuvaya Katıl' : 'Lobiyi Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'minigolf_invite') {
                                  const mgMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    holeCount?: number;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(125,211,252,0.8)',
                                        background: 'linear-gradient(145deg, #0d224a, #0e7490, #16a34a)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 19,
                                            background: 'linear-gradient(135deg, #ffe14d, #22c55e)',
                                            color: '#0d224a',
                                          }}
                                        >
                                          ⛳
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>
                                            {amInvited ? '3D Mini Golf Daveti' : '3D Mini Golf Daveti Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#e0f2fe' }}>
                                            {mgMeta.hostName || `@${mgMeta.inviterUsername || 'reka'}`}
                                            {mgMeta.roomCode ? ` · #${mgMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>⛳ {mgMeta.holeCount ?? 9} Delik · 6 Tema</span>
                                        <span>
                                          👥 {mgMeta.playerCount ?? 1}/{mgMeta.maxPlayers ?? 6} Gerçek Oyuncu
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        style={{ background: '#ffe14d', color: '#0d224a', fontWeight: 900 }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (mgMeta.roomId) {
                                            if (amInvited) {
                                              void joinMinigolfRoom({
                                                roomId: mgMeta.roomId,
                                                roomCode: mgMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/minigolf/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    mgMeta.roomCode
                                                      ? `/games/minigolf/join/${mgMeta.roomCode}`
                                                      : `/games/minigolf/${mgMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/minigolf/${mgMeta.roomId}`);
                                            }
                                          } else if (mgMeta.roomCode) {
                                            navigate(`/games/minigolf/join/${mgMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Parkura Katıl' : 'Odayı Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'jenga_invite') {
                                  const jMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(255,225,77,0.75)',
                                        background: 'linear-gradient(145deg, #0d224a, #1d4ed8)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 19,
                                            background: 'linear-gradient(135deg, #ffe14d, #d97706)',
                                            color: '#0d224a',
                                          }}
                                        >
                                          🪵
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>
                                            {amInvited ? '3D Jenga Masasına Davet' : '3D Jenga Daveti Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#dbeafe' }}>
                                            {jMeta.hostName || `@${jMeta.inviterUsername || 'reka'}`}
                                            {jMeta.roomCode ? ` · #${jMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>🏗️ 54 Ahşap Blok · Gerçek Fizik</span>
                                        <span>
                                          👥 {jMeta.playerCount ?? 1}/{jMeta.maxPlayers ?? 4} Oyuncu
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        style={{ background: '#ffe14d', color: '#0d224a', fontWeight: 900 }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (jMeta.roomId) {
                                            if (amInvited) {
                                              void joinJengaRoom({
                                                roomId: jMeta.roomId,
                                                roomCode: jMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/jenga/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    jMeta.roomCode
                                                      ? `/games/jenga/join/${jMeta.roomCode}`
                                                      : `/games/jenga/${jMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/jenga/${jMeta.roomId}`);
                                            }
                                          } else if (jMeta.roomCode) {
                                            navigate(`/games/jenga/join/${jMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Masaya Katıl' : 'Masayı Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'bowling_invite') {
                                  const bMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    hallTheme?: string;
                                    totalFrames?: number;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  const hallSpec = getHallThemeSpec(bMeta.hallTheme);
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(96,165,250,0.75)',
                                        background: 'linear-gradient(145deg, #0d224a, #1453c6)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 19,
                                            background: 'linear-gradient(135deg, #ffe14d, #f59e0b)',
                                            color: '#0d224a',
                                          }}
                                        >
                                          🎳
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#ffffff' }}>
                                            {amInvited
                                              ? '3D Bowling Salonuna Davet'
                                              : '3D Bowling Daveti Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#dbeafe' }}>
                                            {bMeta.hostName || `@${bMeta.inviterUsername || 'reka'}`}
                                            {bMeta.roomCode ? ` · #${bMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>
                                          {hallSpec.emoji} {hallSpec.name}
                                        </span>
                                        <span>
                                          🎯 {bMeta.totalFrames ?? 10} Frame · 👥{' '}
                                          {bMeta.playerCount ?? 1}/{bMeta.maxPlayers ?? 4}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        style={{
                                          background: '#ffe14d',
                                          color: '#0d224a',
                                          fontWeight: 900,
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (bMeta.roomId) {
                                            if (amInvited) {
                                              void joinBowlingRoom({
                                                roomId: bMeta.roomId,
                                                roomCode: bMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/bowling/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    bMeta.roomCode
                                                      ? `/games/bowling/join/${bMeta.roomCode}`
                                                      : `/games/bowling/${bMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/bowling/${bMeta.roomId}`);
                                            }
                                          } else if (bMeta.roomCode) {
                                            navigate(`/games/bowling/join/${bMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        <Gamepad2 size={14} />
                                        <span>{amInvited ? 'Salona Katıl' : 'Salonu Aç'}</span>
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'racing_invite') {
                                  const rMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    trackId?: string;
                                    trackName?: string;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  const trackLabel =
                                    rMeta.trackName ||
                                    (rMeta.trackId ? getTrackSpec(rMeta.trackId).name : 'NEON METROPOL');
                                  return (
                                    <div
                                      className="reka-vv-dm-card"
                                      style={{
                                        borderColor: 'rgba(192,132,252,0.6)',
                                        background: 'linear-gradient(145deg, #0d0822, #2e1065)',
                                      }}
                                    >
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-td-hero-emblem"
                                          style={{
                                            width: 40,
                                            height: 40,
                                            fontSize: 19,
                                            background: 'linear-gradient(135deg, #7c3aed, #db2777)',
                                          }}
                                        >
                                          🏎️
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited ? 'Yarışa Davet' : 'Yarışa Davet Kartı Gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#e2e8f0' }}>
                                            Oyuncu: {rMeta.hostName || `@${rMeta.inviterUsername || 'reka'}`}
                                            {rMeta.roomCode ? ` · #${rMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>🏁 Pist: {trackLabel}</span>
                                        <span>👥 {rMeta.playerCount ?? 1}/{rMeta.maxPlayers ?? 10} Oyuncu</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (rMeta.roomId) {
                                            if (amInvited) {
                                              void joinRacingRoom({
                                                roomId: rMeta.roomId,
                                                roomCode: rMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/racing/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    rMeta.roomCode
                                                      ? `/games/racing/join/${rMeta.roomCode}`
                                                      : `/games/racing/${rMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/racing/${rMeta.roomId}`);
                                            }
                                          } else if (rMeta.roomCode) {
                                            navigate(`/games/racing/join/${rMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        Katıl
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'truthdare_invite') {
                                  const tMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-vv-dm-card" style={{ borderColor: 'rgba(251,146,60,0.48)' }}>
                                      <div className="reka-vv-dm-head">
                                        <span className="reka-td-hero-emblem" style={{ width: 40, height: 40, fontSize: 19 }}>
                                          🍾
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Doğruluk mu Cesaret mi? oyununa davet edildin.'
                                              : 'Doğruluk mu Cesaret mi? daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            Oda Sahibi: {tMeta.hostName || `@${tMeta.inviterUsername || 'reka'}`}
                                            {tMeta.roomCode ? ` · #${tMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>👥 {tMeta.playerCount ?? 1}/{tMeta.maxPlayers ?? 8} Oyuncu</span>
                                        <span>🍾 3D Şişe Masası</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (tMeta.roomId) {
                                            if (amInvited) {
                                              void joinTruthDareRoom({
                                                roomId: tMeta.roomId,
                                                roomCode: tMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/truthdare/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    tMeta.roomCode
                                                      ? `/games/truthdare/join/${tMeta.roomCode}`
                                                      : `/games/truthdare/${tMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/truthdare/${tMeta.roomId}`);
                                            }
                                          } else if (tMeta.roomCode) {
                                            navigate(`/games/truthdare/join/${tMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'liarcafe_invite') {
                                  const lcMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-vv-dm-card" style={{ borderColor: 'rgba(245,184,61,0.55)' }}>
                                      <div className="reka-vv-dm-head">
                                        <span className="reka-lc-hero-emblem" style={{ width: 40, height: 40, fontSize: 19 }}>
                                          💣
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Yalancı Kahvehane 3D oyununa davet edildin!'
                                              : 'Yalancı Kahvehane 3D daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            Oda Sahibi: {lcMeta.hostName || `@${lcMeta.inviterUsername || 'reka'}`}
                                            {lcMeta.roomCode ? ` · #${lcMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>👥 {lcMeta.playerCount ?? 1}/{lcMeta.maxPlayers ?? 3} Oyuncu</span>
                                        <span>💣 3D Blöf & Bomba</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (lcMeta.roomId) {
                                            if (amInvited) {
                                              void joinLiarCafeRoom({
                                                roomId: lcMeta.roomId,
                                                roomCode: lcMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/liarcafe/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    lcMeta.roomCode
                                                      ? `/games/liarcafe/join/${lcMeta.roomCode}`
                                                      : `/games/liarcafe/${lcMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/liarcafe/${lcMeta.roomId}`);
                                            }
                                          } else if (lcMeta.roomCode) {
                                            navigate(`/games/liarcafe/join/${lcMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Masaya Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'emojiguess_invite') {
                                  const egMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    categoryCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-vv-dm-card" style={{ borderColor: 'rgba(255,212,59,0.75)' }}>
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-dg-hero-emblem"
                                          style={{ width: 40, height: 40, fontSize: 19, background: '#ffd43b' }}
                                        >
                                          😎
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Emoji Anlat & Tahmin odasına davet edildin!'
                                              : 'Emoji Anlat daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            Oda Sahibi: {egMeta.hostName || `@${egMeta.inviterUsername || 'reka'}`}
                                            {egMeta.roomCode ? ` · ${egMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>👥 2–{egMeta.maxPlayers ?? 8} Oyuncu</span>
                                        <span>😎 {egMeta.categoryCount ?? 7} Konu</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (egMeta.roomId) {
                                            if (amInvited) {
                                              void joinEmojiGuessRoom({
                                                roomId: egMeta.roomId,
                                                roomCode: egMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/emojiguess/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    egMeta.roomCode
                                                      ? `/games/emojiguess/join/${egMeta.roomCode}`
                                                      : `/games/emojiguess/${egMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/emojiguess/${egMeta.roomId}`);
                                            }
                                          } else if (egMeta.roomCode) {
                                            navigate(`/games/emojiguess/join/${egMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Odaya Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'mole_invite') {
                                  const mMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    gameMode?: string;
                                    categoryCount?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-vv-dm-card" style={{ borderColor: 'rgba(29,109,242,0.7)' }}>
                                      <div className="reka-vv-dm-head">
                                        <span
                                          className="reka-dg-hero-emblem"
                                          style={{ width: 40, height: 40, fontSize: 19, background: '#ffd43b' }}
                                        >
                                          🕵️
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Köstebek Kim? odasına davet edildin!'
                                              : 'Köstebek Kim? daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            Oda Sahibi: {mMeta.hostName || `@${mMeta.inviterUsername || 'reka'}`}
                                            {mMeta.roomCode ? ` · ${mMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>
                                          🎭 {mMeta.gameMode === 'close_word' ? 'Yakın Kelimeli' : 'Klasik Mod'}
                                        </span>
                                        <span>📚 {mMeta.categoryCount ?? 6} Konu</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (mMeta.roomId) {
                                            if (amInvited) {
                                              void joinMoleRoom({
                                                roomId: mMeta.roomId,
                                                roomCode: mMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/mole/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    mMeta.roomCode
                                                      ? `/games/mole/join/${mMeta.roomCode}`
                                                      : `/games/mole/${mMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/mole/${mMeta.roomId}`);
                                            }
                                          } else if (mMeta.roomCode) {
                                            navigate(`/games/mole/join/${mMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Odaya Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                if (gc.kind === 'drawguess_invite') {
                                  const dgMeta = gc as {
                                    roomId?: string;
                                    roomCode?: string;
                                    hostName?: string;
                                    inviterUsername?: string;
                                    categoryCount?: number;
                                    playerCount?: number;
                                    maxPlayers?: number;
                                  };
                                  const amInvited = gc.inviterId !== user.id;
                                  return (
                                    <div className="reka-vv-dm-card" style={{ borderColor: 'rgba(37,99,235,0.6)' }}>
                                      <div className="reka-vv-dm-head">
                                        <span className="reka-dg-hero-emblem" style={{ width: 40, height: 40, fontSize: 19 }}>
                                          🎨
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <strong style={{ display: 'block', fontSize: 13.5, color: '#f8fafc' }}>
                                            {amInvited
                                              ? 'Çiz ve Tahmin odasına davet edildin!'
                                              : 'Çiz ve Tahmin daveti gönderildi'}
                                          </strong>
                                          <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                                            Oda Sahibi: {dgMeta.hostName || `@${dgMeta.inviterUsername || 'reka'}`}
                                            {dgMeta.roomCode ? ` · #${dgMeta.roomCode}` : ''}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="reka-vv-dm-meta">
                                        <span>👥 {dgMeta.playerCount ?? 1}/{dgMeta.maxPlayers ?? 8} Oyuncu</span>
                                        <span>🎨 {dgMeta.categoryCount ?? 10} Konu</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="reka-vv-dm-join-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (dgMeta.roomId) {
                                            if (amInvited) {
                                              void joinDrawGuessRoom({
                                                roomId: dgMeta.roomId,
                                                roomCode: dgMeta.roomCode,
                                              })
                                                .then((r) => navigate(`/games/drawguess/${r.id}`))
                                                .catch(() =>
                                                  navigate(
                                                    dgMeta.roomCode
                                                      ? `/games/drawguess/join/${dgMeta.roomCode}`
                                                      : `/games/drawguess/${dgMeta.roomId}`
                                                  )
                                                );
                                            } else {
                                              navigate(`/games/drawguess/${dgMeta.roomId}`);
                                            }
                                          } else if (dgMeta.roomCode) {
                                            navigate(`/games/drawguess/join/${dgMeta.roomCode}`);
                                          }
                                        }}
                                      >
                                        {amInvited ? 'Odaya Katıl' : 'Odayı Aç'}
                                      </button>
                                    </div>
                                  );
                                }
                                return null;
                              })()}

                              {/* Metin Gövdesi */}
                              {msg.body &&
                                !msg.metadata?.mention_card &&
                                !msg.metadata?.reka_game_card &&
                                !msg.metadata?.view_once &&
                                [
                                  'text',
                                  'note_reply',
                                  'image',
                                  'video',
                                  'media_group',
                                ].includes(msg.message_type) && (
                                  <>
                                    {msgEffect && (
                                      <>
                                        <span
                                          className="reka-effect-corner-badge reka-effect-corner-badge--tl"
                                          aria-hidden="true"
                                        >
                                          {msgEffect.icon}
                                        </span>
                                        <span
                                          className="reka-effect-corner-badge reka-effect-corner-badge--br"
                                          aria-hidden="true"
                                        >
                                          {msgEffect.particles[1] || msgEffect.icon}
                                        </span>
                                      </>
                                    )}
                                    {isEffectWrapped && msgEffect?.revealMode === 'gift' ? (
                                      <div className="reka-effect-gift-wrap-box">
                                        <span className="reka-effect-gift-ribbon-h" aria-hidden="true" />
                                        <span className="reka-effect-gift-ribbon-v" aria-hidden="true" />
                                        <span className="reka-effect-gift-bow" aria-hidden="true">🎀</span>
                                        <span className="reka-effect-wrap-hint">Hediyeyi açmak için dokun</span>
                                      </div>
                                    ) : isEffectWrapped && msgEffect?.revealMode === 'envelope' ? (
                                      <div className="reka-effect-sealed-box">
                                        <span>💌 Aşk mektubunu açmak için dokun</span>
                                      </div>
                                    ) : isEffectWrapped && msgEffect?.revealMode === 'capsule' ? (
                                      <div className="reka-effect-sealed-box">
                                        <span>⏳ Zaman kapsülünü açmak için dokun</span>
                                      </div>
                                    ) : (
                                      <div
                                        className={`reka-bubble-text ${
                                          isEffectWrapped && msgEffect?.revealMode === 'spoiler'
                                            ? 'reka-effect-spoiler-blur'
                                            : ''
                                        }`}
                                        data-no-translate="true"
                                      >
                                        {renderFormattedText(msg.body, (uname) =>
                                          navigate(`/u/${uname}`)
                                        )}
                                      </div>
                                    )}
                                  </>
                                )}

                              {/* Çeviri Bölümü (Instagram tarzı: balonun içinde orijinal metnin altında) */}
                              {translatedMessages[msg.id]?.visible && (
                                <div className="reka-bubble-translation">
                                  {translatedMessages[msg.id]?.loading ? (
                                    <span className="reka-bubble-translation-loading">
                                      <Loader2 size={13} className="spin-icon" />
                                      <span>Çevriliyor...</span>
                                    </span>
                                  ) : (
                                    <span data-no-translate="true">
                                      {translatedMessages[msg.id]?.text}
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="reka-bubble-meta">
                                {msg.edited_at && <span>Düzenlendi · </span>}
                                <span>{formatMessageTime(msg.created_at)}</span>
                              </div>
                            </>
                          )}

                          {/* Tepki Rozeti (balonun alt kenarına binen hap — Referans Görsel 5 & 9) */}
                          {reactionCounts.size > 0 && !msg.unsent_at && (
                            <button
                              type="button"
                              className="reka-reaction-pill"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactionListMsg(msg);
                              }}
                              aria-label="Mesaj tepkilerini gör"
                            >
                              {Array.from(reactionCounts.entries()).map(([em, count]) => (
                                <span key={em}>
                                  {em}
                                  {count > 1 ? ` ${count}` : ''}
                                </span>
                              ))}
                            </button>
                          )}
                        </div>
                        </div>

                        {/* Çeviriyi gizle bağlantısı (balonun hemen altında) */}
                        {translatedMessages[msg.id]?.visible &&
                          !translatedMessages[msg.id]?.loading && (
                            <button
                              type="button"
                              className="reka-hide-translation-btn"
                              onClick={() => {
                                setTranslatedMessages((prev) => ({
                                  ...prev,
                                  [msg.id]: { ...prev[msg.id], visible: false },
                                }));
                              }}
                            >
                              Çeviriyi gizle
                            </button>
                          )}

                        {/* Başarısız mesaj tekrar dene / iptal */}
                        {isOwn && msg.deliveryStatus === 'failed' && (
                          <div className="reka-failed-row">
                            <span>Gönderilemedi</span>
                            <button
                              type="button"
                              className="reka-text-action-btn"
                              onClick={() => void retryFailedMessage(msg)}
                            >
                              <RotateCcw size={12} /> Tekrar dene
                            </button>
                            <button
                              type="button"
                              className="reka-text-action-btn"
                              onClick={() => cancelFailedMessage(msg)}
                            >
                              İptal
                            </button>
                          </div>
                        )}

                        {/* Son kendi mesajımızın altında teslim / görüldü satırı */}
                        {isOwn && msg.id === lastOwnMsgId && msg.deliveryStatus !== 'failed' && (
                          <div className="reka-delivery-foot">
                            {msg.deliveryStatus === 'sending' ? (
                              <span>Gönderiliyor...</span>
                            ) : msg.deliveryStatus === 'seen' ? (
                              <>
                                <CheckCheck size={13} />
                                <span>{formatSeenLabel(otherSeenReceipt?.read_at)}</span>
                              </>
                            ) : msg.deliveryStatus === 'delivered' ? (
                              <>
                                <CheckCheck size={13} />
                                <span>Teslim edildi</span>
                              </>
                            ) : (
                              <>
                                <Check size={13} />
                                <span>Gönderildi</span>
                              </>
                            )}
                          </div>
                        )}

                        {/* Referans Görsel 9'daki ince çift dokunma ipucu */}
                        {!isOwn &&
                          msg.id === lastIncomingMsgId &&
                          msg.reactions.length === 0 && (
                            <span className="reka-doubletap-hint">
                              {primaryDoubleTapEmoji} ifadesini bırakmak için çift dokun
                            </span>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Canlı yazıyor göstergesi */}
              {activeTypingList.length > 0 && (
                <div className="reka-typing-indicator">
                  <span className="reka-typing-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>{typingSubtitle}</span>
                </div>
              )}
            </>
          )}
          </div>
        </div>

        {/* Yukarıdayken "Yeni mesajlar" butonu */}
        {!isNearBottom && (
          <button
            type="button"
            className="reka-jump-bottom-btn"
            onClick={() => scrollToBottom(true)}
            aria-label="En son mesajlara in"
          >
            <ArrowDown size={16} />
            {newMsgPillCount > 0 && <span>{newMsgPillCount} yeni mesaj</span>}
          </button>
        )}

        {/* @mention otomatik tamamlama listesi */}
        {mentionCandidates.length > 0 && (
          <div className="reka-mention-popover">
            {mentionCandidates.map((u) => (
              <button
                key={u.id}
                type="button"
                className="reka-mention-option"
                onClick={() => insertMention(u.username)}
              >
                <RekaAvatar
                  src={u.resolvedAvatarUrl}
                  displayName={u.display_name}
                  username={u.username}
                  size={28}
                />
                <span>
                  <strong>@{u.username}</strong> · {u.display_name}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Planlanmış Mesajlar Şeridi */}
        {scheduledList.length > 0 && (
          <div
            className="reka-scheduled-dock"
            style={getChatThemeSurfaceCssVars(activeThemeId)}
          >
            <button
              type="button"
              className="reka-scheduled-dock-head"
              onClick={() => setScheduledListExpanded((v) => !v)}
            >
              <span className="reka-scheduled-dock-title">
                <Clock size={14} />
                <strong>{scheduledList.length} planlanmış mesaj</strong>
              </span>
              <span className="reka-scheduled-dock-toggle">
                {scheduledListExpanded ? 'Gizle' : 'Görüntüle'}
              </span>
            </button>

            {scheduledListExpanded && (
              <div className="reka-scheduled-dock-list">
                {scheduledList.map((item) => (
                  <div key={item.id} className="reka-scheduled-dock-row">
                    <div className="reka-scheduled-dock-info">
                      <span className="reka-scheduled-dock-body">{stripCreatorTextStyle(item.body)}</span>
                      <small>{formatScheduledTimeLabel(item.scheduledFor)}</small>
                    </div>
                    <div className="reka-scheduled-dock-actions">
                      <button
                        type="button"
                        className="reka-scheduled-mini-btn"
                        onClick={() => {
                          void sendScheduledMessageNow(item).then((sent) => {
                            if (sent) showToast('Planlanmış mesaj hemen gönderildi.');
                          });
                        }}
                        title="Şimdi gönder"
                      >
                        <Send size={13} />
                      </button>
                      <button
                        type="button"
                        className="reka-scheduled-mini-btn reka-scheduled-mini-btn--danger"
                        onClick={() => {
                          removeScheduledMessage(item.id);
                          showToast('Planlanmış mesaj iptal edildi.');
                        }}
                        title="İptal et"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Yanıtla / Düzenle üst şeridi */}
        {(replyTarget || editingMsg) && (
          <div className="reka-composer-context-bar">
            <div className="reka-composer-context-text">
              <strong>
                {editingMsg
                  ? 'Mesajı düzenliyorsun'
                  : `${memberNameById(replyTarget!.sender_id)} mesajına yanıt`}
              </strong>
              <span>{(editingMsg || replyTarget)?.body || 'Medya mesajı'}</span>
            </div>
            <button
              type="button"
              className="reka-clear-input-btn"
              onClick={() => {
                setReplyTarget(null);
                if (editingMsg) {
                  setEditingMsg(null);
                  setDraft('');
                }
              }}
              aria-label="İptal"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* + Hızlı Ekleme Menüsü */}
        {plusMenuOpen && (
          <div className={`reka-plus-tray ${!isGroup && other ? 'reka-plus-tray--5' : ''}`}>
            <button
              type="button"
              className="reka-plus-item"
              onClick={() => {
                setPlusMenuOpen(false);
                setVideoNoteOpen(true);
              }}
            >
              <Video size={20} />
              <span>Görüntülü Not</span>
            </button>
            <button
              type="button"
              className="reka-plus-item"
              onClick={() => {
                setPlusMenuOpen(false);
                setMusicPickerOpen(true);
              }}
            >
              <Music size={20} />
              <span>Müzik</span>
            </button>
            <button
              type="button"
              className={`reka-plus-item reka-plus-item--vip ${
                !creatorChatStylesEnabled ? 'reka-plus-item--locked' : ''
              }`}
              onClick={() => {
                setPlusMenuOpen(false);
                if (!creatorChatStylesEnabled) {
                  showToast('Yazı Stili yalnızca VIP / Kurucu hesaplara özeldir.');
                  return;
                }
                setChatStyleModalOpen(true);
              }}
              aria-label={
                creatorChatStylesEnabled ? 'VIP Yazı Stili' : 'VIP Yazı Stili (Kilitli)'
              }
            >
              <span className="reka-plus-vip-badge">VIP</span>
              {creatorChatStylesEnabled ? <Type size={20} /> : <Lock size={19} />}
              <span>Yazı Stili</span>
            </button>
            {!isGroup && other && (
              <button
                type="button"
                className="reka-plus-item reka-plus-item--together"
                onClick={() => {
                  setPlusMenuOpen(false);
                  openMusicPanel({
                    conversationId,
                    peer: {
                      id: other.user_id,
                      username: other.profile.username,
                      display_name: other.nickname || other.profile.display_name,
                      avatar_url: other.profile.resolvedAvatarUrl ?? null,
                    },
                    sourceMode: 'chat',
                    chatThemeId: activeThemeId,
                  });
                }}
              >
                <Radio size={20} />
                <span>Beraber Dinle</span>
              </button>
            )}
            {!isGroup && other && (
              <button
                type="button"
                className="reka-plus-item reka-plus-item--games"
                onClick={() => {
                  setPlusMenuOpen(false);
                  setGamesSheetOpen(true);
                }}
              >
                <Gamepad2 size={20} />
                <span>Oyunlar</span>
              </button>
            )}
          </div>
        )}

        {/* 1-1 Özel Sohbette Aktif Beraber Dinle Mini Oynatıcı Çubuğu (mesaj kutusunun hemen üstünde) */}
        {!isGroup && (
          <SharedMiniPlayerBar
            conversationId={conversationId}
            chatThemeId={activeThemeId}
            variant="chat"
          />
        )}

        {/* Mesaj Yazma Alanı (Alt navigasyonun yerini alır — Referans Görseller 3, 4, 5, 7, 8, 9) */}
        <footer className="reka-composer-footer">
          {isCommunity && !canSendInCommunity ? (
            <div className="reka-community-readonly-bar" role="status">
              <Megaphone size={16} />
              <span>
                Bu bir İçerik Üreticisi Topluluğu · Yalnızca kurucu ve yöneticiler mesaj atabilir.
              </span>
            </div>
          ) : voiceMode ? (
            <VoiceRecorderBar
              onCancel={() => setVoiceMode(false)}
              onSendVoice={handleSendVoice}
              onRecordingStateChange={(rec) => sendTypingSignal('recording', rec)}
              themeId={activeThemeId}
            />
          ) : (
            <div className="reka-composer-pill">
              {draft.trim().length > 0 && !editingMsg ? (
                <button
                  type="button"
                  className="reka-composer-cam-btn reka-composer-cam-btn--effects"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    inputRef.current?.blur();
                    setRichTrayOpen(false);
                    setMediaPickerOpen(false);
                    setPlusMenuOpen(false);
                    setEffectsSheetOpen(true);
                  }}
                  aria-label="Mesaj efektleri"
                  title="Mesaj efektleri (50 efekt)"
                >
                  <Search size={19} />
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-composer-cam-btn"
                  onClick={() => {
                    setRichTrayOpen(false);
                    setPlusMenuOpen(false);
                    setMediaPickerOpen(true);
                  }}
                  aria-label="Kamera ve galeri"
                >
                  <Camera size={19} />
                </button>
              )}

              <textarea
                ref={inputRef}
                rows={1}
                enterKeyHint="send"
                className="reka-composer-textarea"
                style={buildInlineCreatorTextCss(chatTextStyle)}
                placeholder={editingMsg ? 'Mesajı düzenle...' : 'Mesaj...'}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onFocus={() => {
                  setRichTrayOpen(false);
                  setMediaPickerOpen(false);
                  setPlusMenuOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitTextOrEdit();
                  }
                }}
              />

              {draft.trim().length > 0 ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                  <CreatorTextStyleTrigger
                    compact
                    enabled={creatorChatStylesEnabled}
                    styleValue={chatTextStyle}
                    onChange={setChatTextStyle}
                    sampleText={draft}
                    title="Mesaj Yazı Stili, Renk & Efekt"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    className="reka-chat-send-btn"
                    disabled={sending}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={handleSendBtnPointerDown}
                    onPointerUp={clearSendLongPress}
                    onPointerLeave={clearSendLongPress}
                    onPointerCancel={clearSendLongPress}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => {
                      if (sendLongPressFiredRef.current) {
                        sendLongPressFiredRef.current = false;
                        return;
                      }
                      void handleSubmitTextOrEdit();
                    }}
                    aria-label="Mesajı gönder (planlamak için basılı tut)"
                    title="Gönder (Planlamak için basılı tut)"
                  >
                    <Send size={18} />
                  </button>
                </div>
              ) : (
                <div className="reka-composer-tools">
                  <button
                    type="button"
                    className="reka-msg-icon-btn"
                    onClick={() => {
                      setRichTrayOpen(false);
                      setMediaPickerOpen(false);
                      setPlusMenuOpen(false);
                      setVoiceMode(true);
                    }}
                    aria-label="Sesli mesaj kaydet"
                  >
                    <Mic size={20} />
                  </button>
                  <button
                    type="button"
                    className="reka-msg-icon-btn"
                    onClick={() => {
                      setRichTrayOpen(false);
                      setPlusMenuOpen(false);
                      setMediaPickerOpen((v) => !v);
                    }}
                    aria-label="Galeri"
                  >
                    <ImageIcon size={20} />
                  </button>
                  <button
                    type="button"
                    className="reka-msg-icon-btn"
                    onClick={() => {
                      setMediaPickerOpen(false);
                      setPlusMenuOpen(false);
                      setRichTrayTab('sticker');
                      setRichTrayOpen((v) => !v);
                    }}
                    aria-label="Çıkartma, GIF ve emoji"
                  >
                    <Smile size={20} />
                  </button>
                  <button
                    type="button"
                    className="reka-msg-icon-btn"
                    onClick={() => {
                      setMediaPickerOpen(false);
                      setRichTrayOpen(false);
                      setPlusMenuOpen((v) => !v);
                    }}
                    aria-label="Daha fazla ekle"
                  >
                    <Plus size={20} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Alt açılır çekmeceler: Galeri & Çıkartma/GIF/Kesim/Müzik */}
          <MediaPickerSheet
            open={mediaPickerOpen}
            onClose={() => setMediaPickerOpen(false)}
            onSendMedia={handleSendMediaBatch}
          />

          <RichTraySheet
            open={richTrayOpen}
            userId={user.id}
            initialTab={richTrayTab}
            onClose={() => setRichTrayOpen(false)}
            onSelectEmoji={(em) => handleDraftChange(`${draft}${em}`)}
            onSendOfflineSticker={handleSendOfflineSticker}
            onSendCustomCutout={handleSendCustomCutout}
            onSendGif={handleSendGif}
            onSendMusic={handleSendMusic}
            onOpenUniversalMusicPicker={() => {
              setRichTrayOpen(false);
              setMusicPickerOpen(true);
            }}
          />
        </footer>
      </div>

      {/* Mesaj Uzun Basma Eylem Menüsü (10 Eylem + Hızlı Tepkiler) */}
      {actionMsg && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setActionMsg(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Mesaj işlemleri"
        >
          <div
            className={`reka-context-menu ${isCustomChatTheme ? 'reka-context-menu--themed' : ''}`}
            data-theme-dark={isCustomChatTheme ? (activeThemeSurface.isDark ? '1' : '0') : undefined}
            style={activeThemeSurfaceVars}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-quick-react-row">
              {quickReactions.map((em, idx) => {
                const myCurr =
                  actionMsg.reactions.find((r) => r.user_id === user.id)?.emoji || null;
                const isEditingThis = editingReactionSlot === idx;
                return (
                  <button
                    key={`${em}-${idx}`}
                    type="button"
                    className={`reka-quick-react-btn ${
                      myCurr === em || isEditingThis ? 'reka-quick-react-btn--active' : ''
                    }`}
                    onClick={() => {
                      if (editingReactionSlot !== null) {
                        setEditingReactionSlot(idx);
                        return;
                      }
                      const target = actionMsg;
                      setActionMsg(null);
                      void toggleMessageReaction(target.id, user.id, em, myCurr).then(() =>
                        refreshMessagesOnly()
                      );
                    }}
                  >
                    {em}
                  </button>
                );
              })}
              <button
                type="button"
                className={`reka-quick-react-btn reka-quick-react-edit-btn ${
                  editingReactionSlot !== null ? 'reka-quick-react-btn--active' : ''
                }`}
                onClick={() =>
                  setEditingReactionSlot((prev) => (prev === null ? 0 : null))
                }
                aria-label="Hızlı tepki emojilerini özelleştir"
                title="Emojileri özelleştir"
              >
                <Edit3 size={16} />
              </button>
            </div>

            {editingReactionSlot !== null && (
              <div className="reka-custom-react-picker">
                <div className="reka-custom-react-head">
                  <span>
                    {editingReactionSlot + 1}. emojiyi değiştir
                    {editingReactionSlot === 0 ? ' (Çift dokunma)' : ''}
                  </span>
                  <button
                    type="button"
                    className="reka-text-action-btn"
                    onClick={() => {
                      const reset = saveQuickReactionEmojis(
                        user.id,
                        DEFAULT_QUICK_REACTION_EMOJIS
                      );
                      setQuickReactions(reset);
                      setCustomEmojiInput('');
                      showToast('Hızlı emojiler sıfırlandı.');
                    }}
                  >
                    Sıfırla
                  </button>
                </div>

                {/* Klavyedeki TÜM emojilerden herhangi birini doğrudan seçme alanı */}
                <div className="reka-custom-react-input-row">
                  <input
                    type="text"
                    className="reka-custom-react-input"
                    placeholder="Klavyeden herhangi bir emoji seç..."
                    value={customEmojiInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomEmojiInput(val);
                      const g = extractEmojiGrapheme(val);
                      if (g && (/\p{Extended_Pictographic}/u.test(g) || /[\u2600-\u27BF]/.test(g))) {
                        applyCustomReactionEmoji(g);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customEmojiInput.trim()) {
                        e.preventDefault();
                        applyCustomReactionEmoji(customEmojiInput);
                      }
                    }}
                    aria-label="Klavyeden emoji gir"
                  />
                  {customEmojiInput.trim() && (
                    <button
                      type="button"
                      className="reka-pill-btn reka-pill-btn--primary"
                      onClick={() => applyCustomReactionEmoji(customEmojiInput)}
                    >
                      Seç
                    </button>
                  )}
                </div>

                <div className="reka-custom-react-hint">
                  1. sıradaki emoji mesajlara çift dokunduğunda otomatik gönderilir.
                </div>

                {/* 9 Kategori Sekmesi (Yüz, Kalpler, El, Doğa, Yiyecek, Spor, Seyahat, Teknoloji, Semboller) */}
                <div className="reka-folder-strip reka-folder-strip--compact">
                  {EMOJI_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`reka-folder-pill ${
                        activeReactCatId === cat.id ? 'reka-folder-pill--active' : ''
                      }`}
                      onClick={() => setActiveReactCatId(cat.id)}
                      title={cat.label}
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>

                <div className="reka-custom-react-grid">
                  {(
                    EMOJI_CATEGORIES.find((c) => c.id === activeReactCatId) ||
                    EMOJI_CATEGORIES[0]
                  ).emojis.map((candidate) => (
                    <button
                      key={`pick-${activeReactCatId}-${candidate}`}
                      type="button"
                      className="reka-emoji-cell"
                      onClick={() => applyCustomReactionEmoji(candidate)}
                    >
                      {candidate}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(actionMsg.message_type === 'sticker' || actionMsg.message_type === 'cutout') && (
              <button
                type="button"
                className="reka-context-item"
                onClick={() => {
                  const target = actionMsg;
                  setActionMsg(null);
                  setSaveStickerPacks(getSavedCustomStickerPacks(user.id));
                  setNewStickerFolderDraft('');
                  setSaveStickerTarget(target);
                }}
              >
                <FolderPlus size={18} />
                <span>Sticker klasörüme kaydet</span>
              </button>
            )}

            {canSendInCommunity && (
              <button
                type="button"
                className="reka-context-item"
                onClick={() => {
                  setReplyTarget(actionMsg);
                  setActionMsg(null);
                  inputRef.current?.focus();
                }}
              >
                <Reply size={18} />
                <span>Yanıtla</span>
              </button>
            )}

            {actionMsg.body &&
              ['text', 'note_reply', 'image', 'video', 'media_group'].includes(
                actionMsg.message_type
              ) && (
                <button
                  type="button"
                  className="reka-context-item"
                  onClick={() => {
                    const target = actionMsg;
                    setActionMsg(null);
                    void handleTranslateMessage(target);
                  }}
                >
                  <Languages size={18} />
                  <span>
                    {translatedMessages[actionMsg.id]?.visible
                      ? 'Çeviriyi gizle'
                      : 'Çevir'}
                  </span>
                </button>
              )}

            {actionMsg.message_type === 'voice' && (
              <button
                type="button"
                className="reka-context-item"
                onClick={() => {
                  const target = actionMsg;
                  setActionMsg(null);
                  handleToggleVoiceTranscript(target);
                }}
              >
                <Captions size={18} />
                <span>
                  {voiceTranscripts[actionMsg.id]?.expanded
                    ? 'Transkripti gizle'
                    : 'Transkriptini ver'}
                </span>
              </button>
            )}

            {actionMsg.body && (
              <button
                type="button"
                className="reka-context-item"
                onClick={() => {
                  void navigator.clipboard?.writeText(stripCreatorTextStyle(actionMsg.body));
                  setActionMsg(null);
                  showToast('Mesaj kopyalandı.');
                }}
              >
                <Copy size={18} />
                <span>Kopyala</span>
              </button>
            )}

            <button
              type="button"
              className="reka-context-item"
              onClick={() => {
                setForwardMsg(actionMsg);
                setActionMsg(null);
              }}
            >
              <Forward size={18} />
              <span>İlet</span>
            </button>

            {actionMsg.sender_id === user.id &&
              actionMsg.message_type === 'text' &&
              Date.now() - new Date(actionMsg.created_at).getTime() <=
                CHAT_MEDIA_LIMITS.EDIT_WINDOW_MS && (
                <button
                  type="button"
                  className="reka-context-item"
                  onClick={() => {
                    setEditingMsg(actionMsg);
                    const parsedEdit = parseCreatorTextStyle(actionMsg.body);
                    setDraft(parsedEdit.text);
                    if (parsedEdit.style && hasActiveCreatorTextStyle(parsedEdit.style)) {
                      setChatTextStyle(parsedEdit.style);
                    }
                    setActionMsg(null);
                    inputRef.current?.focus();
                  }}
                >
                  <Edit3 size={18} />
                  <span>Düzenle (15 dk içinde)</span>
                </button>
              )}

            <button
              type="button"
              className="reka-context-item"
              onClick={() => {
                const target = actionMsg;
                const alreadyPinned = pins.some((p) => p.message_id === target.id);
                setActionMsg(null);
                void togglePinMessage(conversationId, target.id, user.id, alreadyPinned)
                  .then(() => fetchPinnedMessages(conversationId).then(setPins))
                  .then(() => showToast(alreadyPinned ? 'Sabitleme kaldırıldı.' : 'Mesaj sabitlendi.'))
                  .catch((err) =>
                    showToast(err instanceof Error ? err.message : 'Sabitleme başarısız.')
                  );
              }}
            >
              <Pin size={18} />
              <span>
                {pins.some((p) => p.message_id === actionMsg.id)
                  ? 'Sabitlemeyi kaldır'
                  : 'Sabitle (en fazla 3)'}
              </span>
            </button>

            <button
              type="button"
              className="reka-context-item"
              onClick={() => {
                setDetailsMsg(actionMsg);
                setActionMsg(null);
              }}
            >
              <Info size={18} />
              <span>Mesaj ayrıntıları</span>
            </button>

            {actionMsg.sender_id === user.id && (
              <button
                type="button"
                className="reka-context-item reka-context-item--danger"
                onClick={() => {
                  const target = actionMsg;
                  setActionMsg(null);
                  void unsendChatMessage(target.id)
                    .then(() => loadConversationAndMessages(true))
                    .then(() => showToast('Mesaj herkesten geri alındı.'))
                    .catch((err) =>
                      showToast(err instanceof Error ? err.message : 'Geri alınamadı.')
                    );
                }}
              >
                <Undo2 size={18} />
                <span>Herkesten geri al</span>
              </button>
            )}

            <button
              type="button"
              className="reka-context-item reka-context-item--danger"
              onClick={() => {
                const target = actionMsg;
                setActionMsg(null);
                void hideMessageForMe(target.id, user.id).then(() => {
                  setMessages((prev) => prev.filter((m) => m.id !== target.id));
                  showToast('Mesaj senden gizlendi.');
                });
              }}
            >
              <Trash2 size={18} />
              <span>Benden sil</span>
            </button>

            {actionMsg.sender_id !== user.id && (
              <button
                type="button"
                className="reka-context-item"
                onClick={() => {
                  const target = actionMsg;
                  setActionMsg(null);
                  void submitChatReport({
                    reporterId: user.id,
                    conversationId,
                    messageId: target.id,
                    targetUserId: target.sender_id,
                    reason: 'Uygunsuz mesaj',
                    details: target.body,
                  }).then(() => showToast('Mesaj şikâyeti kaydedildi.'));
                }}
              >
                <Flag size={18} />
                <span>Şikâyet et</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tepki Listesi Modalı */}
      {reactionListMsg && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setReactionListMsg(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`reka-modal-sheet ${isCustomChatTheme ? 'reka-modal-sheet--themed' : ''}`}
            data-theme-dark={isCustomChatTheme ? (activeThemeSurface.isDark ? '1' : '0') : undefined}
            style={activeThemeSurfaceVars}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-modal-header">
              <h3>Tepkiler ({reactionListMsg.reactions.length})</h3>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setReactionListMsg(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="reka-share-list">
              {reactionListMsg.reactions.map((r) => (
                <div key={`${r.user_id}-${r.emoji}`} className="reka-share-row">
                  <RekaAvatar
                    src={r.user?.resolvedAvatarUrl}
                    displayName={r.user?.display_name || 'Kullanıcı'}
                    username={r.user?.username || 'reka'}
                    size={36}
                  />
                  <div className="reka-share-row-info">
                    <strong>{r.user?.display_name || memberNameById(r.user_id)}</strong>
                    <span>{r.user_id === user.id ? 'Kaldırmak için tıkla' : `@${r.user?.username || ''}`}</span>
                  </div>
                  <button
                    type="button"
                    className="reka-pill-btn"
                    onClick={() => {
                      if (r.user_id !== user.id) return;
                      void toggleMessageReaction(reactionListMsg.id, user.id, r.emoji, r.emoji).then(
                        () => {
                          setReactionListMsg(null);
                          void loadConversationAndMessages(true);
                        }
                      );
                    }}
                  >
                    {r.emoji}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mesaj Ayrıntıları Modalı (Grupta kim okudu / dinledi dahil) */}
      {detailsMsg && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setDetailsMsg(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`reka-modal-sheet ${isCustomChatTheme ? 'reka-modal-sheet--themed' : ''}`}
            data-theme-dark={isCustomChatTheme ? (activeThemeSurface.isDark ? '1' : '0') : undefined}
            style={activeThemeSurfaceVars}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-modal-header">
              <h3>Mesaj Ayrıntıları</h3>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setDetailsMsg(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="reka-msg-detail-box">
              <p>
                <strong>Gönderim:</strong> {new Date(detailsMsg.created_at).toLocaleString('tr-TR')}
              </p>
              {detailsMsg.edited_at && (
                <p>
                  <strong>Düzenleme:</strong> {new Date(detailsMsg.edited_at).toLocaleString('tr-TR')}
                </p>
              )}
              {detailsMsg.expires_at && (
                <p>
                  <strong>Otomatik silinme:</strong>{' '}
                  {new Date(detailsMsg.expires_at).toLocaleString('tr-TR')}
                </p>
              )}
            </div>
            <div className="reka-emoji-section-title">Teslim ve Okundu Bilgisi</div>
            <div className="reka-share-list">
              {detailsMsg.receipts.filter((r) => r.user_id !== detailsMsg.sender_id).length === 0 ? (
                <div className="reka-empty-muted">
                  Henüz okundu/teslim bilgisi yok (veya gizlilik nedeniyle paylaşılmıyor).
                </div>
              ) : (
                detailsMsg.receipts
                  .filter((r) => r.user_id !== detailsMsg.sender_id)
                  .map((r) => (
                    <div key={r.user_id} className="reka-share-row">
                      <RekaAvatar
                        src={r.user?.resolvedAvatarUrl}
                        displayName={r.user?.display_name || memberNameById(r.user_id)}
                        username={r.user?.username || 'reka'}
                        size={34}
                      />
                      <div className="reka-share-row-info">
                        <strong>{r.user?.display_name || memberNameById(r.user_id)}</strong>
                        <span>
                          {r.read_at
                            ? `Görüldü: ${formatRelativeTurkishTime(r.read_at)}`
                            : r.delivered_at
                              ? `Teslim: ${formatRelativeTurkishTime(r.delivered_at)}`
                              : 'Bekliyor'}
                          {r.played_at ? ` · Dinlendi` : ''}
                        </span>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mesaj İletme Modalı */}
      {forwardMsg && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setForwardMsg(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`reka-modal-sheet ${isCustomChatTheme ? 'reka-modal-sheet--themed' : ''}`}
            data-theme-dark={isCustomChatTheme ? (activeThemeSurface.isDark ? '1' : '0') : undefined}
            style={activeThemeSurfaceVars}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-modal-header">
              <h3>Mesajı İlet</h3>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setForwardMsg(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="reka-tray-search-box" style={{ marginBottom: 10 }}>
              <input
                type="search"
                placeholder="Sohbet veya kişi ara..."
                value={forwardSearch}
                onChange={(e) => setForwardSearch(e.target.value)}
              />
            </div>
            <div className="reka-share-list">
              {forwardUsers.map((u) => (
                <div key={u.id} className="reka-share-row">
                  <RekaAvatar
                    src={u.resolvedAvatarUrl}
                    displayName={u.display_name}
                    username={u.username}
                    size={36}
                  />
                  <div className="reka-share-row-info">
                    <strong>{u.display_name}</strong>
                    <span>@{u.username}</span>
                  </div>
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--primary"
                    onClick={() => {
                      void createOrGetDirectConversation(u.id).then((cid) =>
                        handleForwardToConversation(cid)
                      );
                    }}
                  >
                    İlet
                  </button>
                </div>
              ))}
              {forwardTargets.map((c) => (
                <div key={c.id} className="reka-share-row">
                  <RekaAvatar
                    src={c.otherMember?.profile.resolvedAvatarUrl}
                    displayName={
                      c.kind === 'group'
                        ? c.title
                        : c.otherMember?.profile.display_name || 'Sohbet'
                    }
                    username={c.otherMember?.profile.username || 'grup'}
                    size={36}
                  />
                  <div className="reka-share-row-info">
                    <strong>
                      {c.kind === 'group'
                        ? c.title || 'Grup'
                        : c.otherMember?.nickname || c.otherMember?.profile.display_name}
                    </strong>
                    <span>
                      {c.kind === 'group'
                        ? `${c.members.length} üye`
                        : `@${c.otherMember?.profile.username || ''}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--primary"
                    onClick={() => void handleForwardToConversation(c.id)}
                  >
                    İlet
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sohbet Ayrıntıları Ekranı */}
      {conversation && (
        <ChatDetailsSheet
          open={detailsOpen}
          conversation={conversation}
          communityMeta={communityMeta}
          onRefreshCommunity={reloadCommunityMeta}
          activeThemeIdOverride={activeThemeId}
          userId={user.id}
          userSettings={settings}
          onClose={() => setDetailsOpen(false)}
          onJumpToMessage={jumpToMessage}
          onOpenLightbox={(items, index) => setLightboxState({ items, index })}
          onRefreshConversation={() => loadConversationAndMessages(true)}
          onRefreshSettings={refreshSettings}
          onOptimisticThemeChange={(tid) => {
            preloadThemeArtwork(tid);
            setOptimisticThemeId(tid);
          }}
          onOptimisticFontChange={(patch) => {
            if (patch.font_scale) setOptimisticFontScale(patch.font_scale);
            if (patch.font_family) setOptimisticFontFamily(patch.font_family);
          }}
          activeThemeSong={activeThemeSong}
          onOpenThemeSongPicker={() => setThemeSongPickerOpen(true)}
          onDeletedFromList={() => navigate('/messages', { replace: true })}
        />
      )}

      {/* Sohbet + Menüsü -> Oyunlar Seçici */}
      <BottomSheet
        open={gamesSheetOpen}
        onClose={() => setGamesSheetOpen(false)}
        title="Oyunlar"
      >
        <div className="reka-dm-games-picker">
          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingSquidInvite || !conversationId}
            onClick={async () => {
              if (!conversationId || sendingSquidInvite) return;
              setSendingSquidInvite(true);
              try {
                const room = await createSquidRoom({
                  settings: {
                    mode: 'multiplayer_20plus',
                    capacity: 50,
                    fillBots: true,
                    botDifficulty: 'normal',
                    includeDdakji: true,
                    visibility: 'private',
                  },
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `○△□ ${profile?.display_name || profile?.username || 'Reka'} seni Squid Game Sezon 1 Turnuvasına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'squid_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      capacity: room.capacity,
                      humanCount: 1,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/squid/${room.id}`);
              } catch (err) {
                showToast(formatSquidErrorMessage(err));
              } finally {
                setSendingSquidInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '0.9rem',
                fontWeight: 900,
                background: 'linear-gradient(135deg, #0c6b58, #e11d64)',
                color: '#ffffff',
              }}
            >
              <span>○△□</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>SQUID GAME SEZON 1 (20–456 Oyuncu)</strong>
              <span>
                {sendingSquidInvite
                  ? 'Turnuva lobisi açılıyor...'
                  : '7 etaplı 3D turnuva odası aç ve arkadaşlarını davet et'}
              </span>
            </div>
            {sendingSquidInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingBasketballInvite || !conversationId}
            onClick={async () => {
              if (!conversationId || sendingBasketballInvite) return;
              setSendingBasketballInvite(true);
              try {
                const room = await createBasketballRoom({
                  settings: {
                    mode: isGroup ? 'match_2v2' : 'shootout',
                    courtId: 'modern_arena',
                    maxPlayers: isGroup ? 4 : 2,
                    shotQuota: 10,
                    winRule: 'score_15',
                    seriesLength: 1,
                    visibility: 'private',
                  },
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🏀 ${profile?.display_name || profile?.username || 'Reka'} seni Basketbol Düellosu (${isGroup ? '2v2 Maç' : 'Potaya Atış Düellosu'}) maçına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'basketball_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      mode: room.mode,
                      courtId: room.court_id,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/basketball/${room.id}`);
              } catch (err) {
                showToast(formatBasketballErrorMessage(err));
              } finally {
                setSendingBasketballInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '1.35rem',
                background: 'linear-gradient(135deg, #ffe14d, #f97316)',
              }}
            >
              <span>🏀</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>BASKETBOL DÜELLOSU 3D ({isGroup ? '2v2 Maç' : 'Potaya Atış'})</strong>
              <span>
                {sendingBasketballInvite
                  ? '3D Basketbol sahası hazırlanıyor...'
                  : isGroup
                    ? 'Grupça 2v2 3D Basketbol maçı başlat'
                    : `@${other?.profile.username || 'arkadaşın'} ile Potaya Atış düellosu oyna`}
              </span>
            </div>
            {sendingBasketballInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingChaosInvite || !conversationId}
            onClick={async () => {
              if (!conversationId || sendingChaosInvite) return;
              setSendingChaosInvite(true);
              try {
                const maxP = isGroup ? 30 : 2;
                const room = await createChaosRoom({
                  settings: {
                    roundCount: 3,
                    maxPlayers: maxP,
                    selectedMapId: 0,
                    visibility: 'private',
                  },
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `👑 ${profile?.display_name || profile?.username || 'Reka'} seni REKA KAOS PARKURU (3 Tur · 30 Harita${isGroup ? '' : ' · 2 Kişilik Düello'}) maçına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'chaos_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      roundCount: room.round_count,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/chaos/${room.id}`);
              } catch (err) {
                showToast(formatChaosErrorMessage(err));
              } finally {
                setSendingChaosInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '1.35rem',
                background: 'linear-gradient(135deg, #ffe14d, #ff3fa4)',
              }}
            >
              <span>👑</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>REKA KAOS PARKURU ({isGroup ? '2–30 Oyuncu' : '2 Kişilik Düello'})</strong>
              <span>
                {sendingChaosInvite
                  ? 'Kaos Parkuru hazırlanıyor...'
                  : isGroup
                    ? 'Grupça 30 haritalı 3D eleme turnuvası başlat'
                    : `@${other?.profile.username || 'arkadaşın'} ile 1v1 3D Kaos Parkuru oyna`}
              </span>
            </div>
            {sendingChaosInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingBilliardsInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingBilliardsInvite) return;
              setSendingBilliardsInvite(true);
              try {
                const match = await supabaseBilliardsTransport.createInvite(
                  other.user_id,
                  conversationId
                );
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎱 @${profile?.username || 'reka'} seni 1v1 3D Bilardo maçına davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'billiards_invite',
                      matchId: match.id,
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      inviterName: profile?.display_name || 'Oyuncu',
                      opponentId: other.user_id,
                      opponentUsername: other.profile.username,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/billiards/${match.id}`);
              } catch (err) {
                showToast(formatBilliardsErrorMessage(err));
              } finally {
                setSendingBilliardsInvite(false);
              }
            }}
          >
            <div className="reka-games-hero-ball" style={{ width: 48, height: 48 }}>
              <span style={{ width: 26, height: 26, fontSize: '0.82rem' }}>8</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>3D Bilardo · 8-Top (1v1)</strong>
              <span>
                {sendingBilliardsInvite
                  ? 'Davet gönderiliyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile canlı 3D maç daveti gönder`}
              </span>
            </div>
            {sendingBilliardsInvite ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <Play size={18} />
            )}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingChessInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingChessInvite) return;
              setSendingChessInvite(true);
              try {
                const match = await createChessInvite({
                  opponentId: other.user_id,
                  timeControlSeconds: dmChessTimeControl,
                  conversationId,
                  isPublic: true,
                });
                const tcLabel =
                  dmChessTimeControl === 0
                    ? 'Süresiz'
                    : `${Math.round(dmChessTimeControl / 60)} dk`;
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `♟️ @${profile?.username || 'reka'} seni 1v1 3D Satranç maçına (${tcLabel}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'chess_invite',
                      matchId: match.id,
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      timeControlLabel: tcLabel,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/chess/${match.id}`);
              } catch (err) {
                showToast(formatChessErrorMessage(err));
              } finally {
                setSendingChessInvite(false);
              }
            }}
          >
            <div className="reka-chess-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.3rem' }}>
              ♟
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>3D Satranç (1v1)</strong>
              <span>
                {sendingChessInvite
                  ? 'Davet gönderiliyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile canlı 3D satranç daveti gönder`}
              </span>
            </div>
            {sendingChessInvite ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <Play size={18} />
            )}
          </button>

          <div className="reka-chess-tc-row" aria-label="Satranç zaman kontrolü">
            {CHESS_TIME_CONTROLS.map((tc) => (
              <button
                key={`dm-tc-${tc.seconds}`}
                type="button"
                className={`reka-chess-tc-pill ${
                  dmChessTimeControl === tc.seconds ? 'is-active' : ''
                }`}
                onClick={() => setDmChessTimeControl(tc.seconds)}
              >
                {tc.shortLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingBackgammonInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingBackgammonInvite) return;
              setSendingBackgammonInvite(true);
              try {
                const match = await createBackgammonInvite({
                  opponentId: other.user_id,
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎲 @${profile?.username || 'reka'} seni 1v1 Çevrim İçi Tavla maçına (#${match.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'backgammon_invite',
                      matchId: match.id,
                      roomCode: match.room_code,
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/backgammon/${match.id}`);
              } catch (err) {
                showToast(formatBackgammonErrorMessage(err));
              } finally {
                setSendingBackgammonInvite(false);
              }
            }}
          >
            <div className="reka-bg-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.3rem' }}>
              🎲
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Çevrim İçi Tavla (1v1)</strong>
              <span>
                {sendingBackgammonInvite
                  ? 'Oda kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile canlı tavla odası kur`}
              </span>
            </div>
            {sendingBackgammonInvite ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <Play size={18} />
            )}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingUnoInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingUnoInvite) return;
              setSendingUnoInvite(true);
              try {
                const room = await createUnoRoom({
                  mode: 'private',
                  maxPlayers: 6,
                  targetScore: 500,
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🃏 @${profile?.username || 'reka'} seni çevrim içi UNO masasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'uno_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      targetScore: room.target_score,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/uno/${room.id}`);
              } catch (err) {
                showToast(formatUnoErrorMessage(err));
              } finally {
                setSendingUnoInvite(false);
              }
            }}
          >
            <div className="reka-uno-hero-emblem" style={{ width: 48, height: 48 }}>
              <span style={{ width: 38, height: 26, fontSize: '0.75rem' }}>UNO</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Klasik UNO (2–6 Oyuncu)</strong>
              <span>
                {sendingUnoInvite
                  ? 'Oda kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile UNO masası kur`}
              </span>
            </div>
            {sendingUnoInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingHangmanInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingHangmanInvite) return;
              setSendingHangmanInvite(true);
              try {
                const room = await createHangmanRoom({
                  mode: 'private',
                  maxPlayers: 4,
                  totalRounds: 3,
                  topicId: 'random',
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🪢 @${profile?.username || 'reka'} seni Adam Asmaca 3D yarışına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'hangman_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      topicName: 'Rastgele Konu',
                      totalRounds: room.total_rounds,
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/hangman/${room.id}`);
              } catch (err) {
                showToast(formatHangmanErrorMessage(err));
              } finally {
                setSendingHangmanInvite(false);
              }
            }}
          >
            <div className="reka-hm-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
              <span>🪢</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Adam Asmaca 3D (2–6 Oyuncu)</strong>
              <span>
                {sendingHangmanInvite
                  ? 'Oda kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 3D kelime yarışı başlat`}
              </span>
            </div>
            {sendingHangmanInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingVampireInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingVampireInvite) return;
              setSendingVampireInvite(true);
              try {
                const room = await createVampireRoom({
                  mode: 'friends',
                  maxPlayers: 12,
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🦇 @${profile?.username || 'reka'} seni Vampir Köylü 3D oyununa (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'vampire_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      playerCount: 1,
                      maxPlayers: room.max_players,
                      mode: room.mode,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/vampire/${room.id}`);
              } catch (err) {
                showToast(formatVampireErrorMessage(err));
              } finally {
                setSendingVampireInvite(false);
              }
            }}
          >
            <div className="reka-vv-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
              <span>🦇</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Vampir Köylü 3D (7–20 Oyuncu)</strong>
              <span>
                {sendingVampireInvite
                  ? 'Köy odası kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 3D sosyal çıkarım odası kur`}
              </span>
            </div>
            {sendingVampireInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingWhoAmIInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingWhoAmIInvite) return;
              setSendingWhoAmIInvite(true);
              try {
                const match = await createWhoAmIMatch({
                  mode: 'invite',
                  opponentId: other.user_id,
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `❓ @${profile?.username || 'reka'} seni Ben Kimim? 3D maçına (#${match.room_code} · Tablo #${match.board_id}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'whoami_invite',
                      matchId: match.id,
                      roomCode: match.room_code,
                      boardId: match.board_id,
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/whoami/${match.id}`);
              } catch (err) {
                showToast(formatWhoAmIErrorMessage(err));
              } finally {
                setSendingWhoAmIInvite(false);
              }
            }}
          >
            <div className="reka-wa-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
              <span>❓</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Ben Kimim? 3D (2 Kişilik · 30 Tahta)</strong>
              <span>
                {sendingWhoAmIInvite
                  ? 'Rastgele tahta seçiliyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 1v1 3D karakter tahmin maçı kur`}
              </span>
            </div>
            {sendingWhoAmIInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingMinigolfInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingMinigolfInvite) return;
              setSendingMinigolfInvite(true);
              try {
                const room = await createMinigolfRoom({
                  settings: {
                    course: 'grand_tour',
                    holeCount: 9,
                    maxPlayers: 6,
                    visibility: 'private',
                  },
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `⛳ ${profile?.display_name || profile?.username || 'Reka'} seni Reka 3D Mini Golf (9 Delik) maçına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'minigolf_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      holeCount: room.hole_count,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/minigolf/${room.id}`);
              } catch (err) {
                showToast(formatMinigolfErrorMessage(err));
              } finally {
                setSendingMinigolfInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '1.35rem',
                background: 'linear-gradient(135deg, #ffe14d, #16a34a)',
              }}
            >
              <span>⛳</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Reka 3D Mini Golf (1–6 Oyuncu)</strong>
              <span>
                {sendingMinigolfInvite
                  ? '3D Mini Golf parkuru hazırlanıyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 6 temalı gerçek fizikli Mini Golf oyna`}
              </span>
            </div>
            {sendingMinigolfInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingJengaInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingJengaInvite) return;
              setSendingJengaInvite(true);
              try {
                const room = await createJengaRoom({
                  settings: {
                    gameMode: 'classic',
                    maxPlayers: 4,
                    visibility: 'private',
                  },
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🪵 ${profile?.display_name || profile?.username || 'Reka'} seni Reka 3D Jenga masasına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'jenga_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/jenga/${room.id}`);
              } catch (err) {
                showToast(formatJengaErrorMessage(err));
              } finally {
                setSendingJengaInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '1.35rem',
                background: 'linear-gradient(135deg, #ffe14d, #d97706)',
              }}
            >
              <span>🪵</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Reka 3D Jenga (1–4 Oyuncu)</strong>
              <span>
                {sendingJengaInvite
                  ? '3D Jenga masası hazırlanıyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 54 bloklu gerçek fizikli Jenga oyna`}
              </span>
            </div>
            {sendingJengaInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingBowlingInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingBowlingInvite) return;
              setSendingBowlingInvite(true);
              try {
                const room = await createBowlingRoom({
                  settings: {
                    gameMode: 'classic',
                    hallTheme: 'modern',
                    maxPlayers: 4,
                    visibility: 'private',
                    totalFrames: 10,
                    teamMode: false,
                  },
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                const hallSpec = getHallThemeSpec(room.hall_theme);
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎳 ${profile?.display_name || profile?.username || 'Reka'} seni ${hallSpec.name} salonunda 3D Bowling maçına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'bowling_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      hallTheme: room.hall_theme,
                      totalFrames: room.total_frames,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/bowling/${room.id}`);
              } catch (err) {
                showToast(formatBowlingErrorMessage(err));
              } finally {
                setSendingBowlingInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '1.35rem',
                background: 'linear-gradient(135deg, #ffe14d, #2563eb)',
              }}
            >
              <span>🎳</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Reka 3D Bowling (2–6 Oyuncu)</strong>
              <span>
                {sendingBowlingInvite
                  ? '3D Bowling salonu hazırlanıyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile gerçek fizikli 10 frame bowling oyna`}
              </span>
            </div>
            {sendingBowlingInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingRacingInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingRacingInvite) return;
              setSendingRacingInvite(true);
              try {
                const room = await createRacingRoom({
                  trackId: 'neon_metropol',
                  maxPlayers: 8,
                  queueType: 'friends',
                  isPublic: false,
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                const track = getTrackSpec(room.track_id);
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🏎️ ${profile?.display_name || profile?.username || 'Reka'} seni ${track.name} pistinde 3D Araba Yarışına davet etti! (#${room.room_code})`,
                  metadata: {
                    reka_game_card: {
                      kind: 'racing_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      trackId: track.id,
                      trackName: track.name,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/racing/${room.id}`);
              } catch (err) {
                showToast(formatRacingErrorMessage(err));
              } finally {
                setSendingRacingInvite(false);
              }
            }}
          >
            <div
              className="reka-td-hero-emblem"
              style={{
                width: 48,
                height: 48,
                fontSize: '1.35rem',
                background: 'linear-gradient(135deg, #7c3aed, #db2777)',
              }}
            >
              <span>🏎️</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Reka Velocity 3D — Araba Yarışı (2–10 Oyuncu)</strong>
              <span>
                {sendingRacingInvite
                  ? '3D yarış odası kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} sohbetine Yarışa Davet kartı gönder`}
              </span>
            </div>
            {sendingRacingInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingTruthDareInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingTruthDareInvite) return;
              setSendingTruthDareInvite(true);
              try {
                const room = await createTruthDareRoom({
                  maxPlayers: 8,
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🍾 @${profile?.username || 'reka'} seni Doğruluk mu Cesaret mi? 3D masasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'truthdare_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/truthdare/${room.id}`);
              } catch (err) {
                showToast(formatTruthDareErrorMessage(err));
              } finally {
                setSendingTruthDareInvite(false);
              }
            }}
          >
            <div className="reka-td-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
              <span>🍾</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Doğruluk mu Cesaret mi? 3D (3–12 Oyuncu)</strong>
              <span>
                {sendingTruthDareInvite
                  ? '3D masa kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 3D şişe çevirme masası kur`}
              </span>
            </div>
            {sendingTruthDareInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingLiarCafeInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingLiarCafeInvite) return;
              setSendingLiarCafeInvite(true);
              try {
                const room = await createLiarCafeRoom({
                  mode: 'private',
                  maxPlayers: 3,
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `💣 @${profile?.username || 'reka'} seni Yalancı Kahvehane 3D masasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'liarcafe_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/liarcafe/${room.id}`);
              } catch (err) {
                showToast(formatLiarCafeErrorMessage(err));
              } finally {
                setSendingLiarCafeInvite(false);
              }
            }}
          >
            <div className="reka-lc-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
              <span>💣</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Yalancı Kahvehane 3D (2–4 Oyuncu)</strong>
              <span>
                {sendingLiarCafeInvite
                  ? '3D kahvehane masası kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile 3D blöf & bomba masası kur`}
              </span>
            </div>
            {sendingLiarCafeInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingDrawGuessInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingDrawGuessInvite) return;
              setSendingDrawGuessInvite(true);
              try {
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
                  inviteUserIds: [other.user_id],
                  conversationId,
                });
                await sendChatMessage({
                  conversationId,
                  senderId: user.id,
                  messageType: 'text',
                  body: `🎨 @${profile?.username || 'reka'} seni Çiz ve Tahmin odasına (#${room.room_code}) davet etti!`,
                  metadata: {
                    reka_game_card: {
                      kind: 'drawguess_invite',
                      roomId: room.id,
                      roomCode: room.room_code,
                      hostName: profile?.display_name || profile?.username || 'Reka',
                      inviterId: user.id,
                      inviterUsername: profile?.username || 'reka',
                      categoryCount: room.category_ids.length,
                      playerCount: 1,
                      maxPlayers: room.max_players,
                    },
                  },
                });
                setGamesSheetOpen(false);
                navigate(`/games/drawguess/${room.id}`);
              } catch (err) {
                showToast(formatDrawGuessErrorMessage(err));
              } finally {
                setSendingDrawGuessInvite(false);
              }
            }}
          >
            <div className="reka-dg-hero-emblem" style={{ width: 48, height: 48, fontSize: '1.35rem' }}>
              <span>🎨</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Çiz ve Tahmin (2–10 Oyuncu · 60 Konu)</strong>
              <span>
                {sendingDrawGuessInvite
                  ? 'Çizim odası kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile canlı çizim odası kur`}
              </span>
            </div>
            {sendingDrawGuessInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingMoleInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingMoleInvite) return;
              setSendingMoleInvite(true);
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
                  other.user_id,
                  user.id,
                  profile?.display_name || profile?.username || 'Reka',
                  profile?.username || 'reka',
                  room.game_mode,
                  room.category_ids.length
                );
                setGamesSheetOpen(false);
                navigate(`/games/mole/${room.id}`);
              } catch (err) {
                showToast(formatMoleErrorMessage(err));
              } finally {
                setSendingMoleInvite(false);
              }
            }}
          >
            <div
              className="reka-dg-hero-emblem"
              style={{ width: 48, height: 48, fontSize: '1.35rem', background: '#ffd43b' }}
            >
              <span>🕵️</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Köstebek Kim? (3–10 Oyuncu · 11.834 Kelime)</strong>
              <span>
                {sendingMoleInvite
                  ? 'Köstebek odası kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile sosyal çıkarım odası kur`}
              </span>
            </div>
            {sendingMoleInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <button
            type="button"
            className="reka-dm-games-option"
            disabled={sendingEmojiGuessInvite || !other}
            onClick={async () => {
              if (!other || !conversationId || sendingEmojiGuessInvite) return;
              setSendingEmojiGuessInvite(true);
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
                  other.user_id,
                  user.id,
                  profile?.display_name || profile?.username || 'Reka',
                  profile?.username || 'reka',
                  room.category_ids.length,
                  room.max_players
                );
                setGamesSheetOpen(false);
                navigate(`/games/emojiguess/${room.id}`);
              } catch (err) {
                showToast(formatEmojiGuessErrorMessage(err));
              } finally {
                setSendingEmojiGuessInvite(false);
              }
            }}
          >
            <div
              className="reka-dg-hero-emblem"
              style={{ width: 48, height: 48, fontSize: '1.35rem', background: '#ffd43b' }}
            >
              <span>😎</span>
            </div>
            <div className="reka-dm-games-option-meta">
              <strong>Emoji Anlat & Tahmin (2–10 Oyuncu · 14.478 Kelime)</strong>
              <span>
                {sendingEmojiGuessInvite
                  ? 'Emoji odası kuruluyor...'
                  : `@${other?.profile.username || 'arkadaşın'} ile canlı emoji tahmin odası kur`}
              </span>
            </div>
            {sendingEmojiGuessInvite ? <Loader2 size={18} className="spin" /> : <Play size={18} />}
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/billiards/practice');
              }}
            >
              <span>🎱 Bilardo</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/chess/practice');
              }}
            >
              <span>♟️ Satranç</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/backgammon/practice');
              }}
            >
              <span>🎲 Tavla</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/uno/practice');
              }}
            >
              <span>🃏 UNO</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/hangman/practice');
              }}
            >
              <span>🪢 3D Asmaca</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/vampire/practice?players=10');
              }}
            >
              <span>🦇 Vampir Köylü</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/whoami/practice');
              }}
            >
              <span>❓ Ben Kimim?</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => {
                setGamesSheetOpen(false);
                navigate('/games/truthdare/practice?players=6');
              }}
            >
              <span>🍾 D/C 3D</span>
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Medya Lightbox */}
      {lightboxState && (
        <MediaLightboxModal
          items={lightboxState.items}
          initialIndex={lightboxState.index}
          onClose={() => setLightboxState(null)}
        />
      )}

      {/* Evrensel Müzik Seçici (DM & Gruplar — Referans Görsel 1) */}
      <UniversalMusicPickerSheet
        open={musicPickerOpen}
        onClose={() => setMusicPickerOpen(false)}
        chatThemeId={activeThemeId}
        onSelectTrack={(track) => {
          void handleSendMusic(track);
        }}
      />

      {/* Sohbet Tema Şarkısı Seçici (DM & Gruplar — Sohbet Ayrıntıları + Plak Diskinden Açılır) */}
      <UniversalMusicPickerSheet
        open={themeSongPickerOpen}
        onClose={() => setThemeSongPickerOpen(false)}
        chatThemeId={activeThemeId}
        selectedTrack={activeThemeSong}
        onSelectTrack={(track) => {
          void handleSelectThemeSong(track);
        }}
        onRemoveTrack={() => {
          void handleRemoveThemeSong();
        }}
      />

      {/* 50 Mesaj Efekti Seçici (Büyüteç İkonundan Açılır) */}
      <MessageEffectsSheet
        open={effectsSheetOpen}
        draftText={draft}
        chatThemeId={activeThemeId}
        onClose={() => setEffectsSheetOpen(false)}
        onSendWithEffect={(ef) => {
          void handleSubmitTextOrEdit(ef);
        }}
      />

      {/* Mesaj Planlama Alt Sayfası (Gönder Butonuna Basılı Tutunca Açılır) */}
      <ScheduleMessageSheet
        open={scheduleSheetOpen}
        draftText={draft}
        chatThemeId={activeThemeId}
        onClose={() => setScheduleSheetOpen(false)}
        onConfirmSchedule={handleConfirmSchedule}
      />

      {/* Efekt Patlama Parçacık Katmanı */}
      {activeBurst && (
        <div key={activeBurst.id} className="reka-effect-burst-layer" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => {
            const p = activeBurst.particles[i % activeBurst.particles.length];
            const leftPct = 6 + ((i * 19 + 7) % 88);
            const delayMs = (i % 6) * 85;
            const sizePx = 20 + (i % 4) * 6;
            return (
              <span
                key={i}
                className="reka-effect-burst-particle"
                style={{
                  left: `${leftPct}%`,
                  animationDelay: `${delayMs}ms`,
                  fontSize: `${sizePx}px`,
                }}
              >
                {p}
              </span>
            );
          })}
        </div>
      )}

      {/* 30 sn Yuvarlak Görüntülü Not Kaydedici */}
      <VideoNoteRecorderModal
        open={videoNoteOpen}
        onClose={() => setVideoNoteOpen(false)}
        onSendVideoNote={handleSendVideoNote}
      />

      {/* Tek Gösterimlik Fotoğraf Görüntüleyici */}
      {viewOnceLightbox && (
        <div
          className="reka-view-once-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Tek gösterimlik fotoğraf"
          onClick={() => setViewOnceLightbox(null)}
        >
          <div className="reka-view-once-lb-top">
            <span className="reka-view-once-lb-title">
              ① Tek gösterimlik · {viewOnceLightbox.senderName}
            </span>
            <button
              type="button"
              className="reka-msg-icon-btn"
              style={{ color: '#f4f8fa' }}
              onClick={() => setViewOnceLightbox(null)}
              aria-label="Kapat"
            >
              <X size={22} />
            </button>
          </div>
          <img
            src={viewOnceLightbox.url}
            alt="Tek gösterimlik fotoğraf"
            className="reka-view-once-lb-img"
            draggable={false}
            onClick={(e) => e.stopPropagation()}
          />
          {viewOnceLightbox.caption && (
            <p className="reka-view-once-lb-caption">{viewOnceLightbox.caption}</p>
          )}
        </div>
      )}

      {/* Sohbet üst avatarından veya hikâye etiketinden açılan hikâye görüntüleyici */}
      {headerStoryGroups && headerStoryGroups.length > 0 && (
        <StoryViewerModal
          groups={headerStoryGroups}
          initialGroupIndex={0}
          onClose={() => setHeaderStoryGroups(null)}
          onStoriesChanged={() => {}}
        />
      )}

      {/* DM içindeki Paylaşılan Kartı Başka Sohbete Hızlı İlet */}
      {forwardContentTarget && (
        <ShareToChatSheet
          open={Boolean(forwardContentTarget)}
          contentType={forwardContentTarget.type}
          contentId={forwardContentTarget.id}
          titlePreview={
            forwardContentTarget.caption ||
            forwardContentTarget.title ||
            'Reka içeriği'
          }
          storySharePost={
            (forwardContentTarget.type === 'post' || forwardContentTarget.type === 'reel') &&
            forwardContentTarget.thumbnailUrl
              ? {
                  postId: forwardContentTarget.id,
                  authorUsername:
                    forwardContentTarget.authorUsername ||
                    forwardContentTarget.title.replace(/^@/, ''),
                  authorDisplayName:
                    forwardContentTarget.authorDisplayName ||
                    forwardContentTarget.authorUsername ||
                    'Reka',
                  authorAvatarUrl: forwardContentTarget.authorAvatarUrl || null,
                  mediaUrl: forwardContentTarget.thumbnailUrl,
                  mediaType: forwardContentTarget.mediaType || 'image',
                  coverUrl: forwardContentTarget.coverUrl || null,
                  isReks: Boolean(forwardContentTarget.isReks),
                  caption: forwardContentTarget.caption || '',
                  musicLabel: '',
                }
              : undefined
          }
          onClose={() => setForwardContentTarget(null)}
          onShared={(count) =>
            showToast(
              count > 1 ? `${count} sohbete iletildi.` : 'Sohbete iletildi.'
            )
          }
        />
      )}

      {/* Gönderi / Yorum Etiketinden Açılan Canlı Gönderi Kartı */}
      <BottomSheet
        open={Boolean(openedSharedPost)}
        onClose={() => {
          setOpenedSharedPost(null);
          setOpenedSharedCommentsPost(null);
        }}
        title="Gönderi"
      >
        {openedSharedPost && (
          <PostCard
            post={openedSharedPost}
            onOpenComments={(p) => setOpenedSharedCommentsPost(p)}
            onPostUpdated={(u) => setOpenedSharedPost(u)}
            onPostDeleted={() => setOpenedSharedPost(null)}
          />
        )}
      </BottomSheet>

      <CommentsSheet
        post={openedSharedCommentsPost}
        onClose={() => setOpenedSharedCommentsPost(null)}
        onCommentCountChange={(pid, delta) => {
          setOpenedSharedPost((prev) =>
            prev && prev.id === pid
              ? { ...prev, commentsCount: Math.max(0, prev.commentsCount + delta) }
              : prev
          );
        }}
      />

      {/* Not Etiketinden Açılan Not Önizleme Popup'ı */}
      {openedMentionNote && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setOpenedMentionNote(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="reka-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reka-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <RekaAvatar
                  src={openedMentionNote.senderAvatar}
                  displayName={openedMentionNote.senderName}
                  username={openedMentionNote.senderUsername}
                  size={40}
                />
                <div>
                  <strong>{openedMentionNote.senderName}</strong>
                  <small style={{ display: 'block', color: '#7D8D99' }}>
                    @{openedMentionNote.senderUsername} · Not Etiketi
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setOpenedMentionNote(null)}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>
            <div className="reka-note-popup-body">
              <p className="reka-note-popup-text">
                “{openedMentionNote.activeNote?.body || openedMentionNote.previewText}”
              </p>
              {openedMentionNote.musicLabel && (
                <div className="reka-empty-muted">🎵 {openedMentionNote.musicLabel}</div>
              )}
              <button
                type="button"
                className="reka-primary-full-btn"
                onClick={() => {
                  setOpenedMentionNote(null);
                  navigate('/messages');
                }}
              >
                Notlar şeridine git
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paylaşılan Çalma Listesi Önizleme Modalı */}
      {openedSharedPlaylist && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setOpenedSharedPlaylist(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Çalma listesi"
        >
          <div className="reka-modal-sheet reka-modal-sheet--tall" onClick={(e) => e.stopPropagation()}>
            <div className="reka-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {openedSharedPlaylist.cover_url ? (
                  <img
                    src={openedSharedPlaylist.cover_url}
                    alt=""
                    style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover' }}
                  />
                ) : (
                  <div className="reka-music-cover reka-music-cover--fallback">
                    <ListMusic size={20} />
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {openedSharedPlaylist.title}
                  </strong>
                  <small style={{ color: '#7D8D99' }}>
                    @{openedSharedPlaylist.owner_username || 'reka'} · {openedSharedPlaylist.items.length} şarkı
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setOpenedSharedPlaylist(null)}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>

            {!isGroup && other && openedSharedPlaylist.items.length > 0 && (
              <button
                type="button"
                className="reka-primary-full-btn"
                style={{ marginBottom: 10 }}
                onClick={() => {
                  const pl = openedSharedPlaylist;
                  setOpenedSharedPlaylist(null);
                  void startSharedPlaylist({
                    conversationId,
                    peer: {
                      id: other.user_id,
                      username: other.profile.username,
                      display_name: other.nickname || other.profile.display_name,
                      avatar_url: other.profile.resolvedAvatarUrl ?? null,
                    },
                    sourceMode: 'chat',
                    playlist: pl,
                    chatThemeId: activeThemeId,
                  });
                }}
              >
                ▶ Bu Listeyi Beraber Dinle
              </button>
            )}

            <div className="reka-share-list">
              {openedSharedPlaylist.items.map((item, idx) => (
                <div key={item.id} className="reka-share-row">
                  <div className="reka-share-row-info">
                    <strong>
                      {idx + 1}. {item.track.title}
                    </strong>
                    <span>
                      {item.track.artist} · {formatMusicTimeMs(item.track.durationMs)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Başkasının Stickerını Kendi Klasörüne Kaydetme Penceresi */}
      {saveStickerTarget && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setSaveStickerTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Sticker klasörüne kaydet"
        >
          <div className="reka-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reka-modal-header">
              <h3>Sticker Klasörüne Kaydet</h3>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setSaveStickerTarget(null)}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>
            <div className="reka-new-folder-row">
              <input
                type="text"
                className="reka-chat-input"
                placeholder="Yeni klasör oluştur..."
                value={newStickerFolderDraft}
                maxLength={28}
                onChange={(e) => setNewStickerFolderDraft(e.target.value)}
              />
              <button
                type="button"
                className="reka-pill-btn reka-pill-btn--primary"
                disabled={!newStickerFolderDraft.trim() || savingStickerToFolder}
                onClick={() => {
                  const name = newStickerFolderDraft.trim();
                  if (!name) return;
                  setSaveStickerPacks(saveCustomStickerPackName(user.id, name));
                  setNewStickerFolderDraft('');
                  void handleSaveMessageStickerToFolder(name);
                }}
              >
                Oluştur & Kaydet
              </button>
            </div>
            <div className="reka-share-list">
              {saveStickerPacks.map((packName) => (
                <button
                  key={packName}
                  type="button"
                  className="reka-context-item"
                  disabled={savingStickerToFolder}
                  onClick={() => void handleSaveMessageStickerToFolder(packName)}
                >
                  <FolderPlus size={18} />
                  <span>📁 {packName}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {chatStyleModalOpen && (
        <CreatorTextStyleModal
          title="Sohbet Yazı Stili, Renk & Efekt"
          sampleText={draft || 'Merhaba! Reka İçerik Üreticisi'}
          styleValue={chatTextStyle}
          onChange={setChatTextStyle}
          onClose={() => setChatStyleModalOpen(false)}
        />
      )}
    </MainLayout>
  );
}
