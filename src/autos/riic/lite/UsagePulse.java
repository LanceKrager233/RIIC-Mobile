package autos.riic.lite;

import java.io.IOException;
import java.io.OutputStream;
import java.net.CookieHandler;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;

/** Only the APK chooses the destination. No WebView cookies or device information. */
final class UsagePulse {
    static final long INTERVAL_MS = 120_000L;
    private final String origin, version;
    private volatile String id;
    private volatile boolean foreground;
    private long sentAt = -INTERVAL_MS;

    UsagePulse(String origin, String version, String consentOrigin, String savedId) {
        this.origin = origin;
        this.version = version;
        restore(consentOrigin, savedId);
    }

    void restore(String consentOrigin, String savedId) {
        if (available() && origin.equals(consentOrigin) && savedId != null &&
                savedId.matches("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"))
            id = savedId;
        else id = null;
    }

    boolean available() {
        return origin.startsWith("https://") && version != null &&
                version.matches("(?:0|[1-9][0-9]{0,5})(?:\\.(?:0|[1-9][0-9]{0,5})){2}");
    }

    boolean enabled() { return id != null; }
    boolean matches(String consentOrigin, String consentId) {
        return origin.equals(consentOrigin) && consentId != null && consentId.equals(id);
    }

    String enable() {
        if (!available()) throw new IllegalStateException("Missing reporting endpoint");
        id = UUID.randomUUID().toString();
        return id;
    }

    void disable() { id = null; }
    void foreground(boolean value) { foreground = value; }

    // Called by a single background executor using monotonic elapsed time.
    boolean send(long elapsed) throws IOException {
        String current = id;
        if (!foreground || current == null || elapsed - sentAt < INTERVAL_MS) return false;
        sentAt = elapsed;
        if (CookieHandler.getDefault() != null) throw new IOException("Unexpected cookie handler");
        byte[] data = ("{\"id\":\"" + current + "\",\"version\":\"" + version + "\"}")
                .getBytes(StandardCharsets.UTF_8);
        HttpsURLConnection connection = (HttpsURLConnection) new URL(origin + "/v1/pulse").openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(5000);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(data.length);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("User-Agent", "RIIC-Mobile");
            if (!foreground || !current.equals(id)) return false;
            try (OutputStream out = connection.getOutputStream()) {
                if (!foreground || !current.equals(id)) return false;
                out.write(data);
            }
            if (connection.getResponseCode() != 204) throw new IOException("Usage pulse refused");
            return true;
        } finally {
            connection.disconnect();
        }
    }
}
