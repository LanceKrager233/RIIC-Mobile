package autos.riic.lite;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;

public final class PendingExportTest {
    private interface Action { void run() throws IOException; }

    private static void rejects(Action action) throws IOException {
        try {
            action.run();
            throw new AssertionError("Expected a rejected export");
        } catch (IOException expected) {}
    }

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]).resolve("pending-exports");
        PendingExport.prune(dir); // first launch, no directory yet
        String roster = PendingExport.newToken(), shift = PendingExport.newToken();
        String name = "endfield-roster.json";
        assert PendingExport.isCycle("arknights-infra-schedule-maa-cycle-2.json");
        assert PendingExport.isCycle("十二小时.作业图.cycle-1.maa.json");
        assert !PendingExport.isCycle("arknights-infra-schedule-maa.json");
        assert !PendingExport.isCycle(name);
        byte[] bytes = "{\"operators\":[\"米米诺\"]}".getBytes(StandardCharsets.UTF_8);
        String data = Base64.getEncoder().encodeToString(bytes);
        PendingExport.stage(dir, roster, name, data);
        PendingExport.stage(dir, shift, "第 1 班排班图.png", "AQID");
        rejects(() -> PendingExport.stage(dir, roster, name, "AQID"));
        assert PendingExport.validQueue(Arrays.asList(roster, shift), new int[]{data.length(), 4});
        assert !PendingExport.validQueue(Arrays.asList(roster, roster), new int[]{4, 4});
        assert !PendingExport.validQueue(Collections.singletonList(shift), new int[]{-1});
        assert !PendingExport.validQueue(Collections.singletonList(shift), new int[]{3});
        assert !PendingExport.validQueue(Collections.singletonList(shift), new int[]{1, 2});
        assert !PendingExport.validQueue(Collections.singletonList("../other"), new int[]{4});
        assert !PendingExport.validQueue(Arrays.asList(roster, shift, PendingExport.newToken()),
                new int[]{PendingExport.MAX_BASE64, PendingExport.MAX_BASE64, 4});
        ArrayList<String> many = new ArrayList<>();
        int[] lengths = new int[17];
        Arrays.fill(lengths, 4);
        for (int i = 0; i < lengths.length; i++) many.add(PendingExport.newToken());
        assert !PendingExport.validQueue(many, lengths);

        // Simulate a new Activity with only the token list, then a failed destination and retry.
        for (int attempt = 0; attempt < 2; attempt++) {
            PendingExport restored = PendingExport.recover(dir, roster);
            assert restored.name.equals(name) && Arrays.equals(restored.bytes, bytes) &&
                    restored.encodedLength() == data.length();
        }
        PendingExport.discard(dir, roster);
        rejects(() -> PendingExport.recover(dir, roster));
        assert PendingExport.recover(dir, shift).name.equals("第 1 班排班图.png");
        assert Arrays.equals(PendingExport.recover(dir, shift).bytes, new byte[]{1, 2, 3});
        rejects(() -> PendingExport.recover(dir, "../other"));
        rejects(() -> PendingExport.stage(dir, PendingExport.newToken(), name, ""));
        rejects(() -> PendingExport.stage(dir, PendingExport.newToken(), name, "A;ID"));

        String limit = PendingExport.newToken();
        byte[] max = new byte[PendingExport.MAX_BYTES];
        max[max.length - 1] = 43;
        PendingExport.stage(dir, limit, name, Base64.getEncoder().encodeToString(max));
        assert Arrays.equals(PendingExport.recover(dir, limit).bytes, max);
        PendingExport.discard(dir, limit);
        // An 8 MiB + 1 byte payload can have the exact same encoded length.
        String tooLarge = Base64.getEncoder().encodeToString(new byte[max.length + 1]);
        assert tooLarge.length() == PendingExport.MAX_BASE64;
        rejects(() -> PendingExport.stage(dir, limit, name, tooLarge));
        rejects(() -> PendingExport.recover(dir, limit));

        Path file = dir.resolve(shift + ".pending");
        byte[] original = Files.readAllBytes(file);
        Files.write(dir.resolve(roster + ".pending"), original);
        rejects(() -> PendingExport.recover(dir, roster)); // right size, wrong queue entry
        PendingExport.discard(dir, roster);
        Files.write(file, Arrays.copyOf(original, original.length - 1));
        rejects(() -> PendingExport.recover(dir, shift));
        byte[] corrupt = original.clone();
        corrupt[corrupt.length - 9] ^= 0x10;
        Files.write(file, corrupt);
        rejects(() -> PendingExport.recover(dir, shift));
        Files.write(file, Arrays.copyOf(original, original.length + 1));
        rejects(() -> PendingExport.recover(dir, shift));
        Files.write(file, original);

        Path partial = Files.write(dir.resolve(PendingExport.newToken() + ".part"), new byte[1]);
        Path unrelated = Files.write(dir.resolve("other.pending"), new byte[1]);
        for (Path old : Arrays.asList(file, partial, unrelated)) Files.setLastModifiedTime(old, FileTime.fromMillis(10));
        rejects(() -> PendingExport.recover(dir, shift));
        PendingExport.stage(dir, roster, name, data);
        PendingExport.prune(dir);
        assert !Files.exists(file) && !Files.exists(partial) && Files.exists(unrelated);
        assert Arrays.equals(PendingExport.recover(dir, roster).bytes, bytes);
        PendingExport.discard(dir, roster);
        System.out.println("PendingExport: restore, queue bounds, integrity, retry, retention and cleanup passed");
    }
}
