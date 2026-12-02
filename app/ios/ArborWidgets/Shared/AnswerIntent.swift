import Foundation
#if canImport(AppIntents)
import AppIntents

/// H27/H28 — one tap on an answer on the lock-screen card or a widget.
/// Answering does not open Arbor: the tap is queued in the App Group, the card
/// and the widgets say "Kept" in place, and Arbor applies it through its own
/// seams when it next opens (src/components/companion/hour/usePhoneSurfaces.ts).
@available(iOS 17.0, *)
public struct TonightAnswerIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Answer tonight’s question"
    public static var openAppWhenRun: Bool = false
    public static var isDiscoverable: Bool = false

    @Parameter(title: "Kind") public var kind: String
    @Parameter(title: "Question") public var questionId: String
    @Parameter(title: "Answer") public var answer: String
    @Parameter(title: "Day") public var day: String

    public init() {}

    public init(kind: String, questionId: String, answer: String, day: String) {
        self.kind = kind
        self.questionId = questionId
        self.answer = answer
        self.day = day
    }

    public func perform() async throws -> some IntentResult {
        PhoneStore.queue(QueuedAnswer(kind: kind, questionId: questionId, answer: answer, day: day, at: Date().timeIntervalSince1970 * 1000))
        TonightSurfaces.refresh()
        return .result()
    }
}
#endif
