import { useState, type ReactNode } from 'react';
import { CHARACTER_IDS, CHARACTERS, displayStats } from '../../config/characters.config';
import { PROGRESSION } from '../../config/game.config';
import type { MessageKey } from '../../i18n';
import { sanitizeName } from '../../storage/schema';
import { useApp } from '../../state/AppContext';
import { Avatar, Btn, ScreenHeader, StatBar } from '../../components/ui';
import type { CharacterId } from '../../types/game';

export function CharacterSelect(): ReactNode {
  const { t, save, actions, updateSave, pushToast, pendingStart } = useApp();
  const selected = save.profile.characterId;
  const [focus, setFocus] = useState<CharacterId>(selected);
  const [name, setName] = useState(save.profile.name);
  const [nameError, setNameError] = useState(false);
  const def = CHARACTERS[focus];
  const stats = displayStats(def);
  const skin = save.profile.skins[focus] ?? 0;
  const altUnlocked = save.profile.unlockedSkins.includes(`${focus}:1`);
  const k = (s: string) => `char.${focus}.${s}` as MessageKey;

  const commitName = (v: string) => {
    const clean = sanitizeName(v);
    setNameError(clean === null);
    if (clean) updateSave((d) => void (d.profile.name = clean));
  };

  const choose = (id: CharacterId) => {
    setFocus(id);
    actions.selectCharacter(id);
  };

  const setSkin = (s: number) => {
    if (s === 1 && !altUnlocked) {
      if (save.profile.coins < PROGRESSION.SKIN_PRICE) {
        pushToast(t('char.notEnoughCoins'), 'warning');
        return;
      }
      updateSave((d) => {
        d.profile.coins -= PROGRESSION.SKIN_PRICE;
        d.profile.unlockedSkins.push(`${focus}:1`);
        d.profile.skins[focus] = 1;
      });
      return;
    }
    updateSave((d) => void (d.profile.skins[focus] = s));
  };

  return (
    <main className="screen charselect" data-testid="character-select">
      <ScreenHeader
        title={t('char.title')}
        onBack={actions.closeCharacterSelect}
        backLabel={t('common.back')}
      />
      <div className="charselect-body">
        <div className="char-grid" role="listbox" aria-label={t('char.title')}>
          {CHARACTER_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="option"
              aria-selected={id === selected}
              data-testid={`char-${id}`}
              className={`char-card ${id === focus ? 'focus' : ''} ${id === selected ? 'selected' : ''}`}
              onClick={() => choose(id)}
            >
              <Avatar id={id} skin={save.profile.skins[id] ?? 0} size={72} alt="" />
              <span className="char-name">{t(`char.${id}.name` as MessageKey)}</span>
              {id === selected && (
                <span className="check" aria-label={t('common.selected')}>
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>

        <section className="char-detail card" aria-live="polite">
          <div className="char-preview">
            <Avatar id={focus} skin={skin} size={150} alt={t(k('name'))} className="preview-bounce" />
          </div>
          <h2>{t(k('name'))}</h2>
          <p className="muted">{t(k('desc'))}</p>
          <div className="stats">
            <StatBar label={t('char.speed')} value={stats.speed} />
            <StatBar label={t('char.weight')} value={stats.weight} />
            <StatBar label={t('char.power')} value={stats.power} />
            <StatBar label={t('char.defense')} value={stats.defense} />
          </div>
          <div className="skill-box">
            <strong>{t('char.skill')}</strong>{' '}
            <span className="muted">({t('char.cooldown', { n: def.skillCooldown })})</span>
            <p>{t(k('skill'))}</p>
          </div>
          <div className="skins">
            <span>{t('char.skin')}:</span>
            <button type="button" className={`seg ${skin === 0 ? 'active' : ''}`} onClick={() => setSkin(0)}>
              {t('char.skinDefault')}
            </button>
            <button type="button" className={`seg ${skin === 1 ? 'active' : ''}`} onClick={() => setSkin(1)}>
              {altUnlocked ? t('char.skinAlt') : `🔒 ${t('char.buySkin', { price: PROGRESSION.SKIN_PRICE })}`}
            </button>
          </div>
          <p className="tiny muted">{t('char.cosmeticOnly')}</p>
          <label className="name-field">
            <span>{t('char.nameLabel')}</span>
            <input
              value={name}
              maxLength={12}
              data-testid="name-input"
              aria-invalid={nameError}
              onChange={(e) => setName(e.target.value)}
              onBlur={(e) => commitName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName((e.target as HTMLInputElement).value);
              }}
            />
            {nameError && <span className="error-text">{t('char.nameInvalid')}</span>}
          </label>
          <Btn
            variant="big"
            testId="start-battle"
            onClick={() => {
              commitName(name);
              actions.startFromCharacterSelect();
            }}
          >
            ▶ {pendingStart?.mode === 'custom' ? t('common.start') : t('menu.quickPlay')}
          </Btn>
        </section>
      </div>
    </main>
  );
}
