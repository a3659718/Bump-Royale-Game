import { memo, useMemo, type ReactNode } from 'react';
import { audio } from '../game/audio/AudioManager';
import { characterSvg, itemSvg, svgDataUri } from '../game/rendering/art';
import type { CharacterId, ItemType } from '../types/game';

const avatarCache = new Map<string, string>();
function avatarUri(id: CharacterId, skin: number): string {
  const k = `${id}:${skin}`;
  let v = avatarCache.get(k);
  if (!v) {
    v = svgDataUri(characterSvg(id, skin));
    avatarCache.set(k, v);
  }
  return v;
}

export const Avatar = memo(function Avatar(props: {
  id: CharacterId;
  skin?: number;
  size?: number;
  alt: string;
  className?: string;
}) {
  const src = useMemo(() => avatarUri(props.id, props.skin ?? 0), [props.id, props.skin]);
  return (
    <img
      className={`avatar ${props.className ?? ''}`}
      src={src}
      width={props.size ?? 64}
      height={props.size ?? 64}
      alt={props.alt}
      draggable={false}
    />
  );
});

const itemCache = new Map<ItemType, string>();
export const ItemIcon = memo(function ItemIcon(props: { type: ItemType; size?: number; alt: string }) {
  let src = itemCache.get(props.type);
  if (!src) {
    src = svgDataUri(itemSvg(props.type));
    itemCache.set(props.type, src);
  }
  return (
    <img
      className="item-icon"
      src={src}
      width={props.size ?? 40}
      height={props.size ?? 40}
      alt={props.alt}
      draggable={false}
    />
  );
});

export function Btn(props: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'big';
  disabled?: boolean;
  testId?: string;
  className?: string;
  title?: string;
  ariaLabel?: string;
}): ReactNode {
  return (
    <button
      type="button"
      className={`btn btn-${props.variant ?? 'secondary'} ${props.className ?? ''}`}
      disabled={props.disabled}
      data-testid={props.testId}
      title={props.title}
      aria-label={props.ariaLabel}
      onClick={() => {
        audio.unlock();
        audio.play('click');
        props.onClick?.();
      }}
    >
      {props.children}
    </button>
  );
}

export function StatBar(props: { label: string; value: number; max?: number }): ReactNode {
  const max = props.max ?? 5;
  return (
    <div
      className="statbar"
      role="meter"
      aria-label={props.label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={props.value}
    >
      <span className="statbar-label">{props.label}</span>
      <span className="statbar-pips">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={`pip ${i < props.value ? 'on' : ''}`} />
        ))}
      </span>
    </div>
  );
}

export function Toggle(props: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  testId?: string;
}): ReactNode {
  return (
    <label className="toggle">
      <span>{props.label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={props.checked}
        data-testid={props.testId}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  );
}

export function Slider(props: { label: string; value: number; onChange: (v: number) => void }): ReactNode {
  return (
    <label className="slider">
      <span>{props.label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(props.value * 100)}
        onChange={(e) => props.onChange(Number(e.target.value) / 100)}
      />
      <span className="slider-value">{Math.round(props.value * 100)}%</span>
    </label>
  );
}

export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testId?: string;
}): ReactNode {
  return (
    <div className="segmented" role="radiogroup" aria-label={props.label} data-testid={props.testId}>
      <span className="segmented-label">{props.label}</span>
      <div className="segmented-options">
        {props.options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={o.value === props.value}
            className={`seg ${o.value === props.value ? 'active' : ''}`}
            onClick={() => {
              audio.play('click');
              props.onChange(o.value);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ScreenHeader(props: { title: string; onBack: () => void; backLabel: string }): ReactNode {
  return (
    <header className="screen-header">
      <Btn variant="ghost" onClick={props.onBack} testId="back" ariaLabel={props.backLabel}>
        ← {props.backLabel}
      </Btn>
      <h1>{props.title}</h1>
      <span className="spacer" />
    </header>
  );
}
