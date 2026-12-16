package de.fechner.einkaufen.uhr;

import java.util.*;

/** Logik der Uhr ohne Android. Aufruf siehe README. */
public class EinkaufTest {
    static Einkauf.Regal r(String name, boolean kalt, String... a) {
        Einkauf.Regal r = new Einkauf.Regal(name, "", kalt);
        for (String x : a) r.artikel.add(new Einkauf.Artikel(x, x, "", false));
        return r;
    }
    static String s(List<Einkauf.Regal> l) {
        StringBuilder b = new StringBuilder();
        for (Einkauf.Regal r : l) { b.append(r.name).append(':'); for (Einkauf.Artikel a : r.artikel) b.append(a.name); b.append(' '); }
        return b.toString().trim();
    }
    static void gleich(Object ist, Object soll) { if (!Objects.equals(ist, soll)) throw new AssertionError("ist „" + ist + "“, soll „" + soll + "“"); }

    public static void main(String[] x) {
        List<Einkauf.Regal> l = List.of(r("M", true, "a", "b"), r("V", false, "c", "d"), r("O", false, "e"));
        Einkauf e = new Einkauf();
        e.neueListe(l, 0);
        gleich(s(e.ordnung()), "V:cd O:e M:ab");
        Einkauf.Artikel a = l.get(0).artikel.get(0), b = l.get(0).artikel.get(1), c = l.get(1).artikel.get(0), d = l.get(1).artikel.get(1), o = l.get(2).artikel.get(0);
        e.setze(c, true, 100);
        gleich(s(e.nochOffen()), "V:cd O:e M:ab"); gleich(e.erledigt(), 1); gleich(e.gesamt(), 5);
        // Später: hinter die übrigen ungekühlten Regale, aber vor die Kühlrunde
        gleich(e.verschiebe(d), true);
        gleich(s(e.nochOffen()), "O:e V:d M:ab");
        e.setze(o, true, 100);
        gleich(e.verschiebe(d), false);
        e.setze(d, true, 50); // Uhr geht nach: Nummern steigen trotzdem
        gleich(e.zaehler, 102L);
        gleich(s(e.nochOffen()), "M:ab");
        // Bestätigt ist erst ein Teil
        e.neueListe(l, 101);
        gleich(e.offen.keySet().toString(), "[d]"); gleich(e.fertig(c), false); gleich(e.fertig(d), true);
        e.zurueck(200);
        gleich(e.fertig(d), false); gleich(e.offen.get("d").n, 200L);
        e.zurueck(201); e.zurueck(202);
        gleich(e.kannZurueck(), false); e.zurueck(203);
        e.setze(a, true, 300); e.setze(b, true, 301); e.setze(c, true, 302); e.setze(d, true, 303); e.setze(o, true, 304);
        gleich(e.nochOffen().isEmpty(), true);
        e.neueListe(List.of(r("N", false, "z")), 999);
        gleich(e.offen.isEmpty() && e.verlauf.isEmpty() && e.spaeter.isEmpty(), true); gleich(s(e.nochOffen()), "N:z");
        System.out.println("EinkaufTest: alles in Ordnung");
    }
}
