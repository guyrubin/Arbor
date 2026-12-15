import UIKit
import UniformTypeIdentifiers

/// The system sheet never previews the source text or opens the containing
/// app. The parent explicitly stages one draft, then opens Arbor themselves.
final class ShareViewController: UIViewController {
    private let heading = UILabel()
    private let status = UILabel()
    private let primary = UIButton(type: .system)
    private let cancel = UIButton(type: .system)
    private var ticket: UUID?
    private var pending: UUID?
    private var provider: NSItemProvider?
    private var type: UTType?
    private var finished = false

    private func copy(_ key: String) -> String { NSLocalizedString(key, comment: "") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        heading.text = copy("title")
        heading.font = .preferredFont(forTextStyle: .title2)
        heading.accessibilityTraits.insert(.header)
        status.font = .preferredFont(forTextStyle: .body)
        status.textColor = .secondaryLabel
        for label in [heading, status] {
            label.adjustsFontForContentSizeCategory = true
            label.numberOfLines = 0
            label.textAlignment = .natural
        }
        primary.configuration = .filled()
        cancel.configuration = .plain()
        for button in [primary, cancel] {
            button.heightAnchor.constraint(greaterThanOrEqualToConstant: 48).isActive = true
            button.titleLabel?.numberOfLines = 0
            button.titleLabel?.adjustsFontForContentSizeCategory = true
        }
        primary.addTarget(self, action: #selector(prepareDraft), for: .touchUpInside)
        cancel.addTarget(self, action: #selector(closeSheet), for: .touchUpInside)
        let scroll = UIScrollView()
        let stack = UIStackView(arrangedSubviews: [heading, status, primary, cancel])
        stack.axis = .vertical
        stack.spacing = 16
        view.addSubview(scroll)
        scroll.addSubview(stack)
        scroll.translatesAutoresizingMaskIntoConstraints = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        let safe = view.safeAreaLayoutGuide
        let content = scroll.contentLayoutGuide
        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: safe.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            scroll.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            stack.topAnchor.constraint(equalTo: content.topAnchor, constant: 24),
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -24),
            stack.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: -24),
            stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -48)
        ])
        preferredContentSize = CGSize(width: 420, height: 340)
        inspect()
    }

    override func viewWillDisappear(_ animated: Bool) {
        pending = nil // A late attachment cannot stage after interactive dismissal.
        super.viewWillDisappear(animated)
    }

    private func show(_ key: String, action: String? = nil) {
        status.text = copy(key)
        primary.isHidden = action == nil
        primary.setTitle(action.map { copy($0) }, for: .normal)
        cancel.setTitle(copy(finished ? "done" : "cancel"), for: .normal)
        if view.window != nil { UIAccessibility.post(notification: .layoutChanged, argument: status) }
    }

    private func inspect() {
        guard let store = KeepHandoff.shared else { show("unavailable"); return }
        guard let items = extensionContext?.inputItems as? [NSExtensionItem],
              items.count == 1, let attachments = items.first?.attachments,
              attachments.count == 1, let source = attachments.first,
              !source.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier),
              !source.hasItemConformingToTypeIdentifier(UTType.image.identifier)
        else { show("unsupported"); return }
        if source.hasItemConformingToTypeIdentifier(UTType.url.identifier) { type = .url }
        else if source.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) { type = .plainText }
        else { show("unsupported"); return }
        provider = source
        do {
            ticket = try store.ticket()
            show("explain", action: "prepare")
        } catch KeepHandoff.Failure.noParent { show("signIn") }
        catch { show("failure", action: "retry") }
    }

    @objc private func prepareDraft() {
        guard pending == nil, !finished else { return }
        guard let ticket, let provider, let type else { inspect(); return }
        let attempt = UUID()
        pending = attempt
        show("working")
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
            guard let self, self.pending == attempt else { return }
            self.pending = nil
            self.show("failure", action: "retry")
        }
        provider.loadItem(forTypeIdentifier: type.identifier, options: nil) { [weak self] item, error in
            DispatchQueue.main.async {
                guard let self, self.pending == attempt else { return }
                self.pending = nil
                guard error == nil, let store = KeepHandoff.shared else {
                    self.show("failure", action: "retry")
                    return
                }
                do {
                    let words: String
                    if type == .url, let url = item as? URL { words = try KeepHandoff.link(url) }
                    else if type == .plainText, let text = item as? String { words = text }
                    else { throw KeepHandoff.Failure.unsupported }
                    try store.stage(words, ticket: ticket)
                    self.finished = true
                    self.show("ready")
                } catch KeepHandoff.Failure.occupied { self.show("occupied") }
                catch KeepHandoff.Failure.unsupported { self.show("unsupported") }
                catch KeepHandoff.Failure.noParent { self.show("signIn") }
                catch { self.show("failure", action: "retry") }
            }
        }
    }

    @objc private func closeSheet() {
        pending = nil
        if finished { extensionContext?.completeRequest(returningItems: nil, completionHandler: nil) }
        else { extensionContext?.cancelRequest(withError: CocoaError(.userCancelled)) }
    }
}
