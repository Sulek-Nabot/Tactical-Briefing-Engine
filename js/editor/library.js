/* =============================================================================
   LIBRARY (phase 6)  -  reusable ELEMENT PRESETS and SCENE TEMPLATES.

   Kept in this browser (storage meta "library"), available in every project.
   An item stores copies of the elements (with their children, group members,
   connections, always-on effects ...) plus the media records they use. Media
   files themselves stay in the browser database under their fixed id; an
   exported template (.tbe-template.zip) carries the files too, so it can be
   imported in another browser / PC.

   Inserting gives every element a NEW id and re-links parents, groups and
   connection ends, so an item can be inserted many times.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema;
  var L = TBE.library = {};
  var KEY = 'library';

  L.load = function () {
    return TBE.Storage.getMeta(KEY).then(function (lib) {
      lib = lib && typeof lib === 'object' ? lib : {};
      lib.presets = Array.isArray(lib.presets) ? lib.presets : [];
      lib.templates = Array.isArray(lib.templates) ? lib.templates : [];
      L.cache = lib;
      return lib;
    }, function () { L.cache = { presets: [], templates: [] }; return L.cache; });
  };
  L.save = function (lib) { L.cache = lib; return TBE.Storage.setMeta(KEY, lib); };

  /* everything an item needs: the elements, their descendants, the members of groups among them */
  function collect(p, ids) {
    var seen = {}, out = [];
    var addOne = function (el) { if (el && !seen[el.id]) { seen[el.id] = 1; out.push(U.clone(el)); } };
    var addTree = function (id) {
      var el = S.find(p, id);
      if (!el) return;
      addOne(el);
      S.descendants(p, id).forEach(addOne);
      if (el.type === 'group') p.elements.forEach(function (m) { if (m.groupId === id) { addOne(m); S.descendants(p, m.id).forEach(addOne); } });
    };
    ids.forEach(addTree);
    // keep project order (back -> front)
    var order = {}; p.elements.forEach(function (e, i) { order[e.id] = i; });
    out.sort(function (a, b) { return order[a.id] - order[b.id]; });
    var media = {};
    out.forEach(function (e) { if (e.mediaId && p.media[e.mediaId]) media[e.mediaId] = U.clone(p.media[e.mediaId]); });
    var parents = {};                 // type of every parent that is NOT part of the item (to re-attach map annotations)
    out.forEach(function (e) { var par = S.find(p, e.parentId); if (par && !seen[par.id]) parents[par.id] = par.type; });
    return { elements: out, media: media, parents: parents };
  }
  L.collect = collect;

  L.savePreset = function (app, ids) {
    var p = app.store.project, roots = ids.filter(function (id) { var e = S.find(p, id); return e && e.type !== 'scene'; });
    if (!roots.length) { app.toast('Select elements (not a scene) to save as a preset.'); return Promise.resolve(null); }
    var first = S.find(p, roots[0]);
    return TBE.dialogs.prompt('Save element preset', first.name + (roots.length > 1 ? ' + ' + (roots.length - 1) : ''), 'Name of the preset. It is kept in this browser and can be inserted into any project (Scenes tab > Library).').then(function (name) {
      if (!name) return null;
      var c = collect(p, roots);
      var item = { id: U.uid('pre'), name: name.trim() || 'Preset', at: new Date().toISOString(), roots: roots, elements: c.elements, media: c.media, parents: c.parents, kind: 'preset' };
      return L.load().then(function (lib) { lib.presets.push(item); return L.save(lib); }).then(function () {
        TBE.log('ok', 'Element preset "' + item.name + '" saved (' + item.elements.length + ' element(s)).');
        app.panels && app.panels.tab === 'layers' && app.panels.render();
        return item;
      });
    });
  };
  L.saveTemplate = function (app, sceneId) {
    var p = app.store.project, sc = S.find(p, sceneId);
    if (!sc || sc.type !== 'scene') return Promise.resolve(null);
    return TBE.dialogs.prompt('Save scene template', sc.name, 'The scene with everything in it (and the deck buttons that only control it) - kept in this browser. Export it from the Library to use it on another PC.').then(function (name) {
      if (!name) return null;
      var c = collect(p, [sceneId]), inside = {};
      c.elements.forEach(function (e) { inside[e.id] = 1; });
      var cues = p.deck.cues.filter(function (cu) { return cu.actions.length && cu.actions.every(function (a) { return !a.target || inside[a.target]; }) && cu.actions.some(function (a) { return a.target; }); }).map(U.clone);
      var item = { id: U.uid('tpl'), name: name.trim() || sc.name, at: new Date().toISOString(), roots: [sceneId], elements: c.elements, media: c.media, cues: cues, kind: 'template' };
      return L.load().then(function (lib) { lib.templates.push(item); return L.save(lib); }).then(function () {
        TBE.log('ok', 'Scene template "' + item.name + '" saved (' + item.elements.length + ' element(s), ' + cues.length + ' deck button(s)).');
        app.panels && app.panels.tab === 'layers' && app.panels.render();
        return item;
      });
    });
  };

  /* fresh ids + relinked references; returns { elements, map, roots } */
  L.remap = function (p, item, targetScene) {
    var map = {};
    var els = item.elements.map(function (e) { var c = U.clone(e); map[e.id] = c.id = U.uid(e.type === 'scene' ? 'scn' : 'el'); return c; });
    els.forEach(function (c, i) {
      var orig = item.elements[i];
      if (c.type === 'scene') { c.parentId = null; return; }
      if (map[orig.parentId]) c.parentId = map[orig.parentId];
      else {
        // the parent was not saved with the item: same project -> keep it; map annotations -> a map of the target scene
        var par = orig.parentId ? S.find(p, orig.parentId) : null;
        var wasInMap = item.parents && item.parents[orig.parentId] === 'map';
        var sceneMap = targetScene ? p.elements.filter(function (e) { return e.type === 'map' && e.parentId === targetScene.id; })[0] : null;
        if (par && (par.type === 'scene' || par.type === 'map') && (!targetScene || S.sceneOf(p, par) === targetScene || par.id === targetScene.id)) c.parentId = par.id;
        else if ((wasInMap || (par && par.type === 'map')) && sceneMap && S.MAP_CHILD_TYPES.indexOf(c.type) >= 0) c.parentId = sceneMap.id;
        else c.parentId = targetScene ? targetScene.id : null;
      }
      if (c.groupId) c.groupId = map[c.groupId] || null;
      if (c.type === 'link') ['from', 'to'].forEach(function (k) { if (c[k] && c[k].id) c[k].id = map[c[k].id] || null; });
    });
    return { elements: els, map: map, roots: (item.roots || []).map(function (id) { return map[id]; }).filter(Boolean) };
  };

  L.insert = function (app, item) {
    var p = app.store.project, isTpl = item.kind === 'template';
    var sel = app.sel.kind === 'element' ? S.find(p, app.sel.first()) : null;
    var scene = (sel && S.sceneOf(p, sel)) || S.scenes(p).filter(function (s) { return s.enabled; })[0] || S.scenes(p)[0];
    var r = L.remap(p, item, scene), cues = [];
    if (isTpl) (item.cues || []).forEach(function (cu) {
      var c = U.clone(cu); c.id = U.uid('cue'); c.key = ''; c.rev = 0;
      c.actions.forEach(function (a) { a.id = U.uid('act'); if (a.target) a.target = r.map[a.target] || null; if (a.p && a.p.frame) a.p.frame = r.map[a.p.frame] || null; });
      cues.push(c);
    });
    return checkMedia(item).then(function (missing) {
      app.store.commit('Insert ' + (isTpl ? 'scene template' : 'preset') + ' "' + item.name + '"', function (pp) {
        Object.keys(item.media || {}).forEach(function (id) { if (!pp.media[id]) pp.media[id] = U.clone(item.media[id]); });
        r.elements.forEach(function (e) { pp.elements.push(e); });
        cues.forEach(function (c) { pp.deck.cues.push(c); });
      });
      app.sel.set('element', r.roots);
      TBE.log(missing.length ? 'warn' : 'ok', 'Inserted "' + item.name + '"' + (isTpl ? ' as a new scene' + (cues.length ? ' with ' + cues.length + ' deck button(s)' : '') : ' into "' + scene.name + '"') + '.' +
        (missing.length ? ' Missing media in this browser: ' + missing.join(', ') + ' - import the template ZIP or re-import the files.' : ''));
    });
  };
  function checkMedia(item) {
    var ids = Object.keys(item.media || {});
    return Promise.all(ids.map(function (id) { return TBE.Storage.getMedia(id).catch(function () { return null; }); })).then(function (recs) {
      return ids.filter(function (id, i) { return !recs[i]; }).map(function (id) { return item.media[id].name || id; });
    });
  }
  L.remove = function (app, kind, id) {
    return L.load().then(function (lib) {
      var key = kind === 'template' ? 'templates' : 'presets';
      lib[key] = lib[key].filter(function (x) { return x.id !== id; });
      return L.save(lib);
    }).then(function () { app.panels.render(); });
  };
  L.rename = function (app, kind, id) {
    var key = kind === 'template' ? 'templates' : 'presets', item = (L.cache[key] || []).filter(function (x) { return x.id === id; })[0];
    if (!item) return;
    TBE.dialogs.prompt('Rename', item.name).then(function (n) {
      if (!n) return;
      L.load().then(function (lib) { lib[key].forEach(function (x) { if (x.id === id) x.name = n.trim(); }); return L.save(lib); }).then(function () { app.panels.render(); });
    });
  };

  /* ---------- export / import (with media files) ---------- */
  L.exportItem = function (app, item) {
    var ids = Object.keys(item.media || {}), files = [], miss = [];
    return Promise.all(ids.map(function (id) { return TBE.Storage.getMedia(id).catch(function () { return null; }); })).then(function (recs) {
      recs.forEach(function (rec, i) {
        if (!rec || !rec.blob) { miss.push(item.media[ids[i]].name); return; }
        files.push({ name: 'media/' + rec.id + '__' + String(rec.name || 'file').replace(/[\\\/:*?"<>|]+/g, '_'), data: rec.blob });
      });
      files.unshift({ name: 'template.json', data: JSON.stringify({ format: 'tbe-library-item', version: 1, item: item }, null, 2) });
      return TBE.zip.write(files);
    }).then(function (blob) {
      U.download(blob, U.slug(item.name) + (item.kind === 'template' ? '.tbe-template.zip' : '.tbe-preset.zip'));
      TBE.log(miss.length ? 'warn' : 'ok', 'Exported "' + item.name + '"' + (miss.length ? ' - but these files were missing: ' + miss.join(', ') : ' with its media.'));
    });
  };
  L.importFile = function (app, file) {
    return TBE.zip.read(file).then(function (entries) {
      var tj = entries.filter(function (e) { return /(^|\/)template\.json$/.test(e.name); })[0];
      if (!tj) throw new Error('This ZIP is not a template / preset export (no template.json).');
      return tj.blob.text().then(function (txt) {
        var data = JSON.parse(txt), item = data && data.item;
        if (!item || !Array.isArray(item.elements)) throw new Error('template.json is damaged.');
        var jobs = [];
        entries.forEach(function (e) {
          var m = /media\/([^\/]+?)__(.+)$/.exec(e.name);
          if (!m || !item.media || !item.media[m[1]]) return;
          var meta = item.media[m[1]], blob = e.blob.slice(0, e.blob.size, meta.mime || '');
          jobs.push(TBE.Storage.getMedia(m[1]).then(function (have) {
            if (have) return;                  // same file already in this browser: keep it (never overwrite)
            return TBE.Storage.saveMedia({ id: m[1], blob: blob, name: meta.name || m[2], mime: meta.mime, kind: meta.kind, size: blob.size, w: meta.w, h: meta.h, duration: meta.duration, created: new Date().toISOString() });
          }));
        });
        item.id = U.uid(item.kind === 'template' ? 'tpl' : 'pre');
        return Promise.all(jobs).then(function () { return L.load(); }).then(function (lib) {
          (item.kind === 'template' ? lib.templates : lib.presets).push(item);
          return L.save(lib);
        }).then(function () { TBE.log('ok', 'Library: imported "' + item.name + '" (' + jobs.length + ' media file(s)).'); app.panels.render(); return item; });
      });
    }).catch(function (e) { TBE.log('error', 'Import failed: ' + e.message); });
  };

  /* ---------- UI block for the Scenes tab ---------- */
  L.panel = function (app) {
    var h = U.h, box = h('div.library', [h('div.hint', 'Loading library…')]);
    L.load().then(function (lib) {
      U.clear(box);
      var list = function (title, items, kind) {
        var rows = items.map(function (it) {
          return h('div.libitem', { title: (it.elements || []).length + ' element(s) · saved ' + String(it.at || '').slice(0, 10) }, [
            h('span.nm', (kind === 'template' ? '▦ ' : '◇ ') + it.name),
            h('span.tools', [
              h('button', { title: 'Insert into this project', on: { click: function () { L.insert(app, it); } } }, 'Insert'),
              h('button', { title: 'Rename', on: { click: function () { L.rename(app, kind, it.id); } } }, '✎'),
              h('button', { title: 'Export with its media (.zip) - to use it on another PC', on: { click: function () { L.exportItem(app, it); } } }, '⇩'),
              h('button', { title: 'Delete from the library (projects that use it are not changed)', on: { click: function () { TBE.dialogs.confirm('Delete "' + it.name + '" from the library?', 'Delete').then(function (ok) { if (ok) L.remove(app, kind, it.id); }); } } }, '✕')
            ])
          ]);
        });
        return [h('div.fgroup', title + ' (' + items.length + ')')].concat(rows.length ? rows : [h('div.hint', kind === 'template' ? 'Select a scene > "Save as template".' : 'Select elements > "Save as preset".')]);
      };
      U.append(box, list('Scene templates', lib.templates, 'template').concat(list('Element presets', lib.presets, 'preset'), [
        h('div.row', [h('button.btn.small', { title: 'Import a .tbe-template.zip / .tbe-preset.zip', on: { click: function () { app.pickFiles('.zip', false).then(function (f) { if (f && f[0]) L.importFile(app, f[0]); }); } } }, 'Import template / preset…')])
      ]));
    });
    return box;
  };
})(window);
