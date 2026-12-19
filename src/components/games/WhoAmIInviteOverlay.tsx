import { Check, HelpCircle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  respondWhoAmIInvite,
  subscribeToIncomingWhoAmIInvites,
  type IncomingWhoAmIInvite,
} from '../../services/whoamiService';

export function WhoAmIInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingWhoAmIInvite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingWhoAmIInvites(
      user.id,
      (inv) => setInvite(inv),
      (matchId) => setInvite((cur) => (cur?.match.id === matchId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/whoami')) return null;

  const inviterName =
    invite.inviter?.display_name || `@${invite.inviter?.username || 'oyuncu'}`;

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="Ben Kimim 3D daveti">
      <div className="reka-bil-invite-toast-head">
        <div className="reka-wa-hero-emblem" style={{ width: 42, height: 42, fontSize: '1.15rem' }}>
          <HelpCircle size={20} color="#fde68a" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Ben Kimim? 3D Daveti</strong>
          <span>
            {inviterName} seni 2 kişilik 3D tahmin maçına davet etti · Tablo #{invite.match.board_id}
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
              await respondWhoAmIInvite(invite.match.id, 'decline');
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
              const m = await respondWhoAmIInvite(invite.match.id, 'accept');
              setInvite(null);
              navigate(`/games/whoami/${m.id}`);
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
