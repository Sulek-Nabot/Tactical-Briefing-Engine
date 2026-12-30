/* =============================================================================
   ATMOSPHERE  -  film grain, scanlines, vignette, flicker (screen overlays).
   All of it is a pure function of time (grain uses a fixed set of noise
   frames picked by frame number), so a replay looks exactly the same.
   Turned off automatically on transparent / chroma-key backgrounds so the
   key stays clean.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, h = U.h;
  var TILE_COUNT = 6;

  function Effects(host) {
    this.host = host;
    this.grain = h('canvas.tbe-fx-grain');
    this.scan = h('div.tbe-fx-scan');
    this.vig = h('div.tbe-fx-vig');
    this.flick = h('div.tbe-fx-flicker');
    U.append(host, [this.grain, this.scan, this.vig, this.flick]);
    this.tiles = null; this.tileQ = null; this.last = {};
  }
  Effects.prototype._makeTiles = function (quality) {
    var w = quality === 'low' ? 320 : quality === 'medium' ? 480 : 640, hgt = Math.round(w * 9 / 16);
    this.grain.width = w; this.grain.height = hgt;
    var g = this.grain.getContext('2d'), rnd = U.rng(4242), tiles = [];
    for (var k = 0; k < TILE_COUNT; k++) {
      var img = g.createImageData(w, hgt), d = img.data;
      for (var i = 0; i < d.length; i += 4) {
        var v = rnd(), c = v > 0.5 ? 255 : 0;
        d[i] = d[i + 1] = d[i + 2] = c; d[i + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 90 * rnd());
      }
      tiles.push(img);
    }
    this.tiles = tiles; this.tileQ = quality;
  };
  Effects.prototype._set = function (key, el, prop, val) { if (this.last[key] !== val) { this.last[key] = val; el.style[prop] = val; } };
  Effects.prototype.render = function (t, fps, cfg, quality, cleanKey, safe) {
    var on = cfg && cfg.enabled && !cleanKey;
    var frame = Math.floor(t * fps + 1e-6);
    // grain
    var gOn = on && cfg.grain.on && cfg.grain.amount > 0;
    this._set('gd', this.grain, 'display', gOn ? '' : 'none');
    if (gOn) {
      if (!this.tiles || this.tileQ !== quality) this._makeTiles(quality);
      var idx = ((frame % TILE_COUNT) + TILE_COUNT) % TILE_COUNT;
      if (this.last.tile !== idx) { this.grain.getContext('2d').putImageData(this.tiles[idx], 0, 0); this.last.tile = idx; }
      this._set('go', this.grain, 'opacity', String(U.round(cfg.grain.amount, 3)));
    }
    var sOn = on && cfg.scanlines.on && cfg.scanlines.amount > 0;
    this._set('sd', this.scan, 'display', sOn ? '' : 'none');
    if (sOn) this._set('so', this.scan, 'opacity', String(U.round(cfg.scanlines.amount, 3)));
    var vOn = on && cfg.vignette.on && cfg.vignette.amount > 0;
    this._set('vd', this.vig, 'display', vOn ? '' : 'none');
    if (vOn) this._set('vo', this.vig, 'opacity', String(U.round(cfg.vignette.amount, 3)));
    var fOn = on && cfg.flicker.on && cfg.flicker.amount > 0;
    this._set('fd', this.flick, 'display', fOn ? '' : 'none');
    if (fOn) {
      // slow breathing plus the occasional quick dip, all from the frame number
      // flash-safe (default): no fast flutter and at most one short dip per 1/3 s, so never more than 3 flashes per second
      var n = U.noise1(t * 3.1, 11) * 0.6 + U.noise1(t * (safe === false ? 17.3 : 4.3), 12) * 0.4, dip = 0;
      if (safe === false) dip = U.hash(Math.floor(t * 12), 99) > 0.985 ? 0.6 : 0;
      else { var sl = Math.floor(t * 6 + 1e-6); dip = U.hash(sl, 99) > 0.97 && !(U.hash(sl - 1, 99) > 0.97) && (t * 6 - sl) < 0.42 ? 0.6 : 0; }
      this._set('fo', this.flick, 'opacity', String(U.round(cfg.flicker.amount * (0.05 + 0.22 * n + dip * 0.5), 3)));
    }
  };
  TBE.Effects = Effects;
})(window);
