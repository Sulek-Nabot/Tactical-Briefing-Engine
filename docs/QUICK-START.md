# Quick start — Tactical Briefing Engine 1.1

Ten minutes from unzipping to your own briefing. Everything runs offline in **Chrome or Edge**, straight from the folder. Nothing to install, nothing to pay for.

> The engine never makes voices, speech or subtitles. It only measures the loudness of recordings **you** import, so the comms waveform moves with your voice.

---

## 1. Open it (1 minute)

1. Unzip the folder somewhere permanent, for example `Documents\Briefing Engine`. Don't run it from inside the zip.
2. Double-click **`index.html`**. The **Director Control Panel** opens.
3. On the very first start the demo **"PATRICK JANE — THE INTRUDER CASE"** (56 s) loads, with a short guide at the top of the Scenes tab. Press **SPACE** to watch it.
   - If you already used an earlier version in this browser, your last project opens instead. Load the demo with **Project tab › Load demo ▾**.
4. The strip under the preview always tells you **which take** is playing, **which scene** is visible, **who is speaking**, **which camera move** is active and whether everything is **saved**.

## 2. Make it your case (5 minutes)

1. **Project tab › New from layout…** — type the case name (for example *Could Patrick Jane Catch The Intruder?*).
   You get the same scenes, map, comms panel, speakers, camera presets and deck buttons, but **an empty take and no narration**. The demo itself stays untouched.
2. **Click an empty spot of the preview** to see the project settings on the right. Fill in the **Case details** (title, subject, location …). Every text that contains `{{case.title}}` and friends updates.
3. **Media tab:** click a picture or video, then **Replace file…**. Every element that used it switches to your file.
   **Speakers tab:** pick a speaker, then **Portrait › Import…** for their picture.
4. **Audio tab › Import narration…** — your own recording. Then on the timeline:
   - put the playhead on a pause and press **S** to split,
   - drag clip edges to trim,
   - click a clip and choose its **Speaker** on the right.
5. **Scenes tab:** select the comms panel, map, routes or markers and change them on the right. Use the **filter** box to find elements in long lists.

## 3. Direct it (2 minutes)

1. Click **DIRECTOR** (top bar turns red), press **Home**, then **● REC** (or **F8**).
2. While your narration plays, press the deck buttons or their keys (each button shows its key). Every press is recorded at its exact moment.
3. Press **■** to stop. **↻ REPLAY TAKE** plays it back.
4. Fix timings: drag the chips on the timeline (they snap to frames), or click a chip and type a time (`00:16:12`, `16.4` or `492f`).

## 4. Get it into DaVinci Resolve (2 minutes)

**Export tab** — pick the **take** and the **range** (start / end), then either:

- **Record with OBS:** *Open stage (exact 1920×1080)* › *1. Arm* › start recording in OBS › *2. Play range*. The stage holds the first frame for the lead-in, plays the range and stops by itself. You press record / stop in OBS — the engine never controls OBS.
- **PNG frames:** a transparent (or chroma / stage) image sequence, frame by frame, into a **new folder**. Best for short overlays.
- **WAV:** the edited narration / dialogue / music / footage sound of the same range.

All three use the same range, so they line up in Resolve. **Higher quality (1.1):** pick an **Output profile** at the top of the Export tab — 1080p60, 1440p60 or 4K at 30 / 60 fps. 4K goes through PNG frames (it works on any screen). Details, OBS settings and the lead-in trim: **docs/EXPORT-GUIDE.md** (§0b for the profiles).

## 5. Keep it safe

- Everything **autosaves** in this browser within about a second (the strip says **saved**).
- **Project tab › Export package (.zip)** makes a complete backup with every picture, video and recording. Do this for every finished briefing.
- **Project tab › Restore points…** opens an earlier version of the project as a copy.

Something odd? **docs/TROUBLESHOOTING.md** — or click the status bar at the bottom for the log, and **Copy diagnostics** if you need help.
