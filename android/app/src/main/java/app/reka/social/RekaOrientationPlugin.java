package app.reka.social;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.os.Handler;
import android.os.Looper;
import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 3D Bilardo gibi yatay oyun ekranlarında Android ekran yönünü
 * otomatik yataya (SENSOR_LANDSCAPE + tam ekran) geçirir; oyundan çıkınca
 * uygulamayı tekrar normal dikey kullanıma döndürür.
 */
@CapacitorPlugin(name = "RekaOrientation")
public class RekaOrientationPlugin extends Plugin {

    @PluginMethod
    public void setOrientation(PluginCall call) {
        final String mode = call.getString("mode", "auto");
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                Window window = activity.getWindow();
                WindowInsetsControllerCompat controller = window != null
                    ? WindowCompat.getInsetsController(window, window.getDecorView())
                    : null;

                if ("landscape".equals(mode)) {
                    activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                    if (controller != null) {
                        controller.setSystemBarsBehavior(
                            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                        );
                        controller.hide(WindowInsetsCompat.Type.systemBars());
                    }
                } else if ("landscape_free".equals(mode)) {
                    // En başta yatay aç, ardından kullanıcının hem dikey hem yatay çevirebilmesine izin ver
                    activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                    if (controller != null) {
                        controller.setSystemBarsBehavior(
                            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                        );
                        controller.hide(WindowInsetsCompat.Type.systemBars());
                    }
                    new Handler(Looper.getMainLooper()).postDelayed(() -> {
                        try {
                            if (!activity.isFinishing() && !activity.isDestroyed()) {
                                activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                            }
                        } catch (Exception ignored) {
                        }
                    }, 750);
                } else if ("portrait".equals(mode)) {
                    activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                    if (controller != null) {
                        controller.show(WindowInsetsCompat.Type.systemBars());
                    }
                } else {
                    // Önce dikey konuma döndür, ardından sistemin serbest yönüne bırak
                    activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                    if (controller != null) {
                        controller.show(WindowInsetsCompat.Type.systemBars());
                    }
                    new Handler(Looper.getMainLooper()).postDelayed(() -> {
                        try {
                            if (!activity.isFinishing() && !activity.isDestroyed()) {
                                activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                            }
                        } catch (Exception ignored) {
                        }
                    }, 350);
                }
            } catch (Exception ignored) {
            }
            call.resolve();
        });
    }
}
