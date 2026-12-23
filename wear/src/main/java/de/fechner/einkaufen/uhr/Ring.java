package de.fechner.einkaufen.uhr;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** Fortschritt als Ring am Rand der Uhr. */
final class Ring extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float dick;
    private float anteil;
    private int farbe;

    Ring(Context c) {
        super(c);
        dick = 4 * getResources().getDisplayMetrics().density;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(dick);
        p.setStrokeCap(Paint.Cap.ROUND);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void zeige(float a, int f) { anteil = a; farbe = f; invalidate(); }

    @Override protected void onDraw(Canvas c) {
        float r = dick;
        p.setColor(0xFF2C2C2C);
        c.drawArc(r, r, getWidth() - r, getHeight() - r, 0, 360, false, p);
        if (anteil <= 0) return;
        p.setColor(farbe);
        c.drawArc(r, r, getWidth() - r, getHeight() - r, -90, 360 * Math.min(1, anteil), false, p);
    }
}
