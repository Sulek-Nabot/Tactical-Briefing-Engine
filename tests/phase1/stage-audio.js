const __T = require('../lib/common');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const userDir = __T.tmp('p1reg-sa-') + Date.now();
  const ctx = await chromium.launchPersistentContext(userDir, { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = [];
  const watch = (pg, tag) => { pg.on('console', m => { if (m.type() === 'error') errs.push(tag + ' console: ' + m.text()); }); pg.on('pageerror', e => errs.push(tag + ' pageerror: ' + e.message)); };
  watch(page, 'panel');
  await page.goto(__T.url(__T.withDemo('index.html')));
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 5, null, { timeout: 30000 });
  await sleep(600);
  const ev = (fn, a) => page.evaluate(fn, a);

  // ---- audio: test signal ----
  await page.click('#leftTabs button[data-tab=audio]');
  await page.click('text=Test signal');
  await page.waitForFunction(() => { const p = TBE.app.store.project; const t = p.audio.clips.find(c => c.name === 'Test signal (not speech)'); return t && TBE.audio.peekAnalysis(t.mediaId); }, null, { timeout: 30000 });
  const an = await ev(() => { const t = TBE.app.store.project.audio.clips.find(c => c.name === 'Test signal (not speech)'); const a = TBE.audio.peekAnalysis(t.mediaId); let loud = [], quiet = []; for (let f = 0; f < a.frames; f++) { if (a.rms[f] > 160) loud.push(f / 60); if (a.rms[f] < 20) quiet.push(f / 60); } return { dur: a.duration, frames: a.frames, loudAt: loud.slice(0, 1).concat(loud.filter((_, i) => i % 200 === 0)).map(x => +x.toFixed(2)), quietAt: quiet.filter((_, i) => i % 300 === 0).map(x => +x.toFixed(2)) }; });
  console.log('analysis:', JSON.stringify(an));
  // waveform level at a loud vs quiet time (comms visible from 3 s with Jane active in Take 1)
  const loudT = an.loudAt.find(x => x > 4) || 5, quietT = an.quietAt.find(x => x > 4) || 4.2;
  const inkAt = async (t) => { await ev(t => TBE.app.transport.seek(t), t); await sleep(250); return ev(() => { const c = document.querySelector('#previewHost .tbe-comms-wave'); const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, far = 0; const mid = c.height / 2; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const a = d[(y * c.width + x) * 4 + 3]; if (a > 60) { n++; if (Math.abs(y - mid) > 6) far++; } } return { inked: n, offCentre: far }; }); };
  console.log('waveform loud @' + loudT, JSON.stringify(await inkAt(loudT)));
  console.log('waveform quiet @' + quietT, JSON.stringify(await inkAt(quietT)));
  // determinism: same time twice -> same pixels
  const hashAt = async (t) => { await ev(t => TBE.app.transport.seek(t), t); await sleep(200); return ev(() => { const c = document.querySelector('#previewHost .tbe-comms-wave'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) >>> 0; return h; }); };
  const h1 = await hashAt(loudT), h2 = await hashAt(quietT), h3 = await hashAt(loudT);
  console.log('waveform deterministic (same time = same picture):', h1 === h3, ' differs from quiet:', h1 !== h2);
  // audio clock playback
  await ev(() => TBE.app.transport.seek(2));
  await page.keyboard.press('Space');
  await sleep(1200);
  const clk = await ev(() => ({ src: TBE.app.transport.src, t: TBE.app.transport.now() }));
  await page.keyboard.press('Space');
  console.log('audio clock:', JSON.stringify(clk), '(started at 2.0, ~1.2 s later)');
  await page.screenshot({ path: __T.out('phase1/audio-tab.png') });

  // ---- stage window ----
  const popP = ctx.waitForEvent('page');
  await page.click('#btnStage');
  const stage = await popP; watch(stage, 'stage');
  await stage.setViewportSize({ width: 1920, height: 1080 });
  await stage.waitForFunction(() => window.TBE_STAGE && TBE_STAGE.S.project, null, { timeout: 20000 });
  await ev(() => TBE.app.transport.seek(16.5));
  await sleep(700);
  const sclk = await stage.evaluate(() => ({ t: TBE_STAGE.S.clock.t, proj: TBE_STAGE.S.project.name, events: TBE_STAGE.S.events.length, cursor: getComputedStyle(document.body).cursor, waiting: document.getElementById('waiting').style.display }));
  console.log('stage:', JSON.stringify(sclk));
  console.log('panel stage indicator:', await ev(() => document.getElementById('stageState').textContent));
  await stage.screenshot({ path: __T.out('phase1/stage-16_5.png') });
  // play both, compare times
  await ev(() => TBE.app.transport.seek(20)); await page.keyboard.press('Space'); await sleep(900);
  const both = await Promise.all([ev(() => TBE.app.transport.now()), stage.evaluate(() => { const c = TBE_STAGE.S.clock; return c.running ? c.t + (performance.timeOrigin + performance.now() - c.wall) / 1000 : c.t; })]);
  console.log('panel vs stage clock while playing:', both.map(x => x.toFixed(3)).join(' vs '), ' diff ms:', ((both[1] - both[0]) * 1000).toFixed(1));
  await page.keyboard.press('Space');
  // keys pressed IN THE STAGE WINDOW are performed by the panel (Director + REC)
  await ev(() => { TBE.app.setMode('director'); const p = TBE.app.store.project; TBE.app.setActiveTake(p.takes[1].id); TBE.app.transport.seek(0); });
  await sleep(200);
  await stage.bringToFront();
  await stage.keyboard.press('F8'); await sleep(700);
  await stage.keyboard.press('KeyM'); await sleep(500);
  await stage.keyboard.press('KeyT'); await sleep(300);
  await stage.keyboard.press('End'); await sleep(300);
  const fromStage = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.map(e => e.t.toFixed(2) + ' ' + TBE.actions.describe(TBE.app.store.project, e)));
  console.log('recorded via stage window keys:', JSON.stringify(fromStage));
  await page.bringToFront();

  // ---- media import (image) + assign ----
  await page.click('#leftTabs button[data-tab=media]');
  const fc = page.waitForEvent('filechooser');
  await page.click('text=Import files…');
  await (await fc).setFiles(__T.fix('test-evidence.png'));
  await page.waitForFunction(() => Object.values(TBE.app.store.project.media).some(m => m.name === 'test-evidence.png'), null, { timeout: 10000 });
  const newId = await ev(() => Object.values(TBE.app.store.project.media).find(m => m.name === 'test-evidence.png').id);
  await ev((id) => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Surveillance still'); TBE.app.sel.set('element', [el.id]); TBE.app.assignMediaToSelection(id); }, newId);
  await ev(() => { TBE.app.setMode('edit'); TBE.app.store.commit('test', p => { p.activeTakeId = p.takes[0].id; }); TBE.app.transport.seek(10); });
  await sleep(800);
  await page.screenshot({ path: __T.out('phase1/media-assigned.png') });
  const stageImg = await stage.evaluate(() => { const n = Object.values(TBE_STAGE.R.nodes).find(n => n.type === 'media'); return n && n.media ? n.media.src.slice(0, 5) + ' loaded=' + n.media.complete + ' w=' + n.media.naturalWidth : 'none'; });
  console.log('stage shows new picture:', stageImg);

  // ---- add text element + drag it ----
  await page.click('#leftTabs button[data-tab=layers]');
  await ev(() => { const p = TBE.app.store.project; TBE.app.sel.set('element', [p.elements.find(e => e.name === 'Surveillance still').id]); });
  await page.click('text=+ Element'); await page.click('.menu button:has-text("Text")');
  await sleep(300);
  const added = await ev(() => { const el = TBE.schema.find(TBE.app.store.project, TBE.app.sel.first()); return { id: el.id, name: el.name, x: el.x, y: el.y, space: el.space }; });
  const node = await page.$('#previewHost .tbe-node[data-id="' + added.id + '"]');
  const nb = await node.boundingBox();
  await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2); await page.mouse.down();
  await page.mouse.move(nb.x + nb.width / 2 + 100, nb.y + nb.height / 2 + 50, { steps: 6 }); await page.mouse.up();
  await sleep(200);
  const nb2 = await node.boundingBox();
  const moved = await ev((id) => { const el = TBE.schema.find(TBE.app.store.project, id); return { x: el.x, y: el.y }; }, added.id);
  const cam = await ev(() => { const c = TBE.app.preview.R.lastCam; return 'zoom ' + c.zoom.toFixed(2) + ' tilt ' + c.rx.toFixed(1); });
  console.log('added', JSON.stringify(added), '-> after drag', JSON.stringify(moved), '| camera', cam);
  console.log('element followed the mouse on screen: dx', (nb2.x + nb2.width/2 - nb.x - nb.width/2).toFixed(1), 'dy', (nb2.y + nb2.height/2 - nb.y - nb.height/2).toFixed(1), '(mouse moved +100, +50)');

  // ---- exports ----
  await page.click('#leftTabs button[data-tab=project]');
  let dl = page.waitForEvent('download'); await page.click('text=Save settings (.json)'); dl = await dl;
  await dl.saveAs(__T.out('saved.tbe.json'));
  dl = page.waitForEvent('download'); await page.click('text=Export package (.zip)'); dl = await dl;
  await dl.saveAs(__T.out('package.tbe.zip'));
  console.log('downloads:', fs.statSync(__T.out('saved.tbe.json')).size, 'bytes json,', fs.statSync(__T.out('package.tbe.zip')).size, 'bytes zip');
  console.log('ERRORS:', JSON.stringify(errs, null, 1));
  await ctx.close();
})();
