export type CharacterId = 'panda' | 'bunny' | 'turtle' | 'penguin' | 'fox' | 'frog' | 'robocat' | 'ghost';

export type ItemType =
  'speed' | 'giant' | 'shield' | 'bomb' | 'superDash' | 'iceTrap' | 'magnet' | 'shrink' | 'spring';

export type MapId =
  'grass' | 'frozen' | 'lava' | 'space' | 'platforms' | 'desert' | 'clouds' | 'donut' | 'candy' | 'pirate';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type GameMode = 'quick' | 'custom' | 'daily' | 'campaign';

export type ShrinkSpeed = 'slow' | 'normal' | 'fast';

/** Timed status effects a fighter can carry. Each key holds at most one instance (no stacking). */
export type EffectKind =
  | 'speed'
  | 'giant'
  | 'shrink'
  | 'shield'
  | 'superDash'
  | 'spring'
  | 'skill'
  | 'magnetPull'
  | 'phase'
  | 'airborne';

export type FighterAnim =
  'idle' | 'moving' | 'dashing' | 'hit' | 'skill' | 'falling' | 'eliminated' | 'victory';

export type MatchPhase = 'countdown' | 'playing' | 'suddenDeath' | 'ended';

/** Optional rule tweaks used by Daily Challenge / Custom Battle. */
export interface RuleModifiers {
  knockbackMultiplier: number;
  itemSpawnMultiplier: number;
  allIce: boolean;
  lowGravityAlways: boolean;
}

export const DEFAULT_MODIFIERS: RuleModifiers = {
  knockbackMultiplier: 1,
  itemSpawnMultiplier: 1,
  allIce: false,
  lowGravityAlways: false,
};
