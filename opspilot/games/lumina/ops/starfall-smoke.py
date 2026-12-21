"""Optional Chromium integration test. Uses only a disposable, loopback realm."""
import os
import secrets
import socket
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
def check(browser, base):
    mobile = os.environ.get('STARFALL_TOUCH') == '1'
    profile = dict(viewport={'width': 1160, 'height': 700})
    if mobile:
        profile = dict(is_mobile=True, has_touch=True, viewport={'width': 390, 'height': 844},
                       user_agent='Mozilla/5.0 (Linux Android 14 Mobile) Chrome/135 Mobile')
    page = browser.new_page(**profile, reduced_motion='reduce')
    expect.set_options(timeout=65000)
    page.set_default_timeout(65000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:350]) if m.type == 'error' else None)
    # Observe the game's real audio graph without overriding browser activation.
    page.add_init_script("""{
      const WebAudio = window.AudioContext;
      window.createdGraphs = [];
      window.AudioContext = class extends WebAudio {
        constructor(...args){super(...args); createdGraphs.push(this)}
      };
    }""")
    def sound_started():
        page.wait_for_function("createdGraphs.length === 1 && createdGraphs[0].state === 'running'")
    def photo(name):
        if os.environ.get('STARFALL_CAPTURES'):
            page.screenshot(path=Path(os.environ['STARFALL_CAPTURES']) / (name+'.png'))
    def click(selector):
        target = page.locator(selector)
        if mobile:
            target.tap()
        else:
            target.click()
    page.goto(base+'accord/')
    expect(page.locator('#titleTools [data-go=sound]')).to_have_text('Sound on')
    photo('arrival')
    click('#meet')
    sound_started()
    for i,race in enumerate(['The Kittens', 'Humans', 'Vesperi', 'Hartkin']):
        click(f'[data-sample="{i}"]')
        expect(page.locator('#heritage')).to_have_text(race)
        expect(page.locator('#turnStage')).to_be_visible()
        page.wait_for_function("document.body.classList.contains('showcase')")
        # Allow the next WebGL draw to present even with reduced motion.
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
        photo('traveler-'+str(i))
    click('[data-pose=right]')
    click('[data-pose=pose]')
    click('#galleryBack')
    click('#titleTools [data-go=sound]')
    page.reload()
    expect(page.locator('#titleTools [data-go=sound]')).to_have_text('Sound off')
    page.goto(base)
    expect(page.locator('#gateSound')).to_have_attribute('aria-pressed','false')
    click('#gateSound')
    sound_started()
    # Create a fixture via the local simulator's regular registration route.
    response=page.request.post(base+'api/register',headers={'Origin':base.split('/arcade')[0]},
      data={'username':'Larkspur', 'password':secrets.token_urlsafe(20), 'age18':True,
            'job':3, 'race':1, 'hair':2, 'iris':1, 'pattern':1, 'face':1})
    assert response.ok, response.text()
    page.goto(base+'accord/')
    expect(page.locator('#stats')).to_contain_text('Larkspur')
    expect(page.locator('#corner [data-go=sound]')).to_have_attribute('aria-label','Mute sound')
    click('#corner [data-go=settings]')
    page.locator('.graphicsMode').select_option('eco')
    expect(page.locator('.graphicsMode')).to_have_value('eco')
    page.locator('.graphicsMode').select_option('auto')
    page.keyboard.press('Escape')
    photo('harbor')
    click('#corner [data-go=sound]')
    expect(page.locator('#corner [data-go=sound]')).to_have_attribute('aria-label','Turn sound on')
    click('#corner [data-go=sound]')
    sound_started()
    click('#bar [data-go=dock]')
    click('#panel [data-go=route-settlement]')
    expect(page.locator('#bar [data-go=boat]')).to_have_text('Free Sail')
    photo('willowstead')
    click('#stance')
    expect(page.locator('#bar [data-go=attack]')).to_be_visible()
    expect(page.locator('#bar [data-go=boat]')).to_be_visible()
    click('#bar [data-go=boat]')
    expect(page.locator('#bar [data-go=quickLand]')).to_be_visible()
    if mobile:
        expect(page.locator('#toast')).to_be_visible()
        assert page.evaluate('''() => {
          const message = document.querySelector('#toast').getBoundingClientRect()
          const sound = document.querySelector('#corner [data-go=sound]').getBoundingClientRect()
          return message.right <= sound.left || message.top >= sound.bottom || message.bottom <= sound.top
        }'''), 'The launch message overlaps the speaker'
    photo('free-sail')
    page.reload()
    expect(page.locator('#stats')).to_contain_text('Larkspur')
    expect(page.locator('#bar [data-go=quickLand]')).to_be_visible()
    assert not errors, errors
    print('Starfall passed: gallery, audio, shared mute preference, traveler, graphics presets, ferry, both stances, sailing, reload.')

if __name__ == '__main__':
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=str(sock.getsockname()[1])
    with tempfile.TemporaryDirectory(prefix='lumina-test-') as data, sync_playwright() as pw:
        server=subprocess.Popen(['node','realm/server.mjs'],cwd=ROOT,stdout=subprocess.PIPE,
            env={'HOST':'127.0.0.1','PATH':os.environ['PATH'],'PORT':port,'DATA_DIR':data})
        try:
            assert b'realm_ready' in server.stdout.readline()
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                args=['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
                      '--autoplay-policy=user-gesture-required'])
            try:
                check(browser,'http://127.0.0.1:'+port+'/arcade/lumina/')
            finally:
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)
