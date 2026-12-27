package autos.riic.lite;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Imports and named documents use the system picker. Each album export requires a tap. */
final class Documents {
    private static final int OPEN = 41, SAVE = 42;
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private static final int MAX_BASE64 = 4 * ((MAX_BYTES + 2) / 3);
    private final ArrayDeque<Export> queue = new ArrayDeque<>();
    private final MainActivity activity;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private ValueCallback<Uri[]> upload;
    private AlertDialog chooser;
    private boolean foreground, saving, waitingForFile;
    private int queuedChars;

    Documents(MainActivity activity) { this.activity = activity; }

    void foreground(boolean active) {
        foreground = active;
        if (active) next();
    }

    boolean hasPrompt() { return saving || upload != null; }

    static boolean supportsAlbum() { return Build.VERSION.SDK_INT >= 29; }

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
        if (type.startsWith("image/")) {
            name = ExportNames.localized(name, activity.getString(R.string.shift_image_name),
                    activity.getString(R.string.gacha_image_name));
        }
        queue.add(new Export(name, type, message.substring(split + 1)));
        queuedChars += length;
        next();
    }

    private void next() {
        if (!foreground || saving || upload != null || queue.isEmpty()
                || activity.isFinishing() || activity.isDestroyed()) return;
        Export file = queue.peek();
        saving = true;
        if (file.folderFailed) {
            chooser = activity.newPrompt().setTitle(R.string.save_error)
                    .setMessage(R.string.folder_retry_hint)
                    .setPositiveButton(R.string.choose_again, (d, w) -> {
                        chooser = null;
                        file.folderFailed = false;
                        chooseFile(file);
                    })
                    .setNegativeButton(android.R.string.cancel, (d, w) -> cancelRetry(file))
                    .setOnCancelListener(d -> cancelRetry(file)).show();
        } else if (supportsAlbum() && file.type.startsWith("image/")) {
            chooseImageDestination(file);
        } else {
            chooseFile(file);
        }
    }

    private void cancelRetry(Export file) {
        chooser = null;
        complete(file, 0);
    }

    private void chooseImageDestination(Export file) {
        AlertDialog.Builder builder = activity.newPrompt();
        View panel = LayoutInflater.from(builder.getContext()).inflate(R.layout.image_destination, null);
        ((TextView) panel.findViewById(R.id.image_name)).setText(ExportNames.caption(file.name));
        ((TextView) panel.findViewById(R.id.image_hint)).setText(
                activity.getString(R.string.album_hint, activity.getString(R.string.album_name)));
        if (file.albumFailed) {
            ((TextView) panel.findViewById(R.id.image_title)).setText(R.string.album_failed);
            ((TextView) panel.findViewById(R.id.image_album)).setText(R.string.album_retry);
            panel.findViewById(R.id.image_hint).setVisibility(View.GONE);
        }
        fitImageDestination(panel, file.albumFailed);
        // Reflow after the window has resized. A request made during layout can leave
        // the dialog stuck at its former height when returning to portrait.
        panel.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) ->
                v.post(() -> fitImageDestination(v, file.albumFailed)));
        AlertDialog dialog = builder.setView(panel).create();
        chooser = dialog;
        dialog.setOnCancelListener(ignored -> {
            if (chooser != dialog) return;
            chooser = null;
            complete(file, 0);
        });
        panel.findViewById(R.id.image_cancel).setOnClickListener(v -> dialog.cancel());
        View.OnClickListener select = view -> {
            if (chooser != dialog || !dialog.isShowing() || queue.peek() != file) return;
            chooser = null;
            dialog.dismiss();
            if (view.getId() == R.id.image_album) write(file, null);
            else chooseFile(file);
        };
        panel.findViewById(R.id.image_album).setOnClickListener(select);
        panel.findViewById(R.id.image_folder).setOnClickListener(select);
        dialog.show();
    }

    // The activity handles rotation in place. Keep the same queued image and dialog.
    private static void fitImageDestination(View panel, boolean failed) {
        Configuration screen = panel.getResources().getConfiguration();
        boolean wide = screen.screenWidthDp >= 480 && screen.screenHeightDp < 440;
        LinearLayout options = panel.findViewById(R.id.image_options);
        if (wide == (options.getOrientation() == LinearLayout.HORIZONTAL)) return;
        LinearLayout heading = panel.findViewById(R.id.image_heading);
        TextView name = panel.findViewById(R.id.image_name);
        boolean inline = wide && !failed;
        heading.setOrientation(inline ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        name.setGravity(inline ? Gravity.END : Gravity.START);
        name.setPaddingRelative(inline ? Math.round(12 * screen.densityDpi / 160f) : 0, 0, 0, 0);
        options.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        for (int id : new int[]{R.id.image_folder, R.id.image_cancel}) {
            View button = options.findViewById(id);
            LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) button.getLayoutParams();
            params.width = wide ? 0 : LinearLayout.LayoutParams.MATCH_PARENT;
            params.weight = wide ? (id == R.id.image_folder ? 2f : 1f) : 0f;
            button.setLayoutParams(params);
        }
    }

    private void chooseFile(Export file) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(file.type).putExtra(Intent.EXTRA_TITLE, file.name);
        try {
            waitingForFile = true;
            activity.startActivityForResult(intent, SAVE);
        } catch (ActivityNotFoundException | SecurityException e) {
            waitingForFile = false;
            file.folderFailed = true;
            saving = false;
            next();
        }
    }

    void result(int request, Intent data) {
        if (request == OPEN && upload != null) {
            ValueCallback<Uri[]> callback = upload;
            upload = null;
            callback.onReceiveValue(selected(data));
            next();
        } else if (request == SAVE && waitingForFile && !queue.isEmpty()) {
            waitingForFile = false;
            Export file = queue.peek();
            Uri uri = data == null ? null : data.getData();
            if (!isDocument(uri)) {
                complete(file, 0);
                return;
            }
            write(file, uri);
        }
    }

    /** A null destination is only passed by the explicit album button. */
    private void write(Export file, Uri uri) {
        io.execute(() -> {
            boolean writingAlbum = false;
            try {
                byte[] bytes = Base64.decode(file.payload, Base64.NO_WRAP);
                if (bytes.length > MAX_BYTES) {
                    activity.runOnUiThread(() -> complete(file, R.string.oversize));
                    return;
                }
                if (uri == null) {
                    if (!Album.matchesImage(file.type, bytes)) {
                        activity.runOnUiThread(() -> complete(file, R.string.save_error));
                        return;
                    }
                    writingAlbum = true;
                    Album.save(activity.getContentResolver(), activity.getString(R.string.album_name),
                            file.name, file.type, bytes);
                } else {
                    try (OutputStream stream = activity.getContentResolver().openOutputStream(uri, "wt")) {
                        if (stream == null) throw new IOException();
                        stream.write(bytes);
                    }
                }
                activity.runOnUiThread(() -> complete(file,
                        uri == null ? R.string.album_saved : R.string.saved));
            } catch (IOException | RuntimeException e) {
                final boolean album = writingAlbum;
                activity.runOnUiThread(() -> {
                    if (queue.peek() != file) return;
                    if (!album && uri == null) {
                        complete(file, R.string.save_error);
                        return;
                    }
                    // Keep the original payload available for a retry or a different destination.
                    file.albumFailed = album;
                    file.folderFailed = !album;
                    saving = false;
                    next();
                });
            }
        });
    }

    private void complete(Export file, int message) {
        if (queue.peek() != file) return;
        queue.remove();
        queuedChars -= file.payload.length();
        saving = false;
        if (message != 0) toast(message);
        next();
    }

    void release() {
        foreground = false;
        if (chooser != null) chooser.dismiss();
        chooser = null;
        if (upload != null) upload.onReceiveValue(null);
        upload = null;
        queue.clear();
        io.shutdown();
    }

    private static final class Export {
        final String name, type, payload;
        boolean albumFailed, folderFailed;
        Export(String name, String type, String payload) {
            this.name = name;
            this.type = type;
            this.payload = payload;
        }
    }
}
