# Tactical Briefing Engine — Architecture (version 1.1.0)

This document explains how the engine works, so later phases (and later chat sessions) can extend it without breaking earlier work.

## 1. Core principle: everything is a function of time

```
state = evaluate(project, events, t)        js/core/evaluator.js
render(state)                               js/render/renderer.js + elements.js + effects.js
```

Nothing on screen animates on its own timer. Each of these simply calls the evaluator with a different `t`:

- playback
- scrubbing
- Director replays
- the clean stage window
- the frame-by-frame PNG export (phase 7)

As a result, camera, audio and graphics cannot drift apart, and every replay is identical.

- **Master clock:** `js/editor/transport.js`.
  - With audio clips it reads the Web Audio output clock (`AudioContext.getOutputTimestamp`), so visuals match what you hear. The clock keeps running through gaps between clips.
  - Without narration it is a silent `performance.now()` clock.
  - Live mode uses a separate free-running clock (`app.liveNow()`). The waveform still follows the narration position (`audioT`).
- **Stage window:** receives `{running, t, audioT, wall}` and extrapolates with the shared absolute time `performance.timeOrigin + performance.now()`. It is re-synced every 500 ms and on every play / pause / seek. Measured difference: ~3 ms. Since 1.1 a re-sync while playing (same rate, difference < 50 ms) is *slewed*: the difference between the old and the new estimate fades out over 250 ms (`slewNow()` in stage-main.js), so the drawn time never jumps — important at 60 fps.

## 2. Files

| File | Role |
|---|---|
| `js/core/util.js` | `TBE` namespace, helpers, easing, deterministic random, timecode parse/format, DOM builder, log. |
| `js/core/schema.js` | **Data model**: element types + defaults, comms layouts / presets, status badges, project factory, `normalize()` (repairs files, migrates version 1 → 2), tree helpers. |
| `js/core/clips.js` | **Audio clip maths, shared by both windows**: clip length / end / source time, crossfade regions, gain envelope (gain × track × fades × crossfades), the playback **plan**, clip-aware waveform levels / bands / scope, speaker intervals. Pure functions of the project. |
| `js/core/camera.js` | Camera pose → `DOMMatrix` (same matrix in CSS and in mouse math), exact unprojection, framing. |
| `js/core/evaluator.js` | Visibility tracks, camera track and speaker track from events. Cascade scenes add synthetic events. |
| `js/core/storage.js` | IndexedDB: projects, media blobs (by stable id), audio analysis, meta. Media URL cache per window. |
| `js/core/zip.js` | Minimal ZIP writer (store) and reader (store + deflate via `DecompressionStream`). |
| `js/core/link.js` | Panel ⇄ stage messaging: BroadcastChannel and `postMessage`, de-duplicated. |
| `js/core/audio.js` | One-time analysis (RMS + 16 bands at 60 Hz, peaks at 100 Hz), WAV encoder, test / placeholder-dialogue signals (non-speech), `schedule()` (plan → Web Audio, on the sample grid), `renderMix()` (offline WAV export), playback engine with narration + music buses. |
| `js/render/renderer.js` | Builds the 1920×1080 stage DOM, keeps it in sync with the project, applies per-frame state, geometry for the editor. |
| `js/render/elements.js` | One object per element type: `create`, `update`, `frame`, optional `deps` and `hidden`. |
| `js/render/effects.js` | Grain (fixed noise frames picked by frame number), scanlines, vignette, flicker. |
| `js/render/fx-layers.js` | **Phase 6 effects**: turns `state.fx` into a CSS filter + jitter + overlay (noise / lines / band / scan bar / tint) per element, and the same for the whole picture (`.tbe-graded` filter + `.tbe-cfx` overlay). Deterministic noise tile as a data URL. |
| `js/render/export-css.js` | GENERATED (`node tools/build-export-css.js`) - fonts.css + stage.css as one string for the PNG export. Regenerate after changing either file. |
| `js/stage/stage-main.js` | Clean stage window: follows the panel; forwards key presses to it. |
| `js/editor/store.js` | Project store (`commit` = snapshot + mutate; coalesced undo), selection. |
| `js/editor/transport.js` | Master clock, clip playback, re-scheduling when clips change while playing, panel volumes. |
| `js/editor/audio-edit.js` | Clip operations: import → clips, split, trim, restore, delete, ripple delete (+ events of all takes), copy / paste / duplicate, move to track, tracks, music import, WAV export. |
| `js/editor/actions.js` | Action registry, key map, cue / macro execution, **routing by mode** (Edit / Director REC / rehearsal / Live), toggle resolution. |
| `js/editor/io.js` | Importing media / audio, analysis, replace-keeping-id, JSON / ZIP export and import. |
| `js/editor/inspector.js` | Properties panel; fields are data descriptors (`{k, l, t}`). |
| `js/editor/panels.js` | Left tabs: Scenes (+ library), Media, Audio (+ audio categories), Speakers, Camera, Export (phase 7), Project. |
| `js/editor/deck.js` | Control deck buttons. |
| `js/editor/timeline.js` | Timeline UI: audio lanes (clips, waveforms, trim / fade handles, snapping, context menus, audio toolbar), event lanes, speaker band. |
| `js/editor/preview.js` | Editor preview + overlay (select, move, resize, route points, camera override). |
| `js/editor/main.js` | Wiring: modes, recording, autosave, sync, keyboard, project operations (incl. group / ungroup / move to scene), main loop. |
| `js/editor/library.js` | **Phase 6**: element presets + scene templates in storage meta `library`; insert with id remapping; export / import `.tbe-template.zip` with media. |
| `js/editor/exporter.js` | **Phase 7**: export range, OBS run (arm / play range / auto-stop / blank), off-screen frame renderer (SVG foreignObject → canvas → PNG), PNG sequence (folder or ZIP), WAV of a range per category incl. video sound. |
| `js/demo/demo-video.js` | Placeholder CCTV WebM (VP9 + Opus hum, no speech), base64. |
| `js/demo/intruder-demo.js` | The original 0.4 demo (`Demo.build`, also `Demo.buildV04`): procedural map, placeholder pictures, placeholder **non-speech** dialogue edited into 3 clips, Take 1 directed over it. Also the shared demo media (`Demo.ensureMedia`). |
| `js/demo/intruder-case.js` | **1.0 demo** "PATRICK JANE — THE INTRUDER CASE" (`Demo.buildCase`, 56 s) and `Demo.create(which)` (`'0.4'` = the original demo, used by the regression tests through `index.html?demo=0.4`). |
| `tests/` | Automated browser tests (Playwright) for phases 1–8 and 1.1 (`tests/v11/`), a runner and shared helpers — see `tests/README.md`. Not needed to run the engine. |

All scripts are **classic scripts** (no ES modules, no build step), so the app runs from `file://` by double-click. Load order is in `index.html` / `stage.html`.

## 3. Data model (project JSON, `version: 4`)

### 1.0 additions (still version 4 — older files simply get the defaults)
- `settings.flashSafe` (default `true`): random flashes limited to 3 per second (see 5b).
- Comms panels: `transition.morph` (default `true`): the frame morphs between two speakers' sizes.
- Browser storage (not in the project file): meta `rp:<projectId>` restore points, `welcomeDone`, `previewQuality`; `localStorage['tbe-emergency-copy']` while a change is not yet confirmed saved.

### Phase 6–7 additions (version 4)
- Every element: `groupId` (member of a group element, or null), `fx` (always-on effects `{kind: {on, amount, color}}`), `expand` (`{mode: 'scale'|'center'|'box', factor, box, dur, ease}`).
- Element type **`group`**: no DOM; lives in a scene; members point to it. Its level multiplies its members' level (evaluator `eff` and renderer `presence`). Parents, map coordinates, ids and events of members are untouched.
- Media panels: `video.autoplay`, `video.mute`, `video.volume`, `key` (chroma key), `bodyBg`.
- Scenes: `hold` (auto-hide after N s), `transition` (`{type, dur, amount, color, ease}`); a show event may override it with `ev.p.trans` (+ `offset`).
- New event actions: `video` (`p.cmd` play / pause / freeze / seek / stop, `p.src`, `p.rate`), `xform` (`p.expand` | `p.home` | `p.to {x,y,w,h,scale,rot}`, `d`, `e`), `fx` (`p.kind, amount, color, shape, fade, ease`, `d`, target = element / group / scene / null).
- Events created by a deck button: `cue`, `cueT` (press time), `cueRev` (button version). Buttons have `rev`; actions can have `off`.
- Tracks: `role` (`'narration'|'dialogue'|'music'`). `audio.cats = {narration, dialogue, video: {on, vol, muteHere}}`.
- Settings: `chromaColor` (#00ff00), `chromaSafe`, `export {start, end, fps, bg, leadIn, afterEnd, folder}`.
- `effects.fx` (optional): always-on whole-picture effects.
- **Migration 3 → 4** only fills defaults (`U.fill`). `S.lastReport = {from, missing[]}` lists dangling media references; `io.validateMedia()` lists media not in this browser. Both are logged by name on import. Verified: a real 0.3.0 package evaluates identically in 0.3.0 and 0.4.0 at 11 sampled times.


```js
{
  format: 'tactical-briefing-engine', version: 4, id, name, created, modified,   // phase 6-7 fields: see the list above
  settings: { fps: 30, duration, background: 'black'|'custom'|'green'|'blue'|'transparent', bgColor, quality, snap, preroll },
  case:     { title, number, subject, date, location, threat, status, notes },          // {{case.x}} in texts
  media:    { [id]: { id, name, kind: 'image'|'video'|'audio', mime, w, h, duration, size } },  // blobs live in IndexedDB
  audio: {
    volume,                                   // panel playback only
    tracks: [{ id, kind: 'narration'|'music', name, gain, muted, locked }],      // array order = lane order
    clips:  [{ id, trackId, mediaId, name, start, in, out|null, gain, fadeIn, fadeOut, muted, locked,
               speakerId|null, loop, len|null, phase }],                      // loop / len / phase: music only
    crossfade,                                // s, automatic crossfade between touching different clips (0 = off)
    speakerMode: 'manual'|'clips', mutedWave: 'inactive'|'signal',
    rippleScope: 'all'|'track', rippleEvents: true,
    music: { enabled: false, volume, muteInPanel }
  },
  speakers: [{ id, name, role, idCode, status /* extra note */, state: 'auto'|statusId, channel, callsign, color, waveColor, portraitMediaId,
               look: { layout, w, h, accent, textColor, bgColor, bgOpacity, borderColor, waveStyle, showActivity, indicator,
                       nameFont, nameScale, transition, transitionDur } }],   // look: only the keys this speaker overrides
  focus:    { dur, pad, dim: {on, amount, color}, spotlight: {on, shape, soft}, blur: {on, amount}, glow: {on, color, size},
              outline: {on, color, width, dashed}, vignette: {on, amount}, zoom: {on, amount}, camera: {on, pad, dur, ease} },  // focus defaults
  statuses: [{ id, label, color, indicator: 'dot'|'blink'|'pulse'|'bars'|'none', effect: 'none'|'static' }],
  camera:   { presets: [{ id, name, pose: {x, y, tz, zoom, rx, ry, rz, persp}, dur, ease, frame?: elementId, pad? }], start: presetId },   // frame = preset aims at an element
  elements: [ /* flat list, array order = draw order (back -> front) */
    { id, type: 'scene', name, enabled, startVisible, persistent, reveal: 'cascade'|'together', stagger, introDelay, anim },
    { id, type, parentId, name, enabled, locked, startVisible, space: 'world'|'screen',
      x, y, w, h, z, rot, scale, opacity, anim: { in: {type, dur}, out: {type, dur} }, ...type fields }
  ],
  takes:    [{ id, name, created, events: [ Event ] }], activeTakeId,
  deck:     { cues: [{ id, label, key, color, actions: [{ a, target, p, d, e, delay }] }] },
  effects:  { enabled, grain: {on, amount}, scanlines, vignette, flicker, grade: {on, brightness, contrast, saturation, tint, tintAmount} }
}
```

**Tree:**
- `scene` → any element.
- `map` → marker / arrow / outline / text / media / shape, in map-image pixels, so annotations follow the map's pan / zoom / rotate.

**Phase 3–5 element types:**
- `outline` — a box element (moves / resizes / rotates like a panel). `shape: 'rect'|'ellipse'|'brackets'|'poly'`. `points` are 0..1 of the box, so resizing reshapes the polygon. It also has `color`, `width`, `dash`, `radius`, `fillOpacity`, `glow`, `pulse`, `label`, `labelPos`.
- `link` (connection) — `from` / `to`: `{ id: element or null, x, y, anchor: 'auto'|'center'|'top'|'bottom'|'left'|'right' }`.
  - Free ends are world px.
  - Attached ends are computed every frame from the linked element's on-screen outline (`renderer.screenShape`), so they follow it in any space.
  - It is always a child of a scene (never of a map), and is drawn in screen space.
  - `hideWithEnds` multiplies its opacity by the linked elements' levels.
- `comms` — the panel's own fields are the **global style**. It adds `textColor`, `bgColor`, `borderColor`, `nameFont`, `nameScale`, `sizeAnchor`, and `transition: { type, dur, decode, flash, statusAnim, statusDur }`.
- `arrow` adds `headStart` (arrowheads at both ends); `marker` adds the `dot` shape (location label).

**Event:**

```js
{ id, t, a, target, p, d, e, src, batch, cue }
```

- `a: 'show'|'hide'` — `target` = element or scene. `d` overrides the animation length; `p.anim` overrides the animation type.
- `a: 'camera'` — one of:
  - `p.preset` = preset id
  - `p.frame` = element id (`p.pad`, optional `p.preset` for the angle)
  - `p.pose` = a fixed view

  `d` = move time, `e` = easing.
- `a: 'speaker'` — `p.speaker` = speaker id; `target` = comms panel id or `null` (all panels).
- `a: 'camera'` with `p.kf: true` is a **keyframe**: the camera *arrives* at the view at `t`. See the evaluation rules.
- `a: 'status'` — `p.status` = status id, `'auto'` or `'default'` (back to the speaker's own `state`); `p.speaker` = speaker id, or absent for every speaker; optional `p.label` / `p.color` = custom text / colour for this moment.
- `a: 'shake'` — `d` = length, `p.amount` (px), `p.freq` (Hz).
- `a: 'focus'` — `target` = element; `p.fx` = overrides of `project.focus` (any subset, e.g. `{ spotlight: { on: true } }`); `d` = fade length. `a: 'unfocus'` clears it.
- `off: true` — the event stays on the timeline but is ignored (non-destructive mute).
- `batch` — events with the same batch form a **group**. Recorded deck macros share one; Ctrl+G sets one.
- `src`: `'director'` (recorded), `'manual'` (Edit mode), `'demo'`; transient ones are `'rehearsal'` / `'live'`.

Toggles are **never stored**: `actions.perform()` resolves them to show / hide at that moment. It also adds `show` events for hidden ancestors (scene / map).

### Audio clips (phase 2)

A clip is a window onto an imported file. The file is never changed, and splitting or duplicating never copies audio data.

- **Timeline time → source time:** `in + (t - start)`. For a looping music clip: `in + ((t - start + phase) mod (out - in))`.
- **Length:** `out - in` (`out = null` means to the end of the file). A looping clip uses `len`.
- **Split at T:** A gets `out = in + (T - start)`. B gets `start = T, in = A.out`, and keeps A's old out.
- **Ripple delete** of `[a, b)`: every clip of the same kind (narration / music) in scope with `start ≥ b` moves by `-(b - a)`. With `rippleEvents`, every event of every take with `t ≥ b` moves too, and events inside `(a, b)` are parked at `a`.
- **Playback plan** (`clips.plan`): one entry per audible clip `{t0, t1, src0, env}` (one per loop pass for music). Crossfades lengthen `t0` / `t1` into unused material.
- **Scheduling** (`audio.schedule`): everything is placed on the **integer sample grid** — context start frame, timeline frame, source frame, and duration `= frames − 0.5` samples.
  - So a split of continuous audio plays the exact samples of the unsplit recording: no doubled, dropped or interpolated samples. This is verified bit-exact.
  - Live playback and the offline WAV export use the same function.
- **Migration 2 → 3:** `normalize()` adds `speaker.look = {}`, `project.focus` defaults and the new comms fields. It drops link ends and preset targets that point at deleted elements. Nothing else changes, so phase 2 projects play identically. This was tested with a real phase 2 autosave and package.
- **Migration 1 → 2:** each phase 1 track `{mediaId, offset, gain, speakerId, muted}` becomes a track `{gain, muted}` plus one clip `{start: max(0, offset), in: max(0, -offset), out: file length, speakerId}`. This is identical playback.

## 4. Evaluation rules

- **Visibility:**
  - Each element has a sorted list of segments `{t, kind: 'in'|'out', from, dur, type}`.
  - A `show` while already shown (or a `hide` while hidden) is ignored, so edits never produce glitches.
  - Interrupted animations continue from the current level (`from`).
- **Cascade scenes:**
  - Children marked "appears with its scene" start at level 0.
  - When the scene appears (or at `introDelay` for start-visible scenes), they get synthetic `show` events, staggered by `stagger`.
  - When the scene's exit finishes, they get synthetic instant `hide` events, which reset them for the next reveal.
- **Effective opacity:** the element's own level × levels of ancestor scenes. Map children inherit through the map's DOM.
- **Camera:**
  - Each camera event starts from the pose evaluated at its own start time, so overlapping moves blend smoothly.
  - **Keyframes** (`p.kf`): the move ENDS at `t`. It starts at the end of the previous camera move (`d` empty = glide through the whole gap), or `d` seconds before `t`. If an earlier move is still running, it takes over from that move's current view.
  - **Presets that aim at an element** (`preset.frame`): `Evaluator.presetPose()` frames the element's world rectangle with the preset's angle / lens / `pad`, so the view follows the element.
  - **Focus with `camera.on`** frames the target. Clearing the focus returns to the view from before the first focus.
  - **Shake** is added after the camera track (`_shake`). It is a deterministic sum of sines seeded by the event id, so it never changes the camera track itself.
  - Zoom is interpolated logarithmically.
  - `tz` (target depth) lets the camera frame elements that float at `z ≠ 0`.
- **Video clock (phase 6):** `Evaluator.videoClock(el, videoEvents, shownAt, t)` → `{x, playing, rate, frozen}`.
  - At every appearance it starts from the panel's own settings: `x = offset·rate`, playing when `autoplay`.
  - Then the video events with `shownAt ≤ ev.t ≤ t` are applied in order. `p.src` sets `x = src - inPoint`.
  - `Evaluator.videoWrap(el, x, fileDuration)` loops or holds inside in..out.
  - Paused, seeking and export: the `<video>` is seeked exactly. Playing: it is corrected when the drift exceeds 0.25 s. Phase 1–5 projects (no video events, autoplay default on) give the old formula.
- **Move / resize (xform):** `Evaluator.xformAt` interpolates the box from the element's own box per appearance. A later move takes over from wherever the earlier one got to. The renderer draws with the override box (`node.xfBox`; `renderer.effEl(el)` is used by geometry, focus, connections and editor handles). A drag while it is expanded edits `expand.box` (or the event's `p.to`).
- **Groups:** `n.eff *= groupNode.level`; renderer `presence *= groupNode.level`. Groups are excluded from cascades.
- **Scene hold / transitions:** hold inserts synthetic hides in pass 1. Transitions become `prep.fx` entries (shape `peak` centred on the change, `decay` for zoom). `cut` makes the in-segment instant, the cascade instant, and ends other scenes' exits at that moment.
- **Effects:** `Evaluator.prototype.fxAt(prep, t)` → `{comp: {kind: {a, color, u, seed, x}}, els: {id: {...}}}`.
  - Sources: timed events × envelope (`Evaluator.fxEnv`), always-on element / group / scene settings and `effects.fx`.
  - Targets fan out: group → members, scene → its direct elements.
  - The camera kinds (zoom, whip) adjust the camera pose (`fxCamera`); shake joins the shake list.
- **Waveform:** `clips.levels(project, audioT, settings, speakerId, n, step)`.
  - It maps each moment through the clips that play then: clips with that speaker, plus clips with no speaker. Muted clips count only with `mutedWave: 'signal'`.
  - It reads the stored analysis inside each clip's in / out only, and shifts it by the clip's envelope gain in dB, so fades and volume show.
  - It then applies gate, sensitivity, smoothing and release-decay.
  - It is a pure function of time: scrubbing and replays are identical, and gaps settle to 0. `bandsAt` and `scope` work the same way.
- **Speaker display:**
  - `speakerMode: 'manual'` is the phase 1 behaviour.
  - `'clips'` merges manual events and the intervals of audible clips that have a speaker. While a clip plays its speaker wins. Elsewhere the latest change (manual event or clip start) holds. The result is a list of `{t, speaker}` changes per panel.
- **Focus:** `focusAt(t)` = `{ target, fx, level 0..1, from, morph }`. It fades in and out over `d`. A focus on a new target while one is active *slides* from the old target's outline to the new one (`morph`).
- **Comms look:** `ET.commsLook(panel, speaker)` = the panel's settings overridden by `speaker.look` (keys that are missing or empty inherit). The renderer applies it every frame for the active speaker, inside the same panel. A different size is placed at the panel's `sizeAnchor` corner (`node.effBox`, also used by the editor's handles and focus outlines).
- **Status badge:** the latest `status` event for that speaker (custom `label` / `color` when given; `'default'` = the speaker's own `state`), else the speaker's `state`.
  - `'auto'` = TRANSMITTING when the speaker had audio in the last 0.4 s, else CONNECTED.
  - A status with `effect: 'static'` breaks up the portrait and flattens the waveform.

## 5. Rendering

- CSS 3D:
  - `.tbe-world` gets `matrix3d(camera)` with the perspective baked in (verified to match `DOMMatrix` projections within 0.001 px).
  - Children use `transform-origin: 0 0` + `boxMatrix(x, y, z, w, h, rot, scale)`.
- `space: 'screen'` elements live in `.tbe-hud`, unaffected by the camera.
- Never put `opacity` / `filter` on 3D containers. Fades are applied to leaf elements, so depth parallax is kept during fades.
- Per-frame style writes are cached (`setS`) to avoid layout churn.
- The editor overlay uses `renderer.matrixOf(el)` and `camera.unproject()`.
- **Focus layer** `.tbe-focus` (above the world and HUD, below the tint) is one SVG:
  - a dim rect with a soft mask hole (rect or spotlight ellipse)
  - a vignette gradient
  - glow and outline polygons around `screenShape(target)`
  - optional `backdrop-filter` blur clipped to everything outside the hole
  - "Enlarge" scales the target's own transform around its centre (`ctx.focusScale` in `look()`).
- **Screen shapes:** `renderer.screenShape(el)` returns an element's outline in stage px. Focus, connections and the editor use it.

### Editor interaction (preview.js)
- Pointer interactions are explicit modes: `idle | move | resize | rotate | point | camera`. The mode is chosen on pointer-down from what was hit (handles sit above the body). The pointer is captured, and the mode never changes until pointer-up / cancel / blur.
- **Resize:**
  - Converts the pointer into the element's own plane (exact camera matrix, also inside maps).
  - Moves only the dragged sides, keeping the opposite side anchored (Alt = the centre).
  - Shift / `lockAspect` keep the ratio; a minimum size applies.
  - Maps change `scale` instead of `w` / `h`.
  - Comms panels showing a speaker with their own size resize that speaker's `look.w / h`, offering only the handles away from `sizeAnchor`.

- **Effects drawing** (`fx-layers.js`): per element, a CSS filter on the node (grayscale, brightness, drop-shadow glow / chromatic offsets, hue, `opacity()` for flicker / signal) plus `translate` jitter (does not touch the element's own `transform`). Boxed elements also get an overlay with up to five layers. Everything uses `U.hash(frame, seed)` / `U.noise1`, so a frame is reproducible. Hidden elements are skipped by the renderer. Quality *low* skips noise and colour separation.
- **Chroma key of footage:** an SVG `feColorMatrix` filter per keyed panel inside `svg.tbe-defs` in the stage root (alpha = (amount − D)/soft, D = closeness to the key colour; spill reduced on the dominant channel; `color-interpolation-filters: sRGB`).
- **PNG export** (`exporter.js`):
  1. An off-screen `Renderer` at exactly 1920×1080 renders time `t`.
  2. It waits until every visible `<video>` has seeked to the clock's source time and every `<img>` has loaded.
  3. It clones the stage DOM; `blob:` images become data URLs, canvases and videos become PNG data URLs.
  4. It serialises the clone into an SVG `<foreignObject>` with the CSS text (`TBE.EXPORT_CSS`, fonts are embedded data URLs), loads it as a `data:` URL image (a `blob:` URL would taint the canvas) and draws it on a canvas → `toBlob('image/png')`.
  - Browsers do not draw `backdrop-filter` in this path; since 1.0 the focus blur is rebuilt as a normal `filter: blur()` copy (`focusBlurCopy`, see 5b), so PNG frames show it.

## 5b. Version 1.0 (phase 8) — how the production pieces work

**Saving (main.js, storage.js).** `savedRev` is the store revision that storage has confirmed; the save state (top bar + deck strip) is derived from `store.rev !== savedRev`. `scheduleSave` waits 800 ms (3 s while playing). On `beforeunload` / `pagehide` / hidden tab with unsaved changes the project is written synchronously to `localStorage['tbe-emergency-copy']` and an IndexedDB save is started; at the next start `checkEmergency` compares the copy with the stored project and asks only when the copy is newer. Restore points live in the meta store under `rp:<projectId>` (`{time, label, size, name, json}`, newest 12, identical JSON de-duplicated): *Opened*, every 5 minutes of editing, *Before recovery*, *Recovered unsaved changes*. A restore point always opens as a copy with a new id.

**Two panels.** A new panel sends `peer-hello`; an existing one answers `peer-here`; the new one asks the user. *Continue here* sends `peer-takeover`: the old panel saves, answers `peer-saved` and calls `app.setReadOnly()` (no further writes at all); the new panel then reloads the project from storage, so nothing is lost.

**Packages (zip.js, io.js).** `zip.write` takes Blobs and streams their CRC in 8 MB chunks (`crcBlob`), so media is never copied into one big buffer; > 4 GB / > 65535 files are refused. `zip.read` reads only the tail (EOCD), the central directory and a 30-byte local header per entry, and returns each entry as a `Blob.slice`. On import, a media id that already exists with other content (size + name differ) gets a new id and `S.remapMedia(p, map)` re-points elements, portraits, clips and tracks.

**Undo memory (store.js).** `Store.UNDO_BUDGET = 40e6` characters of snapshots and at most 200 steps; `trimUndo()` drops the oldest steps first.

**Live drags (timeline.js).** Dragging events / clips commits with `{live: true}`; the main store listener then skips the full timeline + panel rebuild and the timeline moves only the dragged chips (`liveChips`) or re-creates only the dragged clip elements (`liveClips`). The full rebuild runs once on pointer-up.

**Preview vs output quality.** `Renderer` takes `opts.quality(project)`; the editor preview passes `app.previewQuality` (`auto` = project setting), the stage window and the `FrameRenderer` use `project.settings.quality`. A low preview never reaches an export.

**Comms size morph (elements.js).** `commsBox(el, look, anchor)` gives the panel box of one speaker look; `commsMorph()` returns the insets `[top, right, bottom, left]` of a frame that moves from the previous speaker's box to the current one over the transition length (`inOutCubic`). The new layout is drawn at its final size; the frame (`.tbe-comms-bg` insets + corner bracket translations) moves, and a `clip-path: inset()` on the panel reveals / closes the content with it. Off with `transition.morph = false`.

**Flash-safe effects (fx-layers.js, effects.js).** With `settings.flashSafe !== false`, every *random* decision that changes brightness or colour (flicker dips, signal loss, glitch / interference bursts and their hue, the atmosphere flicker dip) is taken once per 1/6 s slot (`slot = floor(t × 6)`), and short dips are only allowed when the previous slot had none. So brightness can change at most 6 times per second = at most 3 flashes per second. Pure position jitter still changes every frame. `tests/phase8/flash.js` measures it.

**Frame export details (exporter.js).** `FrameRenderer.prepare` waits for videos / pictures (4 s, or 0.6 s for an element that already failed twice) and collects late frames in `late[]` for one summary message. `focusBlurCopy(clone)` replaces the live `backdrop-filter` blur, which an SVG `<foreignObject>` image cannot draw: the world + HUD layers are wrapped in a container clipped to the focus hole, and a `filter: blur()` copy of them clipped to the outside of the hole is placed where the blur layer was (the renderer stores the hole path and blur amount in `data-hole` / `data-blur`). SVG masks of routes, outlines and connections are sized to their paths (`fitMask`), because huge mask regions were dropped by the frame rasteriser. Exports into a folder always create a new subfolder (`uniqueDir`); ZIP downloads are written in parts (`X.PART_FRAMES`, `X.PART_BYTES`). `X.busy` blocks a second export and makes closing the tab ask first.

**Range runs.** `guard()` stops recording and pauses the transport loop for `X.play` / `X.previewRange`; `unguard()` restores the loop when the run ends, is stopped or is paused by hand.

**Audio exactness.** `renderMix` renders exactly `round((to − from) × sampleRate)` samples. `X.videoSound` samples the footage state per frame and finds each segment's start and end by bisection between two frames (16 steps ≈ 0.5 µs), so footage sound starts at the event time even off the frame grid.

**Deck status strip (deck.js).** `updateStatus(t, events, rev)` runs from the main loop but only recomputes when the time (0.1 s), events, project, mode or recording state change; it reuses the preview's last evaluated state.

## 5c. Version 1.1 — design canvas vs output, frame rates

**Two coordinate systems.** `TBE.W × TBE.H` (1920×1080) is the *logical design canvas*: every element box, map coordinate, camera pose, keyframe, focus shape and screen shape is in these units. The output size is `TBE.outSize(h)` = `{w, h, scale: h / 1080}` for `h ∈ TBE.RESOLUTIONS` (1080, 1440, 2160); presets are `TBE.PROFILES` (`1080p30` … `2160p60`). Nothing in the project changes with the output.

**How a bigger output is drawn.**
- Stage window: `Renderer.fit('exact', outScale)` scales the whole `.tbe-stage` with one CSS transform; Chrome rasterises text, SVG and borders at that scale. In *contain* mode the scale is the window fit. `stage.html?obs=1440|2160` sets the host to the output size.
- PNG frames: `FrameRenderer(project, events, bg, outH)` keeps the off-screen host at 1920×1080 (layout unchanged), and serialises the clone into an SVG of `outW × outH` with `viewBox="0 0 1920 1080"`, drawn onto an `outW × outH` canvas. The browser lays the frame out once and rasterises it at the output size.
- Pixel canvases: `Renderer.pixelScale` (= stage scale × devicePixelRatio; the editor preview caps it at 1; `FrameRenderer` sets it to the output scale). `setPixelScale` invalidates comms layouts. The comms waveform canvas gets `cw × pixelScale` backing pixels and draws through `setTransform(ps, …)` in logical units (shadow blurs are multiplied by `ps` because canvas shadows ignore the transform). Grain and noise tiles are textures and keep their resolution (their size relative to the picture is unchanged).
- Media keep their own pixels. `exporter.mediaDetail(app, range)` samples the range (≤ 240 steps), renders off screen, and probes a 12×12 grid on each visible media / map element through `matrixOf()`: local screen px per element unit × element units per source px (`cover` = max, `contain` = min) × output scale, only where the probe is on screen and in front of the camera.

**Frame rates.**
- `settings.fps` is now only the **timeline grid** (30 or 60; `normalize()` maps anything else to 30): snapping, `U.fmtTC` / `U.parseTime`, recorded presses, nudges. Events are seconds, so changing it moves nothing (`Inspector.gridChanged` reports off-grid events).
- The output frame rate is `settings.export.fps` (24 / 25 / 30 / 60) with `settings.export.res`. PNG frames are taken at `start + i / fps`.
- **Texture clock:** `ctx.frame = floor(t × TBE.TEX_FPS)` with `TEX_FPS = 30`, independent of the grid and the output. Everything random (grain tile, `U.hash(frame, …)` jitter, glitch / decode letters, `frame % 30` blink rhythms) therefore looks identical at 60 fps and keeps the flash-safe limits; everything that depends on `t` (camera, segments, transitions, morphs, xform, video clock) is evaluated per output frame. Consequence: the 60 fps frame at `2k/60` equals the 30 fps frame `k` pixel for pixel (`tests/v11/res.js` R7).
- The live stage draws at every `requestAnimationFrame` with the extrapolated continuous clock, so it already plays at the screen's refresh rate.

**Export UI.** `X.range(app)` returns `{start, end, dur, fps, res, w, h, profile}`; `X.profileId`, `X.profile`, `X.stageArg(res)`, `X.screenFits(res)` (physical screen pixels vs output), `X.COST` / `X.estimate(res)` (measured per-frame cost for the warnings). The stage reports `outW/outH`, `screenW/screenH`, `pixelScale`; the panel shows the real pixel size and **TOO SMALL** when an exact stage is clipped.

## 6. Window link protocol

| Direction | Messages |
|---|---|
| panel → stage | `project` (full JSON, debounced 60 ms), `overlay` (`{mode: 'take'|'live', transient}`), `clock`, `media-changed`, `analysis-changed`, `stage-mode` (`{blank}` - phase 7: only the background) |
| stage → panel | `hello` (panel answers with project + overlay + clock), `stage-status` (size, fps), `key` (`{code, shift, ctrl, alt, age}`; the panel compensates `age` when stamping recorded events) |
| panel ↔ panel | `peer-hello` / `peer-here` (a second panel asks), `peer-takeover` (the new tab continues), `peer-saved` (the old tab saved its last change and became read-only) |

## 7. Extending

- **New element type:**
  1. Add defaults to `S.TYPES` and animations to `S.ANIMS` (schema.js).
  2. Add a renderer object to `TBE.ElementTypes` (elements.js).
  3. Add a field list to `F` (inspector.js).
  4. Add it to `S.ADDABLE`.
- **New action / deck button:** add an entry to `A.DEFS` (actions.js). Visual actions return specs `{a, target, p, d, e}` and `perform()` handles all modes. Optionally add a button in deck.js.
- **New event action** (like `focus` or `shake`): add a track in `Evaluator.prepare()` + an output in `state()`, render it, and add a chip in timeline.js + a panel in inspector.js.
- **Schema change:** bump `S.VERSION` and migrate in `S.normalize()` (idempotent — `normalize` runs on every load and undo). Old files must keep opening.
- **New comms layout:** add it to `S.COMMS_LAYOUTS` / `S.COMMS_PRESETS`, position the parts in `ET.comms.update` (elements.js), and style `.lay-<name>` in stage.css.
- **New waveform style:** add it to `S.WAVE_STYLES` and to `ET.comms.drawWave`. Read audio only through `TBE.clips.levels / bandsAt / scope`, so edits are respected.

## 8. Testing

Headless Chromium (Playwright) opened `index.html` **from the folder via file://** and ran end-to-end:

- Director recording through real key presses: events land on exact frames.
- Replay state checks.
- Dragging a timeline chip (+1.5 s exactly), undo / redo, timecode entry `00:16:12 → 16.4 s`.
- Edit-mode placement; Live mode and reset.
- Test-signal import → analysis → waveform reacts and is identical at the same time.
- Audio master clock.
- Stage window: sync within ~3 ms; keys pressed in the stage are recorded.
- Media import / assign (also shown in the stage), drag-move in a tilted view.
- JSON and ZIP export → import into a fresh profile (all media byte-exact), reload recovery.
- Video import with frame-exact scrubbing.
- Shortcut editor, cue editor, camera preset from view.
- No page errors.

**Phase 2** (Playwright scripts, run against `file://` in fresh browser profiles):
- **Trim:** a 60 s source with in 10 / out 23 at 5 s renders sample-exact (timeline 5–18 s = source 10–23 s), with silence before and after.
- **Split into three** (one cut on a frame, one not): the render is **bit-identical** to the unsplit clip. `A.out === B.in`. Undo / redo work.
- **Delete** the middle piece: the gap is exactly silent and the sides are unchanged.
- **Ripple delete:** later clips move by the removed length; actions of this take and of the other take move; an action inside the cut is parked at the cut; the audio after the cut equals what followed.
- **Two speakers:** each speaker's waveform reacts only during their own clips. Gaps settle to 0. Moving a clip moves its activity. Scrubbing is deterministic. The muted-clip option works. Follow-clips mode follows its priority rule.
- **UI:**
  - Trim, fade and move handles via real pointer drags, including edge-to-edge snapping and dragging to another track.
  - Context menu speaker assignment and Ctrl+Z.
  - Typing a timecode for the in-point.
  - **S**, **Delete**, **Shift+Delete**, Ctrl+C / V via real key presses; S inside a text field does not split.
- **Live output** (analyser on the master bus): sound inside clips, silence in gaps. A seek into a clip plays at once. A clip moved under the playhead while playing is heard. Muting a track while playing silences it. Two tracks mix exactly. A project without audio keeps the silent clock.
- **Director:** recording over the edited narration, with replay showing the right speaker and active waveform.
- **ZIP package** (edited clips + music) → fresh profile: identical audio JSON and an identical render.
- **Phase 1 upgrades:** a phase 1 package (gain 0.8) renders as source × 0.8; phase 1 offsets ±, speaker and mute migrate; a project autosaved by the **real phase 1 app** opens in phase 2 with every element, event and cue.
- **Music:** off by default; loops for the briefing; fades; narration render unchanged with music on; never moves with narration ripple; never extends the timeline.
- **Stage window:** the comms waveform reacts inside clips and settles in gaps.
- The six comms layouts, five waveform styles and SIGNAL LOST were rendered and checked visually.
- Phase 1 regression scripts (inspector, shortcut / cue editors, video scrubbing, Director, stage sync, import) still pass.

**Phases 3–5** (scripts in the test folder, `file://`, fresh profiles):
- **Resize / move:**
  - Body drag moves only; right edge → width only (left edge anchored); bottom → height only; corners about the opposite corner; Shift ratio.
  - The same under a tilted / rotated camera and for a rotated element.
  - The map never moves; the first press on a map only selects it; map handles change its scale.
  - Undo / redo.
  - Comms: handles match a speaker's own size, resize that speaker only, keep the grow-from corner.
- **Speaker looks:**
  - Keys / Director / timeline switch Jane → Lisbon → Cho inside one panel, each with their own layout, size, colour, status and waveform source.
  - Profiles are never overwritten; scrubbing and replay reproduce it; save / reopen keeps it.
- **Camera:**
  - Keyframes arrive exactly and glide without jumps (linear midpoint, geometric zoom).
  - P while recording stores a keyframe; changing a keyframe's mode keeps it a keyframe.
  - An aimed preset follows its element.
  - Shake is deterministic and gone afterwards.
- **Focus:** each of the 8 effects on its own does exactly its job; enlarge = +8 %; the stage window shows the focus without editor handles.
- **Graphics:**
  - All outline shapes draw.
  - Polygon points reshape with the box.
  - A marker stays on its map spot through map move / scale / rotate.
  - Two routes draw at their own times and speeds; double-headed route.
  - All 9 marker shapes render; the target pulses.
  - A connection follows its element and fades when it is hidden.
  - Deleting a linked element leaves a free end at its last place.
  - Duplicates are independent.
- **Integration:**
  - The real phase 2 app's autosave reopens with every clip / take / event / speaker / cue / element.
  - A real phase 2 package imports the same way.
  - A phase 3 package (looks, statuses, focus, outlines, links, keyframes, aimed presets, audio) round-trips identically.
  - `stage.html?obs` is exactly 1920×1080 at scale 1 with no UI.
- **Regressions:** all phase 2 suites and phase 1 end-to-end scripts still pass.

**Phases 6–7** (`tests/phase6-7/`: `p6a.js`, `p6b.js`, `p7.js`, `p9.js`, `smoke6.js` — 57 checks).

**Phase 8 / 1.0** (`tests/phase8/`): data safety (`p8a`), usability + comms morph (`p8c`, `morph`), export reliability incl. pixel parity stage ⇄ PNG, focus blur, ZIP parts, unique folders, disk-full handling, chroma and sample-exact WAV (`p8e`), flash-safety measurement (`flash`), core functions (`units`), the 0.4.0 → 1.0 upgrade with a project autosaved by the real 0.4.0 app (`p8u`), end-to-end scenarios A–E (`e2e`), the acceptance workflow through the interface (`accept`) and the performance benchmark (`perf`). All earlier suites were moved into `tests/` with relative paths and run by `node tests/run-all.js`. Results: `docs/TEST-REPORT.md`.

## 9. Phase plan

1. **Foundation + Director core** — done.
2. **Comms & audio** — done: non-destructive clip editor, clip-aware playback, speakers per clip, music layer, six comms layouts, waveform styles, status badges, WAV export.
3. **Timeline & Director** — done (this build): length handles, box select, groups, disabled events, lane menus, element timing, loop range (Shift+drag on the ruler), audible scrub, cross-project element copy. *Side-by-side take comparison is not built; switch takes in the timeline bar instead.*
4. **Camera & focus** — done (this build): keyframes, aimed presets, shake, focus effects (dim, spotlight, blur, glow, outline, vignette, enlarge, camera).
5. **Tactical graphics** — done (this build): objective outlines (rect / ellipse / brackets / polygon), connections attached to objects, double-headed routes, location-dot marker.
- **Fixes in this build:** move vs resize separation (all box elements, any camera); one comms panel with per-speaker looks + dynamic statuses.
6. **Media & composition** — done (0.4.0): footage clock + video events, expand / return, evidence actions, groups, presets, scene templates, scene duration + transitions, macro step lengths / off / recorded-copy choice, 21 effect kinds per element / group / scene / picture.
7. **Export** — done (0.4.0): Export tab with range, OBS arm / play range / auto-stop, transparent PNG sequence, chroma colour + chroma-safe, audio categories, WAV per range / category, missing-media report. *OBS Browser Source playback was not built (Window Capture is the supported route; see the export guide).*
8. **Production release** — done (1.0.0): data safety (save truth, emergency copy, restore points, two-tab takeover, safe imports), export reliability (routes / outlines / links and focus blur in PNG frames, new folders, ZIP parts, cancel / failure handling, exact WAV and footage sound), comms size morph, flash-safe effects, type styles + readability hint, status strip, filter, new-from-layout, missing-media banner, first-start guide, new demo, full regression suite with a runner.
9. **Output profiles** — done (1.1.0): design canvas separate from the output (1080p / 1440p / 4K), vector graphics and canvases at output resolution, exact stage windows per size, PNG frames at any size off screen, media detail check, 60 fps timeline grid, fixed 30 Hz texture clock, measured costs.
