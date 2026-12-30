/* =============================================================================
   TIMELINE (bottom)
   ruler + AUDIO LANES (clips with waveforms: drag to move, drag the edges to
   trim, the small top handles to fade, right-click for everything else) +
   lanes for scenes, camera, speaker / status and every element that has events
   in the active take. Events are draggable chips; green bands show when an
   element is visible. Takes are managed in the top bar, audio tools below it.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, h = U.h;
  var ROW = 26, AUDIO_ROW = 50, HEAD_ROW = 20, RULER = 24, C = TBE.clips, AE = function () { return TBE.audioEdit; };

  function Timeline(app) {
    this.app = app;
    this.bar = document.getElementById('tlBar');
    this.labels = document.getElementById('tlLabels');
    this.scroll = document.getElementById('tlScroll');
    this.wrap = document.getElementById('tlCanvasWrap');
    this.pps = 60;          // pixels per second
    this.follow = true;
    var self = this;
    this.scroll.addEventListener('scroll', function () { self.labels.scrollTop = self.scroll.scrollTop; self.drawCanvases(); });
    this.scroll.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      var r = self.scroll.getBoundingClientRect(), x = e.clientX - r.left + self.scroll.scrollLeft, t = x / self.pps;
      self.setZoom(self.pps * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
      self.scroll.scrollLeft = t * self.pps - (e.clientX - r.left);
    }, { passive: false });
    new ResizeObserver(function () { self.drawCanvases(); }).observe(this.scroll);
  }
  Timeline.prototype.setZoom = function (pps) {
    this.pps = U.clamp(pps, 8, 600);
    if (this.zoomEl) this.zoomEl.value = Math.log(this.pps);
    this.render();
  };

  /* the whole length in view (1.0) */
  Timeline.prototype.fit = function () {
    var w = this.scroll ? this.scroll.clientWidth - 24 : 0, len = this.app.transport.length();
    if (w > 50 && len > 0) { this.setZoom(w / len); this.scroll.scrollLeft = 0; }
  };

  /* ---------- toolbar ---------- */
  Timeline.prototype.renderBar = function () {
    var app = this.app, p = app.store.project, self = this, take = S.activeTake(p);
    U.clear(this.bar);
    var sel = h('select', { title: 'Active take: the events that play back' }, p.takes.map(function (t) { return h('option', { value: t.id, selected: t.id === p.activeTakeId }, t.name + '  (' + t.events.length + ')'); }));
    sel.addEventListener('change', function () { app.setActiveTake(sel.value); });
    var snap = h('input', { type: 'checkbox', checked: p.settings.snap });
    snap.addEventListener('change', function () { app.store.commit('Snap to frames', function (pp) { pp.settings.snap = snap.checked; }); });
    var follow = h('input', { type: 'checkbox', checked: this.follow });
    follow.addEventListener('change', function () { self.follow = follow.checked; });
    this.zoomEl = h('input.zoom', { type: 'range', min: Math.log(8), max: Math.log(600), step: 0.01, value: Math.log(this.pps), title: 'Zoom (Ctrl + mouse wheel over the timeline)' });
    this.zoomEl.addEventListener('input', function () { self.setZoom(Math.exp(parseFloat(self.zoomEl.value))); });
    var nSel = app.sel.kind === 'event' ? app.sel.ids.length : 0;
    U.append(this.bar, [
      h('span.lbl', 'Take'), sel,
      h('button.btn.small', { title: 'New empty take (keeps the old one)', on: { click: function () { app.newTake(); } } }, '+ New'),
      h('button.btn.small', { title: 'Copy this take to try a variation', on: { click: function () { app.duplicateTake(); } } }, 'Duplicate'),
      h('button.btn.small', { on: { click: function () { TBE.dialogs.prompt('Rename take', take.name).then(function (v) { if (v) app.store.commit('Rename take', function (pp) { S.activeTake(pp).name = v; }); }); } } }, 'Rename'),
      h('button.btn.small.ghost', { title: 'Delete this take', on: { click: function () { app.deleteTake(); } } }, '✕'),
      h('span.lbl', { style: { marginLeft: '10px' } }, 'Zoom'), this.zoomEl,
      h('button.btn.small.ghost', { title: 'Fit the whole timeline into view', on: { click: function () { self.fit(); } } }, 'Fit'),
      h('label.btn.small.ghost', { title: 'Recorded and dragged events land exactly on frames of the timeline grid (' + p.settings.fps + ' fps, Project settings)' }, [snap, ' Snap']),
      h('label.btn.small.ghost', { title: 'Scroll with the playhead while playing' }, [follow, ' Follow']),
      (function () {   // loop a range: Shift+drag on the ruler sets it; playback (and Replay) repeats it
        var tr = app.transport, cb = h('input', { type: 'checkbox', checked: tr.loop.on });
        cb.addEventListener('change', function () {
          if (cb.checked && !(tr.loop.b > tr.loop.a)) { var a = tr.now(); tr.loop.a = U.snap(a, p.settings.fps); tr.loop.b = Math.min(tr.length(), tr.loop.a + 4); }
          tr.loop.on = cb.checked && tr.loop.b > tr.loop.a; cb.blur(); self.drawCanvases();
          app.toast(tr.loop.on ? 'Loop ' + U.fmtTC(tr.loop.a, p.settings.fps) + ' - ' + U.fmtTC(tr.loop.b, p.settings.fps) + '. Shift+drag on the ruler to set another range.' : 'Loop off.');
        });
        return h('label.btn.small.ghost', { title: 'Repeat a range while playing (preview a camera move or a cue again and again). Shift+drag on the time ruler sets the range.' }, [cb, ' Loop']);
      })(),
      (function () { var cb = h('input', { type: 'checkbox', checked: app.audioScrub !== false }); cb.addEventListener('change', function () { app.audioScrub = cb.checked; TBE.Storage.setMeta('audioScrub', cb.checked); cb.blur(); }); return h('label.btn.small.ghost', { title: 'Hear the edited audio while dragging the playhead' }, [cb, ' Scrub audio']); })(),
      h('span.spacer'),
      nSel ? h('span.lbl', nSel + ' selected') : h('span.lbl', take.events.length + ' events'),
      nSel > 1 ? h('button.btn.small', { title: 'Group the selected events (Ctrl+G) - Ctrl+Shift+G ungroups', on: { click: function () { app.groupEvents(true); } } }, 'Group') : null,
      nSel ? h('button.btn.small', { on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate') : null,
      nSel ? h('button.btn.small.warn', { on: { click: function () { app.deleteSelection(); } } }, 'Delete') : null,
      h('button.btn.small.ghost', { title: 'Collapse / expand the timeline', on: { click: function () { document.getElementById('app').classList.toggle('tl-small'); setTimeout(function () { self.render(); }, 30); } } }, '↕')
    ]);
  };

  /* ---------- rows ---------- */
  Timeline.prototype.buildRows = function () {
    var app = this.app, p = app.store.project, take = S.activeTake(p), rows = [];
    if (p.audio.tracks.length) {
      rows.push({ type: 'head', label: 'Audio' });
      p.audio.tracks.forEach(function (t) { rows.push({ type: 'audio', track: t, label: t.name }); });
    }
    rows.push({ type: 'head', label: 'Scenes' });
    S.scenes(p).forEach(function (sc) { rows.push({ type: 'target', id: sc.id, label: '▦ ' + sc.name }); });
    rows.push({ type: 'head', label: 'Camera & speakers' });
    rows.push({ type: 'camera', label: '🎥 Camera · keyframes ◆ · shake' });
    rows.push({ type: 'focus', label: '◎ Focus' });
    rows.push({ type: 'effects', label: '✸ Effects (whole picture) · transitions' });
    rows.push({ type: 'speaker', label: '☎ Speaker' + (p.audio.speakerMode === 'clips' ? ' (follows clips)' : '') + ' / status' });
    var used = {};
    take.events.forEach(function (e) { if ((e.a === 'show' || e.a === 'hide' || e.a === 'video' || e.a === 'xform' || e.a === 'fx') && e.target) used[e.target] = true; });
    if (app.sel.kind === 'element') app.sel.ids.forEach(function (id) { used[id] = true; });
    var els = p.elements.filter(function (el) { return el.type !== 'scene' && used[el.id]; });
    if (els.length) rows.push({ type: 'head', label: 'Elements' });
    els.forEach(function (el) { rows.push({ type: 'target', id: el.id, label: S.TYPES[el.type].icon + ' ' + el.name }); });
    return rows;
  };
  Timeline.prototype.rowOf = function (ev) {
    if (ev.a === 'camera' || ev.a === 'shake') return 'camera';
    if (ev.a === 'focus' || ev.a === 'unfocus') return 'focus';
    if (ev.a === 'speaker' || ev.a === 'status') return 'speaker';
    if (ev.a === 'fx' && !ev.target) return 'effects';
    return 'id:' + ev.target;
  };

  Timeline.prototype.render = function () {
    var app = this.app, p = app.store.project;
    if (!p) return;
    this.renderBar();
    this.renderAudioBar();
    var self = this, take = S.activeTake(p), fps = p.settings.fps, pps = this.pps;
    var len = app.transport.length();
    var width = Math.ceil(len * pps) + 240;
    this.width = width;
    var rows = this.buildRows();
    this.rows = rows;
    // labels
    U.clear(this.labels);
    this.labels.appendChild(h('div.tl-lab.ruler', 'MIN:SEC:FRAME'));
    rows.forEach(function (r) {
      if (r.type === 'audio') { self.labels.appendChild(self.trackLabel(r.track, p)); return; }
      var cls = 'div.tl-lab' + (r.type === 'head' ? '.head' : '') + (r.id && app.sel.kind === 'element' && app.sel.has(r.id) ? '.sel' : '');
      var lab = h(cls, { title: r.label }, r.label);
      if (r.id) lab.addEventListener('click', function () { app.sel.set('element', [r.id]); });
      self.labels.appendChild(lab);
    });
    // content
    U.clear(this.wrap);
    this.wrap.style.width = width + 'px';
    this.rulerCanvas = h('canvas.tl-ruler');
    this.wrap.appendChild(h('div', { style: { position: 'sticky', top: '0', zIndex: 3, height: RULER + 'px', width: width + 'px' } }, [this.rulerCanvas]));
    this.rulerCanvas.style.position = 'sticky'; this.rulerCanvas.style.left = '0';
    this.loopEl = h('div#tlLoop');
    this.audioRows = [];
    var byRow = {};
    this.batchCount = {};
    take.events.forEach(function (ev) { var k = self.rowOf(ev); (byRow[k] = byRow[k] || []).push(ev); if (ev.batch) self.batchCount[ev.batch] = (self.batchCount[ev.batch] || 0) + 1; });
    var prep = new TBE.Evaluator().prepare(p, take.events, null);
    var contentH = RULER;
    rows.forEach(function (r) {
      var rowEl;
      if (r.type === 'head') rowEl = h('div.tl-row.head');
      else if (r.type === 'audio') {
        var c = h('canvas', { style: { position: 'sticky', left: '0', display: 'block', pointerEvents: 'none' } });
        rowEl = h('div.tl-row.audio' + (r.track.kind === 'music' ? '.music' : ''), { 'data-track': r.track.id }, [c]);
        p.audio.clips.forEach(function (cl) { if (cl.trackId === r.track.id) rowEl.appendChild(self.clipEl(cl, p)); });
        self.audioRows.push({ canvas: c, track: r.track, row: rowEl });
        rowEl.addEventListener('pointerdown', function (e) { if (e.target === rowEl && e.button === 0) { if (app.sel.kind === 'clip' && !e.shiftKey) app.sel.clear(); self.emptyClick(e); } });
        rowEl.addEventListener('contextmenu', function (e) { if (e.target === rowEl) { e.preventDefault(); self.laneMenu(e, r.track); } });
      } else {
        rowEl = h('div.tl-row');
        var key = r.type === 'target' ? 'id:' + r.id : r.type;
        if (r.type === 'target') {   // visible bands (includes automatic cascade reveals)
          var segs = prep.vis[r.id] || [], el = S.find(p, r.id), on = el && prep.base[r.id] > 0 ? 0 : null;
          segs.forEach(function (s) {
            if (s.kind === 'in' && on === null) on = s.t;
            else if (s.kind === 'out' && on !== null) { rowEl.appendChild(h('div.tl-span', { style: { left: on * pps + 'px', width: Math.max(2, (s.t - on) * pps) + 'px' } })); on = null; }
          });
          if (on !== null) rowEl.appendChild(h('div.tl-span', { style: { left: on * pps + 'px', width: Math.max(2, (len - on) * pps) + 'px' } }));
        }
        if (r.type === 'speaker') self.speakerBands(rowEl, p, take, len);
        if (r.type === 'effects') prep.fx.forEach(function (f) {   // scene transitions (from the scenes' settings)
          if (!f.trans) return;
          var sc = S.find(p, f.trans);
          rowEl.appendChild(h('div.tl-span.sctr', { style: { left: Math.max(0, f.t) * pps + 'px', width: Math.max(3, f.dur * pps) + 'px' }, title: 'Transition of "' + (sc ? sc.name : '?') + '": ' + (S.FX_LABEL[f.kind] || f.kind) + ' - set on the scene, or per change on its Show event' }));
        });
        if (r.type === 'target') prep.fx.forEach(function (f) {
          if (f.trans !== r.id) return;
          rowEl.appendChild(h('div.tl-span.sctr', { style: { left: Math.max(0, f.t) * pps + 'px', width: Math.max(3, f.dur * pps) + 'px' }, title: 'Scene transition: ' + (S.FX_LABEL[f.kind] || f.kind) }));
        });
        if (r.type === 'camera') prep.cam.forEach(function (sg) { if (sg.kf && sg.dur > 0) rowEl.appendChild(h('div.tl-span.cam', { style: { left: sg.t * pps + 'px', width: Math.max(2, sg.dur * pps) + 'px' }, title: 'Camera glides to the keyframe' })); });
        (byRow[key] || []).forEach(function (ev) { rowEl.appendChild(self.chip(ev, p)); });
        // transient (rehearsal / live) events, shown dashed
        (app.transient || []).forEach(function (ev) { if (app.mode !== 'live' && self.rowOf(ev) === key) rowEl.appendChild(h('div.tl-ghost', { style: { left: ev.t * pps + 'px', width: '12px' }, title: 'Rehearsal (not recorded)' })); });
        rowEl.addEventListener('pointerdown', function (e) { if (e.button === 0 && (e.target === rowEl || e.target.classList.contains('tl-span'))) { if (e.shiftKey) self.boxSelect(e); else self.emptyClick(e); } });
        rowEl.addEventListener('contextmenu', function (e) { if (e.target === rowEl || e.target.classList.contains('tl-span')) { e.preventDefault(); self.rowMenu(e, r); } });
      }
      self.wrap.appendChild(rowEl);
      contentH += r.type === 'head' ? HEAD_ROW : r.type === 'audio' ? AUDIO_ROW : ROW;
    });
    this.playhead = h('div#tlPlayhead');
    this.wrap.appendChild(this.playhead);
    this.wrap.appendChild(this.loopEl);
    this.wrap.style.height = Math.max(contentH, this.scroll.clientHeight) + 'px';
    this.rulerCanvas.addEventListener('pointerdown', function (e) { if (e.shiftKey && e.button === 0) self.loopDrag(e); else self.scrub(e); });
    this.drawCanvases();
    this.updatePlayhead(true);
  };
  Timeline.prototype.chip = function (ev, p) {
    var app = this.app, self = this, pps = this.pps, el = ev.target ? S.find(p, ev.target) : null, label, w = 12, cls = ev.a;
    if (ev.a === 'show' || ev.a === 'hide') {
      label = (ev.a === 'show' ? '▶ ' : '■ ') + (el ? el.name : '?');
      var d = ev.d != null ? ev.d : el ? (ev.a === 'show' ? el.anim.in.dur : el.anim.out.dur) : 0.3;
      w = Math.max(12, d * pps);
    } else if (ev.a === 'camera') {
      var pr = ev.p.preset ? p.camera.presets.filter(function (c) { return c.id === ev.p.preset; })[0] : null;
      var fr = ev.p.frame ? S.find(p, ev.p.frame) : null;
      label = fr ? '→ ' + fr.name : pr ? pr.name : 'View';
      var cd = ev.d != null ? ev.d : pr ? pr.dur : 1.2;
      w = Math.max(14, cd * pps);
      if (ev.p.kf) { label = '◆'; w = 16; cls += '.kf'; }
    } else if (ev.a === 'shake') {
      label = '〰 SHAKE'; w = Math.max(30, (ev.d != null ? ev.d : 0.8) * pps);
    } else if (ev.a === 'focus' || ev.a === 'unfocus') {
      var fe = ev.target ? S.find(p, ev.target) : null;
      label = ev.a === 'focus' ? '◎ ' + (fe ? fe.name : '?') : '○ CLEAR';
      w = Math.max(ev.a === 'focus' ? 60 : 44, (ev.d != null ? ev.d : (p.focus ? p.focus.dur : 0.6)) * pps);
    } else if (ev.a === 'speaker') {
      var s = p.speakers.filter(function (x) { return x.id === ev.p.speaker; })[0];
      label = s ? (s.callsign || s.name) : '?';
      w = Math.max(14, Math.min(120, label.length * 8 + 12));
    } else if (ev.a === 'video') {
      var vq = ev.p || {};
      label = ({ play: '▶ PLAY', pause: '❚❚ PAUSE', freeze: '❄ FREEZE', seek: '⇥ JUMP', stop: '■ STOP' }[vq.cmd] || '▶') + (vq.src != null ? ' @' + U.fmtTC(+vq.src, 30) : '');
      w = Math.max(14, Math.min(150, label.length * 7 + 10));
    } else if (ev.a === 'xform') {
      var xq = ev.p || {};
      label = xq.home ? '⤡ RETURN' : xq.expand ? '⤢ EXPAND' : '↗ MOVE';
      w = Math.max(30, (ev.d != null ? ev.d : (el && el.expand ? el.expand.dur : 0.6)) * pps);
    } else if (ev.a === 'fx') {
      label = '✸ ' + (S.FX_LABEL[(ev.p || {}).kind] || 'effect');
      w = Math.max(30, (ev.d != null ? ev.d : 1) * pps);
    } else if (ev.a === 'status') {
      var st = (p.statuses || []).filter(function (x) { return x.id === ev.p.status; })[0], sp2 = ev.p.speaker ? p.speakers.filter(function (x) { return x.id === ev.p.speaker; })[0] : null;
      label = '◆ ' + (st ? st.label : ev.p.status) + (sp2 ? ' · ' + (sp2.callsign || sp2.name) : '');
      w = Math.max(14, Math.min(170, label.length * 7 + 12));
    }
    var grouped = ev.batch && (this.batchCount || {})[ev.batch] > 1;
    var c = h('div.tl-ev.' + cls + (ev.src === 'director' ? '.dirsrc' : '') + (app.sel.kind === 'event' && app.sel.has(ev.id) ? '.sel' : '') + (ev.off ? '.off' : '') + (grouped ? '.grp' : ''), {
      style: { left: (ev.t * pps - (ev.p && ev.p.kf && ev.a === 'camera' ? 8 : 0)) + 'px', width: w + 'px' },
      title: TBE.actions.describe(p, ev) + '\n' + U.fmtTC(ev.t, p.settings.fps) + (ev.src === 'director' ? '  (recorded)' : '') + '\nDrag to move. Shift-click to add to selection. Double-click to jump there.'
    }, label);
    if (ev.a === 'speaker') { var sp = p.speakers.filter(function (x) { return x.id === ev.p.speaker; })[0]; if (sp) c.style.borderLeft = '4px solid ' + sp.color; }
    if (ev.a === 'status') { var st2 = (p.statuses || []).filter(function (x) { return x.id === ev.p.status; })[0]; if (st2) c.style.borderLeft = '4px solid ' + st2.color; }
    c.dataset.ev = ev.id;
    var hasDur = ev.a === 'show' || ev.a === 'hide' || ev.a === 'shake' || ev.a === 'focus' || ev.a === 'unfocus' || ev.a === 'xform' || ev.a === 'fx' || (ev.a === 'camera' && !ev.p.kf);
    if (hasDur && w >= 18) c.appendChild(h('i.ev-dur', { title: 'Drag to change the length' }));
    c.addEventListener('pointerdown', function (e) { if (e.target.classList.contains('ev-dur')) self.durDrag(e, ev, w); else self.dragStart(e, ev); });
    c.addEventListener('dblclick', function () { app.transport.seek(ev.t); });
    return c;
  };

  /* ---------- interaction ---------- */
  Timeline.prototype.timeAt = function (clientX) {
    var r = this.scroll.getBoundingClientRect();
    return Math.max(0, (clientX - r.left + this.scroll.scrollLeft) / this.pps);
  };
  Timeline.prototype.emptyClick = function (e) {
    if (this.app.mode === 'live') return;
    if (!e.shiftKey && this.app.sel.kind === 'event') this.app.sel.clear();
    this.scrub(e);
  };
  Timeline.prototype.scrub = function (e) {
    var app = this.app, self = this, wasPlaying = app.transport.playing;
    if (app.mode === 'live') return;
    e.preventDefault();
    if (wasPlaying) app.transport.pause();
    app.clearTransient(false);
    var go = function (ev) { var t = self.timeAt(ev.clientX); app.transport.seek(t); app.transport.scrubAudio(app.transport.pos); };
    go(e);
    var move = function (ev) { go(ev); }, up = function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (wasPlaying) app.transport.play(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  Timeline.prototype.dragStart = function (e, ev) {
    var app = this.app, self = this, p = app.store.project, fps = p.settings.fps;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey || e.ctrlKey) { app.sel.toggle('event', ev.id); return; }
    if (!(app.sel.kind === 'event' && app.sel.has(ev.id))) {
      var grp = ev.batch && !e.altKey ? S.activeTake(p).events.filter(function (x) { return x.batch === ev.batch; }).map(function (x) { return x.id; }) : [ev.id];
      app.sel.set('event', grp.length ? grp : [ev.id]);
    }
    var ids = app.sel.ids.slice(), x0 = e.clientX, orig = {}, moved = false, key = 'tldrag:' + U.uid('d');
    S.activeTake(p).events.forEach(function (x) { if (ids.indexOf(x.id) >= 0) orig[x.id] = x.t; });
    var move = function (m) {
      var dt = (m.clientX - x0) / self.pps;
      if (!moved && Math.abs(m.clientX - x0) < 3) return;
      moved = true;
      app.store.commit('Move ' + ids.length + ' event(s)', function (pp) {
        S.activeTake(pp).events.forEach(function (x) {
          if (orig[x.id] == null) return;
          var t = Math.max(0, orig[x.id] + dt);
          x.t = pp.settings.snap ? U.snap(t, fps) : t;
        });
      }, { coalesce: key, source: 'timeline', live: true });
      self.liveChips(ids);
    };
    var up = function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (moved) app.invalidate('timeline', 'panels'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  /* while dragging: move / resize only the dragged chips (the full timeline is rebuilt once at the end) */
  Timeline.prototype.liveChips = function (ids) {
    var p = this.app.store.project, pps = this.pps, self = this;
    S.activeTake(p).events.forEach(function (ev) {
      if (ids.indexOf(ev.id) < 0) return;
      var c = self.wrap.querySelector('.tl-ev[data-ev="' + ev.id + '"]');
      if (!c) return;
      c.style.left = (ev.t * pps - (ev.p && ev.p.kf && ev.a === 'camera' ? 8 : 0)) + 'px';
      if (ev.d != null && c.querySelector('.ev-dur')) c.style.width = Math.max(12, ev.d * pps) + 'px';
    });
  };
  Timeline.prototype.liveClips = function (ids) {
    var app = this.app, p = app.store.project, self = this;
    ids.forEach(function (id) {
      var c = C.byId(p, id), old = self.wrap.querySelector('.tl-clip[data-clip="' + id + '"]');
      if (!c) return;
      var row = self.wrap.querySelector('.tl-row.audio[data-track="' + c.trackId + '"]');
      if (old) old.remove();
      if (row) row.appendChild(self.clipEl(c, p));
    });
    this.drawCanvases();
  };

  /* Shift + drag on the ruler: set the loop range (switches Loop on) */
  Timeline.prototype.loopDrag = function (e) {
    var app = this.app, self = this, tr = app.transport, fps = app.store.project.settings.fps;
    if (app.mode === 'live') return;
    e.preventDefault();
    var t0 = U.snap(this.timeAt(e.clientX), fps);
    var move = function (m) { var t1 = U.snap(self.timeAt(m.clientX), fps); tr.loop.a = Math.min(t0, t1); tr.loop.b = Math.min(tr.length(), Math.max(t0, t1)); tr.loop.on = tr.loop.b - tr.loop.a >= 0.1; self.drawCanvases(); };
    var up = function () {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      if (tr.loop.on) app.toast('Loop ' + U.fmtTC(tr.loop.a, fps) + ' - ' + U.fmtTC(tr.loop.b, fps) + ' (untick Loop to stop).');
      self.renderBar();
    };
    move(e);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  /* drag the right end of an event chip: its length (animation / move / shake / focus fade) */
  Timeline.prototype.durDrag = function (e, ev, w0) {
    var app = this.app, self = this, p = app.store.project, key = 'evdur:' + U.uid('d'), x0 = e.clientX;
    e.preventDefault(); e.stopPropagation();
    app.sel.set('event', [ev.id]);
    var d0 = w0 / this.pps;
    var move = function (m) {
      var d = Math.max(0, d0 + (m.clientX - x0) / self.pps);
      if (p.settings.snap) d = U.snap(d, p.settings.fps);
      app.store.commit('Event length', function (pp) { S.activeTake(pp).events.forEach(function (x) { if (x.id === ev.id) x.d = U.round(d, 3); }); }, { coalesce: key, source: 'timeline', live: true });
      self.liveChips([ev.id]);
      var info = document.getElementById('statusInfo'); if (info) info.textContent = 'Length ' + U.round(d, 2) + ' s';
    };
    var up = function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); var info = document.getElementById('statusInfo'); if (info) info.textContent = ''; app.invalidate('timeline'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  /* Shift + drag on an empty part of the event lanes: box-select events */
  Timeline.prototype.boxSelect = function (e) {
    var app = this.app, self = this, wrap = this.wrap, r0 = wrap.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    e.preventDefault();
    var box = h('div.tl-box'); wrap.appendChild(box);
    var rect = function (m) { var x = Math.min(x0, m.clientX), y = Math.min(y0, m.clientY); return { x: x, y: y, w: Math.abs(m.clientX - x0), h: Math.abs(m.clientY - y0) }; };
    var move = function (m) { var q = rect(m); r0 = wrap.getBoundingClientRect(); box.style.left = (q.x - r0.left) + 'px'; box.style.top = (q.y - r0.top) + 'px'; box.style.width = q.w + 'px'; box.style.height = q.h + 'px'; };
    var up = function (m) {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      var q = rect(m), ids = app.sel.kind === 'event' ? app.sel.ids.slice() : [];
      wrap.querySelectorAll('.tl-ev[data-ev]').forEach(function (n) { var b = n.getBoundingClientRect(); if (b.right >= q.x && b.left <= q.x + q.w && b.bottom >= q.y && b.top <= q.y + q.h && ids.indexOf(n.dataset.ev) < 0) ids.push(n.dataset.ev); });
      box.remove();
      if (ids.length) app.sel.set('event', ids);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  /* right-click on an event lane: add an event of that lane at the clicked time */
  Timeline.prototype.rowMenu = function (e, r) {
    var app = this.app, p = app.store.project, T = this.timeAt(e.clientX), fps = p.settings.fps;
    if (p.settings.snap) T = U.snap(T, fps);
    var put = function (label, a, target, prm, d) { return function () {
      var ev = S.newEvent(T, a, target, prm || {}, d, null, 'manual');
      app.store.commit(label + ' at ' + U.fmtTC(T, fps), function (pp) { S.activeTake(pp).events.push(ev); });
      app.sel.set('event', [ev.id]);
    }; };
    var items = [];
    if (r.type === 'target') {
      var te = S.find(p, r.id);
      items.push({ icon: '▶', label: 'Show here', run: put('Show', 'show', r.id) }, { icon: '■', label: 'Hide here', run: put('Hide', 'hide', r.id) });
      if (te && te.type !== 'scene' && te.type !== 'group') items.push({ icon: '◎', label: 'Focus on it here', run: put('Focus', 'focus', r.id) },
        { icon: '⤢', label: 'Expand here', run: put('Expand', 'xform', r.id, { expand: true }, te.expand ? te.expand.dur : 0.6) },
        { icon: '⤡', label: 'Return here', run: put('Return', 'xform', r.id, { home: true }, te.expand ? te.expand.dur : 0.6) });
      if (te && TBE.actions.isVideo(p, te)) items.push({ icon: '▶', label: 'Play footage here', run: put('Play footage', 'video', r.id, { cmd: 'play' }) },
        { icon: '❚❚', label: 'Pause footage here', run: put('Pause footage', 'video', r.id, { cmd: 'pause' }) },
        { icon: '❄', label: 'Freeze frame here', run: put('Freeze frame', 'video', r.id, { cmd: 'freeze' }) },
        { icon: '⇥', label: 'Jump in the footage here (set the source time)', run: put('Footage jump', 'video', r.id, { cmd: 'play', src: 0 }) });
      items.push({ icon: '✸', label: 'Glitch here (on ' + (te && te.type === 'scene' ? 'all its elements' : te && te.type === 'group' ? 'all members' : 'this element') + ')', run: put('Effect', 'fx', r.id, { kind: 'glitch', amount: 0.8 }, 0.8) },
        { icon: '✸', label: 'VHS interference here', run: put('Effect', 'fx', r.id, { kind: 'vhs', amount: 0.8 }, 2) },
        { icon: '✸', label: 'Evidence highlight here', run: put('Effect', 'fx', r.id, { kind: 'highlight', amount: 0.9 }, 2) });
    }
    if (r.type === 'effects') {
      [['dip', 'Fade to black (dip)', 0.8], ['signal', 'Brief signal loss', 0.5], ['interference', 'Digital interference', 0.6], ['analog', 'Analog distortion', 1], ['scan', 'Tactical scan', 1.2], ['warn', 'Warning flash', 1.5], ['zoom', 'Map zoom punch', 0.8], ['whip', 'Camera whip move', 0.6], ['shake', 'Camera shake', 0.8], ['vhs', 'VHS interference', 2], ['glitch', 'Digital glitch', 0.6], ['desat', 'Desaturate', 2], ['dim', 'Dim', 2]].forEach(function (k) {
        items.push({ icon: '✸', label: k[1] + ' here', run: put('Effect', 'fx', null, { kind: k[0], amount: 0.8, shape: k[0] === 'dip' || k[0] === 'whip' ? 'peak' : k[0] === 'zoom' ? 'decay' : 'hold' }, k[2]) });
      });
    }
    if (r.type === 'camera') {
      items.push({ icon: '◆', label: 'Camera keyframe here (view shown in the preview)', run: put('Camera keyframe', 'camera', null, { pose: app.preview.currentCamera(), kf: true }) });
      p.camera.presets.slice(0, 8).forEach(function (c) { items.push({ icon: '🎥', label: 'Move to preset: ' + c.name, run: put('Camera', 'camera', null, { preset: c.id }) }); });
      items.push({ icon: '〰', label: 'Camera shake here', run: put('Shake', 'shake', null, { amount: 14, freq: 9 }, 0.8) });
    }
    if (r.type === 'focus') {
      var sel = app.sel.kind === 'element' ? app.sel.first() : null;
      if (sel) items.push({ icon: '◎', label: 'Focus on the selected element here', run: put('Focus', 'focus', sel) });
      items.push({ icon: '○', label: 'Clear the focus here', run: put('Clear focus', 'unfocus', null) });
    }
    if (r.type === 'speaker') {
      p.speakers.forEach(function (sp) { items.push({ icon: '☎', label: 'Speaker: ' + sp.name, run: put('Speaker', 'speaker', null, { speaker: sp.id }) }); });
      (p.statuses || []).forEach(function (st) { items.push({ icon: '◆', label: 'Status (every speaker): ' + st.label, run: put('Status', 'status', null, { status: st.id }) }); });
    }
    if (!items.length) return;
    TBE.dialogs.menu({ clientX: e.clientX, clientY: e.clientY }, items);
  };

  /* ---------- canvases: ruler + waveforms (only the visible part is drawn) ---------- */
  Timeline.prototype.drawCanvases = function () {
    if (!this.rulerCanvas) return;
    var app = this.app, p = app.store.project, fps = p.settings.fps, pps = this.pps;
    var vw = Math.max(50, this.scroll.clientWidth), x0 = this.scroll.scrollLeft, dpr = window.devicePixelRatio || 1;
    var c = this.rulerCanvas;
    c.width = Math.round(vw * dpr); c.height = Math.round(RULER * dpr); c.style.width = vw + 'px'; c.style.height = RULER + 'px';
    var g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = '#171613'; g.fillRect(0, 0, vw, RULER);
    var steps = [1 / fps, 5 / fps, 0.5, 1, 2, 5, 10, 30, 60], minor = steps[steps.length - 1];
    for (var i = 0; i < steps.length; i++) if (steps[i] * pps >= 9) { minor = steps[i]; break; }
    var major = minor < 1 ? 1 : minor * 5;
    if (major * pps < 60) major = minor * 10;
    var t0 = x0 / pps, t1 = (x0 + vw) / pps;
    g.strokeStyle = '#4a453c'; g.fillStyle = '#a59d8e'; g.font = '11px "IBM Plex Mono", monospace'; g.lineWidth = 1;
    for (var t = Math.floor(t0 / minor) * minor; t <= t1; t += minor) {
      var x = Math.round(t * pps - x0) + 0.5, isMajor = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      g.beginPath(); g.moveTo(x, isMajor ? 8 : 16); g.lineTo(x, RULER); g.stroke();
      if (isMajor) g.fillText(U.fmtTC(t, fps).replace(/:00$/, ''), x + 3, 11);
    }
    // loop range
    var tr = app.transport;
    if (tr.loop.on && tr.loop.b > tr.loop.a) { this.loopEl.style.display = 'block'; this.loopEl.style.left = tr.loop.a * pps + 'px'; this.loopEl.style.width = (tr.loop.b - tr.loop.a) * pps + 'px'; }
    else if (this.loopEl) this.loopEl.style.display = 'none';
    // audio lanes: every clip's waveform, drawn from the source part it plays
    var len = tr.length(), H = AUDIO_ROW - 1, self = this;
    this.audioRows.forEach(function (ar) {
      var cv = ar.canvas;
      cv.width = Math.round(vw * dpr); cv.height = Math.round(H * dpr); cv.style.width = vw + 'px'; cv.style.height = H + 'px';
      var gg = cv.getContext('2d'); gg.scale(dpr, dpr);
      gg.fillStyle = ar.track.kind === 'music' ? '#121410' : '#12110f'; gg.fillRect(0, 0, vw, H);
      var clips = p.audio.clips.filter(function (c) { return c.trackId === ar.track.id; });
      clips.forEach(function (c) { self.drawClip(gg, p, c, ar.track, x0, vw, H, pps, clips); });
      if (len * pps - x0 < vw) { gg.fillStyle = 'rgba(0,0,0,0.4)'; gg.fillRect(len * pps - x0, 0, vw, H); }
    });
  };
  Timeline.prototype.drawClip = function (gg, p, c, track, x0, vw, H, pps, siblings) {
    var app = this.app, s = c.start, e = C.end(p, c), cx0 = s * pps - x0, cx1 = e * pps - x0;
    if (cx1 < 0 || cx0 > vw) return;
    var muted = c.muted || track.muted || (track.kind === 'music' && !p.audio.music.enabled);
    var spk = c.speakerId ? p.speakers.filter(function (x) { return x.id === c.speakerId; })[0] : null;
    var col = muted ? '#5a554d' : spk ? spk.color : track.kind === 'music' ? '#b8a7d9' : '#9fb4bd';
    var a = Math.max(0, Math.floor(cx0)), b = Math.min(vw, Math.ceil(cx1));
    gg.fillStyle = muted ? 'rgba(90,85,77,0.16)' : U.rgba(col, 0.13); gg.fillRect(a, 0, b - a, H);
    var an = TBE.audio.peekAnalysis(c.mediaId), top = 15, wh = H - top - 2, mid = top + wh / 2;
    if (!an) {
      gg.fillStyle = '#776f63'; gg.font = '11px "IBM Plex Mono", monospace'; gg.fillText('analysing…', a + 6, mid + 4);
      TBE.audio.getAnalysis(c.mediaId).then(function (x) { if (x && app.timeline) app.timeline.drawCanvases(); });
      return;
    }
    var env = C.envelope(p, c), gmax = Math.max(1, (c.gain || 1) * track.gain);
    if (an._view == null) { var pk = 1; for (var z = 0; z < an.peaks.length; z++) pk = Math.max(pk, Math.abs(an.peaks[z])); an._view = U.clamp(0.92 * 127 / pk, 1, 6); }
    var view = an._view;          // display only: quiet recordings are drawn larger (the sound is not changed)
    gg.fillStyle = col;
    for (var px = a; px < b; px++) {
      var ta = (x0 + px) / pps, tb = (x0 + px + 1) / pps;
      var sa = C.srcAt(p, c, Math.max(s, ta)), sb = C.srcAt(p, c, Math.min(e - 1e-6, tb));
      if (sa == null || sb == null) continue;
      if (sb < sa) sb = sa + (tb - ta);            // a loop seam inside this pixel
      var i0 = Math.max(0, Math.floor(sa * an.peakRate)), i1 = Math.min(an.peaks.length / 2 - 1, Math.max(i0, Math.ceil(sb * an.peakRate) - 1));
      var mn = 0, mx = 0;
      for (var k = i0; k <= i1; k++) { var lo = an.peaks[k * 2], hi = an.peaks[k * 2 + 1]; if (lo < mn) mn = lo; if (hi > mx) mx = hi; }
      var g = Math.min(1.6, env((ta + tb) / 2) / gmax) * view;
      var y0 = Math.max(top, mid - mx / 127 * (wh / 2) * g), y1 = Math.min(top + wh, mid - mn / 127 * (wh / 2) * g);
      gg.fillRect(px, y0, 1, Math.max(1, y1 - y0));
    }
    // volume / fade line
    if ((c.fadeIn || 0) > 0 || (c.fadeOut || 0) > 0 || p.audio.crossfade > 0) {
      gg.strokeStyle = 'rgba(255,255,255,0.55)'; gg.lineWidth = 1; gg.beginPath();
      for (var q = a; q <= b; q += 3) { var tq = (x0 + q) / pps, yv = top + 1 + (1 - Math.min(1, env(tq) / gmax)) * (wh - 2); if (q === a) gg.moveTo(q, yv); else gg.lineTo(q, yv); }
      gg.stroke();
    }
    // loop seams (music)
    if (c.loop) {
      var per = C.period(p, c), ph = c.phase || 0;
      gg.fillStyle = 'rgba(255,255,255,0.35)';
      for (var lt = s + per - ph; lt < e; lt += per) { var lx = lt * pps - x0; if (lx >= 0 && lx <= vw) gg.fillRect(Math.round(lx), top, 1, wh); }
    }
    // overlaps with other clips on this track
    siblings.forEach(function (o) {
      if (o === c || o.start <= c.start) return;
      var os = Math.max(s, o.start), oe = Math.min(e, C.end(p, o));
      if (oe - os > 1e-3) { gg.fillStyle = 'rgba(214,58,47,0.28)'; gg.fillRect(os * pps - x0, 0, (oe - os) * pps, H); }
    });
    if (muted) { gg.strokeStyle = 'rgba(0,0,0,0.35)'; gg.lineWidth = 1; for (var hx = a - (a % 8); hx < b; hx += 8) { gg.beginPath(); gg.moveTo(hx, H); gg.lineTo(hx + H, 0); gg.stroke(); } }
  };
  Timeline.prototype.updatePlayhead = function (force) {
    if (!this.playhead) return;
    var app = this.app, t = app.mode === 'live' ? 0 : app.transport.now(), x = t * this.pps;
    if (force || Math.abs(x - (this.lastX || -1)) >= 0.5) { this.playhead.style.left = x + 'px'; this.lastX = x; }
    if (this.follow && app.transport.playing) {
      var sl = this.scroll.scrollLeft, vw = this.scroll.clientWidth;
      if (x < sl || x > sl + vw - 40) this.scroll.scrollLeft = Math.max(0, x - vw * 0.25);
    }
  };

  /* ---------------- audio: track labels, clips, handles, menus ---------------- */
  Timeline.prototype.trackLabel = function (t, p) {
    var app = this.app, ae = AE();
    var commitT = function (label, fn) { app.store.commit(label, function (pp) { var x = pp.audio.tracks.filter(function (z) { return z.id === t.id; })[0]; if (x) fn(x); }, { structural: true }); };
    var n = p.audio.clips.filter(function (c) { return c.trackId === t.id; }).length;
    var bm = h('button.tb' + (t.muted ? '.on' : ''), { title: 'Mute this track', on: { click: function (e) { e.stopPropagation(); commitT(t.muted ? 'Unmute track' : 'Mute track', function (x) { x.muted = !x.muted; }); } } }, 'M');
    var bl = h('button.tb' + (t.locked ? '.on' : ''), { title: 'Lock this track (no moves, trims, splits or deletes)', on: { click: function (e) { e.stopPropagation(); commitT(t.locked ? 'Unlock track' : 'Lock track', function (x) { x.locked = !x.locked; }); } } }, t.locked ? '🔒' : '🔓');
    var off = t.kind === 'music' && !p.audio.music.enabled;
    var lab = h('div.tl-lab.audio' + (t.kind === 'music' ? '.music' : '') + (app.sel.kind === 'track' && app.sel.has(t.id) ? '.sel' : ''), { title: t.name + ' - ' + n + ' clip(s). Click for track settings, double-click to rename.' }, [
      h('span.tk', t.kind === 'music' ? '♪' : 'N'), h('span.nm', t.name + (off ? '  (OFF)' : '')), bm, bl
    ]);
    lab.addEventListener('click', function () { app.sel.set('track', [t.id]); });
    lab.addEventListener('dblclick', function () { TBE.dialogs.prompt('Rename track', t.name).then(function (v) { if (v) commitT('Rename track', function (x) { x.name = v; }); }); });
    lab.addEventListener('contextmenu', function (e) { e.preventDefault(); app.timeline.laneMenu(e, t); });
    return lab;
  };
  Timeline.prototype.clipEl = function (c, p) {
    var app = this.app, self = this, pps = this.pps, track = C.track(p, c), len = C.len(p, c);
    var locked = AE().isLocked(p, c), sel = app.sel.kind === 'clip' && app.sel.has(c.id);
    var muted = c.muted || (track && track.muted);
    var spk = c.speakerId ? p.speakers.filter(function (x) { return x.id === c.speakerId; })[0] : null;
    var fps = p.settings.fps;
    var tip = c.name + '\n' + 'Timeline ' + U.fmtTC(c.start, fps) + ' – ' + U.fmtTC(c.start + len, fps) + '  (' + U.round(len, 2) + ' s)\n' +
      (c.loop ? 'Loops the source ' + U.fmtTC(c['in'], fps) + ' – ' + U.fmtTC(C.outOf(p, c), fps) : 'Source ' + U.fmtTC(c['in'], fps) + ' – ' + U.fmtTC(C.outOf(p, c), fps)) +
      (spk ? '\nSpeaker: ' + spk.name : '') + '\nDrag to move (snaps to clip edges + playhead). Drag the edges to trim, the top corners to fade. Right-click for more.';
    var el = h('div.tl-clip' + (sel ? '.sel' : '') + (muted ? '.muted' : '') + (locked ? '.locked' : '') + (c.loop ? '.loop' : ''), { style: { left: c.start * pps + 'px', width: Math.max(4, len * pps) + 'px' }, title: tip, dataset: { clip: c.id } }, [
      h('div.cl-head', [
        spk ? h('span.cl-spk', { style: { background: spk.color } }, spk.callsign || spk.name) : null,
        h('span.cl-name', c.name), muted ? h('span.cl-flag', 'MUTED') : null, locked ? h('span.cl-flag', 'LOCKED') : null, c.loop ? h('span.cl-flag', 'LOOP') : null
      ]),
      h('div.cl-h.l'), h('div.cl-h.r'),
      h('div.cl-f.l', { style: { left: Math.min(len, c.fadeIn || 0) * pps + 'px' }, title: 'Fade in: ' + U.round(c.fadeIn || 0, 2) + ' s' }),
      h('div.cl-f.r', { style: { right: Math.min(len, c.fadeOut || 0) * pps + 'px' }, title: 'Fade out: ' + U.round(c.fadeOut || 0, 2) + ' s' })
    ]);
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var cl = e.target.classList;
      if (cl.contains('cl-h')) self.clipDrag(e, c, cl.contains('l') ? 'trimL' : 'trimR');
      else if (cl.contains('cl-f')) self.clipDrag(e, c, cl.contains('l') ? 'fadeIn' : 'fadeOut');
      else self.clipDrag(e, c, 'move');
    });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!(app.sel.kind === 'clip' && app.sel.has(c.id))) app.sel.set('clip', [c.id]); self.clipMenu(e, c); });
    el.addEventListener('dblclick', function () { TBE.dialogs.prompt('Rename clip', c.name).then(function (v) { if (v) app.store.commit('Rename clip', function (pp) { var x = C.byId(pp, c.id); if (x) x.name = v; }); }); });
    return el;
  };
  /* snapping: clip edges, playhead and 0 attract within 7 px; otherwise 30 fps frames if Snap is on */
  Timeline.prototype.snapper = function (exclude) {
    var app = this.app, p = app.store.project, pts = [0, app.transport.now()], pps = this.pps;
    p.audio.clips.forEach(function (o) { if (exclude.indexOf(o.id) < 0) pts.push(o.start, C.end(p, o)); });
    return function (t, alt) {          // alt: other edge offset (snap whichever edge is closer)
      var best = null, bd = 7 / pps, off = 0;
      [0].concat(alt != null ? [alt] : []).forEach(function (o) {
        pts.forEach(function (q) { var d = Math.abs(q - (t + o)); if (d < bd) { bd = d; best = q; off = o; } });
      });
      if (best != null) return { t: best - off, snap: best };
      return { t: p.settings.snap ? U.snap(t, p.settings.fps) : t, snap: null };
    };
  };
  Timeline.prototype.clipDrag = function (e, c0, mode) {
    var app = this.app, self = this, p = app.store.project, ae = AE(), fps = p.settings.fps;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey || e.ctrlKey) { app.sel.toggle('clip', c0.id); return; }
    if (!(app.sel.kind === 'clip' && app.sel.has(c0.id))) app.sel.set('clip', [c0.id]);
    var ids = mode === 'move' ? app.sel.ids.slice() : [c0.id];
    var lockedIds = ids.filter(function (id) { var c = C.byId(p, id); return c && ae.isLocked(p, c); });
    var x0 = e.clientX, moved = false, key = 'clipdrag:' + U.uid('d'), orig = {};
    ids.forEach(function (id) { var c = C.byId(p, id); if (c) orig[id] = U.clone(c); });
    var o = orig[c0.id], olen = C.len(p, o), snap = this.snapper(ids), info = document.getElementById('statusInfo');
    var srcTrack = c0.trackId, kind = C.isMusic(p, c0) ? 'music' : 'narration';
    var move = function (m) {
      if (!moved && Math.abs(m.clientX - x0) < 3 && mode !== 'move') return;
      if (!moved && Math.abs(m.clientX - x0) < 3 && Math.abs(m.clientY - e.clientY) < 6) return;
      if (lockedIds.length) { if (!moved) app.toast('Locked clips cannot be changed - unlock them first.'); moved = true; return; }
      moved = true;
      var dt = (m.clientX - x0) / self.pps, txt = '';
      // which audio lane is under the pointer (moving one clip to another track of the same kind)
      var laneId = null;
      if (mode === 'move' && ids.length === 1) {
        var under = document.elementsFromPoint(m.clientX, m.clientY).filter(function (n) { return n.classList && n.classList.contains('tl-row') && n.classList.contains('audio'); })[0];
        if (under) { var tr = p.audio.tracks.filter(function (t) { return t.id === under.dataset.track; })[0]; if (tr && tr.kind === kind && !tr.locked) laneId = tr.id; }
      }
      app.store.commit(mode === 'move' ? 'Move ' + ids.length + ' clip(s)' : mode === 'trimL' || mode === 'trimR' ? 'Trim clip' : 'Clip fade', function (pp) {
        if (mode === 'move') {
          var r = snap(o.start + dt, olen), d = Math.max(-Math.min.apply(null, ids.map(function (id) { return orig[id].start; })), r.t - o.start);
          ids.forEach(function (id) { var c = C.byId(pp, id); if (c) c.start = Math.max(0, orig[id].start + d); });
          if (laneId) { var cc = C.byId(pp, c0.id); if (cc) cc.trackId = laneId; }
          txt = 'Start ' + U.fmtTC(o.start + d, fps) + (r.snap != null ? '  ·  snapped' : '');
        } else {
          var c = C.byId(pp, c0.id);
          Object.assign(c, U.clone(o));
          if (mode === 'trimL') { var rl = snap(o.start + dt); ae.trimLeft(pp, c, rl.t); txt = 'In ' + U.fmtTC(c['in'], fps) + '  ·  starts ' + U.fmtTC(c.start, fps); }
          else if (mode === 'trimR') { var rr = snap(o.start + olen + dt); ae.trimRight(pp, c, rr.t); txt = c.loop ? 'Loop length ' + U.round(C.len(pp, c), 2) + ' s' : 'Out ' + U.fmtTC(C.outOf(pp, c), fps) + '  ·  ends ' + U.fmtTC(C.end(pp, c), fps); }
          else if (mode === 'fadeIn') { c.fadeIn = U.clamp((o.fadeIn || 0) + dt, 0, Math.max(0, olen - (c.fadeOut || 0))); txt = 'Fade in ' + U.round(c.fadeIn, 2) + ' s'; }
          else if (mode === 'fadeOut') { c.fadeOut = U.clamp((o.fadeOut || 0) - dt, 0, Math.max(0, olen - (c.fadeIn || 0))); txt = 'Fade out ' + U.round(c.fadeOut, 2) + ' s'; }
        }
      }, { coalesce: key, source: 'timeline', live: true });
      self.liveClips(ids);
      if (info) info.textContent = txt;
    };
    var up = function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (info) info.textContent = ''; if (moved) app.invalidate('timeline', 'panels'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  Timeline.prototype.clipMenu = function (e, c) {
    var app = this.app, p = app.store.project, ae = AE(), ids = app.sel.ids.slice();
    var anchor = { clientX: e.clientX, clientY: e.clientY };
    var set = function (label, fn) { return function () { ae.setOnSelection(app, label, fn); }; };
    var items = [
      { icon: '✂', label: 'Split at playhead  (S)', run: function () { ae.split(app); } },
      { icon: '✎', label: 'Rename…', run: function () { TBE.dialogs.prompt('Rename clip', c.name).then(function (v) { if (v) app.store.commit('Rename clip', function (pp) { var x = C.byId(pp, c.id); if (x) x.name = v; }); }); } },
      { icon: '○', label: 'Speaker: none (main narration)' + (!c.speakerId ? '  ✓' : ''), run: set('Clip speaker', function (x) { x.speakerId = null; }) }
    ];
    p.speakers.forEach(function (sp) { items.push({ icon: '●', label: 'Speaker: ' + sp.name + (c.speakerId === sp.id ? '  ✓' : ''), run: set('Clip speaker', function (x) { x.speakerId = sp.id; }) }); });
    items.push(
      { icon: c.muted ? '♪' : '∅', label: c.muted ? 'Unmute' : 'Mute', run: set(c.muted ? 'Unmute clip' : 'Mute clip', function (x) { x.muted = !c.muted; }) },
      { icon: c.locked ? '🔓' : '🔒', label: c.locked ? 'Unlock' : 'Lock', run: set(c.locked ? 'Unlock clip' : 'Lock clip', function (x) { x.locked = !c.locked; }) },
      { icon: '⧉', label: 'Duplicate  (Ctrl+D)', run: function () { ae.duplicate(app); } },
      { icon: '⎘', label: 'Copy  (Ctrl+C)', run: function () { ae.copy(app); } },
      { icon: '⎗', label: 'Paste at playhead  (Ctrl+V)', run: function () { if (!ae.paste(app)) app.toast('Nothing copied yet.'); } },
      { icon: '↔', label: 'Restore full length', run: function () { ae.restore(app, ids); } }
    );
    p.audio.tracks.forEach(function (t) { if (t.id !== c.trackId && t.kind === (C.isMusic(p, c) ? 'music' : 'narration')) items.push({ icon: '⇅', label: 'Move to track: ' + t.name, run: function () { ae.moveToTrack(app, ids, t.id); } }); });
    items.push(
      { icon: '⏮', label: 'Go to clip start', run: function () { app.transport.seek(c.start); } },
      { icon: '✕', label: 'Delete - leave the gap  (Del)', run: function () { ae.deleteClips(app, ids); } },
      { icon: '⇤', label: 'Ripple delete - close the gap  (Shift+Del)', run: function () { ae.ripple(app, ids); } }
    );
    TBE.dialogs.menu(anchor, items);
  };
  Timeline.prototype.laneMenu = function (e, t) {
    var app = this.app, ae = AE(), at = this.timeAt(e.clientX);
    TBE.dialogs.menu({ clientX: e.clientX, clientY: e.clientY }, [
      { icon: '⎗', label: 'Paste here', run: function () { if (!ae.paste(app, at)) app.toast('Nothing copied yet.'); } },
      { icon: '+', label: 'Add narration track', run: function () { ae.addTrack(app, 'narration'); } },
      { icon: '✎', label: 'Rename track…', run: function () { TBE.dialogs.prompt('Rename track', t.name).then(function (v) { if (v) app.store.commit('Rename track', function (pp) { var x = pp.audio.tracks.filter(function (z) { return z.id === t.id; })[0]; if (x) x.name = v; }); }); } },
      { icon: '⚙', label: 'Track settings', run: function () { app.sel.set('track', [t.id]); } },
      { icon: '✕', label: 'Delete track', run: function () { ae.deleteTrack(app, t.id); } }
    ]);
  };
  /* coloured band under the speaker lane: who the comms panel shows when */
  Timeline.prototype.speakerBands = function (rowEl, p, take, len) {
    var pps = this.pps, E = new TBE.Evaluator(), prep = E.prepare(p, take.events, null);
    var comms = p.elements.filter(function (x) { return x.type === 'comms'; })[0];
    var list;
    if (prep.clipSpk) list = E._mergedSpeakers(prep, comms ? comms.id : '__none');
    else list = (comms ? prep.spk[comms.id] || [] : []).concat(prep.spkAll).sort(function (a, b) { return a.t - b.t; }).map(function (x) { return { t: x.t, speaker: x.speaker }; });
    list.forEach(function (seg, i) {
      var sp = p.speakers.filter(function (x) { return x.id === seg.speaker; })[0], t1 = i + 1 < list.length ? list[i + 1].t : len;
      if (!sp || t1 <= seg.t) return;
      rowEl.appendChild(h('div.tl-spkband', { style: { left: seg.t * pps + 'px', width: Math.max(2, (t1 - seg.t) * pps) + 'px', background: sp.color }, title: 'Comms shows ' + sp.name }));
    });
  };

  /* ---------------- audio toolbar (below the take bar) ---------------- */
  Timeline.prototype.renderAudioBar = function () {
    var app = this.app, p = app.store.project, ae = AE(), self = this;
    var bar = document.getElementById('tlAudioBar');
    if (!bar) { bar = h('div#tlAudioBar'); this.bar.parentNode.insertBefore(bar, this.bar.nextSibling); }
    U.clear(bar);
    var nSel = app.sel.kind === 'clip' ? app.sel.ids.length : 0;
    var commitA = function (label, fn) { app.store.commit(label, function (pp) { fn(pp.audio); }, { structural: true }); };
    var selBox = function (title, opts, val, onSet) {
      var s2 = h('select', { title: title }, opts.map(function (o) { return h('option', { value: String(o[0]), selected: String(o[0]) === String(val) }, o[1]); }));
      s2.addEventListener('change', function () { onSet(s2.value); s2.blur(); });
      return s2;
    };
    var b = function (label, title, fn, cls) { return h('button.btn.small' + (cls || ''), { title: title, on: { click: function (e) { fn(e); e.currentTarget.blur(); } } }, label); };
    var rippleEv = h('input', { type: 'checkbox', checked: p.audio.rippleEvents !== false });
    rippleEv.addEventListener('change', function () { commitA('Ripple moves actions', function (a) { a.rippleEvents = rippleEv.checked; }); });
    U.append(bar, [
      h('span.lbl', 'Audio'),
      b('✂ Split', 'Split the selected clip(s) at the playhead - or every clip under it when none is selected (S)', function () { ae.split(app); }),
      b('Delete', 'Remove the selected clip(s), leave silence (Del)', function () { if (nSel) ae.deleteClips(app); else app.toast('Select a clip first.'); }),
      b('Ripple delete', 'Remove the selected clip(s) and pull everything after them earlier (Shift+Del)', function () { if (nSel) ae.ripple(app); else app.toast('Select a clip first.'); }, '.warn'),
      b('Duplicate', 'Ctrl+D', function () { if (nSel) ae.duplicate(app); else app.toast('Select a clip first.'); }),
      b('Copy', 'Ctrl+C', function () { if (!ae.copy(app)) app.toast('Select a clip first.'); }),
      b('Paste', 'Paste at the playhead (Ctrl+V)', function () { if (!ae.paste(app)) app.toast('Nothing copied yet.'); }),
      h('span.sep2'),
      h('span.lbl2', 'Ripple'),
      selBox('Which clips move when you ripple-delete narration (music never moves with narration)', [['all', 'all narration tracks'], ['track', 'same track only']], p.audio.rippleScope, function (v) { commitA('Ripple scope', function (a) { a.rippleScope = v; }); }),
      h('label.btn.small.ghost', { title: 'Ripple delete also moves the recorded actions (scene, camera, speaker events) of every take, so the picture stays in sync' }, [rippleEv, ' + actions']),
      h('span.lbl2', 'X-fade'),
      selBox('Automatic crossfade where two different clips touch on one track (a split of one recording is already seamless)', [[0, 'off'], [0.01, '10 ms'], [0.02, '20 ms'], [0.04, '40 ms'], [0.08, '80 ms'], [0.15, '150 ms'], [0.3, '300 ms']], p.audio.crossfade, function (v) { commitA('Crossfade', function (a) { a.crossfade = parseFloat(v) || 0; }); }),
      h('span.lbl2', 'Speaker'),
      selBox('MANUAL: only speaker events (deck 1-4, Q/W) decide. FOLLOW CLIPS: while a clip assigned to a speaker plays, that speaker is shown; between clips the latest change holds.', [['manual', 'manual events'], ['clips', 'follow clips']], p.audio.speakerMode, function (v) { commitA('Speaker display', function (a) { a.speakerMode = v; }); }),
      h('span.spacer'),
      nSel ? h('span.lbl', nSel + ' clip(s)') : null,
      b('+ Track', 'Add a narration track', function () { ae.addTrack(app, 'narration'); }, '.ghost'),
      b('Export WAV ▾', 'Render the edited audio for DaVinci Resolve', function (e) {
        TBE.dialogs.menu(e.currentTarget, [
          { icon: '♪', label: 'Narration only (edited clips)', run: function () { ae.exportAudio(app, 'narration'); } },
          { icon: '♫', label: 'Music only', run: function () { ae.exportAudio(app, 'music'); } },
          { icon: '≡', label: 'Narration + music mix', run: function () { ae.exportAudio(app, 'mix'); } }
        ]);
      }, '.ghost')
    ]);
    bar.style.display = '';
  };
  TBE.Timeline = Timeline;
})(window);
