import type { ReactNode } from 'react';
import { CHARACTERS } from '../../config/characters.config';
import { isLocale, LOCALES } from '../../i18n';
import { CAMPAIGN_STAGES } from '../../config/campaign.config';
import { totalStars } from '../../services/Campaign';
import { levelFromXp } from '../../services/Progression';
import { useApp } from '../../state/AppContext';
import { Avatar, Btn } from '../../components/ui';
import { CampaignScreen } from './CampaignScreen';
import { CustomBattle } from './CustomBattle';
import { DailyChallengeScreen } from './DailyChallenge';
import { HowToPlay } from './HowToPlay';
import { StatsScreen } from './StatsScreen';
import { SettingsScreen } from './SettingsScreen';

export function MainMenu(): ReactNode {
  const { page } = useApp();
  switch (page) {
    case 'campaign':
      return <CampaignScreen />;
    case 'custom':
      return <CustomBattle />;
    case 'daily':
      return <DailyChallengeScreen />;
    case 'howto':
      return <HowToPlay />;
    case 'stats':
      return <StatsScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <Home />;
  }
}

function Home(): ReactNode {
  const { t, save, setPage, actions, updateSave, locale } = useApp();
  const charId = save.profile.characterId;
  const { level, into, need } = levelFromXp(save.profile.totalXp);
  return (
    <main className="screen home" data-testid="main-menu">
      <div className="home-top">
        <div className="profile-chip" aria-label={t('menu.level', { level })}>
          <span className="lv">{t('menu.level', { level })}</span>
          <span className="xpbar" aria-hidden="true">
            <span style={{ width: `${Math.round((into / need) * 100)}%` }} />
          </span>
          <span className="coins">🪙 {save.profile.coins}</span>
        </div>
        <label className="btn btn-ghost lang-switch">
          <span aria-hidden="true">🌐</span>
          <select
            data-testid="lang-switch"
            aria-label={t('menu.language')}
            value={locale}
            onChange={(e) => {
              const v = e.target.value;
              if (isLocale(v)) updateSave((d) => void (d.settings.locale = v));
            }}
          >
            {LOCALES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="logo" role="img" aria-label={t('app.title')}>
        <div className="logo-bubbles" aria-hidden="true">
          <Avatar id="bunny" size={56} alt="" />
          <Avatar id={charId} skin={save.profile.skins[charId] ?? 0} size={92} alt="" className="logo-hero" />
          <Avatar id="frog" size={56} alt="" />
        </div>
        <h1 className="logo-title">{t('app.title')}</h1>
        {locale !== 'en' && <div className="logo-sub">Bump Royale</div>}
        <p className="slogan">{t('app.slogan')}</p>
      </div>

      <div className="menu-main">
        <Btn variant="big" onClick={actions.startQuick} testId="quick-play">
          ▶ {t('menu.quickPlay')}
        </Btn>
        <div className="playing-as">
          {t('menu.playingAs', { name: t(`char.${CHARACTERS[charId].id}.name` as never) })}
        </div>
        <Btn
          variant="primary"
          className="menu-campaign"
          onClick={() => setPage('campaign')}
          testId="menu-campaign"
        >
          🏆 {t('menu.campaign')}
          <span className="menu-campaign-stars">
            ⭐ {totalStars(save)}/{CAMPAIGN_STAGES.length * 3}
          </span>
        </Btn>
        <div className="menu-grid">
          <Btn variant="primary" onClick={() => actions.openCharacterSelect(null)} testId="menu-characters">
            🐾 {t('menu.characters')}
          </Btn>
          <Btn variant="primary" onClick={() => setPage('custom')} testId="menu-custom">
            🛠 {t('menu.custom')}
          </Btn>
          <Btn variant="primary" onClick={() => setPage('daily')} testId="menu-daily">
            📅 {t('menu.daily')}
          </Btn>
          <Btn onClick={() => setPage('howto')} testId="menu-howto">
            ❓ {t('menu.howTo')}
          </Btn>
          <Btn onClick={() => setPage('stats')} testId="menu-stats">
            📊 {t('menu.stats')}
          </Btn>
          <Btn onClick={() => setPage('settings')} testId="menu-settings">
            ⚙ {t('menu.settings')}
          </Btn>
        </div>
        <div className="coming-soon" aria-label={t('menu.comingSoon')}>
          <span className="badge">{t('menu.comingSoon')}</span> {t('menu.futureModes')}
        </div>
      </div>
      <footer className="version">{t('app.version', { version: __APP_VERSION__ })}</footer>
    </main>
  );
}
