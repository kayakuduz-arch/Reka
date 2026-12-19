import { Bomb, Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineLiarCafeInvite,
  joinLiarCafeRoom,
  subscribeToIncomingLiarCafeInvites,
  type IncomingLiarCafeInviteInfo,
} from '../../services/liarCafeService';

export function LiarCafeInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingLiarCafeInviteInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingLiarCafeInvites(
      user.id,
      (inv) => setInvite(inv),
      (roomId) => setInvite((cur) => (cur?.room.id === roomId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/liarcafe')) return null;

  const hostName = invite.host?.display_name || `@${invite.host?.username || 'oyuncu'}`;

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="Yalancı Kahvehane daveti">
      <div className="reka-bil-invite-toast-head">
        <div className="reka-lc-hero-emblem" style={{ width: 42, height: 42, fontSize: '1.15rem' }}>
          <Bomb size={20} color="#fde68a" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Yalancı Kahvehane 3D</strong>
          <span>
            {hostName} seni blöf ve bomba masasına davet etti · 2–{invite.room.max_players} oyuncu (#
            {invite.room.room_code})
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
              await declineLiarCafeInvite(invite.room.id);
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
              const joined = await joinLiarCafeRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/liarcafe/${joined.id}`);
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
