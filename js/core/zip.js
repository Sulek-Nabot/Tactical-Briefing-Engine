/* =============================================================================
   MINIMAL ZIP  -  writes "stored" (uncompressed) ZIP files and reads stored or
   deflated ones (deflate via the browser's built-in DecompressionStream).
   Used for portable project packages: project.json + every media file.
   Limit: no ZIP64, so a single package must stay under 4 GB.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE;
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  var enc = new TextEncoder();

  function toBytes(data) {
    if (data instanceof Uint8Array) return Promise.resolve(data);
    if (typeof data === 'string') return Promise.resolve(enc.encode(data));
    if (data instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(data));
    if (data && data.arrayBuffer) return data.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return Promise.reject(new Error('Unsupported zip entry'));
  }
  function dosTime(d) {
    return {
      time: (d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2)),
      date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    };
  }

  /* CRC-32 of a Blob, read in 8 MB pieces (big videos are never loaded into memory at once) */
  function crcBlob(blob, onChunk) {
    var c = 0xFFFFFFFF, pos = 0, CH = 8 * 1024 * 1024;
    function step() {
      if (pos >= blob.size) return Promise.resolve((c ^ 0xFFFFFFFF) >>> 0);
      return blob.slice(pos, pos + CH).arrayBuffer().then(function (buf) {
        var u8 = new Uint8Array(buf);
        for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
        pos += u8.length;
        if (onChunk) onChunk(pos);
        return step();
      });
    }
    return step();
  }

  /* files: [{ name, data }]  ->  Promise<Blob>
     Blob / File data is referenced, not copied: the result Blob is assembled lazily by the browser. */
  function write(files, onProgress) {
    var parts = [], central = [], offset = 0, now = dosTime(new Date()), i = 0;
    function next() {
      if (i >= files.length) return Promise.resolve();
      var f = files[i++];
      var isBlob = f.data && typeof f.data.slice === 'function' && typeof f.data.size === 'number' && !(f.data instanceof Uint8Array);
      var prep = isBlob ? crcBlob(f.data).then(function (crc) { return { crc: crc, len: f.data.size, part: f.data }; })
        : toBytes(f.data).then(function (bytes) { return { crc: crc32(bytes), len: bytes.length, part: bytes }; });
      return prep.then(function (d) {
        var name = enc.encode(f.name);
        if (offset + d.len + 30 + name.length > 0xFFFFFFF0) throw new Error('This would be larger than 4 GB, which a ZIP file cannot hold. Export fewer or smaller videos (or keep the large video files separately).');
        var h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
        h.setUint16(10, now.time, true); h.setUint16(12, now.date, true); h.setUint32(14, d.crc, true);
        h.setUint32(18, d.len, true); h.setUint32(22, d.len, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
        parts.push(h.buffer, name, d.part);
        var c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
        c.setUint16(12, now.time, true); c.setUint16(14, now.date, true); c.setUint32(16, d.crc, true);
        c.setUint32(20, d.len, true); c.setUint32(24, d.len, true); c.setUint16(28, name.length, true);
        c.setUint32(42, offset, true);
        central.push(c.buffer, name);
        offset += 30 + name.length + d.len;
        if (onProgress) onProgress(i / files.length);
        return next();
      });
    }
    return next().then(function () {
      var cdSize = central.reduce(function (s, b) { return s + (b.byteLength || b.length); }, 0);
      if (files.length > 0xFFFF) throw new Error('Too many files for one ZIP (' + files.length + ').');
      var e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
      e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
    });
  }

  /* Blob -> Promise<[{ name, blob }]>
     Only the directory is read into memory; every entry is a slice of the original file. */
  var DAMAGED = 'This ZIP file is damaged or incomplete (it may have been cut off while downloading or copying). Try the original file again.';
  function read(blob) {
    var size = blob.size, tailLen = Math.min(size, 66000);
    if (size < 22) return Promise.reject(new Error('Not a ZIP file (the file is empty or too small).'));
    return blob.slice(size - tailLen).arrayBuffer().then(function (tail) {
      var dv = new DataView(tail), eocd = -1;
      for (var p = tail.byteLength - 22; p >= 0; p--) if (dv.getUint32(p, true) === 0x06054b50) { eocd = p; break; }
      if (eocd < 0) throw new Error('Not a ZIP file (or a damaged one).');
      var count = dv.getUint16(eocd + 10, true), cdSize = dv.getUint32(eocd + 12, true), cdOff = dv.getUint32(eocd + 16, true);
      if (count === 0xFFFF || cdOff === 0xFFFFFFFF) throw new Error('This ZIP uses the 64-bit format (over 4 GB), which the engine cannot read.');
      if (cdOff + cdSize > size) throw new Error(DAMAGED);
      return blob.slice(cdOff, cdOff + cdSize).arrayBuffer().then(function (cd) {
        var cv = new DataView(cd), u8 = new Uint8Array(cd), q = 0, list = [], dec = new TextDecoder();
        for (var n = 0; n < count; n++) {
          if (q + 46 > cd.byteLength || cv.getUint32(q, true) !== 0x02014b50) throw new Error(DAMAGED);
          var method = cv.getUint16(q + 10, true), csize = cv.getUint32(q + 20, true);
          var nlen = cv.getUint16(q + 28, true), xlen = cv.getUint16(q + 30, true), clen = cv.getUint16(q + 32, true), loff = cv.getUint32(q + 42, true);
          var name = dec.decode(u8.subarray(q + 46, q + 46 + nlen));
          q += 46 + nlen + xlen + clen;
          if (!name.endsWith('/')) list.push({ name: name, method: method, csize: csize, loff: loff });
        }
        return Promise.all(list.map(function (e) {
          if (e.loff + 30 > size) throw new Error(DAMAGED);
          return blob.slice(e.loff, e.loff + 30).arrayBuffer().then(function (hb) {
            var hv = new DataView(hb);
            if (hv.getUint32(0, true) !== 0x04034b50) throw new Error(DAMAGED);
            var start = e.loff + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
            if (start + e.csize > size) throw new Error(DAMAGED);
            var data = blob.slice(start, start + e.csize);
            if (e.method === 0) return { name: e.name, blob: data };
            if (e.method === 8) {
              if (!root.DecompressionStream) throw new Error('This browser cannot unpack compressed ZIPs. Use Chrome or Edge.');
              return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
                .then(function (b) { return { name: e.name, blob: b }; }, function () { throw new Error(DAMAGED + ' (' + e.name + ')'); });
            }
            throw new Error('Unsupported compression in ' + e.name + ' - re-create the ZIP with normal ("deflate") compression.');
          });
        }));
      });
    });
  }

  TBE.zip = { write: write, read: read, crc32: crc32, crcBlob: crcBlob };
})(window);
