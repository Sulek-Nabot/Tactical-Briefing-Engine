const __T = require('../lib/common');
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const userDir = __T.tmp('p1reg-smoke-') + Date.now();
  const ctx = await chromium.launchPersistentContext(userDir, { viewport: { width: 1920, height: 1080 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(__T.url(__T.withDemo('index.html')));
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 5, null, { timeout: 30000 });
  await sleep(500);
  const ev = (fn, a) => page.evaluate(fn, a);
  // every element's inspector
  const types = await ev(() => TBE.app.store.project.elements.map(e => e.id));
  for (const id of types) { await ev(id => TBE.app.sel.set('element', [id]), id); await sleep(60); }
  console.log('inspector rendered for', types.length, 'elements; fields on comms:', await ev(() => { const c = TBE.app.store.project.elements.find(e => e.type === 'comms'); TBE.app.sel.set('element', [c.id]); return 0; }) || await page.$$eval('#inspector .field', f => f.length));
  // every tab
  for (const t of ['layers', 'media', 'audio', 'speakers', 'camera', 'project']) { await page.click(`#leftTabs button[data-tab=${t}]`); await sleep(120); }
  // speakers: select one -> inspector
  await page.click('#leftTabs button[data-tab=speakers]'); await page.click('#leftBody .list .li >> nth=1'); await sleep(100);
  console.log('speaker inspector title:', await page.textContent('#rightTitle'));
  // camera: override + save as preset
  await page.click('#leftTabs button[data-tab=camera]');
  await page.check('#leftBody input[type=checkbox]'); await sleep(100);
  await page.mouse.move(960, 400); await page.mouse.wheel(0, -300); await sleep(300);
  const presetsBefore = await ev(() => TBE.app.store.project.camera.presets.length);
  await page.click('text=Save as new preset'); await sleep(200);
  console.log('presets', presetsBefore, '->', await ev(() => TBE.app.store.project.camera.presets.length), 'override zoom', await ev(() => TBE.app.preview.cameraOverride && TBE.app.preview.cameraOverride.zoom.toFixed(2)));
  await page.uncheck('#leftBody input[type=checkbox]');
  // cue editor via right-click
  await page.click('.dbtn.cue >> nth=0', { button: 'right' }); await sleep(100);
  console.log('cue inspector:', await page.textContent('#rightTitle'), '| actions:', await page.$$eval('#inspector .actrow', a => a.length));
  await page.click('text=+ Add action'); await sleep(100);
  console.log('actions after add:', await page.$$eval('#inspector .actrow', a => a.length));
  // shortcut editor: change "Next scene" to J
  await page.click('#btnKeys'); await sleep(150);
  const row = page.locator('.kb-table tr', { hasText: 'Next scene' });
  await row.locator('button').first().click(); await page.keyboard.press('KeyJ'); await sleep(100);
  await page.click('.modal .mfoot >> text=Done'); await sleep(100);
  console.log('next scene key now:', await ev(() => TBE.actions.keyLabel(TBE.actions.bindingFor(TBE.app, 'scene.next'))));
  // typing in a text field must NOT fire shortcuts
  const nBefore = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.length);
  await ev(() => TBE.app.sel.clear()); await sleep(100);
  await page.click('#inspector input[type=text] >> nth=0'); await page.keyboard.type('MTAOE');
  console.log('typing did not create events:', nBefore === await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.length));
  await page.keyboard.press('Escape');
  // Next scene in Live mode with the new key J
  await ev(() => TBE.app.setMode('live')); await sleep(100);
  await page.mouse.click(5, 1000);
  await page.keyboard.press('KeyJ'); await sleep(900);
  console.log('live next scene ->', await ev(() => { const a = TBE.app, p = a.store.project, st = new TBE.Evaluator().state(p, a.effectiveEvents(), a.liveNow(), null); return TBE.schema.scenes(p).map(s => s.name + ':' + st.nodes[s.id].level.toFixed(1)).join(', '); }));
  await ev(() => TBE.app.setMode('edit'));
  // video import + scrub accuracy
  await page.click('#leftTabs button[data-tab=media]');
  const fc = page.waitForEvent('filechooser'); await page.click('text=Import files…'); await (await fc).setFiles(__T.fix('test-clip.webm'));
  await page.waitForFunction(() => Object.values(TBE.app.store.project.media).some(m => m.kind === 'video'), null, { timeout: 10000 });
  const vid = await ev(() => { const m = Object.values(TBE.app.store.project.media).find(m => m.kind === 'video'); const el = TBE.app.addElement('media', { mediaId: m.id, name: 'Test footage', x: 300, y: 200 }); TBE.app.store.commit('vis', p => { TBE.schema.find(p, el.id).startVisible = true; }); return { id: el.id, dur: m.duration, w: m.w }; });
  console.log('video imported:', JSON.stringify(vid));
  await ev(() => TBE.app.transport.seek(3.5)); await sleep(1200);
  const vt = await ev(id => { const n = TBE.app.preview.R.nodes[id]; return n && n.video ? { ct: +n.video.currentTime.toFixed(3), ready: n.video.readyState, paused: n.video.paused } : null; }, vid.id);
  const st = await ev(id => { const p = TBE.app.store.project, s = new TBE.Evaluator().state(p, TBE.schema.activeTake(p).events, 3.5, null); return s.nodes[id]; }, vid.id);
  console.log('video at playhead 3.5 s: element shownAt', st.shownAt.toFixed(2), '-> expected clip time', (3.5 - st.shownAt).toFixed(2), '| video currentTime', JSON.stringify(vt));
  await page.screenshot({ path: __T.out('phase1/smoke-video.png') });
  // help + log dialogs
  await page.click('#btnHelp'); await sleep(100); await page.keyboard.press('Escape');
  await page.click('#statusMsg'); await sleep(100); await page.keyboard.press('Escape');
  console.log('ERRORS:', JSON.stringify(errs, null, 1));
  await ctx.close();
})();
