/* =============================================================================
   LEFT PANEL - tabs: Scenes (layers), Media, Audio, Speakers, Camera, Project
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, h = U.h;

  function Panels(app, host, tabsEl) {
    this.app = app; this.host = host; this.tab = 'layers';
    var self = this;
    tabsEl.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (!b) return;
      self.tab = b.dataset.tab;
      tabsEl.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
      self.render();
    });
    this.tabsEl = tabsEl;
  }
  Panels.prototype.show = function (tab) {
    this.tab = tab;
    this.tabsEl.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === tab); });
    this.render();
  };
  Panels.prototype.render = function () {
    if (!this.app.store.project) return;
    var keep = this.host.scrollTop, same = this.lastTab === this.tab;
    U.clear(this.host);
    var fn = { layers: this.layers, media: this.media, audio: this.audio, speakers: this.speakers, camera: this.camera, project: this.projectTab, export: this.exportTab }[this.tab];
    U.append(this.host, fn.call(this));
    this.lastTab = this.tab;
    if (same) this.host.scrollTop = keep;
  };

  /* ---------------- scenes & layers ---------------- */
  Panels.prototype.layers = function () {
    var app = this.app, p = app.store.project, sel = app.sel;
    var addMenu = function (e) {
      TBE.dialogs.menu(e.currentTarget, S.ADDABLE.map(function (type) { return { icon: S.TYPES[type].icon, label: S.TYPES[type].label, run: function () { app.addElement(type); } }; }));
    };
    var out = [h('div.panel-title', ['Scenes & layers', h('span.spacer'),
      h('button.btn.small', { title: 'Add a scene', on: { click: function () { app.addScene(); } } }, '+ Scene'),
      h('button.btn.small.primary', { title: 'Add an element to the selected scene (markers / arrows go into the selected map)', on: { click: addMenu } }, '+ Element')])];
    if (app.showWelcome) out.push(this.welcome());
    out.push(h('div.hint', ['Scenes play in this order with ', h('b', 'Next scene'), '. Inside a scene, the top row is in front. ', h('i', 'Italic'), ' = waits for a cue. Double-click a name to rename.']));
    var tree = h('div.tree'), grpName = {}, memberCount = {};
    p.elements.forEach(function (e) { if (e.type === 'group') grpName[e.id] = e.name; if (e.groupId) memberCount[e.groupId] = (memberCount[e.groupId] || 0) + 1; });
    var commit = function (label, fn) { app.store.commit(label, fn); };
    var row = function (el, depth) {
      var isScene = el.type === 'scene';
      var nm = h('span.nm', el.name);
      nm.addEventListener('dblclick', function (e) {
        e.stopPropagation();
        var inp = h('input', { type: 'text', value: el.name });
        U.clear(nm).appendChild(inp); inp.focus(); inp.select();
        var done = function (ok) { if (ok && inp.value.trim() && inp.value !== el.name) commit('Rename ' + el.name, function (pp) { S.find(pp, el.id).name = inp.value.trim(); }); else app.panels.render(); };
        inp.addEventListener('keydown', function (k) { if (k.key === 'Enter') done(true); if (k.key === 'Escape') done(false); k.stopPropagation(); });
        inp.addEventListener('blur', function () { done(true); });
      });
      var tool = function (label, title, fn) { return h('button', { title: title, on: { click: function (e) { e.stopPropagation(); fn(); } } }, label); };
      var tools = h('span.tools', [
        tool(el.startVisible ? '◉' : '○', isScene ? 'Visible at start on/off' : 'Appears with its scene on/off (off = waits for a cue)', function () { commit('Toggle visible-at-start', function (pp) { var x = S.find(pp, el.id); x.startVisible = !x.startVisible; }); }),
        isScene ? null : tool(el.locked ? '🔒' : '🔓', 'Lock / unlock in the preview', function () { commit('Lock', function (pp) { var x = S.find(pp, el.id); x.locked = !x.locked; }); }),
        tool(el.enabled ? '●' : '◌', 'Enabled on / off (off = never drawn, settings kept)', function () { commit(el.enabled ? 'Disable ' + el.name : 'Enable ' + el.name, function (pp) { var x = S.find(pp, el.id); x.enabled = !x.enabled; }); }),
        tool('▲', isScene ? 'Move scene earlier' : 'Bring forward', function () { app.moveElement(el.id, isScene ? -1 : 1); }),
        tool('▼', isScene ? 'Move scene later' : 'Send backward', function () { app.moveElement(el.id, isScene ? 1 : -1); }),
        tool('⧉', 'Duplicate', function () { app.sel.set('element', [el.id]); app.duplicateSelection(); }),
        tool('✕', 'Delete', function () { app.sel.set('element', [el.id]); app.deleteSelection(); })
      ]);
      var badges = [];
      if (isScene && el.persistent) badges.push(h('span.badge', 'PERSIST'));
      if (isScene && el.startVisible) badges.push(h('span.badge', 'START'));
      if (!el.enabled) badges.push(h('span.badge', 'OFF'));
      if (el.groupId && grpName[el.groupId]) badges.push(h('span.badge.grp', { title: 'Member of the group "' + grpName[el.groupId] + '"' }, '⧉ ' + grpName[el.groupId]));
      if (el.type === 'group') badges.push(h('span.badge', (memberCount[el.id] || 0) + ' members'));
      if (el.fx && Object.keys(el.fx).some(function (k) { return el.fx[k] && el.fx[k].on; })) badges.push(h('span.badge', { title: 'Has always-on effects' }, 'FX'));
      var cls = 'div.item' + (isScene ? '.scene' : '') + (sel.kind === 'element' && sel.has(el.id) ? '.sel' : '') + (!el.enabled ? '.off' : '') + (!el.startVisible && !isScene ? '.hiddenstart' : '') + (depth ? '.indent' + depth : '');
      var it = h(cls, { title: S.TYPES[el.type].label }, [h('span.ico', S.TYPES[el.type].icon), nm].concat(badges, [tools]));
      it.dataset.find = (el.name + ' ' + S.TYPES[el.type].label + ' ' + (el.text || '') + ' ' + (el.label || '') + (el.groupId && grpName[el.groupId] ? ' ' + grpName[el.groupId] : '')).toLowerCase();
      it.dataset.depth = depth;
      it.addEventListener('click', function (e) { if (e.shiftKey || e.ctrlKey) app.sel.toggle('element', el.id); else app.sel.set('element', [el.id]); });
      return it;
    };
    S.scenes(p).forEach(function (sc) {
      tree.appendChild(row(sc, 0));
      S.children(p, sc.id).reverse().forEach(function (el) {
        tree.appendChild(row(el, 1));
        if (el.type === 'map') S.children(p, el.id).reverse().forEach(function (c) { tree.appendChild(row(c, 2)); });
      });
    });
    /* 1.0: filter the list by name, type, text or group - rows are hidden in place, so typing keeps focus */
    var self = this, find = h('input.tree-find', { type: 'search', placeholder: 'Filter elements (name, type, text)…', value: this.layerFilter || '' });
    var applyFind = function () {
      var q = find.value.trim().toLowerCase(), rows = tree.children, keepScene = null, keepMap = null, shown = 0;
      self.layerFilter = find.value;
      // walk backwards so a scene / map row knows whether one of its rows matched
      var any = false, anyMap = false;
      for (var i = rows.length - 1; i >= 0; i--) {
        var r = rows[i], d = +r.dataset.depth, hit = !q || r.dataset.find.indexOf(q) >= 0;
        if (d === 2) { r.style.display = hit ? '' : 'none'; anyMap = anyMap || hit; any = any || hit; if (hit) shown++; }
        else if (d === 1) { var m = hit || anyMap; r.style.display = m ? '' : 'none'; any = any || m; anyMap = false; if (hit) shown++; }
        else { var sm = hit || any; r.style.display = sm ? '' : 'none'; any = false; anyMap = false; if (hit) shown++; }
      }
      findInfo.textContent = q ? shown + ' match' + (shown === 1 ? '' : 'es') : '';
    };
    var findInfo = h('span.tree-find-n');
    find.addEventListener('input', applyFind);
    find.addEventListener('keydown', function (e) { if (e.key === 'Escape') { find.value = ''; applyFind(); find.blur(); } e.stopPropagation(); });
    out.push(h('div.tree-findrow', [find, findInfo]));
    out.push(tree);
    if (this.layerFilter) setTimeout(applyFind, 0);
    out.push(h('div.row.wrap', [
      h('button.btn.small', { title: 'Group the selected elements (Ctrl+G)', on: { click: function () { app.groupElements(); } } }, '⧉ Group selected'),
      h('button.btn.small', { title: 'Ungroup (Ctrl+Shift+G)', on: { click: function () { app.ungroupElements(); } } }, 'Ungroup'),
      h('button.btn.small', { title: 'Save the selected elements as a reusable preset', on: { click: function () { if (app.sel.kind === 'element') TBE.library.savePreset(app, app.sel.ids.slice()); else app.toast('Select elements first.'); } } }, 'Save as preset')
    ]));
    out.push(h('div.panel-title', 'Library (this browser)'));
    out.push(TBE.library.panel(app));
    return out;
  };

  /* first start (1.0): five lines that get a new user from the demo to their own video */
  Panels.prototype.welcome = function () {
    var app = this.app;
    return h('div.welcome', [
      h('b', 'First start - the demo briefing is loaded'),
      h('ol', [
        h('li', [h('b', 'SPACE'), ' plays it. The deck under the preview directs it; every button shows its key.']),
        h('li', ['Your own case: ', h('b', 'Project'), ' tab → ', h('b', 'New from layout'), ' keeps this look; then replace the map, portraits and footage in the ', h('b', 'Media'), ' tab.']),
        h('li', ['Import your narration (', h('b', 'Audio'), ' tab), assign speakers, switch to ', h('b', 'DIRECTOR'), ' and press ', h('b', '● REC'), ' to perform it.']),
        h('li', [h('b', 'Export'), ' tab: stage window for OBS, or PNG frames + WAV for DaVinci Resolve.']),
        h('li', 'Everything autosaves in this browser. Keep a package (.zip) of each briefing as a backup.')
      ]),
      h('div.row', [
        h('a.btn.small', { href: 'docs/QUICK-START.md', target: '_blank', title: 'Opens the quick start guide in a new tab' }, 'Quick start guide'),
        h('button.btn.small', { on: { click: function () { TBE.dialogs.shortcuts(app); } } }, 'Keyboard shortcuts'),
        h('button.btn.small.ghost', { on: { click: function () { app.showWelcome = false; TBE.Storage.setMeta('welcomeDone', true).catch(function () {}); app.panels.render(); } } }, 'Hide')
      ])
    ]);
  };

  /* ---------------- media ---------------- */
  Panels.prototype.media = function () {
    var app = this.app, p = app.store.project;
    var drop = h('div.drop', ['Drop images, videos or audio here', h('br'), h('button.btn.small', { style: { marginTop: '6px' }, on: { click: function () { app.pickFiles('image/*,video/*,audio/*', true).then(function (f) { TBE.io.importFiles(app, f); }); } } }, 'Import files…')]);
    ['dragover', 'dragenter'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); document.body.classList.remove('dragging'); TBE.io.importFiles(app, e.dataTransfer.files); });
    var ids = Object.keys(p.media);
    /* 1.0: say clearly when files are missing - references to files the project no longer lists, and
       files the project lists that are not stored in this browser */
    var banner = h('div.warnbox', { style: { display: 'none' } }), dangling = [], seenRef = {};
    var ref = function (id, what) { if (id && !p.media[id] && !seenRef[id + what]) { seenRef[id + what] = true; dangling.push(what); } };
    p.elements.forEach(function (e) { ref(e.mediaId, e.name); });
    p.speakers.forEach(function (sp) { ref(sp.portraitMediaId, sp.name + ' (portrait)'); });
    (p.audio.clips || []).forEach(function (c) { ref(c.mediaId, c.name || 'audio clip'); });
    Promise.all(ids.map(function (id) { return TBE.MediaCache.url(id).then(function (u) { return u ? null : p.media[id].name; }, function () { return p.media[id].name; }); })).then(function (miss) {
      miss = miss.filter(Boolean);
      if (!miss.length && !dangling.length) return;
      var list = function (a) { return a.slice(0, 6).join(', ') + (a.length > 6 ? ' and ' + (a.length - 6) + ' more' : ''); };
      U.append(banner, [h('b', '⚠ Missing media'),
        miss.length ? h('div', miss.length + ' file' + (miss.length === 1 ? ' is' : 's are') + ' listed but not stored in this browser: ' + list(miss) + '. Select the card (marked MISSING) and use "Replace file…", or import the project package (.zip) that contains it.') : null,
        dangling.length ? h('div', dangling.length + ' item' + (dangling.length === 1 ? ' uses' : 's use') + ' a file this project no longer has: ' + list(dangling) + '. Select the element and choose another file.') : null,
        h('div', 'Elements using a missing file show "MEDIA MISSING"; nothing else is affected.')]);
      banner.style.display = '';
    });
    var grid = h('div.mgrid', ids.map(function (id) {
      var m = p.media[id], th = h('div.th', m.kind === 'audio' ? '♪' : m.kind === 'video' ? '▶' : '');
      TBE.MediaCache.url(id).then(function (u) {
        if (!u) { th.appendChild(h('div.missing', 'MISSING')); return; }
        if (m.kind === 'image') th.style.backgroundImage = 'url("' + u + '")';
        else if (m.kind === 'video') { U.clear(th); th.appendChild(h('video', { src: u + '#t=0.5', muted: true, preload: 'metadata' })); }
      });
      var card = h('div.mcard' + (app.sel.kind === 'media' && app.sel.has(id) ? '.sel' : ''), { title: m.name }, [th, h('div.meta', [h('div.n', m.name), h('div.k', m.kind + (m.w ? ' ' + m.w + '×' + m.h : '') + (m.duration ? ' ' + m.duration.toFixed(1) + 's' : ''))])]);
      card.addEventListener('click', function () { app.sel.set('media', [id]); });
      return card;
    }));
    return [h('div.panel-title', 'Media library'), banner, drop,
      h('div.hint', 'Files are stored inside this browser under a fixed id, so they survive restarts. Select a file to replace it (every element using it updates) or to put it into the selected element.'),
      ids.length ? grid : h('div.hint', 'No media yet.')];
  };

  /* ---------------- audio ---------------- */
  Panels.prototype.audio = function () {
    var app = this.app, p = app.store.project, tr = app.transport, ae = TBE.audioEdit, C = TBE.clips;
    var commitA = function (label, fn, co) { app.store.commit(label, function (pp) { fn(pp.audio); }, co ? { coalesce: co, source: 'inspector' } : { structural: true }); };
    var out = [h('div.panel-title', ['Narration & dialogue', h('span.spacer'), h('button.btn.small.ghost', { title: 'Add an empty narration track', on: { click: function () { ae.addTrack(app, 'narration'); } } }, '+ Track')])];
    out.push(h('div.row', [
      h('button.btn.primary', { on: { click: function () { app.pickFiles('audio/*', true).then(function (files) { app.importNarration(files); }); } } }, 'Import narration…'),
      h('button.btn', { title: 'Adds a 30 s synthetic test track (noise bursts and beeps, not speech) to check the waveform', on: { click: function () { TBE.io.addTestSignal(app); } } }, 'Test signal')
    ]));
    out.push(h('div.hint', ['Edit your recordings on the timeline like a video editor: drag a clip to move it, drag its ', h('b', 'edges'), ' to trim, ', h('b', 'S'), ' splits at the playhead, ', h('b', 'Shift+Del'), ' ripple-deletes. Right-click a clip to assign a ', h('b', 'speaker'), '. The original files are never changed. Nothing is transcribed and no voices are generated.']));
    var narr = p.audio.tracks.filter(function (t) { return t.kind !== 'music'; });
    narr.forEach(function (t) {
      var clips = p.audio.clips.filter(function (c) { return c.trackId === t.id; });
      var total = clips.reduce(function (a, c) { return a + C.len(p, c); }, 0);
      var li = h('div.li' + (app.sel.kind === 'track' && app.sel.has(t.id) ? '.sel' : ''), { title: 'Click for track settings' }, [
        h('span.dot', { style: { background: t.muted ? '#5a554d' : '#9fb4bd' } }),
        h('div.grow', [h('div.t1', t.name + (t.muted ? '  (muted)' : '') + (t.locked ? '  🔒' : '')), h('div.t2', (t.role === 'dialogue' ? 'DIALOGUE · ' : 'NARRATION · ') + clips.length + ' clip(s) · ' + U.round(total, 1) + ' s of audio')]),
        h('button.btn.small.ghost', { title: 'Select every clip on this track', on: { click: function (e) { e.stopPropagation(); app.sel.set('clip', clips.map(function (c) { return c.id; })); } } }, 'clips')
      ]);
      li.addEventListener('click', function () { app.sel.set('track', [t.id]); });
      out.push(li);
    });
    if (!narr.length) out.push(h('div.hint', 'No narration yet - the timeline runs silently for the project length (' + p.settings.duration + ' s, change it in Project settings).'));

    /* ---- audio categories (phase 7) ---- */
    out.push(h('div.sep'), h('div.panel-title', 'Audio categories'));
    out.push(h('div.hint', 'On = played and exported. Level = its volume. "Mute here" silences it in this panel only (e.g. while OBS records) - the timing, the exports and the comms waveform stay the same. A narration track becomes character dialogue in its track settings.'));
    var catRow = function (key, label, tip) {
      var c = p.audio.cats[key] || {};
      var on = h('input', { type: 'checkbox', checked: c.on !== false, title: 'Played and exported' });
      on.addEventListener('change', function () { commitA(label + (on.checked ? ' on' : ' off'), function (a) { a.cats[key].on = on.checked; }); });
      var vol = h('input', { type: 'range', min: 0, max: 1.5, step: 0.01, value: c.vol == null ? 1 : c.vol, title: 'Level' });
      vol.addEventListener('input', function () { commitA(label + ' level', function (a) { a.cats[key].vol = parseFloat(vol.value); }, 'catvol' + key); tr.applyVolumes(); });
      var mh = h('input', { type: 'checkbox', checked: !!c.muteHere, title: 'Silent in this panel only' });
      mh.addEventListener('change', function () { commitA(label + ' mute here', function (a) { a.cats[key].muteHere = mh.checked; }, 'catmute' + key); tr.applyVolumes(); });
      return h('div.catrow', { title: tip }, [on, h('span.cn', label), vol, h('label.mh', [mh, ' mute here'])]);
    };
    out.push(catRow('narration', 'Narration', 'Narration tracks'));
    out.push(catRow('dialogue', 'Dialogue', 'Tracks marked as character dialogue'));
    out.push(catRow('video', 'Video sound', 'The sound of video panels whose "Mute its sound" is off (control panel only - the stage window is always silent)'));
    out.push(h('div.hint', 'Music: the switch and level are in "Background music" below.'));

    out.push(h('div.sep'), h('div.panel-title', 'Editing & communications'));
    var sel = function (label, tip, opts, val, onSet) {
      var s2 = h('select', opts.map(function (o) { return h('option', { value: String(o[0]), selected: String(o[0]) === String(val) }, o[1]); }));
      s2.addEventListener('change', function () { onSet(s2.value); });
      return h('div.field', [h('label', { title: tip }, label), s2]);
    };
    out.push(sel('Speaker display', 'MANUAL: only speaker events (deck 1-4, Q / W, recorded or placed) decide. FOLLOW CLIPS: while a clip assigned to a speaker plays, that speaker is shown and wins over manual events; between clips the most recent change (manual event or clip start) holds.',
      [['manual', 'Manual speaker events'], ['clips', 'Follow the playing clip']], p.audio.speakerMode, function (v) { commitA('Speaker display', function (a) { a.speakerMode = v; }); }));
    out.push(sel('Muted clips in the waveform', 'What the comms waveform does while a muted clip plays.', [['inactive', 'Stay quiet'], ['signal', 'Still react to the recording']], p.audio.mutedWave, function (v) { commitA('Muted clips waveform', function (a) { a.mutedWave = v; }); }));
    out.push(sel('Crossfade', 'Automatic crossfade where two different clips touch on one track. A split of one recording is already seamless and gets none.', [[0, 'Off'], [0.01, '10 ms'], [0.02, '20 ms'], [0.04, '40 ms'], [0.08, '80 ms'], [0.15, '150 ms'], [0.3, '300 ms']], p.audio.crossfade, function (v) { commitA('Crossfade', function (a) { a.crossfade = parseFloat(v) || 0; }); }));
    out.push(sel('Ripple delete moves', 'Which clips close the gap. Music never moves with narration.', [['all', 'All narration tracks'], ['track', 'Only the same track']], p.audio.rippleScope, function (v) { commitA('Ripple scope', function (a) { a.rippleScope = v; }); }));
    var rev = h('input', { type: 'checkbox', checked: p.audio.rippleEvents !== false });
    rev.addEventListener('change', function () { commitA('Ripple moves actions', function (a) { a.rippleEvents = rev.checked; }); });
    out.push(h('div.field', [h('label', { title: 'Ripple delete also moves the recorded actions of EVERY take that come after the cut, so scenes, camera moves and speaker changes stay on the same words.' }, '…and recorded actions'), rev]));

    /* ---- music ---- */
    var mclips = C.music(p), m = p.audio.music;
    out.push(h('div.sep'), h('div.panel-title', ['Background music', h('span.spacer'), h('span.badge', m.enabled ? 'ON' : 'OFF')]));
    var mon = h('input', { type: 'checkbox', checked: !!m.enabled });
    mon.addEventListener('change', function () { commitA(mon.checked ? 'Music on' : 'Music off', function (a) { a.music.enabled = mon.checked; }); });
    var mvol = h('input', { type: 'range', min: 0, max: 1.2, step: 0.01, value: m.volume });
    mvol.addEventListener('input', function () { commitA('Music volume', function (a) { a.music.volume = parseFloat(mvol.value); }, 'musvol'); tr.applyVolumes(); });
    var mmute = h('input', { type: 'checkbox', checked: !!m.muteInPanel });
    mmute.addEventListener('change', function () { commitA('Mute music in panel', function (a) { a.music.muteInPanel = mmute.checked; }, 'musmute'); tr.applyVolumes(); });
    out.push(h('div.row', [
      h('button.btn', { on: { click: function () { app.pickFiles('audio/*', false).then(function (f) { if (f.length) ae.importMusic(app, f); }); } } }, 'Import music…'),
      mclips.length ? h('button.btn.small', { title: 'Swap the music file but keep position, trim, loop and fades', on: { click: function () { app.pickFiles('audio/*', false).then(function (f) { if (f[0]) TBE.io.replaceMedia(app, mclips[0].mediaId, f[0]); }); } } }, 'Replace music file…') : null
    ]));
    out.push(h('div.field', [h('label', { title: 'Music is OFF by default. Only your own (or licensed) music.' }, 'Music on'), mon]));
    out.push(h('div.field', [h('label', 'Music volume'), mvol]));
    out.push(h('div.field', [h('label', { title: 'Silence the music in this panel while you capture picture-only, without changing the project. Exports are not affected.' }, 'Mute music here (picture-only capture)'), mmute]));
    mclips.forEach(function (c) {
      var li = h('div.li' + (app.sel.kind === 'clip' && app.sel.has(c.id) ? '.sel' : ''), [h('span.dot', { style: { background: m.enabled ? '#b8a7d9' : '#5a554d' } }),
        h('div.grow', [h('div.t1', c.name), h('div.t2', (c.loop ? 'loops · ' : '') + 'starts ' + U.fmtTC(c.start, p.settings.fps) + ' · ' + U.round(C.len(p, c), 1) + ' s · fades ' + c.fadeIn + ' / ' + c.fadeOut + ' s')])]);
      li.addEventListener('click', function () { app.sel.set('clip', [c.id]); });
      out.push(li);
    });
    out.push(h('div.hint', 'Music sits on its own lane at the bottom of the timeline: trim, move, loop and fade it like any clip. It never moves when you ripple-edit narration, never drives the comms waveform and never changes the briefing length.'));

    /* ---- panel playback + export ---- */
    var mv = h('input', { type: 'range', min: 0, max: 1.5, step: 0.01, value: p.audio.volume });
    mv.addEventListener('input', function () { app.store.commit('Master volume', function (pp) { pp.audio.volume = parseFloat(mv.value); }, { coalesce: 'mvol', source: 'inspector' }); tr.applyVolumes(); });
    var mt = h('input', { type: 'checkbox', checked: tr.muted });
    mt.addEventListener('change', function () { tr.setMuted(mt.checked); });
    out.push(h('div.sep'), h('div.panel-title', 'Playback in this panel'),
      h('div.field', [h('label', 'Volume'), mv]),
      h('div.field', [h('label', { title: 'The clock keeps running - useful when you capture picture only' }, 'Mute all audio here'), mt]),
      h('div.hint', 'The clean stage window never plays sound, so an OBS window capture records picture only.'));
    out.push(h('div.sep'), h('div.panel-title', 'Export audio for DaVinci Resolve'),
      h('div.row', [
        h('button.btn.small', { on: { click: function () { ae.exportAudio(app, 'narration'); } } }, 'Narration .wav'),
        h('button.btn.small', { on: { click: function () { ae.exportAudio(app, 'music'); } } }, 'Music .wav'),
        h('button.btn.small', { on: { click: function () { ae.exportAudio(app, 'mix'); } } }, 'Mix .wav')
      ]),
      h('div.hint', 'Renders your EDITED clips (trims, splits, gaps, fades, volume) to a WAV at your sound card\'s rate (usually 48 kHz; the file name says which) that starts at 00:00 of the briefing - drop it under the stage recording in Resolve and it lines up. Separate narration / music files are easiest to mix.'));
    return out;
  };

  /* ---------------- speakers ---------------- */
  Panels.prototype.speakers = function () {
    var app = this.app, p = app.store.project;
    var out = [h('div.panel-title', ['Speakers', h('span.spacer'), h('button.btn.small.primary', { on: { click: function () { app.addSpeaker(); } } }, '+ Speaker')])];
    out.push(h('div.hint', 'Speakers 1-4 have deck buttons and keys 1-4 (Q / W = previous / next). Click a speaker to edit name, role, portrait, colours and their own communications look (layout, colours, waveform, transition) - one comms panel shows them all.'));
    var list = h('div.list', p.speakers.map(function (s, i) {
      var li = h('div.li' + (app.sel.kind === 'speaker' && app.sel.has(s.id) ? '.sel' : ''), [
        h('span.dot', { style: { background: s.color } }),
        h('div.grow', [h('div.t1', (i < 4 ? (i + 1) + '. ' : '') + s.name), h('div.t2', s.role + ' · ' + s.callsign)]),
        h('button.btn.small.ghost', { title: 'Move up', on: { click: function (e) { e.stopPropagation(); app.store.commit('Reorder speakers', function (pp) { if (i > 0) { var x = pp.speakers.splice(i, 1)[0]; pp.speakers.splice(i - 1, 0, x); } }); } } }, '▲'),
        h('button.btn.small.ghost', { title: 'Duplicate', on: { click: function (e) { e.stopPropagation(); app.store.commit('Duplicate speaker', function (pp) { var c = U.clone(pp.speakers[i]); c.id = U.uid('spk'); c.name += ' COPY'; pp.speakers.splice(i + 1, 0, c); }); } } }, '⧉'),
        h('button.btn.small.ghost', { title: 'Delete', on: { click: function (e) { e.stopPropagation(); app.store.commit('Delete speaker', function (pp) { pp.speakers.splice(i, 1); }); } } }, '✕')
      ]);
      li.addEventListener('click', function () { app.sel.set('speaker', [s.id]); });
      return li;
    }));
    out.push(list);
    /* status badges (CONNECTED, TRANSMITTING, SIGNAL LOST ...) */
    var commitS = function (label, fn, co) { app.store.commit(label, function (pp) { fn(pp.statuses, pp); }, co ? { coalesce: co, source: 'inspector' } : { rerender: true }); };
    out.push(h('div.sep'), h('div.panel-title', ['Status badges', h('span.spacer'),
      h('button.btn.small', { on: { click: function () { commitS('Add status', function (arr) { arr.push({ id: U.uid('st'), label: 'NEW STATUS', color: '#a59d8e', indicator: 'dot', effect: 'none' }); }); } } }, '+ Status')]));
    out.push(h('div.hint', 'Shown on communications panels. Each speaker has a default (Speaker properties); change it at any moment with a status event - deck button action "Status badge", or the buttons in a speaker\'s properties. "Static" makes the portrait break up (good for SIGNAL LOST).'));
    (p.statuses || []).forEach(function (st, i) {
      var lab = h('input', { type: 'text', value: st.label, style: { width: '120px' } });
      lab.addEventListener('input', function () { commitS('Status label', function (arr) { arr[i].label = lab.value.toUpperCase(); }, 'stl' + st.id); });
      var col = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(st.color) ? st.color : '#a59d8e' });
      col.addEventListener('input', function () { commitS('Status colour', function (arr) { arr[i].color = col.value; }, 'stc' + st.id); });
      var ind = h('select', { title: 'Indicator' }, S.STATUS_INDICATORS.map(function (o) { return h('option', { value: o[0], selected: o[0] === st.indicator }, o[1]); }));
      ind.addEventListener('change', function () { commitS('Status indicator', function (arr) { arr[i].indicator = ind.value; }); });
      var eff = h('select', { title: 'Effect on the panel' }, [['none', 'No effect'], ['static', 'Static (signal lost)']].map(function (o) { return h('option', { value: o[0], selected: o[0] === st.effect }, o[1]); }));
      eff.addEventListener('change', function () { commitS('Status effect', function (arr) { arr[i].effect = eff.value; }); });
      var del = h('button.btn.small.ghost', { title: 'Delete', on: { click: function () { commitS('Delete status', function (arr) { arr.splice(i, 1); }); } } }, '✕');
      out.push(h('div.strow', [col, lab, ind, eff, del]));
    });
    return out;
  };

  /* ---------------- camera ---------------- */
  Panels.prototype.camera = function () {
    var app = this.app, p = app.store.project, A = TBE.actions, pv = app.preview;
    var out = [h('div.panel-title', ['Camera presets', h('span.spacer'), h('button.btn.small.primary', { title: 'Save the camera shown in the preview as a new preset', on: { click: function () { app.addPresetFromView(); } } }, '+ From view')])];
    out.push(h('div.hint', 'Presets 1-4: keys 5-8. Presets 5-8: Shift+5-8. Click a preset to edit it; the star marks the start camera.'));
    out.push(h('div.list', p.camera.presets.map(function (c, i) {
      var key = i < 8 ? A.keyLabel(A.bindingFor(app, 'camera.' + (i + 1))) : '';
      var li = h('div.li' + (app.sel.kind === 'preset' && app.sel.has(c.id) ? '.sel' : ''), [
        h('span.badge', i < 8 ? String(i + 1) : '·'),
        h('div.grow', [h('div.t1', (p.camera.start === c.id ? '★ ' : '') + c.name), h('div.t2', 'zoom ' + U.round(c.pose.zoom, 2) + '  tilt ' + c.pose.rx + '°  turn ' + c.pose.ry + '°  roll ' + c.pose.rz + '°' + (key ? '  ·  key ' + key : ''))]),
        h('button.btn.small.ghost', { title: 'Move up', on: { click: function (e) { e.stopPropagation(); app.store.commit('Reorder presets', function (pp) { if (i > 0) { var x = pp.camera.presets.splice(i, 1)[0]; pp.camera.presets.splice(i - 1, 0, x); } }); } } }, '▲'),
        h('button.btn.small.ghost', { title: 'Delete', disabled: p.camera.presets.length <= 1, on: { click: function (e) { e.stopPropagation(); app.store.commit('Delete preset', function (pp) { pp.camera.presets.splice(i, 1); }); } } }, '✕')
      ]);
      li.addEventListener('click', function () { app.sel.set('preset', [c.id]); pv.setCameraOverride(TBE.Evaluator.presetPose(p, c)); });
      return li;
    })));
    // live adjust
    var ov = pv.cameraOverride;
    var use = h('input', { type: 'checkbox', checked: !!ov });
    use.addEventListener('change', function () { pv.setCameraOverride(use.checked ? U.clone(pv.currentCamera()) : null); });
    out.push(h('div.sep'), h('div.panel-title', 'Adjust camera (preview only)'),
      h('label.row', [use, ' Use this camera in the preview instead of the timeline camera']));
    var pose = ov || pv.currentCamera();
    var sl = function (k, label, min, max, step) {
      var r = h('input', { type: 'range', min: min, max: max, step: step, value: pose[k], disabled: !ov });
      var n = h('input', { type: 'number', min: min, max: max, step: step, value: U.round(pose[k], 2), disabled: !ov });
      var apply = function (v) { if (!pv.cameraOverride) return; pv.cameraOverride[k] = v; pv.setCameraOverride(pv.cameraOverride, true); };
      r.addEventListener('input', function () { n.value = r.value; apply(parseFloat(r.value)); });
      n.addEventListener('input', function () { var v = parseFloat(n.value); if (isFinite(v)) { r.value = v; apply(v); } });
      return h('div.field', [h('label', label), h('div.rangebox', [r, n])]);
    };
    out.push(sl('x', 'Look at X', -2000, 4000, 1), sl('y', 'Look at Y', -2000, 3000, 1), sl('tz', 'Look at depth', -600, 600, 1), sl('zoom', 'Zoom', 0.1, 6, 0.01),
      sl('rx', 'Tilt X °', -85, 85, 0.5), sl('ry', 'Turn Y °', -85, 85, 0.5), sl('rz', 'Roll Z °', -180, 180, 0.5), sl('persp', 'Lens (px)', 300, 6000, 10));
    out.push(h('div.row', [
      h('button.btn.small', { disabled: !ov, on: { click: function () { app.addPresetFromView(); } } }, 'Save as new preset'),
      h('button.btn.small', { disabled: !ov || app.sel.kind !== 'preset', title: 'Overwrite the selected preset with this view', on: { click: function () { var id = app.sel.first(); app.store.commit('Update preset', function (pp) { pp.camera.presets.forEach(function (c) { if (c.id === id) c.pose = TBE.camera.normalize(pv.cameraOverride); }); }); } } }, 'Update selected preset'),
      h('button.btn.small', { disabled: !ov, title: 'Place a camera move to this exact view at the playhead (EDIT) or record it (DIRECTOR)', on: { click: function () { app.actions.perform(app, [{ a: 'camera', p: { pose: U.clone(pv.cameraOverride) }, d: 1.4, e: 'inOutCubic' }], { label: 'camera view' }); } } }, 'Use this view now')
    ]));
    out.push(h('div.hint', 'Tip: tick the box, then drag the sliders - or in the preview: mouse wheel = zoom, right-drag = move, Alt + drag = tilt / turn.'));
    /* camera keyframes of the active take */
    var take = S.activeTake(p), fps = p.settings.fps;
    var kfs = take.events.filter(function (e) { return e.a === 'camera' && e.p && e.p.kf; }).sort(function (a, b) { return a.t - b.t; });
    out.push(h('div.sep'), h('div.panel-title', ['Camera keyframes', h('span.spacer'),
      h('button.btn.small.primary', { title: 'Store the view shown in the preview as a keyframe at the playhead (P). The camera glides from the previous camera view and arrives here at this time.', on: { click: function () { app.actions.trigger(app, 'camera.keyframe'); app.panels.render(); } } }, '◆ Keyframe at playhead')]));
    out.push(h('div.hint', 'Set a view (tick the box above, adjust), put the playhead where the camera should ARRIVE, press ◆ (or P). Repeat later in the timeline - the camera glides between your keyframes. Drag ◆ on the timeline to retime; click it to edit values, easing and transition length.'));
    kfs.forEach(function (ev, i) {
      var li = h('div.li' + (app.sel.kind === 'event' && app.sel.has(ev.id) ? '.sel' : ''), [
        h('span.badge', '◆'),
        h('div.grow', [h('div.t1', U.fmtTC(ev.t, fps) + (ev.off ? '  (off)' : '')), h('div.t2', 'zoom ' + U.round(ev.p.pose ? ev.p.pose.zoom : 1, 2) + '  tilt ' + U.round(ev.p.pose ? ev.p.pose.rx : 0, 1) + '°  ' + (ev.e || 'inOutCubic') + (ev.d != null ? '  ·  ' + ev.d + ' s' : '  ·  whole gap'))]),
        h('button.btn.small.ghost', { title: 'Show this keyframe view in the preview', on: { click: function (e) { e.stopPropagation(); pv.setCameraOverride(U.clone(ev.p.pose || {})); } } }, 'view'),
        h('button.btn.small.ghost', { title: 'Overwrite with the view shown in the preview', on: { click: function (e) { e.stopPropagation(); var cam = pv.currentCamera(); app.store.commit('Update keyframe', function (pp) { S.activeTake(pp).events.forEach(function (x) { if (x.id === ev.id) x.p.pose = TBE.camera.normalize(cam); }); }); } } }, 'update'),
        h('button.btn.small.ghost', { title: 'Duplicate this keyframe at the playhead (same view)', on: { click: function (e) { e.stopPropagation(); var T = app.transport.now(); if (p.settings.snap) T = U.snap(T, fps); var c = U.clone(ev); c.id = U.uid('ev'); c.t = Math.abs(T - ev.t) < 1 / fps ? U.snap(ev.t + 1, fps) : T; c.src = 'manual'; app.store.commit('Duplicate keyframe', function (pp) { S.activeTake(pp).events.push(c); }); app.sel.set('event', [c.id]); } } }, '⧉'),
        h('button.btn.small.ghost', { title: 'Delete keyframe', on: { click: function (e) { e.stopPropagation(); app.store.commit('Delete keyframe', function (pp) { var tk = S.activeTake(pp); tk.events = tk.events.filter(function (x) { return x.id !== ev.id; }); }); } } }, '✕')
      ]);
      li.addEventListener('click', function () { app.transport.seek(ev.t); app.sel.set('event', [ev.id]); });
      out.push(li);
    });
    if (!kfs.length) out.push(h('div.hint', 'No keyframes in "' + take.name + '" yet.'));
    return out;
  };

  /* ---------------- project ---------------- */
  Panels.prototype.projectTab = function () {
    var app = this.app, p = app.store.project;
    var name = h('input', { type: 'text', value: p.name });
    name.addEventListener('input', function () { app.store.commit('Rename project', function (pp) { pp.name = name.value; }, { coalesce: 'pname', source: 'inspector' }); });
    var list = h('div.list');
    TBE.Storage.listProjects().then(function (rows) {
      rows.forEach(function (r) {
        var li = h('div.li' + (r.id === p.id ? '.sel' : ''), [h('div.grow', [h('div.t1', r.name), h('div.t2', 'saved ' + new Date(r.modified).toLocaleString())]),
          r.id !== p.id ? h('button.btn.small.ghost', { title: 'Delete this project from the browser', on: { click: function (e) { e.stopPropagation(); TBE.dialogs.confirm('Delete "' + r.name + '" from this browser? (Exported files on your PC are not affected.)', 'Delete').then(function (ok) { if (ok) TBE.Storage.deleteProject(r.id).then(function () { app.panels.render(); }); }); } } }, '✕') : null]);
        li.addEventListener('click', function () { if (r.id !== p.id) app.openProject(r.id); });
        list.appendChild(li);
      });
    });
    var usage = h('div.hint');
    app.checkStorage().then(function (info) {
      U.clear(usage);
      if (info.quota) usage.appendChild(document.createTextNode('Browser storage used: ' + U.bytes(info.usage) + ' of about ' + U.bytes(info.quota) + ' (' + Math.round(info.usage / info.quota * 100) + '%). '));
      usage.appendChild(document.createTextNode(info.persisted ? 'Storage is marked as permanent (the browser will not clear it on its own).' : 'Storage is NOT marked as permanent: the browser may clear it when the disk is nearly full - keep .zip packages of your briefings.'));
    });
    return [
      h('div.panel-title', 'This project'),
      h('div.field', [h('label', 'Name'), name]),
      h('div.row', [
        h('button.btn.small', { on: { click: function () { app.newProject(); } } }, 'New'),
        h('button.btn.small', { title: 'An exact copy (takes and audio included)', on: { click: function () { app.duplicateProject(); } } }, 'Duplicate'),
        h('button.btn.small', { title: 'A new case with this look: scenes, elements, speakers, camera presets, deck buttons, music - but an empty take and no narration', on: { click: function () { app.newFromLayout(); } } }, 'New from layout…'),
        h('button.btn.small', { title: 'Load a demo briefing as a new project (your projects are not changed)', on: { click: function (e) {
          TBE.dialogs.menu(e.currentTarget, [
            { icon: '▶', label: '1.0 demo - "The Intruder Case" (56 s)', run: function () { app.loadDemo('1.0'); } },
            { icon: '·', label: 'Original 0.4 demo (31 s)', run: function () { app.loadDemo('0.4'); } }
          ]);
        } } }, 'Load demo ▾')
      ]),
      h('div.sep'), h('div.panel-title', 'Save & share'),
      h('div.row', [h('button.btn.small', { title: 'Settings only. Media is referenced by id and must already be in this browser.', on: { click: function () { TBE.io.saveJSON(app.store.project); } } }, 'Save settings (.json)'),
        h('button.btn.small.primary', { title: 'Everything: settings + every picture, video and audio file', on: { click: function () { TBE.io.exportPackage(app); } } }, 'Export package (.zip)')]),
      h('div.row', [h('button.btn.small', { on: { click: function () { app.pickFiles('.json,.zip,application/json,application/zip', false).then(function (f) { if (f[0]) app.importProjectFile(f[0]); }); } } }, 'Import project (.json / .zip)…'),
        h('button.btn.small', { title: 'Earlier versions of this project kept in this browser (every 5 minutes of editing, and whenever it was opened)', on: { click: function () { app.panels.restorePoints(); } } }, 'Restore points…')]),
      h('div.hint', [h('b', '.json'), ' = only the settings (small; media must already be in this browser). ', h('b', '.zip'), ' = a complete, portable copy with all media - use it for backups and to move a briefing to another PC. Your work also autosaves in this browser every few seconds.']),
      h('div.sep'), h('div.panel-title', 'Projects in this browser'), list,
      h('div.sep'), h('div.row', [h('button.btn.small', { on: { click: function () { TBE.dialogs.shortcuts(app); } } }, 'Keyboard shortcuts…'), h('button.btn.small', { on: { click: function () { TBE.dialogs.log(); } } }, 'Show log')]),
      usage
    ];
  };

  /* restore points: earlier versions of the current project, opened as a COPY (nothing is overwritten) */
  Panels.prototype.restorePoints = function () {
    var app = this.app, p = app.store.project;
    TBE.Storage.listRestorePoints(p.id).then(function (list) {
      var body = h('div', [h('div.hint', 'Earlier versions of "' + p.name + '" kept in this browser: one when the project was opened and one every 5 minutes of editing (the last ' + TBE.Storage.RP_MAX + '). Opening one creates a COPY - your current project stays as it is.')]);
      if (!list.length) body.appendChild(h('div.hint', 'No restore points yet - they appear while you work.'));
      var m;
      list.forEach(function (r) {
        body.appendChild(h('div.li', [h('div.grow', [h('div.t1', new Date(r.time).toLocaleString() + ' · ' + r.label), h('div.t2', (r.name || '') + ' · ' + U.bytes(r.size))]),
          h('button.btn.small', { on: { click: function () {
            TBE.Storage.getRestorePoint(p.id, r.index).then(function (old) {
              if (!old) return;
              old.id = U.uid('prj'); old.name = (old.name || p.name) + ' (restored ' + new Date(r.time).toLocaleString() + ')';
              m.close();
              app.saveNow().then(function () { app.loadProjectObject(old, 'Opened the restore point as a copy: "' + old.name + '". The original project is unchanged (Project tab › Projects in this browser).'); });
            });
          } } }, 'Open as a copy')]));
      });
      m = TBE.dialogs.modal('Restore points', body, [{ label: 'Close', primary: true }], { width: 'min(640px, 94vw)' });
    });
  };

  /* ---------------- export (phase 7) ---------------- */
  Panels.prototype.exportTab = function () {
    var app = this.app, p = app.store.project, X = TBE.exporter, fps = p.settings.fps, r = X.range(app), ex = p.settings.export;
    var commitX = function (label, fn, rr) { app.store.commit(label, function (pp) { fn(pp.settings.export, pp); }, { source: 'inspector', rerender: rr !== false }); app.panels.render(); };
    var tc = function (val, onSet) {
      var i = h('input', { type: 'text', value: U.fmtTC(val, fps), style: { width: '92px' } });
      i.addEventListener('change', function () { var v = U.parseTime(i.value, fps); if (isFinite(v)) onSet(Math.max(0, U.snap(v, fps))); else i.value = U.fmtTC(val, fps); });
      return i;
    };
    var out = [h('div.panel-title', 'Export for DaVinci Resolve')];
    out.push(h('div.hint', 'Everything here uses the same range and the same timeline, so picture (OBS recording or PNG frames) and audio (WAV) line up frame-accurately in Resolve.'));
    /* take + range */
    var takeSel = h('select', p.takes.map(function (t) { return h('option', { value: t.id, selected: t.id === p.activeTakeId }, t.name); }));
    takeSel.addEventListener('change', function () { app.setActiveTake(takeSel.value); app.panels.render(); });
    out.push(h('div.fgroup', 'Take & range'));
    out.push(h('div.field', [h('label', 'Take'), takeSel]));
    out.push(h('div.field', [h('label', 'Start'), h('div.inl', [tc(r.start, function (v) { commitX('Export start', function (e) { e.start = v; }); }), h('button.btn.small', { title: 'Set to the playhead', on: { click: function () { var t = U.snap(app.transport.now(), fps); commitX('Export start', function (e) { e.start = t; }); } } }, '⇤ playhead')])]));
    out.push(h('div.field', [h('label', 'End'), h('div.inl', [tc(r.end, function (v) { commitX('Export end', function (e) { e.end = v; }); }), h('button.btn.small', { title: 'Set to the playhead', on: { click: function () { var t = U.snap(app.transport.now(), fps); commitX('Export end', function (e) { e.end = t; }); } } }, 'playhead ⇥')])]));
    out.push(h('div.row.wrap', [
      h('button.btn.small', { title: 'The whole timeline', on: { click: function () { commitX('Export range', function (e) { e.start = 0; e.end = 0; }); } } }, 'Whole timeline'),
      h('button.btn.small', { title: 'Use the timeline loop range (Shift+drag on the ruler)', on: { click: function () { var L = app.transport.loop || {}; if (!(L.b > L.a)) { app.toast('No loop range set - Shift+drag on the timeline ruler first.'); return; } commitX('Export range', function (e) { e.start = L.a; e.end = L.b; }); } } }, 'Use loop range'),
      h('button.btn.small', { title: 'Play the range in this panel', on: { click: function () { X.previewRange(app); } } }, '▶ Preview range')
    ]));
    out.push(h('div.hint', 'Duration ' + U.fmtTC(r.dur, fps) + ' (' + U.round(r.dur, 2) + ' s). Seeking to the start shows exactly the state at that moment (scenes, camera, footage, effects) - nothing has to be played from 00:00.'));
    /* output profile (1.1): resolution + frame rate of the exact stage and the PNG frames */
    out.push(h('div.fgroup', 'Output profile'));
    var curId = X.profileId(r.res, r.fps);
    var profSel = h('select', TBE.PROFILES.map(function (q) { return h('option', { value: q.id, selected: q.id === curId }, q.label); })
      .concat([h('option', { value: '', selected: !curId, disabled: !!curId }, 'Other (choose below)')]));
    profSel.addEventListener('change', function () { var q = X.profile(profSel.value); if (q) commitX('Output profile', function (e) { e.res = q.h; e.fps = q.fps; }, false); });
    var resSel = h('select', TBE.RESOLUTIONS.map(function (rh) { var o = TBE.outSize(rh); return h('option', { value: rh, selected: rh === r.res, title: o.w + '×' + o.h }, rh + 'p'); }));
    resSel.addEventListener('change', function () { commitX('Output resolution', function (e) { e.res = parseInt(resSel.value, 10); }, false); });
    var pf = h('select', [24, 25, 30, 60].map(function (f) { return h('option', { value: f, selected: f === r.fps }, f + ' fps'); }));
    pf.addEventListener('change', function () { commitX('Frame rate', function (e) { e.fps = parseInt(pf.value, 10); }, false); });
    out.push(h('div.field', [h('label', 'Profile'), profSel]));
    out.push(h('div.field', [h('label', 'Resolution · rate'), h('div.inl', [resSel, pf])]));
    var fit = X.screenFits(r.res);
    out.push(h('div.hint', r.res === 1080 ? 'The original output: 1920×1080, exactly the design canvas.'
      : 'Same layout as 1080p (scenes are designed on the 1920×1080 canvas), drawn with ' + r.w + '×' + r.h + ' pixels: text, lines, shapes and effects at full resolution. Pictures and footage keep their own resolution - "Check media detail" names the ones that will look softer.'));
    if (r.fps === 60) out.push(h('div.hint', '60 fps: every frame is calculated at its own moment (camera, routes, fades, transitions, panels, footage). Random texture (grain, glitch jitter, decode letters) still changes 30 times per second, as designed.' + (fps === 30 ? ' Events snap to the 30 fps timeline grid - set the grid to 60 fps in Project settings to place events between two 30 fps frames.' : '')));
    if (r.fps !== 60 && r.fps !== 30) out.push(h('div.hint', r.fps + ' fps is for PNG frames; the stage window and OBS always play in real time.'));
    out.push(fit.fits ? h('div.hint', 'This screen (' + fit.sw + '×' + fit.sh + ') can show the exact ' + r.w + '×' + r.h + ' stage for OBS.')
      : h('div.warnbox', 'This screen is ' + fit.sw + '×' + fit.sh + ': an exact ' + r.w + '×' + r.h + ' stage window does not fit on it, so OBS cannot record this size. Export PNG frames instead - they are rendered off screen at ' + r.w + '×' + r.h + ', whatever the screen.'));
    var detail = h('div.hint');
    out.push(h('div.row.wrap', [h('button.btn.small', { title: 'Which pictures and videos are shown bigger than their own pixels at this output size (sampled over the range)', on: { click: function () {
      detail.textContent = 'Checking…';
      setTimeout(function () {
        var rep = X.mediaDetail(app, r);
        detail.textContent = rep.text;
        if (rep.soft.length) TBE.log('info', 'Media detail at ' + r.w + '×' + r.h + ': ' + rep.soft.map(function (m) { return m.name + ' (' + m.ratio + '×)'; }).join(', '));
      }, 20);
    } } }, 'Check media detail')]));
    out.push(detail);
    /* picture / background */
    out.push(h('div.fgroup', 'Background'));
    var bg = p.settings.background;
    var bgSel = h('select', [['black', 'Dark briefing background'], ['custom', 'Custom colour'], ['green', 'Chroma key colour'], ['transparent', 'Transparent (PNG frames / OBS browser source)']].map(function (o) { return h('option', { value: o[0], selected: o[0] === bg }, o[1]); }));
    bgSel.addEventListener('change', function () { app.store.commit('Background', function (pp) { pp.settings.background = bgSel.value; }, { source: 'inspector' }); app.panels.render(); });
    out.push(h('div.field', { title: 'This is the project background: it changes the stage window too.' }, [h('label', 'Stage background'), bgSel]));
    if (bg === 'green') {
      var cc = h('input', { type: 'color', value: p.settings.chromaColor || '#00ff00' });
      cc.addEventListener('change', function () { app.store.commit('Chroma colour', function (pp) { pp.settings.chromaColor = cc.value; }, { source: 'inspector' }); });
      var safe = h('input', { type: 'checkbox', checked: p.settings.chromaSafe !== false });
      safe.addEventListener('change', function () { app.store.commit('Chroma safe', function (pp) { pp.settings.chromaSafe = safe.checked; }, { source: 'inspector' }); });
      out.push(h('div.field', [h('label', 'Key colour'), h('div.inl', [cc, h('button.btn.small.ghost', { title: 'Back to pure green', on: { click: function () { app.store.commit('Chroma colour', function (pp) { pp.settings.chromaColor = '#00ff00'; }, { source: 'inspector' }); app.panels.render(); } } }, '#00FF00')])]));
      out.push(h('div.field', { title: 'Removes glows and soft shadows: their half-transparent edges mix with the key colour and leave a fringe after keying.' }, [h('label', 'Chroma-safe (no glows)'), safe]));
      out.push(h('div.hint', 'Grain, scanlines, vignette and tint switch off automatically on a key colour. Antialiased edges still blend a little with the key colour - the Resolve keyer cleans that up; transparent PNG frames avoid it completely.'));
    }
    /* OBS */
    out.push(h('div.fgroup', 'Record the stage with OBS'));
    var lead = h('input', { type: 'number', min: 0, max: 10, step: 0.5, value: ex.leadIn == null ? 2 : ex.leadIn, style: { width: '64px' } });
    lead.addEventListener('change', function () { var v = parseFloat(lead.value); commitX('Lead-in', function (e) { e.leadIn = isFinite(v) ? Math.max(0, v) : 2; }, false); });
    var after = h('select', [['hold', 'Hold the last frame'], ['blank', 'Blank to the background']].map(function (o) { return h('option', { value: o[0], selected: o[0] === (ex.afterEnd || 'hold') }, o[1]); }));
    after.addEventListener('change', function () { commitX('After the end', function (e) { e.afterEnd = after.value; }, false); });
    out.push(h('div.row.wrap', [
      h('button.btn.small', { title: 'Opens the clean stage at exactly ' + r.w + 'x' + r.h + ' pixels (stage.html?' + X.stageArg(r.res) + '). Tip: on a screen of exactly this size, the normal stage window in fullscreen (double-click) is the same.', on: { click: function () {
        if (!fit.fits) TBE.log('warn', 'An exact ' + r.w + '×' + r.h + ' stage does not fit on this ' + fit.sw + '×' + fit.sh + ' screen - OBS would capture only part of it. For this size, export PNG frames.');
        var w = app.link.openStage(X.stageArg(r.res)); if (!w) TBE.log('error', 'Pop-up blocked - allow pop-ups or open stage.html?' + X.stageArg(r.res) + ' yourself.'); else setTimeout(function () { app.link.send('project', app.store.project); app.sendClock && app.sendClock(); }, 400); } } }, 'Open stage (exact ' + r.w + '×' + r.h + ')'),
      h('button.btn.small', { title: 'Seek to the range start, paused: the stage shows the exact first frame', on: { click: function () { X.arm(app); } } }, '1. Arm (show start)'),
      h('button.btn.small.primary', { title: 'Hold the first frame for the lead-in, play the range, stop at its end', on: { click: function () { X.play(app); } } }, '2. Play range'),
      h('button.btn.small', { on: { click: function () { X.stop(app); } } }, '■ Stop')
    ]));
    out.push(h('div.field', [h('label', 'Lead-in (s)'), lead]));
    out.push(h('div.field', [h('label', 'After the end'), after]));
    out.push(h('div#exportStatus.exstatus', X.lastStatus || 'Not running.'));
    out.push(h('div.hint', ['The engine does not start or stop OBS - you press Start / Stop Recording there. Set OBS to ' + r.w + '×' + r.h + ' and ' + (r.fps === 60 ? '60' : '30') + ' FPS for this profile; the stage plays at the refresh rate of your screen (60 fps needs a 60 Hz or faster screen). ', h('a', { href: 'docs/EXPORT-GUIDE.md', target: '_blank' }, 'Export guide'), ' has the OBS and Resolve settings.']));
    /* PNG frames */
    out.push(h('div.fgroup', 'PNG frame sequence (with transparency)'));
    var pbg = h('select', [['transparent', 'Transparent (RGBA)'], ['stage', 'As the stage background'], ['chroma', 'Chroma key colour']].map(function (o) { return h('option', { value: o[0], selected: o[0] === (ex.bg === 'stage' || ex.bg === 'chroma' ? ex.bg : 'transparent') }, o[1]); }));
    pbg.addEventListener('change', function () { commitX('Frame background', function (e) { e.bg = pbg.value; }, false); });
    var tgt = h('select', [['folder', 'Into a new folder (recommended)'], ['zip', 'As ZIP download(s) (short ranges)']].map(function (o) { return h('option', { value: o[0], selected: o[0] === (ex.folder === false ? 'zip' : 'folder') }, o[1]); }));
    tgt.addEventListener('change', function () { commitX('Frame target', function (e) { e.folder = tgt.value === 'folder'; }, false); });
    var nFrames = Math.max(1, Math.round(r.dur * r.fps));
    out.push(h('div.field', [h('label', 'Size · rate'), h('span.hint', r.w + '×' + r.h + ' · ' + r.fps + ' fps (Output profile above)')]));
    out.push(h('div.field', [h('label', 'Background'), pbg]));
    out.push(h('div.field', [h('label', 'Save'), tgt]));
    var prog = h('div.exprog', X.busy ? 'An export is running…' : ''), sig = X.sig || (X.sig = { cancel: false });
    var mmss = function (sec) { sec = Math.max(0, Math.round(sec)); return sec >= 60 ? Math.floor(sec / 60) + ' min ' + String(sec % 60).padStart(2, '0') + ' s' : sec + ' s'; };
    var go = h('button.btn.small.primary', { disabled: !!X.busy, on: { click: function () {
      var nNow = Math.max(1, Math.round(r.dur * r.fps)), est = X.estimate(r.res);
      // a lot of frames or data (more than a minute at 30 fps, or more than about 6 GB): say what it costs first
      if ((nNow > 1800 || nNow * est.bytes > 6e9) && !go.confirmed) {
        TBE.dialogs.confirm(nNow + ' frames at ' + r.w + '×' + r.h + ' are a lot: at about ' + U.bytes(est.bytes) + ' per frame that is roughly ' + U.bytes(nNow * est.bytes) + ' and ' + mmss(nNow * est.sec) + ' or more of rendering (measured on a test PC; yours may differ).\n' + (fit.fits ? 'For long ranges, recording the stage with OBS is usually the better route. ' : 'Tip: export long briefings in several shorter ranges. ') + 'Export the frames anyway?', 'Export frames').then(function (ok) { if (ok) { go.confirmed = true; go.click(); go.confirmed = false; } });
        return;
      }
      sig.cancel = false; go.disabled = true; cancel.disabled = false;
      var t0 = performance.now();
      prog.textContent = tgt.value === 'folder' ? 'Choose the folder - a new subfolder is created inside it…' : 'Starting…';
      X.exportFrames(app, { start: r.start, end: r.end, fps: r.fps, res: r.res, bg: pbg.value, target: tgt.value, signal: sig, onProgress: function (i, n, ms, bytes) {
        var per = bytes / i;
        prog.textContent = 'Frame ' + i + ' / ' + n + ' · about ' + mmss((n - i) * ms / 1000) + ' left · ' + U.bytes(bytes) + ' so far (≈ ' + U.bytes(per * n) + ' in total)';
        app.setProgress && app.setProgress('PNG frames', i / n);
      } })
        .then(function (res) { prog.textContent = 'Done: ' + res.n + ' frames, ' + U.bytes(res.bytes) + ' (' + res.where + ') in ' + mmss((performance.now() - t0) / 1000) + '.'; TBE.log('ok', 'PNG sequence exported: ' + res.n + ' frames - ' + res.where + '.'); },
          function (e) { prog.textContent = e.message; TBE.log(e.cancelled ? 'info' : 'error', 'Frame export: ' + e.message, e.detail); })
        .then(function () { go.disabled = false; cancel.disabled = true; app.setProgress && app.setProgress(null); });
    } } }, 'Export ' + nFrames + ' PNG frames…');
    var cancel = h('button.btn.small', { disabled: !X.busy, title: 'Stops after the current frame', on: { click: function () { sig.cancel = true; prog.textContent = 'Cancelling after the current frame…'; } } }, 'Cancel');
    out.push(h('div.row.wrap', [go, cancel,
      h('button.btn.small', { title: 'Export only the frame at the playhead, to check the look', on: { click: function () { X.exportStill(app, app.transport.now(), pbg.value, r.res).catch(function (e) { TBE.log('error', e.message); }); } } }, 'One frame (playhead)')]));
    out.push(prog);
    var e1 = X.estimate(r.res);
    out.push(h('div.hint', 'At ' + r.w + '×' + r.h + ': about ' + U.bytes(e1.bytes) + ' and ' + U.round(e1.sec, 1) + ' s per frame on the test PC → this range ≈ ' + U.bytes(nFrames * e1.bytes) + ', ' + mmss(nFrames * e1.sec) + '.'));
    out.push(h('div.hint', 'Rendered frame by frame - not a screen recording, so no frame is ever dropped and the screen size does not matter. Videos are seeked to the exact source time for every frame. A folder export always goes into a NEW subfolder (nothing is overwritten). ZIP downloads are split into parts of up to ' + X.PART_FRAMES + ' frames - your browser may ask once to allow several downloads. PNG frames are big: for long ranges at 1080p or 1440p, recording the stage with OBS is faster.'));
    /* audio */
    out.push(h('div.fgroup', 'Audio of the range (WAV)'));
    var aud = function (which, label) { return h('button.btn.small', { on: { click: function () { X.exportAudio(app, which).then(function (n) { TBE.log('ok', 'Exported ' + n + ' - it starts at the range start, like the picture.'); }, function (e) { TBE.log('warn', e.message); }); } } }, label); };
    out.push(h('div.row.wrap', [aud('mix', 'Mix (all categories that are on)'), aud('narration', 'Narration'), aud('dialogue', 'Dialogue'), aud('music', 'Music'), aud('video', 'Video sound')]));
    out.push(h('div.hint', 'Categories switched off in the Audio tab are left out of the mix. "Mute here" does not affect exports.'));
    return out;
  };

  TBE.Panels = Panels;
})(window);
