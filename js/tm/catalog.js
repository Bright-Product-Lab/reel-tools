// @ts-check
/* Tape Man Content Library: Phase 2 seam (DATA-MODEL.md, Phase 2).
   SAMPLE records only: no hosted video, no real players, no statistics, no payments.
   Browsing is event-first underneath, with player-first search on top.
   A mock purchase spends tokens from the ledger and writes an Entitlement. */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.catalog = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  const EVENTS = [
    {id: 'ev_sample_fall', name: 'Sample Fall Classic', sport: 'basketball', dateStart: '2026-11-14', dateEnd: '2026-11-16', venue: 'Sample Sports Center', location: 'Houston, TX'},
    {id: 'ev_sample_holiday', name: 'Sample Holiday Hoops', sport: 'basketball', dateStart: '2026-12-19', dateEnd: '2026-12-21', venue: 'Sample Fieldhouse', location: 'Houston, TX'},
    {id: 'ev_sample_vb', name: 'Sample Spring Volleyball Invitational', sport: 'volleyball', dateStart: '2027-03-06', dateEnd: '2027-03-07', venue: 'Sample Arena', location: 'Houston, TX'}
  ];
  const GAMES = [
    {id: 'gm_fall_1', eventId: 'ev_sample_fall', teamA: 'Sample Team Red', teamB: 'Sample Team Blue', dateTime: '2026-11-14T10:00', court: 'Court 1'},
    {id: 'gm_fall_2', eventId: 'ev_sample_fall', teamA: 'Sample Team Red', teamB: 'Sample Team Gold', dateTime: '2026-11-15T13:30', court: 'Court 3'},
    {id: 'gm_hol_1', eventId: 'ev_sample_holiday', teamA: 'Sample Team Blue', teamB: 'Sample Team Gold', dateTime: '2026-12-19T18:00', court: 'Court 2'},
    {id: 'gm_vb_1', eventId: 'ev_sample_vb', teamA: 'Sample Team Red VB', teamB: 'Sample Team Blue VB', dateTime: '2027-03-06T09:00', court: 'Court 4'}
  ];
  // Player tags are jersey + team only; names are placeholders.
  const A = (id, eventId, gameId, type, title, description, tokenPrice, players) => ({
    id, eventId, gameId: gameId || undefined, ownerType: 'tapeman', ownerId: 'tapeman', type, title, description,
    previewRef: null, sourceRef: null, tokenPrice, rightsStatus: 'tapeman-owned (sample)', availability: 'sample', players: players || []});
  const ASSETS = [
    A('as_fall1_c12', 'ev_sample_fall', 'gm_fall_1', 'clip', '#12 Red · fast-break layup', 'Single play, wide angle', 4, [{team: 'Sample Team Red', number: '12'}]),
    A('as_fall1_c03', 'ev_sample_fall', 'gm_fall_1', 'clip', '#3 Blue · corner three', 'Single play, wide angle', 4, [{team: 'Sample Team Blue', number: '3'}]),
    A('as_fall1_s12', 'ev_sample_fall', 'gm_fall_1', 'sequence', '#12 Red · every touch, game 1', 'All marked plays for one player in one game', 12, [{team: 'Sample Team Red', number: '12'}]),
    A('as_fall1_g', 'ev_sample_fall', 'gm_fall_1', 'game', 'Full game: Red vs Blue', 'Whole game, wide angle', 20, [{team: 'Sample Team Red', number: '*'}, {team: 'Sample Team Blue', number: '*'}]),
    A('as_fall2_s12', 'ev_sample_fall', 'gm_fall_2', 'sequence', '#12 Red · every touch, game 2', 'All marked plays for one player in one game', 12, [{team: 'Sample Team Red', number: '12'}]),
    A('as_fall_pass', 'ev_sample_fall', null, 'event_pass', 'Event pass: Sample Fall Classic', 'Every game Tape Man filmed at this event', 45, [{team: '*', number: '*'}]),
    A('as_hol1_c07', 'ev_sample_holiday', 'gm_hol_1', 'clip', '#7 Gold · block', 'Single play, wide angle', 4, [{team: 'Sample Team Gold', number: '7'}]),
    A('as_hol1_g', 'ev_sample_holiday', 'gm_hol_1', 'game', 'Full game: Blue vs Gold', 'Whole game, wide angle', 20, [{team: 'Sample Team Blue', number: '*'}, {team: 'Sample Team Gold', number: '*'}]),
    A('as_vb1_c12', 'ev_sample_vb', 'gm_vb_1', 'clip', '#12 Red VB · kill', 'Single play, wide angle', 4, [{team: 'Sample Team Red VB', number: '12'}])
  ];
  const TYPE_LABEL = {clip: 'Clip', sequence: 'Sequence', game: 'Game access', event_pass: 'Event pass', photo_pack: 'Photo pack'};

  const events = () => EVENTS.slice().sort((a, b) => a.dateStart < b.dateStart ? 1 : -1);
  const gamesFor = eventId => GAMES.filter(g => g.eventId === eventId);
  const assetsFor = (eventId, gameId) => ASSETS.filter(a => a.eventId === eventId && (!gameId || a.gameId === gameId || !a.gameId));
  const asset = id => ASSETS.find(a => a.id === id) || null;
  const event = id => EVENTS.find(e => e.id === id) || null;
  const game = id => GAMES.find(g => g.id === id) || null;

  /** Player-first search: "#12", "12", "red 12", or a team name. Matches jersey and team tags only. */
  function searchPlayer(q){
    const s = String(q || '').toLowerCase().trim();
    if(!s) return [];
    const num = (s.match(/#?\s*(\d{1,3})\b/) || [])[1] || null;
    const words = s.replace(/#?\s*\d{1,3}\b/, '').trim();
    return ASSETS.filter(a => a.players.some(p => {
      const numOk = !num || p.number === num;
      const teamOk = !words || (p.team !== '*' && p.team.toLowerCase().includes(words));
      return numOk && teamOk && (num ? p.number !== '*' : true);
    }));
  }

  /* ---------- entitlements (mock, this browser only) ---------- */
  function createEntitlements(storage, opts){
    const now = (opts && opts.now) || (() => new Date().toISOString());
    let list = (storage.load() || []).slice();
    const api = {
      list: () => list.slice(),
      has: assetId => list.some(e => e.contentAssetId === assetId),
      /** Covered if bought directly or through an event pass / game access that contains it. */
      covers(assetId){
        const a = asset(assetId); if(!a) return false;
        return list.some(e => { const b = asset(e.contentAssetId); if(!b) return false;
          return b.id === a.id || (b.type === 'event_pass' && b.eventId === a.eventId) || (b.type === 'game' && b.gameId && b.gameId === a.gameId); });
      },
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
   * No payment happens. If the spend fails, nothing is granted.
   */
  function purchase(assetId, wallet, entitlements){
    const a = asset(assetId);
    if(!a) throw new Error('Unknown content: ' + assetId);
    if(entitlements.covers(assetId)) return {already: true, entitlement: null, entry: null};
    const entry = wallet.spend(a.tokenPrice, 'Tape Man Content: ' + a.title, 'content_asset', a.id);
    const entitlement = entitlements.grant(a.id, wallet.userId);
    return {already: false, entitlement, entry};
  }

  return {EVENTS, GAMES, ASSETS, TYPE_LABEL, events, gamesFor, assetsFor, asset, event, game, searchPlayer, createEntitlements, purchase};
});
