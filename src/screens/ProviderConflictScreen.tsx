import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { BrandWordmark } from '../components/BrandWordmark';
import { Button } from '../components/Button';

export function ProviderConflictScreen() {
  const navigate = useNavigate();
  const {
    session,
    providerConflict,
    clearProviderConflict,
    isProfileComplete,
    signOut,
  } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleUseEmailLogin = async () => {
    const email = providerConflict?.email || '';
    setSigningOut(true);
    try {
      if (session) {
        await signOut();
      } else {
        clearProviderConflict();
      }
      navigate('/login', {
        replace: true,
        state: {
          email,
          notice:
            'Mevcut hesabına e-posta adresin ve şifren ile giriş yapabilirsin.',
        },
      });
    } finally {
      setSigningOut(false);
    }
  };

  const handleContinueUnified = () => {
    clearProviderConflict();
    navigate(isProfileComplete ? '/home' : '/complete-profile', { replace: true });
  };

  return (
    <AuthShell>
      <div className="auth-header auth-header--center" style={{ gap: 10 }}>
        <BrandWordmark size="sm" centered />
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            backgroundColor: '#C7E3EA',
            color: '#5F6D78',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 4,
          }}
        >
          <ShieldAlert size={24} aria-hidden="true" />
        </div>
        <h1 className="auth-title">Bu e-posta zaten kayıtlı</h1>
      </div>

      <AlertBanner variant="info">
        {providerConflict?.reason ||
          'Bu e-posta adresiyle daha önce e-posta ve şifre kullanılarak oluşturulmuş bir Reka hesabı bulundu. Çift hesap oluşmaması için mevcut hesabınla devam edebilirsin.'}
      </AlertBanner>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Button
          variant="primary"
          onClick={handleUseEmailLogin}
          loading={signingOut}
          loadingText="Yönlendiriliyor..."
        >
          E-posta ve şifre ile giriş yap
        </Button>

        {session && (
          <Button
            variant="secondary"
            onClick={handleContinueUnified}
            disabled={signingOut}
          >
            Mevcut hesabımla devam et
          </Button>
        )}
      </div>
    </AuthShell>
  );
}
