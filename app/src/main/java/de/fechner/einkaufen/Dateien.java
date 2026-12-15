package de.fechner.einkaufen;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/**
 * Gibt einzelne Dateien frei, jeweils nur per ausdruecklicher Erlaubnis fuer eine Adresse:
 * /kamera (Ziel der Kamera), /karte/NAME.json und /foto/ID/NAME.jpg (nur lesbar, zum Teilen).
 */
public class Dateien extends ContentProvider {
    static final String AUTH = "de.fechner.einkaufen.dateien";

    static Uri uri(String... teile) {
        Uri.Builder b = new Uri.Builder().scheme("content").authority(AUTH);
        for (String t : teile) b.appendPath(t);
        return b.build();
    }

    private File file(Uri u) {
        List<String> s = u.getPathSegments();
        if (s.size() == 1 && s.get(0).equals("kamera")) return new File(getContext().getCacheDir(), "kamera.jpg");
        if (s.size() == 2 && s.get(0).equals("karte")) return new File(getContext().getCacheDir(), "regalkarte.json");
        if (s.size() == 3 && s.get(0).equals("foto")) return Bridge.photoFile(getContext(), s.get(1));
        return null;
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = file(u);
        if (f == null) throw new FileNotFoundException();
        boolean kamera = u.getPathSegments().get(0).equals("kamera");
        if (!kamera && !"r".equals(mode)) throw new SecurityException("nur lesbar");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode));
    }

    @Override public String getType(Uri u) {
        return u.getPath() != null && u.getPath().endsWith(".json") ? "application/json" : "image/jpeg";
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        File f = file(u);
        if (p == null) p = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(p);
        if (f == null) return c;
        Object[] row = new Object[p.length];
        for (int i = 0; i < p.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(p[i])) row[i] = u.getLastPathSegment();
            else if (OpenableColumns.SIZE.equals(p[i])) row[i] = f.length();
        }
        c.addRow(row);
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
