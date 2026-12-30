/* =============================================================================
   WINDOW LINK  -  keeps the Director Control Panel and the Clean Stage in sync.
   Two paths are used at once (and duplicates are ignored):
     1. BroadcastChannel  - works between any windows of the engine, even from file://
     2. window.postMessage between the panel and the stage window it opened
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util;
  var CHANNEL = 'tbe-link-v1';

  function Link(role) {
    U.Emitter.call(this);
    this.role = role;
    this.instance = U.uid(role);
    this.seen = [];
    this.peer = null;               // window reference (popup or opener)
    var self = this;
    try {
      this.bc = new BroadcastChannel(CHANNEL);
      this.bc.onmessage = function (e) { self._receive(e.data); };
    } catch (e) { this.bc = null; TBE.log('warn', 'BroadcastChannel unavailable - the stage window must be opened from the panel.'); }
    root.addEventListener('message', function (e) { if (e.data && e.data.__tbe) self._receive(e.data); });
    if (role === 'stage' && root.opener) this.peer = root.opener;
  }
  Link.prototype = Object.create(U.Emitter.prototype);

  Link.prototype.send = function (type, payload) {
    var msg = { __tbe: 1, id: U.uid('m'), type: type, payload: payload, from: this.role, instance: this.instance };
    if (this.bc) { try { this.bc.postMessage(msg); } catch (e) { TBE.log('error', 'Could not send "' + type + '" to the other window', e); } }
    if (this.peer && !this.peer.closed) { try { this.peer.postMessage(msg, '*'); } catch (e) { /* the BroadcastChannel copy still arrives */ } }
  };
  Link.prototype._receive = function (msg) {
    if (!msg || msg.instance === this.instance) return;
    if (msg.from === this.role && String(msg.type).indexOf('peer-') !== 0) return;   // same-role chatter only for peer-* messages
    if (this.seen.indexOf(msg.id) >= 0) return;
    this.seen.push(msg.id);
    if (this.seen.length > 400) this.seen.splice(0, 200);
    this.emit(msg.type, msg.payload, msg);
  };

  /* panel side: open (or re-focus) the stage window */
  Link.prototype.openStage = function (query) {
    var url = 'stage.html' + (query ? '?' + query : '');
    var w = root.open(url, 'tbe-stage', 'popup=yes,width=1280,height=760');
    if (w) { this.peer = w; try { w.focus(); } catch (e) { /* ignore */ } }
    return w;
  };

  TBE.Link = Link;
})(window);
