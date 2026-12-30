const __T = require('../lib/common');
/* Phase 8 checkpoint B: measure small (demo), medium (2 min) and large (8 min) projects */
const { launch, check, done } = require('../lib/common');
(async () => {
  const sizes = [{ key: 'small (demo 31 s)', demo: true }, { key: 'medium (2 min)', minutes: 2, scenes: 4, speakers: 3, videos: 1, density: 10 }, { key: 'large (8 min)', minutes: 8, scenes: 8, speakers: 4, videos: 3, density: 22 }];
  const out = {};
  for (const sz of sizes) {
    const { ctx, page, errs } = await launch();
    await page.addScriptTag({ path: require('path').join(__dirname, 'gen.js') });
    if (!sz.demo) {
      const t0 = Date.now();
      await page.evaluate(async (o) => { const p = await GEN.make(o); TBE.app.loadProjectObject(p, 'perf'); }, sz);
      await page.waitForFunction(() => TBE.app.store.project.audio.clips.every(c => TBE.audio.peekAnalysis(c.mediaId)), null, { timeout: 180000 });
      await page.waitForTimeout(2000);
      out[sz.key + ' build'] = Date.now() - t0;
    } else await page.waitForFunction(() => TBE.audio.peekAnalysis('demo_dialogue_v1'), null, { timeout: 30000 });
    const r = await page.evaluate(async () => {
      const app = TBE.app, p = app.store.project, S = TBE.schema, evs = app.effectiveEvents(), L = app.transport.length();
      const res = { len: +L.toFixed(1), elements: p.elements.length, events: evs.length, clips: p.audio.clips.length, json: JSON.stringify(p).length };
      const E = new TBE.Evaluator();
      let t0 = performance.now(); E.prepare(p, evs, 1); res.prepareMs = +(performance.now() - t0).toFixed(1);
      const N = 300; t0 = performance.now(); for (let i = 0; i < N; i++) E.state(p, evs, (i * 7.31) % L, 1); res.stateMs = +((performance.now() - t0) / N).toFixed(3);
      // preview render cost (paused, random positions)
      const pv = app.preview; t0 = performance.now(); for (let i = 0; i < 60; i++) { pv.frame(p, evs, (i * 13.7) % L, 1, { audioT: 0, playing: false }); } res.renderMs = +((performance.now() - t0) / 60).toFixed(2);
      // render cost while "playing" sequential frames (incl. comms waveform)
      t0 = performance.now(); for (let i = 0; i < 90; i++) pv.frame(p, evs, 20 + i / 30, 1, { audioT: 20 + i / 30, playing: true }); res.playFrameMs = +((performance.now() - t0) / 90).toFixed(2);
      t0 = performance.now(); app.timeline.render(); res.timelineMs = +(performance.now() - t0).toFixed(1);
      t0 = performance.now(); app.inspector.render(); app.panels.render(); res.panelsMs = +(performance.now() - t0).toFixed(1);
      t0 = performance.now(); app.store.commit('perf edit', pp => { pp.name = pp.name + '.'; }); res.commitMs = +(performance.now() - t0).toFixed(1);
      t0 = performance.now(); await TBE.Storage.saveProject(app.store.project); res.saveMs = +(performance.now() - t0).toFixed(1);
      // a drag on the timeline: 30 coalesced commits of one event time
      const ev0 = S.activeTake(app.store.project).events[5];
      t0 = performance.now();
      for (let i = 0; i < 30; i++) { app.store.commit('Move', pp => { S.activeTake(pp).events.forEach(e => { if (e.id === ev0.id) e.t += 0.01; }); }, { coalesce: 'perfdrag', source: 'timeline' }); await new Promise(r => requestAnimationFrame(r)); }
      res.dragFrameMs = +((performance.now() - t0) / 30).toFixed(1);
      res.dom = document.querySelectorAll('*').length;
      res.heapMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
      return res;
    });
    // 20 s of real playback: frame pacing + memory growth
    const play = await page.evaluate(async () => {
      const app = TBE.app, tr = app.transport; tr.seek(10);
      const h0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
      const times = []; let last = performance.now(), run = true;
      const tick = () => { const n = performance.now(); times.push(n - last); last = n; if (run) requestAnimationFrame(tick); };
      tr.play(10); requestAnimationFrame(tick);
      await new Promise(r => setTimeout(r, 20000)); run = false; tr.pause();
      times.sort((a, b) => a - b);
      const h1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
      return { frames: times.length, medianMs: +times[Math.floor(times.length / 2)].toFixed(1), p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(1), heapGrowMB: Math.round((h1 - h0) / 1048576) };
    });
    // scrubbing: 40 random seeks, time until the preview drew
    const scrub = await page.evaluate(async () => {
      const app = TBE.app, L = app.transport.length(); let tot = 0;
      for (let i = 0; i < 40; i++) { const t0 = performance.now(); app.transport.seek((i * 17.3) % L); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); tot += performance.now() - t0; }
      return +(tot / 40).toFixed(1);
    });
    out[sz.key] = Object.assign(r, { play, scrubMs: scrub, errors: errs.length });
    console.log(sz.key, JSON.stringify(out[sz.key]));
    await ctx.close();
  }
  require('fs').writeFileSync(__T.out('phase8/perf-result.json'), JSON.stringify(out, null, 2));
})();
