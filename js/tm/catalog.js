// @ts-check
/* Tape Man Content Library: Phase 2 seam (DATA-MODEL.md, Phase 2).
   Reframed 2026-12-02 (UIL: no full-game hosting, see docs/SPRINT-01-DECISIONS.md):
   the library sells templates and effect packs, never footage. Users bring their own video.
   SAMPLE records only: no hosted video, no payments.
   An fx_pack is a named set of FX slots that Use-in-project applies to the user's own marks.
   A template (intro, outro, title card) is listed as coming soon until a renderer exists.
   A mock purchase spends tokens from the ledger and writes an Entitlement. */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.catalog = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  const COLLECTIONS = [
    {id: 'col_hype', name: 'Hype Packs', blurb: 'Effect sets that style every mark in a clip', sport: 'any'},
    {id: 'col_templates', name: 'Intros, Outros & Titles', blurb: 'Branded cards for the start and end of a reel', sport: 'any'}
  ];
  const slot = (presetId, over) => Object.assign({presetId}, over || {});
  const A = (id, collectionId, type, title, description, tokenPrice, extra) => Object.assign({
    id, collectionId, ownerType: 'tapeman', ownerId: 'tapeman', type, title, description,
    previewRef: null, sourceRef: null, tokenPrice, rightsStatus: 'tapeman-owned (sample)', availability: 'sample', tags: []}, extra || {});
  /* Slot 0 is the hero play (rank 1). Other marks take slots 1.. in order, cycling. */
  const ASSETS = [
    A('pk_gameday', 'col_hype', 'fx_pack', 'Game Day Hype', 'Hard zoom on the top play, flash and shake on the rest', 8,
      {tags: ['hype', 'energy'], slots: [slot('impact_zoom', {params: {intensity: 70}}), slot('beat_flash'), slot('camera_shake'), slot('speed_ramp')]}),
    A('pk_clutch', 'col_hype', 'fx_pack', 'Clutch Moments', 'Slow-mo and freeze on the plays that decide games', 8,
      {tags: ['slow motion', 'emphasis'], slots: [slot('slow_mo_impact', {params: {intensity: 65}}), slot('freeze_frame'), slot('clutch_finish')]}),
    A('pk_spotlight', 'col_hype', 'fx_pack', 'Spotlight Reel', 'Keeps the eye on one athlete: spotlight and steady framing', 6,
      {tags: ['recruiting', 'focus'], slots: [slot('spotlight', {params: {intensity: 55}}), slot('player_lock'), slot('player_lock')]}),
    A('tp_intro', 'col_templates', 'template', 'Tape Man intro sting', 'Short logo opener for the start of a reel', 6, {availability: 'coming-soon', tags: ['intro']}),
    A('tp_title', 'col_templates', 'template', 'Player title card', 'Name, number and team over a held frame', 5, {availability: 'coming-soon', tags: ['title', 'recruiting']}),
    A('tp_outro', 'col_templates', 'template', 'Follow-us outro', 'Closing card with handle and contact', 5, {availability: 'coming-soon', tags: ['outro']})
  ];
  const TYPE_LABEL = {fx_pack: 'Effect pack', template: 'Template'};

  const collections = () => COLLECTIONS.slice();
  const collection = id => COLLECTIONS.find(c => c.id === id) || null;
  const assetsIn = collectionId => ASSETS.filter(a => a.collectionId === collectionId);
  const asset = id => ASSETS.find(a => a.id === id) || null;
  const available = a => !!a && a.availability !== 'coming-soon';

  /** Text search over title, description, tags and effect names. */
  function search(q){
    const s = String(q || '').toLowerCase().trim();
    if(!s) return [];
    return ASSETS.filter(a => [a.title, a.description].concat(a.tags || [], (a.slots || []).map(x => x.presetId.replace(/_/g, ' '))).some(t => t.toLowerCase().includes(s)));
  }

  /* ---------- entitlements (mock, this browser only) ---------- */
  function createEntitlements(storage, opts){
    const now = (opts && opts.now) || (() => new Date().toISOString());
    let list = (storage.load() || []).slice();
    const api = {
      list: () => list.slice(),
      has: assetId => list.some(e => e.contentAssetId === assetId),
      covers(assetId){ return !!asset(assetId) && list.some(e => e.contentAssetId === assetId); },
      grant(assetId, userId){
        if(!asset(assetId)) throw new Error('Unknown content: ' + assetId);
        const e = {id: 'ent_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), userId: userId || 'local-operator', contentAssetId: assetId, grantedAt: now()};
        list.push(e); storage.save(list); return e;
      }
    };
    return api;
  }

  /**
   * Mock purchase: spend the asset's token price, then write the entitlement.
   * No payment happens. If the spend fails, nothing is granted. Coming-soon items cannot be bought.
   */
  function purchase(assetId, wallet, entitlements){
    const a = asset(assetId);
    if(!a) throw new Error('Unknown content: ' + assetId);
    if(!available(a)) throw new Error('Coming soon: ' + a.title);
    if(entitlements.covers(assetId)) return {already: true, entitlement: null, entry: null};
    const entry = wallet.spend(a.tokenPrice, 'Tape Man Content: ' + a.title, 'content_asset', a.id);
    const entitlement = entitlements.grant(a.id, wallet.userId);
    return {already: false, entitlement, entry};
  }

  /**
   * Pure: which FX each mark gets from a pack. `marks` = [{id, start}] in any order.
   * Marks are ordered by start time; the first gets slot 0, the rest cycle through slots 1.. .
   * Returns [{markId, presetId, params, timing}] with params/timing left for fx.normalize.
   */
  function packPlan(pack, marks){
    if(!pack || pack.type !== 'fx_pack' || !(pack.slots || []).length) throw new Error('Not an effect pack');
    const ms = (marks || []).slice().sort((a, b) => (a.start || 0) - (b.start || 0));
    const rest = pack.slots.length > 1 ? pack.slots.slice(1) : pack.slots;
    return ms.map((m, i) => {
      const sl = i === 0 ? pack.slots[0] : rest[(i - 1) % rest.length];
      return {markId: m.id, presetId: sl.presetId, params: sl.params || null, timing: sl.timing || null};
    });
  }

  return {COLLECTIONS, ASSETS, TYPE_LABEL, collections, collection, assetsIn, asset, available, search, createEntitlements, purchase, packPlan};
});
