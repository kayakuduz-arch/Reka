package app.reka.social;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorSpace;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "RekaGallery",
    permissions = {
        @Permission(
            alias = "photos",
            strings = {
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_VIDEO
            }
        ),
        @Permission(
            alias = "storage",
            strings = { Manifest.permission.READ_EXTERNAL_STORAGE }
        ),
        @Permission(
            alias = "microphone",
            strings = { Manifest.permission.RECORD_AUDIO }
        ),
        @Permission(
            alias = "camera_audio",
            strings = {
                Manifest.permission.CAMERA,
                Manifest.permission.RECORD_AUDIO
            }
        )
    }
)
public class RekaGalleryPlugin extends Plugin {

    private final ExecutorService executor = Executors.newFixedThreadPool(2);

    private boolean hasMediaReadPermission(boolean needVideo) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            boolean fullImg = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_MEDIA_IMAGES
            ) == PackageManager.PERMISSION_GRANTED;
            boolean fullVid = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_MEDIA_VIDEO
            ) == PackageManager.PERMISSION_GRANTED;
            boolean partial = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
            ) == PackageManager.PERMISSION_GRANTED;
            if (needVideo) {
                return fullVid || partial;
            }
            return fullImg || fullVid || partial;
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean imgOk = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_MEDIA_IMAGES
            ) == PackageManager.PERMISSION_GRANTED;
            boolean vidOk = ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_MEDIA_VIDEO
            ) == PackageManager.PERMISSION_GRANTED;
            return needVideo ? vidOk : (imgOk || vidOk);
        } else {
            return ContextCompat.checkSelfPermission(
                getContext(), Manifest.permission.READ_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED;
        }
    }

    private boolean hasAvPermissions(boolean needAudio, boolean needVideo) {
        boolean audioOk = !needAudio || ContextCompat.checkSelfPermission(
            getContext(), Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED;
        boolean videoOk = !needVideo || ContextCompat.checkSelfPermission(
            getContext(), Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED;
        return audioOk && videoOk;
    }

    @PluginMethod
    public void requestMediaPermissions(PluginCall call) {
        boolean needAudio = call.getBoolean("audio", true);
        boolean needVideo = call.getBoolean("video", false);
        if (hasAvPermissions(needAudio, needVideo)) {
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        String alias = needVideo ? "camera_audio" : "microphone";
        requestPermissionForAlias(alias, call, "onAvPermissionResult");
    }

    @PermissionCallback
    private void onAvPermissionResult(PluginCall call) {
        boolean needAudio = call.getBoolean("audio", true);
        boolean needVideo = call.getBoolean("video", false);
        JSObject out = new JSObject();
        out.put("granted", hasAvPermissions(needAudio, needVideo));
        call.resolve(out);
    }

    @PluginMethod
    public void getMedia(PluginCall call) {
        boolean videosOnly = call.getBoolean("videosOnly", false);
        boolean includeVideos = call.getBoolean("includeVideos", true);
        if (!hasMediaReadPermission(videosOnly || includeVideos)) {
            String alias = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? "photos" : "storage";
            requestPermissionForAlias(alias, call, "onMediaPermissionResult");
            return;
        }
        loadMediaAsync(call);
    }

    @PermissionCallback
    private void onMediaPermissionResult(PluginCall call) {
        boolean videosOnly = call.getBoolean("videosOnly", false);
        if (hasMediaReadPermission(videosOnly)) {
            loadMediaAsync(call);
        } else {
            JSObject out = new JSObject();
            out.put("permissionDenied", true);
            out.put("items", new JSArray());
            out.put("albums", new JSArray());
            out.put("hasMore", false);
            call.resolve(out);
        }
    }

    private static class MediaRecord {
        long id;
        long dateAdded;
        String mediaType;
        String mimeType;
        String bucketName;
        String displayName;
        int width;
        int height;
        long durationMs;
        Uri uri;
    }

    private void loadMediaAsync(PluginCall call) {
        final int limit = Math.min(80, Math.max(12, call.getInt("limit", 36)));
        final int offset = Math.max(0, call.getInt("offset", 0));
        final String bucketFilter = call.getString("bucketName", "");
        final boolean videosOnly = call.getBoolean("videosOnly", false);
        final boolean includeVideos = videosOnly || call.getBoolean("includeVideos", true);

        executor.execute(() -> {
            try {
                ContentResolver resolver = getContext().getContentResolver();
                List<MediaRecord> allRecords = new ArrayList<>();
                Set<String> albumSet = new LinkedHashSet<>();

                // 1) Yalnızca videolar istenmiyorsa fotoğrafları sorgula
                if (!videosOnly) {
                    queryImages(resolver, allRecords, albumSet);
                }

                // 2) Videolar isteniyorsa ekle
                if (includeVideos) {
                    queryVideos(resolver, allRecords, albumSet);
                }

                // Yeniden eskiye sırala
                Collections.sort(allRecords, (a, b) -> Long.compare(b.dateAdded, a.dateAdded));

                // Albüm filtresi uygula
                List<MediaRecord> filtered = new ArrayList<>();
                boolean hasFilter = bucketFilter != null && !bucketFilter.trim().isEmpty()
                    && !bucketFilter.equals("Yakınlardakiler");
                for (MediaRecord r : allRecords) {
                    if (!hasFilter || bucketFilter.equals(r.bucketName)) {
                        filtered.add(r);
                    }
                }

                int total = filtered.size();
                int end = Math.min(total, offset + limit);
                JSArray itemsArr = new JSArray();

                for (int i = offset; i < end; i++) {
                    MediaRecord r = filtered.get(i);
                    String thumbDataUrl = buildThumbnailDataUrl(resolver, r);
                    if (thumbDataUrl == null && !"video".equals(r.mediaType)) continue;

                    JSObject obj = new JSObject();
                    obj.put("id", String.valueOf(r.id));
                    obj.put("mediaType", r.mediaType);
                    obj.put("mimeType", r.mimeType);
                    obj.put("bucketName", r.bucketName);
                    obj.put("displayName", r.displayName);
                    obj.put("width", r.width);
                    obj.put("height", r.height);
                    obj.put("durationMs", r.durationMs);
                    obj.put("thumbnailDataUrl", thumbDataUrl != null ? thumbDataUrl : "");
                    itemsArr.put(obj);
                }

                JSArray albumsArr = new JSArray();
                albumsArr.put("Yakınlardakiler");
                for (String al : albumSet) {
                    if (al != null && !al.trim().isEmpty()) {
                        albumsArr.put(al);
                    }
                }

                JSObject res = new JSObject();
                res.put("permissionDenied", false);
                res.put("items", itemsArr);
                res.put("albums", albumsArr);
                res.put("hasMore", end < total);
                res.put("total", total);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Galeri yüklenemedi: " + ex.getMessage());
            }
        });
    }

    private void queryImages(ContentResolver resolver, List<MediaRecord> out, Set<String> albums) {
        String[] projection = new String[] {
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DATE_ADDED,
            MediaStore.Images.Media.MIME_TYPE,
            MediaStore.Images.Media.BUCKET_DISPLAY_NAME,
            MediaStore.Images.Media.DISPLAY_NAME,
            MediaStore.Images.Media.WIDTH,
            MediaStore.Images.Media.HEIGHT
        };

        try (Cursor cursor = resolver.query(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            projection,
            null,
            null,
            MediaStore.Images.Media.DATE_ADDED + " DESC"
        )) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID);
            int dateCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_ADDED);
            int mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE);
            int bucketCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.BUCKET_DISPLAY_NAME);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME);
            int wCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.WIDTH);
            int hCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.HEIGHT);

            int count = 0;
            while (cursor.moveToNext() && count < 2000) {
                long id = cursor.getLong(idCol);
                String bucket = cursor.getString(bucketCol);
                if (bucket == null || bucket.trim().isEmpty()) bucket = "Diğer";
                albums.add(bucket);

                MediaRecord r = new MediaRecord();
                r.id = id;
                r.dateAdded = cursor.getLong(dateCol);
                r.mediaType = "image";
                String mime = cursor.getString(mimeCol);
                r.mimeType = (mime != null && !mime.isEmpty()) ? mime : "image/jpeg";
                r.bucketName = bucket;
                r.displayName = cursor.getString(nameCol) != null ? cursor.getString(nameCol) : ("photo_" + id + ".jpg");
                r.width = cursor.getInt(wCol);
                r.height = cursor.getInt(hCol);
                r.durationMs = 0;
                r.uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
                out.add(r);
                count++;
            }
        } catch (Exception ignored) {
        }
    }

    private void queryVideos(ContentResolver resolver, List<MediaRecord> out, Set<String> albums) {
        String[] projection = new String[] {
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DATE_ADDED,
            MediaStore.Video.Media.MIME_TYPE,
            MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.WIDTH,
            MediaStore.Video.Media.HEIGHT,
            MediaStore.Video.Media.DURATION
        };

        try (Cursor cursor = resolver.query(
            MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
            projection,
            null,
            null,
            MediaStore.Video.Media.DATE_ADDED + " DESC"
        )) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media._ID);
            int dateCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_ADDED);
            int mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.MIME_TYPE);
            int bucketCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DISPLAY_NAME);
            int wCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.WIDTH);
            int hCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.HEIGHT);
            int durCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DURATION);

            int count = 0;
            while (cursor.moveToNext() && count < 2000) {
                long id = cursor.getLong(idCol);
                String bucket = cursor.getString(bucketCol);
                if (bucket == null || bucket.trim().isEmpty()) bucket = "Videolar";
                albums.add(bucket);

                MediaRecord r = new MediaRecord();
                r.id = id;
                r.dateAdded = cursor.getLong(dateCol);
                r.mediaType = "video";
                String mime = cursor.getString(mimeCol);
                r.mimeType = (mime != null && !mime.isEmpty()) ? mime : "video/mp4";
                r.bucketName = bucket;
                r.displayName = cursor.getString(nameCol) != null ? cursor.getString(nameCol) : ("video_" + id + ".mp4");
                r.width = cursor.getInt(wCol);
                r.height = cursor.getInt(hCol);
                r.durationMs = cursor.getLong(durCol);
                r.uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id);
                out.add(r);
                count++;
            }
        } catch (Exception ignored) {
        }
    }

    private Bitmap ensureSoftwareSrgbBitmap(Bitmap src) {
        if (src == null) return null;
        int w = src.getWidth();
        int h = src.getHeight();
        if (w <= 0 || h <= 0) return null;

        // Çift piksel boyutu (stride / YUV420 hizalama kaymasını önler)
        int safeW = w > 2 ? (w & ~1) : w;
        int safeH = h > 2 ? (h & ~1) : h;

        // HARDWARE / RGBA_F16 / Ultra-HDR Gainmap bitmaps bazı cihazlarda JPEG sıkıştırmada
        // yeşil-mor çizgili glitch üretir; beyaz zeminli temiz yazılım ARGB_8888'e aktar.
        Bitmap safeSource = src;
        boolean copied = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && src.getConfig() == Bitmap.Config.HARDWARE) {
            Bitmap soft = src.copy(Bitmap.Config.ARGB_8888, false);
            if (soft != null) {
                safeSource = soft;
                copied = true;
            }
        }

        Bitmap out = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        canvas.drawColor(Color.WHITE);
        Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
        canvas.drawBitmap(safeSource, 0f, 0f, paint);
        if (copied && !safeSource.isRecycled()) {
            safeSource.recycle();
        }
        return out;
    }

    private String buildThumbnailDataUrl(ContentResolver resolver, MediaRecord r) {
        Bitmap bmp = null;
        Bitmap safe = null;
        try {
            if ("image".equals(r.mediaType)) {
                bmp = decodeSampledBitmap(resolver, r.uri, 240);
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        bmp = resolver.loadThumbnail(r.uri, new Size(240, 240), null);
                    } catch (Exception ignored) {
                        bmp = null;
                    }
                }
                if (bmp == null) {
                    MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                    try {
                        mmr.setDataSource(getContext(), r.uri);
                        bmp = mmr.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                    } catch (Exception ignored) {
                        bmp = null;
                    } finally {
                        try {
                            mmr.release();
                        } catch (Exception ignored) {
                        }
                    }
                }
            }
            if (bmp == null) return null;
            safe = ensureSoftwareSrgbBitmap(bmp);
            if (safe == null) return null;

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            safe.compress(Bitmap.CompressFormat.JPEG, 76, baos);
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return null;
        } finally {
            if (safe != null && safe != bmp && !safe.isRecycled()) {
                safe.recycle();
            }
            if (bmp != null && !bmp.isRecycled()) {
                bmp.recycle();
            }
        }
    }

    private Bitmap decodeSampledBitmap(ContentResolver resolver, Uri uri, int maxSide) throws Exception {
        // Android 9+ (API 28+): ImageDecoder ile yazılım (CPU) sRGB çözümleme.
        // EXIF yönünü, HEIC, Ultra-HDR (Gainmap), Display-P3 ve WebP'yi tek geçişte glitchsiz çözer!
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                ImageDecoder.Source source = ImageDecoder.createSource(resolver, uri);
                Bitmap decoded = ImageDecoder.decodeBitmap(source, (decoder, info, src) -> {
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    decoder.setMemorySizePolicy(ImageDecoder.MEMORY_POLICY_DEFAULT);
                    decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
                    Size sz = info.getSize();
                    int iw = sz.getWidth();
                    int ih = sz.getHeight();
                    if (iw > 0 && ih > 0) {
                        int longest = Math.max(iw, ih);
                        int outW = iw;
                        int outH = ih;
                        if (longest > maxSide) {
                            float scale = (float) maxSide / (float) longest;
                            outW = Math.max(2, Math.round(iw * scale));
                            outH = Math.max(2, Math.round(ih * scale));
                        }
                        outW = outW > 2 ? (outW & ~1) : outW;
                        outH = outH > 2 ? (outH & ~1) : outH;
                        decoder.setTargetSize(outW, outH);
                    }
                });
                if (decoded != null) {
                    Bitmap clean = ensureSoftwareSrgbBitmap(decoded);
                    if (clean != decoded && !decoded.isRecycled()) {
                        decoded.recycle();
                    }
                    return clean;
                }
            } catch (Exception ignored) {
                // Eski BitmapFactory yoluna güvenle düş
            }
        }

        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) return null;
            BitmapFactory.decodeStream(is, null, bounds);
        }

        int sample = 1;
        int longest = Math.max(bounds.outWidth, bounds.outHeight);
        while (longest / sample > maxSide * 2) {
            sample *= 2;
        }

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            opts.inPreferredColorSpace = ColorSpace.get(ColorSpace.Named.SRGB);
        }

        Bitmap raw;
        try (InputStream is2 = resolver.openInputStream(uri)) {
            if (is2 == null) return null;
            raw = BitmapFactory.decodeStream(is2, null, opts);
        }
        if (raw == null) return null;

        Bitmap clean = ensureSoftwareSrgbBitmap(raw);
        if (clean != raw && !raw.isRecycled()) raw.recycle();
        raw = clean;
        if (raw == null) return null;

        // EXIF yönünü düzelt
        int rot = readExifRotation(resolver, uri);
        if (rot != 0) {
            Matrix m = new Matrix();
            m.postRotate(rot);
            Bitmap rotated = Bitmap.createBitmap(raw, 0, 0, raw.getWidth(), raw.getHeight(), m, true);
            if (rotated != raw) raw.recycle();
            raw = rotated;
        }

        int w = raw.getWidth();
        int h = raw.getHeight();
        if (Math.max(w, h) > maxSide) {
            float scale = (float) maxSide / (float) Math.max(w, h);
            int targetW = Math.max(2, Math.round(w * scale) & ~1);
            int targetH = Math.max(2, Math.round(h * scale) & ~1);
            Bitmap scaled = Bitmap.createScaledBitmap(raw, targetW, targetH, true);
            if (scaled != raw) raw.recycle();
            raw = scaled;
        }
        Bitmap finalClean = ensureSoftwareSrgbBitmap(raw);
        if (finalClean != raw && !raw.isRecycled()) raw.recycle();
        return finalClean;
    }

    private int readExifRotation(ContentResolver resolver, Uri uri) {
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) return 0;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                ExifInterface exif = new ExifInterface(is);
                int orientation = exif.getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                );
                if (orientation == ExifInterface.ORIENTATION_ROTATE_90) return 90;
                if (orientation == ExifInterface.ORIENTATION_ROTATE_180) return 180;
                if (orientation == ExifInterface.ORIENTATION_ROTATE_270) return 270;
            }
        } catch (Exception ignored) {
        }
        return 0;
    }

    @PluginMethod
    public void readMediaFile(PluginCall call) {
        final String idStr = call.getString("id", "");
        final String mediaType = call.getString("mediaType", "image");
        if (idStr == null || idStr.isEmpty()) {
            call.reject("Medya kimliği eksik.");
            return;
        }

        executor.execute(() -> {
            try {
                long id = Long.parseLong(idStr);
                ContentResolver resolver = getContext().getContentResolver();
                if ("video".equals(mediaType)) {
                    Uri uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id);
                    String mime = resolver.getType(uri);
                    if (mime == null || mime.isEmpty()) mime = "video/mp4";
                    String ext = "mp4";
                    if (mime.contains("webm")) ext = "webm";
                    else if (mime.contains("quicktime")) ext = "mov";
                    else if (mime.contains("3gpp")) ext = "3gp";

                    File cacheDir = new File(getContext().getCacheDir(), "reka_media_cache");
                    if (!cacheDir.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        cacheDir.mkdirs();
                    }
                    // Eski önbellek dosyalarını temizle (son 3 dosya hariç)
                    File[] oldFiles = cacheDir.listFiles();
                    if (oldFiles != null && oldFiles.length > 4) {
                        for (File f : oldFiles) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }

                    String fileName = "video_" + id + "_" + System.currentTimeMillis() + "." + ext;
                    File outFile = new File(cacheDir, fileName);
                    final long MAX_VIDEO_BYTES = 80L * 1024L * 1024L;
                    long total = 0L;

                    try (
                        InputStream is = resolver.openInputStream(uri);
                        FileOutputStream fos = new FileOutputStream(outFile)
                    ) {
                        if (is == null) {
                            call.reject("Video okunamadı.");
                            return;
                        }
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = is.read(buf)) > 0) {
                            total += n;
                            if (total > MAX_VIDEO_BYTES) {
                                //noinspection ResultOfMethodCallIgnored
                                outFile.delete();
                                call.reject("Video 80 MB sınırını aşıyor. Daha kısa bir video seçebilirsin.");
                                return;
                            }
                            fos.write(buf, 0, n);
                        }
                        fos.flush();
                    } catch (Exception copyEx) {
                        //noinspection ResultOfMethodCallIgnored
                        outFile.delete();
                        throw copyEx;
                    }

                    JSObject res = new JSObject();
                    res.put("filePath", outFile.getAbsolutePath());
                    res.put("mimeType", mime);
                    res.put("fileName", "video_" + id + "." + ext);
                    res.put("size", total);
                    call.resolve(res);
                    return;
                }

                Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
                Bitmap bmp = decodeSampledBitmap(resolver, uri, 1600);
                if (bmp == null) {
                    call.reject("Fotoğraf okunamadı.");
                    return;
                }
                int w = bmp.getWidth();
                int h = bmp.getHeight();
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 88, baos);
                bmp.recycle();

                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSObject res = new JSObject();
                res.put("dataUrl", "data:image/jpeg;base64," + b64);
                res.put("mimeType", "image/jpeg");
                res.put("fileName", "photo_" + id + ".jpg");
                res.put("width", w);
                res.put("height", h);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Dosya okunamadı: " + ex.getMessage());
            }
        });
    }

    private File getExportTempFile(String token) {
        File dir = new File(getContext().getCacheDir(), "reka_exports");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        String safe = token.replaceAll("[^a-zA-Z0-9_-]", "");
        return new File(dir, "exp_" + safe + ".tmp");
    }

    @PluginMethod
    public void beginSaveVideo(PluginCall call) {
        try {
            String token = UUID.randomUUID().toString().replace("-", "");
            File f = getExportTempFile(token);
            if (f.exists()) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
            //noinspection ResultOfMethodCallIgnored
            f.createNewFile();
            JSObject out = new JSObject();
            out.put("token", token);
            call.resolve(out);
        } catch (Exception ex) {
            call.reject("İndirme başlatılamadı: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void appendSaveVideoChunk(PluginCall call) {
        String token = call.getString("token");
        String base64Chunk = call.getString("base64Chunk");
        if (token == null || base64Chunk == null) {
            call.reject("Eksik parça verisi.");
            return;
        }
        executor.execute(() -> {
            try {
                File f = getExportTempFile(token);
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                try (FileOutputStream fos = new FileOutputStream(f, true)) {
                    fos.write(bytes);
                    fos.flush();
                }
                JSObject out = new JSObject();
                out.put("ok", true);
                call.resolve(out);
            } catch (Exception ex) {
                call.reject("Video parçası yazılamadı: " + ex.getMessage());
            }
        });
    }

    @PluginMethod
    public void finishSaveVideo(PluginCall call) {
        final String token = call.getString("token");
        final String fileName = call.getString("fileName", "reka_" + System.currentTimeMillis() + ".mp4");
        final String mimeType = call.getString("mimeType", "video/mp4");
        if (token == null) {
            call.reject("Eksik indirme oturumu.");
            return;
        }
        executor.execute(() -> {
            File tmp = getExportTempFile(token);
            if (!tmp.exists() || tmp.length() == 0) {
                call.reject("Video verisi bulunamadı.");
                return;
            }
            try {
                ContentResolver resolver = getContext().getContentResolver();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Video.Media.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Video.Media.MIME_TYPE, mimeType);
                    values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Reka");
                    values.put(MediaStore.Video.Media.IS_PENDING, 1);

                    Uri itemUri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values);
                    if (itemUri == null) {
                        call.reject("Galeriye kayıt oluşturulamadı.");
                        return;
                    }
                    try (
                        InputStream is = new FileInputStream(tmp);
                        OutputStream os = resolver.openOutputStream(itemUri)
                    ) {
                        if (os == null) {
                            call.reject("Galeri akışı açılamadı.");
                            return;
                        }
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = is.read(buf)) > 0) {
                            os.write(buf, 0, n);
                        }
                        os.flush();
                    }
                    ContentValues doneVals = new ContentValues();
                    doneVals.put(MediaStore.Video.Media.IS_PENDING, 0);
                    resolver.update(itemUri, doneVals, null, null);
                } else {
                    File moviesDir = new File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
                        "Reka"
                    );
                    if (!moviesDir.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        moviesDir.mkdirs();
                    }
                    File dest = new File(moviesDir, fileName);
                    try (
                        InputStream is = new FileInputStream(tmp);
                        FileOutputStream os = new FileOutputStream(dest)
                    ) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = is.read(buf)) > 0) {
                            os.write(buf, 0, n);
                        }
                        os.flush();
                    }
                    MediaScannerConnection.scanFile(
                        getContext(),
                        new String[]{dest.getAbsolutePath()},
                        new String[]{mimeType},
                        null
                    );
                }
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();

                JSObject out = new JSObject();
                out.put("saved", true);
                out.put("displayName", fileName);
                call.resolve(out);
            } catch (Exception ex) {
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
                call.reject("Video cihaza kaydedilemedi: " + ex.getMessage());
            }
        });
    }
}
