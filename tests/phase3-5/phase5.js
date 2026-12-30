const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  // a clean test take on the demo: map scene visible, flat camera
  const ids = await P(() => {
    const app = TBE.app, S = TBE.schema, p = app.store.project;
    const map = p.elements.find(e => e.type === 'map'), still = p.elements.find(e => e.name === 'Surveillance still'), obj = p.elements.find(e => e.name === 'Objective (residence)'), route = p.elements.find(e => e.type === 'arrow');
    const mk = (type, over) => { const el = S.newElement(type, Object.assign({ parentId: map.id, startVisible: false }, over)); return el; };
    const shapes = ['rect', 'ellipse', 'brackets', 'poly'].map((sh, i) => mk('outline', { name: 'OL ' + sh, shape: sh, x: 300 + i * 420, y: 300, w: 300, h: 200 }));
    const route2 = mk('arrow', { name: 'Route B', points: [[300, 1000], [700, 900], [1100, 1000]], color: '#6ea8ff', headStart: true, anim: { in: { type: 'draw', dur: 2 }, out: { type: 'fade', dur: 0.3 } } });
    const markers = ['circle', 'target', 'crosshair', 'pin', 'square', 'zone', 'warning', 'number', 'dot'].map((sh, i) => mk('marker', { name: 'MK ' + sh, shape: sh, x: 250 + i * 200, y: 1250, radius: 40, label: sh.toUpperCase(), pulse: { on: sh === 'target', speed: 1, intensity: 0.8 } }));
    const link = S.newElement('link', { name: 'Link still→objective', parentId: map.parentId, startVisible: false, from: { id: still.id, x: 0, y: 0, anchor: 'auto' }, to: { id: obj.id, x: 0, y: 0, anchor: 'auto' } });
    app.store.commit('phase5 setup', pp => {
      pp.elements.push.apply(pp.elements, shapes.concat([route2], markers, [link]));
      const ev = [S.newEvent(0, 'show', map.parentId), S.newEvent(0, 'show', still.id), S.newEvent(0, 'show', obj.id)];
      shapes.forEach((o, i) => ev.push(S.newEvent(1 + i * 0.2, 'show', o.id)));
      ev.push(S.newEvent(2, 'show', route.id), S.newEvent(5, 'show', route2.id), S.newEvent(6, 'show', link.id), S.newEvent(9, 'hide', still.id));
      markers.forEach((m, i) => ev.push(S.newEvent(1 + i * 0.1, 'show', m.id)));
      const tk = S.newTake('Phase 5 test', ev); pp.takes.push(tk); pp.activeTakeId = tk.id;
    });
    return { map: map.id, still: still.id, obj: obj.id, route: route.id, route2: route2.id, link: link.id, shapes: shapes.map(s => s.id), markers: markers.map(m => m.id) };
  });
  const at = async t => { await P(t => TBE.app.transport.seek(t), t); await sleep(700); };
  const R = fn => P(fn, ids);

  /* outlines: every shape draws with its draw animation */
  await at(1.3);
  const ol1 = await R(ids => ids.shapes.map(id => { const n = TBE.app.preview.R.nodes[id]; return n && n.dom.style.display !== 'none' ? +n.mpath.getAttribute('stroke-dashoffset') : null; }));
  await at(3);
  const ol2 = await R(ids => ids.shapes.map(id => { const n = TBE.app.preview.R.nodes[id]; return { off: +n.mpath.getAttribute('stroke-dashoffset'), d: n.line.getAttribute('d').slice(0, 12) }; }));
  check('rect / ellipse / brackets / polygon outlines all draw (part-drawn at 1.3 s, complete at 3 s)', ol1[0] > 0 && ol1[0] < 1 && ol2.every(o => o.off === 0 && o.d.length > 4), { ol1, ol2: ol2.map(o => o.d) });

  /* outline resize: only its size changes, polygon reshapes with it */
  const rs = await R(ids => { const app = TBE.app, S = TBE.schema, id = ids.shapes[3]; const a = S.find(app.store.project, id); const b0 = { x: a.x, w: a.w, pts: JSON.stringify(a.points) };
    app.store.commit('resize poly', pp => { S.find(pp, id).w = 450; }); const b = S.find(app.store.project, id); return { same: b.x === b0.x && JSON.stringify(b.points) === b0.pts, w: b.w }; });
  check('outline resize changes the box, polygon points stay relative (reshape with it)', rs.same && rs.w === 450, rs);

  /* annotations stay on the same map spot when the map moves / scales / rotates */
  const att = await R(async ids => {
    const app = TBE.app, S = TBE.schema, R = app.preview.R, wait = ms => new Promise(r => setTimeout(r, ms));
    const spot = () => { const m = S.find(app.store.project, ids.markers[0]), map = S.find(app.store.project, ids.map); const M = R.matrixOf(map); const q = TBE.camera.project(M, m.x, m.y, 0); const r = R.nodes[m.id].svg.getBoundingClientRect(), host = R.el.getBoundingClientRect(); return { want: [q.x, q.y], got: [(r.left + r.width / 2 - host.left) / R.scale, (r.top + r.height / 2 - host.top) / R.scale] }; };
    const before = spot();
    app.store.commit('move map', pp => { const m = S.find(pp, ids.map); m.x += 150; m.y -= 80; m.scale = 1.1; m.rot = 12; });
    await wait(800);
    const after = spot();
    return { before, after, mapOnly: S.find(app.store.project, ids.markers[0]).x === 250 };
  });
  const dist = o => Math.hypot(o.want[0] - o.got[0], o.want[1] - o.got[1]);
  check('a marker stays on the same picture spot when the map is moved, scaled and rotated (its own x/y unchanged)', dist(att.before) < 3 && dist(att.after) < 3 && att.mapOnly && Math.hypot(att.after.got[0] - att.before.got[0], att.after.got[1] - att.before.got[1]) > 50, { b: dist(att.before).toFixed(2), a: dist(att.after).toFixed(2) });

  /* routes: independent timing + drawing speed */
  await at(5.5);
  const rt = await R(ids => { const R = TBE.app.preview.R, a = R.nodes[ids.route], b = R.nodes[ids.route2]; const off = n => +n.mpath.getAttribute('stroke-dashoffset'); return { a: off(a), b: off(b), bLen: b.geo.len, head2: b.head2.style.display !== 'none' }; });
  check('two routes draw at their own times: route A complete, route B (2 s draw) part-drawn at 5.5 s', rt.a < 0.5 && rt.b > rt.bLen * 0.5 && rt.b < rt.bLen, rt);
  check('route B has a head at both ends (direction both)', rt.head2, rt);

  /* markers: every shape renders, the target pulses */
  await at(4);
  const mk = await R(ids => ids.markers.map(id => { const n = TBE.app.preview.R.nodes[id]; return n && n.dom.style.display !== 'none' && n.svg.childNodes.length > 0; }));
  const pulse = await R(async ids => { const n = TBE.app.preview.R.nodes[ids.markers[1]]; const r1 = n.pulses[0].getAttribute('r'); TBE.app.transport.seek(4.3); await new Promise(r => setTimeout(r, 600)); return [r1, n.pulses[0].getAttribute('r')]; });
  check('all 9 marker shapes render (circle, target, crosshair, pin, square, zone, warning, number, location dot)', mk.every(Boolean), mk);
  check('pulsating target pulses (ring radius changes over time)', pulse[0] !== pulse[1], pulse);

  /* connection: ends follow the linked elements; hidden with them */
  await at(7.5);
  const ln1 = await R(ids => JSON.parse(JSON.stringify(TBE.app.preview.R.nodes[ids.link].ends)));
  await R(ids => TBE.app.store.commit('move still', pp => { TBE.schema.find(pp, ids.still).y += 200; }));
  await at(7.6);
  const ln2 = await R(ids => JSON.parse(JSON.stringify(TBE.app.preview.R.nodes[ids.link].ends)));
  check('connection end follows the element it is attached to', Math.abs(ln2.a.y - ln1.a.y) > 40 && Math.abs(ln2.b.x - ln1.b.x) < 30, { ln1, ln2 });
  await page.uncheck('#optGhost');          // the editor's ghost view keeps hidden things visible on purpose
  await at(9.8);
  const lnHid = await R(ids => +TBE.app.preview.R.nodes[ids.link].dom.style.opacity);
  check('connection fades out when an element it connects is hidden', lnHid < 0.05, lnHid);

  /* deleting an attached element keeps the connection with a free end at the last place */
  const del = await R(ids => { const app = TBE.app; app.sel.set('element', [ids.obj]); app.deleteSelection({ confirmed: true });   /* 1.0 asks first when other takes lose events - confirmed here */ const l = TBE.schema.find(app.store.project, ids.link); return l ? { id: l.to.id, x: l.to.x, y: l.to.y } : null; });
  check('deleting a connected element leaves a free end at its last position', del && del.id === null && del.x !== 0, del);

  /* universal rule spot-check: duplicate, disable, opacity, rotation of an outline */
  const uni = await R(ids => { const app = TBE.app, S = TBE.schema; app.sel.set('element', [ids.shapes[0]]); app.duplicateSelection(); const dup = S.find(app.store.project, app.sel.first());
    app.store.commit('tweak', pp => { const d = S.find(pp, dup.id); d.rot = 25; d.opacity = 0.5; d.color = '#00ff00'; d.enabled = false; });
    const d = S.find(app.store.project, dup.id), o = S.find(app.store.project, ids.shapes[0]); return { dup: dup.id !== ids.shapes[0], indep: o.rot === 0 && o.color !== '#00ff00' && o.enabled !== false, d: [d.rot, d.opacity, d.color, d.enabled] }; });
  check('duplicated outline is independent (rotation, opacity, colour, enabled)', uni.dup && uni.indep, uni);
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
