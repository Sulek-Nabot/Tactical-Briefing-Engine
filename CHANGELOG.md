# Changelog — Tactical Briefing Engine

## 1.1.0 — Optional output resolution and frame rate

**Project format stays version 4; nothing moves.** Every position, size, camera pose and event stays on the 1920×1080 design canvas and in seconds. 1.0 projects open as *1920×1080 · 30 fps* with a 30 fps grid — exactly as before. A 1.1 project still opens in the real 1.0.0 app with every event at the same time (tested).

### Output profiles (Export tab › Output profile)
- **1920×1080 · 30 fps** (default, unchanged), **1920×1080 · 60 fps**, **2560×1440 · 60 fps**, **3840×2160 · 30 fps**, **3840×2160 · 60 fps** (plus 24 / 25 fps for PNG frames).
- The **design resolution is separate from the output resolution:** the same layout is drawn with more pixels. Text, lines, routes, outlines, connections, frames, effects and the **comms waveform** (its canvas now gets the output's pixels) are drawn at the output resolution — a 4K frame is not an enlarged 1080p image (tested: scaled down it equals the 1080p frame; it has ~4.5× the fine detail of an upscale).
- **Check media detail** names pictures and footage that are shown bigger than their own pixels at the chosen size (measured where they are really on screen, through the camera), how much, when, and how wide a file would need to be.
- **PNG frames** at every profile, rendered off screen — **4K works whatever your monitor size.** Folder / ZIP names and the README state the size; the README tells you the Resolve timeline settings. Size and time estimates before the export come from measurements.
- **Exact stage windows:** `stage.html?obs` (1920×1080, unchanged), `?obs=1440`, `?obs=2160`; the Export tab's button follows the profile and warns when the window cannot fit on your screen. The normal stage in fullscreen on a 1440p screen draws natively at 2560×1440. The top bar shows the stage's real pixel size and **(TOO SMALL)** when an exact stage is clipped.

### 60 fps
- Every 60 fps frame is calculated at its own moment (camera, keyframes, routes, fades, transitions, comms morphs, expanding windows, footage). Tested: the even frames equal the 30 fps frames, the odd ones are new in-between pictures.
- Random texture (grain, glitch jitter, decode letters, blinking lights) runs on a fixed 30 Hz texture clock at every frame rate, so the look and the flash-safety limit stay identical.
- **Timeline frame grid** (Project settings): 30 fps (default) or 60 fps — snapping, timecodes and recorded presses. Changing it never moves an event; the panel says how many events lie between frames of the new grid. All "30 fps" labels now show the grid in use.
- The live stage draws at every screen refresh at the exact moment (tested: the drawn time follows the clock within 0.3 ms, no drawing rounded to 30 fps steps). **New safeguard:** a re-sync to the panel clock while playing (every 0.5 s) is glided over 250 ms instead of applied as a jump, so a correction on a busy PC can never show as a stutter at 60 fps. On the test machine the re-sync corrections were already tiny (≈ 0.2 ms with or without the glide). Seeks and play / pause still take effect at once.
- WAV of a 60 fps range is exactly as long as its PNG frames (tested).

### Measured (test PC, software rendering, the demo's busiest scene)
- Per PNG frame: 1080p 0.26 s / 2.8 MB · 1440p 0.37 s / 4.6 MB · 4K 0.66 s / 8.9 MB (transparent; with the dark background up to 3.8 / 6.3 / 12.8 MB). Drawing costs about the same at every size (~0.1 s); the PNG encoding grows with the pixels. The JavaScript heap stayed below 75 MB at every size (36–73 MB across runs); browser memory rose by at most ~430 MB during a 4K export. Details: docs/TEST-REPORT.md part 2.

### Tests
- New suite `tests/v11/res.js` (37 checks), with the real 1.0.0 app as a fixture (`tests/fixtures/old-apps/1.0.0`). Final code: **404 checks passed, 0 failed** (35 suites). One 1.0 check that had hard-coded the version string "1.0.0" now accepts 1.x.

## 1.0.0 — Phase 8 (production release: stability, export reliability, polish, tests)

**Project format stays version 4.** Projects from every earlier version open unchanged — tested with a project autosaved by the real 0.4.0 app in the same browser profile, and with real packages from phases 1, 2 and 3–5. New settings get defaults (*Flash-safe effects* on, *Animate size changes* on); nothing is removed.

### Data safety
- **Saving tells the truth.** The top bar (and the new status strip under the preview) shows *unsaved changes* / *saved* / *save failed*; a save only counts when the browser confirms it.
- **Closing the tab right after an edit loses nothing:** the last change is saved on close, with an emergency copy as a backup. If that copy is newer than the saved project, the engine asks at the next start (*Unsaved changes found*).
- **Restore points:** one when a project opens, one every 5 minutes of editing (the last 12). *Project tab › Restore points…* opens one **as a copy**.
- **Two tabs can no longer overwrite each other.** The second tab asks; *Continue in this tab* makes the other one save its last change and stop saving (red **NOT SAVING** bar).
- **Imports never overwrite:** a media file with the same id but different content gets a new id (every element is re-pointed); a project or a name that exists already comes in as "(imported)" / "(2)".
- Damaged or wrong files get a plain explanation (not a ZIP, damaged ZIP, ZIP64, a frames or template ZIP, broken JSON). A damaged saved project no longer blocks the start.
- Packages are read and written in pieces (streamed CRC, `Blob.slice`), so big packages no longer need all their media in memory twice. ZIPs over 4 GB are refused with a clear message.
- The undo history has a memory budget (big projects keep fewer steps instead of hundreds of MB).
- *Delete* asks first when it removes a scene, more than 5 elements, or events that Director takes still use — and says which takes. Nothing in a take changes silently.

### Export reliability
- **PNG frames now include every route, outline and connection line.** Their SVG masks were so large that the frame renderer dropped the masked lines — fixed by sizing each mask to its path. (0.4 PNG exports were missing these lines.)
- **Focus "blur the rest" is now in PNG frames** (rebuilt from plain layers), and it now also **works live**: in 0.4 the blur layer was hidden by the stylesheet and never appeared on the stage either.
- **Frame folders:** every export creates a **new subfolder** (`…_2`, `…_3`) — nothing is overwritten. **ZIP downloads** are split into parts of up to 900 frames / ~600 MB instead of being refused.
- **Cancel** stops after the current frame and says what was kept; a full disk or lost folder permission stops with a plain message; the README in the folder marks an unfinished export as *INCOMPLETE*. Closing the tab during an export asks first.
- Progress shows time left, size so far and the estimated total; more than a minute of frames asks first.
- Frames whose video was not ready are reported **once** at the end; a file that keeps failing no longer costs 4 s per frame.
- **OBS range runs** stop a running recording first (a run never records into a take), pause the timeline loop while they run, report *STOPPED* when you pause by hand instead of claiming *DONE*, and warn when no stage window is answering.
- **WAV:** exactly as long as the range (to the sample). **Footage sound** segments start and stop at the exact event times instead of the nearest frame.
- Downloads keep their link alive long enough for a *Save as* dialog.

### Communications and cinematic polish
- **Speaker size morph:** when the next speaker uses another panel size or layout, the frame grows or shrinks smoothly from the previous size (anchored at the panel's *grow from* corner) instead of jumping; the new layout is revealed inside it. Option *Animate size changes*.
- **Flash-safe effects** (Project settings, on by default): flicker, signal loss, glitch / interference bursts and the atmosphere flicker change at most 6 times per second, so the picture never flashes more than 3 times per second (photosensitivity guideline). Measured by an automated test; switch it off for the old behaviour.
- **Type styles** for text (Headline, Section title, Phone-safe callout, Lower third, Readout, Monitor OSD, Small caption) and a **readability hint**: the text's real size on the 1080p output at the playhead, with a phone verdict.

### Interface
- **Status strip** under the preview: take (and ● REC), visible scene(s), active speaker, current camera move, save state — visible on small screens too.
- **Scenes tab filter** (name, type, text, group); **timeline Fit** button.
- **New from layout…** (Project tab): a new case with the same look, one empty take and no narration.
- **Missing media** banner in the Media tab, naming the files and what to do.
- **First-start guide** in the Scenes tab (hide it once read); **Load demo ▾** offers the new demo and the original 0.4 demo.
- **Preview quality** (preview bar) only affects the editor preview — the stage and every export keep the project's output quality.
- **Dialog fix:** *Cancel* in confirmation dialogs now closes the dialog (before, only ✕ / Esc did).
- **Messages:** one plain message per problem (missing audio, undecodable audio, storage full …), repeated messages are counted instead of repeated, technical detail stays in the log (▸) with *Copy diagnostics*.

### Performance
- Dragging events and clips on long timelines updates only what moved (≈ 78 ms → ≈ 14 ms of script time per drag step on an 8-minute project).
- Measured limits for small / 2-minute / 8-minute projects are in docs/TEST-REPORT.md.

### Demo
- New 56 s demo **"PATRICK JANE — THE INTRUDER CASE"**: opening card, map reveal, markers and routes, four speakers in one panel with four looks (the panel morphs between sizes), camera keyframes, objective focus, surveillance inspection with freeze frame, signal drop, tactical scan, end card. Placeholder data and a non-speech placeholder signal only.
- The original 0.4 demo is still available (Load demo ▾, or `index.html?demo=0.4`).

### Tests
- 35 automated suites (phases 1–8) with relative paths, a runner (`node tests/run-all.js`) and a written report — see docs/TEST-REPORT.md and tests/README.md.

## 0.4.0 — Phases 6 + 7 (composition, media control, effects, export)

**Project format → version 4.** Phase 1–5 projects and packages open automatically. New settings get their defaults; nothing is removed, and the old timing is unchanged (verified against the 0.3.0 engine).

### Evidence inspection (Part 1)
- **Footage clock.** New *video* events: play / pause / freeze / jump / stop, each with an optional **source time** and speed. The footage time is calculated from the timeline, not from when the panel appeared. Seeking reproduces the same frame.
- **Expand / return.** New *xform* events move or resize any element smoothly. *Expand* follows the element's own setting:
  - bigger around its centre,
  - centred on screen (HUD),
  - a box you drag while it is expanded.
- **Actions** Open (Shift+O), Expand (U), Play/Pause (I), Freeze (Shift+I), Return (Shift+U), Close (D): deck row, inspector *Inspect* buttons, timeline right-click and deck-button steps. All keys can be changed.
- **"At the playhead: play from 00:42"** places one exact footage event.
- **Video panel settings:**
  - *Plays when it appears* (autoplay),
  - *Mute its sound* and volume (the panel plays it; the stage never does),
  - chroma key (colour, tolerance, softness, spill),
  - see-through panel background.
- One `<video>` per panel; it is not duplicated for different states.

### Layers and groups (Part 2)
- **Groups** (Ctrl+G / Ctrl+Shift+G). Members keep their parent (scene or map), coordinates, ids and events; they only point to the group.
  - A click selects the whole group; Alt+click picks one member.
  - The group's own show / hide fades all members on top of their own animations.
  - Duplicating a group copies its members; copy / paste keeps groups.
- **Several elements selected:** enable / disable, lock, group, duplicate, copy, save as preset, delete, move to scene.
- **Move to scene** for elements that sit directly in a scene.
- An enable / disable toggle on every layer row; group and FX badges.
- **Element presets** (library in this browser): save, insert any number of times with fresh ids. Map annotations re-attach to a map.
- Dragging or resizing an expanded element edits its expanded box; the element's own position stays untouched.

### Scenes (Part 3)
- **Scene duration** (auto-hide after N s).
- **Scene transitions:** instant cut, fade (dip to colour), tactical scan, digital interference, brief signal loss, map zoom, camera movement, analog distortion.
  - Each has length, intensity, colour and easing.
  - Each scene change can override it (type, length, shift) on its Show event.
  - Transitions are drawn on the timeline.
- **Scene templates:** save a scene with everything in it (plus the deck buttons that only control it); insert into any project; **export / import as .tbe-template.zip with its media**.
- **Duplicate scene** button. Reorder, disable and Director scene changes are unchanged.

### Macros (Part 4)
- Steps can be **switched off**, moved up / down and duplicated.
- Every step has a delay **and a length** (shown, animation, move, effect).
- A timing diagram shows the steps after one press.
- New step types: footage, expand / return / move, effect.
- **Recorded uses are never changed silently.** Each recorded press remembers the button version. After you edit the button, the editor lists outdated recordings and offers **"Use the updated macro"** (re-creates them at the same press time, undoable) or **"Keep the recorded actions"**.

### Effects (Part 5)
- **21 effect kinds:** VHS, glitch, signal interruption, digital interference, chromatic separation, CRT, scan lines, grain, tactical scan, light flicker, lighting variation, warning flash, soft glow, evidence highlight, desaturation, dimming, dip to colour, analog distortion, camera zoom punch, camera whip, camera shake.
- **Always-on** on one element, a group (all members) or a scene (all its elements), with on / off, intensity and colour.
- **Timed effect events** on an element / group / scene / the whole picture:
  - intensity, length, envelope (hold / peak / hit / pulse), colour, easing;
  - placed from the inspector, the timeline, deck buttons or the J / Shift+J keys.
- Deterministic (same frame = same picture). Hidden elements cost nothing. Quality *Low* skips noise and colour separation.

### Export (Part 6 / Phase 7)
- New **Export tab:** take, range (start / end / duration, playhead, loop range), preview range.
- **OBS run:**
  - stage at exactly 1920×1080 (`stage.html?obs`),
  - **Arm** (exact first frame), **Play range** with lead-in,
  - automatic stop at the end (hold or blank).
  - The engine does not control OBS itself.
- **Transparent PNG sequence:** real RGBA 1920×1080 frames at 24 / 25 / 30 / 60 fps, rendered frame by frame (videos seeked per frame), into a folder or a ZIP. *One frame* check export.
- **Chroma key colour** (default #00FF00, any colour) plus **chroma-safe** mode (no glows / soft shadows).
- **Audio categories:** narration, character dialogue, music, video sound, each with on (played + exported), level and *mute here*.
  - The comms waveform keeps reading the analysed recordings.
  - **WAV of the range:** mix or one file per category.
- Stage *blank* mode (only the background).

### Portability (Part 7)
- Imports report **missing media by name** and dangling references. Older versions are migrated with a log line.
- Importing a project that already exists makes a copy (never overwrites).
- Packages restore all media in a cleared browser with the same ids (tested).

### Integration (Part 8)
- Transparent WebM / PNG and **chroma-keyed footage** from other tools play in image / video panels, with no frame and a see-through background. See docs/EXPORT-GUIDE.md §6.

### Demo
- **Duration 31 s.** New since 21 s:
  - placeholder CCTV clip (generated, no speech) with **VHS on the footage only**,
  - the **SURVEILLANCE INSPECTION** macro (Z) recorded in Take 1 at 20.4 s: highlight, dim map, camera, expand, inspection border, play from 00:01,
  - freeze, play, return, close,
  - a group ("Incident cluster") that fades out and back,
  - a tactical-scan scene transition,
  - a signal-loss burst.
- The demo cue *CHO · PURSUIT* moved from J to Shift+C (J is now *Glitch*).

### Other
- The default chroma green changed from #00B140 to **#00FF00**, as requested.
- New docs: docs/EXPORT-GUIDE.md, this changelog.

## 0.3.0 — Phases 3–5
Move / resize separation, per-speaker comms looks, statuses, camera keyframes and aimed presets, focus effects, objective outlines, connections, timeline tools.

## 0.2.0 — Phase 2
Non-destructive audio clips, music layer, comms layouts and waveforms, WAV export.

## 0.1.0 — Phase 1
Engine, stage window, scenes, elements, timeline, Director / Live modes.
