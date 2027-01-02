package app.veyra;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintManager;
import android.speech.RecognizerIntent;
import android.text.TextUtils;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * The shell. One WebView draws Veyra's own interface (local files only, with the bridge);
 * every tab is a separate Chromium WebView that never sees the bridge.
 */
public class MainActivity extends Activity {
    private static final String UI_URL = "file:///android_asset/ui/index.html";
    private static final int REQ_FILE = 1, REQ_VOICE = 2, REQ_PERMISSION = 3;
    private static final int MAX_LIVE_TABS = 8;

    private final Map<Integer, Tab> tabs = new LinkedHashMap<Integer, Tab>(16, .75f, true);
    private FrameLayout root, pages;
    private WebView ui;
    private Downloads downloads;
    private Icons icons;
    private Tools tools;
    private int splitId; // second page shown beside the current one, 0 for none
    private boolean inspectHold = true;
    private int currentId;
    private boolean lightTheme; // theme the window was created with
    private volatile Set<String> allowedSites = new HashSet<String>(); // sites with blocking turned off
    private boolean uiReady, js = true, shield = true, forceDark = false, light = false;
    private int textZoom = 100;
    private ValueCallback<Uri[]> fileCallback;
    private Runnable onGranted, onDenied;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;

    private static final class Tab {
        WebView web;
        volatile String pageHost;
        volatile int blocked;
        boolean desktop;
        float touchX, touchY;
        boolean selectNext; // the next hold selects text instead of inspecting
        String defaultAgent;
        final Map<String, Integer> contacted = new LinkedHashMap<String, Integer>(); // hosts this page asked for
    }

    boolean isPrivateWindow() {
        return false;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (isFinishing()) return;
        lightTheme = !isPrivateWindow() && getSharedPreferences("veyra", MODE_PRIVATE)
                .getString("state", "").contains("\"theme\":\"light\"");
        if (lightTheme) setTheme(R.style.Veyra_Light); // pages see a light colour scheme
        downloads = new Downloads(this, new Downloads.Listener() {
            public void send(JSONObject message) {
                emit(message);
            }
        });
        icons = new Icons(this, new Downloads.Listener() {
            public void send(JSONObject message) {
                emit(message);
            }
        });
        tools = new Tools(this, isPrivateWindow(), new Downloads.Listener() {
            public void send(JSONObject message) {
                emit(message);
            }
        });
        root = new FrameLayout(this);
        ui = new WebView(this);
        ui.setBackgroundColor(Color.TRANSPARENT);
        WebSettings s = ui.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false); // android_asset still loads
        s.setAllowContentAccess(false);
        ui.addJavascriptInterface(new Bridge(), "VeyraNative");
        ui.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return true; // the interface never navigates anywhere
            }

            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                recreate(); // rebuild the window; tabs are restored from the saved state
                return true;
            }
        });
        pages = new FrameLayout(this);
        pages.setVisibility(View.GONE);
        root.addView(ui, new FrameLayout.LayoutParams(-1, -1));
        root.addView(pages, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        ui.loadUrl(UI_URL);
    }

    // ---------------- bridge ----------------

    private final class Bridge {
        @JavascriptInterface
        public String load() {
            return getSharedPreferences("veyra", MODE_PRIVATE).getString("state", "{}");
        }

        @JavascriptInterface
        public void save(String json) {
            if (!isPrivateWindow()) getSharedPreferences("veyra", MODE_PRIVATE).edit().putString("state", json).apply();
        }

        @JavascriptInterface
        public boolean isPrivate() {
            return isPrivateWindow();
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (PackageManager.NameNotFoundException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void cmd(final String json) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        handle(new JSONObject(json));
                    } catch (Exception e) {
                        toast("Couldn't do that");
                    }
                }
            });
        }
    }

    private void emit(JSONObject message) {
        if (uiReady) ui.evaluateJavascript("window.veyra&&veyra.on(" + message + ")", null);
    }

    private static JSONObject msg(String type, Object... pairs) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", type);
            for (int i = 0; i < pairs.length; i += 2) o.put((String) pairs[i], pairs[i + 1]);
        } catch (Exception ignored) {
        }
        return o;
    }

    private void handle(JSONObject m) throws Exception {
        String type = m.getString("type");
        Tab tab = tabs.get(currentId);
        WebView web = tab == null ? null : tab.web;
        if (type.equals("ready")) {
            uiReady = true;
            openFromIntent(getIntent());
        } else if (type.equals("layout")) {
            layout(m);
        } else if (type.equals("settings")) {
            js = m.getBoolean("js");
            shield = m.getBoolean("shield");
            Set<String> allowed = new HashSet<String>();
            JSONArray sites = m.getJSONArray("allowSites");
            for (int i = 0; i < sites.length(); i++) allowed.add(sites.getString(i));
            allowedSites = allowed;
            forceDark = m.getBoolean("forceDark");
            textZoom = m.getInt("textZoom");
            light = m.getBoolean("light");
            inspectHold = m.getBoolean("inspectHold");
            for (Tab t : tabs.values()) configure(t);
            systemBars();
        } else if (type.equals("select")) {
            currentId = m.getInt("id");
            showCurrent();
        } else if (type.equals("load")) {
            load(m.getInt("id"), m.getString("url"), m.getBoolean("desktop"));
        } else if (type.equals("close")) {
            destroy(m.getInt("id"));
        } else if (type.equals("back") && web != null && web.canGoBack()) {
            web.goBack();
        } else if (type.equals("forward") && web != null && web.canGoForward()) {
            web.goForward();
        } else if (type.equals("reload") && web != null) {
            web.reload();
        } else if (type.equals("stop") && web != null) {
            web.stopLoading();
        } else if (type.equals("find") && web != null) {
            String text = m.getString("text");
            if (text.length() == 0) web.clearMatches();
            else web.findAllAsync(text);
        } else if (type.equals("findNext") && web != null) {
            web.findNext(m.getBoolean("forward"));
        } else if (type.equals("thumb") && web != null) {
            thumbnail(currentId, web);
        } else if (type.equals("suggest")) {
            suggest(m.getString("q"));
        } else if (type.equals("voice")) {
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            try {
                startActivityForResult(i, REQ_VOICE);
            } catch (ActivityNotFoundException e) {
                toast("No voice input app on this phone");
            }
        } else if (type.equals("share")) {
            share(m.getString("text"));
        } else if (type.equals("copy")) {
            copy(m.getString("text"));
        } else if (type.equals("external")) {
            external(m.getString("url"));
        } else if (type.equals("print") && web != null) {
            String name = web.getTitle() == null ? "Veyra page" : web.getTitle();
            ((PrintManager) getSystemService(PRINT_SERVICE)).print(name, web.createPrintDocumentAdapter(name), null);
        } else if (type.equals("reader") && web != null) {
            web.evaluateJavascript(asset("ui/reader.js"), null);
        } else if (type.equals("speed") && web != null) {
            double rate = m.getDouble("rate");
            web.evaluateJavascript("document.querySelectorAll('video,audio').forEach(function(v){v.playbackRate=" + rate + "})", null);
            toast("Speed " + rate + "× for media on this page");
        } else if (type.equals("xray") && web != null) {
            JSONObject hosts = new JSONObject();
            synchronized (tab.contacted) {
                for (Map.Entry<String, Integer> e : tab.contacted.entrySet()) hosts.put(e.getKey(), e.getValue());
            }
            String cookies = CookieManager.getInstance().getCookie(web.getUrl());
            emit(msg("xray", "id", currentId, "hosts", hosts, "cookies", cookies == null ? 0 : cookies.split(";").length));
        } else if (type.equals("page") && web != null) {
            final String op = m.getString("op");
            String arg = m.isNull("arg") ? "null"
                    : m.get("arg") instanceof String ? JSONObject.quote(m.getString("arg")) : m.get("arg").toString();
            web.evaluateJavascript(asset("ui/page.js").trim() + "(" + JSONObject.quote(op) + "," + arg + ")",
                    new ValueCallback<String>() {
                        public void onReceiveValue(String value) {
                            emit(msg("page", "op", op, "result", value));
                        }
                    });
        } else if (type.equals("run") && web != null) {
            web.evaluateJavascript(m.getString("code"), new ValueCallback<String>() {
                public void onReceiveValue(String value) {
                    emit(msg("console", "result", value));
                }
            });
        } else if (type.equals("allowSelect") && tab != null) {
            tab.selectNext = true;
        } else if (type.equals("perms")) {
            tools.listPermissions();
        } else if (type.equals("setPerm")) {
            tools.setPermission(m.getString("host"), m.getString("kind"), m.getString("value"));
            if (tab != null) configure(tab);
            tools.listPermissions();
        } else if (type.equals("siteData")) {
            tools.siteData(m.getString("url"));
        } else if (type.equals("clearSite")) {
            tools.clearSite(m.getString("url"));
        } else if (type.equals("filterStatus")) {
            tools.filterStatus();
        } else if (type.equals("filterUpdate")) {
            tools.updateFilters();
        } else if (type.equals("filterRemove")) {
            tools.removeFilters();
        } else if (type.equals("password")) {
            tools.checkPassword(m.getString("value"));
        } else if (type.equals("translate")) {
            tools.translate(currentId, m.getJSONArray("texts"), m.getString("to"));
        } else if (type.equals("speak")) {
            tools.speak(m.getJSONArray("texts"));
        } else if (type.equals("hush")) {
            tools.stopSpeaking();
        } else if (type.equals("export")) {
            tools.export(m.getString("json"));
        } else if (type.equals("import")) {
            tools.pickBackup();
        } else if (type.equals("icon")) {
            if (!isPrivateWindow()) icons.request(m.getString("url"));
        } else if (type.equals("dlList")) {
            downloads.list();
        } else if (type.equals("dlOpen")) {
            downloads.open(m.getLong("id"));
        } else if (type.equals("dlScan")) {
            downloads.scan(m.getLong("id"));
        } else if (type.equals("dlShare")) {
            downloads.share(m.getLong("id"));
        } else if (type.equals("dlDelete")) {
            downloads.confirmRemove(m.getLong("id"));
        } else if (type.equals("dlThumb")) {
            downloads.thumbnail(m.getLong("id"));
        } else if (type.equals("dlRetry")) {
            confirmDownload(m.getString("url"), null, null, null);
        } else if (type.equals("private")) {
            if (Build.VERSION.SDK_INT >= 28) startActivity(new Intent(this, PrivateActivity.class));
            else toast("Private windows need Android 9 or newer");
        } else if (type.equals("defaultBrowser")) {
            startSafely(new Intent("android.settings.MANAGE_DEFAULT_APPS_SETTINGS"));
        } else if (type.equals("clear")) {
            CookieManager.getInstance().removeAllCookies(null);
            WebStorage.getInstance().deleteAllData();
            clearCaches();
            icons.clear();
        } else if (type.equals("toast")) {
            toast(m.getString("text"));
        } else if (type.equals("exit")) {
            if (isPrivateWindow()) finishAndRemoveTask();
            else finish();
        }
    }

    private void systemBars() {
        int bar = light ? Color.WHITE : Color.parseColor(isPrivateWindow() ? "#22112A" : "#141830");
        getWindow().setStatusBarColor(bar);
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 27 || !light ? bar : Color.BLACK);
        int flags = light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0;
        if (light && Build.VERSION.SDK_INT >= 27) flags |= 0x10; // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    // ---------------- tabs ----------------

    private void layout(JSONObject m) throws Exception {
        float d = getResources().getDisplayMetrics().density;
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) pages.getLayoutParams();
        p.topMargin = Math.round(m.getInt("top") * d);
        p.bottomMargin = Math.round(m.getInt("bottom") * d);
        p.rightMargin = Math.round(m.optInt("right") * d);
        splitId = m.optInt("split");
        pages.setLayoutParams(p);
        pages.setVisibility(m.getBoolean("page") ? View.VISIBLE : View.GONE);
        showCurrent();
        if (m.getBoolean("overlay") || !m.getBoolean("page")) {
            ui.bringToFront();
            ui.requestFocus(); // lets the keyboard open for Veyra's own fields
        } else pages.bringToFront();
        root.invalidate();
    }

    private void showCurrent() {
        for (Map.Entry<Integer, Tab> e : new ArrayList<Map.Entry<Integer, Tab>>(tabs.entrySet())) {
            boolean split = splitId != 0 && splitId != currentId && tabs.containsKey(splitId);
            boolean active = e.getKey() == currentId || (split && e.getKey() == splitId);
            arrange(e.getValue().web, !split ? 0 : e.getKey() == currentId ? 1 : 2);
            e.getValue().web.setVisibility(active ? View.VISIBLE : View.GONE);
            if (active) e.getValue().web.onResume();
            else e.getValue().web.onPause();
        }
        tabs.get(currentId); // marks it as recently used
    }

    /** 0 fills the page area, 1 is the left half of a split view, 2 the right half. */
    private void arrange(WebView web, int side) {
        int half = (root.getWidth() - ((FrameLayout.LayoutParams) pages.getLayoutParams()).rightMargin) / 2;
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) web.getLayoutParams();
        int width = side == 0 ? -1 : half - 2;
        int gravity = side == 2 ? Gravity.RIGHT | Gravity.TOP : Gravity.LEFT | Gravity.TOP;
        if (p.width == width && p.gravity == gravity) return;
        p.width = width;
        p.gravity = gravity;
        web.setLayoutParams(p);
    }

    private void load(int id, String url, boolean desktop) {
        if (!url.startsWith("http://") && !url.startsWith("https://") && !url.equals("about:blank")) return;
        Tab t = tabs.get(id);
        if (t == null) {
            t = createTab(id);
            tabs.put(id, t);
            pages.addView(t.web, new FrameLayout.LayoutParams(-1, -1));
            sleepOldTabs();
        }
        t.desktop = desktop;
        t.pageHost = Uri.parse(url).getHost();
        configure(t);
        showCurrent();
        t.web.loadUrl(url);
    }

    private void sleepOldTabs() {
        for (Integer id : new ArrayList<Integer>(tabs.keySet())) { // least recently used first
            if (tabs.size() <= MAX_LIVE_TABS) return;
            if (id != currentId && id != splitId) {
                destroy(id);
                emit(msg("slept", "id", id));
            }
        }
    }

    private void destroy(int id) {
        Tab t = tabs.remove(id);
        if (t == null) return;
        pages.removeView(t.web);
        t.web.stopLoading();
        t.web.destroy();
    }

    private void configure(Tab t) {
        WebSettings s = t.web.getSettings();
        s.setJavaScriptEnabled(js && !tools.permission(t.pageHost, "js").equals("block"));
        s.setTextZoom(textZoom);
        if (t.desktop) {
            String agent = t.defaultAgent.replaceAll("\\(Linux;[^)]*\\)", "(X11; Linux x86_64)").replace(" Mobile", "").replace("; wv", "");
            s.setUserAgentString(agent);
        } else {
            s.setUserAgentString(t.defaultAgent.replace("; wv", ""));
        }
        try { // Android 13+ WebView
            WebSettings.class.getMethod("setAlgorithmicDarkeningAllowed", boolean.class).invoke(s, forceDark);
        } catch (Exception ignored) {
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(t.web, !shield);
    }

    private Tab createTab(final int id) {
        final Tab t = new Tab();
        // Must be the Activity itself, or WebView silently cancels alert() and confirm() dialogs.
        final WebView web = new WebView(this);
        t.web = web;
        WebSettings s = web.getSettings();
        t.defaultAgent = s.getUserAgentString();
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setSupportMultipleWindows(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setGeolocationEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);

        web.setWebViewClient(new WebViewClient() {
            private boolean failed;

            @Override
            public void onPageStarted(WebView v, String url, Bitmap icon) {
                failed = false;
                t.pageHost = Uri.parse(url).getHost();
                v.getSettings().setJavaScriptEnabled(js && !tools.permission(t.pageHost, "js").equals("block"));
                t.blocked = 0;
                synchronized (t.contacted) {
                    t.contacted.clear();
                }
                emit(msg("state", "id", id, "url", url, "loading", true, "canBack", v.canGoBack(), "canForward", v.canGoForward()));
                emit(msg("blocked", "id", id, "count", 0));
                emit(msg("navigate", "id", id, "url", url));
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                emit(msg("state", "id", id, "url", url, "title", v.getTitle(), "loading", false,
                        "canBack", v.canGoBack(), "canForward", v.canGoForward()));
                if (!failed) emit(msg("visit", "url", url, "title", v.getTitle()));
                if (forceDark && (Build.VERSION.SDK_INT < 33 || lightTheme)) {
                    v.evaluateJavascript("(function(){var s=document.createElement('style');s.textContent="
                            + "'html{filter:invert(.92) hue-rotate(180deg)}img,video,picture,canvas{filter:invert(1) hue-rotate(180deg)}';"
                            + "document.documentElement.appendChild(s)})()", null);
                }
            }

            @Override
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) {
                emit(msg("state", "id", id, "url", url, "canBack", v.canGoBack(), "canForward", v.canGoForward()));
            }

            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                destroy(id); // without this Android would close the whole app
                emit(msg("crashed", "id", id));
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("http://") || url.startsWith("https://")) return false;
                if (!url.startsWith("about:") && id == currentId) askExternal(url);
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String asked = r.getUrl().getHost();
                if (asked != null) synchronized (t.contacted) {
                    Integer n = t.contacted.get(asked);
                    if (n != null || t.contacted.size() < 300) t.contacted.put(asked, n == null ? 1 : n + 1);
                }
                if (!shield || r.isForMainFrame()) return null;
                final String page = t.pageHost;
                if (page != null && allowedSites.contains(page.startsWith("www.") ? page.substring(4) : page)) return null;
                final String from = r.getUrl().getHost();
                if (!Blocklist.shouldBlock(from, page)) return null;
                final int count = ++t.blocked;
                runOnUiThread(new Runnable() {
                    public void run() {
                        emit(msg("blocked", "id", id, "count", count, "host", from, "page", page == null ? "" : page));
                    }
                });
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError error) {
                if (!r.isForMainFrame()) return;
                failed = true;
                emit(msg("error", "id", id, "text", String.valueOf(error.getDescription())));
            }

            @Override
            public void onReceivedSslError(WebView v, SslErrorHandler handler, SslError error) {
                handler.cancel(); // never continue past a bad certificate
                String host = Uri.parse(error.getUrl()).getHost();
                if (host != null && host.equals(t.pageHost)) {
                    failed = true;
                    emit(msg("error", "id", id, "text", "This site's security certificate is not trusted."));
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int progress) {
                emit(msg("state", "id", id, "progress", progress, "loading", progress < 100));
            }

            @Override
            public void onReceivedIcon(WebView v, Bitmap icon) {
                if (!isPrivateWindow() && v.getUrl() != null) icons.keep(Uri.parse(v.getUrl()).getHost(), icon);
            }

            @Override
            public void onReceivedTitle(WebView v, String title) {
                emit(msg("state", "id", id, "title", title));
            }

            @Override
            public boolean onCreateWindow(WebView v, boolean dialog, boolean userGesture, android.os.Message result) {
                String rule = tools.permission(t.pageHost, "popups");
                if (rule.equals("block") || (!userGesture && !rule.equals("allow"))) return false; // blocks pop-ups
                final WebView probe = new WebView(MainActivity.this);
                probe.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView p, String url) {
                        if (url.startsWith("http")) emit(msg("open", "url", url, "background", false));
                        p.destroy();
                        return true;
                    }
                });
                ((WebView.WebViewTransport) result.obj).setWebView(probe);
                result.sendToTarget();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                final ArrayList<String> android = new ArrayList<String>();
                final ArrayList<String> web = new ArrayList<String>();
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                        android.add(Manifest.permission.CAMERA);
                        web.add(r);
                    } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                        android.add(Manifest.permission.RECORD_AUDIO);
                        web.add(r);
                    }
                }
                if (web.isEmpty()) {
                    request.deny();
                    return;
                }
                final ArrayList<String> kinds = new ArrayList<String>();
                for (String r : web) kinds.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) ? "camera" : "mic");
                sitePermission(request.getOrigin().getHost(), kinds, "wants to use your " + TextUtils.join(" and ", kinds),
                        android.toArray(new String[0]), new Runnable() {
                            public void run() {
                                request.grant(web.toArray(new String[0]));
                            }
                        }, new Runnable() {
                            public void run() {
                                request.deny();
                            }
                        });
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(final String origin, final GeolocationPermissions.Callback callback) {
                ArrayList<String> kinds = new ArrayList<String>();
                kinds.add("location");
                sitePermission(Uri.parse(origin).getHost(), kinds, "wants to know your location",
                        new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION},
                        new Runnable() {
                            public void run() {
                                callback.invoke(origin, true, false);
                            }
                        }, new Runnable() {
                            public void run() {
                                callback.invoke(origin, false, false);
                            }
                        });
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customCallback = callback;
                view.setBackgroundColor(Color.BLACK);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }

            @Override
            public void onHideCustomView() {
                exitFullscreen();
            }
        });

        web.setFindListener(new WebView.FindListener() {
            public void onFindResultReceived(int active, int total, boolean done) {
                if (done) emit(msg("find", "index", total == 0 ? 0 : active + 1, "total", total));
            }
        });

        web.setDownloadListener(new DownloadListener() {
            public void onDownloadStart(String url, String agent, String disposition, String mime, long length) {
                confirmDownload(url, agent, disposition, mime);
            }
        });

        web.setOnLongClickListener(new View.OnLongClickListener() {
            public boolean onLongClick(View v) {
                return longPress(id, t);
            }
        });
        web.setOnContextClickListener(new View.OnContextClickListener() { // mouse right-click
            public boolean onContextClick(View v) {
                return longPress(id, t);
            }
        });
        web.setOnTouchListener(new View.OnTouchListener() {
            public boolean onTouch(View v, MotionEvent e) {
                t.touchX = e.getX();
                t.touchY = e.getY();
                return false;
            }
        });
        web.setOnGenericMotionListener(new View.OnGenericMotionListener() {
            public boolean onGenericMotion(View v, MotionEvent e) {
                t.touchX = e.getX();
                t.touchY = e.getY();
                return false;
            }
        });
        return t;
    }

    private void exitFullscreen() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        systemBars();
        customCallback.onCustomViewHidden();
    }

    // ---------------- page actions ----------------

    private boolean longPress(final int id, final Tab t) {
        WebView web = t.web;
        if (id != currentId) return false;
        WebView.HitTestResult hit = web.getHitTestResult();
        final String url = hit.getExtra();
        int type = hit.getType();
        if (type == WebView.HitTestResult.EDIT_TEXT_TYPE) return false; // keep paste and select in text boxes
        boolean link = url != null && url.startsWith("http") && type == WebView.HitTestResult.SRC_ANCHOR_TYPE;
        boolean image = url != null && url.startsWith("http")
                && (type == WebView.HitTestResult.IMAGE_TYPE || type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE);
        if (!link && !image && (!inspectHold || t.selectNext)) {
            t.selectNext = false;
            return false;
        }
        final double x = t.touchX / Math.max(1, web.getWidth()), y = t.touchY / Math.max(1, web.getHeight());
        final ArrayList<String> actions = new ArrayList<String>();
        if (link) {
            actions.add("Open in new tab");
            actions.add("Copy link");
            actions.add("Share link");
        } else if (image) {
            actions.add("Open image in new tab");
            actions.add("Copy image address");
            actions.add("Share image address");
            actions.add("Download image");
        } else {
            actions.add("Select text (then hold again)");
        }
        actions.add("Inspect");
        new AlertDialog.Builder(this).setTitle(link || image ? url : Uri.parse(String.valueOf(web.getUrl())).getHost())
                .setItems(actions.toArray(new String[0]), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int which) {
                        String choice = actions.get(which);
                        if (choice.equals("Inspect")) {
                            try {
                                emit(msg("inspect", "id", id, "at", new JSONObject().put("x", x).put("y", y)));
                            } catch (org.json.JSONException ignored) {
                            }
                        } else if (choice.startsWith("Select text")) t.selectNext = true;
                        else if (choice.startsWith("Open")) emit(msg("open", "url", url, "background", true));
                        else if (choice.startsWith("Copy")) copy(url);
                        else if (choice.startsWith("Share")) share(url);
                        else confirmDownload(url, null, null, null);
                    }
                }).show();
        return true;
    }

    /** Uses the saved answer for this site, or asks once and remembers it. */
    private void sitePermission(final String host, final ArrayList<String> kinds, String what, final String[] needed,
                                final Runnable yes, final Runnable no) {
        boolean all = true;
        for (String kind : kinds) {
            String rule = tools.permission(host, kind);
            if (rule.equals("block")) {
                no.run();
                return;
            }
            all &= rule.equals("allow");
        }
        final Runnable allowed = new Runnable() {
            public void run() {
                for (String kind : kinds) tools.setPermission(host, kind, "allow");
                yes.run();
            }
        };
        if (all) {
            ArrayList<String> missing = new ArrayList<String>();
            for (String p : needed) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
            if (missing.isEmpty()) {
                yes.run();
                return;
            }
        }
        ask(host + " " + what, needed, allowed, new Runnable() {
            public void run() {
                for (String kind : kinds) tools.setPermission(host, kind, "block");
                no.run();
            }
        });
    }

    private void confirmDownload(final String url, final String agent, final String disposition, final String mime) {
        if (!url.startsWith("http")) {
            toast("This kind of download isn't supported yet");
            return;
        }
        final String name = Downloads.fileName(url, disposition, mime);
        final Runnable start = new Runnable() {
            public void run() {
                downloads.start(url, agent, name, mime);
            }
        };
        String[] needed = Build.VERSION.SDK_INT <= 28
                ? new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE} : new String[0];
        String had = downloads.duplicate(url, name);
        ask(had == null ? "Download " + name + "?" : "You already downloaded " + had + ". Download it again?", needed, start, null);
    }

    private void ask(String question, final String[] permissions, final Runnable yes, final Runnable no) {
        final Runnable refuse = no != null ? no : new Runnable() {
            public void run() {
            }
        };
        new AlertDialog.Builder(this).setMessage(question)
                .setPositiveButton("Allow", new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        ArrayList<String> missing = new ArrayList<String>();
                        for (String p : permissions)
                            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
                        if (missing.isEmpty()) yes.run();
                        else {
                            onGranted = yes;
                            onDenied = refuse;
                            requestPermissions(missing.toArray(new String[0]), REQ_PERMISSION);
                        }
                    }
                })
                .setNegativeButton("Block", new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        refuse.run();
                    }
                })
                .setOnCancelListener(new DialogInterface.OnCancelListener() {
                    public void onCancel(DialogInterface d) {
                        refuse.run();
                    }
                }).show();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        boolean any = false;
        for (int r : results) any |= r == PackageManager.PERMISSION_GRANTED;
        Runnable next = any ? onGranted : onDenied;
        onGranted = onDenied = null;
        if (next != null) next.run();
    }

    private void askExternal(final String url) {
        new AlertDialog.Builder(this).setMessage("Open another app for this link?")
                .setPositiveButton("Open", new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        external(url);
                    }
                }).setNegativeButton("Stay", null).show();
    }

    private void external(String url) {
        try {
            Intent i;
            if (url.startsWith("intent:")) {
                i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                // A web page must not be able to aim at a private component.
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
            } else {
                Uri u = Uri.parse(url);
                String scheme = u.getScheme();
                if (scheme == null || scheme.equals("file") || scheme.equals("content") || scheme.equals("javascript")) return;
                i = new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE);
            }
            startActivity(i);
        } catch (Exception e) {
            toast("No app can open this link");
        }
    }

    private void thumbnail(int id, WebView web) {
        if (web.getWidth() == 0 || web.getHeight() == 0) return;
        float scale = 320f / web.getWidth();
        Bitmap b = Bitmap.createBitmap(320, Math.max(1, Math.min(480, Math.round(web.getHeight() * scale))), Bitmap.Config.RGB_565);
        Canvas c = new Canvas(b);
        c.scale(scale, scale);
        c.translate(-web.getScrollX(), -web.getScrollY());
        web.draw(c);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 60, out);
        b.recycle();
        emit(msg("thumb", "id", id, "data", "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)));
    }

    private void suggest(final String q) {
        if (isPrivateWindow()) return;
        new Thread() {
            public void run() {
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL("https://suggestqueries.google.com/complete/search?client=firefox&ie=utf-8&oe=utf-8&q="
                            + URLEncoder.encode(q, "UTF-8")).openConnection();
                    c.setConnectTimeout(3000);
                    c.setReadTimeout(3000);
                    final JSONArray list = new JSONArray(read(c.getInputStream())).getJSONArray(1);
                    runOnUiThread(new Runnable() {
                        public void run() {
                            emit(msg("suggestions", "q", q, "list", list));
                        }
                    });
                } catch (Exception ignored) { // offline: the list simply shows no suggestions
                } finally {
                    if (c != null) c.disconnect();
                }
            }
        }.start();
    }

    private static String read(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0 && out.size() < 200000) out.write(buf, 0, n);
        in.close();
        return out.toString("UTF-8");
    }

    private String asset(String name) throws java.io.IOException {
        return read(getAssets().open(name));
    }

    private void share(String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        startSafely(Intent.createChooser(i, "Share"));
    }

    private void copy(String text) {
        ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Veyra", text));
    }

    private void startSafely(Intent i) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            toast("Not available on this phone");
        }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }

    void clearCaches() {
        if (ui == null) return;
        ui.clearCache(true); // the cache is shared by every WebView in this process
    }

    // ---------------- activity ----------------

    private void openFromIntent(Intent i) {
        if (i != null && i.getStringExtra("widget") != null) {
            ui.requestFocus();
            emit(msg("key", "key", i.getStringExtra("widget")));
            setIntent(new Intent());
            return;
        }
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction()) || i.getData() == null) return;
        String url = i.getData().toString();
        if (url.startsWith("http://") || url.startsWith("https://")) emit(msg("open", "url", url, "background", false));
        setIntent(new Intent()); // handle each link once
    }

    @Override
    protected void onNewIntent(Intent intent) {
        setIntent(intent);
        if (uiReady) openFromIntent(intent);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        } else if ((request == Tools.REQ_EXPORT || request == Tools.REQ_IMPORT) && result == RESULT_OK && data != null) {
            tools.onResult(request, data.getData());
        } else if (request == REQ_VOICE && result == RESULT_OK && data != null) {
            ArrayList<String> words = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (words != null && !words.isEmpty()) emit(msg("voice", "text", words.get(0)));
        }
    }

    /** Desktop keyboard shortcuts, caught here so they work while a web page has focus. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        String key = null;
        int code = e.getKeyCode();
        if (e.isCtrlPressed()) {
            if (code == KeyEvent.KEYCODE_TAB) key = e.isShiftPressed() ? "prev" : "next";
            else if (code == KeyEvent.KEYCODE_T) key = e.isShiftPressed() ? "T" : "t";
            else if (code == KeyEvent.KEYCODE_I && e.isShiftPressed()) key = "I";
            else if (code == KeyEvent.KEYCODE_A && e.isShiftPressed()) key = "A";
            else {
                String letters = "wlrfdjh";
                int[] codes = {KeyEvent.KEYCODE_W, KeyEvent.KEYCODE_L, KeyEvent.KEYCODE_R, KeyEvent.KEYCODE_F,
                        KeyEvent.KEYCODE_D, KeyEvent.KEYCODE_J, KeyEvent.KEYCODE_H};
                for (int i = 0; i < codes.length; i++) if (codes[i] == code) key = letters.substring(i, i + 1);
            }
        } else if (code == KeyEvent.KEYCODE_F5) key = "r";
        else if (code == KeyEvent.KEYCODE_F12) key = "I";
        else if (e.isAltPressed() && code == KeyEvent.KEYCODE_DPAD_LEFT) key = "back";
        else if (e.isAltPressed() && code == KeyEvent.KEYCODE_DPAD_RIGHT) key = "forward";
        if (key == null || !uiReady || customView != null) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
            if ("lthjA".contains(key)) ui.requestFocus(); // so typing goes to Veyra's field
            emit(msg("key", "key", key));
        }
        return true;
    }

    @Override
    public void onBackPressed() {
        if (customView != null) exitFullscreen();
        else if (uiReady) emit(msg("back"));
        else super.onBackPressed();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (uiReady) emit(msg("active", "on", true));
    }

    @Override
    protected void onPause() {
        emit(msg("active", "on", false));
        if (uiReady) ui.evaluateJavascript("window.veyra&&veyra.flush()", null);
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (root != null) {
            downloads.close();
            icons.close();
            tools.close();
            for (Integer id : new ArrayList<Integer>(tabs.keySet())) destroy(id);
            ((ViewGroup) ui.getParent()).removeView(ui);
            ui.destroy();
        }
        super.onDestroy();
    }
}
