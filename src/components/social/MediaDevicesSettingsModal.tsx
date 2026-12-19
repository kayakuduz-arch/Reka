import { Bluetooth, Camera, Mic, RefreshCw, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acquireRobustAvStream,
  applyNativeAudioRoute,
  getMediaDevicePrefs,
  getNativeAudioDeviceSummary,
  resetNativeAudioRouting,
  saveMediaDevicePrefs,
  type AudioRouteOption,
  type MediaDevicePrefs,
} from '../../utils/mediaDeviceSettings';

interface MediaDevicesSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function MediaDevicesSettingsModal({ open, onClose }: MediaDevicesSettingsModalProps) {
  const [prefs, setPrefs] = useState<MediaDevicePrefs>(() => getMediaDevicePrefs());
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [nativeInfo, setNativeInfo] = useState<{
    hasBluetooth: boolean;
    hasWired: boolean;
    activeRoute: string;
    devices: Array<{ route: string; label: string }>;
  }>({ hasBluetooth: false, hasWired: false, activeRoute: 'speaker', devices: [] });

  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [testError, setTestError] = useState<string | null>(null);

  const testStreamRef = useRef<MediaStream | null>(null);
  const testCtxRef = useRef<AudioContext | null>(null);
  const testRafRef = useRef<number | null>(null);

  const stopMicTest = useCallback(() => {
    if (testRafRef.current) cancelAnimationFrame(testRafRef.current);
    testRafRef.current = null;
    if (testStreamRef.current) {
      testStreamRef.current.getTracks().forEach((t) => t.stop());
      testStreamRef.current = null;
    }
    if (testCtxRef.current) {
      void testCtxRef.current.close().catch(() => {});
      testCtxRef.current = null;
    }
    void resetNativeAudioRouting();
    setTestingMic(false);
    setMicLevel(0);
  }, []);

  const refreshDevices = useCallback(async () => {
    const summary = await getNativeAudioDeviceSummary();
    setNativeInfo(summary);

    if (navigator.mediaDevices?.enumerateDevices) {
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setAudioInputs(list.filter((d) => d.kind === 'audioinput'));
        setVideoInputs(list.filter((d) => d.kind === 'videoinput'));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopMicTest();
      return;
    }
    setPrefs(getMediaDevicePrefs());
    setTestError(null);
    void refreshDevices();
    return () => {
      stopMicTest();
    };
  }, [open, refreshDevices, stopMicTest]);

  if (!open) return null;

  const updatePref = (patch: Partial<MediaDevicePrefs>) => {
    const next = saveMediaDevicePrefs(patch);
    setPrefs(next);
    if (patch.audioRoute) {
      void applyNativeAudioRoute(patch.audioRoute, false).then(() => refreshDevices());
    }
  };

  const toggleMicTest = async () => {
    if (testingMic) {
      stopMicTest();
      return;
    }
    setTestError(null);
    try {
      const stream = await acquireRobustAvStream({
        audio: true,
        video: false,
        inCall: true,
      });
      testStreamRef.current = stream;
      await refreshDevices();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        testCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);

        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          setMicLevel(Math.min(100, Math.round(rms * 380)));
          testRafRef.current = requestAnimationFrame(tick);
        };
        testRafRef.current = requestAnimationFrame(tick);
      }
      setTestingMic(true);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Mikrofon testi başlatılamadı.');
      stopMicTest();
    }
  };

  const routes: Array<{ id: AudioRouteOption; label: string }> = [
    { id: 'auto', label: 'Otomatik' },
    { id: 'speaker', label: 'Hoparlör' },
    { id: 'earpiece', label: 'Ahize' },
    { id: 'bluetooth', label: nativeInfo.hasBluetooth ? 'Bluetooth ✓' : 'Bluetooth' },
  ];

  return (
    <div
      className="reka-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Kamera ve Mikrofon Ayarları"
      onClick={onClose}
    >
      <div className="reka-modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="reka-modal-header">
          <h3>Kamera, Mikrofon ve Bluetooth</h3>
          <button
            type="button"
            className="reka-msg-icon-btn"
            onClick={onClose}
            aria-label="Kapat"
          >
            <X size={18} />
          </button>
        </div>

        <div className="reka-media-settings-body">
          {/* Ses Çıkışı / Bluetooth */}
          <div className="reka-settings-block">
            <div className="reka-settings-block-title">
              <Bluetooth size={15} />
              <span>Ses Çıkışı & Bluetooth Kulaklık</span>
            </div>
            <div className="reka-segmented-row">
              {routes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`reka-pill-btn ${
                    prefs.audioRoute === r.id ? 'reka-pill-btn--primary' : ''
                  }`}
                  onClick={() => updatePref({ audioRoute: r.id })}
                >
                  {r.label}
                </button>
              ))}
            </div>
            {nativeInfo.devices.length > 0 && (
              <p className="reka-settings-hint">
                Bağlı cihazlar: {nativeInfo.devices.map((d) => d.label).join(', ')}
              </p>
            )}
          </div>

          {/* Mikrofon Cihazı */}
          <div className="reka-settings-block">
            <div className="reka-settings-block-title">
              <Mic size={15} />
              <span>Mikrofon</span>
              <button
                type="button"
                className="reka-text-action-btn"
                style={{ marginLeft: 'auto' }}
                onClick={() => void refreshDevices()}
              >
                <RefreshCw size={12} /> Yenile
              </button>
            </div>
            <select
              className="reka-studio-select"
              value={prefs.audioInputId}
              onChange={(e) => updatePref({ audioInputId: e.target.value })}
            >
              <option value="">Varsayılan Mikrofon (Otomatik / Bluetooth)</option>
              {audioInputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Mikrofon ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          {/* Kamera Cihazı */}
          <div className="reka-settings-block">
            <div className="reka-settings-block-title">
              <Camera size={15} />
              <span>Varsayılan Kamera</span>
            </div>
            <div className="reka-segmented-row">
              <button
                type="button"
                className={`reka-pill-btn ${
                  prefs.preferredFacing === 'user' ? 'reka-pill-btn--primary' : ''
                }`}
                onClick={() => updatePref({ preferredFacing: 'user', videoInputId: '' })}
              >
                Ön Kamera
              </button>
              <button
                type="button"
                className={`reka-pill-btn ${
                  prefs.preferredFacing === 'environment' ? 'reka-pill-btn--primary' : ''
                }`}
                onClick={() => updatePref({ preferredFacing: 'environment', videoInputId: '' })}
              >
                Arka Kamera
              </button>
            </div>
            {videoInputs.length > 1 && (
              <select
                className="reka-studio-select"
                value={prefs.videoInputId}
                onChange={(e) => updatePref({ videoInputId: e.target.value })}
              >
                <option value="">Otomatik (Seçili yön)</option>
                {videoInputs.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Kamera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Ses İşleme Seçenekleri */}
          <div className="reka-settings-block">
            <div className="reka-settings-block-title">
              <Volume2 size={15} />
              <span>Ses İyileştirme</span>
            </div>
            <label className="reka-settings-check">
              <input
                type="checkbox"
                checked={prefs.echoCancellation}
                onChange={(e) => updatePref({ echoCancellation: e.target.checked })}
              />
              <span>Yankı önleme (Echo Cancellation)</span>
            </label>
            <label className="reka-settings-check">
              <input
                type="checkbox"
                checked={prefs.noiseSuppression}
                onChange={(e) => updatePref({ noiseSuppression: e.target.checked })}
              />
              <span>Gürültü azaltma</span>
            </label>
            <label className="reka-settings-check">
              <input
                type="checkbox"
                checked={prefs.autoGainControl}
                onChange={(e) => updatePref({ autoGainControl: e.target.checked })}
              />
              <span>Otomatik ses kazancı</span>
            </label>
            <p className="reka-settings-hint">
              Cihazında mikrofon sesi kesiliyorsa yankı önlemeyi kapatıp tekrar test edebilirsin.
            </p>
          </div>

          {/* Canlı Mikrofon Testi */}
          <div className="reka-settings-block">
            {testError && (
              <div className="reka-inline-banner reka-inline-banner--error">{testError}</div>
            )}
            <button
              type="button"
              className={`reka-pill-btn ${testingMic ? 'reka-pill-btn--danger' : 'reka-pill-btn--primary'}`}
              onClick={() => void toggleMicTest()}
            >
              <Mic size={15} />
              <span>{testingMic ? 'Mikrofon Testini Durdur' : 'Mikrofonu Canlı Test Et'}</span>
            </button>
            {testingMic && (
              <div className="reka-mic-meter-wrap">
                <div className="reka-mic-meter-track">
                  <div className="reka-mic-meter-fill" style={{ width: `${Math.max(4, micLevel)}%` }} />
                </div>
                <span className="reka-settings-hint">
                  {micLevel > 8 ? 'Mikrofon sesini algılıyor ✓' : 'Konuşarak test et...'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
