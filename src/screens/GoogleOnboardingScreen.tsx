import { CheckCircle2, Loader2, LogOut, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  getTodayIsoDate,
  validateBirthDate,
  validateDisplayName,
  validateUsernameFormat,
} from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { BrandWordmark } from '../components/BrandWordmark';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import {
  checkUsernameAvailability,
  completeUserProfile,
  RekaAuthError,
} from '../services/authService';
import type { UsernameAvailabilityStatus } from '../types/auth';

export function GoogleOnboardingScreen() {
  const navigate = useNavigate();
  const { user, loading, isProfileComplete, refreshAccount, signOut } = useAuth();

  const googleSuggestedName = (() => {
    const meta = user?.user_metadata || {};
    const candidate =
      (typeof meta.display_name === 'string' && meta.display_name) ||
      (typeof meta.full_name === 'string' && meta.full_name) ||
      (typeof meta.name === 'string' && meta.name) ||
      '';
    return candidate.trim().slice(0, 50);
  })();

  const [displayName, setDisplayName] = useState(googleSuggestedName);
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [touched, setTouched] = useState({
    displayName: false,
    username: false,
    birthDate: false,
  });

  const [usernameStatus, setUsernameStatus] =
    useState<UsernameAvailabilityStatus>('idle');
  const [usernameCheckError, setUsernameCheckError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!displayName && googleSuggestedName) {
      setDisplayName(googleSuggestedName);
    }
  }, [googleSuggestedName, displayName]);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/', { replace: true });
    } else if (!loading && isProfileComplete) {
      navigate('/home', { replace: true });
    }
  }, [loading, user, isProfileComplete, navigate]);

  const displayNameError = validateDisplayName(displayName);
  const usernameFormatError = validateUsernameFormat(username);
  const birthDateError = validateBirthDate(birthDate);

  useEffect(() => {
    setUsernameCheckError(null);
    if (!username) {
      setUsernameStatus('idle');
      return;
    }
    if (usernameFormatError) {
      setUsernameStatus('invalid');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');

    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(username);
        if (cancelled) return;
        setUsernameStatus(res.available ? 'available' : 'taken');
      } catch (err) {
        if (cancelled) return;
        setUsernameStatus('error');
        setUsernameCheckError(
          err instanceof RekaAuthError
            ? err.message
            : 'Kullanıcı adı şu anda kontrol edilemedi.'
        );
      }
    }, 380);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, usernameFormatError]);

  const isValid =
    !displayNameError &&
    !usernameFormatError &&
    !birthDateError &&
    usernameStatus === 'available';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ displayName: true, username: true, birthDate: true });
    setError(null);
    if (!isValid) return;

    setSubmitting(true);
    try {
      await completeUserProfile({
        username: username.trim().toLowerCase(),
        displayName: displayName.trim(),
        birthDate,
      });
      await refreshAccount();
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Profil bilgilerin kaydedilemedi. Lütfen tekrar dene.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const usernameResolvedError = (() => {
    if (!touched.username && !username) return null;
    if (usernameFormatError) return usernameFormatError;
    if (usernameStatus === 'taken')
      return 'Bu kullanıcı adı kullanılıyor. Lütfen başka bir kullanıcı adı seç.';
    if (usernameStatus === 'error') return usernameCheckError;
    return null;
  })();

  const usernameSuffix = (() => {
    if (usernameStatus === 'checking') {
      return <Loader2 size={17} className="spin" color="#7D8D99" aria-label="Kontrol ediliyor" />;
    }
    if (usernameStatus === 'available') {
      return <CheckCircle2 size={18} color="#2F6E62" aria-label="Kullanılabilir" />;
    }
    if (usernameStatus === 'taken' || (username && usernameFormatError)) {
      return <XCircle size={18} color="#9B3B48" aria-label="Uygun değil" />;
    }
    return null;
  })();

  return (
    <AuthShell>
      <div className="auth-header">
        <BrandWordmark size="sm" />
        <h1 className="auth-title" style={{ marginTop: 8 }}>
          Profilini tamamla
        </h1>
        <p className="auth-subtitle">
          Reka hesabını açmak için benzersiz bir kullanıcı adı ve doğum tarihini belirle.
        </p>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <TextField
          label="İsim"
          name="displayName"
          placeholder="Görünen adın"
          autoComplete="name"
          maxLength={50}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          onBlur={() => setTouched((prev) => ({ ...prev, displayName: true }))}
          error={touched.displayName ? displayNameError : null}
          valid={Boolean(displayName) && !displayNameError}
          disabled={submitting}
          hint="Google hesabından gelen adın otomatik dolduruldu; istersen düzenleyebilirsin."
        />

        <TextField
          label="Kullanıcı adı"
          name="username"
          prefix="@"
          placeholder="ornek.kullanici"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={30}
          value={username}
          onChange={(e) => {
            setTouched((prev) => ({ ...prev, username: true }));
            setUsername(e.target.value);
          }}
          onBlur={() => setTouched((prev) => ({ ...prev, username: true }))}
          suffix={usernameSuffix}
          error={usernameResolvedError}
          successMessage={
            usernameStatus === 'available'
              ? 'Bu kullanıcı adı kullanılabilir.'
              : null
          }
          valid={usernameStatus === 'available'}
          disabled={submitting}
          hint="3–30 karakter; yalnızca küçük harf, rakam, nokta (.) ve alt çizgi (_)."
        />

        <TextField
          label="Doğum tarihi"
          name="birthDate"
          type="date"
          max={getTodayIsoDate()}
          min="1900-01-01"
          value={birthDate}
          onChange={(e) => {
            setTouched((prev) => ({ ...prev, birthDate: true }));
            setBirthDate(e.target.value);
          }}
          onBlur={() => setTouched((prev) => ({ ...prev, birthDate: true }))}
          error={touched.birthDate ? birthDateError : null}
          valid={Boolean(birthDate) && !birthDateError}
          disabled={submitting}
          hint="Doğum tarihin gizli tutulur ve herkese açık profilinde gösterilmez."
        />

        <Button
          type="submit"
          variant="primary"
          disabled={!isValid || signingOut}
          loading={submitting}
          loadingText="Profilin oluşturuluyor..."
        >
          Reka’ya katıl
        </Button>

        <Button
          type="button"
          variant="ghost"
          leftIcon={<LogOut size={16} aria-hidden="true" />}
          onClick={handleSignOut}
          disabled={submitting}
          loading={signingOut}
          loadingText="Çıkış yapılıyor..."
        >
          Farklı bir hesapla devam et
        </Button>
      </form>
    </AuthShell>
  );
}
