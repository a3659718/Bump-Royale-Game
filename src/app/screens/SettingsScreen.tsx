import { useEffect, useState, type ReactNode } from 'react';
import { keyLabel } from '../../hooks/keyLabel';
import { LOCALES, type Locale } from '../../i18n';
import { DEFAULT_KEYS, KEY_ACTIONS, type KeyAction } from '../../storage/schema';
import { useApp } from '../../state/AppContext';
import { Btn, ScreenHeader, Segmented, Slider, Toggle } from '../../components/ui';
import type { Difficulty } from '../../types/game';

export function SettingsScreen(): ReactNode {
  const { t, save, updateSave, setPage, resetProgress } = useApp();
  const s = save.settings;
  const [rebinding, setRebinding] = useState<KeyAction | null>(null);
  const set = (fn: (d: typeof s) => void) => updateSave((d) => fn(d.settings));

  useEffect(() => {
    if (!rebinding) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape' || rebinding === 'pause') {
        const code = e.code;
        updateSave((d) => {
          // A key can only do one thing: remove it from other actions first.
          for (const a of KEY_ACTIONS) d.settings.keys[a] = d.settings.keys[a].filter((c) => c !== code);
          d.settings.keys[rebinding] = [code, ...d.settings.keys[rebinding].filter((c) => c !== code)].slice(
            0,
            2,
          );
          for (const a of KEY_ACTIONS)
            if (d.settings.keys[a].length === 0) d.settings.keys[a] = [...DEFAULT_KEYS[a]];
        });
      }
      setRebinding(null);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [rebinding, updateSave]);

  return (
    <main className="screen settings" data-testid="settings-screen">
      <ScreenHeader title={t('settings.title')} onBack={() => setPage('home')} backLabel={t('common.back')} />
      <section className="card form">
        <Segmented<Locale>
          label={t('settings.language')}
          value={s.locale}
          testId="locale-select"
          options={LOCALES.map((l) => ({ value: l.id, label: l.label }))}
          onChange={(v) => set((d) => void (d.locale = v))}
        />
        <Slider
          label={t('settings.sfx')}
          value={s.sfxVolume}
          onChange={(v) => set((d) => void (d.sfxVolume = v))}
        />
        <Slider
          label={t('settings.music')}
          value={s.musicVolume}
          onChange={(v) => set((d) => void (d.musicVolume = v))}
        />
        <Toggle
          label={`🔇 ${t('action.mute')}`}
          checked={s.muted}
          onChange={(v) => set((d) => void (d.muted = v))}
        />
        <Toggle
          label={t('settings.reducedMotion')}
          checked={s.reducedMotion}
          onChange={(v) => set((d) => void (d.reducedMotion = v))}
        />
        <Toggle
          label={t('settings.shake')}
          checked={s.screenShake}
          onChange={(v) => set((d) => void (d.screenShake = v))}
        />
        <Toggle
          label={t('settings.colorblind')}
          checked={s.colorblind}
          onChange={(v) => set((d) => void (d.colorblind = v))}
        />
        <Toggle
          label={t('settings.lowQuality')}
          checked={s.lowQuality}
          onChange={(v) => set((d) => void (d.lowQuality = v))}
        />
        <Segmented<'auto' | 'always' | 'never'>
          label={t('settings.showTouch')}
          value={s.touchControls}
          options={[
            { value: 'auto', label: t('settings.touchAuto') },
            { value: 'always', label: t('settings.touchAlways') },
            { value: 'never', label: t('settings.touchNever') },
          ]}
          onChange={(v) => set((d) => void (d.touchControls = v))}
        />
        <Segmented<Difficulty>
          label={t('settings.difficulty')}
          value={s.quickDifficulty}
          options={(['easy', 'normal', 'hard', 'expert'] as const).map((v) => ({
            value: v,
            label: t(`diff.${v}`),
          }))}
          onChange={(v) => set((d) => void (d.quickDifficulty = v))}
        />
        <Toggle
          label={t('settings.debug')}
          checked={s.debug}
          onChange={(v) => set((d) => void (d.debug = v))}
        />

        <h2>{t('settings.controls')}</h2>
        <div className="keybinds">
          {KEY_ACTIONS.map((a) => (
            <div key={a} className="keybind">
              <span>{t(`action.${a}`)}</span>
              <button
                type="button"
                className={`keycap ${rebinding === a ? 'listening' : ''}`}
                onClick={() => setRebinding(a)}
                data-testid={`bind-${a}`}
              >
                {rebinding === a ? t('settings.rebind') : s.keys[a].map(keyLabel).join(' / ')}
              </button>
            </div>
          ))}
        </div>
        <div className="row-buttons">
          <Btn onClick={() => set((d) => void (d.keys = structuredClone(DEFAULT_KEYS)))}>
            {t('settings.resetKeys')}
          </Btn>
          <Btn
            variant="danger"
            onClick={() => {
              if (window.confirm(t('stats.resetConfirm'))) resetProgress();
            }}
          >
            {t('settings.resetProgress')}
          </Btn>
        </div>
        <p className="tiny muted">{t('settings.privacy')}</p>
        <p className="tiny muted">
          {t('app.version', { version: __APP_VERSION__ })} · {__BUILD_TIME__.slice(0, 10)}
        </p>
      </section>
    </main>
  );
}
