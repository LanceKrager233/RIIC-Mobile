package autos.riic.lite;

import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.util.concurrent.CancellationException;

/** Checks a signed release and downloads its APK independently: either request can fail over. */
final class UpdateClient {
    enum Status { VERIFIED, BEHIND, MISSING, OFFLINE, INVALID }

    static final class Check {
        final UiStore.Release release;
        final UpdateSource source;
        final Status status;
        final String latest;

        private Check(UiStore.Release release, UpdateSource source, Status status, String latest) {
            this.latest = latest;
            this.release = release;
            this.source = source;
            this.status = status;
        }
    }

    interface Verify { void apk(Path file, UiBundle expected) throws GeneralSecurityException; }
    interface Progress { void report(UpdateSource source, int bytes, long total); }
    private final UpdateSource.Open open;

    UpdateClient() { this(uri -> (HttpURLConnection) uri.toURL().openConnection()); }
    UpdateClient(UpdateSource.Open open) { this.open = open; }

    Check check(UiStore store, int current) {
        return check(store, current, UpdateSource.GITHUB);
    }

    Check check(UiStore store, int current, UpdateSource first) {
        return check(store, current, first, false);
    }

    Check check(UiStore store, int current, UpdateSource first, boolean retryCached) {
        Status failure = Status.MISSING;
        Check best = null;
        int bestCode = 0;
        UpdateSource other = first == UpdateSource.GITHUB ? UpdateSource.SITE : UpdateSource.GITHUB;
        for (UpdateSource source : new UpdateSource[]{first, other}) {
            byte[] raw;
            try {
                raw = source.fetchUi(open);
            } catch (IOException | RuntimeException unavailable) {
                if (failure != Status.INVALID) failure = Status.OFFLINE;
                continue;
            }
            if (raw == null) continue;
            try {
                UiStore.Release verified = store.verified(raw);
                boolean eligible = store.newer(verified, current) || (retryCached && verified.matchesCached(current));
                if (eligible) return new Check(verified, source, Status.VERIFIED, verified.ui.versionName);
                // A valid signature says nothing about mirror freshness. Try
                // GitHub when the site has no update, or the other source when
                // even the official release is older than the active client.
                int code = verified.ui.versionCode;
                if (code > bestCode) {
                    bestCode = code;
                    best = new Check(null, source, code < current ? Status.BEHIND : Status.VERIFIED,
                            verified.ui.versionName);
                }
                if (source == UpdateSource.GITHUB && code >= current) return best;
            } catch (IOException | GeneralSecurityException | RuntimeException invalid) {
                failure = Status.INVALID;
            }
        }
        return best != null ? best : new Check(null, null, failure, null);
    }

    /** The caller owns the returned private file. No partial or unverified file is published. */
    Path download(Check offer, Path cache, Verify verify, Progress progress)
            throws IOException, GeneralSecurityException {
        if (offer.release == null || !offer.release.needsApk)
            throw new IllegalArgumentException("No Android update offered");
        UiBundle expected = offer.release.ui;
        UpdateSource other = offer.source == UpdateSource.SITE ? UpdateSource.GITHUB : UpdateSource.SITE;
        GeneralSecurityException invalid = null;
        for (UpdateSource source : new UpdateSource[] {offer.source, other}) {
            Path temp = Files.createTempFile(cache, "riic-update-", ".apk");
            boolean verified = false;
            try {
                try (OutputStream file = Files.newOutputStream(temp)) {
                    source.fetchApk(open, expected.versionName, file,
                            (bytes, total) -> progress.report(source, bytes, total));
                }
                verify.apk(temp, expected);
                verified = true;
                return temp;
            } catch (CancellationException cancelled) {
                throw cancelled;
            } catch (GeneralSecurityException wrongPackage) {
                invalid = wrongPackage;
            } catch (IOException | RuntimeException unavailable) {
                // A working check does not guarantee that this host can serve the APK.
            } finally {
                if (!verified) Files.deleteIfExists(temp);
            }
        }
        if (invalid != null) throw invalid;
        throw new IOException("No APK source available");
    }
}
