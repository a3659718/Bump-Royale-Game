import { defaultSave, migrate, validateSave, type SaveData } from './schema';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'bump-royale:save';
export const CORRUPT_BACKUP_KEY = 'bump-royale:save-corrupt';

export type LoadStatus = 'fresh' | 'loaded' | 'migrated' | 'corrupt' | 'unavailable';

/** In-memory fallback when LocalStorage is blocked (private mode, sandboxed iframes…). */
export class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probe = '__bump_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Loads, validates, migrates and persists local save data. Local data can be
 * edited or wiped by the user, so it is never trusted for anything competitive.
 */
export class SaveDataManager {
  private readonly storage: StorageLike;
  readonly persistent: boolean;
  data: SaveData;
  loadStatus: LoadStatus = 'fresh';
  lastSaveError: 'quota' | 'unavailable' | null = null;

  constructor(storage?: StorageLike | null) {
    const s = storage === undefined ? browserStorage() : storage;
    this.persistent = s !== null;
    this.storage = s ?? new MemoryStorage();
    if (!this.persistent) this.loadStatus = 'unavailable';
    this.data = this.load();
  }

  private load(): SaveData {
    let text: string | null;
    try {
      text = this.storage.getItem(STORAGE_KEY);
    } catch {
      this.loadStatus = 'unavailable';
      return defaultSave();
    }
    if (text === null) return defaultSave();
    try {
      const parsed: unknown = JSON.parse(text);
      const before = (parsed as { version?: unknown })?.version;
      const data = validateSave(migrate(parsed));
      this.loadStatus = before !== data.version ? 'migrated' : 'loaded';
      if (this.loadStatus === 'migrated') this.save(data);
      return data;
    } catch {
      // Keep a copy of the damaged data for debugging, then start fresh.
      try {
        this.storage.setItem(CORRUPT_BACKUP_KEY, text.slice(0, 50_000));
      } catch {
        /* ignore */
      }
      this.loadStatus = 'corrupt';
      const fresh = defaultSave();
      this.save(fresh);
      return fresh;
    }
  }

  /** Persist data. Returns false (and keeps the game running) when storage is full or blocked. */
  save(data: SaveData = this.data): boolean {
    this.data = data;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
      this.lastSaveError = null;
      return true;
    } catch (err) {
      const name = (err as { name?: string })?.name ?? '';
      this.lastSaveError =
        name.includes('Quota') || name === 'NS_ERROR_DOM_QUOTA_REACHED' ? 'quota' : 'unavailable';
      return false;
    }
  }

  update(mutator: (draft: SaveData) => void): SaveData {
    const draft = structuredClone(this.data);
    mutator(draft);
    const valid = validateSave(draft);
    this.save(valid);
    return valid;
  }

  reset(): SaveData {
    const fresh = defaultSave();
    fresh.settings = this.data.settings; // keep preferences, wipe progress
    this.save(fresh);
    return fresh;
  }
}
