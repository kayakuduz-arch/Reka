import {
  ArrowLeft,
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Heart,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Repeat2,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { CreatorTickBadge } from '../components/social/CreatorTickBadge';
import { hasCreatorFeatures } from '../services/creatorService';
import {
  addCreatorPinnedLink,
  createCreatorPlaylist,
  createScheduledOrDraftItem,
  deleteCreatorPinnedLink,
  deleteCreatorPlaylist,
  deleteCreatorPost,
  deleteCreatorStory,
  deleteScheduledOrDraftItem,
  fetchCreatorStudioAnalytics,
  fetchScheduledAndDrafts,
  fetchUserPinnedLinks,
  fetchUserPlaylists,
  getCreatorAlertPrefs,
  PINNED_LINK_PLATFORMS,
  processDueScheduledItems,
  publishScheduledItemNow,
  saveCreatorAlertPrefs,
  updateCreatorPostCaption,
  type CreatorAlertPrefs,
  type CreatorPinnedLink,
  type CreatorPlaylist,
  type CreatorScheduledItem,
  type CreatorStudioAnalytics,
  type PinnedLinkPlatform,
  type StudioContentMetricItem,
} from '../services/creatorStudioService';
import { formatRelativeTurkishTime } from '../utils/socialUtils';

type StudioTab =
  | 'analytics'
  | 'content'
  | 'schedule'
  | 'playlists'
  | 'audience'
  | 'compare'
  | 'links_alerts';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')} Mn`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')} B`;
  return String(n);
}

export function CreatorStudioScreen() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const allowed = hasCreatorFeatures(profile);

  const [tab, setTab] = useState<StudioTab>('analytics');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<CreatorStudioAnalytics | null>(null);
  const [scheduled, setScheduled] = useState<CreatorScheduledItem[]>([]);
  const [playlists, setPlaylists] = useState<CreatorPlaylist[]>([]);
  const [pinnedLinks, setPinnedLinks] = useState<CreatorPinnedLink[]>([]);
  const [alertPrefs, setAlertPrefs] = useState<CreatorAlertPrefs>({
    surge: true,
    viral: true,
    milestone: true,
  });

  // İçerik paneli state
  const [contentFilter, setContentFilter] = useState<'all' | 'post' | 'reks' | 'story' | 'drafts'>('all');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Zamanlama & Taslak formu
  const [schedKind, setSchedKind] = useState<'post' | 'reks'>('reks');
  const [schedStatus, setSchedStatus] = useState<'scheduled' | 'draft'>('scheduled');
  const [schedCaption, setSchedCaption] = useState('');
  const [schedDateTime, setSchedDateTime] = useState('');
  const [schedFile, setSchedFile] = useState<File | null>(null);
  const [schedBusy, setSchedBusy] = useState(false);

  // Oynatma listesi / Reks serisi oluşturma
  const [plTitle, setPlTitle] = useState('');
  const [plDesc, setPlDesc] = useState('');
  const [plSelectedIds, setPlSelectedIds] = useState<string[]>([]);
  const [plBusy, setPlBusy] = useState(false);

  // Karşılaştırma
  const [compareMode, setCompareMode] = useState<'top10_reks' | 'top10_posts' | 'ab'>('top10_reks');
  const [compareAId, setCompareAId] = useState<string>('');
  const [compareBId, setCompareBId] = useState<string>('');

  // Sabitlenmiş bağlantı ekleme
  const [linkPlatform, setLinkPlatform] = useState<PinnedLinkPlatform>('youtube');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((p) => (p === msg ? null : p)), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    if (!user || !allowed) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      setAlertPrefs(getCreatorAlertPrefs(user.id));
      // Vadesi dolmuş zamanlanmış içerikleri otomatik yayınla
      const autoPub = await processDueScheduledItems(user.id).catch(() => 0);
      if (autoPub > 0) {
        showToast(`${autoPub} zamanlanmış içerik otomatik olarak yayınlandı!`);
      }
      const [an, sc, pl, lk] = await Promise.all([
        fetchCreatorStudioAnalytics(user.id),
        fetchScheduledAndDrafts(user.id),
        fetchUserPlaylists(user.id),
        fetchUserPinnedLinks(user.id),
      ]);
      setAnalytics(an);
      setScheduled(sc);
      setPlaylists(pl);
      setPinnedLinks(lk);

      const comparable = an.items.filter((i) => i.kind === 'reks' || i.kind === 'post');
      if (comparable.length >= 2) {
        setCompareAId((prev) => prev || comparable[0].id);
        setCompareBId((prev) => prev || comparable[1].id);
      } else if (comparable.length === 1) {
        setCompareAId((prev) => prev || comparable[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stüdyo verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [user, allowed, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const reksItems = useMemo(
    () => (analytics?.items || []).filter((i) => i.kind === 'reks'),
    [analytics]
  );
  const postItems = useMemo(
    () => (analytics?.items || []).filter((i) => i.kind === 'post'),
    [analytics]
  );
  const comparableItems = useMemo(
    () => (analytics?.items || []).filter((i) => i.kind === 'reks' || i.kind === 'post'),
    [analytics]
  );

  const filteredContentItems = useMemo(() => {
    if (!analytics) return [];
    if (contentFilter === 'all') return analytics.items;
    if (contentFilter === 'drafts') return [];
    return analytics.items.filter((i) => i.kind === contentFilter);
  }, [analytics, contentFilter]);

  const draftItems = useMemo(
    () => scheduled.filter((s) => s.status === 'draft'),
    [scheduled]
  );
  const activeScheduledItems = useMemo(
    () => scheduled.filter((s) => s.status === 'scheduled' || s.status === 'published'),
    [scheduled]
  );

  const handleSaveCaption = async (postId: string) => {
    setBusyActionId(postId);
    try {
      await updateCreatorPostCaption(postId, editingCaption);
      setAnalytics((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((it) =>
                it.id === postId ? { ...it, caption: editingCaption.trim() } : it
              ),
            }
          : null
      );
      setEditingPostId(null);
      showToast('İçerik açıklaması güncellendi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Güncellenemedi.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteContent = async (item: StudioContentMetricItem) => {
    setBusyActionId(item.id);
    try {
      if (item.kind === 'story') {
        await deleteCreatorStory(item.id);
      } else {
        await deleteCreatorPost(item.id);
      }
      setAnalytics((prev) =>
        prev ? { ...prev, items: prev.items.filter((x) => x.id !== item.id) } : null
      );
      showToast('İçerik silindi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Silinemedi.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || schedBusy) return;
    if (!schedCaption.trim() && !schedFile) {
      setError('Lütfen bir açıklama yaz veya medya seç.');
      return;
    }
    if (schedStatus === 'scheduled' && !schedDateTime) {
      setError('Zamanlamak için gelecek tarih ve saat seçmelisin.');
      return;
    }

    setSchedBusy(true);
    setError(null);
    try {
      const created = await createScheduledOrDraftItem({
        ownerId: user.id,
        contentKind: schedKind,
        status: schedStatus,
        caption: schedCaption,
        scheduledFor: schedStatus === 'scheduled' ? new Date(schedDateTime).toISOString() : null,
        mediaFile: schedFile,
      });
      setScheduled((prev) => [created, ...prev]);
      setSchedCaption('');
      setSchedDateTime('');
      setSchedFile(null);
      showToast(
        schedStatus === 'scheduled'
          ? 'İçerik otomatik yayınlanmak üzere programlandı!'
          : 'Taslak olarak kaydedildi!'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setSchedBusy(false);
    }
  };

  const handlePublishNow = async (item: CreatorScheduledItem) => {
    setBusyActionId(item.id);
    try {
      await publishScheduledItemNow(item);
      setScheduled((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: 'published' } : x))
      );
      showToast('İçerik hemen yayınlandı!');
      void loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yayınlanamadı.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteScheduled = async (id: string) => {
    setBusyActionId(id);
    try {
      await deleteScheduledOrDraftItem(id);
      setScheduled((prev) => prev.filter((x) => x.id !== id));
      showToast('Kayıt kaldırıldı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Silinemedi.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || plBusy) return;
    if (plTitle.trim().length < 2) {
      setError('Oynatma listesi adı en az 2 karakter olmalıdır.');
      return;
    }
    if (plSelectedIds.length === 0) {
      setError('Seriye eklemek için en az 1 kısa video seçmelisin.');
      return;
    }

    setPlBusy(true);
    setError(null);
    try {
      await createCreatorPlaylist({
        ownerId: user.id,
        title: plTitle,
        description: plDesc,
        postIds: plSelectedIds,
      });
      setPlTitle('');
      setPlDesc('');
      setPlSelectedIds([]);
      const fresh = await fetchUserPlaylists(user.id);
      setPlaylists(fresh);
      showToast('Oynatma listesi oluşturuldu! Profilinde artık "Oynatma Listeleri" sekmesinde görünür.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oynatma listesi oluşturulamadı.');
    } finally {
      setPlBusy(false);
    }
  };

  const handleDeletePlaylist = async (id: string) => {
    setBusyActionId(id);
    try {
      await deleteCreatorPlaylist(id);
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      showToast('Oynatma listesi silindi.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Silinemedi.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleAddPinnedLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || linkBusy) return;
    if (!linkLabel.trim() || !linkUrl.trim()) {
      setError('Bağlantı adı ve adresi (URL) zorunludur.');
      return;
    }
    setLinkBusy(true);
    setError(null);
    try {
      const created = await addCreatorPinnedLink({
        ownerId: user.id,
        platform: linkPlatform,
        label: linkLabel,
        url: linkUrl,
      });
      setPinnedLinks((prev) => [...prev, created]);
      setLinkLabel('');
      setLinkUrl('');
      showToast('Sabitlenmiş bağlantı profiline eklendi!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı eklenemedi.');
    } finally {
      setLinkBusy(false);
    }
  };

  const handleDeletePinnedLink = async (id: string) => {
    setBusyActionId(id);
    try {
      await deleteCreatorPinnedLink(id);
      setPinnedLinks((prev) => prev.filter((x) => x.id !== id));
      showToast('Bağlantı kaldırıldı.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Silinemedi.');
    } finally {
      setBusyActionId(null);
    }
  };

  const toggleAlertPref = (key: keyof CreatorAlertPrefs) => {
    if (!user) return;
    const next = { ...alertPrefs, [key]: !alertPrefs[key] };
    setAlertPrefs(next);
    saveCreatorAlertPrefs(user.id, next);
  };

  if (!allowed) {
    return (
      <div className="reka-creator-page">
        <header className="top-bar">
          <button type="button" className="icon-action-btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={21} />
          </button>
          <span className="top-bar-title-text" style={{ fontWeight: 700 }}>
            İçerik Üreticisi Stüdyosu
          </span>
          <span style={{ width: 42 }} />
        </header>
        <main className="reka-creator-main">
          <AlertBanner variant="info">
            Bu stüdyo yalnızca İçerik Üreticisi hesaplarına açıktır. Ayarlar → İçerik Üreticisi
            Başvurusu bölümünden başvurabilirsin.
          </AlertBanner>
        </main>
      </div>
    );
  }

  const compareItemA = comparableItems.find((i) => i.id === compareAId) || null;
  const compareItemB = comparableItems.find((i) => i.id === compareBId) || null;
  const peakHour = analytics
    ? [...analytics.activeHours].sort((a, b) => b.score - a.score)[0]
    : null;
  const maxHourScore = Math.max(1, ...(analytics?.activeHours.map((h) => h.score) || [1]));

  return (
    <div className="reka-creator-page reka-studio-page">
      <header className="top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <button
            type="button"
            className="icon-action-btn"
            onClick={() => navigate(-1)}
            aria-label="Geri dön"
          >
            <ArrowLeft size={21} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>Üretici Stüdyosu</span>
              <CreatorTickBadge username={profile?.username} accountType={profile?.account_type} size={15} />
            </div>
            <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              @{profile?.username} · %5 Reks Öne Çıkarma Aktif
            </span>
          </div>
        </div>
        <button
          type="button"
          className="icon-action-btn"
          onClick={() => {
            setLoading(true);
            void loadAll();
          }}
          aria-label="Yenile"
        >
          <RefreshCw size={18} className={loading ? 'spin' : ''} />
        </button>
      </header>

      {toast && <div className="reka-admin-toast">{toast}</div>}

      {/* Kaydırmasız, 2 satırlı telefon ekranına tam oturan sekme ızgarası */}
      <nav className="reka-studio-tabs" role="tablist" aria-label="Stüdyo bölümleri">
        {(
          [
            { id: 'analytics', label: 'İstatistik', icon: BarChart3 },
            { id: 'content', label: 'İçerikler', icon: Layers },
            { id: 'schedule', label: 'Zamanla', icon: Clock },
            { id: 'playlists', label: 'Seriler', icon: Film },
            { id: 'audience', label: 'Takipçi', icon: Users },
            { id: 'compare', label: 'Kıyasla', icon: TrendingUp },
            { id: 'links_alerts', label: 'Bağlantı & Bildirim', icon: Link2 },
          ] as Array<{ id: StudioTab; label: string; icon: typeof BarChart3 }>
        ).map((t, idx) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`reka-studio-tab ${idx < 4 ? 'reka-studio-tab--top' : 'reka-studio-tab--bot'} ${
                tab === t.id ? 'reka-studio-tab--active' : ''
              }`}
              onClick={() => setTab(t.id)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      <main className="reka-creator-main">
        {error && <AlertBanner variant="error">{error}</AlertBanner>}

        {loading && !analytics ? (
          <div className="reka-creator-loading">
            <Loader2 size={26} className="spin" />
            <span>Stüdyo analizleri hazırlanıyor...</span>
          </div>
        ) : (
          <>
            {/* 1. GELİŞMİŞ İSTATİSTİKLER */}
            {tab === 'analytics' && analytics && (
              <div className="reka-studio-stack">
                <section className="reka-studio-kpi-grid">
                  <div className="reka-studio-kpi">
                    <Eye size={16} color="#8b5cf6" />
                    <strong>{formatCompact(analytics.totals.views)}</strong>
                    <span>Görüntülenme</span>
                  </div>
                  <div className="reka-studio-kpi">
                    <Users size={16} color="#06b6d4" />
                    <strong>{formatCompact(analytics.totals.reach)}</strong>
                    <span>Erişim</span>
                  </div>
                  <div className="reka-studio-kpi">
                    <Heart size={16} color="#ec4899" />
                    <strong>{formatCompact(analytics.totals.likes)}</strong>
                    <span>Beğeni</span>
                  </div>
                  <div className="reka-studio-kpi">
                    <MessageCircle size={16} color="#3b82f6" />
                    <strong>{formatCompact(analytics.totals.comments)}</strong>
                    <span>Yorum</span>
                  </div>
                  <div className="reka-studio-kpi">
                    <Repeat2 size={16} color="#10b981" />
                    <strong>{formatCompact(analytics.totals.shares)}</strong>
                    <span>Paylaşım</span>
                  </div>
                  <div className="reka-studio-kpi">
                    <Bookmark size={16} color="#f59e0b" />
                    <strong>{formatCompact(analytics.totals.saves)}</strong>
                    <span>Kaydetme</span>
                  </div>
                </section>

                <section className="reka-studio-retention-strip">
                  <div>
                    <span>Takipçi Kazanımı (30g)</span>
                    <strong style={{ color: '#059669' }}>
                      +{analytics.totals.followersGain30d}
                    </strong>
                  </div>
                  <div>
                    <span>Ort. İzlenme Süresi</span>
                    <strong>{analytics.totals.avgWatchSec} sn</strong>
                  </div>
                  <div>
                    <span>İzleyici Tutma</span>
                    <strong style={{ color: '#7c3aed' }}>%{analytics.totals.retentionPct}</strong>
                  </div>
                </section>

                {/* İçerik Türlerine Göre Performans Kartları (kaydırmasız, mobil uyumlu) */}
                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <BarChart3 size={18} color="#8b5cf6" />
                    <h3>İçerik Türü Performansı</h3>
                  </div>
                  <div className="reka-studio-type-cards">
                    {analytics.byType.map((row) => (
                      <div key={row.kind} className="reka-studio-type-card">
                        <div className="reka-studio-type-card-top">
                          <strong>{row.label}</strong>
                          <span className="reka-studio-type-count">{row.count} içerik</span>
                        </div>
                        <div className="reka-studio-type-metrics">
                          <div>
                            <small>Görüntü.</small>
                            <strong>{formatCompact(row.views)}</strong>
                          </div>
                          <div>
                            <small>Erişim</small>
                            <strong>{formatCompact(row.reach)}</strong>
                          </div>
                          <div>
                            <small>Beğeni</small>
                            <strong>{formatCompact(row.likes)}</strong>
                          </div>
                          <div>
                            <small>Tutma</small>
                            <strong style={{ color: '#7c3aed' }}>%{row.retentionPct}</strong>
                          </div>
                        </div>
                        <div className="reka-studio-type-subline">
                          <span>{formatCompact(row.comments)} yorum</span>
                          <span>·</span>
                          <span>{formatCompact(row.shares)} paylaşım</span>
                          <span>·</span>
                          <span>{formatCompact(row.saves)} kaydetme</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Üretici Avantajları Özet Kartı */}
                <section className="reka-creator-card reka-creator-card--approved">
                  <div className="reka-creator-card-head">
                    <Sparkles size={18} color="#8b5cf6" />
                    <h3>Aktif Üretici Avantajların</h3>
                  </div>
                  <div className="reka-studio-perk-pills">
                    <span>✨ 100 Özel Filtre & Efekt</span>
                    <span>🎨 104+ Özel Yazı Stili + 36 Renk</span>
                    <span>🚀 +%5 Kısa Video Öne Çıkarma</span>
                    <span>🏛️ 200 Kişilik Topluluk</span>
                  </div>
                </section>
              </div>
            )}

            {/* 2. İÇERİK PANELİ */}
            {tab === 'content' && analytics && (
              <div className="reka-studio-stack">
                <div className="reka-studio-filter-wrap">
                  {(
                    [
                      { id: 'all', label: `Tümü (${analytics.items.length})` },
                      { id: 'reks', label: `Kısa Video (${reksItems.length})` },
                      { id: 'post', label: `Gönderi (${postItems.length})` },
                      {
                        id: 'story',
                        label: `Story (${analytics.items.filter((x) => x.kind === 'story').length})`,
                      },
                      { id: 'drafts', label: `Taslaklar (${draftItems.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`reka-admin-filter-chip ${
                        contentFilter === f.id ? 'reka-admin-filter-chip--active' : ''
                      }`}
                      onClick={() => setContentFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {contentFilter === 'drafts' ? (
                  draftItems.length === 0 ? (
                    <div className="reka-admin-empty">
                      Henüz taslak yok. Zamanlama sekmesinden yeni taslak kaydedebilirsin.
                    </div>
                  ) : (
                    <div className="reka-studio-content-list">
                      {draftItems.map((d) => (
                        <div key={d.id} className="reka-studio-content-row">
                          <div className="reka-studio-content-thumb-box">
                            {d.media_public_url ? (
                              d.media_type === 'video' ? (
                                <video src={d.media_public_url} muted playsInline />
                              ) : (
                                <img src={d.media_public_url} alt="" />
                              )
                            ) : (
                              <Edit3 size={18} />
                            )}
                          </div>
                          <div className="reka-studio-content-info">
                            <span className="reka-studio-kind-tag">
                              Taslak · {d.content_kind === 'reks' ? 'Kısa Video' : 'Gönderi'}
                            </span>
                            <strong>{d.caption || 'Açıklamasız taslak'}</strong>
                            <small>{formatRelativeTurkishTime(d.created_at)}</small>
                          </div>
                          <div className="reka-studio-row-actions">
                            <button
                              type="button"
                              className="reka-studio-mini-btn reka-studio-mini-btn--primary"
                              disabled={busyActionId === d.id}
                              onClick={() => void handlePublishNow(d)}
                              title="Şimdi yayınla"
                            >
                              <Send size={14} />
                            </button>
                            <button
                              type="button"
                              className="reka-studio-mini-btn reka-studio-mini-btn--danger"
                              disabled={busyActionId === d.id}
                              onClick={() => void handleDeleteScheduled(d.id)}
                              title="Sil"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : filteredContentItems.length === 0 ? (
                  <div className="reka-admin-empty">Bu kategoride içerik bulunmuyor.</div>
                ) : (
                  <div className="reka-studio-content-list">
                    {filteredContentItems.map((item) => (
                      <div key={item.id} className="reka-studio-content-row">
                        <div className="reka-studio-content-thumb-box">
                          {item.mediaUrl ? (
                            item.mediaType === 'video' ? (
                              <video src={item.mediaUrl} muted playsInline preload="metadata" />
                            ) : (
                              <img src={item.mediaUrl} alt="" loading="lazy" />
                            )
                          ) : (
                            <ImageIcon size={18} />
                          )}
                        </div>
                        <div className="reka-studio-content-info">
                          <span className="reka-studio-kind-tag">
                            {item.kind === 'reks'
                              ? 'Kısa Video'
                              : item.kind === 'story'
                                ? 'Story'
                                : 'Gönderi'}
                          </span>
                          {editingPostId === item.id ? (
                            <div className="reka-studio-inline-edit">
                              <input
                                type="text"
                                value={editingCaption}
                                onChange={(e) => setEditingCaption(e.target.value)}
                                placeholder="Açıklama..."
                              />
                              <button
                                type="button"
                                className="reka-studio-mini-btn reka-studio-mini-btn--primary"
                                disabled={busyActionId === item.id}
                                onClick={() => void handleSaveCaption(item.id)}
                              >
                                Kaydet
                              </button>
                              <button
                                type="button"
                                className="reka-studio-mini-btn"
                                onClick={() => setEditingPostId(null)}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <strong>{item.caption || 'Açıklama yok'}</strong>
                          )}
                          <small>
                            {item.views} görüntülenme · {item.likes} beğeni · {item.comments} yorum
                          </small>
                        </div>
                        <div className="reka-studio-row-actions">
                          {item.kind !== 'story' && editingPostId !== item.id && (
                            <button
                              type="button"
                              className="reka-studio-mini-btn"
                              onClick={() => {
                                setEditingPostId(item.id);
                                setEditingCaption(item.caption);
                              }}
                              aria-label="Düzenle"
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="reka-studio-mini-btn reka-studio-mini-btn--danger"
                            disabled={busyActionId === item.id}
                            onClick={() => void handleDeleteContent(item)}
                            aria-label="Sil"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. İÇERİK ZAMANLAMA */}
            {tab === 'schedule' && (
              <div className="reka-studio-stack">
                <form className="reka-creator-card" onSubmit={handleCreateSchedule}>
                  <div className="reka-creator-card-head">
                    <Calendar size={18} color="#8b5cf6" />
                    <h3>Yeni İçerik Programla veya Taslak Kaydet</h3>
                  </div>

                  <div className="reka-studio-seg-row">
                    <button
                      type="button"
                      className={`reka-creator-cat-chip ${schedKind === 'reks' ? 'reka-creator-cat-chip--active' : ''}`}
                      onClick={() => setSchedKind('reks')}
                    >
                      🎬 Kısa Video (Reks)
                    </button>
                    <button
                      type="button"
                      className={`reka-creator-cat-chip ${schedKind === 'post' ? 'reka-creator-cat-chip--active' : ''}`}
                      onClick={() => setSchedKind('post')}
                    >
                      🖼️ Gönderi
                    </button>
                  </div>

                  <div className="reka-studio-seg-row">
                    <button
                      type="button"
                      className={`reka-creator-cat-chip ${schedStatus === 'scheduled' ? 'reka-creator-cat-chip--active' : ''}`}
                      onClick={() => setSchedStatus('scheduled')}
                    >
                      ⏰ İleri Tarihe Zamanla
                    </button>
                    <button
                      type="button"
                      className={`reka-creator-cat-chip ${schedStatus === 'draft' ? 'reka-creator-cat-chip--active' : ''}`}
                      onClick={() => setSchedStatus('draft')}
                    >
                      📝 Taslak Olarak Sakla
                    </button>
                  </div>

                  <div className="reka-creator-field">
                    <label>Açıklama</label>
                    <textarea
                      rows={3}
                      value={schedCaption}
                      onChange={(e) => setSchedCaption(e.target.value)}
                      placeholder="Paylaşım açıklaması ve hashtag'ler..."
                    />
                  </div>

                  <div className="reka-creator-field">
                    <label>Medya Dosyası (Fotoğraf veya Video)</label>
                    <input
                      type="file"
                      accept={schedKind === 'reks' ? 'video/*' : 'image/*,video/*'}
                      onChange={(e) => setSchedFile(e.target.files?.[0] ?? null)}
                    />
                  </div>

                  {schedStatus === 'scheduled' && (
                    <div className="reka-creator-field">
                      <label>Otomatik Yayınlanma Tarihi & Saati</label>
                      <input
                        type="datetime-local"
                        value={schedDateTime}
                        onChange={(e) => setSchedDateTime(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  <button type="submit" className="reka-creator-primary-btn" disabled={schedBusy}>
                    {schedBusy ? (
                      <Loader2 size={16} className="spin" />
                    ) : schedStatus === 'scheduled' ? (
                      <Clock size={16} />
                    ) : (
                      <Plus size={16} />
                    )}
                    <span>
                      {schedStatus === 'scheduled' ? 'Otomatik Paylaşıma Programla' : 'Taslak Kaydet'}
                    </span>
                  </button>
                </form>

                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <Clock size={17} color="#06b6d4" />
                    <h3>Programlanan İçerikler ({activeScheduledItems.length})</h3>
                  </div>
                  {activeScheduledItems.length === 0 ? (
                    <p className="reka-creator-muted">Henüz programlanmış paylaşım yok.</p>
                  ) : (
                    <div className="reka-studio-content-list">
                      {activeScheduledItems.map((it) => (
                        <div key={it.id} className="reka-studio-content-row">
                          <div className="reka-studio-content-info">
                            <span className="reka-studio-kind-tag">
                              {it.status === 'published' ? '✓ Yayınlandı' : '⏰ Zamanlandı'} ·{' '}
                              {it.content_kind === 'reks' ? 'Kısa Video' : 'Gönderi'}
                            </span>
                            <strong>{it.caption || 'Medya paylaşımı'}</strong>
                            {it.scheduled_for && (
                              <small>
                                Hedef: {new Date(it.scheduled_for).toLocaleString('tr-TR')}
                              </small>
                            )}
                          </div>
                          {it.status === 'scheduled' && (
                            <div className="reka-studio-row-actions">
                              <button
                                type="button"
                                className="reka-studio-mini-btn reka-studio-mini-btn--primary"
                                disabled={busyActionId === it.id}
                                onClick={() => void handlePublishNow(it)}
                              >
                                Yayınla
                              </button>
                              <button
                                type="button"
                                className="reka-studio-mini-btn reka-studio-mini-btn--danger"
                                disabled={busyActionId === it.id}
                                onClick={() => void handleDeleteScheduled(it.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 4. REKS SERİLERİ / OYNATMA LİSTELERİ */}
            {tab === 'playlists' && (
              <div className="reka-studio-stack">
                <form className="reka-creator-card" onSubmit={handleCreatePlaylist}>
                  <div className="reka-creator-card-head">
                    <Film size={18} color="#8b5cf6" />
                    <h3>Yeni Oynatma Listesi / Reks Serisi</h3>
                  </div>
                  <p className="reka-creator-muted">
                    Birden fazla kısa videonu seçerek otomatik olarak “Bölüm 1, Bölüm 2…” şeklinde
                    seri oluştur. Oluşturduğun seriler profilindeki{' '}
                    <strong>Oynatma Listeleri</strong> sekmesinde görünür.
                  </p>

                  <div className="reka-creator-field">
                    <label>Seri / Oynatma Listesi Adı</label>
                    <input
                      type="text"
                      maxLength={80}
                      value={plTitle}
                      onChange={(e) => setPlTitle(e.target.value)}
                      placeholder="Örn: Gece Vlogları, Tasarım Serisi..."
                      required
                    />
                  </div>

                  <div className="reka-creator-field">
                    <label>Kısa Açıklama (isteğe bağlı)</label>
                    <input
                      type="text"
                      maxLength={240}
                      value={plDesc}
                      onChange={(e) => setPlDesc(e.target.value)}
                      placeholder="Bu seri ne hakkında?"
                    />
                  </div>

                  <div className="reka-creator-field">
                    <label>Bölüm Sırasına Göre Kısa Videolarını Seç ({plSelectedIds.length} seçili)</label>
                    {reksItems.length === 0 ? (
                      <p className="reka-creator-muted">
                        Önce en az bir kısa video (Reks) paylaşmalısın.
                      </p>
                    ) : (
                      <div className="reka-studio-pick-grid">
                        {reksItems.map((vid) => {
                          const idx = plSelectedIds.indexOf(vid.id);
                          const selected = idx >= 0;
                          return (
                            <button
                              key={vid.id}
                              type="button"
                              className={`reka-studio-pick-card ${
                                selected ? 'reka-studio-pick-card--active' : ''
                              }`}
                              onClick={() => {
                                setPlSelectedIds((prev) =>
                                  selected ? prev.filter((x) => x !== vid.id) : [...prev, vid.id]
                                );
                              }}
                            >
                              {vid.mediaUrl ? (
                                <video src={vid.mediaUrl} muted playsInline preload="metadata" />
                              ) : (
                                <Film size={20} />
                              )}
                              {selected && (
                                <span className="reka-studio-ep-badge">Bölüm {idx + 1}</span>
                              )}
                              <span className="reka-studio-pick-cap">
                                {vid.caption || 'Kısa Video'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button type="submit" className="reka-creator-primary-btn" disabled={plBusy}>
                    {plBusy ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
                    <span>Oynatma Listesini Oluştur</span>
                  </button>
                </form>

                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <Layers size={17} color="#06b6d4" />
                    <h3>Oluşturduğun Oynatma Listeleri ({playlists.length})</h3>
                  </div>
                  {playlists.length === 0 ? (
                    <p className="reka-creator-muted">
                      Henüz oynatma listesi oluşturmadın (profilinde bu sekme gizli tutulur).
                    </p>
                  ) : (
                    <div className="reka-studio-content-list">
                      {playlists.map((pl) => (
                        <div key={pl.id} className="reka-studio-content-row">
                          <div className="reka-studio-content-info">
                            <strong>{pl.title}</strong>
                            {pl.description && <small>{pl.description}</small>}
                            <small style={{ color: '#7c3aed', fontWeight: 700 }}>
                              {pl.episodes.length} Bölüm (Bölüm 1 – Bölüm {pl.episodes.length})
                            </small>
                          </div>
                          <button
                            type="button"
                            className="reka-studio-mini-btn reka-studio-mini-btn--danger"
                            disabled={busyActionId === pl.id}
                            onClick={() => void handleDeletePlaylist(pl.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 5. TAKİPÇİ ANALİZLERİ */}
            {tab === 'audience' && analytics && (
              <div className="reka-studio-stack">
                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <Clock size={18} color="#8b5cf6" />
                    <h3>Takipçilerin En Aktif Olduğu Saatler</h3>
                  </div>
                  <p className="reka-creator-muted">
                    {peakHour && peakHour.score > 0
                      ? `En yüksek etkileşim saat ${peakHour.label} civarında yakalanıyor.`
                      : 'Takipçi etkileşimleri biriktikçe en aktif saatler burada netleşir.'}
                  </p>
                  <div className="reka-studio-hours-chart">
                    {analytics.activeHours.map((h) => {
                      const pct = Math.max(6, Math.round((h.score / maxHourScore) * 100));
                      const isPeak = peakHour && peakHour.score > 0 && h.hour === peakHour.hour;
                      return (
                        <div key={h.hour} className="reka-studio-hour-col" title={`${h.label}: ${h.score}`}>
                          <div
                            className={`reka-studio-hour-bar ${
                              isPeak ? 'reka-studio-hour-bar--peak' : ''
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                          {h.hour % 4 === 0 && <span>{String(h.hour).padStart(2, '0')}</span>}
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <TrendingUp size={18} color="#10b981" />
                    <h3>Son 14 Gün Takipçi Artış Grafiği</h3>
                  </div>
                  <div className="reka-studio-growth-bars">
                    {analytics.followerGrowth.map((pt) => {
                      const maxGain = Math.max(
                        1,
                        ...analytics.followerGrowth.map((g) => g.gained)
                      );
                      const pct = Math.max(10, Math.round((pt.gained / maxGain) * 100));
                      return (
                        <div key={pt.dateLabel} className="reka-studio-growth-col">
                          <small>{pt.gained > 0 ? `+${pt.gained}` : ''}</small>
                          <div
                            className="reka-studio-growth-bar"
                            style={{ height: `${pct}%` }}
                          />
                          <span>{pt.dateLabel.slice(0, 2)}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <Trophy size={18} color="#f59e0b" />
                    <h3>En Başarılı İçerik Türleri</h3>
                  </div>
                  <div className="reka-studio-type-bars">
                    {analytics.byType.map((row) => {
                      const maxV = Math.max(1, ...analytics.byType.map((r) => r.views));
                      const wPct = Math.max(6, Math.round((row.views / maxV) * 100));
                      return (
                        <div key={row.kind} className="reka-studio-type-bar-row">
                          <div className="reka-studio-type-bar-head">
                            <strong>{row.label}</strong>
                            <span>
                              {formatCompact(row.views)} görüntülenme · %{row.engagementRatePct}{' '}
                              etkileşim
                            </span>
                          </div>
                          <div className="reka-studio-type-track">
                            <div className="reka-studio-type-fill" style={{ width: `${wPct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* 6. İÇERİK KARŞILAŞTIRMA */}
            {tab === 'compare' && analytics && (
              <div className="reka-studio-stack">
                <div className="reka-studio-filter-wrap">
                  <button
                    type="button"
                    className={`reka-admin-filter-chip ${compareMode === 'top10_reks' ? 'reka-admin-filter-chip--active' : ''}`}
                    onClick={() => setCompareMode('top10_reks')}
                  >
                    Son 10 Kısa Video
                  </button>
                  <button
                    type="button"
                    className={`reka-admin-filter-chip ${compareMode === 'top10_posts' ? 'reka-admin-filter-chip--active' : ''}`}
                    onClick={() => setCompareMode('top10_posts')}
                  >
                    Son 10 Gönderi
                  </button>
                  <button
                    type="button"
                    className={`reka-admin-filter-chip ${compareMode === 'ab' ? 'reka-admin-filter-chip--active' : ''}`}
                    onClick={() => setCompareMode('ab')}
                  >
                    A / B Yan Yana Kıyasla
                  </button>
                </div>

                {compareMode === 'ab' ? (
                  comparableItems.length < 2 ? (
                    <div className="reka-admin-empty">
                      Yan yana karşılaştırma için en az 2 gönderi veya kısa video gerekli.
                    </div>
                  ) : (
                    <section className="reka-creator-card">
                      <div className="reka-studio-ab-selects">
                        <select value={compareAId} onChange={(e) => setCompareAId(e.target.value)}>
                          {comparableItems.map((it, idx) => (
                            <option key={it.id} value={it.id}>
                              #{idx + 1} · {it.caption.slice(0, 26) || (it.kind === 'reks' ? 'Kısa Video' : 'Gönderi')}
                            </option>
                          ))}
                        </select>
                        <span>vs</span>
                        <select value={compareBId} onChange={(e) => setCompareBId(e.target.value)}>
                          {comparableItems.map((it, idx) => (
                            <option key={it.id} value={it.id}>
                              #{idx + 1} · {it.caption.slice(0, 26) || (it.kind === 'reks' ? 'Kısa Video' : 'Gönderi')}
                            </option>
                          ))}
                        </select>
                      </div>

                      {compareItemA && compareItemB && (
                        <div className="reka-studio-ab-table">
                          {(
                            [
                              { label: 'Görüntülenme', a: compareItemA.views, b: compareItemB.views },
                              { label: 'Erişim', a: compareItemA.reach, b: compareItemB.reach },
                              { label: 'Beğeni', a: compareItemA.likes, b: compareItemB.likes },
                              { label: 'Yorum', a: compareItemA.comments, b: compareItemB.comments },
                              { label: 'Paylaşım', a: compareItemA.shares, b: compareItemB.shares },
                              { label: 'Kaydetme', a: compareItemA.saves, b: compareItemB.saves },
                              { label: 'Tutma %', a: compareItemA.retentionPct, b: compareItemB.retentionPct },
                            ] as const
                          ).map((row) => (
                            <div key={row.label} className="reka-studio-ab-row">
                              <strong className={row.a >= row.b ? 'reka-studio-win' : ''}>
                                {row.a}
                              </strong>
                              <span>{row.label}</span>
                              <strong className={row.b >= row.a ? 'reka-studio-win' : ''}>
                                {row.b}
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )
                ) : (
                  <section className="reka-creator-card">
                    <div className="reka-creator-card-head">
                      <Trophy size={18} color="#8b5cf6" />
                      <h3>
                        {compareMode === 'top10_reks'
                          ? 'Son 10 Kısa Video Performans Karşılaştırması'
                          : 'Son 10 Gönderi Performans Karşılaştırması'}
                      </h3>
                    </div>
                    {(() => {
                      const list = (compareMode === 'top10_reks' ? reksItems : postItems)
                        .slice(0, 10)
                        .sort((a, b) => b.views - a.views);
                      if (list.length === 0) {
                        return (
                          <p className="reka-creator-muted">
                            Karşılaştırılacak içerik henüz bulunmuyor.
                          </p>
                        );
                      }
                      const maxViews = Math.max(1, list[0].views);
                      return (
                        <div className="reka-studio-type-bars">
                          {list.map((it, idx) => {
                            const pct = Math.max(8, Math.round((it.views / maxViews) * 100));
                            return (
                              <div key={it.id} className="reka-studio-type-bar-row">
                                <div className="reka-studio-type-bar-head">
                                  <strong>
                                    #{idx + 1}{' '}
                                    {it.caption.slice(0, 32) ||
                                      (it.kind === 'reks' ? 'Kısa Video' : 'Gönderi')}
                                  </strong>
                                  <span>
                                    {it.views} gör. · {it.likes} beğ. · %{it.retentionPct}
                                  </span>
                                </div>
                                <div className="reka-studio-type-track">
                                  <div
                                    className="reka-studio-type-fill"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </section>
                )}
              </div>
            )}

            {/* 7. SABİTLENMİŞ BAĞLANTILAR & ÜRETİCİ BİLDİRİMLERİ */}
            {tab === 'links_alerts' && (
              <div className="reka-studio-stack">
                {/* Sabitlenmiş Bağlantılar */}
                <form className="reka-creator-card" onSubmit={handleAddPinnedLink}>
                  <div className="reka-creator-card-head">
                    <Link2 size={18} color="#06b6d4" />
                    <h3>Sabitlenmiş Profil Bağlantıları</h3>
                  </div>
                  <p className="reka-creator-muted">
                    YouTube, Twitch, Spotify veya web siteni profilinde görünür rozetler olarak
                    sabitle.
                  </p>

                  <div className="reka-creator-cat-grid">
                    {PINNED_LINK_PLATFORMS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`reka-creator-cat-chip ${
                          linkPlatform === p.id ? 'reka-creator-cat-chip--active' : ''
                        }`}
                        onClick={() => {
                          setLinkPlatform(p.id);
                          if (!linkLabel.trim()) setLinkLabel(p.label);
                        }}
                      >
                        {p.emoji} {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="reka-creator-field">
                    <label>Görünen Etiket</label>
                    <input
                      type="text"
                      maxLength={50}
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                      placeholder="Örn: YouTube Kanalım"
                      required
                    />
                  </div>

                  <div className="reka-creator-field">
                    <label>Bağlantı (URL)</label>
                    <input
                      type="text"
                      maxLength={360}
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://youtube.com/@..."
                      required
                    />
                  </div>

                  <button type="submit" className="reka-creator-primary-btn" disabled={linkBusy}>
                    {linkBusy ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
                    <span>Profilime Sabitle</span>
                  </button>

                  {pinnedLinks.length > 0 && (
                    <div className="reka-studio-content-list" style={{ marginTop: 6 }}>
                      {pinnedLinks.map((lk) => {
                        const meta = PINNED_LINK_PLATFORMS.find((p) => p.id === lk.platform);
                        return (
                          <div key={lk.id} className="reka-studio-content-row">
                            <div className="reka-studio-content-info">
                              <strong>
                                {meta?.emoji || '🔗'} {lk.label}
                              </strong>
                              <small>{lk.url}</small>
                            </div>
                            <a
                              href={lk.url}
                              target="_blank"
                              rel="noreferrer"
                              className="reka-studio-mini-btn"
                              aria-label="Aç"
                            >
                              <ExternalLink size={14} />
                            </a>
                            <button
                              type="button"
                              className="reka-studio-mini-btn reka-studio-mini-btn--danger"
                              disabled={busyActionId === lk.id}
                              onClick={() => void handleDeletePinnedLink(lk.id)}
                              aria-label="Sil"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </form>

                {/* İçerik Üreticisi Özel Bildirimleri */}
                <section className="reka-creator-card">
                  <div className="reka-creator-card-head">
                    <Bell size={18} color="#f59e0b" />
                    <h3>İçerik Üreticisi Bildirimleri</h3>
                  </div>

                  <div className="reka-studio-alert-toggles">
                    <label>
                      <input
                        type="checkbox"
                        checked={alertPrefs.surge}
                        onChange={() => toggleAlertPref('surge')}
                      />
                      <span>Ani izlenme / etkileşim artışı uyarıları</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={alertPrefs.viral}
                        onChange={() => toggleAlertPref('viral')}
                      />
                      <span>Viral olmaya başlayan içerik bildirimleri</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={alertPrefs.milestone}
                        onChange={() => toggleAlertPref('milestone')}
                      />
                      <span>Takipçi kilometre taşı bildirimleri</span>
                    </label>
                  </div>

                  <div className="reka-studio-alerts-list">
                    {(analytics?.alerts || []).filter((a) => alertPrefs[a.kind]).length === 0 ? (
                      <p className="reka-creator-muted">
                        Şu an yeni bir üretici uyarısı yok. İçeriklerin yükselişe geçtiğinde burada
                        görünecek.
                      </p>
                    ) : (
                      (analytics?.alerts || [])
                        .filter((a) => alertPrefs[a.kind])
                        .map((a) => (
                          <div key={a.id} className="reka-studio-alert-card">
                            <div className="reka-studio-alert-head">
                              <Flame size={15} color="#f59e0b" />
                              <strong>{a.title}</strong>
                              <span>{a.metricBadge}</span>
                            </div>
                            <p>{a.body}</p>
                          </div>
                        ))
                    )}
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
