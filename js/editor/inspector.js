/* =============================================================================
   PROPERTIES PANEL (right)
   Shows the settings of whatever is selected: an element, a scene, timeline
   events, a speaker, a deck button (cue), a camera preset, a media file -
   or the project itself when nothing is selected.
   Fields are described as data ({k: path, l: label, t: type}), so adding a
   new property later is one line.
   ============================================================================= */
(function (root) {
  'use strict';
  var TBE = root.TBE, U = TBE.util, S = TBE.schema, h = U.h;

  var RANGE = function (k, l, min, max, step, extra) { return Object.assign({ k: k, l: l, t: 'range', min: min == null ? 0 : min, max: max == null ? 1 : max, step: step || 0.01 }, extra || {}); };
  var ANIM_O = function (dir) { return function (el) { return (S.ANIMS[el.type] || S.ANIMS.text)[dir].map(function (a) { return [a, S.ANIM_LABELS[a] || a]; }); }; };
  var BOXED = function (el) { return S.POINT_TYPES.indexOf(el.type) < 0 && S.PATH_TYPES.indexOf(el.type) < 0 && el.type !== 'link'; };
  var isVideo = function (el, app) { var m = app.store.project.media[el.mediaId]; return !!(m && m.kind === 'video'); };
  var inMap = function (el, app) { var par = S.find(app.store.project, el.parentId); return !!(par && par.type === 'map'); };

  var F = {};
  F.common = [
    { g: 'General' },
    { k: 'name', l: 'Name', t: 'text' },
    { k: 'startVisible', l: 'Appears with its scene', t: 'bool', rerender: true, tip: 'On: appears automatically when its scene appears, with its entry animation. Off: stays hidden until a deck button or timeline event shows it.' },
    { k: 'enabled', l: 'Enabled', t: 'bool', tip: 'Off: never drawn. All settings are kept.' },
    { k: 'locked', l: 'Locked', t: 'bool', tip: 'Locked elements cannot be clicked or dragged in the preview (select them in the Scenes tab).' },
    { k: 'space', l: 'Placement', t: 'select', rerender: true, o: [['world', 'World - moves with the camera'], ['screen', 'Screen - fixed overlay (HUD)']], when: function (el, app) { return !inMap(el, app) && el.type !== 'link'; },
      tip: 'World elements live on the briefing board and are filmed by the camera. Screen elements stay fixed on top (titles, comms panel).' },
    { g: 'Position & size', when: function (el) { return el.type !== 'arrow'; } },
    { k: 'x', l: 'X', t: 'num', when: function (el) { return el.type !== 'arrow'; }, tip: 'Pixels. Inside a map: map image pixels (0 = left edge of the map).' },
    { k: 'y', l: 'Y', t: 'num', when: function (el) { return el.type !== 'arrow'; } },
    { k: 'w', l: 'Width', t: 'num', min: 1, when: BOXED }, { k: 'h', l: 'Height', t: 'num', min: 1, when: BOXED },
    { k: 'lockAspect', l: 'Keep proportions', t: 'bool', when: function (el) { return BOXED(el) && el.type !== 'map'; }, tip: 'Resize handles keep the width : height ratio (or hold Shift while dragging). Alt = resize from the centre.' },
    { note: 'Map width / height = the picture size in map pixels (the coordinate space of its markers and routes). Dragging a handle in the preview changes Scale instead, so annotations stay on the same spot of the picture.', when: function (el) { return el.type === 'map'; } },
    { k: 'z', l: 'Depth (Z)', t: 'num', step: 5, when: function (el, app) { return BOXED(el) && el.space === 'world' && !inMap(el, app); }, tip: 'Positive values float the element towards the camera, giving real parallax when the camera tilts.' },
    { k: 'rot', l: 'Rotation °', t: 'num', when: BOXED },
    { k: 'scale', l: 'Scale', t: 'num', step: 0.05, min: 0.05, when: function (el) { return el.type !== 'arrow'; } },
    RANGE('opacity', 'Opacity'),
    { g: 'Entry & exit animation' },
    { k: 'anim.in.type', l: 'Entry', t: 'select', o: ANIM_O('in') }, { k: 'anim.in.dur', l: 'Entry length (s)', t: 'num', step: 0.05, min: 0 },
    { k: 'anim.out.type', l: 'Exit', t: 'select', o: ANIM_O('out') }, { k: 'anim.out.dur', l: 'Exit length (s)', t: 'num', step: 0.05, min: 0 }
  ];
  F.text = [
    { g: 'Text' },
    { k: 'text', l: 'Text', t: 'textarea', wide: true, tip: 'Case details can be inserted: {{case.title}} {{case.number}} {{case.subject}} {{case.date}} {{case.location}} {{case.threat}} {{case.status}}' },
    { k: 'font', l: 'Font', t: 'select', o: S.FONTS }, { k: 'size', l: 'Size (px)', t: 'num', min: 6 },
    { k: 'weight', l: 'Weight', t: 'select', o: [[400, 'Regular'], [500, 'Medium'], [600, 'Semi-bold'], [700, 'Bold']] },
    { k: 'color', l: 'Colour', t: 'color' },
    { k: 'align', l: 'Align', t: 'select', o: [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] },
    { k: 'valign', l: 'Vertical', t: 'select', o: [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] },
    { k: 'spacing', l: 'Letter spacing (em)', t: 'num', step: 0.01 }, { k: 'lineHeight', l: 'Line height', t: 'num', step: 0.05, min: 0.5 },
    { k: 'upper', l: 'UPPERCASE', t: 'bool' },
    { g: 'Text box' },
    { k: 'bg', l: 'Background', t: 'color' }, RANGE('bgOpacity', 'Background opacity'), { k: 'pad', l: 'Padding (px)', t: 'num', min: 0 },
    { k: 'outline', l: 'Outline (px)', t: 'num', min: 0, step: 0.5 }, { k: 'outlineColor', l: 'Outline colour', t: 'color' },
    RANGE('glow', 'Glow'), { k: 'glowColor', l: 'Glow colour', t: 'color' }
  ];
  F.shape = [
    { g: 'Frame / box' },
    { k: 'fill', l: 'Fill', t: 'color' }, RANGE('fillOpacity', 'Fill opacity'),
    { k: 'stroke', l: 'Border', t: 'color' }, RANGE('strokeOpacity', 'Border opacity'), { k: 'strokeWidth', l: 'Border (px)', t: 'num', min: 0 },
    { k: 'radius', l: 'Corner radius', t: 'num', min: 0 },
    { k: 'brackets', l: 'Corner brackets', t: 'bool' }, { k: 'bracketColor', l: 'Bracket colour', t: 'color' },
    { k: 'bracketSize', l: 'Bracket size', t: 'num', min: 2 }, { k: 'bracketWidth', l: 'Bracket line', t: 'num', min: 1 }
  ];
  F.media = [
    { g: 'Picture / video' },
    { k: 'mediaId', l: 'File', t: 'media', kinds: ['image', 'video'], rerender: true },
    { k: 'fit', l: 'Fit', t: 'select', o: [['cover', 'Fill the frame (crop)'], ['fit', 'Fit inside (bars)'], ['stretch', 'Stretch']] },
    RANGE('focusX', 'Crop focus X %', 0, 100, 1), RANGE('focusY', 'Crop focus Y %', 0, 100, 1),
    RANGE('mono', 'Black & white'), { k: 'contrast', l: 'Contrast', t: 'num', step: 0.05, min: 0 }, { k: 'brightness', l: 'Brightness', t: 'num', step: 0.05, min: 0 },
    { g: 'Frame' },
    { k: 'frame', l: 'Style', t: 'select', o: [['tactical', 'Tactical (labels + brackets)'], ['brackets', 'Corner brackets only'], ['none', 'No frame']] },
    { k: 'label', l: 'Label', t: 'text' }, { k: 'code', l: 'Code / note', t: 'text' },
    { k: 'accent', l: 'Accent', t: 'color' }, { k: 'frameColor', l: 'Frame colour', t: 'color' }, { k: 'scan', l: 'Scan lines', t: 'bool' },
    { g: 'Video', when: isVideo },
    { k: 'video.loop', l: 'Loop', t: 'bool', when: isVideo, tip: 'Off: holds the last frame.' },
    { k: 'video.rate', l: 'Speed', t: 'num', step: 0.05, min: 0.1, max: 4, when: isVideo },
    { k: 'video.inPoint', l: 'In point (s)', t: 'num', step: 0.1, min: 0, when: isVideo },
    { k: 'video.outPoint', l: 'Out point (s)', t: 'num', step: 0.1, min: 0, when: isVideo, tip: '0 = play to the end.' },
    { k: 'video.offset', l: 'Start offset (s)', t: 'num', step: 0.1, when: isVideo, tip: 'How far into the clip it is when the panel appears.' },
    { k: 'video.autoplay', l: 'Plays when it appears', t: 'bool', when: isVideo, tip: 'Off: shows its first frame (in-point + offset) and waits for a "Play footage" event (I key, deck button or timeline).' },
    { k: 'video.mute', l: 'Mute its sound', t: 'bool', when: isVideo, tip: 'The video\'s own sound plays in this control panel only (never in the stage window) - and only when the Video audio category is on (Audio tab).' },
    RANGE('video.volume', 'Sound volume', 0, 1, 0.05, { when: function (el, app) { return isVideo(el, app) && el.video.mute === false; } }),
    { g: 'Transparency / chroma key' },
    { k: 'bodyBg', l: 'Dark panel background', t: 'bool', tip: 'Off: the panel behind the picture is see-through - for PNG / WebM files with transparency or keyed footage.' },
    { k: 'key.on', l: 'Key out a colour', t: 'bool', rerender: true, tip: 'Removes green / blue screen from the picture (e.g. a chroma-key export of another tool).' },
    { k: 'key.color', l: 'Key colour', t: 'color', when: function (el) { return el.key && el.key.on; } },
    RANGE('key.amount', 'Tolerance', 0, 1, 0.01, { when: function (el) { return el.key && el.key.on; } }),
    RANGE('key.soft', 'Edge softness', 0.02, 1, 0.01, { when: function (el) { return el.key && el.key.on; } }),
    RANGE('key.spill', 'Remove colour spill', 0, 1, 0.05, { when: function (el) { return el.key && el.key.on; } })
  ];
  /* "Expand" (evidence inspection): every boxed element and markers */
  F.expand = [
    { g: 'Expand (evidence inspection)' },
    { k: 'expand.mode', l: 'Expand to', t: 'select', rerender: true, o: function (el) { return [['scale', 'Bigger around its centre'], ['center', 'Bigger, centred on screen (HUD elements)'], ['box', 'A box I set (drag it while expanded)']]; } },
    { k: 'expand.factor', l: 'Size (x)', t: 'num', step: 0.1, min: 0.1, when: function (el) { return el.expand.mode !== 'box'; } },
    { k: 'expand.dur', l: 'Move time (s)', t: 'num', step: 0.05, min: 0 },
    { k: 'expand.ease', l: 'Easing', t: 'select', o: U.EASING_LABELS },
    { note: 'U = expand, Shift+U = return (at the playhead in EDIT, recorded in DIRECTOR). While it is expanded in the preview, dragging / resizing it sets the expanded box.' }
  ];
  F.group = [
    { g: 'Group' },
    { k: 'name', l: 'Name', t: 'text' },
    { k: 'startVisible', l: 'Appears with its scene', t: 'bool', tip: 'Off: the whole group stays hidden until a Show of the group.' },
    { k: 'enabled', l: 'Enabled', t: 'bool', tip: 'Off: no member is drawn.' },
    { k: 'locked', l: 'Locked', t: 'bool', tip: 'Locked: clicking a member in the preview does not select the group.' },
    { g: 'Group show / hide' },
    { k: 'anim.in.type', l: 'In', t: 'select', o: ANIM_O('in') }, { k: 'anim.in.dur', l: 'In length (s)', t: 'num', step: 0.05, min: 0 },
    { k: 'anim.out.type', l: 'Out', t: 'select', o: ANIM_O('out') }, { k: 'anim.out.dur', l: 'Out length (s)', t: 'num', step: 0.05, min: 0 },
    { note: 'The group fades its members together. Each member keeps its own entry animation, position, map attachment and timeline events.' }
  ];
  F.map = [
    { g: 'Map image' },
    { k: 'mediaId', l: 'Map image', t: 'media', kinds: ['image'], rerender: true },
    { k: 'brightness', l: 'Brightness', t: 'num', step: 0.05, min: 0 }, { k: 'contrast', l: 'Contrast', t: 'num', step: 0.05, min: 0 },
    RANGE('saturation', 'Colour', 0, 2), { k: 'tint', l: 'Tint', t: 'color' }, RANGE('tintOpacity', 'Tint amount'),
    { g: 'Grid & coordinates' },
    { k: 'grid.on', l: 'Grid', t: 'bool' }, { k: 'grid.size', l: 'Cell size (px)', t: 'num', min: 20 },
    { k: 'grid.color', l: 'Grid colour', t: 'color' }, RANGE('grid.opacity', 'Grid opacity'), { k: 'grid.labels', l: 'Coordinate labels', t: 'bool' },
    { note: 'Markers and arrows inside the map use map-image coordinates, so they stay attached when you move, scale or rotate the map. Pan / zoom / rotate the map with X, Y, Scale and Rotation above.' }
  ];
  F.marker = [
    { g: 'Marker' },
    { k: 'shape', l: 'Shape', t: 'select', rerender: true, o: [['circle', 'Circle'], ['target', 'Target'], ['crosshair', 'Crosshair'], ['pin', 'Location pin'], ['square', 'Square / search box'], ['zone', 'Search zone'], ['warning', 'Warning'], ['number', 'Numbered'], ['dot', 'Location label (dot + text)']] },
    { k: 'number', l: 'Number', t: 'num', when: function (el) { return el.shape === 'number'; } },
    { k: 'radius', l: 'Radius (px)', t: 'num', min: 4 }, { k: 'color', l: 'Colour', t: 'color' },
    { k: 'strokeWidth', l: 'Line (px)', t: 'num', min: 0.5, step: 0.5 }, RANGE('fillOpacity', 'Fill'), RANGE('glow', 'Glow'),
    { k: 'pulse.on', l: 'Pulse', t: 'bool' }, { k: 'pulse.speed', l: 'Pulse speed', t: 'num', step: 0.1, min: 0 }, RANGE('pulse.intensity', 'Pulse strength'),
    { g: 'Label' },
    { k: 'label', l: 'Label', t: 'text' },
    { k: 'labelPos', l: 'Position', t: 'select', o: [['right', 'Right'], ['left', 'Left'], ['top', 'Above'], ['bottom', 'Below']] },
    { k: 'labelSize', l: 'Size (px)', t: 'num', min: 8 }
  ];
  F.arrow = [
    { g: 'Route / arrow' },
    { k: 'points', l: 'Points', t: 'points', wide: true },
    RANGE('curve', 'Curve'), { k: 'color', l: 'Colour', t: 'color' }, { k: 'width', l: 'Thickness', t: 'num', min: 1 },
    { k: 'dash', l: 'Line', t: 'select', o: [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']] },
    { k: 'head', l: 'Arrowhead', t: 'select', o: [['triangle', 'Triangle'], ['chevron', 'Chevron'], ['none', 'None']] },
    { k: 'headSize', l: 'Head size', t: 'num', min: 4 }, { k: 'headStart', l: 'Arrowhead at the start too', t: 'bool', tip: 'Two-way route. Reverse (in the points list) flips the direction.' },
    { k: 'tail', l: 'Start', t: 'select', o: [['dot', 'Dot'], ['none', 'Nothing']], when: function (el) { return !el.headStart; } },
    { note: 'Drawing speed = "Entry length" in Entry & exit animation below (Draw). Every route is its own element: show / hide it with its own deck button or timeline event.' },
    RANGE('glow', 'Glow'),
    { k: 'pulses.on', l: 'Moving pulses', t: 'bool' }, { k: 'pulses.count', l: 'Pulse count', t: 'num', min: 1, max: 12 },
    { k: 'pulses.speed', l: 'Pulse speed', t: 'num', step: 0.05, min: 0 }, { k: 'pulses.size', l: 'Pulse size', t: 'num', min: 1 }
  ];
  F.outline = [
    { g: 'Objective outline' },
    { k: 'shape', l: 'Shape', t: 'select', rerender: true, o: [['rect', 'Rectangle'], ['ellipse', 'Circle / ellipse'], ['brackets', 'Corner brackets'], ['poly', 'Polygon (drag the corner points)']] },
    { k: 'radius', l: 'Corner radius', t: 'num', min: 0, when: function (el) { return el.shape === 'rect'; } },
    { k: 'color', l: 'Colour', t: 'color' }, { k: 'width', l: 'Line (px)', t: 'num', min: 0.5, step: 0.5 },
    { k: 'dash', l: 'Line', t: 'select', o: [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']] },
    RANGE('fillOpacity', 'Fill'), RANGE('glow', 'Glow'),
    { k: 'pulse.on', l: 'Pulse', t: 'bool' }, { k: 'pulse.speed', l: 'Pulse speed', t: 'num', step: 0.1, min: 0 }, RANGE('pulse.intensity', 'Pulse strength'),
    { k: 'label', l: 'Label', t: 'text' }, { k: 'labelPos', l: 'Label position', t: 'select', o: [['top', 'Above'], ['bottom', 'Below'], ['right', 'Right'], ['left', 'Left']] },
    { k: 'labelSize', l: 'Label size', t: 'num', min: 8 },
    { k: 'points', l: 'Polygon', t: 'polyPoints', wide: true, when: function (el) { return el.shape === 'poly'; } },
    { note: 'Put it inside a map to outline a building or region - it then moves and scales with the map. Drag the 8 handles to resize, the round handle to rotate.' }
  ];
  F.link = [
    { g: 'Connection' },
    { k: 'from', l: 'From', t: 'linkEnd', wide: true }, { k: 'to', l: 'To', t: 'linkEnd', wide: true },
    { k: 'color', l: 'Colour', t: 'color' }, { k: 'width', l: 'Thickness', t: 'num', min: 0.5, step: 0.5 },
    { k: 'dash', l: 'Line', t: 'select', o: [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']] },
    RANGE('curve', 'Curve', -1, 1, 0.05),
    { k: 'head', l: 'Arrowheads', t: 'select', o: [['end', 'At the end'], ['start', 'At the start'], ['both', 'Both ends'], ['none', 'None']] },
    { k: 'headSize', l: 'Head size', t: 'num', min: 4 }, { k: 'endDots', l: 'End dots', t: 'bool' }, RANGE('glow', 'Glow'),
    { k: 'label', l: 'Label', t: 'text' }, { k: 'labelSize', l: 'Label size', t: 'num', min: 8 },
    { k: 'hideWithEnds', l: 'Hide with its ends', t: 'bool', tip: 'Only visible while both connected elements are visible.' },
    { k: 'pulses.on', l: 'Moving pulses', t: 'bool' }, { k: 'pulses.speed', l: 'Pulse speed', t: 'num', step: 0.05, min: 0 },
    { note: 'Attached ends follow their element (also inside maps, while the camera moves). Drag an end in the preview and drop it on an element to attach it, or anywhere else for a free point.' }
  ];
  F.comms = [
    { g: 'Communications' },
    { k: 'layout', l: 'Layout', t: 'commsLayout', tip: 'Picking a layout also applies its recommended size and waveform style (you can change both afterwards).' },
    { k: 'title', l: 'Title', t: 'text', when: function (el) { return el.layout !== 'tactical' && el.layout !== 'minimal'; } },
    { k: 'channel', l: 'Channel text', t: 'text' },
    { k: 'kicker', l: 'Label above the name', t: 'text', when: function (el) { return el.layout === 'tactical'; } },
    { k: 'footer', l: 'Footer text', t: 'text', when: function (el) { return el.layout === 'tactical'; } },
    { g: 'Global style (every speaker uses it unless they override it)' },
    { k: 'accent', l: 'Accent', t: 'color' }, { k: 'textColor', l: 'Text', t: 'color' },
    { k: 'bgColor', l: 'Background', t: 'color' }, RANGE('bgOpacity', 'Background opacity'), { k: 'borderColor', l: 'Border', t: 'color' },
    { k: 'nameFont', l: 'Name font', t: 'select', o: S.FONTS }, { k: 'nameScale', l: 'Name size ×', t: 'num', step: 0.05, min: 0.4, max: 2.5 },
    { k: 'sizeAnchor', l: 'Grow from', t: 'select', o: [['bl', 'Bottom-left corner'], ['tl', 'Top-left corner'], ['br', 'Bottom-right corner'], ['tr', 'Top-right corner'], ['c', 'Centre']], tip: 'When a speaker uses their own panel size, this corner stays in place.' },
    { g: 'Speaker change transition' },
    { k: 'transition.type', l: 'Transition', t: 'select', o: function () { return TBE.ElementTypes.COMMS_TRANSITIONS; } },
    { k: 'transition.dur', l: 'Length (s)', t: 'num', step: 0.05, min: 0.05 },
    { k: 'transition.decode', l: 'Name decodes', t: 'bool' }, { k: 'transition.flash', l: 'Portrait flash', t: 'bool' },
    { k: 'transition.morph', l: 'Animate size changes', t: 'bool', tip: 'When the next speaker uses another panel size or layout, the frame grows or shrinks smoothly (over the transition length) instead of jumping.' },
    { k: 'transition.statusAnim', l: 'Status update flash', t: 'bool', tip: 'The status badge flashes when a status event changes it.' }, { k: 'transition.statusDur', l: 'Status flash (s)', t: 'num', step: 0.05, min: 0.05 },
    { g: 'Panel parts' },
    { k: 'showPortrait', l: 'Portrait', t: 'bool' }, { k: 'showName', l: 'Name', t: 'bool' }, { k: 'showRole', l: 'Role', t: 'bool' },
    { k: 'showMeta', l: 'ID / details line', t: 'bool' }, { k: 'showBadge', l: 'Status badge', t: 'bool', tip: 'CONNECTED / TRANSMITTING / SIGNAL LOST ... (edit them in the Speakers tab)' },
    { k: 'showActivity', l: 'Activity light', t: 'bool', tip: 'Lights up only while the speaker\'s audio is really active.' },
    { k: 'showStatus', l: 'Signal bars', t: 'bool' }, { k: 'showRoster', l: 'Speaker roster', t: 'bool' },
    { k: 'showWave', l: 'Waveform', t: 'bool' },
    { k: 'speakers', l: 'Speakers shown', t: 'speakers', tip: 'None ticked = all speakers.' },
    { g: 'Waveform (reacts to your edited audio clips)' },
    { k: 'wave.style', l: 'Style', t: 'select', o: S.WAVE_STYLES },
    { k: 'wave.colorMode', l: 'Colour from', t: 'select', o: [['speaker', 'Each speaker\'s waveform colour'], ['custom', 'One colour for this panel']] },
    { k: 'wave.color', l: 'Colour', t: 'color', when: function (el) { return el.wave.colorMode === 'custom'; } },
    { k: 'wave.color2', l: 'Peak / accent colour', t: 'color' },
    { k: 'wave.bars', l: 'Bars', t: 'num', min: 8, max: 96, when: function (el) { return el.wave.style === 'bars' || el.wave.style === 'spectrum'; } },
    { k: 'wave.sensitivity', l: 'Sensitivity', t: 'num', step: 0.1, min: 0.1 }, RANGE('wave.gate', 'Noise gate', 0, 0.5, 0.01, { tip: 'Everything quieter than this counts as silence, so pauses stay visually quiet.' }),
    { k: 'wave.smooth', l: 'Smoothing', t: 'num', min: 0, max: 6 }, { k: 'wave.decay', l: 'Decay (s)', t: 'num', step: 0.05, min: 0.02, tip: 'How long the display takes to settle after the speaker stops.' },
    { k: 'wave.peakHold', l: 'Peak hold (s)', t: 'num', step: 0.1, min: 0, when: function (el) { return el.wave.style === 'level'; } },
    { k: 'wave.thickness', l: 'Thickness', t: 'num', step: 0.5, min: 0.5 }, RANGE('wave.height', 'Height', 0.1, 1), RANGE('wave.glow', 'Glow'),
    { note: 'The waveform follows the clips that play at that moment: clips assigned to the shown speaker, plus clips without a speaker. Trims, gaps, fades and volume are respected. It is drawn from analysed audio, so it also works while scrubbing and with the sound muted.' }
  ];
  F.scene = [
    { g: 'Scene' },
    { k: 'name', l: 'Name', t: 'text' },
    { k: 'enabled', l: 'Enabled', t: 'bool', tip: 'Off: the whole scene is skipped. Settings are kept.' },
    { k: 'startVisible', l: 'Visible at start', t: 'bool', rerender: true },
    { k: 'persistent', l: 'Persistent', t: 'bool', tip: 'Persistent scenes (HUD, frames) stay on when you press Next / Previous scene.' },
    { k: 'reveal', l: 'When it appears', t: 'select', o: [['cascade', 'Cascade - each element animates in'], ['together', 'Together - fade as one block']] },
    { k: 'stagger', l: 'Cascade delay (s)', t: 'num', step: 0.02, min: 0 },
    { k: 'introDelay', l: 'Start delay (s)', t: 'num', step: 0.05, min: 0, when: function (el) { return el.startVisible; }, tip: 'For scenes visible at the start: when the cascade begins.' },
    { k: 'hold', l: 'Duration (s)', t: 'num', step: 0.5, min: 0, tip: 'Hide the scene automatically this many seconds after it appears. 0 = stays until hidden.' },
    { g: 'Scene animation' },
    { k: 'anim.in.type', l: 'In', t: 'select', o: ANIM_O('in') }, { k: 'anim.in.dur', l: 'In length (s)', t: 'num', step: 0.05, min: 0 },
    { k: 'anim.out.type', l: 'Out', t: 'select', o: ANIM_O('out') }, { k: 'anim.out.dur', l: 'Out length (s)', t: 'num', step: 0.05, min: 0 },
    { g: 'Scene transition (whole picture)' },
    { k: 'transition.type', l: 'Transition', t: 'select', rerender: true, o: S.TRANSITIONS, tip: 'Played every time this scene appears, centred on that moment. A single change can override it (select its Show event on the timeline).' },
    { k: 'transition.dur', l: 'Length (s)', t: 'num', step: 0.05, min: 0, when: function (el) { return el.transition.type !== 'none' && el.transition.type !== 'cut'; } },
    RANGE('transition.amount', 'Intensity', 0, 1.5, 0.05, { when: function (el) { return el.transition.type !== 'none' && el.transition.type !== 'cut'; } }),
    { k: 'transition.color', l: 'Colour', t: 'color', when: function (el) { return el.transition.type === 'dip' || el.transition.type === 'scan'; } },
    { k: 'transition.ease', l: 'Easing', t: 'select', o: U.EASING_LABELS, when: function (el) { return el.transition.type !== 'none' && el.transition.type !== 'cut'; } }
  ];
  F.project = [
    { g: 'Project' },
    { k: 'name', l: 'Name', t: 'text' },
    { k: 'settings.duration', l: 'Length (s)', t: 'num', min: 1, tip: 'Timeline length without narration. Narration longer than this extends the timeline automatically.' },
    { k: 'settings.background', l: 'Background', t: 'select', rerender: true, o: [['black', 'Dark (default)'], ['custom', 'Custom colour'], ['green', 'Chroma key colour'], ['blue', 'Chroma blue'], ['transparent', 'Transparent']],
      tip: 'Chroma / transparent backgrounds switch the grain, scanlines, vignette and tint off so the key stays clean.' },
    { k: 'settings.chromaColor', l: 'Chroma key colour', t: 'color', when: function (p) { return p.settings.background === 'green'; }, tip: 'Default #00FF00. Pick any colour that does not appear in your briefing.' },
    { k: 'settings.chromaSafe', l: 'Chroma-safe (no glows)', t: 'bool', when: function (p) { return p.settings.background === 'green' || p.settings.background === 'blue'; }, tip: 'Glows and soft shadows leave a coloured fringe after keying - switch them off on a key colour.' },
    { k: 'settings.bgColor', l: 'Custom colour', t: 'color', when: function (p) { return p.settings.background === 'custom' || p.settings.background === 'black'; } },
    { k: 'settings.quality', l: 'Output quality (stage + export)', t: 'select', o: [['high', 'High (recommended)'], ['medium', 'Medium'], ['low', 'Low (slow PCs)']], tip: 'What the stage window and the PNG export draw. For a slow editing PC, lower only the PREVIEW quality (bar above the preview) - then your exports stay at full quality.' },
    { k: 'settings.flashSafe', l: 'Flash-safe effects', t: 'bool', tip: 'On (recommended): random flicker, signal loss and glitch bursts change at most 6 times per second, so the picture never flashes more than 3 times per second (photosensitivity guideline for published videos). Off: the effects may change every frame.' },
    { k: 'settings.fps', l: 'Timeline frame grid', t: 'select', rerender: true, o: [[30, '30 fps (standard)'], [60, '60 fps (finer)']], after: function (v, app) { TBE.Inspector.gridChanged(app, v); },
      tip: 'The grid for snapping, timecodes (MM:SS:FF) and recorded presses. Events are stored in seconds, so changing the grid never moves anything. It does NOT set the output frame rate - that is the Output profile in the Export tab (a 30 fps grid exports smooth 60 fps too).' },
    { k: 'settings.snap', l: 'Snap to frames (timeline grid)', t: 'bool' },
    { k: 'settings.preroll', l: 'Recording pre-roll (s)', t: 'num', min: 0, max: 10, step: 0.5, tip: 'Recording starts this many seconds before the playhead so you can get ready.' },
    { g: 'Case details (use {{case.title}} etc. in any text)' },
    { k: 'case.title', l: 'Briefing title', t: 'text' }, { k: 'case.number', l: 'Case number', t: 'text' },
    { k: 'case.subject', l: 'Subject', t: 'text' }, { k: 'case.date', l: 'Date', t: 'text' }, { k: 'case.location', l: 'Location', t: 'text' },
    { k: 'case.threat', l: 'Threat level', t: 'text' }, { k: 'case.status', l: 'Status', t: 'text' }, { k: 'case.notes', l: 'Notes', t: 'textarea' },
    { g: 'Focus effects (defaults for every focus action)' },
    { k: 'focus.dur', l: 'Fade (s)', t: 'num', step: 0.05, min: 0 }, { k: 'focus.pad', l: 'Space around (px)', t: 'num', min: 0 },
    { k: 'focus.dim.on', l: 'Dim the rest', t: 'bool' }, RANGE('focus.dim.amount', 'Dim amount'), { k: 'focus.dim.color', l: 'Dim colour', t: 'color' },
    { k: 'focus.spotlight.on', l: 'Spotlight (round, soft)', t: 'bool' }, { k: 'focus.spotlight.shape', l: 'Spotlight shape', t: 'select', o: [['ellipse', 'Ellipse'], ['circle', 'Circle']] }, RANGE('focus.spotlight.soft', 'Spotlight softness'),
    { k: 'focus.blur.on', l: 'Blur the rest', t: 'bool' }, { k: 'focus.blur.amount', l: 'Blur (px)', t: 'num', min: 0, max: 30 },
    { k: 'focus.glow.on', l: 'Glow', t: 'bool' }, { k: 'focus.glow.color', l: 'Glow colour', t: 'color' }, { k: 'focus.glow.size', l: 'Glow size', t: 'num', min: 2 },
    { k: 'focus.outline.on', l: 'Outline', t: 'bool' }, { k: 'focus.outline.color', l: 'Outline colour', t: 'color' }, { k: 'focus.outline.width', l: 'Outline (px)', t: 'num', min: 1 }, { k: 'focus.outline.dashed', l: 'Dashed outline', t: 'bool' },
    { k: 'focus.vignette.on', l: 'Vignette', t: 'bool' }, RANGE('focus.vignette.amount', 'Vignette amount'),
    { k: 'focus.zoom.on', l: 'Enlarge the element', t: 'bool', tip: 'The focused element grows a little around its centre (works on panels, pictures, maps, markers, outlines).' }, { k: 'focus.zoom.amount', l: 'Enlarge by (x)', t: 'num', step: 0.01, min: 1, max: 2 },
    { k: 'focus.camera.on', l: 'Move the camera too', t: 'bool', tip: 'Focus also frames the element with the camera; clearing the focus returns to the view from before.' }, { k: 'focus.camera.pad', l: 'Camera padding', t: 'num', step: 0.1, min: 1 }, { k: 'focus.camera.dur', l: 'Camera move (s)', t: 'num', step: 0.1, min: 0 },
    { g: 'Atmosphere' },
    { k: 'effects.enabled', l: 'Effects on', t: 'bool', tip: 'Switch every atmospheric effect off for a clean investigation board.' },
    { k: 'effects.grain.on', l: 'Film grain', t: 'bool' }, RANGE('effects.grain.amount', 'Grain amount'),
    { k: 'effects.scanlines.on', l: 'Scan lines', t: 'bool' }, RANGE('effects.scanlines.amount', 'Scan line amount'),
    { k: 'effects.vignette.on', l: 'Vignette', t: 'bool' }, RANGE('effects.vignette.amount', 'Vignette amount'),
    { k: 'effects.flicker.on', l: 'Flicker', t: 'bool' }, RANGE('effects.flicker.amount', 'Flicker amount'),
    { k: 'effects.grade.on', l: 'Colour grade', t: 'bool' },
    { k: 'effects.grade.brightness', l: 'Brightness', t: 'num', step: 0.05, min: 0 }, { k: 'effects.grade.contrast', l: 'Contrast', t: 'num', step: 0.05, min: 0 },
    RANGE('effects.grade.saturation', 'Colour', 0, 2), { k: 'effects.grade.tint', l: 'Tint', t: 'color' }, RANGE('effects.grade.tintAmount', 'Tint amount', 0, 0.6)
  ];
  F.speaker = [
    { g: 'Speaker profile' },
    { k: 'name', l: 'Name', t: 'text' }, { k: 'role', l: 'Role / rank', t: 'text' }, { k: 'idCode', l: 'ID', t: 'text' },
    { k: 'state', l: 'Status badge', t: 'select', o: function (sp, app) { return [['auto', 'Automatic (TRANSMITTING while speaking, else CONNECTED)']].concat((app.store.project.statuses || []).map(function (x) { return [x.id, x.label]; })); },
      tip: 'The default badge. Status events on the timeline (deck buttons or the buttons below) override it from their time on.' },
    { k: 'status', l: 'Extra note (details line)', t: 'text' }, { k: 'channel', l: 'Channel', t: 'text' }, { k: 'callsign', l: 'Callsign', t: 'text' },
    { k: 'color', l: 'Theme colour', t: 'color' }, { k: 'waveColor', l: 'Waveform colour', t: 'color' },
    { k: 'portraitMediaId', l: 'Portrait', t: 'media', kinds: ['image'], rerender: true },
    { note: 'Assign audio clips to this speaker (right-click a clip on the timeline). With "follow the playing clip" (Audio tab) the comms panel switches by itself; otherwise switch with the deck (1-4, Q / W).' }
  ];
  F.preset = [
    { g: 'Camera preset' },
    { k: 'name', l: 'Name', t: 'text' },
    { k: 'frame', l: 'Aim at element', t: 'select', rerender: true, o: function (pr, app) { return [['', 'Nothing - a fixed view']].concat(app.store.project.elements.filter(function (x) { return x.type !== 'scene'; }).map(function (x) { return [x.id, x.name]; })); },
      tip: 'Camera target: the preset frames this element with the angle and lens below, and follows it if you move it later (e.g. "Surveillance close-up", "Objective focus"). X / Y / Zoom are then worked out automatically.' },
    { k: 'pad', l: 'Space around', t: 'num', step: 0.1, min: 1, when: function (pr) { return !!pr.frame; }, tip: '1 = tight, 3 = wide.' },
    { k: 'pose.x', l: 'Look at X', t: 'num' }, { k: 'pose.y', l: 'Look at Y', t: 'num' }, { k: 'pose.tz', l: 'Look at depth', t: 'num', step: 5 },
    { k: 'pose.zoom', l: 'Zoom', t: 'num', step: 0.05, min: 0.1 },
    { k: 'pose.rx', l: 'Tilt X °', t: 'num', min: -85, max: 85, tip: 'Positive = the top of the board leans away (camera looks down onto the map).' },
    { k: 'pose.ry', l: 'Turn Y °', t: 'num', min: -85, max: 85, tip: 'Positive = the right side leans away (viewed from the left).' },
    { k: 'pose.rz', l: 'Roll Z °', t: 'num', min: -180, max: 180 },
    { k: 'pose.persp', l: 'Lens (px)', t: 'num', min: 300, step: 50, tip: 'Smaller = stronger 3D perspective (wide lens). Larger = flatter (long lens).' },
    { k: 'dur', l: 'Move time (s)', t: 'num', step: 0.1, min: 0 },
    { k: 'ease', l: 'Easing', t: 'select', o: U.EASING_LABELS }
  ];

  /* ---------- building one field ---------- */
  function Inspector(app, host) {
    this.app = app; this.host = host;
  }
  Inspector.prototype.field = function (f, getT, keyBase) {
    var app = this.app, p = app.store.project, obj = getT(p);
    if (!obj) return null;
    if (f.when && !f.when(obj, app)) return null;
    if (f.g) return h('div.fgroup', f.g);
    if (f.note) return h('div.hint', f.note);
    var val = U.get(obj, f.k), self = this;
    var set = function (v, rr) {
      app.store.commit((f.l || f.k), function (pp) { var o = getT(pp); if (o) U.set(o, f.k, v); }, { coalesce: 'insp:' + keyBase + ':' + f.k, source: 'inspector', rerender: rr || f.rerender });
      if (f.after) f.after(v, app);
    };
    var input;
    switch (f.t) {
      case 'text':
        input = h('input', { type: 'text', value: val == null ? '' : val });
        input.addEventListener('input', function () { set(input.value); });
        break;
      case 'textarea':
        input = h('textarea', { rows: 3 }); input.value = val == null ? '' : val;
        input.addEventListener('input', function () { set(input.value); });
        break;
      case 'num':
        input = h('input', { type: 'number', value: val == null ? '' : U.round(val, 3), step: f.step || 1 });
        if (f.min != null) input.min = f.min; if (f.max != null) input.max = f.max;
        input.addEventListener('input', function () {
          var v = parseFloat(input.value);
          if (!isFinite(v)) return;
          if (f.min != null) v = Math.max(f.min, v); if (f.max != null) v = Math.min(f.max, v);
          set(v);
        });
        break;
      case 'range': {
        var r = h('input', { type: 'range', min: f.min, max: f.max, step: f.step, value: val });
        var n = h('input', { type: 'number', min: f.min, max: f.max, step: f.step, value: U.round(val, 3) });
        r.addEventListener('input', function () { n.value = r.value; set(parseFloat(r.value)); });
        n.addEventListener('input', function () { var v = parseFloat(n.value); if (isFinite(v)) { r.value = v; set(U.clamp(v, f.min, f.max)); } });
        input = h('div.rangebox', [r, n]);
        break;
      }
      case 'bool':
        input = h('input', { type: 'checkbox', checked: !!val });
        input.addEventListener('change', function () { set(input.checked, true); });
        break;
      case 'select': {
        var opts = typeof f.o === 'function' ? f.o(obj, app) : f.o;
        input = h('select', opts.map(function (o) { return h('option', { value: String(o[0]), selected: String(o[0]) === String(val) }, o[1]); }));
        input.addEventListener('change', function () {
          var pick = opts.filter(function (o) { return String(o[0]) === input.value; })[0];
          set(pick ? pick[0] : input.value, true);
        });
        break;
      }
      case 'color':
        input = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(val) ? val : '#ffffff' });
        input.addEventListener('input', function () { set(input.value); });
        break;
      case 'media': input = self.mediaPicker(val, f.kinds, function (v) { set(v, true); }); break;
      case 'speakers': {
        var chosen = Array.isArray(val) ? val.slice() : [];
        input = h('div', p.speakers.map(function (s) {
          var cb = h('input', { type: 'checkbox', checked: chosen.indexOf(s.id) >= 0 });
          cb.addEventListener('change', function () { var arr = (U.get(getT(app.store.project), f.k) || []).filter(function (x) { return x !== s.id; }); if (cb.checked) arr.push(s.id); set(arr, true); });
          return h('label.row', { style: { margin: '2px 0' } }, [cb, s.name]);
        }).concat(p.speakers.length ? [] : [h('span.hint', 'No speakers yet.')]));
        break;
      }
      case 'points': input = self.pointsEditor(obj, getT, keyBase); break;
      case 'polyPoints': input = self.polyEditor(obj, getT, keyBase); break;
      case 'linkEnd': input = self.linkEndEditor(obj, f.k, getT, keyBase); break;
      case 'commsLayout': {
        input = h('select', S.COMMS_LAYOUTS.map(function (o) { return h('option', { value: o[0], selected: o[0] === val }, o[1]); }));
        input.addEventListener('change', function () {
          var pre = S.COMMS_PRESETS[input.value] || {};
          app.store.commit('Comms layout', function (pp) { var o = getT(pp); if (!o) return; o.layout = input.value; if (pre.w) { o.w = pre.w; o.h = pre.h; } if (pre.wave) Object.assign(o.wave, pre.wave); }, { source: 'inspector', rerender: true });
        });
        break;
      }
      default: input = h('span', String(val));
    }
    var lab = h('label', f.tip ? { title: f.tip } : null, f.l || f.k);
    return h('div.field' + (f.wide || f.t === 'textarea' || f.t === 'points' ? '.wide' : ''), f.wide || f.t === 'points' ? [lab, input] : [lab, input]);
  };
  Inspector.prototype.fields = function (list, getT, keyBase) {
    var self = this;
    return list.map(function (f) { return self.field(f, getT, keyBase); }).filter(Boolean);
  };
  Inspector.prototype.mediaPicker = function (val, kinds, onPick) {
    var app = this.app, p = app.store.project;
    var items = Object.keys(p.media).map(function (id) { return p.media[id]; }).filter(function (m) { return kinds.indexOf(m.kind) >= 0; });
    var th = h('div.th');
    if (val) TBE.MediaCache.url(val).then(function (u) { if (u && p.media[val] && p.media[val].kind === 'image') th.style.backgroundImage = 'url("' + u + '")'; else if (p.media[val] && p.media[val].kind === 'video') th.textContent = '▶'; });
    var sel = h('select', [h('option', { value: '' }, '- none -')].concat(items.map(function (m) { return h('option', { value: m.id, selected: m.id === val }, m.name + (m.kind === 'video' ? '  (video)' : '')); })));
    sel.addEventListener('change', function () { onPick(sel.value || null); });
    var imp = h('button.btn.small', { title: 'Import a new file for this slot', on: { click: function () {
      app.pickFiles(kinds.map(function (k) { return k + '/*'; }).join(','), false).then(function (files) {
        TBE.io.importFiles(app, files).then(function (res) { if (res[0]) onPick(res[0].id); });
      });
    } } }, 'Import…');
    return h('div.mediapick', [th, sel, imp]);
  };
  Inspector.prototype.pointsEditor = function (el, getT, keyBase) {
    var app = this.app, box = h('div.pts');
    var commitPts = function (fn, label, rr) { app.store.commit(label || 'Edit route points', function (pp) { var o = getT(pp); if (o) fn(o); }, { coalesce: rr ? null : 'pts:' + keyBase, source: 'inspector', rerender: !!rr }); };
    el.points.forEach(function (pt, i) {
      var nx = h('input', { type: 'number', value: Math.round(pt[0]) }), ny = h('input', { type: 'number', value: Math.round(pt[1]) });
      nx.addEventListener('input', function () { var v = parseFloat(nx.value); if (isFinite(v)) commitPts(function (o) { o.points[i][0] = v; }); });
      ny.addEventListener('input', function () { var v = parseFloat(ny.value); if (isFinite(v)) commitPts(function (o) { o.points[i][1] = v; }); });
      var del = h('button.btn.small.ghost', { title: 'Remove point', disabled: el.points.length <= 2, on: { click: function () { commitPts(function (o) { if (o.points.length > 2) o.points.splice(i, 1); }, 'Remove route point', true); } } }, '✕');
      box.appendChild(h('div.pt', [i === 0 ? 'A' : i === el.points.length - 1 ? 'B' : String(i), nx, ny, del]));
    });
    box.appendChild(h('div.row', [
      h('button.btn.small', { on: { click: function () { commitPts(function (o) { var a = o.points[o.points.length - 2], b = o.points[o.points.length - 1]; o.points.push([b[0] + (b[0] - a[0]) * 0.5 + 40, b[1] + (b[1] - a[1]) * 0.5]); }, 'Add route point', true); } } }, '+ Point at end'),
      h('button.btn.small', { on: { click: function () { commitPts(function (o) { var a = o.points[0], b = o.points[1]; o.points.splice(1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 40]); }, 'Add route point', true); } } }, '+ Bend'),
      h('button.btn.small', { title: 'Swap start and end', on: { click: function () { commitPts(function (o) { o.points.reverse(); }, 'Reverse route', true); } } }, 'Reverse')
    ]));
    box.appendChild(h('div.hint', 'Drag the round handles in the preview to move points (EDIT mode).'));
    return box;
  };

  /* polygon corners of an outline (0..1 of its box) */
  Inspector.prototype.polyEditor = function (el, getT, keyBase) {
    var app = this.app, box = h('div.pts');
    var commitPts = function (fn, label, rr) { app.store.commit(label || 'Edit outline points', function (pp) { var o = getT(pp); if (o) fn(o); }, { coalesce: rr ? null : 'poly:' + keyBase, source: 'inspector', rerender: !!rr }); };
    el.points.forEach(function (pt, i) {
      var nx = h('input', { type: 'number', step: 1, value: Math.round(pt[0] * 100) }), ny = h('input', { type: 'number', step: 1, value: Math.round(pt[1] * 100) });
      nx.addEventListener('input', function () { var v = parseFloat(nx.value); if (isFinite(v)) commitPts(function (o) { o.points[i][0] = v / 100; }); });
      ny.addEventListener('input', function () { var v = parseFloat(ny.value); if (isFinite(v)) commitPts(function (o) { o.points[i][1] = v / 100; }); });
      var del = h('button.btn.small.ghost', { title: 'Remove corner', disabled: el.points.length <= 3, on: { click: function () { commitPts(function (o) { if (o.points.length > 3) o.points.splice(i, 1); }, 'Remove outline corner', true); } } }, '✕');
      box.appendChild(h('div.pt', [String(i + 1), nx, ny, del]));
    });
    box.appendChild(h('div.row', [
      h('button.btn.small', { title: 'Insert a corner after the last one', on: { click: function () { commitPts(function (o) { var a = o.points[o.points.length - 1], b = o.points[0]; o.points.push([U.round((a[0] + b[0]) / 2 - 0.08, 3), U.round((a[1] + b[1]) / 2, 3)]); }, 'Add outline corner', true); } } }, '+ Corner'),
      h('button.btn.small', { on: { click: function () { commitPts(function (o) { o.points = [[0, 0], [1, 0], [1, 1], [0, 1]]; }, 'Reset outline corners', true); } } }, 'Reset to box')
    ]));
    box.appendChild(h('div.hint', 'Values are % of the outline box. Drag the round corner handles in the preview (EDIT mode).'));
    return box;
  };
  /* one end of a connection: attached to an element, or a free point */
  Inspector.prototype.linkEndEditor = function (el, key, getT, keyBase) {
    var app = this.app, p = app.store.project, end = el[key] || {};
    var commitE = function (label, fn) { app.store.commit(label, function (pp) { var o = getT(pp); if (o) fn(o[key]); }, { source: 'inspector', rerender: true }); };
    var opts = [['', 'Free point (x / y in the world)']].concat(p.elements.filter(function (x) { return x.type !== 'scene' && x.type !== 'link' && x.id !== el.id; }).map(function (x) { return [x.id, S.TYPES[x.type].icon + ' ' + x.name]; }));
    var s1 = h('select', opts.map(function (o) { return h('option', { value: o[0], selected: o[0] === (end.id || '') }, o[1]); }));
    s1.addEventListener('change', function () { commitE('Connection end', function (e) { e.id = s1.value || null; }); });
    var kids = [s1];
    if (end.id) {
      var s2 = h('select', [['auto', 'Nearest edge'], ['center', 'Centre'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']].map(function (o) { return h('option', { value: o[0], selected: o[0] === (end.anchor || 'auto') }, o[1]); }));
      s2.addEventListener('change', function () { commitE('Connection anchor', function (e) { e.anchor = s2.value; }); });
      kids.push(s2);
    } else {
      var nx = h('input', { type: 'number', value: Math.round(end.x || 0) }), ny = h('input', { type: 'number', value: Math.round(end.y || 0) });
      nx.addEventListener('change', function () { var v = parseFloat(nx.value); if (isFinite(v)) commitE('Connection point', function (e) { e.x = v; }); });
      ny.addEventListener('change', function () { var v = parseFloat(ny.value); if (isFinite(v)) commitE('Connection point', function (e) { e.y = v; }); });
      kids.push(h('div.inl', [nx, ny]));
    }
    return h('div', { style: { display: 'grid', gap: '4px' } }, kids);
  };

  /* ---------- per-speaker communications look (Level 2: overrides of the panel's global style) ---------- */
  Inspector.LOOK = [
    ['layout', 'Layout', 'select', function () { return S.COMMS_LAYOUTS; }, 'layout'],
    ['w', 'Panel width', 'num', null, 'w'], ['h', 'Panel height', 'num', null, 'h'],
    ['accent', 'Accent', 'color', null, 'accent'], ['textColor', 'Text', 'color', null, 'textColor'],
    ['bgColor', 'Background', 'color', null, 'bgColor'], ['borderColor', 'Border', 'color', null, 'borderColor'],
    ['waveStyle', 'Waveform style', 'select', function () { return S.WAVE_STYLES; }, 'wave.style'],
    ['showActivity', 'Activity light', 'bool', null, 'showActivity'],
    ['indicator', 'Status indicator', 'select', function () { return S.STATUS_INDICATORS; }, null],
    ['nameFont', 'Name font', 'select', function () { return S.FONTS; }, 'nameFont'], ['nameScale', 'Name size ×', 'num', null, 'nameScale'],
    ['transition', 'Transition to this speaker', 'select', function () { return TBE.ElementTypes.COMMS_TRANSITIONS; }, 'transition.type'],
    ['transitionDur', 'Transition length (s)', 'num', null, 'transition.dur']
  ];
  Inspector.prototype.lookPanel = function (spk) {
    var app = this.app, p = app.store.project, look = spk.look || {};
    var panel = p.elements.filter(function (e) { return e.type === 'comms'; })[0] || S.newElement('comms');
    var commitL = function (label, fn, co) { app.store.commit(label, function (pp) { var s = pp.speakers.filter(function (x) { return x.id === spk.id; })[0]; if (s) { s.look = s.look || {}; fn(s.look); } }, co ? { coalesce: co, source: 'inspector' } : { source: 'inspector', rerender: true }); };
    var out = [h('div.fgroup', 'Communications look'),
      h('div.hint', ['Uses the panel\'s global style ("' + panel.name + '") unless you override a property here. ', h('b', 'Override'), ' copies the current value so you can change it; ', h('b', '↺'), ' goes back to the global style.'])];
    Inspector.LOOK.forEach(function (row) {
      var k = row[0], label = row[1], type = row[2], opts = row[3] ? row[3]() : null, gk = row[4];
      var globalVal = gk ? U.get(panel, gk) : (k === 'indicator' ? '' : null);
      var own = look[k] !== undefined && look[k] !== null && look[k] !== '';
      var lab = h('label', label);
      if (!own) {
        var shown = type === 'select' ? ((opts || []).filter(function (o) { return String(o[0]) === String(globalVal); })[0] || [0, k === 'indicator' ? 'from the status' : String(globalVal)])[1] : type === 'bool' ? (globalVal !== false ? 'on' : 'off') : String(globalVal);
        var sw = type === 'color' ? h('span', { style: { display: 'inline-block', width: '14px', height: '14px', background: globalVal, border: '1px solid #4a453c', verticalAlign: 'middle', marginRight: '5px' } }) : null;
        out.push(h('div.field', [lab, h('div.inl', [h('span.lookinh', [sw, 'global: ' + shown]), h('button.btn.small.ghost', { title: 'Give ' + spk.name + ' their own value', on: { click: function () { commitL('Override ' + label, function (L) { L[k] = k === 'indicator' ? 'dot' : globalVal == null ? '' : U.clone(globalVal); }); } } }, 'Override')])]));
        return;
      }
      var input, val = look[k];
      if (type === 'select') {
        input = h('select', opts.map(function (o) { return h('option', { value: String(o[0]), selected: String(o[0]) === String(val) }, o[1]); }));
        input.addEventListener('change', function () { commitL(label, function (L) { L[k] = input.value; }); });
      } else if (type === 'color') {
        input = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(val) ? val : '#ffffff' });
        input.addEventListener('input', function () { commitL(label, function (L) { L[k] = input.value; }, 'look:' + spk.id + k); });
      } else if (type === 'bool') {
        input = h('input', { type: 'checkbox', checked: !!val });
        input.addEventListener('change', function () { commitL(label, function (L) { L[k] = input.checked; }); });
      } else {
        input = h('input', { type: 'number', value: val, step: k === 'nameScale' || k === 'transitionDur' ? 0.05 : 1 });
        input.addEventListener('input', function () { var v = parseFloat(input.value); if (isFinite(v)) commitL(label, function (L) { L[k] = v; }, 'look:' + spk.id + k); });
      }
      var reset = h('button.btn.small.ghost', { title: 'Reset to the global style', on: { click: function () { commitL('Reset ' + label, function (L) { delete L[k]; }); } } }, '↺');
      out.push(h('div.field.own', [lab, h('div.inl', [input, reset])]));
    });
    out.push(h('div.row', [h('button.btn.small', { title: 'Remove every override of this speaker', on: { click: function () { commitL('Reset look of ' + spk.name, function (L) { Object.keys(L).forEach(function (k) { delete L[k]; }); }); } } }, 'Reset all to global')]));
    return out;
  };

  /* focus effect overrides (per focus event / deck action): default / on / off per effect */
  Inspector.prototype.fxEditor = function (fx, onSet) {
    var p = this.app.store.project, def = p.focus || S.defaultFocus(), out = [];
    var tri = function (k, label) {
      var cur = fx && fx[k] && fx[k].on !== undefined ? (fx[k].on ? 'on' : 'off') : '';
      var s2 = h('select', [['', 'Default (' + (def[k] && def[k].on ? 'on' : 'off') + ')'], ['on', 'On'], ['off', 'Off']].map(function (o) { return h('option', { value: o[0], selected: o[0] === cur }, o[1]); }));
      s2.addEventListener('change', function () { onSet(function (f) { if (s2.value === '') { if (f[k]) delete f[k].on; } else { f[k] = f[k] || {}; f[k].on = s2.value === 'on'; } }); });
      return h('div.field', [h('label', label), s2]);
    };
    [['dim', 'Dim the rest'], ['spotlight', 'Spotlight'], ['blur', 'Blur the rest'], ['glow', 'Glow'], ['outline', 'Outline'], ['vignette', 'Vignette'], ['zoom', 'Enlarge the element'], ['camera', 'Move the camera']].forEach(function (x) { out.push(tri(x[0], x[1])); });
    var col = h('input', { type: 'color', value: (fx && fx.glow && fx.glow.color) || def.glow.color });
    col.addEventListener('input', function () { var v = col.value; onSet(function (f) { f.glow = f.glow || {}; f.outline = f.outline || {}; f.glow.color = v; f.outline.color = v; }, true); });
    out.push(h('div.field', [h('label', { title: 'Glow + outline colour for this focus only' }, 'Highlight colour'), col]));
    out.push(h('div.hint', 'Detailed defaults (amounts, sizes, softness) are in Project settings → Focus effects.'));
    return out;
  };

  /* ---------- render by selection ---------- */
  Inspector.prototype.render = function () {
    var app = this.app, sel = app.sel, p = app.store.project, host = this.host, self = this;
    if (!p) return;
    var keep = host.scrollTop, same = this.lastKey === sel.kind + ':' + sel.ids.join(',');
    U.clear(host);
    var title = document.getElementById('rightTitle');
    var kids = [];
    if (sel.kind === 'element' && sel.ids.length === 1) {
      var el = S.find(p, sel.ids[0]);
      if (el) {
        title.textContent = S.TYPES[el.type].label;
        var getEl = function (pp) { return S.find(pp, el.id); };
        kids.push(this.elementHeader(el));
        if (el.type === 'scene') kids = kids.concat(this.fields(F.scene, getEl, el.id), this.elFxPanel(el), this.timingPanel(el));
        else if (el.type === 'group') kids = kids.concat(this.groupPanel(el), this.fields(F.group, getEl, el.id), this.elFxPanel(el), this.timingPanel(el));
        else {
          var common = el.type !== 'link' ? F.common : F.common.filter(function (f) { return f.g === 'General' || f.g === 'Entry & exit animation' || ['name', 'startVisible', 'enabled', 'locked', 'opacity', 'anim.in.type', 'anim.in.dur', 'anim.out.type', 'anim.out.dur'].indexOf(f.k) >= 0; });
          var canExpand = BOXED(el) || el.type === 'marker';
          kids = kids.concat(this.evidencePanel(el), el.type === 'text' ? this.typoPanel(el) : [], this.fields(F[el.type] || [], getEl, el.id),
            el.type === 'marker' || el.type === 'outline' || el.type === 'link' ? this.readHint(el) : [], this.fields(common, getEl, el.id), canExpand ? this.fields(F.expand, getEl, el.id) : [], this.elFxPanel(el), this.timingPanel(el));
        }
      }
    } else if (sel.kind === 'element' && sel.ids.length > 1) {
      title.textContent = sel.ids.length + ' elements';
      kids = kids.concat(this.batchPanel());
    } else if (sel.kind === 'event') kids = this.eventsPanel();
    else if (sel.kind === 'speaker') {
      var spk = p.speakers.filter(function (s) { return s.id === sel.first(); })[0];
      if (spk) { title.textContent = 'Speaker'; kids = this.fields(F.speaker, function (pp) { return pp.speakers.filter(function (s) { return s.id === spk.id; })[0]; }, spk.id).concat(this.lookPanel(spk), this.statusButtons(spk)); }
    }
    else if (sel.kind === 'clip') kids = this.clipPanel();
    else if (sel.kind === 'track') kids = this.trackPanel(); else if (sel.kind === 'preset') kids = this.presetPanel();
    else if (sel.kind === 'cue') kids = this.cuePanel();
    else if (sel.kind === 'media') kids = this.mediaPanel();
    else {
      title.textContent = 'Project settings';
      kids = this.fields(F.project, function (pp) { return pp; }, 'project');
    }
    U.append(host, kids);
    this.lastKey = sel.kind + ':' + sel.ids.join(',');
    if (same) host.scrollTop = keep;
  };
  Inspector.prototype.elementHeader = function (el) {
    var app = this.app, p = app.store.project;
    var scene = S.sceneOf(p, el);
    return h('div', [
      h('div.evinfo', [S.TYPES[el.type].icon + '  ' + S.TYPES[el.type].label.toUpperCase() + (scene && el.type !== 'scene' ? '  ·  in "' + scene.name + '"' : '') + '  ·  id ' + el.id]),
      el.type === 'scene' ? null : h('div.row', [
        h('button.btn.small', { title: 'Place a "show" for this element at the playhead / record it (V)', on: { click: function () { app.actions.trigger(app, 'element.toggle'); } } }, 'Reveal / hide  (V)'),
        h('button.btn.small', { title: 'Camera move to this element (F)', on: { click: function () { app.actions.trigger(app, 'camera.focus'); } } }, 'Camera to it  (F)'),
        h('button.btn.small', { title: 'Focus effects on this element: dim / spotlight / glow ... (G). Shift+G clears the focus.', on: { click: function () { app.actions.trigger(app, 'focus.on'); } } }, 'Focus  (G)'),
        h('button.btn.small', { title: 'Copy this element (and what is inside it) so you can paste it into another project (Ctrl+C / Ctrl+V)', on: { click: function () { app.copyElements(); } } }, 'Copy'),
        h('button.btn.small', { on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate'),
        h('button.btn.small', { title: 'Save as a reusable element preset (Library in the Scenes tab)', on: { click: function () { TBE.library && TBE.library.savePreset(app, [el.id]); } } }, 'Save as preset'),
        h('button.btn.small.warn', { on: { click: function () { app.deleteSelection(); } } }, 'Delete')
      ]),
      el.groupId && S.find(p, el.groupId) ? h('div.hint', ['⧉ Member of the group "' + S.find(p, el.groupId).name + '". ', h('a', { href: '#', on: { click: function (e) { e.preventDefault(); app.sel.set('element', [el.groupId]); } } }, 'Select the group')]) : null,
      el.type === 'scene' ? h('div.row', [
        h('button.btn.small', { title: 'Copy this scene with everything in it', on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate scene'),
        h('button.btn.small', { title: 'Save this scene as a reusable template (Library in the Scenes tab)', on: { click: function () { TBE.library && TBE.library.saveTemplate(app, el.id); } } }, 'Save as template'),
        h('button.btn.small.warn', { on: { click: function () { app.deleteSelection(); } } }, 'Delete scene')
      ]) : null
    ].concat(el.type !== 'scene' && el.type !== 'group' ? this.moveToScene([el]) : []));
  };

  /* ---------- evidence inspection buttons (open / expand / play / freeze / return / close) ---------- */
  /* ---------- typography presets + phone readability (1.0) ---------- */
  var TYPO = [
    { id: 'headline', l: 'Headline', v: { font: 'Barlow Condensed', size: 96, weight: 700, spacing: 0.05, lineHeight: 1.0, upper: true } },
    { id: 'title', l: 'Section title', v: { font: 'Barlow Condensed', size: 64, weight: 700, spacing: 0.08, lineHeight: 1.05, upper: true } },
    { id: 'callout', l: 'Phone-safe callout', v: { font: 'Barlow Condensed', size: 54, weight: 700, spacing: 0.06, lineHeight: 1.05, upper: true, outline: 2, bgOpacity: 0.55, pad: 10 } },
    { id: 'lower', l: 'Lower third', v: { font: 'IBM Plex Mono', size: 32, weight: 500, spacing: 0.12, lineHeight: 1.2, upper: true, bgOpacity: 0.7, pad: 14 } },
    { id: 'readout', l: 'Readout / body', v: { font: 'IBM Plex Mono', size: 30, weight: 400, spacing: 0.02, lineHeight: 1.35, upper: false } },
    { id: 'osd', l: 'Monitor OSD', v: { font: 'VT323', size: 44, weight: 400, spacing: 0.06, lineHeight: 1.1, upper: true } },
    { id: 'caption', l: 'Small caption (detail)', v: { font: 'IBM Plex Mono', size: 22, weight: 500, spacing: 0.14, lineHeight: 1.2, upper: true } }
  ];
  Inspector.TYPO = TYPO;
  /* size of the element's text in pixels of the 1920x1080 output at the playhead (camera, scale, perspective) */
  Inspector.prototype.textPx = function (el, size) {
    var R = this.app.preview && this.app.preview.R;
    if (!R || !R.matrixOf) return size;
    try {
      var e2 = R.effEl ? R.effEl(el) : el, M = R.matrixOf(e2), C = TBE.camera;
      var a = C.project(M, 0, 0, 0), b = C.project(M, 0, 100, 0), c = C.project(M, 100, 0, 0);
      var k = Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - a.x, c.y - a.y)) / 100;
      return isFinite(k) && k > 0 ? size * k : size;
    } catch (e) { return size; }
  };
  Inspector.prototype.readHint = function (el) {
    var size = el.type === 'text' ? el.size : el.labelSize;
    if (!size || (el.type !== 'text' && !el.label)) return [];
    var px = Math.round(this.textPx(el, size)), app = this.app;
    var verdict = px >= 40 ? ['ok', 'comfortable on a phone'] : px >= 28 ? ['mid', 'readable when the video is full-screen on a phone'] : ['low', 'too small for phones - fine for background detail'];
    var cam = app.preview && (app.preview.cameraOverride || document.getElementById('optFlat').checked) ? ' (editor camera - the output camera may differ)' : '';
    return [h('div.readhint.' + verdict[0], { title: 'Rule of thumb for 1080p videos watched on phones: about 40 px or more is comfortable, below about 28 px only works as background detail. Measured with the camera at the playhead; select the element again after moving the playhead to update.' },
      [h('b', '≈ ' + px + ' px'), ' on the 1080p output at the playhead' + cam + ' - ' + verdict[1] + '.'])];
  };
  Inspector.prototype.typoPanel = function (el) {
    var app = this.app, id = el.id;
    var sel = h('select', [h('option', { value: '' }, 'Apply a type style…')].concat(TYPO.map(function (t) { return h('option', { value: t.id }, t.l + ' - ' + t.v.font + ' ' + t.v.size + ' px'); })));
    sel.addEventListener('change', function () {
      var t = TYPO.filter(function (x) { return x.id === sel.value; })[0];
      sel.blur();
      if (!t) return;
      app.store.commit('Type style: ' + t.l, function (pp) { var x = S.find(pp, id); if (x) Object.keys(t.v).forEach(function (k) { x[k] = t.v[k]; }); }, { source: 'inspector', rerender: true });
      app.toast('Type style "' + t.l + '" applied (colours unchanged). Ctrl+Z to undo.');
    });
    return [h('div.fgroup', 'Type style'), h('div.field', { title: 'Sets font, size, weight, spacing and case in one step. Colours and the text stay as they are.' }, [h('label', 'Preset'), sel])].concat(this.readHint(el));
  };

  Inspector.prototype.evidencePanel = function (el) {
    var app = this.app, p = app.store.project, A = TBE.actions, vid = A.isVideo(p, el);
    if (!(BOXED(el) || el.type === 'marker')) return [];
    var b = function (id, label) { var k = A.keyLabel(A.bindingFor(app, id)); return h('button.btn.small', { title: A.byId[id].label + (k ? '  [' + k + ']' : ''), on: { click: function () { A.trigger(app, id); } } }, label + (k ? '  (' + k + ')' : '')); };
    var out = [h('div.fgroup', 'Inspect')];
    out.push(h('div.row.wrap', [b('evidence.open', 'Open'), b('evidence.expand', 'Expand'), b('evidence.return', 'Return'), vid ? b('evidence.play', 'Play / pause') : null, vid ? b('evidence.freeze', 'Freeze') : null, b('evidence.close', 'Close')]));
    if (vid) {
      // "at the playhead, show the footage from source time X" - one precise footage event
      var fps = p.settings.fps, src = h('input', { type: 'text', value: '0', style: { width: '80px' }, title: 'Time in the video file: 42 or 00:42:00' });
      var cmd = h('select', [h('option', { value: 'play' }, 'play from'), h('option', { value: 'pause' }, 'hold at'), h('option', { value: 'freeze' }, 'freeze at')]);
      out.push(h('div.field', { title: 'Places (EDIT) or records (DIRECTOR) a footage event at the playhead: from this moment the panel shows the file from that source time.' }, [h('label', 'At the playhead'), h('div.inl', [cmd, src,
        h('button.btn.small', { on: { click: function () { var v = U.parseTime(src.value, 30); if (!isFinite(v)) { app.toast('Type a source time, e.g. 42 or 00:42:00'); return; } A.perform(app, [{ a: 'video', target: el.id, p: { cmd: cmd.value, src: Math.max(0, v) } }], { label: 'footage ' + el.name }); } } }, 'Place')])]));
    }
    return out;
  };

  /* ---------- always-on effects of an element / group / scene + timed effect at the playhead ---------- */
  Inspector.prototype.elFxPanel = function (el) {
    var app = this.app, p = app.store.project, id = el.id, fx = el.fx || {};
    var commitF = function (label, fn, rr, co) { app.store.commit(label, function (pp) { var x = S.find(pp, id); if (x) { x.fx = x.fx || {}; fn(x.fx); } }, { source: 'inspector', rerender: rr, coalesce: co }); };
    var out = [h('div.fgroup', 'Effects' + (el.type === 'group' ? ' (all members)' : el.type === 'scene' ? ' (all its elements)' : ''))];
    out.push(h('div.hint', 'Always-on effects on ' + (el.type === 'group' ? 'this group' : el.type === 'scene' ? 'this scene' : 'this element only') + '. For a burst at one moment use "Effect at playhead" (it becomes a timeline event you can move, lengthen and switch off).'));
    var kinds = S.FX_ELEMENT;
    Object.keys(fx).forEach(function (k) {
      var c = fx[k]; if (!c || kinds.indexOf(k) < 0) return;
      var on = h('input', { type: 'checkbox', checked: !!c.on });
      on.addEventListener('change', function () { commitF('Effect on/off', function (f) { f[k].on = on.checked; }, false); });
      var amt = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: c.amount == null ? 0.6 : c.amount });
      amt.addEventListener('input', function () { commitF('Effect amount', function (f) { f[k].amount = parseFloat(amt.value); }, false, 'fxa:' + id + k); });
      var col = h('input', { type: 'color', value: c.color || S.FX_DEFAULT_COLOR[k] || '#ffffff', title: 'Colour (glow, highlight, scan, warning)' });
      col.addEventListener('change', function () { commitF('Effect colour', function (f) { f[k].color = col.value; }, false); });
      out.push(h('div.fxrow', [on, h('span.fxn', S.FX_LABEL[k]), amt, ['glow', 'highlight', 'scan', 'warn'].indexOf(k) >= 0 ? col : h('span'),
        h('button.btn.small.ghost', { title: 'Remove', on: { click: function () { commitF('Remove effect', function (f) { delete f[k]; }, true); } } }, '✕')]));
    });
    var add = h('select', [h('option', { value: '' }, '+ Add always-on effect…')].concat(kinds.filter(function (k) { return !fx[k]; }).map(function (k) { return h('option', { value: k }, S.FX_LABEL[k]); })));
    add.addEventListener('change', function () { var k = add.value; if (k) commitF('Add effect', function (f) { f[k] = { on: true, amount: 0.6 }; }, true); });
    var burst = h('select', S.FX_KINDS.filter(function (k) { return !S.FX_CAMERA[k[0]] || k[0] === 'shake'; }).map(function (k) { return h('option', { value: k[0] }, k[1]); }));
    out.push(h('div.row', [add]));
    out.push(h('div.field', [h('label', 'Effect at playhead'), h('div.inl', [burst, h('button.btn.small', { title: 'EDIT: placed at the playhead. DIRECTOR: recorded while REC runs.', on: { click: function () { TBE.actions.perform(app, [{ a: 'fx', target: id, p: { kind: burst.value, amount: 0.8 }, d: 1 }], { label: S.FX_LABEL[burst.value] }); } } }, 'Place 1 s')])]));
    return out;
  };

  /* ---------- group: members, select, ungroup ---------- */
  Inspector.prototype.groupPanel = function (g) {
    var app = this.app, p = app.store.project;
    var members = p.elements.filter(function (e) { return e.groupId === g.id; });
    var out = [h('div.hint', 'A group moves, duplicates, hides and animates its members together. Click a member in the preview to select the whole group; Alt+click (or the Scenes tab) picks a single member to edit it.')];
    out.push(h('div.cuecopies', members.map(function (m) { return h('div.cc', { title: 'Select only this member', on: { click: function () { app.sel.set('element', [m.id]); } } }, (S.TYPES[m.type].icon || '') + ' ' + m.name); })));
    out.push(h('div.row.wrap', [
      h('button.btn.small', { title: 'Select every member (drag one in the preview to move them all)', on: { click: function () { app.sel.set('element', members.map(function (m) { return m.id; })); } } }, 'Select members'),
      h('button.btn.small', { on: { click: function () { app.ungroupElements([g.id]); } } }, 'Ungroup (Ctrl+Shift+G)'),
      h('button.btn.small', { title: 'Duplicate the group with all its members', on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate'),
      h('button.btn.small', { title: 'Save the group with its members as a reusable element preset', on: { click: function () { TBE.library && TBE.library.savePreset(app, [g.id]); } } }, 'Save as preset'),
      h('button.btn.small.warn', { title: 'Delete the group AND its members', on: { click: function () { app.sel.set('element', [g.id].concat(members.map(function (m) { return m.id; }))); app.deleteSelection(); } } }, 'Delete with members')
    ]));
    return out;
  };

  /* ---------- several elements selected: batch tools ---------- */
  Inspector.prototype.batchPanel = function () {
    var app = this.app, p = app.store.project, ids = app.sel.ids.slice();
    var els = ids.map(function (id) { return S.find(p, id); }).filter(Boolean);
    var batch = function (label, fn) { app.store.commit(label, function (pp) { ids.forEach(function (id) { var x = S.find(pp, id); if (x) fn(x, pp); }); }, { source: 'inspector', rerender: true }); };
    var grp = els[0] && els[0].groupId && els.every(function (e) { return e.groupId === els[0].groupId; }) ? S.find(p, els[0].groupId) : null;
    var out = [h('div.hint', els.length + ' elements selected' + (grp ? ' - all members of the group "' + grp.name + '"' : '') + '. Drag any of them in the preview to move them together.')];
    if (grp) out.push(h('div.row', [h('button.btn.small', { on: { click: function () { app.sel.set('element', [grp.id]); } } }, 'Select the group itself')]));
    var allOn = els.every(function (e) { return e.enabled; }), allLocked = els.every(function (e) { return e.locked; });
    out.push(h('div.row.wrap', [
      h('button.btn.small', { title: 'Show / hide them at the playhead (V)', on: { click: function () { app.actions.trigger(app, 'element.toggle'); } } }, 'Reveal / hide (V)'),
      h('button.btn.small', { on: { click: function () { batch(allOn ? 'Disable elements' : 'Enable elements', function (x) { x.enabled = !allOn; }); } } }, allOn ? 'Disable' : 'Enable'),
      h('button.btn.small', { on: { click: function () { batch(allLocked ? 'Unlock elements' : 'Lock elements', function (x) { x.locked = !allLocked; }); } } }, allLocked ? 'Unlock' : 'Lock'),
      h('button.btn.small', { title: 'Ctrl+G', on: { click: function () { app.groupElements(); } } }, 'Group (Ctrl+G)'),
      grp ? h('button.btn.small', { on: { click: function () { app.ungroupElements([grp.id]); } } }, 'Ungroup') : null,
      h('button.btn.small', { on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate'),
      h('button.btn.small', { on: { click: function () { app.copyElements(); } } }, 'Copy'),
      h('button.btn.small', { title: 'Save these elements as a reusable element preset (Library in the Scenes tab)', on: { click: function () { TBE.library && TBE.library.savePreset(app, ids); } } }, 'Save as preset'),
      h('button.btn.small.warn', { on: { click: function () { app.deleteSelection(); } } }, 'Delete')
    ]));
    out = out.concat(this.moveToScene(els));
    return out;
  };
  /* move elements that sit directly in a scene to another scene (map children move with their map) */
  Inspector.prototype.moveToScene = function (els) {
    var app = this.app, p = app.store.project;
    var movable = els.filter(function (e) { var par = S.find(p, e.parentId); return e.type !== 'scene' && par && par.type === 'scene'; });
    if (!movable.length) return [];
    var sc = h('select', S.scenes(p).map(function (s) { return h('option', { value: s.id }, s.name); }));
    return [h('div.field', { title: 'Markers / routes inside a map stay with their map. Timeline events and groups are kept.' }, [h('label', 'Move to scene'), h('div.inl', [sc, h('button.btn.small', { on: { click: function () { app.moveToScene(movable.map(function (e) { return e.id; }), sc.value); } } }, 'Move')])])];
  };

  /* start / end times of an element in the active take (its show / hide events) */
  Inspector.prototype.timingPanel = function (el) {
    var app = this.app, p = app.store.project, fps = p.settings.fps, take = S.activeTake(p);
    var evs = take.events.filter(function (e) { return e.target === el.id && (e.a === 'show' || e.a === 'hide' || e.a === 'focus'); }).sort(function (a, b) { return a.t - b.t; });
    var out = [h('div.fgroup', 'Timing in "' + take.name + '"')];
    out.push(h('div.hint', el.startVisible ? 'Appears with its scene. Add a Hide to end it, or untick "Appears with its scene" to start it with a Show.' : 'Waits for a Show (deck button, V key, or a timeline event).'));
    evs.forEach(function (ev) {
      var tIn = h('input', { type: 'text', value: U.fmtTC(ev.t, fps), style: { width: '96px' } });
      var apply = function () { var v = U.parseTime(tIn.value, fps); if (isFinite(v)) app.store.commit('Event time', function (pp) { S.activeTake(pp).events.forEach(function (e) { if (e.id === ev.id) e.t = Math.max(0, pp.settings.snap ? U.snap(v, fps) : v); }); }, { source: 'inspector', rerender: true }); };
      tIn.addEventListener('change', apply);
      out.push(h('div.strow', [h('span.mono', { style: { width: '62px' } }, ev.a.toUpperCase()), tIn,
        h('button.btn.small.ghost', { title: 'Jump there', on: { click: function () { app.transport.seek(ev.t); } } }, '⏵'),
        h('button.btn.small.ghost', { title: 'Select on the timeline', on: { click: function () { app.sel.set('event', [ev.id]); } } }, 'edit'),
        h('button.btn.small.ghost', { title: 'Delete', on: { click: function () { app.store.commit('Delete event', function (pp) { var tk = S.activeTake(pp); tk.events = tk.events.filter(function (e) { return e.id !== ev.id; }); }, { rerender: true }); } } }, '✕')]));
    });
    var at = function (a) { return function () { var T = app.transport.now(); app.store.commit((a === 'show' ? 'Show ' : 'Hide ') + el.name + ' at ' + U.fmtTC(T, fps), function (pp) { S.activeTake(pp).events.push(S.newEvent(p.settings.snap ? U.snap(T, fps) : T, a, el.id, {}, null, null, 'manual')); }, { rerender: true }); }; };
    out.push(h('div.row', [h('button.btn.small', { on: { click: at('show') } }, '+ Show at playhead'), h('button.btn.small', { on: { click: at('hide') } }, '+ Hide at playhead')]));
    return out;
  };

  /* timeline event(s) */
  Inspector.prototype.eventsPanel = function () {
    var app = this.app, p = app.store.project, take = S.activeTake(p), fps = p.settings.fps;
    var evs = take.events.filter(function (e) { return app.sel.has(e.id); });
    document.getElementById('rightTitle').textContent = evs.length === 1 ? 'Timeline event' : evs.length + ' events';
    if (!evs.length) return [h('div.hint', 'Nothing selected.')];
    var out = [];
    var commitEv = function (label, fn, rr, co) { app.store.commit(label, function (pp) { S.activeTake(pp).events.forEach(function (e) { if (app.sel.has(e.id)) fn(e, pp); }); }, { source: 'inspector', rerender: rr, coalesce: co }); };
    if (evs.length > 1) {
      out.push(h('div.hint', evs.length + ' events selected. Drag them on the timeline, or shift them all:'));
      var sh = h('input', { type: 'text', value: '0.5' });
      out.push(h('div.field', [h('label', 'Shift by (s)'), h('div.inl', [sh,
        h('button.btn.small', { on: { click: function () { var d = U.parseTime(sh.value, fps); if (isFinite(d)) commitEv('Shift events', function (e) { e.t = Math.max(0, p.settings.snap ? U.snap(e.t + d, fps) : e.t + d); }, true); } } }, 'Later'),
        h('button.btn.small', { on: { click: function () { var d = U.parseTime(sh.value, fps); if (isFinite(d)) commitEv('Shift events', function (e) { e.t = Math.max(0, p.settings.snap ? U.snap(e.t - d, fps) : e.t - d); }, true); } } }, 'Earlier')])]));
      var grouped = evs.length > 1 && evs[0].batch && evs.every(function (e) { return e.batch === evs[0].batch; });
      var allOff = evs.every(function (e) { return e.off; });
      out.push(h('div.row', [
        h('button.btn', { title: 'Group (Ctrl+G): clicking one of them selects all, dragging moves them together', on: { click: function () { app.groupEvents(true); } } }, grouped ? 'Grouped ✓' : 'Group'),
        h('button.btn', { title: 'Ungroup (Ctrl+Shift+G)', disabled: !evs.some(function (e) { return e.batch; }), on: { click: function () { app.groupEvents(false); } } }, 'Ungroup'),
        h('button.btn', { title: 'Switch the events off without deleting them (they stay on the timeline, struck through)', on: { click: function () { commitEv(allOff ? 'Enable events' : 'Disable events', function (e) { if (allOff) delete e.off; else e.off = true; }, true); } } }, allOff ? 'Enable' : 'Disable')
      ]));
      out.push(h('div.row', [h('button.btn', { on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate'), h('button.btn.warn', { on: { click: function () { app.deleteSelection(); } } }, 'Delete')]));
      return out;
    }
    var ev = evs[0];
    out.push(h('div.evinfo', [TBE.actions.describe(p, ev), h('br'), 'source: ' + ({ director: 'recorded in Director Mode', manual: 'placed in Edit mode', demo: 'demo take', live: 'live' }[ev.src] || ev.src || 'manual') + (ev.batch && take.events.filter(function (e) { return e.batch === ev.batch; }).length > 1 ? '  ·  in a group (Ctrl+G / Ctrl+Shift+G)' : '')]));
    var onBox = h('input', { type: 'checkbox', checked: !ev.off });
    onBox.addEventListener('change', function () { commitEv(onBox.checked ? 'Enable event' : 'Disable event', function (e) { if (onBox.checked) delete e.off; else e.off = true; }, true); });
    out.push(h('div.field', [h('label', { title: 'Off = kept on the timeline but ignored (try a take without it, nothing is lost).' }, 'Enabled'), onBox]));
    // time (timecode)
    var tIn = h('input', { type: 'text', value: U.fmtTC(ev.t, fps), title: 'Type 16.4  or  00:16:12 (min:sec:frame)  or  492f' });
    var applyT = function () { var v = U.parseTime(tIn.value, fps); if (isFinite(v)) commitEv('Event time', function (e) { e.t = Math.max(0, p.settings.snap ? U.snap(v, fps) : v); }, true); else tIn.value = U.fmtTC(ev.t, fps); };
    tIn.addEventListener('change', applyT);
    tIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { applyT(); tIn.blur(); } });
    var nudge = function (d) { return h('button.btn.small', { on: { click: function () { commitEv('Nudge event', function (e) { e.t = Math.max(0, U.snap(e.t + d, fps)); }, true, 'nudge:' + ev.id); } } }, d > 0 ? '+1f' : '-1f'); };
    out.push(h('div.fgroup', 'Timing'));
    out.push(h('div.field', [h('label', { title: 'MM:SS:FF at ' + fps + ' fps (the timeline frame grid). You can also type seconds (16.4) or frames (' + Math.round(16.4 * fps) + 'f).' }, 'Time'), h('div.inl', [tIn, nudge(-1 / fps), nudge(1 / fps)])]));
    out.push(h('div.row', [h('button.btn.small', { on: { click: function () { app.transport.seek(ev.t); } } }, 'Go to event'), h('button.btn.small', { on: { click: function () { var t = app.transport.now(); commitEv('Move event to playhead', function (e) { e.t = p.settings.snap ? U.snap(t, fps) : t; }, true); } } }, 'Move to playhead')]));
    var targets = p.elements.map(function (el) { return [el.id, (el.type === 'scene' ? '▦ ' : '   ') + el.name]; });
    var selectRow = function (label, options, value, onSet) {
      var s = h('select', options.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(value) }, o[1]); }));
      s.addEventListener('change', function () { onSet(s.value); });
      return h('div.field', [h('label', label), s]);
    };
    var numRow = function (label, value, ph, onSet, tip) {
      var n = h('input', { type: 'number', step: 0.05, min: 0, value: value == null ? '' : value, placeholder: ph || '' });
      n.addEventListener('change', function () { var v = n.value === '' ? null : parseFloat(n.value); onSet(isFinite(v) ? v : null); });
      return h('div.field', [h('label', tip ? { title: tip } : null, label), n]);
    };
    if (ev.a === 'show' || ev.a === 'hide') {
      out.push(h('div.fgroup', ev.a === 'show' ? 'Show' : 'Hide'));
      out.push(selectRow('Action', [['show', 'Show'], ['hide', 'Hide']], ev.a, function (v) { commitEv('Change action', function (e) { e.a = v; }, true); }));
      out.push(selectRow('Element', targets, ev.target, function (v) { commitEv('Change target', function (e) { e.target = v; }, true); }));
      var el = S.find(p, ev.target);
      var types = el ? (S.ANIMS[el.type] || S.ANIMS.text)[ev.a === 'show' ? 'in' : 'out'] : [];
      out.push(selectRow('Animation', [['', 'Element default']].concat(types.map(function (t) { return [t, S.ANIM_LABELS[t] || t]; })), (ev.p && ev.p.anim) || '', function (v) { commitEv('Change animation', function (e) { e.p = e.p || {}; if (v) e.p.anim = v; else delete e.p.anim; }, true); }));
      out.push(numRow('Length (s)', ev.d, el ? 'default ' + (ev.a === 'show' ? el.anim.in.dur : el.anim.out.dur) : '', function (v) { commitEv('Animation length', function (e) { if (v == null) delete e.d; else e.d = v; }, true); }));
      if (el && el.type === 'scene' && ev.a === 'show') {           // scene transition: the scene's own one, or an override for this change
        var tr = (ev.p && ev.p.trans) || null, eff = U.fill(U.clone(tr || {}), el.transition || {});
        out.push(h('div.fgroup', 'Transition'));
        out.push(h('div.hint', tr ? 'This change uses its own transition.' : 'Uses the scene\'s transition (' + ((S.TRANSITIONS.filter(function (x) { return x[0] === (el.transition || {}).type; })[0] || ['', 'none'])[1]) + '). Change a value to override it for this change only.'));
        var setT = function (k, v) { commitEv('Transition', function (e) { e.p = e.p || {}; e.p.trans = Object.assign({}, e.p.trans || {}); e.p.trans[k] = v; }, true); };
        out.push(selectRow('Type', S.TRANSITIONS, eff.type || 'none', function (v) { setT('type', v); }));
        out.push(numRow('Length (s)', eff.dur, '0.6', function (v) { setT('dur', v == null ? 0.6 : v); }));
        out.push(numRow('Intensity', eff.amount, '0.8', function (v) { setT('amount', v == null ? 0.8 : v); }));
        out.push(numRow('Shift (s)', eff.offset || 0, '0', function (v) { setT('offset', v || 0); }, 'Moves the transition earlier (negative) or later than the scene change.'));
        var tcI = h('input', { type: 'color', value: eff.color || '#000000' });
        tcI.addEventListener('change', function () { setT('color', tcI.value); });
        out.push(h('div.field', [h('label', 'Colour'), tcI]));
        out.push(selectRow('Easing', U.EASING_LABELS, eff.ease || 'inOutCubic', function (v) { setT('ease', v); }));
        if (tr) out.push(h('div.row', [h('button.btn.small.ghost', { on: { click: function () { commitEv('Transition', function (e) { if (e.p) delete e.p.trans; }, true); } } }, 'Use the scene\'s transition')]));
      }
    } else if (ev.a === 'video' || ev.a === 'xform' || ev.a === 'fx') {
      out.push(h('div.fgroup', { video: 'Footage', xform: 'Expand / return / move', fx: 'Effect' }[ev.a]));
      if (ev.a !== 'fx') out.push(selectRow('Element', p.elements.filter(function (x) { return ev.a === 'video' ? x.type === 'media' : x.type !== 'scene' && x.type !== 'group'; }).map(function (x) { return [x.id, x.name]; }), ev.target, function (v) { commitEv('Change target', function (e) { e.target = v; }, true); }));
      var fxTargets = p.elements.map(function (x) { return [x.id, (x.type === 'scene' ? '▦ ' : x.type === 'group' ? '⧉ ' : '') + x.name]; });
      out = out.concat(this.paramRows(ev.a, ev, function (fn, rr) { commitEv('Change ' + ev.a, function (e) { fn(e); }, rr !== false); }, { targets: ev.a === 'fx' ? fxTargets : null }));
      if (ev.a === 'video') out.push(h('div.hint', 'Footage events act on the panel\'s current appearance: when it is shown again it starts from its own settings (Autoplay, In-point). Seeking or replaying always shows the same frame.'));
      if (ev.a === 'xform' && ev.p && ev.p.expand) out.push(h('div.hint', 'Where it expands to is set on the element (Expand section) - or drag / resize the element in the preview while it is expanded.'));
    } else if (ev.a === 'camera') {
      out.push(h('div.fgroup', ev.p.kf ? 'Camera keyframe' : 'Camera move'));
      var kfb = h('input', { type: 'checkbox', checked: !!ev.p.kf });
      kfb.addEventListener('change', function () { commitEv('Keyframe', function (e) { if (kfb.checked) e.p.kf = true; else delete e.p.kf; }, true); });
      out.push(h('div.field', [h('label', { title: 'Keyframe: the camera ARRIVES at this view at this time, gliding from the previous camera view. Off: the move STARTS here and takes "Move time".' }, 'Keyframe (arrive here)'), kfb]));
      var mode = ev.p.frame ? 'frame' : ev.p.pose ? 'pose' : 'preset';
      out.push(selectRow('Move to', [['preset', 'A camera preset'], ['frame', 'Frame an element'], ['pose', 'A fixed view (captured)']], mode, function (v) {
        commitEv('Camera target', function (e) {
          var keepPreset = e.p.preset, kf = e.p.kf;
          if (v === 'preset') e.p = { preset: keepPreset || p.camera.presets[0].id };
          else if (v === 'frame') e.p = { frame: (app.sel.kind === 'element' && app.sel.first()) || (p.elements.filter(function (x) { return x.type !== 'scene'; })[0] || {}).id, pad: 1.5 };
          else e.p = { pose: U.clone(app.preview.currentCamera()) };
          if (kf) e.p.kf = true;              // a keyframe stays a keyframe
        }, true);
      }));
      if (mode === 'preset') out.push(selectRow('Preset', p.camera.presets.map(function (c, i) { return [c.id, (i < 8 ? (i + 1) + '. ' : '') + c.name]; }), ev.p.preset, function (v) { commitEv('Camera preset', function (e) { e.p.preset = v; }, true); }));
      if (mode === 'frame') {
        out.push(selectRow('Element', p.elements.filter(function (x) { return x.type !== 'scene'; }).map(function (x) { return [x.id, x.name]; }), ev.p.frame, function (v) { commitEv('Camera target', function (e) { e.p.frame = v; }, true); }));
        out.push(numRow('Padding', ev.p.pad, '1.5', function (v) { commitEv('Camera padding', function (e) { e.p.pad = v || 1.5; }, true); }, 'How much space around the element. 1 = tight, 3 = wide.'));
        out.push(selectRow('Keep angle of', [['', 'Current camera angle']].concat(p.camera.presets.map(function (c) { return [c.id, c.name]; })), ev.p.preset || '', function (v) { commitEv('Camera angle', function (e) { if (v) e.p.preset = v; else delete e.p.preset; }, true); }));
      }
      if (mode === 'pose') {
        out.push(h('div.row', [h('button.btn.small', { title: 'Store the camera currently shown in the preview', on: { click: function () { commitEv('Capture camera view', function (e) { e.p.pose = U.clone(app.preview.currentCamera()); }, true); } } }, 'Capture current view'),
          h('button.btn.small', { title: 'Show this view in the preview to adjust it (Camera tab sliders), then Capture', on: { click: function () { app.preview.setCameraOverride(U.clone(ev.p.pose)); app.panels.show('camera'); } } }, 'Edit view…')]));
        var pz = ev.p.pose || {};
        [['x', 'X'], ['y', 'Y'], ['tz', 'Depth'], ['zoom', 'Zoom'], ['rx', 'Tilt X °'], ['ry', 'Turn Y °'], ['rz', 'Roll Z °'], ['persp', 'Lens']].forEach(function (k2) {
          out.push(numRow(k2[1], U.round(pz[k2[0]], 3), '', function (v) { if (v != null) commitEv('Camera ' + k2[1], function (e) { e.p.pose = TBE.camera.normalize(Object.assign({}, e.p.pose, (function () { var o = {}; o[k2[0]] = v; return o; })())); }, true); }));
        });
      }
      out.push(numRow(ev.p.kf ? 'Transition (s)' : 'Move time (s)', ev.d, ev.p.kf ? 'whole gap' : 'preset default', function (v) { commitEv('Move time', function (e) { if (v == null) delete e.d; else e.d = v; }, true); }, ev.p.kf ? 'Empty = glide during the whole time since the previous camera move. A number = only the last N seconds before this keyframe.' : null));
      out.push(h('div.row', [h('button.btn.small', { title: 'Play the 2 s before this camera event', on: { click: function () { var T = Math.max(0, ev.t - (ev.p.kf ? Math.min(ev.d || 3, 3) : 0.5)); app.transport.seek(T); app.transport.play(T); setTimeout(function () { if (app.transport.now() > ev.t + 1.5) app.transport.pause(); }, (ev.t - T + (ev.p.kf ? 0.6 : (ev.d || 1.2) + 0.4)) * 1000); } } }, '▶ Preview move')]));
      out.push(selectRow('Easing', [['', 'Preset default']].concat(U.EASING_LABELS), ev.e || '', function (v) { commitEv('Easing', function (e) { if (v) e.e = v; else delete e.e; }, true); }));
    } else if (ev.a === 'status') {
      out.push(h('div.fgroup', 'Status badge'));
      out.push(selectRow('Speaker', [['', 'Every speaker']].concat(p.speakers.map(function (s) { return [s.id, s.name]; })), ev.p.speaker || '', function (v) { commitEv('Status speaker', function (e) { if (v) e.p.speaker = v; else delete e.p.speaker; }, true); }));
      out.push(selectRow('Status', (p.statuses || []).map(function (x) { return [x.id, x.label]; }).concat([['default', 'Back to the speaker\'s default'], ['auto', 'Automatic (TRANSMITTING / CONNECTED)']]), ev.p.status, function (v) { commitEv('Status', function (e) { e.p.status = v; }, true); }));
      var stl = h('input', { type: 'text', value: ev.p.label || '', placeholder: 'status text (optional)' });
      stl.addEventListener('change', function () { var v = stl.value.trim().toUpperCase(); commitEv('Status text', function (e) { if (v) e.p.label = v; else delete e.p.label; }, true); });
      out.push(h('div.field', [h('label', { title: 'Show different text for this moment only, e.g. ANALYZING or IN PURSUIT' }, 'Custom text'), stl]));
      var stc = h('input', { type: 'color', value: ev.p.color || ((p.statuses || []).filter(function (x) { return x.id === ev.p.status; })[0] || {}).color || '#a59d8e' });
      stc.addEventListener('input', function () { commitEv('Status colour', function (e) { e.p.color = stc.value; }, false, 'stc:' + ev.id); });
      out.push(h('div.field', [h('label', 'Custom colour'), h('div.inl', [stc, h('button.btn.small.ghost', { title: 'Use the status colour', on: { click: function () { commitEv('Status colour', function (e) { delete e.p.color; }, true); } } }, '↺')])]));
    } else if (ev.a === 'focus' || ev.a === 'unfocus') {
      out.push(h('div.fgroup', ev.a === 'focus' ? 'Focus' : 'Clear focus'));
      out.push(selectRow('Action', [['focus', 'Focus on an element'], ['unfocus', 'Clear the focus']], ev.a, function (v) { commitEv('Focus action', function (e) { e.a = v; if (v === 'unfocus') e.target = null; else if (!e.target) e.target = (p.elements.filter(function (x) { return x.type !== 'scene'; })[0] || {}).id; }, true); }));
      if (ev.a === 'focus') out.push(selectRow('Element', p.elements.filter(function (x) { return x.type !== 'scene'; }).map(function (x) { return [x.id, x.name]; }), ev.target, function (v) { commitEv('Focus target', function (e) { e.target = v; }, true); }));
      out.push(numRow('Fade (s)', ev.d, 'default ' + (p.focus ? p.focus.dur : 0.6), function (v) { commitEv('Focus fade', function (e) { if (v == null) delete e.d; else e.d = v; }, true); }));
      out = out.concat(this.fxEditor(ev.p.fx, function (fn, quiet) { commitEv('Focus effects', function (e) { e.p.fx = e.p.fx || {}; fn(e.p.fx); }, !quiet, quiet ? 'fx:' + ev.id : null); }));
    } else if (ev.a === 'shake') {
      out.push(h('div.fgroup', 'Camera shake'));
      out.push(numRow('Length (s)', ev.d, '0.8', function (v) { commitEv('Shake length', function (e) { if (v == null) delete e.d; else e.d = v; }, true); }));
      out.push(numRow('Strength (px)', ev.p.amount, '14', function (v) { commitEv('Shake strength', function (e) { if (v == null) delete e.p.amount; else e.p.amount = v; }, true); }));
      out.push(numRow('Speed (Hz)', ev.p.freq, '9', function (v) { commitEv('Shake speed', function (e) { if (v == null) delete e.p.freq; else e.p.freq = v; }, true); }));
    } else if (ev.a === 'speaker') {
      out.push(h('div.fgroup', 'Active speaker'));
      out.push(selectRow('Speaker', p.speakers.map(function (s) { return [s.id, s.name]; }), ev.p.speaker, function (v) { commitEv('Change speaker', function (e) { e.p.speaker = v; }, true); }));
      out.push(selectRow('Panel', [['', 'All communication panels']].concat(p.elements.filter(function (x) { return x.type === 'comms'; }).map(function (x) { return [x.id, x.name]; })), ev.target || '', function (v) { commitEv('Change panel', function (e) { e.target = v || null; }, true); }));
    }
    out.push(h('div.sep'));
    out.push(h('div.row', [h('button.btn', { on: { click: function () { app.duplicateSelection(); } } }, 'Duplicate (+1 s)'), h('button.btn.warn', { on: { click: function () { app.deleteSelection(); } } }, 'Delete')]));
    return out;
  };

  /* camera preset */
  Inspector.prototype.presetPanel = function () {
    var app = this.app, p = app.store.project, id = app.sel.first();
    var idx = p.camera.presets.map(function (c) { return c.id; }).indexOf(id), pr = p.camera.presets[idx];
    if (!pr) return [];
    document.getElementById('rightTitle').textContent = 'Camera preset';
    var getP = function (pp) { return pp.camera.presets.filter(function (c) { return c.id === id; })[0]; };
    var key = idx < 8 ? TBE.actions.keyLabel(TBE.actions.bindingFor(app, 'camera.' + (idx + 1))) : '';
    var out = [h('div.evinfo', idx < 8 ? 'Slot ' + (idx + 1) + (key ? '  ·  key ' + key : '') + (p.camera.start === id ? '  ·  START CAMERA' : '') : 'No hotkey slot (only presets 1-8 have keys)')];
    out.push(h('div.row', [
      h('button.btn.small', { title: 'Show this view in the preview (does not change the timeline)', on: { click: function () { app.preview.setCameraOverride(TBE.Evaluator.presetPose(p, pr)); } } }, 'Preview'),
      h('button.btn.small', { title: 'Store the camera currently shown in the preview into this preset', on: { click: function () { var cam = app.preview.currentCamera(); app.store.commit('Update preset ' + pr.name, function (pp) { getP(pp).pose = TBE.camera.normalize(cam); }, { rerender: true }); } } }, 'Set from preview'),
      h('button.btn.small', { on: { click: function () { app.store.commit('Start camera', function (pp) { pp.camera.start = id; }, { rerender: true }); } } }, 'Use as start camera'),
      h('button.btn.small', { title: 'Place a camera move to this preset at the playhead (EDIT) / record it (DIRECTOR)', on: { click: function () { app.actions.perform(app, [{ a: 'camera', p: { preset: id }, d: pr.dur, e: pr.ease }], { label: pr.name }); } } }, 'Use now')
    ]));
    return out.concat(this.fields(F.preset, getP, id));
  };

  /* ---------- editors for footage / move / effect parameters (deck-button actions and timeline events) ----------
     get(): the current {p, d, e, target}, set(fn, rerender): change it */
  Inspector.prototype.paramRows = function (kind, cur, set, opts) {
    var app = this.app, p = app.store.project, S2 = S, out = [], q = cur.p || {};
    opts = opts || {};
    var line = function (label, input, hint) { return h('div.field', { title: hint || '' }, [h('label', label), input]); };
    var sel = function (list, value, onSet) { var s2 = h('select', list.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(value == null ? '' : value) }, o[1]); })); s2.addEventListener('change', function () { onSet(s2.value); }); return s2; };
    var num = function (value, onSet, step, ph) { var n = h('input', { type: 'number', step: step || 0.1, value: value == null ? '' : value, placeholder: ph || '' }); n.addEventListener('change', function () { var v = parseFloat(n.value); onSet(isFinite(v) ? v : null); }); return n; };
    if (kind === 'video') {
      out.push(line('Footage', sel([['play', 'Play'], ['pause', 'Pause'], ['freeze', 'Freeze frame'], ['seek', 'Jump (keep playing / paused)'], ['stop', 'Stop (back to in-point)']].concat(opts.toggle ? [['toggle', 'Play / pause toggle']] : []), q.cmd || 'play', function (v) { set(function (x) { x.p = Object.assign({}, x.p, { cmd: v }); }, true); })));
      out.push(line('Source time (s)', num(q.src, function (v) { set(function (x) { x.p = Object.assign({}, x.p); if (v == null) delete x.p.src; else x.p.src = Math.max(0, v); }); }, 0.04, 'continue'), 'Time IN THE VIDEO FILE to jump to at this moment (e.g. 42 = 00:42). Empty = continue from where it is.'));
      out.push(line('Speed', num(q.rate, function (v) { set(function (x) { x.p = Object.assign({}, x.p); if (v == null || v <= 0) delete x.p.rate; else x.p.rate = v; }); }, 0.05, 'unchanged')));
    } else if (kind === 'xform') {
      var mode = q.home ? 'home' : q.expand ? 'expand' : 'to';
      out.push(line('Move', sel([['expand', 'Expand (element\'s Expand setting)'], ['home', 'Return to its own place / size'], ['to', 'To a custom box']], mode, function (v) {
        set(function (x) {
          var el = S2.find(p, x.target);
          if (v === 'to') x.p = { to: el ? { x: Math.round(el.x), y: Math.round(el.y), w: Math.round(el.w || 0), h: Math.round(el.h || 0), scale: el.scale || 1, rot: el.rot || 0 } : {} };
          else x.p = v === 'home' ? { home: true } : { expand: true };
        }, true);
      })));
      if (mode === 'to') ['x', 'y', 'w', 'h', 'scale', 'rot'].forEach(function (k) {
        out.push(line({ x: 'X', y: 'Y', w: 'Width', h: 'Height', scale: 'Scale', rot: 'Rotation °' }[k], num(q.to ? q.to[k] : null, function (v) { set(function (x) { x.p = Object.assign({}, x.p); x.p.to = Object.assign({}, x.p.to); if (v == null) delete x.p.to[k]; else x.p.to[k] = v; }); }, k === 'scale' ? 0.05 : 1, 'unchanged')));
      });
      out.push(line('Move time (s)', num(cur.d, function (v) { set(function (x) { if (v == null) delete x.d; else x.d = Math.max(0, v); }); }, 0.1, 'element setting')));
      out.push(line('Easing', sel([['', 'Element setting']].concat(U.EASING_LABELS), cur.e, function (v) { set(function (x) { if (v) x.e = v; else delete x.e; }); })));
    } else if (kind === 'fx') {
      out.push(line('Effect', sel(S2.FX_KINDS, q.kind || 'glitch', function (v) { set(function (x) { x.p = Object.assign({}, x.p, { kind: v }); if (S2.FX_CAMERA[v] && v !== 'shake') x.target = null; }, true); })));
      if (opts.targets) out.push(line('On', sel([['', 'Whole picture']].concat(opts.targets), cur.target || '', function (v) { set(function (x) { x.target = v || null; }, true); }), 'An element, a group (all its members) or a scene (all its elements). Camera zoom / whip only work on the whole picture.'));
      out.push(line('Intensity', num(q.amount == null ? 0.8 : q.amount, function (v) { set(function (x) { x.p = Object.assign({}, x.p, { amount: v == null ? 0.8 : U.clamp(v, 0, 2) }); }); }, 0.05)));
      out.push(line('Length (s)', num(cur.d == null ? 1 : cur.d, function (v) { set(function (x) { x.d = v == null ? 1 : Math.max(0.02, v); }); }, 0.1)));
      out.push(line('Envelope', sel([['hold', 'Fade in, hold, fade out'], ['peak', 'Peak in the middle'], ['decay', 'Hit, then fade'], ['pulse', 'Pulsing']], q.shape || 'hold', function (v) { set(function (x) { x.p = Object.assign({}, x.p, { shape: v }); }); })));
      var ci = h('input', { type: 'color', value: q.color || S2.FX_DEFAULT_COLOR[q.kind] || '#ffffff' });
      ci.addEventListener('change', function () { set(function (x) { x.p = Object.assign({}, x.p, { color: ci.value }); }); });
      out.push(line('Colour', ci, 'Used by warning flash, dip, scan, glow and highlight.'));
      out.push(line('Easing', sel(U.EASING_LABELS, q.ease || 'inOutCubic', function (v) { set(function (x) { x.p = Object.assign({}, x.p, { ease: v }); }); })));
    }
    return out;
  };

  /* deck button (cue / macro) */
  Inspector.prototype.cuePanel = function () {
    var app = this.app, p = app.store.project, id = app.sel.first(), self = this;
    var cue = p.deck.cues.filter(function (c) { return c.id === id; })[0];
    if (!cue) return [];
    document.getElementById('rightTitle').textContent = 'Deck button (macro)';
    var getC = function (pp) { return pp.deck.cues.filter(function (c) { return c.id === id; })[0]; };
    // every change of the actions bumps the button version (recorded copies keep the old version - see below)
    var commitC = function (label, fn, rr, co, noRev) { app.store.commit(label, function (pp) { var c = getC(pp); fn(c, pp); if (!noRev) c.rev = (c.rev || 0) + 1; }, { source: 'inspector', rerender: rr, coalesce: co }); };
    var out = [h('div.hint', 'A deck button runs a sequence of actions (a macro). Every step has its own delay (from the press) and length, so steps can run one after another or overlap. Untick a step to switch it off without deleting it.')];
    out = out.concat(this.fields([{ g: 'Button' }, { k: 'label', l: 'Label', t: 'text' }, { k: 'color', l: 'Colour', t: 'color' }], getC, id));
    var cap = h('span.keycap', cue.key ? TBE.actions.keyLabel(cue.key) : 'none');
    out.push(h('div.field', [h('label', 'Key'), h('div.inl', [h('button.btn.small.ghost', { on: { click: function () { TBE.dialogs.captureKey(cap, function (k) { if (k === null) { cap.textContent = cue.key ? TBE.actions.keyLabel(cue.key) : 'none'; return; } commitC('Button key', function (c) { c.key = k; }, true, null, true); }); } } }, cap), h('button.btn.small', { on: { click: function () { app.actions.triggerCue(app, id); } } }, 'Test / use now')])]));
    // recorded uses of this button: explicit choice when they were made with an older version
    var copies = TBE.actions.cueCopies(p, id), old = copies.filter(function (c) { return c.outdated; });
    if (copies.length) {
      out.push(h('div.fgroup', 'Recorded uses'));
      out.push(h('div.hint', copies.length + ' use(s) of this button are recorded in takes' + (old.length ? '. ' + old.length + ' of them were recorded BEFORE your last change to this button and still play the actions as they were recorded.' : ' and match the current version.')));
      if (old.length) out.push(h('div.row', [
        h('button.btn.small', { title: 'Re-create the recorded uses from the current button (same press times). Ctrl+Z undoes it.', on: { click: function () { var n = TBE.actions.refreshCueCopies(app, id, old); app.toast(n + ' recorded use(s) updated to the current button.'); } } }, 'Use the updated macro (' + old.length + ')'),
        h('button.btn.small.ghost', { title: 'Keep exactly what was recorded and stop showing this notice for them', on: { click: function () { TBE.actions.keepCueCopies(app, id, old); app.toast('Recorded actions kept as they were.'); } } }, 'Keep the recorded actions')
      ]));
      out.push(h('div.cuecopies', copies.slice(0, 12).map(function (c) {
        return h('div.cc' + (c.outdated ? '.old' : ''), { title: 'Click to jump there', on: { click: function () { app.setActiveTake ? app.setActiveTake(c.take.id) : null; app.transport.seek(c.t); } } }, [c.take.name + ' · ' + U.fmtTC(c.t, p.settings.fps) + ' · ' + c.n + ' event(s)' + (c.outdated ? ' · OLDER VERSION' : '')]);
      })));
    }
    out.push(h('div.fgroup', 'Actions'));
    var targets = p.elements.map(function (el) { return [el.id, (el.type === 'scene' ? '▦ ' : el.type === 'group' ? '⧉ ' : '') + el.name]; });
    var nonScene = function () { return (p.elements.filter(function (x) { return x.type !== 'scene' && x.type !== 'group'; })[0] || {}).id; };
    var TYPES = [['show', 'Show'], ['hide', 'Hide'], ['toggle', 'Toggle'], ['camera', 'Camera'], ['speaker', 'Speaker'], ['status', 'Status badge'], ['scene', 'Scene step'], ['focus', 'Focus on element'], ['unfocus', 'Clear focus'], ['shake', 'Camera shake'],
      ['video', 'Footage (play / pause / freeze / jump)'], ['xform', 'Expand / return / move'], ['fx', 'Effect']];
    cue.actions.forEach(function (ac, i) {
      var row = h('div.actrow' + (ac.off ? '.off' : ''));
      var sel = function (opts, value, onSet) { var s2 = h('select', opts.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(value || '') }, o[1]); })); s2.addEventListener('change', function () { onSet(s2.value); }); return s2; };
      var onBox = h('input', { type: 'checkbox', checked: !ac.off, title: 'Step on / off' });
      onBox.addEventListener('change', function () { commitC(onBox.checked ? 'Step on' : 'Step off', function (c) { if (onBox.checked) delete c.actions[i].off; else c.actions[i].off = true; }, true); });
      var head = h('div.ah', [onBox, h('b', (i + 1) + '.'), sel(TYPES, ac.a, function (v) {
        commitC('Action type', function (c) { var a = c.actions[i]; a.a = v; a.p = {}; delete a.d; delete a.e; if (v === 'camera') a.p = { preset: p.camera.presets[0].id };
          if (v === 'focus') a.target = a.target || nonScene(); if (v === 'unfocus' || v === 'shake') a.target = null; if (v === 'shake') { a.d = 0.8; a.p = { amount: 14, freq: 9 }; } if (v === 'speaker') { a.target = null; a.p = { speaker: (p.speakers[0] || {}).id }; } if (v === 'status') { a.target = null; a.p = { speaker: (p.speakers[0] || {}).id, status: 'lost' }; } if (v === 'scene') { a.target = null; a.p = { dir: 'next' }; }
          if (v === 'video') { var vid = p.elements.filter(function (x) { return TBE.actions.isVideo(p, x); })[0]; a.target = vid ? vid.id : a.target; a.p = { cmd: 'play' }; }
          if (v === 'xform') { a.target = a.target || nonScene(); a.p = { expand: true }; }
          if (v === 'fx') { a.p = { kind: 'glitch', amount: 0.8 }; a.d = 0.8; }
        }, true);
      }),
        h('button.btn.small.ghost', { title: 'Move up', disabled: i === 0, on: { click: function () { commitC('Reorder actions', function (c) { var x = c.actions.splice(i, 1)[0]; c.actions.splice(i - 1, 0, x); }, true); } } }, '▲'),
        h('button.btn.small.ghost', { title: 'Move down', disabled: i === cue.actions.length - 1, on: { click: function () { commitC('Reorder actions', function (c) { var x = c.actions.splice(i, 1)[0]; c.actions.splice(i + 1, 0, x); }, true); } } }, '▼'),
        h('button.btn.small.ghost', { title: 'Duplicate this step', on: { click: function () { commitC('Duplicate action', function (c) { var x = U.clone(c.actions[i]); x.id = U.uid('act'); c.actions.splice(i + 1, 0, x); }, true); } } }, '⧉'),
        h('button.btn.small.ghost', { title: 'Remove', on: { click: function () { commitC('Remove action', function (c) { c.actions.splice(i, 1); }, true); } } }, '✕')]);
      row.appendChild(head);
      var line = function (label, input) { return h('div.field', [h('label', label), input]); };
      if (ac.a === 'show' || ac.a === 'hide' || ac.a === 'toggle' || ac.a === 'focus' || ac.a === 'xform') row.appendChild(line('Element', sel(targets, ac.target, function (v) { commitC('Action target', function (c) { c.actions[i].target = v; }, true); })));
      if (ac.a === 'video') row.appendChild(line('Video panel', sel(p.elements.filter(function (x) { return x.type === 'media'; }).map(function (x) { return [x.id, x.name + (TBE.actions.isVideo(p, x) ? '' : ' (no video)')]; }), ac.target, function (v) { commitC('Action target', function (c) { c.actions[i].target = v; }, true); })));
      if (ac.a === 'show' || ac.a === 'hide' || ac.a === 'toggle') {
        var ad = h('input', { type: 'number', step: 0.1, min: 0, value: ac.d == null ? '' : ac.d, placeholder: 'element setting' });
        ad.addEventListener('change', function () { var v = parseFloat(ad.value); commitC('Animation length', function (c) { if (isFinite(v)) c.actions[i].d = Math.max(0, v); else delete c.actions[i].d; }); });
        row.appendChild(line('Animation (s)', ad));
      }
      if (ac.a === 'video' || ac.a === 'xform' || ac.a === 'fx') self.paramRows(ac.a, ac, function (fn, rr) { commitC('Action settings', function (c) { fn(c.actions[i]); }, rr); }, { toggle: true, targets: ac.a === 'fx' ? targets : null }).forEach(function (n) { row.appendChild(n); });
      if (ac.a === 'focus') self.fxEditor(ac.p && ac.p.fx, function (fn, quiet) { commitC('Focus effects', function (c) { var a = c.actions[i]; a.p = a.p || {}; a.p.fx = a.p.fx || {}; fn(a.p.fx); }, !quiet, quiet ? 'cfx:' + ac.id : null); }).forEach(function (n) { row.appendChild(n); });
      if (ac.a === 'shake') {
        [['d', 'Length (s)', 0.8], ['amount', 'Strength (px)', 14], ['freq', 'Speed (Hz)', 9]].forEach(function (q) {
          var inp = h('input', { type: 'number', step: 0.1, min: 0, value: q[0] === 'd' ? (ac.d != null ? ac.d : q[2]) : (ac.p && ac.p[q[0]] != null ? ac.p[q[0]] : q[2]) });
          inp.addEventListener('change', function () { var v = parseFloat(inp.value); if (isFinite(v)) commitC('Shake', function (c) { var a = c.actions[i]; if (q[0] === 'd') a.d = v; else { a.p = a.p || {}; a.p[q[0]] = v; } }); });
          row.appendChild(line(q[1], inp));
        });
      }
      if (ac.a === 'speaker') row.appendChild(line('Speaker', sel(p.speakers.map(function (s) { return [s.id, s.name]; }), ac.p && ac.p.speaker, function (v) { commitC('Action speaker', function (c) { c.actions[i].p = { speaker: v }; }, true); })));
      if (ac.a === 'status') {
        row.appendChild(line('Speaker', sel([['', 'Every speaker']].concat(p.speakers.map(function (s) { return [s.id, s.name]; })), ac.p && ac.p.speaker, function (v) { commitC('Status speaker', function (c) { c.actions[i].p = Object.assign({}, c.actions[i].p); if (v) c.actions[i].p.speaker = v; else delete c.actions[i].p.speaker; }, true); })));
        row.appendChild(line('Status', sel((p.statuses || []).map(function (x) { return [x.id, x.label]; }).concat([['auto', 'Automatic (default)']]), ac.p && ac.p.status, function (v) { commitC('Status', function (c) { c.actions[i].p = Object.assign({}, c.actions[i].p, { status: v }); }, true); })));
      }
      if (ac.a === 'scene') row.appendChild(line('Direction', sel([['next', 'Next scene'], ['prev', 'Previous scene']], ac.p && ac.p.dir, function (v) { commitC('Scene step', function (c) { c.actions[i].p = { dir: v }; }, true); })));
      if (ac.a === 'camera') {
        var mode = ac.p && ac.p.frame ? 'frame' : ac.p && ac.p.pose ? 'pose' : 'preset';
        row.appendChild(line('Camera', sel([['preset', 'Preset'], ['frame', 'Frame element'], ['pose', 'Captured view']], mode, function (v) { commitC('Camera action', function (c) { c.actions[i].p = v === 'frame' ? { frame: nonScene(), pad: 1.5 } : v === 'pose' ? { pose: U.clone(app.preview.currentCamera()) } : { preset: p.camera.presets[0].id }; }, true); })));
        if (mode === 'pose') row.appendChild(line('View', h('button.btn.small', { title: 'Store the view shown in the preview', on: { click: function () { commitC('Capture view', function (c) { c.actions[i].p.pose = U.clone(app.preview.currentCamera()); }); } } }, 'Capture current view')));
        if (mode === 'preset') row.appendChild(line('Preset', sel(p.camera.presets.map(function (c) { return [c.id, c.name]; }), ac.p.preset, function (v) { commitC('Camera preset', function (c) { c.actions[i].p.preset = v; }, true); })));
        else if (mode === 'frame') {
          row.appendChild(line('Element', sel(p.elements.filter(function (x) { return x.type !== 'scene'; }).map(function (x) { return [x.id, x.name]; }), ac.p.frame, function (v) { commitC('Camera target', function (c) { c.actions[i].p.frame = v; }, true); })));
          var pad = h('input', { type: 'number', step: 0.1, min: 0.5, value: ac.p.pad || 1.5 });
          pad.addEventListener('change', function () { var v = parseFloat(pad.value); if (isFinite(v)) commitC('Camera padding', function (c) { c.actions[i].p.pad = v; }); });
          row.appendChild(line('Padding', pad));
        }
        var dur = h('input', { type: 'number', step: 0.1, min: 0, value: ac.d == null ? '' : ac.d, placeholder: 'default' });
        dur.addEventListener('change', function () { var v = parseFloat(dur.value); commitC('Move time', function (c) { if (isFinite(v)) c.actions[i].d = v; else delete c.actions[i].d; }); });
        row.appendChild(line('Move time (s)', dur));
        row.appendChild(line('Easing', sel([['', 'Default']].concat(U.EASING_LABELS), ac.e, function (v) { commitC('Easing', function (c) { if (v) c.actions[i].e = v; else delete c.actions[i].e; }); })));
      }
      var dl = h('input', { type: 'number', step: 0.1, min: 0, value: ac.delay || 0 });
      dl.addEventListener('change', function () { var v = parseFloat(dl.value); commitC('Action delay', function (c) { c.actions[i].delay = isFinite(v) ? Math.max(0, v) : 0; }); });
      row.appendChild(line('Delay (s)', dl));
      out.push(row);
    });
    // a small timing diagram of the steps (delay -> delay + length)
    var span = 0.5;
    var lenOf = function (ac) { return ac.d != null ? ac.d : ac.a === 'camera' ? 1.2 : ac.a === 'xform' ? 0.6 : ac.a === 'fx' ? 1 : ac.a === 'shake' ? 0.8 : 0.4; };
    cue.actions.forEach(function (ac) { span = Math.max(span, (ac.delay || 0) + lenOf(ac)); });
    if (cue.actions.length) out.push(h('div.cuetime', { title: 'Timing of the steps after one press (grey = switched off)' }, cue.actions.map(function (ac, i) {
      var b = h('div.ct' + (ac.off ? '.off' : ''), (i + 1) + ' ' + ac.a);
      b.style.left = ((ac.delay || 0) / span * 100) + '%'; b.style.width = Math.max(4, lenOf(ac) / span * 100) + '%';
      return b;
    }).concat([h('span.ctl', U.round(span, 2) + ' s')])));
    out.push(h('div.row', [h('button.btn.small', { on: { click: function () { commitC('Add action', function (c) { c.actions.push({ id: U.uid('act'), a: 'show', target: nonScene(), delay: 0 }); }, true); } } }, '+ Add action')]));
    out.push(h('div.sep'));
    out.push(h('div.row', [
      h('button.btn.small', { on: { click: function () { app.store.commit('Duplicate button', function (pp) { var c = U.clone(getC(pp)); c.id = U.uid('cue'); c.key = ''; c.rev = 0; c.label += ' COPY'; pp.deck.cues.push(c); }); } } }, 'Duplicate'),
      h('button.btn.small', { on: { click: function () { app.store.commit('Move button', function (pp) { var i = pp.deck.cues.map(function (c) { return c.id; }).indexOf(id); if (i > 0) { var c = pp.deck.cues.splice(i, 1)[0]; pp.deck.cues.splice(i - 1, 0, c); } }); } } }, '◀ Move left'),
      h('button.btn.small', { on: { click: function () { app.store.commit('Move button', function (pp) { var i = pp.deck.cues.map(function (c) { return c.id; }).indexOf(id); if (i >= 0 && i < pp.deck.cues.length - 1) { var c = pp.deck.cues.splice(i, 1)[0]; pp.deck.cues.splice(i + 1, 0, c); } }); } } }, 'Move right ▶'),
      h('button.btn.small.warn', { on: { click: function () { app.store.commit('Delete button', function (pp) { pp.deck.cues = pp.deck.cues.filter(function (c) { return c.id !== id; }); }); app.sel.clear(); } } }, 'Delete')
    ]));
    return out;
  };

  /* media file */
  Inspector.prototype.mediaPanel = function () {
    var app = this.app, p = app.store.project, id = app.sel.first(), m = p.media[id];
    if (!m) return [];
    document.getElementById('rightTitle').textContent = 'Media file';
    var users = p.elements.filter(function (el) { return el.mediaId === id; }).map(function (el) { return el.name; })
      .concat(p.speakers.filter(function (s) { return s.portraitMediaId === id; }).map(function (s) { return 'portrait: ' + s.name; }))
      .concat(p.audio.clips.filter(function (c) { return c.mediaId === id; }).map(function (c) { return 'audio clip: ' + c.name; }));
    var prev = h('div', { style: { background: '#000', height: '150px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '8px' } });
    TBE.MediaCache.url(id).then(function (u) {
      if (!u) { prev.textContent = 'FILE MISSING - use Replace file'; return; }
      if (m.kind === 'image') prev.appendChild(h('img', { src: u, style: { maxWidth: '100%', maxHeight: '150px' } }));
      else if (m.kind === 'video') prev.appendChild(h('video', { src: u, controls: true, muted: true, style: { maxWidth: '100%', maxHeight: '150px' } }));
      else prev.appendChild(h('audio', { src: u, controls: true, style: { width: '100%' } }));
    });
    var name = h('input', { type: 'text', value: m.name });
    name.addEventListener('input', function () { app.store.commit('Rename media', function (pp) { pp.media[id].name = name.value; }, { coalesce: 'mname:' + id, source: 'inspector' }); });
    return [prev, h('div.field', [h('label', 'Name'), name]),
      h('div.evinfo', [m.kind.toUpperCase() + '  ·  ' + (m.w ? m.w + '×' + m.h + '  ·  ' : '') + (m.duration ? m.duration.toFixed(1) + ' s  ·  ' : '') + U.bytes(m.size || 0), h('br'), 'Used by: ' + (users.length ? users.join(', ') : 'nothing')]),
      h('div.row', [
        h('button.btn.small', { title: 'Swap the file but keep every place it is used', on: { click: function () { app.pickFiles(m.kind + '/*', false).then(function (f) { if (f[0]) TBE.io.replaceMedia(app, id, f[0]); }); } } }, 'Replace file…'),
        m.kind !== 'audio' ? h('button.btn.small', { title: 'Put this file into the selected element', on: { click: function () { app.assignMediaToSelection(id); } } }, 'Use in selected element') : null,
        h('button.btn.small.warn', { on: { click: function () { app.deleteMedia(id); } } }, 'Remove')
      ]),
      h('div.hint', 'Replace file is the fastest way to turn this briefing into a new case: every element using this file updates at once.')];
  };


  /* status buttons in the speaker inspector: place (EDIT) / record (DIRECTOR) / perform (LIVE) a status change */
  Inspector.prototype.statusButtons = function (spk) {
    var app = this.app, p = app.store.project;
    return [h('div.fgroup', 'Change status now'), h('div.hint', 'Places a status event at the playhead in EDIT mode, records it in DIRECTOR mode (REC), or shows it immediately in LIVE mode.'),
      h('div.row', (p.statuses || []).map(function (st) {
        return h('button.btn.small', { style: { borderLeft: '4px solid ' + st.color }, on: { click: function () { app.actions.perform(app, [{ a: 'status', p: { speaker: spk.id, status: st.id } }], { label: st.label + ' · ' + spk.name }); } } }, st.label);
      }).concat([h('button.btn.small.ghost', { on: { click: function () { app.actions.perform(app, [{ a: 'status', p: { speaker: spk.id, status: 'auto' } }], { label: 'status auto' }); } } }, 'AUTO')]))];
  };

  /* audio clip(s) */
  Inspector.prototype.clipPanel = function () {
    var app = this.app, p = app.store.project, C = TBE.clips, ae = TBE.audioEdit, fps = p.settings.fps;
    var clips = app.sel.ids.map(function (id) { return C.byId(p, id); }).filter(Boolean);
    var title = document.getElementById('rightTitle');
    if (!clips.length) return [h('div.hint', 'Nothing selected.')];
    var commitSel = function (label, fn, co) { app.store.commit(label, function (pp) { clips.forEach(function (c0) { var c = C.byId(pp, c0.id); if (c && !ae.isLocked(pp, c)) fn(c, pp); }); }, { source: 'inspector', coalesce: co || null, rerender: !co, structural: true }); };
    var tools = h('div.row', [
      h('button.btn.small', { title: 'S', on: { click: function () { ae.split(app); } } }, '✂ Split at playhead'),
      h('button.btn.small', { on: { click: function () { ae.duplicate(app); } } }, 'Duplicate'),
      h('button.btn.small', { on: { click: function () { ae.restore(app); } } }, 'Restore full length'),
      h('button.btn.small.warn', { title: 'Leaves the gap (Del)', on: { click: function () { ae.deleteClips(app); } } }, 'Delete'),
      h('button.btn.small.warn', { title: 'Closes the gap (Shift+Del)', on: { click: function () { ae.ripple(app); } } }, 'Ripple delete')
    ]);
    var spkOpts = [['', 'None (main narration)']].concat(p.speakers.map(function (s) { return [s.id, s.name]; }));
    var selectRow = function (label, tip, options, value, onSet) {
      var s2 = h('select', options.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(value == null ? '' : value) }, o[1]); }));
      s2.addEventListener('change', function () { onSet(s2.value); });
      return h('div.field', [h('label', tip ? { title: tip } : null, label), s2]);
    };
    if (clips.length > 1) {
      title.textContent = clips.length + ' audio clips';
      var sh = h('input', { type: 'text', value: '0.5' });
      var shift = function (sign) { var d = U.parseTime(sh.value, fps); if (isFinite(d)) commitSel('Shift clips', function (c) { c.start = Math.max(0, c.start + sign * d); }); };
      var vol = h('input', { type: 'number', step: 0.05, min: 0, max: 4, value: '' , placeholder: 'mixed' });
      vol.addEventListener('change', function () { var v = parseFloat(vol.value); if (isFinite(v)) commitSel('Clip volume', function (c) { c.gain = U.clamp(v, 0, 4); }); });
      return [h('div.hint', clips.length + ' clips selected. Drag any of them on the timeline to move them together.'), tools,
        selectRow('Speaker', null, spkOpts, '', function (v) { commitSel('Clip speaker', function (c) { c.speakerId = v || null; }); }),
        h('div.field', [h('label', 'Volume (all)'), vol]),
        h('div.field', [h('label', 'Shift by (s)'), h('div.inl', [sh, h('button.btn.small', { on: { click: function () { shift(-1); } } }, 'Earlier'), h('button.btn.small', { on: { click: function () { shift(1); } } }, 'Later')])]),
        h('div.row', [h('button.btn.small', { on: { click: function () { commitSel('Mute clips', function (c) { c.muted = true; }); } } }, 'Mute all'), h('button.btn.small', { on: { click: function () { commitSel('Unmute clips', function (c) { c.muted = false; }); } } }, 'Unmute all'),
          h('button.btn.small', { on: { click: function () { app.store.commit('Lock clips', function (pp) { clips.forEach(function (c0) { var c = C.byId(pp, c0.id); if (c) c.locked = true; }); }, { rerender: true }); } } }, 'Lock all'),
          h('button.btn.small', { on: { click: function () { app.store.commit('Unlock clips', function (pp) { clips.forEach(function (c0) { var c = C.byId(pp, c0.id); if (c) c.locked = false; }); }, { rerender: true }); } } }, 'Unlock all')])];
    }
    var c = clips[0], tr = C.track(p, c), music = C.isMusic(p, c), m = p.media[c.mediaId] || {}, sd = C.srcDur(p, c.mediaId), locked = ae.isLocked(p, c);
    title.textContent = music ? 'Music clip' : 'Audio clip';
    var uses = p.audio.clips.filter(function (x) { return x.mediaId === c.mediaId; }).length;
    var out = [h('div.evinfo', [(music ? '♪ MUSIC' : '◉ NARRATION') + ' CLIP  ·  ' + (m.name || 'file missing'), h('br'), 'source ' + U.round(sd, 2) + ' s  ·  this file feeds ' + uses + ' clip(s), stored once' + (locked ? '  ·  LOCKED' : '')]), tools];
    var one = function (label, fn) { app.store.commit(label, function (pp) { var x = C.byId(pp, c.id); if (x) fn(x, pp); }, { source: 'inspector', rerender: true, structural: true }); };
    var tc = function (label, tip, value, onSet) {
      var inp = h('input', { type: 'text', value: U.fmtTC(value, fps), title: 'Type 12.5  or  00:12:15 (min:sec:frame)  or  375f', disabled: locked });
      var apply = function () { var v = U.parseTime(inp.value, fps); if (isFinite(v)) onSet(p.settings.snap ? U.snap(v, fps) : v); else inp.value = U.fmtTC(value, fps); };
      inp.addEventListener('change', apply);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { apply(); inp.blur(); } });
      return h('div.field', [h('label', { title: tip }, label), inp]);
    };
    var name = h('input', { type: 'text', value: c.name });
    name.addEventListener('input', function () { app.store.commit('Rename clip', function (pp) { var x = C.byId(pp, c.id); if (x) x.name = name.value; }, { coalesce: 'cname:' + c.id, source: 'inspector' }); });
    out.push(h('div.fgroup', 'Clip'), h('div.field', [h('label', 'Name'), name]));
    out.push(selectRow('Track', null, p.audio.tracks.filter(function (t) { return t.kind === tr.kind; }).map(function (t) { return [t.id, t.name]; }), c.trackId, function (v) { ae.moveToTrack(app, [c.id], v); }));
    if (!music) out.push(selectRow('Speaker', 'Which character this piece of audio belongs to. Drives the comms waveform (and the shown speaker with "follow the playing clip").', spkOpts, c.speakerId || '', function (v) { one('Clip speaker', function (x) { x.speakerId = v || null; }); }));
    out.push(h('div.fgroup', 'Timing  (MM:SS:FF at ' + fps + ' fps)'));
    out.push(tc('Starts at (timeline)', 'Where the clip begins on the briefing timeline. Moving it does not change which part of the file plays.', c.start, function (v) { one('Clip start', function (x) { x.start = Math.max(0, v); }); }));
    if (c.loop) {
      out.push(tc('Loop length', 'How long the music loops on the timeline.', C.len(p, c), function (v) { one('Loop length', function (x) { x.len = Math.max(C.MIN_LEN, v); }); }));
    } else {
      out.push(tc('Duration', 'Changes the out-point (where in the file the clip stops).', C.len(p, c), function (v) { one('Clip duration', function (x, pp) { ae.setDuration(pp, x, Math.max(C.MIN_LEN, v)); }); }));
      out.push(h('div.field', [h('label', 'Ends at (timeline)'), h('span.mono', U.fmtTC(C.end(p, c), fps))]));
    }
    out.push(h('div.fgroup', 'Source file (what part of the recording plays)'));
    out.push(tc('In-point', 'Position in the original file where the clip starts playing.', c['in'], function (v) { one('Clip in-point', function (x, pp) { x['in'] = U.clamp(v, 0, Math.max(0, C.outOf(pp, x) - C.MIN_LEN)); }); }));
    out.push(tc('Out-point', 'Position in the original file where the clip stops.', C.outOf(p, c), function (v) { one('Clip out-point', function (x, pp) { var sd2 = C.srcDur(pp, x.mediaId) || Infinity; x.out = U.clamp(v, x['in'] + C.MIN_LEN, sd2); }); }));
    out.push(h('div.row', [h('button.btn.small', { title: 'Jump to where the clip starts', on: { click: function () { app.transport.seek(c.start); } } }, 'Go to start'),
      h('button.btn.small', { on: { click: function () { app.transport.seek(c.start); app.transport.play(c.start); } } }, '▶ Play from clip')]));
    out.push(h('div.fgroup', 'Sound'));
    var range = function (label, tip, min, max, step, value, onSet, key) {
      var r = h('input', { type: 'range', min: min, max: max, step: step, value: value }), n = h('input', { type: 'number', min: min, max: max, step: step, value: U.round(value, 3) });
      var set = function (v) { app.store.commit(label, function (pp) { var x = C.byId(pp, c.id); if (x) onSet(x, v, pp); }, { coalesce: key, source: 'inspector' }); };
      r.addEventListener('input', function () { n.value = r.value; set(parseFloat(r.value)); });
      n.addEventListener('change', function () { var v = parseFloat(n.value); if (isFinite(v)) { r.value = v; set(U.clamp(v, min, max)); } });
      return h('div.field', [h('label', tip ? { title: tip } : null, label), h('div.rangebox', [r, n])]);
    };
    out.push(range('Volume', '1 = as recorded', 0, 3, 0.01, c.gain, function (x, v) { x.gain = v; }, 'cgain:' + c.id));
    out.push(range('Fade in (s)', 'Also drag the small handle at the clip\'s top-left corner.', 0, Math.max(0.1, U.round(C.len(p, c), 2)), 0.01, c.fadeIn, function (x, v, pp) { x.fadeIn = U.clamp(v, 0, C.len(pp, x)); }, 'cfi:' + c.id));
    out.push(range('Fade out (s)', 'Also drag the small handle at the clip\'s top-right corner.', 0, Math.max(0.1, U.round(C.len(p, c), 2)), 0.01, c.fadeOut, function (x, v, pp) { x.fadeOut = U.clamp(v, 0, C.len(pp, x)); }, 'cfo:' + c.id));
    var cb = function (label, tip, val, fn) { var i2 = h('input', { type: 'checkbox', checked: !!val }); i2.addEventListener('change', function () { app.store.commit(label, function (pp) { var x = C.byId(pp, c.id); if (x) fn(x, i2.checked); }, { rerender: true, structural: true }); }); return h('div.field', [h('label', tip ? { title: tip } : null, label), i2]); };
    if (music) out.push(cb('Loop', 'Repeat the in-out part until the loop length ends.', c.loop, function (x, v) { x.loop = v; if (!v) { x.len = null; x.phase = 0; } }));
    out.push(cb('Muted', 'Muted clips stay on the timeline but are silent' + (music ? '.' : ' (the comms waveform setting for muted clips is in the Audio tab).'), c.muted, function (x, v) { x.muted = v; }));
    out.push(cb('Locked', 'Locked clips cannot be moved, trimmed, split or deleted.', c.locked, function (x, v) { x.locked = v; }));
    return out;
  };

  /* audio track */
  Inspector.prototype.trackPanel = function () {
    var app = this.app, p = app.store.project, id = app.sel.first(), C = TBE.clips;
    var t = p.audio.tracks.filter(function (x) { return x.id === id; })[0];
    if (!t) return [];
    document.getElementById('rightTitle').textContent = t.kind === 'music' ? 'Music track' : 'Narration track';
    var getT = function (pp) { return pp.audio.tracks.filter(function (x) { return x.id === id; })[0]; };
    var clips = p.audio.clips.filter(function (c) { return c.trackId === id; });
    var out = [h('div.evinfo', clips.length + ' clip(s) on this track')];
    out = out.concat(this.fields([{ g: 'Track' }, { k: 'name', l: 'Name', t: 'text' },
      { k: 'role', l: 'Audio category', t: 'select', when: function (x) { return x.kind !== 'music'; }, o: [['narration', 'Narration'], ['dialogue', 'Character dialogue']], tip: 'Which audio category this track belongs to (Audio tab: each category can be switched off, turned down or muted in the panel, and exported on its own). You choose it - nothing is detected automatically.' },
      RANGE('gain', 'Track volume', 0, 2), { k: 'muted', l: 'Muted', t: 'bool' }, { k: 'locked', l: 'Locked', t: 'bool', tip: 'No moves, trims, splits or deletes on this track.' }], getT, 'trk' + id));
    out.push(h('div.row', [
      h('button.btn.small', { on: { click: function () { app.sel.set('clip', clips.map(function (c) { return c.id; })); } } }, 'Select its clips'),
      h('button.btn.small', { on: { click: function () { app.store.commit('Move track up', function (pp) { var a = pp.audio.tracks, i = a.indexOf(getT(pp)); if (i > 0 && a[i - 1].kind === t.kind) { var x = a.splice(i, 1)[0]; a.splice(i - 1, 0, x); } }, { structural: true }); } } }, '▲ Up'),
      h('button.btn.small.warn', { on: { click: function () { TBE.audioEdit.deleteTrack(app, id); } } }, 'Delete track')
    ]));
    return out;
  };
  TBE.Inspector = Inspector;
  /* 1.1: after the timeline grid changed - nothing moves; say how many events lie between frames of the new grid */
  Inspector.gridChanged = function (app, fps) {
    var p = app.store.project, off = 0, all = 0;
    p.takes.forEach(function (tk) { tk.events.forEach(function (e) { all++; if (Math.abs(e.t * fps - Math.round(e.t * fps)) > 1e-3) off++; }); });
    app.toast('Timeline grid: ' + fps + ' fps. No event was moved' + (off ? ' - ' + off + ' of ' + all + ' events lie between two ' + fps + ' fps frames; they keep their exact times and the timecode shows the nearest frame.' : '.'));
    if (app.timeline && app.timeline.render) app.timeline.render();
  };
  TBE.Inspector.FIELDS = F;
})(window);
