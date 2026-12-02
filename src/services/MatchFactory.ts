import { CHARACTER_IDS } from '../config/characters.config';
import { GAME } from '../config/game.config';
import { MAP_IDS } from '../config/maps.config';
import type { MatchConfig, ParticipantConfig } from '../networking/protocol';
import {
  DEFAULT_MODIFIERS,
  type CharacterId,
  type Difficulty,
  type MapId,
  type RuleModifiers,
  type ShrinkSpeed,
} from '../types/game';
import { hashString, Rng } from '../utils/rng';

export const BOT_NAMES = [
  'Mochi',
  'Boba',
  'Taro',
  'Dumpling',
  'Pudding',
  'Sesame',
  'Kiwi',
  'Biscuit',
  'Noodle',
  'Waffle',
  'Pickle',
  'Sprout',
  'Maple',
  'Peanut',
] as const;

export interface HumanSetup {
  name: string;
  characterId: CharacterId;
  skin: number;
}

export interface CustomOptions {
  botCount: number;
  difficulty: Difficulty;
  mapId: MapId | 'random';
  duration: number;
  itemsEnabled: boolean;
  shrinkSpeed: ShrinkSpeed;
}

export const DEFAULT_CUSTOM: CustomOptions = {
  botCount: 7,
  difficulty: 'normal',
  mapId: 'random',
  duration: GAME.DEFAULT_DURATION,
  itemsEnabled: true,
  shrinkSpeed: 'normal',
};

function makeBots(
  rng: Rng,
  count: number,
  difficulty: Difficulty,
  exclude: CharacterId,
): ParticipantConfig[] {
  const names = rng.shuffle([...BOT_NAMES]);
  // Every character except the human's appears once before any repeats.
  const pool = rng.shuffle(CHARACTER_IDS.filter((c) => c !== exclude));
  const bots: ParticipantConfig[] = [];
  for (let i = 0; i < count; i++) {
    bots.push({
      id: `bot-${i + 1}`,
      name: names[i % names.length] as string,
      characterId: pool[i % pool.length] as CharacterId,
      skin: 0,
      isHuman: false,
      difficulty,
    });
  }
  return bots;
}

function newMatchId(seed: number): string {
  return `m-${seed.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function buildMatch(opts: {
  mode: MatchConfig['mode'];
  human: HumanSetup;
  custom: CustomOptions;
  seed?: number;
  modifiers?: RuleModifiers;
}): MatchConfig {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = new Rng(seed);
  const c = opts.custom;
  const mapId = c.mapId === 'random' ? rng.pick(MAP_IDS) : c.mapId;
  const botCount = Math.max(GAME.MIN_BOTS, Math.min(GAME.MAX_BOTS, Math.round(c.botCount)));
  const human: ParticipantConfig = {
    id: 'p1',
    name: opts.human.name,
    characterId: opts.human.characterId,
    skin: opts.human.skin,
    isHuman: true,
    difficulty: c.difficulty,
  };
  return {
    matchId: newMatchId(seed),
    mode: opts.mode,
    seed,
    mapId,
    duration: c.duration,
    itemsEnabled: c.itemsEnabled,
    shrinkSpeed: c.shrinkSpeed,
    modifiers: opts.modifiers ?? { ...DEFAULT_MODIFIERS },
    participants: [human, ...makeBots(rng, botCount, c.difficulty, human.characterId)],
  };
}

export function quickBattle(human: HumanSetup, difficulty: Difficulty): MatchConfig {
  return buildMatch({ mode: 'quick', human, custom: { ...DEFAULT_CUSTOM, difficulty } });
}

// ------------------------------------------------------------- Daily Challenge

export type DailyRule = 'icy' | 'heavyHitters' | 'itemRain' | 'moonwalk' | 'classic';

export interface DailyChallenge {
  dateKey: string;
  seed: number;
  mapId: MapId;
  characterId: CharacterId;
  difficulty: Difficulty;
  rule: DailyRule;
  modifiers: RuleModifiers;
  duration: number;
}

/** Local calendar date as YYYY-MM-DD. */
export function dateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Same date → same challenge on every device (local only; no global leaderboard). */
export function dailyChallenge(key: string = dateKey()): DailyChallenge {
  const seed = hashString(`bump-royale-daily:${key}`);
  const rng = new Rng(seed);
  const rule = rng.pick<DailyRule>(['icy', 'heavyHitters', 'itemRain', 'moonwalk', 'classic']);
  const modifiers: RuleModifiers = { ...DEFAULT_MODIFIERS };
  if (rule === 'icy') modifiers.allIce = true;
  if (rule === 'heavyHitters') modifiers.knockbackMultiplier = 1.4;
  if (rule === 'itemRain') modifiers.itemSpawnMultiplier = 2.5;
  if (rule === 'moonwalk') modifiers.lowGravityAlways = true;
  return {
    dateKey: key,
    seed,
    mapId: rng.pick(MAP_IDS),
    characterId: rng.pick(CHARACTER_IDS),
    difficulty: rng.pick<Difficulty>(['normal', 'hard', 'hard', 'expert']),
    rule,
    modifiers,
    duration: 90,
  };
}

export function dailyMatch(human: Omit<HumanSetup, 'characterId'>, ch: DailyChallenge): MatchConfig {
  return buildMatch({
    mode: 'daily',
    human: { ...human, characterId: ch.characterId },
    custom: {
      botCount: 7,
      difficulty: ch.difficulty,
      mapId: ch.mapId,
      duration: ch.duration,
      itemsEnabled: true,
      shrinkSpeed: 'normal',
    },
    seed: ch.seed,
    modifiers: ch.modifiers,
  });
}
