package autos.riic.lite;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URISyntaxException;

/** Public release assets only. The caller must verify the downloaded bytes. */
final class UpdateSource {
    private static final String RELEASES = "/LanceKrager233/RIIC-Mobile/releases/";
    private static final String ROOT = "https://github.com" + RELEASES;
    private static final String VERSION = "(0|[1-9][0-9]*)(\\.(0|[1-9][0-9]*)){2}";
    private static final int MAX_REDIRECTS = 3;

    private UpdateSource() {}

    static String apkUrl(String versionName) {
        if (versionName == null || versionName.length() > 32 || !versionName.matches(VERSION))
            throw new IllegalArgumentException("Invalid version name");
        return ROOT + "download/v" + versionName + "/RIIC-Mobile-v" + versionName + ".apk";
    }

    static URI redirect(URI current, String location) throws IOException {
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
        if ("github.com".equalsIgnoreCase(host) && target.getRawQuery() == null &&
                target.getRawPath().matches(RELEASES + "download/v" + VERSION + "/RIIC-Mobile\\.ui"))
            return target;
        if ("release-assets.githubusercontent.com".equalsIgnoreCase(host)) return target;
        throw new IOException("Unexpected update source");
    }

    static byte[] fetch(int maxBytes) throws IOException {
        if (maxBytes <= 0) throw new IOException("Invalid download limit");
        URI next = URI.create(ROOT + "latest/download/RIIC-Mobile.ui");
        for (int redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
            HttpURLConnection connection = (HttpURLConnection) next.toURL().openConnection();
            try {
                connection.setInstanceFollowRedirects(false);
                connection.setUseCaches(false);
                connection.setConnectTimeout(6000);
                connection.setReadTimeout(8000);
                connection.setRequestProperty("Accept-Encoding", "identity");
                int status = connection.getResponseCode();
                if (status == 404) return null;
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    next = redirect(next, connection.getHeaderField("Location"));
                    continue;
                }
                if (status != 200) throw new IOException("Update HTTP " + status);
                long size = connection.getContentLengthLong();
                if (size == 0 || size > maxBytes) throw new IOException("Invalid update length");
                try (InputStream input = connection.getInputStream()) {
                    return readBody(input, size, maxBytes);
                }
            } finally {
                connection.disconnect();
            }
        }
        throw new IOException("Too many update redirects");
    }

    static byte[] readBody(InputStream input, long size, int maxBytes) throws IOException {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int count; (count = input.read(buffer)) != -1;) {
            if (count > maxBytes - body.size()) throw new IOException("Update too large");
            body.write(buffer, 0, count);
        }
        if (body.size() == 0 || (size >= 0 && body.size() != size))
            throw new IOException("Incomplete update");
        return body.toByteArray();
    }
}
