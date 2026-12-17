// @ts-check
/* Tape Man FX: 10 deterministic presets attached to marks (FX-SYSTEM.md).
   ONE implementation: the Reel Marker preview, the Vertical Maker preview and the
   in-browser render all call renderFrame() / play() from this file, so what you
   preview is what exports. Pure math lives in ops()/rateAt() and is unit-tested.

   Quality rule: sports evidence beats spectacle. Every effect is capped so the play
   stays readable (zoom ≤ 1.5×, flash ≤ 60 %, shake ≤ 1.5 % of width, slow-mo ≥ 0.25×). */
(function(root, factory){
  const pricing = (typeof module === 'object' && module.exports) ? require('./pricing.js') : root.TM.pricing;
  const api = factory(pricing);
  if(typeof module === 'object' && module.exports) module.exports = api;
  else { root.TM = root.TM || {}; root.TM.fx = api; }
})(typeof self !== 'undefined' ? self : this, function(pricing){
  const SPORTS = ['basketball', 'football', 'volleyball'];
  const COST = pricing.COSTS.FX_APPLICATION;

  /* Beginner controls. Labels are what the user sees; values are what's stored. */
  const CONTROLS = {
    duration: [{v: 'short', label: 'Short'}, {v: 'medium', label: 'Medium'}, {v: 'long', label: 'Long'}],
    timing: [{v: 'before', label: 'Before the play'}, {v: 'during', label: 'During'}, {v: 'after', label: 'After'}, {v: 'centered', label: 'On the moment'}],
    motion: [{v: 'none', label: 'Still'}, {v: 'smooth', label: 'Smooth'}, {v: 'aggressive', label: 'Hard'}],
    focus: [{v: 'player', label: 'Player'}, {v: 'ball', label: 'Ball'}, {v: 'play', label: 'Whole play'}]
  };
  const DUR_S = {short: 0.4, medium: 0.8, long: 1.4};
  const HOLD_S = {short: 0.6, medium: 1.0, long: 1.6};
  const CAP = {zoom: 1.5, flash: 0.6, shake: 0.015, spot: 0.6, minRate: 0.25, maxRate: 2};

  const P = (id, name, intent, category, d) => Object.freeze({id, name, intent, category, tokenCost: COST, supportedSports: SPORTS,
    defaultParams: Object.freeze({intensity: d[0], duration: d[1], timing: d[2], motion: d[3], focus: d[4]})});
  const PRESETS = [
    P('impact_zoom', 'Impact Zoom', 'Make the play hit harder', 'impact', [60, 'short', 'centered', 'smooth', 'player']),
    P('player_lock', 'Player Lock', 'Keep attention on the athlete', 'focus', [50, 'long', 'during', 'smooth', 'player']),
    P('speed_ramp', 'Speed Ramp', 'More energy into the play', 'energy', [60, 'medium', 'before', 'smooth', 'play']),
    P('freeze_frame', 'Freeze Frame', 'Stop on the moment', 'emphasis', [70, 'medium', 'centered', 'none', 'player']),
    P('spotlight', 'Spotlight', 'Show who to watch', 'focus', [50, 'long', 'during', 'smooth', 'player']),
    P('beat_flash', 'Beat Flash', 'A flash on the hit', 'energy', [50, 'short', 'centered', 'aggressive', 'play']),
    P('camera_shake', 'Camera Shake', 'Feel the contact', 'energy', [40, 'short', 'during', 'aggressive', 'play']),
    P('slow_mo_impact', 'Slow-Mo Impact', 'Show the skill', 'emphasis', [60, 'medium', 'centered', 'smooth', 'player']),
    P('player_intro', 'Player Intro', 'Name and number on screen', 'identity', [70, 'medium', 'before', 'smooth', 'player']),
    P('clutch_finish', 'Clutch Finish', 'End strong', 'impact', [70, 'medium', 'after', 'aggressive', 'player'])
  ];
  const byId = Object.fromEntries(PRESETS.map(p => [p.id, p]));
  const preset = id => byId[id] || null;

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const pick = (v, list, def) => list.some(o => o.v === v) ? v : def;
  /** Clamp/repair params so stored or AI-proposed values can never break the renderer. */
  function normalize(presetId, params, timing){
    const p = preset(presetId);
    if(!p) throw new Error('Unknown FX preset: ' + presetId);
    const d = p.defaultParams, x = params || {};
    const i = Number(x.intensity);
    return {
      presetId,
      params: {
        intensity: isFinite(i) ? Math.round(clamp(i, 0, 100)) : d.intensity,
        duration: pick(x.duration, CONTROLS.duration, d.duration),
        motion: pick(x.motion, CONTROLS.motion, d.motion),
        focus: pick(x.focus, CONTROLS.focus, d.focus)
      },
      timing: pick(timing || x.timing, CONTROLS.timing, d.timing)
    };
  }
  const defaults = presetId => normalize(presetId, preset(presetId) && preset(presetId).defaultParams);

  /* ---------- timing ---------- */
  /** The play's key moment, as a fraction of the mark. Marks are cut around the play, so the middle. */
  const MOMENT = 0.5;
  /** Effect window [a, b] in seconds from the mark's start. */
  function windowOf(fx, len){
    const d = Math.min(len, DUR_S[fx.params.duration] || DUR_S.medium);
    const m = len * (fx.presetId === 'clutch_finish' ? 0.75 : MOMENT);
    let a, b;
    if(fx.presetId === 'player_intro'){ a = 0; b = Math.min(len, d + 1.0); }
    else if(fx.presetId === 'player_lock' || fx.presetId === 'spotlight'){ a = 0; b = len; }
    else switch(fx.timing){
      case 'before': a = m - d; b = m; break;
      case 'after': a = m; b = m + d; break;
      case 'during': a = m - Math.max(d, len * 0.4) / 2; b = m + Math.max(d, len * 0.4) / 2; break;
      default: a = m - d / 2; b = m + d / 2;
    }
    a = clamp(a, 0, len); b = clamp(b, a, len);
    return {a, b, moment: m};
  }
  /** 0..1 strength inside the window, shaped by Motion. */
  function envelope(t, w, motion){
    if(t < w.a || t > w.b || w.b - w.a < 1e-6) return 0;
    const p = (t - w.a) / (w.b - w.a);
    if(motion === 'none') return 1;
    if(motion === 'aggressive') return p < 0.15 ? p / 0.15 : 1 - Math.pow((p - 0.15) / 0.85, 2);
    return Math.sin(Math.PI * p);
  }
  // Long presets (Lock, Spotlight) ease in and out over 0.3 s instead of a bump.
  const plateau = (t, len, motion) => motion === 'none' ? 1 : clamp(Math.min(t, len - t) / 0.3, 0, 1);

  /**
   * Visual operations at time t (seconds from the mark's start). Pure and deterministic.
   * @returns {{zoom:number, fx:number, fy:number, dx:number, dy:number, flash:number, spot:number, label:number}}
   */
  function ops(fx, t, len, focusX){
    const o = {zoom: 1, fx: focusX == null ? 0.5 : focusX, fy: 0.5, dx: 0, dy: 0, flash: 0, spot: 0, label: 0};
    if(!fx || !preset(fx.presetId) || !(len > 0)) return o;
    const k = fx.params.intensity / 100, mo = fx.params.motion, focus = fx.params.focus;
    if(focus === 'ball') o.fy = 0.4;
    if(focus === 'play'){ o.fx = 0.5; }
    const zMul = focus === 'play' ? 0.6 : 1;
    const w = windowOf(fx, len), e = envelope(t, w, mo);
    switch(fx.presetId){
      case 'impact_zoom': o.zoom = 1 + 0.35 * k * zMul * e; break;
      case 'player_lock': o.zoom = 1 + 0.3 * k * zMul * plateau(t, len, mo); break;
      case 'spotlight': o.spot = 0.55 * k * plateau(t, len, mo); break;
      case 'beat_flash': { const f = windowOf(Object.assign({}, fx, {params: Object.assign({}, fx.params, {duration: 'short'})}), len);
        const ff = {a: f.moment - 0.08, b: f.moment + 0.12}; o.flash = 0.6 * k * envelope(t, ff, 'aggressive'); break; }
      case 'camera_shake': { const amp = 0.012 * k * e * (mo === 'aggressive' ? 1.25 : mo === 'none' ? 0.6 : 1);
        o.dx = amp * (Math.sin(t * 41) + Math.sin(t * 23.7)) / 2; o.dy = amp * (Math.sin(t * 37.3 + 1) + Math.sin(t * 19.1)) / 2; break; }
      case 'slow_mo_impact': o.zoom = 1 + 0.1 * k * zMul * e; break;
      case 'freeze_frame': o.flash = t >= w.moment && t < w.moment + 0.1 ? 0.35 * k : 0; break;
      case 'player_intro': o.label = envelope(t, w, 'none') * (t < w.a + 0.25 ? (t - w.a) / 0.25 : t > w.b - 0.25 ? (w.b - t) / 0.25 : 1); break;
      case 'clutch_finish': o.zoom = 1 + 0.3 * k * zMul * e; o.flash = t >= w.a && t < w.a + 0.12 ? 0.4 * k : 0; break;
    }
    o.zoom = clamp(o.zoom, 1, CAP.zoom); o.flash = clamp(o.flash, 0, CAP.flash); o.spot = clamp(o.spot, 0, CAP.spot);
    o.dx = clamp(o.dx, -CAP.shake, CAP.shake); o.dy = clamp(o.dy, -CAP.shake, CAP.shake); o.label = clamp(o.label, 0, 1);
    return o;
  }

  /** Source playback rate multiplier at t (1 = normal). Freeze is handled by freezeOf(). */
  function rateAt(fx, t, len){
    if(!fx || !preset(fx.presetId) || !(len > 0)) return 1;
    const k = fx.params.intensity / 100, w = windowOf(fx, len), e = envelope(t, w, fx.params.motion);
    let r = 1;
    if(fx.presetId === 'speed_ramp') r = t < w.a ? 1 + 0.6 * k : 1 - 0.55 * k * e;
    else if(fx.presetId === 'slow_mo_impact') r = 1 - 0.7 * k * (fx.params.motion === 'none' ? (e > 0 ? 1 : 0) : Math.min(1, e * 1.6));
    else if(fx.presetId === 'clutch_finish') r = 1 - 0.4 * k * e;
    return clamp(r, CAP.minRate, CAP.maxRate);
  }
  /** Freeze Frame: where to hold, and for how long. */
  function freezeOf(fx, len){
    if(!fx || fx.presetId !== 'freeze_frame' || !(len > 0)) return null;
    return {at: windowOf(fx, len).moment, hold: HOLD_S[fx.params.duration] * (0.6 + 0.4 * fx.params.intensity / 100)};
  }
  /** Output seconds for a mark of source length len played at baseSpeed, with FX timing applied. */
  function outputDuration(fx, len, baseSpeed){
    const sp = baseSpeed || 1, steps = Math.max(20, Math.ceil(len / 0.02));
    let out = 0;
    for(let i = 0; i < steps; i++){ const t = (i + 0.5) * len / steps; out += (len / steps) / (sp * rateAt(fx, t, len)); }
    const fr = freezeOf(fx, len);
    return out + (fr ? fr.hold : 0);
  }

  /* ---------- drawing (shared by every preview and the render) ---------- */
  const BRAND = {red: '#e3170a', redDk: '#a51006', ink: '#f2f2f3', bg: '#0e0e0f'};
  /**
   * Draw one frame of `src` cropped to `rect` (source px) into a W×H canvas, with FX at time t.
   * meta: {vw, vh, focusX, label}
   */
  function renderFrame(ctx, W, H, src, rect, fx, t, len, meta){
    const m = meta || {};
    const o = ops(fx, t, len, m.focusX);
    const vw = m.vw || rect.x + rect.w, vh = m.vh || rect.y + rect.h;
    const w2 = rect.w / o.zoom, h2 = rect.h / o.zoom;
    // Zoom toward the focus point, never outside the original crop.
    let x2 = rect.x + rect.w * o.fx - w2 / 2, y2 = rect.y + rect.h * o.fy - h2 / 2;
    x2 = clamp(x2, rect.x, rect.x + rect.w - w2); y2 = clamp(y2, rect.y, rect.y + rect.h - h2);
    x2 = clamp(x2 + o.dx * rect.w, 0, Math.max(0, vw - w2)); y2 = clamp(y2 + o.dy * rect.h, 0, Math.max(0, vh - h2));
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    try{ ctx.drawImage(src, x2, y2, w2, h2, 0, 0, W, H); }catch(e){}
    if(o.spot > 0){
      const sx = ((rect.x + rect.w * o.fx) - x2) / w2 * W, sy = ((rect.y + rect.h * o.fy) - y2) / h2 * H;
      const r = Math.min(W, H) * 0.32;
      const g = ctx.createRadialGradient(sx, sy, r * 0.55, sx, sy, Math.max(W, H) * 0.85);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.25, 'rgba(0,0,0,' + (o.spot * 0.6).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + o.spot.toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if(o.flash > 0){ ctx.fillStyle = 'rgba(255,255,255,' + o.flash.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    if(o.label > 0 && m.label) drawLowerThird(ctx, W, H, m.label, o.label);
    return o;
  }
  function drawLowerThird(ctx, W, H, text, a){
    const s = Math.min(W, H);
    const fs = Math.round(s * 0.06), padX = fs * 0.6, y = H * 0.78;
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '800 ' + fs + 'px Geist, -apple-system, sans-serif';
    const tw = ctx.measureText(text).width;
    const x = W * 0.06, bw = tw + padX * 2, bh = fs * 1.55;
    ctx.fillStyle = BRAND.bg; ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = BRAND.red; ctx.fillRect(x, y, fs * 0.22, bh);
    ctx.fillStyle = BRAND.ink; ctx.textBaseline = 'middle'; ctx.fillText(text, x + padX, y + bh / 2);
    ctx.restore();
  }

  /**
   * Play a mark on a <video>, with FX timing (speed changes, freeze). Calls onFrame(tRel)
   * every frame and resolves at the mark's end. Used by the Reel Marker preview and the
   * Vertical Maker render, so both follow the same timing.
   * Caller seeks video to `start` first.
   */
  function play(video, o){
    const len = o.end - o.start, base = o.baseRate || 1, fr = freezeOf(o.fx, len);
    let frozen = false, done = false, freezeUsed = false, raf = 0, finish = () => {};
    return {
      promise: new Promise((resolve, reject) => {
        finish = () => { if(done) return; done = true; cancelAnimationFrame(raf); try{ video.pause(); }catch(e){} resolve(); };
        const tick = () => {
          if(done) return;
          const t = video.currentTime - o.start;
          if(o.isCancelled && o.isCancelled()){ finish(); return; }
          if(fr && !freezeUsed && t >= fr.at){
            freezeUsed = true; frozen = true; video.pause();
            const until = performance.now() + fr.hold * 1000 / base;
            const hold = () => {
              if(done) return;
              o.onFrame(fr.at, true);
              if(performance.now() >= until){ frozen = false; video.play().then(() => schedule(), reject); return; }
              raf = requestAnimationFrame(hold);
            };
            hold(); return;
          }
          try{ video.playbackRate = clamp(base * rateAt(o.fx, t, len), 0.0625, 16); }catch(e){}
          o.onFrame(Math.max(0, t), false);
          if(t >= len - 0.01 || video.ended){ finish(); return; }
          schedule();
        };
        const schedule = () => { if(frozen || done) return; video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : (raf = requestAnimationFrame(tick)); };
        try{ video.playbackRate = base * rateAt(o.fx, 0, len); }catch(e){}
        video.play().then(() => tick(), reject);
      }),
      /** Stop early. The promise resolves, so anything awaiting it carries on. */
      stop(){ finish(); }
    };
  }

  /** Zoom tag → where the player is, left to right. */
  const FOCUS_X = {'Zoom L': 0.3, 'Zoom C': 0.5, 'Zoom R': 0.7, 'Tight': 0.5, 'Full': 0.5};
  /** Lower-third text from real roster data only; never invented. */
  function labelFor(mark){
    const p = (mark.players || [])[0];
    if(p && p.name) return (p.number ? '#' + p.number + ' ' : '') + p.name.toUpperCase();
    return '';
  }

  return {PRESETS, CONTROLS, CAP, preset, normalize, defaults, windowOf, envelope, ops, rateAt, freezeOf, outputDuration,
    renderFrame, play, FOCUS_X, labelFor, BRAND};
});
