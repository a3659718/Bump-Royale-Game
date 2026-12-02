import { describe, expect, it } from 'vitest';
import { CAMPAIGN_COINS_PER_NEW_STAR, CAMPAIGN_STAGES } from '../../src/config/campaign.config';
import { MAP_IDS } from '../../src/config/maps.config';
import type { Standing } from '../../src/game/systems/ScoreManager';
import { en } from '../../src/i18n/en';
import {
  applyCampaignResult,
  CAMPAIGN_ACHIEVEMENT,
  campaignMatch,
  getStage,
  goalsMet,
  isStageUnlocked,
  starsFor,
  suggestedStage,
  totalStars,
} from '../../src/services/Campaign';
import { defaultSave, validateSave } from '../../src/storage/schema';

const me = (placement: number, knockouts = 0): Standing => ({
  id: 'p1',
  name: 'Player',
  characterId: 'panda',
  isHuman: true,
  placement,
  knockouts,
  survivalTime: 30,
  itemsCollected: 0,
  dashCount: 0,
  eliminatedBy: null,
});
const human = { name: 'Player', characterId: 'panda' as const, skin: 0 };

describe('Campaign stages', () => {
  it('has 12 valid stages with consecutive ids, every map used, and a name in English', () => {
    expect(CAMPAIGN_STAGES.map((s) => s.id)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    for (const s of CAMPAIGN_STAGES) {
      expect(MAP_IDS).toContain(s.mapId);
      expect(s.goalPlace).toBeGreaterThanOrEqual(1);
      expect(s.goalPlace).toBeLessThanOrEqual(s.bots + 1);
      expect(en[`campaign.name.${s.id}` as keyof typeof en]).toBeTruthy();
    }
    expect(new Set(CAMPAIGN_STAGES.map((s) => s.mapId)).size).toBe(MAP_IDS.length);
  });

  it('builds a reproducible match for a stage', () => {
    const stage = getStage(6)!;
    const a = campaignMatch(human, stage);
    const b = campaignMatch(human, stage);
    expect(a.mode).toBe('campaign');
    expect(a.campaignStage).toBe(6);
    expect(a.mapId).toBe(stage.mapId);
    expect(a.participants).toHaveLength(stage.bots + 1);
    expect(a.participants.filter((p) => !p.isHuman).every((p) => p.difficulty === stage.difficulty)).toBe(
      true,
    );
    expect(a.modifiers).toEqual(stage.modifiers);
    expect(b.participants).toEqual(a.participants);
  });
});

describe('Campaign stars', () => {
  const stage = getStage(4)!; // top 3, 2 KOs

  it('awards ★ for the goal place, ★★ for the KO goal, ★★★ for a win', () => {
    expect(starsFor(goalsMet(stage, me(4, 5), false))).toBe(0); // KOs don't count without clearing
    expect(starsFor(goalsMet(stage, me(3, 0), false))).toBe(1);
    expect(starsFor(goalsMet(stage, me(2, 2), false))).toBe(2);
    expect(starsFor(goalsMet(stage, me(1, 0), false))).toBe(2); // win but no KO goal
    expect(starsFor(goalsMet(stage, me(1, 3), false))).toBe(3);
    expect(goalsMet(stage, me(1, 3), true).win).toBe(false); // a draw is not a win
  });

  it('the final stage needs an outright win to clear', () => {
    const final = getStage(12)!;
    expect(starsFor(goalsMet(final, me(2, 6), false))).toBe(0);
    expect(starsFor(goalsMet(final, me(1, 0), true))).toBe(0);
    expect(starsFor(goalsMet(final, me(1, 0), false))).toBe(2);
  });

  it('keeps the best result, pays coins only for new stars and unlocks the next stage once', () => {
    const save = defaultSave();
    expect(isStageUnlocked(save, 1)).toBe(true);
    expect(isStageUnlocked(save, 2)).toBe(false);

    const fail = applyCampaignResult(save, 1, me(4), false)!;
    expect(fail.stars).toBe(0);
    expect(fail.unlockedNext).toBeNull();
    expect(isStageUnlocked(save, 2)).toBe(false);

    const first = applyCampaignResult(save, 1, me(2, 1), false)!;
    expect(first.stars).toBe(2);
    expect(first.newStars).toBe(2);
    expect(first.bonusCoins).toBe(2 * CAMPAIGN_COINS_PER_NEW_STAR);
    expect(first.unlockedNext).toBe(2);
    expect(save.profile.coins).toBe(2 * CAMPAIGN_COINS_PER_NEW_STAR);

    const worse = applyCampaignResult(save, 1, me(2), false)!;
    expect(worse.bestStars).toBe(2);
    expect(worse.newStars).toBe(0);
    expect(worse.unlockedNext).toBeNull();
    expect(save.profile.coins).toBe(2 * CAMPAIGN_COINS_PER_NEW_STAR);

    const better = applyCampaignResult(save, 1, me(1, 1), false)!;
    expect(better.newStars).toBe(1);
    expect(totalStars(save)).toBe(3);
    expect(suggestedStage(save)).toBe(2);
  });

  it('clearing the final stage unlocks the Island Hero achievement', () => {
    const save = defaultSave();
    const out = applyCampaignResult(save, 12, me(1, 3), false)!;
    expect(out.newAchievements).toEqual([CAMPAIGN_ACHIEVEMENT]);
    expect(applyCampaignResult(save, 12, me(1, 3), false)!.newAchievements).toEqual([]);
  });

  it('save validation keeps campaign stars and drops junk', () => {
    const raw = {
      ...defaultSave(),
      campaign: { '1': 3, '2': 2.4, '3': 9, '4': 0, '99': 3, x: 'no', '5': '2' },
    };
    expect(validateSave(raw).campaign).toEqual({ '1': 3, '2': 2, '3': 3 });
    expect(validateSave({ ...defaultSave(), campaign: undefined }).campaign).toEqual({});
  });
});
