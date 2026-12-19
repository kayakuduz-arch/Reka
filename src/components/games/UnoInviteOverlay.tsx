import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineUnoInvite,
  joinUnoRoom,
  subscribeToIncomingUnoInvites,
  type IncomingUnoInviteInfo,
} from '../../services/unoService';

/**
 * Uygulama içi canlı UNO oda davet bildirimi.
 * Arkadaşın özel UNO odasına davet ettiğinde anında üstte belirir.
 */
export function UnoInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingUnoInviteInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      setInvite(null);
      return;
    }
    return subscribeToIncomingUnoInvites(
      user.id,
      (info) => {
        setInvite(info);
      },
      (dismissedRoomId) => {
        setInvite((prev) => (prev?.room.id === dismissedRoomId ? null : prev));
      }
    );
  }, [user?.id]);

  if (!invite) return null;
  if (location.pathname === `/games/uno/${invite.room.id}`) return null;

  const hostHandle = invite.host?.username
    ? `@${invite.host.username}`
    : invite.host?.display_name || 'Bir arkadaşın';

  const handleAccept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const joined = await joinUnoRoom({ roomId: invite.room.id });
      setInvite(null);
      navigate(`/games/uno/${joined.id}`);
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
      await declineUnoInvite(invite.room.id);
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
        <div className="reka-uno-hero-emblem" style={{ width: 40, height: 40 }}>
          <span style={{ width: 32, height: 22, fontSize: '0.68rem' }}>UNO</span>
        </div>
        <div className="reka-bil-invite-copy">
          <strong>{hostHandle} seni UNO’ya davet etti</strong>
          <span>
            Oda #{invite.room.room_code} ·{' '}
            {invite.room.target_score === 0 ? 'Tek Tur' : '500 Puan'} · En fazla{' '}
            {invite.room.max_players} oyuncu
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
          <span>Masaya Katıl</span>
        </button>
      </div>
    </div>
  );
}
