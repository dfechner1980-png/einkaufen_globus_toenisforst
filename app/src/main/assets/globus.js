'use strict';
/* Vorlage Globus Tönisvorst, Stand 16.12.2026, aus Videos eines Einkaufs abgelesen.
   Ein Fragezeichen hinter einem Artikel heißt: nur vermutet. "alle" = Höhe unbekannt oder egal. */
(function (root) {
  const depts = [
    ['getraenke', 'Getränke'], ['obst', 'Obst & Gemüse'], ['brot', 'Brot & Backwaren'], ['fruehstueck', 'Frühstück, Kaffee & Tee'],
    ['suess', 'Süßes & Knabbern'], ['vorrat', 'Vorratsschrank'], ['backen', 'Backen & Gewürze'], ['glutenfrei', 'Glutenfrei'], ['eier', 'Eier & H-Milch'],
    ['drogerie', 'Drogerie'], ['haushalt', 'Haushalt & Putzen'], ['tier', 'Tierbedarf'], ['sonst', 'Sonstiges'],
    ['kaese', 'Käse', 1], ['milch', 'Milchprodukte', 1], ['wurst', 'Wurst & Aufschnitt', 1], ['fleisch', 'Fleisch & Fisch', 1],
    ['feinkost', 'Feinkost & Vegetarisch', 1], ['gefluegel', 'Geflügel', 1], ['tk', 'Tiefkühl', 1]
  ].map(([id, name, cool]) => ({ id, name, cool: !!cool }));
  // Kennung, Abteilung, Name, wo es steht, Lage im Plan [x, y, Breite, Höhe], Inhalt
  const F = [
    ['g_wasser', 'getraenke', 'Wasser-Insel', 'Getränkemarkt, hinterer Teil', [1600, 472, 112, 196], { alle: 'Wasser, Mineralwasser' }],
    ['g_cola', 'getraenke', 'Cola und Limo', 'Getränkemarkt, vorne beim Durchgang', [1600, 732, 112, 100], { alle: 'Cola, Limo, Limonade, Sprite?, Fanta?' }],
    ['g_bier', 'getraenke', 'Bier-Insel', 'Getränkemarkt, beim Eingang', [1600, 842, 112, 166], { alle: 'Bier, Pils?, Radler?' }],
    ['g_saft', 'getraenke', 'Saftregal', 'Getränkemarkt, Außenwand hinten', [1742, 440, 24, 235], { alle: 'Saft, Orangensaft?, Apfelsaft?' }],
    ['g_energy', 'getraenke', 'Wandregal Energy', 'Getränkemarkt, Außenwand vorne', [1742, 730, 24, 280], { alle: 'Energydrink, Energy' }],
    ['g_wein', 'getraenke', 'Wein und Spirituosen', 'im Markt hinter dem Obst', [1342, 440, 178, 230], { alle: 'Wein, Rotwein, Weißwein, Sekt?' }],
    ['g_toast', 'brot', 'Abgepacktes Brot', 'Rückwand, rechts von der Bäckerei', [1172, 374, 188, 18], { alle: 'Toast, Toastbrot' }],
    ['g_baeck', 'brot', 'Bäckerei', 'Mitte der Rückwand', [800, 374, 260, 80], { alle: 'Brot, Brötchen, Baguette?, Kuchen?' }],
    ['g_frueh', 'fruehstueck', 'Frühstück', 'hinter der Bäckerei-Ecke, vor dem Wein', [1044, 440, 256, 112], { alle: 'Kaffee, Tee, Müsli, Cornflakes?, Kellogs?' }],
    ['g_suess', 'suess', 'Süßwaren', 'am Hauptgang neben dem Frühstück', [1044, 562, 256, 108], { alle: 'Schokolade, Kekse, Weingummi?, Gummibärchen?' }],
    ['g_vorrat', 'vorrat', 'Vorratsschrank', 'gegenüber der Bäckerei', [810, 490, 220, 180], { alle: 'Nudeln, Ketchup, Konserven, Tomatensoße?, Nudelsoße, Reis?' }],
    ['g_gluten', 'glutenfrei', 'Glutenfrei-Regal', 'am Hauptgang, hinter dem Geflügelregal', [563, 546, 32, 124], { alle: 'Glutenfrei, Glutenfreie, Glutenfreies, Schär, Dinos' }],
    ['g_hmilch', 'eier', 'H-Milch-Regal', 'Rückwand, ganz hinten links', [112, 374, 100, 18], { alle: 'H-Milch' }],
    ['g_eier', 'eier', 'Eier-Regal', 'Rückwand, links neben der Fleischtheke', [214, 374, 100, 18], { alle: 'Eier' }],
    ['g_klo', 'drogerie', 'Papierregal', 'linke Außenwand, vorne', [68, 822, 18, 130], { alle: 'Toilettenpapier, Feuchtes Toilettenpapier?' }],
    ['g_putz', 'haushalt', 'Waschen und Putzen', 'vordere Wand, ganz links', [112, 1088, 180, 22], { alle: 'Reiniger, Putzmittel, Spülmittel?, Waschmittel?' }],
    ['g_tier', 'tier', 'Tiernahrung', 'zwischen Elektro und Drogerie', [332, 932, 290, 62], { alle: 'Hundefutter, Katzenfutter, Leckerli?' }],
    ['g_reibe', 'kaese', 'Käsemarkt, erste Türen', 'linke Außenwand, gleich hinter der H-Milch', [68, 400, 20, 70], { alle: 'Streukäse?, Reibekäse?, Geriebener Käse?' }],
    ['g_feta', 'kaese', 'Käsemarkt, Mitte', 'Schild „Feta/Mozzarella“', [68, 470, 20, 70], { alle: 'Feta, Mozzarella' }],
    ['g_frisch', 'kaese', 'Käsemarkt, letzte Türen', 'linke Außenwand, grüne Schilder', [68, 540, 20, 66], { alle: 'Frischkäse?' }],
    ['g_weich', 'kaese', 'Käsereihe links', 'Schild „Weichkäse“, gegenüber vom Käsemarkt', [128, 640, 60, 18], { alle: 'Weichkäse, Camembert?, Brie?' }],
    ['g_stueck', 'kaese', 'Käsereihe Mitte', 'Schild „Käse am Stück“', [188, 640, 40, 18], { alle: 'Käse am Stück, Parmesan?' }],
    ['g_kauf', 'kaese', 'Käsereihe rechts', 'Schild „Käseaufschnitt“, zum Milchregal hin', [228, 640, 56, 18], { alle: 'Käseaufschnitt, Käse, Gouda?, Emmentaler?' }],
    ['g_milch', 'milch', 'Milchwand, erste 6 Türen', 'Schild „Frischmilch“, ab der Fleischtheke gezählt', [310, 432, 20, 62], { alle: 'Milch, Frischmilch, Vollmilch', mitte: 'Protein-Milch, Bio-Milch' }],
    ['g_drink', 'milch', 'Milchwand, Mitte', 'Schild „Milchgetränke“, rund 10 Türen', [310, 494, 20, 104], { alle: 'Actimel, Trinkjoghurt, Caffè Latte, Eiskaffee', mitte: 'Müllermilch', unten: 'Kakao?, Buttermilch?, Kefir?' }],
    ['g_butter', 'milch', 'Milchwand, hintere Türen', 'Schild „Butter/Margarine“, zum Hauptgang hin', [310, 598, 20, 72], { alle: 'Butter, Margarine' }],
    ['g_jogh', 'milch', 'Rückseite der Milchwand', 'Schild „Naturjoghurt“, gleich an der Fleischtheke', [330, 432, 20, 110], { alle: 'Naturjoghurt, Joghurt, Sahne?, Schmand?, Quark?' }],
    ['g_salami', 'wurst', 'Wurstreihe, erste Türen', 'Schild „Salami“, ab der Fleischtheke gezählt', [384, 432, 28, 70], { alle: 'Salami' }],
    ['g_wurst', 'wurst', 'Wurstreihe', 'zwischen Milchwand und Sushi-Insel', [384, 432, 28, 238], { alle: 'Wurst, Aufschnitt, Schinken?, Würstchen?' }],
    ['g_truhen', 'fleisch', 'Fleischtheke und Truhen', 'Rückwand, die Truhen stehen direkt davor', [318, 374, 326, 54], { alle: 'Fleisch, Hackfleisch?, Gehacktes?, Rindfleisch?, Schweinefleisch?, Schnitzel?, Steak?, Bratwurst?' }],
    ['g_fisch', 'fleisch', 'Fischtheke', 'zwischen Bäckerei und Fleischtheke', [648, 374, 108, 20], { alle: 'Fisch, Forelle?, Lachs?' }],
    ['g_fifein', 'feinkost', 'Feinkostreihe, erste Hälfte', 'Schild „Fischfeinkost“, ab der Fleischtheke', [506, 432, 28, 112], { alle: 'Räucherlachs, Hering?, Matjes?' }],
    ['g_veg', 'feinkost', 'Feinkostreihe, hintere Hälfte', 'Schild „Vegetarisch/Vegan“, am Hauptgang', [506, 544, 28, 126], { alle: 'Vegetarisch, Vegan, Tofu?' }],
    ['g_sushi', 'feinkost', 'Sushi-Insel', 'zwischen Wurst und Feinkost', [436, 436, 46, 172], { alle: 'Sushi, Sojasoße' }],
    ['g_gefl', 'gefluegel', 'Geflügelregal', 'kurzer Block gegenüber der Fleischtheke', [556, 432, 46, 74], { alle: 'Geflügel, Hähnchen, Putenfleisch?, Hähnchenbrust?, Putenbrust?, Hähnchenfleisch?' }],
    ['g_torte', 'tk', 'Tiefkühlreihe 1', 'Schild „Torten/Kuchen“, neben dem Geflügel', [624, 446, 30, 224], { alle: 'Torte, Tiefkühltorte, Tiefkühlkuchen' }],
    ['g_eis', 'tk', 'Tiefkühlreihe 1, Stirnseite', 'zur Fleischtheke hin', [624, 432, 30, 14], { alle: 'Eis, Speiseeis, Vanilleeis, Eiscreme' }],
    ['g_pizza', 'tk', 'Tiefkühlreihe 2, Stirnseite', 'zur Fischtheke hin', [684, 432, 32, 16], { alle: 'Pizza, Tiefkühlpizza' }],
    ['g_tkfl', 'tk', 'Tiefkühlreihe 2', 'Schild „Fleisch“', [684, 448, 32, 84], { alle: 'Nuggets?, Chicken Nuggets?, Tiefkühlfleisch' }],
    ['g_tkgem', 'tk', 'Tiefkühlreihe 3', 'Schild „Gemüse“, neben dem Vorratsschrank', [742, 432, 32, 100], { alle: 'Tiefkühlgemüse, Spinat, Rahmspinat, Erbsen?' }],
    ['g_pommes', 'tk', 'Tiefkühlreihe 3, hinten', 'zum Hauptgang hin', [742, 560, 32, 110], { alle: 'Pommes, Kroketten?' }]
  ];
  const pos = {
    getraenke: [1565, 412, 200, 690], obst: [1342, 724, 216, 386], brot: [800, 374, 560, 80], fruehstueck: [1044, 440, 256, 112], suess: [1044, 562, 256, 108],
    vorrat: [810, 490, 220, 180], backen: [810, 490, 220, 180], eier: [112, 374, 202, 18], glutenfrei: [563, 546, 32, 124], drogerie: [68, 664, 216, 330], haushalt: [112, 1060, 324, 50], tier: [332, 932, 290, 62],
    kaese: [68, 400, 216, 258], milch: [310, 432, 40, 238], wurst: [384, 432, 28, 238], fleisch: [318, 374, 438, 54], feinkost: [436, 432, 98, 238], gefluegel: [556, 432, 46, 74], tk: [624, 432, 150, 238]
  };
  for (const f of F) pos[f[0]] = f[4];
  const fields = F.map(([id, dept, name, info, , c]) => ({ id, dept, name, info, photo: false, stamp: 0, content: { alle: c.alle || '', oben: c.oben || '', mitte: c.mitte || '', unten: c.unten || '' } }));
  root.Globus = { version: 2, depts, fields, pos, box: [56, 362, 1722, 870] };
  if (typeof module !== 'undefined') module.exports = root.Globus;
})(typeof window !== 'undefined' ? window : globalThis);
