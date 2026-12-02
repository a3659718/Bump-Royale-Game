import type { Difficulty, ShrinkSpeed } from '../types/game';

export const GAME = {
  DEFAULT_PARTICIPANTS: 8,
  MIN_BOTS: 1,
  MAX_BOTS: 7,
  DEFAULT_DURATION: 90,
  DURATION_OPTIONS: [30, 60, 90, 120] as const,
  COUNTDOWN_SECONDS: 3,
  /** Seconds after GO! during which bots only reposition (fair start for humans). */
  BOT_OPENING_GRACE: 3,
  /** Sudden death shrinks the arena to nothing over this many seconds (guarantees an end). */
  SUDDEN_DEATH_DURATION: 20,

  /**
   * Shrink schedule as fractions of match duration → target radius fraction of the
   * map's full radius. With a 90 s match: 0–20 full, 20–40 → 0.82, 40–60 → 0.64, 60–90 → 0.42.
   */
  SHRINK_SCHEDULE: [
    { start: 0 / 90, end: 20 / 90, from: 1.0, to: 1.0 },
    { start: 20 / 90, end: 40 / 90, from: 1.0, to: 0.82 },
    { start: 40 / 90, end: 60 / 90, from: 0.82, to: 0.64 },
    { start: 60 / 90, end: 90 / 90, from: 0.64, to: 0.42 },
  ],
  SHRINK_SPEED_FACTOR: { slow: 0.6, normal: 1, fast: 1.4 } satisfies Record<ShrinkSpeed, number>,
  /** Tiles flash this many seconds before they drop. */
  TILE_WARNING_TIME: 3,
  /** HUD warns this many seconds before each shrink phase starts. */
  SHRINK_ANNOUNCE_TIME: 3,

  ITEM_SPAWN_INTERVAL: 5.5,
  ITEM_FIRST_SPAWN: 3,
  ITEM_MAX_ON_FIELD: 3,
  ITEM_LIFETIME: 10,
  ITEM_PICKUP_RADIUS: 30,

  /** Simultaneous-elimination tolerance: eliminations within the same tick tie. */
  RESULT_FAST_FORWARD_MAX_TICKS: 60 * 60 * 4,

  /** Fixed logical view box (world units) that must always be fully visible – same on every device. */
  VIEW_WIDTH: 920,
  VIEW_HEIGHT: 820,
  MAX_DEVICE_PIXEL_RATIO: 2,
  HUD_UPDATE_HZ: 12,
} as const;

export interface DifficultyProfile {
  /** Seconds between bot decisions (reaction time). */
  reaction: number;
  /** Random aim error in radians. */
  aimNoise: number;
  /** 0..1 – willingness to attack. */
  aggression: number;
  /** Probability per decision to make a deliberate mistake. */
  mistakeChance: number;
  /** Seconds of target motion prediction. */
  predict: number;
  /** Whether the bot uses its skill tactically (vs. randomly). */
  smartSkills: boolean;
  /** Edge caution distance in world units. */
  edgeCaution: number;
  /** Utility for picking up items. */
  itemInterest: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyProfile> = {
  easy: {
    reaction: 0.45,
    aimNoise: 0.45,
    aggression: 0.35,
    mistakeChance: 0.12,
    predict: 0,
    smartSkills: false,
    edgeCaution: 70,
    itemInterest: 0.2,
  },
  normal: {
    reaction: 0.25,
    aimNoise: 0.22,
    aggression: 0.6,
    mistakeChance: 0.05,
    predict: 0.1,
    smartSkills: false,
    edgeCaution: 85,
    itemInterest: 0.6,
  },
  hard: {
    reaction: 0.14,
    aimNoise: 0.1,
    aggression: 0.75,
    mistakeChance: 0.02,
    predict: 0.25,
    smartSkills: true,
    edgeCaution: 95,
    itemInterest: 0.75,
  },
  expert: {
    reaction: 0.08,
    aimNoise: 0.05,
    aggression: 0.85,
    mistakeChance: 0.005,
    predict: 0.35,
    smartSkills: true,
    edgeCaution: 105,
    itemInterest: 0.85,
  },
};

export const PROGRESSION = {
  XP_BASE: 20,
  XP_PER_KO: 15,
  XP_PER_PLACE_ABOVE_LAST: 6,
  XP_WIN_BONUS: 50,
  COINS_PER_XP: 0.2,
  xpForLevel: (level: number): number => 100 + (level - 1) * 40,
  SKIN_PRICE: 120,
} as const;
