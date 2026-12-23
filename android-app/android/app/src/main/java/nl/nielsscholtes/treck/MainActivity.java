package nl.nielsscholtes.treck;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TreckWidgetPlugin.class); // 3 dec: widget op het beginscherm
        super.onCreate(savedInstanceState);
    }
}
