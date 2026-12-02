package com.arborparenting.app;

import android.os.Bundle;
import com.arborparenting.app.phone.ArborPhonePlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // H27/H28: Arbor's own plugin for the lock-screen bedtime card and the widgets
        // (src/lib/phoneSurfaces.ts). Local plugins are registered before the bridge starts.
        registerPlugin(ArborPhonePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
