import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { validateEmail } from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { BrandWordmark } from '../components/BrandWordmark';
import { Button } from '../components/Button';
import { PasswordField } from '../components/PasswordField';
import { TextField } from '../components/TextField';
import {
  RekaAuthError,
  resendSignupOtp,
  signInWithEmail,
  signInWithGoogle,
} from '../services/authService';

import {
  checkAccountLimits,
  upsertStoredAccount,
} from '../services/multiAccountService';

interface LoginLocationState {
  notice?: string;
  email?: string;
  addAccountMode?: boolean;
}

export function LoginScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) || null;

  const {
    session,
    profile,
    accounts,
    loading,
    isEmailVerified,
    isProfileComplete,
    refreshAccount,
  } = useAuth();
  const isAddAccountMode = Boolean(state?.addAccountMode);

  const [email, setEmail] = useState(state?.email || '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(state?.notice || null);

  useEffect(() => {
    if (!isAddAccountMode && !loading && session && isEmailVerified) {
      navigate(isProfileComplete ? '/home' : '/complete-profile', { replace: true });
    }
  }, [isAddAccountMode, loading, session, isEmailVerified, isProfileComplete, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!password) {
      setError('Lütfen şifreni gir.');
      return;
    }

    if (isAddAccountMode) {
      const limit = checkAccountLimits(accounts, email);
      if (!limit.allowed) {
        setError(limit.reason);
        return;
      }
      if (session) {
        upsertStoredAccount(session, profile, true);
      }
    }

    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
      const records = await refreshAccount();
      const complete = Boolean(
        records?.profile?.username && records?.userPrivate?.birth_date
      );
      navigate(complete ? '/home' : '/complete-profile', { replace: true });
    } catch (err) {
      if (err instanceof RekaAuthError && err.code === 'email_not_confirmed') {
        // Kullanıcı e-postasını doğrulamamış: doğrulama kodu ekranına yönlendir
        try {
          await resendSignupOtp(email);
        } catch {
          // Hız sınırına takılsa bile mevcut kodla doğrulama ekranına devam et
        }
        navigate('/verify-email', {
          replace: true,
          state: {
            email: email.trim().toLowerCase(),
            fromUnverifiedLogin: true,
          },
        });
        return;
      }

      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'E-posta veya şifre hatalı.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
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

  const busy = submitting || googleLoading;

  return (
    <AuthShell
      onBack={() => navigate(isAddAccountMode ? '/home' : '/')}
      backDisabled={busy}
    >
      <div className="auth-header auth-header--center" style={{ gap: 10 }}>
        <BrandWordmark size="sm" centered />
        <h1 className="auth-title">
          {isAddAccountMode ? 'Mevcut hesap ekle' : 'Tekrar hoş geldin'}
        </h1>
        <p className="auth-subtitle">
          {isAddAccountMode
            ? 'Başka bir Reka hesabına giriş yaparak bu cihaza ekle.'
            : 'Reka hesabına giriş yap.'}
        </p>
      </div>

      {notice && <AlertBanner variant="success">{notice}</AlertBanner>}
      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <TextField
          label="E-posta"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          placeholder="ornek@gmail.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
        />

        <PasswordField
          label="Şifre"
          name="password"
          autoComplete="current-password"
          placeholder="Şifreni gir"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
        />

        <div className="inline-link-row">
          <Link to="/reset-password" className="text-link" style={{ fontSize: '0.88rem' }}>
            Şifreni mi unuttun?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          disabled={!email.trim() || !password || googleLoading}
          loading={submitting}
          loadingText="Giriş yapılıyor..."
        >
          Giriş yap
        </Button>
      </form>

      <div className="auth-divider" aria-hidden="true">
        veya
      </div>

      <Button
        variant="google"
        onClick={handleGoogleLogin}
        disabled={submitting}
        loading={googleLoading}
        loadingText="Google’a yönlendiriliyor..."
      >
        Google ile devam et
      </Button>

      <p className="auth-footer-text">
        Hesabın yok mu?{' '}
        <Link to="/signup" className="text-link">
          Hesap oluştur
        </Link>
      </p>
    </AuthShell>
  );
}
