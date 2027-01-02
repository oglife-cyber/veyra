package app.veyra;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Site permissions and data, filter lists, read aloud, translation, password check and backups. */
final class Tools {
    static final int REQ_EXPORT = 11, REQ_IMPORT = 12;
    private static final String[] LISTS = {"https://easylist.to/easylist/easylist.txt", "https://easylist.to/easylist/easyprivacy.txt"};

    private final Activity activity;
    private final Downloads.Listener listener;
    private final boolean isPrivate;
    private final SharedPreferences permissions;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newFixedThreadPool(2);
    private TextToSpeech speech;
    private String exporting;
    private boolean closed;

    Tools(Activity activity, boolean isPrivate, Downloads.Listener listener) {
        this.activity = activity;
        this.isPrivate = isPrivate;
        this.listener = listener;
        permissions = activity.getSharedPreferences("permissions", Context.MODE_PRIVATE);
        worker.execute(new Runnable() {
            public void run() {
                loadFilters();
            }
        });
    }

    void close() {
        closed = true;
        if (speech != null) speech.shutdown();
        worker.shutdown();
    }

    private void send(final String type, final Object... pairs) {
        main.post(new Runnable() {
            public void run() {
                if (closed) return;
                JSONObject o = new JSONObject();
                try {
                    o.put("type", type);
                    for (int i = 0; i < pairs.length; i += 2) o.put((String) pairs[i], pairs[i + 1]);
                } catch (JSONException ignored) {
                }
                listener.send(o);
            }
        });
    }

    private void toast(final String text) {
        main.post(new Runnable() {
            public void run() {
                if (!closed) Toast.makeText(activity, text, Toast.LENGTH_SHORT).show();
            }
        });
    }

    // ---------------- per-site permissions ----------------

    private static String bare(String host) {
        return host == null ? "" : host.startsWith("www.") ? host.substring(4) : host;
    }

    /** "allow", "block" or "" when the site should ask. */
    String permission(String host, String kind) {
        return permissions.getString(bare(host) + "|" + kind, "");
    }

    void setPermission(String host, String kind, String value) {
        if (isPrivate) return;
        String key = bare(host) + "|" + kind;
        if (value.length() == 0) permissions.edit().remove(key).apply();
        else permissions.edit().putString(key, value).apply();
    }

    void listPermissions() {
        JSONObject sites = new JSONObject();
        try {
            for (Map.Entry<String, ?> e : permissions.getAll().entrySet()) {
                String[] key = e.getKey().split("\\|");
                if (key.length != 2) continue;
                if (!sites.has(key[0])) sites.put(key[0], new JSONObject());
                sites.getJSONObject(key[0]).put(key[1], String.valueOf(e.getValue()));
            }
        } catch (JSONException ignored) {
        }
        send("permissions", "sites", sites);
    }

    // ---------------- cookies and storage ----------------

    private static List<String> cookieNames(String url) {
        List<String> names = new ArrayList<String>();
        String all = CookieManager.getInstance().getCookie(url);
        if (all != null) for (String pair : all.split(";")) {
            String name = pair.split("=", 2)[0].trim();
            if (name.length() > 0) names.add(name);
        }
        return names;
    }

    void siteData(String url) {
        send("siteData", "url", url, "cookies", new JSONArray(cookieNames(url)));
    }

    void clearSite(String url) {
        Uri u = Uri.parse(url);
        if (u.getHost() == null) return;
        CookieManager cookies = CookieManager.getInstance();
        for (String name : cookieNames(url)) {
            cookies.setCookie(url, name + "=; Max-Age=0; Path=/");
            // also the domain-wide forms, e.g. Domain=.example.com
            String domain = u.getHost();
            while (domain.indexOf('.') > 0) {
                cookies.setCookie(url, name + "=; Max-Age=0; Path=/; Secure; Domain=." + domain);
                domain = domain.substring(domain.indexOf('.') + 1);
            }
        }
        cookies.flush();
        WebStorage.getInstance().deleteOrigin(u.getScheme() + "://" + u.getEncodedAuthority());
        toast("Cleared data for " + bare(u.getHost()));
        siteData(url);
    }

    // ---------------- filter lists ----------------

    private File filterFile(int i) {
        return new File(activity.getFilesDir(), "filter" + i + ".txt");
    }

    private void loadFilters() {
        FilterList list = new FilterList();
        long updated = 0;
        for (int i = 0; i < LISTS.length; i++) {
            File f = filterFile(i);
            if (!f.exists()) continue;
            try {
                InputStreamReader in = new InputStreamReader(new FileInputStream(f), "UTF-8");
                try {
                    list.add(in);
                } finally {
                    in.close();
                }
                updated = Math.max(updated, f.lastModified());
            } catch (IOException ignored) {
            }
        }
        Blocklist.setExtra(list.size() > 0 ? list : null);
        send("filters", "rules", list.size(), "updated", updated);
    }

    void filterStatus() {
        worker.execute(new Runnable() {
            public void run() {
                loadFilters();
            }
        });
    }

    void updateFilters() {
        worker.execute(new Runnable() {
            public void run() {
                try {
                    for (int i = 0; i < LISTS.length; i++) {
                        byte[] data = get(LISTS[i], 12 << 20);
                        OutputStream out = new FileOutputStream(filterFile(i));
                        try {
                            out.write(data);
                        } finally {
                            out.close();
                        }
                    }
                    toast("Filter lists updated");
                } catch (IOException e) {
                    toast("Couldn't download the filter lists");
                }
                loadFilters();
            }
        });
    }

    void removeFilters() {
        for (int i = 0; i < LISTS.length; i++) filterFile(i).delete();
        filterStatus();
    }

    private static byte[] get(String address, int limit) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
        try {
            c.setConnectTimeout(8000);
            c.setReadTimeout(20000);
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            return readAll(c.getInputStream(), limit);
        } finally {
            c.disconnect();
        }
    }

    private static byte[] readAll(InputStream in, int limit) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > limit) throw new IOException("too large");
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    // ---------------- password check ----------------

    /** Have I Been Pwned range search: only five characters of the password's hash leave the phone. */
    void checkPassword(final String password) {
        worker.execute(new Runnable() {
            public void run() {
                try {
                    StringBuilder hex = new StringBuilder();
                    for (byte b : MessageDigest.getInstance("SHA-1").digest(password.getBytes("UTF-8")))
                        hex.append(String.format(Locale.ROOT, "%02X", b & 0xff));
                    String body = new String(get("https://api.pwnedpasswords.com/range/" + hex.substring(0, 5), 1 << 20), "UTF-8");
                    long seen = 0;
                    for (String line : body.split("\\r?\\n"))
                        if (line.startsWith(hex.substring(5))) seen = Long.parseLong(line.substring(line.indexOf(':') + 1).trim());
                    send("password", "seen", seen);
                } catch (Exception e) {
                    send("password", "seen", -1);
                }
            }
        });
    }

    // ---------------- translate ----------------

    private static String translate(String text, String to) throws Exception {
        byte[] body = get("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl="
                + URLEncoder.encode(to, "UTF-8") + "&q=" + URLEncoder.encode(text, "UTF-8"), 1 << 20);
        JSONArray parts = new JSONArray(new String(body, "UTF-8")).getJSONArray(0);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < parts.length(); i++) out.append(parts.getJSONArray(i).getString(0));
        return out.toString();
    }

    void translate(final int tab, final JSONArray texts, final String to) {
        worker.execute(new Runnable() {
            public void run() {
                JSONArray done = new JSONArray();
                try {
                    int i = 0;
                    while (i < texts.length()) {
                        StringBuilder batch = new StringBuilder();
                        int from = i;
                        while (i < texts.length() && (i == from || batch.length() + texts.getString(i).length() < 700)) {
                            if (i > from) batch.append('\n');
                            batch.append(texts.getString(i++));
                        }
                        String[] lines = translate(batch.toString(), to).split("\n");
                        for (int k = from; k < i; k++) // fall back to one at a time if lines got merged
                            done.put(lines.length == i - from ? lines[k - from] : translate(texts.getString(k), to));
                    }
                    send("translated", "id", tab, "texts", done);
                } catch (Exception e) {
                    send("translated", "id", tab, "texts", JSONObject.NULL);
                }
            }
        });
    }

    // ---------------- read aloud ----------------

    void speak(final JSONArray blocks) {
        stopSpeaking();
        speech = new TextToSpeech(activity, new TextToSpeech.OnInitListener() {
            public void onInit(final int status) {
                main.post(new Runnable() {
                    public void run() {
                        if (status != TextToSpeech.SUCCESS || speech == null) {
                            toast("No text-to-speech engine on this phone");
                            send("speaking", "on", false);
                            return;
                        }
                        for (int i = 0; i < blocks.length(); i++) {
                            String text = blocks.optString(i);
                            for (int at = 0; at < text.length(); at += 3500)
                                speech.speak(text.substring(at, Math.min(text.length(), at + 3500)), TextToSpeech.QUEUE_ADD, null, "v" + i);
                        }
                    }
                });
            }
        });
        send("speaking", "on", true);
    }

    void stopSpeaking() {
        if (speech != null) {
            speech.stop();
            speech.shutdown();
            speech = null;
        }
        send("speaking", "on", false);
    }

    // ---------------- backup ----------------

    void export(String json) {
        exporting = json;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE, "veyra-backup.json");
        try {
            activity.startActivityForResult(i, REQ_EXPORT);
        } catch (Exception e) {
            toast("No file picker on this phone");
        }
    }

    void pickBackup() {
        try {
            activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), REQ_IMPORT);
        } catch (Exception e) {
            toast("No file picker on this phone");
        }
    }

    void onResult(int request, Uri uri) {
        if (uri == null) return;
        try {
            if (request == REQ_EXPORT && exporting != null) {
                OutputStream out = activity.getContentResolver().openOutputStream(uri);
                try {
                    out.write(exporting.getBytes("UTF-8"));
                } finally {
                    out.close();
                }
                toast("Backup saved");
            } else if (request == REQ_IMPORT) {
                send("imported", "text", new String(readAll(activity.getContentResolver().openInputStream(uri), 4 << 20), "UTF-8"));
            }
        } catch (Exception e) {
            toast("Couldn't use that file");
        }
    }
}
