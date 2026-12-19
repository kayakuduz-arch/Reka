package app.reka.social;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Base64;
import android.util.DisplayMetrics;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

@CapacitorPlugin(name = "RekaScreenShare")
public class RekaScreenSharePlugin extends Plugin {
    private MediaProjection mediaProjection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private long lastFrameTs = 0L;
    private int capWidth = 480;
    private int capHeight = 854;

    @PluginMethod
    public void startScreenShare(PluginCall call) {
        stopInternal();
        MediaProjectionManager mgr = (MediaProjectionManager)
            getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mgr == null) {
            call.reject("Bu cihaz ekran paylaşımını desteklemiyor.");
            return;
        }
        Intent intent = mgr.createScreenCaptureIntent();
        startActivityForResult(call, intent, "onScreenCapturePermissionResult");
    }

    @ActivityCallback
    private void onScreenCapturePermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Ekran paylaşımı izni verilmedi.");
            return;
        }

        try {
            Intent svcIntent = new Intent(getContext(), RekaScreenCaptureService.class);
            ContextCompat.startForegroundService(getContext(), svcIntent);

            MediaProjectionManager mgr = (MediaProjectionManager)
                getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mgr == null) {
                call.reject("Ekran yakalama servisi başlatılamadı.");
                return;
            }

            DisplayMetrics dm = getContext().getResources().getDisplayMetrics();
            int density = Math.max(120, dm.densityDpi);
            float aspect = dm.widthPixels > 0 && dm.heightPixels > 0
                ? (float) dm.heightPixels / (float) dm.widthPixels
                : 1.77f;
            capWidth = 480;
            capHeight = Math.min(960, Math.max(360, Math.round(capWidth * aspect)));
            // Çift sayıya hizala
            capHeight = (capHeight / 2) * 2;

            captureThread = new HandlerThread("RekaScreenCapture");
            captureThread.start();
            captureHandler = new Handler(captureThread.getLooper());

            // Android 14+ foreground service'in başlaması için kısa gecikmeyle projection al
            final int resCode = result.getResultCode();
            final Intent resData = result.getData();
            captureHandler.postDelayed(() -> {
                try {
                    mediaProjection = mgr.getMediaProjection(resCode, resData);
                    if (mediaProjection == null) {
                        call.reject("Ekran paylaşımı oturumu açılamadı.");
                        stopInternal();
                        return;
                    }

                    mediaProjection.registerCallback(new MediaProjection.Callback() {
                        @Override
                        public void onStop() {
                            stopInternal();
                            notifyListeners("screenShareStopped", new JSObject());
                        }
                    }, captureHandler);

                    imageReader = ImageReader.newInstance(
                        capWidth, capHeight, PixelFormat.RGBA_8888, 2
                    );
                    imageReader.setOnImageAvailableListener(reader -> {
                        Image img = null;
                        try {
                            img = reader.acquireLatestImage();
                            if (img == null) return;
                            long now = System.currentTimeMillis();
                            if (now - lastFrameTs < 130L) {
                                return;
                            }
                            lastFrameTs = now;

                            Image.Plane[] planes = img.getPlanes();
                            ByteBuffer buffer = planes[0].getBuffer();
                            int pixelStride = planes[0].getPixelStride();
                            int rowStride = planes[0].getRowStride();
                            int rowPadding = rowStride - pixelStride * capWidth;

                            Bitmap raw = Bitmap.createBitmap(
                                capWidth + rowPadding / pixelStride,
                                capHeight,
                                Bitmap.Config.ARGB_8888
                            );
                            raw.copyPixelsFromBuffer(buffer);
                            Bitmap cropped = Bitmap.createBitmap(raw, 0, 0, capWidth, capHeight);
                            if (cropped != raw) raw.recycle();

                            ByteArrayOutputStream baos = new ByteArrayOutputStream();
                            cropped.compress(Bitmap.CompressFormat.JPEG, 55, baos);
                            cropped.recycle();

                            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                            JSObject frame = new JSObject();
                            frame.put("dataUrl", "data:image/jpeg;base64," + b64);
                            frame.put("width", capWidth);
                            frame.put("height", capHeight);
                            notifyListeners("screenFrame", frame);
                        } catch (Exception ignored) {
                        } finally {
                            if (img != null) img.close();
                        }
                    }, captureHandler);

                    virtualDisplay = mediaProjection.createVirtualDisplay(
                        "RekaScreenShareDisplay",
                        capWidth,
                        capHeight,
                        density,
                        DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                        imageReader.getSurface(),
                        null,
                        captureHandler
                    );

                    JSObject out = new JSObject();
                    out.put("started", true);
                    out.put("width", capWidth);
                    out.put("height", capHeight);
                    call.resolve(out);
                } catch (Exception ex) {
                    stopInternal();
                    call.reject("Ekran paylaşımı başlatılamadı: " + ex.getMessage());
                }
            }, 180);
        } catch (Exception ex) {
            stopInternal();
            call.reject("Ekran paylaşımı hatası: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void stopScreenShare(PluginCall call) {
        stopInternal();
        JSObject out = new JSObject();
        out.put("stopped", true);
        call.resolve(out);
    }

    private void stopInternal() {
        try {
            if (virtualDisplay != null) {
                virtualDisplay.release();
                virtualDisplay = null;
            }
        } catch (Exception ignored) {}
        try {
            if (imageReader != null) {
                imageReader.close();
                imageReader = null;
            }
        } catch (Exception ignored) {}
        try {
            if (mediaProjection != null) {
                mediaProjection.stop();
                mediaProjection = null;
            }
        } catch (Exception ignored) {}
        try {
            if (captureThread != null) {
                captureThread.quitSafely();
                captureThread = null;
                captureHandler = null;
            }
        } catch (Exception ignored) {}
        try {
            if (getContext() != null) {
                getContext().stopService(new Intent(getContext(), RekaScreenCaptureService.class));
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void handleOnDestroy() {
        stopInternal();
        super.handleOnDestroy();
    }
}
