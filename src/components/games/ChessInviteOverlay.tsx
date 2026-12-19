import { Check, Crown, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import type { ChessMatchRecord } from '../../games/chess/types';
import {
  respondChessInvite,
  subscribeToIncomingChessInvites,
} from '../../services/chessService';

/**
 * Uygulama içi canlı 3D Satranç daveti & Hızlı Maç eşleşme bildirimi.
 */
export function ChessInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<ChessMatchRecord | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      setInvite(null);
      return;
    }
    return subscribeToIncomingChessInvites(
      user.id,
      (incoming) => {
        // Hızlı maç eşleştiyse direkt odaya yönlendir
        if (incoming.mode === 'quick' && incoming.status === 'active') {
          navigate(`/games/chess/${incoming.id}`);
          return;
        }
        setInvite(incoming);
      },
      (changed) => {
        setInvite((prev) => {
          if (!prev || prev.id !== changed.id) return prev;
          return changed.status === 'pending' ? changed : null;
        });
      }
    );
  }, [user?.id, navigate]);

  if (!invite) return null;
  if (location.pathname === `/games/chess/${invite.id}`) return null;

  const inviterHandle = invite.white_player?.username
    ? `@${invite.white_player.username}`
    : 'Bir arkadaşın';
  const tcLabel =
    invite.time_control_seconds === 0
      ? 'Süresiz'
      : `${Math.round(invite.time_control_seconds / 60)} dk`;

  const handleAccept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await respondChessInvite(invite.id, 'accept');
      const targetId = invite.id;
      setInvite(null);
      navigate(`/games/chess/${targetId}`);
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
      await respondChessInvite(invite.id, 'decline');
    } catch {
      // ignore
    } finally {
      setInvite(null);
      setBusy(false);
    }
  };

  return (
    <div className="reka-chess-invite-toast" role="alert">
      <div className="reka-bil-invite-top">
        <div className="reka-chess-invite-icon">
          <Crown size={18} />
        </div>
        <div className="reka-bil-invite-copy">
          <strong>{inviterHandle} seni 3D Satranç’a davet etti</strong>
          <span>1v1 Canlı Satranç · {tcLabel}</span>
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
