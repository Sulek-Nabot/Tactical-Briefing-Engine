/* =============================================================================
   EVALUATOR  -  the heart of the engine:   state = evaluate(project, events, t)

   Nothing on screen animates "by itself". For any time t this works out
   which elements are visible (and how far their entry / exit animation is),
   where the camera is and who is speaking - from the project and the list of
   timeline events alone. Playback, scrubbing, Director replays, the OBS stage
   and (later) frame export all call this same function, so they cannot drift.

   Event actions understood here:
     show / hide   target = element or scene id     d = animation length (optional)
     camera        p.preset | p.pose | p.frame (+p.pad)  d = move length, e = easing
     speaker       p.speaker = speaker id   target = comms panel id (null = all panels)
     status        p.speaker = speaker id (null = every speaker), p.status = status id ('default' =
                   back to the speaker's own default), optional p.label / p.color = custom text / colour
     camera p.kf   KEYFRAME: the camera ARRIVES at this view at t. It travels from the end of the
                   previous camera move (or for d seconds when a transition length is set)
     shake         d = length, p.amount (px), p.freq (Hz)
     focus         target = element, p.fx = overrides of project.focus (dim, spotlight, blur, glow,
                   outline, vignette, camera). focus with no target / 'unfocus' = clear the focus
      video         target = image / video panel. p.cmd = 'play' | 'pause' | 'freeze' | 'seek' | 'stop',
                   p.src = source time in the file (seconds, optional), p.rate = speed (optional)
     xform         target = element. Moves / resizes it: p.to = { x, y, w, h, scale, rot } (any subset),
                   p.home = true returns it to its own position. d = length, e = easing
     fx            target = element / group / scene / null (whole picture). p.kind (see schema FX_KINDS),
                   p.amount 0..1, p.color, p.shape 'hold' | 'peak' | 'decay' | 'pulse', p.fade; d = length
  Video and xform events act on the element's CURRENT APPEARANCE: every time it is shown it starts
  again from its own settings (autoplay / in-point, its own box), then the events from that show on
  are applied in time order. So any time can be reproduced exactly by seeking.
  Groups: a group element's own level multiplies the level of every member (el.groupId).
  Scenes: scene.hold hides a scene automatically, scene.transition adds a whole-picture effect
  centred on the moment it appears (overridable per show event with ev.p.trans).
  Events with off: true are kept on the timeline but ignored (non-destructive mute).

   Speaker display priority (project.audio.speakerMode):
     'manual'  only speaker events decide (phase 1 behaviour)
     'clips'   while a narration clip assigned to a speaker plays, that speaker is
               shown. Between clips, the most recent change holds - a manual speaker
               event or the start of the last clip, whichever came later.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, C = TBE.camera;

  function Evaluator() { this.key = null; this.prep = null; }

  /* sort by time; equal times keep their order of creation */
  Evaluator.sortEvents = function (events) {
    return events.map(function (ev, i) { return { ev: ev, i: i }; })
      .sort(function (a, b) { return (a.ev.t - b.ev.t) || (a.i - b.i); })
      .map(function (x) { return x.ev; });
  };

  function levelOf(seg, base, t) {
    if (!seg) return base;
    var p = seg.dur > 0 ? U.clamp01((t - seg.t) / seg.dur) : 1;
    return seg.kind === 'in' ? seg.from + (1 - seg.from) * p : seg.from * (1 - p);
  }
  function lastBefore(list, t) {          // binary search: last item with .t <= t
    var lo = 0, hi = list.length - 1, ans = -1;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (list[mid].t <= t + 1e-9) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  }

  /* world-space rectangle of an element (for "frame this element" camera moves) */
  Evaluator.worldRect = function (project, el, idx) {
    idx = idx || S.index(project);
    var parent = idx[el.parentId];
    var r;
    if (el.type === 'marker') { var R = (el.radius || 40) * 1.6; r = { x: el.x - R, y: el.y - R, w: R * 2, h: R * 2 }; }
    else if (el.type === 'arrow') {
      var xs = el.points.map(function (p) { return p[0]; }), ys = el.points.map(function (p) { return p[1]; });
      var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
      r = { x: x0, y: y0, w: Math.max.apply(null, xs) - x0, h: Math.max.apply(null, ys) - y0 };
    } else r = { x: el.x + el.w * (1 - (el.scale || 1)) / 2, y: el.y + el.h * (1 - (el.scale || 1)) / 2, w: el.w * (el.scale || 1), h: el.h * (el.scale || 1), z: el.space === 'world' ? (el.z || 0) : 0 };
    if (parent && parent.type === 'map') {
      var m = C.boxMatrix(parent.x, parent.y, 0, parent.w, parent.h, parent.rot || 0, parent.scale || 1, parent.scale || 1);
      var pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(function (q) { return m.transformPoint(new DOMPoint(q[0], q[1], 0, 1)); });
      var px = pts.map(function (q) { return q.x; }), py = pts.map(function (q) { return q.y; });
      var ax = Math.min.apply(null, px), ay = Math.min.apply(null, py);
      r = { x: ax, y: ay, w: Math.max.apply(null, px) - ax, h: Math.max.apply(null, py) - ay, z: parent.z || 0 };
    }
    return r;
  };

  Evaluator.prototype.prepare = function (project, events, rev) {
    var key = rev != null ? rev : null;
    if (this.prep && key !== null && this.key === key && this.prep.project === project && this.prep.events === events) return this.prep;
    this.key = key;
    var idx = S.index(project);
    var sorted = Evaluator.sortEvents((events || []).filter(function (ev) { return !ev.off; }));
    var prep = { project: project, events: events, idx: idx, sorted: sorted, vis: {}, base: {}, cam: [], spk: {}, spkAll: [], startPose: null, merged: {}, status: {}, statusAll: [], shake: [], focus: [],
      video: {}, xf: {}, fx: [], members: {}, fxTargets: {}, cuts: [] };
    project.elements.forEach(function (el) { if (el.groupId && idx[el.groupId]) (prep.members[el.groupId] = prep.members[el.groupId] || []).push(el.id); });

    /* --- visibility tracks --- */
    project.elements.forEach(function (el) { prep.base[el.id] = el.startVisible ? 1 : 0; prep.vis[el.id] = []; });
    var visEvents = sorted.filter(function (ev) { return (ev.a === 'show' || ev.a === 'hide') && idx[ev.target]; });
    // pass 1: scenes (a scene with a hold time hides itself again after that many seconds)
    var sq = visEvents.filter(function (ev) { return idx[ev.target].type === 'scene'; });
    for (var qi = 0; qi < sq.length; qi++) {
      var qev = sq[qi], seg = addVis(qev), qsc = idx[qev.target];
      if (seg && seg.kind === 'in' && qsc.hold > 0) {
        var hev = { t: qev.t + qsc.hold, a: 'hide', target: qsc.id, synthetic: true, hold: true }, k = qi + 1;
        while (k < sq.length && sq[k].t <= hev.t) k++;
        sq.splice(k, 0, hev);
      }
    }
    // scene transitions: 'cut' makes the change instant, the others become whole-picture effects
    S.scenes(project).forEach(function (sc) {
      prep.vis[sc.id].forEach(function (seg) {
        if (seg.kind !== 'in' || !sc.enabled) return;
        var tr = U.fill(U.clone((seg.ev && seg.ev.p && seg.ev.p.trans) || {}), sc.transition || {});
        if (!tr.type || tr.type === 'none' || tr.off) return;
        var t0 = seg.t + (+tr.offset || 0), dur = Math.max(0, +tr.dur || 0), amt = tr.amount == null ? 0.8 : +tr.amount;
        if (tr.type === 'cut') { seg.dur = 0; prep.cuts.push({ t: seg.t, scene: sc.id }); return; }
        if (dur <= 0) return;
        var kind = tr.type, shape = 'peak', start = t0 - dur / 2;
        if (kind === 'zoom') { shape = 'decay'; start = t0; }
        prep.fx.push({ t: start, dur: dur, kind: kind, target: null, amount: amt, color: tr.color || S.FX_DEFAULT_COLOR[kind] || '#000000', shape: shape, ease: tr.ease || 'inOutCubic',
          seed: U.strSeed(sc.id + seg.t) & 0xffff, trans: sc.id, ev: seg.ev });
      });
    });
    // an instant cut also ends the other scenes at that moment without their exit animation
    prep.cuts.forEach(function (c) {
      S.scenes(project).forEach(function (o) { if (o.id !== c.scene) prep.vis[o.id].forEach(function (seg) { if (seg.kind === 'out' && Math.abs(seg.t - c.t) < 0.034) seg.dur = 0; }); });
    });
    // scenes in "cascade" mode reveal their elements one after another with each element's own animation
    var synth = [];
    S.scenes(project).forEach(function (sc) {
      if (sc.reveal !== 'cascade' || !sc.enabled) return;
      var kids = project.elements.filter(function (k) { return k.parentId === sc.id && k.startVisible && k.enabled && k.type !== 'group'; });
      var stagger = Math.max(0, sc.stagger || 0);
      kids.forEach(function (k) { prep.base[k.id] = 0; });
      if (sc.startVisible) kids.forEach(function (k, i) { synth.push({ t: Math.max(0, sc.introDelay || 0) + i * stagger, a: 'show', target: k.id, synthetic: true }); });
      var segs = prep.vis[sc.id];
      segs.forEach(function (seg, si) {
        var cut = seg.kind === 'in' && seg.dur === 0 && prep.cuts.some(function (c) { return c.scene === sc.id && c.t === seg.t; });
        if (cut) kids.forEach(function (k) { synth.push({ t: seg.t, a: 'show', target: k.id, d: 0, synthetic: true }); });
        else if (seg.kind === 'in') kids.forEach(function (k, i) { synth.push({ t: seg.t + i * stagger, a: 'show', target: k.id, synthetic: true }); });
        else {
          var next = segs[si + 1], tt = seg.t + seg.dur;
          if (next) tt = Math.min(tt, next.t - 0.0005);
          kids.forEach(function (k) { synth.push({ t: tt, a: 'hide', target: k.id, d: 0, synthetic: true }); });
        }
      });
    });
    // pass 2: everything else (real events + the synthetic cascade ones, in time order)
    Evaluator.sortEvents(visEvents.filter(function (ev) { return idx[ev.target].type !== 'scene'; }).concat(synth)).forEach(addVis);

    function addVis(ev) {
      var el = idx[ev.target];
      var track = prep.vis[el.id];
      var last = track[track.length - 1];
      var visibleNow = last ? last.kind === 'in' : prep.base[el.id] > 0;
      var lvl = levelOf(last, prep.base[el.id], ev.t);
      if (ev.a === 'show') {
        if (visibleNow) return null;                 // already shown: nothing to do
        var ai = (el.anim && el.anim.in) || { type: 'fade', dur: 0.4 };
        track.push({ t: ev.t, kind: 'in', from: lvl, dur: ev.d != null ? ev.d : ai.dur, type: (ev.p && ev.p.anim) || ai.type, ev: ev });
      } else {
        if (!visibleNow) return null;
        var ao = (el.anim && el.anim.out) || { type: 'fade', dur: 0.3 };
        track.push({ t: ev.t, kind: 'out', from: lvl, dur: ev.d != null ? ev.d : ao.dur, type: (ev.p && ev.p.anim) || ao.type, ev: ev });
      }
      return track[track.length - 1];
    }

    /* --- camera track --- */
    var presets = {};
    project.camera.presets.forEach(function (c) { presets[c.id] = c; });
    var start = presets[project.camera.start] || project.camera.presets[0];
    prep.startPose = start ? Evaluator.presetPose(project, start, idx) : C.normalize(C.DEFAULT);
    var self = this, lastEnd = 0, lastStart = 0, backPose = null;
    var screenOnly = function (el) { var par = idx[el.parentId]; return el.type === 'link' || (el.space === 'screen' && !(par && par.type === 'map')); };
    sorted.forEach(function (ev) {
      var p = ev.p || {};
      if (ev.a === 'focus' || ev.a === 'unfocus') {           // focus moves the camera too, when that is switched on
        var fx = Evaluator.focusFx(project, p.fx), tgt = ev.a === 'focus' ? idx[ev.target] : null;
        if (!fx.camera.on) return;
        var cur = self._camAt(prep, ev.t);
        if (tgt && !screenOnly(tgt)) {
          if (!backPose) backPose = cur;
          prep.cam.push({ t: ev.t, from: cur, to: C.frame(Evaluator.worldRect(project, tgt, idx), cur, fx.camera.pad), dur: fx.camera.dur, ease: fx.camera.ease || 'inOutCubic', ev: ev });
          lastEnd = ev.t + fx.camera.dur; lastStart = ev.t;
        } else if (!tgt && backPose) {
          prep.cam.push({ t: ev.t, from: cur, to: backPose, dur: fx.camera.dur, ease: fx.camera.ease || 'inOutCubic', ev: ev });
          lastEnd = ev.t + fx.camera.dur; lastStart = ev.t; backPose = null;
        }
        return;
      }
      if (ev.a !== 'camera') return;
      var kf = !!p.kf, t0 = ev.t, dur;
      if (kf) {                                                // keyframe: arrive at ev.t
        var lead = ev.d != null ? ev.d : Infinity;
        if (lastEnd <= ev.t) t0 = Math.max(lastEnd, ev.t - lead);
        else t0 = Math.max(lastStart, ev.t - lead);           // an earlier move is still running: take over from its current view
        if (!isFinite(t0)) t0 = 0;
        t0 = Math.min(t0, ev.t);
        dur = ev.t - t0;
      }
      var from = self._camAt(prep, t0);
      var to = null;
      if (p.pose) to = C.normalize(p.pose);
      else if (p.frame && idx[p.frame]) {
        var base = p.preset && presets[p.preset] ? presets[p.preset].pose : from;
        to = C.frame(Evaluator.worldRect(project, idx[p.frame], idx), base, p.pad || 1.5);
      } else if (p.preset && presets[p.preset]) to = Evaluator.presetPose(project, presets[p.preset], idx);
      if (!to) return;
      var pr = p.preset && presets[p.preset];
      if (!kf) dur = ev.d != null ? ev.d : (pr ? pr.dur : 1.2);
      prep.cam.push({ t: t0, from: from, to: to, dur: dur, ease: ev.e || (pr ? pr.ease : 'inOutCubic'), ev: ev, kf: kf });
      lastEnd = t0 + dur; lastStart = t0;
      backPose = null;
    });
    /* --- video, move / resize and effect events --- */
    sorted.forEach(function (ev) {
      if (ev.a === 'video' && idx[ev.target]) (prep.video[ev.target] = prep.video[ev.target] || []).push(ev);
      else if (ev.a === 'xform' && idx[ev.target]) (prep.xf[ev.target] = prep.xf[ev.target] || []).push(ev);
      else if (ev.a === 'fx') {
        var q = ev.p || {}, kind = q.kind || 'glitch', amt = q.amount == null ? 0.8 : +q.amount, d = ev.d != null ? ev.d : 1;
        if (ev.target && !idx[ev.target]) return;
        if (kind === 'shake' && !ev.target) { prep.shake.push({ t: ev.t, dur: d, amount: 24 * amt, freq: q.freq || 9, seed: U.strSeed(ev.id || String(ev.t)) & 0xffff }); return; }
        prep.fx.push({ t: ev.t, dur: d, kind: kind, target: ev.target || null, amount: amt, color: q.color || S.FX_DEFAULT_COLOR[kind] || '#ffffff', shape: q.shape || 'hold', fade: q.fade, ease: q.ease || 'inOutCubic',
          seed: U.strSeed(ev.id || String(ev.t)) & 0xffff, ev: ev });
      }
    });
    prep.fx.sort(function (a, b) { return a.t - b.t; });
    /* which elements an effect on a target reaches: element = itself, group = its members, scene = its direct elements */
    prep.fxIds = function (id) {
      if (prep.fxTargets[id]) return prep.fxTargets[id];
      var el = idx[id], out = [];
      if (!el) out = [];
      else if (el.type === 'group') out = (prep.members[id] || []).slice();
      else if (el.type === 'scene') out = project.elements.filter(function (k) { return k.parentId === id && k.type !== 'group'; }).map(function (k) { return k.id; });
      else out = [id];
      prep.fxTargets[id] = out;
      return out;
    };
    /* --- camera shake --- */
    sorted.forEach(function (ev) {
      if (ev.a !== 'shake') return;
      var p = ev.p || {};
      prep.shake.push({ t: ev.t, dur: ev.d != null ? ev.d : 0.8, amount: p.amount != null ? p.amount : 14, freq: p.freq || 9, seed: U.strSeed(ev.id || String(ev.t)) & 0xffff });
    });
    /* --- focus --- */
    sorted.forEach(function (ev) {
      if (ev.a !== 'focus' && ev.a !== 'unfocus') return;
      var tgt = ev.a === 'focus' && ev.target && idx[ev.target] ? ev.target : null;
      var fx = Evaluator.focusFx(project, (ev.p || {}).fx);
      prep.focus.push({ t: ev.t, target: tgt, fx: fx, dur: ev.d != null ? ev.d : fx.dur, ev: ev });
    });

    /* --- active speaker per comms panel --- */
    sorted.forEach(function (ev) {
      if (ev.a !== 'speaker' || !ev.p || !ev.p.speaker) return;
      var seg = { t: ev.t, speaker: ev.p.speaker, ev: ev };
      if (ev.target) (prep.spk[ev.target] = prep.spk[ev.target] || []).push(seg);
      else prep.spkAll.push(seg);
    });
    prep.clipSpk = project.audio && project.audio.speakerMode === 'clips' && TBE.clips ? TBE.clips.speakerIntervals(project) : null;
    /* --- speaker status badges --- */
    sorted.forEach(function (ev) {
      if (ev.a !== 'status' || !ev.p || !ev.p.status) return;
      var seg = { t: ev.t, status: ev.p.status, ev: ev };
      if (ev.p.speaker) (prep.status[ev.p.speaker] = prep.status[ev.p.speaker] || []).push(seg);
      else prep.statusAll.push(seg);
    });
    this.prep = prep;
    return prep;
  };

  /* the view of a camera preset: its fixed pose, or - when it aims at an element (preset.frame) -
     that element framed with the preset's angle, lens and padding, so it follows the element when it moves */
  Evaluator.presetPose = function (project, pr, idx) {
    if (!pr) return C.normalize(C.DEFAULT);
    idx = idx || S.index(project);
    var tgt = pr.frame ? idx[pr.frame] : null;
    if (tgt && tgt.type !== 'scene') return C.frame(Evaluator.worldRect(project, tgt, idx), C.normalize(pr.pose), pr.pad || 1.5);
    return C.normalize(pr.pose);
  };
  /* settings of one focus: project defaults, overridden by the event's own fx */
  Evaluator.focusFx = function (project, over) {
    var base = U.clone(project.focus || S.defaultFocus());
    if (over && typeof over === 'object') Object.keys(over).forEach(function (k) {
      if (over[k] && typeof over[k] === 'object' && base[k] && typeof base[k] === 'object') Object.assign(base[k], over[k]);
      else if (over[k] !== undefined) base[k] = over[k];
    });
    return U.fill(base, S.defaultFocus());
  };
  /* deterministic shake added on top of the camera (never changes the camera track itself) */
  Evaluator.prototype._shake = function (prep, t, pose) {
    var dx = 0, dy = 0, dr = 0;
    prep.shake.forEach(function (s) {
      var u = t - s.t;
      if (u < 0 || u > s.dur) return;
      var env = Math.min(1, u / 0.06) * Math.pow(1 - u / s.dur, 1.6), w = 2 * Math.PI * s.freq, ph = s.seed * 0.001;
      dx += s.amount * env * (Math.sin(w * u + ph) * 0.6 + Math.sin(w * 1.73 * u + ph * 3) * 0.4);
      dy += s.amount * env * (Math.sin(w * 1.21 * u + ph * 2) * 0.6 + Math.sin(w * 2.31 * u + ph * 5) * 0.4);
      dr += s.amount * 0.03 * env * Math.sin(w * 0.87 * u + ph * 7);
    });
    if (!dx && !dy && !dr) return pose;
    var o = Object.assign({}, pose);
    o.x += dx / Math.max(0.1, pose.zoom); o.y += dy / Math.max(0.1, pose.zoom); o.rz += dr;
    return o;
  };
  /* focus at t: { target, fx, level 0..1, from (previous target while sliding over), morph 0..1 } */
  Evaluator.prototype.focusAt = function (prep, t) {
    var i = lastBefore(prep.focus, t);
    if (i < 0) return null;
    var cur = prep.focus[i], prev = i > 0 ? prep.focus[i - 1] : null, p = cur.dur > 0 ? U.clamp01((t - cur.t) / cur.dur) : 1;
    var prevOn = prev && prev.target && (cur.t - prev.t) > 0;
    if (cur.target) {
      if (prevOn && prev.target !== cur.target) return { target: cur.target, fx: cur.fx, level: 1, from: prev.target, morph: U.ease('inOutCubic', p), since: t - cur.t };
      if (prevOn && prev.target === cur.target) return { target: cur.target, fx: cur.fx, level: 1, morph: 1, since: t - cur.t };
      return { target: cur.target, fx: cur.fx, level: p, morph: 1, since: t - cur.t };
    }
    if (prevOn && p < 1) return { target: prev.target, fx: prev.fx, level: 1 - p, morph: 1, since: t - prev.t };
    return null;
  };

  Evaluator.prototype._camAt = function (prep, t) {
    var i = lastBefore(prep.cam, t);
    if (i < 0) return prep.startPose;
    var s = prep.cam[i];
    var p = s.dur > 0 ? U.ease(s.ease, (t - s.t) / s.dur) : 1;
    return C.lerp(s.from, s.to, p);
  };

  /* level of one element alone (no parents) */
  Evaluator.prototype.nodeState = function (prep, id, t) {
    var track = prep.vis[id] || [];
    var i = lastBefore(track, t);
    var seg = i >= 0 ? track[i] : null;
    var base = prep.base[id] || 0;
    var level = levelOf(seg, base, t);
    var phase;
    if (!seg) phase = base ? 'on' : 'off';
    else if (seg.kind === 'in') phase = level >= 1 ? 'on' : 'in';
    else phase = level <= 0 ? 'off' : 'out';
    var shownAt = 0;                                  // time the element last became visible
    for (var k = i; k >= 0; k--) if (track[k].kind === 'in') { shownAt = track[k].t; break; }
    if (k < 0 && !base) shownAt = seg ? seg.t : 0;
    return {
      level: level, phase: phase, type: seg ? seg.type : null,
      p: seg && seg.dur > 0 ? U.clamp01((t - seg.t) / seg.dur) : 1,
      since: seg ? t - seg.t : t, shownAt: shownAt, segT: seg ? seg.t : null
    };
  };

  /* manual events + clip intervals -> one list of {t, speaker} changes (speakerMode 'clips') */
  Evaluator.prototype._mergedSpeakers = function (prep, commsId) {
    if (prep.merged[commsId]) return prep.merged[commsId];
    var manual = (prep.spk[commsId] || []).concat(prep.spkAll).sort(function (x, y) { return x.t - y.t; });
    var iv = prep.clipSpk, bounds = [];
    manual.forEach(function (m) { bounds.push(m.t); });
    iv.forEach(function (c) { bounds.push(c.t0, c.t1); });
    bounds.sort(function (x, y) { return x - y; });
    var out = [];
    for (var i = 0; i < bounds.length; i++) {
      var b0 = bounds[i], b1 = i + 1 < bounds.length ? bounds[i + 1] : b0 + 1;
      if (b1 - b0 < 1e-9) continue;
      var m = (b0 + b1) / 2, who = null, playing = null, lastT = -Infinity;
      iv.forEach(function (c) { if (c.t0 <= m && m < c.t1 && (!playing || c.t0 >= playing.t0)) playing = c; });
      if (playing) who = playing.speaker;
      else {
        manual.forEach(function (e) { if (e.t <= m && e.t >= lastT) { lastT = e.t; who = e.speaker; } });
        iv.forEach(function (c) { if (c.t0 <= m && c.t0 > lastT) { lastT = c.t0; who = c.speaker; } });
      }
      if (who && (!out.length || out[out.length - 1].speaker !== who)) out.push({ t: b0, speaker: who });
    }
    prep.merged[commsId] = out;
    return out;
  };
  Evaluator.prototype.speakerAt = function (prep, commsId, t) {
    if (prep.clipSpk) {
      var list = this._mergedSpeakers(prep, commsId), k = lastBefore(list, t);
      if (k < 0) return { speaker: null, since: Infinity, prev: null };
      return { speaker: list[k].speaker, since: t - list[k].t, prev: k > 0 ? list[k - 1].speaker : null };
    }
    var a = prep.spk[commsId] || [], b = prep.spkAll;
    var ia = lastBefore(a, t), ib = lastBefore(b, t);
    var sa = ia >= 0 ? a[ia] : null, sb = ib >= 0 ? b[ib] : null;
    var cur = !sa ? sb : !sb ? sa : (sa.t >= sb.t ? sa : sb);
    if (!cur) return { speaker: null, since: Infinity, prev: null };
    // previous speaker (for the change animation)
    var prev = null, best = -Infinity;
    [a, b].forEach(function (list) { list.forEach(function (s) { if (s !== cur && s.t <= cur.t && s.t >= best) { best = s.t; prev = s.speaker; } }); });
    return { speaker: cur.speaker, since: t - cur.t, prev: prev };
  };

  /* status badge of a speaker at t: the latest status event, else the speaker's default (may be 'auto') */
  Evaluator.prototype.statusAt = function (prep, speakerId, t) {
    var a = prep.status[speakerId] || [], b = prep.statusAll;
    var ia = lastBefore(a, t), ib = lastBefore(b, t);
    var sa = ia >= 0 ? a[ia] : null, sb = ib >= 0 ? b[ib] : null;
    var cur = !sa ? sb : !sb ? sa : (sa.t >= sb.t ? sa : sb);
    var sp = null;
    prep.project.speakers.forEach(function (s) { if (s.id === speakerId) sp = s; });
    var def = sp ? sp.state || 'auto' : 'auto';
    if (cur) {
      var ep = cur.ev.p || {}, back = cur.status === 'default';
      return { status: back ? def : cur.status, since: t - cur.t, fromEvent: true, label: back ? null : ep.label || null, color: back ? null : ep.color || null };
    }
    return { status: def, since: Infinity, fromEvent: false };
  };

  /* full state at time t */
  Evaluator.prototype.state = function (project, events, t, rev) {
    var prep = this.prepare(project, events, rev);
    var nodes = {};
    var self = this;
    project.elements.forEach(function (el) {
      if (!el.enabled) { nodes[el.id] = { level: 0, phase: 'off', eff: 0, disabled: true }; return; }
      nodes[el.id] = self.nodeState(prep, el.id, t);
    });
    // effective level = own level x every ancestor's level (a hidden scene hides its children)
    project.elements.forEach(function (el) {
      var n = nodes[el.id], eff = n.level, cur = prep.idx[el.parentId], guard = 0, blocked = n.disabled;
      while (cur && guard++ < 20) {
        var pn = nodes[cur.id];
        if (!pn || pn.disabled) { blocked = true; break; }
        eff *= pn.level;
        cur = prep.idx[cur.parentId];
      }
      if (el.groupId && prep.idx[el.groupId]) {                     // member of a group: the group's own level counts too
        var gn = nodes[el.groupId];
        if (!gn || gn.disabled) blocked = true; else { eff *= gn.level; n.groupLevel = gn.level; }
      }
      n.eff = blocked ? 0 : eff;
      n.parentEff = el.parentId && nodes[el.parentId] ? (n.level > 0 ? n.eff / n.level : 0) : 1;
      if (n.disabled) return;
      if (el.type === 'media') n.video = Evaluator.videoClock(el, prep.video[el.id], n.shownAt, t);
      if (prep.xf[el.id]) { var xb = Evaluator.xformAt(el, prep.xf[el.id], n.shownAt, t); if (xb) { n.box = xb.box; n.xfEv = xb.ev; n.xfDone = xb.done; } }
    });
    var speakers = {};
    project.elements.forEach(function (el) { if (el.type === 'comms') speakers[el.id] = self.speakerAt(prep, el.id, t); });
    var statuses = {};
    project.speakers.forEach(function (sp) { statuses[sp.id] = self.statusAt(prep, sp.id, t); });
    var fx = this.fxAt(prep, t);
    return { t: t, nodes: nodes, camera: Evaluator.fxCamera(fx.comp, this._shake(prep, t, this._camAt(prep, t))), speakers: speakers, statuses: statuses, focus: this.focusAt(prep, t), fx: fx, prep: prep };
  };

  /* ---------- video clock ----------
     Where the footage of an image / video panel is at time t: { x (seconds after the in-point, not yet
     wrapped by loop / out-point - the renderer knows the file length), playing, rate, frozen }.
     Entry state at each appearance: playing from in-point + offset when autoplay is on, else paused there. */
  Evaluator.videoClock = function (el, list, shownAt, t) {
    var v = el.video || {}, rate = +v.rate || 1, inP = Math.max(0, +v.inPoint || 0);
    var ref = shownAt || 0, x = (+v.offset || 0) * rate, playing = v.autoplay !== false, frozen = false, last = null;
    if (list) for (var i = 0; i < list.length; i++) {
      var ev = list[i];
      if (ev.t < ref - 1e-6) continue;
      if (ev.t > t + 1e-9) break;
      var q = ev.p || {};
      x += playing ? (ev.t - ref) * rate : 0; ref = ev.t;
      if (q.rate > 0) rate = +q.rate;
      var hasSrc = q.src != null && q.src !== '' && isFinite(+q.src);
      if (q.cmd === 'play') { playing = true; frozen = false; if (hasSrc) x = +q.src - inP; }
      else if (q.cmd === 'pause' || q.cmd === 'freeze') { playing = false; frozen = q.cmd === 'freeze'; if (hasSrc) x = +q.src - inP; }
      else if (q.cmd === 'seek') { if (hasSrc) x = +q.src - inP; }
      else if (q.cmd === 'stop') { playing = false; frozen = false; x = 0; }
      last = ev;
    }
    x += playing ? (t - ref) * rate : 0;
    return { x: Math.max(0, x), playing: playing, rate: rate, frozen: frozen, since: last ? t - last.t : t - (shownAt || 0), ev: last };
  };
  /* x -> time in the file (loop / hold inside in..out). dur = file length (0 = unknown) */
  Evaluator.videoWrap = function (el, x, dur) {
    var v = el.video || {}, inP = Math.max(0, +v.inPoint || 0);
    var outP = v.outPoint > inP ? (dur ? Math.min(v.outPoint, dur) : v.outPoint) : (dur || inP + 1);
    var len = Math.max(0.04, outP - inP), end = false;
    if (v.loop) x = x % len; else if (x >= len - 0.04) { x = len - 0.04; end = true; }
    return { time: inP + x, end: end };
  };

  /* ---------- move / resize (expand, return) ---------- */
  var XF_KEYS = ['x', 'y', 'w', 'h', 'scale', 'rot'];
  Evaluator.baseBox = function (el) { return { x: +el.x || 0, y: +el.y || 0, w: +el.w || 0, h: +el.h || 0, scale: el.scale == null ? 1 : +el.scale, rot: +el.rot || 0 }; };
  /* the box "Expand" moves an element to (see el.expand) */
  Evaluator.expandBox = function (el) {
    var b = Evaluator.baseBox(el), x = el.expand || {}, f = Math.max(0.05, +x.factor || 1.8), o = Object.assign({}, b);
    if (x.mode === 'box' && x.box) { XF_KEYS.forEach(function (k) { if (x.box[k] != null && isFinite(+x.box[k])) o[k] = +x.box[k]; }); return o; }
    var byScale = el.type === 'map' || el.type === 'marker' || !(b.w > 0 && b.h > 0);
    var toCentre = x.mode === 'center' && el.space === 'screen' && !byScale;
    if (byScale) { o.scale = b.scale * f; return o; }
    var w = b.w * f, h = b.h * f, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (toCentre) { var k = Math.min(1, 1840 / (w * b.scale), 1000 / (h * b.scale)); w *= k; h *= k; cx = 960; cy = 540; o.rot = 0; }
    o.x = cx - w / 2; o.y = cy - h / 2; o.w = w; o.h = h;
    return o;
  };
  Evaluator.xformAt = function (el, list, shownAt, t) {
    var home = Evaluator.baseBox(el), cur = home, any = false, active = null, done = true;
    for (var i = 0; i < list.length; i++) {
      var ev = list[i];
      if (ev.t < (shownAt || 0) - 1e-6) continue;
      if (ev.t > t + 1e-9) break;
      var q = ev.p || {}, to = Object.assign({}, cur);
      if (q.home) to = home; else if (q.expand) to = Evaluator.expandBox(el); else if (q.to) XF_KEYS.forEach(function (k) { if (q.to[k] != null && q.to[k] !== '' && isFinite(+q.to[k])) to[k] = +q.to[k]; });
      var d = ev.d != null ? +ev.d : 0.6, nxt = list[i + 1];
      var tEnd = Math.min(t, nxt && nxt.t <= t && nxt.t >= ev.t ? nxt.t : t);   // a later move takes over from wherever this one got to
      var k = d > 0 ? U.ease(ev.e || 'inOutCubic', U.clamp01((tEnd - ev.t) / d)) : 1;
      var from = cur;
      cur = {};
      XF_KEYS.forEach(function (key) { cur[key] = from[key] + (to[key] - from[key]) * k; });
      any = true; active = ev; done = k >= 1;
    }
    if (!any) return null;
    var same = XF_KEYS.every(function (key) { return Math.abs(cur[key] - home[key]) < 1e-6; });
    return same && done ? null : { box: cur, ev: active, done: done };
  };

  /* ---------- effects ----------
     envelope of one effect at u seconds after its start */
  Evaluator.fxEnv = function (f, u) {
    if (u < 0 || u > f.dur || f.dur <= 0) return 0;
    var x = u / f.dur;
    if (f.shape === 'peak') return U.ease(f.ease || 'inOutCubic', 1 - Math.abs(2 * x - 1));
    if (f.shape === 'decay') return 1 - U.ease(f.ease || 'outCubic', x);
    if (f.shape === 'pulse') return 0.5 - 0.5 * Math.cos(x * Math.PI * 2 * Math.max(1, Math.round(f.dur * 2)));
    var fd = f.fade != null ? Math.max(0, +f.fade) : Math.min(0.25, f.dur * 0.2);
    fd = Math.min(fd, f.dur / 2);
    if (fd <= 0) return 1;
    return U.ease('inOutSine', Math.min(1, u / fd, (f.dur - u) / fd));
  };
  /* active effects at t: { comp: {kind: {a, color, u, seed}}, els: {id: {kind: ...}} }  (a = amount x envelope)
     always-on settings (element / group / scene fx and project.effects.fx) are included */
  Evaluator.prototype.fxAt = function (prep, t) {
    var comp = {}, els = {}, project = prep.project;
    function put(map, kind, a, color, u, seed, x) {
      if (!(a > 0.001)) return;
      var cur = map[kind];
      if (!cur || a > cur.a) map[kind] = { a: a, color: color, u: u, seed: seed, x: x };
    }
    function onEls(id, kind, a, color, u, seed, x) {
      prep.fxIds(id).forEach(function (eid) { put(els[eid] = els[eid] || {}, kind, a, color, u, seed, x); });
    }
    var always = project.effects && project.effects.fx;
    if (always && project.effects.enabled !== false) Object.keys(always).forEach(function (k) { var c = always[k]; if (c && c.on) put(comp, k, c.amount == null ? 0.6 : +c.amount, c.color || S.FX_DEFAULT_COLOR[k], t, 7); });
    project.elements.forEach(function (el) {
      if (!el.fx || !el.enabled) return;
      Object.keys(el.fx).forEach(function (k) { var c = el.fx[k]; if (c && c.on) onEls(el.id, k, c.amount == null ? 0.6 : +c.amount, c.color || S.FX_DEFAULT_COLOR[k], t, U.strSeed(el.id) & 0xffff); });
    });
    for (var i = 0; i < prep.fx.length; i++) {
      var f = prep.fx[i];
      if (f.t > t) break;
      var u = t - f.t, e = Evaluator.fxEnv(f, u);
      if (e <= 0) continue;
      var px = f.dur > 0 ? u / f.dur : 0;
      if (f.target) onEls(f.target, f.kind, f.amount * e, f.color, u, f.seed, px); else put(comp, f.kind, f.amount * e, f.color, u, f.seed, px);
    }
    return { comp: comp, els: els };
  };
  /* whole-picture camera effects (zoom punch, whip move) on top of the camera */
  Evaluator.fxCamera = function (comp, pose) {
    if (!comp || (!comp.zoom && !comp.whip)) return pose;
    var o = Object.assign({}, pose);
    if (comp.zoom) o.zoom *= 1 + 0.35 * comp.zoom.a;
    if (comp.whip) o.x += 900 * comp.whip.a * (comp.whip.seed & 1 ? 1 : -1) / Math.max(0.1, pose.zoom);
    return o;
  };

  /* is the element (and everything above it) visible at t?  used to turn
     "toggle" presses into explicit show / hide events while recording */
  Evaluator.prototype.isShown = function (project, events, id, t) {
    var prep = this.prepare(project, events, null);
    var track = prep.vis[id] || [];
    var i = lastBefore(track, t);
    if (i < 0) return !!prep.base[id];
    return track[i].kind === 'in';
  };

  TBE.Evaluator = Evaluator;
})(window);
