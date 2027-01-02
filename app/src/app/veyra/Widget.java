package app.veyra;

import android.app.DownloadManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.widget.RemoteViews;

/** Home screen widget: search, new tab and downloads. */
public class Widget extends AppWidgetProvider {
    private static PendingIntent open(Context c, int code, String action) {
        Intent i = new Intent(c, MainActivity.class).putExtra("widget", action)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.setAction("app.veyra." + action);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        int count = 0;
        Cursor q = ((DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE)).query(new DownloadManager.Query());
        if (q != null) {
            count = q.getCount();
            q.close();
        }
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            v.setOnClickPendingIntent(R.id.search, open(c, 1, "l"));
            v.setOnClickPendingIntent(R.id.newtab, open(c, 2, "t"));
            v.setOnClickPendingIntent(R.id.downloads, open(c, 3, "j"));
            v.setTextViewText(R.id.downloads, "Downloads " + count);
            manager.updateAppWidget(id, v);
        }
    }
}
