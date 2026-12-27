package autos.riic.lite;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/** A private, verified download awaiting Android's document picker. */
final class PendingApk {
    private static final Pattern NAME = Pattern.compile("riic-update-[A-Za-z0-9_-]{1,48}\\.apk");
    private static final long RETENTION_MS = TimeUnit.HOURS.toMillis(6);
    final Path file;
    final String version;
    final int code;
    final UpdateSource source;
    private final byte[] fingerprint;

    private PendingApk(Path file, String version, int code, UpdateSource source, byte[] fingerprint) {
        this.file = file;
        this.version = version;
        this.code = code;
        this.source = source;
        this.fingerprint = fingerprint.clone();
    }

    static PendingApk remember(Path verified, String version, int code, UpdateSource source) throws IOException {
        return restore(verified.getParent(), verified.getFileName().toString(), version, code,
                source.name(), digest(verified));
    }

    // Only the private basename, verified release and fixed source ID may cross
    // Activity recreation. Never accept a supplied path, URL, key or destination.
    static PendingApk restore(Path cache, String name, String version, int code, String origin, byte[] hash)
            throws IOException {
        if (name == null || !NAME.matcher(name).matches() || code <= 0 || origin == null ||
                hash == null || hash.length != 32) throw new IOException("Invalid pending APK");
        try {
            UpdateSource source = UpdateSource.valueOf(origin);
            if (!"https".equals(source.apk(version).getScheme())) throw new IOException("Invalid source");
            return new PendingApk(cache.resolve(name), version, code, source, hash);
        } catch (IllegalArgumentException invalid) {
            throw new IOException("Unknown source or version", invalid);
        }
    }

    byte[] fingerprint() { return fingerprint.clone(); }

    void check() throws IOException {
        if (!MessageDigest.isEqual(fingerprint, digest(file))) throw new IOException("APK changed");
    }

    private static boolean expired(Path file) throws IOException {
        long age = System.currentTimeMillis() - Files.getLastModifiedTime(file).toMillis();
        return age < 0 || age > RETENTION_MS;
    }

    private static byte[] digest(Path file) throws IOException {
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS) || expired(file))
            throw new IOException("APK unavailable");
        long size = Files.size(file);
        if (size <= 0 || size > UpdateSource.MAX_APK_BYTES) throw new IOException("Invalid APK size");
        try (InputStream in = Files.newInputStream(file)) {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[32768];
            for (int n; (n = in.read(buffer)) >= 0;) {
                if ((size -= n) < 0) throw new IOException("APK grew");
                sha.update(buffer, 0, n);
            }
            if (size != 0) throw new IOException("Truncated APK");
            return sha.digest();
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IOException(unavailable);
        }
    }

    // A killed process may leave a partial download or a picker with no task.
    static void prune(Path cache) {
        try (DirectoryStream<Path> paths = Files.newDirectoryStream(cache, "riic-update-*.apk")) {
            for (Path file : paths) {
                if (!NAME.matcher(file.getFileName().toString()).matches() ||
                        !Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) continue;
                try { if (expired(file)) Files.deleteIfExists(file); }
                catch (IOException | SecurityException ignored) {}
            }
        } catch (IOException | SecurityException ignored) {}
    }
}
