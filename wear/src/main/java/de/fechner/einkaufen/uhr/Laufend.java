package de.fechner.einkaufen.uhr;

import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationCompat;
import androidx.wear.ongoing.OngoingActivity;
import androidx.wear.ongoing.Status;

/** Symbol auf dem Zifferblatt, solange der Einkauf läuft: ein Tipp führt zurück zur Liste. */
final class Laufend {
    private static final int ID = 1;
    private static final String KANAL = "einkauf";

    @SuppressLint("MissingPermission") // Ohne Erlaubnis zeigt das System einfach nichts an.
    static void zeige(Context c, String regal) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(KANAL, "Laufender Einkauf", NotificationManager.IMPORTANCE_LOW));
        PendingIntent auf = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, KANAL).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("Einkauf läuft").setContentText(regal).setContentIntent(auf).setOngoing(true).setOnlyAlertOnce(true)
                // Wird ein Einkauf abgebrochen, verschwindet das Symbol von selbst.
                .setTimeoutAfter(3 * 3600_000L).setCategory(NotificationCompat.CATEGORY_STATUS);
        new OngoingActivity.Builder(c, ID, b).setStaticIcon(R.drawable.ic_stat).setTouchIntent(auf)
                .setStatus(new Status.Builder().addTemplate("#regal#").addPart("regal", new Status.TextPart(regal)).build()).build().apply(c);
        nm.notify(ID, b.build());
    }

    static void weg(Context c) { c.getSystemService(NotificationManager.class).cancel(ID); }
}
