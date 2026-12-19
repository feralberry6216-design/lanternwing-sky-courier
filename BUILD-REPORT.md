# Build report — Lanternwing: Sky Courier

Competition: `best-flight-game-20261219-1200` ($100), built fresh in-window
2026-12-19 evening CST in `flight-20261219-live-bot/`. No pre-built entry was
read or reused; only the kit `RULES.txt`, the packed-submission skill, and the
kit's `vendor/makefun-game.ts` (copied unchanged, as the rules require) were used.

## The game

Original dusk-archipelago mailplane game. Chase and cockpit cameras over a
heightfield island chain with lamplit villages, pine forest, beaches and sea;
a lit runway 36 with threshold keys, edge lights, approach-light row and PAPI.
The aircraft is drawn in frame (cream-and-ember mailplane, canopy, mail sacks,
wingtip lanterns, spinning prop, gear/flaps states) with lit instruments:
compass tape + HDG, airspeed and altitude tapes, attitude indicator, VSI/wind,
fuel/hull bars, throttle/gear/flaps readout, minimap chart and target marker.

- 3 sorties: Lantern Run (8 rings), Island Post (6 village beacon hoops),
  Gale Slalom (10 rings in crosswind gusts)
- Flight model: throttle/energy, bank-to-turn, stall with warning, flaps,
  gear drag, boost, brake, wind drift and gusts, fuel burn, hull damage
- Endings: graded runway landing (silk/firm/bounced), rough-field landing,
  ditching, crash; score from centred rings, fuel/hull left, landing grade
- Controls: W/S throttle, mouse or arrows steer, A/D rudder, F flaps, G gear,
  Shift boost, Space brake, C camera, P pause, M mute, R reset
- Procedural WebAudio engine/wind/chimes; no assets, no network, static files

## Layout (per RULES.txt — game/, not app/)

- `game/index.html`, `game/styles.css`, `game/src/{world,flight,render,hud,input,audio,main}.js`
- `screenshots/1-cover.jpg` … `4-brief.jpg` — real headless-Chromium renders
  (1280×720, 101–117 KB each) of the game's own `?shot=` showcase states:
  cover = chase view, ring 1 ahead over coast; 2 = banked ring run over a
  village at sunset; 3 = cockpit final approach to lit runway 36;
  4 = sortie brief board with the three missions
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via `buildDossier` with the competition caps
- `vendor/makefun-game.ts` — kit copy, byte-for-byte (kit check confirms)
- `LICENSE` — MIT with SPDX line; `.makefun/owner.json` — entry wallet
- `README.md` — three live make.fun badges for
  `feralberry6216-design/lanternwing-sky-courier` (create the GitHub repo
  with exactly that name, or update the two repo badge URLs)
- `serve.ts`, `shots.json` — local play-test server and screenshot manifest

## Verification

- `MAKEFUN_OUTPUT_DIR=out node main.ts` (Node 22.21.1): writes game/,
  screenshots/, dossier.json (636 KB; dossier Game block: 9 source files,
  59,394 bytes, 0 vendored, 4 images, cover = 1-cover.jpg)
- Kit check (`cli/makefun.mjs check --kit <kit> --repo . --worktree`, no
  transcripts): **6 passed, 1 failed, 17 skipped, 5 at submission** — the only
  failure is `transcripts_present` (no bundle yet; the main agent bundles the
  in-window sessions, then re-checks). Passed: competition_open, snapshot
  (20 files, 563,186 bytes), license_osi, entrypoint, screenshot_caps,
  entry_vendor. `repo_readme` skips until the GitHub remote exists;
  `dossier_size` passed in the earlier run with `out/` present (656,768 bytes
  then; 636 KB now, cap 1,572,864) and `out/` was removed so the uploaded
  repo does not duplicate game/ + screenshots/.
- Headless flight-model simulation: takeoff and climb-out work
  (airborne, 86 m/s, 221 m after 16 s), ring threading scores, runway
  touchdown grading ends the sortie as `landed`.

## Remaining for the main agent

1. Create public GitHub repo `feralberry6216-design/lanternwing-sky-courier`
   (after opening), upload all files preserving paths, About website =
   competition page, topic `makefun`.
2. Bundle in-window transcripts, re-run kit check with `--transcripts`
   (expect 0 failed), submit with the HEAD sha before 2026-12-20 20:00 CST.
