package de.fechner.einkaufen;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private static final String HOST = "einkaufen.invalid";
    private static final int REQ_FILE = 1, REQ_EXPORT = 2, REQ_CAMERA = 3, REQ_SIGNALS = 4;
    private WebView web;
    private Bridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private String exportText, photoId;
    Scanner scanner;
    /** Laufende Oberflaeche, damit Haken der Uhr sofort ankommen. */
    static volatile MainActivity aktiv;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 35) {
            // Ab Android 15 zeichnet die App bis an den Rand: Platz fuer Leisten und Tastatur lassen.
            root.setOnApplyWindowInsetsListener((View v, WindowInsets w) -> {
                Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom((int) (100 * getResources().getConfiguration().fontScale));
        if (state != null) photoId = state.getString("photoId");
        scanner = new Scanner(this);
        bridge = new Bridge(this);
        web.addJavascriptInterface(bridge, "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return serve(r.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                String[] t = p.getAcceptTypes();
                boolean bild = t != null && t.length > 0 && t[0].startsWith("image/");
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(bild ? "image/*" : "*/*");
                try { startActivityForResult(i, REQ_FILE); }
                catch (Exception e) { fileCallback = null; return false; }
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        aktiv = this;
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private WebResourceResponse serve(Uri u) {
        WebResourceResponse none = new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                new ByteArrayInputStream(new byte[0]));
        if (!HOST.equals(u.getHost()) || u.getPath() == null) return none;
        String p = u.getPath().substring(1);
        try {
            if (p.startsWith("foto/")) {
                File f = Bridge.photoFile(this, p.substring(5));
                return f != null && f.exists() ? new WebResourceResponse("image/jpeg", null, new FileInputStream(f)) : none;
            }
            InputStream in = getAssets().open(p);
            String mime = p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".svg") ? "image/svg+xml" : "text/html";
            return new WebResourceResponse(mime, "utf-8", in);
        } catch (Exception e) { return none; }
    }

    void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    private void back() {
        web.evaluateJavascript("window.onBack ? window.onBack() : false", r -> { if (!"true".equals(r)) finish(); });
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }

    @Override protected void onResume() {
        super.onResume();
        js("window.onAppResume && window.onAppResume()");
    }

    @Override protected void onPause() {
        scanner.stop();
        super.onPause();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("photoId", photoId);
    }

    void askSignals() { runOnUiThread(() -> requestPermissions(Scanner.permissions(), REQ_SIGNALS)); }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] r) {
        super.onRequestPermissionsResult(req, p, r);
        if (req == REQ_SIGNALS) js("window.onSignalPermission(" + scanner.allowed() + ")");
    }

    void takePhoto(String id) {
        runOnUiThread(() -> {
            photoId = id;
            Uri u = Dateien.uri("kamera");
            new File(getCacheDir(), "kamera.jpg").delete();
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("", u));
            try { startActivityForResult(i, REQ_CAMERA); }
            catch (Exception e) { js("window.onPhoto(" + JSONObject.quote(id) + ",'keine')"); }
        });
    }

    /** Verkleinert das Kamerabild; ImageDecoder dreht es dabei gleich richtig herum. */
    private void storePhoto(String id) {
        File raw = new File(getCacheDir(), "kamera.jpg");
        new Thread(() -> {
            boolean ok = false;
            File out = Bridge.photoFile(this, id);
            if (out != null && raw.length() > 0) {
                try {
                    Bitmap b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(raw), (d, info, s) -> {
                        d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                        float k = Math.min(1f, 1600f / Math.max(info.getSize().getWidth(), info.getSize().getHeight()));
                        d.setTargetSize(Math.max(1, Math.round(info.getSize().getWidth() * k)), Math.max(1, Math.round(info.getSize().getHeight() * k)));
                    });
                    out.getParentFile().mkdirs();
                    try (FileOutputStream o = new FileOutputStream(out)) { ok = b.compress(Bitmap.CompressFormat.JPEG, 82, o); }
                } catch (Exception | OutOfMemoryError ignored) { }
            }
            raw.delete();
            js("window.onPhoto(" + JSONObject.quote(id) + "," + (ok ? "'ok'" : "'fehler'") + ")");
        }).start();
    }

    void share(String map, String photos, String text) {
        runOnUiThread(() -> {
            try {
                try (FileOutputStream o = new FileOutputStream(new File(getCacheDir(), "regalkarte.json"))) {
                    o.write(map.getBytes(StandardCharsets.UTF_8));
                }
                ArrayList<Uri> uris = new ArrayList<>();
                uris.add(Dateien.uri("karte", "regalkarte.json"));
                JSONArray a = new JSONArray(photos);
                for (int i = 0; i < a.length(); i++) {
                    JSONObject p = a.getJSONObject(i);
                    File f = Bridge.photoFile(this, p.getString("id"));
                    if (f != null && f.exists()) uris.add(Dateien.uri("foto", p.getString("id"), p.getString("name")));
                }
                ClipData clip = ClipData.newRawUri("", uris.get(0));
                for (int i = 1; i < uris.size(); i++) clip.addItem(new ClipData.Item(uris.get(i)));
                Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE).setType("*/*")
                        .putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris).putExtra(Intent.EXTRA_TEXT, text)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(clip);
                startActivity(Intent.createChooser(i, null));
            } catch (Exception e) { js("window.onShareFailed()"); }
        });
    }

    void exportFile(String name, String text) {
        runOnUiThread(() -> {
            exportText = text;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
            try { startActivityForResult(i, REQ_EXPORT); }
            catch (Exception e) { js("window.onExport(false)"); }
        });
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        super.onActivityResult(req, res, d);
        Uri u = res == RESULT_OK && d != null ? d.getData() : null;
        if (req == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(u == null ? null : new Uri[]{u});
            fileCallback = null;
        } else if (req == REQ_CAMERA && photoId != null) {
            String id = photoId;
            photoId = null;
            if (res == RESULT_OK) storePhoto(id);
            else js("window.onPhoto(" + JSONObject.quote(id) + ",'abbruch')");
        } else if (req == REQ_EXPORT && u != null && exportText != null) {
            boolean ok = false;
            try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) {
                o.write(exportText.getBytes(StandardCharsets.UTF_8));
                ok = true;
            } catch (Exception ignored) { }
            exportText = null;
            js("window.onExport(" + ok + ")");
        }
    }

    @Override protected void onDestroy() {
        if (aktiv == this) aktiv = null;
        scanner.stop();
        bridge.shutdown();
        web.destroy();
        web = null;
        super.onDestroy();
    }
}
