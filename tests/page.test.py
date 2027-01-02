# page.js runs in a real page: zap, apply, and change detection
from playwright.sync_api import sync_playwright
import sys
js = open(__file__.rsplit("/", 2)[0] + "/app/assets/ui/page.js").read().strip()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    html = "<body><div>keep this line</div><div id=ad><a href='https://x.test/'>BUY NOW advert</a></div><p>Old paragraph of text</p></body>"
    pg.set_content(html); run = lambda op, arg=None: pg.evaluate(f"a => ({js})(a[0], a[1])", [op, arg])
    first = run("changes"); assert first["added"] == 0 and len(first["hashes"]) == 1, first
    run("zapStart"); pg.click("a"); assert pg.url == "about:blank" and not pg.is_visible("a")
    sels = run("zapStop"); assert sels == ["#ad>a:nth-of-type(1)"], sels
    pg.set_content(html); run("zapApply", sels); assert not pg.is_visible("a") and pg.is_visible("text=keep this line")
    pg.evaluate("document.body.insertAdjacentHTML('beforeend','<p>A brand new paragraph</p>')")
    again = run("changes", first["hashes"]); assert again["added"] == 1, again
    # inspect and edit
    pg.set_viewport_size({"width": 400, "height": 600})
    pg.set_content("<title>T</title><body style='margin:0'><div id=box style='height:100px'><span>Hello there</span></div><article><h1>Head line</h1><p>Some article text</p></article></body>")
    got = run("inspect", {"x": 0.05, "y": 0.02}); assert got["path"][-1] in ("span", "div#box"), got
    got = run("move", "parent") if got["path"][-1] == "span" else got; assert got["path"][-1] == "div#box", got
    got = run("setHtml", "<div id=box><b>Edited</b></div>"); assert "Edited" in got["html"] and pg.is_visible("text=Edited")
    got = run("setStyle", "color: rgb(255, 0, 0)"); assert got["css"]["color"] == "rgb(255, 0, 0)"
    run("addCss", "h1 { display: none }"); assert not pg.is_visible("h1")
    src = run("source"); assert "Edited" in src["html"] and "veyra-box" not in src["html"]
    run("setSource", "<html><body><p>Rewritten page</p></body></html>"); assert pg.is_visible("text=Rewritten page")
    pg.set_content("<title>T</title><article><h1>Head line</h1><p>Some article text</p></article>")
    art = run("article"); assert [b["x"] for b in art["blocks"]] == ["Head line", "Some article text"] and art["blocks"][0]["h"]
    texts = run("texts"); assert texts == ["Head line", "Some article text"], texts
    run("setTexts", ["Titre", "Du texte"]); assert "Du texte" in pg.inner_text("p")
    assert not errs, errs
    b.close()
print("page script tests passed")
