const test = require('node:test');
const assert = require('node:assert');
const L = require('../app/src/main/assets/logic.js');

const erwartet = {
  Sprite: 'getraenke', Zahnpasta: 'drogerie', Putenfleisch: 'gefluegel', Milch: 'milch', Bananen: 'obst', 'Spülmittel': 'haushalt',
  Tomatensaft: 'getraenke', Tomaten: 'obst', Tomatenmark: 'vorrat', Kartoffelchips: 'suess', Kartoffeln: 'obst', Reis: 'vorrat', Eis: 'tk',
  Eier: 'eier', Erdnussbutter: 'fruehstueck', Butter: 'milch', Buttermilch: 'milch', Kokosmilch: 'vorrat', Hafermilch: 'getraenke',
  '2 x Milch': 'milch', '500 g Hackfleisch': 'fleisch', '1 Kiste Wasser': 'getraenke', 'TK Spinat': 'tk', 'Tiefkühlpizza': 'tk',
  Hundefutter: 'tier', 'Paprikapulver': 'gewuerz', Paprika: 'obst', Toastbrot: 'brot', Leberwurst: 'wurst', Apfelmus: 'vorrat',
  'Küchenrolle': 'haushalt', Toilettenpapier: 'drogerie', 'Käse': 'kaese', 'Frischkäse': 'kaese', 'Streukäse': 'kaese', Leberkäse: 'wurst', Weingummi: 'suess', Kellogs: 'fruehstueck', Rindergehacktes: 'fleisch', 'H-Milch': 'eier', Hähnchenbrustfilet: 'gefluegel', Kartoffelsalat: 'feinkost', Käsekuchen: 'brot', Mais: 'obst', Bier: 'getraenke',
  'Pils': 'getraenke', 'Pilze': 'obst', 'Sonnencreme': 'drogerie', 'Olivenöl': 'gewuerz', 'Vanilleeis': 'tk', 'Kaffee': 'fruehstueck',
  'Kaffeefilter': 'haushalt', 'Blumenkohl': 'obst', 'Fischstäbchen': 'tk', 'Crème fraîche': 'milch', 'Schokolade': 'suess', 'Weißwein': 'getraenke',
  'Schweinefleisch': 'fleisch', 'Bratwurst': 'fleisch', 'Salami Pizza': 'tk', 'Vollmilch': 'milch', 'Nudeln': 'vorrat', 'Feuchttücher': 'drogerie'
};
for (const [n, d] of Object.entries(erwartet)) test(`${n} -> ${d}`, () => assert.equal(L.classify(n), d));
test('Unbekanntes bleibt unbekannt', () => assert.equal(L.classify('Xylofon'), null));
test('Mengen zählen nicht zum Namen', () => { assert.equal(L.norm('2 x Milch 3,5 %'), 'milch'); assert.equal(L.norm('500g Hack'), 'hack'); });

test('Gekühltes kommt zuletzt, auch wenn es im Laufweg vorne steht', () => {
  const c = L.newConfig();
  c.depts.unshift(c.depts.splice(c.depts.findIndex(d => d.id === 'fleisch'), 1)[0]);
  const r = L.route([{ name: 'Hackfleisch' }, { name: 'Sprite' }, { name: 'Zahnpasta' }, { name: 'Xylofon' }], c);
  assert.deepEqual(r.map(g => g.dept && g.dept.id), [null, 'drogerie', 'getraenke', 'fleisch']);
});
const mitFeld = () => {
  const c = L.newConfig();
  c.fields.push({ id: 'k1', dept: 'fleisch', name: 'K1', content: { oben: '', mitte: 'Hackfleisch', unten: '' } },
    { id: 'k4', dept: 'gefluegel', name: 'K4', content: { oben: '', mitte: 'Putenfleisch, Hähnchen', unten: '' } });
  return c;
};
test('Fundort aus der Regalkarte', () => {
  const p = L.placeOf('Putenfleisch', mitFeld());
  assert.equal(p.field.name, 'K4'); assert.equal(p.height, 'mitte');
});
test('Selbst gemerkter Fundort geht vor', () => {
  const c = mitFeld(); c.items['putenfleisch'] = { dept: 'fleisch', field: 'k1', height: 'unten' };
  assert.equal(L.placeOf('500 g Putenfleisch', c).field.name, 'K1');
});
test('Ohne Wissen kein Fundort', () => assert.equal(L.placeOf('Lachs', mitFeld()), null));
test('Innerhalb der Abteilung in Feldreihenfolge', () => {
  const r = L.route([{ name: 'Steak' }, { name: 'Hackfleisch' }], mitFeld());
  assert.deepEqual(r[0].items.map(i => i.name), ['Hackfleisch', 'Steak']);
});
test('Offline-Änderungen liegen über dem Serverstand', () => {
  const l = L.overlay([{ uid: 'a', name: 'Milch', done: false }], [{ type: 'status', uid: 'a', done: true }, { type: 'add', local: 'x', name: 'Brot' }]);
  assert.equal(l[0].done, true); assert.equal(l[1].name, 'Brot');
});
test('Import: gültig bleibt erhalten, Unsinn wird abgelehnt', () => {
  const c = mitFeld();
  assert.equal(L.checkConfig(JSON.parse(JSON.stringify(c))).fields.length, 2);
  assert.throws(() => L.checkConfig({}));
  assert.throws(() => L.checkConfig({ depts: [{ id: '../x', name: 'a' }] }));
});

/* Simulierter Markt: 60 x 40 m, Sender mit Abschattung und Messrauschen. Sagt nichts Genaues über den echten Markt. */
function markt(sender, seed) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const ap = Array.from({ length: sender }, (_, i) => ({ id: 'aa:bb:cc:00:00:' + (10 + i), x: rnd() * 60, y: rnd() * 40, f: [0, 1, 2, 3].map(() => rnd() * 6) }));
  const wand = (a, x, y) => 4 * Math.sin(x / 5 + a.f[0]) + 4 * Math.sin(y / 5 + a.f[1]);
  const c = L.newConfig(), ort = c.depts.map((d, i) => ({ id: d.id, x: 6 + (i % 5) * 12, y: 7 + Math.floor(i / 5) * 13 }));
  const hoer = (x, y) => Object.fromEntries(ap.map(a => [a.id, Math.round(-40 - 28 * Math.log10(Math.max(1, Math.hypot(a.x - x, a.y - y))) + wand(a, x, y) + 3 * g())]).filter(([, v]) => v > -90));
  const sig = {}; for (const o of ort) for (let i = 0; i < 3; i++) L.addSample(sig, o.id, hoer(o.x + 3 * (rnd() - .5) * 2, o.y + 3 * (rnd() - .5) * 2), {});
  let n = 0, ok = 0, sicher = 0, sOk = 0;
  for (const o of ort) for (let i = 0; i < 40; i++) {
    const p = L.locate(hoer(o.x + 6 * (rnd() - .5), o.y + 6 * (rnd() - .5)), {}, sig, c); n++;
    if (p && p.dept === o.id) ok++; if (p && p.sure) { sicher++; if (p.dept === o.id) sOk++; }
  }
  return { alle: ok / n, angezeigt: sicher / n, davonRichtig: sOk / sicher };
}
test('Position: simulierter Markt mit 12 Sendern', t => {
  const r = [1, 2, 3, 4, 5].map(s => markt(12, s * 991)); const m = k => r.reduce((a, x) => a + x[k], 0) / r.length;
  t.diagnostic(JSON.stringify({ alle: m('alle'), angezeigt: m('angezeigt'), davonRichtig: m('davonRichtig') }));
  assert.ok(m('davonRichtig') > 0.85);
});
test('Position: zu Hause und ohne Signale keine Behauptung', () => {
  const c = L.newConfig(), sig = {}; L.addSample(sig, 'obst', { a1: -50, a2: -60, a3: -70 }, {}); L.addSample(sig, 'brot', { a1: -70, a2: -60, a3: -50 }, {});
  assert.equal(L.locate({ z1: -40, z2: -50, z3: -60 }, {}, sig, c), null); assert.equal(L.locate({}, {}, sig, c), null);
  assert.equal(L.locate({ a1: -51, a2: -60, a3: -69 }, {}, sig, c).dept, 'obst');
});
test('Position: nur Beacons reichen auch', () => {
  const c = L.newConfig(), sig = {}; L.addSample(sig, 'obst', { w1: -50 }, { b1: -50, b2: -70, b3: -80 }); L.addSample(sig, 'brot', { w1: -70 }, { b1: -80, b2: -70, b3: -50 });
  assert.equal(L.locate({}, { b1: -79, b2: -70, b3: -52 }, sig, c).dept, 'brot');
});
test('Messwerte aus Dateien werden geprüft', () => {
  const s = L.checkSignals({ obst: [{ 'w:aa:bb': -50, '<x>': -40, 'w:cc:dd': 5 }], fremd: [{ 'w:aa:bb': -50 }] }, L.newConfig());
  assert.deepEqual(s, { obst: [{ 'w:aa:bb': -50 }] });
});
test('Rundgang bestimmt die Reihenfolge, Unbesuchtes bleibt dahinter', () => {
  const c = L.newConfig(), n = c.depts.length; L.applyWalk(c, ['getraenke', 'milch', 'obst']);
  assert.deepEqual(c.depts.slice(0, 4).map(d => d.id), ['getraenke', 'milch', 'obst', 'gewuerz']); assert.equal(c.depts.length, n);
});

const G = require('../app/src/main/assets/globus.js');
test('Globus-Vorlage: Gelerntes und Eigenes bleibt, Vermutetes ist markiert', () => {
  const old = mitFeld(); old.depts.push({ id: 'eigen', name: 'Eigene', cool: false }); old.items['dinos mia'] = { dept: 'tk', field: null };
  const c = L.checkConfig(L.applyTemplate(old, G));
  assert.equal(c.template, G.version); assert.ok(c.depts.some(d => d.id === 'eigen')); assert.ok(c.fields.some(f => f.id === 'k4')); assert.equal(L.deptOf('Dinos Mia', c), 'tk');
  const n = L.applyTemplate(L.newConfig(), G), p = x => L.placeOf(x, n);
  assert.equal(p('Milch').field.id, 'g_milch'); assert.ok(!p('Milch').guess); assert.equal(p('Streukäse').field.id, 'g_reibe'); assert.equal(p('Streukäse').regal, 302);
  assert.equal(p('Putenfleisch').field.id, 'g_gefl'); assert.ok(p('Putenfleisch').guess); assert.equal(p('Buttermilch').field.id, 'g_drink'); assert.equal(p('Salami').field.id, 'g_salami'); assert.equal(p('Aufschnitt Daniel').field.id, 'g_wurst');
  assert.ok(!p('Toilettenpapier').guess); assert.equal(p('Feuchtes Toilettenpapier').meter, 18);
  assert.equal(p('Rindergehacktes').field.id, 'g_truhen'); assert.equal(p('Protein-Pudding Schoko').field.id, 'g_dessert'); assert.equal(p('Frischkäse').field.id, 'g_frisch');
  assert.ok(new Set(L.newConfig().depts.map(d => d.id)).size === new Set(G.depts.map(d => d.id)).size);
  for (const f of G.fields) assert.ok(G.depts.some(d => d.id === f.dept) && G.pos[f.id], f.id);
});
test('Ältere Karte ohne feine Abteilungen funktioniert weiter', () => {
  const c = L.newConfig(); c.depts = c.depts.filter(d => !['gefluegel', 'kaese', 'feinkost', 'eier'].includes(d.id));
  assert.equal(L.deptOf('Putenfleisch', c), 'fleisch'); assert.equal(L.deptOf('Gouda', c), 'wurst');
});

test('Glutenfrei: Zuordnung und Ergänzung einer älteren Vorlage ohne Verlust', () => {
  assert.equal(L.classify('Dinos'), 'glutenfrei'); assert.equal(L.classify('Glutenfreies Brot'), 'glutenfrei'); assert.equal(L.classify('Brot'), 'brot');
  const c = L.applyTemplate(L.newConfig(), G); c.template = 1; c.depts = c.depts.filter(d => d.id !== 'glutenfrei'); c.fields = c.fields.filter(f => f.id !== 'g_gluten');
  c.depts.push(c.depts.shift()); c.fields.find(f => f.id === 'g_milch').content.alle = 'Eigenes'; const order = c.depts.map(d => d.id);
  assert.ok(L.upgradeTemplate(c, G)); assert.ok(!L.upgradeTemplate(c, G)); assert.ok(!L.upgradeTemplate(L.newConfig(), G));
  assert.deepEqual(c.depts.map(d => d.id).filter(x => x !== 'glutenfrei'), order); assert.equal(c.depts[c.depts.findIndex(d => d.id === 'glutenfrei') - 1].id, 'vorrat');
  assert.equal(c.fields.find(f => f.id === 'g_milch').content.alle, 'Eigenes');
  const p = L.placeOf('Dinos Mia', c); assert.equal(p.field.id, 'g_gluten'); assert.ok(!p.guess);
});

test('Namenszusatz führt ins Glutenfrei-Regal, Käse ins Kühlregal gegenüber', () => {
  const c = L.applyTemplate(L.newConfig(), G); assert.equal(L.placeOf('Brot Mia', c).field.id, 'g_baeck');
  c.extra = 'Mia'; const f = n => (L.placeOf(n, c) || { field: {} }).field.id;
  for (const n of ['Brot Mia', 'Kellogs Mia', 'Dinos Mia', 'Cornflakes Mia']) assert.equal(f(n), 'g_gluten', n);
  for (const n of ['Nudeln Mia', 'Spaghetti Mia']) assert.equal(f(n), 'g_vorrat', n);
  assert.equal(f('Käse Mia'), 'g_veg'); assert.equal(L.deptOf('Käse Mia', c), 'feinkost'); assert.equal(f('Brot'), 'g_baeck'); assert.equal(f('Salami Mia'), 'g_salami');
  c.items['brot mia'] = { dept: 'brot', field: null }; assert.equal(L.deptOf('Brot Mia', c), 'brot');
  assert.equal(L.checkConfig(JSON.parse(JSON.stringify(c))).extra, 'Mia'); assert.equal(L.applyTemplate(c, G).extra, 'Mia');
});

test('Favoriten: nichts doppelt, Abgehaktes wird wieder geöffnet', () => {
  const p = L.planFavs(['2 x Milch', 'Brot', 'Eier', 'brot'], [{ uid: 'a', name: 'Milch', done: false }, { uid: 'b', name: 'Brot', done: true }]);
  assert.deepEqual(p.there, ['2 x Milch']); assert.deepEqual(p.reopen.map(i => i.uid), ['b']); assert.deepEqual(p.add, ['Eier']);
  const c = L.newConfig(); c.favs = ['Brot', '']; assert.deepEqual(L.checkConfig(JSON.parse(JSON.stringify(c))).favs, ['Brot']); assert.deepEqual(L.applyTemplate(c, G).favs, ['Brot', '']);
});

test('Uhr: Artikel am selben Regal stehen zusammen und in Laufrichtung', () => {
  const G = require('../app/src/main/assets/globus.js'), c = L.applyTemplate(L.newConfig(), G);
  const r = L.watchList(['Butter', 'Actimel', 'Müllermilch', 'Frischmilch', 'Naturjoghurt', 'Nudeln', 'Gouda', 'Weichkäse', 'Xylofon'].map((name, i) => ({ uid: 'u' + i, name, done: name === 'Butter' })), c);
  assert.deepEqual(r.map(x => [x.name, x.artikel.map(a => a.name), x.kalt]), [['Ohne Abteilung', ['Xylofon'], false], ['Nudelregal', ['Nudeln'], false], ['Käsereihe', ['Weichkäse', 'Gouda'], true],
    ['Milchwand', ['Frischmilch', 'Müllermilch', 'Actimel', 'Butter'], true], ['Rückseite der Milchwand', ['Naturjoghurt'], true]]);
  assert.equal(r[3].artikel[2].ort, 'Mitte'); assert.equal(r[3].artikel[3].fertig, true); assert.equal(r[2].artikel[1].ort, 'rechts, Regal 303, Meter 3–4'); assert.match(r[1].info, /239 und 240/);
});
test('Uhr: eigene Felder einer Abteilung bilden ein Regal', () => {
  const c = L.newConfig(), f = (n, t) => ({ id: 'f' + n, dept: 'gefluegel', name: 'Feld ' + n, content: { oben: t, mitte: '', unten: '' } });
  c.fields.push(f(1, 'Putenbrust'), f(2, 'Hähnchenschenkel'));
  const r = L.watchList([{ uid: '1', name: 'Hähnchenschenkel' }, { uid: '2', name: 'Putenbrust' }], c);
  assert.equal(r.length, 1); assert.deepEqual(r[0].artikel.map(a => a.ort), ['Feld 1, oben', 'Feld 2, oben']);
});

test('Neue Regalinhalte kommen dazu, eigene bleiben, Vermutetes wird bestätigt', () => {
  const L = require('../app/src/main/assets/logic.js'), G = require('../app/src/main/assets/globus.js');
  const c = L.applyTemplate(L.newConfig(), G); c.template = 4;
  const j = c.fields.find(f => f.id === 'g_jogh'); j.content.alle = 'Naturjoghurt, Sahne?, Skyr';
  assert.ok(L.upgradeTemplate(c, G)); const a = j.content.alle.split(', ');
  assert.ok(a.includes('Skyr') && a.includes('Sahne') && !a.includes('Sahne?') && a.includes('Schmand'));
  assert.equal(L.placeOf('Schlagsahne', c).field.id, 'g_jogh'); assert.equal(L.placeOf('Heu', c).field.id, 'g_nager');
});
