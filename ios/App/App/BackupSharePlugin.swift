import Foundation
import UIKit
import Capacitor

@objc(BackupSharePlugin)
public class BackupSharePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackupSharePlugin"
    public let jsName = "BackupShare"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "shareJsonFile", returnType: CAPPluginReturnPromise),
    ]

    @objc func shareJsonFile(_ call: CAPPluginCall) {
        let rawFileName = call.getString("fileName") ?? "qwanji-backup.json"
        guard let data = call.getString("data") else {
            call.reject("Missing JSON data")
            return
        }

        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-")
        var safeName = String(
            rawFileName.unicodeScalars.map { allowed.contains($0) ? Character($0) : "_" }
        )
        if safeName.isEmpty || safeName.hasPrefix(".") {
            safeName = "qwanji-backup.json"
        }

        let outURL = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
        do {
            try data.write(to: outURL, atomically: true, encoding: .utf8)
        } catch {
            call.reject("Failed to write backup file: \(error.localizedDescription)", nil, error)
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.bridge?.viewController else {
                call.reject("View controller unavailable")
                return
            }

            let activityVC = UIActivityViewController(activityItems: [outURL], applicationActivities: nil)
            if let popover = activityVC.popoverPresentationController {
                popover.sourceView = presenter.view
                popover.sourceRect = CGRect(
                    x: presenter.view.bounds.midX,
                    y: presenter.view.bounds.midY,
                    width: 1,
                    height: 1
                )
                popover.permittedArrowDirections = []
            }

            presenter.present(activityVC, animated: true) {
                call.resolve(["fileName": safeName])
            }
        }
    }
}
