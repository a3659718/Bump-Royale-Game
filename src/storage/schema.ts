import { CHARACTER_IDS } from '../config/characters.config';
import { GAME } from '../config/game.config';
import { CAMPAIGN_STAGES } from '../config/campaign.config';
import { MAP_IDS } from '../config/maps.config';
import { detectLocale, isLocale, type Locale } from '../i18n';
import { DEFAULT_CUSTOM, type CustomOptions } from '../services/MatchFactory';
import type { CharacterId, Difficulty, MapId, ShrinkSpeed } from '../types/game';

export const SAVE_VERSION = 2;

export type KeyAction = 'up' | 'down' | 'left' | 'right' | 'dash' | 'skill' | 'item' | 'pause' | 'mute';
export const KEY_ACTIONS: KeyAction[] = [
  'up',
  'down',
  'left',
  'right',
  'dash',
  'skill',
  'item',
  'pause',
  'mute',
];

/** KeyboardEvent.code values. */
export const DEFAULT_KEYS: Record<KeyAction, string[]> = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  dash: ['Space'],
  skill: ['KeyQ'],
  item: ['KeyE'],
  pause: ['Escape'],
  mute: ['KeyM'],
};

export interface Settings {
  locale: Locale;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  reducedMotion: boolean;
  screenShake: boolean;
  colorblind: boolean;
  lowQuality: boolean;
  touchControls: 'auto' | 'always' | 'never';
  debug: boolean;
  quickDifficulty: Difficulty;
  keys: Record<KeyAction, string[]>;
}

export interface Profile {
  name: string;
  characterId: CharacterId;
  /** Selected skin per character. */
  skins: Partial<Record<CharacterId, number>>;
  /** Unlocked skins as "characterId:skin". Skin 0 is always unlocked. */
  unlockedSkins: string[];
  totalXp: number;
  coins: number;
  title: string | null;
}

export interface Stats {
  matches: number;
  wins: number;
  knockouts: number;
  bestKos: number;
  bestPlacement: number | null;
  itemsCollected: number;
  dashes: number;
  longestSurvival: number;
}

export interface DailyRecord {
  bestPlace: number;
  bestKos: number;
  attempts: number;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  profile: Profile;
  settings: Settings;
  stats: Stats;
  achievements: Record<string, number>;
  daily: Record<string, DailyRecord>;
  /** Campaign: best stars (1–3) per cleared stage id. */
  campaign: Record<string, number>;
  custom: CustomOptions;
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    profile: {
      name: 'Player',
      characterId: 'panda',
      skins: {},
      unlockedSkins: [],
      totalXp: 0,
      coins: 0,
      title: null,
    },
    settings: {
      locale: detectLocale(),
      sfxVolume: 0.8,
      musicVolume: 0.45,
      muted: false,
      reducedMotion:
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
          : false,
      screenShake: true,
      colorblind: false,
      lowQuality: false,
      touchControls: 'auto',
      debug: false,
      quickDifficulty: 'normal',
      keys: structuredClone(DEFAULT_KEYS),
    },
    stats: {
      matches: 0,
      wins: 0,
      knockouts: 0,
      bestKos: 0,
      bestPlacement: null,
      itemsCollected: 0,
      dashes: 0,
      longestSurvival: 0,
    },
    achievements: {},
    daily: {},
    campaign: {},
    custom: { ...DEFAULT_CUSTOM },
  };
}

// ------------------------------------------------------------------ validation

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, def: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const int = (v: unknown, def: number, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  Math.round(num(v, def, min, max));
const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
const oneOf = <T extends string>(v: unknown, options: readonly T[], def: T): T =>
  typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : def;

const NAME_RE = /^[\p{L}\p{N} _-]{1,12}$/u;

/** Clean a user-entered player name. Returns null when nothing valid remains. */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Strip control / invisible characters and collapse whitespace.
  const cleaned = raw
    .normalize('NFC')
    .replace(/[\p{C}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12)
    .trim();
  return NAME_RE.test(cleaned) ? cleaned : null;
}

const DIFFS: readonly Difficulty[] = ['easy', 'normal', 'hard', 'expert'];
const SHRINKS: readonly ShrinkSpeed[] = ['slow', 'normal', 'fast'];

/**
 * Validate an unknown object (parsed from LocalStorage) into a well-formed SaveData.
 * Every field is type-checked and clamped; anything invalid falls back to defaults.
 */
export function validateSave(raw: unknown): SaveData {
  const d = defaultSave();
  if (!isObj(raw)) return d;

  const p = isObj(raw.profile) ? raw.profile : {};
  const skins: Partial<Record<CharacterId, number>> = {};
  if (isObj(p.skins)) {
    for (const id of CHARACTER_IDS) {
      const v = p.skins[id];
      if (v === 0 || v === 1) skins[id] = v;
    }
  }
  const unlocked = Array.isArray(p.unlockedSkins)
    ? p.unlockedSkins
        .filter((s): s is string => typeof s === 'string' && /^[a-z]+:[01]$/.test(s))
        .slice(0, 64)
    : [];
  d.profile = {
    name: sanitizeName(p.name) ?? d.profile.name,
    characterId: oneOf(p.characterId, CHARACTER_IDS, d.profile.characterId),
    skins,
    unlockedSkins: [...new Set(unlocked)],
    totalXp: int(p.totalXp, 0, 0, 1e9),
    coins: int(p.coins, 0, 0, 1e9),
    title: typeof p.title === 'string' && p.title.length <= 32 ? p.title : null,
  };
  // A selected skin must be unlocked.
  for (const id of CHARACTER_IDS) {
    if (d.profile.skins[id] === 1 && !d.profile.unlockedSkins.includes(`${id}:1`)) d.profile.skins[id] = 0;
  }

  const s = isObj(raw.settings) ? raw.settings : {};
  const keys = structuredClone(DEFAULT_KEYS);
  if (isObj(s.keys)) {
    for (const a of KEY_ACTIONS) {
      const v = s.keys[a];
      if (Array.isArray(v)) {
        const codes = v
          .filter((c): c is string => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c))
          .slice(0, 3);
        if (codes.length > 0) keys[a] = codes;
      }
    }
  }
  d.settings = {
    locale: isLocale(s.locale) ? s.locale : d.settings.locale,
    sfxVolume: num(s.sfxVolume, d.settings.sfxVolume, 0, 1),
    musicVolume: num(s.musicVolume, d.settings.musicVolume, 0, 1),
    muted: bool(s.muted, false),
    reducedMotion: bool(s.reducedMotion, d.settings.reducedMotion),
    screenShake: bool(s.screenShake, true),
    colorblind: bool(s.colorblind, false),
    lowQuality: bool(s.lowQuality, false),
    touchControls: oneOf(s.touchControls, ['auto', 'always', 'never'] as const, 'auto'),
    debug: bool(s.debug, false),
    quickDifficulty: oneOf(s.quickDifficulty, DIFFS, 'normal'),
    keys,
  };

  const st = isObj(raw.stats) ? raw.stats : {};
  d.stats = {
    matches: int(st.matches, 0),
    wins: int(st.wins, 0),
    knockouts: int(st.knockouts, 0),
    bestKos: int(st.bestKos, 0, 0, 99),
    bestPlacement:
      st.bestPlacement === null || st.bestPlacement === undefined ? null : int(st.bestPlacement, 8, 1, 8),
    itemsCollected: int(st.itemsCollected, 0),
    dashes: int(st.dashes, 0),
    longestSurvival: num(st.longestSurvival, 0, 0, 3600),
  };
  if (d.stats.wins > d.stats.matches) d.stats.wins = d.stats.matches;

  if (isObj(raw.achievements)) {
    for (const [k, v] of Object.entries(raw.achievements)) {
      if (/^[a-zA-Z]{1,32}$/.test(k) && typeof v === 'number' && Number.isFinite(v)) d.achievements[k] = v;
    }
  }

  if (isObj(raw.daily)) {
    const entries = Object.entries(raw.daily)
      .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && isObj(v))
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .slice(0, 30);
    for (const [k, v] of entries) {
      const r = v as Record<string, unknown>;
      d.daily[k] = {
        bestPlace: int(r.bestPlace, 8, 1, 8),
        bestKos: int(r.bestKos, 0, 0, 99),
        attempts: int(r.attempts, 0),
      };
    }
  }

  if (isObj(raw.campaign)) {
    for (const st of CAMPAIGN_STAGES) {
      const v = raw.campaign[String(st.id)];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1)
        d.campaign[String(st.id)] = Math.min(3, Math.round(v));
    }
  }

  const c = isObj(raw.custom) ? raw.custom : {};
  d.custom = {
    botCount: int(c.botCount, DEFAULT_CUSTOM.botCount, GAME.MIN_BOTS, GAME.MAX_BOTS),
    difficulty: oneOf(c.difficulty, DIFFS, DEFAULT_CUSTOM.difficulty),
    mapId: c.mapId === 'random' ? 'random' : oneOf<MapId>(c.mapId, MAP_IDS, 'grass'),
    duration: (GAME.DURATION_OPTIONS as readonly number[]).includes(c.duration as number)
      ? (c.duration as number)
      : DEFAULT_CUSTOM.duration,
    itemsEnabled: bool(c.itemsEnabled, true),
    shrinkSpeed: oneOf(c.shrinkSpeed, SHRINKS, 'normal'),
  };
  if (c.mapId === undefined) d.custom.mapId = DEFAULT_CUSTOM.mapId;
  return d;
}

/**
 * Migrations from older save versions. v1 (pre-release prototype) stored a flat
 * object: { version: 1, name, character, wins, matches, sound }.
 */
export function migrate(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const version = typeof raw.version === 'number' ? raw.version : 1;
  let cur: Record<string, unknown> = raw;
  if (version < 2) {
    cur = {
      version: 2,
      profile: { name: raw.name, characterId: raw.character },
      settings: { muted: raw.sound === false },
      stats: { matches: raw.matches, wins: raw.wins },
    };
  }
  return cur;
}
