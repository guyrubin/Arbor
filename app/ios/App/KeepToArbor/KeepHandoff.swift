import Foundation
#if canImport(Darwin)
import Darwin
#else
import Glibc
#endif

/// Shared by App and KeepToArbor only. A share is an expiring draft, never
/// an instruction to open a URL, contact a provider, or write a family record.
struct KeepHandoff {
    static let lifetime: TimeInterval = 30 * 60
    static let maxLength = 4000 // UTF-16 units, same as the Family review field.
    let directory: URL
    var clock: () -> Date = Date.init

    #if os(iOS)
    static var shared: KeepHandoff? {
        guard let root = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: "group.com.arborparenting.app.keep"
        ) else { return nil }
        return KeepHandoff(directory: root.appendingPathComponent("Library/Caches/KeepToArbor", isDirectory: true))
    }
    #endif

    struct Draft: Codable, Equatable {
        let id: UUID
        let text: String
        let created: Date
    }

    private struct Slot: Codable, Equatable {
        let owner: String   // Digest only. Never a child, name, email or raw uid.
        var ticket: UUID    // Rotates across account, switch and erase boundaries.
        var enabledAt: Date
        var draft: Draft?
    }

    enum Failure: Error { case busy, noParent, unsupported, occupied, invalid }

    static func words(_ raw: String) throws -> String {
        guard raw.utf16.count <= maxLength else { throw Failure.unsupported }
        let stripped = raw.replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .replacingOccurrences(of: #"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\u200E\u200F\u202A-\u202E\u2066-\u2069]"#,
                                  with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard !stripped.isEmpty else { throw Failure.unsupported }
        return stripped
    }

    static func link(_ url: URL) throws -> String {
        guard let scheme = url.scheme?.lowercased(), ["https", "http"].contains(scheme),
              url.host?.isEmpty == false, url.user == nil, url.password == nil else { throw Failure.unsupported }
        return try words(url.absoluteString)
    }

    /// Authentication can settle before profiles load. Drop a different
    /// account's lease immediately, without issuing a new one or reading
    /// the draft into the WebView during onboarding or a profile error.
    func retainOnly(owner: String) throws {
        try update { slot, _ in
            if slot?.owner != owner { slot = nil }
        }
    }

    /// Only the host may bind a signed-in adult. A read is repeatable until
    /// the matching review has mounted, so a killed WebView can recover.
    func bind(owner: String) throws -> Draft? {
        guard !owner.isEmpty else { throw Failure.noParent }
        return try update { slot, now in
            if slot?.owner != owner {
                slot = Slot(owner: owner, ticket: UUID(), enabledAt: now)
            } else {
                slot?.enabledAt = now
            }
            return slot?.draft
        }
    }

    /// Capture the current generation BEFORE the host app loads the attachment.
    func ticket() throws -> UUID {
        guard let id = try update({ slot, now -> UUID? in
            guard let slot, now.timeIntervalSince(slot.enabledAt) < Self.lifetime else { return nil }
            return slot.ticket
        }) else { throw Failure.noParent }
        return id
    }

    /// Never replace another pending message or move an in-flight share to a
    /// different adult. A repeated tap on the same text keeps the original TTL.
    func stage(_ value: String, ticket: UUID) throws {
        let text = try Self.words(value)
        try update { slot, now in
            guard slot?.ticket == ticket, let enabled = slot?.enabledAt,
                  now.timeIntervalSince(enabled) < Self.lifetime else { throw Failure.noParent }
            if let pending = slot?.draft {
                guard pending.text == text else { throw Failure.occupied }
                return
            }
            slot?.draft = Draft(id: UUID(), text: text, created: now)
        }
    }

    func acknowledge(owner: String, id: UUID) throws {
        try update { slot, _ in
            guard slot?.owner == owner, slot?.draft?.id == id else { return }
            slot?.draft = nil
            slot?.ticket = UUID() // A late duplicate provider callback cannot restage the delivered draft.
        }
    }

    func clear() throws {
        try locked { file in
            if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
        }
    }

    private func update<T>(_ body: (inout Slot?, Date) throws -> T) throws -> T {
        try locked { file in
            let fm = FileManager.default
            let now = clock()
            var slot: Slot?
            if fm.fileExists(atPath: file.path) {
                let bytes = try Data(contentsOf: file)
                guard let stored = try? JSONDecoder().decode(Slot.self, from: bytes) else {
                    try fm.removeItem(at: file)
                    throw Failure.invalid
                }
                slot = stored
                let age = now.timeIntervalSince(stored.enabledAt)
                if age < 0 { slot = nil }
                if let draft = stored.draft {
                    let elapsed = now.timeIntervalSince(draft.created)
                    if elapsed < 0 || elapsed >= Self.lifetime { slot?.draft = nil }
                }
                // A share staged near the end of the parent's lease still
                // gets its own review window, without renewing permission.
                if age >= Self.lifetime && slot?.draft == nil { slot = nil }
                // Delete stale content even when the next operation is denied.
                if slot != stored { try persist(slot, to: file) }
            }
            let before = slot
            let result = try body(&slot, now)
            if slot != before { try persist(slot, to: file) }
            return result
        }
    }

    private func persist(_ slot: Slot?, to file: URL) throws {
        guard let slot else { try FileManager.default.removeItem(at: file); return }
        let data = try JSONEncoder().encode(slot)
        #if os(iOS)
        try data.write(to: file, options: [.atomic, .completeFileProtection])
        #else
        try data.write(to: file, options: .atomic) // Command-line native tests.
        #endif
    }

    /// A separate lock inode survives the atomic rename. Termination releases
    /// the lock. A busy, unavailable or locked device never means success.
    private func locked<T>(_ body: (URL) throws -> T) throws -> T {
        var folder = directory
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        #if os(iOS)
        var settings = URLResourceValues()
        settings.isExcludedFromBackup = true
        try folder.setResourceValues(settings)
        try FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: folder.path)
        #endif
        let fd = open(folder.appendingPathComponent("access.lock").path, O_CREAT | O_RDWR, 0o600)
        guard fd >= 0 else { throw Failure.busy }
        defer { _ = close(fd) }
        guard flock(fd, LOCK_EX | LOCK_NB) == 0 else { throw Failure.busy }
        return try body(folder.appendingPathComponent("draft.json"))
    }
}
