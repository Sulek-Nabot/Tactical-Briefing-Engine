const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  const P = (fn, a) => page.evaluate(fn, a);
  await P(() => TBE.app.loadDemo()); await page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.type === 'link'), null, { timeout: 20000 });
  await page.waitForFunction(() => TBE.audio.peekAnalysis('demo_dialogue_v1'), null, { timeout: 20000 });
  const panelState = () => P(() => { const n = Object.values(TBE.app.preview.R.nodes).find(x => x.type === 'comms'); return { lay: (n.dom.className.match(/lay-(\w+)/) || [])[1], name: n.name.textContent, badge: n.badgeTxt.textContent, accent: n.dom.style.getPropertyValue('--accent'), w: n.dom.style.width }; });
  // a) keyboard shortcuts (LIVE): 1 / 2 / 3
  await P(() => { TBE.app.setMode('live'); document.activeElement && document.activeElement.blur(); }); await sleep(200);
  await page.keyboard.press('KeyK'); await sleep(900);                       // comms on
  const seen = {};
  for (const [key, who] of [['Digit2', 'lisbon'], ['Digit3', 'cho'], ['Digit1', 'jane']]) { await page.keyboard.press(key); await sleep(1100); seen[who] = await panelState(); }
  check('keys: Lisbon -> compact, blue, CONNECTED', seen.lisbon.lay === 'compact' && seen.lisbon.accent === '#4f8fd6' && seen.lisbon.badge === 'CONNECTED', seen.lisbon);
  check('keys: Cho -> minimal, green, IN PURSUIT', seen.cho.lay === 'minimal' && seen.cho.accent === '#5fae6e' && seen.cho.badge === 'IN PURSUIT', seen.cho);
  check('keys: Jane -> expanded, amber, ANALYZING (her default, no audio in LIVE)', seen.jane.lay === 'expanded' && seen.jane.accent === '#d9a441' && seen.jane.badge === 'ANALYZING', seen.jane);
  check('switching never wrote into the speaker profiles', await P(() => { const s = TBE.app.store.project.speakers; return s[1].look.layout === 'compact' && s[2].look.layout === 'minimal' && !s[0].look.layout; }));
  // b) Director: record speaker switches over the narration
  await P(() => { TBE.app.setMode('director'); TBE.app.newTake(); TBE.app.transport.seek(0); }); await sleep(300);
  await page.keyboard.press('F8'); await sleep(500);
  await page.keyboard.press('KeyK'); await sleep(400);
  await page.keyboard.press('Digit1'); await sleep(1200);
  await page.keyboard.press('Digit2'); await sleep(1200);
  await page.keyboard.press('Digit3'); await sleep(1200);
  await page.keyboard.press('End'); await sleep(300);
  const rec = await P(() => TBE.schema.activeTake(TBE.app.store.project).events.filter(e => e.a === 'speaker').map(e => [+e.t.toFixed(2), TBE.app.store.project.speakers.findIndex(s => s.id === e.p.speaker)]));
  check('Director recorded 3 speaker switches at their times', rec.length === 3 && rec[0][1] === 0 && rec[1][1] === 1 && rec[2][1] === 2 && rec[1][0] > rec[0][0] && rec[2][0] > rec[1][0], rec);
  // c) replay / scrub reproduce the same looks
  const scrub = {};
  for (const [i, k] of [[0, 'jane'], [1, 'lisbon'], [2, 'cho']]) { await P(t => TBE.app.transport.seek(t), rec[i][0] + 0.7); await sleep(250); scrub[k] = await panelState(); }
  check('scrubbing the recorded take shows each speaker\'s own look', scrub.jane.lay === 'expanded' && scrub.lisbon.lay === 'compact' && scrub.cho.lay === 'minimal', scrub);
  await P(() => TBE.app.replay()); await sleep(rec[1][0] * 1000 + 900);
  const rp = await panelState(); await P(() => TBE.app.stop());
  check('replay reproduces it (Lisbon compact at her recorded time)', rp.lay === 'compact' && rp.accent === '#4f8fd6', rp);
  // d) the right audio drives the waveform
  const lv = await P(() => { const p = TBE.app.store.project, c = p.elements.find(e => e.type === 'comms'), s = p.speakers; let j = 0, l = 0, jl = 0; for (let t = 8.2; t < 10; t += 0.1) { j = Math.max(j, TBE.clips.level(p, t, c.wave, s[0].id)); l = Math.max(l, TBE.clips.level(p, t, c.wave, s[1].id)); } for (let t = 3; t < 6.5; t += 0.1) jl = Math.max(jl, TBE.clips.level(p, t, c.wave, s[0].id)); return { janeDuringLisbon: +j.toFixed(3), lisbon: +l.toFixed(3), janeOwn: +jl.toFixed(3) }; });
  check('waveform source: Lisbon\'s clip drives Lisbon, not Jane; Jane\'s clips drive Jane', lv.lisbon > 0.3 && lv.janeDuringLisbon < 0.02 && lv.janeOwn > 0.3, lv);
  // e) save + reopen (package round trip)
  await P(() => TBE.app.setMode('edit'));
  const [dl] = await Promise.all([page.waitForEvent('download'), P(() => TBE.io.exportPackage(TBE.app))]);
  const zp = __T.out('phase3-5/part2.tbe.zip'); await dl.saveAs(zp);
  const before = await P(() => JSON.stringify({ s: TBE.app.store.project.speakers, st: TBE.app.store.project.statuses, c: TBE.app.store.project.elements.find(e => e.type === 'comms') }));
  const pid = await P(() => TBE.app.store.project.id);
  await page.setInputFiles('#fileInput', zp).catch(() => {});
  await P(async () => { const inp = document.getElementById('fileInput'); await TBE.app.importProjectFile(inp.files[0]); });
  await page.waitForFunction(id => TBE.app.store.project.id !== id, pid, { timeout: 20000 });
  const after = await P(() => JSON.stringify({ s: TBE.app.store.project.speakers, st: TBE.app.store.project.statuses, c: TBE.app.store.project.elements.find(e => e.type === 'comms') }));
  const strip = j => JSON.parse(j);
  const a = strip(before), b = strip(after); delete a.c.id; delete b.c.id; delete a.c.parentId; delete b.c.parentId;
  check('save + reopen keeps every speaker look, status and the panel style', JSON.stringify(a) === JSON.stringify(b));
  check('no page errors', !errs.length, errs);
  await ctx.close(); done();
})();
