import { Music2, Radio, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSharedListening } from '../../context/SharedListeningContext';
import { RekaAvatar } from '../social/RekaAvatar';
import { SharedFullPlayerModal } from './SharedFullPlayerModal';
import { SharedMusicPanelSheet } from './SharedMusicPanelSheet';

export function SharedListeningOverlays() {
  const navigate = useNavigate();
  const {
    pendingInvites,
    acceptInvite,
    declineInvite,
    systemToast,
    clearSystemToast,
    continueAfterCallPrompt,
    confirmContinueAfterCall,
    endAfterCallPrompt,
    session,
    currentTrack,
    peerInfo,
  } = useSharedListening();

  const topInvite = pendingInvites[0] || null;

  return (
    <>
      {/* Uygulama İçi Canlı Davet Bildirimi (uygulamanın herhangi bir ekranında görünür) */}
      {topInvite && (
        <div className="reka-sl-invite-toast" role="alertdialog" aria-label="Beraber Dinle daveti">
          <div className="reka-sl-invite-top">
            <RekaAvatar
              src={topInvite.inviter?.avatar_url}
              displayName={topInvite.inviter?.display_name || 'Reka'}
              username={topInvite.inviter?.username || 'reka'}
              size={38}
              disablePhotoPreview
            />
            <div className="reka-sl-invite-text">
              <strong>
                🎵 {topInvite.inviter?.display_name || `@${topInvite.inviter?.username || 'Kullanıcı'}`}{' '}
                seninle müzik dinlemek istiyor
              </strong>
              <span>
                {topInvite.invite_kind === 'playlist' && topInvite.playlist_title
                  ? `Çalma Listesi: ${topInvite.playlist_title}`
                  : topInvite.track
                    ? `${topInvite.track.title} · ${topInvite.track.artist}`
                    : 'Ortak dinleme oturumu'}
              </span>
            </div>
          </div>
          <div className="reka-sl-invite-actions">
            <button
              type="button"
              className="reka-sl-invite-btn reka-sl-invite-btn--decline"
              onClick={() => void declineInvite(topInvite.id)}
            >
              Reddet
            </button>
            <button
              type="button"
              className="reka-sl-invite-btn reka-sl-invite-btn--accept"
              onClick={() => {
                const convId = topInvite.conversation_id;
                void acceptInvite(topInvite).then(() => {
                  if (convId && !window.location.pathname.includes(convId)) {
                    navigate(`/messages/${convId}`);
                  }
                });
              }}
            >
              Katıl
            </button>
          </div>
        </div>
      )}

      {/* Aramadan Mesajlaşmaya Kesintisiz Devam İstemi */}
      {continueAfterCallPrompt && session && currentTrack && (
        <div className="reka-sl-continue-banner" role="dialog" aria-label="Beraber dinlemeye devam et">
          <div className="reka-sl-invite-top">
            <div className="reka-sl-continue-icon">
              <Radio size={18} />
            </div>
            <div className="reka-sl-invite-text">
              <strong>Müziği birlikte dinlemeye devam etmek ister misin?</strong>
              <span>
                {currentTrack.title}
                {peerInfo ? ` · @${peerInfo.username}` : ''}
              </span>
            </div>
          </div>
          <div className="reka-sl-invite-actions">
            <button
              type="button"
              className="reka-sl-invite-btn reka-sl-invite-btn--decline"
              onClick={() => void endAfterCallPrompt()}
            >
              Bitir
            </button>
            <button
              type="button"
              className="reka-sl-invite-btn reka-sl-invite-btn--accept"
              onClick={() => {
                confirmContinueAfterCall();
                if (session.conversation_id && !window.location.pathname.includes(session.conversation_id)) {
                  navigate(`/messages/${session.conversation_id}`);
                }
              }}
            >
              Devam Et
            </button>
          </div>
        </div>
      )}

      {/* Sistem Bildirimi (Ayrılma / Davet / Senkron) */}
      {systemToast && (
        <div className="reka-sl-sys-toast" role="status">
          <Music2 size={15} />
          <span>{systemToast}</span>
          <button type="button" onClick={clearSystemToast} aria-label="Kapat">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Alt Müzik Paneli & Tam Ekran Oynatıcı */}
      <SharedMusicPanelSheet />
      <SharedFullPlayerModal />
    </>
  );
}
