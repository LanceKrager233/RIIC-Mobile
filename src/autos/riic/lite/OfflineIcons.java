package autos.riic.lite;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Opt-in offline icon bundle served from APK assets when request versions match. */
final class OfflineIcons {
    static final String SETTINGS = "riic-mobile://icons/settings";
    private static final String MANIFEST = "icons/manifest.tsv";
    private static final Map<String, String> HEADERS;
    static {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "public, max-age=31536000, immutable");
        headers.put("Access-Control-Allow-Origin", "https://riic.autos");
        HEADERS = Collections.unmodifiableMap(headers);
    }

    private final MainActivity app;
    private final AssetManager assets;
    private final SharedPreferences prefs;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private volatile Map<String, IconManifest.Entry> manifest = Collections.emptyMap();
    private volatile boolean asked, enabled;
    private boolean foreground, closed;
    private AlertDialog dialog;

    OfflineIcons(MainActivity app) {
        this.app = app;
        this.assets = app.getAssets();
        this.prefs = app.getSharedPreferences("offline_icons", Context.MODE_PRIVATE);
        this.asked = prefs.getBoolean("asked", false);
        this.enabled = prefs.getBoolean("enabled", false);
    }

    void prepare(Runnable ready) {
        io.execute(() -> {
            Map<String, IconManifest.Entry> loaded = Collections.emptyMap();
            try (InputStream input = assets.open(MANIFEST)) {
                loaded = IconManifest.parse(input);
            } catch (IOException ignored) {
                // Builds without synced icons remain functional with online preloading.
            }
            manifest = loaded;
            app.runOnUiThread(() -> {
                if (!closed) ready.run();
            });
        });
    }

    boolean hasBundle() { return !manifest.isEmpty(); }
    String status() { return !hasBundle() ? "unavailable" : enabled ? "on" : "off"; }

    void foreground(boolean value) { foreground = value; }

    WebResourceResponse intercept(WebResourceRequest req) {
        if (!enabled || closed || !"GET".equalsIgnoreCase(req.getMethod())) return null;
        Map<String, IconManifest.Entry> entries = manifest;
        if (entries.isEmpty()) return null;
        Uri uri = req.getUrl();
        if (!MainActivity.isTrustedUri(uri)) return null;
        IconManifest.Match hit = IconManifest.match(entries, uri.getPath(), uri.getEncodedQuery());
        if (hit == null) return null;
        try {
            InputStream stream = assets.open(hit.assetPath);
            return new WebResourceResponse(hit.mimeType, null, 200, "OK", HEADERS, stream);
        } catch (IOException missing) {
            return null;
        }
    }

    void maybeAsk(Runnable changed, boolean busy) {
        if (closed || !foreground || !hasBundle() || asked || busy || dialog != null || app.isFinishing()) return;
        openPrompt(true, changed);
    }

    void show(Runnable changed) {
        if (closed || !foreground || dialog != null || app.isFinishing()) return;
        if (!hasBundle()) {
            dialog = new AlertDialog.Builder(app)
                    .setTitle(R.string.offline_icons_title)
                    .setMessage(R.string.offline_icons_unavailable)
                    .setPositiveButton(android.R.string.ok, null)
                    .setOnDismissListener(ignored -> dialog = null)
                    .show();
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(app.getColor(R.color.ink));
            return;
        }
        openPrompt(false, changed);
    }

    private void openPrompt(boolean initialConsent, Runnable changed) {
        boolean disabling = !initialConsent && enabled;
        AlertDialog.Builder builder = new AlertDialog.Builder(app)
                .setTitle(R.string.offline_icons_title)
                .setMessage(app.getString(R.string.offline_icons_details, manifest.size()))
                .setNegativeButton(initialConsent ? R.string.offline_icons_later : android.R.string.cancel, (ignored, which) -> {
                    if (initialConsent) {
                        saveDecision(false);
                        changed.run();
                    }
                })
                .setPositiveButton(disabling ? R.string.offline_icons_disable : R.string.offline_icons_enable, (ignored, which) -> {
                    saveDecision(!disabling);
                    changed.run();
                })
                .setOnCancelListener(ignored -> {
                    if (initialConsent && !asked) {
                        saveDecision(false);
                        changed.run();
                    }
                })
                .setOnDismissListener(ignored -> dialog = null);
        dialog = builder.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(app.getColor(R.color.ink));
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setTextColor(app.getColor(R.color.muted));
    }

    private void saveDecision(boolean allow) {
        asked = true;
        enabled = allow;
        prefs.edit().putBoolean("asked", true).putBoolean("enabled", allow).apply();
    }

    void close() {
        closed = true;
        foreground = false;
        if (dialog != null) dialog.dismiss();
        io.shutdown();
    }
}
