const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  const rc = await P(() => { const c = document.querySelector('canvas.tl-ruler').getBoundingClientRect(), tl = TBE.app.timeline; const x = t => c.left + t * tl.pps - tl.scroll.scrollLeft; return { y: c.top + c.height / 2, x2: x(2), x4: x(4) }; });
  await page.keyboard.down('Shift'); await page.mouse.move(rc.x2, rc.y); await page.mouse.down(); await page.mouse.move(rc.x4, rc.y, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Shift');
  await sleep(500);
  const lp = await P(() => Object.assign({}, TBE.app.transport.loop));
  check('Shift+drag on the ruler sets a frame-snapped loop range and switches Loop on', lp.on && Math.abs(lp.a - 2) < 0.05 && Math.abs(lp.b - 4) < 0.05, lp);
  check('Loop checkbox shows it', await P(() => [...document.querySelectorAll('#tlBar label')].some(l => /Loop/.test(l.textContent) && l.querySelector('input').checked)));
  await P(() => { TBE.app.transport.seek(3.5); TBE.app.transport.play(); });
  let wrapped = false;
  for (let i = 0; i < 30; i++) { await sleep(100); const t = await P(() => TBE.app.transport.now()); if (t < 3) { wrapped = true; break; } }
  await P(() => TBE.app.transport.pause());
  check('playback jumps back to the loop start at the loop end', wrapped);
  await P(() => { const cb = [...document.querySelectorAll('#tlBar label')].find(l => /Loop/.test(l.textContent)).querySelector('input'); cb.checked = false; cb.dispatchEvent(new Event('change')); });
  check('unticking Loop switches it off', !(await P(() => TBE.app.transport.loop.on)));
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
