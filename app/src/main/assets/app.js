'use strict';
const L = window.Logic, N = window.Native;
const $ = id => document.getElementById(id);

/* ---------- kleine Helfer ---------- */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const PATHS = {
  back: 'M15 5l-7 7 7 7', sync: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  map: 'M4 5h16v14H4zM4 12h16M10 5v14M15 5v14', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  check: 'M5 12l5 5 9-10', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6'
};
function icon(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ d: PATHS[n], fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
  s.append(p); return s;
}
const iconBtn = (n, label, fn, off) => h('button', { className: 'icon', 'aria-label': label, onclick: fn, disabled: !!off, style: off ? 'opacity:.3' : '' }, icon(n));
let toastT;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 3500); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Zustand ---------- */
function read(key, def) { try { return JSON.parse(N.load(key)) || def; } catch { return def; } }
let cfg = read('cfg', null) || L.newConfig();
let st = read('state', { entity: '', items: [], queue: [], synced: 0 });
let view = 'list', busy = false, again = false, error = '', editDept = null;
const keep = (k, v) => { if (!N.save(k, JSON.stringify(v))) toast('Speichern hat nicht geklappt.'); };
const saveCfg = () => keep('cfg', cfg), saveState = () => keep('state', st);
const account = () => { try { return JSON.parse(N.account()); } catch { return {}; } };
const learn = (name, patch) => { const k = L.norm(name); cfg.items[k] = { ...cfg.items[k], ...patch }; saveCfg(); };

/* ---------- Home Assistant ---------- */
const pending = {}; let reqId = 0;
window.onResponse = (id, status, body) => { const p = pending[id]; delete pending[id]; if (p) p({ status, body }); };
const api = (method, path, body) => new Promise(r => { const id = ++reqId; pending[id] = r; N.request(id, method, path, body ? JSON.stringify(body) : ''); });
class HaError extends Error { constructor(s) { super(s === 401 || s === 403 ? 'Home Assistant lehnt den Token ab. Bitte in den Einstellungen prüfen.' : s === 0 ? 'Keine Verbindung. Änderungen sind gespeichert und werden später übertragen.' : s >= 300 && s < 400 ? 'Die Adresse leitet auf eine andere Seite um. Bitte in den Einstellungen prüfen.' : `Home Assistant meldet einen Fehler (${s}).`); this.status = s; } }
async function call(path, body) {
  const r = await api(body ? 'POST' : 'GET', path, body);
  if (r.status < 200 || r.status > 299) throw new HaError(r.status);
  try { return JSON.parse(r.body); } catch { throw new HaError(399); }
}
async function lists() { return (await call('/api/states')).filter(s => s.entity_id.startsWith('todo.')).map(s => ({ id: s.entity_id, name: (s.attributes && s.attributes.friendly_name) || s.entity_id })); }
async function fetchItems() {
  const r = await call('/api/services/todo/get_items?return_response', { entity_id: st.entity, status: ['needs_action', 'completed'] });
  const l = r.service_response && r.service_response[st.entity];
  if (!l) throw new HaError(404);
  return l.items.map(i => ({ uid: i.uid, name: i.summary, done: i.status === 'completed' }));
}
/** Überträgt Wartendes der Reihe nach. Was nicht ankommt, bleibt in der Warteschlange. */
async function flush() {
  while (st.queue.length) {
    const q = st.queue[0];
    try {
      if (q.type === 'status') await call('/api/services/todo/update_item', { entity_id: st.entity, item: q.uid, status: q.done ? 'completed' : 'needs_action' });
      else {
        // Kam ein früherer Versuch doch an, nicht doppelt eintragen.
        const same = q.tries && (await fetchItems()).some(i => !i.done && i.name === q.name);
        q.tries = (q.tries || 0) + 1; saveState();
        if (!same) await call('/api/services/todo/add_item', { entity_id: st.entity, item: q.name });
        if (q.done) {
          const i = (await fetchItems()).find(x => !x.done && x.name === q.name);
          if (i) st.queue.splice(1, 0, { type: 'status', uid: i.uid, done: true });
        }
      }
    } catch (e) {
      q.fails = (q.fails || 0) + 1;
      const gone = e.status === 400 || e.status === 404 || (e.status >= 500 && e.status !== 502 && e.status !== 503 && e.status !== 504 && q.fails >= 3);
      if (!gone) { saveState(); throw e; }
      toast(q.type === 'add' ? `„${q.name}“ konnte nicht eingetragen werden.` : 'Ein Artikel ist nicht mehr auf der Liste.');
    }
    st.queue.splice(st.queue.indexOf(q), 1); saveState();
  }
}
async function sync(full) {
  if (!account().ready || !st.entity) return;
  if (busy) { again = true; return; }
  busy = true; render();
  try {
    await flush();
    if (full) {
      // Holt Neues sofort aus Google Notizen. Andere Listen kennen den Dienst nicht, das ist in Ordnung.
      try { await call('/api/services/google_keep_sync/request_sync', {}); await wait(2500); } catch (e) { if (e.status === 0 || e.status === 401) throw e; }
    }
    st.items = await fetchItems(); st.synced = Date.now(); error = ''; saveState();
  } catch (e) { error = e instanceof HaError ? e.message : 'Der Abgleich ist fehlgeschlagen.'; }
  busy = false; render();
  if (again) { again = false; sync(false); }
}
window.onAppResume = () => sync(true);
setInterval(() => { if (!document.hidden && view === 'list') sync(false); }, 60000);

/* ---------- Aktionen ---------- */
function toggle(it) {
  const done = !it.done;
  if (it.local) st.queue.find(q => q.local === it.uid).done = done;
  else {
    st.queue = st.queue.filter((q, i) => !(q.type === 'status' && q.uid === it.uid && !(busy && i === 0)));
    st.queue.push({ type: 'status', uid: it.uid, done });
    st.items = st.items.map(x => x.uid === it.uid ? { ...x, done } : x);
  }
  saveState(); render(); sync(false);
}
function addItem(name) {
  name = name.trim(); if (!name) return;
  st.queue.push({ type: 'add', local: 'neu-' + uid(), name }); saveState(); render(); sync(false);
}

/* ---------- Ansichten ---------- */
const placeText = p => [p.field.name, p.height, p.note].filter(Boolean).join(', ');
function go(v) { view = v; closeSheet(); render(); scrollTo(0, 0); }
window.onBack = () => {
  if (!$('sheet').hidden) { closeSheet(); return true; }
  if (view === 'shelf') { go('route'); return true; }
  if (view !== 'list') { go('list'); return true; }
  return false;
};
function head(title, sub, bad, ...btns) {
  $('head').replaceChildren(h('div', { className: 'bar' }, view !== 'list' && iconBtn('back', 'Zurück', window.onBack), h('h1', {}, title), ...btns),
    ...(sub ? [h('div', { className: 'state' + (bad ? ' bad' : '') }, sub)] : []));
}
function render() {
  const inp = $('newItem'), typed = inp ? inp.value : '', focus = inp && document.activeElement === inp;
  ({ list: renderList, route: renderRoute, shelf: renderShelf, setup: renderSetup })[view]();
  if ($('newItem')) { $('newItem').value = typed; if (focus) $('newItem').focus(); }
}
function renderList() {
  const ready = account().ready && st.entity;
  const all = L.overlay(st.items, st.queue), open = all.filter(i => !i.done), done = all.filter(i => i.done);
  const time = st.synced ? new Date(st.synced).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  const sub = busy ? 'Abgleich läuft …' : error || (ready ? `${open.length} offen` + (time ? `, Stand ${time} Uhr` : '') : '');
  head('Einkaufen', sub, !busy && error, ready && iconBtn('sync', 'Jetzt abgleichen', () => sync(true), busy), iconBtn('map', 'Laufweg und Regale', () => go('route')), iconBtn('gear', 'Einstellungen', () => go('setup')));
  const out = [];
  if (!ready) out.push(h('div', { className: 'empty' }, h('p', {}, 'Verbinde die App zuerst mit Home Assistant.'), h('button', { className: 'btn', onclick: () => go('setup') }, 'Verbinden')));
  else if (!open.length) out.push(h('div', { className: 'empty' }, done.length ? 'Alles im Wagen.' : 'Die Liste ist leer.'));
  let cool = false;
  for (const g of L.route(open, cfg)) {
    if (g.dept && g.dept.cool && !cool) { cool = true; out.push(h('div', { className: 'round' }, 'Kühlrunde: erst ganz zum Schluss holen')); }
    out.push(h('h2', { className: g.dept && g.dept.cool ? 'cool' : '' }, g.dept ? g.dept.name : 'Noch keiner Abteilung zugeordnet'),
      h('div', { className: 'card' }, g.items.map(i => row(i, g.dept))));
  }
  if (done.length) out.push(h('h2', {}, `Erledigt (${done.length})`), h('div', { className: 'card' }, done.map(i => row(i))));
  if (ready) out.push(h('form', { className: 'add', onsubmit: e => { e.preventDefault(); const v = $('newItem').value; $('newItem').value = ''; addItem(v); } },
    h('input', { type: 'text', id: 'newItem', placeholder: 'Artikel hinzufügen', 'aria-label': 'Artikel hinzufügen', autocomplete: 'off', maxLength: 120 }), h('button', { className: 'btn' }, 'Dazu')));
  $('main').replaceChildren(...out);
}
function row(i, dept) {
  const info = i.done ? null : i.place ? h('span', { className: 'place' }, placeText(i.place)) : !dept ? h('span', { className: 'hint' }, 'Antippen und Abteilung wählen') : dept.cool ? h('span', { className: 'hint' }, 'Platz noch unbekannt') : null;
  return h('div', { className: 'row' + (i.done ? ' done' : '') },
    h('button', { className: 'check', 'aria-label': `${i.name} ${i.done ? 'wieder öffnen' : 'abhaken'}`, onclick: () => toggle(i) }, h('span', { className: 'box' }, icon('check'))),
    h('button', { className: 'name', onclick: () => itemSheet(i.name) }, h('b', {}, i.name), info));
}

/* Artikel: Abteilung und Fundort */
function itemSheet(name) {
  const p = L.placeOf(name, cfg);
  const s = { dept: L.deptOf(name, cfg) || '', field: p ? p.field.id : '', height: p ? p.height : '', note: p ? p.note : '' };
  const draw = () => {
    const fields = cfg.fields.filter(f => f.dept === s.dept), f = fields.find(x => x.id === s.field);
    openSheet(h('h2', {}, name), p && h('div', { className: 'place' }, `${placeText(p)} (${p.source})`),
      h('label', { htmlFor: 'sDept' }, 'Abteilung'),
      h('select', { id: 'sDept', onchange: e => { s.dept = e.target.value; s.field = ''; draw(); } },
        h('option', { value: '', selected: !s.dept }, 'Bitte wählen'), cfg.depts.map(d => h('option', { value: d.id, selected: d.id === s.dept }, d.name))),
      fields.length ? [h('label', {}, 'Hier gefunden'), h('div', { className: 'fields' }, fields.map(x => h('button', { 'aria-pressed': String(x.id === s.field), onclick: () => { s.field = s.field === x.id ? '' : x.id; draw(); } }, x.name)))]
        : s.dept && h('p', { className: 'hint' }, 'Für diese Abteilung gibt es noch keine Regalfelder. Du legst sie unter „Laufweg und Regale“ an.'),
      f && [h('label', {}, 'Höhe'), heights(s, draw), h('label', { htmlFor: 'sNote' }, 'Hinweis (optional)'),
        h('input', { type: 'text', id: 'sNote', value: s.note, maxLength: 120, placeholder: 'z. B. neben dem Hackfleisch', oninput: e => { s.note = e.target.value; } }),
        f.photo && h('img', { className: 'photo', src: photoUrl(f), alt: `Foto von ${f.name}` })],
      h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: () => {
        if (!s.dept) return toast('Bitte zuerst eine Abteilung wählen.');
        learn(name, { dept: s.dept, field: s.field || null, height: s.field ? s.height : '', note: s.field ? s.note.trim() : '' });
        closeSheet(); render(); toast('Gemerkt.');
      } }, 'Merken'), h('button', { className: 'btn sec', onclick: closeSheet }, 'Abbrechen')));
  };
  draw();
}
const heights = (s, draw) => h('div', { className: 'seg' }, ['oben', 'mitte', 'unten'].map(x => h('button', { 'aria-pressed': String(s.height === x), onclick: () => { s.height = s.height === x ? '' : x; draw(); } }, x[0].toUpperCase() + x.slice(1))));

/* Laufweg */
function move(list, i, d) { const [x] = list.splice(i, 1); list.splice(i + d, 0, x); saveCfg(); render(); }
function renderRoute() {
  head('Laufweg und Regale');
  const part = cool => {
    const ds = cfg.depts.filter(d => d.cool === cool);
    return h('div', { className: 'card' }, ds.map((d, i) => {
      const at = cfg.depts.indexOf(d), n = cfg.fields.filter(f => f.dept === d.id).length;
      const swap = o => { const b = cfg.depts.indexOf(ds[i + o]);[cfg.depts[at], cfg.depts[b]] = [cfg.depts[b], cfg.depts[at]]; saveCfg(); render(); };
      return h('div', { className: 'row' }, h('button', { className: 'name', style: 'padding-left:14px', onclick: () => { editDept = d.id; go('shelf'); } }, h('b', {}, d.name), h('span', { className: 'hint' }, n ? (n === 1 ? '1 Regalfeld' : `${n} Regalfelder`) : 'Noch keine Regalfelder')),
        iconBtn('up', `${d.name} nach vorne`, () => swap(-1), i === 0), iconBtn('down', `${d.name} nach hinten`, () => swap(1), i === ds.length - 1));
    }));
  };
  $('main').replaceChildren(h('p', { className: 'hint' }, 'Bring die Abteilungen in die Reihenfolge, in der du daran vorbeikommst. Antippen öffnet die Regalfelder.'),
    h('h2', {}, 'Erste Runde'), part(false), h('h2', { className: 'cool' }, 'Kühlrunde am Ende'), part(true),
    h('div', { className: 'btns' }, h('button', { className: 'btn sec', onclick: () => {
      const name = { v: '' };
      openSheet(h('h2', {}, 'Neue Abteilung'), h('label', { htmlFor: 'dNew' }, 'Name'), h('input', { type: 'text', id: 'dNew', maxLength: 60, oninput: e => { name.v = e.target.value; } }),
        h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: () => { if (!name.v.trim()) return; cfg.depts.push({ id: 'd' + uid(), name: name.v.trim(), cool: false }); saveCfg(); closeSheet(); render(); } }, 'Anlegen')));
    } }, 'Abteilung hinzufügen')));
}

/* Regalfelder einer Abteilung */
const photoUrl = f => `${window.PHOTO_BASE || 'foto/'}${f.id}?${f.stamp}`;
function renderShelf() {
  const d = cfg.depts.find(x => x.id === editDept); if (!d) return go('route');
  const fs = cfg.fields.filter(f => f.dept === d.id);
  head(d.name);
  const step = (f, o) => { const a = cfg.fields.indexOf(f), b = cfg.fields.indexOf(fs[fs.indexOf(f) + o]);[cfg.fields[a], cfg.fields[b]] = [cfg.fields[b], cfg.fields[a]]; saveCfg(); render(); };
  $('main').replaceChildren(
    h('label', { htmlFor: 'dName' }, 'Name der Abteilung'), h('input', { type: 'text', id: 'dName', value: d.name, maxLength: 60, onchange: e => { if (e.target.value.trim()) { d.name = e.target.value.trim(); saveCfg(); render(); } } }),
    h('label', { className: 'switch' }, h('input', { type: 'checkbox', checked: d.cool, onchange: e => { d.cool = e.target.checked; saveCfg(); } }), 'Gekühlt, erst am Ende holen'),
    h('h2', {}, 'Regalfelder in Laufrichtung'),
    fs.length ? h('div', { className: 'card' }, fs.map((f, i) => h('div', { className: 'row' },
      h('button', { className: 'name', style: 'padding-left:14px', onclick: () => fieldSheet(f) }, h('b', {}, f.name), h('span', { className: 'hint' }, Object.values(f.content).filter(Boolean).join(', ') || 'Noch kein Inhalt eingetragen')),
      iconBtn('up', `${f.name} nach vorne`, () => step(f, -1), i === 0), iconBtn('down', `${f.name} nach hinten`, () => step(f, 1), i === fs.length - 1))))
      : h('p', { className: 'hint' }, 'Ein Feld ist eine Regaltür oder ein Regalabschnitt. Geh am Regal entlang und leg für jeden Abschnitt eins an.'),
    h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: () => {
      const used = new Set(fs.map(f => f.name)); let n = 1; while (used.has('Feld ' + n)) n++;
      const f = { id: 'f' + uid(), dept: d.id, name: 'Feld ' + n, photo: false, stamp: 0, content: { oben: '', mitte: '', unten: '' } };
      cfg.fields.push(f); saveCfg(); render(); fieldSheet(f);
    } }, 'Feld hinzufügen')));
}
let photoFor = null;
function fieldSheet(f) {
  const s = { name: f.name, ...f.content };
  const ta = (k, t) => [h('label', { htmlFor: 'c' + k }, t), h('textarea', { id: 'c' + k, rows: 2, value: s[k], maxLength: 500, placeholder: 'z. B. Hackfleisch, Putenfleisch', oninput: e => { s[k] = e.target.value; } })];
  const store = () => { f.name = s.name.trim() || f.name; f.content = { oben: s.oben, mitte: s.mitte, unten: s.unten }; saveCfg(); };
  openSheet(h('h2', {}, 'Regalfeld'), h('label', { htmlFor: 'fName' }, 'Name'), h('input', { type: 'text', id: 'fName', value: s.name, maxLength: 40, oninput: e => { s.name = e.target.value; } }),
    ta('oben', 'Das liegt oben'), ta('mitte', 'Das liegt in der Mitte'), ta('unten', 'Das liegt unten'), f.photo && h('img', { className: 'photo', src: photoUrl(f), alt: `Foto von ${f.name}` }),
    h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: () => { store(); closeSheet(); render(); } }, 'Speichern'),
      h('button', { className: 'btn sec', onclick: () => { store(); photoFor = f; $('pickPhoto').value = ''; $('pickPhoto').click(); } }, f.photo ? 'Foto ersetzen' : 'Foto wählen'),
      h('button', { className: 'btn del', onclick: () => confirmSheet(`${f.name} löschen?`, 'Auch das Foto und die dort gemerkten Fundorte gehen verloren.', 'Löschen', () => {
        N.deletePhoto(f.id); cfg.fields = cfg.fields.filter(x => x !== f);
        for (const i of Object.values(cfg.items)) if (i.field === f.id) { i.field = null; i.height = ''; i.note = ''; }
        saveCfg(); closeSheet(); render();
      }) }, 'Löschen')));
}
$('pickPhoto').addEventListener('change', async e => {
  const file = e.target.files[0], f = photoFor; if (!file || !f) return;
  try {
    const b = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(b.width, b.height));
    const c = h('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) });
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    if (!N.savePhoto(f.id, c.toDataURL('image/jpeg', 0.82).split(',')[1])) throw 0;
    f.photo = true; f.stamp = Date.now(); saveCfg(); render(); fieldSheet(f);
  } catch { toast('Das Bild konnte nicht gelesen werden.'); }
});

/* Einstellungen */
let found = null;
function renderSetup() {
  const a = account(); head('Einstellungen');
  $('main').replaceChildren(
    h('h2', {}, 'Home Assistant'), h('label', { htmlFor: 'url' }, 'Adresse'), h('input', { type: 'url', id: 'url', value: a.url || '', placeholder: 'https://…', autocapitalize: 'none' }),
    h('label', { htmlFor: 'tok' }, 'Langlebiger Zugangstoken'), h('input', { type: 'password', id: 'tok', autocomplete: 'off', placeholder: a.ready ? 'gespeichert, leer lassen zum Behalten' : '' }),
    h('p', { className: 'hint' }, 'Den Token erstellst du in Home Assistant in deinem Profil unter „Sicherheit“. Er wird verschlüsselt nur auf diesem Handy gespeichert.'),
    h('div', { className: 'btns' }, h('button', { className: 'btn', id: 'connect', onclick: connect }, 'Verbinden'), a.ready && h('button', { className: 'btn del', onclick: () => confirmSheet('Zugang entfernen?', 'Adresse und Token werden von diesem Handy gelöscht. Noch nicht übertragene Änderungen gehen verloren.', 'Entfernen', () => { N.clearAccount(); st = { entity: '', items: [], queue: [], synced: 0 }; found = null; error = ''; saveState(); closeSheet(); render(); }) }, 'Zugang entfernen')),
    ...(found || st.entity ? [h('label', { htmlFor: 'ent' }, 'Einkaufsliste'), h('select', { id: 'ent', onchange: e => pick(e.target.value) }, (found || [{ id: st.entity, name: st.entity }]).map(x => h('option', { value: x.id, selected: x.id === st.entity }, x.name)))] : []),
    h('h2', {}, 'Laufweg und Regalkarte'), h('p', { className: 'hint' }, 'Die Datei enthält Laufweg, Regalfelder und gelernte Artikel. Fotos und Zugangsdaten sind nicht dabei.'),
    h('div', { className: 'btns' }, h('button', { className: 'btn sec', onclick: () => N.exportFile('regalkarte.json', JSON.stringify(cfg, null, 1)) }, 'Karte sichern'), h('button', { className: 'btn sec', onclick: () => { $('pickJson').value = ''; $('pickJson').click(); } }, 'Karte laden')));
}
function pick(id) { if (id === st.entity) return; st = { entity: id, items: [], queue: [], synced: 0 }; saveState(); sync(true); }
async function connect() {
  const err = N.setAccount($('url').value, $('tok').value); if (err) return toast(err);
  $('connect').disabled = true; $('connect').textContent = 'Verbinde …';
  try {
    found = await lists();
    if (!found.length) { render(); return toast('Verbunden, aber Home Assistant hat noch keine Liste.'); }
    const best = found.find(x => x.id === st.entity) || found.find(x => /einkauf|shopping/i.test(x.name + x.id)) || found[0];
    if (best.id !== st.entity) { st = { entity: best.id, items: [], queue: [], synced: 0 }; saveState(); }
    go('list'); toast(`Verbunden mit „${best.name}“.`); sync(true);
  } catch (e) { render(); toast(e.status === 0 ? 'Home Assistant ist unter dieser Adresse nicht erreichbar.' : e.message); }
}
window.onExport = ok => toast(ok ? 'Karte gesichert.' : 'Die Karte konnte nicht gesichert werden.');
$('pickJson').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const c = L.checkConfig(JSON.parse(await file.text()));
    confirmSheet('Karte laden?', `${c.depts.length} Abteilungen und ${c.fields.length} Regalfelder ersetzen deine jetzige Karte.`, 'Laden', () => {
      // Fotos liegen nur auf diesem Handy: behalten, wo das Feld gleich geblieben ist.
      for (const f of c.fields) { const o = cfg.fields.find(x => x.id === f.id); f.photo = !!(o && o.photo); f.stamp = o ? o.stamp : 0; }
      for (const o of cfg.fields) if (!c.fields.some(f => f.id === o.id)) N.deletePhoto(o.id);
      cfg = c; saveCfg(); closeSheet(); render(); toast('Karte geladen.');
    });
  } catch (x) { toast(x instanceof SyntaxError ? 'Das ist keine Regalkarte.' : x.message); }
});

/* Blatt von unten */
let opener;
function openSheet(...kids) {
  const s = $('sheet'), old = s.firstChild, top = old ? old.scrollTop : 0;
  if (s.hidden) opener = document.activeElement;
  const box = h('div', { className: 'sheet', role: 'dialog', 'aria-modal': 'true', tabIndex: -1 }, kids.flat(2));
  s.replaceChildren(box); s.hidden = false; box.scrollTop = top; box.focus();
}
function closeSheet() { if ($('sheet').hidden) return; $('sheet').hidden = true; $('sheet').replaceChildren(); if (opener && opener.isConnected) opener.focus(); }
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
function confirmSheet(title, text, yes, fn) { openSheet(h('h2', {}, title), h('p', {}, text), h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: fn }, yes), h('button', { className: 'btn sec', onclick: closeSheet }, 'Abbrechen'))); }

render(); sync(true);
