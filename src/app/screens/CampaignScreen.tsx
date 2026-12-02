import { useState, type ReactNode } from 'react';
import {
  CAMPAIGN_COINS_PER_NEW_STAR,
  CAMPAIGN_STAGES,
  type CampaignStage,
} from '../../config/campaign.config';
import type { MessageKey, TFunction } from '../../i18n';
import { isStageUnlocked, stageStars, suggestedStage, totalStars } from '../../services/Campaign';
import { useApp } from '../../state/AppContext';
import type { MapId } from '../../types/game';
import { Btn, ScreenHeader } from '../../components/ui';

export const MAP_EMOJI: Record<MapId, string> = {
  grass: '🌿',
  frozen: '❄️',
  lava: '🌋',
  space: '🚀',
  platforms: '🛸',
  desert: '🏜️',
  clouds: '☁️',
  donut: '🍩',
  candy: '🍬',
  pirate: '🏴‍☠️',
};

export function Stars(props: { n: number; className?: string }): ReactNode {
  return (
    <span className={`stars ${props.className ?? ''}`} aria-label={`${props.n} / 3 ★`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= props.n ? 'on' : 'off'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

/** The three goals of a stage as text, in star order. */
export function stageGoals(t: TFunction, s: CampaignStage): [string, string, string] {
  return [
    s.goalPlace === 1 ? t('campaign.goal.win') : t('campaign.goal.clear', { n: s.goalPlace }),
    t('campaign.goal.kos', { n: s.koGoal }),
    t('campaign.goal.win'),
  ];
}

function ruleText(t: TFunction, s: CampaignStage): string | null {
  if (s.modifiers.knockbackMultiplier > 1) return t('daily.rule.heavyHitters');
  if (s.modifiers.itemSpawnMultiplier > 1) return t('daily.rule.itemRain');
  if (s.modifiers.allIce) return t('daily.rule.icy');
  if (s.modifiers.lowGravityAlways) return t('daily.rule.moonwalk');
  return null;
}

export function CampaignScreen(): ReactNode {
  const { t, save, setPage, actions } = useApp();
  const [selected, setSelected] = useState<number>(() => suggestedStage(save));
  const stage = CAMPAIGN_STAGES.find((s) => s.id === selected) ?? CAMPAIGN_STAGES[0]!;
  const unlocked = isStageUnlocked(save, stage.id);
  const best = stageStars(save, stage.id);
  const rule = ruleText(t, stage);
  const goals = stageGoals(t, stage);

  return (
    <main className="screen campaign" data-testid="campaign">
      <ScreenHeader title={t('campaign.title')} onBack={() => setPage('home')} backLabel={t('common.back')} />
      <p className="campaign-progress" data-testid="campaign-progress">
        ⭐ {t('campaign.progress', { stars: totalStars(save), total: CAMPAIGN_STAGES.length * 3 })}
      </p>
      <div className="campaign-layout">
        <ol className="stage-grid" aria-label={t('campaign.title')}>
          {CAMPAIGN_STAGES.map((s) => {
            const open = isStageUnlocked(save, s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  className={`stage-tile ${open ? '' : 'locked'} ${s.id === stage.id ? 'selected' : ''}`}
                  aria-pressed={s.id === stage.id}
                  onClick={() => setSelected(s.id)}
                  data-testid={`stage-${s.id}`}
                >
                  <span className="stage-num">{s.id}</span>
                  <span className="stage-map" aria-hidden="true">
                    {open ? MAP_EMOJI[s.mapId] : '🔒'}
                  </span>
                  <Stars n={stageStars(save, s.id)} />
                </button>
              </li>
            );
          })}
        </ol>

        <section className="card stage-card" data-testid="stage-card">
          <div className="muted small">{t('campaign.stage', { n: stage.id })}</div>
          <h2>
            {MAP_EMOJI[stage.mapId]} {t(`campaign.name.${stage.id}` as MessageKey)}
          </h2>
          <p className="muted">
            {t(`map.${stage.mapId}` as MessageKey)} ·{' '}
            {t('campaign.opponents', { n: stage.bots, diff: t(`diff.${stage.difficulty}`) })} ·{' '}
            {t('common.seconds', { n: stage.duration })}
          </p>
          {rule && (
            <p className="stage-rule">
              <strong>{t('campaign.rule')}:</strong> {rule}
            </p>
          )}
          <h3>{t('campaign.goals')}</h3>
          <ul className="goal-list">
            {goals.map((g, i) => (
              <li key={i} className={best > i ? 'done' : ''}>
                <span className="goal-star" aria-hidden="true">
                  {best > i ? '★' : '☆'}
                </span>
                {g}
              </li>
            ))}
          </ul>
          <p className="tiny muted">{t('campaign.bonus', { coins: CAMPAIGN_COINS_PER_NEW_STAR })}</p>
          {unlocked ? (
            <Btn variant="big" onClick={() => actions.startCampaign(stage.id)} testId="stage-start">
              ▶ {t('campaign.start', { n: stage.id })}
            </Btn>
          ) : (
            <p className="stage-locked" data-testid="stage-locked">
              🔒 {t('campaign.locked')}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
