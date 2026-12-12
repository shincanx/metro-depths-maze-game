# Metro Depths — Last Train Out

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/shincanx/metro-depths-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/shincanx/metro-depths-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original maze game built for the [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)
"Make the best maze game" bounty. You are a commuter lost in the station
maze after the last announcement: grab the blue transit card, open the
yellow turnstile gates, splash through flooded tunnels (or find the valve
and drain them), obey the orange one-way arrows, dodge the patrolling
inspector, collect M tokens in the dead ends, and reach the green EXIT
platform before the last train leaves.

## How to play

Open `game/index.html` in desktop Chrome — no build step, no network.
Walk with **WASD / arrow keys** (hold to keep walking) or **click** a
corridor to pathfind there. **R** restarts the station, **P** pauses,
**M** mutes, **1–5** jump between stations, **Enter** takes the next
train after a finish.

Every run is timed and counted (time, steps, tokens, score) and the
**LINE MAP** fills in as you explore, teal line marking your route.
Five stations grow larger and each adds one idea: card + turnstile,
floods + valve, one-way gates, an inspector patrol, then everything at
once. Wrong turns cost real time: dead ends, splash penalties, and
getting caught sends you back to START.

## Structure

- `game/index.html` — page shell, loads the ES modules
- `game/src/main.js` — game state, movement, rules, progression
- `game/src/maze-gen.js` — seeded station generation, BFS, placement
- `game/src/levels.js` — the five stations and their difficulty curve
- `game/src/render.js` — station maze rendering (walls, EXIT, commuter)
- `game/src/hud.js` — departure-board HUD, line map, legend, finish board
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — WebAudio synth sound effects, no audio files
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — real renders of the game (cover first)

Vanilla canvas, no external libraries. MIT licensed (see `LICENSE`).
