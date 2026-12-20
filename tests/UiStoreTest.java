package autos.riic.lite;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.KeyStore;
import java.security.PublicKey;

public final class UiStoreTest {
    private static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
    }

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        Path fixture = dir.resolve("fixture.p12");
        Path bundle = dir.resolve("RIIC-Mobile.ui");
        KeyStore keys = KeyStore.getInstance("PKCS12");
        try (InputStream in = Files.newInputStream(fixture)) {
            keys.load(in, System.getenv("RIIC_LITE_KS_PASS").toCharArray());
        }
        PublicKey key = keys.getCertificate("fixture").getPublicKey();
        UiStore store = new UiStore(dir.toFile(), key, 9);
        check(store.load() == null, "fresh install");
        Files.write(dir.resolve("mobile.js"), new byte[]{'a'});
        Files.write(dir.resolve("mobile.css"), new byte[]{'b'});
        String[] command = {fixture.toString(), "fixture", "10", "9", "1.4.1", dir.toString(), bundle.toString()};
        PackUi.main(command);
        byte[] raw = Files.readAllBytes(bundle);
        UiStore.Release next = store.inspect(raw, 9);
        check(!next.needsApk && store.load() == null, "no writes before approval");
        check(store.inspect(raw, 10) == null && store.inspect(raw, 11) == null, "no replay or downgrade");
        raw[0] ^= 1;
        next.commit();
        check(store.load().versionCode == 10, "persistent verified copy");
        check(new UiStore(dir.toFile(), key, 10).load() == null, "new APK supersedes old cache");
        command[2] = "11";
        command[3] = "11";
        command[4] = "1.5.0";
        PackUi.main(command);
        UiStore.Release apk = store.inspect(Files.readAllBytes(bundle), 10);
        check(apk.needsApk, "native upgrade");
        try { apk.commit(); throw new AssertionError("native package cached"); } catch (IOException expected) {}
        check(store.load().versionCode == 10, "prior UI still intact");
        command[3] = "9";
        PackUi.main(command);
        store.inspect(Files.readAllBytes(bundle), 10).commit();
        try { next.commit(); throw new AssertionError("rollback"); } catch (IOException expected) {}
        check(store.load().versionCode == 11, "highest version preserved");
        Files.write(dir.resolve("mobile.ui"), raw);
        check(store.load() == null, "corrupt cache ignored");
        System.out.println("UiStore: version selection, atomic activation and fallback passed");
    }
}
