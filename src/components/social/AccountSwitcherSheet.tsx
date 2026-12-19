import { CheckCircle2, Loader2, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  MAX_ACCOUNTS_PER_DEVICE,
  normalizeBaseEmail,
  type StoredAccount,
} from '../../services/multiAccountService';
import { resolveAvatarUrl } from '../../utils/socialUtils';
import { AlertBanner } from '../AlertBanner';
import { BottomSheet } from './BottomSheet';
import { RekaAvatar } from './RekaAvatar';
import { CreatorTickBadge } from './CreatorTickBadge';

interface AccountSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
  onSwitched?: (username: string) => void;
}

export function AccountSwitcherSheet({
  open,
  onClose,
  onSwitched,
}: AccountSwitcherSheetProps) {
  const {
    profile,
    user,
    accounts,
    switchingAccount,
    switchAccount,
    removeAccountFromDevice,
  } = useAuth();
  const navigate = useNavigate();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Aktif hesabı en üstte, diğerlerini en son aktif olma sırasına göre listele
  const orderedAccounts: StoredAccount[] = (() => {
    const list = [...accounts];
    if (user && !list.some((a) => a.userId === user.id)) {
      const authEmail = (user.email || '').trim().toLowerCase();
      list.unshift({
        userId: user.id,
        username: profile?.username || authEmail.split('@')[0] || 'reka',
        displayName: profile?.display_name || profile?.username || 'Reka',
        email: authEmail,
        baseEmail: normalizeBaseEmail(authEmail),
        avatarUrl: resolveAvatarUrl(profile),
        accessToken: '',
        refreshToken: '',
        lastActiveAt: Date.now(),
        addedAt: Date.now(),
      });
    }
    return list.sort((a, b) => {
      if (a.userId === user?.id) return -1;
      if (b.userId === user?.id) return 1;
      return b.lastActiveAt - a.lastActiveAt;
    });
  })();

  const deviceLimitReached = orderedAccounts.length >= MAX_ACCOUNTS_PER_DEVICE;

  const handleSelectAccount = async (acc: StoredAccount) => {
    if (acc.userId === user?.id || switchingAccount || busyId) {
      if (acc.userId === user?.id) onClose();
      return;
    }
    setError(null);
    setBusyId(acc.userId);
    try {
      const res = await switchAccount(acc.userId);
      if (res.ok) {
        onClose();
        onSwitched?.(res.switchedTo?.username || acc.username);
      } else if (res.requiresReloginEmail) {
        onClose();
        navigate('/login', {
          state: {
            addAccountMode: true,
            email: res.requiresReloginEmail,
            notice: res.error,
          },
        });
      } else {
        setError(res.error || 'Hesap değiştirilemedi.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSignOutAccount = async (targetUserId: string) => {
    if (busyId || switchingAccount) return;
    setError(null);
    setBusyId(targetUserId);
    try {
      const res = await removeAccountFromDevice(targetUserId);
      if (res.signedOutAll) {
        onClose();
        navigate('/', { replace: true });
      } else if (targetUserId === user?.id) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Çıkış yapılamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddAccount = () => {
    setError(null);
    if (deviceLimitReached) {
      setError(
        `Bu cihazda en fazla ${MAX_ACCOUNTS_PER_DEVICE} hesap bulunabilir (${orderedAccounts.length}/${MAX_ACCOUNTS_PER_DEVICE}). Yeni hesap eklemek için önce bir hesaptan çıkış yap.`
      );
      return;
    }
    onClose();
    navigate('/add-account');
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Hesaplar (${orderedAccounts.length}/${MAX_ACCOUNTS_PER_DEVICE})`}
    >
      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <div className="sheet-menu-list">
        {orderedAccounts.map((acc) => {
          const isActive = acc.userId === user?.id;
          const isRowBusy = busyId === acc.userId;
          const displayAvatar = isActive
            ? resolveAvatarUrl(profile) || acc.avatarUrl
            : acc.avatarUrl;
          const displayUsername = isActive
            ? profile?.username || acc.username
            : acc.username;

          return (
            <div
              key={acc.userId}
              className={`switcher-row ${isActive ? 'switcher-row--active' : ''}`}
            >
              <button
                type="button"
                className="switcher-row-main"
                onClick={() => void handleSelectAccount(acc)}
                disabled={Boolean(busyId) || switchingAccount}
              >
                <RekaAvatar
                  src={displayAvatar}
                  displayName={acc.displayName}
                  username={displayUsername}
                  size={42}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    className="reka-inline-name-with-tick"
                    style={{
                      fontWeight: 700,
                      fontSize: '0.94rem',
                      color: 'var(--mecnun-steel-blue-gray)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    @{displayUsername}
                    <CreatorTickBadge username={displayUsername} size={14} />
                  </div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--mecnun-smoke-blue-gray)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {acc.baseEmail || acc.email}
                  </div>
                </div>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                {isRowBusy ? (
                  <Loader2 size={19} className="spin" color="#5F6D78" />
                ) : (
                  <>
                    {isActive && (
                      <CheckCircle2 size={20} color="#2F6E62" aria-label="Aktif hesap" />
                    )}
                    <button
                      type="button"
                      className="switcher-logout-square"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSignOutAccount(acc.userId);
                      }}
                      disabled={Boolean(busyId) || switchingAccount}
                      aria-label={`@${displayUsername} hesabından çıkış yap`}
                      title="Hesaptan çıkış yap"
                    >
                      <X size={15} strokeWidth={2.6} color="#FFFFFF" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          className="sheet-menu-item"
          onClick={handleAddAccount}
          disabled={Boolean(busyId) || switchingAccount}
        >
          <UserPlus size={20} aria-hidden="true" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span>Başka hesap ekle</span>
            <span style={{ fontSize: '0.74rem', fontWeight: 500, color: 'var(--mecnun-smoke-blue-gray)' }}>
              Aynı e-postada maks. 3 · Bu cihazda maks. 6 hesap
            </span>
          </div>
        </button>
      </div>
    </BottomSheet>
  );
}
