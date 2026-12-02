import Foundation
#if canImport(ActivityKit)
import ActivityKit

/// H27 — the Live bedtime card (iOS Live Activity). Its state is the
/// snapshot's bedtime and lock-screen question; no child's name unless chosen.
@available(iOS 16.1, *)
public struct TonightActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var bedtime: PhoneSnapshot.Bedtime
        public var question: PhoneSnapshot.Question?
        public var day: String
        public var answered: Bool
        public var kept: String
        public var minutesUnit: String
        public var rtl: Bool
    }

    public init() {}
}

@available(iOS 16.1, *)
public extension TonightActivityAttributes.ContentState {
    init?(snapshot: PhoneSnapshot) {
        guard let bedtime = snapshot.bedtime else { return nil }
        let question = snapshot.question?.lockScreen == true ? snapshot.question : nil
        self.init(
            bedtime: bedtime,
            question: question,
            day: snapshot.day,
            answered: question.map { PhoneStore.answered(questionId: $0.id, day: snapshot.day) } ?? false,
            kept: snapshot.labels.kept,
            minutesUnit: snapshot.labels.minutesUnit,
            rtl: snapshot.isRTL
        )
    }
}
#endif
