import { Capacitor, registerPlugin } from '@capacitor/core';
import { ensureNativeAvPermissions } from './nativeGallery';

export type AudioRouteOption = 'auto' | 'speaker' | 'earpiece' | 'bluetooth';

export interface MediaDevicePrefs {
  audioInputId: string; // '' = sistem varsayılanı
  videoInputId: string; // '' = otomatik
  preferredFacing: 'user' | 'environment';
  audioRoute: AudioRouteOption;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

const PREFS_KEY = 'reka_media_device_prefs_v1';

export const DEFAULT_MEDIA_DEVICE_PREFS: MediaDevicePrefs = {
  audioInputId: '',
  videoInputId: '',
  preferredFacing: 'user',
  audioRoute: 'auto',
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

interface RekaAudioPluginInterface {
  requestBluetoothPermission(): Promise<{ granted: boolean }>;
  getAudioDevices(): Promise<{
    hasBluetooth: boolean;
    hasWired: boolean;
    activeRoute: string;
    devices: Array<{ route: string; label: string }>;
  }>;
  setAudioRoute(options: {
    route: AudioRouteOption;
    inCall?: boolean;
  }): Promise<{ applied: string }>;
  resetAudioMode(): Promise<{ reset: boolean }>;
  startCallForegroundService(options: {
    peerName: string;
    callType: 'audio' | 'video';
  }): Promise<{ started: boolean }>;
  stopCallForegroundService(): Promise<{ stopped: boolean }>;
  startNativeVoiceRecord(): Promise<{ started: boolean }>;
  pauseNativeVoiceRecord(): Promise<{ paused: boolean }>;
  resumeNativeVoiceRecord(): Promise<{ resumed: boolean }>;
  getVoiceAmplitude(): Promise<{ amplitude: number }>;
  stopNativeVoiceRecord(): Promise<{
    dataUrl: string;
    mimeType: string;
    ext: string;
    durationMs: number;
  }>;
  cancelNativeVoiceRecord(): Promise<{ cancelled: boolean }>;
  transcribeAudioFile(options: {
    url: string;
    locale?: string;
  }): Promise<{
    supported: boolean;
    transcript: string | null;
    reason?: string;
  }>;
}

const RekaAudio = registerPlugin<RekaAudioPluginInterface>('RekaAudio');

export function isNativeAudioControlAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isNativeVoiceRecorderAvailable(): boolean {
  return isNativeAudioControlAvailable();
}

export async function startNativeVoiceRecording(): Promise<void> {
  await RekaAudio.startNativeVoiceRecord();
}

export async function pauseNativeVoiceRecording(): Promise<boolean> {
  try {
    const r = await RekaAudio.pauseNativeVoiceRecord();
    return Boolean(r?.paused);
  } catch {
    return false;
  }
}

export async function resumeNativeVoiceRecording(): Promise<boolean> {
  try {
    const r = await RekaAudio.resumeNativeVoiceRecord();
    return Boolean(r?.resumed);
  } catch {
    return false;
  }
}

export async function getNativeVoiceAmplitude(): Promise<number> {
  try {
    const r = await RekaAudio.getVoiceAmplitude();
    return typeof r?.amplitude === 'number' ? r.amplitude : 10;
  } catch {
    return 10;
  }
}

export async function stopNativeVoiceRecording(): Promise<{
  dataUrl: string;
  mimeType: string;
  ext: string;
  durationMs: number;
}> {
  return RekaAudio.stopNativeVoiceRecord();
}

export async function cancelNativeVoiceRecording(): Promise<void> {
  await RekaAudio.cancelNativeVoiceRecord().catch(() => {});
}

export async function transcribeAudioFileNative(
  url: string,
  locale = 'tr-TR'
): Promise<string | null> {
  if (!isNativeAudioControlAvailable() || !url) return null;
  try {
    const res = await RekaAudio.transcribeAudioFile({ url, locale });
    if (res && typeof res.transcript === 'string' && res.transcript.trim()) {
      return res.transcript.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function getMediaDevicePrefs(): MediaDevicePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_MEDIA_DEVICE_PREFS };
    const parsed = JSON.parse(raw) as Partial<MediaDevicePrefs>;
    return { ...DEFAULT_MEDIA_DEVICE_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_MEDIA_DEVICE_PREFS };
  }
}

export function saveMediaDevicePrefs(next: Partial<MediaDevicePrefs>): MediaDevicePrefs {
  const merged = { ...getMediaDevicePrefs(), ...next };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
  return merged;
}

export async function applyNativeAudioRoute(
  route?: AudioRouteOption,
  inCall = true
): Promise<string> {
  const chosen = route || getMediaDevicePrefs().audioRoute;
  if (!isNativeAudioControlAvailable()) return chosen;
  try {
    if (chosen === 'bluetooth' || chosen === 'auto') {
      await RekaAudio.requestBluetoothPermission().catch(() => {});
    }
    const res = await RekaAudio.setAudioRoute({ route: chosen, inCall });
    return res?.applied || chosen;
  } catch {
    return chosen;
  }
}

export async function getNativeAudioDeviceSummary(): Promise<{
  hasBluetooth: boolean;
  hasWired: boolean;
  activeRoute: string;
  devices: Array<{ route: string; label: string }>;
}> {
  if (!isNativeAudioControlAvailable()) {
    return { hasBluetooth: false, hasWired: false, activeRoute: 'speaker', devices: [] };
  }
  try {
    return await RekaAudio.getAudioDevices();
  } catch {
    return { hasBluetooth: false, hasWired: false, activeRoute: 'speaker', devices: [] };
  }
}

export async function resetNativeAudioRouting(): Promise<void> {
  if (!isNativeAudioControlAvailable()) return;
  await RekaAudio.resetAudioMode().catch(() => {});
}

export async function startNativeCallForegroundService(
  peerName: string,
  callType: 'audio' | 'video'
): Promise<void> {
  if (!isNativeAudioControlAvailable()) return;
  await RekaAudio.startCallForegroundService({ peerName, callType }).catch(() => {});
}

export async function stopNativeCallForegroundService(): Promise<void> {
  if (!isNativeAudioControlAvailable()) return;
  await RekaAudio.stopCallForegroundService().catch(() => {});
}

/**
 * Android WebView & Bluetooth mikrofonlarının sessiz kalmasını önleyen çok katmanlı
 * ses / görüntü yakalama yardımcısı.
 */
export async function acquireRobustAvStream(options: {
  audio: boolean;
  video: boolean;
  facingMode?: 'user' | 'environment';
  inCall?: boolean;
}): Promise<MediaStream> {
  const granted = await ensureNativeAvPermissions({
    audio: options.audio,
    video: options.video,
  });
  if (!granted) {
    throw new Error(
      options.video
        ? 'Kamera ve mikrofon izni verilmedi. Uygulama ayarlarından izin ver.'
        : 'Mikrofon izni verilmedi. Uygulama ayarlarından izin ver.'
    );
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Bu cihaz mikrofon/kamera akışını desteklemiyor.');
  }

  const prefs = getMediaDevicePrefs();
  if (options.audio) {
    if (options.inCall) {
      await applyNativeAudioRoute(prefs.audioRoute, true);
    } else if (prefs.audioRoute === 'bluetooth') {
      await applyNativeAudioRoute('bluetooth', false);
    } else {
      // Arama dışı kayıt (görüntülü not / mikrofon testi) öncesi eski SCO/iletişim yönlendirmesini temizle
      await resetNativeAudioRouting();
    }
  }

  const audioConstraint: MediaTrackConstraints | boolean = options.audio
    ? {
        ...(prefs.audioInputId ? { deviceId: { ideal: prefs.audioInputId } } : {}),
        echoCancellation: prefs.echoCancellation,
        noiseSuppression: prefs.noiseSuppression,
        autoGainControl: prefs.autoGainControl,
      }
    : false;

  const targetFacing = options.facingMode || prefs.preferredFacing || 'user';
  const videoConstraint: MediaTrackConstraints | boolean = options.video
    ? prefs.videoInputId && !options.facingMode
      ? { deviceId: { ideal: prefs.videoInputId }, width: { ideal: 640 }, height: { ideal: 480 } }
      : { facingMode: targetFacing, width: { ideal: 640 }, height: { ideal: 480 } }
    : false;

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: audioConstraint,
      video: videoConstraint,
    });
  } catch {
    // Bazı Android/Bluetooth sürücülerinde kısıtlı constraint reddedilebilir: yalın isteğe düş
    stream = await navigator.mediaDevices.getUserMedia({
      audio: options.audio,
      video: options.video ? { facingMode: targetFacing } : false,
    });
  }

  // Ses izinin gerçekten canlı ve etkin olduğunu doğrula
  if (options.audio) {
    const audioTracks = stream.getAudioTracks();
    const liveTrack = audioTracks.find((t) => t.readyState === 'live');
    if (!liveTrack) {
      stream.getTracks().forEach((t) => t.stop());
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: options.video,
      });
    }
    stream.getAudioTracks().forEach((t) => {
      t.enabled = true;
    });
  }

  return stream;
}
