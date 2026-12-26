package autos.riic.lite;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;

import java.io.IOException;
import java.io.OutputStream;

/** Only creates images in the app's album. Never queries existing photos or replaces a user's file. */
@android.annotation.TargetApi(29)
final class Album {
    private Album() {}

    static boolean matchesImage(String mime, byte[] bytes) {
        // Inspect the encoded image without allocating a bitmap for a potentially very long schedule.
        BitmapFactory.Options info = new BitmapFactory.Options();
        info.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, info);
        return info.outWidth > 0 && info.outHeight > 0 && mime.equals(info.outMimeType);
    }

    static void save(ContentResolver resolver, String album, String name, String mime, byte[] bytes) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name.startsWith(".") ? album + "-" + name : name);
        values.put(MediaStore.Images.Media.MIME_TYPE, mime);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + album + "/");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        Uri item = resolver.insert(collection, values);
        if (item == null) throw new IOException("Cannot create album image");
        boolean published = false;
        try {
            try (OutputStream stream = resolver.openOutputStream(item, "w")) {
                if (stream == null) throw new IOException("Cannot open album image");
                stream.write(bytes);
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(item, values, null, null) != 1) {
                throw new IOException("Cannot publish album image");
            }
            published = true;
        } finally {
            if (!published) resolver.delete(item, null, null);
        }
    }
}
