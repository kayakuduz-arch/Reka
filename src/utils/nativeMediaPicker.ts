import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export interface PickedImageResult {
  blob: Blob;
  previewUrl: string;
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'image/jpeg'): Blob {
  const parts = dataUrl.split(',');
  if (parts.length < 2) {
    throw new Error('Görsel verisi okunamadı.');
  }
  const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function isUserCancelledError(err: unknown): boolean {
  const msg = String((err as { message?: string } | null)?.message || '').toLowerCase();
  return (
    msg.includes('cancel') ||
    msg.includes('iptal') ||
    msg.includes('no image picked') ||
    msg.includes('user denied') === false && msg.includes('abort')
  );
}

async function ensureCameraOrPhotoPermission(
  kind: 'camera' | 'photos'
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const status = await Camera.checkPermissions();
    const current = kind === 'camera' ? status.camera : status.photos;
    if (current === 'granted' || current === 'limited') {
      return;
    }

    const requested = await Camera.requestPermissions({
      permissions: [kind],
    });
    const after = kind === 'camera' ? requested.camera : requested.photos;
    if (after !== 'granted' && after !== 'limited') {
      throw new Error(
        kind === 'camera'
          ? 'Kamera izni reddedildi. Telefon Ayarları > Uygulamalar > Reka > İzinler bölümünden Kamera iznini açabilirsin.'
          : 'Galeri/Fotoğraf izni reddedildi. Telefon Ayarları > Uygulamalar > Reka > İzinler bölümünden Fotoğraflar iznini açabilirsin.'
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('izni reddedildi')) {
      throw err;
    }
    // Android Photo Picker (API 33+) izin istemeden doğrudan açılabilir; devam et
  }
}

/**
 * Yerel Android/iOS cihazlarda güvenilir tek fotoğraf seçimi veya kamera çekimi.
 * Kullanıcı iptal ederse null döndürür.
 */
export async function pickSingleImageNative(
  source: 'photos' | 'camera'
): Promise<PickedImageResult | null> {
  await ensureCameraOrPhotoPermission(source);

  try {
    const photo = await Camera.getPhoto({
      source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      resultType: CameraResultType.DataUrl,
      quality: 88,
      width: 1600,
      correctOrientation: true,
      promptLabelHeader: 'Fotoğraf Seç',
      promptLabelPhoto: 'Galeriden Seç',
      promptLabelPicture: 'Kamera ile Çek',
      promptLabelCancel: 'Vazgeç',
    });

    if (!photo.dataUrl) {
      return null;
    }

    const blob = dataUrlToBlob(photo.dataUrl, 'image/jpeg');
    const previewUrl = URL.createObjectURL(blob);
    return { blob, previewUrl };
  } catch (err) {
    if (isUserCancelledError(err)) {
      return null;
    }
    const msg = String((err as { message?: string } | null)?.message || '');
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
      throw new Error(
        source === 'camera'
          ? 'Kamera izni verilmedi. Lütfen uygulama ayarlarından Kamera iznini etkinleştir.'
          : 'Fotoğraf erişim izni verilmedi. Lütfen uygulama ayarlarından Galeri iznini etkinleştir.'
      );
    }
    throw new Error('Fotoğraf alınamadı. Lütfen tekrar dene.');
  }
}

/**
 * Yerel Android/iOS cihazlarda çoklu fotoğraf seçimi (gönderi oluşturma için).
 */
export async function pickMultipleImagesNative(
  limit: number
): Promise<PickedImageResult[]> {
  await ensureCameraOrPhotoPermission('photos');

  try {
    const result = await Camera.pickImages({
      quality: 88,
      width: 1600,
      limit: Math.max(1, limit),
      correctOrientation: true,
    });

    const items: PickedImageResult[] = [];
    for (const photo of result.photos || []) {
      if (!photo.webPath) continue;
      const response = await fetch(photo.webPath);
      const rawBlob = await response.blob();
      const normalizedBlob = rawBlob.type
        ? rawBlob
        : new Blob([rawBlob], { type: 'image/jpeg' });
      items.push({
        blob: normalizedBlob,
        previewUrl: URL.createObjectURL(normalizedBlob),
      });
    }
    return items;
  } catch (err) {
    if (isUserCancelledError(err)) {
      return [];
    }
    // Bazı cihazlarda çoklu seçici desteklenmezse tekli seçiciye güvenle düş
    const single = await pickSingleImageNative('photos');
    return single ? [single] : [];
  }
}
