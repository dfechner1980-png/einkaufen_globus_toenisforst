'use strict';
const L = window.Logic, G = window.Globus, Y = window.Sync, $ = id => document.getElementById(id);
let doc = {}, cfg = null, photos = {}, list = [], off = new Set(), sel = null, skew = 0, listError = '', ready = true, pulling = false, shown = '';

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat(2).filter(x => x != null && x !== false)); return e;
}
let tt; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 3500); }
async function call(path, body) {
  let r; try { r = await fetch(path, body ? { method: 'POST', headers: { 'X-Einkauf': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); } catch { throw new Error('Die Web-App antwortet nicht.'); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Das hat nicht geklappt.'); return d;
}

/* Planungsdaten: lokal ändern, stempeln, abgleichen */
function take(r) { skew = r.now - Date.now(); doc = Y.merge(doc, r.entries); photos = r.photos; cfg = Y.toCfg(doc, G); }
async function change(fn) { fn(cfg); Y.stamp(doc, cfg, Date.now() + skew, G); render(); try { take(await call('/api/sync', { entries: doc })); render(); } catch (e) { toast(e.message + ' Die Änderung wird später gespeichert.'); } }
async function pull() {
  if (pulling) return; pulling = true;
  try { take(await call('/api/sync', { entries: doc })); } catch { /* Anzeige kommt über die Liste */ }
  try { if (ready) { list = (await call('/api/list')).items; listError = ''; } } catch (e) { listError = e.message; }
  pulling = false; render();
}
async function act(body, done) { try { const r = await call('/api/list', body); list = r.items; listError = ''; if (done) done(r); } catch (e) { toast(e.message); } render(); }

const isFav = n => cfg.favs.some(x => L.norm(x) === L.norm(n));
const setFav = (n, on) => change(c => { c.favs = c.favs.filter(x => L.norm(x) !== L.norm(n)); if (on) c.favs.push(n); });
const star = n => { const on = isFav(n); return h('button', { className: 'plain star', title: on ? 'Favorit entfernen' : 'Als Favorit merken', 'aria-label': `${n}: ${on ? 'Favorit entfernen' : 'als Favorit merken'}`, onclick: () => setFav(n, !on) }, on ? '★' : '☆'); };
const place = p => (p.guess ? 'vermutlich: ' : '') + [p.field.name, p.height, p.note].filter(Boolean).join(', ');

function render() {
  if (!cfg) return;
  const open = list.filter(i => !i.done), done = list.filter(i => i.done);
  $('state').textContent = !ready ? 'Noch nicht mit Home Assistant verbunden.' : listError || `${open.length} offene Artikel`; $('state').className = listError || !ready ? 'bad' : '';
  // Unverändertes nicht neu zeichnen, sonst verliert man beim Bedienen den Fokus.
  const now = Y.canon([doc, list, [...off], sel, ready, photos]); if (now === shown) return; shown = now;
  const act2 = document.activeElement, key = act2 && act2.getAttribute('aria-label');
  renderFavs(open); renderList(open, done); renderPlan(open); renderDetail();
  if (key && !act2.isConnected) { const n = [...document.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === key); if (n) n.focus(); }
  $('known').replaceChildren(...[...new Set([...cfg.favs, ...list.map(i => i.name)])].sort((a, b) => a.localeCompare(b, 'de')).map(n => h('option', { value: n })));
}
function renderFavs(open) {
  const there = n => open.some(i => L.norm(i.name) === L.norm(n)), chosen = cfg.favs.filter(n => !there(n) && !off.has(L.norm(n)));
  $('favs').replaceChildren(
    cfg.favs.length ? h('p', { className: 'hint' }, 'Haken entfernen, was diesmal nicht gebraucht wird.') : h('p', { className: 'hint' }, 'Noch keine Favoriten. Klick in der Liste auf den Stern oder trag hier ein, was ihr immer holt.'),
    ...L.route(cfg.favs.map(name => ({ name })), cfg).flatMap(g => [h('h3', {}, g.dept ? g.dept.name : 'Ohne Abteilung'), h('div', { className: 'card' }, g.items.map(({ name }) => {
      const t = there(name), n = L.norm(name), id = 'f_' + cfg.favs.indexOf(name);
      return h('div', { className: 'row' }, h('input', { type: 'checkbox', id, checked: t || !off.has(n), disabled: t, 'aria-label': `${name} mitnehmen`, onchange: e => { e.target.checked ? off.delete(n) : off.add(n); render(); } }),
        h('label', { className: 'name', htmlFor: id }, name, t && h('small', { className: 'dim' }, 'steht schon auf der Liste')), star(name));
    }))]),
    cfg.favs.length ? h('button', { className: 'full', id: 'putFavs', disabled: !chosen.length || !ready, onclick: () => act({ op: 'add', names: chosen }, r => { off.clear(); toast(`${r.added} Artikel auf die Liste gesetzt.`); }) }, chosen.length ? `${chosen.length} auf die Liste setzen` : 'Alles Gewählte steht auf der Liste') : '',
    h('form', { className: 'full', onsubmit: e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (v) { i.value = ''; setFav(v, true); } } }, h('input', { id: 'newFav', placeholder: 'Neuer Favorit, z. B. 2 x Milch', 'aria-label': 'Neuer Favorit', maxLength: 120, autocomplete: 'off' }), h('button', { className: 'sec' }, 'Merken')));
}
function renderList(open, done) {
  const row = i => h('div', { className: 'row' + (i.done ? ' done' : '') + (sel === i.uid ? ' on' : '') },
    h('input', { type: 'checkbox', checked: i.done, 'aria-label': `${i.name} erledigt`, onchange: e => act({ op: 'status', uid: i.uid, done: e.target.checked }) }),
    h('button', { className: 'name', 'aria-label': `${i.name} bearbeiten`, onclick: () => { sel = sel === i.uid ? null : i.uid; render(); } }, i.name, !i.done && (i.place ? h('small', {}, place(i.place)) : !L.deptOf(i.name, cfg) && h('small', { className: 'dim' }, 'Anklicken und Abteilung wählen'))),
    !i.done && star(i.name), h('button', { className: 'plain', 'aria-label': `${i.name} löschen`, title: 'Von der Liste nehmen', onclick: () => act({ op: 'remove', uids: [i.uid] }) }, '✕'));
  const out = []; let cool = false;
  for (const g of L.route(open, cfg)) {
    if (g.dept && g.dept.cool && !cool) { cool = true; out.push(h('div', { className: 'round' }, 'Kühlrunde: erst ganz zum Schluss')); }
    out.push(h('h3', { className: g.dept && g.dept.cool ? 'cool' : '' }, g.dept ? g.dept.name : 'Noch keiner Abteilung zugeordnet'), h('div', { className: 'card' }, g.items.map(row)));
  }
  if (!open.length) out.push(h('p', { className: 'hint' }, ready ? 'Die Liste ist leer.' : 'Verbinde zuerst Home Assistant in den Einstellungen.'));
  if (done.length) out.push(h('h3', {}, `Erledigt (${done.length})`), h('div', { className: 'card' }, done.map(row)),
    h('button', { className: 'del', onclick: () => ask(`${done.length} erledigte Artikel löschen?`, 'Sie verschwinden auch aus Google Notizen.', 'Löschen', () => act({ op: 'remove', uids: done.map(i => i.uid) })) }, 'Erledigte löschen'));
  $('list').replaceChildren(...out);
}
function renderPlan(open) {
  const ns = 'http://www.w3.org/2000/svg', el = (t, a, x) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (x != null) e.textContent = x; return e; };
  const [bx, by, bw, bh] = G.box, s = el('svg', { viewBox: G.box.join(' '), role: 'img', 'aria-label': 'Marktplan mit Stationen' });
  s.append(el('image', { href: 'plan.svg', x: bx, y: by, width: bw, height: bh }));
  L.route(open, cfg).filter(g => g.dept && G.pos[g.dept.id]).forEach((g, n) => {
    const [x, y, w, d] = G.pos[g.dept.id];
    s.append(el('circle', { cx: x + w / 2, cy: y + d / 2, r: 20, fill: '#c2185b', stroke: '#fff', 'stroke-width': 4 }), el('text', { x: x + w / 2, y: y + d / 2 + 8, 'text-anchor': 'middle', 'font-size': 23, 'font-weight': 700, fill: '#fff' }, n + 1));
  });
  const i = list.find(x => x.uid === sel), p = i && L.placeOf(i.name, cfg), at = i && ((p && G.pos[p.field.id]) || G.pos[L.deptOf(i.name, cfg)]);
  if (at) s.append(el('rect', { x: at[0] - 5, y: at[1] - 5, width: at[2] + 10, height: at[3] + 10, rx: 6, fill: '#c2185b', 'fill-opacity': .25, stroke: '#c2185b', 'stroke-width': 5 }));
  $('plan').replaceChildren(s);
}
function renderDetail() {
  const i = list.find(x => x.uid === sel); if (!i) return $('detail').replaceChildren(h('p', { className: 'hint' }, 'Klick einen Artikel an, um Platz und Abteilung zu sehen oder zu ändern.'));
  const p = L.placeOf(i.name, cfg), s = { dept: L.deptOf(i.name, cfg) || '', field: p ? p.field.id : '', height: p ? p.height : '', note: p ? p.note : '', name: i.name };
  const draw = () => {
    const fs = cfg.fields.filter(f => f.dept === s.dept), f = fs.find(x => x.id === s.field), opt = (v, t, on) => h('option', { value: v, selected: on }, t);
    $('detail').replaceChildren(h('div', { className: 'card' }, h('div', { className: 'grid' },
      h('label', {}, h('span', {}, 'Name'), h('input', { id: 'dName', value: s.name, maxLength: 120, oninput: e => { s.name = e.target.value; } })),
      h('label', {}, h('span', {}, 'Abteilung'), h('select', { id: 'dDept', onchange: e => { s.dept = e.target.value; s.field = ''; draw(); } }, opt('', 'Bitte wählen', !s.dept), cfg.depts.map(d => opt(d.id, d.name, d.id === s.dept)))),
      h('label', {}, h('span', {}, 'Regal'), h('select', { id: 'dField', disabled: !fs.length, onchange: e => { s.field = e.target.value; draw(); } }, opt('', fs.length ? 'Unbekannt' : 'Noch keine Regale', !s.field), fs.map(x => opt(x.id, x.name, x.id === s.field)))),
      h('label', {}, h('span', {}, 'Höhe'), h('select', { id: 'dHeight', disabled: !f, onchange: e => { s.height = e.target.value; } }, opt('', 'Egal', !s.height), ['oben', 'mitte', 'unten'].map(x => opt(x, x[0].toUpperCase() + x.slice(1), x === s.height)))),
      h('label', {}, h('span', {}, 'Hinweis'), h('input', { id: 'dNote', value: s.note, disabled: !f, maxLength: 120, placeholder: 'z. B. neben dem Hackfleisch', oninput: e => { s.note = e.target.value; } }))),
      f && f.info && h('p', { className: 'hint' }, f.info), f && photos[f.id] && h('img', { src: `api/photo/${f.id}?${photos[f.id]}`, alt: `Foto: ${f.name}` }),
      h('div', { className: 'actions' }, h('button', { onclick: async () => {
        const name = s.name.trim() || i.name;
        if (name !== i.name) { let ok = false; await act({ op: 'rename', uid: i.uid, name }, () => { ok = true; }); if (!ok) return; }
        if (s.dept) await change(c => { c.items[L.norm(name)] = { dept: s.dept, field: s.field || null, height: s.field ? s.height : '', note: s.field ? s.note.trim() : '' }; });
        sel = null; render(); toast('Gespeichert.');
      } }, 'Speichern'), h('button', { className: 'sec', onclick: () => { sel = null; render(); } }, 'Schließen'))));
  };
  draw();
}

/* Dialoge */
function dialog(...k) { $('dlg').replaceChildren(...k.flat().filter(Boolean)); if (!$('dlg').open) $('dlg').showModal(); }
const close = () => $('dlg').close();
function ask(t, x, yes, fn) { dialog(h('h2', {}, t), h('p', {}, x), h('div', { className: 'actions' }, h('button', { onclick: () => { close(); fn(); } }, yes), h('button', { className: 'sec', onclick: close }, 'Abbrechen'))); }
async function setup() {
  let s; try { s = await call('/api/setup'); } catch (e) { return toast(e.message); }
  const v = { url: s.url, token: '', entity: s.entity }, err = h('p', { className: 'hint', role: 'alert' });
  const extra = h('input', { id: 'sExtra', value: cfg.extra, maxLength: 80 });
  dialog(h('h2', {}, 'Einstellungen'), h('form', { style: 'display:block', onsubmit: async e => {
    e.preventDefault(); err.textContent = 'Verbinde …';
    try { await call('/api/setup', v); ready = true; if (extra.value.trim() !== cfg.extra) await change(c => { c.extra = extra.value.trim(); }); close(); toast('Gespeichert.'); pull(); } catch (x) { err.textContent = x.message; }
  } },
    h('label', {}, h('span', {}, 'Adresse von Home Assistant'), h('input', { id: 'sUrl', value: v.url, placeholder: 'http://192.168.1.2:8123', oninput: e => { v.url = e.target.value; } })),
    h('label', {}, h('span', {}, 'Langlebiger Zugangstoken'), h('input', { id: 'sTok', type: 'password', autocomplete: 'off', placeholder: s.ready ? 'gespeichert, leer lassen zum Behalten' : '', oninput: e => { v.token = e.target.value; } })),
    s.lists.length ? h('label', {}, h('span', {}, 'Einkaufsliste'), h('select', { onchange: e => { v.entity = e.target.value; } }, s.lists.map(l => h('option', { value: l.id, selected: l.id === s.entity }, l.name)))) : '',
    h('label', {}, h('span', {}, 'Namenszusatz für das Glutenfrei-Regal'), extra), err,
    h('div', { className: 'actions' }, h('button', {}, 'Speichern'), h('button', { type: 'button', className: 'sec', onclick: close }, 'Abbrechen'))));
}
$('setup').onclick = setup;
$('refresh').onclick = async e => { e.target.disabled = true; try { list = (await call('/api/refresh', {})).items; listError = ''; toast('Aktualisiert.'); } catch (x) { toast(x.message); } e.target.disabled = false; render(); };
$('add').onsubmit = e => { e.preventDefault(); const names = $('names').value.split(/[,;\n]/).map(x => x.trim()).filter(Boolean); if (!names.length) return; act({ op: 'add', names }, r => { $('names').value = ''; if (r.there.length) toast(`Steht schon drauf: ${r.there.join(', ')}`); }); };
(async () => {
  try { const x = await call('/api/hello'); ready = x.ready; take(await call('/api/plan')); } catch (e) { $('state').textContent = e.message; return setTimeout(() => location.reload(), 8000); }
  render(); if (!ready) setup(); pull(); setInterval(() => { if (!document.hidden && !$('dlg').open) pull(); }, 8000);
})();
