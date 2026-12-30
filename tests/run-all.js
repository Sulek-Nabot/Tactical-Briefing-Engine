/* Runs every automated browser test one after another and writes a summary.
     node tests/run-all.js                 all suites
     node tests/run-all.js phase8 p6a      only suites whose path contains one of these words
     node tests/run-all.js --perf          also the performance benchmark (slow)
   Needs Node.js 18+ and Playwright with Chromium:  npm install playwright  &&  npx playwright install chromium
   A few suites also call Python 3 (Pillow, NumPy) and 'unzip' to inspect exported files. */
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const DIR = __dirname, OUT = path.join(DIR, 'out'), LOGS = path.join(OUT, 'logs');
fs.mkdirSync(LOGS, { recursive: true });
const SUITES = [
  // phase 1: observation scripts (print what they see; reviewed by hand) - exit code + page errors count
  ['phase1/smoke.js', 'obs'], ['phase1/director.js', 'obs'], ['phase1/stage-audio.js', 'obs'], ['phase1/import.js', 'obs'],
  ['phase2/audio-core.js'], ['phase2/audio-ui.js'], ['phase2/audio-extra.js'], ['phase2/audio-io.js'], ['phase2/panels-smoke.js'],
  ['phase3-5/resize.js'], ['phase3-5/commsresize.js'], ['phase3-5/part2.js'], ['phase3-5/smoke.js'], ['phase3-5/looks.js'], ['phase3-5/phase4.js'],
  ['phase3-5/phase5.js'], ['phase3-5/loop.js'], ['phase3-5/integ.js'], ['phase3-5/determ.js'], ['phase3-5/camcmp.js'],
  ['phase6-7/p6a.js'], ['phase6-7/p6b.js'], ['phase6-7/p7.js'], ['phase6-7/p9.js'], ['phase6-7/smoke6.js'],
  ['phase8/p8a.js'], ['phase8/p8c.js'], ['phase8/p8e.js'], ['phase8/flash.js'], ['phase8/morph.js'], ['phase8/p8u.js'], ['phase8/units.js'],
  ['phase8/e2e.js'], ['phase8/accept.js'],
  ['v11/res.js'],                                  // 1.1: output resolution + frame rate
  ['phase8/perf.js', 'perf']
];
const args = process.argv.slice(2), perf = args.includes('--perf'), words = args.filter(a => !a.startsWith('--'));
const pick = SUITES.filter(([f, kind]) => fs.existsSync(path.join(DIR, f)) && (kind !== 'perf' || perf || words.some(w => f.includes(w))) && (!words.length || words.some(w => f.includes(w))));
const rows = [], t0 = Date.now();
for (const [f, kind] of pick) {
  const s0 = Date.now();
  process.stdout.write(f.padEnd(26) + ' ... ');
  const r = spawnSync(process.execPath, [path.join(DIR, f)], { cwd: path.dirname(path.join(DIR, f)), encoding: 'utf8', timeout: 15 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
  const outText = (r.stdout || '') + (r.stderr ? '\n[stderr]\n' + r.stderr : '');
  fs.writeFileSync(path.join(LOGS, f.replace(/[\/\\]/g, '_') + '.log'), outText);
  const pass = (outText.match(/^PASS /mg) || []).length, fail = (outText.match(/^FAIL /mg) || []).length;
  let status;
  if (r.error && r.error.code === 'ETIMEDOUT') status = 'TIMEOUT';
  else if (kind === 'obs') status = r.status === 0 ? 'RAN' : 'CRASHED';
  else if (kind === 'perf') status = r.status === 0 ? 'MEASURED' : 'CRASHED';
  else status = r.status === 0 && !fail ? 'PASSED' : fail ? 'FAILED' : 'CRASHED';
  const sec = Math.round((Date.now() - s0) / 1000);
  console.log(status + '  ' + pass + ' pass / ' + fail + ' fail  (' + sec + ' s)');
  rows.push({ suite: f, status, pass, fail, sec, failures: (outText.match(/^FAIL .*$/mg) || []).map(l => l.slice(0, 300)) });
}
const total = rows.reduce((a, r) => ({ pass: a.pass + r.pass, fail: a.fail + r.fail }), { pass: 0, fail: 0 });
const md = ['# Test run ' + new Date().toISOString(), '', 'Engine: ' + path.resolve(DIR, '..'), '', '| Suite | Result | Checks passed | Checks failed | Time |', '|---|---|---|---|---|']
  .concat(rows.map(r => '| ' + r.suite + ' | ' + r.status + ' | ' + r.pass + ' | ' + r.fail + ' | ' + r.sec + ' s |'))
  .concat(['', '**Total: ' + total.pass + ' checks passed, ' + total.fail + ' failed, ' + rows.length + ' suites, ' + Math.round((Date.now() - t0) / 60000) + ' min.**', ''])
  .concat(rows.filter(r => r.failures.length).map(r => '### ' + r.suite + '\n' + r.failures.map(l => '- ' + l).join('\n') + '\n'));
fs.writeFileSync(path.join(OUT, 'last-run.md'), md.join('\n'));
console.log('\n' + total.pass + ' checks passed, ' + total.fail + ' failed. Summary: ' + path.join(OUT, 'last-run.md') + '  Logs: ' + LOGS);
process.exitCode = rows.some(r => /FAILED|CRASHED|TIMEOUT/.test(r.status)) ? 1 : 0;
