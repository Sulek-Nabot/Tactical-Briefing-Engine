/* =============================================================================
   PROJECT DATA MODEL
   One briefing = one plain JSON object. Nothing case-specific lives in code.

   project
   ├─ settings      fps, length, background, quality, snapping, pre-roll
   ├─ case          title, number, subject ... (use {{case.title}} in any text)
   ├─ media         id -> {name, kind, mime, w, h, duration}   (the files themselves
   │                live in the browser database, keyed by the same id)
   ├─ audio         tracks (narration / music) + CLIPS. A clip is a window onto an
   │                imported file: source in/out + where it sits on the timeline.
   │                The file itself is never changed (non-destructive editing).
   ├─ speakers      communications profiles
   ├─ statuses      comms status badges (CONNECTED, SIGNAL LOST ...)
   ├─ camera        presets + start preset
   ├─ elements      flat list; a 'scene' is an element too. parentId builds the tree:
   │                scene > text / media / shape / map / comms / marker / arrow
   │                map   > marker / arrow / text / media / shape   (map coordinates)
   ├─ takes         director takes; each holds timeline events
   ├─ deck          custom control-deck buttons (cues / macros)
   └─ effects       atmosphere: grain, scanlines, vignette, flicker, grade
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util;
  var S = TBE.schema = {};

  S.FORMAT = 'tactical-briefing-engine';
  S.VERSION = 4;   // 2 = clip-based audio (phase 2), 3 = speaker looks, focus, outlines, connections (phases 3-5), 4 = groups, evidence control, effects, scene transitions, audio categories (phases 6-7). Older files are migrated on load.

  S.FONTS = [
    ['Barlow Condensed', 'Barlow Condensed (headings)'],
    ['Barlow', 'Barlow (body)'],
    ['IBM Plex Mono', 'IBM Plex Mono (data)'],
    ['VT323', 'VT323 (monitor / OSD)'],
    ['Special Elite', 'Special Elite (typewriter)'],
    ['Bebas Neue', 'Bebas Neue (display)']
  ];
  S.FONT_STACK = {
    'Barlow Condensed': '"Barlow Condensed", "Arial Narrow", sans-serif',
    'Barlow': 'Barlow, "Segoe UI", Arial, sans-serif',
    'IBM Plex Mono': '"IBM Plex Mono", Consolas, monospace',
    'VT323': 'VT323, Consolas, monospace',
    'Special Elite': '"Special Elite", "Courier New", monospace',
    'Bebas Neue': '"Bebas Neue", Impact, sans-serif'
  };

  /* ---------- camera presets (editable per project) ---------- */
  S.defaultCameraPresets = function () {
    var P = function (name, pose, dur) { return { id: U.uid('cam'), name: name, pose: Object.assign({ x: 960, y: 540, zoom: 1, rx: 0, ry: 0, rz: 0, persp: 1800 }, pose), dur: dur || 1.6, ease: 'inOutCubic' }; };
    return [
      P('Flat frontal', {}),
      P('Upper-right angle', { y: 560, zoom: 1.06, rx: 24, ry: -16, rz: -3, persp: 1600 }),
      P('Upper-left angle', { y: 560, zoom: 1.06, rx: 24, ry: 16, rz: 3, persp: 1600 }),
      P('Narrow 30° perspective', { y: 570, zoom: 1.12, rx: 30, persp: 2600 }),
      P('Lower-left angle', { y: 520, zoom: 1.06, rx: -18, ry: 14, rz: -2, persp: 1600 }),
      P('Lower-right angle', { y: 520, zoom: 1.06, rx: -18, ry: -14, rz: 2, persp: 1600 }),
      P('Dramatic diagonal', { y: 600, zoom: 1.28, rx: 48, ry: -8, rz: -24, persp: 1500 }, 2),
      P('Wide establishing', { y: 600, zoom: 0.82, rx: 38, ry: -6, rz: 5, persp: 1300 }, 2.4)
    ];
  };

  /* focus: default look of "focus on an element" (each focus event / deck action can override any part) */
  S.defaultFocus = function () {
    return {
      dur: 0.6,
      dim: { on: true, amount: 0.6, color: '#000000' },
      spotlight: { on: false, shape: 'ellipse', soft: 0.5 },
      blur: { on: false, amount: 4 },
      glow: { on: true, color: '#d9a441', size: 22 },
      outline: { on: true, color: '#d9a441', width: 3, dashed: false },
      vignette: { on: false, amount: 0.7 },
      camera: { on: false, pad: 1.8, dur: 1.2, ease: 'inOutCubic' },
      zoom: { on: false, amount: 1.08 },     // the focused element itself grows a little (around its centre)
      pad: 18
    };
  };

  S.defaultEffects = function () {
    return {
      enabled: true,
      grain: { on: true, amount: 0.3 },
      scanlines: { on: true, amount: 0.22 },
      vignette: { on: true, amount: 0.6 },
      flicker: { on: true, amount: 0.25 },
      grade: { on: true, brightness: 1, contrast: 1.06, saturation: 0.85, tint: '#3d5a66', tintAmount: 0.12 }
    };
  };

  /* ---------- animation choices per element type ---------- */
  S.ANIMS = {
    scene: { in: ['none', 'fade'], out: ['none', 'fade'] },
    text: { in: ['fade', 'type', 'decode', 'wipe', 'slide', 'none'], out: ['fade', 'wipe', 'slide', 'none'] },
    shape: { in: ['fade', 'open', 'wipe', 'none'], out: ['fade', 'close', 'wipe', 'none'] },
    media: { in: ['open', 'fade', 'wipe', 'glitch', 'none'], out: ['close', 'fade', 'wipe', 'glitch', 'none'] },
    map: { in: ['scan', 'fade', 'grid', 'none'], out: ['fade', 'scan', 'none'] },
    marker: { in: ['pop', 'draw', 'fade', 'blink', 'none'], out: ['fade', 'pop', 'blink', 'none'] },
    arrow: { in: ['draw', 'fade', 'none'], out: ['fade', 'undraw', 'none'] },
    comms: { in: ['open', 'fade', 'slide', 'none'], out: ['close', 'fade', 'slide', 'none'] },
    outline: { in: ['draw', 'fade', 'pop', 'blink', 'none'], out: ['fade', 'undraw', 'blink', 'none'] },
    link: { in: ['draw', 'fade', 'none'], out: ['fade', 'undraw', 'none'] }
  };
  S.ANIM_LABELS = {
    none: 'Instant', fade: 'Fade', type: 'Typewriter', decode: 'Decrypt (scramble)', wipe: 'Wipe', slide: 'Slide',
    open: 'Open (expand)', close: 'Close (collapse)', glitch: 'Glitch', scan: 'Scan reveal', grid: 'Grid first',
    pop: 'Pop', draw: 'Draw', blink: 'Blink', undraw: 'Un-draw'
  };

  /* ---------- element types: label, defaults ---------- */
  var BASE = {
    name: '', parentId: null, startVisible: true, locked: false, enabled: true,
    space: 'world', x: 0, y: 0, w: 400, h: 200, z: 0, rot: 0, scale: 1, opacity: 1,
    anim: { in: { type: 'fade', dur: 0.5 }, out: { type: 'fade', dur: 0.4 } },
    expand: { mode: 'scale', factor: 1.8, box: null, dur: 0.6, ease: 'inOutCubic' },   // what "Expand" does: 'scale' around its centre, 'center' (HUD: to the screen centre), 'box' (a box you set by dragging while expanded)
    groupId: null,           // member of a group element (the group gates visibility; parent / coordinates stay as they are)
    fx: {}                   // always-on element effects (see S.FX_KINDS), e.g. { vhs: { on: true, amount: 0.6 } }
  };
  /* ---------- effects (phase 6) ----------
     Used three ways: as always-on element effects (el.fx), as timed effect events (a: 'fx')
     on an element / group / scene / the whole picture, and as scene transitions. */
  S.FX_KINDS = [
    ['vhs', 'VHS interference'], ['glitch', 'Digital glitch'], ['signal', 'Signal interruption'], ['interference', 'Digital interference'],
    ['chroma', 'Chromatic separation'], ['crt', 'CRT distortion'], ['scanlines', 'Scan lines'], ['grain', 'Analog grain'],
    ['scan', 'Tactical scanning'], ['flicker', 'Light flicker'], ['light', 'Lighting variation'], ['warn', 'Warning flash'],
    ['glow', 'Soft glow'], ['highlight', 'Evidence highlight'], ['desat', 'Desaturation'], ['dim', 'Dimming'],
    ['dip', 'Dip to colour (fade)'], ['analog', 'Analog distortion'], ['zoom', 'Camera zoom punch'], ['whip', 'Camera whip move'], ['shake', 'Camera shake']
  ];
  S.FX_LABEL = {}; S.FX_KINDS.forEach(function (k) { S.FX_LABEL[k[0]] = k[1]; });
  S.FX_CAMERA = { zoom: 1, whip: 1, shake: 1 };                     // these move the camera (whole picture only)
  S.FX_ELEMENT = ['vhs', 'glitch', 'signal', 'chroma', 'crt', 'scanlines', 'grain', 'scan', 'flicker', 'light', 'warn', 'glow', 'highlight', 'desat', 'dim'];
  S.FX_DEFAULT_COLOR = { scan: '#9fb4bd', warn: '#d0342c', glow: '#e7e0cd', highlight: '#d9a441', dip: '#000000', signal: '#000000' };
  /* scene transitions: played as a whole-picture effect centred on the moment the scene appears */
  S.TRANSITIONS = [['none', 'Scene animation only'], ['cut', 'Instant cut'], ['dip', 'Fade (dip to colour)'], ['scan', 'Tactical scan'],
    ['interference', 'Digital interference'], ['signal', 'Brief signal loss'], ['zoom', 'Map zoom'], ['whip', 'Camera movement'], ['analog', 'Analog distortion']];
  S.TYPES = {
    scene: {
      label: 'Scene', icon: '▦',
      // reveal 'cascade': when the scene appears, each element in it that is "visible at start"
      // plays its own entry animation (staggered). 'together': the scene fades in as one block.
      defaults: { name: 'Scene', startVisible: false, persistent: false, reveal: 'cascade', stagger: 0.12, introDelay: 0.2,
        hold: 0,           // seconds: hide the scene automatically this long after it appears (0 = until hidden)
        transition: { type: 'none', dur: 0.6, amount: 0.8, color: '#000000', ease: 'inOutCubic' },
        anim: { in: { type: 'none', dur: 0 }, out: { type: 'fade', dur: 0.4 } } }
    },
    text: {
      label: 'Text', icon: 'T',
      defaults: {
        name: 'Text', w: 640, h: 70, text: 'NEW TEXT BLOCK', font: 'Barlow Condensed', size: 48, weight: 600,
        color: '#e7e0cd', align: 'left', valign: 'top', spacing: 0.04, lineHeight: 1.12, upper: true,
        bg: '#05080a', bgOpacity: 0, pad: 0, outline: 0, outlineColor: '#000000', glow: 0, glowColor: '#e7e0cd',
        anim: { in: { type: 'type', dur: 0.8 }, out: { type: 'fade', dur: 0.3 } }
      }
    },
    shape: {
      label: 'Frame / box', icon: '▭',
      defaults: {
        name: 'Frame', w: 600, h: 340, fill: '#070a0c', fillOpacity: 0.55, stroke: '#e7e0cd', strokeOpacity: 0.28, strokeWidth: 1,
        radius: 0, brackets: true, bracketColor: '#e7e0cd', bracketSize: 22, bracketWidth: 3,
        anim: { in: { type: 'open', dur: 0.5 }, out: { type: 'fade', dur: 0.3 } }
      }
    },
    media: {
      label: 'Image / video', icon: '▣',
      defaults: {
        name: 'Media panel', w: 640, h: 400, mediaId: null, fit: 'cover', focusX: 50, focusY: 50,
        frame: 'tactical', label: 'EVIDENCE', code: '', accent: '#b3261e', frameColor: '#e7e0cd',
        mono: 0.55, contrast: 1.1, brightness: 1, scan: true, timecode: true,
        video: { loop: true, rate: 1, inPoint: 0, outPoint: 0, offset: 0, hold: true,
          autoplay: true,        // false = stays on its first frame until a "Play footage" event
          mute: true, volume: 1  // sound of the video (control panel only - the stage window is always silent)
        },
        key: { on: false, color: '#00ff00', amount: 0.55, soft: 0.25, spill: 0.4 },   // chroma key (green / blue screen footage)
        bodyBg: true,           // dark panel background behind the picture (off = see-through for transparent footage)
        anim: { in: { type: 'open', dur: 0.7 }, out: { type: 'close', dur: 0.45 } }
      }
    },
    map: {
      label: 'Tactical map', icon: '▩',
      defaults: {
        name: 'Tactical map', w: 2400, h: 1500, mediaId: null,
        brightness: 0.85, contrast: 1.15, saturation: 0.4, tint: '#1d3b48', tintOpacity: 0.28,
        grid: { on: true, size: 150, color: '#9fb4bd', opacity: 0.16, labels: true },
        anim: { in: { type: 'scan', dur: 1.4 }, out: { type: 'fade', dur: 0.6 } }
      }
    },
    marker: {
      label: 'Marker / circle', icon: '◎',
      defaults: {
        name: 'Marker', w: 0, h: 0, shape: 'circle', radius: 60, color: '#d63a2f', strokeWidth: 4, fillOpacity: 0.12,
        glow: 0.6, pulse: { on: true, speed: 0.7, intensity: 0.7 }, label: 'MARKER', labelPos: 'right', labelSize: 30, number: 1,
        anim: { in: { type: 'pop', dur: 0.5 }, out: { type: 'fade', dur: 0.35 } }
      }
    },
    arrow: {
      label: 'Arrow / route', icon: '↗',
      defaults: {
        name: 'Arrow', w: 0, h: 0, points: [[200, 300], [600, 220], [900, 420]], curve: 0.6,
        color: '#d63a2f', width: 6, dash: 'solid', head: 'triangle', headSize: 28, tail: 'dot', headStart: false, glow: 0.5,
        pulses: { on: true, count: 3, speed: 0.3, size: 7 },
        anim: { in: { type: 'draw', dur: 1.6 }, out: { type: 'fade', dur: 0.4 } }
      }
    },
    comms: {
      label: 'Communications panel', icon: '☎',
      defaults: {
        name: 'Communications', space: 'screen', x: 60, y: 770, w: 660, h: 250, layout: 'expanded', speakers: [],
        title: 'COMMS', channel: 'CH-04 // SECURE', accent: '#b3261e', bgOpacity: 0.74,
        showPortrait: true, showWave: true, showStatus: true, showRoster: true,
        showName: true, showRole: true, showMeta: true, showBadge: true, showActivity: true,
        kicker: 'ACTIVE SPEAKER', footer: 'RECEIVING COMMUNICATIONS…',
        textColor: '#e7e0cd', bgColor: '#06090b', borderColor: '#e7e0cd', nameFont: 'Barlow Condensed', nameScale: 1, sizeAnchor: 'bl',
        transition: { type: 'none', dur: 0.45, decode: true, flash: true, morph: true, statusAnim: true, statusDur: 0.6 },
        wave: { style: 'line', sensitivity: 1.4, gate: 0.06, smooth: 2, decay: 0.22, thickness: 2.5, height: 0.85, glow: 0.6,
          colorMode: 'speaker', color: '#e7e0cd', color2: '#ffffff', bars: 28, peakHold: 0.6 },
        anim: { in: { type: 'open', dur: 0.6 }, out: { type: 'close', dur: 0.4 } }
      }
    },
    outline: {
      label: 'Objective outline', icon: '⬚',
      // rect / ellipse / brackets use the box; 'poly' points are 0..1 of the box, so the
      // whole outline moves, resizes and rotates as one and every corner stays editable
      defaults: {
        name: 'Outline', w: 360, h: 240, shape: 'rect', points: [[0.1, 0], [0.9, 0.08], [1, 0.75], [0.45, 1], [0, 0.7]],
        color: '#d9a441', width: 4, dash: 'solid', radius: 0, fillOpacity: 0.06, glow: 0.5,
        pulse: { on: false, speed: 0.8, intensity: 0.6 }, label: 'OBJECTIVE', labelPos: 'top', labelSize: 28,
        anim: { in: { type: 'draw', dur: 0.9 }, out: { type: 'fade', dur: 0.35 } }
      }
    },
    link: {
      label: 'Connection', icon: '⤳',
      // from / to: { id: element it is attached to (or null), x, y: free point in world px, anchor }
      defaults: {
        name: 'Connection', space: 'screen', w: 0, h: 0,
        from: { id: null, x: 700, y: 420, anchor: 'auto' }, to: { id: null, x: 1200, y: 620, anchor: 'auto' },
        color: '#e7e0cd', width: 3, dash: 'dashed', curve: 0.2, head: 'end', headSize: 18, glow: 0.4, endDots: true,
        label: '', labelSize: 22, hideWithEnds: true, pulses: { on: false, count: 2, speed: 0.4, size: 5 },
        anim: { in: { type: 'draw', dur: 0.9 }, out: { type: 'fade', dur: 0.3 } }
      }
    }
  };
  /* group: no picture of its own. Members keep their parent (scene or map), coordinates and ids and
     point to the group with el.groupId. The group's own show / hide / opacity multiply its members. */
  S.TYPES.group = { label: 'Group', icon: '⧉', defaults: { name: 'Group', space: 'world', w: 0, h: 0, anim: { in: { type: 'fade', dur: 0.4 }, out: { type: 'fade', dur: 0.3 } } } };
  S.ANIMS.group = { in: ['fade', 'none'], out: ['fade', 'none'] };
  S.ADDABLE = ['text', 'media', 'shape', 'map', 'marker', 'arrow', 'outline', 'link', 'comms'];

  /* communications layouts: picking one also applies a sensible size + waveform style */
  S.COMMS_LAYOUTS = [
    ['expanded', 'Expanded (portrait, details, roster)'], ['compact', 'Compact bar'], ['horizontal', 'Horizontal strip'],
    ['vertical', 'Vertical card'], ['minimal', 'Minimal (name + level)'], ['tactical', 'Tactical / intelligence']
  ];
  S.COMMS_PRESETS = {
    expanded: { w: 680, h: 262, wave: { style: 'line' } },
    compact: { w: 620, h: 150, wave: { style: 'bars' } },
    horizontal: { w: 1180, h: 176, wave: { style: 'scope' } },
    vertical: { w: 340, h: 600, wave: { style: 'bars' } },
    minimal: { w: 560, h: 92, wave: { style: 'level' } },
    tactical: { w: 960, h: 330, wave: { style: 'level' } }
  };
  S.WAVE_STYLES = [
    ['level', 'Level bar (tactical meter + peak tick)'], ['scope', 'Scope (the real recorded waveform)'],
    ['bars', 'Bars (recent loudness history)'], ['spectrum', 'Frequency bars'], ['line', 'Signal line (stylised from the real frequency bands)']
  ];

  /* comms status badges (editable per project in the Speakers tab) */
  S.defaultStatuses = function () {
    return [
      { id: 'connected', label: 'CONNECTED', color: '#7fae6e', indicator: 'dot', effect: 'none' },
      { id: 'transmitting', label: 'TRANSMITTING', color: '#e0a030', indicator: 'pulse', effect: 'none' },
      { id: 'receiving', label: 'RECEIVING', color: '#6ea8ff', indicator: 'blink', effect: 'none' },
      { id: 'standby', label: 'STANDBY', color: '#a59d8e', indicator: 'dot', effect: 'none' },
      { id: 'lost', label: 'SIGNAL LOST', color: '#d0342c', indicator: 'blink', effect: 'static' },
      { id: 'unknown', label: 'UNKNOWN', color: '#776f63', indicator: 'none', effect: 'none' }
    ];
  };
  S.STATUS_INDICATORS = [['dot', 'Steady dot'], ['blink', 'Blinking dot'], ['pulse', 'Pulse (follows the audio)'], ['bars', 'Signal bars'], ['none', 'Text only']];
  S.MAP_CHILD_TYPES = ['marker', 'arrow', 'text', 'media', 'shape', 'outline'];
  S.POINT_TYPES = ['marker'];                 // positioned by their centre
  S.PATH_TYPES = ['arrow'];                   // positioned by their points

  S.newElement = function (type, over) {
    var def = S.TYPES[type];
    if (!def) throw new Error('Unknown element type: ' + type);
    var el = U.clone(BASE);
    if (type === 'scene') { el = { name: '', parentId: null, startVisible: false, locked: false, enabled: true, anim: U.clone(BASE.anim) }; }
    Object.assign(el, U.clone(def.defaults));
    if (def.defaults.anim) el.anim = U.clone(def.defaults.anim);
    el.id = U.uid(type === 'scene' ? 'scn' : 'el');
    el.type = type;
    if (over) Object.keys(over).forEach(function (k) {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && el[k] && typeof el[k] === 'object') el[k] = Object.assign(el[k], U.clone(over[k]));
      else el[k] = U.clone(over[k]);
    });
    return el;
  };

  S.newSpeaker = function (over) {
    return Object.assign({
      id: U.uid('spk'), name: 'NEW SPEAKER', role: 'ROLE', portraitMediaId: null, idCode: 'ID-0000', status: '',
      state: 'auto', channel: 'CH-04', callsign: 'CALLSIGN', color: '#d9cfb4', waveColor: '#e7e0cd',
      look: {}          // communications overrides; a missing key = use the panel's (global) setting
    }, over || {});
  };

  S.newTake = function (name, events) { return { id: U.uid('take'), name: name || 'Take', created: new Date().toISOString(), events: events || [] }; };

  S.newEvent = function (t, a, target, p, d, e, src) {
    var ev = { id: U.uid('ev'), t: Math.max(0, t), a: a, target: target || null, p: p || {}, src: src || 'manual' };
    if (d != null) ev.d = d;
    if (e) ev.e = e;
    return ev;
  };

  S.newProject = function (name) {
    var presets = S.defaultCameraPresets();
    var scene = S.newElement('scene', { name: 'Scene 1', startVisible: true });
    var take = S.newTake('Take 1');
    var now = new Date().toISOString();
    return S.normalize({
      format: S.FORMAT, version: S.VERSION, id: U.uid('prj'), name: name || 'New briefing', created: now, modified: now,
      settings: {}, case: {}, media: {}, audio: {}, speakers: [], statuses: S.defaultStatuses(),
      camera: { presets: presets, start: presets[0].id },
      elements: [scene], takes: [take], activeTakeId: take.id, deck: { cues: [] }, effects: S.defaultEffects()
    });
  };

  var SETTINGS_DEFAULTS = { fps: 30, duration: 30, background: 'black', bgColor: '#05070a', quality: 'high', snap: true, preroll: 0,
    chromaColor: '#00ff00',    // background of the chroma-key stage mode
    chromaSafe: true,          // chroma mode: no glows / soft shadows (they key badly)
    flashSafe: true,           // 1.0: random flashes change at most 6x per second (never more than 3 flashes / s)
    // 1.1: res = output height (1080 / 1440 / 2160) of PNG frames and the exact stage; fps = output frame rate
    export: { start: 0, end: 0, fps: 30, res: 1080, bg: 'stage', leadIn: 2, afterEnd: 'hold', flash: false, folder: true } };
  var CASE_DEFAULTS = { title: 'NEW BRIEFING', number: 'CASE-0001', subject: 'UNKNOWN SUBJECT', date: '', location: '', threat: 'UNKNOWN', status: 'OPEN', notes: '' };
  var AUDIO_DEFAULTS = {
    tracks: [], clips: [], volume: 1,
    crossfade: 0,              // seconds; automatic crossfade where two clips on one track touch (0 = off)
    speakerMode: 'manual',     // 'manual' = speaker events only | 'clips' = the playing clip's speaker wins
    mutedWave: 'inactive',     // comms waveform for muted clips: 'inactive' or 'signal' (still reacts)
    rippleEvents: true,        // ripple delete also moves recorded actions (all takes)
    rippleScope: 'all',        // 'all' narration tracks | 'track' only
    music: { enabled: false, volume: 0.35, muteInPanel: false },
    // audio categories: on = played and exported, vol = level, muteHere = silent in this panel only.
    // None of them changes the comms waveform (it always reads the analysed recordings).
    cats: { narration: { on: true, vol: 1, muteHere: false }, dialogue: { on: true, vol: 1, muteHere: false }, video: { on: true, vol: 1, muteHere: false } }
  };
  S.TRACK_DEFAULTS = { kind: 'narration', role: 'narration', name: 'Narration', gain: 1, muted: false, locked: false };   // role: 'narration' | 'dialogue' (narration tracks only)
  S.CLIP_DEFAULTS = { trackId: null, mediaId: null, name: '', start: 0, 'in': 0, out: null, gain: 1, fadeIn: 0, fadeOut: 0,
    muted: false, locked: false, speakerId: null, loop: false, len: null, phase: 0 };
  S.newTrack = function (kind, name) { return Object.assign({ id: U.uid('trk') }, S.TRACK_DEFAULTS, { kind: kind || 'narration', role: kind === 'music' ? 'music' : 'narration', name: name || (kind === 'music' ? 'Music' : 'Narration') }); };
  S.newClip = function (over) { return Object.assign({ id: U.uid('clip') }, U.clone(S.CLIP_DEFAULTS), over || {}); };

  /* phase 1 stored one file per track ({mediaId, offset, gain, speakerId}).
     Turn each into a track + one clip that plays exactly the same audio. */
  function migrateAudio(p) {
    var a = p.audio, tracks = [], clips = Array.isArray(a.clips) ? a.clips : [];
    (Array.isArray(a.tracks) ? a.tracks : []).forEach(function (t) {
      if (!t) return;
      if (t.mediaId) {
        var tr = Object.assign({ id: t.id || U.uid('trk') }, S.TRACK_DEFAULTS, { name: t.name || 'Narration', muted: !!t.muted, gain: t.gain == null ? 1 : t.gain });
        var off = +t.offset || 0, dur = (p.media[t.mediaId] || {}).duration || 0;
        clips.push(S.newClip({ trackId: tr.id, mediaId: t.mediaId, name: t.name || 'Narration', start: Math.max(0, off), 'in': Math.max(0, -off), out: dur > 0 ? dur : null, speakerId: t.speakerId || null }));
        tracks.push(tr);
      } else tracks.push(t);
    });
    if (a.music && a.music.mediaId) {          // (phase 1 had the field but no UI)
      var mt = S.newTrack('music');
      tracks.push(mt);
      clips.push(S.newClip({ trackId: mt.id, mediaId: a.music.mediaId, name: 'Music', loop: a.music.loop !== false, fadeIn: a.music.fadeIn || 0, fadeOut: a.music.fadeOut || 0 }));
      a.music.mediaId = null;
    }
    a.tracks = tracks; a.clips = clips;
  }

  /* Fill in anything missing and repair broken references, so older or
     hand-edited project files still open. Mutates and returns the project. */
  S.normalize = function (p) {
    if (!p || typeof p !== 'object') throw new Error('Not a project file.');
    if (p.format && p.format !== S.FORMAT) throw new Error('This file is not a Tactical Briefing Engine project.');
    p.format = S.FORMAT;
    if (!p.version) p.version = 1;
    var report = S.lastReport = { from: p.version, missing: [] };   // what the import had to repair (shown to the user)
    if (p.version > S.VERSION) TBE.log('warn', 'This project was saved by a newer version of the engine. Some settings may be ignored.');
    p.version = S.VERSION;
    p.id = p.id || U.uid('prj');
    p.name = p.name || 'Untitled briefing';
    p.settings = U.fill(p.settings || {}, SETTINGS_DEFAULTS);
    // timeline frame grid (snapping, timecodes, recorded presses): 30 fps, or 60 fps since 1.1. Events are stored
    // in seconds, so the grid never moves anything. Anything else (older files, damage) becomes 30.
    p.settings.fps = +p.settings.fps === 60 ? 60 : 30;
    if (!p.settings.export || typeof p.settings.export !== 'object') p.settings.export = U.clone(SETTINGS_DEFAULTS.export);
    if (TBE.RESOLUTIONS && TBE.RESOLUTIONS.indexOf(+p.settings.export.res) < 0) p.settings.export.res = 1080;
    else p.settings.export.res = +p.settings.export.res;
    p.case = U.fill(p.case || {}, CASE_DEFAULTS);
    p.media = p.media || {};
    p.audio = U.fill(p.audio || {}, AUDIO_DEFAULTS);
    ['narration', 'dialogue', 'video'].forEach(function (k) { p.audio.cats[k] = U.fill(p.audio.cats[k] && typeof p.audio.cats[k] === 'object' ? p.audio.cats[k] : {}, AUDIO_DEFAULTS.cats[k]); });
    migrateAudio(p);
    var tids = {};
    p.audio.tracks = p.audio.tracks.filter(function (t) { return t && typeof t === 'object'; }).map(function (t) {
      U.fill(t, S.TRACK_DEFAULTS); if (!t.id || tids[t.id]) t.id = U.uid('trk');
      if (t.kind !== 'music') t.kind = 'narration';
      if (t.kind === 'music' || t.role !== 'dialogue') t.role = t.kind === 'music' ? 'music' : 'narration';
      tids[t.id] = t; return t;
    });
    var cids = {};
    p.audio.clips = p.audio.clips.filter(function (c) {
      if (c && c.mediaId && !p.media[c.mediaId]) report.missing.push({ what: 'audio clip', name: c.name || c.mediaId, mediaId: c.mediaId });
      return c && c.mediaId && p.media[c.mediaId];
    }).map(function (c) {
      U.fill(c, S.CLIP_DEFAULTS); if (!c.id || cids[c.id]) c.id = U.uid('clip');
      cids[c.id] = true;
      ['start', 'in', 'gain', 'fadeIn', 'fadeOut'].forEach(function (k) { c[k] = isFinite(+c[k]) ? +c[k] : S.CLIP_DEFAULTS[k]; });
      c.start = Math.max(0, c.start); c['in'] = Math.max(0, c['in']); c.fadeIn = Math.max(0, c.fadeIn); c.fadeOut = Math.max(0, c.fadeOut);
      if (c.out != null && !(isFinite(+c.out) && +c.out > c['in'])) c.out = null; else if (c.out != null) c.out = +c.out;
      if (!tids[c.trackId]) {                 // orphaned clip: put it on the first track of the right kind
        var kind = (p.media[c.mediaId].kind === 'audio' && c.loop) ? 'music' : 'narration';
        var tr = p.audio.tracks.filter(function (t) { return t.kind === kind; })[0];
        if (!tr) { tr = S.newTrack(kind); p.audio.tracks.push(tr); tids[tr.id] = tr; }
        c.trackId = tr.id;
      }
      if (tids[c.trackId].kind !== 'music') { c.loop = false; c.len = null; c.phase = 0; }
      if (!c.name) c.name = (p.media[c.mediaId].name || 'clip').replace(/\.[^.]+$/, '');
      return c;
    });
    if (p.audio.speakerMode !== 'clips') p.audio.speakerMode = 'manual';
    p.speakers = (p.speakers || []).map(function (s) {
      var sp = Object.assign(S.newSpeaker(), s);
      if (!sp.look || typeof sp.look !== 'object' || Array.isArray(sp.look)) sp.look = {};
      if (!s.state) {                             // phase 1 had free status text only
        var known = { STANDBY: 'standby', CONNECTED: 'connected', TRANSMITTING: 'transmitting', RECEIVING: 'receiving', 'SIGNAL LOST': 'lost', UNKNOWN: 'unknown' }[String(s.status || '').toUpperCase()];
        sp.state = known || 'auto';
      }
      return sp;
    });
    if (!Array.isArray(p.statuses) || !p.statuses.length) p.statuses = S.defaultStatuses();
    p.statuses.forEach(function (st) { U.fill(st, { id: U.uid('st'), label: 'STATUS', color: '#a59d8e', indicator: 'dot', effect: 'none' }); });
    p.camera = p.camera || {};
    if (!Array.isArray(p.camera.presets) || !p.camera.presets.length) p.camera.presets = S.defaultCameraPresets();
    p.camera.presets.forEach(function (c) {
      c.id = c.id || U.uid('cam'); c.name = c.name || 'Camera';
      c.pose = TBE.camera ? TBE.camera.normalize(c.pose) : c.pose;
      if (c.dur == null) c.dur = 1.6; if (!c.ease) c.ease = 'inOutCubic';
    });
    if (!p.camera.presets.some(function (c) { return c.id === p.camera.start; })) p.camera.start = p.camera.presets[0].id;
    p.effects = U.fill(p.effects || {}, S.defaultEffects());
    p.focus = U.fill(p.focus && typeof p.focus === 'object' ? p.focus : {}, S.defaultFocus());

    /* elements */
    var list = Array.isArray(p.elements) ? p.elements : [];
    var ids = {};
    list = list.filter(function (el) { return el && S.TYPES[el.type]; });
    list.forEach(function (el) {
      if (!el.id || ids[el.id]) el.id = U.uid(el.type === 'scene' ? 'scn' : 'el');
      ids[el.id] = el;
      var tpl = S.newElement(el.type);
      delete tpl.id;
      U.fill(el, tpl);
      if (!el.name) el.name = S.TYPES[el.type].label;
    });
    if (!list.some(function (el) { return el.type === 'scene'; })) list.unshift(S.newElement('scene', { name: 'Scene 1', startVisible: true }));
    p.camera.presets.forEach(function (c) { if (c.frame && !ids[c.frame]) delete c.frame; });   // preset aimed at a deleted element -> fixed view
    var firstScene = list.filter(function (el) { return el.type === 'scene'; })[0];
    list.forEach(function (el) {
      if (el.type === 'scene') { el.parentId = null; return; }
      var parent = ids[el.parentId];
      var ok = parent && (parent.type === 'scene' || (parent.type === 'map' && S.MAP_CHILD_TYPES.indexOf(el.type) >= 0));
      if (!ok) el.parentId = firstScene.id;
      if (el.type === 'arrow' && (!Array.isArray(el.points) || el.points.length < 2)) el.points = [[0, 0], [300, 0]];
      if (el.type === 'outline' && (!Array.isArray(el.points) || el.points.length < 3)) el.points = S.TYPES.outline.defaults.points.map(function (q) { return q.slice(); });
      if (el.type === 'link') { ['from', 'to'].forEach(function (k) { el[k] = U.fill(el[k] && typeof el[k] === 'object' ? el[k] : {}, { id: null, x: 0, y: 0, anchor: 'auto' }); if (el[k].id && !ids[el[k].id]) el[k].id = null; }); if (el.parentId && ids[el.parentId] && ids[el.parentId].type === 'map') el.parentId = null; }
    });
    list.forEach(function (el) {
      if (el.fx == null || typeof el.fx !== 'object' || Array.isArray(el.fx)) el.fx = {};
      if (el.groupId) { var g = ids[el.groupId]; if (!g || g.type !== 'group' || g === el || el.type === 'scene' || el.type === 'group') el.groupId = null; }
      if ((el.type === 'media' || el.type === 'map') && el.mediaId && !p.media[el.mediaId]) report.missing.push({ what: S.TYPES[el.type].label.toLowerCase(), name: el.name, mediaId: el.mediaId });
    });
    p.elements = list;

    /* takes & events */
    if (!Array.isArray(p.takes) || !p.takes.length) p.takes = [S.newTake('Take 1')];
    p.takes.forEach(function (tk) {
      tk.id = tk.id || U.uid('take'); tk.name = tk.name || 'Take';
      tk.events = (tk.events || []).filter(function (ev) { return ev && typeof ev.t === 'number' && isFinite(ev.t) && ev.a; });
      tk.events.forEach(function (ev) { ev.id = ev.id || U.uid('ev'); ev.p = ev.p || {}; if (ev.t < 0) ev.t = 0; });
    });
    if (!p.takes.some(function (t) { return t.id === p.activeTakeId; })) p.activeTakeId = p.takes[0].id;
    p.deck = p.deck || {};
    p.deck.cues = (p.deck.cues || []).map(function (c) {
      return U.fill(c, { id: U.uid('cue'), label: 'CUE', key: '', color: '#b3261e', actions: [] });
    });
    return p;
  };

  /* replace media ids everywhere in a project: map = { oldId: newId } (used when an import must not overwrite a different file) */
  S.remapMedia = function (p, map) {
    var r = function (id) { return id && map[id] ? map[id] : id; };
    Object.keys(map).forEach(function (o) { if (p.media[o]) { var m = p.media[o]; delete p.media[o]; m.id = map[o]; p.media[map[o]] = m; } });
    (p.elements || []).forEach(function (el) { if (el.mediaId) el.mediaId = r(el.mediaId); });
    (p.speakers || []).forEach(function (sp) { if (sp.portraitMediaId) sp.portraitMediaId = r(sp.portraitMediaId); });
    if (p.audio) { (p.audio.clips || []).forEach(function (c) { c.mediaId = r(c.mediaId); }); (p.audio.tracks || []).forEach(function (t) { if (t.mediaId) t.mediaId = r(t.mediaId); }); if (p.audio.music && p.audio.music.mediaId) p.audio.music.mediaId = r(p.audio.music.mediaId); }
    return p;
  };

  /* ---------- tree helpers ---------- */
  S.index = function (p) { var m = {}; p.elements.forEach(function (el) { m[el.id] = el; }); return m; };
  S.scenes = function (p) { return p.elements.filter(function (el) { return el.type === 'scene'; }); };
  S.children = function (p, parentId) { return p.elements.filter(function (el) { return el.parentId === parentId; }); };
  S.find = function (p, id) { for (var i = 0; i < p.elements.length; i++) if (p.elements[i].id === id) return p.elements[i]; return null; };
  S.ancestors = function (p, el, idx) {
    idx = idx || S.index(p);
    var out = [], cur = el && idx[el.parentId], guard = 0;
    while (cur && guard++ < 20) { out.push(cur); cur = idx[cur.parentId]; }
    return out;
  };
  S.sceneOf = function (p, el, idx) {
    if (!el) return null;
    if (el.type === 'scene') return el;
    var a = S.ancestors(p, el, idx);
    return a.length ? a[a.length - 1] : null;
  };
  S.descendants = function (p, id) {
    var out = [], stack = [id];
    while (stack.length) {
      var cur = stack.pop();
      p.elements.forEach(function (el) { if (el.parentId === cur) { out.push(el); stack.push(el.id); } });
    }
    return out;
  };
  S.activeTake = function (p) { return p.takes.filter(function (t) { return t.id === p.activeTakeId; })[0] || p.takes[0]; };
  /* narration clips extend the timeline; music never does (it fits around the briefing) */
  S.timelineLength = function (p) {
    var len = p.settings.duration || 30;
    if (TBE.clips) TBE.clips.narration(p).forEach(function (c) { len = Math.max(len, TBE.clips.end(p, c)); });
    S.activeTake(p).events.forEach(function (ev) { len = Math.max(len, ev.t + (ev.d || 0) + 0.5); });
    return Math.ceil(len * 30) / 30;
  };
  /* the {{case.field}} placeholders inside text */
  S.resolveText = function (p, text) {
    return String(text == null ? '' : text).replace(/\{\{\s*case\.(\w+)\s*\}\}/g, function (_, k) { return p.case && p.case[k] != null ? p.case[k] : ''; });
  };
  S.mediaKindsFor = function (el) { return el.type === 'map' ? ['image'] : el.type === 'media' ? ['image', 'video'] : ['image']; };
})(window);
