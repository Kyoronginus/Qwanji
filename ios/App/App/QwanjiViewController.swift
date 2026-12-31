import UIKit
import Capacitor

open class QwanjiViewController: CAPBridgeViewController, UIScribbleInteractionDelegate {
    override open func viewDidLoad() {
        super.viewDidLoad()
        if let webView {
            let scrollView = webView.scrollView
            scrollView.bounces = false
            scrollView.alwaysBounceVertical = false
            scrollView.alwaysBounceHorizontal = false
            scrollView.delaysContentTouches = false
            scrollView.panGestureRecognizer.delaysTouchesBegan = false

            webView.addInteraction(UIScribbleInteraction(delegate: self))
            scrollView.addInteraction(UIScribbleInteraction(delegate: self))
            for subview in scrollView.subviews {
                subview.addInteraction(UIScribbleInteraction(delegate: self))
            }
        }
    }

    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(DigitalInkPlugin())
        bridge?.registerPluginInstance(BackupSharePlugin())
    }

    public func scribbleInteraction(_ interaction: UIScribbleInteraction, shouldBeginAt location: CGPoint) -> Bool {
        return false
    }
}
