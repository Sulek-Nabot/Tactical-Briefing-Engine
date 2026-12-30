/* =============================================================================
   AUDIO
   1. analyze()   - runs ONCE when you import a recording. It stores loudness
                    and 16 frequency bands, 60 times per second, plus a peak
                    overview for the timeline. The comms waveform is drawn from
                    this data, so it is correct while scrubbing, replaying a
                    take, or rendering with the sound muted.
   2. Engine      - plays the edited CLIPS (narration + music buses) through
                    Web Audio and provides the master clock (sample-accurate,
                    matched to what you hear). Gaps between clips are silence,
                    but the clock keeps running.
   3. renderMix() - the same schedule rendered offline into a WAV file, so the
                    edited narration / music can go straight into DaVinci Resolve.
   4. testSignal()- synthetic NON-SPEECH test tracks (noise bursts + beeps) so
                    you can check the waveform before recording your own voice.
   No speech is ever generated.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util;
  var A = TBE.audio = {};
  A.RATE = 60;          // analysis frames per second
  A.BANDS = 16;
  A.PEAK_RATE = 100;    // timeline overview points per second

  /* ---------- FFT (radix-2, in place) ---------- */
  function makeFFT(n) {
    var levels = Math.log2(n) | 0, rev = new Uint32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
    for (var i = 0; i < n; i++) { var r = 0, x = i; for (var b = 0; b < levels; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
    for (i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    return function (re, im) {
      for (var i = 0; i < n; i++) { var j = rev[i]; if (j > i) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (var size = 2; size <= n; size <<= 1) {
        var half = size >> 1, step = n / size;
        for (var s = 0; s < n; s += size) {
          for (var k = 0; k < half; k++) {
            var a = s + k, bb = a + half, wr = cos[k * step], wi = -sin[k * step];
            var tr = re[bb] * wr - im[bb] * wi, ti = re[bb] * wi + im[bb] * wr;
            re[bb] = re[a] - tr; im[bb] = im[a] - ti; re[a] += tr; im[a] += ti;
          }
        }
      }
    };
  }

  /* AudioBuffer -> analysis object (async, reports progress 0..1) */
  A.analyze = function (buffer, onProgress) {
    var sr = buffer.sampleRate, len = buffer.length, ch = buffer.numberOfChannels;
    var mono = new Float32Array(len);
    for (var c = 0; c < ch; c++) { var d = buffer.getChannelData(c); for (var i = 0; i < len; i++) mono[i] += d[i] / ch; }
    var duration = len / sr;
    var frames = Math.max(1, Math.ceil(duration * A.RATE));
    var N = 2048, fft = makeFFT(N), re = new Float32Array(N), im = new Float32Array(N), win = new Float32Array(N);
    for (i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    // log-spaced band edges 80 Hz .. 8 kHz
    var edges = [];
    for (var b = 0; b <= A.BANDS; b++) edges.push(Math.round(80 * Math.pow(8000 / 80, b / A.BANDS) / (sr / N)));
    var rms = new Uint8Array(frames), bands = new Uint8Array(frames * A.BANDS);
    var rmsWin = Math.round(sr / 30);
    var npk = Math.max(1, Math.ceil(duration * A.PEAK_RATE)), peaks = new Int8Array(npk * 2), pkLen = sr / A.PEAK_RATE;
    for (var p = 0; p < npk; p++) {
      var a0 = Math.floor(p * pkLen), a1 = Math.min(len, Math.floor((p + 1) * pkLen)), mn = 0, mx = 0;
      for (i = a0; i < a1; i++) { var v = mono[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      peaks[p * 2] = Math.round(U.clamp(mn, -1, 1) * 127); peaks[p * 2 + 1] = Math.round(U.clamp(mx, -1, 1) * 127);
    }
    var f = 0;
    return new Promise(function (resolve) {
      function chunk() {
        var end = Math.min(frames, f + 400);
        for (; f < end; f++) {
          var centre = Math.round((f + 0.5) * sr / A.RATE);
          // loudness (RMS over 1/30 s) mapped -58..-4 dBFS -> 0..1
          var s0 = Math.max(0, centre - (rmsWin >> 1)), s1 = Math.min(len, s0 + rmsWin), acc = 0;
          for (i = s0; i < s1; i++) acc += mono[i] * mono[i];
          var r = Math.sqrt(acc / Math.max(1, s1 - s0)), db = 20 * Math.log10(r + 1e-9);
          rms[f] = Math.round(U.clamp01((db + 58) / 54) * 255);
          // spectrum
          var w0 = centre - N / 2;
          for (i = 0; i < N; i++) { var si = w0 + i; re[i] = si >= 0 && si < len ? mono[si] * win[i] : 0; im[i] = 0; }
          fft(re, im);
          for (b = 0; b < A.BANDS; b++) {
            var lo = Math.max(1, edges[b]), hi = Math.max(lo + 1, edges[b + 1]), e = 0;
            for (var k = lo; k < hi && k < N / 2; k++) e += re[k] * re[k] + im[k] * im[k];
            var mag = Math.sqrt(e / (hi - lo)) / (N / 4), bdb = 20 * Math.log10(mag + 1e-9);
            bands[f * A.BANDS + b] = Math.round(U.clamp01((bdb + 78) / 62) * 255);
          }
        }
        if (onProgress) onProgress(f / frames);
        if (f < frames) setTimeout(chunk, 0);
        else resolve({ version: 1, sampleRate: sr, duration: duration, rate: A.RATE, frames: frames, rms: rms, nb: A.BANDS, bands: bands, peakRate: A.PEAK_RATE, peaks: peaks });
      }
      chunk();
    });
  };

  /* displayed level (0..1) at time t with gate / sensitivity / smoothing / release.
     Pure function of t, so the waveform is identical every time you play or scrub. */
  A.level = function (an, t, wave) {
    if (!an || t < 0 || t >= an.duration) return 0;
    var rate = an.rate, f = t * rate, sens = wave.sensitivity || 1, gate = wave.gate || 0, sm = Math.round(wave.smooth || 0);
    var rel = Math.max(0.02, wave.decay || 0.2), back = Math.min(90, Math.ceil(rel * rate * 4));
    var best = 0, fi = Math.floor(f);
    for (var k = 0; k <= back; k++) {
      var idx = fi - k;
      if (idx < 0) break;
      var acc = 0, n = 0;
      for (var s = -sm; s <= sm; s++) { var j = idx + s; if (j >= 0 && j < an.frames) { acc += an.rms[j]; n++; } }
      var v = n ? acc / n / 255 : 0;
      v = U.clamp01((v - gate) / (1 - gate)) * sens;
      v *= Math.exp(-(k / rate) / rel);
      if (v > best) best = v;
    }
    return U.clamp01(best);
  };
  A.bandsAt = function (an, t) {
    var out = new Float32Array(A.BANDS);
    if (!an || t < 0 || t >= an.duration) return out;
    var f = Math.min(an.frames - 1, Math.floor(t * an.rate));
    for (var b = 0; b < an.nb; b++) out[b] = an.bands[f * an.nb + b] / 255;
    return out;
  };

  /* ---------- WAV encoding (16-bit PCM) ---------- */
  A.encodeWav = function (channels, sr) {
    var n = channels[0].length, nc = channels.length, bytes = 44 + n * nc * 2, dv = new DataView(new ArrayBuffer(bytes));
    function str(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, nc, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * nc * 2, true);
    dv.setUint16(32, nc * 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * nc * 2, true);
    var o = 44;
    for (var i = 0; i < n; i++) for (var c = 0; c < nc; c++) { dv.setInt16(o, Math.round(U.clamp(channels[c][i], -1, 1) * 32767), true); o += 2; }
    return new Blob([dv.buffer], { type: 'audio/wav' });
  };

  /* ---------- synthetic test track: band-limited noise bursts + radio beeps (no speech) ---------- */
  A.testSignal = function (seconds) {
    seconds = seconds || 30;
    var sr = 44100, n = Math.round(seconds * sr), out = new Float32Array(n), rnd = U.rng(77);
    var t = 0.6;
    while (t < seconds - 1) {
      var phrase = 1.2 + rnd() * 2.6, amp = 0.25 + rnd() * 0.6, sylRate = 3.5 + rnd() * 3, beep = rnd() < 0.5;
      var s0 = Math.round(t * sr), s1 = Math.min(n, Math.round((t + phrase) * sr));
      var lp = 0, hp = 0, prev = 0;
      for (var i = s0; i < s1; i++) {
        var x = rnd() * 2 - 1;
        lp += 0.35 * (x - lp);                     // ~3 kHz low-pass
        hp = 0.96 * (hp + lp - prev); prev = lp;   // ~300 Hz high-pass
        var tt = (i - s0) / sr;
        var syl = Math.pow(Math.max(0, Math.sin(Math.PI * sylRate * tt + 0.7 * Math.sin(tt * 2.3))), 1.6);
        var edge = Math.min(1, tt / 0.05, (phrase - tt) / 0.08);
        out[i] += hp * amp * syl * edge * 0.9;
      }
      if (beep) {                                   // short 1.2 kHz "roger beep" after the burst
        var b0 = s1 + Math.round(0.08 * sr), b1 = Math.min(n, b0 + Math.round(0.12 * sr));
        for (i = b0; i < b1; i++) { var bt = (i - b0) / sr; out[i] += 0.22 * Math.sin(2 * Math.PI * 1200 * bt) * Math.min(1, bt / 0.005, (0.12 - bt) / 0.005); }
      }
      t += phrase + 0.35 + rnd() * 1.1;
    }
    return A.encodeWav([out], sr);
  };

  /* ---------- placeholder DIALOGUE (non-speech) for the demo ----------
     lines: [{ at, dur, voice: 0..n }]  ->  WAV. Each "voice" is filtered noise with a
     different colour and rhythm, so clips can be told apart - it is NOT speech. */
  A.dialogueSignal = function (seconds, lines) {
    var sr = 44100, n = Math.round(seconds * sr), out = new Float32Array(n), rnd = U.rng(4242);
    var voices = [
      { lp: 0.22, hp: 0.97, syl: 3.6, buzz: 118, amp: 0.55 },     // lower, slower
      { lp: 0.42, hp: 0.94, syl: 5.2, buzz: 196, amp: 0.48 },     // brighter, quicker
      { lp: 0.3, hp: 0.96, syl: 4.4, buzz: 150, amp: 0.5 }
    ];
    lines.forEach(function (ln) {
      var v = voices[ln.voice % voices.length], s0 = Math.round(ln.at * sr), s1 = Math.min(n, Math.round((ln.at + ln.dur) * sr));
      var lp = 0, hp = 0, prev = 0, ph = 0;
      for (var i = s0; i < s1; i++) {
        var tt = (i - s0) / sr, x = rnd() * 2 - 1;
        if (ln.kind === 'junk') {                 // a short knock / handling noise (something to trim away)
          var k = Math.exp(-tt * 18);
          out[i] += x * 0.7 * k * Math.min(1, tt / 0.002);
          continue;
        }
        ph += 2 * Math.PI * v.buzz * (1 + 0.04 * Math.sin(tt * 3.1)) / sr;
        lp += v.lp * (x * 0.8 + 0.2 * Math.sign(Math.sin(ph)) - lp);
        hp = v.hp * (hp + lp - prev); prev = lp;
        var syl = Math.pow(Math.max(0, Math.sin(Math.PI * v.syl * tt + 0.8 * Math.sin(tt * 1.7))), 1.5);
        var edge = Math.min(1, tt / 0.04, (ln.dur - tt) / 0.06);
        out[i] += hp * v.amp * syl * edge;
      }
    });
    for (var i = 0; i < n; i++) out[i] += (rnd() * 2 - 1) * 0.0015;   // faint room tone
    return A.encodeWav([out], sr);
  };

  /* ---------- schedule a playback plan (TBE.clips.plan) on a Web Audio context ----------
     t0 = timeline time that happens at context time `when`.  Used for live playback and
     for the offline WAV export, so both are identical.
     Everything is placed on the INTEGER SAMPLE GRID (timeline, context and source), so a
     split clip plays exactly the samples of the unsplit recording: no doubled, dropped or
     interpolated samples at the cut. Returns the grid-aligned { when, t0 } actually used. */
  A.schedule = function (ctx, buses, plan, t0, when, buffers, sink) {
    var sr = ctx.sampleRate, sf = function (t) { return Math.round(t * sr); };
    var whenF = Math.ceil(when * sr - 1e-7), t0F = sf(t0), whenQ = whenF / sr, t0Q = t0F / sr;
    plan.forEach(function (it) {
      var buf = buffers[it.mediaId];
      if (!buf) return;
      var bsr = buf.sampleRate, spanF = sf(it.t0), aF = Math.max(t0F, spanF), endF = sf(it.t1);
      if (endF - aF < 1) return;
      var srcF = Math.round(it.src0 * bsr) + (aF - spanF) * (bsr / sr);
      if (srcF < 0) { aF += Math.ceil(-srcF * sr / bsr); srcF = Math.round(it.src0 * bsr) + (aF - spanF) * (bsr / sr); if (endF - aF < 1) return; }
      if (srcF >= buf.length) return;
      var startAt = (whenF + (aF - t0F)) / sr, a = aF / sr;
      var src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf;
      var pts = TBE.clips.envPoints(it.env, a, endF / sr);
      g.gain.setValueAtTime(pts[0][1], startAt);
      for (var i = 1; i < pts.length; i++) g.gain.linearRampToValueAtTime(pts[i][1], whenQ + (pts[i][0] - t0Q));
      src.connect(g); g.connect(buses[it.kind] || buses.narration);
      src.start(startAt, srcF / bsr, (endF - aF - 0.5) / sr);      // -0.5: exactly endF - aF samples, never one more
      if (sink) sink.push(src, g);
    });
    return { when: whenQ, t0: t0Q };
  };

  /* ---------- offline render of the edited audio -> WAV blob ----------
     opts: { narration: true, dialogue: (= narration), music: false, from: 0, to: length, sampleRate: 48000, extra: fn(ctx, dest) }
     category levels come from project.audio.cats (narration / dialogue) and audio.music.volume */
  A.renderMix = function (p, buffers, opts) {
    opts = opts || {};
    var sr = opts.sampleRate || 48000, from = opts.from || 0, to = opts.to;
    var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!OAC) return Promise.reject(new Error('This browser cannot render audio offline.'));
    // exactly (to - from) seconds: never a sample more or less than the picture of the same range (1.0)
    var ctx = new OAC(2, Math.max(1, Math.round((to - from) * sr)), sr);
    var narr = ctx.createGain(), mus = ctx.createGain(), dia = ctx.createGain(), cats = p.audio.cats || {};
    mus.gain.value = p.audio.music ? p.audio.music.volume : 1;
    narr.gain.value = cats.narration && cats.narration.vol != null ? cats.narration.vol : 1;
    dia.gain.value = cats.dialogue && cats.dialogue.vol != null ? cats.dialogue.vol : 1;
    narr.connect(ctx.destination); mus.connect(ctx.destination); dia.connect(ctx.destination);
    A.schedule(ctx, { narration: narr, music: mus, dialogue: dia }, TBE.clips.plan(p, { narration: opts.narration !== false, dialogue: opts.dialogue != null ? opts.dialogue : opts.narration !== false, music: !!opts.music }), from, 0, buffers, null);
    if (opts.extra) opts.extra(ctx, ctx.destination, from);
    return ctx.startRendering().then(function (ab) {
      var chans = [];
      for (var c = 0; c < ab.numberOfChannels; c++) chans.push(ab.getChannelData(c));
      return { buffer: ab, wav: A.encodeWav(chans, sr) };
    });
  };

  /* ---------- playback engine + master clock (control panel only) ---------- */
  function Engine() {
    this.ctx = null; this.master = null; this.buses = null; this.buffers = {}; this.decoding = {};
    this.sources = []; this.playing = false; this.startCtx = 0; this.startT = 0; this.rate = 1; this.volume = 1;
    this.busVol = { narration: 1, music: 0.35, dialogue: 1 };
  }
  Engine.prototype.ensure = function () {
    if (!this.ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) throw new Error('Web Audio is not available in this browser.');
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.buses = { narration: this.ctx.createGain(), music: this.ctx.createGain(), dialogue: this.ctx.createGain() };
      var bv = this.busVol, bs = this.buses;
      Object.keys(bs).forEach(function (k) { bs[k].gain.value = bv[k]; bs[k].connect(this.master); }, this);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  };
  Engine.prototype.setVolume = function (v) { this.volume = v; if (this.master) this.master.gain.value = v; };
  Engine.prototype.setBus = function (name, v) { this.busVol[name] = v; if (this.buses) this.buses[name].gain.value = v; };
  /* decode a stored media file (cached per id) */
  Engine.prototype.decode = function (mediaId) {
    var self = this;
    if (this.buffers[mediaId]) return Promise.resolve(this.buffers[mediaId]);
    if (this.decoding[mediaId]) return this.decoding[mediaId];
    var ctx = this.ensure();
    this.decoding[mediaId] = TBE.Storage.getMedia(mediaId).then(function (rec) {
      if (!rec || !rec.blob) { var miss = new Error('Audio file is missing from storage'); miss.code = 'MISSING'; throw miss; }
      return rec.blob.arrayBuffer();
    }).then(function (buf) { return ctx.decodeAudioData(buf); }).then(function (ab) {
      self.buffers[mediaId] = ab; delete self.decoding[mediaId]; return ab;
    }, function (e) { delete self.decoding[mediaId]; throw e; });
    return this.decoding[mediaId];
  };
  /* one plain message for an audio file that cannot be used (1.0) - the same wording wherever it happens,
     so the log shows it once instead of several technical variants */
  A.explainDecode = function (name, e) {
    if (e && e.code === 'MISSING') return { level: 'warn', msg: 'The audio file "' + name + '" is not in this browser, so its clips stay silent and show no waveform. Import the project package (.zip) that contains it, or replace the file in the Media tab.' };
    return { level: 'error', msg: 'The audio file "' + name + '" could not be decoded (unsupported or damaged). Convert it to WAV or MP3 and use "Replace file" in the Media tab.', detail: e && e.message ? e.message : String(e) };
  };
  Engine.prototype.ctxNow = function () {
    var ctx = this.ctx;
    if (!ctx) return 0;
    if (ctx.getOutputTimestamp) {
      var ts = ctx.getOutputTimestamp();
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
    }
    return ctx.currentTime;
  };
  /* plan: TBE.clips.plan(project) */
  Engine.prototype.start = function (plan, t0) {
    this.stop();
    var ctx = this.ensure(), q = A.schedule(ctx, this.buses, plan, t0, ctx.currentTime + 0.05, this.buffers, this.sources);
    this.startCtx = q.when; this.startT = q.t0; this.playing = true;
  };
  /* re-schedule while playing (a clip was moved / trimmed) without a jump in the clock */
  Engine.prototype.restart = function (plan) {
    if (!this.playing) return;
    var t = this.now(), ctx = this.ctx, when = ctx.currentTime + 0.03;
    var tw = t + (when - this.ctxNow());
    this._silence();
    var q = A.schedule(ctx, this.buses, plan, tw, when, this.buffers, this.sources);
    this.startCtx = q.when; this.startT = q.t0;
  };
  Engine.prototype.now = function () {
    if (!this.playing) return this.startT;
    return this.startT + Math.max(0, this.ctxNow() - this.startCtx);
  };
  Engine.prototype._silence = function () {
    var ctx = this.ctx;
    this.sources.forEach(function (s) {
      if (s.gain && ctx) { try { s.gain.cancelScheduledValues(0); s.gain.setTargetAtTime(0, ctx.currentTime, 0.004); } catch (e) { /* ignore */ } }
      if (s.stop) { try { s.stop(ctx ? ctx.currentTime + 0.02 : 0); } catch (e) { /* already stopped */ } }
    });
    this.sources = [];
  };
  Engine.prototype.stop = function () { this._silence(); this.playing = false; };
  /* audible scrubbing: a short, faded snippet of the edited mix at timeline time t (only while paused) */
  Engine.prototype.scrub = function (plan, t, dur) {
    var ctx = this.ensure(), self = this;
    dur = dur || 0.085;
    (this.scrubSrc || []).forEach(function (s) { try { s.stop(); } catch (e) { /* ended */ } });
    this.scrubSrc = [];
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    var now = ctx.currentTime + 0.01;
    plan.forEach(function (it) {
      if (t < it.t0 || t >= it.t1) return;
      var buf = self.buffers[it.mediaId];
      if (!buf) return;
      var lvl = typeof it.env === 'function' ? it.env(t) : 1;
      if (!(lvl > 0.0001)) return;
      var off = it.src0 + (t - it.t0), g = ctx.createGain(), src = ctx.createBufferSource();
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(lvl, now + 0.006);
      g.gain.setValueAtTime(lvl, now + dur - 0.014); g.gain.linearRampToValueAtTime(0, now + dur);
      src.buffer = buf; src.connect(g); g.connect(self.buses[it.kind] || self.buses.narration);
      src.start(now, Math.max(0, Math.min(buf.duration - 0.01, off)), dur);
      self.scrubSrc.push(src);
    });
  };
  A.Engine = Engine;

  /* ---------- analysis cache (both windows) ---------- */
  var anCache = {};
  A.getAnalysis = function (mediaId) {
    if (!mediaId) return Promise.resolve(null);
    if (anCache[mediaId]) return Promise.resolve(anCache[mediaId]);
    return TBE.Storage.getAnalysis(mediaId).then(function (an) { if (an) anCache[mediaId] = an; return an || null; });
  };
  A.peekAnalysis = function (mediaId) { return anCache[mediaId] || null; };
  A.putAnalysis = function (mediaId, an) { anCache[mediaId] = an; return TBE.Storage.saveAnalysis(mediaId, an); };
})(window);
