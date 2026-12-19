import { Check, Flame, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineTruthDareInvite,
  joinTruthDareRoom,
  subscribeToIncomingTruthDareInvites,
  type IncomingTruthDareInvite,
} from '../../services/truthDareService';

export function TruthDareInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingTruthDareInvite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingTruthDareInvites(
      user.id,
      (inv) => setInvite(inv),
      (roomId) => setInvite((cur) => (cur?.room.id === roomId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/truthdare')) return null;

  const hostName = invite.host?.display_name || `@${invite.host?.username || 'oyuncu'}`;

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="Doğruluk mu Cesaret mi daveti">
      <div className="reka-bil-invite-toast-head">
        <div className="reka-td-hero-emblem" style={{ width: 42, height: 42, fontSize: '1.15rem' }}>
          <Flame size={20} color="#fde68a" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Doğruluk mu Cesaret mi?</strong>
          <span>
            {hostName} seni 3D şişe masasına davet etti · {invite.playerCount}/
            {invite.room.max_players} oyuncu (#{invite.room.room_code})
          </span>
        </div>
      </div>

      <div className="reka-bil-invite-toast-actions">
        <button
          type="button"
          className="reka-bil-mini-decline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await declineTruthDareInvite(invite.room.id);
            } finally {
              setBusy(false);
              setInvite(null);
            }
          }}
        >
          <X size={15} />
          <span>Reddet</span>
        </button>

        <button
          type="button"
          className="reka-bil-mini-accept"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const joined = await joinTruthDareRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/truthdare/${joined.id}`);
            } catch {
              const fallbackCode = invite.room.room_code;
              setInvite(null);
              navigate(
                fallbackCode
                  ? `/games/truthdare/join/${fallbackCode}`
                  : `/games/truthdare/${invite.room.id}`
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Check size={15} />
          <span>Katıl</span>
        </button>
      </div>
    </div>
  );
}
