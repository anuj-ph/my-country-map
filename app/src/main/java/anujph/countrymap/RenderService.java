package anujph.countrymap;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/** Keeps the app running while it makes a video, with a notification that shows how far it is. All state is used on the main thread only. */
public class RenderService extends Service {
    private static final int BUSY = 1, DONE = 2;
    private static final String STOP = "stop";
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static RenderService live;
    private static boolean wanted;
    private static String text = "";
    private static int percent = -1;
    private PowerManager.WakeLock awake;

    /** Starts it, or changes what it says. A percent below zero shows a bar without an end. */
    static void show(Context c, String line, int done) {
        Context app = c.getApplicationContext();
        main.post(() -> {
            text = line; percent = done;
            if (wanted) { if (live != null) manager(app).notify(BUSY, busy(app)); return; }
            wanted = true; manager(app).cancel(DONE);
            // Refused when the app is no longer in front. The video is still made, for as long as Android allows
            try { app.startForegroundService(new Intent(app, RenderService.class)); } catch (IllegalStateException | SecurityException e) { wanted = false; }
        });
    }

    /** Ends it. With a title, leaves a notification that opens the app. */
    static void end(Context c, String title, String line) {
        Context app = c.getApplicationContext();
        main.post(() -> {
            wanted = false;
            if (live != null) live.finish();
            if (title == null) return;
            channels(app);
            manager(app).notify(DONE, new Notification.Builder(app, "done").setSmallIcon(R.drawable.ic_note).setColor(app.getColor(R.color.icon_sea))
                    .setContentTitle(title).setContentText(line).setContentIntent(open(app)).setAutoCancel(true).build());
        });
    }

    private static NotificationManager manager(Context c) { return c.getSystemService(NotificationManager.class); }

    private static void channels(Context c) {
        manager(c).createNotificationChannel(new NotificationChannel("busy", "Video progress", NotificationManager.IMPORTANCE_LOW));
        manager(c).createNotificationChannel(new NotificationChannel("done", "Video ready", NotificationManager.IMPORTANCE_DEFAULT));
    }

    // The same as tapping the app's icon, so it returns to where you were
    private static PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification busy(Context c) {
        PendingIntent stop = PendingIntent.getService(c, 0, new Intent(c, RenderService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, "busy").setSmallIcon(R.drawable.ic_note).setColor(c.getColor(R.color.icon_sea))
                .setContentTitle("Making your video").setContentText(text).setProgress(100, Math.max(0, percent), percent < 0)
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_PROGRESS).setContentIntent(open(c))
                .addAction(new Notification.Action.Builder((Icon) null, "Stop", stop).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && STOP.equals(i.getAction())) {
            MainActivity.stopRender();
            if (live == null) stopSelf();
            return START_NOT_STICKY;
        }
        live = this;
        channels(this);
        if (Build.VERSION.SDK_INT >= 29) startForeground(BUSY, busy(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(BUSY, busy(this));
        if (!wanted) { finish(); return START_NOT_STICKY; } // stopped before Android got here
        if (awake == null) {
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "countrymap:video");
            awake.acquire(2 * 60 * 60 * 1000L);
        }
        return START_NOT_STICKY;
    }

    private void finish() {
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    // Android 15 allows six hours a day
    @Override
    public void onTimeout(int id, int type) { finish(); }

    @Override
    public void onTaskRemoved(Intent i) { wanted = false; finish(); }

    @Override
    public void onDestroy() {
        if (awake != null && awake.isHeld()) awake.release();
        if (live == this) live = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}
