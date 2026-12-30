const __T = require('../lib/common');
const { open, check, done, APP } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);

  /* ---- 1. keyframe interpolation: arrive exactly, glide smoothly, no jumps ---- */
  const kf = await P(() => {
    const app = TBE.app, S = TBE.schema, E = new TBE.Evaluator();
    const A = { x: 1200, y: 500, tz: 0, zoom: 1.6, rx: 20, ry: 0, rz: 5, persp: 1600 }, B = { x: 800, y: 600, tz: 0, zoom: 1, rx: 0, ry: 0, rz: 0, persp: 1800 };
    app.store.commit('kf test', pp => {
      const tk = S.newTake('KF test', [S.newEvent(4, 'camera', null, { pose: A, kf: true }), S.newEvent(8, 'camera', null, { pose: B, kf: true }, 2, 'linear')]);
      pp.takes.push(tk); pp.activeTakeId = tk.id;
    });
    const p = app.store.project, ev = S.activeTake(p).events, cam = t => E.state(p, ev, t).camera;
    const near = (c, q) => ['x', 'y', 'zoom', 'rx', 'rz'].every(k => Math.abs(c[k] - q[k]) < 1e-6);
    let maxStep = 0, prev = cam(0);
    for (let t = 0.02; t <= 10; t += 0.02) { const c = cam(t); maxStep = Math.max(maxStep, Math.abs(c.x - prev.x), Math.abs(c.zoom - prev.zoom) * 400, Math.abs(c.rx - prev.rx)); prev = c; }
    const mid = cam(7);           // the 2nd keyframe has a 2 s transition, linear: 6 -> 8, halfway at 7
    return { atA: near(cam(4), A), holdA: near(cam(5.5), A), atB: near(cam(8), B), after: near(cam(9.5), B), mid: [mid.x, mid.zoom], maxStep: +maxStep.toFixed(3) };
  });
  check('keyframe 1: camera ARRIVES at its view exactly at its time and holds it', kf.atA && kf.holdA, kf);
  check('keyframe 2 (2 s linear transition): halfway at 7 s, exact at 8 s, holds after', kf.atB && kf.after && Math.abs(kf.mid[0] - 1000) < 0.5 && Math.abs(kf.mid[1] - Math.sqrt(1.6)) < 1e-3, kf.mid);   // zoom blends geometrically (even perceived speed)
  check('no jumps while gliding (max change per 20 ms small)', kf.maxStep < 25, kf.maxStep);

  /* ---- 2. keyframe recorded in Director Mode with the P key ---- */
  await P(() => { TBE.app.newTake(); TBE.app.setMode('director'); TBE.app.transport.seek(1); });
  await sleep(300);
  await page.keyboard.press('F8'); await sleep(1300);
  await page.keyboard.press('KeyP'); await sleep(400);
  await page.keyboard.press('End'); await sleep(300);
  const rec = await P(() => { const e = TBE.schema.activeTake(TBE.app.store.project).events.filter(x => x.a === 'camera'); return e.map(x => [+x.t.toFixed(2), !!x.p.kf, x.src, !!x.p.pose]); });
  check('P while recording stores a camera keyframe at the press time', rec.length === 1 && rec[0][1] && rec[0][2] === 'director' && rec[0][3] && rec[0][0] > 1.5 && rec[0][0] < 3.5, rec);
  await P(() => TBE.app.setMode('edit'));

  /* ---- 3. inspector: switching a keyframe to "preset" keeps it a keyframe ---- */
  const kept = await P(async () => {
    const app = TBE.app, ev = TBE.schema.activeTake(app.store.project).events.find(x => x.a === 'camera');
    app.sel.set('event', [ev.id]); app.inspector.render();
    const sel = [...document.querySelectorAll('#inspector select')].find(s => [...s.options].some(o => o.value === 'preset') && [...s.options].some(o => o.value === 'pose'));
    sel.value = 'preset'; sel.dispatchEvent(new Event('change'));
    const e2 = TBE.schema.activeTake(app.store.project).events.find(x => x.id === ev.id);
    return { kf: !!e2.p.kf, preset: !!e2.p.preset };
  });
  check('changing a keyframe to "a camera preset" keeps it a keyframe', kept.kf && kept.preset, kept);

  /* ---- 4. preset aimed at an element follows it ---- */
  const aim = await P(() => {
    const app = TBE.app, S = TBE.schema, E = TBE.Evaluator, p = app.store.project;
    const pr = p.camera.presets.find(c => c.name === 'Surveillance close-up'), still = p.elements.find(e => e.name === 'Surveillance still');
    if (!pr) return { missing: true };
    const v1 = E.presetPose(p, pr);
    app.store.commit('move still', pp => { S.find(pp, still.id).x += 300; });
    const v2 = E.presetPose(app.store.project, app.store.project.camera.presets.find(c => c.id === pr.id));
    // an event that uses the preset ends on the moved view
    app.store.commit('use preset', pp => { const tk = S.newTake('preset test', [S.newEvent(1, 'camera', null, { preset: pr.id }, 1)]); pp.takes.push(tk); pp.activeTakeId = tk.id; });
    const st = new E().state(app.store.project, S.activeTake(app.store.project).events, 3).camera;
    return { dx: +(v2.x - v1.x).toFixed(1), keepsAngle: v2.rx === pr.pose.rx && v2.ry === pr.pose.ry, evX: +st.x.toFixed(1), v2x: +v2.x.toFixed(1) };
  });
  check('preset "Surveillance close-up" aims at the still and follows it when it moves', aim.dx > 250 && aim.keepsAngle && Math.abs(aim.evX - aim.v2x) < 0.01, aim);

  /* ---- 5. focus effects: each one on its own ---- */
  const fxRes = await P(async () => {
    const app = TBE.app, S = TBE.schema, p = app.store.project, still = p.elements.find(e => e.name === 'Surveillance still');
    const off = { dim: { on: false }, spotlight: { on: false }, blur: { on: false }, glow: { on: false }, outline: { on: false }, vignette: { on: false }, zoom: { on: false }, camera: { on: false } };
    const out = {};
    const wait = ms => new Promise(r => setTimeout(r, ms));
    for (const k of ['dim', 'spotlight', 'blur', 'glow', 'outline', 'vignette', 'zoom', 'camera']) {
      const fx = JSON.parse(JSON.stringify(off)); fx[k].on = true;
      app.store.commit('fx ' + k, pp => { const tk = S.newTake('fx ' + k, [S.newEvent(0.2, 'show', still.parentId), S.newEvent(0.2, 'show', still.id), S.newEvent(1, 'focus', still.id, { fx: fx }, 0.3)]); pp.takes.push(tk); pp.activeTakeId = tk.id; });
      app.transport.seek(0.5); await wait(450);
      const n0 = app.preview.R.nodes[still.id].dom.getBoundingClientRect();
      app.transport.seek(2); await wait(700);
      const R = app.preview.R, svg = R.focusSvg.innerHTML, n1 = R.nodes[still.id].dom.getBoundingClientRect();
      const st = new TBE.Evaluator().state(app.store.project, S.activeTake(app.store.project).events, 2);
      out[k] = {
        dim: /mask="url\(#fm/.test(svg), spot: /<ellipse/.test(svg), blur: R.focusBlur.style.display !== 'none' && /blur/.test(R.focusBlur.style.backdropFilter || R.focusBlur.style.webkitBackdropFilter || ''),
        glow: /filter="url\(#fg/.test(svg), outline: /<polygon[^>]*stroke-width="3"/.test(svg), vig: /url\(#fv/.test(svg), grow: +(n1.width / n0.width).toFixed(3), camZoom: +st.camera.zoom.toFixed(2)
      };
    }
    return out;
  });
  const only = (k, flag) => Object.keys(fxRes).every(o => !!fxRes[o][flag] === (o === k));
  check('dim only when "dim" is on', only('dim', 'dim'), fxRes.dim);
  check('spotlight only when "spotlight" is on', only('spotlight', 'spot'), fxRes.spotlight);
  check('blur only when "blur" is on', only('blur', 'blur'), fxRes.blur);
  check('glow only when "glow" is on', only('glow', 'glow'), fxRes.glow);
  check('outline only when "outline" is on', only('outline', 'outline'), fxRes.outline);
  check('vignette only when "vignette" is on', only('vignette', 'vig'), fxRes.vignette);
  check('"enlarge the element" grows the still by ~8 %, the others leave it alone', Math.abs(fxRes.zoom.grow - 1.08) < 0.02 && Object.keys(fxRes).filter(k => k !== 'zoom' && k !== 'camera').every(k => Math.abs(fxRes[k].grow - 1) < 0.01), Object.fromEntries(Object.entries(fxRes).map(([k, v]) => [k, v.grow])));
  check('"move the camera" frames the element, the others keep the camera', fxRes.camera.camZoom > 1.2 && Object.keys(fxRes).filter(k => k !== 'camera').every(k => fxRes[k].camZoom === fxRes.dim.camZoom), Object.fromEntries(Object.entries(fxRes).map(([k, v]) => [k, v.camZoom])));

  /* ---- 6. shake: on top of the camera, deterministic, gone afterwards ---- */
  const sh = await P(() => {
    const S = TBE.schema, E = new TBE.Evaluator(), p = TBE.app.store.project;
    const evs = [S.newEvent(1, 'shake', null, { amount: 20, freq: 9 }, 1)];
    const a = E.state(p, evs, 1.3).camera, b = new TBE.Evaluator().state(p, evs, 1.3).camera, before = E.state(p, [], 1.3).camera, after = E.state(p, evs, 2.2).camera;
    return { moved: Math.abs(a.x - before.x) + Math.abs(a.y - before.y) > 0.5, same: a.x === b.x && a.y === b.y && a.rz === b.rz, back: after.x === before.x && after.y === before.y && after.rz === before.rz };
  });
  check('shake moves the camera during its time, identical on every replay, gone afterwards', sh.moved && sh.same && sh.back, sh);

  /* ---- 7. clean stage window shows the focus + keyframe camera ---- */
  await P(() => { const app = TBE.app; app.store.commit('back to demo take', pp => { pp.activeTakeId = pp.takes[0].id; }); app.transport.seek(13.6); });
  const stage = await ctx.newPage();
  const serr = []; stage.on('pageerror', e => serr.push(e.message));
  await stage.goto(APP + 'stage.html');
  await stage.waitForFunction(() => window.TBE_STAGE && TBE_STAGE.R && TBE_STAGE.R.project, null, { timeout: 20000 });
  await page.bringToFront(); await P(() => { TBE.app.transport.seek(13.6); TBE.app.sendClock(); }); await sleep(1500);
  const sv = await stage.evaluate(() => ({ focus: TBE_STAGE.R.focusEl.style.display !== 'none', spot: /<ellipse/.test(TBE_STAGE.R.focusSvg.innerHTML), overlay: document.querySelectorAll('.ov-handle, .ov-sel').length, cam: TBE_STAGE.R.lastCam.zoom }));
  check('stage window: focus spotlight on the evidence at 13.6 s, no editor handles', sv.focus && sv.spot && sv.overlay === 0, sv);
  check('no page errors (panel + stage)', !errs.length && !serr.length, errs.concat(serr));
  await ctx.close(); done();
})();
