import { CheckCircle2, Loader2, Mail, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  getTodayIsoDate,
  maskEmail,
  validateBirthDate,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validatePasswordConfirm,
  validateUsernameFormat,
} from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/Button';
import { OtpInput } from '../components/OtpInput';
import { PasswordField } from '../components/PasswordField';
import { TextField } from '../components/TextField';
import {
  checkUsernameAvailability,
  RekaAuthError,
  resendSignupOtp,
  signUpWithEmail,
  verifySignupOtp,
} from '../services/authService';
import type { UsernameAvailabilityStatus } from '../types/auth';

type SignupStep = 1 | 2 | 3;

const RESEND_COOLDOWN_SECONDS = 60;

export function SignupFlowScreen() {
  const navigate = useNavigate();
  const { refreshAccount } = useAuth();

  const [step, setStep] = useState<SignupStep>(1);

  // Adım 1 alanları
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [touchedStep1, setTouchedStep1] = useState({
    displayName: false,
    username: false,
    birthDate: false,
  });

  // Kullanıcı adı benzersizlik durumu
  const [usernameStatus, setUsernameStatus] =
    useState<UsernameAvailabilityStatus>('idle');
  const [usernameCheckError, setUsernameCheckError] = useState<string | null>(null);

  // Adım 2 alanları
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touchedStep2, setTouchedStep2] = useState({
    email: false,
    password: false,
    confirmPassword: false,
  });
  const [submittingStep2, setSubmittingStep2] = useState(false);
  const [step2Error, setStep2Error] = useState<string | null>(null);

  // Adım 3 (6 haneli OTP)
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  // Anlık doğrulamalar
  const displayNameError = validateDisplayName(displayName);
  const usernameFormatError = validateUsernameFormat(username);
  const birthDateError = validateBirthDate(birthDate);

  const emailError = validateEmail(email);
  const passwordError = validatePassword(password);
  const confirmPasswordError = validatePasswordConfirm(password, confirmPassword);

  // Kullanıcı adı benzersizlik kontrolü (veritabanı RPC, debounce)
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
        if (res.available) {
          setUsernameStatus('available');
        } else {
          setUsernameStatus('taken');
        }
      } catch (err) {
        if (cancelled) return;
        setUsernameStatus('error');
        setUsernameCheckError(
          err instanceof RekaAuthError
            ? err.message
            : 'Kullanıcı adı kontrol edilemedi. Bağlantını kontrol edip tekrar dene.'
        );
      }
    }, 380);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, usernameFormatError]);

  // 60 saniyelik yeniden gönderim geri sayımı
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const isStep1Valid =
    !displayNameError &&
    !usernameFormatError &&
    !birthDateError &&
    usernameStatus === 'available';

  const isStep2Valid = !emailError && !passwordError && !confirmPasswordError;

  const handleStep1Submit = (e: FormEvent) => {
    e.preventDefault();
    setTouchedStep1({ displayName: true, username: true, birthDate: true });
    if (!isStep1Valid) return;
    setStep(2);
  };

  const handleStep2Submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouchedStep2({ email: true, password: true, confirmPassword: true });
    setStep2Error(null);
    if (!isStep2Valid) return;

    setSubmittingStep2(true);
    try {
      const result = await signUpWithEmail({
        email: email.trim().toLowerCase(),
        password,
        username: username.trim().toLowerCase(),
        displayName: displayName.trim(),
        birthDate,
      });

      if (result.requiresEmailVerification) {
        setOtpCode('');
        setOtpError(null);
        setOtpInfo(null);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setStep(3);
      } else {
        await refreshAccount();
        navigate('/home', { replace: true });
      }
    } catch (err) {
      setStep2Error(
        err instanceof RekaAuthError
          ? err.message
          : 'Hesap oluşturulurken bir hata oluştu. Lütfen tekrar dene.'
      );
    } finally {
      setSubmittingStep2(false);
    }
  };

  const handleVerifyOtp = useCallback(
    async (codeToVerify: string) => {
      const cleaned = codeToVerify.replace(/\D/g, '');
      if (cleaned.length !== 6 || verifyingOtp) return;

      setOtpError(null);
      setOtpInfo(null);
      setVerifyingOtp(true);

      try {
        await verifySignupOtp(email, cleaned);
        const records = await refreshAccount();
        const complete = Boolean(
          records?.profile?.username && records?.userPrivate?.birth_date
        );
        navigate(complete ? '/home' : '/complete-profile', { replace: true });
      } catch (err) {
        setOtpError(
          err instanceof RekaAuthError
            ? err.message
            : 'Kod doğrulanamadı. Lütfen kontrol edip tekrar dene.'
        );
      } finally {
        setVerifyingOtp(false);
      }
    },
    [email, navigate, refreshAccount, verifyingOtp]
  );

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending) return;
    setOtpError(null);
    setOtpInfo(null);
    setResending(true);

    try {
      await resendSignupOtp(email);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setOtpCode('');
      setOtpInfo('Yeni 6 haneli doğrulama kodu e-posta adresine gönderildi.');
    } catch (err) {
      setOtpError(
        err instanceof RekaAuthError
          ? err.message
          : 'Kod tekrar gönderilemedi. Biraz sonra tekrar dene.'
      );
    } finally {
      setResending(false);
    }
  };

  const handleBack = () => {
    if (step === 1) {
      navigate('/');
    } else if (step === 2) {
      setStep2Error(null);
      setStep(1);
    } else if (step === 3) {
      setOtpError(null);
      setStep(2);
    }
  };

  const usernameResolvedError = (() => {
    if (!touchedStep1.username && !username) return null;
    if (usernameFormatError) return usernameFormatError;
    if (usernameStatus === 'taken') return 'Bu kullanıcı adı zaten alınmış.';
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
    <AuthShell
      onBack={handleBack}
      backDisabled={submittingStep2 || verifyingOtp}
      step={{
        current: step,
        total: 3,
        label:
          step === 1
            ? 'Temel bilgiler'
            : step === 2
              ? 'E-posta ve şifre'
              : 'E-posta doğrulama',
      }}
    >
      {step === 1 && (
        <>
          <header className="auth-header">
            <h1 className="auth-title">Seni tanıyalım</h1>
            <p className="auth-subtitle">
              Reka profilin için birkaç temel bilgi ile başlayalım.
            </p>
          </header>

          <form className="auth-form" onSubmit={handleStep1Submit} noValidate>
            <TextField
              label="İsim"
              name="displayName"
              placeholder="Örn. Deniz Kaya"
              autoComplete="name"
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onBlur={() =>
                setTouchedStep1((prev) => ({ ...prev, displayName: true }))
              }
              error={touchedStep1.displayName ? displayNameError : null}
              valid={Boolean(displayName) && !displayNameError}
              hint="Profilinde görünecek ad (2–50 karakter)."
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
                setTouchedStep1((prev) => ({ ...prev, username: true }));
                setUsername(e.target.value);
              }}
              onBlur={() =>
                setTouchedStep1((prev) => ({ ...prev, username: true }))
              }
              suffix={usernameSuffix}
              error={usernameResolvedError}
              successMessage={
                usernameStatus === 'available'
                  ? 'Harika, bu kullanıcı adı kullanılabilir.'
                  : null
              }
              valid={usernameStatus === 'available'}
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
                setTouchedStep1((prev) => ({ ...prev, birthDate: true }));
                setBirthDate(e.target.value);
              }}
              onBlur={() =>
                setTouchedStep1((prev) => ({ ...prev, birthDate: true }))
              }
              error={touchedStep1.birthDate ? birthDateError : null}
              valid={Boolean(birthDate) && !birthDateError}
              hint="Doğum tarihin herkese açık profilinde yer almaz; yalnızca senin erişebileceğin gizli alanda saklanır."
            />

            <Button type="submit" variant="primary" disabled={!isStep1Valid}>
              Devam
            </Button>
          </form>

          <p className="auth-footer-text">
            Zaten hesabın var mı?{' '}
            <Link to="/login" className="text-link">
              Giriş yap
            </Link>
          </p>
        </>
      )}

      {step === 2 && (
        <>
          <header className="auth-header">
            <h1 className="auth-title">E-posta ve şifre</h1>
            <p className="auth-subtitle">
              Giriş bilgilerin için geçerli bir e-posta adresi ve güçlü bir şifre belirle.
            </p>
          </header>

          {step2Error && <AlertBanner variant="error">{step2Error}</AlertBanner>}

          <form className="auth-form" onSubmit={handleStep2Submit} noValidate>
            <TextField
              label="E-posta adresi"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder="ornek@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() =>
                setTouchedStep2((prev) => ({ ...prev, email: true }))
              }
              error={touchedStep2.email ? emailError : null}
              valid={Boolean(email) && !emailError}
              disabled={submittingStep2}
            />

            <PasswordField
              label="Şifre"
              name="password"
              autoComplete="new-password"
              placeholder="En az 8 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() =>
                setTouchedStep2((prev) => ({ ...prev, password: true }))
              }
              error={touchedStep2.password ? passwordError : null}
              showStrength
              disabled={submittingStep2}
            />

            <PasswordField
              label="Şifre tekrar"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Şifreni tekrar gir"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onBlur={() =>
                setTouchedStep2((prev) => ({ ...prev, confirmPassword: true }))
              }
              error={touchedStep2.confirmPassword ? confirmPasswordError : null}
              disabled={submittingStep2}
            />

            <Button
              type="submit"
              variant="primary"
              disabled={!isStep2Valid}
              loading={submittingStep2}
              loadingText="Doğrulama kodu gönderiliyor..."
            >
              Devam
            </Button>
          </form>
        </>
      )}

      {step === 3 && (
        <>
          <header className="auth-header auth-header--center">
            <h1 className="auth-title">E-postanı doğrula</h1>
            <p className="auth-subtitle">
              <strong>{maskEmail(email)}</strong> adresine 6 haneli bir kod gönderdik.
            </p>
            <div className="otp-email-pill" style={{ marginTop: 6 }}>
              <Mail size={15} aria-hidden="true" />
              <span>{maskEmail(email)}</span>
            </div>
          </header>

          {otpError && <AlertBanner variant="error">{otpError}</AlertBanner>}
          {otpInfo && <AlertBanner variant="success">{otpInfo}</AlertBanner>}

          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleVerifyOtp(otpCode);
            }}
          >
            <OtpInput
              value={otpCode}
              onChange={(next) => {
                setOtpError(null);
                setOtpCode(next);
              }}
              onComplete={(code) => {
                void handleVerifyOtp(code);
              }}
              disabled={verifyingOtp}
              hasError={Boolean(otpError)}
            />

            <Button
              type="submit"
              variant="primary"
              disabled={otpCode.length !== 6}
              loading={verifyingOtp}
              loadingText="Kod doğrulanıyor..."
            >
              Doğrula
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={handleResendOtp}
              disabled={resendCooldown > 0 || verifyingOtp}
              loading={resending}
              loadingText="Kod yeniden gönderiliyor..."
            >
              {resendCooldown > 0
                ? `Kodu tekrar gönder (${resendCooldown} sn)`
                : 'Kodu tekrar gönder'}
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
