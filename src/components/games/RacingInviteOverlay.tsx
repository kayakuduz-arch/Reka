import { Check, Flag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { getTrackSpec } from '../../games/racing/catalog/tracksCatalog';
import {
  declineRacingInvite,
  joinRacingRoom,
  subscribeToIncomingRacingInvites,
  type IncomingRacingInvite,
} from '../../services/racingService';

export function RacingInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingRacingInvite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingRacingInvites(
      user.id,
      (inv) => setInvite(inv),
      (roomId) => setInvite((cur) => (cur?.room.id === roomId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/racing')) return null;

  const hostName = invite.host?.display_name || `@${invite.host?.username || 'oyuncu'}`;
  const track = getTrackSpec(invite.room.track_id);

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="3D Araba Yarışı daveti">
      <div className="reka-bil-invite-toast-head">
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            background: 'linear-gradient(135deg, #7c3aed, #db2777)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Flag size={20} color="#ffffff" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Reka Velocity 3D — Yarışa Davet</strong>
          <span>
            {hostName} · {track.name} · {invite.playerCount}/{invite.room.max_players} oyuncu (#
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
              await declineRacingInvite(invite.room.id);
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
              const joined = await joinRacingRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/racing/${joined.id}`);
            } catch {
              const code = invite.room.room_code;
              setInvite(null);
              navigate(code ? `/games/racing/join/${code}` : `/games/racing/${invite.room.id}`);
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
