package autos.riic.lite;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.format.Formatter;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ExecutorService;

/** One confirmed download at a time. Installation remains a separate Android action. */
final class ApkDownload {
    private static final int FIRST_SAVE = 0x2000, LAST_SAVE = 0x3fff;
    private static final String STATE = "autos.riic.lite.pendingApk";
    private final MainActivity app;
    private final UpdateClient client;
    private final ExecutorService io;
    private boolean foreground, restoredPicker, retained;
    private int requestCode = FIRST_SAVE;
    private Job job;
    private AlertDialog dialog;

    ApkDownload(MainActivity app, UpdateClient client, ExecutorService io) {
        this.app = app;
        this.client = client;
        this.io = io;
        io.execute(() -> PendingApk.prune(app.getCacheDir().toPath()));
    }

    void saveState(Bundle out) {
        if (job == null || job.pending == null || !(job.picking || job.saveFailed)) return;
        PendingApk apk = job.pending;
        Bundle saved = new Bundle();
        saved.putString("file", apk.file.getFileName().toString());
        saved.putString("version", apk.version);
        saved.putInt("code", apk.code);
        saved.putString("source", apk.source.name());
        saved.putByteArray("fingerprint", apk.fingerprint());
        saved.putInt("request", requestCode);
        saved.putBoolean("picking", job.picking);
        out.putBundle(STATE, saved);
        retained = true;
    }

    void restoreState(Bundle state) {
        Bundle saved = state == null ? null : state.getBundle(STATE);
        if (saved == null) return;
        try {
            int request = saved.getInt("request");
            if (request < FIRST_SAVE || request > LAST_SAVE) throw new IOException("Unknown picker");
            PendingApk pending = PendingApk.restore(app.getCacheDir().toPath(), saved.getString("file"),
                    saved.getString("version"), saved.getInt("code"), saved.getString("source"),
                    saved.getByteArray("fingerprint"));
            requestCode = request;
            restoredPicker = saved.getBoolean("picking");
            job = new Job(pending, restoredPicker);
        } catch (IOException | RuntimeException invalid) {
            Toast.makeText(app, R.string.update_interrupted, Toast.LENGTH_LONG).show();
        }
    }

    boolean busy() { return job != null || dialog != null; }

    void start(UpdateClient.Check offer) {
        if (busy() || app.isFinishing()) return;
        job = new Job(offer);
        job.begin();
    }

    void foreground(boolean active) {
        foreground = active;
        if (!active) return;
        retained = false;
        // A restored picker normally returns before onResume. If only our task
        // came back, ask before choosing another destination.
        if (restoredPicker && job != null && job.picking && !app.isInMultiWindowMode()) {
            job.picking = false;
            job.saveFailed = true;
        }
        restoredPicker = false;
        if (job != null) job.present();
    }

    void result(int request, Intent data) {
        if (request != requestCode || job == null || !job.picking) return;
        job.picking = false;
        retained = restoredPicker = false;
        Uri destination = data == null ? null : data.getData();
        if (destination == null) job.cancel();
        else job.save(destination);
    }

    void close() {
        foreground = false;
        if (job != null && retained && !app.isFinishing()) job.verified = null;
        if (job != null) job.cancel();
        dismiss();
    }

    private void dismiss() {
        if (dialog != null) dialog.dismiss();
        dialog = null;
    }

    private static void discard(Path file) {
        if (file == null) return;
        try { Files.deleteIfExists(file); } catch (IOException | SecurityException ignored) {}
    }

    private final class Job implements UpdateClient.Progress {
        private final UpdateClient.Check offer;
        private final String name;
        private volatile boolean cancelled;
        private ProgressBar bar;
        private TextView status, amount, transferred;
        private UpdateSource lastSource;
        private int lastPercent = -2, lastBytes, outcome;
        private Path verified;
        private PendingApk pending;
        private boolean picking, saveFailed;

        Job(UpdateClient.Check offer) {
            this.offer = offer;
            name = UpdateSource.apkName(offer.release.ui.versionName);
        }

        Job(PendingApk pending, boolean picking) {
            this.offer = null;
            this.name = UpdateSource.apkName(pending.version);
            this.pending = pending;
            this.verified = pending.file;
            this.picking = picking;
            this.saveFailed = !picking;
        }

        void begin() {
            AlertDialog.Builder builder = app.newPrompt();
            View panel = LayoutInflater.from(builder.getContext()).inflate(R.layout.update_download, null);
            bar = panel.findViewById(R.id.apk_bar);
            status = panel.findViewById(R.id.apk_status);
            amount = panel.findViewById(R.id.apk_amount);
            transferred = panel.findViewById(R.id.apk_bytes);
            dialog = builder.setTitle(app.getString(R.string.update_downloading, offer.release.ui.versionName))
                    .setView(panel)
                    .setNegativeButton(android.R.string.cancel, (d, which) -> cancel())
                    .setOnCancelListener(d -> cancel()).show();
            dialog.setCanceledOnTouchOutside(false);
            io.execute(() -> {
                try {
                    Path file = client.download(offer, app.getCacheDir().toPath(), (path, expected) -> {
                        if (cancelled) throw new CancellationException();
                        app.runOnUiThread(() -> {
                            if (job == this) status.setText(R.string.update_verifying);
                        });
                        ApkFiles.verify(app, path, expected);
                    }, this);
                if (Build.VERSION.SDK_INT >= 29) app.runOnUiThread(() -> ready(file));
                else preparePicker(file, false);
                } catch (CancellationException ignored) {
                    // The user already closed the progress dialog.
                } catch (GeneralSecurityException invalid) {
                    finish(R.string.update_invalid);
                } catch (IOException | RuntimeException unavailable) {
                    finish(R.string.update_download_error);
                }
            });
        }

        @Override public void report(UpdateSource source, int bytes, long total) {
            if (cancelled) throw new CancellationException();
            int percent = total > 0 ? (int) (bytes * 100L / total) : -1;
            // Content-Length can be missing. Show the first bytes and then
            // every 128 KiB without posting once per network packet.
            if (source == lastSource && percent == lastPercent &&
                    (percent >= 0 || bytes == lastBytes || (lastBytes > 0 && bytes - lastBytes < 128 * 1024))) return;
            lastPercent = percent;
            lastBytes = bytes;
            lastSource = source;
            app.runOnUiThread(() -> {
                if (job != this) return;
                status.setText(source == UpdateSource.SITE ? R.string.update_site : R.string.update_primary);
                bar.setIndeterminate(percent < 0);
                if (percent >= 0) bar.setProgress(percent);
                amount.setText(percent < 0 ? "" : percent + "%");
                transferred.setVisibility(bytes > 0 ? View.VISIBLE : View.GONE);
                String size = Formatter.formatShortFileSize(app, bytes);
                transferred.setText(total > 0 ? size + " / " + Formatter.formatShortFileSize(app, total) : size);
            });
        }

        void ready(Path file) {
            if (job != this) { discard(file); return; }
            verified = file;
            save(null);
        }

        // Only picker downloads need a recoverable fingerprint. The ordinary
        // Downloads path still publishes directly after package verification.
        void preparePicker(Path file, boolean retry) {
            PendingApk ticket;
            try {
                ticket = pending != null ? pending : PendingApk.remember(file,
                        offer.release.ui.versionName, offer.release.ui.versionCode, lastSource);
            } catch (IOException | RuntimeException unavailable) {
                discard(file);
                finish(R.string.update_interrupted);
                return;
            }
            app.runOnUiThread(() -> {
                if (job != this) { discard(file); return; }
                dismiss();
                pending = ticket;
                verified = file;
                saveFailed = retry;
                present();
            });
        }

        // Use the picker on Android 8/9 or if the device refuses a Downloads entry.
        // Keep the verified file so changing the save location never redownloads it.
        void present() {
            if (job != this || !foreground || app.isFinishing() || picking) return;
            if (outcome != 0) {
                showResult();
            } else if (verified != null && saveFailed) {
                if (dialog != null && dialog.isShowing()) return;
                dialog = app.newPrompt().setTitle(R.string.update_save_error)
                        .setMessage(R.string.folder_retry_hint)
                        .setPositiveButton(R.string.choose_again, (d, w) -> {
                            saveFailed = false;
                            present();
                        })
                        .setNegativeButton(android.R.string.cancel, (d, w) -> cancel())
                        .setOnCancelListener(d -> cancel()).show();
            } else if (verified != null) {
                dismiss();
                try {
                    picking = true;
                    requestCode = requestCode == LAST_SAVE ? FIRST_SAVE : requestCode + 1;
                    app.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(ApkFiles.MIME)
                            .putExtra(Intent.EXTRA_TITLE, name), requestCode);
                } catch (ActivityNotFoundException | SecurityException failure) {
                    picking = false;
                    saveFailed = true;
                    present();
                }
            }
        }

        void save(Uri destination) {
            Path file = verified;
            verified = null;
            if (dialog != null) {
                dialog.setCancelable(false);
                dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(false);
                status.setText(R.string.update_saving);
            }
            io.execute(() -> {
                boolean chooseLocation = false;
                try {
                    if (destination == null && Build.VERSION.SDK_INT >= 29)
                        ApkFiles.saveDownload(app.getContentResolver(), name, file);
                    else {
                        // A cached file may disappear or the installed app may
                        // change while Android owns the picker. Check before
                        // opening the user's URI, including after a retry.
                        try {
                            pending.check();
                            ApkFiles.verify(app, file, pending.version, pending.code);
                        } catch (IOException | GeneralSecurityException | RuntimeException invalid) {
                            finish(R.string.update_interrupted);
                            return;
                        }
                        ApkFiles.write(app.getContentResolver(), destination, file);
                    }
                    finish(destination == null ? R.string.update_saved : R.string.update_saved_as);
                } catch (IOException | RuntimeException error) {
                    chooseLocation = true;
                    preparePicker(file, destination != null);
                } finally {
                    if (!chooseLocation) discard(file);
                }
            });
        }

        void cancel() {
            if (job != this) return;
            cancelled = true;
            job = null;
            discard(verified);
            dismiss();
        }

        void finish(int message) {
            app.runOnUiThread(() -> {
                if (job != this) return;
                outcome = message;
                dismiss();
                present();
            });
        }

        void showResult() {
            boolean success = outcome == R.string.update_saved || outcome == R.string.update_saved_as;
            job = null;
            AlertDialog.Builder result = app.newPrompt()
                    .setTitle(success ? R.string.update_complete : R.string.update_failed)
                    .setMessage(outcome)
                    .setOnDismissListener(d -> { if (dialog == d) dialog = null; });
            if (!success && offer != null && outcome != R.string.update_interrupted) {
                result.setNegativeButton(R.string.update_later, null)
                        .setPositiveButton(R.string.update_retry, (d, which) -> {
                            dialog = null;
                            start(offer);
                        });
            } else if (outcome == R.string.update_saved) {
                result.setNegativeButton(android.R.string.ok, null)
                        .setPositiveButton(R.string.update_view_downloads, (d, which) -> {
                            try { app.startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS)); }
                            catch (ActivityNotFoundException | SecurityException missing) {
                                Toast.makeText(app, R.string.update_saved, Toast.LENGTH_LONG).show();
                            }
                        });
            } else result.setPositiveButton(android.R.string.ok, null);
            dialog = result.show();
        }
    }
}
