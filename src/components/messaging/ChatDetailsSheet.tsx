import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  Clock,
  Copy,
  Flag,
  Globe,
  Link2,
  Lock,
  Megaphone,
  MoreHorizontal,
  Music2,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  CHAT_MEDIA_LIMITS,
  CHAT_THEMES,
  FEATURED_CHAT_THEME_IDS,
} from '../../services/messagingAdapters';
import {
  getChatThemeSurface,
  getChatThemeSurfaceCssVars,
  preloadThemeArtwork,
} from '../../services/chatThemeSurfaces';
import {
  CHAT_FONT_STYLES,
  getChatFontPreviewStyle,
  getChatFontStyleDef,
} from '../../services/chatFontStyles';
import {
  blockChatUser,
  createGroupConversation,
  fetchSharedConversationItems,
  manageGroupMember,
  restrictChatUser,
  searchMessagesInConversation,
  setConversationNickname,
  setConversationSharedTheme,
  setDisappearingMessages,
  submitChatReport,
  updateConversationMemberPrefs,
  updateGroupBio,
  updateGroupTitle,
  updateUserMessageSettings,
  uploadAndUpdateGroupAvatar,
} from '../../services/messagingService';
import { searchProfiles } from '../../services/socialService';
import {
  MAX_CREATOR_COMMUNITY_MEMBERS,
  sendCommunityInvites,
  setCommunityMemberRole,
  updateCommunityVisibility,
} from '../../services/creatorStudioService';
import type {
  ChatFontFamily,
  ChatFontScale,
  ChatThemeId,
  ConversationMemberItem,
  ConversationSummary,
  DisappearingTtlSeconds,
  MessageAttachmentItem,
  NoteMusicTrack,
  SharedContentType,
  UserMessageSettings,
} from '../../types/messaging';
import type { ProfileSummary } from '../../types/social';
import {
  getChatLyricsEnabled,
  setChatLyricsEnabled,
} from '../../services/lyricsService';
import { pickSingleImageNative } from '../../utils/nativeMediaPicker';
import { formatRelativeTurkishTime } from '../../utils/socialUtils';
import { RekaAvatar } from '../social/RekaAvatar';

type DetailsSubView =
  | 'main'
  | 'search'
  | 'customize'
  | 'disappearing'
  | 'privacy'
  | 'nicknames'
  | 'create_group'
  | 'group_manage'
  | 'report';

interface ChatDetailsSheetProps {
  open: boolean;
  conversation: ConversationSummary;
  communityMeta?: {
    conversation_id: string;
    founder_id: string;
    title: string;
    description: string;
    is_public: boolean;
    max_members: number;
  } | null;
  onRefreshCommunity?: () => Promise<void>;
  activeThemeIdOverride?: ChatThemeId;
  userId: string;
  userSettings: UserMessageSettings | null;
  onClose: () => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenLightbox: (items: MessageAttachmentItem[], index: number) => void;
  onRefreshConversation: () => Promise<void>;
  onRefreshSettings: () => Promise<void>;
  onOptimisticThemeChange?: (themeId: ChatThemeId) => void;
  onOptimisticFontChange?: (patch: { font_scale?: ChatFontScale; font_family?: ChatFontFamily }) => void;
  activeThemeSong?: NoteMusicTrack | null;
  onOpenThemeSongPicker?: () => void;
  onDeletedFromList: () => void;
}

/**
 * Davet bağlantısı için deterministik görsel QR deseni + kopyalanabilir bağlantı kartı.
 * (Harici API'ye token sızdırmadan yerel SVG oluşturur.)
 */
function LocalInviteQrSvg({ value }: { value: string }) {
  const size = 21;
  const cells: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        cells[r0 + r][c0 + c] = border || inner;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let seed = hash >>> 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      cells[r][c] = (seed & 1) === 1;
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={128}
      height={128}
      className="reka-invite-qr"
      aria-label="Grup davet QR kodu"
    >
      <rect width={size} height={size} fill="#FFFFFF" />
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#2A3944" /> : null
        )
      )}
    </svg>
  );
}

export function ChatDetailsSheet({
  open,
  conversation,
  communityMeta,
  onRefreshCommunity,
  activeThemeIdOverride,
  userId,
  userSettings,
  onClose,
  onJumpToMessage,
  onOpenLightbox,
  onRefreshConversation,
  onRefreshSettings,
  onOptimisticThemeChange,
  onOptimisticFontChange,
  activeThemeSong,
  onOpenThemeSongPicker,
  onDeletedFromList,
}: ChatDetailsSheetProps) {
  const navigate = useNavigate();
  const [view, setView] = useState<DetailsSubView>('main');
  const [sharedTab, setSharedTab] = useState<'media' | 'links' | 'reka'>('media');
  const [sharedMedia, setSharedMedia] = useState<MessageAttachmentItem[]>([]);
  const [sharedLinks, setSharedLinks] = useState<Array<{ id: string; url: string; created_at: string }>>([]);
  const [sharedReka, setSharedReka] = useState<
    Array<{ id: string; type: SharedContentType; contentId: string; created_at: string }>
  >([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; body: string; created_at: string; sender_id: string }>
  >([]);
  const [searching, setSearching] = useState(false);

  const [nickInputs, setNickInputs] = useState<Record<string, string>>({});
  const [groupTitleInput, setGroupTitleInput] = useState(conversation.title || '');
  const [groupBioInput, setGroupBioInput] = useState(conversation.groupBio || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const [lyricsEnabled, setLyricsEnabled] = useState<boolean>(() =>
    getChatLyricsEnabled(conversation.id)
  );

  useEffect(() => {
    setLyricsEnabled(getChatLyricsEnabled(conversation.id));
  }, [conversation.id, open]);
  const [userSearch, setUserSearch] = useState('');
  const [foundUsers, setFoundUsers] = useState<ProfileSummary[]>([]);
  const [newGroupSelectedIds, setNewGroupSelectedIds] = useState<string[]>([]);
  const [newGroupName, setNewGroupName] = useState('');

  const [reportReason, setReportReason] = useState('Taciz veya istenmeyen içerik');
  const [reportDetails, setReportDetails] = useState('');

  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [memberMenuTarget, setMemberMenuTarget] = useState<ConversationMemberItem | null>(null);
  const memberLongPressRef = useRef<number | null>(null);
  const memberLongPressFiredRef = useRef(false);

  const activeThemeId: ChatThemeId =
    activeThemeIdOverride ||
    conversation.myMember.theme_override ||
    conversation.theme ||
    'mecnun_buz';
  const activeThemeDef = CHAT_THEMES[activeThemeId] || CHAT_THEMES.mecnun_buz;
  const activeThemeSurface = getChatThemeSurface(activeThemeId);
  const activeThemeVars = getChatThemeSurfaceCssVars(activeThemeId);
  const [customizeTab, setCustomizeTab] = useState<'theme' | 'font'>('theme');
  const [pendingThemeId, setPendingThemeId] = useState<ChatThemeId>(activeThemeId);
  const [previewThemeId, setPreviewThemeId] = useState<ChatThemeId | null>(null);
  const [selectedFontScale, setSelectedFontScale] = useState<ChatFontScale>(
    userSettings?.font_scale || 'md'
  );
  const [selectedFontFamily, setSelectedFontFamily] = useState<ChatFontFamily>(
    userSettings?.font_family || 'default'
  );

  useEffect(() => {
    setSelectedFontScale(userSettings?.font_scale || 'md');
    setSelectedFontFamily(userSettings?.font_family || 'default');
  }, [userSettings?.font_scale, userSettings?.font_family, open]);

  useEffect(() => {
    setPendingThemeId(activeThemeId);
    if (!open) {
      setPreviewThemeId(null);
      setCustomizeTab('theme');
    }
  }, [activeThemeId, open]);

  useEffect(() => {
    if (!open) return;
    setView('main');
    setStatusNotice(null);
    setGroupTitleInput(conversation.title || '');
    setGroupBioInput(conversation.groupBio || '');
    const map: Record<string, string> = {};
    for (const m of conversation.members) map[m.user_id] = m.nickname || '';
    setNickInputs(map);

    void fetchSharedConversationItems(conversation.id, userId)
      .then((res) => {
        setSharedMedia(res.media);
        setSharedLinks(res.links);
        setSharedReka(res.rekaItems);
      })
      .catch(() => { });
  }, [open, conversation.id, conversation.title, conversation.groupBio, conversation.members, userId]);

  useEffect(() => {
    if (!open || userSearch.trim().length < 2) {
      setFoundUsers([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProfiles(userSearch.trim(), userId)
        .then((res) => setFoundUsers(res.filter((u) => u.id !== userId)))
        .catch(() => setFoundUsers([]));
    }, 250);
    return () => clearTimeout(t);
  }, [open, userSearch, userId]);

  if (!open) return null;

  const isGroup = conversation.kind === 'group';
  const isCommunity = Boolean(isGroup && communityMeta);
  const maxCapacity = isCommunity
    ? communityMeta?.max_members || MAX_CREATOR_COMMUNITY_MEMBERS
    : CHAT_MEDIA_LIMITS.MAX_GROUP_MEMBERS;
  const isFounder = isGroup && (conversation.created_by === userId || communityMeta?.founder_id === userId);
  const isAdmin = conversation.myMember.role === 'admin' || isFounder;
  const other = conversation.otherMember;

  const startMemberLongPress = (member: ConversationMemberItem) => {
    memberLongPressFiredRef.current = false;
    if (memberLongPressRef.current) window.clearTimeout(memberLongPressRef.current);
    memberLongPressRef.current = window.setTimeout(() => {
      memberLongPressFiredRef.current = true;
      setMemberMenuTarget(member);
    }, 420);
  };

  const cancelMemberLongPress = () => {
    if (memberLongPressRef.current) {
      window.clearTimeout(memberLongPressRef.current);
      memberLongPressRef.current = null;
    }
  };
  const displayName = isGroup
    ? conversation.title || (isCommunity ? 'Topluluk' : 'Grup Sohbeti')
    : other?.nickname || other?.profile.display_name || 'Reka Kullanıcısı';
  const subtitle = isCommunity
    ? `Topluluk · ${conversation.members.length}/${maxCapacity} üye`
    : isGroup
      ? `${conversation.members.length} üye`
      : other
        ? `@${other.profile.username}`
        : '';

  const isMutedMessages =
    Boolean(conversation.myMember.muted_messages_until) &&
    new Date(conversation.myMember.muted_messages_until as string).getTime() > Date.now();
  const isMutedCalls =
    Boolean(conversation.myMember.muted_calls_until) &&
    new Date(conversation.myMember.muted_calls_until as string).getTime() > Date.now();

  const inviteUrl = conversation.invite_token
    ? `${window.location.origin}/messages/invite/${conversation.invite_token}`
    : '';

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 2600);
  };

  const handleToggleMuteMessages = async () => {
    setBusy(true);
    try {
      const nextUntil = isMutedMessages
        ? null
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      await updateConversationMemberPrefs(conversation.id, userId, {
        muted_messages_until: nextUntil,
      });
      await onRefreshConversation();
      showToast(nextUntil ? 'Mesaj bildirimleri sessize alındı.' : 'Mesaj bildirimleri açıldı.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMuteCalls = async () => {
    setBusy(true);
    try {
      const nextUntil = isMutedCalls
        ? null
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      await updateConversationMemberPrefs(conversation.id, userId, {
        muted_calls_until: nextUntil,
      });
      await onRefreshConversation();
      showToast(nextUntil ? 'Arama bildirimleri sessize alındı.' : 'Arama bildirimleri açıldı.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await searchMessagesInConversation(conversation.id, searchQuery);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectTheme = async (themeId: ChatThemeId) => {
    preloadThemeArtwork(themeId);
    onOptimisticThemeChange?.(themeId);
    setPreviewThemeId(null);
    setBusy(true);
    try {
      await setConversationSharedTheme(conversation.id, themeId, userId);
      if (conversation.myMember.theme_override !== null) {
        await updateConversationMemberPrefs(conversation.id, userId, { theme_override: null });
      }
      showToast(
        isGroup
          ? 'Grup mesaj stili güncellendi.'
          : 'Sohbet mesaj stili güncellendi.'
      );
      void onRefreshConversation();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mesaj stili güncellenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadGroupPhotoBlob = async (fileOrBlob: File | Blob) => {
    if (!isGroup || !isAdmin || uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      await uploadAndUpdateGroupAvatar(
        conversation.id,
        userId,
        fileOrBlob,
        groupBioInput || conversation.groupBio || ''
      );
      await onRefreshConversation();
      showToast('Grup fotoğrafı güncellendi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grup fotoğrafı yüklenemedi.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePickGroupPhoto = async () => {
    if (!isGroup || !isAdmin || uploadingAvatar) return;
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (!picked) return;
        try {
          await handleUploadGroupPhotoBlob(picked.blob);
        } finally {
          if (picked.previewUrl.startsWith('blob:')) URL.revokeObjectURL(picked.previewUrl);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Fotoğraf seçilemedi.');
      }
      return;
    }
    avatarFileInputRef.current?.click();
  };

  const handleSaveGroupTitle = async () => {
    if (!isGroup || !isAdmin || !groupTitleInput.trim() || busy) return;
    setBusy(true);
    try {
      await updateGroupTitle(conversation.id, groupTitleInput);
      await onRefreshConversation();
      showToast('Grup adı güncellendi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grup adı güncellenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGroupBio = async () => {
    if (!isGroup || !isAdmin || busy) return;
    setBusy(true);
    try {
      await updateGroupBio(conversation.id, groupBioInput, conversation.groupAvatarUrl);
      await onRefreshConversation();
      showToast('Grup biyografisi kaydedildi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grup biyografisi kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateFont = async (patch: { font_scale?: ChatFontScale; font_family?: ChatFontFamily }) => {
    if (patch.font_scale) setSelectedFontScale(patch.font_scale);
    if (patch.font_family) setSelectedFontFamily(patch.font_family);
    onOptimisticFontChange?.(patch);
    try {
      await updateUserMessageSettings(userId, patch);
      void onRefreshSettings();
      showToast('Yazı görünümü güncellendi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Yazı görünümü güncellenemedi.');
    }
  };

  const handleDisappearingChange = async (ttl: DisappearingTtlSeconds) => {
    setBusy(true);
    try {
      await setDisappearingMessages(conversation.id, ttl);
      await onRefreshConversation();
      showToast(
        ttl === 0
          ? 'Süreli mesajlar kapatıldı.'
          : `Yeni mesajlar ${ttl === 86400 ? '24 saat' : '7 gün'} sonra otomatik silinecek.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Güncellenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNickname = async (targetUserId: string) => {
    setBusy(true);
    try {
      await setConversationNickname(conversation.id, targetUserId, nickInputs[targetUserId] || '');
      await onRefreshConversation();
      showToast('Takma ad kaydedildi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Takma ad kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNewGroupFromDirect = async () => {
    const memberIds = Array.from(
      new Set([other?.user_id, ...newGroupSelectedIds].filter((x): x is string => Boolean(x)))
    );
    if (memberIds.length === 0) return;
    setBusy(true);
    try {
      const newConvId = await createGroupConversation(
        newGroupName.trim() || 'Yeni Grup Sohbeti',
        memberIds
      );
      onClose();
      navigate(`/messages/${newConvId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grup oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChatForMe = async () => {
    setBusy(true);
    try {
      await updateConversationMemberPrefs(conversation.id, userId, {
        deleted_before_at: new Date().toISOString(),
        is_pinned: false,
      });
      onClose();
      onDeletedFromList();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`reka-details-overlay reka-details-overlay--themed ${
        activeThemeSurface.isDark ? 'reka-details-overlay--dark' : 'reka-details-overlay--light'
      }`}
      data-chat-theme={activeThemeId}
      style={activeThemeVars}
      role="dialog"
      aria-modal="true"
      aria-label="Sohbet ayrıntıları"
    >
      {activeThemeDef.artworkUrl && (
        <div
          className="reka-details-theme-bg"
          aria-hidden="true"
          style={{ backgroundImage: `url(${activeThemeDef.artworkUrl})` }}
        />
      )}
      <input
        ref={avatarFileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadGroupPhotoBlob(f);
          e.currentTarget.value = '';
        }}
      />
      <header className="reka-details-header">
        <button
          type="button"
          className="reka-msg-icon-btn"
          onClick={() => (view === 'main' ? onClose() : setView('main'))}
          aria-label="Geri"
        >
          <ArrowLeft size={20} />
        </button>
        <h2>
          {view === 'main'
            ? 'Sohbet Ayrıntıları'
            : view === 'search'
              ? 'Sohbette Ara'
              : view === 'customize'
                ? 'Özelleştir'
                : view === 'disappearing'
                  ? 'Süreli Mesajlar'
                  : view === 'privacy'
                    ? 'Gizlilik ve Emniyet'
                    : view === 'nicknames'
                      ? 'Takma Adlar'
                      : view === 'create_group'
                        ? 'Yeni Grup Sohbeti'
                        : view === 'group_manage'
                          ? isCommunity
                            ? 'Topluluk Yönetimi'
                            : 'Grup Yönetimi'
                          : 'Şikâyet Et'}
        </h2>
        <button type="button" className="reka-msg-icon-btn" onClick={onClose} aria-label="Kapat">
          <X size={19} />
        </button>
      </header>

      {statusNotice && (
        <div className="reka-inline-banner" role="status">
          {statusNotice}
        </div>
      )}

      <div className="reka-details-scroll">
        {view === 'main' && (
          <>
            <div className="reka-details-hero">
              {isGroup && isAdmin ? (
                <button
                  type="button"
                  className="reka-group-avatar-edit-btn"
                  disabled={uploadingAvatar}
                  onClick={() => void handlePickGroupPhoto()}
                  aria-label="Grup fotoğrafını değiştir"
                  title="Grup fotoğrafını değiştir"
                >
                  <RekaAvatar
                    src={conversation.groupAvatarUrl}
                    displayName={displayName}
                    username="grup"
                    size={84}
                    disablePhotoPreview
                  />
                  <span className="reka-group-avatar-cam-badge" aria-hidden="true">
                    <Camera size={15} />
                  </span>
                </button>
              ) : (
                <RekaAvatar
                  src={isGroup ? conversation.groupAvatarUrl : other?.profile.resolvedAvatarUrl}
                  displayName={displayName}
                  username={other?.profile.username || 'grup'}
                  size={84}
                />
              )}
              <h3>{displayName}</h3>
              <p className="reka-details-sub">{subtitle}</p>
              {isGroup && conversation.groupBio && (
                <p className="reka-group-hero-bio">{conversation.groupBio}</p>
              )}
              {!isGroup && other?.nickname && (
                <small className="reka-details-realname">
                  Gerçek profil adı: {other.profile.display_name} (@{other.profile.username})
                </small>
              )}

              {/* Referans Görsel 2'deki 4 hızlı eylem ikonu */}
              <div className="reka-details-quick-grid">
                <button
                  type="button"
                  className="reka-details-quick-btn"
                  onClick={() => {
                    if (isGroup) {
                      setView('group_manage');
                    } else if (other) {
                      onClose();
                      navigate(`/u/${other.profile.username}`);
                    }
                  }}
                >
                  <span className="reka-details-quick-circle">
                    {isGroup ? <Users size={20} /> : <User size={20} />}
                  </span>
                  <span>{isGroup ? 'Üyeler' : 'Profil'}</span>
                </button>

                <button
                  type="button"
                  className="reka-details-quick-btn"
                  onClick={() => setView('search')}
                >
                  <span className="reka-details-quick-circle">
                    <Search size={20} />
                  </span>
                  <span>Ara</span>
                </button>

                <button
                  type="button"
                  className="reka-details-quick-btn"
                  disabled={busy}
                  onClick={() => void handleToggleMuteMessages()}
                >
                  <span className="reka-details-quick-circle">
                    {isMutedMessages ? <BellOff size={20} /> : <Bell size={20} />}
                  </span>
                  <span>{isMutedMessages ? 'Sesi Aç' : 'Sessize Al'}</span>
                </button>

                <button
                  type="button"
                  className="reka-details-quick-btn"
                  onClick={() => setView('privacy')}
                >
                  <span className="reka-details-quick-circle">
                    <MoreHorizontal size={20} />
                  </span>
                  <span>Seçenekler</span>
                </button>
              </div>
            </div>

            <div className="reka-details-list">
              <button
                type="button"
                className="reka-details-row"
                onClick={() => setView('customize')}
              >
                <span
                  className="reka-theme-swatch-dot"
                  style={
                    CHAT_THEMES[activeThemeId]?.artworkUrl
                      ? {
                        backgroundImage: `url(${CHAT_THEMES[activeThemeId].artworkUrl})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        borderColor: '#9D6F37',
                      }
                      : { background: CHAT_THEMES[activeThemeId].outgoingBg }
                  }
                />
                <div className="reka-details-row-text">
                  <strong>Özelleştir</strong>
                  <span>
                    {isGroup
                      ? 'Grup fotoğrafı, adı, biyografisi ve mesaj stilleri'
                      : `Mesaj stilleri · ${CHAT_THEMES[activeThemeId].label}`}
                  </span>
                </div>
              </button>

              <button
                type="button"
                className="reka-details-row"
                onClick={() => onOpenThemeSongPicker?.()}
              >
                <Music2 size={20} />
                <div className="reka-details-row-text">
                  <strong>Tema Şarkısı</strong>
                  <span>
                    {activeThemeSong
                      ? `${activeThemeSong.title}${activeThemeSong.artist ? ` · ${activeThemeSong.artist}` : ''}`
                      : 'Şarkı seçin'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                className="reka-details-row"
                onClick={() => setView('disappearing')}
              >
                <Clock size={20} />
                <div className="reka-details-row-text">
                  <strong>Süreli mesajlar</strong>
                  <span>
                    {conversation.disappearing_ttl_seconds === 0
                      ? 'Kapalı'
                      : conversation.disappearing_ttl_seconds === 86400
                        ? '24 saat'
                        : '7 gün'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={lyricsEnabled}
                className={`reka-details-row reka-details-row--toggle ${
                  lyricsEnabled ? 'is-active' : ''
                }`}
                onClick={() => {
                  const next = !lyricsEnabled;
                  setLyricsEnabled(next);
                  setChatLyricsEnabled(conversation.id, next);
                  setStatusNotice(
                    next
                      ? 'Şarkı sözleri açıldı. Müzik çalarken sohbet arka planında akacak.'
                      : 'Şarkı sözleri kapatıldı.'
                  );
                }}
              >
                <Sparkles size={20} />
                <div className="reka-details-row-text">
                  <strong>Şarkı Sözleri</strong>
                  <span>
                    {lyricsEnabled
                      ? 'Açık · Şarkıyla uyumlu arka plan akışı'
                      : 'Kapalı · DM boş alanlarında şık söz akışı'}
                  </span>
                </div>
                <span
                  className={`reka-details-switch ${lyricsEnabled ? 'is-on' : ''}`}
                  aria-hidden="true"
                >
                  <span className="reka-details-switch-thumb" />
                </span>
              </button>

              <button
                type="button"
                className="reka-details-row"
                onClick={() => setView('privacy')}
              >
                <Shield size={20} />
                <div className="reka-details-row-text">
                  <strong>Gizlilik ve emniyet</strong>
                  <span>Okundu bilgisi, arama sesi, engelleme, kısıtlama, şikâyet</span>
                </div>
              </button>

              <button
                type="button"
                className="reka-details-row"
                onClick={() => setView('nicknames')}
              >
                <UserCheck size={20} />
                <div className="reka-details-row-text">
                  <strong>Takma adlar</strong>
                  <span>Sohbet içi takma adları düzenle</span>
                </div>
              </button>

              {isGroup ? (
                <button
                  type="button"
                  className="reka-details-row"
                  onClick={() => setView('group_manage')}
                >
                  <Users size={20} />
                  <div className="reka-details-row-text">
                    <strong>Grup bilgileri ve davet bağlantısı</strong>
                    <span>
                      {conversation.members.length}/{CHAT_MEDIA_LIMITS.MAX_GROUP_MEMBERS} üye
                    </span>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  className="reka-details-row"
                  onClick={() => setView('create_group')}
                >
                  <UserPlus size={20} />
                  <div className="reka-details-row-text">
                    <strong>Grup sohbeti oluştur</strong>
                    <span>{other?.profile.display_name} ile yeni bir grup başlat</span>
                  </div>
                </button>
              )}
            </div>

            {/* Paylaşılan Medya / Bağlantılar / Reka İçerikleri */}
            <section className="reka-shared-section">
              <div className="reka-shared-tabs">
                <button
                  type="button"
                  className={`reka-pill-btn ${sharedTab === 'media' ? 'reka-pill-btn--primary' : ''}`}
                  onClick={() => setSharedTab('media')}
                >
                  Paylaşılan medya ({sharedMedia.length})
                </button>
                <button
                  type="button"
                  className={`reka-pill-btn ${sharedTab === 'links' ? 'reka-pill-btn--primary' : ''}`}
                  onClick={() => setSharedTab('links')}
                >
                  Bağlantılar ({sharedLinks.length})
                </button>
                <button
                  type="button"
                  className={`reka-pill-btn ${sharedTab === 'reka' ? 'reka-pill-btn--primary' : ''}`}
                  onClick={() => setSharedTab('reka')}
                >
                  Reka ({sharedReka.length})
                </button>
              </div>

              {sharedTab === 'media' &&
                (sharedMedia.length === 0 ? (
                  <div className="reka-empty-muted">
                    Bu sohbette paylaşılan fotoğraf ve videolar burada görünecek.
                  </div>
                ) : (
                  <div className="reka-shared-media-grid">
                    {sharedMedia.map((att, idx) => (
                      <button
                        key={att.id}
                        type="button"
                        className="reka-shared-media-tile"
                        onClick={() => onOpenLightbox(sharedMedia, idx)}
                      >
                        {att.media_type === 'video' ? (
                          <video src={att.signedUrl || undefined} muted />
                        ) : (
                          <img src={att.signedUrl || undefined} alt="Paylaşılan medya" loading="lazy" />
                        )}
                      </button>
                    ))}
                  </div>
                ))}

              {sharedTab === 'links' &&
                (sharedLinks.length === 0 ? (
                  <div className="reka-empty-muted">Paylaşılan bağlantı yok.</div>
                ) : (
                  <div className="reka-shared-list">
                    {sharedLinks.map((l) => (
                      <a
                        key={l.id}
                        href={l.url}
                        target="_blank"
                        rel="noreferrer"
                        className="reka-shared-link-row"
                      >
                        <Link2 size={15} />
                        <span>{l.url}</span>
                      </a>
                    ))}
                  </div>
                ))}

              {sharedTab === 'reka' &&
                (sharedReka.length === 0 ? (
                  <div className="reka-empty-muted">Paylaşılan Reka içeriği yok.</div>
                ) : (
                  <div className="reka-shared-list">
                    {sharedReka.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="reka-shared-link-row"
                        onClick={() => {
                          onClose();
                          onJumpToMessage(r.id);
                        }}
                      >
                        <span>
                          {r.type.toUpperCase()} · {formatRelativeTurkishTime(r.created_at)}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
            </section>
          </>
        )}

        {view === 'search' && (
          <div className="reka-details-subpanel">
            <div className="reka-tray-search-row">
              <div className="reka-tray-search-box">
                <Search size={16} />
                <input
                  type="search"
                  placeholder="Mesajlarda kelime ara..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRunSearch();
                  }}
                />
              </div>
              <button
                type="button"
                className="reka-pill-btn reka-pill-btn--primary"
                disabled={searching}
                onClick={() => void handleRunSearch()}
              >
                Ara
              </button>
            </div>

            {searchResults.length === 0 && searchQuery.trim() && !searching && (
              <div className="reka-empty-muted">Eşleşen mesaj bulunamadı.</div>
            )}

            <div className="reka-search-result-list">
              {searchResults.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="reka-search-result-row"
                  onClick={() => {
                    onClose();
                    onJumpToMessage(r.id);
                  }}
                >
                  <strong>{r.body}</strong>
                  <span>{new Date(r.created_at).toLocaleString('tr-TR')}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'customize' && (
          <div className="reka-details-subpanel reka-customize-panel">
            {isGroup && (
              <>
                {/* 1) Grup Fotoğrafı Değiştir */}
                <section className="reka-customize-card">
                  <div className="reka-customize-card-head">
                    <strong>Grup Fotoğrafı</strong>
                    <span>
                      {isAdmin
                        ? 'Grubun görünen profil fotoğrafını değiştir'
                        : 'Yalnızca grup yöneticileri değiştirebilir'}
                    </span>
                  </div>
                  <div className="reka-customize-photo-row">
                    <RekaAvatar
                      src={conversation.groupAvatarUrl}
                      displayName={displayName}
                      username="grup"
                      size={60}
                      disablePhotoPreview
                    />
                    {isAdmin ? (
                      <button
                        type="button"
                        className="reka-customize-action-btn"
                        disabled={uploadingAvatar}
                        onClick={() => void handlePickGroupPhoto()}
                      >
                        <Camera size={16} />
                        <span>
                          {uploadingAvatar ? 'Yükleniyor...' : 'Grup fotoğrafını değiştir'}
                        </span>
                      </button>
                    ) : (
                      <span className="reka-customize-readonly-note">
                        Fotoğrafı sadece yöneticiler güncelleyebilir.
                      </span>
                    )}
                  </div>
                </section>

                {/* 2) Grup Adı Değiştir */}
                <section className="reka-customize-card">
                  <div className="reka-customize-card-head">
                    <strong>Grup Adı</strong>
                    <span>En fazla 60 karakter</span>
                  </div>
                  {isAdmin ? (
                    <div className="reka-customize-input-stack">
                      <input
                        type="text"
                        maxLength={60}
                        className="reka-customize-input"
                        value={groupTitleInput}
                        onChange={(e) => setGroupTitleInput(e.target.value)}
                        placeholder="Grup adını yaz..."
                      />
                      <button
                        type="button"
                        className="reka-customize-action-btn reka-customize-action-btn--primary"
                        disabled={busy || !groupTitleInput.trim()}
                        onClick={() => void handleSaveGroupTitle()}
                      >
                        Grup adını kaydet
                      </button>
                    </div>
                  ) : (
                    <p className="reka-customize-readonly-val">{displayName}</p>
                  )}
                </section>

                {/* 3) Grup Biyografisi */}
                <section className="reka-customize-card">
                  <div className="reka-customize-card-head">
                    <strong>Grup Biyografisi</strong>
                    <span>{groupBioInput.length}/180</span>
                  </div>
                  {isAdmin ? (
                    <div className="reka-customize-input-stack">
                      <textarea
                        rows={3}
                        maxLength={180}
                        className="reka-customize-textarea"
                        value={groupBioInput}
                        onChange={(e) => setGroupBioInput(e.target.value.slice(0, 180))}
                        placeholder="Grup hakkında kısa bir açıklama veya kurallar yaz..."
                      />
                      <button
                        type="button"
                        className="reka-customize-action-btn reka-customize-action-btn--primary"
                        disabled={busy}
                        onClick={() => void handleSaveGroupBio()}
                      >
                        Biyografiyi kaydet
                      </button>
                    </div>
                  ) : (
                    <p className="reka-customize-readonly-val">
                      {conversation.groupBio || 'Henüz grup biyografisi eklenmemiş.'}
                    </p>
                  )}
                </section>
              </>
            )}

            {/* 4) Sohbeti Özelleştir — Tema & Yazı Tipi (Instagram tarzı görsel galeri + canlı önizleme) */}
            <section className="reka-customize-card reka-customize-card--themes">
              <div className="reka-customize-tabs" role="tablist" aria-label="Özelleştirme sekmeleri">
                <button
                  type="button"
                  role="tab"
                  aria-selected={customizeTab === 'theme'}
                  className={`reka-customize-tab ${customizeTab === 'theme' ? 'reka-customize-tab--active' : ''
                    }`}
                  onClick={() => setCustomizeTab('theme')}
                >
                  Tema
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={customizeTab === 'font'}
                  className={`reka-customize-tab ${customizeTab === 'font' ? 'reka-customize-tab--active' : ''
                    }`}
                  onClick={() => setCustomizeTab('font')}
                >
                  Yazı Tipi
                </button>
              </div>

              {customizeTab === 'theme' ? (
                <>
                  <div className="reka-theme-poster-grid">
                    {FEATURED_CHAT_THEME_IDS.map((tid) => {
                      const th = CHAT_THEMES[tid];
                      const isPicked = pendingThemeId === th.id;
                      const isApplied = activeThemeId === th.id;
                      const isAntik = th.id === 'antik_harita';
                      const isKanli = th.id === 'kanli_ay_dehseti';
                      const isKuzey = th.id === 'kuzey_isiklari';
                      const isYilan = th.id === 'yilan';
                      const isNeon = th.id === 'neon_sehri';
                      const isOyunbaz = th.id === 'oyunbaz';
                      const isGeceTozu = th.id === 'gece_tozu';
                      const isGeceVakti = th.id === 'gece_vakti';
                      const isSonsuzluk = th.id === 'sonsuzluk';
                      const isViking = th.id === 'viking';
                      const isKontrol = th.id === 'kontrol';
                      const isGunBatimi = th.id === 'gun_batimi';
                      const isParca = th.id === 'parca';
                      const isOzgurluk = th.id === 'ozgurluk';
                      const isDirenis = th.id === 'direnis';
                      const isCennet = th.id === 'cennet_parlakligi';
                      const isYanlisSon = th.id === 'yanlis_son';
                      const isSakinGece = th.id === 'sakin_gece';
                      const isParamparca = th.id === 'paramparca';
                      const isYinYang = th.id === 'yin_yang';
                      const isKitsune = th.id === 'kitsune';
                      const isOkyanus = th.id === 'okyanus';
                      const isBackrooms = th.id === 'backrooms';
                      const isHelloKity = th.id === 'hello_kity_aski';
                      const isBuzul = th.id === 'buzul_parcaciklar';
                      const isTutulma = th.id === 'tutulma';
                      const isYananFerman = th.id === 'yanan_ferman';
                      const isMahkumiyet = th.id === 'mahkumiyet';
                      const isMezuniyet = th.id === 'mezuniyet';
                      const isSarmasik = th.id === 'sarmasik';
                      const isPetek = th.id === 'petek';
                      const isKorsan = th.id === 'korsan';
                      const isKahve = th.id === 'kahve';
                      const isMercan = th.id === 'mercan';
                      const isMisir = th.id === 'misir';
                      const isKizilEjder = th.id === 'kizil_ejder';
                      const isYeniYil = th.id === 'yeni_yil';
                      const isHayal = th.id === 'hayal';
                      const isUzakUzay = th.id === 'uzak_uzay';
                      const isUzakGalaksi = th.id === 'uzak_galaksi';
                      return (
                        <button
                          key={th.id}
                          type="button"
                          disabled={busy}
                          className={`reka-theme-poster-card ${isPicked ? 'reka-theme-poster-card--selected' : ''
                            } ${isAntik ? 'reka-theme-poster-card--antik' : ''} ${isKanli ? 'reka-theme-poster-card--kanli' : ''
                            } ${isKuzey ? 'reka-theme-poster-card--kuzey' : ''} ${isYilan ? 'reka-theme-poster-card--yilan' : ''
                            } ${isNeon ? 'reka-theme-poster-card--neon' : ''} ${isOyunbaz ? 'reka-theme-poster-card--oyunbaz' : ''
                            } ${isGeceTozu ? 'reka-theme-poster-card--gece-tozu' : ''} ${isGeceVakti ? 'reka-theme-poster-card--gece-vakti' : ''
                            } ${isSonsuzluk ? 'reka-theme-poster-card--sonsuzluk' : ''} ${isViking ? 'reka-theme-poster-card--viking' : ''
                            } ${isKontrol ? 'reka-theme-poster-card--kontrol' : ''} ${isGunBatimi ? 'reka-theme-poster-card--gun-batimi' : ''
                            } ${isParca ? 'reka-theme-poster-card--parca' : ''} ${isOzgurluk ? 'reka-theme-poster-card--ozgurluk' : ''
                            } ${isDirenis ? 'reka-theme-poster-card--direnis' : ''} ${isCennet ? 'reka-theme-poster-card--cennet' : ''
                            } ${isYanlisSon ? 'reka-theme-poster-card--yanlis-son' : ''} ${isSakinGece ? 'reka-theme-poster-card--sakin-gece' : ''
                            } ${isParamparca ? 'reka-theme-poster-card--paramparca' : ''} ${isYinYang ? 'reka-theme-poster-card--yin-yang' : ''
                            } ${isKitsune ? 'reka-theme-poster-card--kitsune' : ''} ${isOkyanus ? 'reka-theme-poster-card--okyanus' : ''
                            } ${isBackrooms ? 'reka-theme-poster-card--backrooms' : ''} ${isHelloKity ? 'reka-theme-poster-card--hello-kity' : ''
                            } ${isBuzul ? 'reka-theme-poster-card--buzul' : ''} ${isTutulma ? 'reka-theme-poster-card--tutulma' : ''
                            } ${isYananFerman ? 'reka-theme-poster-card--yanan-ferman' : ''} ${isMahkumiyet ? 'reka-theme-poster-card--mahkumiyet' : ''
                            } ${isMezuniyet ? 'reka-theme-poster-card--mezuniyet' : ''} ${isSarmasik ? 'reka-theme-poster-card--sarmasik' : ''
                            } ${isPetek ? 'reka-theme-poster-card--petek' : ''} ${isKorsan ? 'reka-theme-poster-card--korsan' : ''} ${isKahve ? 'reka-theme-poster-card--kahve' : ''} ${isMercan ? 'reka-theme-poster-card--mercan' : ''} ${isMisir ? 'reka-theme-poster-card--misir' : ''} ${isKizilEjder ? 'reka-theme-poster-card--kizil-ejder' : ''} ${isYeniYil ? 'reka-theme-poster-card--yeni-yil' : ''} ${isHayal ? 'reka-theme-poster-card--hayal' : ''} ${isUzakUzay ? 'reka-theme-poster-card--uzak-uzay' : ''} ${isUzakGalaksi ? 'reka-theme-poster-card--uzak-galaksi' : ''
                            }`}
                          onClick={() => {
                            setPendingThemeId(th.id);
                            preloadThemeArtwork(th.id);
                          }}
                        >
                          <div
                            className="reka-theme-poster-art"
                            style={{ background: th.canvasBg }}
                          >
                            {th.artworkUrl && (
                              <img
                                src={th.artworkUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="reka-theme-poster-img"
                                aria-hidden="true"
                              />
                            )}
                            {isApplied && (
                              <span className="reka-theme-poster-active-tag">Aktif</span>
                            )}
                            {isAntik && (
                              <div className="reka-theme-poster-mini-header" aria-hidden="true">
                                <span />
                              </div>
                            )}
                            {isKanli && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--kanli"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isKuzey && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--kuzey"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isYilan && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--yilan"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isNeon && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--neon"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isOyunbaz && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--oyunbaz"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isGeceTozu && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--gece-tozu"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isGeceVakti && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--gece-vakti"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isSonsuzluk && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--sonsuzluk"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isViking && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--viking"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isKontrol && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--kontrol"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isGunBatimi && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--gun-batimi"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isParca && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--parca"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isOzgurluk && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--ozgurluk"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isDirenis && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--direnis"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isCennet && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--cennet"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isYanlisSon && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--yanlis-son"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isSakinGece && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--sakin-gece"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isParamparca && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--paramparca"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isYinYang && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--yin-yang"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isKitsune && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--kitsune"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isOkyanus && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--okyanus"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isBackrooms && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--backrooms"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isHelloKity && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--hello-kity"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isBuzul && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--buzul"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isTutulma && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--tutulma"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isYananFerman && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--yanan-ferman"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isMahkumiyet && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--mahkumiyet"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isMezuniyet && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--mezuniyet"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isSarmasik && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--sarmasik"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isPetek && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--petek"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isKorsan && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--korsan"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isKahve && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--kahve"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isMercan && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--mercan"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isMisir && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--misir"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isKizilEjder && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--kizil-ejder"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isYeniYil && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--yeni-yil"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isHayal && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--hayal"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isUzakUzay && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--uzak-uzay"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            {isUzakGalaksi && (
                              <div
                                className="reka-theme-poster-mini-header reka-theme-poster-mini-header--uzak-galaksi"
                                aria-hidden="true"
                              >
                                <span />
                              </div>
                            )}
                            <div className="reka-theme-poster-bubbles">
                              <span
                                className={`reka-theme-poster-b reka-theme-poster-b--in ${isAntik ? 'reka-theme-poster-b--antik-in' : ''
                                  } ${isKanli ? 'reka-theme-poster-b--kanli-in' : ''} ${isKuzey ? 'reka-theme-poster-b--kuzey-in' : ''
                                  } ${isYilan ? 'reka-theme-poster-b--yilan-in' : ''} ${isNeon ? 'reka-theme-poster-b--neon-in' : ''
                                  } ${isOyunbaz ? 'reka-theme-poster-b--oyunbaz-in' : ''} ${isGeceTozu ? 'reka-theme-poster-b--gece-tozu-in' : ''
                                  } ${isGeceVakti ? 'reka-theme-poster-b--gece-vakti-in' : ''} ${isSonsuzluk ? 'reka-theme-poster-b--sonsuzluk-in' : ''
                                  } ${isViking ? 'reka-theme-poster-b--viking-in' : ''} ${isKontrol ? 'reka-theme-poster-b--kontrol-in' : ''
                                  } ${isGunBatimi ? 'reka-theme-poster-b--gun-batimi-in' : ''} ${isParca ? 'reka-theme-poster-b--parca-in' : ''
                                  } ${isOzgurluk ? 'reka-theme-poster-b--ozgurluk-in' : ''} ${isDirenis ? 'reka-theme-poster-b--direnis-in' : ''
                                  } ${isCennet ? 'reka-theme-poster-b--cennet-in' : ''} ${isYanlisSon ? 'reka-theme-poster-b--yanlis-son-in' : ''
                                  } ${isSakinGece ? 'reka-theme-poster-b--sakin-gece-in' : ''} ${isParamparca ? 'reka-theme-poster-b--paramparca-in' : ''
                                  } ${isYinYang ? 'reka-theme-poster-b--yin-yang-in' : ''} ${isKitsune ? 'reka-theme-poster-b--kitsune-in' : ''
                                  } ${isOkyanus ? 'reka-theme-poster-b--okyanus-in' : ''} ${isBackrooms ? 'reka-theme-poster-b--backrooms-in' : ''
                                  } ${isHelloKity ? 'reka-theme-poster-b--hello-kity-in' : ''} ${isBuzul ? 'reka-theme-poster-b--buzul-in' : ''
                                  } ${isTutulma ? 'reka-theme-poster-b--tutulma-in' : ''} ${isYananFerman ? 'reka-theme-poster-b--yanan-ferman-in' : ''} ${isMahkumiyet ? 'reka-theme-poster-b--mahkumiyet-in' : ''} ${isMezuniyet ? 'reka-theme-poster-b--mezuniyet-in' : ''} ${isSarmasik ? 'reka-theme-poster-b--sarmasik-in' : ''} ${isPetek ? 'reka-theme-poster-b--petek-in' : ''} ${isKorsan ? 'reka-theme-poster-b--korsan-in' : ''} ${isKahve ? 'reka-theme-poster-b--kahve-in' : ''} ${isMercan ? 'reka-theme-poster-b--mercan-in' : ''} ${isMisir ? 'reka-theme-poster-b--misir-in' : ''} ${isKizilEjder ? 'reka-theme-poster-b--kizil-ejder-in' : ''} ${isYeniYil ? 'reka-theme-poster-b--yeni-yil-in' : ''} ${isHayal ? 'reka-theme-poster-b--hayal-in' : ''} ${isUzakUzay ? 'reka-theme-poster-b--uzak-uzay-in' : ''} ${isUzakGalaksi ? 'reka-theme-poster-b--uzak-galaksi-in' : ''}`}
                                style={{
                                  background: th.incomingBg,
                                  color: th.incomingText,
                                }}
                              >
                                Selam
                              </span>
                              <span
                                className={`reka-theme-poster-b reka-theme-poster-b--out ${isAntik ? 'reka-theme-poster-b--antik-out' : ''
                                  } ${isKanli ? 'reka-theme-poster-b--kanli-out' : ''} ${isKuzey ? 'reka-theme-poster-b--kuzey-out' : ''
                                  } ${isYilan ? 'reka-theme-poster-b--yilan-out' : ''} ${isNeon ? 'reka-theme-poster-b--neon-out' : ''
                                  } ${isOyunbaz ? 'reka-theme-poster-b--oyunbaz-out' : ''} ${isGeceTozu ? 'reka-theme-poster-b--gece-tozu-out' : ''
                                  } ${isGeceVakti ? 'reka-theme-poster-b--gece-vakti-out' : ''} ${isSonsuzluk ? 'reka-theme-poster-b--sonsuzluk-out' : ''
                                  } ${isViking ? 'reka-theme-poster-b--viking-out' : ''} ${isKontrol ? 'reka-theme-poster-b--kontrol-out' : ''
                                  } ${isGunBatimi ? 'reka-theme-poster-b--gun-batimi-out' : ''} ${isParca ? 'reka-theme-poster-b--parca-out' : ''
                                  } ${isOzgurluk ? 'reka-theme-poster-b--ozgurluk-out' : ''} ${isDirenis ? 'reka-theme-poster-b--direnis-out' : ''
                                  } ${isCennet ? 'reka-theme-poster-b--cennet-out' : ''} ${isYanlisSon ? 'reka-theme-poster-b--yanlis-son-out' : ''
                                  } ${isSakinGece ? 'reka-theme-poster-b--sakin-gece-out' : ''} ${isParamparca ? 'reka-theme-poster-b--paramparca-out' : ''
                                  } ${isYinYang ? 'reka-theme-poster-b--yin-yang-out' : ''} ${isKitsune ? 'reka-theme-poster-b--kitsune-out' : ''
                                  } ${isOkyanus ? 'reka-theme-poster-b--okyanus-out' : ''} ${isBackrooms ? 'reka-theme-poster-b--backrooms-out' : ''
                                  } ${isHelloKity ? 'reka-theme-poster-b--hello-kity-out' : ''} ${isBuzul ? 'reka-theme-poster-b--buzul-out' : ''
                                  } ${isTutulma ? 'reka-theme-poster-b--tutulma-out' : ''} ${isYananFerman ? 'reka-theme-poster-b--yanan-ferman-out' : ''} ${isMahkumiyet ? 'reka-theme-poster-b--mahkumiyet-out' : ''} ${isMezuniyet ? 'reka-theme-poster-b--mezuniyet-out' : ''} ${isSarmasik ? 'reka-theme-poster-b--sarmasik-out' : ''} ${isPetek ? 'reka-theme-poster-b--petek-out' : ''} ${isKorsan ? 'reka-theme-poster-b--korsan-out' : ''} ${isKahve ? 'reka-theme-poster-b--kahve-out' : ''} ${isMercan ? 'reka-theme-poster-b--mercan-out' : ''} ${isMisir ? 'reka-theme-poster-b--misir-out' : ''} ${isKizilEjder ? 'reka-theme-poster-b--kizil-ejder-out' : ''} ${isYeniYil ? 'reka-theme-poster-b--yeni-yil-out' : ''} ${isHayal ? 'reka-theme-poster-b--hayal-out' : ''} ${isUzakUzay ? 'reka-theme-poster-b--uzak-uzay-out' : ''} ${isUzakGalaksi ? 'reka-theme-poster-b--uzak-galaksi-out' : ''}`}
                                style={{
                                  background: th.outgoingBg,
                                  color: th.outgoingText,
                                }}
                              >
                                Merhaba!
                              </span>
                            </div>
                          </div>
                          <span className="reka-theme-poster-label">{th.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  {/* Canlı Yazı Stili Önizleme */}
                  {(() => {
                    const activeFontDef = getChatFontStyleDef(selectedFontFamily);
                    const fontPreviewCss = getChatFontPreviewStyle(activeFontDef);
                    const scalePx =
                      selectedFontScale === 'sm' ? '13.5px' : selectedFontScale === 'lg' ? '17px' : '15px';
                    return (
                      <div className="reka-font-live-preview">
                        <div className="reka-font-live-preview-head">
                          <span className="reka-field-label">Canlı Önizleme</span>
                          <span className="reka-font-live-badge">{activeFontDef.label}</span>
                        </div>
                        <div
                          className="reka-font-live-bubbles"
                          style={{ ...fontPreviewCss, fontSize: scalePx }}
                        >
                          <div className="reka-font-preview-bubble reka-font-preview-bubble--in">
                            Selam! Yeni yazı stilin harika görünüyor ✨
                          </div>
                          <div className="reka-font-preview-bubble reka-font-preview-bubble--out">
                            Teşekkürler, çok beğendim!
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="reka-customize-style-group">
                    <span className="reka-field-label">Yazı Boyutu</span>
                    <div className="reka-customize-grid-3">
                      {(
                        [
                          { id: 'sm', label: 'Küçük' },
                          { id: 'md', label: 'Normal' },
                          { id: 'lg', label: 'Büyük' },
                        ] as const
                      ).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`reka-style-option-btn ${selectedFontScale === s.id
                            ? 'reka-style-option-btn--active'
                            : ''
                            }`}
                          onClick={() => void handleUpdateFont({ font_scale: s.id })}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="reka-customize-style-group">
                    <div className="reka-font-section-head">
                      <span className="reka-field-label">Mesaj Yazım Türü</span>
                      <span className="reka-font-count-pill">{CHAT_FONT_STYLES.length} stil</span>
                    </div>
                    <div className="reka-font-style-grid">
                      {CHAT_FONT_STYLES.map((f) => {
                        const isSelected = selectedFontFamily === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            className={`reka-font-style-card ${
                              isSelected ? 'reka-font-style-card--active' : ''
                            }`}
                            onClick={() => void handleUpdateFont({ font_family: f.id })}
                          >
                            <span
                              className="reka-font-style-sample"
                              style={getChatFontPreviewStyle(f)}
                            >
                              {f.sample}
                            </span>
                            <span className="reka-font-style-name">
                              <span>{f.label}</span>
                              {isSelected && <Check size={13} aria-hidden="true" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Canlı Tema Önizleme Modalı (Görsel 2'deki gibi) */}
            {previewThemeId && (() => {
              const pTheme = CHAT_THEMES[previewThemeId] || CHAT_THEMES.mecnun_buz;
              const isAntik = pTheme.id === 'antik_harita';
              const isKanli = pTheme.id === 'kanli_ay_dehseti';
              const isKuzey = pTheme.id === 'kuzey_isiklari';
              const isYilan = pTheme.id === 'yilan';
              const isNeon = pTheme.id === 'neon_sehri';
              const isOyunbaz = pTheme.id === 'oyunbaz';
              const isGeceTozu = pTheme.id === 'gece_tozu';
              const isGeceVakti = pTheme.id === 'gece_vakti';
              const isSonsuzluk = pTheme.id === 'sonsuzluk';
              const isViking = pTheme.id === 'viking';
              const isKontrol = pTheme.id === 'kontrol';
              const isGunBatimi = pTheme.id === 'gun_batimi';
              const isParca = pTheme.id === 'parca';
              const isOzgurluk = pTheme.id === 'ozgurluk';
              const isDirenis = pTheme.id === 'direnis';
              const isCennet = pTheme.id === 'cennet_parlakligi';
              const isYanlisSon = pTheme.id === 'yanlis_son';
              const isSakinGece = pTheme.id === 'sakin_gece';
              const isParamparca = pTheme.id === 'paramparca';
              const isYinYang = pTheme.id === 'yin_yang';
              const isKitsune = pTheme.id === 'kitsune';
              const isOkyanus = pTheme.id === 'okyanus';
              const isBackrooms = pTheme.id === 'backrooms';
              const isHelloKity = pTheme.id === 'hello_kity_aski';
              const isBuzul = pTheme.id === 'buzul_parcaciklar';
              const isTutulma = pTheme.id === 'tutulma';
              const isYananFerman = pTheme.id === 'yanan_ferman';
              const isMahkumiyet = pTheme.id === 'mahkumiyet';
              const isMezuniyet = pTheme.id === 'mezuniyet';
              const isSarmasik = pTheme.id === 'sarmasik';
              const isPetek = pTheme.id === 'petek';
              const isKorsan = pTheme.id === 'korsan';
              const isKahve = pTheme.id === 'kahve';
              const isMercan = pTheme.id === 'mercan';
              const isMisir = pTheme.id === 'misir';
              const isKizilEjder = pTheme.id === 'kizil_ejder';
              const isYeniYil = pTheme.id === 'yeni_yil';
              const isHayal = pTheme.id === 'hayal';
              const isUzakUzay = pTheme.id === 'uzak_uzay';
              const isUzakGalaksi = pTheme.id === 'uzak_galaksi';
              const modalNode = (
                <div
                  className="reka-theme-preview-backdrop"
                  role="dialog"
                  aria-modal="true"
                  aria-label={`${pTheme.label} Önizlemesi`}
                  onClick={() => setPreviewThemeId(null)}
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`reka-theme-preview-sheet ${isAntik ? 'reka-theme-preview-sheet--antik' : ''
                      } ${isKanli ? 'reka-theme-preview-sheet--kanli' : ''} ${isKuzey ? 'reka-theme-preview-sheet--kuzey' : ''
                      } ${isYilan ? 'reka-theme-preview-sheet--yilan' : ''} ${isNeon ? 'reka-theme-preview-sheet--neon' : ''
                      } ${isOyunbaz ? 'reka-theme-preview-sheet--oyunbaz' : ''} ${isGeceTozu ? 'reka-theme-preview-sheet--gece-tozu' : ''
                      } ${isGeceVakti ? 'reka-theme-preview-sheet--gece-vakti' : ''} ${isSonsuzluk ? 'reka-theme-preview-sheet--sonsuzluk' : ''
                      } ${isViking ? 'reka-theme-preview-sheet--viking' : ''} ${isKontrol ? 'reka-theme-preview-sheet--kontrol' : ''
                      } ${isGunBatimi ? 'reka-theme-preview-sheet--gun-batimi' : ''} ${isParca ? 'reka-theme-preview-sheet--parca' : ''
                      } ${isOzgurluk ? 'reka-theme-preview-sheet--ozgurluk' : ''} ${isDirenis ? 'reka-theme-preview-sheet--direnis' : ''
                      } ${isCennet ? 'reka-theme-preview-sheet--cennet' : ''} ${isYanlisSon ? 'reka-theme-preview-sheet--yanlis-son' : ''
                      } ${isSakinGece ? 'reka-theme-preview-sheet--sakin-gece' : ''} ${isParamparca ? 'reka-theme-preview-sheet--paramparca' : ''
                      } ${isYinYang ? 'reka-theme-preview-sheet--yin-yang' : ''} ${isKitsune ? 'reka-theme-preview-sheet--kitsune' : ''
                      } ${isOkyanus ? 'reka-theme-preview-sheet--okyanus' : ''} ${isBackrooms ? 'reka-theme-preview-sheet--backrooms' : ''
                      } ${isHelloKity ? 'reka-theme-preview-sheet--hello-kity' : ''} ${isBuzul ? 'reka-theme-preview-sheet--buzul' : ''
                      } ${isTutulma ? 'reka-theme-preview-sheet--tutulma' : ''} ${isYananFerman ? 'reka-theme-preview-sheet--yanan-ferman' : ''} ${isMahkumiyet ? 'reka-theme-preview-sheet--mahkumiyet' : ''} ${isMezuniyet ? 'reka-theme-preview-sheet--mezuniyet' : ''} ${isSarmasik ? 'reka-theme-preview-sheet--sarmasik' : ''} ${isPetek ? 'reka-theme-preview-sheet--petek' : ''} ${isKorsan ? 'reka-theme-preview-sheet--korsan' : ''} ${isKahve ? 'reka-theme-preview-sheet--kahve' : ''} ${isMercan ? 'reka-theme-preview-sheet--mercan' : ''} ${isMisir ? 'reka-theme-preview-sheet--misir' : ''} ${isKizilEjder ? 'reka-theme-preview-sheet--kizil-ejder' : ''} ${isYeniYil ? 'reka-theme-preview-sheet--yeni-yil' : ''} ${isHayal ? 'reka-theme-preview-sheet--hayal' : ''} ${isUzakUzay ? 'reka-theme-preview-sheet--uzak-uzay' : ''} ${isUzakGalaksi ? 'reka-theme-preview-sheet--uzak-galaksi' : ''}`}
                    style={
                      pTheme.artworkUrl
                        ? {
                          backgroundImage: `url(${pTheme.artworkUrl})`,
                          backgroundSize: isDirenis ? '100% 100%' : 'cover',
                          backgroundPosition: 'center',
                        }
                        : { background: pTheme.canvasBg }
                    }
                  >
                    <div className="reka-theme-preview-head">
                      <strong>{pTheme.label} Önizlemesi</strong>
                      <span>{pTheme.description}</span>
                    </div>

                    <div className="reka-theme-preview-chat">
                      <div
                        className={`reka-bubble reka-bubble--own ${isAntik ? 'reka-antik-preview-own' : ''
                          } ${isKanli ? 'reka-kanli-preview-own' : ''} ${isKuzey ? 'reka-kuzey-preview-own' : ''
                          } ${isYilan ? 'reka-yilan-preview-own' : ''} ${isNeon ? 'reka-neon-preview-own' : ''
                          } ${isOyunbaz ? 'reka-oyunbaz-preview-own' : ''} ${isGeceTozu ? 'reka-gece-tozu-preview-own' : ''
                          } ${isGeceVakti ? 'reka-gece-vakti-preview-own' : ''} ${isSonsuzluk ? 'reka-sonsuzluk-preview-own' : ''
                          } ${isViking ? 'reka-viking-preview-own' : ''} ${isKontrol ? 'reka-kontrol-preview-own' : ''
                          } ${isGunBatimi ? 'reka-gun-batimi-preview-own' : ''} ${isParca ? 'reka-parca-preview-own' : ''
                          } ${isOzgurluk ? 'reka-ozgurluk-preview-own' : ''} ${isDirenis ? 'reka-direnis-preview-own' : ''
                          } ${isCennet ? 'reka-cennet-preview-own' : ''} ${isYanlisSon ? 'reka-yanlis-son-preview-own' : ''
                          } ${isSakinGece ? 'reka-sakin-gece-preview-own' : ''} ${isParamparca ? 'reka-paramparca-preview-own' : ''
                          } ${isYinYang ? 'reka-yin-yang-preview-own' : ''} ${isKitsune ? 'reka-kitsune-preview-own' : ''
                          } ${isOkyanus ? 'reka-okyanus-preview-own' : ''} ${isBackrooms ? 'reka-backrooms-preview-own' : ''
                          } ${isHelloKity ? 'reka-hello-kity-preview-own' : ''} ${isBuzul ? 'reka-buzul-preview-own' : ''
                          } ${isTutulma ? 'reka-tutulma-preview-own' : ''} ${isYananFerman ? 'reka-yanan-ferman-preview-own' : ''} ${isMahkumiyet ? 'reka-mahkumiyet-preview-own' : ''} ${isMezuniyet ? 'reka-mezuniyet-preview-own' : ''} ${isSarmasik ? 'reka-sarmasik-preview-own' : ''} ${isPetek ? 'reka-petek-preview-own' : ''} ${isKorsan ? 'reka-korsan-preview-own' : ''} ${isKahve ? 'reka-kahve-preview-own' : ''} ${isMercan ? 'reka-mercan-preview-own' : ''} ${isMisir ? 'reka-misir-preview-own' : ''} ${isKizilEjder ? 'reka-kizil-ejder-preview-own' : ''} ${isYeniYil ? 'reka-yeni-yil-preview-own' : ''} ${isHayal ? 'reka-hayal-preview-own' : ''} ${isUzakUzay ? 'reka-uzak-uzay-preview-own' : ''} ${isUzakGalaksi ? 'reka-uzak-galaksi-preview-own' : ''}`}
                        style={{
                          background: pTheme.outgoingBg,
                          color: pTheme.outgoingText,
                          alignSelf: 'flex-end',
                        }}
                      >
                        Her tema benzersiz bir deneyim yaratır.
                        <span className="reka-theme-preview-time">19:37</span>
                      </div>

                      <div
                        className={`reka-bubble reka-bubble--own ${isAntik ? 'reka-antik-preview-own' : ''
                          } ${isKanli ? 'reka-kanli-preview-own' : ''} ${isKuzey ? 'reka-kuzey-preview-own' : ''
                          } ${isYilan ? 'reka-yilan-preview-own' : ''} ${isNeon ? 'reka-neon-preview-own' : ''
                          } ${isOyunbaz ? 'reka-oyunbaz-preview-own' : ''} ${isGeceTozu ? 'reka-gece-tozu-preview-own' : ''
                          } ${isGeceVakti ? 'reka-gece-vakti-preview-own' : ''} ${isSonsuzluk ? 'reka-sonsuzluk-preview-own' : ''
                          } ${isViking ? 'reka-viking-preview-own' : ''} ${isKontrol ? 'reka-kontrol-preview-own' : ''
                          } ${isGunBatimi ? 'reka-gun-batimi-preview-own' : ''} ${isParca ? 'reka-parca-preview-own' : ''
                          } ${isOzgurluk ? 'reka-ozgurluk-preview-own' : ''} ${isDirenis ? 'reka-direnis-preview-own' : ''
                          } ${isCennet ? 'reka-cennet-preview-own' : ''} ${isYanlisSon ? 'reka-yanlis-son-preview-own reka-yanlis-son-preview-own--alt' : ''
                          } ${isSakinGece ? 'reka-sakin-gece-preview-own' : ''} ${isParamparca ? 'reka-paramparca-preview-own' : ''
                          } ${isYinYang ? 'reka-yin-yang-preview-own' : ''} ${isKitsune ? 'reka-kitsune-preview-own' : ''
                          } ${isOkyanus ? 'reka-okyanus-preview-own' : ''} ${isBackrooms ? 'reka-backrooms-preview-own' : ''
                          } ${isHelloKity ? 'reka-hello-kity-preview-own' : ''} ${isBuzul ? 'reka-buzul-preview-own' : ''
                          } ${isTutulma ? 'reka-tutulma-preview-own' : ''} ${isYananFerman ? 'reka-yanan-ferman-preview-own' : ''} ${isMahkumiyet ? 'reka-mahkumiyet-preview-own' : ''} ${isMezuniyet ? 'reka-mezuniyet-preview-own' : ''} ${isSarmasik ? 'reka-sarmasik-preview-own' : ''} ${isPetek ? 'reka-petek-preview-own' : ''} ${isKorsan ? 'reka-korsan-preview-own' : ''} ${isKahve ? 'reka-kahve-preview-own' : ''} ${isMercan ? 'reka-mercan-preview-own' : ''} ${isMisir ? 'reka-misir-preview-own' : ''} ${isKizilEjder ? 'reka-kizil-ejder-preview-own' : ''} ${isYeniYil ? 'reka-yeni-yil-preview-own' : ''} ${isHayal ? 'reka-hayal-preview-own' : ''} ${isUzakUzay ? 'reka-uzak-uzay-preview-own' : ''} ${isUzakGalaksi ? 'reka-uzak-galaksi-preview-own' : ''}`}
                        style={{
                          background: pTheme.outgoingBg,
                          color: pTheme.outgoingText,
                          alignSelf: 'flex-end',
                        }}
                      >
                        Gönderdiğin mesajları bu renkte göreceksin.
                        <span className="reka-theme-preview-time">19:37</span>
                      </div>

                      <div
                        className={`reka-bubble reka-bubble--in ${isAntik ? 'reka-antik-preview-in' : ''
                          } ${isKanli ? 'reka-kanli-preview-in' : ''} ${isKuzey ? 'reka-kuzey-preview-in' : ''
                          } ${isYilan ? 'reka-yilan-preview-in' : ''} ${isNeon ? 'reka-neon-preview-in' : ''
                          } ${isOyunbaz ? 'reka-oyunbaz-preview-in' : ''} ${isGeceTozu ? 'reka-gece-tozu-preview-in' : ''
                          } ${isGeceVakti ? 'reka-gece-vakti-preview-in' : ''} ${isSonsuzluk ? 'reka-sonsuzluk-preview-in' : ''
                          } ${isViking ? 'reka-viking-preview-in' : ''} ${isKontrol ? 'reka-kontrol-preview-in' : ''
                          } ${isGunBatimi ? 'reka-gun-batimi-preview-in' : ''} ${isParca ? 'reka-parca-preview-in' : ''
                          } ${isOzgurluk ? 'reka-ozgurluk-preview-in' : ''} ${isDirenis ? 'reka-direnis-preview-in' : ''
                          } ${isCennet ? 'reka-cennet-preview-in' : ''} ${isYanlisSon ? 'reka-yanlis-son-preview-in' : ''
                          } ${isSakinGece ? 'reka-sakin-gece-preview-in' : ''} ${isParamparca ? 'reka-paramparca-preview-in' : ''
                          } ${isYinYang ? 'reka-yin-yang-preview-in' : ''} ${isKitsune ? 'reka-kitsune-preview-in' : ''
                          } ${isOkyanus ? 'reka-okyanus-preview-in' : ''} ${isBackrooms ? 'reka-backrooms-preview-in' : ''
                          } ${isHelloKity ? 'reka-hello-kity-preview-in' : ''} ${isBuzul ? 'reka-buzul-preview-in' : ''
                          } ${isTutulma ? 'reka-tutulma-preview-in' : ''} ${isYananFerman ? 'reka-yanan-ferman-preview-in' : ''} ${isMahkumiyet ? 'reka-mahkumiyet-preview-in' : ''} ${isMezuniyet ? 'reka-mezuniyet-preview-in' : ''} ${isSarmasik ? 'reka-sarmasik-preview-in' : ''} ${isPetek ? 'reka-petek-preview-in' : ''} ${isKorsan ? 'reka-korsan-preview-in' : ''} ${isKahve ? 'reka-kahve-preview-in' : ''} ${isMercan ? 'reka-mercan-preview-in' : ''} ${isMisir ? 'reka-misir-preview-in' : ''} ${isKizilEjder ? 'reka-kizil-ejder-preview-in' : ''} ${isYeniYil ? 'reka-yeni-yil-preview-in' : ''} ${isHayal ? 'reka-hayal-preview-in' : ''} ${isUzakUzay ? 'reka-uzak-uzay-preview-in' : ''} ${isUzakGalaksi ? 'reka-uzak-galaksi-preview-in' : ''}`}
                        style={{
                          background: pTheme.incomingBg,
                          color: pTheme.incomingText,
                          alignSelf: 'flex-start',
                        }}
                      >
                        Diğer kişilerden aldığın mesajları bu renkte göreceksin.
                        <span className="reka-theme-preview-time">19:38</span>
                      </div>

                      <div
                        className={`reka-bubble reka-bubble--own ${isAntik ? 'reka-antik-preview-own' : ''
                          } ${isKanli ? 'reka-kanli-preview-own' : ''} ${isKuzey ? 'reka-kuzey-preview-own' : ''
                          } ${isYilan ? 'reka-yilan-preview-own' : ''} ${isNeon ? 'reka-neon-preview-own' : ''
                          } ${isOyunbaz ? 'reka-oyunbaz-preview-own' : ''} ${isGeceTozu ? 'reka-gece-tozu-preview-own' : ''
                          } ${isGeceVakti ? 'reka-gece-vakti-preview-own' : ''} ${isSonsuzluk ? 'reka-sonsuzluk-preview-own' : ''
                          } ${isViking ? 'reka-viking-preview-own' : ''} ${isKontrol ? 'reka-kontrol-preview-own' : ''
                          } ${isGunBatimi ? 'reka-gun-batimi-preview-own' : ''} ${isParca ? 'reka-parca-preview-own' : ''
                          } ${isOzgurluk ? 'reka-ozgurluk-preview-own' : ''} ${isDirenis ? 'reka-direnis-preview-own' : ''
                          } ${isCennet ? 'reka-cennet-preview-own' : ''} ${isYanlisSon ? 'reka-yanlis-son-preview-own' : ''
                          } ${isSakinGece ? 'reka-sakin-gece-preview-own' : ''} ${isParamparca ? 'reka-paramparca-preview-own' : ''
                          } ${isYinYang ? 'reka-yin-yang-preview-own' : ''} ${isKitsune ? 'reka-kitsune-preview-own' : ''
                          } ${isOkyanus ? 'reka-okyanus-preview-own' : ''} ${isBackrooms ? 'reka-backrooms-preview-own' : ''
                          } ${isHelloKity ? 'reka-hello-kity-preview-own' : ''} ${isBuzul ? 'reka-buzul-preview-own' : ''
                          } ${isTutulma ? 'reka-tutulma-preview-own' : ''} ${isYananFerman ? 'reka-yanan-ferman-preview-own' : ''} ${isMahkumiyet ? 'reka-mahkumiyet-preview-own' : ''} ${isMezuniyet ? 'reka-mezuniyet-preview-own' : ''} ${isSarmasik ? 'reka-sarmasik-preview-own' : ''} ${isPetek ? 'reka-petek-preview-own' : ''} ${isKorsan ? 'reka-korsan-preview-own' : ''} ${isKahve ? 'reka-kahve-preview-own' : ''} ${isMercan ? 'reka-mercan-preview-own' : ''} ${isMisir ? 'reka-misir-preview-own' : ''} ${isKizilEjder ? 'reka-kizil-ejder-preview-own' : ''} ${isYeniYil ? 'reka-yeni-yil-preview-own' : ''} ${isHayal ? 'reka-hayal-preview-own' : ''} ${isUzakUzay ? 'reka-uzak-uzay-preview-own' : ''} ${isUzakGalaksi ? 'reka-uzak-galaksi-preview-own' : ''}`}
                        style={{
                          background: pTheme.outgoingBg,
                          color: pTheme.outgoingText,
                          alignSelf: 'flex-end',
                        }}
                      >
                        Bu temayı seçmek için Uygula&apos;ya veya çıkmak için İptal&apos;e dokun.
                        <span className="reka-theme-preview-time">19:38</span>
                      </div>
                    </div>

                    <div className="reka-theme-preview-footer">
                      <button
                        type="button"
                        className="reka-theme-btn-preview"
                        onClick={() => setPreviewThemeId(null)}
                      >
                        İptal
                      </button>
                      <button
                        type="button"
                        className="reka-theme-btn-apply"
                        disabled={busy}
                        onClick={() => void handleSelectTheme(pTheme.id)}
                      >
                        {busy ? 'Uygulanıyor...' : 'Uygula'}
                      </button>
                    </div>
                  </div>
                </div>
              );
              return typeof document !== 'undefined'
                ? createPortal(modalNode, document.body)
                : modalNode;
            })()}
          </div>
        )}

        {view === 'disappearing' && (
          <div className="reka-details-subpanel">
            <p className="reka-modal-note">
              Süreli mesajlar açıldığında bu andan sonra gönderilen yeni mesajlar seçilen süre sonunda
              otomatik olarak kaybolur ve depolama temizliği kuyruğuna alınır. Önceki mesajlar etkilenmez.
              Not: Karşı tarafın ekran görüntüsü alması veya mesajı kopyalaması teknik olarak engellenmez.
            </p>
            <div className="reka-radio-list">
              {(
                [
                  { ttl: 0, label: 'Kapalı', desc: 'Mesajlar normal şekilde saklanır.' },
                  { ttl: 86400, label: '24 saat', desc: 'Yeni mesajlar 24 saat sonra kaybolur.' },
                  { ttl: 604800, label: '7 gün', desc: 'Yeni mesajlar 7 gün sonra kaybolur.' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.ttl}
                  type="button"
                  disabled={busy}
                  className={`reka-radio-card ${conversation.disappearing_ttl_seconds === opt.ttl ? 'reka-radio-card--active' : ''
                    }`}
                  onClick={() => void handleDisappearingChange(opt.ttl)}
                >
                  <strong>{opt.label}</strong>
                  <span>{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {view === 'privacy' && (
          <div className="reka-details-subpanel">
            <div className="reka-toggle-card">
              <div>
                <strong>Bu sohbette okundu bilgisi</strong>
                <span>
                  Kapalıyken ne sen okundu bilgisi gönderirsin ne de karşı tarafın okundu bilgisini görürsün.
                </span>
              </div>
              <input
                type="checkbox"
                checked={
                  conversation.myMember.read_receipts_override ??
                  userSettings?.show_read_receipts ??
                  true
                }
                onChange={(e) => {
                  void updateConversationMemberPrefs(conversation.id, userId, {
                    read_receipts_override: e.target.checked,
                  }).then(() => onRefreshConversation());
                }}
              />
            </div>

            <div className="reka-toggle-card">
              <div>
                <strong>Arama bildirimlerini sessize al</strong>
                <span>Bu sohbetten gelen sesli ve görüntülü aramaları sessize al.</span>
              </div>
              <input
                type="checkbox"
                checked={isMutedCalls}
                onChange={() => void handleToggleMuteCalls()}
              />
            </div>

            {!isGroup && other && (
              <>
                <button
                  type="button"
                  className="reka-details-row"
                  onClick={() => {
                    void restrictChatUser(userId, other.user_id).then(() =>
                      showToast(`@${other.profile.username} kısıtlandı.`)
                    );
                  }}
                >
                  <ShieldAlert size={19} />
                  <div className="reka-details-row-text">
                    <strong>Kısıtla</strong>
                    <span>Bildirim ve aktiflik etkileşimlerini sınırla</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="reka-details-row reka-details-row--danger"
                  onClick={() => {
                    void blockChatUser(userId, other.user_id).then(() => {
                      showToast(`@${other.profile.username} engellendi.`);
                    });
                  }}
                >
                  <UserMinus size={19} />
                  <div className="reka-details-row-text">
                    <strong>Engelle</strong>
                    <span>Bu kişiyle mesajlaşma ve arama sunucu tarafında engellenir</span>
                  </div>
                </button>
              </>
            )}

            <button
              type="button"
              className="reka-details-row"
              onClick={() => setView('report')}
            >
              <Flag size={19} />
              <div className="reka-details-row-text">
                <strong>Şikâyet et</strong>
                <span>Sohbeti veya kullanıcıyı Reka güvenliğine bildir</span>
              </div>
            </button>

            <button
              type="button"
              className="reka-details-row reka-details-row--danger"
              onClick={() => void handleDeleteChatForMe()}
            >
              <Trash2 size={19} />
              <div className="reka-details-row-text">
                <strong>Sohbeti benim listemden sil</strong>
                <span>Karşı tarafın mesajları silinmez; yeni mesaj gelirse yeniden görünür</span>
              </div>
            </button>
          </div>
        )}

        {view === 'nicknames' && (
          <div className="reka-details-subpanel">
            <p className="reka-modal-note">
              Takma ad yalnızca bu sohbette görünür. Gerçek kullanıcı adı sohbet ayrıntılarında her zaman görünür.
            </p>
            {conversation.members.map((m) => (
              <div key={m.user_id} className="reka-nickname-row">
                <RekaAvatar
                  src={m.profile.resolvedAvatarUrl}
                  displayName={m.profile.display_name}
                  username={m.profile.username}
                  size={38}
                />
                <div className="reka-nickname-fields">
                  <small>@{m.profile.username}</small>
                  <input
                    type="text"
                    className="reka-chat-input"
                    placeholder={m.profile.display_name}
                    value={nickInputs[m.user_id] ?? ''}
                    onChange={(e) =>
                      setNickInputs((prev) => ({ ...prev, [m.user_id]: e.target.value }))
                    }
                  />
                </div>
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--primary"
                  disabled={busy}
                  onClick={() => void handleSaveNickname(m.user_id)}
                >
                  Kaydet
                </button>
              </div>
            ))}
          </div>
        )}

        {view === 'create_group' && (
          <div className="reka-details-subpanel">
            <p className="reka-modal-note">
              Yeni bir grup sohbeti başlatılır; mevcut birebir sohbet geçmişin gruba aktarılmaz.
            </p>
            <input
              type="text"
              className="reka-chat-input"
              placeholder="Grup adı"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
            />
            <div className="reka-tray-search-box" style={{ marginTop: 10 }}>
              <Search size={16} />
              <input
                type="search"
                placeholder="Eklemek için kullanıcı ara..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
            <div className="reka-share-list" style={{ marginTop: 10 }}>
              {foundUsers
                .filter((u) => u.id !== other?.user_id)
                .map((u) => {
                  const chosen = newGroupSelectedIds.includes(u.id);
                  return (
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
                        className={`reka-pill-btn ${chosen ? 'reka-pill-btn--primary' : ''}`}
                        onClick={() =>
                          setNewGroupSelectedIds((prev) =>
                            prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                          )
                        }
                      >
                        {chosen ? 'Seçildi' : 'Ekle'}
                      </button>
                    </div>
                  );
                })}
            </div>
            <button
              type="button"
              className="reka-primary-full-btn"
              disabled={busy}
              onClick={() => void handleCreateNewGroupFromDirect()}
            >
              Grup sohbetini oluştur
            </button>
          </div>
        )}

        {view === 'group_manage' && isGroup && (
          <div className="reka-details-subpanel">
            {isAdmin && (
              <div className="reka-group-title-edit">
                <input
                  type="text"
                  className="reka-chat-input"
                  value={groupTitleInput}
                  onChange={(e) => setGroupTitleInput(e.target.value)}
                  placeholder="Grup adı"
                />
                <button
                  type="button"
                  className="reka-pill-btn reka-pill-btn--primary"
                  disabled={busy}
                  onClick={() => {
                    void updateGroupTitle(conversation.id, groupTitleInput)
                      .then(() => onRefreshConversation())
                      .then(() => showToast('Grup adı güncellendi.'));
                  }}
                >
                  Kaydet
                </button>
              </div>
            )}

            {isCommunity && communityMeta && (
              <div className="reka-community-manage-card">
                <div className="reka-community-manage-head">
                  <Megaphone size={16} />
                  <strong>İçerik Üreticisi Topluluğu</strong>
                  <span className="reka-community-cap-pill">
                    {conversation.members.length}/{maxCapacity}
                  </span>
                </div>
                <p className="reka-community-manage-desc">
                  Yalnızca kurucu ve yöneticiler mesaj gönderebilir. Katılımcılar sadece mesajları görüntüler.
                </p>
                {isFounder && (
                  <button
                    type="button"
                    className={`reka-community-public-toggle ${communityMeta.is_public ? 'is-public' : ''}`}
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      const next = !communityMeta.is_public;
                      void updateCommunityVisibility(conversation.id, next)
                        .then(() => onRefreshCommunity?.())
                        .then(() =>
                          showToast(
                            next
                              ? 'Topluluk herkese açık (Keşfet ve profilinde görünür).'
                              : 'Topluluk gizli (yalnızca davetle katılım).'
                          )
                        )
                        .catch((err) =>
                          showToast(err instanceof Error ? err.message : 'Güncellenemedi.')
                        )
                        .finally(() => setBusy(false));
                    }}
                  >
                    {communityMeta.is_public ? <Globe size={15} /> : <Lock size={15} />}
                    <div className="reka-community-public-toggle-text">
                      <strong>
                        {communityMeta.is_public
                          ? 'Herkese Açık Paylaş: Açık'
                          : 'Herkese Açık Paylaş: Kapalı'}
                      </strong>
                      <span>
                        {communityMeta.is_public
                          ? 'Keşfet ve profilinde “Topluluğa Katıl” butonuyla görünür.'
                          : 'Sadece davet gönderdiğin kişiler katılabilir.'}
                      </span>
                    </div>
                  </button>
                )}
              </div>
            )}

            {/* Davet bağlantısı ve QR */}
            <div className="reka-invite-card">
              <div className="reka-invite-card-head">
                <strong>Davet bağlantısı</strong>
                <span>{conversation.invite_enabled && inviteUrl ? 'Aktif' : 'Kapalı'}</span>
              </div>
              {conversation.invite_enabled && inviteUrl && (
                <>
                  <code className="reka-invite-url">{inviteUrl}</code>
                  <div className="reka-segmented-row">
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(inviteUrl);
                        showToast('Davet bağlantısı kopyalandı.');
                      }}
                    >
                      <Copy size={14} />
                      <span>Kopyala</span>
                    </button>
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => setShowQr((v) => !v)}
                    >
                      <QrCode size={14} />
                      <span>{showQr ? 'QR gizle' : 'QR göster'}</span>
                    </button>
                  </div>
                  {showQr && <LocalInviteQrSvg value={inviteUrl} />}
                </>
              )}
              {isAdmin && (
                <div className="reka-segmented-row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="reka-pill-btn reka-pill-btn--primary"
                    disabled={busy}
                    onClick={() => {
                      void manageGroupMember(conversation.id, 'rotate_invite')
                        .then(() => onRefreshConversation())
                        .then(() => showToast('Yeni davet bağlantısı oluşturuldu.'));
                    }}
                  >
                    <RefreshCw size={14} />
                    <span>Bağlantı oluştur / yenile</span>
                  </button>
                  {conversation.invite_enabled && (
                    <button
                      type="button"
                      className="reka-pill-btn reka-pill-btn--danger"
                      disabled={busy}
                      onClick={() => {
                        void manageGroupMember(conversation.id, 'revoke_invite')
                          .then(() => onRefreshConversation())
                          .then(() => showToast('Davet bağlantısı iptal edildi.'));
                      }}
                    >
                      İptal et
                    </button>
                  )}
                </div>
              )}
            </div>

            {isAdmin && conversation.members.length < maxCapacity && (
              <div style={{ marginTop: 12 }}>
                <span className="reka-field-label">
                  {isCommunity ? 'Topluluk Daveti Gönder (Linksiz)' : 'Üye ekle'}
                </span>
                <div className="reka-tray-search-box">
                  <Search size={16} />
                  <input
                    type="search"
                    placeholder="Kullanıcı adı ara..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
                {foundUsers
                  .filter((u) => !conversation.members.some((m) => m.user_id === u.id))
                  .map((u) => (
                    <div key={u.id} className="reka-share-row">
                      <RekaAvatar
                        src={u.resolvedAvatarUrl}
                        displayName={u.display_name}
                        username={u.username}
                        size={34}
                      />
                      <div className="reka-share-row-info">
                        <strong>{u.display_name}</strong>
                        <span>@{u.username}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-pill-btn reka-pill-btn--primary"
                        onClick={() => {
                          if (isCommunity) {
                            void sendCommunityInvites(conversation.id, [u.id])
                              .then(() => showToast(`@${u.username} kişisine topluluk daveti gönderildi.`))
                              .catch((err) =>
                                showToast(err instanceof Error ? err.message : 'Davet gönderilemedi.')
                              );
                          } else {
                            void manageGroupMember(conversation.id, 'add', u.id)
                              .then(() => onRefreshConversation())
                              .then(() => showToast(`@${u.username} gruba eklendi.`))
                              .catch((err) =>
                                showToast(err instanceof Error ? err.message : 'Eklenemedi.')
                              );
                          }
                        }}
                      >
                        {isCommunity ? (
                          <>
                            <Send size={13} />
                            <span>Davet Et</span>
                          </>
                        ) : (
                          'Ekle'
                        )}
                      </button>
                    </div>
                  ))}
              </div>
            )}

            <div className="reka-emoji-section-title" style={{ marginTop: 14 }}>
              Üyeler ({conversation.members.length}/{maxCapacity})
            </div>
            {(isFounder || isAdmin) && (
              <p className="reka-group-member-hint">
                {isCommunity
                  ? 'Kurucu, yöneticilere mesaj yazma yetkisi verebilir. İşlem için üyenin üzerine basılı tut.'
                  : 'İşlem yapmak için üyenin üzerine basılı tut.'}
              </p>
            )}
            <div className="reka-group-member-list">
              {[...conversation.members]
                .sort((a, b) => {
                  const score = (x: ConversationMemberItem) =>
                    x.user_id === conversation.created_by || x.user_id === communityMeta?.founder_id
                      ? 0
                      : x.role === 'admin'
                        ? 1
                        : 2;
                  return score(a) - score(b);
                })
                .map((m) => {
                  const mIsFounder =
                    m.user_id === conversation.created_by || m.user_id === communityMeta?.founder_id;
                  const mIsAdmin = !mIsFounder && m.role === 'admin';
                  return (
                    <div key={m.user_id} className="reka-group-member-row-wrap">
                      <button
                        type="button"
                        className="reka-group-member-row"
                        onPointerDown={() => startMemberLongPress(m)}
                        onPointerUp={cancelMemberLongPress}
                        onPointerLeave={cancelMemberLongPress}
                        onPointerCancel={cancelMemberLongPress}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setMemberMenuTarget(m);
                        }}
                        onClick={() => {
                          if (memberLongPressFiredRef.current) {
                            memberLongPressFiredRef.current = false;
                            return;
                          }
                          onClose();
                          navigate(`/u/${m.profile.username}`);
                        }}
                      >
                        <RekaAvatar
                          src={m.profile.resolvedAvatarUrl}
                          displayName={m.profile.display_name}
                          username={m.profile.username}
                          size={42}
                          disablePhotoPreview
                        />
                        <div className="reka-share-row-info">
                          <strong>
                            {m.nickname || m.profile.display_name}{' '}
                            {mIsFounder ? (
                              <span className="reka-founder-badge">Kurucu</span>
                            ) : mIsAdmin ? (
                              <span className="reka-admin-badge">
                                {isCommunity ? 'Yönetici' : 'Yönetici'}
                              </span>
                            ) : isCommunity ? (
                              <span className="reka-member-role-badge">Katılımcı</span>
                            ) : null}
                          </strong>
                          <span>@{m.profile.username}</span>
                        </div>
                      </button>
                      {isCommunity && isFounder && !mIsFounder && m.user_id !== userId && (
                        <button
                          type="button"
                          className={`reka-pill-btn reka-community-role-toggle ${mIsAdmin ? '' : 'reka-pill-btn--primary'}`}
                          disabled={busy}
                          onClick={() => {
                            setBusy(true);
                            const nextRole = mIsAdmin ? 'member' : 'admin';
                            void setCommunityMemberRole(conversation.id, m.user_id, nextRole)
                              .then(() => onRefreshConversation())
                              .then(() =>
                                showToast(
                                  nextRole === 'admin'
                                    ? `@${m.profile.username} yönetici yapıldı (artık mesaj atabilir).`
                                    : `@${m.profile.username} katılımcı yapıldı.`
                                )
                              )
                              .catch((err) =>
                                showToast(err instanceof Error ? err.message : 'Yetki güncellenemedi.')
                              )
                              .finally(() => setBusy(false));
                          }}
                        >
                          {mIsAdmin ? 'Yetkiyi Al' : 'Yönetici Yap'}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>

            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--danger"
              style={{ marginTop: 16, width: '100%' }}
              onClick={() => {
                void manageGroupMember(conversation.id, 'leave').then(() => {
                  onClose();
                  onDeletedFromList();
                });
              }}
            >
              {isCommunity ? 'Topluluktan ayrıl' : 'Gruptan ayrıl'}
            </button>
          </div>
        )}

        {view === 'report' && (
          <div className="reka-details-subpanel">
            <span className="reka-field-label">Şikâyet nedeni</span>
            <select
              className="reka-chat-input"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
            >
              <option value="Taciz veya istenmeyen içerik">Taciz veya istenmeyen içerik</option>
              <option value="Spam veya dolandırıcılık">Spam veya dolandırıcılık</option>
              <option value="Kimlik taklidi">Kimlik taklidi</option>
              <option value="Uygunsuz medya">Uygunsuz medya</option>
            </select>
            <textarea
              className="reka-chat-textarea"
              rows={3}
              placeholder="Ek açıklama (isteğe bağlı)"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
            />
            <button
              type="button"
              className="reka-primary-full-btn"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void submitChatReport({
                  reporterId: userId,
                  conversationId: conversation.id,
                  targetUserId: other?.user_id,
                  reason: reportReason,
                  details: reportDetails,
                })
                  .then(() => {
                    showToast('Şikâyetin kaydedildi.');
                    setView('main');
                  })
                  .catch((err) => showToast(err instanceof Error ? err.message : 'Gönderilemedi.'))
                  .finally(() => setBusy(false));
              }}
            >
              Şikâyeti gönder
            </button>
          </div>
        )}
      </div>

      {/* Sabit Önizleme & Uygula Alt Çubuğu — Tema listesi kaydırılsa da her zaman görünür */}
      {view === 'customize' && customizeTab === 'theme' && (
        <div className="reka-theme-action-bar reka-theme-action-bar--pinned">
          <button
            type="button"
            className="reka-theme-btn-preview"
            disabled={busy}
            onClick={() => {
              preloadThemeArtwork(pendingThemeId);
              setPreviewThemeId(pendingThemeId);
            }}
          >
            Önizleme
          </button>
          <button
            type="button"
            className="reka-theme-btn-apply"
            disabled={busy}
            onClick={() => void handleSelectTheme(pendingThemeId)}
          >
            {busy ? 'Uygulanıyor...' : 'Uygula'}
          </button>
        </div>
      )}

      {/* Grup Üyesine Basılı Tutunca Açılan Seçenekler Menüsü (DM uzun basma menüsü tarzında) */}
      {memberMenuTarget && (() => {
        const target = memberMenuTarget;
        const targetIsFounder = target.user_id === conversation.created_by;
        const targetIsAdmin = !targetIsFounder && target.role === 'admin';
        const isSelf = target.user_id === userId;

        // Yetki matrisi:
        // - Kimse grubu kuran kişiyi atamaz veya yöneticiliğini alamaz (yöneticiler dahil)
        // - Yönetici yapma ve yöneticiliği yok etme yalnızca kurucuda
        // - Gruptan çıkarma yöneticiler ve kurucuda (kurucu hariç herkes)
        const canMakeAdmin = isFounder && !isSelf && !targetIsFounder && !targetIsAdmin;
        const canRevokeAdmin = isFounder && !isSelf && !targetIsFounder && targetIsAdmin;
        const canRemove = (isFounder || isAdmin) && !isSelf && !targetIsFounder;

        const roleSubtitle = targetIsFounder
          ? 'Grup kurucusu'
          : targetIsAdmin
            ? 'Grup yöneticisi'
            : 'Grup üyesi';

        return (
          <div
            className="reka-modal-backdrop"
            onClick={() => setMemberMenuTarget(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Üye seçenekleri"
          >
            <div className="reka-context-menu" onClick={(e) => e.stopPropagation()}>
              <div className="reka-context-header">
                <strong>{target.nickname || target.profile.display_name}</strong>
                <span>
                  @{target.profile.username} · {roleSubtitle}
                </span>
              </div>

              <button
                type="button"
                className="reka-context-item"
                onClick={() => {
                  const uname = target.profile.username;
                  setMemberMenuTarget(null);
                  onClose();
                  navigate(`/u/${uname}`);
                }}
              >
                <User size={18} />
                <span>Profili gör</span>
              </button>

              {canMakeAdmin && (
                <button
                  type="button"
                  className="reka-context-item"
                  disabled={busy}
                  onClick={() => {
                    setMemberMenuTarget(null);
                    setBusy(true);
                    const req = isCommunity
                      ? setCommunityMemberRole(conversation.id, target.user_id, 'admin')
                      : manageGroupMember(conversation.id, 'make_admin', target.user_id);
                    void req
                      .then(() => onRefreshConversation())
                      .then(() => showToast('Yönetici yapıldı.'))
                      .catch((err) =>
                        showToast(err instanceof Error ? err.message : 'İşlem tamamlanamadı.')
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  <Shield size={18} />
                  <span>Yönetici yap</span>
                </button>
              )}

              {canRevokeAdmin && (
                <button
                  type="button"
                  className="reka-context-item"
                  disabled={busy}
                  onClick={() => {
                    setMemberMenuTarget(null);
                    setBusy(true);
                    const req = isCommunity
                      ? setCommunityMemberRole(conversation.id, target.user_id, 'member')
                      : manageGroupMember(conversation.id, 'remove_admin', target.user_id);
                    void req
                      .then(() => onRefreshConversation())
                      .then(() => showToast('Yöneticiliği kaldırıldı.'))
                      .catch((err) =>
                        showToast(err instanceof Error ? err.message : 'İşlem tamamlanamadı.')
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  <ShieldAlert size={18} />
                  <span>Yöneticiliğini yok et</span>
                </button>
              )}

              {canRemove && (
                <button
                  type="button"
                  className="reka-context-item reka-context-item--danger"
                  disabled={busy}
                  onClick={() => {
                    setMemberMenuTarget(null);
                    setBusy(true);
                    void manageGroupMember(conversation.id, 'remove', target.user_id)
                      .then(() => onRefreshConversation())
                      .then(() => showToast('Üye gruptan çıkarıldı.'))
                      .catch((err) =>
                        showToast(err instanceof Error ? err.message : 'Üye çıkarılamadı.')
                      )
                      .finally(() => setBusy(false));
                  }}
                >
                  <UserMinus size={18} />
                  <span>Gruptan çıkar</span>
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
