import { describe, expect, it } from 'vitest';
import { hashString, Rng } from '../../src/utils/rng';

describe('Seeded random generation', () => {
  it('produces identical sequences for identical seeds', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 1000; i++) expect(a.next()).toBe(b.next());
  });

  it('produces different sequences for different seeds', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    const sa = Array.from({ length: 10 }, () => a.next());
    const sb = Array.from({ length: 10 }, () => b.next());
    expect(sa).not.toEqual(sb);
  });

  it('accepts string seeds deterministically', () => {
    expect(new Rng('2026-12-02').next()).toBe(new Rng('2026-12-02').next());
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });

  it('stays within ranges and is roughly uniform', () => {
    const r = new Rng(7);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      buckets[Math.floor(v * 10)]++;
    }
    for (const b of buckets) expect(b).toBeGreaterThan(1700);
    for (let i = 0; i < 500; i++) {
      const n = r.int(3, 5);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
  });

  it('weighted pick respects zero weights', () => {
    const r = new Rng(9);
    for (let i = 0; i < 200; i++) expect(r.weighted(['a', 'b', 'c'], (x) => (x === 'b' ? 1 : 0))).toBe('b');
  });

  it('forked generators are independent and reproducible', () => {
    const a = new Rng(5).fork('bot');
    const b = new Rng(5).fork('bot');
    expect(a.next()).toBe(b.next());
  });
});
