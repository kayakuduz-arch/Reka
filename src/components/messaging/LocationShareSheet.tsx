import { Compass, MapPin, Navigation, Send, Square, X } from 'lucide-react';
import { useState } from 'react';
import { buildOsmEmbedUrl } from '../../services/messagingAdapters';
import type { LocationShareItem } from '../../types/messaging';

interface LocationShareSheetProps {
  open: boolean;
  activeMyLiveShare: LocationShareItem | null;
  onClose: () => void;
  onShareLocation: (params: {
    lat: number;
    lng: number;
    label: string;
    liveDurationMinutes: 0 | 15 | 60 | 480;
  }) => Promise<void>;
  onStopLiveShare: (shareId: string) => Promise<void>;
}

export function LocationShareSheet({
  open,
  activeMyLiveShare,
  onClose,
  onShareLocation,
  onStopLiveShare,
}: LocationShareSheetProps) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [label, setLabel] = useState('');
  const [duration, setDuration] = useState<0 | 15 | 60 | 480>(0);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setError('Bu cihaz/tarayıcı konum erişimini desteklemiyor.');
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Konum izni reddedildi. Konum paylaşmak için cihaz/tarayıcı ayarlarından konum iznini açmalısın.'
            : 'Konum bilgisi alınamadı. Konum servislerinin açık olduğundan emin ol.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleSend = async () => {
    if (!coords || sending) return;
    setSending(true);
    setError(null);
    try {
      await onShareLocation({
        lat: coords.lat,
        lng: coords.lng,
        label:
          label.trim() ||
          (duration > 0 ? `Canlı konum (${duration === 15 ? '15 dk' : duration === 60 ? '1 saat' : '8 saat'})` : 'Mevcut konum'),
        liveDurationMinutes: duration,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Konum gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="reka-modal-backdrop" role="dialog" aria-modal="true" aria-label="Konum paylaş">
      <div className="reka-modal-sheet">
        <div className="reka-modal-header">
          <h3>Konum Paylaş</h3>
          <button type="button" className="reka-msg-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={19} />
          </button>
        </div>

        <p className="reka-modal-note">
          Konum paylaşımı varsayılan olarak kapalıdır. Yalnızca sen izin verip seçtiğinde bu sohbetle paylaşılır.
        </p>

        {activeMyLiveShare && activeMyLiveShare.is_live && !activeMyLiveShare.stopped_at && (
          <div className="reka-live-loc-active-box">
            <div>
              <strong>Aktif canlı konum paylaşımın var</strong>
              <span>
                Bitiş:{' '}
                {activeMyLiveShare.expires_at
                  ? new Date(activeMyLiveShare.expires_at).toLocaleTimeString('tr-TR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Süreli'}
              </span>
            </div>
            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--danger"
              onClick={() => void onStopLiveShare(activeMyLiveShare.id)}
            >
              <Square size={13} />
              <span>Paylaşımı durdur</span>
            </button>
          </div>
        )}

        {error && <div className="reka-inline-banner reka-inline-banner--error">{error}</div>}

        {!coords ? (
          <div className="reka-loc-request-card">
            <Compass size={32} />
            <p>Konumunu haritada ön izlemek için konum izni ver.</p>
            <button
              type="button"
              className="reka-pill-btn reka-pill-btn--primary"
              disabled={loading}
              onClick={requestLocation}
            >
              <Navigation size={16} />
              <span>{loading ? 'Konum alınıyor...' : 'Mevcut konumumu al'}</span>
            </button>
          </div>
        ) : (
          <div className="reka-loc-preview-wrap">
            <iframe
              title="Konum ön izleme haritası"
              src={buildOsmEmbedUrl(coords.lat, coords.lng)}
              className="reka-map-iframe"
              loading="lazy"
            />
            <div className="reka-loc-coords">
              <MapPin size={14} />
              <span>
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </span>
            </div>

            <input
              type="text"
              className="reka-chat-input"
              placeholder="Konum etiketi (ör. Buluşma noktası)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />

            <div className="reka-loc-duration-group">
              <span className="reka-field-label">Paylaşım türü</span>
              <div className="reka-segmented-row">
                {(
                  [
                    { v: 0, t: 'Tek seferlik' },
                    { v: 15, t: 'Canlı 15 dk' },
                    { v: 60, t: 'Canlı 1 sa' },
                    { v: 480, t: 'Canlı 8 sa' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    className={`reka-pill-btn ${duration === opt.v ? 'reka-pill-btn--primary' : ''}`}
                    onClick={() => setDuration(opt.v)}
                  >
                    {opt.t}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="reka-primary-full-btn"
              disabled={sending}
              onClick={() => void handleSend()}
            >
              <Send size={16} />
              <span>
                {sending
                  ? 'Gönderiliyor...'
                  : duration > 0
                    ? 'Canlı konumu başlat ve gönder'
                    : 'Konumu gönder'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
