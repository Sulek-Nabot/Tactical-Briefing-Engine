# Tactical Briefing Engine — manual
### Version 1.1.0 — production release + optional 1440p / 4K and 60 fps output

A cinematic, intelligence-style briefing you **direct live with buttons while your own narration plays**. The engine records every press at its exact moment. You then replay the briefing, fix timings on a timeline, and record the clean result with OBS — or export PNG frames and WAV — for DaVinci Resolve Free.

It runs offline in Chrome or Edge, straight from this folder. There is nothing to install and nothing to pay for.

> **No voices, no speech synthesis, no subtitles.** The engine never generates or transcribes speech. It only *measures the loudness and frequencies* of recordings you import, so the communications waveform moves with your voice. You decide which speaker a piece of audio belongs to.

**New in 1.1 — output profiles (optional; 1920×1080 at 30 fps stays the default):**
- **1080p60, 1440p60, 4K30, 4K60.** Your scenes keep every position: they are designed on the 1920×1080 canvas, and a bigger output draws the same layout with more pixels. Text, lines, routes, effects and the comms waveform are drawn **at the output resolution** (not an enlarged 1080p picture).
- **4K on any screen:** PNG frames are rendered off screen, so a 2560×1440 monitor is no limit. 1440p60 records with OBS from the stage in fullscreen.
- **Real 60 fps:** every frame is calculated at its own moment; the timeline grid can be 30 or 60 fps without moving any event.
- **Check media detail** tells you which pictures / videos are too small for genuine detail at the chosen size.
- Measured times, sizes and the honest limits: **docs/EXPORT-GUIDE.md §0b** and **docs/TEST-REPORT.md part 2**.

**New in 1.0 (phase 8 — stability, export reliability, polish):**
- **Your work is safer:** honest save state, nothing lost when the tab closes right after an edit, **restore points**, no more two tabs overwriting each other, imports never overwrite, plain-language messages with *Copy diagnostics*. → **docs/TROUBLESHOOTING.md**
- **Exports you can trust:** PNG frames now contain **routes, outlines, connections and the focus blur** (0.4 frames missed them), every export goes into a **new folder**, long ZIPs come in **parts**, cancel and disk-full are handled, WAVs are **sample-exact** to the range, and a range run never records into a take. → **docs/EXPORT-GUIDE.md**
- **Cinematic polish:** the comms panel **morphs smoothly** between speakers with different sizes, **flash-safe effects** (never more than 3 flashes per second), **type styles** with a phone-readability hint.
- **Easier to use:** a **status strip** under the preview (take · scene · speaker · camera · save), element **filter**, timeline **Fit**, **New from layout…**, missing-media banner, first-start guide, delete confirmations that say which takes are affected.
- **New demo** "PATRICK JANE — THE INTRUDER CASE" (56 s). The original 0.4 demo is still under *Load demo ▾*.
- **Tested:** 35 automated suites (phases 1–8), the acceptance workflow driven through the interface, and an upgrade test with a project saved by the real 0.4.0 app. → **docs/TEST-REPORT.md**
- Ten-minute start: **docs/QUICK-START.md**. Everything that changed: **CHANGELOG.md**.

Phases 6–7 recap: evidence inspection (expand / play / freeze / return footage from exact source times), groups, scene transitions and templates, macros with step timing, 21 effects per element / group / scene / picture, the Export tab.

Phases 3–5 recap: move and resize are separate; one comms panel with a look per speaker; camera keyframes, aimed presets and shake; focus effects; objective outlines and connections; timeline tools.

Phase 2 recap: non-destructive narration editing, music layer (OFF by default), six comms layouts, waveform styles, status badges, WAV export.

Projects from every earlier version open automatically and keep everything — tested with real packages from phases 1, 2 and 3–5 and with a project autosaved by the real 0.4.0 app.

---

## 1. Start (1 minute)

1. **Unzip** the folder somewhere permanent, for example `Documents\Briefing Engine`. Don't run it from inside the zip.
2. **Double-click `index.html`**. It opens the **Director Control Panel** in Chrome or Edge.
3. The first time, the demo **"PATRICK JANE — THE INTRUDER CASE"** loads automatically, with a short guide at the top of the Scenes tab. Press **SPACE** to play it.
   - If you used an earlier version in this browser, your last project opens instead — unchanged.
   - To see the new demo (or the original 0.4 demo), go to **Project tab › Load demo ▾**. A demo always loads as a new project.
4. Click **OPEN STAGE WINDOW** (top right). This is the **clean briefing**: no buttons and no cursor. It is the window you record. Double-click it for fullscreen. If the browser blocks the pop-up, allow pop-ups for this page (an icon appears in the address bar).

Everything **autosaves inside this browser** every few seconds. For real backups, see section 10.

---

## 2. The 10-minute demo tour

The demo's "recording" is a **placeholder signal, not speech** — filtered noise standing in for four voices, recorded as one raw take with pauses and handling knocks. It is already edited into **nine clips** (Dispatch, Jane, Lisbon, Cho …) with the knocks and pauses trimmed away. Every name, place and picture is a placeholder for a hypothetical crossover, not canon.

**A. Watch Take 1.** Press **SPACE** (the strip under the preview shows the scene, speaker and camera move as it plays):

| Time | What happens |
|---|---|
| 00:00:00 | A short glitch; the opening card types itself in: **PATRICK JANE — THE INTRUDER CASE** |
| 00:01:27 | The relay comes in over the card: **DISPATCH** in the comms panel (red, *tactical* look), waveform moving |
| 00:04:12 | The card closes, the interface cascades in, the **map scans in** and the camera sweeps from a wide establishing shot |
| 00:05:09 | **Jane** takes over the **same panel**: the frame **morphs** from Dispatch's size to hers (portrait scan); *TRANSMITTING* |
| 00:06:06 | Incident circle, then the witness dot (both members of the *Incident cluster* group) |
| 00:07:18 | The **route draws** in; the camera glides along it through two **keyframes** ◆ (00:09:12, 00:11:18) |
| 00:10:15 | **Lisbon** in her own compact blue look (crossfade + morph) |
| 00:12:06 | The objective and the target building outline draw in; the camera pushes in |
| 00:13:24 | **Focus** on the objective: the rest dims, glow + outline + vignette; Jane speaks again at 00:14:27 |
| 00:20:15 | **Cho**, minimal green look (glitch transition), *IN PURSUIT*; his dotted route draws, the camera frames it, *LAST SEEN* |
| 00:23:27 | The incident cluster fades out as one group |
| 00:24:18 | **SURVEILLANCE INSPECTION** (one deck button, recorded): highlight, map dims, camera moves, the CCTV clip opens, **expands** into the free area, gets an inspection border and **plays from 00:01**. VHS interference is on this clip only |
| 00:28:18 | **Freeze frame** with a glitch · 00:29:27 plays on · 00:31:18 **returns** · 00:32:12 closes |
| 00:32:27 | Lisbon; the surveillance still opens, a **connection** links it to the residence, **spotlight** focus |
| 00:37:03 | Dispatch — **SIGNAL LOST**: the panel turns to static, the picture drops out for half a second, camera shake |
| 00:40:27 | Jane's conclusion: the group returns, the camera pulls back, a **tactical scan** sweeps the map, the status callout decodes |
| 00:47:12 | Comms closes, the interface and the map close, **end card** *CASE REMAINS OPEN* (dip to black) |
| 00:54:18 | The end card fades out; 00:56:00 end |

The CCTV clip is placeholder footage generated from a code-drawn picture (no real person, no speech). The original 0.4 demo and its tour: **docs/DEMO-0.4-TOUR.md**.

**B. Edit the narration.** Click a clip on the timeline (bottom).
- Drag its **edges** to trim; the sound really stops there.
- Press **S** with the playhead over a clip to split it.
- Drag a piece somewhere else, or onto another track.
- **Delete** leaves a silent gap. **Shift+Delete** closes the gap and pulls everything after it earlier.
- **Ctrl+Z** undoes anything.
- Right-click a clip for every option, including **Speaker** and **Restore full length**. Restore full length brings back the knocks and pauses: nothing is ever cut out of the file.

**C. Record your own version.**
1. In the timeline bar, pick **Take 2 — record yours** (it is empty).
2. Click **DIRECTOR** (the bar turns red), press **Home**, then **● REC** (or **F8**). Playback starts and every press is recorded (the strip shows **● REC → Take 2**).
3. Direct with the keys or the deck buttons under the preview:

| Key | What it does |
|---|---|
| **C** | Comms panel on, Jane speaking |
| **1 / 2 / 3 / 4** | Speaker Jane / Lisbon / Cho / Dispatch |
| **M** | Show / hide the map |
| **T** | Incident circle, then the witness |
| **A** | Draw the route |
| **O** | Objective + building outline + focus |
| **Shift+C** | Cho, IN PURSUIT, with his route |
| **Z** | SURVEILLANCE INSPECTION (macro) |
| **E** / **B** | Surveillance still / back to the map |
| **L** | Dispatch: SIGNAL LOST (+ signal drop and shake) |
| **U** / **Shift+U** · **I** / **Shift+I** · **D** | Expand / return · play-pause / freeze · close the selected window |
| **G** / **Shift+G** | Focus the selected element / clear the focus |
| **P** | Camera keyframe (the view in the preview, arriving now) |
| **H** | Camera shake |
| **5–8** | Camera presets 1–4 |

4. Press **■** (or **End**) to stop. Your presses appear as chips on the timeline; a red dot means "recorded in Director Mode".

**D. Replay it.** Press **↻ REPLAY TAKE** (or **R**). The briefing replays exactly, in sync with the edited audio.

**E. Fix a timing.**
- Drag any chip. With **Snap** on, it lands on exact 30 fps frames.
- Or click a chip and type a time in the Properties panel: `00:16:12` (min:sec:frame), `16.4` (seconds) or `492f` (frames).

---

## 3. The three modes (top bar)

| Mode | What the buttons and keys do | Use it for |
|---|---|---|
| **EDIT** (blue) | Place the action as an event **at the playhead**. Nothing plays by itself. | Building scenes, adding media, precise manual timing. |
| **DIRECTOR** (red) | **● REC + playing:** saved at the exact narration time. **Not recording:** rehearsal only (shown, not saved). | Performing the briefing over your narration. |
| **LIVE** (amber) | Act **immediately** on a free-running clock. **Never saved.** Esc resets. | Spontaneous takes captured directly with OBS. |

- **REC** again pauses recording while playback continues. **STOP** ends it.
- **Recording pre-roll** (Project settings) starts recording a few seconds before the playhead.
- **Takes:** use **+ New**, **Duplicate**, **Rename** and **✕** in the timeline bar.
- "Show / hide" presses are saved as an explicit *show* or *hide*, so a replay always looks the same.

---

## 4. Edit your narration (non-destructive audio clips)

Import your recording in the **Audio tab** (**Import narration…**), or drag audio onto the window. Each file appears on its own **track** as a **clip**.

A clip is a *window onto the file*. It has:
- **Starts at (timeline):** where it sits in the briefing.
- **In-point / Out-point (source):** which part of the recording plays.

**The file itself is never changed.** Splitting or duplicating creates new windows onto the same file, not copies. A trimmed clip can always be extended again, or restored with **Restore full length**.

| To… | Do this |
|---|---|
| **Trim** the start or end | Drag the clip's left or right **edge**. Or type exact **In-point / Out-point / Duration** timecodes in the Properties panel. |
| **Split** | Put the playhead over the clip and press **S** (or **✂ Split**). With clips selected, only those are split; with none selected, every unlocked clip under the playhead is split. |
| **Move** | Drag the clip. It **snaps** to other clips' edges, the playhead and 0 (within 7 px), otherwise to 30 fps frames when **Snap** is on. Clips can sit edge-to-edge with no silence, or apart with a silent gap. |
| **Move to another track** | Drag it up or down onto the other lane, or right-click › *Move to track*. |
| **Copy / paste / duplicate** | **Ctrl+C**, then **Ctrl+V** pastes at the playhead. **Ctrl+D** places a copy right after. |
| **Delete** | **Delete** removes the clip and **leaves a silent gap**. |
| **Ripple delete** | **Shift+Delete** removes the clip and **closes the gap**: everything after it moves earlier by the clip's length. |
| **Fade** | Drag the small round handle in the clip's top-left / top-right corner, or use the Fade in / out sliders. |
| **Volume, mute, lock, rename** | Properties panel, right-click menu, or double-click the clip to rename. Muted clips are dashed and hatched. Locked clips can't be moved, trimmed, split or deleted. |
| **Undo** | **Ctrl+Z** / **Ctrl+Y**, for every edit. |

**Ripple delete and your animation.** When you remove a piece of narration, the recorded actions after it would otherwise drift out of sync with the words. With **+ actions** ticked (audio bar, on by default), ripple delete moves the recorded actions of **every take** with the audio:
- Actions after the cut move earlier by exactly the removed length.
- Actions that were *inside* the removed piece are kept, parked at the cut, and the status bar says how many to check.
- Choose whether ripple moves **all narration tracks** or only **the same track**.
- **Music never moves** with narration.

**Crossfade** (audio bar): an optional automatic crossfade where two *different* clips touch on one track. A split of one recording needs none: it plays back sample-for-sample like the original.

**Tracks:** **+ Track** adds a narration track. Each track has a name, volume, mute (**M**) and lock (🔒) in the timeline. Click a track's name for its settings.

### Speakers and the communications panel

Right-click a clip › **Speaker** (or use the Properties panel) to say who is talking. Example: record Jane and Lisbon yourself in one file, split it at every change of speaker, then assign *Clip 1 → Jane, Clip 2 → Lisbon, Clip 3 → Jane…*

**Who appears on the panel** (Audio tab › *Speaker display*, or the audio bar):
- **Manual speaker events** (default, as in phase 1): only speaker events decide. These are deck buttons 1–4 and Q / W, recorded or placed.
- **Follow the playing clip:** while a clip assigned to a speaker plays, **that speaker is shown and wins over manual events**. Between clips, the most recent change holds, whichever came later: a manual event or the start of the last clip.
- A coloured band under the timeline's *Speaker* lane always shows who the panel displays at each moment.

**The waveform reacts to the edited audio:**
- It uses the clips assigned to the shown speaker, plus clips with no speaker.
- Trims, gaps, fades and clip volume are respected.
- It settles in pauses and between clips.
- Scrubbing shows exactly the activity at that moment.
- **Muted clips** stay quiet by default; Audio tab › *Muted clips in the waveform* › *Still react* changes that.
- It is drawn from the analysed recording, never from random animation.

### Background music (OFF by default)

Use **Audio tab › Import music…** with your own or licensed music. The music sits on its own lane at the bottom of the timeline:
- Move, trim and fade it like any clip. It **loops** by default; drag its right edge to set how long it loops.
- **Music on** switches it on (it stays off until you do). Use **Music volume** to set its level.
- **Replace music file…** swaps the file and keeps position, trim, loop and fades.
- **Mute music here (picture-only capture)** silences it in the panel without touching the project.
- Music never moves with narration edits, never drives the comms waveform and never changes the briefing length.

### Export the edited audio for Resolve

Use **Audio bar › Export WAV ▾** (or the Audio tab):
- **Narration only**, **Music only** or **Narration + music mix**.
- The WAV starts at 00:00:00 of the briefing timeline, so it lines up with your stage recording.
- It is rendered from exactly the same schedule as playback, at your sound card's rate (usually 48 kHz), with no resampling.

---

## 5. Direct the picture (phases 3–5)

### Move and resize in the preview (EDIT mode)
- **Drag the body** of an element: it only moves; its size never changes.
- **Drag one of the 8 square handles or an edge**: it only resizes. The opposite side stays where it is (Alt = resize from the centre).
  - **Shift** keeps the proportions. You can also tick **Keep proportions** in the element's properties.
  - A minimum size applies, so a panel can never collapse.
- **Drag the round handle** above the box to rotate it (Shift = 15° steps).
- This works with a zoomed, tilted or rotated camera and inside maps. A drag never turns into a different action, and the map behind never moves.
- **Maps** resize by **scale**, so markers, routes and outlines stay on the same spot of the picture. The first press on a map only selects it; you can't drag it away by accident.
- Other handles:
  - Route points and polygon corners: round dots.
  - Marker size: a small square.
  - Connection ends: round dots that you can drop onto another element.
- For exact numbers, use the Properties panel: X, Y, Width, Height, Rotation, Scale. **Ctrl+Z** undoes every drag.

### One communications panel, every speaker with their own look
- The panel's own properties are the **global style**: layout, size, colours, waveform, transition. Every speaker uses it unless they override something.
- **Speakers tab → click a speaker → Communications look.** Each speaker can override:
  - layout and size
  - accent, text, background and border colours
  - waveform colour and style
  - activity light
  - name font and size
  - the change transition and its length
- Fields you haven't changed show the global value. **↺** returns a field to the global style.
- When the speaker changes, the **same panel** takes on the new speaker's look: name, portrait, role, status, colours, waveform style and source, layout and size. There's no need for a second comms layer.
- **Transitions:** instant cut, crossfade, slide, glitch, signal interference or portrait scan. They come with an optional name decode, flash and status-update flash, each with its own length.
- **Statuses:** each speaker has a default status, e.g. ANALYZING (Speaker properties → Status badge).
  - Change it at any moment with a **status event**: a deck button action, the buttons in the speaker's properties, or a right-click on the Speaker lane.
  - A status event can use **custom text and colour** for that moment, or go back to the speaker's default.
  - The list of statuses (label, colour, indicator, "static" effect) is in the Speakers tab.
- **Size:** when a speaker has their own size, the panel grows from its **Grow from** corner. If you select the panel while that speaker is active, the handles resize **that speaker's** size.

### Camera: presets, keyframes, shake
- **Presets** (Camera tab) are unlimited, renameable and reorderable; presets 1–8 have keys.
  - A preset can **aim at an element** (Properties → *Aim at element*). It frames that element with the preset's angle and lens, and keeps following it if you move the element.
  - The demo has three: *Full map overview*, *Surveillance close-up* and *Objective focus*.
- **Keyframes ◆:**
  1. Set a view: Camera tab → tick "Use this camera…" and adjust, or use wheel / right-drag / Alt+drag in the preview.
  2. Put the playhead where the camera should **arrive**.
  3. Press **P** (or **◆ Keyframe at playhead**).
  4. Do the same later in the timeline. The camera glides between your keyframes.
  - Drag a ◆ on the timeline to retime it.
  - Click it to type exact values (X, Y, depth, zoom, tilt, turn, roll, lens) and to set the easing and transition length. ▶ plays the move.
  - In the keyframe list: ⧉ duplicates, ✕ deletes.
  - **P** also works while recording in DIRECTOR mode.
- **Shake (H):** strength, speed and length. It is added on top of the camera and is identical on every replay.

### Focus (G / Shift+G)
- Select an element and press **G** to focus it. You can also use a deck button or a right-click on the **Focus** lane. **Shift+G** clears the focus.
- Effects (each can be switched on / off):
  - dim the rest
  - spotlight
  - blur the rest (an approximation)
  - glow
  - outline
  - vignette
  - **enlarge the element**
  - move the camera to it (and back when the focus is cleared)
- Defaults are in **Project settings → Focus effects**. Each focus event can switch any effect on or off and set its own highlight colour.

### Tactical graphics
- **Objective outline** (+ Element):
  - Shape: rectangle, ellipse, corner brackets or polygon (drag its corners).
  - Inside a map it stays attached to the picture.
  - Options: draw / fade / pop / blink, pulse, glow, label.
- **Connection** (+ Element):
  - Select two elements first and they are connected. Or drag a connection's end and drop it onto an element.
  - Attached ends follow their elements. It fades out with them (you can switch this off).
  - Options: line style, curve, arrowheads, label, moving pulses, draw animation.
- **Routes:** as many as you like. Each has its own points, curve, colour, thickness, dashes, arrowheads (start and / or end), glow and pulses. The *Entry length* is the drawing speed, and each route has its own timing.
- **Markers:** circle, target, crosshair, pin, square, search zone, warning, numbered, location dot. Each has its own colour, size, border, glow, pulse, label and timing.

### Timeline and Director tools
- Drag an event chip to move it. Drag its **right end** to change its length.
- **Shift+drag** on an empty lane box-selects events.
- **Group** (or **Ctrl+G**) makes events behave as one: a click selects the whole group, and **Alt+click** picks a single event. Deck macros you record are grouped automatically.
- **Right-click a lane** to add an event there: show / hide, focus, keyframe, preset move, shake, speaker, status.
- Untick **Enabled** in an event's properties (or press **Disable** for several) to switch it off **without deleting it**.
- An element's **Timing** section (in its properties) lists its show / hide times. **+ Show / + Hide at playhead** add new ones.
- **Loop:** Shift+drag on the time ruler (or tick **Loop**) to repeat a range while playing, for example to polish a camera move. Recording never loops.
- **Scrub audio** (timeline bar): you hear short snippets of the edited audio while dragging the playhead.
- **Ctrl+C / Ctrl+V on elements** copies them, with all their settings, into any other project in this browser.

---

## 6. Inspect evidence, group, add effects, export (phases 6–7)

### Evidence windows and footage
Any picture or video panel (and any frame, text, map or marker) can be inspected:

| Action | Key | What it does |
|---|---|---|
| Open | Shift+O | shows the selected window |
| Expand | U | moves / resizes it to its **Expand** setting: bigger around its centre, centred on screen (HUD panels), or a box you set |
| Play / pause footage | I | an explicit play or pause at that moment |
| Freeze frame | Shift+I | pauses with a short flash and a FREEZE label |
| Return | Shift+U | back to its own place and size |
| Close | D | hides it |

- Select the window first (or nothing: the newest visible video panel is used).
- The same actions are in the deck (**Evidence** group), in the window's properties (**Inspect**), on the timeline (right-click its lane) and as deck-button steps.
- **Exact footage timing:** in the video panel's properties, *At the playhead: play from `00:42`* places one event. From that moment the panel shows the file from source time 42 s. A *pause* event stops it. Seeking back always shows the right frame, because the footage time is calculated from the timeline, not from when the panel appeared.
- **Plays when it appears** off: the panel waits on its first frame for a *Play* event.
- **Mute its sound** off: the video's sound plays in the control panel (never in the stage window) and goes into the WAV export (category *Video sound*).
- **While a window is expanded**, dragging or resizing it in the preview sets the **expanded box** (*Expand to* becomes "a box I set"). Its own place stays unchanged.
- One panel is enough: you never need copies of a video to expand, play and shrink it.

### Groups
1. Select several elements (Shift+click in the preview or the Scenes tab).
2. **Ctrl+G** (or *⧉ Group selected*).

- A click on any member selects the whole group: drag to move all of them.
- **Alt+click** selects one member, to edit it alone.
- The group has its own show / hide (fade) and its own effects. Members keep their entry animations, map position and timeline events.
- *Ungroup* (Ctrl+Shift+G) keeps the members.
- *Delete with members* deletes everything; deleting just the group keeps its members.

### Several elements at once
With more than one element selected, the properties panel offers: enable / disable, lock, group, duplicate, copy, **save as preset**, delete and **move to scene**.

### Library (Scenes tab, bottom)
- **Element preset:** select elements › *Save as preset*. *Insert* puts a fresh copy into the selected scene (map annotations go onto a map).
- **Scene template:** select a scene › *Save as template*. It keeps everything in it plus the deck buttons that only control it. *Insert* adds it as a new scene.
- **⇩** exports a template with its media as `.tbe-template.zip`; *Import template / preset…* loads it in another project, browser or PC.

### Scenes
- **Duration:** the scene hides itself N seconds after it appears (0 = until hidden).
- **Transition:** instant cut, fade (dip to colour), tactical scan, digital interference, brief signal loss, map zoom, camera movement, analog distortion, each with length, intensity, colour and easing.
  - It plays every time the scene appears, centred on that moment, and is drawn on the timeline (*Effects* lane).
  - To change it for one scene change only: select that scene's *Show* event on the timeline › *Transition* (type, length, intensity, **shift**).
- The order of scenes is yours: drag them in the Scenes tab, start a take with any scene, or step with N / Shift+N.

### Macros (deck buttons)
Right-click a deck button (or *Edit…*).

- Every step has a **delay** (from the press) and a **length**, so steps can run one after another or overlap. A small timing bar shows the result.
- Untick a step to switch it off; ▲ ▼ reorder, ⧉ duplicates a step.
- Step types: show / hide / toggle, camera, speaker, status, scene step, focus, shake, **footage**, **expand / return / move**, **effect**.
- **Recorded uses:** each press recorded in Director Mode remembers the button version. When you change the button later, the editor lists the older recordings and asks:
  - **Use the updated macro** — re-creates them at the same press time (Ctrl+Z undoes it);
  - **Keep the recorded actions** — leaves them exactly as recorded.
  
  Nothing changes on its own.
- Demo: **SURVEILLANCE INSPECTION** (Z) = highlight the objective, dim the map, camera move, show + expand the CCTV clip, inspection border, play from 00:01.

### Effects
- **Always-on:** element / group / scene properties › *Effects* › *+ Add always-on effect* (on / off, intensity, colour).
- **For a moment:**
  - *Effect at playhead* in the properties;
  - right-click an element lane, or the *Effects* lane for the whole picture;
  - a deck-button step;
  - **J** (glitch) / **Shift+J** (signal loss).
  
  It becomes a timeline event with start, length (drag its end), intensity, envelope, colour and easing. It can be switched off like any event.
- Kinds: VHS interference, digital glitch, signal interruption, digital interference, chromatic separation, CRT, scan lines, grain, tactical scan, light flicker, lighting variation, warning flash, soft glow, evidence highlight, desaturation, dimming, dip to colour, analog distortion, camera zoom punch, camera whip, camera shake.
- The atmosphere (grain, scan lines, vignette, flicker, grade) in Project settings still covers the whole picture.
- Effects are calculated from time, so a replay or an export shows the same picture. Hidden elements cost nothing. *Graphics quality: Low* leaves out the noise layers.

### Export (Export tab)
In short:
1. take + range,
2. **Arm** → start recording in OBS → **Play range** (it stops by itself), or **Export PNG frames** (transparent),
3. **WAV of the range** for narration / dialogue / music / video sound.

All details, OBS settings and Resolve steps: **docs/EXPORT-GUIDE.md**.

### Audio categories (Audio tab)
Narration, **character dialogue** (mark a track as dialogue in its settings), music and video sound. Each has:
- **on** (played and exported),
- **level**,
- **mute here** (silent only in this panel, for example while OBS records).

The comms waveform always follows your analysed recordings, even when a category is off or muted.

---

## 7. Build your own briefing (a new case)

Fastest route: **Project tab → New from layout…** — the same scenes, map, comms panel, speakers, camera presets, deck buttons and music, but **one empty take and no narration**, under a new name; the original stays untouched. **Duplicate** copies everything (takes and audio included); **New** starts empty. Then change everything below. The whole route, step by step: **docs/QUICK-START.md**.

- **Case details:** with nothing selected, the right panel shows *Project settings*. Fill in title, case number, subject, date, location, threat and status. Any text can use `{{case.title}}`, `{{case.number}}`, `{{case.subject}}` and so on.
- **Scenes (Scenes tab):**
  - **Persistent** scenes (HUD, frames) stay on when you press **Next scene**.
  - **Cascade** makes each element play its own entry animation when the scene appears.
  - Scenes can be disabled, renamed (double-click) and reordered (▲▼).
- **Elements (+ Element):** Text, Image / video, Frame / box, Tactical map, Marker / circle, Arrow / route, **Objective outline**, **Connection**, Communications panel.
  - Click to select; **Alt+click** picks the element behind.
  - Drag to move (also in tilted 3D views). Square handles resize, round handles move route points.
  - All settings are in the Properties panel.
  - Turn off **"Appears with its scene"** for things you want to reveal with a cue.
- **Media (Media tab):** import or drag pictures, videos and audio. Select a file › **Replace file…** swaps it everywhere at once; this is the fastest way to turn the Intruder briefing into a briefing about another entity.
- **Map:** choose your own map image. Markers and routes inside the map use map-image coordinates, so they stay attached when you move, scale or rotate the map.
- **Communications panel:** select it, then in Properties:
  - **Layout:**
    - *Expanded*: portrait, details and roster.
    - *Compact*: a bar.
    - *Horizontal*: a wide strip.
    - *Vertical*: a tall card.
    - *Minimal*: name plus level meter.
    - *Tactical / intelligence*: slot row, channel strip, "ACTIVE SPEAKER", footer.
    - Picking a layout applies a recommended size and waveform style; change both afterwards if you like.
  - **Show / hide:** portrait, name, role, details line, status badge, activity light (lit only while the audio is really active), signal bars, roster.
  - **Waveform style:**
    - *Level bar*: tactical meter with a peak tick.
    - *Scope*: the real recorded waveform.
    - *Bars*: recent loudness history.
    - *Frequency bars*.
    - *Signal line*: stylised from the real frequency bands.
  - **Waveform tuning:** colour (per speaker or one colour), accent colour, sensitivity, noise gate, smoothing, decay, peak hold, thickness, height and glow.
  - **Panel look:** background opacity, accent, entry / exit animation, position and size.
- **Speakers (Speakers tab):**
  - Each speaker has a name, role, ID, channel, callsign, portrait, theme colour and waveform colour.
  - Speakers 1–4 get keys **1–4** (**Q / W** = previous / next).
  - Each speaker has a default **Status badge**: *Automatic* shows TRANSMITTING while they speak, otherwise CONNECTED.
- **Status badges (Speakers tab, bottom):** CONNECTED, TRANSMITTING, RECEIVING, STANDBY, SIGNAL LOST and UNKNOWN.
  - Edit the label, colour, indicator (steady, blinking, pulse with the audio, signal bars, text only) and effect (*Static* breaks the portrait up).
  - Add your own badges.
  - Change a status at any moment with a deck button action **Status badge**, or the buttons in a speaker's properties. It is placed, recorded or performed live depending on the mode.
- **Your own deck buttons (macros):**
  - Click **+ Button**; right-click a cue button to edit it.
  - One button can hold several actions with their own delays: show / hide, camera (preset, element or captured view), speaker, **status badge**, scene step, **focus**, **clear focus**, **camera shake**.
- **Camera (Camera tab):**
  - Presets 1–4 are on keys **5–8**, presets 5–8 on **Shift+5–8**.
  - Shape a view (wheel = zoom, right-drag = move, Alt+drag = tilt), then **Save as new preset**.
  - **F** focuses the camera on the selected element.
- **Atmosphere:** grain, scanlines, vignette, flicker and colour grade, each with on/off and an amount.
- **Text:** *Type style* applies a whole style at once (Headline, Section title, Phone-safe callout, Lower third, Readout, Monitor OSD, Small caption) without touching colours or the text. The hint below it shows how big the text really is on the 1080p output at the playhead — about **40 px or more** reads well on a phone.
- **Long element lists:** type in the **filter** box at the top of the Scenes tab (name, type, text or group).
- **Safety nets:** *Delete* asks first when it would remove a scene, more than 5 elements, or events that recorded takes use. **Ctrl+Z** undoes everything; *Project tab › Restore points…* opens earlier versions as copies.

---

## 8. Record the final video with OBS

The engine is deterministic: a take always plays back the same way. Direct first, then record the clean replay. **The Export tab does the timing for you:**

1. **Export tab:** pick the take and the range (or *Whole timeline*).
2. **Open stage (exact 1920×1080)** opens `stage.html?obs`: exactly 1920×1080 pixels, no cursor, no controls.
3. **1. Arm** shows the exact first frame of the range on the stage, including everything revealed earlier.
4. In OBS: **Start Recording**.
5. **2. Play range** holds the first frame for the lead-in, plays the range, and **stops by itself** at its end (holding the last frame, or blanking to the background).
6. In OBS: **Stop Recording**.

The engine does not start or stop OBS; you press record there.

**Other sizes and 60 fps (1.1):** pick an **Output profile** at the top of the Export tab. 1080p60 and 1440p60 record with OBS (for 1440p: the normal stage in fullscreen on your 1440p screen, OBS set to 2560×1440 and 60 FPS). 4K needs a 4K screen for OBS — otherwise export **PNG frames**, which work at any size. All details: docs/EXPORT-GUIDE.md §0b.

**One-time OBS setup** (details in docs/EXPORT-GUIDE.md):
- **Settings › Video:** Base and Output 1920×1080, **30 FPS**.
- **Settings › Output › Recording:** Hybrid MP4 (OBS 30.2+; older: MKV + Remux). H.264, CQP / CRF 16–18.
- **Source:** **Window Capture** of `Briefing Stage - Tactical Briefing Engine`, method *Windows 10 (1903 and up)*, **Capture Cursor off**, Transform › Fit to screen.

Tips:
- **Keep the stage window visible**; Chrome may stop drawing a completely covered window.
- Untick **Preview on** while recording to save graphics power.
- **Picture only:** the stage window never plays sound. To keep the panel silent too, use **Audio tab › Audio categories › mute here** or **Mute all audio here**.
- **Chroma key:** Export tab › Stage background › **Chroma key colour** (#00FF00 by default, any colour). Grain, scanlines, vignette and tint switch off automatically, and *Chroma-safe* removes glows.
- **Transparent graphics without OBS:** Export tab › **PNG frame sequence** (RGBA, numbered frames).

*OBS's own **Browser Source** can't receive the panel's live clock; use Window Capture.*

---

## 9. Finish in DaVinci Resolve (Free)

1. **Before importing anything:** File › Project Settings › Master Settings: 1920×1080 at **30 fps**.
2. Drag the OBS MP4 onto the timeline (V1).
3. **Narration:** Export tab › **Audio of the range › Narration** (or the timeline's *Export WAV › Narration only* for the whole briefing), then put that WAV on A1 at the first frame of the range in the OBS clip (after the lead-in).
   - Because it is rendered from your *edited* clips (trims, splits, gaps, fades) and starts at the range start, it matches the picture.
   - The original raw recording would not match after editing.
   - With a Desktop Audio guide track: select both › right-click › **Auto Align Clips › Based on Waveform**, then mute the guide.
4. **Music / dialogue / video sound:** one WAV each from the Export tab onto A2, A3 … (separate files are easiest to mix). Or add music in Resolve directly.
5. **PNG frame sequence:** Media Pool › Import Media › the frame folder (one clip), Clip Attributes › 30 fps, on V2 over your footage; the transparency is used automatically.
6. **Subtitles:** use a subtitle tool on your narration. The briefing contains no subtitle text.
7. **Chroma version:** put the green-screen recording above your footage. Use the Qualifier (Color page) or the **Delta Keyer** (Fusion).
8. **Combine with animations from other tools:** join them with a short cross dissolve or glitch, or play them **inside** a briefing: import the WebM / PNG into an image / video panel (frame *No frame*, *Dark panel background* off, *Key out a colour* for chroma files). See docs/EXPORT-GUIDE.md §6.
9. "Media Offline" or no picture almost always means the codec: record H.264 in OBS, or convert with Shutter Encoder or HandBrake.

---

## 10. Saving, backups, moving to another PC

- **Autosave:** every change is saved in this browser within about a second.
- **Project tab › Export package (.zip):** a complete, portable copy: settings plus every picture, video, narration and music file. Each file is included **once**, however many clips use it. **Import project** restores it.
- **Project tab › Save settings (.json):** settings only; the media must already be in this browser.
- **Phase 1 and phase 2 projects** (in this browser or as .zip / .json packages) open automatically.
  - Phase 1: each narration track becomes one clip with the same start, volume, speaker and mute.
  - Phase 2: everything is kept. Speakers start with no look of their own (they use the panel's global style) and focus effects get their defaults.
- **Phase 3–5 projects** open as version 4: groups, effects, transitions and audio categories get their defaults; the timing is unchanged (compared against the 0.3.0 engine).
- **Missing media is named on import** (for example `Missing in this browser: "cctv-cam3.mp4"`). Replace the file in the Media tab (it keeps the id) or import the complete .zip.
- **Importing a project that already exists never overwrites it:** you get a copy named "(imported)".
- **Templates and presets** live in this browser's library; export them with ⇩ to keep them.
- Storage is per browser profile. **Export packages regularly.**

---

## 11. Keyboard shortcuts (all changeable: ⌨ button in the top bar)

| Key | Action | Key | Action |
|---|---|---|---|
| Space | Play / pause | F8 | Record on / off (Director) |
| R | Replay take from the start | End | Stop (and stop recording) |
| Home | Go to start | Esc | Clear temporary / live actions (Edit: deselect) |
| N / Shift+N | Next / previous scene | M | Show / hide map |
| K | Show / hide comms | V | Reveal / hide selected element |
| 1–4 | Speaker 1–4 | Q / W | Previous / next speaker |
| 5–8 | Camera presets 1–4 | Shift+5–8 | Camera presets 5–8 |
| F | Focus camera on selection | X | Reset camera (start view) |
| **S** | **Split clip(s) at the playhead** | **Shift+Delete** | **Ripple delete selected clip(s)** |
| ← / → | Playhead ±1 frame (Shift: ±1 s) | Alt+← / → | Nudge selected events ±1 frame |
| Ctrl+Z / Ctrl+Y | Undo / redo | Ctrl+S | Save now |
| Delete | Delete selection (clips: leave the gap) | Ctrl+D | Duplicate selection |
| Ctrl+C / Ctrl+V | Copy / paste events, clips **or elements** (elements also into other projects) | Ctrl+G / Ctrl+Shift+G | Group / ungroup selected **elements** (or events) |
| **P** | **Camera keyframe** (view in the preview, arriving now) | **H** | Camera shake |
| **G** | **Focus** on the selected element | Shift+G | Clear the focus |
| Shift + drag (empty lane) | Box-select events | Alt + click (grouped event) | Select just that event |
| Shift + drag (time ruler) | Set a loop range | Alt + click (preview) | One member of a group |
| **Shift+O** | Open (show) the selected window | **D** | Close (hide) it |
| **U** / **Shift+U** | Expand / return the selected window | **I** / **Shift+I** | Play-pause / freeze its footage |
| **J** | Glitch burst (selected element, else the picture) | **Shift+J** | Brief signal loss (whole picture) |

In the preview: **Shift** while resizing = keep proportions, **Alt** = from the centre, **Shift** while rotating = 15° steps.

Demo cue buttons: **C T A O E B L Y Shift+C Z** (a deck button's key wins over a built-in key; the demo's O is *Objective focus*, so *Open* is Shift+O). Shortcuts never fire while you type in a text field.

---

## 12. Version status: what works

**Phase 1 (unchanged and still working):**
- Two synchronised windows.
- Projects, autosave and packages.
- Scenes and cascade reveals; seven element types; layers and preview editing; media with replace-keeping-links.
- Camera presets and focus.
- Timeline with takes and undo.
- Edit / Director / Live modes; deck macros; shortcut editor; atmosphere effects; chroma backgrounds.

**Phase 2 (still working):**
- **Non-destructive clip editing:**
  - Trim handles with exact in / out / duration timecodes.
  - Split at the playhead (**S**) that is sample-exact.
  - Move with edge snapping; move between tracks.
  - Copy / paste / duplicate.
  - Delete and **ripple delete** (optionally moving the recorded actions of every take).
  - Rename, speaker, volume, fades, mute, lock and restore full length.
  - Multiple tracks with volume, mute and lock.
  - Optional crossfades, a right-click menu, an audio toolbar, waveform previews and undo / redo.
- **Clip-aware playback:**
  - The master audio clock plays the edited clips; gaps are silent.
  - Correct through play, pause, seek, scrub, replay, recording and edits made while playing.
  - Several tracks play at once.
  - A project without audio keeps its silent clock.
- **Communications:**
  - Speakers per clip; manual or "follow the playing clip" display, with a clear priority rule.
  - The waveform follows the edited audio (gaps, fades, mute option).
  - Six layouts, five waveform styles, colours, peak hold, activity light.
  - Editable status badges with indicators and the SIGNAL LOST static effect, changeable on the timeline.
- **Music layer:** OFF by default; loop, trim, fades, volume, replace file, panel mute, independent of narration.
- **WAV export** (narration / music / mix) for Resolve.
- **Migration:** phase 1 projects and packages.

**Phases 3–5 (still working):**
- **Editing:**
  - Move and resize are mutually exclusive, with explicit interaction modes and pointer capture.
  - 8 handles + edge zones + rotation, minimum size, keep-proportions, Alt from the centre.
  - Correct under camera zoom / tilt / rotation and inside maps; maps resize by scale.
- **Communications:**
  - One panel for every speaker; per-speaker looks over a global style, with reset per setting.
  - The panel's handles follow the speaker's own size.
  - Six speaker-change transitions plus a status flash.
  - Status events with custom text and colour, or back to the speaker's default.
- **Timeline / Director:**
  - Length handles, box selection, groups (Ctrl+G), loop range.
  - Switch events off without deleting them.
  - Right-click lanes to add events; an element timing panel.
  - Audible scrubbing; copy elements between projects.
  - Every action (show / hide, scene step, speaker, status, camera move, keyframe, focus, shake) can be triggered manually from the deck (buttons, macros and their keys), recorded in DIRECTOR mode, or placed and edited on the timeline.
- **Camera:**
  - Keyframes: add, move, edit values, easing, transition length, duplicate, delete, preview; also P in Director Mode.
  - Unlimited presets, including presets that aim at an element and follow it.
  - Deterministic shake.
- **Focus:** dim, spotlight, blur, glow, outline, vignette, enlarge, camera move. Project defaults plus per-event overrides; it slides from one target to the next.
- **Tactical graphics:**
  - Objective outlines: rectangle, ellipse, brackets, polygon.
  - Connections attached to objects, which follow them and fade with them.
  - Double-headed routes and a location-dot marker.
- **Migration:** projects and packages from phases 1 and 2 open with everything intact. This was tested with a real Phase 2 autosave and a real Phase 2 package.

**Phases 6–7 (version 0.4.0, still working):**
- **Evidence inspection:** footage clock with play / pause / freeze / jump to a source time; expand / return / move of any element; Open / Expand / Play / Freeze / Return / Close actions everywhere; footage sound (panel only); chroma key and see-through panels for imported animations.
- **Composition:** element groups, batch tools, move to scene, element presets, scene templates (exportable with media), scene duration, 8 scene transitions with per-change overrides.
- **Macros:** step lengths, steps on / off, reorder / duplicate steps, timing bar, explicit choice for recordings made before a button change.
- **Effects:** 21 kinds, always-on or timed, on an element / group / scene / the whole picture; deterministic; quality option.
- **Export:** Export tab with take + range, OBS arm / play range / auto-stop, transparent PNG sequence, chroma key colour + chroma-safe, audio categories, WAV per range and category.
- **Portability:** missing media named on import, copy instead of overwrite, migration from version 3.
- 57 new automated checks plus all 18 earlier test suites pass.

**Version 1.1.0 (this build):**
- Output profiles 1080p30 / 1080p60 / 1440p60 / 2160p30 / 2160p60, separate from the 1920×1080 design canvas; vector graphics and the waveform drawn at the output resolution; exact stage windows `?obs=1440` / `?obs=2160`; PNG frames at any size independent of the screen; media detail check; 60 fps timeline grid; 30 Hz texture clock; measured costs; new test suite (37 checks) and a compatibility test with the real 1.0.0 app.

**Version 1.0.0 (phase 8):**
- **Data safety:** honest save state; the last change survives closing the tab (emergency copy + recovery dialog); restore points opened as copies; a second tab takes over safely (the first stops saving); imports never overwrite projects or media; damaged files explained; streamed packages; undo memory budget; delete confirmations that name the affected takes.
- **Export reliability:** routes / outlines / connections and the focus blur in PNG frames (and the focus blur live, which 0.4 never showed); new subfolder per export; ZIP parts; cancel / disk-full / permission handling; one summary for late video frames; OBS runs never record and pause the loop; exact WAV length and footage-sound edges; pixel parity stage ⇄ PNG verified.
- **Polish:** comms size morph; flash-safe effects; type styles + readability hint; status strip; element filter; timeline Fit; New from layout; missing-media banner; first-start guide; Cancel in dialogs fixed; plain messages without repeats.
- **Performance:** drag on long timelines ~5× cheaper; preview quality separate from output quality; measured limits in docs/TEST-REPORT.md.
- **Tests:** 35 suites with a runner (`tests/`), acceptance workflow through the interface, upgrade from a real 0.4.0 autosave. Results and the manual checklist: docs/TEST-REPORT.md.

## 13. Known limitations (honest)

- **Speakers are assigned by you.** There is no automatic speaker detection, on purpose. Assign clips (right-click › Speaker) or switch speakers with the deck.
- **Scrubbing sound** plays short snippets (about 0.1 s) of the edited audio while you drag the playhead, not a continuous varispeed sound. Switch it off with **Scrub audio** in the timeline bar.
- **Focus "blur the rest"** is an approximation (it blurs everything outside the focus area as one layer, not true depth of field). The focus dims and blurs the **interface too** (title, comms panel) — keep the dim moderate when someone is speaking.
- **Flash-safe effects** (on by default) make flicker, signal loss and glitch bursts calmer than in 0.4 — at most 3 flashes per second. Switch it off in Project settings only if you know your audience.
- **Connections attach to an element's on-screen box** (centre or nearest edge), not to a specific point inside a picture. Use a small marker as the end point when you need an exact spot.
- **"Enlarge the element"** works on panels, pictures, maps, markers and outlines. Routes and connections don't grow.
- **Splits are seamless**, sample-for-sample. A **crossfade** between two *different* recordings needs a little unused audio before / after the cut; without it the crossfade is shorter.
- **Music loops** repeat the trimmed part exactly. Choose in / out points where the music loops cleanly; there is no automatic loop crossfade yet.
- **WAV export** uses your sound card's sample rate (usually 48 kHz, sometimes 44.1 kHz). Resolve handles both.
- **2.5D, not full 3D.** Elements are flat cards in real perspective with true parallax.
- **PNG frame export** takes about 0.3–1 s per frame and every frame is a full 1920×1080 PNG (often 1–4 MB): for more than a minute, record with OBS. ZIP downloads come in parts of up to 900 frames.
- **Video:** within about one frame during real-time playback, frame-exact when paused and in the PNG export. Use H.264 MP4 or WebM (alpha only in WebM). Footage sound plays in the panel and the WAV export, never in the stage window.
- **Effects are 2D approximations:** CRT has no real lens bulge; chromatic separation offsets coloured copies at the edges. Overlays (noise, lines, scan bar) appear inside boxes, panels and maps; markers, routes and outlines get the colour / jitter part only.
- **Footage and expand events act on the current appearance:** a panel that is shown again starts from its own settings.
- **Numbered image sequences** cannot be imported as one clip; convert them to WebM (command in docs/EXPORT-GUIDE.md).
- **Timeline grid 30 or 60 fps** (Project settings; the output frame rate is separate). At 60 fps, random texture (grain, glitch jitter, decode letters) still changes 30 times per second, as designed — everything that moves is calculated for each frame. **Storage is per browser profile.**
- **Higher output sizes (1.1):** pictures and footage keep their own resolution (Check media detail); 4K PNG frames take about 0.7 s and 9–13 MB each on the test PC (a minute of 4K60 ≈ 40 GB) — export 4K in shorter ranges. 4K via OBS needs a 4K screen. **Undo history** lasts for the current session; restore points survive restarts.
- **Performance limits** (measured, see docs/TEST-REPORT.md): an 8-minute briefing with about 200 elements and 600 events plays smoothly; the timeline redraw and saving get slower with size (about 0.1 s / 0.25 s at 8 minutes). Very long briefings are easier to handle as one project per chapter.
- Very long recordings (30+ minutes) take a while to analyse; split them per scene if needed.

## 14. Troubleshooting

Full table of messages and fixes: **docs/TROUBLESHOOTING.md**. The quickest checks:

- **Click the status bar** for the log (repeated messages are counted; ▸ shows technical detail; *Copy diagnostics* copies a short report).
- **Keys do nothing:** a text field has the focus — press Esc.
- **No sound:** click once in the panel; check the mutes (Audio tab, track **M**, clip); music plays only with **Music on**.
- **"MEDIA MISSING":** Media tab › **Replace file…**, or import the full .zip package.
- **"The engine is already open":** another tab has the panel. *Continue in this tab* lets the other one save and stop.
- **Stutter:** Preview bar › **Preview: low** (exports keep full quality), untick *Preview on* while recording.

## 15. What's in the folder

```
index.html            Director Control Panel  <- open this
stage.html            Clean briefing stage (record this window)
README.md             short overview
docs/MANUAL.md        this guide
docs/ARCHITECTURE.md  how the engine works and how to extend it
docs/EXPORT-GUIDE.md          OBS + DaVinci Resolve Free, PNG frames, WAV, chroma key, lead-in sync, animations from other tools
docs/QUICK-START.md           ten minutes from unzipping to your own briefing
docs/TROUBLESHOOTING.md       every message and what to do
docs/TEST-REPORT.md           1.0 audit (P0/P1/P2), automated test results, performance, manual checklist, limits
docs/DEMO-0.4-TOUR.md         tour of the original 0.4 demo (still loadable)
CHANGELOG.md          what changed in each version
tools/build-export-css.js     regenerates js/render/export-css.js after a stylesheet change (needs Node.js; only for developers)
css/                  fonts.css (embedded fonts), stage.css (briefing look), editor.css (panel)
js/core/              util, camera, schema (data model + migration), clips (audio clip maths), evaluator (time -> picture),
                      storage, zip, link, audio (analysis, playback, WAV export)
js/render/            renderer, elements (one block per element type), effects (atmosphere), fx-layers (element / picture effects),
                      export-css (generated styles for the PNG export)
js/editor/            store (undo), transport (clock), io (files), audio-edit (clip operations), actions (buttons / keys / recording),
                      dialogs, inspector, panels, deck, timeline, preview, main, library (presets / templates), exporter (Export tab)
js/stage/             stage window
js/demo/              the 1.0 demo (intruder-case.js), the original 0.4 demo (intruder-demo.js), placeholder picture, CCTV clip and dialogue signal
licenses/             font licences
projects/             a good place for your exported .tbe.zip packages
tests/                automated tests - only for checking the engine, see tests/README.md
```

## 16. Credits & licences

- **Fonts** (embedded): Barlow, Barlow Condensed, IBM Plex Mono, VT323 and Bebas Neue (SIL Open Font License 1.1), and Special Elite (Apache 2.0). See `licenses/FONT-LICENSES.txt`.
- **Demo content:**
  - The map is a fictional town drawn by code.
  - Portraits are generated initials.
  - The surveillance still is a code-drawn picture; the CCTV clip is made from it with ffmpeg (a push-in and a moving dark box). Its sound is a mains hum and soft noise, no voice.
  - The dialogue is synthetic **non-speech** noise.
  - All names, places, numbers and labels are **placeholders for a hypothetical crossover, not canon**.
- Only use pictures, footage and music you're allowed to use (your own, or material you may use under YouTube's rules).
