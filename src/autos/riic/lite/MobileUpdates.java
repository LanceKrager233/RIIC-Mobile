package autos.riic.lite;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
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
    private boolean validatingCache, cacheTested, verifyingMount;
    private UiStore.Release trial;
    private UpdateClient.Check offer;
    private boolean checking, manual, foreground, closed, manualOffer, waitingForNetwork;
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
    boolean verifyingMount() { return verifyingMount; }
    boolean hasPrompt() { return prompt != null || download.busy(); }
    boolean waitingForNetwork() { return waitingForNetwork; }
    void restoreState(Bundle state) { download.restoreState(state); }
    void saveState(Bundle out) { download.saveState(out); }
    void result(int request, Intent data) { download.result(request, data); }

    void workspaceReady() {
        if (!testing()) return;
        main.removeCallbacks(deadline);
        verifyingMount = true;
        main.postDelayed(deadline, 15000);
    }

    void pageUnavailable() {
        // No proof that the UI was bad. An interrupted trial cannot be committed.
        main.removeCallbacks(deadline);
        verifyingMount = false;
        validatingCache = false;
        if (trial != null) {
            trial = null;
            toast(R.string.update_waiting_site);
        }
    }

    void pageStarting() {
        main.removeCallbacks(deadline);
        verifyingMount = false;
        validatingCache = active != null && !cacheTested && trial == null;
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
        // A fresh explicit check, possibly with a different source, replaces
        // an offer that never reached the screen. Visible dialogs stay put.
        if (requested && offer != null) {
            offer = null;
            manualOffer = false;
        }
        if (testing() || hasPrompt() || offer != null || (requested && checking)) {
            if (requested) app.reportCheck(null, R.string.update_busy);
            return;
        }
        // The active update center already announces the pending state.
        if (requested) manual = true;
        if (checking) return;
        long until = prefs.getLong("nextCheck", 0) - System.currentTimeMillis();
        if (!requested && until > 0 && until <= INTERVAL) return;
        // Do not consume the 30-minute retry interval while the device has
        // no network. A reconnect may resume only an automatic read.
        if (app.offline()) {
            if (!requested) waitingForNetwork = true;
            if (manual) app.reportCheck(null, R.string.update_no_network);
            manual = false;
            return;
        }
        waitingForNetwork = false;
        if (store == null) {
            if (manual) app.reportCheck(null, R.string.update_invalid);
            manual = false;
            return;
        }
        checking = true;
        UpdateSource first = "site".equals(preferredSource()) ? UpdateSource.SITE : UpdateSource.GITHUB;
        int activeCode = active == null ? installed : active.versionCode;
        int current = Math.max(activeCode, prefs.getInt("failedCache", 0));
        boolean retryCached = requested && current > activeCode;
        io.execute(() -> {
            UpdateClient.Check result = client.check(store, current, first, retryCached);
            switch (result.status) {
                case VERIFIED: finishCheck(result, R.string.update_current); break;
                case BEHIND: finishCheck(result, R.string.update_behind); break;
                case MISSING: finishCheck(result, R.string.update_missing); break;
                case INVALID: finishCheck(result, R.string.update_invalid); break;
                default: finishCheck(result, R.string.update_offline);
            }
        });
    }

    private void finishCheck(UpdateClient.Check found, int initialStatus) {
        app.runOnUiThread(() -> {
            if (closed) return;
            int status = initialStatus;
            checking = false;
            boolean showStatus = manual;
            manual = false;
            if (found.status == UpdateClient.Status.OFFLINE && app.offline()) {
                // The network vanished in flight. Only an automatic read
                // may be resumed, never the user's install or apply action.
                waitingForNetwork = !showStatus;
                status = R.string.update_no_network;
            } else {
                long delay = found.status == UpdateClient.Status.VERIFIED ? INTERVAL : 30 * 60 * 1000L;
                prefs.edit().putLong("nextCheck", System.currentTimeMillis() + delay).apply();
            }
            if (showStatus && found.release == null && status == R.string.update_current &&
                    prefs.getInt("failedCache", 0) > (active == null ? installed : active.versionCode)) {
                app.reportCheck(found, R.string.update_rollback);
                return;
            }
            if (showStatus) app.reportCheck(found, found.release == null ? status : R.string.update_found);
            if (found.release != null) {
                offer = found;
                manualOffer = showStatus;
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
        if (closed || !foreground || offer == null || testing() || hasPrompt() || app.isFinishing() ||
                !app.hasWindowFocus() || !app.canPresentUpdate()) return;
        UpdateClient.Check found = offer;
        UiStore.Release release = found.release;
        boolean apk = release.needsApk;
        boolean switchGame = !apk && app.onEndfield();
        if (switchGame && !manualOffer) return;
        offer = null;
        manualOffer = false;
        prompt = app.newPrompt()
                .setTitle(app.getString(apk ? R.string.update_apk_title : R.string.update_ui_title, release.ui.versionName))
                .setMessage(apk ? R.string.update_apk_detail :
                        switchGame ? R.string.update_switch_detail : R.string.update_ui_detail)
                .setNegativeButton(R.string.update_later, null)
                .setPositiveButton(apk ? R.string.update_apk : R.string.update_apply, (dialog, which) -> {
                    if (app.offline()) {
                        app.reportCheck(null, R.string.update_no_network);
                    } else if (apk) {
                        download.start(found);
                    } else if (testing() || !app.canPresentUpdate() || app.onEndfield() != switchGame) {
                        // A navigation during the native prompt invalidates the
                        // original consent to reload (or switch games).
                        toast(R.string.update_screen_changed);
                    } else if (switchGame) {
                        app.confirmUpdateSwitch(() -> {
                            if (!closed && !testing() && !checking && !download.busy()) applyInterface(release);
                            else toast(R.string.update_busy);
                        });
                    } else {
                        applyInterface(release);
                    }
                })
                .setOnDismissListener(dialog -> prompt = null)
                .show();
    }

    private void applyInterface(UiStore.Release release) {
        trial = release;
        app.reloadInterface();
    }

    void trialFinished(boolean ready) {
        if (closed || !testing() || !verifyingMount) return;
        main.removeCallbacks(deadline);
        verifyingMount = false;
        if (validatingCache) {
            validatingCache = false;
            cacheTested = true;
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
        cacheTested = true;
        if (release.ui.versionCode == prefs.getInt("failedCache", 0)) {
            // matchesCached() already verified the existing bytes. Do not rewrite that file.
            prefs.edit().remove("failedCache").apply();
            toast(R.string.update_done);
            return;
        }
        io.execute(() -> {
            try {
                release.commit();
                app.runOnUiThread(() -> {
                    if (prefs.getInt("failedCache", 0) < release.ui.versionCode)
                        prefs.edit().remove("failedCache").apply();
                    toast(R.string.update_done);
                });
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
