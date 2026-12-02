# ember-drift

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Yirinhana/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Yirinhana/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Ember Drift — a salvage-run arcade game. You fly the skiff *Mote* through a debris field, banking ember cores, scrapping mites, and dodging mines that blow up everything near them, including you.

## The run

- **One rule, ten seconds:** fly, aim, fire — don't get touched. Everything else is learned by playing.
- **Scoring that pays for risk:** kills up close pay double, and chained kills and pickups raise a combo multiplier up to x8. Mines are worth shooting only from a safe distance: their blast chains into other enemies — and into you.
- **Escalation you can read:** waves bring more scrap, faster, and new types — spinners that shoot back from wave 2, splitters that burst into mites from wave 3, mines drifting everywhere from wave 2.
- **Feel:** dash with i-frames, screen shake, hit flashes, floating score popups, a shield that eats one hit, rapid-fire and magnet power-ups, and instant restart with R.
- **Sound:** everything is synthesised live with WebAudio — no audio files, no network.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in desktop Chrome — the game is plain static files, no build step, no network request, no library.

- **WASD / arrows** — fly · **mouse** — aim · **hold click / space** — fire
- **SHIFT** — dash · **P** — pause · **M** — mute · **R** — restart after a run ends

## Layout

- `game/index.html` — the page
- `game/src/config.js` — every tuning number in one place
- `game/src/rng.js` — seeded randomness (deterministic screenshot runs)
- `game/src/audio.js` — synthesised WebAudio sound effects
- `game/src/input.js` — keyboard + mouse, in world coordinates
- `game/src/entities.js` — the skiff, the scrap, bolts, cores, power-ups, sparks
- `game/src/waves.js` — the wave director: budgets, unlocks, spawn pacing
- `game/src/render.js` — all canvas drawing and the HUD
- `game/src/game.js` — phases, collisions, combo scoring, death and restart
- `game/src/shots.js` — staged screenshot runs (autopilot + fixed steps)
- `game/src/main.js` — fixed-timestep bootstrap
- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` and writes `dossier.json`
