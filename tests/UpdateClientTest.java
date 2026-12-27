package autos.riic.lite;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.concurrent.CancellationException;

/** Exercise the real signed UI parser and both request sequences without external traffic. */
public final class UpdateClientTest {
    private static final URI PRIMARY = UpdateSource.GITHUB.ui(), BACKUP = UpdateSource.SITE.ui();
    private static final String VERSION = "1.5.2";
    private static final URI APK = UpdateSource.GITHUB.apk(VERSION), COPY = UpdateSource.SITE.apk(VERSION);
    private static final byte[] DATA = {1, 2, 3, 4};
    private static final UpdateClient.Progress SILENT = (source, bytes, total) -> {};
    private static final UpdateClient.Verify VERIFY = (file, expected) -> {
        try {
            if (!VERSION.equals(expected.versionName) || !Arrays.equals(DATA, Files.readAllBytes(file)))
                throw new GeneralSecurityException("Unexpected test file");
        } catch (IOException e) { throw new AssertionError(e); }
    };

    static final class Response extends HttpURLConnection {
        final byte[] data;
        final long size;
        boolean closed;
        Response(URI uri, int code, byte[] data, long size) throws IOException {
            super(uri.toURL());
            this.data = data;
            this.size = size;
            responseCode = code;
        }
        public void connect() {}
        public void disconnect() { closed = true; }
        public boolean usingProxy() { return false; }
        public int getResponseCode() throws IOException {
            if (getInstanceFollowRedirects() || getUseCaches() || getConnectTimeout() <= 0 || getReadTimeout() <= 0)
                throw new AssertionError("Unsafe request");
            if (responseCode == -1) throw new IOException("Unreachable");
            return responseCode;
        }
        public InputStream getInputStream() { return new ByteArrayInputStream(data); }
        public long getContentLengthLong() { return size; }
        public String getHeaderField(String name) { return "https://other.invalid/" + name; }
    }

    private static final ArrayDeque<Response> pending = new ArrayDeque<>();
    private static final ArrayDeque<Response> used = new ArrayDeque<>();

    private static void expect(URI uri, int status, byte[] data) throws IOException {
        pending.add(new Response(uri, status, data, data == null ? -1 : data.length));
    }

    private static void done(Path cache) throws IOException {
        if (!pending.isEmpty()) throw new AssertionError("Missing request");
        for (Response r : used) if (!r.closed) throw new AssertionError("Connection leaked");
        used.clear();
        try (java.util.stream.Stream<Path> paths = Files.list(cache)) {
            if (paths.findAny().isPresent()) throw new AssertionError("Stale APK in cache");
        }
    }

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        Path cache = Files.createDirectory(dir.resolve("downloads"));
        Path fixture = dir.resolve("fixture.p12");
        Path bundle = dir.resolve("RIIC-Mobile.ui");
        KeyStore keys = KeyStore.getInstance("PKCS12");
        try (InputStream in = Files.newInputStream(fixture)) {
            keys.load(in, System.getenv("RIIC_LITE_KS_PASS").toCharArray());
        }
        UiStore store = new UiStore(dir.toFile(), keys.getCertificate("fixture").getPublicKey(), 22);
        PackUi.main(new String[] {fixture.toString(), "fixture", "23", "23", VERSION,
                dir.toString(), bundle.toString()});
        byte[] raw = Files.readAllBytes(bundle);
        UpdateClient client = new UpdateClient(uri -> {
            Response next = pending.remove();
            if (!next.getURL().toString().equals(uri.toString()))
                throw new AssertionError("Wrong request " + uri);
            used.add(next);
            return next;
        });
        expect(PRIMARY, 200, raw);
        UpdateClient.Check direct = client.check(store, 22);
        if (direct.source != UpdateSource.GITHUB || !direct.release.needsApk) throw new AssertionError();
        done(cache);

        expect(BACKUP, 200, raw);
        expect(PRIMARY, -1, null);
        UpdateClient.Check same = client.check(store, 23, UpdateSource.SITE);
        if (same.source != UpdateSource.SITE || same.release != null || !VERSION.equals(same.latest))
            throw new AssertionError("Site-first version display");
        done(cache);
        expect(BACKUP, 200, DATA);
        expect(PRIMARY, 200, raw);
        UpdateClient.Check fallback = client.check(store, 22, UpdateSource.SITE);
        if (fallback.source != UpdateSource.GITHUB || !fallback.release.needsApk)
            throw new AssertionError("Site-first invalid signature fallback");
        done(cache);

        for (int failure : new int[] {-1, 404, 403, 503, 302, 200}) {
            expect(PRIMARY, failure, DATA);
            expect(BACKUP, 200, raw);
            UpdateClient.Check local = client.check(store, 22);
            if (local.source != UpdateSource.SITE || !local.release.needsApk) throw new AssertionError();
            expect(COPY, 200, DATA);
            Files.delete(client.download(local, cache, VERIFY, SILENT));
            done(cache);
        }
        expect(PRIMARY, -1, null);
        expect(BACKUP, 200, raw);
        if (client.check(store, 23).release != null) throw new AssertionError("Offered downgrade");
        expect(PRIMARY, 404, null);
        expect(BACKUP, 404, null);
        if (client.check(store, 22).status != UpdateClient.Status.MISSING) throw new AssertionError();
        expect(PRIMARY, 503, null);
        expect(BACKUP, 302, null);
        if (client.check(store, 22).status != UpdateClient.Status.OFFLINE) throw new AssertionError();
        expect(PRIMARY, 200, DATA);
        expect(BACKUP, 200, DATA);
        if (client.check(store, 22).status != UpdateClient.Status.INVALID) throw new AssertionError();
        done(cache);

        // A good GitHub check must not tie the APK to GitHub.
        pending.add(new Response(APK, 200, DATA, -1));
        java.util.List<String> progress = new java.util.ArrayList<>();
        Files.delete(client.download(direct, cache, VERIFY, (source, bytes, total) ->
                progress.add(source + " " + bytes + "/" + total)));
        if (!progress.equals(Arrays.asList("GITHUB 0/-1", "GITHUB 4/-1", "GITHUB 4/4")))
            throw new AssertionError("Chunked transfer did not finish at its actual size: " + progress);
        done(cache);
        for (long invalidSize : new long[] {0, 3, 5, UpdateSource.MAX_APK_BYTES + 1L}) {
            pending.add(new Response(APK, 200, DATA, invalidSize));
            pending.add(new Response(COPY, 200, DATA, -1));
            Files.delete(client.download(direct, cache, VERIFY, SILENT));
            done(cache);
        }
        expect(APK, 200, new byte[]{42});
        expect(COPY, 200, DATA);
        Files.delete(client.download(direct, cache, VERIFY, SILENT));
        done(cache);
        expect(APK, -1, null);
        expect(COPY, 200, new byte[]{42});
        try {
            client.download(direct, cache, VERIFY, SILENT);
            throw new AssertionError("Unverified APK accepted");
        } catch (GeneralSecurityException expected) {}
        done(cache);
        expect(APK, 200, DATA);
        try {
            client.download(direct, cache, VERIFY, (source, bytes, size) -> {
                if (bytes > 0) throw new CancellationException();
            });
            throw new AssertionError("Cancellation ignored");
        } catch (CancellationException expected) {}
        done(cache);
        if (store.load() != null) throw new AssertionError("Changed UI before user consent");
        expect(PRIMARY, -1, null);
        expect(BACKUP, 200, raw);
        UpdateClient.Check alternate = client.check(store, 22);
        expect(COPY, 404, null);
        expect(APK, 200, DATA);
        Files.delete(client.download(alternate, cache, VERIFY, SILENT));
        done(cache);

        PackUi.main(new String[] {fixture.toString(), "fixture", "24", "22", "1.5.3",
                dir.toString(), bundle.toString()});
        byte[] update = Files.readAllBytes(bundle);
        // The mirror can still contain the previous signed build after GitHub
        // has been updated. Neither equal nor lower mirror versions can hide it.
        for (int mirrorCode : new int[]{22, 23}) {
            PackUi.main(new String[] {fixture.toString(), "fixture", String.valueOf(mirrorCode), "22",
                    mirrorCode == 22 ? "1.5.1" : VERSION, dir.toString(), bundle.toString()});
            byte[] mirror = Files.readAllBytes(bundle);
            expect(BACKUP, 200, mirror);
            expect(PRIMARY, 200, update);
            UpdateClient.Check refreshed = client.check(store, 23, UpdateSource.SITE);
            if (refreshed.release == null || refreshed.release.ui.versionCode != 24 ||
                    refreshed.source != UpdateSource.GITHUB || !"1.5.3".equals(refreshed.latest))
                throw new AssertionError("Mirror hid a newer official release");
            done(cache);
            if (mirrorCode == 22) {
                expect(PRIMARY, 200, mirror);
                expect(BACKUP, 200, raw);
                UpdateClient.Check best = client.check(store, 25, UpdateSource.GITHUB);
                if (best.release != null || best.source != UpdateSource.SITE ||
                        !VERSION.equals(best.latest) || best.status == UpdateClient.Status.VERIFIED)
                    throw new AssertionError("Outdated sources claimed this client was current");
                done(cache);
            }
        }
        if (store.load() != null) throw new AssertionError("Checking a mirror changed the active UI");
        byte[] modified = update.clone();
        modified[modified.length - 1] ^= 1;
        expect(PRIMARY, 200, modified);
        expect(BACKUP, 200, update);
        UpdateClient.Check ui = client.check(store, 22);
        if (ui.source != UpdateSource.SITE || ui.release == null || ui.release.needsApk)
            throw new AssertionError("Expected a signed, UI-only update");
        try {
            client.download(ui, cache, VERIFY, SILENT);
            throw new AssertionError("Downloaded an APK for a UI-only update");
        } catch (IllegalArgumentException expected) {}
        done(cache);
        ui.release.commit();
        if (store.load().versionCode != 24) throw new AssertionError("Unable to commit verified UI");
        expect(PRIMARY, 200, update);
        if (client.check(store, 24, UpdateSource.GITHUB).release != null)
            throw new AssertionError("Automatic checks must not retry a failed cache");
        expect(PRIMARY, 200, update);
        UpdateClient.Check retry = client.check(store, 24, UpdateSource.GITHUB, true);
        if (retry.release == null || retry.release.needsApk || !retry.release.matchesCached(24))
            throw new AssertionError("An explicit retry of the exact rejected UI is allowed");
        expect(PRIMARY, 200, update);
        expect(BACKUP, 404, null);
        if (client.check(store, 25, UpdateSource.GITHUB, true).release != null)
            throw new AssertionError("Retry cannot downgrade a newer cache");
        expect(PRIMARY, 200, raw);
        if (client.check(store, 23, UpdateSource.GITHUB, true).release != null)
            throw new AssertionError("Retry cannot reoffer an old APK");
        Files.write(dir.resolve("mobile.js"), new byte[]{'b','2'});
        PackUi.main(new String[] {fixture.toString(), "fixture", "24", "22", "1.5.3",
                dir.toString(), bundle.toString()});
        byte[] changed = Files.readAllBytes(bundle);
        expect(PRIMARY, 200, changed);
        if (client.check(store, 24, UpdateSource.GITHUB, true).release != null)
            throw new AssertionError("Different signed contents at the same code are not a retry");
        expect(PRIMARY, 200, modified);
        expect(BACKUP, 200, modified);
        if (client.check(store, 24, UpdateSource.GITHUB, true).status != UpdateClient.Status.INVALID)
            throw new AssertionError("Retry must still reject invalid signatures");
        if (!Arrays.equals(update, Files.readAllBytes(dir.resolve("mobile.ui"))))
            throw new AssertionError("Checking a failed UI changed the active cache");
        done(cache);
        System.out.println("UpdateClient: signed fallback, manual retry, APK retries and cancellation passed");
    }
}
