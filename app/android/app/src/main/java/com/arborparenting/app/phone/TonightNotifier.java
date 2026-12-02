package com.arborparenting.app.phone;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.arborparenting.app.MainActivity;
import com.arborparenting.app.R;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * H27 — the Live bedtime card on Android: an ongoing notification on the
 * "Tonight" channel, from 19:30 to 21:00 (boards AB-Phone 3, A-Phone 2).
 *
 * Shown only when the parent turned the lock-screen card on (Settings › On
 * your phone; off by default, D2) and tonight has a plan night or a bedtime
 * routine. Its words come from the snapshot (EN or HE, no child's name unless
 * chosen). It counts down to the family's bedtime when one is set, shows the
 * step bar as a position (never a grade), and offers tonight's question as
 * actions that answer in place without opening Arbor. Silent: low importance,
 * no sound, no vibration. It times out at 21:00; before 19:30 an inexact
 * alarm posts it (no exact-alarm permission).
 */
public final class TonightNotifier {

    public static final String CHANNEL_ID = "arbor_tonight";
    static final int NOTIFICATION_ID = 2700;
    private static final int REQ_OPEN = 2701;
    private static final int REQ_ALARM = 2702;
    private static final int REQ_ANSWER = 2710;

    private TonightNotifier() {}

    /** Post, update or end the card from the stored snapshot. */
    public static void refresh(Context context) {
        Context app = context.getApplicationContext();
        NotificationManagerCompat manager = NotificationManagerCompat.from(app);
        JSONObject snap = PhoneStore.snapshot(app);
        long now = System.currentTimeMillis();
        JSONObject bedtime = snap == null ? null : snap.optJSONObject("bedtime");
        boolean on = snap != null && snap.optBoolean("lockScreenOn", false) && bedtime != null
            && PhoneStore.today().equals(snap.optString("day"));
        long from = snap == null ? 0 : snap.optLong("windowFrom", 0);
        long to = snap == null ? 0 : snap.optLong("windowTo", 0);
        cancelAlarm(app);
        if (!on || now >= to) {
            manager.cancel(NOTIFICATION_ID);
            return;
        }
        if (now < from) {
            manager.cancel(NOTIFICATION_ID);
            scheduleAt(app, from);
            return;
        }
        if (!manager.areNotificationsEnabled()) return;
        ensureChannel(app, snap.optJSONObject("labels"));
        try {
            manager.notify(NOTIFICATION_ID, build(app, snap, bedtime, now, to));
        } catch (SecurityException e) {
            // POST_NOTIFICATIONS not granted: the card stays off; the app asks when the switch is turned on.
        }
    }

    private static android.app.Notification build(Context app, JSONObject snap, JSONObject bedtime, long now, long to) {
        JSONObject labels = snap.optJSONObject("labels");
        NotificationCompat.Builder b = new NotificationCompat.Builder(app, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_arbor)
            .setColor(0xFF1B2457)
            .setSubText(bedtime.optString("eyebrow"))
            .setContentTitle(bedtime.optString("title"))
            .setContentText(bedtime.optString("sub"))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setTimeoutAfter(Math.max(1, to - now))
            .setContentIntent(openApp(app));

        long bedtimeAt = bedtime.optLong("bedtimeAt", 0);
        if (bedtimeAt > now) {
            b.setWhen(bedtimeAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true);
        }

        // The step bar as a position: steps done of steps (the plan's nights, or the routine's steps).
        JSONArray marks = bedtime.optJSONArray("marks");
        if (marks != null && marks.length() > 1) {
            int done = 0;
            for (int i = 0; i < marks.length(); i++) if ("done".equals(marks.optString(i))) done++;
            b.setProgress(marks.length(), done, false);
        }

        JSONObject question = snap.optJSONObject("question");
        String day = snap.optString("day");
        if (question != null && question.optBoolean("lockScreen", false)) {
            String qid = question.optString("id");
            NotificationCompat.BigTextStyle style = new NotificationCompat.BigTextStyle();
            String sub = bedtime.optString("sub");
            String head = (sub.isEmpty() ? "" : sub + "\n") + question.optString("eyebrow") + " · " + question.optString("text");
            if (PhoneStore.answered(app, qid, day)) {
                head = (sub.isEmpty() ? "" : sub + "\n") + (labels != null ? labels.optString("kept") : "");
            } else {
                JSONArray answers = question.optJSONArray("answers");
                for (int i = 0; answers != null && i < answers.length() && i < 3; i++) {
                    JSONObject a = answers.optJSONObject(i);
                    if (a == null) continue;
                    b.addAction(0, a.optString("label"),
                        PhoneAnswerReceiver.pending(app, REQ_ANSWER + i, question.optString("kind"), qid, a.optString("id"), day));
                }
            }
            style.bigText(head);
            b.setStyle(style);
        }
        return b.build();
    }

    static PendingIntent openApp(Context app) {
        Intent open = new Intent(app, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(app, REQ_OPEN, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void ensureChannel(Context app, JSONObject labels) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        String name = labels != null ? labels.optString("channelName", "Tonight") : "Tonight";
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, name.isEmpty() ? "Tonight" : name, NotificationManager.IMPORTANCE_LOW);
        if (labels != null) channel.setDescription(labels.optString("channelDescription"));
        channel.setShowBadge(false);
        channel.enableVibration(false);
        channel.setSound(null, null);
        channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        NotificationManager nm = app.getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(channel);
    }

    private static PendingIntent alarmIntent(Context app) {
        Intent i = new Intent(app, TonightAlarmReceiver.class);
        return PendingIntent.getBroadcast(app, REQ_ALARM, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void scheduleAt(Context app, long at) {
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarmIntent(app));
    }

    private static void cancelAlarm(Context app) {
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(alarmIntent(app));
    }
}
