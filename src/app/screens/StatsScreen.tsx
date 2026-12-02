import type { ReactNode } from 'react';
import { ACHIEVEMENTS, TITLES, levelFromXp } from '../../services/Progression';
import { useApp } from '../../state/AppContext';
import { ScreenHeader } from '../../components/ui';

export function StatsScreen(): ReactNode {
  const { t, save, setPage, updateSave } = useApp();
  const s = save.stats;
  const { level, into, need } = levelFromXp(save.profile.totalXp);
  const rows: [string, string | number][] = [
    [t('stats.level'), level],
    [t('stats.xp'), `${into} / ${need}`],
    [t('stats.matches'), s.matches],
    [t('stats.wins'), s.wins],
    [t('stats.kos'), s.knockouts],
    [t('stats.bestKos'), s.bestKos],
    [t('stats.bestPlace'), s.bestPlacement ? `#${s.bestPlacement}` : '–'],
    [t('stats.items'), s.itemsCollected],
    [t('stats.dashes'), s.dashes],
    [t('stats.longest'), t('common.seconds', { n: Math.round(s.longestSurvival) })],
  ];
  const titles = TITLES.filter((x) => x.unlocked(save, level));
  return (
    <main className="screen stats" data-testid="stats-screen">
      <ScreenHeader title={t('stats.title')} onBack={() => setPage('home')} backLabel={t('common.back')} />
      <section className="card">
        <dl className="stat-list">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd data-testid={`stat-${k}`}>{v}</dd>
            </div>
          ))}
        </dl>
        <label className="title-pick">
          <span>{t('stats.title.label')}</span>
          <select
            value={save.profile.title ?? 'rookie'}
            onChange={(e) => updateSave((d) => void (d.profile.title = e.target.value))}
          >
            {titles.map((x) => (
              <option key={x.id} value={x.id}>
                {t(x.key)}
              </option>
            ))}
          </select>
        </label>
        <h2>{t('stats.achievements')}</h2>
        <ul className="ach-list">
          {ACHIEVEMENTS.map((a) => {
            const got = !!save.achievements[a.id];
            return (
              <li key={a.id} className={got ? 'got' : 'locked'} data-testid={`ach-${a.id}`}>
                <span className="ach-icon" aria-hidden="true">
                  {got ? '🏆' : '🔒'}
                </span>
                <div>
                  <strong>{t(a.nameKey)}</strong>
                  <div className="muted small">{t(a.descKey)}</div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="tiny muted">{t('stats.localNote')}</p>
      </section>
    </main>
  );
}
