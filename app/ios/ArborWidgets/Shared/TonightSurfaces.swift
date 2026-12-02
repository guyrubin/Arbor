import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif

/// H27/H28 — refresh both phone surfaces from the stored snapshot: reload the
/// widgets, and start, update or end the Live bedtime card (19:30–21:00, only
/// when the parent turned it on; ended outside the window). Called by the
/// ArborPhone plugin (App target) and by the answer intent.
public enum TonightSurfaces {
    public static func refresh() {
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
        if #available(iOS 16.2, *) {
            Task { await refreshActivity() }
        }
    }

    @available(iOS 16.2, *)
    static func refreshActivity() async {
        #if canImport(ActivityKit)
        let now = Date()
        let snapshot = PhoneStore.snapshot()
        let state = snapshot.flatMap { TonightActivityAttributes.ContentState(snapshot: $0) }
        let show = snapshot.map { $0.lockScreenOn && $0.isToday && now >= $0.windowStart && now < $0.windowEnd } ?? false
        let running = Activity<TonightActivityAttributes>.activities
        guard show, let snapshot, let state else {
            for activity in running {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            return
        }
        let content = ActivityContent(state: state, staleDate: snapshot.windowEnd)
        if let activity = running.first {
            await activity.update(content)
            for extra in running.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
            return
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        _ = try? Activity.request(attributes: TonightActivityAttributes(), content: content, pushType: nil)
        #endif
    }
}
