"""Startet Web-App und nachgestelltes Home Assistant, bedient Weboberfläche und Handy-Oberfläche gemeinsam."""
import http.server, json, os, pathlib, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error, functools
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
data = tempfile.mkdtemp(); PORT = 18098; BASE = f"http://127.0.0.1:{PORT}"
def boot():
    p = subprocess.Popen(["node", str(ROOT / "server/server.js")], env={**os.environ, "DATA_DIR": data, "PORT": str(PORT)})
    for _ in range(50):
        try: urllib.request.urlopen(BASE + "/api/hello"); return p
        except OSError: time.sleep(.1)
    raise SystemExit("Server startet nicht")
def req(path, body=None, method=None, **hd):
    r = urllib.request.Request(BASE + path, data=body, method=method, headers=hd)
    try:
        with urllib.request.urlopen(r) as x: return x.status, x.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
srv = boot()
try:
    X = {"X-Einkauf": "1"}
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
        w.get_by_label("Xylofon bearbeiten").click(); w.fill("#dName", "Triangel"); w.select_option("#dDept", "sonst"); w.locator("#detail button", has_text="Speichern").click(); w.locator("#list .name", has_text="Triangel").wait_for()
        w.get_by_label("Sprite erledigt").click(); w.get_by_role("button", name="Erledigte löschen").click(); w.get_by_role("button", name="Löschen", exact=True).click(); until(w, "!document.querySelector('#list').textContent.includes('Sprite')"); assert not any(i["summary"] == "Sprite" for i in items)
        w.get_by_label("Putenfleisch bearbeiten").click(); w.wait_for_timeout(4200); shot(w, "20_web"); w.locator("#detail button", has_text="Schließen").click()
        # Handy: eigene Daten mitbringen, abgleichen, beide Richtungen, Foto
        import base64; jpg = base64.b64encode(subprocess.check_output(["python3", "-c", "import sys,io;from PIL import Image;b=io.BytesIO();Image.new('RGB',(40,30),'red').save(b,'JPEG');sys.stdout.buffer.write(b.getvalue())"])).decode()
        ph = b.new_page(viewport={"width": 390, "height": 800}); ph.on("pageerror", lambda e: errs.append(str(e)))
        def plan_req(method, path, body): s, o = req(path, body.encode() if method == "POST" else None, method, **X, **{"Content-Type": "application/json"}); return [s, o.decode()]
        def plan_photo(up, f, st): s, o = req(f"/api/photo/{f}" + (f"?stamp={st}" if up else ""), base64.b64decode(jpg) if up else None, "PUT" if up else "GET", **X); return s
        ph.expose_function("pyReq", plan_req); ph.expose_function("pyPhoto", plan_photo)
        ph.add_init_script("""window.S0={acc:'',up:[]};const st={cfg:null};window.store={};window.Native={load:k=>store[k]||'',save:(k,v)=>(store[k]=v,true),account:()=>'{}',planner:()=>S0.acc,setPlanner:u=>{S0.acc=u;return ''},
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
        # Offenes Formular am Handy bleibt beim Abgleich unangetastet
        ph.evaluate("editDept='milch';go('shelf');fieldSheet(cfg.fields.find(f=>f.id==='g_butter'))"); ph.fill("#coben", "Test"); w.evaluate("setFav('Tee',false)"); w.wait_for_timeout(300); ph.evaluate("onAppResume()"); ph.wait_for_timeout(500); assert ph.evaluate("cfg.favs.includes('Tee')")
        ph.locator("#sheet").get_by_role("button", name="Speichern", exact=True).click(); ph.evaluate("go('list')"); until(ph, "!cfg.favs.includes('Tee')"); until(w, "cfg.fields.find(f=>f.id==='g_butter').content.oben==='Test'")
        assert not errs, errs
        # Neustart: alles noch da, Token nie ausgeliefert
        srv.terminate(); srv.wait(5); srv = boot(); s = json.loads(req("/api/setup")[1]); assert s["ready"] and "geheim" not in json.dumps(s); assert "fav:kaffee" in json.loads(req("/api/plan")[1])["entries"]
        w.set_viewport_size({"width": 390, "height": 800}); w.reload(); w.locator("#list .name").first.wait_for(); assert w.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print("Web-App und Abgleich: alles in Ordnung")
finally: srv.terminate()
