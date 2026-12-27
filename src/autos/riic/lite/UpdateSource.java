package autos.riic.lite;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.concurrent.TimeUnit;

/** Fixed public sources. Neither a web page nor the downloaded bundle supplies a URL. */
enum UpdateSource {
    GITHUB, SITE;

    private static final String RELEASES = "/LanceKrager233/RIIC-Mobile/releases/";
    private static final String ROOT = "https://github.com" + RELEASES;
    private static final String MIRROR = "https://riic.autos/media/mobile/";
    private static final String UI = "RIIC-Mobile.ui";
    private static final String VERSION = "(0|[1-9][0-9]*)(\\.(0|[1-9][0-9]*)){2}";
    private static final int MAX_REDIRECTS = 3;
    static final int MAX_APK_BYTES = 64 * 1024 * 1024;

    interface Open { HttpURLConnection connect(URI uri) throws IOException; }
    interface Progress { void report(int bytes, long total); }

    static String apkName(String versionName) {
        if (versionName == null || versionName.length() > 32 || !versionName.matches(VERSION))
            throw new IllegalArgumentException("Invalid version name");
        return "RIIC-Mobile-v" + versionName + ".apk";
    }

    URI ui() {
        return URI.create((this == SITE ? MIRROR : ROOT + "latest/download/") + UI);
    }

    URI apk(String version) {
        String file = apkName(version);
        return URI.create((this == SITE ? MIRROR : ROOT + "download/v" + version + "/") + file);
    }

    URI redirect(URI current, String location) throws IOException {
        // The site hosts the actual files. Never follow a redirect to a login page,
        // another host or GitHub, which might be unreachable on this network.
        if (this == SITE) throw new IOException("Expected a direct download");
        if (location == null || location.isEmpty()) throw new IOException("Missing update redirect");
        URI target;
        try {
            target = current.resolve(new URI(location));
        } catch (URISyntaxException | IllegalArgumentException e) {
            throw new IOException("Invalid update redirect");
        }
        String host = target.getHost();
        if (!"https".equalsIgnoreCase(target.getScheme()) || target.getRawUserInfo() != null ||
                target.getFragment() != null || (target.getPort() != -1 && target.getPort() != 443))
            throw new IOException("Unsafe update redirect");
        // GitHub redirects latest -> tagged release -> expiring, signed CDN URL.
        if (current.equals(ui()) && "github.com".equalsIgnoreCase(host) && target.getRawQuery() == null &&
                target.getRawPath().matches(RELEASES + "download/v" + VERSION + "/RIIC-Mobile\\.ui"))
            return target;
        if ("release-assets.githubusercontent.com".equalsIgnoreCase(host) &&
                target.getRawPath().startsWith("/github-production-release-asset/")) return target;
        throw new IOException("Unexpected update source");
    }

    byte[] fetchUi(Open open) throws IOException {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        return fetch(open, ui(), body, UiBundle.MAX_BYTES, null, 20) ? body.toByteArray() : null;
    }

    void fetchApk(Open open, String version, OutputStream file, Progress progress) throws IOException {
        if (!fetch(open, apk(version), file, MAX_APK_BYTES, progress, 240))
            throw new IOException("APK not published");
    }

    private boolean fetch(Open open, URI next, OutputStream out, int maxBytes, Progress progress,
                          int timeoutSeconds) throws IOException {
        long start = System.nanoTime();
        for (int redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
            checkTime(start, timeoutSeconds);
            if (progress != null) progress.report(0, -1);
            HttpURLConnection connection = open.connect(next);
            try {
                connection.setInstanceFollowRedirects(false);
                connection.setUseCaches(false);
                connection.setConnectTimeout(5000);
                connection.setReadTimeout(progress == null ? 6500 : 12000);
                connection.setRequestProperty("Accept-Encoding", "identity");
                int status = connection.getResponseCode();
                if (status == 404) return false;
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    next = redirect(next, connection.getHeaderField("Location"));
                    continue;
                }
                if (status != 200) throw new IOException("Update HTTP " + status);
                long size = connection.getContentLengthLong();
                try (InputStream input = connection.getInputStream()) {
                    copy(input, out, size, maxBytes, progress, start, timeoutSeconds);
                    return true;
                }
            } finally {
                connection.disconnect();
            }
        }
        throw new IOException("Too many update redirects");
    }

    private static void checkTime(long start, int seconds) throws IOException {
        if (System.nanoTime() - start > TimeUnit.SECONDS.toNanos(seconds))
            throw new IOException("Update timed out");
    }

    static byte[] readBody(InputStream input, long size, int maxBytes) throws IOException {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        copy(input, body, size, maxBytes, null, System.nanoTime(), 20);
        return body.toByteArray();
    }

    private static void copy(InputStream input, OutputStream output, long size, int maxBytes,
                             Progress progress, long start, int seconds) throws IOException {
        if (size < -1 || size == 0 || size > maxBytes) throw new IOException("Invalid update length");
        byte[] buffer = new byte[32768];
        int written = 0;
        for (int count; (count = input.read(buffer)) != -1;) {
            checkTime(start, seconds);
            if (count > maxBytes - written || (size > 0 && written + count > size))
                throw new IOException("Update too large");
            output.write(buffer, 0, count);
            written += count;
            if (progress != null) progress.report(written, size);
        }
        if (written == 0 || (size >= 0 && written != size))
            throw new IOException("Incomplete update");
        // For chunked transfers the size becomes known only at EOF.
        if (size < 0 && progress != null) progress.report(written, written);
    }
}
