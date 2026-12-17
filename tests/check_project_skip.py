"""Project dialog: cancelled picker explains itself, Save is explained, Skip lets Save clips continue (Downloads)."""
import os, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get('URL', 'http://127.0.0.1:8765/')
fails = []
def check(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n + (' - ' + str(d) if d else '')); (not ok) and fails.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    pg = b.new_context().new_page(); pg.on('pageerror', lambda e: print('ERR', e))
    pg.goto(URL); pg.wait_for_timeout(800)
    pg.evaluate("() => { window.showDirectoryPicker = async()=>{const e=new Error('cancelled');e.name='AbortError';throw e}; }")
    pg.evaluate("RBS.project.open()"); pg.wait_for_timeout(200)
    pg.click('#pjFolder'); pg.wait_for_timeout(300)
    t = pg.inner_text('#projBody')
    check('cancelled pick says no folder was chosen', 'No folder was chosen' in t)
    check('Save is disabled and explained', pg.locator('#pjDone').is_disabled() and 'unlocks when step 2' in t)
    pg.click('#pjSkip'); pg.wait_for_timeout(200)
    check('Skip makes the project ready', pg.evaluate("RBS.project.ready()") is True)
    pg.evaluate("RBS.project.open()"); pg.wait_for_timeout(100)
    pg.evaluate("() => { window.showDirectoryPicker = async()=>{const e=new Error('x');e.name='SecurityError';throw e}; }")
    pg.click('#pjSource'); pg.wait_for_timeout(300)
    check('blocked folder gets the plain-words message', 'Chrome would not open that folder' in pg.inner_text('#projBody'))
    b.close()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
