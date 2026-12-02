# Development Plan — Bump Royale v1.0

Priority: **Playable > Fun > Stable > Responsive > Deployable > Extensible**

## MVP scope

Static web game (no backend): lobby, 8 characters, 5 maps, 9 power-ups, 1 human + up to 7 rule-based bots in 4
difficulties, Quick / Custom / Daily modes, shrinking arena + Sudden Death, results, local progression, EN / 繁中,
keyboard + touch, accessibility options, tests, CI/CD and deployment configuration.

Out of scope for v1 (shown as "Coming later", no fake buttons): online multiplayer, private rooms, team modes,
ranked, tournaments, boss battles, spectator mode, accounts, global leaderboards.

## Milestones

| #   | Milestone                                                                                             | Status                                         |
| --- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | Environment check, Node.js LTS install, dependency selection & pinning                                | ✅                                             |
| 2   | Deterministic simulation core: RNG, fighters, physics, collisions, arena/tiles, shrink, hazards       | ✅                                             |
| 3   | Dash, 8 skills, 9 power-ups, elimination/KO/placement rules, results                                  | ✅                                             |
| 4   | Bot AI (utility FSM + steering), 4 difficulties, headless balance sim                                 | ✅                                             |
| 5   | Phaser renderer (atlas + blitters, pooled particles), procedural art & audio                          | ✅                                             |
| 6   | React UI: lobby, character select, custom, daily, how-to, stats, settings, HUD, touch, pause, results | ✅                                             |
| 7   | Save data (versioned, validated, migrated), progression, achievements, i18n                           | ✅                                             |
| 8   | Unit, integration and E2E tests; lint; typecheck                                                      | ✅                                             |
| 9   | Production build, CSP, headers, icons/OG image, CI/CD workflows, docs                                 | ✅                                             |
| 10  | Public deployment                                                                                     | ⏳ needs owner's Cloudflare/Vercel credentials |

## Acceptance criteria

| Criterion                           | Status | Evidence                                                                |
| ----------------------------------- | ------ | ----------------------------------------------------------------------- |
| Opens into a lobby, no login        | ✅     | E2E `full flow`                                                         |
| Choose character and start a match  | ✅     | E2E `full flow`                                                         |
| Human vs bots                       | ✅     | 7 bots in Quick Battle                                                  |
| Move, dash, physics collisions      | ✅     | E2E asserts position change + dash cooldown; collision unit tests       |
| Players can be knocked off          | ✅     | integration `a knock-out is credited`, E2E walks off the edge           |
| Bots chase, attack, evade           | ✅     | `bot.test.ts`, balance sim (37–41 KOs / 42 eliminations on 4 of 5 maps) |
| Arena shrinks per schedule          | ✅     | `arena-elimination-score.test.ts`, `match.test.ts`                      |
| Valid winner / draw                 | ✅     | ScoreManager tests, sudden-death integration test                       |
| Result screen, play again           | ✅     | E2E (R key replay)                                                      |
| Mobile touch works                  | ✅     | E2E Pixel 7 portrait (multi-touch stick + dash) and landscape           |
| Production build succeeds           | ✅     | `npm run build`                                                         |
| No known blocking runtime errors    | ✅     | E2E fails on any page/console error in the full flow                    |
| Tests actually executed             | ✅     | see below                                                               |
| Deployment status reported honestly | ✅     | not deployed (no credentials)                                           |
| No paid LLM APIs                    | ✅     | none used                                                               |

## Test results (2026-12-02, Windows 11, Node 26.14, Chromium 1255)

| Suite              | Command                  | Result                                                                                                                                                         |
| ------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint               | `npm run lint`           | 0 problems                                                                                                                                                     |
| Types              | `npm run typecheck`      | 0 errors                                                                                                                                                       |
| Format             | `npx prettier --check .` | clean                                                                                                                                                          |
| Unit + integration | `npm run test`           | **12 files, 111 tests passed**                                                                                                                                 |
| E2E                | `npm run test:e2e`       | **7 passed** (desktop full flow, persistence, language, custom/daily, CSP, mobile portrait touch, mobile landscape); ran 3× in a row green after stabilisation |
| Build              | `npm run build`          | ✅ index 117 KB gz, Phaser chunk 318 KB gz (lazy)                                                                                                              |

## Known issues

- Bots on Moving Platforms self-eliminate more often than elsewhere (~35 % of eliminations).
- In environments without GPU acceleration rendering falls back to Canvas (~22 fps in headless software rendering);
  real GPUs use WebGL. Below 12 fps the game runs in slow motion.
- The in-app preview pane used during development throttles animation frames when hidden, so visual verification
  was done with headless Chromium screenshots.
- Records are local only and can be edited by the user.

## Next steps

1. Deploy (see docs/DEPLOYMENT.md) and run `scripts/smoke.mjs` against the public URL.
2. Playtest with humans; tune Frozen Lake / Space Station pace and platform-map bots.
3. Service worker for offline play; more cosmetics; Phase 3 online multiplayer (docs/ROADMAP.md).
