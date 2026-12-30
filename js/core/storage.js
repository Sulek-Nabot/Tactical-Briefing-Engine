/* =============================================================================
   STORAGE  -  the browser's own database (IndexedDB), shared by the control
   panel and the stage window. Survives refreshes and closing the browser.

   stores:  projects  id -> { id, name, modified, data }   (the project JSON)
            media     id -> { id, blob, name, mime, kind, size, w, h, duration }
            analysis  id -> pre-computed audio data for waveforms
            meta      key -> value  (last project, shortcuts, app settings)

   Media is saved as real files (Blobs) under a stable id, never as temporary
   blob: links, so a project keeps working after the browser restarts.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE;
  var DB_NAME = 'tactical-briefing-engine', DB_VERSION = 1;
  var dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!root.indexedDB) { reject(new Error('This browser has no IndexedDB storage. Use Chrome or Edge.')); return; }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        ['projects', 'media', 'analysis', 'meta'].forEach(function (s) { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); };
        resolve(db);
      };
      req.onerror = function () { reject(req.error || new Error('Could not open the browser database.')); };
      req.onblocked = function () { TBE.log('warn', 'Storage is blocked by another tab. Close other copies of the engine.'); };
    });
    return dbPromise;
  }
  function tx(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode), s = t.objectStore(store), out;
        try { out = fn(s); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(out && out.__req ? out.__req.result : out); };
        t.onerror = function () { reject(Store.explain(t.error) || new Error('Storage error')); };
        t.onabort = function () { reject(Store.explain(t.error) || new Error('Storage aborted (disk full?)')); };
      });
    });
  }
  function req(r) { return { __req: r }; }

  var Store = TBE.Storage = {
    open: open,
    put: function (store, key, value) { return tx(store, 'readwrite', function (s) { s.put(value, key); }); },
    get: function (store, key) { return tx(store, 'readonly', function (s) { return req(s.get(key)); }); },
    del: function (store, key) { return tx(store, 'readwrite', function (s) { s.delete(key); }); },
    all: function (store) { return tx(store, 'readonly', function (s) { return req(s.getAll()); }); },
    keys: function (store) { return tx(store, 'readonly', function (s) { return req(s.getAllKeys()); }); },

    saveProject: function (p) {
      p.modified = new Date().toISOString();
      return Store.put('projects', p.id, { id: p.id, name: p.name, modified: p.modified, data: p });
    },
    loadProject: function (id) { return Store.get('projects', id).then(function (r) { return r ? r.data : null; }); },
    listProjects: function () {
      return Store.all('projects').then(function (rows) {
        return (rows || []).map(function (r) { return { id: r.id, name: r.name, modified: r.modified }; })
          .sort(function (a, b) { return String(b.modified).localeCompare(String(a.modified)); });
      });
    },
    deleteProject: function (id) { return Promise.all([Store.del('projects', id), Store.del('meta', 'rp:' + id)]); },

    saveMedia: function (rec) { return Store.put('media', rec.id, rec); },
    getMedia: function (id) { return Store.get('media', id); },
    deleteMedia: function (id) { MediaCache.forget(id); return Promise.all([Store.del('media', id), Store.del('analysis', id)]); },
    listMediaIds: function () { return Store.keys('media'); },

    saveAnalysis: function (id, data) { return Store.put('analysis', id, data); },
    getAnalysis: function (id) { return Store.get('analysis', id); },

    getMeta: function (k) { return Store.get('meta', k); },
    setMeta: function (k, v) { return Store.put('meta', k, v); },

    estimate: function () { return navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve(null); },
    persist: function () { return navigator.storage && navigator.storage.persist ? navigator.storage.persist() : Promise.resolve(false); },
    persisted: function () { return navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false); },

    /* a storage error in plain words (full disk is the usual one) */
    isQuota: function (e) { return !!e && (e.name === 'QuotaExceededError' || /quota|disk full|exceeded/i.test(String(e.message || e))); },
    explain: function (e) {
      if (!e) return e;
      if (Store.isQuota(e)) { var q = new Error('The browser storage is full. Export a package (.zip) of this project now, then free space: delete old projects in the Project tab, or remove unused videos in the Media tab.'); q.name = 'QuotaExceededError'; q.cause = e; return q; }
      return e;
    },

    /* ---------- restore points (phase 8): earlier versions of a project, kept in this browser ----------
       meta 'rp:<projectId>' = [{ time, label, size, json }], newest last, at most RP_MAX */
    RP_MAX: 12,
    addRestorePoint: function (p, label) {
      var key = 'rp:' + p.id, json = JSON.stringify(p);
      return Store.getMeta(key).then(function (list) {
        list = Array.isArray(list) ? list : [];
        var last = list[list.length - 1];
        if (last && last.json === json) return list;                 // nothing changed since the last point
        list.push({ time: new Date().toISOString(), label: label || 'Autosave', size: json.length, name: p.name, json: json });
        while (list.length > Store.RP_MAX) list.shift();
        return Store.setMeta(key, list).then(function () { return list; });
      });
    },
    listRestorePoints: function (id) {
      return Store.getMeta('rp:' + id).then(function (list) {
        return (Array.isArray(list) ? list : []).map(function (r, i) { return { index: i, time: r.time, label: r.label, size: r.size, name: r.name }; }).reverse();
      });
    },
    getRestorePoint: function (id, index) {
      return Store.getMeta('rp:' + id).then(function (list) { var r = Array.isArray(list) ? list[index] : null; return r ? JSON.parse(r.json) : null; });
    },
    deleteRestorePoints: function (id) { return Store.del('meta', 'rp:' + id); }
  };

  /* -------- media URL cache: one object URL per media id, per window -------- */
  var urls = {}, pending = {}, missing = {};
  var MediaCache = TBE.MediaCache = {
    url: function (id) {
      if (!id) return Promise.resolve(null);
      if (urls[id]) return Promise.resolve(urls[id]);
      if (pending[id]) return pending[id];
      pending[id] = Store.getMedia(id).then(function (rec) {
        delete pending[id];
        if (!rec || !rec.blob) { missing[id] = true; return null; }
        delete missing[id];
        urls[id] = URL.createObjectURL(rec.blob);
        return urls[id];
      }, function (e) { delete pending[id]; missing[id] = true; TBE.log('error', 'Could not read media from storage', e); return null; });
      return pending[id];
    },
    peek: function (id) { return urls[id] || null; },
    isMissing: function (id) { return !!missing[id]; },
    forget: function (id) { if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } delete missing[id]; }
  };
})(window);
