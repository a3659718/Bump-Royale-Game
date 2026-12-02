import { useEffect, type ReactNode } from 'react';
import type { MessageKey } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { Avatar, Btn } from '../../components/ui';
import { getStage } from '../../services/Campaign';
import { stageGoals, Stars } from './CampaignScreen';

export function ResultScreen(): ReactNode {
  const { t, last, actions, save, setPage } = useApp();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' && !e.repeat) actions.playAgain();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions]);

  if (!last) return null;
  const { result, rewards, campaign } = last;
  const stage = campaign ? getStage(campaign.stageId) : undefined;
  const nextStage = campaign ? getStage(campaign.stageId + 1) : undefined;
  const canNext = !!nextStage && !!campaign && campaign.bestStars >= 1;
  const me = result.standings.find((s) => s.isHuman);
  const won = !!me && me.placement === 1 && !result.draw;
  const draw = !!me && me.placement === 1 && result.draw;
  const heading = won ? t('result.victory') : draw ? t('result.draw') : t('result.defeat');

  return (
    <main className={`screen result ${won ? 'won' : ''}`} data-testid="result-screen">
      {won && !save.settings.reducedMotion && <div className="confetti" aria-hidden="true" />}
      <h1 className="result-title" data-testid="result-title">
        {heading}
      </h1>
      {campaign && stage && (
        <section className="card campaign-result" data-testid="campaign-result">
          <h2>
            {campaign.stars > 0
              ? t('campaign.result.cleared', { n: stage.id })
              : t('campaign.result.failed', { n: stage.id })}
          </h2>
          <Stars n={campaign.stars} className="big" />
          <ul className="goal-list">
            {stageGoals(t, stage).map((g, i) => {
              const ok = [campaign.goals.clear, campaign.goals.kos, campaign.goals.win][i];
              return (
                <li key={i} className={ok ? 'done' : ''}>
                  <span className="goal-star" aria-hidden="true">
                    {ok ? '★' : '☆'}
                  </span>
                  {g}
                </li>
              );
            })}
          </ul>
          {campaign.newStars > 0 && (
            <p className="pb" data-testid="campaign-new-stars">
              ✨ {t('campaign.result.newStars', { n: campaign.newStars, coins: campaign.bonusCoins })}
            </p>
          )}
          {campaign.unlockedNext && (
            <p className="levelup">🔓 {t('campaign.result.unlocked', { n: campaign.unlockedNext })}</p>
          )}
        </section>
      )}
      {me && (
        <section className="card result-card">
          <div className="result-hero">
            <Avatar
              id={me.characterId}
              skin={save.profile.skins[me.characterId] ?? 0}
              size={110}
              alt=""
              className={won ? 'preview-bounce' : ''}
            />
            <div className="place-badge" data-testid="result-place">
              #{me.placement}
            </div>
          </div>
          <dl className="result-stats">
            <div>
              <dt>{t('result.kos')}</dt>
              <dd data-testid="result-kos">{me.knockouts}</dd>
            </div>
            <div>
              <dt>{t('result.survival')}</dt>
              <dd>{t('common.seconds', { n: me.survivalTime.toFixed(1) })}</dd>
            </div>
            <div>
              <dt>{t('result.items')}</dt>
              <dd>{me.itemsCollected}</dd>
            </div>
            <div>
              <dt>{t('result.dashes')}</dt>
              <dd>{me.dashCount}</dd>
            </div>
            {rewards && (
              <>
                <div>
                  <dt>{t('result.xp')}</dt>
                  <dd>+{rewards.xp}</dd>
                </div>
                <div>
                  <dt>{t('result.coins')}</dt>
                  <dd>+{rewards.coins} 🪙</dd>
                </div>
              </>
            )}
          </dl>
          {rewards && rewards.levelAfter > rewards.levelBefore && (
            <p className="levelup">⭐ {t('result.levelUp', { level: rewards.levelAfter })}</p>
          )}
          {rewards?.personalBest && <p className="pb">🏅 {t('result.personalBest')}</p>}
        </section>
      )}

      <section className="card standings">
        <h2>{t('result.standings')}</h2>
        <ol>
          {result.standings.map((s) => (
            <li key={s.id} className={s.isHuman ? 'me' : ''}>
              <span className="st-place">#{s.placement}</span>
              <Avatar id={s.characterId} size={32} alt="" />
              <span className="st-name">
                {s.name}{' '}
                <span className="muted small">({t(`char.${s.characterId}.name` as MessageKey)})</span>
              </span>
              <span className="st-kos">{t('hud.kos', { n: s.knockouts })}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="row-buttons sticky-actions">
        {canNext && (
          <Btn variant="big" onClick={actions.nextStage} testId="next-stage">
            ⏭ {t('campaign.result.next')}
          </Btn>
        )}
        <Btn variant={canNext ? 'primary' : 'big'} onClick={actions.playAgain} testId="play-again">
          🔄 {campaign ? t('campaign.result.retry') : t('result.playAgain')}
        </Btn>
        {campaign && (
          <Btn
            onClick={() => {
              actions.toLobby();
              setPage('campaign');
            }}
            testId="to-campaign"
          >
            🏆 {t('campaign.title')}
          </Btn>
        )}
        <Btn variant="primary" onClick={actions.toLobby} testId="to-lobby">
          🏠 {t('result.lobby')}
        </Btn>
      </div>
      <p className="tiny muted center">{t('result.hintR')}</p>
    </main>
  );
}
