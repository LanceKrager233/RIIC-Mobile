package autos.riic.lite;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.util.Arrays;

public final class UpdateSourceTest {
    private static final String PATH = "/LanceKrager233/RIIC-Mobile/releases/download/v1.4.12/";
    private static final URI LATEST = URI.create(
            "https://github.com/LanceKrager233/RIIC-Mobile/releases/latest/download/RIIC-Mobile.ui");

    private static void rejectRedirect(String location) {
        try {
            UpdateSource.GITHUB.redirect(LATEST, location);
            throw new AssertionError("Unexpected redirect accepted");
        } catch (IOException expected) {}
    }

    private static void rejectBody(int bytes, long length) {
        try {
            UpdateSource.readBody(new ByteArrayInputStream(new byte[bytes]), length, 8193);
            throw new AssertionError("Unexpected body accepted");
        } catch (IOException expected) {}
    }

    public static void main(String[] args) throws IOException {
        String asset = PATH + "RIIC-Mobile.ui";
        URI release = URI.create("https://github.com" + asset);
        URI cdn = URI.create("https://release-assets.githubusercontent.com/github-production-release-asset/42/file?sig=x%2Fy");
        if (!release.equals(UpdateSource.GITHUB.redirect(LATEST, asset)) ||
                !release.equals(UpdateSource.GITHUB.redirect(LATEST, release.toString())) ||
                !cdn.equals(UpdateSource.GITHUB.redirect(release, cdn.toString())))
            throw new AssertionError("Release URL changed");

        for (String target : new String[] {null, "", "bad redirect", "http://github.com" + asset,
                "https://github.com:444" + asset, "https://user@github.com" + asset,
                "https://github.com@other.invalid" + asset, "https://github.com.evil.invalid" + asset,
                "//release-assets.githubusercontent.com.evil.invalid/file", "https://raw.githubusercontent.com/file",
                "https://user@release-assets.githubusercontent.com/file", "https://127.0.0.1/file",
                asset.replace("LanceKrager233", "other"), asset.replace("v1.4.12", "v1%2f.."),
                asset + ".apk", asset + "#fragment", asset + "?next=other"}) rejectRedirect(target);

        String apk = "https://github.com" + PATH + "RIIC-Mobile-v1.4.12.apk";
        if (!apk.equals(UpdateSource.GITHUB.apk("1.4.12").toString())) throw new AssertionError("Wrong APK URL");
        String mirror = "https://riic.autos/media/mobile/";
        if (!UpdateSource.SITE.ui().toString().equals(mirror + "RIIC-Mobile.ui") ||
                !UpdateSource.SITE.apk("1.4.12").toString().equals(mirror + "RIIC-Mobile-v1.4.12.apk"))
            throw new AssertionError("Wrong site path");
        for (String redirect : new String[] {LATEST.toString(), cdn.toString(), "/login", mirror + "RIIC-Mobile.ui"}) {
            try {
                UpdateSource.SITE.redirect(UpdateSource.SITE.ui(), redirect);
                throw new AssertionError("Mirror must be direct");
            } catch (IOException expectedFailure) {}
        }
        for (String invalid : new String[] {null, "", "1.0", "1.2.3.4", "v1.2.3", "1.0.0-beta", "1/2/3",
                "1.2.3?x", "1.2.3\n", "1.2.3/../x", "01.2.3", "1.0.123456789012345678901234567890"}) {
            try {
                UpdateSource.GITHUB.apk(invalid);
                throw new AssertionError("Invalid version accepted");
            } catch (IllegalArgumentException expected) {}
        }

        byte[] expected = new byte[8193];
        expected[8192] = 42;
        for (int length : new int[] {-1, expected.length}) {
            byte[] received = UpdateSource.readBody(new ByteArrayInputStream(expected), length, expected.length);
            if (!Arrays.equals(expected, received)) throw new AssertionError("Wrong update body");
        }
        rejectBody(0, -1);
        rejectBody(8194, -1);
        rejectBody(8194, 1);
        rejectBody(8192, 8193);
        System.out.println("UpdateSource checks passed");
    }
}
