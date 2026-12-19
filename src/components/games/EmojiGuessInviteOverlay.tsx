import { Check, Smile, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  declineEmojiGuessInvite,
  joinEmojiGuessRoom,
  subscribeToIncomingEmojiGuessInvites,
  type IncomingEmojiGuessInviteInfo,
} from '../../services/emojiGuessService';

export function EmojiGuessInviteOverlay() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [invite, setInvite] = useState<IncomingEmojiGuessInviteInfo | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    return subscribeToIncomingEmojiGuessInvites(
      user.id,
      (inv) => setInvite(inv),
      (roomId) => setInvite((cur) => (cur?.room.id === roomId ? null : cur))
    );
  }, [user?.id]);

  if (!invite || location.pathname.startsWith('/games/emojiguess')) return null;

  const hostName = invite.host?.display_name || `@${invite.host?.username || 'oyuncu'}`;

  return (
    <div className="reka-bil-invite-toast" role="dialog" aria-label="Emoji Anlat daveti">
      <div className="reka-bil-invite-toast-head">
        <div
          className="reka-dg-hero-emblem"
          style={{ width: 42, height: 42, background: 'linear-gradient(135deg, #ffd43b, #f59f00)' }}
        >
          <Smile size={21} color="#0f2454" />
        </div>
        <div className="reka-bil-invite-toast-meta">
          <strong>Reka – Emoji Anlat & Tahmin</strong>
          <span>
            {hostName} seni odaya davet etti · {invite.room.category_ids.length} konu (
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
              await declineEmojiGuessInvite(invite.room.id);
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
              const joined = await joinEmojiGuessRoom({ roomId: invite.room.id });
              setInvite(null);
              navigate(`/games/emojiguess/${joined.id}`);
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
