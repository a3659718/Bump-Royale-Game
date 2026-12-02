# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/), versioning: SemVer.

## [1.3.0] — 2026-12-02

### Added

- 🏴‍☠️ **Pirate Ship** (10th map): a long wooden deck at sea. From 12 s on, every 12 s the ship tips to one side for
  3 s — the next time to the other side — pushing everyone on deck toward the sea. A 2.5 s warning (banner, sound and
  blinking red arrows pointing downhill) comes first, the low half darkens while tilted, and two barrels roll across
  the deck. Bots head for the high side and lean into the slope. Translated into all four languages.
- Campaign stage 11 now takes place on the Pirate Ship ("Stormy Seas", Heavy Hitters rule) instead of a second
  Frozen Lake stage; stars already earned on stage 11 are kept.

## [1.2.0] — 2026-12-02

### Added

- 🏆 **Island Tour** campaign (闖關模式): 12 stages across all 9 maps with rising difficulty (Easy → Expert, 3 → 7
  bots, special rules on some stages). Each stage has three star goals — reach the target place, also hit a
  knock-out goal, win the match. Clearing a stage unlocks the next; stars are kept per stage, every new star pays
  +15 coins, and clearing the final stage unlocks the new _Island Hero_ achievement. Results show which goals were
  met, with **Next Stage** / **Retry** buttons. Translated into all four languages.
- Save data gains a `campaign` field (validated like the rest; older saves simply start the tour from stage 1).

## [1.1.1] — 2026-12-02

### Fixed

- Progress could be lost when closing the page: a match was only saved when its results screen opened, so getting
  knocked out and then closing the tab (or the phone suspending it), or quitting to the menu from the pause menu
  while spectating, threw the whole match away — XP, coins and stats. Once you are knocked out your result is
  final, so the match is now settled and saved as soon as the page is hidden or closed, and "Quit to menu" after a
  knock-out shows the results instead of discarding them. Leaving while still alive is an abandon (no reward), as
  before.

## [1.1.0] — 2026-12-02

### Added

- Four new maps (9 in total), all playable in Quick Play, Custom Battle and the Daily Challenge:
  - 🏜️ **Desert Quicksand** — quicksand pits open after a bubbling warning; a sandstorm sweeps across the middle.
  - ☁️ **Cloud Bounce** — floaty low-gravity spells, orbiting bumpers and cloud patches that fade away.
  - 🍩 **Donut Island** — a new `ring` terrain with a hole in the middle; bots rest on the ring instead of the centre
    and treat the hole as an edge.
  - 🍬 **Candy Factory** — new `conveyors` hazard: belts carry fighters, flash red, then reverse every 14 s
    ("Belts reversing!" banner); bots lean against the belt they stand on.
- 日本語 and 한국어 (full translations, auto-detected from the browser); the language button is now a 🌐 picker.
- Tests for the ring terrain, conveyor belts and the new languages; README screenshots of the new maps.

### Fixed

- On real GPUs (WebGL) the floor tiles were drawn at twice their size: Phaser's Blitter ignores its own scale, so
  the 2× supersampled tile atlas never shrank back. The visible floor did not match where fighters could stand
  (headless test browsers have only software WebGL, where the game picks Canvas — which is why tests and the README screenshots never showed it). The atlas is now drawn at world size.

## [1.0.3] — 2026-12-02

### Fixed

- Moving Platforms: bots no longer walk off the inner edge of a platform into a narrow gap next to the island — the
  "don't step onto unsafe ground" guard now checks the whole stretch ahead, not one point that could land across the
  gap. Self-eliminations 73 → 57 (22 % → 17 %), KOs 263 → 279 over 48 matches; other maps unchanged.

## [1.0.2] — 2026-12-02

### Fixed

- Moving Platforms: bots falling off on their own dropped from 42 % to 22 % of eliminations (48 bot-only matches,
  same seeds); matches there now last ~89 s instead of ~58 s and have more real knock-outs. A bot's checked dash is
  no longer bent by its anti-slide steering, dash paths are sampled finely enough to catch narrow gaps, and moving
  platforms are checked where they will be when the bot arrives (`ArenaManager.isThreatenedAt`). Other maps are
  unchanged.

## [1.0.1] — 2026-12-02

### Added

- Live on GitHub Pages: https://a3659718.github.io/Bump-Royale-Game/ — the Deploy workflow publishes `dist/` to the
  `gh-pages` branch after CI passes (no secrets needed); Cloudflare Pages runs only when its secrets are set.
- Offline play and install-to-home-screen: a service worker generated at build time precaches every hashed file
  (Phaser included); page loads are network-first so new versions arrive on the next online visit.
- Detailed README in English and Traditional Chinese (`README.zh-TW.md`) with screenshots, rules, tables and FAQ.

### Changed

- The Phaser renderer chunk is prefetched while the player is on the menu (skipped with Data Saver), so the first
  match starts without waiting for the download.
- Open Graph tags use absolute URLs so shared links show the preview image.

## [1.0.0] — 2026-12-02

### Added

- Deterministic 60 Hz simulation (`GameSession`) with seeded RNG, custom circle physics, impulse collisions,
  capped bonus knockback with per-pair cooldown, hit-stun, ice, wind, low gravity, moving platforms and bumpers.
- 8 characters with unique skills, 9 power-ups (instant / manual, no stacking), 5 data-driven maps with hazards.
- Shrinking arena with warnings, Sudden Death, tie-aware placements and KO attribution.
- Rule-based bots (utility FSM + steering, 4 difficulties, 3 s opening grace, path-checked dashes).
- Quick Battle, Custom Battle, Daily Challenge (local records).
- Phaser renderer using a generated texture atlas + blitters, pooled particles, camera shake, slow-mo final KO, confetti.
- Procedural Web Audio sound effects and music.
- React UI: lobby, character select with skins, custom/daily/how-to/stats/settings, HUD, kill feed, touch joystick and
  buttons, pause, spectate/skip, results with XP/coins/achievements.
- Versioned LocalStorage saves with validation, migration, corruption backup and quota handling.
- English and Traditional Chinese.
- Accessibility: reduced motion, shake toggle, colour-blind helpers, volume sliders, rebindable keys.
- Debug overlay (`?debug=1`), renderer override (`?renderer=`), software-GL fallback to Canvas.
- Vitest unit/integration tests (111), Playwright E2E (7), ESLint, Prettier, GitHub Actions CI + Cloudflare Pages deploy.
- CSP (meta + `_headers`), security headers, SPA redirects, `version.json`, manifest, icons, Open Graph image.
