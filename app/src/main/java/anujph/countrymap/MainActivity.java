package anujph.countrymap;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final int SAVE = 1, OPEN = 2, PICTURE = 3, MAX_BACKUP = 4 * 1024 * 1024, MAX_PHOTO = 6 * 1024 * 1024;
    private static final long PHOTO_SPACE = 100_000_000L;

    private WebView web;
    private volatile int top, bottom;
    private boolean ready, backOn;
    private OnBackInvokedCallback back;
    // Shared, so a file picked just before a restart still reaches the page
    private static final List<String> waiting = new ArrayList<>();
    private static MainActivity now;
    private static long started;
    private static int stops;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Opened from the installer, then from the icon: go back to the first copy, so two never save over each other
        if (!isTaskRoot() && Intent.ACTION_MAIN.equals(getIntent().getAction())) { finish(); return; }
        now = this;
        started = SystemClock.elapsedRealtime();
        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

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
                top = in.getSystemWindowInsetTop(); bottom = in.getStableInsetBottom();
                keyboard = in.getSystemWindowInsetBottom();
            }
            if (keyboard > bottom) { bottom = 0; } else { keyboard = 0; }
            v.setPadding(l, 0, r, keyboard);
            sendInsets();
            if (Build.VERSION.SDK_INT < 30) return in;
            // Handled above, so newer web viewers must not add them again
            int done = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout();
            return new WindowInsets.Builder(in).setInsets(done, android.graphics.Insets.NONE).setInsets(WindowInsets.Type.ime(), android.graphics.Insets.NONE).build();
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true); // photos come through photo() below
        s.setTextZoom(Math.min(130, Math.round(100 * getResources().getConfiguration().fontScale)));
        web.setWebViewClient(new Pages());
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("https://" + HOST + "/index.html" + (state == null ? "" : "#again"));

        if (Build.VERSION.SDK_INT >= 33) {
            back = this::goBack;
            setBack(true);
        }
    }

    // With nothing to close, Android handles Back itself and shows the screen behind the app
    private void setBack(boolean on) {
        if (Build.VERSION.SDK_INT < 33 || on == backOn) return;
        backOn = on;
        if (on) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back);
        else getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(back);
    }

    private void sendInsets() {
        float d = getResources().getDisplayMetrics().density;
        js("document.documentElement.style.setProperty('--t','" + Math.round(top / d) + "px');"
                + "document.documentElement.style.setProperty('--b','" + Math.round(bottom / d) + "px')");
    }

    private void js(String code) { if (web != null && !isDestroyed()) web.evaluateJavascript(code, null); }

    // Holds messages until the page can take them, such as a backup picked before a restart
    private void send(String code) {
        runOnUiThread(() -> { if (now != null && now.ready) now.js(code); else waiting.add(code); });
    }

    private void goBack() {
        if (web == null) return;
        web.evaluateJavascript("!!(window.appBack && appBack())", r -> { if (!"true".equals(r)) finish(); });
    }

    @Override
    @SuppressLint("GestureBackNavigation") // Android 12L and older; newer ones use the callback in onCreate
    @SuppressWarnings("deprecation")
    public void onBackPressed() { goBack(); }

    @Override
    protected void onDestroy() {
        if (now == this) now = null;
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            String p = u.getPath();
            if (HOST.equals(u.getHost()) && p != null && p.length() > 1) {
                if (p.startsWith("/photo/")) {
                    try { return photo(String.valueOf(u.getEncodedPath()).substring(7)); }
                    catch (IOException e) { return missing(); }
                }
                try { return new WebResourceResponse(type(p), "utf-8", getAssets().open(p.substring(1))); }
                catch (IOException e) { /* 404 below */ }
            } else if ("data".equals(u.getScheme()) || "blob".equals(u.getScheme())) {
                return null;
            }
            return missing();
        }

        private WebResourceResponse missing() {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { return !HOST.equals(q.getUrl().getHost()); }

        // Android can stop the page to free memory. Start it again instead of closing
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v != web) return true;
            ((ViewGroup) v.getParent()).removeView(v);
            v.destroy();
            web = null;
            ready = false;
            stops = SystemClock.elapsedRealtime() - started < 10000 ? stops + 1 : 1;
            if (stops > 3) { stops = 0; finish(); } else recreate();
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) { sendInsets(); }

        private String type(String p) {
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".js")) return "text/javascript";
            if (p.endsWith(".json")) return "application/json";
            if (p.endsWith(".woff2")) return "font/woff2";
            return "application/octet-stream";
        }
    }

    private File photos() { return new File(getCacheDir(), "photos"); }

    // The page asks for a photo only when photos are turned on. Kept after the first load
    private WebResourceResponse photo(String path) throws IOException {
        if (!path.matches("commons/[A-Za-z0-9%/._()!*',~:;@&=+$-]+") || path.contains("/..")) throw new IOException("path");
        File dir = photos(), f = new File(dir, name(path));
        if (f.isFile()) {
            f.setLastModified(System.currentTimeMillis());
        } else {
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("folder");
            byte[] b = fetch("https://upload.wikimedia.org/wikipedia/" + path);
            File part = File.createTempFile("part", null, dir);
            try (OutputStream out = new FileOutputStream(part)) { out.write(b); }
            if (!part.renameTo(f)) { part.delete(); throw new IOException("save"); }
            trim(dir);
        }
        String end = path.toLowerCase(java.util.Locale.ROOT);
        return new WebResourceResponse(end.endsWith(".png") ? "image/png" : end.endsWith(".webp") ? "image/webp" : "image/jpeg", null, new FileInputStream(f));
    }

    private byte[] fetch(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setRequestProperty("User-Agent", "MyCountryMap/" + version() + " (Android; https://github.com/anuj-ph/my-country-map)"); // Wikimedia asks for one
        try {
            if (c.getResponseCode() != 200 || !String.valueOf(c.getContentType()).startsWith("image/")) throw new IOException("not a photo");
            try (InputStream in = c.getInputStream()) { return read(in, MAX_PHOTO); }
        } finally { c.disconnect(); }
    }

    private String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (android.content.pm.PackageManager.NameNotFoundException e) { return "0"; }
    }

    private static String name(String path) throws IOException {
        try {
            StringBuilder s = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(path.getBytes(StandardCharsets.UTF_8))) s.append(String.format("%02x", b));
            return s.toString();
        } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
    }

    private static long size(File dir) {
        long n = 0;
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) n += f.length();
        return n;
    }

    // Oldest first, until there is room again
    private static synchronized void trim(File dir) {
        long n = size(dir);
        File[] all = dir.listFiles();
        if (n <= PHOTO_SPACE || all == null) return;
        Arrays.sort(all, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : all) {
            if (n <= PHOTO_SPACE * 8 / 10) return;
            long len = f.length();
            if (f.delete()) n -= len;
        }
    }

    // Runs on a background thread
    private class Bridge {
        private final AtomicFile file = open("countries.json"), copy = open("before-restore.json");

        private AtomicFile open(String name) { return new AtomicFile(new File(getFilesDir(), name)); }

        // AtomicFile recovers interrupted writes, even with the main file missing
        private String read(AtomicFile f) throws IOException {
            try { return new String(f.readFully(), StandardCharsets.UTF_8); }
            catch (FileNotFoundException e) {
                if (f.getBaseFile().exists()) throw e;
                return "";
            }
        }

        private void put(AtomicFile f, String json) throws IOException {
            byte[] b = json.getBytes(StandardCharsets.UTF_8);
            FileOutputStream out = f.startWrite();
            try {
                out.write(b);
                f.finishWrite(out);
            } catch (IOException e) {
                f.failWrite(out);
                throw e;
            }
            if (!Arrays.equals(f.readFully(), b)) throw new IOException("incomplete"); // finishWrite hides failures
        }

        // Space for the system bars, read before the page first draws. Later changes come from sendInsets
        @JavascriptInterface
        public String room() {
            int t = top, b = bottom;
            if (t == 0 && b == 0 && Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = getWindowManager().getCurrentWindowMetrics().getWindowInsets().getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                t = i.top; b = i.bottom;
            }
            float d = getResources().getDisplayMetrics().density;
            return Math.round(t / d) + " " + Math.round(b / d);
        }

        @JavascriptInterface
        public void ready() {
            runOnUiThread(() -> { ready = true; for (String code : waiting) js(code); waiting.clear(); });
        }

        @JavascriptInterface
        public void setBack(boolean on) { runOnUiThread(() -> MainActivity.this.setBack(on)); }

        @JavascriptInterface
        public double photoSize() { return size(photos()); }

        @JavascriptInterface
        public void clearPhotos() {
            File[] all = photos().listFiles();
            if (all != null) for (File f : all) f.delete();
        }

        // Credits open in the browser
        @JavascriptInterface
        public void openPage(String url) {
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) || !Arrays.asList("en.wikipedia.org", "commons.wikimedia.org", "mycountrymap.com").contains(u.getHost())) return;
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
                catch (ActivityNotFoundException e) { note("No browser was found on this phone."); }
            });
        }

        @JavascriptInterface
        public String load() throws IOException { return read(file); }

        @JavascriptInterface
        public void store(String json) throws IOException { put(file, json); }

        @JavascriptInterface
        public String loadCopy() throws IOException { return read(copy); }

        @JavascriptInterface
        public void storeCopy(String json) throws IOException { put(copy, json); }

        @JavascriptInterface
        public void setAside() throws IOException {
            File f = file.getBaseFile();
            if (f.exists() && !f.renameTo(new File(getFilesDir(), "damaged-" + System.currentTimeMillis() + ".json"))) throw new IOException();
        }

        private boolean keep(String base64, String name) {
            try (OutputStream out = new FileOutputStream(PictureProvider.file(MainActivity.this, name))) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException e) {
                note("The picture could not be made.");
                return false;
            }
        }

        @JavascriptInterface
        public void savePicture(String base64) {
            if (keep(base64, PictureProvider.SAVED)) pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("image/png")
                    .putExtra(Intent.EXTRA_TITLE, "my-country-map.png"), PICTURE);
        }

        // A new file each time, so an app reading late still gets the picture it was sent
        @JavascriptInterface
        public void sharePicture(String base64) {
            PictureProvider.clean(MainActivity.this);
            String name = "map-" + System.currentTimeMillis() + ".png";
            if (!keep(base64, name)) return;
            Uri u = PictureProvider.uri(MainActivity.this, name);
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
            try (OutputStream out = new FileOutputStream(export())) { out.write(text.getBytes(StandardCharsets.UTF_8)); }
            catch (IOException e) { note("The file could not be saved."); return; }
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

    private void note(String t) { send("window.onNote(" + JSONObject.quote(t) + ")"); }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri u = data.getData();
        new Thread(() -> transfer(code, u)).start();
    }

    // A file, so it survives the app being killed behind the picker
    private File export() { return new File(getCacheDir(), "export.txt"); }

    private void transfer(int code, Uri u) {
        try {
            if (code == OPEN) {
                try (InputStream in = getContentResolver().openInputStream(u)) {
                    String text = new String(read(in, MAX_BACKUP), StandardCharsets.UTF_8);
                    send("window.onBackup(" + JSONObject.quote(text) + ")");
                }
                return;
            }
            File from = code == PICTURE ? PictureProvider.file(this, PictureProvider.SAVED) : export();
            try (InputStream in = new FileInputStream(from); OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
                if (out == null) throw new IOException();
                out.write(read(in, Integer.MAX_VALUE));
            }
            if (code == SAVE) from.delete();
            note(code == PICTURE ? "Picture saved" : "File saved");
        } catch (TooLarge e) {
            note("That file is too large to be a backup from this app.");
        } catch (IOException | RuntimeException e) { // file apps can fail in their own ways
            note(code == SAVE ? "The file could not be saved." : code == PICTURE ? "The picture could not be saved." : "That file could not be opened.");
        }
    }

    private static class TooLarge extends IOException { }

    private static byte[] read(InputStream in, int limit) throws IOException {
        if (in == null) throw new IOException();
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0; ) {
            all.write(b, 0, n);
            if (all.size() > limit) throw new TooLarge();
        }
        return all.toByteArray();
    }
}
