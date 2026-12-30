const __T = require('../lib/common');
/* Phase 6 tests 1-4: evidence inspection, groups, macros, element-only VHS */
const { open, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await open();
  await page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.name === 'CCTV footage (placeholder)'), null, { timeout: 20000 });
  const ids = await page.evaluate(() => { const p = TBE.app.store.project, f = n => p.elements.filter(e => e.name === n)[0].id; return { cctv: f('CCTV footage (placeholder)'), incident: f('Incident 01 circle'), route: f('Possible route'), cluster: f('Incident cluster'), map: f('Map (fictional town)'), objective: f('Objective (residence)'), still: f('Surveillance still') }; });

  /* ---------------- TEST 1: evidence inspection ---------------- */
  const st = await page.evaluate((ids) => {
    const p = TBE.app.store.project, evs = TBE.schema.activeTake(p).events, E = new TBE.Evaluator();
    const at = t => { const s = E.state(p, evs, t); const n = s.nodes[ids.cctv]; return { t, eff: +n.eff.toFixed(3), box: n.box ? { x: Math.round(n.box.x), y: Math.round(n.box.y), w: Math.round(n.box.w), h: Math.round(n.box.h) } : null, v: n.video ? { x: +n.video.x.toFixed(3), playing: n.video.playing, frozen: n.video.frozen } : null, vhs: !!(s.fx.els[ids.cctv] && s.fx.els[ids.cctv].vhs) }; };
    return [20.0, 20.5, 21.95, 22.5, 23.5, 25.0, 26.0, 27.3, 27.7, 28.6].map(at);
  }, ids);
  const S1 = Object.fromEntries(st.map(s => [s.t, s]));
  check('1a. footage panel hidden before the macro, shown by it', S1[20].eff === 0 && S1[20.5].eff > 0, [S1[20], S1[20.5]]);
  check('1b. footage waits on its first frame (autoplay off) until "play" at 22.0', S1[20.5].v.playing === false && S1[20.5].v.x === 0 && S1[21.95].v.playing === false);
  check('1c. play from source 00:01 at 22.0 -> source time 1.5 at 22.5, 2.5 at 23.5', Math.abs(S1[22.5].v.x - 1.5) < 1e-6 && Math.abs(S1[23.5].v.x - 2.5) < 1e-6, [S1[22.5].v, S1[23.5].v]);
  check('1d. expanded (centred on screen, 2.3x then fitted) after the expand step', S1[22.5].box && Math.abs(S1[22.5].box.x + S1[22.5].box.w / 2 - 960) <= 1 && Math.abs(S1[22.5].box.y + S1[22.5].box.h / 2 - 540) <= 1 && S1[22.5].box.w > 1100, S1[22.5].box);
  check('1e. freeze at 24.6 holds the frame (3.6) and is flagged frozen', S1[25].v.playing === false && S1[25].v.frozen === true && Math.abs(S1[25].v.x - 3.6) < 1e-6, S1[25].v);
  check('1f. play again at 25.8 continues from the frozen frame', S1[26].v.playing && Math.abs(S1[26].v.x - 3.8) < 1e-6, S1[26].v);
  check('1g. return (27.0, 0.6 s) moves back; at 27.7 own box again; closed at 27.8', S1[27.3].box && S1[27.3].box.w < S1[26].box.w && S1[27.7].box === null && S1[28.6].eff === 0, [S1[27.3].box, S1[27.7].box, S1[28.6].eff]);
  // deterministic in any order
  const det = await page.evaluate((ids) => {
    const p = TBE.app.store.project, evs = TBE.schema.activeTake(p).events, E1 = new TBE.Evaluator(), E2 = new TBE.Evaluator();
    const ts = [22.5, 26.0, 21.0, 24.9, 27.3]; const a = ts.map(t => JSON.stringify(E1.state(p, evs, t).nodes[ids.cctv]));
    const b = ts.slice().reverse().map(t => JSON.stringify(E2.state(p, evs, t).nodes[ids.cctv])).reverse(); return a.every((x, i) => x === b[i]);
  }, ids);
  check('1h. any time reproduces the same footage frame and box (seek order independent)', det);
  // the precise "at 00:18 show source 00:08, stop at 00:25" case (the clip is 12 s long)
  const pr = await page.evaluate((ids) => {
    const app = TBE.app, S = TBE.schema;
    app.store.commit('test', p => { const tk = S.newTake('Precise', [S.newEvent(18, 'show', S.find(p, ids.cctv).parentId), S.newEvent(18, 'show', ids.cctv, {}, 0), S.newEvent(18, 'video', ids.cctv, { cmd: 'play', src: 8 }), S.newEvent(25, 'video', ids.cctv, { cmd: 'pause' })]); p.takes.push(tk); p.activeTakeId = tk.id; });
    const p = app.store.project, evs = S.activeTake(p).events, E = new TBE.Evaluator(), el = S.find(p, ids.cctv);
    const w = t => { const n = E.state(p, evs, t).nodes[ids.cctv]; return TBE.Evaluator.videoWrap(el, n.video.x, 12); };
    return { a: w(18), b: w(19.5), c: w(21), c2: w(23), d: w(26), e: w(30) };
  }, ids);
  check('1i. "show at 18 from source 8, stop at 25": 18 -> 8.0, 19.5 -> 9.5, holds the end, stays stopped', Math.abs(pr.a.time - 8) < 1e-6 && Math.abs(pr.b.time - 9.5) < 1e-6 && Math.abs(pr.c.time - 11) < 1e-6 && !pr.c.end && pr.c2.end && pr.d.end && Math.abs(pr.e.time - pr.d.time) < 1e-6, pr);
  // the preview video element follows the clock exactly when seeking (paused)
  await page.evaluate(() => TBE.app.transport.seek(19.5));
  await page.waitForTimeout(1800);
  const pv = await page.evaluate((ids) => { const n = TBE.app.preview.R.nodes[ids.cctv]; return { ct: n.video ? +n.video.currentTime.toFixed(3) : null, rs: n.video ? n.video.readyState : -1, vids: document.querySelectorAll('#previewHost video').length, label: n.frz.textContent }; }, ids);
  check('1j. paused preview shows source 9.5 s (seeked video element), one <video> for the panel', Math.abs(pv.ct - 9.5) < 0.05 && pv.vids === 1, pv);
  // actions from the keyboard on the selected panel, EDIT mode -> explicit events at the playhead
  const keyRes = await page.evaluate(async (ids) => {
    const app = TBE.app, S = TBE.schema; app.setMode('edit'); app.transport.seek(19.0); app.sel.set('element', [ids.cctv]);
    const before = S.activeTake(app.store.project).events.length;
    const press = (code, shift) => document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.slice(3).toLowerCase(), shiftKey: !!shift, bubbles: true }));
    press('KeyU'); app.transport.seek(20.0); press('KeyI'); app.transport.seek(21.0); press('KeyI', true); app.transport.seek(22.0); press('KeyU', true); app.transport.seek(23.0); press('KeyD');
    const evs = S.activeTake(app.store.project).events.slice(before).map(e => [e.t, e.a, (e.p && (e.p.cmd || (e.p.expand && 'expand') || (e.p.home && 'home'))) || '']);
    return evs;
  }, ids);
  check('1k. keys U / I / Shift+I / Shift+U / D place expand, play (toggle resolved), freeze, return, close', JSON.stringify(keyRes) === JSON.stringify([[19, 'xform', 'expand'], [20, 'video', 'pause'], [21, 'video', 'freeze'], [22, 'xform', 'home'], [23, 'hide', '']]), keyRes);
  // (the clip was playing at 20 since 18, so the toggle became a PAUSE - explicit, replay-safe)

  /* ---------------- TEST 2: groups ---------------- */
  await page.evaluate(() => { const app = TBE.app; app.setActiveTake(app.store.project.takes[0].id); app.transport.seek(9.0); app.sel.clear(); });
  await page.waitForTimeout(900);
  const pos = await page.evaluate((ids) => { const R = TBE.app.preview.R, el = TBE.schema.find(TBE.app.store.project, ids.incident), sh = R.screenShape(el), b = TBE.Renderer.bbox(sh), r = R.el.getBoundingClientRect(); return { x: r.left + (b.cx + b.w * 0.42) * R.scale, y: r.top + b.cy * R.scale }; }, ids);
  const before2 = await page.evaluate((ids) => { const p = TBE.app.store.project, S = TBE.schema; return { inc: [S.find(p, ids.incident).x, S.find(p, ids.incident).y], route: JSON.stringify(S.find(p, ids.route).points), evs: S.activeTake(p).events.filter(e => e.target === ids.incident || e.target === ids.route).length }; }, ids);
  await page.mouse.move(pos.x, pos.y); await page.mouse.down(); await page.mouse.move(pos.x + 40, pos.y + 20, { steps: 4 }); await page.mouse.move(pos.x + 80, pos.y + 40, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const after2 = await page.evaluate((ids) => { const app = TBE.app, p = app.store.project, S = TBE.schema; const inc = S.find(p, ids.incident), r = S.find(p, ids.route); return { sel: app.sel.ids.slice().sort(), inc: [inc.x, inc.y], route: r.points, gid: [inc.groupId, r.groupId], evs: S.activeTake(p).events.filter(e => e.target === ids.incident || e.target === ids.route).length, parent: [inc.parentId === ids.map, r.parentId === ids.map] }; }, ids);
  const dInc = [after2.inc[0] - before2.inc[0], after2.inc[1] - before2.inc[1]], r0 = JSON.parse(before2.route), dR = [after2.route[0][0] - r0[0][0], after2.route[0][1] - r0[0][1]];
  check('2a. clicking a member selects the whole group', JSON.stringify(after2.sel) === JSON.stringify([ids.incident, ids.route].sort()), after2.sel);
  check('2b. dragging moves every member by the same map offset; map attachment, ids and events kept', dInc[0] !== 0 && dInc[0] === dR[0] && dInc[1] === dR[1] && after2.gid.every(g => g === ids.cluster) && after2.parent.every(Boolean) && after2.evs === before2.evs, { dInc, dR, evs: [before2.evs, after2.evs] });
  // Alt+click: one member only, edit it alone
  const pos2 = await page.evaluate((ids) => { const R = TBE.app.preview.R, el = TBE.schema.find(TBE.app.store.project, ids.incident), b = TBE.Renderer.bbox(R.screenShape(el)), r = R.el.getBoundingClientRect(); return { x: r.left + (b.cx + b.w * 0.42) * R.scale, y: r.top + b.cy * R.scale }; }, ids);
  await page.evaluate(() => TBE.app.sel.clear());
  await page.keyboard.down('Alt'); await page.mouse.click(pos2.x, pos2.y); await page.keyboard.up('Alt');
  const one = await page.evaluate((ids) => { const app = TBE.app; const sel = app.sel.ids.slice(); app.store.commit('test colour', p => { TBE.schema.find(p, ids.incident).color = '#00ccff'; }); const p = app.store.project; return { sel, inc: TBE.schema.find(p, ids.incident).color, route: TBE.schema.find(p, ids.route).color }; }, ids);
  check('2c. Alt+click selects one member; editing it leaves the other member alone', one.sel.length === 1 && one.sel[0] === ids.incident && one.inc === '#00ccff' && one.route !== '#00ccff', one);
  const grp = await page.evaluate((ids) => {
    const p = TBE.app.store.project, evs = TBE.schema.activeTake(p).events, E = new TBE.Evaluator();
    const at = t => { const s = E.state(p, evs, t); return [+s.nodes[ids.incident].eff.toFixed(3), +s.nodes[ids.route].eff.toFixed(3), s.nodes[ids.route].phase]; };
    return { t7: at(7.0), t20_5: at(20.55), t21: at(21), t29: at(29.2), t6_5: at(6.5) };
  }, ids);
  check('2d. group hide (20.3) fades both members together; group show (28.4) brings both back', grp.t21[0] === 0 && grp.t21[1] === 0 && grp.t20_5[0] > 0 && grp.t20_5[0] < 1 && grp.t29[0] === 1 && grp.t29[1] === 1, grp);
  check('2e. members keep their own animation: the route still draws in at 6.4 (in progress at 6.5)', grp.t6_5[2] === 'in' && grp.t7[1] > 0.3 && grp.t7[1] < 0.4, [grp.t6_5, grp.t7]);
  // group / ungroup / duplicate group via the app
  const gu = await page.evaluate((ids) => {
    const app = TBE.app, S = TBE.schema;
    app.sel.set('element', [ids.cluster]); app.duplicateSelection();
    const p = app.store.project, newG = app.sel.first(), members = p.elements.filter(e => e.groupId === newG);
    const res = { dupMembers: members.length, dupParentsAreMap: members.every(m => m.parentId === ids.map), origStill: p.elements.filter(e => e.groupId === ids.cluster).length };
    app.store.undo();
    app.sel.set('element', [ids.objective, ids.still]); const g = app.groupElements();
    res.newGroup = app.store.project.elements.filter(e => e.groupId === g.id).length;
    app.ungroupElements([g.id]); res.afterUngroup = app.store.project.elements.filter(e => e.groupId === g.id).length + app.store.project.elements.filter(e => e.id === g.id).length;
    return res;
  }, ids);
  check('2f. duplicate group copies its members (new group, same map parent); group / ungroup works', gu.dupMembers === 2 && gu.dupParentsAreMap && gu.origStill === 2 && gu.newGroup === 2 && gu.afterUngroup === 0, gu);

  /* ---------------- TEST 3: macro recorded + replayed, edited afterwards ---------------- */
  const m = await page.evaluate(async () => {
    const app = TBE.app, S = TBE.schema, p = app.store.project, cue = p.deck.cues.filter(c => c.label === 'SURVEILLANCE INSPECTION')[0];
    app.store.commit('new take', pp => { const tk = S.newTake('Macro test'); pp.takes.push(tk); pp.activeTakeId = tk.id; });
    app.setMode('director'); app.transport.seek(19.5);
    app.setRecording(true); app.transport.play(19.5);
    await new Promise(r => setTimeout(r, 900));
    TBE.actions.triggerCue(app, cue.id);
    await new Promise(r => setTimeout(r, 400));
    app.stop();
    const tk = S.activeTake(app.store.project), rec = tk.events.filter(e => e.cue === cue.id);
    const snap = JSON.stringify(rec.map(e => [e.t, e.a, e.target, e.p, e.d]));
    const T = rec[0].cueT, offs = rec.map(e => +(e.t - T).toFixed(3)).sort((a, b) => a - b);
    // the button is changed afterwards: switch the camera step off
    app.sel.set('cue', [cue.id]); app.inspector.render();
    app.store.commit('Step off', pp => { const c = pp.deck.cues.filter(x => x.id === cue.id)[0]; c.actions.filter(a => a.a === 'camera')[0].off = true; c.rev = (c.rev || 0) + 1; });
    const copies = TBE.actions.cueCopies(app.store.project, cue.id);
    const stillSame = JSON.stringify(S.activeTake(app.store.project).events.filter(e => e.cue === cue.id).map(e => [e.t, e.a, e.target, e.p, e.d])) === snap;
    app.inspector.render();
    const notice = document.getElementById('rightBody') ? document.getElementById('rightBody').textContent : document.body.textContent;
    const hasChoice = /Use the updated macro/.test(document.body.textContent) && /Keep the recorded actions/.test(document.body.textContent);
    const outdated = copies.filter(c => c.outdated && c.take.name === 'Macro test').length;
    const n = TBE.actions.refreshCueCopies(app, cue.id, copies.filter(c => c.outdated && c.take.name === 'Macro test'));
    const after = S.activeTake(app.store.project).events.filter(e => e.cue === cue.id);
    const res = { recorded: rec.length, offs, src: rec[0].src, T: +T.toFixed(3), stillSame, hasChoice, outdated, n, afterCount: after.length, afterHasCamera: after.some(e => e.a === 'camera'), sameT: after.every(e => e.cueT === T) };
    app.store.undo(); res.undoBack = S.activeTake(app.store.project).events.filter(e => e.cue === cue.id).length;
    return res;
  });
  check('3a. one press recorded the whole macro (7 steps + the scene it needs, own delays) with its press time', m.recorded === 8 && JSON.stringify(m.offs) === JSON.stringify([0, 0, 0, 0.2, 0.3, 0.8, 1.4, 1.6]) && m.src === 'director', m);
  check('3b. editing the button later does NOT change the recording; an explicit choice is offered', m.stillSame && m.hasChoice && m.outdated === 1, m);
  check('3c. "Use the updated macro" re-creates it at the same press time without the switched-off step; undo restores', m.n === 1 && m.afterCount === 7 && !m.afterHasCamera && m.sameT && m.undoBack === 8, m);

  /* ---------------- TEST 4: VHS on one window only ---------------- */
  await page.evaluate(() => { const app = TBE.app; app.setMode('edit'); app.setActiveTake(app.store.project.takes[0].id); app.transport.seek(23.0); });
  await page.waitForTimeout(1000);
  const v = await page.evaluate((ids) => {
    const app = TBE.app, R = app.preview.R, st = app.preview.lastState;
    const withVhs = Object.keys(st.fx.els).filter(id => st.fx.els[id].vhs);
    const dom = Object.keys(R.nodes).filter(id => R.nodes[id].dom.style.display !== 'none').map(id => ({ id, filt: R.nodes[id].dom.style.filter || '', ov: !!(R.nodes[id].fxo && R.nodes[id].fxo.root.style.display !== 'none') }));
    return { withVhs, comp: Object.keys(st.fx.comp), filtered: dom.filter(d => /saturate/.test(d.filt)).map(d => d.id), overlays: dom.filter(d => d.ov).map(d => d.id), graded: R.graded.style.filter };
  }, ids);
  check('4a. VHS is active on the footage panel only (not on the map, HUD or whole picture)', v.withVhs.length === 1 && v.withVhs[0] === ids.cctv && v.comp.indexOf('vhs') < 0, v);
  check('4b. only the footage panel gets the VHS filter + overlay in the picture', v.filtered.length === 1 && v.filtered[0] === ids.cctv && v.overlays.indexOf(ids.cctv) >= 0 && !/saturate\(0\.[0-9]+\) contrast/.test(v.graded), v);
  await page.screenshot({ path: __T.out('phase6-7/p6-inspection.png') });
  check('no page errors', errs.length === 0, errs.slice(0, 6));
  await ctx.close(); done();
})();
