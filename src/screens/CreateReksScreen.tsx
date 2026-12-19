import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  AtSign,
  Ban,
  BarChart2,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Film,
  Gauge,
  MapPin,
  MessageCircleQuestion,
  MessageSquareOff,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Sliders,
  SmilePlus,
  Sparkles,
  Trash2,
  Undo2,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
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
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import { TextField } from '../components/TextField';
import { notifyAudioStarted, registerAudioPlayer } from '../services/messagingRealtime';
import {
  extractMentionedUsernames,
  notifyMentionedUsersInDm,
} from '../services/messagingService';
import {
  createPostWithMedia,
  fetchProfileConnections,
  searchProfiles,
  searchProfilesForMention,
  uploadReksCoverBlob,
} from '../services/socialService';
import type { NoteMusicTrack } from '../types/messaging';
import type {
  FollowConnectionUser,
  MediaFilterName,
  PostExtras,
  PostOverlayItem,
  ProfileSummary,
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
import { encodeMusicLabel } from '../utils/musicCodec';
import {
  loadDeviceGalleryFile,
  type DeviceGalleryItem,
} from '../utils/nativeGallery';

type ReksStage = 'picker' | 'preview' | 'timeline' | 'publish';
type TextEditorTab = 'font' | 'color' | 'animation' | 'effect';
type TimelineSubPanel = 'none' | 'filters' | 'speed';

const BG_STYLE_CYCLE: StoryTextBgStyle[] = ['none', 'solid', 'translucent', 'inverted'];
const ALIGN_CYCLE: Array<'left' | 'center' | 'right'> = ['center', 'left', 'right'];
const QUICK_EMOJIS = ['🔥', '❤️', '😂', '✨', '🤍', '💫', '🌙', '🎵', '🎬', '🫶', '🦋', '⚡'];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const MAX_REKS_SIZE_BYTES = 80 * 1024 * 1024; // 80 MB üstü dosya yüklenemez

interface ReksEditSnapshot {
  filterName: MediaFilterName;
  overlays: PostOverlayItem[];
  trimStart: number;
  trimEnd: number;
  playbackRate: number;
  mutedOriginalAudio: boolean;
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function CreateReksScreen() {
  const { user, profile } = useAuth();
  const creatorStudioUnlocked = hasCreatorFeatures(profile);
  const availableMediaFilters = getMediaFiltersForUser(creatorStudioUnlocked);
  const availableStoryFonts = getStoryFontsForUser(creatorStudioUnlocked);
  const availableStoryColors = getStoryColorsForUser(creatorStudioUnlocked);
  const availableStoryEffects = getStoryTextEffectsForUser(creatorStudioUnlocked);
  const navigate = useNavigate();

  const [stage, setStage] = useState<ReksStage>('picker');

  // Seçilen video
  const [videoFile, setVideoFile] = useState<File | Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(10);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [filmstripFrames, setFilmstripFrames] = useState<string[]>([]);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const coverBlobRef = useRef<Blob | null>(null);
  const [busyNativeKey, setBusyNativeKey] = useState<string | null>(null);

  // Düzenleme durumu
  const [filterName, setFilterName] = useState<MediaFilterName>('none');
  const [filterBackup, setFilterBackup] = useState<MediaFilterName>('none');
  const [overlays, setOverlays] = useState<PostOverlayItem[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(10);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [mutedOriginalAudio, setMutedOriginalAudio] = useState<boolean>(false);
  const [coverTime, setCoverTime] = useState<number>(0);

  // Geri al / Yinele (Timeline editör)
  const [undoStack, setUndoStack] = useState<ReksEditSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<ReksEditSnapshot[]>([]);

  // Müzik
  const [selectedMusicTrack, setSelectedMusicTrack] = useState<NoteMusicTrack | null>(null);
  const [musicLabel, setMusicLabel] = useState<string>('');
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);

  // Alt paneller / modallar
  const [timelineSubPanel, setTimelineSubPanel] = useState<TimelineSubPanel>('none');
  const [previewFiltersOpen, setPreviewFiltersOpen] = useState(false);
  const [coverSheetOpen, setCoverSheetOpen] = useState(false);
  const [openSheet, setOpenSheet] = useState<
    | null
    | 'music'
    | 'stickers'
    | 'sticker_location'
    | 'sticker_poll'
    | 'sticker_mention'
    | 'collab'
    | 'tags'
    | 'poll'
    | 'prompt'
  >(null);

  // Zengin metin düzenleyici (Görsel 4 & Hikâye stüdyosu ile uyumlu)
  const [textEditorOpen, setTextEditorOpen] = useState(false);
  const [editingOverlayId, setEditingOverlayId] = useState<string | null>(null);
  const [textTab, setTextTab] = useState<TextEditorTab>('font');
  const [draftOverlayText, setDraftOverlayText] = useState('');
  const [draftOverlayCaret, setDraftOverlayCaret] = useState<number | null>(null);
  const [draftFontFamily, setDraftFontFamily] = useState<StoryFontFamily>('classic');
  const [draftFontSizePx, setDraftFontSizePx] = useState<number>(26);
  const [draftOverlayColor, setDraftOverlayColor] = useState('#F4F8FA');
  const [draftAlign, setDraftAlign] = useState<'left' | 'center' | 'right'>('center');
  const [draftEffect, setDraftEffect] = useState<StoryTextEffect>('none');
  const [draftAnimation, setDraftAnimation] = useState<StoryTextAnimation>('none');
  const [draftBgStyle, setDraftBgStyle] = useState<StoryTextBgStyle>('none');
  const [forceMentionBar, setForceMentionBar] = useState(false);

  // Çıkartma taslakları
  const [stickerText, setStickerText] = useState('');
  const [stickerPollA, setStickerPollA] = useState('Evet');
  const [stickerPollB, setStickerPollB] = useState('Hayır');
  const [mentionStickerResults, setMentionStickerResults] = useState<ProfileSummary[]>([]);

  // Aşama 3 — Gönderi paylaşımı ile birebir aynı özellikler
  const [caption, setCaption] = useState('');
  const [captionTextStyle, setCaptionTextStyle] = useState<CreatorInlineTextStyle>({});
  const [captionCaret, setCaptionCaret] = useState<number | null>(null);
  const [location, setLocation] = useState('');
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionA, setPollOptionA] = useState('Evet');
  const [pollOptionB, setPollOptionB] = useState('Hayır');
  const [promptText, setPromptText] = useState('');

  // Ortak paylaşım & Kişi etiketleme
  const [followingList, setFollowingList] = useState<FollowConnectionUser[]>([]);
  const [invitedCollaborators, setInvitedCollaborators] = useState<ProfileSummary[]>([]);
  const [taggedUsers, setTaggedUsers] = useState<ProfileSummary[]>([]);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [tagSearchResults, setTagSearchResults] = useState<ProfileSummary[]>([]);
  const [collabSearchQuery, setCollabSearchQuery] = useState('');

  // Yükleme
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLabel, setUploadLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const coverVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const bgAudioId = useId();
  const timelineTrackRef = useRef<HTMLDivElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);
  const draggingOverlayRef = useRef<string | null>(null);

  const takeSnapshot = useCallback(
    (): ReksEditSnapshot => ({
      filterName,
      overlays: overlays.map((o) => ({ ...o })),
      trimStart,
      trimEnd,
      playbackRate,
      mutedOriginalAudio,
    }),
    [filterName, overlays, trimStart, trimEnd, playbackRate, mutedOriginalAudio]
  );

  const pushUndoSnapshot = useCallback(() => {
    const snap = takeSnapshot();
    setUndoStack((prev) => [...prev.slice(-19), snap]);
    setRedoStack([]);
  }, [takeSnapshot]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, takeSnapshot()]);
    setUndoStack((u) => u.slice(0, -1));
    setFilterName(prevSnap.filterName);
    setOverlays(prevSnap.overlays);
    setTrimStart(prevSnap.trimStart);
    setTrimEnd(prevSnap.trimEnd);
    setPlaybackRate(prevSnap.playbackRate);
    setMutedOriginalAudio(prevSnap.mutedOriginalAudio);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, takeSnapshot()]);
    setRedoStack((r) => r.slice(0, -1));
    setFilterName(nextSnap.filterName);
    setOverlays(nextSnap.overlays);
    setTrimStart(nextSnap.trimStart);
    setTrimEnd(nextSnap.trimEnd);
    setPlaybackRate(nextSnap.playbackRate);
    setMutedOriginalAudio(nextSnap.mutedOriginalAudio);
  };

  // Temizlik
  useEffect(() => {
    return () => {
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current.src = '';
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (videoUrl && videoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  // Video karelerinden film şeridi ve kapak oluştur
  const extractFilmstripAndCover = useCallback((url: string) => {
    const probe = document.createElement('video');
    probe.src = url;
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = 'auto';

    probe.onloadedmetadata = async () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 10;
      const defaultCoverSec = dur >= 3 ? 3 : Math.max(0.1, dur * 0.5);
      setVideoDuration(dur);
      setTrimStart(0);
      setTrimEnd(dur);
      setCoverTime(defaultCoverSec);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Önce 3. saniyeden (video 3 sn'den kısaysa ortasından) düşük çözünürlüklü kapak görseli üret
      await new Promise<void>((resolve) => {
        const onCoverSeeked = () => {
          probe.removeEventListener('seeked', onCoverSeeked);
          try {
            const vw = probe.videoWidth || 360;
            const vh = probe.videoHeight || 640;
            const cw = 240;
            const ch = Math.max(240, Math.round((vh / vw) * cw));
            canvas.width = cw;
            canvas.height = ch;
            ctx.drawImage(probe, 0, 0, cw, ch);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.55);
            setCoverDataUrl(dataUrl);
            canvas.toBlob(
              (b) => {
                if (b) coverBlobRef.current = b;
                resolve();
              },
              'image/jpeg',
              0.55
            );
            return;
          } catch {
            // yoksay
          }
          resolve();
        };
        probe.addEventListener('seeked', onCoverSeeked, { once: true });
        try {
          probe.currentTime = defaultCoverSec;
        } catch {
          resolve();
        }
        setTimeout(resolve, 700);
      });

      const count = 8;
      const frames: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const target = Math.min(dur - 0.05, (dur / count) * i + 0.05);
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            probe.removeEventListener('seeked', onSeeked);
            try {
              const vw = probe.videoWidth || 360;
              const vh = probe.videoHeight || 640;
              canvas.width = 96;
              canvas.height = Math.max(96, Math.round((vh / vw) * 96));
              ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
              frames.push(canvas.toDataURL('image/jpeg', 0.55));
            } catch {
              // yoksay
            }
            resolve();
          };
          probe.addEventListener('seeked', onSeeked, { once: true });
          try {
            probe.currentTime = Math.max(0, target);
          } catch {
            resolve();
          }
          setTimeout(resolve, 450);
        });
      }

      if (frames.length > 0) {
        setFilmstripFrames(frames);
        setCoverDataUrl((prev) => prev || frames[0]);
      }
    };
  }, []);

  const acceptPickedVideo = async (file: File | Blob, previewObjectUrl?: string) => {
    setError(null);
    if (file.size > MAX_REKS_SIZE_BYTES) {
      setError('80 MB üstü dosyalar yüklenemez. Daha küçük boyutlu bir video seçebilirsin.');
      return;
    }

    // Android WebView content:// izinlerinin düzenleme sırasında düşmemesi için
    // dosya içeriğini hemen kararlı bir Blob/File kopyasına al
    let stableFile: File | Blob = file;
    try {
      const buf = await file.arrayBuffer();
      const mime =
        file.type && file.type !== 'application/octet-stream' ? file.type : 'video/mp4';
      const name = 'name' in file && file.name ? file.name : `reks_${Date.now()}.mp4`;
      stableFile = new File([buf], name, { type: mime });
    } catch {
      stableFile = file;
    }

    const nextUrl = previewObjectUrl || URL.createObjectURL(stableFile);
    setVideoFile(stableFile);
    setVideoUrl(nextUrl);
    setFilterName('none');
    setOverlays([]);
    setUndoStack([]);
    setRedoStack([]);
    setPlaybackRate(1);
    setMutedOriginalAudio(false);
    setIsPlaying(true);
    setStage('preview');
    extractFilmstripAndCover(nextUrl);
  };

  const handleNativeVideoPick = async (item: DeviceGalleryItem) => {
    const key = `${item.mediaType}:${item.id}`;
    if (busyNativeKey) return;
    if (item.mediaType !== 'video') {
      setError('Reks için lütfen bir video seç.');
      return;
    }
    setBusyNativeKey(key);
    setError(null);
    try {
      const loaded = await loadDeviceGalleryFile({
        id: item.id,
        mediaType: 'video',
      });
      await acceptPickedVideo(loaded.file, loaded.previewUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video yüklenemedi.');
    } finally {
      setBusyNativeKey(null);
    }
  };

  // Önizleme ve Timeline'da video oynatma hızı / kırpma döngüsü senkronizasyonu
  useEffect(() => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    vid.playbackRate = playbackRate;
    vid.muted = mutedOriginalAudio;
  }, [playbackRate, mutedOriginalAudio, stage]);

  useEffect(() => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    if (stage !== 'preview' && stage !== 'timeline') {
      vid.pause();
      return;
    }
    if (isPlaying && !textEditorOpen && openSheet !== 'music') {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, stage, textEditorOpen, openSheet]);

  // Eklenen arka plan müziğini önizleme ve timeline ile senkron çal
  useEffect(() => {
    const previewUrl = selectedMusicTrack?.previewUrl;
    const shouldPlay =
      Boolean(previewUrl) &&
      (stage === 'preview' || stage === 'timeline') &&
      isPlaying &&
      !textEditorOpen &&
      openSheet !== 'music';

    if (!shouldPlay) {
      bgAudioRef.current?.pause();
      return;
    }

    notifyAudioStarted(bgAudioId);
    if (!bgAudioRef.current) {
      bgAudioRef.current = new Audio();
      bgAudioRef.current.loop = true;
    }
    if (bgAudioRef.current.src !== previewUrl) {
      bgAudioRef.current.src = previewUrl!;
    }
    void bgAudioRef.current.play().catch(() => {});
  }, [selectedMusicTrack?.previewUrl, stage, isPlaying, textEditorOpen, openSheet, bgAudioId]);

  useEffect(() => {
    const unregister = registerAudioPlayer(bgAudioId, () => {
      bgAudioRef.current?.pause();
    });
    return () => {
      unregister();
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current.src = '';
      }
    };
  }, [bgAudioId]);

  // Ortak paylaşım listesi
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

  // @Bahset çıkartması araması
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

  const handleVideoTimeUpdate = () => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    const t = vid.currentTime;
    if (t >= trimEnd - 0.05 || t < trimStart - 0.1) {
      vid.currentTime = trimStart;
      setCurrentTime(trimStart);
      if (bgAudioRef.current && selectedMusicTrack?.previewUrl) {
        bgAudioRef.current.currentTime = 0;
      }
      return;
    }
    setCurrentTime(t);
  };

  const togglePlayPause = () => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    if (isPlaying) {
      vid.pause();
      setIsPlaying(false);
    } else {
      if (vid.currentTime < trimStart || vid.currentTime >= trimEnd - 0.1) {
        vid.currentTime = trimStart;
      }
      void vid.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleTimelineScrub = (clientX: number) => {
    const track = timelineTrackRef.current;
    const vid = previewVideoRef.current;
    if (!track || !vid || videoDuration <= 0) return;
    const rect = track.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetSec = Math.max(trimStart, Math.min(trimEnd, pct * videoDuration));
    vid.currentTime = targetSec;
    setCurrentTime(targetSec);
  };

  const addOverlay = (ov: Omit<PostOverlayItem, 'id'>) => {
    pushUndoSnapshot();
    const id = `reks-ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setOverlays((prev) => [...prev, { ...ov, id }]);
    setSelectedOverlayId(id);
  };

  const openNewTextEditor = () => {
    setEditingOverlayId(null);
    setDraftOverlayText('');
    setDraftOverlayCaret(0);
    setDraftFontFamily('classic');
    setDraftFontSizePx(26);
    setDraftOverlayColor('#F4F8FA');
    setDraftAlign('center');
    setDraftEffect('none');
    setDraftAnimation('none');
    setDraftBgStyle('none');
    setTextTab('font');
    setForceMentionBar(false);
    setPreviewFiltersOpen(false);
    setTimelineSubPanel('none');
    setTextEditorOpen(true);
    setTimeout(() => textAreaRef.current?.focus(), 60);
  };

  const openEditTextOverlay = (ov: PostOverlayItem) => {
    setEditingOverlayId(ov.id);
    setDraftOverlayText(ov.text || '');
    setDraftOverlayCaret((ov.text || '').length);
    setDraftFontFamily(ov.fontFamily || 'classic');
    setDraftFontSizePx(ov.fontSizePx || 26);
    setDraftOverlayColor(ov.color || '#F4F8FA');
    setDraftAlign(ov.align || 'center');
    setDraftEffect(ov.textEffect || 'none');
    setDraftAnimation(ov.textAnimation || 'none');
    setDraftBgStyle(ov.bgStyle || 'none');
    setTextTab('font');
    setForceMentionBar(false);
    setPreviewFiltersOpen(false);
    setTimelineSubPanel('none');
    setTextEditorOpen(true);
    setTimeout(() => textAreaRef.current?.focus(), 60);
  };

  const commitTextEditor = () => {
    const clean = draftOverlayText.trim();
    if (clean) {
      if (editingOverlayId) {
        pushUndoSnapshot();
        setOverlays((prev) =>
          prev.map((ov) =>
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
          )
        );
      } else {
        addOverlay({
          kind: 'text',
          x: 50,
          y: 44,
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
      pushUndoSnapshot();
      setOverlays((prev) => prev.filter((ov) => ov.id !== editingOverlayId));
    }
    setTextEditorOpen(false);
    setEditingOverlayId(null);
    setForceMentionBar(false);
  };

  const handleStagePointerMove = (clientX: number, clientY: number) => {
    if (!draggingOverlayRef.current || !stageContainerRef.current) return;
    const rect = stageContainerRef.current.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(10, Math.min(88, ((clientY - rect.top) / rect.height) * 100));
    const targetId = draggingOverlayRef.current;
    setOverlays((prev) =>
      prev.map((ov) => (ov.id === targetId ? { ...ov, x, y } : ov))
    );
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

  const handleSelectMusicTrack = (track: NoteMusicTrack) => {
    const label = track.title ? `${track.artist} · ${track.title}` : track.artist;
    setSelectedMusicTrack(track);
    setMusicLabel(label);
    setOpenSheet(null);
  };

  const captureCoverAt = (sec: number) => {
    setCoverTime(sec);
    const vid = coverVideoRef.current;
    if (!vid) return;
    vid.currentTime = sec;
    const onSeeked = () => {
      try {
        const canvas = document.createElement('canvas');
        const vw = vid.videoWidth || 360;
        const vh = vid.videoHeight || 640;
        canvas.width = 240;
        canvas.height = Math.max(240, Math.round((vh / vw) * 240));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          setCoverDataUrl(canvas.toDataURL('image/jpeg', 0.55));
          canvas.toBlob(
            (b) => {
              if (b) coverBlobRef.current = b;
            },
            'image/jpeg',
            0.55
          );
        }
      } catch {
        // yoksay
      }
    };
    vid.addEventListener('seeked', onSeeked, { once: true });
  };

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

  const filteredFollowingForCollab = followingList.filter((u) => {
    const q = collabSearchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.display_name.toLowerCase().includes(q)
    );
  });

  const handlePublish = async () => {
    if (!user || !videoFile || uploading) return;
    setError(null);
    setUploading(true);
    setUploadProgress(10);
    setUploadLabel('Reks videosu hazırlanıyor...');

    try {
      let uploadedCoverUrl: string | undefined;
      if (coverBlobRef.current) {
        setUploadLabel('Kapak görseli hazırlanıyor...');
        const cUrl = await uploadReksCoverBlob(user.id, coverBlobRef.current);
        if (cUrl) uploadedCoverUrl = cUrl;
      }

      const extras: PostExtras = {
        reks: {
          isReks: true,
          filterName,
          trimStart: Number(trimStart.toFixed(2)),
          trimEnd: Number(trimEnd.toFixed(2)),
          playbackRate,
          mutedOriginalAudio,
          overlays,
          coverTime: Number(coverTime.toFixed(2)),
          coverUrl: uploadedCoverUrl,
          durationSec: Number(Math.max(1, trimEnd - trimStart).toFixed(2)),
        },
      };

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

      const created = await createPostWithMedia({
        authorId: user.id,
        caption: styledCaption,
        location,
        commentsDisabled,
        isAiGenerated,
        musicLabel: selectedMusicTrack
          ? encodeMusicLabel(selectedMusicTrack)
          : musicLabel,
        extras,
        contentType: 'reel',
        collaboratorIds: invitedCollaborators.map((c) => c.id),
        taggedUserIds: taggedUsers.map((t) => t.id),
        mediaItems: [
          {
            file: videoFile,
            mediaType: 'video',
            aspectRatio: 'original',
          },
        ],
        onProgress: (pct, label) => {
          setUploadProgress(Math.max(12, pct));
          setUploadLabel(label.replace('Gönderi', 'Reks'));
        },
      });

      const mentionTexts = [caption, ...overlays.map((o) => o.text || '')].join(' ');
      const mentionNames = extractMentionedUsernames(mentionTexts);
      const notifyIds = [
        ...taggedUsers.map((t) => t.id),
        ...invitedCollaborators.map((c) => c.id),
      ];
      if (mentionNames.length > 0 || notifyIds.length > 0) {
        void notifyMentionedUsersInDm({
          senderId: user.id,
          usernames: mentionNames,
          userIds: notifyIds,
          sourceType: 'reks',
          contentId: created.id,
          previewText: caption.trim() || 'Yeni Reks videosu',
        });
      }

      navigate('/reels', {
        replace: true,
        state: { priorityPostId: created.id },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Reks paylaşılamadı. Bağlantını kontrol edip tekrar dene.'
      );
    } finally {
      setUploading(false);
    }
  };

  const activeFilter = getMediaFilter(filterName);
  const trimmedDuration = Math.max(1, trimEnd - trimStart);
  const playheadPct =
    videoDuration > 0 ? Math.max(0, Math.min(100, (currentTime / videoDuration) * 100)) : 0;
  const trimStartPct =
    videoDuration > 0 ? Math.max(0, Math.min(100, (trimStart / videoDuration) * 100)) : 0;
  const trimEndPct =
    videoDuration > 0 ? Math.max(0, Math.min(100, (trimEnd / videoDuration) * 100)) : 100;

  const renderVideoOverlays = (interactive: boolean) =>
    overlays.map((ov) => {
      const selected = interactive && selectedOverlayId === ov.id;
      return (
        <div
          key={ov.id}
          className="story-element-chip"
          style={{
            left: `${ov.x}%`,
            top: `${ov.y}%`,
            cursor: interactive ? 'move' : 'default',
            pointerEvents: interactive ? 'auto' : 'none',
            outline: selected ? '2px dashed #D9F1F7' : 'none',
            outlineOffset: 4,
            borderRadius: 12,
          }}
          onPointerDown={
            interactive
              ? (e) => {
                  e.stopPropagation();
                  draggingOverlayRef.current = ov.id;
                  setSelectedOverlayId(ov.id);
                }
              : undefined
          }
          onClick={
            interactive
              ? (e) => {
                  e.stopPropagation();
                  setSelectedOverlayId(ov.id);
                }
              : undefined
          }
          onDoubleClick={
            interactive
              ? (e) => {
                  e.stopPropagation();
                  if (ov.kind === 'text') openEditTextOverlay(ov);
                }
              : undefined
          }
        >
          {ov.kind === 'text' ? (
            <div
              className={getStoryAnimationClass(ov.textAnimation)}
              style={buildStoryTextStyle(ov)}
            >
              {ov.text}
            </div>
          ) : ov.kind === 'emoji' ? (
            <div style={{ fontSize: '2.5rem', lineHeight: 1 }}>{ov.text}</div>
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
          ) : (
            <div className="story-sticker-pill">
              {ov.kind === 'location' && <MapPin size={14} />}
              {ov.kind === 'time' && <Clock size={14} />}
              <span>
                {ov.kind === 'mention'
                  ? `@${(ov.text || '').replace(/^@/, '')}`
                  : ov.text}
              </span>
            </div>
          )}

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
                  pushUndoSnapshot();
                  setOverlays((prev) => prev.filter((x) => x.id !== ov.id));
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
    });

  const reksSwipe = useHorizontalSwipeNav({
    enabled: stage === 'picker' && !uploading,
    onSwipeToRightPage: () => navigate('/home', { state: { swipeEnter: 'from-right' } }),
    rightPageLabel: 'Ana menü →',
  });

  return (
    <MainLayout hideBottomNav>
      {/* Gizli video seçiciler */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void acceptPickedVideo(f);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraVideoInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void acceptPickedVideo(f);
          e.target.value = '';
        }}
      />

      {/* =====================================================================
          AŞAMA 1 — GALERİDEN REKS VİDEOSU SEÇİMİ (Görsel 1)
         ===================================================================== */}
      {stage === 'picker' && (
        <>
          {reksSwipe.activeHint && (
            <div
              className={`reka-swipe-edge-pill reka-swipe-edge-pill--${reksSwipe.activeHint.side} ${
                reksSwipe.activeHint.ready ? 'reka-swipe-edge-pill--ready' : ''
              }`}
              aria-hidden="true"
            >
              {reksSwipe.activeHint.label}
            </div>
          )}
          <div
            className={`reks-studio-picker reka-swipe-stage ${reksSwipe.swipeClassName}`}
            style={reksSwipe.swipeStyle}
          >
          <header className="reks-dark-topbar">
            <button
              type="button"
              className="reks-dark-icon-btn"
              onClick={() => navigate(-1)}
              aria-label="Kapat"
            >
              <X size={24} />
            </button>
            <h1 className="reks-dark-title">Yeni Reks videosu</h1>
            <button
              type="button"
              className="reks-dark-next-chip"
              disabled={!videoFile}
              onClick={() => videoFile && setStage('preview')}
            >
              İleri
            </button>
          </header>

          {error && (
            <div style={{ padding: '10px 14px 0' }}>
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          {/* Hızlı video seçme bannerı */}
          <div className="reks-picker-quick-strip">
            <button
              type="button"
              className="reks-picker-pill-btn"
              onClick={() => videoInputRef.current?.click()}
            >
              <Film size={16} />
              <span>Videolardan Seç</span>
            </button>
            <button
              type="button"
              className="reks-picker-pill-btn"
              onClick={() => cameraVideoInputRef.current?.click()}
            >
              <Play size={15} />
              <span>Kamera ile Kaydet</span>
            </button>
          </div>

          <InlineDeviceGalleryGrid
            mode="single"
            includeVideos
            videosOnly
            darkTheme
            busyItemId={busyNativeKey}
            gridClassName="reka-inline-gallery-grid--reks"
            onSelectNativeItem={(item) => void handleNativeVideoPick(item)}
            onCameraCapture={() => cameraVideoInputRef.current?.click()}
            onSystemGalleryFallback={() => videoInputRef.current?.click()}
          />

          {/* Alt Gönderi / Hikâye / Reks Geçiş Hapı */}
          <div className="composer-mode-switcher composer-mode-switcher--dark" role="tablist">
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
              aria-selected="false"
              className="composer-mode-btn"
              onClick={() => navigate('/create/story')}
            >
              HİKÂYE
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="composer-mode-btn composer-mode-btn--active"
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
          AŞAMA 2A — TAM EKRAN REKS ÖNİZLEME & HIZLI ARAÇLAR (Görsel 2)
         ===================================================================== */}
      {stage === 'preview' && videoUrl && (
        <div className="reks-editor-root">
          <div
            ref={stageContainerRef}
            className="reks-preview-stage"
            onPointerMove={(e) => handleStagePointerMove(e.clientX, e.clientY)}
            onPointerUp={() => {
              draggingOverlayRef.current = null;
            }}
            onClick={() => {
              setSelectedOverlayId(null);
              if (!textEditorOpen && !previewFiltersOpen) {
                togglePlayPause();
              }
            }}
          >
            <video
              ref={previewVideoRef}
              src={videoUrl}
              className="reks-preview-video"
              autoPlay
              loop
              playsInline
              muted={mutedOriginalAudio}
              onTimeUpdate={handleVideoTimeUpdate}
              style={{ filter: activeFilter.cssFilter }}
            />
            {activeFilter.overlayTint && (
              <div
                className="reks-filter-tint"
                style={{ backgroundColor: activeFilter.overlayTint }}
              />
            )}

            {/* Üst sol Kapat + Üst orta Müzik etiketi */}
            {!textEditorOpen && (
              <>
                <button
                  type="button"
                  className="reks-floating-close"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStage('picker');
                  }}
                  aria-label="Video seçimine dön"
                >
                  <X size={22} />
                </button>

                {musicLabel && (
                  <button
                    type="button"
                    className="story-studio-music-pill"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenSheet('music');
                    }}
                  >
                    <Music2 size={13} aria-hidden="true" />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {musicLabel}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  className="reks-floating-mute"
                  onClick={(e) => {
                    e.stopPropagation();
                    pushUndoSnapshot();
                    setMutedOriginalAudio((m) => !m);
                  }}
                  aria-label={mutedOriginalAudio ? 'Video sesini aç' : 'Video sesini kapat'}
                >
                  {mutedOriginalAudio ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
              </>
            )}

            {/* Duraklatıldı simgesi */}
            {!isPlaying && !textEditorOpen && (
              <div className="reks-center-play-indicator" aria-hidden="true">
                <Play size={34} fill="#FFFFFF" color="#FFFFFF" />
              </div>
            )}

            {/* Sürüklenebilir Metin & Çıkartmalar */}
            {!textEditorOpen && renderVideoOverlays(true)}

            {/* Alt Hızlı Araç Çubuğu (Görsel 2: Ses · Metin · Çıkartmalar · Filtreler) */}
            {!textEditorOpen && !previewFiltersOpen && (
              <div
                className="reks-quick-tools-row"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className={`reks-tool-tile ${musicLabel ? 'reks-tool-tile--active' : ''}`}
                  onClick={() => setOpenSheet('music')}
                >
                  <span className="reks-tool-tile-box">
                    <Music2 size={20} />
                  </span>
                  <span>Ses</span>
                </button>
                <button
                  type="button"
                  className="reks-tool-tile"
                  onClick={openNewTextEditor}
                >
                  <span className="reks-tool-tile-box">
                    <strong style={{ fontSize: '0.95rem' }}>Aa</strong>
                  </span>
                  <span>Metin</span>
                </button>
                <button
                  type="button"
                  className="reks-tool-tile"
                  onClick={() => setOpenSheet('stickers')}
                >
                  <span className="reks-tool-tile-box">
                    <SmilePlus size={20} />
                  </span>
                  <span>Çıkartmalar</span>
                </button>
                <button
                  type="button"
                  className={`reks-tool-tile ${
                    filterName !== 'none' ? 'reks-tool-tile--active' : ''
                  }`}
                  onClick={() => {
                    setFilterBackup(filterName);
                    setPreviewFiltersOpen(true);
                  }}
                >
                  <span className="reks-tool-tile-box">
                    <Sparkles size={20} />
                  </span>
                  <span>Filtreler</span>
                </button>
              </div>
            )}

            {/* Önizleme Filtre Çekmecesi (Görsel 7 & 8) */}
            {!textEditorOpen && previewFiltersOpen && (
              <div
                className="reks-filter-sheet"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="reks-filter-cards-row">
                  {availableMediaFilters.map((f) => {
                    const active = filterName === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        className={`reks-filter-card ${
                          active ? 'reks-filter-card--active' : ''
                        }`}
                        onClick={() => setFilterName(f.id)}
                      >
                        <div className="reks-filter-card-thumb">
                          {filmstripFrames[0] ? (
                            <img
                              src={filmstripFrames[0]}
                              alt={f.label}
                              style={{ filter: f.cssFilter }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                background: f.swatchGradient,
                              }}
                            />
                          )}
                          {f.overlayTint && (
                            <span
                              style={{
                                position: 'absolute',
                                inset: 0,
                                backgroundColor: f.overlayTint,
                              }}
                            />
                          )}
                        </div>
                        <span>{f.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="reks-filter-sheet-footer">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterName(filterBackup);
                      setPreviewFiltersOpen(false);
                    }}
                  >
                    İptal
                  </button>
                  <strong>Filtreler</strong>
                  <button
                    type="button"
                    onClick={() => {
                      if (filterBackup !== filterName) pushUndoSnapshot();
                      setPreviewFiltersOpen(false);
                    }}
                  >
                    Bitti
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Alt Aksiyon Çubuğu (Görsel 2: Videoyu düzenle | İleri →) */}
          {!textEditorOpen && !previewFiltersOpen && (
            <div className="reks-preview-bottom-bar">
              <button
                type="button"
                className="reks-edit-video-pill"
                onClick={() => {
                  setTimelineSubPanel('none');
                  setStage('timeline');
                }}
              >
                <Sliders size={16} />
                <span>Videoyu düzenle</span>
              </button>

              <button
                type="button"
                className="reks-next-primary-pill"
                onClick={() => {
                  setIsPlaying(false);
                  setStage('publish');
                }}
              >
                <span>İleri</span>
                <ArrowRight size={17} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          AŞAMA 2B — ZAMAN ÇİZELGESİ VİDEO DÜZENLEYİCİ (Görsel 3, 6, 7, 8)
         ===================================================================== */}
      {stage === 'timeline' && videoUrl && (
        <div className="reks-timeline-root">
          <header className="reks-timeline-topbar">
            <button
              type="button"
              className="reks-dark-circle-btn"
              onClick={() => {
                setTimelineSubPanel('none');
                setStage('preview');
              }}
              aria-label="Önizlemeye dön"
            >
              <ChevronDown size={22} />
            </button>
            <span className="reks-timeline-heading">Videoyu düzenle</span>
            <button
              type="button"
              className="reks-dark-circle-btn"
              onClick={() => {
                setIsPlaying(false);
                setStage('publish');
              }}
              aria-label="Paylaşım adımına geç"
            >
              <ArrowRight size={20} />
            </button>
          </header>

          {/* Ortalanmış Dikey Video Önizleme */}
          <div className="reks-timeline-preview-area">
            <div
              ref={stageContainerRef}
              className="reks-timeline-video-card"
              onPointerMove={(e) => handleStagePointerMove(e.clientX, e.clientY)}
              onPointerUp={() => {
                draggingOverlayRef.current = null;
              }}
              onClick={() => togglePlayPause()}
            >
              <video
                ref={previewVideoRef}
                src={videoUrl}
                autoPlay
                loop
                playsInline
                muted={mutedOriginalAudio}
                onTimeUpdate={handleVideoTimeUpdate}
                style={{ filter: activeFilter.cssFilter }}
              />
              {activeFilter.overlayTint && (
                <div
                  className="reks-filter-tint"
                  style={{ backgroundColor: activeFilter.overlayTint }}
                />
              )}
              {renderVideoOverlays(false)}
            </div>
          </div>

          {/* Oynat / Süre / Geri Al & Yinele (Görsel 3) */}
          <div className="reks-timeline-transport">
            <button
              type="button"
              className="reks-dark-circle-btn reks-dark-circle-btn--sm"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Duraklat' : 'Oynat'}
            >
              {isPlaying ? <Pause size={17} /> : <Play size={17} />}
            </button>

            <span className="reks-timeline-clock">
              {formatSec(Math.max(0, currentTime - trimStart))} / {formatSec(trimmedDuration)}
            </span>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="reks-dark-circle-btn reks-dark-circle-btn--sm"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Geri al"
              >
                <Undo2 size={16} />
              </button>
              <button
                type="button"
                className="reks-dark-circle-btn reks-dark-circle-btn--sm"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Yinele"
              >
                <Redo2 size={16} />
              </button>
            </div>
          </div>

          {/* Zaman Çizelgesi + Kırpma + Ses / Metin Katmanları */}
          <div className="reks-timeline-tracks-wrap">
            <div className="reks-timeline-ruler">
              <span>0s</span>
              <span>{Math.round(videoDuration * 0.25)}s</span>
              <span>{Math.round(videoDuration * 0.5)}s</span>
              <span>{Math.round(videoDuration * 0.75)}s</span>
              <span>{Math.round(videoDuration)}s</span>
            </div>

            <div
              ref={timelineTrackRef}
              className="reks-filmstrip-track"
              onClick={(e) => handleTimelineScrub(e.clientX)}
            >
              <div className="reks-filmstrip-frames">
                {(filmstripFrames.length > 0
                  ? filmstripFrames
                  : Array.from({ length: 8 }).map(() => '')
                ).map((src, idx) =>
                  src ? (
                    <img
                      key={idx}
                      src={src}
                      alt=""
                      style={{ filter: activeFilter.cssFilter }}
                    />
                  ) : (
                    <div key={idx} className="reks-filmstrip-placeholder" />
                  )
                )}
              </div>

              {/* Kırpma aralığı vurgusu */}
              <div
                className="reks-trim-window"
                style={{
                  left: `${trimStartPct}%`,
                  width: `${Math.max(6, trimEndPct - trimStartPct)}%`,
                }}
              />

              {/* Oynatma çubuğu (Playhead) */}
              <div
                className="reks-playhead-line"
                style={{ left: `${playheadPct}%` }}
              />
            </div>

            {/* Kırpma ince ayar sürgüleri */}
            <div className="reks-trim-sliders-row">
              <label>
                <span>Başlangıç: {formatSec(trimStart)}</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, trimEnd - 1)}
                  step={0.1}
                  value={trimStart}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setTrimStart(nextStart);
                    if (previewVideoRef.current) {
                      previewVideoRef.current.currentTime = nextStart;
                      setCurrentTime(nextStart);
                    }
                  }}
                />
              </label>
              <label>
                <span>Bitiş: {formatSec(trimEnd)}</span>
                <input
                  type="range"
                  min={Math.min(videoDuration, trimStart + 1)}
                  max={videoDuration}
                  step={0.1}
                  value={trimEnd}
                  onChange={(e) => {
                    const nextEnd = Number(e.target.value);
                    setTrimEnd(nextEnd);
                  }}
                />
              </label>
            </div>

            {/* + Ses ekle / + Metin ekle katman şeritleri (Görsel 3 & 6) */}
            {timelineSubPanel === 'none' && (
              <div className="reks-layer-rows">
                <button
                  type="button"
                  className={`reks-layer-row ${musicLabel ? 'reks-layer-row--filled' : ''}`}
                  onClick={() => setOpenSheet('music')}
                >
                  {musicLabel ? <Music2 size={15} /> : <Plus size={16} />}
                  <span>{musicLabel || 'Ses ekle'}</span>
                </button>

                <button
                  type="button"
                  className={`reks-layer-row ${
                    overlays.some((o) => o.kind === 'text') ? 'reks-layer-row--filled' : ''
                  }`}
                  onClick={openNewTextEditor}
                >
                  <Plus size={16} />
                  <span>
                    {overlays.filter((o) => o.kind === 'text').length > 0
                      ? `Metin (${overlays.filter((o) => o.kind === 'text').length}) · Yeni ekle`
                      : 'Metin ekle'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Alt Araçlar veya Filtre / Hız Çekmecesi */}
          {timelineSubPanel === 'filters' ? (
            <div className="reks-filter-sheet reks-filter-sheet--inline">
              <div className="reks-filter-cards-row">
                {availableMediaFilters.map((f) => {
                  const active = filterName === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`reks-filter-card ${
                        active ? 'reks-filter-card--active' : ''
                      }`}
                      onClick={() => setFilterName(f.id)}
                    >
                      <div className="reks-filter-card-thumb">
                        {filmstripFrames[0] ? (
                          <img
                            src={filmstripFrames[0]}
                            alt={f.label}
                            style={{ filter: f.cssFilter }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '100%',
                              height: '100%',
                              background: f.swatchGradient,
                            }}
                          />
                        )}
                        {f.overlayTint && (
                          <span
                            style={{
                              position: 'absolute',
                              inset: 0,
                              backgroundColor: f.overlayTint,
                            }}
                          />
                        )}
                      </div>
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="reks-filter-sheet-footer">
                <button
                  type="button"
                  onClick={() => {
                    setFilterName(filterBackup);
                    setTimelineSubPanel('none');
                  }}
                >
                  İptal
                </button>
                <strong>Filtreler</strong>
                <button
                  type="button"
                  onClick={() => {
                    if (filterBackup !== filterName) pushUndoSnapshot();
                    setTimelineSubPanel('none');
                  }}
                >
                  Bitti
                </button>
              </div>
            </div>
          ) : timelineSubPanel === 'speed' ? (
            <div className="reks-filter-sheet reks-filter-sheet--inline">
              <div className="reks-speed-pills-row">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`reks-speed-pill ${
                      playbackRate === sp ? 'reks-speed-pill--active' : ''
                    }`}
                    onClick={() => {
                      pushUndoSnapshot();
                      setPlaybackRate(sp);
                    }}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
              <div className="reks-filter-sheet-footer">
                <button
                  type="button"
                  onClick={() => {
                    setPlaybackRate(1);
                    setTimelineSubPanel('none');
                  }}
                >
                  Sıfırla
                </button>
                <strong>Oynatma Hızı</strong>
                <button type="button" onClick={() => setTimelineSubPanel('none')}>
                  Bitti
                </button>
              </div>
            </div>
          ) : (
            <div className="reks-timeline-bottom-tools">
              <button
                type="button"
                className={`reks-tool-tile ${musicLabel ? 'reks-tool-tile--active' : ''}`}
                onClick={() => setOpenSheet('music')}
              >
                <span className="reks-tool-tile-box">
                  <Music2 size={19} />
                </span>
                <span>Ses</span>
              </button>
              <button
                type="button"
                className="reks-tool-tile"
                onClick={openNewTextEditor}
              >
                <span className="reks-tool-tile-box">
                  <strong style={{ fontSize: '0.92rem' }}>Aa</strong>
                </span>
                <span>Metin</span>
              </button>
              <button
                type="button"
                className="reks-tool-tile"
                onClick={() => setOpenSheet('stickers')}
              >
                <span className="reks-tool-tile-box">
                  <SmilePlus size={19} />
                </span>
                <span>Çıkartma</span>
              </button>
              <button
                type="button"
                className={`reks-tool-tile ${
                  filterName !== 'none' ? 'reks-tool-tile--active' : ''
                }`}
                onClick={() => {
                  setFilterBackup(filterName);
                  setTimelineSubPanel('filters');
                }}
              >
                <span className="reks-tool-tile-box">
                  <Sparkles size={19} />
                </span>
                <span>Filtreler</span>
              </button>
              <button
                type="button"
                className={`reks-tool-tile ${
                  playbackRate !== 1 ? 'reks-tool-tile--active' : ''
                }`}
                onClick={() => setTimelineSubPanel('speed')}
              >
                <span className="reks-tool-tile-box">
                  <Gauge size={19} />
                </span>
                <span>{playbackRate}x Hız</span>
              </button>
              <button
                type="button"
                className={`reks-tool-tile ${
                  mutedOriginalAudio ? 'reks-tool-tile--active' : ''
                }`}
                onClick={() => {
                  pushUndoSnapshot();
                  setMutedOriginalAudio((m) => !m);
                }}
              >
                <span className="reks-tool-tile-box">
                  {mutedOriginalAudio ? <VolumeX size={19} /> : <Volume2 size={19} />}
                </span>
                <span>{mutedOriginalAudio ? 'Sessiz' : 'Video Sesi'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          ZENGİN METİN DÜZENLEYİCİ KATMANI (Görsel 4 — Preview & Timeline ortak)
         ===================================================================== */}
      {textEditorOpen && (
        <div
          className="story-text-editor-overlay"
          style={{ position: 'fixed', inset: 0, zIndex: 90 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="story-text-editor-top">
            <span />
            <button
              type="button"
              className="story-text-done-btn"
              onClick={commitTextEditor}
            >
              Bitti
            </button>
          </div>

          <div className="story-size-slider-wrap">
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

          <div className="story-text-editor-bottom">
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
                  className="story-color-tool-btn"
                  onClick={() => colorInputRef.current?.click()}
                  aria-label="Özel renk seç"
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
                  <AlignLeft size={18} />
                ) : draftAlign === 'right' ? (
                  <AlignRight size={18} />
                ) : (
                  <AlignCenter size={18} />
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
                <AtSign size={15} />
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
                <MapPin size={15} />
                <span>Konum</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          AŞAMA 3 — YENİ REKS VİDEOSU PAYLAŞIM EKRANI (Görsel 9 + Gönderi ile birebir ayarlar)
         ===================================================================== */}
      {stage === 'publish' && videoUrl && (
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
          <header className="top-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="icon-back-btn"
                onClick={() => {
                  setIsPlaying(true);
                  setStage('preview');
                }}
                disabled={uploading}
                aria-label="Düzenlemeye dön"
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: '1.08rem',
                }}
              >
                Yeni Reks Videosu
              </span>
            </div>
          </header>

          <div
            style={{
              flex: 1,
              padding: '14px 14px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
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

            {/* Dikey 9:16 Reks Kapak & Önizleme Kartı (Görsel 9) */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div className="reks-publish-cover-card">
                {coverDataUrl ? (
                  <img
                    src={coverDataUrl}
                    alt="Reks kapak önizlemesi"
                    style={{ filter: activeFilter.cssFilter }}
                  />
                ) : (
                  <video
                    src={videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    style={{ filter: activeFilter.cssFilter }}
                  />
                )}
                {activeFilter.overlayTint && (
                  <div
                    className="reks-filter-tint"
                    style={{ backgroundColor: activeFilter.overlayTint }}
                  />
                )}
                <button
                  type="button"
                  className="reks-cover-top-badge"
                  onClick={() => {
                    setIsPlaying(true);
                    setStage('preview');
                  }}
                >
                  Önizleme
                </button>
                <button
                  type="button"
                  className="reks-cover-bottom-btn"
                  onClick={() => setCoverSheetOpen(true)}
                  disabled={uploading}
                >
                  Kapağı düzenle
                </button>
              </div>
            </div>

            {/* Açıklama alanı (@bahset ve #etiket destekli + İçerik Üreticisi yazı stili) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {creatorStudioUnlocked && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Reks Açıklaması
                  </span>
                  <CreatorTextStyleTrigger
                    enabled={creatorStudioUnlocked}
                    styleValue={captionTextStyle}
                    onChange={setCaptionTextStyle}
                    sampleText={caption}
                    title="Reks Açıklaması Yazı Stili, Renk & Efekt"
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
                placeholder="Bir açıklama yaz ve konu etiketleri ekle... (@kullaniciadi, #etiket)"
                value={caption}
                onChange={(e) => {
                  setCaption(e.target.value);
                  setCaptionCaret(e.target.selectionStart);
                }}
                onSelect={(e) => setCaptionCaret(e.currentTarget.selectionStart)}
                disabled={uploading}
              />
            </div>

            {/* Gönderi paylaşımı ile birebir aynı hızlı Anket & İstem düğmeleri */}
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

            {/* Ayar Satırları — Gönderi paylaşımı ile birebir aynı */}
            <div
              style={{
                borderRadius: 'var(--radius-lg)',
                backgroundColor: '#FAFCFD',
                border: '1px solid var(--mecnun-pearl-gray)',
                overflow: 'hidden',
              }}
            >
              {/* Ortak Reks Paylaşımı / Katkıda Bulunanlar */}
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.82rem',
                    color: 'var(--mecnun-smoke-blue-gray)',
                  }}
                >
                  {invitedCollaborators.length > 0
                    ? invitedCollaborators.map((c) => `@${c.username}`).join(', ')
                    : 'Ortak Reks'}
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.82rem',
                    color: 'var(--mecnun-smoke-blue-gray)',
                  }}
                >
                  {taggedUsers.length > 0 ? `${taggedUsers.length} kişi` : ''}
                  <ChevronRight size={18} aria-hidden="true" />
                </span>
              </button>

              {/* AI etiketi ekle */}
              <label className="publish-setting-row" style={{ cursor: 'pointer' }}>
                <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 12 }}>
                  <Sparkles
                    size={20}
                    style={{ marginTop: 2, flexShrink: 0 }}
                    aria-hidden="true"
                  />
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
                <strong>Ortak Reks daveti:</strong>{' '}
                {invitedCollaborators.map((c) => `@${c.username}`).join(', ')} kişisinin
                bildirim kutusuna istek düşecek; onayladığında Reks her iki profilde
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

      {/* Kapak Karesi Seçici */}
      <BottomSheet
        open={coverSheetOpen && Boolean(videoUrl)}
        onClose={() => setCoverSheetOpen(false)}
        title="Kapağı düzenle"
      >
        {videoUrl && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
            <div className="reks-publish-cover-card" style={{ width: 170 }}>
              <video
                ref={coverVideoRef}
                src={videoUrl}
                muted
                playsInline
                preload="auto"
                style={{ filter: activeFilter.cssFilter }}
              />
            </div>
            <label style={{ width: '100%', fontSize: '0.84rem', fontWeight: 600 }}>
              Kapak anı ({formatSec(coverTime)})
              <input
                type="range"
                min={trimStart}
                max={trimEnd}
                step={0.1}
                value={coverTime}
                onChange={(e) => captureCoverAt(Number(e.target.value))}
                style={{ width: '100%', marginTop: 6, accentColor: '#5F6D78' }}
              />
            </label>
            <Button variant="primary" onClick={() => setCoverSheetOpen(false)}>
              Kapağı kaydet
            </Button>
          </div>
        )}
      </BottomSheet>

      {/* Evrensel Müzik Seçici (Görsel 5) */}
      <UniversalMusicPickerSheet
        open={openSheet === 'music'}
        onClose={() => setOpenSheet(null)}
        selectedTrack={selectedMusicTrack}
        onSelectTrack={(track) => handleSelectMusicTrack(track)}
        onRemoveTrack={() => {
          setSelectedMusicTrack(null);
          setMusicLabel('');
        }}
      />

      {/* Çıkartmalar */}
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
            <AtSign size={20} />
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
            <MapPin size={20} />
            <span>Konum</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={handleAddTimeSticker}
          >
            <Clock size={20} />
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
            <BarChart2 size={20} />
            <span>Anket</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => setOpenSheet('music')}
          >
            <Music2 size={20} />
            <span>Müzik</span>
          </button>
          <button
            type="button"
            className="story-drawer-card"
            onClick={() => {
              pushUndoSnapshot();
              setOverlays([]);
              setOpenSheet(null);
            }}
          >
            <Ban size={20} />
            <span>Temizle</span>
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

      {/* Konum çıkartması */}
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
              y: 34,
              text: stickerText.trim(),
            });
            if (!location) setLocation(stickerText.trim());
            setOpenSheet(null);
          }}
        >
          Konumu ekle
        </Button>
      </BottomSheet>

      {/* Anket çıkartması */}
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

      {/* @Bahset çıkartması */}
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

      {/* Ortak Paylaşım (Katkıda Bulunanlar) */}
      <BottomSheet
        open={openSheet === 'collab'}
        onClose={() => setOpenSheet(null)}
        title="Katkıda bulunan davet et"
      >
        <p className="field-hint">
          Takip ettiğin kişilerden birini seç. Davet bildirim kutusuna düşer; onaylarsa
          Reks ortak paylaşım olarak her iki profilde yayınlanır.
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

      {/* Anket ekle */}
      <BottomSheet
        open={openSheet === 'poll'}
        onClose={() => setOpenSheet(null)}
        title="Reks'e anket ekle"
      >
        <TextField
          label="Soru"
          placeholder="Örn. Hangisi daha iyi?"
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
          placeholder="Örn. Bugünden tek bir sahne..."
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
