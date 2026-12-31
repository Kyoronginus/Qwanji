import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> QwanjiViewController {
        QwanjiViewController()
    }

    public func updateUIViewController(_ vc: QwanjiViewController, context: Context) {}
}
