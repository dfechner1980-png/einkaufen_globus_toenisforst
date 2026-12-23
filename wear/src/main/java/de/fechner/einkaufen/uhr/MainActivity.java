package de.fechner.einkaufen.uhr;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.gms.wearable.DataClient;
import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.DataMapItem;
import com.google.android.gms.wearable.PutDataMapRequest;
import com.google.android.gms.wearable.Wearable;

import de.fechner.einkaufen.update.Aktualisierung;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Zeigt ein Regal nach dem anderen. Antippen hakt ab, langes Drücken verschiebt auf später, die Krone blättert. */
public class MainActivity extends Activity implements DataClient.OnDataChangedListener {
    private static final int GRUEN = 0xFF5DCAA5, BLAU = 0xFF85B7EB, HELL = 0xFFFFFFFF, GRAU = 0xFFC4C4C4, KARTE = 0xFF2C2C2C, KARTE_FERTIG = 0xFF04342C;
    private final Einkauf e = new Einkauf();
    private Ablage ablage;
    private Ring ring;
    private ScrollView rolle;
    private LinearLayout inhalt;
    private boolean gesperrt;
    private String gezeigt = "";
    /** Artikel, bei dem nach langem Drücken die Auswahl „Später / Gibt's nicht“ steht. */
    private String auswahl;
    // Selbst-Update: Adresse der Web-App kommt mit der Liste vom Handy.
    private final ExecutorService netz = Executors.newSingleThreadExecutor();
    private volatile Aktualisierung.Neu neu;
    private volatile boolean laedt;
    private long geprueft;

    @Override protected void onCreate(Bundle s) {
        super.onCreate(s);
        ablage = new Ablage(this);
        ablage.lade(e);
        FrameLayout wurzel = new FrameLayout(this);
        wurzel.setBackgroundColor(0xFF000000);
        rolle = new ScrollView(this);
        rolle.setFillViewport(true);
        rolle.setVerticalScrollBarEnabled(false);
        // Nur mit Fokus kommen die Drehungen der Krone an.
        rolle.setFocusable(true);
        rolle.setFocusableInTouchMode(true);
        inhalt = new LinearLayout(this);
        inhalt.setOrientation(LinearLayout.VERTICAL);
        inhalt.setGravity(Gravity.CENTER);
        int rand = Math.round(getResources().getDisplayMetrics().widthPixels * 0.09f);
        inhalt.setPadding(rand, dp(20), rand, dp(40));
        rolle.addView(inhalt, new FrameLayout.LayoutParams(-1, -2));
        ring = new Ring(this);
        wurzel.addView(rolle, new FrameLayout.LayoutParams(-1, -1));
        wurzel.addView(ring, new FrameLayout.LayoutParams(-1, -1));
        setContentView(wurzel);
        zeichne();
    }

    @Override protected void onResume() {
        super.onResume();
        rolle.requestFocus();
        Wearable.getDataClient(this).addListener(this);
        Wearable.getDataClient(this).getDataItems().addOnSuccessListener(this, l -> {
            try {
                // Nach einem Handywechsel kann noch eine alte Liste herumliegen: die neueste zählt.
                String beste = null;
                long zeit = -1;
                for (DataItem i : l) if ("/liste".equals(i.getUri().getPath())) {
                    com.google.android.gms.wearable.DataMap m = DataMapItem.fromDataItem(i).getDataMap();
                    if (m.getLong("zeit") > zeit) { zeit = m.getLong("zeit"); beste = m.getString("json"); }
                }
                if (beste != null) empfange(beste);
            } finally { l.release(); }
        });
        if (!e.offen.isEmpty()) sende();
        String f = Aktualisierung.letzterFehler(this);
        if (!f.isEmpty()) { Aktualisierung.merkeFehler(this, ""); Toast.makeText(this, f, Toast.LENGTH_LONG).show(); }
        suchUpdate();
        if (Build.VERSION.SDK_INT >= 33 && !e.nochOffen().isEmpty()
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && ablage.einmal("gefragt"))
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
    }

    @Override protected void onPause() {
        Wearable.getDataClient(this).removeListener(this);
        super.onPause();
    }

    @Override public void onDataChanged(DataEventBuffer b) {
        for (DataEvent v : b) if (v.getType() == DataEvent.TYPE_CHANGED && "/liste".equals(v.getDataItem().getUri().getPath()))
            empfange(DataMapItem.fromDataItem(v.getDataItem()).getDataMap().getString("json"));
    }

    private String planer() { return getSharedPreferences("update", MODE_PRIVATE).getString("planer", ""); }

    /** Höchstens alle 15 Minuten, nur wenn das Handy eine Adresse genannt hat. */
    private void suchUpdate() {
        String a = planer();
        if (a.isEmpty() || System.currentTimeMillis() - geprueft < 15 * 60_000L) return;
        geprueft = System.currentTimeMillis();
        netz.execute(() -> {
            try { neu = Aktualisierung.pruefe(this, a, true); } catch (Exception ignored) { return; }
            runOnUiThread(this::zeichne);
        });
    }

    private void aktualisiere() {
        Aktualisierung.Neu n = neu;
        if (n == null || laedt) return;
        if (!Aktualisierung.erlaubt(this)) {
            if (!Aktualisierung.erlaubnisFragen(this)) Toast.makeText(this, "Die Uhr erlaubt das nicht. Bitte weiter per adb.", Toast.LENGTH_LONG).show();
            return;
        }
        laedt = true;
        zeichne();
        String a = planer();
        netz.execute(() -> {
            String fehler = null;
            try { Aktualisierung.installiere(this, a, n); }
            catch (SecurityException x) { fehler = "Falscher Schlüssel, nichts installiert"; }
            catch (Exception x) { fehler = "Update hat nicht geklappt"; }
            String t = fehler;
            runOnUiThread(() -> { laedt = false; if (t != null) Toast.makeText(this, t, Toast.LENGTH_LONG).show(); zeichne(); });
        });
    }

    private void empfange(String json) {
        if (json != null) try {
            String a = Aktualisierung.basis(new org.json.JSONObject(json).optString("planer"));
            String alt = planer();
            if (!(a == null ? "" : a).equals(alt)) { getSharedPreferences("update", MODE_PRIVATE).edit().putString("planer", a == null ? "" : a).apply(); geprueft = 0; suchUpdate(); }
        } catch (org.json.JSONException ignored) { }
        if (json != null && ablage.uebernimm(e, json)) zeichne();
    }

    /** Legt die unbestätigten Haken bereit. Ohne Verbindung überträgt das System sie, sobald das Handy wieder da ist. */
    private void sende() {
        PutDataMapRequest r = PutDataMapRequest.create("/haken");
        r.getDataMap().putString("json", Ablage.haken(e));
        Wearable.getDataClient(this).putDataItem(r.asPutDataRequest().setUrgent());
    }

    private void tippe(Einkauf.Artikel a) {
        if (gesperrt) return;
        e.setze(a, !e.fertig(a), System.currentTimeMillis());
        nachAenderung(true);
    }

    private void nachAenderung(boolean warten) {
        ablage.sichere(e);
        sende();
        List<Einkauf.Regal> l = e.nochOffen();
        String jetzt = l.isEmpty() ? "" : schluessel(l.get(0));
        boolean wechsel = !jetzt.equals(gezeigt);
        vibriere(l.isEmpty() ? VibrationEffect.createWaveform(new long[]{0, 60, 90, 60, 90, 220}, -1)
                : wechsel && warten ? VibrationEffect.createWaveform(new long[]{0, 50, 90, 50}, -1)
                : VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
        if (l.isEmpty()) Laufend.weg(this); else Laufend.zeige(this, l.get(0).name);
        if (wechsel && warten) {
            // Den letzten Haken kurz stehen lassen, dann zum nächsten Regal.
            zeichneRegal(gezeigt);
            gesperrt = true;
            rolle.postDelayed(() -> { gesperrt = false; zeichne(); }, 500);
        } else zeichne();
    }

    private void vibriere(VibrationEffect v) { getSystemService(Vibrator.class).vibrate(v); }

    private static String schluessel(Einkauf.Regal r) { return r.name + "|" + r.artikel.get(0).uid; }

    private void zeichne() {
        if (gesperrt) return;
        e.vergiss(System.currentTimeMillis());
        List<Einkauf.Regal> l = e.nochOffen();
        String neu = l.isEmpty() ? "" : schluessel(l.get(0));
        boolean wechsel = !neu.equals(gezeigt);
        gezeigt = neu;
        zeichneRegal(neu);
        if (wechsel) rolle.scrollTo(0, 0);
    }

    private void zeichneRegal(String welches) {
        inhalt.removeAllViews();
        int gesamt = e.gesamt();
        Einkauf.Regal r = null;
        for (Einkauf.Regal x : e.ordnung()) if (schluessel(x).equals(welches)) r = x;
        ring.zeige(gesamt == 0 ? 0 : e.erledigt() / (float) gesamt, r != null && r.kalt ? BLAU : GRUEN);
        if (r == null) {
            List<Einkauf.Artikel> f = e.fehlende();
            text(!ablage.hatListe() ? "Noch keine Liste" : gesamt == 0 ? "Die Liste ist leer" : f.isEmpty() ? "Alles im Wagen" : "Einkauf erledigt", 20, HELL, true, 0);
            text(!ablage.hatListe() || gesamt == 0 ? "Öffne „Einkaufen“ auf dem Handy, dann erscheint sie hier." : "Ab zur Kasse", 14, GRAU, false, 4);
            if (!f.isEmpty()) {
                text("Nicht bekommen, bleibt auf der Liste", 13, GRAU, true, 12);
                for (Einkauf.Artikel a : f) zeile(a, false);
            }
            if (e.kannZurueck()) zurueck();
            // Nur außerhalb des Einkaufs anbieten, die Installation beendet die App.
            if (neu != null) updateKnopf(neu);
            return;
        }
        if (r.kalt) text("Kühlrunde", 12, GRAU, false, 0);
        schmal(text(r.name, 15, r.kalt ? BLAU : GRUEN, true, 0));
        if (!r.info.isEmpty()) schmal(text(r.info, 13, GRAU, false, 1));
        for (Einkauf.Artikel a : r.artikel) zeile(a, r.artikel.size() == 1);
        if (!ablage.war("verschoben")) text("Lange drücken: später oder ausverkauft", 12, GRAU, false, 6);
        if (e.kannZurueck()) zurueck();
        List<Einkauf.Regal> l = e.nochOffen();
        boolean kopf = false;
        for (Einkauf.Regal x : l) {
            if (schluessel(x).equals(welches)) continue;
            if (!kopf) { kopf = true; text("Danach", 13, GRAU, true, 14); }
            StringBuilder b = new StringBuilder();
            for (Einkauf.Artikel a : x.artikel) if (!e.fertig(a)) b.append(b.length() > 0 ? ", " : "").append(a.name);
            text(x.name, 14, x.kalt ? BLAU : GRUEN, false, 8);
            text(b.toString(), 14, HELL, false, 0);
        }
    }

    private TextView text(String t, int sp, int farbe, boolean fett, int oben) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(sp);
        v.setTextColor(farbe);
        v.setGravity(Gravity.CENTER);
        if (fett) v.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(oben);
        inhalt.addView(v, p);
        return v;
    }

    /** Oben ist das runde Display schmaler. */
    private void schmal(TextView v) { v.setPadding(dp(16), 0, dp(16), 0); }

    /** Krone: greift, wenn die Liste die Drehung nicht selbst verarbeitet hat. */
    @Override public boolean onGenericMotionEvent(MotionEvent v) {
        if (v.getAction() != MotionEvent.ACTION_SCROLL || !v.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) return super.onGenericMotionEvent(v);
        rolle.scrollBy(0, Math.round(-v.getAxisValue(MotionEvent.AXIS_SCROLL) * ViewConfiguration.get(this).getScaledVerticalScrollFactor()));
        return true;
    }

    private void zeile(Einkauf.Artikel a, boolean gross) {
        if (a.uid.equals(auswahl)) { wahl(a); return; }
        boolean fehlt = e.fehlt(a);
        if (fehlt) {
            // Fehlende Artikel: antippen holt sie zurück in den Einkauf.
            TextView v = text(a.name + "  ↺", 15, GRAU, false, 4);
            v.setPaintFlags(v.getPaintFlags() | android.graphics.Paint.STRIKE_THRU_TEXT_FLAG);
            v.setPadding(dp(12), dp(10), dp(12), dp(10));
            v.setContentDescription(a.name + ", nicht bekommen. Antippen holt ihn zurück.");
            v.setOnClickListener(x -> { e.fehlt(a, false, System.currentTimeMillis()); nachAenderung(false); });
            return;
        }
        boolean fertig = e.fertig(a);
        LinearLayout z = new LinearLayout(this);
        z.setGravity(Gravity.CENTER_VERTICAL);
        z.setPadding(dp(16), dp(6), dp(12), dp(6));
        z.setMinimumHeight(dp(gross ? 84 : 52));
        GradientDrawable g = new GradientDrawable();
        g.setColor(fertig ? KARTE_FERTIG : KARTE);
        g.setCornerRadius(dp(26));
        z.setBackground(new RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), g, null));
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        TextView n = new TextView(this);
        n.setText(a.name);
        n.setTextSize(gross ? 20 : 16);
        n.setTextColor(fertig ? GRUEN : HELL);
        n.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        if (fertig) n.setPaintFlags(n.getPaintFlags() | android.graphics.Paint.STRIKE_THRU_TEXT_FLAG);
        t.addView(n);
        if (!a.ort.isEmpty()) {
            TextView o = new TextView(this);
            o.setText(a.ort);
            o.setTextSize(13);
            o.setTextColor(fertig ? GRUEN : GRAU);
            t.addView(o);
        }
        z.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
        ImageView i = new ImageView(this);
        i.setImageResource(fertig ? R.drawable.ic_fertig : R.drawable.ic_offen);
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(dp(24), dp(24));
        ip.leftMargin = dp(8);
        z.addView(i, ip);
        z.setContentDescription(a.name + (a.ort.isEmpty() ? "" : ", " + a.ort) + (fertig ? ", im Wagen" : ", noch offen"));
        z.setOnClickListener(v -> tippe(a));
        z.setOnLongClickListener(v -> {
            if (gesperrt || e.fertig(a)) return false;
            auswahl = a.uid;
            vibriere(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
            zeichneRegal(gezeigt);
            return true;
        });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(6);
        inhalt.addView(z, p);
    }

    /** Zwei Knöpfe an Stelle der Zeile: später holen oder gibt es heute nicht. */
    private void wahl(Einkauf.Artikel a) {
        LinearLayout z = new LinearLayout(this);
        z.setGravity(Gravity.CENTER);
        String[][] k = {{"Später", "0"}, {"Gibt's nicht", "1"}, {"✕", "2"}};
        for (String[] b : k) {
            TextView v = new TextView(this);
            v.setText(b[0]);
            v.setTextSize(14);
            v.setGravity(Gravity.CENTER);
            v.setTextColor(b[1].equals("1") ? 0xFF000000 : HELL);
            v.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
            GradientDrawable g = new GradientDrawable();
            g.setColor(b[1].equals("1") ? 0xFFF0997B : KARTE);
            g.setCornerRadius(dp(22));
            v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), g, null));
            v.setMinimumHeight(dp(48));
            v.setContentDescription(b[1].equals("2") ? "Abbrechen" : a.name + ": " + b[0]);
            v.setOnClickListener(x -> {
                auswahl = null;
                long jetzt = System.currentTimeMillis();
                if (b[1].equals("0")) {
                    if (!e.verschiebe(a)) { Toast.makeText(this, "Das ist der letzte Artikel", Toast.LENGTH_SHORT).show(); zeichneRegal(gezeigt); return; }
                    Toast.makeText(this, "Kommt später", Toast.LENGTH_SHORT).show();
                } else if (b[1].equals("1")) {
                    e.fehlt(a, true, jetzt);
                    Toast.makeText(this, "Bleibt auf der Liste", Toast.LENGTH_SHORT).show();
                } else { zeichneRegal(gezeigt); return; }
                ablage.einmal("verschoben");
                nachAenderung(true);
            });
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(b[1].equals("2") ? dp(48) : 0, -2, b[1].equals("2") ? 0 : 1);
            p.leftMargin = dp(3); p.rightMargin = dp(3);
            z.addView(v, p);
        }
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(6);
        inhalt.addView(z, p);
    }

    private void zurueck() {
        ImageView b = new ImageView(this);
        b.setImageResource(R.drawable.ic_zurueck);
        b.setScaleType(ImageView.ScaleType.CENTER);
        GradientDrawable g = new GradientDrawable();
        g.setColor(KARTE);
        g.setShape(GradientDrawable.OVAL);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), g, null));
        b.setContentDescription("Letzten Haken zurücknehmen");
        b.setOnClickListener(v -> { if (!gesperrt) { e.zurueck(System.currentTimeMillis()); nachAenderung(false); } });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(48), dp(48));
        p.topMargin = dp(8);
        p.gravity = Gravity.CENTER_HORIZONTAL;
        inhalt.addView(b, p);
    }

    private void updateKnopf(Aktualisierung.Neu n) {
        TextView b = text(laedt ? "Lädt …" : "Update " + n.name, 15, 0xFF000000, true, 14);
        GradientDrawable g = new GradientDrawable();
        g.setColor(GRUEN);
        g.setCornerRadius(dp(24));
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), g, null));
        b.setPadding(dp(12), dp(12), dp(12), dp(12));
        b.setContentDescription("Update auf Version " + n.name + " installieren");
        b.setOnClickListener(v -> aktualisiere());
    }

    @Override protected void onDestroy() { netz.shutdown(); super.onDestroy(); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
