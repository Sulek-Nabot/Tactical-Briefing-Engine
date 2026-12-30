const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  check('boots, version', await P(() => TBE.VERSION), await P(() => TBE.VERSION));
  // add outline into the map, a connection between two elements
  const ids = await P(() => {
    const app = TBE.app, p = app.store.project, S = TBE.schema;
    const map = p.elements.find(e => e.type === 'map'), still = p.elements.find(e => e.name === 'Surveillance still'), obj = p.elements.find(e => e.name.startsWith('Objective'));
    app.sel.set('element', [map.id]);
    const o = app.addElement('outline');
    app.sel.set('element', [still.id, obj.id]);
    const l = app.addElement('link');
    return { o: o.id, oParent: TBE.schema.find(app.store.project, o.id).parentId === map.id, l: l.id, lFrom: l.from.id === still.id, lTo: l.to.id === obj.id };
  });
  check('outline goes into the selected map', ids.oParent);
  check('connection attaches to the two selected elements', ids.lFrom && ids.lTo);
  await sleep(300);
  // events: focus, shake, keyframe, status with custom text
  await P(() => {
    const app = TBE.app, p = app.store.project, S = TBE.schema, still = p.elements.find(e => e.name === 'Surveillance still');
    app.store.commit('test events', pp => {
      const tk = S.activeTake(pp);
      tk.events.push(S.newEvent(3, 'focus', still.id, {}, 0.5), S.newEvent(5, 'unfocus', null, {}, 0.5), S.newEvent(4, 'shake', null, { amount: 20, freq: 8 }, 1));
      tk.events.push(S.newEvent(6, 'camera', null, { pose: { x: 1200, y: 500, zoom: 1.6, rx: 20, ry: 0, rz: 5, persp: 1600 }, kf: true }));
      tk.events.push(S.newEvent(9, 'camera', null, { pose: { x: 800, y: 600, zoom: 1, rx: 0, ry: 0, rz: 0, persp: 1800 }, kf: true }, 1.5));
      tk.events.push(S.newEvent(2.7, 'status', null, { speaker: pp.speakers[0].id, status: 'connected', label: 'ANALYZING', color: '#d9a441' }));
    });
  });
  await sleep(200);
  const st = await P(() => {
    const app = TBE.app, E = new TBE.Evaluator(), p = app.store.project, ev = TBE.schema.activeTake(p).events, out = {};
    [2, 3.25, 4, 4.5, 5.25, 6, 7.5, 8, 8.5, 9].forEach(t => { const s = E.state(p, ev, t); out[t] = { f: s.focus ? [s.focus.target ? 1 : 0, +s.focus.level.toFixed(2)] : null, cam: [Math.round(s.camera.x), +s.camera.zoom.toFixed(3)] }; });
    out.status = E.state(p, ev, 3).statuses[p.speakers[0].id];
    return out;
  });
  check('focus fades in, holds, fades out', st[2].f === null && st[3.25].f[1] === 0.5 && st[4.5].f[1] === 1 && st[5.25].f[1] === 0.5, st);
  check('status event carries custom text', st.status.label === 'ANALYZING' && st.status.status === 'connected', st.status);
  // render frames through the UI (focus layer, outline, link draw)
  for (const t of [3.4, 4.3, 6.5, 8.6, 12.5]) { await P(t => TBE.app.transport.seek(t), t); await sleep(120); }
  const vis = await P(() => { const R = TBE.app.preview.R; return { focus: R.focusEl.style.display, link: !!document.querySelector('.tbe-link'), outline: !!document.querySelector('.tbe-outline'), ends: !!(Object.values(R.nodes).find(n => n.type === 'link') || {}).ends }; });
  check('renderer: outline + connection nodes exist, connection ends computed', vis.link && vis.outline && vis.ends, vis);
  await P(() => TBE.app.transport.seek(4)); await sleep(150);
  check('focus layer visible during focus', await P(() => TBE.app.preview.R.focusEl.style.display !== 'none' && TBE.app.preview.R.focusSvg.innerHTML.length > 100));
  // inspector panels render for every kind
  const kinds = await P(() => {
    const app = TBE.app, p = app.store.project, out = [];
    const tryIt = (kind, id) => { try { app.sel.set(kind, [id]); app.inspector.render(); out.push(kind + ':' + document.getElementById('inspector').children.length); } catch (e) { out.push(kind + ':ERR ' + e.message); } };
    p.elements.forEach(e => tryIt('element', e.id));
    p.speakers.forEach(s => tryIt('speaker', s.id));
    TBE.schema.activeTake(p).events.forEach(e => tryIt('event', e.id));
    p.deck.cues.forEach(c => tryIt('cue', c.id));
    app.sel.clear(); app.inspector.render(); out.push('project:' + document.getElementById('inspector').children.length);
    return out.filter(x => /ERR|:0$/.test(x));
  });
  check('inspector renders every element / speaker / event / cue / project without errors', !kinds.length, kinds);
  await P(() => TBE.app.timeline.render()); await sleep(100);
  check('timeline shows keyframe chips + focus lane', await P(() => document.querySelectorAll('.tl-ev.kf').length >= 2 && document.querySelectorAll('.tl-ev.focus').length >= 1));
  check('no page errors', !errs.length, errs);
  await page.screenshot({ path: __T.out('phase3-5/smoke.png') });
  await ctx.close(); done();
})();
