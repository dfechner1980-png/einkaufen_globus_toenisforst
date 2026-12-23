package de.fechner.einkaufen.update;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Selbst-Update aus der Web-App im Heimnetz. Installiert nur, was mit demselben Schluessel signiert und neuer ist. Fuer Handy und Uhr. */
public final class Aktualisierung {
    private Aktualisierung() { }

    /** Eine gefundene neuere Version. */
    public static final class Neu {
        public final String datei, name, sha256;
        public final long code, groesse;
        Neu(JSONObject o) {
            datei = o.optString("file"); name = o.optString("versionName"); sha256 = o.optString("sha256").toLowerCase();
            code = o.optLong("versionCode"); groesse = o.optLong("size");
        }
    }

    /** https, oder http nur im Heimnetz. Sonst null. */
    public static String basis(String url) {
        try {
            URI u = new URI(url.trim());
            String h = u.getHost(), s = u.getScheme();
            if (h == null || u.getUserInfo() != null) return null;
            h = h.toLowerCase();
            boolean heim = h.matches("(10\\.\\d{1,3}|192\\.168|172\\.(1[6-9]|2\\d|3[01]))\\.\\d{1,3}\\.\\d{1,3}")
                    || !h.contains(".") && !h.contains(":") || h.matches(".*\\.(local|lan|home|internal|home\\.arpa|fritz\\.box)");
            if (!"https".equalsIgnoreCase(s) && !("http".equalsIgnoreCase(s) && heim)) return null;
            return s.toLowerCase() + "://" + h + (u.getPort() > 0 ? ":" + u.getPort() : "");
        } catch (Exception e) { return null; }
    }

    public static long eigeneVersion(Context c) {
        try {
            PackageInfo i = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? i.getLongVersionCode() : i.versionCode;
        } catch (PackageManager.NameNotFoundException e) { return 0; }
    }

    private static HttpURLConnection oeffne(String url, int lesen) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(3000);
        c.setReadTimeout(lesen);
        return c;
    }

    /** Fragt die Web-App. Liefert die neueste passende Version oder null. Laeuft nicht im UI-Faden. */
    public static Neu pruefe(Context c, String adresse, boolean uhr) throws Exception {
        String b = basis(adresse);
        if (b == null) throw new IllegalArgumentException("Adresse ungueltig");
        HttpURLConnection h = oeffne(b + "/api/apps", 10000);
        try {
            if (h.getResponseCode() != 200) throw new IllegalStateException("Web-App antwortet mit " + h.getResponseCode());
            JSONArray l = new JSONArray(new String(lies(h.getInputStream(), 2_000_000), StandardCharsets.UTF_8));
            Neu best = null;
            long eigen = eigeneVersion(c);
            for (int i = 0; i < l.length(); i++) {
                JSONObject o = l.getJSONObject(i);
                if (!c.getPackageName().equals(o.optString("package")) || o.optBoolean("watch") != uhr) continue;
                if (o.optLong("versionCode") <= eigen || o.optInt("minSdk") > Build.VERSION.SDK_INT) continue;
                if (best == null || o.optLong("versionCode") > best.code) best = new Neu(o);
            }
            return best;
        } finally { h.disconnect(); }
    }

    /** Darf die App sich selbst installieren? Sonst einmal in den Einstellungen erlauben. */
    public static boolean erlaubt(Context c) { return c.getPackageManager().canRequestPackageInstalls(); }

    public static boolean erlaubnisFragen(Context c) {
        try {
            c.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (RuntimeException e) { return false; }
    }

    /** Laedt, prueft und installiert. Die App wird danach vom System beendet und ersetzt. Laeuft nicht im UI-Faden. */
    public static void installiere(Context c, String adresse, Neu n) throws Exception {
        String b = basis(adresse);
        if (b == null || !n.sha256.matches("[0-9a-f]{64}") || n.groesse <= 0 || n.groesse > 200_000_000) throw new IllegalArgumentException("Angaben ungueltig");
        File f = new File(c.getCacheDir(), "update.apk");
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        HttpURLConnection h = oeffne(b + "/api/apps/" + URLEncoder.encode(n.datei, "UTF-8").replace("+", "%20"), 60000);
        try (FileOutputStream o = new FileOutputStream(f)) {
            if (h.getResponseCode() != 200) throw new IllegalStateException("Download: " + h.getResponseCode());
            InputStream in = h.getInputStream();
            byte[] puffer = new byte[65536];
            long summe = 0;
            for (int k; (k = in.read(puffer)) > 0; ) {
                summe += k;
                if (summe > n.groesse) throw new IllegalStateException("Datei zu gross");
                md.update(puffer, 0, k); o.write(puffer, 0, k);
            }
            if (summe != n.groesse) throw new IllegalStateException("Datei unvollstaendig");
        } finally { h.disconnect(); }
        StringBuilder hex = new StringBuilder();
        for (byte x : md.digest()) hex.append(String.format("%02x", x));
        if (!hex.toString().equals(n.sha256)) { f.delete(); throw new SecurityException("Pruefsumme falsch"); }
        pruefeDatei(c, f);
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        p.setSize(f.length());
        // Ab Android 12 darf sich eine App ohne Rueckfrage selbst aktualisieren, wenn die Installation einmal erlaubt wurde.
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (OutputStream o = s.openWrite("app.apk", 0, f.length()); InputStream in = new FileInputStream(f)) {
                byte[] puffer = new byte[65536];
                for (int k; (k = in.read(puffer)) > 0; ) o.write(puffer, 0, k);
                s.fsync(o);
            }
            Intent i = new Intent(c, Ergebnis.class).setPackage(c.getPackageName());
            s.commit(PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
        } catch (Exception e) { pi.abandonSession(id); throw e; }
    }

    /** Gleiches Paket, neuere Version und derselbe Schluessel wie die installierte App. */
    @SuppressWarnings("deprecation")
    static void pruefeDatei(Context c, File f) throws Exception {
        PackageManager pm = c.getPackageManager();
        int flag = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo neu = pm.getPackageArchiveInfo(f.getPath(), flag), alt = pm.getPackageInfo(c.getPackageName(), flag);
        if (neu == null || !c.getPackageName().equals(neu.packageName)) throw new SecurityException("Falsches Paket");
        long v = Build.VERSION.SDK_INT >= 28 ? neu.getLongVersionCode() : neu.versionCode;
        if (v <= eigeneVersion(c)) throw new IllegalStateException("Nicht neuer");
        if (!schluessel(neu).equals(schluessel(alt)) || schluessel(alt).isEmpty()) throw new SecurityException("Anderer Schluessel");
    }

    @SuppressWarnings("deprecation")
    private static Set<String> schluessel(PackageInfo i) throws Exception {
        Signature[] s = Build.VERSION.SDK_INT >= 28 && i.signingInfo != null
                ? (i.signingInfo.hasMultipleSigners() ? i.signingInfo.getApkContentsSigners() : i.signingInfo.getSigningCertificateHistory()) : i.signatures;
        Set<String> out = new HashSet<>();
        if (s == null) return out;
        for (Signature x : s) out.add(Arrays.toString(MessageDigest.getInstance("SHA-256").digest(x.toByteArray())));
        // Bei einer Schluesselrotation zaehlt nur der aktuelle; hier gibt es keine.
        return out;
    }

    private static byte[] lies(InputStream in, int max) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        for (int k; (k = in.read(b)) > 0; ) { o.write(b, 0, k); if (o.size() > max) throw new IllegalStateException("zu gross"); }
        return o.toByteArray();
    }

    /** Letzter Fehler, damit die Oberflaeche ihn zeigen kann. */
    public static String letzterFehler(Context c) { return c.getSharedPreferences("update", Context.MODE_PRIVATE).getString("fehler", ""); }
    public static void merkeFehler(Context c, String t) { c.getSharedPreferences("update", Context.MODE_PRIVATE).edit().putString("fehler", t).apply(); }

    /** Rueckmeldung des Installers. */
    public static final class Ergebnis extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent frage = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (frage != null) c.startActivity(frage.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                merkeFehler(c, "Installation abgebrochen: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            } else merkeFehler(c, "");
            new File(c.getCacheDir(), "update.apk").delete();
        }
    }
}
