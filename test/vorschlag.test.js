'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const V = require('../server/web/vorschlag.js'), S = require('../app/src/main/assets/sortiment.js');
const SORT = S.TERMS.map(t => V.schoen(t.n)), f = (w, favs = []) => V.finde(w, [favs, SORT]);
test('Favoriten zuerst, dann Wortanfang, dann Wortteil', () => {
  assert.equal(f('mil', ['Hafermilch', 'Milch 3,5 %'])[0], 'Milch 3,5 %');
  const r = f('milch'); assert.equal(r[0], 'Milch'); assert.ok(r.length <= 8);
  assert.ok(f('käs').every(n => /käs/i.test(n))); assert.deepEqual(f('zzz'), []); assert.deepEqual(f('  '), []); assert.deepEqual(f('m'), [], 'erst ab zwei Buchstaben'); assert.ok(f('mi').length === 8);
  assert.deepEqual(f('dino').filter(n => /^dinos?$/i.test(n)).length, 1);
});
test('Umlaute, Akzente und ß dürfen fehlen', () => { assert.ok(f('mohr').includes('Möhren')); assert.ok(f('creme fr').some(n => /Fraiche/.test(n))); });
test('Menge und frühere Artikel bleiben stehen', () => {
  assert.deepEqual(V.teile('Brot, 2 x mil'), { vor: 'Brot,', menge: '2 x ', wort: 'mil' });
  assert.equal(V.setze('Brot, 2 x mil', 'Milch'), 'Brot, 2 x Milch'); assert.equal(V.setze('mil', 'Milch'), 'Milch'); assert.equal(V.setze('500 g hack', 'Hackfleisch'), '500 g Hackfleisch');
  assert.equal(V.teile('7 up').wort, 'up'); assert.deepEqual(f('mi', ['2 x Milch'])[0], 'Milch');
});
test('Keine doppelten Namen, und jeder Vorschlag findet dasselbe Regal wie sein Eintrag', () => {
  const r = f('hu'); assert.equal(new Set(r.map(x => x.toLowerCase())).size, r.length);
  for (const t of S.TERMS) assert.deepEqual(S.suche(V.schoen(t.n).toLowerCase()), S.suche(t.n), t.n);
});
test('Anzahl steht vorne im Namen, Gewicht und Marken zählen nicht', () => {
  const L = require('../app/src/main/assets/logic.js'), plus = n => L.mitAnzahl(n, L.anzahl(n).n + 1), minus = n => L.mitAnzahl(n, L.anzahl(n).n - 1);
  for (const [a, b] of [['Milch', '2 x Milch'], ['2 x Milch', '3 x Milch'], ['2 Milch', '3 x Milch'], ['3 Packungen Tee', '4 Packungen Tee'], ['500 g Hack', '2 x 500 g Hack'], ['2 x 500 g Hack', '3 x 500 g Hack'], ['7 up', '2 x 7 up'], ['10 Eier', '11 x Eier']]) assert.equal(plus(a), b);
  assert.equal(minus('2 x Milch'), 'Milch'); assert.equal(minus('2 x 500 g Hack'), '500 g Hack'); assert.equal(minus('Milch'), 'Milch'); assert.equal(L.mitAnzahl('Milch', 500), '99 x Milch');
  for (const n of ['Milch', 'Honig', 'Kräuterbutter']) assert.equal(L.norm(plus(n)), L.norm(n));
});
test('Gemerkter Platz aus der Suche: genauer Ort, eigener Zusatz bleibt, fremdes Regal zählt nicht', () => {
  const L = require('../app/src/main/assets/logic.js'), G = require('../app/src/main/assets/globus.js'), c = L.applyTemplate(L.newConfig(), G);
  const m = L.ausKatalog({ regal: 240, meter: 5, boden: 6 }, c); assert.deepEqual(m, { dept: 'vorrat', field: 'g_vorrat', height: 'unten', note: 'Regal 240, Meter 5, 6. Boden von oben' });
  c.items['probe'] = m; let p = L.placeOf('Probe', c); assert.equal(p.ort, m.note); assert.equal(p.note, ''); assert.equal(p.merk, m.note); assert.ok(p.at);
  c.items['probe'] = { ...m, note: m.note + ', blaue Packung' }; assert.equal(L.placeOf('Probe', c).note, 'blaue Packung');
  c.items['probe'] = { ...m, dept: 'glutenfrei', field: 'g_gluten' }; p = L.placeOf('Probe', c); assert.ok(!p.ort); assert.equal(p.note, m.note);
  assert.equal(L.ausKatalog({ regal: 999, meter: 1, boden: 1 }, c), null); assert.equal(L.ausKatalog({ regal: 0 }, c), null);
  assert.match(L.placeOf('Barilla Spaghetti', c).ort, /Regal 240/); assert.match(L.placeOf('Barilla Pesto', c).ort, /Regal 240, Meter 8/); assert.match(L.placeOf('Spaghetti', c).ort, /Regal 239/);
});
