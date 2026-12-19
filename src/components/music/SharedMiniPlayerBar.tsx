import { Maximize2, Music2, Pause, Play, Radio } from 'lucide-react';
import { useSharedListening } from '../../context/SharedListeningContext';
import { getChatThemeSurface, getChatThemeSurfaceCssVars } from '../../services/chatThemeSurfaces';
import type { ChatThemeId } from '../../types/messaging';
import { SHARED_SYNC_STATUS_LABELS } from '../../types/sharedListening';

interface SharedMiniPlayerBarProps {
  /** Sadece bu birebir sohbete ait oturum varsa gösterilir */
  conversationId: string;
  chatThemeId?: ChatThemeId;
  variant?: 'chat' | 'call';
}

export function SharedMiniPlayerBar({
  conversationId,
  chatThemeId,
  variant = 'chat',
}: SharedMiniPlayerBarProps) {
  const {
    session,
    isSoloMode,
    currentTrack,
    syncStatus,
    isPlaying,
    togglePlayPause,
    setFullPlayerOpen,
    positionMs,
    durationMs,
  } = useSharedListening();

  // Sadece aktif ortak oturum bu sohbete aitse (veya solo çalıyorsa) göster
  const matchesConv =
    Boolean(session && session.status !== 'ended' && session.conversation_id === conversationId) ||
    isSoloMode;

  if (!matchesConv || !currentTrack) return null;

  const surface = chatThemeId ? getChatThemeSurface(chatThemeId) : null;
  const themeVars = chatThemeId ? getChatThemeSurfaceCssVars(chatThemeId) : undefined;
  const statusLabel = session
    ? SHARED_SYNC_STATUS_LABELS[syncStatus]
    : 'Şimdi çalıyor';
  const progressPct =
    durationMs > 0 ? Math.min(100, Math.max(0, (positionMs / durationMs) * 100)) : 0;

  return (
    <div
      className={`reka-sl-mini-bar reka-sl-mini-bar--${variant} ${
        surface?.isDark ? 'reka-sl-mini-bar--dark' : 'reka-sl-mini-bar--light'
      }`}
      style={themeVars}
      role="region"
      aria-label="Aktif ortak müzik çubuğu"
    >
      <div className="reka-sl-mini-progress" aria-hidden="true">
        <div className="reka-sl-mini-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <button
        type="button"
        className="reka-sl-mini-main"
        onClick={() => setFullPlayerOpen(true)}
      >
        {currentTrack.coverUrl ? (
          <img src={currentTrack.coverUrl} alt="" className="reka-sl-mini-cover" />
        ) : (
          <div className="reka-sl-mini-cover reka-sl-track-cover--empty">
            <Music2 size={16} />
          </div>
        )}
        <div className="reka-sl-mini-info">
          <div className="reka-sl-mini-title-row">
            <strong>{currentTrack.title}</strong>
          </div>
          <div className="reka-sl-mini-sub-row">
            <span className="reka-sl-mini-artist">{currentTrack.artist}</span>
            <span className="reka-sl-mini-dot">·</span>
            <span
              className={`reka-sl-mini-status ${
                syncStatus === 'listening' && isPlaying ? 'is-live' : ''
              }`}
            >
              <Radio size={10} />
              {statusLabel}
            </span>
          </div>
        </div>
      </button>

      <div className="reka-sl-mini-actions">
        <button
          type="button"
          className="reka-sl-mini-play-btn"
          onClick={() => void togglePlayPause()}
          aria-label={isPlaying ? 'Duraklat' : 'Oynat'}
        >
          {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
        <button
          type="button"
          className="reka-sl-mini-expand-btn"
          onClick={() => setFullPlayerOpen(true)}
          aria-label="Tam ekran oynatıcıyı aç"
        >
          <Maximize2 size={15} />
        </button>
      </div>
    </div>
  );
}
