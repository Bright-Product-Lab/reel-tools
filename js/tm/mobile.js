/* Phone layer (<= 700px), modelled on the Netflix mobile pattern.
   Browse first (Clips = home rows), open a clip to get a detail screen with one big primary button
   and a row of icon actions; everything secondary lives in a sheet.
   Step order on a phone: Clips → Mark → Style → Export, then More.
   Pure presentation: it owns no data and calls the same handlers as the desktop UI. */
(function(){
  const $ = id => document.getElementById(id);
  const mq = window.matchMedia('(max-width:700px)');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const fmt = t => { t = Math.max(0, +t || 0); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); };
  const ICON = {
    clips: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M8 5v4M13 5v4M18 5v4"/>',
    mark: '<path d="M5 3h14v18l-7-4.5L5 21z"/><path d="M9 8h6"/>',
    style: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    export: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    in: '<path d="M5 4v16"/><path d="M9 12h10"/><path d="m15 8 4 4-4 4"/>',
    out: '<path d="M19 4v16"/><path d="M15 12H5"/><path d="m9 8-4 4 4 4"/>',
    tags: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    marks: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    play: '<path d="M7 4.5v15l13-7.5z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="m15 5-7 7 7 7"/>'
  };
  const svg = (k, cls) => `<svg class="${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const TABS = [{id: 'clips', label: 'Clips'}, {id: 'mark', label: 'Mark'}, {id: 'style', label: 'Style'}, {id: 'export', label: 'Export'}, {id: 'more', label: 'More'}];
  const SHEETS = {style: 'tmFxPanel', team: 'teamDrawer', more: 'mMore', tags: 'mTags'};
  const TITLES = {style: 'Style a play', team: 'Team and roster', more: 'More', tags: 'Tags and fine tune'};
  let nextTab = null, homeFilter = 'all', built = false, moved = [];

  /* ---------- phone-only DOM moves (restored when the screen widens) ---------- */
  function moveTo(node, target){
    if(!node || node.dataset.mHome) return;
    const ph = document.createComment('m'); node.replaceWith(ph); node.dataset.mHome = '1';
    moved.push({node, ph}); target.appendChild(node);
  }
  function toPhone(){
    if(moved.length) return;
    const body = $('mTagBody'), fine = $('mFine');
    document.querySelectorAll('#view-marker .builder .brow.m-sec').forEach(r => moveTo(r, body));
    ['stepBackBtn', 'stepFwdBtn', 'inZeroBtn', 'outEndBtn', 'speedSelect'].forEach(id => moveTo($(id), fine));
  }
  function toDesktop(){
    while(moved.length){ const {node, ph} = moved.pop(); ph.replaceWith(node); delete node.dataset.mHome; }
  }

  /* ---------- thumbnails: one frame from each clip, made on the phone, never uploaded ---------- */
  const thumbs = new Map(), asked = new Set(), queue = []; let busy = false;
  function thumb(c){
    if(!c.url) return null;
    const k = c.id + '|' + c.url;
    if(thumbs.has(k)) return thumbs.get(k) === 'x' ? null : thumbs.get(k);
    if(!asked.has(k)){ asked.add(k); queue.push({c, k}); pump(); }
    return null;
  }
  function pump(){
    if(busy || !queue.length) return;
    busy = true;
    const {c, k} = queue.shift(), v = document.createElement('video');
    let fin = false;
    const done = val => {
      if(fin) return; fin = true; clearTimeout(t);
      thumbs.set(k, val || 'x'); v.removeAttribute('src'); try{ v.load(); }catch(e){}
      busy = false; scheduleHome(); pump();
    };
    const t = setTimeout(() => done(null), 8000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadedmetadata = () => { const d = v.duration || 1; try{ v.currentTime = Math.min(Math.max(.1, d * .3), Math.max(.1, d - .1)); }catch(e){ done(null); } };
    v.onseeked = () => {
      try{
        const cv = document.createElement('canvas'), w = 360, h = Math.round(w * 9 / 16);
        cv.width = w; cv.height = h;
        const vw = v.videoWidth || 16, vh = v.videoHeight || 9, s = Math.max(w / vw, h / vh);
        cv.getContext('2d').drawImage(v, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
        done(cv.toDataURL('image/jpeg', .62));
      }catch(e){ done(null); }
    };
    v.onerror = () => done(null);
    v.src = c.url;
  }

  /* ---------- Clips home: filter chips, billboard, rows ---------- */
  const clipsNow = () => (window.RBS && RBS.marker && RBS.marker.clips && RBS.marker.clips()) || [];
  const meta = c => [c.duration != null ? fmt(c.duration) : '', c.marks.length ? c.marks.length + (c.marks.length === 1 ? ' mark' : ' marks') : 'No marks yet'].filter(Boolean).join(' · ');
  function poster(c, big){
    const u = thumb(c);
    return `<span class="m-poster${u ? '' : ' nt'}${big ? ' big' : ''}"${u ? ` style="background-image:url(${u})"` : ''}>${c.marks.length ? `<i class="m-n">${c.marks.length}</i>` : ''}${c.duration != null && !big ? `<em class="m-dur">${fmt(c.duration)}</em>` : ''}</span>`;
  }
  const card = (c, active) => `<button type="button" class="m-card${active ? ' on' : ''}" data-id="${esc(c.id)}">${poster(c)}<b>${esc(c.name)}</b></button>`;
  const addCard = `<label class="m-card add" for="clipInput">${svg('plus')}<b>Add clips</b></label>`;
  function renderHome(){
    const host = $('mHome'); if(!host) return;
    const list = clipsNow(), act = (RBS.marker.activeClip && RBS.marker.activeClip()) || null;
    const todo = list.filter(c => !c.marks.length), done = list.filter(c => c.marks.length);
    const chip = (id, label, n) => `<button type="button" class="m-chip${homeFilter === id ? ' on' : ''}" data-f="${id}">${label}${n != null ? ` <span>${n}</span>` : ''}</button>`;
    if(!list.length){
      host.innerHTML = `<div class="m-empty"><span class="m-empty-ic">${svg('clips')}</span><b>Add your game clips</b><p>They stay on your phone. Nothing uploads.</p><label class="btn lime m-big" for="clipInput">${svg('plus')} Add clips</label></div>`;
      return;
    }
    const pick = todo[0] || act || list[0];
    let html = `<div class="m-chips">${chip('all', 'All', list.length)}${chip('todo', 'To mark', todo.length)}${chip('done', 'Marked', done.length)}</div>`;
    if(homeFilter === 'all'){
      html += `<div class="m-hero" data-id="${esc(pick.id)}">${poster(pick, true)}<span class="m-hero-t"><small>${todo[0] ? 'Up next' : 'Continue'}</small><b>${esc(pick.name)}</b><em>${esc(meta(pick))}</em></span></div>
        <div class="m-hero-b"><button type="button" class="btn lime m-big" data-id="${esc(pick.id)}">${svg('play')} Mark this clip</button><label class="btn m-ibtn" for="clipInput" aria-label="Add clips">${svg('plus')}</label></div>`;
      if(todo.length) html += `<section class="m-row-s"><h3>To mark <span>${todo.length}</span></h3><div class="m-rail">${todo.map(c => card(c, act && c.id === act.id)).join('')}${addCard}</div></section>`;
      if(done.length) html += `<section class="m-row-s"><h3>Marked <span>${done.length}</span></h3><div class="m-rail">${done.map(c => card(c, act && c.id === act.id)).join('')}</div></section>`;
    }else{
      const sub = homeFilter === 'todo' ? todo : done;
      html += sub.length ? `<div class="m-grid">${sub.map(c => card(c, act && c.id === act.id)).join('')}</div>` : `<p class="m-none">${homeFilter === 'todo' ? 'Every clip has marks.' : 'No marked clips yet.'}</p>`;
    }
    host.innerHTML = html;
  }
  let rq = 0; function scheduleHome(){ clearTimeout(rq); rq = setTimeout(() => { renderHome(); sync(); }, 40); }

  /* ---------- build ---------- */
  function build(){
    const rows = document.querySelectorAll('#view-marker .builder .brow');
    rows.forEach(r => { r.classList.add(r.querySelector('.rosterChips') ? 'm-roster' : r.querySelector('.playChips') ? 'm-play' : 'm-sec'); });
    const mt = document.querySelector('#view-marker .more-tags'); if(mt) mt.open = true;
    document.querySelector('#view-marker .builder .addMarkBtn').parentElement.classList.add('m-addrow');

    const view = $('view-marker'), gp = view.querySelector('.mk .gp'), stage = $('stage');
    view.insertAdjacentHTML('afterbegin', '<div id="mHome" aria-label="Clips"></div>');
    gp.insertAdjacentHTML('afterbegin', `<div class="m-top"><button type="button" class="m-back" id="mBack">${svg('back')}<span>Clips</span></button><span class="m-meta" id="mMeta"></span></div>`);
    stage.insertAdjacentHTML('beforeend', `<button type="button" class="m-fs" id="mFs" aria-label="Fullscreen edit">${svg('full')}</button>`);
    const act = (k, label) => `<button type="button" class="m-act" data-a="${k}">${svg(k === 'in' || k === 'out' || k === 'tags' || k === 'marks' || k === 'style' ? k : 'mark')}<b class="m-badge" hidden></b><span>${label}</span></button>`;
    $('markInBtn').closest('.transport').insertAdjacentHTML('afterend', `<div class="m-acts">${act('in', 'Set in')}${act('out', 'Set out')}${act('tags', 'Tags')}${act('marks', 'Marks')}${act('style', 'Style')}</div>`);

    document.body.insertAdjacentHTML('beforeend', `
      <div class="gp m-sheet" id="mTags"><div class="m-tagbody" id="mTagBody"></div><div class="m-fineh">Fine tune</div><div class="m-fine" id="mFine"></div></div>
      <div class="gp m-sheet" id="mMore"><div class="m-list">
        <button class="m-row" data-m="team"><b>Team and roster</b><i>›</i></button>
        <button class="m-row" data-m="marks"><b>All marks</b><span class="mono" id="mMarkCount">0</span><i>›</i></button>
        <button class="m-row" data-m="content"><b>Tape Man Content</b><i>›</i></button>
        <button class="m-row" data-m="handoff"><b>Hand-off to Resolve</b><span class="m-free">free</span><i>›</i></button>
        <button class="m-row" data-m="wallet"><b>Tokens</b><span class="mono" id="mTokens"></span><i>›</i></button>
        <div class="m-split"></div>
        <button class="m-row" data-m="backup"><b>Back up</b><i>›</i></button>
        <button class="m-row" data-m="restore"><b>Restore</b><i>›</i></button>
        <p class="m-note" id="mSaved"></p>
      </div></div>`);
    Object.keys(SHEETS).forEach(k => {
      const el = $(SHEETS[k]); if(!el) return;
      el.classList.add('m-sheet');
      el.insertAdjacentHTML('afterbegin', `<div class="m-sheet-h"><span class="m-grab"></span><b>${TITLES[k]}</b><button type="button" class="btn m-done" data-m-close>Done</button></div>`);
    });
    document.body.insertAdjacentHTML('beforeend', `<div class="m-scrim" id="mScrim"></div>
      <nav class="m-tabs" id="mTabs" aria-label="Steps">${TABS.map(t => `<button type="button" class="m-tab" data-tab="${t.id}" aria-label="${t.label}"><span class="m-ic">${svg(t.id)}<b class="m-badge" hidden></b></span><span class="m-lb">${t.label}</span></button>`).join('')}</nav>`);

    document.body.insertAdjacentHTML('beforeend', `<div class="m-hubscrim" id="mHubScrim"></div>
      <div class="m-hub" id="mHub" role="dialog" aria-label="Steps" aria-hidden="true"><div class="m-hub-grab" id="mHubGrab"></div>
        <div class="m-hub-grid">${TABS.map(t => `<button type="button" class="m-tile" data-tab="${t.id}">${svg(t.id)}<b class="m-badge" hidden></b><span>${t.label}</span></button>`).join('')}</div></div>
      <button type="button" class="m-handle" id="mHandle" aria-label="Show steps" aria-expanded="false"><span class="m-hbar"></span></button>`);
    $('mScrim').onclick = closeSheet;
    $('mHubScrim').onclick = () => hub(false);
    $('mHub').querySelectorAll('.m-tile').forEach(b => b.onclick = () => { const id = b.dataset.tab; hub(false); tab(id); });
    drag($('mHandle'), false); drag($('mHubGrab'), true);
    ['pointerdown', 'touchstart', 'keydown', 'scroll', 'input'].forEach(ev => addEventListener(ev, () => { if(!document.body.classList.contains('m-dock-off')) poke(); }, {passive: true, capture: true}));
    document.querySelectorAll('[data-m-close]').forEach(b => b.onclick = closeSheet);
    document.querySelectorAll('.m-tab').forEach(b => b.onclick = () => tab(b.dataset.tab));
    $('mMore').querySelectorAll('[data-m]').forEach(b => b.onclick = () => more(b.dataset.m));
    $('mBack').onclick = showHome;
    $('mFs').onclick = () => $('fsEnterBtn').click();
    document.querySelector('.m-acts').addEventListener('click', e => {
      const b = e.target.closest('.m-act'); if(!b) return;
      ({in: () => $('markInBtn').click(), out: () => $('markOutBtn').click(), tags: () => openSheet('tags'), marks: () => $('marksToggle').click(), style: () => openSheet('style')})[b.dataset.a]();
    });
    $('mHome').addEventListener('click', e => {
      const f = e.target.closest('.m-chip'); if(f){ homeFilter = f.dataset.f; renderHome(); return; }
      const c = e.target.closest('[data-id]'); if(c) openClip(c.dataset.id);
    });
    document.addEventListener('keydown', e => { if(e.key !== 'Escape') return; if(hubP > 0){ hub(false); } else if(document.body.dataset.sheet){ closeSheet(); } });
    RBS.on('view', () => { closeSheet(); sync(); });
    RBS.on('tm-fx-open', () => { if(mq.matches) openSheet('style'); });
    RBS.on('step-done', ({next}) => { nextTab = next === 'vertical' ? 'export' : next === 'marker' ? 'clips' : null; sync(); });
    RBS.on('marks-changed', scheduleHome);
    const watch = (id, fn) => { const e = $(id); if(e) new MutationObserver(fn).observe(e, {childList: true, characterData: true, subtree: true}); };
    watch('clipList', scheduleHome); watch('queueCount', sync); watch('markCount', sync); watch('tmWalletBtn', sync); watch('saveChip', sync);
    watch('pendingIn', sync); watch('pendingOut', sync); watch('clipTitle', sync);
    mq.addEventListener('change', onMq);
    built = true; document.body.dataset.mscreen = 'home';
    onMq(); renderHome();
  }
  function onMq(){ closeSheet(); setP(0); document.body.classList.remove('m-dock-off'); if(mq.matches){ toPhone(); poke(); } else{ clearTimeout(idleT); toDesktop(); } sync(); }

  /* ---------- dock: hides after 10 s idle, reveal handle brings up the hub overlay ---------- */
  const IDLE_MS = () => window.TM_DOCK_IDLE_MS || 10000;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let idleT = 0, hubP = 0, raf = 0;
  function poke(){ clearTimeout(idleT); if(mq.matches) idleT = setTimeout(hideDock, IDLE_MS()); }
  function hideDock(){
    if(!mq.matches) return;
    if(document.body.dataset.sheet || hubP > 0){ poke(); return; }
    document.body.classList.add('m-dock-off'); sync();
  }
  function showDock(){ document.body.classList.remove('m-dock-off'); poke(); sync(); }
  function setP(v){
    hubP = Math.max(0, Math.min(1, v));
    document.body.style.setProperty('--p', hubP.toFixed(3));
    document.body.classList.toggle('m-hub-on', hubP > 0);
    $('mHub').setAttribute('aria-hidden', hubP > .5 ? 'false' : 'true');
    $('mHandle').setAttribute('aria-expanded', hubP > .5 ? 'true' : 'false');
  }
  function tween(to){
    cancelAnimationFrame(raf);
    if(reduce.matches){ setP(to); return; }
    const from = hubP, t0 = performance.now(), dur = 300 * Math.max(.3, Math.abs(to - from));
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); setP(from + (to - from) * e); if(k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  function hub(open){
    if(!mq.matches) return;
    if(open){ closeSheet(); clearTimeout(idleT); tween(1); const on = $('mHub').querySelector('.m-tile.on') || $('mHub').querySelector('.m-tile'); setTimeout(() => on && on.focus({preventScroll: true}), 320); }
    else{ tween(0); poke(); if(document.activeElement && $('mHub').contains(document.activeElement)) document.activeElement.blur(); }
  }
  // Drag to reveal / dismiss: the blur and the tray follow the finger (progress 0..1), release snaps.
  function drag(el, closing){
    let y0 = 0, p0 = 0, moved = false, id = null;
    el.addEventListener('pointerdown', e => { id = e.pointerId; y0 = e.clientY; p0 = hubP; moved = false; el.setPointerCapture(id); cancelAnimationFrame(raf); clearTimeout(idleT); });
    el.addEventListener('pointermove', e => {
      if(id !== e.pointerId) return;
      const dy = y0 - e.clientY; if(Math.abs(dy) > 6) moved = true;
      if(moved) setP(p0 + dy / 200);
    });
    const end = e => {
      if(id !== e.pointerId) return; id = null;
      if(!moved) hub(!closing); else if(hubP > .4) { clearTimeout(idleT); tween(1); } else hub(false);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  /* ---------- navigation ---------- */
  function showHome(){ closeSheet(); document.body.dataset.mscreen = 'home'; if(RBS.currentView() !== 'marker') RBS.go('marker'); renderHome(); window.scrollTo(0, 0); sync(); }
  function showMark(){ closeSheet(); document.body.dataset.mscreen = 'mark'; if(RBS.currentView() !== 'marker') RBS.go('marker'); window.scrollTo(0, 0); sync(); }
  function openClip(id){ RBS.marker.selectClip(id); showMark(); }
  function openSheet(name){
    if(!mq.matches) return;
    const el = $(SHEETS[name]); if(!el) return;
    if(el.classList.contains('collapsed')) el.classList.remove('collapsed');
    document.body.dataset.sheet = name; sync();
    el.scrollTop = 0;
  }
  function closeSheet(){ delete document.body.dataset.sheet; sync(); }
  function tab(id){
    const cur = document.body.dataset.sheet;
    if(id === 'clips'){ showHome(); return; }
    if(id === 'mark'){ if(RBS.marker.activeClip && RBS.marker.activeClip()) showMark(); else showHome(); return; }
    if(id === 'export'){ closeSheet(); RBS.go('vertical'); sync(); return; }
    if(cur === id){ closeSheet(); return; }
    if(id === 'style' && RBS.currentView() !== 'marker') RBS.go('marker');
    openSheet(id);
  }
  function more(what){
    if(what === 'team'){ openSheet('team'); return; }
    closeSheet();
    if(what === 'marks'){ if(RBS.currentView() !== 'marker') RBS.go('marker'); $('marksToggle').click(); }
    else if(what === 'content'){ RBS.go('content'); }
    else if(what === 'handoff'){ RBS.go('handoff'); }
    else if(what === 'wallet'){ $('tmWalletBtn').click(); }
    else if(what === 'backup'){ $('backupBtn').click(); }
    else if(what === 'restore'){ $('restoreInput').click(); }
  }

  function sync(){
    if(!built) return;
    const sheet = document.body.dataset.sheet || '', view = RBS.currentView(), scr = document.body.dataset.mscreen;
    document.body.dataset.mview = view;
    const active = sheet === 'team' ? 'more' : sheet === 'tags' ? 'mark'
      : sheet || (view === 'marker' ? (scr === 'home' ? 'clips' : 'mark') : view === 'vertical' ? 'export' : 'more');
    document.querySelectorAll('.m-tab').forEach(b => {
      b.classList.toggle('on', b.dataset.tab === active);
      b.classList.toggle('nx', b.dataset.tab === nextTab && b.dataset.tab !== active);
      if(b.dataset.tab === active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('.m-tile').forEach(b => b.classList.toggle('on', b.dataset.tab === active));
    const clips = clipsNow(), n = clips.length;
    document.querySelectorAll('.m-tab[data-tab="clips"] .m-badge, .m-tile[data-tab="clips"] .m-badge').forEach(cb => { cb.textContent = n; cb.hidden = !(n > 0); });
    const hd = $('mHandle'); if(hd) hd.setAttribute('aria-label', 'Show steps, now on ' + active);
    const ac = RBS.marker.activeClip && RBS.marker.activeClip();
    const mt = $('mMeta'); if(mt) mt.textContent = ac ? meta(ac) : '';
    const mb = document.querySelector('.m-act[data-a="marks"] .m-badge'), tot = ($('markCount') || {}).textContent || '0';
    if(mb){ mb.textContent = tot; mb.hidden = !(+tot > 0); }
    const pin = ($('pendingIn') || {}).textContent, pout = ($('pendingOut') || {}).textContent;
    const ai = document.querySelector('.m-act[data-a="in"]'), ao = document.querySelector('.m-act[data-a="out"]');
    if(ai) ai.classList.toggle('set', pin && pin !== '—');
    if(ao) ao.classList.toggle('set', pout && pout !== '—');
    const mc = $('mMarkCount'); if(mc) mc.textContent = tot;
    const tk = $('mTokens'); if(tk && $('tmWalletBtn')) tk.textContent = ($('tmWalletBtn').textContent || '').replace(/\s*tokens\s*$/, '').trim();
    const sv = $('mSaved'); if(sv && $('saveChip')) sv.textContent = $('saveChip').textContent;
    document.body.classList.toggle('m-sheet-open', !!sheet);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(build, 0)); else setTimeout(build, 0);
})();
