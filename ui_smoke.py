"""Optional browser smoke test: pip install playwright; run with Chromium installed."""
import os, pathlib, tempfile
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parent
with sync_playwright() as p:
    exe=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium")
    browser=p.chromium.launch(executable_path=exe,headless=True)
    ctx=browser.new_context(viewport={"width":1440,"height":1050},accept_downloads=True)
    page=ctx.new_page(); remote=[]; errors=[]
    page.on("request", lambda req: remote.append(req.url) if req.url.startswith(("http:","https:")) else None)
    page.on("pageerror",lambda exc: errors.append(str(exc)))
    page.goto((root/"index.html").as_uri())
    assert page.locator("#verdict-text").inner_text()=="Not supported"
    assert page.locator("#claims").inner_text()=="0/1"
    assert page.get_by_text("UNSUPPORTED_DONE",exact=False).count()==1
    page.screenshot(path=str(root/"preview.png"),full_page=True)
    page.get_by_role("button",name="Clean run").click()
    assert page.locator("#verdict-text").inner_text()=="Evidence is consistent"
    assert page.locator("#claims").inner_text()=="1/1"
    page.get_by_role("button",name="Unsafe retry").click()
    assert page.get_by_text("DUPLICATE_RISK",exact=False).count()==1
    page.get_by_role("button",name="Wrong target").click()
    assert page.get_by_text("WRONG_TARGET",exact=False).count()==1
    with page.expect_download() as event:
        page.get_by_role("button",name="Download verdict card").click()
    with tempfile.TemporaryDirectory() as d:
        path=pathlib.Path(d)/"verdict.svg"; event.value.save_as(path)
        exported=path.read_text()
        assert "invoice-demo" not in exported and "demo-receipt" not in exported
    page.get_by_role("button",name="Codex raw log").click()
    assert page.get_by_text("CODEX_TEST_FAILURE_PRESENT",exact=False).count()==1
    page.get_by_role("button",name="Clear",exact=True).click()
    assert page.locator("#report").is_hidden()
    page.locator("#logfile").set_input_files(str(root/"codex-demo.jsonl"))
    page.wait_for_function("!document.getElementById('report').hidden && document.getElementById('import-format').textContent.includes('Codex JSONL')")
    assert page.locator("#verdict-text").inner_text()=="Not supported"
    page.screenshot(path=str(root/"codex-preview.png"),full_page=True)
    page.get_by_role("button",name="Responses log").click()
    assert page.get_by_text("RESPONSES_NONFINAL_STATUS",exact=False).count()==1
    assert page.locator("#verdict-text").inner_text()=="Needs review"
    page.locator("#trace").fill("{Oops")
    assert page.locator("#report").is_hidden()
    page.get_by_role("button",name="Check evidence").click()
    assert "Invalid JSON" in page.locator("#status").inner_text()
    page.locator("#trace").fill('[{"kind":"request","action":"<img src=https://example.invalid>","target":"<script>alert(1)</script>","operation":"test"}]')
    page.get_by_role("button",name="Check evidence").click()
    assert page.locator("#timeline img, #timeline script").count()==0
    page.get_by_role("button",name="Clear",exact=True).click()
    assert page.locator("#trace").input_value()==""
    assert not errors and not remote,(errors,remote)
    mobile=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    mobile.goto((root/"index.html").as_uri())
    assert mobile.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    mobile.get_by_role("button",name="Clean run").click()
    assert mobile.locator("#verdict-text").inner_text()=="Evidence is consistent"
    mobile.screenshot(path=str(root/"mobile-preview.png"),full_page=True)
    browser.close()
print("UI smoke: desktop + 390px mobile, sample switching, parse failure, stale result clearing, SVG export redaction, text-only rendering, no HTTP requests: PASS")
