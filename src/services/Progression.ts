import { PROGRESSION } from '../config/game.config';
import type { MatchResult, Standing } from '../game/systems/ScoreManager';
import { ScoreManager } from '../game/systems/ScoreManager';
import type { MessageKey } from '../i18n';
import type { SaveData } from '../storage/schema';
import type { MapId } from '../types/game';

export interface AchievementDef {
  id: string;
  nameKey: MessageKey;
  descKey: MessageKey;
  check: (ctx: AchievementContext) => boolean;
}

export interface AchievementContext {
  me: Standing;
  result: MatchResult;
  mapId: MapId;
  stats: SaveData['stats'];
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'firstVictory',
    nameKey: 'ach.firstVictory',
    descKey: 'ach.firstVictory.desc',
    check: (c) => c.me.placement === 1,
  },
  {
    id: 'tripleKo',
    nameKey: 'ach.tripleKo',
    descKey: 'ach.tripleKo.desc',
    check: (c) => c.me.knockouts >= 3,
  },
  {
    id: 'lastSecond',
    nameKey: 'ach.lastSecond',
    descKey: 'ach.lastSecond.desc',
    check: (c) => c.me.placement === 1 && c.result.endedInSuddenDeath,
  },
  {
    id: 'iceMaster',
    nameKey: 'ach.iceMaster',
    descKey: 'ach.iceMaster.desc',
    check: (c) => c.me.placement === 1 && c.mapId === 'frozen',
  },
  {
    id: 'noDash',
    nameKey: 'ach.noDash',
    descKey: 'ach.noDash.desc',
    check: (c) => c.me.placement === 1 && c.me.dashCount === 0,
  },
  {
    id: 'collector',
    nameKey: 'ach.collector',
    descKey: 'ach.collector.desc',
    check: (c) => c.me.itemsCollected >= 5,
  },
  { id: 'veteran', nameKey: 'ach.veteran', descKey: 'ach.veteran.desc', check: (c) => c.stats.matches >= 10 },
  // Awarded by applyCampaignResult when the last campaign stage is cleared.
  { id: 'islandHero', nameKey: 'ach.islandHero', descKey: 'ach.islandHero.desc', check: () => false },
];

export const TITLES: { id: string; key: MessageKey; unlocked: (s: SaveData, level: number) => boolean }[] = [
  { id: 'rookie', key: 'title.rookie', unlocked: () => true },
  { id: 'brawler', key: 'title.brawler', unlocked: (s) => s.stats.knockouts >= 10 },
  { id: 'iceMaster', key: 'title.iceMaster', unlocked: (s) => !!s.achievements.iceMaster },
  { id: 'champion', key: 'title.champion', unlocked: (s) => s.stats.wins >= 5 },
  { id: 'legend', key: 'title.legend', unlocked: (_s, level) => level >= 10 },
];

export function levelFromXp(totalXp: number): { level: number; into: number; need: number } {
  let level = 1;
  let xp = Math.max(0, totalXp);
  while (xp >= PROGRESSION.xpForLevel(level) && level < 99) {
    xp -= PROGRESSION.xpForLevel(level);
    level++;
  }
  return { level, into: xp, need: PROGRESSION.xpForLevel(level) };
}

export interface MatchRewards {
  xp: number;
  coins: number;
  levelBefore: number;
  levelAfter: number;
  newAchievements: string[];
  personalBest: boolean;
}

/** Apply a finished match to the save data (pure: returns rewards, mutates `save`). */
export function applyMatchResult(
  save: SaveData,
  result: MatchResult,
  humanId: string,
  mapId: MapId,
  daily: { dateKey: string } | null,
): MatchRewards | null {
  const me = result.standings.find((s) => s.id === humanId);
  if (!me) return null;
  const levelBefore = levelFromXp(save.profile.totalXp).level;
  const { xp, coins } = ScoreManager.rewards(me, result.standings.length);

  const st = save.stats;
  const personalBest =
    st.matches > 0 &&
    (me.knockouts > st.bestKos || (st.bestPlacement !== null && me.placement < st.bestPlacement));
  st.matches++;
  if (me.placement === 1 && !result.draw) st.wins++;
  st.knockouts += me.knockouts;
  st.bestKos = Math.max(st.bestKos, me.knockouts);
  st.bestPlacement = st.bestPlacement === null ? me.placement : Math.min(st.bestPlacement, me.placement);
  st.itemsCollected += me.itemsCollected;
  st.dashes += me.dashCount;
  st.longestSurvival = Math.max(st.longestSurvival, me.survivalTime);

  save.profile.totalXp += xp;
  save.profile.coins += coins;

  const newAchievements: string[] = [];
  const ctx: AchievementContext = { me, result, mapId, stats: st };
  for (const a of ACHIEVEMENTS) {
    if (!save.achievements[a.id] && a.check(ctx)) {
      save.achievements[a.id] = Date.now();
      newAchievements.push(a.id);
    }
  }

  if (daily) {
    const rec = save.daily[daily.dateKey] ?? { bestPlace: 99, bestKos: 0, attempts: 0 };
    rec.attempts++;
    if (me.placement < rec.bestPlace || (me.placement === rec.bestPlace && me.knockouts > rec.bestKos)) {
      rec.bestPlace = me.placement;
      rec.bestKos = me.knockouts;
    }
    save.daily[daily.dateKey] = rec;
  }

  return {
    xp,
    coins,
    levelBefore,
    levelAfter: levelFromXp(save.profile.totalXp).level,
    newAchievements,
    personalBest,
  };
}
