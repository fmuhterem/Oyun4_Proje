package com.drakoblock.game;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;

/**
 * Full-bleed edge-to-edge colorful custom RemoteViews notifications (ZERO black borders!).
 * Rotates between 3 custom CGI banners (Dragon Fire, Dragon Egg Evolution, Rocket Combo Blast) 5x/day.
 */
public class DailyNotifyReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "emberbrick_daily_v2";
    public static final String EXTRA_SLOT = "notify_slot";

    private static final int[] DRAWABLES = new int[] {
        R.drawable.notif_dragon_fire,
        R.drawable.notif_egg_evolve,
        R.drawable.notif_combo_blast
    };
    private static final int[] ACCENT_COLORS = new int[] {
        0xFFFF5A1F,
        0xFFFFB800,
        0xFF5B3FD0
    };
    private static final String[] TITLES_TR = new String[] {
        "🔥 Ejderhan Ateş Püskürtüyor!",
        "🥚 Ejderhan Büyümek İstiyor!",
        "🚀 Roketler Fırlamaya Hazır!"
    };
    private static final String[] BODIES_TR = new String[] {
        "Bloklar tahtada seni bekliyor! Hemen gir ve kombo patlat!",
        "Patlattığın her satır ejderhanı büyütür! Yeni evrime ulaş!",
        "Rekorunu kırma zamanı! Rengarenk blokları gökyüzüne uçur!"
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            scheduleDaily(context);
            return;
        }
        int slot = intent.getIntExtra(EXTRA_SLOT, 0);
        showRichNotification(context, slot);
    }

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "EmberBrick 3D Hatırlatıcılar",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Renkli ejderha ve blok oyun bildirimleri");
            ch.enableLights(true);
            ch.setLightColor(0xFFFF5A1F);
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        }
    }

    public static void showRichNotification(Context ctx, int slot) {
        ensureChannel(ctx);
        int idx = Math.abs(slot) % DRAWABLES.length;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent contentPi = PendingIntent.getActivity(ctx, 400 + idx, openIntent, piFlags);

        // Full-bleed edge-to-edge RemoteViews (NO default black frame or side padding!)
        RemoteViews collapsed = new RemoteViews(ctx.getPackageName(), R.layout.notif_banner_collapsed);
        collapsed.setImageViewResource(R.id.notif_bg_img, DRAWABLES[idx]);
        collapsed.setTextViewText(R.id.notif_title, TITLES_TR[idx]);
        collapsed.setTextViewText(R.id.notif_body, BODIES_TR[idx]);

        RemoteViews expanded = new RemoteViews(ctx.getPackageName(), R.layout.notif_banner_expanded);
        expanded.setImageViewResource(R.id.notif_bg_img, DRAWABLES[idx]);
        expanded.setTextViewText(R.id.notif_title, TITLES_TR[idx]);
        expanded.setTextViewText(R.id.notif_body, BODIES_TR[idx]);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher_foreground)
            .setContentTitle(TITLES_TR[idx])
            .setContentText(BODIES_TR[idx])
            .setColor(ACCENT_COLORS[idx])
            .setColorized(true)
            .setCustomContentView(collapsed)
            .setCustomBigContentView(expanded)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPi);

        try {
            NotificationManagerCompat.from(ctx).notify(5100 + idx, builder.build());
        } catch (SecurityException ignored) {
        }
    }

    public static void scheduleDaily(Context ctx) {
        ensureChannel(ctx);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        int[][] times = new int[][] { {10, 0}, {13, 30}, {17, 0}, {20, 0}, {22, 15} };
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        long now = System.currentTimeMillis();
        for (int i = 0; i < times.length; i++) {
            Calendar cal = Calendar.getInstance();
            cal.set(Calendar.HOUR_OF_DAY, times[i][0]);
            cal.set(Calendar.MINUTE, times[i][1]);
            cal.set(Calendar.SECOND, 0);
            if (cal.getTimeInMillis() <= now + 60_000L) {
                cal.add(Calendar.DAY_OF_YEAR, 1);
            }
            Intent intent = new Intent(ctx, DailyNotifyReceiver.class);
            intent.putExtra(EXTRA_SLOT, i);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 900 + i, intent, piFlags);
            am.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
        }
    }
}
