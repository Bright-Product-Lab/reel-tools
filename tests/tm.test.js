// Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../js/tm/pricing.js');
const tokens = require('../js/tm/tokens.js');
const domain = require('../js/tm/domain.js');
const fx = require('../js/tm/fx.js');
const se = require('../js/tm/smart-edit.js');
const catalog = require('../js/tm/catalog.js');

/* ---------------- pricing ---------------- */
test('fixed prices match TOKEN-ECONOMY.md', () => {
  assert.equal(pricing.COSTS.EXPORT, 10);
  assert.equal(pricing.COSTS.AI_HELP, 3);
  assert.equal(pricing.COSTS.SMART_EDIT, 5);
  assert.equal(pricing.COSTS.FX_APPLICATION, 1);
  assert.equal(pricing.COSTS.PLAYER_TRACKING, 5);
  assert.equal(pricing.COSTS.PREVIEW, 0);
  assert.ok(Object.isFrozen(pricing.COSTS));
});
test('bundle = clip + 3 FX + AI help + export + 10 bonus', () => {
  const labels = pricing.BUNDLE.includes.map(x => x.label);
  assert.deepEqual(labels, ['1 clip', '3 FX', 'AI help', '1 export']);
  assert.equal(pricing.bundleTokens(), 3 + 3 + 10);
  assert.equal(pricing.BUNDLE.bonusTokens, 10);
});

/* ---------------- tokens ---------------- */
const wallet = (init) => tokens.createWallet(tokens.memoryAdapter(init), {now: () => '2026-12-01T00:00:00Z'});
test('balance is the sum of the ledger', () => {
  const w = wallet();
  w.grant(50, 'start'); w.spend(10, 'export'); w.refund(10, 'failed export'); w.bonus(10, 'bundle');
  assert.equal(w.balance(), 60);
  assert.equal(w.entries().length, 4);
  assert.equal(w.entries()[1].amount, -10);
  assert.equal(w.entries()[1].type, 'spend');
});
test('spend fails cleanly when short, recording nothing', () => {
  const w = wallet(); w.grant(5, 'start');
  assert.throws(() => w.spend(10, 'export'), tokens.InsufficientTokens);
  assert.equal(w.entries().length, 1);
  assert.equal(w.balance(), 5);
});
test('preview cost 0 never records an entry', () => {
  const w = wallet(); w.grant(5, 'x');
  assert.equal(w.spend(pricing.COSTS.PREVIEW, 'preview'), null);
  assert.equal(w.entries().length, 1);
});
test('a failed action does not spend', async () => {
  const w = wallet(); w.grant(20, 'x');
  await assert.rejects(w.spendOnSuccess(10, 'export', async () => { throw new Error('render failed'); }));
  assert.equal(w.balance(), 20);
  await w.spendOnSuccess(10, 'export', async () => 'ok', 'edit', 'e1');
  assert.equal(w.balance(), 10);
  assert.equal(w.entries().at(-1).referenceId, 'e1');
});
test('start grant happens once', () => {
  const w = wallet(); w.ensureStartGrant(50); w.ensureStartGrant(50);
  assert.equal(w.balance(), 50);
});

/* ---------------- domain ---------------- */
const team = {id: 't1', name: 'Grand Oaks', opponent: 'Cy Springs', sport: 'basketball', home: '#000', away: '#fff',
  players: [{name: 'Player Twelve', number: '12'}, {name: 'Player Three', number: '3'}]};
const rawMark = (id, start, end, play, who, extra) => Object.assign({id, start, end, team: 'Grand Oaks', category: 'Team', zoom: 'Zoom L',
  players: who.map(n => team.players.find(p => p.number === n)), plays: play ? [play] : [], directions: [], notes: []}, extra || {});
const clips = [{id: 'c1', name: 'clip1', url: 'blob:1', duration: 30, fps: 30, marks: [
  rawMark('m1', 1, 4, 'Dunk', ['12']), rawMark('m2', 5, 9, 'Steal', ['12']), rawMark('m3', 10, 13, 'Layup', ['3']),
  rawMark('m4', 14, 18, '3-Pointer', ['12']), rawMark('m5', 20, 23, 'Block', ['12'])]}];

test('maps Reel Bin data to domain models without changing it', () => {
  const before = JSON.stringify(clips);
  const players = domain.toPlayers(team);
  assert.equal(players[0].id, 't1#12');
  assert.equal(players[0].jerseyNumber, '12');
  const all = domain.allMarks(clips, team);
  assert.equal(all.length, 5);
  assert.deepEqual(all[0].mark.playerIds, ['t1#12']);
  assert.equal(all[0].mark.playType, 'Dunk');
  assert.equal(all[0].mark.zoomIntent, 'Zoom L');
  assert.equal(JSON.stringify(clips), before);
  const proj = domain.toProject(team, 't1#12');
  assert.equal(proj.sourceMode, 'local');
  assert.equal(proj.selectedPlayerId, 't1#12');
});
test('FX attaches to a mark, and reset removes FX but keeps the mark', () => {
  const m = rawMark('mx', 0, 3, 'Dunk', ['12']);
  domain.setFx(m, fx.defaults('impact_zoom'));
  assert.equal(m.fxPresetId, 'impact_zoom');
  assert.equal(domain.getFx(m).params.intensity, 60);
  assert.deepEqual(domain.fxFieldsOf(m).fxPresetId, 'impact_zoom');
  domain.clearFx(m);
  assert.equal(m.fxPresetId, undefined);
  assert.equal(m.id, 'mx'); assert.equal(m.start, 0); assert.equal(domain.getFx(m), null);
});
test('a mark without FX exports no FX fields (old files unchanged)', () => {
  assert.deepEqual(domain.fxFieldsOf(rawMark('a', 0, 1, '', [])), {});
});

/* ---------------- fx ---------------- */
test('exactly the 10 presets from FX-SYSTEM.md', () => {
  assert.deepEqual(fx.PRESETS.map(p => p.name), ['Impact Zoom', 'Player Lock', 'Speed Ramp', 'Freeze Frame', 'Spotlight', 'Beat Flash', 'Camera Shake', 'Slow-Mo Impact', 'Player Intro', 'Clutch Finish']);
  fx.PRESETS.forEach(p => { assert.equal(p.tokenCost, 1); assert.ok(p.supportedSports.includes('volleyball')); });
});
test('normalize clamps bad params instead of breaking', () => {
  const n = fx.normalize('impact_zoom', {intensity: 400, duration: 'forever', motion: 'warp', focus: 'crowd'}, 'later');
  assert.deepEqual(n.params, {intensity: 100, duration: 'short', motion: 'smooth', focus: 'player'});
  assert.equal(n.timing, 'centered');
  assert.throws(() => fx.normalize('fusion_node', {}));
});
test('every preset is deterministic and stays inside the quality caps', () => {
  for(const p of fx.PRESETS){
    for(const intensity of [0, 50, 100]) for(const motion of ['none', 'smooth', 'aggressive']) for(const timing of ['before', 'during', 'after', 'centered']){
      const f = fx.normalize(p.id, {intensity, duration: 'long', motion, focus: 'player'}, timing);
      for(let t = 0; t <= 4; t += 0.05){
        const a = fx.ops(f, t, 4, 0.3), b = fx.ops(f, t, 4, 0.3);
        assert.deepEqual(a, b);
        assert.ok(a.zoom >= 1 && a.zoom <= fx.CAP.zoom, p.id + ' zoom ' + a.zoom);
        assert.ok(a.flash >= 0 && a.flash <= fx.CAP.flash);
        assert.ok(Math.abs(a.dx) <= fx.CAP.shake && Math.abs(a.dy) <= fx.CAP.shake);
        const r = fx.rateAt(f, t, 4);
        assert.ok(r >= fx.CAP.minRate && r <= fx.CAP.maxRate, p.id + ' rate ' + r);
      }
    }
  }
});
test('each preset actually does something visible at default settings', () => {
  for(const p of fx.PRESETS){
    const f = fx.defaults(p.id), len = 4;
    let changed = false;
    for(let t = 0; t <= len; t += 0.02){
      const o = fx.ops(f, t, len, 0.5);
      if(o.zoom > 1.001 || o.flash > 0 || o.spot > 0 || o.label > 0 || o.dx !== 0 || fx.rateAt(f, t, len) !== 1) changed = true;
    }
    if(fx.freezeOf(f, len)) changed = true;
    assert.ok(changed, p.id + ' has no effect');
  }
});
test('zero intensity Impact Zoom leaves the frame alone', () => {
  const f = fx.normalize('impact_zoom', {intensity: 0});
  for(let t = 0; t <= 3; t += 0.1) assert.equal(fx.ops(f, t, 3).zoom, 1);
});
test('freeze and slow-mo lengthen the output; no FX keeps it', () => {
  assert.equal(Math.round(fx.outputDuration(null, 4, 1) * 100) / 100, 4);
  assert.ok(fx.outputDuration(fx.defaults('freeze_frame'), 4, 1) > 4.5);
  assert.ok(fx.outputDuration(fx.defaults('slow_mo_impact'), 4, 1) > 4.2);
  assert.ok(fx.outputDuration(fx.defaults('impact_zoom'), 4, 2) < 2.01);
});
test('lower third uses roster data only', () => {
  assert.equal(fx.labelFor({players: [{name: 'Player Twelve', number: '12'}]}), '#12 PLAYER TWELVE');
  assert.equal(fx.labelFor({players: []}), '');
});

/* ---------------- smart edit ---------------- */
const candidates = domain.allMarks(clips, team).map(({mark, clip}, i) => ({id: mark.id, playType: mark.playType, start: mark.start, end: mark.end,
  category: mark.category, playerIds: mark.playerIds, label: '#12 PLAYER TWELVE', zoom: mark.zoomIntent, clipOrder: 0}));
const ctxFor = () => ({markIds: candidates.map(c => c.id), playerIds: domain.toPlayers(team).map(p => p.id),
  marksById: Object.fromEntries(candidates.map(c => [c.id, c])), maxSeconds: 120});

test('Make it Hype for #12 returns a valid, deterministic proposal', () => {
  const a = se.propose({style: 'hype', playerId: 't1#12', targetDuration: 30, candidates});
  const b = se.propose({style: 'hype', playerId: 't1#12', targetDuration: 30, candidates});
  assert.deepEqual(a, b);
  assert.equal(a.requiresApproval, true);
  assert.ok(!a.marks.includes('m3'), 'player #3 mark excluded');
  assert.equal(a.marks[0], 'm1', 'dunk is the hook');
  assert.equal(a.fx[0].preset, 'player_intro');
  assert.equal(a.fx.at(-1).preset, 'clutch_finish');
  const v = se.validate(a, ctxFor());
  assert.deepEqual(v.errors, []);
  assert.ok(v.ok);
});
test('every style validates', () => {
  for(const style of Object.keys(se.STYLES)){
    const p = se.propose({style, playerId: 't1#12', targetDuration: 15, candidates});
    assert.ok(se.validate(p, ctxFor()).ok, style + ': ' + se.validate(p, ctxFor()).errors.join('; '));
  }
});
test('validator rejects made-up ids, presets and out-of-range numbers (AI cannot mutate state)', () => {
  const bad = {style: 'hype', marks: ['m1', 'ghost'], playerId: 'nobody', requiresApproval: true,
    fx: [{markId: 'm1', preset: 'fusion_node', intensity: 3}, {markId: 'm9', preset: 'impact_zoom'}]};
  const v = se.validate(bad, ctxFor());
  assert.equal(v.ok, false);
  const text = v.errors.join('\n');
  assert.match(text, /Mark does not exist: ghost/);
  assert.match(text, /Player does not exist: nobody/);
  assert.match(text, /unknown preset: fusion_node/);
  assert.match(text, /intensity out of range/);
  assert.match(text, /not in the sequence: m9/);
  assert.equal(se.validate({style: 'hype', marks: ['m1'], requiresApproval: false}, ctxFor()).ok, false);
  assert.equal(se.validate({style: 'hype', marks: ['m1', 'm2'], requiresApproval: true}, Object.assign(ctxFor(), {maxSeconds: 3})).ok, false);
});
test('approval plan gives rank + normalized FX per mark', () => {
  const p = se.propose({style: 'hype', playerId: 't1#12', targetDuration: 30, candidates});
  const plan = se.plan(p);
  assert.equal(plan[0].rank, 1);
  assert.equal(plan[0].fx.presetId, 'player_intro');
  assert.ok(plan.every(x => x.fx === null || x.fx.params.intensity <= 100));
  assert.equal(se.approvalCost(0), 5); assert.equal(se.approvalCost(1), 8);
});
test('Make it Better gives a different order but still validates', () => {
  const a = se.propose({style: 'hype', playerId: 't1#12', targetDuration: 30, candidates});
  const b = se.propose({style: 'hype', playerId: 't1#12', targetDuration: 30, candidates, variation: 1});
  assert.notDeepEqual(a.marks, b.marks);
  assert.ok(se.validate(b, ctxFor()).ok);
});

/* ---------------- catalog ---------------- */
test('library sells templates and effect packs, never footage (UIL)', () => {
  assert.ok(catalog.collections().length >= 2);
  const types = new Set(catalog.ASSETS.map(a => a.type));
  assert.deepEqual([...types].sort(), ['fx_pack', 'template']);
  assert.ok(catalog.ASSETS.every(a => /sample/i.test(a.rightsStatus) && a.sourceRef === null && a.previewRef === null));
  assert.ok(!catalog.ASSETS.some(a => ['clip', 'sequence', 'game', 'event_pass'].includes(a.type)), 'no footage types');
  assert.ok(catalog.ASSETS.filter(a => a.type === 'fx_pack').every(a => a.slots.every(s => fx.preset(s.presetId))), 'pack slots use real presets');
  assert.ok(catalog.search('slow motion').some(a => a.id === 'pk_clutch'));
  assert.equal(catalog.search('').length, 0);
});
test('mock purchase spends tokens and grants an entitlement; no balance, no grant; coming-soon is not for sale', () => {
  const w = wallet(); w.grant(50, 'start');
  const ents = catalog.createEntitlements(tokens.memoryAdapter());
  const r = catalog.purchase('pk_gameday', w, ents);
  assert.equal(w.balance(), 42);
  assert.equal(r.entitlement.contentAssetId, 'pk_gameday');
  assert.ok(ents.covers('pk_gameday') && !ents.covers('pk_clutch'));
  assert.equal(catalog.purchase('pk_gameday', w, ents).already, true);
  assert.throws(() => catalog.purchase('tp_intro', w, ents), /Coming soon/);
  assert.equal(w.balance(), 42);
  const poor = wallet(); poor.grant(3, 'start');
  assert.throws(() => catalog.purchase('pk_clutch', poor, catalog.createEntitlements(tokens.memoryAdapter())), tokens.InsufficientTokens);
  assert.equal(poor.balance(), 3);
});
test('packPlan: hero slot first, others cycle, play order, only valid FX', () => {
  const pack = catalog.asset('pk_gameday');
  const plan = catalog.packPlan(pack, [{id: 'c', start: 30}, {id: 'a', start: 2}, {id: 'b', start: 10}, {id: 'd', start: 40}, {id: 'e', start: 50}, {id: 'f', start: 60}]);
  assert.deepEqual(plan.map(x => x.markId), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.equal(plan[0].presetId, 'impact_zoom');
  assert.deepEqual(plan.slice(1, 5).map(x => x.presetId), ['beat_flash', 'camera_shake', 'speed_ramp', 'beat_flash']);
  plan.forEach(x => { const n = fx.normalize(x.presetId, x.params, x.timing); assert.ok(n.params.intensity >= 0 && n.params.intensity <= 100); });
  assert.deepEqual(catalog.packPlan(pack, []), []);
  assert.throws(() => catalog.packPlan(catalog.asset('tp_intro'), [{id: 'a', start: 1}]), /Not an effect pack/);
});

/* ---------------- Make it Hype via Claude (api/hype.js + fromRemote) ---------------- */
const hypeApi = require('../api/hype.js');
const cands = [
  {id: 'm1', playType: 'Dunk', start: 0, end: 5, category: 'Team', label: '#12 Name', playerIds: ['p'], clipOrder: 0},
  {id: 'm2', playType: 'Steal', start: 10, end: 14, category: 'Team', label: '#12 Name', playerIds: ['p'], clipOrder: 0},
  {id: 'm3', playType: 'Layup', start: 20, end: 25, category: 'Team', label: '', playerIds: ['p'], clipOrder: 0}];
const rin = {style: 'hype', playerId: 'p', targetDuration: 30, candidates: cands};
const vctx = {markIds: ['m1', 'm2', 'm3'], playerIds: ['p'], marksById: {m1: {start: 0, end: 5}, m2: {start: 10, end: 14}, m3: {start: 20, end: 25}}, maxSeconds: 300};
test('fromRemote keeps only real marks and real fx, and validate() still gates', () => {
  const good = se.fromRemote({style: 'hype', marks: ['m2', 'ghost', 'm1', 'm2'], sequenceReason: 'Opens on the steal.',
    fx: [{markId: 'm2', preset: 'speed_ramp', intensity: 0.6, duration: 'medium', timing: 'before', motion: 'smooth', focus: 'play'}, {markId: 'ghost', preset: 'impact_zoom'}]}, rin, 'test-model');
  assert.deepEqual(good.marks, ['m2', 'm1']);
  assert.equal(good.fx.length, 1);
  assert.equal(good.requiresApproval, true);
  assert.equal(good.source, 'claude:test-model');
  assert.ok(good.estimatedSeconds > 0);
  assert.ok(se.validate(good, vctx).ok);
  const bad = se.fromRemote({marks: ['m1'], fx: [{markId: 'm1', preset: 'explode', intensity: 9}]}, rin);
  assert.equal(se.validate(bad, vctx).ok, false, 'unknown preset and out-of-range intensity are rejected');
  assert.equal(se.fromRemote({marks: ['ghost']}, rin), null);
  assert.equal(se.fromRemote(null, rin), null);
  assert.equal(se.fromRemote({marks: 'm1'}, rin), null);
});
function fakeRes(){ const r = {code: 0, body: null, status(c){ r.code = c; return r; }, json(b){ r.body = b; return r; }}; return r; }
const goodBody = {style: 'hype', targetDuration: 30, variation: 0, candidates: cands.map(c => ({id: c.id, playType: c.playType, start: c.start, end: c.end, category: c.category, hasLabel: !!c.label, label: 'SECRET NAME', playerIds: ['p']}))};
test('api/hype: no key -> 503, bad input -> 400, GET -> 405', async () => {
  let r = fakeRes(); await hypeApi.handler({method: 'POST', body: goodBody}, r, {env: {}, fetch: () => { throw new Error('should not call'); }});
  assert.equal(r.code, 503);
  r = fakeRes(); await hypeApi.handler({method: 'POST', body: {...goodBody, style: 'nope'}}, r, {env: {ANTHROPIC_API_KEY: 'k'}});
  assert.equal(r.code, 400);
  r = fakeRes(); await hypeApi.handler({method: 'POST', body: {...goodBody, candidates: []}}, r, {env: {ANTHROPIC_API_KEY: 'k'}});
  assert.equal(r.code, 400);
  r = fakeRes(); await hypeApi.handler({method: 'GET'}, r, {env: {ANTHROPIC_API_KEY: 'k'}});
  assert.equal(r.code, 405);
});
test('api/hype: sends only play metadata to Claude, returns parsed JSON, survives upstream failure', async () => {
  let sent = null;
  const ok = async (url, init) => { sent = {url, init}; return {ok: true, json: async () => ({content: [{type: 'text', text: 'Here you go: {"marks":["m1","m2"],"fx":[],"sequenceReason":"x"} done'}]})}; };
  let r = fakeRes(); await hypeApi.handler({method: 'POST', body: goodBody}, r, {env: {ANTHROPIC_API_KEY: 'k'}, fetch: ok});
  assert.equal(r.code, 200); assert.deepEqual(r.body.proposal.marks, ['m1', 'm2']);
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.init.headers['x-api-key'], 'k');
  assert.ok(!/SECRET NAME|playerIds|label/.test(sent.init.body), 'no names or player ids leave the app: ' + sent.init.body);
  r = fakeRes(); await hypeApi.handler({method: 'POST', body: goodBody}, r, {env: {ANTHROPIC_API_KEY: 'k'}, fetch: async () => ({ok: false, status: 429})});
  assert.equal(r.code, 502);
  r = fakeRes(); await hypeApi.handler({method: 'POST', body: goodBody}, r, {env: {ANTHROPIC_API_KEY: 'k'}, fetch: async () => ({ok: true, json: async () => ({content: [{type: 'text', text: 'no json here'}]})})});
  assert.equal(r.code, 502);
  r = fakeRes(); await hypeApi.handler({method: 'POST', body: goodBody}, r, {env: {ANTHROPIC_API_KEY: 'k'}, fetch: async () => { throw new Error('net'); }});
  assert.equal(r.code, 502);
});

/* ---------------- Resolve timeline file (FCPXML) ---------------- */
const fcpxml = require('../js/fcpxml.js');
const fxIn = () => ({project: 'Anthony MS', folder: '/Volumes/Deep Bag/Sports #1', fps: '29.97', ext: '.MP4', size: 'hd',
  clips: {MVI_0768: {fps: 29.97, duration: 120, w: 1920, h: 1080, fileName: 'MVI_0768.MP4'}, A011C010: {fps: 59.94, duration: 90, w: 1920, h: 1080}},
  marks: [
    {clip: 'MVI_0768', start: 10.5, end: 14.2, players: [{name: 'Jackson', number: '3'}], plays: ['Layup'], category: 'Team', notes: ['nice <finish> & "go"']},
    {clip: 'A011C010', start: 5, end: 9, players: [{name: 'Jackson', number: '3'}, {name: 'Tiago', number: '12'}], plays: ['Steal'], category: 'Team', notes: []}
  ]});
test('fcpxml: one team timeline plus one per player, every mark trimmed to its in/out', () => {
  const r = fcpxml.build(fxIn());
  assert.equal(r.timelines, 3);          // Team + Jackson + Tiago
  assert.equal(r.clips, 2);
  assert.equal(r.marks, 2);
  assert.equal((r.xml.match(/<project /g) || []).length, 3);
  assert.equal((r.xml.match(/<asset-clip /g) || []).length, 2 + 2 + 1);   // team 2, Jackson 2, Tiago 1
  assert.match(r.xml, /<fcpxml version="1\.9">/);
});
test('fcpxml: times sit on whole frames of the right grid', () => {
  const r = fcpxml.build(fxIn());
  // 3.7 s at 29.97 = 111 frames of 1001/30000s
  assert.match(r.xml, /duration="111111\/30000s"/);
  // start 10.5 s on a 29.97 asset = 315 frames
  assert.match(r.xml, /start="315315\/30000s"/);
  // 59.94 asset: 5 s = 300 frames of 1001/60000s
  assert.match(r.xml, /start="300300\/60000s"/);
  for(const m of r.xml.matchAll(/(?:start|duration|offset)="(\d+)\/(\d+)s"/g)) assert.ok(Number(m[1]) % 1001 === 0 || Number(m[1]) % 100 === 0 || m[1] === '0', m[0]);
});
test('fcpxml: media path is a percent-encoded file URL; names are XML-escaped; well formed', () => {
  const r = fcpxml.build(fxIn());
  assert.match(r.xml, /src="file:\/\/\/Volumes\/Deep%20Bag\/Sports%20%231\/MVI_0768\.MP4"/);
  assert.match(r.xml, /A011C010\.MP4/);                                  // unknown file name falls back to clip name + chosen type
  assert.match(r.xml, /nice &lt;finish&gt; &amp; &quot;go&quot;/);
  const stack = []; let ok = true;
  for(const m of r.xml.replace(/<\?[^>]*\?>|<!DOCTYPE[^>]*>/g, '').matchAll(/<(\/?)([A-Za-z-]+)[^>]*?(\/?)>/g)){
    if(m[3]) continue;
    if(m[1]){ if(stack.pop() !== m[2]) ok = false; } else stack.push(m[2]);
  }
  assert.ok(ok && stack.length === 0, 'tags balance');
});
test('fcpxml: the 1-clip test file has one timeline and one clip, and unknown fps is flagged', () => {
  const inp = fxIn(); inp.limit = 1; inp.project = 'Reel Bin Test'; delete inp.clips.MVI_0768.fps;
  const r = fcpxml.build(inp);
  assert.equal(r.timelines, 1); assert.equal(r.marks, 1);
  assert.match(r.xml, /<project name="Reel Bin Test">/);
  assert.ok(r.warnings.some(w => w.includes('MVI_0768')));
});

/* ---------------- project helpers ---------------- */
const plib = require('../js/projectlib.js');
function fakeDir(tree, kind){
  const d = {kind: 'directory', created: {}, async *entries(){ for(const k of Object.keys(tree)){ yield [k, tree[k] === null ? {kind: 'file'} : fakeDir(tree[k])]; } },
    async getDirectoryHandle(n, o){ if(!(n in tree)){ if(!(o && o.create)) throw new Error('NotFound'); tree[n] = {}; } return fakeDir(tree[n]); }};
  return d;
}
test('projectlib: scan finds clips in subfolders and reports missing ones', async () => {
  const dir = fakeDir({'MVI_0768.MP4': null, fishbowl: {'A011C010_08m42s.mp4': null, deeper: {'A011C019.MOV': null}}, '.hidden': {'MVI_9.MP4': null}, 'notes.txt': null});
  const r = await plib.scan(dir, ['MVI_0768', 'A011C010_08m42s', 'A011C019', 'MVI_9', 'Nope']);
  assert.equal(r.found.MVI_0768, 'MVI_0768.MP4');
  assert.equal(r.found.A011C010_08m42s, 'fishbowl/A011C010_08m42s.mp4');
  assert.equal(r.found.A011C019, 'fishbowl/deeper/A011C019.MOV');
  assert.deepEqual(r.missing.sort(), ['MVI_9', 'Nope']);       // hidden folders skipped
  assert.equal(r.scanned, 3);
});
test('projectlib: match is case-insensitive and depth is capped', async () => {
  const dir = fakeDir({a: {b: {c: {'Deep.MP4': null}}}, 'clip.mp4': null});
  assert.equal((await plib.scan(dir, ['CLIP'])).found.CLIP, 'clip.mp4');
  assert.deepEqual((await plib.scan(dir, ['Deep'], 1)).missing, ['Deep']);
  assert.equal((await plib.scan(dir, ['Deep'], 5)).found.Deep, 'a/b/c/Deep.MP4');
});
test('projectlib: createLayout makes Project/Clips and Project/Marks, name made safe', async () => {
  const tree = {};
  const made = await plib.createLayout(fakeDir(tree), 'Cy Springs: vs/Falcons 12-06?');
  assert.equal(made.rootName, 'Cy Springs vsFalcons 12-06');
  assert.deepEqual(Object.keys(tree[made.rootName]).sort(), ['Clips', 'Marks']);
  assert.deepEqual(plib.layout('').subs, ['Clips', 'Marks']);
});
