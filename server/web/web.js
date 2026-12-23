'use strict';
const L = window.Logic, G = window.Globus, Y = window.Sync, P = window.Plan, $ = id => document.getElementById(id);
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
async function change(fn) { cfg = Y.toCfg(doc, G); fn(cfg); Y.stamp(doc, cfg, Date.now() + skew, G); render(); try { take(await call('/api/sync', { entries: doc, proto: Y.PROTO })); render(); return true; } catch (e) { toast(e.message + ' Die Änderung wird später gespeichert.'); return false; } }
async function pull() {
  if (pulling) return; pulling = true;
  try { take(await call('/api/sync', { entries: doc, proto: Y.PROTO })); } catch { /* Anzeige kommt über die Liste */ }
  try { if (ready) { setList((await call('/api/list')).items); listError = ''; } } catch (e) { listError = e.message; }
  pulling = false; render();
}
async function act(body, done) { try { const r = await call('/api/list', body); setList(r.items); listError = ''; if (done) done(r); } catch (e) { toast(e.message); } render(); }

/* Anzahl: sofort anzeigen, erst nach einer kurzen Pause speichern. Bis dahin gilt die eigene Eingabe vor dem, was vom Server kommt. */
const pend = new Map();
function setList(items) { list = items.map(i => pend.has(i.uid) ? { ...i, name: pend.get(i.uid).name } : i); }
function count(i, d) {
  const name = L.mitAnzahl(i.name, L.anzahl(i.name).n + d); if (name === i.name) return;
  clearTimeout((pend.get(i.uid) || {}).timer);
  const p = { name }; pend.set(i.uid, p); setList(list); render();
  p.timer = setTimeout(async () => {
    let r, err; try { r = await call('/api/list', { op: 'rename', uid: i.uid, name }); } catch (e) { err = e; }
    if (pend.get(i.uid) !== p) return;
    pend.delete(i.uid); if (err) { toast(err.message); return pull(); }
    setList(r.items); render();
  }, 700);
}
const amount = i => { const { n, name } = L.anzahl(i.name); return h('span', { className: 'amount', role: 'group', 'aria-label': `Anzahl ${name}` },
  h('button', { className: 'plain', title: 'Einer weniger', 'aria-label': `${name}: einer weniger`, disabled: n < 2, onclick: () => count(i, -1) }, '−'), h('b', { 'aria-live': 'polite' }, String(n)),
  h('button', { className: 'plain', title: 'Einer mehr', 'aria-label': `${name}: einer mehr`, disabled: n > 98, onclick: () => count(i, 1) }, '+')); };
const isFav = n => cfg.favs.some(x => L.norm(x) === L.norm(n));
const setFav = (n, on) => change(c => { c.favs = c.favs.filter(x => L.norm(x) !== L.norm(n)); if (on) c.favs.push(n); });
const star = n => { const on = isFav(n); return h('button', { className: 'plain star', title: on ? 'Favorit entfernen' : 'Als Favorit merken', 'aria-label': `${n}: ${on ? 'Favorit entfernen' : 'als Favorit merken'}`, onclick: () => setFav(n, !on) }, on ? '★' : '☆'); };
const place = p => (p.guess ? 'vermutlich: ' : '') + [p.field.name, p.ort || p.height, p.note].filter(Boolean).join(', ');

function render() {
  if (!cfg) return;
  const open = list.filter(i => !i.done), done = list.filter(i => i.done);
  $('state').textContent = !ready ? 'Noch nicht mit Home Assistant verbunden.' : listError || `${open.length} offene Artikel`; $('state').className = listError || !ready ? 'bad' : '';
  if (window.Editor) window.Editor.render();
  // Unverändertes nicht neu zeichnen, sonst verliert man beim Bedienen den Fokus.
  const now = Y.canon([cfg, list, [...off], sel, ready, photos]); if (now === shown) return; shown = now;
  const act2 = document.activeElement, key = act2 && act2.getAttribute('aria-label');
  renderFavs(open); renderList(open, done); renderPlan(open); renderDetail();
  if (key && !act2.isConnected) { const n = [...document.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === key); if (n) n.focus(); }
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
    h('button', { className: 'name', 'aria-label': `${i.name} bearbeiten`, onclick: () => { sel = sel === i.uid ? null : i.uid; render(); } }, i.done ? i.name : L.anzahl(i.name).name, !i.done && (i.place ? h('small', {}, place(i.place)) : !L.deptOf(i.name, cfg) && h('small', { className: 'dim' }, 'Anklicken und Abteilung wählen'))),
    !i.done && amount(i), !i.done && star(i.name), h('button', { className: 'plain', 'aria-label': `${i.name} löschen`, title: 'Von der Liste nehmen', onclick: () => act({ op: 'remove', uids: [i.uid] }) }, '✕'));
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
  const marks = L.route(open, cfg).filter(g => g.dept).map(g => P.groupPos(g, cfg, G)).filter(Boolean).map((pos, n) => ({ pos, nr: n + 1, bare: true }));
  const i = list.find(x => x.uid === sel), p = i && L.placeOf(i.name, cfg), at = i && ((p && p.at) || P.fieldPos(p && p.field, G) || P.deptPos(L.deptOf(i.name, cfg), cfg, G));
  if (at) marks.push({ pos: at });
  $('plan').replaceChildren(P.draw(cfg, G, marks));
}
function renderDetail() {
  const i = list.find(x => x.uid === sel); if (!i) return $('detail').replaceChildren(h('p', { className: 'hint' }, 'Klick einen Artikel an, um Platz und Abteilung zu sehen oder zu ändern.'));
  const p = L.placeOf(i.name, cfg), s = { dept: L.deptOf(i.name, cfg) || '', field: p ? p.field.id : '', height: p ? p.height : '', note: p ? p.merk || p.note : '', name: i.name };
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
$('refresh').onclick = async e => { e.target.disabled = true; try { setList((await call('/api/refresh', {})).items); listError = ''; toast('Aktualisiert.'); } catch (x) { toast(x.message); } e.target.disabled = false; render(); };
/* Hinzufügen mit Vorschlägen. Antippen oder Pfeil + Enter setzt den Artikel gleich auf die Liste, Tab übernimmt nur den Namen.
   Oben steht, was wir kennen, darunter Produkte aus der Suche des Marktes, sobald sie da sind. */
const V = window.Vorschlag, SORT = window.Sortiment.TERMS.map(t => V.schoen(t.n)), MAXTIPS = 8;
let tips = [], tip = -1, tipInfo = '', katT = 0, katNr = 0;
function addNames() {
  const text = $('names').value, names = text.split(/[,;\n]/).map(x => x.trim()).filter(Boolean); hideTips(); if (!names.length) return;
  act({ op: 'add', names }, r => { if ($('names').value === text) $('names').value = ''; if (r.there.length) toast(`Steht schon drauf: ${r.there.join(', ')}`); });
}
function hideTips() { clearTimeout(katT); katNr++; tips = []; tip = -1; tipInfo = ''; drawTips(); }
function tipText(t, on) {
  if (on.has(L.norm(t.name))) return 'steht schon auf der Liste';
  if (!t.kat) { const p = L.placeOf(t.name, cfg); return p ? place(p) : ''; }
  const m = L.ausKatalog(t.kat, cfg), f = m && cfg.fields.find(x => x.id === m.field);
  return [t.kat.menge, f && f.name, m ? m.note : t.kat.regal ? `Regal ${t.kat.regal}` : 'ohne Regalangabe'].filter(Boolean).join(', ');
}
function drawTips() {
  const e = $('names'), on = new Set(list.filter(i => !i.done).map(i => L.norm(i.name))), kat1 = tips.findIndex(t => t.kat);
  $('tips').hidden = !tips.length && !tipInfo; e.setAttribute('aria-expanded', String(!!tips.length));
  if (tip < 0) e.removeAttribute('aria-activedescendant'); else e.setAttribute('aria-activedescendant', 'tip' + tip);
  $('tips').replaceChildren(...tips.flatMap((t, i) => { const x = tipText(t, on);
    return [i === kat1 && h('li', { role: 'presentation', className: 'head' }, 'Aus der Globus-Suche'),
      h('li', { id: 'tip' + i, role: 'option', 'aria-selected': String(i === tip), onmousedown: m => m.preventDefault(), onclick: () => take1(i) }, h('b', {}, (isFav(t.name) ? '★ ' : '') + t.name), x && h('small', {}, x))].filter(Boolean); }),
    tipInfo ? h('li', { role: 'presentation', className: 'head' }, tipInfo) : '');
  if (tip >= 0) $('tip' + tip).scrollIntoView({ block: 'nearest' });
}
function take1(i, onlyName) {
  const e = $('names'), t = tips[i], m = t.kat && L.ausKatalog(t.kat, cfg), k = L.norm(t.name), old = cfg.items[k];
  // Den Platz merken, damit ihn auch das Handy kennt. Von Hand Eingetragenes bleibt.
  if (m && (!old || /^Regal \d/.test(old.note)) && Y.canon(old) !== Y.canon(m)) change(c => { c.items[k] = m; });
  e.value = V.setze(e.value, t.name); e.focus(); if (onlyName) hideTips(); else addNames();
}
function findTips() {
  if (!cfg) return;
  clearTimeout(katT); const nr = ++katNr, wort = V.teile($('names').value).wort;
  const own = V.finde(wort, [cfg.favs, list.map(i => i.name), Object.keys(cfg.items).map(V.schoen), SORT], MAXTIPS).map(name => ({ name }));
  tips = own; tip = -1; tipInfo = ''; drawTips();
  if (wort.length < 3) return;
  katT = setTimeout(async () => {
    if (!own.length) { tipInfo = 'Suche im Globus …'; drawTips(); }
    let r; try { r = await call('/api/katalog?q=' + encodeURIComponent(wort)); } catch { r = { items: [], fehler: true }; }
    if (nr !== katNr) return;
    const kat = V.katalog(wort, r.items, own.map(t => t.name)), chosen = tip >= 0 ? tips[tip].name : null;
    tips = [...own.slice(0, Math.max(MAXTIPS / 2, MAXTIPS - kat.length)), ...kat.map(p => ({ name: p.name, kat: p }))].slice(0, MAXTIPS);
    tip = chosen ? tips.findIndex(t => t.name === chosen) : -1;
    tipInfo = r.fehler ? 'Die Globus-Suche ist gerade nicht erreichbar.' : tips.length ? '' : 'Nichts gefunden. Du kannst den Artikel trotzdem eintragen.'; drawTips();
  }, 450);
}
$('names').addEventListener('input', findTips);
$('names').addEventListener('blur', hideTips);
$('names').addEventListener('keydown', e => {
  if (e.isComposing) return; if (!tips.length) { if (e.key === 'Escape') hideTips(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = tips.length + 1; tip = (tip + 1 + (e.key === 'ArrowDown' ? 1 : n - 1)) % n - 1; drawTips(); }
  else if (e.key === 'Enter' && tip >= 0) { e.preventDefault(); take1(tip); }
  else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); take1(Math.max(tip, 0), true); }
  else if (e.key === 'Escape') { e.preventDefault(); hideTips(); }
});
$('add').onsubmit = e => { e.preventDefault(); addNames(); };
(async () => {
  try { const x = await call('/api/hello'); ready = x.ready; take(await call('/api/plan')); } catch (e) { $('state').textContent = e.message; return setTimeout(() => location.reload(), 8000); }
  render(); if (!ready) setup(); pull(); setInterval(() => { if (!document.hidden && !$('dlg').open) pull(); }, 8000);
})();
