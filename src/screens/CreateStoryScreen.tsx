import { Capacitor } from '@capacitor/core';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  AtSign,
  Ban,
  Bookmark,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  MapPin,
  Minus,
  Music2,
  Pencil,
  Pipette,
  Plus,
  SmilePlus,
  Sparkles,
  Star,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useHorizontalSwipeNav } from '../hooks/useHorizontalSwipeNav';
import '../styles/live-stream.css';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/social/BottomSheet';
import {
  InlineDeviceGalleryGrid,
  type ExtraGalleryTile,
} from '../components/social/InlineDeviceGalleryGrid';
import {
  StoryMultiComposer,
  type StoryMultiMode,
  type StorySelectedMedia,
} from '../components/social/StoryMultiComposer';
import {
  FillableTemplatesHub,
  type FillableTemplateExportPayload,
} from '../components/social/FillableTemplatesHub';
import { StoryStickerDrawer } from '../components/social/StoryStickerDrawer';
import { StoryStickerView } from '../components/social/StoryStickerView';
import { MainLayout } from '../components/social/MainLayout';
import { MentionSuggestionsBar } from '../components/social/MentionSuggestionsBar';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { TextField } from '../components/TextField';
import { createStory, searchProfilesForMention } from '../services/socialService';
import {
  extractMentionedUsernames,
  notifyMentionedUsersInDm,
} from '../services/messagingService';
import type {
  MediaType,
  ProfileSummary,
  StoryAudience,
  StoryElement,
  StoryFilterName,
  StoryFontFamily,
  StoryTextAnimation,
  StoryTextBgStyle,
  StoryTextEffect,
} from '../types/social';
import {
  buildStoryTextStyle,
  getMediaFilter,
  getMediaFiltersForUser,
  getStoryAnimationClass,
  getStoryColorsForUser,
  getStoryFontsForUser,
  getStoryTextEffectsForUser,
  STORY_TEXT_ANIMATIONS,
} from '../utils/mediaFilters';
import { hasCreatorFeatures } from '../services/creatorService';
import { CreatorTextStyleTrigger } from '../components/social/CreatorTextStylePicker';
import {
  buildInlineCreatorTextCss,
  encodeCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../utils/creatorTextStyleCodec';
import { pickSingleImageNative } from '../utils/nativeMediaPicker';
import { loadDeviceGalleryFile, type DeviceGalleryItem } from '../utils/nativeGallery';
import { cropImageToBlob, resolveAvatarUrl } from '../utils/socialUtils';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import { notifyAudioStarted, registerAudioPlayer } from '../services/messagingRealtime';
import type { StorySharePostPayload } from '../components/messaging/ShareToChatSheet';
import { decodeMusicLabel, encodeMusicLabel } from '../utils/musicCodec';
import { extractVideoPosterDataUrl } from '../utils/storyCollageTemplates';
import type { NoteMusicTrack } from '../types/messaging';

interface StorySlideDraft {
  id: string;
  file: File | Blob;
  previewUrl: string;
  posterUrl?: string | null;
  mediaType: MediaType;
  zoom: number;
  panX: number;
  panY: number;
  filterName: StoryFilterName;
  storyCaption: string;
  musicLabel: string;
  selectedMusicTrack: NoteMusicTrack | null;
  elements: StoryElement[];
  videoAudioMuted: boolean;
}

interface PickerQueueItem {
  key: string;
  kind: 'native' | 'extra';
  nativeItem?: DeviceGalleryItem;
  extraMedia?: StorySelectedMedia;
  thumbUrl: string;
  mediaType: MediaType;
}

const MAX_STORY_MULTI_SELECT = 10;

type TextEditorTab = 'font' | 'color' | 'animation' | 'effect';
const SAVED_FILTERS_STORAGE_KEY = 'reka_saved_story_filters_v1';

const BG_STYLE_CYCLE: StoryTextBgStyle[] = ['none', 'solid', 'translucent', 'inverted'];
const ALIGN_CYCLE: Array<'left' | 'center' | 'right'> = ['center', 'left', 'right'];

export interface StoryRepostPayload {
  storyId: string;
  mediaUrl: string;
  mediaType: MediaType;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl?: string | null;
  filterName?: StoryFilterName;
  musicLabel?: string | null;
  caption?: string;
}

async function loadImageCleanForCanvas(url?: string | null): Promise<{
  img: HTMLImageElement;
  cleanup: () => void;
} | null> {
  if (!url) return null;
  let blobUrl: string | null = null;
  let effective = url;
  if (/^https?:\/\//i.test(url)) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const b = await res.blob();
        blobUrl = URL.createObjectURL(b);
        effective = blobUrl;
      }
    } catch {
      // devam et
    }
  }
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(effective)) img.crossOrigin = 'anonymous';
    img.onload = () =>
      resolve({
        img,
        cleanup: () => {
          if (blobUrl) URL.revokeObjectURL(blobUrl);
        },
      });
    img.onerror = () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      resolve(null);
    };
    img.src = effective;
  });
}

/**
 * Etiketlendiğin başkasının hikâyesini Instagram tarzı 9:16 Hikâye Kartı olarak düzenlenebilir tuvale hazırlar.
 */
async function buildRepostedStoryCompositeBlob(
  story: StoryRepostPayload
): Promise<{ blob: Blob; previewUrl: string } | null> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const [storyRes, avatarRes] = await Promise.all([
    loadImageCleanForCanvas(story.mediaUrl),
    loadImageCleanForCanvas(story.authorAvatarUrl),
  ]);
  const storyImg = storyRes?.img || null;
  const avatarImg = avatarRes?.img || null;

  try {
    // 1) Mecnun sis-buz arka plan + yumuşak bulanık hikâye arka tonu
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#DCEEF4');
    bgGrad.addColorStop(0.5, '#C7E3EA');
    bgGrad.addColorStop(1, '#8CA7B5');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (storyImg) {
      ctx.save();
      ctx.filter = 'blur(46px) brightness(0.84)';
      ctx.globalAlpha = 0.62;
      const bgScale = Math.max(w / storyImg.naturalWidth, h / storyImg.naturalHeight);
      const bw = storyImg.naturalWidth * bgScale;
      const bh = storyImg.naturalHeight * bgScale;
      ctx.drawImage(storyImg, (w - bw) / 2, (h - bh) / 2, bw, bh);
      ctx.restore();
    }

    // 2) Ortalanmış yuvarlak köşeli 9:16 etiketlenen hikâye kartı
    const cardW = 790;
    const cardH = 1360;
    const cardX = Math.round((w - cardW) / 2);
    const cardY = Math.round((h - cardH) / 2) - 18;
    const radius = 44;

    const drawRoundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + rw, y, x + rw, y + rh, r);
      ctx.arcTo(x + rw, y + rh, x, y + rh, r);
      ctx.arcTo(x, y + rh, x, y, r);
      ctx.arcTo(x, y, x + rw, y, r);
      ctx.closePath();
    };

    ctx.save();
    ctx.shadowColor = 'rgba(20, 32, 42, 0.34)';
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 20;
    drawRoundRect(cardX, cardY, cardW, cardH, radius);
    ctx.fillStyle = '#1F2E38';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundRect(cardX, cardY, cardW, cardH, radius);
    ctx.clip();

    if (storyImg) {
      const sc = Math.max(cardW / storyImg.naturalWidth, cardH / storyImg.naturalHeight);
      const dw = storyImg.naturalWidth * sc;
      const dh = storyImg.naturalHeight * sc;
      const fDef = story.filterName ? getMediaFilter(story.filterName) : null;
      ctx.save();
      if (fDef && fDef.cssFilter && fDef.cssFilter !== 'none') {
        ctx.filter = fDef.cssFilter;
      }
      ctx.drawImage(storyImg, cardX + (cardW - dw) / 2, cardY + (cardH - dh) / 2, dw, dh);
      ctx.restore();
      if (fDef?.overlayTint) {
        ctx.fillStyle = fDef.overlayTint;
        ctx.fillRect(cardX, cardY, cardW, cardH);
      }
    }

    // Üst kısım okunabilirlik karartması + "@kullanici hikâyesinden" rozeti
    const topShade = ctx.createLinearGradient(0, cardY, 0, cardY + 180);
    topShade.addColorStop(0, 'rgba(18, 28, 36, 0.62)');
    topShade.addColorStop(1, 'rgba(18, 28, 36, 0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(cardX, cardY, cardW, 180);

    const avSize = 58;
    const avX = cardX + 34;
    const avY = cardY + 34;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX + avSize / 2, avY + avSize / 2, avSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (avatarImg) {
      ctx.drawImage(avatarImg, avX, avY, avSize, avSize);
    } else {
      ctx.fillStyle = '#B8D6E0';
      ctx.fillRect(avX, avY, avSize, avSize);
    }
    ctx.restore();

    ctx.fillStyle = '#F4F8FA';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`@${story.authorUsername}`, avX + avSize + 18, avY + avSize / 2 - 12);
    ctx.fillStyle = 'rgba(217, 241, 247, 0.9)';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('hikâyesinden', avX + avSize + 18, avY + avSize / 2 + 18);

    ctx.restore();

    return await new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(null);
          resolve({ blob, previewUrl: URL.createObjectURL(blob) });
        },
        'image/jpeg',
        0.9
      );
    });
  } finally {
    storyRes?.cleanup();
    avatarRes?.cleanup();
  }
}

/**
 * Gönderiyi Instagram tarzı 9:16 Hikâye Kartı (yumuşak Mecnun arka plan + yuvarlak gönderi kartı + yazar başlığı) olarak tuvalde oluşturur.
 */
async function buildPostToStoryCompositeBlob(
  post: StorySharePostPayload
): Promise<{ blob: Blob; previewUrl: string } | null> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const [postRes, avatarRes] = await Promise.all([
    post.mediaType === 'image' ? loadImageCleanForCanvas(post.mediaUrl) : Promise.resolve(null),
    loadImageCleanForCanvas(post.authorAvatarUrl),
  ]);
  const postImg = postRes?.img || null;
  const avatarImg = avatarRes?.img || null;

  try {

  // 1) Mecnun buz-sis arka plan + hafif bulanık gönderi tonu
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#DCEEF4');
  bgGrad.addColorStop(0.5, '#C7E3EA');
  bgGrad.addColorStop(1, '#9EB8C6');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  if (postImg) {
    ctx.save();
    ctx.filter = 'blur(42px) brightness(0.88)';
    ctx.globalAlpha = 0.55;
    const bgScale = Math.max(w / postImg.naturalWidth, h / postImg.naturalHeight);
    const bw = postImg.naturalWidth * bgScale;
    const bh = postImg.naturalHeight * bgScale;
    ctx.drawImage(postImg, (w - bw) / 2, (h - bh) / 2, bw, bh);
    ctx.restore();
  }

  // 2) Ortalanmış yuvarlak köşeli Instagram tarzı gönderi kartı
  const cardW = 860;
  const cardX = (w - cardW) / 2;
  const headerH = 112;
  const imgAreaH = postImg
    ? Math.min(980, Math.max(620, Math.round((postImg.naturalHeight / postImg.naturalWidth) * cardW)))
    : 820;
  const footerH = post.caption ? 120 : 42;
  const cardH = headerH + imgAreaH + footerH;
  const cardY = Math.round((h - cardH) / 2) - 20;
  const radius = 44;

  const drawRoundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(31, 46, 56, 0.28)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundRect(cardX, cardY, cardW, cardH, radius);
  ctx.fillStyle = '#F4F8FA';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundRect(cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  // Kart üst başlığı: avatar + @kullaniciadi
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(cardX, cardY, cardW, headerH);

  const avSize = 62;
  const avX = cardX + 34;
  const avY = cardY + Math.round((headerH - avSize) / 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(avX + avSize / 2, avY + avSize / 2, avSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, avX, avY, avSize, avSize);
  } else {
    ctx.fillStyle = '#B8D6E0';
    ctx.fillRect(avX, avY, avSize, avSize);
  }
  ctx.restore();

  ctx.fillStyle = '#26343E';
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`@${post.authorUsername}`, avX + avSize + 20, cardY + headerH / 2);

  // Kart içi gönderi görseli
  const imgY = cardY + headerH;
  ctx.fillStyle = '#E8F2F6';
  ctx.fillRect(cardX, imgY, cardW, imgAreaH);
  if (postImg) {
    const sc = Math.max(cardW / postImg.naturalWidth, imgAreaH / postImg.naturalHeight);
    const dw = postImg.naturalWidth * sc;
    const dh = postImg.naturalHeight * sc;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX, imgY, cardW, imgAreaH);
    ctx.clip();
    ctx.drawImage(postImg, cardX + (cardW - dw) / 2, imgY + (imgAreaH - dh) / 2, dw, dh);
    ctx.restore();
  }

  // Kart alt açıklaması
  if (post.caption) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cardX, imgY + imgAreaH, cardW, footerH);
    ctx.fillStyle = '#3A4A55';
    ctx.font = '500 30px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    const trimmedCap =
      post.caption.length > 52 ? `${post.caption.slice(0, 52)}...` : post.caption;
    ctx.fillText(trimmedCap, cardX + 34, imgY + imgAreaH + footerH / 2);
  }

  ctx.restore();

  return await new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return resolve(null);
        resolve({ blob, previewUrl: URL.createObjectURL(blob) });
      },
      'image/jpeg',
      0.9
    );
  });
  } finally {
    postRes?.cleanup();
    avatarRes?.cleanup();
  }
}

export function CreateStoryScreen() {
  const { user, profile } = useAuth();
  const creatorStudioUnlocked = hasCreatorFeatures(profile);
  const availableMediaFilters = getMediaFiltersForUser(creatorStudioUnlocked);
  const availableStoryFonts = getStoryFontsForUser(creatorStudioUnlocked);
  const availableStoryColors = getStoryColorsForUser(creatorStudioUnlocked);
  const availableStoryEffects = getStoryTextEffectsForUser(creatorStudioUnlocked);
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as {
    sharedPost?: StorySharePostPayload;
    sharedStory?: StoryRepostPayload;
    addYoursPrompt?: string;
    addYoursColor?: string;
    fillableTemplateId?: string;
  } | null;
  const sharedPost = navState?.sharedPost;
  const sharedStory = navState?.sharedStory;
  const incomingAddYoursPrompt = navState?.addYoursPrompt;
  const incomingAddYoursColor = navState?.addYoursColor;
  const incomingFillableTemplateId = navState?.fillableTemplateId;
  const storyStudioAudioRef = useRef<HTMLAudioElement | null>(null);
  const storyStudioAudioId = useId();
  const sharedPostLoadedRef = useRef(false);
  const sharedStoryLoadedRef = useRef(false);
  const addYoursLoadedRef = useRef(false);

  const [mediaFile, setMediaFile] = useState<File | Blob | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [videoAudioMuted, setVideoAudioMuted] = useState(false);
  const [busyNativeKey, setBusyNativeKey] = useState<string | null>(null);
  const storyPreviewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Çoklu medya seçimi, Hikâye Kolajı & Hikâye Şablonları (Instagram tarzı akış)
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [preferTemplateOnNext, setPreferTemplateOnNext] = useState(false);
  const [fillableHubOpen, setFillableHubOpen] = useState(() =>
    Boolean(incomingFillableTemplateId)
  );
  const [fillableInitialId, setFillableInitialId] = useState<string | null>(
    () => incomingFillableTemplateId || null
  );
  const [pickerQueue, setPickerQueue] = useState<PickerQueueItem[]>([]);
  const [extraPickedTiles, setExtraPickedTiles] = useState<ExtraGalleryTile[]>([]);
  const [extraMediaMap, setExtraMediaMap] = useState<Record<string, StorySelectedMedia>>({});
  const [preparingMulti, setPreparingMulti] = useState(false);
  const [multiComposerItems, setMultiComposerItems] = useState<StorySelectedMedia[] | null>(null);
  const [multiComposerInitialMode, setMultiComposerInitialMode] =
    useState<StoryMultiMode>('collage');
  const [studioSlides, setStudioSlides] = useState<StorySlideDraft[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [publishStatusText, setPublishStatusText] = useState<string | null>(null);

  // Kırpma & yakınlaştırma
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [zoomBarOpen, setZoomBarOpen] = useState(false);

  // 30 filtre + Özgün
  const [filterName, setFilterName] = useState<StoryFilterName>('none');
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [savedFilters, setSavedFilters] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_FILTERS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Sağ araç çubuğu genişletme (chevron)
  const [railExpanded, setRailExpanded] = useState(false);

  // Hikâye açıklama & müzik
  const [storyCaption, setStoryCaption] = useState('');
  const [storyCaptionTextStyle, setStoryCaptionTextStyle] = useState<CreatorInlineTextStyle>({});
  const [storyCaptionCaret, setStoryCaptionCaret] = useState<number | null>(null);
  const [musicLabel, setMusicLabel] = useState('');
  const [selectedMusicTrack, setSelectedMusicTrack] = useState<NoteMusicTrack | null>(null);

  // Metin ve çıkartmalar
  const [elements, setElements] = useState<StoryElement[]>([]);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);

  // Tam ekran zengin Metin Düzenleyici (Görsel 1 & 2)
  const [textEditorOpen, setTextEditorOpen] = useState(false);
  const [editingTextElId, setEditingTextElId] = useState<string | null>(null);
  const [textTab, setTextTab] = useState<TextEditorTab>('font');
  const [draftText, setDraftText] = useState('');
  const [draftTextCaret, setDraftTextCaret] = useState<number | null>(null);
  const [draftFontFamily, setDraftFontFamily] = useState<StoryFontFamily>('classic');
  const [draftFontSizePx, setDraftFontSizePx] = useState<number>(24);
  const [draftColor, setDraftColor] = useState<string>('#F4F8FA');
  const [draftAlign, setDraftAlign] = useState<'left' | 'center' | 'right'>('center');
  const [draftEffect, setDraftEffect] = useState<StoryTextEffect>('none');
  const [draftAnimation, setDraftAnimation] = useState<StoryTextAnimation>('none');
  const [draftBgStyle, setDraftBgStyle] = useState<StoryTextBgStyle>('none');
  const [forceMentionBar, setForceMentionBar] = useState(false);
  const [eyedropperMode, setEyedropperMode] = useState(false);

  // Çıkartma / Müzik alt sayfaları
  const [toolSheet, setToolSheet] = useState<
    null | 'stickers' | 'location' | 'poll' | 'mention' | 'music'
  >(null);
  const [stickerText, setStickerText] = useState('');
  const [draftPollA, setDraftPollA] = useState('Evet');
  const [draftPollB, setDraftPollB] = useState('Hayır');
  const [mentionResults, setMentionResults] = useState<ProfileSummary[]>([]);

  // Paylaşım
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLInputElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);
  const draggingElRef = useRef<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overTrashZone, setOverTrashZone] = useState(false);

  const ownAvatarUrl = resolveAvatarUrl(profile);

  useEffect(() => {
    const vid = storyPreviewVideoRef.current;
    if (!vid || mediaType !== 'video' || !mediaPreview) return;
    vid.muted = videoAudioMuted;
    vid.volume = 1;
    void vid.play().catch(() => {
      // Tarayıcı ilk etkileşim öncesi sesli oynatmayı engellerse sessiz başlat
      vid.muted = true;
      void vid.play().catch(() => {});
    });
  }, [mediaPreview, mediaType, videoAudioMuted]);

  useEffect(() => {
    if (toolSheet !== 'mention') return;
    let active = true;
    const timer = setTimeout(() => {
      searchProfilesForMention(stickerText, 12).then((list) => {
        if (active) setMentionResults(list);
      });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [toolSheet, stickerText]);

  const toggleSaveFilter = (id: StoryFilterName) => {
    setSavedFilters((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(SAVED_FILTERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const toggleMultiSelectMode = () => {
    setError(null);
    setMultiSelectMode((prev) => {
      if (prev) {
        setPickerQueue([]);
        setPreferTemplateOnNext(false);
        return false;
      }
      return true;
    });
  };

  const applySlideDraftToStudio = (draft: StorySlideDraft) => {
    setMediaFile(draft.file);
    setMediaPreview(draft.previewUrl);
    setMediaType(draft.mediaType);
    setZoom(draft.zoom);
    setPanX(draft.panX);
    setPanY(draft.panY);
    setFilterName(draft.filterName);
    setStoryCaption(draft.storyCaption);
    setMusicLabel(draft.musicLabel);
    setSelectedMusicTrack(draft.selectedMusicTrack);
    setElements(draft.elements);
    setVideoAudioMuted(draft.videoAudioMuted);
    setSelectedElId(null);
    setZoomBarOpen(false);
    setFilterTrayOpen(false);
  };

  const snapshotCurrentStudioIntoSlide = (
    slides: StorySlideDraft[],
    idx: number
  ): StorySlideDraft[] => {
    if (idx < 0 || idx >= slides.length || !mediaFile || !mediaPreview) return slides;
    return slides.map((s, i) =>
      i === idx
        ? {
            ...s,
            file: mediaFile,
            previewUrl: mediaPreview,
            mediaType,
            zoom,
            panX,
            panY,
            filterName,
            storyCaption,
            musicLabel,
            selectedMusicTrack,
            elements,
            videoAudioMuted,
          }
        : s
    );
  };

  const switchStudioSlide = (nextIdx: number) => {
    if (nextIdx === activeSlideIdx || nextIdx < 0 || nextIdx >= studioSlides.length) return;
    const saved = snapshotCurrentStudioIntoSlide(studioSlides, activeSlideIdx);
    setStudioSlides(saved);
    setActiveSlideIdx(nextIdx);
    applySlideDraftToStudio(saved[nextIdx]);
  };

  const handleOpenTemplateFromStudio = async () => {
    if (!mediaFile || !mediaPreview) return;
    if (studioSlides.length > 1) {
      const saved = snapshotCurrentStudioIntoSlide(studioSlides, activeSlideIdx);
      setStudioSlides(saved);
      const items: StorySelectedMedia[] = await Promise.all(
        saved.map(async (s) => ({
          id: s.id,
          file: s.file,
          previewUrl: s.previewUrl,
          posterUrl:
            s.posterUrl ||
            (s.mediaType === 'video'
              ? await extractVideoPosterDataUrl(s.previewUrl).catch(() => null)
              : null),
          mediaType: s.mediaType,
        }))
      );
      setMultiComposerInitialMode('template');
      setMultiComposerItems(items);
      return;
    }

    const poster =
      mediaType === 'video'
        ? await extractVideoPosterDataUrl(mediaPreview).catch(() => null)
        : null;
    setMultiComposerInitialMode('template');
    setMultiComposerItems([
      {
        id: `studio-single-${Date.now()}`,
        file: mediaFile,
        previewUrl: mediaPreview,
        posterUrl: poster,
        mediaType,
      },
    ]);
  };

  const handleNativePickStory = async (source: 'photos' | 'camera') => {
    setError(null);
    if (!Capacitor.isNativePlatform()) {
      if (source === 'camera') cameraRef.current?.click();
      else galleryRef.current?.click();
      return;
    }

    try {
      const picked = await pickSingleImageNative(source);
      if (!picked) return;
      if (multiSelectMode) {
        const id = `extra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const mediaObj: StorySelectedMedia = {
          id,
          file: picked.blob,
          previewUrl: picked.previewUrl,
          mediaType: 'image',
        };
        setExtraMediaMap((prev) => ({ ...prev, [id]: mediaObj }));
        setExtraPickedTiles((prev) => [
          { id, previewUrl: picked.previewUrl, mediaType: 'image' },
          ...prev,
        ]);
        setPickerQueue((prev) => {
          if (prev.length >= MAX_STORY_MULTI_SELECT) return prev;
          return [
            ...prev,
            {
              key: id,
              kind: 'extra',
              extraMedia: mediaObj,
              thumbUrl: picked.previewUrl,
              mediaType: 'image',
            },
          ];
        });
        return;
      }
      if (preferTemplateOnNext) {
        setPreferTemplateOnNext(false);
        setMultiComposerInitialMode('template');
        setMultiComposerItems([
          {
            id: `tpl-${Date.now()}`,
            file: picked.blob,
            previewUrl: picked.previewUrl,
            mediaType: 'image',
          },
        ]);
        return;
      }
      if (mediaPreview?.startsWith('blob:')) URL.revokeObjectURL(mediaPreview);
      setStudioSlides([]);
      setMediaFile(picked.blob);
      setMediaPreview(picked.previewUrl);
      setMediaType('image');
      setZoom(1);
      setPanX(0);
      setPanY(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Medya seçilemedi.');
    }
  };

  const handlePickNativeGalleryStory = async (item: DeviceGalleryItem) => {
    const key = `${item.mediaType}:${item.id}`;
    setError(null);

    if (multiSelectMode) {
      setPickerQueue((prev) => {
        const exists = prev.some((q) => q.key === key);
        if (exists) {
          return prev.filter((q) => q.key !== key);
        }
        if (prev.length >= MAX_STORY_MULTI_SELECT) {
          setError(`En fazla ${MAX_STORY_MULTI_SELECT} medya seçebilirsin.`);
          return prev;
        }
        return [
          ...prev,
          {
            key,
            kind: 'native',
            nativeItem: item,
            thumbUrl: item.thumbnailDataUrl || '',
            mediaType: item.mediaType,
          },
        ];
      });
      return;
    }

    if (busyNativeKey) return;
    setBusyNativeKey(key);
    try {
      const loaded = await loadDeviceGalleryFile({
        id: item.id,
        mediaType: item.mediaType,
      });
      if (preferTemplateOnNext) {
        setPreferTemplateOnNext(false);
        const poster =
          item.mediaType === 'video'
            ? await extractVideoPosterDataUrl(loaded.previewUrl).catch(() => null)
            : null;
        setMultiComposerInitialMode('template');
        setMultiComposerItems([
          {
            id: key,
            nativeKey: key,
            file: loaded.file,
            previewUrl: loaded.previewUrl,
            posterUrl: poster,
            mediaType: item.mediaType,
          },
        ]);
        return;
      }
      if (mediaPreview?.startsWith('blob:')) URL.revokeObjectURL(mediaPreview);
      setStudioSlides([]);
      setMediaFile(loaded.file);
      setMediaPreview(loaded.previewUrl);
      setMediaType(item.mediaType);
      setZoom(1);
      setPanX(0);
      setPanY(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Medya yüklenemedi.');
    } finally {
      setBusyNativeKey(null);
    }
  };

  const handleSelectExtraTile = (tile: ExtraGalleryTile) => {
    const mediaObj = extraMediaMap[tile.id];
    if (!mediaObj) return;
    if (multiSelectMode) {
      setPickerQueue((prev) => {
        if (prev.some((q) => q.key === tile.id)) {
          return prev.filter((q) => q.key !== tile.id);
        }
        if (prev.length >= MAX_STORY_MULTI_SELECT) {
          setError(`En fazla ${MAX_STORY_MULTI_SELECT} medya seçebilirsin.`);
          return prev;
        }
        return [
          ...prev,
          {
            key: tile.id,
            kind: 'extra',
            extraMedia: mediaObj,
            thumbUrl: tile.previewUrl,
            mediaType: tile.mediaType,
          },
        ];
      });
      return;
    }
    setStudioSlides([]);
    setMediaFile(mediaObj.file);
    setMediaPreview(mediaObj.previewUrl);
    setMediaType(mediaObj.mediaType);
    setZoom(1);
    setPanX(0);
    setPanY(0);
  };

  const handleFilesPicked = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const validFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (validFiles.length === 0) {
      setError('Lütfen bir fotoğraf veya video dosyası seç.');
      return;
    }

    if (multiSelectMode || validFiles.length > 1) {
      if (!multiSelectMode) setMultiSelectMode(true);
      const addedTiles: ExtraGalleryTile[] = [];
      const addedMap: Record<string, StorySelectedMedia> = {};
      const addedQueue: PickerQueueItem[] = [];
      const remaining = Math.max(0, MAX_STORY_MULTI_SELECT - pickerQueue.length);

      validFiles.slice(0, remaining).forEach((file, idx) => {
        const id = `web-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        const url = URL.createObjectURL(file);
        const mType: MediaType = file.type.startsWith('video/') ? 'video' : 'image';
        const mediaObj: StorySelectedMedia = {
          id,
          file,
          previewUrl: url,
          mediaType: mType,
        };
        addedMap[id] = mediaObj;
        addedTiles.push({ id, previewUrl: url, mediaType: mType });
        addedQueue.push({
          key: id,
          kind: 'extra',
          extraMedia: mediaObj,
          thumbUrl: url,
          mediaType: mType,
        });
      });

      setExtraMediaMap((prev) => ({ ...prev, ...addedMap }));
      setExtraPickedTiles((prev) => [...addedTiles, ...prev]);
      setPickerQueue((prev) => [...prev, ...addedQueue].slice(0, MAX_STORY_MULTI_SELECT));
      return;
    }

    const file = validFiles[0];
    const url = URL.createObjectURL(file);
    const mType: MediaType = file.type.startsWith('video/') ? 'video' : 'image';

    if (preferTemplateOnNext) {
      setPreferTemplateOnNext(false);
      void (mType === 'video'
        ? extractVideoPosterDataUrl(url).catch(() => null)
        : Promise.resolve(null)
      ).then((poster) => {
        setMultiComposerInitialMode('template');
        setMultiComposerItems([
          { id: `tpl-${Date.now()}`, file, previewUrl: url, posterUrl: poster, mediaType: mType },
        ]);
      });
      return;
    }

    if (mediaPreview?.startsWith('blob:')) URL.revokeObjectURL(mediaPreview);
    setStudioSlides([]);
    setMediaFile(file);
    setMediaPreview(url);
    setMediaType(mType);
    setZoom(1);
    setPanX(0);
    setPanY(0);
  };

  const handleProceedMultiSelect = async () => {
    if (pickerQueue.length === 0 || preparingMulti) return;
    setError(null);
    setPreparingMulti(true);

    try {
      const resolved: StorySelectedMedia[] = [];
      for (const entry of pickerQueue) {
        if (entry.kind === 'extra' && entry.extraMedia) {
          const poster =
            entry.extraMedia.mediaType === 'video' && !entry.extraMedia.posterUrl
              ? await extractVideoPosterDataUrl(entry.extraMedia.previewUrl).catch(() => null)
              : entry.extraMedia.posterUrl || null;
          resolved.push({ ...entry.extraMedia, posterUrl: poster });
        } else if (entry.kind === 'native' && entry.nativeItem) {
          const loaded = await loadDeviceGalleryFile({
            id: entry.nativeItem.id,
            mediaType: entry.nativeItem.mediaType,
          });
          const poster =
            entry.nativeItem.mediaType === 'video'
              ? entry.nativeItem.thumbnailDataUrl ||
                (await extractVideoPosterDataUrl(loaded.previewUrl).catch(() => null))
              : null;
          resolved.push({
            id: entry.key,
            nativeKey: entry.key,
            file: loaded.file,
            previewUrl: loaded.previewUrl,
            posterUrl: poster,
            mediaType: entry.nativeItem.mediaType,
          });
        }
      }

      if (resolved.length === 0) {
        setError('Seçilen medyalar yüklenemedi.');
        return;
      }

      if (resolved.length === 1 && !preferTemplateOnNext) {
        const single = resolved[0];
        setStudioSlides([]);
        setMediaFile(single.file);
        setMediaPreview(single.previewUrl);
        setMediaType(single.mediaType);
        setZoom(1);
        setPanX(0);
        setPanY(0);
        return;
      }

      const nextMode: StoryMultiMode = preferTemplateOnNext
        ? 'template'
        : resolved.length >= 2
          ? 'collage'
          : 'template';
      setPreferTemplateOnNext(false);
      setMultiComposerInitialMode(nextMode);
      setMultiComposerItems(resolved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seçilen medyalar hazırlanamadı.');
    } finally {
      setPreparingMulti(false);
    }
  };

  const addElement = (el: Omit<StoryElement, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setElements((prev) => [...prev, { ...el, id }]);
    setSelectedElId(id);
  };

  const openNewTextEditor = () => {
    setEditingTextElId(null);
    setDraftText('');
    setDraftTextCaret(0);
    setDraftFontFamily('classic');
    setDraftFontSizePx(24);
    setDraftColor('#F4F8FA');
    setDraftAlign('center');
    setDraftEffect('none');
    setDraftAnimation('none');
    setDraftBgStyle('none');
    setTextTab('font');
    setForceMentionBar(false);
    setEyedropperMode(false);
    setFilterTrayOpen(false);
    setZoomBarOpen(false);
    setTextEditorOpen(true);
    setTimeout(() => textAreaRef.current?.focus(), 60);
  };

  const openEditTextElement = (el: StoryElement) => {
    setEditingTextElId(el.id);
    setDraftText(el.text);
    setDraftTextCaret(el.text.length);
    setDraftFontFamily(el.fontFamily || 'classic');
    setDraftFontSizePx(
      el.fontSizePx || (el.fontSize === 'lg' ? 30 : el.fontSize === 'sm' ? 16 : 24)
    );
    setDraftColor(el.color || '#F4F8FA');
    setDraftAlign(el.align || 'center');
    setDraftEffect(el.textEffect || 'none');
    setDraftAnimation(el.textAnimation || 'none');
    setDraftBgStyle(el.bgStyle || 'none');
    setTextTab('font');
    setForceMentionBar(false);
    setEyedropperMode(false);
    setFilterTrayOpen(false);
    setZoomBarOpen(false);
    setTextEditorOpen(true);
    setTimeout(() => textAreaRef.current?.focus(), 60);
  };

  const commitTextEditor = () => {
    const clean = draftText.trim();
    if (clean) {
      if (editingTextElId) {
        setElements((prev) =>
          prev.map((item) =>
            item.id === editingTextElId
              ? {
                  ...item,
                  text: clean,
                  fontFamily: draftFontFamily,
                  fontSizePx: draftFontSizePx,
                  color: draftColor,
                  align: draftAlign,
                  textEffect: draftEffect,
                  textAnimation: draftAnimation,
                  bgStyle: draftBgStyle,
                }
              : item
          )
        );
      } else {
        addElement({
          type: 'text',
          x: 50,
          y: 48,
          text: clean,
          fontFamily: draftFontFamily,
          fontSizePx: draftFontSizePx,
          color: draftColor,
          align: draftAlign,
          textEffect: draftEffect,
          textAnimation: draftAnimation,
          bgStyle: draftBgStyle,
        });
      }
    } else if (editingTextElId) {
      setElements((prev) => prev.filter((item) => item.id !== editingTextElId));
    }
    setTextEditorOpen(false);
    setEditingTextElId(null);
    setEyedropperMode(false);
    setForceMentionBar(false);
  };

  const handleSampleColorFromStage = (clientX: number, clientY: number) => {
    if (!eyedropperMode || !mediaPreview || mediaType !== 'image' || !stageRef.current) {
      return;
    }
    const rect = stageRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 284;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const px = Math.min(canvas.width - 1, Math.floor(relX * canvas.width));
        const py = Math.min(canvas.height - 1, Math.floor(relY * canvas.height));
        const data = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[data[0], data[1], data[2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()}`;
        setDraftColor(hex);
      } catch {
        // fallback silently
      } finally {
        setEyedropperMode(false);
      }
    };
    img.onerror = () => setEyedropperMode(false);
    img.src = mediaPreview;
  };

  // Gönderiden Hikâyeye Paylaşım (Instagram tarzı: gönderi kartı + şarkısı otomatik hikâyeye geçer ve çalar)
  useEffect(() => {
    if (!sharedPost || sharedPostLoadedRef.current) return;
    sharedPostLoadedRef.current = true;

    const decoded = decodeMusicLabel(sharedPost.musicLabel);
    if (decoded.track) {
      setSelectedMusicTrack(decoded.track);
      setMusicLabel(decoded.displayText);
    } else if (decoded.displayText) {
      setMusicLabel(decoded.displayText);
    }

    setElements([
      {
        id: `post-author-${Date.now()}`,
        type: 'mention',
        x: 50,
        y: 86,
        text: `@${sharedPost.authorUsername}`,
      },
    ]);

    if (sharedPost.mediaType === 'video') {
      void fetch(sharedPost.mediaUrl)
        .then((r) => {
          if (!r.ok) throw new Error('Reks videosu indirilemedi.');
          return r.blob();
        })
        .then((blob) => {
          const cleanBlob =
            blob.type && blob.type !== 'application/octet-stream'
              ? blob
              : new Blob([blob], { type: 'video/mp4' });
          setMediaFile(cleanBlob);
          setMediaPreview(URL.createObjectURL(cleanBlob));
          setMediaType('video');
        })
        .catch(() => {
          if (sharedPost.coverUrl) {
            void buildPostToStoryCompositeBlob({
              ...sharedPost,
              mediaUrl: sharedPost.coverUrl,
              mediaType: 'image',
            }).then((res) => {
              if (res) {
                setMediaFile(res.blob);
                setMediaPreview(res.previewUrl);
                setMediaType('image');
              }
            });
          } else {
            setError('Reks videosu hikâyeye aktarılamadı.');
          }
        });
      return;
    }

    void buildPostToStoryCompositeBlob(sharedPost).then((res) => {
      if (res) {
        setMediaFile(res.blob);
        setMediaPreview(res.previewUrl);
        setMediaType('image');
      }
    });
  }, [sharedPost]);

  // Etiketlendiğin Hikâyeyi Kendi Hikâyene Ekleme ("Sen de ekle")
  useEffect(() => {
    if (!sharedStory || sharedStoryLoadedRef.current) return;
    sharedStoryLoadedRef.current = true;

    const decoded = decodeMusicLabel(sharedStory.musicLabel);
    if (decoded.track) {
      setSelectedMusicTrack(decoded.track);
      setMusicLabel(decoded.displayText);
    } else if (decoded.displayText) {
      setMusicLabel(decoded.displayText);
    }

    setElements([
      {
        id: `story-repost-author-${Date.now()}`,
        type: 'mention',
        x: 50,
        y: 86,
        text: `@${sharedStory.authorUsername}`,
      },
    ]);

    if (sharedStory.mediaType === 'video') {
      void fetch(sharedStory.mediaUrl)
        .then((r) => {
          if (!r.ok) throw new Error('Hikâye videosu indirilemedi.');
          return r.blob();
        })
        .then((blob) => {
          const cleanBlob = blob.type ? blob : new Blob([blob], { type: 'video/mp4' });
          setMediaFile(cleanBlob);
          setMediaPreview(URL.createObjectURL(cleanBlob));
          setMediaType('video');
          if (sharedStory.filterName) setFilterName(sharedStory.filterName);
        })
        .catch(() => {
          setError('Etiketlenen video hikâye yüklenemedi. Lütfen tekrar dene.');
        });
      return;
    }

    void buildRepostedStoryCompositeBlob(sharedStory).then((res) => {
      if (res) {
        setMediaFile(res.blob);
        setMediaPreview(res.previewUrl);
        setMediaType('image');
      } else {
        setError('Etiketlenen hikâye görseli hazırlanamadı.');
      }
    });
  }, [sharedStory]);

  // Hikâye stüdyosunda seçili şarkıyı (gönderiden aktarılan dahil) canlı çal
  useEffect(() => {
    const previewUrl = selectedMusicTrack?.previewUrl;
    if (!previewUrl || !mediaPreview || toolSheet === 'music') {
      storyStudioAudioRef.current?.pause();
      return;
    }
    notifyAudioStarted(storyStudioAudioId);
    if (!storyStudioAudioRef.current) {
      storyStudioAudioRef.current = new Audio();
      storyStudioAudioRef.current.loop = true;
    }
    if (storyStudioAudioRef.current.src !== previewUrl) {
      storyStudioAudioRef.current.src = previewUrl;
    }
    void storyStudioAudioRef.current.play().catch(() => {});
  }, [selectedMusicTrack?.previewUrl, mediaPreview, toolSheet, storyStudioAudioId]);

  useEffect(() => {
    const unregister = registerAudioPlayer(storyStudioAudioId, () => {
      storyStudioAudioRef.current?.pause();
    });
    return () => {
      unregister();
      if (storyStudioAudioRef.current) {
        storyStudioAudioRef.current.pause();
        storyStudioAudioRef.current.src = '';
      }
    };
  }, [storyStudioAudioId]);

  const handleSelectMusicTrack = (track: NoteMusicTrack) => {
    const label = track.title ? `${track.artist} · ${track.title}` : track.artist;
    setSelectedMusicTrack(track);
    setMusicLabel(label);
    setElements((prev) => {
      const withoutMusic = prev.filter((e) => e.type !== 'music');
      return [
        ...withoutMusic,
        {
          id: `music-${Date.now()}`,
          type: 'music',
          x: 50,
          y: 78,
          text: label,
          musicArtist: track.artist,
          musicTitle: track.title,
        },
      ];
    });
    setToolSheet(null);
  };

  // "Sen de Ekle" zincirinden gelen istemi otomatik çıkartma olarak hazırla
  useEffect(() => {
    if (!incomingAddYoursPrompt || addYoursLoadedRef.current) return;
    addYoursLoadedRef.current = true;
    setElements((prev) => [
      ...prev,
      {
        id: `addyours-${Date.now()}`,
        type: 'add_yours',
        x: 50,
        y: 68,
        text: incomingAddYoursPrompt,
        accentColor: incomingAddYoursColor || '#171C22',
        authorAvatarUrl: ownAvatarUrl,
        authorUsername: profile?.username,
      },
    ]);
  }, [incomingAddYoursPrompt, incomingAddYoursColor, ownAvatarUrl, profile?.username]);

  const handleStagePointerMove = (clientX: number, clientY: number) => {
    if (!draggingElRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const rawX = ((clientX - rect.left) / rect.width) * 100 - dragOffsetRef.current.dx;
    const rawY = ((clientY - rect.top) / rect.height) * 100 - dragOffsetRef.current.dy;
    const xPct = Math.max(6, Math.min(94, rawX));
    const yPct = Math.max(8, Math.min(92, rawY));
    const targetId = draggingElRef.current;
    setOverTrashZone(yPct >= 84 && xPct >= 34 && xPct <= 66);
    setElements((prev) =>
      prev.map((el) => (el.id === targetId ? { ...el, x: xPct, y: yPct } : el))
    );
  };

  const handleStagePointerEnd = () => {
    const activeId = draggingElRef.current;
    if (activeId && overTrashZone) {
      setElements((prev) => prev.filter((item) => item.id !== activeId));
      setSelectedElId((curr) => (curr === activeId ? null : curr));
    }
    draggingElRef.current = null;
    setDraggingId(null);
    setOverTrashZone(false);
  };

  const publishSingleDraft = async (
    draft: StorySlideDraft,
    audience: StoryAudience,
    onStepProgress: (pct: number) => void
  ) => {
    if (!user) return;
    let uploadBlob: File | Blob = draft.file;
    if (draft.mediaType === 'image') {
      uploadBlob = await cropImageToBlob(
        draft.previewUrl,
        {
          aspect: '9:16',
          zoom: draft.zoom,
          offsetX: draft.panX,
          offsetY: draft.panY,
        },
        1080
      );
    }

    const styledStoryCaption = creatorStudioUnlocked
      ? encodeCreatorTextStyle(draft.storyCaption.trim(), storyCaptionTextStyle)
      : draft.storyCaption.trim();

    const createdStoryId = await createStory({
      authorId: user.id,
      fileOrBlob: uploadBlob,
      mediaType: draft.mediaType,
      filterName: draft.filterName,
      elements: draft.elements,
      caption: styledStoryCaption,
      musicLabel: draft.selectedMusicTrack
        ? encodeMusicLabel(draft.selectedMusicTrack)
        : draft.musicLabel.trim(),
      audience,
      onProgress: onStepProgress,
    });

    const storyMentionText = [
      draft.storyCaption,
      ...draft.elements.map((el) => el.text || ''),
    ].join(' ');
    const storyMentions = extractMentionedUsernames(storyMentionText);
    if (storyMentions.length > 0) {
      void notifyMentionedUsersInDm({
        senderId: user.id,
        usernames: storyMentions,
        sourceType: 'story',
        contentId: createdStoryId,
        previewText: draft.storyCaption.trim(),
      });
    }
  };

  const handlePublishStory = async (audience: StoryAudience = 'everyone') => {
    if (!user || !mediaFile || !mediaPreview || publishing) return;
    setError(null);
    setPublishing(true);
    setProgress(8);

    try {
      const draftsToPublish: StorySlideDraft[] =
        studioSlides.length > 1
          ? snapshotCurrentStudioIntoSlide(studioSlides, activeSlideIdx)
          : [
              {
                id: 'single',
                file: mediaFile,
                previewUrl: mediaPreview,
                mediaType,
                zoom,
                panX,
                panY,
                filterName,
                storyCaption,
                musicLabel,
                selectedMusicTrack,
                elements,
                videoAudioMuted,
              },
            ];

      for (let i = 0; i < draftsToPublish.length; i += 1) {
        const d = draftsToPublish[i];
        setPublishStatusText(
          draftsToPublish.length > 1
            ? `${i + 1} / ${draftsToPublish.length} paylaşılıyor...`
            : 'Paylaşılıyor...'
        );
        await publishSingleDraft(d, audience, (pct) => {
          const base = (i / draftsToPublish.length) * 100;
          setProgress(Math.round(base + pct / draftsToPublish.length));
        });
      }

      if (mediaPreview.startsWith('blob:')) URL.revokeObjectURL(mediaPreview);
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Hikâye paylaşılamadı. İnternet bağlantını kontrol edip tekrar dene.'
      );
    } finally {
      setPublishing(false);
      setPublishStatusText(null);
    }
  };

  const handlePublishDirectSeparate = async (items: StorySelectedMedia[]) => {
    if (!user || items.length === 0 || publishing) return;
    setError(null);
    setPublishing(true);
    setProgress(5);
    try {
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        setPublishStatusText(`${i + 1} / ${items.length} paylaşılıyor...`);
        await publishSingleDraft(
          {
            id: it.id,
            file: it.file,
            previewUrl: it.previewUrl,
            posterUrl: it.posterUrl,
            mediaType: it.mediaType,
            zoom: 1,
            panX: 0,
            panY: 0,
            filterName: 'none',
            storyCaption: '',
            musicLabel: '',
            selectedMusicTrack: null,
            elements: [],
            videoAudioMuted: false,
          },
          'everyone',
          (pct) => {
            const base = (i / items.length) * 100;
            setProgress(Math.round(base + pct / items.length));
          }
        );
      }
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Hikâyeler paylaşılamadı.'
      );
    } finally {
      setPublishing(false);
      setPublishStatusText(null);
    }
  };

  const handlePublishDirectComposed = async (payload: {
    blob: Blob;
    previewUrl: string;
  }) => {
    if (!user || publishing) return;
    setError(null);
    setPublishing(true);
    setPublishStatusText('Paylaşılıyor...');
    setProgress(12);
    try {
      await createStory({
        authorId: user.id,
        fileOrBlob: payload.blob,
        mediaType: 'image',
        filterName: 'none',
        elements: [],
        caption: '',
        musicLabel: '',
        audience: 'everyone',
        onProgress: (pct) => setProgress(pct),
      });
      if (payload.previewUrl.startsWith('blob:')) URL.revokeObjectURL(payload.previewUrl);
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Hikâye paylaşılamadı.'
      );
    } finally {
      setPublishing(false);
      setPublishStatusText(null);
    }
  };

  const handlePublishDirectFillableTemplate = async (
    payload: FillableTemplateExportPayload
  ) => {
    if (!user || publishing) return;
    setError(null);
    setPublishing(true);
    setPublishStatusText('Şablon paylaşılıyor...');
    setProgress(14);
    try {
      const addYoursEl: StoryElement = {
        id: `el-ay-${Date.now()}`,
        type: 'add_yours',
        x: 50,
        y: 86,
        text: payload.promptTitle,
        accentColor: '#1F2937',
        authorAvatarUrl: ownAvatarUrl,
        authorUsername: profile?.username || '',
        templateId: payload.templateId,
      };
      await createStory({
        authorId: user.id,
        fileOrBlob: payload.blob,
        mediaType: 'image',
        filterName: 'none',
        elements: [addYoursEl],
        caption: '',
        musicLabel: '',
        audience: 'everyone',
        onProgress: (pct) => setProgress(pct),
      });
      if (payload.previewUrl.startsWith('blob:')) URL.revokeObjectURL(payload.previewUrl);
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Şablon hikâyesi paylaşılamadı.'
      );
    } finally {
      setPublishing(false);
      setPublishStatusText(null);
    }
  };

  const selectedNativeIds = pickerQueue
    .filter((q) => q.kind === 'native')
    .map((q) => q.key);
  const selectedExtraIds = pickerQueue
    .filter((q) => q.kind === 'extra')
    .map((q) => q.key);

  const activeFilter = getMediaFilter(filterName);
  const isCurrentFilterSaved = savedFilters.includes(filterName);

  const storySwipe = useHorizontalSwipeNav({
    enabled: !mediaPreview && !fillableHubOpen && !multiComposerItems && !publishing,
    onSwipeToRightPage: () => navigate('/home', { state: { swipeEnter: 'from-right' } }),
    rightPageLabel: 'Ana menü →',
  });

  return (
    <MainLayout hideBottomNav>
      {/* Gizli dosya seçiciler */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*,video/*"
        multiple={multiSelectMode}
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFilesPicked(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFilesPicked(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={videoRef}
        type="file"
        accept="video/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFilesPicked(e.target.files);
          e.target.value = '';
        }}
      />

      {fillableHubOpen ? (
        <FillableTemplatesHub
          initialTemplateId={fillableInitialId}
          publishing={publishing}
          publishStatus={publishStatusText}
          onClose={() => {
            setFillableHubOpen(false);
            setFillableInitialId(null);
          }}
          onEditInStudio={(payload) => {
            setFillableHubOpen(false);
            setFillableInitialId(null);
            setMultiComposerItems(null);
            setStudioSlides([]);
            setActiveSlideIdx(0);
            setMediaFile(payload.blob);
            setMediaPreview(payload.previewUrl);
            setMediaType('image');
            setZoom(1);
            setPanX(0);
            setPanY(0);
            setFilterName('none');
            setElements([
              {
                id: `el-ay-${Date.now()}`,
                type: 'add_yours',
                x: 50,
                y: 86,
                text: payload.promptTitle,
                accentColor: '#1F2937',
                authorAvatarUrl: ownAvatarUrl,
                authorUsername: profile?.username || '',
                templateId: payload.templateId,
              },
            ]);
          }}
          onPublishDirect={(payload) => void handlePublishDirectFillableTemplate(payload)}
        />
      ) : multiComposerItems && multiComposerItems.length > 0 ? (
        <StoryMultiComposer
          items={multiComposerItems}
          initialMode={multiComposerInitialMode}
          publishing={publishing}
          publishStatus={publishStatusText}
          onBack={() => {
            setMultiComposerItems(null);
          }}
          onUpdateItems={(next) => setMultiComposerItems(next)}
          onEditComposed={(composed) => {
            setMultiComposerItems(null);
            setStudioSlides([]);
            setActiveSlideIdx(0);
            setMediaFile(composed.blob);
            setMediaPreview(composed.previewUrl);
            setMediaType('image');
            setZoom(1);
            setPanX(0);
            setPanY(0);
          }}
          onEditSeparateSlides={(selectedItems) => {
            const drafts: StorySlideDraft[] = selectedItems.map((it) => ({
              id: it.id,
              file: it.file,
              previewUrl: it.previewUrl,
              posterUrl: it.posterUrl,
              mediaType: it.mediaType,
              zoom: 1,
              panX: 0,
              panY: 0,
              filterName: 'none',
              storyCaption: '',
              musicLabel: '',
              selectedMusicTrack: null,
              elements: [],
              videoAudioMuted: false,
            }));
            setMultiComposerItems(null);
            setStudioSlides(drafts);
            setActiveSlideIdx(0);
            applySlideDraftToStudio(drafts[0]);
          }}
          onPublishSeparate={(selectedItems) =>
            void handlePublishDirectSeparate(selectedItems)
          }
          onPublishComposed={(composed) =>
            void handlePublishDirectComposed(composed)
          }
        />
      ) : !mediaPreview ? (
        <>
          {storySwipe.activeHint && (
            <div
              className={`reka-swipe-edge-pill reka-swipe-edge-pill--${storySwipe.activeHint.side} ${
                storySwipe.activeHint.ready ? 'reka-swipe-edge-pill--ready' : ''
              }`}
              aria-hidden="true"
            >
              {storySwipe.activeHint.label}
            </div>
          )}
          <div
            className={`reka-story-picker-page reka-swipe-stage ${storySwipe.swipeClassName}`}
            style={storySwipe.swipeStyle}
          >
          <header className="top-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="icon-action-btn"
                onClick={() => navigate(-1)}
                aria-label="Geri dön"
              >
                <X size={21} aria-hidden="true" />
              </button>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                Hikâyeye ekle
              </span>
            </div>
            <div className="reka-story-topbar-actions">
              <button
                type="button"
                className="reka-story-round-btn reka-story-round-btn--live"
                onClick={() => navigate('/create/live')}
                aria-label="Canlı yayın aç"
                title="Canlı yayın aç"
              >
                <Video size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="reka-story-round-btn"
                onClick={() => {
                  setFillableInitialId(null);
                  setFillableHubOpen(true);
                }}
                aria-label="Şablonlar"
                title="Şablonlar"
              >
                <LayoutTemplate size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          {preferTemplateOnNext && (
            <div className="reka-story-picker-banner">
              Şablon için 1–6 fotoğraf seçip <strong>İleri</strong>&apos;ye dokun
            </div>
          )}

          {error && (
            <div style={{ padding: '8px 12px 0' }}>
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          <InlineDeviceGalleryGrid
            mode={multiSelectMode ? 'multi' : 'single'}
            maxSelect={MAX_STORY_MULTI_SELECT}
            includeVideos
            selectedNativeIds={selectedNativeIds}
            extraTiles={extraPickedTiles}
            selectedExtraIds={selectedExtraIds}
            busyItemId={busyNativeKey}
            gridClassName="reka-inline-gallery-grid--story"
            headerRight={
              <button
                type="button"
                className={`reka-story-multi-toggle ${
                  multiSelectMode ? 'reka-story-multi-toggle--active' : ''
                }`}
                onClick={toggleMultiSelectMode}
              >
                <Copy size={14} aria-hidden="true" />
                <span>{multiSelectMode ? 'İptal' : 'Seç'}</span>
              </button>
            }
            onSelectNativeItem={(item) => void handlePickNativeGalleryStory(item)}
            onSelectExtraTile={handleSelectExtraTile}
            onCameraCapture={() => void handleNativePickStory('camera')}
            onSystemGalleryFallback={() => void handleNativePickStory('photos')}
          />

          {/* Instagram tarzı çoklu seçim alt tepsisi + İleri > */}
          {multiSelectMode && pickerQueue.length > 0 ? (
            <div className="reka-story-multi-tray">
              <div className="reka-story-multi-tray-thumbs">
                {pickerQueue.map((q) => (
                  <div key={q.key} className="reka-story-multi-tray-item">
                    {q.thumbUrl ? (
                      <img src={q.thumbUrl} alt="" />
                    ) : (
                      <span className="reka-story-multi-tray-vid">VID</span>
                    )}
                    <button
                      type="button"
                      className="reka-story-multi-tray-rm"
                      onClick={() =>
                        setPickerQueue((prev) => prev.filter((item) => item.key !== q.key))
                      }
                      aria-label="Seçimi kaldır"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="reka-story-multi-next-btn"
                disabled={preparingMulti}
                onClick={() => void handleProceedMultiSelect()}
              >
                {preparingMulti ? (
                  <Loader2 size={16} className="spin" />
                ) : (
                  <>
                    <span>İleri</span>
                    <ChevronRight size={17} />
                  </>
                )}
              </button>
            </div>
          ) : (
            /* Alt Gönderi / Hikâye / Reks Geçiş Hapı */
            <div className="composer-mode-switcher" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="composer-mode-btn"
                onClick={() => navigate('/create')}
              >
                GÖNDERİ
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="composer-mode-btn composer-mode-btn--active"
              >
                HİKÂYE
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="composer-mode-btn"
                onClick={() => navigate('/create/reks')}
              >
                REKS
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="composer-mode-btn"
                onClick={() => navigate('/create/live')}
              >
                CANLI
              </button>
            </div>
          )}
        </div>
        </>
      ) : (
        /* =====================================================================
           TAM EKRAN HİKÂYE STÜDYOSU (Sağ dikey araç çubuğu + Zengin Metin + 30 Filtre)
           ===================================================================== */
        <div className="story-studio-root">
          <div
            ref={stageRef}
            className="story-studio-stage"
            onPointerMove={(e) => handleStagePointerMove(e.clientX, e.clientY)}
            onPointerUp={handleStagePointerEnd}
            onPointerCancel={handleStagePointerEnd}
            onClick={(e) => {
              if (eyedropperMode) {
                handleSampleColorFromStage(e.clientX, e.clientY);
                return;
              }
              setSelectedElId(null);
            }}
          >
            {/* Medya Katmanı */}
            {mediaType === 'video' ? (
              <video
                ref={storyPreviewVideoRef}
                src={mediaPreview}
                autoPlay
                loop
                muted={videoAudioMuted}
                playsInline
                className="story-studio-media"
                style={{ filter: activeFilter.cssFilter }}
              />
            ) : (
              <img
                src={mediaPreview}
                alt="Hikâye önizlemesi"
                draggable={false}
                className="story-studio-media"
                style={{
                  filter: activeFilter.cssFilter,
                  transform: `scale(${zoom}) translate(${panX * 0.4}%, ${panY * 0.4}%)`,
                  transformOrigin: 'center center',
                }}
              />
            )}

            {activeFilter.overlayTint && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: activeFilter.overlayTint,
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* Üst sol Geri butonu (Metin düzenleyici kapalıyken) */}
            {!textEditorOpen && (
              <button
                type="button"
                className="story-studio-circle-btn story-studio-back-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(-1);
                }}
                aria-label="Geri dön"
              >
                <ArrowLeft size={21} aria-hidden="true" />
              </button>
            )}

            {/* Müzik seçiliyse üstte ince rozet */}
            {musicLabel && !textEditorOpen && (
              <button
                type="button"
                className="story-studio-music-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  setToolSheet('music');
                }}
              >
                <Music2 size={13} aria-hidden="true" />
                <span>{musicLabel}</span>
              </button>
            )}

            {/* SAĞ DİKEY ARAÇ ÇUBUĞU (Aa · Çıkartma · Müzik · Filtreler · Genişlet) */}
            {!textEditorOpen && (
              <div
                className="story-studio-right-rail"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="story-studio-rail-btn"
                  onClick={openNewTextEditor}
                  aria-label="Metin ekle"
                  title="Metin ekle"
                >
                  <span style={{ fontWeight: 800, fontSize: '0.96rem', letterSpacing: '-0.03em' }}>
                    Aa
                  </span>
                </button>

                {mediaType === 'video' && (
                  <button
                    type="button"
                    className={`story-studio-rail-btn ${
                      !videoAudioMuted ? 'story-studio-rail-btn--active' : ''
                    }`}
                    onClick={() => setVideoAudioMuted((m) => !m)}
                    aria-label={videoAudioMuted ? 'Video sesini aç' : 'Video sesini kapat'}
                    title={videoAudioMuted ? 'Video sesini aç' : 'Video sesini kapat'}
                  >
                    {videoAudioMuted ? (
                      <VolumeX size={19} aria-hidden="true" />
                    ) : (
                      <Volume2 size={19} aria-hidden="true" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  className="story-studio-rail-btn"
                  onClick={() => {
                    setFilterTrayOpen(false);
                    setToolSheet('stickers');
                  }}
                  aria-label="Çıkartmalar"
                  title="Çıkartmalar"
                >
                  <SmilePlus size={20} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className={`story-studio-rail-btn ${
                    musicLabel ? 'story-studio-rail-btn--active' : ''
                  }`}
                  onClick={() => {
                    setFilterTrayOpen(false);
                    setToolSheet('music');
                  }}
                  aria-label="Müzik ekle"
                  title="Müzik"
                >
                  <Music2 size={20} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className={`story-studio-rail-btn ${
                    filterTrayOpen || filterName !== 'none'
                      ? 'story-studio-rail-btn--active'
                      : ''
                  }`}
                  onClick={() => {
                    setZoomBarOpen(false);
                    setFilterTrayOpen((prev) => !prev);
                  }}
                  aria-label="30 Filtre ve Efekt"
                  title="Filtreler"
                >
                  <Sparkles size={20} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="story-studio-rail-btn"
                  onClick={() => void handleOpenTemplateFromStudio()}
                  aria-label="Hikâye şablonları"
                  title="Şablonlar"
                >
                  <LayoutTemplate size={19} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="story-studio-rail-btn story-studio-rail-btn--compact"
                  onClick={() => setRailExpanded((prev) => !prev)}
                  aria-label={railExpanded ? 'Araçları daralt' : 'Daha fazla araç'}
                  title={railExpanded ? 'Daralt' : 'Diğer araçlar'}
                >
                  {railExpanded ? (
                    <ChevronUp size={18} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={18} aria-hidden="true" />
                  )}
                </button>

                {railExpanded && (
                  <>
                    {mediaType === 'image' && (
                      <button
                        type="button"
                        className={`story-studio-rail-btn ${
                          zoomBarOpen ? 'story-studio-rail-btn--active' : ''
                        }`}
                        onClick={() => {
                          setFilterTrayOpen(false);
                          setZoomBarOpen((prev) => !prev);
                        }}
                        aria-label="Yakınlaştır ve kırp"
                        title="Yakınlaştır"
                      >
                        <ZoomIn size={19} aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      className="story-studio-rail-btn"
                      onClick={() => void handleNativePickStory('photos')}
                      aria-label="Medyayı değiştir"
                      title="Medyayı değiştir"
                    >
                      <ImagePlus size={19} aria-hidden="true" />
                    </button>

                    {elements.length > 0 && (
                      <button
                        type="button"
                        className="story-studio-rail-btn"
                        onClick={() => {
                          if (selectedElId) {
                            setElements((prev) => prev.filter((x) => x.id !== selectedElId));
                            setSelectedElId(null);
                          } else {
                            setElements([]);
                          }
                        }}
                        aria-label="Seçili öğeyi sil"
                        title={selectedElId ? 'Seçili öğeyi sil' : 'Tüm öğeleri temizle'}
                      >
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Sürüklenebilir metin ve çıkartmalar (pürüzsüz dokunmatik sürükleme + ölçek + çöp kutusu) */}
            {!textEditorOpen &&
              elements.map((el) => {
                const isSelected = selectedElId === el.id;
                const isDraggingThis = draggingId === el.id;
                const scaleVal = el.scale ?? 1;

                return (
                  <div
                    key={el.id}
                    className={`story-element-chip ${
                      isDraggingThis ? 'story-element-chip--dragging' : ''
                    }`}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      transform: `translate(-50%, -50%) scale(${scaleVal})${
                        el.rotation ? ` rotate(${el.rotation}deg)` : ''
                      }`,
                      touchAction: 'none',
                      cursor: isDraggingThis ? 'grabbing' : 'grab',
                      outline: isSelected && !isDraggingThis ? '2px dashed #D9F1F7' : 'none',
                      outlineOffset: 4,
                      borderRadius: 12,
                      zIndex: isDraggingThis ? 30 : isSelected ? 20 : 10,
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (stageRef.current) {
                        const rect = stageRef.current.getBoundingClientRect();
                        const px = ((e.clientX - rect.left) / rect.width) * 100;
                        const py = ((e.clientY - rect.top) / rect.height) * 100;
                        dragOffsetRef.current = { dx: px - el.x, dy: py - el.y };
                      } else {
                        dragOffsetRef.current = { dx: 0, dy: 0 };
                      }
                      draggingElRef.current = el.id;
                      setDraggingId(el.id);
                      setSelectedElId(el.id);
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                    }}
                    onPointerMove={(e) => {
                      if (draggingElRef.current === el.id) {
                        e.stopPropagation();
                        handleStagePointerMove(e.clientX, e.clientY);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (draggingElRef.current === el.id) {
                        e.stopPropagation();
                        try {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        handleStagePointerEnd();
                      }
                    }}
                    onPointerCancel={handleStagePointerEnd}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedElId(el.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (el.type === 'text') openEditTextElement(el);
                    }}
                  >
                    <StoryStickerView element={el} interactive={false} />

                    {isSelected && !isDraggingThis && (
                      <div
                        className="reka-stk-selected-controls"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="slot-mini-btn"
                          style={{ borderRadius: '50%' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setElements((prev) =>
                              prev.map((item) =>
                                item.id === el.id
                                  ? {
                                      ...item,
                                      scale: Math.max(0.65, Number(((item.scale ?? 1) - 0.15).toFixed(2))),
                                    }
                                  : item
                              )
                            );
                          }}
                          aria-label="Küçült"
                        >
                          <Minus size={11} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="slot-mini-btn"
                          style={{ borderRadius: '50%' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setElements((prev) =>
                              prev.map((item) =>
                                item.id === el.id
                                  ? {
                                      ...item,
                                      scale: Math.min(1.85, Number(((item.scale ?? 1) + 0.15).toFixed(2))),
                                    }
                                  : item
                              )
                            );
                          }}
                          aria-label="Büyüt"
                        >
                          <Plus size={11} aria-hidden="true" />
                        </button>
                        {(el.type === 'photo' || el.type === 'cutout') && (
                          <button
                            type="button"
                            className="slot-mini-btn"
                            style={{ borderRadius: '50%' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              const order: Array<'rounded' | 'circle' | 'square' | 'heart' | 'star'> = [
                                'rounded',
                                'circle',
                                'square',
                                'heart',
                                'star',
                              ];
                              setElements((prev) =>
                                prev.map((item) => {
                                  if (item.id !== el.id) return item;
                                  const currIdx = order.indexOf(item.photoShape || 'rounded');
                                  return {
                                    ...item,
                                    photoShape: order[(currIdx + 1) % order.length],
                                  };
                                })
                              );
                            }}
                            aria-label="Şekli değiştir"
                            title="Şekli değiştir"
                          >
                            <Sparkles size={11} aria-hidden="true" />
                          </button>
                        )}
                        {el.type === 'text' && (
                          <button
                            type="button"
                            className="slot-mini-btn"
                            style={{ borderRadius: '50%' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditTextElement(el);
                            }}
                            aria-label="Metni düzenle"
                          >
                            <Pencil size={12} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="slot-mini-btn slot-mini-btn--danger"
                          style={{ borderRadius: '50%' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setElements((prev) => prev.filter((item) => item.id !== el.id));
                            setSelectedElId(null);
                          }}
                          aria-label="Öğeyi sil"
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Sürüklerken alt çöp kutusu bırakma alanı (Instagram tarzı) */}
            {draggingId && !textEditorOpen && (
              <div
                className={`reka-stk-trash-zone ${
                  overTrashZone ? 'reka-stk-trash-zone--active' : ''
                }`}
                aria-hidden="true"
              >
                <Trash2 size={22} />
              </div>
            )}

            {/* Yakınlaştırma & Konum Çubuğu */}
            {zoomBarOpen && mediaType === 'image' && !textEditorOpen && (
              <div
                className="story-studio-zoom-bar"
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                  <span>Yakınlaştırma ({Math.round(zoom * 100)}%)</span>
                  <button
                    type="button"
                    className="story-text-done-btn"
                    style={{ fontSize: '0.78rem', padding: '2px 8px' }}
                    onClick={() => setZoomBarOpen(false)}
                  >
                    Bitti
                  </button>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#D9F1F7' }}
                />
                {zoom > 1 && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <label style={{ fontSize: '0.72rem' }}>
                      Yatay
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={panX}
                        onChange={(e) => setPanX(Number(e.target.value))}
                        style={{ width: '100%', accentColor: '#D9F1F7' }}
                      />
                    </label>
                    <label style={{ fontSize: '0.72rem' }}>
                      Dikey
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={panY}
                        onChange={(e) => setPanY(Number(e.target.value))}
                        style={{ width: '100%', accentColor: '#D9F1F7' }}
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* 30 FİLTRE DAİRESEL KARUSELİ (Görsel 4) */}
            {filterTrayOpen && !textEditorOpen && (
              <div
                className="story-filter-overlay"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="story-filter-circles" role="listbox" aria-label="30 Hikâye Filtresi">
                  {availableMediaFilters.map((f) => {
                    const isActive = filterName === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        className={`story-filter-circle ${
                          isActive ? 'story-filter-circle--active' : ''
                        }`}
                        onClick={() => setFilterName(f.id)}
                        title={f.label}
                      >
                        {f.id === 'none' ? (
                          <span className="story-filter-none-icon">
                            <Ban size={22} aria-hidden="true" />
                          </span>
                        ) : mediaType === 'image' ? (
                          <>
                            <img
                              src={mediaPreview}
                              alt={f.label}
                              style={{ filter: f.cssFilter }}
                            />
                            {f.overlayTint && (
                              <span
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  backgroundColor: f.overlayTint,
                                }}
                              />
                            )}
                          </>
                        ) : (
                          <span
                            style={{
                              width: '100%',
                              height: '100%',
                              display: 'block',
                              background: f.swatchGradient,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="story-filter-name-pill">
                  <button
                    type="button"
                    className="story-filter-pill-icon"
                    onClick={() => toggleSaveFilter(filterName)}
                    aria-label={isCurrentFilterSaved ? 'Filtre kaydını kaldır' : 'Filtreyi kaydet'}
                  >
                    <Bookmark
                      size={17}
                      fill={isCurrentFilterSaved ? '#F4F8FA' : 'none'}
                      aria-hidden="true"
                    />
                  </button>
                  <span className="story-filter-pill-title">{activeFilter.label}</span>
                  <button
                    type="button"
                    className="story-filter-pill-icon"
                    onClick={() => setFilterTrayOpen(false)}
                    aria-label="Filtre panelini kapat"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* ZENGİN METİN DÜZENLEYİCİ KATMANI (Görsel 1 & 2) */}
            {textEditorOpen && (
              <div
                className="story-text-editor-overlay"
                onClick={(e) => {
                  if (eyedropperMode) {
                    handleSampleColorFromStage(e.clientX, e.clientY);
                    return;
                  }
                  e.stopPropagation();
                }}
              >
                {/* Üst çubuk: Damlalık bilgisi + Bitti */}
                <div className="story-text-editor-top">
                  {eyedropperMode ? (
                    <span className="story-eyedropper-hint">
                      Renk seçmek için fotoğrafa dokun
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    className="story-text-done-btn"
                    onClick={commitTextEditor}
                  >
                    Bitti
                  </button>
                </div>

                {/* Sol dikey boyut kaydırıcısı */}
                <div
                  className="story-size-slider-wrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="range"
                    min={14}
                    max={52}
                    step={1}
                    value={draftFontSizePx}
                    onChange={(e) => setDraftFontSizePx(Number(e.target.value))}
                    className="story-size-slider"
                    aria-label="Yazı boyutu"
                  />
                </div>

                {/* Canlı metin giriş alanı */}
                <div className="story-text-input-stage">
                  <textarea
                    ref={textAreaRef}
                    rows={3}
                    className={`story-live-textarea ${getStoryAnimationClass(draftAnimation)}`}
                    placeholder="Bir şeyler yaz..."
                    value={draftText}
                    onChange={(e) => {
                      setDraftText(e.target.value);
                      setDraftTextCaret(e.target.selectionStart);
                    }}
                    onSelect={(e) => setDraftTextCaret(e.currentTarget.selectionStart)}
                    style={buildStoryTextStyle({
                      fontFamily: draftFontFamily,
                      fontSizePx: draftFontSizePx,
                      color: draftColor,
                      align: draftAlign,
                      textEffect: draftEffect,
                      bgStyle: draftBgStyle,
                    })}
                  />
                </div>

                {/* Alt kontroller: Bağlamsal şerit + 6 İkonlu Araç Çubuğu + @Bahset / Konum */}
                <div
                  className="story-text-editor-bottom"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Canlı @bahset önerileri */}
                  <MentionSuggestionsBar
                    value={draftText}
                    caretPos={draftTextCaret}
                    variant="dark"
                    forceOpen={forceMentionBar}
                    onSelect={(nextVal, nextPos) => {
                      setDraftText(nextVal);
                      setDraftTextCaret(nextPos);
                      setForceMentionBar(false);
                      setTimeout(() => {
                        textAreaRef.current?.focus();
                        textAreaRef.current?.setSelectionRange(nextPos, nextPos);
                      }, 20);
                    }}
                  />

                  {/* Sekmeye göre açılan stil şeridi */}
                  {textTab === 'font' && (
                    <div className="story-substrip" aria-label="Yazı stilleri">
                      {availableStoryFonts.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`story-font-pill ${
                            draftFontFamily === f.id ? 'story-font-pill--active' : ''
                          }`}
                          style={{
                            fontFamily: f.fontFamily,
                            fontWeight: f.fontWeight,
                            fontStyle: f.fontStyle || 'normal',
                            letterSpacing: f.letterSpacing,
                            textTransform: f.textTransform,
                            textShadow: f.defaultTextShadow,
                          }}
                          onClick={() => setDraftFontFamily(f.id)}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {textTab === 'color' && (
                    <div className="story-substrip" aria-label="Yazı renkleri">
                      <button
                        type="button"
                        className={`story-color-tool-btn ${
                          eyedropperMode ? 'story-color-tool-btn--active' : ''
                        }`}
                        onClick={() => setEyedropperMode((p) => !p)}
                        aria-label="Görselden renk seç (Damlalık)"
                        title="Görselden renk al"
                      >
                        <Pipette size={16} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        className="story-color-tool-btn"
                        onClick={() => colorInputRef.current?.click()}
                        aria-label="Özel renk seç"
                        title="Özel renk paleti"
                        style={{
                          background:
                            'conic-gradient(#ff5e6c, #ffd166, #4cd4a9, #4ea8de, #b388eb, #ff5e6c)',
                        }}
                      />
                      <input
                        ref={colorInputRef}
                        type="color"
                        value={draftColor}
                        onChange={(e) => setDraftColor(e.target.value)}
                        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
                      />

                      {availableStoryColors.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          className={`story-color-swatch ${
                            draftColor.toLowerCase() === c.value.toLowerCase()
                              ? 'story-color-swatch--active'
                              : ''
                          }`}
                          style={{ backgroundColor: c.value }}
                          onClick={() => setDraftColor(c.value)}
                          aria-label={c.label}
                          title={c.label}
                        />
                      ))}
                    </div>
                  )}

                  {textTab === 'animation' && (
                    <div className="story-substrip" aria-label="Yazı animasyonları">
                      {STORY_TEXT_ANIMATIONS.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className={`story-font-pill ${
                            draftAnimation === a.id ? 'story-font-pill--active' : ''
                          }`}
                          onClick={() => setDraftAnimation(a.id)}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {textTab === 'effect' && (
                    <div className="story-substrip" aria-label="Yazı efektleri">
                      {availableStoryEffects.map((ef) => (
                        <button
                          key={ef.id}
                          type="button"
                          className={`story-font-pill ${
                            draftEffect === ef.id ? 'story-font-pill--active' : ''
                          }`}
                          onClick={() => setDraftEffect(ef.id)}
                        >
                          {ef.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 6 İkonlu Ana Metin Araç Çubuğu: Aa · Renk · //A (Animasyon) · Efekt A · Hizalama · [A] Arka Plan */}
                  <div className="story-text-main-bar">
                    <button
                      type="button"
                      className={`story-text-bar-btn ${
                        textTab === 'font' ? 'story-text-bar-btn--active' : ''
                      }`}
                      onClick={() => setTextTab('font')}
                      aria-label="Yazı stili"
                      title="Yazı stili"
                    >
                      <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>Aa</span>
                    </button>

                    <button
                      type="button"
                      className={`story-text-bar-btn ${
                        textTab === 'color' ? 'story-text-bar-btn--active' : ''
                      }`}
                      onClick={() => setTextTab('color')}
                      aria-label="Yazı rengi"
                      title="Yazı rengi"
                    >
                      <span className="story-rainbow-dot" />
                    </button>

                    <button
                      type="button"
                      className={`story-text-bar-btn ${
                        textTab === 'animation' || draftAnimation !== 'none'
                          ? 'story-text-bar-btn--active'
                          : ''
                      }`}
                      onClick={() => setTextTab('animation')}
                      aria-label="Yazı animasyonu"
                      title="Yazı animasyonu"
                    >
                      <span style={{ fontWeight: 700, fontSize: '0.9rem', letterSpacing: '-0.05em' }}>
                        //A
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`story-text-bar-btn ${
                        textTab === 'effect' || draftEffect !== 'none'
                          ? 'story-text-bar-btn--active'
                          : ''
                      }`}
                      onClick={() => setTextTab('effect')}
                      aria-label="Yazı efektleri"
                      title="Yazı efektleri"
                    >
                      <span className="story-dotted-a-icon">A</span>
                    </button>

                    <button
                      type="button"
                      className="story-text-bar-btn"
                      onClick={() => {
                        const idx = ALIGN_CYCLE.indexOf(draftAlign);
                        setDraftAlign(ALIGN_CYCLE[(idx + 1) % ALIGN_CYCLE.length]);
                      }}
                      aria-label="Metin hizalama"
                      title={`Hizalama: ${draftAlign}`}
                    >
                      {draftAlign === 'left' ? (
                        <AlignLeft size={18} aria-hidden="true" />
                      ) : draftAlign === 'right' ? (
                        <AlignRight size={18} aria-hidden="true" />
                      ) : (
                        <AlignCenter size={18} aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      className={`story-text-bar-btn ${
                        draftBgStyle !== 'none' ? 'story-text-bar-btn--active' : ''
                      }`}
                      onClick={() => {
                        const idx = BG_STYLE_CYCLE.indexOf(draftBgStyle);
                        setDraftBgStyle(BG_STYLE_CYCLE[(idx + 1) % BG_STYLE_CYCLE.length]);
                      }}
                      aria-label="Metin arka plan vurgusu"
                      title="Arka plan vurgusu"
                    >
                      <span className="story-boxed-a-icon">A</span>
                    </button>
                  </div>

                  {/* Alt hızlı ekleme satırı: @ Bahset | Konum */}
                  <div className="story-text-quick-row">
                    <button
                      type="button"
                      className="story-text-quick-btn"
                      onClick={() => {
                        setForceMentionBar((p) => !p);
                        if (!draftText.endsWith('@')) {
                          const sep = draftText && !/\s$/.test(draftText) ? ' ' : '';
                          const next = `${draftText}${sep}@`;
                          setDraftText(next);
                          setDraftTextCaret(next.length);
                        }
                        textAreaRef.current?.focus();
                      }}
                    >
                      <AtSign size={15} aria-hidden="true" />
                      <span>Bahset</span>
                    </button>
                    <button
                      type="button"
                      className="story-text-quick-btn"
                      onClick={() => {
                        commitTextEditor();
                        setStickerText('');
                        setToolSheet('location');
                      }}
                    >
                      <MapPin size={15} aria-hidden="true" />
                      <span>Konum</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Hata ve yükleme çubuğu */}
          {error && (
            <div style={{ padding: '6px 12px 0' }}>
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          {publishing && (
            <div style={{ padding: '6px 14px 0' }}>
              {publishStatusText && (
                <div
                  style={{
                    fontSize: '0.74rem',
                    color: '#D9F1F7',
                    marginBottom: 4,
                    textAlign: 'center',
                    fontWeight: 600,
                  }}
                >
                  {publishStatusText}
                </div>
              )}
              <div className="upload-progress-bar">
                <div className="upload-progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {/* Alt Açıklama ve Paylaşım Çubuğu (Görsel 3: Bir açıklama ekle... + Hikâyen | Yakın Ark... | >) */}
          {!textEditorOpen && !filterTrayOpen && (
            <div className="story-studio-footer">
              {studioSlides.length > 1 && (
                <div className="reka-studio-slide-strip" aria-label="Çoklu hikâye slaytları">
                  {studioSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      className={`reka-studio-slide-thumb ${
                        idx === activeSlideIdx ? 'reka-studio-slide-thumb--active' : ''
                      }`}
                      onClick={() => switchStudioSlide(idx)}
                      aria-label={`Slayt ${idx + 1}`}
                    >
                      <img
                        src={
                          slide.mediaType === 'video'
                            ? slide.posterUrl || slide.previewUrl
                            : slide.previewUrl
                        }
                        alt=""
                      />
                      <span>{idx + 1}</span>
                    </button>
                  ))}
                </div>
              )}

              <MentionSuggestionsBar
                value={storyCaption}
                caretPos={storyCaptionCaret}
                variant="dark"
                onSelect={(nextVal, nextPos) => {
                  setStoryCaption(nextVal);
                  setStoryCaptionCaret(nextPos);
                }}
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
                <input
                  type="text"
                  className="story-studio-caption-input"
                  style={{ flex: 1, minWidth: 0, ...buildInlineCreatorTextCss(storyCaptionTextStyle) }}
                  placeholder="Bir açıklama ekle... (@kullaniciadi ile bahset)"
                  value={storyCaption}
                  onChange={(e) => {
                    setStoryCaption(e.target.value);
                    setStoryCaptionCaret(e.target.selectionStart);
                  }}
                  onSelect={(e) => setStoryCaptionCaret(e.currentTarget.selectionStart)}
                  disabled={publishing}
                />
                <CreatorTextStyleTrigger
                  compact
                  enabled={creatorStudioUnlocked}
                  styleValue={storyCaptionTextStyle}
                  onChange={setStoryCaptionTextStyle}
                  sampleText={storyCaption}
                  title="Hikâye Açıklaması Yazı Stili, Renk & Efekt"
                />
              </div>

              <div className="story-studio-publish-row">
                <button
                  type="button"
                  className="story-publish-pill"
                  onClick={() => void handlePublishStory('everyone')}
                  disabled={publishing}
                >
                  <RekaAvatar
                    src={ownAvatarUrl}
                    displayName={profile?.display_name}
                    username={profile?.username}
                    size={24}
                  />
                  <span>
                    {studioSlides.length > 1
                      ? `Hikâyen (${studioSlides.length})`
                      : 'Hikâyen'}
                  </span>
                </button>

                <button
                  type="button"
                  className="story-publish-pill"
                  onClick={() => void handlePublishStory('close_friends')}
                  disabled={publishing}
                >
                  <span className="story-cf-star">
                    <Star size={13} fill="#F4F8FA" color="#F4F8FA" aria-hidden="true" />
                  </span>
                  <span>Yakın Ark...</span>
                </button>

                <button
                  type="button"
                  className="story-publish-send-btn"
                  onClick={() => void handlePublishStory('everyone')}
                  disabled={publishing}
                  aria-label="Hikâyeyi paylaş"
                >
                  {publishing ? (
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                  ) : (
                    <ChevronRight size={22} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Instagram Tarzı Çıkartmalar Çekmecesi & Tam Ekran Düzenleyiciler (Konum hariç) */}
      <StoryStickerDrawer
        open={toolSheet === 'stickers'}
        onClose={() => setToolSheet(null)}
        onAddElement={(el) => addElement(el)}
        onOpenMusic={() => setToolSheet('music')}
        userAvatarUrl={ownAvatarUrl}
        username={profile?.username}
      />

      {/* Evrensel Müzik Seçici (Referans Görsel 1) */}
      <UniversalMusicPickerSheet
        open={toolSheet === 'music'}
        onClose={() => setToolSheet(null)}
        selectedTrack={selectedMusicTrack}
        onSelectTrack={handleSelectMusicTrack}
        onRemoveTrack={() => {
          setSelectedMusicTrack(null);
          setMusicLabel('');
          setElements((prev) => prev.filter((e) => e.type !== 'music'));
        }}
      />

      {/* Konum çıkartması */}
      <BottomSheet
        open={toolSheet === 'location'}
        onClose={() => setToolSheet(null)}
        title="Konum çıkartması"
      >
        <TextField
          label="Konum"
          placeholder="Örn. Moda Sahili, İstanbul"
          value={stickerText}
          onChange={(e) => setStickerText(e.target.value)}
        />
        <Button
          variant="primary"
          disabled={!stickerText.trim()}
          onClick={() => {
            addElement({
              type: 'location',
              x: 50,
              y: 35,
              text: stickerText.trim(),
            });
            setToolSheet(null);
          }}
        >
          Konumu ekle
        </Button>
      </BottomSheet>

      {/* Anket çıkartması */}
      <BottomSheet
        open={toolSheet === 'poll'}
        onClose={() => setToolSheet(null)}
        title="Anket çıkartması"
      >
        <TextField
          label="Soru"
          placeholder="Örn. Hangisi daha iyi?"
          value={stickerText}
          onChange={(e) => setStickerText(e.target.value)}
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <TextField
            label="Seçenek 1"
            value={draftPollA}
            onChange={(e) => setDraftPollA(e.target.value)}
          />
          <TextField
            label="Seçenek 2"
            value={draftPollB}
            onChange={(e) => setDraftPollB(e.target.value)}
          />
        </div>
        <Button
          variant="primary"
          disabled={!stickerText.trim()}
          onClick={() => {
            addElement({
              type: 'poll',
              x: 50,
              y: 62,
              text: stickerText.trim(),
              pollOptionA: draftPollA.trim() || 'Evet',
              pollOptionB: draftPollB.trim() || 'Hayır',
            });
            setToolSheet(null);
          }}
        >
          Anketi ekle
        </Button>
      </BottomSheet>

      {/* Kullanıcıdan bahsetme çıkartması (canlı kullanıcı aramalı) */}
      <BottomSheet
        open={toolSheet === 'mention'}
        onClose={() => setToolSheet(null)}
        title="Kullanıcıdan bahset"
      >
        <TextField
          label="Kullanıcı adı"
          prefix="@"
          placeholder="kullaniciadi ara..."
          value={stickerText}
          onChange={(e) => setStickerText(e.target.value.replace(/^@/, ''))}
        />

        {mentionResults.length > 0 && (
          <div className="sheet-menu-list" style={{ maxHeight: 210, overflowY: 'auto' }}>
            {mentionResults.map((p) => (
              <button
                key={p.id}
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  addElement({
                    type: 'mention',
                    x: 50,
                    y: 42,
                    text: `@${p.username}`,
                  });
                  setToolSheet(null);
                }}
              >
                <RekaAvatar
                  src={p.resolvedAvatarUrl}
                  displayName={p.display_name}
                  username={p.username}
                  size={30}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>@{p.username}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--mecnun-smoke-blue-gray)' }}>
                    {p.display_name}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        <Button
          variant="primary"
          disabled={!stickerText.trim()}
          onClick={() => {
            addElement({
              type: 'mention',
              x: 50,
              y: 42,
              text: `@${stickerText.trim().replace(/^@/, '')}`,
            });
            setToolSheet(null);
          }}
        >
          Bahsetmeyi ekle
        </Button>
      </BottomSheet>
    </MainLayout>
  );
}
