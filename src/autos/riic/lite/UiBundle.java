package autos.riic.lite;

import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.InvalidKeyException;
import java.security.PublicKey;
import java.security.Signature;
import java.security.SignatureException;
import java.security.interfaces.RSAPublicKey;

/** Signed UI resources for one mobile shell protocol. All integers are big-endian. */
final class UiBundle {
    static final int MAX_BYTES = 524288;
    static final String DOMAIN = "autos.riic.lite\0mobile-ui\0v1\0";
    static final String ALGORITHM = "SHA256withRSA";
    final int versionCode, requiredNativeCode;
    final String versionName, js, css;

    static UiBundle verify(byte[] raw, PublicKey key) throws IOException, GeneralSecurityException {
        if (raw == null || raw.length > MAX_BYTES) throw new IOException("Invalid UI bundle size");
        if (!(key instanceof RSAPublicKey)) throw new InvalidKeyException("RSA public key required");
        // Signature length comes exclusively from the trusted key. No field from
        // the download is interpreted before the full payload is authenticated.
        int signatureBytes = (((RSAPublicKey) key).getModulus().bitLength() + 7) / 8;
        int size = raw.length - signatureBytes;
        if (size <= 0) throw new IOException("Truncated UI bundle");
        byte[] bytes = raw.clone();
        Signature verifier = Signature.getInstance(ALGORITHM);
        verifier.initVerify(key);
        verifier.update(bytes, 0, size);
        if (!verifier.verify(bytes, size, signatureBytes)) {
            throw new SignatureException("Invalid UI bundle signature");
        }
        return new UiBundle(new DataInputStream(new ByteArrayInputStream(bytes, 0, size)));
    }

    private UiBundle(DataInputStream input) throws IOException {
        for (int i = 0; i < DOMAIN.length(); i++) {
            if (input.readUnsignedByte() != DOMAIN.charAt(i)) throw new IOException("Unknown UI protocol");
        }
        versionCode = input.readInt();
        requiredNativeCode = input.readInt();
        versionName = readText(input, 32);
        if (requiredNativeCode < 1 || requiredNativeCode > versionCode ||
                !versionName.matches("(0|[1-9][0-9]*)(\\.(0|[1-9][0-9]*)){2}")) {
            throw new IOException("Invalid UI version");
        }
        js = readText(input, MAX_BYTES);
        css = readText(input, MAX_BYTES);
        if (input.available() != 0) throw new IOException("Trailing UI bundle data");
    }

    private static String readText(DataInputStream input, int limit) throws IOException {
        int length = input.readInt();
        // The stream is backed by only the authenticated portion of the file.
        if (length <= 0 || length > limit || length > input.available()) {
            throw new IOException("Invalid UI field size");
        }
        byte[] value = new byte[length];
        input.readFully(value);
        String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(value)).toString();
        if (text.indexOf('\0') >= 0 || text.trim().isEmpty()) throw new IOException("Invalid UI text");
        return text;
    }
}
