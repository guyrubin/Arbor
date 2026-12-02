import UIKit
import Capacitor

/// H27/H28 — registers Arbor's own ArborPhone plugin with the bridge. Main.storyboard's
/// view controller class changes from CAPBridgeViewController to this one (module App)
/// when the widget extension is added (app/MOBILE.md "Lock screen and widgets").
class ArborBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ArborPhonePlugin())
    }
}
