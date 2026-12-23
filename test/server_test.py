"""Startet Web-App und nachgestelltes Home Assistant, bedient Weboberfläche und Handy-Oberfläche gemeinsam."""
import urllib.parse, http.server, json, os, pathlib, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error, functools
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent; OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
E = "todo.google_keep_einkaufsliste"; items = [{"uid": "a", "summary": "Sprite", "status": "needs_action"}, {"uid": "b", "summary": "Putenfleisch", "status": "needs_action"}]; seen = []; n = [0]
class HA(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, c, d): b = json.dumps(d).encode(); self.send_response(c); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do(self):
        b = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}"); seen.append((self.path, b))
        if self.headers.get("Authorization") != "Bearer geheim": return self.out(401, {})
        p = self.path.split("?")[0]
        if p == "/api/states": return self.out(200, [{"entity_id": "light.x"}, {"entity_id": E, "attributes": {"friendly_name": "Einkaufsliste"}}])
        if p.endswith("get_items"): return self.out(200, {"service_response": {E: {"items": items}}})
        if p.endswith("add_item"): n[0] += 1; items.append({"uid": f"n{n[0]}", "summary": b["item"], "status": "needs_action"})
        if p.endswith("update_item"):
            i = next(x for x in items if x["uid"] == b["item"]); i["status"] = b.get("status", i["status"]); i["summary"] = b.get("rename", i["summary"])
        if p.endswith("remove_item"): items[:] = [x for x in items if x["uid"] not in b["item"]]
        if p.endswith("request_sync"): return self.out(400, {})
        self.out(200, [])
    do_GET = do_POST = do
ha = http.server.ThreadingHTTPServer(("127.0.0.1", 0), HA); threading.Thread(target=ha.serve_forever, daemon=True).start()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
app = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT / "app/src/main/assets")); threading.Thread(target=app.serve_forever, daemon=True).start()
data = tempfile.mkdtemp(); appdir = tempfile.mkdtemp(); PORT = 18098; BASE = f"http://127.0.0.1:{PORT}"
def boot():
    p = subprocess.Popen(["node", str(ROOT / "server/server.js")], env={**os.environ, "APP_DIR": appdir, "DATA_DIR": data, "PORT": str(PORT), "KATALOG_URL": f"http://127.0.0.1:{markt.server_port}/s?query=", "KATALOG_PAUSE": "50"})
    for _ in range(50):
        try: urllib.request.urlopen(BASE + "/api/hello"); return p
        except OSError: time.sleep(.1)
    raise SystemExit("Server startet nicht")
def req(path, body=None, method=None, **hd):
    r = urllib.request.Request(BASE + path, data=body, method=method, headers=hd)
    try:
        with urllib.request.urlopen(r) as x: return x.status, x.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
kat = []
class Markt(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)["query"][0]; kat.append(q)
        box = lambda m, t, r, g: f'<div class="card product-box box-standard" data-x="{{}}"><div class="text-truncate product-manufacturer" title="{m}">{m}</div><a href="#" title="x" class="product-image-link product-name">\n {t} </a><p class="delivery-information shelf-information"><span class="icon"><svg></svg></span><span>\n{r}\n</span></p><div class="price-unit-content" style="x"> {g} (1 &euro; / 1 kg) </div></div>'
        b = (box("Nudelino", "Spaghettoni, Pasta", "Regal: 240 Meter: 5 Boden: 6", "0,5 kg") + box("Nudelino", "So&szlig;e &amp; Kr&auml;uter", "Regal: 999 Meter: 1 Boden: 1", "0,4 kg") + box("", "Nudelino Mix <b>neu</b>", "", "1 kg") if q.startswith("nudelino") else "".join(box("Marke", f"Sorte {x}", "Regal: 240 Meter: 5 Boden: 6", "1 kg") for x in "abcdefghijklmnopqrstuvwxyz") if q == "marke" else "").encode()
        self.send_response(429 if q == "gesperrt" else 200); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
markt = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Markt); threading.Thread(target=markt.serve_forever, daemon=True).start()
srv = boot()
try:
    X = {"X-Einkauf": "1"}
    # App-Updates: Version aus der APK, Download, Prüfsumme, Fremdes wird ignoriert
    import glob, hashlib, shutil
    for f in sorted(glob.glob("/home/claude/apk/Einkaufen*-1.6.22.apk")) or []: shutil.copy(f, appdir)
    pathlib.Path(appdir, "kaputt.apk").write_bytes(b"x" * 100); pathlib.Path(appdir, "notiz.txt").write_text("x")
    L0 = json.loads(req("/api/apps")[1])
    if L0:
        assert sorted((a["watch"], a["versionCode"]) for a in L0) == [(False, 22), (True, 22)], L0
        a = next(x for x in L0 if x["watch"]); s0, b0 = req("/api/apps/" + urllib.parse.quote(a["file"]))
        assert s0 == 200 and len(b0) == a["size"] and hashlib.sha256(b0).hexdigest() == a["sha256"]
    assert req("/api/apps/kaputt.apk")[0] == 404 and req("/api/apps/..%2Fplanung.json")[0] == 404
    assert req("/api/hello", Host="boese.example")[0] == 403 and req("/api/sync", b"{}", "POST")[0] == 403 and req("/../server.js")[0] == 404
    assert req("/api/setup", json.dumps({"url": "http://example.com", "token": "x"}).encode(), "POST", **X)[0] == 400
    with sync_playwright() as pw:
        b = pw.chromium.launch(); errs = []
        w = b.new_page(viewport={"width": 1500, "height": 950}); w.on("pageerror", lambda e: errs.append(str(e))); w.goto(BASE)
        shot = lambda p, x: OUT and p.screenshot(path=str(OUT / f"{x}.png"))
        def until(p, js):
            for _ in range(240):
                if p.evaluate(js): return
                p.wait_for_timeout(50)
            raise AssertionError(js)
        w.fill("#sUrl", f"http://127.0.0.1:{ha.server_port}"); w.fill("#sTok", "falsch"); w.get_by_role("button", name="Speichern").click(); w.get_by_text("lehnt den Token ab").wait_for()
        w.fill("#sTok", "geheim"); w.fill("#sExtra", "Mia"); w.get_by_role("button", name="Speichern").click(); w.locator("#list .name", has_text="Putenfleisch").wait_for()
        w.fill("#names", "Brot Mia, 2 x Milch, sprite, Xylofon"); w.get_by_role("button", name="Dazu").click(); w.locator("#list .name", has_text="Glutenfrei-Regal").wait_for(); assert len(items) == 5, items
        for x in ("Milch", "Eier", "Butter"): w.fill("#newFav", x); w.get_by_role("button", name="Merken", exact=True).click(); w.locator("#favs .name", has_text=x).wait_for()
        w.get_by_label("Butter mitnehmen").click(); assert "1 auf die Liste" in w.inner_text("#putFavs"); w.click("#putFavs"); w.locator("#list .name", has_text="Eier").wait_for()
        # Anzahl: mehrere Klicks ergeben eine Änderung, bis auf eins zurück verschwindet die Zahl wieder
        mi = next(i for i in items if i["summary"] == "2 x Milch"); m0 = len([1 for p, d in seen if "rename" in d]); plus = w.get_by_label("Milch: einer mehr", exact=True); plus.click(); plus.click()
        assert w.locator("[aria-label='Anzahl Milch'] b").inner_text() == "4"; w.wait_for_timeout(1500); assert mi["summary"] == "4 x Milch" and len([1 for p, d in seen if "rename" in d]) == m0 + 1
        shot(w, "18_anzahl")
        for _ in range(3): w.get_by_label("Milch: einer weniger", exact=True).click()
        assert w.get_by_label("Milch: einer weniger", exact=True).is_disabled(); w.wait_for_timeout(1500); assert mi["summary"] == "Milch"; plus.click(); w.wait_for_timeout(1500); assert mi["summary"] == "2 x Milch"
        # Vorschläge: ab zwei Buchstaben, höchstens acht, Menge und frühere Artikel bleiben, Klick setzt auf die Liste
        k = len(items); w.click("#names"); w.keyboard.type("m"); assert w.locator("#tips").is_hidden(); w.keyboard.type("i"); assert w.locator("#tips li").count() == 8 and "Milch" in w.locator("#tips li b").first.inner_text()
        assert "schon auf der Liste" in w.locator("#tips li").first.inner_text(); shot(w, "19_vorschlag"); w.keyboard.press("Escape"); assert w.locator("#tips").is_hidden() and w.input_value("#names") == "mi"
        w.fill("#names", ""); w.keyboard.type("Honig, 3 x kräuterb"); w.keyboard.press("Tab"); assert w.input_value("#names") == "Honig, 3 x Kräuterbutter" and w.locator("#tips").is_hidden() and len(items) == k
        w.keyboard.press("Enter"); until(w, "document.querySelector('#names').value===''"); assert [i["summary"] for i in items[k:]] == ["Honig", "3 x Kräuterbutter"], items
        w.keyboard.type("mozz"); w.keyboard.press("ArrowDown"); assert w.locator("#tips li[aria-selected=true]").count() == 1; w.keyboard.press("Enter"); until(w, "document.querySelector('#names').value===''"); assert items[-1]["summary"] == "Mozzarella"
        w.keyboard.type("zahnp"); w.locator("#tips li").first.click(); until(w, "document.querySelector('#names').value===''"); assert items[-1]["summary"].startswith("Zahnp"), items
        w.keyboard.type("xy"); w.click("h1"); assert w.locator("#tips").is_hidden(); w.fill("#names", "")
        # Produkte aus der Suche des Marktes: Platz wird gemerkt, zweite Suche kommt aus dem Speicher
        w.click("#names"); w.keyboard.type("nudelino"); w.locator("#tips li", has_text="Aus der Globus-Suche").wait_for(); t = w.locator("#tips").inner_text(); assert kat == ["nudelino"] or kat[-1] == "nudelino", kat
        assert "Regal 240, Meter 5, 6. Boden von oben" in t and "0,5 kg" in t and "Nudelino Soße & Kräuter" in t and "Regal 999" in t and "ohne Regalangabe" in t, t
        shot(w, "17_katalog"); w.locator("#tips li", has_text="Spaghettoni").click(); w.locator("#list .name", has_text="Regal 240, Meter 5, 6. Boden").wait_for(); assert items[-1]["summary"] == "Nudelino Spaghettoni Pasta"
        until(w, "doc['item:nudelino spaghettoni pasta'] && cfg.items['nudelino spaghettoni pasta'].field==='g_vorrat'"); c = len(kat); assert json.loads(req("/api/katalog?q=Nudelino")[1])["items"][0]["regal"] == 240 and len(kat) == c
        assert json.loads(req("/api/katalog?q=nu")[1]) == {"items": []} and len(kat) == c
        w.keyboard.type("marke"); w.locator("#tips li", has_text="Marke Sorte a").wait_for(); assert w.locator("#tips li[role=option]").count() == 24, w.locator("#tips li[role=option]").count()
        shot(w, "16_viele"); w.keyboard.press("ArrowUp"); assert w.evaluate("(()=>{const a=document.querySelector('#tips li[aria-selected=true]').getBoundingClientRect(),b=document.querySelector('#tips').getBoundingClientRect();return a.bottom<=b.bottom+1&&a.top>=b.top-1})()"); w.fill("#names", "")
        w.keyboard.type("qqqq"); w.locator("#tips li", has_text="Nichts gefunden").wait_for(); w.fill("#names", ""); w.keyboard.type("gesperrt"); w.locator("#tips li", has_text="nicht erreichbar").wait_for(); c = len(kat)
        assert json.loads(req("/api/katalog?q=anderes")[1]) == {"items": [], "fehler": True} and len(kat) == c; w.fill("#names", ""); w.click("h1")
        for i in items[k:]: w.get_by_label(i["summary"] + " löschen", exact=True).click(); w.get_by_label(i["summary"] + " löschen", exact=True).wait_for(state="detached")
        assert len(items) == k
        w.get_by_label("Xylofon bearbeiten").click(); w.fill("#dName", "Triangel"); w.select_option("#dDept", "sonst"); w.locator("#detail button", has_text="Speichern").click(); w.locator("#list .name", has_text="Triangel").wait_for()
        w.get_by_label("Sprite erledigt").click(); w.get_by_role("button", name="Erledigte löschen").click(); w.get_by_role("button", name="Löschen", exact=True).click(); until(w, "!document.querySelector('#list').textContent.includes('Sprite')"); assert not any(i["summary"] == "Sprite" for i in items)
        w.get_by_label("Putenfleisch bearbeiten").click(); w.wait_for_timeout(4200); shot(w, "20_web"); w.locator("#detail button", has_text="Schließen").click()
        # Handy: eigene Daten mitbringen, abgleichen, beide Richtungen, Foto
        import base64; jpg = base64.b64encode(subprocess.check_output(["python3", "-c", "import sys,io;from PIL import Image;b=io.BytesIO();Image.new('RGB',(40,30),'red').save(b,'JPEG');sys.stdout.buffer.write(b.getvalue())"])).decode()
        ph = b.new_page(viewport={"width": 390, "height": 800}); ph.on("pageerror", lambda e: errs.append(str(e)))
        def plan_req(method, path, body): s, o = req(path, body.encode() if method == "POST" else None, method, **X, **{"Content-Type": "application/json"}); return [s, o.decode()]
        def plan_photo(up, f, st): s, o = req(f"/api/photo/{f}" + (f"?stamp={st}" if up else ""), base64.b64decode(jpg) if up else None, "PUT" if up else "GET", **X); return s
        ph.expose_function("pyReq", plan_req); ph.expose_function("pyPhoto", plan_photo)
        ph.add_init_script("""window.S0={acc:'',up:[]};const st={cfg:null};window.store={};window.Native={watch:()=>{},watchInbox:()=>'[]',load:k=>store[k]||'',save:(k,v)=>(store[k]=v,true),account:()=>'{}',planner:()=>S0.acc,setPlanner:u=>{S0.acc=u;return ''},
          planRequest:(i,m,p,b)=>{if(S0.off)return setTimeout(()=>onResponse(i,0,''),5);pyReq(m,p,b).then(r=>onResponse(i,r[0],r[1]))},planPhoto:(i,u,f,s)=>pyPhoto(u,f,s).then(r=>{S0.up.push([u,f,r]);onResponse(i,r,'')}),
          scan(){},signalsAllowed:()=>false,savePhoto:()=>true,deletePhoto(){},takePhoto:i=>setTimeout(()=>onPhoto(i,'ok'),5)};""")
        ph.goto(f"http://127.0.0.1:{app.server_port}/index.html")
        ph.evaluate("setFav('Kaffee',true);learn('Zahnpasta',{dept:'drogerie',field:null,height:'',note:''})")
        ph.get_by_role("button", name="Einstellungen").click(); ph.fill("#planUrl", BASE); ph.get_by_role("button", name="Verbinden", exact=True).nth(1).click(); ph.get_by_text("Mit der Web-App verbunden").wait_for()
        assert sorted(ph.evaluate("cfg.favs")) == ["Butter", "Eier", "Kaffee", "Milch"] and ph.evaluate("cfg.extra") == "Mia"
        shot(ph, "21_handy"); w.locator("#favs .name", has_text="Kaffee").wait_for(timeout=12000)
        # Offline am Handy ändern, gleichzeitig im Web ändern: beides bleibt
        ph.evaluate("onBack();S0.off=true;setFav('Butter',false);cfg.fields.find(f=>f.id==='g_milch').photo=true;cfg.fields.find(f=>f.id==='g_milch').stamp=1234;planHave('g_milch',1234);saveCfg()")
        w.fill("#newFav", "Tee"); w.get_by_role("button", name="Merken", exact=True).click(); w.wait_for_timeout(300)
        ph.evaluate("S0.off=false;onAppResume()"); until(ph, "S0.up.length===1"); assert sorted(ph.evaluate("cfg.favs")) == ["Eier", "Kaffee", "Milch", "Tee"]; assert ph.evaluate("S0.up") == [[True, "g_milch", 200]]
        until(w, "!cfg.favs.includes('Butter')"); assert w.evaluate("photos.g_milch") == 1234
        # Plan-Editor: ziehen, vergrößern, Pfeiltasten, rückgängig, Texte, Foto, neues Feld, löschen
        w.click("#tabPlan"); w.click("#mBox"); shot(w, "22_moebel")
        def mid(q):
            # Der Plan wird beim Abgleich neu gezeichnet, dann kurz noch einmal suchen.
            for _ in range(20):
                r = w.locator("#canvas " + q).first.bounding_box()
                if r: return r["x"] + r["width"] / 2, r["y"] + r["height"] / 2
                w.wait_for_timeout(50)
            raise AssertionError(q)
        def pull(q, dx, dy): x, y = mid(q); w.mouse.move(x, y); w.mouse.down(); w.mouse.move(x + dx / 2, y + dy / 2); w.mouse.move(x + dx, y + dy); w.mouse.up()
        P0 = "(i=>{const b=cfg.boxes.find(b=>b.id===i);return b&&[b.x,b.y,b.w,b.h]})"
        old = w.evaluate(P0 + "('b_sushi')"); pull("[data-box=b_sushi]", 30, -12); new = w.evaluate(P0 + "('b_sushi')"); assert new[0] > old[0] + 30 and new[1] < old[1] and new[2:] == old[2:], (old, new)
        assert w.evaluate("Plan.fieldPos(cfg.fields.find(f=>f.id==='g_sushi'),Globus)") == new
        pull("[data-grip='11']", 40, 10); big = w.evaluate(P0 + "('b_sushi')"); assert big[:2] == new[:2] and big[2] > new[2] + 30 and big[3] > new[3]
        w.focus("#canvas"); w.keyboard.press("ArrowRight"); assert w.evaluate(P0 + "('b_sushi')")[0] == big[0] + 2
        w.keyboard.press("Control+z"); w.click("#undo"); w.click("#undo"); assert w.evaluate(P0 + "('b_sushi')") == old; assert w.locator("#undo").is_disabled()
        w.fill("#bName", "Hund und Katze"); pull("[data-box=r_deko]", 0, 0); assert w.evaluate("cfg.boxes.find(b=>b.id==='b_sushi').name") == "Hund und Katze" and w.input_value("#bName") == "Deko · Baby"
        w.get_by_role("button", name="Regal löschen").click(); assert not w.evaluate("cfg.boxes.some(b=>b.id==='r_deko')"); w.click("#undo"); assert w.evaluate("cfg.boxes.some(b=>b.id==='r_deko')")
        w.click("#newOne"); w.keyboard.type("Aktionstisch"); w.click("#undo"); assert w.evaluate("cfg.boxes.some(b=>b.name==='Neues Regal')"); w.fill("#bName", "Aktionstisch"); w.focus("#bKind"); w.select_option("#bKind", "obst"); assert w.evaluate("cfg.boxes.some(b=>b.name==='Aktionstisch'&&b.kind==='obst')")
        w.click("#mField"); pull("[data-field=g_salami]", 0, 0); assert w.input_value("#fName") == "Wurstreihe, erste Türen"; w.get_by_role("button", name="Fertig").click(); w.locator("#panel .name", has_text="zwischen Wurst und Feinkost").click(); w.fill("#c_unten", "Hundefutter"); w.wait_for_timeout(8500); assert w.input_value("#c_unten") == "Hundefutter"; w.click("#zIn"); assert w.evaluate("cfg.fields.find(f=>f.id==='g_sushi').content.unten") == "Hundefutter"
        pic = pathlib.Path(data) / "x.png"; subprocess.check_call(["python3", "-c", f"from PIL import Image;Image.new('RGB',(2400,1200),'#7a9').save('{pic}')"])
        with w.expect_file_chooser() as fc: w.click("#photo")
        fc.value.set_files(str(pic)); w.get_by_text("Foto gespeichert").wait_for(); w.locator(".pic img").wait_for(); until(w, "document.querySelector('.pic img').naturalWidth===1600"); shot(w, "23_feld")
        stamp = w.evaluate("cfg.fields.find(f=>f.id==='g_sushi').stamp"); assert w.evaluate("photos.g_sushi") == stamp and stamp > 1e12
        ph.evaluate("S0.up=[];onAppResume()"); until(ph, "S0.up.length===1"); assert ph.evaluate("S0.up") == [[False, "g_sushi", 200]]
        assert ph.evaluate("cfg.boxes.some(b=>b.name==='Aktionstisch')&&cfg.boxes.find(b=>b.id==='b_sushi').name==='Hund und Katze'")
        ph.evaluate("go('plan')"); ph.wait_for_timeout(200); shot(ph, "24_handyplan"); assert "Aktionstisch" in ph.inner_text(".plan"); ph.evaluate("go('list')")
        assert req("/api/sync", b'{"entries":{}}', "POST", **X)[0] == 409  # alte App darf nichts löschen
        w.click("#tabList")
        # Offenes Formular am Handy bleibt beim Abgleich unangetastet
        ph.evaluate("editDept='milch';go('shelf');fieldSheet(cfg.fields.find(f=>f.id==='g_butter'))"); ph.fill("#coben", "Test"); w.evaluate("setFav('Tee',false)"); w.wait_for_timeout(300); ph.evaluate("onAppResume()"); ph.wait_for_timeout(500); assert ph.evaluate("cfg.favs.includes('Tee')")
        ph.locator("#sheet").get_by_role("button", name="Speichern", exact=True).click(); ph.evaluate("go('list')"); until(ph, "!cfg.favs.includes('Tee')"); until(w, "cfg.fields.find(f=>f.id==='g_butter').content.oben==='Test'")
        assert not errs, errs
        # Neustart: alles noch da, Token nie ausgeliefert
        srv.terminate(); srv.wait(5); srv = boot(); s = json.loads(req("/api/setup")[1]); assert s["ready"] and "geheim" not in json.dumps(s); assert "fav:kaffee" in json.loads(req("/api/plan")[1])["entries"]
        w.set_viewport_size({"width": 390, "height": 800}); w.reload(); w.locator("#list .name").first.wait_for(); assert w.evaluate("document.documentElement.scrollWidth<=innerWidth"); w.click('#tabPlan'); w.wait_for_timeout(200); assert w.evaluate("document.documentElement.scrollWidth<=innerWidth"); assert w.evaluate("cfg.boxes.some(b=>b.name==='Aktionstisch')")
    print("Web-App und Abgleich: alles in Ordnung")
finally: srv.terminate()
