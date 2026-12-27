package autos.riic.lite;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.CheckedInputStream;
import java.util.zip.CheckedOutputStream;

/** Short-lived, app-private data for a document picker that can outlive the Activity. */
final class PendingExport {
    static final int MAX_BYTES = 8 * 1024 * 1024;
    static final int MAX_BASE64 = 4 * ((MAX_BYTES + 2) / 3);
    static final int MAX_COUNT = 16;
    static final int MAX_QUEUE = 2 * MAX_BASE64;
    private static final long RETENTION_MS = TimeUnit.HOURS.toMillis(6);
    private static final Pattern TOKEN = Pattern.compile("[0-9a-f]{32}");
    private static final Pattern OWN_FILE = Pattern.compile("[0-9a-f]{32}\\.(?:part|pending)");
    private static final Pattern CYCLE_FILE = Pattern.compile(
            "(?:arknights-infra-schedule-maa-cycle-[1-9][0-9]*|.+\\.cycle-[1-9][0-9]*\\.maa)\\.json");

    final String name;
    final byte[] bytes;

    private PendingExport(String name, byte[] bytes) {
        this.name = name;
        this.bytes = bytes;
    }

    static String newToken() { return UUID.randomUUID().toString().replace("-", ""); }

    static boolean isCycle(String name) { return CYCLE_FILE.matcher(name).matches(); }

    int encodedLength() { return 4 * ((bytes.length + 2) / 3); }

    static boolean validQueue(List<String> tokens, int[] lengths) {
        if (tokens == null || lengths == null || tokens.size() != lengths.length ||
                tokens.isEmpty() || tokens.size() > MAX_COUNT) return false;
        HashSet<String> seen = new HashSet<>();
        int total = 0;
        for (int i = 0; i < lengths.length; i++) {
            String token = tokens.get(i);
            if (token == null || !TOKEN.matcher(token).matches() || !seen.add(token) ||
                    lengths[i] <= 0 || lengths[i] > MAX_BASE64 || lengths[i] % 4 != 0) return false;
            total += lengths[i];
        }
        return total <= MAX_QUEUE;
    }

    private static Path file(Path dir, String token, String suffix) throws IOException {
        if (token == null || !TOKEN.matcher(token).matches()) throw new IOException("Invalid export token");
        return dir.resolve(token + suffix);
    }

    static PendingExport stage(Path dir, String token, String name, String encoded) throws IOException {
        Path part = file(dir, token, ".part");
        Path staged = file(dir, token, ".pending");
        if (name.isEmpty() || name.length() > 240 || encoded.isEmpty() || encoded.length() > MAX_BASE64 ||
                encoded.length() % 4 != 0)
            throw new IOException("Bad export size");
        if (Files.exists(staged, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Duplicate export");
        byte[] data;
        try { data = Base64.getDecoder().decode(encoded); }
        catch (IllegalArgumentException invalid) { throw new IOException("Invalid export payload", invalid); }
        // The largest legal padded Base64 string also fits one extra decoded byte.
        if (data.length == 0 || data.length > MAX_BYTES) throw new IOException("Bad payload size");
        Files.createDirectories(dir);
        CRC32 crc = new CRC32();
        try {
            try (DataOutputStream out = new DataOutputStream(new CheckedOutputStream(new BufferedOutputStream(
                    Files.newOutputStream(part, StandardOpenOption.CREATE_NEW)), crc))) {
                out.writeUTF(token);
                out.writeUTF(name);
                out.writeInt(data.length);
                out.write(data);
                out.writeLong(crc.getValue());
            }
            Files.move(part, staged, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            remove(part);
        }
        return new PendingExport(name, data);
    }

    static PendingExport recover(Path dir, String token) throws IOException {
        Path path = file(dir, token, ".pending");
        if (!Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS) || expired(path) ||
                Files.size(path) > MAX_BYTES + 1024) throw new IOException("Unavailable export");
        CRC32 crc = new CRC32();
        try (DataInputStream in = new DataInputStream(new CheckedInputStream(
                new BufferedInputStream(Files.newInputStream(path)), crc))) {
            if (!token.equals(in.readUTF())) throw new IOException("Wrong export");
            String name = in.readUTF();
            int length = in.readInt();
            if (name.isEmpty() || name.length() > 240 || length <= 0 || length > MAX_BYTES)
                throw new IOException("Bad export data");
            byte[] bytes = new byte[length];
            in.readFully(bytes);
            if (crc.getValue() != in.readLong() || in.read() != -1) throw new IOException("Damaged export");
            return new PendingExport(name, bytes);
        }
    }

    static void discard(Path dir, String token) {
        try { remove(file(dir, token, ".pending")); } catch (IOException ignored) {}
    }

    private static boolean expired(Path path) throws IOException {
        return System.currentTimeMillis() - Files.getLastModifiedTime(path).toMillis() > RETENTION_MS;
    }

    private static void remove(Path path) {
        try { Files.deleteIfExists(path); } catch (IOException | SecurityException ignored) {}
    }

    // A killed process may leave a partial write without any saved instance state.
    static void prune(Path dir) {
        try (DirectoryStream<Path> paths = Files.newDirectoryStream(dir)) {
            for (Path path : paths) {
                if (!OWN_FILE.matcher(path.getFileName().toString()).matches() ||
                        !Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) continue;
                try { if (expired(path)) remove(path); } catch (IOException ignored) {}
            }
        } catch (IOException | SecurityException ignored) {}
    }
}
