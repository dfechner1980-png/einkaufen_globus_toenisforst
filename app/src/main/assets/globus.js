'use strict';
/* Vorlage Globus Tönisvorst, Stand 23.12.2026: Grundriss nach dem Flucht- und Rettungsplan, Inhalte aus Videos und Fotos.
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
    ['g_wasser', 'getraenke', 'Wasser-Insel', 'Getränkemarkt, hinterer Teil', [1634, 454, 97, 222], { alle: 'Wasser, Mineralwasser' }],
    ['g_cola', 'getraenke', 'Cola und Limo', 'Getränkemarkt, vorne beim Durchgang', [1634, 716, 97, 112], { alle: 'Cola, Limo, Limonade, Sprite?, Fanta?' }],
    ['g_bier', 'getraenke', 'Bier-Insel', 'Getränkemarkt, beim Eingang', [1634, 844, 97, 147], { alle: 'Bier, Pils?, Radler?' }],
    ['g_saft', 'getraenke', 'Saftregal', 'Getränkemarkt, Außenwand hinten', [1759, 445, 12, 230], { alle: 'Saft, Orangensaft?, Apfelsaft?' }],
    ['g_energy', 'getraenke', 'Wandregal Energy', 'Getränkemarkt, Außenwand vorne', [1759, 716, 12, 275], { alle: 'Energydrink, Energy' }],
    ['g_wein', 'getraenke', 'Wein und Spirituosen', 'im Markt hinter dem Obst', [1364, 436, 198, 240], { alle: 'Wein, Rotwein, Weißwein, Sekt?' }],
    ['g_toast', 'brot', 'Abgepacktes Brot', 'Rückwand, rechts von der Bäckerei', [1081, 357, 236, 14], { alle: 'Toast, Toastbrot' }],
    ['g_baeck', 'brot', 'Bäckerei', 'Mitte der Rückwand', [814, 357, 264, 53], { alle: 'Brot, Brötchen, Baguette?, Kuchen?' }],
    ['g_frueh', 'fruehstueck', 'Frühstück', 'hinter der Bäckerei-Ecke, vor dem Wein', [1058, 438, 282, 135], { alle: 'Kaffee, Kaffeepads, Kaffeekapseln, Kaffeefilter, Tee, Müsli, Granola, Haferflocken, Porridge, Cornflakes, Kellogs, Smacks, Knäckebrot, Reiswaffeln, Honig, Marmelade, Konfitüre, Nutella' }],
    ['g_suess', 'suess', 'Süßwaren', 'am Hauptgang neben dem Frühstück, mit Chips und Knabberzeug', [1058, 581, 282, 90], { alle: 'Schokolade, Kekse, Bonbons, Werthers?, Riesen?, Pralinen, Fruchtgummi, Gummibärchen, Haribo, Lakritz, Süße Backwaren, Chips, Pringles, Tortilla-Chips, Salzstangen, Saltletts, Popcorn, Erdnüsse?, Knabberzeug' }],
    ['g_vorrat', 'vorrat', 'Vorratsschrank', 'gegenüber der Bäckerei', [771, 505, 275, 166], { alle: 'Nudeln, Spaghetti, Barilla, Nudelsoße, Pesto, Tomatensoße, Passata, Gehackte Tomaten, Tomatenmark, Ketchup, Senf, Mayonnaise, Remoulade, Konserven, Thunfisch, Fischkonserven, Apfelmus, Obstkonserven, Ananas, Würstchen im Glas, Bockwurst, Brühe, Fond, Soßenbinder?, Miracoli, Fertiggerichte, Reis, Semmelbrösel, Paniermehl, Backerbsen' }],
    ['g_gluten', 'glutenfrei', 'Glutenfrei-Regal', 'am Hauptgang, hinter dem Geflügelregal', [561, 576, 23, 91], { alle: 'Glutenfrei, Glutenfreie, Glutenfreies, Schär, Alnavit, Schnitzer, Dinos, Biosaurus, Glutenfreie Cornflakes, Glutenfreies Brot, Zwieback?, Pizzaboden?' }],
    ['g_hmilch', 'eier', 'H-Milch-Regal', 'Rückwand, ganz hinten links', [92, 357, 68, 14], { alle: 'H-Milch' }],
    ['g_eier', 'eier', 'Eier-Regal', 'Rückwand, links neben der Fleischtheke', [163, 357, 68, 14], { alle: 'Eier' }],
    ['g_klo', 'drogerie', 'Papierregal', 'Wand „Körperpflege“ bis zur Ecke „Waschen & Putzen“', [94, 819, 14, 172], { alle: 'Toilettenpapier, Klopapier, Hakle, Zewa, Küchenrolle, Küchentücher, Taschentücher, Kosmetiktücher, Feuchtes Toilettenpapier?' }],
    ['g_putz', 'haushalt', 'Waschen und Putzen', 'vordere Wand links, Schild „Waschen & Putzen“', [110, 1006, 162, 12], { alle: 'Reiniger, Putzmittel, Spülmittel, Waschmittel, Ariel, Persil, Weichspüler, Perwoll, Feinwaschmittel, Spülmaschinentabs?, Schuhpflege?' }],
    ['g_tier', 'tier', 'Tiernahrung', 'zwischen Elektro und Drogerie', [314, 920, 303, 71], { alle: 'Hundefutter, Katzenfutter, Hundesnacks, Leckerli, Kauknochen?, Nagerfutter, Kaninchenfutter, Heu, Einstreu, Katzenstreu?' }],
    ['g_reibe', 'kaese', 'Käsemarkt, erste Türen', 'linke Außenwand, gleich hinter der H-Milch', [94, 398, 14, 71], { alle: 'Streukäse?, Reibekäse?, Geriebener Käse?' }],
    ['g_feta', 'kaese', 'Käsemarkt, Mitte', 'Schilder „Schmelzkäse“, dann „Feta/Mozzarella“', [94, 469, 14, 71], { alle: 'Feta, Mozzarella, Schmelzkäse, Scheibletten?, Brunch?' }],
    ['g_frisch', 'kaese', 'Käsemarkt, letzte Türen', 'linke Außenwand, Schilder „Frischkäse“', [94, 540, 14, 71], { alle: 'Frischkäse, Philadelphia?, Kräuterfrischkäse?' }],
    ['g_weich', 'kaese', 'Käsereihe links', 'Schild „Weichkäse“, gegenüber vom Käsemarkt', [120, 592, 63, 26], { alle: 'Weichkäse, Camembert?, Brie?' }],
    ['g_stueck', 'kaese', 'Käsereihe Mitte', 'Schild „Käse am Stück“', [183, 592, 42, 26], { alle: 'Käse am Stück, Parmesan?' }],
    ['g_kauf', 'kaese', 'Käsereihe rechts', 'Schild „Käseaufschnitt“, zum Milchregal hin', [224, 592, 59, 26], { alle: 'Käseaufschnitt, Käse, Gouda?, Emmentaler?' }],
    ['g_milch', 'milch', 'Milchwand, erste 6 Türen', 'Schild „Frischmilch“, ab der Fleischtheke gezählt', [321, 444, 20, 58], { alle: 'Milch, Frischmilch, Vollmilch', mitte: 'Protein-Milch, Bio-Milch' }],
    ['g_drink', 'milch', 'Milchwand, Mitte', 'Schild „Milchgetränke“, rund 10 Türen', [321, 502, 20, 98], { alle: 'Actimel, Trinkjoghurt, Caffè Latte, Eiskaffee, Ayran, Kefir', mitte: 'Müllermilch', unten: 'Kakao?, Buttermilch?' }],
    ['g_butter', 'milch', 'Milchwand, hintere Türen', 'Schild „Butter/Margarine“, zum Hauptgang hin', [321, 600, 20, 68], { alle: 'Butter, Margarine, Kerrygold, Streichzart, Kräuterbutter?, Rama?' }],
    ['g_jogh', 'milch', 'Rückseite der Milchwand', 'Rückseite der Milchwand, Schilder „Sahne/Schmand“ und „Laktosefrei“', [341, 444, 20, 104], { alle: 'Naturjoghurt, Joghurt, Sahne, Schlagsahne, Kochsahne, Schmand, Saure Sahne?, Crème fraîche?, Laktosefrei, Quark?' }],
    ['g_salami', 'wurst', 'Wurstreihe, erste Türen', 'Schild „Salami“, ab der Fleischtheke gezählt', [380, 444, 38, 66], { alle: 'Salami' }],
    ['g_wurst', 'wurst', 'Wurstreihe', 'zwischen Milchwand und Sushi-Insel, nach der Salami: Aufschnitt, Aspik, Streichwurst, Würste', [380, 444, 38, 224], { alle: 'Wurst, Aufschnitt, Brühwurst, Fleischwurst?, Mortadella?, Aspik, Sülze, Streichwurst, Leberwurst, Teewurst, Mettwurst?, Würstchen, Wiener?, Schinken?' }],
    ['g_truhen', 'fleisch', 'Fleischtheke und Truhen', 'Rückwand, die SB-Truhen mit abgepacktem Fleisch stehen direkt davor', [233, 357, 209, 40], { alle: 'Fleisch, Hackfleisch?, Gehacktes?, Rindfleisch?, Schweinefleisch?, Schnitzel?, Steak?, Bratwurst?, Gulasch?' }],
    ['g_fisch', 'fleisch', 'Fischtheke', 'zwischen Bäckerei und Fleischtheke', [688, 357, 81, 14], { alle: 'Fisch, Forelle?, Lachs?' }],
    ['g_fifein', 'feinkost', 'Feinkostreihe, erste Hälfte', 'Schild „Fischfeinkost“, ab der Fleischtheke', [497, 444, 40, 112], { alle: 'Räucherlachs, Hering?, Matjes?' }],
    ['g_veg', 'feinkost', 'Feinkostreihe, hintere Hälfte', 'Schild „Vegetarisch/Vegan“, am Hauptgang', [497, 556, 40, 113], { alle: 'Vegetarisch, Vegan, Tofu, Tempeh, Veganer Käse, Veggie-Hack, Planted, Rügenwalder Veggie?, Falafel?' }],
    ['g_sushi', 'feinkost', 'Sushi-Insel', 'zwischen Wurst und Feinkost', [440, 455, 35, 81], { alle: 'Sushi, Sojasoße' }],
    ['g_gefl', 'gefluegel', 'Geflügelregal', 'kurzer Block gegenüber der Fleischtheke', [552, 450, 39, 55], { alle: 'Geflügel, Hähnchen, Putenfleisch?, Hähnchenbrust?, Putenbrust?, Hähnchenfleisch?' }],
    ['g_torte', 'tk', 'Tiefkühlreihe 1', 'Tiefkühl, Schilder „Torten/Kuchen“, davor „Brötchen/Teige“', [607, 467, 43, 205], { alle: 'Torte, Tiefkühltorte, Tiefkühlkuchen, Aufbackbrötchen, Tiefkühlbrötchen, Blätterteig?, Pizzateig?' }],
    ['g_eis', 'tk', 'Tiefkühlreihe 1, Stirnseite', 'zur Fleischtheke hin', [607, 454, 43, 13], { alle: 'Eis, Speiseeis, Vanilleeis, Eiscreme' }],
    ['g_pizza', 'tk', 'Tiefkühlreihe 2, Stirnseite', 'Tiefkühl, Schilder „Pizza“', [665, 454, 39, 15], { alle: 'Pizza, Tiefkühlpizza, Ristorante, Tradizionale, Ofenfrische, Flammkuchen?' }],
    ['g_tkfl', 'tk', 'Tiefkühlreihe 2', 'Tiefkühlreihe 2, Schilder „Snacks“, „Fleisch“, „Fertiggerichte“, „Meeresfrüchte“, „Fisch“', [665, 469, 39, 81], { alle: 'Nuggets, Chicken Nuggets, Fingerfood, Snacks, Frühlingsrollen?, Tiefkühlfleisch, Cordon Bleu, Burger, Gyros?, Tiefkühl-Fertiggerichte, Garnelen, Meeresfrüchte, Fischstäbchen, Schlemmerfilet, Tiefkühlfisch' }],
    ['g_tkgem', 'tk', 'Tiefkühlreihe 3', 'Tiefkühlreihe 3, Schilder „Gemüse“ und „Kräuter“', [717, 454, 43, 100], { alle: 'Tiefkühlgemüse, Spinat, Rahmspinat, Erbsen, Brokkoli, Bohnen?, Rosenkohl?, Gemüsepfanne, Tiefkühlkräuter, Kräuter' }],
    ['g_pommes', 'tk', 'Tiefkühlreihe 3, hinten', 'Tiefkühlreihe 3, Schilder „Kartoffelprodukte“', [717, 563, 43, 109], { alle: 'Pommes, Pommes frites, Kroketten, Rösti, Bratkartoffeln, Wedges, Kartoffelprodukte' }]
  ];
  const pos = {
    getraenke: [1604, 358, 173, 773], obst: [1357, 478, 214, 95], brot: [814, 357, 560, 53], fruehstueck: [1058, 438, 282, 135], suess: [1058, 581, 282, 90],
    vorrat: [771, 505, 275, 166], backen: [771, 505, 275, 166], eier: [92, 357, 212, 19], glutenfrei: [561, 576, 23, 91], drogerie: [67, 642, 222, 349], haushalt: [92, 561, 340, 12], tier: [314, 920, 303, 71],
    kaese: [57, 402, 234, 241], milch: [321, 444, 40, 224], wurst: [380, 444, 38, 224], fleisch: [309, 357, 460, 47], feinkost: [432, 405, 103, 59], gefluegel: [552, 450, 39, 55], tk: [630, 405, 157, 59]
  };
  for (const f of F) pos[f[0]] = f[4];
  const fields = F.map(([id, dept, name, info, , c]) => ({ id, dept, name, info, photo: false, stamp: 0, content: { alle: c.alle || '', oben: c.oben || '', mitte: c.mitte || '', unten: c.unten || '' } }));
  // Möbel: Kennung, Art, x, y, Breite, Höhe, Beschriftung, dazu: size, sub, side, n = Regalmeter (negativ = quer)
  const B = [
    ['b_socken', 'haus', 1319, 357, 236, 14, 'Tschibo', { side: 'unten', size: 14 }],
    ['b_toast', 'lebens', 1081, 357, 236, 14, 'Abgepacktes Brot, Toast', { side: 'unten', size: 14 }],
    ['b_gebaeck', 'lebens', 826, 426, 191, 9, 'Brot und Gebäck', { side: 'unten', size: 13 }],
    ['b_fisch', 'kuehl', 688, 357, 81, 14, 'Fischtheke', { side: 'unten', size: 15 }],
    ['b_theke', 'fleisch', 233, 357, 200, 14, 'Fleisch- und Wursttheke', { side: 'unten', size: 13 }],
    ['b_truhe1', 'fleisch', 243, 388, 40, 9], ['b_truhe2', 'fleisch', 291, 388, 40, 9], ['b_truhe3', 'fleisch', 340, 388, 40, 9], ['b_truhe4', 'fleisch', 388, 388, 40, 9],
    ['b_eier', 'lebens', 163, 357, 68, 14, 'Eier', { side: 'unten', size: 15 }],
    ['b_hmilch', 'lebens', 92, 357, 68, 14, 'H-Milch', { side: 'unten', size: 15 }],
    ['b_reibe', 'kuehl', 94, 398, 14, 71, 'Reibekäse', { size: 10 }],
    ['b_feta', 'kuehl', 94, 469, 14, 71, 'Feta, Mozz.', { size: 10 }],
    ['b_frisch', 'kuehl', 94, 540, 14, 71, 'Frischkäse', { size: 10 }],
    ['b_damen', 'drog', 94, 642, 14, 177, 'Damenhygiene', { size: 10 }],
    ['b_klo', 'drog', 94, 819, 14, 172, 'Toilettenpapier', { size: 10 }],
    ['b_aktion', 'kuehl', 115, 445, 173, 140, 'Käsetheke', { size: 15, sub: 'mit Aktionskörben' }],
    ['b_weich', 'kuehl', 120, 592, 163, 26, 'Weichkäse · Stück · Aufschnitt', { size: 10 }],
    ['b_drog', 'drog', 129, 642, 160, 349, 'Körperpflege, Drogerie', { size: 17, n: -11 }],
    ['b_baby', 'drog', 237, 939, 52, 52, 'Baby', { size: 15 }],
    ['b_milch', 'kuehl', 321, 444, 20, 224, 'Milch, Butter', { size: 13 }],
    ['b_jogh', 'kuehl', 341, 444, 20, 224, 'Joghurt, Sahne', { size: 13 }],
    ['b_wurst', 'kuehl', 380, 444, 38, 224, 'Wurst, Aufschnitt', { size: 14 }],
    ['b_sushi', 'lebens', 440, 455, 35, 81, 'Sushi-Insel', { size: 15, sub: 'Sushi, Sojasoße' }],
    ['b_aktion2', 'haus', 443, 575, 30, 72, 'Aktion', { size: 10 }],
    ['b_fifein', 'kuehl', 497, 444, 40, 112, 'Fischfeinkost', { size: 12 }],
    ['b_veg', 'kuehl', 497, 556, 40, 113, 'Vegetarisch', { size: 14 }],
    ['b_gefl', 'fleisch', 552, 450, 39, 55, 'Geflügel', { size: 14 }],
    ['b_palette', 'haus', 556, 517, 32, 17],
    ['b_gluten', 'lebens', 561, 576, 23, 91, 'Trockenregal, Glutenfrei', { size: 12 }],
    ['b_torte', 'tk', 607, 454, 43, 218, 'Torten, Eis', { size: 14 }],
    ['b_pizza', 'tk', 665, 454, 39, 96, 'Fleisch, Pizza', { size: 12 }],
    ['b_tk', 'tk', 665, 563, 39, 109, 'weitere TK', { size: 12 }],
    ['b_tkgem', 'tk', 717, 454, 43, 100, 'TK-Gemüse', { size: 13 }],
    ['b_pommes', 'tk', 717, 563, 43, 109, 'Kartoffeln', { size: 13 }],
    ['b_vorrat', 'lebens', 771, 505, 275, 166, 'Vorratsschrank', { size: 19, sub: 'Nudeln, Soßen, Konserven, Ketchup', n: 5 }],
    ['b_frueh', 'lebens', 1058, 438, 282, 135, 'Frühstück', { size: 20, sub: 'Kaffee, Tee, Müsli', n: -4 }],
    ['b_suess', 'lebens', 1058, 581, 282, 90, 'Süßwaren', { size: 20, sub: 'Schokolade, Kekse', n: -4 }],
    ['b_wein', 'trinken', 1364, 436, 198, 240, 'Wein und Spirituosen', { n: -8 }],
    ['b_wein2', 'trinken', 1573, 416, 13, 260],
    ['b_haus1', 'haus', 314, 716, 419, 112, 'Haushaltswaren', { size: 19, sub: 'Geschirr, Küche', n: 8 }],
    ['b_haus2', 'haus', 747, 716, 199, 112, 'Haushaltswaren', { size: 17, n: 4 }],
    ['b_textil', 'haus', 961, 716, 167, 112, 'Textilien', { size: 19 }],
    ['b_spiel', 'haus', 1143, 716, 197, 112, 'Spielwaren', { size: 19, n: 4 }],
    ['b_deko', 'haus', 314, 856, 176, 52, 'Deko, Kerzen', { size: 15 }],
    ['b_glas', 'haus', 503, 856, 209, 52, 'Geschirr, Gläser', { size: 15 }],
    ['b_tier', 'tier', 314, 920, 303, 71, 'Tiernahrung', { size: 19, n: 7 }],
    ['b_elektro', 'haus', 727, 856, 247, 104, 'Elektro', { size: 20, n: 5 }],
    ['b_schreib', 'haus', 988, 856, 209, 104, 'Schenken und Schreiben', { size: 17, n: 4 }],
    ['b_saison', 'haus', 1212, 856, 128, 104, 'Aktion, Saison', { size: 17 }],
    ['b_obst1', 'obst', 1364, 716, 185, 188, 'Obst und Gemüse', { size: 21, sub: 'Inseln' }],
    ['b_obst2', 'obst', 1364, 928, 185, 65, 'Obst und Gemüse', { size: 15 }],
    ['b_putz', 'drog', 110, 1006, 162, 12, 'Waschen und Putzen', { side: 'unten', size: 15 }],
    ['b_besen', 'haus', 276, 1006, 123, 12, 'Besen, Eimer', { side: 'unten', size: 14 }],
    ['b_zeitung', 'haus', 406, 1006, 178, 12, 'Zeitschriften', { side: 'unten', size: 15 }],
    ['b_kuehl', 'trinken', 588, 1006, 99, 12, 'Kühlschrank', { side: 'unten', size: 13 }],
    ['b_bezahl', 'kasse', 759, 1015, 61, 78, 'Zahlstation', { size: 13 }],
    ...[0, 1, 2, 3, 4, 5].map(i => ['b_kasse' + (i + 1), 'kasse', ...[[855,1013,38,93], [922,1013,38,93], [989,1013,38,93], [1056,1013,38,93], [1124,1013,38,93], [1191,1013,38,93]][i]]),
    ['b_empfang', 'kasse', 1284, 1039, 86, 66, 'Empfang', { size: 16 }],
    ['b_kartoffel', 'obst', 1366, 1006, 188, 14, 'Kartoffeln, Gemüse', { side: 'unten', size: 14 }],
    ['b_nuss', 'obst', 1556, 718, 30, 275, 'Nüsse', { size: 13 }],
    ['b_sirup', 'trinken', 1606, 412, 155, 14, 'Sirup, Wasser', { side: 'unten', size: 14 }],
    ['b_saft', 'trinken', 1759, 445, 12, 230, 'Saft', { side: 'links', size: 15 }],
    ['b_energy', 'trinken', 1759, 716, 12, 275, 'Limo, Energy, Mixer', { side: 'links', size: 14 }],
    ['b_wasser', 'trinken', 1634, 454, 97, 222, 'Wasser', { size: 19, sub: 'Kästen', n: -5 }],
    ['b_cola', 'trinken', 1634, 716, 97, 112, 'Cola, Limo', { size: 17, n: -3 }],
    ['b_bier', 'trinken', 1634, 844, 97, 147, 'Bier', { size: 19, n: -5 }]
  ];
  const boxes = B.map(([id, kind, x, y, w, h, name = '', o = {}]) => ({ id, kind, x, y, w, h, name, sub: '', side: 'innen', size: 18, n: 0, ...o }));
  // Abteilungen, deren Lage sich nach Möbeln richtet statt nach Regalfeldern
  const at = { obst: ['b_obst1', 'b_obst2'], backen: ['b_vorrat'], drogerie: ['b_drog', 'b_klo'], tier: ['b_tier'] };
  // alt: Lage in der Vorfassung. Steht ein Möbel noch genau so, darf die Vorlage es korrigieren.
  root.Globus = { version: 8, depts, fields, pos, boxes, at, box: [56, 340, 1722, 870], alt: {"b_elektro": [727, 856, 247, 135], "b_schreib": [988, 856, 209, 135], "b_saison": [1212, 856, 128, 135], "b_putz": [110, 1006, 162, 12], "b_besen": [276, 1006, 123, 12], "b_zeitung": [406, 1006, 178, 12], "b_kuehl": [588, 1006, 99, 12], "b_kartoffel": [1366, 1006, 188, 14]} };
  if (typeof module !== 'undefined') module.exports = root.Globus;
})(typeof window !== 'undefined' ? window : globalThis);
