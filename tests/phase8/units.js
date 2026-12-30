// Core behaviour, checked function by function (one browser page, no UI clicking)
const __T = require('../lib/common');
const { launch, check, done } = __T;
const fs = require('fs'), path = require('path');
(async () => {
  const { ctx, page, errs } = await launch();
  const fix = n => fs.readFileSync(__T.fix(n)).toString('base64');
  const r = await page.evaluate(async (zips) => {
    const S = TBE.schema, U = TBE.util, C = TBE.clips, AE = TBE.audioEdit, A = TBE.actions, E0 = TBE.Evaluator, app = TBE.app, out = {};
    const b64 = s => new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))]);
    /* U1 normalisation repairs damaged data and fills new settings */
    const n1 = S.normalize({ elements: [{ type: 'nonsense' }, { type: 'text', id: 'x1' }, { type: 'text', id: 'x1' }, { type: 'marker', id: 'm1', groupId: 'nope' }, { type: 'comms', id: 'c1', transition: { type: 'glitch' } }] });
    out.u1 = { version: n1.version, scenes: S.scenes(n1).length, takes: n1.takes.length, ids: n1.elements.map(e => e.id), types: n1.elements.map(e => e.type),
      group: S.find(n1, 'm1').groupId, morph: S.find(n1, 'c1').transition.morph, keepType: S.find(n1, 'c1').transition.type, flashSafe: n1.settings.flashSafe, exp: n1.settings.export.leadIn };
    /* U2 migration of real files written by earlier versions (format 1 and 3) */
    out.u2 = [];
    for (const [name, data] of Object.entries(zips)) {
      const ents = await TBE.zip.read(b64(data)), pj = ents.filter(e => /project\.json$/.test(e.name))[0];
      const raw = JSON.parse(await pj.blob.text()), p = S.normalize(U.clone(raw));
      out.u2.push({ name, from: raw.version, to: p.version, els: [raw.elements.length, p.elements.length], takes: [raw.takes.length, p.takes.length], ev: [raw.takes.map(t => t.events.length).join(), p.takes.map(t => t.events.length).join()], media: Object.keys(p.media).length, clips: p.audio.clips.length });
    }
    /* U3 timeline maths */
    out.u3 = { snap: U.snap(2.01, 30), tc: U.fmtTC(61.5, 30), p1: U.parseTime('00:12:15', 30), p2: U.parseTime('360f', 30), p3: U.parseTime('12', 30), p4: U.parseTime('01:00:00:15', 30), bad: isNaN(U.parseTime('abc', 30)) };
    /* U4 audio clip trim / split (non-destructive: the source window moves, the file is untouched) */
    const p4 = S.normalize({}); const tr4 = S.newTrack('narration'); p4.audio.tracks = [tr4];
    const c4 = S.newClip({ trackId: tr4.id, mediaId: 'med_x', start: 2, in: 1, out: 5 }); p4.audio.clips = [c4];
    const before = [C.len(p4, c4), C.end(p4, c4), C.srcAt(p4, c4, 3)];
    const right = AE.splitClip(p4, c4, 4);
    const afterSplit = { left: [c4.start, c4.in, c4.out, C.end(p4, c4)], right: [right.start, right.in, right.out, C.end(p4, right)], src: [C.srcAt(p4, c4, 3.5), C.srcAt(p4, right, 4.5)] };
    AE.trimLeft(p4, right, 4.5); AE.trimRight(p4, c4, 3.5);
    out.u4 = { before, afterSplit, trimmed: { left: [c4.start, c4.in, c4.out], right: [right.start, right.in, right.out], srcSame: C.srcAt(p4, right, 4.6) } };
    /* U5 audio -> speaker: in "clips" mode the speaker of the playing clip wins */
    const p5 = U.clone(app.store.project); p5.audio.speakerMode = 'clips';
    const comms5 = p5.elements.filter(e => e.type === 'comms')[0], E5 = new E0(), ev5 = S.activeTake(p5).events;
    out.u5 = C.narration(p5).filter(c => c.speakerId && C.audible(p5, c)).map(c => { const mid = (c.start + C.end(p5, c)) / 2, st = E5.state(p5, ev5, mid); return { clip: c.name, want: c.speakerId, got: st.speakers[comms5.id].speaker }; });
    /* U6 visibility: show / hide with entry and exit animation, hidden parent hides children */
    const p6 = S.normalize({}); const sc6 = S.scenes(p6)[0]; sc6.startVisible = true;
    const t6 = S.newElement('text', { parentId: sc6.id, startVisible: false, anim: { in: { type: 'fade', dur: 0.5 }, out: { type: 'fade', dur: 0.5 } } }); p6.elements.push(t6);
    const ev6 = [S.newEvent(3, 'show', t6.id), S.newEvent(6, 'hide', t6.id), S.newEvent(8, 'hide', sc6.id), S.newEvent(9, 'show', t6.id)];
    const E6 = new E0(), eff = t => +E6.state(p6, ev6, t).nodes[t6.id].eff.toFixed(3);
    out.u6 = [eff(2.9), eff(3.25), eff(4), eff(6.25), eff(7), eff(9.6)];
    /* U7 camera: a move interpolates, ends exactly on the preset, and an interrupting move starts where the camera is */
    const p7 = U.clone(app.store.project), E7 = new E0(), pr = p7.camera.presets;
    const ev7 = [S.newEvent(2, 'camera', null, { preset: pr[1].id }, 1, 'linear'), S.newEvent(2.5, 'camera', null, { preset: pr[2].id }, 1, 'linear')];
    const cam = t => E7.state(p7, ev7, t).camera;
    const d = (a, b) => Math.max(...['x', 'y', 'zoom', 'rx', 'ry', 'rz'].map(k => Math.abs((a[k] || 0) - (b[k] || 0))));
    const pose2 = E0.presetPose(p7, pr[2], S.index(p7));
    out.u7 = { jump: d(cam(2.4999), cam(2.5001)), end: d(cam(3.6), pose2), moving: d(cam(2.2), cam(2.0)) > 0.001 };
    /* U8 deck button (macro) expands into events at its offsets, tagged with the button */
    app.setMode('edit'); app.transport.seek(4);
    const p8 = app.store.project, tx = p8.elements.filter(e => e.type === 'text' && !e.startVisible)[0] || p8.elements.filter(e => e.type === 'text')[0], obj = p8.elements.filter(e => e.type === 'outline')[0];
    const cue = { id: U.uid('cue'), label: 'UNIT TEST', key: '', color: '#ffffff', actions: [{ id: U.uid('act'), a: 'focus', target: obj.id, p: {}, delay: 0.4 }, { id: U.uid('act'), a: 'camera', p: { preset: p8.camera.presets[1].id }, delay: 1 }] };
    app.store.commit('unit: cue', pp => { pp.deck.cues.push(cue); });
    const n8 = S.activeTake(app.store.project).events.length;
    A.triggerCue(app, cue.id);
    const new8 = S.activeTake(app.store.project).events.slice(n8).map(e => [+e.t.toFixed(3), e.a, e.cue === cue.id]);
    out.u8 = new8;
    app.store.undo(); app.store.undo();
    /* U9 groups: hiding the group hides every member; members keep their own ids and parents */
    const p9 = U.clone(app.store.project), mk = p9.elements.filter(e => e.type === 'marker').slice(0, 2), g9 = S.newElement('group', { parentId: mk[0].parentId, name: 'G', startVisible: true });
    p9.elements.push(g9); mk.forEach(m => { m.groupId = g9.id; });
    const n9 = S.normalize(p9), E9 = new E0(), ev9 = S.activeTake(n9).events.concat([S.newEvent(12, 'hide', g9.id)]);
    out.u9 = { before: mk.map(m => +E9.state(n9, ev9, 11.9).nodes[m.id].eff.toFixed(2)), after: mk.map(m => +E9.state(n9, ev9, 13).nodes[m.id].eff.toFixed(2)), parents: mk.map(m => S.find(n9, m.id).parentId === m.parentId) };
    /* U10 map coordinates: a marker inside a map moves with the map */
    const R = app.preview.R, map = app.store.project.elements.filter(e => e.type === 'map')[0], mkr = app.store.project.elements.filter(e => e.type === 'marker' && e.parentId === map.id)[0];
    app.preview.setCameraOverride(TBE.camera.normalize(TBE.camera.DEFAULT));   // flat camera: equal screen shift everywhere
    app.transport.seek(9); await new Promise(r => setTimeout(r, 300)); app.preview.frame(app.store.project, app.effectiveEvents(), 9, null, { playing: false });
    const s0 = TBE.Renderer.bbox(R.screenShape(mkr)), m0 = TBE.Renderer.bbox(R.screenShape(map));
    app.store.commit('unit: move map', pp => { S.find(pp, map.id).x += 200; });
    await new Promise(r => setTimeout(r, 300));          // let the editor apply the change (as after a drag)
    app.preview.frame(app.store.project, app.effectiveEvents(), 9, null, { playing: false });
    const s1 = TBE.Renderer.bbox(R.screenShape(S.find(app.store.project, mkr.id))), m1 = TBE.Renderer.bbox(R.screenShape(S.find(app.store.project, map.id)));
    out.u10 = { marker: [s1.cx - s0.cx, s1.cy - s0.cy], map: [m1.cx - m0.cx, m1.cy - m0.cy], stayed: S.find(app.store.project, mkr.id).x === mkr.x };
    app.store.undo(); app.preview.setCameraOverride(null);
    /* U11 footage source time */
    const vel = { video: { rate: 1, inPoint: 0, offset: 0, autoplay: false } };
    const vl = [{ t: 1, p: { cmd: 'play', src: 2 } }, { t: 3, p: { cmd: 'pause' } }, { t: 4, p: { cmd: 'play' } }, { t: 6, p: { cmd: 'freeze', src: 10 } }];
    out.u11 = [0.5, 2, 3.5, 5, 7].map(t => { const c = E0.videoClock(vel, vl, 0, t); return [t, +c.x.toFixed(3), c.playing, c.frozen]; });
    /* U12 export range */
    const X = TBE.exporter, len = app.transport.length(), rng = (a, b) => { app.store.commit('unit range', pp => { pp.settings.export.start = a; pp.settings.export.end = b; }); const r0 = X.range(app); app.store.undo(); return [+r0.start.toFixed(3), +r0.end.toFixed(3)]; };
    out.u12 = { len, whole: rng(0, 0), mid: rng(5, 9), past: rng(len + 10, 0), back: rng(9, 5) };
    /* U13 media references move with a renamed media id */
    const p13 = U.clone(app.store.project), oldId = Object.keys(p13.media).filter(id => p13.media[id].kind === 'image')[0], users = p13.elements.filter(e => e.mediaId === oldId).length;
    S.remapMedia(p13, { [oldId]: 'med_renamed' });
    out.u13 = { users, now: p13.elements.filter(e => e.mediaId === 'med_renamed').length, left: p13.elements.filter(e => e.mediaId === oldId).length, key: !!p13.media.med_renamed && !p13.media[oldId] };
    /* U14 save / load round trip */
    const p14 = U.clone(app.store.project); p14.id = U.uid('prj'); p14.name = 'unit round trip';
    await TBE.Storage.saveProject(p14); const back = await TBE.Storage.loadProject(p14.id); await TBE.Storage.deleteProject(p14.id);
    const strip = o => { const c = U.clone(o); delete c.modified; delete c.saved; return JSON.stringify(c); };
    out.u14 = strip(back) === strip(p14);
    /* U15 undo / redo restore exactly */
    const j0 = JSON.stringify(app.store.project);
    app.store.commit('unit edit', pp => { pp.name = 'changed'; pp.elements[1].x = 1234; });
    const j1 = JSON.stringify(app.store.project); app.store.undo(); const j2 = JSON.stringify(app.store.project); app.store.redo(); const j3 = JSON.stringify(app.store.project); app.store.undo();
    out.u15 = { undo: j2 === j0, redo: j3 === j1 };
    out.css = TBE.EXPORT_CSS ? TBE.EXPORT_CSS.length : 0;
    return out;
  }, { 'phase1-original.tbe.zip': fix('phase1-original.tbe.zip'), 'phase35-genuine.tbe.zip': fix('phase35-genuine.tbe.zip') });

  check('U1 normalisation: bad elements dropped, duplicate ids renamed, broken group link cleared, new 1.0 settings filled', r.u1.version === 4 && r.u1.scenes >= 1 && r.u1.takes === 1 && !r.u1.types.includes('nonsense') && new Set(r.u1.ids).size === r.u1.ids.length && r.u1.group === null && r.u1.morph === true && r.u1.keepType === 'glitch' && r.u1.flashSafe === true && r.u1.exp === 2, r.u1);
  r.u2.forEach(m => check('U2 migration of ' + m.name + ' (format ' + m.from + ' -> ' + m.to + '): elements, takes and events kept', m.to === 4 && m.els[0] <= m.els[1] && m.takes[0] === m.takes[1] && m.ev[0] === m.ev[1] && m.media > 0, m));
  check('U3 timeline maths: frame snap, timecode, parsing', r.u3.snap === 2 && r.u3.tc === '01:01:15' && r.u3.p1 === 12.5 && r.u3.p2 === 12 && r.u3.p3 === 12 && Math.abs(r.u3.p4 - 3600.5) < 1e-9 && r.u3.bad, r.u3);
  const u4 = r.u4;
  check('U4 split keeps the audio in place: left 2-4 s (src 1-3), right 4-6 s (src 3-5)', JSON.stringify(u4.before) === '[4,6,2]' && JSON.stringify(u4.afterSplit.left) === '[2,1,3,4]' && JSON.stringify(u4.afterSplit.right) === '[4,3,5,6]' && JSON.stringify(u4.afterSplit.src) === '[2.5,3.5]', u4);
  check('U4b trimming moves the source window, not the audio (same source time at the same moment)', JSON.stringify(u4.trimmed.left) === '[2,1,2.5]' && JSON.stringify(u4.trimmed.right) === '[4.5,3.5,5]' && Math.abs(u4.trimmed.srcSame - 3.6) < 1e-9, u4.trimmed);
  check('U5 each narration clip drives the comms panel to its own speaker', r.u5.length >= 2 && r.u5.every(x => x.want === x.got), r.u5);
  check('U6 visibility: hidden, fading in, shown, fading out, hidden; a hidden scene hides its child', JSON.stringify(r.u6) === '[0,0.5,1,0.5,0,0]', r.u6);
  check('U7 camera: moves, ends exactly on the preset, an interrupting move starts where the camera is (no jump)', r.u7.jump < 0.05 && r.u7.end < 1e-6 && r.u7.moving, r.u7);
  check('U8 a deck button places its actions at their offsets (4.4 s focus, 5.0 s camera), tagged with the button', JSON.stringify(r.u8) === '[[4.4,"focus",true],[5,"camera",true]]', r.u8);
  check('U9 hiding a group hides its members; members keep their parent', r.u9.before.every(v => v > 0.9) && r.u9.after.every(v => v === 0) && r.u9.parents.every(Boolean), r.u9);
  check('U10 a marker inside a map moves with the map on screen (its own map coordinates stay)', Math.abs(r.u10.marker[0] - r.u10.map[0]) < 0.5 && Math.abs(r.u10.marker[1] - r.u10.map[1]) < 0.5 && Math.abs(r.u10.map[0]) > 1 && r.u10.stayed, r.u10);
  check('U11 footage source time follows play / pause / play / freeze events', JSON.stringify(r.u11) === '[[0.5,0,false,false],[2,3,true,false],[3.5,4,false,false],[5,5,true,false],[7,10,false,true]]', r.u11);
  check('U12 export range: whole, part, clamped past the end, reversed range falls back to the whole length', JSON.stringify(r.u12.whole) === JSON.stringify([0, +r.u12.len.toFixed(3)]) && JSON.stringify(r.u12.mid) === '[5,9]' && r.u12.past[0] === +r.u12.len.toFixed(3) && JSON.stringify(r.u12.back) === JSON.stringify([9, +r.u12.len.toFixed(3)]), r.u12);
  check('U13 renaming a media id updates every element that uses it', r.u13.users > 0 && r.u13.now === r.u13.users && r.u13.left === 0 && r.u13.key, r.u13);
  check('U14 a saved project loads back identical', r.u14 === true);
  check('U15 undo and redo restore the project exactly', r.u15.undo && r.u15.redo, r.u15);
  const cssNow = fs.readFileSync(path.join(__T.ROOT, 'css/fonts.css'), 'utf8') + '\n' + fs.readFileSync(path.join(__T.ROOT, 'css/stage.css'), 'utf8');
  const gen = fs.readFileSync(path.join(__T.ROOT, 'js/render/export-css.js'), 'utf8');
  check('U16 the frame-export stylesheet copy (export-css.js) matches the current stylesheets', gen.indexOf(JSON.stringify(cssNow)) >= 0);
  /* U17 the two demos: this page was opened with ?demo=0.4; the 1.0 demo is built on request */
  const dm = await page.evaluate(async () => {
    const D = TBE.Demo, p = await D.create('1.0'), E = new TBE.Evaluator(), ev = TBE.schema.activeTake(p).events, comms = p.elements.filter(e => e.type === 'comms');
    const who = t => { const s = E.state(p, ev, t).speakers[comms[0].id].speaker; const sp = p.speakers.filter(x => x.id === s)[0]; return sp ? sp.callsign : null; };
    return { pageChoice: D.which(), name: p.name, len: TBE.schema.timelineLength(p), speakers: p.speakers.length, comms: comms.length, clips: p.audio.clips.length, seq: [3, 7, 12, 22, 30, 34, 38.5, 43].map(who), music: p.audio.music.enabled };
  });
  check('U17 demos: ?demo=0.4 picks the original demo; the 1.0 demo is 56 s, 4 speakers in ONE comms panel, music off', dm.pageChoice === '0.4' && /INTRUDER CASE/.test(dm.name) && dm.len === 56 && dm.speakers === 4 && dm.comms === 1 && dm.music === false && JSON.stringify(dm.seq) === JSON.stringify(['DISPATCH', 'JANE', 'LISBON', 'CHO', 'JANE', 'LISBON', 'DISPATCH', 'JANE']), dm);
  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
