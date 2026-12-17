/* Save clips from marks: cuts every mark out of its source video and saves it as its own file,
   one copy in each tagged player's folder. Runs in this browser, in real time (a 6 s mark takes about 6 s),
   from the files already on this machine. Nothing uploads. No look or effects are baked in. */
(function(){
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/\s+/g, ' ').trim();
  const mmss = s => String(Math.floor(s / 60)).padStart(2, '0') + 'm' + String(Math.floor(s % 60)).padStart(2, '0') + 's';
  const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const pickMime = () => window.MediaRecorder ? (MIMES.find(m => MediaRecorder.isTypeSupported(m)) || '') : '';
  let cancelled = false, running = false;


  // ---------- file check: frame rate and audio ----------
  // Known cameras (from Rodney's footage notes). Anything else just reports what it finds.
  const RULES = [{re: /^MVI_/i, cam: 'Canon', fps: 59.94, audio: false, slow: true}, {re: /^A011/i, cam: 'Panasonic', fps: 59.94, audio: true}];
  const expectedFor = name => RULES.find(r => r.re.test(name)) || null;
  const STD = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
  const snap = f => { if(!f) return null; const n = STD.reduce((b, x) => Math.abs(x - f) < Math.abs(b - f) ? x : b, STD[0]); return Math.abs(n - f) / n < 0.03 ? n : Math.round(f * 100) / 100; };
  const fpsLabel = f => f == null ? 'unknown' : (Number.isInteger(f) ? f : f) + ' fps';
  // Plays the first moment of a file and measures the real frame spacing and whether audio is decoded.
  function probe(src){
    return new Promise(resolve => {
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src;
      const times = []; let t0 = 0, end = false;
      const finish = () => {
        if(end) return; end = true;
        const d = []; for(let i = 1; i < times.length; i++){ const x = times[i] - times[i - 1]; if(x > 0) d.push(x); }
        d.sort((a, b) => a - b);
        const med = d.length ? d[Math.floor(d.length / 2)] : 0;
        const audio = (v.webkitAudioDecodedByteCount || 0) > 0 ? true : (typeof v.mozHasAudio === 'boolean' ? v.mozHasAudio : ((v.webkitAudioDecodedByteCount === 0 && v.currentTime > 0.5) ? false : null));
        const dur = v.duration;
        try { v.pause(); } catch(e){} v.removeAttribute('src'); v.load();
        resolve({fps: med ? snap(1 / med) : null, audio, duration: isFinite(dur) ? dur : null});
      };
      v.addEventListener('error', () => { end = true; resolve({fps: null, audio: null, duration: null, error: true}); });
      v.addEventListener('loadeddata', () => {
        t0 = performance.now();
        if(v.requestVideoFrameCallback){
          const cb = (now, meta) => { times.push(meta.mediaTime); if(times.length >= 30 || performance.now() - t0 > 1500) finish(); else v.requestVideoFrameCallback(cb); };
          v.requestVideoFrameCallback(cb);
        }
        v.play().then(() => setTimeout(finish, 1800)).catch(finish);
      }, {once: true});
      setTimeout(finish, 6000);
    });
  }
  // Speed: Canon MVI_ files are stamped to play at half speed. Default them to normal (2x); anything else 1x.
  const SPEEDS = [[1, 'As shot'], [2, 'Normal (2x)'], [4, 'Fast (4x)']];
  const speedOf = c => c.speed != null ? c.speed : ((expectedFor(c.name) || {}).slow ? 2 : 1);
  const speedTag = sp => sp === 1 ? '' : '_' + (Math.round(sp * 100) / 100) + 'x';
  function sourcesWithMarks(){
    return (RBS.marker ? RBS.marker.clips() : []).filter(c => c.marks.some(m => m.end > m.start));
  }
  // Compare what was found with what the camera should give. Returns {ok, notes[]}
  function judge(name, p){
    const e = expectedFor(name), notes = [];
    if(p.error) notes.push('could not be read in this browser');
    if(e && p.fps && Math.abs(p.fps - e.fps) / e.fps > 0.02) notes.push(`frame rate ${fpsLabel(p.fps)}, expected ${e.fps}`);
    if(e && p.audio === false && e.audio) notes.push('no audio found, expected audio');
    if(e && p.audio === true && !e.audio) notes.push('has audio, expected none');
    if(!p.error && p.fps == null) notes.push('frame rate could not be measured');
    return {ok: !notes.length, notes};
  }
  async function checkFiles(onRow){
    const out = [];
    for(const c of sourcesWithMarks()){
      if(!c.file && !c.url){ out.push({name: c.name, missing: true, ok: false, notes: ['not loaded: drag the video in again']}); onRow(out); continue; }
      const src = c.file ? URL.createObjectURL(c.file) : c.url;
      const p = await probe(src); if(c.file) URL.revokeObjectURL(src);
      c.probe = p; const j = judge(c.name, p);
      out.push({name: c.name, p, e: expectedFor(c.name), ok: j.ok, notes: j.notes}); onRow(out);
    }
    return out;
  }
  const fmtAudio = a => a === true ? 'audio' : a === false ? 'no audio' : 'audio unknown';
  function speedSel(r){
    const c = (RBS.marker.clips().find(x => x.name === r.name)) || {}, cur = speedOf(c);
    return `<select class="cd-speed" data-clip="${esc(r.name)}" aria-label="Speed for ${esc(r.name)}">${SPEEDS.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select>${r.e && r.e.slow && cur === 1 ? ' <em>slow-mo</em>' : ''}`;
  }
  function tableHtml(rows, pending){
    return `<table class="cd-tbl"><thead><tr><th>Clip</th><th>Frame rate</th><th>Audio</th><th>Speed</th><th></th></tr></thead><tbody>${rows.map(r => {
      if(r.missing) return `<tr class="bad"><td>${esc(r.name)}</td><td colspan="3">not loaded</td><td>Drag the video in again</td></tr>`;
      const e = r.e;
      return `<tr class="${r.ok ? 'ok' : 'warn'}"><td>${esc(r.name)}</td><td>${fpsLabel(r.p.fps)}${e ? ` <em>expected ${e.fps}</em>` : ''}</td><td>${fmtAudio(r.p.audio)}${e ? ` <em>expected ${e.audio ? 'yes' : 'none'}</em>` : ''}</td><td>${speedSel(r)}</td><td>${r.ok ? '✓' : '!'}</td></tr>`;
    }).join('')}${pending ? '<tr><td colspan="5"><em>Checking…</em></td></tr>' : ''}</tbody></table>`;
  }

  // Plan: one entry per mark. Folders are the tagged players (or the category when nobody is tagged).
  function plan(){
    const out = [];
    (RBS.marker ? RBS.marker.clips() : []).forEach(c => c.marks.slice().sort((a, b) => a.start - b.start).forEach(m => {
      if(!(m.end > m.start)) return;
      const names = (m.players || []).map(p => safe(p.name)).filter(Boolean);
      const folders = names.length ? names : [safe(m.category) || 'Team'];
      const sp = speedOf(c), base = [names.join(' + ') || safe(m.category) || 'Team', safe(c.name), mmss(m.start)].filter(Boolean).join('_') + speedTag(sp);
      out.push({c, m, folders, base, speed: sp});
    }));
    return out;
  }
  const counts = p => ({marks: p.length, files: p.reduce((n, x) => n + x.folders.length, 0)});

  function recordOne(item, onTick){
    return new Promise((resolve, reject) => {
      const {c, m} = item, mime = pickMime();
      const v = document.createElement('video');
      const src = c.file ? URL.createObjectURL(c.file) : c.url;
      v.src = src; v.muted = true; v.playsInline = true; v.preload = 'auto';
      let rec, chunks = [], finished = false, raf = 0;
      const done = (err, blob) => { if(finished) return; finished = true; cancelAnimationFrame(raf); try { v.pause(); } catch(e){} v.removeAttribute('src'); v.load(); if(c.file) URL.revokeObjectURL(src); err ? reject(err) : resolve(blob); };
      v.addEventListener('error', () => done(new Error(c.file || c.url ? 'This browser cannot play ' + c.name + ' (media error ' + (v.error ? v.error.code : '?') + ')' : c.name + ' is not loaded. Drag the video in again.')));
      v.addEventListener('loadedmetadata', () => { v.currentTime = Math.max(0, m.start); }, {once: true});
      v.addEventListener('seeked', () => {
        const stream = v.captureStream ? v.captureStream() : v.mozCaptureStream ? v.mozCaptureStream() : null;
        if(!stream){ done(new Error('This browser cannot record video')); return; }
        rec = new MediaRecorder(stream, mime ? {mimeType: mime, videoBitsPerSecond: 16e6, audioBitsPerSecond: 192000} : {videoBitsPerSecond: 16e6});
        rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = () => done(null, new Blob(chunks, {type: (mime || 'video/webm').split(';')[0]}));
        rec.start(250);
        v.playbackRate = item.speed || 1;
        v.play().then(() => {
          const tick = () => {
            if(cancelled){ try { rec.stop(); } catch(e){} return; }
            const t = v.currentTime; onTick((t - m.start) / (m.end - m.start));
            if(t >= m.end - 0.02 || v.ended){ try { rec.stop(); } catch(e){} return; }
            raf = requestAnimationFrame(tick);
          };
          tick();
        }).catch(() => done(new Error('The browser blocked playback. Click Save clips again.')));
      }, {once: true});
    });
  }

  async function dirFor(root, name){ return root.getDirectoryHandle(name, {create: true}); }
  async function writeTo(dir, filename, blob){
    const fh = await dir.getFileHandle(filename, {create: true});
    const w = await fh.createWritable(); await w.write(blob); await w.close();
  }

  // ---------- dialog ----------
  const box = document.createElement('div');
  box.id = 'clipsDlg'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Save clips from marks');
  box.innerHTML = '<div class="hs-scrim" id="clipsScrim"></div><div class="hs-card cd-card"><div class="hs-h"><b>Save clips from marks</b><button class="btn sm icon ghost" id="clipsX" aria-label="Close">✕</button></div><div class="hs-b" id="clipsBody"></div></div>';
  document.body.appendChild(box);
  const body = () => $('clipsBody');
  function close(){ if(running){ cancelled = true; } box.hidden = true; }
  $('clipsX').addEventListener('click', close); $('clipsScrim').addEventListener('click', () => { if(!running) close(); });

  function showIntro(){
    const p = plan(), n = counts(p), canDir = !!window.showDirectoryPicker && !(RBS.project.get().skipFolder && !RBS.project.get().rootName), mime = pickMime(), PJ = RBS.project.get(), pjReady = RBS.project.ready();
    if(!n.marks){ body().innerHTML = '<p class="cd-big">There are no marks to cut yet.</p><button class="btn lime" id="cdGoMark">Back to Mark</button>'; $('cdGoMark').onclick = close; return; }
    const secs = Math.round(p.reduce((s, x) => s + (x.m.end - x.m.start) / (x.speed || 1), 0));
    body().innerHTML = `<p class="cd-big">${n.marks} mark${n.marks === 1 ? '' : 's'} become ${n.files} clip file${n.files === 1 ? '' : 's'}.</p>
      <ul class="cd-list"><li>Each clip is the part between In and Out, as its own ${mime.includes('webm') ? 'WebM' : 'MP4'} file.</li>
      <li>Each tagged player gets a copy in their own folder.</li>
      <li>It plays the footage once in real time: about ${Math.floor(secs / 60)} min ${secs % 60} s. Keep this tab in front.</li>
      <li>No look, text or effects are added. Your original footage is not touched.</li></ul>
      ${canDir ? (pjReady ? `<p class="cd-sub">Saves into ${esc(PJ.parentName)} › ${esc(PJ.rootName)} › Clips</p>` : '<p class="cd-sub">No project folder yet. It takes a minute and also stores where your footage is.</p>') : ''}
      ${mime.includes('webm') ? '<div class="notice warn" style="margin:0 0 12px"><span class="nd"></span><div class="nb"><b>This browser saves WebM, which Resolve may not open. Use Chrome for MP4.</b></div></div>' : ''}
      <div id="cdCheck"></div>
      <button class="btn lime cd-go" id="cdGo" disabled>Checking files…</button>`;
    const label = () => canDir ? (pjReady ? 'Save clips' : 'Set up project first') : 'Save clips to Downloads';
    let checked = false;
    checkFiles(rows => { if($('cdCheck')) $('cdCheck').innerHTML = tableHtml(rows, true); }).then(rows => {
      if(!$('cdCheck')) return; checked = true;
      const bad = rows.filter(r => !r.ok);
      $('cdCheck').innerHTML = tableHtml(rows, false) + (bad.length ? `<div class="notice warn" style="margin:10px 0 0"><span class="nd"></span><div class="nb"><b>${bad.length} of ${rows.length} source file${rows.length === 1 ? '' : 's'} differ from what the camera should give.</b><ol>${bad.slice(0, 4).map(r => `<li>${esc(r.name)}: ${esc(r.notes.join('; '))}</li>`).join('')}</ol></div></div>` : '');
      $('cdGo').disabled = false; $('cdGo').textContent = bad.length ? label() + ' anyway' : label();
    });
    $('cdCheck').addEventListener('change', e => {
      const sel = e.target.closest('.cd-speed'); if(!sel) return;
      const c = RBS.marker.clips().find(x => x.name === sel.dataset.clip); if(c) c.speed = +sel.value;
    });
    $('cdGo').onclick = () => { p.forEach(x => { x.speed = speedOf(x.c); x.base = x.base.replace(/_[\d.]+x$/, '') + speedTag(x.speed); }); if(canDir && !pjReady){ box.hidden = true; RBS.project.open(() => { box.hidden = false; showIntro(); }); } else start(p, canDir); };
  }

  async function start(p, canDir){
    let root = null;
    if(canDir){
      root = await RBS.project.clipsHandle();
      if(!root){ RBS.toast('Reel Bin cannot open the Clips folder.', 'orange', {steps: ['Click Allow when the browser asks to edit the folder.', 'Still blocked: open Project and choose the folder again.'], fix: {label: 'Open Project', fn: () => { box.hidden = true; RBS.project.open(() => { box.hidden = false; showIntro(); }); }}}); return; }
    }
    cancelled = false; running = true;
    let saved = 0, failed = [], checks = [], total = counts(p).files, fileNo = 0;
    const bar = () => `<div class="ho-meter" style="margin:10px 0"><i class="on" style="flex:${saved}"></i><i style="flex:${Math.max(0.0001, total - saved)}"></i></div>`;
    for(let i = 0; i < p.length && !cancelled; i++){
      const it = p[i];
      body().innerHTML = `<p class="cd-big">Cutting clip ${i + 1} of ${p.length}</p>${bar()}<p class="cd-sub">${esc(it.base)}</p><button class="btn ghost" id="cdStop">Stop</button>`;
      $('cdStop').onclick = () => { cancelled = true; };
      try {
        const blob = await recordOne(it, () => {});
        if(cancelled) break;
        if(!blob || blob.size < 2000) throw new Error('Empty clip');
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm', name = it.base + '.' + ext;
        try {
          const u = URL.createObjectURL(blob), op = await probe(u); URL.revokeObjectURL(u);
          const sp = it.c.probe || {}, issues = [];
          if(sp.audio === true && op.audio === false) issues.push('audio missing in the clip');
          if(sp.fps && op.fps && op.fps < sp.fps * 0.9) issues.push(`frame rate dropped to ${fpsLabel(op.fps)} from ${fpsLabel(sp.fps)}`);
          if(issues.length) checks.push({base: it.base, why: issues.join('; ')});
        } catch(e){}
        for(const f of it.folders){
          if(root){ await writeTo(await dirFor(root, f), name, blob); }
          else { await RBS.saveFile(f + '_' + name, blob, blob.type); await new Promise(r => setTimeout(r, 250)); }
          saved++;
        }
      } catch(e){ failed.push({base: it.base, why: e.message || String(e)}); }
    }
    running = false;
    const stopped = cancelled;
    body().innerHTML = `<p class="cd-big">${stopped ? 'Stopped.' : 'Done.'} ${saved} of ${total} clip file${total === 1 ? '' : 's'} saved${root ? ` in ${esc(RBS.project.get().rootName)} › Clips` : ' to Downloads'}.</p>
      ${root ? '<ul class="cd-list"><li>One folder per player, named for the player.</li><li>File names: player, clip, start time.</li></ul>' : ''}
      ${checks.length ? `<div class="notice warn" style="margin:0 0 12px"><span class="nd"></span><div class="nb"><b>${checks.length} clip${checks.length === 1 ? '' : 's'} saved but do not match the source.</b><ol>${checks.slice(0, 5).map(f => `<li>${esc(f.base)}: ${esc(f.why)}</li>`).join('')}</ol></div></div>` : (saved ? '<p class="cd-sub">Every saved clip kept its source frame rate and audio.</p>' : '')}
      ${failed.length ? `<div class="notice err" style="margin:0 0 12px"><span class="nd"></span><div class="nb"><b>${failed.length} could not be cut.</b><ol>${failed.slice(0, 5).map(f => `<li>${esc(f.base)}: ${esc(f.why)}</li>`).join('')}</ol></div></div>` : ''}
      <div class="ho-ans"><button class="btn lime" id="cdSend">Next: Send to Resolve ›</button><button class="btn ghost" id="cdAgain">${failed.length || stopped ? 'Try again' : 'Close'}</button></div>`;
    $('cdSend').onclick = () => { close(); RBS.go('handoff'); };
    $('cdAgain').onclick = () => failed.length || stopped ? showIntro() : close();
    RBS.emit('clips-saved', {saved, failed: failed.length});
  }

  function open(){ box.hidden = false; showIntro(); }
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !box.hidden && !running) close(); });
  RBS.clips = {open, plan, counts, safe, mmss, probe, judge, expectedFor, speedOf};
})();
