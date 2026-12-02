import { describe, expect, it } from 'vitest';
import { PHYSICS } from '../../src/config/physics.config';
import { ActionSystem } from '../../src/game/systems/ActionSystem';
import { ArenaManager } from '../../src/game/systems/ArenaManager';
import { getMap } from '../../src/game/maps/MapFactory';
import { DEFAULT_MODIFIERS } from '../../src/types/game';
import { Rng } from '../../src/utils/rng';
import { input, makeFighter, startedSession } from '../helpers';

function ctx(fighters = [makeFighter('a')]) {
  const events: string[] = [];
  return {
    events,
    ctx: {
      fighters,
      arena: new ArenaManager(getMap('grass'), 90, 'normal', DEFAULT_MODIFIERS, new Rng(1)),
      time: 0,
      tick: 0,
      emit: (type: string) => void events.push(type),
    },
  };
}

describe('Dash cooldown', () => {
  it('dashing sets duration, cooldown and velocity in the input direction', () => {
    const f = makeFighter('a');
    const { ctx: c, events } = ctx([f]);
    f.input = input({ moveX: 1 });
    expect(new ActionSystem().tryDash(f, c)).toBe(true);
    expect(f.dashTimer).toBeCloseTo(PHYSICS.DASH_DURATION);
    expect(f.dashCooldown).toBeCloseTo(PHYSICS.DASH_COOLDOWN);
    expect(f.vel.x).toBeCloseTo(f.maxSpeed * PHYSICS.DASH_SPEED_MULTIPLIER * f.def.dashPower);
    expect(f.vel.y).toBeCloseTo(0);
    expect(events).toContain('PLAYER_DASHED');
  });

  it('cannot dash again during cooldown, can after it elapses', () => {
    const f = makeFighter('a');
    const { ctx: c } = ctx([f]);
    const a = new ActionSystem();
    f.input = input({ moveX: 1 });
    expect(a.tryDash(f, c)).toBe(true);
    // Spam dash for 1.9 s: every attempt is rejected.
    for (let i = 0; i < Math.floor((PHYSICS.DASH_COOLDOWN - 0.1) * 60); i++) {
      f.tickTimers(1 / 60);
      expect(a.tryDash(f, c)).toBe(false);
    }
    for (let i = 0; i < 12; i++) f.tickTimers(1 / 60);
    expect(a.tryDash(f, c)).toBe(true);
    expect(f.dashCount).toBe(2);
  });

  it('a dash input in a running session starts the cooldown', () => {
    const s = startedSession();
    const me = s.fighter('p1')!;
    me.pos = { x: 0, y: 0 };
    s.setInput('p1', input({ moveX: 1, dash: true }));
    s.step();
    expect(me.dashCount).toBe(1);
    expect(me.dashCooldown).toBeGreaterThan(1.9);
    s.setInput('p1', input({ moveX: -1, dash: true }));
    s.step();
    expect(me.dashCount).toBe(1);
  });

  it('dead or falling fighters cannot dash or use skills', () => {
    const f = makeFighter('a');
    const { ctx: c } = ctx([f]);
    f.falling = true;
    const a = new ActionSystem();
    expect(a.tryDash(f, c)).toBe(false);
    expect(a.trySkill(f, c)).toBe(false);
    f.falling = false;
    f.alive = false;
    expect(a.tryDash(f, c)).toBe(false);
  });

  it('Turbo Bunny skill empowers exactly one dash', () => {
    const f = makeFighter('b', 'bunny');
    const { ctx: c } = ctx([f]);
    const a = new ActionSystem();
    a.trySkill(f, c);
    f.input = input({ moveX: 1 });
    a.tryDash(f, c);
    const empowered = f.dashKnock;
    expect(empowered).toBeGreaterThan(PHYSICS.DASH_KNOCKBACK_MULTIPLIER);
    expect(f.skillActive()).toBe(false);
    f.dashCooldown = 0;
    f.dashTimer = 0;
    a.tryDash(f, c);
    expect(f.dashKnock).toBeLessThan(empowered);
  });

  it('skills respect their cooldown', () => {
    const f = makeFighter('t', 'turtle');
    const { ctx: c } = ctx([f]);
    const a = new ActionSystem();
    expect(a.trySkill(f, c)).toBe(true);
    expect(a.trySkill(f, c)).toBe(false);
    expect(f.skillCooldown).toBe(f.def.skillCooldown);
  });

  it('Fox blink teleports a fixed distance and grants brief intangibility', () => {
    const f = makeFighter('f', 'fox');
    const { ctx: c } = ctx([f]);
    f.input = input({ moveY: 1 });
    new ActionSystem().trySkill(f, c);
    expect(f.pos.y).toBeCloseTo(115);
    expect(f.tangible).toBe(false);
  });
});
