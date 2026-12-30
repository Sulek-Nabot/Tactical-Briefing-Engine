const __T = require('../lib/common');
const { launch, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await launch();
  const r = await page.evaluate(async () => {
    const app = TBE.app, p = app.store.project, comms = p.elements.filter(e => e.type === 'comms')[0];
    const E = new TBE.Evaluator(), evs = TBE.schema.activeTake(p).events;
    // find the speaker changes
    const changes = [];
    let last = null;
    for (let t = 0; t < 31; t += 1 / 30) { const s = E.state(p, evs, t).speakers[comms.id]; if (s.speaker !== last) { changes.push({ t: +t.toFixed(3), from: last, to: s.speaker }); last = s.speaker; } }
    const out = [];
    for (const c of changes) {
      const seq = [];
      for (const dt of [-0.05, 0.02, 0.12, 0.25, 0.4, 0.7]) {
        const t = c.t + dt; app.transport.seek(t); app.preview.frame(p, evs, t, null, { playing: false });
        const n = app.preview.R.nodes[comms.id];
        const bg = n.bg, d = n.dom;
        seq.push({ dt, bgW: bg.offsetWidth, bgH: bg.offsetHeight, bgX: bg.offsetLeft, bgY: bg.offsetTop, domW: d.offsetWidth, domH: d.offsetHeight, clip: d.style.clipPath });
      }
      out.push({ c, seq });
    }
    return out;
  });
  r.forEach(x => console.log(JSON.stringify(x.c), '\n  ' + x.seq.map(s => s.dt + ': bg ' + s.bgW + 'x' + s.bgH + ' dom ' + s.domW + 'x' + s.domH + (s.clip ? ' clip' : '')).join('\n  ')));
  // a change with a size difference must have an intermediate bg size
  const sized = r.filter(x => x.seq[0].domW > 0 && (x.seq[0].domW !== x.seq[5].domW || x.seq[0].domH !== x.seq[5].domH));
  check('at least one speaker change changes the panel size', sized.length > 0, sized.length);
  sized.forEach(x => {
    const a = x.seq[0], m = x.seq[2], b = x.seq[5];
    const between = (v, p, q) => v > Math.min(p, q) + 1 && v < Math.max(p, q) - 1;
    check('morph ' + x.c.from + ' -> ' + x.c.to + ' passes through an intermediate frame size', between(m.bgW, a.bgW, b.bgW) || between(m.bgH, a.bgH, b.bgH), { a: [a.bgW, a.bgH], m: [m.bgW, m.bgH], b: [b.bgW, b.bgH] });
    check('morph ends exactly at the new size with no clip', b.bgW === b.domW && b.bgH === b.domH && !b.clip, b);
  });
  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
