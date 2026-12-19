import { Capacitor, registerPlugin } from '@capacitor/core';
import { dataUrlToBlob } from './nativeMediaPicker';

export interface DeviceGalleryItem {
  id: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  bucketName: string;
  displayName: string;
  width: number;
  height: number;
  durationMs: number;
  thumbnailDataUrl: string;
}

interface GetMediaResponse {
  permissionDenied?: boolean;
  items: DeviceGalleryItem[];
  albums: string[];
  hasMore: boolean;
  total?: number;
}

interface ReadMediaResponse {
  dataUrl?: string;
  filePath?: string;
  mimeType: string;
  fileName: string;
  size?: number;
  width?: number;
  height?: number;
}

interface RekaGalleryPluginInterface {
  getMedia(options: {
    limit?: number;
    offset?: number;
    bucketName?: string;
    includeVideos?: boolean;
    videosOnly?: boolean;
  }): Promise<GetMediaResponse>;
  readMediaFile(options: { id: string; mediaType: 'image' | 'video' }): Promise<ReadMediaResponse>;
  requestMediaPermissions(options: {
    audio?: boolean;
    video?: boolean;
  }): Promise<{ granted: boolean }>;
  beginSaveVideo(): Promise<{ token: string }>;
  appendSaveVideoChunk(options: { token: string; base64Chunk: string }): Promise<{ ok: boolean }>;
  finishSaveVideo(options: {
    token: string;
    fileName: string;
    mimeType: string;
  }): Promise<{ saved: boolean; displayName: string }>;
}

const RekaGallery = registerPlugin<RekaGalleryPluginInterface>('RekaGallery');

export function isNativeGalleryAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function ensureNativeAvPermissions(options: {
  audio?: boolean;
  video?: boolean;
}): Promise<boolean> {
  if (!isNativeGalleryAvailable()) return true;
  try {
    const res = await RekaGallery.requestMediaPermissions({
      audio: options.audio ?? true,
      video: options.video ?? false,
    });
    return Boolean(res?.granted);
  } catch {
    return true;
  }
}

export async function fetchDeviceGalleryMedia(options: {
  limit?: number;
  offset?: number;
  bucketName?: string;
  includeVideos?: boolean;
  videosOnly?: boolean;
}): Promise<GetMediaResponse> {
  if (!isNativeGalleryAvailable()) {
    return { items: [], albums: ['Yakınlardakiler'], hasMore: false };
  }
  return RekaGallery.getMedia(options);
}

export async function loadDeviceGalleryFile(item: {
  id: string;
  mediaType: 'image' | 'video';
}): Promise<{
  file: File;
  blob: Blob;
  previewUrl: string;
  width: number | null;
  height: number | null;
}> {
  const res = await RekaGallery.readMediaFile(item);
  const fallbackMime = item.mediaType === 'video' ? 'video/mp4' : 'image/jpeg';
  const fallbackExt = item.mediaType === 'video' ? 'mp4' : 'jpg';
  const mimeType = res.mimeType || fallbackMime;

  if (res.filePath) {
    const webUrl = Capacitor.convertFileSrc(res.filePath);
    const response = await fetch(webUrl);
    if (!response.ok) {
      throw new Error('Seçilen video dosyası okunamadı.');
    }
    const rawBlob = await response.blob();
    const typedBlob =
      rawBlob.type && rawBlob.type !== 'application/octet-stream'
        ? rawBlob
        : new Blob([rawBlob], { type: mimeType });
    const file = new File([typedBlob], res.fileName || `media_${item.id}.${fallbackExt}`, {
      type: mimeType,
    });
    return {
      file,
      blob: typedBlob,
      previewUrl: URL.createObjectURL(typedBlob),
      width: res.width ?? null,
      height: res.height ?? null,
    };
  }

  if (!res.dataUrl) {
    throw new Error('Medya içeriği okunamadı.');
  }

  const blob = dataUrlToBlob(res.dataUrl, mimeType);
  const file = new File([blob], res.fileName || `media_${item.id}.${fallbackExt}`, {
    type: mimeType || blob.type || fallbackMime,
  });
  return {
    file,
    blob,
    previewUrl: URL.createObjectURL(blob),
    width: res.width ?? null,
    height: res.height ?? null,
  };
}


function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Android cihazda videoyu parça parça (512 KB) önbelleğe yazıp doğrudan Galeri (Movies/Reka) klasörüne kaydeder.
 */
export async function saveVideoBlobToNativeGallery(
  blob: Blob,
  fileName: string,
  mimeType: string
): Promise<{ saved: boolean; displayName: string }> {
  const { token } = await RekaGallery.beginSaveVideo();
  const buf = new Uint8Array(await blob.arrayBuffer());
  const CHUNK_SIZE = 512 * 1024;

  for (let offset = 0; offset < buf.length; offset += CHUNK_SIZE) {
    const chunk = buf.subarray(offset, Math.min(offset + CHUNK_SIZE, buf.length));
    await RekaGallery.appendSaveVideoChunk({
      token,
      base64Chunk: uint8ToBase64(chunk),
    });
  }

  return RekaGallery.finishSaveVideo({
    token,
    fileName,
    mimeType,
  });
}
