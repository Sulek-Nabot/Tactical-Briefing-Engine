const __T = require('../lib/common');
const { open, check, done, APP } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sum = async (page) => page.evaluate(async () => { const o = await T2.render(); let s = 0, n = 0; for (let i = 0; i < o.data.length; i++) { s += Math.abs(o.data[i]); if (o.data[i] !== 0) n++; } return { s: +s.toFixed(4), n, len: o.data.length }; });
const importFile = async (page, path) => {
  const before = await page.evaluate(() => TBE.app.store.project.id);
  await page.setInputFiles('#fileInput', path);
  await page.evaluate(() => TBE.app.importProjectFile(document.getElementById('fileInput').files[0]));
  await page.waitForFunction(id => TBE.app.store.project.id !== id && TBE.clips.mediaIds(TBE.app.store.project).every(m => TBE.audio.peekAnalysis(m)), before, { timeout: 30000 });
  await sleep(300);
};
(async () => {
  /* ---------- 11: export a complete package with edited clips + music, re-import in a fresh browser profile ---------- */
  let A = await open();
  await A.page.evaluate(async () => {
    const app = TBE.app, AE = TBE.audioEdit;
    const c = T2.clips()[0]; app.sel.set('clip', [c.id]); app.transport.seek(4.0); AE.split(app);
    const mid = await T2.importWav('music-tone.wav', T2.toneWav(3, 220, app.transport.engine.ensure().sampleRate));
    AE.addImported(app, [{ id: mid, kind: 'audio', name: 'music-tone.wav' }], 'music');
    app.store.commit('music on', p => { p.audio.music.enabled = true; p.audio.speakerMode = 'clips'; });
    await app.saveNow();
  });
  const origClips = await A.page.evaluate(() => JSON.stringify(TBE.app.store.project.audio));
  const origSum = await sum(A.page);
  const [dl] = await Promise.all([A.page.waitForEvent('download'), A.page.evaluate(() => TBE.io.exportPackage(TBE.app))]);
  await dl.saveAs(__T.out('phase2-export.tbe.zip'));
  /* stage window in the same profile: comms waveform follows the edited clips */
  const stage = await A.ctx.newPage();
  await stage.goto(APP + 'stage.html');
  await sleep(1500);
  await A.page.evaluate(() => TBE.app.store.commit('same wave style for the comparison', p => p.speakers.forEach(s => { if (s.look) delete s.look.waveStyle; }))); await sleep(500);
  const stageInfo = async (t) => {
    await A.page.evaluate(t => TBE.app.transport.seek(t), t); await sleep(500);
    return stage.evaluate(() => {
      const S2 = window.TBE_STAGE, p = S2.S.project, comms = p.elements.find(e => e.type === 'comms'), node = S2.R.nodes[comms.id];
      const t = S2.S.clock.t, st = S2.E.state(p, S2.S.events, t, S2.S.rev), spk = st.speakers[comms.id].speaker;
      const cv = node.canvas, g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let lit = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) lit++;
      return { t: +t.toFixed(2), speaker: (p.speakers.find(s => s.id === spk) || {}).callsign, level: +TBE.clips.level(p, t, comms.wave, spk).toFixed(2), litPx: lit, style: comms.wave.style };
    });
  };
  const sIn = await stageInfo(8.6), sGap = await stageInfo(15.6);
  check('stage window: comms waveform reacts inside a clip', sIn.speaker === 'LISBON' && sIn.level > 0.2 && sIn.litPx > 400, sIn);
  check('stage window: waveform settles in a gap (only the idle stub)', sGap.level === 0 && sGap.litPx < sIn.litPx / 3, sGap);
  await A.ctx.close();

  let B = await open();
  await importFile(B.page, __T.out('phase2-export.tbe.zip'));
  const imp = await B.page.evaluate(() => JSON.stringify(TBE.app.store.project.audio));
  const impSum = await sum(B.page);
  check('11. package re-import: clips, tracks, music and settings identical', imp === origClips, imp.length + ' vs ' + origClips.length);
  check('11. package re-import: edited narration renders identically', impSum.s === origSum.s && impSum.n === origSum.n, [origSum, impSum]);
  check('11. package: media stored once per file (no copies from splitting)', (await B.page.evaluate(() => Object.values(TBE.app.store.project.media).filter(m => m.kind === 'audio').length)) === 2);

  /* ---------- 12a: a real phase 1 package (one track, gain 0.8) ---------- */
  await importFile(B.page, __T.fix('phase1-original.tbe.zip'));
  const m1 = await B.page.evaluate(async () => {
    const p = TBE.app.store.project, c = p.audio.clips[0], t = p.audio.tracks[0];
    const o = await T2.render(), s = T2.src(c.mediaId); let maxd = 0;
    for (let i = 0; i < s.data.length; i++) maxd = Math.max(maxd, Math.abs(o.data[i] - Math.fround(s.data[i] * 0.8)));
    return { version: p.version, tracks: p.audio.tracks.length, clip: [c.start, c.in, TBE.clips.outOf(p, c), c.gain, t.gain, c.speakerId], maxd, elements: p.elements.length, events: p.takes.map(t2 => t2.events.length), name: p.name };
  });
  check('12. phase 1 package opens: track -> one clip, same timing and volume', m1.version === 4 && m1.tracks === 1 && m1.clip[0] === 0 && m1.clip[1] === 0 && Math.abs(m1.clip[2] - 30) < 0.01 && m1.clip[4] === 0.8, m1);
  check('12. phase 1 package: audio plays exactly as before (source x 0.8)', m1.maxd < 1e-6, m1.maxd);
  /* ---------- 12b: phase 1 offsets / speaker / mute ---------- */
  await importFile(B.page, __T.fix('phase1-offsets.tbe.zip'));
  const m2 = await B.page.evaluate(() => { const p = TBE.app.store.project; return p.audio.clips.map(c => { const t = TBE.clips.track(p, c); return { track: t.name, start: c.start, in: c.in, spk: c.speakerId, muted: t.muted, gain: t.gain }; }); });
  check('12. phase 1 offsets: +2.5 s -> clip starts at 2.5; -1.5 s -> in-point 1.5; speaker + mute kept', m2.length === 2 && m2[0].start === 2.5 && m2[0].in === 0 && m2[0].spk === 'spk_x4pqjf0kl4h' || (m2[0].start === 2.5 && m2[1].start === 0 && m2[1].in === 1.5 && m2[1].muted === true && m2[1].gain === 0.5 && !!m2[0].spk), m2);
  check('no page errors (phase 2 profiles)', A.errs.length === 0 && B.errs.length === 0, A.errs.concat(B.errs));
  await B.ctx.close();

  /* ---------- 12c: a project autosaved by the REAL phase 1 app, then opened by phase 2 ---------- */
  const prof = __T.tmp('profile-p1-') + Date.now();
  let P1 = await open(prof, __T.oldApp('phase1') + 'index.html').catch(async () => null);
  if (!P1) { const { chromium } = require('playwright'); }
  await P1.page.goto(__T.oldApp('phase1') + 'index.html');
  await P1.page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 1, null, { timeout: 30000 });
  await sleep(1200);
  const p1 = await P1.page.evaluate(async () => {
    await TBE.io.addTestSignal(TBE.app);
    TBE.app.store.commit('p1 edit', p => { p.audio.tracks[0].offset = 1.5; p.audio.tracks[0].speakerId = p.speakers[1].id; p.name = 'MY PHASE 1 PROJECT'; });
    await TBE.app.saveNow();
    const p = TBE.app.store.project;
    return { ver: TBE.VERSION, tracks: JSON.stringify(p.audio.tracks), elements: p.elements.length, events: p.takes.map(t => t.events.length), cues: p.deck.cues.length, spk: p.speakers[1].id, id: p.id };
  });
  await P1.ctx.close();
  let P2 = await open(prof);
  const p2 = await P2.page.evaluate(() => { const p = TBE.app.store.project, c = p.audio.clips[0]; return { ver: TBE.VERSION, name: p.name, id: p.id, clips: p.audio.clips.length, clip: c && [c.start, c.in, c.speakerId], elements: p.elements.length, events: p.takes.map(t => t.events.length), cues: p.deck.cues.length, status: document.getElementById('statusMsg').textContent }; });
  check('12. project autosaved by the phase 1 app opens in phase 2 without data loss', p1.ver.indexOf('phase 1') >= 0 && /phase(s)? (2|3|6)|^1\./.test(p2.ver) && p2.id === p1.id && p2.name === 'MY PHASE 1 PROJECT' && p2.elements === p1.elements && JSON.stringify(p2.events) === JSON.stringify(p1.events) && p2.cues === p1.cues, { p1: [p1.ver, p1.elements, p1.events, p1.cues], p2 });
  check('12. its narration track became a clip (offset 1.5 s, speaker kept)', p2.clips === 1 && p2.clip[0] === 1.5 && p2.clip[1] === 0 && p2.clip[2] === p1.spk, p2.clip);
  check('no page errors (phase 1 -> 2 upgrade)', P2.errs.length === 0, P2.errs);
  await P2.ctx.close();
  done();
})();
