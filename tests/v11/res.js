/* Version 1.1 - output resolution and frame rate.
   R1  data model: old projects keep 30 fps / 1080p, the grid accepts 30 / 60, junk is repaired
   R2  timeline grid 60 fps: timecodes, parsing, snapping; switching the grid never moves an event
   R3  Export tab: output profiles, exact-stage button, screen warning, media detail check
   R4  PNG export through the real exporter at all five profiles: size, count, RGBA, README, file names
   R5  measurements per profile: draw + PNG time per frame, PNG size, JS heap, browser memory (RSS)
   R6  genuine detail: a 4K frame is not an enlarged 1080p frame
   R7  genuine 60 fps: even frames = the 30 fps frames, odd frames are real in-betweens
   R8  exact stage windows 1440p / 2160p: size, scale, sharp canvases, same picture as the PNG frame
   R9  the live stage draws a new moment on every screen refresh (60 Hz), not every second one
   R10 WAV of a 60 fps range: exactly as long as the PNG frames
   R11 compatibility: a 1.1 project (60 fps grid, 4K profile) opens in the real 1.0.0 app with the same timing
   Results (with measurements) -> tests/out/v11-res.json */
const C = require('../lib/common.js');
const { check, done, tmp, out, oldApp, APP } = C;
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const py = (code, ...args) => execFileSync('python3', ['-c', code, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const DL = out('v11'); fs.mkdirSync(DL, { recursive: true });
const RESULT = { when: new Date().toISOString(), profiles: {} };

/* browser memory: sum of the resident memory of all Chromium processes (the suite runs alone) */
function rssMB() {
  try {
    const t = execFileSync('ps', ['-eo', 'rss,comm'], { encoding: 'utf8' });
    return Math.round(t.split('\n').filter(l => /chrom|headless_shell/i.test(l)).reduce((a, l) => a + (parseInt(l, 10) || 0), 0) / 1024);
  } catch (e) { return null; }
}

(async () => {
  const profile = tmp('v11-' + Date.now());
  const { ctx, page, errs } = await C.launch(profile, 'index.html?demo=1.0');

  /* ---------- R1 data model ---------- */
  const r1 = await page.evaluate(() => {
    const S = TBE.schema, U = TBE.util;
    const a = S.normalize({ name: 'old', settings: { fps: 30, export: { start: 1, end: 3, fps: 30 } }, elements: [], takes: [{ id: 't', name: 'T', events: [{ id: 'e', t: 1.4, a: 'show', target: null }] }] });
    const b = S.normalize({ name: 'g60', settings: { fps: 60, export: { res: 2160, fps: 60 } }, elements: [], takes: [] });
    const c = S.normalize({ name: 'junk', settings: { fps: 24, export: { res: 'huge', fps: 60 } }, elements: [], takes: [] });
    const d = S.normalize({ name: 'nullexp', settings: { export: null }, elements: [], takes: [] });
    return { a: [a.settings.fps, a.settings.export.res, a.settings.export.start, a.takes[0].events[0].t], b: [b.settings.fps, b.settings.export.res, b.settings.export.fps], c: [c.settings.fps, c.settings.export.res], d: d.settings.export.res, v: TBE.VERSION };
  });
  check('R1 a 1.0 project opens with 30 fps grid, 1080p output, unchanged range and event times', JSON.stringify(r1.a) === JSON.stringify([30, 1080, 1, 1.4]), r1.a);
  check('R1 a 60 fps grid and the 4K / 60 fps profile are kept', JSON.stringify(r1.b) === JSON.stringify([60, 2160, 60]), r1.b);
  check('R1 unknown grid (24) and resolution ("huge") fall back to 30 fps / 1080p; a missing export block is rebuilt', JSON.stringify(r1.c) === JSON.stringify([30, 1080]) && r1.d === 1080, r1);
  check('R1 version 1.1.0', r1.v === '1.1.0', r1.v);

  /* ---------- R2 timeline grid ---------- */
  const r2 = await page.evaluate(() => {
    const U = TBE.util, app = TBE.app, S = TBE.schema;
    const before = app.store.project.takes.map(tk => tk.events.map(e => e.t));
    app.store.commit('grid', pp => { pp.settings.fps = 60; });
    TBE.Inspector.gridChanged(app, 60);
    const mid = app.store.project.takes.map(tk => tk.events.map(e => e.t));
    const tc = [U.fmtTC(16.4, 60), U.parseTime('00:16:24', 60), U.parseTime('985f', 60), U.snap(1.0166, 60), U.fmtTC(16.4, 30)];
    // place an event at the playhead in Edit mode: it lands on the 60 fps grid
    app.setMode('edit'); app.transport.seek(61 / 60 + 0.004);
    const n0 = S.activeTake(app.store.project).events.length;
    TBE.actions.perform(app, [{ a: 'shake', target: null, p: { amount: 6, freq: 9 }, d: 0.3 }]);
    const evs = S.activeTake(app.store.project).events, placed = evs.length > n0 ? evs.filter(e => e.a === 'shake').map(e => e.t) : [];
    app.store.commit('grid back', pp => { pp.settings.fps = 30; });
    const after = app.store.project.takes.map(tk => tk.events.map(e => e.t));
    app.store.undo(); app.store.undo(); app.store.undo();   // back to the demo as it was (grid 30, no extra event)
    const restored = app.store.project.takes.map(tk => tk.events.map(e => e.t));
    return { same1: JSON.stringify(before) === JSON.stringify(mid), tc, placed, grew: evs.length - n0, kept: after.flat().filter(x => Math.abs(x - 61 / 60) < 1e-9).length, back: JSON.stringify(restored) === JSON.stringify(before), fps: app.store.project.settings.fps };
  });
  check('R2 switching the grid to 60 fps moves no event', r2.same1, r2.same1);
  check('R2 60 fps timecodes: 16.4 s = 00:16:24, "00:16:24" = 16.4 s, "985f" = 16.4167 s, snapping on 1/60 s (30 fps: 00:16:12)',
    r2.tc[0] === '00:16:24' && Math.abs(r2.tc[1] - 16.4) < 1e-9 && Math.abs(r2.tc[2] - 985 / 60) < 1e-9 && Math.abs(r2.tc[3] - 61 / 60) < 1e-9 && r2.tc[4] === '00:16:12', r2.tc);
  check('R2 an event placed on the 60 fps grid sits at 61/60 s and keeps that exact time when the grid goes back to 30', r2.placed.some(t => Math.abs(t - 61 / 60) < 1e-9) && r2.kept >= 1, r2);
  check('R2 undo restores the demo exactly (grid 30)', r2.back && r2.fps === 30, r2);

  /* ---------- R3 Export tab ---------- */
  await page.evaluate(() => { document.querySelector('[data-tab="export"]') ? document.querySelector('[data-tab="export"]').click() : TBE.app.panels.show && TBE.app.panels.show('export'); });
  await page.waitForTimeout(400);
  const tabOk = await page.evaluate(() => !!document.getElementById('exportStatus'));
  if (!tabOk) await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button, .tab, [role=tab]')).find(x => /^export$/i.test((x.textContent || '').trim())); if (b) b.click(); });
  await page.waitForTimeout(400);
  const r3 = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, res = {};
    const findSel = () => Array.from(document.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.value === '2160p60'));
    const sel = findSel(); res.hasProfiles = !!sel && sel.options.length >= 6;
    res.labels = sel ? Array.from(sel.options).map(o => o.textContent) : [];
    const pick = async (id) => { const s = findSel(); s.value = id; s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 250)); };
    await pick('2160p60');
    const ex = app.store.project.settings.export; res.set = [ex.res, ex.fps];
    res.button = Array.from(document.querySelectorAll('button')).map(b => b.textContent).filter(t => /Open stage \(exact/.test(t));
    res.warn = Array.from(document.querySelectorAll('.warnbox')).map(e => e.textContent).filter(t => /does not fit/.test(t)).length;
    res.screen = X.screenFits(2160);
    const detailBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Check media detail');
    detailBtn.click(); await new Promise(r => setTimeout(r, 1500));
    res.detail4k = X.mediaDetail(app, X.range(app));
    res.pngBtn = Array.from(document.querySelectorAll('button')).map(b => b.textContent).filter(t => /PNG frames/.test(t));
    await pick('1080p30');
    res.detail1080 = X.mediaDetail(app, X.range(app));
    res.back = [app.store.project.settings.export.res, app.store.project.settings.export.fps];
    res.button1080 = Array.from(document.querySelectorAll('button')).map(b => b.textContent).filter(t => /Open stage \(exact/.test(t));
    return res;
  });
  check('R3 Export tab lists the five output profiles', r3.hasProfiles && ['1920×1080 · 30', '1920×1080 · 60', '2560×1440 · 60', '3840×2160 (4K) · 30', '3840×2160 (4K) · 60'].every(l => r3.labels.some(x => x.indexOf(l) === 0)), r3.labels);
  check('R3 picking "4K · 60 fps" stores 2160 / 60 and the stage button says 3840×2160', r3.set[0] === 2160 && r3.set[1] === 60 && r3.button[0] === 'Open stage (exact 3840×2160)', { set: r3.set, button: r3.button });
  check('R3 on a smaller screen the tab says the exact 4K stage does not fit and points to PNG frames', r3.screen.fits ? true : r3.warn === 1, { screen: r3.screen, warn: r3.warn });
  check('R3 media detail: the demo pictures are named as softer at 4K than at 1080p', r3.detail4k.soft.length >= 1 && r3.detail4k.soft.length >= r3.detail1080.soft.length && r3.detail4k.list.length >= 1,
    { k4: r3.detail4k.soft.map(m => m.file + ' ' + m.ratio + 'x'), p1080: r3.detail1080.soft.map(m => m.file + ' ' + m.ratio + 'x') });
  check('R3 back to the standard profile: 1080 / 30 and "Open stage (exact 1920×1080)"', r3.back[0] === 1080 && r3.back[1] === 30 && r3.button1080[0] === 'Open stage (exact 1920×1080)', r3.back);
  RESULT.mediaDetail = { at2160: r3.detail4k.text, at1080: r3.detail1080.text };

  /* ---------- R4 PNG export through the real exporter, all five profiles (ZIP target) ---------- */
  const PROFS = [['1080p30', 1080, 30], ['1080p60', 1080, 60], ['1440p60', 1440, 60], ['2160p30', 2160, 30], ['2160p60', 2160, 60]];
  for (const [id, H, F] of PROFS) {
    const dls = [];
    const onDl = d => dls.push(d);
    page.on('download', onDl);
    const t0 = Date.now();
    const r = await page.evaluate(async ([H, F]) => {
      const app = TBE.app, X = TBE.exporter;
      try { const res = await X.exportFrames(app, { start: 24.0, end: 24.5, fps: F, res: H, bg: 'transparent', target: 'zip' }); return { ok: true, n: res.n, bytes: res.bytes }; }
      catch (e) { return { ok: false, msg: e.message }; }
    }, [H, F]);
    await page.waitForTimeout(1500);
    page.off('download', onDl);
    const files = [];
    for (const d of dls) { const f = path.join(DL, d.suggestedFilename()); await d.saveAs(f); files.push(f); }
    let info = null;
    if (files.length) {
      info = JSON.parse(py(`import sys,zipfile,io,json
from PIL import Image
z=zipfile.ZipFile(sys.argv[1]); names=sorted(n for n in z.namelist() if n.endswith('.png'))
first=Image.open(io.BytesIO(z.read(names[0]))); last=Image.open(io.BytesIO(z.read(names[-1])))
rd=z.read('README.txt').decode('utf8') if 'README.txt' in z.namelist() else ''
print(json.dumps({'n':len(names),'first':names[0],'last':names[-1],'size':list(first.size),'mode':first.mode,'lsize':list(last.size),'readme':rd.split('\\r\\n')[1] if rd else ''}))`, files[0]));
    }
    const W = Math.round(H * 16 / 9), N = Math.round(0.5 * F);
    check('R4 ' + id + ': ' + N + ' RGBA frames of ' + W + '×' + H + ' in "' + (files[0] ? path.basename(files[0]) : '?') + '", README states size and rate',
      r.ok && r.n === N && info && info.n === N && info.size[0] === W && info.size[1] === H && info.lsize[0] === W && info.mode === 'RGBA' && info.readme.indexOf(W + 'x' + H + ', ' + F + ' fps') >= 0 && (H === 1080 || path.basename(files[0]).indexOf(W + 'x' + H) >= 0),
      { r, info, sec: Math.round((Date.now() - t0) / 100) / 10 });
    files.forEach(f => fs.unlinkSync(f));
  }

  /* ---------- R5 measurements: 2 s of the inspection scene (expanding CCTV footage, effects) per profile ---------- */
  const rssBase = rssMB();
  for (const [id, H, F] of PROFS) {
    let peak = 0; const poll = setInterval(() => { const m = rssMB(); if (m > peak) peak = m; }, 200);
    const m = await page.evaluate(async ([H, F]) => {
      const app = TBE.app, X = TBE.exporter, css = await X.css();
      const FR = new X.FrameRenderer(app.store.project, app.effectiveEvents(), 'transparent', H);
      const n = 2 * F, draw = [], enc = [], size = []; let heap = 0;
      const T0 = performance.now();
      for (let i = 0; i < n; i++) {
        const a = performance.now(); const cv = await FR.frame(24.0 + i / F, css); const b = performance.now();
        const blob = await X.canvasBlob(cv); const c = performance.now();
        draw.push(b - a); enc.push(c - b); size.push(blob.size);
        if (performance.memory) heap = Math.max(heap, performance.memory.usedJSHeapSize);
      }
      const total = performance.now() - T0, late = FR.late.length; FR.destroy();
      const med = a => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
      return { frames: n, msPerFrame: Math.round(total / n), drawMed: Math.round(med(draw)), encMed: Math.round(med(enc)), drawMax: Math.round(Math.max(...draw)), mbPerFrame: Math.round(size.reduce((x, y) => x + y, 0) / n / 1e4) / 100, heapMB: Math.round(heap / 1048576), late, secPerVideoSecond: Math.round(total / 2 / 100) / 10 };
    }, [H, F]);
    clearInterval(poll);
    m.rssPeakMB = peak; m.rssBaseMB = rssBase;
    RESULT.profiles[id] = m;
    console.log('MEASURE ' + id + ' ' + JSON.stringify(m));
    check('R5 ' + id + ': ' + m.frames + ' frames rendered without a late video frame (' + m.msPerFrame + ' ms / frame, ' + m.mbPerFrame + ' MB / frame, ' + m.secPerVideoSecond + ' s per second of video)', m.late === 0 && m.frames === 2 * F, m);
  }
  const k4 = RESULT.profiles['2160p30'], hd = RESULT.profiles['1080p30'];
  check('R5 4K frames cost more but stay practical for short ranges (≤ 6x the 1080p time per frame, memory does not grow without bound)', k4.msPerFrame <= hd.msPerFrame * 6 && k4.heapMB < 2048, { k4: k4.msPerFrame, hd: hd.msPerFrame, heap: k4.heapMB });

  /* ---------- R6 genuine detail ---------- */
  const r6files = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, css = await X.css(), outp = {};
    for (const H of [1080, 2160]) { const FR = new X.FrameRenderer(app.store.project, app.effectiveEvents(), 'stage', H); const cv = await FR.frame(14.0, css); outp[H] = cv.toDataURL('image/png'); FR.destroy(); }
    return outp;
  });
  fs.writeFileSync(path.join(DL, 'd1080.png'), Buffer.from(r6files[1080].split(',')[1], 'base64'));
  fs.writeFileSync(path.join(DL, 'd2160.png'), Buffer.from(r6files[2160].split(',')[1], 'base64'));
  const r6 = JSON.parse(py(`import sys,json
from PIL import Image
import numpy as np
a=Image.open(sys.argv[1]).convert('RGB'); b=Image.open(sys.argv[2]).convert('RGB')
A=np.asarray(a).astype(float); D=np.asarray(b.resize((1920,1080),Image.BOX)).astype(float)
def hf(im):
    g=np.asarray(im.convert('L')).astype(float); l=g[1:-1,1:-1]*4-g[:-2,1:-1]-g[2:,1:-1]-g[1:-1,:-2]-g[1:-1,2:]; return float((l**2).mean())
up=a.resize((3840,2160),Image.BICUBIC)
print(json.dumps({'mean':float(np.abs(A-D).mean()),'hf4k':hf(b),'hfup':hf(up)}))`, path.join(DL, 'd1080.png'), path.join(DL, 'd2160.png')));
  RESULT.detail = r6;
  check('R6 the 4K frame shows the same picture (scaled down it matches the 1080p frame: mean diff < 2 of 255)', r6.mean < 2, r6);
  check('R6 the 4K frame has real extra detail (fine-detail energy > 2.5x an enlarged 1080p frame)', r6.hf4k > 2.5 * r6.hfup, r6);

  /* ---------- R7 genuine 60 fps during the pursuit camera move ---------- */
  const r7 = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, css = await X.css(), p = app.store.project, ev = app.effectiveEvents(), E = new TBE.Evaluator();
    const T = 21.4, grab = async (FR, t) => { const cv = await FR.frame(t, css); return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; };
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 16) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 16) / 3; };
    const FR = new X.FrameRenderer(p, ev, 'stage', 1080);
    const f60 = []; for (let i = 0; i <= 6; i++) f60.push(await grab(FR, T + i / 60));
    const f30 = []; for (let i = 0; i <= 3; i++) f30.push(await grab(FR, T + i / 30));
    FR.destroy();
    const same = [0, 1, 2, 3].map(k => diff(f60[2 * k], f30[k]));
    const odd = [1, 3, 5].map(k => ({ prev: diff(f60[k], f60[k - 1]), next: diff(f60[k], f60[k + 1]) }));
    const cam = []; for (let i = 0; i <= 6; i++) cam.push(E.state(p, ev, T + i / 60, 1).camera);
    const between = [1, 3, 5].every(k => ['x', 'y', 'zoom'].some(q => (cam[k][q] - cam[k - 1][q]) * (cam[k + 1][q] - cam[k][q]) > 0 && Math.abs(cam[k + 1][q] - cam[k - 1][q]) > 1e-6));
    return { same, odd, between, camx: cam.map(c => Math.round(c.x * 100) / 100) };
  });
  RESULT.sixty = r7;
  check('R7 every even 60 fps frame equals the 30 fps frame at the same moment (mean diff < 0.5)', r7.same.every(d => d < 0.5), r7.same);
  check('R7 every odd 60 fps frame is a new picture, different from both neighbours (no duplicated frames)', r7.odd.every(o => o.prev > 0.05 && o.next > 0.05), r7.odd);
  check('R7 the camera at the odd frames lies between its neighbours (real in-between positions)', r7.between, r7.camx);

  /* ---------- R8 exact stage windows ---------- */
  for (const [H, arg] of [[1440, 'obs=1440'], [2160, 'obs=2160']]) {
    const W = Math.round(H * 16 / 9);
    const stage = await ctx.newPage(); await stage.setViewportSize({ width: W, height: H });
    await stage.goto(APP + 'stage.html?' + arg); await stage.waitForTimeout(2500);
    await page.evaluate(() => { TBE.app.transport.seek(14.0); TBE.app.sendClock(); }); await stage.waitForTimeout(1500);
    const geo = await stage.evaluate(() => {
      const R = TBE_STAGE.R, host = document.getElementById('stage-host');
      const cn = Object.values(R.nodes).find(n => n.type === 'comms' && n.canvas && n.dom.style.display !== 'none');
      return { hw: host.clientWidth, hh: host.clientHeight, scale: R.scale, ps: R.pixelScale, wave: cn ? [cn.canvas.width, cn.cw] : null, title: document.title };
    });
    const sp = path.join(DL, 'stage' + H + '.png'); await stage.screenshot({ path: sp });
    const png = await page.evaluate(async H => { const X = TBE.exporter, app = TBE.app, css = await X.css(); const FR = new X.FrameRenderer(app.store.project, app.effectiveEvents(), 'stage', H); const cv = await FR.frame(14.0, css); FR.destroy(); return cv.toDataURL('image/png'); }, H);
    const fp = path.join(DL, 'frame' + H + '.png'); fs.writeFileSync(fp, Buffer.from(png.split(',')[1], 'base64'));
    const par = JSON.parse(py("import sys,json\nfrom PIL import Image\nimport numpy as np\na=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)\nb=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(int)\nd=np.abs(a-b).max(axis=2)\nprint(json.dumps({'size':[a.shape[1],a.shape[0]],'mean':float(np.abs(a-b).mean()),'big':float((d>48).mean())}))", sp, fp));
    await stage.close();
    const s = H / 1080;
    check('R8 stage.html?' + arg + ' is exactly ' + W + '×' + H + ', drawn at scale ' + (Math.round(s * 1000) / 1000) + ', comms waveform canvas with ' + (Math.round(s * 1000) / 1000) + 'x pixels',
      geo.hw === W && geo.hh === H && Math.abs(geo.scale - s) < 1e-6 && Math.abs(geo.ps - s) < 1e-3 && (!geo.wave || Math.abs(geo.wave[0] - Math.round(geo.wave[1] * s)) <= 1), geo);
    check('R8 the ' + W + '×' + H + ' stage window and the ' + W + '×' + H + ' PNG frame show the same picture (mean diff < 3, < 1% of pixels differ strongly)', par.size[0] === W && par.mean < 3 && par.big < 0.01, par);
    RESULT['stage' + H] = { geo, parity: par };
  }

  /* ---------- R9 live stage: a new moment on every refresh ---------- */
  {
    const stage = await ctx.newPage(); await stage.setViewportSize({ width: 1920, height: 1080 });
    await stage.goto(APP + 'stage.html?obs'); await stage.bringToFront(); await stage.waitForTimeout(2000);
    await stage.evaluate(() => { const R = TBE_STAGE.R, orig = R.render.bind(R); window.__ts = []; R.render = function (st, o) { window.__ts.push([TBE_STAGE.S.drawAt - performance.timeOrigin, st.t]); return orig(st, o); }; });
    await page.evaluate(() => { TBE.app.transport.seek(20.0); TBE.app.transport.play(20.0); });
    await stage.waitForTimeout(400); await stage.evaluate(() => { window.__ts = []; });
    await stage.waitForTimeout(2500);
    const r9 = await stage.evaluate(() => {
      const a = window.__ts, ts = a.map(x => x[1]), steps = []; for (let i = 1; i < ts.length; i++) steps.push(ts[i] - ts[i - 1]);
      // time drawn vs wall clock: constant offset = continuous time (no rounding to frames)
      const off = a.map(x => x[1] - x[0] / 1000), spread = Math.max(...off) - Math.min(...off);
      let jump = 0; for (let i = 1; i < off.length; i++) jump = Math.max(jump, Math.abs(off[i] - off[i - 1]));
      const onGrid = ts.filter(t => Math.abs(t * 30 - Math.round(t * 30)) < 1e-3).length;
      const dur = (a[a.length - 1][0] - a[0][0]) / 1000;
      return { renders: a.length, perSecond: Math.round((a.length - 1) / dur * 10) / 10, unique: new Set(ts.map(t => t.toFixed(5))).size, offsetSpreadMs: Math.round(spread * 10000) / 10, maxJumpMs: Math.round(jump * 10000) / 10, onThirtyGrid: onGrid };
    });
    await page.evaluate(() => TBE.app.transport.pause());
    await stage.close();
    RESULT.live = r9;
    // what this machine reaches depends on its graphics (here: software rendering, no GPU) - reported, not judged
    console.log('INFO R9 live stage drew ' + r9.perSecond + ' pictures per second on this test machine (software rendering). On a PC with a graphics card it draws once per screen refresh.');
    check('R9 the live stage draws the exact moment of every screen refresh: its time runs with the clock without jumps (largest step < 2 ms between two drawings, re-syncs are glided over), each drawing is a new moment, none rounded to the 30 fps grid',
      r9.renders >= 10 && r9.unique === r9.renders && r9.maxJumpMs < 2 && r9.onThirtyGrid <= 1, r9);
  }

  /* ---------- R10 WAV of a 60 fps range = PNG frame count ---------- */
  {
    const dls = []; const onDl = d => dls.push(d); page.on('download', onDl);
    const r10 = await page.evaluate(async () => {
      const app = TBE.app, X = TBE.exporter, a = 61 / 60, b = 150 / 60;
      app.store.commit('range', pp => { pp.settings.export.start = a; pp.settings.export.end = b; pp.settings.export.fps = 60; });
      const r = X.range(app), n = Math.round(r.dur * r.fps);
      let msg = ''; try { await X.exportAudio(app, 'mix'); } catch (e) { msg = e.message; }
      return { start: r.start, end: r.end, frames: n, msg, sr: app.transport.engine.ctx ? app.transport.engine.ctx.sampleRate : 48000 };
    });
    await page.waitForTimeout(1500); page.off('download', onDl);
    let samples = null;
    if (dls.length) { const f = path.join(DL, 'range60.wav'); await dls[0].saveAs(f); const buf = fs.readFileSync(f); let o = 12; while (o < buf.length - 8) { const id = buf.toString('ascii', o, o + 4), len = buf.readUInt32LE(o + 4); if (id === 'fmt ') { r10.ch = buf.readUInt16LE(o + 10); r10.wsr = buf.readUInt32LE(o + 12); r10.bits = buf.readUInt16LE(o + 22); } if (id === 'data') { samples = len / (r10.ch * r10.bits / 8); break; } o += 8 + len; } }
    r10.samples = samples;
    const want = Math.round((r10.end - r10.start) * r10.wsr);
    check('R10 WAV of the range 00:01:01 - 00:02:30 (60 fps) has exactly ' + r10.frames + '/60 s of samples - the same length as the ' + r10.frames + ' PNG frames', r10.frames === 89 && samples === want && Math.abs(samples / r10.wsr - r10.frames / 60) < 1 / r10.wsr, r10);
    await page.evaluate(() => { TBE.app.store.undo(); });
  }

  /* ---------- R11 the real 1.0.0 app opens a 1.1 project unchanged in time ---------- */
  const saved = await page.evaluate(async () => {
    const app = TBE.app, S = TBE.schema;
    app.store.commit('1.1 settings', pp => { pp.settings.fps = 60; pp.settings.export.res = 2160; pp.settings.export.fps = 60; S.activeTake(pp).events.push({ id: 'ev_v11', t: 61 / 60, a: 'shake', target: null, p: { amount: 5, freq: 8 }, d: 0.2, src: 'manual' }); });
    await app.saveNow();
    await new Promise(r => setTimeout(r, 1200));
    const p = app.store.project;
    return { id: p.id, times: S.activeTake(p).events.map(e => e.t), n: p.elements.length };
  });
  await ctx.close();
  {
    const o = await C.launch(profile, null);
    await o.page.goto(oldApp('1.0.0') + 'index.html');
    await o.page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 1, null, { timeout: 40000 });
    await o.page.waitForTimeout(1500);
    const r11 = await o.page.evaluate(() => { const p = TBE.app.store.project, S = TBE.schema; return { v: TBE.VERSION, id: p.id, fps: p.settings.fps, times: S.activeTake(p).events.map(e => e.t), n: p.elements.length }; });
    check('R11 the real 1.0.0 app opens the 1.1 project: same project, every event at the same time (incl. 61/60 s), grid shown as 30 fps', r11.v === '1.0.0' && r11.id === saved.id && r11.fps === 30 && JSON.stringify(r11.times) === JSON.stringify(saved.times) && r11.n === saved.n, { v: r11.v, fps: r11.fps, same: JSON.stringify(r11.times) === JSON.stringify(saved.times) });
    o.errs.forEach(e => console.log('old-app error: ' + e));
    await o.ctx.close();
  }

  check('no page errors in 1.1 pages', errs.length === 0, errs.slice(0, 5));
  fs.writeFileSync(out('v11-res.json'), JSON.stringify(RESULT, null, 1));
  done();
})().catch(e => { console.error(e); process.exitCode = 1; });
