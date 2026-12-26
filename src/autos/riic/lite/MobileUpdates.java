package autos.riic.lite;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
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
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable deadline = () -> trialFinished(false);
    private UiStore store;
    private int installed;
    private UiBundle active;
    private boolean validatingCache, cacheTimerStarted;
    private UiStore.Release trial, offer;
    private boolean checking, manual, foreground, closed;
    private AlertDialog prompt;

    MobileUpdates(MainActivity app) {
        this.app = app;
        prefs = app.getSharedPreferences("updates", Context.MODE_PRIVATE);
    }

    @SuppressWarnings("deprecation")
    void prepare(Runnable start) {
        io.execute(() -> {
            UiBundle cached = null;
            try {
                PackageManager pm = app.getPackageManager();
                boolean modern = Build.VERSION.SDK_INT >= 28;
                PackageInfo pkg = pm.getPackageInfo(app.getPackageName(),
                        modern ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES);
                installed = pkg.versionCode;
                Signature[] signers = modern ? pkg.signingInfo.getApkContentsSigners() : pkg.signatures;
                if (signers == null || signers.length != 1) throw new GeneralSecurityException();
                PublicKey key = CertificateFactory.getInstance("X.509")
                        .generateCertificate(new ByteArrayInputStream(signers[0].toByteArray())).getPublicKey();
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
    boolean hasPrompt() { return prompt != null; }

    void pageLoaded() {
        if (validatingCache && !cacheTimerStarted) {
            cacheTimerStarted = true;
            main.postDelayed(deadline, 15000);
        }
    }

    void check(boolean requested) {
        if (closed || testing() || prompt != null) return;
        if (requested) {
            manual = true;
            toast(R.string.update_checking);
        }
        if (checking) return;
        long until = prefs.getLong("nextCheck", 0) - System.currentTimeMillis();
        if (!requested && until > 0 && until <= INTERVAL) return;
        if (store == null) {
            if (manual) toast(R.string.update_invalid);
            manual = false;
            return;
        }
        checking = true;
        int current = Math.max(active == null ? installed : active.versionCode, prefs.getInt("failedCache", 0));
        io.execute(() -> {
            byte[] bytes;
            try {
                bytes = UpdateSource.fetch(UiBundle.MAX_BYTES);
            } catch (IOException | RuntimeException offline) {
                finishCheck(null, R.string.update_offline);
                return;
            }
            if (bytes == null) {
                finishCheck(null, R.string.update_missing);
                return;
            }
            try {
                finishCheck(store.inspect(bytes, current), R.string.update_current);
            } catch (IOException | GeneralSecurityException | RuntimeException invalid) {
                finishCheck(null, R.string.update_invalid);
            }
        });
    }

    private void finishCheck(UiStore.Release found, int status) {
        app.runOnUiThread(() -> {
            if (closed) return;
            checking = false;
            boolean showStatus = manual;
            manual = false;
            long delay = status == R.string.update_offline || status == R.string.update_invalid
                    ? 30 * 60 * 1000L : INTERVAL;
            prefs.edit().putLong("nextCheck", System.currentTimeMillis() + delay).apply();
            if (showStatus && found == null && status == R.string.update_current &&
                    prefs.getInt("failedCache", 0) > (active == null ? installed : active.versionCode)) {
                toast(R.string.update_rollback);
                return;
            }
            if (found != null) {
                offer = found;
                showOffer();
            } else if (showStatus) toast(status);
        });
    }

    void foreground(boolean visible) {
        foreground = visible;
        if (visible) showOffer();
    }

    private void showOffer() {
        if (closed || !foreground || offer == null || prompt != null || app.isFinishing()) return;
        UiStore.Release release = offer;
        offer = null;
        boolean apk = release.needsApk;
        prompt = new AlertDialog.Builder(app)
                .setTitle(app.getString(apk ? R.string.update_apk_title : R.string.update_ui_title, release.ui.versionName))
                .setMessage(apk ? R.string.update_apk_detail : R.string.update_ui_detail)
                .setNegativeButton(R.string.update_later, null)
                .setPositiveButton(apk ? R.string.update_apk : R.string.update_apply, (dialog, which) -> {
                    if (apk) {
                        app.openOutside(Uri.parse(UpdateSource.apkUrl(release.ui.versionName)));
                    } else {
                        trial = release;
                        main.postDelayed(deadline, 30000);
                        app.reloadInterface();
                    }
                })
                .setOnDismissListener(dialog -> prompt = null)
                .show();
        prompt.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(app.getColor(R.color.ink));
        prompt.getButton(AlertDialog.BUTTON_NEGATIVE).setTextColor(0xff555b61);
    }

    void trialFinished(boolean ready) {
        if (closed || !testing()) return;
        main.removeCallbacks(deadline);
        if (validatingCache) {
            validatingCache = false;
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
        io.shutdown();
    }
}
