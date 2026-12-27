package autos.riic.lite;

import android.app.AlertDialog;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.text.format.Formatter;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

/** Only the connection category crosses the WebView boundary. */
final class DeviceState {
    static final String CACHE = "riic-mobile://cache/manage";
    private final MainActivity app;
    private final ConnectivityManager manager;
    private boolean registered, measuring, closed;
    private AlertDialog dialog;

    DeviceState(MainActivity app) {
        this.app = app;
        manager = app.getSystemService(ConnectivityManager.class);
    }

    private NetworkCapabilities capabilities() {
        try {
            return manager == null ? null : manager.getNetworkCapabilities(manager.getActiveNetwork());
        } catch (RuntimeException unavailable) { return null; }
    }

    boolean connected() {
        NetworkCapabilities c = capabilities();
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    // Absence of validation alone does not mean a network is unusable.
    boolean offline() {
        try { return manager != null && manager.getActiveNetwork() == null; }
        catch (RuntimeException unknown) { return false; }
    }

    boolean wifi() {
        NetworkCapabilities c = capabilities();
        return c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                && !c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
    }

    private final ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
        private void changed() {
            app.runOnUiThread(() -> { if (registered && !closed) app.networkChanged(); });
        }
        @Override public void onCapabilitiesChanged(Network n, NetworkCapabilities c) { changed(); }
        @Override public void onLost(Network n) { changed(); }
    };

    void start() {
        if (!registered && manager != null) {
            try {
                manager.registerDefaultNetworkCallback(callback);
                registered = true;
            } catch (RuntimeException ignored) { /* Recheck on the next resume. */ }
        }
        app.networkChanged();
    }

    void stop() {
        if (!registered) return;
        registered = false;
        try { manager.unregisterNetworkCallback(callback); } catch (RuntimeException ignored) {}
    }

    // Never enumerate account storage, cookies or arbitrary app files. WebView
    // chooses its own HTTP cache path; report unknown for unsupported layouts.
    private long resourceBytes() {
        Path root = app.getCacheDir().toPath().resolve("WebView");
        if (!Files.isDirectory(root)) return -1;
        try (Stream<Path> paths = Files.walk(root)) {
            return paths.filter(p -> Files.isRegularFile(p, java.nio.file.LinkOption.NOFOLLOW_LINKS))
                    .mapToLong(p -> p.toFile().length()).sum();
        } catch (IOException | RuntimeException unavailable) { return -1; }
    }

    void showCache() {
        if (closed || measuring || dialog != null) return;
        measuring = true;
        new Thread(() -> {
            long bytes = resourceBytes();
            app.runOnUiThread(() -> {
                measuring = false;
                if (closed || app.isFinishing() || !app.hasWindowFocus()) return;
                String size = bytes < 0 ? app.getString(R.string.cache_unknown) : Formatter.formatFileSize(app, bytes);
                dialog = app.newPrompt().setTitle(R.string.cache_title)
                        .setMessage(app.getString(R.string.cache_detail, size))
                        .setPositiveButton(R.string.cache_clear, (d, w) -> app.cacheCleared())
                        .setNegativeButton(android.R.string.cancel, null)
                        .setOnDismissListener(d -> dialog = null).show();
            });
        }, "riic-cache-size").start();
    }

    void close() {
        closed = true;
        stop();
        if (dialog != null) dialog.dismiss();
    }
}
