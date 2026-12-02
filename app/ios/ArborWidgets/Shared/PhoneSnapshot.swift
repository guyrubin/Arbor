import Foundation

/// H27/H28 — the snapshot the web app builds (src/lib/phoneSnapshot.ts) and the
/// phone's store for it, shared by the App target and the ArborWidgets extension
/// through the App Group (registered sink device:phoneSurfaces).
///
/// Every word is the snapshot's (EN or HE); nothing here names the child unless
/// the parent chose it in Settings › On your phone (off by default, D2).
public struct PhoneSnapshot: Codable, Hashable {
    public struct Bedtime: Codable, Hashable {
        public var eyebrow: String
        public var title: String
        public var sub: String
        /// Epoch ms of the family's bedtime tonight, or nil (never an invented time).
        public var bedtimeAt: Double?
        public var minutes: Int?
        /// "done" / "now" / "next": a position in tonight's plan or routine, never a grade.
        public var marks: [String]
        public var labels: [String]
        public var spoken: String
    }
    public struct Answer: Codable, Hashable {
        public var id: String
        public var label: String
    }
    public struct Question: Codable, Hashable {
        public var kind: String
        public var id: String
        public var eyebrow: String
        public var text: String
        public var answers: [Answer]
        public var lockScreen: Bool
        public var widgets: Bool
    }
    public struct Leaf: Codable, Hashable {
        public var id: String
        public var eyebrow: String
        public var text: String
    }
    public struct Labels: Codable, Hashable {
        public var kept: String
        public var minutesUnit: String
        public var toBedtime: String
        public var open: String
        public var off: String
        public var empty: String
        public var widgetName: String
        public var channelName: String
        public var channelDescription: String
    }

    public var v: Int
    public var builtAt: Double
    public var day: String
    public var lang: String
    public var dir: String
    public var lockScreenOn: Bool
    public var widgetsOn: Bool
    public var windowFrom: Double
    public var windowTo: Double
    public var bedtime: Bedtime?
    public var question: Question?
    public var leaf: Leaf?
    public var labels: Labels

    public var isRTL: Bool { dir == "rtl" }
    public var windowStart: Date { Date(timeIntervalSince1970: windowFrom / 1000) }
    public var windowEnd: Date { Date(timeIntervalSince1970: windowTo / 1000) }
    public var bedtimeDate: Date? { bedtime?.bedtimeAt.map { Date(timeIntervalSince1970: $0 / 1000) } }
    public var isToday: Bool { day == PhoneStore.dayKey(Date()) }
}

/// One tap on an answer outside the app, queued until Arbor next opens.
public struct QueuedAnswer: Codable, Hashable {
    public var kind: String
    public var questionId: String
    public var answer: String
    public var day: String
    public var at: Double
}

public enum PhoneStore {
    /// The App Group both targets carry (app/MOBILE.md "Lock screen and widgets").
    public static let appGroup = "group.com.arborparenting.app"
    static let snapshotKey = "arbor.phone.snapshot"
    static let answersKey = "arbor.phone.answers"
    static let answeredKey = "arbor.phone.answered"
    static let maxAnswers = 20

    static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

    public static func dayKey(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    public static func setSnapshot(json: String) -> Bool {
        guard let data = json.data(using: .utf8), (try? JSONDecoder().decode(PhoneSnapshot.self, from: data)) != nil else { return false }
        defaults?.set(json, forKey: snapshotKey)
        return true
    }

    public static func snapshot() -> PhoneSnapshot? {
        guard let json = defaults?.string(forKey: snapshotKey), let data = json.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(PhoneSnapshot.self, from: data)
    }

    public static func clear() {
        defaults?.removeObject(forKey: snapshotKey)
        defaults?.removeObject(forKey: answersKey)
        defaults?.removeObject(forKey: answeredKey)
    }

    public static func queue(_ answer: QueuedAnswer) {
        var list = answers()
        list.append(answer)
        if list.count > maxAnswers { list.removeFirst(list.count - maxAnswers) }
        if let data = try? JSONEncoder().encode(list) { defaults?.set(data, forKey: answersKey) }
        defaults?.set("\(answer.questionId)|\(answer.day)", forKey: answeredKey)
    }

    /// The queued answers, removed from the queue (the app applies them).
    public static func takeAnswers() -> [QueuedAnswer] {
        let list = answers()
        defaults?.removeObject(forKey: answersKey)
        return list
    }

    public static func answered(questionId: String, day: String) -> Bool {
        defaults?.string(forKey: answeredKey) == "\(questionId)|\(day)"
    }

    static func answers() -> [QueuedAnswer] {
        guard let data = defaults?.data(forKey: answersKey) else { return [] }
        return (try? JSONDecoder().decode([QueuedAnswer].self, from: data)) ?? []
    }
}
