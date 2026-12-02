import { CAMPAIGN_COINS_PER_NEW_STAR, CAMPAIGN_STAGES, type CampaignStage } from '../config/campaign.config';
import type { Standing } from '../game/systems/ScoreManager';
import type { MatchConfig } from '../networking/protocol';
import type { SaveData } from '../storage/schema';
import { buildMatch, type HumanSetup } from './MatchFactory';

export const CAMPAIGN_ACHIEVEMENT = 'islandHero';

export function getStage(id: number): CampaignStage | undefined {
  return CAMPAIGN_STAGES.find((s) => s.id === id);
}

export function stageStars(save: SaveData, id: number): number {
  return save.campaign[String(id)] ?? 0;
}

/** Stage 1 is always open; every other stage opens once the one before it is cleared (≥ 1 star). */
export function isStageUnlocked(save: SaveData, id: number): boolean {
  if (id <= 1) return true;
  return stageStars(save, id - 1) >= 1;
}

export function totalStars(save: SaveData): number {
  return CAMPAIGN_STAGES.reduce((sum, s) => sum + stageStars(save, s.id), 0);
}

/** The stage the player should play next: the first unlocked one that is not fully starred. */
export function suggestedStage(save: SaveData): number {
  const open = CAMPAIGN_STAGES.filter((s) => isStageUnlocked(save, s.id));
  const notCleared = open.find((s) => stageStars(save, s.id) === 0);
  if (notCleared) return notCleared.id;
  return (open.find((s) => stageStars(save, s.id) < 3) ?? open[open.length - 1] ?? CAMPAIGN_STAGES[0]!).id;
}

export interface StarGoals {
  clear: boolean;
  kos: boolean;
  win: boolean;
}

/** Which of the three goals this match met. The ★★ goal only counts on a cleared stage. */
export function goalsMet(stage: CampaignStage, me: Standing, draw: boolean): StarGoals {
  const clear = me.placement <= stage.goalPlace && !(stage.goalPlace === 1 && draw);
  return {
    clear,
    kos: clear && me.knockouts >= stage.koGoal,
    win: me.placement === 1 && !draw,
  };
}

export function starsFor(goals: StarGoals): number {
  if (!goals.clear) return 0;
  return 1 + (goals.kos ? 1 : 0) + (goals.win ? 1 : 0);
}

export interface CampaignOutcome {
  stageId: number;
  goals: StarGoals;
  stars: number;
  bestStars: number;
  newStars: number;
  bonusCoins: number;
  /** The next stage became playable because of this match. */
  unlockedNext: number | null;
  newAchievements: string[];
}

/** Record a campaign match in the save (pure apart from mutating `save`). */
export function applyCampaignResult(
  save: SaveData,
  stageId: number,
  me: Standing,
  draw: boolean,
): CampaignOutcome | null {
  const stage = getStage(stageId);
  if (!stage) return null;
  const goals = goalsMet(stage, me, draw);
  const stars = starsFor(goals);
  const before = stageStars(save, stageId);
  const nextWasOpen = isStageUnlocked(save, stageId + 1);
  const bestStars = Math.max(before, stars);
  save.campaign[String(stageId)] = bestStars;
  const newStars = bestStars - before;
  const bonusCoins = newStars * CAMPAIGN_COINS_PER_NEW_STAR;
  save.profile.coins += bonusCoins;
  const next = getStage(stageId + 1);
  const unlockedNext = next && !nextWasOpen && isStageUnlocked(save, next.id) ? next.id : null;
  const newAchievements: string[] = [];
  const last = CAMPAIGN_STAGES[CAMPAIGN_STAGES.length - 1]!;
  if (stageId === last.id && bestStars >= 1 && !save.achievements[CAMPAIGN_ACHIEVEMENT]) {
    save.achievements[CAMPAIGN_ACHIEVEMENT] = Date.now();
    newAchievements.push(CAMPAIGN_ACHIEVEMENT);
  }
  return { stageId, goals, stars, bestStars, newStars, bonusCoins, unlockedNext, newAchievements };
}

export function campaignMatch(human: HumanSetup, stage: CampaignStage): MatchConfig {
  return {
    ...buildMatch({
      mode: 'campaign',
      human,
      custom: {
        botCount: stage.bots,
        difficulty: stage.difficulty,
        mapId: stage.mapId,
        duration: stage.duration,
        itemsEnabled: true,
        shrinkSpeed: 'normal',
      },
      seed: stage.seed,
      modifiers: { ...stage.modifiers },
    }),
    campaignStage: stage.id,
  };
}
