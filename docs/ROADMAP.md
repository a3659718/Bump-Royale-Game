# Roadmap

## Phase 1 — Playable MVP ✅

Lobby, character, movement + dash, physics collisions, 7 bots, elimination/victory, touch controls, deployable build.

## Phase 2 — Content Expansion ✅ (shipped together with Phase 1 in v1.0)

8 characters, 5 maps, 9 power-ups, 4 bot difficulties, Custom Battle, Daily Challenge (local), procedural audio and
animations, local progression (XP, coins, skins, titles, achievements).

Follow-ups: sprite-sheet animation pass, more skins.

v1.1 added 4 more maps (Desert Quicksand, Cloud Bounce, Donut Island, Candy Factory — 9 in total) and Japanese /
Korean.

Next content ideas: 🏴‍☠️ Pirate Ship (tilting deck that slides everyone toward one side), a single-player
campaign / challenge ladder (e.g. "win on Donut Island against 3 expert bots", star ratings per stage).

## Phase 3 — Online Multiplayer

- Node/WebSocket server running the existing DOM-free `GameSession` authoritatively.
- `WebSocketGameAdapter` implementing `NetworkAdapter`: sequenced `PlayerInput`, client prediction for the local
  fighter, server reconciliation, interpolation of remote fighters, snapshot sync, latency monitoring, reconnection.
- Matchmaking, private rooms, server-side validation, player accounts, global leaderboard (server-decided results only).

## Phase 4 — Long-Term Growth

Ranked matches, seasons, cosmetic-only shop, team modes (Team Battle, Football, Capture the Flag), map editor,
replays (inputs + seed are already enough to replay a match), spectator mode, tournaments, full PWA.

## Phase 5 — Game Platform

Extract accounts, friends, matchmaking, achievements, progression, cosmetic inventory and leaderboards into shared
services usable by multiple web games.

## Localization

Shipped: English, 繁體中文, 日本語, 한국어. Reserved (`PLANNED_LOCALES`): 简体中文, Español — add a dictionary file
typed as `Record<MessageKey, string>` and register it in `LOCALES` / `DICTS` in `src/i18n/index.ts`.
