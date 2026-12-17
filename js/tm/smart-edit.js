// @ts-check
/* Make it Hype (and Clean / Recruiting / Social): proposal + validation.
   propose() returns the AI edit-intent contract from PRODUCT-ARCHITECTURE.md.
   Phase 1 builds it with deterministic rules (no server, no API key: see
   docs/SPRINT-01-DECISIONS.md). A Claude call can replace propose() later; its
   output must pass the same validate() before anything changes.
   Nothing here mutates app state: the caller applies an approved proposal. */
(function(root, factory){
  const isNode = typeof module === 'object' && module.exports;
  const fx = isNode ? require('./fx.js') : root.TM.fx;
  const pricing = isNode ? require('./pricing.js') : root.TM.pricing;
  const api = factory(fx, pricing);
  if(isNode) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.smartEdit = api; }
})(typeof self !== 'undefined' ? self : this, function(fx, pricing){
  const STYLES = {
    hype: {label: 'Make it Hype', blurb: 'Big plays first, energy FX, strong finish', intensity: 1},
    clean: {label: 'Make it Clean', blurb: 'Simple cuts, light focus on the player', intensity: 0.55},
    recruiting: {label: 'Make it Recruiting', blurb: 'Name up front, every play easy to read', intensity: 0.6},
    social: {label: 'Make it Social', blurb: 'Fast, punchy, short', intensity: 0.85}
  };
  const DURATIONS = [15, 30, 45, 60];

  // How much each play type tends to carry a reel. Unknown play types score 5.
  const PLAY_WEIGHT = {
    'dunk': 10, 'block': 9, 'and-1': 9, '3-pointer': 8, 'steal': 8, 'fast break': 7, 'crossover': 7, 'layup': 6, 'jump shot': 6, 'assist': 6, 'rebound': 5,
    'touchdown': 10, 'interception': 9, 'sack': 9, 'fumble recovery': 8, 'reception': 7, 'rush': 6, 'return': 7, 'pass breakup': 7, 'pancake block': 6, 'tackle': 5, 'field goal': 5,
    'kill': 9, 'ace': 9, 'pancake': 8, 'overpass kill': 8, 'dig': 7, 'tip': 6, 'set': 5, 'serve receive': 5
  };
  const weight = play => PLAY_WEIGHT[String(play || '').toLowerCase()] || 5;
  const BIG_SLOWMO = ['dunk', 'block', 'kill', 'ace', 'sack', 'interception', 'touchdown', 'pancake'];
  const SPEED = ['steal', 'fast break', 'return', 'rush', 'crossover'];

  /** Score a candidate mark for this style. Higher = better. Deterministic. */
  function score(c, style){
    const len = c.end - c.start;
    let s = weight(c.playType) * 10;
    if(style === 'social') s -= Math.max(0, len - 4) * 4;        // short beats long on social
    else s -= Math.max(0, len - 8) * 2;
    if(c.category === 'B-roll') s -= 30;
    return s;
  }

  /**
   * @param {{style:string, playerId:string, targetDuration:number,
   *   candidates:{id:string, playType:string, start:number, end:number, category:string, playerIds:string[], label:string}[],
   *   variation?:number}} input
   */
  function propose(input){
    const style = STYLES[input.style] ? input.style : 'hype';
    const target = Number(input.targetDuration) || 30;
    const pool = input.candidates.filter(c => !input.playerId || c.playerIds.includes(input.playerId));
    const ranked = pool.map(c => ({c, s: score(c, style)}))
      // Make it Better: a different, still deterministic, tie-break and a small reshuffle.
      .sort((a, b) => (b.s - a.s) || (input.variation ? (a.c.start - b.c.start) * (input.variation % 2 ? 1 : -1) : a.c.start - b.c.start));
    const picked = [];
    let total = 0;
    for(const r of ranked){
      const len = r.c.end - r.c.start;
      if(picked.length && total + len > target + 2) continue;
      picked.push(r); total += len;
      if(total >= target) break;
    }
    // Order: strongest play as the hook, then build up to the second strongest as the finish.
    let ordered = picked.map(r => r.c);
    if(ordered.length >= 3 && style !== 'clean'){
      const [hook, finish, ...rest] = ordered;
      rest.sort((a, b) => weight(a.playType) - weight(b.playType) || a.start - b.start);
      if(input.variation) rest.reverse();
      ordered = [hook, ...rest, finish];
    } else if(style === 'clean'){
      ordered = ordered.slice().sort((a, b) => a.clipOrder - b.clipOrder || a.start - b.start);
    }
    const k = STYLES[style].intensity;
    const fxList = [];
    ordered.forEach((c, i) => {
      const play = String(c.playType || '').toLowerCase();
      let preset = null;
      if(style === 'hype'){
        if(i === 0 && c.label) preset = 'player_intro';
        else if(i === ordered.length - 1 && ordered.length > 1) preset = 'clutch_finish';
        else if(BIG_SLOWMO.includes(play)) preset = 'slow_mo_impact';
        else if(SPEED.includes(play)) preset = 'speed_ramp';
        else preset = 'impact_zoom';
      } else if(style === 'clean'){
        preset = i === 0 && c.label ? 'player_intro' : (c.zoom && c.zoom !== 'Full' ? 'player_lock' : null);
      } else if(style === 'recruiting'){
        preset = i === 0 && c.label ? 'player_intro' : 'spotlight';
      } else if(style === 'social'){
        preset = SPEED.includes(play) ? 'speed_ramp' : (i % 2 ? 'beat_flash' : 'impact_zoom');
      }
      if(!preset) return;
      const d = fx.defaults(preset);
      fxList.push({markId: c.id, preset, intensity: Math.round(d.params.intensity * k) / 100,
        duration: d.params.duration, timing: d.timing, motion: d.params.motion, focus: d.params.focus});
    });
    const plays = ordered.map(c => c.playType).filter(Boolean);
    const reason = !ordered.length ? 'No marks for this player yet.'
      : style === 'clean' ? `${ordered.length} plays in game order, light framing so the play reads clearly.`
      : style === 'recruiting' ? `Name and number first, then ${ordered.length - 1} plays with the player highlighted so a coach can follow them.`
      : `Opens on the strongest play${plays[0] ? ' (' + plays[0] + ')' : ''}, builds through ${Math.max(0, ordered.length - 2)} more, finishes on ${plays[plays.length - 1] || 'a strong play'}.`;
    return {
      style, marks: ordered.map(c => c.id), fx: fxList, sequenceReason: reason, requiresApproval: true,
      estimatedSeconds: Math.round(ordered.reduce((a, c) => {
        const f = fxList.find(x => x.markId === c.id);
        return a + (f ? fx.outputDuration(toFx(f), c.end - c.start, 1) : c.end - c.start);
      }, 0) * 10) / 10,
      source: 'tapeman-rules-v1'
    };
  }

  /** Proposal fx entry → stored FX ({presetId, params, timing}). Intensity in proposals is 0..1. */
  function toFx(f){
    return fx.normalize(f.preset, {intensity: f.intensity <= 1 ? f.intensity * 100 : f.intensity, duration: f.duration, motion: f.motion, focus: f.focus}, f.timing);
  }

  /**
   * Validate an edit proposal (from the rules OR from Claude) against project state.
   * @param {any} p
   * @param {{markIds:Set<string>|string[], playerIds?:Set<string>|string[], marksById?:Object<string,{start:number,end:number}>, maxSeconds?:number}} ctx
   * @returns {{ok:boolean, errors:string[], value:any}}
   */
  function validate(p, ctx){
    const errors = [];
    const markIds = new Set(ctx.markIds), playerIds = ctx.playerIds ? new Set(ctx.playerIds) : null;
    if(!p || typeof p !== 'object') return {ok: false, errors: ['Proposal is not an object'], value: null};
    if(!STYLES[p.style]) errors.push('Unknown style: ' + p.style);
    if(!Array.isArray(p.marks) || !p.marks.length) errors.push('Proposal has no marks');
    else {
      const seen = new Set();
      p.marks.forEach(id => { if(!markIds.has(id)) errors.push('Mark does not exist: ' + id); if(seen.has(id)) errors.push('Mark listed twice: ' + id); seen.add(id); });
    }
    if(p.playerId != null && playerIds && !playerIds.has(p.playerId)) errors.push('Player does not exist: ' + p.playerId);
    if(p.fx != null && !Array.isArray(p.fx)) errors.push('fx must be a list');
    (Array.isArray(p.fx) ? p.fx : []).forEach((f, i) => {
      if(!f || !p.marks || !p.marks.includes(f.markId)) errors.push(`fx[${i}] points at a mark not in the sequence: ${f && f.markId}`);
      if(!f || !fx.preset(f.preset)) errors.push(`fx[${i}] unknown preset: ${f && f.preset}`);
      if(f && f.intensity != null && !(typeof f.intensity === 'number' && f.intensity >= 0 && f.intensity <= 1)) errors.push(`fx[${i}] intensity out of range 0..1: ${f.intensity}`);
      if(f && f.duration != null && !fx.CONTROLS.duration.some(o => o.v === f.duration)) errors.push(`fx[${i}] bad duration: ${f.duration}`);
      if(f && f.timing != null && !fx.CONTROLS.timing.some(o => o.v === f.timing)) errors.push(`fx[${i}] bad timing: ${f.timing}`);
      if(f && f.motion != null && !fx.CONTROLS.motion.some(o => o.v === f.motion)) errors.push(`fx[${i}] bad motion: ${f.motion}`);
      if(f && f.focus != null && !fx.CONTROLS.focus.some(o => o.v === f.focus)) errors.push(`fx[${i}] bad focus: ${f.focus}`);
    });
    if(Array.isArray(p.fx)){ const per = {}; p.fx.forEach(f => { if(f){ per[f.markId] = (per[f.markId] || 0) + 1; } }); Object.keys(per).forEach(id => { if(per[id] > 1) errors.push('More than one FX on mark ' + id); }); }
    if(ctx.marksById && Array.isArray(p.marks)){
      let secs = 0;
      p.marks.forEach(id => { const m = ctx.marksById[id]; if(m){ if(!(m.end > m.start)) errors.push('Mark has no length: ' + id); secs += Math.max(0, m.end - m.start); } });
      if(!(secs > 0)) errors.push('Output would be empty');
      if(ctx.maxSeconds && secs > ctx.maxSeconds) errors.push(`Output too long: ${secs.toFixed(1)}s > ${ctx.maxSeconds}s`);
    }
    if(p.requiresApproval !== true) errors.push('Proposal must require approval');
    return {ok: !errors.length, errors, value: errors.length ? null : p};
  }

  /**
   * Turn Claude's raw JSON (from /api/hype) into a proposal for validate().
   * Keeps only candidate marks (in Claude's order, once each) and fx that point at them; fills in
   * everything the server never decides (approval flag, estimate, source). validate() is still the gate.
   * Returns null when there is nothing usable, so the caller falls back to the local rules.
   */
  function fromRemote(raw, input, model){
    if(!raw || typeof raw !== 'object' || !Array.isArray(raw.marks)) return null;
    const byId = Object.fromEntries(input.candidates.map(c => [c.id, c]));
    const seen = new Set(), marks = [];
    raw.marks.forEach(id => { if(typeof id === 'string' && byId[id] && !seen.has(id)){ seen.add(id); marks.push(id); } });
    if(!marks.length) return null;
    const used = new Set();
    const fxList = (Array.isArray(raw.fx) ? raw.fx : []).filter(f => f && seen.has(f.markId) && !used.has(f.markId) && used.add(f.markId)).map(f => ({
      markId: f.markId, preset: f.preset, intensity: f.intensity, duration: f.duration, timing: f.timing, motion: f.motion, focus: f.focus}));
    const p = {
      style: STYLES[raw.style] ? raw.style : input.style, marks, fx: fxList,
      sequenceReason: String(raw.sequenceReason || '').slice(0, 280) || `${marks.length} plays in the order Claude suggested.`,
      requiresApproval: true, estimatedSeconds: 0, source: 'claude:' + (model || 'unknown')
    };
    // Estimate only from fx that validate; a bad entry makes validate() fail later and triggers the fallback.
    p.estimatedSeconds = Math.round(marks.reduce((a, id) => { const c = byId[id], f = fxList.find(x => x.markId === id), len = c.end - c.start;
      try{ return a + (f ? fx.outputDuration(toFx(f), len, 1) : len); }catch(e){ return a + len; } }, 0) * 10) / 10;
    return p;
  }

  /** Cost to approve: Smart Edit, plus AI help for each "Make it Better" revision. */
  function approvalCost(revisions){ return pricing.COSTS.SMART_EDIT + (revisions || 0) * pricing.COSTS.AI_HELP; }

  /** Turn an approved proposal into per-mark changes for the caller to apply (and undo). */
  function plan(p){
    return p.marks.map((id, i) => { const f = (p.fx || []).find(x => x.markId === id); return {markId: id, rank: i + 1, fx: f ? toFx(f) : null}; });
  }

  return {STYLES, DURATIONS, propose, fromRemote, validate, plan, toFx, approvalCost, score, weight};
});
