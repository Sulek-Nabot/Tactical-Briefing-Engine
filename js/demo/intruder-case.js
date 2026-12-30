/* =============================================================================
   1.0 DEMO  -  "PATRICK JANE — THE INTRUDER CASE"  (about 56 s)
   The production demo of version 1.0. A hypothetical crossover: every place,
   time, label and picture is a PLACEHOLDER made for this demo, nothing is
   presented as canon. The "recording" is a PLACEHOLDER SIGNAL (filtered noise
   standing in for voices) - no speech, no synthetic voices, no subtitles.

   It shows: the opening, the map reveal, markers and routes, four speakers in
   ONE communications panel with their own looks (the panel changes size
   smoothly), the audio-reactive waveform, camera keyframes, the objective
   focus, a surveillance inspection (expand, play, freeze, return), two
   atmospheric effects and a clean ending.
   The original 0.4 demo is still available: Demo.build (index.html?demo=0.4,
   or Project tab › Load demo › original 0.4 demo).
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, Demo = TBE.Demo;
  Demo.CASE_AUDIO_ID = 'demo_case_dialogue_v10';
  Demo.CASE_LEN = 56;
  /* the raw placeholder take (one file): voice 0 = Jane, 1 = Lisbon, 2 = Cho / Dispatch; 'junk' = knocks to trim away */
  Demo.CASE_LINES = [
    { at: 1.2, dur: 0.2, kind: 'junk' },
    { at: 2.0, dur: 2.2, voice: 2 },     // Dispatch: relay
    { at: 5.4, dur: 4.2, voice: 0 },     // Jane 1
    { at: 10.6, dur: 3.0, voice: 1 },    // Lisbon 1
    { at: 15.0, dur: 4.2, voice: 0 },    // Jane 2
    { at: 20.6, dur: 2.8, voice: 2 },    // Cho
    { at: 24.9, dur: 0.18, kind: 'junk' },
    { at: 27.0, dur: 4.5, voice: 0 },    // Jane 3 (during the inspection)
    { at: 33.0, dur: 2.8, voice: 1 },    // Lisbon 2
    { at: 37.2, dur: 1.8, voice: 2 },    // Dispatch 2 (signal drops)
    { at: 41.0, dur: 5.5, voice: 0 }     // Jane 4
  ];

  Demo.ensureCaseMedia = function () {
    return Demo.ensureMedia().then(function () { return TBE.Storage.getMedia(Demo.CASE_AUDIO_ID); }).then(function (have) {
      if (have) return;
      var wav = TBE.audio.dialogueSignal(Demo.CASE_LEN, Demo.CASE_LINES);
      return TBE.Storage.saveMedia({ id: Demo.CASE_AUDIO_ID, blob: wav, name: 'intruder-case-dialogue-PLACEHOLDER-not-speech.wav', mime: 'audio/wav', kind: 'audio', size: wav.size, duration: Demo.CASE_LEN, created: new Date().toISOString() });
    });
  };

  Demo.buildCase = function () {
    var E = S.newElement, ev = S.newEvent;
    var p = S.newProject('PATRICK JANE — THE INTRUDER CASE (demo)');
    p.case = {
      title: 'PATRICK JANE — THE INTRUDER CASE', number: 'TBE-DEMO-010', subject: 'THE INTRUDER (FICTIONAL)',
      date: 'NIGHT OF THE BREAK-IN (PLACEHOLDER)', location: 'PLACEHOLDER TOWN', threat: 'ELEVATED', status: 'OPEN',
      notes: 'Hypothetical crossover demo of version 1.0. All locations, times, names of places and evidence are placeholders, not canon.'
    };
    p.settings.duration = Demo.CASE_LEN;
    p.media[Demo.CASE_AUDIO_ID] = { id: Demo.CASE_AUDIO_ID, name: 'intruder-case-dialogue-PLACEHOLDER-not-speech.wav', kind: 'audio', mime: 'audio/wav', duration: Demo.CASE_LEN };
    p.media[Demo.MAP_ID] = { id: Demo.MAP_ID, name: 'demo-map-fictional-town.jpg', kind: 'image', mime: 'image/jpeg', w: 2400, h: 1500 };
    p.media[Demo.STILL_ID] = { id: Demo.STILL_ID, name: 'demo-surveillance-still.jpg', kind: 'image', mime: 'image/jpeg', w: 600, h: 700 };
    var hasCctv = !!(TBE.DemoAssets && TBE.DemoAssets.cctvWebm);
    if (hasCctv) p.media[Demo.CCTV_ID] = { id: Demo.CCTV_ID, name: 'demo-cctv-PLACEHOLDER.webm', kind: 'video', mime: 'video/webm', w: 480, h: 270, duration: 12 };

    /* ---- four speakers, ONE comms panel: each speaker only overrides what differs ---- */
    var jane = S.newSpeaker({ name: 'PATRICK JANE', role: 'CONSULTANT', idCode: 'PJ-01', callsign: 'JANE', status: 'ON CHANNEL', channel: 'CH-04', color: '#d9c48f', waveColor: '#f0d38a', state: 'analyzing',
      look: { accent: '#d9a441', borderColor: '#d9a441', waveStyle: 'line', transition: 'scan', transitionDur: 0.6 } });
    var lisbon = S.newSpeaker({ name: 'TERESA LISBON', role: 'SENIOR AGENT', idCode: 'TL-02', callsign: 'LISBON', status: 'ON CHANNEL', channel: 'CH-04', color: '#8fb4e0', waveColor: '#9cc4ff', state: 'connected',
      look: { layout: 'compact', w: 620, h: 150, accent: '#4f8fd6', borderColor: '#6ea8ff', bgColor: '#050a12', waveStyle: 'bars', transition: 'crossfade', transitionDur: 0.5 } });
    var cho = S.newSpeaker({ name: 'KIMBALL CHO', role: 'SPECIAL AGENT', idCode: 'KC-03', callsign: 'CHO', status: '', channel: 'CH-07', color: '#9fcf8a', waveColor: '#b6e3a0', state: 'pursuit',
      look: { layout: 'minimal', w: 560, h: 92, accent: '#5fae6e', borderColor: '#7fd08a', waveStyle: 'level', transition: 'glitch', transitionDur: 0.5 } });
    var dispatch = S.newSpeaker({ name: 'DISPATCH', role: 'RELAY OPERATOR', idCode: 'DSP-00', callsign: 'DISPATCH', status: 'RELAY', channel: 'CH-01', color: '#c98a7a', waveColor: '#e6b3a6', state: 'connected',
      look: { layout: 'tactical', w: 700, h: 230, accent: '#c0504a', borderColor: '#d07a70', bgColor: '#0c0707', waveStyle: 'bars', transition: 'interference', transitionDur: 0.6 } });
    p.speakers = [jane, lisbon, cho, dispatch];
    p.statuses = S.defaultStatuses().concat([
      { id: 'analyzing', label: 'ANALYZING', color: '#d9a441', indicator: 'pulse', effect: 'none' },
      { id: 'pursuit', label: 'IN PURSUIT', color: '#8fd06a', indicator: 'blink', effect: 'none' }
    ]);

    /* ---- camera presets ---- */
    var P = function (name, pose, dur) { return { id: U.uid('cam'), name: name, pose: TBE.camera.normalize(pose), dur: dur || 1.6, ease: 'inOutCubic' }; };
    var std = S.defaultCameraPresets();
    var flat = std[0], mapView = P('Map overview (tilted)', { x: 960, y: 610, zoom: 0.8, rx: 34, ry: -6, rz: 4, persp: 1500 }, 2.4);
    var wide = P('Wide establishing', { x: 1000, y: 640, zoom: 0.62, rx: 44, ry: -10, rz: 6, persp: 1300 }, 2.6);
    p.camera.presets = [flat, mapView, wide, std[1], std[3], std[2], std[4], std[5]];
    p.camera.start = flat.id;

    /* ---- opening card (visible at the start, closes into the briefing) ---- */
    var mono = { font: 'IBM Plex Mono', weight: 500, upper: true };
    var opening = E('scene', { name: 'Opening', startVisible: true, reveal: 'cascade', stagger: 0.18, introDelay: 0.2, anim: { in: { type: 'none', dur: 0 }, out: { type: 'fade', dur: 0.5 } } });
    var oFrame = E('shape', { name: 'Opening frame', parentId: opening.id, space: 'screen', x: 360, y: 330, w: 1200, h: 420, fill: '#05080a', fillOpacity: 0.6, strokeOpacity: 0.16, bracketSize: 40, anim: { in: { type: 'open', dur: 0.7 }, out: { type: 'fade', dur: 0.4 } } });
    var oKicker = E('text', Object.assign({ name: 'Opening case line', parentId: opening.id, space: 'screen', x: 420, y: 384, w: 1080, h: 34, text: 'CASE FILE  //  {{case.number}}  //  BRIEFING', size: 24, color: '#a59d8e', spacing: 0.2, align: 'center', anim: { in: { type: 'type', dur: 0.7 }, out: { type: 'fade', dur: 0.3 } } }, mono));
    var oTitle = E('text', { name: 'Opening title', parentId: opening.id, space: 'screen', x: 380, y: 440, w: 1160, h: 120, text: 'PATRICK JANE', font: 'Barlow Condensed', size: 112, weight: 700, spacing: 0.06, align: 'center', lineHeight: 1, anim: { in: { type: 'decode', dur: 1.1 }, out: { type: 'fade', dur: 0.3 } } });
    var oTitle2 = E('text', { name: 'Opening title 2', parentId: opening.id, space: 'screen', x: 380, y: 560, w: 1160, h: 74, text: 'THE INTRUDER CASE', font: 'Barlow Condensed', size: 64, weight: 600, spacing: 0.32, color: '#d9a441', align: 'center', anim: { in: { type: 'type', dur: 0.9 }, out: { type: 'fade', dur: 0.3 } } });
    var oRule = E('shape', { name: 'Opening rule', parentId: opening.id, space: 'screen', x: 810, y: 652, w: 300, h: 4, fill: '#b3261e', fillOpacity: 0.95, strokeOpacity: 0, brackets: false, anim: { in: { type: 'wipe', dur: 0.5 }, out: { type: 'fade', dur: 0.3 } } });
    var oNote = E('text', Object.assign({ name: 'Opening disclaimer', parentId: opening.id, space: 'screen', x: 420, y: 676, w: 1080, h: 30, text: 'A FICTIONAL CROSSOVER  ·  ALL DATA IS PLACEHOLDER  ·  NOT CANON', size: 20, color: '#8a8273', spacing: 0.16, align: 'center', anim: { in: { type: 'fade', dur: 0.8 }, out: { type: 'fade', dur: 0.3 } } }, mono));

    /* ---- HUD (persistent while the briefing runs) ---- */
    var hud = E('scene', { name: 'Interface / HUD', startVisible: false, persistent: true, reveal: 'cascade', stagger: 0.12, introDelay: 0.1 });
    var frame = E('shape', { name: 'Screen frame', parentId: hud.id, space: 'screen', locked: true, x: 26, y: 26, w: 1868, h: 1028, fillOpacity: 0, strokeOpacity: 0.12, bracketSize: 46, bracketWidth: 3, anim: { in: { type: 'open', dur: 0.6 }, out: { type: 'fade', dur: 0.4 } } });
    var kicker = E('text', Object.assign({ name: 'Case line', parentId: hud.id, space: 'screen', x: 66, y: 54, w: 1000, h: 34, text: 'TACTICAL BRIEFING  //  {{case.number}}', size: 24, color: '#a59d8e', spacing: 0.16, anim: { in: { type: 'type', dur: 0.6 }, out: { type: 'fade', dur: 0.3 } } }, mono));
    var title = E('text', { name: 'Title', parentId: hud.id, space: 'screen', x: 62, y: 88, w: 1300, h: 76, text: '{{case.title}}', font: 'Barlow Condensed', size: 64, weight: 700, spacing: 0.03, anim: { in: { type: 'decode', dur: 1.0 }, out: { type: 'fade', dur: 0.3 } } });
    var rule = E('shape', { name: 'Title rule', parentId: hud.id, space: 'screen', x: 66, y: 168, w: 560, h: 4, fill: '#b3261e', fillOpacity: 0.95, strokeOpacity: 0, brackets: false, anim: { in: { type: 'wipe', dur: 0.5 }, out: { type: 'fade', dur: 0.3 } } });
    var sub = E('text', Object.assign({ name: 'Subject line', parentId: hud.id, space: 'screen', x: 66, y: 186, w: 1200, h: 36, text: 'SUBJECT: {{case.subject}}   ·   STATUS: {{case.status}}', size: 26, color: '#9fb4bd', spacing: 0.1, anim: { in: { type: 'type', dur: 0.8 }, out: { type: 'fade', dur: 0.3 } } }, mono));
    var readout = E('text', Object.assign({ name: 'Readout (top right)', parentId: hud.id, space: 'screen', x: 1380, y: 56, w: 490, h: 120, text: 'LOC     {{case.location}}\nTHREAT  {{case.threat}}\nSTATUS  {{case.status}}', size: 24, color: '#c9c2ae', lineHeight: 1.45, spacing: 0.08, anim: { in: { type: 'type', dur: 0.9 }, out: { type: 'fade', dur: 0.3 } } }, mono));
    var disclaimer = E('text', Object.assign({ name: 'Demo disclaimer', parentId: hud.id, space: 'screen', x: 956, y: 1000, w: 900, h: 30, text: 'DEMO DATA  ·  HYPOTHETICAL CROSSOVER  ·  NOT CANON', size: 19, color: '#8a8273', align: 'right', spacing: 0.14, anim: { in: { type: 'fade', dur: 0.6 }, out: { type: 'fade', dur: 0.3 } } }, mono));
    var commsLayer = E('scene', { name: 'Comms layer', startVisible: false, persistent: true, reveal: 'cascade', stagger: 0, introDelay: 0 });
    var comms = E('comms', { name: 'Communications', parentId: commsLayer.id, startVisible: false, x: 56, y: 756, w: 680, h: 268, sizeAnchor: 'bl', title: 'COMMS', channel: 'CH-04  //  SECURE (DEMO)',
      transition: { type: 'none', dur: 0.45, decode: true, flash: true, morph: true, statusAnim: true, statusDur: 0.6 }, wave: { style: 'level' } });
    var callout = E('text', { name: 'Status callout', parentId: hud.id, startVisible: false, space: 'screen', x: 1000, y: 880, w: 870, h: 66, text: 'STATUS: {{case.status}}  ·  SUBJECT UNIDENTIFIED', font: 'Barlow Condensed', size: 42, weight: 700, spacing: 0.06, align: 'right', upper: true, outline: 2, bg: '#05080a', bgOpacity: 0.6, pad: 10, color: '#e7e0cd', anim: { in: { type: 'decode', dur: 0.8 }, out: { type: 'fade', dur: 0.4 } } });

    /* ---- tactical map ---- */
    var mapScene = E('scene', { name: 'Tactical map', startVisible: false, reveal: 'cascade', stagger: 0, transition: { type: 'scan', dur: 1.0, amount: 0.8, color: '#9fb4bd', ease: 'inOutCubic' } });
    var map = E('map', { name: 'Map (fictional town)', parentId: mapScene.id, mediaId: Demo.MAP_ID, x: -240, y: -210, w: 2400, h: 1500, scale: 1.35 });
    var cluster = E('group', { name: 'Incident cluster', parentId: mapScene.id, startVisible: true });
    var incident = E('marker', { name: 'Incident 01', parentId: map.id, startVisible: false, groupId: cluster.id, x: 820, y: 640, radius: 70, shape: 'circle', color: '#d63a2f', label: 'INCIDENT 01  ·  BREAK-IN', labelPos: 'left', labelSize: 40 });
    var witness = E('marker', { name: 'Witness', parentId: map.id, startVisible: false, groupId: cluster.id, x: 640, y: 860, radius: 26, shape: 'dot', color: '#9fb4bd', label: 'WITNESS (PLACEHOLDER)', labelPos: 'right', labelSize: 30, pulse: { on: false, speed: 0.7, intensity: 0.5 } });
    var route = E('arrow', { name: 'Possible route', parentId: map.id, startVisible: false, groupId: cluster.id, points: [[850, 600], [1080, 520], [1320, 690], [1490, 790]], curve: 0.7, color: '#d63a2f', width: 7, dash: 'dashed', head: 'triangle', headSize: 30, glow: 0.6, anim: { in: { type: 'draw', dur: 2.0 }, out: { type: 'fade', dur: 0.4 } } });
    var objective = E('marker', { name: 'Objective (residence)', parentId: map.id, startVisible: false, x: 1560, y: 830, radius: 64, shape: 'target', color: '#d9a441', fillOpacity: 0.1, label: 'OBJECTIVE · RESIDENCE', labelPos: 'right', labelSize: 42, anim: { in: { type: 'draw', dur: 0.8 }, out: { type: 'fade', dur: 0.35 } } });
    var building = E('outline', { name: 'Target building outline', parentId: map.id, startVisible: false, shape: 'poly', x: 1440, y: 700, w: 250, h: 230,
      points: [[0.08, 0.05], [0.72, 0], [1, 0.42], [0.86, 1], [0.12, 0.9]], color: '#d9a441', width: 4, dash: 'dashed', label: 'TARGET BUILDING', labelPos: 'top', labelSize: 30, pulse: { on: true, speed: 0.6, intensity: 0.5 } });
    var pursuit = E('arrow', { name: 'Pursuit route (Cho)', parentId: map.id, startVisible: false, points: [[1560, 900], [1700, 1080], [1980, 1140], [2180, 1020]], curve: 0.6, color: '#8fd06a', width: 6, dash: 'dotted', head: 'triangle', headSize: 26, glow: 0.5, pulses: { on: true, count: 2, speed: 0.5, size: 6 }, anim: { in: { type: 'draw', dur: 1.8 }, out: { type: 'fade', dur: 0.4 } } });
    var lastSeen = E('marker', { name: 'Last seen', parentId: map.id, startVisible: false, x: 2180, y: 1020, radius: 48, shape: 'warning', color: '#8fd06a', label: 'LAST SEEN', labelPos: 'right', labelSize: 34 });
    var still = E('media', { name: 'Surveillance still', parentId: mapScene.id, startVisible: false, mediaId: Demo.STILL_ID, x: 1210, y: 70, w: 560, h: 470, z: 170, label: 'SURVEILLANCE  //  CAM 03', code: 'PLACEHOLDER', mono: 0.9, focusY: 40 });
    var camLink = E('link', { name: 'Connection CAM 03 → residence', parentId: mapScene.id, startVisible: false,
      from: { id: still.id, x: 0, y: 0, anchor: 'auto' }, to: { id: objective.id, x: 0, y: 0, anchor: 'auto' }, color: '#d9a441', label: 'CAM 03 → RESIDENCE', curve: 0.25 });
    var cctv = E('media', { name: 'CCTV footage (placeholder)', parentId: mapScene.id, startVisible: false, space: 'screen', mediaId: hasCctv ? Demo.CCTV_ID : null,
      x: 1250, y: 300, w: 560, h: 360, label: 'CCTV  //  CAM 03 FOOTAGE', code: 'PLACEHOLDER', mono: 0.85, contrast: 1.15,
      video: { loop: false, rate: 1, inPoint: 0, outPoint: 0, offset: 0, hold: true, autoplay: false, mute: true, volume: 0.6 },
      expand: { mode: 'box', factor: 2, box: { x: 790, y: 236, w: 1060, h: 682 }, dur: 0.7, ease: 'inOutCubic' },
      fx: { vhs: { on: true, amount: 0.5 } } });

    /* ---- end card ---- */
    var endScene = E('scene', { name: 'End card', startVisible: false, reveal: 'cascade', stagger: 0.25, introDelay: 0.3, transition: { type: 'dip', dur: 1.2, amount: 1, color: '#000000', ease: 'inOutCubic' } });
    var eTitle = E('text', { name: 'End line', parentId: endScene.id, space: 'screen', x: 360, y: 450, w: 1200, h: 110, text: 'CASE REMAINS OPEN', font: 'Barlow Condensed', size: 100, weight: 700, spacing: 0.1, align: 'center', anim: { in: { type: 'decode', dur: 1.2 }, out: { type: 'fade', dur: 0.6 } } });
    var eRule = E('shape', { name: 'End rule', parentId: endScene.id, space: 'screen', x: 810, y: 572, w: 300, h: 4, fill: '#b3261e', fillOpacity: 0.95, strokeOpacity: 0, brackets: false, anim: { in: { type: 'wipe', dur: 0.5 }, out: { type: 'fade', dur: 0.5 } } });
    var eNote = E('text', Object.assign({ name: 'End note', parentId: endScene.id, space: 'screen', x: 360, y: 598, w: 1200, h: 34, text: '{{case.number}}  ·  A FICTIONAL CROSSOVER  ·  ALL DATA PLACEHOLDER', size: 22, color: '#8a8273', spacing: 0.16, align: 'center', anim: { in: { type: 'type', dur: 0.9 }, out: { type: 'fade', dur: 0.5 } } }, mono));

    p.elements = [opening, oFrame, oKicker, oTitle, oTitle2, oRule, oNote,
      hud, frame, kicker, title, rule, sub, readout, disclaimer, callout, commsLayer, comms,
      mapScene, cluster, map, incident, witness, route, objective, building, pursuit, lastSeen, still, camLink, cctv,
      endScene, eTitle, eRule, eNote];
    var aim = function (name, target, pose, pad, dur) { var pr = P(name, pose, dur); pr.frame = target; pr.pad = pad; return pr; };
    p.camera.presets.push(aim('Objective focus', objective.id, { rx: 36, ry: -8, rz: 6, persp: 1400 }, 3.2, 1.6), aim('Surveillance close-up', still.id, { rx: 8, ry: -10, rz: 0, persp: 1700 }, 1.25, 1.4));

    /* ---- deck buttons (so the demo can also be performed live in Director mode) ---- */
    var A = function (a, target, extra) { return Object.assign({ id: U.uid('act'), a: a, target: target || null, delay: 0 }, extra || {}); };
    var inspect = { id: U.uid('cue'), label: 'SURVEILLANCE INSPECTION', key: 'KeyZ', color: '#9fb4bd', rev: 0, actions: [
      A('show', cctv.id),
      A('fx', objective.id, { p: { kind: 'highlight', amount: 0.9, color: '#d9a441' }, d: 2.4 }),
      A('fx', map.id, { p: { kind: 'dim', amount: 0.55 }, d: 6.5, delay: 0.2 }),
      A('camera', null, { p: { frame: objective.id, pad: 4 }, d: 1.6, delay: 0.3 }),
      A('xform', cctv.id, { p: { expand: true }, d: 0.7, delay: 0.8 }),
      A('fx', cctv.id, { p: { kind: 'highlight', amount: 0.8, color: '#9fb4bd' }, d: 3, delay: 1.4 }),
      A('video', cctv.id, { p: { cmd: 'play', src: 1 }, delay: 1.6 })
    ] };
    p.deck.cues = [
      { id: U.uid('cue'), label: 'COMMS · JANE', key: 'KeyC', color: '#d9c48f', actions: [A('show', comms.id), A('speaker', null, { p: { speaker: jane.id } })] },
      { id: U.uid('cue'), label: 'INCIDENT 01', key: 'KeyT', color: '#d63a2f', actions: [A('show', incident.id), A('show', witness.id, { delay: 0.6 })] },
      { id: U.uid('cue'), label: 'ROUTE', key: 'KeyA', color: '#d63a2f', actions: [A('show', route.id)] },
      { id: U.uid('cue'), label: 'OBJECTIVE FOCUS', key: 'KeyO', color: '#d9a441', actions: [A('show', objective.id), A('show', building.id, { delay: 0.4 }), A('focus', objective.id, { p: {}, delay: 0.6 })] },
      { id: U.uid('cue'), label: 'SURVEILLANCE', key: 'KeyE', color: '#9fb4bd', actions: [A('show', still.id), A('camera', null, { p: { frame: still.id, pad: 1.3 }, d: 1.2 })] },
      { id: U.uid('cue'), label: 'BACK TO MAP', key: 'KeyB', color: '#9fb4bd', actions: [A('hide', still.id), A('camera', null, { p: { preset: mapView.id }, d: 1.6 })] },
      { id: U.uid('cue'), label: 'CHO · PURSUIT', key: 'Shift+KeyC', color: '#9fcf8a', actions: [A('speaker', null, { p: { speaker: cho.id } }), A('status', null, { p: { speaker: cho.id, status: 'pursuit' } }), A('show', pursuit.id, { delay: 0.2 })] },
      { id: U.uid('cue'), label: 'SIGNAL LOST', key: 'KeyL', color: '#d0342c', actions: [A('status', null, { p: { speaker: dispatch.id, status: 'lost' } }), A('fx', null, { p: { kind: 'signal', amount: 0.85 }, d: 0.6 }), A('shake', null, { p: { amount: 8, freq: 11 }, d: 0.5 })] },
      inspect
    ];

    /* ---- the edited placeholder dialogue: one raw take, cut into its lines (knocks and pauses trimmed away) ---- */
    var trk = S.newTrack('narration', 'Dialogue (placeholder)');
    p.audio.tracks = [trk];
    var spkOf = [jane, lisbon, cho];
    var names = { 2.0: ['Dispatch 1', dispatch], 5.4: ['Jane 1', jane], 10.6: ['Lisbon 1', lisbon], 15.0: ['Jane 2', jane], 20.6: ['Cho', cho], 27.0: ['Jane 3', jane], 33.0: ['Lisbon 2', lisbon], 37.2: ['Dispatch 2', dispatch], 41.0: ['Jane 4', jane] };
    p.audio.clips = Demo.CASE_LINES.filter(function (l) { return l.kind !== 'junk'; }).map(function (l) {
      var nm = names[l.at] || ['Line', spkOf[l.voice]];
      return S.newClip({ trackId: trk.id, mediaId: Demo.CASE_AUDIO_ID, name: nm[0], start: l.at - 0.1, 'in': l.at - 0.1, out: l.at + l.dur + 0.12, speakerId: nm[1].id, fadeIn: 0.03, fadeOut: 0.06 });
    });

    /* ---- Take 1: the directed briefing (every time can be edited on the timeline) ---- */
    var D = 'demo', evs = [];
    var add = function (t, a, target, prm, d, e) { var x = ev(t, a, target, prm, d, e, D); evs.push(x); return x; };
    // opening
    add(0.3, 'fx', null, { kind: 'glitch', amount: 0.6 }, 0.5);
    add(1.9, 'show', commsLayer.id); add(1.9, 'show', comms.id); add(1.9, 'speaker', null, { speaker: dispatch.id });   // the relay comes in over the card
    add(4.4, 'hide', opening.id, null, 0.5);
    // map reveal, the interface cascades in
    add(4.5, 'show', hud.id);
    add(4.5, 'show', mapScene.id);
    add(4.5, 'camera', null, { preset: wide.id }, 0.01, 'linear');
    add(4.7, 'camera', null, { preset: mapView.id }, 2.6, 'inOutCubic');
    add(5.3, 'speaker', null, { speaker: jane.id });
    add(6.0, 'status', null, { speaker: jane.id, status: 'transmitting' });
    add(6.2, 'show', incident.id); add(6.9, 'show', witness.id);
    add(7.6, 'show', route.id);
    // camera keyframes along the route
    add(9.4, 'camera', null, { pose: { x: 820, y: 560, tz: 0, zoom: 1.15, rx: 36, ry: -10, rz: 5, persp: 1400 }, kf: true });
    add(11.6, 'camera', null, { pose: { x: 1060, y: 600, tz: 0, zoom: 1.2, rx: 38, ry: -4, rz: 2, persp: 1400 }, kf: true });
    add(10.5, 'speaker', null, { speaker: lisbon.id });
    // objective + focus
    add(12.2, 'show', objective.id); add(12.8, 'show', building.id);
    add(13.0, 'camera', null, { frame: objective.id, pad: 3.4 }, 1.6, 'inOutCubic');
    add(13.8, 'focus', objective.id, { fx: { dim: { on: true, amount: 0.5, color: '#000000' }, vignette: { on: true, amount: 0.5 }, glow: { color: '#d9a441' }, outline: { color: '#d9a441' } } }, 0.6);
    add(14.9, 'speaker', null, { speaker: jane.id });
    add(18.9, 'unfocus', null, {}, 0.5);
    // pursuit (Cho)
    add(20.5, 'speaker', null, { speaker: cho.id }); add(20.5, 'status', null, { speaker: cho.id, status: 'pursuit' });
    add(20.8, 'show', pursuit.id); add(22.5, 'show', lastSeen.id);
    add(21.0, 'camera', null, { frame: pursuit.id, pad: 2.5 }, 2.2, 'inOutCubic');
    add(23.9, 'hide', cluster.id, null, 0.5);
    // surveillance inspection (one deck button, as Director mode records it)
    var T = 24.6, batch = U.uid('b');
    inspect.actions.forEach(function (ac) {
      var x = ev(T + (ac.delay || 0), ac.a, ac.target, U.clone(ac.p || {}), ac.d != null ? ac.d : (ac.a === 'show' ? null : undefined), null, D);
      if (ac.a === 'xform') x.e = 'inOutCubic';
      x.batch = batch; x.cue = inspect.id; x.cueT = T; x.cueRev = 0;
      evs.push(x);
    });
    add(26.9, 'speaker', null, { speaker: jane.id });
    add(28.6, 'video', cctv.id, { cmd: 'freeze' });
    add(28.6, 'fx', cctv.id, { kind: 'glitch', amount: 0.5 }, 0.4);
    add(29.9, 'video', cctv.id, { cmd: 'play' });
    add(31.6, 'xform', cctv.id, { home: true }, 0.6, 'inOutCubic');
    add(32.4, 'hide', cctv.id);
    add(32.4, 'hide', pursuit.id); add(32.4, 'hide', lastSeen.id);
    // the still + connection + spotlight
    add(32.9, 'speaker', null, { speaker: lisbon.id });
    add(33.2, 'show', still.id); add(33.2, 'camera', null, { frame: still.id, pad: 1.3 }, 1.3, 'inOutCubic');
    add(34.2, 'show', camLink.id);
    add(34.8, 'focus', still.id, { fx: { spotlight: { on: true }, outline: { on: false } } }, 0.6);
    // dispatch: the signal drops (atmospheric effect 1)
    add(37.1, 'speaker', null, { speaker: dispatch.id });
    add(38.1, 'status', null, { speaker: dispatch.id, status: 'lost' });
    add(38.1, 'fx', null, { kind: 'signal', amount: 0.55 }, 0.5);
    add(38.2, 'shake', null, { amount: 8, freq: 11 }, 0.5);
    add(39.4, 'unfocus', null, {}, 0.5);
    add(39.6, 'hide', still.id); add(39.6, 'hide', camLink.id);
    // conclusion: pull back, tactical scan (atmospheric effect 2), status callout
    add(40.9, 'speaker', null, { speaker: jane.id });
    add(41.0, 'show', cluster.id, null, 0.6);
    add(41.2, 'camera', null, { preset: mapView.id }, 1.8, 'inOutCubic');
    add(43.0, 'fx', map.id, { kind: 'scan', amount: 0.8, color: '#9fb4bd' }, 1.8);
    add(45.6, 'camera', null, { preset: wide.id, kf: true });
    add(44.2, 'show', callout.id);
    // ending
    add(47.4, 'hide', comms.id); add(48.0, 'hide', commsLayer.id);
    add(48.2, 'hide', callout.id);
    add(48.6, 'hide', hud.id, null, 0.6);
    add(48.6, 'hide', mapScene.id);
    add(48.8, 'show', endScene.id);
    add(54.6, 'hide', endScene.id, null, 0.8);
    p.takes = [S.newTake('Take 1 — the Intruder case (demo)', evs), S.newTake('Take 2 — record yours')];
    p.activeTakeId = p.takes[0].id;
    return S.normalize(p);
  };

  /* which demo: '0.4' = the original 31 s demo, anything else = the 1.0 demo */
  Demo.which = function (which) {     // no choice given: the page's ?demo= parameter decides (index.html?demo=0.4)
    if (which == null) { try { which = new URLSearchParams(root.location.search).get('demo'); } catch (e) { which = null; } }
    return String(which || '') === '0.4' ? '0.4' : '1.0';
  };
  Demo.create = function (which) {
    if (Demo.which(which) === '0.4') return Demo.ensureMedia().then(function () { return Demo.build(); });
    return Demo.ensureCaseMedia().then(function () { return Demo.buildCase(); });
  };
  Demo.buildV04 = Demo.build;
})(window);
