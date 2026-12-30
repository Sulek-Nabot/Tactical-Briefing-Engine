/* =============================================================================
   EDITOR PREVIEW (centre)
   The same renderer as the stage window plus an editing overlay.

   Pointer interactions are explicit, mutually exclusive MODES:
     idle    nothing happening
     move    press on an element's body          -> only x / y change
     resize  press on one of the 8 handles or     -> only the dragged edges move,
             on the wide edge zone of a box          the opposite side stays anchored
     rotate  press on the round handle above the box
     point   route / outline vertex / connection end / marker radius
     camera  camera override: right-drag = move, Alt+drag = tilt / turn
   The mode is decided on pointer-down from what was hit (handles first, they
   sit on top) and stays the same until pointer-up / cancel. The pointer is
   captured, so the drag never turns into a different interaction or reaches
   the map behind. Mouse positions are projected back onto the element's own
   plane with the exact camera matrix, so this works with zoom, tilt, rotation,
   perspective and inside maps.

   Resize keys: Shift = keep proportions (or tick "Keep proportions" on the
   element), Alt = resize from the centre. Maps resize by SCALE, so markers and
   routes on them stay on the same spot of the picture.
   A map that is not selected yet is only selected by the first press (it does not move),
   so missing a small panel by a few pixels cannot drag the whole map.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, C = TBE.camera, h = U.h;
  var EDGE_HIT = 14;          // screen px: width of the invisible edge zones
  var MIN_SIZE = { comms: [160, 60], text: [20, 16] };

  function Preview(app) {
    this.app = app;
    this.wrap = document.getElementById('previewWrap');
    this.host = document.getElementById('previewHost');
    this.R = new TBE.Renderer(this.host, { editor: true, audible: true,      // audible: footage sound may play here (never in the stage window)
      quality: function (p) { return app.previewQuality && app.previewQuality !== 'auto' ? app.previewQuality : p.settings.quality; },
      masterVolume: function () { var tr = app.transport, pp = app.store.project; return tr && pp && !tr.muted ? (pp.audio.volume == null ? 1 : pp.audio.volume) : 0; } });
    this.ev = new TBE.Evaluator();
    this.cameraOverride = null;
    this.mode = 'idle';
    this.svg = U.svg('svg', { width: 1920, height: 1080, viewBox: '0 0 1920 1080', style: 'position:absolute;left:0;top:0;overflow:visible' });
    this.R.overlay.appendChild(this.svg);
    this.on = true; this.safe = false; this.lastState = null;
    var self = this;
    new ResizeObserver(function () { self.R.fit('contain'); }).observe(this.host);
    this.R.fit('contain');
    this.host.addEventListener('pointerdown', function (e) { self.pointerDown(e); });
    this.host.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    this.host.addEventListener('wheel', function (e) { self.wheel(e); }, { passive: false });
  }
  Preview.prototype.setProject = function (p) { this.R.setProject(p); };
  Preview.prototype.refreshMedia = function (id) {
    var R = this.R;
    Object.keys(R.nodes).forEach(function (k) { var n = R.nodes[k]; n.sig = ''; n.mediaKey = null; n.mediaId = undefined; });
    R.setProject(this.app.store.project);
  };
  Preview.prototype.currentCamera = function () {
    return U.clone(this.cameraOverride || (this.lastState ? this.lastState.camera : C.DEFAULT));
  };
  Preview.prototype.setCameraOverride = function (pose, keepPanel) {
    this.cameraOverride = pose ? C.normalize(pose) : null;
    if (pose) Object.assign(pose, this.cameraOverride);
    if (pose && keepPanel) this.cameraOverride = pose;
    if (!keepPanel && this.app.panels.tab === 'camera') this.app.panels.render();
    this.app.updateModeHint();
  };

  /* draw one frame */
  Preview.prototype.frame = function (p, events, t, rev, opts) {
    if (!this.on) return;
    var st = this.ev.state(p, events, t, rev);
    this.lastState = st;
    var cam = this.cameraOverride || (opts.flat ? C.normalize(C.DEFAULT) : null);
    this.R.render(st, { audioT: opts.audioT, playing: opts.playing, ghost: opts.ghost, camera: cam });
    this.drawOverlay();
  };

  /* ---------- helpers ---------- */
  function isBoxed(el) { return S.POINT_TYPES.indexOf(el.type) < 0 && S.PATH_TYPES.indexOf(el.type) < 0 && el.type !== 'link' && el.type !== 'scene'; }
  Preview.prototype.isBoxed = isBoxed;
  /* which resize handles a box shows. A comms panel showing a speaker with their own size grows
     from its "grow from" corner, so only the handles away from that corner are offered. */
  Preview.prototype.allowedHandles = function (el, node) {
    if (!(el.type === 'comms' && node && node.ownSize)) return function () { return true; };
    var a = el.sizeAnchor || 'tl';
    if (a === 'c') return function () { return true; };
    var fixed = a.split('');           // e.g. 'bl' -> the bottom and left sides stay where they are
    return function (name) { return !fixed.some(function (ch) { return name.indexOf(ch) >= 0; }); };
  };
  /* resize cursor that matches the on-screen direction of a handle */
  function cursorFor(dx, dy) {
    var a = (Math.atan2(dy, dx) * 180 / Math.PI + 180) % 180;
    return a < 22.5 || a >= 157.5 ? 'ew-resize' : a < 67.5 ? 'nwse-resize' : a < 112.5 ? 'ns-resize' : 'nesw-resize';
  }
  var HANDLES = [   // [name, u, v] in 0..1 box coordinates
    ['tl', 0, 0], ['t', 0.5, 0], ['tr', 1, 0], ['r', 1, 0.5], ['br', 1, 1], ['b', 0.5, 1], ['bl', 0, 1], ['l', 0, 0.5]
  ];

  /* ---------- overlay ---------- */
  Preview.prototype.drawOverlay = function () {
    var app = this.app, svg = this.svg, R = this.R, p = app.store.project, self = this;
    U.clear(svg);
    var inv = 1 / (R.scale || 1);
    if (this.safe) svg.appendChild(U.svg('rect', { x: 96, y: 54, width: 1728, height: 972, class: 'ov-safe' }));
    if (app.sel.kind !== 'element') return;
    var multi = app.sel.ids.length > 1, edit = app.mode === 'edit';
    var add = function (tag, a) { var n = U.svg(tag, a); svg.appendChild(n); return n; };
    app.sel.ids.forEach(function (id) {
      var el = S.find(p, id), node = R.nodes[id];
      if (!el || el.type === 'scene' || !node || node.dom.style.display === 'none') return;
      var handles = edit && !multi && !el.locked && self.mode !== 'move';
      if (el.type === 'link') {
        var ends = node.ends;
        if (!ends) return;
        add('line', { x1: ends.a.x, y1: ends.a.y, x2: ends.b.x, y2: ends.b.y, class: 'ov-sel multi' });
        if (handles) [['from', ends.a], ['to', ends.b]].forEach(function (e2) {
          add('circle', { cx: e2[1].x, cy: e2[1].y, r: 9 * inv, class: 'ov-handle pt', 'data-handle': 'end:' + e2[0], style: 'cursor:move' });
        });
        return;
      }
      var M = R.matrixOf(el);
      var pr = function (x, y) { return C.project(M, x, y, 0); };
      if (el.type === 'arrow') {
        var pts = el.points.map(function (q) { return pr(q[0], q[1]); });
        add('polyline', { points: pts.map(function (q) { return q.x + ',' + q.y; }).join(' '), class: 'ov-sel multi' });
        if (handles) pts.forEach(function (q, i) { add('circle', { cx: q.x, cy: q.y, r: 9 * inv, class: 'ov-handle pt', 'data-handle': 'pt:' + i, style: 'cursor:move' }); });
        return;
      }
      if (el.type === 'marker') {
        var c0 = pr(0, 0), R1 = (el.radius || 40), ring = [];
        for (var k = 0; k <= 32; k++) { var a = k / 32 * Math.PI * 2, q = pr(Math.cos(a) * R1, Math.sin(a) * R1); ring.push(q.x + ',' + q.y); }
        add('polyline', { points: ring.join(' '), class: 'ov-sel' + (multi ? ' multi' : '') });
        add('circle', { cx: c0.x, cy: c0.y, r: 4 * inv, class: 'ov-dot' });
        if (handles) { var rq = pr(R1, 0); add('rect', { x: rq.x - 6 * inv, y: rq.y - 6 * inv, width: 12 * inv, height: 12 * inv, class: 'ov-handle', 'data-handle': 'rad', style: 'cursor:' + cursorFor(rq.x - c0.x, rq.y - c0.y) }); }
        return;
      }
      // boxed elements: outline, 4 wide edge zones, 8 handles, rotation handle
      // a comms panel shows the box it is drawn with (the active speaker may use their own size)
      var eb = R.effEl(el), bw = eb.w, bh = eb.h;
      var allowed = self.allowedHandles(el, node);
      var corners = [[0, 0], [bw, 0], [bw, bh], [0, bh]].map(function (q) { return pr(q[0], q[1]); });
      add('polygon', { points: corners.map(function (q) { return q.x + ',' + q.y; }).join(' '), class: 'ov-sel' + (multi ? ' multi' : '') });
      if (el.type === 'outline' && el.shape === 'poly' && el.points) {
        var vp = el.points.map(function (q) { return pr(q[0] * el.w, q[1] * el.h); });
        add('polygon', { points: vp.map(function (q) { return q.x + ',' + q.y; }).join(' '), class: 'ov-sel multi' });
      }
      if (!handles) return;
      var ctr = pr(bw / 2, bh / 2);
      // edge zones first (below the square handles)
      [['t', 0, 1], ['r', 1, 2], ['b', 2, 3], ['l', 3, 0]].forEach(function (e2) {
        if (!allowed(e2[0])) return;
        var a2 = corners[e2[1]], b2 = corners[e2[2]], mx = (a2.x + b2.x) / 2, my = (a2.y + b2.y) / 2;
        add('line', { x1: a2.x, y1: a2.y, x2: b2.x, y2: b2.y, class: 'ov-edge', 'stroke-width': EDGE_HIT * inv, 'data-handle': 'rs:' + e2[0], style: 'cursor:' + cursorFor(mx - ctr.x, my - ctr.y) });
      });
      HANDLES.forEach(function (hd) {
        if (!allowed(hd[0])) return;
        var q = pr(hd[1] * bw, hd[2] * bh), s = (hd[0].length === 2 ? 12 : 10) * inv;
        add('rect', { x: q.x - s / 2, y: q.y - s / 2, width: s, height: s, class: 'ov-handle' + (hd[0].length === 1 ? ' edge' : ''), 'data-handle': 'rs:' + hd[0], style: 'cursor:' + cursorFor(q.x - ctr.x, q.y - ctr.y) });
      });
      // rotation handle: 30 screen px beyond the top edge
      var top = pr(bw / 2, 0), dx = top.x - ctr.x, dy = top.y - ctr.y, dl = Math.hypot(dx, dy) || 1;
      var rh = { x: top.x + dx / dl * 30 * inv, y: top.y + dy / dl * 30 * inv };
      add('line', { x1: top.x, y1: top.y, x2: rh.x, y2: rh.y, class: 'ov-sel' });
      add('circle', { cx: rh.x, cy: rh.y, r: 7 * inv, class: 'ov-handle rot', 'data-handle': 'rot' });
      if (el.type === 'outline' && el.shape === 'poly' && el.points) el.points.forEach(function (q, i) {
        var vq = pr(q[0] * el.w, q[1] * el.h);
        add('circle', { cx: vq.x, cy: vq.y, r: 8 * inv, class: 'ov-handle pt', 'data-handle': 'vx:' + i, style: 'cursor:move' });
      });
    });
  };

  /* ---------- picking ---------- */
  Preview.prototype.hits = function (cx, cy) {
    var p = this.app.store.project, out = [];
    document.elementsFromPoint(cx, cy).forEach(function (node) {
      if (!node.closest) return;
      var n = node.closest('.tbe-node');
      if (!n || !this.host.contains(n)) return;
      var id = n.dataset.id;
      if (out.indexOf(id) >= 0) return;
      var el = S.find(p, id);
      if (!el || el.locked) return;
      out.push(id);
    }, this);
    return out;
  };
  /* the plane an element is drawn on (parent matrix + its depth) */
  Preview.prototype.planeMatrix = function (el) {
    var M = this.R.parentMatrix(el);
    if (isBoxed(el) && el.space === 'world' && !this.R._inMap(el) && el.z) M = M.multiply(new DOMMatrix().translateSelf(0, 0, el.z));
    return M;
  };
  Preview.prototype.toLocal = function (M, cx, cy) {
    var s = this.R.clientToStage(cx, cy);
    return C.unproject(M, s.x, s.y);
  };

  /* one captured drag: onMove(event) while the button is held; always cleaned up */
  Preview.prototype.capture = function (e, mode, onMove, onEnd) {
    var self = this, host = this.host, id = e.pointerId;
    this.mode = mode;
    e.preventDefault(); e.stopPropagation();
    try { host.setPointerCapture(id); } catch (err) { /* synthetic events */ }
    var move = function (m) { if (m.pointerId === id) onMove(m); };
    var finish = function (m) {
      if (m && m.pointerId != null && m.pointerId !== id) return;
      host.removeEventListener('pointermove', move); host.removeEventListener('pointerup', finish);
      host.removeEventListener('pointercancel', finish); host.removeEventListener('lostpointercapture', finish);
      window.removeEventListener('blur', finish);
      try { host.releasePointerCapture(id); } catch (err) { /* already released */ }
      if (self.mode === mode) self.mode = 'idle';
      host.style.cursor = '';
      self.app.invalidate('timeline', 'panels');          // rebuilt once after the drag (skipped while dragging)
      if (onEnd) onEnd(m);
    };
    host.addEventListener('pointermove', move); host.addEventListener('pointerup', finish);
    host.addEventListener('pointercancel', finish); host.addEventListener('lostpointercapture', finish);
    window.addEventListener('blur', finish);
  };

  Preview.prototype.pointerDown = function (e) {
    var app = this.app;
    if (this.mode !== 'idle') { e.preventDefault(); return; }        // a drag is already running
    if (e.button === 2 || e.button === 1 || (e.altKey && this.cameraOverride && e.button === 0 && !(e.target.getAttribute && e.target.getAttribute('data-handle')))) {
      if (this.cameraOverride) { this.cameraDrag(e); return; }
      if (e.button !== 0) return;
    }
    if (e.button !== 0) return;
    var handle = e.target.getAttribute && e.target.getAttribute('data-handle');
    if (handle && app.mode === 'edit') { this.handleDrag(e, handle); return; }
    var hits = this.hits(e.clientX, e.clientY);
    if (!hits.length) { if (!e.shiftKey) app.sel.clear(); return; }
    var pick = hits[0];
    if (e.altKey && app.sel.kind === 'element') {
      var i = hits.indexOf(app.sel.first());
      pick = hits[(i + 1) % hits.length];
    } else if (app.sel.kind === 'element' && hits.indexOf(app.sel.first()) >= 0 && !e.shiftKey) pick = app.sel.first();
    if (e.shiftKey || e.ctrlKey) { app.sel.toggle('element', pick); return; }
    var was = app.sel.kind === 'element' && app.sel.has(pick);
    // a member of a group: the first click selects the whole group (Alt+click = just this member)
    var pe = S.find(app.store.project, pick), grp = pe && pe.groupId ? S.find(app.store.project, pe.groupId) : null;
    if (!was && grp && !grp.locked && !e.altKey) {
      var mem = app.store.project.elements.filter(function (m) { return m.groupId === grp.id && !m.locked; }).map(function (m) { return m.id; });
      app.sel.set('element', mem);
      if (app.mode !== 'edit') return;
      this.moveDrag(e);
      return;
    }
    if (!was) app.sel.set('element', [pick]);
    var el = S.find(app.store.project, pick);
    if (app.mode !== 'edit') return;
    if (el && el.type === 'map' && !was) { e.preventDefault(); return; }   // first press on a map only selects it
    this.moveDrag(e);
  };

  /* is the element shown moved / expanded by an xform event right now? Then dragging edits that box:
     { kind: 'expand' (writes el.expand.box), 'to' (writes the event's target), 'busy' (still moving) } */
  Preview.prototype.xfTarget = function (el) {
    var st = this.lastState, n = st && st.nodes[el.id];
    if (!n || !n.box || !n.xfEv) return null;
    if (!n.xfDone) return { kind: 'busy' };
    var q = n.xfEv.p || {};
    if (q.expand) return { kind: 'expand', box: n.box };
    if (q.to) return { kind: 'to', box: n.box, evId: n.xfEv.id };
    return { kind: 'busy' };
  };
  /* write box values (x, y, w, h, rot, scale) either to the element or to its active expanded / moved box */
  Preview.prototype.writeBox = function (x, pp, xf, vals) {
    if (!xf) { Object.assign(x, vals); return; }
    if (xf.kind === 'expand') {
      x.expand = x.expand || {};
      var b = Object.assign({}, xf.box, x.expand.mode === 'box' && x.expand.box ? x.expand.box : {}, vals);
      x.expand.mode = 'box'; x.expand.box = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), scale: U.round(b.scale, 4), rot: U.round(b.rot, 2) };
    } else if (xf.kind === 'to') {
      S.activeTake(pp).events.forEach(function (ev) { if (ev.id === xf.evId) { ev.p = Object.assign({}, ev.p); ev.p.to = Object.assign({}, ev.p.to, vals); } });
    }
  };

  Preview.prototype.moveDrag = function (e) {
    var app = this.app, self = this, p = app.store.project, key = 'pvmove:' + U.uid('d');
    var items = app.sel.ids.map(function (id) { return S.find(p, id); }).filter(function (el) { return el && el.type !== 'scene' && !el.locked; }).map(function (el) {
      var M = el.type === 'link' ? C.matrix(self.R.lastCam) : self.planeMatrix(el);   // free connection ends live in world space
      var xf = self.xfTarget(el), eb = xf && xf.box ? xf.box : el;
      return { id: el.id, M: M, start: self.toLocal(M, e.clientX, e.clientY), x: eb.x, y: eb.y, xf: xf, pts: el.points && el.type !== 'outline' ? U.clone(el.points) : null, link: el.type === 'link' ? U.clone({ from: el.from, to: el.to }) : null };
    });
    if (!items.length) return;
    if (items.some(function (it) { return it.xf && it.xf.kind === 'busy'; })) { app.toast('It is moving / expanding at this moment - move the playhead to after the move to edit where it goes.'); return; }
    if (items.some(function (it) { return it.xf; })) this.setInfo('Editing the EXPANDED position (its own position is unchanged - Return / Shift+U shows it)');
    var x0 = e.clientX, y0 = e.clientY, moved = false;
    this.capture(e, 'move', function (m) {
      if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 3) return;
      moved = true;
      self.host.style.cursor = 'move';
      var cx = m.clientX, cy = m.clientY;
      if (m.shiftKey) { if (Math.abs(cx - x0) > Math.abs(cy - y0)) cy = y0; else cx = x0; }
      app.store.commit('Move element', function (pp) {
        items.forEach(function (it) {
          var el = S.find(pp, it.id), q = self.toLocal(it.M, cx, cy);
          if (!el || !q || !it.start) return;
          var dx = q.x - it.start.x, dy = q.y - it.start.y;
          if (it.pts) el.points = it.pts.map(function (pt) { return [Math.round(pt[0] + dx), Math.round(pt[1] + dy)]; });
          else if (it.link) ['from', 'to'].forEach(function (k) { if (!it.link[k].id) { el[k].x = Math.round(it.link[k].x + dx); el[k].y = Math.round(it.link[k].y + dy); } });
          else if (it.xf) self.writeBox(el, pp, it.xf, { x: Math.round(it.x + dx), y: Math.round(it.y + dy) });
          else { el.x = Math.round(it.x + dx); el.y = Math.round(it.y + dy); }
        });
      }, { coalesce: key, source: 'preview' });
    });
  };

  /* resize / rotate / point handles */
  Preview.prototype.handleDrag = function (e, handle) {
    var app = this.app, self = this, p = app.store.project, el = S.find(p, app.sel.first());
    if (!el || el.locked) return;
    var key = 'pvhandle:' + U.uid('d'), parts = handle.split(':'), kind = parts[0];
    var Mp = this.planeMatrix(el);
    var label = { rs: 'Resize ', rot: 'Rotate ', pt: 'Move route point of ', vx: 'Move outline point of ', rad: 'Marker size of ', end: 'Move connection end of ' }[kind] + el.name;
    var commit = function (fn) { app.store.commit(label, function (pp) { var x = S.find(pp, el.id); if (x) fn(x, pp); }, { coalesce: key, source: 'preview' }); };

    if (kind === 'pt') {
      var pi = parseInt(parts[1], 10);
      this.capture(e, 'point', function (m) { var q = self.toLocal(Mp, m.clientX, m.clientY); if (q) commit(function (x) { if (x.points[pi]) x.points[pi] = [Math.round(q.x), Math.round(q.y)]; }); });
      return;
    }
    if (kind === 'rad') {
      this.capture(e, 'point', function (m) {
        var q = self.toLocal(Mp, m.clientX, m.clientY); if (!q) return;
        commit(function (x) { x.radius = Math.max(4, Math.round(Math.hypot(q.x - el.x, q.y - el.y) / (el.scale || 1))); });
      });
      return;
    }
    if (kind === 'end') {
      var which = parts[1], camM = TBE.camera.matrix(this.R.lastCam);
      this.capture(e, 'point', function (m) {
        var q = self.toLocal(camM, m.clientX, m.clientY); if (!q) return;
        commit(function (x) { x[which].id = null; x[which].x = Math.round(q.x); x[which].y = Math.round(q.y); });
      }, function (m) {
        // released over another element: attach the end to it
        if (!m || m.type !== 'pointerup') return;
        var over = self.hits(m.clientX, m.clientY).filter(function (id) { return id !== el.id; })[0];
        if (over) app.store.commit('Attach connection end', function (pp) { var x = S.find(pp, el.id); if (x) { x[which].id = over; } });
      });
      return;
    }

    var xf = this.xfTarget(el);
    if (xf && xf.kind === 'busy') { app.toast('It is moving / expanding at this moment - move the playhead to after the move to edit where it goes.'); return; }
    var eb0 = xf ? xf.box : el;
    var start = { x: eb0.x, y: eb0.y, w: eb0.w, h: eb0.h, rot: eb0.rot || 0, s: eb0.scale || 1 };
    // comms: while a speaker with their OWN panel size is active, the handles resize that speaker's size
    // (the panel keeps its "grow from" corner); otherwise the shared panel size
    var nd = this.R.nodes[el.id], own = el.type === 'comms' && nd && nd.ownSize && nd.effSpk && kind === 'rs';
    if (el.type === 'comms' && nd && nd.effBox) { start.x = nd.effBox.x; start.y = nd.effBox.y; start.w = nd.effBox.w; start.h = nd.effBox.h; }
    var L = C.boxMatrix(start.x, start.y, 0, start.w, start.h, start.rot, start.s, start.s);
    var ctr = L.transformPoint(new DOMPoint(start.w / 2, start.h / 2, 0, 1));
    var q0 = this.toLocal(Mp, e.clientX, e.clientY);
    if (!q0) return;

    if (kind === 'rot') {
      var a0 = Math.atan2(q0.y - ctr.y, q0.x - ctr.x);
      this.capture(e, 'rotate', function (m) {
        var q = self.toLocal(Mp, m.clientX, m.clientY); if (!q) return;
        var r = start.rot + (Math.atan2(q.y - ctr.y, q.x - ctr.x) - a0) * 180 / Math.PI;
        r = ((r + 180) % 360 + 360) % 360 - 180;
        r = m.shiftKey ? Math.round(r / 15) * 15 : Math.round(r * 10) / 10;
        commit(function (x, pp) { self.writeBox(x, pp, xf, { rot: r }); });
        self.setInfo('Rotation ' + r + '°  (Shift = 15° steps)' + (xf ? ' - expanded box' : ''));
      }, function () { self.setInfo(''); });
      return;
    }
    if (kind === 'vx') {
      var vi = parseInt(parts[1], 10), Linv = L.inverse();
      this.capture(e, 'point', function (m) {
        var q = self.toLocal(Mp, m.clientX, m.clientY); if (!q) return;
        var lp = Linv.transformPoint(new DOMPoint(q.x, q.y, 0, 1));
        commit(function (x) { if (x.points[vi]) x.points[vi] = [U.round(lp.x / start.w, 4), U.round(lp.y / start.h, 4)]; });
      });
      return;
    }

    /* ---- resize ---- */
    var name = parts[1];
    var hx = name.indexOf('l') >= 0 ? -1 : name.indexOf('r') >= 0 ? 1 : 0;
    var hy = name.indexOf('t') >= 0 ? -1 : name.indexOf('b') >= 0 ? 1 : 0;
    var scaleMode = el.type === 'map';                 // maps grow by scale so annotations stay attached
    var minS = MIN_SIZE[el.type] || [16, 16];
    var RS = new DOMMatrix().rotateSelf(0, 0, start.rot).scaleSelf(start.s, start.s, 1), RSinv = RS.inverse();
    var toBox = function (q) { return RSinv.transformPoint(new DOMPoint(q.x, q.y, 0, 1)); };     // parent delta -> box px
    var v0 = toBox(q0);
    var ratio = start.w / Math.max(1, start.h);
    this.capture(e, 'resize', function (m) {
      var q = self.toLocal(Mp, m.clientX, m.clientY); if (!q) return;
      var v = toBox(q), center = m.altKey || (own && el.sizeAnchor === 'c');
      var dx = (v.x - v0.x) * (center ? 2 : 1), dy = (v.y - v0.y) * (center ? 2 : 1);
      var w = hx ? Math.max(minS[0], start.w + hx * dx) : start.w;
      var hh = hy ? Math.max(minS[1], start.h + hy * dy) : start.h;
      if (m.shiftKey || el.lockAspect || scaleMode) {
        if (hx && hy) { if (Math.abs(w / start.w - 1) >= Math.abs(hh / start.h - 1)) hh = w / ratio; else w = hh * ratio; }
        else if (hx) hh = w / ratio; else w = hh * ratio;
        if (w < minS[0]) { w = minS[0]; hh = w / ratio; } if (hh < minS[1]) { hh = minS[1]; w = hh * ratio; }
      }
      // anchor = the opposite side (or the centre with Alt); it keeps its place in the parent
      var fx = center || !hx ? 0.5 : hx < 0 ? 1 : 0, fy = center || !hy ? 0.5 : hy < 0 ? 1 : 0;
      var A = L.transformPoint(new DOMPoint(fx * start.w, fy * start.h, 0, 1));
      var info;
      commit(function (x, pp) {
        if (scaleMode) {
          var k = w / start.w, s2 = Math.max(0.02, start.s * k);
          var off = new DOMMatrix().rotateSelf(0, 0, start.rot).scaleSelf(s2, s2, 1).transformPoint(new DOMPoint((fx - 0.5) * start.w, (fy - 0.5) * start.h, 0, 1));
          self.writeBox(x, pp, xf, { scale: U.round(s2, 4), x: Math.round(A.x - off.x - start.w / 2), y: Math.round(A.y - off.y - start.h / 2) });
          info = 'Map scale ' + U.round(s2, 3);
          return;
        }
        var W2 = Math.round(w), H2 = Math.round(hh);
        if (own) {
          var sp = (pp.speakers || []).filter(function (z) { return z.id === nd.effSpk; })[0];
          if (sp) { sp.look = sp.look || {}; sp.look.w = W2; sp.look.h = H2; }
          info = W2 + ' × ' + H2 + ' px - ' + (sp ? sp.name : 'speaker') + '\'s own panel size';
          return;
        }
        var off2 = RS.transformPoint(new DOMPoint((fx - 0.5) * W2, (fy - 0.5) * H2, 0, 1));
        self.writeBox(x, pp, xf, { w: W2, h: H2, x: Math.round(A.x - off2.x - W2 / 2), y: Math.round(A.y - off2.y - H2 / 2) });
        info = W2 + ' × ' + H2 + ' px' + (xf ? ' - expanded box' : '');
      });
      self.setInfo(info + '   (Shift = keep proportions, Alt = from the centre)');
    }, function () { self.setInfo(''); });
  };
  Preview.prototype.setInfo = function (txt) { var el = document.getElementById('statusInfo'); if (el) el.textContent = txt; };

  /* camera override: drag to move / tilt, wheel to zoom */
  Preview.prototype.cameraDrag = function (e) {
    var self = this, cam = this.cameraOverride, x0 = e.clientX, y0 = e.clientY, start = U.clone(cam), tilt = e.altKey && e.button === 0;
    var M0 = C.matrix(start), w0 = this.toLocal(M0, x0, y0);
    this.capture(e, 'camera', function (m) {
      if (tilt) { cam.rx = U.clamp(start.rx - (m.clientY - y0) * 0.25, -85, 85); cam.ry = U.clamp(start.ry + (m.clientX - x0) * 0.25, -85, 85); }
      else { var w1 = self.toLocal(M0, m.clientX, m.clientY); if (w0 && w1) { cam.x = start.x - (w1.x - w0.x); cam.y = start.y - (w1.y - w0.y); } }
      self.setCameraOverride(cam, true);
    }, function () { if (self.app.panels.tab === 'camera') self.app.panels.render(); });
  };
  Preview.prototype.wheel = function (e) {
    if (!this.cameraOverride) return;
    e.preventDefault();
    var c = this.cameraOverride;
    c.zoom = U.clamp(c.zoom * Math.pow(1.0015, -e.deltaY), 0.1, 12);
    this.setCameraOverride(c, true);
    clearTimeout(this.wheelT);
    var self = this;
    this.wheelT = setTimeout(function () { if (self.app.panels.tab === 'camera') self.app.panels.render(); }, 250);
  };

  /* files dropped on the preview: replace the media of the element under the mouse, or add a new panel */
  Preview.prototype.dropFiles = function (files, cx, cy) {
    var app = this.app, self = this, p = app.store.project;
    var target = this.hits(cx, cy).map(function (id) { return S.find(p, id); }).filter(function (el) { return el && (el.type === 'media' || el.type === 'map'); })[0];
    return TBE.io.importFiles(app, files).then(function (res) {
      var visual = res.filter(function (r) { return r.kind !== 'audio'; }), audio = res.filter(function (r) { return r.kind === 'audio'; });
      if (audio.length) app.addNarrationTracks(audio);
      if (!visual.length) return;
      if (target && (target.type === 'media' || visual[0].kind === 'image')) {
        app.store.commit('Replace media of ' + target.name, function (pp) { S.find(pp, target.id).mediaId = visual[0].id; });
        app.sel.set('element', [target.id]);
        visual = visual.slice(1);
      }
      visual.forEach(function (r, i) {
        var M = C.matrix(self.R.lastCam), s = self.R.clientToStage(cx, cy), q = C.unproject(M, s.x, s.y) || { x: 960, y: 540 };
        app.addElement('media', { mediaId: r.id, name: r.name.replace(/\.[^.]+$/, ''), x: Math.round(q.x - 320 + i * 40), y: Math.round(q.y - 200 + i * 40), label: r.kind === 'video' ? 'FOOTAGE' : 'EVIDENCE' });
      });
    });
  };
  TBE.Preview = Preview;
})(window);
