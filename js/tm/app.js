/* Tape Man Studio UI layer. Extends the existing Reel Bin workspace without replacing it:
   - brand wordmark + token wallet in the header
   - Mark FX panel under the mark builder (Preview free · Apply 1 token · Reset)
   - Make it Hype (team → player → style → proposal → preview → adjust → approve)
   - export confirmation (10 tokens) for the in-browser render
   - Tape Man Content (sample catalog, mock purchase → entitlement)
   Every spend shows its cost first and needs a tap to confirm. */
(function(){
  const $ = id => document.getElementById(id);
  const esc = RBS.esc, fmt = RBS.fmt;
  const {pricing, tokens, domain, fx, smartEdit, catalog} = TM;
  const C = pricing.COSTS;

  /* ------------------------------ wallet ------------------------------ */
  const wallet = tokens.createWallet(tokens.localStorageAdapter('tm_token_ledger_v1'));
  wallet.ensureStartGrant(pricing.START_GRANT);
  const ents = catalog.createEntitlements(tokens.localStorageAdapter('tm_entitlements_v1'));
  const log = (event, data) => { try{ const k = 'tm_events_v1', a = JSON.parse(localStorage.getItem(k) || '[]'); a.push({event, at: new Date().toISOString(), data}); localStorage.setItem(k, JSON.stringify(a.slice(-500))); }catch(e){} };

  function renderWalletChip(){
    const b = $('tmWalletBtn'); if(!b) return;
    b.innerHTML = `<span class="tm-coin" aria-hidden="true"></span><b class="mono">${wallet.balance()}</b> tokens`;
  }
  wallet.onChange(() => { renderWalletChip(); if(!$('tmModal').hidden && $('tmModal').dataset.kind === 'wallet') openWallet(); });

  /* ------------------------------ modal ------------------------------ */
  function openModal(kind, title, bodyHtml, opts){
    const m = $('tmModal');
    m.dataset.kind = kind;
    $('tmModalTitle').textContent = title;
    $('tmModalBody').innerHTML = bodyHtml;
    m.classList.toggle('wide', !!(opts && opts.wide));
    m.hidden = false; document.body.classList.add('tm-modal-open');
    setTimeout(() => { const f = m.querySelector('[data-autofocus]') || m.querySelector('.tm-close'); f && f.focus(); }, 30);
    return $('tmModalBody');
  }
  function closeModal(){ $('tmModal').hidden = true; document.body.classList.remove('tm-modal-open'); const r = closeModal._resolve; closeModal._resolve = null; if(r) r(false); }
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !$('tmModal').hidden){ e.stopImmediatePropagation(); closeModal(); } }, true);

  /** Show the cost, then wait for a tap. Resolves true only on Confirm with enough tokens. */
  function confirmSpend(o){
    return new Promise(resolve => {
      const bal = wallet.balance(), short = bal < o.cost;
      const body = openModal('confirm', o.title, `
        ${o.lines ? `<ul class="tm-lines">${o.lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}
        <div class="tm-cost">
          <div><span class="hint">Cost</span><b class="mono">${o.cost} token${o.cost === 1 ? '' : 's'}</b></div>
          <div><span class="hint">Balance now</span><b class="mono">${bal}</b></div>
          <div><span class="hint">After</span><b class="mono ${short ? 'tm-bad' : ''}">${short ? 'not enough' : bal - o.cost}</b></div>
        </div>
        ${short ? `<p class="tm-note bad">STOP: not enough tokens. Add the mock bundle to keep going (no payment happens).</p>` : ''}
        <div class="tm-actions">
          <button class="btn ghost" data-x="no">Cancel</button>
          ${short ? `<button class="btn tm-primary" data-x="bundle">Add bundle (mock)</button>` : `<button class="btn tm-primary" data-x="yes" data-autofocus>${esc(o.confirmLabel || 'Confirm')} · ${o.cost}</button>`}
        </div>`);
      closeModal._resolve = resolve;
      body.querySelector('[data-x="no"]').onclick = () => closeModal();
      const yes = body.querySelector('[data-x="yes"]');
      if(yes) yes.onclick = () => { closeModal._resolve = null; $('tmModal').hidden = true; document.body.classList.remove('tm-modal-open'); resolve(true); };
      const bun = body.querySelector('[data-x="bundle"]');
      if(bun) bun.onclick = () => { addBundle(); closeModal._resolve = null; confirmSpend(o).then(resolve); };
    });
  }
  function addBundle(){
    wallet.purchase(pricing.bundleTokens(), 'Mock bundle: ' + pricing.BUNDLE.name + ' (no payment)', 'bundle', pricing.BUNDLE.id);
    wallet.bonus(pricing.BUNDLE.bonusTokens, 'Bundle bonus tokens', 'bundle', pricing.BUNDLE.id);
    log('bundle_added', {});
    RBS.toast('Mock bundle added: ' + pricing.bundleTokens() + ' + ' + pricing.BUNDLE.bonusTokens + ' bonus tokens. No payment.', 'lime');
  }
  function spend(cost, reason, refType, refId){
    try{ wallet.spend(cost, reason, refType, refId); log('token_spend', {cost, reason, refId}); return true; }
    catch(e){ RBS.toast(e.message, 'red'); return false; }
  }

  /* ------------------------------ wallet view ------------------------------ */
  function openWallet(){
    const rows = wallet.entries().slice().reverse().map(e => `<tr><td>${esc(new Date(e.createdAt).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}))}</td>
      <td><span class="tm-type ${e.type}">${e.type}</span></td><td>${esc(e.reason)}</td><td class="n mono ${e.amount < 0 ? 'tm-bad' : 'tm-good'}">${e.amount > 0 ? '+' : ''}${e.amount}</td></tr>`).join('');
    const b = pricing.BUNDLE;
    const body = openModal('wallet', 'Tokens', `
      <div class="tm-wallet-top"><div class="tm-big mono">${wallet.balance()}</div><div class="hint">tokens on this device (mock, no real money)</div></div>
      <div class="tm-grid2">
        <div class="tm-card"><b>What things cost</b>
          <table class="tm-costs"><tr><td>Preview</td><td class="mono tm-good">free</td></tr><tr><td>Apply an FX</td><td class="mono">${C.FX_APPLICATION}</td></tr>
          <tr><td>Make it Hype (approve)</td><td class="mono">${C.SMART_EDIT}</td></tr><tr><td>Make it Better</td><td class="mono">+${C.AI_HELP}</td></tr>
          <tr><td>Export video</td><td class="mono">${C.EXPORT}</td></tr><tr><td>Hand-off to Resolve</td><td class="mono tm-good">free</td></tr></table></div>
        <div class="tm-card tm-bundle"><b>${esc(b.name)}</b>
          <ul>${b.includes.map(x => `<li>${esc(x.label)}${x.tokens ? ` <span class="mono hint">${x.tokens}</span>` : ''}</li>`).join('')}<li><b>+${b.bonusTokens} bonus tokens</b> for next time</li></ul>
          <button class="btn tm-primary" id="tmAddBundle">Add bundle (mock · ${pricing.bundleTokens()} + ${b.bonusTokens})</button>
          <p class="hint">No payment processor is connected. This only writes ledger entries.</p></div>
      </div>
      <div class="tm-card"><b>Ledger</b><div class="tm-ledger"><table>${rows}</table></div></div>`, {wide: true});
    body.querySelector('#tmAddBundle').onclick = () => { addBundle(); openWallet(); };
  }

  /* ------------------------------ FX panel ------------------------------ */
  const fxState = {markId: null, draft: null, previewing: null};
  function marksForPicker(){
    const out = [];
    const clips = RBS.marker.clips(), act = RBS.marker.activeClip();
    const ordered = act ? [act].concat(clips.filter(c => c !== act)) : clips;
    ordered.forEach(c => c.marks.forEach(m => out.push({c, m})));
    return out;
  }
  const markLabel = (c, m) => `${c.name} · ${fmt(m.start)}–${fmt(m.end)}${(m.plays || [])[0] ? ' · ' + m.plays[0] : ''}${(m.players || []).length ? ' · ' + m.players.map(p => (p.number ? '#' + p.number + ' ' : '') + p.name.split(' ')[0]).join(', ') : ''}`;
  function selectFxMark(id){
    fxState.markId = id;
    const hit = id && RBS.marker.findMark(id);
    fxState.draft = hit ? (domain.getFx(hit.mark) || null) : null;
    renderFxPanel();
  }
  RBS.on('tm-fx-open', id => {
    selectFxMark(id);
    const hit = RBS.marker.findMark(id);
    if(hit && RBS.marker.activeClip() !== hit.clip && hit.clip.url) RBS.marker.selectClip(hit.clip.id);
    $('tmFxPanel').scrollIntoView({behavior: 'smooth', block: 'start'});
  });
  RBS.on('marks-changed', () => { if(fxState.markId && !RBS.marker.findMark(fxState.markId)) fxState.markId = null; renderFxPanel(); });

  function seg(name, list, val){
    return `<div class="tm-seg" role="group" aria-label="${esc(name)}">${list.map(o => `<button class="${o.v === val ? 'on' : ''}" data-ctl="${esc(name)}" data-v="${esc(o.v)}">${esc(o.label)}</button>`).join('')}</div>`;
  }
  function renderFxPanel(){
    const el = $('tmFxBody'); if(!el) return;
    const list = marksForPicker();
    if(!list.length){ el.innerHTML = `<p class="hint">Add a mark first. FX attach to a mark, so the same play can look different in each reel.</p>`; return; }
    if(!fxState.markId || !RBS.marker.findMark(fxState.markId)){ const last = list.filter(x => x.c === RBS.marker.activeClip()).pop() || list[0]; fxState.markId = last.m.id; fxState.draft = domain.getFx(last.m); }
    const hit = RBS.marker.findMark(fxState.markId), m = hit.mark, applied = domain.getFx(m), d = fxState.draft;
    const changed = d && (!applied || JSON.stringify(applied) !== JSON.stringify(d));
    const isNewPreset = d && (!applied || applied.presetId !== d.presetId);
    el.innerHTML = `
      <div class="tm-row"><select class="select tm-grow" id="tmFxMark" aria-label="Mark">${list.map(({c, m: x}) => `<option value="${esc(x.id)}" ${x.id === m.id ? 'selected' : ''}>${esc(markLabel(c, x))}${x.fxPresetId ? ' · FX' : ''}</option>`).join('')}</select></div>
      <div class="tm-presets">${fx.PRESETS.map(p => `<button class="tm-preset${d && d.presetId === p.id ? ' on' : ''}${applied && applied.presetId === p.id ? ' applied' : ''}" data-preset="${p.id}"><b>${esc(p.name)}</b><small>${esc(p.intent)}</small></button>`).join('')}</div>
      ${d ? `
      <div class="tm-ctl"><span class="bl">Intensity</span><input type="range" min="0" max="100" step="5" value="${d.params.intensity}" id="tmFxInt" aria-label="Intensity"><span class="mono" id="tmFxIntRead">${d.params.intensity}</span></div>
      <div class="tm-ctl"><span class="bl">Length</span>${seg('duration', fx.CONTROLS.duration, d.params.duration)}</div>
      <div class="tm-ctl"><span class="bl">When</span>${seg('timing', fx.CONTROLS.timing, d.timing)}</div>
      <div class="tm-ctl"><span class="bl">Motion</span>${seg('motion', fx.CONTROLS.motion, d.params.motion)}</div>
      <div class="tm-ctl"><span class="bl">Focus</span>${seg('focus', fx.CONTROLS.focus, d.params.focus)}</div>` : `<p class="hint">Pick what you want the play to do. Tape Man handles the editing.</p>`}
      <div class="tm-actions left">
        <button class="btn teal" id="tmFxPreview" ${d ? '' : 'disabled'}>${fxState.previewing ? '■ Stop' : '▶ Preview'} <span class="tm-free">free</span></button>
        <button class="btn tm-primary" id="tmFxApply" ${changed ? '' : 'disabled'}>${!changed ? (applied ? '✓ Applied' : 'Apply') : isNewPreset ? `Apply · ${C.FX_APPLICATION} token` : 'Update · free'}</button>
        <button class="btn ghost" id="tmFxReset" ${applied || d ? '' : 'disabled'}>Reset</button>
        <span class="hint" id="tmFxStatus">${applied ? 'On this mark: <b>' + esc(fx.preset(applied.presetId).name) + '</b>' : 'No FX on this mark'}</span>
      </div>`;
    $('tmFxMark').onchange = e => selectFxMark(e.target.value);
    el.querySelectorAll('.tm-preset').forEach(b => b.onclick = () => {
      const keep = d && d.presetId === b.dataset.preset;
      fxState.draft = keep ? d : (applied && applied.presetId === b.dataset.preset ? applied : fx.defaults(b.dataset.preset));
      log('fx_selected', {preset: b.dataset.preset}); renderFxPanel();
    });
    if(d){
      $('tmFxInt').oninput = e => { d.params.intensity = +e.target.value; $('tmFxIntRead').textContent = e.target.value; };
      $('tmFxInt').onchange = () => renderFxPanel();
      el.querySelectorAll('[data-ctl]').forEach(b => b.onclick = () => {
        const k = b.dataset.ctl;
        if(k === 'timing') d.timing = b.dataset.v; else d.params[k] = b.dataset.v;
        renderFxPanel();
      });
    }
    $('tmFxPreview').onclick = () => fxState.previewing ? stopPreview() : previewMarks([{id: m.id, fx: d}]);
    $('tmFxApply').onclick = async () => {
      if(!changed) return;
      const name = fx.preset(d.presetId).name;
      if(isNewPreset){
        const ok = await confirmSpend({title: 'Apply ' + name, cost: C.FX_APPLICATION, confirmLabel: 'Apply',
          lines: [esc(markLabel(hit.clip, m)), applied ? 'Replaces ' + esc(fx.preset(applied.presetId).name) : 'You can still change the settings for free, or Reset it.']});
        if(!ok) return;
        if(!spend(C.FX_APPLICATION, 'FX: ' + name, 'mark', m.id)) return;
      }
      domain.setFx(m, fx.normalize(d.presetId, d.params, d.timing));
      fxState.draft = domain.getFx(m);
      RBS.marker.commit(); log('fx_applied', {mark: m.id, preset: d.presetId});
      RBS.toast(name + (isNewPreset ? ' applied' : ' updated'), 'lime');
    };
    $('tmFxReset').onclick = () => {
      const prev = domain.getFx(m);
      domain.clearFx(m); fxState.draft = null;
      RBS.marker.commit(); log('fx_reset', {mark: m.id});
      RBS.toast(prev ? 'FX removed. The mark is still there.' : 'Cleared', 'lime');
    };
  }

  /* ---------- preview on the Reel Marker stage (same renderer as the export) ---------- */
  let pv = null;
  function stopPreview(){
    if(pv){ pv.cancelled = true; if(pv.run) pv.run.stop(); }
    pv = null; fxState.previewing = null;
    const cv = $('tmPreviewCanvas'); if(cv) cv.hidden = true;
    $('stage').classList.remove('tm-previewing');
    const v = $('video'); try{ v.playbackRate = parseFloat($('speedSelect').value) || 1; }catch(e){}
    renderFxPanel();
  }
  const waitFor = (el, ev) => new Promise(res => el.addEventListener(ev, res, {once: true}));
  /** Play marks in order with their FX on the Reel Marker stage. Free. items: [{id, fx}] */
  async function previewMarks(items, onStep){
    stopPreview();
    const v = $('video'), cv = $('tmPreviewCanvas'), ctx = cv.getContext('2d');
    const me = pv = {cancelled: false, run: null};
    fxState.previewing = true; renderFxPanel();
    log('preview', {count: items.length});
    let shown = 0;
    for(let i = 0; i < items.length && !me.cancelled; i++){
      const hit = RBS.marker.findMark(items[i].id);
      if(!hit) continue;
      if(!hit.clip.url){ RBS.toast('“' + hit.clip.name + '” is not loaded on this device. Skipped in preview.', 'orange'); continue; }
      if(RBS.marker.activeClip() !== hit.clip){ RBS.marker.selectClip(hit.clip.id); }
      if(v.readyState < 1) await waitFor(v, 'loadedmetadata');
      if(me.cancelled) break;
      v.pause(); v.currentTime = hit.mark.start; await waitFor(v, 'seeked');
      if(me.cancelled) break;
      cv.width = Math.min(1280, v.videoWidth || 1280); cv.height = Math.round(cv.width * (v.videoHeight || 720) / (v.videoWidth || 1280));
      cv.hidden = false; $('stage').classList.add('tm-previewing');
      if(onStep) onStep(i);
      const f = items[i].fx ? fx.normalize(items[i].fx.presetId, items[i].fx.params, items[i].fx.timing) : null;
      const src = {x: 0, y: 0, w: v.videoWidth, h: v.videoHeight};
      const meta = {vw: v.videoWidth, vh: v.videoHeight, focusX: fx.FOCUS_X[hit.mark.zoom] || 0.5, label: fx.labelFor(hit.mark)};
      const len = hit.mark.end - hit.mark.start;
      me.run = fx.play(v, {start: hit.mark.start, end: hit.mark.end, fx: f, baseRate: 1, isCancelled: () => me.cancelled,
        onFrame: t => fx.renderFrame(ctx, cv.width, cv.height, v, src, f, t, len, meta)});
      try{ await me.run.promise; }catch(e){ RBS.toast('Preview could not play: ' + (e.message || e), 'red'); break; }
      shown++;
    }
    if(pv === me) stopPreview();
    return shown;
  }

  /* ------------------------------ Make it Hype ------------------------------ */
  const hype = {teamId: null, playerId: null, style: 'hype', seconds: 30, selected: null, proposal: null, revisions: 0, errors: []};
  function candidatesFor(team, playerId){
    const all = domain.allMarks(RBS.marker.clips(), team);
    return all.filter(x => !playerId || x.mark.playerIds.includes(playerId)).map(({mark, raw, clip}, i) => ({
      id: mark.id, playType: mark.playType, start: mark.start, end: mark.end, category: mark.category, playerIds: mark.playerIds,
      label: fx.labelFor(raw), zoom: raw.zoom, clipOrder: RBS.marker.clips().indexOf(clip), clipName: clip.name, loaded: !!clip.url}));
  }
  function openHype(){
    const teams = RBS.marker.teams();
    if(!hype.teamId || !teams.some(t => t.id === hype.teamId)) hype.teamId = (RBS.marker.team() || teams[0]).id;
    hype.proposal = null; hype.revisions = 0; hype.errors = [];
    renderHypeSetup();
  }
  function renderHypeSetup(){
    const teams = RBS.marker.teams(), team = teams.find(t => t.id === hype.teamId);
    const players = domain.toPlayers(team);
    if(hype.playerId && !players.some(p => p.id === hype.playerId)) hype.playerId = null;
    const cands = candidatesFor(team, hype.playerId);
    if(!hype.selected || hype._for !== hype.playerId + hype.teamId){ hype.selected = new Set(cands.filter(c => c.category !== 'B-roll').map(c => c.id)); hype._for = hype.playerId + hype.teamId; }
    const body = openModal('hype', 'Make it Hype', `
      <ol class="tm-steps"><li class="on">Who</li><li>Suggestion</li><li>Preview &amp; approve</li></ol>
      <div class="tm-ctl"><span class="bl">Team</span><select class="select" id="tmHTeam">${teams.map(t => `<option value="${esc(t.id)}" ${t.id === hype.teamId ? 'selected' : ''}>${esc(t.name || 'Team')}${t.opponent ? ' vs ' + esc(t.opponent) : ''}</option>`).join('')}</select></div>
      <div class="tm-ctl"><span class="bl">Player</span><div class="tm-players">${players.length ? players.map(p => `<button class="tm-player${p.id === hype.playerId ? ' on' : ''}" data-pid="${esc(p.id)}"><b class="mono">${p.jerseyNumber ? '#' + esc(p.jerseyNumber) : '—'}</b><span>${esc(p.name)}</span></button>`).join('') : '<span class="hint">Add players to this team\'s roster first.</span>'}</div></div>
      <div class="tm-ctl"><span class="bl">Style</span><div class="tm-seg">${Object.keys(smartEdit.STYLES).map(k => `<button class="${k === hype.style ? 'on' : ''}" data-style="${k}" title="${esc(smartEdit.STYLES[k].blurb)}">${esc(smartEdit.STYLES[k].label)}</button>`).join('')}</div></div>
      <div class="tm-ctl"><span class="bl">Length</span><div class="tm-seg">${smartEdit.DURATIONS.map(s => `<button class="${s === hype.seconds ? 'on' : ''}" data-sec="${s}">${s}s</button>`).join('')}</div></div>
      <div class="tm-card"><b>Plays to choose from</b> <span class="hint">${hype.playerId ? cands.length + ' marks with this player' : 'Pick a player'}</span>
        <div class="tm-cands">${!hype.playerId ? '' : (cands.map(c => `<label class="tm-cand${c.loaded ? '' : ' off'}"><input type="checkbox" data-cid="${esc(c.id)}" ${hype.selected.has(c.id) ? 'checked' : ''}>
          <span>${esc(c.playType || 'Play')}</span><small class="mono">${esc(c.clipName)} · ${fmt(c.start)} · ${(c.end - c.start).toFixed(1)}s${c.category === 'B-roll' ? ' · B-roll' : ''}${c.loaded ? '' : ' · file not loaded'}</small></label>`).join('') || '<p class="hint">No marks yet for this player.</p>')}</div></div>
      <div class="tm-actions">
        <button class="btn ghost" data-x="cancel">Cancel</button>
        <button class="btn tm-primary" id="tmHGo" ${hype.playerId && hype.selected.size ? '' : 'disabled'} data-autofocus>Get suggestion <span class="tm-free">free</span></button>
      </div>`, {wide: true});
    body.querySelector('[data-x="cancel"]').onclick = closeModal;
    $('tmHTeam').onchange = e => { hype.teamId = e.target.value; hype.playerId = null; RBS.marker.setActiveTeam(hype.teamId); renderHypeSetup(); };
    body.querySelectorAll('[data-pid]').forEach(b => b.onclick = () => { hype.playerId = b.dataset.pid; renderHypeSetup(); });
    body.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { hype.style = b.dataset.style; renderHypeSetup(); });
    body.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { hype.seconds = +b.dataset.sec; renderHypeSetup(); });
    body.querySelectorAll('[data-cid]').forEach(i => i.onchange = () => { i.checked ? hype.selected.add(i.dataset.cid) : hype.selected.delete(i.dataset.cid); $('tmHGo').disabled = !hype.selected.size; });
    $('tmHGo').onclick = () => { hype.revisions = 0; makeProposal(0); };
  }
  function ctxForValidation(team){
    const all = domain.allMarks(RBS.marker.clips(), team);
    return {markIds: all.map(x => x.mark.id), playerIds: domain.toPlayers(team).map(p => p.id),
      marksById: Object.fromEntries(all.map(x => [x.mark.id, x.mark])), maxSeconds: 300};
  }
  /** Ask Claude (via /api/hype) for a proposal. Play metadata only: no names, no jersey numbers, no video. Null = use the rules. */
  async function proposeWithClaude(input, ctx){
    try{
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
      const r = await fetch('api/hype', {method: 'POST', headers: {'content-type': 'application/json'}, signal: ctl.signal,
        body: JSON.stringify({style: input.style, targetDuration: input.targetDuration, variation: input.variation || 0,
          candidates: input.candidates.map(c => ({id: c.id, playType: c.playType, start: c.start, end: c.end, category: c.category, hasLabel: !!c.label}))})});
      clearTimeout(t);
      if(!r.ok) return {p: null, why: 'http_' + r.status};
      const j = await r.json();
      const p = smartEdit.fromRemote(j.proposal, input, j.model);
      if(!p) return {p: null, why: 'unusable'};
      const v = smartEdit.validate(p, ctx);
      return v.ok ? {p, why: 'ok'} : {p: null, why: 'invalid: ' + v.errors.slice(0, 2).join('; ')};
    }catch(e){ return {p: null, why: 'offline'}; }
  }
  async function makeProposal(variation){
    const busy = document.querySelector('#tmModal [data-x="better"], #tmHGo'); if(busy){ busy.disabled = true; busy.textContent = 'Planning…'; }
    const team = RBS.marker.teams().find(t => t.id === hype.teamId);
    const cands = candidatesFor(team, hype.playerId).filter(c => hype.selected.has(c.id));
    const input = {style: hype.style, playerId: hype.playerId, targetDuration: hype.seconds, candidates: cands, variation};
    const ctx = ctxForValidation(team);
    const remote = cands.length ? await proposeWithClaude(input, ctx) : {p: null, why: 'no_marks'};
    const p = remote.p || smartEdit.propose(input);
    p.playerId = hype.playerId;
    const v = smartEdit.validate(p, ctx);
    hype.proposal = p; hype.errors = v.errors;
    log('smart_edit_proposal', {style: p.style, marks: p.marks.length, variation, valid: v.ok, source: p.source, remote: remote.why});
    renderProposal();
  }
  function renderProposal(){
    const p = hype.proposal, team = RBS.marker.teams().find(t => t.id === hype.teamId);
    const player = domain.toPlayers(team).find(x => x.id === hype.playerId);
    const cost = smartEdit.approvalCost(hype.revisions);
    const secs = p.marks.reduce((a, id) => { const h = RBS.marker.findMark(id); if(!h) return a; const f = p.fx.find(x => x.markId === id);
      return a + (f ? fx.outputDuration(smartEdit.toFx(f), h.mark.end - h.mark.start, 1) : h.mark.end - h.mark.start); }, 0);
    const body = openModal('hype', smartEdit.STYLES[p.style].label + (player ? ' · ' + (player.jerseyNumber ? '#' + player.jerseyNumber + ' ' : '') + player.name : ''), `
      <ol class="tm-steps"><li class="dn">Who</li><li class="on">Suggestion</li><li>Preview &amp; approve</li></ol>
      <p class="tm-reason"><b>Tape Man suggests:</b> ${esc(p.sequenceReason)} <span class="mono tm-src">${String(p.source).startsWith('claude') ? 'planned by Claude' : 'built-in rules'}</span></p>
      <div class="tm-seq">${p.marks.map((id, i) => { const h = RBS.marker.findMark(id); if(!h) return ''; const f = p.fx.find(x => x.markId === id);
        return `<div class="tm-seqrow" data-id="${esc(id)}"><span class="tm-rank mono">${i + 1}</span>
          <span class="tm-seqtxt"><b>${esc((h.mark.plays || [])[0] || 'Play')}</b><small class="mono">${esc(h.clip.name)} · ${fmt(h.mark.start)} · ${(h.mark.end - h.mark.start).toFixed(1)}s</small></span>
          <select class="select" data-fx="${esc(id)}" aria-label="FX for play ${i + 1}"><option value="">No FX</option>${fx.PRESETS.map(pr => `<option value="${pr.id}" ${f && f.preset === pr.id ? 'selected' : ''}>${esc(pr.name)}</option>`).join('')}</select>
          <span class="tm-seqbtns"><button class="btn sm icon ghost" data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>▲</button><button class="btn sm icon ghost" data-dn="${i}" aria-label="Move down" ${i < p.marks.length - 1 ? '' : 'disabled'}>▼</button><button class="btn sm icon ghost" data-rm="${i}" aria-label="Remove">✕</button></span></div>`; }).join('')}</div>
      <p class="hint">About <b class="mono">${secs.toFixed(1)}s</b> · ${p.marks.length} plays · ${p.fx.length} FX. Reorder with ▲▼, swap any FX, or remove a play. Nothing changes until you approve.</p>
      ${hype.errors.length ? `<p class="tm-note bad">STOP: ${hype.errors.map(esc).join(' · ')}</p>` : ''}
      <div class="tm-actions">
        <button class="btn ghost" data-x="reject">Reject</button>
        <button class="btn ghost" data-x="back">‹ Change setup</button>
        <button class="btn ghost" data-x="better" title="A different take on the same plays. Adds ${C.AI_HELP} tokens if you approve it.">Make it Better · +${C.AI_HELP}</button>
        <button class="btn teal" data-x="preview">▶ Preview <span class="tm-free">free</span></button>
        <button class="btn tm-primary" data-x="approve" ${hype.errors.length || !p.marks.length ? 'disabled' : ''}>Approve &amp; apply · ${cost}</button>
      </div>`, {wide: true});
    const reval = () => { const v = smartEdit.validate(p, ctxForValidation(team)); hype.errors = v.errors; renderProposal(); };
    body.querySelectorAll('[data-fx]').forEach(s => s.onchange = () => {
      const id = s.dataset.fx; p.fx = p.fx.filter(x => x.markId !== id);
      if(s.value){ const d = fx.defaults(s.value); p.fx.push({markId: id, preset: s.value, intensity: d.params.intensity / 100, duration: d.params.duration, timing: d.timing, motion: d.params.motion, focus: d.params.focus}); }
      reval();
    });
    const move = (i, j) => { const a = p.marks; [a[i], a[j]] = [a[j], a[i]]; reval(); };
    body.querySelectorAll('[data-up]').forEach(b => b.onclick = () => move(+b.dataset.up, +b.dataset.up - 1));
    body.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => move(+b.dataset.dn, +b.dataset.dn + 1));
    body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const id = p.marks[+b.dataset.rm]; p.marks.splice(+b.dataset.rm, 1); p.fx = p.fx.filter(x => x.markId !== id); reval(); });
    body.querySelector('[data-x="reject"]').onclick = () => { log('smart_edit_rejected', {}); hype.proposal = null; closeModal(); RBS.toast('Suggestion rejected. Nothing changed.', 'lime'); };
    body.querySelector('[data-x="back"]').onclick = () => renderHypeSetup();
    body.querySelector('[data-x="better"]').onclick = () => { hype.revisions++; makeProposal(hype.revisions); };
    body.querySelector('[data-x="preview"]').onclick = () => {
      $('tmModal').hidden = true; document.body.classList.remove('tm-modal-open');
      $('stage').scrollIntoView({behavior: 'smooth', block: 'center'});
      showPreviewBar(p.marks.length);
      previewMarks(p.marks.map(id => { const f = p.fx.find(x => x.markId === id); return {id, fx: f ? smartEdit.toFx(f) : null}; }),
        i => setPreviewBar(i, p.marks.length)).then(() => { hidePreviewBar(); renderProposal(); });
    };
    body.querySelector('[data-x="approve"]').onclick = () => approve(team);
  }
  function showPreviewBar(n){ const b = $('tmPreviewBar'); b.hidden = false; setPreviewBar(0, n); }
  function setPreviewBar(i, n){ $('tmPreviewBarTxt').textContent = 'Previewing play ' + (i + 1) + ' of ' + n + ' · free'; }
  function hidePreviewBar(){ $('tmPreviewBar').hidden = true; }

  let lastApply = null;
  async function approve(team){
    const p = hype.proposal;
    const v = smartEdit.validate(p, ctxForValidation(team));
    if(!v.ok){ hype.errors = v.errors; renderProposal(); return; }
    const cost = smartEdit.approvalCost(hype.revisions);
    const ok = await confirmSpend({title: 'Apply ' + smartEdit.STYLES[p.style].label, cost, confirmLabel: 'Approve',
      lines: [p.marks.length + ' plays ranked in this order', p.fx.length + ' FX set on those marks (included, no per-FX charge)', 'Undo is available right after']});
    if(!ok){ renderProposal(); return; }
    const plan = smartEdit.plan(p);
    // Snapshot for Undo: AI changes are never irreversible.
    const before = plan.map(x => { const h = RBS.marker.findMark(x.markId); return {markId: x.markId, fields: domain.fxFieldsOf(h.mark)}; });
    if(!spend(cost, 'Smart Edit: ' + smartEdit.STYLES[p.style].label + (hype.revisions ? ' (+' + hype.revisions + ' Make it Better)' : ''), 'edit', 'edit_' + Date.now().toString(36))) return;
    plan.forEach(x => { const h = RBS.marker.findMark(x.markId); if(!h) return; h.mark.rank = x.rank; if(x.fx) domain.setFx(h.mark, x.fx); else domain.clearFx(h.mark); });
    RBS.marker.commit();
    lastApply = {before, cost, ids: p.marks.slice()};
    log('smart_edit_accepted', {style: p.style, marks: p.marks.length, cost});
    const body = openModal('hype', 'Applied', `
      <ol class="tm-steps"><li class="dn">Who</li><li class="dn">Suggestion</li><li class="on">Done</li></ol>
      <p>${p.marks.length} plays ranked and ${p.fx.length} FX applied to their marks. ${cost} tokens spent.</p>
      <div class="tm-actions">
        <button class="btn ghost" data-x="undo">Undo (refund ${cost})</button>
        <button class="btn orange" data-x="resolve">Hand-off to Resolve › <span class="tm-free">free</span></button>
        <button class="btn tm-primary" data-x="vertical" data-autofocus>Open in Vertical Maker ›</button>
      </div>
      <p class="hint">Vertical Maker gets these plays in this order, with their FX. Export there costs ${C.EXPORT} tokens.</p>`);
    body.querySelector('[data-x="undo"]').onclick = () => { undoApply(); closeModal(); };
    body.querySelector('[data-x="resolve"]').onclick = () => { closeModal(); RBS.go('handoff'); };
    body.querySelector('[data-x="vertical"]').onclick = () => {
      closeModal(); RBS.go('vertical');
      const r = RBS.vertical.loadMarkSequence(p.marks);
      RBS.toast(r.made + ' plays loaded in order' + (r.missing ? ' · ' + r.missing + ' skipped (file not loaded)' : ''), r.missing ? 'orange' : 'lime');
    };
  }
  function undoApply(){
    if(!lastApply) return;
    lastApply.before.forEach(b => { const h = RBS.marker.findMark(b.markId); if(!h) return; domain.clearFx(h.mark); delete h.mark.rank; Object.assign(h.mark, b.fields); });
    RBS.marker.commit();
    wallet.refund(lastApply.cost, 'Undo Smart Edit', 'edit');
    log('smart_edit_undone', {});
    RBS.toast('Undone. Marks are back the way they were; ' + lastApply.cost + ' tokens refunded.', 'lime');
    lastApply = null;
  }

  /* ------------------------------ export (Vertical Maker render) ------------------------------ */
  TM.app = {
    confirmExport(){
      const segs = RBS.vertical.segs().filter(s => s.url && s.tOut > s.tIn);
      if(!segs.length) return Promise.resolve(true);   // let the existing "add a clip" message show
      const nfx = segs.filter(s => s.mark && s.mark.fxPresetId).length;
      return confirmSpend({title: 'Export video', cost: C.EXPORT, confirmLabel: 'Export',
        lines: [segs.length + ' clip' + (segs.length === 1 ? '' : 's') + (nfx ? ', ' + nfx + ' with FX' : ''), 'Tokens are only used if the file saves. If the render fails, nothing is spent.', 'Hand-off to Resolve stays free.']});
    },
    chargeExport(name, n){ spend(C.EXPORT, 'Export: ' + name, 'export', name); log('export', {name, clips: n}); },
    wallet, entitlements: ents, previewMarks, openHype, openWallet,
    /** The owned Tape Man Content item a My Clips file came from, or null. */
    sourceOf(){ return null; }
  };
  RBS.on('step-done', ({step}) => { if(step === 'handoff') log('resolve_handoff', {}); });

  /* ------------------------------ Tape Man Content: templates and effect packs ------------------------------ */
  const lib = {collectionId: catalog.collections()[0].id, q: ''};
  const fxNames = a => (a.slots || []).map(x => fx.preset(x.presetId).name).join(' · ');
  function assetCard(a){
    const owned = ents.covers(a.id), soon = !catalog.available(a);
    const foot = soon ? '<span class="chip k-blue">Coming soon</span>'
      : `<span class="mono">${owned ? 'Owned' : a.tokenPrice + ' tokens'}</span>` +
        (owned ? `<button class="btn sm teal" data-use="${esc(a.id)}">Use in project</button>` : `<button class="btn sm tm-primary" data-buy="${esc(a.id)}">Get · ${a.tokenPrice}</button>`);
    return `<div class="tm-asset${soon ? ' soon' : ''}"><span class="tm-type">${esc(catalog.TYPE_LABEL[a.type])}</span><b>${esc(a.title)}</b><small>${esc(a.description)}</small>
      ${a.slots ? `<small class="mono">${esc(fxNames(a))}</small>` : ''}<div class="tm-assetfoot">${foot}</div></div>`;
  }
  function renderLibrary(){
    const root = $('tmLibrary'); if(!root) return;
    const cols = catalog.collections(), col = catalog.collection(lib.collectionId);
    const results = lib.q ? catalog.search(lib.q) : null;
    const assets = results || catalog.assetsIn(lib.collectionId);
    const myEnts = ents.list();
    root.innerHTML = `
      <div class="col">
        <div class="gp"><div class="ph"><b>Search</b></div><div class="pb">
          <input class="inp" id="tmLibQ" style="width:100%" placeholder="e.g. slow motion, recruiting, intro" value="${esc(lib.q)}">
          <p class="hint" style="margin-top:8px">Searches names, tags and effects. Tape Man sells styles, not footage: you bring your own video.</p></div></div>
        <div class="gp"><div class="ph"><b>Collections</b></div><div class="pb tm-events">${cols.map(c => `<button class="tm-event${c.id === lib.collectionId && !results ? ' on' : ''}" data-col="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(c.blurb)}</small></button>`).join('')}</div></div>
      </div>
      <div class="col">
        <div class="gp"><div class="ph"><b>${results ? 'Results for “' + esc(lib.q) + '”' : esc(col.name)}</b><span class="mono">${assets.length}</span><span class="sp"></span><span class="chip k-orange">Sample data</span></div>
          <div class="pb tm-assets">${assets.map(assetCard).join('') || '<p class="hint">Nothing matches.</p>'}</div></div>
      </div>
      <div class="col">
        <div class="gp"><div class="ph"><b>Owned</b><span class="mono">${myEnts.length}</span></div><div class="pb">
          ${myEnts.length ? myEnts.map(e => { const a = catalog.asset(e.contentAssetId); return `<div class="tm-owned"><b>${esc(a ? a.title : e.contentAssetId)}</b><small>${esc(a ? catalog.TYPE_LABEL[a.type] : '')} · ${esc(new Date(e.grantedAt).toLocaleDateString())}</small></div>`; }).join('') : '<p class="hint">Nothing yet.</p>'}
        </div></div>
        <p class="hint" style="padding:0 6px">Demo: sample records and mock tokens, no payment. <b>Use in project</b> applies an effect pack to the marks on your own clips. Applying an owned pack is free; Undo puts the marks back.</p>
      </div>`;
    $('tmLibQ').oninput = e => { lib.q = e.target.value; clearTimeout(renderLibrary._t); renderLibrary._t = setTimeout(() => { renderLibrary(); const q = $('tmLibQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); };
    root.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { lib.collectionId = b.dataset.col; lib.q = ''; renderLibrary(); });
    root.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => {
      const a = catalog.asset(b.dataset.buy);
      const ok = await confirmSpend({title: 'Get ' + a.title, cost: a.tokenPrice, confirmLabel: 'Get',
        lines: [esc(catalog.TYPE_LABEL[a.type]) + ' · ' + esc(catalog.collection(a.collectionId).name), 'Sample content. Applying it to your own clips is free afterwards.', 'No payment happens.']});
      if(!ok) return;
      try{ catalog.purchase(a.id, wallet, ents); log('content_purchase', {asset: a.id}); RBS.toast('Added to Owned: ' + a.title, 'lime'); }
      catch(e){ RBS.toast(e.message, 'red'); }
      renderLibrary();
    });
    root.querySelectorAll('[data-use]').forEach(b => b.onclick = () => useOwned(b.dataset.use));
  }

  /** Owned effect pack → the marks on the open clip. Preview is free, applying is included, Undo restores. */
  let lastPack = null;
  function packTargets(){
    const clip = RBS.marker.activeClip();
    return clip ? (clip.marks || []).filter(m => m.end > m.start) : [];
  }
  function packFx(plan){ return plan.map(x => ({id: x.markId, fx: fx.normalize(x.presetId, x.params, x.timing)})); }
  function useOwned(assetId){
    const a = catalog.asset(assetId);
    if(!a || !ents.covers(assetId)){ RBS.toast('Get this item first', 'orange'); return; }
    if(a.type !== 'fx_pack'){ RBS.toast('Templates are coming soon', 'orange'); return; }
    const marks = packTargets(), clip = RBS.marker.activeClip();
    if(!marks.length){
      openModal('pack', a.title, `<p>${clip ? 'The open clip has no marks yet.' : 'No clip is open.'} Mark a few plays in Reel Marker, then come back and use this pack.</p>
        <div class="tm-actions"><button class="btn tm-primary" data-x="go" data-autofocus>Open Reel Marker</button></div>`)
        .querySelector('[data-x="go"]').onclick = () => { closeModal(); RBS.go('marker'); };
      return;
    }
    const plan = catalog.packPlan(a, marks);
    const body = openModal('pack', 'Use ' + a.title, `
      <p>${plan.length} mark${plan.length === 1 ? '' : 's'} in “${esc(clip.name)}” get this pack's effects, in play order. Any FX already on them is replaced.</p>
      <ol class="tm-packlist">${plan.map((x, i) => `<li><b>Play ${i + 1}</b> ${esc(fx.preset(x.presetId).name)}</li>`).join('')}</ol>
      <div class="tm-actions"><button class="btn ghost" data-x="preview">Preview · free</button><button class="btn tm-primary" data-x="apply" data-autofocus>Apply · included</button></div>
      <p class="hint">Nothing changes until you apply. Undo is available right after.</p>`);
    body.querySelector('[data-x="preview"]').onclick = () => {
      $('tmModal').hidden = true; document.body.classList.remove('tm-modal-open');
      $('stage').scrollIntoView({behavior: 'smooth', block: 'center'});
      showPreviewBar(plan.length);
      previewMarks(packFx(plan), i => setPreviewBar(i, plan.length)).then(() => { hidePreviewBar(); useOwned(assetId); });
    };
    body.querySelector('[data-x="apply"]').onclick = () => applyPack(a, plan);
  }
  function applyPack(a, plan){
    const before = plan.map(x => { const h = RBS.marker.findMark(x.markId); return {markId: x.markId, fields: domain.fxFieldsOf(h.mark)}; });
    packFx(plan).forEach(x => { const h = RBS.marker.findMark(x.id); if(h) domain.setFx(h.mark, x.fx); });
    RBS.marker.commit();
    lastPack = {before, title: a.title};
    log('content_used', {asset: a.id, marks: plan.length});
    const body = openModal('pack', 'Applied', `<p>${esc(a.title)} is on ${plan.length} mark${plan.length === 1 ? '' : 's'}. No tokens spent.</p>
      <div class="tm-actions"><button class="btn ghost" data-x="undo">Undo</button><button class="btn tm-primary" data-x="marker" data-autofocus>See them in Reel Marker ›</button></div>`);
    body.querySelector('[data-x="undo"]').onclick = () => { undoPack(); closeModal(); };
    body.querySelector('[data-x="marker"]').onclick = () => { closeModal(); RBS.go('marker'); };
  }
  function undoPack(){
    if(!lastPack) return;
    lastPack.before.forEach(b => { const h = RBS.marker.findMark(b.markId); if(!h) return; domain.clearFx(h.mark); Object.assign(h.mark, b.fields); });
    RBS.marker.commit();
    log('content_undone', {});
    RBS.toast('Undone. Marks are back the way they were.', 'lime');
    lastPack = null;
  }
  RBS.on('view', id => { if(id === 'content') renderLibrary(); setSourceSwitch(id === 'content' ? 'content' : 'mine'); });
  function setSourceSwitch(v){ document.querySelectorAll('[data-source]').forEach(b => b.classList.toggle('on', b.dataset.source === v)); }

  /* ------------------------------ boot: inject UI ------------------------------ */
  function boot(){
    // Header: wordmark + wallet + Make it Hype.
    const chip = $('saveChip');
    chip.insertAdjacentHTML('beforebegin', `<button class="btn sm tm-hype" id="tmHypeTop" title="Pick a player and a style; Tape Man suggests the reel">⚡ Make it Hype</button>
      <button class="btn sm ghost tm-wallet" id="tmWalletBtn" title="Tokens, prices and ledger"></button>`);
    $('tmHypeTop').onclick = openHype;
    $('tmWalletBtn').onclick = openWallet;
    renderWalletChip();

    // FX panel under the mark builder (extends the editor; the builder itself is unchanged).
    const builder = document.querySelector('#view-marker .builder');
    builder.closest('.gp').insertAdjacentHTML('afterend', `
      <div class="gp tm-panel" id="tmFxPanel">
        <div class="ph"><b>Mark FX</b><span class="chip tm-chip">Tape Man</span><span class="sp"></span>
          <button class="btn sm tm-hype" id="tmHypeFx">⚡ Make it Hype</button></div>
        <div class="pb" id="tmFxBody"></div>
      </div>`);
    $('tmHypeFx').onclick = openHype;

    // Preview canvas over the Reel Marker video + a bar while a sequence previews.
    $('stage').insertAdjacentHTML('beforeend', `<canvas id="tmPreviewCanvas" class="tm-preview-canvas" hidden></canvas>
      <div class="tm-preview-bar" id="tmPreviewBar" hidden><span id="tmPreviewBarTxt">Previewing</span><button class="btn sm ghost" id="tmPreviewStop">■ Stop</button></div>`);
    $('tmPreviewStop').onclick = () => { stopPreview(); };
    $('tmPreviewCanvas').addEventListener('click', () => stopPreview());

    // Source selector on the clip queue: My Clips | Tape Man Content.
    const q = document.querySelector('#queueDrawer .pb.q');
    q.insertAdjacentHTML('afterbegin', `<div class="tm-seg tm-source" role="tablist" aria-label="Clip source">
      <button class="on" data-source="mine" role="tab">My Clips</button><button data-source="content" role="tab">Tape Man Content</button></div>`);
    q.querySelectorAll('[data-source]').forEach(b => b.onclick = () => { if(b.dataset.source === 'content') RBS.go('content'); });

    // Content view.
    document.querySelector('main.workspace').insertAdjacentHTML('beforeend', `
      <section class="view" id="view-content" aria-label="Tape Man Content">
        <div class="tm-src-top"><div class="tm-seg tm-source"><button data-source="mine">My Clips</button><button class="on" data-source="content">Tape Man Content</button></div></div>
        <div class="tm-lib" id="tmLibrary"></div>
      </section>`);
    document.querySelectorAll('#view-content [data-source="mine"]').forEach(b => b.onclick = () => RBS.go('marker'));

    // Modal shell.
    document.body.insertAdjacentHTML('beforeend', `
      <div class="tm-modal" id="tmModal" hidden role="dialog" aria-modal="true" aria-labelledby="tmModalTitle">
        <div class="tm-modal-scrim" id="tmModalScrim"></div>
        <div class="tm-modal-card"><div class="tm-modal-head"><b id="tmModalTitle"></b><span class="sp"></span><button class="btn sm icon ghost tm-close" id="tmModalClose" aria-label="Close">✕</button></div>
        <div class="tm-modal-body" id="tmModalBody"></div></div>
      </div>`);
    $('tmModalClose').onclick = closeModal; $('tmModalScrim').onclick = closeModal;

    renderFxPanel();
  }
  boot();
})();
