package autos.riic.lite;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.util.Arrays;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Desktop-only release tool. Never include this class in the APK. */
public final class PackUi {
    private static byte[] asset(Path file) throws IOException {
        if (!Files.isRegularFile(file) || Files.size(file) > UiBundle.MAX_BYTES) {
            throw new IOException("Missing or oversized UI asset: " + file.getFileName());
        }
        return Files.readAllBytes(file);
    }

    private static void writeField(DataOutputStream out, byte[] value) throws IOException {
        out.writeInt(value.length);
        out.write(value);
    }

    private static void compare(ZipFile apk, String name, String field) throws IOException {
        ZipEntry entry = apk.getEntry("assets/" + name);
        byte[] expected = field.getBytes(StandardCharsets.UTF_8);
        if (entry == null || entry.getSize() != expected.length) {
            throw new IOException("Missing or mismatched APK asset: " + name);
        }
        byte[] actual = new byte[expected.length];
        try (DataInputStream in = new DataInputStream(apk.getInputStream(entry))) {
            in.readFully(actual);
            if (in.read() != -1 || !Arrays.equals(expected, actual)) {
                throw new IOException("APK and signed UI differ: " + name);
            }
        }
    }

    public static void main(String[] args) throws Exception {
        // Audit an existing candidate without opening any private key. The
        // caller supplies the verified APK signer's public certificate on stdin.
        if (args.length == 5 && "--verify-pair".equals(args[0])) {
            java.security.cert.Certificate signer = java.security.cert.CertificateFactory
                    .getInstance("X.509").generateCertificate(System.in);
            UiBundle verified = UiBundle.verify(asset(Paths.get(args[2])), signer.getPublicKey());
            if (verified.requiredNativeCode < 29) {
                throw new IOException("This interface requires the Endfield Android shell");
            }
            if (verified.versionCode != Integer.parseInt(args[3]) || !verified.versionName.equals(args[4])) {
                throw new IOException("APK and interface versions differ");
            }
            try (ZipFile apk = new ZipFile(args[1])) {
                compare(apk, "mobile.js", verified.js);
                compare(apk, "mobile.css", verified.css);
            }
            System.out.println("Verified paired UI " + verified.versionName);
            return;
        }
        if (args.length != 7 && args.length != 8) {
            throw new IllegalArgumentException("PackUi <store> <alias> <versionCode> <requiredNativeCode> <versionName> <assetsDir> <outFile> [pairedApk]");
        }
        Path assets = Paths.get(args[5]);
        Path output = Paths.get(args[6]).toAbsolutePath();
        if (!"RIIC-Mobile.ui".equals(output.getFileName().toString())) {
            throw new IllegalArgumentException("Use RIIC-Mobile.ui as the output name");
        }
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        DataOutputStream out = new DataOutputStream(bytes);
        out.writeBytes(UiBundle.DOMAIN);
        out.writeInt(Integer.parseInt(args[2]));
        out.writeInt(Integer.parseInt(args[3]));
        writeField(out, args[4].getBytes(StandardCharsets.UTF_8));
        writeField(out, asset(assets.resolve("mobile.js")));
        writeField(out, asset(assets.resolve("mobile.css")));
        if (bytes.size() >= UiBundle.MAX_BYTES) throw new IOException("UI payload too large");

        String password = System.getenv("RIIC_LITE_KS_PASS");
        if (password == null || password.isEmpty()) throw new IllegalStateException("Missing signing password");
        char[] secret = password.toCharArray();
        KeyStore store = KeyStore.getInstance("PKCS12");
        Signature signer = Signature.getInstance(UiBundle.ALGORITHM);
        try (InputStream in = Files.newInputStream(Paths.get(args[0]))) {
            store.load(in, secret);
            if (!store.isKeyEntry(args[1])) throw new IllegalArgumentException("Missing signing key");
            signer.initSign((PrivateKey) store.getKey(args[1], secret));
        } finally {
            Arrays.fill(secret, '\0');
        }
        signer.update(bytes.toByteArray());
        bytes.write(signer.sign());
        byte[] bundle = bytes.toByteArray();
        // Use the actual client parser to verify format and signature before replacing a release.
        UiBundle verified = UiBundle.verify(bundle, store.getCertificate(args[1]).getPublicKey());
        if (args.length == 8) {
            try (ZipFile apk = new ZipFile(args[7])) {
                compare(apk, "mobile.js", verified.js);
                compare(apk, "mobile.css", verified.css);
            }
            System.out.println("APK and signed UI scripts and styles match.");
        }
        Files.createDirectories(output.getParent());
        Path temp = Files.createTempFile(output.getParent(), ".riic-ui-", ".tmp");
        try {
            Files.write(temp, bundle);
            Files.move(temp, output, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
    }
}
