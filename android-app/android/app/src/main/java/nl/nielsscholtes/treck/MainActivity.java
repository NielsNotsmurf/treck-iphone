package nl.nielsscholtes.treck;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TreckWidgetPlugin.class); // 3 dec: widget op het beginscherm
        registerPlugin(TreckFoodPlugin.class); // 24 dec: voeding naar Health Connect
        super.onCreate(savedInstanceState);
    }
}
