import {
  Archive,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Eye,
  Globe,
  Heart,
  Lock,
  MailOpen,
  Megaphone,
  MessageSquarePlus,
  Mic,
  Music,
  Palette,
  Pause,
  Pin,
  Play,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  SquarePen,
  Trash2,
  Type,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { MessagePrivacySettingsSheet } from '../components/messaging/MessagePrivacySettingsSheet';
import { CompactVoicePlayer } from '../components/messaging/CompactVoicePlayer';
import {
  PromptedVoiceRecorder,
  type CapturedVoicePayload,
  type PromptedVoiceRecorderHandle,
} from '../components/messaging/PromptedVoiceRecorder';
import { VideoNoteBubble } from '../components/messaging/VideoNoteBubble';
import { VideoNoteRecorderModal } from '../components/messaging/VideoNoteRecorderModal';
import { AccountSwitcherSheet } from '../components/social/AccountSwitcherSheet';
import { MainLayout } from '../components/social/MainLayout';
import { MentionSuggestionsBar } from '../components/social/MentionSuggestionsBar';
import { MentionText } from '../components/social/MentionText';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { hasCreatorFeatures } from '../services/creatorService';
import {
  createCreatorCommunity,
  fetchMyPendingCommunityInvites,
  MAX_CREATOR_COMMUNITY_MEMBERS,
  respondCommunityInvite,
  type PendingCommunityInvite,
} from '../services/creatorStudioService';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import { useMessaging } from '../context/MessagingContext';
import { useHorizontalSwipeNav } from '../hooks/useHorizontalSwipeNav';
import {
  CHAT_MEDIA_LIMITS,
  searchGifsAdapter,
  type GifSearchItem,
} from '../services/messagingAdapters';
import { BUILT_IN_STICKER_PACKS } from '../services/stickerCatalog';
import {
  getNoteColorTheme,
  getNoteColorThemesForUser,
  getNoteFontStyle,
  getNoteFontsForUser,
  getNoteRichMeta,
  hasRealMusicTrack,
} from '../utils/richNoteStyles';
import { CreatorTextStyleModal } from '../components/social/CreatorTextStylePicker';
import { stripCreatorTextStyle } from '../utils/creatorTextStyleCodec';
import {
  notifyAudioStarted,
  registerAudioPlayer,
  subscribeToInboxRealtime,
} from '../services/messagingRealtime';
import {
  blockChatUser,
  createGroupConversation,
  createOrGetDirectConversation,
  deleteMyNote,
  fetchActiveNotes,
  fetchConversationMessages,
  fetchInboxConversations,
  formatPresenceLabel,
  getCachedInbox,
  getCachedNotes,
  respondMessageRequest,
  sendChatMessage,
  submitChatReport,
  updateConversationMemberPrefs,
  uploadPublicNoteVideo,
  uploadPublicVoiceAudio,
  upsertMyNote,
} from '../services/messagingService';
import {
  getLikedNoteIds,
  toggleLikedNoteId,
} from '../services/offlineChatQueue';
import { searchProfiles, searchProfilesForMention } from '../services/socialService';
import type {
  ChatMessageItem,
  ConversationSummary,
  NoteItem,
  NoteMusicTrack,
} from '../types/messaging';
import type { ProfileSummary } from '../types/social';
import { formatRelativeTurkishTime, resolveAvatarUrl } from '../utils/socialUtils';

type InboxViewMode = 'inbox' | 'requests' | 'spam';
type InboxFilter = 'all' | 'unread' | 'archived';

const LONG_PRESS_MS = 430;

export function MessagesInboxScreen() {
  const { user, profile } = useAuth();
  const { settings, refreshSettings, syncUnreadFromList } = useMessaging();
  const navigate = useNavigate();
  const notePlayerId = useId();

  const [conversations, setConversations] = useState<ConversationSummary[]>(() =>
    user?.id ? getCachedInbox(user.id) || [] : []
  );
  const [notes, setNotes] = useState<NoteItem[]>(() =>
    user?.id ? getCachedNotes(user.id) || [] : []
  );
  const [loading, setLoading] = useState(() => !(user?.id && getCachedInbox(user.id)));
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<InboxViewMode>('inbox');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [query, setQuery] = useState('');
  const [searchedProfiles, setSearchedProfiles] = useState<ProfileSummary[]>([]);

  // Modallar
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [privacySheetOpen, setPrivacySheetOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeMode, setComposeMode] = useState<'direct' | 'group' | 'community'>('direct');
  const [composeSearch, setComposeSearch] = useState('');
  const [composeResults, setComposeResults] = useState<ProfileSummary[]>([]);
  const [composeGroupTitle, setComposeGroupTitle] = useState('');
  const [composeCommunityDesc, setComposeCommunityDesc] = useState('');
  const [composeCommunityPublic, setComposeCommunityPublic] = useState(true);
  const [composeGroupMembers, setComposeGroupMembers] = useState<ProfileSummary[]>([]);
  const [composeBusy, setComposeBusy] = useState(false);
  const [pendingCommunityInvites, setPendingCommunityInvites] = useState<PendingCommunityInvite[]>([]);
  const [inviteActionBusyId, setInviteActionBusyId] = useState<string | null>(null);

  // Notlar & Nota müzik / GIF / Sticker / Görüntülü Not / 20 Yazı Stili / Tema
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [noteAudience, setNoteAudience] = useState<'mutuals' | 'close_friends'>('mutuals');
  const [noteSelectedMusic, setNoteSelectedMusic] = useState<NoteMusicTrack | null>(null);
  const [noteMusicPickerOpen, setNoteMusicPickerOpen] = useState(false);
  const [noteFontId, setNoteFontId] = useState<string>('classic');
  const [noteThemeId, setNoteThemeId] = useState<string>('default');
  const [noteTextColor, setNoteTextColor] = useState<string | undefined>(undefined);
  const [noteTextEffect, setNoteTextEffect] = useState<string | undefined>(undefined);
  const [noteCreatorStyleOpen, setNoteCreatorStyleOpen] = useState(false);
  const [bubbleEditorOpen, setBubbleEditorOpen] = useState(false);
  const [draftBubbleThemeId, setDraftBubbleThemeId] = useState<string>('default');
  const [bubbleColorPage, setBubbleColorPage] = useState(0);
  const bubblePagerRef = useRef<HTMLDivElement | null>(null);
  const [noteGifUrl, setNoteGifUrl] = useState<string | null>(null);
  const [noteSticker, setNoteSticker] = useState<{ emoji: string; label: string; bg: string } | null>(null);
  const [noteVideoUrl, setNoteVideoUrl] = useState<string | null>(null);
  const [noteVideoDurationMs, setNoteVideoDurationMs] = useState<number>(0);
  const [noteVideoRecorderOpen, setNoteVideoRecorderOpen] = useState(false);
  const [noteVoiceUrl, setNoteVoiceUrl] = useState<string | null>(null);
  const [noteVoiceDurationMs, setNoteVoiceDurationMs] = useState<number>(0);
  const [noteVoiceWaveform, setNoteVoiceWaveform] = useState<number[] | null>(null);
  const [noteVoiceEffectLabel, setNoteVoiceEffectLabel] = useState<string | null>(null);
  const [noteVoiceRecorderOpen, setNoteVoiceRecorderOpen] = useState(false);
  const noteVoiceRecorderRef = useRef<PromptedVoiceRecorderHandle | null>(null);
  const [noteToolPanel, setNoteToolPanel] = useState<null | 'font' | 'theme' | 'gif' | 'sticker'>(null);
  const [noteGifQuery, setNoteGifQuery] = useState('');
  const [noteGifResults, setNoteGifResults] = useState<GifSearchItem[]>([]);
  const [noteGifLoading, setNoteGifLoading] = useState(false);
  const [noteStickerPackId, setNoteStickerPackId] = useState(BUILT_IN_STICKER_PACKS[0].id);
  const [noteSaving, setNoteSaving] = useState(false);

  const [activeNotePopup, setActiveNotePopup] = useState<NoteItem | null>(null);
  const [noteReplyText, setNoteReplyText] = useState('');
  const [noteAudioPlaying, setNoteAudioPlaying] = useState(false);
  const [noteMentionCandidates, setNoteMentionCandidates] = useState<ProfileSummary[]>([]);
  const [likedNoteIds, setLikedNoteIds] = useState<string[]>(() => getLikedNoteIds(user?.id));
  const [likingNote, setLikingNote] = useState(false);
  const noteAudioRef = useRef<HTMLAudioElement | null>(null);

  // Uzun basma menüsü & Ücretsiz okundu bilgisi göndermeden ön izleme
  const [menuConv, setMenuConv] = useState<ConversationSummary | null>(null);
  const [previewConv, setPreviewConv] = useState<ConversationSummary | null>(null);
  const [previewMessages, setPreviewMessages] = useState<ChatMessageItem[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Mesaj İstekleri çoklu seçim ("Düzenle")
  const [requestEditMode, setRequestEditMode] = useState(false);
  const [selectedReqIds, setSelectedReqIds] = useState<string[]>([]);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFiredRef = useRef(false);
  const inboxBusyRef = useRef(false);
  const inboxPendingRef = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2500);
  };

  const loadAll = useCallback(async () => {
    if (!user?.id) return;
    if (inboxBusyRef.current) {
      inboxPendingRef.current = true;
      return;
    }
    inboxBusyRef.current = true;
    setError(null);
    try {
      const [convList, noteList, commInvites] = await Promise.all([
        fetchInboxConversations(user.id),
        fetchActiveNotes(user.id).catch(() => []),
        fetchMyPendingCommunityInvites(user.id).catch(() => []),
      ]);
      setConversations(convList);
      setNotes(noteList);
      setPendingCommunityInvites(commInvites);
      syncUnreadFromList(convList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mesajlar yüklenemedi.');
    } finally {
      inboxBusyRef.current = false;
      setLoading(false);
      if (inboxPendingRef.current) {
        inboxPendingRef.current = false;
        void loadAll();
      }
    }
  }, [user?.id, syncUnreadFromList]);

  useEffect(() => {
    if (user?.id) {
      const cachedConvs = getCachedInbox(user.id);
      const cachedNotes = getCachedNotes(user.id);
      if (cachedConvs) {
        setConversations(cachedConvs);
        setLoading(false);
      } else {
        setLoading(true);
      }
      if (cachedNotes) setNotes(cachedNotes);
    }
    void loadAll();
  }, [user?.id, loadAll]);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToInboxRealtime(user.id, () => {
      void loadAll();
    });
  }, [user?.id, loadAll]);

  // Üst arama çubuğunda kullanıcı araması
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setSearchedProfiles([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfiles(clean, user?.id || '')
        .then((res) => setSearchedProfiles(res.filter((u) => u.id !== user?.id)))
        .catch(() => setSearchedProfiles([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, user?.id]);

  // Yeni sohbet modalında kullanıcı araması
  useEffect(() => {
    if (!composeOpen || composeSearch.trim().length < 2) {
      setComposeResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfiles(composeSearch.trim(), user?.id || '')
        .then((res) => setComposeResults(res.filter((u) => u.id !== user?.id)))
        .catch(() => setComposeResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [composeOpen, composeSearch, user?.id]);

  // Not müzik oynatıcı yaşam döngüsü (tek aktif ses koordinasyonu)
  const stopNoteAudio = useCallback(() => {
    if (noteAudioRef.current) {
      noteAudioRef.current.pause();
      noteAudioRef.current.currentTime = 0;
    }
    setNoteAudioPlaying(false);
  }, []);

  useEffect(() => {
    return registerAudioPlayer(notePlayerId, () => {
      noteAudioRef.current?.pause();
      setNoteAudioPlaying(false);
    });
  }, [notePlayerId]);

  useEffect(() => {
    setLikedNoteIds(getLikedNoteIds(user?.id));
  }, [user?.id]);

  // Not yazarken @kullaniciadi etiketleme önerileri
  useEffect(() => {
    if (!noteEditorOpen) {
      setNoteMentionCandidates([]);
      return;
    }
    const match = noteBody.match(/(?:^|\s)@([a-z0-9._]{1,24})$/i);
    if (!match) {
      setNoteMentionCandidates([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfilesForMention(match[1], 6)
        .then((res) => setNoteMentionCandidates(res.filter((u) => u.id !== user?.id)))
        .catch(() => setNoteMentionCandidates([]));
    }, 180);
    return () => clearTimeout(t);
  }, [noteEditorOpen, noteBody, user?.id]);

  // Not içinde GIF araması
  useEffect(() => {
    if (!noteEditorOpen || noteToolPanel !== 'gif') return;
    const t = window.setTimeout(() => {
      setNoteGifLoading(true);
      void searchGifsAdapter(noteGifQuery)
        .then((res) => setNoteGifResults(res.items))
        .finally(() => setNoteGifLoading(false));
    }, 240);
    return () => clearTimeout(t);
  }, [noteEditorOpen, noteToolPanel, noteGifQuery]);

  // Not açıldığında müzik ön izlemesi varsa otomatik çal, kapanınca durdur
  useEffect(() => {
    const previewUrl = activeNotePopup?.music_track?.previewUrl;
    if (!activeNotePopup || !previewUrl) {
      stopNoteAudio();
      return;
    }
    notifyAudioStarted(notePlayerId);
    if (!noteAudioRef.current) {
      noteAudioRef.current = new Audio();
      noteAudioRef.current.loop = true;
    }
    noteAudioRef.current.src = previewUrl;
    void noteAudioRef.current
      .play()
      .then(() => setNoteAudioPlaying(true))
      .catch(() => setNoteAudioPlaying(false));

    return () => {
      stopNoteAudio();
    };
  }, [activeNotePopup, notePlayerId, stopNoteAudio]);

  const inboxSwipe = useHorizontalSwipeNav({
    enabled:
      Boolean(user && profile) &&
      viewMode === 'inbox' &&
      !accountSheetOpen &&
      !privacySheetOpen &&
      !composeOpen &&
      !noteEditorOpen &&
      !noteMusicPickerOpen &&
      !bubbleEditorOpen &&
      !noteVideoRecorderOpen &&
      !activeNotePopup &&
      !menuConv &&
      !previewConv,
    onSwipeToLeftPage: () => navigate('/home', { state: { swipeEnter: 'from-left' } }),
    leftPageLabel: '← Ana menü',
  });

  if (!user || !profile) return null;

  const myNote = notes.find((n) => n.author_id === user.id) || null;
  const friendNotes = notes.filter((n) => n.author_id !== user.id);

  const incomingPendingRequests = conversations.filter(
    (c) => c.request && c.request.recipient_id === user.id && c.request.status === 'pending'
  );
  const spamRequests = conversations.filter(
    (c) => c.request && c.request.recipient_id === user.id && c.request.status === 'spam'
  );
  const mainConversations = conversations.filter((c) => {
    if (c.request && c.request.recipient_id === user.id && c.request.status !== 'accepted') {
      return false;
    }
    if (filter === 'archived') return c.myMember.is_archived;
    if (c.myMember.is_archived) return false;
    if (filter === 'unread') return c.unreadCount > 0;
    return true;
  });

  const filteredMain = mainConversations.filter((c) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    const title =
      c.kind === 'group'
        ? c.title
        : c.otherMember?.nickname || c.otherMember?.profile.display_name || '';
    const uname = c.otherMember?.profile.username || '';
    return (
      title.toLowerCase().includes(q) ||
      uname.toLowerCase().includes(q) ||
      c.last_message_preview.toLowerCase().includes(q) ||
      (c.localDraft || '').toLowerCase().includes(q)
    );
  });

  const openDirectWithUser = async (targetUserId: string) => {
    try {
      const convId = await createOrGetDirectConversation(targetUserId);
      setComposeOpen(false);
      navigate(`/messages/${convId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sohbet başlatılamadı.');
    }
  };

  const handleCreateGroup = async () => {
    if (composeGroupMembers.length === 0 || composeBusy) return;
    setComposeBusy(true);
    try {
      const id = await createGroupConversation(
        composeGroupTitle.trim() || 'Yeni Grup',
        composeGroupMembers.map((m) => m.id)
      );
      setComposeOpen(false);
      setComposeGroupMembers([]);
      setComposeGroupTitle('');
      navigate(`/messages/${id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grup oluşturulamadı.');
    } finally {
      setComposeBusy(false);
    }
  };

  const handleCreateCommunity = async () => {
    if (composeBusy) return;
    if (!composeGroupTitle.trim()) {
      showToast('Topluluk adı yazmalısın.');
      return;
    }
    setComposeBusy(true);
    try {
      const id = await createCreatorCommunity({
        title: composeGroupTitle.trim(),
        description: composeCommunityDesc.trim(),
        isPublic: composeCommunityPublic,
        memberIds: composeGroupMembers.map((m) => m.id),
      });
      setComposeOpen(false);
      setComposeGroupMembers([]);
      setComposeGroupTitle('');
      setComposeCommunityDesc('');
      setComposeCommunityPublic(true);
      navigate(`/messages/${id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Topluluk oluşturulamadı.');
    } finally {
      setComposeBusy(false);
    }
  };

  const handleRespondCommunityInvite = async (inviteId: string, accept: boolean) => {
    if (inviteActionBusyId) return;
    setInviteActionBusyId(inviteId);
    try {
      const convId = await respondCommunityInvite(inviteId, accept);
      setPendingCommunityInvites((prev) => prev.filter((x) => x.id !== inviteId));
      if (accept && convId) {
        showToast('Topluluğa katıldın!');
        navigate(`/messages/${convId}`);
      } else {
        showToast('Topluluk daveti reddedildi.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Davet işlenemedi.');
    } finally {
      setInviteActionBusyId(null);
    }
  };

  const openNoteEditor = () => {
    const rich = getNoteRichMeta(myNote?.music_track);
    const hasRealMusic = hasRealMusicTrack(myNote?.music_track) && !rich?.voiceNoteUrl;
    const existingText =
      myNote && !myNote.music_track?.musicOnly && !['🎵', '🎥', '🎙️', 'GIF'].includes(myNote.body)
        ? myNote.body
        : '';
    setNoteBody(rich?.videoNoteUrl ? '' : existingText);
    setNoteAudience(myNote?.audience || 'mutuals');
    setNoteSelectedMusic(hasRealMusic ? myNote?.music_track || null : null);
    setNoteFontId(rich?.fontId || 'classic');
    setNoteThemeId(rich?.themeId || 'default');
    setNoteTextColor(rich?.textColor || undefined);
    setNoteTextEffect(rich?.textEffect || undefined);
    setNoteGifUrl(rich?.gifUrl || null);
    setNoteSticker(
      rich?.stickerEmoji
        ? {
            emoji: rich.stickerEmoji,
            label: rich.stickerLabel || '',
            bg: rich.stickerBg || '#D9F1F7',
          }
        : null
    );
    setNoteVideoUrl(rich?.videoNoteUrl || null);
    setNoteVideoDurationMs(rich?.videoNoteDurationMs || 0);
    setNoteVoiceUrl(rich?.voiceNoteUrl || null);
    setNoteVoiceDurationMs(rich?.voiceNoteDurationMs || 0);
    setNoteVoiceWaveform(rich?.voiceNoteWaveform || null);
    setNoteVoiceEffectLabel(rich?.voiceEffectLabel || null);
    setNoteVoiceRecorderOpen(false);
    setNoteToolPanel(null);
    setNoteEditorOpen(true);
  };

  const handleSaveNote = async (voiceOverride?: {
    url: string;
    durationMs: number;
    waveform: number[];
    effectLabel?: string;
  }) => {
    const effectiveVoiceUrl = voiceOverride?.url ?? noteVoiceUrl;
    const effectiveVoiceDurationMs = voiceOverride?.durationMs ?? noteVoiceDurationMs;
    const effectiveVoiceWaveform = voiceOverride?.waveform ?? noteVoiceWaveform;
    const effectiveVoiceEffectLabel = voiceOverride?.effectLabel ?? noteVoiceEffectLabel;
    const hasVoice = Boolean(effectiveVoiceUrl);
    const hasVideo = Boolean(noteVideoUrl) && !hasVoice;
    // Kural: Sesli not ile şarkı aynı anda olamaz
    const effectiveMusic = hasVoice ? null : noteSelectedMusic;
    const hasAnyContent = Boolean(
      (!hasVideo && noteBody.trim()) ||
        effectiveMusic ||
        noteGifUrl ||
        noteSticker ||
        hasVideo ||
        hasVoice
    );
    if (!hasAnyContent || noteSaving) return;
    setNoteSaving(true);
    try {
      const richMeta = {
        fontId: noteFontId !== 'classic' ? noteFontId : undefined,
        themeId: noteThemeId !== 'default' ? noteThemeId : undefined,
        textColor: noteTextColor || undefined,
        textEffect: noteTextEffect && noteTextEffect !== 'none' ? noteTextEffect : undefined,
        gifUrl: noteGifUrl || undefined,
        stickerEmoji: noteSticker?.emoji || undefined,
        stickerLabel: noteSticker?.label || undefined,
        stickerBg: noteSticker?.bg || undefined,
        videoNoteUrl: hasVideo ? noteVideoUrl || undefined : undefined,
        videoNoteDurationMs: hasVideo ? noteVideoDurationMs || undefined : undefined,
        voiceNoteUrl: effectiveVoiceUrl || undefined,
        voiceNoteDurationMs: hasVoice ? effectiveVoiceDurationMs || undefined : undefined,
        voiceNoteWaveform:
          hasVoice && effectiveVoiceWaveform && effectiveVoiceWaveform.length > 0
            ? effectiveVoiceWaveform
            : undefined,
        voiceEffectLabel: hasVoice ? effectiveVoiceEffectLabel || undefined : undefined,
      };
      const hasRich = Object.values(richMeta).some((v) => v !== undefined);

      const finalTrack: NoteMusicTrack | null = effectiveMusic
        ? { ...effectiveMusic, richMeta: hasRich ? richMeta : undefined }
        : hasRich
          ? {
              id: '__rich_only__',
              title: '',
              artist: '',
              richMeta,
            }
          : null;

      await upsertMyNote({
        authorId: user.id,
        body: hasVideo ? '' : noteBody,
        audience: noteAudience,
        musicTrack: finalTrack,
      });
      setNoteVoiceRecorderOpen(false);
      setNoteEditorOpen(false);
      await loadAll();
      showToast(hasVoice ? 'Sesli notun 24 saatliğine paylaşıldı.' : 'Notun 24 saatliğine paylaşıldı.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Not kaydedilemedi.');
    } finally {
      setNoteSaving(false);
    }
  };

  const handleCompleteNoteVoice = async (payload: CapturedVoicePayload) => {
    const url = await uploadPublicVoiceAudio(user.id, payload.blob, payload.ext, 'note-voice');
    setNoteSelectedMusic(null);
    setNoteVideoUrl(null);
    setNoteVideoDurationMs(0);
    setNoteVoiceUrl(url);
    setNoteVoiceDurationMs(payload.durationMs);
    setNoteVoiceWaveform(payload.waveform);
    setNoteVoiceEffectLabel(payload.effectLabel || null);
    await handleSaveNote({
      url,
      durationMs: payload.durationMs,
      waveform: payload.waveform,
      effectLabel: payload.effectLabel,
    });
  };

  const toggleNotePopupAudio = (previewUrl?: string | null) => {
    if (!previewUrl) return;
    if (noteAudioPlaying) {
      noteAudioRef.current?.pause();
      setNoteAudioPlaying(false);
      return;
    }
    notifyAudioStarted(notePlayerId);
    if (!noteAudioRef.current) {
      noteAudioRef.current = new Audio();
      noteAudioRef.current.loop = true;
    }
    if (noteAudioRef.current.src !== previewUrl) {
      noteAudioRef.current.src = previewUrl;
    }
    void noteAudioRef.current
      .play()
      .then(() => setNoteAudioPlaying(true))
      .catch(() => setNoteAudioPlaying(false));
  };

  const handleLikeActiveNote = async () => {
    if (!activeNotePopup || activeNotePopup.author_id === user.id || likingNote) return;
    setLikingNote(true);
    try {
      const res = toggleLikedNoteId(user.id, activeNotePopup.id);
      setLikedNoteIds(res.ids);
      if (res.liked) {
        const convId = await createOrGetDirectConversation(activeNotePopup.author_id);
        await sendChatMessage({
          conversationId: convId,
          senderId: user.id,
          messageType: 'note_reply',
          body: '❤️ Notunu beğendi',
          metadata: {
            note_like: true,
            note_id: activeNotePopup.id,
            note_body:
              activeNotePopup.music_track?.musicOnly || activeNotePopup.body === '🎵'
                ? `♪ ${activeNotePopup.music_track?.title || 'Müzik notu'}`
                : activeNotePopup.body,
            note_author: activeNotePopup.author.username,
          },
        });
        showToast(`@${activeNotePopup.author.username} notunu beğendin ❤️`);
      } else {
        showToast('Not beğenisi kaldırıldı.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Not beğenilemedi.');
    } finally {
      setLikingNote(false);
    }
  };

  const handleReplyToNote = async () => {
    if (!activeNotePopup || !noteReplyText.trim()) return;
    try {
      const convId = await createOrGetDirectConversation(activeNotePopup.author_id);
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'note_reply',
        body: noteReplyText.trim(),
        metadata: {
          note_body: activeNotePopup.body,
          note_author: activeNotePopup.author.username,
        },
      });
      setNoteReplyText('');
      setActiveNotePopup(null);
      navigate(`/messages/${convId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Nota yanıt gönderilemedi.');
    }
  };

  const openFreePreview = async (conv: ConversationSummary) => {
    setMenuConv(null);
    setPreviewConv(conv);
    setPreviewLoading(true);
    try {
      // ÖNEMLİ: markMessagesRead KESİNLİKLE çağrılmaz -> okundu bilgisi gönderilmez!
      const { messages } = await fetchConversationMessages({
        conversationId: conv.id,
        userId: user.id,
        limit: 10,
      });
      setPreviewMessages(messages);
    } catch {
      setPreviewMessages([]);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleRowPointerDown = (conv: ConversationSummary) => {
    longPressFiredRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressFiredRef.current = true;
      setMenuConv(conv);
    }, LONG_PRESS_MS);
  };

  const clearRowPointer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleMemberPrefAction = async (
    conv: ConversationSummary,
    patch: Parameters<typeof updateConversationMemberPrefs>[2],
    msg: string
  ) => {
    setMenuConv(null);
    try {
      await updateConversationMemberPrefs(conv.id, user.id, patch);
      await loadAll();
      showToast(msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'İşlem başarısız.');
    }
  };

  const handleBatchRequestAction = async (action: 'accept' | 'decline' | 'spam') => {
    for (const cid of selectedReqIds) {
      await respondMessageRequest(cid, action).catch(() => {});
    }
    setSelectedReqIds([]);
    setRequestEditMode(false);
    await loadAll();
    showToast(
      action === 'accept'
        ? 'Seçilen istekler kabul edildi.'
        : action === 'spam'
          ? 'Seçilenler Spam klasörüne taşındı.'
          : 'Seçilen istekler silindi.'
    );
  };

  const renderConversationRow = (conv: ConversationSummary, isRequestList = false) => {
    const isGroup = conv.kind === 'group';
    const other = conv.otherMember;
    const displayName = isGroup
      ? conv.title || 'Grup Sohbeti'
      : other?.nickname || other?.profile.display_name || 'Reka Kullanıcısı';
    const isUnread = conv.unreadCount > 0;
    const isMuted =
      Boolean(conv.myMember.muted_messages_until) &&
      new Date(conv.myMember.muted_messages_until as string).getTime() > Date.now();
    const showPresence = Boolean(settings?.show_activity_status) && !isGroup && other?.presence;
    const isOnlineNow = Boolean(showPresence && other?.presence?.isOnlineNow);
    const presenceText = showPresence ? formatPresenceLabel(other?.presence) : '';
    const isSelected = selectedReqIds.includes(conv.id);

    return (
      <div
        key={conv.id}
        className={`reka-inbox-row ${isUnread ? 'reka-inbox-row--unread' : ''}`}
        onPointerDown={() => {
          if (!isRequestList) handleRowPointerDown(conv);
        }}
        onPointerUp={clearRowPointer}
        onPointerLeave={clearRowPointer}
        onPointerCancel={clearRowPointer}
        onContextMenu={(e) => {
          if (!isRequestList) {
            e.preventDefault();
            setMenuConv(conv);
          }
        }}
      >
        {isRequestList && requestEditMode && (
          <input
            type="checkbox"
            className="reka-req-checkbox"
            checked={isSelected}
            onChange={() =>
              setSelectedReqIds((prev) =>
                prev.includes(conv.id) ? prev.filter((x) => x !== conv.id) : [...prev, conv.id]
              )
            }
            aria-label={`${displayName} seç`}
          />
        )}

        <button
          type="button"
          className="reka-inbox-row-btn"
          onClick={() => {
            if (longPressFiredRef.current) {
              longPressFiredRef.current = false;
              return;
            }
            if (isRequestList && requestEditMode) {
              setSelectedReqIds((prev) =>
                prev.includes(conv.id) ? prev.filter((x) => x !== conv.id) : [...prev, conv.id]
              );
              return;
            }
            navigate(`/messages/${conv.id}`);
          }}
        >
          <div className="reka-inbox-avatar-wrap">
            <div
              className={`reka-avatar-ring-wrap ${
                conv.hasUnseenStory
                  ? 'reka-avatar-ring-wrap--unseen'
                  : conv.hasActiveStory
                    ? 'reka-avatar-ring-wrap--seen'
                    : ''
              }`}
            >
              <RekaAvatar
                src={isGroup ? conv.groupAvatarUrl : other?.profile.resolvedAvatarUrl}
                displayName={displayName}
                username={other?.profile.username || 'grup'}
                size={52}
              />
            </div>
            {isOnlineNow && <span className="reka-online-dot" aria-label="Şu anda aktif" />}
          </div>

          <div className="reka-inbox-meta">
            <div className="reka-inbox-top-line">
              <strong className="reka-inbox-name reka-inline-name-with-tick">
                {conv.myMember.is_pinned && <Pin size={12} className="reka-pin-inline" />}
                <span>{displayName}</span>
                {!isGroup && other?.profile.username && (
                  <CreatorTickBadge
                    username={other.profile.username}
                    accountType={other.profile.account_type}
                    size={14}
                  />
                )}
              </strong>
              <span className="reka-inbox-time">
                {formatRelativeTurkishTime(conv.last_message_at)}
              </span>
            </div>

            <div className="reka-inbox-bottom-line">
              <span className="reka-inbox-preview">
                {conv.localDraft ? (
                  <>
                    <span className="reka-draft-tag">Taslak:</span> {conv.localDraft}
                  </>
                ) : conv.last_message_preview ? (
                  stripCreatorTextStyle(conv.last_message_preview)
                ) : presenceText ? (
                  presenceText
                ) : (
                  'Yeni sohbet'
                )}
              </span>

              <div className="reka-inbox-badges">
                {isMuted && <BellOff size={13} className="reka-muted-icon" aria-label="Sessize alındı" />}
                {isUnread && (
                  <span className="reka-unread-dot" aria-label={`${conv.unreadCount} okunmamış mesaj`} />
                )}
              </div>
            </div>
          </div>
        </button>

        {isRequestList && !requestEditMode && (
          <div className="reka-req-inline-actions">
            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--primary"
              onClick={() => {
                void respondMessageRequest(conv.id, 'accept').then(() => {
                  void loadAll();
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
                void respondMessageRequest(conv.id, 'decline').then(() => {
                  void loadAll();
                  showToast('İstek silindi.');
                });
              }}
            >
              Sil
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <MainLayout>
      {inboxSwipe.activeHint && (
        <div
          className={`reka-swipe-edge-pill reka-swipe-edge-pill--${inboxSwipe.activeHint.side} ${
            inboxSwipe.activeHint.ready ? 'reka-swipe-edge-pill--ready' : ''
          }`}
          aria-hidden="true"
        >
          {inboxSwipe.activeHint.label}
        </div>
      )}
      <div
        className={`reka-msg-shell ${inboxSwipe.swipeClassName}`}
        style={inboxSwipe.swipeStyle}
        {...inboxSwipe.touchHandlers}
      >
        {viewMode === 'inbox' ? (
          <>
            {/* Üst çubuk: Ana sayfaya geri dön + Hesap değiştirici + Gizlilik ayarları + Yeni sohbet */}
            <header className="reka-inbox-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button
                  type="button"
                  className="reka-msg-icon-btn"
                  onClick={() => navigate('/home')}
                  aria-label="Ana akışa dön"
                >
                  <ArrowLeft size={20} />
                </button>
                <button
                  type="button"
                  className="reka-account-trigger"
                  onClick={() => setAccountSheetOpen(true)}
                  aria-label="Hesap değiştir"
                >
                  <span>{profile.username}</span>
                  <ChevronDown size={18} />
                </button>
              </div>

              <div className="reka-inbox-header-actions">
                <button
                  type="button"
                  className="reka-msg-icon-btn"
                  onClick={() => {
                    setPrivacySheetOpen(true);
                  }}
                  aria-label="Mesaj gizlilik ayarları"
                >
                  <Settings size={20} />
                </button>
                <button
                  type="button"
                  className="reka-msg-icon-btn"
                  onClick={() => {
                    setComposeMode('direct');
                    setComposeSearch('');
                    setComposeOpen(true);
                  }}
                  aria-label="Yeni sohbet oluştur"
                >
                  <SquarePen size={20} />
                </button>
              </div>
            </header>

            {/* Arama alanı */}
            <div className="reka-inbox-search-wrap">
              <div className="reka-tray-search-box">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Mesajlarda ve kişilerde ara..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="reka-clear-input-btn"
                    onClick={() => setQuery('')}
                    aria-label="Aramayı temizle"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {toast && (
              <div className="reka-inline-banner" role="status">
                {toast}
              </div>
            )}

            {error && (
              <div className="reka-inline-banner reka-inline-banner--error" role="alert">
                {error}
              </div>
            )}

            {/* Üst Notlar & Profil Şeridi (Büyütülmüş okunabilir notlar, Harita olmadan) */}
            {!query.trim() && (
              <section className="reka-notes-strip" aria-label="Notlar ve aktif kişiler">
                {/* Notun */}
                {(() => {
                  const myRich = getNoteRichMeta(myNote?.music_track);
                  const myTheme = getNoteColorTheme(myRich?.themeId);
                  const myFont = getNoteFontStyle(
                    myRich?.fontId,
                    myRich?.textEffect,
                    myRich?.textColor
                  );
                  const myHasMusic = hasRealMusicTrack(myNote?.music_track);
                  return (
                    <button
                      type="button"
                      className="reka-note-tile"
                      onClick={() => {
                        if (
                          myNote &&
                          (myHasMusic ||
                            myRich?.videoNoteUrl ||
                            myRich?.voiceNoteUrl ||
                            myRich?.gifUrl ||
                            myRich?.stickerEmoji)
                        ) {
                          setNoteReplyText('');
                          setActiveNotePopup(myNote);
                        } else {
                          openNoteEditor();
                        }
                      }}
                    >
                      <div
                        className="reka-note-bubble"
                        style={
                          myNote
                            ? {
                                background: myTheme.bg,
                                color: myTheme.text,
                                borderColor: myTheme.border,
                              }
                            : undefined
                        }
                      >
                        {myNote ? (
                          <>
                            {myHasMusic && myNote.music_track && (
                              <span className="reka-note-music-mini" style={{ color: myTheme.text }}>
                                <Music size={12} /> {myNote.music_track.title}
                              </span>
                            )}
                            {myRich?.gifUrl && (
                              <img src={myRich.gifUrl} alt="GIF not" className="reka-note-mini-gif" />
                            )}
                            {myRich?.stickerEmoji && (
                              <span className="reka-note-mini-sticker">
                                {myRich.stickerEmoji} {myRich.stickerLabel}
                              </span>
                            )}
                            {myRich?.videoNoteUrl && !myHasMusic && (
                              <span className="reka-note-music-mini" style={{ color: myTheme.text }}>
                                <Video size={12} /> Görüntülü not
                              </span>
                            )}
                            {myRich?.voiceNoteUrl && !myHasMusic && (
                              <span className="reka-note-music-mini" style={{ color: myTheme.text }}>
                                <Mic size={12} /> Sesli not
                              </span>
                            )}
                            {!myNote.music_track?.musicOnly && !['🎵', '🎥', '🎙️', 'GIF'].includes(myNote.body) ? (
                              <span
                                className="reka-note-body-text"
                                style={{ color: myTheme.text, ...myFont }}
                              >
                                {myNote.body}
                              </span>
                            ) : myHasMusic && myNote.music_track ? (
                              <span className="reka-note-artist-mini">{myNote.music_track.artist}</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="reka-note-placeholder">Not bırak...</span>
                        )}
                      </div>
                      <div className="reka-note-avatar-wrap">
                        {myRich?.videoNoteUrl ? (
                          <div className="reka-note-video-avatar-ring">
                            <video
                              src={myRich.videoNoteUrl}
                              muted
                              playsInline
                              autoPlay
                              loop
                              preload="auto"
                              className="reka-note-video-avatar"
                            />
                            <span className="reka-note-video-play-badge" aria-hidden="true">
                              <Play size={11} fill="currentColor" />
                            </span>
                          </div>
                        ) : (
                          <RekaAvatar
                            src={resolveAvatarUrl(profile)}
                            displayName={profile.display_name}
                            username={profile.username}
                            size={70}
                          />
                        )}
                      </div>
                      <span className="reka-note-name">Notun</span>
                    </button>
                  );
                })()}

                {/* Arkadaş Notları */}
                {friendNotes.map((n) => {
                  const isLikedByMe = likedNoteIds.includes(n.id);
                  const nRich = getNoteRichMeta(n.music_track);
                  const nTheme = getNoteColorTheme(nRich?.themeId);
                  const nFont = getNoteFontStyle(
                    nRich?.fontId,
                    nRich?.textEffect,
                    nRich?.textColor
                  );
                  const nHasMusic = hasRealMusicTrack(n.music_track);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      className="reka-note-tile"
                      onClick={() => {
                        setNoteReplyText('');
                        setActiveNotePopup(n);
                      }}
                    >
                      <div
                        className="reka-note-bubble"
                        style={{
                          background: nTheme.bg,
                          color: nTheme.text,
                          borderColor: nTheme.border,
                        }}
                      >
                        {nHasMusic && n.music_track && (
                          <span className="reka-note-music-mini" style={{ color: nTheme.text }}>
                            <Music size={12} /> {n.music_track.title}
                          </span>
                        )}
                        {nRich?.gifUrl && (
                          <img src={nRich.gifUrl} alt="GIF not" className="reka-note-mini-gif" />
                        )}
                        {nRich?.stickerEmoji && (
                          <span className="reka-note-mini-sticker">
                            {nRich.stickerEmoji} {nRich.stickerLabel}
                          </span>
                        )}
                        {nRich?.videoNoteUrl && !nHasMusic && (
                          <span className="reka-note-music-mini" style={{ color: nTheme.text }}>
                            <Video size={12} /> Görüntülü not
                          </span>
                        )}
                        {nRich?.voiceNoteUrl && !nHasMusic && (
                          <span className="reka-note-music-mini" style={{ color: nTheme.text }}>
                            <Mic size={12} /> Sesli not
                          </span>
                        )}
                        {!n.music_track?.musicOnly && !['🎵', '🎥', '🎙️', 'GIF'].includes(n.body) ? (
                          <span
                            className="reka-note-body-text"
                            style={{ color: nTheme.text, ...nFont }}
                          >
                            {n.body}
                          </span>
                        ) : nHasMusic && n.music_track ? (
                          <span className="reka-note-artist-mini">{n.music_track.artist}</span>
                        ) : null}
                        {isLikedByMe && (
                          <span className="reka-note-liked-mini" aria-label="Beğendin">
                            ❤️
                          </span>
                        )}
                      </div>
                      <div className="reka-note-avatar-wrap">
                        {nRich?.videoNoteUrl ? (
                          <div className="reka-note-video-avatar-ring">
                            <video
                              src={nRich.videoNoteUrl}
                              muted
                              playsInline
                              autoPlay
                              loop
                              preload="auto"
                              className="reka-note-video-avatar"
                            />
                            <span className="reka-note-video-play-badge" aria-hidden="true">
                              <Play size={11} fill="currentColor" />
                            </span>
                          </div>
                        ) : (
                          <div
                            className={`reka-avatar-ring-wrap ${
                              n.hasActiveStory ? 'reka-avatar-ring-wrap--unseen' : ''
                            }`}
                          >
                            <RekaAvatar
                              src={n.author.resolvedAvatarUrl}
                              displayName={n.author.display_name}
                              username={n.author.username}
                              size={70}
                            />
                          </div>
                        )}
                        {Boolean(settings?.show_activity_status) && n.isOnlineNow && (
                          <span className="reka-online-dot" />
                        )}
                      </div>
                      <span className="reka-note-name reka-inline-name-with-tick">
                        <span>{n.author.display_name}</span>
                        <CreatorTickBadge
                          username={n.author.username}
                          accountType={n.author.account_type}
                          size={12}
                        />
                      </span>
                    </button>
                  );
                })}
              </section>
            )}

            {/* Bekleyen Topluluk Davetleri (yalnızca davet varsa) */}
            {pendingCommunityInvites.length > 0 && (
              <section className="reka-inbox-invites-card" aria-label="Topluluk davetleri">
                <div className="reka-inbox-invites-head">
                  <Megaphone size={15} />
                  <span>Topluluk Davetleri ({pendingCommunityInvites.length})</span>
                </div>
                <div className="reka-inbox-invites-list">
                  {pendingCommunityInvites.map((inv) => (
                    <div key={inv.id} className="reka-inbox-invite-row">
                      <div className="reka-inbox-invite-info">
                        <strong>{inv.community_title}</strong>
                        <span>
                          @{inv.inviter_username} seni topluluğuna davet etti
                        </span>
                      </div>
                      <div className="reka-inbox-invite-actions">
                        <button
                          type="button"
                          className="reka-pill-btn reka-pill-btn--primary"
                          disabled={inviteActionBusyId === inv.id}
                          onClick={() => void handleRespondCommunityInvite(inv.id, true)}
                        >
                          Katıl
                        </button>
                        <button
                          type="button"
                          className="reka-pill-btn"
                          disabled={inviteActionBusyId === inv.id}
                          onClick={() => void handleRespondCommunityInvite(inv.id, false)}
                        >
                          Reddet
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Bölüm başlığı: Mesajlar · Filtreler · İstekler */}
            <div className="reka-inbox-section-bar">
              <div className="reka-inbox-filter-pills">
                <button
                  type="button"
                  className={`reka-filter-chip ${filter === 'all' ? 'reka-filter-chip--active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  Mesajlar
                </button>
                <button
                  type="button"
                  className={`reka-filter-chip ${filter === 'unread' ? 'reka-filter-chip--active' : ''}`}
                  onClick={() => setFilter('unread')}
                >
                  Okunmamış
                </button>
                <button
                  type="button"
                  className={`reka-filter-chip ${filter === 'archived' ? 'reka-filter-chip--active' : ''}`}
                  onClick={() => setFilter('archived')}
                >
                  Arşiv
                </button>
              </div>

              <button
                type="button"
                className="reka-requests-link"
                onClick={() => {
                  setRequestEditMode(false);
                  setSelectedReqIds([]);
                  setViewMode('requests');
                }}
              >
                İstekler
                {incomingPendingRequests.length > 0 && (
                  <span className="reka-req-count-badge">{incomingPendingRequests.length}</span>
                )}
              </button>
            </div>

            {/* Kişi arama sonuçları */}
            {query.trim().length >= 2 && searchedProfiles.length > 0 && (
              <div className="reka-inbox-search-users">
                <div className="reka-emoji-section-title">Kişilerle yeni sohbet başlat</div>
                {searchedProfiles.slice(0, 5).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="reka-share-row reka-share-row--btn"
                    onClick={() => void openDirectWithUser(u.id)}
                  >
                    <RekaAvatar
                      src={u.resolvedAvatarUrl}
                      displayName={u.display_name}
                      username={u.username}
                      size={40}
                    />
                    <div className="reka-share-row-info">
                      <strong className="reka-inline-name-with-tick">
                        {u.display_name}
                        <CreatorTickBadge
                          username={u.username}
                          accountType={u.account_type}
                          size={14}
                        />
                      </strong>
                      <span>@{u.username}</span>
                    </div>
                    <MessageSquarePlus size={18} />
                  </button>
                ))}
              </div>
            )}

            {/* Sohbet listesi */}
            <div className="reka-inbox-list">
              {loading ? (
                <div className="reka-empty-muted">Sohbetler yükleniyor...</div>
              ) : filteredMain.length === 0 ? (
                <div className="reka-inbox-empty">
                  <div className="reka-inbox-empty-circle">
                    <Send size={26} />
                  </div>
                  <h3>
                    {filter === 'archived'
                      ? 'Arşivlenmiş sohbet yok'
                      : filter === 'unread'
                        ? 'Okunmamış sohbet yok'
                        : 'Henüz bir sohbetin yok'}
                  </h3>
                  <p>
                    Sağ üstteki yeni sohbet simgesinden bir arkadaşınla birebir sohbet veya grup
                    başlatabilirsin.
                  </p>
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--primary"
                    onClick={() => {
                      setComposeMode('direct');
                      setComposeOpen(true);
                    }}
                  >
                    Yeni sohbet başlat
                  </button>
                </div>
              ) : (
                filteredMain.map((c) => renderConversationRow(c))
              )}
            </div>
          </>
        ) : (
          /* MESAJ İSTEKLERİ & SPAM EKRANI (Referans Görsel 10) */
          <div className="reka-requests-view">
            <header className="reka-inbox-header">
              <div className="reka-req-head-left">
                <button
                  type="button"
                  className="reka-msg-icon-btn"
                  onClick={() => {
                    if (viewMode === 'spam') {
                      setViewMode('requests');
                    } else {
                      setViewMode('inbox');
                    }
                    setRequestEditMode(false);
                    setSelectedReqIds([]);
                  }}
                  aria-label="Geri"
                >
                  <ArrowLeft size={20} />
                </button>
                <h2>{viewMode === 'spam' ? 'Spam İstekleri' : 'Mesaj İstekleri'}</h2>
              </div>

              {(viewMode === 'requests' ? incomingPendingRequests : spamRequests).length > 0 && (
                <button
                  type="button"
                  className="reka-text-action-btn"
                  onClick={() => {
                    setRequestEditMode((v) => !v);
                    setSelectedReqIds([]);
                  }}
                >
                  {requestEditMode ? 'Bitti' : 'Düzenle'}
                </button>
              )}
            </header>

            {viewMode === 'requests' && (
              <>
                <div className="reka-req-info-box">
                  Sen isteği kabul edene kadar karşı taraf mesajını okuduğunu göremez ve fotoğraf,
                  video, sesli mesaj ya da arama gönderemez.
                </div>

                <button
                  type="button"
                  className="reka-spam-folder-row"
                  onClick={() => setViewMode('spam')}
                >
                  <span className="reka-spam-folder-left">
                    <ShieldAlert size={19} />
                    <span>Spam ({spamRequests.length})</span>
                  </span>
                  <ChevronRight size={18} />
                </button>
              </>
            )}

            {requestEditMode && selectedReqIds.length > 0 && (
              <div className="reka-batch-req-bar">
                <span>{selectedReqIds.length} seçili</span>
                <div className="reka-segmented-row">
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--primary"
                    onClick={() => void handleBatchRequestAction('accept')}
                  >
                    Kabul et
                  </button>
                  <button
                    type="button"
                    className="reka-pill-btn"
                    onClick={() => void handleBatchRequestAction('spam')}
                  >
                    Spam
                  </button>
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--danger"
                    onClick={() => void handleBatchRequestAction('decline')}
                  >
                    Sil
                  </button>
                </div>
              </div>
            )}

            <div className="reka-inbox-list">
              {(viewMode === 'requests' ? incomingPendingRequests : spamRequests).length === 0 ? (
                <div className="reka-inbox-empty">
                  <div className="reka-inbox-empty-circle">
                    <MailOpen size={28} />
                  </div>
                  <h3>
                    {viewMode === 'spam'
                      ? 'Spam klasörü boş'
                      : 'Henüz hiç mesaj isteği yok'}
                  </h3>
                  <p>
                    Mesaj isteklerini kimlerin gönderebileceğini mesaj gizlilik ayarlarından
                    belirleyebilirsin.
                  </p>
                  <button
                    type="button"
                    className="reka-pill-btn"
                    onClick={() => {
                      setPrivacySheetOpen(true);
                    }}
                  >
                    Mesaj isteği ayarlarını aç
                  </button>
                </div>
              ) : (
                (viewMode === 'requests' ? incomingPendingRequests : spamRequests).map((c) =>
                  renderConversationRow(c, true)
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Uzun basma menüsü (Referans Görsel 1 — Reka'da ücretsiz ön izleme dahil!) */}
      {menuConv && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setMenuConv(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Sohbet seçenekleri"
        >
          <div className="reka-context-menu" onClick={(e) => e.stopPropagation()}>
            <div className="reka-context-header">
              <strong>
                {menuConv.kind === 'group'
                  ? menuConv.title || 'Grup Sohbeti'
                  : menuConv.otherMember?.nickname ||
                    menuConv.otherMember?.profile.display_name ||
                    'Sohbet'}
              </strong>
              <span>Okundu bilgisi göndermeden ön izleme Reka’da ücretsizdir.</span>
            </div>

            <button
              type="button"
              className="reka-context-item"
              onClick={() => void openFreePreview(menuConv)}
            >
              <Eye size={18} />
              <span>Önizlemeyi gör (okundu gitmez)</span>
            </button>

            <button
              type="button"
              className="reka-context-item"
              onClick={() =>
                void handleMemberPrefAction(
                  menuConv,
                  { is_pinned: !menuConv.myMember.is_pinned },
                  menuConv.myMember.is_pinned ? 'Sabitleme kaldırıldı.' : 'Sohbet sabitlendi.'
                )
              }
            >
              <Pin size={18} />
              <span>{menuConv.myMember.is_pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}</span>
            </button>

            <button
              type="button"
              className="reka-context-item"
              onClick={() =>
                void handleMemberPrefAction(
                  menuConv,
                  {
                    marked_unread: menuConv.unreadCount === 0,
                    last_read_at:
                      menuConv.unreadCount > 0 ? new Date().toISOString() : menuConv.myMember.last_read_at,
                  },
                  menuConv.unreadCount > 0
                    ? 'Okundu olarak işaretlendi.'
                    : 'Okunmadı olarak işaretlendi (önceki görüldü bilgisi geri çekilmez).'
                )
              }
            >
              <CheckCheck size={18} />
              <span>
                {menuConv.unreadCount > 0 ? 'Okundu olarak işaretle' : 'Okunmadı olarak işaretle'}
              </span>
            </button>

            <button
              type="button"
              className="reka-context-item"
              onClick={() =>
                void handleMemberPrefAction(
                  menuConv,
                  { is_archived: !menuConv.myMember.is_archived },
                  menuConv.myMember.is_archived ? 'Arşivden çıkarıldı.' : 'Arşivlendi.'
                )
              }
            >
              <Archive size={18} />
              <span>{menuConv.myMember.is_archived ? 'Arşivden çıkar' : 'Arşivle'}</span>
            </button>

            <button
              type="button"
              className="reka-context-item"
              onClick={() => {
                const currentlyMuted =
                  Boolean(menuConv.myMember.muted_messages_until) &&
                  new Date(menuConv.myMember.muted_messages_until as string).getTime() > Date.now();
                void handleMemberPrefAction(
                  menuConv,
                  {
                    muted_messages_until: currentlyMuted
                      ? null
                      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                  },
                  currentlyMuted ? 'Mesaj bildirimleri açıldı.' : 'Mesaj bildirimleri sessize alındı.'
                );
              }}
            >
              <BellOff size={18} />
              <span>
                {menuConv.myMember.muted_messages_until &&
                new Date(menuConv.myMember.muted_messages_until).getTime() > Date.now()
                  ? 'Mesaj sesini aç'
                  : 'Mesajları sessize al'}
              </span>
            </button>

            <button
              type="button"
              className="reka-context-item"
              onClick={() => {
                const currentlyMuted =
                  Boolean(menuConv.myMember.muted_calls_until) &&
                  new Date(menuConv.myMember.muted_calls_until as string).getTime() > Date.now();
                void handleMemberPrefAction(
                  menuConv,
                  {
                    muted_calls_until: currentlyMuted
                      ? null
                      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                  },
                  currentlyMuted ? 'Arama bildirimleri açıldı.' : 'Arama bildirimleri sessize alındı.'
                );
              }}
            >
              <Bell size={18} />
              <span>
                {menuConv.myMember.muted_calls_until &&
                new Date(menuConv.myMember.muted_calls_until).getTime() > Date.now()
                  ? 'Arama sesini aç'
                  : 'Aramaları sessize al'}
              </span>
            </button>

            <button
              type="button"
              className="reka-context-item reka-context-item--danger"
              onClick={() =>
                void handleMemberPrefAction(
                  menuConv,
                  { deleted_before_at: new Date().toISOString(), is_pinned: false },
                  'Sohbet senin listenden silindi.'
                )
              }
            >
              <Trash2 size={18} />
              <span>Sohbeti benim listemden sil</span>
            </button>
          </div>
        </div>
      )}

      {/* Ücretsiz okundu bilgisi göndermeden ön izleme penceresi */}
      {previewConv && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setPreviewConv(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Sohbet ön izleme"
        >
          <div className="reka-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reka-modal-header">
              <div>
                <h3>
                  {previewConv.kind === 'group'
                    ? previewConv.title
                    : previewConv.otherMember?.nickname ||
                      previewConv.otherMember?.profile.display_name}
                </h3>
                <small style={{ color: '#7D8D99' }}>
                  Ön izleme modu · Karşı tarafa görüldü bilgisi gönderilmedi
                </small>
              </div>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setPreviewConv(null)}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>
            <div className="reka-preview-messages">
              {previewLoading ? (
                <div className="reka-empty-muted">Yükleniyor...</div>
              ) : previewMessages.length === 0 ? (
                <div className="reka-empty-muted">Gösterilecek mesaj yok.</div>
              ) : (
                previewMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`reka-preview-bubble ${
                      m.sender_id === user.id ? 'reka-preview-bubble--own' : ''
                    }`}
                  >
                    {m.unsent_at ? (
                      <em>Bu mesaj geri alındı</em>
                    ) : (
                      <span>{m.body || `[${m.message_type}]`}</span>
                    )}
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              className="reka-primary-full-btn"
              onClick={() => {
                const id = previewConv.id;
                setPreviewConv(null);
                navigate(`/messages/${id}`);
              }}
            >
              Sohbeti aç
            </button>
          </div>
        </div>
      )}

      {/* Yeni Sohbet / Yeni Grup Modalı */}
      {composeOpen && (
        <div className="reka-modal-backdrop" role="dialog" aria-modal="true" aria-label="Yeni sohbet">
          <div className="reka-modal-sheet reka-modal-sheet--tall">
            <div className="reka-modal-header">
              <div className="reka-segmented-row">
                <button
                  type="button"
                  className={`reka-pill-btn ${composeMode === 'direct' ? 'reka-pill-btn--primary' : ''}`}
                  onClick={() => setComposeMode('direct')}
                >
                  Birebir Sohbet
                </button>
                <button
                  type="button"
                  className={`reka-pill-btn ${composeMode === 'group' ? 'reka-pill-btn--primary' : ''}`}
                  onClick={() => setComposeMode('group')}
                >
                  <Users size={14} />
                  <span>Grup ({CHAT_MEDIA_LIMITS.MAX_GROUP_MEMBERS})</span>
                </button>
                {hasCreatorFeatures(profile) && (
                  <button
                    type="button"
                    className={`reka-pill-btn ${composeMode === 'community' ? 'reka-pill-btn--primary' : ''}`}
                    onClick={() => setComposeMode('community')}
                  >
                    <Megaphone size={14} />
                    <span>Topluluk ({MAX_CREATOR_COMMUNITY_MEMBERS})</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setComposeOpen(false)}
                aria-label="Kapat"
              >
                <X size={19} />
              </button>
            </div>

            {(composeMode === 'group' || composeMode === 'community') && (
              <input
                type="text"
                className="reka-chat-input"
                placeholder={composeMode === 'community' ? 'Topluluk adı...' : 'Grup adı...'}
                value={composeGroupTitle}
                onChange={(e) => setComposeGroupTitle(e.target.value)}
                style={{ marginBottom: 10, width: '100%' }}
              />
            )}

            {composeMode === 'community' && (
              <div className="reka-community-compose-box">
                <input
                  type="text"
                  className="reka-chat-input"
                  placeholder="Topluluk açıklaması (isteğe bağlı)..."
                  value={composeCommunityDesc}
                  onChange={(e) => setComposeCommunityDesc(e.target.value)}
                  style={{ width: '100%', marginBottom: 8 }}
                />
                <button
                  type="button"
                  className={`reka-community-public-toggle ${composeCommunityPublic ? 'is-public' : ''}`}
                  onClick={() => setComposeCommunityPublic((v) => !v)}
                >
                  {composeCommunityPublic ? <Globe size={15} /> : <Lock size={15} />}
                  <div className="reka-community-public-toggle-text">
                    <strong>
                      {composeCommunityPublic ? 'Herkese Açık Topluluk' : 'Yalnızca Davetle Katılım'}
                    </strong>
                    <span>
                      {composeCommunityPublic
                        ? 'Keşfet ve profilinde “Topluluğa Katıl” butonuyla görünür.'
                        : 'Sadece davet gönderdiğin kişiler katılabilir.'}
                    </span>
                  </div>
                </button>
                <p className="reka-community-compose-hint">
                  Maks. {MAX_CREATOR_COMMUNITY_MEMBERS} üye · Sadece kurucu ve yetki verdiği yöneticiler mesaj gönderebilir.
                </p>
              </div>
            )}

            <div className="reka-tray-search-box" style={{ marginBottom: 10 }}>
              <Search size={16} />
              <input
                type="search"
                placeholder={
                  composeMode === 'community'
                    ? 'Başlangıçta davet etmek istediğin kişileri ara (isteğe bağlı)...'
                    : 'Kullanıcı adı veya isim ara...'
                }
                value={composeSearch}
                onChange={(e) => setComposeSearch(e.target.value)}
                autoFocus
              />
            </div>

            {(composeMode === 'group' || composeMode === 'community') &&
              composeGroupMembers.length > 0 && (
                <div className="reka-selected-chips">
                  {composeGroupMembers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="reka-pill-btn reka-pill-btn--primary"
                      onClick={() =>
                        setComposeGroupMembers((prev) => prev.filter((x) => x.id !== m.id))
                      }
                    >
                      @{m.username} <X size={12} />
                    </button>
                  ))}
                </div>
              )}

            <div className="reka-share-list">
              {composeResults.map((u) => {
                const picked = composeGroupMembers.some((m) => m.id === u.id);
                const maxOther =
                  composeMode === 'community'
                    ? MAX_CREATOR_COMMUNITY_MEMBERS - 1
                    : CHAT_MEDIA_LIMITS.MAX_GROUP_MEMBERS - 1;
                return (
                  <div key={u.id} className="reka-share-row">
                    <RekaAvatar
                      src={u.resolvedAvatarUrl}
                      displayName={u.display_name}
                      username={u.username}
                      size={40}
                    />
                    <div className="reka-share-row-info">
                      <strong className="reka-inline-name-with-tick">
                        {u.display_name}
                        <CreatorTickBadge
                          username={u.username}
                          accountType={u.account_type}
                          size={14}
                        />
                      </strong>
                      <span>@{u.username}</span>
                    </div>
                    {composeMode === 'direct' ? (
                      <button
                        type="button"
                        className="reka-pill-btn reka-pill-btn--primary"
                        onClick={() => void openDirectWithUser(u.id)}
                      >
                        Mesaj yaz
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`reka-pill-btn ${picked ? 'reka-pill-btn--primary' : ''}`}
                        onClick={() =>
                          setComposeGroupMembers((prev) =>
                            picked
                              ? prev.filter((x) => x.id !== u.id)
                              : prev.length < maxOther
                                ? [...prev, u]
                                : prev
                          )
                        }
                      >
                        {picked ? <Check size={14} /> : 'Ekle'}
                      </button>
                    )}
                  </div>
                );
              })}
              {composeSearch.trim().length < 2 && (
                <div className="reka-empty-muted">Aramak için en az 2 karakter yaz.</div>
              )}
            </div>

            {composeMode === 'group' && (
              <button
                type="button"
                className="reka-primary-full-btn"
                disabled={composeGroupMembers.length === 0 || composeBusy}
                onClick={() => void handleCreateGroup()}
              >
                {composeBusy
                  ? 'Grup oluşturuluyor...'
                  : `Grubu oluştur (${composeGroupMembers.length + 1} üye)`}
              </button>
            )}

            {composeMode === 'community' && (
              <button
                type="button"
                className="reka-primary-full-btn"
                disabled={!composeGroupTitle.trim() || composeBusy}
                onClick={() => void handleCreateCommunity()}
              >
                {composeBusy
                  ? 'Topluluk oluşturuluyor...'
                  : `Topluluğu oluştur (${composeGroupMembers.length + 1}/${MAX_CREATOR_COMMUNITY_MEMBERS} üye)`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tam Ekran Not Paylaşım Arayüzü (Referans Görsel 2 — Konum butonu olmadan, Mecnun paletinde) */}
      {noteEditorOpen && (
        <div
          className="reka-note-composer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Not paylaş"
        >
          <div className="reka-note-composer-top">
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={() => setNoteEditorOpen(false)}
              aria-label="Kapat"
            >
              <X size={24} />
            </button>
            {myNote ? (
              <button
                type="button"
                className="reka-pill-btn reka-pill-btn--danger"
                onClick={() => {
                  void deleteMyNote(user.id).then(() => {
                    setNoteEditorOpen(false);
                    void loadAll();
                    showToast('Notun silindi.');
                  });
                }}
              >
                <Trash2 size={14} />
                <span>Notu sil</span>
              </button>
            ) : (
              <span style={{ width: 44 }} />
            )}
          </div>

          <div className="reka-note-composer-stage">
            {/* Avatar üzerindeki konuşma balonu (20 yazı stili, 12 renk teması, GIF, Sticker, Müzik — görüntülü notta yazı kapalı) */}
            {(() => {
              const activeTheme = getNoteColorTheme(noteThemeId);
              const activeFont = getNoteFontStyle(noteFontId, noteTextEffect, noteTextColor);
              return (
                <div
                  className="reka-note-composer-bubble"
                  style={{
                    background: activeTheme.bg,
                    color: activeTheme.text,
                    borderColor: activeTheme.border,
                  }}
                >
                  {noteSelectedMusic && (
                    <div className="reka-note-composer-song-pill">
                      {noteSelectedMusic.coverUrl ? (
                        <img
                          src={noteSelectedMusic.coverUrl}
                          alt={noteSelectedMusic.title}
                          className="reka-note-song-mini-cover"
                        />
                      ) : (
                        <Music size={15} />
                      )}
                      <div className="reka-note-song-pill-text">
                        <strong>{noteSelectedMusic.title}</strong>
                        <span>{noteSelectedMusic.artist}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-clear-input-btn"
                        onClick={() => setNoteSelectedMusic(null)}
                        aria-label="Şarkıyı kaldır"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {noteGifUrl && (
                    <div className="reka-note-media-preview">
                      <img src={noteGifUrl} alt="Seçilen GIF" />
                      <button
                        type="button"
                        className="reka-clear-input-btn"
                        onClick={() => setNoteGifUrl(null)}
                        aria-label="GIF kaldır"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {noteSticker && (
                    <div
                      className="reka-note-sticker-preview"
                      style={{ background: noteSticker.bg }}
                    >
                      <span>{noteSticker.emoji}</span>
                      <strong>{noteSticker.label}</strong>
                      <button
                        type="button"
                        className="reka-clear-input-btn"
                        onClick={() => setNoteSticker(null)}
                        aria-label="Sticker kaldır"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {noteVoiceUrl && (
                    <div className="reka-note-voice-preview-wrap">
                      <CompactVoicePlayer
                        src={noteVoiceUrl}
                        durationMs={noteVoiceDurationMs}
                        waveform={noteVoiceWaveform || undefined}
                        effectLabel={noteVoiceEffectLabel || undefined}
                        variant="dark"
                      />
                      <button
                        type="button"
                        className="reka-clear-input-btn"
                        onClick={() => {
                          setNoteVoiceUrl(null);
                          setNoteVoiceDurationMs(0);
                          setNoteVoiceWaveform(null);
                          setNoteVoiceEffectLabel(null);
                        }}
                        aria-label="Sesli notu kaldır"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {noteVideoUrl ? (
                    <div className="reka-note-video-rule-hint" style={{ color: activeTheme.text }}>
                      Görüntülü not aktif · İstersen şarkı ekleyebilirsin (yazı eklenemez)
                    </div>
                  ) : (
                    <>
                      <textarea
                        rows={2}
                        maxLength={CHAT_MEDIA_LIMITS.NOTE_MAX_CHARS}
                        className="reka-note-composer-input"
                        style={{ color: activeTheme.text, ...activeFont }}
                        placeholder={
                          noteSelectedMusic
                            ? 'İsteğe bağlı düşünce, @etiket veya #konu...'
                            : 'Bugünün enerjisi... (@etiket, #konu)'
                        }
                        value={noteBody}
                        onChange={(e) =>
                          setNoteBody(e.target.value.slice(0, CHAT_MEDIA_LIMITS.NOTE_MAX_CHARS))
                        }
                      />
                      {noteBody.length > 0 && (
                        <span className="reka-note-composer-count">
                          {noteBody.length}/{CHAT_MEDIA_LIMITS.NOTE_MAX_CHARS}
                        </span>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

            {/* Not içinde @kullanıcı ve #hashtag öneri şeridi */}
            {!noteVideoUrl && noteMentionCandidates.length === 0 && (
              <div style={{ width: '100%', maxWidth: 340, margin: '4px auto 0' }}>
                <MentionSuggestionsBar
                  value={noteBody}
                  variant="dark"
                  onSelect={(nextVal) => {
                    setNoteBody(nextVal.slice(0, CHAT_MEDIA_LIMITS.NOTE_MAX_CHARS));
                  }}
                />
              </div>
            )}
            {!noteVideoUrl && noteMentionCandidates.length > 0 && (
              <div className="reka-note-mention-strip">
                {noteMentionCandidates.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="reka-note-mention-chip"
                    onClick={() => {
                      const replaced = noteBody
                        .replace(/@([a-z0-9._]{1,24})$/i, `@${u.username} `)
                        .slice(0, CHAT_MEDIA_LIMITS.NOTE_MAX_CHARS);
                      setNoteBody(replaced);
                      setNoteMentionCandidates([]);
                    }}
                  >
                    <RekaAvatar
                      src={u.resolvedAvatarUrl}
                      displayName={u.display_name}
                      username={u.username}
                      size={24}
                    />
                    <span>@{u.username}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Ortalanmış büyük profil fotoğrafı veya 30 sn yuvarlak görüntülü not ön izlemesi */}
            <div className="reka-note-composer-avatar">
              {noteVideoUrl ? (
                <div className="reka-note-composer-video-wrap">
                  <video
                    src={noteVideoUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    className="reka-note-composer-video"
                  />
                  <button
                    type="button"
                    className="reka-note-video-remove-btn"
                    onClick={() => {
                      setNoteVideoUrl(null);
                      setNoteVideoDurationMs(0);
                    }}
                    aria-label="Görüntülü notu kaldır"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <RekaAvatar
                  src={resolveAvatarUrl(profile)}
                  displayName={profile.display_name}
                  username={profile.username}
                  size={96}
                />
              )}
            </div>

            {/* Sesli Not Canlı Kayıt Çubuğu (Gönder'e basınca "Ses efekti eklemek ister misin?" açılır) */}
            {noteVoiceRecorderOpen && (
              <div style={{ width: '100%', maxWidth: 340, margin: '8px auto 0' }}>
                <PromptedVoiceRecorder
                  ref={noteVoiceRecorderRef}
                  maxDurationSec={60}
                  sendLabel="Paylaş"
                  variant="note"
                  onCancel={() => setNoteVoiceRecorderOpen(false)}
                  onComplete={handleCompleteNoteVoice}
                />
              </div>
            )}

            {/* Avatar altı minik araç düğmeleri: Müzik · Sesli Not · Görüntülü Not · Yazı Stili · Renk · GIF · Sticker */}
            <div className="reka-note-composer-tools reka-note-composer-tools--multi">
              <button
                type="button"
                className={`reka-note-mini-btn ${
                  noteSelectedMusic ? 'reka-note-mini-btn--active' : ''
                } ${noteVoiceUrl || noteVoiceRecorderOpen ? 'reka-note-mini-btn--blocked' : ''}`}
                onClick={() => {
                  if (noteVoiceUrl || noteVoiceRecorderOpen) {
                    showToast('Sesli not ile şarkı aynı anda eklenemez. Önce sesli notu kaldır.');
                    return;
                  }
                  setNoteMusicPickerOpen(true);
                }}
                aria-label="Şarkı ekle"
                title={
                  noteVoiceUrl || noteVoiceRecorderOpen
                    ? 'Sesli not varken şarkı eklenemez'
                    : 'Şarkı'
                }
              >
                <Music size={19} />
              </button>
              <button
                type="button"
                className={`reka-note-mini-btn ${
                  noteVoiceUrl || noteVoiceRecorderOpen ? 'reka-note-mini-btn--active' : ''
                } ${noteSelectedMusic ? 'reka-note-mini-btn--blocked' : ''}`}
                onClick={() => {
                  if (noteSelectedMusic) {
                    showToast('Şarkılı notta sesli mesaj eklenemez. Önce şarkıyı kaldır.');
                    return;
                  }
                  setNoteToolPanel(null);
                  setNoteVideoUrl(null);
                  setNoteVoiceRecorderOpen((prev) => !prev);
                }}
                aria-label="Sesli not kaydet"
                title={
                  noteSelectedMusic
                    ? 'Şarkı varken sesli not eklenemez'
                    : 'Sesli Not (30 efekt)'
                }
              >
                <Mic size={19} />
              </button>
              <button
                type="button"
                className={`reka-note-mini-btn ${noteVideoUrl ? 'reka-note-mini-btn--active' : ''}`}
                onClick={() => {
                  setNoteVoiceRecorderOpen(false);
                  setNoteVoiceUrl(null);
                  setNoteVoiceDurationMs(0);
                  setNoteVoiceWaveform(null);
                  setNoteVoiceEffectLabel(null);
                  setNoteVideoRecorderOpen(true);
                }}
                aria-label="Görüntülü not çek (maks. 30 sn)"
                title="Görüntülü Not"
              >
                <Video size={19} />
              </button>
              <button
                type="button"
                className={`reka-note-mini-btn ${noteToolPanel === 'font' ? 'reka-note-mini-btn--active' : ''}`}
                disabled={Boolean(noteVideoUrl)}
                onClick={() => setNoteToolPanel((p) => (p === 'font' ? null : 'font'))}
                aria-label="Yazı stili (20 stil)"
                title="Yazı Stili"
              >
                <Type size={19} />
              </button>
              <button
                type="button"
                className={`reka-note-mini-btn ${
                  bubbleEditorOpen || noteThemeId !== 'default' ? 'reka-note-mini-btn--active' : ''
                }`}
                onClick={() => {
                  setNoteToolPanel(null);
                  setDraftBubbleThemeId(noteThemeId);
                  setBubbleColorPage(0);
                  setBubbleEditorOpen(true);
                }}
                aria-label="Baloncuk Editörü (50 renk)"
                title="Baloncuk Editörü"
              >
                <Palette size={19} />
              </button>
              <button
                type="button"
                className={`reka-note-mini-btn ${
                  noteToolPanel === 'gif' || noteGifUrl ? 'reka-note-mini-btn--active' : ''
                }`}
                onClick={() => {
                  setNoteVideoUrl(null);
                  setNoteToolPanel((p) => (p === 'gif' ? null : 'gif'));
                }}
                aria-label="GIF ekle"
                title="GIF"
              >
                <span style={{ fontSize: '0.72rem', fontWeight: 800 }}>GIF</span>
              </button>
              <button
                type="button"
                className={`reka-note-mini-btn ${
                  noteToolPanel === 'sticker' || noteSticker ? 'reka-note-mini-btn--active' : ''
                }`}
                onClick={() => {
                  setNoteVideoUrl(null);
                  setNoteToolPanel((p) => (p === 'sticker' ? null : 'sticker'));
                }}
                aria-label="Sticker ekle"
                title="Sticker"
              >
                <Sparkles size={19} />
              </button>
            </div>

            {/* Açılır mini araç panelleri (Yazı Stili / GIF / 250 Sticker) */}
            {noteToolPanel === 'font' && !noteVideoUrl && (() => {
              const isCreatorNotes = hasCreatorFeatures(profile);
              const availableNoteFonts = getNoteFontsForUser(isCreatorNotes);
              return (
                <div className="reka-note-subpanel">
                  {isCreatorNotes && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 7,
                      }}
                    >
                      <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#c4b5fd' }}>
                        İçerik Üreticisi · {availableNoteFonts.length} Yazı Stili, Renk &amp; Efekt
                      </span>
                      <button
                        type="button"
                        className="reka-folder-pill reka-folder-pill--active"
                        style={{ padding: '4px 10px', fontSize: '0.73rem' }}
                        onClick={() => setNoteCreatorStyleOpen(true)}
                      >
                        Tüm Stiller / Renk / Efekt
                      </button>
                    </div>
                  )}
                  <div className="reka-folder-strip">
                    {availableNoteFonts.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`reka-folder-pill ${
                          noteFontId === f.id ? 'reka-folder-pill--active' : ''
                        }`}
                        style={f.style}
                        onClick={() => setNoteFontId(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {noteToolPanel === 'gif' && (
              <div className="reka-note-subpanel reka-note-subpanel--tall">
                <input
                  type="search"
                  className="reka-chat-input"
                  placeholder="GIF ara..."
                  value={noteGifQuery}
                  onChange={(e) => setNoteGifQuery(e.target.value)}
                  style={{ width: '100%', marginBottom: 8 }}
                />
                {noteGifLoading ? (
                  <div className="reka-empty-muted">GIF’ler yükleniyor...</div>
                ) : (
                  <div className="reka-gif-grid">
                    {noteGifResults.slice(0, 12).map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className="reka-gif-tile"
                        onClick={() => {
                          setNoteGifUrl(g.previewUrl);
                          setNoteSticker(null);
                          setNoteVideoUrl(null);
                          setNoteToolPanel(null);
                        }}
                      >
                        <img src={g.previewUrl} alt={g.title} loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {noteToolPanel === 'sticker' && (
              <div className="reka-note-subpanel reka-note-subpanel--tall">
                <div className="reka-folder-strip">
                  {BUILT_IN_STICKER_PACKS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`reka-folder-pill ${
                        noteStickerPackId === p.id ? 'reka-folder-pill--active' : ''
                      }`}
                      onClick={() => setNoteStickerPackId(p.id)}
                    >
                      <span>{p.icon}</span>
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
                <div className="reka-sticker-grid">
                  {(
                    BUILT_IN_STICKER_PACKS.find((p) => p.id === noteStickerPackId) ||
                    BUILT_IN_STICKER_PACKS[0]
                  ).stickers.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className="reka-offline-sticker-btn"
                      style={{ background: st.bg }}
                      onClick={() => {
                        setNoteSticker({ emoji: st.emoji, label: st.label, bg: st.bg });
                        setNoteGifUrl(null);
                        setNoteVideoUrl(null);
                        setNoteToolPanel(null);
                      }}
                    >
                      <span className="reka-offline-sticker-emoji">{st.emoji}</span>
                      <span className="reka-offline-sticker-label">{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Alt çubuk: Hedef kitle + Paylaş */}
          <div className="reka-note-composer-footer">
            <button
              type="button"
              className="reka-note-audience-btn"
              onClick={() =>
                setNoteAudience((prev) => (prev === 'mutuals' ? 'close_friends' : 'mutuals'))
              }
            >
              <Users size={17} />
              <span>
                Hedef kitle: {noteAudience === 'mutuals' ? 'Arkadaşlar' : 'Yakın arkadaşlar'}
              </span>
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              className="reka-note-share-btn"
              disabled={
                !noteVoiceRecorderOpen &&
                ((!noteBody.trim() || Boolean(noteVideoUrl)) &&
                  !noteSelectedMusic &&
                  !noteGifUrl &&
                  !noteSticker &&
                  !noteVideoUrl &&
                  !noteVoiceUrl) ||
                noteSaving
              }
              onClick={() => {
                if (noteVoiceRecorderOpen) {
                  noteVoiceRecorderRef.current?.triggerSend();
                  return;
                }
                void handleSaveNote();
              }}
            >
              {noteSaving ? 'Paylaşılıyor...' : 'Paylaş'}
            </button>
          </div>
        </div>
      )}

      {/* Baloncuk Editörü — Referans ekran görüntülerindeki gibi aşağıda 6'lı kare renk kutuları (50 renk), sayfalı kaydırma + Uygula / Temizle */}
      {noteEditorOpen && bubbleEditorOpen && (() => {
        const previewTheme = getNoteColorTheme(draftBubbleThemeId);
        const previewFont = getNoteFontStyle(noteFontId, noteTextEffect, noteTextColor);
        const availableBubbleThemes = getNoteColorThemesForUser(hasCreatorFeatures(profile));
        const pageSize = 6;
        const totalPages = Math.ceil(availableBubbleThemes.length / pageSize);
        const colorPages = Array.from({ length: totalPages }, (_, pi) =>
          availableBubbleThemes.slice(pi * pageSize, pi * pageSize + pageSize)
        );

        return (
          <div
            className="reka-bubble-editor-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Baloncuk Editörü"
          >
            <div className="reka-bubble-editor-top">
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setBubbleEditorOpen(false)}
                aria-label="Geri dön"
              >
                <ArrowLeft size={22} />
              </button>
              <h2>Baloncuk Editörü</h2>
              <span style={{ width: 44 }} />
            </div>

            <div className="reka-bubble-editor-preview">
              <div
                className="reka-bubble-editor-sample"
                style={{
                  background: previewTheme.bg,
                  color: previewTheme.text,
                  borderColor: previewTheme.border,
                  ...previewFont,
                }}
              >
                {noteBody.trim() || 'Merak ediyorum da...'}
              </div>
              <div className="reka-bubble-editor-avatar">
                <RekaAvatar
                  src={resolveAvatarUrl(profile)}
                  displayName={profile.display_name}
                  username={profile.username}
                  size={96}
                  disablePhotoPreview
                />
              </div>
            </div>

            <div className="reka-bubble-editor-bottom">
              {/* 50 Farklı Renk — 6'lı Kare Kutular (Kaydırılabilir sayfalı satır) */}
              <div
                ref={bubblePagerRef}
                className="reka-bubble-swatch-pager"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.clientWidth > 0) {
                    const idx = Math.round(el.scrollLeft / el.clientWidth);
                    setBubbleColorPage(Math.max(0, Math.min(totalPages - 1, idx)));
                  }
                }}
              >
                {colorPages.map((pageColors, pageIdx) => (
                  <div key={`cp-${pageIdx}`} className="reka-bubble-swatch-page">
                    {pageColors.map((col) => {
                      const selected = draftBubbleThemeId === col.id;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          className={`reka-bubble-swatch-frame ${
                            selected ? 'reka-bubble-swatch-frame--selected' : ''
                          }`}
                          onClick={() => setDraftBubbleThemeId(col.id)}
                          aria-label={col.label}
                          title={col.label}
                        >
                          <span
                            className="reka-bubble-swatch-fill"
                            style={{ background: col.bg }}
                          />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Sayfa göstergesi noktaları */}
              <div className="reka-bubble-dots" role="tablist" aria-label="Renk sayfaları">
                {colorPages.map((_, idx) => (
                  <button
                    key={`dot-${idx}`}
                    type="button"
                    className={`reka-bubble-dot ${
                      bubbleColorPage === idx ? 'reka-bubble-dot--active' : ''
                    }`}
                    onClick={() => {
                      setBubbleColorPage(idx);
                      if (bubblePagerRef.current) {
                        bubblePagerRef.current.scrollTo({
                          left: idx * bubblePagerRef.current.clientWidth,
                          behavior: 'smooth',
                        });
                      }
                    }}
                    aria-label={`Renk sayfası ${idx + 1}`}
                  />
                ))}
              </div>

              <button
                type="button"
                className="reka-bubble-apply-btn"
                onClick={() => {
                  setNoteThemeId(draftBubbleThemeId);
                  setBubbleEditorOpen(false);
                }}
              >
                Uygula
              </button>

              <button
                type="button"
                className="reka-bubble-clear-btn"
                onClick={() => {
                  setDraftBubbleThemeId('default');
                  setNoteThemeId('default');
                  setBubbleEditorOpen(false);
                }}
              >
                Temizle
              </button>
            </div>
          </div>
        );
      })()}

      {/* Not için 30 sn Yuvarlak Görüntülü Not Kaydedici */}
      <VideoNoteRecorderModal
        open={noteVideoRecorderOpen}
        onClose={() => setNoteVideoRecorderOpen(false)}
        onSendVideoNote={async (payload) => {
          const url = await uploadPublicNoteVideo(user.id, payload.blob, payload.ext);
          setNoteVideoUrl(url);
          setNoteVideoDurationMs(payload.durationMs);
          setNoteBody('');
          setNoteGifUrl(null);
          setNoteSticker(null);
          setNoteToolPanel(null);
          showToast('Görüntülü not eklendi (istersen şarkı da ekleyebilirsin).');
        }}
      />

      {/* Evrensel Müzik Seçici (Notlar için — Referans Görsel 1) */}
      <UniversalMusicPickerSheet
        open={noteMusicPickerOpen}
        onClose={() => setNoteMusicPickerOpen(false)}
        selectedTrack={noteSelectedMusic}
        onSelectTrack={(track) => {
          if (noteVoiceUrl || noteVoiceRecorderOpen) {
            showToast('Sesli not ile şarkı aynı anda eklenemez. Önce sesli notu kaldır.');
            return;
          }
          setNoteSelectedMusic(track);
        }}
        onRemoveTrack={() => setNoteSelectedMusic(null)}
      />

      {/* Not Detayı, Gerçek Müzik Oynatıcı & Yanıtlama Popup'ı */}
      {activeNotePopup && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setActiveNotePopup(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="reka-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="reka-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <RekaAvatar
                  src={activeNotePopup.author.resolvedAvatarUrl}
                  displayName={activeNotePopup.author.display_name}
                  username={activeNotePopup.author.username}
                  size={44}
                />
                <div>
                  <strong>{activeNotePopup.author.display_name}</strong>
                  <small style={{ display: 'block', color: '#7D8D99' }}>
                    @{activeNotePopup.author.username} ·{' '}
                    {formatRelativeTurkishTime(activeNotePopup.created_at)}
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setActiveNotePopup(null)}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>

            {(() => {
              const pRich = getNoteRichMeta(activeNotePopup.music_track);
              const pTheme = getNoteColorTheme(pRich?.themeId);
              const pFont = getNoteFontStyle(pRich?.fontId, pRich?.textEffect, pRich?.textColor);
              const pHasMusic = hasRealMusicTrack(activeNotePopup.music_track);
              return (
                <div className="reka-note-popup-body">
                  {pRich?.videoNoteUrl && (
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                      <VideoNoteBubble
                        src={pRich.videoNoteUrl}
                        durationMs={pRich.videoNoteDurationMs || 0}
                        isOwn={activeNotePopup.author_id === user.id}
                      />
                    </div>
                  )}

                  {pRich?.voiceNoteUrl && (
                    <CompactVoicePlayer
                      src={pRich.voiceNoteUrl}
                      durationMs={pRich.voiceNoteDurationMs || 0}
                      waveform={pRich.voiceNoteWaveform}
                      effectLabel={pRich.voiceEffectLabel}
                      variant="note"
                    />
                  )}

                  {pRich?.gifUrl && (
                    <img
                      src={pRich.gifUrl}
                      alt="Not GIF"
                      style={{
                        maxWidth: '100%',
                        maxHeight: 190,
                        borderRadius: 14,
                        objectFit: 'contain',
                        alignSelf: 'center',
                      }}
                    />
                  )}

                  {pRich?.stickerEmoji && (
                    <div
                      className="reka-sticker-bubble"
                      style={{ background: pRich.stickerBg || '#D9F1F7', alignSelf: 'center' }}
                    >
                      <span className="reka-sticker-bubble-emoji">{pRich.stickerEmoji}</span>
                      <strong>{pRich.stickerLabel}</strong>
                    </div>
                  )}

                  {!activeNotePopup.music_track?.musicOnly &&
                    !['🎵', '🎥', '🎙️', 'GIF'].includes(activeNotePopup.body) && (
                      <p
                        className="reka-note-popup-text"
                        style={{
                          ...pFont,
                          background: pTheme.bg,
                          color: pTheme.text,
                          border: `1px solid ${pTheme.border}`,
                          padding: '10px 14px',
                          borderRadius: 16,
                        }}
                      >
                        <MentionText
                          text={activeNotePopup.body}
                          onBeforeNavigate={() => setActiveNotePopup(null)}
                        />
                      </p>
                    )}

                  {pHasMusic && activeNotePopup.music_track && (
                    <div className="reka-note-music-player">
                      {activeNotePopup.music_track.coverUrl ? (
                        <img
                          src={activeNotePopup.music_track.coverUrl}
                          alt={activeNotePopup.music_track.title}
                          className="reka-music-cover"
                        />
                      ) : (
                        <div className="reka-music-cover reka-music-cover--fallback">
                          <Music size={18} />
                        </div>
                      )}
                      <div className="reka-music-info">
                        <strong>{activeNotePopup.music_track.title}</strong>
                        <span>{activeNotePopup.music_track.artist}</span>
                        {!activeNotePopup.music_track.previewUrl && (
                          <small className="reka-music-nopreview">
                            Bu parça için ses ön izlemesi yok
                          </small>
                        )}
                      </div>
                      {activeNotePopup.music_track.previewUrl && (
                        <button
                          type="button"
                          className="reka-voice-play-btn"
                          onClick={() => toggleNotePopupAudio(activeNotePopup.music_track?.previewUrl)}
                          aria-label={noteAudioPlaying ? 'Duraklat' : 'Şarkıyı oynat'}
                        >
                          {noteAudioPlaying ? <Pause size={17} /> : <Play size={17} />}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {activeNotePopup.author_id === user.id ? (
              <div className="reka-segmented-row" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="reka-primary-full-btn"
                  onClick={() => {
                    setActiveNotePopup(null);
                    openNoteEditor();
                  }}
                >
                  Notunu düzenle / yeni not paylaş
                </button>
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--danger"
                  style={{ width: '100%' }}
                  onClick={() => {
                    void deleteMyNote(user.id).then(() => {
                      setActiveNotePopup(null);
                      void loadAll();
                      showToast('Notun silindi.');
                    });
                  }}
                >
                  Notu sil
                </button>
              </div>
            ) : (
              <>
                <div className="reka-media-caption-row">
                  <input
                    type="text"
                    className="reka-chat-input"
                    placeholder={`@${activeNotePopup.author.username} notuna yanıt ver...`}
                    value={noteReplyText}
                    onChange={(e) => setNoteReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleReplyToNote();
                    }}
                  />
                  <button
                    type="button"
                    className={`reka-note-like-btn ${
                      likedNoteIds.includes(activeNotePopup.id)
                        ? 'reka-note-like-btn--liked'
                        : ''
                    }`}
                    disabled={likingNote}
                    onClick={() => void handleLikeActiveNote()}
                    aria-label={
                      likedNoteIds.includes(activeNotePopup.id)
                        ? 'Not beğenisini kaldır'
                        : 'Notu beğen'
                    }
                  >
                    <Heart
                      size={20}
                      fill={likedNoteIds.includes(activeNotePopup.id) ? '#E0485A' : 'none'}
                      color={likedNoteIds.includes(activeNotePopup.id) ? '#E0485A' : '#5F6D78'}
                    />
                  </button>
                  <button
                    type="button"
                    className="reka-chat-send-btn"
                    disabled={!noteReplyText.trim()}
                    onClick={() => void handleReplyToNote()}
                    aria-label="Nota yanıt gönder"
                  >
                    <Send size={17} />
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="reka-pill-btn"
                    onClick={() => {
                      void submitChatReport({
                        reporterId: user.id,
                        targetUserId: activeNotePopup.author_id,
                        reason: 'Uygunsuz not',
                        details: activeNotePopup.body,
                      }).then(() => showToast('Not şikâyeti kaydedildi.'));
                    }}
                  >
                    Şikâyet et
                  </button>
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--danger"
                    onClick={() => {
                      void blockChatUser(user.id, activeNotePopup.author_id).then(() => {
                        setActiveNotePopup(null);
                        void loadAll();
                        showToast('Kullanıcı engellendi.');
                      });
                    }}
                  >
                    Engelle
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <AccountSwitcherSheet
        open={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        onSwitched={(uname) => showToast(`@${uname} hesabına geçildi.`)}
      />

      <MessagePrivacySettingsSheet
        open={privacySheetOpen}
        userId={user.id}
        settings={settings}
        onClose={() => setPrivacySheetOpen(false)}
        onUpdated={refreshSettings}
      />

      {noteCreatorStyleOpen && (
        <CreatorTextStyleModal
          title="Not Yazı Stili, Renk & Efekt"
          sampleText={noteBody || 'Bugünün enerjisi...'}
          styleValue={{
            fontId: noteFontId !== 'classic' ? noteFontId : undefined,
            color: noteTextColor,
            effectId: noteTextEffect,
          }}
          onChange={(next) => {
            setNoteFontId(next.fontId || 'classic');
            setNoteTextColor(next.color);
            setNoteTextEffect(next.effectId);
          }}
          onClose={() => setNoteCreatorStyleOpen(false)}
        />
      )}
    </MainLayout>
  );
}
