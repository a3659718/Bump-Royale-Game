# Game Balance Configuration Reference

All values live in `src/config/*.ts`. Units: world units (≈ px at zoom 1), seconds.

## physics.config.ts

| Key                                     | Value              | Notes                                                                    |
| --------------------------------------- | ------------------ | ------------------------------------------------------------------------ |
| TICK_RATE                               | 60                 | fixed simulation rate                                                    |
| MAX_STEPS_PER_FRAME                     | 5                  | below 12 fps the game slows rather than skipping physics                 |
| BASE_RADIUS                             | 26                 | fighter radius                                                           |
| GROUND_DAMPING / ICE_DAMPING            | 3.0 / 1.8          | exponential velocity decay per second                                    |
| ICE_ACCEL_FACTOR                        | 0.5                | traction on ice                                                          |
| OVERSPEED_DAMPING                       | 2.2                | extra decay above max running speed (knockback flights)                  |
| MAX_VELOCITY                            | 1000               | hard cap (16.7 u/tick < radius → no tunnelling)                          |
| MAX_KNOCKBACK                           | 900                | cap on velocity added by one bonus hit                                   |
| RESTITUTION                             | 0.5                | fighter–fighter                                                          |
| KNOCKBACK_BONUS                         | 0.28               | × attacker approach speed × multipliers × mass factor × (1 − resistance) |
| MIN_BONK_SPEED                          | 60                 | gentle touches give no bonus                                             |
| PAIR_HIT_COOLDOWN                       | 0.18               | same pair can't get bonus knockback twice                                |
| HIT_STUN / HIT_STUN_CONTROL             | 0.3 / 0.25         | reduced steering after a hit                                             |
| KO_CREDIT_WINDOW                        | 4                  | seconds                                                                  |
| FALL_TIME                               | 0.6                | animation only                                                           |
| DASH_DURATION / COOLDOWN                | 0.18 / 2.0         | per brief                                                                |
| DASH_SPEED_MULTIPLIER / KNOCKBACK       | 2.5 / 1.8          | per brief                                                                |
| BUMPER_RESTITUTION / KICK               | 0.8 / 260          | Space Station bumpers                                                    |
| LOW_GRAVITY damping / accel / knockback | ×0.6 / ×0.6 / ×1.1 |                                                                          |

## game.config.ts

| Key                                          | Value                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| DEFAULT_DURATION                             | 90 (options 30/60/90/120)                                                                       |
| COUNTDOWN_SECONDS                            | 3                                                                                               |
| BOT_OPENING_GRACE                            | 3                                                                                               |
| SUDDEN_DEATH_DURATION                        | 20                                                                                              |
| SHRINK_SCHEDULE                              | 100 % → 82 % → 64 % → 42 % at 20/40/60/90 of 90                                                 |
| SHRINK_SPEED_FACTOR                          | slow 0.6 · normal 1 · fast 1.4                                                                  |
| TILE_WARNING_TIME / SHRINK_ANNOUNCE_TIME     | 3 / 3                                                                                           |
| ITEM_SPAWN_INTERVAL / FIRST / MAX / LIFETIME | 5.5 / 3 / 3 / 10                                                                                |
| VIEW_WIDTH × VIEW_HEIGHT                     | 920 × 820 (always fully visible)                                                                |
| MAX_DEVICE_PIXEL_RATIO                       | 2                                                                                               |
| HUD_UPDATE_HZ                                | 12                                                                                              |
| PROGRESSION                                  | XP base 20, +15/KO, +6/place, +50 win, coins 20 %, skin 120 coins, level n needs 100+40(n−1) XP |

Bot difficulty profiles: see the table in [GAME_DESIGN.md](GAME_DESIGN.md#bot-ai).

## characters.config.ts

| Character  | Speed | Accel | Mass | Resist | Dash power | Skill cd / dur               |
| ---------- | ----- | ----- | ---- | ------ | ---------- | ---------------------------- |
| Panda      | 238   | 1250  | 1.30 | 0.12   | 1.00       | 9 / 3                        |
| Bunny      | 290   | 1650  | 0.85 | 0      | 1.10       | 7 / 4                        |
| Turtle     | 222   | 1150  | 1.25 | 0.22   | 0.92       | 10 / 2.5                     |
| Penguin    | 255   | 1350  | 1.05 | 0.08   | 1.00       | 8 / 4 (ice sensitivity 0.55) |
| Fox        | 285   | 1700  | 0.85 | 0      | 1.00       | 6 / 0.25                     |
| Frog       | 265   | 1450  | 0.95 | 0.04   | 1.00       | 7 / 0.7                      |
| Robo Cat   | 250   | 1350  | 1.10 | 0.08   | 1.00       | 9 / 1.2                      |
| Ghost Bear | 262   | 1400  | 1.00 | 0.04   | 0.95       | 9 / 2                        |

Skill tuning (`SKILLS`) and item tuning (`ITEM_TUNING`, `ITEMS` weights/durations) are listed in [GAME_DESIGN.md](GAME_DESIGN.md).
A unit test enforces that no character is both faster and heavier than average.

## Balance check

`npm run sim` runs 6 bot-only matches per map (mixed Normal/Hard/Expert). For tuning, the same setup was run with
48 matches per map (seeds 1001–1048), before and after the 1.0.2 platform fix (2026-12-02):

| Map              | Avg match length  | KOs credited  | Self-eliminations          |
| ---------------- | ----------------- | ------------- | -------------------------- |
| Grass Island     | 88.0 s            | 304           | 32 (10 %)                  |
| Frozen Lake      | 37.2 s            | 326           | 10 (3 %)                   |
| Lava Arena       | 72.6 s            | 311           | 24 (7 %)                   |
| Space Station    | 51.1 s            | 328           | 8 (2 %)                    |
| Moving Platforms | 89.2 s (was 58.1) | 263 (was 195) | 73 — 22 % (was 141 — 42 %) |

The first four maps are bit-for-bit unchanged by the fix. On Moving Platforms most remaining self-eliminations are
bots retreating off a platform late in the match; a "check the walk across the gap first" rule was tried and only
gained 1 point, so it was not kept.

**What the 1.0.2 fix changed (Moving Platforms only):** two thirds of the self-eliminations happened _during the
bot's own dash_ along a path it had checked. Causes: (1) on the dash tick, the anti-slide steering bent the dash away
from the checked direction — on platforms that bend led into gaps, so a checked dash is now never bent there (on solid
islands the bend points back toward the middle and measurably saves bots, so it stays); (2) path samples every 28 px
could skip a narrow gap — platform maps now sample every 12 px; (3) platforms were checked where they are now —
`ArenaManager.isThreatenedAt` checks where they will be when the bot arrives. A post-dash "hard brake" was also
tested and removed: it made no difference on platforms and slightly hurt the other maps.

Bot-only matches are more aggressive than matches with a human. Frozen Lake / Space are the fastest maps.
