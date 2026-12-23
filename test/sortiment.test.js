'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const A = '../app/src/main/assets/', S = require(A + 'sortiment.js'), G = require(A + 'globus.js'), L = require(A + 'logic.js');
const at = n => { const r = S.suche(L.norm(n)); return r && r.at ? r.at.regal : r && 'frisch'; };
const FALL = { Honig: 224, 'Spagetti Nudeln': 239, 'streukäse': 302, 'bratensoße dunkel maggi': 241, meerifutter: 514, 'stängchen hunde': 517, 'Protein-Pudding Schoko': 269, Schoko: 207, Tee: 223, Eis: 259, Eier: 301, Reis: 238,
  'Glutenfreie Nudeln': 240, 'glutenfreies Brot': 263, Dinos: 263, 'Dinos Mia': 263, 'Biosaurus Cheese': 263, 'TK Erbsen': 250, Kokosmilch: 249, Milch: 271, 'H-Milch': 300, Hafermilch: 300, 'laktosefreie Milch': 270, 'Thunfisch in Öl': 247, Kräuterbutter: 271, '2 x Butter': 271, 'Tomaten Suppe': 243,
  Paprika: 'frisch', Rindergehacktes: 'frisch', Tomaten: 'frisch', Frischkäse: 302, 'firschkäse chilli': 302, Garnelen: 255, Brot: 'frisch', Xylofon: null, Triangel: null, 'vegane Salami': null };
for (const [n, r] of Object.entries(FALL)) test(`Sortiment: ${n} -> ${r}`, () => assert.equal(at(n), r));
test('Jede Fundstelle hat ein Regalfeld, und ihre Stelle liegt im Plan auf diesem Regal', () => {
  const ids = new Set(G.fields.map(f => f.id)), [bx, by, bw, bh] = G.box;
  for (const t of S.TERMS) {
    if (!t.at) continue;
    const s = S.stelle(t.at); assert.ok(s && ids.has(s.field), t.v);
    if (!s.at) continue;
    const [x, y, w, h] = s.at; assert.ok(x >= bx && y >= by && x + w <= bx + bw && y + h <= by + bh && w > 5 && h > 5, t.v);
  }
});
test('Nachbarn an der linken Außenwand: Tür, Damenhygiene, Toilettenpapier, Weichspüler', () => {
  const y = id => G.pos[id][1]; assert.ok(y('g_frisch') < y('g_damen') && y('g_damen') < y('g_klo') && y('g_klo') < y('g_weich2')); assert.ok(G.pos.g_oel[1] < G.pos.g_gewuerz[1]);
  for (const f of G.fields) { const [x, y, w, h] = G.pos[f.id], [a, b, c, d] = G.box; assert.ok(x >= a && y >= b && x + w <= a + c && y + h <= b + d, f.id); }
});
test('Meter zählen von links nach rechts vor dem Regal', () => {
  const y = (r, m) => S.stelle({ regal: r, von: m, bis: m }).at[1];
  assert.ok(y(224, 1) < y(224, 5)); assert.ok(y(240, 3) > y(240, 9)); assert.equal(S.stelle({ regal: 240, von: 3, bis: 5 }).field, 'g_vorrat'); assert.equal(S.stelle({ regal: 240, von: 8, bis: 10 }).field, 'g_nsauce');
});
test('Selbst Gemerktes schlägt das Sortiment, die Regalnummer kommt nur beim selben Regal dazu', () => {
  const c = L.applyTemplate(L.newConfig(), G); assert.match(L.placeOf('Honig', c).ort, /Regal 224, Meter 4–5/);
  c.items.honig = { dept: 'tk', field: 'g_eis', height: '', note: '' }; assert.equal(L.placeOf('Honig', c).field.id, 'g_eis'); assert.ok(!L.placeOf('Honig', c).ort);
  c.items.honig = { dept: 'fruehstueck', field: 'g_honig', height: '', note: 'links' }; assert.match(L.placeOf('Honig', c).ort, /224/);
  c.fields = c.fields.filter(f => f.id !== 'g_senf'); assert.equal(L.deptOf('Senf', c), 'vorrat');
});
test('Tierbereich wie im Video: von links nach rechts Katze, Streu, Heu, Hundesnacks, Hundefutter', () => {
  const x = r => S.stelle({ regal: r, von: 1, bis: 1 }).at[0], reihe = [510, 512, 513, 514, 515, 516, 517, 518, 519].map(x);
  assert.deepEqual(reihe, [...reihe].sort((a, b) => a - b));
  const luecke = [530, 550]; assert.ok(x(513) < luecke[0] && x(515) >= luecke[1], 'Lücke im Querregal liegt zwischen Streu und Heu');
});
test('Jedes Regal der Vorlage hat eine bekannte Farbgruppe', () => {
  for (const b of L.applyTemplate(L.newConfig(), G).boxes) assert.ok(L.KINDS[b.kind], b.id + ': ' + b.kind);
});
