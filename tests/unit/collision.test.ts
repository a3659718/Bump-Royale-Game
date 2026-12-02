import { describe, expect, it } from 'vitest';
import { PHYSICS } from '../../src/config/physics.config';
import { CollisionSystem } from '../../src/game/physics/CollisionSystem';
import { makeFighter } from '../helpers';

const opts = (tick = 1) => ({ tick, knockbackMultiplier: 1, lowGravity: false });

describe('Collision rules', () => {
  it('resolves overlap completely so fighters never stay stuck together', () => {
    const a = makeFighter('a', 'panda', 0, 0);
    const b = makeFighter('b', 'panda', 10, 0);
    new CollisionSystem().resolveFighters([a, b], opts());
    const d = Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y);
    expect(d).toBeGreaterThanOrEqual(a.radius + b.radius - 0.01);
  });

  it('separates perfectly stacked fighters deterministically', () => {
    const a = makeFighter('a', 'panda', 5, 5);
    const b = makeFighter('b', 'panda', 5, 5);
    new CollisionSystem().resolveFighters([a, b], opts());
    expect(Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y)).toBeGreaterThan(a.radius);
  });

  it('a moving attacker knocks a stationary target away and records a hit', () => {
    const a = makeFighter('a', 'panda', 0, 0);
    const b = makeFighter('b', 'panda', 50, 0);
    a.vel.x = 260;
    const res = new CollisionSystem().resolveFighters([a, b], opts());
    expect(b.vel.x).toBeGreaterThan(150);
    expect(res.hits.some((h) => h.attacker === a && h.target === b)).toBe(true);
  });

  it('dashing hits harder than walking', () => {
    const walk = () => {
      const a = makeFighter('a', 'panda', 0, 0);
      const b = makeFighter('b', 'panda', 50, 0);
      a.vel.x = 400;
      new CollisionSystem().resolveFighters([a, b], opts());
      return b.vel.x;
    };
    const dash = () => {
      const a = makeFighter('a', 'panda', 0, 0);
      const b = makeFighter('b', 'panda', 50, 0);
      a.vel.x = 400;
      a.dashTimer = 0.1;
      a.dashKnock = PHYSICS.DASH_KNOCKBACK_MULTIPLIER;
      new CollisionSystem().resolveFighters([a, b], opts());
      return b.vel.x;
    };
    // Same approach speed: the dash multiplier alone adds a large bonus on top.
    expect(dash()).toBeGreaterThan(walk() + 60);
  });

  it('heavier and resistant targets are pushed less', () => {
    const push = (target: 'bunny' | 'turtle') => {
      const a = makeFighter('a', 'fox', 0, 0);
      const b = makeFighter('b', target, 50, 0);
      a.vel.x = 300;
      new CollisionSystem().resolveFighters([a, b], opts());
      return b.vel.x;
    };
    expect(push('turtle')).toBeLessThan(push('bunny'));
  });

  it('never applies bonus knockback twice for the same pair within the cooldown', () => {
    const cs = new CollisionSystem();
    const a = makeFighter('a', 'panda', 0, 0);
    const b = makeFighter('b', 'panda', 50, 0);
    a.vel.x = 300;
    const r1 = cs.resolveFighters([a, b], opts(1));
    expect(r1.hits.length).toBeGreaterThan(0);
    // Force them together again on the next tick.
    b.pos.x = 50;
    a.pos.x = 0;
    a.vel.x = 300;
    b.vel.x = 0;
    const r2 = cs.resolveFighters([a, b], opts(2));
    expect(r2.hits.length).toBe(0);
    // After the cooldown, hits count again.
    b.pos.x = 50;
    a.pos.x = 0;
    a.vel.x = 300;
    b.vel.x = 0;
    const r3 = cs.resolveFighters([a, b], opts(2 + Math.ceil(PHYSICS.PAIR_HIT_COOLDOWN * PHYSICS.TICK_RATE)));
    expect(r3.hits.length).toBeGreaterThan(0);
  });

  it('intangible fighters (ghost phase, airborne frog) do not collide', () => {
    const a = makeFighter('a', 'ghost', 0, 0);
    const b = makeFighter('b', 'panda', 20, 0);
    a.addEffect('skill', 2);
    new CollisionSystem().resolveFighters([a, b], opts());
    expect(b.pos.x).toBe(20);
    const frog = makeFighter('f', 'frog', 0, 0);
    frog.addEffect('airborne', 0.7);
    new CollisionSystem().resolveFighters([frog, b], opts());
    expect(b.pos.x).toBe(20);
  });

  it('shields reflect part of the push back at the attacker', () => {
    const a = makeFighter('a', 'panda', 0, 0);
    const b = makeFighter('b', 'panda', 50, 0);
    b.addEffect('shield', 4);
    a.vel.x = 400;
    new CollisionSystem().resolveFighters([a, b], opts());
    expect(a.vel.x).toBeLessThan(0);
  });
});

describe('Knockback limits', () => {
  it('bonus knockback is capped', () => {
    const a = makeFighter('a', 'panda');
    const b = makeFighter('b', 'bunny');
    a.dashTimer = 1;
    a.dashKnock = 10;
    a.addEffect('spring', 5);
    const k = CollisionSystem.bonusKnockback(a, b, 5000, {
      tick: 1,
      knockbackMultiplier: 3,
      lowGravity: true,
    });
    expect(k).toBeLessThanOrEqual(PHYSICS.MAX_KNOCKBACK);
  });

  it('gentle touches give no bonus knockback', () => {
    const a = makeFighter('a');
    const b = makeFighter('b');
    expect(CollisionSystem.bonusKnockback(a, b, PHYSICS.MIN_BONK_SPEED - 1, opts())).toBe(0);
  });

  it('resulting velocities never exceed MAX_VELOCITY, even in extreme collisions', () => {
    const a = makeFighter('a', 'panda', 0, 0);
    const b = makeFighter('b', 'bunny', 40, 0);
    a.vel.x = 5000;
    b.vel.x = -5000;
    a.dashTimer = b.dashTimer = 1;
    a.dashKnock = b.dashKnock = 5;
    new CollisionSystem().resolveFighters([a, b], { tick: 1, knockbackMultiplier: 3, lowGravity: true });
    expect(Math.hypot(a.vel.x, a.vel.y)).toBeLessThanOrEqual(PHYSICS.MAX_VELOCITY + 1e-6);
    expect(Math.hypot(b.vel.x, b.vel.y)).toBeLessThanOrEqual(PHYSICS.MAX_VELOCITY + 1e-6);
  });

  it('max velocity per tick is smaller than a fighter radius (no tunnelling)', () => {
    expect(PHYSICS.MAX_VELOCITY / PHYSICS.TICK_RATE).toBeLessThan(PHYSICS.BASE_RADIUS * 0.7);
  });
});
