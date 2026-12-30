const __T = require('../lib/common');
const { chromium } = require('playwright');
const { check, done, APP } = require('../lib/common');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const P2 = __T.oldApp('phase2') + 'index.html';
const prof = __T.tmp('profile-integ-') + Date.now();

async function launch(profile, url) {
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] || await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 1, null, { timeout: 30000 });
  await sleep(1500);
  return { ctx, page, errs };
}
const snap = () => { const p = TBE.app.store.project; return {
  name: p.name, version: p.version, media: Object.keys(p.media).length,
  clips: p.audio.clips.map(c => [c.name, c.start, c.in, c.out, c.gain, c.speakerId, c.fadeIn, c.fadeOut]),
  takes: p.takes.map(t => [t.name, t.events.map(e => [+e.t.toFixed(4), e.a, e.target || '', JSON.stringify(e.p || {})])]),
  speakers: p.speakers.map(s => [s.id, s.name, s.role, s.color, s.state]), statuses: (p.statuses || []).map(s => s.id), cues: p.deck.cues.map(c => [c.label, c.key, c.actions.length]),
  elements: p.elements.map(e => [e.id, e.type, e.name, e.x, e.y, e.w, e.h]) }; };

(async () => {
  /* ---- A. the REAL Phase 2 app makes a project (autosave + package) ---- */
  let { ctx, page, errs } = await launch(prof, P2);
  check('Phase 2 app (delivered ZIP) runs', await page.evaluate(() => TBE.VERSION) === '0.2.0 (phase 2)');
  await page.evaluate(() => { const app = TBE.app; app.store.commit('rename', p => { p.name = 'P2 autosave test'; }); TBE.audioEdit.split(app, 4.0); });
  await sleep(1500);
  await page.click('#leftTabs button[data-tab=project]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Export package (.zip)')]);
  await dl.saveAs(__T.out('phase2-genuine.tbe.zip'));
  const p2 = await page.evaluate(snap);
  await page.evaluate(() => TBE.app.saveNow()); await sleep(800);
  check('Phase 2 project prepared (split clip -> 4 clips, version 2)', p2.clips.length === 4 && p2.version === 2, { clips: p2.clips.length, v: p2.version });
  await ctx.close();

  /* ---- B. the new app reopens the Phase 2 AUTOSAVE from the same browser profile ---- */
  ({ ctx, page, errs } = await launch(prof, APP + 'index.html'));
  let p3 = await page.evaluate(snap);
  const migr = await page.evaluate(() => { const p = TBE.app.store.project; return { look: p.speakers.every(s => s.look && typeof s.look === 'object'), focus: !!(p.focus && p.focus.dim && p.focus.zoom), comms: !!document.querySelector('#previewHost .tbe-comms'), status: document.getElementById('statusMsg').textContent }; });
  const sameMinusVersion = (a, b) => JSON.stringify(Object.assign({}, a, { version: 0 })) === JSON.stringify(Object.assign({}, b, { version: 0 }));
  check('new app reopens the Phase 2 autosave: same clips, takes, events, speakers, cues, elements', sameMinusVersion(p2, p3) && p3.name === 'P2 autosave test', { p2: p2.clips.length + '/' + p2.takes[0][1].length, p3: p3.clips.length + '/' + p3.takes[0][1].length });
  check('... migrated to version 4 (speaker looks + focus defaults added), comms drawn', p3.version === 4 && migr.look && migr.focus && migr.comms, migr);
  check('no page errors (reopen)', !errs.length, errs);
  await ctx.close();

  /* ---- C. fresh browser: import the Phase 2 PACKAGE, then a full Phase 3 package round trip ---- */
  ({ ctx, page, errs } = await launch(__T.tmp('profile-integ2-') + Date.now(), APP + 'index.html'));
  await page.click('#leftTabs button[data-tab=project]');
  let fc = page.waitForEvent('filechooser');
  await page.click('text=Import project (.json / .zip)…');
  await (await fc).setFiles(__T.out('phase2-genuine.tbe.zip'));
  await page.waitForFunction(() => TBE.app.store.project.name.indexOf('P2 autosave test') === 0, null, { timeout: 20000 });
  await page.waitForFunction(() => TBE.app.store.project.audio.clips.every(c => TBE.audio.peekAnalysis(c.mediaId)), null, { timeout: 20000 });
  p3 = await page.evaluate(snap);
  check('Phase 2 package imports with every clip, take, event and speaker', sameMinusVersion(p2, Object.assign({}, p3, { name: p2.name })) && p3.version === 4, { clips: p3.clips.length, media: p3.media, v: p3.version });
  // the demo (uses every new feature) -> package -> import -> identical
  await page.evaluate(() => TBE.app.loadDemo()); await page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.type === 'link'), null, { timeout: 20000 });
  await sleep(1500);
  await page.evaluate(() => { const app = TBE.app, p = app.store.project; app.store.commit('extra look', pp => { pp.speakers[0].look.textColor = '#ffeecc'; pp.focus.zoom.on = true; }); });
  await sleep(1200);
  const full = () => { const p = JSON.parse(JSON.stringify(TBE.app.store.project)); delete p.id; delete p.name; delete p.modified; delete p.created; return JSON.stringify({ e: p.elements, t: p.takes, s: p.speakers, st: p.statuses, c: p.camera, f: p.focus, a: p.audio, d: p.deck, fx: p.effects }); };
  const before = await page.evaluate(full);
  await page.click('#leftTabs button[data-tab=project]');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('text=Export package (.zip)')]);
  await dl2.saveAs(__T.out('phase3-demo.tbe.zip'));
  fc = page.waitForEvent('filechooser');
  await page.click('text=Import project (.json / .zip)…');
  await (await fc).setFiles(__T.out('phase3-demo.tbe.zip'));
  await page.waitForFunction(() => / \(imported\)$/.test(TBE.app.store.project.name), null, { timeout: 20000 });
  await sleep(800);
  const after = await page.evaluate(full);
  check('Phase 3 package round trip: speaker looks, statuses, focus, outlines, connections, keyframes, aimed presets, audio all identical', before === after, { len: [before.length, after.length] });
  check('no page errors (import / round trip)', !errs.length, errs);
  await ctx.close();

  /* ---- D. OBS stage: exact 1920 x 1080, no scaling ---- */
  ({ ctx, page, errs } = await launch(__T.tmp('profile-integ3-') + Date.now(), APP + 'index.html'));
  const st = await ctx.newPage(); const serr = []; st.on('pageerror', e => serr.push(e.message));
  await st.setViewportSize({ width: 1920, height: 1080 });
  await st.goto(APP + 'stage.html?obs');
  await st.waitForFunction(() => window.TBE_STAGE && TBE_STAGE.R && TBE_STAGE.R.project, null, { timeout: 20000 });
  await sleep(1000);
  const obs = await st.evaluate(() => { const r = TBE_STAGE.R.el.getBoundingClientRect(); return { scale: TBE_STAGE.R.scale, r: [r.left, r.top, r.width, r.height], ui: document.querySelectorAll('button, input, .ov-handle').length }; });
  check('stage.html?obs: exactly 1920 x 1080 at 0,0, scale 1, no buttons or handles', obs.scale === 1 && obs.r.join() === '0,0,1920,1080' && obs.ui === 0, obs);
  check('no page errors (stage)', !serr.length && !errs.length, serr.concat(errs));
  await ctx.close();
  done();
})();
