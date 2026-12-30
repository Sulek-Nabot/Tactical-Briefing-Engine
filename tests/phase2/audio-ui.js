const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const clipBox = async (name, sel) => {
    const hnd = await page.evaluateHandle(([n, s]) => { const el = [...document.querySelectorAll('.tl-clip')].find(c => c.querySelector('.cl-name').textContent === n); return s ? el.querySelector(s) : el; }, [name, sel]);
    await hnd.evaluate(e => e.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    await sleep(80);
    return hnd.boundingBox();
  };
  const clip = (name) => ev(n => { const p = TBE.app.store.project, c = p.audio.clips.find(x => x.name === n); return c ? { start: c.start, in: c.in, out: TBE.clips.outOf(p, c), end: TBE.clips.end(p, c), fadeIn: c.fadeIn, fadeOut: c.fadeOut, track: c.trackId, spk: c.speakerId, id: c.id } : null; }, name);
  const drag = async (box, dx, dy) => { const x = box.x + box.width / 2, y = box.y + box.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + (dy || 0), { steps: 10 }); await page.mouse.up(); await sleep(150); };
  const pps = await ev(() => TBE.app.timeline.pps);

  /* ---- demo project as loaded: three clips from one file ---- */
  const demo = await ev(() => T2.clips().map(c => [c.name, c.start, c.in, c.out]));
  check('demo: one placeholder file edited into 3 clips', demo.length === 3 && new Set(demo.map(x => x[0])).size === 3, demo);

  /* trim the LEFT edge of "Jane 1" by dragging its handle +0.5 s */
  let a0 = await clip('Jane 1');
  await drag(await clipBox('Jane 1', '.cl-h.l'), pps * 0.5);
  let a1 = await clip('Jane 1');
  check('UI: left trim handle moves start and in-point together (audio stays put)', Math.abs((a1.start - a0.start) - 0.5) < 0.04 && Math.abs((a1.start - a1.in) - (a0.start - a0.in)) < 1e-9, [a0, a1]);
  /* trim the RIGHT edge back by 0.4 s */
  await drag(await clipBox('Jane 1', '.cl-h.r'), -pps * 0.4);
  let a2 = await clip('Jane 1');
  check('UI: right trim handle changes the out-point', Math.abs((a1.out - a2.out) - 0.4) < 0.04 && a2.start === a1.start, [a1.out, a2.out]);
  /* restore full length via context menu, then undo */
  await page.click('.tl-clip.sel', { button: 'right' });
  await sleep(120);
  const menu = await ev(() => [...document.querySelectorAll('.menu button')].map(b => b.textContent));
  check('UI: right-click opens the clip menu', menu.some(t => t.includes('Ripple delete')) && menu.some(t => t.includes('Split at playhead')) && menu.some(t => t.includes('Speaker: TERESA LISBON')), menu.length + ' items');
  await page.click('.menu button:has-text("Speaker: TERESA LISBON")');
  await sleep(120);
  check('UI: menu assigns a speaker', (await clip('Jane 1')).spk === (await ev(() => TBE.app.store.project.speakers[1].id)));
  await page.keyboard.press('Control+z'); await sleep(100);
  check('UI: Ctrl+Z undoes the speaker change', (await clip('Jane 1')).spk === (await ev(() => TBE.app.store.project.speakers[0].id)));

  /* fade handle */
  await drag(await clipBox('Lisbon', '.cl-f.l'), pps * 0.6);
  const lf = await clip('Lisbon');
  check('UI: fade-in handle sets the fade', Math.abs(lf.fadeIn - 0.63) < 0.06, lf.fadeIn);

  /* move "Jane 2" so it snaps exactly onto the end of "Lisbon" (no unintended silence) */
  const L = await clip('Lisbon'), J2 = await clip('Jane 2');
  await drag(await clipBox('Jane 2', '.cl-head'), (L.end - J2.start) * pps + 3);
  const J2b = await clip('Jane 2');
  check('UI: dragging a clip snaps it edge-to-edge onto its neighbour', J2b.start === L.end, [J2b.start, L.end]);

  /* move to another track: add a track, drag Lisbon down onto it */
  await ev(() => TBE.audioEdit.addTrack(TBE.app, 'narration'));
  await sleep(200);
  const tracks = await ev(() => TBE.app.store.project.audio.tracks.map(t => t.id));
  const lb = await clipBox('Lisbon', '.cl-head');
  await drag(lb, 0, 50);
  const L2 = await clip('Lisbon');
  check('UI: drag a clip onto another track', L2.track === tracks[1] && Math.abs(L2.start - L.start) < 0.04, [L2.track, tracks]);

  /* inspector: exact timecode for the in-point */
  await page.click('.tl-clip:has(.cl-name:text-is("Lisbon"))');
  await sleep(150);
  const inField = page.locator('#inspector .field:has(label:text-is("In-point")) input');
  await inField.fill('00:08:15');
  await inField.press('Enter');
  await sleep(150);
  const L3 = await clip('Lisbon');
  check('UI: typing an in-point timecode (00:08:15 = 8.5 s)', Math.abs(L3.in - 8.5) < 1e-9, L3.in);
  /* typing "s" in a text field must NOT split */
  const nClips = (await ev(() => TBE.app.store.project.audio.clips.length));
  const nameField = page.locator('#inspector .field:has(label:text-is("Name")) input');
  await nameField.click(); await page.keyboard.type('s'); await sleep(100);
  check('UI: typing S inside a text field does not split', (await ev(() => TBE.app.store.project.audio.clips.length)) === nClips);
  await page.keyboard.press('Escape');

  /* S splits at the playhead (keyboard), Delete removes, Shift+Delete ripples */
  const Lb = await clip('Lisbons');
  await ev(t => TBE.app.transport.seek(t), Lb.start + 1.0);
  await ev(() => document.activeElement && document.activeElement.blur());
  await ev(id => TBE.app.sel.set('clip', [id]), Lb.id);
  await page.keyboard.press('KeyS'); await sleep(150);
  const afterS = await ev(() => T2.clips().map(c => [c.name, +c.start.toFixed(3), +c.in.toFixed(3), +c.out.toFixed(3)]));
  check('KEY S splits the selected clip at the playhead', afterS.length === nClips + 1, afterS);
  const right = await ev(() => TBE.app.sel.ids[0]);
  const evBefore = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.map(e => +e.t.toFixed(3)));
  await page.keyboard.press('Shift+Delete'); await sleep(150);
  const evAfter = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.map(e => +e.t.toFixed(3)));
  check('KEY Shift+Delete ripple-deletes (later actions move earlier)', (await ev(id => !!TBE.clips.byId(TBE.app.store.project, id), right)) === false && evAfter.some((t, i) => t < evBefore[i] - 0.5), [evBefore.slice(-4), evAfter.slice(-4)]);
  await page.keyboard.press('Control+z'); await sleep(120);
  await ev(id => TBE.app.sel.set('clip', [id]), right);
  await page.keyboard.press('Delete'); await sleep(120);
  const evAfterDel = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.map(e => +e.t.toFixed(3)));
  check('KEY Delete removes the clip and keeps the gap (actions untouched)', (await ev(id => !!TBE.clips.byId(TBE.app.store.project, id), right)) === false && JSON.stringify(evAfterDel) === JSON.stringify(evBefore));
  /* copy / paste clips */
  await page.keyboard.press('Control+z'); await sleep(120);
  await ev(id => TBE.app.sel.set('clip', [id]), right);
  await page.keyboard.press('Control+c'); await ev(() => TBE.app.transport.seek(17)); await page.keyboard.press('Control+v'); await sleep(150);
  const pasted = await ev(() => { const p = TBE.app.store.project, c = p.audio.clips.find(x => TBE.app.sel.has(x.id)); return c ? [c.start, c.mediaId] : null; });
  check('KEY Ctrl+C / Ctrl+V pastes the clip at the playhead (same source file, no copy)', pasted && Math.abs(pasted[0] - 17) < 1e-9 && pasted[1] === 'demo_dialogue_v1' && (await ev(() => Object.keys(TBE.app.store.project.media).length)) === 4, pasted);

  /* ---- 9: live playback across clips, gaps and seeks (analyser on the output) ---- */
  await ev(async () => { TBE.app.store.load(await TBE.Demo.create()); });   // fresh demo
  await sleep(1500);
  await ev(() => TBE.app.transport.prepareAudio());
  const live = await ev(async () => {
    const tr = TBE.app.transport, eng = tr.engine; eng.ensure();
    const an = eng.ctx.createAnalyser(); an.fftSize = 1024; eng.master.connect(an);
    const buf = new Float32Array(1024), samples = [];
    const rms = () => { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    tr.play(6.6);
    const t0 = performance.now();
    while (performance.now() - t0 < 1900) { await wait(30); if (performance.now() - t0 > 120) samples.push([tr.now(), rms(), 'A']); }
    tr.seek(9.4);                                    // jump into the middle of Lisbon's clip while playing
    const t1 = performance.now();
    while (performance.now() - t1 < 2000) { await wait(30); samples.push([tr.now(), rms(), 'B', performance.now() - t1]); }
    tr.pause();
    return { src: tr.src, samples };
  });
  const clipsNow = await ev(() => T2.clips().map(c => [c.start, c.end]));
  const inside = t => clipsNow.some(([s, e]) => t > s + 0.15 && t < e - 0.15), outside = t => clipsNow.every(([s, e]) => t < s - 0.15 || t > e + 0.15);
  const loudIn = live.samples.filter(s => inside(s[0]) && !(s[2] === 'B' && s[3] < 120)), quietOut = live.samples.filter(s => outside(s[0]));
  check('9. live playback uses the audio clock', live.src === 'audio');
  check('9. sound inside clips, silence in the gaps (live output)', loudIn.length > 10 && quietOut.length > 5 && loudIn.every(s => s[1] > 1e-4) && quietOut.every(s => s[1] < 1e-5),
    { inside: loudIn.length, gaps: quietOut.length, minInside: Math.min(...loudIn.map(s => s[1])).toExponential(2), maxGap: Math.max(...quietOut.map(s => s[1])).toExponential(2) });
  const afterSeek = live.samples.filter(s => s[2] === 'B');
  check('9. seeking into the middle of a clip plays that part straight away', afterSeek.length && afterSeek[0][0] >= 9.4 && afterSeek[0][0] < 9.6 && afterSeek.slice(1, 4).every(s => s[1] > 1e-4), afterSeek.slice(0, 3));

  /* ---- 10: record a Director take over the edited narration, then replay ---- */
  await page.click('#modes button[data-mode=director]');
  const take2 = await ev(() => TBE.app.store.project.takes[1].id);
  await page.selectOption('#tlBar select', take2);
  await sleep(150);
  await ev(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Home'); await sleep(100);
  await page.keyboard.press('F8');
  const plan = [['KeyC', 2.7], ['KeyM', 4.5], ['Digit2', 7.9], ['KeyO', 8.6], ['Digit1', 11.0], ['KeyE', 12.0]];
  for (const [key, at] of plan) { while ((await ev(() => TBE.app.transport.now())) < at) await sleep(5); await page.keyboard.press(key); }
  await sleep(200); await page.keyboard.press('End'); await sleep(150);
  const rec = await ev(() => TBE.schema.activeTake(TBE.app.store.project).events.map(e => ({ t: +e.t.toFixed(3), a: e.a, d: TBE.actions.describe(TBE.app.store.project, e), src: e.src })));
  check('10. Director recorded the actions over the edited narration', rec.length >= 8 && rec.every(e => e.src === 'director'), rec.map(e => e.t + ' ' + e.d));
  const st = await ev(() => {
    const p = TBE.app.store.project, E = new TBE.Evaluator(), comms = p.elements.find(e => e.type === 'comms');
    return [3.5, 8.3, 11.6].map(t => { const s = E.state(p, TBE.schema.activeTake(p).events, t, null), sp = p.speakers.find(x => x.id === s.speakers[comms.id].speaker); return { t, speaker: sp && sp.callsign, level: +TBE.clips.level(p, t, comms.wave, sp && sp.id).toFixed(2) }; });
  });
  check('10. replay: right speaker on screen and their waveform active', st[0].speaker === 'JANE' && st[1].speaker === 'LISBON' && st[2].speaker === 'JANE' && st.every(s => s.level > 0.1), st);
  await page.keyboard.press('KeyR'); await sleep(900);
  check('10. REPLAY plays the take from the start with audio', await ev(() => TBE.app.transport.playing && TBE.app.transport.src === 'audio'));
  await page.keyboard.press('End');
  await page.screenshot({ path: __T.out('phase2/ui-after-director.png') });

  check('no page errors', errs.length === 0, errs);
  await ctx.close();
  done();
})();
