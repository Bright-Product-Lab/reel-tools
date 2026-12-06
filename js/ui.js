/* Shared UI: task bar (title + stepper + one primary action), notices (status/errors with fix + close),
   and one "How this works" sheet per screen. Status colors are only: green = done / next action,
   gold = needs attention, red = failed. */
(function(){
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const KIND = {lime: 'ok', ok: 'ok', orange: 'warn', warn: 'warn', red: 'err', err: 'err'};

  // ---------- notices ----------
  let timer = null;
  function notice(o){
    const el = $('notice'); if(!el) return;
    const kind = KIND[o.kind] || 'warn';
    clearTimeout(timer);
    el.className = 'notice ' + kind; el.hidden = false;
    el.innerHTML = `<span class="nd"></span><div class="nb"><b>${esc(o.text)}</b>${o.steps ? `<ol>${o.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>`
      + (o.fix ? `<button class="btn sm lime" id="noticeFix">${esc(o.fix.label)}</button>` : '')
      + `<button class="btn sm icon ghost" id="noticeX" aria-label="Dismiss">✕</button>`;
    $('noticeX').addEventListener('click', dismiss);
    if(o.fix) $('noticeFix').addEventListener('click', () => { dismiss(); o.fix.fn(); });
    if(o.ms || kind === 'ok') timer = setTimeout(dismiss, o.ms || 3500);
  }
  function dismiss(){ const el = $('notice'); if(el){ el.hidden = true; el.innerHTML = ''; } clearTimeout(timer); }
  // Every existing toast call now goes through the notice: gold and red stay until closed.
  RBS.toast = function(msg, kind, extra){ notice(Object.assign({text: msg, kind}, extra || {})); };
  document.addEventListener('keydown', e => { if(e.key === 'Escape'){ if(!$('helpSheet').hidden) closeHelp(); else dismiss(); } });

  // ---------- help sheet ----------
  const HELP = {
    marker: {t: 'Marking plays', s: [
      ['How it works', ['Load clips, play, press I and O to set a start and end, tag who and what, then Add mark.', 'Press 1–9 to toggle a player. Jersey color is the team; the number is the player.', 'Zoom, Direction and Note are under "More tags". They are optional.', 'Team vs. B-roll is tagged per mark, so one clip can hold both.']],
      ['Where your files are', ['Video never leaves your device. Marks re-attach to clips by file name.', 'Game date fills from the first clip’s file date. Edit it if it is off.']]]},
    vertical: {t: 'Framing for vertical', s: [
      ['How it works', ['Paused: drag the box to frame; scroll, pinch or drag the corner dot to zoom. Each change drops a ◆ keyframe.', 'Playing: drag to paint a path.', 'Clips play in the order listed. Use ▲▼ to reorder. Each keeps its own trim, keyframes and speed.']],
      ['Quality', ['9:16 from a 1920×1080 clip keeps about 32% of the width. Above 2.4× the result looks soft (red).', 'Track colors: ◆ Smooth, ◆ Sport, ◆ Movie, ● painted path.', 'Logo: PNG with transparency works best. It is baked into every clip.']]]},
    handoff: {t: 'Sending to DaVinci Resolve', s: [
      ['How it works', ['Reel Bin gives you a timeline file. You open it in Resolve with File › Import › Timeline. About 5 minutes, nothing to install.', 'You test with one clip first, then send everything.', 'The file carries trimmed clips and markers. It does not carry the look, vertical framing, name bug or render queue.', 'This route has been checked for file structure here but has not been through your Resolve yet. If a step looks different, tell Claude what you see.']],
      ['If something blocks you', ['Resolve asks to update: choose "Not now", or finish the update first. Version 21 or newer is fine.', 'Resolve shows a project list and the Import menu is greyed: open or create a project first.', 'Clips show red "Media Offline": right-click › Relink Selected Clips… and choose your footage folder.', 'Finder shortcut for the folder path: right-click the folder, hold Option, choose "Copy … as Pathname".', 'Fewer timelines than players: a player only gets a timeline if tagged on at least one mark.']],
      ['Advanced helper app', ['It builds the look, framing, name bug and render queue inside Resolve. It needs Resolve’s Workspace › Scripts menu. If Workspace has no Scripts item, skip it.', 'macOS may block the installer: System Settings › Privacy & Security › Open Anyway.']]]}
  };
  function openHelp(view){
    const h = HELP[view]; if(!h) return;
    $('helpTitle').textContent = h.t;
    $('helpBody').innerHTML = h.s.map(([t, l]) => `<h4>${esc(t)}</h4><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('');
    $('helpSheet').hidden = false; $('helpClose').focus();
  }
  function closeHelp(){ $('helpSheet').hidden = true; }
  const sheet = document.createElement('div');
  sheet.id = 'helpSheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'How this works');
  sheet.innerHTML = '<div class="hs-scrim" id="helpScrim"></div><div class="hs-card"><div class="hs-h"><b id="helpTitle"></b><button class="btn sm icon ghost" id="helpClose" aria-label="Close">✕</button></div><div class="hs-b" id="helpBody"></div></div>';
  document.body.appendChild(sheet);
  $('helpClose').addEventListener('click', closeHelp); $('helpScrim').addEventListener('click', closeHelp);

  // ---------- task bar ----------
  const STEPS = [['marker', 'Mark'], ['vertical', 'Frame', 'optional'], ['handoff', 'Send']];
  const counts = () => {
    const cl = RBS.marker ? RBS.marker.clips() : [];
    return {clips: cl.length, marks: cl.reduce((n, c) => n + c.marks.length, 0)};
  };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function render(){
    const v = RBS.currentView(), tb = $('taskbar');
    if(!STEPS.some(s => s[0] === v)){ tb.hidden = true; return; }
    tb.hidden = false;
    const c = counts(), idx = STEPS.findIndex(s => s[0] === v);
    const cfg = {
      marker: {t: 'Mark your plays', s: c.marks ? `${plural(c.marks, 'mark')} on ${plural(c.clips, 'clip')}` : (c.clips ? 'Set in and out, tag, Add mark' : 'Start by loading clips'),
        go: c.marks ? 'Save clips from marks' : (c.clips ? '' : 'Load clips'), act: () => c.marks ? RBS.clips.open() : $('clipInput').click(),
        go2: c.marks ? 'Send marks to cropper' : '', act2: () => $('sendToVerticalBtn').click()},
      vertical: {t: 'Frame for vertical (optional)', s: '', go: 'Next: Send to Resolve ›', act: () => RBS.go('handoff')},
      handoff: {t: 'Send to DaVinci Resolve', s: c.marks ? plural(c.marks, 'mark') : 'No marks yet', go: c.marks ? '' : 'Back to Mark', act: () => RBS.go('marker')}
    }[v];
    $('tbTitle').textContent = cfg.t; $('tbStatus').textContent = cfg.s;
    const go = $('tbGo'); go.hidden = !cfg.go; go.textContent = cfg.go; go.onclick = cfg.act;
    const go2 = $('tbGo2'); go2.hidden = !cfg.go2; go2.textContent = cfg.go2 || ''; go2.onclick = cfg.act2 || null;
    $('tbHelp').onclick = () => openHelp(v);
    const pj = $('tbProj'); if(pj){ pj.textContent = 'Project: ' + ((RBS.project && RBS.project.get().name) || 'not set'); pj.onclick = () => RBS.project.open(); }
    $('stepper').innerHTML = STEPS.map((s, i) => { const dn = i !== idx && s[0] === 'marker' && c.marks > 0; return `<button type="button" class="st ${dn ? 'done' : i === idx ? 'now' : ''}" data-v="${s[0]}"${i === idx ? ' aria-current="step"' : ''}><i>${dn ? '✓' : i + 1}</i>${s[1]}${s[2] ? `<em>${s[2]}</em>` : ''}</button>`; }).join('');
    $('stepper').querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => RBS.go(b.dataset.v)));
  }
  RBS.on('view', () => { dismiss(); render(); });
  RBS.on('marks-changed', render);
  RBS.on('clips-changed', render);
  setInterval(render, 1500);   // cheap guard for events not emitted (clip load/remove)
  // First visit: start with Team setup folded away so the screen opens on the task.
  try { if(!RBS.get('rbs_ui_init', false)){ const t = $('teamDrawerToggle'); if(t && t.getAttribute('aria-expanded') === 'true') t.click(); RBS.set('rbs_ui_init', true); } } catch(e){}
  RBS.ui = {notice, dismiss, openHelp, render};
  render();
})();
