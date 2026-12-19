import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  Send,
  Shield,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  CREATOR_CATEGORIES,
  CREATOR_ELIGIBILITY_RULES,
  fetchCreatorEligibility,
  fetchMyCreatorApplications,
  getAccountTypeLabel,
  isAdminAccount,
  isCreatorAccount,
  resolveAccountType,
  submitCreatorApplication,
  subscribeCreatorApplicationsRealtime,
  type CreatorApplicationRecord,
  type CreatorEligibilityStatus,
} from '../services/creatorService';
import { formatRelativeTurkishTime, resolveAvatarUrl } from '../utils/socialUtils';

export function CreatorApplicationScreen() {
  const navigate = useNavigate();
  const { user, profile, refreshAccount } = useAuth();

  const [applications, setApplications] = useState<CreatorApplicationRecord[]>([]);
  const [eligibility, setEligibility] = useState<CreatorEligibilityStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [popupNotice, setPopupNotice] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [category, setCategory] = useState<string>(CREATOR_CATEGORIES[0]);
  const [pitch, setPitch] = useState('');
  const [portfolioLinks, setPortfolioLinks] = useState('');
  const [showReapplyForm, setShowReapplyForm] = useState(false);

  const accountType = resolveAccountType(profile?.username, profile?.account_type);
  const isCreator = isCreatorAccount(profile);
  const isAdmin = isAdminAccount(profile);

  const showFloatingError = useCallback((msg: string) => {
    setError(msg);
    setPopupNotice(msg);
  }, []);

  useEffect(() => {
    if (!popupNotice) return;
    const t = window.setTimeout(() => {
      setPopupNotice((prev) => (prev === popupNotice ? null : prev));
    }, 4500);
    return () => window.clearTimeout(t);
  }, [popupNotice]);

  const loadApplications = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      const [list, elig] = await Promise.all([
        fetchMyCreatorApplications(user.id),
        fetchCreatorEligibility(user.id, profile?.created_at || user.created_at),
      ]);
      setApplications(list);
      setEligibility(elig);
      // Eğer son başvuru onaylandıysa ama profil henüz güncellenmediyse hesabı tazele
      if (list[0]?.status === 'approved' && profile?.account_type !== 'creator') {
        void refreshAccount();
      }
    } catch (err) {
      showFloatingError(err instanceof Error ? err.message : 'Başvuru durumu yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [user, profile?.account_type, profile?.created_at, refreshAccount, showFloatingError]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    if (!user) return;
    return subscribeCreatorApplicationsRealtime(() => {
      void loadApplications();
      void refreshAccount();
    });
  }, [user, loadApplications, refreshAccount]);

  const latestApp = applications[0] ?? null;
  const hasPending = latestApp?.status === 'pending';
  const pitchLength = pitch.trim().length;
  const pitchValid = pitchLength >= 15;
  const isEligible = eligibility ? eligibility.isEligible : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;

    if (eligibility && !eligibility.isEligible) {
      showFloatingError(
        `Başvuru şartları henüz tamamlanmadı: ${eligibility.missingReasons[0]}`
      );
      return;
    }

    if (pitchLength < 15) {
      showFloatingError(
        `Kendini ve içeriklerini en az 15 karakter ile tanıtmalısın (şu an ${pitchLength}/15 karakter).`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    setPopupNotice(null);
    setSuccessMsg(null);
    try {
      const created = await submitCreatorApplication({
        category,
        pitch,
        portfolioLinks,
      });
      setApplications((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
      setPitch('');
      setPortfolioLinks('');
      setShowReapplyForm(false);
      setSuccessMsg(
        'İçerik Üreticisi başvurun alındı! Yönetici incelemesi tamamlandığında bildirim alacaksın.'
      );
    } catch (err) {
      showFloatingError(err instanceof Error ? err.message : 'Başvuru gönderilemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBadge = (status: CreatorApplicationRecord['status']) => {
    if (status === 'pending') {
      return (
        <span className="reka-creator-status-pill reka-creator-status-pill--pending">
          <Clock size={14} aria-hidden="true" />
          İnceleniyor
        </span>
      );
    }
    if (status === 'approved') {
      return (
        <span className="reka-creator-status-pill reka-creator-status-pill--approved">
          <CheckCircle2 size={14} aria-hidden="true" />
          Onaylandı
        </span>
      );
    }
    return (
      <span className="reka-creator-status-pill reka-creator-status-pill--rejected">
        <XCircle size={14} aria-hidden="true" />
        Reddedildi
      </span>
    );
  };

  const avatarUrl = resolveAvatarUrl(profile);

  return (
    <div className="reka-creator-page">
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => navigate(-1)}
            aria-label="Geri dön"
          >
            <ArrowLeft size={21} aria-hidden="true" />
          </button>
          <span className="top-bar-title-text" style={{ fontWeight: 700, fontSize: '1rem' }}>
            İçerik Üreticisi Başvurusu
          </span>
        </div>
        {isAdmin && (
          <button
            type="button"
            className="reka-creator-admin-shortcut"
            onClick={() => navigate('/admin/creator-applications')}
          >
            <Shield size={15} aria-hidden="true" />
            <span>Yönetici</span>
          </button>
        )}
      </header>

      {/* Ekranın Önüne Çıkan Anlık Hata Uyarısı (Yukarı Kaydırmaya Gerek Kalmaz) */}
      {popupNotice && (
        <div className="reka-floating-error-popup" role="alert" aria-live="assertive">
          <AlertCircle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>{popupNotice}</span>
          <button
            type="button"
            className="reka-floating-error-close"
            onClick={() => setPopupNotice(null)}
            aria-label="Uyarıyı kapat"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <main className="reka-creator-main">
        {/* Mevcut Hesap Türü Özet Kartı */}
        <section className="reka-creator-hero-card">
          <div className="reka-creator-hero-top">
            <RekaAvatar
              src={avatarUrl}
              displayName={profile?.display_name}
              username={profile?.username}
              size={56}
            />
            <div className="reka-creator-hero-meta">
              <div className="reka-creator-name-line">
                <strong>{profile?.display_name || profile?.username || 'Reka Kullanıcısı'}</strong>
                <CreatorTickBadge
                  username={profile?.username}
                  accountType={accountType}
                  size={17}
                />
              </div>
              <span className="reka-creator-handle">@{profile?.username}</span>
              <span className={`reka-account-role-chip reka-account-role-chip--${accountType}`}>
                {accountType === 'creator' && <Sparkles size={12} aria-hidden="true" />}
                {accountType === 'admin' && <Shield size={12} aria-hidden="true" />}
                {accountType === 'user' && <UserCheck size={12} aria-hidden="true" />}
                Hesap Türü: {getAccountTypeLabel(accountType)}
              </span>
            </div>
          </div>

          <p className="reka-creator-hero-note">
            İçerik Üreticisi olmak yeni bir hesap oluşturmaz. Mevcut hesabın, takipçilerin,
            mesajların ve tüm paylaşımların korunarak yalnızca hesap türün{' '}
            <strong>İçerik Üreticisi</strong> olarak güncellenir.
          </p>
        </section>

        {successMsg && <AlertBanner variant="success">{successMsg}</AlertBanner>}

        {loading ? (
          <div className="reka-creator-loading">
            <Loader2 size={24} className="spin" />
            <span>Başvuru durumu ve şartlar kontrol ediliyor...</span>
          </div>
        ) : isAdmin ? (
          <section className="reka-creator-card">
            <div className="reka-creator-card-head">
              <Shield size={20} color="#7c3aed" />
              <h2>Yönetici Hesabı</h2>
            </div>
            <p className="reka-creator-muted">
              Hesabın <strong>Yönetici</strong> yetkisine sahip. Gelen İçerik Üreticisi
              başvurularını incelemek, onaylamak, reddetmek veya içerik üreticiliğini kaldırmak
              için Yönetici Paneline geçebilirsin.
            </p>
            <button
              type="button"
              className="reka-creator-primary-btn"
              onClick={() => navigate('/admin/creator-applications')}
            >
              <Shield size={17} aria-hidden="true" />
              <span>Yönetici Paneline Git</span>
            </button>
          </section>
        ) : isCreator ? (
          <section className="reka-creator-card reka-creator-card--approved">
            <div className="reka-creator-card-head">
              <CreatorTickBadge forceShow size={24} />
              <h2>Tebrikler, İçerik Üreticisisin!</h2>
            </div>
            <div className="reka-creator-status-row">
              <span>Başvuru Durumu:</span>
              {renderStatusBadge('approved')}
            </div>
            <p className="reka-creator-muted">
              Mevcut hesabın, takipçilerin, mesajların ve tüm içeriklerin korunarak hesap türün{' '}
              <strong>İçerik Üreticisi</strong> yapıldı. Mor rozetin artık profilinde, gönderilerde,
              yorumlarda, hikâyelerde, Reks videolarında ve mesajlarda otomatik olarak görünür.
            </p>
            <div className="reka-creator-badge-preview">
              <span className="reka-creator-badge-preview-label">Rozet görünümü:</span>
              <span className="reka-creator-badge-preview-pill">
                <strong>{profile?.display_name || profile?.username}</strong>
                <CreatorTickBadge forceShow size={16} />
              </span>
            </div>
          </section>
        ) : (
          <>
            {/* Başvuru Şartları Kontrol Kartı (5 Kısa Video · 3 Story · 5 Gönderi · 2 Hafta) */}
            {eligibility && !hasPending && (
              <section className="reka-creator-card reka-creator-elig-card">
                <div className="reka-creator-status-row">
                  <div className="reka-creator-card-head">
                    {isEligible ? (
                      <CheckCircle2 size={18} color="#10b981" />
                    ) : (
                      <Lock size={17} color="#f59e0b" />
                    )}
                    <h2>Başvuru Şartları</h2>
                  </div>
                  <span
                    className={`reka-creator-status-pill ${
                      isEligible
                        ? 'reka-creator-status-pill--approved'
                        : 'reka-creator-status-pill--pending'
                    }`}
                  >
                    {
                      [
                        eligibility.shortsOk,
                        eligibility.storiesOk,
                        eligibility.postsOk,
                        eligibility.ageOk,
                      ].filter(Boolean).length
                    }
                    /4 Tamam
                  </span>
                </div>

                <div className="reka-creator-elig-grid">
                  <div
                    className={`reka-creator-elig-item ${
                      eligibility.shortsOk ? 'reka-creator-elig-item--ok' : ''
                    }`}
                  >
                    <div className="reka-creator-elig-top">
                      <Film size={15} />
                      <span>Kısa Video</span>
                      {eligibility.shortsOk ? (
                        <CheckCircle2 size={14} color="#10b981" />
                      ) : (
                        <XCircle size={14} color="#ef4444" />
                      )}
                    </div>
                    <strong>
                      {eligibility.shortsCount} / {CREATOR_ELIGIBILITY_RULES.MIN_SHORTS}
                    </strong>
                  </div>

                  <div
                    className={`reka-creator-elig-item ${
                      eligibility.storiesOk ? 'reka-creator-elig-item--ok' : ''
                    }`}
                  >
                    <div className="reka-creator-elig-top">
                      <Clock size={15} />
                      <span>Hikâye (Story)</span>
                      {eligibility.storiesOk ? (
                        <CheckCircle2 size={14} color="#10b981" />
                      ) : (
                        <XCircle size={14} color="#ef4444" />
                      )}
                    </div>
                    <strong>
                      {eligibility.storiesCount} / {CREATOR_ELIGIBILITY_RULES.MIN_STORIES}
                    </strong>
                  </div>

                  <div
                    className={`reka-creator-elig-item ${
                      eligibility.postsOk ? 'reka-creator-elig-item--ok' : ''
                    }`}
                  >
                    <div className="reka-creator-elig-top">
                      <ImageIcon size={15} />
                      <span>Gönderi</span>
                      {eligibility.postsOk ? (
                        <CheckCircle2 size={14} color="#10b981" />
                      ) : (
                        <XCircle size={14} color="#ef4444" />
                      )}
                    </div>
                    <strong>
                      {eligibility.postsCount} / {CREATOR_ELIGIBILITY_RULES.MIN_POSTS}
                    </strong>
                  </div>

                  <div
                    className={`reka-creator-elig-item ${
                      eligibility.ageOk ? 'reka-creator-elig-item--ok' : ''
                    }`}
                  >
                    <div className="reka-creator-elig-top">
                      <Calendar size={15} />
                      <span>Hesap Yaşı</span>
                      {eligibility.ageOk ? (
                        <CheckCircle2 size={14} color="#10b981" />
                      ) : (
                        <XCircle size={14} color="#ef4444" />
                      )}
                    </div>
                    <strong>
                      {eligibility.accountAgeDays} / {CREATOR_ELIGIBILITY_RULES.MIN_ACCOUNT_AGE_DAYS} gün
                    </strong>
                  </div>
                </div>

                {!isEligible && (
                  <p className="reka-creator-elig-warn">
                    Başvuru gönderebilmek için en az 5 kısa video, 3 hikâye (story), 5 gönderi
                    paylaşmış olmalı ve hesabının açılışından en az 2 hafta (14 gün) geçmiş
                    olmalıdır.
                  </p>
                )}
              </section>
            )}

            {/* Son Başvuru Durumu Kartı */}
            {latestApp && (
              <section className="reka-creator-card">
                <div className="reka-creator-status-row">
                  <strong>Başvuru Durumun</strong>
                  {renderStatusBadge(latestApp.status)}
                </div>

                <div className="reka-creator-meta-grid">
                  <div>
                    <span>Kategori</span>
                    <strong>{latestApp.category || 'Genel'}</strong>
                  </div>
                  <div>
                    <span>Gönderim</span>
                    <strong>{formatRelativeTurkishTime(latestApp.created_at)}</strong>
                  </div>
                </div>

                {latestApp.pitch && (
                  <div className="reka-creator-quote">
                    <span>Başvuru Notun</span>
                    <p>{latestApp.pitch}</p>
                  </div>
                )}

                {latestApp.status === 'pending' && (
                  <p className="reka-creator-muted">
                    Başvurun yönetici inceleme paneline iletildi. Profilin, hesap bilgilerin ve
                    paylaştığın içerikler incelendikten sonra sonuç bildirim olarak gönderilecek.
                  </p>
                )}

                {latestApp.status === 'rejected' && (
                  <>
                    <div className="reka-creator-reject-box">
                      <strong>Değerlendirme Notu</strong>
                      <p>
                        {latestApp.review_note ||
                          'Başvurun şu an için onaylanmadı. Profilini ve içeriklerini geliştirip yeniden başvurabilirsin.'}
                      </p>
                    </div>
                    {!showReapplyForm && (
                      <button
                        type="button"
                        className="reka-creator-primary-btn"
                        onClick={() => setShowReapplyForm(true)}
                      >
                        <Send size={16} aria-hidden="true" />
                        <span>Yeniden Başvuru Yap</span>
                      </button>
                    )}
                  </>
                )}
              </section>
            )}

            {/* Başvuru Formu */}
            {!hasPending && (!latestApp || (latestApp.status === 'rejected' && showReapplyForm)) && (
              <form className="reka-creator-card" onSubmit={handleSubmit} noValidate>
                <div className="reka-creator-card-head">
                  <BadgeCheck size={20} color="#8b5cf6" />
                  <h2>İçerik Üreticisi Olmak İçin Başvur</h2>
                </div>

                <div className="reka-creator-preview-banner">
                  <CreatorTickBadge forceShow size={22} />
                  <div>
                    <strong>İsminin yanında her yerde görünen rozet</strong>
                    <span>Onaylandığında profilin aynı kalır, sadece hesap türün yükselir.</span>
                  </div>
                </div>

                <div className="reka-creator-field">
                  <label>İçerik Kategorin</label>
                  <div className="reka-creator-cat-grid">
                    {CREATOR_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`reka-creator-cat-chip ${
                          category === cat ? 'reka-creator-cat-chip--active' : ''
                        }`}
                        onClick={() => setCategory(cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="reka-creator-field">
                  <label htmlFor="creator-pitch">Kendini ve içeriklerini tanıt *</label>
                  <textarea
                    id="creator-pitch"
                    rows={4}
                    maxLength={900}
                    value={pitch}
                    onChange={(e) => {
                      setPitch(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Ne tür içerikler üretiyorsun? Reka topluluğuna neler katıyorsun? (En az 15 karakter)"
                  />
                  <small style={{ color: pitchLength > 0 && !pitchValid ? '#ef4444' : undefined }}>
                    {pitchLength} / 900 karakter
                    {!pitchValid ? ` · En az ${15 - pitchLength} karakter daha yaz` : ' · Hazır'}
                  </small>
                </div>

                <div className="reka-creator-field">
                  <label htmlFor="creator-links">
                    Portföy veya diğer platform bağlantıları (isteğe bağlı)
                  </label>
                  <input
                    id="creator-links"
                    type="text"
                    maxLength={450}
                    value={portfolioLinks}
                    onChange={(e) => setPortfolioLinks(e.target.value)}
                    placeholder="YouTube, web sitesi veya portföy bağlantısı..."
                  />
                </div>

                <div className="reka-creator-checklist">
                  <span className="reka-creator-checklist-title">
                    Başvuruyla birlikte yönetici inceleme paneline iletilecekler:
                  </span>
                  <ul>
                    <li>
                      <FileText size={14} aria-hidden="true" />
                      Hesap açarken verdiğin bilgiler ve profil bilgilerin
                    </li>
                    <li>
                      <ImageIcon size={14} aria-hidden="true" />
                      Paylaştığın gönderiler ve Hikâyeler (Story)
                    </li>
                    <li>
                      <Film size={14} aria-hidden="true" />
                      Kısa videolar (Reks), videolar ve diğer paylaşılan içerikler
                    </li>
                  </ul>
                </div>

                {/* Hata varsa butonun hemen üstünde de göster */}
                {error && <AlertBanner variant="error">{error}</AlertBanner>}

                <button
                  type="submit"
                  className="reka-creator-primary-btn"
                  disabled={submitting || !isEligible}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={17} className="spin" aria-hidden="true" />
                      <span>Başvuru Gönderiliyor...</span>
                    </>
                  ) : !isEligible ? (
                    <>
                      <Lock size={16} aria-hidden="true" />
                      <span>Başvuru Şartları Henüz Tamamlanmadı</span>
                    </>
                  ) : (
                    <>
                      <Send size={17} aria-hidden="true" />
                      <span>Başvuruyu Gönder</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
