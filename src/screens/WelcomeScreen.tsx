import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { BrandWordmark } from '../components/BrandWordmark';
import { Button } from '../components/Button';
import { RekaAuthError, signInWithGoogle } from '../services/authService';

export function WelcomeScreen() {
  const navigate = useNavigate();
  const { session, loading, isProfileComplete, isEmailVerified } = useAuth();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && session && isEmailVerified) {
      navigate(isProfileComplete ? '/home' : '/complete-profile', { replace: true });
    }
  }, [loading, session, isEmailVerified, isProfileComplete, navigate]);

  const handleGoogleContinue = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      setGoogleLoading(false);
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Google ile giriş başlatılamadı. Lütfen tekrar dene.'
      );
      setGoogleLoading(false);
    }
  };

  return (
    <AuthShell>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '12px',
          paddingTop: '10px',
          paddingBottom: '6px',
        }}
      >
        <BrandWordmark centered showVersion />
        <p className="auth-subtitle" style={{ maxWidth: '280px', fontSize: '1rem' }}>
          Kendin gibi paylaşabileceğin sosyal alan.
        </p>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Button
          variant="primary"
          onClick={() => navigate('/signup')}
          disabled={googleLoading}
        >
          Hesap oluştur
        </Button>

        <p className="auth-footer-text">
          Zaten hesabın var mı?{' '}
          <Link to="/login" className="text-link">
            Giriş yap
          </Link>
        </p>
      </div>

      <div className="auth-divider" aria-hidden="true">
        veya
      </div>

      <Button
        variant="google"
        onClick={handleGoogleContinue}
        loading={googleLoading}
        loadingText="Google’a yönlendiriliyor..."
      >
        Google ile devam et
      </Button>
    </AuthShell>
  );
}
