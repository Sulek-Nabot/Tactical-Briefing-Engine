// Upgrade: a project the 0.4.0 app autosaved (and its package) opens in 1.0 with nothing lost
const __T = require('../lib/common');
const { check, done, hook } = __T;
const fs = require('fs'), path = require('path');
const prof = __T.tmp('profile-upgrade-' + Date.now());
const snap = () => { const p = TBE.app.store.project; return {
  id: p.id, name: p.name, version: p.version, media: Object.keys(p.media).sort(),
  elements: p.elements.map(e => [e.id, e.type, e.name, e.parentId, e.x, e.y, e.w, e.h, e.groupId || null, JSON.stringify(e.fx || {})]),
  takes: p.takes.map(t => [t.id, t.name, t.events.map(e => [e.id, +e.t.toFixed(4), e.a, e.target || '', JSON.stringify(e.p || {}), e.d == null ? null : e.d])]),
  speakers: p.speakers.map(s => [s.id, s.name, JSON.stringify(s.look || {})]), cues: p.deck.cues.map(c => [c.id, c.label, c.key, JSON.stringify(c.actions)]),
  clips: p.audio.clips.map(c => [c.id, c.start, c.in, c.out, c.gain, c.speakerId]), presets: p.camera.presets.map(c => [c.id, c.name, JSON.stringify(c.pose)]), focus: JSON.stringify(p.focus), effects: JSON.stringify(p.effects) }; };
(async () => {
  /* the real 0.4.0 app makes and autosaves a project */
  let ctx = await __T.chromium.launchPersistentContext(prof, { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: __T.ARGS });
  let page = ctx.pages()[0] || await ctx.newPage(), errs = []; hook(page, errs);
  await page.goto(__T.oldApp('0.4.0') + 'index.html'); await __T.ready(page);
  const v0 = await page.evaluate(() => TBE.VERSION);
  await page.evaluate(() => {
    const app = TBE.app, S = TBE.schema;
    app.store.commit('upgrade test', p => {
      p.name = 'Made with 0.4.0'; const m = p.elements.filter(e => e.type === 'marker')[0]; m.x += 37; m.y -= 11;
      S.activeTake(p).events.push(S.newEvent(7.25, 'fx', null, { kind: 'glitch', amount: 0.7 }, 0.8));
      p.speakers[0].look = Object.assign({}, p.speakers[0].look, { accent: '#123456' });
    });
  });
  await page.waitForTimeout(1500);
  const before = await page.evaluate(snap);
  page.on('download', d => d.saveAs(__T.out('phase8/upgrade-0.4.0.tbe.zip')));
  await page.click('#leftTabs button[data-tab=project]'); await page.waitForTimeout(300);
  await page.click('text=Export package (.zip)'); await page.waitForTimeout(3000);
  await ctx.close();
  /* the 1.0 app opens the same browser profile */
  ctx = await __T.chromium.launchPersistentContext(prof, { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: __T.ARGS });
  page = ctx.pages()[0] || await ctx.newPage(); const errs2 = []; hook(page, errs2);
  await page.goto(__T.APP + 'index.html'); await __T.ready(page);
  const after = await page.evaluate(snap), v1 = await page.evaluate(() => TBE.VERSION);
  const modal = await page.evaluate(() => !!document.querySelector('.modal'));
  check('0.4.0 app made the project (' + v0 + ')', /^0\.4/.test(v0) && before.name === 'Made with 0.4.0', v0);
  check('1.0 opens the project the 0.4.0 app autosaved, without asking anything', /^1\.\d+\.\d+$/.test(v1) && after.id === before.id && after.name === before.name && !modal, { v1, modal });
  ['elements', 'takes', 'speakers', 'cues', 'clips', 'presets', 'media', 'focus', 'effects'].forEach(k => check('  ... ' + k + ' unchanged', JSON.stringify(after[k]) === JSON.stringify(before[k]), JSON.stringify(after[k]) === JSON.stringify(before[k]) ? undefined : { before: JSON.stringify(before[k]).slice(0, 300), after: JSON.stringify(after[k]).slice(0, 300) }));
  /* the 0.4.0 package imports into 1.0 as an "(imported)" copy */
  const fc = page.waitForEvent('filechooser');
  await page.evaluate(() => { TBE.app.pickFiles('.zip', false).then(f => { if (f[0]) TBE.app.importProjectFile(f[0]); }); });
  await (await fc).setFiles(__T.out('phase8/upgrade-0.4.0.tbe.zip')); await page.waitForTimeout(3000);
  const imp = await page.evaluate(snap);
  check('the 0.4.0 package imports into 1.0 with the same content (as a separate copy)', imp.id !== before.id && JSON.stringify(imp.elements) === JSON.stringify(before.elements) && JSON.stringify(imp.takes) === JSON.stringify(before.takes) && JSON.stringify(imp.speakers) === JSON.stringify(before.speakers), { id: imp.id, name: imp.name });
  const list = await page.evaluate(() => TBE.Storage.listProjects().then(l => l.map(x => x.name)));
  check('both projects are in the browser (nothing overwritten)', list.filter(n => /Made with 0\.4\.0/.test(n)).length === 2, list);
  check('no page errors (0.4.0 and 1.0)', errs.length === 0 && errs2.length === 0, errs.concat(errs2));
  await ctx.close(); done();
})();
