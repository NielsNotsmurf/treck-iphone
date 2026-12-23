package nl.nielsscholtes.treck;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 3 dec: de web-app geeft na elke update van Vandaag een klein pakket (datum, gegeten kcal, dagdoel, taal) voor de widget.
@CapacitorPlugin(name = "TreckWidget")
public class TreckWidgetPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        getContext().getSharedPreferences(TreckWidget.PREFS, 0).edit().putString("w", call.getString("data", "")).apply();
        TreckWidget.updateAll(getContext());
        call.resolve();
    }
}
