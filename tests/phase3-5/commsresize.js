const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  const handles = () => P(() => { const out = {}; document.querySelectorAll('#previewHost [data-handle]').forEach(n => { const k = n.getAttribute('data-handle'); const r = n.getBoundingClientRect(); out[(n.tagName === 'line' ? 'zone:' : '') + k] = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); return out; });
  const drag = async (a, dx, dy) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(a.x + dx * i / 8, a.y + dy * i / 8); await page.mouse.up(); await sleep(900); };
  const info = () => P(() => { const p = TBE.app.store.project, c = p.elements.find(e => e.type === 'comms'), n = TBE.app.preview.R.nodes[c.id], lis = p.speakers.find(s => s.callsign === 'LISBON'), dom = n.dom.getBoundingClientRect(), sel = document.querySelector('#previewHost svg .ov-sel'), sb = sel ? sel.getBoundingClientRect() : null;
    return { el: { x: c.x, y: c.y, w: c.w, h: c.h }, look: { w: lis.look.w, h: lis.look.h }, eff: n.effBox, own: n.ownSize, dom: [Math.round(dom.left), Math.round(dom.top), Math.round(dom.width), Math.round(dom.height)], sel: sb ? [Math.round(sb.left), Math.round(sb.top), Math.round(sb.width), Math.round(sb.height)] : null }; });
  const commsId = await P(() => TBE.app.store.project.elements.find(e => e.type === 'comms').id);
  // Lisbon speaks 7.8 - 10.9 in the demo (own compact size 620 x 150)
  await P(() => { TBE.app.transport.seek(9.0); });
  await sleep(300);
  await P(id => TBE.app.sel.set('element', [id]), commsId); await sleep(1000);
  let a = await info(), H = await handles();
  const near = (u, v) => u && v && u.every((x, i) => Math.abs(x - v[i]) <= 3);
  check('selection box = the drawn (Lisbon) box', near(a.sel, a.dom) && a.own, a);
  check('only handles away from the "grow from" corner (bottom-left) are offered', H['rs:tr'] && H['rs:r'] && H['rs:t'] && !H['rs:bl'] && !H['rs:l'] && !H['rs:b'], Object.keys(H));
  await drag(H['rs:r'], 60, 0);
  let b = await info();
  check('dragging the right handle widens LISBON\'s own size, not the shared panel', b.look.w > a.look.w + 40 && b.look.h === a.look.h && b.el.w === a.el.w && b.el.h === a.el.h && b.el.x === a.el.x, { a: [a.look, a.el], b: [b.look, b.el] });
  check('bottom-left corner stayed in place', Math.abs(b.dom[0] - a.dom[0]) <= 1 && Math.abs((b.dom[1] + b.dom[3]) - (a.dom[1] + a.dom[3])) <= 1, { a: a.dom, b: b.dom });
  await page.keyboard.press('Control+z'); await sleep(900);
  let u = await info();
  check('undo restores Lisbon\'s size', u.look.w === a.look.w, u.look);
  // Jane at 4.0 uses the shared size
  await P(() => TBE.app.transport.seek(4.0)); await sleep(300);
  await P(id => TBE.app.sel.set('element', [id]), commsId); await sleep(1000);
  a = await info(); H = await handles();
  check('Jane (shared size): all 8 handles, box = shared size', ['tl','t','tr','r','br','b','bl','l'].every(k => H['rs:' + k]) && !a.own && near(a.sel, a.dom), { own: a.own, keys: Object.keys(H).length });
  await drag(H['rs:r'], 50, 0);
  b = await info();
  check('Jane: resize changes the shared panel width only', b.el.w > a.el.w + 30 && b.look.w === a.look.w, { a: a.el, b: b.el });
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
