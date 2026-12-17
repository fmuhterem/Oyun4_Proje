package com.drakoblock.game;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private int testSlotCounter = 0;

    private class NotifyBridge {
        @JavascriptInterface
        public void sendTestNow() {
            final int slot = (testSlotCounter++) % 3;
            runOnUiThread(() -> DailyNotifyReceiver.showRichNotification(MainActivity.this, slot));
        }

        @JavascriptInterface
        public boolean hasPermission() {
            if (Build.VERSION.SDK_INT < 33) return true;
            return ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestPermission() {
            if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[]{ Manifest.permission.POST_NOTIFICATIONS }, 1002));
            }
        }
    }

    private class AudioBridge {
        @JavascriptInterface
        public boolean isSilentMode() {
            try {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    // Only mute when explicitly SILENT and media stream is 0; vibrate ringer should NEVER silence game audio!
                    return am.getStreamVolume(AudioManager.STREAM_MUSIC) == 0;
                }
            } catch (Exception ignored) {}
            return false;
        }
    }

    private class AdMobBuildBridge {
        @JavascriptInterface
        public boolean isTestMode() {
            return BuildConfig.ADMOB_TEST_MODE;
        }

        @JavascriptInterface
        public String getAppId() {
            return BuildConfig.ADMOB_APP_ID;
        }

        @JavascriptInterface
        public String getInterstitialId() {
            return BuildConfig.ADMOB_INTERSTITIAL_ID;
        }

        @JavascriptInterface
        public String getRewardedId() {
            return BuildConfig.ADMOB_REWARDED_ID;
        }

        @JavascriptInterface
        public String getTestDeviceId() {
            return BuildConfig.ADMOB_TEST_DEVICE_ID;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Play Release Hardening: NEVER allow WebView remote debugging in release builds!
        boolean isDebuggable = (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(isDebuggable);
        applyImmersiveFullscreen();

        // Request POST_NOTIFICATIONS on Android 13+ and schedule 3x/day rich colored notifications
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.POST_NOTIFICATIONS }, 1001);
            }
        }
        DailyNotifyReceiver.scheduleDaily(this);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new NotifyBridge(), "AndroidNotify");
            getBridge().getWebView().addJavascriptInterface(new AudioBridge(), "AndroidAudio");
            getBridge().getWebView().addJavascriptInterface(new AdMobBuildBridge(), "AndroidAdMobConfig");
        }

        // Hardware Back Button -> notifies WebView JS (opens Pause menu during gameplay, closes modals if open)
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                        "window.__onAndroidBack && window.__onAndroidBack()",
                        null
                    );
                }
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        applyImmersiveFullscreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
        }
    }

    private void applyImmersiveFullscreen() {
        Window window = getWindow();
        if (window == null) return;
        WindowCompat.setDecorFitsSystemWindows(window, false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }
}
