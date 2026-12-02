package com.arborparenting.app.phone;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import com.arborparenting.app.R;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * H28 — the home-screen widgets: tonight's one-tap question and the newest
 * leaf (board AB-Phone 3: the leaf tile beside "Arbor asks"; A-Phone 2).
 *
 * Medium: the newest leaf beside the question and its answers. Small: the
 * question's answers when there is one, else the newest leaf. Answering does
 * not open Arbor (PhoneAnswerReceiver); tapping elsewhere opens it. With the
 * switch off (the default, D2) the widget says where to turn it on. Every
 * word is the snapshot's (EN or HE, right to left in Hebrew, no child's name
 * unless chosen).
 */
public final class TonightWidgets {

    private static final int[] ANSWER_IDS = { R.id.arbor_answer_0, R.id.arbor_answer_1, R.id.arbor_answer_2 };
    private static final int REQ_WIDGET_ANSWER = 2800;

    private TonightWidgets() {}

    public static void refreshAll(Context context) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        update(app, manager, manager.getAppWidgetIds(new ComponentName(app, TonightWidgetMedium.class)), false);
        update(app, manager, manager.getAppWidgetIds(new ComponentName(app, TonightWidgetSmall.class)), true);
    }

    static void update(Context app, AppWidgetManager manager, int[] ids, boolean small) {
        if (ids == null || ids.length == 0) return;
        RemoteViews views = render(app, small);
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    private static RemoteViews render(Context app, boolean small) {
        RemoteViews v = new RemoteViews(app.getPackageName(), small ? R.layout.arbor_widget_small : R.layout.arbor_widget_medium);
        v.setOnClickPendingIntent(R.id.arbor_widget_root, TonightNotifier.openApp(app));
        JSONObject snap = PhoneStore.snapshot(app);
        JSONObject labels = snap == null ? null : snap.optJSONObject("labels");
        v.setInt(R.id.arbor_widget_root, "setLayoutDirection",
            snap != null && "rtl".equals(snap.optString("dir")) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);

        if (snap == null || !snap.optBoolean("widgetsOn", false)) {
            showOnly(v, labels != null ? labels.optString("off") : app.getString(R.string.arbor_widget_off));
            return v;
        }
        String day = snap.optString("day");
        boolean today = PhoneStore.today().equals(day);
        JSONObject question = today ? snap.optJSONObject("question") : null;
        if (question != null && !question.optBoolean("widgets", false)) question = null;
        JSONObject leaf = snap.optJSONObject("leaf");
        if (small && question != null) leaf = null;
        if (question == null && leaf == null) {
            showOnly(v, labels != null ? labels.optString("empty") : "");
            return v;
        }
        v.setViewVisibility(R.id.arbor_widget_message, View.GONE);

        if (leaf != null) {
            v.setViewVisibility(R.id.arbor_leaf, View.VISIBLE);
            v.setTextViewText(R.id.arbor_leaf_eyebrow, leaf.optString("eyebrow"));
            v.setTextViewText(R.id.arbor_leaf_text, leaf.optString("text"));
        } else {
            v.setViewVisibility(R.id.arbor_leaf, View.GONE);
        }

        if (question != null) {
            v.setViewVisibility(R.id.arbor_ask, View.VISIBLE);
            v.setTextViewText(R.id.arbor_ask_eyebrow, question.optString("eyebrow"));
            v.setTextViewText(R.id.arbor_ask_text, question.optString("text"));
            String qid = question.optString("id");
            boolean answered = PhoneStore.answered(app, qid, day);
            v.setViewVisibility(R.id.arbor_ask_kept, answered ? View.VISIBLE : View.GONE);
            if (answered && labels != null) v.setTextViewText(R.id.arbor_ask_kept, labels.optString("kept"));
            JSONArray answers = question.optJSONArray("answers");
            for (int i = 0; i < ANSWER_IDS.length; i++) {
                JSONObject a = answers == null ? null : answers.optJSONObject(i);
                if (answered || a == null) {
                    v.setViewVisibility(ANSWER_IDS[i], View.GONE);
                    continue;
                }
                v.setViewVisibility(ANSWER_IDS[i], View.VISIBLE);
                v.setTextViewText(ANSWER_IDS[i], a.optString("label"));
                v.setOnClickPendingIntent(ANSWER_IDS[i], PhoneAnswerReceiver.pending(app, REQ_WIDGET_ANSWER + (small ? 10 : 0) + i,
                    question.optString("kind"), qid, a.optString("id"), day));
            }
        } else {
            v.setViewVisibility(R.id.arbor_ask, View.GONE);
        }
        return v;
    }

    private static void showOnly(RemoteViews v, String message) {
        v.setViewVisibility(R.id.arbor_leaf, View.GONE);
        v.setViewVisibility(R.id.arbor_ask, View.GONE);
        v.setViewVisibility(R.id.arbor_widget_message, View.VISIBLE);
        v.setTextViewText(R.id.arbor_widget_message, message);
    }
}
