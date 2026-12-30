/* =============================================================================
   PROJECT STORE + UNDO / REDO + SELECTION  (control panel)
   Every change to the project goes through store.commit(label, fn), which
   snapshots the project first, so any change can be undone. Rapid repeated
   edits of the same field (dragging, typing) merge into one undo step.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema;

  function Store() {
    U.Emitter.call(this);
    this.project = null; this.rev = 0;
    this.undoStack = []; this.redoStack = []; this.co = null;
  }
  Store.prototype = Object.create(U.Emitter.prototype);

  Store.prototype.load = function (p, source) {
    this.project = S.normalize(p);
    this.undoStack = []; this.redoStack = []; this.co = null;
    this.rev++;
    this.emit('change', { source: source || 'load', structural: true });
  };
  /* label: shown in the status bar / undo tooltip.  opts.coalesce: key that merges rapid edits. */
  Store.prototype.commit = function (label, fn, opts) {
    opts = opts || {};
    var now = Date.now(), key = opts.coalesce;
    var merge = !!(key && this.co && this.co.key === key && now - this.co.time < 1500);
    var snap = merge ? null : JSON.stringify(this.project);
    try { fn(this.project); }
    catch (e) {
      if (snap) this.project = JSON.parse(snap);
      TBE.log('error', (label || 'Change') + ' failed: ' + e.message, e);
      this.rev++; this.emit('change', { source: 'rollback', structural: true });
      return false;
    }
    if (snap) {
      this.undoStack.push({ label: label || 'Change', snap: snap });
      this.trimUndo();
      this.redoStack = [];
    }
    this.co = key ? { key: key, time: now } : null;
    this.rev++;
    this.emit('change', { source: opts.source || 'edit', label: label, rerender: !!opts.rerender, structural: !!opts.structural, live: !!opts.live });
    return true;
  };
  /* undo history: at most 200 steps AND at most ~40 M characters of snapshots (big projects keep fewer steps
     instead of eating hundreds of MB of memory) */
  Store.UNDO_BUDGET = 40e6;
  Store.prototype.trimUndo = function () {
    var total = 0, st = this.undoStack;
    for (var i = 0; i < st.length; i++) total += st[i].snap.length;
    while (st.length > 1 && (st.length > 200 || total > Store.UNDO_BUDGET)) total -= st.shift().snap.length;
  };
  Store.prototype._swap = function (from, to, verb) {
    if (!from.length) return false;
    var item = from.pop();
    to.push({ label: item.label, snap: JSON.stringify(this.project) });
    this.project = S.normalize(JSON.parse(item.snap));
    this.co = null; this.rev++;
    TBE.log('info', verb + ': ' + item.label);
    this.emit('change', { source: 'undo', structural: true });
    return true;
  };
  Store.prototype.undo = function () { return this._swap(this.undoStack, this.redoStack, 'Undo'); };
  Store.prototype.redo = function () { return this._swap(this.redoStack, this.undoStack, 'Redo'); };
  Store.prototype.undoLabel = function () { var u = this.undoStack[this.undoStack.length - 1]; return u ? u.label : ''; };
  Store.prototype.redoLabel = function () { var r = this.redoStack[this.redoStack.length - 1]; return r ? r.label : ''; };

  /* ---------- selection: what the properties panel shows ---------- */
  function Selection() { U.Emitter.call(this); this.kind = null; this.ids = []; }
  Selection.prototype = Object.create(U.Emitter.prototype);
  Selection.prototype.set = function (kind, ids) {
    ids = (Array.isArray(ids) ? ids : ids ? [ids] : []).filter(Boolean);
    this.kind = ids.length ? kind : null; this.ids = ids;
    this.emit('change');
  };
  Selection.prototype.toggle = function (kind, id) {
    if (this.kind !== kind) return this.set(kind, [id]);
    var i = this.ids.indexOf(id);
    if (i >= 0) this.ids.splice(i, 1); else this.ids.push(id);
    if (!this.ids.length) this.kind = null;
    this.emit('change');
  };
  Selection.prototype.has = function (id) { return this.ids.indexOf(id) >= 0; };
  Selection.prototype.first = function () { return this.ids[0] || null; };
  Selection.prototype.clear = function () { this.set(null, []); };
  /* drop ids that no longer exist (after undo / delete) */
  Selection.prototype.prune = function (project) {
    var self = this, before = this.ids.length;
    var exists = function (id) {
      if (self.kind === 'element') return !!S.find(project, id);
      if (self.kind === 'event') return S.activeTake(project).events.some(function (e) { return e.id === id; });
      if (self.kind === 'speaker') return project.speakers.some(function (s) { return s.id === id; });
      if (self.kind === 'cue') return project.deck.cues.some(function (c) { return c.id === id; });
      if (self.kind === 'preset') return project.camera.presets.some(function (c) { return c.id === id; });
      if (self.kind === 'media') return !!project.media[id];
      if (self.kind === 'track') return project.audio.tracks.some(function (t) { return t.id === id; });
      if (self.kind === 'clip') return project.audio.clips.some(function (c) { return c.id === id; });
      return false;
    };
    this.ids = this.ids.filter(exists);
    if (!this.ids.length) this.kind = null;
    if (this.ids.length !== before) this.emit('change');
  };

  TBE.Store = Store;
  TBE.Selection = Selection;
})(window);
