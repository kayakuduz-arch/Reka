import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineVampireInvite,
  joinVampireRoom,
  subscribeToIncomingVampireInvites,
  type IncomingVampireInvite,
} from '../../services/vampireService';

export function VampireInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingVampireInvite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) {
      setInvite(null);
      return;
    }
    return subscribeToIncomingVampireInvites(
      user.id,
      (info) => setInvite(info),
      (dismissedId) => setInvite((prev) => (prev?.room.id === dismissedId ? null : prev))
    );
  }, [user?.id]);

  if (!invite) return null;
  if (location.pathname === `/games/vampire/${invite.room.id}`) return null;

  const hostHandle = invite.host?.username
    ? `@${invite.host.username}`
    : invite.host?.display_name || 'Bir arkadaşın';

  const modeLabel =
    invite.room.mode === 'quick'
      ? 'Hızlı Maç'
      : invite.room.mode === 'friends'
        ? 'Arkadaş Odası'
        : 'Özel Oda';

  return (
    <div className="reka-bg-invite-toast" role="alert">
      <div className="reka-bil-invite-top">
        <div className="reka-vv-hero-emblem" style={{ width: 42, height: 42, fontSize: '1.25rem' }}>
          <span>🦇</span>
        </div>
        <div className="reka-bil-invite-copy">
          <strong>Vampir Köylü oyununa davet edildin</strong>
          <span>
            {hostHandle} · {invite.playerCount}/{invite.room.max_players} oyuncu · {modeLabel} (#
            {invite.room.room_code})
          </span>
        </div>
      </div>
      <div className="reka-bil-invite-actions">
        <button
          type="button"
          className="reka-bil-invite-btn reka-bil-invite-btn--decline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await declineVampireInvite(invite.room.id).catch(() => {});
            setInvite(null);
            setBusy(false);
          }}
        >
          <X size={14} />
          <span>Reddet</span>
        </button>
        <button
          type="button"
          className="reka-bil-invite-btn reka-bil-invite-btn--accept"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const joined = await joinVampireRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/vampire/${joined.id}`);
            } catch {
              setInvite(null);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Check size={14} />
          <span>Katıl</span>
        </button>
      </div>
    </div>
  );
}
