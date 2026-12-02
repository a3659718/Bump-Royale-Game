import type { ReactNode } from 'react';
import { ITEM_TYPES } from '../../config/items.config';
import type { MessageKey } from '../../i18n';
import { keyLabel } from '../../hooks/keyLabel';
import { useApp } from '../../state/AppContext';
import { ItemIcon, ScreenHeader } from '../../components/ui';

export function HowToPlay(): ReactNode {
  const { t, save, setPage } = useApp();
  const k = save.settings.keys;
  const keys = (a: keyof typeof k) => k[a].map(keyLabel).join(' / ');
  return (
    <main className="screen howto" data-testid="how-to-play">
      <ScreenHeader title={t('how.title')} onBack={() => setPage('home')} backLabel={t('common.back')} />
      <section className="card">
        <p className="lead">{t('how.goal')}</p>
        <table className="controls-table">
          <tbody>
            <tr>
              <th>{t('how.move')}</th>
              <td>
                {keys('up')}, {keys('left')}, {keys('down')}, {keys('right')}
              </td>
            </tr>
            <tr>
              <th>{keys('dash')}</th>
              <td>{t('how.dash')}</td>
            </tr>
            <tr>
              <th>{keys('skill')}</th>
              <td>{t('how.skill')}</td>
            </tr>
            <tr>
              <th>{keys('item')}</th>
              <td>{t('how.item')}</td>
            </tr>
            <tr>
              <th>{keys('pause')}</th>
              <td>{t('how.pause')}</td>
            </tr>
            <tr>
              <th>{keys('mute')}</th>
              <td>{t('how.mute')}</td>
            </tr>
          </tbody>
        </table>
        <p>📱 {t('how.mobile')}</p>
        <h2>{t('how.tips')}</h2>
        <ul className="tips">
          <li>{t('how.tip1')}</li>
          <li>{t('how.tip2')}</li>
          <li>{t('how.tip3')}</li>
          <li>{t('how.tip4')}</li>
        </ul>
        <h2>{t('how.items')}</h2>
        <ul className="item-list">
          {ITEM_TYPES.map((it) => (
            <li key={it}>
              <ItemIcon type={it} size={36} alt="" />
              <div>
                <strong>{t(`item.${it}` as MessageKey)}</strong>
                <div className="muted small">{t(`item.${it}.desc` as MessageKey)}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
