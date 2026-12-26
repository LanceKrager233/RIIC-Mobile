package autos.riic.lite;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;

public final class OfflineIconsTest {
    private static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
    }

    public static void main(String[] args) throws IOException {
        String sample =
                "icon.png\t\n" +
                "images/profession/先锋.webp\t\timages/profession/_ue58588e9948b.webp\n" +
                "images/operator-portraits/002_amiya.webp\tsha256-abc123\n" +
                "images/building-skills/bskill_ctrl_lda.png\t2-6f16a46db163\n" +
                "images/ui/facility-grid.svg\t\n";
        Map<String, IconManifest.Entry> manifest = IconManifest.parse(
                new ByteArrayInputStream(sample.getBytes(StandardCharsets.UTF_8)));
        check(manifest.size() == 5, "manifest size");

        IconManifest.Match rootIcon = IconManifest.match(manifest, "/icon.png", null);
        check(rootIcon != null && "icons/icon.png".equals(rootIcon.assetPath) &&
                "image/png".equals(rootIcon.mimeType), "root icon");

        IconManifest.Match prof = IconManifest.match(manifest, "/images/profession/先锋.webp", "");
        check(prof != null && "icons/images/profession/_ue58588e9948b.webp".equals(prof.assetPath) &&
                "image/webp".equals(prof.mimeType), "unversioned profession icon");
        check(IconManifest.match(manifest, "/images/profession/先锋.webp", "v=new") == null,
                "unversioned rejects unexpected query");

        IconManifest.Match portrait = IconManifest.match(
                manifest, "/images/operator-portraits/002_amiya.webp", "v=sha256-abc123");
        check(portrait != null && "image/webp".equals(portrait.mimeType), "versioned portrait match");
        check(IconManifest.match(manifest, "/images/operator-portraits/002_amiya.webp", "v=sha256-other") == null,
                "mismatched version falls back to network");
        check(IconManifest.match(manifest, "/images/operator-portraits/002_amiya.webp", null) == null,
                "missing version falls back to network");
        check(IconManifest.match(manifest, "/images/operator-portraits/002_amiya.webp", "v=sha256-abc123&extra=1") == null,
                "extra query falls back to network");

        IconManifest.Match svg = IconManifest.match(manifest, "/images/ui/facility-grid.svg", null);
        check(svg != null && "image/svg+xml".equals(svg.mimeType), "svg mime");

        check(IconManifest.match(manifest, "/images/operator-portraits/999_new.webp", "v=1") == null,
                "unknown operator falls back to network");
        check(IconManifest.match(manifest, "/images/operator-portraits/../icon.png", null) == null,
                "path traversal blocked");
        check(IconManifest.match(manifest, "/images//profession/先锋.webp", null) == null,
                "double slash blocked");
        check(IconManifest.match(manifest, "/images/profession\\先锋.webp", null) == null,
                "backslash blocked");

        for (String bad : new String[]{
                "../secret.png\t",
                "images/a/b.jpg\t",
                "brokenline",
                "images/a/ok.webp\t\t../bad.webp",
                "images/a/ok.webp\t\timages/a/bad.webp\textra"
        }) {
            try {
                IconManifest.parse(new ByteArrayInputStream(bad.getBytes(StandardCharsets.UTF_8)));
                throw new AssertionError("Accepted invalid manifest: " + bad);
            } catch (IOException expected) {}
        }
        System.out.println("OfflineIcons manifest checks passed");
    }
}
