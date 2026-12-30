const __T = require('../lib/common');
const { open, check, done } = require('../lib/common');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, page, errs } = await open();
  await sleep(1200);
  await page.click('#leftTabs button[data-tab=audio]'); await sleep(200);
  const audioTab = await page.evaluate(() => document.getElementById('leftBody').innerText);
  check('Audio tab: narration, editing options, music (OFF), export', /Narration & dialogue/i.test(audioTab) && /Speaker display/i.test(audioTab) && /Background music\s*OFF/i.test(audioTab) && /Export audio for DaVinci Resolve/i.test(audioTab), audioTab.slice(0, 160).replace(/\n/g, ' | '));
  // music toggle via UI
  await page.locator('#leftBody .field:has(label:text-is("Music on")) input').check(); await sleep(150);
  check('Audio tab: "Music on" switch works', await page.evaluate(() => TBE.app.store.project.audio.music.enabled === true));
  await page.locator('#leftBody .field:has(label:text-is("Music on")) input').uncheck(); await sleep(150);
  // export narration WAV via the timeline menu
  await page.click('#tlAudioBar button:has-text("Export WAV")'); await sleep(150);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.menu button:has-text("Narration only")')]);
  const path = __T.out('phase2/' + dl.suggestedFilename()); await dl.saveAs(path);
  const fs = require('fs'), buf = fs.readFileSync(path);
  const sr = buf.readUInt32LE(24), bytes = buf.readUInt32LE(40), secs = bytes / (sr * 2 * 2);
  check('Export WAV (narration): valid 16-bit stereo WAV covering the whole briefing', buf.toString('ascii', 0, 4) === 'RIFF' && Math.abs(secs - 31) < 0.01, { file: dl.suggestedFilename(), sr, secs: +secs.toFixed(3) });
  // clip inspector
  await page.click('.tl-clip:has(.cl-name:text-is("Jane 2"))'); await sleep(200);
  const insp = await page.evaluate(() => document.getElementById('inspector').innerText);
  check('Clip inspector: timing, source in/out, sound, speaker', /Starts at/.test(insp) && /In-point/.test(insp) && /Out-point/.test(insp) && /Fade in/.test(insp) && /Speaker/.test(insp) && /feeds 3 clip/.test(insp), insp.slice(0, 120).replace(/\n/g, ' | '));
  await page.screenshot({ path: __T.out('phase2/clip-inspector.png') });
  // track inspector
  await page.click('.tl-lab.audio .nm'); await sleep(200);
  check('Track inspector', /Track volume/.test(await page.evaluate(() => document.getElementById('inspector').innerText)));
  // speaker: status button places a status event (EDIT mode)
  await page.click('#leftTabs button[data-tab=speakers]'); await sleep(150);
  await page.click('#leftBody .li >> nth=1'); await sleep(150);
  const n0 = await page.evaluate(() => TBE.schema.activeTake(TBE.app.store.project).events.length);
  await page.evaluate(() => TBE.app.transport.seek(5));
  await page.click('#inspector button:has-text("SIGNAL LOST")'); await sleep(150);
  const st = await page.evaluate(() => { const p = TBE.app.store.project, e = TBE.schema.activeTake(p).events.filter(x => x.a === 'status').pop(); return { n: TBE.schema.activeTake(p).events.length, e: e && [e.t, e.p.status, e.p.speaker === p.speakers[1].id], chip: !!document.querySelector('.tl-ev.status') }; });
  check('Speaker inspector: SIGNAL LOST button places a status event (+ timeline chip)', st.n === n0 + 1 && st.e[0] === 5 && st.e[1] === 'lost' && st.e[2] && st.chip, st);
  const statusUi = await page.evaluate(() => document.querySelectorAll('#leftBody .strow').length);
  check('Speakers tab: editable status list (6 defaults + the demo ANALYZING / IN PURSUIT)', statusUi === 8, statusUi);
  // cue with a status action fires in LIVE mode
  await page.click('#modes button[data-mode=live]'); await sleep(150);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('KeyL'); await sleep(150);
  const live = await page.evaluate(() => TBE.app.transient.map(e => [e.a, e.p.status]));
  check('Deck: SIGNAL LOST cue (key L) works in LIVE mode (status + shake)', live.length === 2 && live[0][1] === 'lost' && live[1][0] === 'shake', live);
  await page.click('#modes button[data-mode=edit]');
  // shortcut editor lists the new audio actions
  await page.click('#btnKeys'); await sleep(200);
  const kb = await page.evaluate(() => document.querySelector('.modal') && document.querySelector('.modal').innerText);
  check('Shortcut editor lists Split (S) and Ripple delete (Shift+Delete)', /Split clip\(s\) at the playhead\s*S\b/i.test(kb) && /Ripple delete selected clip\(s\)\s*Shift\+Delete/i.test(kb), (kb || '').match(/AUDIO EDITING[\s\S]{0,140}/i));
  await page.click('.modal h2 button[title=Close]');
  await page.click('#leftTabs button[data-tab=audio]'); await sleep(200);
  await page.screenshot({ path: __T.out('phase2/audio-tab.png') });
  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
