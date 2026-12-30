const __T = require('../lib/common');
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const userDir = __T.tmp('p1reg-dir-') + Date.now();
  const ctx = await chromium.launchPersistentContext(userDir, { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(__T.url(__T.withDemo('index.html')));
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 5, null, { timeout: 30000 });
  await sleep(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // 1) Director mode, empty take 2
  await page.click('#modes button[data-mode=director]');
  const take2 = await ev(() => TBE.app.store.project.takes[1].id);
  await page.selectOption('#tlBar select', take2);
  await sleep(200);
  console.log('active take:', await ev(() => TBE.schema.activeTake(TBE.app.store.project).name), 'events', await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.length));

  // 2) REC with F8 -> plays from 0 (silent clock)
  await page.keyboard.press('F8');
  await sleep(100);
  console.log('recording:', await ev(() => TBE.app.recording), 'playing:', await ev(() => TBE.app.transport.playing));
  const plan = [['KeyC', 1.0], ['KeyM', 2.0], ['KeyT', 3.0], ['KeyA', 4.0], ['KeyO', 5.0], ['Digit2', 6.0], ['KeyE', 7.0], ['KeyB', 8.0], ['Digit6', 8.5]];
  const pressedAt = [];
  for (const [key, at] of plan) {
    while ((await ev(() => TBE.app.transport.now())) < at) await sleep(5);
    const t = await ev(() => TBE.app.transport.now());
    await page.keyboard.press(key);
    pressedAt.push([key, +t.toFixed(3)]);
  }
  await sleep(300);
  await page.keyboard.press('End'); // stop
  await sleep(200);
  const rec = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.map(e => ({ t: +e.t.toFixed(3), a: e.a, d: TBE.actions.describe(TBE.app.store.project, e), src: e.src })));
  console.log('pressed at:', JSON.stringify(pressedAt));
  console.log('recorded events:', rec.length); rec.forEach(r => console.log('   ', r.t, r.a, '|', r.d, '|', r.src));
  console.log('recording after stop:', await ev(() => TBE.app.recording));

  // 3) Replay deterministically: evaluate state at fixed times
  const stateAt = (t) => ev((t) => {
    const p = TBE.app.store.project, E = new TBE.Evaluator(), st = E.state(p, TBE.schema.activeTake(p).events, t, null);
    const byName = n => { const el = p.elements.find(e => e.name === n); return el ? +st.nodes[el.id].eff.toFixed(2) : null; };
    const comms = p.elements.find(e => e.type === 'comms');
    const spk = st.speakers[comms.id].speaker; const s = p.speakers.find(x => x.id === spk);
    return { t, comms: byName('Communications'), map: byName('Map (fictional town)'), incident: byName('Incident 01 circle'), route: byName('Possible route'), objective: byName('Objective (residence)'), still: byName('Surveillance still'), speaker: s ? s.callsign : null, camZoom: +st.camera.zoom.toFixed(2) };
  }, t);
  for (const t of [0.5, 1.8, 2.9, 4.5, 6.4, 7.8, 9.5]) console.log('state', JSON.stringify(await stateAt(t)));

  // 4) Replay button really plays from 0
  await page.click('text=REPLAY TAKE');
  await sleep(1300);
  console.log('replay playing:', await ev(() => TBE.app.transport.playing), 'time≈', (await ev(() => TBE.app.transport.now())).toFixed(2));
  await page.screenshot({ path: __T.out('phase1/replay-1s.png') });
  await page.keyboard.press('End');

  // 5) Move one event by dragging its chip on the timeline (the INCIDENT show)
  const before = await ev(() => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Incident 01 circle'); return TBE.schema.activeTake(p).events.find(e => e.a === 'show' && e.target === el.id).t; });
  // find chip
  const chip = await page.evaluateHandle(() => [...document.querySelectorAll('.tl-ev.show')].find(c => c.textContent.includes('Incident 01')));
  await chip.evaluate(c => c.scrollIntoView({ block: 'nearest' }));
  await sleep(150);
  const box = await chip.boundingBox();
  console.log('chip box', JSON.stringify(box));
  const pps = await ev(() => TBE.app.timeline.pps);
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 4 + pps * 1.5, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await sleep(200);
  const after = await ev(() => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Incident 01 circle'); return TBE.schema.activeTake(p).events.find(e => e.a === 'show' && e.target === el.id).t; });
  console.log('drag incident show:', before.toFixed(3), '->', after.toFixed(3), '(frame snapped:', Math.abs(after * 30 - Math.round(after * 30)) < 1e-6, ')');
  // undo / redo
  await page.keyboard.press('Control+z'); await sleep(100);
  const undone = await ev(() => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Incident 01 circle'); return TBE.schema.activeTake(p).events.find(e => e.a === 'show' && e.target === el.id).t; });
  await page.keyboard.press('Control+y'); await sleep(100);
  const redone = await ev(() => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Incident 01 circle'); return TBE.schema.activeTake(p).events.find(e => e.a === 'show' && e.target === el.id).t; });
  console.log('undo ->', undone.toFixed(3), ' redo ->', redone.toFixed(3));

  // 6) timecode entry: select the event and type 00:16:12
  await page.evaluate(() => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Incident 01 circle'); const e = TBE.schema.activeTake(p).events.find(x => x.a === 'show' && x.target === el.id); TBE.app.sel.set('event', [e.id]); });
  await sleep(150);
  const tIn = await page.$('#inspector input[title^="Type"]');
  await tIn.fill('00:16:12'); await tIn.press('Enter'); await sleep(150);
  const typed = await ev(() => { const p = TBE.app.store.project; const el = p.elements.find(e => e.name === 'Incident 01 circle'); return TBE.schema.activeTake(p).events.find(e => e.a === 'show' && e.target === el.id).t; });
  console.log('typed 00:16:12 ->', typed.toFixed(4), '(expected 16.4)');
  await page.screenshot({ path: __T.out('phase1/after-record.png') });

  // 7) Edit mode: pressing a cue places events at the playhead
  await page.click('#modes button[data-mode=edit]');
  await ev(() => TBE.app.transport.seek(12));
  const n0 = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.length);
  await page.keyboard.press('KeyX'); // camera reset
  const n1 = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.length);
  const last = await ev(() => { const e = TBE.schema.activeTake(TBE.app.store.project).events.slice(-1)[0]; return [e.t, e.a, e.src]; });
  console.log('edit-mode key X: events', n0, '->', n1, 'last:', JSON.stringify(last));

  // 8) Live mode: press M shows the map immediately, Esc resets
  await page.click('#modes button[data-mode=live]');
  await page.keyboard.press('KeyM'); await sleep(1600);
  const liveMap = await ev(() => { const a = TBE.app, p = a.store.project; const st = new TBE.Evaluator().state(p, a.effectiveEvents(), a.liveNow(), null); const m = p.elements.find(e => e.type === 'map'); return { eff: st.nodes[m.id].eff, transient: a.transient.length, takeEvents: TBE.schema.activeTake(p).events.length }; });
  console.log('live map:', JSON.stringify(liveMap));
  await page.screenshot({ path: __T.out('phase1/live.png') });
  await page.keyboard.press('Escape'); await sleep(200);
  console.log('after Esc transient:', await ev(() => TBE.app.transient.length));
  console.log('ERRORS:', JSON.stringify(errs, null, 1));
  await ctx.close();
})();
