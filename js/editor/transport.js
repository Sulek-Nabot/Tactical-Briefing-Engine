/* =============================================================================
   TRANSPORT  -  the ONE master clock of the briefing.
   With audio clips loaded, time comes from the audio hardware clock (what you
   hear). Without audio a silent clock runs for the project length.
   Director Mode stamps every button press with this clock, so recorded
   actions are tied to your narration, not to a separate stopwatch.

   Phase 2: the engine plays CLIPS (trimmed / split / moved pieces of your
   recordings). Gaps between clips are silence - the clock keeps running.
   Moving or trimming a clip while playing re-schedules the audio in place.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema;

  function Transport(app) {
    U.Emitter.call(this);
    this.app = app;
    this.engine = new TBE.audio.Engine();
    this.playing = false;
    this.pos = 0;              // position when paused
    this.src = 'silent';       // 'audio' | 'silent'
    this.t0 = 0; this.wall0 = 0;
    this.loop = { on: false, a: 0, b: 0 };
    this.muted = false;        // panel playback only (the clock keeps running)
    this.decoded = {};         // mediaId -> duration
    this.audioSig = '';
  }
  Transport.prototype = Object.create(U.Emitter.prototype);

  Transport.prototype.project = function () { return this.app.store.project; };
  Transport.prototype.length = function () { return S.timelineLength(this.project()); };

  /* decode every file used by a clip (needed before audio playback) */
  Transport.prototype.prepareAudio = function () {
    var self = this, jobs = [], p = this.project();
    TBE.clips.mediaIds(p).forEach(function (id) {
      if (self.engine.buffers[id]) return;
      jobs.push(self.engine.decode(id).then(function (buf) {
        self.decoded[id] = buf.duration;
        self.emit('decoded', id);
      }, function (e) { var x = TBE.audio.explainDecode((p.media[id] || {}).name || id, e); TBE.log(x.level, x.msg, x.detail); }));
    });
    return Promise.all(jobs);
  };
  Transport.prototype.hasAudio = function () {
    var e = this.engine, p = this.project();
    return p.audio.clips.some(function (c) { return !!e.buffers[c.mediaId]; });
  };
  Transport.prototype.plan = function () { return TBE.clips.plan(this.project()); };
  Transport.prototype.applyVolumes = function () {
    var a = this.project().audio, music = a.music || {};
    this.engine.setVolume(this.muted ? 0 : a.volume);
    this.engine.setBus('music', music.muteInPanel ? 0 : (music.volume == null ? 0.35 : music.volume));
    var cats = a.cats || {}, eng = this.engine;
    ['narration', 'dialogue'].forEach(function (k) { var c = cats[k] || {}; eng.setBus(k, c.muteHere ? 0 : (c.vol == null ? 1 : c.vol)); });
  };
  Transport.prototype.now = function () {
    if (!this.playing) return this.pos;
    if (this.src === 'audio') return this.engine.now();
    return this.t0 + (performance.now() - this.wall0) / 1000;
  };
  Transport.prototype.play = function (from) {
    var len = this.length();
    var t = from != null ? from : this.pos;
    if (t >= len - 0.02) t = this.loop.on ? this.loop.a : 0;
    t = U.clamp(t, 0, len);
    try { this.engine.ensure(); } catch (e) { TBE.log('warn', e.message); }
    this.applyVolumes();
    if (this.hasAudio()) {
      this.engine.start(this.plan(), t);
      this.src = 'audio';
    } else {
      this.src = 'silent'; this.t0 = t; this.wall0 = performance.now();
      if (this.project().audio.clips.length) this.prepareAudio();
    }
    this.audioSig = this.signature();
    this.playing = true; this.pos = t;
    this.emit('state');
  };
  Transport.prototype.pause = function () {
    if (!this.playing) return;
    this.pos = this.now();
    this.engine.stop();
    this.playing = false;
    this.emit('state');
  };
  Transport.prototype.toggle = function () { if (this.playing) this.pause(); else this.play(); };
  Transport.prototype.seek = function (t) {
    t = U.clamp(t, 0, this.length());
    if (this.playing) {
      this.engine.stop(); this.playing = false; this.pos = t;
      this.play(t);
    } else { this.pos = t; this.emit('state'); }
    this.emit('seek', t);
  };
  /* short audio snippet while scrubbing (throttled; silent while playing or when nothing plays there) */
  Transport.prototype.scrubAudio = function (t) {
    if (this.playing || !this.app.audioScrub) return;
    var now = performance.now();
    if (this.lastScrub && now - this.lastScrub < 45) return;
    this.lastScrub = now;
    this.applyVolumes();
    try { this.engine.scrub(this.plan(), t); } catch (e) { /* audio not ready yet */ }
  };
  Transport.prototype.setMuted = function (m) {
    this.muted = m;
    this.applyVolumes();
    this.emit('state');
  };
  /* everything that changes what is heard */
  Transport.prototype.signature = function () {
    var a = this.project().audio;
    var c = a.cats || {};
    return JSON.stringify([a.clips, a.tracks, a.crossfade, a.music && a.music.enabled, c.narration && c.narration.on, c.dialogue && c.dialogue.on]);
  };
  /* called after every project change: new files get decoded, and if the clips
     changed while playing, the audio is re-scheduled without a jump in time */
  Transport.prototype.audioChanged = function () {
    this.applyVolumes();
    var sig = this.signature();
    if (sig === this.audioSig) return;
    this.audioSig = sig;
    var self = this;
    this.prepareAudio().then(function () {
      if (!self.playing) return;
      // dragging a slider or a clip fires many changes: re-schedule at most every 60 ms
      clearTimeout(self.restartTimer);
      self.restartTimer = setTimeout(function () {
        if (!self.playing) return;
        if (self.src === 'audio') self.engine.restart(self.plan());
        else if (self.hasAudio()) { var t = self.now(); self.engine.stop(); self.playing = false; self.play(t); }
      }, 60);
    });
  };
  /* called every animation frame by the control panel */
  Transport.prototype.tick = function () {
    if (!this.playing) return;
    var t = this.now(), len = this.length();
    if (this.loop.on && this.loop.b > this.loop.a && t >= this.loop.b && !this.app.recording) { this.seek(this.loop.a); return; }   // recording never loops
    if (t >= len) { this.pause(); this.pos = len; this.emit('ended'); this.emit('state'); }
  };
  TBE.Transport = Transport;
})(window);
