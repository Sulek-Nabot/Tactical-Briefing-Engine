/* =============================================================================
   CLEAN BRIEFING STAGE  (stage.html)
   Shows only the briefing - no buttons, no cursor. It follows the Director
   Control Panel: project, timeline clock, live actions. Key presses made while
   this window is focused are passed on to the panel, so you can direct from here.
   URL options:  stage.html?obs        -> exact 1920x1080 pixels, no scaling
                 stage.html?obs=1440   -> exact 2560x1440 pixels (1.1)
                 stage.html?obs=2160   -> exact 3840x2160 pixels (1.1) - only on a screen that big
   The picture is always designed on the 1920x1080 logical canvas; a larger output draws the same
   picture with more pixels (text, lines and shapes are drawn at that resolution, not enlarged).
   ============================================================================= */
(function () {
  'use strict';
  var TBE = window.TBE, U = TBE.util;
  var params = new URLSearchParams(location.search);
  var exact = params.has('obs') || params.get('fit') === 'exact';
  var OUT = TBE.outSize(params.get('obs') || params.get('out') || 1080);   // output size of an exact stage (1.1)
  document.body.classList.toggle('exact', exact);
  var host = document.getElementById('stage-host');
  if (exact) {
    host.style.width = OUT.w + 'px'; host.style.height = OUT.h + 'px';
    var bl = document.getElementById('blank'); bl.style.width = OUT.w + 'px'; bl.style.height = OUT.h + 'px';
    document.title = 'Briefing Stage ' + OUT.w + 'x' + OUT.h + ' - Tactical Briefing Engine';
  }
  var waiting = document.getElementById('waiting');
  TBE.preloadFonts();
  var R = new TBE.Renderer(host, { editor: false });
  var E = new TBE.Evaluator();
  var link = new TBE.Link('stage');
  var S = {
    project: null, rev: 0, events: [], overlay: { mode: 'take', transient: [] },
    clock: { running: false, t: 0, audioT: 0, audioRunning: false, wall: 0, rate: 1 }, lastMsg: 0
  };
  function nowAbs() { return performance.timeOrigin + performance.now(); }
  function fit() { R.fit(exact ? 'exact' : 'contain', OUT.scale); }
  window.addEventListener('resize', fit);
  fit();

  function rebuildEvents() {
    if (!S.project) return;
    var take = TBE.schema.activeTake(S.project);
    S.events = S.overlay.mode === 'live' ? (S.overlay.transient || []).slice() : take.events.concat(S.overlay.transient || []);
    S.rev++;
  }
  function setProject(p) {
    try { S.project = TBE.schema.normalize(p); }
    catch (e) { TBE.log('error', 'Stage could not read the project: ' + e.message); return; }
    R.setProject(S.project);
    rebuildEvents();
    var bg = S.project.settings.background;
    document.body.style.background = bg === 'transparent' ? 'transparent' : '#000';
    waiting.style.display = 'none';
    TBE.clips.mediaIds(S.project).forEach(function (id) { TBE.audio.getAnalysis(id); });
  }

  link.on('project', function (p) { S.lastMsg = Date.now(); setProject(p); });
  link.on('overlay', function (o) { S.lastMsg = Date.now(); S.overlay = o || { mode: 'take', transient: [] }; rebuildEvents(); });
  /* 1.1: a re-sync while playing is glided over instead of jumped (a jump of a few ms every 0.5 s is half a frame
     at 60 fps): the difference between the old and the new estimate fades out over 250 ms. Seeks, play / pause,
     rate changes and differences of 50 ms or more still take effect at once. */
  var slew = { d: 0, at: 0 }, SLEW_MS = 250;
  function clockT(c, nowA) { var el = Math.max(0, (nowA - c.wall) / 1000); return c.running ? c.t + el * (c.rate || 1) : c.t; }
  link.on('clock', function (c) {
    S.lastMsg = Date.now();
    var old = S.clock, nowA = nowAbs();
    if (old && old.running && c && c.running && (old.rate || 1) === (c.rate || 1) && old.loop === c.loop && old.end === c.end) {
      var cur = clockT(old, nowA) + slewNow(nowA), d = cur - clockT(c, nowA);
      slew = Math.abs(d) < 0.05 ? { d: d, at: nowA } : { d: 0, at: 0 };
    } else slew = { d: 0, at: 0 };
    S.clock = c;
  });
  function slewNow(nowA) { if (!slew.d) return 0; var k = 1 - (nowA - slew.at) / SLEW_MS; if (k <= 0) { slew.d = 0; return 0; } return slew.d * k; }
  link.on('media-changed', function (id) {
    TBE.MediaCache.forget(id);
    Object.keys(R.nodes).forEach(function (k) { R.nodes[k].sig = ''; R.nodes[k].mediaKey = null; R.nodes[k].mediaId = undefined; });
    if (S.project) R.setProject(S.project);
  });
  link.on('analysis-changed', function (id) { TBE.audio.getAnalysis(id); });
  link.on('ping', function () { link.send('stage-status', status()); });
  link.on('close-stage', function () { window.close(); });
  /* export runs: blank = only the background (nothing of the briefing) - e.g. after the end of a recorded range */
  var blank = document.getElementById('blank');
  link.on('stage-mode', function (m) {
    m = m || {};
    var on = !!m.blank, bgm = S.project ? S.project.settings.background : 'black';
    blank.style.display = on ? 'block' : 'none';
    blank.style.background = bgm === 'transparent' ? 'transparent' : bgm === 'green' ? (S.project.settings.chromaColor || '#00ff00') : bgm === 'blue' ? '#0047bb' : bgm === 'custom' ? S.project.settings.bgColor : '#000';
    if (on && bgm === 'transparent') host.style.visibility = 'hidden'; else host.style.visibility = '';
  });

  function status() {
    return { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, exact: exact, fps: fps, project: S.project ? S.project.id : null,
      outW: exact ? OUT.w : null, outH: exact ? OUT.h : null, screenW: Math.round(screen.width * (window.devicePixelRatio || 1)), screenH: Math.round(screen.height * (window.devicePixelRatio || 1)), pixelScale: R.pixelScale };
  }

  /* keys pressed here are performed by the panel (same shortcuts) */
  window.addEventListener('keydown', function (e) {
    if (e.code === 'F11') return;
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    link.send('key', { code: e.code, key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, age: Math.max(0, performance.now() - e.timeStamp) });
    if (e.code === 'Space' || e.code.indexOf('Arrow') === 0 || e.code === 'Tab' || (e.ctrlKey && /Key[ZYS]/.test(e.code))) e.preventDefault();
  });
  document.addEventListener('dblclick', function () {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () { /* not allowed */ });
  });

  /* if nothing arrives (panel not open yet), show the last saved project */
  TBE.Storage.getMeta('lastProjectId').then(function (id) { return id ? TBE.Storage.loadProject(id) : null; })
    .then(function (p) { if (p && !S.project) setProject(p); })
    .catch(function (e) { TBE.log('warn', 'Stage could not open storage', e); });
  link.send('hello', {});

  var fps = 0, frames = 0, fpsT = performance.now();
  function loop() {
    requestAnimationFrame(loop);
    frames++;
    var now = performance.now();
    if (now - fpsT >= 1000) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
    if (!S.project) return;
    var nA = S.drawAt = nowAbs(), c = S.clock, el = Math.max(0, (nA - c.wall) / 1000);   // drawAt: the moment this picture shows (tests)
    var t = c.running ? c.t + el * (c.rate || 1) + slewNow(nA) : c.t;
    var at = c.audioRunning ? c.audioT + el : c.audioT;
    if (c.end != null && t > c.end && !c.loop) t = c.end;
    var st = E.state(S.project, S.events, Math.max(0, t), S.rev);
    R.render(st, { audioT: at, playing: c.running });
  }
  requestAnimationFrame(loop);
  setTimeout(function () { link.send('stage-status', status()); }, 300);
  setInterval(function () { link.send('stage-status', status()); }, 2000);
  window.TBE_STAGE = { R: R, S: S, E: E, link: link };   // for debugging / tests
})();
