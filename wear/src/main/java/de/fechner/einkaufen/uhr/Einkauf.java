package de.fechner.einkaufen.uhr;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Stand des Einkaufs auf der Uhr, ohne Android (siehe test/EinkaufTest.java).
 * Das Handy liefert die Regale in Laufreihenfolge. Eigene Haken liegen darüber, bis das Handy sie bestätigt hat.
 */
final class Einkauf {
    static final class Artikel {
        final String uid, name, ort;
        final boolean fertig;
        Artikel(String uid, String name, String ort, boolean fertig) { this.uid = uid; this.name = name; this.ort = ort; this.fertig = fertig; }
    }
    static final class Regal {
        final String name, info;
        final boolean kalt;
        final List<Artikel> artikel = new ArrayList<>();
        Regal(String name, String info, boolean kalt) { this.name = name; this.info = info; this.kalt = kalt; }
    }
    static final class Haken {
        final long n;
        final String uid, name;
        final boolean fertig;
        Haken(long n, String uid, String name, boolean fertig) { this.n = n; this.uid = uid; this.name = name; this.fertig = fertig; }
    }

    List<Regal> regale = new ArrayList<>();
    /** Noch nicht vom Handy bestätigt, je Artikel zählt nur der letzte Stand. */
    final Map<String, Haken> offen = new LinkedHashMap<>();
    final List<String> spaeter = new ArrayList<>();
    final List<String> verlauf = new ArrayList<>();
    /** Ausverkauft oder nicht gefunden: bleibt auf der Liste, zählt in diesem Einkauf aber als erledigt. uid -> Zeitpunkt. */
    final Map<String, Long> fehlt = new LinkedHashMap<>();
    long zaehler;

    /** bestaetigt: höchste Nummer, die das Handy schon übernommen hat. */
    void neueListe(List<Regal> neu, long bestaetigt) {
        regale = neu;
        offen.values().removeIf(h -> h.n <= bestaetigt);
        Set<String> da = new HashSet<>();
        for (Regal r : neu) for (Artikel a : r.artikel) da.add(a.uid);
        spaeter.retainAll(da);
        verlauf.retainAll(da);
        fehlt.keySet().retainAll(da);
    }

    /** Nach sechs Stunden gilt „fehlt“ nicht mehr, beim nächsten Einkauf ist der Artikel wieder dran. */
    void vergiss(long jetzt) { fehlt.values().removeIf(t -> t < jetzt - 6 * 3600_000L); }

    void fehlt(Artikel a, boolean ja, long jetzt) {
        if (ja) { fehlt.put(a.uid, jetzt); spaeter.remove(a.uid); } else fehlt.remove(a.uid);
    }

    boolean fehlt(Artikel a) { return fehlt.containsKey(a.uid); }

    List<Artikel> fehlende() {
        List<Artikel> l = new ArrayList<>();
        for (Regal r : regale) for (Artikel a : r.artikel) if (fehlt(a) && !fertig(a)) l.add(a);
        return l;
    }

    boolean fertig(Artikel a) {
        Haken h = offen.get(a.uid);
        return h != null ? h.fertig : a.fertig;
    }

    /** Regale in der Reihenfolge, in der sie drankommen: Verschobenes ans Ende seiner Runde, Gekühltes immer zuletzt. */
    List<Regal> ordnung() {
        List<Regal> out = new ArrayList<>();
        for (boolean kalt : new boolean[]{false, true}) {
            for (Regal r : regale) {
                if (r.kalt != kalt) continue;
                Regal k = new Regal(r.name, r.info, kalt);
                for (Artikel a : r.artikel) if (!spaeter.contains(a.uid) && !fehlt(a)) k.artikel.add(a);
                if (!k.artikel.isEmpty()) out.add(k);
            }
            Map<Regal, Regal> hinten = new LinkedHashMap<>();
            for (String uid : spaeter) for (Regal r : regale) if (r.kalt == kalt) for (Artikel a : r.artikel)
                if (a.uid.equals(uid) && !fehlt(a)) hinten.computeIfAbsent(r, x -> new Regal(x.name, x.info, kalt)).artikel.add(a);
            out.addAll(hinten.values());
        }
        return out;
    }

    /** Alle Regale ab jetzt, in denen noch etwas fehlt. Das erste ist das aktuelle. */
    List<Regal> nochOffen() {
        List<Regal> l = ordnung();
        l.removeIf(r -> offeneIn(r) == 0);
        return l;
    }

    int offeneIn(Regal r) {
        int n = 0;
        for (Artikel a : r.artikel) if (!fertig(a) && !fehlt(a)) n++;
        return n;
    }

    int gesamt() { int n = 0; for (Regal r : regale) n += r.artikel.size(); return n; }
    int erledigt() { int n = gesamt(); for (Regal r : regale) n -= offeneIn(r); return n; }

    void setze(Artikel a, boolean fertig, long jetzt) {
        zaehler = Math.max(zaehler + 1, jetzt);
        offen.remove(a.uid);
        offen.put(a.uid, new Haken(zaehler, a.uid, a.name, fertig));
        verlauf.remove(a.uid);
        if (fertig) verlauf.add(a.uid);
    }

    boolean kannZurueck() { return !verlauf.isEmpty(); }

    /** Nimmt den letzten Haken zurück. */
    void zurueck(long jetzt) {
        if (verlauf.isEmpty()) return;
        String uid = verlauf.get(verlauf.size() - 1);
        for (Regal r : regale) for (Artikel a : r.artikel) if (a.uid.equals(uid)) { setze(a, false, jetzt); return; }
        verlauf.remove(uid);
    }

    /** Schiebt einen Artikel ans Ende seiner Runde. false: Es ist der letzte, es gibt nichts zu verschieben. */
    boolean verschiebe(Artikel a) {
        int n = 0;
        for (Regal r : regale) {
            boolean hier = false;
            for (Artikel x : r.artikel) hier |= x.uid.equals(a.uid);
            if (hier) for (Regal q : regale) if (q.kalt == r.kalt) n += offeneIn(q);
        }
        if (n < 2) return false;
        spaeter.remove(a.uid);
        spaeter.add(a.uid);
        return true;
    }
}
