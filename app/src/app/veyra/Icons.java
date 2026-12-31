package app.veyra;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Website icons for the home shortcuts, taken from each site itself (no third-party icon service). */
final class Icons {
    private final SharedPreferences saved;
    private final Downloads.Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newFixedThreadPool(3);
    private boolean closed;

    Icons(Context context, Downloads.Listener listener) {
        saved = context.getSharedPreferences("icons", Context.MODE_PRIVATE);
        this.listener = listener;
    }

    void close() {
        closed = true;
        worker.shutdown();
    }

    void clear() {
        saved.edit().clear().apply();
    }

    private static String key(String host) {
        return host.startsWith("www.") ? host.substring(4) : host;
    }

    /** Sends the stored icon for a shortcut, fetching it first when there is none. */
    void request(final String page) {
        final Uri uri = Uri.parse(page);
        final String scheme = uri.getScheme(), authority = uri.getEncodedAuthority();
        if (uri.getHost() == null || !("https".equals(scheme) || "http".equals(scheme)) || worker.isShutdown()) return;
        final String host = key(uri.getHost());
        String stored = saved.getString(host, null);
        if (stored != null) {
            send(host, stored);
            return;
        }
        worker.execute(new Runnable() {
            public void run() {
                String[] paths = {"/apple-touch-icon.png", "/favicon.ico"};
                for (String path : paths) {
                    final Bitmap icon = fetch(scheme + "://" + authority + path);
                    if (icon == null) continue;
                    main.post(new Runnable() {
                        public void run() {
                            keep(host, icon);
                        }
                    });
                    return;
                }
            }
        });
    }

    /** Stores an icon, unless a sharper one is already there. */
    void keep(String rawHost, Bitmap icon) {
        if (closed || rawHost == null || icon == null) return;
        String host = key(rawHost);
        if (icon.getWidth() < saved.getInt(host + "#size", 0)) return;
        int size = Math.min(96, Math.max(icon.getWidth(), 1));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Bitmap.createScaledBitmap(icon, size, size, true).compress(Bitmap.CompressFormat.PNG, 100, out);
        String data = "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        saved.edit().putString(host, data).putInt(host + "#size", icon.getWidth()).apply();
        send(host, data);
    }

    private void send(String host, String data) {
        try {
            listener.send(new JSONObject().put("type", "icon").put("host", host).put("data", data));
        } catch (JSONException ignored) {
        }
    }

    private static Bitmap fetch(String address) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(address).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(5000);
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > 512 * 1024) return null;
            }
            in.close();
            byte[] bytes = out.toByteArray();
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
            if (o.outWidth <= 0 || o.outWidth > 1024 || o.outHeight > 1024) return null;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Exception e) {
            return null; // the shortcut keeps its letter
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
