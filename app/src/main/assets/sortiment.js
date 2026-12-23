/* Sortiment: wo ein Artikel im Globus Tönisvorst steht. Regal, Meter und Boden nach der Produktsuche des Marktes, Stand 23.12.2026.
   Meter zählen von links nach rechts, wenn man vor dem Regal steht. Boden 1 ist oben. */
(function (root) {
  'use strict';
  const M = typeof module !== 'undefined' && module.exports;
  /* Wörter = Regal/Meter/Boden. Mehrere Regale mit Komma sind nicht nötig: es zählt das, wo das meiste steht.
     "!" = nur, wenn der Artikel genau so heißt. "?" = vermutlich. "-" = Frischware ohne Regalnummer, hier entscheidet weiter die Abteilung. */
  const ARTIKEL = `
paprika|möhren|karotten|zucchini|tomaten|gurke|zwiebeln|kartoffeln|äpfel|apfel|bananen|banane|salat|hackfleisch|gehacktes|hack|schnitzel|braten|steak|gulasch|baguette|brötchen|brot|bier|fisch|lachsfilet|obst|gemüse|kuchen|soße|wurst|käse|pudding|dip=-
milch|vollmilch|frischmilch|fettarme milch=271/1-4
h-milch|haltbare milch=300/1-5
hafermilch|haferdrink|sojamilch|mandelmilch|sojadrink=300/7
kakaodrink|bananendrink=300/4
eier=301/5-10
butter|markenbutter|margarine=271/9-11
kräuterbutter=271/9/1
trinkjoghurt|joghurtdrink=271/7
ayran=271/7-8
skyr=270/3
frischkäse|philadelphia=302/1-3
harzer|handkäse=303/10
buttermilch=271/5-8?
laktosefrei milch|laktosefrei sahne|laktosefrei quark|laktosefrei schmand|laktosefrei joghurt|laktosefrei creme fraiche|laktosefrei frischkäse=270/1-3
sahne|schlagsahne|kochsahne=270/4-6
schmand|saure sahne=270/4-5
creme fraiche|crème fraîche=270/4/3
quark|speisequark|magerquark=270/9
naturjoghurt|griechischer joghurt=270/10
joghurt|fruchtjoghurt=269/11
protein pudding|high protein=269/5-6
schokopudding|vanillepudding|milchreis|grießpudding=269/5-6
streukäse|reibekäse|geriebener käse|pizzakäse|gratinkäse=302/9-10
parmesan|grana padano=302/11
feta|schafskäse|hirtenkäse=302/6-7
mozzarella=302/7-8
grillkäse|ofenkäse|halloumi|backcamembert=302/12
gouda|scheibenkäse|käsescheiben|edamer|butterkäse|emmentaler|käseaufschnitt=303/3-4
camembert|brie|weichkäse=303/8-9
bacon|speck|schinkenwürfel|frühstücksspeck=268/9-10
kochschinken|schinken=268/8-11
rohschinken|serrano|prosciutto=268/8-11
putenbrustaufschnitt|hähnchenbrustaufschnitt|geflügelaufschnitt=268/6-7
fleischwurst|lyoner|mortadella=268/3-6
leberwurst|teewurst|streichwurst|mettwurst=268/3-5
wiener|wiener würstchen=268/2/5
salami=267/2
hähnchen|hähnchenbrust|hähnchenbrustfilet|hähnchenfilet=260/2
putenfleisch|putenbrust|putenschnitzel|putenfilet|putenhackfleisch=260/1?
tofu|räuchertofu=264/2/3
vegan wurst|vegan aufschnitt|vegan würstchen|vegan bratwurst|vegetarisch wurst=264/3-4
vegan käse=264/1
antipasti=264/5
kartoffelsalat|nudelsalat|fleischsalat|krautsalat|eiersalat|feinkostsalat=264/7-8
räucherlachs|lachs=264/13
gnocchi=265/5-6
maultaschen=265/8/1
tortellini|frische nudeln|frische pasta|schupfnudeln|spätzle=265/6-9
glutenfrei maultaschen=265/9/1
glutenfrei brot|glutenfrei toast|glutenfrei toastbrot|glutenfrei brötchen=263/3-5
glutenfrei kekse|glutenfrei cracker=263/2
dinos|dino|biosaurus|glutenfrei dinos|glutenfrei biosaurus=263/3/4
glutenfrei knäckebrot=263/1/6
glutenfrei haferflocken=263/3/6
glutenfrei paniermehl=263/3/5
glutenfrei kuchen|glutenfrei marmorkuchen=263/5/1
glutenfrei cornflakes=230/4/3
glutenfrei nudeln|glutenfrei spaghetti|glutenfrei pasta|glutenfrei lasagne|glutenfrei penne|glutenfrei fusilli|glutenfrei tagliatelle=240/5/1
pizza|tiefkühlpizza|tk pizza|ristorante=256/1-6
pommes|pommes frites|kroketten|rösti|wedges=251/2-8
klöße|tk klöße|tk knödel=251/4/1
rahmspinat|spinat|tk spinat=250/1
tk gemüse|tk bohnen|tk erbsen|tk möhren|tk brokkoli|tiefkühlgemüse=250/1-6
fischstäbchen|backfisch=253/1-2
tk lachs|tk fisch|seelachsfilet|wildlachsfilet=253/5-9
garnelen|tk garnelen|shrimps=255/1-3?
tk lasagne=255/3/5
chicken nuggets|nuggets=258/2-5
frühlingsrollen=258/1/4
tk kräuter|tk petersilie=252/6/2
proteinriegel|eiweißriegel=226/1-5
pumpernickel=232/4
instantnudeln|yum yum|cup noodles=242/2-5
tk schnitzel=254/1
tk beeren|tk erdbeeren|tk himbeeren|tk obst|beerenmischung=259/17-19
eis!|vanilleeis|eiscreme|speiseeis=259/15-18
tk torte|sachertorte|tiefkühltorte=258/16-19
tk brötchen|tk croissants=259/21
aufbackbrötchen=258/8?
toast|toastbrot|toastbrötchen|buttertoast=133/8-9
wraps|tortilla wraps|weizentortillas=133/3/1
brioche|hefezopf|butterzopf=133/1
aufbackbaguette|baguettebrötchen=133/7/5
kaffee=221/1-3
kaffeebohnen|espressobohnen|ganze bohnen=221/1-3
kaffeepads|pads|senseo=220/1-3
kaffeekapseln|kapseln|tassimo=220/4-7
kakaopulver|kakao|trinkschokolade|kaba|nesquik=222/4-5
sprühsahne|sahne haltbar=222/1/1
backkakao=237/6/1
tee|früchtetee|kräutertee|schwarztee|schwarzer tee|grüner tee|pfefferminztee|kamillentee=223/2-6
honig=224/4-5
nutella|nussnougatcreme|schokoaufstrich|schokocreme=224/1-2
marmelade|konfitüre|erdbeermarmelade|gelee=225/1-6
haferflocken|porridge=228/3-4
reiswaffeln|maiswaffeln|dinkelwaffeln=228/5/4
knäckebrot=229/3-5
zwieback=229/2-3
kellogs|kelloggs|cornflakes|smacks|cerealien|frosties|froot loops|crunchy nut|tresor=230/1-4
müsli|knuspermüsli|granola=235/1-6
marmorkuchen|rührkuchen|fertigkuchen|zitronenkuchen=231/3-4
schokolade|tafelschokolade|schoko!|milchschokolade|ritter sport|milka=207/2-5
schokoriegel|riegel|snickers|mars|twix|kitkat=209/4/3
kaugummi|kaugummis=210/1/7
bonbons|hustenbonbons|traubenzucker=211/1
weingummi|fruchtgummi|gummibärchen|haribo|katjes|maoam=213/1-5
lakritz=212/2-4
pralinen|merci|toffifee=215/2-6
kekse|butterkekse|plätzchen=205/5
salzstangen|sticks|saltletts=200/9
brezeln|salzbrezeln=200/6
cracker|tuc=200/5-6
erdnüsse|cashews|pistazien|cashewkerne=200/2-3
chips|kartoffelchips|paprikachips|pringles=201/3/5
tortillachips|linsenchips|nachos=202/4-5
popcorn=203/1
flips|erdnussflips=203/5
walnüsse|nüsse|haselnüsse|mandelkerne=104/8/7
rosinen|trockenobst|bananenchips|datteln=104/3-6
mehl|weizenmehl|dinkelmehl=214/3-5
soßenbinder|speisestärke|mondamin=214/1/4
zucker|puderzucker|süßstoff=234/3-4
backpulver|natron=237/6-7
vanillezucker|vanillinzucker=237/6-7
trockenhefe=237/6-7
hefe|frischhefe|hefewürfel=271/1/1
kuvertüre|streusel|backdeko=237/3-5
gemahlene mandeln|mandeln gemahlen|gehackte mandeln|mandeln|gemahlene haselnüsse=237/1-5
puddingpulver=236/1-3
backmischung|kuchenmischung=236/5
kartoffelpüree=238/1/1
knödel|semmelknödel|kartoffelknödel|knödelpulver=238/1-2
reis|basmatireis|risottoreis=238/4-7
sushireis=249/9/5
paniermehl|semmelbrösel|panko=238/9-10
spaghetti nudeln|spaghetti=239/8
nudeln|penne|fusilli|spirelli|makkaroni|tagliatelle|lasagneplatten=239/1-8
tomatensoße|nudelsoße|pastasauce|tomatensauce|nudelsauce|bolognesesoße=240/8-10
pesto=240/8-9
barilla|barilla nudeln|barilla pasta|barilla spaghetti|barilla penne|barilla fusilli=240/5-7
barilla pesto|barilla sauce|barilla soße|barilla pastasoße=240/8
gemüsebrühe|brühe|hühnerbrühe|rinderbrühe|brühwürfel=241/1-2
bratensoße|bratensauce|bratenfond=241/4-5
fixprodukt|maggi fix|knorr fix=241/7-8
tütensuppe=241/5/1
tomatensuppe|suppe|dosensuppe|eintopf|linseneintopf|erbseneintopf|erbsensuppe=243/5-6
ravioli|dosenravioli=243/4
apfelmus|apfelmark=244/1/3
ananas dose|dosenananas|pfirsiche dose|obstkonserven=244/5/2
passata|passierte tomaten|gehackte tomaten|dosentomaten=244/6-8
tomatenmark=244/7-8
gewürzgurken|essiggurken|saure gurken|cornichons=245/1-4
senfgurken=245/5/1
sauerkraut=245/7
rotkohl|rotkraut=245/8-9
champignons dose|dosenchampignons=245/10
maiskolben=245/5/5
kidneybohnen|kidney bohnen=246/4
bohnen|grüne bohnen|brechbohnen=246/1-2?
mais|dosenmais|goldmais=246/5
linsen=246/1-2
würstchen glas|bockwurst|geflügelwürstchen=247/2-3
thunfisch=247/5-7
fischkonserven|heringsfilet|sardinen=247/5-7
senf|meerrettich=248/1-2
mayonnaise|mayo|remoulade|miracel whip=248/2-9
ketchup|tomatenketchup|currysauce|grillsoße=248/8-10
tacos|taco shells|taco=249/1
kokosmilch=249/6-8
sojasoße|sojasauce=249/8-10
reisessig=249/7/1
asianudeln|mienudeln|reisnudeln|glasnudeln=249/8-10?
salatdressing|dressing=102/5
essig|essigessenz|balsamico=102/2
olivenöl=103/3-5
sonnenblumenöl|rapsöl|öl|speiseöl|bratöl=103/2-3
salz|speisesalz=107/3/1
pfeffer|pfefferkörner=108/1
paprikapulver=105/1/2
gewürze|gewürzmischung|curry|oregano|zimt|muskat=106/4-6
zitronensaft=612/7
salatmix|eisbergsalat mix|fertigsalat|feldsalat beutel=101/5-6
smoothie=101/2
wasser|mineralwasser|sprudel=610/10/1
sprite|cola|coca-cola|fanta|limo|limonade|spezi|zitronenlimonade=609/7-20
apfelsaft=612/8
orangensaft=612/12-16
kirschsaft|sauerkirschsaft=612/15/2
bananensaft|bananennektar=612/16/2
saft|traubensaft|multivitaminsaft|fruchtsaft|nektar=612/2-16
eistee=608/8-18
energy drink|energydrink|red bull|monster=608/1-5
sirup|sodastream sirup=611/10-11
rasierer|rasierklingen|rasierschaum=306/2-5
zahnpasta|zahncreme|colgate=307/1-2
gesunde frische=307/2/4
zahnbürste|zahnbürsten=307/6-7
seife|flüssigseife|handseife=308/2-4
deo|deodorant|deospray=309/4-6
handcreme|bodylotion=310/6
sonnencreme|sonnenmilch=310/4?
duschgel|duschbad=311/2-5
gesichtscreme|gesichtspflege=314/4-5
shampoo=316/1
spülung|haarkur=317/6
haarspray|haargel|haarlack=316/3-6
taschentücher|tempo|kosmetiktücher=320/3-6
küchenrolle|küchentücher|zewa=321/1-5
toilettenpapier|klopapier=312/10-18
feuchtes toilettenpapier|feuchttücher toilette=312/18
weichspüler=312/4-6
waschmittel|persil|ariel|colorwaschmittel=322/1-7
gardinenwaschmittel|feinwaschmittel=323/2-6
spülmittel|geschirrspülmittel|pril=325/1-3
spülmaschinentabs|spültabs|geschirrspültabs|klarspüler=325/4-6
allzweckreiniger|badreiniger|putzmittel|reiniger=326/1-3
glasreiniger=326/3-4
wc-reiniger|toilettenreiniger=327/2-4
tampons=305/7
binden|slipeinlagen=305/5-6
pflaster=304/4
windeln=500/1-5
babyfeuchttücher|feuchttücher=500/7-8
babybrei|babynahrung|gläschen=502/1
schwämme|topfschwämme|spülschwämme=500/11/5
müllbeutel|müllsäcke=413/1
gefrierbeutel|frischhaltefolie|alufolie|backpapier=413/4?
pfeffermühle|salzmühle=412/3
pfanne|bratpfanne=405/4
teelichter|kerzen=406/4
servietten=404/3
glühbirne|glühbirnen|led lampe=522/4
taschenlampe=522/5
katzenfutter=510/5
katzentrockenfutter|katzenfutter trocken=500/12-13
katzensnack|katzenleckerli=512/2-4
hundenassfutter|hundefutter nass=519/1-6
katzenstreu=513/1-4
meerschweinchenfutter|meerifutter|meerschweinfutter|nagerfutter|kaninchenfutter|hamsterfutter=514/3-4
heu|einstreu=515/1/2
vogelfutter|meisenknödel=516/1-2
hundesnack|hundesnacks|kaustangen|kaustange|hundestangen|stängchen hund|hundeleckerli=517/3-4
hundefutter=521/6-13`;

  /* Regalnummer: [Regalfelder mit letztem Meter, Lage im Plan, Richtung, Anzahl Meter].
     Richtung: r = Meter 1 oben, l = Meter 1 unten, > = Meter 1 links, < = Meter 1 rechts. */
  const REGALE = {
    101: 'g_salat', 102: 'g_oel', 103: 'g_oel', 104: 'g_nuss', 105: 'g_gewuerz', 106: 'g_gewuerz', 107: 'g_gewuerz', 108: 'g_gewuerz', 133: 'g_toast',
    200: ['g_salz', [1195, 554, 138, 12], '>', 9], 201: ['g_chips', [1276, 585, 11, 88], 'l', 5], 202: ['g_chips', [1266, 585, 10, 88], 'r', 5], 203: ['g_popcorn', [1234, 585, 11, 88], 'l', 5],
    205: ['g_keks', [1197, 585, 11, 88], 'l', 5], 206: ['g_keks', [1187, 585, 10, 88], 'r', 5], 207: ['g_suess', [1161, 585, 11, 88], 'l', 5], 209: ['g_riegel', [1124, 585, 11, 88], 'l', 5], 210: ['g_riegel', [1114, 585, 10, 88], 'r', 5],
    211: ['g_bonbon', [1087, 585, 11, 88], 'l', 5], 212: ['g_gummi', [1077, 585, 10, 88], 'r', 5], 213: ['g_gummi', [1051, 585, 11, 88], 'l', 5], 214: ['g_mehl', [1041, 585, 10, 88], 'r', 5], 215: ['g_pralinen', [1082, 554, 91, 12], '>', 6],
    220: ['g_bohnen', [1195, 543, 138, 11], '<', 9], 221: ['g_kaffee', [1277, 437, 11, 88], 'l', 6], 222: ['g_kakao', [1267, 437, 10, 88], 'r', 6], 223: ['g_tee', [1239, 437, 11, 88], 'l', 6], 224: ['g_honig', [1229, 437, 10, 88], 'r', 6],
    225: ['g_konfi', [1202, 437, 11, 87], 'l', 6], 228: ['g_flocken', [1155, 436, 10, 88], 'r', 6], 229: ['g_knaecke', [1128, 451, 11, 72], 'l', 5], 230: ['g_frueh', [1118, 451, 10, 72], 'r', 5], 231: ['g_back', [1087, 451, 11, 72], 'l', 5],
    234: ['g_zucker', [1040, 476, 10, 88], 'r', 5], 235: ['g_muesli', [1082, 543, 91, 11], '<', 6], 236: ['g_backm', [1012, 551, 11, 116], 'l', 7], 237: ['g_zutat', [1002, 551, 10, 116], 'r', 7],
    238: ['g_reis', [975, 513, 11, 154], 'l', 10], 239: ['g_vorrat', [965, 513, 10, 154], 'r', 10], 240: ['g_vorrat:6 g_nsauce', [935, 513, 11, 153], 'l', 10], 241: ['g_fond', [925, 513, 10, 153], 'r', 10],
    242: ['g_suppen', [897, 550, 11, 116], 'l', 7], 243: ['g_fertig', [887, 550, 10, 116], 'r', 7], 244: ['g_obstk:5 g_tomate', [860, 505, 11, 161], 'l', 10], 245: ['g_gurken', [850, 505, 10, 161], 'r', 10],
    246: ['g_dosen', [824, 550, 11, 116], 'l', 7], 247: ['g_fischk', [814, 550, 10, 116], 'r', 7], 248: ['g_senf', [787, 505, 11, 161], 'l', 10], 249: ['g_asien', [777, 505, 10, 161], 'r', 10],
    226: ['g_protein', [1192, 437, 10, 87], 'r', 6], 227: ['g_aufstrich', [1165, 436, 11, 88], 'l', 6], 232: ['g_dauerbrot', [1077, 451, 10, 72], 'r', 5], 250: 'g_tkgem', 251: 'g_pommes', 252: 'g_tkgem', 253: 'g_tkfisch', 254: 'g_tkfl', 255: 'g_tkfl', 256: 'g_pizza', 257: 'g_pizza', 258: ['g_torte', [628, 467, 22, 205], 'l', 22], 259: ['g_torte', [607, 467, 21, 205], 'r', 22],
    260: 'g_gefl', 261: 'g_gefl', 263: ['g_gluten', [561, 576, 12, 91], 'r', 5], 264: ['g_veg:6 g_fifein', [517, 444, 20, 225], 'l', 13], 265: ['g_frnud', [497, 444, 20, 225], 'r', 13],
    267: 'g_salami', 268: ['g_wurst', [399, 444, 19, 224], 'l', 13], 269: ['g_dessert', [380, 444, 19, 224], 'r', 13], 270: ['g_jogh', [341, 444, 20, 224], 'l', 13], 271: ['g_milch:4 g_drink:8 g_butter', [321, 444, 20, 224], 'r', 13],
    300: ['g_hmilch', [100, 357, 104, 14], '>', 7], 301: ['g_eier', [204, 357, 102, 14], '>', 10], 302: ['g_frisch:5 g_feta:8 g_reibe', [94, 398, 14, 213], 'l', 13], 303: ['g_kauf:4 g_stueck:7 g_weich', [120, 592, 163, 13], '<', 10],
    304: 'g_pflaster', 305: ['g_damen', [94, 642, 14, 153], 'l', 9], 306: ['g_rasur', [131, 645, 114, 10], '<', 7], 307: ['g_zahn', [131, 655, 114, 11], '>', 7], 308: ['g_seife', [131, 680, 114, 10], '<', 7], 309: ['g_deo', [131, 690, 114, 11], '>', 7],
    310: ['g_hand', [131, 716, 114, 10], '<', 7], 311: ['g_dusch', [131, 726, 114, 11], '>', 7], 312: 'g_weich2:9 g_klo', 319: 'g_schmink', 314: ['g_gesicht', [131, 764, 97, 11], '>', 7], 316: ['g_haar', [131, 802, 103, 11], '>', 7], 317: ['g_haar', [131, 829, 112, 10], '<', 7],
    320: ['g_taschen', [131, 875, 112, 11], '>', 7], 321: ['g_kuechenr', [131, 901, 112, 10], '<', 7], 322: ['g_wasch', [131, 911, 112, 11], '>', 7], 323: ['g_wasch', [131, 936, 97, 10], '<', 7], 325: ['g_spuel', [131, 974, 97, 10], '<', 7], 326: ['g_putz', [131, 984, 97, 11], '>', 7], 327: 'g_wc',
    404: 'g_deko', 405: 'g_kueche', 406: 'g_deko', 412: 'g_kueche', 413: 'g_kueche', 500: ['g_baby:10 g_kueche:11 g_katze', [325, 843, 205, 9], '>', 13], 502: 'g_baby', 510: ['g_katze', [447, 873, 8, 103], 'l', 5], 512: ['g_katze', [484, 873, 8, 74], 'l', 6], 513: ['g_streu', [512, 873, 8, 78], 'r', 5], 514: ['g_nager', [520, 873, 9, 78], 'l', 5], 515: ['g_nager', [554, 873, 8, 78], 'r', 5], 516: ['g_tier', [562, 873, 8, 78], 'l', 5], 517: ['g_hsnack', [586, 873, 10, 103], 'r', 5], 518: ['g_hsnack', [596, 873, 11, 103], 'l', 5], 519: ['g_hund', [623, 873, 8, 103], 'r', 6], 521: ['g_hund', [550, 845, 191, 9], '>', 13], 522: 'g_licht',
    608: 'g_energy', 609: 'g_cola', 610: 'g_wasser', 611: 'g_sirup', 612: 'g_saft'
  };
  const FOLD = s => s.toLowerCase().replace(/[-–/]/g, ' ').replace(/è|é|ê/g, 'e').replace(/î/g, 'i').replace(/ß/g, 'ss').replace(/sauce/g, 'sosse').replace(/\s+/g, ' ').trim();
  const stem = s => s.replace(/(en|n|e|s|er)$/, '');
  const TERMS = [];
  for (const line of ARTIKEL.trim().split('\n')) {
    const [w, z] = line.split('='), guess = z.endsWith('?'), [regal, meter = '', boden = ''] = z.replace('?', '').split('/');
    const at = z === '-' ? null : { regal: +regal, von: +meter.split('-')[0] || 0, bis: +(meter.split('-')[1] || meter) || 0, boden: +boden || 0, guess };
    for (const t of w.split('|')) { const v = FOLD(t.replace('!', '')); TERMS.push({ v, n: t.replace('!', ''), w: v.split(' '), only: t.endsWith('!'), at }); }
  }
  /** Tippfehler: Vertauschte, fehlende oder falsche Buchstaben. */
  function near(a, b) {
    const max = b.length >= 9 ? 2 : b.length >= 6 ? 1 : 0;
    if (!max || a[0] !== b[0] || Math.abs(a.length - b.length) > max) return false;
    let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[b.length] <= max;
  }
  const QUAL = [['glutenfrei', /^glutenfrei/], ['laktosefrei', /^laktosefrei/], ['vegan', /^(vegan|vegetarisch)/], ['tk', /^(tk|tiefkühl|tiefgekühlt|gefroren)/]];
  const cache = new Map();
  /** Bester Eintrag für einen schon vereinheitlichten Namen, sonst null. */
  function suche(name) {
    if (cache.has(name)) return cache.get(name);
    const full = FOLD(name), t = full.replace(/ (in|mit|ohne|für|zum|von|am) .*$/, '').split(' ').map(x => (QUAL.find(q => q[1].test(x) && x.length <= q[0].length + 9 && !/^tiefkühl./.test(x)) || [x])[0]);
    const quals = t.filter(x => QUAL.some(q => q[0] === x));
    let best = null;
    for (const e of TERMS) {
      if (quals.some(q => !e.w.includes(q)) || (e.only && t.join(' ') !== e.v)) continue;
      let score = 0, last = -1;
      for (const w of e.w) {
        let hit = 0, at = -1;
        t.forEach((x, i) => {
          const s = x === w ? 4 : x.length > 3 && w.length > 3 && stem(x) === stem(w) ? 3 : w.length >= 4 && e.w.length === 1 && x.length > w.length && (x.endsWith(w) || x.endsWith(stem(w)) && w.length > 5) ? 1 : near(x, w) ? 2 : 0;
          if (s && s >= hit) { hit = s; at = i; }
        });
        if (!hit) { score = 0; break; }
        score += hit * 10 + w.length * 12; last = Math.max(last, at);
      }
      // Im Deutschen entscheidet das letzte Wort: Tomaten Suppe ist Suppe.
      if (score && last === t.length - 1) score += 60;
      if (score && (!best || score > best.score)) best = { score, at: e.at };
    }
    const r = best ? { at: best.at } : null;
    if (cache.size > 2000) cache.clear();
    cache.set(name, r); return r;
  }
  /** Regalfeld und genaue Stelle im Plan zu einer Fundstelle. */
  function stelle(a) {
    const r = REGALE[a.regal], [f, box, dir, n] = Array.isArray(r) ? r : [r];
    if (!f) return null;
    const field = f.split(' ').map(x => x.split(':')).find(x => !x[1] || a.bis <= +x[1] || a.von <= +x[1])[0];
    if (!box || !a.von) return { field, at: box || null };
    const lo = Math.min(a.von, n) - 1, hi = Math.min(a.bis, n), [x, y, w, h] = box, v = dir === 'l' || dir === 'r', len = v ? h : w;
    const s = (dir === 'l' || dir === '<' ? n - hi : lo) * len / n, l = Math.max(8, (hi - lo) * len / n);
    return { field, at: (v ? [x, y + s, w, l] : [x + s, y, l, h]).map(Math.round) };
  }
  const text = a => `Regal ${a.regal}` + (a.von ? `, Meter ${a.von}${a.bis > a.von ? '–' + a.bis : ''}` : '') + (a.boden ? `, ${a.boden}. Boden von oben` : '');
  root.Sortiment = { suche, stelle, text, REGALE, TERMS };
  if (M) module.exports = root.Sortiment;
})(typeof window !== 'undefined' ? window : globalThis);
