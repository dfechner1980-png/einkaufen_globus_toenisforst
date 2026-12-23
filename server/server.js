'use strict';
/* Web-App für die Einkaufsplanung. Nur für das Heimnetz gedacht: keine Anmeldung, deshalb nicht ins Internet freigeben. */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), net = require('node:net');
const SHARED = process.env.SHARED_DIR || path.join(__dirname, '../app/src/main/assets');
const L = require(path.join(SHARED, 'logic.js')), G = require(path.join(SHARED, 'globus.js')), S = require(path.join(SHARED, 'sync.js'));
const DATA = process.env.DATA_DIR || '/data', PORT = Number(process.env.PORT) || 8098, VERSION = process.env.APP_VERSION || 'dev';
const PHOTOS = path.join(DATA, 'photos'), APPS = process.env.APP_DIR || '/apps', APK = require('./apk.js');
/* App-Updates: neue Versionen liegen in APPS (z. B. die Freigabe Migration/apps), Handy und Uhr holen sie hier ab. */
const apkCache = new Map();
function apps() {
  let names; try { names = fs.readdirSync(APPS).filter(n => /^[A-Za-z0-9._ ()-]{1,120}\.apk$/i.test(n)); } catch { return []; }
  const out = [];
  for (const file of names) {
    const f = path.join(APPS, file); let st; try { st = fs.statSync(f); } catch { continue; }
    if (!st.isFile() || st.size > 200e6) continue;
    const key = `${file}|${st.size}|${st.mtimeMs}`;
    if (!apkCache.has(key)) {
      try { const i = APK.info(f); apkCache.set(key, { file, ...i, size: st.size, sha256: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') }); }
      catch { apkCache.set(key, null); }
    }
    if (apkCache.get(key)) out.push(apkCache.get(key));
  }
  return out.sort((a, b) => b.versionCode - a.versionCode);
}

fs.mkdirSync(PHOTOS, { recursive: true });
if (process.getuid && process.getuid() === 0) {
  // Unraid: Dateien gehören nobody:users, der Dienst läuft danach ohne Root-Rechte.
  const u = Number(process.env.PUID) || 99, g = Number(process.env.PGID) || 100;
  for (const f of [DATA, PHOTOS, ...fs.readdirSync(DATA).map(x => path.join(DATA, x)), ...fs.readdirSync(PHOTOS).map(x => path.join(PHOTOS, x))]) fs.chownSync(f, u, g);
  process.setgroups([g]); process.setgid(g); process.setuid(u);
}

const file = n => path.join(DATA, n);
function readJson(n, def) {
  if (!fs.existsSync(file(n))) return def;
  // Eine beschädigte Datei nie still durch eine leere ersetzen.
  return JSON.parse(fs.readFileSync(file(n), 'utf8'));
}
function writeJson(n, v) { const t = file(n + '.neu'); fs.writeFileSync(t, JSON.stringify(v), { mode: 0o600 }); fs.renameSync(t, file(n)); }
function backup() {
  const n = `sicherung-${new Date().toISOString().slice(0, 10)}.json`;
  if (fs.existsSync(file('planung.json')) && !fs.existsSync(file(n))) fs.copyFileSync(file('planung.json'), file(n));
  for (const old of fs.readdirSync(DATA).filter(x => /^sicherung-.*\.json$/.test(x)).sort().slice(0, -7)) fs.unlinkSync(file(old));
}
const plan = readJson('planung.json', { id: crypto.randomUUID(), entries: {}, photos: {} });
backup(); S.seed(plan.entries, G);
for (const id in plan.photos) {
  const e = plan.entries['field:' + id];
  if (!e || e.del || !e.v.photo) { fs.rmSync(path.join(PHOTOS, id + '.jpg'), { force: true }); delete plan.photos[id]; }
}
writeJson('planung.json', plan);
const kat = require('./katalog.js').katalog({ url: process.env.KATALOG_URL || 'https://produkte.globus.de/toenisvorst/search?query=', pause: Number(process.env.KATALOG_PAUSE) || 1000,
  laden: () => { try { return readJson('katalog.json', {}); } catch { return {}; } }, speichern: v => writeJson('katalog.json', v) });
const ha = { url: '', token: '', entity: '', ...readJson('zugang.json', {}) };

/* ---------- Home Assistant ---------- */
class Fail extends Error { constructor(code, msg) { super(msg); this.code = code; } }
function isPrivate(h) {
  h = h.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(h)) { const [a, b] = h.split('.').map(Number); return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32); }
  if (net.isIPv6(h)) return h === '::1' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h);
  return !h.includes('.') || /\.(local|lan|home|internal|home\.arpa|fritz\.box)$/.test(h);
}
async function haCall(p, body, cred = ha) {
  if (!cred.url || !cred.token) throw new Fail(409, 'Home Assistant ist noch nicht verbunden.');
  let r;
  try {
    r = await fetch(cred.url + p, { method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(25000), body: body && JSON.stringify(body),
      headers: { Authorization: 'Bearer ' + cred.token, 'Content-Type': 'application/json' } });
  } catch { throw new Fail(502, 'Home Assistant ist nicht erreichbar.'); }
  if (r.status === 401 || r.status === 403) throw new Fail(502, 'Home Assistant lehnt den Token ab.');
  if (!r.ok) throw new Fail(502, `Home Assistant meldet einen Fehler (${r.status}).`);
  return r.json().catch(() => { throw new Fail(502, 'Unter dieser Adresse antwortet kein Home Assistant.'); });
}
const todoLists = async cred => (await haCall('/api/states', null, cred)).filter(s => s.entity_id.startsWith('todo.')).map(s => ({ id: s.entity_id, name: (s.attributes && s.attributes.friendly_name) || s.entity_id }));
let cache = { items: [], at: 0 };
async function fetchList() {
  const r = await haCall('/api/services/todo/get_items?return_response', { entity_id: ha.entity, status: ['needs_action', 'completed'] });
  const l = r.service_response && r.service_response[ha.entity];
  if (!l) throw new Fail(502, 'Die Einkaufsliste wurde in Home Assistant nicht gefunden.');
  return cache = { at: Date.now(), items: l.items.map(i => ({ uid: i.uid, name: i.summary, done: i.status === 'completed' })) };
}
// Änderungen laufen nacheinander, sonst überholen sie sich bei Google.
let chain = Promise.resolve();
const serial = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
const todo = (service, data) => haCall('/api/services/todo/' + service, { entity_id: ha.entity, ...data });
const text = (v, n = 120) => { if (typeof v !== 'string' || !v.trim()) throw new Fail(400, 'Der Name fehlt.'); return v.trim().slice(0, n); };
async function listOp(b) {
  const known = uid => { const i = cache.items.find(x => x.uid === uid); if (!i) throw new Fail(404, 'Der Artikel steht nicht mehr auf der Liste.'); return i; };
  if (b.op === 'add') {
    if (!Array.isArray(b.names) || !b.names.length || b.names.length > 200) throw new Fail(400, 'Es fehlen Artikel.');
    const p = L.planFavs(b.names.map(x => text(x)), (await fetchList()).items);
    for (const i of p.reopen) await todo('update_item', { item: i.uid, status: 'needs_action' });
    for (const n of p.add) await todo('add_item', { item: n });
    return { ...(await fetchList()), added: p.add.length + p.reopen.length, there: p.there };
  }
  await fetchList();
  if (b.op === 'status') await todo('update_item', { item: known(b.uid).uid, status: b.done ? 'completed' : 'needs_action' });
  else if (b.op === 'rename') await todo('update_item', { item: known(b.uid).uid, rename: text(b.name) });
  else if (b.op === 'remove') {
    if (!Array.isArray(b.uids) || !b.uids.length || b.uids.length > 500) throw new Fail(400, 'Es fehlen Artikel.');
    await todo('remove_item', { item: b.uids.map(u => known(u).uid) });
  } else throw new Fail(400, 'Unbekannte Aktion.');
  return fetchList();
}

/* ---------- Schnittstelle ---------- */
const api = {
  'GET /api/hello': () => ({ app: 'einkauf', id: plan.id, version: VERSION, proto: S.PROTO, ready: !!(ha.token && ha.entity) }),
  'GET /api/apps': () => apps(),
  'GET /api/katalog': (b, q) => kat(q.get('q')),
  'GET /api/plan': () => ({ id: plan.id, entries: plan.entries, photos: plan.photos, now: Date.now() }),
  'POST /api/sync': b => {
    // Ältere Fassungen kennen nicht alle Angaben und würden sie löschen.
    if (b.proto !== S.PROTO) throw new Fail(409, 'Die Web-App wurde aktualisiert. Bitte die Seite neu laden, am Handy die neue App installieren.');
    const before = S.canon(plan.entries), m = S.merge(plan.entries, S.clean(b.entries, Date.now()));
    if (S.canon(m) !== before) { S.toCfg(m, G); backup(); plan.entries = m; writeJson('planung.json', plan); }
    return { id: plan.id, entries: plan.entries, photos: plan.photos, now: Date.now() };
  },
  'GET /api/list': () => Date.now() - cache.at < 4000 ? cache : serial(() => Date.now() - cache.at < 4000 ? cache : fetchList()),
  'POST /api/list': b => serial(() => listOp(b)),
  'POST /api/refresh': () => serial(async () => {
    // Holt Neues aus Google Notizen; andere Listen kennen den Dienst nicht.
    try { await haCall('/api/services/google_keep_sync/request_sync', {}); await new Promise(r => setTimeout(r, 2500)); } catch (e) { if (!/\(\d+\)/.test(e.message)) throw e; }
    return fetchList();
  }),
  'GET /api/setup': async () => ({ url: ha.url, ready: !!ha.token, entity: ha.entity, lists: ha.token ? await todoLists().catch(() => []) : [] }),
  'POST /api/setup': async b => {
    let u; try { u = new URL(text(b.url, 300)); } catch { throw new Fail(400, 'Die Adresse ist ungültig, zum Beispiel http://192.168.1.2:8123'); }
    if (!(u.protocol === 'https:' || (u.protocol === 'http:' && isPrivate(u.hostname))) || u.username) throw new Fail(400, 'http:// geht nur im Heimnetz, sonst bitte https:// verwenden.');
    const token = typeof b.token === 'string' ? b.token.trim() : '';
    if (token && !/^[A-Za-z0-9._~+/=-]{1,2000}$/.test(token)) throw new Fail(400, 'Der Token enthält ungültige Zeichen.');
    // Ein gespeicherter Token geht nie stillschweigend an eine andere Adresse.
    if (!token && (!ha.token || u.origin !== ha.url)) throw new Fail(400, 'Bitte den Token eingeben.');
    const cred = { url: u.origin, token: token || ha.token }, lists = await todoLists(cred);
    if (!lists.length) throw new Fail(409, 'Verbunden, aber Home Assistant hat noch keine Liste.');
    const pick = lists.find(x => x.id === (b.entity || ha.entity)) || lists.find(x => /einkauf|shopping/i.test(x.name + x.id)) || lists[0];
    Object.assign(ha, cred, { entity: pick.id }); writeJson('zugang.json', ha); cache = { items: [], at: 0 };
    return { url: ha.url, ready: true, entity: ha.entity, lists };
  }
};
const STATIC = { '/': ['web/index.html', 'text/html'], '/web.js': ['web/web.js', 'text/javascript'], '/editor.js': ['web/editor.js', 'text/javascript'], '/vorschlag.js': ['web/vorschlag.js', 'text/javascript'], '/web.css': ['web/web.css', 'text/css'] };
for (const n of ['logic.js', 'globus.js', 'sortiment.js', 'sync.js', 'planbild.js']) STATIC['/' + n] = [path.join(SHARED, n), 'text/javascript'];
STATIC['/plan.svg'] = [path.join(SHARED, 'plan.svg'), 'image/svg+xml'];

function body(req, max) {
  return new Promise((ok, no) => {
    const c = []; let n = 0;
    req.on('data', d => { n += d.length; if (n > max) { no(new Fail(413, 'Die Daten sind zu groß.')); req.destroy(); } else c.push(d); });
    req.on('end', () => ok(Buffer.concat(c))); req.on('error', no);
  });
}
const allowed = new Set((process.env.ALLOWED_HOSTS || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean));
const server = http.createServer(async (req, res) => {
  const send = (code, data, type = 'application/json', extra = {}) => {
    res.writeHead(code, { 'Content-Type': type + (/^(text|application)/.test(type) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'", ...extra });
    res.end(data);
  };
  try {
    const u = new URL(req.url, 'http://x'), host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
    // Nur unter Heimnetz-Adressen antworten: schützt vor fremden Webseiten und versehentlicher Freigabe.
    if (!isPrivate(host) && !allowed.has(host)) return send(403, '{"error":"Nur im Heimnetz erreichbar."}');
    if (req.method !== 'GET' && req.headers['x-einkauf'] !== '1') return send(403, '{"error":"Nicht erlaubt."}');
    const ap = /^\/api\/apps\/([^/]{1,140})$/.exec(u.pathname);
    if (ap && req.method === 'GET') {
      const a = apps().find(x => x.file === decodeURIComponent(ap[1])); if (!a) return send(404, '{}');
      res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': a.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(path.join(APPS, a.file)).pipe(res);
    }
    const ph = /^\/api\/photo\/([A-Za-z0-9_-]{1,40})$/.exec(u.pathname);
    if (ph && req.method === 'GET') {
      const f = path.join(PHOTOS, ph[1] + '.jpg');
      return plan.photos[ph[1]] && fs.existsSync(f) ? send(200, fs.readFileSync(f), 'image/jpeg') : send(404, '{}');
    }
    if (ph && req.method === 'PUT') {
      const stamp = Number(u.searchParams.get('stamp')), b = await body(req, 8e6), e = plan.entries['field:' + ph[1]];
      if (!(stamp > 0) || b[0] !== 0xff || b[1] !== 0xd8) throw new Fail(400, 'Das ist kein Foto.');
      if (!e || e.del || e.v.stamp !== stamp) throw new Fail(409, 'Das Foto ist nicht mehr aktuell.');
      fs.writeFileSync(path.join(PHOTOS, ph[1] + '.jpg'), b); plan.photos[ph[1]] = stamp; writeJson('planung.json', plan);
      return send(200, '{}');
    }
    const h = api[req.method + ' ' + u.pathname];
    if (h) {
      let b = {};
      if (req.method === 'POST') { try { b = JSON.parse((await body(req, 4e6)).toString('utf8') || '{}'); } catch (e) { throw e instanceof Fail ? e : new Fail(400, 'Die Daten sind ungültig.'); } }
      return send(200, JSON.stringify(await h(b || {}, u.searchParams)));
    }
    const s = req.method === 'GET' && STATIC[u.pathname];
    if (s) return send(200, fs.readFileSync(path.resolve(__dirname, s[0])), s[1]);
    send(404, '{"error":"Nicht gefunden."}');
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    if (!res.headersSent) send(e instanceof Fail ? e.code : 500, JSON.stringify({ error: e instanceof Fail ? e.message : 'Interner Fehler.' }));
  }
});
server.listen(PORT, () => console.log(`Einkaufsplanung ${VERSION} läuft auf Port ${server.address().port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
