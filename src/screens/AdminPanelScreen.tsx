import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Heart,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  Repeat2,
  Shield,
  Sparkles,
  StickyNote,
  User,
  UserMinus,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  adminGetCreatorApplicationDossier,
  adminListActiveCreators,
  adminListCreatorApplications,
  adminReviewCreatorApplication,
  adminRevokeCreatorStatus,
  getAccountTypeLabel,
  isAdminAccount,
  subscribeCreatorApplicationsRealtime,
  type AdminCreatorApplicationDossier,
  type AdminCreatorApplicationListItem,
  type AdminCreatorMemberItem,
  type CreatorApplicationStatus,
} from '../services/creatorService';
import { stripCreatorTextStyle } from '../utils/creatorTextStyleCodec';
import { formatRelativeTurkishTime } from '../utils/socialUtils';

type AdminFilterTab = 'pending' | 'approved' | 'rejected' | 'creators';
type DossierTab = 'info' | 'posts' | 'stories' | 'shorts' | 'videos';
type DossierInfoSubTab = 'application' | 'registration' | 'profile';

function formatFullDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function formatBirthDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function AdminPanelScreen() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const isAdmin = isAdminAccount(profile);

  const [filterTab, setFilterTab] = useState<AdminFilterTab>('pending');
  const [applications, setApplications] = useState<AdminCreatorApplicationListItem[]>([]);
  const [activeCreators, setActiveCreators] = useState<AdminCreatorMemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Seçili başvuru inceleme dosyası
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [dossier, setDossier] = useState<AdminCreatorApplicationDossier | null>(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierTab, setDossierTab] = useState<DossierTab>('info');
  const [infoSubTab, setInfoSubTab] = useState<DossierInfoSubTab>('application');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewing, setReviewing] = useState<'approved' | 'rejected' | null>(null);

  // İçerik üreticiliği kaldırma onay modalı
  const [revokeTarget, setRevokeTarget] = useState<{
    userId: string;
    username: string;
    displayName: string;
  } | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const loadList = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [rows, creators] = await Promise.all([
        adminListCreatorApplications('all'),
        adminListActiveCreators().catch(() => [] as AdminCreatorMemberItem[]),
      ]);
      setApplications(rows);
      setActiveCreators(creators);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Başvurular yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!isAdmin) return;
    return subscribeCreatorApplicationsRealtime(() => {
      void loadList();
    });
  }, [isAdmin, loadList]);

  const openDossier = useCallback(async (appId: string) => {
    setSelectedAppId(appId);
    setDossier(null);
    setDossierTab('info');
    setInfoSubTab('application');
    setReviewNote('');
    setDossierLoading(true);
    setError(null);
    try {
      const data = await adminGetCreatorApplicationDossier(appId);
      setDossier(data);
      setReviewNote(data.application.review_note || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İnceleme dosyası açılamadı.');
    } finally {
      setDossierLoading(false);
    }
  }, []);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!dossier || reviewing) return;
    setReviewing(decision);
    setError(null);
    try {
      const res = await adminReviewCreatorApplication({
        applicationId: dossier.application.id,
        decision,
        reviewNote,
        applicantUsername: dossier.profile.username,
      });

      setDossier((prev) =>
        prev
          ? {
              ...prev,
              application: res.application,
              profile: {
                ...prev.profile,
                account_type: res.account_type,
              },
            }
          : null
      );

      setApplications((prev) =>
        prev.map((item) =>
          item.id === dossier.application.id
            ? {
                ...item,
                status: decision,
                review_note: res.application.review_note,
                reviewed_at: res.application.reviewed_at,
                applicant: {
                  ...item.applicant,
                  account_type: res.account_type,
                },
              }
            : item
        )
      );

      void adminListActiveCreators()
        .then(setActiveCreators)
        .catch(() => {});

      if (decision === 'approved') {
        showToast(`@${dossier.profile.username} İçerik Üreticisi yapıldı!`);
      } else {
        showToast(`@${dossier.profile.username} başvurusu reddedildi.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Karar kaydedilemedi.');
    } finally {
      setReviewing(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget || revoking) return;
    setRevoking(true);
    setError(null);
    try {
      await adminRevokeCreatorStatus({
        userId: revokeTarget.userId,
        username: revokeTarget.username,
        reason: revokeReason,
      });

      setActiveCreators((prev) => prev.filter((c) => c.id !== revokeTarget.userId));
      setApplications((prev) =>
        prev.map((item) =>
          item.user_id === revokeTarget.userId
            ? {
                ...item,
                applicant: { ...item.applicant, account_type: 'user' },
              }
            : item
        )
      );
      setDossier((prev) =>
        prev && prev.profile.id === revokeTarget.userId
          ? {
              ...prev,
              profile: { ...prev.profile, account_type: 'user' },
            }
          : prev
      );

      showToast(`@${revokeTarget.username} hesabının İçerik Üreticiliği kaldırıldı.`);
      setRevokeTarget(null);
      setRevokeReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İçerik üreticiliği kaldırılamadı.');
    } finally {
      setRevoking(false);
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const a of applications) {
      if (a.status === 'pending') pending += 1;
      else if (a.status === 'approved') approved += 1;
      else if (a.status === 'rejected') rejected += 1;
    }
    return { pending, approved, rejected, creators: activeCreators.length };
  }, [applications, activeCreators.length]);

  const filteredApps = useMemo(() => {
    if (filterTab === 'creators') return [];
    return applications.filter((a) => a.status === filterTab);
  }, [applications, filterTab]);

  const renderStatusPill = (status: CreatorApplicationStatus) => {
    if (status === 'pending') {
      return (
        <span className="reka-creator-status-pill reka-creator-status-pill--pending">
          <Clock size={11} aria-hidden="true" />
          İnceleniyor
        </span>
      );
    }
    if (status === 'approved') {
      return (
        <span className="reka-creator-status-pill reka-creator-status-pill--approved">
          <CheckCircle2 size={11} aria-hidden="true" />
          Onaylandı
        </span>
      );
    }
    return (
      <span className="reka-creator-status-pill reka-creator-status-pill--rejected">
        <XCircle size={11} aria-hidden="true" />
        Reddedildi
      </span>
    );
  };

  if (!isAdmin) {
    return (
      <div className="reka-creator-page">
        <header className="top-bar">
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => navigate('/profile', { replace: true })}
            aria-label="Geri dön"
          >
            <ArrowLeft size={21} aria-hidden="true" />
          </button>
          <span className="top-bar-title-text" style={{ fontWeight: 700 }}>
            Yönetici Paneli
          </span>
          <span style={{ width: 42 }} />
        </header>
        <main className="reka-creator-main">
          <AlertBanner variant="error">
            Bu alana yalnızca Yönetici hesapları (miko, ferviussu) erişebilir.
          </AlertBanner>
        </main>
      </div>
    );
  }

  return (
    <div className="reka-creator-page reka-admin-page">
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => {
              if (selectedAppId) {
                setSelectedAppId(null);
                setDossier(null);
              } else {
                navigate(-1);
              }
            }}
            aria-label="Geri dön"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Shield size={16} color="#7c3aed" aria-hidden="true" />
              <span
                className="top-bar-title-text"
                style={{ fontWeight: 700, fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {selectedAppId ? 'Başvuru İnceleme' : 'Yönetici Paneli'}
              </span>
            </div>
            <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              İçerik Üreticisi Yönetimi
            </span>
          </div>
        </div>

        <button
          type="button"
          className="icon-action-btn"
          style={{ flexShrink: 0 }}
          onClick={() => {
            if (selectedAppId) {
              void openDossier(selectedAppId);
            } else {
              setLoading(true);
              void loadList();
            }
          }}
          aria-label="Yenile"
        >
          <RefreshCw size={18} className={loading || dossierLoading ? 'spin' : ''} />
        </button>
      </header>

      {toast && <div className="reka-admin-toast">{toast}</div>}

      <main className="reka-creator-main reka-admin-main">
        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        {/* DETAYLI BAŞVURU İNCELEME DOSYASI (Sabit, Kaymayan Düzen) */}
        {selectedAppId ? (
          dossierLoading ? (
            <div className="reka-creator-loading">
              <Loader2 size={24} className="spin" />
              <span>Başvuru dosyası yükleniyor...</span>
            </div>
          ) : dossier ? (
            <div className="reka-admin-dossier">
              {/* Kompakt Kimlik + İstatistik Kartı */}
              <section className="reka-admin-dossier-head">
                <div
                  className="reka-admin-dossier-banner"
                  style={
                    dossier.profile.resolvedBannerUrl
                      ? { backgroundImage: `url(${dossier.profile.resolvedBannerUrl})` }
                      : undefined
                  }
                />
                <div className="reka-admin-dossier-identity">
                  <RekaAvatar
                    src={dossier.profile.resolvedAvatarUrl}
                    displayName={dossier.profile.display_name}
                    username={dossier.profile.username}
                    size={52}
                  />
                  <div className="reka-admin-dossier-name-col">
                    <div className="reka-creator-name-line">
                      <strong>{dossier.profile.display_name}</strong>
                      <CreatorTickBadge
                        username={dossier.profile.username}
                        accountType={dossier.profile.account_type}
                        size={15}
                      />
                    </div>
                    <span>@{dossier.profile.username}</span>
                    <div className="reka-admin-dossier-badges">
                      {renderStatusPill(dossier.application.status)}
                      <span
                        className={`reka-account-role-chip reka-account-role-chip--${dossier.profile.account_type}`}
                      >
                        {getAccountTypeLabel(dossier.profile.account_type)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="reka-admin-profile-link-btn"
                    onClick={() => navigate(`/u/${dossier.profile.username}`)}
                    title="Profili Aç"
                  >
                    <ExternalLink size={14} />
                    <span>Profil</span>
                  </button>
                </div>

                <div className="reka-admin-stats-strip">
                  <div>
                    <strong>{dossier.profile.followers_count}</strong>
                    <span>Takipçi</span>
                  </div>
                  <div>
                    <strong>{dossier.profile.following_count}</strong>
                    <span>Takip</span>
                  </div>
                  <div>
                    <strong>{dossier.regularPosts.length}</strong>
                    <span>Gönderi</span>
                  </div>
                  <div>
                    <strong>{dossier.stories.length}</strong>
                    <span>Hikâye</span>
                  </div>
                  <div>
                    <strong>{dossier.shortVideos.length + dossier.otherVideos.length}</strong>
                    <span>Video</span>
                  </div>
                </div>
              </section>

              {/* Kompakt Yönetici Karar Paneli (Onayla / Reddet / Üreticiliği Kaldır) */}
              <section className="reka-creator-card reka-admin-decision-card">
                <input
                  type="text"
                  className="reka-admin-note-input reka-admin-note-input--compact"
                  maxLength={450}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Değerlendirme / red notu (isteğe bağlı)..."
                />

                <div className="reka-admin-decision-actions">
                  {dossier.profile.account_type === 'creator' ? (
                    <button
                      type="button"
                      className="reka-admin-btn-revoke"
                      onClick={() => {
                        setRevokeReason('');
                        setRevokeTarget({
                          userId: dossier.profile.id,
                          username: dossier.profile.username,
                          displayName: dossier.profile.display_name,
                        });
                      }}
                    >
                      <UserMinus size={15} />
                      <span>İçerik Üreticiliğini Kaldır</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="reka-admin-btn-approve"
                      disabled={reviewing !== null}
                      onClick={() => void handleDecision('approved')}
                    >
                      {reviewing === 'approved' ? (
                        <Loader2 size={15} className="spin" />
                      ) : (
                        <Check size={15} strokeWidth={2.8} />
                      )}
                      <span>Onayla · Üretici Yap</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="reka-admin-btn-reject"
                    disabled={reviewing !== null}
                    onClick={() => void handleDecision('rejected')}
                  >
                    {reviewing === 'rejected' ? (
                      <Loader2 size={15} className="spin" />
                    ) : (
                      <X size={15} strokeWidth={2.8} />
                    )}
                    <span>Reddet</span>
                  </button>
                </div>
              </section>

              {/* SABİT KAYMAYAN 2 SATIRLI DOSYA SEKMELERİ (3 + 2 Grid) */}
              <div className="reka-admin-dossier-tabs-grid" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={dossierTab === 'info'}
                  className={`reka-admin-dtab ${dossierTab === 'info' ? 'reka-admin-dtab--active' : ''}`}
                  onClick={() => setDossierTab('info')}
                >
                  <User size={13} />
                  <span>Bilgiler</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dossierTab === 'posts'}
                  className={`reka-admin-dtab ${dossierTab === 'posts' ? 'reka-admin-dtab--active' : ''}`}
                  onClick={() => setDossierTab('posts')}
                >
                  <ImageIcon size={13} />
                  <span>Gönderi ({dossier.regularPosts.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dossierTab === 'stories'}
                  className={`reka-admin-dtab ${dossierTab === 'stories' ? 'reka-admin-dtab--active' : ''}`}
                  onClick={() => setDossierTab('stories')}
                >
                  <Clock size={13} />
                  <span>Story ({dossier.stories.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dossierTab === 'shorts'}
                  className={`reka-admin-dtab ${dossierTab === 'shorts' ? 'reka-admin-dtab--active' : ''}`}
                  onClick={() => setDossierTab('shorts')}
                >
                  <Film size={13} />
                  <span>Kısa Video ({dossier.shortVideos.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dossierTab === 'videos'}
                  className={`reka-admin-dtab reka-admin-dtab--wide ${dossierTab === 'videos' ? 'reka-admin-dtab--active' : ''}`}
                  onClick={() => setDossierTab('videos')}
                >
                  <Video size={13} />
                  <span>
                    Diğer ({dossier.otherVideos.length + dossier.notes.length + dossier.reposts.length})
                  </span>
                </button>
              </div>

              {/* SEKME 1: BİLGİLER (Tek Kartta 3 Alt Sekme: Başvuru / Kayıt / Profil — Uzun Kaydırma Yok) */}
              {dossierTab === 'info' && (
                <section className="reka-creator-card reka-admin-info-card">
                  <div className="reka-admin-subtabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={infoSubTab === 'application'}
                      className={`reka-admin-subtab ${
                        infoSubTab === 'application' ? 'reka-admin-subtab--active' : ''
                      }`}
                      onClick={() => setInfoSubTab('application')}
                    >
                      <FileText size={13} />
                      <span>Başvuru</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={infoSubTab === 'registration'}
                      className={`reka-admin-subtab ${
                        infoSubTab === 'registration' ? 'reka-admin-subtab--active' : ''
                      }`}
                      onClick={() => setInfoSubTab('registration')}
                    >
                      <Mail size={13} />
                      <span>Kayıt</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={infoSubTab === 'profile'}
                      className={`reka-admin-subtab ${
                        infoSubTab === 'profile' ? 'reka-admin-subtab--active' : ''
                      }`}
                      onClick={() => setInfoSubTab('profile')}
                    >
                      <User size={13} />
                      <span>Profil</span>
                    </button>
                  </div>

                  {infoSubTab === 'application' && (
                    <div className="reka-admin-kv-list">
                      <div>
                        <span>Kategori</span>
                        <strong>{dossier.application.category || 'Belirtilmedi'}</strong>
                      </div>
                      <div>
                        <span>Başvuru Tarihi</span>
                        <strong>{formatFullDate(dossier.application.created_at)}</strong>
                      </div>
                      {dossier.application.portfolio_links && (
                        <div>
                          <span>Bağlantılar</span>
                          <strong>{dossier.application.portfolio_links}</strong>
                        </div>
                      )}
                      <div className="reka-creator-quote" style={{ marginTop: 4 }}>
                        <span>Başvuru Açıklaması</span>
                        <p>{dossier.application.pitch || 'Açıklama yazılmamış.'}</p>
                      </div>
                    </div>
                  )}

                  {infoSubTab === 'registration' && (
                    <div className="reka-admin-kv-list">
                      <div>
                        <span>E-posta</span>
                        <strong>{dossier.registration.email || '—'}</strong>
                      </div>
                      <div>
                        <span>Doğrulama</span>
                        <strong>
                          {dossier.registration.email_confirmed_at
                            ? `Doğrulandı (${formatFullDate(dossier.registration.email_confirmed_at)})`
                            : 'Doğrulanmamış'}
                        </strong>
                      </div>
                      <div>
                        <span>Doğum Tarihi</span>
                        <strong>{formatBirthDate(dossier.registration.birth_date)}</strong>
                      </div>
                      <div>
                        <span>Kayıt Yöntemi</span>
                        <strong>
                          {dossier.registration.auth_provider === 'google'
                            ? 'Google ile Giriş'
                            : 'E-posta ve Şifre'}
                        </strong>
                      </div>
                      <div>
                        <span>Hesap Açılışı</span>
                        <strong>{formatFullDate(dossier.registration.account_created_at)}</strong>
                      </div>
                      <div>
                        <span>Son Giriş</span>
                        <strong>{formatFullDate(dossier.registration.last_sign_in_at)}</strong>
                      </div>
                      {dossier.registration.phone && (
                        <div>
                          <span>Telefon</span>
                          <strong>{dossier.registration.phone}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {infoSubTab === 'profile' && (
                    <div className="reka-admin-kv-list">
                      <div>
                        <span>Ad Soyad</span>
                        <strong>{dossier.profile.display_name}</strong>
                      </div>
                      <div>
                        <span>Kullanıcı Adı</span>
                        <strong>@{dossier.profile.username}</strong>
                      </div>
                      <div>
                        <span>Gizlilik</span>
                        <strong>
                          {dossier.profile.is_private ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Lock size={12} /> Gizli Hesap
                            </span>
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Globe size={12} /> Herkese Açık
                            </span>
                          )}
                        </strong>
                      </div>
                      <div>
                        <span>Biyografi</span>
                        <strong>{stripCreatorTextStyle(dossier.profile.bio) || '—'}</strong>
                      </div>
                      <div>
                        <span>Web Sitesi</span>
                        <strong>{dossier.profile.website || '—'}</strong>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* SEKME 2: GÖNDERİLER */}
              {dossierTab === 'posts' && (
                <section className="reka-admin-content-grid">
                  {dossier.regularPosts.length === 0 ? (
                    <div className="reka-admin-empty">Paylaşılan gönderi bulunmuyor.</div>
                  ) : (
                    dossier.regularPosts.map((post) => (
                      <article key={post.id} className="reka-admin-media-card">
                        {post.media[0] ? (
                          post.media[0].media_type === 'video' ? (
                            <video
                              src={post.media[0].publicUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="reka-admin-media-preview"
                            />
                          ) : (
                            <img
                              src={post.media[0].publicUrl}
                              alt=""
                              loading="lazy"
                              className="reka-admin-media-preview"
                            />
                          )
                        ) : (
                          <div className="reka-admin-media-placeholder">Metin Gönderisi</div>
                        )}
                        <div className="reka-admin-media-body">
                          <p>{stripCreatorTextStyle(post.cleanCaption) || 'Açıklama yok'}</p>
                          <div className="reka-admin-media-meta">
                            <span>
                              <Heart size={11} /> {post.likes_count}
                            </span>
                            <span>
                              <MessageCircle size={11} /> {post.comments_count}
                            </span>
                            <span>
                              <Calendar size={11} /> {formatRelativeTurkishTime(post.created_at)}
                            </span>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </section>
              )}

              {/* SEKME 3: STORY / HİKÂYELER */}
              {dossierTab === 'stories' && (
                <section className="reka-admin-story-grid">
                  {dossier.stories.length === 0 ? (
                    <div className="reka-admin-empty">Paylaşılan hikâye bulunmuyor.</div>
                  ) : (
                    dossier.stories.map((st) => (
                      <article key={st.id} className="reka-admin-story-card">
                        {st.media_type === 'video' ? (
                          <video
                            src={st.publicUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="reka-admin-story-media"
                          />
                        ) : (
                          <img
                            src={st.publicUrl}
                            alt=""
                            loading="lazy"
                            className="reka-admin-story-media"
                          />
                        )}
                        <div className="reka-admin-story-footer">
                          <span
                            className={`reka-admin-story-tag ${
                              st.is_active ? 'reka-admin-story-tag--active' : ''
                            }`}
                          >
                            {st.is_active ? 'Aktif' : 'Arşiv'}
                          </span>
                          <small>{formatRelativeTurkishTime(st.created_at)}</small>
                        </div>
                      </article>
                    ))
                  )}
                </section>
              )}

              {/* SEKME 4: KISA VİDEOLAR (REKS) */}
              {dossierTab === 'shorts' && (
                <section className="reka-admin-content-grid">
                  {dossier.shortVideos.length === 0 ? (
                    <div className="reka-admin-empty">Paylaşılan kısa video (Reks) bulunmuyor.</div>
                  ) : (
                    dossier.shortVideos.map((vid) => (
                      <article key={vid.id} className="reka-admin-media-card">
                        {vid.media[0]?.publicUrl ? (
                          <video
                            src={vid.media[0].publicUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="reka-admin-media-preview reka-admin-media-preview--tall"
                          />
                        ) : (
                          <div className="reka-admin-media-placeholder">Kısa Video</div>
                        )}
                        <div className="reka-admin-media-body">
                          <p>{stripCreatorTextStyle(vid.cleanCaption) || 'Açıklama yok'}</p>
                          <div className="reka-admin-media-meta">
                            <span>
                              <Heart size={11} /> {vid.likes_count}
                            </span>
                            <span>
                              <MessageCircle size={11} /> {vid.comments_count}
                            </span>
                            <span>
                              <Calendar size={11} /> {formatRelativeTurkishTime(vid.created_at)}
                            </span>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </section>
              )}

              {/* SEKME 5: DİĞER VİDEOLAR, NOTLAR & REPOSTLAR */}
              {dossierTab === 'videos' && (
                <div className="reka-admin-info-stack">
                  {dossier.otherVideos.length > 0 && (
                    <section className="reka-creator-card">
                      <div className="reka-creator-card-head">
                        <Video size={16} color="#8b5cf6" />
                        <h3>Diğer Videolar ({dossier.otherVideos.length})</h3>
                      </div>
                      <div className="reka-admin-content-grid">
                        {dossier.otherVideos.map((vid) => {
                          const firstVid =
                            vid.media.find((m) => m.media_type === 'video') || vid.media[0];
                          return (
                            <article key={vid.id} className="reka-admin-media-card">
                              {firstVid?.publicUrl && (
                                <video
                                  src={firstVid.publicUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="reka-admin-media-preview"
                                />
                              )}
                              <div className="reka-admin-media-body">
                                <p>{stripCreatorTextStyle(vid.cleanCaption) || 'Açıklama yok'}</p>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {dossier.notes.length > 0 && (
                    <section className="reka-creator-card">
                      <div className="reka-creator-card-head">
                        <StickyNote size={16} color="#06b6d4" />
                        <h3>Notlar ({dossier.notes.length})</h3>
                      </div>
                      <div className="reka-admin-text-list">
                        {dossier.notes.map((n) => (
                          <div key={n.id} className="reka-admin-text-item">
                            <p>{n.body}</p>
                            <small>{formatRelativeTurkishTime(n.created_at)}</small>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {dossier.reposts.length > 0 && (
                    <section className="reka-creator-card">
                      <div className="reka-creator-card-head">
                        <Repeat2 size={16} color="#10b981" />
                        <h3>Repostlar ({dossier.reposts.length})</h3>
                      </div>
                      <div className="reka-admin-text-list">
                        {dossier.reposts.map((rp) => (
                          <div key={rp.id} className="reka-admin-text-item">
                            <p>{rp.note || 'Not eklenmeden repost edildi'}</p>
                            <small>{formatRelativeTurkishTime(rp.created_at)}</small>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {dossier.otherVideos.length === 0 &&
                    dossier.notes.length === 0 &&
                    dossier.reposts.length === 0 && (
                      <div className="reka-admin-empty">
                        Diğer video, not veya repost paylaşımı bulunmuyor.
                      </div>
                    )}
                </div>
              )}
            </div>
          ) : null
        ) : (
          /* ANA YÖNETİCİ PANELİ (Sabit, Kaymayan Mobil Grid) */
          <>
            <section className="reka-admin-summary-grid">
              <div className="reka-admin-stat-box reka-admin-stat-box--pending">
                <strong>{counts.pending}</strong>
                <span>İnceleniyor</span>
              </div>
              <div className="reka-admin-stat-box reka-admin-stat-box--approved">
                <strong>{counts.approved}</strong>
                <span>Onaylandı</span>
              </div>
              <div className="reka-admin-stat-box reka-admin-stat-box--rejected">
                <strong>{counts.rejected}</strong>
                <span>Reddedildi</span>
              </div>
            </section>

            {/* Sabit 4 Sütunlu Kaymayan Sekme Gridi */}
            <div className="reka-admin-filter-grid" role="tablist">
              {(
                [
                  { id: 'pending', label: 'Bekleyen', count: counts.pending },
                  { id: 'approved', label: 'Onaylanan', count: counts.approved },
                  { id: 'rejected', label: 'Reddedilen', count: counts.rejected },
                  { id: 'creators', label: 'Üreticiler', count: counts.creators },
                ] as Array<{ id: AdminFilterTab; label: string; count: number }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filterTab === tab.id}
                  className={`reka-admin-filter-cell ${
                    filterTab === tab.id ? 'reka-admin-filter-cell--active' : ''
                  }`}
                  onClick={() => setFilterTab(tab.id)}
                >
                  <span>{tab.label}</span>
                  <strong>{tab.count}</strong>
                </button>
              ))}
            </div>

            {loading ? (
              <div className="reka-creator-loading">
                <Loader2 size={24} className="spin" />
                <span>Veriler yükleniyor...</span>
              </div>
            ) : filterTab === 'creators' ? (
              activeCreators.length === 0 ? (
                <div className="reka-admin-empty">
                  <Users size={22} style={{ opacity: 0.6, marginBottom: 6 }} />
                  <div>Henüz aktif İçerik Üreticisi hesabı bulunmuyor.</div>
                </div>
              ) : (
                <div className="reka-admin-list">
                  {activeCreators.map((cr) => (
                    <div key={cr.id} className="reka-admin-creator-row">
                      <button
                        type="button"
                        className="reka-admin-creator-row-info"
                        onClick={() => navigate(`/u/${cr.username}`)}
                      >
                        <RekaAvatar
                          src={cr.resolvedAvatarUrl}
                          displayName={cr.display_name}
                          username={cr.username}
                          size={44}
                        />
                        <div className="reka-admin-app-row-meta">
                          <div className="reka-creator-name-line">
                            <strong>{cr.display_name}</strong>
                            <CreatorTickBadge username={cr.username} accountType="creator" size={14} />
                          </div>
                          <span>
                            @{cr.username}
                            {cr.followers_count > 0 ? ` · ${cr.followers_count} takipçi` : ''}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        className="reka-admin-revoke-chip"
                        onClick={() => {
                          setRevokeReason('');
                          setRevokeTarget({
                            userId: cr.id,
                            username: cr.username,
                            displayName: cr.display_name,
                          });
                        }}
                      >
                        <UserMinus size={14} />
                        <span>Kaldır</span>
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : filteredApps.length === 0 ? (
              <div className="reka-admin-empty">
                Bu kategoride İçerik Üreticisi başvurusu bulunmuyor.
              </div>
            ) : (
              <div className="reka-admin-list">
                {filteredApps.map((app) => (
                  <div key={app.id} className="reka-admin-app-row">
                    <button
                      type="button"
                      className="reka-admin-app-row-hit"
                      onClick={() => void openDossier(app.id)}
                    >
                      <div className="reka-admin-app-row-top">
                        <RekaAvatar
                          src={app.applicant.resolvedAvatarUrl}
                          displayName={app.applicant.display_name}
                          username={app.applicant.username}
                          size={44}
                        />
                        <div className="reka-admin-app-row-meta">
                          <div className="reka-creator-name-line">
                            <strong>{app.applicant.display_name}</strong>
                            <CreatorTickBadge
                              username={app.applicant.username}
                              accountType={app.applicant.account_type}
                              size={14}
                            />
                          </div>
                          <span>
                            @{app.applicant.username} · {formatRelativeTurkishTime(app.created_at)}
                          </span>
                        </div>
                        {renderStatusPill(app.status)}
                      </div>

                      {app.pitch && <p className="reka-admin-app-pitch">{app.pitch}</p>}

                      <div className="reka-admin-app-footer">
                        <span className="reka-admin-app-cat">{app.category || 'Genel'}</span>
                        <span className="reka-admin-app-counts">
                          {app.live_counts.followers} takipçi · {app.live_counts.posts} gönderi ·{' '}
                          {app.live_counts.stories} story
                        </span>
                        <span className="reka-admin-app-open">İncele →</span>
                      </div>
                    </button>

                    {app.applicant.account_type === 'creator' && (
                      <div className="reka-admin-app-revoke-bar">
                        <span className="reka-admin-app-revoke-note">
                          <Sparkles size={12} /> Aktif İçerik Üreticisi
                        </span>
                        <button
                          type="button"
                          className="reka-admin-revoke-chip"
                          onClick={() => {
                            setRevokeReason('');
                            setRevokeTarget({
                              userId: app.user_id,
                              username: app.applicant.username,
                              displayName: app.applicant.display_name,
                            });
                          }}
                        >
                          <UserMinus size={13} />
                          <span>Üreticiliği Kaldır</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* İçerik Üreticiliği Kaldırma Onay Penceresi */}
      {revokeTarget && (
        <div
          className="reka-admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="İçerik üreticiliğini kaldır"
          onClick={() => !revoking && setRevokeTarget(null)}
        >
          <div className="reka-admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-creator-card-head">
              <UserMinus size={19} color="#ef4444" />
              <h3>İçerik Üreticiliğini Kaldır</h3>
            </div>
            <p className="reka-creator-muted">
              <strong>@{revokeTarget.username}</strong> ({revokeTarget.displayName}) hesabının
              İçerik Üreticisi yetkisi ve mor rozeti kaldırılacak, hesap türü normal{' '}
              <strong>Kullanıcı</strong> yapılacak. Mevcut gönderileri, takipçileri ve mesajları
              silinmez.
            </p>
            <input
              type="text"
              className="reka-admin-note-input reka-admin-note-input--compact"
              maxLength={300}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="İsteğe bağlı bildirim notu..."
              disabled={revoking}
            />
            <div className="reka-admin-decision-actions">
              <button
                type="button"
                className="reka-admin-btn-cancel"
                disabled={revoking}
                onClick={() => setRevokeTarget(null)}
              >
                İptal
              </button>
              <button
                type="button"
                className="reka-admin-btn-revoke"
                disabled={revoking}
                onClick={() => void handleConfirmRevoke()}
              >
                {revoking ? <Loader2 size={15} className="spin" /> : <UserMinus size={15} />}
                <span>Evet, Kaldır</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
