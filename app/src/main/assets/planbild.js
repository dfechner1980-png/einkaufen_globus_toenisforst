'use strict';
/* Zeichnet den Marktplan aus den Daten: Gebäude aus plan.svg, Möbel und Regalfelder aus der Regalkarte. Für Handy und Web-App. */
(function (root) {
  const L = root.Logic || require('./logic.js');
  const boxes = (cfg, tpl) => cfg.template >= 3 && Array.isArray(cfg.boxes) ? cfg.boxes : tpl.boxes;
  const fieldPos = (f, tpl) => f ? f.pos || tpl.pos[f.id] || null : null;
  const around = list => {
    if (!list.length) return null;
    const x = Math.min(...list.map(r => r[0])), y = Math.min(...list.map(r => r[1]));
    return [x, y, Math.max(...list.map(r => r[0] + r[2])) - x, Math.max(...list.map(r => r[1] + r[3])) - y];
  };
  /** Lage einer Abteilung. Sobald etwas verschoben wurde, zählt die Lage der Regale statt der Vorlage. */
  function deptPos(id, cfg, tpl) {
    const own = cfg.fields.filter(f => f.dept === id), list = own.map(f => fieldPos(f, tpl)).filter(Boolean);
    if (tpl.at[id]) { const b = boxes(cfg, tpl).filter(x => tpl.at[id].includes(x.id)).map(x => [x.x, x.y, x.w, x.h]); if (b.length) return around(b); }
    return (own.some(f => f.pos) || !tpl.pos[id] ? around(list) : null) || tpl.pos[id] || null;
  }
  /** Station im Laufweg: die Regale, an denen die Artikel dieser Gruppe liegen, sonst die ganze Abteilung. */
  function groupPos(g, cfg, tpl) {
    const list = [...new Set(g.items.map(i => i.place && i.place.field).filter(Boolean))].map(f => fieldPos(f, tpl)).filter(Boolean);
    return around(list) || deptPos(g.dept.id, cfg, tpl);
  }
  /** Bricht Text so um, dass er in len × cross passt. Liefert {size, lines, subs}. */
  function fit(name, sub, len, cross, max) {
    const wrap = (t, n) => {
      const out = [];
      for (const w of t.split(/\s+/).filter(Boolean)) {
        if (w.length > n) return null;
        const l = out.length - 1;
        if (l >= 0 && out[l].length + 1 + w.length <= n) out[l] += ' ' + w; else out.push(w);
      }
      return out;
    };
    for (const s of sub ? [sub, ''] : ['']) for (let size = max; size >= (s ? 11 : 7); size--) {
      const lines = wrap(name, Math.floor((len - 4) / (size * .57))), subs = s ? wrap(s, Math.floor((len - 4) / (size * .8 * .54))) : [];
      if (lines && subs && lines.length * size * 1.15 + subs.length * size * .96 <= cross - 2) return { size, lines, subs };
    }
    return null;
  }
  /** Verschiebt oder ändert ein Möbelstück; Regalfelder, deren Mitte darauf liegt, gehen mit. */
  function moveBox(cfg, tpl, id, to) {
    const b = cfg.boxes.find(x => x.id === id), r = b && L.rect(to); if (!r) return;
    for (const f of cfg.fields) {
      const p = fieldPos(f, tpl); if (!p) continue;
      const mx = p[0] + p[2] / 2, my = p[1] + p[3] / 2;
      if (mx < b.x || mx > b.x + b.w || my < b.y || my > b.y + b.h) continue;
      const kx = r[2] / b.w, ky = r[3] / b.h;
      f.pos = L.rect([r[0] + (p[0] - b.x) * kx, r[1] + (p[1] - b.y) * ky, p[2] * kx, p[3] * ky]);
    }
    [b.x, b.y, b.w, b.h] = r;
  }

  const el = (t, a, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); e.append(...kids); return e; };
  function label(b, color) {
    if (!b.name) return null;
    const up = b.h > b.w * 1.5 && b.w < 90, gap = b.size * .85;
    let x = b.x + b.w / 2, y = b.y + b.h / 2, t;
    if (b.side === 'innen') t = fit(b.name, b.sub, up ? b.h : b.w, up ? b.w : b.h, b.size);
    else {
      t = { size: b.size, lines: [b.name], subs: [] };
      if (b.side === 'oben') y = b.y - gap; if (b.side === 'unten') y = b.y + b.h + gap;
      if (b.side === 'links') x = b.x - gap; if (b.side === 'rechts') x = b.x + b.w + gap;
    }
    if (!t) return null;
    const H = t.lines.length * t.size * 1.15 + t.subs.length * t.size * .96, g = el('g', { 'text-anchor': 'middle', fill: '#17211d', stroke: color, 'stroke-width': b.side === 'innen' && b.n ? 7 : 0, 'stroke-linejoin': 'round', 'paint-order': 'stroke', transform: up ? `rotate(-90 ${x} ${y})` : null });
    let yy = y - H / 2;
    for (const l of t.lines) { yy += t.size * 1.15; g.append(el('text', { x, y: yy - t.size * .28, 'font-size': t.size, 'font-weight': 600 }, l)); }
    for (const l of t.subs) { yy += t.size * .96; g.append(el('text', { x, y: yy - t.size * .22, 'font-size': t.size * .8 }, l)); }
    return g;
  }
  /** marks: [{pos, nr?}]. Liefert ein SVG-Element. */
  function draw(cfg, tpl, marks = [], view = tpl.box) {
    const [bx, by, bw, bh] = tpl.box, s = el('svg', { viewBox: view.join(' '), role: 'img', 'aria-label': 'Marktplan', 'font-family': 'Roboto, system-ui, Arial, sans-serif' });
    s.append(el('image', { href: 'plan.svg', x: bx, y: by, width: bw, height: bh }));
    for (const b of boxes(cfg, tpl)) {
      const c = L.KINDS[b.kind][1], g = el('g', { 'data-box': b.id }, el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 3, fill: c, stroke: '#3b4641', 'stroke-width': 1.3 })), n = Math.abs(b.n);
      for (let i = 1; i < n; i++) g.append(b.n > 0 ? el('line', { x1: b.x + b.w * i / n, x2: b.x + b.w * i / n, y1: b.y, y2: b.y + b.h, stroke: '#3b4641', 'stroke-opacity': .28 }) : el('line', { y1: b.y + b.h * i / n, y2: b.y + b.h * i / n, x1: b.x, x2: b.x + b.w, stroke: '#3b4641', 'stroke-opacity': .28 }));
      const t = label(b, c); if (t) g.append(t);
      s.append(g);
    }
    for (const m of marks) {
      const [x, y, w, d] = m.pos;
      if (!m.bare) s.append(el('rect', { x: x - 5, y: y - 5, width: w + 10, height: d + 10, rx: 6, fill: '#c2185b', 'fill-opacity': m.nr ? .12 : .3, stroke: '#c2185b', 'stroke-width': 5 }));
      if (m.nr) s.append(el('circle', { cx: x + w / 2, cy: y + d / 2, r: 21, fill: '#c2185b', stroke: '#fff', 'stroke-width': 4 }), el('text', { x: x + w / 2, y: y + d / 2 + 9, 'text-anchor': 'middle', 'font-size': 25, 'font-weight': 700, fill: '#fff' }, String(m.nr)));
    }
    return s;
  }
  root.Plan = { boxes, fieldPos, deptPos, groupPos, moveBox, fit, draw, el };
  if (typeof module !== 'undefined') module.exports = root.Plan;
})(typeof window !== 'undefined' ? window : globalThis);
