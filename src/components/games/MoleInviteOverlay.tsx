import { Check, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineMoleInvite,
  joinMoleRoom,
  subscribeToIncomingMoleInvites,
  type IncomingMoleInviteInfo,
} from '../../services/moleService';

export function MoleInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingMoleInviteInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingMoleInvites(
      user.id,
      (inv) => setInvite(inv),
      (roomId) => setInvite((cur) => (cur?.room.id === roomId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/mole')) return null;

  const hostName = invite.host?.display_name || `@${invite.host?.username || 'oyuncu'}`;
  const modeLabel = invite.room.game_mode === 'close_word' ? 'Yakın Kelimeli' : 'Klasik Mod';

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="Köstebek Kim daveti">
      <div className="reka-bil-invite-toast-head">
        <div
          className="reka-dg-hero-emblem"
          style={{ width: 42, height: 42, background: 'linear-gradient(135deg, #2563eb, #38bdf8)' }}
        >
          <Search size={20} color="#ffffff" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Reka – Köstebek Kim?</strong>
          <span>
            {hostName} seni odaya davet etti · {modeLabel} ({invite.room.room_code})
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
              await declineMoleInvite(invite.room.id);
            } finally {
              setBusy(false);
              setInvite(null);
            }
          }}
        >
          <X size={15} />
          Reddet
        </button>

        <button
          type="button"
          className="reka-bil-mini-accept"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const joined = await joinMoleRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/mole/${joined.id}`);
            } catch {
              setInvite(null);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Check size={15} />
          Katıl
        </button>
      </div>
    </div>
  );
}
