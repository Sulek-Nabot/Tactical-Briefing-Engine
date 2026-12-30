/* =============================================================================
   RENDERER  -  turns (project, evaluated state) into DOM on a fixed
   1920x1080 stage. Used by the clean stage window AND the editor preview.

   .tbe-stage
     .tbe-bgfill            background colour (black / transparent / chroma)
     .tbe-graded            colour grade filter
       .tbe-world           CSS 3D camera (matrix3d) - world-space elements
       .tbe-hud             screen-space elements (fixed on screen, incl. connections)
       .tbe-focus           focus effects: dim / spotlight / blur / vignette / glow / outline
       .tbe-tint            colour tint
     .tbe-cfx               whole-picture effect events (glitch, dip, scan ...)  - phase 6
     .tbe-fx                grain, scanlines, vignette, flicker
     svg.tbe-defs           SVG filters (chroma key of footage)
     .tbe-overlay           editor-only selection outlines (never in the stage window)
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, C = TBE.camera, h = U.h;

  function Renderer(host, opts) {
    this.opts = Object.assign({ editor: false }, opts || {});
    this.host = host;
    this.el = h('div.tbe-stage' + (this.opts.editor ? '.tbe-editor-preview' : ''));
    this.bg = h('div.tbe-bgfill');
    this.graded = h('div.tbe-graded');
    this.world = h('div.tbe-world');
    this.hud = h('div.tbe-hud');
    this.tint = h('div.tbe-tint');
    this.focusBlur = h('div.tbe-focus-blur');
    this.focusSvg = U.svg('svg', { class: 'tbe-focus-svg', width: 1920, height: 1080, viewBox: '0 0 1920 1080' });
    this.focusEl = h('div.tbe-focus', [this.focusBlur, this.focusSvg]);
    this.focusEl.style.display = 'none';
    this.uidTag = U.uid('r');
    this.fxHost = h('div.tbe-fx');
    this.cfxHost = h('div.tbe-cfx');
    this.overlay = h('div.tbe-overlay');
    this.defs = U.svg('svg', { class: 'tbe-defs', width: 0, height: 0 });
    this.defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    U.append(this.graded, [this.world, this.hud, this.focusEl, this.tint]);
    U.append(this.el, [this.defs, this.bg, this.graded, this.cfxHost, this.fxHost, this.overlay]);
    host.appendChild(this.el);
    this.fx = new TBE.Effects(this.fxHost);
    this.nodes = {};
    this.project = null;
    this.lastCam = C.normalize(C.DEFAULT);
    this.lastWorldTf = '';
    this.scale = 1;
    this.pixelScale = this.opts.pixelScale || 1;
    this.mediaWarned = {};
  }

  /* ---------- fitting the 1920x1080 stage into its host ---------- */
  /* mode 'exact': pixel-exact output; `outScale` = output height / 1080 (1.1: 1 = 1080p, 1.333 = 1440p, 2 = 4K).
     The logical 1920x1080 stage is scaled as a whole, so the browser draws text, lines and shapes at the
     output resolution (they are not enlarged pixels). Pixel canvases (comms waveform) follow pixelScale. */
  Renderer.prototype.fit = function (mode, outScale) {
    var hw = this.host.clientWidth, hh = this.host.clientHeight;
    var s = mode === 'exact' ? (+outScale > 0 ? +outScale : 1) : Math.min(hw / TBE.W, hh / TBE.H);
    if (!isFinite(s) || s <= 0) s = 1;
    this.scale = s;
    var ox = mode === 'exact' ? 0 : Math.round((hw - TBE.W * s) / 2), oy = mode === 'exact' ? 0 : Math.round((hh - TBE.H * s) / 2);
    this.el.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + s + ')';
    this.offset = { x: ox, y: oy };
    // canvases: as many pixels as the stage really shows (editor preview: at most 1, it is small anyway)
    var dpr = root.devicePixelRatio || 1;
    this.setPixelScale(this.opts.editor ? Math.min(1, s * dpr) : s * dpr);
    return s;
  };
  Renderer.prototype.setPixelScale = function (ps) {
    ps = Math.max(0.25, Math.min(4, Math.round((+ps || 1) * 1000) / 1000));
    if (ps === this.pixelScale) return;
    this.pixelScale = ps;
    var nodes = this.nodes;
    Object.keys(nodes).forEach(function (id) { nodes[id].layoutSig = null; if (nodes[id].last) nodes[id].last.wkey = null; });
  };
  /* client (mouse) coordinates -> stage pixels */
  Renderer.prototype.clientToStage = function (cx, cy) {
    var r = this.el.getBoundingClientRect();
    return { x: (cx - r.left) / this.scale, y: (cy - r.top) / this.scale };
  };

  /* ---------- structure: create / update / remove element DOM ---------- */
  Renderer.prototype.setProject = function (project) {
    this.project = project;
    var self = this, idx = S.index(project), seen = {};
    // background
    var bgMode = project.settings.background;
    this.el.dataset.bg = bgMode;
    this.bg.style.background = bgMode === 'transparent' ? 'transparent' : bgMode === 'green' ? (project.settings.chromaColor || '#00ff00') : bgMode === 'blue' ? '#0047bb'
      : bgMode === 'custom' ? project.settings.bgColor : 'radial-gradient(ellipse at 50% 45%, #0d1418 0%, ' + (project.settings.bgColor || '#05070a') + ' 70%)';
    this.cleanKey = bgMode === 'transparent' || bgMode === 'green' || bgMode === 'blue';
    this.chromaSafe = (bgMode === 'green' || bgMode === 'blue') && project.settings.chromaSafe !== false;
    this.el.classList.toggle('chroma-safe', this.chromaSafe);
    this._keyFilters(project);

    // creation order: scenes in list order (back -> front), then their elements in list order
    var order = [];
    S.scenes(project).forEach(function (sc) {
      (function walk(pid) {
        project.elements.forEach(function (el) { if (el.parentId === pid && el.type !== 'scene') { order.push(el); if (el.type === 'map') walk(el.id); } });
      })(sc.id);
    });
    order.forEach(function (el) {
      seen[el.id] = true;
      var impl = TBE.ElementTypes[el.type];
      if (!impl) return;
      var node = self.nodes[el.id];
      if (node && node.type !== el.type) { self._remove(el.id); node = null; }
      if (!node) {
        node = self.nodes[el.id] = { id: el.id, type: el.type, last: {}, sig: '', impl: impl, R: self };
        impl.create(node, el, self);
        node.dom.classList.add('tbe-node');
        node.dom.dataset.id = el.id;
      }
      var sig = JSON.stringify(el) + (impl.deps ? '|' + impl.deps(project, el) : '');
      if (sig !== node.sig) { node.sig = sig; node.el = el; node.last = {}; node.boxKey = null; node.lastFxFilt = node.lastFxTr = '?'; impl.update(node, el, self); }
      node.el = el;
    });
    Object.keys(this.nodes).forEach(function (id) { if (!seen[id]) self._remove(id); });
    // put DOM in the right container + order
    var containers = new Map();
    order.forEach(function (el) {
      var node = self.nodes[el.id];
      if (!node) return;
      var parent = idx[el.parentId];
      var target = parent && parent.type === 'map' && self.nodes[parent.id] ? self.nodes[parent.id].layer : (el.space === 'screen' ? self.hud : self.world);
      node.container = target;
      node.inMap = !!(parent && parent.type === 'map');
      if (!containers.has(target)) containers.set(target, []);
      containers.get(target).push(node.dom);
    });
    containers.forEach(function (doms, box) {
      var same = box.children.length === doms.length && doms.every(function (d, i) { return box.children[i] === d; });
      if (!same) doms.forEach(function (d) { box.appendChild(d); });
    });
    this.idx = idx;
  };
  /* chroma key filters for image / video panels with key.on (SVG feColorMatrix, kept inside the stage so
     a frame export carries them too). alpha = (amount - D) / soft, D = how close a pixel is to the key colour */
  Renderer.prototype._keyFilters = function (project) {
    var out = '', self = this;
    project.elements.forEach(function (el) {
      if (el.type !== 'media' || !el.key || !el.key.on) return;
      var k = U.hexToRgb ? U.hexToRgb(el.key.color || '#00ff00') : null;
      if (!k) { var hx = String(el.key.color || '#00ff00').replace('#', ''); k = { r: parseInt(hx.substr(0, 2), 16), g: parseInt(hx.substr(2, 2), 16), b: parseInt(hx.substr(4, 2), 16) }; }
      var K = [k.r / 255, k.g / 255, k.b / 255], m = (K[0] + K[1] + K[2]) / 3, u = K.map(function (v) { return v - m; });
      var ku = K[0] * u[0] + K[1] * u[1] + K[2] * u[2];
      if (ku < 0.02) return;                                       // grey key colour: nothing to key
      var soft = Math.max(0.02, +el.key.soft || 0.25), amt = el.key.amount == null ? 0.55 : +el.key.amount, c = 1 / (soft * ku);
      var row = [-c * u[0], -c * u[1], -c * u[2], 0, amt / soft].map(function (v) { return Math.round(v * 10000) / 10000; }).join(' ');
      var sp = U.clamp01(+el.key.spill || 0), ch = K.indexOf(Math.max.apply(null, K));
      var M = [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0]];
      if (sp > 0) { M[ch] = [0, 0, 0, 0, 0]; M[ch][ch] = 1 - sp; [0, 1, 2].forEach(function (o) { if (o !== ch) M[ch][o] = sp / 2; }); }
      out += '<filter id="tbekey-' + el.id + '" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">' +
        '<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ' + row + '" result="k"/>' +
        '<feColorMatrix in="SourceGraphic" type="matrix" values="' + M.map(function (q) { return q.join(' '); }).join('  ') + '" result="d"/>' +
        '<feComposite in="d" in2="k" operator="in"/></filter>';
    });
    if (this.lastDefs !== out) { this.defs.innerHTML = out; this.lastDefs = out; }
  };
  /* the box an element is drawn with right now: its own settings, moved / resized by xform events
     (expand / return), and for comms panels the active speaker's own size */
  Renderer.prototype.effEl = function (el) {
    var nd = this.nodes[el.id];
    if (!nd) return el;
    if (nd.xfBox) el = Object.assign({}, el, nd.xfBox);
    if (el.type === 'comms' && nd.effBox) el = Object.assign({}, el, nd.effBox);
    return el;
  };
  Renderer.prototype._remove = function (id) {
    var node = this.nodes[id];
    if (!node) return;
    if (node.impl.destroy) node.impl.destroy(node);
    if (node.dom && node.dom.parentNode) node.dom.parentNode.removeChild(node.dom);
    delete this.nodes[id];
  };

  /* ---------- per-frame ---------- */
  /* opts: { audioT, playing, ghost (editor), camera (override pose), selected } */
  Renderer.prototype.render = function (state, opts) {
    var project = this.project;
    if (!project || !state) return;
    opts = opts || {};
    var cam = opts.camera || state.camera;
    this.lastCam = cam;
    var tf = C.matrix(cam).toString();
    if (tf !== this.lastWorldTf) { this.world.style.transform = tf; this.lastWorldTf = tf; }
    var self = this, idx = this.idx || S.index(project);
    // texture frame (1.1): random texture runs on its own 30 Hz clock at every output frame rate (TBE.TEX_FPS)
    var fps = TBE.TEX_FPS;
    var frame = Math.floor(state.t * fps + 1e-6);
    // focus effect "enlarge the element": the focused element (and, while sliding, the previous one) scale around their centre
    var fzMap = {}, fo = state.focus;
    if (fo && fo.target && fo.fx && fo.fx.zoom && fo.fx.zoom.on && fo.level > 0) {
      var amt = Math.max(1, +fo.fx.zoom.amount || 1.08) - 1, mo = fo.from ? (fo.morph == null ? 1 : fo.morph) : 1;
      fzMap[fo.target] = 1 + amt * fo.level * mo;
      if (fo.from && fo.from !== fo.target && mo < 1) fzMap[fo.from] = 1 + amt * (1 - mo);
    }
    this.focusZoom = fzMap;
    // quality: the stage window and exports use the project's output quality; the editor preview may use a lower
    // "preview quality" of its own (phase 8) so a slow PC never changes what is exported
    var quality = this.quality = this.opts.quality ? this.opts.quality(project) : project.settings.quality;
    var ctxBase = { t: state.t, frame: frame, fps: fps, audioT: opts.audioT == null ? state.t : opts.audioT, playing: !!opts.playing, project: project, R: this, speakers: state.speakers, statuses: state.statuses || {}, quality: quality, state: state, ghostAll: !!opts.ghost };
    var fxEls = state.fx ? state.fx.els : {}, FXL = TBE.fxLayers;
    Object.keys(this.nodes).forEach(function (id) {
      var node = self.nodes[id], el = node.el, n = state.nodes[id];
      if (!el || !n) return;
      // presence = own level x levels of ancestors that have no DOM of their own (scenes)
      var presence = n.level, cur = idx[el.parentId], blocked = n.disabled, guard = 0;
      while (cur && guard++ < 20) {
        var pn = state.nodes[cur.id];
        if (!pn || pn.disabled || !cur.enabled) { blocked = true; break; }
        if (cur.type === 'scene') presence *= pn.level;
        cur = idx[cur.parentId];
      }
      if (el.groupId && idx[el.groupId]) {                   // group: no DOM of its own, its level multiplies the members
        var gn = state.nodes[el.groupId];
        if (!gn || gn.disabled || !idx[el.groupId].enabled) blocked = true; else presence *= gn.level;
      }
      var ghost = false;
      if (blocked) presence = 0;
      else if (opts.ghost && presence <= 0.001) ghost = true;
      var visible = presence > 0.001 || ghost;
      node.ghosted = ghost;
      if (node.last.display !== visible) { node.dom.style.display = visible ? '' : 'none'; node.last.display = visible; }
      if (node.dom.classList.contains('tbe-ghost') !== ghost) node.dom.classList.toggle('tbe-ghost', ghost);
      if (!visible) { if (node.impl.hidden) node.impl.hidden(node, el); return; }
      var ctx = Object.create(ctxBase);
      ctx.n = n; ctx.ghost = ghost; ctx.focusScale = fzMap[id] || 1;
      ctx.level = ghost ? 1 : n.level;
      ctx.phase = ghost ? 'on' : n.phase;
      ctx.type = ghost ? null : n.type;
      // presence = what the ancestors contribute (the element's own level is applied by its look)
      if (ghost) {
        var pnode = self.nodes[el.parentId];
        ctx.presence = pnode && pnode.ghosted ? 1 : 0.24;   // inside a ghosted map: the map is already faint
      } else ctx.presence = presence / Math.max(0.0001, n.level);
      // expand / return: draw with the moved / resized box (resizing re-applies the element's settings)
      var xb = ghost ? null : n.box || null;
      node.xfBox = xb;
      if (xb) {
        el = Object.assign({}, el, xb);
        var bk = Math.round(xb.w * 10) + 'x' + Math.round(xb.h * 10);
        if (node.boxKey !== bk && (Math.abs(xb.w - node.el.w) > 0.05 || Math.abs(xb.h - node.el.h) > 0.05 || node.boxKey)) { node.boxKey = bk; node.impl.update(node, el, self); }
      } else if (node.boxKey) { node.boxKey = null; node.impl.update(node, el, self); }
      node.impl.frame(node, el, ctx);
      if (FXL && (fxEls[id] || node.lastFxFilt || node.lastFxTr || node.fxo)) {
        if (fxEls[id] && !ghost) FXL.element(node, el, fxEls[id], ctx); else FXL.clearElement(node);
      }
    });
    if (opts.selected !== undefined) this.selected = opts.selected;
    this.renderFocus(state.focus);
    // grade, tint and atmosphere
    var fxCfg = project.effects;
    var g = fxCfg.grade;
    var gradeOn = fxCfg.enabled && g.on;
    var filt = gradeOn ? 'brightness(' + g.brightness + ') contrast(' + g.contrast + ') saturate(' + g.saturation + ')' : 'none';
    var cf = FXL && state.fx ? FXL.composite(this, state.fx.comp, state.t, frame) : '';
    if (cf) filt = filt === 'none' ? cf : filt + ' ' + cf;
    if (this.lastFilter !== filt) { this.graded.style.filter = filt === 'none' ? '' : filt; this.lastFilter = filt; }
    var tintOn = gradeOn && !this.cleanKey && g.tintAmount > 0;
    this.tint.style.display = tintOn ? '' : 'none';
    if (tintOn) { this.tint.style.background = g.tint; this.tint.style.opacity = g.tintAmount; }
    this.fx.render(state.t, fps, fxCfg, quality, this.cleanKey, project.settings.flashSafe !== false);
  };

  /* ---------- on-screen outline of an element (stage px) - used by focus effects, connections, the editor ---------- */
  function bbox(pts) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (q) { if (q.x < x0) x0 = q.x; if (q.y < y0) y0 = q.y; if (q.x > x1) x1 = q.x; if (q.y > y1) y1 = q.y; });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  Renderer.bbox = bbox;
  Renderer.prototype.screenShape = function (el) {
    if (!el || el.type === 'scene') return null;
    if (el.type === 'link') { var n = this.nodes[el.id]; return n && n.ends ? [n.ends.a, n.ends.b] : null; }
    el = this.effEl(el);
    var M = this.matrixOf(el);
    var pr = function (x, y) { var q = C.project(M, x, y, 0); return { x: q.x, y: q.y }; };
    if (el.type === 'marker') {
      var r = Math.max(4, el.radius || 40) * (el.scale || 1) * 1.2, out = [];
      for (var k = 0; k < 24; k++) { var a = k / 24 * Math.PI * 2; out.push(pr(Math.cos(a) * r, Math.sin(a) * r)); }
      return out;
    }
    if (el.type === 'arrow') { var b = bbox(el.points.map(function (q) { return pr(q[0], q[1]); })); return [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }]; }
    if (el.type === 'outline' && el.shape === 'poly' && el.points) return el.points.map(function (q) { return pr(q[0] * el.w, q[1] * el.h); });
    return [pr(0, 0), pr(el.w, 0), pr(el.w, el.h), pr(0, el.h)];
  };

  /* ---------- focus layer ---------- */
  Renderer.prototype.renderFocus = function (f) {
    var L = this.focusEl, el = f && this.idx ? this.idx[f.target] : null;
    var shape = el && f.level > 0.001 ? this.screenShape(el) : null;
    var zk = shape && this.focusZoom ? this.focusZoom[f.target] || 1 : 1;
    if (zk !== 1) { var zb = bbox(shape); shape = shape.map(function (q) { return { x: zb.cx + (q.x - zb.cx) * zk, y: zb.cy + (q.y - zb.cy) * zk }; }); }
    if (!shape || !shape.length) { if (L.style.display !== 'none') L.style.display = 'none'; this.focusKey = ''; return; }
    var fx = f.fx, pad = fx.pad || 0, b = bbox(shape);
    if (f.from && f.morph < 1) {
      var fs = this.screenShape(this.idx[f.from]);
      if (fs) { var b0 = bbox(fs), m = f.morph; b = { x: b0.x + (b.x - b0.x) * m, y: b0.y + (b.y - b0.y) * m, w: b0.w + (b.w - b0.w) * m, h: b0.h + (b.h - b0.h) * m }; b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2; }
    }
    var x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, hh = b.h + pad * 2, cx = x + w / 2, cy = y + hh / 2, lvl = f.level;
    var key = [x, y, w, hh, lvl, f.morph].map(function (v) { return Math.round(v * 10); }).join(',') + JSON.stringify(fx) + shape.map(function (q) { return Math.round(q.x) + ' ' + Math.round(q.y); }).join(',');
    if (L.style.display === 'none') L.style.display = '';
    if (key === this.focusKey) return;
    this.focusKey = key;
    var id = this.uidTag, n = function (v) { return Math.round(v * 10) / 10; };
    var spot = fx.spotlight && fx.spotlight.on, rx = w / 2, ry = hh / 2;
    if (spot && fx.spotlight.shape === 'circle') rx = ry = Math.max(rx, ry);
    if (spot) { rx *= 1.18; ry *= 1.18; }
    var soft = spot ? Math.max(2, (fx.spotlight.soft || 0.5) * Math.min(rx, ry) * 0.5) : 4;
    var hole = spot ? '<ellipse cx="' + n(cx) + '" cy="' + n(cy) + '" rx="' + n(rx) + '" ry="' + n(ry) + '" fill="black" filter="url(#fs' + id + ')"/>'
      : '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(hh) + '" rx="10" fill="black" filter="url(#fs' + id + ')"/>';
    var poly = shape.map(function (q) { return n(q.x) + ',' + n(q.y); }).join(' ');
    var out = '<defs><filter id="fs' + id + '" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="' + n(soft) + '"/></filter>' +
      '<filter id="fg' + id + '" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="' + n((fx.glow.size || 20) * 0.45) + '"/></filter>' +
      '<mask id="fm' + id + '" maskUnits="userSpaceOnUse" x="-50" y="-50" width="2020" height="1180"><rect x="-50" y="-50" width="2020" height="1180" fill="white"/>' + hole + '</mask>';
    var vr = Math.max(rx, ry) * 1.1;
    if (fx.vignette && fx.vignette.on) out += '<radialGradient id="fv' + id + '" gradientUnits="userSpaceOnUse" cx="' + n(cx) + '" cy="' + n(cy) + '" r="' + n(vr + 900) + '"><stop offset="' + n(vr / (vr + 900)) + '" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="1"/></radialGradient>';
    out += '</defs>';
    if (fx.dim && fx.dim.on) out += '<rect x="-50" y="-50" width="2020" height="1180" fill="' + fx.dim.color + '" opacity="' + n(fx.dim.amount * lvl * 100) / 100 + '" mask="url(#fm' + id + ')"/>';
    if (fx.vignette && fx.vignette.on) out += '<rect x="-50" y="-50" width="2020" height="1180" fill="url(#fv' + id + ')" opacity="' + n(fx.vignette.amount * lvl * 100) / 100 + '"/>';
    var ring = lvl * (f.from ? f.morph : 1);
    if (fx.glow && fx.glow.on) out += '<polygon points="' + poly + '" fill="none" stroke="' + fx.glow.color + '" stroke-width="' + n(fx.glow.size || 20) + '" stroke-linejoin="round" opacity="' + n(0.75 * ring * 100) / 100 + '" filter="url(#fg' + id + ')"/>';
    if (fx.outline && fx.outline.on) out += '<polygon points="' + poly + '" fill="none" stroke="' + fx.outline.color + '" stroke-width="' + n(fx.outline.width || 3) + '" stroke-linejoin="round"' + (fx.outline.dashed ? ' stroke-dasharray="14 9"' : '') + ' opacity="' + n(ring * 100) / 100 + '"/>';
    this.focusSvg.innerHTML = out;
    // background blur (approximation): everything except the hole
    var bs = this.focusBlur.style;
    if (fx.blur && fx.blur.on && fx.blur.amount > 0) {
      var holePath = spot ? 'M' + n(cx - rx) + ' ' + n(cy) + 'a' + n(rx) + ' ' + n(ry) + ' 0 1 0 ' + n(rx * 2) + ' 0a' + n(rx) + ' ' + n(ry) + ' 0 1 0 ' + n(-rx * 2) + ' 0Z'
        : 'M' + n(x) + ' ' + n(y) + 'h' + n(w) + 'v' + n(hh) + 'h' + n(-w) + 'Z';
      bs.display = 'block';          // (the stylesheet hides this layer by default - '' would leave it hidden)
      bs.backdropFilter = bs.webkitBackdropFilter = 'blur(' + n(fx.blur.amount * lvl) + 'px)';
      bs.clipPath = "path(evenodd, 'M-50 -50H1970V1130H-50Z " + holePath + "')";
      this.focusBlur.setAttribute('data-blur', n(fx.blur.amount * lvl));     // the frame export rebuilds the blur from these
      this.focusBlur.setAttribute('data-hole', holePath);
    } else bs.display = 'none';
  };

  /* ---------- geometry for the editor (local -> stage px) ---------- */
  Renderer.prototype.localMatrix = function (el) {
    if (el.type === 'marker') return new DOMMatrix().translateSelf(el.x, el.y, 0);
    if (el.type === 'arrow' || el.type === 'link') return new DOMMatrix();
    el = this.effEl(el);                                          // expanded box / the active speaker's own panel size
    var z = (el.space === 'world' && !this._inMap(el)) ? (el.z || 0) : 0;
    return C.boxMatrix(el.x, el.y, z, el.w, el.h, el.rot || 0, el.scale || 1, el.scale || 1);
  };
  Renderer.prototype._inMap = function (el) { var p = this.idx && this.idx[el.parentId]; return !!(p && p.type === 'map'); };
  /* matrix of the container an element lives in */
  Renderer.prototype.parentMatrix = function (el, camOverride) {
    var p = this.idx && this.idx[el.parentId];
    if (p && p.type === 'map') return this.matrixOf(p, camOverride);
    if (el.space === 'screen') return new DOMMatrix();
    return C.matrix(camOverride || this.lastCam);
  };
  Renderer.prototype.matrixOf = function (el, camOverride) { return this.parentMatrix(el, camOverride).multiply(this.localMatrix(el)); };

  TBE.Renderer = Renderer;
})(window);
