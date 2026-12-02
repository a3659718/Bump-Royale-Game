import type { MapId } from '../types/game';

/** Ground shape rasterised onto the tile grid. */
export type TerrainShape =
  | { kind: 'circle'; radius: number }
  | { kind: 'superellipse'; rx: number; ry: number; n: number }
  | { kind: 'octagon'; halfWidth: number; halfHeight: number; cut: number }
  /** Ring (donut): ground between two radii, a hole in the middle. */
  | { kind: 'ring'; inner: number; outer: number };

export type HazardConfig =
  /** Falling platforms: clusters of tiles crack (with warning) and drop permanently. */
  | { kind: 'crackingTiles'; start: number; interval: number; clusterSize: number; warn: number }
  /** Lava zones: a circle of tiles turns to lava (temporary hole) after a warning. */
  | { kind: 'lavaBursts'; start: number; interval: number; radius: number; warn: number; active: number }
  /** Temporary holes that close again. */
  | { kind: 'tempHoles'; start: number; interval: number; radius: number; warn: number; active: number }
  /** Global low gravity windows. */
  | { kind: 'lowGravity'; start: number; interval: number; duration: number; warn: number }
  /** Rotating bumpers orbiting the centre. */
  | { kind: 'bumpers'; count: number; orbitRadius: number; angularSpeed: number; radius: number }
  /**
   * Tilting deck (Pirate Ship): every `interval` s from `start` the whole deck tips for `on` s, pushing
   * everyone standing on it along ±y (port / starboard, alternating) at `force` px/s², after `warn` s of warning.
   */
  | { kind: 'tilt'; start: number; interval: number; on: number; warn: number; force: number }
  /** Rectangular wind zones that toggle on/off. */
  | {
      kind: 'wind';
      zones: { x: number; y: number; w: number; h: number; fx: number; fy: number }[];
      start: number;
      on: number;
      off: number;
      warn: number;
    }
  /** Platforms orbiting the centre that carry fighters standing on them. */
  | {
      kind: 'movingPlatforms';
      count: number;
      width: number;
      height: number;
      orbitRadius: number;
      angularSpeed: number;
      wobble: number;
    }
  /**
   * Conveyor belts: rectangles of ground that carry whoever stands on them at
   * `speed` px/s along (dx, dy). Every `flipEvery` seconds all belts reverse,
   * after `warn` seconds of warning (0 = never reverse).
   */
  | {
      kind: 'conveyors';
      belts: { x: number; y: number; w: number; h: number; dx: number; dy: number }[];
      speed: number;
      flipEvery: number;
      warn: number;
    }
  /** Heavy obstacles sliding back and forth along a line. */
  | {
      kind: 'movingObstacles';
      obstacles: { ax: number; ay: number; bx: number; by: number; radius: number; period: number }[];
    };

export interface MapTheme {
  background: string;
  voidColor: string;
  ground: string;
  groundAlt: string;
  groundEdge: string;
  accent: string;
  /** Decorative pattern drawn on tiles. */
  pattern: 'grass' | 'ice' | 'rock' | 'metal' | 'wood' | 'sand' | 'cloud' | 'candy';
}

export interface MapDef {
  id: MapId;
  terrain: TerrainShape;
  /** Ground friction modifier (1 = normal ground). */
  friction: 'normal' | 'ice';
  /** Spawn points are placed on a ring of this radius. */
  spawnRadius: number;
  hazards: HazardConfig[];
  theme: MapTheme;
  ambient: 'meadow' | 'wind' | 'lava' | 'space' | 'sky';
  shrink: { enabled: boolean; speed: number; minFraction: number };
  /** Items spawn on solid ground within this radius of the centre. */
  itemSpawnRadius: number;
}

export const TILE_SIZE = 32;
export const GRID_SIZE = 30; // 30 x 30 tiles ??world spans [-480, 480]
export const GRID_ORIGIN = -(TILE_SIZE * GRID_SIZE) / 2;

export const MAPS: Record<MapId, MapDef> = {
  grass: {
    id: 'grass',
    terrain: { kind: 'circle', radius: 352 },
    friction: 'normal',
    spawnRadius: 240,
    hazards: [],
    theme: {
      background: '#9ad7ff',
      voidColor: '#6fb7e8',
      ground: '#7ccf6a',
      groundAlt: '#6fc25d',
      groundEdge: '#4f8f3f',
      accent: '#ffe066',
      pattern: 'grass',
    },
    ambient: 'meadow',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  frozen: {
    id: 'frozen',
    terrain: { kind: 'superellipse', rx: 400, ry: 345, n: 3 },
    friction: 'ice',
    spawnRadius: 250,
    hazards: [{ kind: 'crackingTiles', start: 15, interval: 5, clusterSize: 3, warn: 2.5 }],
    theme: {
      background: '#cdeeff',
      voidColor: '#2c5d8a',
      ground: '#e8f7ff',
      groundAlt: '#d3efff',
      groundEdge: '#8cc7e8',
      accent: '#5bc0eb',
      pattern: 'ice',
    },
    ambient: 'wind',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  lava: {
    id: 'lava',
    terrain: { kind: 'circle', radius: 340 },
    friction: 'normal',
    spawnRadius: 235,
    hazards: [{ kind: 'lavaBursts', start: 10, interval: 5, radius: 64, warn: 2, active: 3.5 }],
    theme: {
      background: '#3a1c1c',
      voidColor: '#ff5a1f',
      ground: '#8c6e63',
      groundAlt: '#7d6157',
      groundEdge: '#4e342e',
      accent: '#ffb347',
      pattern: 'rock',
    },
    ambient: 'lava',
    shrink: { enabled: true, speed: 1.15, minFraction: 0.12 },
    itemSpawnRadius: 290,
  },
  space: {
    id: 'space',
    terrain: { kind: 'octagon', halfWidth: 368, halfHeight: 304, cut: 120 },
    friction: 'normal',
    spawnRadius: 230,
    hazards: [
      { kind: 'bumpers', count: 2, orbitRadius: 165, angularSpeed: 0.55, radius: 30 },
      { kind: 'lowGravity', start: 20, interval: 22, duration: 7, warn: 2.5 },
      { kind: 'tempHoles', start: 18, interval: 11, radius: 48, warn: 2.5, active: 4 },
    ],
    theme: {
      background: '#0d1030',
      voidColor: '#05061a',
      ground: '#a7b4c8',
      groundAlt: '#97a5bb',
      groundEdge: '#5b6b85',
      accent: '#7cf0ff',
      pattern: 'metal',
    },
    ambient: 'space',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  platforms: {
    id: 'platforms',
    terrain: { kind: 'circle', radius: 150 },
    friction: 'normal',
    spawnRadius: 95,
    hazards: [
      {
        kind: 'movingPlatforms',
        count: 4,
        width: 192,
        height: 160,
        orbitRadius: 285,
        angularSpeed: 0.22,
        wobble: 28,
      },
      {
        kind: 'movingObstacles',
        obstacles: [{ ax: -110, ay: 0, bx: 110, by: 0, radius: 24, period: 7 }],
      },
      {
        kind: 'wind',
        zones: [{ x: -120, y: -150, w: 240, h: 90, fx: 0, fy: -260 }],
        start: 25,
        on: 4,
        off: 10,
        warn: 2,
      },
    ],
    theme: {
      background: '#ffd8a8',
      voidColor: '#f8a978',
      ground: '#d9a066',
      groundAlt: '#c98f57',
      groundEdge: '#8a5a32',
      accent: '#fff3bf',
      pattern: 'wood',
    },
    ambient: 'sky',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 380,
  },
  desert: {
    id: 'desert',
    terrain: { kind: 'superellipse', rx: 390, ry: 330, n: 2.4 },
    friction: 'normal',
    spawnRadius: 240,
    hazards: [
      // Quicksand pits open (after a warning) and fill in again.
      { kind: 'tempHoles', start: 12, interval: 6, radius: 56, warn: 2.5, active: 4.5 },
      // Sandstorm gusts sweep across the middle band of the dunes.
      {
        kind: 'wind',
        zones: [{ x: -420, y: -110, w: 840, h: 220, fx: 300, fy: 0 }],
        start: 20,
        on: 4,
        off: 11,
        warn: 2.5,
      },
    ],
    theme: {
      background: '#ffe0a3',
      voidColor: '#c98b4f',
      ground: '#f2cf86',
      groundAlt: '#e8c174',
      groundEdge: '#b9844a',
      accent: '#ff9f43',
      pattern: 'sand',
    },
    ambient: 'wind',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  clouds: {
    id: 'clouds',
    terrain: { kind: 'circle', radius: 368 },
    friction: 'normal',
    spawnRadius: 250,
    hazards: [
      // Long floaty low-gravity spells: every hit sends you further.
      { kind: 'lowGravity', start: 8, interval: 18, duration: 8, warn: 2.5 },
      { kind: 'bumpers', count: 4, orbitRadius: 190, angularSpeed: 0.4, radius: 24 },
      // Small cloud patches fade away for a moment and come back.
      { kind: 'tempHoles', start: 10, interval: 4, radius: 40, warn: 2, active: 3 },
    ],
    theme: {
      background: '#d9ecff',
      voidColor: '#a7c8f2',
      ground: '#ffffff',
      groundAlt: '#f1f6ff',
      groundEdge: '#b8cdea',
      accent: '#ffd6f5',
      pattern: 'cloud',
    },
    ambient: 'sky',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  donut: {
    id: 'donut',
    // No safe middle: the centre is a hole, and the outer edge shrinks inward.
    terrain: { kind: 'ring', inner: 112, outer: 384 },
    friction: 'normal',
    spawnRadius: 250,
    hazards: [],
    theme: {
      background: '#ffd6e7',
      voidColor: '#f49cbb',
      ground: '#f7c59f',
      groundAlt: '#efb98f',
      groundEdge: '#b9774a',
      accent: '#ff6fa8',
      pattern: 'candy',
    },
    ambient: 'meadow',
    // Slower shrink so a ring of ground survives until Sudden Death.
    shrink: { enabled: true, speed: 0.75, minFraction: 0.12 },
    itemSpawnRadius: 340,
  },
  candy: {
    id: 'candy',
    terrain: { kind: 'superellipse', rx: 368, ry: 352, n: 4 },
    friction: 'normal',
    spawnRadius: 235,
    hazards: [
      {
        kind: 'conveyors',
        // A pinwheel of belts around the middle; they reverse now and then.
        belts: [
          { x: -224, y: -224, w: 256, h: 64, dx: 1, dy: 0 },
          { x: 160, y: -224, w: 64, h: 256, dx: 0, dy: 1 },
          { x: -32, y: 160, w: 256, h: 64, dx: -1, dy: 0 },
          { x: -224, y: -32, w: 64, h: 256, dx: 0, dy: -1 },
        ],
        speed: 120,
        flipEvery: 14,
        warn: 2.5,
      },
      {
        kind: 'movingObstacles',
        obstacles: [{ ax: 0, ay: -96, bx: 0, by: 96, radius: 26, period: 6 }],
      },
    ],
    theme: {
      background: '#ffe3f1',
      voidColor: '#c77dff',
      ground: '#fff0f6',
      groundAlt: '#ffe3ee',
      groundEdge: '#d48bb5',
      accent: '#ff5fa2',
      pattern: 'candy',
    },
    ambient: 'meadow',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
  pirate: {
    id: 'pirate',
    // A long deck: the bow and stern are the first to go when the arena shrinks.
    terrain: { kind: 'superellipse', rx: 432, ry: 240, n: 2.6 },
    friction: 'normal',
    spawnRadius: 200,
    hazards: [
      // The ship rolls: first to starboard, next time to port, and so on.
      { kind: 'tilt', start: 12, interval: 12, on: 3, warn: 2.5, force: 220 },
      // Loose barrels roll across the deck.
      {
        kind: 'movingObstacles',
        obstacles: [
          { ax: -176, ay: -170, bx: -176, by: 170, radius: 24, period: 5 },
          { ax: 176, ay: 170, bx: 176, by: -170, radius: 24, period: 5.6 },
        ],
      },
    ],
    theme: {
      background: '#7cc6e8',
      voidColor: '#2f7fb3',
      ground: '#c8915a',
      groundAlt: '#b9824d',
      groundEdge: '#6e4524',
      accent: '#ffe08a',
      pattern: 'wood',
    },
    ambient: 'wind',
    shrink: { enabled: true, speed: 1, minFraction: 0.12 },
    itemSpawnRadius: 300,
  },
};

export const MAP_IDS = Object.keys(MAPS) as MapId[];
