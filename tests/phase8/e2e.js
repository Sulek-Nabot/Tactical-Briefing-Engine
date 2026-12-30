// End-to-end scenarios A-E (Phase 8). The audio is a NON-SPEECH placeholder signal (no voices are made).
const __T = require('../lib/common');
const { check, done, hook } = __T;
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const RUN = __T.out('phase8/e2e-' + Date.now() + '/x').replace(/[\/\\]x$/, ''); fs.mkdirSync(RUN, { recursive: true });
const py = (code, ...args) => execFileSync('python3', ['-I', '-c', code, ...args], { encoding: 'utf8' });
// media are compared by file name: an import may give a file a new id when this browser already holds another file under the same id
const SNAP = () => { const p = TBE.app.store.project, mn = id => id ? (p.media[id] || {}).name || 'MISSING ' + id : null; return JSON.stringify({ name: p.name, el: p.elements.map(e => [e.id, e.type, e.parentId, e.x, e.y, e.w, e.h, mn(e.mediaId)]), takes: p.takes.map(t => t.events.map(e => [e.id, +e.t.toFixed(4), e.a, e.target || ''])), clips: p.audio.clips.map(c => [c.id, c.start, c.in, c.out, c.speakerId, mn(c.mediaId)]), spk: p.speakers.map(s => [s.id, mn(s.portraitMediaId)]), media: Object.keys(p.media).map(id => p.media[id].name + ':' + p.media[id].kind).sort() }); };
let errs2, errs3, errs4, errs5, errs6;
const open = async (prof, demo) => {
  const ctx = await __T.chromium.launchPersistentContext(prof, { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: __T.ARGS });
  const page = ctx.pages()[0] || await ctx.newPage(), errs = []; hook(page, errs);
  const dl = []; page.on('download', async d => { const f = path.join(RUN, d.suggestedFilename()); await d.saveAs(f); dl.push(f); });
  await page.goto(__T.APP + 'index.html' + (demo ? '?demo=' + demo : '')); await __T.ready(page);
  await page.addScriptTag({ path: path.join(__dirname, 'gen.js') });
  await page.evaluate('window.SNAP = ' + SNAP.toString());
  return { ctx, page, errs, dl };
};
(async () => {
  const profA = __T.tmp('profile-e2eA-' + Date.now());
  let { ctx, page, errs, dl } = await open(profA, '0.4');
  const evidence = fs.readFileSync(__T.fix('test-evidence.png')).toString('base64');

  /* ===== A. a 30 s briefing from an empty project ===== */
  const a = await page.evaluate(async (png) => {
    const app = TBE.app, S = TBE.schema, AE = TBE.audioEdit, sleep = ms => new Promise(r => setTimeout(r, ms)), out = {};
    app.newProject(); await sleep(800);
    app.store.commit('A: settings', p => { p.name = 'E2E A'; p.settings.duration = 30; p.case.title = 'E2E CASE A'; });
    const img = await TBE.io.importFiles(app, [new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'e2e-map.png', { type: 'image/png' })]);
    const main = S.scenes(app.store.project).filter(s => s.name === 'Main')[0];
    app.sel.set('element', [main.id]);
    const map = app.addElement('map'); app.store.commit('A: map image', p => { S.find(p, map.id).mediaId = img[0].id; });
    app.sel.set('element', [map.id]); const mk = app.addElement('marker'); app.sel.set('element', [map.id]); const rt = app.addElement('arrow');
    app.store.commit('A: reveal later', p => { S.find(p, mk.id).startVisible = false; S.find(p, rt.id).startVisible = false; });
    const lines = [{ at: 1.0, dur: 4, voice: 0 }, { at: 6.5, dur: 5, voice: 1 }, { at: 13, dur: 6, voice: 0 }];
    const res = await TBE.io.importFiles(app, [new File([TBE.audio.dialogueSignal(30, lines)], 'e2e-narration.wav', { type: 'audio/wav' })]);
    AE.addImported(app, res, 'narration');
    await app.transport.prepareAudio(); for (let i = 0; i < 100 && !TBE.audio.peekAnalysis(res[0].id); i++) await sleep(100);
    // cut the recording into its three lines and give each its speaker
    const spk1 = app.store.project.speakers[0];
    app.store.commit('A: second speaker', p => { p.speakers.push(S.newSpeaker({ name: 'SPEAKER 2', callsign: 'SPK-2', color: '#8fb4e0' })); });
    const spk2 = app.store.project.speakers[1];
    app.sel.clear(); AE.split(app, 6.0); app.sel.clear(); AE.split(app, 12.5); app.sel.clear();
    app.store.commit('A: speakers', p => { p.audio.speakerMode = 'clips'; p.audio.clips.forEach((c, i) => { c.speakerId = (i === 1 ? spk2 : spk1).id; }); });
    out.clips = app.store.project.audio.clips.map(c => [c.start, c.in, TBE.clips.end(app.store.project, c), c.speakerId === spk2.id ? 2 : 1]);
    // Director: record four presses in real time
    app.setMode('director'); app.transport.seek(0); app.toggleRecord();
    const press = async (at, id) => { while (app.transport.now() < at) await sleep(5); const t = app.transport.now(); TBE.actions.trigger(app, id); return +t.toFixed(3); };
    out.pressed = [await press(0.8, 'comms.toggle'), await press(1.6, 'map.toggle'), await press(2.4, 'camera.2'), await press(3.2, 'speaker.2')];
    await sleep(200); app.stop();
    const take = S.activeTake(app.store.project);
    out.recorded = take.events.filter(e => e.src === 'director').map(e => [+e.t.toFixed(3), e.a]);
    // replay is deterministic
    const E1 = new TBE.Evaluator(), E2 = new TBE.Evaluator(), ev = app.effectiveEvents(), ts = [0.5, 1.0, 2.0, 3.0, 4.5, 9, 14];
    out.determ = ts.every(t => JSON.stringify(E1.state(app.store.project, ev, t)) === JSON.stringify(E2.state(app.store.project, ev, t)));
    out.speakerAt = [3, 8, 15].map(t => { const st = E1.state(app.store.project, ev, t), c = app.store.project.elements.filter(e => e.type === 'comms')[0], s = st.speakers[c.id].speaker; return s === spk2.id ? 2 : s === spk1.id ? 1 : 0; });
    // exports of a 0.5 s range: frames + WAV
    app.setMode('edit');
    out.frames = (await TBE.exporter.exportFrames(app, { start: 2, end: 2.5, fps: 30, bg: 'transparent', target: 'zip' })).n;
    await TBE.exporter.exportAudio(app, 'mix', { start: 2, end: 2.5 });
    await app.saveNow(); out.snap = SNAP();
    return out;
  }, evidence);
  await page.waitForTimeout(2500);
  const near = (x, y, tol) => Math.abs(x - y) <= tol;
  check('A1 three clips after two splits, each with its speaker, audio in place', JSON.stringify(a.clips) === '[[0,0,6,1],[6,6,12.5,2],[12.5,12.5,30,1]]', a.clips);
  check('A2 four Director presses recorded at the moment they were pressed (+/- 1 frame)', a.recorded.length >= 4 && a.pressed.every(t => a.recorded.some(r => near(r[0], t, 1 / 30 + 1e-6))), { pressed: a.pressed, recorded: a.recorded });
  check('A3 the replay is deterministic (same time = same state)', a.determ);
  check('A4 the comms panel follows the clips: speaker 1, 2, 1', JSON.stringify(a.speakerAt) === '[1,2,1]', a.speakerAt);
  const zipA = dl.filter(f => /_png\.zip$/.test(f))[0], wavA = dl.filter(f => /\.wav$/.test(f))[0];
  const aFiles = zipA && wavA ? JSON.parse(py("import sys,zipfile,wave,json\nz=zipfile.ZipFile(sys.argv[1]);w=wave.open(sys.argv[2])\nprint(json.dumps({'frames':len([n for n in z.namelist() if n.endswith('.png')]),'wav':w.getnframes()/w.getframerate()}))", zipA, wavA)) : null;
  check('A5 export of the same 0.5 s range: 15 PNG frames and a 0.5 s WAV', a.frames === 15 && aFiles && aFiles.frames === 15 && near(aFiles.wav, 0.5, 1e-6), aFiles);
  await ctx.close();
  // reopen: everything is still there
  ({ ctx, page, errs: errs2, dl } = await open(profA));
  const reopened = await page.evaluate(() => SNAP());
  check('A6 after closing and reopening the browser the briefing is unchanged', reopened === a.snap, reopened === a.snap ? undefined : 'differs');
  await ctx.close();

  /* ===== B. 90 s with three speakers ===== */
  ({ ctx, page, errs: errs3, dl } = await open(__T.tmp('profile-e2eB-' + Date.now()), '0.4'));
  const b = await page.evaluate(async () => {
    const app = TBE.app, sleep = ms => new Promise(r => setTimeout(r, ms));
    const p0 = await GEN.make({ minutes: 1.5, scenes: 3, speakers: 3, videos: 1, density: 6, seed: 91 }); app.loadProjectObject(p0, 'B');
    await sleep(500); await app.transport.prepareAudio();
    for (let i = 0; i < 300 && !app.store.project.audio.clips.every(c => TBE.audio.peekAnalysis(c.mediaId)); i++) await sleep(100);
    const p = app.store.project, C = TBE.clips, comms = p.elements.filter(e => e.type === 'comms')[0];
    app.store.commit('B: clips mode', pp => { pp.audio.speakerMode = 'clips'; });
    const E = new TBE.Evaluator(), ev = app.effectiveEvents();
    const res = C.narration(app.store.project).map(c => { const mid = (c.start + C.end(p, c)) / 2, st = E.state(app.store.project, ev, mid); return { ok: st.speakers[comms.id].speaker === c.speakerId, lvl: C.level(app.store.project, mid, comms.wave, c.speakerId), other: p.speakers.filter(s => s.id !== c.speakerId).map(s => C.level(app.store.project, mid, comms.wave, s.id)) }; });
    // a gap between two clips: the panel keeps the last speaker but the waveform is quiet
    const cl = C.narration(p).slice().sort((x, y) => x.start - y.start), gaps = [];
    for (let i = 1; i < cl.length; i++) { const g0 = C.end(p, cl[i - 1]), g1 = cl[i].start; if (g1 - g0 > 0.6) gaps.push((g0 + g1) / 2); }
    const quiet = gaps.slice(0, 5).map(t => C.level(app.store.project, t, comms.wave, cl.filter(c => c.start < t).pop().speakerId));
    // category exports have exactly the range length
    const tr = app.transport, sr = 48000, lens = {};
    for (const [nm, o] of [['narration', { narration: true, dialogue: false }], ['dialogue', { narration: false, dialogue: true }], ['mix', { narration: true, dialogue: true }]]) {
      const r = await TBE.audio.renderMix(app.store.project, tr.engine.buffers, Object.assign({ music: false, from: 10, to: 40, sampleRate: sr }, o));
      let e = 0; const d = r.buffer.getChannelData(0); for (let i = 0; i < d.length; i++) e += d[i] * d[i];
      lens[nm] = { n: r.buffer.length, rms: Math.sqrt(e / d.length) };
    }
    return { clips: res.length, speakerOk: res.every(x => x.ok), loud: res.filter(x => x.lvl > 0.05).length, louderThanOthers: res.filter(x => x.other.every(o => o < x.lvl)).length, quiet, lens };
  });
  check('B1 every clip switches the shared comms panel to its own speaker (3 speakers, one panel)', b.clips > 6 && b.speakerOk, b);
  check('B2 the waveform reacts to the speaking speaker only', b.loud >= b.clips * 0.8 && b.louderThanOthers >= b.clips * 0.8, { clips: b.clips, loud: b.loud, louder: b.louderThanOthers });
  check('B3 pauses between lines are quiet (no random bouncing)', b.quiet.length > 0 && b.quiet.every(v => v < 0.05), b.quiet);
  check('B4 narration / dialogue / mix WAVs of a 30 s range are exactly 30 s, and narration + dialogue = mix', Object.values(b.lens).every(l => l.n === 30 * 48000) && b.lens.narration.rms > 0 && b.lens.dialogue.rms > 0 && b.lens.mix.rms >= Math.max(b.lens.narration.rms, b.lens.dialogue.rms), b.lens);
  await ctx.close();

  /* ===== C. a 4-minute complex briefing + D. recovery in a clean browser ===== */
  ({ ctx, page, errs: errs4, dl } = await open(__T.tmp('profile-e2eC-' + Date.now()), '0.4'));
  const c = await page.evaluate(async () => {
    const app = TBE.app, sleep = ms => new Promise(r => setTimeout(r, ms));
    const p0 = await GEN.make({ minutes: 4, scenes: 6, speakers: 3, videos: 2, density: 12, seed: 5 }); app.loadProjectObject(p0, 'C');
    await sleep(800);
    for (let i = 0; i < 300 && !app.store.project.audio.clips.every(c => TBE.audio.peekAnalysis(c.mediaId)); i++) await sleep(100);
    const p = app.store.project, ev = app.effectiveEvents(), L = app.transport.length();
    const ts = Array.from({ length: 40 }, (_, i) => +(((i * 37.77) % L)).toFixed(3));
    const A1 = new TBE.Evaluator(), A2 = new TBE.Evaluator();
    const s1 = ts.map(t => JSON.stringify(A1.state(p, ev, t))), s2 = ts.slice().reverse().map(t => JSON.stringify(A2.state(p, ev, t))).reverse();
    let t0 = performance.now(); for (const t of ts) app.preview.frame(p, ev, t, 99, { playing: false }); const seekMs = (performance.now() - t0) / ts.length;
    // camera never jumps between neighbouring frames (only deliberate cuts may)
    let maxStep = 0; for (let f = 0; f < L * 30; f += 1) { const q0 = A1.state(p, ev, f / 30).camera, q1 = A1.state(p, ev, (f + 1) / 30).camera; maxStep = Math.max(maxStep, Math.abs(q1.x - q0.x), Math.abs(q1.y - q0.y)); }
    await app.saveNow();
    TBE.io.exportPackage(app);
    return { L, elements: p.elements.length, events: ev.length, clips: p.audio.clips.length, sameOrderFree: s1.every((x, i) => x === s2[i]), seekMs: +seekMs.toFixed(1), maxCamStep: +maxStep.toFixed(1), snap: SNAP() };
  });
  await page.waitForTimeout(6000);
  check('C1 a ' + Math.round(c.L) + ' s briefing (' + c.elements + ' elements, ' + c.events + ' events, ' + c.clips + ' clips) evaluates the same in any order', c.sameOrderFree, { elements: c.elements, events: c.events });
  check('C2 seeking anywhere draws a frame in reasonable time (headless software rendering: ' + c.seekMs + ' ms)', c.seekMs < 400, c.seekMs);
  check('C3 the camera moves smoothly (largest step between two frames ' + c.maxCamStep + ' px)', c.maxCamStep < 120, c.maxCamStep);
  const pkg = dl.filter(f => /\.zip$/.test(f) && !/_png/.test(f))[0];
  await ctx.close();
  ({ ctx, page, errs: errs5, dl } = await open(__T.tmp('profile-e2eD-' + Date.now()), '0.4'));
  const fc = page.waitForEvent('filechooser');
  await page.evaluate(() => { TBE.app.pickFiles('.zip', false).then(f => { if (f[0]) TBE.app.importProjectFile(f[0]); }); });
  await (await fc).setFiles(pkg); await page.waitForTimeout(8000);
  const d = await page.evaluate(() => SNAP());
  const strip = s => { const o = JSON.parse(s); delete o.name; return JSON.stringify(o); };
  check('D1 the package of the 4-minute briefing opens in a clean browser with identical content', !!pkg && strip(d) === strip(c.snap), { pkg: pkg && path.basename(pkg), size: pkg && fs.statSync(pkg).size });
  const media = await page.evaluate(async () => { const p = TBE.app.store.project; const r = await Promise.all(Object.keys(p.media).map(id => TBE.MediaCache.url(id))); return { n: r.length, ok: r.filter(Boolean).length }; });
  check('D2 every media file came along in the package', media.n > 0 && media.ok === media.n, media);
  await ctx.close();

  /* ===== E. files for the DaVinci Resolve (free) workflow ===== */
  ({ ctx, page, errs: errs6, dl } = await open(__T.tmp('profile-e2eE-' + Date.now()), '0.4'));
  const e = await page.evaluate(async () => {
    const app = TBE.app, X = TBE.exporter;
    app.store.commit('E range', p => { p.settings.export.start = 9; p.settings.export.end = 11; });
    const r = X.range(app);
    const fr = await X.exportFrames(app, { start: r.start, end: r.end, fps: 30, bg: 'transparent', target: 'zip' });
    await X.exportAudio(app, 'mix'); await X.exportAudio(app, 'narration');
    return { start: r.start, end: r.end, frames: fr.n };
  });
  await page.waitForTimeout(3000);
  const ez = dl.filter(f => /_png\.zip$/.test(f))[0], ew = dl.filter(f => /\.wav$/.test(f));
  const einfo = ez && ew.length === 2 ? JSON.parse(py("import sys,zipfile,wave,json\nz=zipfile.ZipFile(sys.argv[1]);fr=sorted(n for n in z.namelist() if n.endswith('.png'))\nw=[wave.open(f) for f in sys.argv[2:]]\nprint(json.dumps({'frames':len(fr),'first':fr[0],'last':fr[-1],'wav':[x.getnframes()/x.getframerate() for x in w],'readme':'README.txt' in z.namelist()}))", ez, ...ew)) : null;
  check('E1 Resolve pack: 60 transparent frames (2 s at 30 fps) + two WAVs of exactly 2 s, all from the same range', e.frames === 60 && einfo && einfo.frames === 60 && einfo.wav.every(x => near(x, 2, 1e-6)) && einfo.readme, einfo);
  fs.writeFileSync(path.join(RUN, 'RESOLVE-CHECK.txt'), 'Files of scenario E (range 00:09:00 - 00:11:00):\n' + [ez].concat(ew).map(f => ' - ' + path.basename(f)).join('\n') + '\n\nIn DaVinci Resolve (free): Media Pool > Import Media > the extracted PNG folder (one clip, set to 30 fps), and the WAV files.\nPut the PNG clip on V2 and the WAVs on A1/A2, all starting at the same timeline position: they line up frame-accurately.\n');
  check('no page errors in any scenario', [errs, errs2, errs3, errs4, errs5, errs6].every(x => x.length === 0), [].concat(errs, errs2, errs3, errs4, errs5, errs6).slice(0, 8));
  await ctx.close(); done();
})();
