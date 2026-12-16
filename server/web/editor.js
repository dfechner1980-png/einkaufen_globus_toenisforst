'use strict';
/* Plan-Editor: Regalfelder (was liegt wo) und Möbel (was steht wo). Jede Änderung wird sofort gespeichert und lässt sich zurücknehmen. */
(() => {
  let on = false, mode = 'field', cur = null, zoom = 1, drag = null, undo = [], shownKey = '', panelKey = '', busy = false, typed = false;
  const rnd = () => [...crypto.getRandomValues(new Uint32Array(2))].map(x => x.toString(36)).join('').slice(0, 10);
  const field = (c = cfg) => c.fields.find(f => f.id === cur), boxOf = (c = cfg) => c.boxes.find(b => b.id === cur);
  const posNow = (c = cfg) => { if (mode === 'field') return P.fieldPos(field(c), G); const b = boxOf(c); return b ? [b.x, b.y, b.w, b.h] : null; };
  const [BX, BY, BW, BH] = G.box;
  const inside = r => { const w = Math.min(r[2], BW), d = Math.min(r[3], BH); return [Math.max(BX, Math.min(BX + BW - w, r[0])), Math.max(BY, Math.min(BY + BH - d, r[1])), w, d]; };

  /** Ändern mit Merkzettel fürs Zurücknehmen. */
  function edit(fn, keepUndo = true) {
    const before = Y.flat(cfg), wait = change(fn), after = Y.flat(cfg), old = {};
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (Y.canon(before[k]) !== Y.canon(after[k])) old[k] = k in before ? { v: before[k] } : { del: true };
    if (keepUndo && Object.keys(old).length) undo = [...undo.slice(-49), old];
    if (!keepUndo) undo = [];
    render(); return wait;
  }
  function back() {
    commitInput(); const old = undo.pop(); if (!old) return;
    for (const k in old) doc[k] = { ...old[k], t: Math.max(Date.now() + skew, (doc[k] ? doc[k].t : 0) + 1) };
    change(() => {}); if (!posNow()) cur = null; render();
  }
  function setPos(c, to) { const r = inside(to); if (mode === 'box') P.moveBox(c, G, cur, r); else { const f = field(c); if (f) f.pos = L.rect(r); } }
  // Getipptes übernehmen, bevor sich die Auswahl ändert.
  const commitInput = () => { if ($('panel').contains(document.activeElement)) document.activeElement.blur(); };
  function select(id, m = mode) { commitInput(); cur = id; mode = m; render(); }

  function show(v) {
    commitInput(); on = v; $('edit').hidden = !v; $('shop').hidden = v;
    $('tabPlan').setAttribute('aria-pressed', String(v)); $('tabList').setAttribute('aria-pressed', String(!v)); render();
  }
  $('tabPlan').onclick = () => show(true); $('tabList').onclick = () => show(false);

  function render() {
    if (!on || !cfg || drag) return;
    if (cur && !(mode === 'field' ? field() : boxOf())) cur = null;
    const key = Y.canon([cfg.fields, cfg.boxes, cfg.depts, photos, mode, cur, zoom, undo.length, busy]); if (key === shownKey) return; shownKey = key;
    tools(); canvas(cfg); panel();
  }
  // Werkzeuge bleiben stehen und werden nur angepasst: Würden sie beim Speichern ersetzt, ginge der Klick darauf verloren.
  const b = (id, t, fn, o = {}) => h('button', { id, className: 'sec', onclick: fn, ...o }, t);
  $('tools').append(
    h('div', { className: 'seg', role: 'group', 'aria-label': 'Was bearbeiten' },
      h('button', { id: 'mField', className: 'tab', onclick: () => select(null, 'field') }, 'Was liegt wo'), h('button', { id: 'mBox', className: 'tab', onclick: () => select(null, 'box') }, 'Regale umstellen')),
    b('newOne', '', add), b('undo', 'Rückgängig', back), h('span', { className: 'gap' }),
    b('zOut', '−', () => setZoom(zoom / 1.5), { 'aria-label': 'Verkleinern' }), b('zIn', '+', () => setZoom(zoom * 1.5), { 'aria-label': 'Vergrößern' }));
  function tools() {
    $('mField').setAttribute('aria-pressed', String(mode === 'field')); $('mBox').setAttribute('aria-pressed', String(mode === 'box'));
    $('newOne').textContent = mode === 'field' ? 'Neues Regalfeld' : 'Neues Regal'; $('undo').disabled = !undo.length; $('zOut').disabled = zoom <= 1; $('zIn').disabled = zoom >= 5;
  }
  function setZoom(z) {
    const c = $('canvas'), old = zoom, p = posNow(); zoom = Math.max(1, Math.min(5.1, z)); if (zoom < 1.1) zoom = 1;
    const mx = (c.scrollLeft + c.clientWidth / 2) / old, my = (c.scrollTop + c.clientHeight / 2) / old; render();
    const k = c.firstChild.clientWidth / BW;
    if (p) { c.scrollLeft = (p[0] + p[2] / 2 - BX) * k - c.clientWidth / 2; c.scrollTop = (p[1] + p[3] / 2 - BY) * k - c.clientHeight / 2; }
    else { c.scrollLeft = mx * zoom - c.clientWidth / 2; c.scrollTop = my * zoom - c.clientHeight / 2; }
  }
  function canvas(c) {
    const s = P.draw(c, G), box = $('canvas'), [l, t] = [box.scrollLeft, box.scrollTop]; s.setAttribute('width', zoom * 100 + '%'); s.classList.add(mode);
    // Kleine Felder zuletzt, sonst verdeckt ein großes sie.
    if (mode === 'field') for (const [f, p] of c.fields.map(f => [f, P.fieldPos(f, G)]).filter(x => x[1]).sort((a, b) => b[1][2] * b[1][3] - a[1][2] * a[1][3])) {
      s.append(P.el('rect', { 'data-field': f.id, x: p[0], y: p[1], width: p[2], height: p[3], rx: 3, class: 'fld' }, P.el('title', {}, f.name)));
    }
    const p = posNow(c);
    if (p) {
      const k = BW / ((box.clientWidth || 1000) * zoom), r = 6 * k, a = 22 * k;
      s.append(P.el('rect', { x: p[0], y: p[1], width: p[2], height: p[3], rx: 3, class: 'cur', 'data-move': 1, 'stroke-width': 3 * k }));
      // Griffe sitzen etwas außerhalb, damit auch schmale Regale noch verschiebbar bleiben.
      for (const [gx, gy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const x = p[0] + p[2] * gx + (gx ? r : -r), y = p[1] + p[3] * gy + (gy ? r : -r);
        s.append(P.el('rect', { x: x - r, y: y - r, width: 2 * r, height: 2 * r, class: 'grip', 'stroke-width': 2 * k, 'pointer-events': 'none' }), P.el('rect', { x: gx ? x - r : x - a + r, y: gy ? y - r : y - a + r, width: a, height: a, fill: 'transparent', 'data-grip': `${gx}${gy}`, class: gx === gy ? 'nwse' : 'nesw' }));
      }
    }
    box.replaceChildren(s); box.scrollLeft = l; box.scrollTop = t;
  }

  /* Ziehen */
  const point = e => { const m = $('canvas').firstChild.getScreenCTM(); return [(e.clientX - m.e) / m.a, (e.clientY - m.f) / m.d]; };
  $('canvas').addEventListener('pointerdown', e => {
    if (e.button || busy) return;
    const t = e.target, grip = t.getAttribute('data-grip'), g = t.closest('[data-box]');
    let id = mode === 'field' ? t.getAttribute('data-field') : g && g.getAttribute('data-box');
    if (grip || t.getAttribute('data-move')) id = cur;
    if (id !== cur) { select(id || null); if (e.pointerType !== 'mouse') return; } else commitInput();
    if (!cur) return;
    const p = posNow(); if (!p) return;
    drag = { grip, from: point(e), p, to: p, sx: e.clientX, sy: e.clientY, moved: false }; $('canvas').setPointerCapture(e.pointerId);
  });
  $('canvas').addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    drag.moved = true;
    const q = point(e), dx = Math.round((q[0] - drag.from[0]) / 2) * 2, dy = Math.round((q[1] - drag.from[1]) / 2) * 2; let [x, y, w, d] = drag.p;
    if (!drag.grip) { x += dx; y += dy; } else {
      if (drag.grip[0] === '1') w = Math.max(10, w + dx); else { const r = x + w; w = Math.max(10, w - dx); x = r - w; }
      if (drag.grip[1] === '1') d = Math.max(10, d + dy); else { const r = y + d; d = Math.max(10, d - dy); y = r - d; }
    }
    drag.to = inside([x, y, w, d]); const c = Y.toCfg(doc, G); setPos(c, drag.to); canvas(c);
  });
  const drop = ok => { if (!drag) return; const d = drag; drag = null; shownKey = ''; if (ok && d.moved) edit(c => setPos(c, d.to)); else render(); };
  $('canvas').addEventListener('pointerup', () => drop(true)); $('canvas').addEventListener('pointercancel', () => drop(false));
  $('canvas').addEventListener('keydown', e => {
    if (e.key === 'Escape') { drag ? drop(false) : select(null); return; }
    const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], p = posNow(); if (!v || !p || drag || busy) return;
    e.preventDefault(); const k = e.shiftKey ? 20 : 2; edit(c => setPos(c, [p[0] + v[0] * k, p[1] + v[1] * k, p[2], p[3]]));
  });
  document.addEventListener('keydown', e => { if (on && !$('dlg').open && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); back(); } });

  function add() {
    commitInput(); const c = $('canvas'), k = c.firstChild.clientWidth / BW, x = BX + (c.scrollLeft + c.clientWidth / 2) / k, y = BY + (c.scrollTop + Math.min(c.clientHeight, BH * k) / 2) / k, id = 'w_' + rnd(), old = mode === 'field' && field();
    edit(q => {
      if (mode === 'field') q.fields.push({ id, dept: old ? old.dept : 'sonst', name: 'Neues Regalfeld', info: '', photo: false, stamp: 0, content: {}, pos: L.rect(inside([x - 40, y - 20, 80, 40])) });
      else q.boxes.push({ id, kind: 'lebens', x: Math.round(x - 60), y: Math.round(y - 25), w: 120, h: 50, name: 'Neues Regal', sub: '', side: 'innen', size: 16, n: 0 });
      if (mode === 'field' && !q.depts.some(d => d.id === q.fields.at(-1).dept)) q.fields.at(-1).dept = q.depts[0].id;
    });
    select(id); const i = $('panel').querySelector('input'); if (i) { i.focus(); i.select(); }
  }

  /* Eigenschaften rechts */
  function panel() {
    const key = Y.canon([mode, cur, mode === 'field' ? field() : boxOf(), photos[cur], busy, cur ? 0 : cfg.fields, cfg.depts]);
    // Eingaben aus dem Formular stehen dort schon, also nichts austauschen.
    if (typed && cur && $('panel').dataset.cur === String(cur)) { panelKey = key; const t = $('panel').querySelector('h2'); if (t) t.textContent = mode === 'field' ? field().name : boxOf().name || 'Regal ohne Namen'; return; }
    // Während getippt wird, nicht austauschen; nach dem Verlassen des Feldes kommt der nächste Durchgang.
    if (key === panelKey || ($('panel').contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && $('panel').dataset.cur === String(cur))) return;
    const act = document.activeElement, focus = $('panel').contains(act) && act.id; panelKey = key; $('panel').dataset.cur = String(cur);
    $('panel').replaceChildren(...(cur ? (mode === 'field' ? fieldPanel(field()) : boxPanel(boxOf())) : overview()).flat().filter(Boolean));
    if (focus && $(focus)) $(focus).focus();
  }
  const input = (id, label, value, max, set, o = {}) => h('label', {}, h('span', {}, label), h(o.rows ? 'textarea' : 'input', { id, value, maxLength: max, autocomplete: 'off', ...o, onchange: e => fromForm(() => set(e.target.value.trim())) }));
  const fromForm = fn => { typed = true; try { fn(); } finally { typed = false; } };
  const choose = (id, label, opts, value, set) => h('label', {}, h('span', {}, label), h('select', { id, onchange: e => fromForm(() => set(e.target.value)) }, opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
  function overview() {
    if (mode === 'box') return [h('h2', {}, 'Regale umstellen'), h('p', { className: 'hint' }, 'Klick ein Regal an und zieh es an die richtige Stelle. An den Ecken änderst du die Größe. Was auf dem Regal liegt, wandert mit.')];
    const missing = cfg.fields.filter(f => !f.photo).length;
    return [h('h2', {}, 'Was liegt wo'), h('p', { className: 'hint' }, `Klick ein Regalfeld im Plan oder hier an. ${missing ? `${missing} von ${cfg.fields.length} haben noch kein Foto.` : 'Alle haben ein Foto.'}`),
      cfg.depts.flatMap(d => { const l = cfg.fields.filter(f => f.dept === d.id); return l.length ? [h('h3', { className: d.cool ? 'cool' : '' }, d.name), h('div', { className: 'card' }, l.map(f => h('div', { className: 'row' }, h('button', { className: 'name', onclick: () => select(f.id) }, f.name, f.info && h('small', { className: 'dim' }, f.info)), h('span', { className: 'hint' }, f.photo ? 'Foto' : ''))))] : []; })];
  }
  function fieldPanel(f) {
    const id = f.id, set = fn => edit(c => { const x = c.fields.find(q => q.id === id); if (x) fn(x); }), p = P.fieldPos(f, G);
    const text = (k, t) => input('c_' + k, t, f.content[k] || '', 500, v => set(x => { x.content[k] = v; }), { rows: 2, placeholder: 'z. B. Hackfleisch, Putenfleisch' });
    const pic = f.photo && (photos[id] === f.stamp ? h('button', { className: 'pic', 'aria-label': 'Foto groß zeigen', onclick: () => dialog(h('img', { src: `api/photo/${id}?${f.stamp}`, alt: `Foto: ${f.name}` }), h('div', { className: 'actions' }, h('button', { className: 'sec', onclick: close }, 'Schließen'))) }, h('img', { src: `api/photo/${id}?${f.stamp}`, alt: `Foto: ${f.name}` })) : h('p', { className: 'hint' }, 'Das Foto ist noch auf dem Handy. Es kommt beim nächsten Abgleich.'));
    return [h('h2', {}, f.name), pic,
      h('div', { className: 'actions' }, h('button', { id: 'photo', className: 'sec', disabled: busy, onclick: () => { $('pick').value = ''; $('pick').dataset.field = id; $('pick').click(); } }, busy ? 'Wird gespeichert …' : f.photo ? 'Foto ersetzen' : 'Foto hinzufügen'),
        f.photo && h('button', { className: 'del', disabled: busy, onclick: () => ask('Foto entfernen?', 'Es verschwindet auch vom Handy.', 'Entfernen', () => edit(c => { const x = c.fields.find(q => q.id === id); if (x) { x.photo = false; x.stamp = 0; } }, false)) }, 'Foto entfernen')),
      input('fName', 'Name', f.name, 40, v => { if (v) set(x => { x.name = v; }); else $('fName').value = field().name; }), choose('fDept', 'Abteilung', cfg.depts.map(d => [d.id, d.name]), f.dept, v => set(x => { x.dept = v; })),
      input('fInfo', 'Wo steht das Regal?', f.info, 120, v => set(x => { x.info = v; })),
      text('alle', 'Das liegt hier, Höhe egal'), text('oben', 'Das liegt oben'), text('mitte', 'Das liegt in der Mitte'), text('unten', 'Das liegt unten'),
      h('p', { className: 'hint' }, 'Mehrere Artikel mit Komma trennen. Ein Fragezeichen dahinter heißt: nur vermutet.'),
      h('div', { className: 'actions' }, !p && h('button', { className: 'sec', onclick: () => set(x => { const d = P.deptPos(x.dept, cfg, G) || [BX + BW / 2, BY + BH / 2, 80, 40]; x.pos = L.rect([d[0], d[1], Math.min(80, d[2]), Math.min(40, d[3])]); }) }, 'In den Plan setzen'),
        h('button', { className: 'sec', onclick: () => select(null) }, 'Fertig'),
        h('button', { className: 'del', onclick: () => edit(c => { c.fields = c.fields.filter(x => x.id !== id); for (const i of Object.values(c.items)) if (i.field === id) { i.field = null; i.height = ''; i.note = ''; } }) && toast('Gelöscht. „Rückgängig“ holt es zurück.') }, 'Regalfeld löschen'))];
  }
  function boxPanel(b) {
    const id = b.id, set = fn => edit(c => { const x = c.boxes.find(q => q.id === id); if (x) fn(x); });
    return [h('h2', {}, b.name || 'Regal ohne Namen'), input('bName', 'Beschriftung', b.name, 60, v => set(x => { x.name = v; })), input('bSub', 'Zusatz, kleiner darunter', b.sub, 80, v => set(x => { x.sub = v; })),
      choose('bKind', 'Art', Object.entries(L.KINDS).map(([k, v]) => [k, v[0]]), b.kind, v => set(x => { x.kind = v; })), choose('bSide', 'Schrift steht', Object.entries(L.SIDES), b.side, v => set(x => { x.side = v; })),
      h('div', { className: 'actions' }, h('button', { className: 'sec', onclick: () => set(x => { const cx = x.x + x.w / 2, cy = x.y + x.h / 2, r = inside([cx - x.h / 2, cy - x.w / 2, x.h, x.w]); P.moveBox({ boxes: [x], fields: [] }, G, id, r); x.n = -x.n; }) }, 'Drehen'), h('button', { className: 'sec', onclick: () => select(null) }, 'Fertig'),
        h('button', { className: 'del', onclick: () => edit(c => { c.boxes = c.boxes.filter(x => x.id !== id); }) && toast('Gelöscht. „Rückgängig“ holt es zurück.') }, 'Regal löschen')),
      h('p', { className: 'hint' }, 'Mit den Pfeiltasten geht es genauer, mit Umschalt in größeren Schritten.')];
  }

  $('pick').addEventListener('change', async e => {
    const file = e.target.files[0], id = e.target.dataset.field; if (!file || busy) return;
    const old = cfg.fields.find(f => f.id === id); if (!old) return;
    const was = [old.photo, old.stamp], put = (a, b) => edit(c => { const x = c.fields.find(f => f.id === id); if (x) { x.photo = a; x.stamp = b; } }, false);
    busy = true; render();
    try {
      let blob;
      try {
        const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = h('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) });
        c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .84)); if (!blob) throw 0;
      } catch { throw new Error('Das Bild konnte nicht gelesen werden. JPG oder PNG geht immer.'); }
      const stamp = Math.max(Date.now() + skew, was[1] + 1); if (!await put(true, stamp)) { put(...was); return; }
      const r = await fetch(`/api/photo/${id}?stamp=${stamp}`, { method: 'PUT', headers: { 'X-Einkauf': '1', 'Content-Type': 'image/jpeg' }, body: blob }).catch(() => null);
      if (!r || !r.ok) { await put(...was); throw new Error('Das Foto konnte nicht gespeichert werden.'); }
      photos[id] = stamp; toast('Foto gespeichert.');
    } catch (x) { toast(x.message); } finally { busy = false; render(); }
  });
  $('panel').addEventListener('focusout', () => setTimeout(() => { shownKey = ''; render(); }, 0));
  addEventListener('resize', () => { shownKey = ''; render(); });
  window.Editor = { render };
})();
