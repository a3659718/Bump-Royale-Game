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

`npm run sim` runs 6 bot-only matches per map (mixed Normal/Hard/Expert). Latest run (2026-12-02):

| Map              | Avg match length | KOs credited | Self-eliminations |
| ---------------- | ---------------- | ------------ | ----------------- |
| Grass Island     | 85.2 s           | 37           | 5                 |
| Frozen Lake      | 39.0 s           | 38           | 4                 |
| Lava Arena       | 72.6 s           | 39           | 3                 |
| Space Station    | 49.7 s           | 41           | 1                 |
| Moving Platforms | 66.4 s           | 27           | 15                |

Bot-only matches are more aggressive than matches with a human. Frozen Lake / Space are the fastest and Moving
Platforms has the most self-eliminations — the main candidates for further tuning.
