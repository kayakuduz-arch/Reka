import type { ProfileSummary } from './social';

export type ChatThemeId =
  | 'mecnun_buz'
  | 'antik_harita'
  | 'kanli_ay_dehseti'
  | 'kuzey_isiklari'
  | 'yilan'
  | 'neon_sehri'
  | 'oyunbaz'
  | 'gece_tozu'
  | 'gece_vakti'
  | 'sonsuzluk'
  | 'viking'
  | 'kontrol'
  | 'gun_batimi'
  | 'parca'
  | 'ozgurluk'
  | 'direnis'
  | 'cennet_parlakligi'
  | 'yanlis_son'
  | 'sakin_gece'
  | 'paramparca'
  | 'yin_yang'
  | 'kitsune'
  | 'okyanus'
  | 'backrooms'
  | 'hello_kity_aski'
  | 'buzul_parcaciklar'
  | 'tutulma'
  | 'yanan_ferman'
  | 'mahkumiyet'
  | 'mezuniyet'
  | 'sarmasik'
  | 'petek'
  | 'korsan'
  | 'kahve'
  | 'mercan'
  | 'misir'
  | 'kizil_ejder'
  | 'yeni_yil'
  | 'hayal'
  | 'uzak_uzay'
  | 'uzak_galaksi'
  | 'sisli_mavi'
  | 'gok_mavisi'
  | 'celik_gece'
  | 'inci_sade';

export type ChatFontScale = 'sm' | 'md' | 'lg';
export type ChatFontFamily =
  | 'default'
  | 'rounded'
  | 'serif'
  | 'modern'
  | 'signature'
  | 'editor'
  | 'editor_italic'
  | 'poster'
  | 'bubble'
  | 'deco'
  | 'squeeze'
  | 'typewriter'
  | 'strong'
  | 'elegant'
  | 'handwriting'
  | 'calligraphy'
  | 'kalam'
  | 'cinema'
  | 'roman'
  | 'code'
  | 'space_grotesk'
  | 'space_mono'
  | 'soft_pastel'
  | 'geometric'
  | 'arcade'
  | 'book'
  | 'minimal_wide'
  | 'avant_garde'
  | 'soft_bold'
  | 'poetic';
export type DisappearingTtlSeconds = 0 | 86400 | 604800;

export type ChatMessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'media_group'
  | 'voice'
  | 'gif'
  | 'sticker'
  | 'cutout'
  | 'music'
  | 'reka_content'
  | 'location'
  | 'live_location'
  | 'call'
  | 'system'
  | 'note_reply';

export type SharedContentType = 'post' | 'profile' | 'story' | 'reel' | 'hashtag';
export type MessageDeliveryStatus =
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'seen'
  | 'failed';

export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'spam';

export interface ChatThemeDef {
  id: ChatThemeId;
  label: string;
  description: string;
  canvasBg: string;
  outgoingBg: string;
  outgoingText: string;
  incomingBg: string;
  incomingText: string;
  accent: string;
  artworkUrl?: string;
  badge?: string;
}

export interface UserMessageSettings {
  user_id: string;
  who_can_request: 'everyone' | 'followers' | 'nobody';
  show_activity_status: boolean;
  show_read_receipts: boolean;
  allow_calls: 'everyone' | 'mutuals' | 'nobody';
  lockscreen_preview: boolean;
  push_enabled: boolean;
  font_scale: ChatFontScale;
  font_family: ChatFontFamily;
  default_theme: ChatThemeId;
}

export interface UserPresenceInfo {
  user_id: string;
  is_foreground: boolean;
  last_seen_at: string;
  isOnlineNow: boolean; // Son 75 sn içinde ön plan sinyali varsa true
}

export interface ConversationMemberItem {
  conversation_id: string;
  user_id: string;
  role: 'member' | 'admin';
  joined_at: string;
  visible_from_at: string;
  deleted_before_at: string | null;
  last_read_at: string | null;
  is_pinned: boolean;
  is_archived: boolean;
  marked_unread: boolean;
  muted_messages_until: string | null;
  muted_calls_until: string | null;
  nickname: string;
  read_receipts_override: boolean | null;
  theme_override: ChatThemeId | null;
  left_at: string | null;
  profile: ProfileSummary;
  presence?: UserPresenceInfo | null;
}

export interface MessageRequestInfo {
  conversation_id: string;
  requester_id: string;
  recipient_id: string;
  status: RequestStatus;
  sent_message_count: number;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  kind: 'direct' | 'group';
  title: string;
  avatar_path: string | null;
  groupAvatarUrl?: string | null;
  groupBio?: string;
  created_by: string;
  theme: ChatThemeId;
  disappearing_ttl_seconds: DisappearingTtlSeconds;
  invite_token: string | null;
  invite_enabled: boolean;
  last_message_at: string;
  last_message_preview: string;
  created_at: string;
  myMember: ConversationMemberItem;
  members: ConversationMemberItem[];
  otherMember: ConversationMemberItem | null; // Birebir sohbette karşı taraf
  unreadCount: number;
  request: MessageRequestInfo | null;
  localDraft?: string;
  hasActiveStory?: boolean;
  hasUnseenStory?: boolean;
}

export interface MessageAttachmentItem {
  id: string;
  message_id: string;
  conversation_id: string;
  storage_path: string;
  thumbnail_path: string | null;
  media_type: 'image' | 'video' | 'voice' | 'sticker' | 'file';
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  waveform: number[] | null;
  order_index: number;
  signedUrl?: string | null;
}

export interface MessageReactionItem {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
  user?: ProfileSummary;
}

export interface MessageReceiptItem {
  message_id: string;
  user_id: string;
  delivered_at: string | null;
  read_at: string | null;
  played_at: string | null;
  user?: ProfileSummary;
}

export interface ChatMessageItem {
  id: string;
  client_id: string;
  conversation_id: string;
  sender_id: string;
  message_type: ChatMessageType;
  body: string;
  reply_to_message_id: string | null;
  forwarded_from_id: string | null;
  is_forwarded: boolean;
  shared_content_type: SharedContentType | null;
  shared_content_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  edited_at: string | null;
  unsent_at: string | null;
  expires_at: string | null;
  sender?: ProfileSummary;
  attachments: MessageAttachmentItem[];
  reactions: MessageReactionItem[];
  receipts: MessageReceiptItem[];
  deliveryStatus: MessageDeliveryStatus;
  localError?: string;
}

export interface PinnedMessageItem {
  conversation_id: string;
  message_id: string;
  pinned_by: string;
  pinned_at: string;
  message?: ChatMessageItem;
}

export interface NoteRichMeta {
  fontId?: string;
  themeId?: string;
  textColor?: string;
  textEffect?: string;
  gifUrl?: string;
  stickerEmoji?: string;
  stickerLabel?: string;
  stickerBg?: string;
  videoNoteUrl?: string;
  videoNoteDurationMs?: number;
  voiceNoteUrl?: string;
  voiceNoteDurationMs?: number;
  voiceNoteWaveform?: number[];
  voiceEffectLabel?: string;
}

export interface NoteMusicTrack {
  id: string;
  title: string;
  artist: string;
  coverUrl?: string;
  previewUrl?: string | null;
  externalUrl?: string;
  durationMs?: number;
  musicOnly?: boolean;
  richMeta?: NoteRichMeta;
}

export interface NoteItem {
  id: string;
  author_id: string;
  body: string;
  audience: 'mutuals' | 'close_friends';
  music_track: NoteMusicTrack | null;
  created_at: string;
  expires_at: string;
  author: ProfileSummary;
  hasActiveStory?: boolean;
  hasUnseenStory?: boolean;
  isOnlineNow?: boolean;
}

export interface CallSessionItem {
  id: string;
  conversation_id: string;
  caller_id: string;
  call_type: 'audio' | 'video';
  status:
    | 'ringing'
    | 'connecting'
    | 'active'
    | 'ended'
    | 'declined'
    | 'missed'
    | 'busy'
    | 'cancelled';
  started_at: string;
  connected_at: string | null;
  ended_at: string | null;
  end_reason: string | null;
}

export interface LocationShareItem {
  id: string;
  conversation_id: string;
  message_id: string | null;
  user_id: string;
  lat: number;
  lng: number;
  label: string;
  is_live: boolean;
  expires_at: string | null;
  stopped_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomStickerItem {
  id: string;
  user_id: string;
  storage_path: string;
  label: string;
  created_at: string;
  signedUrl?: string | null;
}

export interface ResolvedRekaContent {
  available: boolean;
  type: SharedContentType;
  id: string;
  title: string;
  subtitle: string;
  thumbnailUrl?: string | null;
  coverUrl?: string | null;
  routePath?: string;
  authorUsername?: string;
  authorDisplayName?: string;
  authorAvatarUrl?: string | null;
  mediaType?: 'image' | 'video';
  mediaCount?: number;
  isReks?: boolean;
  filterName?: string;
  caption?: string;
  bio?: string;
}

export interface QueuedChatMessage {
  clientId: string;
  userId: string;
  conversationId: string;
  messageType: ChatMessageType;
  body: string;
  replyToMessageId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}
