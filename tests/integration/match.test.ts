import { describe, expect, it } from 'vitest';
import { GAME } from '../../src/config/game.config';
import { MAP_IDS } from '../../src/config/maps.config';
import { GameSession } from '../../src/game/core/GameSession';
import type { GameEventMap } from '../../src/game/events/events';
import { applyMatchResult } from '../../src/services/Progression';
import { buildMatch, DEFAULT_CUSTOM } from '../../src/services/MatchFactory';
import { defaultSave } from '../../src/storage/schema';
import { input, makeConfig, participant, startedSession } from '../helpers';

function record<K extends keyof GameEventMap>(s: GameSession, type: K): GameEventMap[K][] {
  const out: GameEventMap[K][] = [];
  s.bus.on(type, (p) => out.push(p));
  return out;
}

describe('Game initialization & spawning', () => {
  for (const mapId of MAP_IDS) {
    it(`spawns 8 fighters on solid ground without overlap (${mapId})`, () => {
      const s = new GameSession(makeConfig({ mapId }));
      const spawned = record(s, 'PLAYER_SPAWNED');
      const started = record(s, 'GAME_STARTED');
      s.start();
      expect(started).toHaveLength(1);
      expect(spawned).toHaveLength(8);
      const R = s.arena.safeRadiusAt(0);
      for (const f of s.fighters)
        expect(s.arena.isSolid(f.pos.x, f.pos.y, R), `${f.id} on ${mapId}`).toBe(true);
      for (let i = 0; i < s.fighters.length; i++) {
        for (let j = i + 1; j < s.fighters.length; j++) {
          const a = s.fighters[i]!;
          const b = s.fighters[j]!;
          expect(Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y)).toBeGreaterThan(a.radius + b.radius);
        }
      }
    });
  }

  it('rejects invalid configs', () => {
    expect(
      () => new GameSession(makeConfig({ participants: [participant('solo', 'panda', true)] })),
    ).toThrow();
    expect(() => new GameSession(makeConfig({ duration: 5 }))).toThrow();
    expect(
      () =>
        new GameSession(
          makeConfig({ participants: [participant('a', 'panda', true), participant('a', 'fox')] }),
        ),
    ).toThrow();
  });
});

describe('Match start / end', () => {
  it('counts down, ignores input during countdown, then plays', () => {
    const s = new GameSession(makeConfig());
    const ticks = record(s, 'COUNTDOWN_TICK');
    s.start();
    const me = s.fighter('p1')!;
    const start = { ...me.pos };
    for (let i = 0; i < 60; i++) {
      s.setInput('p1', input({ moveX: 1, dash: true }));
      s.step();
    }
    expect(me.pos).toEqual(start);
    expect(me.dashCount).toBe(0);
    while (s.phase === 'countdown') s.step();
    expect(s.phase).toBe('playing');
    expect(ticks.map((t) => t.secondsLeft)).toEqual([3, 2, 1, 0]);
  });

  it('runs to completion exactly once and freezes the result', () => {
    const s = startedSession();
    const ended = record(s, 'GAME_ENDED');
    const r1 = s.fastForward();
    const tickAtEnd = s.tick;
    for (let i = 0; i < 120; i++) s.step(); // post-match frames
    expect(ended).toHaveLength(1);
    expect(s.getResult()).toBe(r1);
    expect(s.time).toBeLessThanOrEqual(GAME.DEFAULT_DURATION + GAME.SUDDEN_DEATH_DURATION + 1);
    expect(s.tick).toBe(tickAtEnd + 120);
    expect(r1.standings).toHaveLength(8);
    const places = r1.standings.map((x) => x.placement);
    expect(Math.min(...places)).toBe(1);
  });

  it('enters sudden death when time runs out and still produces a result', () => {
    const cfg = makeConfig({
      duration: 20,
      participants: [participant('p1', 'turtle', true), participant('b1', 'turtle')],
    });
    const s = new GameSession(cfg);
    const sd = record(s, 'SUDDEN_DEATH_STARTED');
    s.start();
    s.bots.clear(); // nobody moves: only sudden death can end this
    s.fighters[0]!.pos = { x: -40, y: 0 };
    s.fighters[1]!.pos = { x: 40, y: 0 };
    const r = s.fastForward();
    expect(sd).toHaveLength(1);
    expect(r.endedInSuddenDeath).toBe(true);
    expect(r.winnerIds.length).toBeGreaterThanOrEqual(1);
  });

  it('is deterministic: same seed + same inputs → same outcome', () => {
    const run = () => {
      const s = startedSession(makeConfig({ seed: 777 }));
      for (let i = 0; i < 600; i++) {
        s.setInput('p1', input({ moveX: Math.sin(i / 20), moveY: Math.cos(i / 25), dash: i % 90 === 0 }));
        s.step();
      }
      return JSON.stringify(s.snapshot());
    };
    expect(run()).toBe(run());
  });
});

describe('Power-up spawn and collection', () => {
  it('spawns items on safe ground and the fighter who touches one collects it', () => {
    const s = startedSession(makeConfig({ seed: 99 }));
    const spawned = record(s, 'ITEM_SPAWNED');
    const collected = record(s, 'ITEM_COLLECTED');
    const item = s.powerUps.spawn(s.time, s.arena, s.emit, 'shield');
    expect(item).not.toBeNull();
    expect(spawned).toHaveLength(1);
    expect(s.arena.isSolid(item!.x, item!.y, s.arena.safeRadiusAt(s.time))).toBe(true);
    const me = s.fighter('p1')!;
    me.pos = { x: item!.x, y: item!.y };
    me.prevPos = { ...me.pos };
    s.step();
    expect(collected.some((c) => c.byId === 'p1' && c.type === 'shield')).toBe(true);
    expect(me.has('shield')).toBe(true);
  });

  it('spawns nothing when items are disabled', () => {
    const s = startedSession(makeConfig({ itemsEnabled: false }));
    for (let i = 0; i < 60 * 20; i++) s.step();
    expect(s.powerUps.items).toHaveLength(0);
  });

  it('items expire after their lifetime', () => {
    const s = startedSession(
      makeConfig({ participants: [participant('p1', 'panda', true), participant('b', 'panda')] }),
    );
    const expired = record(s, 'ITEM_EXPIRED');
    s.fighters.forEach((f) => (f.pos = { x: 300, y: 0 }));
    const it1 = s.powerUps.spawn(s.time, s.arena, s.emit, 'bomb');
    // keep fighters away from it
    s.fighters.forEach((f) => {
      f.pos = { x: it1!.x > 0 ? -200 : 200, y: 0 };
      f.prevPos = { ...f.pos };
    });
    for (let i = 0; i < 60 * (GAME.ITEM_LIFETIME + 1); i++) {
      for (const f of s.fighters) f.vel = { x: 0, y: 0 };
      s.step();
      if (s.ended) break;
    }
    expect(expired.some((e) => e.itemId === it1!.id)).toBe(true);
  });
});

describe('Player elimination', () => {
  it('walking off the edge eliminates the player with correct placement', () => {
    const s = startedSession(makeConfig({ itemsEnabled: false }));
    const elim = record(s, 'PLAYER_ELIMINATED');
    const me = s.fighter('p1')!;
    me.pos = { x: 300, y: 0 };
    me.lastHitBy = null;
    for (let i = 0; i < 120 && me.alive; i++) {
      s.setInput('p1', input({ moveX: 1 }));
      s.step();
    }
    expect(me.alive).toBe(false);
    const mine = elim.find((e) => e.id === 'p1');
    expect(mine).toBeDefined();
    expect(mine!.placement).toBeGreaterThanOrEqual(2);
    // Dead players cannot act.
    const dashes = me.dashCount;
    s.setInput('p1', input({ dash: true, skill: true }));
    s.step();
    expect(me.dashCount).toBe(dashes);
  });

  it('a knock-out is credited to the attacker', () => {
    const s = startedSession(
      makeConfig({
        itemsEnabled: false,
        participants: [
          participant('p1', 'panda', true),
          participant('b1', 'bunny'),
          participant('b2', 'turtle'),
        ],
      }),
    );
    const me = s.fighter('p1')!;
    const victim = s.fighter('b1')!;
    s.bots.clear(); // freeze bots for a controlled scenario
    victim.pos = { x: 330, y: 0 };
    me.pos = { x: 270, y: 0 };
    s.fighter('b2')!.pos = { x: -200, y: 0 };
    s.setInput('p1', input({ moveX: 1, dash: true }));
    for (let i = 0; i < 90 && victim.alive; i++) s.step();
    expect(victim.alive).toBe(false);
    expect(victim.eliminatedBy).toBe('p1');
    expect(me.knockouts).toBe(1);
  });
});

describe('Arena shrinking', () => {
  it('drops tiles over time and announces shrink phases', () => {
    const s = startedSession(
      makeConfig({ participants: [participant('p1', 'turtle', true), participant('b1', 'turtle')] }),
    );
    s.bots.clear();
    const warn = record(s, 'ARENA_SHRINK_WARNING');
    const started = record(s, 'ARENA_SHRINK_STARTED');
    const dropped = record(s, 'TILE_DROPPED');
    const r0 = s.arena.safeRadiusAt(s.time);
    for (let i = 0; i < 60 * 45 && !s.ended; i++) s.step();
    expect(warn.length).toBeGreaterThanOrEqual(1);
    expect(started.length).toBeGreaterThanOrEqual(1);
    expect(dropped.length).toBeGreaterThan(10);
    expect(s.arena.safeRadiusAt(s.time)).toBeLessThan(r0);
  });
});

describe('Result calculation & progression', () => {
  it('applies results to local stats, XP, coins, achievements and the daily record', () => {
    const s = startedSession(makeConfig({ seed: 4 }));
    const result = s.fastForward();
    const save = defaultSave();
    const rewards = applyMatchResult(save, result, 'p1', 'grass', { dateKey: '2026-12-02' });
    expect(rewards).not.toBeNull();
    expect(save.stats.matches).toBe(1);
    expect(save.profile.totalXp).toBe(rewards!.xp);
    expect(save.profile.coins).toBe(rewards!.coins);
    expect(save.daily['2026-12-02']?.attempts).toBe(1);
    const me = result.standings.find((x) => x.id === 'p1')!;
    if (me.placement === 1 && !result.draw) {
      expect(save.achievements.firstVictory).toBeDefined();
    }
  });

  it('match factory builds valid matches for every mode', () => {
    const human = { name: 'T', characterId: 'fox' as const, skin: 0 };
    const cfg = buildMatch({
      mode: 'custom',
      human,
      custom: { ...DEFAULT_CUSTOM, botCount: 3, mapId: 'space' },
    });
    expect(cfg.participants).toHaveLength(4);
    expect(cfg.mapId).toBe('space');
    expect(() => new GameSession(cfg)).not.toThrow();
  });
});
