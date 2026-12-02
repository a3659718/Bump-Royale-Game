import { useMemo, type ReactNode } from 'react';
import type { MessageKey } from '../../i18n';
import { dailyChallenge } from '../../services/MatchFactory';
import { useApp } from '../../state/AppContext';
import { Avatar, Btn, ScreenHeader } from '../../components/ui';

export function DailyChallengeScreen(): ReactNode {
  const { t, save, setPage, actions } = useApp();
  const ch = useMemo(() => dailyChallenge(), []);
  const rec = save.daily[ch.dateKey];
  return (
    <main className="screen daily" data-testid="daily-challenge">
      <ScreenHeader title={t('daily.title')} onBack={() => setPage('home')} backLabel={t('common.back')} />
      <section className="card daily-card">
        <h2>{t('daily.date', { date: ch.dateKey })}</h2>
        <div className="daily-grid">
          <div>
            <div className="muted">{t('custom.map')}</div>
            <strong data-testid="daily-map">{t(`map.${ch.mapId}` as MessageKey)}</strong>
          </div>
          <div>
            <div className="muted">{t('custom.difficulty')}</div>
            <strong>{t(`diff.${ch.difficulty}`)}</strong>
          </div>
          <div>
            <div className="muted">{t('daily.rule')}</div>
            <strong>{t(`daily.rule.${ch.rule}` as MessageKey)}</strong>
          </div>
          <div className="daily-char">
            <div className="muted">{t('daily.character')}</div>
            <Avatar id={ch.characterId} size={64} alt="" />
            <strong>{t(`char.${ch.characterId}.name` as MessageKey)}</strong>
          </div>
        </div>
        <div className="daily-best">
          <span className="muted">{t('daily.best')}: </span>
          <strong data-testid="daily-best">
            {rec ? t('daily.bestValue', { place: rec.bestPlace, kos: rec.bestKos }) : t('daily.noBest')}
          </strong>
          {rec && <span className="muted"> · {t('daily.attempts', { n: rec.attempts })}</span>}
        </div>
        <Btn variant="big" onClick={actions.startDaily} testId="daily-start">
          ▶ {t('common.start')}
        </Btn>
        <p className="tiny muted">{t('daily.localOnly')}</p>
      </section>
    </main>
  );
}
