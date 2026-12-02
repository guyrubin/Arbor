import Foundation
import Capacitor
import UserNotifications
#if canImport(ActivityKit)
import ActivityKit
#endif

/// H27/H28 — the ArborPhone plugin on iOS (src/lib/phoneSurfaces.ts).
///
/// setSnapshot stores what the web app built in the App Group and refreshes the
/// widgets and the Live bedtime card; clear() empties the store and ends both;
/// takeAnswers() hands back the answers tapped outside the app. Every switch
/// lives in Settings › On your phone; the snapshot says which are on.
///
/// Added to the App target with ArborBridgeViewController.swift and the Shared/
/// sources (app/MOBILE.md "Lock screen and widgets").
@objc(ArborPhonePlugin)
public class ArborPhonePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ArborPhonePlugin"
    public let jsName = "ArborPhone"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setSnapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeAnswers", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise)
    ]

    @objc func setSnapshot(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), PhoneStore.setSnapshot(json: json) else {
            call.reject("snapshot is not valid")
            return
        }
        TonightSurfaces.refresh()
        call.resolve()
    }

    @objc func clear(_ call: CAPPluginCall) {
        PhoneStore.clear()
        TonightSurfaces.refresh()
        call.resolve()
    }

    @objc func takeAnswers(_ call: CAPPluginCall) {
        let answers: [[String: Any]] = PhoneStore.takeAnswers().map {
            ["kind": $0.kind, "questionId": $0.questionId, "answer": $0.answer, "day": $0.day, "at": $0.at]
        }
        call.resolve(["answers": answers])
    }

    /// Live Activities need no notification permission; they follow the system
    /// switch (Settings › Arbor › Live Activities), which is reported here.
    @objc func requestPermission(_ call: CAPPluginCall) {
        var granted = false
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            granted = ActivityAuthorizationInfo().areActivitiesEnabled
        }
        #endif
        call.resolve(["granted": granted])
    }
}
