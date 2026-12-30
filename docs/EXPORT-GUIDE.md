# Export guide — OBS Studio + DaVinci Resolve (Free)

Version **1.1.0**. Everything here works with free software only: Chrome or Edge, OBS Studio and DaVinci Resolve Free. Nothing in this guide needs Resolve Studio or a paid plugin.

**New in 1.1: output profiles** — 1920×1080 at 30 or 60 fps, 2560×1440 at 60 fps, 3840×2160 (4K) at 30 or 60 fps. Your scenes stay exactly where they are; only the number of pixels and frames changes. Which route works for which profile on your screen: **section 0b**.

**What 1.0 changed for exports (all verified by automated tests, see docs/TEST-REPORT.md):**
- PNG frames now contain the focus effect's **background blur** and every **route, outline and connection line** (both were missing from 0.4 frames).
- Frame exports go into a **new subfolder** every time (`…_2`, `…_3`), and long ZIP downloads are split into **parts** instead of being refused.
- Cancelling keeps what was written and says so; a full disk stops with a clear message.
- A range run (OBS) **never records** into a take and pauses the timeline loop while it runs; pausing by hand is reported as *STOPPED*, not *DONE*.
- WAV files are **exactly** as long as the range (to the sample), and footage sound starts and stops at the exact event times.
- The live stage window and the PNG frames show the same picture (compared pixel by pixel in the tests; the panel preview uses the same renderer).

All export tools are in the **Export** tab of the Director Control Panel. They share one **range** (start and end), so the picture and the audio of one export always line up.

---

## 0. Which route should I take?

| You want | Use | Background | Speed |
|---|---|---|---|
| The whole briefing as one normal video | **A. OBS recording** of the stage window | dark (or chroma) | real time |
| The briefing over your own footage in Resolve, with clean edges | **B. PNG frame sequence**, transparent | transparent (RGBA) | about 0.3–1 s per frame |
| The briefing over footage, recorded in real time | **A. OBS recording** + chroma key | #00FF00 (or your colour) | real time |
| Narration / music / video sound to mix in Resolve | **C. WAV** of the same range | — | a few seconds |

**Recommendation for your usual workflow:**
- Record the picture with OBS (route A), *without* audio.
- Export the narration and music as WAV files (route C).
- Mix everything in Resolve.

For short overlays (an evidence window over real footage, a verdict moment), use the PNG sequence (route B).

---

## 0b. Output profiles: resolution and frame rate (1.1)

Export tab › **Output profile**. It sets the size of the exact stage window and of the PNG frames, and the frame rate of the PNG frames. The 1920×1080 / 30 fps workflow is unchanged and stays the default.

| Profile | Picture | Best route on a **2560×1440** screen | PNG frames (measured, test PC) |
|---|---|---|---|
| **1920×1080 · 30 fps** | the original | OBS (`Open stage (exact 1920×1080)`) or PNG | ≈ 0.26 s and 2.8–3.8 MB per frame |
| **1920×1080 · 60 fps** | same picture, twice the frames | OBS at 60 FPS, or PNG | same per frame, twice as many frames |
| **2560×1440 · 60 fps** | drawn with 1.33× the pixels | **OBS: the normal stage window in fullscreen** (double-click) on your 1440p screen, or PNG | ≈ 0.37 s and 4.6–6.3 MB per frame |
| **3840×2160 · 30 fps** | drawn with 2× the pixels | **PNG frames** (a 4K window does not fit on the screen) | ≈ 0.66 s and 8.9–12.8 MB per frame |
| **3840×2160 · 60 fps** | 2× the pixels, twice the frames | **PNG frames** | same per frame, twice as many frames |

"Measured" = Chromium without a graphics card, the busiest scene of the demo (expanding CCTV footage + effects); see docs/TEST-REPORT.md, part 2. Your PC is probably faster. Frames are rendered one by one, so a slow PC only makes the export take longer — it never drops or changes a frame.

### What "drawn at 4K" means — and what it cannot do

- **Positions never change.** Everything is designed on the 1920×1080 canvas: scenes, maps, markers, camera keyframes, comms panels, focus effects. A 4K output draws the *same* layout with twice the pixels in each direction.
- **Sharper for real:** text, lines, routes, outlines, connections, frames, the comms waveform and the effects are drawn at the output resolution. They are not an enlarged 1080p image: in the tests, a 4K frame scaled back down equals the 1080p frame, and has about 4.5× the fine detail of an enlarged 1080p frame.
- **Pictures and footage keep their own pixels.** A 1280×720 CCTV clip shown across half the screen is enlarged at 1080p and even more at 4K. The engine cannot invent detail the file does not have. **Check media detail** (Export tab) lists every picture / video that is shown bigger than its own pixels at the chosen profile, how much, when, and how wide a file would need to be. Replace a file with a larger version (Media tab › *Replace file…* keeps every use), or keep the softer look — for CCTV footage it is often right anyway.
- The grain, scanlines and noise keep their size relative to the picture, so a 4K export has the same look as the 1080p one.

### 60 fps — real in-between frames

- The timeline stores every event in **seconds**, so nothing moves when you change the frame rate.
- At 60 fps every frame is calculated at its own moment: camera moves and keyframes, routes drawing in, fades, scene transitions, comms morphs, expanding windows and footage. In the tests the odd 60 fps frames are new pictures that lie between their neighbours, and the even ones are identical to the 30 fps frames.
- **Random texture** — grain, glitch jitter, decode letters, blinking lights — still changes **30 times per second**, as designed. This keeps the look and the flash-safety limit identical; it is the only part that is not doubled.
- **Footage** shows its own frames: a 30 fps video shows each of its frames for two 60 fps frames. That is correct playback, not a repeated engine frame.
- **Timeline grid** (Project settings): 30 fps (default) or 60 fps. It is only the grid for snapping, timecodes (`MM:SS:FF`) and recorded presses. You can export 60 fps with a 30 fps grid. With a 60 fps grid, `00:16:24` means 16.4 s (24 of 60 frames). Switching the grid never moves an event; the panel says how many events lie between frames of the new grid.

### OBS at 1440p or 60 fps

- **Settings › Video:** Base and Output resolution = the profile size (2560x1440), **Common FPS Values: 60**.
- **1440p on your 1440p screen:** open the normal stage window (OPEN STAGE WINDOW), move it to that screen and double-click it for fullscreen. The top bar then shows `STAGE: 2560×1440` without "(scaled)": the picture is drawn at exactly 2560×1440. (`stage.html?obs=1440` is the same at 2560×1440, but a window with a title bar does not fit on a 1440p screen.)
- **60 fps needs a 60 Hz (or faster) screen.** The stage draws once per screen refresh, each time at the exact moment. On a 144 Hz screen OBS simply takes every 2nd or 3rd drawing.
- If OBS or the PC cannot keep up at 1440p60, OBS shows *skipped frames* in its status bar — then use PNG frames for that range, or 1080p60.
- The exact stage windows are titled `Briefing Stage 2560x1440 - …` / `Briefing Stage 3840x2160 - …` (the 1080p one keeps its old title), so pick the right one in OBS's Window Capture list.
- **4K with OBS** only works on a 4K screen (`stage.html?obs=2160`). The panel warns when the window cannot fit, and the stage status says **(TOO SMALL)**. Upscaling a 1440p recording to 4K in OBS or Resolve is an enlargement, not genuine 4K.

### Resolve settings for each profile

Set these **before** importing anything (File › Project Settings › Master Settings):
- Timeline resolution: **1920×1080**, **2560×1440** or **3840×2160 UHD**.
- Timeline frame rate: **30** or **60** — the same as the profile (Resolve cannot change it once media is on a timeline).
- PNG frames: Clip Attributes › Video Frame Rate = the profile rate.
- WAV: unchanged — it lines up at any frame rate (it is exactly as long as the frames: tested at 60 fps).

### Disk space (PNG, rule of thumb)

| 10 seconds of | 1080p | 1440p | 4K |
|---|---|---|---|
| 30 fps | ≈ 1 GB | ≈ 1.5 GB | ≈ 3.5 GB |
| 60 fps | ≈ 2 GB | ≈ 3.5 GB | ≈ 7 GB |

A whole 4K/60 briefing as PNG frames is very large (a minute ≈ 40 GB) and takes long to render (about 40 s per second of video on the test PC). For 4K, export the briefing in **shorter ranges** (one scene at a time) into folders, or use 4K only for the shots that need it (evidence close-ups, overlays) and 1440p60 via OBS for the rest.

---

## 1. Choose the take and the range (Export tab)

1. **Take:** the Director take you want to export.
2. **Start / End:** type a timecode (`00:12:00`, `12` or `360f`) or use **⇤ playhead** / **playhead ⇥**.
   - **Whole timeline** clears the range.
   - **Use loop range** takes the timeline loop (Shift+drag on the ruler).
3. **▶ Preview range** plays exactly that part in the panel and stops at its end.

**A range does not start "from zero".** The engine calculates the state at the start time from the timeline:
- scenes and elements revealed earlier,
- the camera position,
- the speaker and status,
- expanded windows,
- the frame of the footage,
- running effects.

So an export from 00:12 looks exactly like 00:12 inside the whole briefing. Tests 6a / 6b check this.

---

## 2. Route A — record the stage with OBS

> The engine does **not** start or stop OBS. You press *Start / Stop Recording* in OBS yourself. The engine only makes sure the stage shows the right picture at the right moment and stops by itself at the end of the range.

### One-time OBS setup (1920 × 1080, 30 fps — for 1440p / 60 fps see 0b)

1. **Settings › Video**
   - Base (Canvas) Resolution: **1920x1080**
   - Output (Scaled) Resolution: **1920x1080**
   - Common FPS Values: **30**
2. **Settings › Output** (Output Mode: *Advanced*) › **Recording**
   - Type: Standard
   - Recording Format: **Hybrid MP4** (OBS 30.2+). On older OBS use **MKV** and then *File › Remux Recordings* to MP4.
   - Video Encoder: **H.264** (NVENC / QuickSync / AMF if you have them, else x264)
   - Rate Control: **CQP**, CQ Level **16–18** (x264: CRF 16–18)
   - Keyframe Interval: 1 s
   - Audio Track: if you record picture only, it does not matter — the stage window is silent.
3. **Sources › + › Window Capture**
   - Window: `[chrome.exe / msedge.exe]: Briefing Stage - Tactical Briefing Engine`
   - Capture Method: *Windows 10 (1903 and up)*
   - **Untick "Capture Cursor"** (the stage hides the cursor anyway)
   - Right-click the source › Transform › **Fit to screen**

### Each recording

1. Export tab › **Open stage (exact 1920×1080)** (the button follows the Output profile: `stage.html?obs`, `?obs=1440`, `?obs=2160`).
   - This opens `stage.html?obs`: the briefing is drawn at exactly 1920 × 1080 pixels, top-left, never scaled.
   - On a 1080p monitor at 100 % Windows scaling you can also double-click the normal stage for fullscreen. The top bar then shows `STAGE: 1920×1080`.
2. **1. Arm (show start)**: the stage shows the exact first frame of the range, paused.
3. In OBS: **Start Recording**.
4. **2. Play range**:
   - The stage holds the first frame for the **Lead-in** (default 2 s), so the recording starts cleanly.
   - Then it plays the range.
   - It **stops by itself** at the end and either holds the last frame or blanks to the background (**After the end**).
5. In OBS: **Stop Recording**.
6. In Resolve, trim the lead-in (it is a still frame, so the cut point is easy to find) — step by step in section 4, *Lining up an OBS recording with the WAV*.

### Tips

- Keep the stage window **visible**. Chrome may stop drawing a completely covered window.
- Untick **Preview on** in the panel while recording, to save graphics power.
- To be silent in the panel while OBS records Desktop Audio, use **Audio tab › Audio categories › mute here** (per category) or **Mute all audio here**. Nothing else changes: the timing, the exports and the comms waveform stay the same.
- **Browser Source:** an OBS *Browser Source* pointing at `stage.html` cannot receive the panel's live clock (the browser source runs in OBS's own browser). Use **Window Capture**.

---

## 3. Route B — PNG frame sequence (transparent)

Export tab › **PNG frame sequence**:

| Setting | Choices |
|---|---|
| Size · rate | from the **Output profile** (section 0b): 1920×1080 / 2560×1440 / 3840×2160 at 24 / 25 / **30** / 60 fps |
| Background | **Transparent (RGBA)** · as the stage background · chroma key colour |
| Save | **Into a new folder** (recommended, Chrome / Edge ask for a folder; the engine creates a new subfolder inside it) · as **ZIP download(s)** (split into parts of at most 900 frames) |

- **One frame (playhead)** exports a single PNG first, so you can check the look.
- The frames are named `frame_00001.png`, `frame_00002.png`, … and are RGBA at the profile size (the folder / ZIP name says the size when it is not 1080p, e.g. `…_3840x2160_60fps`).
- A `README.txt` with the frame rate, timecodes and take goes into the same folder (or into the first ZIP part). If you cancel, the README says *INCOMPLETE* and how far it got.
- **Progress** shows frames done, time left and the size so far with an estimate of the total. PNG frames are big (1080p often 1–4 MB each, 4K 9–13 MB): a minute at 30 fps is about 5–7 GB at 1080p and 16–23 GB at 4K. For more than a minute the engine asks before it starts.

### How it works (and why it is not a screen recording)

Every frame is calculated for its exact time, drawn off-screen and saved. No frame is ever dropped, and your PC's speed does not change the result, only how long the export takes (about 0.3–1 s per frame: a 10 s range at 30 fps = 300 frames ≈ 2–5 minutes).

Video panels are **seeked to the exact source time** for every frame and the export waits until the browser has decoded that frame.

### Into Resolve (Free)

1. **Media Pool › Import Media**, choose the frame folder. Resolve recognises the numbered PNGs as **one clip** (if it shows single images: Media Pool menu › *Show Individual Frames* must be **off**).
2. Right-click the clip › **Clip Attributes** › Video Frame Rate = the rate you exported (30 or 60).
3. Put it on V2 above your footage. The transparency is used automatically (Composite Mode *Normal*).

### Several ZIP parts

A ZIP download holds at most 900 frames or about 600 MB; longer ranges arrive as `…_part01.zip`, `…_part02.zip` … one after another (the browser may ask once whether the page may download several files). **Extract all parts into the same folder** — the frame numbers continue across the parts. *Into a new folder* avoids this and is faster.

### Limits of the PNG export (honest)

- **Video panels** need a format the browser can decode (H.264 MP4 or WebM). A frame of footage that is not ready within 4 s is exported as it is; the export then reports **once** how many frames that affected and where the first one is. A file that keeps failing gets a short wait, so it cannot stall a long export.
- **Speed:** about 0.3–1 s per frame. For long briefings use OBS.
- **Size:** every frame is a full PNG at the profile size (4K: about 9–13 MB). Check the free disk space first (table in 0b).
- The focus blur is rebuilt for the frames from the same settings as the live blur. It matches the stage closely; very soft edges at the screen border can differ by a pixel or two.

---

## 4. Route C — audio (WAV)

Export tab › **Audio of the range (WAV)**:

- **Mix**: all categories that are on (narration, dialogue, music if *Music on*, video sound).
- **Narration / Dialogue / Music / Video sound**: one category each, for separate tracks in Resolve.

Every WAV starts at the **range start** and is **exactly** as long as the range (at 48 kHz exactly 1600 samples per frame at 30 fps, 800 at 60 fps). It lines up with the PNG sequence directly, and with the OBS recording of the same range after you cut off the lead-in (see *Lining up an OBS recording with the WAV* below). The engine never adds or removes time.

### Audio categories (Audio tab)

| Category | What it is | Controls |
|---|---|---|
| Narration | narration tracks | on (played + exported), level, mute here |
| Dialogue | tracks you mark as *Character dialogue* (track settings) | on, level, mute here |
| Music | background music (OFF by default) | Music on, volume, mute music here |
| Video sound | the sound of video panels whose *Mute its sound* is off | on, level, mute here |

- **On** decides what is played *and* exported.
- **Mute here** only silences the control panel (for example while OBS records Desktop Audio). It never changes the exports.
- **The communications waveform always reads the analysed recordings**, so it keeps moving even when a category is off or muted. Muting output never removes the waveform data.
- The stage window never plays sound.
- Nothing is generated: no voices, no speech, no subtitles.

### Resolve

1. Project Settings: the profile's size and rate (default 1920 × 1080, **30 fps**), before importing anything.
2. Picture on V1 (OBS MP4) or V2 (PNG sequence over your footage).
3. Narration WAV on A1, music on A2, video sound on A3, each starting at the first frame of the range.
4. Subtitles: run AutoSub on your narration as usual (the briefing contains no subtitle text).

### Lining up an OBS recording with the WAV (lead-in)

The OBS recording starts with the **lead-in**: the first frame of the range held for *Lead-in* seconds (2 s by default), plus however long you waited between *Start Recording* in OBS and *Play range*. The WAV has no lead-in. To line them up:

1. Put the OBS clip on V1 and play from its start. The picture is a still frame until the briefing starts moving — that is the end of the lead-in.
2. Blade the clip exactly where the movement starts (step frame by frame with ← / →) and delete the part before it.
3. Move the trimmed clip and the WAV to the same start position on the timeline.

Tip: give the first moment of your range a clear visual change (a scene appearing, the camera starting to move), so the cut point is obvious. The PNG route needs no trimming at all.

---

## 5. Chroma key (OBS route with a key colour)

1. Export tab (or Project settings) › Stage background › **Chroma key colour**.
   - Default **#00FF00**; any colour can be picked. *#00FF00* resets it.
2. **Chroma-safe (no glows)** (on by default) removes glows and soft shadows.
3. Grain, scanlines, vignette and tint switch off automatically on a key colour.
4. In Resolve: Color page › Qualifier, or Fusion › **Delta Keyer** (both are in Resolve Free).

**Why keying has limits:**
- Every antialiased edge (text, thin lines, rounded corners) is a *mix* of your graphic and the key colour.
- After keying, these edge pixels keep a little green, or a dark fringe after spill removal.
- Glows and soft shadows are entirely half-transparent, so they key badly.
- An element that uses a colour close to the key colour disappears.

Use **transparent PNG frames** (route B) when edges must be perfect.

---

## 6. Using animations from other tools inside a briefing

The engine plays animations that you export from other programs.

1. Export the animation from the other tool:
   - as a **WebM with transparency** (best, keeps alpha);
   - as an **MP4 with a chroma background**;
   - as a **PNG** still.
2. Media tab › import it, then put it in an **Image / video panel** (or drop it on the preview).
3. Panel settings:
   - Frame style **No frame**.
   - **Dark panel background** off, to see through transparent files.
   - For chroma footage: **Key out a colour** on, choose the colour, adjust Tolerance / Edge softness / Remove colour spill.
   - **Plays when it appears** off if it should wait for a "Play footage" event.
4. Show it, expand it and play it from the timeline or a deck button like any evidence window.

**Image sequences (numbered PNGs) cannot be imported as one clip.** Convert them to WebM with alpha first, for example:

```
ffmpeg -framerate 30 -i frame_%05d.png -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 24 overlay.webm
```

The browser supports alpha in **VP8/VP9 WebM**, not in MP4.

---

## 7. Checklist before you export

- [ ] Right take selected; range set and previewed.
- [ ] Footage panels show the right frames (scrub through the range once).
- [ ] Stage background: dark, chroma or transparent, as needed.
- [ ] OBS: the profile's size and FPS (default 1920×1080, 30), Window Capture of *Briefing Stage*, cursor off.
- [ ] Audio categories: what you want in the WAV is **on**.
- [ ] Enough free disk space for PNG frames (1–4 MB per frame at 1080p, 9–13 MB at 4K — table in 0b).
- [ ] Export package (.zip) made as a backup.
