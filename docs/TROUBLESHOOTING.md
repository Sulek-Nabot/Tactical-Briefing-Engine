# Troubleshooting — Tactical Briefing Engine 1.1

Start here: **click the status bar** at the bottom of the panel. The log shows every message in plain words (repeated messages are counted, not repeated). Lines with technical detail have a ▸ to expand them. **Copy diagnostics** copies a short report (version, browser, storage, project size, the last messages) — paste it wherever you ask for help. It contains no media.

---

## Starting and saving

| What you see | What it means / what to do |
|---|---|
| A blank panel, nothing loads | Open `index.html` from the **unzipped** folder in Chrome or Edge (not from inside the zip, not in Firefox/Safari). |
| **"Unsaved changes found"** at start | The browser was closed before the last edit was written. **Use the newer version** restores it; the older saved version is kept as a restore point either way. |
| **"The engine is already open"** | The panel is open in another tab. Two panels would overwrite each other. **Continue in this tab** makes the other tab save its last change and stop saving (it shows a red **NOT SAVING** bar). |
| Red **NOT SAVING** bar | This tab handed over to another one. Close it, or **Reload** to take over again. |
| **"Browser storage is … % full"** | Export packages of finished briefings (Project tab › Export package), then delete them from the browser (✕ in *Projects in this browser*). |
| **"Storage is NOT marked as permanent"** | The browser may clear its storage when the disk is nearly full. Keep a .zip package of every briefing. |
| A saved project is skipped at start with *"could not be opened (damaged data)"* | The engine opened the next project instead and left the damaged one untouched in storage. Import your last package (.zip) of that briefing. |
| I need yesterday's version | Project tab › **Restore points…** (one when the project opens, one every 5 minutes of editing, the last 12). Opening one makes a **copy**; nothing is overwritten. |

## Importing and media

| What you see | What to do |
|---|---|
| **"MEDIA MISSING"** on a panel, or the red box in the Media tab | The file is not stored in this browser (for example after importing a .json, which has no media). Media tab › click the card › **Replace file…**, or import the complete .zip package. |
| *"The audio file … is not in this browser"* | Same as above for audio: the clips stay silent and show no waveform until the file is back. |
| *"… could not be decoded (unsupported or damaged)"* | Convert the file to WAV or MP3 (audio) or H.264 MP4 / WebM (video) and use **Replace file…**. |
| An import is named "(imported)" or "(2)" | Importing never overwrites: a project that already exists comes in as a copy. |
| *"This ZIP is damaged"* / *"not a project package"* | The download was cut off or it is another kind of ZIP. A **frames** ZIP or a **template** ZIP is recognised and the message tells you where it belongs. |
| *"bigger than 4 GB"* | The browser cannot write such a ZIP. Remove unused media or split the briefing. |

## Keys, recording, timeline

| What you see | What to do |
|---|---|
| Keys do nothing | A text field has the focus — press **Esc** or click an empty part of the panel. Keys never fire while you type. |
| In EDIT mode a key places an event instead of showing something | That is EDIT mode. Switch to **DIRECTOR** to perform, **LIVE** to try things without recording. |
| A press was not recorded | Only **● REC** records. Without it, DIRECTOR is a rehearsal. The strip under the preview shows **● REC → take name** while recording. |
| Deleting asks for confirmation | It removes a scene, more than 5 elements, or events that Director takes still use. The dialog says what goes; **Ctrl+Z** undoes it. |
| A clip won't move or trim | It or its track is locked (🔒). |
| The timeline is too long to see | **Fit** in the timeline bar, or Ctrl + mouse wheel over the timeline. |

## Sound and the comms waveform

| What you see | What to do |
|---|---|
| No sound | Click once anywhere in the panel (browsers need a click before audio). Check *Mute all audio here*, the track's **M** and the clip's mute. Music plays only with **Music on** (it is OFF by default). |
| Flat waveform | The clip belongs to another speaker than the one shown, it is muted, or the noise gate (comms properties) is too high. |
| The stage window is silent | On purpose: sound plays in the panel and goes into the WAV export. The stage is picture only. |

## Stage window and OBS

| What you see | What to do |
|---|---|
| Stage window doesn't open | Allow pop-ups for the page (icon in the address bar), or open `stage.html?obs` yourself — it syncs anyway. |
| *"No stage window is answering"* when you arm / play a range | Open the stage first (Export tab › *Open stage (exact 1920×1080)*). The run still plays in the panel. |
| Top bar shows `STAGE: 1600×900 (scaled)` | The stage window is smaller than 1080p, so the briefing is scaled. Use *Open stage (exact 1920×1080)* or fullscreen on a 1080p screen. |
| Top bar shows `STAGE: 2560×1440 (TOO SMALL)` or the Export tab says *"does not fit on it"* | The exact stage of your output profile is bigger than your screen (e.g. 4K on a 1440p screen), so OBS would record only part of it. Export **PNG frames** for that profile — they are rendered off screen at any size (EXPORT-GUIDE §0b). |
| 1440p: which window do I record? | The normal stage window in **fullscreen** on your 1440p screen. The top bar must show `STAGE: 2560×1440` without "(scaled)". |
| OBS shows *skipped frames* at 1440p / 60 fps | Your PC cannot record that size live. Untick *Preview on* in the panel, close other programs, or export PNG frames / use 1080p60. |
| The range run says **STOPPED at …** | Playback was paused before the end. Arm and play again for a complete take. |
| A run never records into the take | Correct: a range run stops recording first and never changes a take. It also pauses the timeline loop for the run. |
| OBS shows the cursor | Untick *Capture Cursor* in the Window Capture source. |

## PNG frames and WAV

| What you see | What to do |
|---|---|
| *"This browser cannot write into a folder"* | Use Chrome or Edge, or choose **ZIP download(s)**. |
| Several downloads `_part01.zip`, `_part02.zip` … | Long ranges come in parts (at most 900 frames each). Extract **all parts into the same folder**; the numbering continues. Your browser may ask once to allow several downloads. |
| A second export went into `…_2` | Every folder export goes into a new subfolder, so nothing is ever overwritten. |
| *"Writing frame_… failed: the disk is full"* | Free space and export again; the frames before it are complete. |
| *"N frame(s) were taken before a video or picture had finished loading"* | Check those frames. A very large or damaged video file causes this; re-encode it (H.264 MP4 or WebM). |
| Export is slow | It renders every frame exactly (about 0.3–1 s each at 1080p, ~0.7–1.5 s at 4K). For long ranges at 1080p / 1440p, record with OBS; for 4K, export one scene at a time. |
| Resolve plays the PNG clip too fast / too slow | Set the clip's frame rate (Clip Attributes) and the **timeline frame rate** to the profile rate (30 or 60) — the timeline rate must be set before importing. |
| *"Check media detail"* names a file | That picture / video is shown bigger than its own pixels at this size and will look softer than the graphics. Replace it with a larger file (Media tab › Replace file…) or accept the look. |
| The grain looks the same at 60 fps | Correct: random texture changes 30 times per second at every frame rate (motion is calculated for every 60 fps frame). |
| WAV and picture don't line up in Resolve | Put both at the same timeline position. For OBS recordings, cut the **lead-in** off the start of the recording first (EXPORT-GUIDE, section 4: *Lining up an OBS recording with the WAV*). |

## Picture and performance

| What you see | What to do |
|---|---|
| The editor preview stutters | Preview bar › **Preview: low** (only the preview — the stage and exports keep the output quality), untick *Preview on* while the stage records, close other tabs, keep hardware acceleration on. |
| Effects flicker less than in 0.4 | **Flash-safe effects** (Project settings, on by default) limits random flashes to 3 per second for photosensitive viewers. Switch it off only if you know your audience. |
| A speaker change "grows" the panel | **Animate size changes** (comms properties) — the frame morphs between two speakers' sizes. Untick it for an instant change. |
| Text is hard to read on a phone | Select the text: the hint under **Type style** shows its size on the 1080p output. About 40 px or more reads well on a phone. |
