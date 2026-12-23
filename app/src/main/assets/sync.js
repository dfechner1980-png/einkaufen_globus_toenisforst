'use strict';
/* Abgleich zwischen Handy und Web-App: jeder Eintrag trägt den Zeitpunkt seiner letzten Änderung, der neuere gewinnt.
   Form: { "fav:brot": {v, t}, "item:…", "field:…", "dept:…", "order", "forder", "extra" }, gelöscht = {del: true, t}. */
(function (root) {
  const L = root.Logic || require('./logic.js');
  const canon = v => v && typeof v === 'object' ? Array.isArray(v) ? '[' + v.map(canon).join() + ']' : '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null);
  /** Wird erhöht, sobald ältere Fassungen neue Angaben beim Abgleich verlieren würden. */
  const PROTO = 2;
  const KEY = /^(?:(?:fav|item|field|dept|box|pos):[^\n]{1,140}|order|forder|extra)$/;

  function flat(cfg) {
    const c = L.checkConfig(cfg), o = {};
    for (const f of c.favs) o['fav:' + L.norm(f).slice(0, 130)] = f;
    for (const [k, v] of Object.entries(c.items)) o['item:' + k.slice(0, 130)] = v;
    for (const { pos, ...f } of c.fields) { o['field:' + f.id] = f; if (pos) o['pos:' + f.id] = pos; }
    for (const b of c.boxes) o['box:' + b.id] = b;
    for (const d of c.depts) o['dept:' + d.id] = d;
    o.order = c.depts.map(d => d.id); o.forder = c.fields.map(f => f.id); o.extra = c.extra;
    return o;
  }
  const base = tpl => flat({ version: 1, depts: tpl.depts, fields: tpl.fields, boxes: tpl.boxes, items: {}, favs: [], extra: '' });

  /** Überträgt die Änderungen aus cfg nach doc. Was noch der Vorlage entspricht, gilt als uralt und verdrängt nichts. */
  function stamp(doc, cfg, now, tpl) {
    const cur = flat(cfg), b = base(tpl), first = !Object.keys(doc).length;
    for (const k in cur) {
      const e = doc[k];
      if (!e || e.del || canon(e.v) !== canon(cur[k])) doc[k] = { v: cur[k], t: canon(b[k]) === canon(cur[k]) && (!e || (!e.del && e.t <= tpl.version)) ? (e ? tpl.version : 1) : Math.max(now, e ? e.t + 1 : 0) };
    }
    for (const k of new Set([...Object.keys(doc), ...(first ? Object.keys(b) : [])])) if (!(k in cur) && !(doc[k] && doc[k].del) && (!k.startsWith('box:') || cfg.template >= 3)) doc[k] = { del: true, t: Math.max(now, doc[k] ? doc[k].t + 1 : 0) };
    return doc;
  }
  /** Ergänzt Neues und Korrigiertes aus der Vorlage. Gelöschtes und selbst Geändertes (echter Zeitstempel) bleibt. */
  function seed(doc, tpl) {
    const b = base(tpl);
    for (const k in b) if (!doc[k] || (!doc[k].del && doc[k].t < tpl.version && canon(doc[k].v) !== canon(b[k]))) doc[k] = { v: b[k], t: tpl.version };
    for (const id of tpl.weg || []) { const k = 'box:' + id; if (doc[k] && !doc[k].del) doc[k] = { del: true, t: Math.max(tpl.version, doc[k].t + 1) }; }
    for (const [id, o] of Object.entries(tpl.alt || {})) {
      const e = doc['box:' + id], n = b['box:' + id];
      if (e && !e.del && [e.v.x, e.v.y, e.v.w, e.v.h].join() === o.join() && (e.v.side !== n.side || e.v.h !== n.h))
        doc['box:' + id] = { v: { ...e.v, x: n.x, y: n.y, w: n.w, h: n.h, side: n.side }, t: Math.max(e.t + 1, tpl.version) };
    }
    return doc;
  }
  const newer = (a, b) => a.t !== b.t ? a.t > b.t : canon(a) > canon(b);
  function merge(a, b) {
    const o = { ...a };
    for (const k in b) if (!o[k] || newer(b[k], o[k])) o[k] = b[k];
    return o;
  }
  /** Prüft fremde Daten und lässt nur Einträge in gültiger Form durch. */
  function clean(entries, now) {
    const o = {};
    for (const [k, e] of Object.entries(entries && typeof entries === 'object' ? entries : {})) {
      if (!KEY.test(k) || !e || typeof e !== 'object' || !(e.t > 0)) continue;
      const t = Math.min(Math.floor(e.t), now + 5000), id = k.slice(k.indexOf(':') + 1);
      if (e.del === true) { if (k.includes(':')) o[k] = { del: true, t }; continue; }
      let v = e.v;
      try {
        if (k.startsWith('fav:')) { if (typeof v !== 'string' || !v.trim()) continue; v = v.slice(0, 120); }
        else if (k.startsWith('item:')) v = Object.values(L.checkConfig({ depts: [{ id: 'x', name: 'x' }], items: { x: v } }).items)[0];
        else if (k.startsWith('dept:')) { v = L.checkConfig({ depts: [v] }).depts[0]; if (v.id !== id) continue; }
        else if (k.startsWith('field:')) { v = L.checkConfig({ depts: [{ id: v.dept, name: 'x' }], fields: [v] }).fields[0]; if (!v || v.id !== id) continue; }
        else if (k.startsWith('box:')) { v = L.checkConfig({ depts: [{ id: 'x', name: 'x' }], boxes: [v] }).boxes[0]; if (!v || v.id !== id) continue; }
        else if (k.startsWith('pos:')) { v = L.rect(v); if (!v) continue; }
        else if (k === 'extra') v = String(v ?? '').slice(0, 80);
        else { if (!Array.isArray(v)) continue; v = v.filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 1000); }
      } catch { continue; }
      if (v !== undefined) o[k] = { v, t };
    }
    return o;
  }
  function toCfg(doc, tpl) {
    const get = p => Object.keys(doc).filter(k => k.startsWith(p) && !doc[k].del).map(k => [k.slice(p.length), doc[k].v]);
    const sort = (list, order) => { const i = new Map((order || []).map((id, n) => [id, n])); return list.map((x, n) => [x, i.has(x.id) ? i.get(x.id) : 1e6 + n]).sort((a, b) => a[1] - b[1]).map(x => x[0]); };
    const order = [...((doc.order && doc.order.v) || [])];
    // Abteilungen, die die Vorlage neu mitbringt, kommen hinter ihren dortigen Vorgänger.
    tpl.depts.forEach((d, i) => { if (!order.includes(d.id)) { const p = tpl.depts.slice(0, i).reverse().map(x => order.indexOf(x.id)).find(n => n >= 0); order.splice(p === undefined ? 0 : p + 1, 0, d.id); } });
    let depts = sort(get('dept:').map(x => x[1]), order);
    if (!depts.length) depts = tpl.depts;
    return L.checkConfig({ version: 1, template: tpl.version, extra: doc.extra ? doc.extra.v : '', favs: get('fav:').map(x => x[1]), depts,
      boxes: sort(get('box:').map(x => x[1]), tpl.boxes.map(b => b.id)),
      fields: sort(get('field:').map(([id, f]) => ({ ...f, pos: doc['pos:' + id] && doc['pos:' + id].v })), doc.forder && doc.forder.v), items: Object.fromEntries(get('item:')) });
  }
  root.Sync = { PROTO, canon, flat, stamp, seed, merge, clean, toCfg };
  if (typeof module !== 'undefined') module.exports = root.Sync;
})(typeof window !== 'undefined' ? window : globalThis);
