import { Mail } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { maskEmail } from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/Button';
import { OtpInput } from '../components/OtpInput';
import {
  RekaAuthError,
  resendSignupOtp,
  verifySignupOtp,
} from '../services/authService';

interface VerifyLocationState {
  email?: string;
  displayEmail?: string;
  fromUnverifiedLogin?: boolean;
  isAddAccount?: boolean;
}

const RESEND_COOLDOWN_SECONDS = 60;

export function VerifyEmailScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as VerifyLocationState | null) || null;
  const { user, refreshAccount } = useAuth();

  const targetEmail = (state?.email || user?.email || '').trim().toLowerCase();
  const visibleEmail = (state?.displayEmail || targetEmail).trim().toLowerCase();

  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(
    state?.fromUnverifiedLogin ? RESEND_COOLDOWN_SECONDS : 0
  );
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(
    state?.fromUnverifiedLogin
      ? 'Devam etmeden önce e-posta adresini doğrulaman gerekiyor. 6 haneli kodu e-postana gönderdik.'
      : null
  );

  useEffect(() => {
    if (!targetEmail) {
      navigate('/login', { replace: true });
    }
  }, [targetEmail, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = useCallback(
    async (code: string) => {
      const cleaned = code.replace(/\D/g, '');
      if (cleaned.length !== 6 || verifying || !targetEmail) return;

      setError(null);
      setInfo(null);
      setVerifying(true);
      try {
        await verifySignupOtp(targetEmail, cleaned);
        const records = await refreshAccount();
        const complete = Boolean(
          records?.profile?.username && records?.userPrivate?.birth_date
        );
        navigate(complete ? '/home' : '/complete-profile', { replace: true });
      } catch (err) {
        setError(
          err instanceof RekaAuthError
            ? err.message
            : 'Doğrulama kodu geçersiz veya süresi dolmuş.'
        );
      } finally {
        setVerifying(false);
      }
    },
    [targetEmail, verifying, refreshAccount, navigate]
  );

  const handleResend = async () => {
    if (cooldown > 0 || resending || !targetEmail) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      await resendSignupOtp(targetEmail);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setOtpCode('');
      setInfo('Yeni 6 haneli doğrulama kodu gönderildi.');
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Kod tekrar gönderilemedi. Lütfen biraz sonra tekrar dene.'
      );
    } finally {
      setResending(false);
    }
  };

  if (!targetEmail) return null;

  return (
    <AuthShell
      onBack={() => navigate(state?.isAddAccount ? '/home' : '/login')}
      backDisabled={verifying}
    >
      <header className="auth-header auth-header--center">
        <h1 className="auth-title">E-postanı doğrula</h1>
        <p className="auth-subtitle">
          <strong>{maskEmail(visibleEmail)}</strong> adresine 6 haneli bir kod gönderdik.
        </p>
        <div className="otp-email-pill" style={{ marginTop: 6 }}>
          <Mail size={15} aria-hidden="true" />
          <span>{maskEmail(visibleEmail)}</span>
        </div>
      </header>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {info && <AlertBanner variant="info">{info}</AlertBanner>}

      <form
        className="auth-form"
        onSubmit={(e) => {
          e.preventDefault();
          void handleVerify(otpCode);
        }}
      >
        <OtpInput
          value={otpCode}
          onChange={(next) => {
            setError(null);
            setOtpCode(next);
          }}
          onComplete={(code) => {
            void handleVerify(code);
          }}
          disabled={verifying}
          hasError={Boolean(error)}
        />

        <Button
          type="submit"
          variant="primary"
          disabled={otpCode.length !== 6}
          loading={verifying}
          loadingText="Doğrulanıyor..."
        >
          Doğrula
        </Button>

        <Button
          type="button"
          variant="ghost"
          onClick={handleResend}
          disabled={cooldown > 0 || verifying}
          loading={resending}
          loadingText="Kod gönderiliyor..."
        >
          {cooldown > 0
            ? `Kodu tekrar gönder (${cooldown} sn)`
            : 'Kodu tekrar gönder'}
        </Button>
      </form>
    </AuthShell>
  );
}
