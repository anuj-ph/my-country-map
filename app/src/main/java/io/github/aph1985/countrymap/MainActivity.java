package io.github.aph1985.countrymap;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** One screen: the app's own bundled pages in a WebView. The app has no internet permission. */
public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final int SAVE = 1, OPEN = 2, PICTURE = 3, MAX_BACKUP = 4 * 1024 * 1024;

    private WebView web;
    private int top, bottom;
    private boolean loaded;
    private String pendingBackup;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) pendingBackup = state.getString("backup");
        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Draw behind the system bars on every version; Android 15 and later always do.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        root.setOnApplyWindowInsetsListener((v, in) -> {
            int l, r, keyboard = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                l = b.left; r = b.right; top = b.top; bottom = b.bottom;
                keyboard = in.getInsets(WindowInsets.Type.ime()).bottom;
            } else {
                l = in.getSystemWindowInsetLeft(); r = in.getSystemWindowInsetRight();
                top = in.getSystemWindowInsetTop(); bottom = in.getSystemWindowInsetBottom();
            }
            if (keyboard > bottom) { bottom = 0; } else { keyboard = 0; }
            v.setPadding(l, 0, r, keyboard);
            sendInsets();
            return in;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(Math.min(130, Math.round(100 * getResources().getConfiguration().fontScale)));
        web.setWebViewClient(new Pages());
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("https://" + HOST + "/index.html");

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
    }

    private void sendInsets() {
        if (!loaded) return;
        float d = getResources().getDisplayMetrics().density;
        js("document.documentElement.style.setProperty('--t','" + Math.round(top / d) + "px');"
                + "document.documentElement.style.setProperty('--b','" + Math.round(bottom / d) + "px')");
    }

    private void js(String code) { web.evaluateJavascript(code, null); }

    /** Closes whatever is open in the page, or leaves the app when nothing is. */
    private void goBack() {
        web.evaluateJavascript("!!(window.appBack && appBack())", r -> { if (!"true".equals(r)) finish(); });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { goBack(); } // Android 12L and earlier

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("backup", pendingBackup);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Serves files from the app's assets folder and refuses everything else. */
    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            String p = u.getPath();
            if (HOST.equals(u.getHost()) && p != null && p.length() > 1) {
                try { return new WebResourceResponse(type(p), "utf-8", getAssets().open(p.substring(1))); }
                catch (IOException e) { /* answered below */ }
            } else if ("data".equals(u.getScheme()) || "blob".equals(u.getScheme())) {
                return null;
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { return !HOST.equals(q.getUrl().getHost()); }

        @Override
        public void onPageFinished(WebView v, String url) { loaded = true; sendInsets(); }

        private String type(String p) {
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".js")) return "text/javascript";
            if (p.endsWith(".json")) return "application/json";
            if (p.endsWith(".woff2")) return "font/woff2";
            return "application/octet-stream";
        }
    }

    /** Calls the page can make. They arrive on a background thread. */
    private class Bridge {
        private final AtomicFile file = new AtomicFile(new File(getFilesDir(), "countries.json"));

        @JavascriptInterface
        public String load() throws IOException {
            return file.getBaseFile().exists() ? new String(file.readFully(), StandardCharsets.UTF_8) : "";
        }

        @JavascriptInterface
        public void store(String json) throws IOException {
            FileOutputStream out = file.startWrite();
            try {
                out.write(json.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(out);
            } catch (IOException e) {
                file.failWrite(out);
                throw e;
            }
        }

        /** Keeps the picture in the cache, where sharing and saving both read it. */
        private boolean keep(String base64) {
            try (OutputStream out = new FileOutputStream(PictureProvider.file(MainActivity.this))) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException e) {
                note("The picture could not be made.");
                return false;
            }
        }

        @JavascriptInterface
        public void savePicture(String base64) {
            if (keep(base64)) pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("image/png")
                    .putExtra(Intent.EXTRA_TITLE, "my-country-map.png"), PICTURE);
        }

        @JavascriptInterface
        public void sharePicture(String base64) {
            if (!keep(base64)) return;
            Uri u = PictureProvider.uri(MainActivity.this);
            Intent i = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri(null, u));
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
        }

        @JavascriptInterface
        public void exportBackup(String json) { write(json, "application/json", "country-map-backup.json"); }

        @JavascriptInterface
        public void exportText(String text) { write(text, "text/plain", "my-travels.txt"); }

        private void write(String text, String type, String name) {
            pendingBackup = text;
            pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
        }

        @JavascriptInterface
        public void importBackup() { pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN); }

        private void pick(Intent i, int code) {
            runOnUiThread(() -> {
                try { startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), code); }
                catch (ActivityNotFoundException e) { note("No file app was found on this phone."); }
            });
        }
    }

    private void note(String t) { runOnUiThread(() -> js("window.onNote(" + JSONObject.quote(t) + ")")); }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri u = data.getData();
        try {
            if (code == SAVE && pendingBackup != null) {
                try (OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(pendingBackup.getBytes(StandardCharsets.UTF_8));
                }
                pendingBackup = null;
                note("File saved");
            } else if (code == PICTURE) {
                try (InputStream in = new FileInputStream(PictureProvider.file(this));
                     OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
                    if (out == null) throw new IOException();
                    byte[] b = new byte[8192];
                    for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
                }
                note("Picture saved");
            } else if (code == OPEN) {
                ByteArrayOutputStream all = new ByteArrayOutputStream();
                try (InputStream in = getContentResolver().openInputStream(u)) {
                    if (in == null) throw new IOException();
                    byte[] b = new byte[8192];
                    for (int n; (n = in.read(b)) > 0; ) {
                        all.write(b, 0, n);
                        if (all.size() > MAX_BACKUP) throw new IOException();
                    }
                }
                js("window.onBackup(" + JSONObject.quote(new String(all.toByteArray(), StandardCharsets.UTF_8)) + ")");
            }
        } catch (IOException | SecurityException e) {
            note(code == SAVE ? "The file could not be saved." : code == PICTURE ? "The picture could not be saved." : "That file could not be opened.");
        }
    }
}
