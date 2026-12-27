package autos.riic.lite;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.attribute.FileTime;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;

/** Exercise picker recovery metadata and file integrity without Android or network I/O. */
public final class PendingApkTest {
    private interface Action { void run() throws IOException; }

    private static void reject(Action action) throws IOException {
        try {
            action.run();
            throw new AssertionError("Invalid APK accepted");
        } catch (IOException expected) {}
    }

    public static void main(String[] args) throws Exception {
        Path cache = Paths.get(args[0]).resolve("picker-cache");
        PendingApk.prune(cache);
        Files.createDirectories(cache);
        Path file = Files.createTempFile(cache, "riic-update-", ".apk");
        String name = file.getFileName().toString(), version = "1.5.8";
        byte[] data = {1, 2, 3, 4, 5};
        Files.write(file, data);
        for (UpdateSource source : UpdateSource.values()) {
            PendingApk before = PendingApk.remember(file, version, 29, source);
            byte[] fingerprint = before.fingerprint();
            PendingApk next = PendingApk.restore(cache, name, before.version, before.code,
                    before.source.name(), fingerprint);
            assert source == next.source && next.file.equals(file) && version.equals(next.version) && next.code == 29;
            fingerprint[0] ^= 1;
            assert Arrays.equals(before.fingerprint(), next.fingerprint());
            next.check();
            reject(() -> PendingApk.restore(cache, name, version, 29, source.name(), fingerprint).check());
        }

        PendingApk pending = PendingApk.remember(file, version, 29, UpdateSource.GITHUB);
        byte[] hash = pending.fingerprint();
        for (String invalid : new String[]{null, "", "../" + name, "dir\\" + name, "user.apk", name + ".tmp"})
            reject(() -> PendingApk.restore(cache, invalid, version, 29, "SITE", hash));
        for (String invalid : new String[]{null, "http://example.invalid", "unknown", "site"})
            reject(() -> PendingApk.restore(cache, name, version, 29, invalid, hash));
        reject(() -> PendingApk.restore(cache, name, "1.5.8/other", 29, "SITE", hash));
        reject(() -> PendingApk.restore(cache, name, version, -1, "SITE", hash));
        reject(() -> PendingApk.restore(cache, name, version, 29, "SITE", null));
        reject(() -> PendingApk.restore(cache, name, version, 29, "SITE", new byte[31]));
        for (byte[] changed : new byte[][]{{}, {1}, {1, 2, 3, 4, 6}, {1, 2, 3, 4, 5, 6}}) {
            Files.write(file, changed);
            reject(pending::check);
        }
        Files.delete(file);
        reject(pending::check);
        Files.write(file, data);
        Path unrelated = Files.write(cache.resolve("user.apk"), data);
        Path fresh = Files.createTempFile(cache, "riic-update-", ".apk");
        Path directory = Files.createDirectory(cache.resolve("riic-update-folder.apk"));
        FileTime old = FileTime.fromMillis(System.currentTimeMillis() - TimeUnit.HOURS.toMillis(7));
        Files.setLastModifiedTime(file, old);
        Files.setLastModifiedTime(unrelated, old);
        Files.setLastModifiedTime(directory, old);
        reject(pending::check);
        PendingApk.prune(cache);
        assert !Files.exists(file) && Files.exists(fresh) && Files.exists(directory);
        assert Arrays.equals(data, Files.readAllBytes(unrelated));
        System.out.println("PendingApk: both sources, picker recovery, changed files and scoped expiry passed");
    }
}
