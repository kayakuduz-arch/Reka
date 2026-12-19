import { supabase } from '../services/supabaseClient';
import type { NoteMusicTrack } from '../types/messaging';

export interface RichCommentAttachment {
  gifUrl?: string;
  photoUrl?: string;
  sticker?: {
    emoji: string;
    label: string;
    bg: string;
  };
  music?: {
    id: string;
    title: string;
    artist: string;
    coverUrl?: string;
    previewUrl?: string | null;
  };
  voice?: {
    url: string;
    durationMs: number;
    waveform?: number[];
    effectLabel?: string;
  };
}

export interface DecodedRichComment {
  text: string;
  attachment: RichCommentAttachment | null;
}

const RICH_MARKER_TAG = '[[reka-cm:';

export function encodeRichCommentBody(
  text: string,
  attachment: RichCommentAttachment | null
): string {
  const cleanText = text.trim();
  if (!attachment) return cleanText;
  const hasAny = Boolean(
    attachment.gifUrl ||
      attachment.photoUrl ||
      attachment.sticker ||
      attachment.music ||
      attachment.voice?.url
  );
  if (!hasAny) return cleanText;

  try {
    const json = JSON.stringify(attachment);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin);
    return cleanText
      ? `${cleanText}\n${RICH_MARKER_TAG}${b64}]]`
      : `${RICH_MARKER_TAG}${b64}]]`;
  } catch {
    return cleanText;
  }
}

export function decodeRichCommentBody(rawBody: string): DecodedRichComment {
  const source = rawBody || '';
  const idx = source.indexOf(RICH_MARKER_TAG);
  if (idx < 0) {
    return { text: source, attachment: null };
  }
  const text = source.slice(0, idx).trim();
  const rest = source.slice(idx + RICH_MARKER_TAG.length);
  const end = rest.indexOf(']]');
  if (end < 0) {
    return { text: source, attachment: null };
  }
  try {
    const b64 = rest.slice(0, end).replace(/\s+/g, '');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as RichCommentAttachment;
    return { text, attachment: parsed };
  } catch {
    return { text, attachment: null };
  }
}

export function toCommentMusicAttachment(track: NoteMusicTrack): NonNullable<RichCommentAttachment['music']> {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    coverUrl: track.coverUrl,
    previewUrl: track.previewUrl || null,
  };
}

export async function uploadPublicCommentPhoto(
  userId: string,
  blobOrFile: Blob | File
): Promise<string> {
  // Temiz sRGB beyaz zeminli JPEG üret (glitch önleyici)
  const previewUrl = URL.createObjectURL(blobOrFile);
  let uploadBlob: Blob = blobOrFile;
  try {
    uploadBlob = await new Promise<Blob>((resolve) => {
      const img = new Image();
      img.onload = async () => {
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
        const iw = img.naturalWidth || 800;
        const ih = img.naturalHeight || 800;
        const scale = Math.min(1, 1200 / Math.max(iw, ih));
        const rawW = Math.max(2, Math.round(iw * scale));
        const rawH = Math.max(2, Math.round(ih * scale));
        const canvas = document.createElement('canvas');
        canvas.width = rawW > 2 ? rawW - (rawW % 2) : rawW;
        canvas.height = rawH > 2 ? rawH - (rawH % 2) : rawH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(blobOrFile);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((b) => resolve(b || blobOrFile), 'image/jpeg', 0.86);
      };
      img.onerror = () => resolve(blobOrFile);
      img.src = previewUrl;
    });
  } finally {
    URL.revokeObjectURL(previewUrl);
  }

  const ab = await uploadBlob.arrayBuffer();
  const safeBlob = new Blob([ab], { type: 'image/jpeg' });
  const path = `${userId}/comment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
  const { error } = await supabase.storage.from('post-media').upload(path, safeBlob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) {
    throw new Error('Yorum fotoğrafı yüklenemedi.');
  }
  const { data } = supabase.storage.from('post-media').getPublicUrl(path);
  return data.publicUrl;
}
