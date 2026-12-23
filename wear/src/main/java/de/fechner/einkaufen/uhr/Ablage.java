package de.fechner.einkaufen.uhr;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Merkt sich Liste und eigene Haken auf der Uhr, damit im Markt alles ohne Verbindung geht. */
final class Ablage {
    private final SharedPreferences p;

    Ablage(Context c) { p = c.getSharedPreferences("einkauf", Context.MODE_PRIVATE); }

    boolean hatListe() { return p.contains("liste"); }

    void lade(Einkauf e) {
        try {
            JSONObject o = new JSONObject(p.getString("eigenes", "{}"));
            e.zaehler = o.optLong("zaehler");
            JSONArray h = o.optJSONArray("haken");
            for (int i = 0; h != null && i < h.length(); i++) {
                JSONObject x = h.getJSONObject(i);
                e.offen.put(x.getString("uid"), new Einkauf.Haken(x.getLong("n"), x.getString("uid"), x.getString("name"), x.getBoolean("fertig")));
            }
            texte(o.optJSONArray("spaeter"), e.spaeter);
            texte(o.optJSONArray("verlauf"), e.verlauf);
            JSONObject f = o.optJSONObject("fehlt");
            if (f != null) for (java.util.Iterator<String> i = f.keys(); i.hasNext(); ) { String k = i.next(); e.fehlt.put(k, f.getLong(k)); }
            e.vergiss(System.currentTimeMillis());
        } catch (JSONException ignored) { }
        String l = p.getString("liste", "");
        if (!l.isEmpty()) uebernimm(e, l);
    }

    private static void texte(JSONArray a, List<String> l) throws JSONException {
        for (int i = 0; a != null && i < a.length(); i++) l.add(a.getString(i));
    }

    /** Liste vom Handy übernehmen. Eine unlesbare Liste ändert nichts. */
    boolean uebernimm(Einkauf e, String json) {
        try {
            JSONObject o = new JSONObject(json);
            if (o.getInt("v") != 1) return false;
            List<Einkauf.Regal> l = new ArrayList<>();
            JSONArray rs = o.getJSONArray("regale");
            for (int i = 0; i < rs.length(); i++) {
                JSONObject r = rs.getJSONObject(i);
                Einkauf.Regal g = new Einkauf.Regal(r.getString("name"), r.optString("info"), r.optBoolean("kalt"));
                JSONArray as = r.getJSONArray("artikel");
                for (int k = 0; k < as.length(); k++) {
                    JSONObject a = as.getJSONObject(k);
                    g.artikel.add(new Einkauf.Artikel(a.getString("uid"), a.getString("name"), a.optString("ort"), a.optBoolean("fertig")));
                }
                l.add(g);
            }
            e.neueListe(l, o.optLong("bestaetigt"));
            p.edit().putString("liste", json).apply();
            sichere(e);
            return true;
        } catch (JSONException x) { return false; }
    }

    static String haken(Einkauf e) {
        try {
            JSONArray a = new JSONArray();
            for (Einkauf.Haken h : e.offen.values())
                a.put(new JSONObject().put("n", h.n).put("uid", h.uid).put("name", h.name).put("fertig", h.fertig));
            return a.toString();
        } catch (JSONException x) { return "[]"; }
    }

    void sichere(Einkauf e) {
        try {
            p.edit().putString("eigenes", new JSONObject().put("zaehler", e.zaehler).put("haken", new JSONArray(haken(e)))
                    .put("spaeter", new JSONArray(e.spaeter)).put("verlauf", new JSONArray(e.verlauf)).put("fehlt", new JSONObject(e.fehlt)).toString()).apply();
        } catch (JSONException ignored) { }
    }

    boolean einmal(String was) {
        if (p.getBoolean(was, false)) return false;
        p.edit().putBoolean(was, true).apply();
        return true;
    }
    boolean war(String was) { return p.getBoolean(was, false); }
}
