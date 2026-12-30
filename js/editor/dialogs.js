/* =============================================================================
   DIALOGS - modal windows, confirm / prompt, pop-up menus, toasts,
   the keyboard shortcut editor, quick help and the log.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, h = U.h;
  var D = TBE.dialogs = {};

  D.modal = function (title, body, buttons, opts) {
    opts = opts || {};
    var back = h('div.modal-back'), box = h('div.modal', { style: opts.width ? { width: opts.width } : null });
    var close = function (v) { back.remove(); document.removeEventListener('keydown', onKey, true); if (opts.onClose) opts.onClose(v); };
    var foot = h('div.mfoot', (buttons || [{ label: 'Close', primary: true }]).map(function (b) {
      // a run() that returns false keeps the dialog open; a plain value (also false, e.g. Cancel) closes it
      return h('button.btn' + (b.primary ? '.primary' : ''), { on: { click: function () { var r = b.run ? b.run() : b.value; if (b.run && r === false) return; close(r); } } }, b.label);
    }));
    U.append(box, [h('h2', [title, h('span.spacer'), h('button.btn.ghost.icon', { title: 'Close', on: { click: function () { close(null); } } }, '✕')]), h('div.mbody', body), foot]);
    back.appendChild(box);
    back.addEventListener('mousedown', function (e) { if (e.target === back) close(null); });
    function onKey(e) { if (e.key === 'Escape' && !opts.keepEsc) { e.stopPropagation(); close(null); } }
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(back);
    var first = box.querySelector('input, textarea, select');
    if (first) setTimeout(function () { first.focus(); if (first.select) first.select(); }, 30);
    return { close: close, el: box };
  };
  D.confirm = function (msg, okLabel) {
    return new Promise(function (res) {
      D.modal('Please confirm', String(msg).split('\n').map(function (line) { return h('p', line); }), [{ label: 'Cancel', value: false }, { label: okLabel || 'OK', primary: true, value: true }], { onClose: function (v) { res(!!v); } });
    });
  };
  D.prompt = function (title, value, label) {
    return new Promise(function (res) {
      var inp = h('input', { type: 'text', value: value || '' });
      var m = D.modal(title, [label ? h('div.hint', label) : null, inp], [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, run: function () { return inp.value; } }], { onClose: function (v) { res(v == null ? null : String(v)); } });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { m.close(inp.value); } });
    });
  };
  var toastTimer = null, toastEl = null;
  D.toast = function (msg, ms) {
    if (!toastEl) { toastEl = h('div.toast'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.style.display = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.display = 'none'; }, ms || 2200);
  };
  /* items: [{ label, icon, run }]  at a mouse event / element */
  D.menu = function (anchor, items) {
    var old = document.querySelector('.menu'); if (old) old.remove();
    var r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.clientX, bottom: anchor.clientY, top: anchor.clientY };
    var m = h('div.menu', items.map(function (it) {
      return h('button', { on: { click: function () { m.remove(); it.run(); } } }, [h('span.ic', it.icon || ''), it.label]);
    }));
    document.body.appendChild(m);
    var y = r.bottom + 4; if (y + m.offsetHeight > innerHeight - 8) y = Math.max(8, r.top - m.offsetHeight - 4);
    m.style.left = Math.min(r.left, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = y + 'px';
    setTimeout(function () { document.addEventListener('mousedown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }); }, 0);
  };

  /* capture one key press (for shortcut editing) */
  D.captureKey = function (cap, done) {
    cap.classList.add('listen'); cap.textContent = 'press a key…';
    var onKey = function (e) {
      e.preventDefault(); e.stopPropagation();
      var k = TBE.actions.keyOf(e);
      if (!k) return;
      document.removeEventListener('keydown', onKey, true);
      cap.classList.remove('listen');
      done(e.key === 'Backspace' || e.key === 'Delete' ? '' : (e.code === 'Escape' && !e.shiftKey ? null : k));
    };
    document.addEventListener('keydown', onKey, true);
  };

  /* ---------- keyboard shortcut editor ---------- */
  D.shortcuts = function (app) {
    var A = TBE.actions, body = h('div');
    function render() {
      U.clear(body);
      var used = {};
      A.DEFS.forEach(function (d) { var k = A.bindingFor(app, d.id); if (k) (used[k] = used[k] || []).push(d.label); });
      app.store.project.deck.cues.forEach(function (c) { if (c.key) (used[c.key] = used[c.key] || []).push('Deck: ' + c.label); });
      body.appendChild(h('div.hint', ['Click a key to change it, then press the new key. ', h('b', 'Backspace'), ' removes a shortcut, ', h('b', 'Esc'), ' cancels. Shortcuts never fire while you type in a text field. Deck buttons (cues) are part of the project; the rest are saved in this browser.']));
      var tb = h('table.kb-table'), group = '';
      A.DEFS.forEach(function (d) {
        if (d.group !== group) { group = d.group; tb.appendChild(h('tr.grp', [h('td', { colspan: 3 }, group)])); }
        var k = A.bindingFor(app, d.id), conflict = k && used[k] && used[k].length > 1;
        var cap = h('span.keycap' + (conflict ? '.conflict' : ''), { title: conflict ? 'Also used by: ' + used[k].join(', ') : '' }, k ? A.keyLabel(k) : '—');
        tb.appendChild(h('tr', [h('td', d.label), h('td.k', [h('button.btn.small.ghost', { on: { click: function () {
          D.captureKey(cap, function (nk) { if (nk === null) { render(); return; } app.shortcuts[d.id] = nk; app.saveShortcuts(); render(); });
        } } }, cap)]), h('td', h('button.btn.small.ghost', { title: 'Default: ' + (A.keyLabel(d.key) || 'none'), on: { click: function () { delete app.shortcuts[d.id]; app.saveShortcuts(); render(); } } }, 'Default'))]));
      });
      tb.appendChild(h('tr.grp', [h('td', { colspan: 3 }, 'Deck buttons (this project)')]));
      app.store.project.deck.cues.forEach(function (c) {
        var conflict = c.key && used[c.key] && used[c.key].length > 1;
        var cap = h('span.keycap' + (conflict ? '.conflict' : ''), { title: conflict ? 'Also used by: ' + used[c.key].join(', ') : '' }, c.key ? A.keyLabel(c.key) : '—');
        tb.appendChild(h('tr', [h('td', c.label), h('td.k', [h('button.btn.small.ghost', { on: { click: function () {
          D.captureKey(cap, function (nk) { if (nk === null) { render(); return; } app.store.commit('Change key of ' + c.label, function (p) { p.deck.cues.forEach(function (x) { if (x.id === c.id) x.key = nk; }); }); render(); });
        } } }, cap)]), h('td')]));
      });
      tb.appendChild(h('tr.grp', [h('td', { colspan: 3 }, 'Fixed keys')]));
      [['Ctrl+Z / Ctrl+Y', 'Undo / redo'], ['Ctrl+S', 'Save now'], ['Delete', 'Delete selected events or elements'], ['Ctrl+D', 'Duplicate selection'], ['Ctrl+G / Ctrl+Shift+G', 'Group / ungroup the selected elements (or timeline events)'], ['Alt+click', 'Pick one member of a group in the preview'],
        ['Ctrl+C / Ctrl+V', 'Copy / paste events (pasted at the playhead)'], ['← / →', 'Playhead one frame (Shift: one second)'], ['Alt+← / Alt+→', 'Nudge selected events one frame']].forEach(function (r) {
        tb.appendChild(h('tr', [h('td', r[1]), h('td.k', h('span.keycap', r[0])), h('td')]));
      });
      body.appendChild(tb);
    }
    render();
    D.modal('Keyboard shortcuts', body, [{ label: 'Reset all to defaults', run: function () { app.shortcuts = {}; app.saveShortcuts(); render(); return false; } }, { label: 'Done', primary: true }], { width: 'min(820px, 94vw)', keepEsc: true });
  };

  D.help = function () {
    var li = function (b, t) { return h('li', [h('b', b), ' ', t]); };
    D.modal('Quick help', [
      h('p', 'Three modes (top bar):'),
      h('ul', [li('EDIT', '- build scenes, import media, set up cues. Deck buttons place events at the playhead.'),
        li('DIRECTOR', '- press PLAY to hear your narration, press ● REC, then direct with the deck buttons / keys. Every press is saved at its exact time in the active take. Press REPLAY to watch it back, then drag events on the timeline to fix timing.'),
        li('LIVE', '- buttons act immediately for a spontaneous OBS take. Nothing is recorded. Esc resets.')]),
      h('p', 'In the preview (EDIT): drag the body of an element to move it, drag one of the 8 square handles or an edge to resize it (Shift = keep proportions, Alt = from the centre), the round handle above it to rotate. Maps grow by scale so their markers stay put.'),
      h('p', 'Camera & focus: set a view (Camera tab), put the playhead where the camera should arrive and press P for a keyframe ◆ - the camera glides between keyframes. G focuses the selected element (dim / spotlight / glow / outline ...), Shift+G clears it, H shakes the camera.'),
      h('p', 'Timeline: drag events to retime them, drag their right end to change their length, Shift+drag on an empty lane to box-select, Shift+drag on the time ruler to loop a range, Ctrl+G groups the selection, right-click a lane to add an event there. Untick an event\'s "Enabled" box to switch it off without deleting it.'),
      h('p', 'Evidence inspection: select a window or panel, then Shift+O open, U expand, I play / pause the footage, Shift+I freeze frame, Shift+U return, D close. A deck button can do all of it at once (macro) - every step has its own delay and length and can be switched off. A footage event can jump to an exact source time ("At the playhead: play from 00:42").'),
      h('p', 'Groups: select elements, Ctrl+G. Clicking a member selects the whole group (drag moves them all), Alt+click picks one member. The group\'s own show / hide fades all members; members keep their animations, map position and events.'),
      h('p', 'Effects: VHS, glitch, scan, glow, desaturation ... can be always-on for ONE element, a group, a scene (properties → Effects) or placed as timed events (right-click a lane, or "Effect at playhead"). Scenes have transitions (cut, fade, scan, interference, signal loss, map zoom, camera move, analog).'),
      h('p', 'Communications: ONE panel shows every speaker. Each speaker keeps their own look (Speakers tab → speaker → Communications look); empty fields use the panel\'s global style.'),
      h('p', 'Export (Export tab): choose a range, then either record the stage with OBS (Arm → start recording in OBS → Play range: it stops by itself), or export a transparent PNG frame sequence, plus WAV audio of the same range. docs/EXPORT-GUIDE.md has the OBS and DaVinci Resolve settings.'),
      h('p', 'Your work autosaves in this browser. Use Project › Export package to keep a full backup with all media.')
    ], [{ label: 'Close', primary: true }]);
  };

  /* log + diagnostics: plain messages; the technical detail of an entry opens on click */
  D.log = function () {
    var list = h('div', { style: { font: '12px var(--mono)', maxHeight: '60vh', overflow: 'auto' } }, TBE.logHistory.slice().reverse().map(function (e) {
      var col = e.level === 'error' ? '#ff6b61' : e.level === 'warn' ? '#d9a441' : e.level === 'ok' ? '#7fae6e' : '#a59d8e';
      var det = e.detail ? h('pre', { style: { display: 'none', whiteSpace: 'pre-wrap', color: '#8c8577', margin: '4px 0 0 12px', fontSize: '11px' } }, typeof e.detail === 'string' ? e.detail : TBE.errDetail(e.detail)) : null;
      var row = h('div', { style: { padding: '3px 0', borderBottom: '1px solid #2a2722', color: col, cursor: det ? 'pointer' : 'default' }, title: det ? 'Click for technical details' : '' },
        ['[' + e.time.toLocaleTimeString() + '] ' + e.level.toUpperCase() + '  ' + e.msg + (e.count > 1 ? '  (×' + e.count + ')' : '') + (det ? '  ▸' : ''), det]);
      if (det) row.addEventListener('click', function () { det.style.display = det.style.display === 'none' ? 'block' : 'none'; });
      return row;
    }));
    D.modal('Log & diagnostics', list, [{ label: 'Copy diagnostics', run: function () { D.copyDiagnostics(); return false; } }, { label: 'Close', primary: true }], { width: 'min(900px, 94vw)' });
  };
  /* a text report for bug hunting: version, browser, storage, project size, the last log lines (no media, no personal files) */
  D.diagnostics = function () {
    var app = TBE.app, p = app && app.store.project, si = app && app.storageInfo;
    var lines = ['Tactical Briefing Engine ' + TBE.VERSION, 'Browser: ' + navigator.userAgent, 'Screen: ' + screen.width + 'x' + screen.height + ' @' + (window.devicePixelRatio || 1),
      'Storage: ' + (si ? U.bytes(si.usage) + ' of ' + U.bytes(si.quota) + (si.persisted ? ' (permanent)' : ' (not permanent)') : 'unknown')];
    if (p) lines.push('Project: version ' + p.version + ', ' + p.elements.length + ' elements, ' + p.takes.length + ' takes, ' + p.takes.reduce(function (n, t) { return n + t.events.length; }, 0) + ' events, ' + p.audio.clips.length + ' audio clips, ' + Object.keys(p.media).length + ' media, ' + U.bytes(JSON.stringify(p).length) + ' of settings');
    lines.push('', 'Log (newest first):');
    TBE.logHistory.slice(-80).reverse().forEach(function (e) { lines.push('[' + e.time.toISOString() + '] ' + e.level + ' ' + e.msg + (e.count > 1 ? ' (x' + e.count + ')' : '') + (e.detail ? '\n    ' + String(typeof e.detail === 'string' ? e.detail : TBE.errDetail(e.detail)).replace(/\n/g, '\n    ') : '')); });
    return lines.join('\n');
  };
  D.copyDiagnostics = function () {
    var txt = D.diagnostics();
    var done = function () { D.toast('Diagnostics copied - paste them into a message when you report a problem.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { U.download(new Blob([txt], { type: 'text/plain' }), 'tbe-diagnostics.txt'); });
    else U.download(new Blob([txt], { type: 'text/plain' }), 'tbe-diagnostics.txt');
  };
})(window);
