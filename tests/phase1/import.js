const __T = require('../lib/common');
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const userDir = __T.tmp('p1reg-imp-') + Date.now();
  const ctx = await chromium.launchPersistentContext(userDir, { viewport: { width: 1366, height: 768 }, acceptDownloads: true });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(__T.url(__T.withDemo('index.html')));
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 5, null, { timeout: 30000 });
  await sleep(500);
  await page.screenshot({ path: __T.out('phase1/small-1366.png') });
  await page.click('#leftTabs button[data-tab=project]');
  const fc = page.waitForEvent('filechooser');
  await page.click('text=Import project (.json / .zip)…');
  await (await fc).setFiles(__T.fix('phase1-original.tbe.zip'));
  await page.waitForFunction(() => TBE.app.store.project.audio.clips.length === 1, null, { timeout: 20000 });
  await page.waitForFunction(() => TBE.audio.peekAnalysis(TBE.app.store.project.audio.clips[0].mediaId), null, { timeout: 30000 });
  const info = await page.evaluate(async () => {
    const p = TBE.app.store.project, ids = Object.keys(p.media), recs = await Promise.all(ids.map(id => TBE.Storage.getMedia(id)));
    return { name: p.name, media: ids.length, stored: recs.filter(Boolean).map(r => r.name + ':' + r.size), track: !!TBE.audio.peekAnalysis(p.audio.clips[0].mediaId), takes: p.takes.map(t => t.name + '(' + t.events.length + ')') };
  });
  console.log('imported package:', JSON.stringify(info, null, 1));
  // reload page -> project restored from autosave
  await sleep(1200);
  await page.reload();
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 5, null, { timeout: 30000 });
  console.log('after reload:', await page.evaluate(() => TBE.app.store.project.name + ' / tracks ' + TBE.app.store.project.audio.tracks.length + ' / status: ' + document.getElementById('statusMsg').textContent));
  // settings-only JSON import (media already present in this browser)
  const fc2 = page.waitForEvent('filechooser');
  await page.click('#leftTabs button[data-tab=project]');
  await page.click('text=Import project (.json / .zip)…');
  await (await fc2).setFiles(__T.fix('saved.tbe.json'));
  await sleep(1500);
  console.log('json import:', await page.evaluate(() => TBE.app.store.project.name + ' | ' + document.getElementById('statusMsg').textContent));
  console.log('ERRORS:', JSON.stringify(errs, null, 1));
  await ctx.close();
})();
