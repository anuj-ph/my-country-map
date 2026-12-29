package anujph.countrymap;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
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

import org.json.JSONArray;
import org.json.JSONException;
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
    private static final int SAVE = 1, OPEN = 2, PICTURE = 3, VIDEO = 4, PHOTOS = 5, TRIP = 6, OPEN_TRIP = 7, NOTIFY = 8, PLACES = 9,
            MAX_PHOTOS = 12, MAX_BACKUP = 40 * 1024 * 1024, MAX_PHOTO = 6 * 1024 * 1024, MAX_TRIP = 250 * 1024 * 1024;
    private static final long PHOTO_SPACE = 100_000_000L, MAP_SPACE = 60_000_000L, NEAR_SPACE = 100_000_000L;

    private Page web;
    private Fold fold;
    private volatile int top, bottom;
    private boolean ready, backOn, rendering, stale;
    private android.content.res.Configuration config;
    private volatile boolean front;
    private OnBackInvokedCallback back;
    // Shared, so a file picked just before a restart still reaches the page
    private static final List<String> waiting = new ArrayList<>();
    private static MainActivity now;
    private static long started;
    private static int stops;
    private static final java.util.concurrent.atomic.AtomicInteger added = new java.util.concurrent.atomic.AtomicInteger();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Opened from the installer, then from the icon: go back to the first copy, so two never save over each other
        if (!isTaskRoot() && Intent.ACTION_MAIN.equals(getIntent().getAction())) { finish(); return; }
        now = this;
        config = new android.content.res.Configuration(getResources().getConfiguration());
        if (state == null) new Thread(this::tidy).start();
        started = SystemClock.elapsedRealtime();
        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        web = new Page(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        fold = Fold.watch(this, this::sendFold);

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

    // Where the screen folds, in the page's own measure. half: standing half open, such as on a table
    private void sendFold() {
        if (fold == null || web == null) return;
        android.graphics.Rect r = fold.at;
        float d = getResources().getDisplayMetrics().density;
        int l = ((View) web.getParent()).getPaddingLeft();
        js("window.onFold&&onFold(" + (r == null ? "0,0,0,0,false" : Math.round((r.left - l) / d) + "," + Math.round(r.top / d) + "," + Math.round(r.width() / d) + "," + Math.round(r.height() / d) + "," + fold.half) + ")");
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
        if (fold != null) fold.stop();
        if (rendering) RenderService.end(this, null, null);
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            String p = u.getPath();
            if (HOST.equals(u.getHost()) && p != null && p.length() > 1) {
                try {
                    if (p.startsWith("/photo/")) return photo(String.valueOf(u.getEncodedPath()).substring(7));
                    if (p.startsWith("/sat/")) return map(p.substring(5));
                    if (p.startsWith("/near/")) return near(p.substring(6));
                    if (p.matches("/picked/\\d{1,18}/\\d{1,2}")) return new WebResourceResponse("image/jpeg", null, new FileInputStream(picked(p.substring(8).replace('/', '-'))));
                    if (p.matches("/render/[a-z0-9]{1,24}")) return new WebResourceResponse("image/jpeg", null, new FileInputStream(PictureProvider.render(MainActivity.this, p.substring(8), ".jpg")));
                    if (p.equals("/trip-in")) return new WebResourceResponse("application/json", "utf-8", new FileInputStream(tripIn()));
                } catch (IOException | RuntimeException e) { return missing(); }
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
            if (rendering) { rendering = false; RenderService.end(MainActivity.this, front ? null : "The video was not made", "Android needed the memory. Open the app to try again."); }
            ((ViewGroup) v.getParent()).removeView(v);
            v.destroy();
            web = null;
            ready = false;
            stops = SystemClock.elapsedRealtime() - started < 10000 ? stops + 1 : 1;
            if (stops > 3) { stops = 0; finish(); } else recreate();
            return true;
        }

        @Override
        public void onPageFinished(WebView v, String url) { sendInsets(); sendFold(); }

        private String type(String p) {
            if (p.endsWith(".html")) return "text/html";
            if (p.endsWith(".css")) return "text/css";
            if (p.endsWith(".js")) return "text/javascript";
            if (p.endsWith(".json")) return "application/json";
            if (p.endsWith(".woff2")) return "font/woff2";
            if (p.endsWith(".webp")) return "image/webp";
            return "application/octet-stream";
        }
    }

    private File photos() { return new File(getCacheDir(), "photos"); }

    // The page asks for a photo only when photos are turned on. Kept after the first load
    private WebResourceResponse photo(String path) throws IOException {
        if (!path.matches("commons/[A-Za-z0-9%/._()!*',~:;@&=+$-]+") || path.contains("/..")) throw new IOException("path");
        File f = kept(photos(), PHOTO_SPACE, path, "https://upload.wikimedia.org/wikipedia/" + path);
        String end = path.toLowerCase(java.util.Locale.ROOT);
        return new WebResourceResponse(end.endsWith(".png") ? "image/png" : end.endsWith(".webp") ? "image/webp" : "image/jpeg", null, new FileInputStream(f));
    }

    // Sharper map pictures for trips: level/row/column on NASA's grid
    private WebResourceResponse map(String path) throws IOException {
        if (!path.matches("[5-7]/\\d{1,2}/\\d{1,3}")) throw new IOException("path");
        return new WebResourceResponse("image/jpeg", null, new FileInputStream(kept(new File(getCacheDir(), "map"), MAP_SPACE, path,
                "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/" + path + ".jpeg")));
    }

    // Close up: level/row/column on the grid of EOX's Sentinel-2 map
    private WebResourceResponse near(String path) throws IOException {
        if (!path.matches("(8|9|1[0-3])/\\d{1,4}/\\d{1,5}")) throw new IOException("path");
        return new WebResourceResponse("image/jpeg", null, new FileInputStream(kept(new File(getCacheDir(), "near"), NEAR_SPACE, path,
                "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless/default/WGS84/" + path + ".jpg")));
    }

    // The saved copy of a file from the internet, loaded the first time
    private File kept(File dir, long space, String path, String url) throws IOException {
        File f = new File(dir, name(path));
        if (f.isFile()) {
            f.setLastModified(System.currentTimeMillis());
            return f;
        }
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("folder");
        byte[] b = fetch(url);
        File part = File.createTempFile("part", null, dir);
        try (OutputStream out = new FileOutputStream(part)) { out.write(b); }
        if (!part.renameTo(f)) { part.delete(); throw new IOException("save"); }
        if (added.incrementAndGet() % 40 == 1) trim(dir, space); // looks through the whole folder, so not for every picture
        return f;
    }

    private File tripIn() { return new File(getCacheDir(), "trip-in.json"); }

    // Named by batch, so photos picked later never replace ones still being read
    private File picked(String name) { return new File(getCacheDir(), "picked-" + name + ".jpg"); }

    // Copies left over from last time, such as after the app was closed halfway
    private void tidy() {
        File[] old = getCacheDir().listFiles(f -> f.getName().matches("picked-.*\\.jpg|trip-in\\.json|trip\\.json|export\\.txt|saved\\.png") && f.lastModified() < System.currentTimeMillis() - 24 * 60 * 60 * 1000L);
        if (old != null) for (File f : old) f.delete();
        PictureProvider.render(this, "new", ".part").delete(); // a video that was never finished
    }

    // Smaller, the right way up and without the place it was taken, before the page sees it
    private void take(List<Uri> from) {
        int n = 0, missed = 0;
        long batch = System.currentTimeMillis();
        for (Uri u : from) {
            if (n == MAX_PHOTOS) break;
            try {
                Bitmap b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(), u), (d, info, s) -> {
                    int w = info.getSize().getWidth(), h = info.getSize().getHeight();
                    float f = Math.min(1f, 1600f / Math.max(w, h));
                    d.setTargetSize(Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f)));
                    d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                });
                try (OutputStream out = new FileOutputStream(picked(batch + "-" + n))) { b.compress(Bitmap.CompressFormat.JPEG, 90, out); }
                b.recycle();
                n++;
            } catch (IOException | RuntimeException e) { missed++; }
        }
        if (n > 0) send("window.onPhotos(" + n + ",'" + batch + "'," + missed + ")"); else note("Those photos could not be opened.");
    }

    private byte[] fetch(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setRequestProperty("User-Agent", "MyCountryMap/" + version() + " (Android; https://github.com/anuj-ph/my-country-map)"); // Wikimedia asks for one
        try {
            if (c.getResponseCode() != 200 || !String.valueOf(c.getContentType()).startsWith("image/")) throw new IOException("not a picture");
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
    private static synchronized void trim(File dir, long space) {
        long n = size(dir);
        File[] all = dir.listFiles();
        if (n <= space || all == null) return;
        Arrays.sort(all, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : all) {
            if (n <= space * 8 / 10) return;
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
            give(PictureProvider.uri(MainActivity.this, name), "image/png");
        }

        private void give(Uri u, String type) {
            Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri(null, u));
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
        }

        // Trips
        @JavascriptInterface
        public void pickPhotos() {
            pick(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PHOTOS);
        }

        // Photos to work out trips from. Only their dates and places are read. Files, not the photo picker, as that hides where photos were taken
        @JavascriptInterface
        public void pickPlaces() { runOnUiThread(MainActivity.this::choosePlaces); }

        // Some phones hide where photos were taken until this is allowed. The page explains it first
        @JavascriptInterface
        public void allowPlaces() {
            runOnUiThread(() -> { if (Build.VERSION.SDK_INT >= 29) requestPermissions(new String[]{android.Manifest.permission.ACCESS_MEDIA_LOCATION}, PLACES); });
        }

        // The page has its own copies now
        @JavascriptInterface
        public void donePhotos(String batch) {
            if (!batch.matches("\\d{1,18}")) return;
            for (int i = 0; i < MAX_PHOTOS; i++) picked(batch + "-" + i).delete();
        }

        @JavascriptInterface
        public void doneTrip() { tripIn().delete(); }

        @JavascriptInterface
        public void keepOn(boolean on) {
            runOnUiThread(() -> {
                rendering = on;
                if (web != null) web.busy(on);
                if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void renderNote(String text, int percent) { RenderService.show(MainActivity.this, text, percent); }

        @JavascriptInterface
        public boolean canNote() { return getSystemService(android.app.NotificationManager.class).areNotificationsEnabled(); }

        // The page itself says how it went when it can be seen
        @JavascriptInterface
        public void renderEnd(String title, String text) { RenderService.end(MainActivity.this, front || title.isEmpty() ? null : title, text); }

        // A video or exported trips. The page sends it in pieces, so a long one never sits in memory
        private File made(boolean video) { return video ? PictureProvider.render(MainActivity.this, "new", ".part") : PictureProvider.file(MainActivity.this, PictureProvider.TRIP); }

        @JavascriptInterface
        public void fileStart(boolean video) {
            if (video) PictureProvider.renders(MainActivity.this).mkdirs();
            made(video).delete();
        }

        // False when there is no room
        @JavascriptInterface
        public boolean filePart(boolean video, String base64) {
            try (OutputStream out = new FileOutputStream(made(video), true)) {
                out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException e) { return false; }
        }

        @JavascriptInterface
        public void saveTrip(String name) { pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), TRIP); }

        // Renders: a video, a small picture of it and a line about it, all under one id. The line is written last, so a half-kept video is never listed
        private File render(String id, String end) {
            if (!id.matches("[a-z0-9]{1,24}")) throw new IllegalArgumentException("id");
            return PictureProvider.render(MainActivity.this, id, end);
        }

        @JavascriptInterface
        public boolean keepRender(String id, String about, String picture) {
            try (OutputStream out = new FileOutputStream(render(id, ".jpg")); OutputStream line = new FileOutputStream(render(id, ".json"))) {
                out.write(Base64.decode(picture, Base64.DEFAULT));
                if (!made(true).renameTo(render(id, ".mp4"))) throw new IOException("move");
                line.write(about.getBytes(StandardCharsets.UTF_8));
                return true;
            } catch (IOException e) {
                dropRender(id);
                return false;
            }
        }

        @JavascriptInterface
        public String renders() {
            JSONArray all = new JSONArray();
            File[] lines = PictureProvider.renders(MainActivity.this).listFiles(f -> f.getName().endsWith(".json"));
            if (lines != null) for (File f : lines) {
                try { all.put(about(f.getName().replace(".json", ""))); }
                catch (IOException | JSONException | RuntimeException e) { /* left out */ }
            }
            return all.toString();
        }

        private JSONObject about(String id) throws IOException, JSONException {
            if (!render(id, ".mp4").isFile()) throw new FileNotFoundException();
            try (InputStream in = new FileInputStream(render(id, ".json"))) { return new JSONObject(new String(MainActivity.read(in, 100_000), StandardCharsets.UTF_8)); }
        }

        private String title(String id) {
            try { return about(id).optString("n", "My trip"); }
            catch (IOException | JSONException e) { return "My trip"; }
        }

        @JavascriptInterface
        public void dropRender(String id) { for (String end : new String[]{".json", ".mp4", ".jpg"}) render(id, end).delete(); }

        @JavascriptInterface
        public void watchRender(String id) {
            Uri u = PictureProvider.video(MainActivity.this, id, title(id));
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "video/mp4").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
                catch (ActivityNotFoundException e) { note("No video player was found on this phone. Save or share the video instead."); }
            });
        }

        @JavascriptInterface
        public void shareRender(String id) { give(PictureProvider.video(MainActivity.this, id, title(id)), "video/mp4"); }

        // Written down, as Android can restart the app behind its file picker
        @JavascriptInterface
        public void saveRender(String id) {
            getPreferences(MODE_PRIVATE).edit().putString("saving", render(id, "").getName()).commit();
            pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("video/mp4").putExtra(Intent.EXTRA_TITLE, title(id) + ".mp4"), VIDEO);
        }

        @JavascriptInterface
        public void openTrip() { pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN_TRIP); }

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

    // Android slows or stops a page nobody can see. While a video is made, the page is told it can still be seen
    private static class Page extends WebView {
        private boolean busy;
        private int seen = View.VISIBLE;

        Page(android.content.Context c) { super(c); }

        void busy(boolean on) { busy = on; super.onWindowVisibilityChanged(on ? View.VISIBLE : seen); }

        @Override
        protected void onWindowVisibilityChanged(int v) { seen = v; super.onWindowVisibilityChanged(busy ? View.VISIBLE : v); }
    }

    private volatile List<Uri> places; // the photos picked last, to read again once their places may be seen

    private void choosePlaces() {
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PLACES); }
        catch (ActivityNotFoundException e) { note("No file app was found on this phone."); }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        List<Uri> again = places;
        if (code == PLACES && again != null) new Thread(() -> readPlaces(again)).start();
    }

    // When and where each photo was taken. The photos themselves are not kept, copied or sent
    private void readPlaces(List<Uri> from) {
        send("window.onPlaceStart(" + from.size() + ")");
        org.json.JSONArray all = new org.json.JSONArray();
        int done = 0, found = 0;
        boolean asked = places == from;
        places = from;
        for (Uri u : from) {
            org.json.JSONArray one = new org.json.JSONArray();
            try (InputStream in = getContentResolver().openInputStream(u)) {
                if (in != null) {
                    android.media.ExifInterface e = new android.media.ExifInterface(in);
                    String when = e.getAttribute(android.media.ExifInterface.TAG_DATETIME_ORIGINAL);
                    if (when == null) when = e.getAttribute(android.media.ExifInterface.TAG_DATETIME);
                    float[] at = new float[2];
                    if (when != null && e.getLatLong(at) && (at[0] != 0 || at[1] != 0) && ++found > 0) one.put(when).put(Float.toString(at[0])).put(Float.toString(at[1]));
                }
            } catch (IOException | RuntimeException e) { /* counted as a photo without a place */ }
            all.put(one);
            if (++done % 10 == 0) { String step = "window.onPlaceStep(" + done + "," + from.size() + ")"; runOnUiThread(() -> { if (now != null) now.js(step); }); }
        }
        boolean hidden = found == 0 && !asked && Build.VERSION.SDK_INT >= 29 && checkSelfPermission(android.Manifest.permission.ACCESS_MEDIA_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED;
        send("window.onPlaces(" + all + "," + hidden + ")");
    }

    static void stopRender() { if (now != null) now.js("window.onStopRender&&onStopRender()"); }

    @Override
    protected void onStart() {
        super.onStart();
        front = true;
        if (stale && !rendering) recreate();
    }

    // Dark mode, language or text size: start again to use it, but never in the middle of a video
    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        int all = android.content.pm.ActivityInfo.CONFIG_UI_MODE | android.content.pm.ActivityInfo.CONFIG_LOCALE | android.content.pm.ActivityInfo.CONFIG_FONT_SCALE;
        boolean other = config != null && (config.diff(c) & all) != 0;
        config = new android.content.res.Configuration(c);
        if (!other) return;
        if (rendering) stale = true; else recreate();
    }

    @Override
    protected void onStop() { front = false; super.onStop(); }

    private void note(String t) { send("window.onNote(" + JSONObject.quote(t) + ")"); }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (result == RESULT_OK && data != null && (code == PHOTOS || code == PLACES)) {
            List<Uri> all = new ArrayList<>();
            ClipData many = data.getClipData();
            if (many != null) for (int i = 0; i < many.getItemCount(); i++) all.add(many.getItemAt(i).getUri());
            else if (data.getData() != null) all.add(data.getData());
            if (!all.isEmpty()) new Thread(() -> { if (code == PLACES) readPlaces(all); else take(all); }).start();
            return;
        }
        if (result != RESULT_OK || data == null || data.getData() == null) {
            if (code == SAVE) export().delete(); else if (code == TRIP) PictureProvider.file(this, PictureProvider.TRIP).delete();
            return;
        }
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
            if (code == OPEN_TRIP) {
                try (InputStream in = getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(tripIn())) {
                    if (in == null) throw new IOException();
                    byte[] b = new byte[65536];
                    long all = 0;
                    for (int n; (n = in.read(b)) > 0; ) {
                        out.write(b, 0, n);
                        if ((all += n) > MAX_TRIP) throw new TooLarge();
                    }
                }
                send("window.onTripFile()");
                return;
            }
            File from = code == PICTURE ? PictureProvider.file(this, PictureProvider.SAVED) : code == VIDEO ? PictureProvider.render(this, getPreferences(MODE_PRIVATE).getString("saving", ""), ".mp4") : code == TRIP ? PictureProvider.file(this, PictureProvider.TRIP) : export();
            try (InputStream in = new FileInputStream(from); OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
                if (out == null) throw new IOException();
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            }
            if (code == SAVE) from.delete();
            note(code == PICTURE ? "Picture saved" : code == VIDEO ? "Video saved" : code == TRIP ? "Trips exported" : "File saved");
        } catch (TooLarge e) {
            note(code == OPEN_TRIP ? "That file is too large to hold trips from this app." : "That file is too large to be a backup from this app.");
        } catch (IOException | RuntimeException e) { // file apps can fail in their own ways
            note(code == SAVE || code == TRIP ? "The file could not be saved." : code == PICTURE ? "The picture could not be saved." : code == VIDEO ? "The video could not be saved." : "That file could not be opened.");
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
