package nl.nielsscholtes.treck;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

// 3 dec: TRECK-widget: wat je vandaag nog mag eten (dagdoel − gegeten). Na middernacht (volgende update) weer 0 gegeten.
public class TreckWidget extends AppWidgetProvider {
    static final String PREFS = "treck_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(ctx));
    }

    static void updateAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (int id : m.getAppWidgetIds(new ComponentName(ctx, TreckWidget.class))) m.updateAppWidget(id, views(ctx));
    }

    static RemoteViews views(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.treck_widget);
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        boolean nl = Locale.getDefault().getLanguage().equals("nl");
        try {
            JSONObject p = new JSONObject(ctx.getSharedPreferences(PREFS, 0).getString("w", ""));
            nl = !"en".equals(p.optString("l", nl ? "nl" : "en"));
            int g = p.getInt("g");
            if (g <= 0) throw new Exception("geen doel");
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            int k = today.equals(p.optString("d")) ? p.optInt("k") : 0, over = g - k;
            v.setTextViewText(R.id.w_num, String.valueOf(Math.abs(over)));
            v.setTextViewText(R.id.w_lbl, over >= 0 ? (nl ? "kcal over" : "kcal left") : (nl ? "kcal te veel" : "kcal over"));
            v.setProgressBar(R.id.w_bar, g, Math.min(k, g), false);
            v.setTextViewText(R.id.w_sub, (nl ? "Gegeten " : "Eaten ") + k + " / " + g);
        } catch (Exception e) {
            v.setTextViewText(R.id.w_num, "–");
            v.setTextViewText(R.id.w_lbl, nl ? "Open de app om je dag te zien" : "Open the app to see your day");
            v.setProgressBar(R.id.w_bar, 1, 0, false);
            v.setTextViewText(R.id.w_sub, "");
        }
        return v;
    }
}
