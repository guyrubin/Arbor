package com.arborparenting.app.phone;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * H27/H28 — the phone's copy of tonight (registered sink device:phoneSurfaces).
 *
 * App-private SharedPreferences "arbor_phone": the snapshot the web app wrote
 * (src/lib/phoneSnapshot.ts), the answers tapped on the lock screen or a widget
 * that Arbor applies when it next opens, and which question was answered here
 * (so the card and widget show "Kept" in place). Excluded from backup by the
 * manifest (allowBackup=false). Cleared by ArborPhonePlugin.clear().
 */
public final class PhoneStore {

    private static final String PREFS = "arbor_phone";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_ANSWERS = "answers";
    private static final String KEY_ANSWERED = "answered";
    /** A tap queue never grows without bound (one evening holds a handful). */
    private static final int MAX_ANSWERS = 20;

    private PhoneStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    public static void setSnapshot(Context context, String json) {
        prefs(context).edit().putString(KEY_SNAPSHOT, json).apply();
    }

    /** The snapshot, or null when none is stored or it does not parse. */
    public static JSONObject snapshot(Context context) {
        String raw = prefs(context).getString(KEY_SNAPSHOT, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    public static void clear(Context context) {
        prefs(context).edit().clear().apply();
    }

    public static synchronized void queueAnswer(Context context, String kind, String questionId, String answer, String day) {
        JSONArray list = answers(context);
        JSONObject row = new JSONObject();
        try {
            row.put("kind", kind);
            row.put("questionId", questionId);
            row.put("answer", answer);
            row.put("day", day);
            row.put("at", System.currentTimeMillis());
        } catch (JSONException e) {
            return;
        }
        list.put(row);
        while (list.length() > MAX_ANSWERS) list.remove(0);
        prefs(context).edit().putString(KEY_ANSWERS, list.toString()).putString(KEY_ANSWERED, questionId + "|" + day).apply();
    }

    /** The queued answers, removed from the queue (the app applies them). */
    public static synchronized JSONArray takeAnswers(Context context) {
        JSONArray list = answers(context);
        prefs(context).edit().remove(KEY_ANSWERS).apply();
        return list;
    }

    /** Whether this question was answered on the phone today. */
    public static boolean answered(Context context, String questionId, String day) {
        return (questionId + "|" + day).equals(prefs(context).getString(KEY_ANSWERED, ""));
    }

    private static JSONArray answers(Context context) {
        String raw = prefs(context).getString(KEY_ANSWERS, null);
        if (raw == null) return new JSONArray();
        try {
            return new JSONArray(raw);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}
