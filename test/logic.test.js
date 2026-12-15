const test = require('node:test');
const assert = require('node:assert');
const L = require('../app/src/main/assets/logic.js');

const erwartet = {
  Sprite: 'getraenke', Zahnpasta: 'drogerie', Putenfleisch: 'fleisch', Milch: 'milch', Bananen: 'obst', 'Spülmittel': 'haushalt',
  Tomatensaft: 'getraenke', Tomaten: 'obst', Tomatenmark: 'vorrat', Kartoffelchips: 'suess', Kartoffeln: 'obst', Reis: 'vorrat', Eis: 'tk',
  Eier: 'vorrat', Erdnussbutter: 'fruehstueck', Butter: 'milch', Buttermilch: 'milch', Kokosmilch: 'vorrat', Hafermilch: 'getraenke',
  '2 x Milch': 'milch', '500 g Hackfleisch': 'fleisch', '1 Kiste Wasser': 'getraenke', 'TK Spinat': 'tk', 'Tiefkühlpizza': 'tk',
  Hundefutter: 'tier', 'Paprikapulver': 'backen', Paprika: 'obst', Toastbrot: 'brot', Leberwurst: 'wurst', Apfelmus: 'vorrat',
  'Küchenrolle': 'haushalt', Toilettenpapier: 'drogerie', 'Käse': 'wurst', 'Frischkäse': 'wurst', Mais: 'obst', Bier: 'getraenke',
  'Pils': 'getraenke', 'Pilze': 'obst', 'Sonnencreme': 'drogerie', 'Olivenöl': 'vorrat', 'Vanilleeis': 'tk', 'Kaffee': 'fruehstueck',
  'Kaffeefilter': 'haushalt', 'Blumenkohl': 'obst', 'Fischstäbchen': 'tk', 'Crème fraîche': 'milch', 'Schokolade': 'suess', 'Weißwein': 'getraenke',
  'Schweinefleisch': 'fleisch', 'Bratwurst': 'fleisch', 'Salami Pizza': 'tk', 'Vollmilch': 'milch', 'Nudeln': 'vorrat', 'Feuchttücher': 'drogerie'
};
for (const [n, d] of Object.entries(erwartet)) test(`${n} -> ${d}`, () => assert.equal(L.classify(n), d));
test('Unbekanntes bleibt unbekannt', () => assert.equal(L.classify('Xylofon'), null));
test('Mengen zählen nicht zum Namen', () => { assert.equal(L.norm('2 x Milch 3,5 %'), 'milch'); assert.equal(L.norm('500g Hack'), 'hack'); });

test('Gekühltes kommt zuletzt, auch wenn es im Laufweg vorne steht', () => {
  const c = L.newConfig();
  c.depts.unshift(c.depts.splice(c.depts.findIndex(d => d.id === 'fleisch'), 1)[0]);
  const r = L.route([{ name: 'Putenfleisch' }, { name: 'Sprite' }, { name: 'Zahnpasta' }, { name: 'Xylofon' }], c);
  assert.deepEqual(r.map(g => g.dept && g.dept.id), [null, 'drogerie', 'getraenke', 'fleisch']);
});
const mitFeld = () => {
  const c = L.newConfig();
  c.fields.push({ id: 'k1', dept: 'fleisch', name: 'K1', content: { oben: '', mitte: 'Hackfleisch', unten: '' } },
    { id: 'k4', dept: 'fleisch', name: 'K4', content: { oben: '', mitte: 'Putenfleisch, Hähnchen', unten: '' } });
  return c;
};
test('Fundort aus der Regalkarte', () => {
  const p = L.placeOf('Putenfleisch', mitFeld());
  assert.equal(p.field.name, 'K4'); assert.equal(p.height, 'mitte');
});
test('Selbst gemerkter Fundort geht vor', () => {
  const c = mitFeld(); c.items['putenfleisch'] = { field: 'k1', height: 'unten' };
  assert.equal(L.placeOf('500 g Putenfleisch', c).field.name, 'K1');
});
test('Ohne Wissen kein Fundort', () => assert.equal(L.placeOf('Lachs', mitFeld()), null));
test('Innerhalb der Abteilung in Feldreihenfolge', () => {
  const r = L.route([{ name: 'Putenfleisch' }, { name: 'Hackfleisch' }], mitFeld());
  assert.deepEqual(r[0].items.map(i => i.name), ['Hackfleisch', 'Putenfleisch']);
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
