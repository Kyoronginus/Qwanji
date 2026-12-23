package com.tohru.qwanji;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.common.MlKitException;
import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognition;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognitionModel;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognitionModelIdentifier;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognizer;
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognizerOptions;
import com.google.mlkit.vision.digitalink.recognition.Ink;
import com.google.mlkit.vision.digitalink.recognition.RecognitionContext;
import com.google.mlkit.vision.digitalink.recognition.WritingArea;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "DigitalInk")
public class DigitalInkPlugin extends Plugin {
    private static final String DEFAULT_LANG = "ja";
    private DigitalInkRecognitionModel currentModel;
    private DigitalInkRecognizer recognizer;

    private DigitalInkRecognitionModel getOrBuildModel(String languageTag) throws MlKitException {
        if (currentModel != null) {
            return currentModel;
        }
        DigitalInkRecognitionModelIdentifier modelId =
            DigitalInkRecognitionModelIdentifier.fromLanguageTag(languageTag);
        if (modelId == null) {
            throw new MlKitException("No ML Kit model for language: " + languageTag, MlKitException.NOT_FOUND);
        }
        currentModel = DigitalInkRecognitionModel.builder(modelId).build();
        return currentModel;
    }

    private DigitalInkRecognizer getOrCreateRecognizer(DigitalInkRecognitionModel model) {
        if (recognizer == null) {
            DigitalInkRecognizerOptions options = DigitalInkRecognizerOptions.builder(model).build();
            recognizer = DigitalInkRecognition.getClient(options);
        }
        return recognizer;
    }

    @PluginMethod
    public void ensureModel(PluginCall call) {
        String languageTag = call.getString("languageTag", DEFAULT_LANG);
        final DigitalInkRecognitionModel model;
        try {
            model = getOrBuildModel(languageTag);
        } catch (MlKitException e) {
            call.reject("Invalid language tag: " + e.getMessage(), e);
            return;
        }

        RemoteModelManager modelManager = RemoteModelManager.getInstance();
        modelManager
            .isModelDownloaded(model)
            .addOnSuccessListener(isDownloaded -> {
                if (Boolean.TRUE.equals(isDownloaded)) {
                    getOrCreateRecognizer(model);
                    JSObject ret = new JSObject();
                    ret.put("downloaded", true);
                    call.resolve(ret);
                } else {
                    DownloadConditions conditions = new DownloadConditions.Builder().build();
                    modelManager
                        .download(model, conditions)
                        .addOnSuccessListener(unused -> {
                            getOrCreateRecognizer(model);
                            JSObject ret = new JSObject();
                            ret.put("downloaded", true);
                            call.resolve(ret);
                        })
                        .addOnFailureListener(e ->
                            call.reject("Model download failed: " + e.getMessage(), e)
                        );
                }
            })
            .addOnFailureListener(e ->
                call.reject("Failed to check model status: " + e.getMessage(), e)
            );
    }

    @PluginMethod
    public void recognize(PluginCall call) {
        JSArray strokesArray = call.getArray("strokes");
        if (strokesArray == null || strokesArray.length() == 0) {
            JSObject ret = new JSObject();
            ret.put("candidates", new JSArray());
            call.resolve(ret);
            return;
        }

        float width = call.getFloat("width", 300f);
        float height = call.getFloat("height", 300f);
        String languageTag = call.getString("languageTag", DEFAULT_LANG);

        final DigitalInkRecognitionModel model;
        try {
            model = getOrBuildModel(languageTag);
        } catch (MlKitException e) {
            call.reject("Invalid language tag: " + e.getMessage(), e);
            return;
        }

        Ink.Builder inkBuilder = Ink.builder();
        try {
            for (int i = 0; i < strokesArray.length(); i++) {
                JSONArray strokeJson = strokesArray.getJSONArray(i);
                if (strokeJson.length() == 0) continue;
                Ink.Stroke.Builder strokeBuilder = Ink.Stroke.builder();
                for (int j = 0; j < strokeJson.length(); j++) {
                    JSONObject pt = strokeJson.getJSONObject(j);
                    float x = (float) pt.getDouble("x");
                    float y = (float) pt.getDouble("y");
                    long t = pt.optLong("t", 0L);
                    strokeBuilder.addPoint(Ink.Point.create(x, y, t));
                }
                inkBuilder.addStroke(strokeBuilder.build());
            }
        } catch (JSONException e) {
            call.reject("Invalid strokes payload: " + e.getMessage(), e);
            return;
        }

        Ink ink = inkBuilder.build();
        RecognitionContext context = RecognitionContext.builder()
            .setPreContext("")
            .setWritingArea(new WritingArea(width, height))
            .build();

        DigitalInkRecognizer client = getOrCreateRecognizer(model);
        client
            .recognize(ink, context)
            .addOnSuccessListener(result -> {
                JSArray candidates = new JSArray();
                for (var candidate : result.getCandidates()) {
                    JSObject item = new JSObject();
                    item.put("text", candidate.getText());
                    if (candidate.getScore() != null) {
                        item.put("score", candidate.getScore());
                    }
                    candidates.put(item);
                }
                JSObject ret = new JSObject();
                ret.put("candidates", candidates);
                call.resolve(ret);
            })
            .addOnFailureListener(e ->
                call.reject("Recognition failed: " + e.getMessage(), e)
            );
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) {
            recognizer.close();
            recognizer = null;
        }
        super.handleOnDestroy();
    }
}
