import { Bell, Shield, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPushConfigStatus } from '../../services/messagingAdapters';
import {
  fetchBlockedAndRestrictedUsers,
  unblockChatUser,
  unrestrictChatUser,
  updateUserMessageSettings,
} from '../../services/messagingService';
import type { UserMessageSettings } from '../../types/messaging';
import type { ProfileSummary } from '../../types/social';
import { RekaAvatar } from '../social/RekaAvatar';

interface MessagePrivacySettingsSheetProps {
  open: boolean;
  userId: string;
  settings: UserMessageSettings | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function MessagePrivacySettingsSheet({
  open,
  userId,
  settings,
  onClose,
  onUpdated,
}: MessagePrivacySettingsSheetProps) {
  const [blocked, setBlocked] = useState<ProfileSummary[]>([]);
  const [restricted, setRestricted] = useState<ProfileSummary[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const pushStatus = getPushConfigStatus();

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    void fetchBlockedAndRestrictedUsers(userId)
      .then((res) => {
        setBlocked(res.blocked);
        setRestricted(res.restricted);
      })
      .catch(() => {});
  }, [open, userId]);

  if (!open || !settings) return null;

  const patch = async (p: Partial<Omit<UserMessageSettings, 'user_id'>>) => {
    try {
      await updateUserMessageSettings(userId, p);
      await onUpdated();
      setNotice('Ayar kaydedildi.');
      setTimeout(() => setNotice(null), 1800);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Ayar kaydedilemedi.');
    }
  };

  return (
    <div className="reka-modal-backdrop" role="dialog" aria-modal="true" aria-label="Mesaj gizlilik ayarları">
      <div className="reka-modal-sheet reka-modal-sheet--tall">
        <div className="reka-modal-header">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Shield size={18} />
            <h3>Mesaj Gizliliği & Bildirimler</h3>
          </div>
          <button type="button" className="reka-msg-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={19} />
          </button>
        </div>

        {notice && <div className="reka-inline-banner">{notice}</div>}

        <div className="reka-settings-body">
            <div className="reka-field-block">
              <label className="reka-field-label" htmlFor="who-can-req">
                Kimler mesaj isteği gönderebilir?
              </label>
              <select
                id="who-can-req"
                className="reka-chat-input"
                value={settings.who_can_request}
                onChange={(e) =>
                  void patch({
                    who_can_request: e.target.value as UserMessageSettings['who_can_request'],
                  })
                }
              >
                <option value="everyone">Herkes</option>
                <option value="followers">Yalnızca takip ettiklerim</option>
                <option value="nobody">Hiç kimse</option>
              </select>
            </div>

            <div className="reka-field-block">
              <label className="reka-field-label" htmlFor="allow-calls">
                Sesli ve görüntülü arama izni
              </label>
              <select
                id="allow-calls"
                className="reka-chat-input"
                value={settings.allow_calls}
                onChange={(e) =>
                  void patch({
                    allow_calls: e.target.value as UserMessageSettings['allow_calls'],
                  })
                }
              >
                <option value="everyone">Herkes</option>
                <option value="mutuals">Karşılıklı takip edilenler</option>
                <option value="nobody">Kapalı</option>
              </select>
            </div>

            <div className="reka-toggle-card">
              <div>
                <strong>Aktiflik durumunu paylaş</strong>
                <span>Kapalıysa senin aktifliğin gizlenir ve diğerlerinin aktifliğini göremezsin.</span>
              </div>
              <input
                type="checkbox"
                checked={settings.show_activity_status}
                onChange={(e) => void patch({ show_activity_status: e.target.checked })}
              />
            </div>

            <div className="reka-toggle-card">
              <div>
                <strong>Okundu bilgisi (Görüldü)</strong>
                <span>
                  Kapalıysa okuduğun mesajlarda görüldü gönderilmez ve karşı tarafın görüldü bilgisi gizlenir.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.show_read_receipts}
                onChange={(e) => void patch({ show_read_receipts: e.target.checked })}
              />
            </div>

            <div className="reka-toggle-card">
              <div>
                <strong>Kilit ekranı ön izlemesi</strong>
                <span>Kapalıysa bildirimde mesaj içeriği yerine yalnızca gönderen adı görünür.</span>
              </div>
              <input
                type="checkbox"
                checked={settings.lockscreen_preview}
                onChange={(e) => void patch({ lockscreen_preview: e.target.checked })}
              />
            </div>

            <div className="reka-toggle-card">
              <div>
                <strong>
                  <Bell size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Anlık bildirimler
                </strong>
                <span>
                  {pushStatus.configured
                    ? 'FCM push yapılandırması algılandı.'
                    : pushStatus.hint}
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.push_enabled}
                onChange={(e) => void patch({ push_enabled: e.target.checked })}
              />
            </div>

            {blocked.length > 0 && (
              <div className="reka-field-block">
                <span className="reka-field-label">Engellenen hesaplar ({blocked.length})</span>
                {blocked.map((u) => (
                  <div key={u.id} className="reka-share-row">
                    <RekaAvatar
                      src={u.resolvedAvatarUrl}
                      displayName={u.display_name}
                      username={u.username}
                      size={34}
                    />
                    <div className="reka-share-row-info">
                      <strong>{u.display_name}</strong>
                      <span>@{u.username}</span>
                    </div>
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => {
                        void unblockChatUser(userId, u.id).then(() =>
                          setBlocked((prev) => prev.filter((x) => x.id !== u.id))
                        );
                      }}
                    >
                      Engeli kaldır
                    </button>
                  </div>
                ))}
              </div>
            )}

            {restricted.length > 0 && (
              <div className="reka-field-block">
                <span className="reka-field-label">Kısıtlanan hesaplar ({restricted.length})</span>
                {restricted.map((u) => (
                  <div key={u.id} className="reka-share-row">
                    <RekaAvatar
                      src={u.resolvedAvatarUrl}
                      displayName={u.display_name}
                      username={u.username}
                      size={34}
                    />
                    <div className="reka-share-row-info">
                      <strong>{u.display_name}</strong>
                      <span>@{u.username}</span>
                    </div>
                    <button
                      type="button"
                      className="reka-pill-btn"
                      onClick={() => {
                        void unrestrictChatUser(userId, u.id).then(() =>
                          setRestricted((prev) => prev.filter((x) => x.id !== u.id))
                        );
                      }}
                    >
                      Kısıtlamayı kaldır
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
      </div>
    </div>
  );
}
