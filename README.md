# Canyon Dust Derby

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/indrairawan4503-cmd/best-kart-racer-game-20261222-1600-entry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/indrairawan4503-cmd/best-kart-racer-game-20261222-1600-entry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A top-down kart racer set at high noon in a red-rock desert canyon. Eight karts — you
plus seven AI rivals (Rosa, Dusty, Pepper, Coyote, Marigold, Slate and Juniper) — line
up on the grid for three laps of hard-packed dirt between cliff walls, mesas and cacti.

**Drift is king.** Hold Shift through a corner and the rear end steps out in a billowing
dust plume while a meter charges; release past the tick and the drift pays out as a
boost. Clean lines are fast, but the fastest way around the canyon is sideways.

## How to play

- **Drive:** WASD or arrow keys · **Drift:** Shift · **Use item:** Space or click
- **Start / restart:** click or Enter · **Mute:** M · **Restart race:** R
- Finish first after 3 laps. The HUD shows live position, lap, race clock, standings,
  a minimap, speed, drift charge and your held item.

## Items

Glowing teal crates on the dirt grant a position-weighted pickup:

- 🌶 **Turbo Chili** — a fiery burst of speed
- 🌵 **Cactus Shield** — a bubble that eats one hit
- 🛢 **Oil Slick** — dropped behind you; rivals spin out on it
- 🦅 **Homing Hawk** — hunts the kart one place ahead of you
- 🌪 **Dust Devil** — spins out everyone else (the back-of-pack comeback)

Off-track sand drags hard, cliff walls thud, kart-to-kart bumps trade momentum, and the
AI brakes for hairpins, drifts the sweepers, dodges oil and rubber-bands gently — first
place is earnable, never gifted. All art is drawn with canvas shapes and all sound is
synthesized with WebAudio (engine hum, countdown, pickups, boosts, finish jingle);
there are no external assets and no network requests.

## Run it

Open `game/index.html` through any static file server, or hand the entry in with
`MAKEFUN_OUTPUT_DIR=out node main.ts` (Node 22, standard library only), which copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`.

Deterministic screenshot scenes: `game/index.html?shot=cover|grid|item|finish`.
`window.__kart` exposes race state, `start()`, `setAutopilot()` and `setTimeScale()`
for automated playthrough tests.

## Layout

- `game/src/track.js` — canyon loop geometry, decoration, item crate rows
- `game/src/karts.js` — the eight racers and kart drawing
- `game/src/physics.js` — grip/drift/boost model, collisions, dust rates
- `game/src/ai.js` — racing-line AI, rubber-banding, item decisions
- `game/src/items.js` — the five pickups, hawks and slicks
- `game/src/render.js` — sand, mesas, dirt ribbon, curbs, particles
- `game/src/hud.js` — position/lap panels, standings, minimap, podium
- `game/src/audio.js` — synthesized WebAudio engine and effects
- `game/src/input.js` — keyboard and mouse
- `game/src/main.js` — race state machine and screenshot staging
