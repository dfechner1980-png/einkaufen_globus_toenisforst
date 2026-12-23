'use strict';
/* Reine Logik ohne Oberfläche, läuft auch in Node (siehe test/). */
(function (root) {
  const SO = () => root.Sortiment || (typeof require === 'function' ? require('./sortiment.js') : null);
  // Vorläufiger Laufweg. cool = kommt erst in der Kühlrunde am Ende dran.
  const DEPTS = [
    ['obst', 'Obst & Gemüse'], ['gewuerz', 'Gewürze, Öl & Essig'], ['brot', 'Brot & Backwaren'], ['fruehstueck', 'Frühstück, Kaffee & Tee'],
    ['vorrat', 'Konserven, Nudeln & Vorrat'], ['backen', 'Backen'], ['suess', 'Süßes & Knabbern'],
    ['drogerie', 'Drogerie'], ['haushalt', 'Haushalt & Putzen'], ['tier', 'Tierbedarf'], ['getraenke', 'Getränke'],
    ['glutenfrei', 'Glutenfrei'], ['eier', 'Eier & H-Milch'], ['sonst', 'Sonstiges'],
    ['fleisch', 'Fleisch & Fisch', 1], ['gefluegel', 'Geflügel', 1], ['wurst', 'Wurst & Aufschnitt', 1], ['kaese', 'Käse', 1], ['feinkost', 'Feinkost & Vegetarisch', 1], ['milch', 'Milchprodukte', 1], ['tk', 'Tiefkühl', 1]
  ].map(([id, name, cool]) => ({ id, name, cool: !!cool }));

  // "=wort" passt nur als ganzes Wort (für kurze, mehrdeutige Begriffe).
  const WORDS = {
    obst: 'apfel äpfel banane birne traube orange mandarine clementine zitrone limette kiwi mango ananas melone beere erdbeere himbeere heidelbeere pfirsich nektarine pflaume kirsche avocado tomate gurke paprika salat rucola spinat kartoffel zwiebel knoblauch möhre karotte lauch porree sellerie brokkoli blumenkohl kohl kohlrabi zucchini aubergine pilz champignon radieschen ingwer spargel kürbis petersilie schnittlauch basilikum =obst gemüse suppengrün feldsalat =mais =dill fenchel =rote bete',
    brot: 'brot brötchen toast baguette croissant kuchen brezel bagel wrap tortilla zwieback knäckebrot sandwich =laugenstange',
    fruehstueck: 'müsli cornflakes kellogs kelloggs kellogg haferflocken marmelade konfitüre honig nutella nougatcreme aufstrich erdnussbutter kaffee espresso kaffeepads =tee früchtetee kakao kakaopulver cappuccino',
    vorrat: 'nudel spaghetti pasta penne =reis milchreis basmatireis couscous linse bohne kichererbse erbsen dose passata tomatenmark ketchup mayo mayonnaise senf soße sauce brühe suppe konserve thunfisch pesto ravioli fertiggericht kartoffelpüree knödel oliven gurkenglas gewürzgurke cornichon sauerkraut apfelmus tomatensoße tomatensauce dosentomaten',
    gewuerz: 'essig öl olivenöl salz pfeffer gewürz curry oregano paprikapulver knoblauchpulver',
    backen: 'mehl zucker backpulver hefe vanillezucker puderzucker speisestärke paniermehl zimt kuvertüre mandeln streusel vanille gelatine backmischung',
    suess: 'schokolade keks chips gummibärchen weingummi fruchtgummi bonbon süßigkeit riegel praline kaugummi lakritz popcorn erdnuss erdnüsse nüsse nüssen cracker salzstangen flips plätzchen lebkuchen schokoriegel reiswaffel',
    drogerie: 'zahnpasta zahnbürste zahncreme mundspülung shampoo duschgel seife deo creme rasierer rasierschaum windel feuchttücher tampon binden wattestäbchen toilettenpapier klopapier taschentücher taschentuch pflaster sonnencreme haarspray spülung handcreme slipeinlagen rasierklingen',
    haushalt: 'spülmittel waschmittel weichspüler reiniger putzmittel müllbeutel müllsack küchenrolle küchenpapier alufolie frischhaltefolie backpapier schwamm schwämme spülmaschinentabs spültabs geschirrspültabs entkalker kerze batterie batterien glühbirne gefrierbeutel serviette lappen filtertüten kaffeefilter klarspüler streichhölzer grillkohle',
    tier: 'hundefutter katzenfutter hundeleckerli leckerli kauknochen katzenstreu hundesnack tierfutter kotbeutel kaustange nassfutter trockenfutter',
    getraenke: 'wasser mineralwasser sprudel saft cola fanta sprite limo limonade =bier pils =wein rotwein weißwein sekt schorle eistee energydrink energy whisky wodka =gin =rum likör radler malzbier orangensaft apfelsaft tomatensaft weizenbier hafermilch sojamilch mandelmilch getränk',
    fleisch: 'fleisch hackfleisch =hack gehacktes schnitzel steak gulasch braten kotelett bratwurst rind schwein lachs fisch forelle garnele filet kassler geschnetzeltes rouladen frikadelle rippchen',
    wurst: 'wurst schinken salami aufschnitt würstchen wiener mettwurst leberwurst fleischwurst speck bacon lyoner mortadella fleischkäse leberkäse',
    kaese: 'käse gouda mozzarella feta parmesan frischkäse camembert emmentaler reibekäse streukäse weichkäse käseaufschnitt raclette brie halloumi hirtenkäse',
    glutenfrei: '=dinos schär',
    eier: '=eier =ei hühnereier =h-milch',
    gefluegel: 'hähnchen hühnchen geflügel =pute =huhn putenbrust putenfleisch putenschnitzel hähnchenfleisch hähnchenbrust hähnchenbrustfilet hähnchenfilet putenfilet hähnchenschnitzel hühnerfleisch geflügelfleisch putengeschnetzeltes hähnchengeschnetzeltes hähnchenschenkel',
    feinkost: 'räucherlachs hering matjes hummus tzatziki krautsalat kartoffelsalat fleischsalat nudelsalat eiersalat sushi tofu veggie vegan vegetarisch',
    milch: 'milch butter margarine joghurt quark sahne schmand crème fraîche creme fraiche buttermilch skyr pudding kefir frischmilch saure sahne mascarpone actimel blätterteig pizzateig kräuterbutter fruchtzwerge',
    tk: 'tiefkühl tiefkühlpizza pizza =eis speiseeis eiscreme fischstäbchen pommes nuggets rahmspinat eiswürfel kroketten tiefkühlgemüse vanilleeis schokoeis'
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

  /* Anzahl steht vorne im Namen, denn Google Notizen kennt kein eigenes Feld dafür: "2 x Milch", "2 Milch", "3 Packungen Tee". Gewicht und Volumen sind keine Anzahl. */
  const ZAHL = /^\s*([1-9]\d?)(?:\s*[x×]\s+(?=[\p{L}\d])|\s+(?!(?:x|kg|g|mg|ml|cl|dl|l|liter|gramm|kilo|prozent|up|in|er)(?!\p{L}))(?=\p{L}))/iu;
  const PACK = /^(packung|pck|dose|flasche|kiste|becher|beutel|bund|tüte|glas|gläser|stück|stk|kasten|kästen|netz|rolle)/i;
  function anzahl(name) { const m = ZAHL.exec(name); return m ? { n: +m[1], name: name.slice(m[0].length).trim() } : { n: 1, name: String(name).trim() }; }
  function mitAnzahl(name, n) { const a = anzahl(name); n = Math.max(1, Math.min(99, n)); return PACK.test(a.name) ? `${n} ${a.name}` : n === 1 ? a.name : `${n} x ${a.name}`; }

  const END = /^(n|en|e|s|er|ern|es)?$/;
  function classify(name) {
    const n = norm(name);
    if (EXACT[n]) return EXACT[n];
    if (/glutenfrei/.test(n)) return 'glutenfrei';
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

  /** Artikel mit einem Namenszusatz (cfg.extra, z. B. „Brot Mia“) stehen im Glutenfrei-Regal, Käse im Kühlregal gegenüber. */
  function extraOf(name, cfg) {
    const words = String(cfg.extra || '').split(/[,;]/).map(norm).filter(Boolean), t = norm(name).split(' ');
    if (!words.length || !t.some(x => words.includes(x))) return null;
    const rest = t.filter(x => !words.includes(x)), c = classify(rest.join(' ') || '-');
    // Glutenfreie Nudeln stehen bei den normalen Nudeln im Vorratsschrank.
    const pasta = rest.some(x => /^(nudel|pasta|spaghetti|penne|fusilli|makkaroni|maccheroni|spirelli|tagliatelle|lasagne|farfalle|rigatoni)/.test(x));
    const r = pasta ? ['vorrat', 'g_vorrat'] : c === 'kaese' ? ['feinkost', 'g_veg'] : !c || ['brot', 'fruehstueck', 'vorrat', 'backen', 'glutenfrei'].includes(c) ? ['glutenfrei', 'g_gluten'] : null;
    return r && cfg.depts.some(d => d.id === r[0]) ? { dept: r[0], field: cfg.fields.find(f => f.id === r[1] && f.dept === r[0]) } : null;
  }
  const OLD = { gefluegel: 'fleisch', kaese: 'wurst', feinkost: 'wurst', eier: 'vorrat', glutenfrei: 'vorrat', gewuerz: 'backen' };
  // Bei haltbaren Waren weiß der Regalinhalt es besser als die Wortliste: Kaffeefilter stehen beim Kaffee, Reiswaffeln beim Knäckebrot.
  const DRY = ['gewuerz', 'fruehstueck', 'suess', 'backen', 'vorrat', 'drogerie', 'haushalt'];
  /** Fundstelle laut Sortiment des Marktes, wenn der Plan das Regalfeld kennt. */
  function shelfInfo(name, cfg, dept) {
    const so = cfg.template >= 12 && SO(), r = so && so.suche(norm(name));
    if (!r || !r.at) return null;
    const s = so.stelle(r.at), f = s && cfg.fields.find(x => x.id === s.field);
    if (!f || (dept && f.dept !== dept)) return null;
    const b = r.at.boden, own = f.pos && f.pos.join() !== (root.Globus && root.Globus.pos[f.id] || []).join();
    return { field: f, height: b ? b < 3 ? 'oben' : b < 5 ? 'mitte' : 'unten' : '', note: '', guess: r.at.guess, source: 'Sortiment Globus', regal: r.at.regal, meter: r.at.von, ort: so.text(r.at), at: own ? null : s.at };
  }
  /** Abteilung eines Artikels: Gelerntes geht immer vor. */
  function deptOf(name, cfg) {
    const l = cfg.items[norm(name)];
    const has = id => cfg.depts.some(d => d.id === id), x = l && l.dept ? null : extraOf(name, cfg);
    if (x) return x.dept;
    const so = l && l.dept ? null : shelfInfo(name, cfg);
    if (so) return so.field.dept;
    let id = (l && l.dept) || classify(name);
    // Unbekannte Wörter: steht der Name wörtlich auf einem Regalfeld, zählt dessen Abteilung.
    if (!id || (!(l && l.dept) && (id === 'brot' || DRY.includes(id)))) { const n = norm(name), f = cfg.fields.filter(f => !id || DRY.includes(f.dept)).find(f => Object.values(f.content || {}).some(t => t.split(/[,;\n]/).some(p => { p = norm(p.replace(/\?\s*$/, '')); return p.length > 2 && (p === n || stem(p) === stem(n)); }))); if (f) return f.dept; }
    // Ältere Karten kennen die feineren Abteilungen noch nicht.
    return has(id) ? id : has(OLD[id]) ? OLD[id] : null;
  }

  /** Ein Hinweis, der mit "Regal 240, Meter 5, 6. Boden von oben" beginnt, ist ein genauer Platz, solange er zum Regalfeld passt. */
  function platzAus(note, f, cfg) {
    const m = /^Regal (\d{1,4})(?:, Meter (\d{1,2})(?:–(\d{1,2}))?)?(?:, (\d{1,2})\. Boden von oben)?(?:, (.+))?$/.exec(note || ''), so = SO(); if (!m || !so) return null;
    const at = { regal: +m[1], von: +m[2] || 0, bis: +(m[3] || m[2]) || 0, boden: +m[4] || 0 }, s = so.stelle(at); if (!s || s.field !== f.id) return null;
    const own = f.pos && f.pos.join() !== (root.Globus && root.Globus.pos[f.id] || []).join();
    return { regal: at.regal, meter: at.von, ort: so.text(at), at: own ? null : s.at, note: m[5] || '' };
  }
  /** Was sich die App zu einem Produkt aus der Suche des Marktes merkt. null, wenn der Plan das Regal nicht kennt. */
  function ausKatalog(p, cfg) {
    const so = SO(), at = { regal: p.regal, von: p.meter, bis: p.meter, boden: p.boden }, s = so && p.regal ? so.stelle(at) : null, f = s && cfg.fields.find(x => x.id === s.field);
    return f ? { dept: f.dept, field: f.id, height: p.boden ? p.boden < 3 ? 'oben' : p.boden < 5 ? 'mitte' : 'unten' : '', note: so.text(at) } : null;
  }

  /** Fundort: erst selbst gemerkt, dann aus dem Inhalt der Regalfelder. Nie geraten. */
  function placeOf(name, cfg) {
    const n = norm(name), l = cfg.items[n];
    if (l && l.field) {
      const f = cfg.fields.find(x => x.id === l.field);
      const so = f && shelfInfo(name, cfg, f.dept), same = so && so.field === f ? { regal: so.regal, meter: so.meter, ort: so.ort, at: so.at } : {};
      const ort = f && platzAus(l.note, f, cfg);
      if (ort) return { field: f, height: l.height || '', source: 'gemerkt', merk: l.note, ...ort };
      if (f) return { field: f, height: l.height || '', note: l.note || '', source: 'gemerkt', ...same };
    }
    const x = l && l.dept ? null : extraOf(name, cfg);
    if (x) {
      const so = x.field && shelfInfo('glutenfrei ' + n.split(' ').filter(t => !String(cfg.extra).split(/[,;]/).map(norm).includes(t)).join(' '), cfg, x.dept);
      if (so && so.field === x.field) return { ...so, source: 'Namenszusatz und Sortiment' };
    }
    if (x) return x.field ? { field: x.field, height: '', note: '', source: 'Namenszusatz' } : null;
    const dept = deptOf(name, cfg), so = shelfInfo(name, cfg, dept);
    if (so) return so;
    let best = null;
    for (const f of cfg.fields) {
      if (f.dept !== dept) continue;
      for (const [height, text] of Object.entries(f.content || {})) for (const part of text.split(/[,;\n]/)) {
        const p = norm(part);
        if (p.length < 3) continue;
        const hit = p === n || n.split(' ').includes(p) || p.split(' ').includes(n) ||
          (p.length >= 4 && n.endsWith(p)) || stem(p) === stem(n);
        // Genau derselbe Name schlägt jeden Teiltreffer; ein Artikel, der nur Teil eines längeren Eintrags ist, zählt am wenigsten.
        const len = p === n || stem(p) === stem(n) ? 1000 : p.split(' ').includes(n) ? 1 : p.length;
        if (hit && (!best || len > best.len)) best = { len, field: f, height: height === 'alle' ? '' : height, guess: /\?\s*$/.test(part) };
      }
    }
    return best ? { field: best.field, height: best.height, note: '', guess: best.guess, source: 'Regalkarte' } : null;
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
      const pos = i => i.place ? cfg.fields.filter(f => f.dept === g.dept.id).indexOf(i.place.field) * 1000 + (i.place.meter || 0) * 10 + (H[i.place.height] ?? 1) : 1e9;
      g.items.sort((a, b) => pos(a) - pos(b) || a.name.localeCompare(b.name, 'de'));
    }
    return [unknown, ...groups].filter(g => g.items.length);
  }

  /** „Milchwand, Mitte“ -> Regal „Milchwand“, Stelle „Mitte“. Selbst angelegte „Feld 3“ gehören zum Regal der Abteilung. */
  function shelfOf(field, dept) {
    if (/^Feld \d+$/.test(field.name)) return { name: dept.name, part: field.name };
    const i = field.name.indexOf(','), n = (i < 0 ? field.name : field.name.slice(0, i)).trim(), part = i < 0 ? '' : field.name.slice(i + 1).trim();
    const m = part ? null : /^(.+) (links|rechts|mitte|vorne|hinten)$/i.exec(n);
    return m ? { name: m[1], part: m[2] } : { name: n || dept.name, part };
  }
  /** Für die Uhr: alles, was am selben Regal liegt, zusammen und in Laufrichtung. */
  function watchList(items, cfg) {
    const out = [];
    for (const g of route(items, cfg)) {
      const shelves = new Map();
      for (const i of g.items) {
        const s = i.place ? shelfOf(i.place.field, g.dept) : { name: g.dept ? g.dept.name : 'Ohne Abteilung', part: '' }, key = (i.place ? 'r:' : 'x:') + s.name;
        if (!shelves.has(key)) shelves.set(key, { name: s.name, info: i.place || !g.dept ? '' : 'Platz noch unbekannt', kalt: !!(g.dept && g.dept.cool), artikel: [], infos: new Set() });
        const r = shelves.get(key); if (i.place) r.infos.add(i.place.field.info || '');
        const ort = i.place ? [s.part, i.place.ort || (i.place.height === 'mitte' ? 'mittlere Höhe' : i.place.height), i.place.note].filter(Boolean).join(', ') : '';
        r.artikel.push({ uid: i.uid, name: i.name, ort: i.place && i.place.guess ? 'vermutlich' + (ort ? ': ' + ort : '') : ort, fertig: !!i.done });
      }
      for (const { infos, ...r } of shelves.values()) out.push({ ...r, info: r.info || (infos.size === 1 ? [...infos][0] : '') });
    }
    return out;
  }

  const newConfig = () => ({ version: 1, depts: DEPTS.map(d => ({ ...d })), items: {}, fields: [] });

  /** Prüft eine importierte Karte und übernimmt nur bekannte Felder. */
  /** Möbel im Marktplan: Art = [Name, Farbe]. */
  const KINDS = { lebens: ['Lebensmittel', '#F6D9A8'], obst: ['Obst und Gemüse', '#BFE0A6'], fleisch: ['Fleisch', '#EBC1BD'], kuehl: ['Gekühlt', '#A9D3EE'], tk: ['Tiefgekühlt', '#86B4E6'],
    trinken: ['Getränke', '#A8DCCB'], drog: ['Drogerie und Putzen', '#DCC9EA'], tier: ['Tierbedarf', '#E9D6B8'], haus: ['Haushalt, Freizeit', '#E3E1DC'], kasse: ['Kasse, Empfang', '#CFCBC2'] };
  const SIDES = { innen: 'auf dem Regal', oben: 'darüber', unten: 'darunter', links: 'links daneben', rechts: 'rechts daneben' };
  /** Lage im Plan [x, y, Breite, Höhe], ganze Zahlen im erlaubten Bereich, sonst null. */
  function rect(p) {
    if (!Array.isArray(p) || p.length !== 4 || !p.every(v => typeof v === 'number' && Number.isFinite(v))) return null;
    const c = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)));
    return [c(p[0], 0, 4000), c(p[1], 0, 4000), c(p[2], 8, 2000), c(p[3], 8, 2000)];
  }
  function checkConfig(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.depts) || !o.depts.length) throw new Error('Das ist keine Regalkarte.');
    const s = (v, n) => String(v ?? '').slice(0, n);
    const id = v => { if (!/^[A-Za-z0-9_-]{1,40}$/.test(v)) throw new Error('Die Datei enthält eine ungültige Kennung.'); return v; };
    const height = h => (h in H ? h : '');
    const depts = o.depts.map(d => ({ id: id(d.id), name: s(d.name, 60), cool: !!d.cool }));
    const fields = (Array.isArray(o.fields) ? o.fields : []).map(f => ({
      id: id(f.id), dept: id(f.dept), name: s(f.name, 40), photo: !!f.photo, stamp: Number(f.stamp) || 0,
      info: s(f.info, 120), content: { alle: s(f.content && f.content.alle, 500), oben: s(f.content && f.content.oben, 500), mitte: s(f.content && f.content.mitte, 500), unten: s(f.content && f.content.unten, 500) },
      ...(rect(f.pos) ? { pos: rect(f.pos) } : {})
    })).filter(f => depts.some(d => d.id === f.dept));
    const ids = new Set();
    const boxes = (Array.isArray(o.boxes) ? o.boxes : []).slice(0, 400).map(b => {
      const r = rect([b.x, b.y, b.w, b.h]); if (!r || ids.has(id(b.id))) return null; ids.add(b.id);
      return { id: b.id, kind: KINDS[b.kind] ? b.kind : 'haus', x: r[0], y: r[1], w: r[2], h: r[3], name: s(b.name, 60), sub: s(b.sub, 80), side: SIDES[b.side] ? b.side : 'innen', size: Math.min(40, Math.max(6, Number(b.size) || 18)), n: Math.max(-20, Math.min(20, Math.round(Number(b.n)) || 0)) };
    }).filter(Boolean);
    const items = {};
    for (const [k, v] of Object.entries(o.items || {})) {
      if (k === '__proto__' || !v) continue;
      items[k] = { dept: v.dept ? id(v.dept) : null, field: v.field ? id(v.field) : null, height: height(v.height), note: s(v.note, 120) };
    }
    return { version: 1, template: Number(o.template) || 0, extra: s(o.extra, 80), favs: (Array.isArray(o.favs) ? o.favs : []).slice(0, 300).map(x => s(x, 120)).filter(Boolean), depts, items, fields, boxes };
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

  /* ---------- Position aus Funksignalen ----------
     sig: { Ortskennung: [ {"w:BSSID": dBm, "b:Beacon": dBm}, … ] }, Ort = Regalfeld oder Abteilung. */
  const FLOOR = -92, PER_PLACE = 6;
  function addSample(sig, place, wifi, ble) {
    const all = [...Object.entries(wifi || {}).map(([k, v]) => ['w:' + k, v]), ...Object.entries(ble || {}).map(([k, v]) => ['b:' + k, v])]
      .filter(([, v]) => v < 0 && v > -90).sort((a, b) => b[1] - a[1]).slice(0, 30);
    if (!all.length) return false;
    sig[place] = [...(sig[place] || []), Object.fromEntries(all)].slice(-PER_PLACE);
    return true;
  }
  /** Wahrscheinlichste Abteilung oder null. sure = deutlich vor der zweitbesten. */
  function locate(wifi, ble, sig, cfg) {
    const deptOfPlace = id => cfg.depts.some(d => d.id === id) ? id : (cfg.fields.find(f => f.id === id) || {}).dept;
    const samples = Object.entries(sig).flatMap(([id, l]) => l.map(v => ({ dept: deptOfPlace(id), v }))).filter(s => s.dept);
    const seen = {};
    for (const s of samples) for (const k in s.v) seen[k] = (seen[k] || 0) + 1;
    // Was nur einmal auftauchte, war vermutlich ein Handy-Hotspot.
    const known = k => seen[k] >= (samples.length > 5 ? 2 : 1);
    const now = {};
    for (const [k, v] of Object.entries(wifi || {})) if (known('w:' + k)) now['w:' + k] = v;
    for (const [k, v] of Object.entries(ble || {})) if (known('b:' + k)) now['b:' + k] = v;
    const keys = Object.keys(now), hasW = keys.some(k => k[0] === 'w'), hasB = keys.some(k => k[0] === 'b');
    if (keys.length < 3) return null;
    const by = {};
    for (const s of samples) {
      const u = new Set([...keys, ...Object.keys(s.v).filter(k => known(k) && (k[0] === 'w' ? hasW : hasB))]);
      let sum = 0;
      for (const k of u) sum += (Math.max(now[k] ?? FLOOR, FLOOR) - Math.max(s.v[k] ?? FLOOR, FLOOR)) ** 2;
      (by[s.dept] = by[s.dept] || []).push(Math.sqrt(sum / u.size));
    }
    const rank = Object.entries(by).map(([dept, l]) => { l.sort((a, b) => a - b); return { dept, d: l.length > 1 ? (l[0] + l[1]) / 2 : l[0] }; }).sort((a, b) => a.d - b.d);
    if (rank.length < 2 || rank[0].d > 14) return null;
    return { dept: rank[0].dept, d: rank[0].d, sure: rank[1].d - rank[0].d >= 1 };
  }
  /** Übernimmt Messwerte aus einer Datei, soweit Orte und Werte gültig sind. */
  function checkSignals(o, cfg) {
    const out = {}, places = new Set([...cfg.depts, ...cfg.fields].map(x => x.id));
    for (const [id, l] of Object.entries(o && typeof o === 'object' ? o : {})) {
      if (!places.has(id) || !Array.isArray(l)) continue;
      out[id] = l.slice(-PER_PLACE).map(v => Object.fromEntries(Object.entries(v || {}).filter(([k, x]) => /^[wb]:[0-9a-z:]{2,60}$/i.test(k) && x < 0 && x > -120).slice(0, 30)));
    }
    return out;
  }

  /** Abteilungen in der Reihenfolge des Rundgangs, nicht besuchte behalten ihre Reihenfolge dahinter. */
  function applyWalk(cfg, order) {
    const visited = order.map(id => cfg.depts.find(d => d.id === id)).filter(Boolean);
    cfg.depts = [...visited, ...cfg.depts.filter(d => !visited.includes(d))];
  }

  /** Übernimmt die Vorlage des Marktes. Gelerntes, eigene Abteilungen, eigene Felder und Fotos bleiben. */
  function applyTemplate(old, tpl) {
    const copy = x => JSON.parse(JSON.stringify(x)), t = new Set(tpl.fields.map(f => f.id)), d = new Set(tpl.depts.map(x => x.id));
    const photo = f => { const o = old.fields.find(x => x.id === f.id); return o && o.photo ? { photo: true, stamp: o.stamp } : {}; };
    return { version: 1, template: tpl.version, extra: old.extra || '', favs: [...(old.favs || [])], items: copy(old.items), depts: [...copy(tpl.depts), ...copy(old.depts.filter(x => !d.has(x.id)))],
      boxes: [...copy(tpl.boxes), ...copy((old.boxes || []).filter(b => !tpl.boxes.some(x => x.id === b.id)))],
      fields: [...old.fields.filter(f => !t.has(f.id)).map(copy), ...copy(tpl.fields).map(f => ({ ...f, ...photo(f) }))] };
  }

  /** Ergänzt eine schon übernommene Vorlage um Neues. Reihenfolge und eigene Änderungen bleiben. */
  function upgradeTemplate(cfg, tpl) {
    if (!cfg.template || cfg.template >= tpl.version) return false;
    tpl.depts.forEach((d, i) => {
      if (cfg.depts.some(x => x.id === d.id)) return;
      const before = tpl.depts.slice(0, i).reverse().map(x => cfg.depts.findIndex(y => y.id === x.id)).find(k => k >= 0);
      cfg.depts.splice(before === undefined ? 0 : before + 1, 0, { ...d });
    });
    // Seit Version 2 gab es keine neuen Felder: Was jetzt fehlt, wurde gelöscht.
    if (cfg.template < 2) for (const f of tpl.fields) if (!cfg.fields.some(x => x.id === f.id)) cfg.fields.push(JSON.parse(JSON.stringify(f)));
    if (cfg.template < 3) cfg.boxes = JSON.parse(JSON.stringify(tpl.boxes));
    if (cfg.template < 4) for (const b of cfg.boxes || []) if (b.id === 'b_socken' && b.name === 'Strümpfe, Socken') b.name = 'Tschibo';
    // Neue Erkenntnisse zu Regalinhalten ergänzen, ohne eigene Einträge zu verlieren: Vermutetes wird bestätigt.
    if (cfg.template < 5) for (const t of tpl.fields.filter(x => ['g_wurst', 'g_jogh', 'g_drink', 'g_butter', 'g_feta', 'g_frisch', 'g_tier', 'g_putz', 'g_gluten', 'g_truhen', 'g_klo', 'g_veg', 'g_pizza', 'g_tkfl', 'g_torte', 'g_tkgem', 'g_pommes', 'g_suess', 'g_vorrat', 'g_frueh'].includes(x.id))) {
      const f = cfg.fields.find(x => x.id === t.id); if (!f) continue;
      for (const k of ['alle', 'oben', 'mitte', 'unten']) {
        const own = (f.content[k] || '').split(',').map(x => x.trim()).filter(Boolean);
        for (const w of (t.content[k] || '').split(',').map(x => x.trim()).filter(Boolean)) {
          const base = w.replace(/\?$/, ''), i = own.findIndex(x => x.replace(/\?$/, '').toLowerCase() === base.toLowerCase());
          if (i < 0) own.push(w); else if (own[i].endsWith('?') && !w.endsWith('?')) own[i] = w;
        }
        f.content[k] = own.join(', ').slice(0, 500);
      }
    }
    if (cfg.template < 6) for (const b of cfg.boxes || []) if (b.id === 'b_aktion' && b.sub === 'genauer Aufbau offen') { b.name = 'Käsetheke'; b.sub = 'mit Aktionskörben'; }
    // Ab Version 7 stimmt der Grundriss mit dem Rettungsplan überein: Vorlagen-Möbel und -Felder bekommen die neue Lage.
    if (cfg.template < 7) {
      const ids = new Set(tpl.boxes.map(b => b.id)), alt = new Map((cfg.boxes || []).map(b => [b.id, b]));
      cfg.boxes = [...tpl.boxes.map(b => ({ ...JSON.parse(JSON.stringify(b)), ...(alt.has(b.id) ? { name: alt.get(b.id).name, sub: alt.get(b.id).sub, kind: alt.get(b.id).kind } : {}) })), ...(cfg.boxes || []).filter(b => !ids.has(b.id))];
      for (const f of cfg.fields) if (tpl.pos[f.id]) delete f.pos;
    }
    if (cfg.template < 8) cfg.boxes = cfg.boxes.map(b => {
      const o = (tpl.alt || {})[b.id], t = o && [b.x, b.y, b.w, b.h].join() === o.join() && tpl.boxes.find(x => x.id === b.id);
      return t ? { ...b, x: t.x, y: t.y, w: t.w, h: t.h, side: t.side } : b;
    });
    // Ab Version 9 steht jedes Regal einzeln im Plan. Die großen Sammelfelder werden zu genauen Regalen; eigene Wörter darin bleiben.
    if (cfg.template < 12) {
      const bekannt = (cfg.template < 9 ? tpl.alteFelder : cfg.template < 10 ? tpl.felder9 : cfg.template < 11 ? tpl.felder10 : tpl.felder11).split(' '), neu9 = tpl.felder11.split(' ').filter(x => !tpl.alteFelder.split(' ').includes(x)), geaendert = ['g_frueh', 'g_suess', 'g_vorrat', 'g_klo', 'g_putz', 'g_tier', 'g_gewuerz', 'g_oel', 'g_tkfl', 'g_tkgem', 'g_pommes', 'g_pizza', 'g_wein', ...neu9];
      const ids = new Set(tpl.boxes.map(b => b.id)), weg = new Set(tpl.weg), copy = x => JSON.parse(JSON.stringify(x));
      cfg.boxes = [...copy(tpl.boxes), ...(cfg.boxes || []).filter(b => !ids.has(b.id) && !weg.has(b.id))];
      const words = f => Object.values(f.content).join(',').split(',').map(x => norm(x.replace(/\?\s*$/, ''))), known = new Set([...tpl.fields.flatMap(words), ...tpl.alteWorte.split(',').map(norm)]);
      for (const t of tpl.fields) {
        const f = cfg.fields.find(x => x.id === t.id);
        // Was es schon in der alten Vorlage gab und jetzt fehlt, wurde gelöscht.
        if (!f) { if (!bekannt.includes(t.id)) cfg.fields.push(copy(t)); continue; }
        if (tpl.pos[f.id]) delete f.pos;
        if (!geaendert.includes(f.id)) continue;
        const own = (f.content.alle || '').split(',').map(x => x.trim()).filter(x => x && !known.has(norm(x.replace(/\?$/, ''))));
        Object.assign(f, { dept: t.dept, name: t.name, info: t.info }); f.content.alle = [t.content.alle, ...own].join(', ').slice(0, 500);
      }
      const at = new Map(tpl.fields.map((f, i) => [f.id, i])), rank = f => at.has(f.id) ? at.get(f.id) : 1e6;
      cfg.fields.sort((a, b) => rank(a) - rank(b));
      for (const d of cfg.depts) if (d.id === 'backen' && d.name === 'Backen & Gewürze') d.name = 'Backen';
      const i = cfg.depts.findIndex(d => d.id === 'vorrat'), j = cfg.depts.findIndex(d => d.id === 'backen');
      if (i >= 0 && j === i + 1) cfg.depts.splice(i, 2, cfg.depts[j], cfg.depts[i]);
    }
    cfg.template = tpl.version;
    return true;
  }

  /** Was passiert mit den gewählten Favoriten: schon offen = nichts, abgehakt = wieder öffnen, sonst neu eintragen. */
  function planFavs(names, list) {
    const out = { add: [], reopen: [], there: [] }, seen = new Set();
    for (const name of names) {
      const n = norm(name); if (seen.has(n)) continue; seen.add(n);
      if (list.some(i => !i.done && norm(i.name) === n)) { out.there.push(name); continue; }
      const old = list.find(i => i.done && !i.local && i.name === name);
      if (old) out.reopen.push(old); else out.add.push(name);
    }
    return out;
  }

  root.Logic = { ausKatalog, anzahl, mitAnzahl, KINDS, SIDES, rect, planFavs, upgradeTemplate, applyTemplate, addSample, locate, checkSignals, applyWalk, DEPTS, norm, classify, deptOf, placeOf, shelfInfo, route, watchList, newConfig, checkConfig, overlay };
  if (typeof module !== 'undefined') module.exports = root.Logic;
})(typeof window !== 'undefined' ? window : globalThis);
