"""Bedient die Oberfläche im Browser gegen ein simuliertes Home Assistant."""
import http.server, functools, threading, pathlib, sys, json, base64
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT / "app/src/main/assets"))
threading.Thread(target=srv.serve_forever, daemon=True).start()
MOCK = """
window.mock={store:{},acc:{url:'',ready:false},online:true,calls:[],n:3,photos:{},items:[['a','Sprite'],['b','Zahnpasta'],['c','Putenfleisch']].map(([uid,summary])=>({uid,summary,status:'needs_action'}))};
window.Native={watch:j=>{mock.watch=JSON.parse(j)},watchInbox:()=>JSON.stringify(mock.inbox||[]),planner:()=>'',setPlanner:()=>'',load:k=>mock.store[k]||'',save:(k,v)=>(mock.store[k]=v,true),account:()=>JSON.stringify(mock.acc),
setAccount:(u,t)=>{if(!u.startsWith('https://'))return 'Die Adresse muss mit https:// beginnen.';mock.acc={url:u,ready:true};return ''},clearAccount:()=>mock.acc={url:'',ready:false},
savePhoto:(i,b)=>(mock.photos[i]=b,true),deletePhoto:i=>{delete mock.photos[i]},signalsAllowed:()=>!!mock.sig,askSignals:()=>setTimeout(()=>{mock.sig=true;window.onSignalPermission(true)},10),scan:(on,fast)=>{mock.scan=[on,fast]},takePhoto:id=>setTimeout(()=>{if(mock.cam===false)return window.onPhoto(id,'abbruch');mock.photos[id]='x';window.onPhoto(id,'ok')},20),share:(m,p,t)=>{mock.shared=[JSON.parse(m),JSON.parse(p),t]},exportFile:(n,t)=>{mock.exported=t;window.onExport(true)},
request:(id,m,p,b)=>setTimeout(()=>{b=b?JSON.parse(b):{};mock.calls.push([p,b]);if(!mock.online)return onResponse(id,0,'');let r=[];
if(p==='/api/states')r=[{entity_id:'light.x'},{entity_id:'todo.google_keep_einkaufsliste',attributes:{friendly_name:'Einkaufsliste'}}];
if(p.includes('get_items'))r={service_response:{[b.entity_id]:{items:mock.items}}};
if(p.includes('update_item')){const i=mock.items.find(x=>x.uid===b.item);if(!i)return onResponse(id,400,'');i.status=b.status}
if(p.includes('add_item'))mock.items.push({uid:'n'+(++mock.n),summary:b.item,status:'needs_action'});
onResponse(id,200,JSON.stringify(r))},20)};
"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 800}, device_scale_factor=2)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "404" not in m.text else None)
    pg.add_init_script(MOCK); pg.goto(f"http://127.0.0.1:{srv.server_port}/index.html")
    shot = lambda n: OUT and pg.screenshot(path=str(OUT / f"{n}.png"))
    def until(js):
        for _ in range(100):
            if pg.evaluate(js): return
            pg.wait_for_timeout(50)
        raise AssertionError("Zeit abgelaufen: " + js)
    click = lambda t: pg.get_by_role("button", name=t, exact=True).click()
    calm = lambda: until("!document.querySelector('.state')?.textContent.includes('läuft') && JSON.parse(mock.store.state).queue.length===0")
    click("Verbinden"); pg.fill("#url", "http://x"); pg.click("#connect"); assert "https" in pg.inner_text("#toast")
    pg.fill("#url", "https://ha.example"); pg.fill("#tok", "abc"); pg.click("#connect")
    pg.wait_for_selector("text=Putenfleisch"); pg.wait_for_timeout(3200)
    names = lambda: pg.locator(".row .name b").all_inner_texts()
    assert names() == ["Zahnpasta", "Sprite", "Putenfleisch"], names()
    assert "Kühlrunde" in pg.inner_text("main")
    # Regalfeld anlegen, Fundort kommt aus dem Inhalt
    click("Laufweg und Regale"); shot("2_laufweg"); pg.locator(".name", has_text="Geflügel").click(); click("Feld hinzufügen")
    pg.fill("#cmitte", "Putenfleisch, Hähnchen")
    png = ROOT / "test/tmp.png"; png.write_bytes(pg.screenshot())
    with pg.expect_file_chooser() as fc: click("Foto wählen")
    fc.value.set_files(str(png)); pg.wait_for_selector("img.photo"); png.unlink(); assert pg.evaluate("Object.keys(mock.photos).length") == 1
    click("Speichern"); shot("3_regal"); click("Zurück"); click("Zurück")
    assert "Feld 1, mitte" in pg.inner_text("main")
    # Ohne Netz abhaken, hinzufügen; danach genau einmal übertragen
    pg.evaluate("mock.online=false"); click("Zahnpasta abhaken"); pg.fill("#newItem", "Xylofon"); click("Dazu")
    pg.wait_for_selector(".state.bad"); assert "Noch keiner Abteilung" in pg.inner_text("main"); assert pg.evaluate("mock.items[1].status") == "needs_action"
    shot("4_offline")
    pg.evaluate("mock.online=true"); click("Jetzt abgleichen"); until("mock.items.length===4"); pg.wait_for_timeout(3200); calm()
    assert pg.evaluate("mock.items[1].status") == "completed"; assert pg.evaluate("mock.items.filter(i=>i.summary==='Xylofon').length") == 1
    # Schnell hin und her: letzter Stand zählt
    for _ in range(3): pg.locator("button[aria-label^='Sprite ']").click()
    pg.wait_for_timeout(500); calm(); assert pg.evaluate("mock.items[0].status") == "completed"
    pg.locator("button[aria-label^='Sprite ']").click(); pg.wait_for_timeout(300); calm()
    # Uhr: Liste nach Regalen, Haken kommen genau einmal an, auch ohne Netz
    uhr = lambda: {a["name"]: a["fertig"] for r in pg.evaluate("mock.watch.regale") for a in r["artikel"]}
    pg.wait_for_timeout(300); assert uhr()["Sprite"] is False and uhr()["Zahnpasta"] is True, uhr()
    assert [r["kalt"] for r in pg.evaluate("mock.watch.regale")][-1] is True
    pg.evaluate("mock.online=false;mock.inbox=[{n:50,uid:'a',name:'Sprite',fertig:true},{n:51,uid:'weg',name:'Xylofon',fertig:true}];onWatch()"); pg.wait_for_timeout(300)
    assert uhr()["Sprite"] and uhr()["Xylofon"] and pg.evaluate("mock.watch.bestaetigt") == 51
    pg.evaluate("mock.online=true;onWatch()"); click("Jetzt abgleichen"); pg.wait_for_timeout(3200); calm()
    assert pg.evaluate("mock.items.filter(i=>['Sprite','Xylofon'].includes(i.summary)).every(i=>i.status==='completed')")
    pg.evaluate("mock.inbox=[{n:52,uid:'a',name:'Sprite',fertig:false},{n:53,uid:'weg',name:'Xylofon',fertig:false}];onWatch()"); pg.wait_for_timeout(500); calm()
    assert pg.evaluate("mock.items[0].status") == "needs_action" and pg.evaluate("mock.items[3].status") == "needs_action"
    # Auf dem Handy danach Geändertes überschreibt ein schon übernommener Haken nicht
    pg.locator("button[aria-label^='Sprite ']").click(); pg.evaluate("onWatch()"); pg.wait_for_timeout(300); calm(); assert pg.evaluate("mock.items[0].status") == "completed"
    pg.locator("button[aria-label^='Sprite ']").click(); pg.wait_for_timeout(300); calm()
    # Zuordnung merken
    pg.locator(".name", has_text="Xylofon").click(); pg.select_option("#sDept", "sonst"); click("Merken"); assert "Noch keiner" not in pg.inner_text("main")
    pg.locator(".name", has_text="Putenfleisch").click(); click("Unten"); pg.fill("#sNote", "neben dem Hack"); shot("5_artikel"); click("Merken")
    assert "Feld 1, unten, neben dem Hack" in pg.inner_text("main"); pg.wait_for_timeout(3800); shot("1_liste")
    assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth")
    # Sichern und laden; Fotos bleiben erhalten
    click("Einstellungen"); click("Karte sichern"); exp = pg.evaluate("mock.exported"); assert "abc" not in exp
    with pg.expect_file_chooser() as fc: click("Karte laden")
    fc.value.set_files({"name": "k.json", "mimeType": "application/json", "buffer": exp.encode()}); click("Laden")
    assert pg.evaluate("JSON.parse(mock.store.cfg).fields[0].photo") is True
    with pg.expect_file_chooser() as fc: click("Karte laden")
    fc.value.set_files({"name": "k.json", "mimeType": "application/json", "buffer": b"{}"}); until("document.querySelector('#toast').textContent.includes('keine Regalkarte')")
    assert pg.evaluate("onBack()") is True and pg.evaluate("onBack()") is False
    # Geführter Rundgang mit Signalmessung
    hear = lambda w: pg.evaluate("w=>onSignals({allowed:true,location:true,wifiOn:true,throttled:true,wifiAt:Date.now()+1,wifi:w,ble:{}})", w)
    A = {"a1:01": -45, "a1:02": -60, "a1:03": -80}; B = {"a1:01": -80, "a1:02": -60, "a1:03": -45}
    click("Laufweg und Regale"); click("Rundgang starten"); pg.check("#withSig"); shot("7_start"); click("Los geht’s"); until("JSON.parse(mock.store.walk).signals===true")
    shot("8_wahl"); click("Getränke"); assert pg.evaluate("mock.scan") == [True, True]; hear(A); assert "gemessen" in pg.inner_text("#sigState")
    click("Weiter zur nächsten Abteilung"); click("Obst & Gemüse"); click("Falsche Abteilung"); click("Geflügel"); hear(B); click("Regalfeld aufnehmen")
    pg.wait_for_selector("main img.photo"); pg.fill("#wmitte", "Rouladen"); pg.evaluate("onAppResume()"); pg.wait_for_timeout(3200)
    assert pg.input_value("#wmitte") == "Rouladen"; hear(B); shot("9_feld")
    pg.evaluate("mock.cam=false"); click("Nächstes Feld"); pg.wait_for_timeout(100); assert "Feld 3" in pg.inner_text("h1"); click("Feld verwerfen"); click("Verwerfen")
    pg.reload(); pg.wait_for_timeout(200)  # Neustart: simulierter Speicher ist leer, deshalb nur Absturzfreiheit
    pg.close(); pg = b.new_page(viewport={"width": 390, "height": 800}, device_scale_factor=2); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script(MOCK + "mock.sig=true;mock.acc={url:'https://ha',ready:true};mock.store.state=JSON.stringify({entity:'todo.google_keep_einkaufsliste',items:[],queue:[],synced:0});"); pg.goto(f"http://127.0.0.1:{srv.server_port}/index.html")
    click("Laufweg und Regale"); click("Rundgang starten"); pg.check("#withSig"); click("Los geht’s"); click("Getränke"); hear(A); click("Weiter zur nächsten Abteilung")
    click("Geflügel"); hear(B); click("Regalfeld aufnehmen"); pg.wait_for_selector("main img.photo"); pg.wait_for_timeout(20); hear(B); pg.fill("#wmitte", "Putenfleisch"); click("Abteilung fertig")
    pg.evaluate("onBack()"); click("Rundgang fortsetzen"); click("Schritt zurück"); click("Weiter zur nächsten Abteilung"); click("Rundgang beenden"); shot("10_fertig")
    click("Karte und Fotos teilen"); m, ph, _ = pg.evaluate("mock.shared"); assert [d["id"] for d in m["depts"][:2]] == ["getraenke", "gefluegel"]; assert len(ph) == 1 and ph[0]["name"].startswith("Geflügel_Feld-1_f"), ph; assert len(m["signals"]) == 3
    click("Zur Einkaufsliste"); assert pg.evaluate("mock.scan") == [True, False]; pg.wait_for_timeout(3500); hear(A); pg.wait_for_selector(".here")
    assert "Getränke" in pg.locator("h2", has=pg.locator(".here")).inner_text(); assert "Feld 1, mitte" in pg.inner_text("main"); pg.wait_for_timeout(4000); shot("11_position")
    click("Übernehmen"); pg.locator("#sheet").get_by_role("button", name="Übernehmen", exact=True).click(); assert pg.locator(".note").count() == 0
    pg.wait_for_timeout(4000); shot("12_liste"); pg.locator(".name", has_text="Putenfleisch").click(); shot("13_artikel"); click("Abbrechen"); click("Marktplan"); pg.wait_for_timeout(200); shot("14_plan"); click("Ganz zeigen"); pg.wait_for_timeout(200); shot("15_ganz"); pg.evaluate("onBack()")
    click("Einstellungen"); pg.fill("#extra", "Mia"); pg.locator("#extra").blur(); pg.locator("#extra").scroll_into_view_if_needed(); shot("16_zusatz"); pg.evaluate("onBack()")
    pg.fill("#newItem", "Brot Mia"); click("Dazu"); assert "Glutenfrei-Regal" in pg.inner_text("main")
    # Favoriten: merken, vorbereiten, mit einem Klick eintragen
    pg.locator(".name", has_text="Sprite").click(); click("Als Favorit merken"); pg.get_by_role("button", name="Favorit", exact=True).wait_for(); click("Abbrechen")
    click("Einkauf vorbereiten"); click("Zahnpasta zu den Favoriten")
    for x in ("2 x Milch", "Eier", "Butter"): pg.fill("#newFav", x); click("Merken")
    click("Butter diesmal weglassen"); assert "2 Artikel" in pg.inner_text("#addFavs"); shot("17_vorbereiten"); pg.click("#addFavs"); until("mock.items.filter(i=>['2 x Milch','Eier'].includes(i.summary)).length===2"); pg.wait_for_timeout(300); calm()
    assert pg.evaluate("mock.items.filter(i=>i.summary==='Butter').length") == 0 and pg.evaluate("mock.items.filter(i=>i.summary==='Sprite').length") == 1
    click("Eier abhaken"); pg.wait_for_timeout(300); calm(); click("Einkauf vorbereiten"); click("Butter diesmal weglassen"); pg.click("#addFavs"); pg.wait_for_timeout(400); calm()
    assert pg.evaluate("mock.items.filter(i=>i.summary==='Eier').map(i=>i.status).join()") == "needs_action"; shot("18_liste")
    click("Einkauf vorbereiten"); click("Butter aus den Favoriten nehmen"); assert pg.locator("#addFavs").is_disabled(); pg.evaluate("onBack()")
    for _ in range(3): hear({"zz:01": -50, "zz:02": -50, "zz:03": -50})
    assert pg.locator(".here").count() == 0
    pg.emulate_media(color_scheme="dark"); shot("6_dunkel"); assert not errs, errs; print("Oberfläche: alles in Ordnung")
