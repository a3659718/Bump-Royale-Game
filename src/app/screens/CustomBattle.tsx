import type { ReactNode } from 'react';
import { GAME } from '../../config/game.config';
import { MAP_IDS } from '../../config/maps.config';
import type { MessageKey } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { Btn, ScreenHeader, Segmented, Toggle } from '../../components/ui';
import type { Difficulty, MapId, ShrinkSpeed } from '../../types/game';

export function CustomBattle(): ReactNode {
  const { t, save, updateSave, setPage, actions } = useApp();
  const c = save.custom;
  const set = (fn: (d: typeof c) => void) => updateSave((d) => fn(d.custom));
  return (
    <main className="screen custom" data-testid="custom-battle">
      <ScreenHeader title={t('custom.title')} onBack={() => setPage('home')} backLabel={t('common.back')} />
      <section className="card form">
        <label className="range-row">
          <span>
            {t('custom.bots')}: <strong data-testid="bot-count">{c.botCount}</strong>
          </span>
          <input
            type="range"
            min={GAME.MIN_BOTS}
            max={GAME.MAX_BOTS}
            value={c.botCount}
            onChange={(e) => set((d) => void (d.botCount = Number(e.target.value)))}
            data-testid="bot-slider"
          />
        </label>
        <Segmented<Difficulty>
          label={t('custom.difficulty')}
          value={c.difficulty}
          options={(['easy', 'normal', 'hard', 'expert'] as const).map((v) => ({
            value: v,
            label: t(`diff.${v}`),
          }))}
          onChange={(v) => set((d) => void (d.difficulty = v))}
        />
        <Segmented<MapId | 'random'>
          label={t('custom.map')}
          value={c.mapId}
          testId="map-select"
          options={[
            { value: 'random' as const, label: `🎲 ${t('common.random')}` },
            ...MAP_IDS.map((m) => ({ value: m, label: t(`map.${m}` as MessageKey) })),
          ]}
          onChange={(v) => set((d) => void (d.mapId = v))}
        />
        {c.mapId !== 'random' && <p className="muted small">{t(`map.${c.mapId}.desc` as MessageKey)}</p>}
        <Segmented<number>
          label={t('custom.duration')}
          value={c.duration}
          testId="duration-select"
          options={GAME.DURATION_OPTIONS.map((v) => ({ value: v, label: t('common.seconds', { n: v }) }))}
          onChange={(v) => set((d) => void (d.duration = v))}
        />
        <Segmented<ShrinkSpeed>
          label={t('custom.shrink')}
          value={c.shrinkSpeed}
          options={(['slow', 'normal', 'fast'] as const).map((v) => ({ value: v, label: t(`shrink.${v}`) }))}
          onChange={(v) => set((d) => void (d.shrinkSpeed = v))}
        />
        <Toggle
          label={t('custom.items')}
          checked={c.itemsEnabled}
          onChange={(v) => set((d) => void (d.itemsEnabled = v))}
        />
        <div className="row-buttons">
          <Btn
            variant="primary"
            onClick={() => actions.openCharacterSelect({ mode: 'custom' })}
            testId="custom-choose"
          >
            🐾 {t('menu.characters')}
          </Btn>
          <Btn variant="big" onClick={actions.startCustom} testId="custom-start">
            ▶ {t('common.start')}
          </Btn>
        </div>
      </section>
    </main>
  );
}
