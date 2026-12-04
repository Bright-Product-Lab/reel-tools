// Vercel serverless function: Make it Hype proposals from Claude.
// Receives play metadata only (opaque ids, play type, length, category). No video, no player names,
// no jersey numbers. The browser validates whatever comes back (smart-edit.validate) before showing it,
// and falls back to the local rules if this endpoint is missing, has no key, or returns anything invalid.
// Setup: add ANTHROPIC_API_KEY in Vercel project settings. Optional: HYPE_MODEL (default below).

const PRESETS = ['impact_zoom', 'player_lock', 'speed_ramp', 'freeze_frame', 'spotlight', 'beat_flash', 'camera_shake', 'slow_mo_impact', 'player_intro', 'clutch_finish'];
const STYLES = ['hype', 'clean', 'recruiting', 'social'];
const DEFAULT_MODEL = 'claude-sonnet-5-5';
const MAX_CANDIDATES = 60;

const SYSTEM = `You are the edit planner for Tape Man Studio, a youth-sports highlight tool.
Pick and order plays from the candidates and choose at most one effect per play.
Reply with ONE JSON object and nothing else, exactly this shape:
{"style": string, "marks": [candidate ids in play order], "fx": [{"markId": id, "preset": string, "intensity": number 0..1, "duration": "short"|"medium"|"long", "timing": "before"|"during"|"after"|"centered", "motion": "none"|"smooth"|"aggressive", "focus": "player"|"ball"|"play"}], "sequenceReason": "one plain sentence a parent could read"}
Rules: use only candidate ids you were given, each at most once. preset must be one of: ${PRESETS.join(', ')}.
Open on the strongest play, finish on the second strongest. Keep total length near targetDuration seconds. Do not use effects on every play unless the style is hype or social. player_intro is only for the first play and only when hasLabel is true.`;

function checkInput(b){
  if(!b || typeof b !== 'object') return 'bad body';
  if(!STYLES.includes(b.style)) return 'bad style';
  if(!(Number(b.targetDuration) > 0 && Number(b.targetDuration) <= 120)) return 'bad targetDuration';
  if(!Array.isArray(b.candidates) || !b.candidates.length || b.candidates.length > MAX_CANDIDATES) return 'bad candidates';
  for(const c of b.candidates){
    if(typeof c.id !== 'string' || c.id.length > 80) return 'bad candidate id';
    if(!(c.end > c.start && c.end - c.start < 300)) return 'bad candidate length';
  }
  return null;
}

function extractJson(text){
  const s = String(text || ''), a = s.indexOf('{'), z = s.lastIndexOf('}');
  if(a < 0 || z <= a) return null;
  try{ return JSON.parse(s.slice(a, z + 1)); }catch(e){ return null; }
}

async function handler(req, res, deps){
  const fetchFn = (deps && deps.fetch) || fetch;
  const env = (deps && deps.env) || process.env;
  if(req.method !== 'POST'){ res.status(405).json({error: 'POST only'}); return; }
  if(!env.ANTHROPIC_API_KEY){ res.status(503).json({error: 'no_key'}); return; }
  const b = typeof req.body === 'string' ? (() => { try{ return JSON.parse(req.body); }catch(e){ return null; } })() : req.body;
  const bad = checkInput(b);
  if(bad){ res.status(400).json({error: bad}); return; }
  // Only the fields the planner needs. Anything else the browser sent is dropped here.
  const plan = {
    style: b.style, targetDuration: Number(b.targetDuration), variation: Number(b.variation) || 0,
    candidates: b.candidates.map(c => ({id: c.id, playType: String(c.playType || '').slice(0, 40), seconds: Math.round((c.end - c.start) * 10) / 10,
      category: String(c.category || '').slice(0, 20), hasLabel: !!c.hasLabel}))
  };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try{
    const r = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: {'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01'},
      body: JSON.stringify({model: env.HYPE_MODEL || DEFAULT_MODEL, max_tokens: 1200, system: SYSTEM,
        messages: [{role: 'user', content: JSON.stringify(plan)}]})
    });
    if(!r.ok){ res.status(502).json({error: 'upstream_' + r.status}); return; }
    const data = await r.json();
    const text = (data.content || []).filter(x => x.type === 'text').map(x => x.text).join('');
    const proposal = extractJson(text);
    if(!proposal){ res.status(502).json({error: 'unparseable'}); return; }
    res.status(200).json({proposal, model: env.HYPE_MODEL || DEFAULT_MODEL});
  }catch(e){
    res.status(502).json({error: e && e.name === 'AbortError' ? 'timeout' : 'upstream_failed'});
  }finally{ clearTimeout(t); }
}

module.exports = (req, res) => handler(req, res);
module.exports.handler = handler;
module.exports.checkInput = checkInput;
module.exports.extractJson = extractJson;
