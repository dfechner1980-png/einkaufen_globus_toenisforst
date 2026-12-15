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

    Bridge(MainActivity a) {
        act = a;
        data = a.getSharedPreferences("daten", Context.MODE_PRIVATE);
        secrets = new SecretStore(a);
    }

    void shutdown() { net.shutdown(); }

    static File photoFile(Context c, String id) {
        if (!id.matches("[A-Za-z0-9_-]{1,40}")) return null;
        return new File(new File(c.getFilesDir(), "fotos"), id + ".jpg");
    }

    @JavascriptInterface public String load(String key) { return data.getString(key, ""); }

    @JavascriptInterface public boolean save(String key, String value) {
        return data.edit().putString(key, value).commit();
    }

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
