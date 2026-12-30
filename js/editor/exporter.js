/* =============================================================================
   EXPORT (phase 7)  -  getting a briefing into DaVinci Resolve (free version).

   1. OBS run       the stage window shows the exact first frame of the range,
                    you start recording in OBS, press "Play range": after an
                    optional lead-in it plays the range and stops by itself at
                    its end (holding the last frame or blanking to background).
                    The engine does NOT control OBS - you press record there.
   2. PNG sequence  real RGBA frames rendered one by one from the evaluator
                    (exact time per frame, no screen recording). Each frame is
                    the stage DOM drawn through an SVG <foreignObject> onto a
                    1920x1080 canvas. Video panels are seeked to the exact
                    source time and waited for before the frame is taken.
   3. WAV           the edited audio of the same range, as a mix or one file
                    per category (narration / dialogue / music / video sound).

   All three use the same range (project.settings.export.start / end) and the
   same evaluator, so they line up frame-accurately in Resolve.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema;
  var X = TBE.exporter = {};

  /* ---------- the range ---------- */
  X.range = function (app) {
    var p = app.store.project, ex = p.settings.export || {}, len = app.transport.length();
    var a = U.clamp(+ex.start || 0, 0, len), b = +ex.end > 0 ? U.clamp(+ex.end, 0, len) : len;
    if (b <= a) b = len;
    var fps = [24, 25, 30, 60].indexOf(+ex.fps) >= 0 ? +ex.fps : 30, out = TBE.outSize(ex.res);
    return { start: a, end: b, dur: b - a, fps: fps, res: out.h, w: out.w, h: out.h, profile: X.profileId(out.h, fps) };
  };
  /* 1.1: output profiles. id of a resolution + frame rate (null = not one of the presets, e.g. 1080p at 25 fps) */
  X.profileId = function (res, fps) { var m = TBE.PROFILES.filter(function (q) { return q.h === +res && q.fps === +fps; })[0]; return m ? m.id : null; };
  X.profile = function (id) { return TBE.PROFILES.filter(function (q) { return q.id === id; })[0] || null; };
  /* the stage URL for an output height: stage.html?obs (1080), ?obs=1440, ?obs=2160 */
  X.stageArg = function (res) { return +res === 1440 ? 'obs=1440' : +res === 2160 ? 'obs=2160' : 'obs'; };
  /* can the screen show an exact stage of this size? (physical pixels of the screen this panel is on) */
  X.screenFits = function (res) {
    var o = TBE.outSize(res), d = root.devicePixelRatio || 1, sw = Math.round(root.screen.width * d), sh = Math.round(root.screen.height * d);
    return { fits: sw >= o.w && sh >= o.h, sw: sw, sh: sh, w: o.w, h: o.h, dpr: d };
  };

  /* measured cost of one PNG frame per output height (1.1, test PC: Chromium, software rendering, the 1.0 demo;
     see docs/TEST-REPORT.md). Only used for the estimates shown before an export. */
  // measured 1.1: 1080p 0.26 s / 2.8-3.8 MB, 1440p 0.37 s / 4.6-6.3 MB, 4K 0.66 s / 8.9-12.8 MB (transparent - dark background);
  // the estimates round up a little for busier scenes and slower disks
  X.COST = { 1080: { bytes: 3.5e6, sec: 0.35 }, 1440: { bytes: 6.0e6, sec: 0.5 }, 2160: { bytes: 12e6, sec: 0.9 } };
  X.estimate = function (res) { return X.COST[+res] || X.COST[1080]; };

  /* 1.1: which pictures / videos are shown bigger than their own pixels at an output size, sampled over the range.
     ratio = output pixels per source pixel at the largest moment (1 = full detail, 2 = each source pixel covers 2x2). */
  X.mediaDetail = function (app, r) {
    var p = app.store.project, events = app.effectiveEvents ? app.effectiveEvents() : S.activeTake(p).events, out = TBE.outSize(r.res);
    var host = U.h('div', { style: { position: 'fixed', left: '-4000px', top: '0', width: '1920px', height: '1080px', overflow: 'hidden', pointerEvents: 'none', visibility: 'hidden' } });
    document.body.appendChild(host);
    var R = new TBE.Renderer(host, { editor: false }), E = new TBE.Evaluator(), worst = {};
    try {
      R.setProject(p); R.fit('exact');
      var els = p.elements.filter(function (el) { return (el.type === 'media' || el.type === 'map') && el.enabled && el.mediaId && p.media[el.mediaId] && p.media[el.mediaId].w > 0; });
      var steps = Math.min(240, Math.max(2, Math.ceil(r.dur / 0.25)));
      for (var i = 0; i <= steps && els.length; i++) {
        var t = r.start + (r.dur * i) / steps, st = E.state(p, events, t, 3);
        R.render(st, { audioT: t, playing: false });
        els.forEach(function (el) {
          var n = st.nodes[el.id]; if (!n || !(n.eff > 0.02)) return;
          // local magnification where the element is really on screen (a tilted map is much bigger near the
          // camera than far away, and most of a zoomed map is outside the picture): a 12 x 12 grid of probes
          var m = p.media[el.mediaId], e2 = R.effEl(el), M = R.matrixOf(e2), w = e2.w, hh = e2.h;
          if (!(w > 0 && hh > 0)) return;
          var k = (el.type === 'media' && el.fit === 'contain' ? Math.min : Math.max)(w / m.w, hh / m.h);   // element units per source px
          var dx = w / 240, dy = hh / 240, ratio = 0;
          for (var gx = 0; gx < 12; gx++) for (var gy = 0; gy < 12; gy++) {
            var x = (gx + 0.5) / 12 * w, y = (gy + 0.5) / 12 * hh, a = TBE.camera.project(M, x, y, 0);
            if (!(a.w > 0) || a.x < 0 || a.y < 0 || a.x > TBE.W || a.y > TBE.H) continue;      // not visible
            var bx = TBE.camera.project(M, x + dx, y, 0), by = TBE.camera.project(M, x, y + dy, 0);
            var loc = Math.max(Math.hypot(bx.x - a.x, bx.y - a.y) / dx, Math.hypot(by.x - a.x, by.y - a.y) / dy);   // screen px per element unit
            if (isFinite(loc)) ratio = Math.max(ratio, loc * k * out.scale);                    // output px per source px
          }
          if (!(ratio > 0)) return;
          if (!worst[el.id] || ratio > worst[el.id].ratio) worst[el.id] = { id: el.id, name: el.name || m.name, file: m.name, w: m.w, h: m.h, kind: m.kind, ratio: ratio, t: t, need: Math.ceil(m.w * ratio) };
        });
      }
    } finally { host.remove(); }
    var list = Object.keys(worst).map(function (k) { return worst[k]; }).sort(function (a, b) { return b.ratio - a.ratio; });
    var soft = list.filter(function (m) { return m.ratio > 1.15; }).map(function (m) { m.ratio = U.round(m.ratio, 1); m.at1080 = U.round(m.ratio / out.scale, 1); return m; });
    var text = !list.length ? 'No pictures or videos are visible in this range.'
      : !soft.length ? 'All ' + list.length + ' visible picture / video file(s) have enough pixels for ' + out.w + '×' + out.h + ' (shown at most 1.15× their own size).'
        : soft.length + ' of ' + list.length + ' visible file(s) are shown bigger than their own pixels at ' + out.w + '×' + out.h + ' and will look softer than text and graphics: ' +
          soft.map(function (m) { return '"' + m.file + '" (' + m.w + '×' + m.h + (m.kind === 'video' ? ' video' : '') + ') up to ' + m.ratio + '× enlarged at ' + U.fmtTC(m.t, p.settings.fps) + (out.scale > 1 ? ' (' + m.at1080 + '× at 1080p)' : '') + ' - a file about ' + m.need + ' px wide would be sharp there'; }).join('; ') +
          '. The engine cannot add detail that the file does not have: replace the file with a larger version (Media tab › Replace file… keeps every use), or accept the softer look.';
    return { list: list, soft: soft, text: text };
  };

  /* ---------- 1. OBS run ---------- */
  X.run = null;
  X.stageBlank = function (app, on) { app.link.send('stage-mode', { blank: !!on }); };
  /* a run only PLAYS the take: recording stops, and the timeline loop is paused so the range never jumps back (1.0) */
  function guard(app) {
    if (app.recording && app.setRecording) { app.setRecording(false); TBE.log('info', 'Recording stopped - a range run plays the take, it never records into it.'); }
    var L = app.transport.loop;
    if (L && L.on) { X.loopWasOn = true; L.on = false; }
  }
  function unguard(app) {
    if (X.loopWasOn) { X.loopWasOn = false; if (app.transport.loop) app.transport.loop.on = true; }
  }
  function stageCheck(app) {
    if (app.stageConnected && !app.stageConnected()) TBE.log('warn', 'No stage window is answering. Open it with "Open stage (exact size)" before you record - the run still plays here in the panel.');
  }
  /* show the first frame of the range on the stage (paused) */
  X.arm = function (app) {
    X.stop(app, true);
    guard(app); unguard(app);
    var r = X.range(app);
    if (app.mode === 'live') app.setMode('edit');
    app.transport.pause && app.transport.pause();
    app.transport.seek(r.start);
    X.stageBlank(app, false);
    app.sendClock && app.sendClock();
    stageCheck(app);
    X.status(app, 'ARMED - the stage shows ' + U.fmtTC(r.start, app.store.project.settings.fps) + '. Start recording in OBS, then press "Play range".');
  };
  X.play = function (app) {
    var p = app.store.project, r = X.range(app), ex = p.settings.export || {}, lead = Math.max(0, +ex.leadIn || 0);
    X.stop(app, true);
    guard(app);
    if (app.mode === 'live') app.setMode('edit');
    app.transport.pause && app.transport.pause();
    app.transport.seek(r.start);
    X.stageBlank(app, false);
    app.sendClock && app.sendClock();
    stageCheck(app);
    var run = X.run = { end: r.end, after: ex.afterEnd || 'hold', t0: performance.now(), lead: lead, timer: null };
    var tick = function () {
      if (X.run !== run) return;
      var el = (performance.now() - run.t0) / 1000;
      if (!run.started) {
        if (el < lead) { X.status(app, 'LEAD-IN ' + (lead - el).toFixed(1) + ' s - holding the first frame'); run.timer = setTimeout(tick, 50); return; }
        run.started = true;
        app.transport.play(r.start);
      }
      var t = app.transport.now();
      if (t >= run.end - 1e-3) {
        app.transport.pause && app.transport.pause();
        app.transport.seek(run.end);
        if (run.after === 'blank') X.stageBlank(app, true);
        X.status(app, 'DONE - the range ended at ' + U.fmtTC(run.end, p.settings.fps) + (run.after === 'blank' ? ' (stage blanked)' : ' (last frame held)') + '. Stop recording in OBS.');
        X.run = null; unguard(app);
        return;
      }
      if (!app.transport.playing) {          // paused by hand (Space / Stop) before the end
        X.status(app, 'STOPPED at ' + U.fmtTC(t, p.settings.fps) + ' - the range did not finish (playback was paused). Arm and play again for a complete take.');
        X.run = null; unguard(app);
        return;
      }
      X.status(app, 'PLAYING ' + U.fmtTC(t, p.settings.fps) + ' → ' + U.fmtTC(run.end, p.settings.fps));
      run.timer = setTimeout(tick, 15);
    };
    tick();
  };
  X.stop = function (app, quiet) {
    if (X.run) { clearTimeout(X.run.timer); X.run = null; if (app.transport.playing) app.transport.pause(); if (!quiet) X.status(app, 'Stopped.'); }
    unguard(app);
  };
  X.status = function (app, msg) { X.lastStatus = msg; var el = document.getElementById('exportStatus'); if (el) el.textContent = msg; };
  /* preview the range in the panel (no stage changes) */
  X.previewRange = function (app) {
    var r = X.range(app);
    X.stop(app, true);
    guard(app);
    app.transport.seek(r.start); app.transport.play(r.start);
    var run = X.run = { end: r.end, after: 'hold', t0: 0, timer: null, started: true };
    var tick = function () {
      if (X.run !== run) return;
      if (app.transport.now() >= r.end - 1e-3) { app.transport.pause(); app.transport.seek(r.end); X.run = null; unguard(app); return; }
      if (!app.transport.playing) { X.run = null; unguard(app); return; }
      run.timer = setTimeout(tick, 15);
    };
    tick();
  };

  /* ---------- 2. frames (PNG sequence) ---------- */
  /* the CSS a frame needs, as text (stylesheets cannot be read back on file://) - js/render/export-css.js */
  X.css = function () {
    if (TBE.EXPORT_CSS) return Promise.resolve(TBE.EXPORT_CSS);
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'js/render/export-css.js';
      s.onload = function () { TBE.EXPORT_CSS ? res(TBE.EXPORT_CSS) : rej(new Error('export-css.js did not define the styles')); };
      s.onerror = function () { rej(new Error('js/render/export-css.js is missing - it is needed for frame export.')); };
      document.head.appendChild(s);
    });
  };
  function blobToData(b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* a renderer of its own, off screen. It lays the picture out on the logical 1920x1080 canvas and draws it
     at the output size `outH` (1080 / 1440 / 2160 - 1.1): text, lines, shapes and effects are drawn at that
     resolution; pictures and footage are used at their own resolution. Nothing depends on the screen. */
  X.FrameRenderer = function (project, events, bg, outH) {
    this.out = TBE.outSize(outH || 1080);
    var p = TBE.schema.normalize(U.clone(project));
    if (bg === 'transparent') p.settings.background = 'transparent';
    else if (bg === 'chroma') p.settings.background = 'green';
    this.project = p; this.events = events;
    this.host = U.h('div', { style: { position: 'fixed', left: '-4000px', top: '0', width: '1920px', height: '1080px', overflow: 'hidden', pointerEvents: 'none' } });
    document.body.appendChild(this.host);
    this.R = new TBE.Renderer(this.host, { editor: false });
    this.R.exporting = true;
    this.R.setProject(p);
    this.R.fit('exact');
    this.R.setPixelScale(this.out.scale);     // canvases (waveform) get the output's pixels
    this.E = new TBE.Evaluator();
    this.dataCache = {};
    this.late = [];          // times of frames taken before a video / picture was ready (reported once at the end)
    this.slow = {};          // element id -> how often it timed out (a broken file must not cost 4 s on every frame)
  };
  X.FrameRenderer.prototype.destroy = function () { this.host.remove(); };
  /* render time t and wait until every visible video shows the right frame and every picture is loaded */
  X.FrameRenderer.prototype.prepare = function (t) {
    var R = this.R, st = this.E.state(this.project, this.events, t, 1);
    R.render(st, { audioT: t, playing: false });
    var self = this, start = performance.now(), waiting = [];
    var ready = function () {
      waiting = [];
      Object.keys(R.nodes).forEach(function (id) {
        var n = R.nodes[id];
        if (!n.dom || n.dom.style.display === 'none') return;
        if (n.video && n.video.getAttribute('src') && !n.video.error) {
          var v = n.video;
          if (v.readyState < 2 || v.seeking || (n.vt != null && Math.abs(v.currentTime - n.vt) > 0.03)) waiting.push(id);
        }
        n.dom.querySelectorAll('img').forEach(function (im) { if (im.getAttribute('src') && !im.complete) waiting.push(id); });
      });
      return !waiting.length;
    };
    // a file that already failed twice gets a short wait, so one broken video cannot stall a long export
    var limit = function () { return waiting.some(function (id) { return (self.slow[id] || 0) >= 2; }) ? 600 : 4000; };
    var loop = function () {
      if (ready()) return Promise.resolve(st);
      if (performance.now() - start > limit()) {
        self.late.push(t);
        waiting.forEach(function (id) { self.slow[id] = (self.slow[id] || 0) + 1; });
        return Promise.resolve(st);
      }
      return wait(12).then(function () { R.render(st, { audioT: t, playing: false }); return loop(); });
    };
    return wait(0).then(loop).then(function (s) { R.render(s, { audioT: t, playing: false }); return s; });
  };
  /* stage DOM -> canvas (RGBA) */
  X.FrameRenderer.prototype.draw = function (css) {
    var R = this.R, self = this, clone = R.el.cloneNode(true);
    clone.style.transform = 'none';
    var ov = clone.querySelector('.tbe-overlay'); if (ov) ov.remove();
    var jobs = [];
    var oImg = R.el.querySelectorAll('img'), cImg = clone.querySelectorAll('img');
    for (var i = 0; i < oImg.length; i++) (function (src, target) {
      if (!src || src.indexOf('blob:') !== 0) return;
      if (self.dataCache[src]) { target.setAttribute('src', self.dataCache[src]); return; }
      jobs.push(fetch(src).then(function (r) { return r.blob(); }).then(blobToData).then(function (d) { self.dataCache[src] = d; target.setAttribute('src', d); }, function () { /* leave it */ }));
    })(oImg[i].getAttribute('src'), cImg[i]);
    var oc = R.el.querySelectorAll('canvas'), cc = clone.querySelectorAll('canvas');
    for (var k = 0; k < oc.length; k++) {
      var im = document.createElement('img');
      try { im.src = oc[k].width && oc[k].height ? oc[k].toDataURL('image/png') : ''; } catch (e) { im.src = ''; }
      im.className = cc[k].className; im.style.cssText = cc[k].style.cssText;
      if (oc[k].width) { im.setAttribute('width', oc[k].getAttribute('width') || oc[k].width); im.setAttribute('height', oc[k].getAttribute('height') || oc[k].height); }
      cc[k].replaceWith(im);
    }
    var ov2 = R.el.querySelectorAll('video'), cv2 = clone.querySelectorAll('video');
    for (var j = 0; j < ov2.length; j++) {
      var v = ov2[j], img = document.createElement('img');
      if (v.readyState >= 2 && v.videoWidth) {
        var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        try { img.src = c.toDataURL('image/png'); } catch (e) { /* cross-origin: impossible here (local blobs) */ }
      }
      img.className = cv2[j].className; img.style.cssText = cv2[j].style.cssText;
      cv2[j].replaceWith(img);
    }
    return Promise.all(jobs).then(function () {
      focusBlurCopy(clone);
      var xml = new XMLSerializer().serializeToString(clone);
      var OW = self.out.w, OH = self.out.h;
      // the SVG is OW x OH output pixels showing the 1920x1080 logical canvas: the browser lays the frame out
      // once and draws it at the output resolution (no enlarged 1080p image)
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + OW + '" height="' + OH + '" viewBox="0 0 1920 1080"><foreignObject x="0" y="0" width="1920" height="1080">' +
        '<div xmlns="http://www.w3.org/1999/xhtml" style="width:1920px;height:1080px;position:relative;overflow:hidden"><style>' + css.replace(/</g, '\\3c ') + '</style>' + xml + '</div></foreignObject></svg>';
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () {
          var cv = document.createElement('canvas'); cv.width = OW; cv.height = OH;
          cv.getContext('2d').drawImage(img, 0, 0, OW, OH);
          res(cv);
        };
        img.onerror = function () { rej(new Error('The frame could not be drawn.')); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);    // a data URL keeps the canvas exportable
      });
    });
  };
  /* the focus effect's background blur is a CSS backdrop-filter, which an SVG <foreignObject> image does not
     draw. For a frame we build it from plain parts instead (1.0): the world + HUD layers are kept sharp only
     inside the focus hole, and a blurred copy of them is drawn everywhere else - the same picture the live
     backdrop blur makes. */
  function focusBlurCopy(clone) {
    var fb = clone.querySelector('.tbe-focus-blur');
    if (!fb || fb.style.display !== 'block' || !fb.parentNode || fb.parentNode.style.display === 'none') return;
    var amt = +(fb.getAttribute('data-blur') || 0), hole = fb.getAttribute('data-hole');
    if (!(amt > 0.05) || !hole) return;
    var g = clone.querySelector('.tbe-graded'), world = g && g.querySelector(':scope > .tbe-world'), hud = g && g.querySelector(':scope > .tbe-hud');
    if (!world || !hud) return;
    var box = 'position:absolute;left:0;top:0;width:1920px;height:1080px;';
    var soft = document.createElement('div');
    soft.className = 'tbe-focus-softcopy';
    soft.style.cssText = box + 'filter:blur(' + amt + 'px);clip-path:' + fb.style.clipPath + ';';
    soft.appendChild(world.cloneNode(true)); soft.appendChild(hud.cloneNode(true));
    var sharp = document.createElement('div');
    sharp.style.cssText = box + "clip-path:path('" + hole + "');";
    world.parentNode.insertBefore(sharp, world);
    sharp.appendChild(world); sharp.appendChild(hud);
    fb.parentNode.replaceChild(soft, fb);
  }
  X.focusBlurCopy = focusBlurCopy;
  X.FrameRenderer.prototype.frame = function (t, css) { var self = this; return this.prepare(t).then(function () { return self.draw(css); }); };
  function canvasBlob(cv) { return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('PNG encoding failed')); }, 'image/png'); }); }
  X.canvasBlob = canvasBlob;

  /* a folder that does not exist yet: name, name_2, name_3 ... (an export never writes into an older one) */
  function uniqueDir(parent, name) {
    var tryN = function (k) {
      var nm = k === 1 ? name : name + '_' + k;
      return parent.getDirectoryHandle(nm, { create: false }).then(function () { return k < 999 ? tryN(k + 1) : Promise.reject(new Error('Too many export folders named "' + name + '" - pick another folder.')); },
        function (e) { if (e && e.name === 'NotFoundError') return parent.getDirectoryHandle(nm, { create: true }).then(function (d) { return { dir: d, name: nm }; }); throw e; });
    };
    return tryN(1);
  }
  function writeFile(dir, name, data) {
    return dir.getFileHandle(name, { create: true }).then(function (fh) { return fh.createWritable(); }).then(function (w) { return w.write(data).then(function () { return w.close(); }, function (e) { try { w.abort(); } catch (x) { /* ignore */ } throw e; }); });
  }
  function explainWrite(e, name) {
    var why = e && e.name === 'QuotaExceededError' ? 'the disk is full' : e && e.name === 'NotAllowedError' ? 'the browser lost permission to write into the folder' : e && e.name === 'NotFoundError' ? 'the folder was moved or deleted' : (e && e.message) || 'unknown error';
    var err = new Error('Writing ' + name + ' failed: ' + why + '. The frames before it are complete in the folder.');
    err.detail = TBE.errDetail ? TBE.errDetail(e) : String(e);
    return err;
  }
  X.busy = false;
  X.PART_FRAMES = 900;          // a ZIP download is split into parts of at most this many frames ...
  X.PART_BYTES = 600e6;         // ... or this many bytes (the browser keeps one part in memory)
  /* opts: { start, end, fps, bg: 'transparent' | 'stage' | 'chroma', target: 'folder' | 'zip', onProgress(i, n, msPerFrame, bytes), signal: {cancel} } */
  X.exportFrames = function (app, opts) {
    if (X.busy) return Promise.reject(new Error('An export is already running - wait for it or cancel it first.'));
    var p = app.store.project, events = app.effectiveEvents ? app.effectiveEvents() : S.activeTake(p).events;
    var fps = opts.fps || 30, n = Math.max(1, Math.round((opts.end - opts.start) * fps)), sig = opts.signal || {};
    var out = TBE.outSize(opts.res || 1080), size = out.w + 'x' + out.h;
    var base = U.slug(p.name) + '_' + (opts.bg || 'stage'), folder = base + (out.h !== 1080 ? '_' + size : '') + '_' + fps + 'fps', dirP = null;
    if (opts.target === 'folder') {
      if (!root.showDirectoryPicker) return Promise.reject(new Error('This browser cannot write into a folder - choose "ZIP download" instead (Chrome and Edge can write folders).'));
      dirP = root.showDirectoryPicker({ mode: 'readwrite' }).then(function (parent) { return uniqueDir(parent, folder); });
    }
    var readme = function (count, note) {
      return 'PNG sequence from the Tactical Briefing Engine ' + (TBE.VERSION || '') + '\r\n' +
        count + ' frames (frame_00001.png ...), ' + size + ', ' + fps + ' fps, RGBA, ' + (opts.bg || 'stage') + ' background\r\n' +
        (out.h !== 1080 ? 'Drawn at ' + size + ' from the 1920x1080 design (text, lines and shapes at full resolution; pictures and footage at their own resolution).\r\n' : '') +
        'Timeline ' + U.fmtTC(opts.start, p.settings.fps) + ' - ' + U.fmtTC(opts.end, p.settings.fps) + ' (' + U.round(opts.start, 3) + ' s - ' + U.round(opts.end, 3) + ' s; timecodes on the ' + p.settings.fps + ' fps timeline grid) of the take "' + S.activeTake(p).name + '"\r\n' +
        (note ? note + '\r\n' : '') +
        'If this export came as several _partNN.zip files: extract ALL parts into the SAME folder - the frame numbers continue across the parts.\r\n' +
        'DaVinci Resolve: Project Settings > Timeline resolution ' + size + ', Timeline frame rate ' + fps + ' (set it BEFORE importing anything). Media Pool > Import Media, pick the folder - the frames come in as ONE clip (image sequence). Set its frame rate to ' + fps + ' (Clip Attributes) if Resolve shows another rate.\r\n';
    };
    var FR, t0 = performance.now(), bytes = 0, written = 0, parts = [], part = { files: [], bytes: 0 }, dirInfo = null;
    var flushPart = function (isLast) {
      if (!part.files.length) return Promise.resolve();
      var single = isLast && !parts.length, files = part.files;
      if (!parts.length) files = [{ name: 'README.txt', data: readme(n) }].concat(files);
      var name = base + (out.h !== 1080 ? '_' + size : '') + '_' + fps + 'fps_png' + (single ? '' : '_part' + String(parts.length + 1).padStart(2, '0')) + '.zip';
      part = { files: [], bytes: 0 };
      return TBE.zip.write(files).then(function (zb) { U.download(zb, name); parts.push(name); });
    };
    X.busy = true;
    return Promise.all([X.css(), dirP]).then(function (r) {
      var css = r[0];
      dirInfo = r[1];
      var dir = dirInfo && dirInfo.dir;
      FR = new X.FrameRenderer(p, events, opts.bg, out.h);
      var i = 0;
      var next = function () {
        if (sig.cancel) {
          var e = new Error('Cancelled after ' + i + ' of ' + n + ' frames. ' + (dir ? 'The ' + i + ' frames written so far stay in the folder "' + dirInfo.name + '".' : parts.length ? parts.length + ' complete part(s) were downloaded; the unfinished part was discarded.' : 'Nothing was downloaded.'));
          e.cancelled = true; throw e;
        }
        if (i >= n) return null;
        var t = opts.start + i / fps, name = 'frame_' + String(i + 1).padStart(5, '0') + '.png';
        return FR.frame(t, css).then(canvasBlob).then(function (blob) {
          bytes += blob.size;
          if (dir) return writeFile(dir, name, blob).then(function () { written++; }, function (e) { throw explainWrite(e, name); });
          part.files.push({ name: name, data: blob }); part.bytes += blob.size;
          if (part.files.length >= X.PART_FRAMES || part.bytes >= X.PART_BYTES) return flushPart(i + 1 >= n);
        }).then(function () {
          i++;
          if (opts.onProgress) opts.onProgress(i, n, (performance.now() - t0) / i, bytes);
          return next();
        });
      };
      return next().then(function () {
        if (dir) return writeFile(dir, 'README.txt', readme(n)).then(function () { return { n: n, bytes: bytes, where: 'folder "' + dirInfo.name + '"' }; });
        return flushPart(true).then(function () { return { n: n, bytes: bytes, where: parts.length === 1 ? 'ZIP download "' + parts[0] + '"' : parts.length + ' ZIP downloads (' + parts[0] + ' ...) - extract them all into one folder' }; });
      });
    }).then(function (res) {
      if (FR && FR.late.length) TBE.log('warn', FR.late.length + ' frame(s) were taken before a video or picture had finished loading (first at ' + U.fmtTC(FR.late[0], fps) + '). Check those frames - a very large or damaged video file causes this.');
      if (FR) FR.destroy();
      X.busy = false;
      return res;
    }, function (e) {
      if (FR) FR.destroy();
      X.busy = false;
      var dir = dirInfo && dirInfo.dir;
      if (dir && FR) writeFile(dir, 'README.txt', readme(n, 'INCOMPLETE: ' + e.message)).catch(function () { /* best effort */ });
      if (e && e.name === 'AbortError') { var a = new Error('No folder was chosen - nothing was exported.'); a.cancelled = true; throw a; }
      throw e;
    });
  };
  /* one still frame (PNG download) - quick check of the export look */
  X.exportStill = function (app, t, bg, res) {
    var p = app.store.project, events = app.effectiveEvents ? app.effectiveEvents() : S.activeTake(p).events, FR, out = TBE.outSize(res || 1080);
    return X.css().then(function (css) { FR = new X.FrameRenderer(p, events, bg, out.h); return FR.frame(t, css); }).then(canvasBlob).then(function (b) {
      if (FR.late.length) TBE.log('warn', 'A video or picture had not finished loading when the frame was taken - check the picture.');
      FR.destroy();
      U.download(b, U.slug(p.name) + '_frame_' + U.fmtTC(t, p.settings.fps).replace(/:/g, '-') + '_' + bg + (out.h !== 1080 ? '_' + out.w + 'x' + out.h : '') + '.png');
      return b;
    }, function (e) { if (FR) FR.destroy(); throw e; });
  };

  /* ---------- 3. audio of the range ---------- */
  /* where the sound of video panels plays: segments { el, mediaId, t0, t1, src0, rate, gain } sampled frame by frame */
  X.videoSound = function (p, events, from, to, fps) {
    var cat = (p.audio.cats || {}).video || {};
    if (cat.on === false) return [];
    var els = p.elements.filter(function (el) { return el.type === 'media' && el.enabled && el.video && el.video.mute === false && p.media[el.mediaId] && p.media[el.mediaId].kind === 'video'; });
    if (!els.length) return [];
    var E = new TBE.Evaluator(), out = [], open = {}, step = 1 / (fps || 30), n = Math.max(1, Math.ceil((to - from) / step - 1e-9));
    /* what a panel plays at time x: null, or { time: source seconds, rate } */
    var probe = function (el, x) {
      var st = E.state(p, events, x, 7), nd = st.nodes[el.id], c = nd && nd.video, dur = p.media[el.mediaId].duration || 0;
      if (!(nd && nd.eff > 0.001 && c && c.playing)) return null;
      var w = TBE.Evaluator.videoWrap(el, c.x, dur);
      return w && !w.end ? { time: w.time, rate: c.rate } : null;
    };
    var fits = function (seg, x, q) { return q && q.rate === seg.rate && Math.abs(q.time - (seg.src0 + (x - seg.t0) * seg.rate)) < 0.02; };
    /* 1.0: segment edges are found exactly (bisection between two frames), not rounded to the frame grid */
    var edge = function (lo, hi, pred) { for (var k = 0; k < 16; k++) { var m = (lo + hi) / 2; if (pred(m)) hi = m; else lo = m; } return hi; };
    for (var i = 0; i <= n; i++) {
      var t = Math.min(to, from + i * step), tp = i ? Math.min(to, from + (i - 1) * step) : null;
      els.forEach(function (el) {
        var q = probe(el, t), seg = open[el.id];
        if (seg && fits(seg, t, q)) { seg.last = t; return; }
        if (seg) {                                   // ended (or jumped) between the last good sample and t
          seg.t1 = edge(seg.last, t, function (x) { return !fits(seg, x, probe(el, x)); });
          out.push(seg); open[el.id] = null;
        }
        if (q) {
          var t0 = t;
          if (tp != null) {                          // started between tp and t: find the exact moment
            var ref = { rate: q.rate, src0: q.time, t0: t };
            t0 = edge(tp, t, function (x) { return fits(ref, x, probe(el, x)); });
          }
          open[el.id] = { el: el.id, mediaId: el.mediaId, t0: t0, last: t, src0: q.time - (t - t0) * q.rate, rate: q.rate,
            gain: (el.video.volume == null ? 1 : +el.video.volume) * (cat.vol == null ? 1 : +cat.vol) };
        }
      });
    }
    Object.keys(open).forEach(function (k) { if (open[k]) { open[k].t1 = to; out.push(open[k]); } });
    out.forEach(function (sg) { sg.t1 = Math.min(sg.t1, to); delete sg.last; });
    return out.filter(function (sg) { return sg.t1 > sg.t0 + 1e-6; });
  };
  var decoded = {};
  X.decodeVideoSound = function (ctx, mediaId) {
    if (decoded[mediaId]) return Promise.resolve(decoded[mediaId]);
    return TBE.Storage.getMedia(mediaId).then(function (rec) {
      if (!rec || !rec.blob) throw new Error('missing');
      return rec.blob.arrayBuffer();
    }).then(function (ab) { return ctx.decodeAudioData(ab); }).then(function (buf) { decoded[mediaId] = buf; return buf; });
  };
  /* which: 'mix' | 'narration' | 'dialogue' | 'music' | 'video' */
  X.exportAudio = function (app, which, range) {
    var p = app.store.project, tr = app.transport, events = app.effectiveEvents ? app.effectiveEvents() : S.activeTake(p).events;
    var r = range || X.range(app), cats = p.audio.cats || {};
    var want = { narration: which === 'mix' || which === 'narration', dialogue: which === 'mix' || which === 'dialogue', music: (which === 'mix' || which === 'music') && p.audio.music.enabled, video: which === 'mix' || which === 'video' };
    if (which === 'music' && !p.audio.music.enabled) return Promise.reject(new Error('Music is switched off (Audio tab) - nothing to export.'));
    var segs = want.video ? X.videoSound(p, events, r.start, r.end, 30) : [];
    var plan = TBE.clips.plan(p, { narration: want.narration, dialogue: want.dialogue, music: want.music });
    if (!plan.length && !segs.length) return Promise.reject(new Error('Nothing audible to export in this range for "' + which + '"' + (which !== 'mix' && cats[which] && cats[which].on === false ? ' (the category is switched off in the Audio tab)' : '') + '.'));
    var sr = tr.engine.ctx ? tr.engine.ctx.sampleRate : 48000, tmp = null;
    try { tmp = new (root.OfflineAudioContext || root.webkitOfflineAudioContext)(2, 1, sr); } catch (e) { /* checked by renderMix */ }
    var bufs = {};
    return tr.prepareAudio().then(function () {
      return Promise.all(segs.map(function (s) {
        return X.decodeVideoSound(tmp, s.mediaId).then(function (b) { bufs[s.mediaId] = b; }, function () { TBE.log('warn', 'The sound of "' + (p.media[s.mediaId] || {}).name + '" could not be decoded (no audio track?) - left out.'); });
      }));
    }).then(function () {
      return TBE.audio.renderMix(p, tr.engine.buffers, {
        narration: want.narration, dialogue: want.dialogue, music: want.music, from: r.start, to: r.end, sampleRate: sr,
        extra: function (ctx, dest, from) {
          segs.forEach(function (s) {
            var b = bufs[s.mediaId]; if (!b) return;
            var src = ctx.createBufferSource(), g = ctx.createGain();
            src.buffer = b; src.playbackRate.value = s.rate; g.gain.value = s.gain;
            src.connect(g); g.connect(dest);
            var at = Math.max(0, s.t0 - from), off = s.src0 + Math.max(0, from - s.t0) * s.rate;
            if (off < b.duration) src.start(at, off, Math.max(0, (s.t1 - Math.max(s.t0, from)) * s.rate));
          });
        }
      });
    }).then(function (res) {
      var name = U.slug(p.name) + '_' + which + '_' + U.fmtTC(r.start, 30).replace(/:/g, '-') + '_' + Math.round(sr / 1000) + 'k.wav';
      U.download(res.wav, name);
      return name;
    });
  };
})(window);
