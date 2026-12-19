import { Mail } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  maskEmail,
  validateEmail,
  validatePassword,
  validatePasswordConfirm,
} from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/Button';
import { OtpInput } from '../components/OtpInput';
import { PasswordField } from '../components/PasswordField';
import { TextField } from '../components/TextField';
import {
  RekaAuthError,
  requestPasswordReset,
  updateUserPassword,
  verifyRecoveryOtp,
} from '../services/authService';

type ResetStep = 1 | 2 | 3;

const RESEND_COOLDOWN_SECONDS = 60;

export function ResetPasswordScreen() {
  const navigate = useNavigate();
  const { isRecoveryFlow, setRecoveryFlow, refreshAccount } = useAuth();

  const [step, setStep] = useState<ResetStep>(isRecoveryFlow ? 3 : 1);

  // Adım 1: E-posta
  const [email, setEmail] = useState('');
  const [sendingCode, setSendingCode] = useState(false);

  // Adım 2: 6 haneli kurtarma kodu
  const [otpCode, setOtpCode] = useState('');
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Adım 3: Yeni şifre
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touchedPasswords, setTouchedPasswords] = useState({
    newPassword: false,
    confirmPassword: false,
  });
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (isRecoveryFlow && step < 3) {
      setStep(3);
    }
  }, [isRecoveryFlow, step]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const emailError = validateEmail(email);
  const passwordError = validatePassword(newPassword);
  const confirmPasswordError = validatePasswordConfirm(newPassword, confirmPassword);

  const handleSendCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (emailError) {
      setError(emailError);
      return;
    }

    setSendingCode(true);
    try {
      await requestPasswordReset(email);
      setOtpCode('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep(2);
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Kurtarma kodu gönderilemedi. Lütfen tekrar dene.'
      );
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyCode = useCallback(
    async (code: string) => {
      const cleaned = code.replace(/\D/g, '');
      if (cleaned.length !== 6 || verifyingCode) return;

      setError(null);
      setInfo(null);
      setVerifyingCode(true);
      try {
        setRecoveryFlow(true);
        await verifyRecoveryOtp(email, cleaned);
        setStep(3);
      } catch (err) {
        setRecoveryFlow(false);
        setError(
          err instanceof RekaAuthError
            ? err.message
            : 'Kurtarma kodu geçersiz veya süresi dolmuş.'
        );
      } finally {
        setVerifyingCode(false);
      }
    },
    [email, setRecoveryFlow, verifyingCode]
  );

  const handleResendCode = async () => {
    if (cooldown > 0 || resendingCode) return;
    setError(null);
    setInfo(null);
    setResendingCode(true);
    try {
      await requestPasswordReset(email);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setOtpCode('');
      setInfo('Yeni 6 haneli kurtarma kodu e-posta adresine gönderildi.');
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Kod tekrar gönderilemedi. Lütfen kısa bir süre sonra tekrar dene.'
      );
    } finally {
      setResendingCode(false);
    }
  };

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    setTouchedPasswords({ newPassword: true, confirmPassword: true });
    setError(null);
    setInfo(null);

    if (passwordError || confirmPasswordError) return;

    setUpdatingPassword(true);
    try {
      await updateUserPassword(newPassword);
      setRecoveryFlow(false);
      const records = await refreshAccount();
      if (records?.profile?.username && records?.userPrivate?.birth_date) {
        navigate('/home', { replace: true });
      } else {
        navigate('/login', {
          replace: true,
          state: {
            email: email.trim().toLowerCase(),
            notice: 'Şifren başarıyla güncellendi. Yeni şifrenle giriş yapabilirsin.',
          },
        });
      }
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Şifre güncellenemedi. Lütfen tekrar dene.'
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleBack = () => {
    setError(null);
    setInfo(null);
    if (step === 1) {
      navigate('/login');
    } else if (step === 2) {
      setStep(1);
    } else {
      setRecoveryFlow(false);
      navigate('/login');
    }
  };

  return (
    <AuthShell
      onBack={handleBack}
      backDisabled={sendingCode || verifyingCode || updatingPassword}
      step={{
        current: step,
        total: 3,
        label:
          step === 1
            ? 'Şifre sıfırlama'
            : step === 2
              ? 'Kurtarma kodu'
              : 'Yeni şifre',
      }}
    >
      {step === 1 && (
        <>
          <header className="auth-header">
            <h1 className="auth-title">Şifreni sıfırla</h1>
            <p className="auth-subtitle">
              Hesabına kayıtlı e-posta adresini gir; sana 6 haneli bir kurtarma kodu
              gönderelim.
            </p>
          </header>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <form className="auth-form" onSubmit={handleSendCode} noValidate>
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
              disabled={sendingCode}
            />

            <Button
              type="submit"
              variant="primary"
              disabled={Boolean(emailError)}
              loading={sendingCode}
              loadingText="Kod gönderiliyor..."
            >
              Kod gönder
            </Button>
          </form>

          <p className="auth-footer-text">
            Şifreni hatırladın mı?{' '}
            <Link to="/login" className="text-link">
              Giriş yap
            </Link>
          </p>
        </>
      )}

      {step === 2 && (
        <>
          <header className="auth-header auth-header--center">
            <h1 className="auth-title">Kurtarma kodunu gir</h1>
            <p className="auth-subtitle">
              <strong>{maskEmail(email)}</strong> adresine 6 haneli bir kurtarma kodu
              gönderdik.
            </p>
            <div className="otp-email-pill" style={{ marginTop: 6 }}>
              <Mail size={15} aria-hidden="true" />
              <span>{maskEmail(email)}</span>
            </div>
          </header>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}
          {info && <AlertBanner variant="success">{info}</AlertBanner>}

          <form
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleVerifyCode(otpCode);
            }}
          >
            <OtpInput
              value={otpCode}
              onChange={(next) => {
                setError(null);
                setOtpCode(next);
              }}
              onComplete={(code) => {
                void handleVerifyCode(code);
              }}
              disabled={verifyingCode}
              hasError={Boolean(error)}
            />

            <Button
              type="submit"
              variant="primary"
              disabled={otpCode.length !== 6}
              loading={verifyingCode}
              loadingText="Kod doğrulanıyor..."
            >
              Doğrula
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={handleResendCode}
              disabled={cooldown > 0 || verifyingCode}
              loading={resendingCode}
              loadingText="Kod gönderiliyor..."
            >
              {cooldown > 0
                ? `Kodu tekrar gönder (${cooldown} sn)`
                : 'Kodu tekrar gönder'}
            </Button>
          </form>
        </>
      )}

      {step === 3 && (
        <>
          <header className="auth-header">
            <h1 className="auth-title">Yeni şifreni belirle</h1>
            <p className="auth-subtitle">
              Hesabın için en az 8 karakterli yeni bir şifre oluştur.
            </p>
          </header>

          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          <form className="auth-form" onSubmit={handleUpdatePassword} noValidate>
            <PasswordField
              label="Yeni şifre"
              name="newPassword"
              autoComplete="new-password"
              placeholder="En az 8 karakter"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              onBlur={() =>
                setTouchedPasswords((prev) => ({ ...prev, newPassword: true }))
              }
              error={touchedPasswords.newPassword ? passwordError : null}
              showStrength
              disabled={updatingPassword}
            />

            <PasswordField
              label="Yeni şifre tekrar"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Yeni şifreni tekrar gir"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onBlur={() =>
                setTouchedPasswords((prev) => ({ ...prev, confirmPassword: true }))
              }
              error={touchedPasswords.confirmPassword ? confirmPasswordError : null}
              disabled={updatingPassword}
            />

            <Button
              type="submit"
              variant="primary"
              disabled={Boolean(passwordError) || Boolean(confirmPasswordError)}
              loading={updatingPassword}
              loadingText="Şifre güncelleniyor..."
            >
              Şifreyi güncelle
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
