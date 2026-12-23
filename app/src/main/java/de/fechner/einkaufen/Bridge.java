package de.fechner.einkaufen;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Schnittstelle der Oberflaeche zu Speicher und Netz. Der Token geht nie zurueck an die Oberflaeche. */
final class Bridge {
    private final MainActivity act;
    private final SharedPreferences data;
    private final SecretStore secrets;
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    // Eigener Faden: Unterwegs ist die Web-App nicht da, das darf die Liste nicht ausbremsen.
    private final ExecutorService planNet = Executors.newSingleThreadExecutor();

    Bridge(MainActivity a) {
        act = a;
        data = a.getSharedPreferences("daten", Context.MODE_PRIVATE);
        secrets = new SecretStore(a);
    }

    void shutdown() { net.shutdown(); planNet.shutdown(); }

    static File photoFile(Context c, String id) {
        if (!id.matches("[A-Za-z0-9_-]{1,40}")) return null;
        return new File(new File(c.getFilesDir(), "fotos"), id + ".jpg");
    }

    @JavascriptInterface public String load(String key) { return data.getString(key, ""); }

    @JavascriptInterface public boolean save(String key, String value) {
        return data.edit().putString(key, value).commit();
    }

    /* ---------- Selbst-Update ---------- */
    private volatile de.fechner.einkaufen.update.Aktualisierung.Neu neu;

    @JavascriptInterface public String appVersion() { return String.valueOf(de.fechner.einkaufen.update.Aktualisierung.eigeneVersion(act)); }

    /** Sucht bei der Web-App eine neuere Version. Antwort: {name} oder {} oder {fehler}. */
    @JavascriptInterface public void updateCheck(final int id) {
        planNet.execute(() -> {
            String out;
            try {
                neu = de.fechner.einkaufen.update.Aktualisierung.pruefe(act, data.getString("planner", ""), false);
                out = neu == null ? "{}" : new JSONObject().put("name", neu.name).put("mb", Math.round(neu.groesse / 1e5) / 10.0).toString();
            } catch (Exception e) { out = "{\"fehler\":true}"; }
            act.js("window.onResponse(" + id + ",200," + JSONObject.quote(out) + ")");
        });
    }

    /** Leer = Installation laeuft, sonst Fehlertext. Fragt beim ersten Mal nach der Erlaubnis. */
    @JavascriptInterface public void updateInstall(final int id) {
        planNet.execute(() -> {
            String out = "";
            try {
                if (neu == null) out = "Keine neue Version gefunden.";
                else if (!de.fechner.einkaufen.update.Aktualisierung.erlaubt(act)) {
                    de.fechner.einkaufen.update.Aktualisierung.erlaubnisFragen(act);
                    out = "Erlaube „Einkaufen“ einmal, Apps zu installieren, dann noch mal tippen.";
                } else de.fechner.einkaufen.update.Aktualisierung.installiere(act, data.getString("planner", ""), neu);
            } catch (SecurityException e) { out = "Die Datei ist nicht mit dem Schlüssel dieser App signiert. Nichts installiert."; }
            catch (Exception e) { out = "Das Update hat nicht geklappt."; }
            act.js("window.onResponse(" + id + ",200," + JSONObject.quote(out) + ")");
        });
    }

    @JavascriptInterface public String updateError() {
        String f = de.fechner.einkaufen.update.Aktualisierung.letzterFehler(act);
        if (!f.isEmpty()) de.fechner.einkaufen.update.Aktualisierung.merkeFehler(act, "");
        return f;
    }

    /** Liste fuer die Uhr bereitlegen, siehe Logic.watchList. */
    @JavascriptInterface public void watch(String json) { UhrDienst.sende(act, json); }

    /** Haken der Uhr: JSON-Liste aus {n, uid, name, fertig}. */
    @JavascriptInterface public String watchInbox() { return UhrDienst.haken(act); }

    @JavascriptInterface public String account() {
        try {
            return new JSONObject().put("url", secrets.url()).put("ready", secrets.hasToken()).toString();
        } catch (Exception e) { return "{}"; }
    }

    /** Leerer Rueckgabewert = gespeichert, sonst Fehlertext. */
    @JavascriptInterface public String setAccount(String url, String token) {
        try {
            URI u = new URI(url.trim());
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null)
                return "Die Adresse muss mit https:// beginnen.";
            String base = "https://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "");
            String t = token.trim();
            if (t.isEmpty()) {
                // Ein gespeicherter Token geht nie stillschweigend an eine andere Adresse.
                if (!secrets.hasToken() || !base.equals(secrets.url())) return "Bitte den Token eingeben.";
                return "";
            }
            if (!t.matches("[A-Za-z0-9._~+/=-]+")) return "Der Token enthält ungültige Zeichen.";
            secrets.save(base, t);
            return "";
        } catch (Exception e) { return "Die Zugangsdaten konnten nicht gespeichert werden."; }
    }

    @JavascriptInterface public void clearAccount() { secrets.clear(); }

    @JavascriptInterface public void request(final int id, final String method, final String path, final String body) {
        net.execute(() -> {
            int status = 0;
            String out = "";
            HttpURLConnection c = null;
            try {
                if (!path.startsWith("/api/") || !secrets.hasToken()) throw new IllegalStateException("kein Zugang");
                c = (HttpURLConnection) new URL(secrets.url() + path).openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(8000);
                c.setReadTimeout(25000);
                c.setRequestMethod(method);
                c.setRequestProperty("Authorization", "Bearer " + secrets.token());
                c.setRequestProperty("Accept", "application/json");
                if ("POST".equals(method)) {
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json");
                    c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
                }
                int code = c.getResponseCode();
                InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                out = in == null ? "" : new String(readAll(in), StandardCharsets.UTF_8);
                status = code;
            } catch (Exception e) {
                status = 0;
                out = String.valueOf(e.getClass().getSimpleName());
            } finally { if (c != null) c.disconnect(); }
            act.js("window.onResponse(" + id + "," + status + "," + JSONObject.quote(out) + ")");
        });
    }

    /** Adresse der Web-App: https, oder http im Heimnetz. Sonst null. */
    static String plannerBase(String url) {
        try {
            URI u = new URI(url.trim());
            String h = u.getHost(), s = u.getScheme();
            if (h == null || u.getUserInfo() != null) return null;
            h = h.toLowerCase();
            boolean home = h.matches("(10\\.\\d{1,3}|192\\.168|172\\.(1[6-9]|2\\d|3[01]))\\.\\d{1,3}\\.\\d{1,3}")
                    || !h.contains(".") && !h.contains(":") || h.matches(".*\\.(local|lan|home|internal|home\\.arpa|fritz\\.box)");
            if (!"https".equalsIgnoreCase(s) && !("http".equalsIgnoreCase(s) && home)) return null;
            return s.toLowerCase() + "://" + h + (u.getPort() > 0 ? ":" + u.getPort() : "");
        } catch (Exception e) { return null; }
    }

    /** Leerer Rueckgabewert = gespeichert, sonst Fehlertext. Leere Adresse schaltet den Abgleich ab. */
    @JavascriptInterface public String setPlanner(String url) {
        String base = url.trim().isEmpty() ? "" : plannerBase(url);
        if (base == null) return "Die Adresse ist ungültig. Beispiel: http://192.168.1.5:8098";
        data.edit().putString("planner", base).commit();
        return "";
    }

    @JavascriptInterface public String planner() { return data.getString("planner", ""); }

    private HttpURLConnection plan(String method, String path) throws Exception {
        String base = plannerBase(data.getString("planner", ""));
        if (base == null || !path.startsWith("/api/")) throw new IllegalStateException("keine Adresse");
        HttpURLConnection c = (HttpURLConnection) new URL(base + path).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(2500);
        c.setReadTimeout(20000);
        c.setRequestMethod(method);
        c.setRequestProperty("X-Einkauf", "1");
        return c;
    }

    @JavascriptInterface public void planRequest(final int id, final String method, final String path, final String body) {
        planNet.execute(() -> {
            int status = 0;
            String out = "";
            HttpURLConnection c = null;
            try {
                c = plan(method, path);
                if ("POST".equals(method)) {
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json");
                    c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
                }
                int code = c.getResponseCode();
                InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                out = in == null ? "" : new String(readAll(in), StandardCharsets.UTF_8);
                status = code;
            } catch (Exception ignored) {
            } finally { if (c != null) c.disconnect(); }
            act.js("window.onResponse(" + id + "," + status + "," + JSONObject.quote(out) + ")");
        });
    }

    /** Ein Foto zur Web-App schicken (up) oder von dort holen. */
    @JavascriptInterface public void planPhoto(final int id, final boolean up, final String field, final String stamp) {
        planNet.execute(() -> {
            int status = 0;
            HttpURLConnection c = null;
            try {
                File f = photoFile(act, field);
                if (f == null || !stamp.matches("\\d{1,15}")) throw new IllegalArgumentException();
                c = plan(up ? "PUT" : "GET", "/api/photo/" + field + (up ? "?stamp=" + stamp : ""));
                if (up) {
                    byte[] b = readAll(new java.io.FileInputStream(f));
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(b.length);
                    c.setRequestProperty("Content-Type", "image/jpeg");
                    c.getOutputStream().write(b);
                    status = c.getResponseCode();
                } else if (c.getResponseCode() == 200) {
                    byte[] b = readAll(c.getInputStream());
                    if (b.length < 4 || b.length > 8_000_000 || (b[0] & 0xff) != 0xff || (b[1] & 0xff) != 0xd8) throw new IllegalStateException();
                    f.getParentFile().mkdirs();
                    File t = new File(f.getPath() + ".neu");
                    try (FileOutputStream o = new FileOutputStream(t)) { o.write(b); }
                    if (t.renameTo(f)) status = 200;
                }
            } catch (Exception ignored) {
            } finally { if (c != null) c.disconnect(); }
            act.js("window.onResponse(" + id + "," + status + ",'')");
        });
    }

    static byte[] readAll(InputStream in) throws Exception {
        try (InputStream i = in) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = i.read(buf)) > 0) b.write(buf, 0, n);
            return b.toByteArray();
        }
    }

    @JavascriptInterface public boolean savePhoto(String id, String base64) {
        try {
            File f = photoFile(act, id);
            if (f == null) return false;
            f.getParentFile().mkdirs();
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(base64, Base64.DEFAULT)); }
            return true;
        } catch (Exception e) { return false; }
    }

    @JavascriptInterface public void deletePhoto(String id) {
        File f = photoFile(act, id);
        if (f != null) f.delete();
    }

    @JavascriptInterface public void takePhoto(String id) { if (photoFile(act, id) != null) act.takePhoto(id); }

    @JavascriptInterface public void askSignals() { act.askSignals(); }

    @JavascriptInterface public boolean signalsAllowed() { return act.scanner.allowed(); }

    @JavascriptInterface public void scan(boolean on, boolean fast) {
        act.runOnUiThread(() -> { if (on) act.scanner.start(fast); else act.scanner.stop(); });
    }

    /** photos: JSON-Liste aus {id, name}. */
    @JavascriptInterface public void share(String map, String photos, String text) { act.share(map, photos, text); }

    @JavascriptInterface public void exportFile(String name, String text) { act.exportFile(name, text); }
}
