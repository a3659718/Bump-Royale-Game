import { describe, expect, it } from 'vitest';
import { GAME } from '../../src/config/game.config';
import { MAP_IDS } from '../../src/config/maps.config';
import { PHYSICS } from '../../src/config/physics.config';
import { getMap } from '../../src/game/maps/MapFactory';
import { ArenaManager } from '../../src/game/systems/ArenaManager';
import { ScoreManager } from '../../src/game/systems/ScoreManager';
import { DEFAULT_MODIFIERS } from '../../src/types/game';
import { Rng } from '../../src/utils/rng';
import { makeFighter } from '../helpers';

const arena = (id: Parameters<typeof getMap>[0] = 'grass', duration = 90) =>
  new ArenaManager(getMap(id), duration, 'normal', DEFAULT_MODIFIERS, new Rng(3));

describe('Arena boundaries', () => {
  it('centre is solid ground and far outside is void on every map', () => {
    for (const id of MAP_IDS) {
      const a = arena(id);
      const R = a.safeRadiusAt(0);
      const rest = a.restPoint(0, 1, 0);
      expect(a.isSolid(rest.x, rest.y, R), id).toBe(true);
      expect(a.isSolid(2000, 0, R), id).toBe(false);
      expect(a.groundAt(2000, 0, R).solid).toBe(false);
    }
  });

  it('the lava map reports lava as the cause of falling off', () => {
    const a = arena('lava');
    const g = a.groundAt(1000, 1000, a.safeRadiusAt(0));
    expect(g.solid).toBe(false);
    if (!g.solid) expect(g.cause).toBe('lava');
  });

  it('safe radius follows the schedule: full early, shrinks, reaches zero in sudden death', () => {
    const a = arena('grass');
    const full = a.fullRadius;
    expect(a.safeRadiusAt(10)).toBeCloseTo(full);
    expect(a.safeRadiusAt(19)).toBeCloseTo(full);
    expect(a.safeRadiusAt(40)).toBeLessThan(full * 0.9);
    expect(a.safeRadiusAt(90)).toBeLessThan(full * 0.5);
    expect(a.safeRadiusAt(90 + GAME.SUDDEN_DEATH_DURATION)).toBe(0);
    let prev = Infinity;
    for (let t = 0; t <= 115; t += 0.5) {
      const r = a.safeRadiusAt(t);
      expect(r).toBeLessThanOrEqual(prev + 1e-9);
      prev = r;
    }
  });

  it('shrink speed setting changes how far the arena shrinks', () => {
    const slow = new ArenaManager(getMap('grass'), 90, 'slow', DEFAULT_MODIFIERS, new Rng(1));
    const fast = new ArenaManager(getMap('grass'), 90, 'fast', DEFAULT_MODIFIERS, new Rng(1));
    expect(fast.safeRadiusAt(80)).toBeLessThan(slow.safeRadiusAt(80));
  });

  it('tiles beyond the safe radius are not solid (rules match what is drawn)', () => {
    const a = arena('grass');
    const R = 120;
    expect(a.isSolid(200, 0, R)).toBe(false);
    expect(a.isSolid(50, 0, R)).toBe(true);
  });

  it('bots can ask where a moving platform will be (not just where it is now)', () => {
    const a = arena('platforms');
    a.update(10, 1 / 60, (() => undefined) as never);
    const p = a.platforms[0]!;
    // The centre of a platform (off the island).
    const x = p.x;
    const y = p.y;
    expect(a.isThreatened(x, y, 10, 0)).toBe(false); // there is ground right now
    expect(a.isThreatenedAt(x, y, 10, 0, 10)).toBe(false); // same instant: same answer
    // An eighth of a turn later (4 platforms, 90° apart) that spot is between platforms.
    const later = 10 + Math.PI / 4 / 0.22;
    expect(a.isThreatenedAt(x, y, 10, 0, later)).toBe(true);
    // Solid island ground is never threatened by platform motion.
    expect(a.isThreatenedAt(0, 0, 10, 0, later)).toBe(false);
  });

  it('hazard tiles are warned before they become holes', () => {
    const a = arena('frozen');
    const events: string[] = [];
    const emit = (t: string) => void events.push(t);
    let warnedAt = -1;
    let droppedAt = -1;
    for (let t = 0; t < 30; t += 1 / 60) {
      a.update(t, 1 / 60, emit as never);
      if (warnedAt < 0 && events.includes('HAZARD_WARNING')) warnedAt = t;
      if (droppedAt < 0 && events.filter((e) => e === 'TILE_DROPPED').length > 0 && warnedAt >= 0)
        droppedAt = t;
    }
    expect(warnedAt).toBeGreaterThan(0);
    expect(droppedAt).toBeGreaterThan(warnedAt + 2);
  });
});

describe('Elimination rules', () => {
  it('assigns placements from the bottom and credits recent hitters', () => {
    const fs = ['a', 'b', 'c', 'd'].map((id) => makeFighter(id));
    const [a, b] = fs as [ReturnType<typeof makeFighter>, ReturnType<typeof makeFighter>];
    b.lastHitBy = 'a';
    b.lastHitTick = 100;
    const res = ScoreManager.eliminate(fs, [b], 100 + 60, 10);
    expect(res[0]?.placement).toBe(4);
    expect(res[0]?.byId).toBe('a');
    expect(a.knockouts).toBe(1);
  });

  it('no credit after the KO window (self-elimination)', () => {
    const fs = ['a', 'b'].map((id) => makeFighter(id));
    const b = fs[1]!;
    b.lastHitBy = 'a';
    b.lastHitTick = 0;
    const res = ScoreManager.eliminate(fs, [b], PHYSICS.KO_CREDIT_WINDOW * PHYSICS.TICK_RATE + 1, 30);
    expect(res[0]?.byId).toBeNull();
    expect(fs[0]!.knockouts).toBe(0);
  });

  it('simultaneous eliminations share the same placement', () => {
    const fs = ['a', 'b', 'c', 'd'].map((id) => makeFighter(id));
    const res = ScoreManager.eliminate(fs, [fs[2]!, fs[3]!], 10, 5);
    expect(res.map((r) => r.placement)).toEqual([3, 3]);
  });

  it('if the last fighters fall together the match is a draw', () => {
    const fs = ['a', 'b', 'c'].map((id) => makeFighter(id));
    ScoreManager.eliminate(fs, [fs[0]!], 5, 1);
    ScoreManager.eliminate(fs, [fs[1]!, fs[2]!], 10, 2);
    const result = ScoreManager.buildResult('m', fs, 2, true);
    expect(result.draw).toBe(true);
    expect(result.winnerIds.sort()).toEqual(['b', 'c']);
  });

  it('a sole survivor wins outright', () => {
    const fs = ['a', 'b'].map((id) => makeFighter(id));
    ScoreManager.eliminate(fs, [fs[1]!], 5, 1);
    const result = ScoreManager.buildResult('m', fs, 1, false);
    expect(result.draw).toBe(false);
    expect(result.winnerIds).toEqual(['a']);
    expect(result.standings[0]?.id).toBe('a');
  });
});

describe('Score calculation', () => {
  const st = (placement: number, knockouts: number) => ({
    id: 'p',
    name: 'p',
    characterId: 'panda' as const,
    isHuman: true,
    placement,
    knockouts,
    survivalTime: 10,
    itemsCollected: 0,
    dashCount: 0,
    eliminatedBy: null,
  });

  it('rewards KOs, placement and victories', () => {
    const last = ScoreManager.rewards(st(8, 0), 8);
    const mid = ScoreManager.rewards(st(4, 1), 8);
    const win = ScoreManager.rewards(st(1, 3), 8);
    expect(last.xp).toBe(20);
    expect(mid.xp).toBeGreaterThan(last.xp);
    expect(win.xp).toBeGreaterThan(mid.xp);
    expect(win.coins).toBe(Math.floor(win.xp * 0.2));
  });
});

describe('New map mechanics (v1.1)', () => {
  const noop = (() => undefined) as never;

  it('Donut Island: the central hole is void and bots rest on the ring', () => {
    const a = arena('donut');
    const R = a.safeRadiusAt(0);
    expect(a.innerRadius).toBeGreaterThan(0);
    expect(a.isSolid(0, 0, R)).toBe(false);
    const rest = a.restPoint(0, 0, 300);
    const d = Math.hypot(rest.x, rest.y);
    expect(d).toBeGreaterThan(a.innerRadius);
    expect(rest.y).toBeGreaterThan(0); // same angle as the asking point
    expect(a.isSolid(rest.x, rest.y, R)).toBe(true);
    // Non-ring maps keep the centre as the rest point.
    expect(arena('grass').restPoint(0, 0, 300)).toEqual({ x: 0, y: 0 });
  });

  it('Candy Factory: belts carry along their direction and reverse on schedule', () => {
    const a = arena('candy');
    expect(a.belts.length).toBeGreaterThan(0);
    const b = a.belts[0]!;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    a.update(1, 1 / 60, noop);
    const v1 = a.conveyorAt(cx, cy)!;
    expect(v1).not.toBeNull();
    expect(v1.x * b.dx + v1.y * b.dy).toBeGreaterThan(0);
    const def = getMap('candy').hazards.find((h) => h.kind === 'conveyors');
    if (!def || def.kind !== 'conveyors') throw new Error('candy has no conveyors');
    a.update(def.flipEvery + 1, 1 / 60, noop);
    const v2 = a.conveyorAt(cx, cy)!;
    expect(v2.x * b.dx + v2.y * b.dy).toBeLessThan(0);
    expect(a.conveyorAt(0, 0)).toBeNull();
    expect(arena('grass').conveyorAt(cx, cy)).toBeNull();
  });
});

describe('Pirate Ship tilting deck', () => {
  const noop = (() => undefined) as never;
  const tiltDef = () => {
    const h = getMap('pirate').hazards.find((x) => x.kind === 'tilt');
    if (!h || h.kind !== 'tilt') throw new Error('pirate has no tilt');
    return h;
  };

  it('warns first, then pushes everyone toward one side, then the other side next time', () => {
    const h = tiltDef();
    const a = arena('pirate');
    a.update(1, 1 / 60, noop);
    expect(a.tiltActive || a.tiltWarning).toBe(false);
    expect(a.tiltForce()).toBeNull();

    a.update(h.start - 1, 1 / 60, noop); // inside the first warning
    expect(a.tiltWarning).toBe(true);
    const warnedDir = a.tiltDir;

    a.update(h.start + 1, 1 / 60, noop);
    expect(a.tiltActive).toBe(true);
    expect(a.tiltDir).toBe(warnedDir); // the warning announced the right side
    const f1 = a.tiltForce()!;
    expect(f1.x).toBe(0);
    expect(Math.abs(f1.y)).toBe(h.force);

    a.update(h.start + h.on + 0.5, 1 / 60, noop);
    expect(a.tiltActive).toBe(false);
    expect(a.tiltForce()).toBeNull();

    a.update(h.start + h.interval + 1, 1 / 60, noop);
    expect(a.tiltActive).toBe(true);
    expect(Math.sign(a.tiltForce()!.y)).toBe(-Math.sign(f1.y));
  });

  it('other maps never tilt', () => {
    const a = arena('grass');
    for (let t = 0; t < 60; t += 0.5) a.update(t, 1 / 60, noop);
    expect(a.tiltActive || a.tiltWarning).toBe(false);
  });
});
