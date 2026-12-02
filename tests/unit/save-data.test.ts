import { describe, expect, it } from 'vitest';
import {
  CORRUPT_BACKUP_KEY,
  MemoryStorage,
  SaveDataManager,
  STORAGE_KEY,
} from '../../src/storage/SaveDataManager';
import { defaultSave, migrate, sanitizeName, SAVE_VERSION, validateSave } from '../../src/storage/schema';

describe('Save data validation', () => {
  it('fills defaults for an empty object', () => {
    const d = validateSave({});
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.profile.name).toBe('Player');
    expect(d.stats.matches).toBe(0);
  });

  it('rejects wrong types and clamps out-of-range numbers', () => {
    const d = validateSave({
      profile: { name: 123, characterId: 'dragon', coins: -50, totalXp: 'lots' },
      settings: { sfxVolume: 7, musicVolume: -1, locale: 'xx', touchControls: 'sometimes' },
      stats: { matches: 3, wins: 10, bestPlacement: 99 },
    });
    expect(d.profile.name).toBe('Player');
    expect(d.profile.characterId).toBe('panda');
    expect(d.profile.coins).toBe(0);
    expect(d.profile.totalXp).toBe(0);
    expect(d.settings.sfxVolume).toBe(1);
    expect(d.settings.musicVolume).toBe(0);
    expect(['en', 'zh-TW']).toContain(d.settings.locale);
    expect(d.settings.touchControls).toBe('auto');
    expect(d.stats.wins).toBe(3); // wins can't exceed matches
    expect(d.stats.bestPlacement).toBe(8);
  });

  it('does not allow selecting a locked skin', () => {
    const d = validateSave({ profile: { skins: { panda: 1 }, unlockedSkins: [] } });
    expect(d.profile.skins.panda).toBe(0);
    const ok = validateSave({ profile: { skins: { panda: 1 }, unlockedSkins: ['panda:1'] } });
    expect(ok.profile.skins.panda).toBe(1);
  });

  it('sanitises player names (length, control chars, markup)', () => {
    expect(sanitizeName('  Bumpy  ')).toBe('Bumpy');
    expect(sanitizeName('熊貓王')).toBe('熊貓王');
    expect(sanitizeName('<script>')).toBeNull();
    expect(sanitizeName('a\u0000b')).toBe('ab');
    expect(sanitizeName('averyveryverylongname')?.length).toBeLessThanOrEqual(12);
    expect(sanitizeName('')).toBeNull();
    expect(sanitizeName(42)).toBeNull();
  });

  it('migrates v1 saves', () => {
    const d = validateSave(
      migrate({ version: 1, name: 'Old', character: 'fox', wins: 2, matches: 5, sound: false }),
    );
    expect(d.profile.name).toBe('Old');
    expect(d.profile.characterId).toBe('fox');
    expect(d.stats.wins).toBe(2);
    expect(d.settings.muted).toBe(true);
  });

  it('keeps only valid key bindings', () => {
    const d = validateSave({ settings: { keys: { dash: ['ShiftLeft'], up: ['<bad>'], item: 'E' } } });
    expect(d.settings.keys.dash).toEqual(['ShiftLeft']);
    expect(d.settings.keys.up).toEqual(['KeyW', 'ArrowUp']);
    expect(d.settings.keys.item).toEqual(['KeyE']);
  });
});

describe('SaveDataManager', () => {
  it('persists and reloads', () => {
    const storage = new MemoryStorage();
    const m1 = new SaveDataManager(storage);
    m1.update((d) => {
      d.stats.matches = 4;
      d.profile.name = 'Tester';
    });
    const m2 = new SaveDataManager(storage);
    expect(m2.loadStatus).toBe('loaded');
    expect(m2.data.stats.matches).toBe(4);
    expect(m2.data.profile.name).toBe('Tester');
  });

  it('recovers from corrupted JSON and keeps a backup', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{not json');
    const m = new SaveDataManager(storage);
    expect(m.loadStatus).toBe('corrupt');
    expect(m.data.stats.matches).toBe(0);
    expect(storage.getItem(CORRUPT_BACKUP_KEY)).toBe('{not json');
  });

  it('survives a full storage (quota exceeded) without throwing', () => {
    const storage = new MemoryStorage();
    const m = new SaveDataManager(storage);
    storage.setItem = () => {
      const e = new Error('full');
      e.name = 'QuotaExceededError';
      throw e;
    };
    expect(() => m.update((d) => void (d.stats.matches = 1))).not.toThrow();
    expect(m.lastSaveError).toBe('quota');
    expect(m.data.stats.matches).toBe(1); // still usable in memory
  });

  it('falls back to memory when storage is unavailable', () => {
    const m = new SaveDataManager(null);
    expect(m.persistent).toBe(false);
    expect(m.data).toEqual(expect.objectContaining({ version: SAVE_VERSION }));
  });

  it('reset wipes progress but keeps settings', () => {
    const m = new SaveDataManager(new MemoryStorage());
    m.update((d) => {
      d.stats.matches = 9;
      d.settings.sfxVolume = 0.2;
    });
    const r = m.reset();
    expect(r.stats.matches).toBe(0);
    expect(r.settings.sfxVolume).toBe(0.2);
    expect(defaultSave().stats.matches).toBe(0);
  });
});
