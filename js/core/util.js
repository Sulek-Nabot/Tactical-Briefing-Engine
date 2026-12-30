/* =============================================================================
   TACTICAL BRIEFING ENGINE - shared helpers
   Plain browser script (no modules), so the app runs by double-clicking
   index.html straight from a folder. Everything hangs off one global: TBE.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE = root.TBE || {};
  TBE.VERSION = '1.1.0';
  /* the LOGICAL design canvas: every position, size, camera pose and keyframe is in these units, whatever
     the output resolution is (1.1). Output resolutions only scale the finished drawing. */
  TBE.W = 1920;
  TBE.H = 1080;
  /* texture clock (1.1): random texture - grain, glitch jitter, decode letters, blinking lights - changes 30
     times per second at every output frame rate, so 60 fps keeps the same look and flash safety. Everything
     that moves (camera, routes, fades, transitions, panels, footage) is calculated for each output frame. */
  TBE.TEX_FPS = 30;
  /* output profiles (1.1). h = output height; the width follows the 16:9 design canvas. */
  TBE.RESOLUTIONS = [1080, 1440, 2160];
  TBE.PROFILES = [
    { id: '1080p30', h: 1080, fps: 30, label: '1920×1080 · 30 fps (standard)' },
    { id: '1080p60', h: 1080, fps: 60, label: '1920×1080 · 60 fps' },
    { id: '1440p60', h: 1440, fps: 60, label: '2560×1440 · 60 fps' },
    { id: '2160p30', h: 2160, fps: 30, label: '3840×2160 (4K) · 30 fps' },
    { id: '2160p60', h: 2160, fps: 60, label: '3840×2160 (4K) · 60 fps' }
  ];
  TBE.outSize = function (h) { h = TBE.RESOLUTIONS.indexOf(+h) >= 0 ? +h : 1080; return { w: Math.round(h * 16 / 9), h: h, scale: h / 1080 }; };

  var U = TBE.util = {};

  /* ---------- ids, numbers ---------- */
  var counter = 0;
  U.uid = function (prefix) {
    counter = (counter + 1) % 1296;
    return (prefix || 'id') + '_' + Date.now().toString(36).slice(-6) + counter.toString(36) + Math.random().toString(36).slice(2, 6);
  };
  U.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  U.clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  U.lerp = function (a, b, p) { return a + (b - a) * p; };
  U.round = function (v, d) { var m = Math.pow(10, d || 0); return Math.round(v * m) / m; };
  U.num = function (v, d) { var n = parseFloat(v); return isFinite(n) ? n : d; };
  U.clone = function (o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); };

  /* get / set a value by dotted path: U.get(el, 'anim.in.dur') */
  U.get = function (obj, path) {
    var parts = String(path).split('.');
    for (var i = 0; i < parts.length; i++) { if (obj == null) return undefined; obj = obj[parts[i]]; }
    return obj;
  };
  U.set = function (obj, path, value) {
    var parts = String(path).split('.');
    for (var i = 0; i < parts.length - 1; i++) {
      if (obj[parts[i]] == null || typeof obj[parts[i]] !== 'object') obj[parts[i]] = {};
      obj = obj[parts[i]];
    }
    obj[parts[parts.length - 1]] = value;
  };
  /* fill keys missing in obj from defaults (deep, arrays are taken as a whole) */
  U.fill = function (obj, defaults) {
    if (!defaults || typeof defaults !== 'object') return obj;
    Object.keys(defaults).forEach(function (k) {
      var d = defaults[k];
      if (obj[k] === undefined) obj[k] = U.clone(d);
      else if (d && typeof d === 'object' && !Array.isArray(d) && obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) U.fill(obj[k], d);
    });
    return obj;
  };

  /* ---------- easing ---------- */
  U.EASINGS = {
    linear: function (p) { return p; },
    inOutCubic: function (p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; },
    outCubic: function (p) { return 1 - Math.pow(1 - p, 3); },
    inCubic: function (p) { return p * p * p; },
    inOutSine: function (p) { return -(Math.cos(Math.PI * p) - 1) / 2; },
    outExpo: function (p) { return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); },
    inOutExpo: function (p) { return p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? Math.pow(2, 20 * p - 10) / 2 : (2 - Math.pow(2, -20 * p + 10)) / 2; },
    outBack: function (p) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    cut: function (p) { return p > 0 ? 1 : 0; }
  };
  U.EASING_LABELS = [
    ['inOutCubic', 'Smooth (in-out)'], ['outCubic', 'Ease out'], ['inCubic', 'Ease in'], ['inOutSine', 'Gentle'],
    ['outExpo', 'Fast start'], ['inOutExpo', 'Dramatic'], ['outBack', 'Overshoot'], ['linear', 'Linear'], ['cut', 'Instant cut']
  ];
  U.ease = function (name, p) { return (U.EASINGS[name] || U.EASINGS.inOutCubic)(U.clamp01(p)); };

  /* ---------- deterministic randomness (same time -> same picture) ---------- */
  U.hash = function (a, b) {
    var h = (Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
    h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0; h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  U.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.strSeed = function (s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  /* smooth 1D noise in 0..1 */
  U.noise1 = function (x, seed) {
    var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return U.lerp(U.hash(i, seed || 0), U.hash(i + 1, seed || 0), u);
  };

  /* ---------- time / timecode ---------- */
  U.snap = function (t, fps) { return Math.round(t * fps) / fps; };
  U.fmtTC = function (t, fps) {
    fps = fps || 30;
    if (!isFinite(t)) t = 0;
    var neg = t < 0; t = Math.abs(t);
    var total = Math.round(t * fps);
    var f = total % fps, s = Math.floor(total / fps) % 60, m = Math.floor(total / fps / 60) % 60, h = Math.floor(total / fps / 3600);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (neg ? '-' : '') + (h ? h + ':' : '') + p(m) + ':' + p(s) + ':' + p(f);
  };
  U.fmtSec = function (t) { return (Math.round(t * 100) / 100).toFixed(2) + ' s'; };
  /* Accepts:  12  12.5  12.5s  90f  MM:SS  MM:SS:FF  HH:MM:SS:FF   -> seconds (NaN if unreadable) */
  U.parseTime = function (str, fps) {
    fps = fps || 30;
    str = String(str == null ? '' : str).trim().toLowerCase().replace(',', '.');
    if (!str) return NaN;
    var m;
    if ((m = /^(-?\d+(?:\.\d+)?)\s*f$/.exec(str))) return parseFloat(m[1]) / fps;
    if ((m = /^(-?\d+(?:\.\d+)?)\s*s?$/.exec(str))) return parseFloat(m[1]);
    var parts = str.split(':');
    if (parts.some(function (x) { return !/^\d+(\.\d+)?$/.test(x); })) return NaN;
    var n = parts.map(parseFloat);
    if (n.length === 2) return n[0] * 60 + n[1];
    if (n.length === 3) return n[0] * 60 + n[1] + n[2] / fps;
    if (n.length === 4) return n[0] * 3600 + n[1] * 60 + n[2] + n[3] / fps;
    return NaN;
  };

  /* ---------- small event emitter ---------- */
  U.Emitter = function () { this._h = {}; };
  U.Emitter.prototype.on = function (name, fn) { (this._h[name] = this._h[name] || []).push(fn); return fn; };
  U.Emitter.prototype.once = function (name, fn) { var self = this, w = function (a, b, c) { self.off(name, w); fn(a, b, c); }; return this.on(name, w); };
  U.Emitter.prototype.off = function (name, fn) { var a = this._h[name]; if (a) this._h[name] = a.filter(function (f) { return f !== fn; }); };
  U.Emitter.prototype.emit = function (name, a, b, c) {
    var list = (this._h[name] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try { list[i](a, b, c); } catch (e) { console.error('[TBE] handler for "' + name + '" failed', e); if (TBE.log) TBE.log('error', 'Something went wrong inside the engine ("' + name + '"). Your work is still autosaved; reload the page if something looks wrong. (Details: click here.)', TBE.errDetail ? TBE.errDetail(e) : String(e)); }
    }
  };

  /* ---------- misc ---------- */
  U.debounce = function (fn, ms) {
    var t = null;
    var d = function () { var args = arguments, self = this; clearTimeout(t); t = setTimeout(function () { t = null; fn.apply(self, args); }, ms); };
    d.flush = function () { if (t) { clearTimeout(t); t = null; fn(); } };
    return d;
  };
  U.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  U.bytes = function (n) { if (!n) return '0 B'; var u = ['B', 'KB', 'MB', 'GB']; var i = Math.min(3, Math.floor(Math.log(n) / Math.log(1024))); return (n / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i]; };
  U.slug = function (s) { return String(s || 'briefing').toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'briefing'; };
  U.isTyping = function (el) {
    if (!el) return false;
    var t = el.tagName;
    if (t === 'TEXTAREA' || el.isContentEditable) return true;
    if (t === 'SELECT') return false;
    if (t === 'INPUT') return !/^(button|checkbox|radio|range|color|file|submit|reset)$/i.test(el.type);
    return false;
  };
  U.hexToRgb = function (hex) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return { r: 255, g: 255, b: 255 };
    var h = m[1].length === 3 ? m[1].split('').map(function (c) { return c + c; }).join('') : m[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  };
  U.rgba = function (hex, a) { var c = U.hexToRgb(hex); return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + (a == null ? 1 : a) + ')'; };

  /* ---------- tiny DOM builder:  U.h('div.card#main', {title:'x', on:{click:fn}}, [children]) ---------- */
  U.h = function (sel, attrs, kids) {
    var m = String(sel).match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i) || [];
    var el = document.createElement(m[1] || 'div');
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (_, k, v) { if (k === '.') el.classList.add(v); else el.id = v; return ''; });
    if (Array.isArray(attrs) || typeof attrs === 'string' || (attrs && attrs.nodeType)) { kids = attrs; attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'on') Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'class') String(v).split(/\s+/).forEach(function (c) { if (c) el.classList.add(c); });
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'multiple') el[k] = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    U.append(el, kids);
    return el;
  };
  U.append = function (el, kids) {
    if (kids === undefined || kids === null || kids === false) return el;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (k) {
      if (k === undefined || k === null || k === false) return;
      if (Array.isArray(k)) U.append(el, k);
      else el.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    });
    return el;
  };
  U.svg = function (tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] !== undefined && attrs[k] !== null) el.setAttribute(k, attrs[k]); });
    return el;
  };
  U.clear = function (el) { while (el && el.firstChild) el.removeChild(el.firstChild); return el; };

  /* load every embedded font up front, so the first frame of a recording never uses a fallback font */
  TBE.preloadFonts = function () {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var faces = ['500 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"', '400 20px Barlow', '500 20px Barlow', '600 20px Barlow',
      '400 20px "IBM Plex Mono"', '500 20px "IBM Plex Mono"', '600 20px "IBM Plex Mono"', '400 20px VT323', '400 20px "Special Elite"', '400 20px "Bebas Neue"'];
    return Promise.all(faces.map(function (f) { return document.fonts.load(f).catch(function () { /* font missing: fallback is used */ }); }));
  };

  /* download a Blob with a file name (works from file:// too) */
  U.download = function (blob, name) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    // keep the URL alive long enough for a "Save as" dialog (large files longer)
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, blob.size > 200e6 ? 120000 : 40000);
  };

  /* ---------- status / error log shared by both windows ---------- */
  var logBus = new U.Emitter();
  TBE.logBus = logBus;
  TBE.logHistory = [];
  /* the same message again within 10 s is counted (×N) instead of filling the log */
  TBE.log = function (level, msg, detail) {
    level = level || 'info'; msg = String(msg);
    var now = new Date(), last = null, H = TBE.logHistory;
    // the same message again within 10 s (also when another line came in between) only raises its counter
    for (var i = H.length - 1; i >= Math.max(0, H.length - 6); i--) if (H[i].level === level && H[i].msg === msg && now - H[i].lastTime < 10000) { last = H[i]; break; }
    if (last) {
      last.count = (last.count || 1) + 1; last.lastTime = now;
      logBus.emit('log', last);
      return last;
    }
    var entry = { level: level, msg: msg, detail: detail, time: now, lastTime: now, count: 1 };
    TBE.logHistory.push(entry);
    if (TBE.logHistory.length > 400) TBE.logHistory.shift();
    if (level === 'error') console.error('[TBE]', msg, detail || ''); else if (level === 'warn') console.warn('[TBE]', msg, detail || '');
    logBus.emit('log', entry);
    return entry;
  };
  /* technical detail of an error (kept in the log, never shown in the status bar) */
  TBE.errDetail = function (e) {
    if (!e) return '';
    return (e.name ? e.name + ': ' : '') + (e.message || String(e)) + (e.stack ? '\n' + String(e.stack).split('\n').slice(1, 6).join('\n') : '');
  };
})(window);
