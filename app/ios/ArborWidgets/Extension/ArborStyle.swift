import SwiftUI
#if canImport(AppIntents)
import AppIntents
#endif

/// H27/H28 — lock-screen and widget colours (board AB-Phone 3 build spec: white
/// 14.6:1 and secondary #b8c2ec 8.3:1 on #1b2457). Targets stay 44 pt.
enum ArborStyle {
    static let ground = Color(red: 0x1B / 255, green: 0x24 / 255, blue: 0x57 / 255)
    static let tile = Color(red: 0x28 / 255, green: 0x32 / 255, blue: 0x72 / 255)
    static let answer = Color(red: 0x3B / 255, green: 0x46 / 255, blue: 0x85 / 255)
    static let ink = Color.white
    static let secondary = Color(red: 0xB8 / 255, green: 0xC2 / 255, blue: 0xEC / 255)
    static let done = Color(red: 0x6F / 255, green: 0xD3 / 255, blue: 0xA8 / 255)
    static let now = Color(red: 0xC9 / 255, green: 0xB8 / 255, blue: 0xF5 / 255)
    static let next = Color.white.opacity(0.28)
    static let target: CGFloat = 44

    static func eyebrow(_ text: String) -> some View {
        Text(text.uppercased())
            .font(.system(size: 11, weight: .bold))
            .kerning(0.9)
            .foregroundColor(secondary)
            .lineLimit(1)
    }

    static func markColor(_ mark: String) -> Color {
        mark == "done" ? done : mark == "now" ? now : next
    }
}

/// The step bar: a position in tonight's plan or routine (done / now / next), never a grade.
struct StepBar: View {
    let marks: [String]
    var body: some View {
        HStack(spacing: 3) {
            ForEach(Array(marks.enumerated()), id: \.offset) { item in
                Capsule().fill(ArborStyle.markColor(item.element)).frame(height: 5)
            }
        }
        .accessibilityHidden(true)
    }
}

/// One answer: answers in place on iOS 17 (TonightAnswerIntent), never opening Arbor.
struct AnswerButton: View {
    let kind: String
    let questionId: String
    let day: String
    let answer: PhoneSnapshot.Answer

    var body: some View {
        if #available(iOS 17.0, *) {
            Button(intent: TonightAnswerIntent(kind: kind, questionId: questionId, answer: answer.id, day: day)) { label }
                .buttonStyle(.plain)
        } else {
            label
        }
    }

    private var label: some View {
        Text(answer.label)
            .font(.system(size: 14, weight: .semibold))
            .foregroundColor(ArborStyle.ink)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, minHeight: ArborStyle.target)
            .background(Capsule().fill(ArborStyle.answer))
    }
}

extension View {
    /// The widget ground on every iOS version (iOS 17 needs containerBackground).
    @ViewBuilder func arborWidgetGround() -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) { ArborStyle.ground }
        } else {
            self.padding(12).background(ArborStyle.ground)
        }
    }
}
