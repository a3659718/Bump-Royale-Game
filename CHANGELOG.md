# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/), versioning: SemVer.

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
