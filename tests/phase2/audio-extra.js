const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await open();
  await page.waitForTimeout(1200);
  /* edit while playing: move Lisbon's clip under the playhead, then mute its track */
  const r = await page.evaluate(async () => {
    const app = TBE.app, tr = app.transport, eng = tr.engine; await tr.prepareAudio(); eng.ensure();
    const an = eng.ctx.createAnalyser(); an.fftSize = 1024; eng.master.connect(an);
    const buf = new Float32Array(1024), rms = () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.sqrt(s / buf.length); };
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
    tr.play(7.25);                                 // gap between "Jane 1" (ends 7.2) and "Lisbon" (starts 7.8)
    await wait(250); out.gapBefore = rms();
    app.store.commit('move while playing', p => { const c = p.audio.clips.find(x => x.name === 'Lisbon'); c.start = 7.0; });
    await wait(300); out.afterMove = rms(); out.tAfterMove = tr.now();
    app.store.commit('mute while playing', p => { p.audio.tracks[0].muted = true; });
    await wait(250); out.afterMute = rms();
    app.store.commit('unmute', p => { p.audio.tracks[0].muted = false; });
    tr.pause(); out.clockSrc = tr.src;
    return out;
  });
  check('B. playing a gap is silent', r.gapBefore < 1e-5, r.gapBefore);
  check('B. moving a clip under the playhead WHILE playing is heard at once', r.afterMove > 1e-4, r);
  check('B. muting a track while playing silences it', r.afterMute < 1e-5, r.afterMute);
  /* several narration tracks mix together; a muted track is left out */
  const m = await page.evaluate(async () => {
    const app = TBE.app, sr = app.transport.engine.ctx.sampleRate;
    const a = await T2.importWav('a.wav', T2.toneWav(3, 300, sr)), b = await T2.importWav('b.wav', T2.toneWav(3, 500, sr));
    app.store.commit('two tracks', p => { const S = TBE.schema, t1 = S.newTrack('narration', 'A'), t2 = S.newTrack('narration', 'B'); p.audio.tracks = [t1, t2]; p.audio.clips = [S.newClip({ trackId: t1.id, mediaId: a, start: 0, out: 3 }), S.newClip({ trackId: t2.id, mediaId: b, start: 1, out: 3 })]; p.settings.duration = 5; });
    const both = await T2.render(), sa = T2.src(a).data, sb = T2.src(b).data;
    let maxd = 0; for (let i = 0; i < 4 * sr; i++) { const want = (i < 3 * sr ? sa[i] : 0) + (i >= sr && i < 4 * sr ? sb[i - sr] : 0); maxd = Math.max(maxd, Math.abs(both.data[i] - want)); }
    app.store.commit('mute B', p => { p.audio.tracks[1].muted = true; });
    const one = await T2.render(); let maxm = 0; for (let i = 0; i < 4 * sr; i++) maxm = Math.max(maxm, Math.abs(one.data[i] - (i < 3 * sr ? sa[i] : 0)));
    return { maxd, maxm };
  });
  check('B. two narration tracks play together (exact sum)', m.maxd < 1e-6, m.maxd);
  check('B. a muted track is left out', m.maxm < 1e-6, m.maxm);
  /* no audio at all -> the silent clock still runs */
  const s = await page.evaluate(async () => {
    const app = TBE.app, tr = app.transport;
    app.store.commit('no audio', p => { p.audio.clips = []; p.audio.tracks = []; p.settings.duration = 12; });
    tr.play(1); await new Promise(r => setTimeout(r, 600)); const t = tr.now(), src = tr.src; tr.pause();
    return { src, t, len: tr.length() };
  });
  check('B. a project without audio keeps its silent clock (length = last action + 0.5 s, as in phase 1)', s.src === 'silent' && s.t > 1.4 && s.t < 1.9 && Math.abs(s.len - 30.9333) < 1e-3, s);   // phase 6 demo: last action ends 30.43 s
  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
