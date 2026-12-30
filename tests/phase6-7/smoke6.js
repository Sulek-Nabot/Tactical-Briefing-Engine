const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await open();
  const r = await page.evaluate(() => {
    const app = TBE.app, p = app.store.project;
    const tabs = ['layers','media','audio','speakers','camera','export','project'];
    const out = {};
    tabs.forEach(t => { try { app.panels.show(t); out[t] = document.getElementById('leftBody') ? 1 : 1; } catch (e) { out[t] = e.message; } });
    // select each element type and render inspector
    const errs2 = [];
    p.elements.forEach(el => { try { app.sel.set('element', [el.id]); app.inspector.render(); } catch (e) { errs2.push(el.type + ': ' + e.message); } });
    // events
    S = TBE.schema;
    try { app.sel.set('event', [S.activeTake(p).events[0].id]); app.inspector.render(); } catch (e) { errs2.push('event: ' + e.message); }
    try { if (p.deck.cues[0]) { app.sel.set('cue', [p.deck.cues[0].id]); app.inspector.render(); } } catch (e) { errs2.push('cue: ' + e.message); }
    app.sel.clear(); app.inspector.render();
    app.timeline.render();
    return { out, errs2, version: TBE.VERSION, schemaV: p.version };
  });
  console.log(JSON.stringify(r));
  await page.waitForTimeout(1500);
  check('no errors', errs.length === 0, errs.slice(0, 5));
  await ctx.close(); done();
})();
