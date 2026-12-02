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
48 matches per map (seeds 1001–1048). Latest results (1.1.0, 2026-12-02):

| Map              | Avg match length | KOs credited | Self-eliminations |
| ---------------- | ---------------- | ------------ | ----------------- |
| Grass Island     | 88.0 s           | 304          | 32 (10 %)         |
| Frozen Lake      | 37.2 s           | 326          | 10 (3 %)          |
| Lava Arena       | 72.6 s           | 311          | 24 (7 %)          |
| Space Station    | 51.1 s           | 328          | 8 (2 %)           |
| Moving Platforms | 91.3 s           | 279          | 57 (17 %)         |
| Desert Quicksand | 75.0 s           | 313          | 23 (7 %)          |
| Cloud Bounce     | 39.7 s           | 324          | 12 (4 %)          |
| Donut Island     | 66.4 s           | 302          | 31 (9 %)          |
| Candy Factory    | 75.5 s           | 323          | 13 (4 %)          |
| Pirate Ship      | 61.2 s           | 322          | 14 (4 %)          |

1.3.0 adds the Pirate Ship (the other nine maps are bit-for-bit unchanged). Its tilt was tuned for players, not bots:
at 320 px/s² for 4 s a player standing still in the middle slid right off the deck, so it is now 220 px/s² for 3 s
(an idle player slides ~190 of the 240 px to the edge). Bots walk to the high side during the warning and lean into
the slope; with the tilt switched off the same map averaged 58.2 s / 2 % self-eliminations.

1.1.0 adds four maps; the first five are bit-for-bit identical to 1.0.3 (the new bot logic only switches on
for ring terrain and conveyor belts). Cloud Bounce first measured 32.1 s / 6 % self-eliminations on a r=336 island;
widening it to r=368 and shortening the low-gravity spells (9 s → 8 s, every 16 s → 18 s) gave 39.7 s / 4 %.
On Donut Island bots treat the middle of the ring as "safe" and count the inner hole as an edge when choosing whom
to push; on Candy Factory they lean against the belt they stand on.

Moving Platforms history: 1.0.1 → 141 self-eliminations (42 %), avg 58.1 s; 1.0.2 → 73 (22 %); 1.0.3 → 57 (17 %).
The other four maps are bit-for-bit unchanged by both fixes.

About a third of what is left on Moving Platforms is Sudden Death doing its job (the arena shrinks to nothing and
the last bots fall together — a draw by the rules). The rest is spread over crowding at the island edge and
collisions; no single cause remains.

**What the 1.0.3 fix changed:** bots walked off the inner edge of a platform into the gap next to the island. The
bot's "never step onto unsafe ground" guard checked a single point ~45–60 px ahead; when the gap was narrower than
that, the point landed on the island across the gap and read as safe. On platform maps the guard now checks the
whole stretch every 12 px (platform-origin falls during normal play roughly halved). Tried and dropped: "only retreat
across a gap if the walk is possible, otherwise stay on the platform" — bots then rode platforms outward in Sudden
Death and fell more (133 vs 111 self-eliminations in 96 matches).

**What the 1.0.2 fix changed (Moving Platforms only):** two thirds of the self-eliminations happened _during the
bot's own dash_ along a path it had checked. Causes: (1) on the dash tick, the anti-slide steering bent the dash away
from the checked direction — on platforms that bend led into gaps, so a checked dash is now never bent there (on solid
islands the bend points back toward the middle and measurably saves bots, so it stays); (2) path samples every 28 px
could skip a narrow gap — platform maps now sample every 12 px; (3) platforms were checked where they are now —
`ArenaManager.isThreatenedAt` checks where they will be when the bot arrives. A post-dash "hard brake" was also
tested and removed: it made no difference on platforms and slightly hurt the other maps.

Bot-only matches are more aggressive than matches with a human. Frozen Lake / Space are the fastest maps.
