/* =============================================================================
   DIRECTOR CONTROL PANEL - main wiring
   modes (Edit / Director / Live), recording, replay, keyboard, autosave,
   sync with the clean stage window, project operations.
   ============================================================================= */
(function () {
  'use strict';
  var TBE = window.TBE, U = TBE.util, S = TBE.schema, h = U.h;
  var app = TBE.app = new U.Emitter();
  app.store = new TBE.Store();
  app.sel = new TBE.Selection();
  app.transport = new TBE.Transport(app);
  app.link = new TBE.Link('controller');
  app.actions = TBE.actions;
  app.mode = 'edit'; app.recording = false;
  app.transient = []; app.transientRev = 0;
  app.live = { t0: performance.now() };
  app.shortcuts = {};
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- clocks & effective events ---------- */
  app.liveNow = function () { return (performance.now() - app.live.t0) / 1000; };
  var evCache = { key: '', arr: [] };
  app.effectiveEvents = function () {
    var p = app.store.project, key = app.store.rev + ':' + app.transientRev + ':' + app.mode;
    if (evCache.key !== key) {
      evCache.key = key;
      evCache.arr = app.mode === 'live' ? app.transient.slice() : S.activeTake(p).events.concat(app.transient);
      evCache.rev = (evCache.rev || 0) + 1;
    }
    return evCache.arr;
  };
  app.addTransient = function (evs) {
    app.transient = app.transient.concat(evs); app.transientRev++;
    sendOverlay(); invalidate('timeline');
  };
  app.clearTransient = function (resetLive) {
    var had = app.transient.length;
    app.transient = []; app.transientRev++;
    if (resetLive && app.mode === 'live') app.live.t0 = performance.now();
    sendOverlay(); sendClock();
    if (had) invalidate('timeline');
    if (resetLive && app.mode === 'live') app.toast('Live state reset.');
  };

  /* ---------- modes ---------- */
  app.setMode = function (m) {
    if (m === app.mode) return;
    if (app.recording) app.setRecording(false);
    app.mode = m;
    app.transient = []; app.transientRev++;
    if (m === 'live') app.live.t0 = performance.now();
    document.body.classList.remove('mode-edit', 'mode-director', 'mode-live');
    document.body.classList.add('mode-' + m);
    document.querySelectorAll('#modes button').forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
    sendOverlay(); sendClock();
    invalidate('deck', 'timeline', 'inspector');
    app.updateModeHint();
    TBE.log('info', { edit: 'EDIT mode: build, and place cues at the playhead.', director: 'DIRECTOR mode: press PLAY or ● REC and direct over your narration.', live: 'LIVE mode: buttons act immediately, nothing is recorded.' }[m]);
  };
  app.updateModeHint = function () {
    var txt = { edit: 'EDIT', director: app.recording ? '● RECORDING' : 'DIRECTOR (rehearsal - press REC to record)', live: 'LIVE - not recorded' }[app.mode];
    if (app.preview && app.preview.cameraOverride) txt += '  ·  CAMERA OVERRIDE (preview only)';
    else if ($('optFlat').checked) txt += '  ·  FLAT EDIT CAMERA';
    $('modeHint').textContent = txt;
  };
  app.setRecording = function (on) {
    app.recording = on;
    document.body.classList.toggle('recording', on);
    invalidate('deck');
    app.updateModeHint();
  };
  app.togglePlay = function () {
    if (!app.transport.playing && app.mode === 'director' && !app.recording) app.clearTransient(false);
    app.transport.toggle();
  };
  app.stop = function () {
    app.transport.pause();
    if (app.recording) { app.setRecording(false); TBE.log('ok', 'Recording stopped. Press REPLAY TAKE to watch it.'); }
  };
  app.toggleRecord = function () {
    if (app.mode !== 'director') app.setMode('director');
    if (!app.recording) {
      app.clearTransient(false);
      app.setRecording(true);
      if (!app.transport.playing) {
        var pre = app.store.project.settings.preroll || 0;
        app.transport.play(Math.max(0, app.transport.pos - pre));
      }
      TBE.log('info', 'Recording into "' + S.activeTake(app.store.project).name + '". Press a deck button or key to record it. F8 / REC again pauses recording, STOP ends it.');
    } else { app.setRecording(false); TBE.log('info', 'Recording paused - playback continues. Presses are now rehearsal only.'); }
  };
  app.replay = function () {
    if (app.recording) app.setRecording(false);
    if (app.mode === 'live') app.setMode('director');
    app.clearTransient(false);
    var t0 = app.transport.loop.on ? app.transport.loop.a : 0;
    app.transport.seek(t0);
    app.transport.play(t0);
  };

  /* ---------- small helpers for the UI modules ---------- */
  app.toast = function (m) { TBE.dialogs.toast(m); };
  app.flashControl = function (id) { if (app.deck) app.deck.flash(id); };
  app.pickFiles = function (accept, multiple) {
    return new Promise(function (resolve) {
      var inp = $('fileInput');
      inp.value = ''; inp.accept = accept || ''; inp.multiple = !!multiple;
      inp.onchange = function () { resolve(Array.prototype.slice.call(inp.files || [])); };
      inp.click();
    });
  };
  app.setProgress = function (label, p) {
    var el = $('statusInfo');
    el.textContent = label ? label + ' ' + Math.round((p || 0) * 100) + '%' : '';
  };
  app.saveShortcuts = function () { TBE.Storage.setMeta('shortcuts', app.shortcuts); invalidate('deck'); };

  /* ---------- render scheduling (at most once per frame) ---------- */
  var dirty = {}, lastChange = {};
  function invalidate() { for (var i = 0; i < arguments.length; i++) dirty[arguments[i]] = true; }
  app.invalidate = invalidate;
  function flushRenders() {
    if (dirty.preview) { app.preview.setProject(app.store.project); }
    if (dirty.panels) app.panels.render();
    if (dirty.inspector) app.inspector.render();
    if (dirty.deck) app.deck.render();
    if (dirty.timeline) app.timeline.render();
    dirty = {};
  }

  /* ---------- store changes ---------- */
  app.store.on('change', function (info) {
    var p = app.store.project;
    app.sel.prune(p);
    // live drags (preview move / resize, timeline chip / clip drags) update their own DOM; the timeline and the
    // layer tree are rebuilt once when the drag ends (phase 8: rebuilding them on every pointer move was the
    // main cost of dragging in long projects)
    var live = info.live || info.source === 'preview';
    invalidate('preview', 'deck');
    if (!live) invalidate('timeline');
    if (!(info.source === 'inspector' && !info.rerender)) invalidate('inspector');
    if (!live && !(info.source === 'inspector' && $('left').contains(document.activeElement))) invalidate('panels');
    lastChange = info;
    $('projName').textContent = p.name;
    document.title = p.name + ' - Tactical Briefing Engine';
    $('btnUndo').title = app.store.undoLabel() ? 'Undo: ' + app.store.undoLabel() + ' (Ctrl+Z)' : 'Nothing to undo';
    $('btnRedo').title = app.store.redoLabel() ? 'Redo: ' + app.store.redoLabel() + ' (Ctrl+Y)' : 'Nothing to redo';
    if (info.source !== 'load') scheduleSave();
    sendProject();
    app.transport.audioChanged();      // decodes new files; re-schedules audio if clips changed while playing
  });
  app.sel.on('change', function () { invalidate('inspector', 'panels', 'timeline'); });

  /* ---------- autosave ---------- */
  var saveTimer = null;
  /* Phase 8 data safety:
     - savedRev: the store revision that is safely in the database (the top bar shows the truth)
     - emergency copy: when the tab closes / hides with unsaved changes, a synchronous copy goes to
       localStorage; the next start offers it if it is newer than the saved project
     - restore points: every 5 minutes of editing (and when a project is opened) an earlier version is
       kept (Project tab > Restore points), so even a saved mistake can be taken back after a reload
     - read-only: when another tab takes over, this tab stops saving instead of overwriting it */
  var savedRev = -1, saving = null, lastPoint = 0, EMERGENCY = 'tbe-emergency-copy';
  app.readOnly = null;
  function setSaveState(txt, cls, tip) {
    var el = $('saveState'); el.className = cls || ''; el.textContent = txt; el.title = tip || '';
  }
  function scheduleSave() {
    if (app.readOnly) return;
    setSaveState('● unsaved changes', 'dirty', 'Saving in a moment…');
    // while playing / recording, save a little later so a big project's save never stutters the picture
    clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, app.transport.playing ? 3000 : 800);
  }
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = null;
    var p = app.store.project;
    if (!p) return Promise.resolve();
    if (app.readOnly) return Promise.resolve();
    var rev = app.store.rev;
    if (rev === savedRev) return saving || Promise.resolve();
    setSaveState('saving…', 'dirty');
    saving = TBE.Storage.saveProject(p).then(function () {
      if (app.store.project !== p || app.store.rev !== rev) { saving = null; if (app.store.project === p) scheduleSave(); return; }
      savedRev = rev; saving = null;
      TBE.Storage.setMeta('lastProjectId', p.id);
      try { localStorage.removeItem(EMERGENCY); } catch (e) { /* no localStorage */ }
      setSaveState('✓ saved ' + new Date().toLocaleTimeString(), 'ok', 'Everything is saved in this browser. For a real backup use Project › Export package (.zip).');
      if (Date.now() - lastPoint > 5 * 60 * 1000) { lastPoint = Date.now(); TBE.Storage.addRestorePoint(p, 'Autosave').catch(function () { /* optional */ }); }
    }, function (e) {
      saving = null;
      setSaveState('⚠ SAVE FAILED', 'err', e.message);
      TBE.log('error', 'Autosave failed: ' + e.message + (TBE.Storage.isQuota(e) ? '' : ' Export a package (Project tab) to be safe.'), TBE.errDetail(e.cause || e));
    });
    return saving;
  }
  app.saveNow = saveNow;
  app.isSaved = function () { return app.store.rev === savedRev; };
  /* synchronous emergency copy (IndexedDB writes may not finish while a tab closes) */
  function emergencyCopy() {
    var p = app.store.project;
    if (!p || app.readOnly || app.store.rev === savedRev) return;
    try { localStorage.setItem(EMERGENCY, JSON.stringify({ id: p.id, name: p.name, time: new Date().toISOString(), data: p })); } catch (e) { /* too big or blocked: the IndexedDB save below may still finish */ }
  }
  window.addEventListener('beforeunload', function (e) {
    if (app.store.rev !== savedRev && !app.readOnly) { emergencyCopy(); saveNow(); }
    if (TBE.exporter && TBE.exporter.busy) { e.preventDefault(); e.returnValue = 'A frame export is running.'; return e.returnValue; }
  });
  window.addEventListener('pagehide', function () { if (app.store.rev !== savedRev) { emergencyCopy(); saveNow(); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden && app.store.rev !== savedRev) { emergencyCopy(); saveNow(); } });
  /* at start: is there an emergency copy that is newer than what was saved? */
  function checkEmergency(saved) {
    var raw = null;
    try { raw = localStorage.getItem(EMERGENCY); } catch (e) { return Promise.resolve(saved); }
    if (!raw) return Promise.resolve(saved);
    var em = null;
    try { em = JSON.parse(raw); } catch (e) { localStorage.removeItem(EMERGENCY); return Promise.resolve(saved); }
    var savedSame = saved && em.data && saved.id === em.data.id;
    var newer = em.data && (!savedSame || !saved.modified || new Date(em.time) > new Date(saved.modified));
    if (!newer) { localStorage.removeItem(EMERGENCY); return Promise.resolve(saved); }
    return TBE.Storage.loadProject(em.data.id).then(function (dbCopy) {
      if (dbCopy && dbCopy.modified && new Date(dbCopy.modified) >= new Date(em.time)) { localStorage.removeItem(EMERGENCY); return saved; }
      return new Promise(function (resolve) {
        TBE.dialogs.modal('Unsaved changes found', [
          h('p', ['The briefing "', h('b', em.name), '" was closed before its last changes were saved (' + new Date(em.time).toLocaleString() + ').']),
          h('p', 'Use the newer version? The older saved version is kept as a restore point either way (Project tab › Restore points).')
        ], [{ label: 'Keep the saved version', value: 'old' }, { label: 'Use the newer version', primary: true, value: 'new' }], {
          keepEsc: true,
          onClose: function (v) {
            localStorage.removeItem(EMERGENCY);
            var keep = dbCopy ? TBE.Storage.addRestorePoint(dbCopy, 'Before recovery') : Promise.resolve();
            em.data.__recovered = true;
            if (v === 'new') keep.then(function () { return TBE.Storage.addRestorePoint(em.data, 'Recovered unsaved changes'); }).then(function () { resolve(em.data); }, function () { resolve(em.data); });
            else keep.then(function () { return TBE.Storage.addRestorePoint(em.data, 'Unsaved changes (not used)'); }).then(function () { resolve(saved || dbCopy); }, function () { resolve(saved || dbCopy); });
          }
        });
      });
    });
  }

  /* ---------- sync with the stage window ---------- */
  var sendProject = U.debounce(function () { app.link.send('project', app.store.project); }, 60);
  function sendOverlay() { app.link.send('overlay', { mode: app.mode === 'live' ? 'live' : 'take', transient: app.transient }); }
  function clockPayload() {
    var tr = app.transport, wall = performance.timeOrigin + performance.now();
    if (app.mode === 'live') return { running: true, t: app.liveNow(), audioT: tr.now(), audioRunning: tr.playing, wall: wall, rate: 1 };
    return { running: tr.playing, t: tr.now(), audioT: tr.now(), audioRunning: tr.playing, wall: wall, rate: 1, end: tr.length() };
  }
  function sendClock() { app.link.send('clock', clockPayload()); }
  app.sendClock = sendClock;
  app.transport.on('state', function () { sendClock(); invalidate('deck'); });
  app.transport.on('seek', function () { if (app.mode !== 'live' && app.transient.length) app.clearTransient(false); sendClock(); });
  app.transport.on('ended', function () { if (app.recording) { app.setRecording(false); TBE.log('ok', 'End of the timeline - recording stopped.'); } });
  app.transport.on('decoded', function () { invalidate('timeline'); });
  app.link.on('hello', function () { app.link.send('project', app.store.project); sendOverlay(); sendClock(); });
  var stageSeen = 0;
  app.stageConnected = function () { return !!stageSeen && Date.now() - stageSeen < 6000; };
  app.link.on('stage-status', function (st) {
    stageSeen = Date.now(); app.stageLast = st;
    var el = $('stageState');
    el.classList.add('on');
    // 1.1: the window's real pixels (CSS size x display scaling); exact = one of the output sizes
    var d = st.dpr || 1, pw = Math.round(st.w * d), ph = Math.round(st.h * d);
    var match = TBE.RESOLUTIONS.filter(function (rh) { var o = TBE.outSize(rh); return o.w === pw && o.h === ph; })[0];
    var clipped = st.exact && st.outW && (st.w < st.outW || st.h < st.outH);
    el.textContent = 'STAGE: ' + pw + '×' + ph + (clipped ? ' (TOO SMALL)' : match ? '' : ' (scaled)') + ' · ' + (st.fps ? st.fps + ' fps' : 'starting');
    el.title = clipped ? 'The exact ' + st.outW + 'x' + st.outH + ' stage does not fit on this screen (' + (st.screenW || '?') + 'x' + (st.screenH || '?') + ') - OBS would record only part of it. For that size, export PNG frames (Export tab).'
      : match ? 'Stage window shows exactly ' + pw + 'x' + ph + ' pixels - the picture is drawn at that resolution (design canvas 1920x1080).'
        : 'The stage window is ' + pw + 'x' + ph + ' pixels - it scales the 1920x1080 briefing to fit. For pixel-exact capture use fullscreen on a screen of the output size, or "Open stage (exact size)" in the Export tab.';
  });
  setInterval(function () {
    if (stageSeen && Date.now() - stageSeen > 6000) { var el = $('stageState'); el.classList.remove('on'); el.textContent = 'STAGE: CLOSED'; stageSeen = 0; }
    if (app.transport.playing || app.mode === 'live') sendClock();
  }, 500);
  app.link.on('key', function (k) { handleKey(k, true); });
  /* two control panels at once would overwrite each other's autosave and both drive the stage:
     the newer tab asks; if you continue there, the other tab stops saving (read-only) */
  app.link.on('peer-hello', function () { if (!app.readOnly) app.link.send('peer-here', { name: app.store.project ? app.store.project.name : '' }); });
  var peerAsked = false;
  app.link.on('peer-here', function (info) {
    if (peerAsked || app.readOnly) return;
    peerAsked = true;
    TBE.dialogs.modal('The engine is already open', [
      h('p', ['Another Director Control Panel is open in this browser' + (info && info.name ? ' (editing "' + info.name + '")' : '') + '.']),
      h('p', 'Two panels overwrite each other\'s autosave. Continue here and the other tab stops saving (it shows a red notice), or close this tab.')
    ], [{ label: 'Close this tab', value: 'close' }, { label: 'Continue in this tab', primary: true, value: 'here' }], {
      keepEsc: true,
      onClose: function (v) {
        if (v === 'here') {
          // the other tab saves what it has, then this tab reloads the project from storage (nothing is lost)
          var id = app.store.project.id, done = false;
          var reload = function () { if (done) return; done = true; TBE.Storage.loadProject(id).then(function (p) { if (p) loadProject(p, 'This tab now saves. The latest saved version was loaded.', true); }); };
          app.link.once('peer-saved', reload);
          setTimeout(reload, 3000);
          app.link.send('peer-takeover', {});
          return;
        }
        app.setReadOnly('You chose to keep working in the other tab. This tab does not save anything.');
        try { window.close(); } catch (e) { /* not allowed for tabs the user opened */ }
      }
    });
  });
  app.link.on('peer-takeover', function () {
    var finish = function () { app.link.send('peer-saved', {}); app.setReadOnly('The engine was opened in another tab and continues there. Your changes were saved first; this tab no longer saves, so nothing gets overwritten. Close it, or reload it to continue here.'); };
    if (app.store.rev !== savedRev && !app.readOnly) saveNow().then(finish, finish); else finish();
  });
  app.setReadOnly = function (why) {
    if (app.readOnly) return;
    clearTimeout(saveTimer); saveTimer = null;
    app.readOnly = why;
    app.transport.pause();
    document.body.classList.add('read-only');
    setSaveState('⛔ NOT SAVING', 'err', why);
    var bar = h('div#readOnlyBar', [h('b', 'NOT SAVING · '), why, ' ', h('button.btn.small', { on: { click: function () { location.reload(); } } }, 'Reload to continue here')]);
    document.body.appendChild(bar);
    TBE.log('warn', why);
  };
  setTimeout(function () { app.link.send('peer-hello', {}); }, 1500);

  /* ---------- keyboard ---------- */
  var clipboard = null;
  function handleKey(k, fromStage) {
    var mod = k.ctrl;
    if (mod && k.code === 'KeyZ') { k.shift ? app.store.redo() : app.store.undo(); return true; }
    if (mod && k.code === 'KeyY') { app.store.redo(); return true; }
    if (mod && k.code === 'KeyS') { saveNow(); app.toast('Saved.'); return true; }
    if (!fromStage && document.querySelector('.modal-back')) return false;
    if (mod && k.code === 'KeyD') { app.duplicateSelection(); return true; }
    if (mod && k.code === 'KeyC') { if (app.sel.kind === 'clip') { if (TBE.audioEdit.copy(app)) app.lastCopy = 'clips'; } else if (app.sel.kind === 'element') app.copyElements(); else if (copyEvents()) app.lastCopy = 'events'; return true; }
    if (mod && k.code === 'KeyV') { if (app.lastCopy === 'clips') TBE.audioEdit.paste(app); else if (app.lastCopy === 'events') pasteEvents(); else app.pasteElements(); return true; }
    if (mod && k.code === 'KeyG') { if (app.sel.kind === 'element') { if (k.shift) app.ungroupElements(); else app.groupElements(); } else app.groupEvents(!k.shift); return true; }
    if ((k.code === 'Delete' || k.code === 'Backspace') && app.sel.kind && !k.shift) { app.deleteSelection(); return true; }
    if (k.code === 'ArrowLeft' || k.code === 'ArrowRight') {
      var dir = k.code === 'ArrowLeft' ? -1 : 1, fps = app.store.project.settings.fps;
      if (k.alt && app.sel.kind === 'event') app.store.commit('Nudge events', function (pp) { S.activeTake(pp).events.forEach(function (e) { if (app.sel.has(e.id)) e.t = Math.max(0, U.snap(e.t + dir / fps, fps)); }); }, { coalesce: 'nudge' });
      else if (app.mode !== 'live') app.transport.seek(app.transport.now() + dir * (k.shift ? 1 : 1 / fps));
      return true;
    }
    return TBE.actions.handleKey(app, k);
  }
  document.addEventListener('keydown', function (e) {
    var typing = U.isTyping(document.activeElement), mod = e.ctrlKey || e.metaKey;
    if (typing) {
      if (e.key === 'Escape') document.activeElement.blur();
      if (mod && e.code === 'KeyS') { e.preventDefault(); saveNow(); }
      return;
    }
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    var k = { code: e.code, key: e.key, shift: e.shiftKey, ctrl: mod, alt: e.altKey, age: Math.max(0, performance.now() - e.timeStamp) };
    if (handleKey(k, false)) e.preventDefault();
  });
  function copyEvents() {
    if (app.sel.kind !== 'event') return false;
    var evs = S.activeTake(app.store.project).events.filter(function (e) { return app.sel.has(e.id); });
    if (!evs.length) return false;
    var t0 = Math.min.apply(null, evs.map(function (e) { return e.t; }));
    clipboard = evs.map(function (e) { var c = U.clone(e); c.t -= t0; return c; });
    app.toast(evs.length + ' event(s) copied - Ctrl+V pastes them at the playhead.');
    return true;
  }
  function pasteEvents() {
    if (!clipboard || app.mode === 'live') return;
    var at = app.transport.now(), fps = app.store.project.settings.fps, ids = [];
    app.store.commit('Paste ' + clipboard.length + ' event(s)', function (pp) {
      clipboard.forEach(function (e) { var c = U.clone(e); c.id = U.uid('ev'); c.t = U.snap(at + e.t, fps); c.src = 'manual'; ids.push(c.id); S.activeTake(pp).events.push(c); });
    });
    app.sel.set('event', ids);
  }

  /* ---------- group / ungroup timeline events (a group moves and is selected as one) ---------- */
  app.groupEvents = function (on) {
    if (app.sel.kind !== 'event' || (on && app.sel.ids.length < 2)) { app.toast(on ? 'Select two or more events, then Ctrl+G.' : 'Select a grouped event, then Ctrl+Shift+G.'); return; }
    var ids = app.sel.ids.slice(), b = U.uid('b');
    app.store.commit(on ? 'Group ' + ids.length + ' events' : 'Ungroup events', function (pp) { S.activeTake(pp).events.forEach(function (e) { if (ids.indexOf(e.id) >= 0) { if (on) e.batch = b; else delete e.batch; } }); });
    app.toast(on ? 'Grouped - clicking one selects the whole group (Alt+click picks a single event).' : 'Ungrouped.');
  };

  /* ---------- element groups (phase 6) ----------
     A group is an element of type 'group' in a scene. Members keep their parent (scene or map),
     coordinates, ids and timeline events and only point to it (el.groupId). */
  app.groupElements = function () {
    var p = app.store.project;
    var els = app.sel.kind === 'element' ? app.sel.ids.map(function (id) { return S.find(p, id); }).filter(function (e) { return e && e.type !== 'scene' && e.type !== 'group'; }) : [];
    if (!els.length) { app.toast('Select the elements to group first (Shift+click in the preview or the Scenes tab).'); return null; }
    var scene = S.sceneOf(p, els[0]) || pickScene(p);
    var g = S.newElement('group', { parentId: scene.id, name: 'Group ' + (p.elements.filter(function (e) { return e.type === 'group'; }).length + 1), startVisible: true });
    var ids = els.map(function (e) { return e.id; });
    app.store.commit('Group ' + ids.length + ' element(s)', function (pp) {
      var first = pp.elements.indexOf(S.find(pp, ids[0]));
      pp.elements.splice(Math.max(0, first), 0, g);
      ids.forEach(function (id) { var x = S.find(pp, id); if (x) x.groupId = g.id; });
    });
    app.sel.set('element', ids);
    app.toast('Grouped. Clicking a member selects the whole group; Alt+click picks one member. Ctrl+Shift+G ungroups.');
    return g;
  };
  app.ungroupElements = function (groupIds) {
    var p = app.store.project, gids = {};
    (groupIds || (app.sel.kind === 'element' ? app.sel.ids : [])).forEach(function (id) { var e = S.find(p, id); if (!e) return; if (e.type === 'group') gids[e.id] = 1; else if (e.groupId) gids[e.groupId] = 1; });
    var list = Object.keys(gids);
    if (!list.length) { app.toast('Select a group (or one of its members) to ungroup.'); return; }
    var lost = 0;
    p.takes.forEach(function (t) { t.events.forEach(function (e) { if (gids[e.target]) lost++; }); });
    app.store.commit('Ungroup', function (pp) {
      pp.elements.forEach(function (e) { if (gids[e.groupId]) e.groupId = null; });
      pp.elements = pp.elements.filter(function (e) { return !gids[e.id]; });
      pp.takes.forEach(function (t) { t.events = t.events.filter(function (e) { return !gids[e.target]; }); });
      pp.deck.cues.forEach(function (c) { c.actions = c.actions.filter(function (a) { return !gids[a.target]; }); });
    });
    app.sel.clear();
    app.toast('Ungrouped.' + (lost ? ' ' + lost + ' timeline event(s) of the group were removed (Ctrl+Z restores them).' : ''));
  };
  /* elements directly in a scene -> another scene (their own children, events and groups come along) */
  app.moveToScene = function (ids, sceneId) {
    var p = app.store.project, sc = S.find(p, sceneId);
    if (!sc || sc.type !== 'scene') return;
    app.store.commit('Move ' + ids.length + ' element(s) to "' + sc.name + '"', function (pp) {
      ids.forEach(function (id) { var x = S.find(pp, id), par = x ? S.find(pp, x.parentId) : null; if (x && par && par.type === 'scene') x.parentId = sceneId; });
    });
    app.toast('Moved to "' + sc.name + '". They now appear and disappear with that scene.');
  };

  /* ---------- copy elements into another project (browser-wide clipboard, media stays by id) ---------- */
  app.copyElements = function () {
    var p = app.store.project, ids = app.sel.kind === 'element' ? app.sel.ids.slice() : [];
    if (!ids.length) { app.toast('Select elements first.'); return; }
    var all = [], seen = {};
    var withMembers = [];
    ids.forEach(function (id) { withMembers.push(id); var e = S.find(p, id); if (e && e.type === 'group') p.elements.forEach(function (m) { if (m.groupId === id) withMembers.push(m.id); }); });
    withMembers.forEach(function (id) { [S.find(p, id)].concat(S.descendants(p, id)).forEach(function (e) { if (e && !seen[e.id]) { seen[e.id] = 1; all.push(U.clone(e)); } }); });
    var media = {};
    all.forEach(function (e) { if (e.mediaId && p.media[e.mediaId]) media[e.mediaId] = U.clone(p.media[e.mediaId]); });
    var board = { from: p.id, roots: ids, elements: all, media: media, at: Date.now() };
    app.elementBoard = board; app.lastCopy = 'elements';
    TBE.Storage.setMeta('elementClipboard', board).catch(function () {});
    app.toast(all.length + ' element(s) copied - Ctrl+V pastes them here or in any other project of this browser.');
  };
  app.pasteElements = function () {
    var take = function (board) {
      if (!board || !board.elements || !board.elements.length) { app.toast('Nothing copied yet.'); return; }
      var p = app.store.project, map = {}, fresh = [], scene = pickScene(p);
      var clones = board.elements.map(function (e) { var c = U.clone(e); map[e.id] = c.id = U.uid(e.type === 'scene' ? 'scn' : 'el'); return c; });
      clones.forEach(function (c, i) {
        var orig = board.elements[i];
        if (map[orig.parentId]) c.parentId = map[orig.parentId];
        else if (c.type !== 'scene') { c.parentId = scene.id; if (S.find(p, orig.parentId) && orig.parentId) c.parentId = orig.parentId; if (board.from === p.id && c.points) c.points = c.points.map(function (q) { return c.type === 'outline' ? q : [q[0] + 40, q[1] + 40]; }); else if (board.from === p.id && c.type !== 'link') { c.x += 40; c.y += 40; } }
        if (c.type === 'link') ['from', 'to'].forEach(function (k) { if (c[k].id) c[k].id = map[c[k].id] || (S.find(p, c[k].id) ? c[k].id : null); });
        if (c.groupId) c.groupId = map[c.groupId] || (S.find(p, c.groupId) ? c.groupId : null);
        if (c.type === 'group' && !map[orig.parentId]) c.parentId = scene.id;
        if (board.roots.indexOf(orig.id) >= 0) fresh.push(c.id);
      });
      app.store.commit('Paste ' + clones.length + ' element(s)', function (pp) {
        Object.keys(board.media || {}).forEach(function (id) { if (!pp.media[id]) pp.media[id] = U.clone(board.media[id]); });
        clones.forEach(function (c) { pp.elements.push(c); });
      });
      app.sel.set('element', fresh);
      TBE.log('ok', 'Pasted ' + clones.length + ' element(s).' + (board.from !== p.id ? ' Their pictures / videos come from the same browser storage - if one shows MEDIA MISSING, re-import it.' : ''));
    };
    if (app.elementBoard) take(app.elementBoard);
    else TBE.Storage.getMeta('elementClipboard').then(take, function () { app.toast('Nothing copied yet.'); });
  };

  /* ---------- elements ---------- */
  function pickScene(p) {
    var sel = app.sel.kind === 'element' ? S.find(p, app.sel.first()) : null;
    var sc = sel ? S.sceneOf(p, sel) : null;
    return sc || S.scenes(p).filter(function (s) { return s.enabled; })[0] || S.scenes(p)[0];
  }
  app.addScene = function () {
    var sc = S.newElement('scene', { name: 'Scene ' + (S.scenes(app.store.project).length + 1) });
    app.store.commit('Add scene', function (p) { p.elements.push(sc); });
    app.sel.set('element', [sc.id]);
  };
  app.addElement = function (type, over) {
    var p = app.store.project, scene = pickScene(p), parentId = scene.id;
    var sel = app.sel.kind === 'element' ? S.find(p, app.sel.first()) : null;
    if (type === 'marker' || type === 'arrow' || type === 'outline' || (over && over.intoMap)) {
      var map = sel && sel.type === 'map' ? sel : sel && S.find(p, sel.parentId) && S.find(p, sel.parentId).type === 'map' ? S.find(p, sel.parentId)
        : S.children(p, scene.id).filter(function (e) { return e.type === 'map'; })[0];
      if (map) parentId = map.id;
    }
    var el = S.newElement(type, Object.assign({ parentId: parentId }, over || {}));
    delete el.intoMap;
    if (type === 'link' && sel && app.sel.ids.length >= 2) {   // two elements selected: connect them
      el.from.id = app.sel.ids[0]; el.to.id = app.sel.ids[1];
      var a1 = S.find(p, app.sel.ids[0]), b1 = S.find(p, app.sel.ids[1]);
      el.name = 'Connection ' + (a1 ? a1.name : '') + ' → ' + (b1 ? b1.name : '');
    }
    // new elements in a HUD scene follow the placement of the selected element
    if (sel && sel.type !== 'scene' && S.sceneOf(p, sel) === scene && sel.space === 'screen' && parentId === scene.id && type !== 'map' && !(over && over.space)) el.space = 'screen';
    var count = p.elements.filter(function (e) { return e.type === type; }).length;
    if ((!over || !over.name) && !(type === 'link' && el.from.id)) el.name = S.TYPES[type].label + ' ' + (count + 1);
    // place it in the middle of the current view
    var parent = S.find(p, parentId);
    var M = parent.type === 'map' ? app.preview.R.matrixOf(parent) : el.space === 'screen' ? new DOMMatrix() : TBE.camera.matrix(app.preview.R.lastCam);
    var c = TBE.camera.unproject(M, 960, 540) || { x: 960, y: 540 };
    if (!over || over.x == null) {
      if (type === 'marker') { el.x = Math.round(c.x); el.y = Math.round(c.y); }
      else if (type === 'arrow') el.points = [[Math.round(c.x - 300), Math.round(c.y + 60)], [Math.round(c.x), Math.round(c.y - 80)], [Math.round(c.x + 300), Math.round(c.y + 20)]];
      else if (type === 'link') { var cw = TBE.camera.unproject(TBE.camera.matrix(app.preview.R.lastCam), 960, 540) || { x: 960, y: 540 }; el.from.x = Math.round(cw.x - 260); el.from.y = Math.round(cw.y - 60); el.to.x = Math.round(cw.x + 260); el.to.y = Math.round(cw.y + 60); }
      else if (el.space === 'screen' && type !== 'comms') { el.x = Math.round(960 - el.w / 2); el.y = Math.round(540 - el.h / 2); }
      else if (type !== 'comms') { el.x = Math.round(c.x - el.w / 2); el.y = Math.round(c.y - el.h / 2); }
    }
    app.store.commit('Add ' + S.TYPES[type].label.toLowerCase(), function (pp) { pp.elements.push(el); });
    app.sel.set('element', [el.id]);
    app.panels.show('layers');
    TBE.log('info', 'Added "' + el.name + '" to ' + (parent.type === 'map' ? 'the map' : '"' + scene.name + '"') + '. It is visible at its scene\'s start; switch off "Appears with its scene" to reveal it with a cue.');
    return el;
  };
  app.moveElement = function (id, dir) {
    app.store.commit('Reorder', function (p) {
      var el = S.find(p, id), arr = p.elements, i = arr.indexOf(el);
      var same = function (x) { return el.type === 'scene' ? x.type === 'scene' : x.parentId === el.parentId && x.type !== 'scene'; };
      var j = i;
      do { j += dir; } while (j >= 0 && j < arr.length && !same(arr[j]));
      if (j < 0 || j >= arr.length) return;
      arr.splice(i, 1); arr.splice(j, 0, el);
    });
  };
  app.deleteSelection = function (opts) {
    opts = opts || {};
    var p = app.store.project, k = app.sel.kind, ids = app.sel.ids.slice();
    if (!k || !ids.length) return;
    if (k === 'clip') { TBE.audioEdit.deleteClips(app, ids); return; }
    if (k === 'track') { TBE.audioEdit.deleteTrack(app, ids[0]); return; }
    if (k === 'element') {
      var all = {};
      ids.forEach(function (id) { all[id] = true; S.descendants(p, id).forEach(function (d) { all[d.id] = true; }); });
      var n = Object.keys(all).length;
      /* 1.0: big or far-reaching deletions ask first. Deleting an element also removes the events that
         refer to it in EVERY take - recorded Director takes are never changed without saying so. */
      var hits = function (e) { return (e.target && all[e.target]) || (e.p && e.p.frame && all[e.p.frame]); };
      var nScenes = Object.keys(all).filter(function (id) { var e = S.find(p, id); return e && e.type === 'scene'; }).length;
      var active = S.activeTake(p), evAll = 0, evRec = 0, takesHit = [];
      p.takes.forEach(function (tk) {
        var c = tk.events.filter(hits);
        if (!c.length) return;
        evAll += c.length; evRec += c.filter(function (e) { return e.src === 'director' || e.src === 'macro'; }).length;
        if (tk !== active || c.some(function (e) { return e.src === 'director' || e.src === 'macro'; })) takesHit.push(tk.name);
      });
      if (!opts.confirmed && (nScenes || n > 5 || evRec || takesHit.length)) {
        var lines = ['Delete ' + n + ' element' + (n === 1 ? '' : 's') + (nScenes ? ' (including ' + nScenes + ' scene' + (nScenes === 1 ? '' : 's') + ' with everything inside)' : '') + '?'];
        if (evAll) lines.push('This also removes ' + evAll + ' timeline event' + (evAll === 1 ? '' : 's') + ' that refer to them' + (evRec ? ' - ' + evRec + ' of them recorded in Director' : '') + (takesHit.length ? ', in the take' + (takesHit.length === 1 ? '' : 's') + ' "' + takesHit.join('", "') + '"' : '') + '.');
        lines.push('You can undo this with Ctrl+Z.');
        TBE.dialogs.confirm(lines.join('\n'), 'Delete').then(function (ok) { if (ok) app.deleteSelection({ confirmed: true }); });
        return;
      }
      // connections attached to a deleted element keep a free end where that element was (measured BEFORE deleting)
      var lastPos = {}, R = app.preview && app.preview.R, camM = R ? TBE.camera.matrix(R.lastCam) : null;
      Object.keys(all).forEach(function (id) {
        var el = S.find(p, id), shape = R && el ? R.screenShape(el) : null, q = null;
        if (shape && shape.length && camM) { var b = TBE.Renderer.bbox(shape); q = TBE.camera.unproject(camM, b.cx, b.cy); }
        if (!q && el && el.type !== 'scene') { var r = TBE.Evaluator.worldRect(p, el); if (r) q = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
        if (q) lastPos[id] = q;
      });
      app.store.commit('Delete ' + n + ' element(s)', function (pp) {
        pp.elements = pp.elements.filter(function (e) { return !all[e.id]; });
        pp.elements.forEach(function (e) { if (e.groupId && all[e.groupId]) e.groupId = null; });   // deleting a group keeps its members
        pp.takes.forEach(function (t) { t.events = t.events.filter(function (e) { return !(e.target && all[e.target]) && !(e.p && e.p.frame && all[e.p.frame]); }); });
        pp.deck.cues.forEach(function (c) { c.actions = c.actions.filter(function (a) { return !(a.target && all[a.target]) && !(a.p && a.p.frame && all[a.p.frame]); }); });
        pp.camera.presets.forEach(function (c) { if (c.frame && all[c.frame]) delete c.frame; });
        pp.elements.forEach(function (e) { if (e.type === 'link') ['from', 'to'].forEach(function (k) { if (e[k].id && all[e[k].id]) { var q = lastPos[e[k].id]; if (q) { e[k].x = Math.round(q.x); e[k].y = Math.round(q.y); } e[k].id = null; } }); });
        if (!S.scenes(pp).length) pp.elements.unshift(S.newElement('scene', { name: 'Scene 1', startVisible: true }));
      });
      app.toast('Deleted ' + n + ' element(s)' + (evAll ? ' and ' + evAll + ' event(s) that used them' : '') + '. Ctrl+Z to undo.');
    } else if (k === 'event') {
      app.store.commit('Delete ' + ids.length + ' event(s)', function (pp) { var tk = S.activeTake(pp); tk.events = tk.events.filter(function (e) { return ids.indexOf(e.id) < 0; }); });
    } else if (k === 'speaker') app.store.commit('Delete speaker', function (pp) { pp.speakers = pp.speakers.filter(function (s) { return ids.indexOf(s.id) < 0; }); });
    else if (k === 'cue') app.store.commit('Delete deck button', function (pp) { pp.deck.cues = pp.deck.cues.filter(function (c) { return ids.indexOf(c.id) < 0; }); });
    else if (k === 'preset') {
      if (p.camera.presets.length - ids.length < 1) { app.toast('Keep at least one camera preset.'); return; }
      app.store.commit('Delete camera preset', function (pp) { pp.camera.presets = pp.camera.presets.filter(function (c) { return ids.indexOf(c.id) < 0; }); });
    } else if (k === 'media') { app.deleteMedia(ids[0]); return; }
    app.sel.clear();
  };
  app.duplicateSelection = function () {
    var p = app.store.project, k = app.sel.kind, ids = app.sel.ids.slice(), fresh = [];
    if (k === 'clip') { TBE.audioEdit.duplicate(app); return; }
    if (k === 'element') {
      app.store.commit('Duplicate', function (pp) {
        ids.forEach(function (id) {
          var src = S.find(pp, id);
          if (!src) return;
          var map = {}, list = [src].concat(S.descendants(pp, id));
          if (src.type === 'group') pp.elements.forEach(function (m) { if (m.groupId === id) list = list.concat([m], S.descendants(pp, m.id)); });
          var clones = list.map(function (e) { var c = U.clone(e); map[e.id] = c.id = U.uid(e.type === 'scene' ? 'scn' : 'el'); return c; });
          clones.forEach(function (c, i) {
            if (i === 0) { c.name = src.name + ' copy'; if (c.points) c.points = c.points.map(function (q) { return [q[0] + 40, q[1] + 40]; }); else if (c.type !== 'scene') { c.x += 40; c.y += 40; } }
            else c.parentId = map[c.parentId] || c.parentId;
            if (c.type === 'link') ['from', 'to'].forEach(function (k) { if (c[k].id && map[c[k].id]) c[k].id = map[c[k].id]; });
            if (c.groupId && map[c.groupId]) c.groupId = map[c.groupId];
            if (src.type === 'group' && i > 0 && c.groupId === map[src.id] && c.points) c.points = c.points.map(function (q) { return c.type === 'outline' ? q : [q[0] + 40, q[1] + 40]; });
            else if (src.type === 'group' && i > 0 && c.groupId === map[src.id] && c.type !== 'link') { c.x += 40; c.y += 40; }
          });
          var at = pp.elements.indexOf(src);
          var last = list.reduce(function (m, e) { return Math.max(m, pp.elements.indexOf(e)); }, at);
          Array.prototype.splice.apply(pp.elements, [last + 1, 0].concat(clones));
          fresh.push(clones[0].id);
        });
      });
      app.sel.set('element', fresh);
    } else if (k === 'event') {
      app.store.commit('Duplicate events', function (pp) {
        var tk = S.activeTake(pp);
        tk.events.filter(function (e) { return ids.indexOf(e.id) >= 0; }).forEach(function (e) { var c = U.clone(e); c.id = U.uid('ev'); c.t = U.snap(e.t + 1, pp.settings.fps); c.src = 'manual'; tk.events.push(c); fresh.push(c.id); });
      });
      app.sel.set('event', fresh);
    }
  };
  app.addSpeaker = function () {
    var s = S.newSpeaker({ name: 'SPEAKER ' + (app.store.project.speakers.length + 1), callsign: 'SPK-' + (app.store.project.speakers.length + 1) });
    app.store.commit('Add speaker', function (p) { p.speakers.push(s); });
    app.sel.set('speaker', [s.id]);
  };
  app.addCue = function () {
    var p = app.store.project, first = p.elements.filter(function (e) { return e.type !== 'scene'; })[0];
    var c = { id: U.uid('cue'), label: 'NEW BUTTON', key: '', color: '#b3261e', actions: first ? [{ id: U.uid('act'), a: 'toggle', target: first.id, delay: 0 }] : [] };
    app.store.commit('Add deck button', function (pp) { pp.deck.cues.push(c); });
    app.sel.set('cue', [c.id]);
  };
  app.addPresetFromView = function () {
    var cam = app.preview.currentCamera(), n = app.store.project.camera.presets.length + 1;
    var pr = { id: U.uid('cam'), name: 'Custom view ' + n, pose: TBE.camera.normalize(cam), dur: 1.6, ease: 'inOutCubic' };
    app.store.commit('Add camera preset', function (p) { p.camera.presets.push(pr); });
    app.sel.set('preset', [pr.id]);
    app.toast('Saved as camera preset ' + n + (n <= 8 ? '' : ' (only presets 1-8 have keys - reorder in the Camera tab)'));
  };
  app.assignMediaToSelection = function (mediaId) {
    var p = app.store.project, el = app.sel.kind === 'element' ? S.find(p, app.sel.first()) : null;
    var kind = (p.media[mediaId] || {}).kind;
    if (!el || (el.type !== 'media' && el.type !== 'map')) { app.toast('Select an image/video panel or a map first (Scenes tab), then use this.'); return; }
    if (el.type === 'map' && kind !== 'image') { app.toast('A map needs a picture.'); return; }
    app.store.commit('Set media of ' + el.name, function (pp) { S.find(pp, el.id).mediaId = mediaId; });
  };
  app.deleteMedia = function (id) {
    var p = app.store.project, m = p.media[id];
    if (!m) return;
    TBE.dialogs.confirm('Remove "' + m.name + '" from this project? Elements using it will show "MEDIA MISSING". (The file stays in the browser until no project uses it.)', 'Remove').then(function (ok) {
      if (!ok) return;
      app.store.commit('Remove media', function (pp) {
        delete pp.media[id];
        pp.elements.forEach(function (e) { if (e.mediaId === id) e.mediaId = null; });
        pp.speakers.forEach(function (s) { if (s.portraitMediaId === id) s.portraitMediaId = null; });
        pp.audio.clips = pp.audio.clips.filter(function (c) { return c.mediaId !== id; });
      });
      app.sel.clear();
    });
  };

  /* ---------- audio ---------- */
  app.addNarrationTracks = function (res) {
    if (!(res || []).some(function (r) { return r.kind === 'audio'; })) return;
    TBE.audioEdit.addImported(app, res, 'narration');
    app.panels.show('audio');
  };
  app.importNarration = function (files) { return TBE.io.importFiles(app, files).then(app.addNarrationTracks); };
  app.on('analysis', function () { invalidate('timeline', 'panels'); });

  /* ---------- takes ---------- */
  app.setActiveTake = function (id) {
    if (app.recording) app.setRecording(false);
    app.store.commit('Switch take', function (p) { p.activeTakeId = id; });
    app.clearTransient(false);
  };
  app.newTake = function () {
    var p = app.store.project, tk = S.newTake('Take ' + (p.takes.length + 1));
    app.store.commit('New take', function (pp) { pp.takes.push(tk); pp.activeTakeId = tk.id; });
    app.toast('New empty take "' + tk.name + '" is active. Your other takes are kept.');
  };
  app.duplicateTake = function () {
    var src = S.activeTake(app.store.project), tk = S.newTake(src.name + ' (copy)', U.clone(src.events).map(function (e) { e.id = U.uid('ev'); return e; }));
    app.store.commit('Duplicate take', function (pp) { pp.takes.push(tk); pp.activeTakeId = tk.id; });
  };
  app.deleteTake = function () {
    var p = app.store.project;
    if (p.takes.length <= 1) { app.toast('A project needs at least one take. Delete its events instead.'); return; }
    var tk = S.activeTake(p);
    TBE.dialogs.confirm('Delete take "' + tk.name + '" (' + tk.events.length + ' events)? You can undo this with Ctrl+Z.', 'Delete take').then(function (ok) {
      if (ok) app.store.commit('Delete take', function (pp) { pp.takes = pp.takes.filter(function (t) { return t.id !== tk.id; }); pp.activeTakeId = pp.takes[0].id; });
    });
  };

  /* ---------- projects ---------- */
  function loadProject(p, msg, fromStorage) {
    app.transport.pause(); app.transport.pos = 0;
    if (app.recording) app.setRecording(false);
    app.transient = []; app.transientRev++;
    app.sel.clear();
    app.preview.setCameraOverride(null);
    app.store.load(p);
    lastPoint = Date.now();
    invalidate('preview', 'panels', 'inspector', 'deck', 'timeline');
    if (fromStorage) { savedRev = app.store.rev; setSaveState('✓ saved', 'ok', 'Opened from this browser\'s storage.'); }     // already stored: no write at start
    else { savedRev = -1; saveNow(); }
    TBE.Storage.addRestorePoint(app.store.project, 'Opened').catch(function () { /* optional */ });
    TBE.io.ensureAnalysis(app).then(function () { app.transport.prepareAudio(); invalidate('timeline', 'panels'); });
    sendOverlay(); sendClock();
    if (msg) TBE.log('ok', msg);
  }
  app.openProject = function (id) {
    return saveNow().then(function () { return TBE.Storage.loadProject(id); }).then(function (p) { if (p) loadProject(p, 'Opened "' + p.name + '".', true); });
  };
  app.loadProjectObject = function (p, msg) { loadProject(p, msg); };
  app.newProject = function () {
    saveNow().then(function () { loadProject(starterProject(), 'New project created. Import a map and your narration to begin.'); });
  };
  app.duplicateProject = function () {
    var c = U.clone(app.store.project); c.id = U.uid('prj'); c.name = c.name + ' (copy)';
    saveNow().then(function () { loadProject(c, 'Duplicated - you are now editing the copy.'); });
  };
  /* 1.0: a new case that reuses this project's look - scenes, elements, speakers, styles, camera presets,
     deck buttons, effects and music - but starts with one empty take and no narration / dialogue */
  app.newFromLayout = function () {
    var src = app.store.project;
    TBE.dialogs.prompt('New case from this layout', src.name + ' (new case)',
      'Copies scenes, elements, speakers and their looks, statuses, camera presets, deck buttons, effects and music tracks. Starts with ONE EMPTY TAKE and no narration or dialogue clips. "' + src.name + '" itself is not changed.').then(function (name) {
      if (name == null) return;
      var c = U.clone(src);
      c.id = U.uid('prj'); c.name = String(name).trim() || src.name + ' (new case)';
      var tk = S.newTake('Take 1'); c.takes = [tk]; c.activeTakeId = tk.id;
      var keepTrack = {};
      c.audio.tracks = c.audio.tracks.filter(function (t) { if (t.kind === 'music') { keepTrack[t.id] = true; return true; } return false; });
      c.audio.clips = c.audio.clips.filter(function (k) { return keepTrack[k.trackId]; });
      var used = {};
      c.audio.clips.forEach(function (k) { used[k.mediaId] = true; });
      Object.keys(c.media).forEach(function (id) { if (c.media[id].kind === 'audio' && !used[id]) delete c.media[id]; });
      delete c.__recovered;
      saveNow().then(function () { loadProject(S.normalize(c), 'New case "' + c.name + '" created from the layout of "' + src.name + '" - empty take, no narration. Import your narration to begin.'); });
    });
  };
  /* which: '0.4' = the original 31 s demo, otherwise the 1.0 demo "PATRICK JANE — THE INTRUDER CASE" (each loads as a new project) */
  app.loadDemo = function (which) {
    return saveNow().then(function () { return TBE.Demo.create(which); }).then(function (p) {
      loadProject(p, TBE.Demo.which(which) === '0.4' ? 'Original 0.4 demo loaded: "Could Patrick Jane catch The Intruder?" - all data is placeholder.' : 'Demo loaded: "PATRICK JANE — THE INTRUDER CASE" - all data is placeholder, the audio is a non-speech stand-in.');
    });
  };
  app.importProjectFile = function (file) {
    return saveNow().then(function () { return TBE.io.importProject(app, file); }).then(function (p) { loadProject(p, 'Imported "' + p.name + '".'); }, function (e) { TBE.log('error', 'Import failed: ' + e.message); });
  };
  function starterProject() {
    var p = S.newProject('New briefing');
    var hud = S.newElement('scene', { name: 'Interface / HUD', startVisible: true, persistent: true });
    var title = S.newElement('text', { name: 'Title', parentId: hud.id, space: 'screen', x: 64, y: 70, w: 1300, h: 76, text: '{{case.title}}', size: 66, weight: 700, anim: { in: { type: 'decode', dur: 1 }, out: { type: 'fade', dur: 0.3 } } });
    var spk = S.newSpeaker({ name: 'SPEAKER 1', role: 'INVESTIGATOR', callsign: 'SPK-1', color: '#d9c48f', waveColor: '#f0e2b6' });
    var comms = S.newElement('comms', { name: 'Communications', parentId: hud.id, startVisible: false });
    var main = p.elements[0]; main.name = 'Main';
    p.elements = [hud, title, comms, main];
    p.speakers = [spk];
    p.deck.cues = [{ id: U.uid('cue'), label: 'COMMS ON', key: 'KeyC', color: '#d9c48f', actions: [{ id: U.uid('act'), a: 'show', target: comms.id, delay: 0 }, { id: U.uid('act'), a: 'speaker', target: null, p: { speaker: spk.id }, delay: 0 }] }];
    return S.normalize(p);
  }

  /* ---------- drag & drop files anywhere ---------- */
  var dragDepth = 0;
  window.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) { dragDepth++; document.body.classList.add('dragging'); } });
  window.addEventListener('dragleave', function () { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove('dragging'); });
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) {
    e.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging');
    var files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    var f0 = files[0], n = (f0.name || '').toLowerCase();
    if (/\.tbe\.(json|zip)$/.test(n) || (/\.(json|zip)$/.test(n) && files.length === 1 && !TBE.io.kindOf(f0))) { app.importProjectFile(f0); return; }
    if ($('previewWrap').contains(e.target)) app.preview.dropFiles(files, e.clientX, e.clientY);
    else TBE.io.importFiles(app, files).then(app.addNarrationTracks);
  });

  /* ---------- status bar ---------- */
  TBE.logBus.on('log', function (entry) {
    var el = $('statusMsg');
    el.className = entry.level === 'error' ? 'error' : entry.level === 'warn' ? 'warn' : entry.level === 'ok' ? 'ok' : '';
    el.textContent = entry.msg + (entry.count > 1 ? '  (×' + entry.count + ')' : '');
  });
  $('statusMsg').addEventListener('click', function () { TBE.dialogs.log(); });
  /* unexpected errors: a plain message in the status bar, the technical part only in the log (click the status bar) */
  window.addEventListener('error', function (e) {
    TBE.log('error', 'Something went wrong inside the engine. Your work is still autosaved; if something looks wrong, reload the page. (Details: click here.)', (e.message || '') + ' @ ' + String(e.filename || '').split('/').pop() + ':' + e.lineno + (e.error && e.error.stack ? '\n' + e.error.stack : ''));
  });
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason, msg = r && r.message ? r.message : String(r);
    if (r && r.name === 'AbortError') return;                       // a file / folder dialog was cancelled
    if (TBE.Storage.isQuota(r)) { TBE.log('error', TBE.Storage.explain(r).message, TBE.errDetail(r)); return; }
    TBE.log('error', 'An action could not be completed: ' + msg, TBE.errDetail(r));
  });

  /* ---------- top bar & preview options ---------- */
  $('ver').textContent = 'v' + TBE.VERSION;
  $('modes').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { app.setMode(b.dataset.mode); b.blur(); } });
  $('btnUndo').addEventListener('click', function () { app.store.undo(); });
  $('btnRedo').addEventListener('click', function () { app.store.redo(); });
  $('btnStage').addEventListener('click', function () {
    var w = app.link.openStage();
    if (!w) TBE.log('error', 'The browser blocked the stage window. Allow pop-ups for this page, or open stage.html yourself from the folder.');
    else { setTimeout(function () { app.link.send('project', app.store.project); sendOverlay(); sendClock(); }, 400); TBE.log('info', 'Stage window opened - double-click it for fullscreen, then capture it with OBS.'); }
  });
  $('btnKeys').addEventListener('click', function () { TBE.dialogs.shortcuts(app); });
  $('btnHelp').addEventListener('click', function () { TBE.dialogs.help(); });
  $('tlResize').addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var y0 = e.clientY, h0 = $('timeline').getBoundingClientRect().height;
    var move = function (m) { var hgt = U.clamp(h0 - (m.clientY - y0), 110, window.innerHeight - 320); $('app').classList.remove('tl-small'); $('app').style.setProperty('--tl-h', Math.round(hgt) + 'px'); };
    var up = function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); app.timeline.render(); TBE.Storage.setMeta('tlHeight', $('app').style.getPropertyValue('--tl-h')); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
  TBE.Storage.getMeta('tlHeight').then(function (v) { if (v) $('app').style.setProperty('--tl-h', v); }).catch(function () {});
  app.audioScrub = true;
  TBE.Storage.getMeta('audioScrub').then(function (v) { if (v === false) { app.audioScrub = false; invalidate('timeline'); } }).catch(function () {});
  $('btnLeft').addEventListener('click', function () { $('app').classList.toggle('no-left'); });
  $('btnRight').addEventListener('click', function () { $('app').classList.toggle('no-right'); });
  $('optGhost').addEventListener('change', function () { this.blur(); });
  $('optFlat').addEventListener('change', function () { app.updateModeHint(); this.blur(); });
  $('optSafe').addEventListener('change', function () { app.preview.safe = this.checked; this.blur(); });
  $('optPreview').addEventListener('change', function () { app.preview.on = this.checked; document.body.classList.toggle('preview-off', !this.checked); this.blur(); });
  app.previewQuality = 'auto';
  TBE.Storage.getMeta('previewQuality').then(function (v) { if (v) { app.previewQuality = v; $('optPQ').value = v; } }).catch(function () {});
  $('optPQ').addEventListener('change', function () { app.previewQuality = this.value; TBE.Storage.setMeta('previewQuality', this.value); this.blur(); TBE.log('info', this.value === 'auto' ? 'The preview shows the output quality.' : 'Preview quality: ' + this.value + ' - only this preview; the stage window and exports keep the output quality.'); });

  /* ---------- main loop ---------- */
  function loop() {
    requestAnimationFrame(loop);
    var p = app.store.project;
    if (!p) return;
    app.transport.tick();
    flushRenders();
    var tr = app.transport, live = app.mode === 'live';
    var t = live ? app.liveNow() : tr.now();
    var events = app.effectiveEvents();
    app.preview.frame(p, events, t, evCache.rev, { audioT: tr.now(), playing: live ? true : tr.playing, ghost: app.mode === 'edit' && $('optGhost').checked && !tr.playing, flat: $('optFlat').checked && app.mode === 'edit' });
    app.deck.updateTime();
    app.deck.updateStatus(t, events, evCache.rev);
    app.timeline.updatePlayhead();
  }

  /* ---------- browser storage health: persistent? enough space? ---------- */
  app.storageInfo = null;
  app.checkStorage = function (atStart) {
    return Promise.all([TBE.Storage.persist().catch(function () { return false; }), TBE.Storage.estimate().catch(function () { return null; })]).then(function (r) {
      var est = r[1], info = { persisted: !!r[0], usage: est ? est.usage : 0, quota: est ? est.quota : 0 };
      app.storageInfo = info;
      if (info.quota && info.usage / info.quota > 0.8) TBE.log('warn', 'Browser storage is ' + Math.round(info.usage / info.quota * 100) + '% full (' + U.bytes(info.usage) + ' of ' + U.bytes(info.quota) + '). Export packages of finished projects, then delete them here to make room.');
      else if (atStart && !info.persisted) TBE.log('info', 'Tip: the browser may clear its storage when the disk is nearly full. Export a package (.zip) of every briefing you care about.');
      return info;
    });
  };
  /* features the engine needs - said once, in plain words */
  app.checkFeatures = function () {
    var miss = [];
    if (!window.indexedDB) miss.push('IndexedDB (autosave)');
    if (!window.BroadcastChannel) miss.push('BroadcastChannel (stage window sync)');
    if (!(window.OfflineAudioContext || window.webkitOfflineAudioContext)) miss.push('offline audio (WAV export)');
    if (!window.DecompressionStream) miss.push('ZIP decompression (importing compressed ZIPs)');
    if (miss.length) TBE.log('warn', 'This browser is missing: ' + miss.join(', ') + '. Use a current Chrome or Edge.');
    app.features = { folderExport: !!window.showDirectoryPicker };
  };

  /* ---------- start ---------- */
  function boot() {
    app.preview = new TBE.Preview(app);
    app.panels = new TBE.Panels(app, $('leftBody'), $('leftTabs'));
    app.inspector = new TBE.Inspector(app, $('inspector'));
    app.deck = new TBE.Deck(app, $('deck'));
    app.timeline = new TBE.Timeline(app);
    TBE.Storage.open().then(function () {
      return Promise.all([TBE.Storage.getMeta('shortcuts'), TBE.Storage.getMeta('lastProjectId'), TBE.Storage.listProjects()]);
    }).then(function (r) {
      app.shortcuts = r[0] || {};
      var lastId = r[1], list = r[2];
      var tryLoad = function (ids) {          // a damaged project must not block the start: try the next one
        if (!ids.length) return Promise.resolve(null);
        return TBE.Storage.loadProject(ids[0]).then(function (p) {
          if (!p) return tryLoad(ids.slice(1));
          try { S.normalize(U.clone(p)); return p; }
          catch (e) { TBE.log('error', 'The saved project "' + (p.name || ids[0]) + '" could not be opened (damaged data). It was left untouched - try a restore point (Project tab) or import your last package.', TBE.errDetail(e)); return tryLoad(ids.slice(1)); }
        }, function () { return tryLoad(ids.slice(1)); });
      };
      var order = (lastId ? [lastId] : []).concat(list.map(function (x) { return x.id; }).filter(function (id) { return id !== lastId; }));
      return tryLoad(order).then(checkEmergency);
    }).then(function (p) {
      if (p) { loadProject(p, 'Welcome back - "' + p.name + '" restored.', !p.__recovered); delete p.__recovered; return; }
      // first start: the demo (index.html?demo=0.4 opens the original 0.4 demo - the regression tests use it)
      var which = new URLSearchParams(location.search).get('demo');
      return Promise.all([TBE.Demo.create(which), TBE.Storage.getMeta('welcomeDone').catch(function () { return false; })]).then(function (r) {
        app.showWelcome = !r[1];
        loadProject(r[0], 'First start: the "Patrick Jane vs. The Intruder" demo is loaded. Press SPACE to play, or switch to DIRECTOR and press REC.');
      });
    }).catch(function (e) {
      TBE.log('error', 'Could not open browser storage (' + e.message + '). Working without autosave - export packages to keep your work.');
      app.store.load(starterProject());
    }).then(function () {
      app.updateModeHint();
      requestAnimationFrame(loop);
      app.checkStorage(true);
      app.checkFeatures();
    });
  }
  TBE.preloadFonts().then(boot, boot);
})();
