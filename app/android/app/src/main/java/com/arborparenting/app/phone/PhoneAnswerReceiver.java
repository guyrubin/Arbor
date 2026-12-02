package com.arborparenting.app.phone;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * H27/H28 — one tap on an answer, on the lock-screen card or a widget.
 * Answering does not open Arbor: the tap is queued on the phone, the card and
 * widgets say "Kept" in place, and Arbor applies it through its own seams when
 * it next opens (src/components/companion/hour/usePhoneSurfaces.ts).
 */
public class PhoneAnswerReceiver extends BroadcastReceiver {

    static final String EXTRA_KIND = "kind";
    static final String EXTRA_QUESTION = "questionId";
    static final String EXTRA_ANSWER = "answer";
    static final String EXTRA_DAY = "day";

    static PendingIntent pending(Context context, int requestCode, String kind, String questionId, String answer, String day) {
        Intent i = new Intent(context, PhoneAnswerReceiver.class)
            .setAction("com.arborparenting.app.phone.ANSWER." + requestCode)
            .putExtra(EXTRA_KIND, kind)
            .putExtra(EXTRA_QUESTION, questionId)
            .putExtra(EXTRA_ANSWER, answer)
            .putExtra(EXTRA_DAY, day);
        return PendingIntent.getBroadcast(context, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String kind = intent.getStringExtra(EXTRA_KIND);
        String questionId = intent.getStringExtra(EXTRA_QUESTION);
        String answer = intent.getStringExtra(EXTRA_ANSWER);
        String day = intent.getStringExtra(EXTRA_DAY);
        if (kind == null || questionId == null || answer == null || day == null) return;
        PhoneStore.queueAnswer(context, kind, questionId, answer, day);
        TonightNotifier.refresh(context);
        TonightWidgets.refreshAll(context);
    }
}
