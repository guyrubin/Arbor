import Foundation

/// Run on a disposable temporary directory, with no App Group or account.
@main
enum KeepHandoffTests {
    static func denied<T>(_ work: () throws -> T, _ expected: KeepHandoff.Failure) throws {
        do {
            _ = try work()
            fatalError("Unexpected success")
        } catch let e as KeepHandoff.Failure {
            precondition(e == expected)
        }
    }

    static func main() throws {
        let fm = FileManager.default
        let folder = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? fm.removeItem(at: folder) }
        var now = Date(timeIntervalSince1970: 1_800_000_000)
        let app = KeepHandoff(directory: folder, clock: { now })
        let sheet = KeepHandoff(directory: folder, clock: { now })
        let a = "synthetic-A", b = "synthetic-B"
        let value = "טיול ביום שלישי\nTrip Tuesday"
        let file = folder.appendingPathComponent("draft.json")

        try denied({ try sheet.ticket() }, .noParent)
        try denied({ try sheet.stage(value, ticket: UUID()) }, .noParent)
        try denied({ try KeepHandoff.words("\u{202E}\n \t") }, .unsupported)
        try denied({ try KeepHandoff.words(String(repeating: "😀", count: 2001)) }, .unsupported)
        let valid = try KeepHandoff.link(URL(string: "https://example.org/notice")!)
        precondition(valid == "https://example.org/notice")
        for raw in ["file:///fixture", "arbor://keep/voice", "https://name:pass@example.org/"] {
            try denied({ try KeepHandoff.link(URL(string: raw)!) }, .unsupported)
        }

        try app.retainOnly(owner: a)
        try denied({ try sheet.ticket() }, .noParent) // Onboarding never enables the sheet.
        _ = try app.bind(owner: a)
        let oldLease = try sheet.ticket()
        try sheet.stage(value, ticket: oldLease)
        try app.retainOnly(owner: b) // Switch without a mounted family view.
        precondition(!fm.fileExists(atPath: file.path))
        try denied({ try sheet.ticket() }, .noParent)
        try denied({ try sheet.stage(value, ticket: oldLease) }, .noParent)
        let back = try app.bind(owner: a)
        precondition(back == nil)

        let ticket = try sheet.ticket()
        try sheet.stage("  \u{202E}טיול ביום שלישי\r\nTrip Tuesday ", ticket: ticket)
        let first = try app.bind(owner: a)!
        precondition(first.text == value)
        now.addTimeInterval(15)
        try sheet.stage(value, ticket: ticket)
        try denied({ try sheet.stage("Another notice", ticket: ticket) }, .occupied)
        let restarted = KeepHandoff(directory: folder, clock: { now })
        try restarted.retainOnly(owner: a) // A cold launch by the same parent keeps the draft.
        let recovered = try restarted.bind(owner: a)
        precondition(recovered == first)
        try restarted.acknowledge(owner: b, id: first.id)
        try restarted.acknowledge(owner: a, id: UUID())
        let stillHeld = try restarted.bind(owner: a)
        precondition(stillHeld == first)
        try app.acknowledge(owner: a, id: first.id)
        try app.acknowledge(owner: a, id: first.id)
        try denied({ try sheet.stage(value, ticket: ticket) }, .noParent)
        let gone = try app.bind(owner: a)
        precondition(gone == nil)

        let second = try sheet.ticket()
        try sheet.stage(value, ticket: second)
        let other = try app.bind(owner: b)
        precondition(other == nil)
        try denied({ try sheet.stage(value, ticket: second) }, .noParent)
        let beforeSignOut = try sheet.ticket()
        try sheet.stage(value, ticket: beforeSignOut)
        try app.clear()
        try app.clear()
        precondition(!fm.fileExists(atPath: file.path))
        _ = try app.bind(owner: b)
        try denied({ try sheet.stage(value, ticket: beforeSignOut) }, .noParent)

        try sheet.stage(value, ticket: sheet.ticket())
        now.addTimeInterval(100)
        _ = try app.bind(owner: b) // A fresh session never extends draft TTL.
        now.addTimeInterval(KeepHandoff.lifetime - 100)
        let expired = try app.bind(owner: b)
        precondition(expired == nil)
        now.addTimeInterval(KeepHandoff.lifetime)
        try denied({ try sheet.ticket() }, .noParent)
        _ = try app.bind(owner: a)
        try sheet.stage(value, ticket: sheet.ticket())
        now.addTimeInterval(-1)
        try denied({ try sheet.ticket() }, .noParent)
        _ = try app.bind(owner: a)
        now.addTimeInterval(KeepHandoff.lifetime - 1)
        try sheet.stage(value, ticket: sheet.ticket())
        now.addTimeInterval(2)
        try denied({ try sheet.ticket() }, .noParent)
        let recent = try app.bind(owner: a)
        precondition(recent?.text == value)
        try Data("broken".utf8).write(to: file)
        try denied({ try app.bind(owner: a) }, .invalid)
        precondition(!fm.fileExists(atPath: file.path))
        print("KeepHandoff passed • input bounds, owner isolation, cancellation, expiry, replay, recovery, purge and corrupt data")
    }
}
