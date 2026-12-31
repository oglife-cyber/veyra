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

    def address():
        if page.is_hidden("#url"):
            assert page.is_hidden("#top")
            page.click("#homeSearch")
        page.click("#url")

    def type_go(text):
        address()
        page.fill("#url", text)
        page.press("#url", "Enter")
        return last("load")

    def finish(load, title):
        emit(type="state", id=load["id"], url=load["url"], title=title, loading=False, canBack=False)
        emit(type="visit", url=load["url"], title=title)

    def menu(label):
        page.click("#menuBtn")
        page.click(f"#sheet .act:text-is('{label}'), #sheet .act:has(span:text-is('{label}'))")
        assert "on" in page.locator(f"#sheet .act:has(span:text-is('{label}'))").first.get_attribute("class")
        page.wait_for_timeout(350)

    assert page.is_hidden("#top") and page.locator("#homeSearch").is_visible()
    shot("01-home")
    # shortcuts ask the shell for each site's icon and show it (a plain square stands in here)
    asked = [c["url"] for c in page.evaluate("cmds") if c["type"] == "icon"]
    assert "https://github.com/" in asked and len(asked) == 4, asked
    emit(type="icon", host="github.com", data="data:image/gif;base64,R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==")
    assert page.locator(".tile i.logo img").count() == 1
    for text, want in [("github.com", "https://github.com/"), ("red pandas", "https://www.google.com/search?q=red%20pandas"),
                       ("localhost:8080", "http://localhost:8080/")]:
        load = type_go(text)
        assert load["url"] == want, (text, load)
        finish(load, text)
    assert last("layout")["page"] is True

    address(); page.fill("#url", "git"); emit(type="suggestions", q="git", list=["git commands", "github"])
    page.fill("#url", "git"); shot("02-suggestions")
    assert "github.com" in page.inner_text("#suggest")
    page.fill("#url", "12*(3+4)"); assert "= 84" in page.inner_text("#suggest")
    emit(type="back"); assert page.is_hidden("#suggest")

    address(); page.fill("#url", "flipkart.com"); assert "https://flipkart.com/" in page.inner_text("#suggest"); shot("02b-url-without-https"); emit(type="back")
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
    address(); page.fill("#url", "instagram.com"); page.press("#url", "Enter")
    assert len([c for c in page.evaluate("cmds") if c["type"] == "load"]) == n
    assert "Focus mode" in page.inner_text("#errorPage"); shot("08-focus")
    page.click("#homeBtn"); menu("Focus mode"); page.click("#sheet .btn:has-text('End focus')")

    load = type_go("no-such-site.com"); emit(type="error", id=load["id"], text="net::ERR_NAME_NOT_RESOLVED")
    assert page.is_visible("#tryHttp"); page.click("#tryHttp"); assert last("load")["url"] == "http://no-such-site.com/"

    # untrusted page titles must stay text
    load = type_go("example.com"); finish(load, "<img src=x onerror=window.pwned=1>")
    page.click("#homeBtn"); menu("History"); assert page.evaluate("window.pwned") is None; page.click("#sheetClose")

    # search engines
    page.click("#homeBtn"); page.click("#homeEngine"); shot("13-engines")
    for name, want in [("Yahoo", "https://search.yahoo.com/search?p=red%20fox"), ("Yandex", "https://yandex.com/search/?text=red%20fox")]:
        if page.is_hidden("#sheet"):
            page.click("#homeBtn"); page.click("#homeEngine")
        page.click(f"#sheet .item:has-text('{name}')"); assert name in page.inner_text("#homeSearch")
        load = type_go("red fox"); assert load["url"] == want, load; finish(load, "red fox")
        assert page.input_value("#url") == "red fox"
    page.click("#homeBtn"); page.click("#homeEngine"); page.click("#sheet .item:has-text('Google')")

    # trackers: which site asked for what
    load = type_go("news.example.com"); finish(load, "News")
    for i, host in enumerate(["stats.g.doubleclick.net", "stats.g.doubleclick.net", "www.google-analytics.com"]):
        emit(type="blocked", id=load["id"], count=i + 1, host=host, page="news.example.com")
    page.click("#shield"); assert "Requested by news.example.com" in page.inner_text("#sheet"); shot("14-site-trackers")
    page.click("#sheet input[type=checkbox]"); assert last("settings")["allowSites"] == ["news.example.com"]
    page.click("#homeBtn"); page.click("#stats button:has-text('trackers')")
    page.click("#sheet summary:has-text('news.example.com')")
    assert "stats.g.doubleclick.net" in page.inner_text("#sheet"); shot("15-trackers")
    page.click("#sheet .chip:has-text('By tracker')"); assert "Asked for by 1 website" in page.inner_text("#sheet")
    page.click("#sheetClose")

    # downloads screen: every type, source link, verdicts and actions
    menu("Downloads"); assert last("dlList") is not None
    def f(i, name, mime, level, findings, status="done", done=None):
        return dict(id=i, name=name, mime=mime, url=f"https://files.example.com/get/{name}", size=4_800_000,
                    done=done or 4_800_000, time=1798600000000 + i, status=status,
                    check=None if level is None else dict(level=level, findings=findings, sha256="ab" * 32))
    files = [f(1, "holiday.jpg", "image/jpeg", 0, []), f(2, "clip.mp4", "video/mp4", 0, []), f(3, "notes.pdf", "application/pdf", 0, []),
             f(4, "game.apk", "application/vnd.android.package-archive", 1, ["This app can ask to draw over other apps."]),
             f(5, "bomb.zip", "application/zip", 2, ["Possible zip bomb: it unpacks to 4.5 PB from 42 KB."]),
             f(6, "song.mp3", "audio/mpeg", None, [], "running", 1_500_000)]
    emit(type="downloads", list=files); assert page.locator(".dl").count() == 6
    assert "https://files.example.com/get/game.apk" in page.inner_text("#dlList"); shot("10-downloads")
    page.click(".chip:has-text('Apps')"); assert page.locator(".dl").count() == 1
    page.click(".dl"); shot("11-apk-detail"); page.click("#sheet .btn:text-is('Install')"); assert last("dlOpen")["id"] == 4
    page.click(".chip:has-text('All')"); page.fill("#dlSearch", "holiday"); assert page.locator(".dl").count() == 1; page.fill("#dlSearch", "")
    page.click(".dl:has-text('notes.pdf') .quick"); assert last("dlOpen")["id"] == 3
    page.click(".dl:has-text('bomb.zip')"); assert "zip bomb" in page.inner_text("#sheet"); shot("12-bomb-detail")
    emit(type="back"); emit(type="back"); assert page.is_hidden("#downloads")

    # restart restores tabs; a private window records nothing
    load = type_go("wikipedia.org"); finish(load, "Wikipedia"); page.wait_for_timeout(400); page.reload()
    assert last("load")["url"] == "https://wikipedia.org/"
    before = page.evaluate("localStorage.getItem('s')")
    page.goto(url + "#private"); page.reload()
    assert last("load") is None
    load = type_go("secret.org"); finish(load, "secret"); page.wait_for_timeout(400)
    assert page.evaluate("localStorage.getItem('s')") == before
    address(); page.fill("#url", "quiet words"); page.wait_for_timeout(400); assert last("suggest") is None
    emit(type="back"); page.click("#homeBtn"); shot("09-private")
    b.close()
assert not errors, errors
print("UI tests passed")
