/* Shared helpers for every browser test (Playwright + Chromium).
   The tests open the engine straight from this folder (file://), each in a fresh browser profile,
   so they never touch the profile you work with. Paths are relative to this file:
     tests/lib/common.js  ->  the engine is two folders up (index.html, stage.html ...). */
const { chromium } = require('playwright');
const path = require('path'), os = require('os'), fs = require('fs'), { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..', '..');
const APP = pathToFileURL(ROOT).href + '/';
const TMP = process.env.TBE_TEST_TMP || path.join(os.tmpdir(), 'tbe-tests');
const OUT = path.join(__dirname, '..', 'out');
const FIX = path.join(__dirname, '..', 'fixtures');
fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
/* the regression suites were written against the original (0.4) demo: first start loads that one */
const DEMO = process.env.TBE_TEST_DEMO || '0.4';
const tmp = name => path.join(TMP, name);
const out = name => { const f = path.join(OUT, name); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; };
const fix = name => path.join(FIX, name);
const oldApp = name => pathToFileURL(path.join(FIX, 'old-apps', name)).href + '/';
const url = file => /^(file|https?):/.test(file) ? file : APP + file;
const withDemo = file => /^index\.html($|\?)/.test(file) && !/demo=/.test(file) ? file + (file.indexOf('?') >= 0 ? '&' : '?') + 'demo=' + DEMO : file;
const ARGS = ['--autoplay-policy=no-user-gesture-required'];
let fails = 0, passes = 0;
function hook(page, errs) {
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
}
async function ready(page) {
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 1, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
}
/* phase 2-7 style: open(profile, file) -> { ctx, page, errs }, with the in-page helpers (window.T2) */
async function open(profile, file) {
  const ctx = await chromium.launchPersistentContext(profile || tmp('profile-' + Date.now() + Math.floor(Math.random() * 1000)), { viewport: { width: 1920, height: 1080 }, acceptDownloads: true, args: ARGS });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = [];
  hook(page, errs);
  await page.goto(url(withDemo(file || 'index.html')));
  await page.waitForFunction(() => window.TBE && TBE.app && TBE.app.store.project && TBE.app.store.project.elements.length > 1, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.addScriptTag({ path: path.join(__dirname, 'helpers.js') });
  return { ctx, page, errs };
}
/* phase 8 style: launch(profile, file, opts) -> { ctx, page, errs } */
async function launch(profile, file, opts) {
  opts = opts || {};
  const ctx = await chromium.launchPersistentContext(profile || tmp('profile-' + Date.now() + Math.floor(Math.random() * 1000)), { viewport: opts.viewport || { width: 1920, height: 1080 }, acceptDownloads: true, args: ARGS });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errs = [];
  hook(page, errs);
  if (file !== null) { await page.goto(url(withDemo(file || 'index.html'))); await ready(page); }
  return { ctx, page, errs };
}
function check(name, ok, info) { if (!ok) fails++; else passes++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : '')); }
function done() { console.log(fails ? fails + ' FAILED (' + passes + ' passed)' : 'ALL PASSED (' + passes + ')'); process.exitCode = fails ? 1 : 0; }
module.exports = { open, launch, ready, hook, check, done, APP, ROOT, TMP, OUT, FIX, DEMO, tmp, out, fix, oldApp, url, withDemo, chromium, ARGS };
