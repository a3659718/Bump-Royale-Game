/**
 * Network-ready data contracts. The MVP runs everything locally through
 * LocalGameAdapter, but the simulation only ever consumes `PlayerInput` and
 * produces `GameSnapshot`/`GameEvent`, which is exactly what an authoritative
 * server would exchange with clients later (see docs/ARCHITECTURE.md).
 */
import type {
  CharacterId,
  Difficulty,
  EffectKind,
  FighterAnim,
  GameMode,
  ItemType,
  MapId,
  MatchPhase,
  RuleModifiers,
  ShrinkSpeed,
} from '../types/game';
import type { GameEvent } from '../game/events/events';

export interface PlayerInput {
  /** Monotonic input sequence number (for future server reconciliation). */
  seq: number;
  /** Movement direction, magnitude 0..1. */
  moveX: number;
  moveY: number;
  /** Edge-triggered buttons: true only on the tick they were pressed. */
  dash: boolean;
  skill: boolean;
  item: boolean;
}

export const EMPTY_INPUT: Readonly<PlayerInput> = Object.freeze({
  seq: 0,
  moveX: 0,
  moveY: 0,
  dash: false,
  skill: false,
  item: false,
});

export interface ParticipantConfig {
  id: string;
  name: string;
  characterId: CharacterId;
  skin: number;
  isHuman: boolean;
  difficulty: Difficulty;
}

export interface MatchConfig {
  matchId: string;
  mode: GameMode;
  seed: number;
  mapId: MapId;
  duration: number;
  itemsEnabled: boolean;
  shrinkSpeed: ShrinkSpeed;
  modifiers: RuleModifiers;
  participants: ParticipantConfig[];
  /** Campaign stage id (campaign matches only). */
  campaignStage?: number;
}

export interface PlayerState {
  id: string;
  name: string;
  characterId: CharacterId;
  skin: number;
  isHuman: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  alive: boolean;
  anim: FighterAnim;
  /** 0..1 progress of the falling animation. */
  fall: number;
  airborne: boolean;
  dashCooldown: number;
  dashCooldownMax: number;
  skillCooldown: number;
  skillCooldownMax: number;
  heldItem: ItemType | null;
  effects: { kind: EffectKind; remaining: number; total: number }[];
  knockouts: number;
  placement: number | null;
  botState: string | null;
}

export interface ItemState {
  id: number;
  type: ItemType;
  x: number;
  y: number;
  remaining: number;
}

export interface MatchState {
  phase: MatchPhase;
  tick: number;
  /** Seconds left of regular time (0 during sudden death). */
  timeLeft: number;
  countdown: number;
  aliveCount: number;
  safeRadius: number;
  nextSafeRadius: number;
  lowGravity: boolean;
  shrinkWarning: number | null;
}

export interface GameSnapshot {
  match: MatchState;
  players: PlayerState[];
  items: ItemState[];
}

export type NetworkMessage =
  | { kind: 'join'; config: MatchConfig }
  | { kind: 'input'; playerId: string; input: PlayerInput }
  | { kind: 'snapshot'; snapshot: GameSnapshot }
  | { kind: 'event'; event: GameEvent }
  | { kind: 'ping'; t: number }
  | { kind: 'pong'; t: number };
