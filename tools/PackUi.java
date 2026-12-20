package autos.riic.lite;

import java.io.ByteArrayOutputStream;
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

    public static void main(String[] args) throws Exception {
        if (args.length != 7) {
            throw new IllegalArgumentException("PackUi <store> <alias> <versionCode> <requiredNativeCode> <versionName> <assetsDir> <outFile>");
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
        UiBundle.verify(bundle, store.getCertificate(args[1]).getPublicKey());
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
