import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  MoreVertical,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useMessaging } from '../../context/MessagingContext';
import {
  fetchInboxConversations,
  fetchUserCallHistory,
  type CallHistoryEntry,
} from '../../services/messagingService';
import type { ConversationSummary } from '../../types/messaging';
import { RekaAvatar } from '../social/RekaAvatar';

interface CallHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

interface GroupedCallRow {
  latest: CallHistoryEntry;
  count: number;
}

const CLEARED_KEY_PREFIX = 'reka_call_history_cleared_before_v1_';

function getClearedBeforeMs(userId: string): number {
  try {
    const raw = localStorage.getItem(`${CLEARED_KEY_PREFIX}${userId}`);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) ? num : 0;
  } catch {
    return 0;
  }
}

function setClearedBeforeMs(userId: string, ms: number): void {
  try {
    localStorage.setItem(`${CLEARED_KEY_PREFIX}${userId}`, String(ms));
  } catch {
    // ignore
  }
}

function formatCallDateTimeTr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startToday - startTarget) / 86_400_000);

  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const timeStr = `${hh}:${mm}`;

  if (diffDays === 0) return `Bugün ${timeStr}`;
  if (diffDays === 1) return `Dün ${timeStr}`;

  const datePart = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
  }).format(d);
  return `${datePart} ${timeStr}`;
}

function formatCallDurationShort(sec: number): string {
  if (sec <= 0) return '';
  if (sec < 60) return `${sec} sn`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m} dk ${s} sn` : `${m} dk`;
}

function getDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function CallHistoryModal({ open, onClose }: CallHistoryModalProps) {
  const { user } = useAuth();
  const { startCall, startGroupCall } = useMessaging();
  const navigate = useNavigate();

  const [entries, setEntries] = useState<CallHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [newCallSheetOpen, setNewCallSheetOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [newCallQuery, setNewCallQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2400);
  };

  const loadHistory = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const list = await fetchUserCallHistory(user.id);
      const clearedBefore = getClearedBeforeMs(user.id);
      const visible = clearedBefore
        ? list.filter((it) => new Date(it.startedAt).getTime() > clearedBefore)
        : list;
      setEntries(visible);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!open) {
      setSearchOpen(false);
      setQuery('');
      setMenuOpen(false);
      setNewCallSheetOpen(false);
      return;
    }
    void loadHistory();
  }, [open, loadHistory]);

  const groupedRows = useMemo<GroupedCallRow[]>(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? entries.filter(
          (e) =>
            e.displayName.toLowerCase().includes(q) ||
            e.username.toLowerCase().includes(q)
        )
      : entries;

    const out: GroupedCallRow[] = [];
    for (const item of filtered) {
      const prev = out[out.length - 1];
      if (
        prev &&
        prev.latest.conversationId === item.conversationId &&
        prev.latest.callType === item.callType &&
        prev.latest.direction === item.direction &&
        prev.latest.isMissed === item.isMissed &&
        getDayKey(prev.latest.startedAt) === getDayKey(item.startedAt)
      ) {
        prev.count += 1;
      } else {
        out.push({ latest: item, count: 1 });
      }
    }
    return out;
  }, [entries, query]);

  if (!open || !user) return null;

  const handleCallBack = async (entry: CallHistoryEntry) => {
    try {
      onClose();
      if (entry.isGroup) {
        if (entry.memberIds.length === 0) {
          showToast('Grupta aranacak aktif üye yok.');
          return;
        }
        await startGroupCall({
          conversationId: entry.conversationId,
          groupTitle: entry.displayName,
          memberIds: entry.memberIds,
          callType: entry.callType,
        });
      } else if (entry.peerUserId) {
        await startCall({
          conversationId: entry.conversationId,
          peerUserId: entry.peerUserId,
          peerDisplayName: entry.displayName,
          peerUsername: entry.username,
          peerAvatarUrl: entry.avatarUrl,
          callType: entry.callType,
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Arama başlatılamadı.');
    }
  };

  const handleOpenNewCallPicker = async () => {
    setNewCallQuery('');
    setNewCallSheetOpen(true);
    try {
      const list = await fetchInboxConversations(user.id);
      setConversations(list);
    } catch {
      setConversations([]);
    }
  };

  const handleStartNewCallFromConv = async (
    conv: ConversationSummary,
    callType: 'audio' | 'video'
  ) => {
    try {
      setNewCallSheetOpen(false);
      onClose();
      if (conv.kind === 'group') {
        const memberIds = conv.members
          .map((m) => m.user_id)
          .filter((id) => id !== user.id);
        if (memberIds.length === 0) return;
        await startGroupCall({
          conversationId: conv.id,
          groupTitle: conv.title || 'Grup Sohbeti',
          memberIds,
          callType,
        });
      } else if (conv.otherMember) {
        await startCall({
          conversationId: conv.id,
          peerUserId: conv.otherMember.user_id,
          peerDisplayName:
            conv.otherMember.nickname || conv.otherMember.profile.display_name,
          peerUsername: conv.otherMember.profile.username,
          peerAvatarUrl: conv.otherMember.profile.resolvedAvatarUrl,
          callType,
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Arama başlatılamadı.');
    }
  };

  const handleClearHistory = () => {
    setClearedBeforeMs(user.id, Date.now());
    setEntries([]);
    setMenuOpen(false);
    showToast('Arama geçmişi temizlendi.');
  };

  const filteredConvs = conversations.filter((c) => {
    const q = newCallQuery.trim().toLowerCase();
    if (!q) return true;
    const title =
      c.kind === 'group'
        ? c.title || 'Grup Sohbeti'
        : c.otherMember?.nickname || c.otherMember?.profile.display_name || '';
    const uname = c.otherMember?.profile.username || '';
    return title.toLowerCase().includes(q) || uname.toLowerCase().includes(q);
  });

  return (
    <div
      className="reka-call-history-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Aramalar"
    >
      {/* Üst Başlık: Geri + "Aramalar" + Ara + Menü */}
      <header className="reka-call-history-header">
        <div className="reka-call-history-header-left">
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={onClose}
            aria-label="Geri dön"
          >
            <ArrowLeft size={21} />
          </button>
          <h1>Aramalar</h1>
        </div>

        <div className="reka-call-history-header-actions">
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={() => {
              setSearchOpen((v) => !v);
              setMenuOpen(false);
            }}
            aria-label="Aramalarda ara"
          >
            <Search size={20} />
          </button>
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="reka-msg-icon-btn"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Seçenekler"
            >
              <MoreVertical size={20} />
            </button>
            {menuOpen && (
              <div className="reka-call-history-dropdown" role="menu">
                <button
                  type="button"
                  className="reka-call-history-drop-item"
                  onClick={() => {
                    setMenuOpen(false);
                    void loadHistory();
                  }}
                >
                  <RefreshCw size={15} />
                  <span>Yenile</span>
                </button>
                <button
                  type="button"
                  className="reka-call-history-drop-item reka-call-history-drop-item--danger"
                  onClick={handleClearHistory}
                >
                  <Trash2 size={15} />
                  <span>Arama geçmişini temizle</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {searchOpen && (
        <div className="reka-call-history-search-wrap">
          <div className="reka-tray-search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Kişi veya grup ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
            {query && (
              <button
                type="button"
                className="reka-clear-input-btn"
                onClick={() => setQuery('')}
                aria-label="Temizle"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="reka-inline-banner" role="status">
          {toast}
        </div>
      )}

      <div
        className="reka-call-history-scroll"
        onClick={() => {
          if (menuOpen) setMenuOpen(false);
        }}
      >
        <div className="reka-call-history-section-title">En son</div>

        {loading ? (
          <div className="reka-empty-muted">Arama geçmişi yükleniyor...</div>
        ) : groupedRows.length === 0 ? (
          <div className="reka-call-history-empty">
            <div className="reka-call-history-empty-icon">
              <Phone size={26} />
            </div>
            <strong>Henüz arama geçmişi yok</strong>
            <p>
              Yaptığın ve aldığın sesli ve görüntülü aramalar burada kronolojik olarak
              listelenir.
            </p>
          </div>
        ) : (
          <div className="reka-call-history-list">
            {groupedRows.map(({ latest, count }) => {
              const durationText = formatCallDurationShort(latest.durationSec);
              const missedNote =
                latest.isMissed && latest.status === 'declined'
                  ? 'Arama reddedildi'
                  : latest.isMissed
                    ? 'Cevapsız arama'
                    : '';

              return (
                <div key={latest.id} className="reka-call-history-row">
                  <button
                    type="button"
                    className="reka-call-history-row-main"
                    onClick={() => {
                      onClose();
                      navigate(`/messages/${latest.conversationId}`);
                    }}
                  >
                    <RekaAvatar
                      src={latest.avatarUrl}
                      displayName={latest.displayName}
                      username={latest.username}
                      size={48}
                      disablePhotoPreview
                    />

                    <div className="reka-call-history-row-meta">
                      <strong
                        className={`reka-call-history-name ${
                          latest.isMissed ? 'reka-call-history-name--missed' : ''
                        }`}
                      >
                        <span className="reka-call-history-name-text">
                          {latest.displayName}
                        </span>
                        {count > 1 && (
                          <span className="reka-call-history-count">({count})</span>
                        )}
                      </strong>

                      <div className="reka-call-history-sub">
                        {latest.direction === 'outgoing' ? (
                          <ArrowUpRight
                            size={15}
                            className="reka-call-arrow reka-call-arrow--ok"
                            aria-label="Giden arama"
                          />
                        ) : (
                          <ArrowDownLeft
                            size={15}
                            className={`reka-call-arrow ${
                              latest.isMissed
                                ? 'reka-call-arrow--missed'
                                : 'reka-call-arrow--ok'
                            }`}
                            aria-label={latest.isMissed ? 'Cevapsız arama' : 'Gelen arama'}
                          />
                        )}
                        <span>
                          {formatCallDateTimeTr(latest.startedAt)}
                          {durationText ? ` · ${durationText}` : ''}
                        </span>
                      </div>

                      {missedNote && (
                        <span className="reka-call-history-note">{missedNote}</span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    className="reka-call-history-cb-btn"
                    onClick={() => void handleCallBack(latest)}
                    aria-label={
                      latest.callType === 'video'
                        ? `${latest.displayName} kişisini görüntülü ara`
                        : `${latest.displayName} kişisini sesli ara`
                    }
                    title={latest.callType === 'video' ? 'Görüntülü ara' : 'Sesli ara'}
                  >
                    {latest.callType === 'video' ? (
                      <Video size={21} />
                    ) : (
                      <Phone size={20} />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sağ Alt Yüzen Yeni Arama Başlat Butonu (Örnek görseldeki +Telefon FAB) */}
      <button
        type="button"
        className="reka-call-history-fab"
        onClick={() => void handleOpenNewCallPicker()}
        aria-label="Yeni arama başlat"
        title="Yeni arama başlat"
      >
        <PhoneCall size={22} />
        <Plus size={12} className="reka-call-history-fab-plus" />
      </button>

      {/* Yeni Arama Başlatma Kişi/Grup Seçici */}
      {newCallSheetOpen && (
        <div
          className="reka-modal-backdrop"
          onClick={() => setNewCallSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Yeni arama başlat"
        >
          <div
            className="reka-modal-sheet reka-modal-sheet--tall"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reka-modal-header">
              <h3>Yeni Arama Başlat</h3>
              <button
                type="button"
                className="reka-msg-icon-btn"
                onClick={() => setNewCallSheetOpen(false)}
                aria-label="Kapat"
              >
                <X size={19} />
              </button>
            </div>

            <div className="reka-tray-search-box">
              <Search size={16} />
              <input
                type="search"
                placeholder="Kişi veya grup ara..."
                value={newCallQuery}
                onChange={(e) => setNewCallQuery(e.target.value)}
              />
            </div>

            <div className="reka-share-list" style={{ maxHeight: '55dvh' }}>
              {filteredConvs.length === 0 ? (
                <div className="reka-empty-muted">Aranabilecek sohbet bulunamadı.</div>
              ) : (
                filteredConvs.map((c) => {
                  const isGroup = c.kind === 'group';
                  const title = isGroup
                    ? c.title || 'Grup Sohbeti'
                    : c.otherMember?.nickname ||
                      c.otherMember?.profile.display_name ||
                      'Kullanıcı';
                  const sub = isGroup
                    ? `${c.members.length} üye`
                    : `@${c.otherMember?.profile.username || 'reka'}`;
                  const avatar = isGroup
                    ? c.groupAvatarUrl
                    : c.otherMember?.profile.resolvedAvatarUrl;

                  return (
                    <div key={c.id} className="reka-share-row">
                      <RekaAvatar
                        src={avatar}
                        displayName={title}
                        username={c.otherMember?.profile.username || 'grup'}
                        size={42}
                        disablePhotoPreview
                      />
                      <div className="reka-share-row-info">
                        <strong>{title}</strong>
                        <span>{sub}</span>
                      </div>
                      <button
                        type="button"
                        className="reka-msg-icon-btn"
                        onClick={() => void handleStartNewCallFromConv(c, 'audio')}
                        aria-label="Sesli ara"
                      >
                        <Phone size={19} />
                      </button>
                      <button
                        type="button"
                        className="reka-msg-icon-btn"
                        onClick={() => void handleStartNewCallFromConv(c, 'video')}
                        aria-label="Görüntülü ara"
                      >
                        <Video size={20} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
