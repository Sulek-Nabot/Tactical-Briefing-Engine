const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  await page.waitForFunction(() => TBE.audio.peekAnalysis('demo_dialogue_v1'), null, { timeout: 20000 });
  await P(() => { document.getElementById('optGhost').checked = false; TBE.app.sel.clear(); });
  const hashAt = async t => { await P(t => TBE.app.transport.seek(t), t); await sleep(1200); return P(() => { const c = document.querySelector('#previewHost .tbe-comms-wave'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 3) h = (h * 31 + d[i]) | 0; return c.width + 'x' + c.height + ':' + h; }); };
  const out = [];
  for (const [a, b] of [[4.2, 3.6], [4.2, 9.0], [9.0, 18.0], [13.9, 4.2]]) { const h1 = await hashAt(a), h2 = await hashAt(b), h3 = await hashAt(a); out.push([a, b, h1 === h3, h1 !== h2]); }
  check('waveform: the same time always gives the same picture (also after jumping between speakers / layouts)', out.every(o => o[2]), out);
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
