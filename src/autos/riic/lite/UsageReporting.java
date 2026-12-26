package autos.riic.lite;

import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;

import java.io.IOException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/** The web page may open the settings dialog but cannot grant consent or read the installation ID. */
final class UsageReporting {
    static final String SETTINGS = "riic-mobile://usage/settings";
    private final MainActivity app;
    private final SharedPreferences prefs;
    private final UsagePulse pulse;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> task;
    private AlertDialog dialog;
    private boolean active;

    UsageReporting(MainActivity app, String version) {
        this.app = app;
        prefs = app.getSharedPreferences("usage", Context.MODE_PRIVATE);
        pulse = new UsagePulse(UsageConfig.ORIGIN, version, prefs.getString("origin", ""), prefs.getString("id", null));
        if (!pulse.enabled() && prefs.contains("id")) prefs.edit().clear().apply();
    }

    String status() { return !pulse.available() ? "unavailable" : pulse.enabled() ? "on" : "off"; }
    boolean hasPrompt() { return dialog != null; }

    void show(Runnable changed) {
        if (!active || dialog != null || app.isFinishing()) return;
        AlertDialog.Builder builder = new AlertDialog.Builder(app)
                .setTitle(R.string.usage_title)
                .setOnDismissListener(ignored -> dialog = null);
        if (!pulse.available()) {
            builder.setMessage(R.string.usage_unavailable).setPositiveButton(android.R.string.ok, null);
        } else {
            boolean disabling = pulse.enabled();
            builder.setMessage(app.getString(R.string.usage_details, UsageConfig.ORIGIN))
                    .setNegativeButton(android.R.string.cancel, null)
                    .setPositiveButton(disabling ? R.string.usage_disable : R.string.usage_enable, (ignored, which) -> {
                        if (disabling) {
                            pulse.disable();
                            prefs.edit().clear().apply();
                        } else {
                            prefs.edit().putString("origin", UsageConfig.ORIGIN).putString("id", pulse.enable()).apply();
                        }
                        schedule();
                        changed.run();
                    });
        }
        dialog = builder.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(0xff1a1c1e);
        if (pulse.available()) dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setTextColor(0xff51575d);
    }

    void foreground(boolean value) {
        active = value;
        if (value) pulse.restore(prefs.getString("origin", ""), prefs.getString("id", null));
        pulse.foreground(value);
        schedule();
    }

    private void schedule() {
        if (task != null) task.cancel(false);
        task = null;
        if (!active || !pulse.enabled()) return;
        task = worker.scheduleWithFixedDelay(() -> {
            try {
                if (!pulse.matches(prefs.getString("origin", ""), prefs.getString("id", null))) return;
                pulse.send(SystemClock.elapsedRealtime());
            }
            catch (IOException | RuntimeException ignored) {
                // No retries, event queue or logs. Continue on the next foreground interval.
            }
        }, 0, UsagePulse.INTERVAL_MS, TimeUnit.MILLISECONDS);
    }

    void close() {
        foreground(false);
        if (dialog != null) dialog.dismiss();
        worker.shutdownNow();
    }
}
