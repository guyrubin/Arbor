package com.arborparenting.app.phone;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** H27 — 19:30: post tonight's card from the stored snapshot (and refresh the widgets). */
public class TonightAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        TonightNotifier.refresh(context);
        TonightWidgets.refreshAll(context);
    }
}
