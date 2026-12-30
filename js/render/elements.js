/* =============================================================================
   ELEMENT TYPES - how each kind of element is drawn.
   Every type has:
     create(node, el, R)   build its DOM once
     update(node, el, R)   apply settings (runs when the element is edited)
     frame(node, el, ctx)  apply the animation state for the current time
   and optionally deps(project, el) - extra project data it depends on.
   To add a new element type later, add one object here + its defaults in schema.js.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, C = TBE.camera, h = U.h;
  var ET = TBE.ElementTypes = {};

  function setS(node, key, target, prop, val) { if (node.last[key] !== val) { node.last[key] = val; target.style[prop] = val; } }
  function setA(node, key, target, attr, val) { if (node.last[key] !== val) { node.last[key] = val; target.setAttribute(attr, val); } }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function brackets() { return ['tl', 'tr', 'bl', 'br'].map(function (c) { return h('i.tbe-br.' + c); }); }
  function seedOf(id) { return U.strSeed(id) & 0xffff; }
  /* mask region = the drawn path plus a margin (1.0). A huge region (tens of thousands of px) is fine on
     screen but makes the masked line disappear when a frame is drawn for the PNG export. */
  function fitMask(mask, pts, pad) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (q) { var x = q.x != null ? q.x : q[0], y = q.y != null ? q.y : q[1]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; });
    if (!isFinite(x0)) return;
    var v = [r3(x0 - pad), r3(y0 - pad), r3(x1 - x0 + 2 * pad), r3(y1 - y0 + 2 * pad)];
    var key = v.join(',');
    if (mask.__fit === key) return;
    mask.__fit = key;
    mask.setAttribute('x', v[0]); mask.setAttribute('y', v[1]); mask.setAttribute('width', v[2]); mask.setAttribute('height', v[3]);
  }

  /* generic entry / exit look for a level 0..1 */
  function look(ctx, seed) {
    var v = lookBase(ctx, seed), fz = ctx.focusScale || 1;
    if (fz !== 1) { v.sx *= fz; v.sy *= fz; }          // focus effect "enlarge the element"
    return v;
  }
  function lookBase(ctx, seed) {
    var v = { op: 1, sx: 1, sy: 1, dx: 0, dy: 0, clip: '', content: 1 };
    var type = ctx.type, L = ctx.level;
    if (ctx.phase === 'on' || !type) return v;
    switch (type) {
      case 'none': v.op = L > 0 ? 1 : 0; break;
      case 'fade': v.op = L; break;
      case 'slide': v.op = L; v.dy = (1 - U.ease('outCubic', L)) * (ctx.phase === 'out' ? -36 : 46); break;
      case 'wipe': v.clip = 'inset(0 ' + ((1 - L) * 100).toFixed(2) + '% 0 0)'; break;
      case 'open': case 'close': {
        var a = U.ease('outCubic', U.clamp01(L / 0.42)), b = U.ease('inOutCubic', U.clamp01((L - 0.28) / 0.72));
        v.sx = 0.02 + 0.98 * a; v.sy = 0.02 + 0.98 * b; v.op = U.clamp01(L * 5); v.content = U.clamp01((L - 0.5) / 0.5);
        break;
      }
      case 'glitch': v.op = U.hash(ctx.frame, seed) < L ? 1 : 0.12 * L; v.dx = (U.hash(ctx.frame, seed + 1) - 0.5) * 70 * (1 - L); v.content = L; break;
      case 'pop': v.sx = v.sy = Math.max(0.001, U.ease('outBack', L)); v.op = U.clamp01(L * 2.5); break;
      case 'blink': v.op = (L >= 1 || U.hash(ctx.frame, seed) < Math.sqrt(L)) ? 1 : 0; break;
      default: v.op = 1;   // type / decode / draw / scan / grid are handled by the element itself
    }
    return v;
  }
  function boxTransform(node, el, ctx, v) {
    var z = (el.space === 'world' && !node.inMap) ? (el.z || 0) : 0;
    var sc = el.scale || 1;
    var m = C.boxMatrix(el.x + v.dx, el.y + v.dy, z, el.w, el.h, el.rot || 0, sc * v.sx, sc * v.sy);
    setS(node, 'tf', node.dom, 'transform', m.is2D ? m.toString() : m.toString());
    setS(node, 'op', node.dom, 'opacity', String(r3(U.clamp01(v.op * (el.opacity == null ? 1 : el.opacity) * ctx.presence))));
    setS(node, 'clip', node.dom, 'clipPath', v.clip || '');
  }
  function sizeBox(node, el) { node.dom.style.width = el.w + 'px'; node.dom.style.height = el.h + 'px'; }
  TBE.renderHelpers = { look: look, boxTransform: boxTransform };

  /* ---------- placeholder portraits (generated, no real person) ---------- */
  var phCache = {};
  TBE.placeholderPortrait = function (name, color) {
    var key = name + '|' + color;
    if (phCache[key]) return phCache[key];
    var c = document.createElement('canvas'); c.width = 300; c.height = 360;
    var g = c.getContext('2d'), rnd = U.rng(U.strSeed(key));
    var grd = g.createLinearGradient(0, 0, 0, 360); grd.addColorStop(0, '#1a2126'); grd.addColorStop(1, '#07090b');
    g.fillStyle = grd; g.fillRect(0, 0, 300, 360);
    g.strokeStyle = 'rgba(159,180,189,0.08)'; g.lineWidth = 1;
    for (var x = 0; x < 300; x += 20) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 360); g.stroke(); }
    for (var y = 0; y < 360; y += 20) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(300, y + 0.5); g.stroke(); }
    // generic head-and-shoulders silhouette
    g.fillStyle = '#2b3338';
    g.beginPath(); g.ellipse(150, 150, 58, 70, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(40, 360); g.bezierCurveTo(50, 250, 100, 232, 150, 232); g.bezierCurveTo(200, 232, 250, 250, 260, 360); g.fill();
    g.strokeStyle = U.rgba(color || '#e7e0cd', 0.35); g.lineWidth = 2;
    g.beginPath(); g.ellipse(150, 150, 58, 70, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    for (var i = 0; i < 2600; i++) { g.fillStyle = 'rgba(255,255,255,' + (rnd() * 0.05) + ')'; g.fillRect(rnd() * 300, rnd() * 360, 1, 1); }
    var initials = String(name || '?').split(/\s+/).filter(Boolean).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    g.fillStyle = U.rgba(color || '#e7e0cd', 0.9); g.font = '600 64px "Barlow Condensed", sans-serif'; g.textAlign = 'center';
    g.fillText(initials, 150, 174);
    g.fillStyle = 'rgba(231,224,205,0.55)'; g.font = '500 15px "IBM Plex Mono", monospace';
    g.fillText('NO PHOTO ON FILE', 150, 340);
    phCache[key] = c.toDataURL('image/png');
    return phCache[key];
  };

  /* =========================== TEXT =========================== */
  var GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#/%<>';
  function scramble(text, level, frame, seed) {
    var keep = Math.floor(text.length * level), out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (i < keep || /[\s.,:;\-\/]/.test(ch)) out += ch;
      else out += GLYPHS[Math.floor(U.hash(frame * 31 + i, seed) * GLYPHS.length)];
    }
    return out;
  }
  ET.text = {
    deps: function (p) { return JSON.stringify(p.case); },
    create: function (node) {
      node.span = h('span.tbe-text-span'); node.caret = h('span.tbe-caret');
      node.inner = h('div.tbe-text-in', [h('div.tbe-text-p', [node.span, node.caret])]);
      node.dom = h('div.tbe-text', [node.inner]);
    },
    update: function (node, el, R) {
      sizeBox(node, el);
      var s = node.inner.style;
      s.fontFamily = S.FONT_STACK[el.font] || el.font;
      s.fontSize = el.size + 'px'; s.fontWeight = el.weight; s.color = el.color; s.textAlign = el.align;
      s.letterSpacing = el.spacing + 'em'; s.lineHeight = el.lineHeight; s.textTransform = el.upper ? 'uppercase' : 'none';
      s.justifyContent = el.valign === 'middle' ? 'center' : el.valign === 'bottom' ? 'flex-end' : 'flex-start';
      s.padding = (el.pad || 0) + 'px';
      s.background = el.bgOpacity > 0 ? U.rgba(el.bg, el.bgOpacity) : 'transparent';
      s.webkitTextStroke = el.outline > 0 ? el.outline + 'px ' + el.outlineColor : '';
      s.textShadow = el.glow > 0 ? '0 0 ' + Math.round(el.glow * 16) + 'px ' + U.rgba(el.glowColor, 0.8) : '';
      node.caret.style.background = el.color;
      node.full = S.resolveText(R.project, el.text);
      node.shown = null;
      node.seed = seedOf(el.id);
    },
    frame: function (node, el, ctx) {
      var v = look(ctx, node.seed), text = node.full, caret = false;
      if (ctx.phase === 'in' && ctx.type === 'type') { text = text.slice(0, Math.floor(text.length * ctx.level)); caret = true; }
      else if (ctx.phase === 'in' && ctx.type === 'decode') text = scramble(text, ctx.level, ctx.frame, node.seed);
      if (node.shown !== text) { node.span.textContent = text; node.shown = text; }
      setS(node, 'caret', node.caret, 'display', caret && (ctx.frame % 12) < 7 ? 'inline-block' : 'none');
      boxTransform(node, el, ctx, v);
    }
  };

  /* =========================== SHAPE / FRAME =========================== */
  ET.shape = {
    create: function (node) {
      node.fill = h('div.tbe-shape-fill');
      node.brs = brackets();
      node.dom = h('div.tbe-shape', [node.fill].concat(node.brs));
    },
    update: function (node, el) {
      sizeBox(node, el);
      var f = node.fill.style;
      f.background = el.fillOpacity > 0 ? U.rgba(el.fill, el.fillOpacity) : 'transparent';
      f.border = el.strokeWidth > 0 && el.strokeOpacity > 0 ? el.strokeWidth + 'px solid ' + U.rgba(el.stroke, el.strokeOpacity) : 'none';
      f.borderRadius = (el.radius || 0) + 'px';
      node.dom.style.setProperty('--br-size', el.bracketSize + 'px');
      node.dom.style.setProperty('--br-w', el.bracketWidth + 'px');
      node.dom.style.setProperty('--br-col', el.bracketColor);
      node.dom.classList.toggle('no-brackets', !el.brackets);
      node.seed = seedOf(el.id);
    },
    frame: function (node, el, ctx) { boxTransform(node, el, ctx, look(ctx, node.seed)); }
  };

  /* =========================== IMAGE / VIDEO PANEL =========================== */
  /* where the footage is: from the evaluator's video clock (phase 6: play / pause / freeze / seek events);
     falls back to "playing since it appeared" for states made without it */
  function videoClock(el, ctx) {
    var n = ctx.n || {};
    if (n.video) return n.video;
    var v = el.video || {};
    return { x: Math.max(0, (ctx.t - (n.shownAt || 0)) + (v.offset || 0)) * (v.rate || 1), playing: true, rate: v.rate || 1, frozen: false };
  }
  TBE.videoClockOf = videoClock;
  ET.media = {
    deps: function (p, el) { var m = p.media[el.mediaId]; return m ? m.kind + '|' + m.name : 'none'; },
    create: function (node) {
      node.lab = h('span.lbl'); node.code = h('span.code');
      node.head = h('div.tbe-media-head', [node.lab, node.code]);
      node.scan = h('div.tbe-media-scan'); node.miss = h('div.tbe-media-missing', 'MEDIA MISSING');
      node.body = h('div.tbe-media-body', [node.scan, node.miss]);
      node.rec = h('span.rec', '● REC'); node.tc = h('span.tc'); node.frz = h('span.frz');
      node.foot = h('div.tbe-media-foot', [node.rec, node.tc, node.frz]);
      node.flash = h('div.tbe-media-flash');
      node.body.appendChild(node.flash);
      node.dom = h('div.tbe-media', [h('div.tbe-media-border'), node.head, node.body, node.foot].concat(brackets()));
    },
    update: function (node, el, R) {
      sizeBox(node, el);
      var d = node.dom;
      d.className = d.className.replace(/\bframe-\w+/g, '').trim() + ' frame-' + (el.frame || 'tactical');
      d.style.setProperty('--accent', el.accent); d.style.setProperty('--fc', el.frameColor);
      d.style.setProperty('--fcA', U.rgba(el.frameColor, 0.35)); d.style.setProperty('--fcB', U.rgba(el.frameColor, 0.62));
      node.lab.textContent = S.resolveText(R.project, el.label || '');
      node.code.textContent = S.resolveText(R.project, el.code || '');
      node.scan.style.display = el.scan ? '' : 'none';
      node.seed = seedOf(el.id);
      var rec = R.project.media[el.mediaId], kind = rec ? rec.kind : null;
      if (node.mediaKey !== el.mediaId + '|' + kind) {
        node.mediaKey = el.mediaId + '|' + kind;
        if (node.media) { if (node.video) { node.video.pause(); node.video.removeAttribute('src'); node.video.load(); } node.media.remove(); }
        node.media = null; node.video = null;
        if (kind === 'video') {
          node.media = node.video = h('video', { muted: true, playsinline: true, preload: 'auto' });
          node.video.muted = true;
        } else if (kind === 'image') node.media = h('img', { alt: '', draggable: 'false' });
        if (node.media) node.body.insertBefore(node.media, node.scan);
        node.miss.style.display = el.mediaId ? 'none' : '';
        node.miss.textContent = el.mediaId ? 'MEDIA MISSING' : 'NO MEDIA - DROP A FILE';
        if (el.mediaId && node.media) {
          var want = el.mediaId, target = node.media;
          TBE.MediaCache.url(want).then(function (url) {
            if (node.media !== target) return;
            if (url) target.src = url;
            else { node.miss.style.display = ''; node.miss.textContent = 'MEDIA MISSING'; if (!R.mediaWarned[want]) { R.mediaWarned[want] = 1; TBE.log('warn', 'Missing media for "' + el.name + '" - re-import it in the Media tab.'); } }
          });
        } else if (el.mediaId && !node.media) { node.miss.style.display = ''; node.miss.textContent = 'MEDIA MISSING'; }
      }
      if (node.media) {
        var ms = node.media.style;
        ms.objectFit = el.fit === 'stretch' ? 'fill' : el.fit === 'fit' ? 'contain' : 'cover';
        ms.objectPosition = el.focusX + '% ' + el.focusY + '%';
        ms.filter = 'grayscale(' + el.mono + ') contrast(' + el.contrast + ') brightness(' + el.brightness + ')' + (el.key && el.key.on ? ' url(#tbekey-' + el.id + ')' : '');
      }
      d.classList.toggle('no-body-bg', el.bodyBg === false);
      node.foot.querySelector('.rec').style.display = kind === 'video' ? '' : 'none';
    },
    hidden: function (node) { if (node.video && !node.video.paused) node.video.pause(); if (node.video && !node.video.muted) node.video.muted = true; },
    frame: function (node, el, ctx) {
      var v = look(ctx, node.seed);
      setS(node, 'content', node.body, 'opacity', String(r3(v.content)));
      boxTransform(node, el, ctx, v);
      var vid = node.video, tcText, frzText = '', flash = 0;
      if (vid) {
        var vc = ctx.ghost ? { x: (el.video.offset || 0) * (el.video.rate || 1), playing: false, rate: 1 } : videoClock(el, ctx);
        var w = TBE.Evaluator.videoWrap(el, vc.x, isFinite(vid.duration) ? vid.duration : 0), vt = w.time;
        var running = vc.playing && !w.end;
        node.vt = vt; node.vRunning = running;
        if (vid.readyState >= 1) {
          if (ctx.playing && running && !ctx.ghost && !ctx.R.exporting) {
            if (vid.playbackRate !== vc.rate) vid.playbackRate = vc.rate;
            if (vid.paused) { var pr = vid.play(); if (pr && pr.catch) pr.catch(function () { /* autoplay blocked: stays on frame */ }); }
            if (Math.abs(vid.currentTime - vt) > 0.25 && !vid.seeking) vid.currentTime = vt;
          } else {
            if (!vid.paused) vid.pause();
            if (Math.abs(vid.currentTime - vt) > 0.017 && !vid.seeking) vid.currentTime = vt;
          }
          // the footage's own sound: control panel only, only while playing, never in the stage window
          var A = ctx.project.audio || {}, cat = A.cats && A.cats.video;
          var audible = !!(ctx.R.opts.audible && ctx.playing && running && !ctx.ghost && el.video.mute === false && cat && cat.on && !cat.muteHere);
          if (vid.muted === audible) vid.muted = !audible;
          if (audible) { var vol = U.clamp01((+el.video.volume || 0) * (cat.vol == null ? 1 : +cat.vol) * (ctx.R.opts.masterVolume ? ctx.R.opts.masterVolume() : 1)); if (Math.abs(vid.volume - vol) > 0.01) vid.volume = vol; }
        }
        tcText = U.fmtTC(vt, 30);
        if (!ctx.ghost && vc.frozen) { frzText = '❚❚ FREEZE'; flash = vc.since < 0.25 ? 0.55 * (1 - vc.since / 0.25) : 0; }
        else if (!ctx.ghost && !running) frzText = w.end ? 'END' : 'PAUSED';
      } else tcText = 'STILL';
      if (node.last.tc !== tcText) { node.tc.textContent = tcText; node.last.tc = tcText; }
      if (node.last.frz !== frzText) { node.frz.textContent = frzText; node.last.frz = frzText; }
      setS(node, 'flash', node.flash, 'opacity', String(r3(flash)));
      setS(node, 'recop', node.rec, 'opacity', (ctx.frame % 30) < 18 ? '1' : '0.25');
    }
  };

  /* =========================== TACTICAL MAP =========================== */
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  ET.map = {
    deps: function (p, el) { var m = p.media[el.mediaId]; return m ? m.name : 'none'; },
    create: function (node) {
      node.img = h('img.tbe-map-img', { alt: '', draggable: 'false' });
      node.blank = h('div.tbe-map-blank', 'NO MAP IMAGE - choose one in the properties panel');
      node.tintEl = h('div.tbe-map-tint');
      node.grid = U.svg('svg', { class: 'tbe-map-grid' });
      node.layer = h('div.tbe-map-layer');
      node.scanbar = h('div.tbe-map-scanbar');
      node.dom = h('div.tbe-map', [node.img, node.blank, node.tintEl, node.grid, node.layer, node.scanbar]);
    },
    update: function (node, el, R) {
      sizeBox(node, el);
      node.layer.style.width = el.w + 'px'; node.layer.style.height = el.h + 'px';
      node.seed = seedOf(el.id);
      if (node.mediaId !== el.mediaId) {
        node.mediaId = el.mediaId;
        node.img.removeAttribute('src');
        node.img.style.display = 'none'; node.blank.style.display = el.mediaId ? 'none' : '';
        if (el.mediaId) TBE.MediaCache.url(el.mediaId).then(function (url) {
          if (node.mediaId !== el.mediaId) return;
          if (url) { node.img.src = url; node.img.style.display = ''; }
          else { node.blank.style.display = ''; node.blank.textContent = 'MAP IMAGE MISSING - re-import it'; TBE.log('warn', 'Missing map image for "' + el.name + '".'); }
        });
      }
      node.img.style.filter = 'brightness(' + el.brightness + ') contrast(' + el.contrast + ') saturate(' + el.saturation + ')';
      node.tintEl.style.background = el.tint; node.tintEl.style.opacity = el.tintOpacity;
      // grid
      var g = node.grid, G = el.grid || {};
      U.clear(g);
      g.setAttribute('width', el.w); g.setAttribute('height', el.h); g.setAttribute('viewBox', '0 0 ' + el.w + ' ' + el.h);
      g.style.display = G.on ? '' : 'none';
      if (G.on && G.size >= 20) {
        var col = G.color, op = G.opacity, step = G.size, path = '', strong = '';
        for (var x = 0, i = 0; x <= el.w + 0.5; x += step, i++) { if (i % 5 === 0) strong += 'M' + x + ' 0V' + el.h; else path += 'M' + x + ' 0V' + el.h; }
        for (var y = 0, j = 0; y <= el.h + 0.5; y += step, j++) { if (j % 5 === 0) strong += 'M0 ' + y + 'H' + el.w; else path += 'M0 ' + y + 'H' + el.w; }
        g.appendChild(U.svg('path', { d: path, stroke: col, 'stroke-opacity': op, 'stroke-width': 1.2, fill: 'none' }));
        g.appendChild(U.svg('path', { d: strong, stroke: col, 'stroke-opacity': Math.min(1, op * 2), 'stroke-width': 2, fill: 'none' }));
        if (G.labels) {
          for (x = 0, i = 0; x < el.w - step * 0.3; x += step, i++) {
            var tx = U.svg('text', { x: x + 8, y: 26, fill: col, 'fill-opacity': Math.min(1, op * 3.2), 'font-family': 'IBM Plex Mono, monospace', 'font-size': 20 });
            tx.textContent = colName(i); g.appendChild(tx);
          }
          for (y = step, j = 1; y < el.h; y += step, j++) {
            var ty = U.svg('text', { x: 8, y: y - 8, fill: col, 'fill-opacity': Math.min(1, op * 3.2), 'font-family': 'IBM Plex Mono, monospace', 'font-size': 20 });
            ty.textContent = (j < 10 ? '0' : '') + j; g.appendChild(ty);
          }
        }
      }
    },
    frame: function (node, el, ctx) {
      var v = look(ctx, node.seed), type = ctx.type, L = ctx.level, scanOn = false;
      var gridOp = 1, imgOp = 1;
      if (ctx.phase !== 'on' && type === 'scan') {
        v.clip = 'inset(0 0 ' + ((1 - L) * 100).toFixed(2) + '% 0)'; scanOn = L > 0 && L < 1;
        setS(node, 'sbar', node.scanbar, 'transform', 'translateY(' + Math.round(L * el.h) + 'px)');
      } else if (ctx.phase !== 'on' && type === 'grid') { gridOp = U.clamp01(L * 2); imgOp = U.clamp01(L * 2 - 1); }
      setS(node, 'sbarD', node.scanbar, 'display', scanOn ? '' : 'none');
      setS(node, 'gridOp', node.grid, 'opacity', String(r3(gridOp)));
      setS(node, 'imgOp', node.img, 'opacity', String(r3(imgOp)));
      setS(node, 'layerOp', node.layer, 'opacity', String(r3(imgOp)));
      boxTransform(node, el, ctx, v);
    }
  };

  /* =========================== MARKERS =========================== */
  ET.marker = {
    create: function (node) {
      node.svg = U.svg('svg', { class: 'tbe-marker-svg' });
      node.label = h('div.tbe-marker-label');
      node.dom = h('div.tbe-marker', [node.svg, node.label]);
    },
    update: function (node, el) {
      var R = Math.max(4, el.radius), col = el.color, sw = el.strokeWidth, size = Math.ceil(R * 2 * 2.1 + 40), half = size / 2;
      var g = node.svg; U.clear(g);
      g.setAttribute('width', size); g.setAttribute('height', size); g.setAttribute('viewBox', (-half) + ' ' + (-half) + ' ' + size + ' ' + size);
      g.style.left = (-half) + 'px'; g.style.top = (-half) + 'px';
      g.style.filter = el.glow > 0 ? 'drop-shadow(0 0 ' + Math.round(4 + el.glow * 12) + 'px ' + U.rgba(col, 0.75) + ')' : '';
      node.pulses = [];
      if (el.pulse && el.pulse.on) for (var i = 0; i < 2; i++) { var pc = U.svg('circle', { r: R, fill: 'none', stroke: col, 'stroke-width': Math.max(1.5, sw * 0.6) }); g.appendChild(pc); node.pulses.push(pc); }
      var shape = el.shape, ring = null, circ = 2 * Math.PI * R;
      var add = function (tag, a) { var e = U.svg(tag, a); g.appendChild(e); return e; };
      if (shape === 'square') {
        add('rect', { x: -R, y: -R, width: R * 2, height: R * 2, fill: col, 'fill-opacity': el.fillOpacity });
        ring = add('rect', { x: -R, y: -R, width: R * 2, height: R * 2, fill: 'none', stroke: col, 'stroke-width': sw }); circ = 8 * R;
      } else if (shape === 'warning') {
        var tri = '0,' + (-R) + ' ' + (R * 0.92) + ',' + (R * 0.7) + ' ' + (-R * 0.92) + ',' + (R * 0.7);
        add('polygon', { points: tri, fill: col, 'fill-opacity': Math.max(0.2, el.fillOpacity) });
        ring = add('polygon', { points: tri, fill: 'none', stroke: col, 'stroke-width': sw, 'stroke-linejoin': 'round' }); circ = 5.2 * R;
        var ex = add('text', { x: 0, y: R * 0.48, 'text-anchor': 'middle', fill: '#f2ede0', 'font-family': 'Barlow Condensed, sans-serif', 'font-weight': 700, 'font-size': R * 1.1 }); ex.textContent = '!';
      } else if (shape === 'pin') {
        var pin = 'M0 0 C ' + (-R * 0.15) + ' ' + (-R * 0.5) + ' ' + (-R * 0.75) + ' ' + (-R * 0.9) + ' ' + (-R * 0.75) + ' ' + (-R * 1.45) + ' A ' + (R * 0.75) + ' ' + (R * 0.75) + ' 0 1 1 ' + (R * 0.75) + ' ' + (-R * 1.45) + ' C ' + (R * 0.75) + ' ' + (-R * 0.9) + ' ' + (R * 0.15) + ' ' + (-R * 0.5) + ' 0 0 Z';
        add('path', { d: pin, fill: col, 'fill-opacity': Math.max(0.35, el.fillOpacity) });
        ring = add('path', { d: pin, fill: 'none', stroke: col, 'stroke-width': sw }); circ = 5 * R;
        add('circle', { cx: 0, cy: -R * 1.45, r: R * 0.28, fill: '#0b0f12' });
      } else if (shape === 'number') {
        add('circle', { r: R, fill: col, 'fill-opacity': 0.9 });
        ring = add('circle', { r: R, fill: 'none', stroke: '#f2ede0', 'stroke-opacity': 0.8, 'stroke-width': Math.max(1.5, sw * 0.5) });
        var nt = add('text', { x: 0, y: R * 0.36, 'text-anchor': 'middle', fill: '#0b0f12', 'font-family': 'Barlow Condensed, sans-serif', 'font-weight': 700, 'font-size': R * 1.05 }); nt.textContent = String(el.number);
      } else if (shape === 'dot') {
        add('circle', { r: Math.max(4, R * 0.2), fill: col });
        ring = add('circle', { r: Math.max(7, R * 0.36), fill: 'none', stroke: col, 'stroke-width': Math.max(1.5, sw * 0.5) }); circ = 2 * Math.PI * Math.max(7, R * 0.36);
      } else if (shape === 'zone') {
        add('circle', { r: R, fill: col, 'fill-opacity': Math.max(0.08, el.fillOpacity) });
        ring = add('circle', { r: R, fill: 'none', stroke: col, 'stroke-width': sw, 'stroke-dasharray': (sw * 3) + ' ' + (sw * 2.5) });
      } else {
        add('circle', { r: R, fill: col, 'fill-opacity': el.fillOpacity });
        ring = add('circle', { r: R, fill: 'none', stroke: col, 'stroke-width': sw });
        if (shape === 'target' || shape === 'crosshair') {
          var tk = R * 0.45, d = 'M0 ' + (-R - tk) + 'V' + (-R + tk) + 'M0 ' + (R - tk) + 'V' + (R + tk) + 'M' + (-R - tk) + ' 0H' + (-R + tk) + 'M' + (R - tk) + ' 0H' + (R + tk);
          add('path', { d: d, stroke: col, 'stroke-width': Math.max(2, sw * 0.8), fill: 'none' });
          if (shape === 'target') add('circle', { r: R * 0.45, fill: 'none', stroke: col, 'stroke-width': Math.max(1.5, sw * 0.6) });
        }
        add('circle', { r: Math.max(3, sw * 1.1), fill: col });
      }
      node.ring = ring; node.circ = circ;
      if (ring && el.shape !== 'zone') ring.setAttribute('stroke-dasharray', circ.toFixed(1) + ' ' + circ.toFixed(1));
      // label
      var L = node.label;
      L.textContent = el.label || '';
      L.style.display = el.label ? '' : 'none';
      L.style.fontSize = el.labelSize + 'px';
      L.style.setProperty('--mk', col);
      L.className = 'tbe-marker-label pos-' + (el.labelPos || 'right');
      L.style.setProperty('--gap', (el.shape === 'dot' ? Math.max(7, R * 0.36) + 10 : R + 14) + 'px');
      node.seed = seedOf(el.id);
      node.last = {};
    },
    frame: function (node, el, ctx) {
      var v = look(ctx, node.seed), drawing = ctx.phase !== 'on' && ctx.type === 'draw';
      if (node.ring && el.shape !== 'zone') setA(node, 'dash', node.ring, 'stroke-dashoffset', (drawing ? node.circ * (1 - ctx.level) : 0).toFixed(1));
      setS(node, 'lblop', node.label, 'opacity', String(r3(drawing ? U.clamp01(ctx.level * 2 - 1) : 1)));
      if (node.pulses.length) {
        var P = el.pulse, R = Math.max(4, el.radius);
        node.pulses.forEach(function (pc, i) {
          var ph = ((ctx.t * P.speed + i * 0.5) % 1 + 1) % 1;
          setA(node, 'pr' + i, pc, 'r', (R * (1 + 0.95 * ph)).toFixed(1));
          setA(node, 'po' + i, pc, 'stroke-opacity', r3(P.intensity * (1 - ph) * 0.85 * (ctx.level >= 1 ? 1 : ctx.level)));
        });
      }
      var s = (el.scale || 1) * v.sx;
      setS(node, 'tf', node.dom, 'transform', 'translate(' + r3(el.x) + 'px,' + r3(el.y) + 'px) scale(' + r3(s) + ')');
      setS(node, 'op', node.dom, 'opacity', String(r3(U.clamp01(v.op * (el.opacity == null ? 1 : el.opacity) * ctx.presence))));
    }
  };

  /* =========================== ARROWS / ROUTES =========================== */
  function buildPath(points, curve) {
    var segs = [];
    var P = points;
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], k = (curve || 0) / 6;
      segs.push([p1, [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k], [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k], p2]);
    }
    var d = 'M' + r3(P[0][0]) + ' ' + r3(P[0][1]);
    segs.forEach(function (s) { d += 'C' + [s[1][0], s[1][1], s[2][0], s[2][1], s[3][0], s[3][1]].map(r3).join(' '); });
    // sample for length / position lookups
    var samples = [{ x: P[0][0], y: P[0][1], l: 0 }], len = 0;
    segs.forEach(function (s) {
      for (var j = 1; j <= 32; j++) {
        var t = j / 32, u = 1 - t;
        var x = u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0];
        var y = u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1];
        var last = samples[samples.length - 1];
        len += Math.hypot(x - last.x, y - last.y);
        samples.push({ x: x, y: y, l: len });
      }
    });
    return { d: d, samples: samples, len: len };
  }
  function pointAt(samples, l) {
    if (l <= 0) return { x: samples[0].x, y: samples[0].y, a: Math.atan2(samples[1].y - samples[0].y, samples[1].x - samples[0].x) };
    var lo = 0, hi = samples.length - 1;
    while (lo < hi - 1) { var mid = (lo + hi) >> 1; if (samples[mid].l < l) lo = mid; else hi = mid; }
    var a = samples[lo], b = samples[hi], f = b.l > a.l ? (l - a.l) / (b.l - a.l) : 0;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  TBE.pathTools = { buildPath: buildPath, pointAt: pointAt };
  ET.arrow = {
    deps: function (p, el) { var par = S.find(p, el.parentId); return par && par.type === 'map' ? par.w + 'x' + par.h : 'world'; },
    create: function (node, el) {
      var mid = 'tbe-m-' + el.id;
      node.svg = U.svg('svg', { class: 'tbe-arrow', overflow: 'visible' });
      var defs = U.svg('defs');
      node.mask = U.svg('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -20000, y: -20000, width: 40000, height: 40000 });
      node.mpath = U.svg('path', { fill: 'none', stroke: '#fff', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      node.mask.appendChild(node.mpath); defs.appendChild(node.mask); node.svg.appendChild(defs);
      node.vis = U.svg('g', { mask: 'url(#' + mid + ')' });
      node.glowP = U.svg('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      node.line = U.svg('path', { fill: 'none', 'stroke-linejoin': 'round' });
      node.vis.appendChild(node.glowP); node.vis.appendChild(node.line);
      node.tail = U.svg('circle');
      node.head = U.svg('path', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      node.head2 = U.svg('path', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      node.pg = U.svg('g');
      node.hit = U.svg('path', { class: 'tbe-hit', fill: 'none', stroke: 'transparent', 'stroke-width': 36 });
      [node.vis, node.tail, node.pg, node.head, node.head2, node.hit].forEach(function (e) { node.svg.appendChild(e); });
      node.dom = node.svg;
    },
    update: function (node, el, R) {
      var par = S.find(R.project, el.parentId), inMap = par && par.type === 'map';
      var W = inMap ? par.w : TBE.W, H = inMap ? par.h : TBE.H;
      node.svg.setAttribute('width', W); node.svg.setAttribute('height', H);
      node.svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var geo = buildPath(el.points, el.curve);
      node.geo = geo;
      [node.mpath, node.glowP, node.line, node.hit].forEach(function (p) { p.setAttribute('d', geo.d); });
      var w = el.width, col = el.color;
      node.mpath.setAttribute('stroke-width', w + 34);
      node.mpath.setAttribute('stroke-dasharray', geo.len.toFixed(1) + ' ' + (geo.len + 50).toFixed(1));
      fitMask(node.mask, geo.samples, w * 3.2 + 60);
      node.line.setAttribute('stroke', col); node.line.setAttribute('stroke-width', w);
      node.line.setAttribute('stroke-linecap', el.dash === 'dotted' ? 'round' : 'butt');
      node.line.setAttribute('stroke-dasharray', el.dash === 'dashed' ? (w * 3.2) + ' ' + (w * 2.2) : el.dash === 'dotted' ? '0.1 ' + (w * 2.4) : 'none');
      node.glowP.setAttribute('stroke', col); node.glowP.setAttribute('stroke-width', w * 3.2); node.glowP.setAttribute('stroke-opacity', 0.16 * (el.glow || 0));
      node.svg.style.filter = el.glow > 0 ? 'drop-shadow(0 0 ' + Math.round(3 + el.glow * 9) + 'px ' + U.rgba(col, 0.7) + ')' : '';
      node.tail.setAttribute('r', el.tail === 'dot' ? Math.max(4, w * 1.3) : 0);
      node.tail.setAttribute('fill', col);
      node.tail.setAttribute('cx', el.points[0][0]); node.tail.setAttribute('cy', el.points[0][1]);
      var hs = el.headSize;
      if (el.head === 'chevron') { node.head.setAttribute('d', 'M' + (-hs) + ' ' + (-hs * 0.62) + 'L0 0L' + (-hs) + ' ' + (hs * 0.62)); node.head.setAttribute('fill', 'none'); node.head.setAttribute('stroke', col); node.head.setAttribute('stroke-width', Math.max(3, w)); }
      else if (el.head === 'triangle') { node.head.setAttribute('d', 'M' + (hs * 0.2) + ' 0L' + (-hs) + ' ' + (-hs * 0.55) + 'L' + (-hs * 0.72) + ' 0L' + (-hs) + ' ' + (hs * 0.55) + 'Z'); node.head.setAttribute('fill', col); node.head.setAttribute('stroke', 'none'); }
      else node.head.setAttribute('d', '');
      ['d', 'fill', 'stroke', 'stroke-width'].forEach(function (a) { var v = node.head.getAttribute(a); if (v != null) node.head2.setAttribute(a, v); else node.head2.removeAttribute(a); });
      node.head2.style.display = el.headStart && el.head !== 'none' ? '' : 'none';
      U.clear(node.pg); node.pulseEls = [];
      if (el.pulses && el.pulses.on) for (var i = 0; i < Math.min(12, el.pulses.count); i++) {
        var c = U.svg('circle', { r: el.pulses.size, fill: '#f6efe0' }); node.pg.appendChild(c); node.pulseEls.push(c);
      }
      node.pg.style.filter = 'drop-shadow(0 0 6px ' + U.rgba(col, 0.9) + ')';
      node.last = {};
    },
    frame: function (node, el, ctx) {
      var geo = node.geo, L = geo.len, lvl = ctx.level, dp = 1, op = 1;
      if (ctx.phase === 'in' || ctx.phase === 'out') {
        if (ctx.type === 'draw' || ctx.type === 'undraw') dp = lvl;
        else if (ctx.type === 'none') op = lvl > 0 ? 1 : 0;
        else op = lvl;
      }
      setA(node, 'mo', node.mpath, 'stroke-dashoffset', (L * (1 - dp)).toFixed(1));
      var hp = pointAt(geo.samples, L * dp);
      var showHead = dp > 0.015 && el.head !== 'none';
      setA(node, 'hd', node.head, 'transform', 'translate(' + r3(hp.x) + ' ' + r3(hp.y) + ') rotate(' + r3(hp.a * 180 / Math.PI) + ')');
      setA(node, 'hv', node.head, 'opacity', showHead ? 1 : 0);
      setA(node, 'tv', node.tail, 'opacity', dp > 0 && !el.headStart ? 1 : 0);
      if (el.headStart) { var sp0 = pointAt(geo.samples, 0); setA(node, 'h2', node.head2, 'transform', 'translate(' + r3(sp0.x) + ' ' + r3(sp0.y) + ') rotate(' + r3(sp0.a * 180 / Math.PI + 180) + ')'); setA(node, 'h2v', node.head2, 'opacity', dp > 0.015 ? 1 : 0); }
      var P = el.pulses;
      if (node.pulseEls.length) {
        var n = node.pulseEls.length, drawn = L * dp;
        node.pulseEls.forEach(function (c, i) {
          var f = ((ctx.t * P.speed + i / n) % 1 + 1) % 1, at = pointAt(geo.samples, f * drawn);
          setA(node, 'px' + i, c, 'cx', r3(at.x)); setA(node, 'py' + i, c, 'cy', r3(at.y));
          setA(node, 'pa' + i, c, 'opacity', r3(dp > 0.15 ? Math.sin(Math.PI * f) : 0));
        });
      }
      setS(node, 'op', node.dom, 'opacity', String(r3(U.clamp01(op * (el.opacity == null ? 1 : el.opacity) * ctx.presence))));
    }
  };

  /* =========================== OBJECTIVE OUTLINES =========================== */
  /* a box element (moves / resizes / rotates like a panel). shape: rect | ellipse | brackets | poly.
     Polygon points are 0..1 of the box, so resizing the box reshapes the polygon. */
  function outlinePath(el) {
    var w = el.w, H = el.h, r = Math.max(0, Math.min(el.radius || 0, w / 2, H / 2));
    if (el.shape === 'ellipse') return 'M0 ' + r3(H / 2) + 'A' + r3(w / 2) + ' ' + r3(H / 2) + ' 0 1 1 ' + r3(w) + ' ' + r3(H / 2) + 'A' + r3(w / 2) + ' ' + r3(H / 2) + ' 0 1 1 0 ' + r3(H / 2) + 'Z';
    if (el.shape === 'poly' && el.points && el.points.length > 2) return 'M' + el.points.map(function (q) { return r3(q[0] * w) + ' ' + r3(q[1] * H); }).join('L') + 'Z';
    if (el.shape === 'brackets') {
      var k = Math.max(10, Math.min(w, H) * 0.22);
      return 'M0 ' + r3(k) + 'V0H' + r3(k) + 'M' + r3(w - k) + ' 0H' + r3(w) + 'V' + r3(k) + 'M' + r3(w) + ' ' + r3(H - k) + 'V' + r3(H) + 'H' + r3(w - k) + 'M' + r3(k) + ' ' + r3(H) + 'H0V' + r3(H - k);
    }
    if (!r) return 'M0 0H' + r3(w) + 'V' + r3(H) + 'H0Z';
    return 'M' + r + ' 0H' + r3(w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r3(w) + ' ' + r + 'V' + r3(H - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r3(w - r) + ' ' + r3(H) + 'H' + r + 'A' + r + ' ' + r + ' 0 0 1 0 ' + r3(H - r) + 'V' + r + 'A' + r + ' ' + r + ' 0 0 1 ' + r + ' 0Z';
  }
  ET.outline = {
    create: function (node, el) {
      var mid = 'tbe-om-' + el.id;
      node.svg = U.svg('svg', { overflow: 'visible' });
      node.mask = U.svg('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -5000, y: -5000, width: 10000, height: 10000 });
      node.mpath = U.svg('path', { fill: 'none', stroke: '#fff', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      node.mask.appendChild(node.mpath);
      var defs = U.svg('defs'); defs.appendChild(node.mask); node.svg.appendChild(defs);
      node.fill = U.svg('path', { stroke: 'none' });
      node.pulse = U.svg('path', { fill: 'none', 'stroke-linejoin': 'round' });
      node.line = U.svg('path', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', mask: 'url(#' + mid + ')' });
      [node.fill, node.pulse, node.line].forEach(function (e) { node.svg.appendChild(e); });
      node.label = h('div.tbe-outline-label');
      node.dom = h('div.tbe-outline', [node.svg, node.label]);
    },
    update: function (node, el) {
      sizeBox(node, el);
      var d = outlinePath(el), col = el.color, w = el.width;
      node.svg.setAttribute('width', el.w); node.svg.setAttribute('height', el.h); node.svg.setAttribute('viewBox', '0 0 ' + el.w + ' ' + el.h);
      [node.mpath, node.fill, node.pulse, node.line].forEach(function (p) { p.setAttribute('d', d); });
      node.mpath.setAttribute('stroke-width', w + 30);
      fitMask(node.mask, [[0, 0], [el.w, el.h]], w * 2 + 60);
      node.fill.setAttribute('fill', el.shape === 'brackets' ? 'none' : col); node.fill.setAttribute('fill-opacity', el.fillOpacity || 0);
      node.line.setAttribute('stroke', col); node.line.setAttribute('stroke-width', w);
      node.line.setAttribute('stroke-dasharray', el.dash === 'dashed' ? (w * 3.2) + ' ' + (w * 2.2) : el.dash === 'dotted' ? '0.1 ' + (w * 2.4) : 'none');
      node.pulse.setAttribute('stroke', col);
      node.pulse.style.display = el.pulse && el.pulse.on ? '' : 'none';
      node.svg.style.filter = el.glow > 0 ? 'drop-shadow(0 0 ' + Math.round(3 + el.glow * 12) + 'px ' + U.rgba(col, 0.75) + ')' : '';
      var L = node.label, pos = el.labelPos || 'top';
      L.textContent = el.label || ''; L.style.display = el.label ? '' : 'none';
      L.style.fontSize = el.labelSize + 'px'; L.style.setProperty('--oc', col);
      var ls = L.style; ls.left = ls.right = ls.top = ls.bottom = 'auto'; ls.margin = '0';
      if (pos === 'bottom') { ls.left = '0'; ls.top = '100%'; ls.marginTop = '10px'; }
      else if (pos === 'right') { ls.left = '100%'; ls.top = '0'; ls.marginLeft = '12px'; }
      else if (pos === 'left') { ls.right = '100%'; ls.top = '0'; ls.marginRight = '12px'; }
      else { ls.left = '0'; ls.bottom = '100%'; ls.marginBottom = '10px'; }
      node.seed = seedOf(el.id); node.last = {};
    },
    frame: function (node, el, ctx) {
      var v = look(ctx, node.seed), dp = 1;
      if (ctx.phase !== 'on' && (ctx.type === 'draw' || ctx.type === 'undraw')) { dp = ctx.level; v.op = 1; }
      setA(node, 'mo', node.mpath, 'stroke-dashoffset', r3(1 - dp));
      setS(node, 'fo', node.fill, 'opacity', String(r3(dp)));
      setS(node, 'lo', node.label, 'opacity', String(r3(U.clamp01(dp * 2 - 1))));
      if (el.pulse && el.pulse.on) {
        var ph = ((ctx.t * (el.pulse.speed || 0.8)) % 1 + 1) % 1;
        setA(node, 'pw', node.pulse, 'stroke-width', r3(el.width * (1 + ph * 4)));
        setA(node, 'po', node.pulse, 'stroke-opacity', r3((el.pulse.intensity || 0.6) * (1 - ph) * dp));
      }
      boxTransform(node, el, ctx, v);
    }
  };

  /* =========================== CONNECTIONS =========================== */
  /* a line between two elements (or free points). Attached ends follow their element wherever it
     is - inside a map, in the world or fixed on screen - because the line is drawn in screen space
     from each element's current on-screen outline. */
  function linkEnd(R, end, otherC) {
    var el = end.id && R.idx ? R.idx[end.id] : null, shape = el ? R.screenShape(el) : null;
    if (!shape || !shape.length) {
      var q = C.project(C.matrix(R.lastCam), end.x || 0, end.y || 0, 0);
      return { x: q.x, y: q.y, c: { x: q.x, y: q.y } };
    }
    var b = TBE.Renderer.bbox(shape), c = { x: b.cx, y: b.cy }, a = end.anchor || 'auto';
    if (a === 'center' || !otherC) return { x: c.x, y: c.y, c: c };
    if (a === 'top') return { x: c.x, y: b.y, c: c };
    if (a === 'bottom') return { x: c.x, y: b.y + b.h, c: c };
    if (a === 'left') return { x: b.x, y: c.y, c: c };
    if (a === 'right') return { x: b.x + b.w, y: c.y, c: c };
    // auto: where the line towards the other end leaves the element's box
    var dx = otherC.x - c.x, dy = otherC.y - c.y;
    if (!dx && !dy) return { x: c.x, y: c.y, c: c };
    var tx = dx ? (b.w / 2 + 6) / Math.abs(dx) : Infinity, ty = dy ? (b.h / 2 + 6) / Math.abs(dy) : Infinity, k = Math.min(tx, ty, 1);
    return { x: c.x + dx * k, y: c.y + dy * k, c: c };
  }
  function centerOf(R, end) {
    var el = end.id && R.idx ? R.idx[end.id] : null, shape = el ? R.screenShape(el) : null;
    if (shape && shape.length) { var b = TBE.Renderer.bbox(shape); return { x: b.cx, y: b.cy }; }
    var q = C.project(C.matrix(R.lastCam), end.x || 0, end.y || 0, 0);
    return { x: q.x, y: q.y };
  }
  ET.link = {
    deps: function (p, el) { return [el.from.id, el.to.id].join('|'); },
    create: function (node, el) {
      var mid = 'tbe-lm-' + el.id;
      node.svg = U.svg('svg', { class: 'tbe-link', width: 1920, height: 1080, viewBox: '0 0 1920 1080', overflow: 'visible' });
      node.mask = U.svg('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -4000, y: -4000, width: 10000, height: 10000 });
      node.mpath = U.svg('path', { fill: 'none', stroke: '#fff', 'stroke-linecap': 'round' });
      node.mask.appendChild(node.mpath);
      var defs = U.svg('defs'); defs.appendChild(node.mask); node.svg.appendChild(defs);
      node.line = U.svg('path', { fill: 'none', mask: 'url(#' + mid + ')' });
      node.headA = U.svg('path'); node.headB = U.svg('path');
      node.dotA = U.svg('circle'); node.dotB = U.svg('circle');
      node.pg = U.svg('g');
      node.lbg = U.svg('rect', { rx: 3, fill: 'rgba(5,8,10,0.82)' }); node.ltx = U.svg('text', { class: 'tbe-link-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      node.hit = U.svg('path', { class: 'tbe-hit', fill: 'none', stroke: 'transparent', 'stroke-width': 30 });
      [node.line, node.pg, node.headA, node.headB, node.dotA, node.dotB, node.lbg, node.ltx, node.hit].forEach(function (e) { node.svg.appendChild(e); });
      node.dom = node.svg;
    },
    update: function (node, el) {
      var col = el.color, w = el.width, hs = el.headSize;
      node.line.setAttribute('stroke', col); node.line.setAttribute('stroke-width', w);
      node.line.setAttribute('stroke-linecap', el.dash === 'dotted' ? 'round' : 'butt');
      node.line.setAttribute('stroke-dasharray', el.dash === 'dashed' ? (w * 3.4) + ' ' + (w * 2.4) : el.dash === 'dotted' ? '0.1 ' + (w * 2.6) : 'none');
      node.mpath.setAttribute('stroke-width', w + 30);
      var head = 'M' + (hs * 0.2) + ' 0L' + (-hs) + ' ' + (-hs * 0.55) + 'L' + (-hs * 0.7) + ' 0L' + (-hs) + ' ' + (hs * 0.55) + 'Z';
      [node.headA, node.headB].forEach(function (p) { p.setAttribute('d', head); p.setAttribute('fill', col); });
      [node.dotA, node.dotB].forEach(function (c) { c.setAttribute('r', el.endDots ? Math.max(3, w * 1.4) : 0); c.setAttribute('fill', col); });
      node.svg.style.filter = el.glow > 0 ? 'drop-shadow(0 0 ' + Math.round(3 + el.glow * 9) + 'px ' + U.rgba(col, 0.7) + ')' : '';
      node.ltx.textContent = el.label || ''; node.ltx.setAttribute('fill', col); node.ltx.style.fontSize = (el.labelSize || 22) + 'px';
      U.clear(node.pg); node.pulseEls = [];
      if (el.pulses && el.pulses.on) for (var i = 0; i < Math.min(8, el.pulses.count || 2); i++) { var pc = U.svg('circle', { r: el.pulses.size || 5, fill: '#f6efe0' }); node.pg.appendChild(pc); node.pulseEls.push(pc); }
      node.seed = seedOf(el.id); node.last = {};
    },
    frame: function (node, el, ctx) {
      var R = ctx.R, ca = centerOf(R, el.from), cb = centerOf(R, el.to);
      var a = linkEnd(R, el.from, cb), b = linkEnd(R, el.to, ca);
      node.ends = { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
      // quadratic curve: the control point sits beside the middle of the line
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      var k = (el.curve || 0) * 0.5, qx = mx - dy * k, qy = my + dx * k;
      var d = 'M' + r3(a.x) + ' ' + r3(a.y) + 'Q' + r3(qx) + ' ' + r3(qy) + ' ' + r3(b.x) + ' ' + r3(b.y);
      var pt = function (u) { var v1 = 1 - u; return { x: v1 * v1 * a.x + 2 * v1 * u * qx + u * u * b.x, y: v1 * v1 * a.y + 2 * v1 * u * qy + u * u * b.y }; };
      var arcLen = 0, prev = a; for (var s = 1; s <= 24; s++) { var q = pt(s / 24); arcLen += Math.hypot(q.x - prev.x, q.y - prev.y); prev = q; }
      setA(node, 'd', node.line, 'd', d); setA(node, 'md', node.mpath, 'd', d); setA(node, 'hd', node.hit, 'd', d);
      fitMask(node.mask, [a, b, { x: qx, y: qy }], (el.width || 3) * 2 + 60);
      var dp = 1, op = 1;
      if (ctx.phase === 'in' || ctx.phase === 'out') { if (ctx.type === 'draw' || ctx.type === 'undraw') dp = ctx.level; else if (ctx.type === 'none') op = ctx.level > 0 ? 1 : 0; else op = ctx.level; }
      setA(node, 'mda', node.mpath, 'stroke-dasharray', r3(arcLen) + ' ' + r3(arcLen + 60));
      setA(node, 'mo', node.mpath, 'stroke-dashoffset', r3(arcLen * (1 - dp)));
      var hp = pt(Math.max(0.0001, dp)), hb = pt(Math.max(0, dp - 0.02)), ang = Math.atan2(hp.y - hb.y, hp.x - hb.x) * 180 / Math.PI;
      var showEnd = (el.head === 'end' || el.head === 'both') && dp > 0.02, showStart = (el.head === 'start' || el.head === 'both') && dp > 0.02;
      setA(node, 'hbt', node.headB, 'transform', 'translate(' + r3(hp.x) + ' ' + r3(hp.y) + ') rotate(' + r3(ang) + ')');
      setA(node, 'hbo', node.headB, 'opacity', showEnd ? 1 : 0);
      var s0 = pt(0.02), angA = Math.atan2(a.y - s0.y, a.x - s0.x) * 180 / Math.PI;
      setA(node, 'hat', node.headA, 'transform', 'translate(' + r3(a.x) + ' ' + r3(a.y) + ') rotate(' + r3(angA) + ')');
      setA(node, 'hao', node.headA, 'opacity', showStart ? 1 : 0);
      setA(node, 'dax', node.dotA, 'cx', r3(a.x)); setA(node, 'day', node.dotA, 'cy', r3(a.y)); setA(node, 'dao', node.dotA, 'opacity', dp > 0 && !showStart ? 1 : 0);
      setA(node, 'dbx', node.dotB, 'cx', r3(b.x)); setA(node, 'dby', node.dotB, 'cy', r3(b.y)); setA(node, 'dbo', node.dotB, 'opacity', dp >= 0.999 && !showEnd ? 1 : 0);
      var lm = pt(0.5);
      if (el.label) {
        setA(node, 'lx', node.ltx, 'x', r3(lm.x)); setA(node, 'ly', node.ltx, 'y', r3(lm.y));
        var tw = (el.label.length * (el.labelSize || 22) * 0.52) + 16, th = (el.labelSize || 22) + 8;
        setA(node, 'bx', node.lbg, 'x', r3(lm.x - tw / 2)); setA(node, 'by', node.lbg, 'y', r3(lm.y - th / 2));
        setA(node, 'bw', node.lbg, 'width', r3(tw)); setA(node, 'bh', node.lbg, 'height', r3(th));
      }
      setA(node, 'lo', node.ltx, 'opacity', el.label ? r3(U.clamp01(dp * 2 - 1)) : 0); setA(node, 'lbo', node.lbg, 'opacity', el.label ? r3(U.clamp01(dp * 2 - 1)) : 0);
      if (node.pulseEls.length) {
        var n = node.pulseEls.length, P = el.pulses;
        node.pulseEls.forEach(function (c, i) {
          var f = ((ctx.t * (P.speed || 0.4) + i / n) % 1 + 1) % 1, at = pt(f * dp);
          setA(node, 'px' + i, c, 'cx', r3(at.x)); setA(node, 'py' + i, c, 'cy', r3(at.y));
          setA(node, 'pa' + i, c, 'opacity', r3(dp > 0.15 ? Math.sin(Math.PI * f) : 0));
        });
      }
      // hidden with the elements it connects (unless switched off)
      var ends = 1;
      if (el.hideWithEnds && !ctx.ghost && !ctx.ghostAll && ctx.state) [el.from.id, el.to.id].forEach(function (id) { var nn = id && ctx.state.nodes[id]; if (nn) ends = Math.min(ends, nn.eff == null ? nn.level : nn.eff); });
      setS(node, 'op', node.dom, 'opacity', String(r3(U.clamp01(op * ends * (el.opacity == null ? 1 : el.opacity) * ctx.presence))));
    }
  };

  /* =========================== COMMUNICATIONS =========================== */
  /* ONE panel shows every speaker.
       Level 1  the panel's own settings = the global communications style
       Level 2  each speaker's optional overrides (speaker.look): layout, size, colours,
                font, waveform style, activity light, speaker-change transition
     When the active speaker changes, the effective look is applied inside the SAME
     panel - no extra layers. Everything is a pure function of (project, events, t),
     so replay, scrubbing and the stage window always agree. The waveform reads the
     EDITED audio clips (trims, splits, gaps, fades) of the active speaker. */
  var NOISE_URL = null;
  function noiseURL() {
    if (NOISE_URL) return NOISE_URL;
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), img = g.createImageData(128, 128), rnd = U.rng(31337);
    for (var i = 0; i < img.data.length; i += 4) { var v = Math.floor(rnd() * 255); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    NOISE_URL = c.toDataURL('image/png');
    return NOISE_URL;
  }
  function statusDef(p, id) {
    for (var i = 0; i < (p.statuses || []).length; i++) if (p.statuses[i].id === id) return p.statuses[i];
    return id ? { id: id, label: String(id).toUpperCase(), color: '#a59d8e', indicator: 'dot', effect: 'none' } : null;
  }
  var HEAD_LAYOUTS = { expanded: 1, compact: 1, horizontal: 1, vertical: 1 };
  function place(elm, x, y, w, hh) {
    if (!elm) return;
    elm.style.left = Math.round(x) + 'px'; elm.style.top = Math.round(y) + 'px';
    if (w != null) elm.style.width = Math.max(0, Math.round(w)) + 'px';
    if (hh != null) elm.style.height = Math.max(0, Math.round(hh)) + 'px';
  }
  /* the effective look of panel `el` while speaker `spk` is active (speaker.look overrides the panel) */
  ET.commsLook = function (el, spk) {
    var L = (spk && spk.look) || {}, tr = el.transition || {};
    var has = function (k) { return L[k] !== undefined && L[k] !== null && L[k] !== ''; };
    var pick = function (k, fallback) { return has(k) ? L[k] : fallback; };
    return {
      layout: pick('layout', el.layout || 'expanded'),
      w: +pick('w', el.w) || el.w, h: +pick('h', el.h) || el.h,
      accent: pick('accent', el.accent || '#b3261e'),
      textColor: pick('textColor', el.textColor || '#e7e0cd'),
      bgColor: pick('bgColor', el.bgColor || '#06090b'),
      bgOpacity: pick('bgOpacity', el.bgOpacity),
      borderColor: pick('borderColor', el.borderColor || '#e7e0cd'),
      waveStyle: pick('waveStyle', (el.wave && el.wave.style) || 'line'),
      showActivity: has('showActivity') ? !!L.showActivity : el.showActivity !== false,
      indicator: pick('indicator', ''),
      nameFont: pick('nameFont', el.nameFont || 'Barlow Condensed'),
      nameScale: +pick('nameScale', el.nameScale || 1) || 1,
      transition: pick('transition', tr.type || 'none'),
      transitionDur: Math.max(0.05, +pick('transitionDur', tr.dur != null ? tr.dur : 0.45) || 0.45)
    };
  };
  ET.COMMS_TRANSITIONS = [['none', 'Instant cut'], ['crossfade', 'Crossfade'], ['slide', 'Slide'], ['glitch', 'Glitch'], ['interference', 'Signal interference'], ['scan', 'Portrait scan']];

  /* geometry of one layout (runs when the panel or the effective layout / size changes) */
  function layoutComms(node, el, eff) {
    var d = node.dom, L = eff.layout, W = eff.w, H = eff.h, pad = 16;
    node.dom.style.width = W + 'px'; node.dom.style.height = H + 'px';
    var ghost = d.classList.contains('tbe-ghost'), lost = d.classList.contains('lost'), idle = d.classList.contains('idle');
    d.className = 'tbe-comms tbe-node lay-' + L + (ghost ? ' tbe-ghost' : '') + (lost ? ' lost' : '') + (idle ? ' idle' : '');
    U.clear(node.roster); node.chips = {};
    (node.list || []).forEach(function (s) {
      var chip = L === 'tactical' ? h('span.chip.slot', { title: s.name }, [h('i', { style: { background: s.color } }), (s.callsign || s.name).slice(0, 3)])
        : h('span.chip', [h('i', { style: { background: s.color } }), (s.callsign || s.name)]);
      node.chips[s.id] = chip; node.roster.appendChild(chip);
    });
    var showHead = !!HEAD_LAYOUTS[L], showRoster = el.showRoster && (L === 'expanded' || L === 'vertical' || L === 'tactical');
    var portraitOn = el.showPortrait, waveOn = el.showWave, top = showHead ? (L === 'compact' ? 44 : 48) : 0;
    node.head.style.display = showHead ? '' : 'none';
    node.strip.style.display = L === 'tactical' ? '' : 'none';
    node.foot.style.display = L === 'tactical' ? '' : 'none';
    node.card.style.display = L === 'tactical' ? '' : 'none';
    node.roster.style.display = showRoster ? '' : 'none';
    node.kicker.style.display = L === 'tactical' && el.kicker ? '' : 'none';
    node.sub.style.display = L === 'tactical' ? '' : 'none';
    node.role.style.display = el.showRole && L !== 'compact' && L !== 'minimal' && L !== 'tactical' ? '' : 'none';
    node.meta.style.display = el.showMeta && L !== 'compact' && L !== 'minimal' ? '' : 'none';
    node.nameRow.style.display = el.showName ? '' : 'none';
    node.portrait.style.display = portraitOn ? '' : 'none';
    node.canvas.style.display = waveOn ? '' : 'none';
    if (L === 'tactical') { node.roster.appendChild(node.act); node.act.textContent = 'TX'; }
    else { node.head.insertBefore(node.act, node.sigEl); node.act.textContent = '● LIVE'; }
    node.act.style.display = eff.showActivity ? '' : 'none';
    node.sigEl.style.display = el.showStatus ? '' : 'none';
    if (showHead) node.head.insertBefore(node.badge, node.act);
    else if (L === 'tactical') node.foot.appendChild(node.badge);
    else node.info.appendChild(node.badge);
    node.badge.style.display = el.showBadge ? '' : 'none';
    var pw = 0, ph = 0, cw = 60, ch = 30, ix, iy, iw, ih, cx, cy;
    if (L === 'compact') {
      var mh = H - top - 10; ph = mh; pw = portraitOn ? mh : 0;
      place(node.portrait, pad, top, pw, ph);
      ix = pad + (pw ? pw + 14 : 0); iy = top; iw = W - ix - pad; ih = mh;
      ch = Math.max(16, mh - 40); cw = iw; cx = ix; cy = top + mh - ch;
    } else if (L === 'horizontal') {
      var hh = H - top - 12; ph = hh; pw = portraitOn ? Math.round(hh * 0.86) : 0;
      place(node.portrait, pad, top, pw, ph);
      ix = pad + (pw ? pw + 18 : 0); iy = top; iw = Math.min(420, (W - ix - pad) * 0.42); ih = hh;
      cx = ix + iw + 18; cy = top; cw = W - cx - pad; ch = hh;
    } else if (L === 'vertical') {
      var rh = showRoster ? 72 : 0; pw = portraitOn ? W - 2 * pad : 0; ph = portraitOn ? Math.min(Math.round(pw * 1.05), Math.round(H * 0.46)) : 0;
      place(node.portrait, pad, top, pw, ph);
      ix = pad; iy = top + (ph ? ph + 12 : 0); iw = W - 2 * pad; ih = H - iy - rh - 12;
      ch = U.clamp(ih - 120, 30, 110); cw = iw; cx = ix; cy = iy + ih - ch;
      place(node.roster, pad, H - rh - 8, W - 2 * pad, rh);
    } else if (L === 'minimal') {
      var m2 = H - 20; ph = m2; pw = portraitOn ? m2 : 0;
      place(node.portrait, 10, 10, pw, ph);
      ix = 10 + (pw ? pw + 14 : 4); iy = 8; iw = W - ix - 12; ih = H - 16;
      ch = Math.max(14, ih - 40); cw = iw; cx = ix; cy = iy + ih - ch;
    } else if (L === 'tactical') {
      var slotH = showRoster ? 58 : 0, cardY = 10 + (slotH ? slotH + 10 : 0), cardH = H - cardY - 40;
      place(node.roster, pad, 10, W - 2 * pad, slotH);
      place(node.card, pad, cardY, W - 2 * pad, cardH);
      place(node.strip, pad + 10, cardY + 10, 104, cardH - 20);
      ph = cardH - 20; pw = portraitOn ? Math.round(ph * 0.92) : 0;
      place(node.portrait, pad + 128, cardY + 10, pw, ph);
      ix = pad + 128 + (pw ? pw + 22 : 0); iy = cardY + 10; iw = W - ix - pad - 14; ih = ph;
      ch = U.clamp(Math.round(ih * 0.26), 18, 64); cw = iw; cx = ix; cy = iy + ih - ch;
      place(node.foot, pad, H - 34, W - 2 * pad, 26);
    } else {   // expanded
      var rh2 = showRoster ? 38 : 0, mh2 = Math.max(40, H - top - rh2 - 12); ph = mh2; pw = portraitOn ? Math.round(mh2 / 1.18) : 0;
      place(node.portrait, pad, top, pw, ph);
      ix = pad + (pw ? pw + 20 : 0); iy = top; iw = W - ix - pad; ih = mh2;
      ch = U.clamp(mh2 - 106, 26, 90); cw = iw; cx = ix; cy = top + mh2 - ch;
      place(node.roster, pad, H - 38, W - 2 * pad, 26);
    }
    place(node.info, ix, iy, iw, ih);
    cw = Math.max(40, Math.round(cw)); ch = Math.max(10, Math.round(ch));
    place(node.canvas, cx, cy, cw, ch);
    // backing store at the real output resolution (1.1); drawing stays in logical px (see drawWave)
    var ps = (node.R && node.R.pixelScale) || 1;
    node.canvas.width = Math.max(1, Math.round(cw * ps)); node.canvas.height = Math.max(1, Math.round(ch * ps));
    node.cw = cw; node.ch = ch; node.ps = node.canvas.width / cw;
    node.baseNameSize = Math.round(L === 'tactical' ? U.clamp(ih * 0.3, 26, 64) : L === 'minimal' ? U.clamp(H * 0.34, 20, 40) : L === 'compact' ? 30 : L === 'vertical' ? 38 : 46);
    node.last = {};
  }

  /* the panel box of one look, anchored at the panel's "grow from" corner */
  function commsBox(el, look, anc) {
    var ox = anc === 'tr' || anc === 'br' ? el.w - look.w : anc === 'c' ? (el.w - look.w) / 2 : 0;
    var oy = anc === 'bl' || anc === 'br' ? el.h - look.h : anc === 'c' ? (el.h - look.h) / 2 : 0;
    return { x: el.x + ox, y: el.y + oy, w: look.w, h: look.h };
  }
  /* insets [top, right, bottom, left] of the morphing frame inside the drawn box (negative = outside),
     or null when there is nothing to morph */
  function commsMorph(p, el, st, eff, box, anc) {
    var tr = el.transition || {};
    if (!st || tr.morph === false || !(st.since >= 0) || st.since >= eff.transitionDur) return null;
    var prev = st.prev ? p.speakers.filter(function (s) { return s.id === st.prev; })[0] : null;
    var pe = ET.commsLook(el, prev);
    if (pe.w === eff.w && pe.h === eff.h) return null;
    var pb = commsBox(el, pe, anc), k = 1 - U.ease('inOutCubic', U.clamp01(st.since / eff.transitionDur));
    return [(pb.y - box.y) * k, (box.x + box.w - pb.x - pb.w) * k, (box.y + box.h - pb.y - pb.h) * k, (pb.x - box.x) * k];
  }
  ET.commsBox = commsBox;

  ET.comms = {
    deps: function (p) { return JSON.stringify(p.speakers) + JSON.stringify(p.statuses); },
    create: function (node) {
      node.title = h('span.ch-title'); node.chan = h('span.ch-chan'); node.act = h('span.ch-live', '● LIVE');
      node.sigEl = h('span.ch-sig', [h('i'), h('i'), h('i'), h('i')]);
      node.badgeDot = h('i'); node.badgeTxt = h('b');
      node.badge = h('span.tbe-badge', [node.badgeDot, node.badgeTxt]);
      node.head = h('div.tbe-comms-head', [h('span.ch-bar'), node.title, node.chan, h('span.ch-space'), node.act, node.sigEl]);
      node.pprev = h('img.prev', { alt: '', draggable: 'false' });
      node.pimg = h('img', { alt: '', draggable: 'false' }); node.flash = h('div.tbe-comms-flash');
      node.noise = h('div.tbe-comms-noise'); node.pbar = h('div.tbe-comms-pbar');
      node.portrait = h('div.tbe-comms-portrait', [node.pprev, node.pimg, h('div.tbe-comms-pscan'), node.noise, node.flash, node.pbar].concat(brackets()));
      node.kicker = h('div.tbe-comms-kicker');
      node.name = h('span.tbe-comms-name'); node.sub = h('span.tbe-comms-sub');
      node.nameRow = h('div.tbe-comms-namerow', [node.name, node.sub]);
      node.role = h('div.tbe-comms-role'); node.meta = h('div.tbe-comms-meta');
      node.canvas = h('canvas.tbe-comms-wave');
      node.info = h('div.tbe-comms-info', [node.kicker, node.nameRow, node.role, node.meta]);
      node.roster = h('div.tbe-comms-roster');
      node.stripCode = h('b'); node.stripDots = h('span.dots', [h('i'), h('i')]);
      node.strip = h('div.tbe-comms-strip', [node.stripCode, node.stripDots]);
      node.footTxt = h('span'); node.footChan = h('span.ch');
      node.foot = h('div.tbe-comms-foot', [node.footTxt, node.footChan]);
      node.card = h('div.tbe-comms-card');
      node.bg = h('div.tbe-comms-bg');
      node.dom = h('div.tbe-comms', [node.bg, node.card, node.head, node.strip, node.portrait, node.info, node.canvas, node.roster, node.foot].concat(brackets()));
      node.psrc = {};
    },
    update: function (node, el, R) {
      var p = R.project;
      node.title.textContent = S.resolveText(p, el.title || 'COMMS');
      node.chan.textContent = S.resolveText(p, el.channel || '');
      node.kicker.textContent = S.resolveText(p, el.kicker || '');
      node.list = (el.speakers && el.speakers.length ? el.speakers.map(function (id) { return p.speakers.filter(function (s) { return s.id === id; })[0]; }).filter(Boolean) : p.speakers);
      node.noise.style.backgroundImage = 'url("' + noiseURL() + '")';
      node.layoutSig = null; node.curSpeaker = undefined; node.seed = seedOf(el.id); node.waveCfg = null;
      node.last = {};
    },
    frame: function (node, el, ctx) {
      var p = ctx.project, st = ctx.speakers ? ctx.speakers[el.id] : null;
      var spk = st && st.speaker ? p.speakers.filter(function (s) { return s.id === st.speaker; })[0] : null;
      var eff = ET.commsLook(el, spk), tr = el.transition || {};
      var sig = [eff.layout, eff.w, eff.h, eff.showActivity, ctx.R.pixelScale || 1].join('|');
      if (node.layoutSig !== sig) { layoutComms(node, el, eff); node.layoutSig = sig; node.curSpeaker = undefined; }
      // the panel keeps its anchor corner when a speaker uses another size
      var anc = el.sizeAnchor || 'tl', box = el;
      if (eff.w !== el.w || eff.h !== el.h) box = Object.assign({}, el, commsBox(el, eff, anc));
      var v = look(ctx, node.seed);
      if (ctx.type === 'slide' && ctx.phase !== 'on') { v.dx = -(1 - U.ease('outCubic', ctx.level)) * 120; v.dy = 0; }
      /* size morph (1.0): when a speaker change also changes the panel size, the frame grows or shrinks
         from the previous size during the change instead of jumping. The content is already laid out at
         the new size; the moving frame reveals it (growing) or closes onto it (shrinking). */
      var mk = commsMorph(p, el, st, eff, box, anc);
      if (mk && !v.clip) v.clip = 'inset(' + r3(mk[0] - 4) + 'px ' + r3(mk[1] - 4) + 'px ' + r3(mk[2] - 4) + 'px ' + r3(mk[3] - 4) + 'px)';
      var mt = mk ? mk : [0, 0, 0, 0];
      setS(node, 'bgT', node.bg, 'top', mk ? r3(mt[0]) + 'px' : ''); setS(node, 'bgR', node.bg, 'right', mk ? r3(mt[1]) + 'px' : '');
      setS(node, 'bgB', node.bg, 'bottom', mk ? r3(mt[2]) + 'px' : ''); setS(node, 'bgL', node.bg, 'left', mk ? r3(mt[3]) + 'px' : '');
      if (!node.brs) node.brs = Array.prototype.filter.call(node.dom.children, function (c) { return c.classList.contains('tbe-br'); });
      node.brs.forEach(function (b, i) {         // order: tl, tr, bl, br
        var bx = i % 2 ? -mt[1] : mt[3], by = i < 2 ? mt[0] : -mt[2];
        setS(node, 'brm' + i, b, 'transform', mk ? 'translate(' + r3(bx) + 'px,' + r3(by) + 'px)' : '');
      });
      // remember the box really drawn (the editor's handles and focus outlines use it)
      node.effBox = box !== el ? { x: box.x, y: box.y, w: box.w, h: box.h } : null;
      node.effSpk = spk ? spk.id : null;
      node.ownSize = !!(spk && spk.look && ((spk.look.w != null && spk.look.w !== '') || (spk.look.h != null && spk.look.h !== '')));
      boxTransform(node, box, ctx, v);
      var L = eff.layout, key = (spk ? spk.id : '-') + '|' + sig;
      if (node.curSpeaker !== key) {
        node.curSpeaker = key;
        var d = node.dom;
        d.style.setProperty('--spk', spk ? spk.color : '#6c6a65');
        d.style.setProperty('--accent', eff.accent);
        d.style.color = eff.textColor;
        node.bg.style.background = U.rgba(eff.bgColor, eff.bgOpacity == null ? 0.74 : eff.bgOpacity);
        node.bg.style.borderColor = U.rgba(eff.borderColor, 0.22);
        d.style.setProperty('--br-col', eff.borderColor);
        node.name.style.fontFamily = S.FONT_STACK[eff.nameFont] || eff.nameFont;
        d.style.setProperty('--name-size', Math.round(node.baseNameSize * eff.nameScale) + 'px');
        if (spk) {
          var note = spk.status ? '  ·  ' + spk.status : '';
          node.full = L === 'tactical'
            ? { name: spk.callsign || spk.name, sub: spk.callsign && spk.callsign !== spk.name ? spk.name : '', role: spk.role, meta: 'ID ' + spk.idCode + '    ' + spk.role + note }
            : { name: spk.name, sub: '', role: spk.role, meta: 'ID ' + spk.idCode + '  ·  ' + spk.callsign + note + '  ·  ' + spk.channel };
          var ph = node.psrc[spk.id] || TBE.placeholderPortrait(spk.name, spk.color);
          node.pimg.src = ph;
          if (spk.portraitMediaId) {
            var want = spk.id;
            TBE.MediaCache.url(spk.portraitMediaId).then(function (url) { if (url) { node.psrc[want] = url; if (node.curSpeaker && node.curSpeaker.indexOf(want + '|') === 0) node.pimg.src = url; } });
          } else node.psrc[spk.id] = ph;
          var prev = st.prev ? p.speakers.filter(function (s) { return s.id === st.prev; })[0] : null;
          node.pprev.src = prev ? (node.psrc[prev.id] || TBE.placeholderPortrait(prev.name, prev.color)) : TBE.placeholderPortrait('', '#6c6a65');
          node.footChan.textContent = 'CHANNEL ' + (spk.channel || '');
          node.stripCode.textContent = (spk.channel || el.channel || '').split(/\s/)[0];
        } else {
          node.full = { name: L === 'tactical' ? 'NO SIGNAL' : 'NO ACTIVE SPEAKER', sub: '', role: 'STANDBY', meta: 'AWAITING TRANSMISSION' };
          node.pimg.src = TBE.placeholderPortrait('', '#6c6a65');
          node.footChan.textContent = el.channel ? 'CHANNEL ' + S.resolveText(p, el.channel).split(/\s/)[0] : '';
          node.stripCode.textContent = (el.channel || '').split(/\s/)[0];
        }
        node.footTxt.textContent = S.resolveText(p, el.footer || '');
        Object.keys(node.chips || {}).forEach(function (id) { node.chips[id].classList.toggle('on', !!spk && id === spk.id); });
        d.classList.toggle('idle', !spk);
        node.last.nm = node.last.sub = node.last.role = node.last.meta = null;
      }
      /* ---- speaker-change transition (panel default, or the speaker's own) ---- */
      var since = st ? st.since : Infinity, dur = eff.transitionDur, inTr = !!spk && since < dur, tp = inTr ? U.clamp01(since / dur) : 1, te = U.ease('outCubic', tp);
      var type = inTr ? eff.transition : 'none', content = r3(v.content);
      var nm = node.full.name;
      if (inTr && tr.decode !== false) nm = scramble(nm, tp, ctx.frame, node.seed);
      if (node.last.nm !== nm) { node.name.textContent = nm; node.last.nm = nm; }
      if (node.last.sub !== node.full.sub) { node.sub.textContent = node.full.sub; node.last.sub = node.full.sub; }
      if (node.last.role !== node.full.role) { node.role.textContent = node.full.role; node.last.role = node.full.role; }
      if (node.last.meta !== node.full.meta) { node.meta.textContent = node.full.meta; node.last.meta = node.full.meta; }
      var infoOp = 1, infoTf = '', portTf = '', pimgOp = 1, pimgClip = '', prevOp = 0, noiseOp = '', barTop = -1;
      if (type === 'crossfade') { pimgOp = te; prevOp = 1; infoOp = 0.25 + 0.75 * te; }
      else if (type === 'slide') { infoTf = 'translateX(' + r3(-(1 - te) * 46) + 'px)'; portTf = 'translateX(' + r3(-(1 - te) * 30) + 'px)'; infoOp = te; pimgOp = te; }
      else if (type === 'glitch') {
        var gk = U.hash(ctx.frame, node.seed + 3), amt = (1 - tp);
        infoTf = 'translateX(' + r3((U.hash(ctx.frame, node.seed + 4) - 0.5) * 40 * amt) + 'px)';
        portTf = 'translateX(' + r3((gk - 0.5) * 28 * amt) + 'px)';
        if (gk < 0.6 * amt) { var a0 = Math.floor(U.hash(ctx.frame, node.seed + 5) * 70); pimgClip = 'inset(' + a0 + '% 0 ' + Math.max(0, 80 - a0) + '% 0)'; prevOp = 1; }
        infoOp = U.hash(ctx.frame, node.seed + 6) < 0.25 * amt ? 0.3 : 1;
      } else if (type === 'interference') {
        noiseOp = String(r3(0.85 * (1 - tp)));
        infoOp = U.hash(ctx.frame, node.seed + 7) < 0.35 * (1 - tp) ? 0.25 : 0.5 + 0.5 * tp;
        infoTf = 'translateX(' + r3((U.hash(ctx.frame, node.seed + 8) - 0.5) * 10 * (1 - tp)) + 'px)';
      } else if (type === 'scan') { pimgClip = 'inset(0 0 ' + r3((1 - te) * 100) + '% 0)'; prevOp = 1; barTop = te; }
      ['canvas', 'roster', 'foot', 'strip'].forEach(function (k) { setS(node, 'c' + k, node[k], 'opacity', String(content)); });
      setS(node, 'cportrait', node.portrait, 'opacity', String(content));
      setS(node, 'cinfo', node.info, 'opacity', String(r3(content * infoOp)));
      setS(node, 'infoTf', node.info, 'transform', infoTf);
      setS(node, 'portTf', node.portrait, 'transform', portTf);
      setS(node, 'pclip', node.pimg, 'clipPath', pimgClip);
      setS(node, 'pprevop', node.pprev, 'opacity', String(prevOp));
      var flashOn = inTr && tr.flash !== false && type !== 'crossfade' && type !== 'scan';
      setS(node, 'fl', node.flash, 'opacity', String(r3(flashOn ? Math.max(0, 1 - since / (dur * 0.78)) : 0)));
      var ramp = tr.flash !== false && type === 'none' && inTr ? 0.35 + 0.65 * Math.min(1, since / (dur * 0.67)) : 1;
      setS(node, 'pimgop', node.pimg, 'opacity', String(r3(Math.min(pimgOp, ramp))));
      setS(node, 'pbar', node.pbar, 'display', barTop >= 0 && barTop < 1 ? '' : 'none');
      if (barTop >= 0) setS(node, 'pbarTop', node.pbar, 'top', r3(barTop * 100) + '%');
      /* ---- status badge: event status (may carry its own text / colour), else the speaker's default ---- */
      var stt = spk && ctx.statuses ? ctx.statuses[spk.id] : null, sid = stt ? stt.status : null;
      var lvl = spk ? TBE.clips.level(p, ctx.audioT, el.wave, spk.id) : 0;
      if (!spk) sid = 'standby';
      else if (!sid || sid === 'auto') {                 // automatic: TRANSMITTING while there was speech in the last 0.4 s
        var recent = TBE.clips.levels(p, ctx.audioT, el.wave, spk.id, 12, 1 / 30), act = 0;
        for (var q = 0; q < recent.length; q++) act = Math.max(act, recent[q]);
        sid = act > 0.05 ? 'transmitting' : 'connected';
      }
      var def = statusDef(p, sid);
      if (def && stt && (stt.label || stt.color)) def = Object.assign({}, def, stt.label ? { label: stt.label } : {}, stt.color ? { color: stt.color } : {});
      if (def && eff.indicator) def = Object.assign({}, def, { indicator: eff.indicator });
      var lost = !!(def && def.effect === 'static'), skey = sid + '|' + (def ? def.label + def.color + def.indicator : '');
      if (node.last.sid !== skey) {
        node.last.sid = skey;
        node.badgeTxt.textContent = def ? def.label : '';
        node.badge.style.setProperty('--st', def ? def.color : '#a59d8e');
        node.badge.className = 'tbe-badge ind-' + (def ? def.indicator : 'none');
        node.dom.classList.toggle('lost', lost);
      }
      setS(node, 'noiseop', node.noise, 'opacity', noiseOp);
      // status update animation: the badge flashes when the status changes
      var sAge = stt && stt.fromEvent ? stt.since : Infinity, sDur = tr.statusDur || 0.6;
      var sOn = tr.statusAnim !== false && sAge < sDur, sp2 = sOn ? 1 - sAge / sDur : 0;
      setS(node, 'bflash', node.badge, 'background', sOn && def ? U.rgba(def.color, r3(0.45 * sp2)) : '');
      setS(node, 'bscale', node.badge, 'transform', sOn ? 'scale(' + r3(1 + 0.12 * sp2) + ')' : '');
      var ind = def ? def.indicator : 'none', dotOp = 1;
      if (ind === 'blink') dotOp = (ctx.frame % 30) < 18 ? 1 : 0.15;
      else if (ind === 'pulse') dotOp = 0.3 + 0.7 * lvl;
      setS(node, 'bdot', node.badgeDot, 'opacity', String(r3(dotOp)));
      if (ind === 'bars') setS(node, 'bbar', node.badgeDot, 'width', Math.round(6 + 22 * lvl) + 'px');
      if (lost) setS(node, 'noisepos', node.noise, 'backgroundPosition', Math.floor(U.hash(ctx.frame, 7) * 128) + 'px ' + Math.floor(U.hash(ctx.frame, 9) * 128) + 'px');
      else if (noiseOp) setS(node, 'noisepos', node.noise, 'backgroundPosition', Math.floor(U.hash(ctx.frame, 11) * 128) + 'px ' + Math.floor(U.hash(ctx.frame, 13) * 128) + 'px');
      // activity indicator = the speaker's audio really is active right now
      var active = !lost && lvl > 0.04;
      if (node.last.act !== active) { node.last.act = active; node.act.classList.toggle('on', active); node.stripDots.classList.toggle('on', active); }
      if (el.showWave) {
        var W0 = el.wave || {};
        if (!node.waveCfg || node.waveCfg.src !== W0 || node.waveCfg.style !== eff.waveStyle) node.waveCfg = { src: W0, style: eff.waveStyle, cfg: eff.waveStyle === W0.style ? W0 : Object.assign({}, W0, { style: eff.waveStyle }) };
        ET.comms.drawWave(node, Object.assign({}, el, { wave: node.waveCfg.cfg }), ctx, spk, lost ? 0 : lvl, lost);
      }
    },
    /* the waveform, drawn from the analysed audio of the clips that play at this moment */
    drawWave: function (node, el, ctx, spk, lvl, lost) {
      var W = el.wave, p = ctx.project, who = spk ? spk.id : null, at = ctx.audioT, style = W.style || 'line';
      var key = [r3(at), lvl.toFixed(3), who || '', style, node.cw, node.ch, lost ? 1 : 0].join('|');
      if (node.last.wkey === key) return;
      node.last.wkey = key;
      // make sure every clip's analysis is loaded (stage window loads lazily)
      if (!node.anReq) { node.anReq = true; TBE.clips.mediaIds(p).forEach(function (id) { if (!TBE.audio.peekAnalysis(id)) TBE.audio.getAnalysis(id).then(function () { node.last.wkey = null; }); }); setTimeout(function () { node.anReq = false; }, 2000); }
      var c = node.canvas, g = c.getContext('2d'), cw = node.cw, ch = node.ch, mid = ch / 2, ps = node.ps || 1;
      g.setTransform(ps, 0, 0, ps, 0, 0);   // logical px -> output px (1.1)
      g.clearRect(0, 0, cw, ch);
      var col = W.colorMode === 'custom' ? W.color : ((spk && spk.waveColor) || W.color || '#e7e0cd'), col2 = W.color2 || '#ffffff';
      var on = !!spk && !lost;
      g.shadowColor = col; g.shadowBlur = (W.glow || 0) * 10 * ps;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = W.thickness || 2;
      var amp = mid * (W.height || 0.8);
      if (style === 'level') {
        var hist = on ? TBE.clips.levels(p, at, W, who, 6, 0.07) : new Float32Array(6);
        var nPk = Math.max(1, Math.round((W.peakHold || 0.6) * 30)), pk = on ? TBE.clips.levels(p, at, W, who, nPk, 1 / 30) : new Float32Array(1), peak = 0;
        for (var q = 0; q < pk.length; q++) peak = Math.max(peak, pk[q]);
        var bh = Math.max(4, ch * (W.height || 0.8)), by = (ch - bh) / 2, stub = Math.max(6, cw * 0.03);
        g.shadowBlur = 0; g.globalAlpha = 0.12; g.fillRect(0, by, cw, bh); g.globalAlpha = 1;
        var bw = Math.max(stub, U.clamp01(lvl) * cw), segs = 5;
        g.shadowBlur = (W.glow || 0) * 12 * ps;
        for (var sgi = 0; sgi < segs; sgi++) {
          var x0 = bw * sgi / segs, x1 = bw * (sgi + 1) / segs;
          g.globalAlpha = 0.5 + 0.5 * U.clamp01(0.35 + hist[Math.min(5, sgi)]);
          g.fillRect(x0, by, Math.max(1, x1 - x0 - 1), bh);
        }
        g.shadowBlur = 0; g.globalAlpha = 0.22; g.fillStyle = '#000';
        for (var vx = 2; vx < bw; vx += 3) g.fillRect(vx, by, 1, bh);       // fine screen texture
        g.globalAlpha = 1; g.fillStyle = col2;
        var px = Math.max(stub + 4, U.clamp01(peak) * cw);
        g.fillRect(Math.min(cw - 3, px), by - 2, 3, bh + 4);
      } else if (style === 'scope') {
        var cols = Math.max(40, Math.floor(cw / 3)), data = on ? TBE.clips.scope(p, at, 1.2, cols, who) : new Float32Array(cols * 2);
        var k2 = (W.sensitivity || 1) * 1.15, gate = W.gate || 0;
        g.globalAlpha = 0.18; g.fillRect(0, mid, cw, 1); g.globalAlpha = 1;
        g.beginPath();
        for (var i = 0; i < cols; i++) { var hi = Math.max(0, data[i * 2 + 1] - gate * 0.5); g.lineTo(i / (cols - 1) * cw, mid - U.clamp01(hi * k2) * amp); }
        for (i = cols - 1; i >= 0; i--) { var lo = Math.min(0, data[i * 2] + gate * 0.5); g.lineTo(i / (cols - 1) * cw, mid - Math.max(-1, lo * k2) * amp); }
        g.closePath(); g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1;
      } else if (style === 'bars' || style === 'spectrum') {
        var nb = style === 'spectrum' ? Math.max(8, Math.min(64, W.bars || 28)) : Math.max(12, Math.min(96, W.bars || Math.floor(cw / 7)));
        var bwid = cw / nb, vals;
        if (style === 'spectrum') {
          // shape = the real spectrum at this moment (normalised), height = the calibrated level, so silence stays flat
          var bands = on ? TBE.clips.bandsAt(p, at, who, W) : new Float32Array(16), bmax = 0.0001;
          for (var q2 = 0; q2 < 16; q2++) bmax = Math.max(bmax, bands[q2]);
          vals = []; for (var j = 0; j < nb; j++) { var bi = Math.min(15, Math.floor(Math.abs(j - (nb - 1) / 2) / (nb / 2) * 16)); vals.push(Math.pow(bands[bi] / bmax, 1.6) * lvl); }
        } else {
          var lv = on ? TBE.clips.levels(p, at, W, who, nb, 1 / 30) : new Float32Array(nb);
          vals = []; for (var j2 = 0; j2 < nb; j2++) vals.push(lv[nb - 1 - j2]);
        }
        var th = Math.max(1, Math.min(bwid - 1, (W.thickness || 2) * 2.4));
        for (var b = 0; b < nb; b++) {
          var hh2 = Math.max(1, U.clamp01(vals[b]) * amp);
          g.globalAlpha = style === 'spectrum' ? 1 : 0.35 + 0.65 * (b / nb);
          g.fillRect(b * bwid + (bwid - th) / 2, mid - hh2, th, hh2 * 2);
        }
        g.globalAlpha = 1;
      } else {   // stylised line: shape from the real frequency bands, size from the real level
        g.strokeStyle = 'rgba(231,224,205,0.14)'; g.lineWidth = 1; g.shadowBlur = 0;
        g.beginPath(); g.moveTo(0, mid + 0.5); g.lineTo(cw, mid + 0.5); g.stroke();
        g.shadowBlur = (W.glow || 0) * 10 * ps; g.strokeStyle = col; g.lineWidth = W.thickness || 2;
        var bandsL = on && lvl > 0.001 ? TBE.clips.bandsAt(p, at, who, W) : null, N = Math.max(40, Math.floor(cw / 4));
        g.beginPath();
        for (var k = 0; k <= N; k++) {
          var x = k / N, y = 0, norm = 0;
          if (bandsL) {
            for (var bb = 0; bb < 16; bb += 2) {
              var a = 0.25 + bandsL[bb], f = 1.6 + bb * 0.85;
              y += a * Math.sin(2 * Math.PI * (x * f) - at * (5 + bb * 2.1) + bb * 1.3);
              norm += a;
            }
            y = norm > 0 ? y / norm : 0;
          }
          var env = Math.sin(Math.PI * x);
          var py = mid - y * amp * lvl * env * 1.6;
          if (k === 0) g.moveTo(0, py); else g.lineTo(x * cw, py);
        }
        g.stroke();
      }
      g.shadowBlur = 0; g.globalAlpha = 1;
    }
  };
})(window);
