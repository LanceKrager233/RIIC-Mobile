package autos.riic.lite;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.PublicKey;

/** Only the two UI assets can override the ones in the installed APK. */
final class UiStore {
    private final PublicKey signer;
    private final int installed;
    private final Path file;

    UiStore(File directory, PublicKey signer, int installed) {
        this.signer = signer;
        this.installed = installed;
        file = directory.toPath().resolve("mobile.ui");
    }

    final class Release {
        final UiBundle ui;
        final boolean needsApk;
        private final byte[] bytes;

        private Release(byte[] raw) throws IOException, GeneralSecurityException {
            if (raw.length > UiBundle.MAX_BYTES) throw new IOException("Oversized update");
            bytes = raw.clone();
            ui = UiBundle.verify(bytes, signer);
            needsApk = ui.requiredNativeCode > installed;
        }

        // Called only after a successful trial in the WebView. An interrupted
        // write or a failed trial leaves the last working version untouched.
        void commit() throws IOException {
            if (needsApk) throw new IOException("Native update required");
            UiBundle previous = load();
            if (previous != null && previous.versionCode >= ui.versionCode)
                throw new IOException("Stale update");
            Path temp = Files.createTempFile(file.getParent(), "mobile-", ".tmp");
            try {
                Files.write(temp, bytes);
                Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temp);
            }
        }
    }

    Release verified(byte[] raw) throws IOException, GeneralSecurityException {
        return new Release(raw);
    }

    boolean newer(Release next, int activeCode) {
        return next.ui.versionCode > Math.max(installed, activeCode);
    }

    Release inspect(byte[] raw, int activeCode) throws IOException, GeneralSecurityException {
        Release next = verified(raw);
        return newer(next, activeCode) ? next : null;
    }

    UiBundle load() throws IOException {
        if (!Files.isRegularFile(file)) return null;
        long size = Files.size(file);
        if (size <= 0 || size > UiBundle.MAX_BYTES) return null;
        byte[] raw;
        try (InputStream input = Files.newInputStream(file)) {
            raw = UpdateSource.readBody(input, size, UiBundle.MAX_BYTES);
        }
        try {
            Release release = inspect(raw, installed);
            return release == null || release.needsApk ? null : release.ui;
        } catch (IOException | GeneralSecurityException invalid) {
            return null;
        }
    }
}
