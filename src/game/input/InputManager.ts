import { EMPTY_INPUT, type PlayerInput } from '../../networking/protocol';
import { DEFAULT_KEYS, type KeyAction } from '../../storage/schema';

export type MetaAction = 'pause' | 'mute' | 'replay';

/**
 * Collects keyboard and on-screen touch input into a single PlayerInput.
 * Buttons are latched until sampled so taps shorter than a frame still count.
 * Losing focus or touch-cancel always clears movement (no runaway characters).
 */
export class InputManager {
  private bindings: Record<KeyAction, string[]> = structuredClone(DEFAULT_KEYS);
  private codeToAction = new Map<string, KeyAction>();
  private down = new Set<KeyAction>();
  private latched = { dash: false, skill: false, item: false };
  private virtualMove = { x: 0, y: 0 };
  private seq = 0;
  private detachFns: (() => void)[] = [];
  enabled = false;
  onMeta: ((a: MetaAction) => void) | null = null;

  constructor(bindings?: Record<KeyAction, string[]>) {
    if (bindings) this.setBindings(bindings);
    else this.rebuild();
  }

  setBindings(b: Record<KeyAction, string[]>): void {
    this.bindings = structuredClone(b);
    this.rebuild();
  }

  private rebuild(): void {
    this.codeToAction.clear();
    for (const [action, codes] of Object.entries(this.bindings) as [KeyAction, string[]][]) {
      for (const c of codes) this.codeToAction.set(c, action);
    }
  }

  attach(target: Window = window): void {
    this.detach();
    const onDown = (e: KeyboardEvent) => this.handleKey(e, true);
    const onUp = (e: KeyboardEvent) => this.handleKey(e, false);
    const onBlur = () => this.clear();
    const onVis = () => {
      if (document.visibilityState !== 'visible') this.clear();
    };
    target.addEventListener('keydown', onDown);
    target.addEventListener('keyup', onUp);
    target.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    this.detachFns.push(
      () => target.removeEventListener('keydown', onDown),
      () => target.removeEventListener('keyup', onUp),
      () => target.removeEventListener('blur', onBlur),
      () => document.removeEventListener('visibilitychange', onVis),
    );
  }

  detach(): void {
    for (const f of this.detachFns) f();
    this.detachFns = [];
    this.clear();
  }

  private handleKey(e: KeyboardEvent, isDown: boolean): void {
    const el = e.target as HTMLElement | null;
    if (
      el &&
      (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
    )
      return;
    if (isDown && e.code === 'KeyR' && !e.repeat) this.onMeta?.('replay');
    const action = this.codeToAction.get(e.code);
    if (!action) return;
    if (this.enabled) e.preventDefault(); // keep Space/arrows from scrolling the page during play
    if (action === 'pause' || action === 'mute') {
      if (isDown && !e.repeat) this.onMeta?.(action);
      return;
    }
    if (isDown) {
      if (!this.down.has(action) && (action === 'dash' || action === 'skill' || action === 'item')) {
        if (this.enabled) this.latched[action] = true;
      }
      this.down.add(action);
    } else {
      this.down.delete(action);
    }
  }

  /** Touch joystick: x/y in [-1, 1]. */
  setVirtualMove(x: number, y: number): void {
    const l = Math.hypot(x, y);
    this.virtualMove = l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  pressVirtual(button: 'dash' | 'skill' | 'item'): void {
    if (this.enabled) this.latched[button] = true;
  }

  clear(): void {
    this.down.clear();
    this.virtualMove = { x: 0, y: 0 };
    this.latched = { dash: false, skill: false, item: false };
  }

  /** Current input, consuming latched button presses. */
  sample(): PlayerInput {
    if (!this.enabled) return { ...EMPTY_INPUT };
    let x = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0);
    let y = (this.down.has('down') ? 1 : 0) - (this.down.has('up') ? 1 : 0);
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    if (Math.hypot(this.virtualMove.x, this.virtualMove.y) > 0.12) {
      x = this.virtualMove.x;
      y = this.virtualMove.y;
    }
    const input: PlayerInput = {
      seq: ++this.seq,
      moveX: x,
      moveY: y,
      dash: this.latched.dash,
      skill: this.latched.skill,
      item: this.latched.item,
    };
    this.latched = { dash: false, skill: false, item: false };
    return input;
  }
}
