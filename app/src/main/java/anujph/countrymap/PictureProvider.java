package anujph.countrymap;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

public class PictureProvider extends ContentProvider {
    static final String SAVED = "saved.png", TRIP = "trip.json";
    private static final long DAY = 24 * 60 * 60 * 1000L;

    static File file(Context c, String name) { return new File(c.getCacheDir(), name); }

    static Uri uri(Context c, String name) { return Uri.parse("content://" + c.getPackageName() + ".picture/" + name); }

    // Trip videos stay until they are deleted. Only countries.json is part of Android's backup, so these never are
    static File renders(Context c) { return new File(c.getFilesDir(), "renders"); }

    static File render(Context c, String id, String end) { return new File(renders(c), id + end); }

    // The name comes last, as other apps show it
    static Uri video(Context c, String id, String name) { return uri(c, "render").buildUpon().appendPath(id).appendPath(name + ".mp4").build(); }

    static void clean(Context c) {
        File[] old = c.getCacheDir().listFiles(f -> f.getName().matches("map-\\d+\\.png") && f.lastModified() < System.currentTimeMillis() - DAY);
        if (old != null) for (File f : old) f.delete();
    }

    private File shared(Uri u) throws FileNotFoundException {
        if (isVideo(u)) {
            String id = u.getPathSegments().get(1);
            if (!id.matches("[a-z0-9]{1,24}")) throw new FileNotFoundException();
            return render(getContext(), id, ".mp4");
        }
        String name = u.getLastPathSegment();
        if (name == null || !name.matches("map-\\d+\\.png")) throw new FileNotFoundException();
        return file(getContext(), name);
    }

    @Override public boolean onCreate() { return true; }

    private static boolean isVideo(Uri u) { return u.getPathSegments().size() == 3 && "render".equals(u.getPathSegments().get(0)); }

    @Override public String getType(Uri u) { return isVideo(u) ? "video/mp4" : "image/png"; }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("read only");
        return ParcelFileDescriptor.open(shared(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] cols, String where, String[] args, String sort) {
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, 1);
        try { c.addRow(new Object[]{isVideo(u) ? u.getLastPathSegment() : "my-country-map.png", shared(u).length()}); } catch (FileNotFoundException e) { /* no row */ }
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String w, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String w, String[] a) { throw new UnsupportedOperationException(); }
}
