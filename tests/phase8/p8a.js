const __T = require('../lib/common');
/* Phase 8 checkpoint A: data safety */
const { launch, ready, hook, check, done, APP } = require('../lib/common');
const fs = require('fs');
(async () => {
  const prof = __T.tmp('profile-a-') + Date.now();
  /* 1. close the tab right after an edit (before the 0.8 s autosave) -> nothing is lost */
  let A = await launch(prof);
  await A.page.evaluate(() => TBE.app.store.commit('rename', p => { p.name = 'CLOSE TEST 1'; }));
  await A.page.close({ runBeforeUnload: true });
  await new Promise(r => setTimeout(r, 1500));       // the TAB closed - the browser itself keeps running for a moment, as on a real PC
  await A.ctx.close();
  A = await launch(prof, null);
  await A.page.goto(APP + 'index.html');
  await A.page.waitForFunction(() => document.querySelector('.modal') || (window.TBE && TBE.app && TBE.app.store.project), null, { timeout: 30000 });
  await A.page.waitForTimeout(1000);
  // if the IndexedDB write did not finish, the emergency copy is offered -> take the newer version
  const modal = await A.page.evaluate(() => !!document.querySelector('.modal') && /Unsaved changes found/.test(document.querySelector('.modal').textContent));
  if (modal) { await A.page.click('.modal button:has-text("Use the newer version")'); await A.page.waitForFunction(() => TBE.app.store.project, null, { timeout: 10000 }); await A.page.waitForTimeout(1500); }
  const n1 = await A.page.evaluate(() => TBE.app.store.project.name);
  check('A1. a change made just before closing the tab survives (saved or recovered' + (modal ? ' via the recovery dialog' : ' directly') + ')', n1 === 'CLOSE TEST 1', n1);
  /* emergency copy path forced: simulate a lost IndexedDB write */
  const em = await A.page.evaluate(() => {
    const p = JSON.parse(JSON.stringify(TBE.app.store.project)); p.name = 'EMERGENCY ONLY';
    localStorage.setItem('tbe-emergency-copy', JSON.stringify({ id: p.id, name: p.name, time: new Date(Date.now() + 60000).toISOString(), data: p }));
    return true;
  });
  await A.page.reload(); await A.page.waitForFunction(() => document.querySelector('.modal') || (window.TBE && TBE.app && TBE.app.store.project), null, { timeout: 30000 }); await A.page.waitForTimeout(1000);
  const em2 = await A.page.evaluate(() => ({ modal: !!document.querySelector('.modal') && /Unsaved changes found/.test(document.querySelector('.modal').textContent), projectBefore: !!TBE.app.store.project }));
  if (em2.modal) { await A.page.click('.modal button:has-text("Use the newer version")'); await A.page.waitForFunction(() => TBE.app.store.project, null, { timeout: 10000 }); await A.page.waitForTimeout(1500); }
  const em3 = await A.page.evaluate(async () => { const p = TBE.app.store.project; const rp = await TBE.Storage.listRestorePoints(p.id); return { name: p.name, rp: rp.map(r => r.label + ':' + r.name), saved: TBE.app.isSaved() }; });
  check('A2. emergency copy newer than the saved project -> recovery dialog; "use newer" restores it, the older version stays a restore point', em2.modal && em3.name === 'EMERGENCY ONLY' && em3.rp.some(x => /:CLOSE TEST 1$/.test(x)) && em3.saved, em3);
  /* 2. restore points open as a copy */
  const rp = await A.page.evaluate(async () => {
    const app = TBE.app, id = app.store.project.id;
    const list = await TBE.Storage.listRestorePoints(id);
    const before = (await TBE.Storage.listProjects()).length;
    const old = await TBE.Storage.getRestorePoint(id, list[list.length - 1].index);
    return { n: list.length, before, oldName: old && old.name };
  });
  check('A3. restore points exist for the project (opened, before recovery ...)', rp.n >= 2 && !!rp.oldName, rp);
  /* 3. two tabs: the second asks; "continue here" -> first stops saving after saving its last change */
  await A.page.evaluate(() => TBE.app.store.commit('rename', p => { p.name = 'TWO TABS'; }));
  const B = await A.ctx.newPage(); const berrs = []; hook(B, berrs);
  await B.goto(APP + 'index.html');
  await B.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project, null, { timeout: 30000 });
  await B.waitForSelector('.modal:has-text("already open")', { timeout: 8000 });
  await B.click('.modal button:has-text("Continue in this tab")');
  await B.waitForTimeout(3500);
  const ta = await A.page.evaluate(() => ({ ro: !!TBE.app.readOnly, bar: !!document.getElementById('readOnlyBar'), save: document.getElementById('saveState').textContent }));
  const tb = await B.evaluate(() => ({ ro: !!TBE.app.readOnly, name: TBE.app.store.project.name }));
  check('A4. second tab: dialog; "Continue in this tab" -> the first tab stops saving (red notice), the second has its latest change', ta.ro && ta.bar && /NOT SAVING/.test(ta.save) && !tb.ro && tb.name === 'TWO TABS', { ta, tb });
  const ro = await A.page.evaluate(async () => { TBE.app.store.commit('rename', p => { p.name = 'SHOULD NOT SAVE'; }); await new Promise(r => setTimeout(r, 1500)); const p = await TBE.Storage.loadProject(TBE.app.store.project.id); return p.name; });
  check('A5. the read-only tab never writes to storage', ro === 'TWO TABS', ro);
  await B.close();
  /* 4. damaged files */
  const bad = await A.page.evaluate(async () => {
    const out = {}, io = TBE.io, app = TBE.app;
    const tryImp = async (name, blob) => { try { await io.importProject(app, new File([blob], name)); return 'accepted'; } catch (e) { return e.message; } };
    out.notzip = await tryImp('x.tbe.zip', new Blob(['hello world, not a zip']));
    out.json = await tryImp('x.tbe.json', new Blob(['{ broken json']));
    out.other = await tryImp('x.json', new Blob([JSON.stringify({ format: 'something-else', elements: [] })]));
    const good = await TBE.zip.write([{ name: 'project.json', data: JSON.stringify(app.store.project) }, { name: 'media/abc__x.png', data: new Blob([new Uint8Array(5000)]) }]);
    out.truncated = await tryImp('cut.tbe.zip', good.slice(0, good.size - 3000));
    const tpl = await TBE.zip.write([{ name: 'template.json', data: '{}' }]);
    out.template = await tryImp('t.zip', tpl);
    return out;
  });
  check('A6. damaged / wrong files give a plain explanation (no crash, nothing overwritten)', /not a ZIP/i.test(bad.notzip) && /damaged or not JSON/.test(bad.json) && /another tool/.test(bad.other) && /damaged or incomplete|not a ZIP/i.test(bad.truncated) && /scene template/.test(bad.template), bad);
  /* 5. package import never overwrites a different file that uses the same media id; same names get (2) */
  const col = await A.page.evaluate(async () => {
    const app = TBE.app, S = TBE.schema, U = TBE.util;
    const mk = (color) => new Promise(r => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 40, 30); c.toBlob(r, 'image/png'); });
    const b1 = await mk('#f00'), b2 = await mk('#00f');
    const big = new Blob([b2, new Uint8Array(777)], { type: 'image/png' });            // different size than b1
    await TBE.Storage.saveMedia({ id: 'med_clash1', blob: b1, name: 'clash.png', mime: 'image/png', kind: 'image', size: b1.size });
    const p = S.newProject('Clash test'); p.media.med_clash1 = { id: 'med_clash1', name: 'clash.png', kind: 'image', mime: 'image/png' };
    p.elements.push(S.newElement('media', { parentId: p.elements[0].id, mediaId: 'med_clash1' }));
    const zip = await TBE.zip.write([{ name: 'project.json', data: JSON.stringify(p) }, { name: 'media/med_clash1__clash.png', data: big }]);
    const imp = await TBE.io.importProject(app, new File([zip], 'clash.tbe.zip'));
    const mine = await TBE.Storage.getMedia('med_clash1');
    const newId = Object.keys(imp.media)[0], theirs = await TBE.Storage.getMedia(newId);
    const el = imp.elements.filter(e => e.type === 'media')[0];
    // same name twice
    const p2 = S.newProject('Clash test');
    const imp2 = await TBE.io.importProject(app, new File([JSON.stringify(p2)], 'x.tbe.json'));
    await TBE.Storage.saveProject(imp); 
    const imp3 = await TBE.io.importProject(app, new File([JSON.stringify(Object.assign(S.newProject('Clash test'), {}))], 'y.tbe.json'));
    return { mineSize: mine.blob.size, b1: b1.size, newId, theirsSize: theirs && theirs.blob.size, big: big.size, elId: el.mediaId, n2: imp2.name, n3: imp3.name };
  });
  check('A7. an imported package with a DIFFERENT file under an existing media id is stored under a new id (the existing file is untouched)', col.mineSize === col.b1 && col.newId !== 'med_clash1' && col.theirsSize === col.big && col.elId === col.newId, col);
  check('A8. importing a project whose name already exists gives it a new name ("… (2)")', col.n3 === 'Clash test (2)', [col.n2, col.n3]);
  /* 6. log: repeated messages are counted, friendly quota message */
  const lg = await A.page.evaluate(() => {
    const n0 = TBE.logHistory.length;
    for (let i = 0; i < 25; i++) TBE.log('warn', 'Same warning');
    const e = new Error('QuotaExceededError: the quota has been exceeded'); e.name = 'QuotaExceededError';
    return { added: TBE.logHistory.length - n0, count: TBE.logHistory[TBE.logHistory.length - 1].count, bar: document.getElementById('statusMsg').textContent, quota: TBE.Storage.explain(e).message };
  });
  check('A9. the same message 25 times = one log line "(×25)"; storage-full errors are explained', lg.added === 1 && lg.count === 25 && /×25/.test(lg.bar) && /storage is full/.test(lg.quota), lg);
  check('no page errors', A.errs.length === 0 && berrs.length === 0, A.errs.concat(berrs).slice(0, 5));
  await A.ctx.close();
  /* 7. a damaged project in storage does not block the start */
  const C = await launch(__T.tmp('profile-c-') + Date.now());
  await C.page.evaluate(async () => {
    await TBE.Storage.put('projects', 'prj_broken', { id: 'prj_broken', name: 'Broken', modified: new Date(Date.now() + 1e6).toISOString(), data: 'garbage - not a project object' });
    await TBE.Storage.setMeta('lastProjectId', 'prj_broken');
  });
  await C.page.reload(); await C.page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project, null, { timeout: 30000 }); await C.page.waitForTimeout(1500);
  const c = await C.page.evaluate(() => ({ name: TBE.app.store.project.name, log: TBE.logHistory.map(e => e.msg).join(' | ') }));
  check('A10. a damaged saved project is skipped with a message; another project opens', c.name !== 'Broken' && /could not be opened/.test(c.log), c.name);
  await C.ctx.close();
  done();
})();
