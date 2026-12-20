package autos.riic.lite;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Only the system document picker can grant access to a file. */
final class Documents {
    private static final int OPEN = 41, SAVE = 42;
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private static final int MAX_BASE64 = 4 * ((MAX_BYTES + 2) / 3);
    private final ArrayDeque<Export> queue = new ArrayDeque<>();
    private final Activity activity;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private ValueCallback<Uri[]> upload;
    private boolean saving;
    private int queuedChars;

    Documents(Activity activity) { this.activity = activity; }

    private void toast(int message) {
        if (!activity.isDestroyed()) Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
    }

    void pick(ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (upload != null || saving) {
            callback.onReceiveValue(null);
            return;
        }
        upload = callback;
        // Some phone providers label JSON as text/plain or application/octet-stream.
        String[] types = params.getAcceptTypes();
        String type = types.length == 1 && types[0].startsWith("image/") ? "image/*" : "*/*";
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try {
            activity.startActivityForResult(intent, OPEN);
        } catch (ActivityNotFoundException | SecurityException e) {
            toast(R.string.picker_error);
            result(OPEN, null);
        }
    }

    private static Uri[] selected(Intent data) {
        if (data == null) return null;
        ArrayList<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                Uri uri = data.getClipData().getItemAt(i).getUri();
                if (isDocument(uri)) uris.add(uri);
            }
        } else if (isDocument(data.getData())) uris.add(data.getData());
        return uris.isEmpty() ? null : uris.toArray(new Uri[0]);
    }

    private static boolean isDocument(Uri uri) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null;
    }

    private static String mime(String name) {
        int dot = name.lastIndexOf('.');
        if (dot <= 0) return null;
        switch (name.substring(dot + 1).toLowerCase(Locale.ROOT)) {
            case "json": return "application/json";
            case "csv": return "text/csv";
            case "txt": return "text/plain";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            default: return null;
        }
    }

    void offer(String message) {
        if ("!size".equals(message)) { toast(R.string.oversize); return; }
        int split = message == null ? -1 : message.indexOf('\n');
        if (split < 1 || split > 240) { toast(R.string.save_error); return; }
        int length = message.length() - split - 1;
        if (length > MAX_BASE64) { toast(R.string.oversize); return; }
        if (queuedChars + length > 2 * MAX_BASE64 || queue.size() >= 16) {
            toast(R.string.queue_full);
            return;
        }
        String name = message.substring(0, split).trim()
                .replaceAll("[\\p{Cntrl}\\p{Cf}/\\\\:*?\"<>|]", "_");
        String type = mime(name);
        if (type == null) { toast(R.string.save_error); return; }
        queue.add(new Export(name, type, message.substring(split + 1)));
        queuedChars += length;
        next();
    }

    private void next() {
        if (saving || upload != null || queue.isEmpty() || activity.isDestroyed()) return;
        Export file = queue.peek();
        saving = true;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(file.type).putExtra(Intent.EXTRA_TITLE, file.name);
        try {
            activity.startActivityForResult(intent, SAVE);
        } catch (ActivityNotFoundException | SecurityException e) {
            queue.clear();
            queuedChars = 0;
            saving = false;
            toast(R.string.picker_error);
        }
    }

    void result(int request, Intent data) {
        if (request == OPEN && upload != null) {
            ValueCallback<Uri[]> callback = upload;
            upload = null;
            callback.onReceiveValue(selected(data));
            next();
        } else if (request == SAVE && saving && !queue.isEmpty()) {
            Export file = queue.remove();
            Uri uri = data == null ? null : data.getData();
            if (!isDocument(uri)) {
                complete(file, 0);
                return;
            }
            io.execute(() -> {
                try {
                    byte[] bytes = Base64.decode(file.payload, Base64.NO_WRAP);
                    if (bytes.length > MAX_BYTES) throw new IOException();
                    try (OutputStream stream = activity.getContentResolver().openOutputStream(uri, "wt")) {
                        if (stream == null) throw new IOException();
                        stream.write(bytes);
                    }
                    activity.runOnUiThread(() -> complete(file, R.string.saved));
                } catch (IOException | RuntimeException e) {
                    activity.runOnUiThread(() -> complete(file, R.string.save_error));
                }
            });
        }
    }

    private void complete(Export file, int message) {
        queuedChars -= file.payload.length();
        saving = false;
        if (message != 0) toast(message);
        next();
    }

    void release() {
        if (upload != null) upload.onReceiveValue(null);
        upload = null;
        queue.clear();
        io.shutdown();
    }

    private static final class Export {
        final String name, type, payload;
        Export(String name, String type, String payload) {
            this.name = name;
            this.type = type;
            this.payload = payload;
        }
    }
}
