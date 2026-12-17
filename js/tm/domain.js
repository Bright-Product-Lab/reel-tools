// @ts-check
/* Tape Man domain layer (DATA-MODEL.md) over the existing Reel Bin data.
   Reel Bin stays the source of truth: these functions READ its teams/clips/marks and
   return typed views. The only writes are the optional FX fields on a mark, which keep
   every existing export/import file valid. */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.domain = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  /**
   * @typedef {Object} Team
   * @property {string} id
   * @property {string} name
   * @property {string} school
   * @property {string} homeJersey
   * @property {string} awayJersey
   */
  /**
   * @typedef {Object} Player
   * @property {string} id            stable: teamId + '#' + jersey (or name when no number)
   * @property {string} teamId
   * @property {string} name
   * @property {string} jerseyNumber
   * @property {string} position
   */
  /**
   * @typedef {Object} Project
   * @property {string} id
   * @property {string} name
   * @property {string} sport
   * @property {string} date
   * @property {string} opponent
   * @property {string} teamId
   * @property {string|null} selectedPlayerId
   * @property {'local'|'catalog'} sourceMode
   */
  /**
   * @typedef {Object} Clip
   * @property {string} id
   * @property {string} projectId
   * @property {string} sourceRef     file name (local media is never uploaded)
   * @property {string} fileName
   * @property {number|null} duration
   * @property {{fps:(number|null), loaded:boolean}} metadata
   */
  /**
   * @typedef {Object} FXParams
   * @property {number} intensity     0..100
   * @property {'short'|'medium'|'long'} duration
   * @property {'none'|'smooth'|'aggressive'} motion
   * @property {'player'|'ball'|'play'} focus
   */
  /**
   * @typedef {Object} Mark
   * @property {string} id
   * @property {string} clipId
   * @property {string[]} playerIds
   * @property {string} category
   * @property {string} playType
   * @property {string} direction
   * @property {number} start
   * @property {number} end
   * @property {string} note
   * @property {string} zoomIntent
   * @property {string=} fxPresetId
   * @property {FXParams=} fxParams
   * @property {'before'|'during'|'after'|'centered'=} fxTiming
   * @property {number=} rank
   */
  /**
   * @typedef {Object} Edit
   * @property {string} id
   * @property {string} projectId
   * @property {'hype'|'clean'|'recruiting'|'social'} style
   * @property {string[]} markIds
   * @property {string[]} orderedMarkIds
   * @property {string} outputFormat
   * @property {'proposed'|'approved'|'rejected'|'exported'} status
   */
  /**
   * @typedef {Object} FXPreset
   * @property {string} id
   * @property {string} name
   * @property {string} category
   * @property {FXParams & {timing:string}} defaultParams
   * @property {number} tokenCost
   * @property {string[]} supportedSports
   */
  /**
   * @typedef {Object} ContentAsset
   * @property {string} id
   * @property {string} eventId
   * @property {string=} gameId
   * @property {'tapeman'|'vendor'} ownerType
   * @property {string} ownerId
   * @property {'clip'|'sequence'|'game'|'event_pass'|'photo_pack'} type
   * @property {string} title
   * @property {string} description
   * @property {string|null} previewRef
   * @property {string|null} sourceRef
   * @property {number} tokenPrice
   * @property {string} rightsStatus
   * @property {string} availability
   */

  const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /** @returns {Team} */
  function toTeam(t){
    return {id: String(t.id), name: t.name || '', school: t.school || '', homeJersey: t.home || '', awayJersey: t.away || ''};
  }
  /** @returns {string} */
  function playerId(teamId, p){ return teamId + '#' + (p.number ? String(p.number) : 'n-' + slug(p.name)); }
  /** @returns {Player[]} */
  function toPlayers(t){
    return (t.players || []).map(p => ({id: playerId(String(t.id), p), teamId: String(t.id), name: p.name || '', jerseyNumber: String(p.number || ''), position: p.position || ''}));
  }
  /** @returns {Project} */
  function toProject(t, selectedPlayerId, sourceMode){
    return {id: 'proj_' + t.id, name: [t.name, t.opponent ? 'vs ' + t.opponent : ''].filter(Boolean).join(' '),
      sport: t.sport || 'basketball', date: t.gameDate || '', opponent: t.opponent || '', teamId: String(t.id),
      selectedPlayerId: selectedPlayerId || null, sourceMode: sourceMode || 'local'};
  }
  /** @returns {Clip} */
  function toClip(c, projectId){
    return {id: c.id, projectId, sourceRef: c.name, fileName: (c.file && c.file.name) || c.name, duration: c.duration || null,
      metadata: {fps: c.fps ? Number(c.fps) : null, loaded: !!c.url}};
  }
  /**
   * Map a stored Reel Bin mark to the domain Mark. Players are matched against the team roster
   * by name + number; a player that isn't on the roster keeps a name-based id.
   * @returns {Mark}
   */
  function toMark(m, clip, team){
    const tid = team ? String(team.id) : 'team';
    const out = {
      id: m.id, clipId: clip.id,
      playerIds: (m.players || []).map(p => playerId(tid, p)),
      category: m.category || 'Team',
      playType: (m.plays || [])[0] || '',
      direction: (m.directions || [])[0] || '',
      start: +m.start, end: +m.end,
      note: (m.notes || []).join(' · '),
      zoomIntent: m.zoom || 'Full'
    };
    if(m.fxPresetId){ out.fxPresetId = m.fxPresetId; out.fxParams = Object.assign({}, m.fxParams); out.fxTiming = m.fxTiming || 'centered'; }
    if(m.rank != null) out.rank = m.rank;
    return out;
  }
  /** Every mark across the given Reel Bin clips, as domain Marks with their raw mark alongside. */
  function allMarks(clips, team){
    const out = [];
    (clips || []).forEach(c => (c.marks || []).forEach(m => out.push({mark: toMark(m, c, team), raw: m, clip: c})));
    return out;
  }

  /* ---------- FX on marks: the only writes. Optional fields, so old files stay valid. ---------- */
  const FX_FIELDS = ['fxPresetId', 'fxParams', 'fxTiming'];
  function getFx(m){ return m && m.fxPresetId ? {presetId: m.fxPresetId, params: Object.assign({}, m.fxParams), timing: m.fxTiming || 'centered'} : null; }
  function setFx(m, fx){ m.fxPresetId = fx.presetId; m.fxParams = Object.assign({}, fx.params); m.fxTiming = fx.timing || 'centered'; return m; }
  /** Reset removes FX but never the mark. */
  function clearFx(m){ FX_FIELDS.forEach(k => { delete m[k]; }); return m; }
  /** Fields to carry through export/import (only those present). */
  function fxFieldsOf(m){
    const o = {};
    FX_FIELDS.concat(['rank']).forEach(k => { if(m && m[k] != null) o[k] = typeof m[k] === 'object' ? Object.assign({}, m[k]) : m[k]; });
    return o;
  }

  return {toTeam, toPlayers, toProject, toClip, toMark, allMarks, playerId, getFx, setFx, clearFx, fxFieldsOf, FX_FIELDS};
});
