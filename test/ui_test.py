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
window.Native={load:k=>mock.store[k]||'',save:(k,v)=>(mock.store[k]=v,true),account:()=>JSON.stringify(mock.acc),
setAccount:(u,t)=>{if(!u.startsWith('https://'))return 'Die Adresse muss mit https:// beginnen.';mock.acc={url:u,ready:true};return ''},clearAccount:()=>mock.acc={url:'',ready:false},
savePhoto:(i,b)=>(mock.photos[i]=b,true),deletePhoto:i=>{delete mock.photos[i]},exportFile:(n,t)=>{mock.exported=t;window.onExport(true)},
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
    click("Verbinden"); pg.fill("#url", "http://x"); click("Verbinden"); assert "https" in pg.inner_text("#toast")
    pg.fill("#url", "https://ha.example"); pg.fill("#tok", "abc"); click("Verbinden")
    pg.wait_for_selector("text=Putenfleisch"); pg.wait_for_timeout(3200)
    names = lambda: pg.locator(".row .name b").all_inner_texts()
    assert names() == ["Zahnpasta", "Sprite", "Putenfleisch"], names()
    assert "Kühlrunde" in pg.inner_text("main")
    # Regalfeld anlegen, Fundort kommt aus dem Inhalt
    click("Laufweg und Regale"); shot("2_laufweg"); pg.locator(".name", has_text="Fleisch & Fisch").click(); click("Feld hinzufügen")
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
    pg.emulate_media(color_scheme="dark"); shot("6_dunkel"); assert not errs, errs; print("Oberfläche: alles in Ordnung")
