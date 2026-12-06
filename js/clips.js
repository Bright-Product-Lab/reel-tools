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

  // Plan: one entry per mark. Folders are the tagged players (or the category when nobody is tagged).
  function plan(){
    const out = [];
    (RBS.marker ? RBS.marker.clips() : []).forEach(c => c.marks.slice().sort((a, b) => a.start - b.start).forEach(m => {
      if(!(m.end > m.start)) return;
      const names = (m.players || []).map(p => safe(p.name)).filter(Boolean);
      const folders = names.length ? names : [safe(m.category) || 'Team'];
      const base = [names.join(' + ') || safe(m.category) || 'Team', safe(c.name), mmss(m.start)].filter(Boolean).join('_');
      out.push({c, m, folders, base});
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
    const p = plan(), n = counts(p), canDir = !!window.showDirectoryPicker, mime = pickMime(), PJ = RBS.project.get(), pjReady = RBS.project.ready();
    if(!n.marks){ body().innerHTML = '<p class="cd-big">There are no marks to cut yet.</p><button class="btn lime" id="cdGoMark">Back to Mark</button>'; $('cdGoMark').onclick = close; return; }
    const secs = Math.round(p.reduce((s, x) => s + (x.m.end - x.m.start), 0));
    body().innerHTML = `<p class="cd-big">${n.marks} mark${n.marks === 1 ? '' : 's'} become ${n.files} clip file${n.files === 1 ? '' : 's'}.</p>
      <ul class="cd-list"><li>Each clip is the part between In and Out, as its own ${mime.includes('webm') ? 'WebM' : 'MP4'} file.</li>
      <li>Each tagged player gets a copy in their own folder.</li>
      <li>It plays the footage once in real time: about ${Math.floor(secs / 60)} min ${secs % 60} s. Keep this tab in front.</li>
      <li>No look, text or effects are added. Your original footage is not touched.</li></ul>
      ${canDir ? (pjReady ? `<p class="cd-sub">Saves into ${esc(PJ.parentName)} › ${esc(PJ.rootName)} › Clips</p>` : '<p class="cd-sub">No project folder yet. It takes a minute and also stores where your footage is.</p>') : ''}
      ${mime.includes('webm') ? '<div class="notice warn" style="margin:0 0 12px"><span class="nd"></span><div class="nb"><b>This browser saves WebM, which Resolve may not open. Use Chrome for MP4.</b></div></div>' : ''}
      <button class="btn lime cd-go" id="cdGo">${canDir ? (pjReady ? 'Save clips' : 'Set up project first') : 'Save clips to Downloads'}</button>`;
    $('cdGo').onclick = () => { if(canDir && !pjReady){ box.hidden = true; RBS.project.open(() => { box.hidden = false; showIntro(); }); } else start(p, canDir); };
  }

  async function start(p, canDir){
    let root = null;
    if(canDir){
      root = await RBS.project.clipsHandle();
      if(!root){ RBS.toast('Reel Bin cannot open the Clips folder.', 'orange', {steps: ['Click Allow when the browser asks to edit the folder.', 'Still blocked: open Project and choose the folder again.'], fix: {label: 'Open Project', fn: () => { box.hidden = true; RBS.project.open(() => { box.hidden = false; showIntro(); }); }}}); return; }
    }
    cancelled = false; running = true;
    let saved = 0, failed = [], total = counts(p).files, fileNo = 0;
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
      ${failed.length ? `<div class="notice err" style="margin:0 0 12px"><span class="nd"></span><div class="nb"><b>${failed.length} could not be cut.</b><ol>${failed.slice(0, 5).map(f => `<li>${esc(f.base)}: ${esc(f.why)}</li>`).join('')}</ol></div></div>` : ''}
      <div class="ho-ans"><button class="btn lime" id="cdSend">Next: Send to Resolve ›</button><button class="btn ghost" id="cdAgain">${failed.length || stopped ? 'Try again' : 'Close'}</button></div>`;
    $('cdSend').onclick = () => { close(); RBS.go('handoff'); };
    $('cdAgain').onclick = () => failed.length || stopped ? showIntro() : close();
    RBS.emit('clips-saved', {saved, failed: failed.length});
  }

  function open(){ box.hidden = false; showIntro(); }
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !box.hidden && !running) close(); });
  RBS.clips = {open, plan, counts, safe, mmss};
})();
