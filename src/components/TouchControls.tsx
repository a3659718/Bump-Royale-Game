import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { HudState } from '../game/core/GameEngine';
import type { InputManager } from '../game/input/InputManager';
import type { MessageKey } from '../i18n';
import { useApp } from '../state/AppContext';
import { ItemIcon } from './ui';

const STICK_RADIUS = 56;

/**
 * Left: floating virtual joystick. Right: Dash / Skill / Item buttons.
 * Pointer Events give us multi-touch (each finger has its own pointerId);
 * cancel / lost capture always resets the stick so the character never runs away.
 */
export function TouchControls(props: { input: InputManager; hud: HudState }): ReactNode {
  const { t } = useApp();
  const { input, hud } = props;
  const stickPointer = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);

  useEffect(() => () => input.setVirtualMove(0, 0), [input]);

  const onStickDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== null) return;
    e.preventDefault();
    stickPointer.current = e.pointerId;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      /* pointer already gone – nothing to capture */
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    origin.current = { x: e.clientX, y: e.clientY };
    setKnob({ ox: e.clientX - rect.left, oy: e.clientY - rect.top, dx: 0, dy: 0 });
  };
  const onStickMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== e.pointerId) return;
    e.preventDefault();
    let dx = e.clientX - origin.current.x;
    let dy = e.clientY - origin.current.y;
    const l = Math.hypot(dx, dy);
    if (l > STICK_RADIUS) {
      dx = (dx / l) * STICK_RADIUS;
      dy = (dy / l) * STICK_RADIUS;
    }
    input.setVirtualMove(dx / STICK_RADIUS, dy / STICK_RADIUS);
    setKnob((k) => (k ? { ...k, dx, dy } : k));
  };
  const onStickEnd = (e: RPointerEvent<HTMLDivElement>) => {
    if (stickPointer.current !== e.pointerId) return;
    stickPointer.current = null;
    input.setVirtualMove(0, 0);
    setKnob(null);
  };

  const me = hud.me;
  const btn = (
    kind: 'dash' | 'skill' | 'item',
    label: string,
    remaining: number,
    total: number,
    content?: ReactNode,
  ) => {
    const ready = remaining <= 0.01;
    const pct = ready ? 100 : Math.round((1 - remaining / Math.max(0.01, total)) * 100);
    return (
      <button
        type="button"
        className={`touch-btn touch-${kind} ${ready ? 'ready' : ''}`}
        data-testid={`touch-${kind}`}
        aria-label={label}
        style={{ ['--pct' as string]: `${pct}%` }}
        onPointerDown={(e) => {
          e.preventDefault();
          input.pressVirtual(kind);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="touch-btn-content">{content ?? label}</span>
        {!ready && <span className="touch-cd">{remaining.toFixed(1)}</span>}
      </button>
    );
  };

  return (
    <div className="touch-layer">
      <div
        className="stick-zone"
        data-testid="touch-stick"
        onPointerDown={onStickDown}
        onPointerMove={onStickMove}
        onPointerUp={onStickEnd}
        onPointerCancel={onStickEnd}
        onLostPointerCapture={onStickEnd}
      >
        {knob ? (
          <div className="stick-base" style={{ left: knob.ox, top: knob.oy }}>
            <div className="stick-knob" style={{ transform: `translate(${knob.dx}px, ${knob.dy}px)` }} />
          </div>
        ) : (
          <div className="stick-hint" aria-hidden="true">
            ✥
          </div>
        )}
      </div>
      <div className="touch-buttons">
        {btn('dash', t('hud.dash'), me?.dashCooldown ?? 0, me?.dashCooldownMax ?? 1)}
        {btn('skill', t('hud.skill'), me?.skillCooldown ?? 0, me?.skillCooldownMax ?? 1)}
        {btn(
          'item',
          t('hud.item'),
          0,
          1,
          me?.heldItem ? (
            <ItemIcon type={me.heldItem} size={36} alt={t(`item.${me.heldItem}` as MessageKey)} />
          ) : (
            t('hud.item')
          ),
        )}
      </div>
    </div>
  );
}
