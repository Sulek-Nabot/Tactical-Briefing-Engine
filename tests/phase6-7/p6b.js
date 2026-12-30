const __T = require('../lib/common');
/* Phase 6: scenes (hold, transitions, duplicate / reorder / disable), every effect kind, quality, presets */
const { open, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await open();
  await page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.name === 'CCTV footage (placeholder)'), null, { timeout: 20000 });
  /* transitions */
  const tr = await page.evaluate(() => {
    const app = TBE.app, S = TBE.schema, p = app.store.project, map = S.scenes(p)[1], evs = S.activeTake(p).events, E = new TBE.Evaluator();
    const prep = E.prepare(p, evs, null), scan = prep.fx.filter(f => f.trans === map.id);
    const at = t => E.state(p, evs, t).fx.comp;
    return { n: scan.length, kind: scan[0] && scan[0].kind, t: scan[0] && +scan[0].t.toFixed(3), dur: scan[0] && scan[0].dur, before: !!at(3.9).scan, mid: at(4.4).scan ? +at(4.4).scan.a.toFixed(3) : 0, after: !!at(4.9).scan };
  });
  check('3a. scene transition (tactical scan, 0.9 s) is centred on the scene change at 4.4 and peaks there', tr.n === 1 && tr.kind === 'scan' && Math.abs(tr.t - 3.95) < 1e-6 && !tr.before && tr.mid > 0.75 && !tr.after, tr);
  const kinds = await page.evaluate(async () => {
    const app = TBE.app, S = TBE.schema, out = {};
    for (const k of ['cut', 'dip', 'scan', 'interference', 'signal', 'zoom', 'whip', 'analog']) {
      app.store.commit('tr', p => { S.scenes(p)[1].transition = { type: k, dur: 0.8, amount: 0.9, color: '#000000', ease: 'inOutCubic' }; });
      const p = app.store.project, evs = S.activeTake(p).events, E = new TBE.Evaluator();
      const s = E.state(p, evs, 4.4 + (k === 'zoom' ? 0.05 : 0)), map = S.scenes(p)[1];
      app.transport.seek(4.4); app.preview.frame(p, evs, 4.4, null, { playing: false });
      out[k] = { comp: Object.keys(s.fx.comp), lvl: +s.nodes[map.id].level.toFixed(2), zoom: +s.camera.zoom.toFixed(3), filt: app.preview.R.graded.style.filter.length };
      if (k === 'cut') { const k2 = p.elements.filter(e => e.parentId === map.id && e.startVisible && e.type !== 'group'); out.cutKids = k2.map(x => +E.state(p, evs, 4.4).nodes[x.id].level.toFixed(2)); }
    }
    app.store.undo(); return out;
  });
  check('3b. instant cut: the scene and its elements are fully there at the change (no fade, no cascade)', kinds.cut.lvl === 1 && kinds.cutKids.every(v => v === 1) && kinds.cut.comp.length === 0, [kinds.cut, kinds.cutKids]);
  check('3c. every transition type produces its effect at the change (dip, scan, interference, signal, zoom, whip, analog)', ['dip', 'scan', 'interference', 'signal', 'whip', 'analog'].every(k => kinds[k].comp.indexOf(k) >= 0) && kinds.zoom.comp.indexOf('zoom') >= 0, kinds);
  /* per-change override (timeline event) + hold */
  const ov = await page.evaluate(() => {
    const app = TBE.app, S = TBE.schema, p0 = app.store.project, map = S.scenes(p0)[1];
    app.store.commit('override', p => { S.activeTake(p).events.forEach(e => { if (e.a === 'show' && e.target === map.id) e.p.trans = { type: 'dip', dur: 1, offset: -0.5 }; }); });
    let p = app.store.project, E = new TBE.Evaluator(), prep = E.prepare(p, S.activeTake(p).events, null), f = prep.fx.filter(x => x.trans === map.id)[0];
    const r = { kind: f.kind, t: +f.t.toFixed(3) };
    app.store.commit('hold', pp => { S.scenes(pp)[1].hold = 3; });
    p = app.store.project; E = new TBE.Evaluator();
    const st = t => +E.state(p, S.activeTake(p).events, t).nodes[map.id].level.toFixed(2);
    r.hold = [st(7.0), st(7.6), st(8.2)];
    app.store.undo(); app.store.undo();
    return r;
  });
  check('3d. a single scene change can override its transition (type, length, shift) on its Show event', ov.kind === 'dip' && Math.abs(ov.t - (4.4 - 0.5 - 0.5)) < 1e-6, ov);
  check('3e. scene duration: hides itself 3 s after it appeared (exit fade)', ov.hold[0] === 1 && ov.hold[1] < 1 && ov.hold[2] === 0, ov.hold);
  /* scene management: duplicate (with group), reorder, disable */
  const sm = await page.evaluate(() => {
    const app = TBE.app, S = TBE.schema, p = app.store.project, map = S.scenes(p)[1];
    app.sel.set('element', [map.id]); app.duplicateSelection();
    const q = app.store.project, copy = S.find(q, app.sel.first()), kids = q.elements.filter(e => S.sceneOf(q, e) === copy);
    const g = kids.filter(e => e.type === 'group')[0], mem = q.elements.filter(e => g && e.groupId === g.id);
    const res = { copy: copy.name, kids: kids.length, groupMembers: mem.length, memInCopy: mem.every(m => S.sceneOf(q, m) === copy) };
    app.moveElement(copy.id, -1); res.order = S.scenes(app.store.project).map(s => s.name);
    app.store.commit('disable', pp => { S.find(pp, copy.id).enabled = false; });
    res.disabledHidesKids = (() => { const pp = app.store.project, st = new TBE.Evaluator().state(pp, S.activeTake(pp).events, 10); return kids.every(k => st.nodes[k.id].eff === 0); })();
    return res;
  });
  check('3f. duplicate a scene (elements + group members relinked), reorder scenes, disable a scene', sm.copy === 'Tactical map copy' && sm.kids >= 10 && sm.groupMembers === 2 && sm.memInCopy && sm.order[1] === 'Tactical map copy' && sm.disabledHidesKids, sm);

  /* every effect kind on an element and on the whole picture renders (no errors), deterministic */
  const fx = await page.evaluate(() => {
    const app = TBE.app, S = TBE.schema, p = app.store.project, still = p.elements.filter(e => e.name === 'Surveillance still')[0];
    const kinds = S.FX_KINDS.map(k => k[0]), res = {};
    app.store.commit('fx', pp => { const tk = S.newTake('FX test', [S.newEvent(0, 'show', still.parentId), S.newEvent(0, 'show', still.id, {}, 0)]); kinds.forEach((k, i) => { tk.events.push(S.newEvent(1 + i, 'fx', still.id, { kind: k, amount: 0.9 }, 0.8)); tk.events.push(S.newEvent(1 + i, 'fx', null, { kind: k, amount: 0.9 }, 0.8)); }); pp.takes.push(tk); pp.activeTakeId = tk.id; });
    const q = app.store.project, evs = S.activeTake(q).events, R = app.preview.R;
    kinds.forEach((k, i) => {
      const t = 1.4 + i, st = new TBE.Evaluator().state(q, evs, t); R.render(st, { playing: false });
      const n = R.nodes[still.id];
      res[k] = { vis: n.dom.style.display !== 'none', el: !!(st.fx.els[still.id] && st.fx.els[still.id][k]), comp: !!st.fx.comp[k] || ['shake'].indexOf(k) >= 0, f: (n.dom.style.filter || '').slice(0, 20), ov: !!(n.fxo && n.fxo.root.style.display !== 'none'), cam: +st.camera.zoom.toFixed(3) };
    });
    const st2a = JSON.stringify(new TBE.Evaluator().state(q, evs, 5.37).fx), st2b = JSON.stringify(new TBE.Evaluator().state(q, evs, 5.37).fx);
    res._det = st2a === st2b;
    res._end = new TBE.Evaluator().state(q, evs, 1.9).fx.els[still.id] ? 1 : 0;   // 0.8 s after the first one ends -> only later ones
    app.store.commit('low', pp => { pp.settings.quality = 'low'; });
    const st3 = new TBE.Evaluator().state(app.store.project, evs, 1 + kinds.indexOf('vhs') + 0.4); R.setProject(app.store.project); R.render(st3, { playing: false });
    const n3 = R.nodes[still.id]; res._low = { noise: n3.fxo ? n3.fxo.noise.style.display : 'x', chroma: /drop-shadow\(-/.test(n3.dom.style.filter), vis: n3.dom.style.display, fx: Object.keys(st3.fx.els[still.id] || {}), q: app.store.project.settings.quality, t: 1 + kinds.indexOf('vhs') + 0.4 };
    app.store.commit('high', pp => { pp.settings.quality = 'high'; });
    return res;
  });
  const bad = Object.keys(fx).filter(k => k[0] !== '_' && !fx[k].vis || k[0] !== '_' && !(fx[k].el || ['zoom', 'whip', 'shake'].indexOf(k) >= 0) );
  check('5a. all ' + Object.keys(fx).filter(k => k[0] !== '_').length + ' effect kinds work as timed events on an element and on the whole picture', bad.length === 0 && Object.keys(fx).filter(k => k[0] !== '_').every(k => fx[k].comp), { bad, sample: { vhs: fx.vhs, zoom: fx.zoom, dip: fx.dip } });
  check('5b. effects are a pure function of time (same frame twice = same effect state), they end with their length', fx._det && fx._end === 0, fx._end);
  check('5c. quality "low" leaves out noise layers and colour separation', fx._low.noise === 'none' && !fx._low.chroma, fx._low);
  /* element preset: save + insert twice -> independent copies */
  const pre = await page.evaluate(async () => {
    const app = TBE.app, p = app.store.project, cl = p.elements.filter(e => e.name === 'Incident cluster')[0];
    TBE.dialogs.prompt = (t, v) => Promise.resolve(v);
    const it = await TBE.library.savePreset(app, [cl.id]);
    const n0 = app.store.project.elements.length, g0 = app.store.project.elements.filter(e => e.type === 'group').length; app.sel.set('element', [cl.id]);
    await TBE.library.insert(app, it); await TBE.library.insert(app, it);
    const q = app.store.project, groups = q.elements.filter(e => e.type === 'group' && e.name === 'Incident cluster');
    return { saved: it.elements.length, added: q.elements.length - n0, groups: q.elements.filter(e => e.type === 'group').length - g0, members: groups.map(g => q.elements.filter(e => e.groupId === g.id).length), mapParent: groups.slice(1).every(g => q.elements.filter(e => e.groupId === g.id).every(m => TBE.schema.find(q, m.parentId).type === 'map')) };
  });
  check('2g. element preset (group with members): saved, inserted twice as independent groups, still attached to the map', pre.saved === 3 && pre.added === 6 && pre.groups === 2 && pre.members.every(m => m === 2) && pre.mapParent, pre);
  check('no page errors', errs.length === 0, errs.slice(0, 5));
  await ctx.close(); done();
})();
