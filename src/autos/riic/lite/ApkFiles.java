package autos.riic.lite;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;

/** Keep APKs private until Android verifies the publisher and the exact signed release. */
@SuppressWarnings("deprecation")
final class ApkFiles {
    static final String MIME = "application/vnd.android.package-archive";
    private static final int FLAGS = Build.VERSION.SDK_INT >= 28 ?
            PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;

    private ApkFiles() {}

    static PackageInfo installed(Context context) throws PackageManager.NameNotFoundException {
        return context.getPackageManager().getPackageInfo(context.getPackageName(), FLAGS);
    }

    static Signature signer(PackageInfo pkg) throws GeneralSecurityException {
        Signature[] signers = Build.VERSION.SDK_INT >= 28 ?
                (pkg.signingInfo == null ? null : pkg.signingInfo.getApkContentsSigners()) : pkg.signatures;
        if (signers == null || signers.length != 1 || signers[0] == null)
            throw new GeneralSecurityException("Missing unique APK signer");
        return signers[0];
    }

    static void verify(Context app, Path apk, UiBundle expected) throws GeneralSecurityException {
        verify(app, apk, expected.versionName, expected.versionCode);
    }

    static void verify(Context app, Path apk, String versionName, int versionCode) throws GeneralSecurityException {
        try {
            PackageInfo current = installed(app);
            PackageInfo pkg = app.getPackageManager().getPackageArchiveInfo(apk.toString(), FLAGS);
            if (pkg == null || !current.packageName.equals(pkg.packageName) ||
                    !versionName.equals(pkg.versionName) ||
                    code(pkg) != versionCode || code(pkg) <= code(current) ||
                    !signer(current).equals(signer(pkg)))
                throw new GeneralSecurityException("APK does not match signed update");
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            throw new GeneralSecurityException("Cannot verify APK", e);
        }
    }

    private static long code(PackageInfo pkg) {
        return Build.VERSION.SDK_INT >= 28 ? pkg.getLongVersionCode() : pkg.versionCode;
    }

    @android.annotation.TargetApi(29)
    static void saveDownload(ContentResolver resolver, String name, Path file) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, MIME);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/");
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri item = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (item == null) throw new IOException("Cannot create download");
        boolean complete = false;
        try {
            write(resolver, item, file);
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            if (resolver.update(item, values, null, null) != 1) throw new IOException("Cannot publish APK");
            complete = true;
        } finally {
            if (!complete) resolver.delete(item, null, null);
        }
    }

    static void write(ContentResolver resolver, Uri item, Path file) throws IOException {
        if (!"content".equals(item.getScheme()) || item.getAuthority() == null)
            throw new IOException("Expected a content URI");
        try (OutputStream out = resolver.openOutputStream(item, "wt")) {
            if (out == null || Files.copy(file, out) != Files.size(file))
                throw new IOException("Incomplete APK save");
        }
    }
}
