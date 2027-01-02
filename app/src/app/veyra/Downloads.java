package app.veyra;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.URLUtil;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Everything behind Veyra's downloads screen. Android's DownloadManager does the transfers. */
final class Downloads {
    interface Listener {
        void send(JSONObject message);
    }

    private static final String APK = "application/vnd.android.package-archive";
    private final Activity activity;
    private final Listener listener;
    private final DownloadManager manager;
    private final SharedPreferences checks;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Set<Long> watching = new HashSet<Long>();
    private boolean closed;

    Downloads(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        manager = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
        checks = activity.getSharedPreferences("scans", Context.MODE_PRIVATE);
    }

    void close() {
        closed = true;
        main.removeCallbacksAndMessages(null);
        worker.shutdown();
    }

    // ---------------- starting ----------------

    static String fileName(String url, String disposition, String mime) {
        String name = null;
        if (disposition != null) {
            Matcher m = Pattern.compile("filename\\s*=\\s*\"?([^\";]+)", Pattern.CASE_INSENSITIVE).matcher(disposition);
            if (m.find()) name = m.group(1).trim();
        }
        if (name == null) name = Uri.parse(url).getLastPathSegment();
        // URLUtil renames "app.apk" to "app.bin" for generic types, so trust a real extension first.
        if (name == null || name.lastIndexOf('.') <= 0) name = URLUtil.guessFileName(url, disposition, mime);
        if (APK.equals(mime) && !name.toLowerCase().endsWith(".apk")) name += ".apk";
        name = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        while (name.startsWith(".")) name = name.substring(1);
        if (name.length() > 120) name = name.substring(name.length() - 120);
        return name.length() == 0 ? "download" : name;
    }

    void start(String url, String agent, String name, String mime) {
        try {
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) r.addRequestHeader("Cookie", cookie);
            if (agent != null) r.addRequestHeader("User-Agent", agent);
            r.setMimeType(typeOf(name, mime));
            r.setTitle(name);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            watching.add(manager.enqueue(r));
            toast("Downloading " + name);
            main.removeCallbacks(poll);
            main.postDelayed(poll, 1500);
        } catch (Exception e) {
            toast("Couldn't start the download");
        }
    }

    /** Checks each new download as soon as it finishes. */
    private final Runnable poll = new Runnable() {
        public void run() {
            for (final Long id : new HashSet<Long>(watching)) {
                final Item item = find(id);
                if (item == null || item.status == DownloadManager.STATUS_FAILED) watching.remove(id);
                else if (item.status == DownloadManager.STATUS_SUCCESSFUL) {
                    watching.remove(id);
                    check(item, false, new Runnable() {
                        public void run() {
                            JSONObject c = cached(item.id);
                            if (c != null && c.optInt("level") == Scanner.DANGER) toast("Warning: " + item.name + " looks dangerous. See Downloads.");
                        }
                    });
                }
            }
            if (!watching.isEmpty() && !closed) main.postDelayed(this, 1500);
        }
    };

    /** The name of an earlier finished download of the same link or file name, or null. */
    String duplicate(String url, String name) {
        Cursor c = manager.query(new DownloadManager.Query().setFilterByStatus(DownloadManager.STATUS_SUCCESSFUL));
        try {
            while (c != null && c.moveToNext()) {
                Item i = read(c);
                if (i.url.equals(url) || i.name.equals(name)) return i.name;
            }
            return null;
        } finally {
            if (c != null) c.close();
        }
    }

    // ---------------- listing ----------------

    private static final class Item {
        long id, size, done, time;
        int status, reason;
        String name, url, mime;
    }

    private static String text(Cursor c, String column) {
        String s = c.getString(c.getColumnIndex(column));
        return s == null ? "" : s;
    }

    private static long number(Cursor c, String column) {
        return c.getLong(c.getColumnIndex(column));
    }

    private Item read(Cursor c) {
        Item i = new Item();
        i.id = number(c, DownloadManager.COLUMN_ID);
        i.url = text(c, DownloadManager.COLUMN_URI);
        String local = text(c, DownloadManager.COLUMN_LOCAL_URI);
        String saved = local.length() == 0 ? null : Uri.parse(local).getLastPathSegment();
        i.name = saved != null ? saved : text(c, DownloadManager.COLUMN_TITLE);
        i.mime = typeOf(i.name, text(c, DownloadManager.COLUMN_MEDIA_TYPE));
        i.status = (int) number(c, DownloadManager.COLUMN_STATUS);
        i.reason = (int) number(c, DownloadManager.COLUMN_REASON);
        i.size = number(c, DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
        i.done = number(c, DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
        i.time = number(c, DownloadManager.COLUMN_LAST_MODIFIED_TIMESTAMP);
        return i;
    }

    private Item find(long id) {
        Cursor c = manager.query(new DownloadManager.Query().setFilterById(id));
        if (c == null) return null;
        try {
            return c.moveToFirst() ? read(c) : null;
        } finally {
            c.close();
        }
    }

    void list() {
        JSONArray all = new JSONArray();
        Cursor c = manager.query(new DownloadManager.Query());
        try {
            while (c != null && c.moveToNext()) {
                Item i = read(c);
                JSONObject o = new JSONObject();
                o.put("id", i.id).put("name", i.name).put("url", i.url).put("mime", i.mime)
                        .put("size", i.size).put("done", i.done).put("time", i.time)
                        .put("status", i.status == DownloadManager.STATUS_SUCCESSFUL ? "done"
                                : i.status == DownloadManager.STATUS_FAILED ? "failed"
                                : i.status == DownloadManager.STATUS_PAUSED ? "paused" : "running")
                        .put("check", cached(i.id));
                all.put(o);
            }
            listener.send(new JSONObject().put("type", "downloads").put("list", all));
        } catch (JSONException ignored) {
        } finally {
            if (c != null) c.close();
        }
    }

    // ---------------- safety check ----------------

    private JSONObject cached(long id) {
        try {
            String s = checks.getString(String.valueOf(id), null);
            return s == null ? null : new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    private void check(final Item item, boolean again, final Runnable then) {
        if (!again && cached(item.id) != null) {
            if (then != null) then.run();
            return;
        }
        if (worker.isShutdown()) return;
        worker.execute(new Runnable() {
            public void run() {
                Scanner.Report report;
                ParcelFileDescriptor file = null;
                FileInputStream in = null;
                try {
                    file = manager.openDownloadedFile(item.id);
                    in = new FileInputStream(file.getFileDescriptor());
                    report = Scanner.scan(in.getChannel(), item.name, item.url);
                    if (Scanner.extension(item.name).equals("apk") && report.level != Scanner.DANGER) inspectApp(item, report);
                } catch (Throwable e) { // includes running out of memory on a hostile file
                    report = new Scanner.Report();
                    report.level = Scanner.CAUTION;
                    report.findings.add("Veyra couldn't check this file.");
                } finally {
                    try {
                        if (in != null) in.close();
                        if (file != null) file.close();
                    } catch (Exception ignored) {
                    }
                }
                try {
                    checks.edit().putString(String.valueOf(item.id), new JSONObject().put("level", report.level)
                            .put("findings", new JSONArray(report.findings)).put("sha256", report.sha256).toString()).apply();
                } catch (JSONException ignored) {
                }
                main.post(new Runnable() {
                    public void run() {
                        if (closed) return;
                        list();
                        if (then != null) then.run();
                    }
                });
            }
        });
    }

    /** Reads the app's name and the powerful abilities it asks for. */
    private void inspectApp(Item item, Scanner.Report report) throws Exception {
        if (item.size > 500L << 20) return;
        File copy = new File(activity.getCacheDir(), "check.apk");
        InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(manager.openDownloadedFile(item.id));
        OutputStream out = new FileOutputStream(copy);
        try {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } finally {
            in.close();
            out.close();
        }
        PackageInfo info = activity.getPackageManager().getPackageArchiveInfo(copy.getPath(),
                PackageManager.GET_PERMISSIONS | PackageManager.GET_SERVICES | PackageManager.GET_RECEIVERS);
        copy.delete();
        if (info == null) {
            report.level = Math.max(report.level, Scanner.CAUTION);
            report.findings.add("Android can't read this app, so it may be broken or made for another phone.");
            return;
        }
        Set<String> can = new java.util.LinkedHashSet<String>();
        if (info.requestedPermissions != null) for (String p : info.requestedPermissions) {
            if (p.endsWith("_SMS")) can.add("read or send SMS messages");
            else if (p.endsWith("SYSTEM_ALERT_WINDOW")) can.add("draw over other apps");
            else if (p.endsWith("REQUEST_INSTALL_PACKAGES")) can.add("install other apps");
            else if (p.endsWith("READ_CONTACTS")) can.add("read your contacts");
            else if (p.endsWith("RECORD_AUDIO")) can.add("record audio");
        }
        if (info.services != null) for (ServiceInfo s : info.services) {
            if ("android.permission.BIND_ACCESSIBILITY_SERVICE".equals(s.permission)) can.add("control your screen (accessibility)");
            if ("android.permission.BIND_NOTIFICATION_LISTENER_SERVICE".equals(s.permission)) can.add("read your notifications");
        }
        if (info.receivers != null) for (ActivityInfo r : info.receivers)
            if ("android.permission.BIND_DEVICE_ADMIN".equals(r.permission)) can.add("become a device administrator");
        report.findings.add("App ID: " + info.packageName);
        if (!can.isEmpty()) {
            report.level = Math.max(report.level, Scanner.CAUTION);
            report.findings.add("This app can ask to " + android.text.TextUtils.join(", ", can) + ". Install only if you trust it.");
        }
    }

    // ---------------- actions ----------------

    void scan(long id) {
        Item item = find(id);
        if (item != null && item.status == DownloadManager.STATUS_SUCCESSFUL) check(item, true, null);
    }

    /** Opens or installs, always after a check. */
    void open(long id) {
        final Item item = find(id);
        if (item == null || item.status != DownloadManager.STATUS_SUCCESSFUL) {
            toast("This file isn't ready");
            return;
        }
        check(item, false, new Runnable() {
            public void run() {
                JSONObject c = cached(item.id);
                if (c == null || c.optInt("level") != Scanner.DANGER) {
                    launch(item);
                    return;
                }
                JSONArray f = c.optJSONArray("findings");
                StringBuilder why = new StringBuilder();
                for (int i = 0; f != null && i < f.length(); i++) why.append("• ").append(f.optString(i)).append('\n');
                new AlertDialog.Builder(activity).setTitle("This file looks dangerous").setMessage(why.toString())
                        .setPositiveButton("Delete it", new DialogInterface.OnClickListener() {
                            public void onClick(DialogInterface d, int w) {
                                remove(item.id);
                            }
                        }).setNegativeButton("Open anyway", new DialogInterface.OnClickListener() {
                            public void onClick(DialogInterface d, int w) {
                                launch(item);
                            }
                        }).setNeutralButton("Cancel", null).show();
            }
        });
    }

    private void launch(Item item) {
        Uri uri = manager.getUriForDownloadedFile(item.id);
        if (uri == null) {
            toast("The file was moved or deleted");
            return;
        }
        String ext = Scanner.extension(item.name);
        if (ext.equals("apks") || ext.equals("xapk")) {
            toast("Split app bundles need a bundle installer app");
            return;
        }
        try {
            if (APK.equals(item.mime) && !mayInstall()) {
                toast("Allow Veyra to install apps, then tap Install again");
                activity.startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES",
                        Uri.parse("package:" + activity.getPackageName())));
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, item.mime)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(i);
        } catch (Exception e) {
            toast("No app on this phone can open this file");
        }
    }

    private boolean mayInstall() {
        try { // API 26, newer than the jar we compile against
            return (Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(activity.getPackageManager());
        } catch (Exception e) {
            return true;
        }
    }

    void share(long id) {
        Item item = find(id);
        Uri uri = manager.getUriForDownloadedFile(id);
        if (item == null || uri == null) {
            toast("The file isn't available");
            return;
        }
        Intent i = new Intent(Intent.ACTION_SEND).setType(item.mime).putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri(item.name, uri));
        activity.startActivity(Intent.createChooser(i, "Share"));
    }

    void confirmRemove(final long id) {
        new AlertDialog.Builder(activity).setMessage("Delete this file from your phone?")
                .setPositiveButton("Delete", new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        remove(id);
                    }
                }).setNegativeButton("Cancel", null).show();
    }

    private void remove(long id) {
        manager.remove(id);
        watching.remove(id);
        checks.edit().remove(String.valueOf(id)).apply();
        list();
    }

    /** Small preview for pictures and videos. */
    void thumbnail(final long id) {
        final Item item = find(id);
        if (item == null || item.status != DownloadManager.STATUS_SUCCESSFUL || worker.isShutdown()) return;
        worker.execute(new Runnable() {
            public void run() {
                try {
                    Bitmap picture = null;
                    ParcelFileDescriptor f = manager.openDownloadedFile(id);
                    try {
                        if (item.mime.startsWith("image/")) {
                            BitmapFactory.Options o = new BitmapFactory.Options();
                            o.inJustDecodeBounds = true;
                            BitmapFactory.decodeFileDescriptor(f.getFileDescriptor(), null, o);
                            o.inSampleSize = Math.max(1, Math.max(o.outWidth, o.outHeight) / 160);
                            o.inJustDecodeBounds = false;
                            picture = BitmapFactory.decodeFileDescriptor(f.getFileDescriptor(), null, o);
                        } else if (item.mime.startsWith("video/")) {
                            MediaMetadataRetriever m = new MediaMetadataRetriever();
                            try {
                                m.setDataSource(f.getFileDescriptor());
                                picture = m.getFrameAtTime();
                            } finally {
                                m.release();
                            }
                        }
                    } finally {
                        f.close();
                    }
                    if (picture == null) return;
                    int longest = Math.max(picture.getWidth(), picture.getHeight());
                    if (longest > 160) picture = Bitmap.createScaledBitmap(picture,
                            Math.max(1, picture.getWidth() * 160 / longest), Math.max(1, picture.getHeight() * 160 / longest), true);
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    picture.compress(Bitmap.CompressFormat.JPEG, 70, out);
                    final String data = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                    main.post(new Runnable() {
                        public void run() {
                            try {
                                if (!closed) listener.send(new JSONObject().put("type", "dlThumb").put("id", id).put("data", data));
                            } catch (JSONException ignored) {
                            }
                        }
                    });
                } catch (Throwable ignored) { // no preview is fine
                }
            }
        });
    }

    private static String typeOf(String name, String fallback) {
        String ext = Scanner.extension(name);
        if (ext.equals("apk")) return APK;
        String known = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        if (known != null) return known;
        return fallback == null || fallback.length() == 0 ? "application/octet-stream" : fallback;
    }

    private void toast(String text) {
        Toast.makeText(activity, text, Toast.LENGTH_SHORT).show();
    }
}
