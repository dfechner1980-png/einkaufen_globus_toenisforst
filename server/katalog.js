'use strict';
/* Produktsuche des Globus Tönisvorst. Keine offizielle Schnittstelle: Die Suchseite nennt je Produkt Marke, Name und Regalplatz.
   Rücksicht: nur auf Eingabe hin, eine Abfrage nach der anderen, Antworten eine Woche gemerkt, bei Ablehnung lange Pause. */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ntilde: 'ñ', reg: '', trade: '' };
const klar = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|(\w+));/gi, (m, d, x, n) => d || x ? String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(x, 16))) : n in ENT ? ENT[n] : ' ').replace(/[\u0000-\u001f\u00a0\s]+/g, ' ').trim();
/** Kommas trennen in der Eingabe Artikel, deshalb kommen sie im Namen nicht vor. */
function name(marke, titel) {
  const t = titel.replace(/[,;|]+/g, ' ').replace(/\s+/g, ' ').trim(), m = marke.replace(/[,;|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (m && !t.toLowerCase().startsWith(m.toLowerCase()) ? m + ' ' + t : t).slice(0, 90).trim();
}
function lies(html) {
  const out = [], da = new Set();
  for (const c of String(html).split(/class="[^"]*\bproduct-box box-/).slice(1, 61)) {
    const f = r => klar((r.exec(c) || [])[1]), titel = f(/class="[^"]*\bproduct-name\b[^"]*"[^>]*>([\s\S]{0,400}?)<\/a>/); if (!titel) continue;
    const n = name(f(/class="[^"]*\bproduct-manufacturer\b[^"]*"[^>]*>([\s\S]{0,200}?)<\/div>/), titel), k = n.toLowerCase(); if (da.has(k)) continue; da.add(k);
    const r = /Regal:?\s*(\d{1,4})(?:\s*Meter:?\s*(\d{1,2}))?(?:\s*Boden:?\s*(\d{1,2}))?/.exec(f(/class="[^"]*\bshelf-information\b[^"]*"[^>]*>([\s\S]{0,3000}?)<\/p>/));
    out.push({ name: n, menge: f(/class="[^"]*\bprice-unit-content\b[^"]*"[^>]*>([\s\S]{0,200}?)<\/div>/).replace(/\s*\(.*$/, '').slice(0, 20), regal: r ? +r[1] : 0, meter: r ? +r[2] || 0 : 0, boden: r ? +r[3] || 0 : 0 });
  }
  return out;
}
function katalog({ url, laden, speichern, pause = 1000 }) {
  const WOCHE = 7 * 864e5, MAX = 400, merk = new Map(Object.entries(laden() || {}));
  let kette = Promise.resolve(), zuletzt = 0, sperre = 0, nr = 0;
  const wort = q => String(q || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N} .&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  async function hole(q) {
    await new Promise(r => setTimeout(r, Math.max(0, zuletzt + pause - Date.now()))); zuletzt = Date.now();
    let r; try { r = await fetch(url + encodeURIComponent(q), { redirect: 'manual', signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'Einkaufsplanung (privat, Heimnetz)', Accept: 'text/html', 'Accept-Language': 'de' } }); }
    catch { sperre = Date.now() + 60e3; throw new Error('nicht erreichbar'); }
    if (r.status === 403 || r.status === 429) sperre = Date.now() + 3600e3; else if (r.status >= 500) sperre = Date.now() + 300e3;
    if (r.status !== 200) throw new Error('Antwort ' + r.status);
    const t = await r.text(); if (t.length > 6e6) throw new Error('zu groß');
    return lies(t);
  }
  return async function suche(roh) {
    const q = wort(roh); if (q.length < 3) return { items: [] };
    const alt = merk.get(q); if (alt && Date.now() - alt.t < WOCHE) return { items: alt.items };
    const meine = ++nr, p = kette.then(async () => {
      const neu = merk.get(q); if (neu && Date.now() - neu.t < WOCHE) return { items: neu.items };
      // Wer inzwischen weitergetippt hat, braucht die alte Antwort nicht mehr.
      if (meine !== nr) return { items: [], ueberholt: true };
      if (Date.now() < sperre) return { items: alt ? alt.items : [], fehler: true };
      try {
        const items = await hole(q); merk.delete(q); merk.set(q, { t: Date.now(), items }); while (merk.size > MAX) merk.delete(merk.keys().next().value);
        try { speichern(Object.fromEntries(merk)); } catch (e) { console.error('Katalog nicht gespeichert:', e.message); }
        return { items };
      } catch (e) { console.error('Globus-Suche:', e.message); return { items: alt ? alt.items : [], fehler: true }; }
    });
    kette = p.catch(() => {}); return p;
  };
}
module.exports = { katalog, lies, name };
