package com.arborparenting.app.phone;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** H28 — the medium widget: the newest leaf beside tonight's question (TonightWidgets). */
public class TonightWidgetMedium extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        TonightWidgets.update(context.getApplicationContext(), manager, ids, false);
    }
}
