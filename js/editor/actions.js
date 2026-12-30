/* =============================================================================
   ACTIONS  -  every control-deck button, keyboard shortcut and macro ends up
   in perform(). What happens depends on the mode:

     EDIT      the resulting events are placed on the timeline at the playhead
     DIRECTOR  while RECORDING + playing: stamped with the narration clock and
               saved in the active take.  Not recording: rehearsal only (temporary)
     LIVE      performed immediately on a free-running clock, never saved

   "Toggle" presses are converted into an explicit show or hide at that moment,
   and showing an element also shows its hidden scene / map, so a replay is
   identical no matter how the buttons were pressed.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema;
  var A = TBE.actions = {};

  function presetN(n) {
    return function (app) {
      var pr = app.store.project.camera.presets[n - 1];
      if (!pr) { TBE.log('warn', 'There is no camera preset ' + n + ' (Camera tab).'); return []; }
      return [{ a: 'camera', p: { preset: pr.id }, d: pr.dur, e: pr.ease, label: pr.name }];
    };
  }
  function speakerN(n) {
    return function (app) {
      var s = app.store.project.speakers[n - 1];
      if (!s) { TBE.log('warn', 'There is no speaker ' + n + ' (Speakers tab).'); return []; }
      return [{ a: 'speaker', p: { speaker: s.id }, label: s.name }];
    };
  }
  function firstOfType(app, type) {
    var sel = app.sel.kind === 'element' ? S.find(app.store.project, app.sel.first()) : null;
    if (sel && sel.type === type) return sel;
    return app.store.project.elements.filter(function (e) { return e.type === type && e.enabled; })[0] || null;
  }

  /* evidence actions work on the selected element; without a selection on the newest visible image / video panel */
  function isVideo(p, el) { return el && el.type === 'media' && p.media[el.mediaId] && p.media[el.mediaId].kind === 'video'; }
  A.isVideo = isVideo;
  function evidenceTarget(app, t, needVideo, quiet) {
    var p = app.store.project, sel = app.sel.kind === 'element' ? S.find(p, app.sel.first()) : null;
    if (sel && sel.type !== 'scene' && (!needVideo || isVideo(p, sel))) return sel;
    var st = new TBE.Evaluator().state(p, app.effectiveEvents(), t, null), best = null;
    p.elements.forEach(function (e) { if (e.type === 'media' && e.enabled && st.nodes[e.id] && st.nodes[e.id].eff > 0.01 && (!needVideo || isVideo(p, e))) best = e; });
    if (!best && !quiet) TBE.log('warn', needVideo ? 'Select a video panel first (or show one).' : 'Select the evidence window / element first.');
    return best;
  }
  function boxable(el) { return el && S.POINT_TYPES.indexOf(el.type) < 0 && S.PATH_TYPES.indexOf(el.type) < 0 && el.type !== 'link' && el.type !== 'scene' && el.type !== 'group'; }

  /* ---------- the action list (labels, groups, default keys) ---------- */
  A.DEFS = [
    { id: 'transport.toggle', group: 'Transport', label: 'Play / pause', key: 'Space', kind: 'transport', run: function (app) { app.togglePlay(); } },
    { id: 'transport.start', group: 'Transport', label: 'Go to start', key: 'Home', kind: 'transport', run: function (app) { app.transport.seek(0); } },
    { id: 'transport.stop', group: 'Transport', label: 'Stop (and stop recording)', key: 'End', kind: 'transport', run: function (app) { app.stop(); } },
    { id: 'director.rec', group: 'Director', label: 'Record actions on / off', key: 'F8', kind: 'transport', run: function (app) { app.toggleRecord(); } },
    { id: 'director.replay', group: 'Director', label: 'Replay take from the start', key: 'KeyR', kind: 'transport', run: function (app) { app.replay(); } },
    { id: 'live.clear', group: 'Director', label: 'Clear temporary / live actions (Edit: deselect)', key: 'Escape', kind: 'transport', run: function (app) { if (app.mode === 'edit') app.sel.clear(); app.clearTransient(true); } },
    { id: 'scene.next', group: 'Scenes', label: 'Next scene', key: 'KeyN', kind: 'visual', run: function (app, t) { return A.sceneStep(app, 1, t); } },
    { id: 'scene.prev', group: 'Scenes', label: 'Previous scene', key: 'Shift+KeyN', kind: 'visual', run: function (app, t) { return A.sceneStep(app, -1, t); } },
    { id: 'map.toggle', group: 'Elements', label: 'Show / hide map', key: 'KeyM', kind: 'visual', run: function (app) { var m = firstOfType(app, 'map'); if (!m) { TBE.log('warn', 'No map in this project.'); return []; } return [{ a: 'toggle', target: m.id }]; } },
    { id: 'comms.toggle', group: 'Elements', label: 'Show / hide communications', key: 'KeyK', kind: 'visual', run: function (app) { var m = firstOfType(app, 'comms'); if (!m) { TBE.log('warn', 'No communications panel in this project.'); return []; } return [{ a: 'toggle', target: m.id }]; } },
    { id: 'element.toggle', group: 'Elements', label: 'Reveal / hide selected element(s)', key: 'KeyV', kind: 'visual', run: function (app) {
      if (app.sel.kind !== 'element' || !app.sel.ids.length) { TBE.log('warn', 'Select an element first (Scenes tab or click it in the preview).'); return []; }
      return app.sel.ids.map(function (id) { return { a: 'toggle', target: id }; });
    } },
    { id: 'speaker.prev', group: 'Speakers', label: 'Previous speaker', key: 'KeyQ', kind: 'visual', run: function (app, t) { return A.speakerStep(app, -1, t); } },
    { id: 'speaker.next', group: 'Speakers', label: 'Next speaker', key: 'KeyW', kind: 'visual', run: function (app, t) { return A.speakerStep(app, 1, t); } },
    { id: 'speaker.1', group: 'Speakers', label: 'Speaker 1', key: 'Digit1', kind: 'visual', run: speakerN(1) },
    { id: 'speaker.2', group: 'Speakers', label: 'Speaker 2', key: 'Digit2', kind: 'visual', run: speakerN(2) },
    { id: 'speaker.3', group: 'Speakers', label: 'Speaker 3', key: 'Digit3', kind: 'visual', run: speakerN(3) },
    { id: 'speaker.4', group: 'Speakers', label: 'Speaker 4', key: 'Digit4', kind: 'visual', run: speakerN(4) },
    { id: 'camera.1', group: 'Camera', label: 'Camera preset 1', key: 'Digit5', kind: 'visual', run: presetN(1) },
    { id: 'camera.2', group: 'Camera', label: 'Camera preset 2', key: 'Digit6', kind: 'visual', run: presetN(2) },
    { id: 'camera.3', group: 'Camera', label: 'Camera preset 3', key: 'Digit7', kind: 'visual', run: presetN(3) },
    { id: 'camera.4', group: 'Camera', label: 'Camera preset 4', key: 'Digit8', kind: 'visual', run: presetN(4) },
    { id: 'camera.5', group: 'Camera', label: 'Camera preset 5', key: 'Shift+Digit5', kind: 'visual', run: presetN(5) },
    { id: 'camera.6', group: 'Camera', label: 'Camera preset 6', key: 'Shift+Digit6', kind: 'visual', run: presetN(6) },
    { id: 'camera.7', group: 'Camera', label: 'Camera preset 7', key: 'Shift+Digit7', kind: 'visual', run: presetN(7) },
    { id: 'camera.8', group: 'Camera', label: 'Camera preset 8', key: 'Shift+Digit8', kind: 'visual', run: presetN(8) },
    { id: 'camera.focus', group: 'Camera', label: 'Focus camera on selected element', key: 'KeyF', kind: 'visual', run: function (app) {
      var el = app.sel.kind === 'element' ? S.find(app.store.project, app.sel.first()) : null;
      if (!el || el.type === 'scene') { TBE.log('warn', 'Select an element to focus on first.'); return []; }
      var par = S.find(app.store.project, el.parentId), space = par && par.type === 'map' ? par.space : el.space;
      if (space === 'screen') { TBE.log('warn', '"' + el.name + '" is fixed on screen (HUD) - the camera cannot move to it.'); return []; }
      return [{ a: 'camera', p: { frame: el.id, pad: el.type === 'marker' ? 3 : 1.5 }, d: 1.1, e: 'inOutCubic', label: 'focus ' + el.name }];
    } },
    { id: 'camera.reset', group: 'Camera', label: 'Reset camera (start view)', key: 'KeyX', kind: 'visual', run: function (app) { return [{ a: 'camera', p: { preset: app.store.project.camera.start }, d: 1.2, e: 'inOutCubic', label: 'reset' }]; } },
    { id: 'camera.keyframe', group: 'Camera', label: 'Camera keyframe: the view in the preview, arriving now', key: 'KeyP', kind: 'visual', run: function (app) {
      var pose = app.preview.currentCamera();
      if (app.preview.cameraOverride && app.mode !== 'live') TBE.log('info', 'Keyframe stored from the adjusted view. Untick "Use this camera in the preview" (Camera tab) to see the timeline camera again.');
      return [{ a: 'camera', p: { pose: pose, kf: true }, label: 'camera keyframe' }];
    } },
    { id: 'camera.shake', group: 'Camera', label: 'Camera shake', key: 'KeyH', kind: 'visual', run: function () { return [{ a: 'shake', p: { amount: 14, freq: 9 }, d: 0.8, label: 'shake' }]; } },
    { id: 'focus.on', group: 'Focus', label: 'Focus on the selected element (dim / spotlight / glow ...)', key: 'KeyG', kind: 'visual', run: function (app) {
      var el = app.sel.kind === 'element' ? S.find(app.store.project, app.sel.first()) : null;
      if (!el || el.type === 'scene') { TBE.log('warn', 'Select the element to focus on first.'); return []; }
      return [{ a: 'focus', target: el.id, p: {}, label: 'focus ' + el.name }];
    } },
    { id: 'focus.off', group: 'Focus', label: 'Clear the focus', key: 'Shift+KeyG', kind: 'visual', run: function () { return [{ a: 'unfocus', p: {}, label: 'clear focus' }]; } },
    { id: 'evidence.open', group: 'Evidence', label: 'Open: show the selected element / window', key: 'Shift+KeyO', kind: 'visual', run: function (app, t) {
      var el = evidenceTarget(app, t, false, true) || null;
      if (!el || app.sel.kind !== 'element') { TBE.log('warn', 'Select the evidence window first.'); return []; }
      return app.sel.ids.map(function (id) { return { a: 'show', target: id }; });
    } },
    { id: 'evidence.expand', group: 'Evidence', label: 'Expand the evidence window (its "Expand" setting)', key: 'KeyU', kind: 'visual', run: function (app, t) {
      var el = evidenceTarget(app, t, false);
      if (!el) return [];
      if (!boxable(el) && el.type !== 'marker') { TBE.log('warn', '"' + el.name + '" cannot be expanded (only boxes, panels, maps and markers).'); return []; }
      return [{ a: 'xform', target: el.id, p: { expand: true }, d: el.expand ? el.expand.dur : 0.6, e: el.expand ? el.expand.ease : 'inOutCubic', label: 'expand ' + el.name }];
    } },
    { id: 'evidence.return', group: 'Evidence', label: 'Return the window to its own place / size', key: 'Shift+KeyU', kind: 'visual', run: function (app, t) {
      var el = evidenceTarget(app, t, false);
      if (!el) return [];
      return [{ a: 'xform', target: el.id, p: { home: true }, d: el.expand ? el.expand.dur : 0.6, e: el.expand ? el.expand.ease : 'inOutCubic', label: 'return ' + el.name }];
    } },
    { id: 'evidence.play', group: 'Evidence', label: 'Play / pause the footage', key: 'KeyI', kind: 'visual', run: function (app, t) {
      var el = evidenceTarget(app, t, true);
      return el ? [{ a: 'video', target: el.id, p: { cmd: 'toggle' }, label: 'footage ' + el.name }] : [];
    } },
    { id: 'evidence.freeze', group: 'Evidence', label: 'Freeze frame (pause with a flash)', key: 'Shift+KeyI', kind: 'visual', run: function (app, t) {
      var el = evidenceTarget(app, t, true);
      return el ? [{ a: 'video', target: el.id, p: { cmd: 'freeze' }, label: 'freeze ' + el.name }] : [];
    } },
    { id: 'evidence.close', group: 'Evidence', label: 'Close (dismiss): hide the selected element / window', key: 'KeyD', kind: 'visual', run: function (app, t) {
      var el = evidenceTarget(app, t, false);
      return el ? [{ a: 'hide', target: el.id }] : [];
    } },
    { id: 'fx.glitch', group: 'Effects', label: 'Glitch burst (selected element, else the whole picture)', key: 'KeyJ', kind: 'visual', run: function (app) {
      var el = app.sel.kind === 'element' ? S.find(app.store.project, app.sel.first()) : null;
      return [{ a: 'fx', target: el && el.type !== 'scene' ? el.id : null, p: { kind: 'glitch', amount: 0.8 }, d: 0.6, label: 'glitch' }];
    } },
    { id: 'fx.signal', group: 'Effects', label: 'Brief signal loss (whole picture)', key: 'Shift+KeyJ', kind: 'visual', run: function () { return [{ a: 'fx', target: null, p: { kind: 'signal', amount: 0.9 }, d: 0.5, label: 'signal loss' }]; } },
    { id: 'audio.split', group: 'Audio editing', label: 'Split clip(s) at the playhead', key: 'KeyS', kind: 'transport', run: function (app) { if (app.mode === 'live') return; TBE.audioEdit.split(app); } },
    { id: 'audio.ripple', group: 'Audio editing', label: 'Ripple delete selected clip(s)', key: 'Shift+Delete', kind: 'transport', run: function (app) { if (app.sel.kind === 'clip') TBE.audioEdit.ripple(app); else app.toast && app.toast('Select audio clips first.'); } }
  ];
  A.byId = {};
  A.DEFS.forEach(function (d) { A.byId[d.id] = d; });

  /* ---------- keys ---------- */
  A.keyOf = function (e) {   // e: KeyboardEvent or {code, shift, ctrl, alt}
    var code = e.code, parts = [];
    if (!code || /^(Shift|Control|Alt|Meta)(Left|Right)$/.test(code)) return '';
    if (e.ctrl || e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.alt || e.altKey) parts.push('Alt');
    if (e.shift || e.shiftKey) parts.push('Shift');
    parts.push(code);
    return parts.join('+');
  };
  A.keyLabel = function (k) {
    if (!k) return '';
    return k.split('+').map(function (p) {
      if (/^Key[A-Z]$/.test(p)) return p.slice(3);
      if (/^Digit\d$/.test(p)) return p.slice(5);
      if (/^Numpad\d$/.test(p)) return 'Num' + p.slice(6);
      return { Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' }[p] || p;
    }).join('+');
  };
  A.bindingFor = function (app, actionId) {
    var custom = app.shortcuts || {};
    return custom[actionId] !== undefined ? custom[actionId] : (A.byId[actionId] || {}).key || '';
  };
  /* key string -> what it triggers (custom deck buttons win over built-ins) */
  A.keymap = function (app) {
    var map = {};
    A.DEFS.forEach(function (d) { var k = A.bindingFor(app, d.id); if (k) map[k] = { type: 'action', id: d.id }; });
    (app.store.project.deck.cues || []).forEach(function (c) { if (c.key) map[c.key] = { type: 'cue', id: c.id }; });
    return map;
  };
  A.handleKey = function (app, e) {
    var k = A.keyOf(e);
    if (!k) return false;
    var hit = A.keymap(app)[k];
    if (!hit) return false;
    if (hit.type === 'cue') A.triggerCue(app, hit.id, { age: e.age || 0 });
    else A.trigger(app, hit.id, { age: e.age || 0 });
    return true;
  };

  /* ---------- running things ---------- */
  A.trigger = function (app, id, opts) {
    var d = A.byId[id];
    if (!d) return;
    opts = opts || {};
    app.flashControl && app.flashControl('action:' + id);
    if (d.kind !== 'visual') { d.run(app); return; }
    var T = A.timeNow(app, opts.age);
    var specs = d.run(app, T) || [];
    if (specs.length) A.perform(app, specs, { label: d.label, T: T });
  };
  A.triggerCue = function (app, cueId, opts) {
    var cue = app.store.project.deck.cues.filter(function (c) { return c.id === cueId; })[0];
    if (!cue) return;
    opts = opts || {};
    app.flashControl && app.flashControl('cue:' + cueId);
    var T = A.timeNow(app, opts.age);
    var specs = [];
    cue.actions.forEach(function (ac) {
      if (ac.off) return;                                   // switched-off step of the macro
      if (ac.a === 'scene') specs = specs.concat(A.sceneStep(app, ac.p && ac.p.dir === 'prev' ? -1 : 1, T + (ac.delay || 0)).map(function (s) { s.delay = ac.delay || 0; return s; }));
      else specs.push({ a: ac.a, target: ac.target, p: U.clone(ac.p || {}), d: ac.d, e: ac.e, delay: ac.delay || 0 });
    });
    if (specs.length) A.perform(app, specs, { label: cue.label, T: T, cue: cue.id, cueRev: cue.rev || 0 });
  };
  /* the time an action happens at (compensates the delay between key press and now) */
  A.timeNow = function (app, ageMs) {
    var T;
    if (app.mode === 'live') T = app.liveNow();
    else if (app.transport.playing) T = app.transport.now() - (ageMs || 0) / 1000;
    else T = app.transport.pos;
    T = Math.max(0, T);
    var p = app.store.project;
    if (app.mode !== 'live' && p.settings.snap) T = U.snap(T, p.settings.fps);
    return T;
  };

  /* specs -> concrete events, routed by mode */
  A.perform = function (app, specs, opts) {
    opts = opts || {};
    var p = app.store.project, T = opts.T != null ? opts.T : A.timeNow(app, 0);
    var base = app.effectiveEvents();
    var ev = new TBE.Evaluator(), out = [], idx = S.index(p), batch = U.uid('b');
    var shownAt = function (id, t) { return ev.isShown(p, base.concat(out), id, t); };
    var add = function (t, a, target, prm, d, e) {
      var x = S.newEvent(t, a, target, prm, d, e);
      x.batch = batch; if (opts.cue) { x.cue = opts.cue; x.cueT = T; x.cueRev = opts.cueRev || 0; }
      out.push(x);
    };
    specs.forEach(function (sp) {
      var t = Math.max(0, T + (sp.delay || 0));
      var a = sp.a;
      if (a === 'show' || a === 'hide' || a === 'toggle') {
        var el = idx[sp.target];
        if (!el) { TBE.log('warn', 'An action points to an element that no longer exists.'); return; }
        if (a === 'toggle') a = shownAt(el.id, t) ? 'hide' : 'show';
        if (a === 'show') {
          var chain = S.ancestors(p, el, idx).reverse();
          var grp = el.groupId ? idx[el.groupId] : null;       // a hidden group would keep its member hidden
          if (grp) S.ancestors(p, grp, idx).reverse().concat([grp]).forEach(function (g) { if (chain.indexOf(g) < 0) chain.push(g); });
          chain.forEach(function (anc) { if (!shownAt(anc.id, t)) add(t, 'show', anc.id); });
          if (!shownAt(el.id, t)) add(t, 'show', el.id, sp.p, sp.d);
        } else if (shownAt(el.id, t)) add(t, 'hide', el.id, sp.p, sp.d);
      } else if (a === 'camera') add(t, 'camera', null, sp.p, sp.d, sp.e);
      else if (a === 'speaker') add(t, 'speaker', sp.target || null, sp.p);
      else if (a === 'status') add(t, 'status', null, sp.p);
      else if (a === 'focus') { if (!sp.target || !idx[sp.target]) { TBE.log('warn', 'A focus action points to an element that no longer exists.'); return; } add(t, 'focus', sp.target, sp.p, sp.d); }
      else if (a === 'unfocus') add(t, 'unfocus', null, sp.p, sp.d);
      else if (a === 'shake') add(t, 'shake', null, sp.p, sp.d != null ? sp.d : 0.8);
      else if (a === 'video') {
        var ve = idx[sp.target];
        if (!ve || ve.type !== 'media') { TBE.log('warn', 'A footage action points to an element that is not an image / video panel.'); return; }
        var vp = U.clone(sp.p || {});
        if (vp.cmd === 'toggle' || !vp.cmd) {             // toggle -> an explicit play or pause, so a replay is identical
          var pr = ev.prepare(p, base.concat(out), null), ns = ev.nodeState(pr, ve.id, t);
          vp.cmd = TBE.Evaluator.videoClock(ve, pr.video[ve.id], ns.shownAt, t).playing ? 'pause' : 'play';
        }
        if (vp.src === '' || vp.src == null) delete vp.src;
        add(t, 'video', ve.id, vp);
      } else if (a === 'xform') {
        var xe = idx[sp.target];
        if (!xe) { TBE.log('warn', 'A move / expand action points to an element that no longer exists.'); return; }
        add(t, 'xform', xe.id, U.clone(sp.p || { expand: true }), sp.d != null ? sp.d : (xe.expand ? xe.expand.dur : 0.6), sp.e || (xe.expand ? xe.expand.ease : 'inOutCubic'));
      } else if (a === 'fx') {
        if (sp.target && !idx[sp.target]) { TBE.log('warn', 'An effect action points to an element that no longer exists.'); return; }
        add(t, 'fx', sp.target || null, U.clone(sp.p || { kind: 'glitch' }), sp.d != null ? sp.d : 1);
      }
    });
    if (opts.dry) return out;
    if (!out.length) { app.toast && app.toast('Nothing to change - already in that state.'); return []; }
    var where = U.fmtTC(T, p.settings.fps);
    if (app.mode === 'edit') {
      out.forEach(function (x) { x.src = 'manual'; });
      app.store.commit('Add ' + (opts.label || 'events') + ' at ' + where, function (pp) { S.activeTake(pp).events = S.activeTake(pp).events.concat(out); });
      app.sel.set('event', out.map(function (x) { return x.id; }));
      app.toast && app.toast('Placed "' + (opts.label || 'event') + '" at ' + where + ' — edit it on the timeline.');
    } else if (app.mode === 'director' && app.recording && app.transport.playing) {
      out.forEach(function (x) { x.src = 'director'; });
      app.store.commit('Record ' + (opts.label || 'action') + ' at ' + where, function (pp) { S.activeTake(pp).events = S.activeTake(pp).events.concat(out); });
      app.lastRecorded = out;
    } else {
      out.forEach(function (x) { x.src = app.mode === 'live' ? 'live' : 'rehearsal'; });
      app.addTransient(out);
    }
    return out;
  };

  /* ---------- macros recorded into takes ----------
     Every event a deck button creates remembers the button (cue), the press time (cueT) and the
     button version (cueRev). When the button is edited later, its recorded copies are NOT changed;
     A.cueCopies lists them and A.refreshCueCopies re-creates chosen ones from the current button. */
  A.cueCopies = function (p, cueId) {
    var out = [], cue = p.deck.cues.filter(function (c) { return c.id === cueId; })[0], rev = cue ? cue.rev || 0 : 0;
    p.takes.forEach(function (tk) {
      var seen = {};
      tk.events.forEach(function (e) {
        if (e.cue !== cueId || !e.batch) return;
        if (!seen[e.batch]) { seen[e.batch] = { take: tk, batch: e.batch, t: e.cueT != null ? e.cueT : e.t, rev: e.cueRev || 0, n: 0, src: e.src }; out.push(seen[e.batch]); }
        seen[e.batch].n++;
        if (e.cueT == null && e.t < seen[e.batch].t) seen[e.batch].t = e.t;
      });
    });
    out.forEach(function (c) { c.outdated = c.rev !== rev; });
    return out;
  };
  /* re-create recorded copies from the current button (only the ones passed in) */
  A.refreshCueCopies = function (app, cueId, copies) {
    var p = app.store.project, cue = p.deck.cues.filter(function (c) { return c.id === cueId; })[0];
    if (!cue || !copies.length) return 0;
    var n = 0;
    app.store.commit('Update ' + copies.length + ' recorded use(s) of "' + cue.label + '"', function (pp) {
      copies.forEach(function (cp) {
        var tk = pp.takes.filter(function (x) { return x.id === cp.take.id; })[0];
        if (!tk) return;
        var old = tk.events.filter(function (e) { return e.batch === cp.batch; }), src = old[0] ? old[0].src : 'director';
        var rest = tk.events.filter(function (e) { return e.batch !== cp.batch; });
        var specs = [];
        cue.actions.forEach(function (ac) {
          if (ac.off) return;
          if (ac.a === 'scene') { TBE.log('warn', '"Next / previous scene" steps cannot be re-created exactly - kept as recorded.'); specs = null; }
          else if (specs) specs.push({ a: ac.a, target: ac.target, p: U.clone(ac.p || {}), d: ac.d, e: ac.e, delay: ac.delay || 0 });
        });
        if (!specs) return;
        var fake = { store: { project: pp }, effectiveEvents: function () { return rest; }, mode: 'dry' };
        var fresh = A.perform(fake, specs, { T: cp.t, cue: cue.id, cueRev: cue.rev || 0, dry: true });
        fresh.forEach(function (e) { e.batch = cp.batch; e.src = src; });
        tk.events = rest.concat(fresh); n++;
      });
    });
    return n;
  };
  /* keep the recorded actions as they are and stop showing them as outdated */
  A.keepCueCopies = function (app, cueId, copies) {
    var cue = app.store.project.deck.cues.filter(function (c) { return c.id === cueId; })[0];
    if (!cue) return;
    var batches = {}; copies.forEach(function (c) { batches[c.batch] = 1; });
    app.store.commit('Keep recorded uses of "' + cue.label + '"', function (pp) {
      pp.takes.forEach(function (tk) { tk.events.forEach(function (e) { if (e.cue === cueId && batches[e.batch]) e.cueRev = cue.rev || 0; }); });
    });
  };

  /* next / previous scene: show the neighbour, hide the other non-persistent scenes */
  A.sceneStep = function (app, dir, t) {
    var p = app.store.project, events = app.effectiveEvents();
    var scenes = S.scenes(p).filter(function (s) { return s.enabled && !s.persistent; });
    if (!scenes.length) { TBE.log('warn', 'No switchable scenes (all scenes are marked persistent).'); return []; }
    var st = new TBE.Evaluator().state(p, events, t, null);
    var shown = scenes.filter(function (s) { var n = st.nodes[s.id]; return n.level > 0 && n.phase !== 'out'; });
    shown.sort(function (a, b) { return (st.nodes[b.id].segT || 0) - (st.nodes[a.id].segT || 0); });
    var cur = shown[0], i = cur ? scenes.indexOf(cur) : -1;
    var j = cur ? U.clamp(i + dir, 0, scenes.length - 1) : (dir > 0 ? 0 : scenes.length - 1);
    if (cur && j === i) { app.toast && app.toast(dir > 0 ? 'Already at the last scene.' : 'Already at the first scene.'); return []; }
    var target = scenes[j], specs = [{ a: 'show', target: target.id }];
    shown.forEach(function (s) { if (s !== target) specs.push({ a: 'hide', target: s.id }); });
    return specs;
  };
  A.speakerStep = function (app, dir, t) {
    var p = app.store.project, list = p.speakers;
    if (!list.length) { TBE.log('warn', 'No speakers yet (Speakers tab).'); return []; }
    var ev = new TBE.Evaluator(), prep = ev.prepare(p, app.effectiveEvents(), null);
    var comms = p.elements.filter(function (e) { return e.type === 'comms'; })[0];
    var cur = comms ? ev.speakerAt(prep, comms.id, t).speaker : null;
    var i = list.map(function (s) { return s.id; }).indexOf(cur);
    var j = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    return [{ a: 'speaker', p: { speaker: list[j].id } }];
  };

  /* human readable description of an event (timeline + properties) */
  A.describe = function (p, ev) {
    var el = ev.target ? S.find(p, ev.target) : null;
    if (ev.a === 'show' || ev.a === 'hide') return (ev.a === 'show' ? 'Show ' : 'Hide ') + (el ? el.name : '(deleted)');
    if (ev.a === 'camera') {
      var pr = ev.p && ev.p.preset ? p.camera.presets.filter(function (c) { return c.id === ev.p.preset; })[0] : null;
      var kfx = ev.p && ev.p.kf ? 'Keyframe ◆ ' : 'Camera → ';
      if (ev.p && ev.p.frame) { var f = S.find(p, ev.p.frame); return kfx + (f ? f.name : '(deleted)'); }
      if (pr) return kfx + pr.name;
      return ev.p && ev.p.kf ? 'Camera keyframe ◆' : 'Camera move';
    }
    if (ev.a === 'speaker') { var s = p.speakers.filter(function (x) { return x.id === (ev.p && ev.p.speaker); })[0]; return 'Speaker → ' + (s ? s.name : '(deleted)'); }
    if (ev.a === 'focus') { var fe = S.find(p, ev.target); return 'Focus → ' + (fe ? fe.name : '(deleted)'); }
    if (ev.a === 'unfocus') return 'Clear focus';
    if (ev.a === 'shake') return 'Camera shake ' + U.round(ev.d != null ? ev.d : 0.8, 2) + ' s';
    if (ev.a === 'video') {
      var q = ev.p || {}, nm = el ? el.name : '(deleted)';
      return ({ play: 'Play footage', pause: 'Pause footage', freeze: 'Freeze frame', seek: 'Footage jump', stop: 'Stop footage' }[q.cmd] || 'Footage') + ' · ' + nm + (q.src != null ? ' @ ' + U.fmtTC(+q.src, 30) : '') + (q.rate ? ' ×' + q.rate : '');
    }
    if (ev.a === 'xform') { var xq = ev.p || {}; return (xq.home ? 'Return ' : xq.expand ? 'Expand ' : 'Move / resize ') + (el ? el.name : '(deleted)'); }
    if (ev.a === 'fx') { var fq = ev.p || {}; return 'Effect: ' + (S.FX_LABEL[fq.kind] || fq.kind) + ' · ' + (ev.target ? (el ? el.name : '(deleted)') : 'whole picture'); }
    if (ev.a === 'status') {
      var st = (p.statuses || []).filter(function (x) { return x.id === (ev.p && ev.p.status); })[0], sp = ev.p && ev.p.speaker ? p.speakers.filter(function (x) { return x.id === ev.p.speaker; })[0] : null;
      return 'Status → ' + (ev.p && ev.p.label ? ev.p.label : ev.p && ev.p.status === 'default' ? 'speaker default' : st ? st.label : (ev.p && ev.p.status) || '?') + (ev.p && ev.p.speaker ? ' (' + (sp ? sp.name : 'deleted speaker') + ')' : ' (all speakers)');
    }
    return ev.a;
  };
})(window);
