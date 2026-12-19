package app.reka.social;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private static volatile boolean activeCallRunning = false;

    public static void setActiveCallRunning(boolean running) {
        activeCallRunning = running;
    }

    private void keepWebViewAliveIfInCall() {
        if (!activeCallRunning) return;
        try {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.onResume();
                webView.resumeTimers();
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(RekaGalleryPlugin.class);
        registerPlugin(RekaScreenSharePlugin.class);
        registerPlugin(RekaAudioPlugin.class);
        registerPlugin(RekaOrientationPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Android WebView: boş <video> etiketlerinde dev gri ▶ ikonunu kaldır
        // ve mikrofon/kamera izinleri verildiğinde getUserMedia çağrılarını anında onayla.
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            // Reka kendi karanlık temasını CSS ile yönetir; Android OEM Force Dark /
            // Algorithmic Darkening beyaz tavla taşlarını ve oyun içi SVG renklerini karartmasın!
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                webView.setForceDarkAllowed(false);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                webView.getSettings().setAlgorithmicDarkeningAllowed(false);
            }
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public Bitmap getDefaultVideoPoster() {
                    return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                }

                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    if (request == null) return;
                    String[] requested = request.getResources();
                    List<String> granted = new ArrayList<>();
                    boolean needsPrompt = false;

                    for (String res : requested) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            if (ContextCompat.checkSelfPermission(
                                MainActivity.this, Manifest.permission.RECORD_AUDIO
                            ) == PackageManager.PERMISSION_GRANTED) {
                                granted.add(res);
                            } else {
                                needsPrompt = true;
                            }
                        } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            if (ContextCompat.checkSelfPermission(
                                MainActivity.this, Manifest.permission.CAMERA
                            ) == PackageManager.PERMISSION_GRANTED) {
                                granted.add(res);
                            } else {
                                needsPrompt = true;
                            }
                        }
                    }

                    if (!needsPrompt && !granted.isEmpty()) {
                        runOnUiThread(() -> request.grant(granted.toArray(new String[0])));
                    } else {
                        super.onPermissionRequest(request);
                    }
                }
            });
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // Aktif arama varken uygulama arka plana alındığında WebView/WebRTC ses akışını duraklatma!
        keepWebViewAliveIfInCall();
    }

    @Override
    public void onStop() {
        super.onStop();
        keepWebViewAliveIfInCall();
    }

    @Override
    public void onDestroy() {
        if (activeCallRunning) {
            activeCallRunning = false;
            try {
                stopService(new Intent(this, RekaCallService.class));
            } catch (Exception ignored) {
            }
        }
        super.onDestroy();
    }
}
