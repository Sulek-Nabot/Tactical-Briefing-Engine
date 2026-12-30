/* =============================================================================
   AUDIO CLIPS  -  shared by the control panel and the clean stage window.

   A clip is a window onto an imported file (non-destructive):
       start   where it sits on the briefing timeline (s)
       in/out  which part of the source file plays (s)     out = null -> to the end
       gain, fadeIn, fadeOut, muted, locked, speakerId
       music clips only:  loop + len (timeline length while looping)

   Everything here is a pure function of the project, so playback (Web Audio),
   the timeline drawing, the comms waveform, the stage window and the offline
   WAV export all agree to the sample.

     timeline time t  ->  source time  = in + (t - start)        (inside the clip)

   Splitting a clip at T gives  A: [start, T) with out = in + (T - start)
                                B: [T, end)  with in  = that same value
   so A's last sample is directly followed by B's first one - no gap, no overlap.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util;
  var C = TBE.clips = {};
  C.MIN_LEN = 1 / 30;           // shortest clip: one frame

  /* ---------- basic geometry ---------- */
  C.track = function (p, c) { for (var i = 0; i < p.audio.tracks.length; i++) if (p.audio.tracks[i].id === c.trackId) return p.audio.tracks[i]; return null; };
  C.isMusic = function (p, c) { var t = C.track(p, c); return !!(t && t.kind === 'music'); };
  C.narration = function (p) { return p.audio.clips.filter(function (c) { return !C.isMusic(p, c); }); };
  C.music = function (p) { return p.audio.clips.filter(function (c) { return C.isMusic(p, c); }); };
  C.byId = function (p, id) { for (var i = 0; i < p.audio.clips.length; i++) if (p.audio.clips[i].id === id) return p.audio.clips[i]; return null; };
  /* length of the source file (from the media list, or the analysis once it exists) */
  C.srcDur = function (p, mediaId) {
    var m = p.media[mediaId], d = m && m.duration;
    if (d > 0) return d;
    var an = TBE.audio && TBE.audio.peekAnalysis(mediaId);
    return an ? an.duration : 0;
  };
  C.outOf = function (p, c) {
    var sd = C.srcDur(p, c.mediaId);
    if (c.out == null) return sd > 0 ? sd : c.in + 1;
    return sd > 0 ? Math.min(c.out, sd) : c.out;
  };
  C.period = function (p, c) { return Math.max(C.MIN_LEN, C.outOf(p, c) - c.in); };   // one pass through the source
  C.len = function (p, c) {
    if (c.loop) return Math.max(C.MIN_LEN, c.len != null ? c.len : C.loopDefaultLen(p, c));
    return Math.max(0, C.outOf(p, c) - c.in);
  };
  C.loopDefaultLen = function (p, c) {
    var narr = 0;
    C.narration(p).forEach(function (n) { narr = Math.max(narr, n.start + Math.max(0, C.outOf(p, n) - n.in)); });
    return Math.max(C.period(p, c), Math.max(p.settings.duration || 30, narr) - c.start);
  };
  C.end = function (p, c) { return c.start + C.len(p, c); };
  /* source position for a timeline time (null when t is outside the clip) */
  C.srcAt = function (p, c, t) {
    if (t < c.start || t >= C.end(p, c)) return null;
    var d = t - c.start;
    if (c.loop) d = (d + (c.phase || 0)) % C.period(p, c);
    return c.in + d;
  };
  C.audible = function (p, c, opts) {
    var tr = C.track(p, c);
    if (!tr) return false;
    if (tr.kind === 'music' && !(p.audio.music && p.audio.music.enabled)) return false;
    if (opts && opts.ignoreMute) return true;
    return !c.muted && !tr.muted;
  };

  /* ---------- crossfades between touching clips on one track ---------- */
  var TOUCH = 0.5 / 30;          // edges closer than half a frame count as touching
  function neighbours(p, c) {
    var left = null, right = null, e = C.end(p, c);
    p.audio.clips.forEach(function (o) {
      if (o === c || o.trackId !== c.trackId || o.loop || c.loop) return;
      if (Math.abs(C.end(p, o) - c.start) < TOUCH) left = o;
      if (Math.abs(o.start - e) < TOUCH) right = o;
    });
    return { left: left, right: right };
  }
  /* a split of continuous audio needs no crossfade - it is already seamless */
  function continuous(p, a, b) { return a.mediaId === b.mediaId && Math.abs(C.outOf(p, a) - b.in) < 1e-6; }
  /* the crossfade region around the cut between a (outgoing) and b (incoming) */
  function xfadeRegion(p, a, b) {
    var xf = p.audio.crossfade || 0;
    if (xf <= 0.001 || continuous(p, a, b)) return null;
    var cut = b.start, x = xf / 2;
    var after = Math.max(0, C.srcDur(p, a.mediaId) - C.outOf(p, a));   // material after a's out-point
    var before = Math.max(0, b.in);                                       // material before b's in-point
    var r0 = cut - Math.min(x, before), r1 = cut + Math.min(x, after);
    if (r1 - r0 < 0.004) return null;
    return { r0: r0, r1: r1 };
  }

  /* ---------- gain envelope of one clip (clip gain x track gain x fades x crossfades) ---------- */
  C.envelope = function (p, c) {
    var tr = C.track(p, c), base = (c.gain == null ? 1 : c.gain) * (tr ? tr.gain : 1);
    var s = c.start, e = C.end(p, c), fi = Math.min(c.fadeIn || 0, (e - s)), fo = Math.min(c.fadeOut || 0, (e - s));
    var nb = neighbours(p, c);
    var xin = nb.left ? xfadeRegion(p, nb.left, c) : null, xout = nb.right ? xfadeRegion(p, c, nb.right) : null;
    var env = function (t) {
      var g = base;
      if (fi > 0 && t < s + fi) g *= U.clamp01((t - s) / fi);
      if (fo > 0 && t > e - fo) g *= U.clamp01((e - t) / fo);
      if (xin && t < xin.r1) g *= t <= xin.r0 ? 0 : Math.sin(Math.PI / 2 * (t - xin.r0) / (xin.r1 - xin.r0));
      if (xout && t > xout.r0) g *= t >= xout.r1 ? 0 : Math.cos(Math.PI / 2 * (t - xout.r0) / (xout.r1 - xout.r0));
      return g;
    };
    // the clip plays a little longer / earlier inside a crossfade (using material outside in/out)
    env.t0 = xin ? Math.min(s, xin.r0) : s;
    env.t1 = xout ? Math.max(e, xout.r1) : e;
    env.knots = [s, s + fi, e - fo, e].concat(xin ? [xin.r0, xin.r1] : [], xout ? [xout.r0, xout.r1] : []);
    env.dense = [];                        // regions that need more than straight lines
    if (fi > 0) env.dense.push([s, s + fi, 'lin']);
    if (fo > 0) env.dense.push([e - fo, e, 'lin']);
    if (xin) env.dense.push([xin.r0, xin.r1, 'curve']);
    if (xout) env.dense.push([xout.r0, xout.r1, 'curve']);
    return env;
  };
  /* envelope as straight-line points between a and b (for Web Audio automation) */
  C.envPoints = function (env, a, b) {
    var ts = [a, b];
    env.knots.forEach(function (k) { if (k > a && k < b) ts.push(k); });
    env.dense.forEach(function (d) {
      if (d[2] !== 'curve' && (d[1] - d[0]) < 0.0001) return;
      var n = d[2] === 'curve' ? 24 : 2;
      for (var i = 1; i < n; i++) { var t = d[0] + (d[1] - d[0]) * i / n; if (t > a && t < b) ts.push(t); }
    });
    ts.sort(function (x, y) { return x - y; });
    var out = [];
    ts.forEach(function (t) { if (!out.length || t - out[out.length - 1][0] > 1e-5) out.push([t, env(t)]); });
    return out;
  };

  /* ---------- playback plan: what to play, from where, for how long ----------
     returns [{ clip, mediaId, kind, t0, t1, src0, env }]  (timeline seconds)
     kind = 'narration' | 'dialogue' | 'music' (narration tracks can be marked as character dialogue)
     opts: { narration: true, dialogue: (= narration), music: true, ignoreCats: false }
     An audio category switched off in project.audio.cats is left out (unless ignoreCats). */
  C.categoryOf = function (p, c) {
    if (C.isMusic(p, c)) return 'music';
    var tr = null;
    p.audio.tracks.forEach(function (t) { if (t.id === c.trackId) tr = t; });
    return tr && tr.role === 'dialogue' ? 'dialogue' : 'narration';
  };
  C.plan = function (p, opts) {
    opts = opts || {};
    var out = [], cats = p.audio.cats || {};
    p.audio.clips.forEach(function (c) {
      var cat = C.categoryOf(p, c), music = cat === 'music';
      var want = music ? opts.music : cat === 'dialogue' ? (opts.dialogue != null ? opts.dialogue : opts.narration) : opts.narration;
      if (want === false) return;
      if (!opts.ignoreCats && !music && cats[cat] && cats[cat].on === false) return;
      if (!C.audible(p, c)) return;
      var env = C.envelope(p, c);
      if (c.loop) {
        var per = C.period(p, c), end = C.end(p, c), ph = (c.phase || 0) % per;
        out.push({ clip: c, mediaId: c.mediaId, kind: 'music', t0: c.start, t1: Math.min(end, c.start + per - ph), src0: c.in + ph, env: env });
        for (var t = c.start + per - ph; t < end - 1e-6; t += per) out.push({ clip: c, mediaId: c.mediaId, kind: 'music', t0: t, t1: Math.min(end, t + per), src0: c.in, env: env });
      } else {
        var t0 = env.t0, t1 = env.t1, src0 = c.in - (c.start - t0);
        if (t1 - t0 > 1e-4) out.push({ clip: c, mediaId: c.mediaId, kind: cat, t0: t0, t1: t1, src0: src0, env: env });
      }
    });
    return out;
  };

  /* ---------- comms waveform: activity of the edited audio at any time ----------
     who:  speaker id shown on the panel (clips assigned to that speaker + unassigned clips count)
     Muted clips count only when project.audio.mutedWave === 'signal'. Gaps are silent. */
  /* envelopes are cached until the audio part of the project changes (edits mutate the project in place) */
  var envCache = { sig: null, map: {} };
  function refreshEnv(p) {
    var sig = JSON.stringify(p.audio.clips) + JSON.stringify(p.audio.tracks) + p.audio.crossfade + (p.audio.music && p.audio.music.enabled);
    if (sig !== envCache.sig) { envCache.sig = sig; envCache.map = {}; }
  }
  function envFor(p, c) { return envCache.map[c.id] || (envCache.map[c.id] = C.envelope(p, c)); }
  C.relevant = function (p, who) {
    refreshEnv(p);
    var signal = p.audio.mutedWave === 'signal';
    return C.narration(p).filter(function (c) {
      if (who !== undefined && c.speakerId && c.speakerId !== who) return false;
      return C.audible(p, c, { ignoreMute: signal });
    });
  };
  /* raw activity (0..1) at timeline time t, before gate / decay. */
  function rawAt(p, list, t, sm) {
    var best = 0;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (t < c.start || t >= C.end(p, c)) continue;
      var an = TBE.audio.peekAnalysis(c.mediaId);
      if (!an) continue;
      var src = c.in + (t - c.start), out = C.outOf(p, c);
      var f0 = Math.floor(c.in * an.rate), f1 = Math.min(an.frames - 1, Math.floor(out * an.rate - 1e-6));
      var fi = Math.floor(src * an.rate), acc = 0, n = 0;
      for (var s = -sm; s <= sm; s++) { var j = fi + s; if (j >= f0 && j <= f1) { acc += an.rms[j]; n++; } }
      if (!n) continue;
      var v = acc / n / 255;
      var g = envFor(p, c)(t);                   // clip volume + fades move the reading like a level meter (dB)
      v = g <= 0.0001 ? 0 : U.clamp01(v + 20 * Math.log10(g) / 54);
      if (v > best) best = v;
    }
    return best;
  }
  /* levels for `count` moments ending at t, `step` seconds apart (index 0 = now).
     Each value uses gate, sensitivity, smoothing and decay - a pure function of t,
     so scrubbing and replays always look the same. */
  C.levels = function (p, t, wave, who, count, step) {
    count = count || 1; step = step || 1 / 30;
    var rate = 60, sens = wave.sensitivity || 1, gate = wave.gate || 0, sm = Math.round(wave.smooth || 0);
    var rel = Math.max(0.02, wave.decay || 0.2), back = Math.min(90, Math.ceil(rel * rate * 4));
    var from = t - (count - 1) * step - back / rate - 0.05;
    var list = C.relevant(p, who).filter(function (c) { return C.end(p, c) > from && c.start <= t; });
    var out = new Float32Array(count);
    if (!list.length) return out;
    var span = Math.ceil(((count - 1) * step) * rate) + back + 1, raw = new Float32Array(span);
    for (var k = 0; k < span; k++) {
      var v = rawAt(p, list, t - k / rate, sm);
      raw[k] = U.clamp01((v - gate) / (1 - gate)) * sens;
    }
    for (var i = 0; i < count; i++) {
      var off = Math.round(i * step * rate), best = 0;
      for (var b = 0; b <= back && off + b < span; b++) {
        var x = raw[off + b] * Math.exp(-(b / rate) / rel);
        if (x > best) best = x;
      }
      out[i] = U.clamp01(best);
    }
    return out;
  };
  C.level = function (p, t, wave, who) { return C.levels(p, t, wave, who, 1)[0]; };
  /* frequency bands (0..1 x 16) of the loudest relevant clip at t. With `wave`, the
     loudest recent frame within the decay window is used (same release as the level),
     so frequency bars fall back smoothly instead of dropping to zero between syllables. */
  C.bandsAt = function (p, t, who, wave) {
    var out = new Float32Array(16), best = -1, list = C.relevant(p, who);
    var rel = wave ? Math.max(0.02, wave.decay || 0.2) : 0, back = wave ? Math.min(90, Math.ceil(rel * 60 * 4)) : 0;
    for (var k = 0; k <= back; k++) {
      var tk = t - k / 60, dk = wave ? Math.exp(-(k / 60) / rel) : 1;
      list.forEach(function (c) {
        var src = C.srcAt(p, c, tk), an = src == null ? null : TBE.audio.peekAnalysis(c.mediaId);
        if (!an) return;
        var f = Math.min(an.frames - 1, Math.floor(src * an.rate)), lvl = an.rms[f] * dk;
        if (lvl <= best) return;
        best = lvl;
        var g = envFor(p, c)(tk), shift = g <= 0.0001 ? -1 : 20 * Math.log10(g) / 62;
        for (var b = 0; b < an.nb; b++) out[b] = U.clamp01(an.bands[f * an.nb + b] / 255 + shift) * dk;
      });
    }
    return out;
  };
  /* the real recorded waveform (min / max per column) of the last `secs` seconds */
  C.scope = function (p, t, secs, cols, who) {
    var out = new Float32Array(cols * 2), list = C.relevant(p, who).filter(function (c) { return C.end(p, c) > t - secs && c.start <= t; });
    if (!list.length) return out;
    for (var i = 0; i < cols; i++) {
      var ta = t - secs + secs * i / cols, tb = t - secs + secs * (i + 1) / cols, mn = 0, mx = 0;
      list.forEach(function (c) {
        var an = TBE.audio.peekAnalysis(c.mediaId);
        if (!an) return;
        var a = Math.max(ta, c.start), b = Math.min(tb, C.end(p, c));
        if (b <= a) return;
        var g = envFor(p, c)((a + b) / 2), out1 = C.outOf(p, c);
        var s0 = c.in + (a - c.start), s1 = Math.min(out1, c.in + (b - c.start));
        var i0 = Math.max(0, Math.floor(s0 * an.peakRate)), i1 = Math.min(an.peaks.length / 2 - 1, Math.max(i0, Math.ceil(s1 * an.peakRate) - 1));
        for (var k = i0; k <= i1; k++) { var lo = an.peaks[k * 2] / 127 * g, hi = an.peaks[k * 2 + 1] / 127 * g; if (lo < mn) mn = lo; if (hi > mx) mx = hi; }
      });
      out[i * 2] = mn; out[i * 2 + 1] = mx;
    }
    return out;
  };

  /* ---------- speaker from clips (speakerMode 'clips') ----------
     intervals where an audible narration clip with a speaker plays */
  C.speakerIntervals = function (p) {
    return C.narration(p).filter(function (c) { return c.speakerId && C.audible(p, c); })
      .map(function (c) { return { t0: c.start, t1: C.end(p, c), speaker: c.speakerId }; })
      .sort(function (a, b) { return a.t0 - b.t0; });
  };
  /* media ids every window should have analysed */
  C.mediaIds = function (p) { var m = {}; p.audio.clips.forEach(function (c) { m[c.mediaId] = true; }); return Object.keys(m); };
})(window);
