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
