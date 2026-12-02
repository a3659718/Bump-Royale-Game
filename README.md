# Bump Royale · 全民碰碰大亂鬥

> **Bump. Survive. Be the Last One Standing!**

A casual physics battle arena for the browser. Pick a cute animal, bump the other seven
off a floating island, grab power-ups, dodge hazards — last one standing wins.
No download, no sign-up, no paid APIs. Desktop keyboard and mobile touch.

![Main menu](public/og-image.png)

## Features

- **Real physics brawling** — momentum, mass, dash knockback, restitution, damping, ice, wind, bumpers. Fixed 60 Hz deterministic simulation.
- **8 characters**, each with a skill: Bumpy Panda (Iron Belly), Turbo Bunny (Turbo Charge), Shield Turtle (Shell Up), Frost Penguin (Ice Grip), Sneaky Fox (Blink), Jump Frog (Hop), Robo Cat (Magnet Paw), Ghost Bear (Phase).
- **5 maps**: Grass Island, Frozen Lake (ice + cracking tiles), Lava Arena (lava bursts), Space Station (rotating bumpers, low-gravity waves, vanishing panels), Moving Platforms (orbiting platforms, sliding log, wind).
- **9 power-ups**: Speed Boost, Giant Mode, Shield, Bomb, Super Dash, Ice Trap, Magnet, Shrink, Bounce Spring.
- **Shrinking arena** with warnings, then **Sudden Death** that always produces a result (ties handled).
- **Rule-based bots** (FSM + utility scoring + steering) in 4 difficulties — same physics and cooldowns as players, no cheating.
- **Modes**: Quick Battle, Custom Battle (bots, difficulty, map, time, items, shrink speed), Daily Challenge (same seed for everyone that day; records are local only).
- **Progression (local, cosmetic only)**: XP/levels, coins, alt skins, titles, 7 achievements, stats.
- **English / 繁體中文**, auto-detected and switchable.
- **Accessibility**: reduced motion, screen-shake toggle, colour-blind helpers (warnings and items are never colour-only), volume sliders, rebindable keys.

## Quick start

Requires Node.js ≥ 20.19 (developed on Node 26).

```bash
npm ci
npm run dev          # http://localhost:5173
```

| Command                                 | What it does                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`                           | Vite dev server with hot reload                                                       |
| `npm run lint`                          | ESLint (TypeScript + React hooks)                                                     |
| `npm run typecheck`                     | `tsc -b` for app, tests and configs                                                   |
| `npm run test`                          | Vitest unit + integration tests (incl. a headless bot-vs-bot balance sim on all maps) |
| `npm run test:e2e`                      | Playwright: builds, serves `dist/`, plays real matches on desktop and phone viewports |
| `npm run build`                         | Type-check + production build into `dist/`                                            |
| `npm run preview`                       | Serve `dist/` on http://localhost:4173                                                |
| `node scripts/smoke.mjs [url]`          | Headless smoke match with screenshots                                                 |
| `node scripts/generate-icons.mjs [url]` | Regenerate PNG icons and the Open Graph image                                         |

First E2E run: `npx playwright install chromium`.

## Controls

| Action     | Keyboard (rebindable in Settings) | Touch                       |
| ---------- | --------------------------------- | --------------------------- |
| Move       | WASD / Arrow keys                 | Left-side floating joystick |
| Dash       | Space                             | Pink button                 |
| Skill      | Q                                 | Purple button               |
| Use item   | E                                 | Orange button               |
| Pause      | Esc                               | ⏸ button                    |
| Mute       | M                                 | Pause menu                  |
| Play again | R (result screen)                 | Play Again button           |

## Technology

TypeScript · React 19 · Vite 8 · Phaser 3.90 (rendering only) · Web Audio API (procedural SFX/music) ·
Vitest · Playwright · ESLint · Prettier · LocalStorage (versioned save) · GitHub Actions · Cloudflare Pages / Vercel.

## Architecture (short)

```mermaid
flowchart LR
  UI[React UI<br/>menus · HUD · touch] -->|commands| Engine[GameEngine<br/>fixed-step loop]
  Input[InputManager<br/>keyboard + touch] --> Engine
  Engine --> Adapter[NetworkAdapter<br/>LocalGameAdapter]
  Adapter --> Session[GameSession<br/>pure deterministic sim]
  Session --> Systems[Physics · Collision · Actions<br/>Arena · PowerUps · Score · Bots]
  Session -->|typed EventBus| Engine
  Engine -->|FX + render| Phaser[ArenaScene<br/>Phaser renderer]
  Engine -->|HUD 12 Hz| UI
  UI --> Save[SaveDataManager<br/>LocalStorage v2]
```

The simulation (`src/game/core/GameSession.ts`) has no DOM or Phaser dependency, runs at a fixed 60 Hz and is
fully deterministic from `(seed, inputs)`. Rendering never changes physics. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Configuration

All balance numbers live in `src/config/`: `physics.config.ts`, `game.config.ts` (match timing, shrink schedule,
bot difficulty profiles, progression), `characters.config.ts`, `items.config.ts`, `maps.config.ts`.
Reference: [docs/GAME_BALANCE.md](docs/GAME_BALANCE.md).

URL flags: `?debug=1` (debug overlay + read-only `window.__BUMP_ROYALE__` inspector), `?renderer=canvas|webgl` (override renderer choice).

## Deployment

Static site — `dist/` can be hosted anywhere. Cloudflare Pages is the primary target (`public/_headers`, `public/_redirects`,
`.github/workflows/deploy.yml`); Vercel config is in `vercel.json`. Step-by-step: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**Status:** not yet deployed — no Cloudflare/Vercel/GitHub credentials were available in the build environment. No public URL exists yet.

## Documentation

- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) — scope, acceptance criteria, milestone status, test results
- [CHANGELOG.md](CHANGELOG.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system, state machine, physics, deployment diagrams
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — game flow, rules, bots
- [docs/GAME_BALANCE.md](docs/GAME_BALANCE.md) — every tunable number
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [docs/ROADMAP.md](docs/ROADMAP.md)

## Asset licenses

All art and audio are original and generated in code: characters/items are SVG drawn in
`src/game/rendering/art.ts`, tiles/particles in `src/game/rendering/TileAtlas.ts`, sounds and music are synthesised in
`src/game/audio/AudioManager.ts`. No third-party images, fonts or sound files and no external URLs are loaded.
Code is MIT licensed (see [LICENSE](LICENSE)).

## Known limitations

- Single-player vs bots only; online multiplayer is designed for (NetworkAdapter, snapshot/input types) but not implemented.
- Daily Challenge and all records are **local to this browser** — easily edited or cleared, never a trusted global ranking.
- On machines without GPU acceleration the game automatically uses Phaser's Canvas renderer; very slow devices (< 12 fps) run in slow motion rather than skipping physics steps.
- Portrait phones show the whole arena smaller (same visible area on every device, for fairness); landscape is recommended.
- Bots on the Moving Platforms map still sometimes fall into gaps on their own.
- No service worker / offline mode yet (manifest only).
