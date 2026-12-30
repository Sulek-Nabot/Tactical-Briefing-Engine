const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  await P(() => TBE.app.loadDemo()); await page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.type === 'link'), null, { timeout: 20000 });
  await page.waitForFunction(() => TBE.audio.peekAnalysis('demo_dialogue_v1'), null, { timeout: 20000 });
  await P(() => { document.getElementById('optGhost').checked = false; TBE.app.sel.clear(); });
  const shots = [[4.2, 'jane'], [9.0, 'lisbon'], [10.0, 'focus-objective'], [13.8, 'spotlight-still'], [15.4, 'lost'], [17.7, 'cho'], [19.0, 'keyframe-glide'], [16.95, 'pre-cho'], [7.95, 'crossfade-mid']];
  const res = {};
  for (const [t, n] of shots) {
    await P(t => TBE.app.transport.seek(t), t); await sleep(900);
    const info = await P(() => { const n = Object.values(TBE.app.preview.R.nodes).find(x => x.type === 'comms'), d = n.dom; return { cls: d.className, w: d.style.width, h: d.style.height, name: n.name.textContent, badge: n.badgeTxt.textContent, accent: d.style.getPropertyValue('--accent'), font: n.name.style.fontFamily }; });
    res[n] = info;
    await page.locator('#previewHost').screenshot({ path: __T.out('phase3-5/look-' + n + '.png') });
  }
  console.log(JSON.stringify(res, null, 1));
  check('Jane: expanded, amber accent, TRANSMITTING (event over ANALYZING default)', /lay-expanded/.test(res.jane.cls) && res.jane.accent === '#d9a441' && res.jane.badge === 'TRANSMITTING');
  check('Lisbon: compact 620x150 in the same panel, blue accent, CONNECTED', /lay-compact/.test(res.lisbon.cls) && res.lisbon.w === '620px' && res.lisbon.h === '150px' && res.lisbon.accent === '#4f8fd6' && res.lisbon.badge === 'CONNECTED');
  check('Cho: minimal, green accent, IN PURSUIT', /lay-minimal/.test(res.cho.cls) && res.cho.accent === '#5fae6e' && res.cho.badge === 'IN PURSUIT');
  check('Jane later: SIGNAL LOST + static', res.lost.badge === 'SIGNAL LOST' && /lost/.test(res.lost.cls));
  check('only ONE comms panel in the project', await P(() => TBE.app.store.project.elements.filter(e => e.type === 'comms').length === 1));
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
