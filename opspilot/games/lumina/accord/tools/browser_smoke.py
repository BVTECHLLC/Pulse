"""Check the standalone release. Use Python Playwright with Chromium and run from the project root."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    opts = {'executable_path': os.environ['CHROMIUM']} if 'CHROMIUM' in os.environ else {}
    b = pw.chromium.launch(args=['--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'], **opts)
    p = b.new_page(viewport={'width': 980, 'height': 632},reduced_motion='reduce')
    errors = []
    p.on('console', lambda m: errors.append(m.text[:300]) if m.type in ['warning','error'] else None)
    p.on('pageerror', lambda e: errors.append(e.stack[:480]))
    p.on('request', lambda r: errors.append(r.url[:160]) if r.url.startswith(('http:', 'https:')) else None)
    p.set_default_timeout(90000)
    p.goto(Path('../Lumina_Tidebound.html').resolve().as_uri(),wait_until='domcontentloaded')
    p.wait_for_function("!document.querySelector('#start').disabled")
    assert p.evaluate("typeof window.qa==='undefined'")
    print('Standalone title ready')
    p.locator('#roles').click()
    p.wait_for_function("[...document.querySelectorAll('img.portrait')].filter(i=>i.naturalWidth===192).length===6")
    p.fill('#name', 'Juniper')
    p.locator('[data-go=hero-1]').click()
    p.locator('#isAdult').check()
    p.locator('#start').click()
    p.wait_for_function("document.querySelector('#hud').innerText.includes('Juniper') && document.querySelector('#stats img').naturalWidth===192")
    print('Entered',p.locator('#stats').inner_text()[:90])
    if os.getenv('CAPTURE'):p.screenshot(path=os.getenv('CAPTURE'),quality=92)
    p.keyboard.press('f')
    p.wait_for_function("!!document.querySelector('#bar [data-go=attack]')")
    print('Fight stance enabled')
    p.wait_for_function("!!localStorage.getItem('lumina.accord.save')")
    p.reload(wait_until='domcontentloaded')
    p.wait_for_function("!document.querySelector('#start').disabled")
    assert 'Juniper' in p.locator('#roles').inner_text()
    assert p.evaluate("JSON.parse(localStorage.getItem('lumina.accord.save')).player.job==='Mage'")
    print('Saved and restored hero. Errors or external requests', errors)
    assert not errors
    b.close()
