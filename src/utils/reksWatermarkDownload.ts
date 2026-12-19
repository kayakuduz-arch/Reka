import { isNativeGalleryAvailable, saveVideoBlobToNativeGallery } from './nativeGallery';

function loadWatermarkLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/reka-logo.png';
  });
}

function pickSupportedVideoRecorderMime(): { mimeType?: string; cleanMime: string; ext: string } {
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', clean: 'video/mp4', ext: 'mp4' },
      { mime: 'video/mp4', clean: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', clean: 'video/webm', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', clean: 'video/webm', ext: 'webm' },
      { mime: 'video/webm', clean: 'video/webm', ext: 'webm' },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { mimeType: c.mime, cleanMime: c.clean, ext: c.ext };
      }
    }
  }
  return { mimeType: undefined, cleanMime: 'video/webm', ext: 'webm' };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Videonun sağ üst köşesine Reka uygulama logosunu filigran olarak basar (sesi korur).
 */
async function renderWatermarkedVideoBlob(
  sourceBlob: Blob,
  logoImg: HTMLImageElement | null,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; mimeType: string; ext: string } | null> {
  if (typeof MediaRecorder === 'undefined') return null;

  const objectUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.playsInline = true;
  video.preload = 'auto';
  // Sesin AudioContext / captureStream ile alınabilmesi için muted=false; çıkış hoparlöre verilmeyecek
  video.muted = false;
  video.volume = 1;

  let audioCtx: AudioContext | null = null;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('video_meta_timeout')), 9000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('video_meta_error'));
      };
    });

    const vw = video.videoWidth || 720;
    const vh = video.videoHeight || 1280;
    const maxLongSide = 960;
    const scale = Math.min(1, maxLongSide / Math.max(vw, vh));
    const cw = Math.max(2, Math.round((vw * scale) / 2) * 2);
    const ch = Math.max(2, Math.round((vh * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      return null;
    }

    const canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Orijinal video sesini kaydet (hoparlörden ikinci kez yankı yapmadan)
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const srcNode = audioCtx.createMediaElementSource(video);
        const destNode = audioCtx.createMediaStreamDestination();
        srcNode.connect(destNode);
        // Hoparlöre bağlamıyoruz; böylece kullanıcı arka planda çift ses duymaz ama kayıt sesi tam yakalar
        destNode.stream.getAudioTracks().forEach((t) => tracks.push(t));
      } else {
        const cap = (video as unknown as { captureStream?: () => MediaStream }).captureStream?.();
        if (cap) {
          cap.getAudioTracks().forEach((t) => tracks.push(t));
        }
      }
    } catch {
      // Ses yakalanamazsa yalnızca görüntüyü filigranla kaydetmeye devam et
    }

    const combinedStream = new MediaStream(tracks);
    const recFormat = pickSupportedVideoRecorderMime();
    const recorder = new MediaRecorder(
      combinedStream,
      recFormat.mimeType
        ? { mimeType: recFormat.mimeType, videoBitsPerSecond: 3_200_000 }
        : { videoBitsPerSecond: 3_200_000 }
    );

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const margin = Math.max(14, Math.round(cw * 0.036));
    const iconSize = Math.max(38, Math.round(cw * 0.115));
    const badgeW = iconSize + Math.round(iconSize * 1.15);
    const badgeH = iconSize + 10;
    const badgeX = cw - badgeW - margin;
    const badgeY = margin;

    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, cw, ch);

      // Sağ üst köşe Reka uygulama logosu filigranı
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;

      drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, Math.round(badgeH * 0.28));
      ctx.fillStyle = 'rgba(15, 22, 28, 0.44)';
      ctx.fill();
      ctx.restore();

      // Uygulama ikonu (yuvarlatılmış kare içinde)
      const ix = badgeX + 6;
      const iy = badgeY + 5;
      const ir = Math.round(iconSize * 0.24);
      ctx.save();
      ctx.globalAlpha = 0.94;
      drawRoundedRectPath(ctx, ix, iy, iconSize, iconSize, ir);
      ctx.clip();
      if (logoImg) {
        ctx.drawImage(logoImg, ix, iy, iconSize, iconSize);
      } else {
        ctx.fillStyle = '#5F6D78';
        ctx.fillRect(ix, iy, iconSize, iconSize);
      }
      ctx.restore();

      // Logo yanında şık "Reka" filigran yazısı
      ctx.save();
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = '#F4F8FA';
      ctx.font = `700 ${Math.max(15, Math.round(iconSize * 0.42))}px system-ui, -apple-system, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 6;
      ctx.fillText('Reka', ix + iconSize + 7, badgeY + badgeH / 2 + 1);
      ctx.restore();
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const out = new Blob(chunks, { type: recFormat.cleanMime });
        if (out.size > 0) resolve(out);
        else reject(new Error('empty_watermark_recording'));
      };
      recorder.onerror = () => reject(new Error('watermark_recorder_error'));
    });

    const totalDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? Math.min(video.duration, 90) : 15;

    let rafId = 0;
    const renderLoop = () => {
      if (video.ended || video.paused) return;
      drawFrame();
      const pct = Math.min(92, Math.round((video.currentTime / totalDuration) * 84) + 8);
      onProgress?.(pct);
      rafId = requestAnimationFrame(renderLoop);
    };

    recorder.start(250);
    video.currentTime = 0;
    await video.play();
    drawFrame();
    rafId = requestAnimationFrame(renderLoop);

    await new Promise<void>((resolve) => {
      const hardCap = setTimeout(() => {
        video.pause();
        resolve();
      }, Math.ceil((totalDuration + 2) * 1000));

      video.onended = () => {
        clearTimeout(hardCap);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(hardCap);
        resolve();
      };
    });

    cancelAnimationFrame(rafId);
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const watermarkedBlob = await donePromise;
    return {
      blob: watermarkedBlob,
      mimeType: recFormat.cleanMime,
      ext: recFormat.ext,
    };
  } catch {
    return null;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
  }
}

/**
 * İzlenen Reks videosunu sağ üst köşesine Reka uygulama logosunu filigran olarak ekleyip
 * cihaza (Android'de Galeri > Movies/Reka, web'de İndirilenler) indirir.
 */
export async function downloadReksWithWatermark(params: {
  videoUrl: string;
  authorUsername?: string;
  postId: string;
  onProgress?: (pct: number) => void;
}): Promise<{ savedToGallery: boolean; watermarked: boolean; fileName: string }> {
  params.onProgress?.(4);
  const resp = await fetch(params.videoUrl);
  if (!resp.ok) {
    throw new Error('Reks videosu indirilemedi.');
  }
  const sourceBlob = await resp.blob();
  if (!sourceBlob || sourceBlob.size === 0) {
    throw new Error('Video dosyası boş.');
  }

  params.onProgress?.(8);
  const logoImg = await loadWatermarkLogo();
  const watermarkedResult = await renderWatermarkedVideoBlob(
    sourceBlob,
    logoImg,
    params.onProgress
  );

  const finalBlob = watermarkedResult ? watermarkedResult.blob : sourceBlob;
  const finalMime = watermarkedResult
    ? watermarkedResult.mimeType
    : sourceBlob.type || 'video/mp4';
  const finalExt = watermarkedResult
    ? watermarkedResult.ext
    : finalMime.includes('webm')
      ? 'webm'
      : 'mp4';

  const safeUser = (params.authorUsername || 'reka').replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName = `reka_${safeUser}_${params.postId.slice(0, 6)}_${Date.now()}.${finalExt}`;

  params.onProgress?.(95);

  if (isNativeGalleryAvailable()) {
    await saveVideoBlobToNativeGallery(finalBlob, fileName, finalMime);
    params.onProgress?.(100);
    return {
      savedToGallery: true,
      watermarked: Boolean(watermarkedResult),
      fileName,
    };
  }

  // Web tarayıcı indirmesi
  const dlUrl = URL.createObjectURL(finalBlob);
  const a = document.createElement('a');
  a.href = dlUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);

  params.onProgress?.(100);
  return {
    savedToGallery: false,
    watermarked: Boolean(watermarkedResult),
    fileName,
  };
}
