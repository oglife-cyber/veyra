"""Drives the real interface in Chromium with a stand-in for the Android shell. Saves screenshots."""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else f"{ROOT}/build/shots"
os.makedirs(SHOTS, exist_ok=True)
SHELL = """
window.cmds = []; window.store = window.store || localStorage.getItem('s') || '{}';
window.VeyraNative = {
  load: () => window.store, save: s => { window.store = s; localStorage.setItem('s', s) },
  isPrivate: () => location.hash === '#private', version: () => '1.0.0',
  cmd: j => window.cmds.push(JSON.parse(j))
};
"""
# Served over http: Chromium does not reliably keep localStorage for file:// pages across reloads.
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=f"{ROOT}/app/assets/ui"))
threading.Thread(target=server.serve_forever, daemon=True).start()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.add_init_script(SHELL)
    url = f"http://127.0.0.1:{server.server_port}/index.html"
    page.goto(url)

    def last(kind):
        found = [c for c in page.evaluate("cmds") if c["type"] == kind]
        return found[-1] if found else None

    def emit(**m):
        page.evaluate("m => veyra.on(m)", m)

    def shot(name):
        page.wait_for_timeout(300)
        page.screenshot(path=f"{SHOTS}/{name}.png")

    def type_go(text):
        page.click("#url")
        page.fill("#url", text)
        page.press("#url", "Enter")
        return last("load")

    def finish(load, title):
        emit(type="state", id=load["id"], url=load["url"], title=title, loading=False, canBack=False)
        emit(type="visit", url=load["url"], title=title)

    def menu(label):
        page.click("#menuBtn")
        page.click(f"#sheet .act:text-is('{label}'), #sheet .act:has(span:text-is('{label}'))")

    shot("01-home")
    for text, want in [("github.com", "https://github.com/"), ("red pandas", "https://www.google.com/search?q=red%20pandas"),
                       ("localhost:8080", "http://localhost:8080/")]:
        load = type_go(text)
        assert load["url"] == want, (text, load)
        finish(load, text)
    assert last("layout")["page"] is True

    page.click("#url"); page.fill("#url", "git"); emit(type="suggestions", q="git", list=["git commands", "github"])
    page.fill("#url", "git"); shot("02-suggestions")
    assert "github.com" in page.inner_text("#suggest")
    page.fill("#url", "12*(3+4)"); assert "= 84" in page.inner_text("#suggest")
    emit(type="back"); assert page.is_hidden("#suggest")

    page.click("#url"); page.fill("#url", "flipkart.com"); assert "https://flipkart.com/" in page.inner_text("#suggest"); shot("02b-url-without-https"); emit(type="back")
    page.click("#menuBtn"); shot("03-menu"); page.click("#sheetClose")
    menu("Bookmark"); assert last("toast")["text"] == "Bookmarked"
    menu("QR code"); assert page.locator("#sheet .qr svg").count() == 1; shot("04-qr"); page.click("#sheetClose")
    menu("Settings"); shot("05-settings")
    page.select_option("#sheet select >> nth=1", "light"); page.click("#sheetClose"); page.click("#homeBtn"); shot("06-home-light")
    menu("Settings"); page.select_option("#sheet select >> nth=1", "dark"); page.click("#sheetClose")

    page.click("#tabsBtn"); page.wait_for_selector("#tabGrid"); page.click("#newTab")
    page.click("#tabsBtn"); page.wait_for_timeout(200); assert page.locator(".tcard").count() == 2; shot("07-tabs")
    page.click(".tcard .x >> nth=1"); assert page.locator(".tcard").count() == 1; page.click("#tabsDone")

    menu("Focus mode"); page.click("#sheet .btn:has-text('25 minutes')")
    n = len([c for c in page.evaluate("cmds") if c["type"] == "load"])
    page.click("#url"); page.fill("#url", "instagram.com"); page.press("#url", "Enter")
    assert len([c for c in page.evaluate("cmds") if c["type"] == "load"]) == n
    assert "Focus mode" in page.inner_text("#errorPage"); shot("08-focus")
    page.click("#homeBtn"); menu("Focus mode"); page.click("#sheet .btn:has-text('End focus')")

    load = type_go("no-such-site.com"); emit(type="error", id=load["id"], text="net::ERR_NAME_NOT_RESOLVED")
    assert page.is_visible("#tryHttp"); page.click("#tryHttp"); assert last("load")["url"] == "http://no-such-site.com/"

    # untrusted page titles must stay text
    load = type_go("example.com"); finish(load, "<img src=x onerror=window.pwned=1>")
    page.click("#homeBtn"); menu("History"); assert page.evaluate("window.pwned") is None; page.click("#sheetClose")

    # restart restores tabs; a private window records nothing
    load = type_go("wikipedia.org"); finish(load, "Wikipedia"); page.wait_for_timeout(400); page.reload()
    assert last("load")["url"] == "https://wikipedia.org/"
    before = page.evaluate("localStorage.getItem('s')")
    page.goto(url + "#private"); page.reload()
    assert last("load") is None
    load = type_go("secret.org"); finish(load, "secret"); page.wait_for_timeout(400)
    assert page.evaluate("localStorage.getItem('s')") == before
    page.click("#url"); page.fill("#url", "quiet words"); page.wait_for_timeout(400); assert last("suggest") is None
    emit(type="back"); page.click("#homeBtn"); shot("09-private")
    b.close()
assert not errors, errors
print("UI tests passed")
