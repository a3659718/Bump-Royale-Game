<div align="center">

# Bump Royale · 全民碰碰大亂鬥

**Bump. Survive. Be the Last One Standing!**

**English** ｜ [繁體中文](README.zh-TW.md)

### 🎮 [Play now → a3659718.github.io/Bump-Royale-Game](https://a3659718.github.io/Bump-Royale-Game/)

No download · No sign-up · Free · Keyboard on desktop, touch on mobile

[![CI](https://github.com/a3659718/Bump-Royale-Game/actions/workflows/ci.yml/badge.svg)](https://github.com/a3659718/Bump-Royale-Game/actions/workflows/ci.yml)
[![Deploy](https://github.com/a3659718/Bump-Royale-Game/actions/workflows/deploy.yml/badge.svg)](https://github.com/a3659718/Bump-Royale-Game/actions/workflows/deploy.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

<img src="docs/screenshots/menu-en.png" alt="Main menu" width="720" />

</div>

---

## Contents

- [What is it?](#what-is-it)
- [Screenshots](#screenshots)
- [How to play](#how-to-play)
- [Controls](#controls)
- [Characters](#characters)
- [Maps](#maps)
- [Power-ups](#power-ups)
- [Modes and difficulty](#modes-and-difficulty)
- [Progression, skins and achievements](#progression-skins-and-achievements)
- [Settings and accessibility](#settings-and-accessibility)
- [Install / play offline](#install--play-offline)
- [FAQ](#faq)
- [For developers](#for-developers)
- [Deployment](#deployment)
- [License](#license)

---

## What is it?

A **casual physics battle arena** that runs in your browser. Pick a cute animal, stand on a floating island with
seven bots, and dash into them to knock them off the edge. Grab power-ups, dodge hazards — the island keeps
shrinking, and **the last one standing wins**.

- Matches last about **1.5–2 minutes**; open the page and play, no account.
- Real physics: mass, momentum, dash knockback, slippery ice, wind, bumpers.
- Bots follow **exactly the same physics and cooldowns** as you — no cheating.
- All art and sound are drawn and synthesised in code; nothing is loaded from other websites.

## Screenshots

| Desktop                                                                          | Phone (portrait, virtual joystick)                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| <img src="docs/screenshots/gameplay.png" alt="Gameplay" width="520" />           | <img src="docs/screenshots/mobile.png" alt="Mobile" width="220" /> |
| <img src="docs/screenshots/characters.png" alt="Character select" width="520" /> |                                                                    |

New maps in 1.1 and 1.3:

| 🏜️ Desert Quicksand                                                              | ☁️ Cloud Bounce                                                              |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| <img src="docs/screenshots/map-desert.png" alt="Desert Quicksand" width="380" /> | <img src="docs/screenshots/map-clouds.png" alt="Cloud Bounce" width="380" /> |
| 🍩 **Donut Island**                                                              | 🍬 **Candy Factory**                                                         |
| <img src="docs/screenshots/map-donut.png" alt="Donut Island" width="380" />      | <img src="docs/screenshots/map-candy.png" alt="Candy Factory" width="380" /> |
| 🏴‍☠️ **Pirate Ship**                                                               |                                                                              |
| <img src="docs/screenshots/map-pirate.png" alt="Pirate Ship" width="380" />      |                                                                              |

## How to play

1. Open the [game](https://a3659718.github.io/Bump-Royale-Game/) and press **▶ Quick Play** (or pick a character first).
2. After "3, 2, 1, GO!" you can move. For the first 3 seconds bots only reposition, so you have time to get set.
3. **Dash** into opponents to push them off the edge. Whoever touched a fighter last (within 4 s) gets the **KO**.
4. After about 20 s the arena starts to **shrink** — edge tiles flash a warning before they drop. Move to the middle!
5. If time runs out, **Sudden Death** shrinks the arena to nothing, so every match ends (simultaneous falls are a draw).
6. Once you're out you can **keep watching** or **skip to results**. On the results screen press **R** to play again.

**Tips**

- Dash has a 2-second cooldown (ring at the bottom of the screen). Keep one ready to counter or save yourself.
- Heavy characters (Panda, Turtle) are hard to move; light ones (Bunny, Fox) are fast but fly far.
- Standing **between** an opponent and the edge is dangerous; circle around and bump them outward.
- Ice is slippery, low gravity makes hits fly further, lava bubbles before it bursts — leave when you see a warning.

## Controls

| Action     | Keyboard (rebindable in Settings) | Touch                                                       |
| ---------- | --------------------------------- | ----------------------------------------------------------- |
| Move       | WASD / Arrow keys                 | Hold and drag anywhere on the left half (floating joystick) |
| Dash       | Space                             | Pink **Dash** button                                        |
| Skill      | Q                                 | Purple **Skill** button                                     |
| Use item   | E                                 | Orange **Item** button                                      |
| Pause      | Esc                               | ⏸ top-right                                                 |
| Mute       | M                                 | Pause menu                                                  |
| Play again | R (results screen)                | **Play Again** button                                       |

The game pauses automatically when you switch tabs or windows. On phones you can steer and dash at the same time (multi-touch).

## Characters

| Character        | Style                                   | Skill                                                                           |
| ---------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| 🐼 Bumpy Panda   | Steady heavyweight, hard to push        | **Iron Belly** — more mass and knockback resistance for a moment (moves slower) |
| 🐰 Turbo Bunny   | Light and very fast, but easy to launch | **Turbo Charge** — next dash is faster and hits harder                          |
| 🐢 Shield Turtle | Slow, very tough                        | **Shell Up** — brief defence that reflects attackers (moves slower)             |
| 🐧 Frost Penguin | Barely slides on ice                    | **Ice Grip** — ignore slippery ice and stop instantly                           |
| 🦊 Sneaky Fox    | Agile trickster                         | **Blink** — instant short dodge, passes through others                          |
| 🐸 Jump Frog     | Bouncy all-rounder                      | **Hop** — short jump over holes and hits (land on solid ground!)                |
| 🐱 Robo Cat      | Sturdy build                            | **Magnet Paw** — pulls nearby fighters in                                       |
| 👻 Ghost Bear    | Slippery and elusive                    | **Phase** — pass through other fighters for a moment                            |

The character screen shows Speed / Weight / Power / Defense ratings derived from the real physics numbers. Skins are cosmetic only.

## Maps

| Map                 | What's special                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 🌿 Grass Island     | Friendly floating meadow — best for beginners                                                                             |
| ❄️ Frozen Lake      | Slippery ice; tiles crack before they break                                                                               |
| 🌋 Lava Arena       | Lava bursts from the floor (bubbles first); shrinks faster                                                                |
| 🚀 Space Station    | Rotating bumpers, low-gravity waves (hits fly further), vanishing panels                                                  |
| 🛸 Moving Platforms | Platforms orbit the island, a sliding log and side wind — mind the gaps!                                                  |
| 🏜️ Desert Quicksand | Quicksand pits open up (they bubble first) and sandstorms sweep across the middle                                         |
| ☁️ Cloud Bounce     | Floaty low-gravity spells, orbiting bumpers and cloud patches that fade away                                              |
| 🍩 Donut Island     | A ring with a hole in the middle — there is no safe centre to run to                                                      |
| 🍬 Candy Factory    | Conveyor belts carry you around (they flash red, then reverse) and a sliding lollipop                                     |
| 🏴‍☠️ Pirate Ship      | The deck tilts to one side, then the other (red arrows warn you first) and barrels roll across it — get to the high side! |

## Power-ups

Items appear at random; touch one to pick it up. **You hold one at a time** and effects don't stack.

| Item             | Type       | Effect                                         |
| ---------------- | ---------- | ---------------------------------------------- |
| ⚡ Speed Boost   | Instant    | Run faster for 5 s                             |
| 🍄 Giant Mode    | Instant    | Bigger and heavier for 6 s                     |
| 🛡️ Shield        | Instant    | Resist knockback and reflect attackers for 4 s |
| 💣 Bomb          | Press Item | Blast everyone nearby away                     |
| 🚀 Super Dash    | Instant    | Next dash is much stronger                     |
| 🧊 Ice Trap      | Press Item | Freeze the ground around you for 6 s           |
| 🧲 Magnet        | Press Item | Pull nearby players toward you                 |
| 🔻 Shrink        | Instant    | Smaller and nimbler for 6 s (but lighter)      |
| 🌀 Bounce Spring | Instant    | Your next collision hits harder                |

## Modes and difficulty

| Mode                          | Description                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Quick Play**                | One click: you + 7 bots on a random map                                                                                                                                        |
| **🏆 Island Tour (campaign)** | 12 stages across all 10 maps with rising difficulty. ★ reach the target place, ★★ also hit the KO goal, ★★★ win. Clearing a stage unlocks the next; every new star pays +15 🪙 |
| **Custom Battle**             | Choose bot count (1–7), difficulty, map, time limit, items on/off, shrink speed                                                                                                |
| **Daily Challenge**           | One fixed map / character / rule set per day, the same for everyone; your best result is stored in your browser                                                                |

<img src="docs/screenshots/campaign-en.png" alt="Island Tour campaign" width="640" />

Bot difficulty: **Easy** (slow reactions, frequent mistakes), **Normal**, **Hard**, **Expert** (fast, predicts, rarely errs).
Every level uses the same physics and cooldowns as the player — only reaction time, judgement and mistakes differ.

## Progression, skins and achievements

- Each match awards **XP** and **coins** based on placement, KOs and victory; XP raises your level.
- Spend 120 coins to unlock each character's alternate skin — **cosmetic only**.
- Titles: Rookie Bumper → Brawler (10 KOs), Ice Master, Arena Champion (5 wins), Bump Legend (level 10).
- 7 achievements: First Victory, Triple Knockout, Last Second Survivor (win in Sudden Death), Ice Master, No Dash Victory, Power-up Collector, Bump Veteran.
- The **Statistics** page shows matches, wins, KOs, best placement and more.

> Progress is stored in **this browser on this device** (LocalStorage). Another browser, private mode, in-app browsers (LINE, Facebook, Instagram…) or clearing site data starts fresh — open the link in Chrome / Safari to keep your level.

## Settings and accessibility

- **Language**: English / 繁體中文 / 日本語 / 한국어 (auto-detected from the browser, switch any time from the 🌐 menu).
- **Volume**: separate SFX and music sliders, or mute.
- **Reduced motion** and **screen-shake** toggle.
- **Colour-blind helpers**: warnings and items always use shapes/icons, never colour alone.
- **Rebindable keys**; **touch buttons** auto / always / never.
- Reset progress (keeps your settings).

## Install / play offline

After the first visit the game stores its files in your browser (service worker), so:

- It **works offline**.
- Android Chrome: menu → _Add to Home screen_; iPhone Safari: Share → _Add to Home Screen_. It opens full-screen like an app.
- New versions are picked up the next time you open it online.

## FAQ

**It's laggy.** The game uses WebGL with GPU acceleration and falls back to Canvas without it. You can force either
with `?renderer=canvas` or `?renderer=webgl` at the end of the URL. Very slow devices (< 12 fps) run in slow motion
instead of skipping physics.

**The arena looks small in portrait.** Every device sees the same area of the arena (for fairness), so portrait
screens show it smaller. **Landscape** is recommended on phones.

**My records disappeared.** They live only in the browser. Private mode, another browser or clearing site data
removes them. A corrupted save is backed up and replaced automatically — the game never crashes on it.

**Can I play online with friends?** Not yet — v1 is one player vs bots. The code is built for it (deterministic
simulation, NetworkAdapter); see the [roadmap](docs/ROADMAP.md).

**Ads or payments?** None. No paid APIs, no tracking, no third-party resources.

## For developers

Requires Node.js ≥ 20.19 (developed on Node 26).

```bash
git clone https://github.com/a3659718/Bump-Royale-Game.git
cd Bump-Royale-Game
npm ci
npm run dev          # http://localhost:5173
```

| Command                        | What it does                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                  | Dev server with hot reload                                                                                            |
| `npm run build`                | Type-check + production build into `dist/`                                                                            |
| `npm run preview`              | Serve `dist/` on http://localhost:4173                                                                                |
| `npm run lint`                 | ESLint                                                                                                                |
| `npm run typecheck`            | TypeScript checks                                                                                                     |
| `npm run test`                 | Vitest unit + integration (135 tests, incl. a bot-vs-bot balance sim on all 10 maps)                                  |
| `npm run test:e2e`             | Playwright: builds, then plays real matches at desktop and phone sizes (first run: `npx playwright install chromium`) |
| `node scripts/smoke.mjs [url]` | Headless smoke match with screenshots                                                                                 |

URL flags: `?debug=1` (debug overlay), `?renderer=canvas|webgl` (force renderer).

**Tech**: TypeScript · React 19 · Vite 8 · Phaser 3.90 (rendering only) · Web Audio API · Vitest · Playwright · ESLint · Prettier · GitHub Actions

**Project layout**

```
src/
├─ config/        every balance number (physics, characters, items, maps, timing, bot profiles, XP)
├─ game/
│  ├─ core/       GameSession (pure, fixed 60 Hz, deterministic), GameEngine (loop), state machine
│  ├─ physics/    circle physics, collisions and knockback
│  ├─ systems/    arena & shrink, actions (dash/skill/item), scoring & placement
│  ├─ ai/         bots (FSM + utility scoring + steering)
│  ├─ items/      power-up spawning and effects
│  ├─ scenes/     Phaser render scene
│  ├─ rendering/  code-drawn SVG characters, texture atlas, effects
│  └─ audio/      synthesised SFX and music
├─ app/, components/   React UI (menus, HUD, touch controls, results)
├─ storage/       versioned saves (validation, migration, corruption backup)
├─ i18n/          English / Traditional Chinese strings
└─ networking/    interface reserved for online play
tests/            unit / integration / e2e
docs/             architecture, design, balance, deployment, roadmap
```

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

The simulation has no DOM or Phaser dependency and is fully deterministic from `(seed, inputs)` — the basis for
Daily Challenge and future online play. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). To tune the feel, edit
`src/config/`; every number is explained in [docs/GAME_BALANCE.md](docs/GAME_BALANCE.md).

## Deployment

On every push to `main`:

1. **CI** runs lint, typecheck, 135 tests, the build and 9 browser E2E tests;
2. if it passes, **Deploy** publishes `dist/` to the `gh-pages` branch → **GitHub Pages**:
   https://a3659718.github.io/Bump-Royale-Game/

A failing CI never replaces the live site. Cloudflare Pages (enabled automatically once the `CLOUDFLARE_API_TOKEN`
and `CLOUDFLARE_ACCOUNT_ID` repository secrets exist) and Vercel are also supported — see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) — scope, acceptance criteria, test results
- [CHANGELOG.md](CHANGELOG.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) · [docs/GAME_BALANCE.md](docs/GAME_BALANCE.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/ROADMAP.md](docs/ROADMAP.md)

## Known limitations

- One player vs bots only; no online multiplayer yet.
- Records are local to the browser and can be edited — not a trusted global ranking.
- On Moving Platforms, bots still occasionally fall on their own (about 1 in 6 eliminations, down from 2 in 5 in 1.0.1); about a third of those are the Sudden Death finale.

## License

Code is [MIT](LICENSE). All characters, items, tiles and sounds are original and generated in code — no third-party
images, fonts or audio files.
