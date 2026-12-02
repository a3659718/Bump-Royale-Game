# Game Design

## Core loop

```mermaid
flowchart LR
  Menu[Lobby] --> Pick[Pick character] --> Count[3-2-1 countdown] --> Brawl[Bump · dash · items · skills]
  Brawl --> Shrink[Arena shrinks] --> SD[Sudden Death] --> Result[Results · XP · coins · achievements]
  Brawl --> Result
  Result -->|R / Play Again| Count
  Result --> Menu
```

- 1 human + up to 7 bots (default 8 participants), 90 s default (30/60/90/120 in Custom), fair spawns on a ring.
- Goal: push others off solid ground; be the last one standing.
- Bots spend the first 3 s after GO! repositioning (no attacks) so nobody is knocked out before they can react.

## Rules

| Rule         | Implementation                                                                                             |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| Elimination  | Leaving solid ground (edge, hole, lava, shrunk tile) eliminates on that tick; a 0.6 s fall animation plays |
| KO credit    | Last fighter who hit you within 4 s (bonus knockback, bomb) gets the KO; otherwise self-elimination        |
| Placement    | Eliminated fighters get `aliveBefore − batchSize + 1`; same-tick eliminations share a place                |
| Win          | Match ends when ≤ 1 fighter is standing; the survivor is #1                                                |
| Draw         | If the last fighters fall on the same tick they all share #1 and the result is a draw                      |
| Sudden Death | After the timer the arena shrinks to zero over 20 s — a result is guaranteed                               |
| Airborne     | Jump Frog's hop ignores ground checks and collisions — landing over a hole still eliminates                |

## Shrink schedule (90 s match, scaled to other lengths)

| Time    | Safe radius                  |
| ------- | ---------------------------- |
| 0–20 s  | 100 %                        |
| 20–40 s | → 82 %                       |
| 40–60 s | → 64 %                       |
| 60–90 s | → 42 %                       |
| 90 s +  | Sudden Death → 0 % over 20 s |

Warnings: HUD countdown 3 s before each phase, warning sound, tiles about to drop flash red with hatching,
dashed red circle marks the upcoming boundary. Slow/Fast shrink in Custom Battle scales the amount.

## Characters

| Character     | Skill                                                                     | Strength              | Weakness                |
| ------------- | ------------------------------------------------------------------------- | --------------------- | ----------------------- |
| Bumpy Panda   | Iron Belly: ×1.8 mass, +0.35 resistance, slower (3 s / 9 s cd)            | Hard to move          | Slow                    |
| Turbo Bunny   | Turbo Charge: next dash ×1.45 speed, ×1.5 knockback                       | Fastest, burst damage | Lightest                |
| Shield Turtle | Shell Up: 0.8 resistance + reflects attackers, slow (2.5 s / 10 s)        | Tankiest              | Slowest                 |
| Frost Penguin | Ice Grip: ignore ice, extra traction (4 s / 8 s); passive: less ice slide | Ice maps              | Average elsewhere       |
| Sneaky Fox    | Blink: instant 115-unit dodge, 0.25 s intangible (6 s cd)                 | Escapes               | Light                   |
| Jump Frog     | Hop: 0.7 s airborne over holes and bumps (7 s cd)                         | Hazard dodging        | Must land on ground     |
| Robo Cat      | Magnet Paw: pulls fighters within 240 for 1.2 s (9 s cd)                  | Sets up combos        | Pulls threats in too    |
| Ghost Bear    | Phase: pass through fighters for 2 s (9 s cd)                             | Untouchable briefly   | Can't push while phased |

Animations: idle bob, moving squash, dash stretch + trail, hit flash, skill ring, falling shrink/spin, eliminated hide, victory bounce.

## Power-ups

Spawn every 5.5 s (max 3, 10 s lifetime, blink in last 2 s) on solid, unthreatened static ground inside the future safe zone.
Solid glow ring = instant, dashed ring = press Item.

| Item          | Type                | Effect                                                  |
| ------------- | ------------------- | ------------------------------------------------------- |
| Speed Boost   | instant 5 s         | ×1.35 speed                                             |
| Giant Mode    | instant 6 s         | ×1.45 size, ×1.7 mass, slightly slower (cancels Shrink) |
| Shield        | instant 4 s         | 0.75 resistance, reflects 40 %                          |
| Super Dash    | instant, 8 s window | next dash ×1.35 speed, ×1.6 knockback                   |
| Bounce Spring | instant, 8 s window | next bump ×1.9 knockback                                |
| Shrink        | instant 6 s         | ×0.7 size, lighter, faster (cancels Giant)              |
| Bomb          | manual              | radial blast (210 radius)                               |
| Ice Trap      | manual              | 115-radius ice zone for 6 s                             |
| Magnet        | manual              | pull fighters within 260 for 1.2 s                      |

No stacking: re-collecting refreshes the timer; combined speed ×1.6 cap, knockback ×3.2 cap. Holding a second manual item replaces the first.

## Maps

| Map              | Terrain                                     | Hazards                                                                                                                              |
| ---------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Grass Island     | circle r=352                                | none (beginner)                                                                                                                      |
| Frozen Lake      | superellipse 400×345, all ice               | crack clusters every 5 s from 15 s (2.5 s warning, permanent)                                                                        |
| Lava Arena       | circle r=340, lava void                     | lava bursts (r=64) every 5 s from 10 s, 2 s warning, 3.5 s active; faster shrink                                                     |
| Space Station    | octagon 736×608                             | 2 rotating bumpers, low gravity 7 s every 22 s (2.5 s warning), vanishing panels every 11 s                                          |
| Moving Platforms | island r=150 + 4 orbiting 192×160 platforms | platforms drift inward as the arena shrinks, sliding log, timed wind zone                                                            |
| Desert Quicksand | superellipse 780×660                        | quicksand pits (r=56) every 6 s from 12 s, 2.5 s warning, 4.5 s open; sandstorm band (4 s on / 11 s off) from 20 s                   |
| Cloud Bounce     | circle r=368                                | low gravity 8 s every 18 s, 4 orbiting bumpers, vanishing cloud patches (r=40) every 4 s                                             |
| Donut Island     | ring r=112…384 (hole in the middle)         | none; slower shrink (×0.75). Bots rest on the middle of the ring, never in the centre                                                |
| Candy Factory    | rounded square 736×704                      | 4 pinwheel conveyor belts (120 px/s, reverse every 14 s after a 2.5 s red flash), sliding lollipop                                   |
| Pirate Ship      | superellipse 864×480 (long deck)            | tilting deck from 12 s: every 12 s it tips for 3 s (220 px/s² toward ±y, alternating sides) after a 2.5 s warning; 2 rolling barrels |

## Bot AI

```mermaid
flowchart TD
  T[Every tick] --> Edge[Edge/hazard repulsion<br/>12 probes · every 3rd tick]
  Edge --> Guard{Next step unsafe?}
  Guard -->|yes| Back[Steer back]
  Guard -->|no| Move[Follow target point / direction]
  D[Every reaction interval] --> Grace{first 3 s?}
  Grace -->|yes| Wander[Reposition]
  Grace -->|no| Mistake{mistake roll}
  Mistake -->|yes| Rand[Random wander / dash easy]
  Mistake -->|no| Score[Utility scores]
  Score --> R[Retreat: edge danger, outside future zone]
  Score --> H[Avoid hazard: tile threatened]
  Score --> E[Evade: dash incoming → sidestep + defensive skill]
  Score --> Col[Collect item]
  Score --> A[Chase / Attack / Survival:<br/>target near edge, get behind it,<br/>dash if aligned and path safe]
  Score --> W[Wander]
```

| Difficulty | Reaction | Aim error | Aggression | Mistakes | Prediction | Smart skills                   |
| ---------- | -------- | --------- | ---------- | -------- | ---------- | ------------------------------ |
| Easy       | 0.45 s   | ±0.45 rad | 0.35       | 12 %     | –          | no                             |
| Normal     | 0.25 s   | ±0.22     | 0.6        | 5 %      | 0.1 s      | no                             |
| Hard       | 0.14 s   | ±0.10     | 0.75       | 2 %      | 0.25 s     | yes                            |
| Expert     | 0.08 s   | ±0.05     | 0.85       | 0.5 %    | 0.35 s     | yes, focuses dangerous players |

Bots only read what is visible on screen (positions, velocities, visible states) and their own cooldowns; they
emit the same `PlayerInput` as a human and obey all cooldowns.

## Progression (local, cosmetic)

XP = 20 + 15/KO + 6 per place above last + 50 for a win; coins = 20 % of XP. Coins unlock the "Sunny" alt skin
(120 coins) per character — no stat changes, no real money, no gacha. Achievements: First Victory, Triple Knockout,
Last Second Survivor (win in Sudden Death), Ice Master (win on Frozen Lake), No Dash Victory, Power-up Collector
(5 items in a match), Bump Veteran (10 matches). Titles unlock from stats.

## Daily Challenge

Seed = hash of the local date. Picks map, a fixed character, bot difficulty and one rule: Ice Age (all ice),
Heavy Hitters (+40 % knockback), Item Rain (×2.5 item spawns), Moonwalk (permanent low gravity) or Classic.
Best placement/KOs and attempts are stored locally only.

## Island Tour (campaign)

12 fixed stages (`src/config/campaign.config.ts`), each a normal match with a fixed seed, map, bot count,
difficulty and sometimes a rule (Item Rain on stage 6, Heavy Hitters on the Pirate Ship in stage 11). The player uses their own character.
Stars are three goals of one match: ★ finish at `goalPlace` or better (clears the stage, unlocks the next),
★★ clear it with at least `koGoal` knock-outs, ★★★ win outright (draws don't count). The best stars per stage are
kept; every star earned for the first time pays +15 coins. Clearing stage 12 (win on Donut Island vs 7 Expert bots)
unlocks the _Island Hero_ achievement.

Tuning: a Hard bot playing in the human's seat (24 seeds per stage) clears stages 1–10 about 40–70 % of the time,
stage 11 about 40 % and the finale about 17 % — a proxy for the difficulty curve, not real human win rates.

## Not yet available (shown as "Coming later" in the lobby)

Online Multiplayer, Private Room, Team Battle, Football, Capture the Flag, Ranked, Tournament, Boss Battle, Spectator Mode.
