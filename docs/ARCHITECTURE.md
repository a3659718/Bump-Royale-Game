# Architecture

## Principles

- **Simulation is pure and deterministic.** `GameSession` owns all rules, uses a seeded `Rng`, steps at a fixed
  60 Hz and never touches the DOM, Phaser or wall-clock time. Same `MatchConfig` + same inputs ⇒ same match
  (covered by `tests/integration/match.test.ts`).
- **One integrator.** Phaser is used for rendering and its frame loop only; its Arcade/Matter physics are not used,
  so there are never two competing physics systems.
- **Rendering is a view.** `ArenaScene` reads the session and interpolates between the last two ticks; it never writes game state.
- **Everything talks through typed events.** `EventBus<GameEventMap>`; listeners are removed on destroy (tested).
- **Network-ready boundary.** UI/engine only use `NetworkAdapter` (`connect / sendInput / advance / snapshot / on`).

> Deviation from the original brief: the brief listed "Phaser Matter Physics integration". We deliberately use a small
> custom circle-physics engine instead because it is deterministic across machines (needed for Daily Challenge seeds,
> replays and a future authoritative server), easy to unit-test headless, and gives direct control over the
> arcade-style knockback rules. Matter.js would have added a second integrator to tame.

## System diagram

```mermaid
flowchart TB
  subgraph Browser
    subgraph React["React (src/app, src/components)"]
      Menus[Menus & screens] --- HUD[HUD · Touch controls · Overlays]
    end
    AppFSM[GameStateMachine]
    Save[SaveDataManager<br/>validate · migrate · quota]
    I18n[i18n en / zh-TW]
    subgraph Engine["GameEngine (src/game/core)"]
      Loop[Fixed-step accumulator<br/>slow-mo · pause]
      InputM[InputManager]
      Audio[AudioManager<br/>Web Audio]
    end
    Adapter[LocalGameAdapter]
    subgraph Sim["GameSession (pure TS)"]
      Arena[ArenaManager<br/>tiles · shrink · hazards · platforms]
      Phys[PhysicsSystem]
      Coll[CollisionSystem]
      Act[ActionSystem<br/>dash · skills · items]
      PU[PowerUpManager]
      Score[ScoreManager]
      Bots[BotController ×N]
      Bus[(EventBus)]
    end
    Scene[ArenaScene · Phaser<br/>atlas blitters · pooled particles]
  end
  Menus --> AppFSM
  HUD --> InputM
  InputM --> Loop
  Loop --> Adapter --> Sim
  Bus --> Loop
  Loop --> Scene
  Loop --> HUD
  Loop --> Audio
  React --> Save
  React --> I18n
```

## Main modules

| Module             | File                                             | Responsibility                                                                                         |
| ------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| GameSession        | `src/game/core/GameSession.ts`                   | Authoritative match: phases, inputs, systems order, elimination, results, snapshots                    |
| GameEngine         | `src/game/core/GameEngine.ts`                    | Host loop, input sampling, slow-mo, pause, FX/audio/HUD fan-out, end-of-match                          |
| GameStateMachine   | `src/game/core/GameStateMachine.ts`              | App/match lifecycle with an explicit transition table                                                  |
| PhysicsSystem      | `src/game/physics/PhysicsSystem.ts`              | Semi-implicit Euler, acceleration capped at max speed, damping, ice, wind, low gravity, platform carry |
| CollisionSystem    | `src/game/physics/CollisionSystem.ts`            | Circle collisions, impulse response, bonus knockback with pair cooldown, obstacles                     |
| ActionSystem       | `src/game/systems/ActionSystem.ts`               | Dash, 8 skills, held items, magnets                                                                    |
| ArenaManager       | `src/game/systems/ArenaManager.ts`               | Tile grid, shrink schedule, hazards, platforms, bumpers; single source of "is there ground here?"      |
| MapFactory         | `src/game/maps/MapFactory.ts`                    | Rasterises data-driven terrain, spawn points                                                           |
| CharacterFactory   | `src/game/entities/Fighter.ts` (`createFighter`) | Fighter entity + derived stats                                                                         |
| PowerUpManager     | `src/game/items/PowerUpManager.ts`               | Spawn/expire/pickup, no stacking                                                                       |
| ScoreManager       | `src/game/systems/ScoreManager.ts`               | Placement, KO attribution, ties, rewards                                                               |
| BotController      | `src/game/ai/BotController.ts`                   | Utility FSM + steering → `PlayerInput`                                                                 |
| InputManager       | `src/game/input/InputManager.ts`                 | Keyboard + virtual input, latching, focus-loss clearing                                                |
| AudioManager       | `src/game/audio/AudioManager.ts`                 | Procedural SFX + music                                                                                 |
| EffectManager      | `src/game/rendering/EffectManager.ts`            | Pooled particles (capacity + budget)                                                                   |
| SaveDataManager    | `src/storage/SaveDataManager.ts`                 | Versioned LocalStorage persistence                                                                     |
| AchievementManager | `src/services/Progression.ts`                    | Achievements, titles, XP/levels, match result application                                              |
| NetworkAdapter     | `src/networking/NetworkAdapter.ts`               | Transport boundary (Local now, WebSocket later)                                                        |

## Game state machine

```mermaid
stateDiagram-v2
  [*] --> BOOT
  BOOT --> ASSET_LOADING
  ASSET_LOADING --> MAIN_MENU
  MAIN_MENU --> CHARACTER_SELECTION
  MAIN_MENU --> MATCH_SETUP: Quick / Custom / Daily
  CHARACTER_SELECTION --> MAIN_MENU
  CHARACTER_SELECTION --> MATCH_SETUP
  MATCH_SETUP --> COUNTDOWN: renderer ready
  MATCH_SETUP --> MAIN_MENU
  COUNTDOWN --> PLAYING
  PLAYING --> SUDDEN_DEATH: time up
  PLAYING --> MATCH_ENDED: ≤1 standing
  SUDDEN_DEATH --> MATCH_ENDED
  COUNTDOWN --> PAUSED
  PLAYING --> PAUSED
  SUDDEN_DEATH --> PAUSED
  PAUSED --> COUNTDOWN: resume (only to origin)
  PAUSED --> PLAYING: resume (only to origin)
  PAUSED --> SUDDEN_DEATH: resume (only to origin)
  PAUSED --> MATCH_SETUP: restart
  PAUSED --> MAIN_MENU: quit
  MATCH_ENDED --> RESULT_SCREEN
  RESULT_SCREEN --> MATCH_SETUP: replay
  RESULT_SCREEN --> MAIN_MENU
  ERROR --> RECOVERY
  RECOVERY --> MAIN_MENU
```

Any state can `fail()` into `ERROR`. Guards: double starts are rejected (`MATCH_SETUP` only from menu/result/pause),
`MATCH_ENDED`/`RESULT_SCREEN` are entered once, the session's `finish()` and the engine's `reportEnd()` are idempotent,
dead fighters can't act, input is disabled after the match ends, and the session timer stops in `ended`.

## Simulation tick order (60 Hz)

```mermaid
flowchart TD
  A[tick++] --> B{phase}
  B -->|countdown| C[count down, ignore inputs]
  B -->|ended| D[coast bodies for animation only]
  B -->|playing / suddenDeath| E[time += dt; maybe → suddenDeath]
  E --> F[ArenaManager.update<br/>movers · shrink · hazards]
  F --> G[Inputs: humans from queue, bots from BotController]
  G --> H[Timers → skills → dash → items → magnets]
  H --> I[PhysicsSystem.integrate each fighter]
  I --> J[CollisionSystem fighters<br/>overlap fix · impulse · bonus knockback]
  J --> K[Obstacles / bumpers]
  K --> L[Ground check → falling = eliminated<br/>ScoreManager placements & KO credit]
  L --> M[PowerUpManager spawn / expire / pickup]
  M --> N{≤1 alive?}
  N -->|yes| O[finish once → GAME_ENDED]
```

## Physics system

```mermaid
flowchart LR
  In[PlayerInput move/dash] --> Acc[Acceleration<br/>capped at max speed<br/>× surface × hit-stun × low-g]
  Env[Wind · magnets · platforms] --> Vel
  Acc --> Vel[Velocity]
  Vel --> Damp[Linear damping<br/>+ overspeed damping]
  Damp --> Cap[Clamp MAX_VELOCITY]
  Cap --> Pos[Position += v·dt]
  Pos --> Col[Collisions<br/>positional correction<br/>impulse e=0.5<br/>bonus knockback]
  Col --> Ground{solid ground?}
  Ground -->|no| Fall[Falling → eliminated]
```

Safety properties (unit-tested): overlap always resolved; `MAX_VELOCITY/60 < radius·0.7` (no tunnelling); bonus
knockback capped and gated by a per-pair cooldown (never counted twice); no input can exceed max running speed.

## Rendering & performance

- Tiles, warnings, platforms: one canvas **texture atlas** built per match (`TileAtlas.ts`) drawn through Phaser
  **Blitters** with pooled bobs — no per-frame vector tessellation. Static tile layer only rebuilds when
  `ArenaManager.tileVersion` changes.
- Particles: fixed pool of images (260, 90 in low quality, budget-limited with reduced motion).
- Renderer: WebGL by default; software WebGL (SwiftShader/llvmpipe) automatically falls back to Canvas.
- Canvas resolution capped at DPR 2 (×0.6 in low-quality mode). Camera zoom fits a fixed 920×820 world box, so every
  device sees the same arena area; window size never changes physics.
- The engine measures real elapsed time; simulation runs at most 5 steps per frame.
- Phaser is lazy-loaded (separate chunk) only when a match starts.
- Bots think at reaction-time intervals (staggered) and re-probe edges every 3rd tick.

## Future multiplayer

Contracts in `src/networking/protocol.ts`: `PlayerInput` (with `seq`), `PlayerState`, `MatchState`, `GameSnapshot`,
`GameEvent`, `MatchConfig`, `NetworkMessage`. Plan: an authoritative Node server runs the same `GameSession`
(it is DOM-free), clients send sequenced inputs, predict their own fighter locally, reconcile on snapshots and
interpolate remote fighters. Results, coins and rankings would then be decided server-side only.

## Deployment architecture

```mermaid
flowchart LR
  Dev[Developer] -->|push / PR| GH[GitHub]
  GH --> CI[Actions: CI<br/>lint · typecheck · vitest · build · Playwright]
  CI -->|main & green| Deploy[Actions: Deploy<br/>wrangler pages deploy dist]
  Deploy --> CF[Cloudflare Pages<br/>static dist/ · _headers CSP · _redirects]
  CF -->|HTTPS| Player[Players' browsers]
```

No backend, database or secrets are needed to play.
