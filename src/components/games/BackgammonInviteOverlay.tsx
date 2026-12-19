import { Check, Dices, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import type { BackgammonMatchRecord } from '../../games/backgammon/types';
import {
  respondBackgammonInvite,
  subscribeToIncomingBackgammonInvites,
} from '../../services/backgammonService';

/**
 * Uygulama içi canlı Çevrim İçi Tavla davet bildirimi.
 * Rakip DM, Profil veya Oyun Merkezi üzerinden özel tavla odası kurduğunda anında görünür.
 */
export function BackgammonInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<BackgammonMatchRecord | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      setInvite(null);
      return;
    }
    return subscribeToIncomingBackgammonInvites(
      user.id,
      (incoming) => {
        setInvite(incoming);
      },
      (changed) => {
        setInvite((prev) => {
          if (!prev || prev.id !== changed.id) return prev;
          return changed.status === 'waiting' ? changed : null;
        });
      }
    );
  }, [user?.id]);

  if (!invite) return null;
  if (location.pathname === `/games/backgammon/${invite.id}`) return null;

  const inviterHandle = invite.player1?.username
    ? `@${invite.player1.username}`
    : invite.player1?.display_name || 'Bir arkadaşın';

  const handleAccept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await respondBackgammonInvite(invite.id, 'accept');
      const targetId = invite.id;
      setInvite(null);
      navigate(`/games/backgammon/${targetId}`);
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
      await respondBackgammonInvite(invite.id, 'decline');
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
        <div className="reka-bg-invite-icon">
          <Dices size={18} />
        </div>
        <div className="reka-bil-invite-copy">
          <strong>{inviterHandle} seni Tavla’ya davet etti</strong>
          <span>1v1 Çevrim İçi Tavla · Oda #{invite.room_code}</span>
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
          <span>Odaya Gir</span>
        </button>
      </div>
    </div>
  );
}
