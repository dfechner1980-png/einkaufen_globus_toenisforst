'use strict';
/* Reine Logik ohne Oberfläche, läuft auch in Node (siehe test/). */
(function (root) {
  // Vorläufiger Laufweg. cool = kommt erst in der Kühlrunde am Ende dran.
  const DEPTS = [
    ['obst', 'Obst & Gemüse'], ['brot', 'Brot & Backwaren'], ['fruehstueck', 'Frühstück, Kaffee & Tee'],
    ['vorrat', 'Konserven, Nudeln & Vorrat'], ['backen', 'Backen & Gewürze'], ['suess', 'Süßes & Knabbern'],
    ['drogerie', 'Drogerie'], ['haushalt', 'Haushalt & Putzen'], ['tier', 'Tierbedarf'], ['getraenke', 'Getränke'],
    ['sonst', 'Sonstiges'],
    ['fleisch', 'Fleisch & Fisch', 1], ['wurst', 'Wurst & Käse', 1], ['milch', 'Milchprodukte', 1], ['tk', 'Tiefkühl', 1]
  ].map(([id, name, cool]) => ({ id, name, cool: !!cool }));

  // "=wort" passt nur als ganzes Wort (für kurze, mehrdeutige Begriffe).
  const WORDS = {
    obst: 'apfel äpfel banane birne traube orange mandarine clementine zitrone limette kiwi mango ananas melone beere erdbeere himbeere heidelbeere pfirsich nektarine pflaume kirsche avocado tomate gurke paprika salat rucola spinat kartoffel zwiebel knoblauch möhre karotte lauch porree sellerie brokkoli blumenkohl kohl kohlrabi zucchini aubergine pilz champignon radieschen ingwer spargel kürbis petersilie schnittlauch basilikum =obst gemüse suppengrün feldsalat =mais =dill fenchel =rote bete',
    brot: 'brot brötchen toast baguette croissant kuchen brezel bagel wrap tortilla zwieback knäckebrot sandwich =laugenstange',
    fruehstueck: 'müsli cornflakes haferflocken marmelade konfitüre honig nutella nougatcreme aufstrich erdnussbutter kaffee espresso kaffeepads =tee früchtetee kakao kakaopulver cappuccino',
    vorrat: 'nudel spaghetti pasta penne =reis milchreis basmatireis couscous linse bohne kichererbse erbsen dose passata tomatenmark ketchup mayo mayonnaise senf essig öl olivenöl soße sauce brühe suppe konserve thunfisch pesto ravioli fertiggericht kartoffelpüree knödel oliven gurkenglas gewürzgurke cornichon sauerkraut apfelmus =eier =ei tomatensoße tomatensauce =h-milch dosentomaten',
    backen: 'mehl zucker salz pfeffer gewürz backpulver hefe vanillezucker puderzucker speisestärke paniermehl zimt curry oregano paprikapulver kuvertüre mandeln streusel vanille gelatine backmischung knoblauchpulver',
    suess: 'schokolade keks chips gummibärchen bonbon süßigkeit riegel praline kaugummi lakritz popcorn erdnuss erdnüsse nüsse nüssen cracker salzstangen flips plätzchen lebkuchen schokoriegel reiswaffel',
    drogerie: 'zahnpasta zahnbürste zahncreme mundspülung shampoo duschgel seife deo creme rasierer rasierschaum windel feuchttücher tampon binden wattestäbchen toilettenpapier klopapier taschentücher taschentuch pflaster sonnencreme haarspray spülung handcreme slipeinlagen rasierklingen',
    haushalt: 'spülmittel waschmittel weichspüler reiniger putzmittel müllbeutel müllsack küchenrolle küchenpapier alufolie frischhaltefolie backpapier schwamm schwämme spülmaschinentabs spültabs geschirrspültabs entkalker kerze batterie batterien glühbirne gefrierbeutel serviette lappen filtertüten kaffeefilter klarspüler streichhölzer grillkohle',
    tier: 'hundefutter katzenfutter hundeleckerli leckerli kauknochen katzenstreu hundesnack tierfutter kotbeutel kaustange nassfutter trockenfutter',
    getraenke: 'wasser mineralwasser sprudel saft cola fanta sprite limo limonade =bier pils =wein rotwein weißwein sekt schorle eistee energydrink energy whisky wodka =gin =rum likör radler malzbier orangensaft apfelsaft tomatensaft weizenbier hafermilch sojamilch mandelmilch getränk',
    fleisch: 'fleisch hackfleisch =hack gehacktes hähnchen hühnchen =pute putenbrust schnitzel steak gulasch braten kotelett bratwurst rind schwein lachs fisch forelle garnele filet kassler geschnetzeltes rouladen frikadelle rippchen',
    wurst: 'wurst schinken salami käse gouda mozzarella feta parmesan aufschnitt würstchen wiener mettwurst leberwurst fleischwurst frischkäse speck bacon camembert emmentaler lyoner mortadella reibekäse streukäse',
    milch: 'milch butter margarine joghurt quark sahne schmand crème fraîche creme fraiche buttermilch skyr pudding kefir frischmilch saure sahne mascarpone blätterteig pizzateig kräuterbutter fruchtzwerge',
    tk: 'tiefkühl tiefkühlpizza pizza =eis speiseeis eiscreme fischstäbchen pommes rahmspinat eiswürfel kroketten tiefkühlgemüse vanilleeis schokoeis'
  };
  // Landet trotz des Wortes woanders.
  const EXACT = { kondensmilch: 'fruehstueck', kokosmilch: 'vorrat', 'saure gurken': 'vorrat', schokocreme: 'fruehstueck', 'orangen saft': 'getraenke' };

  const INDEX = [];
  for (const d in WORDS) for (const w of WORDS[d].split(' ')) {
    const whole = w[0] === '=';
    INDEX.push({ w: (whole ? w.slice(1) : w).replace(/ /g, ' '), whole, d });
  }

  /** "2 x Milch 3,5 %" -> "milch": Mengen und Einheiten zählen nicht zum Namen. */
  function norm(s) {
    const n = String(s).toLowerCase().normalize('NFC')
      .replace(/\d+([.,]\d+)?\s*(x|kg|g|ml|cl|l|liter|stück|stk|%|packungen|packung|pck|dosen|dose|flaschen|flasche|kisten|kiste|becher|beutel|bund|tüten|tüte|gläser|glas)?(?=\s|$|[.,)])/g, ' ')
      .replace(/[^\p{L}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
    return n || String(s).toLowerCase().trim();
  }

  const END = /^(n|en|e|s|er|ern|es)?$/;
  function classify(name) {
    const n = norm(name);
    if (EXACT[n]) return EXACT[n];
    if (/(^| )pizza$/.test(n)) return 'tk';
    if (/^(tk|tiefkühl|tiefgekühlt\p{L}*|gefroren\p{L}*)(\s|-|\p{L})/u.test(n) && !/^tk\p{L}/u.test(n)) return 'tk';
    let best = null;
    const tokens = n.split(' ');
    const consider = (e, atEnd, pos) => {
      // Im Deutschen entscheidet das Ende: TomatenSAFT ist Saft, keine Tomate.
      const score = (atEnd ? 1000 : 0) + e.w.length * 10 - pos;
      if (!best || score > best.score) best = { score, d: e.d };
    };
    for (const e of INDEX) {
      if (e.w.includes(' ')) { if (n.includes(e.w)) consider(e, true, 0); continue; }
      tokens.forEach((t, pos) => {
        if (e.whole) { if (t === e.w) consider(e, true, pos); return; }
        const i = t.lastIndexOf(e.w);
        if (i < 0) return;
        const atEnd = END.test(t.slice(i + e.w.length));
        if (e.w.length <= 3 && !atEnd) return;
        consider(e, atEnd, pos);
      });
    }
    return best ? best.d : null;
  }

  /** Abteilung eines Artikels: Gelerntes geht immer vor. */
  function deptOf(name, cfg) {
    const l = cfg.items[norm(name)];
    const id = (l && l.dept) || classify(name);
    return cfg.depts.some(d => d.id === id) ? id : null;
  }

  /** Fundort: erst selbst gemerkt, dann aus dem Inhalt der Regalfelder. Nie geraten. */
  function placeOf(name, cfg) {
    const n = norm(name), l = cfg.items[n];
    if (l && l.field) {
      const f = cfg.fields.find(x => x.id === l.field);
      if (f) return { field: f, height: l.height || '', note: l.note || '', source: 'gemerkt' };
    }
    const dept = deptOf(name, cfg);
    let best = null;
    for (const f of cfg.fields) {
      if (f.dept !== dept) continue;
      for (const [height, text] of Object.entries(f.content || {})) for (const part of text.split(/[,;\n]/)) {
        const p = norm(part);
        if (p.length < 3) continue;
        const hit = p === n || n.split(' ').includes(p) || p.split(' ').includes(n) ||
          (p.length >= 4 && n.endsWith(p)) || stem(p) === stem(n);
        if (hit && (!best || p.length > best.len)) best = { len: p.length, field: f, height };
      }
    }
    return best ? { field: best.field, height: best.height, note: '', source: 'Regalkarte' } : null;
  }
  const stem = s => s.replace(/(en|n|e|s)$/, '');

  const H = { oben: 0, mitte: 1, unten: 2 };
  /** Gruppiert nach Laufweg; Gekühltes immer hinter allem anderen. */
  function route(items, cfg) {
    const order = cfg.depts.filter(d => !d.cool).concat(cfg.depts.filter(d => d.cool));
    const groups = order.map(d => ({ dept: d, items: [] }));
    const unknown = { dept: null, items: [] };
    for (const it of items) {
      const id = deptOf(it.name, cfg);
      (groups.find(g => g.dept.id === id) || unknown).items.push({ ...it, place: placeOf(it.name, cfg) });
    }
    for (const g of groups) {
      const pos = i => i.place ? cfg.fields.filter(f => f.dept === g.dept.id).indexOf(i.place.field) * 10 + (H[i.place.height] ?? 1) : 1e6;
      g.items.sort((a, b) => pos(a) - pos(b) || a.name.localeCompare(b.name, 'de'));
    }
    return [unknown, ...groups].filter(g => g.items.length);
  }

  const newConfig = () => ({ version: 1, depts: DEPTS.map(d => ({ ...d })), items: {}, fields: [] });

  /** Prüft eine importierte Karte und übernimmt nur bekannte Felder. */
  function checkConfig(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.depts) || !o.depts.length) throw new Error('Das ist keine Regalkarte.');
    const s = (v, n) => String(v ?? '').slice(0, n);
    const id = v => { if (!/^[A-Za-z0-9_-]{1,40}$/.test(v)) throw new Error('Die Datei enthält eine ungültige Kennung.'); return v; };
    const height = h => (h in H ? h : '');
    const depts = o.depts.map(d => ({ id: id(d.id), name: s(d.name, 60), cool: !!d.cool }));
    const fields = (Array.isArray(o.fields) ? o.fields : []).map(f => ({
      id: id(f.id), dept: id(f.dept), name: s(f.name, 40), photo: !!f.photo, stamp: Number(f.stamp) || 0,
      content: { oben: s(f.content && f.content.oben, 500), mitte: s(f.content && f.content.mitte, 500), unten: s(f.content && f.content.unten, 500) }
    })).filter(f => depts.some(d => d.id === f.dept));
    const items = {};
    for (const [k, v] of Object.entries(o.items || {})) {
      if (k === '__proto__' || !v) continue;
      items[k] = { dept: v.dept ? id(v.dept) : null, field: v.field ? id(v.field) : null, height: height(v.height), note: s(v.note, 120) };
    }
    return { version: 1, depts, items, fields };
  }

  /** Legt noch nicht übertragene Änderungen über den Stand vom Server. */
  function overlay(server, queue) {
    const list = server.map(i => ({ ...i }));
    for (const q of queue) {
      if (q.type === 'status') { const i = list.find(x => x.uid === q.uid); if (i) i.done = q.done; }
      if (q.type === 'add') list.push({ uid: q.local, name: q.name, done: !!q.done, local: true });
    }
    return list;
  }

  root.Logic = { DEPTS, norm, classify, deptOf, placeOf, route, newConfig, checkConfig, overlay };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
