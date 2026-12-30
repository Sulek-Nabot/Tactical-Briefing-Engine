/* in-page test helpers */
window.T2 = {
  app: function () { return TBE.app; },
  /* deterministic, position-unique test source: changing tones + seeded noise */
  sourceWav: function (seconds, sr, seed, amp) {
    sr = sr || 48000; amp = amp || 0.5;
    var n = Math.round(seconds * sr), out = new Float32Array(n), rnd = TBE.util.rng(seed || 7);
    for (var i = 0; i < n; i++) { var t = i / sr, f = 180 + 37 * Math.floor(t); out[i] = amp * (0.6 * Math.sin(2 * Math.PI * f * t) + 0.4 * (rnd() * 2 - 1)); }
    return TBE.audio.encodeWav([out], sr);
  },
  toneWav: function (seconds, freq, sr) {
    sr = sr || 48000; var n = Math.round(seconds * sr), out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = 0.4 * Math.sin(2 * Math.PI * freq * i / sr);
    return TBE.audio.encodeWav([out], sr);
  },
  importWav: async function (name, wav) {
    var res = await TBE.io.importFiles(TBE.app, [new File([wav], name, { type: 'audio/wav' })]);
    return res[0].id;
  },
  /* replace the project's audio with exactly these clips on one narration track */
  setClips: function (mediaId, clips, extra) {
    var app = TBE.app, S = TBE.schema;
    app.store.commit('test setup', function (p) {
      var tr = S.newTrack('narration', 'Test');
      p.audio.tracks = [tr]; p.audio.clips = clips.map(function (c) { return S.newClip(Object.assign({ trackId: tr.id, mediaId: mediaId, name: c.name || 'c' }, c)); });
      if (extra) extra(p);
    }, { structural: true });
    return app.store.project.audio.clips.map(function (c) { return c.id; });
  },
  render: async function (opts) {
    var app = TBE.app, tr = app.transport; await tr.prepareAudio();
    var anyBuf = Object.values(tr.engine.buffers)[0];
    var r = await TBE.audio.renderMix(app.store.project, tr.engine.buffers, Object.assign({ narration: true, music: false, from: 0, to: tr.length(), sampleRate: anyBuf ? anyBuf.sampleRate : 48000 }, opts || {}));
    return { data: r.buffer.getChannelData(0), sr: r.buffer.sampleRate };
  },
  src: function (mediaId) { var b = TBE.app.transport.engine.buffers[mediaId]; return { data: b.getChannelData(0), sr: b.sampleRate }; },
  maxDiff: function (a, ai, b, bi, n) { var m = 0; for (var i = 0; i < n; i++) { var d = Math.abs(a[ai + i] - b[bi + i]); if (d > m) m = d; } return m; },
  maxAbs: function (a, i0, i1) { var m = 0; for (var i = Math.max(0, i0); i < Math.min(a.length, i1); i++) { var v = Math.abs(a[i]); if (v > m) m = v; } return m; },
  rms: function (a, i0, i1) { var s = 0, n = 0; for (var i = Math.max(0, i0); i < Math.min(a.length, i1); i++) { s += a[i] * a[i]; n++; } return n ? Math.sqrt(s / n) : 0; },
  clips: function () { var p = TBE.app.store.project; return p.audio.clips.map(function (c) { return { id: c.id, name: c.name, start: c.start, in: c.in, out: TBE.clips.outOf(p, c), end: TBE.clips.end(p, c), track: c.trackId, spk: c.speakerId }; }); }
};
