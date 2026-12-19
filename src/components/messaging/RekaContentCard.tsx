import {
  Film,
  Hash,
  Layers,
  Lock,
  Play,
  Radio,
  Send,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { resolveRekaContentForViewer } from '../../services/messagingService';
import type { ResolvedRekaContent, SharedContentType } from '../../types/messaging';
import { getMediaFilter } from '../../utils/mediaFilters';
import { RekaAvatar } from '../social/RekaAvatar';

interface RekaContentCardProps {
  type: SharedContentType;
  contentId: string;
  viewerId: string;
  fallbackTitle?: string;
  isOwn?: boolean;
  onOpenContent?: (resolved: ResolvedRekaContent) => void;
  onForwardContent?: (resolved: ResolvedRekaContent) => void;
}

export function RekaContentCard({
  type,
  contentId,
  viewerId,
  fallbackTitle,
  isOwn = false,
  onOpenContent,
  onForwardContent,
}: RekaContentCardProps) {
  const navigate = useNavigate();
  const [resolved, setResolved] = useState<ResolvedRekaContent | null>(null);

  useEffect(() => {
    let active = true;
    void resolveRekaContentForViewer(type, contentId, viewerId).then((res) => {
      if (active) setResolved(res);
    });
    return () => {
      active = false;
    };
  }, [type, contentId, viewerId]);

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!resolved || !resolved.available) return;
    if (onOpenContent) {
      onOpenContent(resolved);
      return;
    }
    if (resolved.isReks || resolved.type === 'reel') {
      navigate('/reels', { state: { priorityPostId: resolved.id } });
      return;
    }
    if (resolved.routePath) navigate(resolved.routePath);
  };

  if (!resolved) {
    const isTall = type === 'reel' || type === 'story';
    return (
      <div
        className={`reka-dm-card-skeleton ${
          isTall ? 'reka-dm-card-skeleton--tall' : ''
        }`}
      >
        <span>{fallbackTitle || 'İçerik yükleniyor...'}</span>
      </div>
    );
  }

  if (!resolved.available) {
    return (
      <div className="reka-dm-unavailable-card">
        <span className="reka-dm-unavailable-icon">
          <Lock size={16} />
        </span>
        <div className="reka-dm-unavailable-copy">
          <strong>{resolved.title}</strong>
          <span>{resolved.subtitle}</span>
        </div>
      </div>
    );
  }

  const authorHandle =
    resolved.authorUsername || resolved.title.replace(/^@/, '').replace(/\s+hikâyesi$/, '');
  const filterDef = getMediaFilter(resolved.filterName);

  const renderForwardBtn = () =>
    onForwardContent ? (
      <button
        type="button"
        className="reka-dm-card-forward-btn"
        onClick={(e) => {
          e.stopPropagation();
          onForwardContent(resolved);
        }}
        aria-label="Başka sohbete ilet"
        title="İlet"
      >
        <Send size={15} />
      </button>
    ) : null;

  // 1) REKS VİDEO KARTI (Referans Görsel 1 & 2: Dikey 9:15 tam boy kart, üstte avatar+isim, ortada Play, sol altta Reks simgesi)
  if (resolved.isReks || resolved.type === 'reel' || (resolved.type === 'post' && resolved.mediaType === 'video')) {
    return (
      <div className={`reka-dm-card-row ${isOwn ? 'reka-dm-card-row--own' : ''}`}>
        {isOwn && renderForwardBtn()}
        <button
          type="button"
          className="reka-dm-reks-card"
          onClick={handleOpen}
          aria-label={`@${authorHandle} Reks videosunu aç`}
        >
          {resolved.coverUrl ? (
            <img
              src={resolved.coverUrl}
              alt={resolved.title}
              className="reka-dm-reks-media"
              loading="lazy"
              style={{ filter: filterDef.cssFilter }}
            />
          ) : resolved.thumbnailUrl ? (
            <video
              src={`${resolved.thumbnailUrl}#t=3`}
              className="reka-dm-reks-media"
              muted
              playsInline
              preload="metadata"
              style={{ filter: filterDef.cssFilter }}
            />
          ) : (
            <div className="reka-dm-reks-fallback">
              <Film size={32} />
            </div>
          )}

          {filterDef.overlayTint && (
            <span
              className="reka-dm-media-tint"
              style={{ backgroundColor: filterDef.overlayTint }}
              aria-hidden="true"
            />
          )}

          <span className="reka-dm-reks-top-grad" aria-hidden="true" />
          <span className="reka-dm-reks-bottom-grad" aria-hidden="true" />

          <div className="reka-dm-reks-header">
            <RekaAvatar
              src={resolved.authorAvatarUrl || null}
              displayName={resolved.authorDisplayName || authorHandle}
              username={authorHandle}
              size={26}
              disablePhotoPreview
            />
            <span className="reka-dm-reks-username">{authorHandle}</span>
          </div>

          <span className="reka-dm-reks-center-play" aria-hidden="true">
            <Play size={34} fill="#FFFFFF" color="#FFFFFF" />
          </span>

          <span className="reka-dm-reks-corner-badge" aria-hidden="true">
            <Film size={14} />
          </span>
        </button>
        {!isOwn && renderForwardBtn()}
      </div>
    );
  }

  // 2) HİKÂYE KARTI (Dikey 9:15 kart)
  if (resolved.type === 'story') {
    return (
      <div className={`reka-dm-card-row ${isOwn ? 'reka-dm-card-row--own' : ''}`}>
        {isOwn && renderForwardBtn()}
        <button
          type="button"
          className="reka-dm-story-card"
          onClick={handleOpen}
          aria-label={`@${authorHandle} hikâyesini aç`}
        >
          {resolved.thumbnailUrl ? (
            resolved.mediaType === 'video' ? (
              <video
                src={resolved.thumbnailUrl}
                className="reka-dm-reks-media"
                muted
                playsInline
                preload="metadata"
                style={{ filter: filterDef.cssFilter }}
              />
            ) : (
              <img
                src={resolved.thumbnailUrl}
                alt={resolved.title}
                className="reka-dm-reks-media"
                loading="lazy"
                style={{ filter: filterDef.cssFilter }}
              />
            )
          ) : (
            <div className="reka-dm-reks-fallback">
              <Play size={26} />
            </div>
          )}

          <span className="reka-dm-reks-top-grad" aria-hidden="true" />
          <span className="reka-dm-reks-bottom-grad" aria-hidden="true" />

          <div className="reka-dm-reks-header">
            <RekaAvatar
              src={resolved.authorAvatarUrl || null}
              displayName={resolved.authorDisplayName || authorHandle}
              username={authorHandle}
              size={24}
              disablePhotoPreview
            />
            <span className="reka-dm-reks-username">{authorHandle}</span>
          </div>

          <span className="reka-dm-story-pill">Hikâye</span>
        </button>
        {!isOwn && renderForwardBtn()}
      </div>
    );
  }

  // 3) GÖNDERİ (POST) KARTI (Referans Görsel 2 & 3: Üstte avatar+username çubuğu, altta tam boy görsel, çoklu foto rozeti)
  if (resolved.type === 'post') {
    return (
      <div className={`reka-dm-card-row ${isOwn ? 'reka-dm-card-row--own' : ''}`}>
        {isOwn && renderForwardBtn()}
        <button
          type="button"
          className="reka-dm-post-card"
          onClick={handleOpen}
          aria-label={`@${authorHandle} gönderisini aç`}
        >
          <div className="reka-dm-post-header">
            <RekaAvatar
              src={resolved.authorAvatarUrl || null}
              displayName={resolved.authorDisplayName || authorHandle}
              username={authorHandle}
              size={28}
              disablePhotoPreview
            />
            <span className="reka-dm-post-username">{authorHandle}</span>
          </div>

          {resolved.thumbnailUrl && (
            <div className="reka-dm-post-media-wrap">
              <img
                src={resolved.thumbnailUrl}
                alt={resolved.caption || resolved.title}
                className="reka-dm-post-media"
                loading="lazy"
              />
              {(resolved.mediaCount || 0) > 1 && (
                <span className="reka-dm-post-multi-badge" aria-label="Çoklu fotoğraf">
                  <Layers size={15} />
                </span>
              )}
            </div>
          )}

          {resolved.caption && (
            <div className="reka-dm-post-footer">
              <strong>{authorHandle}</strong>{' '}
              <span>{resolved.caption}</span>
            </div>
          )}
        </button>
        {!isOwn && renderForwardBtn()}
      </div>
    );
  }

  // 4) PROFİL KARTI (Referans Görsel 3 üst: Avatar + İsim + @username + Profili Gör)
  if (resolved.type === 'profile') {
    return (
      <div className={`reka-dm-card-row ${isOwn ? 'reka-dm-card-row--own' : ''}`}>
        {isOwn && renderForwardBtn()}
        <button
          type="button"
          className="reka-dm-profile-card"
          onClick={handleOpen}
          aria-label={`@${authorHandle} profilini aç`}
        >
          <RekaAvatar
            src={resolved.authorAvatarUrl || resolved.thumbnailUrl || null}
            displayName={resolved.authorDisplayName || resolved.title}
            username={authorHandle}
            size={52}
            disablePhotoPreview
          />
          <strong className="reka-dm-profile-name">
            {resolved.authorDisplayName || resolved.title}
          </strong>
          <span className="reka-dm-profile-handle">@{authorHandle}</span>
          {resolved.bio && (
            <span className="reka-dm-profile-bio">{resolved.bio}</span>
          )}
          <span className="reka-dm-profile-cta">Profili Gör</span>
        </button>
        {!isOwn && renderForwardBtn()}
      </div>
    );
  }

  // 5) CANLI YAYIN PAYLAŞIM KARTI
  if (resolved.type === 'hashtag' && resolved.id.startsWith('live:')) {
    return (
      <div className={`reka-dm-card-row ${isOwn ? 'reka-dm-card-row--own' : ''}`}>
        {isOwn && renderForwardBtn()}
        <button
          type="button"
          className="reka-dm-compact-card"
          onClick={handleOpen}
          style={{
            background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.16) 0%, rgba(13, 148, 136, 0.18) 100%)',
            borderColor: 'rgba(34, 211, 238, 0.45)',
          }}
        >
          <span
            className="reka-dm-compact-icon"
            style={{
              background: 'linear-gradient(135deg, #06b6d4 0%, #0d9488 100%)',
              color: '#ffffff',
            }}
          >
            <Radio size={18} />
          </span>
          <div className="reka-dm-compact-copy">
            <strong>{fallbackTitle || resolved.title}</strong>
            <span style={{ color: '#0891b2', fontWeight: 700 }}>CANLI · Yayına Katıl</span>
          </div>
        </button>
        {!isOwn && renderForwardBtn()}
      </div>
    );
  }

  // 6) HASHTAG / DİĞER KARTLAR
  return (
    <button
      type="button"
      className="reka-dm-compact-card"
      onClick={handleOpen}
    >
      <span className="reka-dm-compact-icon">
        {resolved.type === 'hashtag' ? <Hash size={18} /> : <UserIcon size={18} />}
      </span>
      <div className="reka-dm-compact-copy">
        <strong>{resolved.title}</strong>
        <span>{resolved.subtitle}</span>
      </div>
    </button>
  );
}
