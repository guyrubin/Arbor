import SwiftUI
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit

/// H27 — the Live bedtime card on the lock screen (board AB-Phone 3, A-Phone 2):
/// tonight's plan night or routine step with the step bar, the countdown to the
/// family's bedtime when one is set, and Arbor's one question with its answers
/// in place. 19:30–21:00 only; off until the parent turns it on (D2).
@available(iOS 16.2, *)
struct TonightLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TonightActivityAttributes.self) { context in
            TonightLockScreenView(state: context.state)
                .environment(\.layoutDirection, context.state.rtl ? .rightToLeft : .leftToRight)
                .activityBackgroundTint(ArborStyle.ground)
                .activitySystemActionForegroundColor(ArborStyle.ink)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    ArborStyle.eyebrow(context.state.bedtime.eyebrow)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Countdown(state: context.state)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(context.state.bedtime.title).font(.system(size: 16, weight: .semibold)).foregroundColor(ArborStyle.ink)
                        StepBar(marks: context.state.bedtime.marks)
                    }
                }
            } compactLeading: {
                Image(systemName: "moon.stars.fill").foregroundColor(ArborStyle.now)
            } compactTrailing: {
                Countdown(state: context.state, compact: true)
            } minimal: {
                Image(systemName: "moon.stars.fill").foregroundColor(ArborStyle.now)
            }
        }
    }
}

@available(iOS 16.2, *)
struct Countdown: View {
    let state: TonightActivityAttributes.ContentState
    var compact = false

    var body: some View {
        if let at = state.bedtime.bedtimeAt.map({ Date(timeIntervalSince1970: $0 / 1000) }), at > Date() {
            VStack(spacing: 0) {
                Text(timerInterval: Date()...at, countsDown: true)
                    .font(.system(size: compact ? 13 : 26, weight: .regular, design: .serif))
                    .monospacedDigit()
                    .foregroundColor(ArborStyle.ink)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: compact ? 48 : 90)
                if !compact {
                    Text(state.minutesUnit).font(.system(size: 11)).foregroundColor(ArborStyle.secondary)
                }
            }
        }
    }
}

@available(iOS 16.2, *)
struct TonightLockScreenView: View {
    let state: TonightActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    ArborStyle.eyebrow(state.bedtime.eyebrow)
                    Text(state.bedtime.title)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundColor(ArborStyle.ink)
                        .lineLimit(1)
                    if !state.bedtime.sub.isEmpty {
                        Text(state.bedtime.sub).font(.system(size: 13)).foregroundColor(ArborStyle.secondary)
                    }
                    StepBar(marks: state.bedtime.marks).padding(.top, 2)
                    if !state.bedtime.labels.isEmpty {
                        HStack {
                            ForEach(Array(state.bedtime.labels.enumerated()), id: \.offset) { item in
                                Text(item.element).font(.system(size: 11)).foregroundColor(ArborStyle.secondary).lineLimit(1)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                    }
                }
                Countdown(state: state)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel(state.bedtime.spoken)

            if let q = state.question {
                VStack(alignment: .leading, spacing: 8) {
                    ArborStyle.eyebrow(q.eyebrow)
                    Text(q.text)
                        .font(.system(size: 18, design: .serif))
                        .foregroundColor(ArborStyle.ink)
                        .lineLimit(2)
                    if state.answered {
                        Text(state.kept).font(.system(size: 13)).foregroundColor(ArborStyle.secondary)
                    } else {
                        HStack(spacing: 6) {
                            ForEach(q.answers, id: \.id) { a in
                                AnswerButton(kind: q.kind, questionId: q.id, day: state.day, answer: a)
                            }
                        }
                    }
                }
            }
        }
        .padding(16)
    }
}
#endif
