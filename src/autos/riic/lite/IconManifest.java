package autos.riic.lite;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UnsupportedEncodingException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** Pure index and matcher for bundled offline icons. */
final class IconManifest {
    static final class Entry {
        final String version;
        final String assetRel;

        Entry(String version, String assetRel) {
            this.version = version;
            this.assetRel = assetRel;
        }
    }

    static final class Match {
        final String assetPath;
        final String mimeType;

        Match(String assetPath, String mimeType) {
            this.assetPath = assetPath;
            this.mimeType = mimeType;
        }
    }

    private IconManifest() {}

    static Map<String, Entry> parse(InputStream input) throws IOException {
        Map<String, Entry> map = new HashMap<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            for (String line; (line = reader.readLine()) != null;) {
                if (!line.isEmpty() && line.charAt(line.length() - 1) == '\r') {
                    line = line.substring(0, line.length() - 1);
                }
                if (line.isEmpty()) continue;
                int tab = line.indexOf('\t');
                if (tab <= 0) {
                    throw new IOException("Invalid manifest line");
                }
                int tab2 = line.indexOf('\t', tab + 1);
                if (tab2 >= 0 && line.indexOf('\t', tab2 + 1) >= 0) {
                    throw new IOException("Invalid manifest line");
                }
                String rel = line.substring(0, tab);
                String version = tab2 < 0 ? line.substring(tab + 1) : line.substring(tab + 1, tab2);
                String assetRel = tab2 < 0 ? rel : line.substring(tab2 + 1);
                if (!isSafeRelPath(rel) || !isSafeRelPath(assetRel) ||
                        mimeType(rel) == null || mimeType(assetRel) == null) {
                    throw new IOException("Invalid manifest entry");
                }
                map.put(rel, new Entry(version, assetRel));
            }
        }
        return Collections.unmodifiableMap(map);
    }

    static Match match(Map<String, Entry> manifest, String path, String rawQuery) {
        if (manifest == null || manifest.isEmpty() || path == null || !path.startsWith("/")) return null;
        if (path.indexOf('\\') >= 0 || path.indexOf('\0') >= 0 || path.indexOf('\r') >= 0 ||
                path.indexOf('\n') >= 0 || path.contains("..") || path.contains("//")) {
            return null;
        }
        String rel = path.substring(1);
        Entry entry = manifest.get(rel);
        if (entry == null) return null;
        if (!matchesQuery(entry.version, rawQuery)) return null;
        String mime = mimeType(rel);
        return mime == null ? null : new Match("icons/" + entry.assetRel, mime);
    }

    private static boolean matchesQuery(String expectedVersion, String rawQuery) {
        if (expectedVersion.isEmpty()) {
            return rawQuery == null || rawQuery.isEmpty();
        }
        if (rawQuery == null || rawQuery.isEmpty()) return false;
        String actualVersion = null;
        int start = 0;
        while (start <= rawQuery.length()) {
            int amp = rawQuery.indexOf('&', start);
            String pair = amp < 0 ? rawQuery.substring(start) : rawQuery.substring(start, amp);
            if (!pair.isEmpty()) {
                int eq = pair.indexOf('=');
                if (eq <= 0) return false;
                String key = decodeComponent(pair.substring(0, eq));
                if (!"v".equals(key) || actualVersion != null) return false;
                actualVersion = decodeComponent(pair.substring(eq + 1));
            }
            if (amp < 0) break;
            start = amp + 1;
        }
        return expectedVersion.equals(actualVersion);
    }

    private static String decodeComponent(String value) {
        try {
            return URLDecoder.decode(value.replace("+", "%2B"), "UTF-8");
        } catch (UnsupportedEncodingException | IllegalArgumentException e) {
            return "";
        }
    }

    static boolean isSafeRelPath(String rel) {
        return rel.equals("icon.png") ||
                (rel.startsWith("images/") && !rel.contains("..") && !rel.contains("//") &&
                 rel.indexOf('\\') < 0 && rel.indexOf('\0') < 0 && rel.indexOf(':') < 0);
    }

    static String mimeType(String rel) {
        if (rel.endsWith(".webp")) return "image/webp";
        if (rel.endsWith(".png")) return "image/png";
        if (rel.endsWith(".svg")) return "image/svg+xml";
        return null;
    }
}
