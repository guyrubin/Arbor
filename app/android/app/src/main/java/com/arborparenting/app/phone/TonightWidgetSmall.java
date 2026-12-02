package com.arborparenting.app.phone;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** H28 — the small widget: tonight's question, else the newest leaf (TonightWidgets). */
public class TonightWidgetSmall extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        TonightWidgets.update(context.getApplicationContext(), manager, ids, true);
    }
}
