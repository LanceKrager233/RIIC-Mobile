package autos.riic.lite;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** First-party client, served from the signed APK at the existing storage origin.
 *  Cookies and requests to /api/ remain entirely within WebView's network stack. */
final class EndfieldAssets {
    private EndfieldAssets() {}
    static final Uri ORIGIN = Uri.parse(EndfieldRoutes.ORIGIN);
    private static final String POLICY = "default-src 'self'; base-uri 'none'; object-src 'none'; " +
            "frame-ancestors 'none'; script-src 'self'; worker-src 'self'; " +
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; " +
            "font-src 'self' data:; form-action 'self'";

    static boolean host(Uri uri) {
        if (uri == null || !"https".equals(uri.getScheme())) return false;
        String authority = uri.getEncodedAuthority();
        return "dj.riic.autos".equalsIgnoreCase(authority) || "dj.riic.autos:443".equalsIgnoreCase(authority);
    }

    static boolean page(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        return host(uri) && EndfieldRoutes.page(uri.getEncodedPath());
    }

    static String resumeUrl(String url) {
        if (!page(url)) return EndfieldRoutes.ORIGIN + "/";
        String path = Uri.parse(url).getEncodedPath();
        return EndfieldRoutes.ORIGIN + (path.isEmpty() ? "/" : path);
    }

    static WebResourceResponse intercept(AssetManager assets, WebResourceRequest req) {
        Uri uri = req.getUrl();
        if (!host(uri)) return null;
        String path = uri.getEncodedPath();
        boolean main = req.isForMainFrame();
        if (main && (!EndfieldRoutes.page(path) || !"GET".equals(req.getMethod()))) return missing();
        if (!"GET".equals(req.getMethod())) return null;
        String name = main ? "index.html" : EndfieldRoutes.resource(path);
        if (name == null) return path != null && path.startsWith("/.riic-endfield/") ? missing() : null;
        try {
            InputStream data = assets.open("endfield/" + name, AssetManager.ACCESS_STREAMING);
            String mime = EndfieldRoutes.mime(name);
            Map<String, String> headers = new HashMap<>();
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Cache-Control", "no-store");
            if (main) headers.put("Content-Security-Policy", POLICY);
            return new WebResourceResponse(mime, main || mime.startsWith("text/") || name.endsWith(".js")
                    ? "UTF-8" : null, 200, "OK", headers, data);
        } catch (IOException unavailable) {
            // Never fall back to remotely provided entry points or executable chunks.
            return name.startsWith("images/") ? null : missing();
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
    }
}
