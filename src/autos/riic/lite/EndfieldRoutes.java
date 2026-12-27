package autos.riic.lite;

import java.util.regex.Pattern;

/** Only packaged entries may use the mobile Endfield bridge. Never replay account URLs. */
final class EndfieldRoutes {
    private EndfieldRoutes() {}
    static final String ORIGIN = "https://dj.riic.autos";
    private static final String PREFIX = "/.riic-endfield/";
    private static final Pattern BUNDLE = Pattern.compile("assets/[a-zA-Z0-9_][a-zA-Z0-9._-]*[.](js|css|woff2?|otf|ttf)");
    private static final Pattern IMAGE = Pattern.compile("images/(?:game|partners)/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_][a-zA-Z0-9._-]*[.](png|webp|jpg)");

    static boolean page(String path) {
        if (path == null) return false;
        switch (path) {
            case "": case "/": case "/manual": case "/skills": case "/skland":
            case "/settings": case "/mobile": case "/backup": case "/docs": case "/changelog": case "/step": case "/roster":
                return true;
            default: return false;
        }
    }

    static String resource(String path) {
        if (path == null || path.length() > 320 || path.contains("..")) return null;
        if (path.startsWith(PREFIX)) {
            String asset = path.substring(PREFIX.length());
            return BUNDLE.matcher(asset).matches() ? asset : null;
        }
        if (path.startsWith("/images/") && IMAGE.matcher(path.substring(1)).matches()) return path.substring(1);
        return null;
    }

    static String mime(String asset) {
        switch (asset.substring(asset.lastIndexOf('.') + 1)) {
            case "js": return "application/javascript";
            case "css": return "text/css";
            case "html": return "text/html";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "webp": return "image/webp";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "otf": return "font/otf";
            case "ttf": return "font/ttf";
            default: throw new IllegalArgumentException("Unknown local asset");
        }
    }

    static boolean permitsImport(String path, String[] types) {
        if (!"/backup".equals(path) || types == null || types.length == 0) return false;
        for (String type : types) {
            if (!"application/json".equalsIgnoreCase(type) && !".json".equalsIgnoreCase(type)) return false;
        }
        return true;
    }

    static boolean permitsExport(String message) {
        if ("!size".equals(message) || "!error".equals(message)) return true;
        if (message == null) return false;
        int end = message.indexOf('\n');
        if (end < 1 || end > 48 || end == message.length() - 1) return false;
        switch (message.substring(0, end)) {
            case "endfield-roster.json": case "endfield-schedule.json":
            case "endfield-workspace.json": case "endfield-storage-backup.json":
                return true;
            case "endfield-schedule.png":
                // Base64 PNG signature and the 13-byte IHDR length. Documents
                // still verifies the decoded image via Album before prompting.
                return message.startsWith("iVBORw0KGgoAAAAN", end + 1);
            default: return false;
        }
    }
}
