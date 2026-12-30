const __T = require('../lib/common');
/* Phase 7 tests 5-8: clean stage, partial playback state, muted audio + waveform, export workflow */
const { open, check, done, APP } = require('../lib/common');
const fs = require('fs'), { execSync } = require('child_process');
(async () => {
  const { ctx, page, errs } = await open();
  await page.waitForFunction(() => TBE.app.store.project.elements.some(e => e.name === 'CCTV footage (placeholder)'), null, { timeout: 20000 });
  const cctv = await page.evaluate(() => TBE.app.store.project.elements.filter(e => e.name === 'CCTV footage (placeholder)')[0].id);

  /* ---------------- TEST 5: clean stage ---------------- */
  const stage = await ctx.newPage();
  const serrs = []; stage.on('pageerror', e => serrs.push(e.message)); stage.on('console', m => { if (m.type() === 'error') serrs.push(m.text()); });
  await stage.setViewportSize({ width: 1920, height: 1080 });
  await stage.goto(APP + 'stage.html?obs');
  await stage.waitForFunction(() => window.TBE_STAGE && TBE_STAGE.S.project, null, { timeout: 20000 });
  await page.evaluate(() => { const app = TBE.app; app.sel.set('element', [app.store.project.elements.filter(e => e.type === 'map')[0].id]); app.transport.seek(22.5); app.sendClock(); });
  await stage.waitForTimeout(1500);
  const cs = await stage.evaluate(() => {
    const R = TBE_STAGE.R, r = R.el.getBoundingClientRect();
    return { cursor: getComputedStyle(document.body).cursor, waiting: getComputedStyle(document.getElementById('waiting')).display, overlayKids: R.overlay.children.length, editorBits: document.querySelectorAll('.ov-handle, .ov-sel, .tbe-ghost, .tbe-editor-preview, button, input').length,
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 0) };
  });
  check('5a. stage (obs): no cursor, no waiting text, no handles / outlines / ghosts / controls', cs.cursor === 'none' && cs.waiting === 'none' && cs.overlayKids === 0 && cs.editorBits === 0, cs);
  check('5b. stage is exactly 1920x1080 at 0,0 (stage.html?obs)', JSON.stringify(cs.rect) === JSON.stringify([0, 0, 1920, 1080]), cs.rect);
  await stage.screenshot({ path: __T.out('out/stage-2250.png') });
  // a scaled stage window draws the same layout (only scaled)
  const small = await ctx.newPage(); await small.setViewportSize({ width: 1280, height: 720 });
  await small.goto(APP + 'stage.html'); await small.waitForFunction(() => window.TBE_STAGE && TBE_STAGE.S.project, null, { timeout: 20000 });
  await page.evaluate(() => TBE.app.sendClock()); await small.waitForTimeout(1500);
  const geo = async (pg) => pg.evaluate((id) => { const R = TBE_STAGE.R, n = R.nodes[id].dom.getBoundingClientRect(), s = R.el.getBoundingClientRect(), k = 1920 / s.width; return [(n.left - s.left) * k, (n.top - s.top) * k, n.width * k, n.height * k].map(v => Math.round(v)); }, cctv);
  const gBig = await geo(stage), gSmall = await geo(small);
  check('5c. scaled stage window: same layout, only scaled (footage panel box within 2 px)', gBig.every((v, i) => Math.abs(v - gSmall[i]) <= 2), { gBig, gSmall });
  await small.close();
  // blank (after the end of a range)
  await page.evaluate(() => TBE.exporter.stageBlank(TBE.app, true)); await stage.waitForTimeout(300);
  const bl = await stage.evaluate(() => getComputedStyle(document.getElementById('blank')).display);
  await page.evaluate(() => TBE.exporter.stageBlank(TBE.app, false)); await stage.waitForTimeout(300);
  const bl2 = await stage.evaluate(() => getComputedStyle(document.getElementById('blank')).display);
  check('5d. "blank" shows only the background and can be undone', bl === 'block' && bl2 === 'none', [bl, bl2]);

  /* ---------------- TEST 6: partial playback = exact state at the range start ---------------- */
  await page.evaluate(() => { const app = TBE.app; app.store.commit('range', p => { p.settings.export.start = 24.0; p.settings.export.end = 26.0; p.settings.export.leadIn = 0.5; }); app.transport.seek(3); });
  await page.evaluate(() => TBE.exporter.arm(TBE.app)); await stage.waitForTimeout(1800);
  const part = await Promise.all([page.evaluate((id) => { const p = TBE.app.store.project, st = new TBE.Evaluator().state(p, TBE.schema.activeTake(p).events, 24.0); return { cam: st.camera, n: st.nodes[id], scenes: TBE.schema.scenes(p).map(s => st.nodes[s.id].level), fx: Object.keys(st.fx.els).length }; }, cctv),
    stage.evaluate((id) => { const S = TBE_STAGE.S, c = S.clock, st = TBE_STAGE.E.state(S.project, S.events, c.t); const v = TBE_STAGE.R.nodes[id].video; return { t: c.t, running: c.running, cam: st.camera, n: st.nodes[id], scenes: TBE.schema.scenes(S.project).map(s => st.nodes[s.id].level), fx: Object.keys(st.fx.els).length, ct: v ? +v.currentTime.toFixed(3) : null }; }, cctv)]);
  const same6 = JSON.stringify(part[0].cam) === JSON.stringify(part[1].cam) && JSON.stringify(part[0].n) === JSON.stringify(part[1].n) && JSON.stringify(part[0].scenes) === JSON.stringify(part[1].scenes);
  check('6a. "Arm" shows the exact state at the range start on the stage (camera, scenes, panel box, footage clock) without playing from 00:00', part[1].t === 24 && !part[1].running && same6, { t: part[1].t, box: part[1].n.box, v: part[1].n.video });
  check('6b. the stage video element sits on the right source frame (play from 1.0 at 22.0 -> 3.0 s at 24.0)', Math.abs(part[1].ct - 3.0) < 0.05, part[1].ct);
  // play the range: lead-in, play, stop at the end, hold
  await page.evaluate(() => TBE.exporter.play(TBE.app));
  await page.waitForTimeout(250);
  const lead = await page.evaluate(() => ({ playing: TBE.app.transport.playing, t: TBE.app.transport.now(), st: TBE.exporter.lastStatus }));
  await page.waitForTimeout(3200);
  const endS = await page.evaluate(() => ({ playing: TBE.app.transport.playing, t: TBE.app.transport.now(), st: TBE.exporter.lastStatus }));
  const stEnd = await stage.evaluate(() => ({ t: TBE_STAGE.S.clock.t, running: TBE_STAGE.S.clock.running }));
  check('6c. "Play range": holds the first frame during the lead-in, then plays and stops by itself at the range end', !lead.playing && lead.t === 24 && /LEAD-IN/.test(lead.st) && !endS.playing && Math.abs(endS.t - 26) < 1e-6 && /DONE/.test(endS.st) && !stEnd.running && Math.abs(stEnd.t - 26) < 1e-6, { lead, endS, stEnd });

  /* ---------------- TEST 7: audio muted, waveform still reacts ---------------- */
  const au = await page.evaluate(() => {
    const app = TBE.app, p = app.store.project, C = TBE.clips;
    const comms = p.elements.filter(e => e.type === 'comms')[0], jane = p.speakers[0].id;
    const lvl = t => C.level(p, t, comms.wave, jane);
    const before = { plan: C.plan(p).length, lvl: lvl(4.0) };
    app.store.commit('mute', pp => { pp.audio.cats.narration.on = false; pp.audio.cats.narration.muteHere = true; });
    app.transport.applyVolumes();
    const after = { plan: C.plan(app.store.project).length, planIgnore: C.plan(app.store.project, { ignoreCats: true }).length, lvl: lvl(4.0), bus: app.transport.engine.buses ? app.transport.engine.buses.narration.gain.value : app.transport.engine.busVol.narration };
    // the panel picture: the comms waveform canvas is inked while the (silent) clip plays
    app.transport.seek(4.0);
    return { before, after };
  });
  await page.waitForTimeout(1000);
  const ink = await page.evaluate(() => { const R = TBE.app.preview.R, n = Object.values(R.nodes).filter(x => x.type === 'comms')[0]; const c = n.dom.querySelector('canvas'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) k++; return k; });
  check('7a. narration category off: not played / exported (plan empty) - mute-here sets its bus to 0', au.before.plan === 3 && au.after.plan === 0 && au.after.planIgnore === 3 && au.after.bus === 0, au);
  check('7b. the comms waveform still reacts to the analysed recording (same level as before)', au.before.lvl > 0.2 && Math.abs(au.before.lvl - au.after.lvl) < 1e-9 && ink > 50, { lvl: [au.before.lvl, au.after.lvl], ink });
  await page.evaluate(() => TBE.app.store.commit('unmute', pp => { pp.audio.cats.narration.on = true; pp.audio.cats.narration.muteHere = false; }));

  /* ---------------- TEST 8: export workflow (PNG frames + WAV of the range) ---------------- */
  const P7 = require('path').join(__T.OUT, 'p7-' + Date.now()); fs.mkdirSync(P7, { recursive: true });
  page.on('download', d => d.saveAs(P7 + '/' + d.suggestedFilename()));
  const t0 = Date.now();
  const fr = await page.evaluate(async () => { const r = await TBE.exporter.exportFrames(TBE.app, { start: 1.0, end: 1.4, fps: 30, bg: 'transparent', target: 'zip' }); return r; });
  await page.waitForTimeout(1500);
  const frMs = Date.now() - t0;
  const zips = fs.readdirSync(P7).filter(f => /_png\.zip$/.test(f));
  let pngInfo = null;
  if (zips.length) {
    execSync('mkdir -p "' + P7 + '/png" && cd "' + P7 + '/png" && unzip -q ../' + zips[0]);
    pngInfo = JSON.parse(execSync(`python3 -c "
import glob,json
from PIL import Image
import numpy as np
fs=sorted(glob.glob('${P7}/png/*.png'));out=[]
for f in fs:
  im=Image.open(f); a=np.array(im)
  out.append([f.split('/')[-1], im.mode, im.size, int((a[:,:,3]==0).mean()*1000)/10, int((a[:,:,3]==255).mean()*1000)/10, float(a[:,:,:3].mean())])
d=float(np.abs(np.array(Image.open(fs[0])).astype(int)-np.array(Image.open(fs[-1])).astype(int)).mean()) if len(fs)>1 else 0
print(json.dumps({'frames':out,'diff':d}))
"`).toString());
  }
  check('8a. PNG sequence: 12 numbered RGBA 1920x1080 frames (0.4 s at 30 fps) in a ZIP', fr.n === 12 && pngInfo && pngInfo.frames.length === 12 && pngInfo.frames[0][0] === 'frame_00001.png' && pngInfo.frames.every(f => f[1] === 'RGBA' && f[2][0] === 1920 && f[2][1] === 1080), { n: fr.n, first: pngInfo && pngInfo.frames[0], ms: frMs });
  const fr2 = await page.evaluate(async () => (await TBE.exporter.exportFrames(TBE.app, { start: 22.0, end: 22.1, fps: 30, bg: 'transparent', target: 'zip' })).n);
  check('8b. transparent background really transparent, picture really there, frames change over time', pngInfo && pngInfo.frames[0][3] > 30 && pngInfo.frames[0][4] > 0.5 && pngInfo.diff > 0.05, pngInfo && { transparentPct: pngInfo.frames[0][3], opaquePct: pngInfo.frames[0][4], diff: pngInfo.diff });
  const still = await page.evaluate(async () => { const b = await TBE.exporter.exportStill(TBE.app, 1.5, 'chroma'); return b.size; });
  await page.waitForTimeout(800);
  const chromaPng = fs.readdirSync(P7).filter(f => /_chroma\.png$/.test(f))[0];
  const chroma = chromaPng ? JSON.parse(execSync(`python3 -c "
from PIL import Image;import numpy as np,json
a=np.array(Image.open('${P7}/${chromaPng}').convert('RGB')).astype(int)
g=((a[:,:,0]<10)&(a[:,:,1]>245)&(a[:,:,2]<10)).mean()
print(json.dumps({'green':float(g),'corner':a[5,5].tolist()}))"`).toString()) : null;
  check('8c. chroma still: default key colour #00FF00 fills the background', chroma && chroma.green > 0.3 && JSON.stringify(chroma.corner) === '[0,255,0]', chroma);
  const wav = await page.evaluate(async () => { await TBE.exporter.exportAudio(TBE.app, 'mix', { start: 2.0, end: 6.0 }); return 1; });
  await page.waitForTimeout(1200);
  const wavF = fs.readdirSync(P7).filter(f => /_mix_.*\.wav$/.test(f))[0];
  const wavInfo = wavF ? JSON.parse(execSync(`python3 -c "
import wave,json,numpy as np
w=wave.open('${P7}/${wavF}');n=w.getnframes();sr=w.getframerate();d=np.frombuffer(w.readframes(n),dtype=np.int16).reshape(-1,w.getnchannels())[:,0].astype(float)/32768
print(json.dumps({'dur':n/sr,'sr':sr,'rms_first_0_5':float(np.sqrt((d[:int(0.5*sr)]**2).mean())),'rms_after_1':float(np.sqrt((d[int(1.0*sr):int(3.0*sr)]**2).mean()))}))"`).toString()) : null;
  check('8d. WAV of the range: exactly 4.0 s, silent before the first clip (2.6), sound after it', wavInfo && Math.abs(wavInfo.dur - 4.0) < 0.001 && wavInfo.rms_first_0_5 < 1e-4 && wavInfo.rms_after_1 > 0.003, wavInfo);
  check('no page errors (panel + stage)', errs.length === 0 && serrs.length === 0, errs.concat(serrs).slice(0, 6));
  await ctx.close(); done();
})();
