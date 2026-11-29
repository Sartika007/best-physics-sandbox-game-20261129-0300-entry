# Bentur Yard — a physics sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Sartika007/best-physics-sandbox-game-20261129-0300-entry/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Sartika007/best-physics-sandbox-game-20261129-0300-entry/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

**Bentur Yard** is a 2D physics sandbox: build with crates, planks, balls,
wheels, balloons, rockets, bombs, ropes and pins, then watch your
construction tumble, fly or explode. A hand-rolled verlet engine (particles
and distance constraints, no library) drives it, with breakable beams,
motor wheels, buoyant balloons, rocket thrust and radial blasts.

## How to play

- Pick a tool and click to spawn it. Drag any part to throw it around.
- Click a rocket to light it, click a bomb to blow it, click a wheel to
  start its motor. Drag from a balloon onto a crate to tie it on.
- Keys: `1–0` tools, `Space` pause, `G` flip gravity, `W` wind,
  `S` slow motion, `R` reset, `M` mute.
- Earn scrap over time and by finishing contracts: **Runtuhkan Menara**
  (topple the tower), **Lontar Kereta** (drive a cart past the flag) and
  **Balon Emas** (hold the golden crate above the line for 10 seconds).

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome — no network request, no build step:

```sh
node serve.ts   # http://localhost:8080
```

## Layout

- `game/` — the playable game as static files (`index.html` + `src/*.js`)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`
- `screenshots/` — four real renders of the game's own code
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Entry for the [make.fun physics sandbox bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).
