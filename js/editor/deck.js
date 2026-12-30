/* =============================================================================
   CONTROL DECK (under the preview) - big buttons for directing:
   transport + record, your custom cue buttons (macros), scenes, map, comms,
   speakers, camera presets. Every button shows its keyboard shortcut.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, h = U.h;

  function Deck(app, host) { this.app = app; this.host = host; this.map = {}; }

  Deck.prototype.btn = function (id, label, title, onClick, cls, keyLabel) {
    var app = this.app;
    var b = h('button.dbtn' + (cls || ''), { title: title || '' }, [label, keyLabel ? h('kbd', keyLabel) : null]);
    b.addEventListener('click', function (e) { b.blur(); onClick(e); });
    if (id) this.map[id] = b;
    return b;
  };
  Deck.prototype.act = function (actionId, label, cls) {
    var app = this.app, A = TBE.actions, d = A.byId[actionId];
    var k = A.keyLabel(A.bindingFor(app, actionId));
    return this.btn('action:' + actionId, label, d.label + (k ? '  [' + k + ']' : ''), function () { A.trigger(app, actionId); }, cls, k);
  };
  Deck.prototype.render = function () {
    var app = this.app, p = app.store.project, A = TBE.actions, self = this;
    if (!p) return;
    this.map = {};
    U.clear(this.host);
    var director = app.mode === 'director', live = app.mode === 'live';
    // row 1: transport
    this.playBtn = this.btn('action:transport.toggle', app.transport.playing ? '❚❚ PAUSE' : '▶ PLAY', 'Play / pause [' + A.keyLabel(A.bindingFor(app, 'transport.toggle')) + ']', function () { app.togglePlay(); }, '.big.play');
    var recBtn = this.btn('action:director.rec', '● REC', 'Record actions: starts playback and saves every deck press / key at its exact time in the active take [' + A.keyLabel(A.bindingFor(app, 'director.rec')) + ']', function () { app.toggleRecord(); }, '.big.rec' + (app.recording ? '.on' : ''));
    this.recBtn = recBtn;
    var row1 = h('div.deck-row', [
      h('div.grp', [
        this.btn('action:transport.start', '⏮', 'Go to start [' + A.keyLabel(A.bindingFor(app, 'transport.start')) + ']', function () { app.transport.seek(0); }, '.big.sq'),
        this.playBtn,
        this.btn('action:transport.stop', '■', 'Stop (also stops recording) [' + A.keyLabel(A.bindingFor(app, 'transport.stop')) + ']', function () { app.stop(); }, '.big.sq'),
        director ? recBtn : null,
        director ? this.btn('action:director.replay', '↻ REPLAY TAKE', 'Play the active take from the start without recording [' + A.keyLabel(A.bindingFor(app, 'director.replay')) + ']', function () { app.replay(); }, '.big') : null,
        live ? this.btn('action:live.clear', 'RESET LIVE', 'Clear all live actions and return to the start state [Esc]', function () { app.clearTransient(true); }, '.big') : null
      ]),
      h('div.grp', [this.tcEl = h('span#tc', '00:00:00'), this.lenEl = h('span#tcLen', '')]),
      h('span.deck-note', live ? 'LIVE: buttons act now, nothing is saved. The narration (if playing) only drives the waveform.'
        : director ? (app.recording ? 'RECORDING into "' + S.activeTake(p).name + '" - direct with the buttons / keys.' : 'Press ● REC to record your button presses over the narration. Without REC, presses are only a rehearsal.')
        : 'EDIT: deck buttons place events at the playhead. Switch to DIRECTOR to perform them over your narration.')
    ]);
    // row 2: custom cue buttons
    var cues = p.deck.cues.map(function (c) {
      var b = self.btn('cue:' + c.id, c.label, 'Deck button: ' + c.actions.length + ' action(s)' + (c.key ? '  [' + A.keyLabel(c.key) + ']' : '') + (app.mode === 'edit' ? '  - right-click to edit' : ''), function () { A.triggerCue(app, c.id); }, '.cue', c.key ? A.keyLabel(c.key) : '');
      b.style.setProperty('--cue', c.color);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); app.sel.set('cue', [c.id]); });
      return b;
    });
    var row2 = h('div.deck-row', [h('span.glbl', 'Cues')].concat(cues, [
      h('button.btn.small', { title: 'Create a new deck button (macro)', on: { click: function () { app.addCue(); } } }, '+ Button'),
      cues.length ? h('button.btn.small.ghost', { title: 'Edit a button: right-click it', on: { click: function () { if (p.deck.cues[0]) app.sel.set('cue', [p.deck.cues[0].id]); } } }, 'Edit…') : null
    ]));
    // row 3: quick controls
    var spk = p.speakers.slice(0, 4).map(function (s, i) {
      var b = self.act('speaker.' + (i + 1), (s.callsign || s.name).slice(0, 12), '.sq');
      b.style.borderBottom = '3px solid ' + s.color;
      return b;
    });
    var cams = p.camera.presets.slice(0, 8).map(function (c, i) {
      var b = self.act('camera.' + (i + 1), String(i + 1), '.sq');
      b.title = 'Camera preset ' + (i + 1) + ': ' + c.name + '  [' + A.keyLabel(A.bindingFor(app, 'camera.' + (i + 1))) + ']';
      U.clear(b).appendChild(document.createTextNode(String(i + 1)));
      return b;
    });
    var row3 = h('div.deck-row', [
      h('div.grp', [h('span.glbl', 'Scene'), this.act('scene.prev', '◀', '.sq'), this.act('scene.next', '▶', '.sq')]),
      h('div.grp', [this.act('map.toggle', 'Map'), this.act('comms.toggle', 'Comms'), this.act('element.toggle', 'Selected')]),
      h('div.grp', [h('span.glbl', 'Speaker')].concat(spk, [this.act('speaker.prev', '◀', '.sq'), this.act('speaker.next', '▶', '.sq')])),
      h('div.grp', [h('span.glbl', 'Camera')].concat(cams, [this.act('camera.focus', 'To sel.'), this.act('camera.keyframe', '◆ Key'), this.act('camera.shake', 'Shake'), this.act('camera.reset', 'Reset')])),
      h('div.grp', [h('span.glbl', 'Focus'), this.act('focus.on', 'Focus'), this.act('focus.off', 'Clear')]),
      h('div.grp', [h('span.glbl', 'Evidence'), this.act('evidence.open', 'Open'), this.act('evidence.expand', 'Expand'), this.act('evidence.play', '▶❚❚'), this.act('evidence.freeze', 'Freeze'), this.act('evidence.return', 'Return'), this.act('evidence.close', 'Close')]),
      h('div.grp', [h('span.glbl', 'FX'), this.act('fx.glitch', 'Glitch'), this.act('fx.signal', 'Signal')]),
      app.mode !== 'edit' ? h('div.grp', [this.act('live.clear', 'Clear')]) : null
    ]);
    // status strip: what is active at the playhead (1.0)
    var chip = function (k, lbl, tip) { var v = h('b', '—'); self.st[k] = { v: v, last: null }; return h('span.dst-chip.dst-' + k, { title: tip }, [h('i', lbl), v]); };
    this.st = {};
    var row0 = h('div.deck-status', [
      chip('take', 'TAKE', 'The take the timeline shows and plays (Director recordings go into it). Change it in the timeline bar.'),
      chip('scene', 'SCENE', 'Scene(s) visible at the playhead'),
      chip('speaker', 'SPEAKER', 'Who the communications panel shows at the playhead'),
      chip('camera', 'CAMERA', 'The camera move that is active at the playhead'),
      chip('save', 'SAVE', 'Autosave state of this project')
    ]);
    U.append(this.host, [row0, row1, row2, row3]);
    this.stKey = null;
    this.updateTime(true);
  };
  /* what is active at time t - recomputed only when the time, events or project change */
  Deck.prototype.updateStatus = function (t, events, rev) {
    var app = this.app, p = app.store.project, st = this.st;
    if (!p || !st || !st.take) return;
    var key = Math.round(t * 10) + '|' + rev + '|' + app.store.rev + '|' + app.mode + '|' + !!app.recording + '|' + !!app.preview.cameraOverride;
    var se = document.getElementById('saveState');
    this.set('save', se ? se.textContent.replace(/^[●✓⚠⛔]\s*/, '') : '', se ? se.className : '');
    if (key === this.stKey) return;
    this.stKey = key;
    var take = S.activeTake(p);
    this.set('take', app.mode === 'live' ? 'LIVE - not recorded' : (app.recording ? '● REC → ' : '') + take.name + ' · ' + take.events.length + ' event' + (take.events.length === 1 ? '' : 's'), app.recording ? 'rec' : '');
    var stt = app.preview.lastState;
    if (!stt || Math.abs(stt.t - t) > 1e-6) { try { stt = app.preview.ev.state(p, events, t, rev); } catch (e) { return; } }
    var idx = S.index(p);
    var scenes = S.scenes(p).filter(function (sc) { var n = stt.nodes[sc.id]; return n && n.eff > 0.01; }).map(function (sc) { return sc.name; });
    this.set('scene', scenes.length ? (scenes.length > 2 ? scenes.slice(-2).join(' + ') + ' +' + (scenes.length - 2) : scenes.join(' + ')) : 'none visible', scenes.length ? '' : 'dim');
    var comms = p.elements.filter(function (e) { return e.type === 'comms' && stt.nodes[e.id] && stt.nodes[e.id].eff > 0.01; });
    var who = comms.map(function (c) { var s = stt.speakers && stt.speakers[c.id], spk = s && s.speaker ? p.speakers.filter(function (x) { return x.id === s.speaker; })[0] : null; return spk ? (spk.callsign || spk.name) : 'no speaker'; });
    this.set('speaker', comms.length ? who.join(' / ') : 'panel hidden', comms.length && who.some(function (w) { return w !== 'no speaker'; }) ? '' : 'dim');
    var prep = app.preview.ev.prep, cam = '';
    if (app.preview.cameraOverride) cam = 'editor view (not saved)';
    else if (prep && prep.cam) {
      var m = null;
      for (var i = 0; i < prep.cam.length; i++) if (prep.cam[i].t <= t + 1e-9) m = prep.cam[i];
      if (!m) { var sp = p.camera.presets.filter(function (c) { return c.id === p.camera.start; })[0] || p.camera.presets[0]; cam = sp ? sp.name + ' (start)' : 'default view'; }
      else {
        var q = (m.ev && m.ev.p) || {}, pr = q.preset ? p.camera.presets.filter(function (c) { return c.id === q.preset; })[0] : null;
        cam = m.kf ? '◆ keyframe' + (pr ? ' ' + pr.name : '') : q.frame && idx[q.frame] ? 'framing ' + idx[q.frame].name : pr ? pr.name : m.ev && m.ev.a === 'fx' ? 'effect move' : 'custom view';
        if (t < m.t + m.dur) cam += ' → moving';
      }
    }
    this.set('camera', cam || '—');
  };
  Deck.prototype.set = function (k, txt, cls) {
    var c = this.st[k];
    if (!c || c.last === txt + '|' + cls) return;
    c.last = txt + '|' + cls; c.v.textContent = txt; c.v.className = cls || '';
  };
  Deck.prototype.updateTime = function (force) {
    var app = this.app, p = app.store.project;
    var t = app.mode === 'live' ? app.liveNow() : app.transport.now();
    var s = U.fmtTC(t, p.settings.fps);
    if (force || s !== this.lastTc) { this.tcEl.textContent = s; this.lastTc = s; }
    var len = app.mode === 'live' ? 'LIVE CLOCK' : '/ ' + U.fmtTC(app.transport.length(), p.settings.fps);
    if (force || len !== this.lastLen) { this.lenEl.textContent = len; this.lastLen = len; }
    var playing = app.transport.playing;
    if (this.playBtn && this.lastPlaying !== playing) { this.playBtn.firstChild.textContent = playing ? '❚❚ PAUSE' : '▶ PLAY'; this.lastPlaying = playing; }
  };
  Deck.prototype.flash = function (id) {
    var b = this.map[id];
    if (!b) return;
    b.classList.add('flash');
    setTimeout(function () { b.classList.remove('flash'); }, 160);
  };
  TBE.Deck = Deck;
})(window);
