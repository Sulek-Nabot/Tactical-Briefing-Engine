const __T = require('../lib/common');
// flash-safety: random brightness / colour changes of the effects never exceed 3 flashes per second
const { launch, check, done } = require('../lib/common');
(async () => {
  const { ctx, page, errs } = await launch();
  const r = await page.evaluate(() => {
    const FX = TBE.fxLayers, out = {};
    const kinds = ['flicker', 'signal', 'glitch', 'interference', 'vhs', 'warn', 'crt', 'light'];
    const lum = c => {             // brightness proxy: opacity x brightness() filters
      let v = c.op; c.filt.forEach(f => { const m = /^brightness\(([\d.]+)\)/.exec(f); if (m) v *= +m[1]; const o = /^opacity\(([\d.]+)\)/.exec(f); });
      if (c.layers.tint) v += c.layers.tint.a * 0.5;
      if (c.layers.noise) v += c.layers.noise * 0.3;
      return v;
    };
    const hue = c => { const f = c.filt.filter(x => /^hue-rotate/.test(x))[0]; return f ? +/(-?\d+)deg/.exec(f)[1] : 0; };
    const maxFlashes = (seq, thr) => {    // max opposing-change pairs within any 1 s window
      const tr = [];                       // frame indices of significant direction changes
      let ext = seq[0], dir = 0;
      for (let i = 1; i < seq.length; i++) {
        const d = seq[i] - ext;
        if (dir >= 0 && d <= -thr) { tr.push(i); dir = -1; ext = seq[i]; }
        else if (dir <= 0 && d >= thr) { tr.push(i); dir = 1; ext = seq[i]; }
        else if ((dir > 0 && seq[i] > ext) || (dir < 0 && seq[i] < ext)) ext = seq[i];
      }
      let mx = 0;
      for (let a = 0; a < tr.length; a++) { let b = a; while (b < tr.length && tr[b] - tr[a] < 30) b++; mx = Math.max(mx, (b - a) / 2); }
      return mx;
    };
    kinds.forEach(k => {
      [true, false].forEach(safe => {
        let worst = 0, worstHue = 0;
        for (let seed = 1; seed <= 40; seed++) {
          const L = [], H = [];
          for (let f = 0; f < 600; f++) { const t = f / 30, c = FX.compute({ [k]: { a: 1, seed: seed * 7919, color: '#d0342c' } }, t, f, false, { safe }); L.push(lum(c)); H.push(hue(c)); }
          worst = Math.max(worst, maxFlashes(L, 0.1)); worstHue = Math.max(worstHue, maxFlashes(H, 20));
        }
        out[k + (safe ? '' : ' (unsafe)')] = { flashes: worst, hueFlashes: worstHue };
      });
    });
    return out;
  });
  Object.keys(r).forEach(k => console.log('   ' + k.padEnd(26) + JSON.stringify(r[k])));
  ['flicker', 'signal', 'glitch', 'interference', 'vhs', 'warn', 'crt', 'light'].forEach(k => check('flash-safe ' + k + ': at most 3 flashes per second (brightness and colour)', r[k].flashes <= 3 && r[k].hueFlashes <= 3, r[k]));
  check('no page errors', errs.length === 0, errs);
  await ctx.close(); done();
})();
