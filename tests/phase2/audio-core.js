const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await open();
  // 60 s source at the context rate, so no resampling hides anything
  const info = await page.evaluate(async () => {
    var sr = TBE.app.transport.engine.ensure().sampleRate;
    var id = await T2.importWav('test-source-60s.wav', T2.sourceWav(60, sr, 11));
    window.SRC = id;
    return { id, sr };
  });
  console.log('context sample rate', info.sr);

  /* 1 + 2: trim beginning and end - only source 10..23 s, placed at 5 s */
  const r1 = await page.evaluate(async () => {
    T2.setClips(SRC, [{ start: 5, in: 10, out: 23 }], function (p) { p.settings.duration = 25; });
    var o = await T2.render(), s = T2.src(SRC), sr = o.sr;
    return {
      len: o.data.length / sr,
      before: T2.maxAbs(o.data, 0, 5 * sr - 1),
      inside: T2.maxDiff(o.data, 5 * sr, s.data, 10 * sr, 13 * sr),
      insideLevel: T2.rms(o.data, 5 * sr, 18 * sr),
      after: T2.maxAbs(o.data, 18 * sr + 1, 25 * sr),
      firstSampleMatches: o.data[5 * sr] === s.data[10 * sr], lastSampleMatches: o.data[18 * sr - 1] === s.data[23 * sr - 1]
    };
  });
  check('1. trimmed start: silence before the clip', r1.before === 0, r1.before);
  check('1. trimmed start: timeline 5-18 s == source 10-23 s (sample exact)', r1.inside === 0 && r1.insideLevel > 0.1 && r1.firstSampleMatches, r1);
  check('2. trimmed end: playback stops at the out-point (silence after 18 s)', r1.after === 0 && r1.lastSampleMatches, r1.after);

  /* 3: split into three, source preserved (one frame-aligned cut, one NOT aligned) */
  const r3 = await page.evaluate(async () => {
    var app = TBE.app, AE = TBE.audioEdit;
    var ids = T2.setClips(SRC, [{ start: 0, in: 0, out: 20 }], function (p) { p.settings.duration = 22; p.settings.snap = false; });
    var ref = await T2.render();
    app.sel.set('clip', ids); app.transport.seek(6.0); AE.split(app);
    var right = app.sel.ids.slice(); app.transport.seek(13.37); AE.split(app);
    var c = T2.clips();
    var out = await T2.render(), sr = out.sr, d = ref.data;
    var cut1 = Math.round(6.0 * sr);
    return {
      n: c.length, clips: c,
      contiguous: c[0].out === TBE.clips.byId(app.store.project, c[1].id).in && c[1].out === TBE.clips.byId(app.store.project, c[2].id).in,
      maxAll: T2.maxDiff(out.data, 0, d, 0, d.length),
      maxAligned: T2.maxDiff(out.data, cut1 - 2000, d, cut1 - 2000, 4000),
      refRms: T2.rms(d, 0, d.length)
    };
  });
  check('3. split into 3 clips', r3.n === 3, r3.clips.map(c => [c.start, c.in, c.out]));
  check('3. A.out == B.in exactly (no gap / overlap in the source)', r3.contiguous);
  check('3. frame-aligned cut is bit-identical to the unsplit recording', r3.maxAligned === 0, r3.maxAligned);
  check('3. whole render vs unsplit: no audible difference', r3.maxAll < 1e-6, 'max sample diff ' + r3.maxAll.toFixed(6) + ' (signal rms ' + r3.refRms.toFixed(3) + ')');
  const und = await page.evaluate(() => { var s = TBE.app.store; s.undo(); var a = s.project.audio.clips.length; s.undo(); var b = s.project.audio.clips.length; s.redo(); s.redo(); return [a, b, s.project.audio.clips.length]; });
  check('3. undo / redo of splits', und[0] === 2 && und[1] === 1 && und[2] === 3, und);

  /* 4: delete the middle section -> silence */
  const r4 = await page.evaluate(async () => {
    var app = TBE.app, c = T2.clips(), sr0;
    var ref = await T2.render();
    TBE.audioEdit.deleteClips(app, [c[1].id]);
    var out = await T2.render(), sr = out.sr;
    return { left: T2.maxDiff(out.data, 0, ref.data, 0, Math.floor(6 * sr) - 1), gap: T2.maxAbs(out.data, Math.ceil(6 * sr) + 1, Math.floor(13.37 * sr) - 1), right: T2.maxDiff(out.data, Math.ceil(13.37 * sr) + 2, ref.data, Math.ceil(13.37 * sr) + 2, Math.floor(6 * sr)), n: T2.clips().length, len: TBE.app.transport.length() };
  });
  check('4. delete middle: gap is silent, both sides unchanged', r4.gap === 0 && r4.left === 0 && r4.right < 0.02 && r4.n === 2, r4);

  /* 5: ripple delete with recorded actions */
  const r5 = await page.evaluate(async () => {
    var app = TBE.app, S = TBE.schema;
    app.store.undo();                                   // bring the middle clip back
    var c = T2.clips(), mid = c[1];
    app.store.commit('test events', function (p) {
      var tk = S.activeTake(p); tk.events = [S.newEvent(3, 'camera', null, { preset: p.camera.presets[0].id }), S.newEvent(8, 'speaker', null, { speaker: p.speakers[0].id }), S.newEvent(15, 'speaker', null, { speaker: p.speakers[1].id }), S.newEvent(18, 'camera', null, { preset: p.camera.presets[1].id })];
      p.takes.forEach(function (t2) { if (t2 !== tk) t2.events = [S.newEvent(16, 'camera', null, { preset: p.camera.presets[0].id })]; });
    });
    var ref = await T2.render();
    app.sel.set('clip', [mid.id]);
    TBE.audioEdit.ripple(app);
    var p = app.store.project, tk = S.activeTake(p), other = p.takes.filter(function (t2) { return t2 !== tk; })[0];
    var out = await T2.render(), sr = out.sr, d = mid.end - mid.start;
    return {
      d: d, clips: T2.clips().map(function (x) { return [+x.start.toFixed(4), x.in, x.out]; }),
      events: tk.events.map(function (e) { return +e.t.toFixed(4); }), other: other ? other.events.map(function (e) { return +e.t.toFixed(4); }) : null,
      audioLeft: T2.maxDiff(out.data, 0, ref.data, 0, Math.floor(6 * sr) - 2),
      audioMoved: T2.maxDiff(out.data, Math.ceil(6 * sr) + 2, ref.data, Math.ceil(13.37 * sr) + 2, Math.floor(6 * sr)),
      len: app.transport.length()
    };
  });
  check('5. ripple: later clip moved earlier by the removed length', Math.abs(r5.clips[1][0] - 6) < 1e-6, r5.clips);
  check('5. ripple: later actions moved with the audio (this take)', Math.abs(r5.events[2] - (15 - r5.d)) < 1e-6 && Math.abs(r5.events[3] - (18 - r5.d)) < 1e-6 && r5.events[0] === 3, r5.events);
  check('5. ripple: an action inside the removed part is kept, parked at the cut', Math.abs(r5.events[1] - 6) < 1e-6, r5.events[1]);
  check('5. ripple: actions of the other take moved too', r5.other && Math.abs(r5.other[0] - (16 - r5.d)) < 1e-6, r5.other);
  check('5. ripple: audio after the cut = what used to follow the removed part', r5.audioLeft === 0 && r5.audioMoved < 0.02, r5);

  /* 7 + 8: two speakers, comms waveform follows the right clip, gaps settle, muted option, follow-clips mode */
  const r7 = await page.evaluate(async () => {
    var app = TBE.app, p = app.store.project, C = TBE.clips, jane = p.speakers[0].id, lis = p.speakers[1].id;
    T2.setClips(SRC, [{ start: 1, in: 2, out: 5, speakerId: jane, name: 'J' }, { start: 6, in: 8, out: 10, speakerId: lis, name: 'L' }], function (pp) { pp.settings.duration = 12; });
    var W = { sensitivity: 1.4, gate: 0.06, smooth: 2, decay: 0.22 };
    var lv = function (t, who) { return C.level(app.store.project, t, W, who); };
    var res = { janeOnJane: lv(3, jane), janeOnLisbon: lv(7, jane), lisOnLisbon: lv(7, lis), lisOnJane: lv(3, lis), gap: lv(5.6, jane), gapLis: lv(5.6, lis), before: lv(0.5, jane) };
    // move Lisbon's clip 3 s later: the waveform follows it
    app.store.commit('move', function (pp) { pp.audio.clips[1].start = 9; });
    res.oldPlace = lv(7, lis); res.newPlace = lv(10, lis);
    // scrub determinism: same time -> same value
    res.det = lv(10.123, lis) === lv(10.123, lis);
    // muted clip
    app.store.commit('mute', function (pp) { pp.audio.clips[0].muted = true; });
    res.mutedInactive = lv(3, jane);
    app.store.commit('signal', function (pp) { pp.audio.mutedWave = 'signal'; });
    res.mutedSignal = lv(3, jane);
    app.store.commit('unmute', function (pp) { pp.audio.clips[0].muted = false; pp.audio.mutedWave = 'inactive'; });
    // follow-clips speaker mode with one manual event inside a gap
    app.store.commit('mode', function (pp) { pp.audio.speakerMode = 'clips'; var tk = TBE.schema.activeTake(pp); tk.events = [TBE.schema.newEvent(7, 'speaker', null, { speaker: pp.speakers[2].id })]; });
    var E = new TBE.Evaluator(), comms = app.store.project.elements.filter(function (e) { return e.type === 'comms'; })[0].id;
    var at = function (t) { return E.state(app.store.project, TBE.schema.activeTake(app.store.project).events, t, null).speakers[comms].speaker; };
    res.follow = [at(0.5), at(2), at(4.5), at(6), at(7.5), at(10), at(11.5)].map(function (id) { var s = app.store.project.speakers.filter(function (x) { return x.id === id; })[0]; return s ? s.callsign : null; });
    app.store.commit('mode back', function (pp) { pp.audio.speakerMode = 'manual'; });
    return res;
  });
  check('7. Jane\'s waveform reacts during Jane\'s clip', r7.janeOnJane > 0.3, r7.janeOnJane);
  check('7. Jane\'s waveform stays quiet during Lisbon\'s clip (and vice versa)', r7.janeOnLisbon === 0 && r7.lisOnJane === 0, [r7.janeOnLisbon, r7.lisOnJane]);
  check('7. Lisbon\'s waveform reacts during Lisbon\'s clip', r7.lisOnLisbon > 0.3, r7.lisOnLisbon);
  check('8. gaps between clips settle to zero', r7.gap === 0 && r7.gapLis === 0 && r7.before === 0, [r7.gap, r7.gapLis, r7.before]);
  check('8. moving a clip moves its waveform activity', r7.oldPlace === 0 && r7.newPlace > 0.3, [r7.oldPlace, r7.newPlace]);
  check('8. scrubbing is deterministic', r7.det);
  check('8. muted clip: quiet by default, reacts with "still react"', r7.mutedInactive === 0 && r7.mutedSignal > 0.3, [r7.mutedInactive, r7.mutedSignal]);
  check('7. follow-clips mode: clip speaker wins, latest change holds in gaps', JSON.stringify(r7.follow) === JSON.stringify([null, 'JANE', 'JANE', 'JANE', 'CHO', 'LISBON', 'LISBON']), r7.follow);

  /* 13: music independent of narration, OFF by default */
  const r13 = await page.evaluate(async () => {
    var app = TBE.app, AE = TBE.audioEdit, C = TBE.clips;
    T2.setClips(SRC, [{ start: 1, in: 0, out: 3 }], function (p) { p.settings.duration = 20; });
    var narrOnly = await T2.render({ narration: true, music: false });
    var mid = await T2.importWav('music-tone-4s.wav', T2.toneWav(4, 330, TBE.app.transport.engine.ctx.sampleRate));
    var before = app.store.project.audio.music.enabled;
    AE.addImported(app, [{ id: mid, kind: 'audio', name: 'music-tone-4s.wav' }], 'music');
    var p = app.store.project, mc = C.music(p)[0];
    var planOff = C.plan(p).filter(function (x) { return x.kind === 'music'; }).length;
    var lenOff = app.transport.length();
    app.store.commit('music on', function (pp) { pp.audio.music.enabled = true; pp.audio.music.volume = 1; });
    p = app.store.project; mc = C.music(p)[0];
    var iterations = C.plan(p).filter(function (x) { return x.kind === 'music'; }).length;
    var withMusicNarr = await T2.render({ narration: true, music: false });
    var mix = await T2.render({ narration: true, music: true }), musicOnly = await T2.render({ narration: false, music: true }), sr = mix.sr;
    // ripple narration must not move music
    var mStart = mc.start;
    app.sel.set('clip', [C.narration(p)[0].id]); AE.ripple(app);
    var musicAfter = C.music(app.store.project)[0].start;
    return {
      offByDefault: before === false, planOff: planOff, loop: mc.loop, len: C.len(p, mc), iterations: iterations,
      narrUnchanged: T2.maxDiff(narrOnly.data, 0, withMusicNarr.data, 0, narrOnly.data.length),
      fadeIn: [T2.rms(musicOnly.data, 0, 0.4 * sr), T2.rms(musicOnly.data, 3 * sr, 3.5 * sr)],
      musicInGap: T2.rms(mix.data, 10 * sr, 11 * sr), fadeOutEnd: T2.rms(musicOnly.data, musicOnly.data.length - 0.2 * sr, musicOnly.data.length),
      lenStable: lenOff === app.transport.length(), musicStayed: mStart === musicAfter
    };
  });
  check('13. music is OFF by default and not played', r13.offByDefault && r13.planOff === 0, r13);
  check('13. music loops for the briefing length', r13.loop && r13.iterations === 5 && Math.abs(r13.len - 20) < 1e-6, [r13.iterations, r13.len]);
  check('13. narration render identical with music on (independent)', r13.narrUnchanged === 0, r13.narrUnchanged);
  check('13. music fades in and out, plays in narration gaps', r13.fadeIn[0] < r13.fadeIn[1] * 0.5 && r13.musicInGap > 0.1 && r13.fadeOutEnd < 0.05, r13);
  check('13. ripple-editing narration never moves music; music never extends the timeline', r13.musicStayed && r13.lenStable);

  check('no page errors', errs.length === 0, errs);
  await ctx.close();
  done();
})();
