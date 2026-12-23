const test = require('node:test'), assert = require('node:assert');
const L = require('../app/src/main/assets/logic.js'), G = require('../app/src/main/assets/globus.js'), S = require('../app/src/main/assets/sync.js');
const start = () => L.applyTemplate(L.newConfig(), G), copy = x => JSON.parse(JSON.stringify(x));

test('Hin und zurück ohne Verlust', () => {
  const c = L.checkConfig({ ...start(), favs: ['2 x Milch'], extra: 'Mia', items: { brot: { dept: 'brot', field: null } } });
  assert.deepEqual(S.toCfg(S.stamp({}, c, 1000, G), G), c);
});
test('Änderungen von beiden Seiten kommen zusammen, der neuere Stand gewinnt', () => {
  const srv = S.seed({}, G), a = start(), b = S.toCfg(srv, G); a.favs = ['Milch', 'Brot']; a.items.kaffee = { dept: 'fruehstueck' };
  const da = S.stamp({}, a, 1000, G); b.favs = ['Eier']; b.fields.find(f => f.id === 'g_milch').name = 'Neu'; const db = S.stamp(copy(srv), b, 2000, G);
  let m = S.merge(da, db); assert.equal(S.canon(m), S.canon(S.merge(db, da)));
  let c = S.toCfg(m, G); assert.deepEqual([...c.favs].sort(), ['Brot', 'Eier', 'Milch']); assert.ok(c.items.kaffee); assert.equal(c.fields.find(f => f.id === 'g_milch').name, 'Neu');
  c.favs = c.favs.filter(x => x !== 'Brot'); m = S.merge(m, S.stamp(copy(m), c, 3000, G)); assert.ok(!S.toCfg(S.merge(m, da), G).favs.includes('Brot'));
});
test('Gelöschte Vorlagenfelder bleiben gelöscht, eigene Reihenfolge bleibt', () => {
  const a = start(); a.fields = a.fields.filter(f => f.id !== 'g_sushi'); a.depts.unshift(a.depts.splice(3, 1)[0]);
  const c = S.toCfg(S.merge(S.seed({}, G), S.seed(S.stamp({}, a, 1000, G), G)), G);
  assert.ok(!c.fields.some(f => f.id === 'g_sushi')); assert.equal(c.depts[0].id, a.depts[0].id);
});
test('Fremde Daten werden geprüft', () => {
  const o = S.clean({ 'fav:x': { v: 'X', t: 9e15 }, 'fav:y': { v: 5, t: 1 }, 'quatsch': { v: 1, t: 1 }, 'field:a': { v: { id: 'b', dept: 'x' }, t: 1 }, 'field:c': { v: { id: '../c', dept: 'x' }, t: 1 }, 'order': { del: true, t: 5 }, 'dept:z': null }, 1000);
  assert.deepEqual(o, { 'fav:x': { v: 'X', t: 6000 } });
});

const P = require('../app/src/main/assets/planbild.js');
test('Verschobene Möbel nehmen ihre Regalfelder mit und überstehen den Abgleich', () => {
  const srv = S.seed({}, G), a = start(), b = S.toCfg(srv, G), x = a.boxes.find(q => q.id === 'b_milch');
  const f0 = G.pos.g_milch, k = 2, h0 = x.h, want = [x.x + 10 + (f0[0] - x.x), x.y + (f0[1] - x.y) * k, f0[2], f0[3] * k];
  P.moveBox(a, G, 'b_milch', [x.x + 10, x.y, x.w, x.h * k]);
  assert.deepEqual(a.fields.find(f => f.id === 'g_milch').pos, want); assert.ok(!a.fields.find(f => f.id === 'g_wurst').pos);
  b.fields.find(f => f.id === 'g_milch').content.oben = 'Test'; // gleichzeitig Inhalt am anderen Gerät
  const c = S.toCfg(S.merge(S.stamp({}, a, 1000, G), S.stamp(copy(srv), b, 2000, G)), G), f = c.fields.find(q => q.id === 'g_milch');
  assert.deepEqual(f.pos, want); assert.equal(f.content.oben, 'Test'); assert.equal(c.boxes.find(q => q.id === 'b_milch').h, h0 * k);
});
test('Alte Regalkarte bekommt die Möbel, Gelöschtes kommt dabei nicht zurück', () => {
  const c = start(); c.template = 2; delete c.boxes; c.fields = c.fields.filter(f => f.id !== 'g_sushi');
  const d = S.stamp(S.seed({}, G), c, 500, G); assert.ok(!Object.entries(d).some(([k, e]) => k.startsWith('box:') && e.del));
  assert.ok(L.upgradeTemplate(c, G)); assert.equal(c.boxes.length, G.boxes.length); assert.ok(!c.fields.some(f => f.id === 'g_sushi'));
});
test('Fremde Möbel und Lagen werden geprüft', () => {
  const o = S.clean({ 'box:a': { v: { id: 'a', x: 1, y: 2, w: 1e9, h: 'x' }, t: 1 }, 'box:b': { v: { id: 'b', x: 1.4, y: 2, w: 1e9, h: 3, kind: '<b>' }, t: 1 }, 'pos:c': { v: [1, 2, null, 4], t: 1 }, 'pos:d': { v: [1, 2, 30, 40], t: 1 } }, 1000);
  assert.deepEqual(Object.keys(o), ['box:b', 'pos:d']); assert.equal(o['box:b'].v.w, 2000); assert.equal(o['box:b'].v.kind, 'haus');
});
test('Jede Beschriftung der Vorlage passt auf ihr Regal', () => {
  for (const b of G.boxes) if (b.name && b.side === 'innen') { const up = b.h > b.w * 1.5 && b.w < 90; assert.ok(P.fit(b.name, b.sub, up ? b.h : b.w, up ? b.w : b.h, b.size), b.id); }
});

test('Korrekturen der Vorlage kommen an, eigene Änderungen bleiben', () => {
  const alt = { ...G, version: 3, boxes: G.boxes.map(b => b.id === 'b_socken' ? { ...b, name: 'Strümpfe, Socken' } : b) }, name = d => S.toCfg(d, G).boxes.find(b => b.id === 'b_socken').name;
  const srv = S.seed({}, alt); for (const k in srv) srv[k].t = 1;
  const own = copy(srv); own['box:b_socken'] = { v: { ...own['box:b_socken'].v, name: 'Eigenes' }, t: 5000 };
  assert.equal(name(S.merge(S.seed(copy(srv), G), srv)), 'Tschibo'); assert.equal(name(S.seed(own, G)), 'Eigenes');
  const c = S.toCfg(srv, alt); c.template = 3; assert.ok(L.upgradeTemplate(c, G)); assert.equal(c.boxes.find(b => b.id === 'b_socken').name, 'Tschibo');
});

test('Nichts ragt aus dem Plan, und die Korrektur kommt auch bei schon gestempelten Möbeln an', () => {
  const [bx, by, bw, bh] = G.box; for (const b of G.boxes) assert.ok(b.x >= bx && b.y >= by && b.x + b.w <= bx + bw && b.y + b.h <= by + bh, b.id);
  const alt = id => ({ ...G.boxes.find(b => b.id === id), x: G.alt[id][0], y: G.alt[id][1], w: G.alt[id][2], h: G.alt[id][3], side: 'oben' });
  const v7 = { ...G, version: 7, alt: {}, weg: [], boxes: [...G.boxes.map(b => G.alt[b.id] ? alt(b.id) : b), { ...G.boxes[0], id: 'b_vorrat' }] };
  const d = S.seed({}, v7), h = () => S.toCfg(d, G).boxes.find(b => b.id === 'b_putz');
  d['box:b_putz'].t = 5e12; S.seed(d, G); assert.equal(h().side, 'unten'); const t = d['box:b_putz'].t; S.seed(d, G); assert.equal(d['box:b_putz'].t, t);
  assert.ok(d['box:b_vorrat'].del);
  d['box:b_putz'] = { v: { ...h(), x: 700 }, t: 6e12 }; S.seed(d, G); assert.equal(h().x, 700);
  // Ein Vorlagen-Update am Handy zählt nicht als eigene Änderung
  const p = S.seed({}, v7), c = S.toCfg(p, v7); c.template = 7; L.upgradeTemplate(c, G); S.stamp(p, c, 1e12, G); assert.equal(p['box:b_putz'].t, G.version);
});
test('Aus Sammelfeldern werden einzelne Regale: Eigenes bleibt, Handy und Server landen beim selben Stand', () => {
  const alt = { ...G, version: 8, weg: [], alt: {}, depts: G.depts.filter(d => d.id !== 'gewuerz'), fields: G.fields.filter(f => G.alteFelder.split(' ').includes(f.id)).map(f => f.id === 'g_vorrat' ? { ...f, name: 'Vorratsschrank', content: { ...f.content, alle: 'Nudeln, Senf' } } : f), boxes: [{ ...G.boxes[0], id: 'b_vorrat' }] };
  const srv = S.seed({}, alt);
  srv['field:g_gluten'] = { v: { ...srv['field:g_gluten'].v, content: { alle: 'Dinos, Eigenes', oben: '', mitte: '', unten: '' } }, t: 1e12 };
  srv['item:spagetti nudeln'] = { v: { dept: 'vorrat', field: 'g_vorrat', height: '', note: '' }, t: 1e12 };
  const h = copy(srv), handy = S.toCfg(srv, alt); handy.template = 8; S.seed(srv, G); L.upgradeTemplate(handy, G); S.stamp(h, handy, 2e12, G);
  const c = S.toCfg(S.merge(h, srv), G), f = id => c.fields.find(x => x.id === id);
  assert.match(f('g_gluten').content.alle, /Eigenes/); assert.equal(f('g_vorrat').name, 'Nudelregal'); assert.ok(f('g_senf')); assert.ok(!c.boxes.some(b => b.id === 'b_vorrat'));
  assert.deepEqual(c.depts.map(d => d.id), G.depts.map(d => d.id)); assert.equal(L.placeOf('Spagetti Nudeln', c).field.id, 'g_vorrat'); assert.equal(L.placeOf('Senf', c).field.id, 'g_senf');
});
test('Kein Möbel der Vorlage steht zugleich auf der Liste der entfernten', () => {
  assert.deepEqual(G.boxes.filter(b => G.weg.includes(b.id)).map(b => b.id), []); assert.equal(new Set(G.boxes.map(b => b.id)).size, G.boxes.length);
  assert.equal(S.toCfg(S.seed(S.seed({}, G), G), G).boxes.length, G.boxes.length);
});
