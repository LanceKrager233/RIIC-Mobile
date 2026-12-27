package autos.riic.lite;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Imports and named documents use the system picker. Each album export requires a tap. */
final class Documents {
    private static final int OPEN = 41, FIRST_SAVE = 0x4000, LAST_SAVE = 0x7fff;
    private static final String STATE = "autos.riic.lite.pendingExports";
    // Keep staging, recovery and cleanup ordered across Activity recreation.
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private final ArrayDeque<Export> queue = new ArrayDeque<>();
    private final MainActivity activity;
    private final Path cache;
    private ValueCallback<Uri[]> upload;
    private AlertDialog chooser;
    private boolean foreground, saving, waitingForFile, restoredPicker, retained, collectingCycles;
    private int queuedChars, saveRequest = FIRST_SAVE;
    private final Runnable batchReady = () -> {
        collectingCycles = false;
        next();
    };

    Documents(MainActivity activity) {
        this.activity = activity;
        cache = activity.getCacheDir().toPath().resolve("pending-exports");
        IO.execute(() -> PendingExport.prune(cache));
    }

    // Keep filenames, payloads and destination URIs out of the Activity state.
    void saveState(Bundle out) {
        if (queue.isEmpty()) return;
        Bundle saved = new Bundle();
        ArrayList<String> ids = new ArrayList<>();
        int[] lengths = new int[queue.size()];
        for (Export file : queue) {
            lengths[ids.size()] = file.chars;
            ids.add(file.token);
        }
        Export head = queue.peek();
        saved.putStringArrayList("ids", ids);
        saved.putIntArray("lengths", lengths);
        saved.putInt("request", saveRequest);
        saved.putBoolean("waiting", waitingForFile);
        saved.putBoolean("writing", head.writing || head.destination != null);
        saved.putBoolean("albumFailed", head.albumFailed);
        saved.putBoolean("folderFailed", head.folderFailed);
        out.putBundle(STATE, saved);
        retained = true;
    }

    void restoreState(Bundle state) {
        Bundle saved = state == null ? null : state.getBundle(STATE);
        if (saved == null) return;
        ArrayList<String> ids = saved.getStringArrayList("ids");
        int[] lengths = saved.getIntArray("lengths");
        int request = saved.getInt("request");
        if (request < FIRST_SAVE || request > LAST_SAVE || !PendingExport.validQueue(ids, lengths)) {
            toast(R.string.export_interrupted);
            return;
        }
        saveRequest = request;
        restoredPicker = waitingForFile = saving = saved.getBoolean("waiting");
        for (int i = 0; i < ids.size(); i++) {
            Export file = new Export(ids.get(i), lengths[i]);
            if (i == 0) {
                file.albumFailed = saved.getBoolean("albumFailed");
                // Never replay a user-approved write after the old Activity died.
                file.interrupted = saved.getBoolean("writing");
                file.folderFailed = file.interrupted || saved.getBoolean("folderFailed");
            }
            prepare(file, null, null);
        }
    }

    void foreground(boolean active) {
        foreground = active;
        if (active) {
            retained = false;
            // A returning picker delivers its result before onResume. If Android
            // restored only our task, let the user choose again instead of hanging.
            if (restoredPicker && waitingForFile && !activity.isInMultiWindowMode()) {
                waitingForFile = saving = false;
                queue.peek().folderFailed = true;
            }
            restoredPicker = false;
            next();
        }
    }

    boolean hasPrompt() { return !queue.isEmpty() || upload != null; }

    static boolean supportsAlbum() { return Build.VERSION.SDK_INT >= 29; }

    private void toast(int message) {
        if (!activity.isDestroyed()) Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
    }

    void pick(ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (hasPrompt()) {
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
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null &&
                !uri.getAuthority().isEmpty();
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
        if (length <= 0) { toast(R.string.save_error); return; }
        if (length > PendingExport.MAX_BASE64) { toast(R.string.oversize); return; }
        if (queuedChars + length > PendingExport.MAX_QUEUE || queue.size() >= PendingExport.MAX_COUNT) {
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
        // The site emits cycle files 50–120 ms apart. Opening the system picker
        // immediately can suspend the WebView before the rest reach our queue.
        if (PendingExport.isCycle(name)) {
            View root = activity.getWindow().getDecorView();
            root.removeCallbacks(batchReady);
            collectingCycles = root.postDelayed(batchReady, 320);
        }
        prepare(new Export(PendingExport.newToken(), length), name, message.substring(split + 1));
    }

    // Finish decoding and validating before Android can create an empty target.
    private void prepare(Export file, String name, String encoded) {
        queue.add(file);
        queuedChars += file.chars;
        IO.execute(() -> {
            try {
                PendingExport ready = encoded == null ? PendingExport.recover(cache, file.token)
                        : PendingExport.stage(cache, file.token, name, encoded);
                String type = mime(ready.name);
                if (type == null || ready.encodedLength() != file.chars ||
                        (type.startsWith("image/") && !Album.matchesImage(type, ready.bytes))) {
                    throw new IOException("Bad export");
                }
                activity.runOnUiThread(() -> {
                    if (!queue.contains(file)) return;
                    file.ready = ready;
                    file.type = type;
                    next();
                });
            } catch (IOException | RuntimeException e) {
                int error = encoded != null ? R.string.export_prepare_error :
                        file.interrupted ? R.string.export_check_previous : R.string.export_interrupted;
                activity.runOnUiThread(() -> complete(file, error));
            }
        });
    }

    private void next() {
        if (!foreground || saving || collectingCycles || upload != null || queue.isEmpty()
                || activity.isFinishing() || activity.isDestroyed()) return;
        Export file = queue.peek();
        if (file.ready == null) return;
        saving = true;
        if (file.destination != null) {
            Uri uri = file.destination;
            file.destination = null;
            write(file, uri);
        } else if (file.folderFailed) {
            chooser = activity.newPrompt().setTitle(R.string.save_error)
                    .setMessage(R.string.folder_retry_hint)
                    .setPositiveButton(R.string.choose_again, (d, w) -> {
                        if (queue.peek() != file) return;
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
        String caption = "endfield-schedule.png".equals(file.ready.name)
                ? activity.getString(R.string.endfield_image_name) : ExportNames.caption(file.ready.name);
        ((TextView) panel.findViewById(R.id.image_name)).setText(caption);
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
                .setType(file.type).putExtra(Intent.EXTRA_TITLE, file.ready.name);
        try {
            // A delayed result from an earlier file or retry cannot claim this one.
            saveRequest = saveRequest == LAST_SAVE ? FIRST_SAVE : saveRequest + 1;
            waitingForFile = true;
            activity.startActivityForResult(intent, saveRequest);
        } catch (ActivityNotFoundException | SecurityException e) {
            waitingForFile = false;
            file.folderFailed = true;
            saving = false;
            next();
        }
    }

    void result(int request, Intent data) {
        if (request == OPEN) {
            if (upload == null) {
                // A file input belongs to the original WebView only. Do not
                // replay its URI into a new page after Android reclaims it.
                if (data != null) toast(R.string.import_interrupted);
                return;
            }
            ValueCallback<Uri[]> callback = upload;
            upload = null;
            callback.onReceiveValue(selected(data));
            next();
        } else if (request == saveRequest && waitingForFile && !queue.isEmpty()) {
            waitingForFile = false;
            Export file = queue.peek();
            if (data == null) { complete(file, 0); return; }
            // The result can arrive before the restored payload has been read.
            // Bind it to this item only, even when recovery fails or is cancelled.
            if (isDocument(data.getData())) file.destination = data.getData();
            else file.folderFailed = true;
            saving = false;
            next();
        }
    }

    /** A null destination is only passed by the explicit album button. */
    private void write(Export file, Uri uri) {
        file.writing = true;
        IO.execute(() -> {
            try {
                byte[] bytes = file.ready.bytes;
                if (uri == null) {
                    Album.save(activity.getContentResolver(), activity.getString(R.string.album_name),
                            file.ready.name, file.type, bytes);
                } else {
                    try (OutputStream stream = activity.getContentResolver().openOutputStream(uri, "wt")) {
                        if (stream == null) throw new IOException();
                        stream.write(bytes);
                    }
                }
                PendingExport.discard(cache, file.token);
                activity.runOnUiThread(() -> complete(file,
                        uri == null ? R.string.album_saved : R.string.saved));
            } catch (IOException | RuntimeException e) {
                activity.runOnUiThread(() -> {
                    if (queue.peek() != file) return;
                    // Keep the original payload available for a retry or a different destination.
                    file.writing = false;
                    file.albumFailed = uri == null;
                    file.folderFailed = uri != null;
                    saving = false;
                    next();
                });
            }
        });
    }

    private void complete(Export file, int message) {
        boolean first = queue.peek() == file;
        if (!queue.remove(file)) return;
        queuedChars -= file.chars;
        if (first) waitingForFile = saving = false;
        if (!file.writing) IO.execute(() -> PendingExport.discard(cache, file.token));
        if (message != 0) toast(message);
        next();
    }

    void release() {
        foreground = false;
        activity.getWindow().getDecorView().removeCallbacks(batchReady);
        if (chooser != null) chooser.dismiss();
        chooser = null;
        if (upload != null) upload.onReceiveValue(null);
        upload = null;
        if (!retained || activity.isFinishing()) {
            for (Export file : queue) IO.execute(() -> PendingExport.discard(cache, file.token));
        }
        queue.clear();
    }

    private static final class Export {
        final String token;
        final int chars;
        PendingExport ready;
        String type;
        Uri destination;
        boolean albumFailed, folderFailed, writing, interrupted;
        Export(String token, int chars) {
            this.token = token;
            this.chars = chars;
        }
    }
}
