package de.fechner.einkaufen;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String HOST = "einkaufen.invalid";
    private static final int REQ_FILE = 1, REQ_EXPORT = 2;
    private WebView web;
    private Bridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private String exportText;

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
            String mime = p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : "text/html";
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
        bridge.shutdown();
        web.destroy();
        web = null;
        super.onDestroy();
    }
}
