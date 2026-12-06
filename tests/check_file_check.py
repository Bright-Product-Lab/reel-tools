"""File check test: frame rate + audio detection and output verification, using camera-named synthetic files.
Needs ffmpeg and a local server (URL env). Run: URL=http://127.0.0.1:8765/ python3 tests/check_file_check.py"""
import os, subprocess, tempfile, glob, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get('URL', 'http://127.0.0.1:8765/')
d = tempfile.mkdtemp()
def mk(name, rate, audio):
    a = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=6', '-c:a', 'aac', '-shortest'] if audio else ['-an']
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'testsrc=duration=6:size=640x360:rate={rate}'] + a + ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', os.path.join(d, name)], check=True)
mk('A011C001.mp4', '60000/1001', True); mk('MVI_0001.mp4', '30000/1001', False); mk('A011C002.mp4', '30000/1001', False)
fails = []
def check(n, ok, detail=''):
    print(('PASS ' if ok else 'FAIL ') + n + (' - ' + str(detail) if detail else '')); (not ok) and fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required'])
    pg=b.new_context().new_page(); pg.on('pageerror', lambda e: print('ERR', e))
    pg.route('**/fonts.g*/**', lambda r: r.abort())
    pg.goto(URL); pg.wait_for_timeout(800)
    pg.set_input_files('#clipInput', sorted(glob.glob(d + '/*.mp4'))); pg.wait_for_timeout(2000)
    pg.evaluate("""RBS.marker.clips().forEach((c,i)=>c.marks.push({id:'m'+i,start:1,end:3,players:[{name:'Jackson'}],plays:[],category:'Team',notes:[]}));
      const mk=(tree,name)=>({kind:'directory',name,async *entries(){},async getDirectoryHandle(n,o){if(!(n in tree))tree[n]={};return mk(tree[n],n)},async getFileHandle(n){tree[n]=tree[n]||{size:0};const f=tree[n];return {async createWritable(){return {async write(b){f.size=b.size},async close(){}}}}},async queryPermission(){return 'granted'}});
      window.__t={}; window.showDirectoryPicker=async()=>mk(window.__t,'P'); window.__mk=mk;""")
    pg.evaluate("RBS.project.open()"); pg.wait_for_timeout(200); pg.click('#pjFolder'); pg.wait_for_timeout(300); pg.click('#pjDone'); pg.wait_for_timeout(200)
    pg.evaluate("RBS.clips.open()")
    pg.wait_for_function("document.getElementById('cdGo') && !document.getElementById('cdGo').disabled", timeout=60000)
    t1 = pg.inner_text('#clipsBody')
    check('59.94 fps with audio is recognized and matches Panasonic', 'A011C001' in t1 and '59.94 fps' in t1)
    check('29.97 fps no-audio file named A011 is flagged for both fps and audio', 'A011C002: frame rate 29.97 fps, expected 59.94; no audio found, expected audio' in t1, t1[-300:])
    check('Canon MVI 29.97 fps with no audio passes', 'MVI_0001' in t1 and 'differ' in t1 and t1.count('differ') == 1)
    check('Save button says anyway when files differ', 'anyway' in pg.inner_text('#cdGo'))
    pg.click('#cdGo'); pg.wait_for_function('document.querySelector("#cdAgain")', timeout=120000)
    t2 = pg.inner_text('#clipsBody')
    check('saved clips keep source frame rate and audio', 'Every saved clip kept its source frame rate and audio.' in t2 and '3 of 3' in t2, t2[:200])
    b.close()
print(f'{4+1-len(fails)+0}/{5} checks' if False else ('FAILED: ' + ', '.join(fails) if fails else 'ALL PASSED')); sys.exit(1 if fails else 0)
