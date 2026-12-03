import UIKit
import Capacitor
import AppIntents

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

// MARK: - H30 Keep by voice assistant (Siri App Shortcuts)

/// "Hey Siri, keep in Arbor" → Siri asks what to keep → the words open Arbor's keep route,
/// arbor://keep/voice?text=… (or /plan for the family plan). Arbor receives text only, never
/// the voice. The web app (lib/keepInbound.ts, components/keep/KeepHeardSheet.tsx) shows the
/// words as heard, in pencil, until the parent taps Keep; never while Kid Mode is open, and
/// only when the switch in Settings › On your phone (H32 voiceAssistant) is on.
/// Lives in this file because it is already in the App target (a new file needs Xcode).
/// AppIntents is weak-linked (OTHER_LDFLAGS) so iOS 15 still launches without it.
enum ArborKeepLink {
    /// The same cap as the web paste box (KEEP_TEXT_MAX).
    static let maxCharacters = 4000

    static func url(route: String, words: String) -> URL? {
        var components = URLComponents()
        components.scheme = "arbor"
        components.host = "keep"
        components.path = "/" + route
        components.queryItems = [URLQueryItem(name: "text", value: String(words.prefix(maxCharacters)))]
        return components.url
    }

    @MainActor
    static func open(route: String, words: String) {
        let trimmed = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, let url = url(route: route, words: trimmed) else { return }
        // The same path as a tapped arbor:// link: Capacitor's App plugin reports it as appUrlOpen.
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url, options: [:])
    }
}

@available(iOS 16.0, *)
struct KeepInArborIntent: AppIntent {
    static var title: LocalizedStringResource = "Keep in Arbor"
    static var description = IntentDescription("Keep a moment in your own words. It waits in pencil in Arbor until you keep it.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "What happened", requestValueDialog: IntentDialog("What would you like to keep?"))
    var words: String

    @MainActor
    func perform() async throws -> some IntentResult {
        ArborKeepLink.open(route: "voice", words: words)
        return .result()
    }
}

@available(iOS 16.0, *)
struct AddToFamilyPlanIntent: AppIntent {
    static var title: LocalizedStringResource = "Add to the family plan"
    static var description = IntentDescription("Say a date or a thing to bring. Arbor reads it into the family plan in pencil; nothing joins until you keep it.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "What to add", requestValueDialog: IntentDialog("What should go in the family plan?"))
    var words: String

    @MainActor
    func perform() async throws -> some IntentResult {
        ArborKeepLink.open(route: "plan", words: words)
        return .result()
    }
}

@available(iOS 16.0, *)
struct ArborAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: KeepInArborIntent(),
            phrases: [
                "Keep in \(.applicationName)",
                "Keep a moment in \(.applicationName)",
            ]
        )
        AppShortcut(
            intent: AddToFamilyPlanIntent(),
            phrases: [
                "Add to the family plan in \(.applicationName)",
            ]
        )
    }
}
