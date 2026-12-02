import SwiftUI
import WidgetKit

/// H28 — the Arbor widget, small and medium: tonight's one-tap question and the
/// newest leaf (boards AB-Phone 3, A-Phone 2). Answering does not open Arbor;
/// tapping anywhere else opens it. Off until the parent turns widgets on in
/// Settings › On your phone (D2); no child's name unless chosen. Right to left
/// in Hebrew.
struct TonightEntry: TimelineEntry {
    let date: Date
    let snapshot: PhoneSnapshot?
}

struct TonightProvider: TimelineProvider {
    func placeholder(in context: Context) -> TonightEntry { TonightEntry(date: Date(), snapshot: nil) }

    func getSnapshot(in context: Context, completion: @escaping (TonightEntry) -> Void) {
        completion(TonightEntry(date: Date(), snapshot: PhoneStore.snapshot()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TonightEntry>) -> Void) {
        let now = Date()
        let snapshot = PhoneStore.snapshot()
        var entries = [TonightEntry(date: now, snapshot: snapshot)]
        // Midnight turns the day: tonight's question leaves the widget (the app writes the next one).
        if let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime) {
            entries.append(TonightEntry(date: midnight, snapshot: snapshot))
        }
        completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60))))
    }
}

struct TonightWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TonightEntry

    var body: some View {
        content
            .environment(\.layoutDirection, entry.snapshot?.isRTL == true ? .rightToLeft : .leftToRight)
            .arborWidgetGround()
    }

    @ViewBuilder private var content: some View {
        if let s = entry.snapshot, s.widgetsOn {
            let question = s.isToday && s.question?.widgets == true ? s.question : nil
            let leaf = family == .systemSmall && question != nil ? nil : s.leaf
            if question == nil && leaf == nil {
                message(s.labels.empty)
            } else if family == .systemSmall {
                if let question { ask(question, s, compact: true) } else if let leaf { leafTile(leaf) }
            } else {
                HStack(spacing: 8) {
                    if let leaf { leafTile(leaf) }
                    if let question { ask(question, s, compact: false) }
                }
            }
        } else {
            message(entry.snapshot?.labels.off ?? NSLocalizedString("widget.off", value: "Turn on in Arbor › Settings › On your phone.", comment: "H28 widget, switch off"))
        }
    }

    private func message(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 15))
            .foregroundColor(ArborStyle.ink)
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func leafTile(_ leaf: PhoneSnapshot.Leaf) -> some View {
        VStack(spacing: 4) {
            Spacer(minLength: 0)
            Image(systemName: "leaf.fill").font(.system(size: 22)).foregroundColor(ArborStyle.done).accessibilityHidden(true)
            ArborStyle.eyebrow(leaf.eyebrow)
            Text(leaf.text)
                .font(.system(size: 15, weight: .semibold))
                .foregroundColor(ArborStyle.ink)
                .multilineTextAlignment(.center)
                .lineLimit(3)
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 20).fill(ArborStyle.tile))
        .accessibilityElement(children: .combine)
    }

    private func ask(_ q: PhoneSnapshot.Question, _ s: PhoneSnapshot, compact: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ArborStyle.eyebrow(q.eyebrow)
            Text(q.text)
                .font(.system(size: compact ? 15 : 17, design: .serif))
                .foregroundColor(ArborStyle.ink)
                .lineLimit(2)
            Spacer(minLength: 0)
            if PhoneStore.answered(questionId: q.id, day: s.day) {
                Text(s.labels.kept).font(.system(size: 13)).foregroundColor(ArborStyle.secondary).lineLimit(2)
            } else {
                HStack(spacing: 4) {
                    ForEach(q.answers, id: \.id) { a in
                        AnswerButton(kind: q.kind, questionId: q.id, day: s.day, answer: a)
                    }
                }
            }
        }
        .padding(compact ? 0 : 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 20).fill(compact ? Color.clear : ArborStyle.tile))
    }
}

struct TonightWidget: Widget {
    let kind = "ArborTonightWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: TonightProvider()) { entry in
            TonightWidgetView(entry: entry)
        }
        .configurationDisplayName(NSLocalizedString("widget.name", value: "Arbor tonight", comment: "H28 widget name"))
        .description(NSLocalizedString("widget.description", value: "Tonight’s one-tap question and the newest leaf. Answer without opening Arbor.", comment: "H28 widget description"))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
