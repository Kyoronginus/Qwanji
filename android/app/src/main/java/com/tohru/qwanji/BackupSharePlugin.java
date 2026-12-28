package com.tohru.qwanji;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupShare")
public class BackupSharePlugin extends Plugin {

    @PluginMethod
    public void shareJsonFile(PluginCall call) {
        String rawFileName = call.getString("fileName", "qwanji-backup.json");
        String data = call.getString("data");
        String title = call.getString("title", "バックアップを保存・共有");

        if (data == null) {
            call.reject("Missing JSON data");
            return;
        }

        String safeName = rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeName.isEmpty() || safeName.startsWith(".")) {
            safeName = "qwanji-backup.json";
        }

        Context context = getContext();
        File outFile = new File(context.getCacheDir(), safeName);
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(data.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            call.reject("Failed to write backup file: " + e.getMessage(), e);
            return;
        }

        Uri uri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            outFile
        );

        Intent sendIntent = new Intent(Intent.ACTION_SEND);
        sendIntent.setType("application/json");
        sendIntent.putExtra(Intent.EXTRA_STREAM, uri);
        sendIntent.putExtra(Intent.EXTRA_SUBJECT, title);
        sendIntent.setClipData(ClipData.newRawUri(safeName, uri));
        sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

        Intent chooser = Intent.createChooser(sendIntent, title);
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }

        getActivity().runOnUiThread(() -> {
            getActivity().startActivity(chooser);
            JSObject ret = new JSObject();
            ret.put("fileName", outFile.getName());
            call.resolve(ret);
        });
    }
}
