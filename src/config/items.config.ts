import type { ItemType } from '../types/game';

export type ItemActivation = 'instant' | 'manual';

export interface ItemDef {
  type: ItemType;
  activation: ItemActivation;
  /** Relative spawn weight (rarity). */
  weight: number;
  /** Effect duration in seconds (0 for one-shot effects). */
  duration: number;
  color: string;
  /** Short glyph used for colour-blind friendly labelling. */
  glyph: string;
}

export const ITEMS: Record<ItemType, ItemDef> = {
  speed: { type: 'speed', activation: 'instant', weight: 14, duration: 5, color: '#ffd23f', glyph: 'S' },
  giant: { type: 'giant', activation: 'instant', weight: 8, duration: 6, color: '#ff6b6b', glyph: 'G' },
  shield: { type: 'shield', activation: 'instant', weight: 10, duration: 4, color: '#4dabf7', glyph: 'D' },
  bomb: { type: 'bomb', activation: 'manual', weight: 9, duration: 0, color: '#495057', glyph: 'B' },
  superDash: {
    type: 'superDash',
    activation: 'instant',
    weight: 11,
    duration: 8,
    color: '#f783ac',
    glyph: 'X',
  },
  iceTrap: { type: 'iceTrap', activation: 'manual', weight: 8, duration: 6, color: '#66d9e8', glyph: 'I' },
  magnet: { type: 'magnet', activation: 'manual', weight: 7, duration: 1.2, color: '#9775fa', glyph: 'M' },
  shrink: { type: 'shrink', activation: 'instant', weight: 8, duration: 6, color: '#69db7c', glyph: 'R' },
  spring: { type: 'spring', activation: 'instant', weight: 10, duration: 8, color: '#ffa94d', glyph: 'P' },
};

export const ITEM_TYPES = Object.keys(ITEMS) as ItemType[];

export const ITEM_TUNING = {
  speed: { speedMultiplier: 1.35, accelMultiplier: 1.3 },
  giant: { radiusMultiplier: 1.45, massMultiplier: 1.7, speedMultiplier: 0.9 },
  shrink: { radiusMultiplier: 0.7, massMultiplier: 0.75, speedMultiplier: 1.18, accelMultiplier: 1.25 },
  shield: { resistance: 0.75, reflect: 0.4 },
  bomb: { radius: 210, impulse: 620 },
  superDash: { dashSpeedMultiplier: 1.35, dashKnockMultiplier: 1.6 },
  iceTrap: { radius: 115 },
  magnet: { radius: 260, pull: 1000 },
  spring: { knockMultiplier: 1.9 },
  /** Hard cap on combined multipliers so buffs never become permanent/absurd. */
  maxSpeedMultiplier: 1.6,
  maxKnockMultiplier: 3.2,
} as const;
