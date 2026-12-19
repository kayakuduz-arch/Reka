import { Capacitor } from '@capacitor/core';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  AtSign,
  Ban,
  BarChart2,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ImagePlus,
  MapPin,
  Maximize2,
  MessageCircleQuestion,
  MessageSquareOff,
  Music2,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  RefreshCw,
  Sliders,
  SmilePlus,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useHorizontalSwipeNav } from '../hooks/useHorizontalSwipeNav';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/social/BottomSheet';
import { InlineDeviceGalleryGrid } from '../components/social/InlineDeviceGalleryGrid';
import { MainLayout } from '../components/social/MainLayout';
import { MentionSuggestionsBar } from '../components/social/MentionSuggestionsBar';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { TextField } from '../components/TextField';
import {
  createPostWithMedia,
  fetchProfileConnections,
  searchProfiles,
  searchProfilesForMention,
} from '../services/socialService';
import {
  extractMentionedUsernames,
  notifyMentionedUsersInDm,
} from '../services/messagingService';
import type {
  AspectRatioOption,
  FollowConnectionUser,
  MediaType,
  PostExtras,
  PostFilterName,
  PostOverlayItem,
  ProfileSummary,
  StoryFontFamily,
  StoryTextAnimation,
  StoryTextBgStyle,
  StoryTextEffect,
} from '../types/social';
import {
  pickMultipleImagesNative,
  pickSingleImageNative,
} from '../utils/nativeMediaPicker';
import {
  loadDeviceGalleryFile,
  type DeviceGalleryItem,
} from '../utils/nativeGallery';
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
import {
  bakeEditedPostImageToBlob,
  buildCombinedCssFilter,
  MAX_POST_MEDIA,
  type PostImageAdjustments,
} from '../utils/socialUtils';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import { notifyAudioStarted, registerAudioPlayer } from '../services/messagingRealtime';
import { encodeMusicLabel } from '../utils/musicCodec';
import type { NoteMusicTrack } from '../types/messaging';

type ComposerStage = 1 | 2 | 3;
type TextEditorTab = 'font' | 'color' | 'animation' | 'effect';
const SAVED_FILTERS_STORAGE_KEY = 'reka_saved_story_filters_v1';
const BG_STYLE_CYCLE: StoryTextBgStyle[] = ['none', 'solid', 'translucent', 'inverted'];
const ALIGN_CYCLE: Array<'left' | 'center' | 'right'> = ['center', 'left', 'right'];
const QUICK_EMOJIS = ['✨', '❄️', '🤍', '🔥', '💫', '🌙', '🎵', '📸', '🫶', '🦋', '☕', '🌿'];

interface DraftMediaItem {
  id: string;
  nativeKey?: string;
  file: File | Blob;
  previewUrl: string;
  mediaType: MediaType;
  aspectRatio: AspectRatioOption;
  zoom: number;
  offsetX: number;
  offsetY: number;
  filterName: PostFilterName;
  adjustments: PostImageAdjustments;
  overlays: PostOverlayItem[];
}

const DEFAULT_ADJUSTMENTS: PostImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  warmth: 0,
};

export function CreatePostScreen() {
  const { user, profile } = useAuth();
  const creatorStudioUnlocked = hasCreatorFeatures(profile);
  const availableMediaFilters = getMediaFiltersForUser(creatorStudioUnlocked);
  const availableStoryFonts = getStoryFontsForUser(creatorStudioUnlocked);
  const availableStoryColors = getStoryColorsForUser(creatorStudioUnlocked);
  const availableStoryEffects = getStoryTextEffectsForUser(creatorStudioUnlocked);
  const navigate = useNavigate();

  const [stage, setStage] = useState<ComposerStage>(1);
  const [mediaItems, setMediaItems] = useState<DraftMediaItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [busyNativeKey, setBusyNativeKey] = useState<string | null>(null);

  // Aşama 2 — Hikâye Stüdyosu tarzı araçlar
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [railExpanded, setRailExpanded] = useState(false);
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [adjustBarOpen, setAdjustBarOpen] = useState(false);
  const [ratioBarOpen, setRatioBarOpen] = useState(false);
  const [savedFilters, setSavedFilters] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_FILTERS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Zengin Metin Düzenleyici (Hikâye ile birebir)
  const [textEditorOpen, setTextEditorOpen] = useState(false);
  const [editingOverlayId, setEditingOverlayId] = useState<string | null>(null);
  const [textTab, setTextTab] = useState<TextEditorTab>('font');
  const [draftOverlayText, setDraftOverlayText] = useState('');
  const [draftOverlayCaret, setDraftOverlayCaret] = useState<number | null>(null);
  const [draftFontFamily, setDraftFontFamily] = useState<StoryFontFamily>('classic');
  const [draftFontSizePx, setDraftFontSizePx] = useState<number>(24);
  const [draftOverlayColor, setDraftOverlayColor] = useState('#F4F8FA');
  const [draftAlign, setDraftAlign] = useState<'left' | 'center' | 'right'>('center');
  const [draftEffect, setDraftEffect] = useState<StoryTextEffect>('none');
  const [draftAnimation, setDraftAnimation] = useState<StoryTextAnimation>('none');
  const [draftBgStyle, setDraftBgStyle] = useState<StoryTextBgStyle>('none');
  const [forceMentionBar, setForceMentionBar] = useState(false);
  const [eyedropperMode, setEyedropperMode] = useState(false);

  // Çıkartma / Müzik yardımcı durumları
  const [stickerText, setStickerText] = useState('');
  const [stickerPollA, setStickerPollA] = useState('Evet');
  const [stickerPollB, setStickerPollB] = useState('Hayır');
  const [mentionStickerResults, setMentionStickerResults] = useState<ProfileSummary[]>([]);

  // Aşama 3 bilgileri
  const [caption, setCaption] = useState('');
  const [captionTextStyle, setCaptionTextStyle] = useState<CreatorInlineTextStyle>({});
  const [captionCaret, setCaptionCaret] = useState<number | null>(null);
  const [musicLabel, setMusicLabel] = useState('');
  const [selectedMusicTrack, setSelectedMusicTrack] = useState<NoteMusicTrack | null>(null);
  const [stage2MusicMuted, setStage2MusicMuted] = useState(false);
  const stage2AudioRef = useRef<HTMLAudioElement | null>(null);
  const stage2AudioId = useId();
  const [location, setLocation] = useState('');
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);

  // Anket / İstem (Aşama 3 hızlı butonlar)
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionA, setPollOptionA] = useState('Evet');
  const [pollOptionB, setPollOptionB] = useState('Hayır');
  const [promptText, setPromptText] = useState('');

  // Ortak Paylaşım (Katkıda Bulunanlar) & Kişi Etiketleme
  const [followingList, setFollowingList] = useState<FollowConnectionUser[]>([]);
  const [invitedCollaborators, setInvitedCollaborators] = useState<ProfileSummary[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<ProfileSummary[]>([]);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [tagSearchResults, setTagSearchResults] = useState<ProfileSummary[]>([]);
  const [collabSearchQuery, setCollabSearchQuery] = useState('');

  // Alt sayfalar
  const [openSheet, setOpenSheet] = useState<
    | null
    | 'music'
    | 'collab'
    | 'tags'
    | 'location'
    | 'poll'
    | 'prompt'
    | 'stickers'
    | 'sticker_location'
    | 'sticker_poll'
    | 'sticker_mention'
  >(null);

  // Yükleme
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLabel, setUploadLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const overlayFileRef = useRef<HTMLInputElement | null>(null);
  const editorStageRef = useRef<HTMLDivElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);
  const draggingOverlayRef = useRef<string | null>(null);
  const thumbStripRef = useRef<HTMLDivElement | null>(null);
  const stage3StripRef = useRef<HTMLDivElement | null>(null);
  const thumbDragRef = useRef<{
    itemId: string;
    pointerId: number;
    startX: number;
    lastX: number;
    hasDragged: boolean;
    strip: 'stage2' | 'stage3';
  } | null>(null);
  const suppressThumbClickRef = useRef(false);
  const [draggingThumbId, setDraggingThumbId] = useState<string | null>(null);
  const [dragThumbOffsetX, setDragThumbOffsetX] = useState(0);

  const activeItem = mediaItems[activeIndex] || null;

  // Takip edilenleri ortak paylaşım seçici için yükle
  useEffect(() => {
    if (!user || openSheet !== 'collab') return;
    void fetchProfileConnections(user.id, 'following', user.id)
      .then((list) => setFollowingList(list))
      .catch(() => setFollowingList([]));
  }, [user, openSheet]);

  // Kişi etiketleme araması
  useEffect(() => {
    if (!user || openSheet !== 'tags') return;
    const t = setTimeout(() => {
      void searchProfiles(tagSearchQuery, user.id)
        .then((res) => setTagSearchResults(res))
        .catch(() => setTagSearchResults([]));
    }, 220);
    return () => clearTimeout(t);
  }, [user, openSheet, tagSearchQuery]);

  // Çıkartma @bahset araması
  useEffect(() => {
    if (openSheet !== 'sticker_mention') return;
    let active = true;
    const t = setTimeout(() => {
      void searchProfilesForMention(stickerText, 12).then((list) => {
        if (active) setMentionStickerResults(list);
      });
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [openSheet, stickerText]);

  const toggleSaveFilter = (id: PostFilterName) => {
    setSavedFilters((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(SAVED_FILTERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // yoksay
      }
      return next;
    });
  };

  const addOverlay = (ov: Omit<PostOverlayItem, 'id'>) => {
    const id = `ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateActiveItem((it) => ({ ...it, overlays: [...it.overlays, { ...ov, id }] }));
    setSelectedOverlayId(id);
  };

  const openNewTextEditor = () => {
    setEditingOverlayId(null);
    setDraftOverlayText('');
    setDraftOverlayCaret(0);
    setDraftFontFamily('classic');
    setDraftFontSizePx(24);
    setDraftOverlayColor('#F4F8FA');
    setDraftAlign('center');
    setDraftEffect('none');
    setDraftAnimation('none');
    setDraftBgStyle('none');
    setTextTab('font');
    setForceMentionBar(false);
    setEyedropperMode(false);
    setFilterTrayOpen(false);
    setAdjustBarOpen(false);
    setRatioBarOpen(false);
    setTextEditorOpen(true);
    setTimeout(() => textAreaRef.current?.focus(), 60);
  };

  const openEditTextOverlay = (ov: PostOverlayItem) => {
    setEditingOverlayId(ov.id);
    setDraftOverlayText(ov.text || '');
    setDraftOverlayCaret((ov.text || '').length);
    setDraftFontFamily(ov.fontFamily || 'classic');
    setDraftFontSizePx(
      ov.fontSizePx || (ov.fontSize === 'lg' ? 30 : ov.fontSize === 'sm' ? 16 : 24)
    );
    setDraftOverlayColor(ov.color || '#F4F8FA');
    setDraftAlign(ov.align || 'center');
    setDraftEffect(ov.textEffect || 'none');
    setDraftAnimation(ov.textAnimation || 'none');
    setDraftBgStyle(ov.bgStyle || 'none');
    setTextTab('font');
    setForceMentionBar(false);
    setEyedropperMode(false);
    setFilterTrayOpen(false);
    setAdjustBarOpen(false);
    setRatioBarOpen(false);
    setTextEditorOpen(true);
    setTimeout(() => textAreaRef.current?.focus(), 60);
  };

  const commitTextEditor = () => {
    const clean = draftOverlayText.trim();
    if (clean) {
      if (editingOverlayId) {
        updateActiveItem((it) => ({
          ...it,
          overlays: it.overlays.map((ov) =>
            ov.id === editingOverlayId
              ? {
                  ...ov,
                  text: clean,
                  fontFamily: draftFontFamily,
                  fontSizePx: draftFontSizePx,
                  color: draftOverlayColor,
                  align: draftAlign,
                  textEffect: draftEffect,
                  textAnimation: draftAnimation,
                  bgStyle: draftBgStyle,
                }
              : ov
          ),
        }));
      } else {
        addOverlay({
          kind: 'text',
          x: 50,
          y: 48,
          text: clean,
          fontFamily: draftFontFamily,
          fontSizePx: draftFontSizePx,
          color: draftOverlayColor,
          align: draftAlign,
          textEffect: draftEffect,
          textAnimation: draftAnimation,
          bgStyle: draftBgStyle,
        });
      }
    } else if (editingOverlayId) {
      updateActiveItem((it) => ({
        ...it,
        overlays: it.overlays.filter((ov) => ov.id !== editingOverlayId),
      }));
    }
    setTextEditorOpen(false);
    setEditingOverlayId(null);
    setEyedropperMode(false);
    setForceMentionBar(false);
  };

  const handleSampleColorFromPostStage = (clientX: number, clientY: number) => {
    if (
      !eyedropperMode ||
      !activeItem ||
      activeItem.mediaType !== 'image' ||
      !editorStageRef.current
    ) {
      return;
    }
    const rect = editorStageRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 160;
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
        setDraftOverlayColor(hex);
      } catch {
        // yoksay
      } finally {
        setEyedropperMode(false);
      }
    };
    img.onerror = () => setEyedropperMode(false);
    img.src = activeItem.previewUrl;
  };

  const handleAddTimeSticker = () => {
    const nowStr = new Intl.DateTimeFormat('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
    addOverlay({
      kind: 'time',
      x: 50,
      y: 26,
      text: nowStr,
    });
    setOpenSheet(null);
  };

  // Aşama 2'de eklenen şarkıyı canlı olarak çal (Aşama 2'den çıkınca veya müzik seçici açılınca duraklat)
  useEffect(() => {
    const previewUrl = selectedMusicTrack?.previewUrl;
    if (stage !== 2 || !previewUrl || stage2MusicMuted || openSheet === 'music') {
      stage2AudioRef.current?.pause();
      return;
    }
    notifyAudioStarted(stage2AudioId);
    if (!stage2AudioRef.current) {
      stage2AudioRef.current = new Audio();
      stage2AudioRef.current.loop = true;
    }
    if (stage2AudioRef.current.src !== previewUrl) {
      stage2AudioRef.current.src = previewUrl;
    }
    void stage2AudioRef.current.play().catch(() => {});
  }, [stage, selectedMusicTrack?.previewUrl, stage2MusicMuted, openSheet, stage2AudioId]);

  useEffect(() => {
    const unregister = registerAudioPlayer(stage2AudioId, () => {
      stage2AudioRef.current?.pause();
    });
    return () => {
      unregister();
      if (stage2AudioRef.current) {
        stage2AudioRef.current.pause();
        stage2AudioRef.current.src = '';
      }
    };
  }, [stage2AudioId]);

  const handleSelectPostMusicTrack = (track: NoteMusicTrack, addSticker = false) => {
    const label = track.title ? `${track.artist} · ${track.title}` : track.artist;
    setSelectedMusicTrack(track);
    setMusicLabel(label);
    setStage2MusicMuted(false);
    if (addSticker && activeItem?.mediaType === 'image') {
      updateActiveItem((it) => ({
        ...it,
        overlays: [
          ...it.overlays.filter((ov) => ov.kind !== 'music'),
          {
            id: `music-${Date.now()}`,
            kind: 'music',
            x: 50,
            y: 78,
            text: label,
          },
        ],
      }));
    }
    setOpenSheet(null);
  };

  const makeDraftItem = (
    file: File | Blob,
    previewUrl: string,
    mediaType: MediaType,
    nativeKey?: string
  ): DraftMediaItem => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    nativeKey,
    file,
    previewUrl,
    mediaType,
    aspectRatio: '1:1',
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    filterName: 'none',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    overlays: [],
  });

  const handleToggleNativeGalleryItem = async (item: DeviceGalleryItem) => {
    const key = `${item.mediaType}:${item.id}`;
    setError(null);
    const existingIdx = mediaItems.findIndex((m) => m.nativeKey === key);
    if (existingIdx >= 0) {
      removeMediaAt(existingIdx);
      return;
    }
    if (mediaItems.length >= MAX_POST_MEDIA) {
      setError(`Bir gönderiye en fazla ${MAX_POST_MEDIA} görsel/video ekleyebilirsin.`);
      return;
    }
    if (busyNativeKey) return;
    setBusyNativeKey(key);
    try {
      const loaded = await loadDeviceGalleryFile({
        id: item.id,
        mediaType: item.mediaType,
      });
      setMediaItems((prev) => {
        if (prev.length >= MAX_POST_MEDIA) return prev;
        if (prev.some((m) => m.nativeKey === key)) return prev;
        const merged = [
          ...prev,
          makeDraftItem(loaded.file, loaded.previewUrl, item.mediaType, key),
        ];
        setActiveIndex(merged.length - 1);
        return merged;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.');
    } finally {
      setBusyNativeKey(null);
    }
  };

  const addFilesFromInput = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const remaining = MAX_POST_MEDIA - mediaItems.length;
    if (remaining <= 0) {
      setError(`Bir gönderiye en fazla ${MAX_POST_MEDIA} görsel/video ekleyebilirsin.`);
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    if (files.length > remaining) {
      setError(`En fazla ${MAX_POST_MEDIA} öğe seçilebilir; ilk ${remaining} öğe eklendi.`);
    }
    const MAX_FILE_BYTES = 80 * 1024 * 1024;
    const validFiles = picked.filter((f) => {
      if (!(f.type.startsWith('image/') || f.type.startsWith('video/'))) return false;
      if (f.size > MAX_FILE_BYTES) {
        setError('80 MB üstü dosyalar yüklenemez.');
        return false;
      }
      return true;
    });
    const next = validFiles.map((f) =>
      makeDraftItem(
        f,
        URL.createObjectURL(f),
        f.type.startsWith('video/') ? 'video' : 'image'
      )
    );
    setMediaItems((prev) => {
      const merged = [...prev, ...next];
      if (prev.length === 0 && merged.length > 0) setActiveIndex(0);
      else if (next.length > 0) setActiveIndex(merged.length - 1);
      return merged;
    });
  };

  const handleOpenGallery = async () => {
    setError(null);
    const remaining = MAX_POST_MEDIA - mediaItems.length;
    if (remaining <= 0) {
      setError(`Bir gönderiye en fazla ${MAX_POST_MEDIA} medya öğesi ekleyebilirsin.`);
      return;
    }

    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickMultipleImagesNative(remaining);
        if (picked.length === 0) return;
        const next = picked
          .slice(0, remaining)
          .map((p) => makeDraftItem(p.blob, p.previewUrl, 'image'));
        setMediaItems((prev) => {
          const merged = [...prev, ...next];
          setActiveIndex(prev.length === 0 ? 0 : merged.length - 1);
          return merged;
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Galeriden görsel alınamadı.');
      }
      return;
    }

    galleryInputRef.current?.click();
  };

  const handleOpenCamera = async () => {
    setError(null);
    if (mediaItems.length >= MAX_POST_MEDIA) {
      setError(`En fazla ${MAX_POST_MEDIA} medya öğesi ekleyebilirsin.`);
      return;
    }
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('camera');
        if (!picked) return;
        setMediaItems((prev) => {
          const merged = [...prev, makeDraftItem(picked.blob, picked.previewUrl, 'image')];
          setActiveIndex(merged.length - 1);
          return merged;
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Kamera açılamadı.');
      }
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleAddImageOverlay = async () => {
    if (!activeItem || activeItem.mediaType !== 'image') return;
    if (Capacitor.isNativePlatform()) {
      try {
        const picked = await pickSingleImageNative('photos');
        if (!picked) return;
        const newOv: PostOverlayItem = {
          id: `ov-${Date.now()}`,
          kind: 'image',
          x: 50,
          y: 50,
          imageUrl: picked.previewUrl,
          sizePct: 30,
        };
        updateActiveItem((it) => ({ ...it, overlays: [...it.overlays, newOv] }));
        setSelectedOverlayId(newOv.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Bindirme görseli eklenemedi.');
      }
      return;
    }
    overlayFileRef.current?.click();
  };

  const updateActiveItem = (updater: (item: DraftMediaItem) => DraftMediaItem) => {
    setMediaItems((prev) =>
      prev.map((item, idx) => (idx === activeIndex ? updater(item) : item))
    );
  };

  const removeMediaAt = (idx: number) => {
    setMediaItems((prev) => {
      const target = prev[idx];
      if (target?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((_, i) => i !== idx);
      setActiveIndex((curr) => Math.max(0, Math.min(next.length - 1, curr)));
      return next;
    });
  };

  const moveMedia = (from: number, to: number) => {
    if (to < 0 || to >= mediaItems.length) return;
    setMediaItems((prev) => {
      const copy = prev.slice();
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
    setActiveIndex(to);
  };

  const cycleActiveAspectRatio = () => {
    if (!activeItem || activeItem.mediaType !== 'image') return;
    const order: AspectRatioOption[] = ['1:1', '4:5', 'original'];
    const next = order[(order.indexOf(activeItem.aspectRatio) + 1) % order.length];
    updateActiveItem((it) => ({ ...it, aspectRatio: next }));
  };

  const handleStage2PointerMove = (clientX: number, clientY: number) => {
    if (!draggingOverlayRef.current || !editorStageRef.current) return;
    const rect = editorStageRef.current.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(10, Math.min(90, ((clientY - rect.top) / rect.height) * 100));
    const targetId = draggingOverlayRef.current;
    updateActiveItem((it) => ({
      ...it,
      overlays: it.overlays.map((ov) =>
        ov.id === targetId ? { ...ov, x, y } : ov
      ),
    }));
  };

  const handleThumbPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    itemId: string,
    strip: 'stage2' | 'stage3'
  ) => {
    if (mediaItems.length <= 1) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    thumbDragRef.current = {
      itemId,
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      hasDragged: false,
      strip,
    };
  };

  const handleThumbPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = thumbDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (!drag.hasDragged) {
      if (Math.abs(e.clientX - drag.startX) < 7) return;
      drag.hasDragged = true;
      suppressThumbClickRef.current = true;
      setDraggingThumbId(drag.itemId);
      const startIdx = mediaItems.findIndex((m) => m.id === drag.itemId);
      if (startIdx >= 0) {
        setActiveIndex(startIdx);
        setSelectedOverlayId(null);
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(16);
        } catch {
          // ignore
        }
      }
    }

    const container =
      drag.strip === 'stage2' ? thumbStripRef.current : stage3StripRef.current;
    if (!container) return;

    // Şerit kenarlarına yaklaşınca otomatik kaydır
    const cRect = container.getBoundingClientRect();
    if (e.clientX < cRect.left + 34) {
      container.scrollLeft -= 10;
    } else if (e.clientX > cRect.right - 34) {
      container.scrollLeft += 10;
    }

    const clampedDx = Math.max(-28, Math.min(28, e.clientX - drag.lastX));
    setDragThumbOffsetX(clampedDx);

    // Hedef sırayı canlı hesapla ve anlık yer değiştir
    const currentIdx = mediaItems.findIndex((m) => m.id === drag.itemId);
    if (currentIdx < 0) return;

    const nodes = Array.from(
      container.querySelectorAll<HTMLElement>('[data-reorder-thumb-id]')
    );
    let targetIdx = currentIdx;
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (node.dataset.reorderThumbId === drag.itemId) continue;
      const r = node.getBoundingClientRect();
      const midX = r.left + r.width / 2;
      if (i > currentIdx && e.clientX > midX) {
        targetIdx = i;
      } else if (i < currentIdx && e.clientX < midX) {
        targetIdx = i;
        break;
      }
    }

    if (targetIdx !== currentIdx) {
      setMediaItems((prev) => {
        const from = prev.findIndex((m) => m.id === drag.itemId);
        if (from < 0 || targetIdx < 0 || targetIdx >= prev.length || from === targetIdx) {
          return prev;
        }
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(targetIdx, 0, moved);
        return next;
      });
      setActiveIndex(targetIdx);
      drag.lastX = e.clientX;
      setDragThumbOffsetX(0);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(8);
        } catch {
          // ignore
        }
      }
    }
  };

  const handleThumbPointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const drag = thumbDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const wasDrag = drag.hasDragged;
    thumbDragRef.current = null;
    setDraggingThumbId(null);
    setDragThumbOffsetX(0);
    if (wasDrag) {
      window.setTimeout(() => {
        suppressThumbClickRef.current = false;
      }, 60);
    }
  };

  const handlePublish = async () => {
    if (!user || uploading || mediaItems.length === 0) return;
    setError(null);
    setUploading(true);
    setUploadProgress(5);
    setUploadLabel('Düzenlenen görseller hazırlanıyor...');

    try {
      const processedMedia = [];
      for (let i = 0; i < mediaItems.length; i += 1) {
        const item = mediaItems[i];
        setUploadProgress(Math.round(((i + 0.5) / (mediaItems.length * 2)) * 100));
        setUploadLabel(`Görsel işleniyor (${i + 1}/${mediaItems.length})...`);

        let finalBlob: File | Blob = item.file;
        const needsBake =
          item.mediaType === 'image' &&
          (item.filterName !== 'none' ||
            item.zoom !== 1 ||
            item.offsetX !== 0 ||
            item.offsetY !== 0 ||
            item.aspectRatio !== 'original' ||
            item.overlays.length > 0 ||
            item.adjustments.brightness !== 100 ||
            item.adjustments.contrast !== 100 ||
            item.adjustments.saturate !== 100 ||
            item.adjustments.warmth !== 0);

        if (needsBake) {
          finalBlob = await bakeEditedPostImageToBlob(item.previewUrl, {
            aspect: item.aspectRatio,
            zoom: item.zoom,
            offsetX: item.offsetX,
            offsetY: item.offsetY,
            filterName: item.filterName,
            adjustments: item.adjustments,
            overlays: item.overlays,
          });
        }

        processedMedia.push({
          file: finalBlob,
          mediaType: item.mediaType,
          aspectRatio: item.aspectRatio,
        });
      }

      const extras: PostExtras = {};
      if (pollQuestion.trim()) {
        extras.poll = {
          question: pollQuestion.trim(),
          optionA: pollOptionA.trim() || 'Evet',
          optionB: pollOptionB.trim() || 'Hayır',
        };
      }
      if (promptText.trim()) {
        extras.prompt = promptText.trim();
      }

      const styledCaption = creatorStudioUnlocked
        ? encodeCreatorTextStyle(caption, captionTextStyle)
        : caption;

      const createdPost = await createPostWithMedia({
        authorId: user.id,
        caption: styledCaption,
        location,
        commentsDisabled,
        isAiGenerated,
        musicLabel: selectedMusicTrack
          ? encodeMusicLabel(selectedMusicTrack)
          : musicLabel,
        extras,
        contentType: 'post',
        collaboratorIds: invitedCollaborators.map((c) => c.id),
        taggedUserIds: taggedUsers.map((t) => t.id),
        mediaItems: processedMedia,
        onProgress: (pct, label) => {
          setUploadProgress(50 + Math.round(pct / 2));
          setUploadLabel(label);
        },
      });

      const postMentionTexts = [
        caption,
        ...mediaItems.flatMap((m) => m.overlays.map((o) => o.text || '')),
      ].join(' ');
      const postMentionNames = extractMentionedUsernames(postMentionTexts);
      const taggedIds = [
        ...taggedUsers.map((t) => t.id),
        ...invitedCollaborators.map((c) => c.id),
      ];
      if (postMentionNames.length > 0 || taggedIds.length > 0) {
        void notifyMentionedUsersInDm({
          senderId: user.id,
          usernames: postMentionNames,
          userIds: taggedIds,
          sourceType: 'post',
          contentId: createdPost.id,
          previewText: caption.trim(),
        });
      }

      mediaItems.forEach((m) => {
        if (m.previewUrl.startsWith('blob:')) URL.revokeObjectURL(m.previewUrl);
      });
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gönderi paylaşılamadı. Bağlantını kontrol edip tekrar dene.'
      );
    } finally {
      setUploading(false);
    }
  };

  const filteredFollowingForCollab = followingList.filter((u) => {
    const q = collabSearchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.display_name.toLowerCase().includes(q)
    );
  });

  const toggleCollaborator = (person: ProfileSummary) => {
    setInvitedCollaborators((prev) =>
      prev.some((c) => c.id === person.id)
        ? prev.filter((c) => c.id !== person.id)
        : [...prev, person]
    );
  };

  const toggleTaggedUser = (person: ProfileSummary) => {
    setTaggedUsers((prev) =>
      prev.some((t) => t.id === person.id)
        ? prev.filter((t) => t.id !== person.id)
        : [...prev, person]
    );
  };

  const createSwipe = useHorizontalSwipeNav({
    enabled: stage === 1 && !openSheet && !uploading,
    onSwipeToRightPage: () => navigate('/home', { state: { swipeEnter: 'from-right' } }),
    rightPageLabel: 'Ana menü →',
  });

  return (
    <MainLayout hideBottomNav>
      {/* Gizli dosya girişleri */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          addFilesFromInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          addFilesFromInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          addFilesFromInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={overlayFileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && activeItem) {
            const ov: PostOverlayItem = {
              id: `ov-${Date.now()}`,
              kind: 'image',
              x: 50,
              y: 50,
              imageUrl: URL.createObjectURL(f),
              sizePct: 30,
            };
            updateActiveItem((it) => ({ ...it, overlays: [...it.overlays, ov] }));
            setSelectedOverlayId(ov.id);
          }
          e.target.value = '';
        }}
      />

      {/* =====================================================================
          AŞAMA 1 — GALERİ & MEDYA SEÇİMİ (MAKS 30 GÖRSEL)
         ===================================================================== */}
      {stage === 1 && (
        <>
          {createSwipe.activeHint && (
            <div
              className={`reka-swipe-edge-pill reka-swipe-edge-pill--${createSwipe.activeHint.side} ${
                createSwipe.activeHint.ready ? 'reka-swipe-edge-pill--ready' : ''
              }`}
              aria-hidden="true"
            >
              {createSwipe.activeHint.label}
            </div>
          )}
          <div
            className={`reka-swipe-stage ${createSwipe.swipeClassName}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              minHeight: '100dvh',
              paddingBottom: 78,
              ...createSwipe.swipeStyle,
            }}
            {...createSwipe.touchHandlers}
          >
          <header className="top-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="icon-action-btn"
                onClick={() => navigate(-1)}
                aria-label="Kapat"
              >
                <X size={22} aria-hidden="true" />
              </button>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.08rem' }}>
                Yeni gönderi
              </span>
            </div>

            <button
              type="button"
              className="connection-action-btn connection-action-btn--primary"
              style={{ minWidth: 74, minHeight: 36 }}
              disabled={mediaItems.length === 0}
              onClick={() => {
                setError(null);
                setStage(2);
              }}
            >
              İleri
            </button>
          </header>

          {error && (
            <div style={{ padding: '10px 14px 0' }}>
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          {/* Üst Önizleme Alanı */}
          <div
            className={`composer-preview-box ${
              activeItem?.aspectRatio === '4:5' ? 'composer-preview-box--portrait' : ''
            }`}
          >
            {activeItem ? (
              <>
                {activeItem.mediaType === 'video' ? (
                  <video
                    src={activeItem.previewUrl}
                    controls
                    playsInline
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <img
                    src={activeItem.previewUrl}
                    alt="Seçilen önizleme"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit:
                        activeItem.aspectRatio === 'original' ? 'contain' : 'cover',
                    }}
                  />
                )}

                {activeItem.mediaType === 'image' && (
                  <button
                    type="button"
                    className="composer-ratio-fab"
                    onClick={cycleActiveAspectRatio}
                    aria-label="Görsel oranını değiştir"
                    title={`Oran: ${activeItem.aspectRatio}`}
                  >
                    <Maximize2 size={17} aria-hidden="true" />
                  </button>
                )}

                <span
                  className="carousel-counter"
                  style={{ bottom: 12, top: 'auto', right: 12 }}
                >
                  {activeIndex + 1} / {mediaItems.length} · {activeItem.aspectRatio}
                </span>

                {mediaItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="composer-ratio-fab"
                      style={{ left: 12, top: '50%', bottom: 'auto', transform: 'translateY(-50%)' }}
                      onClick={() =>
                        setActiveIndex((prev) => (prev - 1 + mediaItems.length) % mediaItems.length)
                      }
                      aria-label="Önceki seçilen medya"
                    >
                      <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="composer-ratio-fab"
                      style={{
                        left: 'auto',
                        right: 12,
                        top: '50%',
                        bottom: 'auto',
                        transform: 'translateY(-50%)',
                      }}
                      onClick={() => setActiveIndex((prev) => (prev + 1) % mediaItems.length)}
                      aria-label="Sonraki seçilen medya"
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </>
                )}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div className="empty-state-icon">
                  <ImagePlus size={24} aria-hidden="true" />
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                  Aşağıdaki galeriden fotoğraf seç
                </div>
                <div className="field-hint">
                  En fazla {MAX_POST_MEDIA} fotoğraf veya video seçebilirsin.
                </div>
              </div>
            )}
          </div>

          {/* Instagram tarzı Yakınlardakiler + 3 Sütunlu Kare Galeri Izgarası */}
          <InlineDeviceGalleryGrid
            mode="multi"
            maxSelect={MAX_POST_MEDIA}
            includeVideos
            selectedNativeIds={mediaItems
              .map((m) => m.nativeKey)
              .filter((k): k is string => Boolean(k))}
            extraTiles={mediaItems
              .filter((m) => !m.nativeKey)
              .map((m) => ({
                id: m.id,
                previewUrl: m.previewUrl,
                mediaType: m.mediaType,
              }))}
            selectedExtraIds={mediaItems.filter((m) => !m.nativeKey).map((m) => m.id)}
            busyItemId={busyNativeKey}
            gridClassName="reka-inline-gallery-grid--post"
            onSelectNativeItem={(item) => void handleToggleNativeGalleryItem(item)}
            onSelectExtraTile={(tile) => {
              const idx = mediaItems.findIndex((m) => m.id === tile.id);
              if (idx >= 0) {
                if (idx === activeIndex) removeMediaAt(idx);
                else setActiveIndex(idx);
              }
            }}
            onCameraCapture={() => void handleOpenCamera()}
            onSystemGalleryFallback={() => void handleOpenGallery()}
          />

          {/* Alt Gönderi / Hikâye / Reks Geçiş Hapı */}
          <div className="composer-mode-switcher" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="composer-mode-btn composer-mode-btn--active"
            >
              GÖNDERİ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              className="composer-mode-btn"
              onClick={() => navigate('/create/story')}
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
          </div>
        </>
      )}

      {/* =====================================================================
          AŞAMA 2 — HİKÂYE STÜDYOSU TARZI GÖNDERİ DÜZENLEYİCİ
          (Sağ Dikey Şerit · Zengin Metin · 30 Dairesel Filtre · Çıkartma · Müzik · Düzenle · Oran)
         ===================================================================== */}
      {stage === 2 && activeItem && (() => {
        const activeFilter = getMediaFilter(activeItem.filterName);
        const isCurrentFilterSaved = savedFilters.includes(activeItem.filterName);

        return (
          <div className="story-studio-root">
            <div
              ref={editorStageRef}
              className="story-studio-stage"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPointerMove={(e) => handleStage2PointerMove(e.clientX, e.clientY)}
              onPointerUp={() => {
                draggingOverlayRef.current = null;
              }}
              onClick={(e) => {
                if (eyedropperMode) {
                  handleSampleColorFromPostStage(e.clientX, e.clientY);
                  return;
                }
                setSelectedOverlayId(null);
              }}
            >
              {/* Medya Katmanı (1:1 / 4:5 / Özgün) */}
              {activeItem.mediaType === 'video' ? (
                <video
                  src={activeItem.previewUrl}
                  controls
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: activeItem.aspectRatio === 'original' ? '100%' : 'auto',
                    maxHeight: '100%',
                    aspectRatio:
                      activeItem.aspectRatio === '1:1'
                        ? '1 / 1'
                        : activeItem.aspectRatio === '4:5'
                          ? '4 / 5'
                          : undefined,
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src={activeItem.previewUrl}
                    alt="Düzenlenen görsel"
                    draggable={false}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit:
                        activeItem.aspectRatio === 'original' ? 'contain' : 'cover',
                      filter: buildCombinedCssFilter(
                        activeItem.filterName,
                        activeItem.adjustments
                      ),
                      transform: `scale(${activeItem.zoom}) translate(${
                        activeItem.offsetX * 0.4
                      }%, ${activeItem.offsetY * 0.4}%)`,
                      transformOrigin: 'center center',
                    }}
                  />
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
                </div>
              )}

              {/* Üst sol: Geri + Çoklu medya sıra okları */}
              {!textEditorOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'max(14px, env(safe-area-inset-top))',
                    left: 14,
                    zIndex: 25,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="story-studio-circle-btn"
                    onClick={() => setStage(1)}
                    aria-label="Seçime dön"
                  >
                    <ArrowLeft size={21} aria-hidden="true" />
                  </button>

                  {mediaItems.length > 1 && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                        padding: '4px 8px',
                        borderRadius: 'var(--radius-pill)',
                        backgroundColor: 'rgba(15, 20, 26, 0.62)',
                        border: '1px solid rgba(255, 255, 255, 0.14)',
                        backdropFilter: 'blur(10px)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                      }}
                    >
                      {activeIndex > 0 && (
                        <button
                          type="button"
                          className="story-filter-pill-icon"
                          style={{ width: 24, height: 24 }}
                          onClick={() => moveMedia(activeIndex, activeIndex - 1)}
                          aria-label="Öne taşı"
                        >
                          <ChevronLeft size={15} />
                        </button>
                      )}
                      <span>
                        {activeIndex + 1}/{mediaItems.length}
                      </span>
                      {activeIndex < mediaItems.length - 1 && (
                        <button
                          type="button"
                          className="story-filter-pill-icon"
                          style={{ width: 24, height: 24 }}
                          onClick={() => moveMedia(activeIndex, activeIndex + 1)}
                          aria-label="Sona taşı"
                        >
                          <ChevronRight size={15} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Üst orta: Müzik seçiliyse çal/duraklat + değiştir rozeti */}
              {musicLabel && !textEditorOpen && (
                <div
                  className="story-studio-music-pill"
                  onClick={(e) => e.stopPropagation()}
                  style={{ gap: 6, padding: '4px 10px' }}
                >
                  {selectedMusicTrack?.previewUrl && (
                    <button
                      type="button"
                      onClick={() => setStage2MusicMuted((m) => !m)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        border: 0,
                        background: 'rgba(217, 241, 247, 0.22)',
                        color: '#F4F8FA',
                        cursor: 'pointer',
                      }}
                      aria-label={stage2MusicMuted ? 'Müziği oynat' : 'Müziği duraklat'}
                    >
                      {stage2MusicMuted ? <Play size={12} /> : <Pause size={12} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenSheet('music')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      border: 0,
                      background: 'transparent',
                      color: 'inherit',
                      font: 'inherit',
                      cursor: 'pointer',
                      minWidth: 0,
                    }}
                  >
                    <Music2 size={13} aria-hidden="true" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {musicLabel}
                    </span>
                  </button>
                </div>
              )}

              {/* SAĞ DİKEY ARAÇ ÇUBUĞU (Hikâye ile birebir: Aa · Çıkartma · Müzik · 30 Filtre · Genişlet) */}
              {!textEditorOpen && (
                <div
                  className="story-studio-right-rail"
                  onClick={(e) => e.stopPropagation()}
                >
                  {activeItem.mediaType === 'image' && (
                    <>
                      <button
                        type="button"
                        className="story-studio-rail-btn"
                        onClick={openNewTextEditor}
                        aria-label="Metin ekle"
                        title="Metin ekle"
                      >
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: '0.96rem',
                            letterSpacing: '-0.03em',
                          }}
                        >
                          Aa
                        </span>
                      </button>

                      <button
                        type="button"
                        className="story-studio-rail-btn"
                        onClick={() => {
                          setFilterTrayOpen(false);
                          setAdjustBarOpen(false);
                          setRatioBarOpen(false);
                          setOpenSheet('stickers');
                        }}
                        aria-label="Çıkartmalar"
                        title="Çıkartmalar"
                      >
                        <SmilePlus size={20} aria-hidden="true" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className={`story-studio-rail-btn ${
                      musicLabel ? 'story-studio-rail-btn--active' : ''
                    }`}
                    onClick={() => {
                      setFilterTrayOpen(false);
                      setAdjustBarOpen(false);
                      setRatioBarOpen(false);
                      setOpenSheet('music');
                    }}
                    aria-label="Müzik ekle"
                    title="Müzik"
                  >
                    <Music2 size={20} aria-hidden="true" />
                  </button>

                  {activeItem.mediaType === 'image' && (
                    <>
                      <button
                        type="button"
                        className={`story-studio-rail-btn ${
                          filterTrayOpen || activeItem.filterName !== 'none'
                            ? 'story-studio-rail-btn--active'
                            : ''
                        }`}
                        onClick={() => {
                          setAdjustBarOpen(false);
                          setRatioBarOpen(false);
                          setFilterTrayOpen((prev) => !prev);
                        }}
                        aria-label="30 Filtre ve Efekt"
                        title="Filtreler"
                      >
                        <Sparkles size={20} aria-hidden="true" />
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
                          <button
                            type="button"
                            className={`story-studio-rail-btn ${
                              adjustBarOpen ? 'story-studio-rail-btn--active' : ''
                            }`}
                            onClick={() => {
                              setFilterTrayOpen(false);
                              setRatioBarOpen(false);
                              setAdjustBarOpen((prev) => !prev);
                            }}
                            aria-label="Işık ve renk ayarları"
                            title="Düzenle"
                          >
                            <Sliders size={19} aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            className={`story-studio-rail-btn ${
                              ratioBarOpen ? 'story-studio-rail-btn--active' : ''
                            }`}
                            onClick={() => {
                              setFilterTrayOpen(false);
                              setAdjustBarOpen(false);
                              setRatioBarOpen((prev) => !prev);
                            }}
                            aria-label="Oran ve yakınlaştırma"
                            title="Oran & Yakınlaştır"
                          >
                            <Maximize2 size={19} aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            className="story-studio-rail-btn"
                            onClick={() => void handleAddImageOverlay()}
                            aria-label="Bindirme görseli ekle"
                            title="Bindirme görseli"
                          >
                            <ImagePlus size={19} aria-hidden="true" />
                          </button>

                          {activeItem.overlays.length > 0 && (
                            <button
                              type="button"
                              className="story-studio-rail-btn"
                              onClick={() => {
                                if (selectedOverlayId) {
                                  updateActiveItem((it) => ({
                                    ...it,
                                    overlays: it.overlays.filter(
                                      (x) => x.id !== selectedOverlayId
                                    ),
                                  }));
                                  setSelectedOverlayId(null);
                                } else {
                                  updateActiveItem((it) => ({ ...it, overlays: [] }));
                                }
                              }}
                              aria-label="Seçili öğeyi sil"
                              title={selectedOverlayId ? 'Seçili öğeyi sil' : 'Tüm öğeleri temizle'}
                            >
                              <Trash2 size={18} aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Sürüklenebilir Zengin Metin, Çıkartma ve Bindirme Katmanları */}
              {!textEditorOpen &&
                activeItem.overlays.map((ov) => {
                  const selected = selectedOverlayId === ov.id;
                  return (
                    <div
                      key={ov.id}
                      className="story-element-chip"
                      style={{
                        left: `${ov.x}%`,
                        top: `${ov.y}%`,
                        cursor: 'move',
                        outline: selected ? '2px dashed #D9F1F7' : 'none',
                        outlineOffset: 4,
                        borderRadius: 12,
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        draggingOverlayRef.current = ov.id;
                        setSelectedOverlayId(ov.id);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOverlayId(ov.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (ov.kind === 'text') openEditTextOverlay(ov);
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
                        <div style={{ fontSize: '2.6rem', lineHeight: 1 }}>{ov.text}</div>
                      ) : ov.kind === 'music' ? (
                        <div className="story-sticker-pill story-sticker-pill--music">
                          <Music2 size={14} aria-hidden="true" />
                          <span>{ov.text}</span>
                        </div>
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
                      ) : ov.kind === 'location' ||
                        ov.kind === 'time' ||
                        ov.kind === 'mention' ? (
                        <div className="story-sticker-pill">
                          {ov.kind === 'location' && <MapPin size={14} />}
                          {ov.kind === 'time' && <Clock size={14} />}
                          <span>
                            {ov.kind === 'mention'
                              ? `@${(ov.text || '').replace(/^@/, '')}`
                              : ov.text}
                          </span>
                        </div>
                      ) : ov.imageUrl ? (
                        <img
                          src={ov.imageUrl}
                          alt="Bindirme"
                          draggable={false}
                          style={{
                            width: 96,
                            height: 96,
                            objectFit: 'cover',
                            borderRadius: 14,
                            border: '2px solid #F4F8FA',
                            boxShadow: '0 4px 12px rgba(34, 44, 52, 0.25)',
                          }}
                        />
                      ) : null}

                      {selected && (
                        <div
                          style={{
                            position: 'absolute',
                            top: -14,
                            right: -14,
                            display: 'flex',
                            gap: 4,
                          }}
                        >
                          {ov.kind === 'text' && (
                            <button
                              type="button"
                              className="slot-mini-btn"
                              style={{ borderRadius: '50%' }}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditTextOverlay(ov);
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
                              updateActiveItem((it) => ({
                                ...it,
                                overlays: it.overlays.filter((x) => x.id !== ov.id),
                              }));
                              setSelectedOverlayId(null);
                            }}
                            aria-label="Katmanı sil"
                          >
                            <Trash2 size={12} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

              {/* Işık & Renk Düzenleme Çubuğu */}
              {adjustBarOpen && activeItem.mediaType === 'image' && !textEditorOpen && (
                <div
                  className="story-studio-zoom-bar"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                    }}
                  >
                    <span>Işık & Renk Ayarları</span>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button
                        type="button"
                        className="story-text-done-btn"
                        style={{ fontSize: '0.76rem', padding: '2px 6px', opacity: 0.8 }}
                        onClick={() =>
                          updateActiveItem((it) => ({
                            ...it,
                            adjustments: { ...DEFAULT_ADJUSTMENTS },
                          }))
                        }
                      >
                        Sıfırla
                      </button>
                      <button
                        type="button"
                        className="story-text-done-btn"
                        style={{ fontSize: '0.78rem', padding: '2px 8px' }}
                        onClick={() => setAdjustBarOpen(false)}
                      >
                        Bitti
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <label style={{ fontSize: '0.74rem' }}>
                      Parlaklık ({activeItem.adjustments.brightness}%)
                      <input
                        type="range"
                        min={70}
                        max={135}
                        value={activeItem.adjustments.brightness}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            adjustments: {
                              ...it.adjustments,
                              brightness: Number(e.target.value),
                            },
                          }))
                        }
                        style={{ width: '100%', accentColor: '#D9F1F7' }}
                      />
                    </label>
                    <label style={{ fontSize: '0.74rem' }}>
                      Kontrast ({activeItem.adjustments.contrast}%)
                      <input
                        type="range"
                        min={70}
                        max={135}
                        value={activeItem.adjustments.contrast}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            adjustments: {
                              ...it.adjustments,
                              contrast: Number(e.target.value),
                            },
                          }))
                        }
                        style={{ width: '100%', accentColor: '#D9F1F7' }}
                      />
                    </label>
                    <label style={{ fontSize: '0.74rem' }}>
                      Doygunluk ({activeItem.adjustments.saturate}%)
                      <input
                        type="range"
                        min={0}
                        max={160}
                        value={activeItem.adjustments.saturate}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            adjustments: {
                              ...it.adjustments,
                              saturate: Number(e.target.value),
                            },
                          }))
                        }
                        style={{ width: '100%', accentColor: '#D9F1F7' }}
                      />
                    </label>
                    <label style={{ fontSize: '0.74rem' }}>
                      Sıcaklık ({activeItem.adjustments.warmth}%)
                      <input
                        type="range"
                        min={0}
                        max={40}
                        value={activeItem.adjustments.warmth}
                        onChange={(e) =>
                          updateActiveItem((it) => ({
                            ...it,
                            adjustments: {
                              ...it.adjustments,
                              warmth: Number(e.target.value),
                            },
                          }))
                        }
                        style={{ width: '100%', accentColor: '#D9F1F7' }}
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Oran & Yakınlaştırma Çubuğu */}
              {ratioBarOpen && activeItem.mediaType === 'image' && !textEditorOpen && (
                <div
                  className="story-studio-zoom-bar"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                    }}
                  >
                    <span>Oran & Yakınlaştırma ({Math.round(activeItem.zoom * 100)}%)</span>
                    <button
                      type="button"
                      className="story-text-done-btn"
                      style={{ fontSize: '0.78rem', padding: '2px 8px' }}
                      onClick={() => setRatioBarOpen(false)}
                    >
                      Bitti
                    </button>
                  </div>
                  <div className="story-substrip" style={{ padding: 0 }}>
                    {(
                      [
                        { id: '1:1', label: '1:1 Kare' },
                        { id: '4:5', label: '4:5 Dikey' },
                        { id: 'original', label: 'Özgün' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`story-font-pill ${
                          activeItem.aspectRatio === opt.id ? 'story-font-pill--active' : ''
                        }`}
                        style={{ fontSize: '0.78rem', padding: '5px 12px' }}
                        onClick={() =>
                          updateActiveItem((it) => ({ ...it, aspectRatio: opt.id }))
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.4}
                    step={0.05}
                    value={activeItem.zoom}
                    onChange={(e) =>
                      updateActiveItem((it) => ({ ...it, zoom: Number(e.target.value) }))
                    }
                    style={{ width: '100%', accentColor: '#D9F1F7' }}
                  />
                  {activeItem.zoom > 1 && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <label style={{ fontSize: '0.72rem' }}>
                        Yatay
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          value={activeItem.offsetX}
                          onChange={(e) =>
                            updateActiveItem((it) => ({
                              ...it,
                              offsetX: Number(e.target.value),
                            }))
                          }
                          style={{ width: '100%', accentColor: '#D9F1F7' }}
                        />
                      </label>
                      <label style={{ fontSize: '0.72rem' }}>
                        Dikey
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          value={activeItem.offsetY}
                          onChange={(e) =>
                            updateActiveItem((it) => ({
                              ...it,
                              offsetY: Number(e.target.value),
                            }))
                          }
                          style={{ width: '100%', accentColor: '#D9F1F7' }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* 30 FİLTRE DAİRESEL KARUSELİ (Hikâye ile birebir) */}
              {filterTrayOpen && activeItem.mediaType === 'image' && !textEditorOpen && (
                <div
                  className="story-filter-overlay"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="story-filter-circles"
                    role="listbox"
                    aria-label="30 Gönderi Filtresi"
                  >
                    {availableMediaFilters.map((f) => {
                      const isActive = activeItem.filterName === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          className={`story-filter-circle ${
                            isActive ? 'story-filter-circle--active' : ''
                          }`}
                          onClick={() =>
                            updateActiveItem((it) => ({ ...it, filterName: f.id }))
                          }
                          title={f.label}
                        >
                          {f.id === 'none' ? (
                            <span className="story-filter-none-icon">
                              <Ban size={22} aria-hidden="true" />
                            </span>
                          ) : (
                            <>
                              <img
                                src={activeItem.previewUrl}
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
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="story-filter-name-pill">
                    <button
                      type="button"
                      className="story-filter-pill-icon"
                      onClick={() => toggleSaveFilter(activeItem.filterName)}
                      aria-label={
                        isCurrentFilterSaved ? 'Filtre kaydını kaldır' : 'Filtreyi kaydet'
                      }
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

              {/* ZENGİN METİN DÜZENLEYİCİ KATMANI (Hikâye ile birebir: Boyut + 11 Yazı Stili + Renk/Damlalık + Animasyon + Efekt + Hizalama + Arka Plan + @Bahset + Konum) */}
              {textEditorOpen && (
                <div
                  className="story-text-editor-overlay"
                  onClick={(e) => {
                    if (eyedropperMode) {
                      handleSampleColorFromPostStage(e.clientX, e.clientY);
                      return;
                    }
                    e.stopPropagation();
                  }}
                >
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

                  <div className="story-text-input-stage">
                    <textarea
                      ref={textAreaRef}
                      rows={3}
                      className={`story-live-textarea ${getStoryAnimationClass(draftAnimation)}`}
                      placeholder="Bir şeyler yaz..."
                      value={draftOverlayText}
                      onChange={(e) => {
                        setDraftOverlayText(e.target.value);
                        setDraftOverlayCaret(e.target.selectionStart);
                      }}
                      onSelect={(e) => setDraftOverlayCaret(e.currentTarget.selectionStart)}
                      style={buildStoryTextStyle({
                        fontFamily: draftFontFamily,
                        fontSizePx: draftFontSizePx,
                        color: draftOverlayColor,
                        align: draftAlign,
                        textEffect: draftEffect,
                        bgStyle: draftBgStyle,
                      })}
                    />
                  </div>

                  <div
                    className="story-text-editor-bottom"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <MentionSuggestionsBar
                      value={draftOverlayText}
                      caretPos={draftOverlayCaret}
                      variant="dark"
                      forceOpen={forceMentionBar}
                      onSelect={(nextVal, nextPos) => {
                        setDraftOverlayText(nextVal);
                        setDraftOverlayCaret(nextPos);
                        setForceMentionBar(false);
                        setTimeout(() => {
                          textAreaRef.current?.focus();
                          textAreaRef.current?.setSelectionRange(nextPos, nextPos);
                        }, 20);
                      }}
                    />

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
                          value={draftOverlayColor}
                          onChange={(e) => setDraftOverlayColor(e.target.value)}
                          style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
                        />

                        {availableStoryColors.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            className={`story-color-swatch ${
                              draftOverlayColor.toLowerCase() === c.value.toLowerCase()
                                ? 'story-color-swatch--active'
                                : ''
                            }`}
                            style={{ backgroundColor: c.value }}
                            onClick={() => setDraftOverlayColor(c.value)}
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

                    {/* 6 İkonlu Ana Metin Araç Çubuğu */}
                    <div className="story-text-main-bar">
                      <button
                        type="button"
                        className={`story-text-bar-btn ${
                          textTab === 'font' ? 'story-text-bar-btn--active' : ''
                        }`}
                        onClick={() => setTextTab('font')}
                        aria-label="Yazı stili"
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
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            letterSpacing: '-0.05em',
                          }}
                        >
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
                          setDraftBgStyle(
                            BG_STYLE_CYCLE[(idx + 1) % BG_STYLE_CYCLE.length]
                          );
                        }}
                        aria-label="Arka plan vurgusu"
                      >
                        <span className="story-boxed-a-icon">A</span>
                      </button>
                    </div>

                    <div className="story-text-quick-row">
                      <button
                        type="button"
                        className="story-text-quick-btn"
                        onClick={() => {
                          setForceMentionBar((p) => !p);
                          if (!draftOverlayText.endsWith('@')) {
                            const sep =
                              draftOverlayText && !/\s$/.test(draftOverlayText) ? ' ' : '';
                            const next = `${draftOverlayText}${sep}@`;
                            setDraftOverlayText(next);
                            setDraftOverlayCaret(next.length);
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
                          setOpenSheet('sticker_location');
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

            {error && (
              <div style={{ padding: '6px 12px 0' }}>
                <AlertBanner variant="error">{error}</AlertBanner>
              </div>
            )}

            {/* Alt Küçük Resim Şeridi + Sürükleyerek Sıralama + Artı + İleri */}
            {!textEditorOpen && !filterTrayOpen && (
              <div
                className="editor-bottom-dock"
                style={{
                  backgroundColor: '#0D1216',
                  borderTopColor: 'rgba(255, 255, 255, 0.1)',
                  position: 'relative',
                }}
              >
                {draggingThumbId && (
                  <div className="editor-reorder-pill">
                    Sıra: {activeIndex + 1} / {mediaItems.length} · Bırakmak için parmağını kaldır
                  </div>
                )}

                <div ref={thumbStripRef} className="editor-thumbs-strip">
                  {mediaItems.map((item, idx) => {
                    const isDragging = draggingThumbId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-reorder-thumb-id={item.id}
                        className={`editor-thumb-item ${
                          idx === activeIndex ? 'editor-thumb-item--active' : ''
                        } ${mediaItems.length > 1 ? 'editor-thumb-item--draggable' : ''} ${
                          isDragging ? 'editor-thumb-item--dragging' : ''
                        }`}
                        style={{
                          borderColor:
                            idx === activeIndex || isDragging
                              ? '#D9F1F7'
                              : 'rgba(255, 255, 255, 0.2)',
                          transform: isDragging
                            ? `translate3d(${dragThumbOffsetX}px, -5px, 0) scale(1.12)`
                            : undefined,
                        }}
                        onPointerDown={(e) => handleThumbPointerDown(e, item.id, 'stage2')}
                        onPointerMove={handleThumbPointerMove}
                        onPointerUp={handleThumbPointerEnd}
                        onPointerCancel={handleThumbPointerEnd}
                        onClick={() => {
                          if (suppressThumbClickRef.current) return;
                          setActiveIndex(idx);
                          setSelectedOverlayId(null);
                        }}
                        aria-label={`${idx + 1}. görseli düzenle veya sırasını değiştirmek için sürükle`}
                      >
                        {item.mediaType === 'video' ? (
                          <video src={item.previewUrl} muted />
                        ) : (
                          <img
                            src={item.previewUrl}
                            alt=""
                            draggable={false}
                            style={{
                              filter: buildCombinedCssFilter(
                                item.filterName,
                                item.adjustments
                              ),
                            }}
                          />
                        )}
                        {mediaItems.length > 1 && (
                          <span className="editor-thumb-order-badge">{idx + 1}</span>
                        )}
                      </button>
                    );
                  })}

                  {mediaItems.length < MAX_POST_MEDIA && (
                    <button
                      type="button"
                      className="editor-thumb-item"
                      style={{
                        backgroundColor: '#1D252C',
                        borderColor: 'rgba(255, 255, 255, 0.18)',
                        color: '#F4F8FA',
                      }}
                      onClick={() => void handleOpenGallery()}
                      aria-label="Daha fazla görsel ekle"
                      title="Daha fazla görsel ekle"
                    >
                      <Plus size={20} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  className="connection-action-btn connection-action-btn--primary"
                  style={{
                    borderRadius: 'var(--radius-pill)',
                    minHeight: 44,
                    minWidth: 92,
                    fontSize: '0.92rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                  }}
                  onClick={() => setStage(3)}
                >
                  <span>İleri</span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* =====================================================================
          AŞAMA 3 — AÇIKLAMA, ORTAK PAYLAŞIM (KATKIDA BULUNANLAR), ETİKETLER & PAYLAŞ
         ===================================================================== */}
      {stage === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
          <header className="top-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="icon-back-btn"
                onClick={() => setStage(2)}
                disabled={uploading}
                aria-label="Düzenlemeye dön"
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.08rem' }}>
                Yeni gönderi
              </span>
            </div>
          </header>

          <div style={{ flex: 1, padding: '14px 14px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <AlertBanner variant="error">{error}</AlertBanner>
                <Button
                  variant="secondary"
                  leftIcon={<RefreshCw size={16} />}
                  onClick={() => void handlePublish()}
                  disabled={uploading}
                >
                  Tekrar dene
                </Button>
              </div>
            )}

            {/* Düzenlenmiş görsel önizlemesi (sürükle-bırak ile sıralama destekli) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                ref={stage3StripRef}
                style={{
                  display: 'flex',
                  justifyContent: mediaItems.length <= 2 ? 'center' : 'flex-start',
                  gap: 8,
                  overflowX: 'auto',
                  padding: '6px 2px 4px',
                }}
              >
                {mediaItems.map((item, idx) => {
                  const isDragging = draggingThumbId === item.id;
                  return (
                    <div
                      key={item.id}
                      data-reorder-thumb-id={item.id}
                      className={
                        mediaItems.length > 1 ? 'stage3-reorder-card' : undefined
                      }
                      style={{
                        width: mediaItems.length === 1 ? 180 : 118,
                        height: mediaItems.length === 1 ? 180 : 118,
                        borderRadius: 16,
                        overflow: 'hidden',
                        border: isDragging
                          ? '2px solid #2563EB'
                          : '1.5px solid var(--mecnun-pale-sky)',
                        flexShrink: 0,
                        position: 'relative',
                        backgroundColor: '#E3F0F5',
                        touchAction: mediaItems.length > 1 ? 'none' : undefined,
                        cursor: mediaItems.length > 1 ? 'grab' : undefined,
                        zIndex: isDragging ? 10 : 1,
                        boxShadow: isDragging
                          ? '0 10px 24px rgba(15, 23, 42, 0.28)'
                          : undefined,
                        transform: isDragging
                          ? `translate3d(${dragThumbOffsetX}px, -4px, 0) scale(1.06)`
                          : undefined,
                        transition: isDragging ? 'none' : 'transform 140ms ease',
                      }}
                      onPointerDown={(e) => handleThumbPointerDown(e, item.id, 'stage3')}
                      onPointerMove={handleThumbPointerMove}
                      onPointerUp={handleThumbPointerEnd}
                      onPointerCancel={handleThumbPointerEnd}
                    >
                      {item.mediaType === 'video' ? (
                        <video
                          src={item.previewUrl}
                          muted
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            pointerEvents: 'none',
                          }}
                        />
                      ) : (
                        <img
                          src={item.previewUrl}
                          alt=""
                          draggable={false}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            pointerEvents: 'none',
                            filter: buildCombinedCssFilter(
                              item.filterName,
                              item.adjustments
                            ),
                          }}
                        />
                      )}
                      {mediaItems.length > 1 && (
                        <span className="composer-num-badge">{idx + 1}</span>
                      )}
                    </div>
                  );
                })}
              </div>
              {mediaItems.length > 1 && (
                <div
                  style={{
                    textAlign: 'center',
                    fontSize: '0.73rem',
                    color: 'var(--mecnun-smoke-blue-gray)',
                    fontWeight: 600,
                  }}
                >
                  Görselleri sola/sağa sürükleyerek gönderideki sırasını değiştirebilirsin
                </div>
              )}
            </div>

            {/* Açıklama alanı (@bahset destekli + İçerik Üreticisi yazı stili) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {creatorStudioUnlocked && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Gönderi Açıklaması
                  </span>
                  <CreatorTextStyleTrigger
                    enabled={creatorStudioUnlocked}
                    styleValue={captionTextStyle}
                    onChange={setCaptionTextStyle}
                    sampleText={caption}
                    title="Gönderi Açıklaması Yazı Stili, Renk & Efekt"
                  />
                </div>
              )}
              <MentionSuggestionsBar
                value={caption}
                caretPos={captionCaret}
                onSelect={(nextVal, nextPos) => {
                  setCaption(nextVal);
                  setCaptionCaret(nextPos);
                }}
              />
              <textarea
                className="reka-textarea"
                style={{
                  minHeight: 90,
                  backgroundColor: 'rgba(217, 241, 247, 0.5)',
                  ...buildInlineCreatorTextCss(captionTextStyle),
                }}
                placeholder="Bir açıklama ekle... (@kullaniciadi ile bahset)"
                value={caption}
                onChange={(e) => {
                  setCaption(e.target.value);
                  setCaptionCaret(e.target.selectionStart);
                }}
                onSelect={(e) => setCaptionCaret(e.currentTarget.selectionStart)}
                disabled={uploading}
              />
            </div>

            {/* Hızlı Anket & İstem düğmeleri */}
            <div className="chip-row">
              <button
                type="button"
                className={`chip-btn ${pollQuestion ? 'chip-btn--active' : ''}`}
                onClick={() => setOpenSheet('poll')}
                disabled={uploading}
              >
                <BarChart2 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                {pollQuestion ? `Anket: ${pollQuestion.slice(0, 18)}` : 'Anket'}
              </button>
              <button
                type="button"
                className={`chip-btn ${promptText ? 'chip-btn--active' : ''}`}
                onClick={() => setOpenSheet('prompt')}
                disabled={uploading}
              >
                <MessageCircleQuestion
                  size={14}
                  style={{ verticalAlign: 'middle', marginRight: 5 }}
                />
                {promptText ? `İstem: ${promptText.slice(0, 18)}` : 'İstem'}
              </button>
            </div>

            {/* Ayar Satırları */}
            <div
              style={{
                borderRadius: 'var(--radius-lg)',
                backgroundColor: '#FAFCFD',
                border: '1px solid var(--mecnun-pearl-gray)',
                overflow: 'hidden',
              }}
            >
              {/* Ortak Paylaşım / Katkıda Bulunanlar */}
              <button
                type="button"
                className="publish-setting-row"
                onClick={() => setOpenSheet('collab')}
                disabled={uploading}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                  <Users size={20} aria-hidden="true" />
                  <span>Katkıda bulunan davet et</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: 'var(--mecnun-smoke-blue-gray)' }}>
                  {invitedCollaborators.length > 0
                    ? invitedCollaborators.map((c) => `@${c.username}`).join(', ')
                    : 'Ortak paylaşım'}
                  <ChevronRight size={18} aria-hidden="true" />
                </span>
              </button>

              {/* Kişileri etiketle */}
              <button
                type="button"
                className="publish-setting-row"
                onClick={() => setOpenSheet('tags')}
                disabled={uploading}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                  <UserCheck size={20} aria-hidden="true" />
                  <span>Kişileri etiketle</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: 'var(--mecnun-smoke-blue-gray)' }}>
                  {taggedUsers.length > 0 ? `${taggedUsers.length} kişi` : ''}
                  <ChevronRight size={18} aria-hidden="true" />
                </span>
              </button>

              {/* Konum ekle */}
              <button
                type="button"
                className="publish-setting-row"
                onClick={() => setOpenSheet('location')}
                disabled={uploading}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                  <MapPin size={20} aria-hidden="true" />
                  <span>Konum ekle</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: 'var(--mecnun-smoke-blue-gray)' }}>
                  {location || ''}
                  <ChevronRight size={18} aria-hidden="true" />
                </span>
              </button>

              {/* AI etiketi ekle */}
              <label className="publish-setting-row" style={{ cursor: 'pointer' }}>
                <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 12 }}>
                  <Sparkles size={20} style={{ marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
                  <div>
                    <div>AI etiketi ekle</div>
                    <div className="field-hint" style={{ fontWeight: 400, marginTop: 2 }}>
                      Yapay zekâ ile oluşturulan gerçekçi fotoğraf ve videolar için.
                    </div>
                  </div>
                </span>
                <input
                  type="checkbox"
                  checked={isAiGenerated}
                  onChange={(e) => setIsAiGenerated(e.target.checked)}
                  disabled={uploading}
                  style={{ width: 20, height: 20, accentColor: '#5F6D78', flexShrink: 0 }}
                />
              </label>

              {/* Yorumları kapat */}
              <label
                className="publish-setting-row"
                style={{ borderBottom: 'none', cursor: 'pointer' }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                  <MessageSquareOff size={20} aria-hidden="true" />
                  <span>Yorumları kapat</span>
                </span>
                <input
                  type="checkbox"
                  checked={commentsDisabled}
                  onChange={(e) => setCommentsDisabled(e.target.checked)}
                  disabled={uploading}
                  style={{ width: 20, height: 20, accentColor: '#5F6D78', flexShrink: 0 }}
                />
              </label>
            </div>

            {invitedCollaborators.length > 0 && (
              <AlertBanner variant="info">
                <strong>Ortak paylaşım daveti:</strong>{' '}
                {invitedCollaborators.map((c) => `@${c.username}`).join(', ')} kişisinin
                bildirim kutusuna istek düşecek; onayladığında gönderi her iki profilde
                birlikte görünecek.
              </AlertBanner>
            )}

            {uploading && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="word-counter-row">
                  <span>{uploadLabel}</span>
                  <span>%{uploadProgress}</span>
                </div>
                <div className="upload-progress-bar">
                  <div
                    className="upload-progress-fill"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Alt Sabit Paylaş Butonu */}
          <div
            style={{
              position: 'sticky',
              bottom: 0,
              padding: '12px 14px max(16px, env(safe-area-inset-bottom))',
              backgroundColor: 'rgba(244, 248, 250, 0.96)',
              borderTop: '1px solid var(--mecnun-pearl-gray)',
            }}
          >
            <Button
              variant="primary"
              style={{ borderRadius: 'var(--radius-pill)' }}
              onClick={() => void handlePublish()}
              loading={uploading}
              loadingText="Paylaşılıyor..."
            >
              Paylaş
            </Button>
          </div>
        </div>
      )}

      {/* ==================== ALT SAYFALAR ==================== */}

      {/* Evrensel Müzik Seçici (Referans Görsel 1) */}
      <UniversalMusicPickerSheet
        open={openSheet === 'music'}
        onClose={() => setOpenSheet(null)}
        selectedTrack={selectedMusicTrack}
        onSelectTrack={(track) => handleSelectPostMusicTrack(track, stage === 2)}
        onRemoveTrack={() => {
          setSelectedMusicTrack(null);
          setMusicLabel('');
          if (activeItem) {
            updateActiveItem((it) => ({
              ...it,
              overlays: it.overlays.filter((ov) => ov.kind !== 'music'),
            }));
          }
        }}
      />

      {/* Çıkartmalar Çekmecesi (Hikâye ile birebir + Bindirme görseli) */}
      <BottomSheet
        open={openSheet === 'stickers'}
        onClose={() => setOpenSheet(null)}
        title="Çıkartmalar"
      >
        <div className="story-sticker-drawer-grid">
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => {
              setStickerText('');
              setOpenSheet('sticker_mention');
            }}
          >
            <AtSign size={20} aria-hidden="true" />
            <span>@Bahset</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => {
              setStickerText('');
              setOpenSheet('sticker_location');
            }}
          >
            <MapPin size={20} aria-hidden="true" />
            <span>Konum</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={handleAddTimeSticker}
          >
            <Clock size={20} aria-hidden="true" />
            <span>Saat</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => {
              setStickerText('');
              setOpenSheet('sticker_poll');
            }}
          >
            <BarChart2 size={20} aria-hidden="true" />
            <span>Anket</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => setOpenSheet('music')}
          >
            <Music2 size={20} aria-hidden="true" />
            <span>Müzik</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => {
              setOpenSheet(null);
              void handleAddImageOverlay();
            }}
          >
            <ImagePlus size={20} aria-hidden="true" />
            <span>Görsel Ekle</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="field-label">Hızlı Emojiler</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                className="chip-btn"
                style={{ fontSize: '1.25rem', minWidth: 44 }}
                onClick={() => {
                  addOverlay({ kind: 'emoji', x: 50, y: 45, text: em });
                  setOpenSheet(null);
                }}
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Görsel üzeri Konum çıkartması */}
      <BottomSheet
        open={openSheet === 'sticker_location'}
        onClose={() => setOpenSheet(null)}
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
            addOverlay({
              kind: 'location',
              x: 50,
              y: 35,
              text: stickerText.trim(),
            });
            if (!location) setLocation(stickerText.trim());
            setOpenSheet(null);
          }}
        >
          Konumu ekle
        </Button>
      </BottomSheet>

      {/* Görsel üzeri Anket çıkartması */}
      <BottomSheet
        open={openSheet === 'sticker_poll'}
        onClose={() => setOpenSheet(null)}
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
            value={stickerPollA}
            onChange={(e) => setStickerPollA(e.target.value)}
          />
          <TextField
            label="Seçenek 2"
            value={stickerPollB}
            onChange={(e) => setStickerPollB(e.target.value)}
          />
        </div>
        <Button
          variant="primary"
          disabled={!stickerText.trim()}
          onClick={() => {
            addOverlay({
              kind: 'poll',
              x: 50,
              y: 62,
              text: stickerText.trim(),
              pollOptionA: stickerPollA.trim() || 'Evet',
              pollOptionB: stickerPollB.trim() || 'Hayır',
            });
            setOpenSheet(null);
          }}
        >
          Anketi ekle
        </Button>
      </BottomSheet>

      {/* Görsel üzeri @Bahset çıkartması */}
      <BottomSheet
        open={openSheet === 'sticker_mention'}
        onClose={() => setOpenSheet(null)}
        title="Kullanıcıdan bahset"
      >
        <TextField
          label="Kullanıcı adı"
          prefix="@"
          placeholder="kullaniciadi ara..."
          value={stickerText}
          onChange={(e) => setStickerText(e.target.value.replace(/^@/, ''))}
        />

        {mentionStickerResults.length > 0 && (
          <div className="sheet-menu-list" style={{ maxHeight: 210, overflowY: 'auto' }}>
            {mentionStickerResults.map((p) => (
              <button
                key={p.id}
                type="button"
                className="sheet-menu-item"
                onClick={() => {
                  addOverlay({
                    kind: 'mention',
                    x: 50,
                    y: 42,
                    text: `@${p.username}`,
                  });
                  setOpenSheet(null);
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
            addOverlay({
              kind: 'mention',
              x: 50,
              y: 42,
              text: `@${stickerText.trim().replace(/^@/, '')}`,
            });
            setOpenSheet(null);
          }}
        >
          Bahsetmeyi ekle
        </Button>
      </BottomSheet>

      {/* Ortak Paylaşım (Katkıda Bulunanlar — Takip Ettiklerinden Seç) */}
      <BottomSheet
        open={openSheet === 'collab'}
        onClose={() => setOpenSheet(null)}
        title="Katkıda bulunan davet et"
      >
        <p className="field-hint">
          Takip ettiğin kişilerden birini seç. Davet bildirim kutusuna düşer; onaylarsa
          gönderi ortak paylaşım olarak her iki profilde yayınlanır.
        </p>

        <input
          type="search"
          className="field-input"
          style={{ minHeight: 42, padding: '8px 12px' }}
          placeholder="Takip ettiklerinde ara..."
          value={collabSearchQuery}
          onChange={(e) => setCollabSearchQuery(e.target.value)}
        />

        {filteredFollowingForCollab.length === 0 ? (
          <p className="auth-subtitle" style={{ textAlign: 'center', padding: '16px 0' }}>
            Ortak paylaşım için önce bir kullanıcıyı takip etmelisin.
          </p>
        ) : (
          <div className="sheet-menu-list">
            {filteredFollowingForCollab.map((person) => {
              const selected = invitedCollaborators.some((c) => c.id === person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  className="sheet-menu-item"
                  style={{
                    justifyContent: 'space-between',
                    backgroundColor: selected ? 'var(--mecnun-light-glacier)' : undefined,
                    borderColor: selected ? 'var(--mecnun-pale-sky)' : undefined,
                  }}
                  onClick={() => toggleCollaborator(person)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <RekaAvatar
                      src={person.resolvedAvatarUrl}
                      displayName={person.display_name}
                      username={person.username}
                      size={38}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        @{person.username}
                      </div>
                      <div className="field-hint">{person.display_name}</div>
                    </div>
                  </div>
                  {selected && <Check size={18} color="#2F6E62" />}
                </button>
              );
            })}
          </div>
        )}

        <Button variant="primary" onClick={() => setOpenSheet(null)}>
          Tamam ({invitedCollaborators.length})
        </Button>
      </BottomSheet>

      {/* Kişileri etiketle */}
      <BottomSheet
        open={openSheet === 'tags'}
        onClose={() => setOpenSheet(null)}
        title="Kişileri etiketle"
      >
        <input
          type="search"
          className="field-input"
          style={{ minHeight: 42, padding: '8px 12px' }}
          placeholder="Kullanıcı adı ara..."
          value={tagSearchQuery}
          onChange={(e) => setTagSearchQuery(e.target.value)}
        />
        <div className="sheet-menu-list">
          {tagSearchResults.map((person) => {
            const selected = taggedUsers.some((t) => t.id === person.id);
            return (
              <button
                key={person.id}
                type="button"
                className="sheet-menu-item"
                style={{
                  justifyContent: 'space-between',
                  backgroundColor: selected ? 'var(--mecnun-light-glacier)' : undefined,
                }}
                onClick={() => toggleTaggedUser(person)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <RekaAvatar
                    src={person.resolvedAvatarUrl}
                    displayName={person.display_name}
                    username={person.username}
                    size={36}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      @{person.username}
                    </div>
                    <div className="field-hint">{person.display_name}</div>
                  </div>
                </div>
                {selected && <Check size={18} color="#2F6E62" />}
              </button>
            );
          })}
        </div>
        <Button variant="primary" onClick={() => setOpenSheet(null)}>
          Tamam ({taggedUsers.length})
        </Button>
      </BottomSheet>

      {/* Konum ekle */}
      <BottomSheet
        open={openSheet === 'location'}
        onClose={() => setOpenSheet(null)}
        title="Konum ekle"
      >
        <TextField
          label="Konum"
          placeholder="Örn. İstanbul, Kadıköy"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
        <Button variant="primary" onClick={() => setOpenSheet(null)}>
          Kaydet
        </Button>
      </BottomSheet>

      {/* Anket ekle */}
      <BottomSheet
        open={openSheet === 'poll'}
        onClose={() => setOpenSheet(null)}
        title="Gönderiye anket ekle"
      >
        <TextField
          label="Soru"
          placeholder="Örn. Hangi kare daha iyi?"
          value={pollQuestion}
          onChange={(e) => setPollQuestion(e.target.value)}
        />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <TextField
            label="Seçenek 1"
            value={pollOptionA}
            onChange={(e) => setPollOptionA(e.target.value)}
          />
          <TextField
            label="Seçenek 2"
            value={pollOptionB}
            onChange={(e) => setPollOptionB(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {pollQuestion && (
            <Button
              variant="secondary"
              onClick={() => {
                setPollQuestion('');
                setOpenSheet(null);
              }}
            >
              Kaldır
            </Button>
          )}
          <Button variant="primary" onClick={() => setOpenSheet(null)}>
            Kaydet
          </Button>
        </div>
      </BottomSheet>

      {/* İstem ekle */}
      <BottomSheet
        open={openSheet === 'prompt'}
        onClose={() => setOpenSheet(null)}
        title="İstem ekle"
      >
        <TextField
          label="İstem metni"
          placeholder="Örn. Hafta sonundan tek bir kare..."
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
        />
        <div style={{ display: 'flex', gap: 10 }}>
          {promptText && (
            <Button
              variant="secondary"
              onClick={() => {
                setPromptText('');
                setOpenSheet(null);
              }}
            >
              Kaldır
            </Button>
          )}
          <Button variant="primary" onClick={() => setOpenSheet(null)}>
            Kaydet
          </Button>
        </div>
      </BottomSheet>
    </MainLayout>
  );
}
