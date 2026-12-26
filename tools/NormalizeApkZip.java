package autos.riic.lite;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/** Rewrites Windows-backslash APK asset paths (e.g. aapt2 -A output) to ZIP forward slashes. */
public final class NormalizeApkZip {
    private NormalizeApkZip() {}

    public static void main(String[] args) throws IOException {
        if (args.length != 2) {
            throw new IllegalArgumentException("Usage: NormalizeApkZip <inputApk> <outputApk>");
        }
        File input = new File(args[0]);
        File output = new File(args[1]);
        byte[] buffer = new byte[16384];
        Set<String> seen = new HashSet<>();
        int normalized = 0;

        try (ZipFile zip = new ZipFile(input, StandardCharsets.UTF_8);
             ZipOutputStream out = new ZipOutputStream(new FileOutputStream(output), StandardCharsets.UTF_8)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                String rawName = entry.getName();
                String cleanName = rawName.replace('\\', '/');
                if (!cleanName.equals(rawName)) normalized++;
                if (!seen.add(cleanName)) {
                    throw new IOException("Duplicate entry after path normalization: " + cleanName);
                }

                ZipEntry copy = new ZipEntry(cleanName);
                if (entry.getTime() >= 0) {
                    copy.setTime(entry.getTime());
                }
                int method = entry.getMethod();
                if (entry.isDirectory() || method == ZipEntry.STORED) {
                    copy.setMethod(ZipEntry.STORED);
                    copy.setSize(entry.getSize());
                    copy.setCompressedSize(entry.getCompressedSize());
                    copy.setCrc(entry.getCrc());
                } else {
                    copy.setMethod(ZipEntry.DEFLATED);
                }
                out.putNextEntry(copy);
                if (!entry.isDirectory()) {
                    try (InputStream in = zip.getInputStream(entry)) {
                        for (int n; (n = in.read(buffer)) >= 0;) {
                            if (n > 0) out.write(buffer, 0, n);
                        }
                    }
                }
                out.closeEntry();
            }
        }
        System.out.println("Normalized " + normalized + " ZIP entry path(s)");
    }
}
