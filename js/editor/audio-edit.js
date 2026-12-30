/* =============================================================================
   AUDIO CLIP EDITING (control panel)  -  non-destructive.
   Every operation changes only clip settings (start / in / out / gain / fades);
   the imported files are never touched, so a trimmed clip can always be
   extended again. One file can feed any number of clips (no copies are made).

   Operations: import -> clips, split at playhead, trim, move, move to another
   track, copy / paste, duplicate, delete, RIPPLE delete (optionally moving the
   recorded actions of every take with the audio), rename, speaker, mute, lock,
   restore full length, add / remove tracks, music layer, WAV export.
   All of them go through store.commit, so undo / redo covers them.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, C = TBE.clips;
  var AE = TBE.audioEdit = {};
  var EPS = 1e-6;

  function fps(p) { return p.settings.fps || 30; }
  function snapT(p, t) { return p.settings.snap ? U.snap(t, fps(p)) : t; }
  function trackOf(p, id) { return p.audio.tracks.filter(function (t) { return t.id === id; })[0] || null; }
  AE.isLocked = function (p, c) { var t = trackOf(p, c.trackId); return !!(c.locked || (t && t.locked)); };
  AE.selectedClips = function (app) {
    var p = app.store.project;
    return app.sel.kind === 'clip' ? app.sel.ids.map(function (id) { return C.byId(p, id); }).filter(Boolean) : [];
  };
  function baseName(n) { return String(n || 'clip').replace(/ \(\d+\)$/, ''); }
  function nextName(p, name) {
    var b = baseName(name), n = 2;
    var used = {}; p.audio.clips.forEach(function (c) { used[c.name] = true; });
    while (used[b + ' (' + n + ')']) n++;
    return b + ' (' + n + ')';
  }

  /* ---------- tracks ---------- */
  AE.ensureTrack = function (p, kind) {
    var t = p.audio.tracks.filter(function (x) { return x.kind === kind; })[0];
    if (!t) { t = S.newTrack(kind, kind === 'music' ? 'Music' : 'Narration 1'); p.audio.tracks.push(t); }
    return t;
  };
  AE.addTrack = function (app, kind) {
    var p = app.store.project, n = p.audio.tracks.filter(function (t) { return t.kind === kind; }).length + 1;
    var t = S.newTrack(kind, (kind === 'music' ? 'Music ' : 'Narration ') + n);
    app.store.commit('Add ' + kind + ' track', function (pp) {
      // narration tracks stay above the music tracks
      var i = kind === 'music' ? pp.audio.tracks.length : pp.audio.tracks.filter(function (x) { return x.kind !== 'music'; }).length;
      pp.audio.tracks.splice(i, 0, t);
    }, { structural: true });
    return t;
  };
  AE.deleteTrack = function (app, trackId) {
    var p = app.store.project, t = trackOf(p, trackId);
    if (!t) return;
    var n = p.audio.clips.filter(function (c) { return c.trackId === trackId; }).length;
    var go = function () { app.store.commit('Delete track ' + t.name, function (pp) { pp.audio.tracks = pp.audio.tracks.filter(function (x) { return x.id !== trackId; }); pp.audio.clips = pp.audio.clips.filter(function (c) { return c.trackId !== trackId; }); }, { structural: true }); app.sel.clear(); };
    if (!n) return go();
    TBE.dialogs.confirm('Delete the track "' + t.name + '" and its ' + n + ' clip(s)? The audio files stay in the media library. Ctrl+Z undoes this.', 'Delete track').then(function (ok) { if (ok) go(); });
  };

  /* ---------- import ---------- */
  /* results of TBE.io.importFiles -> one new track per narration file (starting at 0), like phase 1 */
  AE.addImported = function (app, res, kind) {
    var audio = (res || []).filter(function (r) { return r.kind === 'audio'; });
    if (!audio.length) return [];
    var ids = [];
    app.store.commit(kind === 'music' ? 'Add music' : 'Add narration', function (p) {
      audio.forEach(function (r) {
        var t;
        if (kind === 'music') t = AE.ensureTrack(p, 'music');
        else {
          var n = p.audio.tracks.filter(function (x) { return x.kind !== 'music'; }).length + 1;
          t = S.newTrack('narration', r.name.replace(/\.[^.]+$/, '').slice(0, 40) || ('Narration ' + n));
          p.audio.tracks.splice(n - 1, 0, t);
        }
        var dur = (p.media[r.id] || {}).duration || 0;
        var c = S.newClip({ trackId: t.id, mediaId: r.id, name: r.name.replace(/\.[^.]+$/, ''), start: 0, 'in': 0, out: dur > 0 ? dur : null });
        if (kind === 'music') { c.loop = true; c.len = null; c.fadeIn = 2; c.fadeOut = 3; }
        p.audio.clips.push(c); ids.push(c.id);
      });
    }, { structural: true });
    if (kind === 'music') {
      var on = app.store.project.audio.music.enabled;
      TBE.log(on ? 'ok' : 'warn', on ? 'Music added.' : 'Music added - it stays OFF until you switch "Music on" in the Audio tab.');
    } else TBE.log('ok', 'Narration added as ' + ids.length + ' clip(s). Trim the edges on the timeline, press S to split at the playhead.');
    app.sel.set('clip', ids);
    return ids;
  };

  /* ---------- split ---------- */
  /* mutates p: clip c becomes the left part, returns the new right part */
  AE.splitClip = function (p, c, T) {
    var b = U.clone(c);
    b.id = U.uid('clip');
    b.name = nextName(p, c.name);
    if (c.loop) {
      var per = C.period(p, c), into = ((T - c.start) + (c.phase || 0)) % per;
      b.start = T; b.phase = into; b.len = C.end(p, c) - T;
      c.len = T - c.start;
    } else {
      var mid = c['in'] + (T - c.start);
      b.start = T; b['in'] = mid;          // b.out stays c.out (possibly "to the end")
      c.out = mid;
    }
    c.fadeOut = 0; b.fadeIn = 0;
    p.audio.clips.splice(p.audio.clips.indexOf(c) + 1, 0, b);
    return b;
  };
  /* split the selected clips (or, with nothing selected, every unlocked clip) under the playhead */
  AE.split = function (app, T) {
    var p = app.store.project;
    if (T == null) T = app.transport.now();
    T = snapT(p, T);
    var sel = AE.selectedClips(app), pool = sel.length ? sel : p.audio.clips;
    var hit = pool.filter(function (c) { return T > c.start + C.MIN_LEN - EPS && T < C.end(p, c) - C.MIN_LEN + EPS; });
    var locked = hit.filter(function (c) { return AE.isLocked(p, c); });
    hit = hit.filter(function (c) { return !AE.isLocked(p, c); });
    if (!hit.length) {
      app.toast(locked.length ? 'That clip is locked - unlock it first.' : sel.length ? 'Move the playhead over the selected clip, then split (S).' : 'No clip under the playhead.');
      return [];
    }
    var right = [];
    app.store.commit('Split ' + hit.length + ' clip(s) at ' + U.fmtTC(T, fps(p)), function (pp) {
      hit.forEach(function (c0) { var c = C.byId(pp, c0.id); if (c) right.push(AE.splitClip(pp, c, T).id); });
    }, { structural: true });
    app.sel.set('clip', right);
    app.toast('Split at ' + U.fmtTC(T, fps(p)) + ' - the right-hand part(s) are selected.');
    return right;
  };

  /* ---------- trim / move helpers (used by the timeline and the inspector) ---------- */
  /* left edge: start and in move together, so the audio stays in place */
  AE.trimLeft = function (p, c, newStart) {
    if (c.loop) {
      var end = C.end(p, c), ns = Math.min(Math.max(0, newStart), end - C.MIN_LEN);
      c.phase = (((c.phase || 0) + (ns - c.start)) % C.period(p, c) + C.period(p, c)) % C.period(p, c);
      c.len = end - ns; c.start = ns; return;
    }
    var maxStart = C.end(p, c) - C.MIN_LEN, minStart = Math.max(0, c.start - c['in']);
    var s2 = U.clamp(newStart, minStart, maxStart), d = s2 - c.start;
    c.start = s2; c['in'] = Math.max(0, c['in'] + d);
  };
  /* right edge: change the out-point (music loops: change the loop length) */
  AE.trimRight = function (p, c, newEnd) {
    if (c.loop) { c.len = Math.max(C.MIN_LEN, newEnd - c.start); return; }
    var sd = C.srcDur(p, c.mediaId) || Infinity;
    var out = U.clamp(c['in'] + (newEnd - c.start), c['in'] + C.MIN_LEN, sd);
    c.out = out;
  };
  AE.setDuration = function (p, c, d) { AE.trimRight(p, c, c.start + d); };
  AE.restore = function (app, ids) {
    ids = ids || app.sel.ids;
    app.store.commit('Restore full length', function (pp) {
      ids.forEach(function (id) {
        var c = C.byId(pp, id);
        if (!c || AE.isLocked(pp, c)) return;
        if (c.loop) { c.len = null; c.phase = 0; return; }
        var s = c.start - c['in'];
        if (s < 0) { c['in'] = -s; c.start = 0; } else { c.start = s; c['in'] = 0; }
        c.out = null;
      });
    }, { structural: true });
  };

  /* ---------- delete / ripple delete ---------- */
  AE.deleteClips = function (app, ids) {
    var p = app.store.project;
    ids = (ids || app.sel.ids).filter(function (id) { var c = C.byId(p, id); return c && !AE.isLocked(p, c); });
    if (!ids.length) { app.toast('Nothing to delete (locked clips stay).'); return; }
    app.store.commit('Delete ' + ids.length + ' clip(s)', function (pp) { pp.audio.clips = pp.audio.clips.filter(function (c) { return ids.indexOf(c.id) < 0; }); }, { structural: true });
    app.sel.clear();
    app.toast('Deleted ' + ids.length + ' clip(s) - the gap stays silent. Ctrl+Z to undo.');
  };
  /* remove the clips AND close the gap: later clips (and, if enabled, recorded actions) move earlier */
  AE.ripple = function (app, ids) {
    var p = app.store.project;
    ids = ids || app.sel.ids;
    var list = ids.map(function (id) { return C.byId(p, id); }).filter(function (c) { return c && !AE.isLocked(p, c); });
    if (!list.length) { app.toast('Select one or more unlocked clips to ripple-delete.'); return; }
    list.sort(function (a, b) { return b.start - a.start; });     // latest first, so earlier cuts are not affected
    var report = { clips: 0, events: 0, inside: 0, locked: 0, cut: 0 };
    app.store.commit('Ripple delete ' + list.length + ' clip(s)', function (pp) {
      var withEvents = pp.audio.rippleEvents !== false, scopeTrack = pp.audio.rippleScope === 'track';
      list.forEach(function (c0) {
        var c = C.byId(pp, c0.id);
        if (!c) return;
        var a = c.start, b = C.end(pp, c), d = b - a, music = C.isMusic(pp, c);
        pp.audio.clips.splice(pp.audio.clips.indexOf(c), 1);
        report.cut += d;
        pp.audio.clips.forEach(function (o) {
          if (C.isMusic(pp, o) !== music) return;             // music and narration never drag each other
          if (scopeTrack && o.trackId !== c.trackId) return;
          if (o.start < b - EPS) return;
          if (AE.isLocked(pp, o)) { report.locked++; return; }
          o.start = Math.max(0, o.start - d); report.clips++;
        });
        if (!music && withEvents) pp.takes.forEach(function (tk) {
          tk.events.forEach(function (e) {
            if (e.t >= b - EPS) { e.t = Math.max(0, e.t - d); report.events++; }
            else if (e.t > a + EPS) { e.t = a; report.inside++; }      // inside the removed part: kept, parked at the cut
          });
        });
      });
    }, { structural: true });
    app.sel.clear();
    var msg = 'Ripple delete: ' + U.round(report.cut, 2) + ' s removed, ' + report.clips + ' later clip(s) moved earlier';
    if (p.audio.rippleEvents !== false) msg += ', ' + report.events + ' recorded action(s) moved with them (all takes)';
    if (report.inside) msg += '. ' + report.inside + ' action(s) that were inside the removed part now sit at the cut - check them';
    if (report.locked) msg += '. ' + report.locked + ' locked clip(s) did not move';
    TBE.log(report.inside || report.locked ? 'warn' : 'ok', msg + '.');
    app.toast(msg + '.', 5200);
  };

  /* ---------- copy / paste / duplicate ---------- */
  var board = null;
  AE.copy = function (app) {
    var list = AE.selectedClips(app);
    if (!list.length) return false;
    var t0 = Math.min.apply(null, list.map(function (c) { return c.start; }));
    board = list.map(function (c) { var x = U.clone(c); x.rel = c.start - t0; return x; });
    app.toast(list.length + ' clip(s) copied - Ctrl+V pastes them at the playhead.');
    return true;
  };
  AE.hasBoard = function () { return !!(board && board.length); };
  AE.paste = function (app, at) {
    if (!board || !board.length) return false;
    var p = app.store.project, T = snapT(p, at != null ? at : app.transport.now()), ids = [];
    app.store.commit('Paste ' + board.length + ' clip(s)', function (pp) {
      board.forEach(function (x) {
        var c = U.clone(x); delete c.rel;
        c.id = U.uid('clip'); c.start = Math.max(0, T + x.rel); c.locked = false;
        if (!trackOf(pp, c.trackId)) c.trackId = AE.ensureTrack(pp, C.isMusic(pp, x) ? 'music' : 'narration').id;
        if (!pp.media[c.mediaId]) return;
        pp.audio.clips.push(c); ids.push(c.id);
      });
    }, { structural: true });
    app.sel.set('clip', ids);
    return true;
  };
  AE.duplicate = function (app) {
    var list = AE.selectedClips(app), p = app.store.project;
    if (!list.length) return;
    var t0 = Math.min.apply(null, list.map(function (c) { return c.start; })), t1 = Math.max.apply(null, list.map(function (c) { return C.end(p, c); }));
    var ids = [];
    app.store.commit('Duplicate ' + list.length + ' clip(s)', function (pp) {
      list.forEach(function (c0) { var c = U.clone(c0); c.id = U.uid('clip'); c.start = c0.start + (t1 - t0); c.name = nextName(pp, c0.name); c.locked = false; pp.audio.clips.push(c); ids.push(c.id); });
    }, { structural: true });
    app.sel.set('clip', ids);
  };

  /* ---------- simple setters on the selection ---------- */
  AE.setOnSelection = function (app, label, fn, opts) {
    var ids = app.sel.kind === 'clip' ? app.sel.ids.slice() : [];
    if (!ids.length) return;
    app.store.commit(label, function (pp) { ids.forEach(function (id) { var c = C.byId(pp, id); if (c) fn(c, pp); }); }, Object.assign({ structural: true }, opts || {}));
  };
  AE.moveToTrack = function (app, ids, trackId) {
    var p = app.store.project, tr = trackOf(p, trackId);
    if (!tr) return;
    app.store.commit('Move clip(s) to ' + tr.name, function (pp) {
      ids.forEach(function (id) {
        var c = C.byId(pp, id);
        if (!c || AE.isLocked(pp, c) || C.isMusic(pp, c) !== (tr.kind === 'music')) return;
        c.trackId = trackId;
      });
    }, { structural: true });
  };

  /* ---------- music ---------- */
  AE.importMusic = function (app, files) {
    return TBE.io.importFiles(app, files).then(function (res) { return AE.addImported(app, res, 'music'); });
  };

  /* ---------- export the edited audio as WAV (for DaVinci Resolve) ---------- */
  AE.exportAudio = function (app, which) {
    var p = app.store.project, tr = app.transport;
    var wantN = which !== 'music', wantM = which !== 'narration';
    if (wantM && !p.audio.music.enabled) {
      if (which === 'music') { TBE.log('warn', 'Music is switched off - turn "Music on" first to export it.'); return Promise.resolve(); }
      TBE.log('warn', 'Music is switched off, so the mix contains narration only.');
    }
    var plan = TBE.clips.plan(p, { narration: wantN, music: wantM });
    if (!plan.length) { TBE.log('warn', 'Nothing to export - no audible ' + (which === 'music' ? 'music' : which === 'narration' ? 'narration' : 'audio') + ' clips.'); return Promise.resolve(); }
    TBE.log('info', 'Rendering ' + which + ' (' + U.round(tr.length(), 1) + ' s)...');
    app.setProgress('Rendering audio', 0.1);
    return tr.prepareAudio().then(function () {
      // render at the rate the files were decoded at (your sound card's rate, usually 48 kHz): no resampling
      return TBE.audio.renderMix(p, tr.engine.buffers, { narration: wantN, music: wantM, from: 0, to: tr.length(), sampleRate: tr.engine.ctx ? tr.engine.ctx.sampleRate : 48000 });
    }).then(function (r) {
      app.setProgress(null);
      var name = U.slug(p.name) + '_' + which + '_' + (r.buffer.sampleRate % 1000 ? (r.buffer.sampleRate / 1000).toFixed(1).replace('.', 'k') : (r.buffer.sampleRate / 1000) + 'k') + '.wav';
      U.download(r.wav, name);
      TBE.log('ok', 'Exported ' + name + ' - it starts at 00:00:00 of the briefing timeline, so it lines up with your stage recording in Resolve.');
    }, function (e) { app.setProgress(null); TBE.log('error', 'Audio export failed: ' + (e.message || e)); });
  };
})(window);
