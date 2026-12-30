const __T = require('../lib/common');
const { open, check, done, APP } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  const st = await ctx.newPage(); await st.setViewportSize({ width: 1920, height: 1080 });
  await st.goto(APP + 'stage.html?obs');
  await st.waitForFunction(() => window.TBE_STAGE && TBE_STAGE.R && TBE_STAGE.R.project, null, { timeout: 20000 });
  await page.bringToFront();
  const res = [];
  for (const t of [12.0, 18.5, 19.7, 20.5]) {
    await P(t => { TBE.app.transport.seek(t); TBE.app.sendClock(); }, t); await sleep(1500);
    const a = await P(() => { const c = TBE.app.preview.lastState.camera; return [c.x, c.y, c.zoom, c.rx, c.ry, c.rz].map(v => +v.toFixed(3)); });
    const b = await st.evaluate(() => { const c = TBE_STAGE.R.lastCam; return [c.x, c.y, c.zoom, c.rx, c.ry, c.rz].map(v => +v.toFixed(3)); });
    const ov = await P(() => !!TBE.app.preview.cameraOverride);
    res.push({ t, panel: a, stage: b, same: JSON.stringify(a) === JSON.stringify(b), ov });
  }
  check('panel preview and stage window show the same camera at the same time', res.every(r => r.same), res);
  await ctx.close(); done();
})();
