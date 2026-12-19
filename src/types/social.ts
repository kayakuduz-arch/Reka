import type { UserProfile, AccountType } from './auth';

export type MediaType = 'image' | 'video';
export type AspectRatioOption = '1:1' | '4:5' | 'original';

export type MediaFilterName =
  | 'none'
  | 'film_35mm'
  | 'buz'
  | 'sis'
  | 'acik_gokyuzu'
  | 'celik'
  | 'sinema'
  | 'noir'
  | 'sepya'
  | 'altin_saat'
  | 'gun_batimi'
  | 'pastel'
  | 'kuzey'
  | 'polaroid'
  | 'kodak'
  | 'fuji'
  | 'velvet'
  | 'vogue'
  | 'cyber'
  | 'neon_gece'
  | 'okyanus'
  | 'orman'
  | 'lavanta'
  | 'seftali'
  | 'karamel'
  | 'mat_siyah'
  | 'yuksek_kontrast'
  | 'ruya'
  | 'retro_90s'
  | 'kis'
  | 'gumus'
  // Legacy compatibility keys
  | 'sicak'
  | 'mono'
  // İçerik Üreticisi 100 özel filtre anahtarları (cr_*)
  | (string & {});

export type StoryFilterName = MediaFilterName;
export type PostFilterName = MediaFilterName;

export type StoryFontFamily =
  | 'modern'
  | 'classic'
  | 'signature'
  | 'editor'
  | 'poster'
  | 'bubble'
  | 'deco'
  | 'squeeze'
  | 'typewriter'
  | 'strong'
  | 'elegant'
  // İçerik Üreticisi ekstra yazı stilleri (cr_*)
  | (string & {});

export type StoryTextEffect =
  | 'none'
  | 'outline'
  | 'neon'
  | 'shadow'
  | 'three_d'
  | 'shimmer'
  | 'retro'
  // İçerik Üreticisi ekstra metin efektleri (cr_*)
  | (string & {});

export type StoryTextAnimation =
  | 'none'
  | 'typewriter'
  | 'fade'
  | 'bounce'
  | 'pop'
  | 'wave'
  | 'glitch';

export type StoryTextBgStyle = 'none' | 'solid' | 'translucent' | 'inverted';
export type StoryAudience = 'everyone' | 'close_friends';

export interface ProfilePhoto {
  id: string;
  user_id: string;
  storage_path: string;
  position: number;
  created_at: string;
  publicUrl: string;
}

export interface ProfileSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  avatar_path: string | null;
  banner_path?: string | null;
  avatar_frame?: string | null;
  banner_frame?: string | null;
  account_type?: AccountType;
  bio: string;
  website: string;
  theme_song?: string;
  is_private: boolean;
  resolvedAvatarUrl: string | null;
  resolvedBannerUrl?: string | null;
}

export interface ProfileWithStats extends UserProfile {
  bio: string;
  avatar_path: string | null;
  banner_path: string | null;
  avatar_frame?: string | null;
  banner_frame?: string | null;
  website: string;
  theme_song: string;
  is_private: boolean;
  resolvedAvatarUrl: string | null;
  resolvedBannerUrl: string | null;
  photos: ProfilePhoto[];
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  followsMe: boolean;
  requestPending: boolean;
}

export interface FollowConnectionUser extends ProfileSummary {
  followedAt: string;
  iFollow: boolean;
  followsMe: boolean;
  requestPending: boolean;
  hasActiveStory: boolean;
  isSelf: boolean;
}

export interface IncomingFollowRequest {
  requester_id: string;
  created_at: string;
  requester: ProfileSummary;
}

export interface PostMediaItem {
  id: string;
  post_id: string;
  storage_path: string;
  media_type: MediaType;
  aspect_ratio: AspectRatioOption;
  position: number;
  publicUrl: string;
}

export type PostOverlayKind =
  | 'text'
  | 'image'
  | 'location'
  | 'time'
  | 'mention'
  | 'music'
  | 'emoji'
  | 'poll';

export interface PostOverlayItem {
  id: string;
  kind: PostOverlayKind;
  x: number; // 0..100
  y: number; // 0..100
  text?: string;
  color?: string;
  fontSize?: 'sm' | 'md' | 'lg';
  fontSizePx?: number;
  fontFamily?: StoryFontFamily;
  align?: 'left' | 'center' | 'right';
  textEffect?: StoryTextEffect;
  textAnimation?: StoryTextAnimation;
  bgStyle?: StoryTextBgStyle;
  pollOptionA?: string;
  pollOptionB?: string;
  imageUrl?: string;
  sizePct?: number; // image overlay width %
}

export interface ReksVideoMeta {
  isReks: true;
  filterName?: MediaFilterName;
  trimStart?: number; // saniye
  trimEnd?: number; // saniye
  playbackRate?: number; // 0.5 | 1 | 1.5 | 2
  mutedOriginalAudio?: boolean;
  overlays?: PostOverlayItem[];
  coverTime?: number; // saniye
  coverUrl?: string; // 3. saniyeden düşük çözünürlüklü kapak görseli
  durationSec?: number;
}

export type PostContentType = 'post' | 'reel' | 'reks' | 'short_video' | 'shorts';
export type PostModerationStatus = 'active' | 'hidden' | 'removed';

/** Ana akış aşamaları:
 * 1 = Takip edilenlerin görülmemiş postları
 * 2 = Takip edilmeyen herkese açık hesapların görülmemiş postları (keşfet)
 * 3 = Cooldown süresi (varsayılan 7 gün) geçmiş görülmüş postlar
 * 4 = Acil son içerik havuzu (en eski görülmüş postlar)
 */
export type HomeFeedStage = 1 | 2 | 3 | 4;

export interface HomeFeedCursor {
  stage: HomeFeedStage;
  score: number;
  sort_ts: number;
  post_id: string;
}

export interface HomeFeedEntry {
  post: PostItem;
  stage: HomeFeedStage;
  isFollowed: boolean;
  lastSeenAt: string | null;
}

export interface PostExtras {
  postType?: PostContentType;
  poll?: {
    question: string;
    optionA: string;
    optionB: string;
  };
  prompt?: string;
  reks?: ReksVideoMeta;
}

export interface PostItem {
  id: string;
  author_id: string;
  content_type?: PostContentType;
  deleted_at?: string | null;
  moderation_status?: PostModerationStatus;
  caption: string;
  location: string;
  comments_disabled: boolean;
  is_ai_generated: boolean;
  music_label: string;
  extras: PostExtras;
  created_at: string;
  updated_at: string;
  author: ProfileSummary;
  collaborators: ProfileSummary[];
  taggedUsers: ProfileSummary[];
  media: PostMediaItem[];
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  followedLiker: ProfileSummary | null;
}

export interface CommentItem {
  id: string;
  post_id: string;
  author_id: string;
  parent_comment_id: string | null;
  body: string;
  created_at: string;
  updated_at: string;
  isEdited: boolean;
  likesCount: number;
  likedByMe: boolean;
  author: ProfileSummary;
}

export interface IncomingCollabInvite {
  id: string;
  post_id: string;
  inviter_id: string;
  created_at: string;
  inviter: ProfileSummary;
  postCaption: string;
  postCoverUrl: string | null;
}

export type StoryElementType =
  | 'text'
  | 'location'
  | 'time'
  | 'poll'
  | 'mention'
  | 'music'
  | 'emoji'
  | 'add_yours'
  | 'countdown'
  | 'question'
  | 'slider'
  | 'link'
  | 'hashtag'
  | 'photo'
  | 'frame'
  | 'photo_strip'
  | 'cutout'
  | 'avatar'
  | 'clock_badge'
  | 'deco_badge'
  | 'meta';

export type StoryPhotoStickerShape = 'rounded' | 'circle' | 'square' | 'heart' | 'star';

export interface StoryElement {
  id: string;
  type: StoryElementType;
  x: number; // 0..100 yüzde
  y: number; // 0..100 yüzde
  text: string;
  scale?: number; // 0.6..1.8
  rotation?: number; // derece
  accentColor?: string;
  fontSize?: 'sm' | 'md' | 'lg';
  fontSizePx?: number; // 14..56 px serbest boyut
  fontFamily?: StoryFontFamily;
  textEffect?: StoryTextEffect;
  textAnimation?: StoryTextAnimation;
  bgStyle?: StoryTextBgStyle;
  align?: 'left' | 'center' | 'right';
  color?: string;
  pollOptionA?: string;
  pollOptionB?: string;
  pollOptions?: string[];
  musicArtist?: string;
  musicTitle?: string;
  // Yeni interaktif çıkartma alanları
  countdownTargetIso?: string;
  sliderEmoji?: string;
  linkUrl?: string;
  imageUrl?: string;
  imageUrls?: string[];
  photoShape?: StoryPhotoStickerShape;
  authorAvatarUrl?: string | null;
  authorUsername?: string;
  subtitle?: string;
  /** Doldurulabilir hikâye şablonunun ID'si ("Sen de Ekle" tıklanınca aynı şablonu açar) */
  templateId?: string;
  // Fallback metadata stored inside elements when legacy DB columns are absent
  metaFilter?: MediaFilterName;
  metaMusicLabel?: string;
  metaCaption?: string;
  metaAudience?: StoryAudience;
}

export interface StoryCommentItem {
  id: string;
  story_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author: ProfileSummary;
}

export interface StoryItem {
  id: string;
  author_id: string;
  storage_path: string;
  media_type: MediaType;
  filter_name: StoryFilterName;
  elements: StoryElement[];
  caption: string;
  music_label: string;
  audience: StoryAudience;
  created_at: string;
  expires_at: string;
  mediaUrl: string;
  viewedByMe: boolean;
  viewsCount?: number;
  likesCount: number;
  likedByMe: boolean;
  commentsCount: number;
  recentComments: StoryCommentItem[];
}

export interface StoryGroup {
  author: ProfileSummary;
  stories: StoryItem[];
  hasUnseen: boolean;
  isOwn: boolean;
}

export interface StoryViewerItem {
  viewer_id: string;
  viewed_at: string;
  viewer: ProfileSummary;
  hasLiked: boolean;
  hasActiveStory: boolean;
  hasUnseenStory: boolean;
}

export interface StoryHighlightItem {
  id: string;
  highlight_id: string;
  story_id: string;
  media_url: string;
  storage_path: string;
  media_type: MediaType;
  filter_name: StoryFilterName;
  elements: StoryElement[];
  caption: string;
  music_label: string;
  story_created_at: string;
  position: number;
  added_at: string;
}

export interface StoryHighlight {
  id: string;
  user_id: string;
  title: string;
  cover_url: string;
  position: number;
  created_at: string;
  updated_at: string;
  items: StoryHighlightItem[];
}

export interface ActivityNotification {
  id: string;
  type: 'follow' | 'like' | 'comment';
  created_at: string;
  actor: ProfileSummary;
  postId?: string;
  commentPreview?: string;
}
