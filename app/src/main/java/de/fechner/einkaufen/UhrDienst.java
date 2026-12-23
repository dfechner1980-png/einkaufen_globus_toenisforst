package de.fechner.einkaufen;

import android.content.Context;
import android.content.SharedPreferences;

import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataMapItem;
import com.google.android.gms.wearable.PutDataMapRequest;
import com.google.android.gms.wearable.Wearable;
import com.google.android.gms.wearable.WearableListenerService;

/** Nimmt Haken der Uhr entgegen, auch bei geschlossener App. Verarbeitet werden sie in der Oberflaeche (app.js). */
public class UhrDienst extends WearableListenerService {
    private static String zuletzt;

    private static SharedPreferences ablage(Context c) { return c.getSharedPreferences("uhr", Context.MODE_PRIVATE); }

    static String haken(Context c) { return ablage(c).getString("haken", "[]"); }

    /** Legt die Einkaufsliste fuer die Uhr bereit. Uebertragen wird, sobald sie erreichbar ist. */
    static synchronized void sende(Context c, String json) {
        if (json.equals(zuletzt)) return;
        try {
            PutDataMapRequest r = PutDataMapRequest.create("/liste");
            r.getDataMap().putString("json", json);
            r.getDataMap().putLong("zeit", System.currentTimeMillis());
            Wearable.getDataClient(c.getApplicationContext()).putDataItem(r.asPutDataRequest().setUrgent())
                    .addOnFailureListener(e -> vergiss());
            zuletzt = json;
        } catch (RuntimeException ignored) { } // Liste zu gross oder keine Google-Dienste: Das Handy funktioniert weiter.
    }

    private static synchronized void vergiss() { zuletzt = null; }

    @Override public void onDataChanged(DataEventBuffer b) {
        for (DataEvent v : b) {
            if (v.getType() != DataEvent.TYPE_CHANGED || !"/haken".equals(v.getDataItem().getUri().getPath())) continue;
            String json = DataMapItem.fromDataItem(v.getDataItem()).getDataMap().getString("json");
            if (json == null) continue;
            ablage(this).edit().putString("haken", json).commit();
            MainActivity a = MainActivity.aktiv;
            if (a != null) a.js("window.onWatch && window.onWatch()");
        }
    }
}
