import { Check, KeyRound, Mail, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateUsernameFormat,
} from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/Button';
import { PasswordField } from '../components/PasswordField';
import { StepProgress } from '../components/StepProgress';
import { TextField } from '../components/TextField';
import {
  checkUsernameAvailability,
  RekaAuthError,
  signUpWithEmail,
} from '../services/authService';
import {
  buildSubaddressedEmail,
  checkAccountLimits,
  countAccountsForBaseEmail,
  getVolatilePassword,
  MAX_ACCOUNTS_PER_DEVICE,
  MAX_ACCOUNTS_PER_EMAIL,
  normalizeBaseEmail,
  upsertStoredAccount,
} from '../services/multiAccountService';

type WizardStep = 1 | 2 | 3;

export function AddAccountScreen() {
  const navigate = useNavigate();
  const { user, session, profile, userPrivate, accounts, refreshAccount } = useAuth();

  const currentAuthEmail = (user?.email || '').trim().toLowerCase();
  const currentBaseEmail = normalizeBaseEmail(currentAuthEmail);
  const sameEmailUsedCount = countAccountsForBaseEmail(accounts, currentBaseEmail);
  const canUseSameEmail =
    Boolean(currentBaseEmail) && sameEmailUsedCount < MAX_ACCOUNTS_PER_EMAIL;
  const deviceLimitReached = accounts.length >= MAX_ACCOUNTS_PER_DEVICE;

  const cachedSamePassword = getVolatilePassword(currentBaseEmail);

  const [step, setStep] = useState<WizardStep>(1);

  // Adım 1: İsim ve Kullanıcı adı
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');

  // Adım 2: Aynı şifre mi, yeni şifre mi?
  const [passwordMode, setPasswordMode] = useState<'same' | 'custom'>('same');
  const [confirmCurrentPassword, setConfirmCurrentPassword] = useState('');
  const [customPassword, setCustomPassword] = useState('');

  // Adım 3: Aynı e-posta mı, farklı e-posta mı?
  const [emailMode, setEmailMode] = useState<'same' | 'custom'>(
    canUseSameEmail ? 'same' : 'custom'
  );
  const [customEmail, setCustomEmail] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canUseSameEmail && emailMode === 'same') {
      setEmailMode('custom');
    }
  }, [canUseSameEmail, emailMode]);

  // Canlı kullanıcı adı müsaitlik kontrolü
  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (!clean) {
      setUsernameStatus('idle');
      return;
    }
    if (validateUsernameFormat(clean)) {
      setUsernameStatus('invalid');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(clean);
        if (!cancelled) {
          setUsernameStatus(res.available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) setUsernameStatus('idle');
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username]);

  const displayNameErr = displayName ? validateDisplayName(displayName) : null;
  const usernameFormatErr = username
    ? validateUsernameFormat(username.trim().toLowerCase())
    : null;

  const effectivePassword =
    passwordMode === 'same'
      ? cachedSamePassword || confirmCurrentPassword
      : customPassword;

  const passwordValidationErr =
    effectivePassword ? validatePassword(effectivePassword) : null;

  const customEmailErr = customEmail ? validateEmail(customEmail) : null;
  const customEmailUsedCount =
    customEmail && !customEmailErr
      ? countAccountsForBaseEmail(accounts, customEmail)
      : 0;

  const handleStep1Next = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const dnErr = validateDisplayName(displayName);
    if (dnErr) {
      setError(dnErr);
      return;
    }
    const cleanUser = username.trim().toLowerCase();
    const unErr = validateUsernameFormat(cleanUser);
    if (unErr) {
      setError(unErr);
      return;
    }
    if (usernameStatus === 'taken') {
      setError('Bu kullanıcı adı zaten kullanılıyor. Farklı bir kullanıcı adı seç.');
      return;
    }
    if (usernameStatus === 'checking') {
      setError('Kullanıcı adı kontrol ediliyor, lütfen bir saniye bekle.');
      return;
    }
    setStep(2);
  };

  const handleStep2Next = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!effectivePassword) {
      setError(
        passwordMode === 'same'
          ? 'Mevcut hesabının şifresini girerek onayla.'
          : 'Yeni hesabın için bir şifre belirle.'
      );
      return;
    }
    const pwErr = validatePassword(effectivePassword);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    setStep(3);
  };

  const handleFinishCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || deviceLimitReached) return;
    setError(null);

    const chosenBaseEmail =
      emailMode === 'same'
        ? currentBaseEmail
        : normalizeBaseEmail(customEmail.trim().toLowerCase());

    if (!chosenBaseEmail || validateEmail(chosenBaseEmail)) {
      setError('Lütfen geçerli bir e-posta adresi gir.');
      return;
    }

    // Sınır kontrolü: Aynı e-postada maks 3 hesap, aynı cihazda maks 6 hesap
    const limitCheck = checkAccountLimits(accounts, chosenBaseEmail);
    if (!limitCheck.allowed) {
      setError(limitCheck.reason);
      return;
    }

    const cleanUsername = username.trim().toLowerCase();
    const cleanDisplayName = displayName.trim();

    // Aynı e-posta seçildiyse veya girilen e-postada zaten hesap varsa +alias ile aynı gelen kutusuna bağla
    const existingCountForChosen = countAccountsForBaseEmail(accounts, chosenBaseEmail);
    const authEmailToRegister =
      emailMode === 'same' || existingCountForChosen > 0
        ? buildSubaddressedEmail(chosenBaseEmail, cleanUsername, accounts)
        : customEmail.trim().toLowerCase();

    // Mevcut oturumu kaybetmeden kasada güncel tut
    if (session) {
      upsertStoredAccount(session, profile, true);
    }

    const inheritedBirthDate = userPrivate?.birth_date || '2000-01-01';

    setSubmitting(true);
    try {
      const res = await signUpWithEmail({
        email: authEmailToRegister,
        password: effectivePassword,
        username: cleanUsername,
        displayName: cleanDisplayName,
        birthDate: inheritedBirthDate,
      });

      if (res.requiresEmailVerification) {
        navigate('/verify-email', {
          replace: true,
          state: {
            email: authEmailToRegister,
            displayEmail: chosenBaseEmail,
            isAddAccount: true,
          },
        });
        return;
      }

      await refreshAccount();
      navigate('/home', { replace: true });
    } catch (err) {
      setError(
        err instanceof RekaAuthError
          ? err.message
          : 'Yeni hesap oluşturulurken bir hata oluştu. Lütfen tekrar dene.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      onBack={() => {
        if (step > 1) {
          setError(null);
          setStep((prev) => (prev - 1) as WizardStep);
        } else {
          navigate(-1);
        }
      }}
      backDisabled={submitting}
    >
      <StepProgress currentStep={step} totalSteps={3} />

      <div className="auth-header" style={{ gap: 6 }}>
        <h1 className="auth-title" style={{ fontSize: '1.35rem' }}>
          {step === 1
            ? 'Yeni hesap oluştur'
            : step === 2
              ? 'Şifre seçimi'
              : 'E-posta seçimi'}
        </h1>
        <p className="auth-subtitle">
          {step === 1
            ? `Cihazında kayıtlı hesap: ${accounts.length}/${MAX_ACCOUNTS_PER_DEVICE}. Yeni hesabın adını ve kullanıcı adını belirle.`
            : step === 2
              ? 'Aynı şifre üzerine kurulum gerçekleşsin mi?'
              : 'Aynı e-posta üzerine kurulum gerçekleşsin mi?'}
        </p>
      </div>

      {deviceLimitReached && (
        <AlertBanner variant="error">
          Bu cihazda en fazla {MAX_ACCOUNTS_PER_DEVICE} hesap bulunabilir (
          {accounts.length}/{MAX_ACCOUNTS_PER_DEVICE}). Yeni bir hesap eklemek için önce
          bir hesaptan çıkış yapmalısın.
        </AlertBanner>
      )}

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {/* ADIM 1: İSİM VE KULLANICI ADI */}
      {step === 1 && (
        <form className="auth-form" onSubmit={handleStep1Next} noValidate>
          <TextField
            label="İsim (Görünen ad)"
            placeholder="Örn. Deniz Kaya"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={50}
            error={displayNameErr}
            disabled={deviceLimitReached}
          />

          <TextField
            label="Kullanıcı adı"
            prefix="@"
            placeholder="ornek_kullanici"
            autoCapitalize="none"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
            maxLength={30}
            error={
              usernameFormatErr ||
              (usernameStatus === 'taken' ? 'Bu kullanıcı adı zaten alınmış.' : null)
            }
            successMessage={
              usernameStatus === 'available' ? 'Kullanıcı adı kullanılabilir.' : null
            }
            hint={usernameStatus === 'checking' ? 'Kontrol ediliyor...' : undefined}
            disabled={deviceLimitReached}
          />

          <Button
            type="submit"
            variant="primary"
            disabled={
              deviceLimitReached ||
              !displayName.trim() ||
              !username.trim() ||
              Boolean(displayNameErr) ||
              Boolean(usernameFormatErr) ||
              usernameStatus === 'taken' ||
              usernameStatus === 'checking'
            }
          >
            Devam et
          </Button>

          <div className="auth-divider" aria-hidden="true">
            veya
          </div>

          <Button
            type="button"
            variant="secondary"
            leftIcon={<UserPlus size={17} aria-hidden="true" />}
            disabled={deviceLimitReached}
            onClick={() =>
              navigate('/login', {
                state: {
                  addAccountMode: true,
                  notice:
                    'Mevcut bir Reka hesabına giriş yaptığında bu cihazdaki hesaplarına eklenecektir.',
                },
              })
            }
          >
            Mevcut bir hesaba giriş yap
          </Button>
        </form>
      )}

      {/* ADIM 2: AYNI ŞİFRE Mİ / YENİ ŞİFRE Mİ */}
      {step === 2 && (
        <form className="auth-form" onSubmit={handleStep2Next} noValidate>
          <div className="multi-choice-stack">
            <button
              type="button"
              className={`multi-choice-card ${
                passwordMode === 'same' ? 'multi-choice-card--active' : ''
              }`}
              onClick={() => {
                setError(null);
                setPasswordMode('same');
              }}
            >
              <span className="multi-choice-icon">
                <KeyRound size={18} aria-hidden="true" />
              </span>
              <div className="multi-choice-body">
                <strong>Evet, aynı şifre üzerine kurulsun</strong>
                <span>
                  {cachedSamePassword
                    ? 'Mevcut oturumundaki şifre otomatik olarak kullanılacak.'
                    : 'Mevcut hesabının şifresini bir kez onaylayarak devam et.'}
                </span>
              </div>
              {passwordMode === 'same' && <Check size={18} aria-hidden="true" />}
            </button>

            <button
              type="button"
              className={`multi-choice-card ${
                passwordMode === 'custom' ? 'multi-choice-card--active' : ''
              }`}
              onClick={() => {
                setError(null);
                setPasswordMode('custom');
              }}
            >
              <span className="multi-choice-icon">
                <KeyRound size={18} aria-hidden="true" />
              </span>
              <div className="multi-choice-body">
                <strong>Hayır, yeni şifre belirle</strong>
                <span>Bu hesap için farklı bir şifre oluştur.</span>
              </div>
              {passwordMode === 'custom' && <Check size={18} aria-hidden="true" />}
            </button>
          </div>

          {passwordMode === 'same' && !cachedSamePassword && (
            <PasswordField
              label="Mevcut hesabının şifresi"
              placeholder="Mevcut şifreni gir"
              value={confirmCurrentPassword}
              onChange={(e) => setConfirmCurrentPassword(e.target.value)}
              error={passwordValidationErr}
            />
          )}

          {passwordMode === 'custom' && (
            <PasswordField
              label="Yeni şifre ne olsun?"
              placeholder="En az 8 karakter, harf ve rakam içeren şifre"
              value={customPassword}
              onChange={(e) => setCustomPassword(e.target.value)}
              error={passwordValidationErr}
              showStrength
            />
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={!effectivePassword || Boolean(passwordValidationErr)}
          >
            Devam et
          </Button>
        </form>
      )}

      {/* ADIM 3: AYNI E-POSTA MI / FARKLI E-POSTA MI */}
      {step === 3 && (
        <form className="auth-form" onSubmit={handleFinishCreate} noValidate>
          <div className="multi-choice-stack">
            <button
              type="button"
              className={`multi-choice-card ${
                emailMode === 'same' ? 'multi-choice-card--active' : ''
              }`}
              disabled={!canUseSameEmail || submitting}
              onClick={() => {
                setError(null);
                setEmailMode('same');
              }}
            >
              <span className="multi-choice-icon">
                <Mail size={18} aria-hidden="true" />
              </span>
              <div className="multi-choice-body">
                <strong>Evet, aynı e-posta üzerine kurulsun</strong>
                <span>
                  {currentBaseEmail} ({sameEmailUsedCount}/{MAX_ACCOUNTS_PER_EMAIL} hesap)
                  {!canUseSameEmail
                    ? ' — Bu e-postada 3 hesap sınırına ulaşıldı.'
                    : ' — Doğrulama kodu aynı gelen kutuna gelir.'}
                </span>
              </div>
              {emailMode === 'same' && canUseSameEmail && (
                <Check size={18} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className={`multi-choice-card ${
                emailMode === 'custom' ? 'multi-choice-card--active' : ''
              }`}
              disabled={submitting}
              onClick={() => {
                setError(null);
                setEmailMode('custom');
              }}
            >
              <span className="multi-choice-icon">
                <Mail size={18} aria-hidden="true" />
              </span>
              <div className="multi-choice-body">
                <strong>Hayır, farklı e-posta kullan</strong>
                <span>Yeni hesabın için başka bir e-posta adresi gir.</span>
              </div>
              {emailMode === 'custom' && <Check size={18} aria-hidden="true" />}
            </button>
          </div>

          {emailMode === 'custom' && (
            <TextField
              label="E-posta adresi ne olsun?"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              placeholder="ornek@gmail.com"
              value={customEmail}
              onChange={(e) => setCustomEmail(e.target.value)}
              error={
                customEmailErr ||
                (customEmailUsedCount >= MAX_ACCOUNTS_PER_EMAIL
                  ? `Bu e-postada en fazla ${MAX_ACCOUNTS_PER_EMAIL} hesap açılabilir (${customEmailUsedCount}/${MAX_ACCOUNTS_PER_EMAIL}).`
                  : null)
              }
              disabled={submitting}
            />
          )}

          {emailMode === 'same' && canUseSameEmail && (
            <AlertBanner variant="info">
              Yeni hesabın <strong>@{username.trim().toLowerCase()}</strong>,{' '}
              <strong>{currentBaseEmail}</strong> gelen kutuna bağlı olarak kurulacak.
              Doğrulama kodu aynı e-postana gönderilir.
            </AlertBanner>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            loadingText="Hesap oluşturuluyor..."
            disabled={
              deviceLimitReached ||
              (emailMode === 'same' && !canUseSameEmail) ||
              (emailMode === 'custom' &&
                (!customEmail.trim() ||
                  Boolean(customEmailErr) ||
                  customEmailUsedCount >= MAX_ACCOUNTS_PER_EMAIL))
            }
          >
            Hesabı oluştur
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
