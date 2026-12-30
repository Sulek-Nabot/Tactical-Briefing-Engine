# Tactical Briefing Engine

A fast, easy animation app that runs locally in your browser. It makes animated mission briefings for your videos: maps, routes, speaker panels and camera moves, directed live while your own narration plays.

![A briefing: map, route and speaker panel](docs/screenshot-stage.jpg)

## What it does

- **Direct it live.** Press buttons or keys while your recording plays. Every press is saved at its exact time, and you can fix it later on a timeline.
- **Maps and evidence.** Markers, routes, outlines, camera moves, picture and video windows, 21 effects.
- **Speakers.** One communications panel with its own look for each speaker. The waveform follows your real recording.
- **Safe audio editing.** Split, trim and move your narration. The original file never changes.
- **Export for your video editor.** Transparent PNG frames from 1080p to 4K, 30 or 60 fps, plus WAV. Or record the clean stage window with OBS. Made for the free version of DaVinci Resolve.
- **Private.** No installation, no account, no server. Your files stay in your browser.
- **Flash-safe.** By default, effects never flash more than 3 times per second.

The engine does not create voices, speech or subtitles. You bring your own narration.

## Start

1. Click **Code › Download ZIP** and unzip it.
2. Double-click `index.html`. It opens in Chrome or Edge.
3. The demo loads by itself. Press **Space** to play it.

![The control panel](docs/screenshot-panel.jpg)

More help: [Quick start](docs/QUICK-START.md) | [Manual](docs/MANUAL.md) | [Export guide](docs/EXPORT-GUIDE.md) | [Troubleshooting](docs/TROUBLESHOOTING.md)

## For developers

Plain JavaScript, HTML and CSS. No framework and no build step. Everything on screen is calculated from the time on the timeline, so every replay and every export is the same. Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

All 404 automated checks passed in the 1.1.0 release test. The results and the known limits are in the [test report](docs/TEST-REPORT.md), and [tests/README.md](tests/README.md) explains how to run them. One check measures milliseconds and can miss on a slow computer. If that happens, run it again.

Bug reports and pull requests are welcome.

## License and credits

- Code: [MIT](LICENSE)
- Fonts: their own licenses, see [licenses/FONT-LICENSES.txt](licenses/FONT-LICENSES.txt)
- Built with the help of Claude.
- The demo is a small fan crossover with placeholder data. It is not connected to the owners of the characters it mentions.
