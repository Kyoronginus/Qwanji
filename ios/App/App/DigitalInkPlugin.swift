import Foundation
import Capacitor
import MLKitCommon
import MLKitDigitalInkRecognition

@objc(DigitalInkPlugin)
public class DigitalInkPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DigitalInkPlugin"
    public let jsName = "DigitalInk"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ensureModel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
    ]

    private static let defaultLang = "ja"
    private var currentLanguageTag: String?
    private var currentModel: DigitalInkRecognitionModel?
    private var recognizer: DigitalInkRecognizer?

    private func getOrBuildModel(languageTag: String) throws -> DigitalInkRecognitionModel {
        if let currentModel, currentLanguageTag == languageTag {
            return currentModel
        }
        let modelId = try DigitalInkRecognitionModelIdentifier.from(languageTag: languageTag)
        let model = DigitalInkRecognitionModel(modelIdentifier: modelId)
        currentLanguageTag = languageTag
        currentModel = model
        recognizer = nil
        return model
    }

    private func getOrCreateRecognizer(for model: DigitalInkRecognitionModel) -> DigitalInkRecognizer {
        if let recognizer {
            return recognizer
        }
        let options = DigitalInkRecognizerOptions(model: model)
        let client = DigitalInkRecognizer.digitalInkRecognizer(options: options)
        recognizer = client
        return client
    }

    @objc func ensureModel(_ call: CAPPluginCall) {
        let languageTag = call.getString("languageTag") ?? Self.defaultLang
        let model: DigitalInkRecognitionModel
        do {
            model = try getOrBuildModel(languageTag: languageTag)
        } catch {
            call.reject("Invalid language tag: \(error.localizedDescription)", nil, error)
            return
        }

        let modelManager = ModelManager.modelManager()
        if modelManager.isModelDownloaded(model) {
            _ = getOrCreateRecognizer(for: model)
            call.resolve(["downloaded": true])
            return
        }

        var successObserver: NSObjectProtocol?
        var failObserver: NSObjectProtocol?

        let cleanup = {
            if let obs = successObserver {
                NotificationCenter.default.removeObserver(obs)
                successObserver = nil
            }
            if let obs = failObserver {
                NotificationCenter.default.removeObserver(obs)
                failObserver = nil
            }
        }

        successObserver = NotificationCenter.default.addObserver(
            forName: .mlkitModelDownloadDidSucceed,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard
                let remoteModel = notification.userInfo?[ModelDownloadUserInfoKey.remoteModel] as? DigitalInkRecognitionModel,
                remoteModel == model
            else { return }
            cleanup()
            _ = self?.getOrCreateRecognizer(for: model)
            call.resolve(["downloaded": true])
        }

        failObserver = NotificationCenter.default.addObserver(
            forName: .mlkitModelDownloadDidFail,
            object: nil,
            queue: .main
        ) { notification in
            guard
                let remoteModel = notification.userInfo?[ModelDownloadUserInfoKey.remoteModel] as? DigitalInkRecognitionModel,
                remoteModel == model
            else { return }
            cleanup()
            let err = notification.userInfo?[ModelDownloadUserInfoKey.error] as? Error
            call.reject("Model download failed: \(err?.localizedDescription ?? "Unknown error")", nil, err)
        }

        let conditions = ModelDownloadConditions(
            allowsCellularAccess: true,
            allowsBackgroundDownloading: true
        )
        _ = modelManager.download(model, conditions: conditions)
    }

    @objc func recognize(_ call: CAPPluginCall) {
        guard let strokesRaw = call.getArray("strokes") as? [[[String: Any]]], !strokesRaw.isEmpty else {
            call.resolve(["candidates": []])
            return
        }

        let width = call.getFloat("width") ?? 300
        let height = call.getFloat("height") ?? 300
        let languageTag = call.getString("languageTag") ?? Self.defaultLang

        let model: DigitalInkRecognitionModel
        do {
            model = try getOrBuildModel(languageTag: languageTag)
        } catch {
            call.reject("Invalid language tag: \(error.localizedDescription)", nil, error)
            return
        }

        var inkStrokes: [Stroke] = []
        inkStrokes.reserveCapacity(strokesRaw.count)

        for strokeJson in strokesRaw {
            if strokeJson.isEmpty { continue }
            var points: [StrokePoint] = []
            points.reserveCapacity(strokeJson.count)
            for pt in strokeJson {
                guard
                    let xNum = pt["x"] as? NSNumber,
                    let yNum = pt["y"] as? NSNumber
                else { continue }
                let x = xNum.floatValue
                let y = yNum.floatValue
                if let tNum = pt["t"] as? NSNumber {
                    points.append(StrokePoint(x: x, y: y, t: tNum.intValue))
                } else {
                    points.append(StrokePoint(x: x, y: y))
                }
            }
            if !points.isEmpty {
                inkStrokes.append(Stroke(points: points))
            }
        }

        if inkStrokes.isEmpty {
            call.resolve(["candidates": []])
            return
        }

        let ink = Ink(strokes: inkStrokes)
        let writingArea = WritingArea(width: width, height: height)
        let context = DigitalInkRecognitionContext(preContext: "", writingArea: writingArea)

        let client = getOrCreateRecognizer(for: model)
        client.recognize(ink: ink, context: context) { result, error in
            if let error {
                call.reject("Recognition failed: \(error.localizedDescription)", nil, error)
                return
            }
            let candidates: [[String: Any]] = (result?.candidates ?? []).map { candidate in
                var item: [String: Any] = ["text": candidate.text]
                if let score = candidate.score {
                    item["score"] = score.doubleValue
                }
                return item
            }
            call.resolve(["candidates": candidates])
        }
    }
}
