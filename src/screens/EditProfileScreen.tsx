import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Crop,
  Frame,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Lock,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { validateDisplayName, validateUsernameFormat } from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { Button } from '../components/Button';
import { BottomSheet } from '../components/social/BottomSheet';
import { ImageCropModal } from '../components/social/ImageCropModal';
import { MainLayout } from '../components/social/MainLayout';
import { MentionSuggestionsBar } from '../components/social/MentionSuggestionsBar';
import { ProfileFramePickerSheet } from '../components/social/ProfileFramePickerSheet';
import { FramedBannerMedia } from '../components/social/FramedBannerMedia';
import { CreatorTextStyleTrigger } from '../components/social/CreatorTextStylePicker';
import { hasCreatorFeatures } from '../services/creatorService';
import {
  buildInlineCreatorTextCss,
  encodeCreatorTextStyle,
  parseCreatorTextStyle,
  type CreatorInlineTextStyle,
} from '../utils/creatorTextStyleCodec';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { UniversalMusicPickerSheet } from '../components/social/UniversalMusicPickerSheet';
import { TextField } from '../components/TextField';
import { checkUsernameAvailability, RekaAuthError } from '../services/authService';
import {
  getGifProviderStatus,
  searchGifsAdapter,
  type GifSearchItem,
} from '../services/messagingAdapters';
import { notifyAudioStarted, registerAudioPlayer } from '../services/messagingRealtime';
import {
  getAvatarFrameById,
  getBannerFrameById,
  type ProfileFrameKind,
} from '../services/profileFrames';
import {
  deleteProfilePhoto,
  fetchProfilePhotos,
  removeProfileBanner,
  reorderProfilePhotos,
  replaceProfilePhotoFile,
  setProfileBannerUrl,
  updateProfileDetails,
  updateProfileFrames,
  uploadProfileBanner,
  uploadProfilePhoto,
} from '../services/socialService';
import type { NoteMusicTrack } from '../types/messaging';
import type { ProfilePhoto } from '../types/social';
import {
  decodeMusicLabel,
  encodeMusicLabel,
} from '../utils/musicCodec';
import { pickSingleImageNative } from '../utils/nativeMediaPicker';
import {
  BIO_MAX_WORDS,
  countWords,
  MAX_PROFILE_PHOTOS,
  resolveAvatarUrl,
  resolveBannerUrl,
} from '../utils/socialUtils';

interface PendingCropTarget {
  mode: 'add' | 'replace' | 'banner';
  imageSrc: string;
  slotPosition?: number;
  photo?: ProfilePhoto;
}

export function EditProfileScreen() {
  const { user, profile, refreshAccount } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(() => parseCreatorTextStyle(profile?.bio || '').text);
  const [bioTextStyle, setBioTextStyle] = useState<CreatorInlineTextStyle>(
    () => parseCreatorTextStyle(profile?.bio || '').style || {}
  );
  const [bioCaret, setBioCaret] = useState<number | null>(null);
  const [website, setWebsite] = useState(profile?.website || '');
  const [isPrivate, setIsPrivate] = useState(Boolean(profile?.is_private));
  const [themeSongTrack, setThemeSongTrack] = useState<NoteMusicTrack | null>(
    () => decodeMusicLabel(profile?.theme_song).track
  );
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioId = useId();

  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(true);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [pickerSheetOpen, setPickerSheetOpen] = useState(false);
  const [pickerPurpose, setPickerPurpose] = useState<'avatar' | 'banner'>('avatar');
  const [bannerPath, setBannerPath] = useState<string | null>(profile?.banner_path ?? null);
  const [bannerBusy, setBannerBusy] = useState(false);

  // Profil & Banner Çerçeveleri
  const [avatarFrameId, setAvatarFrameId] = useState<string | null>(
    profile?.avatar_frame ?? null
  );
  const [bannerFrameId, setBannerFrameId] = useState<string | null>(
    profile?.banner_frame ?? null
  );
  const [framePickerOpen, setFramePickerOpen] = useState(false);
  const [framePickerTab, setFramePickerTab] = useState<ProfileFrameKind>('profil');
  const [frameBusy, setFrameBusy] = useState(false);

  // Sohbetteki gibi uygulama içi GIF arama çekmecesi (Profil Bannerı için)
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifItems, setGifItems] = useState<GifSearchItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const gifStatus = getGifProviderStatus();

  const [cropTarget, setCropTarget] = useState<PendingCropTarget | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerGifInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'info' | 'appearance'>('info');
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState<number>(0);

  const [saving, setSaving] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    'same' | 'checking' | 'available' | 'taken' | 'invalid'
  >('same');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadPhotos = useCallback(async () => {
    if (!user) return;
    setLoadingPhotos(true);
    try {
      const list = await fetchProfilePhotos(user.id);
      setPhotos(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraflar yüklenemedi.');
    } finally {
      setLoadingPhotos(false);
    }
  }, [user]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  useEffect(() => {
    const unregister = registerAudioPlayer(previewAudioId, () => {
      previewAudioRef.current?.pause();
      setPreviewPlaying(false);
    });
    return () => {
      unregister();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      }
    };
  }, [previewAudioId]);

  const togglePreviewThemeSong = () => {
    const url = themeSongTrack?.previewUrl;
    if (!url) return;
    if (previewPlaying) {
      previewAudioRef.current?.pause();
      setPreviewPlaying(false);
      return;
    }
    notifyAudioStarted(previewAudioId);
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
      previewAudioRef.current.loop = true;
    }
    if (previewAudioRef.current.src !== url) {
      previewAudioRef.current.src = url;
      previewAudioRef.current.currentTime = 0;
    }
    void previewAudioRef.current
      .play()
      .then(() => setPreviewPlaying(true))
      .catch(() => setPreviewPlaying(false));
  };

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setUsername(profile.username || '');
      const parsedBio = parseCreatorTextStyle(profile.bio || '');
      setBio(parsedBio.text);
      setBioTextStyle(parsedBio.style || {});
      setWebsite(profile.website || '');
      setIsPrivate(Boolean(profile.is_private));
      setThemeSongTrack(decodeMusicLabel(profile.theme_song).track);
      setBannerPath(profile.banner_path ?? null);
      setAvatarFrameId(profile.avatar_frame ?? null);
      setBannerFrameId(profile.banner_frame ?? null);
    }
  }, [profile]);

  // Kullanıcı adı değiştiyse benzersizlik kontrolü
  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (clean === (profile?.username || '').toLowerCase()) {
      setUsernameStatus('same');
      return;
    }
    if (validateUsernameFormat(clean)) {
      setUsernameStatus('invalid');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(clean);
        if (!cancelled) {
          setUsernameStatus(res.available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) setUsernameStatus('invalid');
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, profile?.username]);

  const wordCount = countWords(bio);
  const bioExceedsLimit = wordCount > BIO_MAX_WORDS;
  const displayNameError = validateDisplayName(displayName);
  const usernameFormatError = validateUsernameFormat(username.trim().toLowerCase());

  const canSave =
    !saving &&
    !photoBusy &&
    !bannerBusy &&
    !displayNameError &&
    !usernameFormatError &&
    !bioExceedsLimit &&
    (usernameStatus === 'same' || usernameStatus === 'available');

  const resolvedBannerUrl = resolveBannerUrl({ banner_path: bannerPath });
  const resolvedAvatarUrl = photos[0]?.publicUrl || resolveAvatarUrl(profile || null);
  const activeAvatarFrame = getAvatarFrameById(avatarFrameId);
  const activeBannerFrame = getBannerFrameById(bannerFrameId);

  const handleSaveFrames = async (selection: {
    avatarFrameId: string | null;
    bannerFrameId: string | null;
  }) => {
    if (!user || frameBusy) return;
    setFrameBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const saved = await updateProfileFrames({
        userId: user.id,
        username: username || profile?.username || '',
        avatarFrameId: selection.avatarFrameId,
        bannerFrameId: selection.bannerFrameId,
      });
      setAvatarFrameId(saved.avatarFrameId);
      setBannerFrameId(saved.bannerFrameId);
      await refreshAccount();
      setFramePickerOpen(false);
      setSuccess('Profil ve banner çerçevelerin kaydedildi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Çerçeveler kaydedilemedi.');
    } finally {
      setFrameBusy(false);
    }
  };

  // Profil bannerı GIF arama çekmecesi (sohbetlerde GIF atarkenki arama ile birebir)
  useEffect(() => {
    if (!gifPickerOpen) return;
    if (!gifStatus.configured) {
      setGifItems([]);
      setGifError(gifStatus.missingHint);
      return;
    }
    const t = window.setTimeout(() => {
      setGifLoading(true);
      setGifError(null);
      void searchGifsAdapter(gifQuery)
        .then((res) => {
          setGifItems(res.items);
          if (res.error) setGifError(res.error);
        })
        .finally(() => setGifLoading(false));
    }, 240);
    return () => window.clearTimeout(t);
  }, [gifPickerOpen, gifQuery, gifStatus.configured, gifStatus.missingHint]);

  const handleSelectGifBanner = async (gif: GifSearchItem) => {
    if (!user || bannerBusy) return;
    const targetUrl = gif.fullUrl || gif.previewUrl;
    if (!targetUrl) return;
    setBannerBusy(true);
    setGifPickerOpen(false);
    setError(null);
    setSuccess(null);
    try {
      const saved = await setProfileBannerUrl(user.id, targetUrl, bannerPath);
      setBannerPath(saved.bannerPath);
      await refreshAccount();
      setSuccess('Hareketli GIF profil bannerın güncellendi!');
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'GIF banner kaydedilemedi.'
      );
    } finally {
      setBannerBusy(false);
    }
  };

  const handlePickBanner = () => {
    setError(null);
    if (Capacitor.isNativePlatform()) {
      setPickerPurpose('banner');
      setPickerSheetOpen(true);
    } else {
      bannerFileInputRef.current?.click();
    }
  };

  const handleBannerFileSelected = async (file: File | undefined) => {
    if (!file || !user) return;
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
    if (!file.type.startsWith('image/') && !isGif) {
      setError('Banner için yalnızca fotoğraf veya GIF seçebilirsin.');
      return;
    }

    // Hareketli GIF ise canvas kırpıcısına sokmadan doğrudan yükle (animasyon bozulmaz!)
    if (isGif) {
      if (file.size > 15 * 1024 * 1024) {
        setError('GIF banner dosyası en fazla 15 MB olabilir.');
        return;
      }
      setBannerBusy(true);
      setError(null);
      setSuccess(null);
      try {
        const gifFile =
          file.type === 'image/gif'
            ? file
            : new File([file], file.name || 'banner.gif', { type: 'image/gif' });
        const uploaded = await uploadProfileBanner(user.id, gifFile, bannerPath);
        setBannerPath(uploaded.bannerPath);
        await refreshAccount();
        setSuccess('Hareketli GIF profil bannerın güncellendi!');
      } catch (err) {
        setError(
          err instanceof RekaAuthError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'GIF banner yüklenemedi.'
        );
      } finally {
        setBannerBusy(false);
      }
      return;
    }

    const readerUrl = URL.createObjectURL(file);
    setCropTarget({
      mode: 'banner',
      imageSrc: readerUrl,
    });
  };

  const handleRemoveBanner = async () => {
    if (!user || bannerBusy) return;
    setBannerBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await removeProfileBanner(user.id, bannerPath);
      setBannerPath(null);
      await refreshAccount();
      setSuccess('Profil bannerı varsayılan siyah arka plana sıfırlandı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Banner kaldırılamadı.');
    } finally {
      setBannerBusy(false);
    }
  };

  const handlePickNewPhoto = () => {
    setError(null);
    if (photos.length >= MAX_PROFILE_PHOTOS) {
      setError(`En fazla ${MAX_PROFILE_PHOTOS} profil fotoğrafı ekleyebilirsin.`);
      return;
    }
    if (Capacitor.isNativePlatform()) {
      setPickerPurpose('avatar');
      setPickerSheetOpen(true);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleNativePickPhoto = async (source: 'photos' | 'camera') => {
    setPickerSheetOpen(false);
    setError(null);
    try {
      const picked = await pickSingleImageNative(source);
      if (!picked) return;
      if (pickerPurpose === 'banner') {
        setCropTarget({
          mode: 'banner',
          imageSrc: picked.previewUrl,
        });
        return;
      }
      setCropTarget({
        mode: 'add',
        imageSrc: picked.previewUrl,
        slotPosition: photos.length + 1,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf seçilemedi.');
    }
  };

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Profil fotoğrafı için yalnızca görsel dosyası seçebilirsin.');
      return;
    }
    const readerUrl = URL.createObjectURL(file);
    setCropTarget({
      mode: 'add',
      imageSrc: readerUrl,
      slotPosition: photos.length + 1,
    });
  };

  const handleCropConfirmed = async (blob: Blob) => {
    if (!user || !cropTarget) return;
    if (cropTarget.mode === 'banner') {
      setBannerBusy(true);
      setError(null);
      setSuccess(null);
      try {
        const uploaded = await uploadProfileBanner(user.id, blob, bannerPath);
        setBannerPath(uploaded.bannerPath);
        if (cropTarget.imageSrc.startsWith('blob:')) {
          URL.revokeObjectURL(cropTarget.imageSrc);
        }
        setCropTarget(null);
        await refreshAccount();
        setSuccess('Profil bannerın güncellendi.');
      } catch (err) {
        setError(
          err instanceof RekaAuthError
            ? err.message
            : 'Banner yüklenirken hata oluştu.'
        );
      } finally {
        setBannerBusy(false);
      }
      return;
    }

    setPhotoBusy(true);
    setError(null);
    setSuccess(null);

    try {
      if (cropTarget.mode === 'add') {
        const nextPos = photos.length + 1;
        await uploadProfilePhoto(user.id, blob, nextPos);
      } else if (cropTarget.photo) {
        await replaceProfilePhotoFile(
          user.id,
          cropTarget.photo.id,
          cropTarget.photo.storage_path,
          blob
        );
      }

      if (cropTarget.imageSrc.startsWith('blob:')) {
        URL.revokeObjectURL(cropTarget.imageSrc);
      }
      setCropTarget(null);
      await loadPhotos();
      await refreshAccount();
      setSuccess('Profil fotoğrafı güncellendi.');
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Fotoğraf yüklenirken hata oluştu.'
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async (photoId: string) => {
    setPhotoBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await deleteProfilePhoto(photoId);
      await loadPhotos();
      await refreshAccount();
      setSuccess('Profil fotoğrafı kaldırıldı ve sıralama güncellendi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf kaldırılamadı.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleMovePhoto = async (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      toIdx < 0 ||
      toIdx >= photos.length ||
      photoBusy
    ) {
      return;
    }
    const next = photos.slice();
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const reorderedWithPos = next.map((p, idx) => ({ ...p, position: idx + 1 }));
    setPhotos(reorderedWithPos);
    setSelectedPhotoIdx(toIdx);

    setPhotoBusy(true);
    setError(null);
    try {
      await reorderProfilePhotos(reorderedWithPos.map((p) => p.id));
      await refreshAccount();
      setSuccess(
        toIdx === 0 || fromIdx === 0
          ? 'Ana profil fotoğrafın güncellendi.'
          : 'Fotoğraf sırası kaydedildi.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sıralama kaydedilemedi.');
      await loadPhotos();
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccess(null);

    // 1.000 kelime sınırı aşıldıysa asla sunucuya gönderme
    if (countWords(bio) > BIO_MAX_WORDS) {
      setError(
        `Biyografi en fazla ${BIO_MAX_WORDS} kelime olabilir. Lütfen metni kısalt.`
      );
      return;
    }

    if (!canSave) return;

    setSaving(true);
    try {
      await updateProfileDetails({
        userId: user.id,
        displayName,
        username,
        bio: encodeCreatorTextStyle(bio, bioTextStyle),
        website,
        themeSong: themeSongTrack ? encodeMusicLabel(themeSongTrack) : '',
        isPrivate,
        avatarFrameId,
        bannerFrameId,
      });
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        setPreviewPlaying(false);
      }
      await refreshAccount();
      setSuccess('Profil bilgilerin kaydedildi.');
      setTimeout(() => navigate('/profile', { replace: true }), 450);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Profil bilgileri kaydedilemedi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const activePhotoIdx =
    photos.length > 0 ? Math.min(selectedPhotoIdx, photos.length - 1) : null;
  const activePhoto = activePhotoIdx !== null ? photos[activePhotoIdx] : null;
  const hasInfoValidationError = Boolean(
    displayNameError ||
      usernameFormatError ||
      usernameStatus === 'taken' ||
      bioExceedsLimit
  );

  return (
    <MainLayout hideBottomNav>
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => navigate('/profile')}
            aria-label="Profile dön"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
            Profili Düzenle
          </span>
        </div>

        <Button
          variant="primary"
          onClick={handleSaveProfile}
          disabled={!canSave}
          loading={saving}
          loadingText="Kaydediliyor..."
          style={{ width: 'auto', minHeight: 36, padding: '6px 16px', fontSize: '0.85rem' }}
        >
          Kaydet
        </Button>
      </header>

      {/* Gizli dosya seçiciler (her sekmeden erişilebilir) */}
      <input
        ref={bannerFileInputRef}
        type="file"
        accept="image/*,image/gif,.gif"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleBannerFileSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={bannerGifInputRef}
        type="file"
        accept="image/gif,.gif"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleBannerFileSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFileSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="reka-ep-container">
        {error && <AlertBanner variant="error">{error}</AlertBanner>}
        {success && <AlertBanner variant="success">{success}</AlertBanner>}

        {/* Tek Birleşik Canlı Profil Önizleme Kartı (Banner + Çerçeve + Avatar + İsim) */}
        <section className="reka-ep-hero" aria-label="Canlı profil önizlemesi">
          <div
            className="reka-ep-hero-banner"
            onClick={() => !bannerBusy && handlePickBanner()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !bannerBusy) {
                e.preventDefault();
                handlePickBanner();
              }
            }}
            aria-label="Profil banner fotoğrafını değiştir"
          >
            {resolvedBannerUrl ? (
              <FramedBannerMedia
                src={resolvedBannerUrl}
                alt="Profil banner önizlemesi"
                frame={activeBannerFrame}
                className="reka-ep-hero-banner-bg"
              />
            ) : (
              <span className="reka-ep-hero-banner-empty">
                <ImagePlus size={16} aria-hidden="true" />
                <span>Banner ekle</span>
              </span>
            )}
            {activeBannerFrame && (
              <img
                src={activeBannerFrame.url}
                alt={activeBannerFrame.fullName}
                className="reka-profile-banner-frame"
                draggable={false}
              />
            )}
            <span className="reka-ep-hero-banner-pill">
              {bannerBusy || frameBusy ? (
                <Loader2 size={13} className="spin" aria-hidden="true" />
              ) : (
                <Camera size={13} aria-hidden="true" />
              )}
              <span>Banner</span>
            </span>
          </div>

          <div className="reka-ep-hero-identity">
            <button
              type="button"
              className="reka-ep-hero-avatar-btn"
              onClick={() => setActiveTab('appearance')}
              aria-label="Profil fotoğraflarını ve çerçeveleri düzenle"
            >
              <RekaAvatar
                src={resolvedAvatarUrl}
                displayName={displayName || profile?.display_name || 'Reka'}
                username={username || profile?.username || 'reka'}
                size={56}
                frameId={avatarFrameId}
                disablePhotoPreview
              />
            </button>
            <div className="reka-ep-hero-meta">
              <strong>{displayName.trim() || profile?.display_name || 'İsimsiz'}</strong>
              <span>@{username.trim() || profile?.username || 'kullanici'}</span>
            </div>
            <button
              type="button"
              className="reka-ep-hero-frame-btn"
              onClick={() => {
                setFramePickerTab('profil');
                setFramePickerOpen(true);
              }}
              disabled={frameBusy}
            >
              <Frame size={14} aria-hidden="true" />
              <span>Çerçeve</span>
            </button>
          </div>
        </section>

        {/* 2 Sekmeli Kompakt Gezinme (Sıfır Kaydırma Yorgunluğu) */}
        <div className="reka-ep-tabs" role="tablist" aria-label="Profil düzenleme bölümleri">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'info'}
            className={`reka-ep-tab ${activeTab === 'info' ? 'reka-ep-tab--active' : ''}`}
            onClick={() => setActiveTab('info')}
          >
            <User size={15} aria-hidden="true" />
            <span>Bilgiler</span>
            {hasInfoValidationError && <span className="reka-ep-tab-dot" aria-hidden="true" />}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'appearance'}
            className={`reka-ep-tab ${activeTab === 'appearance' ? 'reka-ep-tab--active' : ''}`}
            onClick={() => setActiveTab('appearance')}
          >
            <Palette size={15} aria-hidden="true" />
            <span>Görünüm &amp; Fotoğraf</span>
          </button>
        </div>

        {activeTab === 'info' ? (
          <form className="reka-ep-form" onSubmit={handleSaveProfile} noValidate>
            <div className="reka-ep-row-2">
              <TextField
                label="Görünen ad"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={50}
                error={displayNameError}
                disabled={saving}
              />

              <TextField
                label="Kullanıcı adı"
                prefix="@"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                maxLength={30}
                error={
                  usernameFormatError ||
                  (usernameStatus === 'taken' ? 'Bu kullanıcı adı alınmış.' : null)
                }
                successMessage={
                  usernameStatus === 'available' ? 'Kullanılabilir' : null
                }
                disabled={saving}
              />
            </div>

            <div className="field-group reka-ep-compact-field">
              <div className="reka-ep-label-row">
                <label htmlFor="bio-textarea" className="field-label">
                  Biyografi
                </label>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <CreatorTextStyleTrigger
                    compact
                    enabled={hasCreatorFeatures(profile)}
                    styleValue={bioTextStyle}
                    onChange={setBioTextStyle}
                    sampleText={bio}
                    title="Biyografi Yazı Stili, Renk & Efekt"
                  />
                  <span
                    className={`reka-ep-word-badge ${
                      bioExceedsLimit ? 'reka-ep-word-badge--over' : ''
                    }`}
                    aria-live="polite"
                  >
                    {wordCount} / {BIO_MAX_WORDS} kelime
                  </span>
                </div>
              </div>
              <MentionSuggestionsBar
                value={bio}
                caretPos={bioCaret}
                onSelect={(nextVal, nextPos) => {
                  setBio(nextVal);
                  setBioCaret(nextPos);
                }}
              />
              <textarea
                id="bio-textarea"
                className={`reka-textarea reka-ep-textarea ${
                  bioExceedsLimit ? 'reka-textarea--error' : ''
                }`}
                style={buildInlineCreatorTextCss(bioTextStyle)}
                rows={3}
                placeholder="Kendinden kısaca bahset... (@kullaniciadi ile bahset)"
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value);
                  setBioCaret(e.target.selectionStart);
                }}
                onSelect={(e) => setBioCaret(e.currentTarget.selectionStart)}
                disabled={saving}
                aria-invalid={bioExceedsLimit}
              />
              {bioExceedsLimit && (
                <span className="field-error">
                  En fazla {BIO_MAX_WORDS} kelime olabilir.
                </span>
              )}
            </div>

            <TextField
              label="Bağlantı"
              placeholder="https://ornek.com"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              disabled={saving}
            />

            {/* Profil Tema Şarkısı (Kompakt Tek Satır) */}
            <div className="field-group reka-ep-compact-field">
              <div className="reka-ep-label-row">
                <span className="field-label">Profil Tema Şarkısı</span>
                <span className="reka-ep-sub-hint">Profilde otomatik çalar</span>
              </div>
              {themeSongTrack ? (
                <div className="reka-edit-theme-song-card reka-ep-song-card">
                  <button
                    type="button"
                    className="reka-edit-theme-song-play"
                    onClick={togglePreviewThemeSong}
                    disabled={!themeSongTrack.previewUrl}
                    aria-label={previewPlaying ? 'Önizlemeyi durdur' : 'Şarkıyı dinle'}
                  >
                    {themeSongTrack.coverUrl ? (
                      <img src={themeSongTrack.coverUrl} alt="" />
                    ) : (
                      <Music2 size={16} aria-hidden="true" />
                    )}
                    <span className="reka-edit-theme-song-play-badge">
                      {previewPlaying ? (
                        <Pause size={11} fill="currentColor" aria-hidden="true" />
                      ) : (
                        <Play size={11} fill="currentColor" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="reka-edit-theme-song-meta"
                    onClick={() => {
                      previewAudioRef.current?.pause();
                      setPreviewPlaying(false);
                      setMusicPickerOpen(true);
                    }}
                  >
                    <strong>{themeSongTrack.title}</strong>
                    <span>{themeSongTrack.artist || 'Tema şarkısı · Değiştirmek için dokun'}</span>
                  </button>

                  <button
                    type="button"
                    className="icon-action-btn"
                    onClick={() => {
                      previewAudioRef.current?.pause();
                      setPreviewPlaying(false);
                      setThemeSongTrack(null);
                    }}
                    aria-label="Tema şarkısını kaldır"
                    title="Tema şarkısını kaldır"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="reka-edit-theme-song-empty reka-ep-song-empty"
                  onClick={() => setMusicPickerOpen(true)}
                  disabled={saving}
                >
                  <Music2 size={16} aria-hidden="true" />
                  <span>Profiline tema şarkısı seç</span>
                </button>
              )}
            </div>

            {/* Gizli Hesap Kompakt Switch Satırı */}
            <button
              type="button"
              role="switch"
              aria-checked={isPrivate}
              className="reka-ep-privacy-row"
              onClick={() => !saving && setIsPrivate((prev) => !prev)}
              disabled={saving}
            >
              <span className="reka-ep-privacy-left">
                <span className="reka-ep-privacy-icon" aria-hidden="true">
                  <Lock size={16} />
                </span>
                <span className="reka-ep-privacy-text">
                  <strong>Gizli hesap</strong>
                  <span>Seni takip etmek isteyenler onay ister</span>
                </span>
              </span>
              <span
                className={`reka-theme-switch ${isPrivate ? 'reka-theme-switch--on' : ''}`}
                aria-hidden="true"
              >
                <span className="reka-theme-switch-thumb" />
              </span>
            </button>
          </form>
        ) : (
          <div className="reka-ep-appearance">
            {/* 1) Profil Bannerı Kontrol Şeridi */}
            <section className="reka-ep-card">
              <div className="reka-ep-card-head">
                <span className="reka-ep-card-title">Profil Bannerı</span>
                <span className="reka-ep-card-sub">
                  {bannerBusy ? (
                    <Loader2 size={14} className="spin" />
                  ) : resolvedBannerUrl ? (
                    'Özel arka plan'
                  ) : (
                    'Varsayılan siyah'
                  )}
                </span>
              </div>
              <div className="reka-ep-btn-row">
                <button
                  type="button"
                  className="reka-ep-action-btn"
                  onClick={handlePickBanner}
                  disabled={bannerBusy}
                >
                  <ImagePlus size={15} aria-hidden="true" />
                  <span>Fotoğraf</span>
                </button>
                <button
                  type="button"
                  className="reka-ep-action-btn"
                  onClick={() => {
                    setGifQuery('');
                    setGifPickerOpen(true);
                  }}
                  disabled={bannerBusy}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>GIF Seç</span>
                </button>
                {resolvedBannerUrl && (
                  <button
                    type="button"
                    className="reka-ep-action-btn reka-ep-action-btn--danger"
                    onClick={() => void handleRemoveBanner()}
                    disabled={bannerBusy}
                    aria-label="Bannerı kaldır"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Kaldır</span>
                  </button>
                )}
              </div>
            </section>

            {/* 2) Profil & Banner Çerçeveleri (Tek Kartta 2 Kompakt Seçenek) */}
            <section className="reka-ep-card">
              <div className="reka-ep-card-head">
                <span className="reka-ep-card-title">Çerçeveler</span>
                {frameBusy && <Loader2 size={14} className="spin" />}
              </div>
              <div className="reka-ep-frame-grid">
                <button
                  type="button"
                  className="reka-ep-frame-tile"
                  onClick={() => {
                    setFramePickerTab('profil');
                    setFramePickerOpen(true);
                  }}
                  disabled={frameBusy}
                >
                  <span className="reka-ep-frame-tile-top">
                    <Frame size={15} aria-hidden="true" />
                    <span>Profil Çerçevesi</span>
                  </span>
                  <strong>{activeAvatarFrame ? activeAvatarFrame.name : 'Çerçeve Yok'}</strong>
                </button>
                <button
                  type="button"
                  className="reka-ep-frame-tile"
                  onClick={() => {
                    setFramePickerTab('banner');
                    setFramePickerOpen(true);
                  }}
                  disabled={frameBusy}
                >
                  <span className="reka-ep-frame-tile-top">
                    <ImageIcon size={15} aria-hidden="true" />
                    <span>Banner Çerçevesi</span>
                  </span>
                  <strong>{activeBannerFrame ? activeBannerFrame.name : 'Çerçeve Yok'}</strong>
                </button>
              </div>
            </section>

            {/* 3) 5'li Profil Fotoğrafı Galerisi (Tek Satır Şerit + Seçili Fotoğraf Araç Çubuğu) */}
            <section className="reka-ep-card">
              <div className="reka-ep-card-head">
                <span className="reka-ep-card-title">
                  Profil Fotoğrafları ({photos.length}/{MAX_PROFILE_PHOTOS})
                </span>
                <span className="reka-ep-card-sub">
                  {photoBusy ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    '1. sıra ana avatarın'
                  )}
                </span>
              </div>

              {loadingPhotos ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 14 }}>
                  <Loader2 size={20} className="spin" color="#5F6D78" />
                </div>
              ) : (
                <>
                  <div className="reka-ep-photo-strip">
                    {Array.from({ length: MAX_PROFILE_PHOTOS }, (_, slotIdx) => {
                      const photo = photos[slotIdx];
                      if (photo) {
                        const isSelected = activePhotoIdx === slotIdx;
                        return (
                          <button
                            key={photo.id}
                            type="button"
                            draggable
                            onDragStart={() => setDragIndex(slotIdx)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (dragIndex !== null && dragIndex !== slotIdx) {
                                void handleMovePhoto(dragIndex, slotIdx);
                              }
                              setDragIndex(null);
                            }}
                            onClick={() => setSelectedPhotoIdx(slotIdx)}
                            className={`reka-ep-photo-thumb reka-ep-photo-thumb--filled ${
                              isSelected ? 'reka-ep-photo-thumb--selected' : ''
                            }`}
                            aria-label={`${slotIdx === 0 ? 'Ana' : `${slotIdx + 1}.`} profil fotoğrafını seç`}
                          >
                            <img src={photo.publicUrl} alt={`Profil fotoğrafı ${slotIdx + 1}`} />
                            <span className="reka-ep-photo-tag">
                              {slotIdx === 0 ? 'Ana' : `#${slotIdx + 1}`}
                            </span>
                          </button>
                        );
                      }

                      const isNextSlot = slotIdx === photos.length;
                      return (
                        <button
                          key={`empty-slot-${slotIdx}`}
                          type="button"
                          className="reka-ep-photo-thumb reka-ep-photo-thumb--empty"
                          style={{
                            cursor: isNextSlot ? 'pointer' : 'default',
                            opacity: isNextSlot ? 1 : 0.48,
                          }}
                          disabled={!isNextSlot || photoBusy}
                          onClick={handlePickNewPhoto}
                          aria-label={`${slotIdx + 1}. profil fotoğrafını ekle`}
                        >
                          <Plus size={18} aria-hidden="true" />
                          <span>{slotIdx === 0 ? 'Ekle' : `${slotIdx + 1}`}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activePhoto && activePhotoIdx !== null && (
                    <div className="reka-ep-photo-toolbar">
                      <span className="reka-ep-photo-toolbar-label">
                        {activePhotoIdx === 0 ? 'Ana Fotoğraf' : `Slot #${activePhotoIdx + 1}`}
                      </span>
                      <div className="reka-ep-photo-toolbar-actions">
                        {activePhotoIdx > 0 && (
                          <button
                            type="button"
                            className="reka-ep-mini-pill"
                            onClick={() => void handleMovePhoto(activePhotoIdx, activePhotoIdx - 1)}
                            disabled={photoBusy}
                            aria-label="Öne taşı"
                            title="Öne taşı"
                          >
                            <ChevronLeft size={14} aria-hidden="true" />
                          </button>
                        )}
                        {activePhotoIdx < photos.length - 1 && (
                          <button
                            type="button"
                            className="reka-ep-mini-pill"
                            onClick={() => void handleMovePhoto(activePhotoIdx, activePhotoIdx + 1)}
                            disabled={photoBusy}
                            aria-label="Sona taşı"
                            title="Sona taşı"
                          >
                            <ChevronRight size={14} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="reka-ep-mini-pill"
                          onClick={() =>
                            setCropTarget({
                              mode: 'replace',
                              imageSrc: activePhoto.publicUrl,
                              photo: activePhoto,
                            })
                          }
                          disabled={photoBusy}
                        >
                          <Crop size={13} aria-hidden="true" />
                          <span>Kırp</span>
                        </button>
                        <button
                          type="button"
                          className="reka-ep-mini-pill reka-ep-mini-pill--danger"
                          onClick={() => void handleRemovePhoto(activePhoto.id)}
                          disabled={photoBusy}
                          aria-label="Fotoğrafı kaldır"
                          title="Kaldır"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </div>

      <BottomSheet
        open={pickerSheetOpen}
        onClose={() => setPickerSheetOpen(false)}
        title={
          pickerPurpose === 'banner' ? 'Profil bannerı seç' : 'Profil fotoğrafı ekle'
        }
      >
        <div className="sheet-menu-list">
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => void handleNativePickPhoto('photos')}
          >
            <ImagePlus size={19} aria-hidden="true" />
            <span>Galeriden fotoğraf seç</span>
          </button>
          {pickerPurpose === 'banner' && (
            <button
              type="button"
              className="sheet-menu-item"
              onClick={() => {
                setPickerSheetOpen(false);
                setGifQuery('');
                setGifPickerOpen(true);
              }}
            >
              <Sparkles size={19} aria-hidden="true" />
              <span>GIF Ara ve Seç</span>
            </button>
          )}
          <button
            type="button"
            className="sheet-menu-item"
            onClick={() => void handleNativePickPhoto('camera')}
          >
            <Camera size={19} aria-hidden="true" />
            <span>Kamera ile çek</span>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        title="Profil Bannerı için GIF Seç"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="reka-tray-search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              placeholder="GIF ara (örn: uzay, neon, anime, gece)..."
              value={gifQuery}
              onChange={(e) => setGifQuery(e.target.value)}
            />
            {gifQuery && (
              <button
                type="button"
                className="reka-clear-input-btn"
                onClick={() => setGifQuery('')}
                aria-label="Aramayı temizle"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {gifError && (
            <div className="reka-inline-banner reka-inline-banner--error">{gifError}</div>
          )}

          {gifLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 28 }}>
              <Loader2 size={24} className="spin" color="#06b6d4" />
            </div>
          ) : gifItems.length === 0 ? (
            <p className="field-hint" style={{ textAlign: 'center', padding: '18px 0' }}>
              Sonuç bulunamadı. Farklı bir kelime deneyebilir veya cihazdan GIF seçebilirsin.
            </p>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 8,
                maxHeight: '48dvh',
                overflowY: 'auto',
                paddingBottom: 4,
              }}
            >
              {gifItems.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => void handleSelectGifBanner(g)}
                  style={{
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    borderRadius: 12,
                    overflow: 'hidden',
                    padding: 0,
                    background: '#0f172a',
                    aspectRatio: '16 / 9',
                    cursor: 'pointer',
                  }}
                >
                  <img
                    src={g.previewUrl}
                    alt={g.title || 'GIF'}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className="sheet-menu-item"
            style={{ justifyContent: 'center', borderTop: '1px solid rgba(148,163,184,0.2)', paddingTop: 10 }}
            onClick={() => {
              setGifPickerOpen(false);
              bannerGifInputRef.current?.click();
            }}
          >
            <ImagePlus size={17} aria-hidden="true" />
            <span>veya cihazdan .gif dosyası yükle</span>
          </button>
        </div>
      </BottomSheet>

      <ProfileFramePickerSheet
        open={framePickerOpen}
        initialTab={framePickerTab}
        avatarUrl={resolvedAvatarUrl}
        bannerUrl={resolvedBannerUrl}
        displayName={displayName || profile?.display_name || 'Reka'}
        username={username || profile?.username || 'reka'}
        currentAvatarFrameId={avatarFrameId}
        currentBannerFrameId={bannerFrameId}
        saving={frameBusy}
        onClose={() => setFramePickerOpen(false)}
        onSave={handleSaveFrames}
      />

      <UniversalMusicPickerSheet
        open={musicPickerOpen}
        onClose={() => setMusicPickerOpen(false)}
        selectedTrack={themeSongTrack}
        title="Profil Tema Şarkısı Seç"
        onSelectTrack={(track) => {
          previewAudioRef.current?.pause();
          setPreviewPlaying(false);
          setThemeSongTrack(track);
          setMusicPickerOpen(false);
        }}
        onRemoveTrack={() => {
          previewAudioRef.current?.pause();
          setPreviewPlaying(false);
          setThemeSongTrack(null);
          setMusicPickerOpen(false);
        }}
      />

      <ImageCropModal
        open={Boolean(cropTarget)}
        imageSrc={cropTarget?.imageSrc || null}
        aspect={cropTarget?.mode === 'banner' ? 'banner' : '1:1'}
        title={
          cropTarget?.mode === 'banner'
            ? 'Profil bannerını kırp'
            : 'Profil fotoğrafını kırp'
        }
        onClose={() => {
          if (cropTarget?.imageSrc.startsWith('blob:')) {
            URL.revokeObjectURL(cropTarget.imageSrc);
          }
          setCropTarget(null);
        }}
        onConfirm={(blob) => void handleCropConfirmed(blob)}
      />
    </MainLayout>
  );
}
