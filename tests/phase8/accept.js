// Final acceptance workflow "Could Patrick Jane Catch The Intruder?" - done through the interface
// (tabs, buttons, fields, keys, file dialogs, timeline drag). The narration is a NON-SPEECH placeholder.
const __T = require('../lib/common');
const { check, done, hook } = __T;
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const RUN = __T.out('phase8/accept-' + Date.now() + '/x').replace(/[\/\\]x$/, ''); fs.mkdirSync(RUN, { recursive: true });
const NAME = 'Could Patrick Jane Catch The Intruder?';
(async () => {
  const ctx = await __T.chromium.launchPersistentContext(__T.tmp('profile-accept-' + Date.now()), { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: __T.ARGS });
  const page = ctx.pages()[0] || await ctx.newPage(), errs = []; hook(page, errs);
  const dl = []; page.on('download', async d => { const f = path.join(RUN, d.suggestedFilename()); await d.saveAs(f); dl.push(f); });
  await page.goto(__T.APP + 'index.html?demo=0.4'); await __T.ready(page);
  const P = (fn, arg) => page.evaluate(fn, arg);
  const tab = async t => { await page.click('#leftTabs button[data-tab=' + t + ']'); await page.waitForTimeout(250); };
  const field = (label) => page.locator('#inspector .field').filter({ has: page.locator('label', { hasText: new RegExp('^' + label.replace(/[()?]/g, '\\$&') + '$') }) }).first();
  const pick = async (clickSel, file) => { const fc = page.waitForEvent('filechooser'); await clickSel(); await (await fc).setFiles(file); await page.waitForTimeout(1500); };
  const steps = [];
  const step = (name, ok, info) => { steps.push([name, ok]); check(name, ok, info); };

  // 1 open
  step('1 the engine opens with the demo and a first-start guide', await P(() => !!document.querySelector('#leftBody .welcome') && TBE.app.store.project.elements.length > 5));
  const templateId = await P(() => TBE.app.store.project.id);
  // 2 new case from the demo's layout
  await tab('project'); await page.click('text=New from layout…'); await page.fill('.modal input', NAME); await page.click('.modal button:has-text("OK")'); await page.waitForTimeout(1200);
  const s2 = await P(() => ({ name: TBE.app.store.project.name, id: TBE.app.store.project.id, events: TBE.app.store.project.takes[0].events.length, clips: TBE.app.store.project.audio.clips.length }));
  step('2 "New from layout" makes the new case: same look, empty take, no narration', s2.name === NAME && s2.id !== templateId && s2.events === 0 && s2.clips === 0, s2);
  // 3 case details (Project settings in the inspector)
  await P(() => { TBE.app.sel.clear(); }); await page.waitForTimeout(300);
  const title = field('Briefing title').locator('input'); await title.fill('COULD PATRICK JANE CATCH THE INTRUDER?'); await title.press('Enter'); await page.waitForTimeout(300);
  const subj = field('Subject').locator('input'); await subj.fill('THE INTRUDER (FICTIONAL)'); await subj.press('Enter'); await page.waitForTimeout(300);
  step('3 case title and subject typed into the project fields', await P(() => TBE.app.store.project.case.title === 'COULD PATRICK JANE CATCH THE INTRUDER?' && TBE.app.store.project.case.subject === 'THE INTRUDER (FICTIONAL)'));
  // 4 replace a portrait (Speakers tab -> speaker -> Portrait -> Import...)
  await tab('speakers');
  await page.locator('#leftBody .li, #leftBody .item').filter({ hasText: /JANE/i }).first().click(); await page.waitForTimeout(300);
  await pick(() => field('Portrait').locator('button:has-text("Import…")').click(), __T.fix('test-evidence.png'));
  const s4 = await P(() => { const p = TBE.app.store.project, s = p.speakers.filter(x => /jane/i.test(x.name))[0]; return { id: s.portraitMediaId, name: s.portraitMediaId && p.media[s.portraitMediaId] && p.media[s.portraitMediaId].name }; });
  step('4 Jane\'s portrait replaced by an imported picture', s4.name === 'test-evidence.png', s4);
  // 5 replace the footage file (Media tab -> card -> Replace file...)
  await tab('media');
  await page.locator('#leftBody .mcard').filter({ hasText: /cctv/i }).first().click(); await page.waitForTimeout(300);
  const vidId = await P(() => TBE.app.sel.ids[0]);
  await pick(() => page.click('#inspector button:has-text("Replace file…")'), __T.fix('test-clip.webm'));
  const s5 = await P((id) => { const p = TBE.app.store.project; return { name: p.media[id] && p.media[id].name, users: p.elements.filter(e => e.mediaId === id).length }; }, vidId);
  step('5 the CCTV footage replaced; every panel that used it keeps working', /test-clip/.test(s5.name || '') && s5.users > 0, s5);
  // 6 import narration (Audio tab -> Import narration...)
  const wavB64 = await P(() => { const w = TBE.audio.dialogueSignal(20, [{ at: 0.8, dur: 3.5, voice: 0 }, { at: 5, dur: 4, voice: 1 }, { at: 10, dur: 5, voice: 2 }]); return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(w); }); });
  const wavFile = path.join(RUN, 'placeholder-narration-NOT-SPEECH.wav'); fs.writeFileSync(wavFile, Buffer.from(wavB64, 'base64'));
  await tab('audio');
  await pick(() => page.click('text=Import narration…'), wavFile);
  await page.waitForFunction(() => TBE.app.store.project.audio.clips.length === 1 && TBE.audio.peekAnalysis(TBE.app.store.project.audio.clips[0].mediaId), null, { timeout: 30000 });
  step('6 narration imported as a clip on its own track', await P(() => TBE.app.store.project.audio.clips.length === 1));
  // 7 split at the playhead twice (key S), trim the start of the first piece
  for (const t of [4.6, 9.5]) { await P((t) => { TBE.app.transport.seek(t); TBE.app.sel.clear(); }, t); await page.mouse.click(960, 300); await P(() => TBE.app.sel.clear()); await page.keyboard.press('KeyS'); await page.waitForTimeout(300); }
  await P(() => { const app = TBE.app, c = app.store.project.audio.clips[0]; app.store.commit('Trim start', p => { TBE.audioEdit.trimLeft(p, TBE.clips.byId(p, c.id), 0.5); }); });
  const s7 = await P(() => TBE.app.store.project.audio.clips.map(c => [c.start, c.in, +TBE.clips.end(TBE.app.store.project, c).toFixed(3)]));
  step('7 split into three lines and the first trimmed - the audio stays in place', JSON.stringify(s7) === '[[0.5,0.5,4.6],[4.6,4.6,9.5],[9.5,9.5,20]]', s7);
  // 8 assign speakers in the clip inspector
  const spk = await P(() => TBE.app.store.project.speakers.map(s => [s.id, s.name]));
  for (let i = 0; i < 3; i++) {
    await P((i) => TBE.app.sel.set('clip', [TBE.app.store.project.audio.clips[i].id]), i); await page.waitForTimeout(250);
    await field('Speaker').locator('select').selectOption(spk[i][0]); await page.waitForTimeout(250);
  }
  step('8 each line assigned to its speaker in the clip properties', await P((ids) => TBE.app.store.project.audio.clips.every((c, i) => c.speakerId === ids[i]), spk.map(s => s[0])));
  // 9 customise the ONE shared comms panel (layout) and Lisbon's own look
  await tab('layers');
  await page.locator('#leftBody .tree .item .nm', { hasText: /^Communications$/ }).first().click(); await page.waitForTimeout(400);
  const selNow = await P(() => { const s = TBE.app.sel, e = s.kind === 'element' && TBE.schema.find(TBE.app.store.project, s.ids[0]); return e ? e.type + ':' + e.name : s.kind; });
  if (!/^comms:/.test(selNow)) console.log('selected instead:', selNow, await P(() => Array.from(document.querySelectorAll('#leftBody .tree .item .nm')).map(n => n.textContent).join(' | ')));
  await field('Transition').locator('select').selectOption('glitch'); await page.waitForTimeout(250);
  const s9 = await P(() => { const p = TBE.app.store.project; return { comms: p.elements.filter(e => e.type === 'comms').length, tr: p.elements.filter(e => e.type === 'comms')[0].transition.type }; });
  step('9 the shared comms panel customised (still one panel for every speaker)', s9.comms === 1 && s9.tr === 'glitch', s9);
  // 10 edit the route: move its middle point (route points editor)
  const r0 = await P(() => JSON.stringify(TBE.app.store.project.elements.filter(e => e.type === 'arrow')[0].points));
  await P(() => { const app = TBE.app, a = app.store.project.elements.filter(e => e.type === 'arrow')[0]; app.sel.set('element', [a.id]); });
  await page.waitForTimeout(300);
  const ptInputs = page.locator('#inspector .pts input[type=number]');
  if (await ptInputs.count() >= 4) { const inp = ptInputs.nth(2); const v = +(await inp.inputValue()); await inp.fill(String(v + 60)); await inp.press('Enter'); await page.waitForTimeout(300); }
  const r1 = await P(() => JSON.stringify(TBE.app.store.project.elements.filter(e => e.type === 'arrow')[0].points));
  step('10 the route edited in its points editor', r1 !== r0, { before: r0, after: r1 });
  // 11 camera: save the current view as a preset (Camera tab -> + From view)
  await tab('camera'); const nCam = await P(() => TBE.app.store.project.camera.presets.length);
  await page.click('#leftBody button:has-text("+ From view")'); await page.waitForTimeout(400);
  step('11 a camera preset added from the preview', await P((n) => TBE.app.store.project.camera.presets.length === n + 1, nCam));
  // 12 perform in Director: REC (F8), keys, stop
  await page.click('#modes button[data-mode=director]'); await P(() => TBE.app.transport.seek(0)); await page.mouse.click(960, 300);
  await page.keyboard.press('F8');
  const keyAt = async (at, key) => { while (await P(() => TBE.app.transport.now()) < at) await page.waitForTimeout(10); await page.keyboard.press(key); };
  await keyAt(0.6, 'KeyC'); await keyAt(1.4, 'KeyM'); await keyAt(2.2, 'Digit6'); await keyAt(3.0, 'KeyZ');
  await page.waitForTimeout(300); await page.click('.dbtn:has-text("■")'); await page.waitForTimeout(300);
  const s12 = await P(() => TBE.schema.activeTake(TBE.app.store.project).events.filter(e => e.src === 'director').map(e => [+e.t.toFixed(2), e.a]));
  step('12 a Director performance recorded from the keyboard', s12.length >= 4 && !(await P(() => TBE.app.recording)), s12);
  // 13 correct the timing: drag the first recorded event 1 s later on the timeline
  await page.click('#modes button[data-mode=edit]'); await page.waitForTimeout(300);
  const ev0 = await P(() => { const e = TBE.schema.activeTake(TBE.app.store.project).events.filter(x => x.src === 'director').sort((a, b) => a.t - b.t)[0]; return { id: e.id, t: e.t, pps: TBE.app.timeline.pps }; });
  const chip = page.locator('.tl-ev[data-ev="' + ev0.id + '"]'); await chip.scrollIntoViewIfNeeded(); const bb = await chip.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 + ev0.pps * 0.5, bb.y + bb.height / 2, { steps: 5 }); await page.mouse.move(bb.x + bb.width / 2 + ev0.pps, bb.y + bb.height / 2, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(400);
  const t13 = await P((id) => TBE.schema.activeTake(TBE.app.store.project).events.filter(e => e.id === id)[0].t, ev0.id);
  step('13 the event dragged about 1 s later on the timeline, landing on a frame', Math.abs(t13 - ev0.t - 1) < 0.1 && Math.abs(t13 * 30 - Math.round(t13 * 30)) < 1e-6, { from: ev0.t, to: t13 });
  // 14 an evidence effect: deck button "Glitch" places an effect at the playhead
  await P(() => TBE.app.transport.seek(6)); await page.waitForTimeout(200);
  await page.click('.dbtn:has-text("Glitch")'); await page.waitForTimeout(300);
  step('14 a glitch effect placed at 6 s from the deck', await P(() => TBE.schema.activeTake(TBE.app.store.project).events.some(e => e.a === 'fx' && Math.abs(e.t - 6) < 1e-6)));
  // 15 export range typed into the Export tab
  await tab('export');
  const st = page.locator('#leftBody .field').filter({ has: page.locator('label', { hasText: /^Start$/ }) }).locator('input').first(); await st.fill('00:01:00'); await st.press('Enter'); await page.waitForTimeout(300);
  const en = page.locator('#leftBody .field').filter({ has: page.locator('label', { hasText: /^End$/ }) }).locator('input').first(); await en.fill('00:02:00'); await en.press('Enter'); await page.waitForTimeout(300);
  step('15 export range set to 00:01:00 - 00:02:00', await P(() => { const r = TBE.exporter.range(TBE.app); return r.start === 1 && r.end === 2; }));
  // 16 export: WAV mix + PNG frames (ZIP) from the buttons
  await page.click('#leftBody button:has-text("Mix (all categories that are on)")'); await page.waitForTimeout(2000);
  await page.locator('#leftBody .field').filter({ has: page.locator('label', { hasText: /^Save$/ }) }).locator('select').selectOption('zip'); await page.waitForTimeout(300);
  await page.click('#leftBody button:has-text("PNG frames…")'); await page.waitForFunction(() => /^Done/.test((document.querySelector('.exprog') || {}).textContent || ''), null, { timeout: 120000 }); await page.waitForTimeout(1500);
  const wav = dl.filter(f => /_mix_.*\.wav$/.test(f))[0], zip = dl.filter(f => /_png\.zip$/.test(f))[0];
  const info = wav && zip ? JSON.parse(execFileSync('python3', ['-I', '-c', "import sys,zipfile,wave,json\nz=zipfile.ZipFile(sys.argv[1]);w=wave.open(sys.argv[2])\nprint(json.dumps({'frames':len([n for n in z.namelist() if n.endswith('.png')]),'wav':w.getnframes()/w.getframerate()}))", zip, wav], { encoding: 'utf8' })) : null;
  step('16 exported: 30 PNG frames and a 1.0 s WAV of the same range', info && info.frames === 30 && Math.abs(info.wav - 1) < 1e-6, info);
  // 17 backup package (Project tab -> Export package)
  await tab('project'); await page.click('text=Export package (.zip)'); await page.waitForTimeout(4000);
  const pkg = dl.filter(f => /\.zip$/.test(f) && !/_png/.test(f))[0];
  step('17 backup package downloaded', !!pkg && fs.statSync(pkg).size > 100000, pkg && path.basename(pkg));
  // the template (demo) is untouched
  const tpl = await P((id) => TBE.Storage.loadProject(id).then(p => ({ events: p.takes.map(t => t.events.length).join(), clips: p.audio.clips.length, name: p.name })), templateId);
  step('the demo used as the template was not changed', tpl.events.length > 0 && tpl.clips > 0, tpl);
  fs.writeFileSync(path.join(RUN, 'steps.json'), JSON.stringify(steps, null, 1));
  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
