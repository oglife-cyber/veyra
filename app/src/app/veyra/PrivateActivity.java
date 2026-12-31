package app.veyra;

import android.os.Bundle;
import android.os.Process;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import android.webkit.WebView;

/** Private window: own process and own WebView data folder, wiped on open and on close. */
public class PrivateActivity extends MainActivity {
    private static boolean suffixed; // true only once this process has its own data folder


    @Override
    protected void onCreate(Bundle state) {
        if (!suffixed) {
            try {
                WebView.class.getMethod("setDataDirectorySuffix", String.class).invoke(null, "private");
                suffixed = true;
            } catch (Exception e) {
                finish(); // never fall back to sharing the normal profile
                super.onCreate(state);
                return;
            }
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        wipe();
        super.onCreate(state);
    }

    @Override
    boolean isPrivateWindow() {
        return true;
    }

    private void wipe() {
        CookieManager.getInstance().removeAllCookies(null);
        CookieManager.getInstance().flush();
        WebStorage.getInstance().deleteAllData();
    }

    @Override
    protected void onDestroy() {
        boolean closing = isFinishing() && suffixed; // never wipe the normal profile
        if (closing) {
            clearCaches();
            wipe();
        }
        super.onDestroy();
        if (closing) Process.killProcess(Process.myPid());
    }
}
