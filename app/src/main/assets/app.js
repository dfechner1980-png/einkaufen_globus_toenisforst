'use strict';
const L = window.Logic, G = window.Globus, N = window.Native;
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
  plan: 'M9 4L3 7v13l6-3 6 3 6-3V4l-6 3-6-3zM9 4v13M15 7v13',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
  check: 'M5 12l5 5 9-10', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6'
};
function icon(n, full) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ d: PATHS[n], fill: full ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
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
let sig = read('sig', {}), walk = read('walk', null), prefs = read('prefs', { locate: false });
let watch = { ack: 0, recent: {}, ...read('uhr', {}) };
let radio = null, votes = [], here = null;
let view = 'list', busy = false, again = false, error = '', editDept = null;
const keep = (k, v) => { if (!N.save(k, JSON.stringify(v))) toast('Speichern hat nicht geklappt.'); if (k === 'cfg' || k === 'state') watchSoon(); };
const saveCfg = () => { keep('cfg', cfg); planTouch(); }, saveState = () => keep('state', st);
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
// Nur die Liste neu zeichnen: In den Formularen ginge sonst Getipptes verloren.
const refresh = () => { if (view === 'list') render(); };
async function sync(full) {
  if (!account().ready || !st.entity) return;
  if (busy) { again = true; return; }
  busy = true; refresh();
  try {
    await flush();
    if (full) {
      // Holt Neues sofort aus Google Notizen. Andere Listen kennen den Dienst nicht, das ist in Ordnung.
      try { await call('/api/services/google_keep_sync/request_sync', {}); await wait(2500); } catch (e) { if (e.status === 0 || e.status === 401) throw e; }
    }
    st.items = await fetchItems(); st.synced = Date.now(); error = ''; saveState();
  } catch (e) { error = e instanceof HaError ? e.message : 'Der Abgleich ist fehlgeschlagen.'; }
  busy = false; refresh();
  if (again) { again = false; sync(false); }
}
window.onAppResume = () => { const ue = N.updateError ? N.updateError() : ''; if (ue) toast(ue); listen(); watchTake(); sync(true); planSync(); };
setInterval(() => { if (!document.hidden && view === 'list') sync(false); }, 60000);

/* ---------- Aktionen ---------- */
function setDone(it, done) {
  if (done) watch.recent[it.uid] = Date.now(); else delete watch.recent[it.uid];
  keep('uhr', watch);
  if (it.local) st.queue.find(q => q.local === it.uid).done = done;
  else {
    st.queue = st.queue.filter((q, i) => !(q.type === 'status' && q.uid === it.uid && !(busy && i === 0)));
    st.queue.push({ type: 'status', uid: it.uid, done });
    st.items = st.items.map(x => x.uid === it.uid ? { ...x, done } : x);
  }
  saveState();
}
function toggle(it) { setDone(it, !it.done); render(); sync(false); }
function addItem(name) {
  name = name.trim(); if (!name) return;
  st.queue.push({ type: 'add', local: 'neu-' + uid(), name }); saveState(); render(); sync(false);
}

/* ---------- Uhr ----------
   Die Uhr bekommt die fertige Regalliste und schickt nummerierte Haken zurück. ack = höchste übernommene Nummer. */
let watchT;
function watchSoon() { clearTimeout(watchT); watchT = setTimeout(watchPush, 150); }
/** Offenes und was in den letzten vier Stunden abgehakt wurde, damit der Fortschritt auf der Uhr stimmt. */
function watchPush() {
  const since = Date.now() - 4 * 3600e3;
  for (const id in watch.recent) if (!(watch.recent[id] > since)) delete watch.recent[id];
  const items = L.overlay(st.items, st.queue).filter(i => !i.done || watch.recent[i.uid]);
  N.watch(JSON.stringify({ v: 1, planer: N.planner ? N.planner() : '', bestaetigt: watch.ack, regale: L.watchList(items, cfg) }));
}
function watchTake() {
  let l; try { l = JSON.parse(N.watchInbox()); } catch { return; }
  l = l.filter(x => x.n > watch.ack).sort((a, b) => a.n - b.n); if (!l.length) return;
  for (const x of l) {
    const all = L.overlay(st.items, st.queue);
    // Ein auf dem Handy neu eingetragener Artikel bekommt später eine andere Kennung, dann zählt der Name.
    const it = all.find(i => i.uid === x.uid) || all.find(i => i.name === x.name && i.done !== x.fertig);
    if (it && it.done !== x.fertig) setDone(it, x.fertig);
    watch.ack = x.n;
  }
  keep('uhr', watch); watchSoon(); refresh(); sync(false);
}
window.onWatch = watchTake;

/* ---------- Ansichten ---------- */
const placeText = p => (p.guess ? 'vermutlich: ' : '') + [p.field.name, p.ort || p.height, p.note].filter(Boolean).join(', ');
function go(v) { if (v === 'list' && view !== 'list') setTimeout(planSync, 300); view = v; closeSheet(); render(); scrollTo(0, 0); listen(); }
window.onBack = () => {
  if (!$('sheet').hidden) { closeSheet(); return true; }
  if (view === 'shelf') { go('route'); return true; }
  if (view === 'walk' && walk && walk.field) { walk.field = null; saveWalk(); go('walk'); return true; }
  if (view === 'walk') { go('route'); return true; }
  if (view !== 'list') { go('list'); return true; }
  return false;
};
function head(title, sub, bad, ...btns) {
  $('head').replaceChildren(h('div', { className: 'bar' }, view !== 'list' && iconBtn('back', 'Zurück', window.onBack), h('h1', {}, title), ...btns),
    ...(sub ? [h('div', { className: 'state' + (bad ? ' bad' : '') }, sub)] : []));
}
function render() {
  const inp = $('newItem'), typed = inp ? inp.value : '', focus = inp && document.activeElement === inp;
  ({ list: renderList, route: renderRoute, shelf: renderShelf, walk: renderWalk, plan: renderPlan, prep: renderPrep, setup: renderSetup })[view]();
  if ($('newItem')) { $('newItem').value = typed; if (focus) $('newItem').focus(); }
}
function renderList() {
  const ready = account().ready && st.entity;
  const all = L.overlay(st.items, st.queue), open = all.filter(i => !i.done), done = all.filter(i => i.done);
  const time = st.synced ? new Date(st.synced).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  const sub = busy ? 'Abgleich läuft …' : error || (ready ? `${open.length} offen` + (time ? `, Stand ${time} Uhr` : '') : '');
  head('Einkaufen', sub, !busy && error, ready && iconBtn('sync', 'Jetzt abgleichen', () => sync(true), busy), iconBtn('plan', 'Marktplan', () => go('plan')), iconBtn('map', 'Laufweg und Regale', () => go('route')), iconBtn('gear', 'Einstellungen', () => go('setup')));
  const out = [updNote()].filter(Boolean);
  if (!ready) out.push(h('div', { className: 'empty' }, h('p', {}, 'Verbinde die App zuerst mit Home Assistant.'), h('button', { className: 'btn', onclick: () => go('setup') }, 'Verbinden')));
  else if (!open.length) out.push(h('div', { className: 'empty' }, done.length ? 'Alles im Wagen.' : 'Die Liste ist leer.'));
  if (ready && open.length && here && !L.route(open, cfg).some(g => g.dept && g.dept.id === here.dept)) {
    const d = cfg.depts.find(x => x.id === here.dept);
    if (d) out.push(h('p', { className: 'hint' }, `Du bist vermutlich bei „${d.name}“. Von dort brauchst du nichts mehr.`));
  }
  if (!cfg.template && !prefs.noTemplate) out.push(h('div', { className: 'note' }, h('b', {}, 'Globus Tönisvorst: Laufweg und Regalplan sind da.'),
    h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: useTemplate }, 'Übernehmen'), h('button', { className: 'btn sec', onclick: () => { prefs.noTemplate = true; keep('prefs', prefs); render(); } }, 'Nicht jetzt'))));
  if (ready) out.push(h('button', { className: 'btn sec wide', onclick: () => { prepOff = new Set(); go('prep'); } }, icon('star', true), 'Einkauf vorbereiten'));
  let cool = false;
  for (const g of L.route(open, cfg)) {
    if (g.dept && g.dept.cool && !cool) { cool = true; out.push(h('div', { className: 'round' }, 'Kühlrunde: erst ganz zum Schluss holen')); }
    const at = here && g.dept && g.dept.id === here.dept;
    out.push(h('h2', { className: g.dept && g.dept.cool ? 'cool' : '' }, g.dept ? g.dept.name : 'Noch keiner Abteilung zugeordnet', at && h('span', { className: 'here' }, 'Du bist vermutlich hier')),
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

/* Favoriten und Einkaufsvorbereitung */
let prepOff = new Set();
const favs = () => cfg.favs || (cfg.favs = []), isFav = name => favs().some(x => L.norm(x) === L.norm(name));
function setFav(name, on) {
  name = name.trim(); if (!name) return;
  cfg.favs = favs().filter(x => L.norm(x) !== L.norm(name)); if (on) cfg.favs.push(name);
  saveCfg();
}
const starBtn = (name, on) => h('button', { className: 'icon star', 'aria-label': on ? `${name} aus den Favoriten nehmen` : `${name} zu den Favoriten`, onclick: () => { setFav(name, !on); render(); toast(on ? `„${name}“ ist kein Favorit mehr.` : `„${name}“ ist jetzt Favorit.`); } }, icon('star', on));
function renderPrep() {
  const all = L.overlay(st.items, st.queue), open = all.filter(i => !i.done), on = name => open.some(i => L.norm(i.name) === L.norm(name));
  const chosen = favs().filter(x => !on(x) && !prepOff.has(L.norm(x)));
  head('Einkauf vorbereiten');
  const toggleFav = x => { const n = L.norm(x); if (!prepOff.delete(n)) prepOff.add(n); render(); };
  const favRow = x => {
    const there = on(x), sel = !there && !prepOff.has(L.norm(x));
    const text = [h('b', {}, x), there && h('span', { className: 'hint' }, 'Steht schon auf der Liste')];
    return h('div', { className: 'row pick' + (sel ? ' sel' : '') },
      h('button', { className: 'check', disabled: there, 'aria-pressed': String(sel), 'aria-label': `${x} diesmal ${sel ? 'weglassen' : 'mitnehmen'}`, onclick: () => toggleFav(x) }, h('span', { className: 'box' }, icon('check'))),
      h('button', { className: 'name', disabled: there, onclick: () => toggleFav(x) }, text), starBtn(x, true));
  };
  const groups = L.route(favs().map(name => ({ name })), cfg), more = open.filter((i, k) => !isFav(i.name) && open.findIndex(j => L.norm(j.name) === L.norm(i.name)) === k);
  $('main').replaceChildren(
    favs().length ? h('p', { className: 'hint' }, 'Tippe an, was du diesmal nicht brauchst.') : h('div', { className: 'empty' }, 'Noch keine Favoriten. Tippe unten auf den Stern oder trag hier ein, was ihr immer holt.'),
    ...groups.flatMap(g => [h('h2', {}, g.dept ? g.dept.name : 'Ohne Abteilung'), h('div', { className: 'card' }, g.items.map(i => favRow(i.name)))]),
    h('form', { className: 'inline', onsubmit: e => { e.preventDefault(); const v = $('newFav').value.trim(); if (!v) return; $('newFav').value = ''; setFav(v, true); render(); $('newFav').focus(); } },
      h('input', { type: 'text', id: 'newFav', placeholder: 'Neuer Favorit, z. B. 2 x Milch', 'aria-label': 'Neuer Favorit', autocomplete: 'off', maxLength: 120 }), h('button', { className: 'btn sec' }, 'Merken')),
    ...(more.length ? [h('h2', {}, 'Von deiner jetzigen Liste'), h('div', { className: 'card' }, more.map(i => h('div', { className: 'row' }, h('span', { className: 'name', style: 'padding-left:14px;display:flex;align-items:center' }, i.name), starBtn(i.name, false))))] : []),
    favs().length ? h('div', { className: 'add' }, h('button', { className: 'btn', id: 'addFavs', style: 'flex:1', disabled: !chosen.length, onclick: () => putFavs(chosen) },
      !chosen.length ? 'Alles Gewählte steht auf der Liste' : chosen.length === 1 ? '1 Artikel auf die Liste setzen' : `${chosen.length} Artikel auf die Liste setzen`)) : '');
}
function putFavs(names) {
  const p = L.planFavs(names, L.overlay(st.items, st.queue)), n = p.add.length + p.reopen.length;
  for (const i of p.reopen) {
    st.queue = st.queue.filter((q, k) => !(q.type === 'status' && q.uid === i.uid && !(busy && k === 0)));
    st.queue.push({ type: 'status', uid: i.uid, done: false });
    st.items = st.items.map(x => x.uid === i.uid ? { ...x, done: false } : x);
  }
  for (const name of p.add) st.queue.push({ type: 'add', local: 'neu-' + uid(), name });
  saveState(); go('list'); toast(n === 1 ? '1 Artikel hinzugefügt.' : `${n} Artikel hinzugefügt.`); sync(false);
}

/* ---------- Abgleich mit der Web-App zu Hause ---------- */
const Y = window.Sync;
let pdoc = read('plandoc', {}), pinfo = read('planinfo', { id: '', at: 0, have: {} }), planBusy = false, planT;
const planHave = (id, stamp) => { pinfo.have[id] = stamp; keep('planinfo', pinfo); };
const plan = (method, path, body) => new Promise(r => { const id = ++reqId; pending[id] = r; N.planRequest(id, method, path, body ? JSON.stringify(body) : ''); });
const planFoto = (up, f) => new Promise(r => { const id = ++reqId; pending[id] = r; N.planPhoto(id, up, f.id, String(f.stamp)); });
/** Nach jeder Änderung: Zeitstempel setzen und bald abgleichen. */
function planTouch() {
  if (!N.planner() || !pinfo.id) return;
  Y.stamp(pdoc, cfg, Date.now() + (pinfo.skew || 0), G); keep('plandoc', pdoc);
  clearTimeout(planT); planT = setTimeout(planSync, 1500);
}
// Nur übernehmen, wenn gerade nichts bearbeitet wird, sonst ginge Getipptes verloren.
const planIdle = () => view === 'list' && $('sheet').hidden;
async function planSync(loud) {
  if (!N.planner() || planBusy || (!loud && !planIdle())) return '';
  planBusy = true;
  try {
    const h0 = await plan('GET', '/api/hello'); if (h0.status !== 200) return 'Die Web-App ist gerade nicht erreichbar.';
    const hello = JSON.parse(h0.body); if (hello.app !== 'einkauf' || typeof hello.id !== 'string') return 'Unter dieser Adresse läuft nicht die Einkaufs-Web-App.';
    if ((hello.proto || 1) < Y.PROTO) return 'Bitte zuerst den Docker-Container der Web-App aktualisieren.';
    if (hello.proto > Y.PROTO) return 'Bitte zuerst diese App aktualisieren.';
    if (pinfo.id && pinfo.id !== hello.id) return 'Unter dieser Adresse läuft eine andere Web-App. Verbinde sie in den Einstellungen neu.';
    if (!pinfo.id) {
      // Erste Verbindung: Eigenes mitbringen, Unverändertes aus der Vorlage verdrängt nichts.
      if (!cfg.template) { cfg = L.applyTemplate(cfg, G); keep('cfg', cfg); }
      pdoc = Y.stamp({}, cfg, Date.now(), G); pinfo = { id: hello.id, at: 0, have: Object.fromEntries(cfg.fields.filter(f => f.photo).map(f => [f.id, f.stamp])) };
      keep('plandoc', pdoc); keep('planinfo', pinfo);
    }
    const r = await plan('POST', '/api/sync', { entries: pdoc, proto: Y.PROTO }); if (r.status !== 200) return 'Der Abgleich mit der Web-App ist fehlgeschlagen.';
    if (!loud && !planIdle()) return '';
    const d = JSON.parse(r.body); pdoc = Y.merge(pdoc, d.entries); pinfo.skew = d.now - Date.now(); pinfo.at = Date.now();
    const next = Y.toCfg(pdoc, G), changed = Y.canon(Y.flat(next)) !== Y.canon(Y.flat(cfg));
    cfg = next; sig = L.checkSignals(sig, cfg); keep('cfg', cfg); keep('sig', sig); keep('plandoc', pdoc); keep('planinfo', pinfo);
    if (changed) refresh();
    const ids = new Set(cfg.fields.map(f => f.id));
    for (const id in pinfo.have) if (!ids.has(id)) { N.deletePhoto(id); delete pinfo.have[id]; }
    let got = false;
    for (const f of cfg.fields) {
      if (!f.photo) continue;
      const mine = pinfo.have[f.id] === f.stamp;
      if (mine && d.photos[f.id] !== f.stamp) await planFoto(true, f);
      else if (!mine && d.photos[f.id] === f.stamp && (await planFoto(false, f)).status === 200) { planHave(f.id, f.stamp); got = true; }
    }
    keep('planinfo', pinfo); if (got) refresh();
    updCheck(false);
    return 'ok';
  } catch { return 'Der Abgleich mit der Web-App ist fehlgeschlagen.'; } finally { planBusy = false; }
}
/* ---------- Updates aus der Web-App ---------- */
let upd = null, updAt = 0, updBusy = false;
const updCall = (fn) => new Promise(r => { const id = ++reqId; pending[id] = r; N[fn](id); });
async function updCheck(loud) {
  if (!N.planner() || !N.updateCheck || (!loud && Date.now() - updAt < 10 * 60e3)) return;
  updAt = Date.now();
  let d; try { d = JSON.parse((await updCall('updateCheck')).body); } catch { d = { fehler: true }; }
  upd = d.name ? d : null;
  if (loud) toast(d.fehler ? 'Die Web-App ist gerade nicht erreichbar.' : d.name ? `Version ${d.name} ist da.` : 'Die App ist aktuell.');
  if (view === 'list' || view === 'setup') render();
}
async function updInstall() {
  if (updBusy) return; updBusy = true; render(); toast('Lade das Update …');
  const r = (await updCall('updateInstall')).body; updBusy = false; render();
  toast(r || 'Wird installiert. Die App startet dabei neu.');
}
const updNote = () => upd && h('div', { className: 'note' }, h('b', {}, `Neue Version ${upd.name} ist da (${upd.mb} MB).`),
  h('div', { className: 'btns' }, h('button', { className: 'btn', disabled: updBusy, onclick: updInstall }, updBusy ? 'Lädt …' : 'Jetzt aktualisieren')));

async function planConnect() {
  const url = $('planUrl').value.trim(), old = N.planner(), err = N.setPlanner(url); if (err) return toast(err);
  if (N.planner() !== old) { pinfo = { id: '', at: 0, have: {} }; pdoc = {}; keep('planinfo', pinfo); keep('plandoc', pdoc); }
  if (!url) { render(); return toast('Abgleich abgeschaltet.'); }
  toast('Verbinde …'); const r = await planSync(true); render(); toast(r === 'ok' ? 'Mit der Web-App verbunden.' : r || 'Ein Abgleich läuft schon.');
}

/* Marktplan */
const P = window.Plan, posOf = (field, dept) => P.fieldPos(field, G) || P.deptPos(dept, cfg, G);
const planSvg = (marks, view) => P.draw(cfg, G, marks, view);
/** Ausschnitt rund um eine Stelle, damit die Schrift auf dem Handy lesbar bleibt. */
function planCrop(pos) {
  const [bx, by, bw, bh] = G.box, [x, y, w, d] = pos, W = Math.min(bw, Math.max(620, w + 160)), H = Math.max(W * .62, Math.min(bh, d + 80));
  const lim = (v, a, b) => Math.max(a, Math.min(v, b));
  return planSvg([{ pos }], [lim(x + w / 2 - W / 2, bx, bx + bw - W), lim(y + d / 2 - H / 2, by, Math.max(by, by + bh - H)), W, H]);
}
let planBig = true;
function renderPlan() {
  const groups = L.route(L.overlay(st.items, st.queue).filter(i => !i.done), cfg).filter(g => g.dept);
  head('Marktplan', '', false, h('button', { className: 'btn sec', onclick: () => { planBig = !planBig; render(); } }, planBig ? 'Ganz zeigen' : 'Vergrößern'));
  const shown = groups.filter(g => posOf(null, g.dept.id)), old = document.querySelector('.plan'), left = old ? old.scrollLeft : null;
  const box = h('div', { className: 'plan' + (planBig ? ' big' : ''), tabIndex: 0 }, planSvg(shown.map((g, i) => ({ pos: P.groupPos(g, cfg, G), nr: i + 1 })), G.box));
  $('main').replaceChildren(box, h('p', { className: 'hint' }, 'Nach dem Flucht- und Rettungsplan, Inhalte aus Fotos und Videos. Die Nummern sind deine Stationen für die offenen Artikel.'),
    h('ol', {}, shown.map(g => h('li', {}, h('b', {}, g.dept.name + ': '), g.items.map(i => i.name).join(', ')))));
  if (planBig) box.scrollLeft = left ?? box.scrollWidth;
}
function useTemplate() {
  confirmSheet('Globus-Plan übernehmen?', 'Reihenfolge und Abteilungen werden ersetzt, Umbauten am Marktplan zurückgesetzt. Gemerkte Artikel, eigene Regalfelder und Fotos bleiben erhalten.', 'Übernehmen', () => {
    cfg = L.applyTemplate(cfg, G); saveCfg(); sig = L.checkSignals(sig, cfg); keep('sig', sig); closeSheet(); render(); toast('Plan übernommen.');
  });
}

/* Artikel: Abteilung und Fundort */
function itemSheet(name) {
  const p = L.placeOf(name, cfg);
  const s = { dept: L.deptOf(name, cfg) || '', field: p ? p.field.id : '', height: p ? p.height : '', note: p ? p.merk || p.note : '' };
  const draw = () => {
    const fields = cfg.fields.filter(f => f.dept === s.dept), f = fields.find(x => x.id === s.field);
    const at = p && p.at && f === p.field ? p.at : posOf(f, s.dept), fav = isFav(name);
    openSheet(h('h2', {}, name), h('button', { className: 'btn sec star', 'aria-pressed': String(fav), onclick: () => { setFav(name, !fav); draw(); } }, icon('star', fav), fav ? 'Favorit' : 'Als Favorit merken'), p && h('div', { className: 'place' }, `${placeText(p)} (${p.source})`), f && f.info && h('div', { className: 'hint' }, f.info), at && cfg.template && h('div', { className: 'crop' }, planCrop(at)),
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
  $('main').replaceChildren(
    h('div', { className: 'btns', style: 'margin-top:4px' }, h('button', { className: 'btn', onclick: () => go('walk') }, walk ? 'Rundgang fortsetzen' : 'Rundgang starten')),
    h('p', { className: 'hint' }, 'Beim Rundgang führt dich die App Schritt für Schritt durch den Markt. Von Hand geht es auch: Bring die Abteilungen in die Reihenfolge, in der du daran vorbeikommst. Antippen öffnet die Regalfelder.'),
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
      const f = newField(d.id); render(); fieldSheet(f);
    } }, 'Feld hinzufügen')));
}
let photoFor = null;
function fieldSheet(f) {
  const s = { name: f.name, ...f.content };
  const ta = (k, t) => [h('label', { htmlFor: 'c' + k }, t), h('textarea', { id: 'c' + k, rows: 2, value: s[k] || '', maxLength: 500, placeholder: 'z. B. Hackfleisch, Putenfleisch', oninput: e => { s[k] = e.target.value; } })];
  const store = () => { f.name = s.name.trim() || f.name; f.content = { alle: s.alle || '', oben: s.oben, mitte: s.mitte, unten: s.unten }; saveCfg(); };
  openSheet(h('h2', {}, 'Regalfeld'), h('label', { htmlFor: 'fName' }, 'Name'), h('input', { type: 'text', id: 'fName', value: s.name, maxLength: 40, oninput: e => { s.name = e.target.value; } }),
    ta('alle', 'Das liegt hier, Höhe egal'), ta('oben', 'Das liegt oben'), ta('mitte', 'Das liegt in der Mitte'), ta('unten', 'Das liegt unten'), f.photo && h('img', { className: 'photo', src: photoUrl(f), alt: `Foto von ${f.name}` }),
    h('div', { className: 'btns' }, h('button', { className: 'btn', onclick: () => { store(); closeSheet(); render(); } }, 'Speichern'),
      h('button', { className: 'btn sec', onclick: () => { store(); photoFor = f; $('pickPhoto').value = ''; $('pickPhoto').click(); } }, f.photo ? 'Foto ersetzen' : 'Foto wählen'),
      h('button', { className: 'btn del', onclick: () => confirmSheet(`${f.name} löschen?`, 'Auch das Foto und die dort gemerkten Fundorte gehen verloren.', 'Löschen', () => {
        N.deletePhoto(f.id); cfg.fields = cfg.fields.filter(x => x !== f);
        for (const i of Object.values(cfg.items)) if (i.field === f.id) { i.field = null; i.height = ''; i.note = ''; }
        delete sig[f.id]; keep('sig', sig); saveCfg(); closeSheet(); render();
      }) }, 'Löschen')));
}
$('pickPhoto').addEventListener('change', async e => {
  const file = e.target.files[0], f = photoFor; if (!file || !f) return;
  try {
    const b = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(b.width, b.height));
    const c = h('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) });
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    if (!N.savePhoto(f.id, c.toDataURL('image/jpeg', 0.82).split(',')[1])) throw 0;
    f.photo = true; f.stamp = Date.now(); planHave(f.id, f.stamp); saveCfg(); render(); fieldSheet(f);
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
    h('h2', {}, 'Web-App zu Hause'), h('label', { htmlFor: 'planUrl' }, 'Adresse'), h('input', { type: 'url', id: 'planUrl', value: N.planner(), placeholder: 'http://192.168.1.5:8098', autocapitalize: 'none' }),
    h('p', { className: 'hint' }, N.planner() && pinfo.at ? `Zuletzt abgeglichen: ${new Date(pinfo.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} Uhr.` : 'Gleicht Favoriten, Fundorte und Fotos ab, sobald du im WLAN zu Hause bist. Adresse leeren schaltet es ab.'),
    h('div', { className: 'btns' }, h('button', { className: 'btn sec', onclick: planConnect }, N.planner() ? 'Jetzt abgleichen' : 'Verbinden')),
    ...(N.planner() && N.appVersion ? [h('h2', {}, 'App-Updates'), h('p', { className: 'hint' }, `Installiert ist Build ${N.appVersion()}. Neue Versionen holt die App aus der Web-App, sobald du zu Hause bist.`),
      updNote() || h('div', { className: 'btns' }, h('button', { className: 'btn sec', onclick: () => updCheck(true) }, 'Nach Updates suchen'))] : []),
    h('h2', {}, 'Glutenfrei-Regal'), h('label', { htmlFor: 'extra' }, 'Namenszusatz'),
    h('input', { type: 'text', id: 'extra', value: cfg.extra || '', maxLength: 80, autocomplete: 'off', onchange: e => { cfg.extra = e.target.value.trim(); saveCfg(); toast('Gespeichert.'); } }),
    h('p', { className: 'hint' }, 'Artikel mit diesem Namen dahinter, zum Beispiel Brot, Dinos oder Cornflakes, sucht die App im Glutenfrei-Regal, Nudeln im Vorratsschrank. Käse mit dem Namen sucht sie im Kühlregal gegenüber. Mehrere Namen mit Komma trennen.'),
    h('h2', {}, 'Position im Markt (Versuch)'),
    h('label', { className: 'switch' }, h('input', { type: 'checkbox', id: 'loc', checked: prefs.locate, onchange: e => { if (e.target.checked && !N.signalsAllowed()) { e.target.checked = false; wantLocate = true; N.askSignals(); } else setLocate(e.target.checked); } }), 'In der Liste zeigen, wo ich vermutlich bin'),
    h('p', { className: 'hint' }, Object.keys(sig).length ? `Signale von ${Object.keys(sig).length} Stellen sind gemessen. Gesucht wird nur, solange die Liste offen ist.` : 'Dafür musst du beim Rundgang zuerst Signale messen.'),
    Object.keys(sig).length ? h('button', { className: 'btn del', onclick: () => confirmSheet('Messwerte löschen?', 'Laufweg, Regalfelder und Fotos bleiben erhalten.', 'Löschen', () => { sig = {}; keep('sig', sig); setLocate(false); closeSheet(); render(); }) }, 'Messwerte löschen') : '',
    h('h2', {}, 'Laufweg und Regalkarte'), h('p', { className: 'hint' }, 'Die Datei enthält Laufweg, Regalfelder, gelernte Artikel, Favoriten und gemessene Signale. Fotos und Zugangsdaten sind nicht dabei.'),
    h('div', { className: 'btns' }, h('button', { className: 'btn sec', onclick: useTemplate }, 'Globus-Plan übernehmen'), h('button', { className: 'btn sec', onclick: () => N.exportFile('regalkarte.json', mapText()) }, 'Karte sichern'), h('button', { className: 'btn sec', onclick: () => { $('pickJson').value = ''; $('pickJson').click(); } }, 'Karte laden'), cfg.fields.some(f => f.photo) && h('button', { className: 'btn sec', onclick: shareMap }, 'Karte und Fotos teilen')));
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
    const raw = JSON.parse(await file.text()), c = L.checkConfig(raw), s = L.checkSignals(raw.signals, c);
    confirmSheet('Karte laden?', `${c.depts.length} Abteilungen und ${c.fields.length} Regalfelder ersetzen deine jetzige Karte.`, 'Laden', () => {
      // Fotos liegen nur auf diesem Handy: behalten, wo das Feld gleich geblieben ist.
      for (const f of c.fields) { const o = cfg.fields.find(x => x.id === f.id); f.photo = !!(o && o.photo); f.stamp = o ? o.stamp : 0; }
      for (const o of cfg.fields) if (!c.fields.some(f => f.id === o.id)) N.deletePhoto(o.id);
      c.extra = c.extra || cfg.extra || ''; if (!raw.favs) c.favs = favs(); cfg = c; L.upgradeTemplate(cfg, G); saveCfg(); walk = null; saveWalk();
      sig = raw.signals ? s : L.checkSignals(sig, cfg); keep('sig', sig); closeSheet(); render(); toast('Karte geladen.');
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

/* ---------- Funksignale ---------- */
let wantLocate = false, lastWifi = 0, lastBle = 0, placeSince = 0;
function setLocate(on) { prefs.locate = on; keep('prefs', prefs); votes = []; here = null; listen(); }
function listen() {
  const map = view === 'walk' && walk && walk.signals && walk.dept, find = view === 'list' && prefs.locate && Object.keys(sig).length > 1;
  if (!map && !find) { here = null; votes = []; }
  N.scan(!!(map || find), !!map);
}
window.onSignalPermission = ok => {
  if (wantLocate) { wantLocate = false; if (ok) setLocate(true); }
  else if (walk) { walk.signals = ok; saveWalk(); listen(); }
  if (!ok) toast('Ohne die Freigabe „Genauer Standort“ kann die App keine Signale messen.');
  if (view === 'setup' && $('loc')) $('loc').checked = prefs.locate;
  if (view === 'walk') render();
};
window.onSignals = r => {
  radio = r;
  const newWifi = r.wifiAt > lastWifi && Object.keys(r.wifi).length, ble = Object.keys(r.ble).length;
  if (view === 'walk' && walk && walk.signals && walk.dept) {
    // Nur Messungen zählen, die erst an dieser Stelle begonnen haben.
    const now = Date.now(), w = newWifi && r.wifiAt >= placeSince, b = ble && now - placeSince > 6000 && now - lastBle > 8000;
    if (w || b) { if (L.addSample(sig, walk.field || walk.dept, w ? r.wifi : {}, r.ble)) { keep('sig', sig); lastBle = now; } }
    if (newWifi) lastWifi = r.wifiAt;
    if ($('sigState')) $('sigState').textContent = signalText();
  } else if (view === 'list' && prefs.locate) {
    if (!newWifi && !(ble && Date.now() - lastBle > 4000)) return;
    if (newWifi) lastWifi = r.wifiAt; lastBle = Date.now();
    const p = L.locate(Date.now() - r.wifiAt < 15000 ? r.wifi : {}, r.ble, sig, cfg);
    votes = [...votes, p && p.sure ? p.dept : null].slice(-3);
    // Eine klare Messung zeigt an; widersprechen sich die letzten, lieber nichts behaupten.
    const v = votes.filter(Boolean), top = v[v.length - 1], old = here && here.dept;
    here = top && votes[votes.length - 1] === top && v.filter(x => x === top).length * 2 > v.length ? { dept: top } : v.length ? here : null;
    if ((here && here.dept) !== old) refresh();
  }
};
function signalText() {
  if (!radio) return 'Signale werden gesucht …';
  if (!radio.allowed) return 'Die Freigabe „Genauer Standort“ fehlt.';
  if (!radio.location) return 'Schalte am Handy den Standort ein, sonst sieht die App keine Signale.';
  if (!radio.wifiOn && !Object.keys(radio.ble).length) return 'Schalte am Handy das WLAN ein. Verbinden musst du dich nicht.';
  const n = (sig[walk.field || walk.dept] || []).length, seen = `${Object.keys(radio.wifi).length} WLAN-Sender, ${Object.keys(radio.ble).length} Beacons`;
  return n ? `Signal gemessen (${n}×). In Reichweite: ${seen}.` : 'Messung läuft, bleib kurz stehen. Das kann bis zu zwei Minuten dauern, du kannst auch weitergehen.';
}

/* ---------- Rundgang ---------- */
const saveWalk = () => keep('walk', walk);
const startPlace = () => { placeSince = Date.now(); };
function mapText() { return JSON.stringify({ ...cfg, signals: sig }, null, 1); }
function enterDept(id) { walk.dept = id; walk.field = null; if (!walk.order.includes(id)) walk.order.push(id); saveWalk(); startPlace(); go('walk'); }
function newField(dept) {
  const used = new Set(cfg.fields.filter(f => f.dept === dept).map(f => f.name)); let n = 1; while (used.has('Feld ' + n)) n++;
  const f = { id: 'f' + uid(), dept, name: 'Feld ' + n, photo: false, stamp: 0, content: { oben: '', mitte: '', unten: '' } };
  cfg.fields.push(f); saveCfg(); return f;
}
function captureField() { const f = newField(walk.dept); walk.field = f.id; saveWalk(); startPlace(); go('walk'); N.takePhoto(f.id); }
window.onPhoto = (id, how) => {
  const f = cfg.fields.find(x => x.id === id);
  if (how === 'ok' && f) { f.photo = true; f.stamp = Date.now(); planHave(f.id, f.stamp); saveCfg(); if (view === 'walk' && walk && walk.field === id) render(); }
  else if (how === 'fehler') toast('Das Foto konnte nicht gespeichert werden.');
  else if (how === 'keine') toast('Auf diesem Handy wurde keine Kamera-App gefunden.');
};
function renderWalk() {
  const m = $('main'), btns = (...b) => h('div', { className: 'btns' }, b);
  if (!walk) {
    head('Rundgang');
    const ask = { signals: false };
    m.replaceChildren(h('p', {}, 'Geh einmal in Ruhe deinen normalen Weg durch den Markt. Die App fragt dich an jeder Stelle, was du siehst.'),
      h('ol', {}, h('li', {}, 'Du tippst an, in welcher Abteilung du gerade stehst. So entsteht dein Laufweg.'),
        h('li', {}, 'An wichtigen Regalen, vor allem den Kühlregalen, fotografierst du Abschnitt für Abschnitt.'),
        h('li', {}, 'Du trägst ein, was dort liegt, oder lässt es später anhand der Fotos ergänzen.')),
      h('p', { className: 'hint' }, 'Du kannst jederzeit unterbrechen. Achte darauf, dass keine anderen Leute auf den Fotos sind.'),
      h('label', { className: 'switch' }, h('input', { type: 'checkbox', id: 'withSig', onchange: e => { ask.signals = e.target.checked; } }), 'Unterwegs Funksignale messen'),
      h('p', { className: 'hint' }, 'Damit kann die App später schätzen, in welcher Abteilung du bist. Android fragt dafür nach deinem genauen Standort. Die Messwerte bleiben auf dem Handy, bis du die Karte teilst.'),
      btns(h('button', { className: 'btn', onclick: () => {
        walk = { order: [], dept: null, field: null, signals: false, fields0: cfg.fields.length }; saveWalk();
        if (ask.signals) { if (N.signalsAllowed()) { walk.signals = true; saveWalk(); } else N.askSignals(); }
        go('walk');
      } }, 'Los geht’s')));
    return;
  }
  const d = cfg.depts.find(x => x.id === walk.dept), f = d && cfg.fields.find(x => x.id === walk.field);
  const sigBox = () => walk.signals && h('div', { className: 'sig', id: 'sigState' }, signalText());
  if (walk.done) {
    const photos = cfg.fields.filter(x => x.photo);
    head('Rundgang fertig');
    m.replaceChildren(h('p', {}, `Dein Laufweg hat ${walk.order.length} Abteilungen und ${cfg.fields.length} Regalfelder. Gekühltes kommt in der Liste trotzdem erst am Schluss.`),
      photos.length ? h('p', {}, 'Fehlt noch der Inhalt einiger Felder? Teile die Karte mit den Fotos, zum Beispiel mit Claude. Die ergänzte Datei lädst du danach in den Einstellungen über „Karte laden“.') : '',
      btns(h('button', { className: 'btn', onclick: () => { const on = walk.signals && Object.keys(sig).length > 1; walk = null; saveWalk(); if (on) setLocate(true); go('list'); } }, 'Zur Einkaufsliste'),
        photos.length && h('button', { className: 'btn sec', onclick: shareMap }, 'Karte und Fotos teilen')));
    return;
  }
  if (!d) {
    const left = cfg.depts.filter(x => !walk.order.includes(x.id)), n = walk.order.length;
    head(`Schritt ${n + 1}`);
    m.replaceChildren(h('p', { className: 'ask' }, n ? 'Geh weiter. Welche Abteilung kommt als Nächstes?' : 'Stell dich an den Eingang. Welche Abteilung kommt zuerst?'),
      h('div', { className: 'card' }, left.map(x => h('div', { className: 'row' }, h('button', { className: 'name', style: 'padding-left:14px', onclick: () => enterDept(x.id) }, h('b', {}, x.name))))),
      btns(h('button', { className: 'btn sec', onclick: () => {
        const v = { name: '', cool: false };
        openSheet(h('h2', {}, 'Andere Abteilung'), h('label', { htmlFor: 'wNew' }, 'Name'), h('input', { type: 'text', id: 'wNew', maxLength: 60, oninput: e => { v.name = e.target.value; } }),
          h('label', { className: 'switch' }, h('input', { type: 'checkbox', onchange: e => { v.cool = e.target.checked; } }), 'Gekühlt, erst am Ende holen'),
          btns(h('button', { className: 'btn', onclick: () => { if (!v.name.trim()) return; const id = 'd' + uid(); cfg.depts.push({ id, name: v.name.trim(), cool: v.cool }); saveCfg(); enterDept(id); } }, 'Hier bin ich')));
      } }, 'Andere Abteilung'),
      n > 0 && h('button', { className: 'btn sec', onclick: () => enterDept(walk.order[n - 1]) }, 'Schritt zurück'),
      n > 0 && h('button', { className: 'btn', onclick: () => { L.applyWalk(cfg, walk.order); saveCfg(); walk.done = true; saveWalk(); go('walk'); } }, 'Rundgang beenden')),
      n ? h('p', { className: 'hint' }, 'Bisher: ' + walk.order.map(id => (cfg.depts.find(x => x.id === id) || {}).name).filter(Boolean).join(' → ')) : '');
    return;
  }
  if (f) {
    head(`${d.name}: ${f.name}`);
    const ta = (k, t) => [h('label', { htmlFor: 'w' + k }, t), h('textarea', { id: 'w' + k, rows: 2, maxLength: 500, value: f.content[k], placeholder: 'z. B. Hackfleisch, Putenfleisch', oninput: e => { f.content[k] = e.target.value; }, onchange: saveCfg })];
    m.replaceChildren(sigBox() || '', f.photo ? h('img', { className: 'photo', src: photoUrl(f), alt: `Foto von ${f.name}` }) : h('p', { className: 'hint' }, 'Noch kein Foto.'),
      btns(h('button', { className: 'btn sec', onclick: () => { saveCfg(); N.takePhoto(f.id); } }, f.photo ? 'Foto wiederholen' : 'Foto aufnehmen')),
      h('p', {}, 'Was liegt hier? Das kannst du auch leer lassen und später ergänzen.'), ...ta('oben', 'Oben'), ...ta('mitte', 'Mitte'), ...ta('unten', 'Unten'),
      btns(h('button', { className: 'btn', onclick: () => { saveCfg(); captureField(); } }, 'Nächstes Feld'),
        h('button', { className: 'btn sec', onclick: () => { saveCfg(); walk.dept = walk.field = null; saveWalk(); go('walk'); } }, 'Abteilung fertig'),
        h('button', { className: 'btn del', onclick: () => confirmSheet(`${f.name} verwerfen?`, 'Das Foto und der Inhalt dieses Feldes werden gelöscht.', 'Verwerfen', () => { N.deletePhoto(f.id); delete sig[f.id]; keep('sig', sig); cfg.fields = cfg.fields.filter(x => x !== f); for (const i of Object.values(cfg.items)) if (i.field === f.id) { i.field = null; i.height = ''; i.note = ''; } saveCfg(); walk.field = null; saveWalk(); go('walk'); }) }, 'Feld verwerfen')));
    return;
  }
  const fs = cfg.fields.filter(x => x.dept === d.id);
  head(`Schritt ${walk.order.indexOf(d.id) + 1}: ${d.name}`);
  m.replaceChildren(sigBox() || '', h('p', {}, d.cool ? 'Hier lohnen sich Regalfelder. Fang links an und nimm jede Regaltür oder jeden Abschnitt einzeln auf.' : 'Wenn du hier oft suchst, nimm die Regale abschnittsweise auf. Sonst geh einfach weiter.'),
    btns(h('button', { className: d.cool ? 'btn' : 'btn sec', onclick: captureField }, 'Regalfeld aufnehmen'),
      h('button', { className: d.cool ? 'btn sec' : 'btn', onclick: () => { walk.dept = null; saveWalk(); go('walk'); } }, 'Weiter zur nächsten Abteilung')),
    fs.length ? h('h2', {}, 'Schon aufgenommen') : '', fs.length ? h('div', { className: 'card' }, fs.map(x => h('div', { className: 'row' }, h('button', { className: 'name', style: 'padding-left:14px', onclick: () => { walk.field = x.id; saveWalk(); startPlace(); go('walk'); } }, h('b', {}, x.name), h('span', { className: 'hint' }, Object.values(x.content).filter(Boolean).join(', ') || (x.photo ? 'Foto vorhanden, Inhalt fehlt' : 'Noch leer')))))) : '',
    btns(h('button', { className: 'btn del', onclick: () => { walk.order = walk.order.filter(x => x !== d.id); walk.dept = null; delete sig[d.id]; keep('sig', sig); saveWalk(); go('walk'); } }, 'Falsche Abteilung')));
}
function shareMap() {
  const clean = s => s.replace(/&/g, 'und').replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '');
  const photos = cfg.fields.filter(f => f.photo).map(f => ({ id: f.id, name: `${clean((cfg.depts.find(d => d.id === f.dept) || { name: '' }).name)}_${clean(f.name)}_${f.id}.jpg` }));
  N.share(mapText(), JSON.stringify(photos), 'Das ist meine Regalkarte mit Fotos. Der letzte Teil jedes Dateinamens ist die Kennung des Regalfelds. Bitte ergänze in regalkarte.json, was in jedem Feld oben, in der Mitte und unten liegt, und gib mir die Datei zurück.');
}
window.onShareFailed = () => toast('Teilen hat nicht geklappt.');

if (L.upgradeTemplate(cfg, G)) keep('cfg', cfg);
render(); listen(); watchTake(); watchSoon(); sync(true); planSync();
