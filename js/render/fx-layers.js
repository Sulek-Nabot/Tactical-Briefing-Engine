/* =============================================================================
   EFFECT LAYERS (phase 6)  -  draws the effects the evaluator reports
   (state.fx) on single elements and on the whole picture.

   Element effects:  CSS filter + small position jitter on the element itself,
                     plus an overlay (noise, lines, tracking band, scan bar,
                     tint) inside boxed elements (text, frame, image / video,
                     map, comms). Arrows, markers, outlines and connections get
                     the filter / jitter part only.
   Whole picture:    filter + jitter on the graded layer, overlay layer above it.

   Everything is a pure function of (time, frame number, seed) - no
   Math.random - so a replay or a frame export shows the same picture.
   Hidden elements are never touched (the renderer skips them), and
   quality "low" leaves out the noise layers and colour separation.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, h = U.h;
  var FX = TBE.fxLayers = {};
  var BOXED = { text: 1, shape: 1, media: 1, map: 1, comms: 1 };
  FX.BOXED = BOXED;

  function r(v) { return Math.round(v * 1000) / 1000; }

  /* one deterministic noise tile, as a data URL (so a frame export can embed it) */
  var noiseUrl = null;
  FX.noiseUrl = function () {
    if (noiseUrl) return noiseUrl;
    var c = document.createElement('canvas'); c.width = c.height = 160;
    var g = c.getContext('2d'), img = g.createImageData(160, 160), d = img.data, rnd = U.rng(9137);
    for (var i = 0; i < d.length; i += 4) { var v = rnd() > 0.5 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = Math.floor(rnd() * 150); }
    g.putImageData(img, 0, 0);
    noiseUrl = c.toDataURL('image/png');
    return noiseUrl;
  };

  /* overlay with up to five sub-layers, created on first use */
  function overlay(host, cls) {
    var o = { root: h('div.' + cls), last: {} };
    ['noise', 'lines', 'band', 'bar', 'tint'].forEach(function (k) { o[k] = h('div.tbe-fxl-' + k); o[k].style.display = 'none'; o.root.appendChild(o[k]); });
    o.noise.style.backgroundImage = 'url(' + FX.noiseUrl() + ')';
    host.appendChild(o.root);
    return o;
  }
  function set(o, key, elx, prop, val) { if (o.last[key] !== val) { o.last[key] = val; elx.style[prop] = val; } }

  /* work out filter / jitter / opacity / overlay settings for a set of active effects */
  FX.compute = function (fx, t, frame, low, opts) {
    var out = { filt: [], dx: 0, dy: 0, op: 1, layers: {} };
    if (!fx) return out;
    opts = opts || {};
    var f, ca = 0, L = out.layers, hs = function (k, s) { return U.hash(frame * 13 + k, s); };
    /* flash-safe mode (1.0, default on): everything that switches brightness or colour at random
       decides once per 1/6 s slot instead of every frame, and short dips never follow each other,
       so the picture never flashes more than 3 times per second (photosensitivity guideline). */
    var safe = opts.safe !== false, slot = Math.floor(t * 6 + 1e-6);
    var hz = safe ? function (k, s, d) { return U.hash((slot - (d || 0)) * 13 + k, s); } : function (k, s) { return hs(k, s); };
    var dip = function (k, s, pr) { return safe ? hz(k, s) < pr && !(hz(k, s, 1) < pr) && (t * 6 - slot) < 0.42 : hs(k, s) < pr; };
    if ((f = fx.desat)) out.filt.push('grayscale(' + r(Math.min(1, f.a)) + ')');
    if ((f = fx.dim)) out.filt.push('brightness(' + r(Math.max(0.05, 1 - 0.75 * f.a)) + ')');
    if ((f = fx.light)) out.filt.push('brightness(' + r(1 + 0.32 * f.a * (U.noise1(t * 1.7, f.seed) * 1.6 - 0.8)) + ')');
    if ((f = fx.flicker)) out.op *= dip(1, f.seed, safe ? 0.42 * f.a : 0.16 * f.a) ? 0.3 : 1 - 0.14 * f.a * (safe ? U.noise1(t * 3, f.seed) : hs(2, f.seed));
    if ((f = fx.signal)) {
      var lost = hz(3, f.seed) < 0.5 * f.a;
      if (lost) out.op *= 0.08 + 0.25 * hz(4, f.seed);
      L.noise = Math.max(L.noise || 0, (lost ? 0.85 : 0.25) * f.a);
    }
    if ((f = fx.glow) && !opts.chromaSafe) out.filt.push('drop-shadow(0 0 ' + r(6 + 22 * f.a) + 'px ' + U.rgba(f.color || '#e7e0cd', 0.8) + ')');
    if ((f = fx.highlight)) {
      var pu = 0.65 + 0.35 * Math.sin(t * 5.5);
      if (!opts.chromaSafe) out.filt.push('drop-shadow(0 0 ' + r(3 + 16 * f.a * pu) + 'px ' + U.rgba(f.color || '#d9a441', 0.95) + ')');
      L.ring = { a: f.a * pu, color: f.color || '#d9a441' };
    }
    if ((f = fx.chroma)) ca = Math.max(ca, 2 + 9 * f.a);
    if ((f = fx.vhs) || (f = fx.analog)) {
      var vh = fx.vhs || fx.analog;
      ca = Math.max(ca, 1.5 + 4 * vh.a);
      if (hs(5, vh.seed) < 0.1 * vh.a) out.dx += (hs(6, vh.seed) - 0.5) * 22 * vh.a;
      out.filt.push('saturate(' + r(1 - 0.4 * vh.a) + ') contrast(' + r(1 + 0.18 * vh.a) + ')');
      L.lines = Math.max(L.lines || 0, 0.55 * vh.a); L.noise = Math.max(L.noise || 0, 0.22 * vh.a);
      L.band = { a: 0.5 * vh.a, y: ((t * 0.11 + (vh.seed % 97) / 97) % 1.3) - 0.15, hgt: 0.07 + 0.05 * U.noise1(t * 0.8, vh.seed), kind: 'vhs' };
    }
    if ((f = fx.glitch) || (f = fx.interference)) {
      var gl = fx.glitch && fx.interference ? (fx.glitch.a > fx.interference.a ? fx.glitch : fx.interference) : f;
      if (hz(7, gl.seed) < 0.38 * gl.a) {           // the burst and its colour hold for the slot; the picture still jumps every frame
        out.dx += (hs(8, gl.seed) - 0.5) * 70 * gl.a;
        ca = Math.max(ca, 5 + 14 * gl.a);
        out.filt.push('hue-rotate(' + Math.round((hz(9, gl.seed) - 0.5) * 100 * gl.a) + 'deg)');
        L.band = { a: 0.75 * gl.a, y: hz(10, gl.seed), hgt: 0.03 + 0.12 * hz(11, gl.seed), kind: 'glitch', shift: (hs(12, gl.seed) - 0.5) * 120 * gl.a };
      }
      L.noise = Math.max(L.noise || 0, 0.15 * gl.a);
    }
    if ((f = fx.crt)) {
      out.filt.push('contrast(' + r(1 + 0.25 * f.a) + ') brightness(' + r(1 + 0.05 * f.a * Math.sin(t * 47)) + ')');
      L.lines = Math.max(L.lines || 0, 0.65 * f.a); L.vig = Math.max(L.vig || 0, f.a);
    }
    if ((f = fx.scanlines)) L.lines = Math.max(L.lines || 0, f.a);
    if ((f = fx.grain)) L.noise = Math.max(L.noise || 0, 0.4 * f.a);
    if ((f = fx.scan)) L.bar = { a: f.a, y: opts.progress && f.x != null ? f.x : ((t * 0.45 + (f.seed % 31) / 31) % 1), color: f.color || '#9fb4bd' };
    if ((f = fx.warn)) L.tint = { a: 0.42 * f.a * (0.55 + 0.45 * Math.sin(t * 11)), color: f.color || '#d0342c' };
    if ((f = fx.dip)) L.dip = { a: Math.min(1, f.a), color: f.color || '#000000' };
    if ((f = fx.shake)) { out.dx += Math.sin(t * 57 + f.seed) * 10 * f.a; out.dy += Math.sin(t * 43 + f.seed * 2) * 8 * f.a; }
    if ((f = fx.whip)) out.filt.push('blur(' + r(7 * f.a) + 'px)');
    if (ca > 0 && !low && !opts.chromaSafe) {
      var c = r(ca);
      out.filt.push('drop-shadow(' + -c + 'px 0 0 rgba(255,24,60,0.5)) drop-shadow(' + c + 'px 0 0 rgba(0,210,255,0.45))');
    }
    if (out.op < 1) out.filt.push('opacity(' + r(Math.max(0, out.op)) + ')');
    return out;
  };

  /* paint the overlay layers */
  function paint(o, L, t, frame, low, noBlack) {
    var nA = noBlack ? 0 : (L.noise || 0);
    set(o, 'nd', o.noise, 'display', nA > 0.01 && !low ? '' : 'none');
    if (nA > 0.01 && !low) {
      set(o, 'no', o.noise, 'opacity', String(r(Math.min(1, nA))));
      set(o, 'np', o.noise, 'backgroundPosition', Math.floor(U.hash(frame, 5) * 160) + 'px ' + Math.floor(U.hash(frame, 6) * 160) + 'px');
    }
    var lA = noBlack ? 0 : (L.lines || 0);
    set(o, 'ld', o.lines, 'display', lA > 0.01 ? '' : 'none');
    if (lA > 0.01) set(o, 'lo', o.lines, 'opacity', String(r(Math.min(1, lA))));
    var b = L.band;
    set(o, 'bd', o.band, 'display', b && b.a > 0.01 ? '' : 'none');
    if (b && b.a > 0.01) {
      set(o, 'bt', o.band, 'top', r(b.y * 100) + '%'); set(o, 'bh', o.band, 'height', r(b.hgt * 100) + '%');
      set(o, 'bo', o.band, 'opacity', String(r(Math.min(1, b.a))));
      set(o, 'bk', o.band, 'className', 'tbe-fxl-band ' + b.kind);
      set(o, 'bx', o.band, 'transform', b.shift ? 'translateX(' + r(b.shift) + 'px)' : '');
    }
    var bar = L.bar;
    set(o, 'sd', o.bar, 'display', bar && bar.a > 0.01 ? '' : 'none');
    if (bar && bar.a > 0.01) {
      set(o, 'st', o.bar, 'top', r(bar.y * 112 - 8) + '%'); set(o, 'so', o.bar, 'opacity', String(r(Math.min(1, bar.a))));
      set(o, 'sc', o.bar, 'background', 'linear-gradient(to bottom, ' + U.rgba(bar.color, 0) + ', ' + U.rgba(bar.color, 0.32) + ' 70%, ' + U.rgba(bar.color, 0.9) + ' 96%, ' + U.rgba(bar.color, 0) + ')');
    }
    // tint layer: warning flash / dip to colour / CRT vignette / highlight ring (whichever is strongest wins the layer)
    var ti = L.dip ? { a: L.dip.a, bg: L.dip.color, bs: '' } : L.tint ? { a: L.tint.a, bg: L.tint.color, bs: '' } : null;
    if (!ti && L.ring) ti = { a: Math.min(1, L.ring.a), bg: 'transparent', bs: 'inset 0 0 0 3px ' + L.ring.color + ', inset 0 0 26px ' + U.rgba(L.ring.color, 0.6) };
    if (!ti && L.vig && !noBlack) ti = { a: Math.min(1, L.vig), bg: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.75) 100%)', bs: '' };
    set(o, 'td', o.tint, 'display', ti && ti.a > 0.005 ? '' : 'none');
    if (ti && ti.a > 0.005) { set(o, 'to', o.tint, 'opacity', String(r(ti.a))); set(o, 'tb', o.tint, 'background', ti.bg); set(o, 'ts', o.tint, 'boxShadow', ti.bs); }
  }

  /* element effects - called by the renderer after the element's own frame() */
  FX.element = function (node, el, fx, ctx) {
    var R = ctx.R, low = ctx.quality === 'low';
    var c = FX.compute(fx, ctx.t, ctx.frame, low, { chromaSafe: R.chromaSafe, safe: R.project.settings.flashSafe !== false });
    var filt = c.filt.join(' ');
    if (node.lastFxFilt !== filt) { node.dom.style.filter = filt; node.lastFxFilt = filt; }
    var tr = c.dx || c.dy ? r(c.dx) + 'px ' + r(c.dy) + 'px' : '';
    if (node.lastFxTr !== tr) { node.dom.style.translate = tr; node.lastFxTr = tr; }
    var any = Object.keys(c.layers).length > 0;
    if (!BOXED[el.type]) return;
    if (any && !node.fxo) { node.fxo = overlay(node.dom, 'tbe-elfx'); }
    if (node.fxo) {
      set(node.fxo, 'disp', node.fxo.root, 'display', any ? '' : 'none');
      if (any) paint(node.fxo, c.layers, ctx.t, ctx.frame, low, false);
    }
  };
  FX.clearElement = function (node) {
    if (node.lastFxFilt) { node.dom.style.filter = ''; node.lastFxFilt = ''; }
    if (node.lastFxTr) { node.dom.style.translate = ''; node.lastFxTr = ''; }
    if (node.fxo && node.fxo.last.disp !== 'none') { node.fxo.root.style.display = 'none'; node.fxo.last.disp = 'none'; }
  };

  /* whole-picture effects: returns the extra filter for the graded layer (the renderer combines it with the grade) */
  FX.composite = function (R, comp, t, frame) {
    var low = (R.quality || R.project.settings.quality) === 'low';
    var c = FX.compute(comp, t, frame, low, { chromaSafe: R.chromaSafe, progress: true, safe: R.project.settings.flashSafe !== false });
    var tr = c.dx || c.dy ? 'translate(' + r(c.dx) + 'px,' + r(c.dy) + 'px)' : '';
    if (R.lastCompTr !== tr) { R.graded.style.transform = tr; R.lastCompTr = tr; }
    var any = Object.keys(c.layers).length > 0;
    if (any && !R.cfx) R.cfx = overlay(R.cfxHost, 'tbe-cfx-in');
    if (R.cfx) {
      set(R.cfx, 'disp', R.cfx.root, 'display', any ? '' : 'none');
      if (any) paint(R.cfx, c.layers, t, frame, low, R.cleanKey);
    }
    return c.filt.join(' ');
  };
})(window);
