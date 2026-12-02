[![Neon Apex on make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Play Neon Apex](https://make.fun/badge/best-racing-game-20261202-2000/play.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/qsc985/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/qsc985/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Neon Apex — Midnight Circuit

A top-down 2D neon night racing game, built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Race three laps of the floodlit Midnight Circuit against three rivals — VEX, ORION and JUNO — under a neon sky, with a chequered finish line that only counts if you pass all three checkpoints on every lap.

## How to play

- **↑ / W** — accelerate, **↓ / S** — brake and reverse, **← → / A D** — steer
- **P** — pause, **R** — restart, **M** — mute, **Enter** — start / race again
- 3 laps, lap timer + best lap, speed in km/h, live race position, minimap and race-progress bar
- Cutting across the infield skips a checkpoint, so the lap does not count — stay on the asphalt
- Off the track the car slows hard; hard steering at speed leaves skid marks and a squeal
- Synthesised WebAudio engine hum and skid sounds, no audio files

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no dependencies — just static files under `game/`.

## Layout

- `game/index.html` + `game/src/` — the game: `config.js` (tuning), `track.js` (the circuit spline and checkpoints), `world.js` (car physics, laps, rivals), `render.js` (canvas drawing and HUD), `audio.js` (synthesised sound), `input.js`, `shots.js` (screenshot staging), `main.js` (the loop)
- `main.ts` — the make.fun entry program (Node 22, stdlib only): copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — real renders of the game's own code

MIT licensed.
