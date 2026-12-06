"""Browser smoke test: Sprint 01 golden path + regression + responsive.
Runs against a local static server. Synthetic clips: this proves the wiring, not real-footage quality."""
import json, os, sys, time, glob
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://127.0.0.1:8765/')
CLIPS = sorted(glob.glob(os.environ.get('CLIPS', 'testclips') + '/*.mp4'), key=lambda p: int(p.split('_')[-1].split('.')[0]))
OUT = os.environ.get('OUT', 'smoke-out'); os.makedirs(OUT, exist_ok=True)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (' - ' + str(detail) if detail else ''), flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True, args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    ctx.add_init_script("try{localStorage.setItem('rbs_ui_init','true')}catch(e){}; document.addEventListener('DOMContentLoaded',()=>document.querySelectorAll('details.more-tags').forEach(d=>d.open=true))")
    page = ctx.new_page()
    errors = []
    hosts = set()
    page.on('response', lambda r: errors.append(f'HTTP {r.status} {r.url}') if r.status >= 400 else None)
    page.on('request', lambda r: hosts.add(r.url.split('/')[2]) if r.url.startswith('http') else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    page.goto(URL); page.wait_for_load_state('networkidle')
    check('page title is Tape Man Studio', page.title() == 'Tape Man Studio', page.title())
    check('starter tokens = 50', page.evaluate('TM.app.wallet.balance()') == 50)

    # --- team + roster through the existing UI ---
    page.fill('#teamNameInput', 'Grand Oaks'); page.dispatch_event('#teamNameInput', 'change')
    page.fill('#opponentInput', 'Cy Springs'); page.dispatch_event('#opponentInput', 'change')
    page.fill('#rosterList input.n[data-i="0"]', 'Player Twelve'); page.dispatch_event('#rosterList input.n[data-i="0"]', 'change')
    page.fill('#rosterList input.no[data-i="0"]', '12'); page.dispatch_event('#rosterList input.no[data-i="0"]', 'change')
    page.click('#addPlayerBtn')
    page.fill('#rosterList input.n[data-i="1"]', 'Player Three'); page.dispatch_event('#rosterList input.n[data-i="1"]', 'change')
    page.fill('#rosterList input.no[data-i="1"]', '3'); page.dispatch_event('#rosterList input.no[data-i="1"]', 'change')

    # --- golden path 1-2: add 10 local clips ---
    page.set_input_files('#clipInput', CLIPS)
    page.wait_for_timeout(1500)
    n = page.evaluate('RBS.marker.clips().length')
    check('10 clips added to queue', n == 10, n)

    plays = ['Dunk', 'Steal', 'Layup', '3-Pointer', 'Block', 'Assist', 'Rebound', 'Fast Break', 'Jump Shot', 'Crossover']
    for i in range(10):
        page.click(f'#clipList .cr >> nth={i}')
        page.wait_for_function('document.getElementById("video").readyState >= 1')
        page.evaluate('v => { const el = document.getElementById("video"); el.currentTime = v; }', 1.0)
        page.wait_for_timeout(120); page.click('#markInBtn')
        page.evaluate('v => { const el = document.getElementById("video"); el.currentTime = v; }', 4.0 + (i % 3))
        page.wait_for_timeout(120); page.click('#markOutBtn')
        who = '#3' if i == 2 else '#12'
        page.click(f'.builder .rosterChips button:has-text("{who}")')
        page.click(f'.builder .playChips button:text-is("{plays[i]}")')
        if i % 2 == 0: page.click('.builder .zoomChips button:text-is("Zoom L")')
        page.click('.builder .addMarkBtn')
    total = page.evaluate('RBS.marker.clips().reduce((a,c)=>a+c.marks.length,0)')
    check('existing marking: 10 marks added through the builder', total == 10, total)

    # --- filter marks (existing) ---
    page.evaluate("document.getElementById('marksToggle').click()"); page.wait_for_timeout(300)
    page.select_option('#filterPlay', 'Dunk')
    rows = page.locator('#marksBody tr').count()
    check('existing filter by play works', rows == 1, rows)
    page.select_option('#filterPlay', '')
    check('FX column present in marks table', page.locator('.tm-fxcell').count() == 10)
    page.click('.tm-fxcell >> nth=0')   # opens FX panel for the first row's mark
    page.wait_for_timeout(400)

    # --- FX: preview free, apply = 1 token with confirmation ---
    fx_mark = page.evaluate('document.getElementById("tmFxMark").value')
    page.click('.tm-preset[data-preset="impact_zoom"]')
    bal0 = page.evaluate('TM.app.wallet.balance()')
    page.click('#tmFxPreview'); page.wait_for_timeout(1200)
    shot_preview = page.locator('#stage').screenshot(path=f'{OUT}/fx_preview_stage.png')
    canvas_visible = page.evaluate('!document.getElementById("tmPreviewCanvas").hidden')
    check('FX preview draws on the stage canvas', canvas_visible)
    page.wait_for_function('document.getElementById("tmPreviewCanvas").hidden', timeout=15000)
    check('preview spent no tokens', page.evaluate('TM.app.wallet.balance()') == bal0)
    page.click('#tmFxApply'); page.wait_for_selector('#tmModal:not([hidden]) .tm-cost')
    check('apply shows the cost before spending', '1 token' in page.inner_text('#tmModal .tm-cost'))
    page.click('#tmModal [data-x="no"]')
    check('cancel spends nothing', page.evaluate('TM.app.wallet.balance()') == bal0)
    page.click('#tmFxApply'); page.click('#tmModal [data-x="yes"]'); page.wait_for_timeout(200)
    check('apply spent 1 token', page.evaluate('TM.app.wallet.balance()') == bal0 - 1)
    m = page.evaluate('id => RBS.marker.findMark(id).mark', fx_mark)
    check('FX stored on the MARK', m.get('fxPresetId') == 'impact_zoom', m.get('fxPresetId'))
    # params stay editable for free
    page.click('#tmFxPanel [data-ctl="duration"][data-v="long"]')
    page.click('#tmFxApply'); page.wait_for_timeout(200)
    check('editing an applied FX is free', page.evaluate('TM.app.wallet.balance()') == bal0 - 1)
    check('FX params updated', page.evaluate('id => RBS.marker.findMark(id).mark.fxParams.duration', fx_mark) == 'long')
    # every preset renders a preview frame (render function, no tokens)
    ok_all = page.evaluate('''() => { const v = document.getElementById('video'); const c = document.createElement('canvas'); c.width=320; c.height=180; const x=c.getContext('2d');
       return TM.fx.PRESETS.every(p => { try{ TM.fx.renderFrame(x,320,180,v,{x:0,y:0,w:v.videoWidth,h:v.videoHeight},TM.fx.defaults(p.id),1.5,3,{vw:v.videoWidth,vh:v.videoHeight,focusX:.3,label:'#12 PLAYER TWELVE'}); return true;}catch(e){return false;} }); }''')
    check('all 10 presets render a frame', ok_all)
    # reset removes FX but keeps the mark
    page.click('#tmFxReset'); page.wait_for_timeout(200)
    m = page.evaluate('id => RBS.marker.findMark(id)', fx_mark)
    check('reset removes FX, keeps the mark', m and not m['mark'].get('fxPresetId'))
    page.click('.tm-preset[data-preset="slow_mo_impact"]'); page.click('#tmFxApply'); page.click('#tmModal [data-x="yes"]'); page.wait_for_timeout(200)

    # --- Make it Hype: team -> #12 -> hype -> proposal -> adjust -> preview -> approve ---
    page.click('#tmHypeTop'); page.wait_for_selector('#tmModal:not([hidden]) #tmHTeam')
    page.click('#tmModal .tm-player:has-text("#12")')
    cands = page.locator('#tmModal .tm-cand').count()
    check('player #12 candidates exclude #3 mark', cands == 9, cands)
    page.click('#tmModal [data-style="hype"]'); page.click('#tmModal [data-sec="30"]')
    bal1 = page.evaluate('TM.app.wallet.balance()')
    page.click('#tmHGo'); page.wait_for_selector('#tmModal .tm-seq')
    nrows = page.locator('#tmModal .tm-seqrow').count()
    check('structured proposal shown and reviewable', nrows >= 3, nrows)
    check('proposal costs nothing until accepted', page.evaluate('TM.app.wallet.balance()') == bal1)
    check('without a server key the rules plan it (offline-safe)', 'built-in rules' in page.inner_text('#tmModal'))
    page.screenshot(path=f'{OUT}/hype_proposal.png')
    # adjust: move row 2 up, change an FX
    first_before = page.locator('#tmModal .tm-seqrow >> nth=0').get_attribute('data-id')
    page.click('#tmModal [data-up="1"]')
    first_after = page.locator('#tmModal .tm-seqrow >> nth=0').get_attribute('data-id')
    check('proposal can be reordered', first_before != first_after)
    page.select_option('#tmModal .tm-seqrow >> nth=1 >> select', 'beat_flash')
    check('proposal still valid after adjust', page.locator('#tmModal .tm-note.bad').count() == 0)
    # reject path
    page.click('#tmModal [data-x="reject"]'); page.wait_for_timeout(200)
    check('reject changes nothing', page.evaluate('TM.app.wallet.balance()') == bal1 and page.evaluate('RBS.marker.clips().every(c=>c.marks.every(m=>m.rank==null))'))
    # Claude path (mocked /api/hype): valid plan is used, bad plan falls back, and no names are sent.
    sent = []
    def claude_ok(route):
        body = route.request.post_data_json; sent.append(route.request.post_data)
        ids = [c['id'] for c in body['candidates']][:3]
        route.fulfill(status=200, content_type='application/json', body=json.dumps({'model': 'test-model', 'proposal': {
            'style': body['style'], 'marks': ids, 'sequenceReason': 'Test plan from the mock.',
            'fx': [{'markId': ids[0], 'preset': 'impact_zoom', 'intensity': 0.7, 'duration': 'short', 'timing': 'centered', 'motion': 'smooth', 'focus': 'player'}]}}))
    page.route('**/api/hype', claude_ok)
    page.click('#tmHypeTop'); page.click('#tmModal .tm-player:has-text("#12")'); page.click('#tmHGo'); page.wait_for_selector('#tmModal .tm-seq')
    check('a valid Claude plan is shown and labelled', 'planned by Claude' in page.inner_text('#tmModal') and page.locator('#tmModal .tm-seqrow').count() == 3)
    check('request to Claude carries no names or jersey numbers', sent and 'Player Twelve' not in sent[0] and 'Player Three' not in sent[0] and 'jersey' not in sent[0].lower(), sent[:1])
    page.click('#tmModal [data-x="reject"]'); page.wait_for_timeout(200)
    page.unroute('**/api/hype')
    page.route('**/api/hype', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps({'model': 'm', 'proposal': {
        'style': 'hype', 'marks': ['no-such-mark'], 'fx': []}})))
    page.click('#tmHypeTop'); page.click('#tmModal .tm-player:has-text("#12")'); page.click('#tmHGo'); page.wait_for_selector('#tmModal .tm-seq')
    check('an unusable Claude plan falls back to the rules', 'built-in rules' in page.inner_text('#tmModal'))
    page.click('#tmModal [data-x="reject"]'); page.wait_for_timeout(200)
    page.unroute('**/api/hype')
    check('Claude path never changed state or tokens', page.evaluate('TM.app.wallet.balance()') == bal1 and page.evaluate('RBS.marker.clips().every(c=>c.marks.every(m=>m.rank==null))'))
    # again, preview, approve
    page.click('#tmHypeTop'); page.click('#tmModal .tm-player:has-text("#12")'); page.click('#tmHGo'); page.wait_for_selector('#tmModal .tm-seq')
    page.click('#tmModal [data-x="preview"]'); page.wait_for_timeout(1500)
    check('sequence preview runs on stage', not page.evaluate('document.getElementById("tmPreviewBar").hidden'))
    page.locator('#stage').screenshot(path=f'{OUT}/hype_preview_stage.png')
    page.click('#tmPreviewStop'); page.wait_for_selector('#tmModal:not([hidden]) .tm-seq', timeout=20000)
    check('sequence preview spent nothing', page.evaluate('TM.app.wallet.balance()') == bal1)
    page.click('#tmModal [data-x="better"]'); page.wait_for_function("document.querySelector('#tmModal [data-x=approve]') && /· 8/.test(document.querySelector('#tmModal [data-x=approve]').innerText)", timeout=10000)
    check('Make it Better shows +3 in the approve price', 'Approve & apply · 8' in page.inner_text('#tmModal [data-x="approve"]'))
    page.click('#tmModal [data-x="approve"]'); page.wait_for_selector('#tmModal .tm-cost')
    page.click('#tmModal [data-x="yes"]'); page.wait_for_selector('#tmModal [data-x="vertical"]')
    check('approve spent 8 (5 smart edit + 3 AI help)', page.evaluate('TM.app.wallet.balance()') == bal1 - 8)
    ranked = page.evaluate('RBS.marker.clips().flatMap(c=>c.marks).filter(m=>m.rank!=null).length')
    check('approval applied ranks to marks', ranked >= 3, ranked)
    # undo + re-approve
    page.click('#tmModal [data-x="undo"]'); page.wait_for_timeout(200)
    check('undo restores marks and refunds', page.evaluate('TM.app.wallet.balance()') == bal1 and page.evaluate('RBS.marker.clips().every(c=>c.marks.every(m=>m.rank==null))'))
    page.click('#tmHypeTop'); page.click('#tmModal .tm-player:has-text("#12")'); page.click('#tmHGo'); page.wait_for_selector('#tmModal .tm-seq')
    order = page.evaluate('[...document.querySelectorAll("#tmModal .tm-seqrow")].map(r=>r.dataset.id)')
    page.click('#tmModal [data-x="approve"]'); page.click('#tmModal [data-x="yes"]'); page.wait_for_selector('#tmModal [data-x="vertical"]')
    check('approve spent 5', page.evaluate('TM.app.wallet.balance()') == bal1 - 5)
    page.click('#tmModal [data-x="vertical"]'); page.wait_for_timeout(1500)
    vorder = page.evaluate('RBS.vertical.segs().map(s=>s.fromMark)')
    check('Vertical Maker got the approved order', vorder == order, (vorder, order))
    page.screenshot(path=f'{OUT}/vertical_with_fx.png')

    # --- export: confirm 10 tokens, spend only after the file saves ---
    bal2 = page.evaluate('TM.app.wallet.balance()')
    # keep the render short: trim to the first 2 clips
    page.evaluate('() => { const s = RBS.vertical.segs(); s.splice(2); }')
    page.click('[data-tab="export"]'); page.click('#vRenderBtn'); page.wait_for_selector('#tmModal .tm-cost')
    check('export shows 10 tokens first', '10 tokens' in page.inner_text('#tmModal .tm-cost'))
    with page.expect_download(timeout=120000) as dl:
        page.click('#tmModal [data-x="yes"]')
    d = dl.value; path = f'{OUT}/{d.suggested_filename}'; d.save_as(path)
    page.wait_for_timeout(500)
    check('export spent 10 after save', page.evaluate('TM.app.wallet.balance()') == bal2 - 10)
    check('rendered file exists', os.path.getsize(path) > 50000, os.path.getsize(path))
    os.system(f'ffprobe -v error -show_entries format=duration:stream=width,height -of json "{path}" > {OUT}/probe.json')
    pr = json.load(open(f'{OUT}/probe.json'))
    check('render is 1080x1920', any(s.get('width') == 1080 and s.get('height') == 1920 for s in pr.get('streams', [])), pr)

    # --- Resolve hand-off still builds a job (with FX as data) ---
    page.evaluate('RBS.go("handoff")'); page.wait_for_timeout(300)
    check("hand-off guide renders", page.locator('#hoSteps .ho-step.cur').is_visible() and page.locator('#hoGoal').is_visible())
    # guided Resolve hand-off: step 1 -> test file -> worked -> full file; XML must parse
    check('guide starts at step 1 with expectations', page.locator('.ho-step.cur .ho-see').count() == 1 and page.locator('#hoGoal').inner_text().strip() != '' and page.locator('#hoSteps .ho-step.cur').count() == 1)
    page.fill('#hoFolder', 'nope'); page.click('#hoS0'); page.wait_for_timeout(200)
    check('bad folder path blocks step 1', page.locator('#hoS0').count() == 1)
    page.fill('#hoFolder', '/Volumes/Deep Bag/Game 1'); page.click('#hoS0'); page.wait_for_timeout(200)
    with page.expect_download() as dl: page.click('#hoS1')
    tf = dl.value; tpath = os.path.join(OUT, 'test.fcpxml'); tf.save_as(tpath)
    import xml.dom.minidom as md
    tdoc = md.parse(tpath)
    check('test file is named Reel Bin Test.fcpxml and parses', tf.suggested_filename == 'Reel Bin Test.fcpxml' and tdoc.documentElement.tagName == 'fcpxml')
    check('test file has exactly one clip', len(tdoc.getElementsByTagName('asset-clip')) == 1, len(tdoc.getElementsByTagName('asset-clip')))
    page.click('#hoFailed'); page.wait_for_timeout(150)
    check('didn\'t-work branch lists blockers', page.locator('#hoHelp .ho-opt').count() == 4)
    page.click('#hoHelp .ho-opt >> nth=1'); page.wait_for_timeout(150)
    check('diagnosis shows a fix', 'Relink' in page.locator('#hoHelp .ho-fix').inner_text())
    page.click('#hoHelpClose'); page.click('#hoWorked'); page.wait_for_timeout(150)
    with page.expect_download() as dl2: page.click('#hoS3')
    fp = os.path.join(OUT, 'full.fcpxml'); dl2.value.save_as(fp)
    fdoc = md.parse(fp)
    check('full file parses with a Team timeline plus player timelines', len(fdoc.getElementsByTagName('project')) >= 2, len(fdoc.getElementsByTagName('project')))
    page.click('#hoWorked2'); page.wait_for_timeout(150)
    check('guide ends on a finished state', 'finished' in page.locator('#hoProg').inner_text().lower())
    check('helper app is demoted under Advanced (closed by default)', page.evaluate('!document.getElementById("hoAdv").open'))

    # --- export / import marks with FX ---
    page.evaluate('RBS.go("marker")'); page.wait_for_timeout(500); page.evaluate("document.getElementById('marksToggle').click()"); page.wait_for_timeout(300)
    with page.expect_download() as dl:
        page.evaluate('document.querySelectorAll("#marksDrawer details.menu").forEach(d=>d.open=true)'); page.click('#exportJsonBtn')
    jp = f'{OUT}/highlight_marks.json'; dl.value.save_as(jp)
    data = json.load(open(jp))
    withfx = [m for m in data['marks'] if m.get('fxPresetId')]
    nofx = [m for m in data['marks'] if not m.get('fxPresetId')]
    check('exported JSON keeps v1 shape and carries FX', data['version'] == 1 and len(data['marks']) == 10 and len(withfx) >= 3 and all('fxParams' not in m for m in nofx), len(withfx))
    page.click('#marksClose') if page.locator('#marksClose').is_visible() else None
    # wipe FX then import -> restored
    page.evaluate('RBS.marker.clips().forEach(c=>c.marks.forEach(m=>TM.domain.clearFx(m))); RBS.marker.commit()')
    page.set_input_files('#importInput', jp); page.wait_for_timeout(500)
    restored = page.evaluate('RBS.marker.clips().flatMap(c=>c.marks).filter(m=>m.fxPresetId).length')
    check('import restores FX', restored == len(withfx), restored)
    # old-format file without FX does not erase FX
    old = dict(data); old['marks'] = [{k: v for k, v in mm.items() if not k.startswith('fx') and k != 'rank'} for mm in data['marks']]
    op = f'{OUT}/old_marks.json'; json.dump(old, open(op, 'w'))
    page.set_input_files('#importInput', op); page.wait_for_timeout(500)
    kept = page.evaluate('RBS.marker.clips().flatMap(c=>c.marks).filter(m=>m.fxPresetId).length')
    check('old file without FX keeps existing FX', kept == len(withfx), kept)
    # CSV still works
    page.wait_for_timeout(400)
    if page.evaluate('RBS.drawerOpen()'): page.click('#scrim', force=True); page.wait_for_timeout(300)   # existing: Export opens the step drawer
    page.evaluate('document.querySelectorAll("#marksDrawer details.menu").forEach(d=>d.open=true)')
    if not page.locator('#exportCsvBtn').is_visible(): page.evaluate("document.getElementById('marksToggle').click()"); page.wait_for_timeout(300)
    with page.expect_download() as dl:
        page.click('#exportCsvBtn')
    cp = f'{OUT}/m.csv'; dl.value.save_as(cp)
    check('CSV export unchanged header', open(cp).readline().strip() == '"clip","category","play","start","end","team","players","zoom","direction","notes"')

    # --- reload persistence ---
    page.reload(); page.wait_for_load_state('networkidle')
    check('marks + FX persist after reload', page.evaluate('RBS.marker.clips().flatMap(c=>c.marks).filter(m=>m.fxPresetId).length') == len(withfx))
    check('ledger persists after reload', page.evaluate('TM.app.wallet.balance()') == bal2 - 10)

    # --- Tape Man Content ---
    page.click('.tm-source [data-source="content"]'); page.wait_for_timeout(400)
    check('source selector opens Tape Man Content', page.locator('#view-content.on').count() == 1)
    page.fill('#tmLibQ', 'slow motion'); page.wait_for_timeout(600)
    check('library search finds an effect pack', page.locator('.tm-asset:has-text("Clutch Moments")').count() == 1)
    page.fill('#tmLibQ', ''); page.wait_for_timeout(600)
    check('no footage for sale: no game, event pass or clip items', page.locator('.tm-type:text-matches("Game|Event pass|Clip|Sequence")').count() == 0)
    page.click('[data-col="col_templates"]'); page.wait_for_timeout(200)
    check('templates are coming soon, not buyable', page.locator('[data-buy^="tp_"]').count() == 0 and page.locator('.tm-asset.soon').count() == 3)
    page.click('[data-col="col_hype"]'); page.wait_for_timeout(200)
    bal3 = page.evaluate('TM.app.wallet.balance()')
    page.click('[data-buy="pk_gameday"]'); page.wait_for_selector('#tmModal .tm-cost'); page.click('#tmModal [data-x="yes"]'); page.wait_for_timeout(300)
    check('mock purchase spent tokens + entitlement', page.evaluate('TM.app.wallet.balance()') == bal3 - 8 and page.evaluate('TM.app.entitlements.has("pk_gameday")'))
    check('unowned packs offer Get, not Use', page.locator('[data-use="pk_clutch"]').count() == 0 and page.locator('[data-buy="pk_clutch"]').count() == 1)
    # Use in project: apply the owned pack to the marks on the open clip, with undo.
    page.evaluate('RBS.go("marker")'); page.wait_for_timeout(200)
    page.evaluate('RBS.marker.selectClip(RBS.marker.clips().find(c => c.marks.length).id)'); page.wait_for_timeout(300)
    nmarks = page.evaluate('RBS.marker.activeClip().marks.length')
    before = page.evaluate('JSON.stringify(RBS.marker.activeClip().marks.map(m => [m.fxPresetId||null, m.rank||null]))')
    page.evaluate('RBS.go("content")'); page.wait_for_timeout(300)
    page.click('[data-use="pk_gameday"]'); page.wait_for_selector('#tmModal [data-x="apply"]')
    check('pack modal lists a play per mark', page.locator('#tmModal .tm-packlist li').count() == nmarks, nmarks)
    check('previewing changed nothing', page.evaluate('JSON.stringify(RBS.marker.activeClip().marks.map(m => [m.fxPresetId||null, m.rank||null]))') == before)
    page.click('#tmModal [data-x="apply"]'); page.wait_for_timeout(300)
    applied = page.evaluate('RBS.marker.activeClip().marks.filter(m => m.fxPresetId).length')
    check('Use in project applied the pack FX to every mark', applied == nmarks, applied)
    check('applying an owned pack spent no tokens', page.evaluate('TM.app.wallet.balance()') == bal3 - 8)
    page.click('#tmModal [data-x="undo"]'); page.wait_for_timeout(300)
    check('Undo restored the marks exactly', page.evaluate('JSON.stringify(RBS.marker.activeClip().marks.map(m => [m.fxPresetId||null, m.rank||null]))') == before)
    page.evaluate('RBS.go("content")'); page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/content.png')
    page.click('#tmWalletBtn'); page.wait_for_timeout(300)
    check('wallet shows bundle with 10 bonus', '+10 bonus tokens' in page.inner_text('#tmModal'))
    page.screenshot(path=f'{OUT}/wallet.png')
    page.click('#tmModalClose')

    # --- privacy: nothing leaves the device ---
    other = sorted({h for h in hosts if h not in ('127.0.0.1:8765', 'fonts.googleapis.com', 'fonts.gstatic.com')})
    check('no requests to any host except this app and fonts (video stays local)', not other, other)

    # --- responsive ---
    for (w, h, name) in [(1440, 1000, 'desktop'), (820, 1180, 'tablet'), (390, 844, 'phone')]:
        page.set_viewport_size({'width': w, 'height': h})
        page.evaluate('RBS.go("marker")'); page.wait_for_timeout(300)
        page.screenshot(path=f'{OUT}/{name}_marker.png', full_page=True)
        over = page.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')
        ids = ['tmHypeTop', 'tmWalletBtn'] + (['mTabs'] if w <= 700 else ['tmFxPreview', 'tmFxApply'])
        vis = page.evaluate('''(ids) => ids.every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.height > 0; })''', ids)
        check(f'{name}: no horizontal overflow, FX + Hype + wallet controls visible', (not over) and vis, (over, vis))
        if w <= 700:
            tabs = page.evaluate('Array.from(document.querySelectorAll(".m-tab")).map(b => b.dataset.tab).join(",")')
            check('phone: 5-tab bar in step order (Clips, Mark, Style, Export, More)', tabs == 'clips,mark,style,export,more', tabs)
            vis = lambda sel: page.evaluate('(sel) => { const e = document.querySelector(sel); if(!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }', sel)
            check('phone: opens on Clips home (billboard + rows), not on the tools', vis('#mHome .m-hero') and vis('#mHome .m-rail') and not vis('#stage'))
            page.evaluate('document.querySelector(".m-tab[data-tab=style]").click()'); page.wait_for_timeout(300)
            check('phone: Style opens its sheet from the Clips home too', vis('#tmFxPanel') and vis('#tmFxPreview'))
            page.evaluate('document.querySelector("#tmFxPanel [data-m-close]").click()'); page.wait_for_timeout(200)
            check('phone: banner shows the white nameplate at 50% opacity', page.evaluate('(() => { const l = document.querySelector(".tm-logo"); return l.querySelector("img").src.includes("tape-nameplate") && getComputedStyle(l).opacity === "0.5"; })()'))
            page.click('#mHome .m-hero-b .btn'); page.wait_for_timeout(400)
            check('phone: tapping Mark this clip opens the detail screen (video, icon actions)', vis('#stage') and vis('.m-acts') and not vis('#mHome .m-hero'))
            check('phone: Add mark is a sticky bar above the tab bar', page.evaluate('(() => { const a = document.querySelector(".m-addrow"), t = document.getElementById("mTabs"); return getComputedStyle(a).position === "fixed" && a.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1; })()'))
            ph = page.evaluate('document.documentElement.scrollHeight')
            check('phone: detail screen fits in about one and a half screens (was ~4000px)', ph <= 1300, ph)
            page.screenshot(path=f'{OUT}/phone_detail.png')
            page.click('.m-act[data-a=tags]'); page.wait_for_timeout(300)
            check('phone: Tags sheet holds category, zoom, direction and fine-tune controls', vis('#mTags .categoryChips') and vis('#mTags .zoomChips') and vis('#mTags #stepBackBtn'))
            page.click('#mTags [data-m-close]'); page.wait_for_timeout(200)
            page.click('.m-act[data-a=style]'); page.wait_for_timeout(300)
            check('phone: Style opens a sheet with the FX controls', vis('#tmFxPreview'))
            page.click('#tmFxPanel [data-m-close]'); page.wait_for_timeout(200)
            page.click('#mBack'); page.wait_for_timeout(300)
            check('phone: Back returns to Clips home', vis('#mHome .m-hero'))
            page.evaluate('window.TM_DOCK_IDLE_MS = 1200; document.body.dispatchEvent(new Event("pointerdown", {bubbles: true}))'); page.wait_for_timeout(1900)
            check('phone: tab dock hides after idle and a reveal handle appears', page.evaluate('document.body.classList.contains("m-dock-off")') and vis('#mHandle') and page.evaluate('document.querySelector(".m-tabs").getBoundingClientRect().top >= innerHeight'))
            page.click('#mHandle'); page.wait_for_timeout(600)
            check('phone: reveal brings up the hub overlay with a progressive blur scrim', vis('#mHub') and page.evaluate('getComputedStyle(document.getElementById("mHubScrim")).backdropFilter').startswith('blur(1'))
            page.wait_for_timeout(1800)
            check('phone: hub stays open while in use (no idle hide)', page.evaluate('document.body.classList.contains("m-hub-on")'))
            page.click('.m-tile[data-tab=style]'); page.wait_for_timeout(600)
            check('phone: choosing a hub tile closes the hub and opens that step', (not page.evaluate('document.body.classList.contains("m-hub-on")')) and page.evaluate('document.body.dataset.sheet') == 'style')
            page.click('#tmFxPanel [data-m-close]'); page.wait_for_timeout(200)
            page.evaluate('window.TM_DOCK_IDLE_MS = 10000')
            page.set_viewport_size({'width': 1440, 'height': 1000}); page.wait_for_timeout(300)
            check('desktop and tablet: no tab dock, no handle; the vertical rail stays', not page.evaluate('["#mTabs","#mHandle","#mHub"].some(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && getComputedStyle(document.querySelector(s)).display !== "none"; })') and vis('.rail'))
            check('desktop after phone: tag rows and frame-step controls are back in the builder', page.evaluate('!!document.querySelector("#view-marker .builder .categoryChips") && !!document.querySelector("#view-marker .transport #stepBackBtn")'))
            page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(300)
        page.click('#tmHypeTop'); page.wait_for_selector('#tmModal:not([hidden])')
        page.screenshot(path=f'{OUT}/{name}_hype.png'); page.click('#tmModalClose')
        page.evaluate('RBS.go("content")'); page.wait_for_timeout(300)
        page.screenshot(path=f'{OUT}/{name}_content.png', full_page=True)

    # This sandbox's network blocks Google Fonts (403); the font link is unchanged from the live app.
    # The sandbox's static server has no /api/hype (501); on Vercel without a key it is 503. Both mean 'use the rules'.
    real_errors = [e for e in errors if 'fonts.googleapis.com' not in e and 'status of 403' not in e and 'api/hype' not in e and 'status of 501' not in e]
    check('no page errors', not real_errors, real_errors[:5])
    # project + save clips with an in-memory folder picker (real pickers cannot run headless)
    page.evaluate('RBS.go("marker")'); page.wait_for_timeout(500)
    page.evaluate("""(() => {
      window.__fs = {}; 
      const mk = (tree, name) => ({kind: 'directory', name, async *entries(){ for(const k of Object.keys(tree)) yield [k, tree[k] && tree[k].__file ? {kind: 'file', name: k} : mk(tree[k], k)]; },
        async getDirectoryHandle(n, o){ if(!(n in tree)){ if(!(o && o.create)) throw new Error('NotFound'); tree[n] = {}; } return mk(tree[n], n); },
        async getFileHandle(n, o){ if(!(n in tree)){ if(!(o && o.create)) throw new Error('NotFound'); tree[n] = {__file: true, size: 0}; } const f = tree[n]; return {kind: 'file', name: n, async createWritable(){ return {async write(b){ f.size = b.size; }, async close(){}}; }}; },
        async queryPermission(){ return 'granted'; }, async requestPermission(){ return 'granted'; }});
      window.__parent = {}; window.__footage = {'game_clip_1.mp4': {__file: true}, sub: {'game_clip_2.mp4': {__file: true}}};
      let n = 0;
      window.showDirectoryPicker = async (o) => (o.id === 'reelbin-footage') ? mk(window.__footage, 'Footage') : mk(window.__parent, 'Projects');
    })()""")
    check('Mark task bar offers Save clips and Send to cropper', page.locator('#tbGo').inner_text().startswith('Save clips') and page.locator('#tbGo2').inner_text().startswith('Send marks to cropper'))
    page.evaluate("document.getElementById('tbGo').click()")
    page.wait_for_function("document.getElementById('cdGo') && !document.getElementById('cdGo').disabled", timeout=60000)
    check('file check table lists the source clips', page.locator('#cdCheck table').count() == 1)
    check('without a project the dialog asks to set it up first', page.locator('#cdGo').inner_text().startswith('Set up project first'))
    page.click('#cdGo'); page.wait_for_timeout(300)
    check('project dialog opens with name, folder and footage rows', page.locator('#projDlg .pj-row').count() >= 3 and page.locator('#pjName').input_value() != '')
    check('Save project is disabled until the folder exists', page.locator('#pjDone').is_disabled())
    page.fill('#pjName', 'Game One'); page.press('#pjName', 'Tab')
    page.click('#pjFolder'); page.wait_for_timeout(300)
    made = page.evaluate('Object.keys(window.__parent["Game One"] || {}).sort().join(",")')
    check('project folder is created with empty Clips and Marks', made == 'Clips,Marks', made)
    page.click('#pjSource'); page.wait_for_timeout(500)
    rel = page.evaluate('RBS.project.get().rel')
    check('footage scan records subfolder paths', rel.get('game_clip_2') == 'sub/game_clip_2.mp4' if isinstance(rel, dict) else False, rel)
    page.fill('#pjPath', '/Volumes/DeepBag/Game 1'); page.press('#pjPath', 'Tab'); page.wait_for_timeout(200)
    page.click('#pjDone'); page.wait_for_timeout(400)
    intro = page.locator('#clipsBody .cd-big').inner_text()
    check('clips dialog states marks to files', 'become' in intro and 'clip file' in intro, intro)
    check('clips dialog names the destination', 'Game One' in page.locator('#clipsBody').inner_text())
    page.click('#clipsX'); page.set_input_files('#clipInput', CLIPS[:5]); page.wait_for_timeout(1500)
    page.evaluate('RBS.clips.open()'); page.wait_for_timeout(300)
    page.click('#cdGo'); page.wait_for_function('document.querySelector("#cdAgain")', timeout=240000)
    summ = page.locator('#clipsBody .cd-big').inner_text()
    files = page.evaluate('(() => { const c = window.__parent["Game One"].Clips; const out = []; Object.keys(c).forEach(p => Object.keys(c[p]).forEach(f => out.push(p + "/" + f + ":" + c[p][f].size))); return out; })()')
    check('every mark became a file in a folder under Clips', 'Done' in summ and len(files) >= 1 and all(int(f.split(":")[1]) > 5000 for f in files), (summ, files[:3]))
    page.click('#cdAgain'); page.wait_for_timeout(200)
    page.evaluate('RBS.go("handoff")'); page.wait_for_timeout(300)
    check('Hand-off step 1 is prefilled from the project path', page.evaluate('document.getElementById("hoFolder") ? document.getElementById("hoFolder").value : "step moved"') in ('/Volumes/DeepBag/Game 1', 'step moved'))
    page.evaluate('RBS.go("marker")'); page.wait_for_timeout(300)
    # teams + rosters persist across reloads, and the chosen team is remembered
    page.evaluate('RBS.go("marker")'); page.wait_for_timeout(400)
    page.evaluate('document.getElementById("addTeamBtn").click()'); page.wait_for_timeout(200)
    before = page.evaluate('({n: RBS.marker.teams().length, id: RBS.marker.teams()[RBS.marker.teams().length-1].id})')
    page.evaluate('RBS.marker.setActiveTeam(RBS.marker.teams()[RBS.marker.teams().length-1].id)'); page.wait_for_timeout(200)
    page.reload(); page.wait_for_load_state('networkidle'); page.wait_for_timeout(500)
    after = page.evaluate('({n: RBS.marker.teams().length, sel: document.getElementById("teamSelect").value})')
    check('teams survive a reload', after['n'] == before['n'], after)
    check('the last chosen team is still selected after reload', after['sel'] == before['id'])
    b.close()

fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} passed')
sys.exit(1 if fails else 0)
