package autos.riic.lite;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Owns the native confirmation UI. The website can request a check, never
 * provide a download URL, signing key or install command. */
final class MobileUpdates {
    static final String CHECK = "riic-mobile://updates/check";
    private static final long INTERVAL = 12 * 60 * 60 * 1000L;
    private final MainActivity app;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final UpdateClient client = new UpdateClient();
    private final ApkDownload download;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable deadline = () -> trialFinished(false);
    private UiStore store;
    private int installed;
    private UiBundle active;
    private boolean validatingCache, cacheTimerStarted;
    private UiStore.Release trial;
    private UpdateClient.Check offer;
    private boolean checking, manual, foreground, closed;
    private AlertDialog prompt;

    MobileUpdates(MainActivity app) {
        this.app = app;
        download = new ApkDownload(app, client, io);
        prefs = app.getSharedPreferences("updates", Context.MODE_PRIVATE);
    }

    @SuppressWarnings("deprecation")
    void prepare(Runnable start) {
        io.execute(() -> {
            UiBundle cached = null;
            try {
                PackageInfo pkg = ApkFiles.installed(app);
                installed = pkg.versionCode;
                PublicKey key = CertificateFactory.getInstance("X.509")
                        .generateCertificate(new ByteArrayInputStream(ApkFiles.signer(pkg).toByteArray())).getPublicKey();
                store = new UiStore(app.getNoBackupFilesDir(), key, installed);
                cached = store.load();
            } catch (PackageManager.NameNotFoundException | GeneralSecurityException | IOException | RuntimeException ignored) {
                // The APK's built-in interface must work offline and without a valid cache.
            }
            UiBundle initial = cached;
            app.runOnUiThread(() -> {
                if (closed) return;
                if (initial != null && initial.versionCode > prefs.getInt("failedCache", 0)) {
                    active = initial;
                    validatingCache = true;
                }
                start.run();
            });
        });
    }

    UiBundle selected() { return trial == null ? active : trial.ui; }
    boolean testing() { return trial != null || validatingCache; }
    boolean applying() { return trial != null; }
    boolean hasPrompt() { return prompt != null || download.busy(); }
    void result(int request, Intent data) { download.result(request, data); }

    void pageLoaded() {
        if (validatingCache && !cacheTimerStarted) {
            cacheTimerStarted = true;
            main.postDelayed(deadline, 15000);
        }
    }

    void pageUnavailable() {
        // A main-document failure says nothing about cached JS. Re-arm on next load.
        if (validatingCache) {
            main.removeCallbacks(deadline);
            cacheTimerStarted = false;
            validatingCache = false;
        }
    }

    void pageStarting() {
        if (active != null && !cacheTimerStarted && trial == null) validatingCache = true;
    }

    String preferredSource() {
        String name = prefs.getString("preferredSource", "auto");
        return "site".equals(name) || "github".equals(name) ? name : "auto";
    }

    void check(boolean requested) {
        check(requested, null);
    }

    void check(boolean requested, UpdateSource preferred) {
        if (closed) return;
        if (requested) {
            prefs.edit().putString("preferredSource", preferred == UpdateSource.SITE ? "site" :
                    preferred == UpdateSource.GITHUB ? "github" : "auto").apply();
        }
        if (testing() || hasPrompt() || offer != null || (requested && checking)) {
            if (requested) app.reportCheck(null, R.string.update_busy);
            return;
        }
        if (requested) {
            manual = true;
            toast(R.string.update_checking);
        }
        if (checking) return;
        long until = prefs.getLong("nextCheck", 0) - System.currentTimeMillis();
        if (!requested && until > 0 && until <= INTERVAL) return;
        if (store == null) {
            if (manual) app.reportCheck(null, R.string.update_invalid);
            manual = false;
            return;
        }
        checking = true;
        UpdateSource first = "site".equals(preferredSource()) ? UpdateSource.SITE : UpdateSource.GITHUB;
        int current = Math.max(active == null ? installed : active.versionCode, prefs.getInt("failedCache", 0));
        io.execute(() -> {
            UpdateClient.Check result = client.check(store, current, first);
            switch (result.status) {
                case VERIFIED: finishCheck(result, R.string.update_current); break;
                case MISSING: finishCheck(result, R.string.update_missing); break;
                case INVALID: finishCheck(result, R.string.update_invalid); break;
                default: finishCheck(result, R.string.update_offline);
            }
        });
    }

    private void finishCheck(UpdateClient.Check found, int status) {
        app.runOnUiThread(() -> {
            if (closed) return;
            checking = false;
            boolean showStatus = manual;
            manual = false;
            long delay = found.status == UpdateClient.Status.VERIFIED ? INTERVAL : 30 * 60 * 1000L;
            prefs.edit().putLong("nextCheck", System.currentTimeMillis() + delay).apply();
            if (showStatus && found.release == null && status == R.string.update_current &&
                    prefs.getInt("failedCache", 0) > (active == null ? installed : active.versionCode)) {
                app.reportCheck(found, R.string.update_rollback);
                return;
            }
            if (showStatus) app.reportCheck(found, found.release == null ? status : R.string.update_found);
            if (found.release != null) {
                offer = found;
                showOffer();
            }
        });
    }

    void foreground(boolean visible) {
        foreground = visible;
        download.foreground(visible);
        if (visible) showOffer();
    }

    // A slow fallback can finish during the first-run icon prompt or a file picker.
    // Keep the offer until the activity regains focus instead of stacking dialogs.
    void showOffer() {
        if (closed || !foreground || offer == null || hasPrompt() || app.isFinishing() ||
                !app.hasWindowFocus()) return;
        UpdateClient.Check found = offer;
        UiStore.Release release = found.release;
        offer = null;
        boolean apk = release.needsApk;
        prompt = app.newPrompt()
                .setTitle(app.getString(apk ? R.string.update_apk_title : R.string.update_ui_title, release.ui.versionName))
                .setMessage(apk ? R.string.update_apk_detail : R.string.update_ui_detail)
                .setNegativeButton(R.string.update_later, null)
                .setPositiveButton(apk ? R.string.update_apk : R.string.update_apply, (dialog, which) -> {
                    if (apk) {
                        download.start(found);
                    } else {
                        trial = release;
                        main.postDelayed(deadline, 30000);
                        app.reloadInterface();
                    }
                })
                .setOnDismissListener(dialog -> prompt = null)
                .show();
    }

    void trialFinished(boolean ready) {
        if (closed || !testing()) return;
        main.removeCallbacks(deadline);
        if (validatingCache) {
            validatingCache = false;
            cacheTimerStarted = true;
            if (!ready) {
                prefs.edit().putInt("failedCache", active.versionCode).apply();
                active = null;
                toast(R.string.update_rollback);
                app.reloadInterface();
            }
            return;
        }
        UiStore.Release release = trial;
        trial = null;
        if (!ready) {
            toast(R.string.update_rollback);
            app.reloadInterface();
            return;
        }
        active = release.ui;
        cacheTimerStarted = true;
        io.execute(() -> {
            try {
                release.commit();
                app.runOnUiThread(() -> toast(R.string.update_done));
            } catch (IOException | RuntimeException failure) {
                app.runOnUiThread(() -> toast(R.string.update_temporary));
            }
        });
    }

    private void toast(int text) {
        if (!closed && foreground) Toast.makeText(app, text, Toast.LENGTH_SHORT).show();
    }

    void close() {
        closed = true;
        main.removeCallbacks(deadline);
        if (prompt != null) prompt.dismiss();
        download.close();
        io.shutdown();
    }
}
