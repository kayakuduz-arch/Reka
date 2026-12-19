import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const {
    session,
    user,
    loading,
    profileLoading,
    isEmailVerified,
    isProfileComplete,
    isRecoveryFlow,
    providerConflict,
  } = useAuth();
  const location = useLocation();

  if (loading || profileLoading) {
    return (
      <main className="auth-viewport" aria-busy="true">
        <div className="auth-card" style={{ alignItems: 'center', padding: '44px 24px' }}>
          <Loader2 size={28} className="spin" color="#5F6D78" aria-hidden="true" />
          <p className="auth-subtitle">Oturumun kontrol ediliyor...</p>
        </div>
      </main>
    );
  }

  if (!session || !user) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  if (isRecoveryFlow) {
    return <Navigate to="/reset-password" replace />;
  }

  if (providerConflict) {
    return <Navigate to="/provider-conflict" replace />;
  }

  if (!isEmailVerified) {
    return (
      <Navigate
        to="/verify-email"
        replace
        state={{ email: user.email || '' }}
      />
    );
  }

  if (!isProfileComplete) {
    return <Navigate to="/complete-profile" replace />;
  }

  return <>{children}</>;
}
