package autos.riic.lite;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.GeneralSecurityException;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.util.Arrays;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Run in the isolated test directory created by test-ui.ps1. */
public final class UiBundleTest {
    private static int passed;

    private static void check(boolean valid, String test) {
        if (!valid) throw new AssertionError(test);
        passed++;
    }

    private static void reject(String test, byte[] bytes, PublicKey key) {
        try {
            UiBundle.verify(bytes, key);
        } catch (IOException | GeneralSecurityException expected) {
            passed++;
            return;
        }
        throw new AssertionError("Unexpected acceptance: " + test);
    }

    private static byte[] sign(byte[] payload, PrivateKey key) throws Exception {
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(payload);
        byte[] sig = signer.sign();
        return ByteBuffer.allocate(payload.length + sig.length).put(payload).put(sig).array();
    }

    private static byte[] changed(byte[] payload, int index, int value) {
        byte[] copy = payload.clone();
        copy[index] = (byte) value;
        return copy;
    }

    public static void main(String[] args) throws Exception {
        Path temp = Paths.get(args[0]);
        Path input = temp.resolve("fixture.p12");
        Path output = temp.resolve("RIIC-Mobile.ui");
        KeyStore store = KeyStore.getInstance("PKCS12");
        char[] password = System.getenv("RIIC_LITE_KS_PASS").toCharArray();
        PrivateKey signing;
        try (InputStream in = Files.newInputStream(input)) {
            store.load(in, password);
            signing = (PrivateKey) store.getKey("fixture", password);
        } finally {
            Arrays.fill(password, '\0');
        }
        PublicKey key = store.getCertificate("fixture").getPublicKey();
        String js = "(function () { return '排班'; })";
        String css = "#rm { color: #ffda29; }";
        Files.write(temp.resolve("mobile.js"), js.getBytes(StandardCharsets.UTF_8));
        Files.write(temp.resolve("mobile.css"), css.getBytes(StandardCharsets.UTF_8));
        String[] command = {input.toString(), "fixture", "12", "9", "1.4.2", temp.toString(), output.toString()};
        PackUi.main(command);
        byte[] original = Files.readAllBytes(output);
        UiBundle ui = UiBundle.verify(original, key);
        check(ui.versionCode == 12 && ui.requiredNativeCode == 9 && ui.versionName.equals("1.4.2")
                && js.equals(ui.js) && css.equals(ui.css), "signed UTF-8 round trip");

        Path apk = temp.resolve("paired.apk");
        try (ZipOutputStream zip = new ZipOutputStream(Files.newOutputStream(apk))) {
            for (String name : new String[] { "mobile.js", "mobile.css" }) {
                zip.putNextEntry(new ZipEntry("assets/" + name));
                zip.write(Files.readAllBytes(temp.resolve(name)));
                zip.closeEntry();
            }
        }
        String[] paired = Arrays.copyOf(command, 8);
        paired[7] = apk.toString();
        PackUi.main(paired);
        check(Arrays.equals(original, Files.readAllBytes(output)), "paired package");

        KeyPairGenerator other = KeyPairGenerator.getInstance("RSA");
        other.initialize(2048);
        reject("foreign signer", original, other.generateKeyPair().getPublic());
        reject("modified domain", changed(original, 0, 'b'), key);
        reject("modified signature", changed(original, original.length - 1, original[original.length-1] ^ 1), key);
        reject("truncated", Arrays.copyOf(original, original.length - 1), key);
        reject("appended", Arrays.copyOf(original, original.length + 1), key);
        reject("empty", new byte[0], key);
        reject("oversized", new byte[UiBundle.MAX_BYTES + 1], key);

        Files.write(temp.resolve("mobile.css"), css.replace("ffda29", "ffffff").getBytes(StandardCharsets.UTF_8));
        try {
            PackUi.main(paired);
            throw new AssertionError("Different APK and UI styles must fail");
        } catch (IOException expected) {
            check(expected.getMessage().contains("mobile.css") && Arrays.equals(original, Files.readAllBytes(output)),
                    "mismatched pair does not replace signed file");
        }
        PackUi.main(command);
        byte[] replacement = Files.readAllBytes(output);
        check(!UiBundle.verify(replacement, key).css.equals(css), "atomic replacement");
        int end = original.length - 256; // The fixture uses a 2048-bit test key.
        int cssStart = end - css.getBytes(StandardCharsets.UTF_8).length;
        byte[] mixed = original.clone();
        System.arraycopy(replacement, cssStart, mixed, cssStart, end - cssStart);
        reject("asset from a different valid bundle", mixed, key);

        // Even authentic data must satisfy the package, protocol, size and text rules.
        byte[] payload = Arrays.copyOf(original, end);
        int code = UiBundle.DOMAIN.length();
        int name = code + 12;
        int jsLength = name + 5;
        reject("wrong package", sign(changed(payload, 0, 'b'), signing), key);
        reject("wrong protocol", sign(changed(payload, code - 2, '9'), signing), key);
        reject("negative code", sign(changed(payload, code, 255), signing), key);
        reject("zero required code", sign(changed(payload, code + 7, 0), signing), key);
        reject("required above release", sign(changed(payload, code + 7, 13), signing), key);
        reject("unsafe version", sign(changed(payload, name + 1, '/'), signing), key);
        reject("negative length", sign(changed(payload, jsLength, 255), signing), key);
        reject("overflow length", sign(changed(payload, jsLength, 127), signing), key);
        reject("empty JS", sign(changed(payload, jsLength + 3, 0), signing), key);
        reject("malformed UTF-8", sign(changed(payload, cssStart, 255), signing), key);
        reject("truncated CSS", sign(Arrays.copyOf(payload, end - 1), signing), key);
        reject("trailing bytes", sign(Arrays.copyOf(payload, end + 1), signing), key);

        command[4] = "1.2-beta";
        try {
            PackUi.main(command);
            throw new AssertionError("Invalid version accepted");
        } catch (IOException expected) {
            check(Arrays.equals(replacement, Files.readAllBytes(output)), "bad release preserved previous output");
        }
        System.out.println("UI bundle checks passed: " + passed);
    }
}
