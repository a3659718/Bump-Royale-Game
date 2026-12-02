import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/en';
import { zhTW } from '../../src/i18n/zh-TW';
import { ja } from '../../src/i18n/ja';
import { ko } from '../../src/i18n/ko';
import { detectLocale, translator } from '../../src/i18n';
import { dailyChallenge } from '../../src/services/MatchFactory';
import { InputManager } from '../../src/game/input/InputManager';
import { EventBus } from '../../src/game/events/EventBus';
import { levelFromXp } from '../../src/services/Progression';

describe('i18n', () => {
  it.each([
    ['zh-TW', zhTW],
    ['ja', ja],
    ['ko', ko],
  ] as const)('%s has every key with the same placeholders', (_name, dict) => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(dict[k], k).toBeTruthy();
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
      expect(ph(dict[k]), k).toBe(ph(en[k]));
    }
  });

  it('detects locale from browser languages', () => {
    expect(detectLocale(['zh-TW', 'en'])).toBe('zh-TW');
    expect(detectLocale(['zh-HK'])).toBe('zh-TW');
    expect(detectLocale(['fr-FR', 'en-GB'])).toBe('en');
    expect(detectLocale(['ja'])).toBe('ja');
    expect(detectLocale(['ko-KR', 'en'])).toBe('ko');
  });

  it('interpolates variables', () => {
    expect(translator('en')('hud.alive', { n: 3 })).toBe('3 left');
    expect(translator('zh-TW')('hud.alive', { n: 3 })).toBe('剩 3 人');
    expect(translator('ja')('hud.alive', { n: 3 })).toContain('3');
    expect(translator('ko')('hud.alive', { n: 3 })).toContain('3');
  });
});

describe('Daily challenge', () => {
  it('is identical for the same date and differs between dates', () => {
    const a = dailyChallenge('2026-12-02');
    const b = dailyChallenge('2026-12-02');
    expect(a).toEqual(b);
    const many = new Set(
      ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map((d) =>
        JSON.stringify(dailyChallenge(d)),
      ),
    );
    expect(many.size).toBeGreaterThan(1);
  });
});

describe('InputManager', () => {
  it('latches button taps until sampled, and only while enabled', () => {
    const im = new InputManager();
    im.pressVirtual('dash');
    im.enabled = true;
    expect(im.sample().dash).toBe(false); // pressed while disabled → ignored
    im.pressVirtual('dash');
    expect(im.sample().dash).toBe(true);
    expect(im.sample().dash).toBe(false);
  });

  it('clamps the virtual joystick and clear() stops movement', () => {
    const im = new InputManager();
    im.enabled = true;
    im.setVirtualMove(3, 4);
    const s = im.sample();
    expect(Math.hypot(s.moveX, s.moveY)).toBeCloseTo(1);
    im.clear();
    expect(im.sample().moveX).toBe(0);
  });
});

describe('EventBus', () => {
  it('unsubscribes cleanly and isolates listener errors', () => {
    const bus = new EventBus<{ A: number }>();
    let got = 0;
    const off = bus.on('A', (n) => (got += n));
    bus.on('A', () => {
      throw new Error('boom');
    });
    const orig = console.error;
    console.error = () => {};
    bus.emit('A', 2);
    console.error = orig;
    expect(got).toBe(2);
    off();
    expect(bus.listenerCount('A')).toBe(1);
    bus.clear();
    expect(bus.listenerCount()).toBe(0);
  });
});

describe('Progression', () => {
  it('computes levels from total XP', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(99).level).toBe(1);
  });
});
