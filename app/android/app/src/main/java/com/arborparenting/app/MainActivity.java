package com.arborparenting.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.arborparenting.app.phone.ArborPhonePlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** The same cap as the web paste box (lib/keepInbound.ts KEEP_TEXT_MAX). */
    static final int KEEP_TEXT_MAX = 4000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // H26: a cold start from the share sheet. Rewrite before the bridge reads the intent.
        // H27/H28: Arbor's own plugin for the lock-screen bedtime card and the widgets
        // (src/lib/phoneSurfaces.ts). Local plugins are registered before the bridge starts.
        registerPlugin(ArborPhonePlugin.class);
        Intent keep = keepIntentFrom(getIntent());
        if (keep != null) {
            setIntent(keep);
        }
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        // H26: a share while Arbor is already open (launchMode singleTask).
        Intent keep = keepIntentFrom(intent);
        super.onNewIntent(keep != null ? keep : intent);
    }

    /**
     * H26 Keep to Arbor: Capacitor's App plugin reports only ACTION_VIEW intents to the web
     * app (appUrlOpen). A text share (ACTION_SEND, text/plain) becomes a VIEW of Arbor's keep
     * route, arbor://keep?text=…, which lib/keepInbound.ts turns into family-plan drafts.
     * Anything else is left alone (null).
     */
    static Intent keepIntentFrom(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) {
            return null;
        }
        String type = intent.getType();
        if (type == null || !type.startsWith("text/")) {
            return null;
        }
        CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (extra == null) {
            return null;
        }
        String text = extra.toString().trim();
        if (text.isEmpty()) {
            return null;
        }
        if (text.length() > KEEP_TEXT_MAX) {
            text = text.substring(0, KEEP_TEXT_MAX);
        }
        Uri uri = new Uri.Builder()
            .scheme("arbor")
            .authority("keep")
            .appendQueryParameter("text", text)
            .appendQueryParameter("via", "share")
            .build();
        Intent view = new Intent(Intent.ACTION_VIEW, uri);
        return view;
    }
}
