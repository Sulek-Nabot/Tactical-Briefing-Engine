# Automated tests — Tactical Briefing Engine 1.1

You do **not** need anything in this folder to use the engine. These are the browser tests that were run before the 1.0 release; they are included so the results in `docs/TEST-REPORT.md` can be checked and repeated.

## What they do

Every test opens the engine **straight from this folder** (`file://`) in a fresh, temporary Chromium profile — never in your own browser profile — and drives it like a user or calls its functions directly, then checks the result. Nothing is sent anywhere.

| Folder | What it covers |
|---|---|
| `phase1/` | Observation scripts from phase 1 (Director recording, stage sync, import, video). They print what they see; the runner reports whether they ran without errors. |
| `phase2/` | Non-destructive audio editing (sample-exact trim / split / ripple), live output, packages, phase-1 upgrades. |
| `phase3-5/` | Move vs resize, comms looks, camera keyframes, focus, outlines, connections, loops, determinism, real phase-2 upgrades. |
| `phase6-7/` | Footage clock, expand / return, groups, effects, transitions, macros, PNG / WAV export, upgrades from 0.3. |
| `phase8/` | 1.0: data safety (`p8a`), interface polish (`p8c`), export reliability incl. pixel parity (`p8e`), flash-safety (`flash`), comms size morph (`morph`), core functions (`units`), upgrade from a real 0.4.0 autosave (`p8u`), end-to-end scenarios A–E (`e2e`), the acceptance workflow through the interface (`accept`), performance benchmark (`perf`, only with `--perf`). |
| `v11/` | 1.1: output profiles (`res.js`): data model, 60 fps grid, Export tab, PNG export at all five profiles, measured cost per profile, genuine 4K detail, genuine 60 fps in-betweens, exact 1440p / 4K stage windows (parity with the PNG frames), continuous live clock, WAV length at 60 fps, opening a 1.1 project in the real 1.0.0 app. Writes its measurements to `tests/out/v11-res.json`. |
| `fixtures/` | Real packages saved by earlier versions, small media files, and copies of the earlier apps (phase 1, phase 2, phases 3–5, 0.4.0, 1.0.0) used by the upgrade tests. |
| `lib/` | Shared helpers. |

The regression suites from phases 1–7 were written for the original demo, so they start the engine with `index.html?demo=0.4`. The 1.0 suites set up what they need themselves.

## Running them

Requirements: **Node.js 18+**, **Playwright** with its Chromium, and for a few export checks **Python 3** with Pillow and NumPy plus the `unzip` command (Linux / macOS / WSL).

**Unzip `tests/fixtures.zip` first**, so that the folder `tests/fixtures/` exists.

```
cd tactical-briefing-engine
unzip tests/fixtures.zip -d tests
npm install playwright
npx playwright install chromium
node tests/run-all.js              # everything except the benchmark (about 10-20 minutes)
node tests/run-all.js phase8       # only suites whose path contains "phase8"
node tests/run-all.js --perf       # also the performance benchmark
```

Results: `tests/out/last-run.md` (summary table and every failed check) and `tests/out/logs/` (full output per suite). Exported files the tests make (PNG frames, WAVs, packages) land in `tests/out/` and can be deleted.

The tests are deliberately strict (exact frames, exact samples, exact pixels where the browser allows it). Timing-based checks (Director key presses) allow one frame of tolerance; on a heavily loaded PC they can occasionally miss — run the suite again before you worry.
