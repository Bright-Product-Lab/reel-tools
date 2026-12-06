// @ts-check
/* Resolve timeline file (FCPXML 1.9). Resolve imports it with File > Import > Timeline, so this route needs
   no helper app, no Accessibility permission and no scripting. Pure function: marks in, XML text out.
   What it carries: one "Team · all marks" timeline plus one timeline per player, each mark trimmed to its in/out,
   a Resolve marker on each clip named for the play. What it does not carry: look, framing, name bug, render jobs
   (those are the helper-app route). Times are written on whole-frame boundaries. */
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.RBS = root.RBS || {}; root.RBS.fcpxml = api; }
})(typeof self !== 'undefined' ? self : this, function(){
  // fps label -> [numerator, denominator] of one frame, in seconds
  const FPS = {'23.976': [1001, 24000], '24': [100, 2400], '25': [100, 2500], '29.97': [1001, 30000], '30': [100, 3000], '50': [100, 5000], '59.94': [1001, 60000], '60': [100, 6000]};
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const nearestFps = f => {
    const x = parseFloat(f); if(!isFinite(x)) return '29.97';
    return Object.keys(FPS).reduce((best, k) => Math.abs(parseFloat(k) - x) < Math.abs(parseFloat(best) - x) ? k : best, '29.97');
  };
  const fr = key => FPS[key] || FPS['29.97'];
  const realFps = key => fr(key)[1] / fr(key)[0];
  // seconds -> "N*num/den s" on that fps grid
  const t = (sec, key) => { const [n, d] = fr(key), f = Math.max(0, Math.round(sec * realFps(key))); return (f * n) + '/' + d + 's'; };
  const frames = (sec, key) => Math.max(1, Math.round(sec * realFps(key)));
  const fileUrl = p => 'file://' + encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F');
  const FORMAT_NAME = {'29.97': 'FFVideoFormat1080p2997', '23.976': 'FFVideoFormat1080p2398', '24': 'FFVideoFormat1080p24', '25': 'FFVideoFormat1080p25', '30': 'FFVideoFormat1080p30', '50': 'FFVideoFormat1080p50', '59.94': 'FFVideoFormat1080p5994', '60': 'FFVideoFormat1080p60'};

  /* input: {project, folder, fps, ext, size:'hd'|'4k', marks:[{clip, start, end, players:[{name,number}], plays:[], category, notes:[]}],
             clips:{ [clipName]: {fps, duration, w, h, fileName} }, limit?: number}
     returns {xml, timelines, clips, marks, warnings[]} */
  function build(input){
    const warnings = [];
    const seqKey = nearestFps(input.fps);
    const W = input.size === '4k' ? 3840 : 1920, H = input.size === '4k' ? 2160 : 1080;
    const folder = String(input.folder || '').replace(/\/+$/, '');
    let marks = (input.marks || []).filter(m => m.end > m.start);
    if(input.limit) marks = marks.slice(0, input.limit);
    const ext = String(input.ext || '.MP4').replace(/^\.?/, '.');

    // resources: one sequence format, one format + asset per source clip
    const res = [`<format id="r0" name="${FORMAT_NAME[seqKey]}" frameDuration="${fr(seqKey)[0]}/${fr(seqKey)[1]}s" width="${W}" height="${H}" colorSpace="1-1-1 (Rec. 709)"/>`];
    const assets = {}; let n = 1;
    marks.forEach(m => {
      if(assets[m.clip]) { assets[m.clip].maxEnd = Math.max(assets[m.clip].maxEnd, m.end); return; }
      const info = (input.clips && input.clips[m.clip]) || {};
      const key = info.fps ? nearestFps(info.fps) : seqKey;
      if(!info.fps) warnings.push(`${m.clip}: frame rate unknown, assumed ${seqKey}`);
      const fileName = info.fileName || (m.clip + ext);
      assets[m.clip] = {fid: 'r' + (n++), aid: 'r' + (n++), key, w: info.w || 1920, h: info.h || 1080, duration: info.duration || 0, maxEnd: m.end, fileName};
    });
    Object.keys(assets).forEach(name => {
      const a = assets[name], dur = Math.max(a.duration, a.maxEnd + 1);
      res.push(`<format id="${a.fid}" name="${esc(name)} format" frameDuration="${fr(a.key)[0]}/${fr(a.key)[1]}s" width="${a.w}" height="${a.h}" colorSpace="1-1-1 (Rec. 709)"/>`);
      res.push(`<asset id="${a.aid}" name="${esc(name)}" uid="${esc(name)}" src="${esc(fileUrl(folder + '/' + a.fileName))}" start="0s" duration="${t(dur, a.key)}" hasVideo="1" format="${a.fid}" hasAudio="1" audioSources="1" audioChannels="2" audioRate="48000"/>`);
    });

    function project(name, list){
      let off = 0, body = '';
      list.forEach(m => {
        const a = assets[m.clip], dFrames = frames(m.end - m.start, seqKey), dur = dFrames * fr(seqKey)[0] + '/' + fr(seqKey)[1] + 's';
        const label = [m.clip, (m.plays && m.plays[0]) || m.category || ''].filter(Boolean).join(' · ');
        const note = [(m.players || []).map(p => p.name + (p.number ? ' #' + p.number : '')).join(', '), (m.notes || []).join(' ')].filter(Boolean).join(' | ');
        const mk = `<marker start="${t(m.start, a.key)}" duration="${fr(a.key)[0]}/${fr(a.key)[1]}s" value="${esc((m.plays && m.plays.join(', ')) || m.category || 'Mark')}"${note ? ` note="${esc(note)}"` : ''}/>`;
        body += `<asset-clip ref="${a.aid}" offset="${off * fr(seqKey)[0]}/${fr(seqKey)[1]}s" name="${esc(label)}" start="${t(m.start, a.key)}" duration="${dur}" format="${a.fid}" tcFormat="NDF">${mk}</asset-clip>`;
        off += dFrames;
      });
      return `<project name="${esc(name)}"><sequence format="r0" duration="${off * fr(seqKey)[0]}/${fr(seqKey)[1]}s" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k"><spine>${body}</spine></sequence></project>`;
    }

    const projects = [];
    if(input.limit){
      if(marks.length) projects.push(project(input.project || 'Reel Bin Test', marks));
    }else{
      if(marks.length) projects.push(project('Team · all marks', marks));
      const byPlayer = {};
      marks.forEach(m => (m.players || []).forEach(p => { const k = p.name + (p.number ? ' #' + p.number : ''); (byPlayer[k] = byPlayer[k] || []).push(m); }));
      Object.keys(byPlayer).sort().forEach(k => projects.push(project(k, byPlayer[k])));
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.9">\n<resources>\n${res.join('\n')}\n</resources>\n<library>\n<event name="${esc(input.project || 'Reel Bin')}">\n${projects.join('\n')}\n</event>\n</library>\n</fcpxml>\n`;
    return {xml, timelines: projects.length, clips: Object.keys(assets).length, marks: marks.length, warnings};
  }
  return {build, nearestFps, FPS, esc};
});
