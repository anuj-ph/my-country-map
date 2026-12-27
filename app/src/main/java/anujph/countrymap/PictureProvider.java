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
    static final String SAVED = "saved.png", VIDEO = "trip.mp4", TRIP = "trip.json";
    static volatile String videoName = VIDEO, tripName = TRIP;
    private static final long DAY = 24 * 60 * 60 * 1000L;

    static File file(Context c, String name) { return new File(c.getCacheDir(), name); }

    static Uri uri(Context c, String name) { return Uri.parse("content://" + c.getPackageName() + ".picture/" + name); }

    static void clean(Context c) {
        File[] old = c.getCacheDir().listFiles(f -> f.getName().matches("map-\\d+\\.png") && f.lastModified() < System.currentTimeMillis() - DAY);
        if (old != null) for (File f : old) f.delete();
    }

    private File shared(Uri u) throws FileNotFoundException {
        String name = u.getLastPathSegment();
        if (name == null || !name.equals(VIDEO) && !name.equals(TRIP) && !name.matches("map-\\d+\\.png")) throw new FileNotFoundException();
        return file(getContext(), name);
    }

    @Override public boolean onCreate() { return true; }

    private static boolean is(Uri u, String name) { return name.equals(u.getLastPathSegment()); }

    @Override public String getType(Uri u) { return is(u, VIDEO) ? "video/mp4" : is(u, TRIP) ? "application/json" : "image/png"; }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("read only");
        return ParcelFileDescriptor.open(shared(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] cols, String where, String[] args, String sort) {
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, 1);
        try { c.addRow(new Object[]{is(u, VIDEO) ? videoName : is(u, TRIP) ? tripName : "my-country-map.png", shared(u).length()}); } catch (FileNotFoundException e) { /* no row */ }
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String w, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String w, String[] a) { throw new UnsupportedOperationException(); }
}
