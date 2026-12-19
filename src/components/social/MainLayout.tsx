import { Compass, Film, Home, Plus, User as UserIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { resolveAvatarUrl } from '../../utils/socialUtils';
import { AccountSwitcherSheet } from './AccountSwitcherSheet';
import { RekaAvatar } from './RekaAvatar';

interface MainLayoutProps {
  children: ReactNode;
  hideBottomNav?: boolean;
  darkNav?: boolean;
  fullBleed?: boolean;
}

const LONG_PRESS_MS = 420;
const DOUBLE_TAP_MS = 350;

// Route geçişlerinde (ör. /home -> /profile) çift dokunmayı kaçırmamak için modül düzeyi zaman damgası
let lastGlobalProfileTapAt = 0;

export function MainLayout({
  children,
  hideBottomNav = false,
  darkNav = false,
  fullBleed = false,
}: MainLayoutProps) {
  const { profile, accounts, switchToLastOtherAccount } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const avatarUrl = resolveAvatarUrl(profile);

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switchToast, setSwitchToast] = useState<string | null>(null);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFiredRef = useRef(false);

  const isCreateActive = location.pathname.startsWith('/create');
  const isReksActive =
    location.pathname === '/reels' || location.pathname === '/reks';
  const isProfileActive =
    location.pathname === '/profile' || location.pathname === '/profile/edit';

  const showSwitchToast = (username: string) => {
    const msg = `@${username} hesabına geçildi`;
    setSwitchToast(msg);
    setTimeout(() => {
      setSwitchToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleProfilePointerDown = () => {
    longPressFiredRef.current = false;
    clearLongPressTimer();
    longPressTimerRef.current = setTimeout(() => {
      longPressFiredRef.current = true;
      lastGlobalProfileTapAt = 0;
      setSwitcherOpen(true);
    }, LONG_PRESS_MS);
  };

  const handleProfilePointerEnd = () => {
    clearLongPressTimer();
  };

  const handleProfileClick = async () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }

    const now = Date.now();
    const isDoubleTap = now - lastGlobalProfileTapAt <= DOUBLE_TAP_MS;

    if (isDoubleTap) {
      lastGlobalProfileTapAt = 0;
      // Birden fazla hesap yoksa çift dokunma ekstra bir işlev göstermez
      if (accounts.length <= 1) {
        return;
      }

      const res = await switchToLastOtherAccount();
      if (res.ok && res.switchedTo) {
        showSwitchToast(res.switchedTo.username);
      } else if (res.requiresReloginEmail) {
        navigate('/login', {
          state: {
            addAccountMode: true,
            email: res.requiresReloginEmail,
            notice: res.error,
          },
        });
      }
      return;
    }

    lastGlobalProfileTapAt = now;
    if (!isProfileActive) {
      navigate('/profile');
    }
  };

  return (
    <div className={`app-shell ${darkNav ? 'app-shell--dark' : ''}`}>
      <div
        className="app-content"
        style={hideBottomNav || fullBleed ? { paddingBottom: 0 } : undefined}
      >
        {children}
      </div>

      {switchToast && (
        <div className="account-switch-toast" role="status" aria-live="polite">
          {switchToast}
        </div>
      )}

      {!hideBottomNav && (
        <nav
          className={`bottom-nav ${darkNav ? 'bottom-nav--dark' : ''}`}
          aria-label="Ana gezinme"
        >
          <NavLink
            to="/home"
            className={({ isActive }) =>
              `bottom-nav-item ${isActive ? 'bottom-nav-item--active' : ''}`
            }
          >
            <Home size={22} aria-hidden="true" />
            <span>Ana Sayfa</span>
          </NavLink>

          <NavLink
            to="/explore"
            className={({ isActive }) =>
              `bottom-nav-item ${isActive ? 'bottom-nav-item--active' : ''}`
            }
          >
            <Compass size={22} aria-hidden="true" />
            <span>Keşfet</span>
          </NavLink>

          <NavLink
            to="/create"
            className={`bottom-nav-create ${
              isCreateActive ? 'bottom-nav-create--active' : ''
            }`}
            aria-label="Oluştur"
          >
            <span className="bottom-nav-create-pill" aria-hidden="true">
              <Plus size={20} strokeWidth={2.5} />
            </span>
            <span>Oluştur</span>
          </NavLink>

          <NavLink
            to="/reels"
            className={() =>
              `bottom-nav-item ${isReksActive ? 'bottom-nav-item--active' : ''}`
            }
          >
            <Film size={22} aria-hidden="true" />
            <span>Reks</span>
          </NavLink>

          <button
            type="button"
            className={`bottom-nav-item bottom-nav-profile-btn ${
              isProfileActive ? 'bottom-nav-item--active' : ''
            }`}
            onPointerDown={handleProfilePointerDown}
            onPointerUp={handleProfilePointerEnd}
            onPointerLeave={handleProfilePointerEnd}
            onPointerCancel={handleProfilePointerEnd}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => void handleProfileClick()}
            aria-label="Profil (Hesap değiştirmek için basılı tut veya çift dokun)"
          >
            {avatarUrl ? (
              <RekaAvatar
                src={avatarUrl}
                displayName={profile?.display_name}
                username={profile?.username}
                size={24}
              />
            ) : (
              <UserIcon size={22} aria-hidden="true" />
            )}
            <span>Profil</span>
          </button>
        </nav>
      )}

      <AccountSwitcherSheet
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        onSwitched={showSwitchToast}
      />
    </div>
  );
}
