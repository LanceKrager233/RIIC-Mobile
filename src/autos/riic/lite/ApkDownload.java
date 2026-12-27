package autos.riic.lite;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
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
    private static final int SAVE_APK = 43;
    private final MainActivity app;
    private final UpdateClient client;
    private final ExecutorService io;
    private boolean foreground;
    private Job job;
    private AlertDialog dialog;

    ApkDownload(MainActivity app, UpdateClient client, ExecutorService io) {
        this.app = app;
        this.client = client;
        this.io = io;
    }

    boolean busy() { return job != null || dialog != null; }

    void start(UpdateClient.Check offer) {
        if (busy() || app.isFinishing()) return;
        job = new Job(offer);
        job.begin();
    }

    void foreground(boolean active) {
        foreground = active;
        if (active && job != null) job.present();
    }

    void result(int request, Intent data) {
        if (request != SAVE_APK || job == null || !job.picking) return;
        job.picking = false;
        Uri destination = data == null ? null : data.getData();
        if (destination == null) job.cancel();
        else job.save(destination);
    }

    void close() {
        foreground = false;
        if (job != null) job.cancel();
        dismiss();
    }

    private void dismiss() {
        if (dialog != null) dialog.dismiss();
        dialog = null;
    }

    private static void discard(Path file) {
        if (file == null) return;
        try { Files.deleteIfExists(file); } catch (IOException ignored) {}
    }

    private final class Job implements UpdateClient.Progress {
        private final UpdateClient.Check offer;
        private final String name;
        private volatile boolean cancelled;
        private ProgressBar bar;
        private TextView status, amount;
        private UpdateSource lastSource;
        private int lastPercent = -2, outcome;
        private Path verified;
        private boolean picking, saveFailed;

        Job(UpdateClient.Check offer) {
            this.offer = offer;
            name = UpdateSource.apkName(offer.release.ui.versionName);
        }

        void begin() {
            AlertDialog.Builder builder = app.newPrompt();
            View panel = LayoutInflater.from(builder.getContext()).inflate(R.layout.update_download, null);
            bar = panel.findViewById(R.id.apk_bar);
            status = panel.findViewById(R.id.apk_status);
            amount = panel.findViewById(R.id.apk_amount);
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
                    app.runOnUiThread(() -> ready(file));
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
            if (source == lastSource && percent == lastPercent) return;
            lastPercent = percent;
            lastSource = source;
            app.runOnUiThread(() -> {
                if (job != this) return;
                status.setText(source == UpdateSource.SITE ? R.string.update_site : R.string.update_primary);
                bar.setIndeterminate(percent < 0);
                if (percent >= 0) bar.setProgress(percent);
                amount.setText(percent < 0 ? "" : percent + "%");
            });
        }

        void ready(Path file) {
            if (job != this) { discard(file); return; }
            verified = file;
            if (Build.VERSION.SDK_INT >= 29) save(null);
            else present();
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
                    app.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(ApkFiles.MIME)
                            .putExtra(Intent.EXTRA_TITLE, name), SAVE_APK);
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
                    else ApkFiles.write(app.getContentResolver(), destination, file);
                    finish(destination == null ? R.string.update_saved : R.string.update_saved_as);
                } catch (IOException | RuntimeException error) {
                    chooseLocation = true;
                    app.runOnUiThread(() -> {
                        if (job != this) { discard(file); return; }
                        dismiss();
                        verified = file;
                        saveFailed = destination != null;
                        present();
                    });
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
            if (!success) {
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
