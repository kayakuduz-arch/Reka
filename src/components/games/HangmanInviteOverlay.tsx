import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { getHangmanTopicMeta } from '../../games/hangman/topics';
import {
  declineHangmanInvite,
  joinHangmanRoom,
  subscribeToIncomingHangmanInvites,
  type IncomingHangmanInviteInfo,
} from '../../services/hangmanService';

/**
 * Uygulama içi canlı Adam Asmaca 3D oda davet bildirimi.
 */
export function HangmanInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingHangmanInviteInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      setInvite(null);
      return;
    }
    return subscribeToIncomingHangmanInvites(
      user.id,
      (info) => setInvite(info),
      (dismissedRoomId) =>
        setInvite((prev) => (prev?.room.id === dismissedRoomId ? null : prev))
    );
  }, [user?.id]);

  if (!invite) return null;
  if (location.pathname === `/games/hangman/${invite.room.id}`) return null;

  const hostHandle = invite.host?.username
    ? `@${invite.host.username}`
    : invite.host?.display_name || 'Bir arkadaşın';

  const topicLabel =
    invite.room.topic_id === 'random'
      ? 'Rastgele Konu'
      : getHangmanTopicMeta(invite.room.topic_id).name;

  const handleAccept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const joined = await joinHangmanRoom({ roomId: invite.room.id });
      setInvite(null);
      navigate(`/games/hangman/${joined.id}`);
    } catch {
      setInvite(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await declineHangmanInvite(invite.room.id);
    } catch {
      // ignore
    } finally {
      setInvite(null);
      setBusy(false);
    }
  };

  return (
    <div className="reka-bg-invite-toast" role="alert">
      <div className="reka-bil-invite-top">
        <div className="reka-hm-hero-emblem" style={{ width: 42, height: 42 }}>
          <span style={{ fontSize: '1.15rem' }}>🪢</span>
        </div>
        <div className="reka-bil-invite-copy">
          <strong>{hostHandle} seni Adam Asmaca 3D’ye davet etti</strong>
          <span>
            Oda #{invite.room.room_code} · {topicLabel} · {invite.room.total_rounds} Tur · 5 Kalp
          </span>
        </div>
      </div>
      <div className="reka-bil-invite-actions">
        <button
          type="button"
          className="reka-bil-invite-btn reka-bil-invite-btn--decline"
          disabled={busy}
          onClick={() => void handleDecline()}
        >
          <X size={14} />
          <span>Reddet</span>
        </button>
        <button
          type="button"
          className="reka-bil-invite-btn reka-bil-invite-btn--accept"
          disabled={busy}
          onClick={() => void handleAccept()}
        >
          <Check size={14} />
          <span>Yarışa Katıl</span>
        </button>
      </div>
    </div>
  );
}
