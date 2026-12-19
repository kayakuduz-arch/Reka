import { Check, Palette, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineDrawGuessInvite,
  joinDrawGuessRoom,
  subscribeToIncomingDrawGuessInvites,
  type IncomingDrawGuessInviteInfo,
} from '../../services/drawGuessService';

export function DrawGuessInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingDrawGuessInviteInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingDrawGuessInvites(
      user.id,
      (inv) => setInvite(inv),
      (roomId) => setInvite((cur) => (cur?.room.id === roomId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/drawguess')) return null;

  const hostName = invite.host?.display_name || `@${invite.host?.username || 'oyuncu'}`;

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="Çiz ve Tahmin daveti">
      <div className="reka-bil-invite-toast-head">
        <div className="reka-dg-hero-emblem" style={{ width: 42, height: 42 }}>
          <Palette size={20} color="#0d224a" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Reka – Çiz ve Tahmin</strong>
          <span>
            {hostName} seni çizim odasına davet etti · {invite.room.category_ids.length} konu (#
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
              await declineDrawGuessInvite(invite.room.id);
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
              const joined = await joinDrawGuessRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/drawguess/${joined.id}`);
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
