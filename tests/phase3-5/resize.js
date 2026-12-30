const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  const still = await P(() => TBE.app.store.project.elements.find(e => e.name === 'Surveillance still').id);
  const mapId = await P(() => TBE.app.store.project.elements.find(e => e.type === 'map').id);
  const get = id => P(id => { const e = TBE.schema.find(TBE.app.store.project, id); return { x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot || 0, s: e.scale || 1 }; }, id);
  const stageToClient = (x, y) => P(([x, y]) => { const R = TBE.app.preview.R, r = R.el.getBoundingClientRect(); return { x: r.left + x * R.scale, y: r.top + y * R.scale }; }, [x, y]);
  const handles = () => P(() => { const out = {}; document.querySelectorAll('#previewHost [data-handle]').forEach(n => { const k = n.getAttribute('data-handle'); if (n.tagName === 'line') { out['zone:' + k] = [+n.getAttribute('x1'), +n.getAttribute('y1'), +n.getAttribute('x2'), +n.getAttribute('y2')]; return; } const b = n.getBoundingClientRect(); out[k] = { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }); return out; });
  const drag = async (a, dx, dy, mods) => { await page.mouse.move(a.x, a.y); for (const m of mods || []) await page.keyboard.down(m); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(a.x + dx * i / 8, a.y + dy * i / 8); await page.mouse.up(); for (const m of mods || []) await page.keyboard.up(m); await sleep(120); };
  const select = async id => { await P(id => TBE.app.sel.set('element', [id]), id); await sleep(150); };
  const map0 = await get(mapId);
  await select(still);
  let H = await handles();
  check('8 resize handles + 4 edge zones + rotation handle', ['tl','t','tr','r','br','b','bl','l'].every(k => H['rs:' + k]) && ['t','r','b','l'].every(k => H['zone:rs:' + k]) && H.rot, Object.keys(H).join(','));
  // 1. body drag moves only
  let a = await get(still), c = await stageToClient(0, 0);
  const mid = { x: (H['rs:tl'].x + H['rs:br'].x) / 2, y: (H['rs:tl'].y + H['rs:br'].y) / 2 };
  await drag(mid, -160, 40);
  let b = await get(still);
  check('1 body drag moves, size unchanged', b.w === a.w && b.h === a.h && (b.x !== a.x || b.y !== a.y), { a, b });
  // 2. right edge zone (25% down the edge, away from the handle) -> width only, left edge fixed
  H = await handles(); a = b;
  const z = H['zone:rs:r'], zp = await stageToClient(z[0] + (z[2] - z[0]) * 0.25 + 4, z[1] + (z[3] - z[1]) * 0.25);
  await drag(zp, 70, 30);
  b = await get(still);
  check('2 right edge: only width changes, left edge anchored', b.w > a.w + 40 && b.h === a.h && b.x === a.x && b.y === a.y, { a, b });
  // 3. bottom handle -> height only
  H = await handles(); a = b;
  await drag(H['rs:b'], -30, 60);
  b = await get(still);
  check('3 bottom edge: only height changes', b.h > a.h + 30 && b.w === a.w && b.x === a.x && b.y === a.y, { a, b });
  // 4. corners
  H = await handles(); a = b;
  await drag(H['rs:br'], 50, 30);
  b = await get(still);
  check('4a bottom-right corner: w + h change, top-left fixed', b.w > a.w && b.h > a.h && b.x === a.x && b.y === a.y, { a, b });
  H = await handles(); a = b;
  await drag(H['rs:tl'], -40, -20);
  b = await get(still);
  check('4b top-left corner: resizes about the opposite corner', b.w > a.w && b.h > a.h && Math.abs((b.x + b.w) - (a.x + a.w)) <= 1 && Math.abs((b.y + b.h) - (a.y + a.h)) <= 1, { a, b });
  // Shift = proportional
  H = await handles(); a = b;
  await drag(H['rs:br'], 80, 0, ['Shift']);
  b = await get(still);
  check('Shift on a corner keeps the ratio', Math.abs(b.w / b.h - a.w / a.h) < 0.02 && b.w > a.w, { a, b });
  // 5. with a zoomed + rotated + tilted camera
  await P(id => TBE.app.store.commit('reset', p => { Object.assign(TBE.schema.find(p, id), { x: 1100, y: 160, w: 560, h: 470 }); }), still);
  await P(() => TBE.app.preview.setCameraOverride({ x: 1380, y: 420, zoom: 1.15, rx: 28, ry: -18, rz: 14, persp: 1500 }));
  await sleep(250);
  H = await handles(); a = await get(still);
  await drag(H['rs:r'], 60, 25);
  b = await get(still);
  check('5a tilted / rotated camera: right edge changes width only', b.w > a.w + 15 && b.h === a.h && b.x === a.x && b.y === a.y, { a, b });
  H = await handles(); a = b;
  const mid2 = { x: (H['rs:tl'].x + H['rs:br'].x) / 2, y: (H['rs:tl'].y + H['rs:br'].y) / 2 };
  await drag(mid2, 40, 30);
  b = await get(still);
  check('5b tilted camera: body drag moves only', b.w === a.w && b.h === a.h && (b.x !== a.x || b.y !== a.y), { a, b });
  // rotated element: opposite edge midpoint stays put
  await P(id => TBE.app.store.commit('rot', p => { TBE.schema.find(p, id).rot = 30; }), still); await sleep(200);
  a = await get(still);
  
  const leftMid = (e) => { const r = e.rot * Math.PI / 180, cx = e.x + e.w / 2, cy = e.y + e.h / 2, dx = -e.w / 2; return { x: cx + Math.cos(r) * dx, y: cy + Math.sin(r) * dx }; };
  H = await handles();
  await drag(H['rs:r'], 50, 20);
  b = await get(still);
  const la = leftMid(a), lb = leftMid(b);
  check('5c rotated element: width changes, the left edge stays where it was', b.w > a.w && b.h === a.h && Math.hypot(la.x - lb.x, la.y - lb.y) < 1.5, { la, lb });
  await P(() => TBE.app.preview.setCameraOverride(null)); await sleep(200);
  await P(id => TBE.app.store.commit('rot0', p => { TBE.schema.find(p, id).rot = 0; }), still);
  // 6. map never moved
  const map1 = await get(mapId);
  check('6 map never moved', JSON.stringify(map0) === JSON.stringify(map1), map1);
  // first press on an unselected map only selects it
  await P(() => TBE.app.sel.clear()); await sleep(100);
  await P(id => TBE.app.store.commit('hide still', p => { TBE.schema.find(p, id).enabled = false; }), still); await sleep(150);
  const mp = await stageToClient(1700, 950);
  await drag(mp, 80, 50);
  const map2 = await get(mapId), selNow = await P(() => TBE.app.sel.ids.slice());
  check('6b first drag on an unselected map selects it but does not move it', JSON.stringify(map2) === JSON.stringify(map0) && selNow[0] === mapId, selNow);
  // map resize by scale (camera zoomed out so the map corners are on screen)
  await P(() => TBE.app.preview.setCameraOverride({ x: 1300, y: 800, zoom: 0.45, rx: 0, ry: 0, rz: 0, persp: 1800 })); await sleep(250);
  H = await handles();
  const m0 = await get(mapId);
  await drag(H['rs:br'], -60, -40);
  const m1 = await get(mapId);
  check('Map handles change scale (w/h stay the picture size)', m1.w === m0.w && m1.h === m0.h && m1.s < m0.s, { m0, m1 });
  // 7. undo / redo
  await P(() => TBE.app.store.undo()); await sleep(100);
  const m2 = await get(mapId);
  check('7 undo restores the map scale', m2.s === m0.s, m2);
  await P(() => TBE.app.store.redo()); await sleep(100);
  check('7 redo re-applies it', (await get(mapId)).s === m1.s);
  check('modes back to idle', await P(() => TBE.app.preview.mode) === 'idle');
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
