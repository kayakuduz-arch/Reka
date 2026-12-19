import { Bell, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import {
  DEFAULT_NOTIFICATION_PREFS,
  fetchNotificationPrefs,
  NOTIFICATION_CATEGORY_META,
  updateNotificationPrefs,
  type NotificationCategory,
  type NotificationPreferences,
} from '../../services/notificationsService';

interface NotificationPreferencesModalProps {
  open: boolean;
  onClose: () => void;
  onPrefsChanged?: (prefs: NotificationPreferences) => void;
}

export function NotificationPreferencesModal({
  open,
  onClose,
  onPrefsChanged,
}: NotificationPreferencesModalProps) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !user?.id) return;
    setLoading(true);
    void fetchNotificationPrefs(user.id)
      .then((p) => setPrefs(p))
      .finally(() => setLoading(false));
  }, [open, user?.id]);

  if (!open || !user) return null;

  const handleToggle = async (cat: NotificationCategory) => {
    const nextVal = !prefs[cat];
    const optimistic = { ...prefs, [cat]: nextVal };
    setPrefs(optimistic);
    onPrefsChanged?.(optimistic);
    const saved = await updateNotificationPrefs(user.id, { [cat]: nextVal });
    setPrefs(saved);
    onPrefsChanged?.(saved);
  };

  return (
    <div
      className="reka-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Bildirim tercihleri"
    >
      <div
        className="reka-modal-sheet reka-modal-sheet--tall"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reka-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={19} />
            <h3>Bildirim Tercihleri</h3>
          </div>
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={19} />
          </button>
        </div>

        <p className="reka-modal-note">
          Hangi kategorilerden uygulama içi bildirim almak istediğini buradan açıp kapatabilirsin.
          Kapattığın türleri istediğin zaman tekrar etkinleştirebilirsin.
        </p>

        {loading ? (
          <div className="reka-empty-muted">Tercihler yükleniyor...</div>
        ) : (
          <div className="reka-notif-prefs-list">
            {NOTIFICATION_CATEGORY_META.map((cat) => (
              <label key={cat.id} className="reka-toggle-card">
                <div>
                  <strong>{cat.label}</strong>
                  <span>{cat.description}</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[cat.id]}
                  onChange={() => void handleToggle(cat.id)}
                />
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
