const __T = require('../lib/common');
/* Test 9: portability (package / JSON / library template), import validation, backward compatibility */
const { chromium } = require('playwright');
const { check, done } = require('../lib/common');
const fs = require('fs');
const NEW = __T.url(__T.withDemo('index.html')), OLD = __T.oldApp('phases3-5') + 'index.html';
async function launch(url) {
  const ctx = await chromium.launchPersistentContext(__T.tmp('profile-p9-') + Date.now() + Math.floor(Math.random() * 999), { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] || await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 1, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
async function importFile(page, path) {
  await page.evaluate(() => TBE.app.panels.show('project'));
  const fc = page.waitForEvent('filechooser');
  await page.click('text=Import project (.json / .zip)…');
  await (await fc).setFiles(path);
}
const OUT = (__T.OUT + '/out9/'); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
(async () => {
  /* ---- A: prepare: an extra imported picture, a template, a preset, then export package / json / template ---- */
  let A = await launch(NEW);
  A.page.on('download', d => d.saveAs(OUT + d.suggestedFilename()));
  const prep = await A.page.evaluate(async () => {
    const app = TBE.app, S = TBE.schema;
    const c = document.createElement('canvas'); c.width = 64; c.height = 40; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 64, 40);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const res = await TBE.io.importFiles(app, [new File([blob], 'my-own-evidence.png', { type: 'image/png' })]);
    const map = app.store.project.elements.filter(e => e.type === 'scene' && e.name === 'Tactical map')[0];
    app.store.commit('add', p => { p.elements.push(S.newElement('media', { name: 'My evidence', parentId: map.id, mediaId: res[0].id, x: 100, y: 100 })); });
    const p = app.store.project;
    TBE.dialogs.prompt = (t, v) => Promise.resolve(v);              // auto-answer the name prompts
    await TBE.library.saveTemplate(app, map.id);
    const cctv = p.elements.filter(e => e.name === 'CCTV footage (placeholder)')[0];
    await TBE.library.savePreset(app, [cctv.id]);
    const lib = await TBE.library.load();
    await TBE.library.exportItem(app, lib.templates[0]);
    await TBE.io.exportPackage(app);
    TBE.io.saveJSON(app.store.project);
    return { imgId: res[0].id, nEl: p.elements.length, ids: p.elements.map(e => e.id), media: Object.keys(p.media).sort(), events: p.takes.map(t => t.events.length), cues: p.deck.cues.length, tpl: lib.templates.length, pre: lib.presets.length, groups: p.elements.filter(e => e.groupId).length };
  });
  await A.page.waitForTimeout(3000);
  check('9a. template + preset saved in the library, package / json / template exported', prep.tpl === 1 && prep.pre === 1 && fs.readdirSync(OUT).some(f => /\.tbe\.zip$/.test(f)) && fs.readdirSync(OUT).some(f => /\.tbe\.json$/.test(f)) && fs.readdirSync(OUT).some(f => /\.tbe-template\.zip$/.test(f)), fs.readdirSync(OUT));
  await A.ctx.close();
  const pkg = OUT + fs.readdirSync(OUT).filter(f => /\.tbe\.zip$/.test(f))[0], json = OUT + fs.readdirSync(OUT).filter(f => /\.tbe\.json$/.test(f))[0], tpl = OUT + fs.readdirSync(OUT).filter(f => /\.tbe-template\.zip$/.test(f))[0];

  /* ---- B: "cleared storage" (a brand-new browser profile): the package restores everything ---- */
  let B = await launch(NEW);
  await importFile(B.page, pkg);
  await B.page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.name === 'My evidence'), null, { timeout: 20000 });
  await B.page.waitForTimeout(1500);
  const b = await B.page.evaluate(async (imgId) => {
    const app = TBE.app, p = app.store.project, recs = await Promise.all(Object.keys(p.media).map(id => TBE.Storage.getMedia(id)));
    const cctv = p.elements.filter(e => e.name === 'CCTV footage (placeholder)')[0];
    app.transport.seek(23.0); await new Promise(r => setTimeout(r, 1500));
    const v = app.preview.R.nodes[cctv.id].video;
    return { nEl: p.elements.length, ids: p.elements.map(e => e.id), media: Object.keys(p.media).sort(), stored: recs.every(r => r && r.blob && r.blob.size > 0), img: !!(await TBE.Storage.getMedia(imgId)), events: p.takes.map(t => t.events.length), cues: p.deck.cues.length, groups: p.elements.filter(e => e.groupId).length, missing: TBE.schema.lastReport.missing.length, video: v ? [v.readyState, +v.currentTime.toFixed(2)] : null };
  }, prep.imgId);
  check('9b. package in a clean browser: same elements (same ids), media, takes, events, buttons, groups', b.nEl === prep.nEl && JSON.stringify(b.ids) === JSON.stringify(prep.ids) && JSON.stringify(b.media) === JSON.stringify(prep.media) && JSON.stringify(b.events) === JSON.stringify(prep.events) && b.cues === prep.cues && b.groups === prep.groups, { b: [b.nEl, b.media.length, b.events, b.groups], a: [prep.nEl, prep.media.length, prep.events, prep.groups] });
  check('9c. every media file restored from the ZIP (stable ids), the footage plays at the right frame', b.stored && b.img && b.missing === 0 && b.video && b.video[0] >= 2 && Math.abs(b.video[1] - 2.0) < 0.06, { stored: b.stored, video: b.video });
  // importing the same package again never overwrites: it becomes a copy
  await importFile(B.page, pkg);
  await B.page.waitForFunction(() => / \(imported\)$/.test(TBE.app.store.project.name), null, { timeout: 20000 });
  const copies = await B.page.evaluate(async () => (await TBE.Storage.listProjects()).length);
  check('9d. importing it again keeps the first one (a copy "(imported)" with a new id)', copies >= 2, copies);
  await B.ctx.close();

  /* ---- C: settings-only JSON in a clean browser: the missing picture is reported by name ---- */
  let C = await launch(NEW);
  await importFile(C.page, json);
  await C.page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.name === 'My evidence'), null, { timeout: 20000 });
  await C.page.waitForTimeout(1500);
  const c = await C.page.evaluate(() => ({ log: TBE.dialogs && document.getElementById('statusMsg').textContent, logs: TBE.logHistory.map(x => x.msg).join(' | ') }));
  const allText = c.log + ' ' + c.logs;
  check('9e. JSON without media: warns which file is missing (by name)', /my-own-evidence\.png/.test(allText), c.log);
  // template from the other browser: imported with its media, inserted with fresh ids
  const tplB64 = fs.readFileSync(tpl).toString('base64');
  await C.page.evaluate(async (b64) => { const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)); await TBE.library.importFile(TBE.app, new File([bin], 'tactical-map.tbe-template.zip', { type: 'application/zip' })); }, tplB64);
  await C.page.waitForFunction(async () => (await TBE.library.load()).templates.length === 1, null, { timeout: 20000 });
  const ins = await C.page.evaluate(async () => {
    const app = TBE.app, lib = await TBE.library.load(), before = app.store.project.elements.length, scenesBefore = TBE.schema.scenes(app.store.project).length;
    await TBE.library.insert(app, lib.templates[0]);
    const p = app.store.project, sc = TBE.schema.scenes(p)[scenesBefore];
    const kids = p.elements.filter(e => TBE.schema.sceneOf(p, e) === sc);
    const ids = new Set(p.elements.map(e => e.id));
    const grp = kids.filter(e => e.type === 'group')[0], members = p.elements.filter(e => grp && e.groupId === grp.id);
    const link = kids.filter(e => e.type === 'link')[0];
    const ev = kids.filter(e => e.name === 'My evidence')[0];
    return { added: p.elements.length - before, scene: sc && sc.name, unique: ids.size === p.elements.length, members: members.length, membersInNewScene: members.every(m => TBE.schema.sceneOf(p, m) === sc), linkEnds: link ? [!!TBE.schema.find(p, link.from.id), !!TBE.schema.find(p, link.to.id), kids.some(k => k.id === link.from.id)] : null,
      media: ev ? !!(await TBE.Storage.getMedia(ev.mediaId)) : false, cueTargets: p.deck.cues.filter(c => c.label === 'SURVEILLANCE INSPECTION').length };
  });
  check('9f. template (exported in another browser) imports with its media and inserts as a new scene with fresh, relinked ids', ins.added > 5 && ins.scene === 'Tactical map' && ins.unique && ins.members === 2 && ins.membersInNewScene && ins.linkEnds && ins.linkEnds.every(Boolean) && ins.media, ins);
  await C.ctx.close();

  /* ---- D: backward compatibility: a phase 3-5 project plays the same in the old and the new engine ---- */
  const fixture = __T.fix('phase35-genuine.tbe.zip');
  const probe = async (url) => {
    const X = await launch(url);
    await importFile(X.page, fixture);
    await X.page.waitForFunction(() => / \(imported\)$|phase|DEMO/.test(TBE.app.store.project.name) && TBE.app.store.project.takes.length >= 1, null, { timeout: 20000 });
    await X.page.waitForTimeout(1500);
    const r = await X.page.evaluate(() => {
      const p = TBE.app.store.project, evs = TBE.schema.activeTake(p).events, E = new TBE.Evaluator(), out = {};
      [0.5, 3.0, 5.2, 7.0, 9.6, 12.4, 14.0, 15.4, 16.6, 18.8, 20.0].forEach(t => { const s = E.state(p, evs, t); out[t] = { cam: Object.values(s.camera).map(v => Math.round(v * 1000) / 1000), lv: p.elements.map(e => Math.round(s.nodes[e.id].eff * 1000) / 1000), spk: Object.values(s.speakers).map(x => x.speaker), foc: s.focus ? s.focus.target + ':' + Math.round(s.focus.level * 100) : '' }; });
      return { v: p.version, n: p.elements.length, ev: evs.length, out, fresh: p.elements.every(e => e.type === 'scene' ? (e.fx && e.transition && e.hold === 0) : (e.groupId === null && e.fx && typeof e.fx === 'object')), cats: !!(p.audio.cats && p.audio.cats.video) };
    });
    await X.ctx.close();
    return r;
  };
  const oldR = await probe(OLD), newR = await probe(NEW);
  const diffs = Object.keys(oldR.out).filter(t => JSON.stringify(oldR.out[t]) !== JSON.stringify(newR.out[t]));
  check('9g. phase 3-5 package migrates to version 4 (groups / effects / audio categories filled in, nothing lost)', oldR.v === 3 && newR.v === 4 && newR.fresh && newR.cats && newR.n === oldR.n && newR.ev === oldR.ev, { old: [oldR.v, oldR.n, oldR.ev], neu: [newR.v, newR.n, newR.ev] });
  check('9h. ... and plays exactly as in the phase 3-5 engine (visibility, camera, speakers, focus at 11 moments)', diffs.length === 0, diffs.map(t => ({ t, old: oldR.out[t], neu: newR.out[t] })).slice(0, 2));
  done();
})();
