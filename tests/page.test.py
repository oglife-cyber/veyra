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
    assert not errs, errs
    b.close()
print("page script tests passed")
