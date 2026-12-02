import SwiftUI
import WidgetKit

/// H27/H28 — the ArborWidgets extension: the home-screen widget (small, medium)
/// and the Live bedtime card. The extension's deployment target is iOS 16.2
/// (ActivityKit content); the app itself keeps iOS 15.
@main
@available(iOS 16.2, *)
struct ArborWidgetsBundle: WidgetBundle {
    var body: some Widget {
        TonightWidget()
        TonightLiveActivity()
    }
}
