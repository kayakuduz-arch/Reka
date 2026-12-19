import { Ban, Check, Frame, Image, Loader2, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getAvatarFrameById,
  getBannerFrameById,
  PROFILE_AVATAR_FRAMES,
  PROFILE_BANNER_FRAMES,
  type ProfileFrameKind,
} from '../../services/profileFrames';
import { RekaAvatar } from './RekaAvatar';
import { FramedBannerMedia } from './FramedBannerMedia';

interface ProfileFramePickerSheetProps {
  open: boolean;
  initialTab: ProfileFrameKind;
  avatarUrl: string | null;
  bannerUrl: string | null;
  displayName: string;
  username: string;
  currentAvatarFrameId: string | null;
  currentBannerFrameId: string | null;
  saving?: boolean;
  onClose: () => void;
  onSave: (selection: {
    avatarFrameId: string | null;
    bannerFrameId: string | null;
  }) => Promise<void> | void;
}

export function ProfileFramePickerSheet({
  open,
  initialTab,
  avatarUrl,
  bannerUrl,
  displayName,
  username,
  currentAvatarFrameId,
  currentBannerFrameId,
  saving = false,
  onClose,
  onSave,
}: ProfileFramePickerSheetProps) {
  const [tab, setTab] = useState<ProfileFrameKind>(initialTab);
  const [draftAvatarFrameId, setDraftAvatarFrameId] = useState<string | null>(
    getAvatarFrameById(currentAvatarFrameId)?.id ?? null
  );
  const [draftBannerFrameId, setDraftBannerFrameId] = useState<string | null>(
    getBannerFrameById(currentBannerFrameId)?.id ?? null
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setDraftAvatarFrameId(getAvatarFrameById(currentAvatarFrameId)?.id ?? null);
    setDraftBannerFrameId(getBannerFrameById(currentBannerFrameId)?.id ?? null);
    setQuery('');
  }, [open, initialTab, currentAvatarFrameId, currentBannerFrameId]);

  const activeList = tab === 'profil' ? PROFILE_AVATAR_FRAMES : PROFILE_BANNER_FRAMES;
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr');
    if (!q) return activeList;
    return activeList.filter(
      (f) =>
        f.name.toLocaleLowerCase('tr').includes(q) ||
        f.fullName.toLocaleLowerCase('tr').includes(q)
    );
  }, [activeList, query]);

  if (!open) return null;

  const previewBannerFrame = getBannerFrameById(draftBannerFrameId);
  const previewAvatarFrame = getAvatarFrameById(draftAvatarFrameId);
  const selectedId = tab === 'profil' ? draftAvatarFrameId : draftBannerFrameId;

  const handlePick = (id: string | null) => {
    if (tab === 'profil') {
      setDraftAvatarFrameId(id);
    } else {
      setDraftBannerFrameId(id);
    }
  };

  const content = (
    <div
      className="reka-frame-picker-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Profil ve Banner Çerçevesi Seç"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div className="reka-frame-picker-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="reka-frame-picker-header">
          <div className="reka-frame-picker-title-row">
            <Sparkles size={18} color="#06b6d4" />
            <h3>Çerçeve Stüdyosu</h3>
          </div>
          <button
            type="button"
            className="reka-frame-picker-close"
            onClick={() => {
              if (!saving) onClose();
            }}
            aria-label="Kapat"
          >
            <X size={18} />
          </button>
        </div>

        {/* Canlı Önizleme: Banner + Banner Çerçevesi (arka katman) ve Profil + Profil Çerçevesi (üst katman!) */}
        <div className="reka-frame-preview-stage">
          <div className="reka-frame-preview-banner">
            {bannerUrl ? (
              <FramedBannerMedia
                src={bannerUrl}
                alt=""
                frame={previewBannerFrame}
                className="reka-profile-banner-img"
              />
            ) : (
              <div className="reka-frame-preview-banner-empty" />
            )}
            {previewBannerFrame && (
              <img
                src={previewBannerFrame.url}
                alt={previewBannerFrame.fullName}
                className="reka-profile-banner-frame"
                draggable={false}
              />
            )}
          </div>

          <div className="reka-frame-preview-profile-row">
            <div className="reka-frame-preview-avatar-slot">
              <RekaAvatar
                src={avatarUrl}
                displayName={displayName}
                username={username}
                size={76}
                frameId={draftAvatarFrameId}
                disablePhotoPreview
              />
            </div>
            <div className="reka-frame-preview-meta">
              <strong>{displayName || username}</strong>
              <span>@{username}</span>
              <div className="reka-frame-preview-tags">
                <span>
                  Profil: {previewAvatarFrame ? previewAvatarFrame.name : 'Yok'}
                </span>
                <span>·</span>
                <span>
                  Banner: {previewBannerFrame ? previewBannerFrame.name : 'Yok'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Sekme Geçişi: Profil Çerçevesi / Banner Çerçevesi */}
        <div className="reka-frame-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'profil'}
            className={`reka-frame-tab ${tab === 'profil' ? 'reka-frame-tab--active' : ''}`}
            onClick={() => {
              setTab('profil');
              setQuery('');
            }}
          >
            <Frame size={15} />
            <span>Profil Çerçevesi ({PROFILE_AVATAR_FRAMES.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'banner'}
            className={`reka-frame-tab ${tab === 'banner' ? 'reka-frame-tab--active' : ''}`}
            onClick={() => {
              setTab('banner');
              setQuery('');
            }}
          >
            <Image size={15} />
            <span>Banner Çerçevesi ({PROFILE_BANNER_FRAMES.length})</span>
          </button>
        </div>

        {/* Arama Kutusu */}
        <div className="reka-frame-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'profil' ? 'Profil çerçevesi ara...' : 'Banner çerçevesi ara...'
            }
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

        {/* Çerçeve Seçim Izgarası (Tema Seçme Ekranı Stili) */}
        <div
          className={`reka-frame-grid ${
            tab === 'banner' ? 'reka-frame-grid--banner' : 'reka-frame-grid--profil'
          }`}
        >
          {/* Çerçeve Yok Seçeneği */}
          {!query.trim() && (
            <button
              type="button"
              className={`reka-frame-card ${selectedId === null ? 'reka-frame-card--selected' : ''}`}
              onClick={() => handlePick(null)}
            >
              <div
                className={`reka-frame-card-art ${
                  tab === 'banner' ? 'reka-frame-card-art--banner' : ''
                }`}
              >
                <Ban size={24} color="#94a3b8" />
                {selectedId === null && (
                  <span className="reka-frame-card-check" aria-label="Seçili">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </div>
              <span className="reka-frame-card-name">Çerçeve Yok</span>
            </button>
          )}

          {filtered.map((item) => {
            const isSelected = selectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`reka-frame-card ${isSelected ? 'reka-frame-card--selected' : ''}`}
                onClick={() => handlePick(item.id)}
              >
                <div
                  className={`reka-frame-card-art ${
                    tab === 'banner' ? 'reka-frame-card-art--banner' : ''
                  }`}
                >
                  <img
                    src={item.url}
                    alt={item.fullName}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  {isSelected && (
                    <span className="reka-frame-card-check" aria-label="Seçili">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="reka-frame-card-name">{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Alt Kaydet Çubuğu */}
        <div className="reka-frame-picker-footer">
          <button
            type="button"
            className="reka-frame-btn-cancel"
            disabled={saving}
            onClick={onClose}
          >
            Vazgeç
          </button>
          <button
            type="button"
            className="reka-frame-btn-save"
            disabled={saving}
            onClick={() =>
              void onSave({
                avatarFrameId: draftAvatarFrameId,
                bannerFrameId: draftBannerFrameId,
              })
            }
          >
            {saving ? (
              <>
                <Loader2 size={16} className="spin" />
                <span>Kaydediliyor...</span>
              </>
            ) : (
              <>
                <Check size={16} />
                <span>Kaydet ve Uygula</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
