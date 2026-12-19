import { Check, Gamepad2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import type { BilliardsMatchRecord } from '../../games/billiards/types';
import {
  subscribeToIncomingBilliardsInvites,
  supabaseBilliardsTransport,
} from '../../services/billiardsService';

/**
 * Uygulama içi canlı 3D Bilardo davet bildirimi.
 * Rakip DM, Profil veya Oyun Merkezi üzerinden davet gönderdiğinde anında görünür.
 */
export function BilliardsInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<BilliardsMatchRecord | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      setInvite(null);
      return;
    }
    return subscribeToIncomingBilliardsInvites(
      user.id,
      (incoming) => {
        setInvite(incoming);
      },
      (changed) => {
        setInvite((prev) => {
          if (!prev || prev.id !== changed.id) return prev;
          return changed.status === 'pending' ? changed : null;
        });
      }
    );
  }, [user?.id]);

  if (!invite) return null;
  if (location.pathname === `/games/billiards/${invite.id}`) return null;

  const inviterName = invite.player1?.display_name || invite.player1?.username || 'Bir arkadaşın';
  const inviterHandle = invite.player1?.username ? `@${invite.player1.username}` : inviterName;

  const handleAccept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await supabaseBilliardsTransport.respondInvite(invite.id, 'accept');
      const targetId = invite.id;
      setInvite(null);
      navigate(`/games/billiards/${targetId}`);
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
      await supabaseBilliardsTransport.respondInvite(invite.id, 'decline');
    } catch {
      // ignore
    } finally {
      setInvite(null);
      setBusy(false);
    }
  };

  return (
    <div className="reka-bil-invite-toast" role="alert">
      <div className="reka-bil-invite-top">
        <div className="reka-bil-invite-icon">
          <Gamepad2 size={18} />
        </div>
        <div className="reka-bil-invite-copy">
          <strong>{inviterHandle} seni 3D Bilardo’ya davet etti</strong>
          <span>1v1 Canlı 8-Top Maçı · Katılmak ister misin?</span>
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
          <span>Oyuna Gir</span>
        </button>
      </div>
    </div>
  );
}
