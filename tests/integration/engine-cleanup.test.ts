// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { GameEngine, type Renderer } from '../../src/game/core/GameEngine';
import { SaveDataManager, STORAGE_KEY } from '../../src/storage/SaveDataManager';
import { defaultSave } from '../../src/storage/schema';
import { makeConfig } from '../helpers';

function callbacks() {
  return {
    onHud: vi.fn(),
    onPhase: vi.fn(),
    onEnd: vi.fn(),
    onMeta: vi.fn(),
    onError: vi.fn(),
  };
}

describe('Scene / engine cleanup', () => {
  it('destroy() removes every listener (no leaks between matches)', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const engine = new GameEngine(makeConfig(), defaultSave().settings, callbacks());
    const destroyed = vi.fn();
    const renderer: Renderer = {
      render: vi.fn(),
      fx: vi.fn(),
      stats: () => ({ particles: 0, fps: 60 }),
      destroy: destroyed,
    };
    engine.attachRenderer(renderer);
    engine.start();
    const bus = engine.session.bus;
    expect(bus.listenerCount()).toBeGreaterThan(5);
    const added = add.mock.calls.length;
    engine.destroy();
    expect(bus.listenerCount()).toBe(0);
    expect(remove.mock.calls.length).toBeGreaterThanOrEqual(added);
    expect(destroyed).toHaveBeenCalledOnce();
    engine.destroy(); // idempotent
    expect(destroyed).toHaveBeenCalledOnce();
    add.mockRestore();
    remove.mockRestore();
  });

  it('frames drive the fixed-step simulation independent of frame rate', () => {
    const run = (frameMs: number) => {
      const engine = new GameEngine(makeConfig({ seed: 3 }), defaultSave().settings, callbacks());
      engine.start();
      for (let t = 0; t < 2000; t += frameMs) engine.frame(frameMs);
      const tick = engine.session.tick;
      engine.destroy();
      return tick;
    };
    const at60 = run(1000 / 60);
    const at30 = run(1000 / 30);
    expect(Math.abs(at60 - at30)).toBeLessThanOrEqual(2);
    expect(at60).toBeGreaterThan(110);
  });

  it('pause stops the simulation and resume continues it', () => {
    const cb = callbacks();
    const engine = new GameEngine(makeConfig(), defaultSave().settings, cb);
    engine.start();
    for (let i = 0; i < 10; i++) engine.frame(16.7);
    engine.pause();
    const t = engine.session.tick;
    for (let i = 0; i < 30; i++) engine.frame(16.7);
    expect(engine.session.tick).toBe(t);
    engine.resume();
    for (let i = 0; i < 10; i++) engine.frame(16.7);
    expect(engine.session.tick).toBeGreaterThan(t);
    engine.destroy();
  });

  it('skipToResults settles the match once', () => {
    const cb = callbacks();
    const engine = new GameEngine(makeConfig(), defaultSave().settings, cb);
    engine.start();
    engine.skipToResults();
    engine.skipToResults();
    expect(cb.onEnd).toHaveBeenCalledOnce();
    engine.destroy();
  });
});

describe('LocalStorage persistence', () => {
  it('writes to window.localStorage and survives a "reload"', () => {
    window.localStorage.clear();
    const m1 = new SaveDataManager();
    expect(m1.persistent).toBe(true);
    m1.update((d) => {
      d.stats.matches = 2;
      d.settings.locale = 'zh-TW';
    });
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain('"matches":2');
    const m2 = new SaveDataManager();
    expect(m2.data.stats.matches).toBe(2);
    expect(m2.data.settings.locale).toBe('zh-TW');
  });
});

describe('Closing the page after being knocked out', () => {
  it('settles the match once (so XP/stats are saved) and never while the human is alive', () => {
    const cb = callbacks();
    const engine = new GameEngine(makeConfig({ seed: 7 }), defaultSave().settings, cb);
    engine.start();
    expect(engine.settleIfHumanOut()).toBe(false); // still alive: closing is an abandon, not a result
    // Push the idle human off the island and let the simulation notice.
    const me = engine.session.fighters.find((f) => f.id === 'p1')!;
    let frames = 0;
    while (!engine.session.ended && frames < 60 * 30) {
      me.pos.x = 2000;
      engine.frame(1000 / 60);
      frames++;
      const hud = cb.onHud.mock.calls.at(-1)?.[0] as { meOut?: boolean } | undefined;
      if (hud?.meOut) break;
    }
    expect(cb.onEnd).not.toHaveBeenCalled();
    expect(engine.settleIfHumanOut()).toBe(true);
    expect(cb.onEnd).toHaveBeenCalledOnce();
    const result = cb.onEnd.mock.calls[0]![0] as { standings: { id: string; placement: number }[] };
    expect(result.standings.find((s) => s.id === 'p1')!.placement).toBeGreaterThan(1);
    expect(engine.settleIfHumanOut()).toBe(false); // never twice
    engine.destroy();
  });
});
