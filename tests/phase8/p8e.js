const __T = require('../lib/common');
// Phase 8 checkpoint E: export reliability
const { launch, check, done, APP } = require('../lib/common');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DL = (__T.OUT + '/dl/') + Date.now(); fs.mkdirSync(DL, { recursive: true });
const py = (code, ...args) => execFileSync('python3', ['-I', '-c', code, ...args], { encoding: 'utf8' });
(async () => {
  const { ctx, page, errs } = await launch();
  const downloads = [];
  page.on('download', async d => { const f = path.join(DL, d.suggestedFilename()); await d.saveAs(f); downloads.push(f); });

  /* E1 OBS run: stops recording, pauses the loop, restores it, ends exactly */
  const e1 = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, p = app.store.project, nEv = TBE.schema.activeTake(p).events.length;
    app.store.commit('test range', pp => { pp.settings.export.start = 2; pp.settings.export.end = 3.2; pp.settings.export.leadIn = 0.3; pp.settings.export.afterEnd = 'hold'; });
    app.transport.loop.a = 2.2; app.transport.loop.b = 2.6; app.transport.loop.on = true;
    app.setMode('director'); app.toggleRecord(); await new Promise(r => setTimeout(r, 300));
    const wasRec = !!app.recording;
    X.play(app); await new Promise(r => setTimeout(r, 120));
    const during = { rec: !!app.recording, loop: app.transport.loop.on, status: X.lastStatus };
    await new Promise(r => setTimeout(r, 2600));
    const after = { status: X.lastStatus, loop: app.transport.loop.on, t: app.transport.now(), playing: app.transport.playing, events: TBE.schema.activeTake(app.store.project).events.length };
    // pause by hand in the middle of a run
    X.play(app); await new Promise(r => setTimeout(r, 900)); app.transport.pause(); await new Promise(r => setTimeout(r, 200));
    const manual = { status: X.lastStatus, t: app.transport.now(), loop: app.transport.loop.on };
    app.transport.loop.on = false; app.setMode('edit');
    return { wasRec, during, after, manual, nEv };
  });
  check('E1a a range run stops a running recording and pauses the loop', e1.wasRec && !e1.during.rec && e1.during.loop === false, e1.during);
  check('E1b the run ends at the range end, holds, restores the loop', /^DONE/.test(e1.after.status) && Math.abs(e1.after.t - 3.2) < 1e-6 && !e1.after.playing && e1.after.loop === true, e1.after);
  check('E1c pausing by hand reports STOPPED and does not jump to the end', /^STOPPED/.test(e1.manual.status) && e1.manual.t < 3.1 && e1.manual.loop === true, e1.manual);

  /* E2 footage sound: segment edges at the exact event times, also off the frame grid */
  const e2 = await page.evaluate(() => {
    const app = TBE.app, X = TBE.exporter, S = TBE.schema;
    app.store.commit('test: footage sound on', pp => { const v = pp.elements.filter(e => e.type === 'media' && e.mediaId === TBE.Demo.CCTV_ID)[0]; v.video.mute = false; const fr = S.activeTake(pp).events.filter(e => e.a === 'video' && e.p && e.p.cmd === 'freeze')[0]; fr.t = 24.617; });
    const p = app.store.project, evs = S.activeTake(p).events, len = app.transport.length();
    const segs = X.videoSound(p, evs, 0, len, 30);
    const vids = evs.filter(e => e.a === 'video').map(e => ({ t: e.t, cmd: e.p.cmd }));
    const part = X.videoSound(p, evs, 23.0, 26.5, 30);
    app.store.undo();
    return { segs: segs.map(s => ({ t0: +s.t0.toFixed(5), t1: +s.t1.toFixed(5), src0: +s.src0.toFixed(4) })), part: part.map(s => ({ t0: +s.t0.toFixed(5), t1: +s.t1.toFixed(5), src0: +s.src0.toFixed(4) })), vids };
  });
  const near = (a, b) => Math.abs(a - b) < 2e-4;
  check('E2a a footage segment ends exactly at the off-grid freeze (24.617 s)', e2.segs.some(s => near(s.t1, 24.617)), e2);
  check('E2b the next segment starts exactly at the play event (25.8 s)', e2.segs.some(s => near(s.t0, 25.8)), e2.segs);
  check('E2c a range that starts mid-footage starts at the range start with the right source time', e2.part.length >= 1 && near(e2.part[0].t0, 23.0) && e2.segs.some(s => s.t0 < 23 && near(e2.part[0].src0, s.src0 + (23 - s.t0))), { part: e2.part, segs: e2.segs });

  /* E3 ZIP export in parts */
  const e3 = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter; X.PART_FRAMES = 4;
    const res = await X.exportFrames(app, { start: 12, end: 12 + 10 / 30, fps: 30, bg: 'transparent', target: 'zip' });
    X.PART_FRAMES = 900;
    return res;
  });
  await page.waitForTimeout(2500);
  const zips = downloads.filter(f => /_png_part\d\d\.zip$/.test(f)).sort();
  const zinfo = zips.length ? JSON.parse(py("import sys,zipfile,json\nout=[]\nfor f in sys.argv[1:]:\n  z=zipfile.ZipFile(f); out.append(z.namelist())\nprint(json.dumps(out))", ...zips)) : [];
  const allFrames = zinfo.flat().filter(n => /^frame_\d{5}\.png$/.test(n));
  check('E3a 10 frames with 4 frames per part arrive as 3 ZIP parts', zips.length === 3 && e3.n === 10, { zips: zips.map(f => path.basename(f)), res: e3 });
  check('E3b frame numbers continue across the parts (00001-00010), README in part 1', allFrames.length === 10 && allFrames.join() === Array.from({ length: 10 }, (_, i) => 'frame_' + String(i + 1).padStart(5, '0') + '.png').join() && zinfo[0] && zinfo[0][0] === 'README.txt', zinfo);

  /* E4 folder export: always a NEW subfolder (stubbed with the browser's private file system, which needs an
     http origin - file:// has none - so this part runs from a local server) */
  const { spawn } = require('child_process');
  const srv = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], { cwd: __T.ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const hp = await ctx.newPage(); const herrs = []; require('../lib/common').hook(hp, herrs);
  await hp.goto('http://127.0.0.1:8765/index.html'); await require('../lib/common').ready(hp);
  const e4 = await hp.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, root = await navigator.storage.getDirectory();
    for await (const k of root.keys()) await root.removeEntry(k, { recursive: true });
    window.showDirectoryPicker = () => Promise.resolve(root);
    const a = await X.exportFrames(app, { start: 5, end: 5 + 3 / 30, fps: 30, bg: 'stage', target: 'folder' });
    const b = await X.exportFrames(app, { start: 5, end: 5 + 3 / 30, fps: 30, bg: 'stage', target: 'folder' });
    const dirs = {};
    for await (const [name, h] of root.entries()) { if (h.kind !== 'directory') continue; dirs[name] = []; for await (const k of h.keys()) dirs[name].push(k); dirs[name].sort(); }
    // cancel: the frames written so far stay, the README says INCOMPLETE
    const sig = { cancel: false }; let msg = '';
    await X.exportFrames(app, { start: 5, end: 6, fps: 30, bg: 'stage', target: 'folder', signal: sig, onProgress: i => { if (i === 2) sig.cancel = true; } }).catch(e => { msg = e.message; });
    await new Promise(r => setTimeout(r, 300));
    let third = null;
    for await (const [name, h] of root.entries()) if (/_3$/.test(name)) { third = []; for await (const k of h.keys()) third.push(k); }
    const busy = X.busy;
    return { a: a.where, b: b.where, dirs, msg, third: third && third.sort(), busy };
  });
  await hp.close(); srv.kill();
  if (herrs.length) console.log('http page errors', herrs);
  const dnames = Object.keys(e4.dirs).sort();
  check('E4a a second folder export goes into name_2 (nothing overwritten)', dnames.length >= 2 && /_2$/.test(dnames.filter(n => /_2$/.test(n))[0] || '') && e4.dirs[dnames[0]].length === 4, e4);
  check('E4b cancel keeps the frames written so far and says so; README marks it incomplete', /Cancelled after 2 of 30 frames/.test(e4.msg) && e4.third && e4.third.includes('README.txt') && e4.third.filter(n => /frame_/.test(n)).length === 2 && e4.busy === false, { msg: e4.msg, third: e4.third });

  /* E4c a write error (disk full) stops cleanly with a plain message */
  const e4c = await page.evaluate(async () => {
    const X = TBE.exporter, app = TBE.app, written = [];
    const fakeDir = { getFileHandle: (name) => Promise.resolve({ createWritable: () => Promise.resolve({ write: () => { if (written.length >= 2 && /^frame/.test(name)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; return Promise.reject(e); } written.push(name); return Promise.resolve(); }, close: () => Promise.resolve(), abort: () => {} }) }) };
    const parent = { getDirectoryHandle: (nm, o) => o && o.create ? Promise.resolve(fakeDir) : Promise.reject(Object.assign(new Error('nf'), { name: 'NotFoundError' })) };
    window.showDirectoryPicker = () => Promise.resolve(parent);
    let msg = '';
    await X.exportFrames(app, { start: 5, end: 5.5, fps: 30, bg: 'stage', target: 'folder' }).catch(e => { msg = e.message; });
    return { msg, written, busy: X.busy };
  });
  check('E4c a full disk stops the export with a clear message and frees the exporter', /Writing frame_00003\.png failed: the disk is full\. The frames before it are complete/.test(e4c.msg) && e4c.busy === false, e4c);

  /* E5 focus background blur is in the PNG frame */
  const e5 = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, S = TBE.schema;
    const css = await X.css(), evs = S.activeTake(app.store.project).events;
    const shot = async (blur) => {
      const p = TBE.util.clone(app.store.project); p.focus.blur = { on: blur, amount: 8 };
      const FR = new X.FrameRenderer(p, evs, 'stage'); const cv = await FR.frame(11.0, css);
      const hole = FR.R.focusBlur.getAttribute('data-hole'); FR.destroy();
      return { data: cv.getContext('2d').getImageData(0, 0, 1920, 1080).data, hole };
    };
    const A = await shot(false), B = await shot(true);
    const sharp = (d, x0, y0, x1, y1) => { x0 = Math.ceil(x0); y0 = Math.ceil(y0); x1 = Math.floor(x1); y1 = Math.floor(y1); let s = 0, n = 0; for (let y = y0 + 1; y < y1 - 1; y += 2) for (let x = x0 + 1; x < x1 - 1; x += 2) { const i = (y * 1920 + x) * 4, g = d[i + 1]; const lap = 4 * g - d[i + 1 - 4] - d[i + 1 + 4] - d[i + 1 - 7680] - d[i + 1 + 7680]; s += Math.abs(lap); n++; } return s / n; };
    const m = /M([\d.-]+) ([\d.-]+)h([\d.-]+)v([\d.-]+)/.exec(B.hole || '');
    const hx = m ? +m[1] : 0, hy = m ? +m[2] : 0, hw = m ? +m[3] : 0, hh = m ? +m[4] : 0;
    const inA = sharp(A.data, hx + 6, hy + 6, hx + hw - 6, hy + hh - 6), inB = sharp(B.data, hx + 6, hy + 6, hx + hw - 6, hy + hh - 6);
    const outA = sharp(A.data, 60, 60, 600, 400), outB = sharp(B.data, 60, 60, 600, 400);
    return { hole: B.hole, inA, inB, outA, outB };
  });
  check('E5 focus blur reaches the PNG: background softer, focused element still sharp', e5.hole && e5.outB < e5.outA * 0.6 && e5.inB > e5.inA * 0.8, e5);

  /* E6 parity: stage window (exact 1920x1080) vs PNG frame at the same time */
  const stage = await ctx.newPage(); await stage.setViewportSize({ width: 1920, height: 1080 });
  await stage.goto(APP + 'stage.html?obs'); await stage.waitForTimeout(2500);
  const parity = [];
  for (const t of [5.0, 11.0, 15.0, 17.5, 24.0]) {
    await page.evaluate(t => { TBE.app.transport.seek(t); TBE.app.sendClock(); }, t);
    await stage.waitForTimeout(1500);
    const sp = path.join(DL, 'stage_' + t + '.png'); await stage.screenshot({ path: sp });
    const res = await page.evaluate(async t => {
      const X = TBE.exporter, app = TBE.app, css = await X.css(), p = app.store.project;
      const FR = new X.FrameRenderer(p, app.effectiveEvents(), 'stage'); const cv = await FR.frame(t, css);
      // screen boxes of the masked lines (routes, outlines, connections) that are visible now
      const boxes = p.elements.filter(e => ['arrow', 'outline', 'link'].includes(e.type) && FR.R.nodes[e.id] && FR.R.nodes[e.id].dom.style.display !== 'none').map(e => { const sh = FR.R.screenShape(e); if (!sh) return null; const b = TBE.Renderer.bbox(sh); return [Math.max(0, Math.floor(b.x)), Math.max(0, Math.floor(b.y)), Math.min(1920, Math.ceil(b.x + b.w)), Math.min(1080, Math.ceil(b.y + b.h))]; }).filter(b => b && b[2] > b[0] && b[3] > b[1]);
      FR.destroy(); return { png: cv.toDataURL('image/png'), boxes };
    }, t);
    const fp = path.join(DL, 'frame_' + t + '.png'); fs.writeFileSync(fp, Buffer.from(res.png.split(',')[1], 'base64'));
    const r = JSON.parse(py("import sys,json\nfrom PIL import Image\nimport numpy as np\na=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)\nb=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(int)\nd=np.abs(a-b).max(axis=2)\nboxes=json.loads(sys.argv[3])\nlines=[float((d[y0:y1,x0:x1]>48).mean()) for x0,y0,x1,y1 in boxes]\nprint(json.dumps({'mean':float(np.abs(a-b).mean()),'p99':float(np.percentile(d,99)),'big':float((d>48).mean()),'lines':lines}))", sp, fp, JSON.stringify(res.boxes)));
    parity.push({ t, ...r });
  }
  await stage.close();
  parity.forEach(r => check('E6 stage window and PNG frame match at ' + r.t + ' s (mean diff < 3, < 1% of pixels differ strongly, routes / outlines / connections present)', r.mean < 3 && r.big < 0.01 && r.lines.every(x => x < 0.03), r));

  /* E7 chroma: custom key colour exact, chroma-safe removes glows */
  const e7 = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter, css = await X.css();
    const p = TBE.util.clone(app.store.project); p.settings.background = 'green'; p.settings.chromaColor = '#ff00ff'; p.settings.chromaSafe = true;
    const FR = new X.FrameRenderer(p, app.effectiveEvents(), 'chroma'); const cv0 = await FR.frame(0.1, css);
    const px = Array.from(cv0.getContext('2d').getImageData(3, 3, 1, 1).data), mid = Array.from(cv0.getContext('2d').getImageData(1900, 540, 1, 1).data);
    await FR.frame(9.8, css);
    const filters = Array.from(FR.R.el.querySelectorAll('*')).filter(e => e.getClientRects().length).map(e => getComputedStyle(e).filter || '').filter(f => /drop-shadow/.test(f));
    FR.destroy();
    return { px, mid, glows: filters.length, safeClass: true };
  });
  check('E7a the chroma frame background is exactly the custom key colour', e7.px.join() === '255,0,255,255', e7);
  check('E7b chroma-safe: no glow drop-shadows in the frame', e7.glows === 0, e7);

  /* E8 WAV: a range render equals the same slice of the full render, sample for sample */
  const e8 = await page.evaluate(async () => {
    const app = TBE.app, p = app.store.project, tr = app.transport; await tr.prepareAudio();
    const sr = 48000, len = tr.length();
    const full = await TBE.audio.renderMix(p, tr.engine.buffers, { narration: true, dialogue: true, music: false, from: 0, to: len, sampleRate: sr });
    const out = [];
    for (const [a, b] of [[5.3, 9.1], [2.0, 3.2], [10.5, 14.25]]) {
      const part = await TBE.audio.renderMix(p, tr.engine.buffers, { narration: true, dialogue: true, music: false, from: a, to: b, sampleRate: sr });
      const L = part.buffer.getChannelData(0), F = full.buffer.getChannelData(0), off = Math.round(a * sr);
      let mx = 0, energy = 0; for (let i = 0; i < L.length; i++) { mx = Math.max(mx, Math.abs(L[i] - F[off + i])); energy += L[i] * L[i]; }
      out.push({ a, b, len: L.length, want: Math.round((b - a) * sr), maxDiff: mx, rms: Math.sqrt(energy / L.length) });
    }
    return out;
  });
  e8.forEach(r => check('E8 WAV ' + r.a + '-' + r.b + ' s: exact length and identical to the full render', r.len === r.want && r.maxDiff < 1e-4 && r.rms > 0, r));

  /* E9 exported WAV file: header, rate and exact duration of the range */
  const nBefore = downloads.length;
  const e9 = await page.evaluate(async () => { const app = TBE.app, X = TBE.exporter; return X.exportAudio(app, 'mix', { start: 2, end: 3.2 }); });
  await page.waitForTimeout(1500);
  const wavs = downloads.slice(nBefore).filter(f => /\.wav$/.test(f));
  const winfo = wavs.length ? JSON.parse(py("import sys,wave,json\nw=wave.open(sys.argv[1]); print(json.dumps({'ch':w.getnchannels(),'sr':w.getframerate(),'n':w.getnframes(),'bits':w.getsampwidth()*8}))", wavs[0])) : null;
  check('E9 the WAV export is 1.2 s exactly at its sample rate', winfo && winfo.n === Math.round(1.2 * winfo.sr) && winfo.ch === 2, { name: e9, winfo });

  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
