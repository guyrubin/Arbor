import Capacitor
import CryptoKit
import WebKit

/// Use WebKit's scoped reply channel so no message content is ever placed in
/// a launch URL, notification, JS source string or Capacitor diagnostic log.
final class KeepBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let store = KeepHandoff.shared,
              let plugins = Bundle.main.builtInPlugInsURL,
              FileManager.default.fileExists(atPath: plugins.appendingPathComponent("KeepToArbor.appex").path)
        else { return }
        webView?.configuration.userContentController.addScriptMessageHandler(
            KeepBridge(store), contentWorld: .page, name: "arborKeep"
        )
    }
}

private final class KeepBridge: NSObject, WKScriptMessageHandlerWithReply {
    private let store: KeepHandoff
    init(_ store: KeepHandoff) { self.store = store }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let frame = message.frameInfo
        guard frame.isMainFrame, frame.securityOrigin.protocol == "capacitor",
              frame.securityOrigin.host == "localhost", frame.securityOrigin.port == 0,
              let request = message.body as? [String: String], let action = request["action"]
        else { replyHandler(nil, "Unavailable"); return }
        do {
            if action == "clear" {
                try store.clear()
            } else {
                guard let uid = request["uid"], !uid.isEmpty, uid.utf8.count <= 512 else {
                    throw KeepHandoff.Failure.noParent
                }
                let owner = Data(SHA256.hash(data: Data(uid.utf8))).base64EncodedString()
                switch action {
                case "check":
                    try store.retainOnly(owner: owner)
                case "sync":
                    if let draft = try store.bind(owner: owner) {
                        replyHandler(["id": draft.id.uuidString, "text": draft.text,
                                      "at": draft.created.timeIntervalSince1970 * 1000], nil)
                        return
                    }
                case "ack":
                    guard let id = UUID(uuidString: request["id"] ?? "") else { throw KeepHandoff.Failure.invalid }
                    try store.acknowledge(owner: owner, id: id)
                default: throw KeepHandoff.Failure.invalid
                }
            }
            replyHandler(["ok": true], nil)
        } catch {
            replyHandler(nil, "Keep unavailable")
        }
    }
}
