import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, CHARACTERS, displayStats } from '../../src/config/characters.config';
import { ITEM_TUNING, ITEM_TYPES, ITEMS } from '../../src/config/items.config';
import { PowerUpManager } from '../../src/game/items/PowerUpManager';
import { Rng } from '../../src/utils/rng';
import { makeFighter } from '../helpers';

describe('Character stats', () => {
  it('defines all 8 characters with complete, sane stats', () => {
    expect(CHARACTER_IDS).toHaveLength(8);
    for (const id of CHARACTER_IDS) {
      const c = CHARACTERS[id];
      expect(c.id).toBe(id);
      expect(c.baseSpeed).toBeGreaterThan(150);
      expect(c.baseSpeed).toBeLessThan(350);
      expect(c.mass).toBeGreaterThan(0.5);
      expect(c.mass).toBeLessThan(2);
      expect(c.knockbackResistance).toBeGreaterThanOrEqual(0);
      expect(c.knockbackResistance).toBeLessThan(0.5);
      expect(c.skillCooldown).toBeGreaterThan(c.skillDuration);
      expect(c.animation.idleBobSpeed).toBeGreaterThan(0);
    }
  });

  it('no character dominates: every fast character is light and every heavy one is slow', () => {
    const avgSpeed = CHARACTER_IDS.reduce((s, id) => s + CHARACTERS[id].baseSpeed, 0) / 8;
    const avgMass = CHARACTER_IDS.reduce((s, id) => s + CHARACTERS[id].mass, 0) / 8;
    for (const id of CHARACTER_IDS) {
      const c = CHARACTERS[id];
      const fastAndHeavy = c.baseSpeed > avgSpeed * 1.03 && c.mass > avgMass * 1.03;
      expect(fastAndHeavy, `${id} is both fast and heavy`).toBe(false);
    }
  });

  it('display stats are always within 1..5', () => {
    for (const id of CHARACTER_IDS) {
      for (const v of Object.values(displayStats(CHARACTERS[id]))) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(5);
      }
    }
  });
});

describe('Power-up duration and stacking', () => {
  it('defines 9 items with positive weights', () => {
    expect(ITEM_TYPES).toHaveLength(9);
    for (const t of ITEM_TYPES) expect(ITEMS[t].weight).toBeGreaterThan(0);
  });

  it('instant effects expire after their duration', () => {
    const f = makeFighter('a');
    new PowerUpManager(new Rng(1), true).give(f, 'speed');
    expect(f.has('speed')).toBe(true);
    for (let i = 0; i < Math.ceil(ITEMS.speed.duration * 60) + 1; i++) f.tickTimers(1 / 60);
    expect(f.has('speed')).toBe(false);
  });

  it('picking the same effect again refreshes instead of stacking', () => {
    const f = makeFighter('a');
    const pm = new PowerUpManager(new Rng(1), true);
    pm.give(f, 'speed');
    const s1 = f.maxSpeed;
    f.tickTimers(2);
    pm.give(f, 'speed');
    expect(f.maxSpeed).toBe(s1);
    expect(f.effects.get('speed')?.remaining).toBeCloseTo(ITEMS.speed.duration);
  });

  it('combined speed buffs are capped', () => {
    const f = makeFighter('a', 'bunny');
    f.addEffect('speed', 5);
    f.addEffect('shrink', 5);
    expect(f.maxSpeed).toBeLessThanOrEqual(f.def.baseSpeed * ITEM_TUNING.maxSpeedMultiplier + 1e-9);
  });

  it('giant and shrink are mutually exclusive', () => {
    const f = makeFighter('a');
    f.addEffect('giant', 5);
    f.addEffect('shrink', 5);
    expect(f.has('giant')).toBe(false);
    expect(f.radius).toBeLessThan(26);
  });

  it('manual items go to the slot and replace the previous one', () => {
    const f = makeFighter('a');
    const pm = new PowerUpManager(new Rng(1), true);
    pm.give(f, 'bomb');
    expect(f.heldItem).toBe('bomb');
    pm.give(f, 'magnet');
    expect(f.heldItem).toBe('magnet');
    expect(f.itemsCollected).toBe(2);
  });
});
