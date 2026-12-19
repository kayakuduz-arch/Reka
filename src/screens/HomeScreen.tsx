import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  formatTurkishDate,
  formatTurkishDateTime,
  validateDisplayName,
} from '../auth/validators';
import { AlertBanner } from '../components/AlertBanner';
import { BrandWordmark } from '../components/BrandWordmark';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { RekaAuthError, updateOwnDisplayName } from '../services/authService';

export function HomeScreen() {
  const navigate = useNavigate();
  const { user, profile, userPrivate, isEmailVerified, refreshAccount, signOut } =
    useAuth();

  const [editing, setEditing] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState(
    profile?.display_name || ''
  );
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const initials = (profile?.display_name || profile?.username || 'R')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const handleSaveDisplayName = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFeedback(null);

    const err = validateDisplayName(displayNameDraft);
    if (err) {
      setFeedback({ type: 'error', message: err });
      return;
    }

    setSaving(true);
    try {
      await updateOwnDisplayName(user.id, displayNameDraft);
      await refreshAccount();
      setEditing(false);
      setFeedback({ type: 'success', message: 'Görünen adın güncellendi.' });
    } catch (updateErr) {
      setFeedback({
        type: 'error',
        message:
          updateErr instanceof RekaAuthError
            ? updateErr.message
            : 'Profil güncellenemedi.',
      });
    } finally {
      setSaving(false);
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

  const providerLabel =
    userPrivate?.auth_provider === 'google' ? 'Google' : 'E-posta';

  return (
    <main className="home-viewport">
      <header className="home-nav">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="icon-back-btn"
            onClick={() => navigate('/profile')}
            aria-label="Profile dön"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <BrandWordmark size="sm" showVersion />
        </div>
        <Button
          variant="secondary"
          onClick={handleSignOut}
          loading={signingOut}
          loadingText="Çıkılıyor..."
          leftIcon={<LogOut size={16} aria-hidden="true" />}
          style={{ width: 'auto', minHeight: 40, padding: '8px 14px', fontSize: '0.88rem' }}
        >
          Çıkış yap
        </Button>
      </header>

      {feedback && (
        <AlertBanner variant={feedback.type}>{feedback.message}</AlertBanner>
      )}

      {/* Herkese açık profil kartı */}
      <section className="home-card" aria-labelledby="public-profile-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span className="badge-pill">
            <UserIcon size={14} aria-hidden="true" />
            Herkese açık profil
          </span>
          {isEmailVerified && (
            <span className="badge-pill badge-pill--verified">
              <CheckCircle2 size={14} aria-hidden="true" />
              E-posta doğrulandı
            </span>
          )}
        </div>

        <div className="profile-hero">
          <div className="profile-avatar" aria-hidden="true">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" />
            ) : (
              initials
            )}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h1
              id="public-profile-heading"
              className="auth-title"
              style={{ fontSize: '1.3rem', wordBreak: 'break-word' }}
            >
              {profile?.display_name || 'Reka Kullanıcısı'}
            </h1>
            <p className="auth-subtitle" style={{ fontWeight: 600 }}>
              @{profile?.username}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              className="icon-back-btn"
              onClick={() => {
                setDisplayNameDraft(profile?.display_name || '');
                setEditing(true);
              }}
              aria-label="İsmi düzenle"
              title="İsmi düzenle"
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {editing && (
          <form className="auth-form" onSubmit={handleSaveDisplayName} noValidate>
            <TextField
              label="Görünen ad"
              value={displayNameDraft}
              onChange={(e) => setDisplayNameDraft(e.target.value)}
              maxLength={50}
              disabled={saving}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <Button
                type="submit"
                variant="primary"
                loading={saving}
                loadingText="Kaydediliyor..."
              >
                Kaydet
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(false)}
                disabled={saving}
              >
                Vazgeç
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* Gizli hesap bilgileri kartı (user_private — RLS ile sadece kullanıcı sahibi erişir) */}
      <section className="home-card" aria-labelledby="private-account-heading">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Lock size={17} color="#5F6D78" aria-hidden="true" />
          <h2
            id="private-account-heading"
            className="auth-title"
            style={{ fontSize: '1.08rem' }}
          >
            Özel hesap bilgileri
          </h2>
        </div>

        <p className="auth-subtitle" style={{ fontSize: '0.88rem' }}>
          Bu bilgiler Row Level Security (RLS) koruması altındadır; yalnızca hesap
          sahibi tarafından görüntülenebilir ve herkese açık profilde yer almaz.
        </p>

        <div className="profile-meta-grid">
          <div className="meta-tile">
            <span className="meta-tile-label">E-posta</span>
            <span className="meta-tile-value">{user?.email || '—'}</span>
          </div>

          <div className="meta-tile">
            <span className="meta-tile-label">Doğum tarihi (Gizli)</span>
            <span className="meta-tile-value">
              {formatTurkishDate(userPrivate?.birth_date)}
            </span>
          </div>

          <div className="meta-tile">
            <span className="meta-tile-label">Hesap açılma tarihi (Sunucu)</span>
            <span className="meta-tile-value">
              {formatTurkishDateTime(userPrivate?.account_created_at)}
            </span>
          </div>

          <div className="meta-tile">
            <span className="meta-tile-label">Giriş sağlayıcısı</span>
            <span className="meta-tile-value">{providerLabel}</span>
          </div>
        </div>

        <div className="meta-tile" style={{ marginTop: -4 }}>
          <span
            className="meta-tile-label"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ShieldCheck size={13} aria-hidden="true" />
            Supabase Kullanıcı ID
          </span>
          <span
            className="meta-tile-value"
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              fontSize: '0.82rem',
            }}
          >
            {user?.id}
          </span>
        </div>
      </section>
    </main>
  );
}
