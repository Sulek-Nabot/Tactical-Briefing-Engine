# Test report — Tactical Briefing Engine 1.0.0 (part 1) and 1.1.0 (part 2)

> **1.1.0** (optional output resolution and frame rate) is reported in **part 2** at the end. Part 1 is the 1.0.0 release; all of its suites were run again for 1.1 and still pass.

Phase 8 ("final production release"). This report lists what the audit found, what was fixed, what the automated tests verified (with the real results of the final run), the performance measurements, what you should check yourself, and the limits that remain. Nothing here is claimed without a test or a measurement behind it; where something could not be verified in the build environment, it says so.

**Build environment:** Linux, headless Chromium (Playwright) with **software rendering** (no GPU), 2 CPU cores. All pages were opened from the folder (`file://`) in fresh browser profiles. Timings measured here are therefore *slower* than on a normal Windows PC with a graphics card, never faster. DaVinci Resolve, OBS and Windows were **not** available: the files for them were produced and checked (frame counts, sizes, durations, pixels), and the steps are documented, but the import into Resolve and the OBS capture must be verified by you (checklist in section 5).

---

## 1. Audit: what was found and what happened to it

Severity: **P0** = data loss or wrong output without warning · **P1** = important (reliability, misleading behaviour) · **P2** = polish.

| # | Sev. | Finding | Status | Verified by |
|---|---|---|---|---|
| 1 | P0 | A second panel tab silently overwrote the autosave of the first. | Fixed: the second tab asks; *Continue here* makes the first save its last change and stop saving (read-only, red bar). | p8a A4, A5 |
| 2 | P0 | **PNG frames dropped every route, outline and connection line** (their SVG masks were 40 000 px wide; the frame rasteriser dropped the masked content). Present since 0.4.0. | Fixed: masks are sized to their paths. | p8e E6 (pixel comparison inside the line areas) |
| 3 | P0 | ZIP frame export built everything in memory and refused more than 900 frames; large packages were copied into one buffer. | Fixed: streamed CRC, Blob parts, ZIP downloads split into parts. | p8e E3, p8a (package round trips), e2e D1 |
| 4 | P1 | The focus effect's "blur the rest" **never appeared** — live or exported (the blur layer was hidden by the stylesheet), and `backdrop-filter` cannot be drawn into PNG frames anyway. | Fixed live (layer shown) and rebuilt for PNG frames from plain layers. | p8e E5, stage ⇄ PNG comparison (mean difference 0.43 / 255) |
| 5 | P1 | Closing the tab within the autosave delay lost the last change. | Fixed: save on close + emergency copy + recovery dialog. | p8a A1, A2 |
| 6 | P1 | No way back to an earlier version. | Restore points (open as a copy). | p8a A3 |
| 7 | P1 | Importing a package could replace a stored media file that had the same id but different content. | Fixed: new id + all references re-pointed. | p8a A7 |
| 8 | P1 | Folder export wrote into an existing folder (could overwrite older frames). | Fixed: always a new subfolder. | p8e E4a |
| 9 | P1 | A low preview quality would also be used by exports. | Fixed: preview quality is separate from output quality. | checkpoint B check (preview "low" while the frame renderer stays "high") |
| 10 | P1 | A range run (OBS) kept recording into the take if REC was on, the timeline loop could restart it, and pausing it by hand was reported as DONE and jumped to the end. | Fixed (guard / unguard, STOPPED message). | p8e E1a–c |
| 11 | P1 | Deleting elements silently removed their events from **other** takes, including Director recordings. | Confirmation that names the takes and counts the events; undo. | p8c C4, C5 |
| 12 | P1 | *Cancel* in every confirmation dialog did nothing (only ✕ / Esc closed it). | Fixed. | p8c C4 |
| 13 | P1 | Random flicker / signal loss / glitch could flash up to ~13 times per second (photosensitivity risk for a published video). | *Flash-safe effects* (default on): measured ≤ 3 flashes per second. | flash |
| 14 | P1 | The comms panel jumped in size when two speakers had different looks. | Smooth frame morph (anchored), option to switch off. | morph |
| 15 | P1 | Footage sound in the WAV started / stopped on the nearest frame, not at the event; WAV length could be one sample longer than the range. | Exact edges (bisection) and exact length. | p8e E2, E8, E9 |
| 16 | P1 | Dragging events / clips on long timelines rebuilt the whole timeline and panels on every mouse move. | Live drags update only what moves (~78 → ~14 ms script time per step, 8-minute project). | perf |
| 17 | P1 | Undo history had no memory limit. | 40 M-character budget / 200 steps. | code review; perf (no heap growth) |
| 18 | P1 | A damaged saved project blocked the start. | Skipped with a message; the next project opens. | p8a A10 |
| 19 | P1 | Download links were revoked after 4 s (a *Save as* dialog could break the download). | 40 s (120 s for files over 200 MB). | code review |
| 20 | P1 | Missing / undecodable audio produced several technical console errors for one problem. | One plain message (warning for "missing"), repeats counted. | phase1/import (no console errors) |
| 21 | P2 | No overview of what is active at the playhead; save state hidden below 1440 px width. | Status strip (take, scene, speaker, camera, save). | p8c C1 |
| 22 | P2 | Long element lists hard to search; timeline could not be fitted. | Filter; *Fit*. | p8c C3, C9 |
| 23 | P2 | No typographic guidance for phone viewers. | Type styles + readability hint. | p8c C6 |
| 24 | P2 | Starting a new case from an existing look required deleting takes and audio by hand. | *New from layout…* | p8c C8, accept 2 |
| 25 | P2 | Missing media only visible on the elements. | Banner in the Media tab. | p8c C7 |
| 26 | P2 | First start gave no guidance. | First-start guide in the Scenes tab. | p8c C2, accept 1 |
| — | — | Audit item "ZIP over 4 GB" turned out to be guarded already in 0.4.0. | No change needed. | code review |

---

## 2. Automated test results (final run)

Final run on **2026-11-03**, after the last code change, with `node tests/run-all.js` (all suites one after another, each in a fresh browser profile):

**367 checks passed, 0 failed, 34 suites, 8 minutes.** The performance benchmark (`perf.js`) ran separately with `--perf` the same morning; its numbers are in section 3. The four phase-1 scripts are observation scripts (they print what they see); all four ran with **no page errors**.

| Suite | Result | Checks passed | Checks failed | Time |
|---|---|---|---|---|
| phase1/smoke.js | RAN | 0 | 0 | 9 s |
| phase1/director.js | RAN | 0 | 0 | 16 s |
| phase1/stage-audio.js | RAN | 0 | 0 | 11 s |
| phase1/import.js | RAN | 0 | 0 | 5 s |
| phase2/audio-core.js | PASSED | 28 | 0 | 3 s |
| phase2/audio-ui.js | PASSED | 22 | 0 | 26 s |
| phase2/audio-extra.js | PASSED | 7 | 0 | 5 s |
| phase2/audio-io.js | PASSED | 12 | 0 | 14 s |
| phase2/panels-smoke.js | PASSED | 10 | 0 | 6 s |
| phase3-5/resize.js | PASSED | 17 | 0 | 8 s |
| phase3-5/commsresize.js | PASSED | 8 | 0 | 8 s |
| phase3-5/part2.js | PASSED | 10 | 0 | 15 s |
| phase3-5/smoke.js | PASSED | 10 | 0 | 4 s |
| phase3-5/looks.js | PASSED | 6 | 0 | 12 s |
| phase3-5/phase4.js | PASSED | 17 | 0 | 15 s |
| phase3-5/phase5.js | PASSED | 12 | 0 | 8 s |
| phase3-5/loop.js | PASSED | 5 | 0 | 3 s |
| phase3-5/integ.js | PASSED | 10 | 0 | 17 s |
| phase3-5/determ.js | PASSED | 2 | 0 | 16 s |
| phase3-5/camcmp.js | PASSED | 1 | 0 | 8 s |
| phase6-7/p6a.js | PASSED | 23 | 0 | 8 s |
| phase6-7/p6b.js | PASSED | 11 | 0 | 2 s |
| phase6-7/p7.js | PASSED | 14 | 0 | 22 s |
| phase6-7/p9.js | PASSED | 8 | 0 | 20 s |
| phase6-7/smoke6.js | PASSED | 1 | 0 | 4 s |
| phase8/p8a.js | PASSED | 11 | 0 | 19 s |
| phase8/p8c.js | PASSED | 11 | 0 | 6 s |
| phase8/p8e.js | PASSED | 24 | 0 | 38 s |
| phase8/flash.js | PASSED | 9 | 0 | 3 s |
| phase8/morph.js | PASSED | 8 | 0 | 3 s |
| phase8/p8u.js | PASSED | 14 | 0 | 12 s |
| phase8/units.js | PASSED | 20 | 0 | 4 s |
| phase8/e2e.js | PASSED | 17 | 0 | 69 s |
| phase8/accept.js | PASSED | 19 | 0 | 42 s |

**How the result was reached (honestly):** the first complete run of the regression suites inside the new `tests/` folder found 3 failures, and the run on 2026-11-03 found 6 more. None was a regression in the engine's behaviour — all were tests whose expectations had been overtaken by an intended 1.0 change:
- `phase5` deleted an element that other takes still use and expected the deletion to happen immediately → 1.0 asks first (finding 11); the test now confirms.
- `p8a` A1/A2 closed the whole browser in the same instant as the tab; the test now closes the tab and lets the browser run on for 1.5 s, as on a real PC (the data-safety path itself was unchanged and passes).
- `audio-ui`, `part2`, `looks` (6 checks) loaded "the demo" and got the new 1.0 demo. Fixed in the engine: without an explicit choice, `Demo.create()` follows the page's `?demo=` parameter, so the regression suites keep using the 0.4 demo they were written for.
- One test-only adjustment each in `audio-io` (version string 1.0.0) and the phase-1 scripts (paths).

Every suite then passed in the final run above. Changing a test expectation was only done where the 1.0 behaviour is the intended one, and each case is listed here.

**Coverage map** (what → where it is tested):

| Area | Tests |
|---|---|
| Normalisation / migration (formats 1, 2, 3, 4) | units U1, U2 (real format-1 and format-3 packages), audio-io (real phase-1 app autosave), integ (real phase-2 app autosave + package), p9 (0.3 → 0.4), p8u (real 0.4.0 autosave + package → 1.0) |
| Evaluation, visibility | units U6, determ, phase4, p6a |
| Timeline maths | units U3, director (frame snapping), accept 13 |
| Audio clip trim / split | units U4, audio-core (sample-exact), audio-ui |
| Audio → speaker mapping | units U5, part2, e2e A4 / B1–B3 |
| Director recording | director, audio-ui 10, e2e A2, accept 12 |
| Camera interpolation | units U7, phase4, camcmp, e2e C3 |
| Macro expansion | units U8, p6b |
| Grouping | units U9, p6a |
| Map coordinates | units U10, phase5 |
| Footage source time | units U11, p6a, p8e E2 |
| Export ranges | units U12, p8e, e2e A5 / E1 |
| Media references | units U13, p8a A7, e2e D2 |
| Save / load | units U14, p8a, e2e A6 / D1 |
| Undo / redo | units U15, director, audio-ui |
| Export stylesheet copy up to date | units U16 |

---

## 3. Performance (measured)

`tests/phase8/perf.js` builds three briefings and measures them in the same headless browser. **Software rendering without a GPU**: every drawn frame costs about 46 ms of pure rasterising here even when nothing changes, so the "wall" numbers (drag, scrub, playback frame interval) are much slower than on your PC; the script-time numbers (state, render, commit) are representative.

| Measure | Small (0.4 demo, 31 s) | Medium (2 min) | Large (8 min) |
|---|---|---|---|
| Elements / events / audio clips | 19 / 42 / 3 | 51 / 117 / 23 | 195 / 617 / 89 |
| Project size (JSON) | 29 KB | 60 KB | 246 KB |
| Evaluate one moment (state) | 0.026 ms | 0.036 ms | 0.136 ms |
| Draw one frame (script) | 1.3 ms | 1.2 ms | 1.6 ms |
| Frame while playing (script, incl. waveform) | 0.36 ms | 0.49 ms | 0.59 ms |
| Playback frame interval, median / 95th percentile (headless) | 28 / 66 ms | 30 / 44 ms | 17 / 22 ms |
| Memory growth over 20 s of playback | 0 MB | 0 MB | 0 MB |
| Timeline redraw | 8 ms | 12 ms | 43 ms (94 ms before 1.0) |
| Save to browser storage | 35 ms | 68 ms | 116 ms (251 ms before) |
| One drag step on the timeline (wall, headless) | 32 ms | 64 ms | 175 ms (273 ms before; script part ≈ 78 → 14 ms) |
| Seek to a random moment (wall, headless) | 106 ms | 218 ms | 548 ms |
| Page errors | 0 | 0 | 0 |

"Before" = the same measurement on the 0.4.0 code during the audit (checkpoint B), same environment.

**What this means for you:**
- Up to about **10 minutes** of briefing (≈ 200 elements, 600 events, 90 clips) the engine itself is not the bottleneck: one moment is evaluated in well under a millisecond and no memory is leaking. On a normal Windows PC with a graphics card, playback runs at the screen's frame rate.
- What grows with size is **editing comfort**: the timeline redraw, saving and seeking are still fast but noticeable at 8 minutes. For longer videos, one project per chapter is easier to handle.
- **Low preview quality** makes the editor lighter on a slow PC without touching the stage window or any export.
- **PNG export:** about 0.3 s per frame here for the 56 s demo (1 680 frames in about 9 minutes, no frame with a late video). Each frame is 1–4 MB.

---

## 4. Scenarios and the acceptance workflow

**End-to-end scenarios** (`tests/phase8/e2e.js`, all passed in the final run):

| | Scenario | Checked |
|---|---|---|
| A | 30 s briefing from an empty project | map image, marker, route, placeholder narration split into 3 clips with 2 speakers, 4 Director presses recorded within one frame, deterministic replay, panel follows the clips, 15 PNG frames + 0.5 s WAV of the same range, unchanged after closing and reopening the browser |
| B | 90 s with 3 speakers | 15 clips each switch the one shared comms panel to their speaker, the waveform reacts only to the speaking speaker, pauses stay quiet, narration / dialogue / mix WAVs exactly 30 s for a 30 s range |
| C | 4-minute complex briefing (87 elements, 259 events, 41 clips) | same result in any evaluation order, seek cost, camera never jumps between two frames |
| D | Recovery | its package (22 MB) opens in a clean browser profile with identical content and every media file |
| E | Resolve workflow | 60 transparent PNG frames + 2 WAVs of exactly 2 s from the same range, README in the ZIP; Resolve import steps written next to them |

**Acceptance workflow "Could Patrick Jane Catch The Intruder?"** (`tests/phase8/accept.js`) — done **through the interface** (tabs, buttons, fields, file dialogs, keys, a timeline drag), no code editing, all 17 steps passed:

1. open (first-start guide visible) · 2. *New from layout* (empty take, no narration) · 3. case title and subject typed in · 4. Jane's portrait replaced · 5. CCTV footage replaced · 6. narration imported (placeholder, not speech) · 7. split twice with **S**, first piece trimmed · 8. speakers assigned in the clip properties · 9. shared comms panel customised · 10. route edited · 11. camera preset from the preview · 12. Director performance from the keyboard · 13. an event dragged 1 s later on the timeline (lands on a frame) · 14. glitch effect from the deck · 15. export range typed in · 16. WAV + 30 PNG frames exported · 17. backup package downloaded — and the demo used as the template stayed unchanged.

Not automatable here and therefore **your** steps: capturing with OBS, importing into DaVinci Resolve, running AutoSub on your narration.

---

## 5. Manual checklist (please verify on your PC)

The automated tests cannot see your Windows PC, your GPU, OBS or Resolve. Ten minutes:

- [ ] **Start:** unzip, open `index.html` in Chrome or Edge. Your last 0.4 project opens unchanged (the upgrade was tested with a project autosaved by the real 0.4.0 app, but your own data is the real test). Then make a package backup of it.
- [ ] **Playback smoothness** of your largest project at 1080p, preview on and off.
- [ ] **OBS:** Window Capture of *Briefing Stage* (cursor off), *Arm* → record → *Play range*; the run stops by itself. In Resolve, trim the lead-in as described in EXPORT-GUIDE §4 and check that picture and WAV line up.
- [ ] **Folder export** through the real Chrome/Edge folder dialog; a second export lands in `…_2`.
- [ ] **Long ZIP export**: allow "multiple downloads" when Chrome asks; extract all parts into one folder.
- [ ] **Resolve Free:** the PNG folder imports as one clip at 30 fps with transparency; the WAV lines up.
- [ ] **Your own recordings** (WAV / MP3 / M4A) import, the waveform follows your voice, speakers can be assigned.
- [ ] **Your own footage** (H.264 MP4 / WebM) plays, freezes and expands; PNG frames show the right frames.
- [ ] **Close the browser right after an edit**, reopen: the change is there (or the recovery dialog offers it).
- [ ] **Two tabs:** open the panel twice; the second asks; *Continue in this tab* works.
- [ ] **Phone check:** export one frame (*One frame (playhead)*), look at it on your phone.
- [ ] **Flash-safe look** is acceptable for your style (Project settings).
- [ ] **1.1 profiles:** OBS at 1440p60 with the stage in fullscreen on your 1440p screen (top bar `STAGE: 2560×1440`, OBS shows no skipped frames); a short 4K PNG range imports into a 3840×2160 / 60 fps Resolve timeline; *Check media detail* on your own project.

---

## 6. Known limits (honest)

- **No automatic speaker detection** — on purpose; you assign clips.
- **OBS Browser Source** cannot follow the panel (separate browser); use Window Capture.
- **The engine never controls OBS**; you start and stop recording.
- **PNG export speed and size:** ~0.3–1 s and 1–4 MB per frame. For long ranges, OBS.
- **Focus dim and blur also cover the interface** (title, comms panel) — keep the dim moderate when someone speaks.
- **Focus blur in PNG frames** is rebuilt from the same settings and matched the stage within 0.4 / 255 on average in the test; very soft edges at the screen border can differ by a pixel or two.
- **Headless measurements:** the performance numbers above come from software rendering; real playback smoothness must be judged on your PC.
- **Timing tests with real key presses** allow one frame of tolerance; on a heavily loaded PC a press can land one frame later.
- **Browser storage is per profile** and can be cleared by the browser when the disk is full (the engine warns when it is not marked persistent): keep .zip packages.
- **Timeline grid 30 or 60 fps** (1.1; was fixed at 30), 2.5D (flat cards in perspective), effects are 2D approximations.
- Everything in the demos is placeholder data for a hypothetical crossover; the "voices" are a non-speech signal. No voices, speech or subtitles are generated anywhere.

---

# Part 2 — 1.1.0: output resolution and frame rate

Same build environment as part 1 (headless Chromium, **software rendering, no GPU**, 2 CPU cores, `file://`, fresh profiles). OBS, Resolve and Windows were not available.

## 2.1 Feasibility audit (before any change)

| Question | Finding | Consequence |
|---|---|---|
| Is the picture vector or pixels? | HTML / CSS / SVG on a fixed 1920×1080 stage, scaled with one CSS transform. Pixel canvases: comms waveform (1:1), grain tile, noise tile, placeholder portraits. | Scale the whole stage for a bigger output; give the waveform canvas the output's pixels; leave textures as textures. |
| Can the PNG path draw bigger without enlarging? | Probe: SVG `viewBox` 1920×1080 drawn at 3840×2160 — scaled down it equals the 1080p frame (mean diff 0.69 / 255), with 4.5× the fine detail of an upscale. Draw time ~0.1 s at every size. | Implemented as the PNG route for all profiles; independent of the screen. |
| Does anything quantise time to 30 fps? | The evaluator works in seconds. Only the renderer's random-texture frame number used `settings.fps`, and blink rhythms assume 30 (`frame % 30`). | Fixed 30 Hz texture clock (`TBE.TEX_FPS`); `settings.fps` became the timeline grid only (30 / 60). |
| Can OBS record 4K on a 2560×1440 screen? | Window Capture records the window's real pixels; a window cannot be bigger than the screen. OBS Browser Source cannot follow the panel (separate browser). | 4K = PNG frames; 1440p = stage fullscreen on the 1440p screen; warnings in the Export tab and the stage status. |

## 2.2 Results

**Final code: 404 checks passed, 0 failed (35 suites)** — every phase 1–8 suite (367 checks, full run with the final stage code) plus `tests/v11/res.js` (37 checks, run again after the last change together with the stage and export suites). One phase 8 check had hard-coded the version string "1.0.0"; it now accepts any 1.x version (the upgrade it tests passed unchanged). During the work the live-stage check first measured the time *when the drawing call happened*, which includes a few ms of evaluation on this slow machine; it now reads the exact moment the stage draws.

| Check (tests/v11/res.js) | Result |
|---|---|
| 1.0 project opens as 1080p / 30 fps grid with unchanged range and event times; 60 fps grid and 4K/60 kept; junk repaired | PASS |
| 60 fps grid: `00:16:24` = 16.4 s, `985f`, snapping to 1/60 s; switching the grid moves no event; an event at 61/60 s keeps its time on the 30 grid | PASS |
| Export tab: five profiles, stage button follows the profile, "does not fit" warning on a smaller screen, media detail check | PASS |
| PNG export through the real exporter at **all five profiles**: right size, count, RGBA, README, file names | PASS (5 / 5) |
| No late video frame in 2 s of the CCTV inspection scene at every profile | PASS (5 / 5) |
| 4K frame = same picture as 1080p (mean diff 0.69 / 255) with 4.5× the fine detail of an enlarged 1080p frame | PASS |
| 60 fps: even frames identical to 30 fps frames (diff 0.0); odd frames new pictures (diff 3.8–5.9 to both neighbours); camera strictly between neighbours | PASS |
| `stage.html?obs=1440` / `?obs=2160`: exact size, scale 1.333 / 2, waveform canvas 1.333× / 2× pixels; stage window vs PNG frame mean diff 0.71 / 0.73 | PASS |
| Live stage: the drawn time follows the clock within 0.3–1.6 ms over 2.5 s (largest step between two drawings ≤ 0.5 ms), every drawing a new moment, none on the 30 fps grid | PASS |
| WAV of 00:01:01–00:02:30 at 60 fps = 65 415 samples = exactly 89 frames / 60 | PASS |
| A 1.1 project (60 fps grid, 4K/60 profile, event at 61/60 s) opens in the **real 1.0.0 app**: same project, every event at the same time | PASS |

## 2.3 Measurements — 2 s of the busiest demo scene per profile (transparent PNG)

| Profile | Frames | ms / frame (draw + PNG) | of which draw | MB / frame | Rendering time per second of video | Browser memory during export* |
|---|---|---|---|---|---|---|
| 1080p30 | 60 | 260 | 96 | 2.77 | 7.8 s | +160 MB |
| 1080p60 | 120 | 267 | 95 | 2.77 | 16.0 s | +45 MB |
| 1440p60 | 120 | 376 | 99 | 4.55 | 22.6 s | +270 MB |
| 2160p30 | 60 | 667 | 106 | 8.88 | 20.0 s | +425 MB |
| 2160p60 | 120 | 682 | 109 | 8.87 | 40.9 s | +390 MB |

Times varied by about ±5 % between runs (second run: 273 / 279 / 385 / 679 / 674 ms).

\* peak resident memory of all Chromium processes minus the value before the measurements (1755 MB for the panel and helper pages). JavaScript heap stayed between 36 and 73 MB at every size (depending on the run); it did not grow from frame to frame in these runs (frames are written one by one; a ZIP download keeps at most one part of ~600 MB in memory). A real **3-second 4K / 60 fps export** with the dark background through the ZIP target (the sample video) took 196 s for 180 frames, 2.33 GB in 4 parts, which joined into one folder and encoded to a 3840×2160 / 60 fps MP4 without a missing frame. With the dark stage background the frames are larger (probe: 3.8 / 6.3 / 12.8 MB at 1080p / 1440p / 4K).

**What this means:** drawing costs the same at every size; the PNG encoding grows with the pixels. 4K is about 2.6× slower per frame than 1080p and 3.2× bigger. A 10-second 4K/60 shot ≈ 7 minutes and 5–8 GB on this machine; a whole minute ≈ 40 minutes and ~40 GB. That is practical for shots and scenes, not for a whole 8-minute briefing in one go.

## 2.4 What could not be measured here (please check)

- **Live 60 fps and 1440p60 through OBS.** This machine has no GPU: the live stage drew only **8.5–10.9 pictures per second** here (software compositing of a full 1080p page while the panel also renders). That is a limit of this machine, so the 60 Hz live rate is **not** claimed as measured. The test verified that the stage draws the exact moment of every refresh; on your PC with a graphics card it draws once per screen refresh. Whether your PC and OBS keep up at 2560×1440 / 60 fps must be checked in OBS (status bar: *skipped frames*). The checklist (part 1, section 5) has an item for it.
- **Resolve import** of 1440p / 4K PNG sequences at 60 fps (files were checked for size, count and RGBA).

## 2.5 Known limits of 1.1 (honest)

- **4K through OBS needs a 4K screen.** On a 2560×1440 screen, 4K comes from PNG frames.
- **Pictures and footage are not sharper than their files.** The demo's CCTV clip is 480×270 and is shown up to 5.1× enlarged at 4K (2.6× at 1080p); *Check media detail* names such files.
- **Random texture stays at 30 Hz** at 60 fps (by design — same look, same flash safety). Everything that moves is calculated for every frame.
- **Footage plays at its own frame rate** (a 30 fps clip changes every second 60 fps frame).
- **PNG frames only** for 4K: no video-file export in the browser (a WebCodecs encoder would need a codec your Chrome supports *and* a muxer; it is not built, so it is not offered).
- The size / time estimates in the Export tab come from this machine and round up a little; your PC is probably faster.

