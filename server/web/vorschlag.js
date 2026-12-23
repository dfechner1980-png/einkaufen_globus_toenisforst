'use strict';
/* Vorschläge beim Hinzufügen: Favoriten, selbst Eingeordnetes, die Liste und das Sortiment des Marktes. */
(function (root) {
  const MENGE = /^\s*\d+([.,]\d+)?\s*(x|kg|g|ml|cl|l|liter|stück|stk|packungen|packung|pck|dosen|dose|flaschen|flasche|kisten|kiste|becher|beutel|bund|tüten|tüte|gläser|glas)?\s+/i;
  const fold = s => String(s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-–/]/g, ' ').replace(/\s+/g, ' ').trim();
  const KLEIN = /^(und|in|im|mit|ohne|für|zum|zur|von|am|aus|frei|laktosefrei|glutenfrei)$/;
  const gross = s => s.replace(/[\p{L}\d]+/gu, (w, i) => i && KLEIN.test(w) ? w : w[0].toUpperCase() + w.slice(1));
  /** "laktosefrei milch" liest sich als "Milch laktosefrei" besser. */
  const schoen = s => gross(s.replace(/^(laktosefrei|glutenfrei) (.+)$/, '$2 $1'));
  /** Nur das Stück hinter dem letzten Komma wird ergänzt, eine Menge davor bleibt stehen. */
  function teile(text) {
    const i = Math.max(text.lastIndexOf(','), text.lastIndexOf(';')) + 1, m = MENGE.exec(text.slice(i));
    return { vor: text.slice(0, i), menge: m ? m[0].trim() + ' ' : '', wort: text.slice(i + (m ? m[0].length : 0)).trim() };
  }
  const setze = (text, name) => { const t = teile(text); return (t.vor ? t.vor.trim() + ' ' : '') + t.menge + name; };
  const AB = 2, MAX = 8; // erst ab so vielen Buchstaben, höchstens so viele Vorschläge
  /** Einzahl und Mehrzahl zählen als ein Vorschlag. */
  const kern = n => n.replace(/sauce/g, 'sosse').split(' ').map(w => w.length > 4 ? w.replace(/(en|n|s)$/, '') : w).join(' ');
  /** quellen: Listen von Namen, die wichtigste zuerst. Liefert höchstens max Namen. */
  function finde(wort, quellen, max = MAX) {
    const q = fold(wort); if (q.length < AB) return [];
    const da = new Set(), out = [];
    quellen.forEach((namen, rang) => {
      for (const name of namen) {
        const roh = name.replace(MENGE, ''), n = fold(roh); if (!n || da.has(kern(n))) continue;
        const p = n.startsWith(q) ? 0 : n.includes(' ' + q) ? 1 : q.length > 2 && n.includes(q) ? 2 : -1;
        if (p < 0) continue;
        da.add(kern(n)); out.push({ name: roh.trim(), p, rang, n });
      }
    });
    return out.sort((a, b) => (a.p === 2) - (b.p === 2) || a.rang - b.rang || a.p - b.p || a.n.length - b.n.length || a.n.localeCompare(b.n, 'de')).slice(0, max).map(x => x.name);
  }
  /** Treffer aus der Suche des Marktes: erst die, in denen jedes getippte Wort vorkommt, dann die mit Regalplatz. */
  function katalog(wort, items, schon, max = MAX) {
    const w = fold(wort).split(' '), da = new Set(schon.map(x => kern(fold(x)))), wert = p => (w.every(x => fold(p.name).includes(x)) ? 0 : 2) + (p.regal ? 0 : 1);
    return items.filter(p => !da.has(kern(fold(p.name)))).map((p, i) => [wert(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, max).map(x => x[2]);
  }
  root.Vorschlag = { teile, setze, finde, schoen, katalog };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Vorschlag;
})(typeof window !== 'undefined' ? window : globalThis);
