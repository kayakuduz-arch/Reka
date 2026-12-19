import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface RekaScreenSharePluginInterface {
  startScreenShare(): Promise<{ started: boolean; width: number; height: number }>;
  stopScreenShare(): Promise<{ stopped: boolean }>;
  addListener(
    eventName: 'screenFrame',
    listenerFunc: (data: { dataUrl: string; width: number; height: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'screenShareStopped',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
}

const RekaScreenShare = registerPlugin<RekaScreenSharePluginInterface>('RekaScreenShare');

export interface ActiveScreenShareHandle {
  stream: MediaStream;
  stop: () => Promise<void>;
}

/**
 * Hem Android APK (native MediaProjection -> Canvas captureStream) hem de Web tarayıcılar
 * (getDisplayMedia) için ortak ekran paylaşımı video akışı üretir.
 */
export async function startUnifiedScreenShare(
  onEnded?: () => void
): Promise<ActiveScreenShareHandle> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    const res = await RekaScreenShare.startScreenShare();
    const canvas = document.createElement('canvas');
    canvas.width = res.width || 480;
    canvas.height = res.height || 854;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#1f2e38';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    let stopped = false;
    const frameImg = new Image();
    let busyDrawing = false;

    const frameListener = await RekaScreenShare.addListener('screenFrame', (frame) => {
      if (stopped || busyDrawing || !ctx) return;
      busyDrawing = true;
      frameImg.onload = () => {
        if (!stopped) {
          ctx.drawImage(frameImg, 0, 0, canvas.width, canvas.height);
        }
        busyDrawing = false;
      };
      frameImg.onerror = () => {
        busyDrawing = false;
      };
      frameImg.src = frame.dataUrl;
    });

    const stopListener = await RekaScreenShare.addListener('screenShareStopped', () => {
      if (!stopped) {
        stopped = true;
        onEnded?.();
      }
    });

    const stream = canvas.captureStream(10);

    return {
      stream,
      stop: async () => {
        if (stopped) return;
        stopped = true;
        await frameListener.remove().catch(() => {});
        await stopListener.remove().catch(() => {});
        stream.getTracks().forEach((t) => t.stop());
        await RekaScreenShare.stopScreenShare().catch(() => {});
      },
    };
  }

  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Bu tarayıcı/cihaz ekran paylaşımını desteklemiyor.');
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });

  const track = stream.getVideoTracks()[0];
  if (track) {
    track.onended = () => {
      onEnded?.();
    };
  }

  return {
    stream,
    stop: async () => {
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}
