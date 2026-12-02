import type { CharacterId, ItemType, MapId } from '../../types/game';

export interface Point {
  x: number;
  y: number;
}

/** Strongly typed payloads for every gameplay event. */
export interface GameEventMap {
  GAME_STARTED: { matchId: string; mapId: MapId; seed: number; fighterCount: number };
  GAME_PAUSED: { tick: number };
  GAME_RESUMED: { tick: number };
  GAME_ENDED: { matchId: string; winnerIds: string[]; draw: boolean; tick: number };
  COUNTDOWN_TICK: { secondsLeft: number };
  PLAYING_STARTED: { tick: number };
  SUDDEN_DEATH_STARTED: { tick: number };
  PLAYER_SPAWNED: { id: string; characterId: CharacterId; x: number; y: number; isHuman: boolean };
  PLAYER_DASHED: { id: string; x: number; y: number; dirX: number; dirY: number; empowered: boolean };
  PLAYER_COLLIDED: { aId: string; bId: string; x: number; y: number; intensity: number };
  PLAYER_HIT: { attackerId: string; targetId: string; knockback: number; x: number; y: number };
  PLAYER_FALLING: { id: string; x: number; y: number; cause: 'edge' | 'hole' | 'lava' };
  PLAYER_ELIMINATED: {
    id: string;
    byId: string | null;
    placement: number;
    tick: number;
    cause: 'edge' | 'hole' | 'lava';
    remaining: number;
  };
  SKILL_ACTIVATED: { id: string; characterId: CharacterId; x: number; y: number };
  ITEM_SPAWNED: { itemId: number; type: ItemType; x: number; y: number };
  ITEM_COLLECTED: { itemId: number; type: ItemType; byId: string; x: number; y: number };
  ITEM_USED: { type: ItemType; byId: string; x: number; y: number };
  ITEM_EXPIRED: { itemId: number };
  ARENA_SHRINK_WARNING: { phase: number; startsIn: number };
  ARENA_SHRINK_STARTED: { phase: number; targetRadius: number };
  HAZARD_WARNING: { kind: string; x: number; y: number; radius: number; inSeconds: number };
  HAZARD_ACTIVATED: { kind: string; x: number; y: number; radius: number };
  TILE_DROPPED: { x: number; y: number };
  SCORE_UPDATED: { id: string; knockouts: number };
  ACHIEVEMENT_UNLOCKED: { achievementId: string };
}

export type GameEventType = keyof GameEventMap;

export type GameEvent = {
  [K in GameEventType]: { type: K; payload: GameEventMap[K] };
}[GameEventType];
