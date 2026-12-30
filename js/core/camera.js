/* =============================================================================
   CAMERA MATH
   The briefing "world" is a 2D plane in pixels (the default view shows world
   x 0..1920, y 0..1080). A camera pose looks at the world point (x, y) at the
   centre of the screen:

     zoom   magnification            rx  tilt  (+ = top of the board leans away)
     persp  lens distance in px      ry  yaw   (+ = right side leans away)
            (small = strong 3D)      rz  roll

   matrix = translate(screen centre) * perspective * rotX * rotY * rotZ
            * scale(zoom) * translate(-x, -y, -tz)     (tz = depth of the target point)

   The same DOMMatrix is written into CSS (matrix3d) and used by the editor to
   turn mouse positions back into world coordinates, so both always agree.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util;
  var C = TBE.camera = {};

  C.DEFAULT = { x: 960, y: 540, tz: 0, zoom: 1, rx: 0, ry: 0, rz: 0, persp: 1800 };
  C.KEYS = ['x', 'y', 'tz', 'zoom', 'rx', 'ry', 'rz', 'persp'];
  C.LIMITS = { zoom: [0.1, 12], rx: [-85, 85], ry: [-85, 85], rz: [-180, 180], persp: [300, 20000] };

  C.normalize = function (pose) {
    var out = {};
    pose = pose || {};
    C.KEYS.forEach(function (k) {
      var v = U.num(pose[k], C.DEFAULT[k]);
      if (C.LIMITS[k]) v = U.clamp(v, C.LIMITS[k][0], C.LIMITS[k][1]);
      out[k] = v;
    });
    return out;
  };
  C.lerp = function (a, b, p) {
    var o = {};
    C.KEYS.forEach(function (k) {
      if (k === 'zoom') o[k] = Math.exp(U.lerp(Math.log(a.zoom), Math.log(b.zoom), p)); // even zoom speed
      else o[k] = U.lerp(a[k], b[k], p);
    });
    return o;
  };
  C.equal = function (a, b) { return C.KEYS.every(function (k) { return Math.abs(a[k] - b[k]) < 1e-6; }); };

  C.perspective = function (d) { return new DOMMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / d, 0, 0, 0, 1]); };

  /* world -> screen matrix */
  C.matrix = function (pose, W, H) {
    pose = pose || C.DEFAULT;
    W = W || TBE.W; H = H || TBE.H;
    var m = new DOMMatrix().translateSelf(W / 2, H / 2, 0);
    m.multiplySelf(C.perspective(pose.persp));
    m.rotateSelf(pose.rx, 0, 0);
    m.rotateSelf(0, pose.ry, 0);
    m.rotateSelf(0, 0, pose.rz);
    m.scaleSelf(pose.zoom, pose.zoom, pose.zoom);
    m.translateSelf(-pose.x, -pose.y, -(pose.tz || 0));
    return m;
  };

  /* a boxed element's own matrix (local box px -> parent px): top-left at (x, y), rotation/scale about its centre */
  C.boxMatrix = function (x, y, z, w, h, rot, sx, sy, extra) {
    var m = new DOMMatrix().translateSelf(x + w / 2, y + h / 2, z || 0);
    if (extra) m.multiplySelf(extra);
    if (rot) m.rotateSelf(0, 0, rot);
    if (sx !== 1 || sy !== 1) m.scaleSelf(sx, sy == null ? sx : sy, 1);
    m.translateSelf(-w / 2, -h / 2, 0);
    return m;
  };

  C.project = function (m, x, y, z) {
    var p = m.transformPoint(new DOMPoint(x, y, z || 0, 1));
    return { x: p.x / p.w, y: p.y / p.w, w: p.w };
  };

  /* screen point -> local point on the plane z = 0 of matrix m (exact inverse of the projection) */
  C.unproject = function (m, sx, sy) {
    var a1 = m.m14 * sx - m.m11, b1 = m.m24 * sx - m.m21, c1 = m.m41 - sx * m.m44;
    var a2 = m.m14 * sy - m.m12, b2 = m.m24 * sy - m.m22, c2 = m.m42 - sy * m.m44;
    var det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-12) return null;
    return { x: (c1 * b2 - c2 * b1) / det, y: (a1 * c2 - a2 * c1) / det };
  };

  /* pose that frames a world rectangle (keeps the angles of `base`); rect.z = depth of the element */
  C.frame = function (rect, base, pad) {
    base = C.normalize(base);
    pad = pad || 1.4;
    var w = Math.max(20, rect.w * pad), h = Math.max(20, rect.h * pad);
    var zoom = U.clamp(Math.min(TBE.W / w, TBE.H / h), 0.15, 8);
    return Object.assign({}, base, { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, tz: rect.z || 0, zoom: zoom });
  };
})(window);
