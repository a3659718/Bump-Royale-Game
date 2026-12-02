import { describe, expect, it } from 'vitest';
import { BotController, type BotWorld } from '../../src/game/ai/BotController';
import { getMap } from '../../src/game/maps/MapFactory';
import { ArenaManager } from '../../src/game/systems/ArenaManager';
import { DEFAULT_MODIFIERS, type Difficulty } from '../../src/types/game';
import { Rng } from '../../src/utils/rng';
import { makeFighter, participant } from '../helpers';
import { Fighter } from '../../src/game/entities/Fighter';

function world(fighters: Fighter[], time = 5): BotWorld {
  return {
    fighters,
    arena: new ArenaManager(getMap('grass'), 90, 'normal', DEFAULT_MODIFIERS, new Rng(1)),
    items: [],
    time,
    phase: 'playing',
    duration: 90,
  };
}

function bot(
  x: number,
  y: number,
  difficulty: Difficulty = 'hard',
  characterId: 'panda' | 'fox' = 'panda',
): Fighter {
  return new Fighter({ ...participant('bot', characterId), difficulty }, { x, y });
}

describe('Bot gap awareness (Moving Platforms)', () => {
  it('sees a gap narrower than its look-ahead between a platform and the island', () => {
    const arena = new ArenaManager(getMap('platforms'), 90, 'normal', DEFAULT_MODIFIERS, new Rng(1));
    const noop = (() => undefined) as never;
    // Find a moment when a platform sits on the +x axis with a narrow gap to the island.
    let found: { t: number; gapStart: number; gapEnd: number } | null = null;
    for (let t = 0; t < 60 && !found; t += 0.05) {
      arena.update(t, 1 / 60, noop);
      const R = arena.safeRadiusAt(t);
      let x = 0;
      while (x < 400 && arena.isSolid(x, 0, R)) x += 1;
      const gapStart = x;
      while (x < 400 && !arena.isSolid(x, 0, R)) x += 1;
      const width = x - gapStart;
      if (x < 400 && width >= 6 && width <= 30) found = { t, gapStart, gapEnd: x };
    }
    expect(found).not.toBeNull();
    const { t, gapEnd } = found!;
    const me = bot(gapEnd + 6, 0);
    const c = new BotController(me, new Rng(1));
    const w: BotWorld = { fighters: [me], arena, items: [], time: t, phase: 'playing', duration: 90 };
    const ahead = me.radius + 22; // standing still: the look-ahead used by the hard guard
    // The end point of the look-ahead is on the island again, yet the guard must refuse.
    expect(arena.isThreatened(me.pos.x - ahead, 0, t, 0.6)).toBe(false);
    const guard = (c as unknown as { groundAheadUnsafe: BotController['pathSafe'] }).groundAheadUnsafe;
    expect(guard.call(c, w, { x: -1, y: 0 }, ahead)).toBe(true);
  });
});

describe('Bot decision logic', () => {
  it('a bot standing at the edge prefers to retreat', () => {
    const me = bot(330, 0);
    const enemy = makeFighter('e', 'panda', -300, 0);
    const c = new BotController(me, new Rng(1));
    const best = c.scoreOptions(world([me, enemy]))[0]!;
    expect(['retreat', 'avoidHazard']).toContain(best.state);
  });

  it('a safe bot with a nearby enemy wants to attack it', () => {
    const me = bot(0, 0);
    const enemy = makeFighter('e', 'panda', 120, 0);
    const c = new BotController(me, new Rng(1));
    const best = c.scoreOptions(world([me, enemy]))[0]!;
    expect(['attack', 'chase']).toContain(best.state);
  });

  it('targets enemies that are near the edge over safe ones at similar distance', () => {
    const me = bot(100, 0);
    const edgy = makeFighter('edgy', 'panda', 300, 0);
    const safe = makeFighter('safe', 'panda', -100, 0);
    const c = new BotController(me, new Rng(1));
    expect(c.bestTarget(world([me, edgy, safe]))?.fighter.id).toBe('edgy');
  });

  it('detects an incoming dash as a threat', () => {
    const me = bot(0, 0);
    const enemy = makeFighter('e', 'panda', -120, 0);
    enemy.vel.x = 600;
    const c = new BotController(me, new Rng(1));
    expect(c.incomingThreat(world([me, enemy]))).toBe(enemy);
  });

  it('steers away from the edge every tick (never walks straight off)', () => {
    const me = bot(330, 0, 'expert');
    const c = new BotController(me, new Rng(2));
    const w = world([me, makeFighter('e', 'panda', -200, 0)]);
    const inp = c.update(w);
    expect(inp.moveX).toBeLessThan(0.2);
  });

  it('produces plain PlayerInput and only uses its own cooldowns (same rules as humans)', () => {
    const me = bot(0, 0);
    me.dashCooldown = 1.5;
    const enemy = makeFighter('e', 'panda', 80, 0);
    const c = new BotController(me, new Rng(3));
    for (let i = 0; i < 30; i++) {
      const inp = c.update(world([me, enemy], 5 + i / 60));
      expect(Math.hypot(inp.moveX, inp.moveY)).toBeLessThanOrEqual(1.0001);
      expect(Object.keys(inp).sort()).toEqual(['dash', 'item', 'moveX', 'moveY', 'seq', 'skill']);
    }
  });

  it('is idle during the countdown', () => {
    const me = bot(0, 0);
    const c = new BotController(me, new Rng(3));
    const inp = c.update({ ...world([me]), phase: 'countdown' });
    expect(inp.moveX).toBe(0);
    expect(inp.dash).toBe(false);
  });

  it('easy bots react more slowly than expert bots', () => {
    expect(new BotController(bot(0, 0, 'easy'), new Rng(1)).profile.reaction).toBeGreaterThan(
      new BotController(bot(0, 0, 'expert'), new Rng(1)).profile.reaction,
    );
  });

  it('never dashes during the opening grace period', () => {
    const me = bot(0, 0, 'expert');
    const enemy = makeFighter('e', 'panda', 90, 0);
    const c = new BotController(me, new Rng(4));
    for (let i = 0; i < 150; i++) {
      const inp = c.update(world([me, enemy], i / 60));
      expect(inp.dash).toBe(false);
    }
  });
});
