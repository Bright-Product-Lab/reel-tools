/* Hand-off: send marks to a companion app (DaVinci Resolve today; more targets later).
   Send to DaVinci Resolve:
   Writes a job file (*.rbjob.lua: a plain Lua table, so Resolve's script reads it with dofile)
   holding the marks, players, look, per-format framing and render settings, then asks the Reel Bin Bridge
   helper (reelbin://) to move it into ~/Movies/Reel Bin Jobs and open Resolve.
   The helper then runs Workspace > Scripts > Reel Bin Import in Resolve, which builds the project. */
(function(){
  const $ = id => document.getElementById(id);
  const KEY = 'rbs_resolve_v1';
  const DEF = {folder: '', ext: '.MP4', out: '', lut: '/Volumes/DeepBag/Load Saver/Video/Ultra_Color_CandyMustache/02_Luts/Broadcast/Broadcast_01.cube', mix: 0.5, fps: '29.97', font: 'Oswald',
    size: 'hd', codec: 'h264', formats: {'16:9': true, '9:16': false, '4:3': false, '1:1': false}, render: {queue: true, start: false},
    opts: {team: true, players: true, markers: true, lut: true, title: true}};
  const OPT_LABEL = {team: 'Team timeline', players: 'Player timelines', markers: 'Markers', lut: 'Look', title: 'Name bug'};
  const FMT_LABEL = {'16:9': 'Wide 16:9', '9:16': 'Vertical 9:16', '4:3': 'Standard 4:3', '1:1': 'Square 1:1'};
  const FMT_AR = {'16:9': 16 / 9, '9:16': 9 / 16, '4:3': 4 / 3, '1:1': 1};
  // Pixel sizes: short side 1080 (HD) or 2160 (4K / UHD), even numbers.
  function dims(key, size){
    const short = size === '4k' ? 2160 : 1080, ar = FMT_AR[key];
    const ev = x => Math.round(x / 2) * 2;
    return ar >= 1 ? {w: ev(short * ar), h: short} : {w: short, h: ev(short / ar)};
  }
  const CODEC = {h264: {label: 'H.264', ext: 'mp4', fmt: 'mp4', match: 'H.264'}, h265: {label: 'H.265', ext: 'mp4', fmt: 'mp4', match: 'H.265'}, prores: {label: 'ProRes 422 HQ', ext: 'mov', fmt: 'mov', match: '422 HQ'}};
  let cfg = Object.assign({}, DEF, RBS.get(KEY, {}) || {});
  cfg.opts = Object.assign({}, DEF.opts, cfg.opts || {});
  cfg.formats = Object.assign({}, DEF.formats, cfg.formats || {});
  cfg.render = Object.assign({}, DEF.render, cfg.render || {});

  // ---------- Lua serializer (strings escaped; keys always bracketed) ----------
  function lstr(s){ return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/[\u0000-\u001f]/g, c => '\\' + c.charCodeAt(0)) + '"'; }
  function toLua(v, ind){
    ind = ind || '';
    if(v === null || v === undefined) return 'nil';
    if(typeof v === 'boolean') return v ? 'true' : 'false';
    if(typeof v === 'number') return isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : '0';
    if(typeof v === 'string') return lstr(v);
    if(Array.isArray(v)){
      if(v.every(x => typeof x === 'number')) return '{' + v.map(x => toLua(x)).join(',') + '}';
      return '{\n' + v.map(x => ind + '  ' + toLua(x, ind + '  ')).join(',\n') + '\n' + ind + '}';
    }
    return '{\n' + Object.keys(v).filter(k => v[k] !== undefined).map(k => ind + '  [' + lstr(k) + '] = ' + toLua(v[k], ind + '  ')).join(',\n') + '\n' + ind + '}';
  }

  // ---------- job ----------
  function allMarks(){
    const out = [];
    (RBS.marker ? RBS.marker.clips() : []).forEach(c => c.marks.forEach(m => out.push({c, m})));
    out.sort((a, b) => a.c.name < b.c.name ? -1 : a.c.name > b.c.name ? 1 : a.m.start - b.m.start);
    return out;
  }
  // Per-frame crop path for one mark in one output aspect: crop centre (0..1) and height fraction.
  function framing(c, m, fps, ar){
    const V = RBS.vertical;
    const vw = c.vw || 1920, vh = c.vh || 1080;
    let seg = V.segs().find(s => s.fromMark === m.id && s.vw);
    if(!seg){
      const pr = V.presets[m.zoom] || V.presets.Full;
      seg = {vw, vh, kfs: [], base: {cx: pr.cx, cy: .5, z: pr.z}, motion: 'smooth'};
    }
    const sample = t => {
      const st = V.evalCrop(seg, t), r = V.cropRect(seg, st, ar);
      return [(r.x + r.w / 2) / seg.vw, (r.y + r.h / 2) / seg.vh, r.h / seg.vh];
    };
    const step = 1 / fps, f = {step, cx: [], cy: [], hf: []};
    const n = seg.kfs.length ? Math.max(1, Math.round((m.end - m.start) * fps) + 1) : 1;
    for(let i = 0; i < n; i++){
      const s = sample(m.start + i * step);
      f.cx.push(s[0]); f.cy.push(s[1]); f.hf.push(s[2]);
    }
    return {frames: f, src: {w: seg.vw || vw, h: seg.vh || vh}, keyed: seg.kfs.length > 0};
  }
  const chosenFormats = () => Object.keys(FMT_LABEL).filter(k => cfg.formats[k]);
  function buildJob(){
    const list = allMarks();
    const fps = parseFloat(cfg.fps) || 29.97;
    const fmts = chosenFormats();
    let keyed = 0;
    const marks = list.map(({c, m}) => {
      const frames = {};
      let src = {w: c.vw || 1920, h: c.vh || 1080}, k = false;
      fmts.forEach(key => {
        // A format as wide as the clip shows the whole frame; anything narrower gets framed.
        if(Math.abs(FMT_AR[key] - src.w / src.h) < 0.02) return;
        const fr = framing(c, m, fps, FMT_AR[key]);
        frames[key] = fr.frames; src = fr.src; k = k || fr.keyed;
      });
      if(k) keyed++;
      return {id: m.id, clip: c.name, start: m.start, end: m.end, category: m.category || 'Team', team: m.team || '',
        players: (m.players || []).map(p => ({name: p.name, number: p.number || ''})), plays: m.plays || [], directions: m.directions || [],
        notes: m.notes || [], zoom: m.zoom || 'Full', src, frames,
        fx: (window.TM && TM.domain.getFx(m)) || undefined, rank: m.rank != null ? m.rank : undefined};
    });
    const codec = CODEC[cfg.codec] || CODEC.h264;
    const out = cfg.out || (cfg.folder.replace(/\/+$/, '') + '/Reel Bin Renders');
    return {job: {version: 2, created: new Date().toISOString(), app: 'reel-bin-studio-web', project: cfg.project, fps: cfg.fps,
      sourceFolder: cfg.folder.replace(/\/+$/, ''), lut: {path: cfg.lut, mix: cfg.mix}, font: cfg.font,
      formats: fmts.map(key => Object.assign({key, label: FMT_LABEL[key]}, dims(key, cfg.size))),
      render: {queue: !!cfg.render.queue, start: !!cfg.render.start, folder: out, format: codec.fmt, codecMatch: codec.match, codecLabel: codec.label},
      options: cfg.opts, marks}, keyed, count: marks.length};
  }

  // ---------- targets ----------
  // Each companion app is one entry. A new app = one more entry with its own settings panel and send().
  const TARGETS = [
    {id: 'resolve', name: 'DaVinci Resolve', blurb: 'Guided: timelines + markers, about 5 minutes', mark: 'DR', color: 'var(--orange)', live: true, bridge: true},
    {id: 'marks', name: 'Marks file', blurb: 'JSON + CSV for any tool or batch render', mark: '{ }', color: 'var(--teal)', live: true, bridge: false},
    {id: 'premiere', name: 'Adobe Premiere Pro', blurb: 'Planned: sequence via Premiere XML', mark: 'Pr', color: 'var(--fuchsia)', live: false,
      plan: 'Planned: a Premiere XML sequence per player with markers and in/out, imported through the same Bridge. Until then, use Marks file with the existing Premiere checklist.'},
    {id: 'finalcut', name: 'Final Cut Pro', blurb: 'Planned: FCPXML library', mark: 'FC', color: 'var(--lime)', live: false,
      plan: 'Planned: an FCPXML event with a project per player and keyworded markers.'},
    {id: 'cartcut', name: 'CartCut', blurb: 'Planned: timeline over its MCP link', mark: 'CC', color: 'var(--ink-3)', live: false,
      plan: 'Planned: build the timeline in CartCut through its MCP server, so Claude can keep editing it.'}
  ];
  let target = RBS.get('rbs_handoff_target', 'resolve') || 'resolve';
  const BKEY = 'rbs_bridge_v1';
  let bridge = Object.assign({downloaded: false, installed: false, access: false, tested: false}, RBS.get(BKEY, {}) || {});
  const bridgeReady = () => bridge.downloaded && bridge.installed && bridge.access && bridge.tested;

  function renderTargets(){
    const el = $('hoTargets'); if(!el) return; el.innerHTML = '';
    TARGETS.filter(t => t.live).forEach(t => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'tgt' + (t.id === target ? ' on' : '') + (t.live ? '' : ' planned');
      const chip = !t.live ? '<span class="chip k-grey">Planned</span>' : (t.bridge ? '<span class="chip k-lime">Timeline file</span>' : '<span class="chip k-lime">Ready</span>');
      b.innerHTML = `<span class="ti" style="background:${t.color}">${t.mark}</span><span class="tn"><b>${RBS.esc(t.name)}</b><small>${RBS.esc(t.blurb)}</small><span>${chip}</span></span>`;
      b.addEventListener('click', () => { target = t.id; RBS.set('rbs_handoff_target', target); renderAll(); });
      el.appendChild(b);
    });
  }
  function renderBridge(){
    const steps = [
      {k: 'downloaded', t: 'Download the Mac helper', d: 'reel-bin-resolve-bridge.zip', a: '<a class="btn sm teal" href="downloads/reel-bin-resolve-bridge.zip" download data-mark="downloaded">Download</a>'},
      {k: 'installed', t: 'Run the installer', d: 'Unzip, then double-click “Install Reel Bin Bridge.command”. macOS will probably say it can’t be opened: go to System Settings › Privacy & Security, scroll down, click “Open Anyway”. This is normal for apps outside the App Store.', a: '<button class="btn sm ghost" data-mark="installed">Done: Terminal said “Helper installed”</button>'},
      {k: 'access', t: 'Allow Accessibility', d: 'System Settings › Privacy & Security › Accessibility › add Reel Bin Bridge and switch it on. This is what lets the import start by itself in free Resolve.', a: '<button class="btn sm ghost" data-mark="access">Done</button>'},
      {k: 'tested', t: 'Test the connection', d: 'You should see a “Reel Bin Bridge is connected” notice. No notice after 10 seconds: check Accessibility is switched on, then press Test again.', a: '<a class="btn sm teal" href="reelbin://ping" id="hoPing">Test</a><button class="btn sm ghost" data-mark="tested">I saw it</button>'}
    ];
    $('hoBridgeSteps').innerHTML = steps.map((s, i) => `<div class="bstep${bridge[s.k] ? ' done' : ''}"><span class="bn">${i + 1}</span>
      <span class="bt"><b>${s.t}</b><small>${s.d}</small><span class="ba">${s.a}${bridge[s.k] ? `<button class="btn sm ghost" data-unmark="${s.k}">Undo</button>` : ''}</span></span></div>`).join('');
    $('hoBridgeSteps').querySelectorAll('[data-mark]').forEach(el => el.addEventListener('click', () => { bridge[el.dataset.mark] = true; RBS.set(BKEY, bridge); setTimeout(renderAll, el.tagName === 'A' ? 300 : 0); }));
    $('hoBridgeSteps').querySelectorAll('[data-unmark]').forEach(el => el.addEventListener('click', () => { bridge[el.dataset.unmark] = false; RBS.set(BKEY, bridge); renderAll(); }));
    const chip = $('hoBridgeChip');
    const n = ['downloaded', 'installed', 'access', 'tested'].filter(k => bridge[k]).length;
    chip.className = 'chip ' + (n === 4 ? 'k-lime' : n ? 'k-orange' : 'k-grey');
    chip.textContent = n === 4 ? 'Ready' : n ? n + ' of 4 done' : 'Not set up';
  }
  // ---------- guided timeline-file route (primary) ----------
  const GKEY = 'rbs_guide_v1';
  let guide = Object.assign({step: 0, done: {}, failed: ''}, RBS.get(GKEY, {}) || {});
  const saveGuide = () => RBS.set(GKEY, guide);
  const ghtml = (h) => h;
  function clipInfo(){
    const o = {};
    (RBS.marker ? RBS.marker.clips() : []).forEach(c => { o[c.name] = {fps: c.fps || null, duration: c.duration || c.dur || 0, w: c.vw || 1920, h: c.vh || 1080, fileName: (RBS.project && RBS.project.relPath(c.name)) || c.fileName || undefined}; });
    return o;
  }
  function fcpxmlInput(test){
    const list = allMarks().map(({c, m}) => ({clip: c.name, start: m.start, end: m.end, players: m.players || [], plays: m.plays || [], category: m.category || 'Team', notes: m.notes || []}));
    return {project: test ? 'Reel Bin Test' : (cfg.project || defaultProject()), folder: cfg.folder, fps: cfg.fps, ext: cfg.ext || '.MP4', size: cfg.size, clips: clipInfo(), marks: list, limit: test ? 1 : 0};
  }
  const stamp = () => { const d = new Date(), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
  function saveTimeline(test){
    readFields();
    if(!allMarks().length){ RBS.toast('There are no marks to send yet.', 'orange', {fix: {label: 'Go to Mark', fn: () => RBS.go('marker')}}); return false; }
    if(!cfg.folder.startsWith('/')){ RBS.toast('Reel Bin does not know where your footage is yet.', 'orange', {fix: {label: 'Go to step 1', fn: () => { guide.step = 0; saveGuide(); renderGuide(); }}}); return false; }
    saveCfg();
    const PJ = RBS.project && RBS.project.get(), miss = (PJ && PJ.missing) || [];
    if(miss.length){
      RBS.toast(`${miss.length} clip${miss.length === 1 ? ' was' : 's were'} not found in your footage folder, so Resolve will show ${miss.length === 1 ? 'it' : 'them'} offline: ${miss.slice(0, 3).join(', ')}${miss.length > 3 ? '…' : ''}`, 'orange', {steps: ['Open Project and pick the folder that holds these files (subfolders are searched).', 'Press Send again. The timeline file is still saved now; Resolve can relink offline clips with right-click › Relink Selected Clips.'], fix: {label: 'Open Project', fn: () => RBS.project.open()}});
    }
    const r = RBS.fcpxml.build(fcpxmlInput(test));
    RBS.saveFile(test ? 'Reel Bin Test.fcpxml' : `Reel Bin ${stamp()}.fcpxml`, r.xml, 'application/xml');
    lastBuild = r;
    return true;
  }
  let lastBuild = null;
  const GSTEPS = () => {
    const n = allMarks().length, full = RBS.fcpxml.build(fcpxmlInput(false));
    return [
      {t: 'Tell Reel Bin where your footage is', see: 'A folder path that starts with a slash, like /Volumes/DeepBag/Sports/Game 1.', done: 'The path is saved here.',
        blocks: ['The drive has to be plugged in and showing in Finder. If it is not, Resolve will show your clips as red “Media Offline” later. That is fixable (step 3) but easier to avoid.', 'Finder shortcut: right-click the folder, hold Option, choose “Copy … as Pathname”, paste below.', 'Your footage can be in subfolders. Reel Bin assumes the files sit directly in this folder; if not, Resolve’s Relink fixes it in one click.'],
        body: `<label class="mini" for="hoFolder">Source clips folder on your Mac</label><input class="inp" id="hoFolder" style="width:100%" value="${RBS.esc(cfg.folder || (RBS.project && RBS.project.get().sourcePath) || '')}" placeholder="/Volumes/DeepBag/Sports Video Archive/Game 1">
          <div class="grid2" style="margin-top:8px"><div><label class="mini" for="hoExt">Clip file type</label><select class="select" id="hoExt" style="width:100%">${['.MP4', '.MOV', '.MXF', '.mp4', '.mov'].map(e => `<option${(cfg.ext || '.MP4') === e ? ' selected' : ''}>${e}</option>`).join('')}</select></div>
          <div><label class="mini" for="hoFps">Timeline frame rate</label><select class="select" id="hoFps" style="width:100%">${['29.97', '59.94', '30', '60', '25', '24', '23.976'].map(e => `<option${cfg.fps === e ? ' selected' : ''}>${e}</option>`).join('')}</select></div></div>
          <button class="btn lime" id="hoS0" style="margin-top:10px">Save and continue</button>`, auto: () => cfg.folder.startsWith('/')},
      {t: 'Download the one-clip test file', see: 'A file named “Reel Bin Test.fcpxml” lands in your Downloads folder. Safari or Chrome may show a small download arrow.', done: 'The file is in Downloads.',
        blocks: ['No download appeared: allow downloads from this site in your browser, then press the button again.', 'You do not need to open the file by double-clicking. Resolve opens it in the next step.', 'Why a test first: if anything is off (a path, a version), you find out with one clip in a minute, not with 5 minutes of marks.'],
        body: `<button class="btn lime" id="hoS1">Download test file</button><p class="hint" style="margin-top:6px">Contains your first mark only, as a timeline named “Reel Bin Test”.</p>`},
      {t: 'Import the test file into Resolve', see: 'In Resolve: a timeline called “Reel Bin Test” appears in the Media Pool, and opens with one clip on it that has a colored marker.', done: 'You can see that timeline with one clip on it.',
        blocks: ['Resolve asks you to update: choose “Not now” or finish the update first. Version 21 or newer works. Do not import while an installer is running.', 'Resolve opens on the Project Manager (a list of projects, no editing page): double-click “Untitled Project” or press “New Project”, name it anything. File › Import stays greyed out until a project is open.', 'Menu path: File › Import › Timeline… (the one with an arrow, not “Import Media”). Pick “Reel Bin Test.fcpxml” from Downloads, click Open.', 'An import options box appears: leave the defaults and click OK.', 'The clip is red or says “Media Offline”: right-click it › Relink Selected Clips… › choose your source folder. Expected when the folder path or file type was a guess.', 'Resolve shows an error or an empty timeline: pick “It didn’t work” below and follow what it says.'],
        body: `<ol class="ho-ol"><li>Open Resolve and open or create a project.</li><li>Choose <b>File › Import › Timeline…</b></li><li>Pick <b>Reel Bin Test.fcpxml</b> from Downloads, then <b>Open</b> and <b>OK</b>.</li></ol>
          <div class="ho-ans"><button class="btn lime" id="hoWorked">It worked: I see the clip</button><button class="btn ghost" id="hoFailed">It didn’t work</button></div>`},
      {t: 'Download your full timeline file', see: `A file named “Reel Bin ${stamp()}.fcpxml” in Downloads.`, done: 'The file is in Downloads.',
        blocks: ['Anything unexpected here: no. This is the same step as before with all your marks.', 'Frame rate and look are not in this file. You apply those in Resolve (look: Color page).'],
        body: `<button class="btn lime" id="hoS3">Download ${full.marks} mark${full.marks === 1 ? '' : 's'} as ${full.timelines} timeline${full.timelines === 1 ? '' : 's'}</button>`},
      {t: 'Import it and check the result', see: `Resolve shows ${full.timelines} new timeline${full.timelines === 1 ? '' : 's'} in the Media Pool: “Team · all marks” first, then one per player. Each timeline plays your marks back to back.`, done: `You can open “Team · all marks” and it plays your ${full.marks} marks.`,
        blocks: ['Same menu as the test: File › Import › Timeline…', 'Timelines appear with names but red clips: Relink (right-click › Relink Selected Clips…) once on the whole Media Pool selection, not clip by clip.', 'Fewer timelines than expected: players only get a timeline if they are tagged on at least one mark.'],
        body: `<ol class="ho-ol"><li>Choose <b>File › Import › Timeline…</b> again with the new file.</li><li>Open <b>Team · all marks</b> and press Space to play.</li></ol>
          <div class="ho-ans"><button class="btn lime" id="hoWorked2">Done: it plays my marks</button><button class="btn ghost" id="hoFailed">It didn’t work</button></div>`},
      {t: 'You are done', see: 'Your marks are timelines in Resolve, trimmed and marked, ready for color, effects, titles and export.', done: 'Nothing left to do here.',
        blocks: ['Want the look, vertical framing, name bug and render queue built for you? That is the helper app under Advanced. It needs Resolve’s Scripts menu, which free Resolve 21 may not have.'],
        body: `<button class="btn ghost" id="hoRestart">Start over</button>`}
    ];
  };
  function renderGuide(){
    const steps = GSTEPS(), n = steps.length;
    if(!steps[guide.step]) guide.step = 0;
    const cur = guide.step;
    $('hoProg').textContent = cur >= n - 1 ? 'Finished' : `Step ${cur + 1} of ${n - 1}`;
    $('hoProg').className = 'chip ' + (cur >= n - 1 ? 'k-lime' : 'k-grey');
    const nm = allMarks().length, full = RBS.fcpxml.build(fcpxmlInput(false));
    $('hoGoal').textContent = nm ? `Resolve shows ${full.timelines} timeline${full.timelines === 1 ? '' : 's'} (Team, then each player) and each one plays your ${nm} mark${nm === 1 ? '' : 's'}.` : 'Add marks in Mark first. Then come back here.';
    $('hoMeter').innerHTML = steps.slice(0, n - 1).map((s, i) => `<i class="${i < cur ? 'on' : i === cur ? 'now' : ''}"></i>`).join('');
    $('hoSteps').innerHTML = steps.map((s, i) => {
      const state = i < cur ? 'done' : i === cur ? 'cur' : 'next';
      const head = `<span class="bn">${i < cur ? '✓' : i + 1}</span><span class="bt"><b>${RBS.esc(s.t)}</b>`;
      if(state !== 'cur') return `<div class="bstep ho-step ${state}">${head}</span></div>`;
      return `<div class="bstep ho-step cur">${head}
        <div class="ho-see"><small>You’ll see</small><span>${RBS.esc(s.see)}</span></div>
        <div class="ho-body">${s.body}</div>
        ${i > 0 ? '<button class="btn sm ghost ho-back" id="hoBack">Back</button>' : ''}</span></div>`;
    }).join('');
    const go = (d) => { guide.step = Math.max(0, Math.min(n - 1, guide.step + d)); guide.failed = ''; saveGuide(); renderGuide(); };
    const on = (id, fn) => { const el = $(id); if(el) el.addEventListener('click', fn); };
    on('hoBack', () => go(-1));
    on('hoS0', () => { readHoFields(); if(!cfg.folder.startsWith('/')){ RBS.toast('That is not a folder path. It must start with a slash.', 'orange', {steps: ['In Finder, right-click your footage folder.', 'Hold Option and choose “Copy … as Pathname”.', 'Paste it into the box.']}); $('hoFolder').focus(); return; } saveCfg(); go(1); });
    on('hoS1', () => { if(saveTimeline(true)) go(1); });
    on('hoS3', () => { if(saveTimeline(false)) go(1); });
    on('hoWorked', () => go(1));
    on('hoWorked2', () => { RBS.emit('step-done', {step: 'handoff', next: null}); go(1); });
    on('hoMarksFile', () => { if(!allMarks().length){ RBS.toast('There are no marks to download yet.', 'orange', {fix: {label: 'Go to Mark', fn: () => RBS.go('marker')}}); return; } $('exportJsonBtn').click(); setTimeout(() => $('exportCsvBtn').click(), 300); });
    on('hoRestart', () => { guide.step = 0; guide.failed = ''; saveGuide(); renderGuide(); });
    on('hoFailed', () => { guide.failed = 'start'; saveGuide(); renderHelp(); });
    ['hoFolder', 'hoExt', 'hoFps'].forEach(id => { const el = $(id); if(el) el.addEventListener('change', readHoFields); });
    renderHelp();
  }
  function readHoFields(){
    const f = $('hoFolder'), e = $('hoExt'), p = $('hoFps');
    if(f){ cfg.folder = clean(f.value); $('rsFolder').value = cfg.folder; if(RBS.project) RBS.project.update({sourcePath: cfg.folder}); }
    if(e) cfg.ext = e.value;
    if(p){ cfg.fps = p.value; $('rsFps').value = cfg.fps; }
    saveCfg();
  }
  const HELP = {
    start: {q: 'What did you see in Resolve?', opts: [
      ['grey', 'The Import menu is greyed out, or I only see a list of projects', 'Resolve needs an open project first. | In the project list, double-click “Untitled Project” or press New Project. | Choose File › Import › Timeline… again.'],
      ['red', 'The clip is there but red, or says Media Offline', 'The timeline imported; Resolve just cannot find the video. | Select the clip, right-click › Relink Selected Clips… | Choose the folder with your footage. | Still red: go back to step 1 and check the folder path and file type.'],
      ['err', 'Resolve showed an error, or the timeline is empty', 'Resolve menu › About DaVinci Resolve: older than 18 may reject this file. | On 18 or newer, copy the exact error text and send it to Claude. | Meanwhile use the Marks file option on the left.'],
      ['none', 'Nothing happened after I picked the file', 'Look in the Media Pool (top left) for “Reel Bin Test”. | Not there: File › Import › Timeline… again and pick the .fcpxml file, not a video. | Still missing: use the Marks file option.']]}
  };
  function renderHelp(){
    const box = $('hoHelp');
    if(!guide.failed){ box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `<b>${HELP.start.q}</b><div class="ho-opts">${HELP.start.opts.map((o, i) => `<button class="cp ho-opt${guide.failed === 'o' + i ? ' on' : ''}" data-o="${i}">${RBS.esc(o[1])}</button>`).join('')}</div>${guide.failed.startsWith('o') ? `<div class="ho-fix"><ol>${HELP.start.opts[+guide.failed.slice(1)][2].split(' | ').map(x => `<li>${RBS.esc(x)}</li>`).join('')}</ol></div>` : ''}<button class="btn sm ghost" id="hoHelpClose">Close</button>`;
    box.querySelectorAll('[data-o]').forEach(b => b.addEventListener('click', () => { guide.failed = 'o' + b.dataset.o; saveGuide(); renderHelp(); }));
    $('hoHelpClose').addEventListener('click', () => { guide.failed = ''; saveGuide(); renderHelp(); });
  }

  function renderAll(){
    target = 'resolve';
    const t = TARGETS[0];
    renderTargets(); renderBridge();
    document.querySelectorAll('#view-handoff [data-for]').forEach(el => { el.hidden = !(el.dataset.for === t.id || (el.dataset.for === 'planned' && !t.live)); });
    $('hoPlannedText').textContent = t.plan || '';
    $('hoSettingsTitle').textContent = t.name + ' settings';
    $('hoSettingsCard').hidden = t.id === 'resolve';
    $('hoSendCard').hidden = t.id === 'resolve';
    const go = $('rsGo');
    go.disabled = !t.live;
    go.textContent = t.live ? 'Download marks' : 'Coming later';
    if(t.id === 'resolve'){ renderOpts(); refreshSummary(); renderGuide(); $('rsSpec2').textContent = $('rsSpec').textContent; }
    else $('rsSpec').textContent = t.id === 'marks' ? 'highlight_marks.json · highlight_marks.csv' : '';
  }

  // ---------- Resolve settings ----------
  function defaultProject(){
    const t = RBS.marker && RBS.marker.team();
    const d = t && t.gameDate ? new Date(t.gameDate) : new Date();
    const ds = isNaN(d) ? '' : d.toISOString().slice(0, 10);
    return ['Reel Bin', t && t.name, t && t.opponent ? 'vs ' + t.opponent : '', ds].filter(Boolean).join(' · ');
  }
  function chipRow(el, keys, label, isOn, toggle){
    el.innerHTML = '';
    keys.forEach(k => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'cp' + (isOn(k) ? ' on' : '');
      b.textContent = (isOn(k) ? '✓ ' : '') + label[k];
      b.addEventListener('click', () => { toggle(k); renderOpts(); saveCfg(); });
      el.appendChild(b);
    });
  }
  function renderSpec(){
    const fm = chosenFormats(), c = CODEC[$('rsCodec').value] || CODEC.h264, size = $('rsSize').value, fps = $('rsFps').value;
    $('rsSpec').textContent = fm.length ? fm.map(k => { const d = dims(k, size); return `${k} ${d.w}×${d.h}`; }).join(' · ') + ` · ${fps} fps · ${c.label} .${c.ext}` : 'Pick at least one format';
  }
  function renderOpts(){
    chipRow($('rsFormats'), Object.keys(FMT_LABEL), FMT_LABEL, k => cfg.formats[k], k => { cfg.formats[k] = !cfg.formats[k]; });
    chipRow($('rsRender'), ['queue', 'start'], {queue: 'Add render jobs to the queue', start: 'Start rendering when built'}, k => cfg.render[k],
      k => { cfg.render[k] = !cfg.render[k]; if(k === 'start' && cfg.render.start) cfg.render.queue = true; if(k === 'queue' && !cfg.render.queue) cfg.render.start = false; });
    chipRow($('rsOpts'), Object.keys(OPT_LABEL), OPT_LABEL, k => cfg.opts[k], k => { cfg.opts[k] = !cfg.opts[k]; });
    renderSpec();
  }
  function refreshSummary(){
    const list = allMarks(), count = list.length;
    const players = new Set(); list.forEach(({m}) => (m.players || []).forEach(p => players.add(p.name)));
    const keyed = list.filter(({m}) => RBS.vertical.segs().some(s => s.fromMark === m.id && s.kfs.length)).length;
    $('resolveSummary').innerHTML = count ? `<b>${count}</b> marks · <b>${players.size}</b> player${players.size === 1 ? '' : 's'} · <b>${keyed}</b> with keyframes` : 'No marks yet';
  }
  function loadFields(){
    if(!cfg.folder && RBS.project && RBS.project.get().sourcePath) cfg.folder = RBS.project.get().sourcePath;
    $('rsProject').value = cfg.project && cfg.projectFor === defaultProject() ? cfg.project : defaultProject();
    $('rsFolder').value = cfg.folder; $('rsLut').value = cfg.lut; $('rsMix').value = cfg.mix; $('rsMixRead').textContent = Math.round(cfg.mix * 100) + '%';
    $('rsFps').value = cfg.fps; $('rsFont').value = cfg.font; $('rsSize').value = cfg.size; $('rsCodec').value = cfg.codec; $('rsOut').value = cfg.out || '';
  }
  const clean = v => v.trim().replace(/^['"]|['"]$/g, '');
  function readFields(){
    cfg.project = $('rsProject').value.trim() || defaultProject(); cfg.projectFor = defaultProject();
    cfg.folder = clean($('rsFolder').value); cfg.lut = clean($('rsLut').value); cfg.out = clean($('rsOut').value);
    cfg.mix = parseFloat($('rsMix').value); cfg.fps = $('rsFps').value; cfg.font = $('rsFont').value.trim() || 'Oswald';
    cfg.size = $('rsSize').value; cfg.codec = $('rsCodec').value;
  }
  function saveCfg(){
    RBS.set(KEY, {folder: cfg.folder, ext: cfg.ext, out: cfg.out, lut: cfg.lut, mix: cfg.mix, fps: cfg.fps, font: cfg.font, size: cfg.size, codec: cfg.codec,
      formats: cfg.formats, render: cfg.render, opts: cfg.opts});
  }
  $('rsMix').addEventListener('input', e => { $('rsMixRead').textContent = Math.round(e.target.value * 100) + '%'; });
  ['rsSize', 'rsCodec', 'rsFps'].forEach(id => $(id).addEventListener('change', renderSpec));
  ['rsFolder', 'rsLut', 'rsMix', 'rsFps', 'rsFont', 'rsSize', 'rsCodec', 'rsOut'].forEach(id => $(id).addEventListener('change', () => { readFields(); saveCfg(); }));

  // ---------- send ----------
  function sendResolve(){
    readFields();
    if(!allMarks().length){ RBS.toast('Add some marks first', 'orange'); return; }
    if(!cfg.folder.startsWith('/')){ RBS.toast('Paste the full source folder path from Finder (it starts with /)', 'orange'); $('rsFolder').focus(); return; }
    if(!chosenFormats().length){ RBS.toast('Pick at least one format', 'orange'); return; }
    saveCfg();
    const {job, count} = buildJob();
    const d = new Date(), pad = x => String(x).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const name = `reelbin_${stamp}.rbjob.lua`;
    RBS.saveFile(name, '-- Reel Bin job for DaVinci Resolve. Run: Workspace > Scripts > Reel Bin Import\nreturn ' + toLua(job) + '\n', 'text/plain');
    const link = $('rsOpen');
    link.href = 'reelbin://open?target=resolve&job=' + encodeURIComponent(name);
    link.hidden = false;
    setTimeout(() => link.click(), 400);    // hands the job to Reel Bin Bridge (browser asks the first time)
    RBS.toast(bridgeReady() ? `Job with ${count} marks sent. Resolve is opening…` : `Job downloaded. Finish the helper setup above so Resolve opens by itself.`, bridgeReady() ? 'lime' : 'orange');
  }
  $('rsGoResolve').addEventListener('click', sendResolve);
  $('rsGo').addEventListener('click', () => {
    if(target === 'marks'){
      if(!allMarks().length){ RBS.toast('Add some marks first', 'orange'); return; }
      document.getElementById('exportJsonBtn').click();
      setTimeout(() => document.getElementById('exportCsvBtn').click(), 300);
    }
  });
  function openHandoff(fromVertical){
    target = 'resolve';
    if(fromVertical){ const vk = RBS.vertical.format().key; if(FMT_LABEL[vk]) cfg.formats[vk] = true; }
    RBS.go('handoff');
  }
  $('sendToResolveBtn').addEventListener('click', () => openHandoff(false));
  $('saveClipsBtn').addEventListener('click', () => RBS.clips.open());
  $('vSendToResolveBtn').addEventListener('click', () => openHandoff(true));
  RBS.on('view', id => { if(id === 'handoff'){ loadFields(); renderAll(); } });
  RBS.on('marks-changed', () => { if(RBS.currentView() === 'handoff') refreshSummary(); });
  RBS.on('status', () => {});
  loadFields(); renderAll();
  RBS.handoff = {buildJob, toLua, targets: TARGETS, fcpxmlInput};
})();
