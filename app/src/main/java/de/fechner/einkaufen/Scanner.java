package de.fechner.einkaufen;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.SystemClock;

import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/**
 * Hoert WLAN-Zugangspunkte und feste Bluetooth-Beacons ab, nur solange die App offen ist.
 * Andere Bluetooth-Geraete (Handys, Uhren, Kopfhoerer der Kundschaft) werden verworfen.
 */
@SuppressLint("MissingPermission")
final class Scanner {
    private static final ParcelUuid EDDYSTONE = ParcelUuid.fromString("0000FEAA-0000-1000-8000-00805F9B34FB");
    private static final long WINDOW = 121_000;
    private final MainActivity act;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final WifiManager wifi;
    private final ArrayDeque<Long> scans = new ArrayDeque<>();
    private final Map<String, Integer> wifiNow = new HashMap<>();
    private final Map<String, float[]> ble = new HashMap<>();
    private long wifiStarted, wifiRequested, lastBle;
    private boolean on, burst;
    private BluetoothLeScanner le;

    Scanner(MainActivity a) {
        act = a;
        wifi = (WifiManager) a.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    }

    static String[] permissions() {
        return Build.VERSION.SDK_INT >= 31
                ? new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.BLUETOOTH_SCAN}
                : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
    }

    private boolean has(String p) { return act.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    boolean allowed() { return has(Manifest.permission.ACCESS_FINE_LOCATION); }

    private final BroadcastReceiver rx = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (!on || !allowed()) return;
            if (!i.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false)) return;
            wifiNow.clear();
            long now = SystemClock.elapsedRealtime();
            for (ScanResult r : wifi.getScanResults())
                if (r.BSSID != null && now - r.timestamp / 1000 < 8000) wifiNow.put(r.BSSID, r.level);
            // Fremd ausgeloeste Scans zaehlen ab ihrem geschaetzten Beginn.
            long begun = wifiRequested > 0 ? wifiRequested : now - 4000;
            wifiStarted = System.currentTimeMillis() - (now - begun);
            wifiRequested = 0;
            emit();
        }
    };

    private final ScanCallback bleCb = new ScanCallback() {
        @Override public void onScanResult(int type, android.bluetooth.le.ScanResult r) {
            String id = beaconId(r.getScanRecord());
            if (id == null || r.getRssi() >= 0) return;
            h.post(() -> {
                float[] old = ble.get(id);
                long t = SystemClock.elapsedRealtime();
                boolean fresh = old != null && t - (long) old[1] < 6000;
                ble.put(id, new float[]{fresh ? old[0] * 0.7f + r.getRssi() * 0.3f : r.getRssi(), t});
            });
        }
    };

    /** Nur iBeacon und Eddystone-UID: beide tragen eine feste Kennung. */
    static String beaconId(ScanRecord rec) {
        if (rec == null) return null;
        byte[] a = rec.getManufacturerSpecificData(0x004C);
        if (a != null && a.length >= 22 && a[0] == 0x02 && a[1] == 0x15) return "i" + hex(a, 2, 22);
        byte[] e = rec.getServiceData(EDDYSTONE);
        if (e != null && e.length >= 18 && e[0] == 0x00) return "e" + hex(e, 2, 18);
        return null;
    }

    private static String hex(byte[] b, int from, int to) {
        StringBuilder s = new StringBuilder();
        for (int i = from; i < to; i++) s.append(String.format("%02x", b[i]));
        return s.toString();
    }

    /** burst = beim Kartieren so schnell messen, wie Android es erlaubt; sonst etwa alle 30 Sekunden. */
    void start(boolean fast) {
        burst = fast;
        if (on || !allowed()) { if (!allowed()) emit(); return; }
        on = true;
        IntentFilter f = new IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION);
        if (Build.VERSION.SDK_INT >= 33) act.registerReceiver(rx, f, Context.RECEIVER_NOT_EXPORTED);
        else act.registerReceiver(rx, f);
        startBle();
        h.post(tick);
    }

    void stop() {
        if (!on) return;
        on = false;
        h.removeCallbacks(tick);
        act.unregisterReceiver(rx);
        try { if (le != null) le.stopScan(bleCb); } catch (Exception ignored) { }
        le = null;
        wifiNow.clear();
        ble.clear();
        wifiStarted = wifiRequested = 0;
    }

    private void startBle() {
        if (Build.VERSION.SDK_INT >= 31 && !has(Manifest.permission.BLUETOOTH_SCAN)) return;
        try {
            BluetoothManager m = (BluetoothManager) act.getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter a = m == null ? null : m.getAdapter();
            if (a == null || !a.isEnabled()) return;
            le = a.getBluetoothLeScanner();
            if (le != null) le.startScan(null, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build(), bleCb);
        } catch (Exception e) { le = null; }
    }

    private boolean throttled() { return Build.VERSION.SDK_INT < 30 || wifi.isScanThrottleEnabled(); }

    private final Runnable tick = new Runnable() {
        @SuppressWarnings("deprecation")
        @Override public void run() {
            if (!on) return;
            long now = SystemClock.elapsedRealtime();
            while (!scans.isEmpty() && now - scans.peekFirst() > WINDOW) scans.pollFirst();
            long gap = scans.isEmpty() ? Long.MAX_VALUE : now - scans.peekLast();
            boolean free = !throttled();
            // Android erlaubt vier Scans in zwei Minuten.
            if (gap >= (free ? 5000 : burst ? 8000 : 30000) && (free || scans.size() < 4)) {
                scans.addLast(now);
                if (wifi.startScan()) wifiRequested = now;
            }
            for (Iterator<float[]> i = ble.values().iterator(); i.hasNext(); ) if (now - (long) i.next()[1] > 6000) i.remove();
            if (now - lastBle >= 4000) { lastBle = now; emit(); }
            h.postDelayed(this, 1000);
        }
    };

    private void emit() {
        try {
            JSONObject w = new JSONObject(), b = new JSONObject();
            for (Map.Entry<String, Integer> e : wifiNow.entrySet()) w.put(e.getKey(), e.getValue());
            for (Map.Entry<String, float[]> e : ble.entrySet()) b.put(e.getKey(), Math.round(e.getValue()[0]));
            LocationManager lm = (LocationManager) act.getSystemService(Context.LOCATION_SERVICE);
            JSONObject o = new JSONObject().put("allowed", allowed()).put("location", lm != null && lm.isLocationEnabled())
                    .put("wifiOn", wifi.isWifiEnabled() || wifi.isScanAlwaysAvailable()).put("throttled", throttled())
                    .put("wifiAt", wifiStarted).put("wifi", w).put("ble", b);
            act.js("window.onSignals && window.onSignals(" + o + ")");
        } catch (Exception ignored) { }
    }
}
