/* Phone layer (<= 700px): bottom tab bar, bottom sheets, "More" disclosure.
   Pure presentation: it moves nothing, owns no data, and calls the same handlers as the desktop UI.
   Step order on a phone: Mark (do) → Clips (queue) → Style (FX / Make it Hype) → Export. Everything else is under More. */
(function(){
  const $ = id => document.getElementById(id);
  const mq = window.matchMedia('(max-width:700px)');
  const ICON = {
    mark: '<path d="M5 3h14v18l-7-4.5L5 21z"/><path d="M9 8h6"/>',
    clips: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 9h18M8 5v4M13 5v4M18 5v4"/>',
    style: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    export: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
  };
  const TABS = [
    {id: 'mark', label: 'Mark'}, {id: 'clips', label: 'Clips'}, {id: 'style', label: 'Style'}, {id: 'export', label: 'Export'}, {id: 'more', label: 'More'}];
  const SHEETS = {clips: 'queueDrawer', style: 'tmFxPanel', team: 'teamDrawer', more: 'mMore'};
  const TITLES = {clips: 'Clips', style: 'Style a play', team: 'Team and roster', more: 'More'};
  let nextTab = null;

  function build(){
    // Transport + builder rows that are secondary on a phone.
    ['stepBackBtn', 'stepFwdBtn', 'speedSelect', 'inZeroBtn', 'outEndBtn'].forEach(id => { const e = $(id); if(e) e.classList.add('m-sec'); });
    const rows = document.querySelectorAll('#view-marker .builder .brow');
    rows.forEach((r, i) => { r.classList.add(i === 0 ? 'm-roster' : i === 3 ? 'm-play' : 'm-sec'); });
    const addRow = document.querySelector('#view-marker .builder .addMarkBtn').parentElement;
    addRow.classList.add('m-addrow');
    addRow.insertAdjacentHTML('beforeend', '<button type="button" class="btn m-moretoggle" id="mMoreToggle" aria-expanded="false">More tags ▾</button>');
    $('mMoreToggle').onclick = () => {
      const on = $('view-marker').classList.toggle('m-more');
      $('mMoreToggle').setAttribute('aria-expanded', on); $('mMoreToggle').textContent = on ? 'Fewer tags ▴' : 'More tags ▾';
    };

    // More sheet: everything that is not part of the main loop.
    document.body.insertAdjacentHTML('beforeend', `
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
      <nav class="m-tabs" id="mTabs" aria-label="Steps">${TABS.map(t => `<button type="button" class="m-tab" data-tab="${t.id}" aria-label="${t.label}"><span class="m-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[t.id]}</svg><b class="m-badge" hidden></b></span><span class="m-lb">${t.label}</span></button>`).join('')}</nav>`);

    $('mScrim').onclick = closeSheet;
    document.querySelectorAll('[data-m-close]').forEach(b => b.onclick = closeSheet);
    document.querySelectorAll('.m-tab').forEach(b => b.onclick = () => tab(b.dataset.tab));
    $('mMore').querySelectorAll('[data-m]').forEach(b => b.onclick = () => more(b.dataset.m));
    document.addEventListener('keydown', e => { if(e.key === 'Escape' && document.body.dataset.sheet){ closeSheet(); } });
    RBS.on('view', () => { closeSheet(); sync(); });
    RBS.on('tm-fx-open', () => { if(mq.matches) openSheet('style'); });
    RBS.on('step-done', ({next}) => { nextTab = next === 'vertical' ? 'export' : next === 'marker' ? 'mark' : null; sync(); });
    // Live counts, kept in step with the elements that already own them.
    const watch = (id, fn) => { const e = $(id); if(e) new MutationObserver(fn).observe(e, {childList: true, characterData: true, subtree: true}); };
    watch('queueCount', sync); watch('markCount', sync); watch('tmWalletBtn', sync); watch('saveChip', sync);
    mq.addEventListener('change', () => { closeSheet(); sync(); });
    sync();
  }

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
    if(id === 'mark'){ closeSheet(); RBS.go('marker'); window.scrollTo({top: 0, behavior: 'smooth'}); return; }
    if(id === 'export'){ closeSheet(); RBS.go('vertical'); return; }
    if(cur === id){ closeSheet(); return; }
    if(RBS.currentView() !== 'marker') RBS.go('marker');
    openSheet(id);
  }
  function more(what){
    if(what === 'team'){ openSheet('team'); return; }
    closeSheet();
    if(what === 'marks'){ $('marksToggle').click(); }
    else if(what === 'content'){ RBS.go('content'); }
    else if(what === 'handoff'){ RBS.go('handoff'); }
    else if(what === 'wallet'){ $('tmWalletBtn').click(); }
    else if(what === 'backup'){ $('backupBtn').click(); }
    else if(what === 'restore'){ $('restoreInput').click(); }
  }
  function sync(){
    const sheet = document.body.dataset.sheet || '', view = RBS.currentView();
    const active = sheet === 'team' ? 'more' : sheet || (view === 'marker' ? 'mark' : view === 'vertical' ? 'export' : 'more');
    document.querySelectorAll('.m-tab').forEach(b => {
      b.classList.toggle('on', b.dataset.tab === active);
      b.classList.toggle('nx', b.dataset.tab === nextTab && b.dataset.tab !== active);
      if(b.dataset.tab === active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const n = ($('queueCount') || {}).textContent || '0', cb = document.querySelector('.m-tab[data-tab="clips"] .m-badge');
    if(cb){ cb.textContent = n; cb.hidden = !(+n > 0); }
    const mc = $('mMarkCount'); if(mc) mc.textContent = ($('markCount') || {}).textContent || '0';
    const tk = $('mTokens'); if(tk && $('tmWalletBtn')) tk.textContent = ($('tmWalletBtn').textContent || '').replace(/\s*tokens\s*$/, '').trim();
    const sv = $('mSaved'); if(sv && $('saveChip')) sv.textContent = $('saveChip').textContent;
    document.body.classList.toggle('m-sheet-open', !!sheet);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(build, 0)); else setTimeout(build, 0);
})();
