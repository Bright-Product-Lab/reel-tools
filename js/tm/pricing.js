// @ts-check
/* Tape Man token prices. The only place costs live (TOKEN-ECONOMY.md).
   Starting hypotheses, not final prices: change them here and nothing else changes. */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.pricing = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  const COSTS = Object.freeze({
    EXPORT: 10,
    AI_HELP: 3,
    SMART_EDIT: 5,
    FX_APPLICATION: 1,
    PLAYER_TRACKING: 5,
    PREVIEW: 0
  });
  /** Mock grant a new device starts with (Phase 1 only; production balance is server-side). */
  const START_GRANT = 50;
  /** Customer-facing bundle: clip + 3 FX + AI help + one export + 10 bonus tokens. */
  const BUNDLE = Object.freeze({
    id: 'starter-bundle',
    name: 'Player Clip Bundle',
    includes: [
      {label: '1 clip', tokens: 0, note: 'your clip or one Tape Man clip'},
      {label: '3 FX', tokens: 3 * COSTS.FX_APPLICATION},
      {label: 'AI help', tokens: COSTS.AI_HELP},
      {label: '1 export', tokens: COSTS.EXPORT}
    ],
    bonusTokens: 10
  });
  const bundleTokens = () => BUNDLE.includes.reduce((a, x) => a + x.tokens, 0);
  return {COSTS, START_GRANT, BUNDLE, bundleTokens};
});
