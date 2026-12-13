# Salt & Compass — The Drowned Atlas

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/fahrezigalib-hue/salt-compass-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/fahrezigalib-hue/salt-compass-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A maze game about charting what the sea swallowed. You are a little ink
sailor on five flooded atlas charts: gather every brass **compass shard**,
ink the corridors you walk onto the atlas map, dodge the **ink wraiths**
that hunt the deep charts, and sail out through the golden compass rose —
which stays chained until the last shard is aboard. Every run is timed and
counted in steps, charted percent, stars, and score.

## How to play

- **Move** — WASD / arrow keys, swipe on touch, or click any corridor and
  the sailor plots the shortest route there. Any key takes the helm back.
- **Goal** — collect all ◆ shards on the chart, then reach the EXIT rose.
- **Atlas** — the map on the right fills in as you explore; unexplored
  corridors stay blank water. The exit is always marked; the route is earned.
- **Ink tools** — `Space` drops an ink mark (a wraith touch returns you to
  your nearest mark instead of the start), `Shift` pings the compass for an
  arrow to the nearest shard. Both cost 1 ink; shards refill it.
- **Wraiths** — from Chart II on, ink wraiths drift the maze and hunt when
  close. Face-to-face you slip past one; caught from behind or the side
  costs 5 seconds and your place (nearest ink mark, else the start).
- `P` pause · `R` restart · best score per chart is kept on your device.

Five deterministic charts grow from 15×11 to 29×19, with more loops,
shards, and wraiths each time — same maze for every sailor, so times compare.

## Run it

Static files, no build step, no network requests. Serve `game/` with any
static server, or use the bundled one:

```sh
node serve.ts        # http://localhost:8080
```

Hand-in program (copies `game/` + `screenshots/` to `/output` and writes
`dossier.json` via the vendored make.fun library):

```sh
mkdir -p /tmp/out && MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

## Layout

- `game/index.html`, `game/styles.css` — page shell and deep-sea atlas styling
- `game/src/levels.js` — the five charts (size, seed, shards, wraiths, par)
- `game/src/maze.js` — seeded maze generation, braiding, BFS routes
- `game/src/game.js` — rules: sailing, shards, ink, wraiths, timing, score
- `game/src/render.js` — board + atlas canvas rendering
- `game/src/audio.js` — synthesised WebAudio sound, no audio files
- `game/src/main.js` — input, HUD, overlays, screenshot states
- `main.ts` + `vendor/makefun-game.ts` — make.fun hand-in

MIT licensed. Built for the make.fun
[best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).
