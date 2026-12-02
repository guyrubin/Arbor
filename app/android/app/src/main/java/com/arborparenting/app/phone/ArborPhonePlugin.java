package com.arborparenting.app.phone;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * H27/H28 — the ArborPhone plugin (src/lib/phoneSurfaces.ts).
 *
 * setSnapshot stores what the web app built and refreshes both surfaces: the
 * "Tonight" ongoing notification (TonightNotifier) and the home-screen widgets
 * (TonightWidgets). clear() empties the store and ends both. takeAnswers()
 * hands back the answers tapped outside the app. Every switch lives in
 * Settings › On your phone; the snapshot says which are on (off by default).
 */
@CapacitorPlugin(
    name = "ArborPhone",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class ArborPhonePlugin extends Plugin {

    @PluginMethod
    public void setSnapshot(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json is required");
            return;
        }
        try {
            new JSONObject(json);
        } catch (JSONException e) {
            call.reject("snapshot is not JSON");
            return;
        }
        PhoneStore.setSnapshot(getContext(), json);
        refresh();
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        PhoneStore.clear(getContext());
        refresh();
        call.resolve();
    }

    @PluginMethod
    public void takeAnswers(PluginCall call) {
        JSONArray list = PhoneStore.takeAnswers(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < list.length(); i++) {
            JSONObject row = list.optJSONObject(i);
            if (row != null) out.put(row);
        }
        JSObject result = new JSObject();
        result.put("answers", out);
        call.resolve(result);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || getPermissionState("notifications") == PermissionState.GRANTED) {
            resolveGranted(call, true);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsCallback");
    }

    @PermissionCallback
    private void notificationsCallback(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        if (granted) TonightNotifier.refresh(getContext());
        resolveGranted(call, granted);
    }

    private void resolveGranted(PluginCall call, boolean granted) {
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    private void refresh() {
        TonightNotifier.refresh(getContext());
        TonightWidgets.refreshAll(getContext());
    }
}
