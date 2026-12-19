# Lanternwing — Sky Courier

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261219-1200/feralberry6216-design/lanternwing-sky-courier/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261219-1200/feralberry6216-design/lanternwing-sky-courier/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

An original dusk-archipelago flight game for the
[make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261219-1200).
You fly the evening post in a cream-and-ember mailplane: thread lantern rings
over recognisable islands and lamplit villages, manage throttle, fuel and
hull, then bring her home to the lit runway 36.

## Play

Serve `game/` with any static HTTP server and open `index.html` in desktop
Chrome — no build step, no network requests, everything (including the
procedural engine/wind/chime audio) is generated from the files in `game/`.

- **W/S** throttle · **mouse or ←→↑↓** steer · **A/D** rudder
- **F** flaps · **G** gear · **Shift** boost · **Space** brake
- **C** chase/cockpit camera · **P** pause · **M** mute · **R** reset sortie

Three sorties: **Lantern Run** (8 rings), **Island Post** (village beacons),
and **Gale Slalom** (10 rings in crosswind gusts). Lift needs speed — stall,
rough landings, belly landings and empty tanks all end sorties early, while
centred rings, fuel left and a silk landing pay out in score.

## Layout

- `game/` — the playable game (`index.html`, `styles.css`, `src/*.js`:
  world, flight model, renderer, HUD, input, audio)
- `screenshots/` — 4 real browser renders of the game (cover first)
- `main.ts` — Node 22 hand-in: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

MIT licensed — see `LICENSE`.
