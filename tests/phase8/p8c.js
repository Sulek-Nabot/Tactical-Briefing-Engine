const __T = require('../lib/common');
// Phase 8 checkpoint C+D: usability + cinematic polish
const { launch, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await launch();
  // C1 deck status strip
  await page.evaluate(() => { const app = TBE.app; app.transport.seek(9.0); });
  await page.waitForTimeout(700);
  const st = await page.evaluate(() => Array.from(document.querySelectorAll('.deck-status .dst-chip')).map(c => c.textContent));
  check('C1 deck status strip shows take / scene / speaker / camera / save', st.length === 5 && /TAKE.+event/.test(st[0]) && /SCENE/.test(st[1]) && /SPEAKER/.test(st[2]) && /CAMERA/.test(st[3]), st);
  const st2 = await page.evaluate(async () => { const app = TBE.app; app.transport.seek(17.3); await new Promise(r => setTimeout(r, 600)); return document.querySelector('.dst-speaker b').textContent; });
  check('C1b speaker chip follows the playhead (Cho at 17.3 s)', /CHO|KIMBALL/i.test(st2), st2);
  // C2 welcome box on first start
  const wel = await page.evaluate(() => !!document.querySelector('#leftBody .welcome'));
  check('C2 first-start welcome box shown', wel);
  // C3 scenes filter
  const f = await page.evaluate(async () => {
    const inp = document.querySelector('.tree-find'); inp.value = 'route'; inp.dispatchEvent(new Event('input'));
    const rows = Array.from(document.querySelectorAll('.tree .item')), vis = rows.filter(r => r.style.display !== 'none');
    const res = { total: rows.length, visible: vis.length, names: vis.map(r => r.querySelector('.nm').textContent), focus: document.activeElement === inp, info: document.querySelector('.tree-find-n').textContent };
    inp.value = ''; inp.dispatchEvent(new Event('input'));
    res.after = Array.from(document.querySelectorAll('.tree .item')).filter(r => r.style.display !== 'none').length;
    return res;
  });
  check('C3 element filter narrows the list and keeps parents visible', f.visible > 0 && f.visible < f.total && f.after === f.total && f.names.some(n => /route/i.test(n)), f);
  // C4 delete confirmation for a scene
  const del = await page.evaluate(async () => {
    const app = TBE.app, p = app.store.project, sc = TBE.schema.scenes(p)[1], before = p.elements.length;
    app.sel.set('element', [sc.id]); app.deleteSelection();
    await new Promise(r => setTimeout(r, 100));
    const modal = document.querySelector('.modal'), txt = modal ? modal.textContent : '';
    const cancel = modal && Array.from(modal.querySelectorAll('button')).filter(b => /Cancel/.test(b.textContent))[0];
    if (cancel) cancel.click();
    await new Promise(r => setTimeout(r, 100));
    const still = app.store.project.elements.length === before;
    app.sel.set('element', [sc.id]); app.deleteSelection();
    await new Promise(r => setTimeout(r, 100));
    const ok = Array.from(document.querySelectorAll('.modal button')).filter(b => /^Delete$/.test(b.textContent.trim()))[0];
    if (ok) ok.click();
    await new Promise(r => setTimeout(r, 150));
    const after = app.store.project.elements.length;
    app.store.undo(); await new Promise(r => setTimeout(r, 100));
    return { modal: !!modal, txt, still, deleted: after < before, restored: app.store.project.elements.length === before };
  });
  check('C4 deleting a scene asks first, names the affected takes, Cancel keeps it, Delete + undo work', del.modal && /scene/.test(del.txt) && /event/.test(del.txt) && del.still && del.deleted && del.restored, del);
  // C5 single plain element without recorded events: no modal
  const del2 = await page.evaluate(async () => {
    const app = TBE.app; const pre = Array.from(document.querySelectorAll('.modal')).map(m => m.textContent.slice(0, 80)); if (pre.length) console.log('PRE', JSON.stringify(pre)); app.addElement('text'); await new Promise(r => setTimeout(r, 50));
    const id = app.sel.ids[0], n = app.store.project.elements.length; app.deleteSelection(); await new Promise(r => setTimeout(r, 80));
    const ms = Array.from(document.querySelectorAll('.modal')).map(m => m.textContent.slice(0, 120));
    return { modal: ms.length > 0, ms, gone: app.store.project.elements.length === n - 1 };
  });
  check('C5 deleting one fresh element needs no confirmation', !del2.modal && del2.gone, del2);
  // C6 typography presets + readability
  const ty = await page.evaluate(async () => {
    const app = TBE.app, p = app.store.project, t = p.elements.filter(e => e.type === 'text')[0];
    app.sel.set('element', [t.id]); await new Promise(r => setTimeout(r, 120));
    const sel = Array.from(document.querySelectorAll('#inspector select')).filter(s => s.options[0] && /type style/i.test(s.options[0].textContent))[0];
    const hint = document.querySelector('#inspector .readhint');
    const before = JSON.stringify([t.font, t.size, t.color]);
    sel.value = 'lower'; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 100));
    const t2 = TBE.schema.find(app.store.project, t.id);
    const res = { has: !!sel, hint: hint ? hint.textContent : '', before, after: JSON.stringify([t2.font, t2.size, t2.color]), sameColor: t2.color === t.color };
    app.store.undo(); return res;
  });
  check('C6 type style preset applies font/size and keeps the colour; readability hint shown', ty.has && /px on the 1080p output/.test(ty.hint) && /IBM Plex Mono",32/.test(ty.after) && ty.sameColor, ty);
  // C7 media tab banner: make one media missing
  const mb = await page.evaluate(async () => {
    const app = TBE.app; app.store.commit('test: dangling ref', pp => { const m = pp.elements.filter(e => e.type === 'media')[0]; m.mediaId = 'med_does_not_exist'; });
    app.panels.show('media'); await new Promise(r => setTimeout(r, 400));
    const b = document.querySelector('#leftBody .warnbox'), res = { shown: b && b.style.display !== 'none', txt: b ? b.textContent : '' };
    app.store.undo(); app.panels.show('layers'); return res;
  });
  check('C7 Media tab warns about missing media', mb.shown && /Missing media/i.test(mb.txt), mb);
  // C8 new from layout
  const nl = await page.evaluate(async () => {
    const app = TBE.app, src = app.store.project, srcId = src.id, nEl = src.elements.length, nEv = TBE.schema.activeTake(src).events.length, nClips = src.audio.clips.length;
    app.newFromLayout(); await new Promise(r => setTimeout(r, 120));
    const inp = document.querySelector('.modal input'); inp.value = 'Case two'; 
    const ok = Array.from(document.querySelectorAll('.modal button')).filter(b => b.textContent.trim() === 'OK')[0]; ok.click();
    await new Promise(r => setTimeout(r, 900));
    const p = app.store.project, music = p.audio.clips.filter(c => (p.audio.tracks.filter(t => t.id === c.trackId)[0] || {}).kind === 'music').length;
    const old = await TBE.Storage.loadProject(srcId);
    return { name: p.name, newId: p.id !== srcId, els: p.elements.length === nEl, takes: p.takes.length, events: p.takes[0].events.length, clips: p.audio.clips.length, music, nClips, nEv, oldIntact: old && TBE.schema.activeTake(old).events.length === nEv && old.audio.clips.length === nClips };
  });
  check('C8 New from layout: same elements, one empty take, narration removed, source untouched', nl.name === 'Case two' && nl.newId && nl.els && nl.takes === 1 && nl.events === 0 && nl.clips === nl.music && nl.oldIntact, nl);
  // C9 timeline fit
  const fit = await page.evaluate(() => { const tl = TBE.app.timeline; tl.setZoom(400); tl.fit(); return { pps: tl.pps, w: tl.scroll.clientWidth, len: TBE.app.transport.length() }; });
  check('C9 timeline Fit shows the whole length', Math.abs(fit.pps * fit.len - (fit.w - 24)) < 2 || fit.pps === 8, fit);
  check('no page errors', errs.length === 0, errs);
  await ctx.close();
  done();
})();
