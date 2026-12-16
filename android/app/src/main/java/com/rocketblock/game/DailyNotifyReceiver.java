package com.rocketblock.game;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;

/**
 * Rich colorful BigPictureStyle daily local notifications (3x/day: 12:30, 17:30, 20:30).
 * Rotates between 3 custom CGI banners: Dragon breathing fire, Dragon Egg evolution & Rocket Combo Blast!
 */
public class DailyNotifyReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "emberbrick_daily_v1";
    public static final String EXTRA_SLOT = "notify_slot";

    private static final int[] DRAWABLES = new int[] {
        R.drawable.notif_dragon_fire,
        R.drawable.notif_egg_evolve,
        R.drawable.notif_combo_blast
    };
    private static final int[] ACCENT_COLORS = new int[] {
        0xFFFF5A1F, // Fiery Dragon Orange
        0xFFFFB800, // Golden Dragon Egg
        0xFF1E6FFF  // Vibrant Rocket Blue
    };
    private static final String[] TITLES_TR = new String[] {
        "🔥 Ejderhan Ateş Püskürtüyor!",
        "🥚 Ejderhan Büyümek İstiyor!",
        "🚀 Roketler Fırlamaya Hazır!"
    };
    private static final String[] BODIES_TR = new String[] {
        "Bloklar tahtada seni bekliyor! Hemen gir, satırları patlat ve kombo yap!",
        "Patlattığın her satır ejderhanı büyütür! Gel ve yeni evrime ulaş!",
        "Rekorunu kırma zamanı! Rengarenk blokları gökyüzüne fırlat!"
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
            ch.setDescription("Ejderha ve blok oyun bildirimleri");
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

        Bitmap banner = BitmapFactory.decodeResource(ctx.getResources(), DRAWABLES[idx]);
        Bitmap largeIcon = BitmapFactory.decodeResource(ctx.getResources(), R.mipmap.ic_launcher);

        NotificationCompat.BigPictureStyle style = new NotificationCompat.BigPictureStyle()
            .bigPicture(banner)
            .bigLargeIcon((Bitmap) null)
            .setBigContentTitle(TITLES_TR[idx])
            .setSummaryText(BODIES_TR[idx]);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher_foreground)
            .setLargeIcon(largeIcon)
            .setContentTitle(TITLES_TR[idx])
            .setContentText(BODIES_TR[idx])
            .setColor(ACCENT_COLORS[idx])
            .setColorized(true)
            .setStyle(style)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPi);

        try {
            NotificationManagerCompat.from(ctx).notify(5100 + idx, builder.build());
        } catch (SecurityException ignored) {
            // Permission not granted yet on Android 13+
        }
    }

    /** Schedules 3 daily rich reminders (12:30, 17:30, 20:30 local time). */
    public static void scheduleDaily(Context ctx) {
        ensureChannel(ctx);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        int[][] times = new int[][] { {12, 30}, {17, 30}, {20, 30} };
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
