/* =============================================================================
   FILES IN / OUT
   - import pictures, videos and audio (stored in the browser database by id)
   - analyse narration once (loudness + bands) for the comms waveform
   - replace a media file but keep its id (every element using it updates)
   - save settings only (.tbe.json)  vs  export a portable package (.tbe.zip)
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema;
  var IO = TBE.io = {};

  IO.kindOf = function (file) {
    var t = (file.type || '').toLowerCase(), n = (file.name || '').toLowerCase();
    if (t.indexOf('image/') === 0 || /\.(png|jpe?g|webp|gif|bmp|avif)$/.test(n)) return 'image';
    if (t.indexOf('video/') === 0 || /\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(n)) return 'video';
    if (t.indexOf('audio/') === 0 || /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|weba)$/.test(n)) return 'audio';
    return null;
  };
  IO.probe = function (blob, kind) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob), done = function (info) { URL.revokeObjectURL(url); resolve(info); };
      if (kind === 'image') { var img = new Image(); img.onload = function () { done({ w: img.naturalWidth, h: img.naturalHeight }); }; img.onerror = function () { done({ error: 'This picture could not be opened.' }); }; img.src = url; }
      else if (kind === 'video') {
        var v = document.createElement('video'); v.preload = 'metadata'; v.muted = true;
        v.onloadedmetadata = function () { done({ w: v.videoWidth, h: v.videoHeight, duration: v.duration }); };
        v.onerror = function () { done({ error: 'The browser cannot play this video (try H.264 MP4 or WebM).' }); };
        v.src = url;
      } else done({});
    });
  };

  /* import files into the media library; returns [{ id, kind, name }] */
  IO.importFiles = function (app, files) {
    var list = Array.prototype.slice.call(files || []), out = [];
    var next = function () {
      if (!list.length) return Promise.resolve(out);
      var f = list.shift(), kind = IO.kindOf(f);
      if (!kind) { TBE.log('warn', 'Skipped "' + f.name + '" - not an image, video or audio file.'); return next(); }
      TBE.log('info', 'Importing ' + f.name + ' (' + U.bytes(f.size) + ')...');
      return IO.probe(f, kind).then(function (info) {
        if (info.error) { TBE.log('error', f.name + ': ' + info.error); return next(); }
        var id = U.uid('med');
        var rec = { id: id, blob: f, name: f.name, mime: f.type, kind: kind, size: f.size, w: info.w || 0, h: info.h || 0, duration: info.duration || 0, created: new Date().toISOString() };
        return TBE.Storage.saveMedia(rec).then(function () {
          app.store.commit('Import ' + f.name, function (p) { p.media[id] = { id: id, name: f.name, kind: kind, mime: f.type, w: rec.w, h: rec.h, duration: rec.duration, size: f.size }; });
          out.push({ id: id, kind: kind, name: f.name });
          if (kind === 'audio') return IO.analyzeAudio(app, id).catch(function () { /* logged */ });
        }, function (e) { TBE.log('error', 'Could not store ' + f.name + ' (disk full?): ' + e.message); });
      }).then(next);
    };
    return next().then(function (r) { TBE.Storage.persist(); return r; });
  };

  /* decode + analyse one audio media item (progress shown in the status bar) */
  IO.analyzeAudio = function (app, mediaId) {
    var name = (app.store.project.media[mediaId] || {}).name || 'audio';
    TBE.log('info', 'Decoding ' + name + '...');
    return app.transport.engine.decode(mediaId).then(function (buf) {
      app.transport.decoded[mediaId] = buf.duration;
      return TBE.audio.analyze(buf, function (p) { app.setProgress && app.setProgress('Analysing ' + name, p); }).then(function (an) {
        app.setProgress && app.setProgress(null);
        return TBE.audio.putAnalysis(mediaId, an).then(function () {
          var m = app.store.project.media[mediaId];
          if (m && Math.abs((m.duration || 0) - buf.duration) > 0.01) app.store.commit('Audio length', function (p) { if (p.media[mediaId]) p.media[mediaId].duration = buf.duration; }, { source: 'system' });
          app.link.send('analysis-changed', mediaId);
          TBE.log('ok', name + ' ready (' + buf.duration.toFixed(1) + ' s analysed).');
          app.emit && app.emit('analysis', mediaId);
          return an;
        });
      });
    }, function (e) { var x = TBE.audio.explainDecode(name, e); TBE.log(x.level, x.msg, x.detail); app.setProgress && app.setProgress(null); throw e; });
  };
  /* make sure every file used by an audio clip has its analysis (after loading a project) */
  IO.ensureAnalysis = function (app) {
    var p = app.store.project, jobs = [];
    TBE.clips.mediaIds(p).forEach(function (id) {
      jobs.push(TBE.audio.getAnalysis(id).then(function (an) {
        if (!an) return IO.analyzeAudio(app, id).catch(function () { /* logged */ });
        app.transport.decoded[id] = an.duration;
        var m = app.store.project.media[id];         // phase 1 files may not have stored their length yet
        if (m && !(m.duration > 0)) app.store.commit('Audio length', function (pp) { if (pp.media[id]) pp.media[id].duration = an.duration; }, { source: 'system' });
      }));
    });
    return Promise.all(jobs);
  };

  /* swap the file behind a media id */
  IO.replaceMedia = function (app, mediaId, file) {
    var kind = IO.kindOf(file), old = app.store.project.media[mediaId];
    if (!old) return Promise.resolve();
    if (kind !== old.kind && !(old.kind !== 'audio' && kind !== 'audio')) { TBE.log('error', 'Replace a ' + old.kind + ' with another ' + old.kind + ' file.'); return Promise.resolve(); }
    return IO.probe(file, kind).then(function (info) {
      if (info.error) { TBE.log('error', info.error); return; }
      var rec = { id: mediaId, blob: file, name: file.name, mime: file.type, kind: kind, size: file.size, w: info.w || 0, h: info.h || 0, duration: info.duration || 0, created: new Date().toISOString() };
      return TBE.Storage.saveMedia(rec).then(function () {
        TBE.MediaCache.forget(mediaId);
        delete app.transport.engine.buffers[mediaId];
        app.store.commit('Replace ' + old.name, function (p) { p.media[mediaId] = { id: mediaId, name: file.name, kind: kind, mime: file.type, w: rec.w, h: rec.h, duration: rec.duration, size: file.size }; }, { structural: true });
        app.link.send('media-changed', mediaId);
        app.preview && app.preview.refreshMedia(mediaId);
        if (kind === 'audio') return IO.analyzeAudio(app, mediaId).then(function () { app.transport.audioSig = ''; app.transport.audioChanged(); });
      });
    });
  };

  /* a synthetic non-speech test track (one clip on its own track) */
  IO.addTestSignal = function (app) {
    var blob = TBE.audio.testSignal(30);
    var file = new File([blob], 'test-signal-not-speech.wav', { type: 'audio/wav' });
    return IO.importFiles(app, [file]).then(function (res) {
      if (!res.length) return;
      var ids = TBE.audioEdit.addImported(app, res, 'narration');
      app.store.commit('Name test signal', function (p) { ids.forEach(function (id) { var c = TBE.clips.byId(p, id); if (c) { c.name = 'Test signal (not speech)'; c.gain = 0.8; var t = TBE.clips.track(p, c); if (t) t.name = 'Test signal'; } }); });
      return ids;
    });
  };

  /* ---------- project files ---------- */
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }
  IO.saveJSON = function (project) {
    var blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    U.download(blob, U.slug(project.name) + '_' + stamp() + '.tbe.json');
    TBE.log('ok', 'Settings saved as JSON (media files are NOT inside - use "Export package" for a complete copy).');
  };
  IO.exportPackage = function (app) {
    var p = app.store.project, ids = Object.keys(p.media), files = [], missing = [];
    TBE.log('info', 'Collecting ' + ids.length + ' media files...');
    return Promise.all(ids.map(function (id) { return TBE.Storage.getMedia(id); })).then(function (recs) {
      var manifest = {};
      recs.forEach(function (rec, i) {
        if (!rec || !rec.blob) { missing.push(p.media[ids[i]].name); return; }
        var path = 'media/' + rec.id + '__' + String(rec.name || 'file').replace(/[\\\/:*?"<>|]+/g, '_');
        files.push({ name: path, data: rec.blob });
        manifest[rec.id] = { path: path, name: rec.name, mime: rec.mime, kind: rec.kind, w: rec.w, h: rec.h, duration: rec.duration };
      });
      files.unshift({ name: 'project.json', data: JSON.stringify(p, null, 2) });
      files.push({ name: 'media-manifest.json', data: JSON.stringify(manifest, null, 2) });
      files.push({ name: 'README.txt', data: 'Tactical Briefing Engine project package\r\n\r\nOpen the Director Control Panel (index.html) > Project tab > Import project, and choose this .zip.\r\nproject.json holds every setting; media/ holds the pictures, videos and audio it uses.\r\n' });
      var total = files.reduce(function (sum, f) { return sum + (f.data && f.data.size ? f.data.size : 0); }, 0);
      if (total > 3.9 * 1024 * 1024 * 1024) throw new Error('This project\'s media adds up to ' + U.bytes(total) + ' - more than one ZIP file can hold (4 GB). Use shorter / smaller video files, or keep the big videos separately and export "Save settings (.json)".');
      return TBE.zip.write(files, function (f) { app.setProgress && app.setProgress('Packing', f); });
    }).then(function (blob) {
      app.setProgress && app.setProgress(null);
      U.download(blob, U.slug(p.name) + '_' + stamp() + '.tbe.zip');
      if (missing.length) TBE.log('warn', 'Package exported, but these media files were missing: ' + missing.join(', '));
      else TBE.log('ok', 'Package exported (' + U.bytes(blob.size) + ') - project + all media.');
    }, function (e) { app.setProgress && app.setProgress(null); TBE.log('error', 'Export failed: ' + e.message); });
  };
  /* media of a project that is not stored in this browser: [{ id, name, kind }] */
  IO.validateMedia = function (p) {
    var ids = Object.keys(p.media || {});
    return Promise.all(ids.map(function (id) { return TBE.Storage.getMedia(id).catch(function () { return null; }); })).then(function (recs) {
      var out = [];
      recs.forEach(function (r, i) { if (!r || !r.blob) out.push({ id: ids[i], name: p.media[ids[i]].name || ids[i], kind: p.media[ids[i]].kind }); });
      return out;
    });
  };
  /* returns a project object ready to load (media already stored) */
  IO.importProject = function (app, file) {
    var name = (file.name || '').toLowerCase();
    var invalid = function (why) { return new Error('"' + file.name + '" is not a Tactical Briefing Engine project' + (why ? ' (' + why + ')' : '') + '. Choose a .tbe.zip package or a .tbe.json settings file exported from the Project tab.'); };
    var parse = function (txt) {
      var p;
      try { p = JSON.parse(txt); } catch (e) { throw invalid('the project data is damaged or not JSON'); }
      if (!p || typeof p !== 'object' || (p.format && p.format !== S.FORMAT) || !Array.isArray(p.elements)) throw invalid(p && p.format ? 'it was made by another tool' : 'no briefing data inside');
      return p;
    };
    var finish = function (p) {
      try { p = S.normalize(p); } catch (e) { throw invalid(e.message); }
      var rep = S.lastReport || { missing: [] };
      if (rep.from && rep.from < S.VERSION) TBE.log('info', 'Project from an older version (' + rep.from + ') - updated to version ' + S.VERSION + '. Nothing was removed; new settings got their defaults.');
      if (rep.missing.length) TBE.log('warn', 'The file pointed to media that is not in it: ' + rep.missing.map(function (m) { return m.name + ' (' + m.what + ')'; }).join(', ') + '. Those references were ' + (rep.missing.some(function (m) { return m.what === 'audio clip'; }) ? 'removed for audio clips, kept for pictures (they show MEDIA MISSING).' : 'kept (they show MEDIA MISSING).'));
      return IO.validateMedia(p).then(function (miss) {
        if (miss.length) TBE.log('warn', 'Missing in this browser: ' + miss.map(function (m) { return '"' + m.name + '"'; }).join(', ') + ' - re-import ' + (miss.length > 1 ? 'them' : 'it') + ' (Media tab > select > Replace, keeps the id) or import the complete .zip package.');
        return Promise.all([TBE.Storage.loadProject(p.id), TBE.Storage.listProjects()]);
      }).then(function (r) {
        var existing = r[0], names = r[1].map(function (x) { return x.name; });
        if (existing) { p.id = U.uid('prj'); p.name = p.name + ' (imported)'; }      // never overwrite: a copy with a new id
        var base = p.name, k = 2;
        while (names.indexOf(p.name) >= 0) p.name = base + ' (' + (k++) + ')';    // and never two projects with the same name
        return p;
      });
    };
    if (/\.zip$/.test(name)) {
      return TBE.zip.read(file).then(function (entries) {
        var pj = entries.filter(function (e) { return e.name === 'project.json' || /\/project\.json$/.test(e.name); })[0];
        if (!pj) {
          if (entries.some(function (e) { return /(^|\/)template\.json$/.test(e.name); })) throw new Error('"' + file.name + '" is a scene template / element preset, not a project. Import it in the Scenes tab › Library › Import template / preset.');
          if (entries.some(function (e) { return /frame_\d+\.png$/.test(e.name); })) throw new Error('"' + file.name + '" contains exported PNG frames, not a project.');
          throw invalid('no project.json inside');
        }
        return pj.blob.text().then(function (txt) {
          var p = parse(txt), map = {}, stored = 0, kept = 0, renamed = 0;
          var jobs = entries.map(function (e) {
            var m = /media\/([^\/]+?)__(.+)$/.exec(e.name);
            if (!m || !p.media || !p.media[m[1]]) return null;
            var id = m[1], meta = p.media[id], blob = e.blob.slice(0, e.blob.size, meta.mime || '');
            return TBE.Storage.getMedia(id).then(function (have) {
              var same = have && have.blob && have.blob.size === blob.size && (have.name || '') === (meta.name || m[2]);
              if (same) { kept++; return; }                                         // the same file is already here
              var newId = have ? U.uid('med') : id;                                 // a DIFFERENT file uses this id here: never overwrite it
              if (newId !== id) { map[id] = newId; renamed++; }
              stored++;
              return TBE.Storage.saveMedia({ id: newId, blob: blob, name: meta.name || m[2], mime: meta.mime, kind: meta.kind, size: blob.size, w: meta.w, h: meta.h, duration: meta.duration, created: new Date().toISOString() })
                .then(function () { TBE.MediaCache.forget(newId); });
            });
          }).filter(Boolean);
          return Promise.all(jobs).then(function () {
            if (Object.keys(map).length) S.remapMedia(p, map);
            TBE.log('ok', 'Package read: ' + stored + ' media file(s) stored' + (kept ? ', ' + kept + ' already in this browser' : '') + (renamed ? ', ' + renamed + ' stored under a new id because a different file of another project uses the same id' : '') + '.');
            return finish(p);
          });
        });
      });
    }
    return file.text().then(function (txt) { return finish(parse(txt)); });
  };
})(window);
