import type { ReactNode } from 'react';
import type { HudState } from '../game/core/GameEngine';
import { keyLabel } from '../hooks/keyLabel';
import type { MessageKey } from '../i18n';
import { useApp } from '../state/AppContext';
import { ITEMS } from '../config/items.config';
import { ItemIcon } from './ui';

function fmtTime(s: number): string {
  const v = Math.ceil(s);
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
}

export function CooldownChip(props: {
  label: string;
  keyHint?: string;
  remaining: number;
  total: number;
  children?: ReactNode;
  testId?: string;
}): ReactNode {
  const ready = props.remaining <= 0.01;
  const pct = ready ? 100 : Math.round((1 - props.remaining / Math.max(0.01, props.total)) * 100);
  return (
    <div className={`cd-chip ${ready ? 'ready' : ''}`} data-testid={props.testId} data-ready={ready}>
      <div className="cd-ring" style={{ ['--pct' as string]: `${pct}%` }}>
        <div className="cd-inner">{props.children ?? (ready ? '✓' : props.remaining.toFixed(1))}</div>
      </div>
      <span className="cd-label">
        {props.label}
        {props.keyHint && <kbd>{props.keyHint}</kbd>}
      </span>
    </div>
  );
}

export function Hud(props: { hud: HudState; touch: boolean; onPause: () => void }): ReactNode {
  const { t, save } = useApp();
  const { hud } = props;
  const me = hud.me;
  const keys = save.settings.keys;
  const sudden = hud.phase === 'suddenDeath';

  let banner: string | null = null;
  if (hud.banner) {
    switch (hud.banner.kind) {
      case 'shrinkIn':
        banner = t('hud.shrinkIn', { n: hud.banner.n });
        break;
      case 'shrinking':
        banner = t('hud.shrinking');
        break;
      case 'suddenDeath':
        banner = t('hud.suddenDeath');
        break;
      case 'lowGravity':
        banner = t('hud.lowGravity');
        break;
      case 'beltsReverse':
        banner = t('hud.beltsReverse');
        break;
      case 'shipTilt':
        banner = t('hud.shipTilt');
        break;
      case 'go':
        banner = t('hud.go');
        break;
    }
  }

  return (
    <div className="hud" aria-live="off">
      <div className="hud-top">
        <div className={`hud-pill timer ${sudden ? 'danger' : ''}`} data-testid="hud-timer">
          ⏱ {sudden ? 'SD' : fmtTime(hud.timeLeft)}
        </div>
        <div className="hud-pill" data-testid="hud-alive">
          👥 {t('hud.alive', { n: hud.alive })}
        </div>
        <div className="hud-pill" data-testid="hud-kos">
          💥 {t('hud.kos', { n: me?.knockouts ?? 0 })}
        </div>
        <button
          type="button"
          className="hud-pause"
          onClick={props.onPause}
          aria-label={t('action.pause')}
          data-testid="pause-button"
        >
          ⏸
        </button>
      </div>

      <ul className="killfeed" aria-label="Kill feed">
        {hud.feed.map((f) => (
          <li key={f.id} className={f.involvesMe ? 'mine' : ''}>
            {f.kind === 'ko'
              ? t('feed.ko', { a: f.a ?? '?', b: f.b })
              : f.kind === 'lava'
                ? t('feed.lava', { b: f.b })
                : t('feed.self', { b: f.b })}
          </li>
        ))}
      </ul>

      {hud.phase === 'countdown' && hud.countdown > 0 && (
        <div className="countdown" data-testid="countdown" key={Math.ceil(hud.countdown)}>
          {Math.ceil(hud.countdown)}
        </div>
      )}
      {banner && hud.phase !== 'countdown' && (
        <div
          className={`banner ${hud.banner?.kind === 'suddenDeath' || hud.banner?.kind === 'shrinkIn' ? 'danger' : ''}`}
          data-testid="banner"
        >
          {banner}
        </div>
      )}

      {me && me.alive && !props.touch && (
        <div className="hud-bottom" data-testid="hud-abilities">
          <CooldownChip
            label={t('hud.dash')}
            keyHint={keyLabel(keys.dash[0] ?? '')}
            remaining={me.dashCooldown}
            total={me.dashCooldownMax}
            testId="cd-dash"
          />
          <CooldownChip
            label={t('hud.skill')}
            keyHint={keyLabel(keys.skill[0] ?? '')}
            remaining={me.skillCooldown}
            total={me.skillCooldownMax}
            testId="cd-skill"
          />
          <CooldownChip
            label={t('hud.item')}
            keyHint={keyLabel(keys.item[0] ?? '')}
            remaining={0}
            total={1}
            testId="cd-item"
          >
            {me.heldItem ? (
              <ItemIcon type={me.heldItem} size={34} alt={t(`item.${me.heldItem}` as MessageKey)} />
            ) : (
              '–'
            )}
          </CooldownChip>
          <EffectList hud={hud} />
        </div>
      )}
      {me && me.alive && props.touch && <EffectList hud={hud} floating />}
    </div>
  );
}

function EffectList(props: { hud: HudState; floating?: boolean }): ReactNode {
  const { t } = useApp();
  const me = props.hud.me;
  if (!me) return null;
  const shown = me.effects.filter((e) => e.kind in ITEMS);
  if (shown.length === 0) return null;
  return (
    <div className={`effects ${props.floating ? 'floating' : ''}`}>
      {shown.map((e) => (
        <div key={e.kind} className="effect" title={t(`item.${e.kind}` as MessageKey)}>
          <ItemIcon type={e.kind as keyof typeof ITEMS} size={26} alt={t(`item.${e.kind}` as MessageKey)} />
          <span>{Math.ceil(e.remaining)}s</span>
        </div>
      ))}
    </div>
  );
}
