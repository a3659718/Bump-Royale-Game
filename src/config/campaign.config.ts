import { DEFAULT_MODIFIERS, type Difficulty, type MapId, type RuleModifiers } from '../types/game';

/**
 * Campaign ("Island Tour"): a fixed ladder of stages. Each stage is a normal match against bots
 * with fixed settings; the player uses their own selected character.
 *
 * Stars:  ★ finish in the top `goalPlace` (this clears the stage and unlocks the next one)
 *         ★★ clear it AND score at least `koGoal` knockouts
 *         ★★★ win the match outright (a draw does not count)
 * Stars are independent goals of one match; the best result per stage is kept.
 */
export interface CampaignStage {
  id: number;
  mapId: MapId;
  bots: number;
  difficulty: Difficulty;
  /** Finish at this place or better to clear the stage. */
  goalPlace: number;
  /** Knock-outs needed for the second star. */
  koGoal: number;
  duration: number;
  modifiers: RuleModifiers;
  /** Fixed seed: the same stage always starts the same way (spawns, bot names, item rolls). */
  seed: number;
}

const mods = (m: Partial<RuleModifiers> = {}): RuleModifiers => ({ ...DEFAULT_MODIFIERS, ...m });

export const CAMPAIGN_STAGES: readonly CampaignStage[] = [
  {
    id: 1,
    mapId: 'grass',
    bots: 3,
    difficulty: 'easy',
    goalPlace: 2,
    koGoal: 1,
    duration: 90,
    modifiers: mods(),
    seed: 101,
  },
  {
    id: 2,
    mapId: 'grass',
    bots: 5,
    difficulty: 'easy',
    goalPlace: 3,
    koGoal: 1,
    duration: 90,
    modifiers: mods(),
    seed: 102,
  },
  {
    id: 3,
    mapId: 'frozen',
    bots: 5,
    difficulty: 'normal',
    goalPlace: 3,
    koGoal: 2,
    duration: 90,
    modifiers: mods(),
    seed: 103,
  },
  {
    id: 4,
    mapId: 'desert',
    bots: 5,
    difficulty: 'normal',
    goalPlace: 3,
    koGoal: 1,
    duration: 90,
    modifiers: mods(),
    seed: 104,
  },
  {
    id: 5,
    mapId: 'candy',
    bots: 7,
    difficulty: 'normal',
    goalPlace: 4,
    koGoal: 2,
    duration: 90,
    modifiers: mods(),
    seed: 105,
  },
  {
    id: 6,
    mapId: 'clouds',
    bots: 7,
    difficulty: 'normal',
    goalPlace: 3,
    koGoal: 2,
    duration: 90,
    modifiers: mods({ itemSpawnMultiplier: 2 }),
    seed: 106,
  },
  {
    id: 7,
    mapId: 'lava',
    bots: 7,
    difficulty: 'hard',
    goalPlace: 4,
    koGoal: 2,
    duration: 90,
    modifiers: mods(),
    seed: 107,
  },
  {
    id: 8,
    mapId: 'donut',
    bots: 7,
    difficulty: 'hard',
    goalPlace: 3,
    koGoal: 2,
    duration: 90,
    modifiers: mods(),
    seed: 108,
  },
  {
    id: 9,
    mapId: 'space',
    bots: 7,
    difficulty: 'hard',
    goalPlace: 3,
    koGoal: 2,
    duration: 90,
    modifiers: mods(),
    seed: 109,
  },
  {
    id: 10,
    mapId: 'platforms',
    bots: 7,
    difficulty: 'hard',
    goalPlace: 4,
    koGoal: 2,
    duration: 120,
    modifiers: mods(),
    seed: 110,
  },
  {
    id: 11,
    mapId: 'pirate',
    bots: 7,
    difficulty: 'expert',
    goalPlace: 3,
    koGoal: 2,
    duration: 90,
    modifiers: mods({ knockbackMultiplier: 1.4 }),
    seed: 111,
  },
  {
    id: 12,
    mapId: 'donut',
    bots: 7,
    difficulty: 'expert',
    goalPlace: 1,
    koGoal: 3,
    duration: 120,
    modifiers: mods(),
    seed: 112,
  },
];

/** Bonus coins for every star earned for the first time. */
export const CAMPAIGN_COINS_PER_NEW_STAR = 15;
